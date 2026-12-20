import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import { decryptField, maskUpiId, sanitizeUntrustedText } from '../utils/security.js';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface TransactionRow {
  id: string;
  user_id: string;
  transaction_reference: string;
  amount: number;
  merchant: string;
  merchant_upi_encrypted?: string | null;
  merchant_upi_masked: string;
  category: string;
  transaction_type: 'DEBIT' | 'CREDIT';
  status: string;
  timestamp: string;
  risk_level: RiskLevel;
  is_recurring: number;
  notes: string | null;
}

export interface RiskEvaluation {
  risk_category: string;
  risk_score: number;
  risk_level: RiskLevel;
  evidence: string[];
  explanation: string;
  recommended_action: string;
  uncertainty_note: string;
  metrics: {
    user_median_debit: number;
    user_mean_debit: number;
    category_median_debit: number | null;
    z_score: number;
    category_z_score: number | null;
    amount_vs_median_ratio: number;
    is_new_merchant: boolean;
    vpa_mismatch: boolean;
    sample_size: number;
  };
}

const SCAM_KEYWORDS = [
  'kyc',
  'lottery',
  'prize',
  'cashback claim',
  'refund link',
  'pin to receive',
  'urgent verify',
  'customs hold',
  'electricity disconnect',
  'anydesk',
  'teamviewer',
  'reward claim',
];

