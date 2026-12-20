import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { seedDatabase } from '../db/seed.js';
import { hashPassword, signSessionToken, verifyPassword } from '../utils/security.js';
import { requireAuth, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { logAudit } from '../utils/audit.js';
import { config } from '../config.js';

const router = Router();
const authRateLimit = rateLimit(25, 60_000);

const demoSchema = z.object({
  account: z.enum(['aarav', 'priya']).default('aarav'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  preferred_language: z.enum(['en', 'hi', 'mr']).default('en'),
});

const languageSchema = z.object({
  preferred_language: z.enum(['en', 'hi', 'mr']),
});

function setSessionCookie(res: Parameters<Router['post']>[1] extends (...args: infer A) => unknown ? A[1] : never, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
    maxAge: 24 * 60 * 60 * 1000,
    path: '/',
  });
}

router.post('/demo', validateBody(demoSchema), (req, res) => {
  const { account } = req.body as z.infer<typeof demoSchema>;
  const email = account === 'priya' ? 'priya.demo@paygle.in' : 'aarav.demo@paygle.in';
  const db = getDb();
  const user = db
    .prepare('SELECT id, name, email, preferred_language, role, account_balance FROM users WHERE email = ?')
    .get(email) as
    | { id: string; name: string; email: string; preferred_language: string; role: string; account_balance: number }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'Demo user not found. Resetting seed may be required.' });
    return;
  }

  const token = signSessionToken({ sub: user.id, email: user.email, role: user.role });
  setSessionCookie(res, token);
  logAudit(user.id, 'DEMO_SIGN_IN', 'session', user.id, `Signed in via demo account (${account})`);
  res.json({ user, token });
});

router.post('/login', authRateLimit, validateBody(loginSchema), (req, res) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;
  const db = getDb();
  const row = db
    .prepare('SELECT id, name, email, password_hash, preferred_language, role, account_balance FROM users WHERE LOWER(email) = LOWER(?)')
    .get(email) as
    | {
        id: string;
        name: string;
        email: string;
        password_hash: string;
        preferred_language: string;
        role: string;
        account_balance: number;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    if (row) {
      logAudit(row.id, 'FAILED_LOGIN', 'session', row.id, 'Invalid password attempt');
    }
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    preferred_language: row.preferred_language,
    role: row.role,
    account_balance: row.account_balance,
  };

  const token = signSessionToken({ sub: user.id, email: user.email, role: user.role });
  setSessionCookie(res, token);
  logAudit(user.id, 'SIGN_IN', 'session', user.id, 'Signed in with email/password');
  res.json({ user, token });
});

router.post('/register', authRateLimit, validateBody(registerSchema), (req, res) => {
  const { name, email, password, preferred_language } = req.body as z.infer<typeof registerSchema>;
  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, preferred_language, role, account_balance, created_at)
     VALUES (?, ?, ?, ?, ?, 'user', ?, ?)`,
  ).run(id, name.trim(), email.toLowerCase(), hashPassword(password), preferred_language, 15000, nowIso);

  const consents = [
    ['transaction_history_read', 'Read-only access to transaction records for Pulse & Shield analysis.'],
    ['ai_financial_analysis', 'Allow Paygle AI Companion to query redacted spending, risk, and refund summaries.'],
    ['anomaly_alerts', 'Enable deterministic statistical anomaly and duplicate payment alerts.'],
    ['weekly_health_report', 'Generate weekly Paygle Pulse & Resolve summary reports.'],
  ];
  const stmt = db.prepare(
    'INSERT INTO consent_records (id, user_id, permission_type, granted, description, timestamp) VALUES (?, ?, ?, 1, ?, ?)',
  );
  for (const [perm, desc] of consents) {
    stmt.run(`cns_${crypto.randomUUID().slice(0, 10)}`, id, perm, desc, nowIso);
  }

  const user = { id, name: name.trim(), email: email.toLowerCase(), preferred_language, role: 'user', account_balance: 15000 };
  const token = signSessionToken({ sub: user.id, email: user.email, role: user.role });
  setSessionCookie(res, token);
  logAudit(id, 'REGISTER_ACCOUNT', 'user', id, 'Created new Paygle Guardian account');
  res.status(201).json({ user, token });
});

router.post('/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.patch('/language', requireAuth, validateBody(languageSchema), (req, res) => {
  const { preferred_language } = req.body as z.infer<typeof languageSchema>;
  const db = getDb();
  db.prepare('UPDATE users SET preferred_language = ? WHERE id = ?').run(preferred_language, req.user!.id);
  logAudit(req.user!.id, 'UPDATE_LANGUAGE', 'user', req.user!.id, `Changed language to ${preferred_language}`);
  res.json({ preferred_language });
});

router.post('/demo-reset', requireAuth, (req, res) => {
  const userId = req.user!.id;
  if (userId !== 'usr_aarav_demo' && userId !== 'usr_priya_demo') {
    res.status(400).json({ error: 'Demo reset is only available for built-in demo accounts.' });
    return;
  }
  seedDatabase(userId);
  logAudit(userId, 'DEMO_DATA_RESET', 'dataset', userId, 'Restored default synthetic dataset');
  const db = getDb();
  const user = db
    .prepare('SELECT id, name, email, preferred_language, role, account_balance FROM users WHERE id = ?')
    .get(userId);
  res.json({ ok: true, message: 'Synthetic demo dataset restored.', user });
});

export default router;
