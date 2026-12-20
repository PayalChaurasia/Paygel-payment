import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { evaluateTransactionRisk, scanAndSyncRiskAlerts } from '../services/shieldService.js';
import { logAudit } from '../utils/audit.js';

const router = Router();
router.use(requireAuth);

const precheckSchema = z.object({
  amount: z.number().positive().max(1000000),
  merchant: z.string().min(2).max(120),
  merchantUpi: z.string().min(3).max(120).optional(),
  category: z.string().default('Shopping'),
  notes: z.string().max(300).optional(),
});

router.get('/alerts', (req, res) => {
  const userId = req.user!.id;
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ra.*, t.transaction_reference, t.amount, t.merchant, t.merchant_upi_masked, t.category, t.status, t.timestamp, t.transaction_type, t.notes
       FROM risk_alerts ra
       JOIN transactions t ON t.id = ra.transaction_id
       WHERE ra.user_id = ?
       ORDER BY ra.risk_score DESC, t.timestamp DESC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const alerts = rows.map((r) => {
    const evalMetrics = evaluateTransactionRisk(userId, {
      id: String(r.transaction_id),
      amount: Number(r.amount),
      merchant: String(r.merchant),
      merchantUpi: String(r.merchant_upi_masked),
      category: String(r.category),
      transaction_type: (String(r.transaction_type) as 'DEBIT' | 'CREDIT') || 'DEBIT',
      status: String(r.status),
      timestamp: String(r.timestamp),
      notes: r.notes ? String(r.notes) : null,
    }).metrics;

    return {
      ...r,
      evidence: JSON.parse(String(r.evidence || '[]')),
      acknowledged: Boolean(r.acknowledged),
      metrics: evalMetrics,
    };
  });

  res.json({ alerts });
});

router.post('/scan', (req, res) => {
  const userId = req.user!.id;
  const result = scanAndSyncRiskAlerts(userId);
  logAudit(userId, 'SHIELD_SCAN', 'risk_alerts', userId, `Scanned ${result.scanned} transactions, flagged ${result.alertsCreated}`);
  res.json(result);
});

router.post('/precheck', validateBody(precheckSchema), (req, res) => {
  const userId = req.user!.id;
  const body = req.body as z.infer<typeof precheckSchema>;
  const evaluation = evaluateTransactionRisk(userId, {
    amount: body.amount,
    merchant: body.merchant,
    merchantUpi: body.merchantUpi,
    category: body.category,
    transaction_type: 'DEBIT',
    timestamp: new Date().toISOString(),
    notes: body.notes,
  });
  logAudit(userId, 'SHIELD_PRECHECK', 'pre_payment_check', null, `Checked ₹${body.amount} to ${body.merchant}`);
  res.json({ evaluation });
});

router.post('/alerts/:id/acknowledge', (req, res) => {
  const userId = req.user!.id;
  const db = getDb();
  const result = db
    .prepare('UPDATE risk_alerts SET acknowledged = 1 WHERE id = ? AND user_id = ?')
    .run(req.params.id, userId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Risk alert not found.' });
    return;
  }

  logAudit(userId, 'ACKNOWLEDGE_RISK_ALERT', 'risk_alert', req.params.id, 'User reviewed and acknowledged alert');
  res.json({ ok: true });
});

export default router;
