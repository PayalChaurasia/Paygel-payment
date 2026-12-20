import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { logAudit } from '../utils/audit.js';
import { config } from '../config.js';

const router = Router();
router.use(requireAuth);

const consentUpdateSchema = z.object({
  granted: z.boolean(),
});

router.get('/overview', (req, res) => {
  const userId = req.user!.id;
  const db = getDb();

  const consents = db
    .prepare('SELECT id, permission_type, granted, description, timestamp FROM consent_records WHERE user_id = ? ORDER BY permission_type')
    .all(userId) as Array<Record<string, unknown>>;

  const auditLogs = db
    .prepare('SELECT id, action, resource_type, resource_id, details, timestamp FROM audit_logs WHERE user_id = ? ORDER BY timestamp DESC LIMIT 50')
    .all(userId) as Array<Record<string, unknown>>;

  res.json({
    consents: consents.map((c) => ({ ...c, granted: Boolean(c.granted) })),
    auditLogs,
    architecture: {
      implementedProtections: [
        'HttpOnly HMAC-SHA256 signed session cookies with strict server-side user_id isolation on every query.',
        'Per-user scrypt password hashing with constant-time verification.',
        'AES-256-GCM field encryption for stored merchant UPI handles (only masked VPAs returned to UI).',
        'Zod schema validation and rate limiting across API routes.',
        'PII redaction and prompt-injection delimiters (<untrusted_data>) prior to Gemini API calls.',
        'Deterministic risk scoring (rules + z-score statistics) — LLMs never invent fraud scores or initiate payments.',
        'Consent-gated AI analysis and immutable audit logging for sensitive actions.',
      ],
      plannedProductionIntegrations: [
        'HTTPS/TLS 1.3 termination with HSTS and managed KMS key rotation for AES-256 keys.',
        'Supabase/PostgreSQL Row Level Security (RLS) policies (schema prepared in supabase/schema.sql).',
        'RBI-licensed Account Aggregator (AA) consent artefacts and read-only bank statement ingestion.',
        'Official NPCI UPI Dispute Redressal API & Paytm Partner Gateway integration after formal onboarding.',
      ],
      aiKeyConfigured: Boolean(config.geminiApiKey),
    },
  });
});

router.put('/consents/:permissionType', validateBody(consentUpdateSchema), (req, res) => {
  const userId = req.user!.id;
  const permissionType = String(req.params.permissionType);
  const { granted } = req.body as z.infer<typeof consentUpdateSchema>;
  const db = getDb();

  const result = db
    .prepare('UPDATE consent_records SET granted = ?, timestamp = ? WHERE user_id = ? AND permission_type = ?')
    .run(granted ? 1 : 0, new Date().toISOString(), userId, permissionType);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Consent record not found.' });
    return;
  }

  logAudit(userId, 'UPDATE_CONSENT', 'consent_record', permissionType, `Set granted=${granted}`);
  res.json({ ok: true, permission_type: permissionType, granted });
});

router.delete('/data', (req, res) => {
  const userId = req.user!.id;
  const db = getDb();

  db.prepare('DELETE FROM financial_insights WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM risk_alerts WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM refunds WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM support_tickets WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM transactions WHERE user_id = ?').run(userId);

  logAudit(userId, 'DELETE_FINANCIAL_DATA', 'user_ledger', userId, 'User wiped personal transactions, alerts, refunds, insights, and tickets');
  res.json({
    ok: true,
    message: 'All stored financial records, risk alerts, refunds, and tickets for your account have been deleted.',
  });
});

export default router;
