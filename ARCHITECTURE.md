# PAYGLE GUARDIAN — System Architecture

## 1. Architectural Overview

Paygle Guardian uses a layered client–server architecture separating UI rendering, API validation, deterministic statistical risk & cash-flow analytics, LLM orchestration, and encrypted local storage.

```mermaid
flowchart TB
  User["User Browser (React + TypeScript + Tailwind + Recharts)"]
  API["Express REST API (Helmet, CORS, Rate Limit, Cookie Auth, Zod)"]
  Pulse["Pulse Service (Spending, Recurring, Cash-Flow Forecast)"]
  Shield["Shield Service (Deterministic Rules + Z-Score Statistics)"]
  Resolve["Resolve Service (Refund Tracker & Simulated Support Cases)"]
  AI["AI Companion Service (PII Redaction, Prompt Isolation, Tool Calling)"]
  DB[("SQLite (node:sqlite) / PostgreSQL (supabase/schema.sql)")]
  Gemini["Google Gemini API (Optional Server-Side Synthesis)"]

  User -->|HTTPS/JSON + HttpOnly Cookie| API
  API --> Pulse
  API --> Shield
  API --> Resolve
  API --> AI
  Pulse --> DB
  Shield --> DB
  Resolve --> DB
  AI -->|Structured Tools| Pulse
  AI -->|Structured Tools| Shield
  AI -->|Structured Tools| Resolve
  AI -->|Redacted Context Only| Gemini
```

## 2. Database Schema

The local prototype uses built-in `node:sqlite` (`server/src/db/database.ts`), while `supabase/schema.sql` provides the matching PostgreSQL/Supabase migration with Row Level Security (RLS) policies:

- `users`: profile, scrypt password hash, preferred language (`en`, `hi`, `mr`), account balance.
- `transactions`: UPI reference, amount, merchant, AES-256-GCM encrypted VPA (`merchant_upi_encrypted`), masked VPA (`merchant_upi_masked`), category, debit/credit type, status, timestamp, risk level, recurring flag.
- `risk_alerts`: deterministic risk category, score (0–96), risk level, verifiable evidence array, uncertainty-aware explanation, recommended action, acknowledgement state.
- `refunds`: linked transaction ID, refund amount, status (`DEBITED_AWAITING_RECONCILIATION`, `INITIATED`, `PENDING_BANK`, `COMPLETED`), expected date, stage timeline.
- `support_tickets`: unique reference (`PG-CASE-XXXXXX`), linked transaction ID, issue type, status, action checklist, simulated timeline.
- `financial_insights`: cached explainable Pulse insights with supporting metrics JSON.
- `consent_records`: user-toggleable permissions (`transaction_history_read`, `ai_financial_analysis`, `anomaly_alerts`, `weekly_health_report`).
- `audit_logs`: immutable log of sign-ins, scans, AI queries, consent toggles, ticket actions, and data wipes.

## 3. Security & AI Safety Boundaries

### Implemented in Prototype
- **Authentication & Isolation**: Signed HMAC-SHA256 `HttpOnly` session cookies; every query filters strictly by authenticated `req.user.id`.
- **Password & Field Protection**: Per-user `scrypt` password hashing (`crypto.timingSafeEqual`) and AES-256-GCM encryption for stored UPI VPA handles.
- **Deterministic Risk Integrity**: `shieldService.ts` computes all risk scores from rules + z-scores; the LLM is never permitted to invent risk scores or initiate payments.
- **Prompt-Injection & PII Protection**: `redactPiiForAi()` strips emails, phone numbers, PANs, account numbers, and UPI VPAs; `sanitizeUntrustedText()` filters instruction-override phrases and wraps merchant text in `<untrusted_data>` delimiters.
- **Consent Enforcement**: Revoking `ai_financial_analysis` immediately prevents `aiService.ts` from reading user ledger tools.

### Planned Production Integrations
- TLS 1.3 + HSTS termination and KMS-backed key rotation.
- Supabase/PostgreSQL RLS enforcement via `supabase/schema.sql`.
- RBI-licensed Account Aggregator (AA) consent artefacts for real read-only bank statement ingestion.
- Official NPCI UPI Dispute Redressal API & Paytm Partner Gateway integration post-onboarding.
