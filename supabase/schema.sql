-- Paygle Guardian — PostgreSQL / Supabase Production Schema
-- Note: Local prototype runs on SQLite (node:sqlite) with identical logical entities.
-- Apply this schema to Supabase/PostgreSQL for cloud production deployment with Row Level Security.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'mr')),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  account_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_reference TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  merchant TEXT NOT NULL,
  merchant_upi_encrypted TEXT,
  merchant_upi_masked TEXT NOT NULL,
  category TEXT NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('DEBIT', 'CREDIT')),
  status TEXT NOT NULL CHECK (status IN (
    'SUCCESS', 'PENDING', 'FAILED', 'FAILED_DEBITED',
    'REFUND_INITIATED', 'REFUND_PENDING', 'REFUND_COMPLETED', 'DUPLICATE'
  )),
  timestamp TIMESTAMPTZ NOT NULL,
  risk_level TEXT NOT NULL DEFAULT 'LOW' CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH')),
  is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_time ON transactions(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_status ON transactions(user_id, status);

CREATE TABLE IF NOT EXISTS risk_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  risk_category TEXT NOT NULL,
  risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH')),
  evidence JSONB NOT NULL,
  explanation TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_alerts_user ON risk_alerts(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  refund_amount NUMERIC(12, 2) NOT NULL,
  refund_status TEXT NOT NULL CHECK (refund_status IN (
    'DEBITED_AWAITING_RECONCILIATION', 'INITIATED', 'PENDING_BANK', 'COMPLETED'
  )),
  expected_date TIMESTAMPTZ NOT NULL,
  timeline JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refunds_user ON refunds(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
  ticket_reference TEXT UNIQUE NOT NULL,
  issue_type TEXT NOT NULL,
  description TEXT NOT NULL,
  ticket_status TEXT NOT NULL CHECK (ticket_status IN (
    'OPEN', 'UNDER_REVIEW', 'BANK_RECONCILIATION', 'RESOLVED', 'CLOSED'
  )),
  checklist JSONB NOT NULL,
  timeline JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tickets_user ON support_tickets(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS financial_insights (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  insight_type TEXT NOT NULL,
  title TEXT NOT NULL,
  explanation TEXT NOT NULL,
  supporting_data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS consent_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_type TEXT NOT NULL,
  granted BOOLEAN NOT NULL,
  description TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, permission_type)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (Supabase / PostgreSQL)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE risk_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Example RLS Policies (when using Supabase Auth JWT sub == user_id)
CREATE POLICY "Users read own profile" ON users FOR SELECT USING (auth.uid()::text = id);
CREATE POLICY "Users read own transactions" ON transactions FOR ALL USING (auth.uid()::text = user_id);
CREATE POLICY "Users read own risk_alerts" ON risk_alerts FOR ALL USING (auth.uid()::text = user_id);
CREATE POLICY "Users read own refunds" ON refunds FOR ALL USING (auth.uid()::text = user_id);
CREATE POLICY "Users read own tickets" ON support_tickets FOR ALL USING (auth.uid()::text = user_id);
CREATE POLICY "Users read own insights" ON financial_insights FOR ALL USING (auth.uid()::text = user_id);
CREATE POLICY "Users read own consents" ON consent_records FOR ALL USING (auth.uid()::text = user_id);
CREATE POLICY "Users read own audit_logs" ON audit_logs FOR SELECT USING (auth.uid()::text = user_id);