function computeStats(values: number[]): { mean: number; stdDev: number; median: number } {
  if (values.length === 0) return { mean: 0, stdDev: 0, median: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  const stdDev = Math.sqrt(variance);
  return { mean, stdDev, median };
}

/**
 * Deterministic + statistical risk engine.
 * Combines rule-based checks with overall and category-level z-score/median analysis.
 * NEVER uses an LLM to invent fraud scores.
 */
export function evaluateTransactionRisk(
  userId: string,
  candidate: {
    id?: string;
    amount: number;
    merchant: string;
    merchantUpi?: string;
    category: string;
    transaction_type: 'DEBIT' | 'CREDIT';
    status?: string;
    timestamp: string;
    notes?: string | null;
  },
): RiskEvaluation {
  const db = getDb();
  const history = db
    .prepare(
      `SELECT id, amount, merchant, merchant_upi_masked, category, transaction_type, status, timestamp, is_recurring
       FROM transactions
       WHERE user_id = ? AND id != ?
       ORDER BY timestamp DESC`,
    )
    .all(userId, candidate.id || '') as unknown as TransactionRow[];

  const successfulDebits = history.filter(
    (t) => t.transaction_type === 'DEBIT' && t.status === 'SUCCESS',
  );
  const debitAmounts = successfulDebits.map((t) => Number(t.amount));
  const { mean, stdDev, median } = computeStats(debitAmounts);
  const safeMedian = median > 0 ? median : 500;
  const zScore = stdDev > 0 ? Number(((candidate.amount - mean) / stdDev).toFixed(2)) : 0;
  const ratio = Number((candidate.amount / safeMedian).toFixed(2));

  // Category-level statistical baseline (prevents recurring rent from masking spikes in smaller categories)
  const categoryAmounts = successfulDebits
    .filter((t) => t.category.toLowerCase() === candidate.category.toLowerCase())
    .map((t) => Number(t.amount));
  const catStats = categoryAmounts.length >= 3 ? computeStats(categoryAmounts) : null;
  const categoryMedian = catStats && catStats.median > 0 ? Math.round(catStats.median) : null;
  const categoryZScore =
    catStats && catStats.stdDev > 0
      ? Number(((candidate.amount - catStats.mean) / catStats.stdDev).toFixed(2))
      : null;

  const normalizedMerchant = candidate.merchant.trim().toLowerCase();
  const priorSameMerchant = successfulDebits.filter(
    (t) => t.merchant.trim().toLowerCase() === normalizedMerchant,
  );
  const seenMerchantCount = priorSameMerchant.length;
  const isNewMerchant = seenMerchantCount === 0;

  // Check if merchant name was seen before but with a different masked UPI handle (impersonation signal)
  const candidateMaskedVpa = candidate.merchantUpi
    ? candidate.merchantUpi.includes('***')
      ? candidate.merchantUpi.toLowerCase()
      : maskUpiId(candidate.merchantUpi).toLowerCase()
    : '';
  const knownMerchantVpas = new Set(
    priorSameMerchant.map((t) => t.merchant_upi_masked.toLowerCase()),
  );
  const vpaMismatch =
    !isNewMerchant &&
    Boolean(candidateMaskedVpa) &&
    knownMerchantVpas.size > 0 &&
    !knownMerchantVpas.has(candidateMaskedVpa);

  let score = 8;
  const evidence: string[] = [];
  const categories: string[] = [];

  // 1. Unusual amount rule (overall z-score / median multiple OR category-specific spike)
  const isOverallAmtSpike = zScore >= 2.0 || ratio >= 4.0;
  const isCategoryAmtSpike =
    !candidate.merchant.toLowerCase().includes('rent') &&
    categoryZScore !== null &&
    categoryMedian !== null &&
    (categoryZScore >= 2.2 || candidate.amount >= categoryMedian * 4.0);

  if (candidate.transaction_type === 'DEBIT' && (isOverallAmtSpike || isCategoryAmtSpike)) {
    const pts = zScore >= 3.0 || ratio >= 6.0 || (categoryZScore ?? 0) >= 3.0 ? 34 : 22;
    score += pts;
    categories.push('UNUSUAL_AMOUNT');
    if (isOverallAmtSpike) {
      evidence.push(
        `Amount ₹${candidate.amount.toLocaleString('en-IN')} is ${ratio}x your historical median debit of ₹${Math.round(safeMedian).toLocaleString('en-IN')} across ${debitAmounts.length} transactions (z-score: ${zScore}).`,
      );
    }
    if (isCategoryAmtSpike && categoryMedian !== null) {
      evidence.push(
        `Within "${candidate.category}", ₹${candidate.amount.toLocaleString('en-IN')} is ${(candidate.amount / categoryMedian).toFixed(1)}x your category median of ₹${categoryMedian.toLocaleString('en-IN')} (category z-score: ${categoryZScore}).`,
      );
    }
  }

  // 2. Unfamiliar / new recipient or VPA mismatch check
  if (candidate.transaction_type === 'DEBIT' && vpaMismatch) {
    score += 32;
    categories.push('UNFAMILIAR_VPA_FOR_KNOWN_MERCHANT');
    evidence.push(
      `Recipient name "${sanitizeUntrustedText(candidate.merchant)}" appears in your history, but VPA "${candidateMaskedVpa}" does not match your previously verified handle(s).`,
    );
  } else if (candidate.transaction_type === 'DEBIT' && isNewMerchant && candidate.amount >= 1500) {
    const pts = candidate.amount >= 5000 ? 22 : 14;
    score += pts;
    categories.push('NEW_RECIPIENT');
    evidence.push(
      `First-time payment to "${sanitizeUntrustedText(candidate.merchant)}" (${candidateMaskedVpa || 'new payee'}) with no prior verified transactions.`,
    );
  }

  // 3. Unusual late-night IST hour (00:00 - 05:00 IST)
  const txDate = new Date(candidate.timestamp);
  const istHour = (txDate.getUTCHours() + 5 + Math.floor((txDate.getUTCMinutes() + 30) / 60)) % 24;
  if (candidate.transaction_type === 'DEBIT' && istHour >= 0 && istHour < 5 && candidate.amount >= 2000) {
    score += 18;
    categories.push('UNUSUAL_TIME');
    evidence.push(
      `Executed during late-night hours (${String(istHour).padStart(2, '0')}:00–05:00 IST), outside your normal daytime payment window.`,
    );
  }

  // 4. Duplicate or rapid burst frequency check (within 10 minutes / 60 minutes)
  const txMs = txDate.getTime();
  const duplicateMatch = history.find(
    (t) =>
      t.merchant.trim().toLowerCase() === normalizedMerchant &&
      Math.abs(Number(t.amount) - candidate.amount) < 0.01 &&
      Math.abs(new Date(t.timestamp).getTime() - txMs) <= 10 * 60 * 1000,
  );
  if (duplicateMatch || candidate.status === 'DUPLICATE') {
    score += 28;
    categories.push('DUPLICATE_PAYMENT');
    evidence.push(
      `Matching ₹${candidate.amount.toLocaleString('en-IN')} payment to the same recipient occurred within 10 minutes${duplicateMatch ? ` (sibling ref: ${duplicateMatch.transaction_reference})` : ''}.`,
    );
  }

  const recentBurstCount = history.filter(
    (t) => Math.abs(new Date(t.timestamp).getTime() - txMs) <= 60 * 60 * 1000,
  ).length;
  if (recentBurstCount >= 4) {
    score += 18;
    categories.push('UNUSUAL_FREQUENCY');
    evidence.push(`${recentBurstCount + 1} transactions occurred within a single 60-minute velocity window.`);
  }

  // 5. Scam-lure keyword screening in merchant/notes/UPI
  const combinedText = `${candidate.merchant} ${candidate.merchantUpi || ''} ${candidate.notes || ''}`.toLowerCase();
  const matchedKeywords = SCAM_KEYWORDS.filter((kw) => combinedText.includes(kw));
  if (matchedKeywords.length > 0) {
    score += 36;
    categories.push('SUSPICIOUS_PAYMENT_REQUEST');
    evidence.push(
      `Transaction metadata contains high-risk social-engineering phrase(s): "${matchedKeywords.join('", "')}".`,
    );
  }

  score = Math.min(96, Math.max(5, score));
  const risk_level: RiskLevel = score >= 65 ? 'HIGH' : score >= 35 ? 'MEDIUM' : 'LOW';
  const risk_category = categories[0] || 'NORMAL_PATTERN';

  if (evidence.length === 0) {
    evidence.push(
      `Amount ₹${candidate.amount.toLocaleString('en-IN')} aligns with your historical median debit of ₹${Math.round(safeMedian).toLocaleString('en-IN')} (z-score: ${zScore}).`,
    );
    if (!isNewMerchant) {
      evidence.push(`Recipient has ${seenMerchantCount} prior successful transaction(s) matching your verified VPA history.`);
    }
  }

  const statusContext =
    candidate.status === 'SUCCESS'
      ? ' Note: Even though this payment settled as SUCCESS, anomalous behavioural signals were still detected.'
      : '';

  let explanation: string;
  let recommended_action: string;

  if (risk_level === 'HIGH') {
    explanation =
      `Multiple risk signals deviate strongly from your baseline (${categories.join(', ')}).${statusContext} ` +
      `Anomalous patterns are not proof of fraud, so verify independently before trusting or repeating this payee.`;
    recommended_action =
      'Verify the beneficiary directly through an official app or phone number, check your bank SMS alert, and never enter your UPI PIN to receive money or refunds.';
  } else if (risk_level === 'MEDIUM') {
    explanation =
      `Moderate deviation detected compared to your usual payment baseline.${statusContext} ` +
      `This may be a legitimate one-off expense—treat it as a precautionary review.`;
    recommended_action =
      'Confirm the merchant VPA and invoice match your intended order, and keep the UPI reference for your records.';
  } else {
    explanation =
      'Transaction characteristics align with your normal spending range, timing, and familiar recipient patterns.';
    recommended_action = 'No extra action needed. Keep routine bank SMS/app notifications enabled.';
  }

  return {
    risk_category,
    risk_score: score,
    risk_level,
    evidence,
    explanation,
    recommended_action,
    uncertainty_note:
      'Advisory notice: Paygle Shield evaluates statistical patterns and deterministic rules. An unusual pattern is not proof of fraud and does not label any merchant as malicious.',
    metrics: {
      user_median_debit: Math.round(safeMedian),
      user_mean_debit: Math.round(mean),
      category_median_debit: categoryMedian,
      z_score: zScore,
      category_z_score: categoryZScore,
      amount_vs_median_ratio: ratio,
      is_new_merchant: isNewMerchant,
      vpa_mismatch: vpaMismatch,
      sample_size: debitAmounts.length,
    },
  };
}

export function scanAndSyncRiskAlerts(userId: string): { scanned: number; alertsCreated: number } {
  const db = getDb();
  const transactions = db
    .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY timestamp DESC')
    .all(userId) as unknown as TransactionRow[];

  const existingAck = new Map<string, number>();
  const oldAlerts = db
    .prepare('SELECT transaction_id, acknowledged FROM risk_alerts WHERE user_id = ?')
    .all(userId) as Array<{ transaction_id: string; acknowledged: number }>;
  for (const row of oldAlerts) {
    existingAck.set(row.transaction_id, row.acknowledged);
  }

  db.prepare('DELETE FROM risk_alerts WHERE user_id = ?').run(userId);

  let alertsCreated = 0;
  const updateRiskStmt = db.prepare('UPDATE transactions SET risk_level = ? WHERE id = ? AND user_id = ?');
  const insertAlertStmt = db.prepare(`
    INSERT INTO risk_alerts (
      id, user_id, transaction_id, risk_category, risk_score, risk_level,
      evidence, explanation, recommended_action, acknowledged, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const tx of transactions) {
    const decryptedUpi = tx.merchant_upi_encrypted
      ? decryptField(tx.merchant_upi_encrypted) || tx.merchant_upi_masked
      : tx.merchant_upi_masked;

    const evalResult = evaluateTransactionRisk(userId, {
      id: tx.id,
      amount: Number(tx.amount),
      merchant: tx.merchant,
      merchantUpi: decryptedUpi,
      category: tx.category,
      transaction_type: tx.transaction_type,
      status: tx.status,
      timestamp: tx.timestamp,
      notes: tx.notes,
    });

    updateRiskStmt.run(evalResult.risk_level, tx.id, userId);

    if (evalResult.risk_level === 'HIGH' || evalResult.risk_level === 'MEDIUM') {
      insertAlertStmt.run(
        `rsk_${crypto.randomUUID().slice(0, 12)}`,
        userId,
        tx.id,
        evalResult.risk_category,
        evalResult.risk_score,
        evalResult.risk_level,
        JSON.stringify(evalResult.evidence),
        evalResult.explanation,
        evalResult.recommended_action,
        existingAck.get(tx.id) ?? 0,
        tx.timestamp,
      );
      alertsCreated += 1;
    }
  }

  return { scanned: transactions.length, alertsCreated };
}
