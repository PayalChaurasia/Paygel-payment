import { getDb } from '../db/database.js';
import { buildPulseOverview } from './pulseService.js';
import { getPaymentIssuesAndRefunds } from './resolveService.js';

export interface WeeklyReport {
  periodStart: string;
  periodEnd: string;
  totalSpentThisWeek: number;
  usualWeeklyAverage: number;
  weeklyDeltaPercent: number;
  biggestCategory: { category: string; amount: number; sharePercent: number } | null;
  unusualTransactions: Array<{
    id: string;
    merchant: string;
    amount: number;
    risk_level: string;
    risk_score: number;
    risk_category: string;
    explanation: string;
    timestamp: string;
  }>;
  paymentProblems: Array<{
    id: string;
    transaction_reference: string;
    merchant: string;
    amount: number;
    status: string;
    timestamp: string;
  }>;
  pendingRefunds: Array<{
    id: string;
    transaction_id: string;
    merchant: string;
    refund_amount: number;
    refund_status: string;
    expected_date: string;
  }>;
  recurringExpenses: Array<{
    merchant: string;
    category: string;
    estimatedAmount: number;
    nextExpectedDate: string;
  }>;
  upcomingObligationsTotal: number;
  healthScore: number;
  healthLabel: string;
  actionableInsights: Array<{
    title: string;
    detail: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
  }>;
}

export function buildWeeklyReport(userId: string): WeeklyReport {
  const db = getDb();
  const pulse = buildPulseOverview(userId);
  const { issues, refunds } = getPaymentIssuesAndRefunds(userId);

  const now = new Date();
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  // Weekly category totals from actual last 7 days
  const weekRows = db
    .prepare(
      `SELECT category, SUM(amount) AS total
       FROM transactions
       WHERE user_id = ? AND transaction_type = 'DEBIT' AND status != 'FAILED' AND timestamp >= ?
       GROUP BY category
       ORDER BY total DESC`,
    )
    .all(userId, weekStart.toISOString()) as Array<{ category: string; total: number }>;

  const topWeekCat = weekRows[0]
    ? {
        category: weekRows[0].category,
        amount: Math.round(Number(weekRows[0].total)),
        sharePercent:
          pulse.summary.thisWeekSpend > 0
            ? Math.round((Number(weekRows[0].total) / pulse.summary.thisWeekSpend) * 100)
            : 0,
      }
    : null;

  const alertRows = db
    .prepare(
      `SELECT t.id, t.merchant, t.amount, t.timestamp, ra.risk_level, ra.risk_score, ra.risk_category, ra.explanation
       FROM risk_alerts ra
       JOIN transactions t ON t.id = ra.transaction_id
       WHERE ra.user_id = ?
       ORDER BY ra.risk_score DESC, t.timestamp DESC
       LIMIT 5`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const unusualTransactions = alertRows.map((r) => ({
    id: String(r.id),
    merchant: String(r.merchant),
    amount: Number(r.amount),
    risk_level: String(r.risk_level),
    risk_score: Number(r.risk_score),
    risk_category: String(r.risk_category),
    explanation: String(r.explanation),
    timestamp: String(r.timestamp),
  }));

  const pendingRefunds = refunds
    .filter((r) => r.refund_status !== 'COMPLETED')
    .map((r) => ({
      id: r.id,
      transaction_id: r.transaction_id,
      merchant: r.merchant || 'Merchant',
      refund_amount: r.refund_amount,
      refund_status: r.refund_status,
      expected_date: r.expected_date,
    }));

  const pendingRefundSum = pendingRefunds.reduce((s, r) => s + r.refund_amount, 0);
  const highRiskCount = unusualTransactions.filter((u) => u.risk_level === 'HIGH').length;
  const unresolvedIssuesCount = issues.filter((i) => i.status !== 'REFUND_COMPLETED').length;

  let healthScore = 92;
  healthScore -= highRiskCount * 10;
  healthScore -= Math.min(15, unresolvedIssuesCount * 5);
  if (pulse.summary.weeklyDeltaPercent > 20) healthScore -= 8;
  healthScore = Math.max(40, Math.min(98, healthScore));

  const healthLabel =
    healthScore >= 80 ? 'Strong Financial Hygiene' : healthScore >= 65 ? 'Needs Attention' : 'Action Recommended';

  const actionableInsights: WeeklyReport['actionableInsights'] = [];

  if (unusualTransactions.length > 0) {
    const topAlert = unusualTransactions[0];
    actionableInsights.push({
      title: `Review flagged ₹${topAlert.amount.toLocaleString('en-IN')} payment to ${topAlert.merchant}`,
      detail: `Paygle Shield assigned a ${topAlert.risk_level} risk score (${topAlert.risk_score}/100) under ${topAlert.risk_category}. Verify the receipt and merchant identity.`,
      priority: topAlert.risk_level === 'HIGH' ? 'HIGH' : 'MEDIUM',
    });
  }

  if (pendingRefunds.length > 0) {
    actionableInsights.push({
      title: `Track ₹${pendingRefundSum.toLocaleString('en-IN')} across ${pendingRefunds.length} pending refund(s)`,
      detail: `Open Paygle Resolve to monitor bank reconciliation dates and create or advance a simulated support case if T+5 days pass.`,
      priority: 'HIGH',
    });
  }

  actionableInsights.push({
    title: `Keep ₹${pulse.summary.upcomingRecurringTotal.toLocaleString('en-IN')} buffered for upcoming bills`,
    detail: `You have ${pulse.recurringPayments.length} recurring expenses tracked; reserving ₹${pulse.summary.upcomingRecurringTotal.toLocaleString('en-IN')} protects ₹${pulse.summary.projectedSafeDiscretionary.toLocaleString('en-IN')} for discretionary spending.`,
    priority: 'MEDIUM',
  });

  if (actionableInsights.length < 3 && topWeekCat) {
    actionableInsights.push({
      title: `Monitor ${topWeekCat.category} (${topWeekCat.sharePercent}% of weekly spend)`,
      detail: `${topWeekCat.category} reached ₹${topWeekCat.amount.toLocaleString('en-IN')} this week (${pulse.summary.weeklyDeltaPercent >= 0 ? '+' : ''}${pulse.summary.weeklyDeltaPercent}% overall weekly spending vs average).`,
      priority: 'LOW',
    });
  }

  return {
    periodStart: weekStart.toISOString(),
    periodEnd: now.toISOString(),
    totalSpentThisWeek: pulse.summary.thisWeekSpend,
    usualWeeklyAverage: pulse.summary.usualWeeklyAverage,
    weeklyDeltaPercent: pulse.summary.weeklyDeltaPercent,
    biggestCategory: topWeekCat,
    unusualTransactions,
    paymentProblems: issues.slice(0, 6).map((i) => ({
      id: i.id,
      transaction_reference: i.transaction_reference,
      merchant: i.merchant,
      amount: Number(i.amount),
      status: i.status,
      timestamp: i.timestamp,
    })),
    pendingRefunds,
    recurringExpenses: pulse.recurringPayments.slice(0, 6).map((r) => ({
      merchant: r.merchant,
      category: r.category,
      estimatedAmount: r.estimatedAmount,
      nextExpectedDate: r.nextExpectedDate,
    })),
    upcomingObligationsTotal: pulse.summary.upcomingRecurringTotal,
    healthScore,
    healthLabel,
    actionableInsights: actionableInsights.slice(0, 3),
  };
}
