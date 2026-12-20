import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { encryptField, maskUpiId, sanitizeUntrustedText } from '../utils/security.js';
import { evaluateTransactionRisk, scanAndSyncRiskAlerts, type TransactionRow } from '../services/shieldService.js';
import { logAudit } from '../utils/audit.js';

const router = Router();
router.use(requireAuth);

const simulateTxSchema = z.object({
  amount: z.number().positive().max(1000000),
  merchant: z.string().min(2).max(100),
  merchantUpi: z.string().min(4).max(100).default('merchant@upi'),
  category: z.string().min(2).max(50).default('Shopping'),
  transaction_type: z.enum(['DEBIT', 'CREDIT']).default('DEBIT'),
  status: z.enum(['SUCCESS', 'FAILED_DEBITED', 'PENDING', 'DUPLICATE']).default('SUCCESS'),
  notes: z.string().max(250).optional(),
});

router.get('/', (req, res) => {
  const userId = req.user!.id;
  const db = getDb();
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const risk = typeof req.query.risk_level === 'string' ? req.query.risk_level.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 120)));

  let sql = 'SELECT id, user_id, transaction_reference, amount, merchant, merchant_upi_masked, category, transaction_type, status, timestamp, risk_level, is_recurring, notes FROM transactions WHERE user_id = ?';
  const params: Array<string | number> = [userId];

  if (status && status !== 'ALL') {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (category && category !== 'ALL') {
    sql += ' AND category = ?';
    params.push(category);
  }
  if (risk && risk !== 'ALL') {
    sql += ' AND risk_level = ?';
    params.push(risk);
  }
  if (search) {
    sql += ' AND (LOWER(merchant) LIKE LOWER(?) OR LOWER(transaction_reference) LIKE LOWER(?) OR LOWER(category) LIKE LOWER(?))';
    const q = `%${search}%`;
    params.push(q, q, q);
  }

  sql += ' ORDER BY timestamp DESC LIMIT ?';
  params.push(limit);

  const transactions = db.prepare(sql).all(...params) as unknown as TransactionRow[];
  res.json({ transactions });
});

router.get('/:id', (req, res) => {
  const userId = req.user!.id;
  const txId = req.params.id;
  const db = getDb();

  const transaction = db
    .prepare(
      `SELECT id, user_id, transaction_reference, amount, merchant, merchant_upi_masked, category, transaction_type, status, timestamp, risk_level, is_recurring, notes
       FROM transactions WHERE id = ? AND user_id = ?`,
    )
    .get(txId, userId) as unknown as TransactionRow | undefined;

  if (!transaction) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }

  const riskAlert = db
    .prepare('SELECT * FROM risk_alerts WHERE transaction_id = ? AND user_id = ?')
    .get(txId, userId) as Record<string, unknown> | undefined;

  const liveRiskEvaluation = evaluateTransactionRisk(userId, {
    id: transaction.id,
    amount: Number(transaction.amount),
    merchant: transaction.merchant,
    merchantUpi: transaction.merchant_upi_masked,
    category: transaction.category,
    transaction_type: transaction.transaction_type,
    status: transaction.status,
    timestamp: transaction.timestamp,
    notes: transaction.notes,
  });

  const refundRaw = db
    .prepare('SELECT * FROM refunds WHERE transaction_id = ? AND user_id = ?')
    .get(txId, userId) as Record<string, unknown> | undefined;

  const ticketsRaw = db
    .prepare('SELECT * FROM support_tickets WHERE transaction_id = ? AND user_id = ? ORDER BY created_at DESC')
    .all(txId, userId) as Array<Record<string, unknown>>;

  res.json({
    transaction,
    riskAlert: riskAlert
      ? {
          ...riskAlert,
          evidence: JSON.parse(String(riskAlert.evidence || '[]')),
        }
      : null,
    liveRiskEvaluation,
    refund: refundRaw
      ? {
          ...refundRaw,
          timeline: JSON.parse(String(refundRaw.timeline || '[]')),
        }
      : null,
    tickets: ticketsRaw.map((t) => ({
      ...t,
      checklist: JSON.parse(String(t.checklist || '[]')),
      timeline: JSON.parse(String(t.timeline || '[]')),
    })),
  });
});

router.post('/simulate', validateBody(simulateTxSchema), (req, res) => {
  const userId = req.user!.id;
  const body = req.body as z.infer<typeof simulateTxSchema>;
  const db = getDb();
  const id = `tx_sim_${crypto.randomUUID().slice(0, 10)}`;
  const ref = `UPI${Math.floor(4631000000 + Math.random() * 8999999)}`;
  const nowIso = new Date().toISOString();

  const cleanMerchant = sanitizeUntrustedText(body.merchant);
  const cleanNotes = body.notes ? sanitizeUntrustedText(body.notes) : 'Simulated transaction created in prototype.';

  db.prepare(
    `INSERT INTO transactions (
      id, user_id, transaction_reference, amount, merchant, merchant_upi_encrypted,
      merchant_upi_masked, category, transaction_type, status, timestamp, risk_level,
      is_recurring, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'LOW', 0, ?, ?)`,
  ).run(
    id,
    userId,
    ref,
    body.amount,
    cleanMerchant,
    encryptField(body.merchantUpi),
    maskUpiId(body.merchantUpi),
    body.category,
    body.transaction_type,
    body.status,
    nowIso,
    cleanNotes,
    nowIso,
  );

  if (body.status === 'FAILED_DEBITED' || body.status === 'DUPLICATE') {
    const expected = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString();
    const timeline = [
      {
        stage: 'UPI Debit Captured (Simulated)',
        detail: `₹${body.amount.toLocaleString('en-IN')} debited (${ref}).`,
        timestamp: nowIso,
        completed: true,
      },
      {
        stage: 'Awaiting Bank Reconciliation',
        detail: 'Simulated issue registered in Paygle Resolve.',
        timestamp: nowIso,
        completed: false,
      },
    ];
    db.prepare(
      `INSERT INTO refunds (id, user_id, transaction_id, refund_amount, refund_status, expected_date, timeline, updated_at)
       VALUES (?, ?, ?, ?, 'DEBITED_AWAITING_RECONCILIATION', ?, ?, ?)`,
    ).run(`ref_${id}`, userId, id, body.amount, expected, JSON.stringify(timeline), nowIso);
  }

  scanAndSyncRiskAlerts(userId);
  logAudit(userId, 'SIMULATE_TRANSACTION', 'transaction', id, `Simulated ${body.status} ₹${body.amount}`);

  const created = db.prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?').get(id, userId);
  res.status(201).json({ transaction: created });
});

export default router;
