# PAYGLE GUARDIAN

**Your Money. Your Protection. Your Intelligence.**  
*Paytm Build for India AI Hackathon — Mumbai Edition*

> "Payments should not end when money leaves your account. Paygle stays with you before, during and after every important financial decision."

Paygle Guardian is an AI-powered financial protection and intelligence platform built around the theme **"A reason to open Paytm every week"** and **"Trust as a product feature."**

---

## Core Modules

1. **Paygle Pulse (`client/src/pages/PulsePage.tsx`, `server/src/services/pulseService.ts`)**
   - Total incoming/outgoing cash flow, daily & weekly Recharts visualizations, 30-day category breakdown, recurring bill detection, 14-day upcoming obligations reserve, safe discretionary balance, and explainable spending insights.
2. **Paygle Shield (`client/src/pages/ShieldPage.tsx`, `server/src/services/shieldService.ts`)**
   - **Before Payment**: Interactive Pre-Payment Risk Check for unfamiliar UPI IDs, abnormal amounts, and social-engineering keywords.
   - **During / After Payment**: Deterministic fraud rules + statistical z-score anomaly detection (never LLM-invented scores) returning risk category, score, verifiable evidence, uncertainty-aware explanation, and verification steps.
3. **Paygle Resolve (`client/src/pages/ResolvePage.tsx`, `server/src/services/resolveService.ts`)**
   - Tracks `SUCCESS`, `PENDING`, `FAILED`, `FAILED_DEBITED`, `REFUND_INITIATED`, `REFUND_PENDING`, `REFUND_COMPLETED`, and `DUPLICATE` payments.
   - Includes a resolution assistant, refund timelines, simulated support ticket creation (`PG-CASE-XXXXXX`), and real-world NPCI/RBI Ombudsman escalation guidance.
4. **Paygle AI Companion (`client/src/pages/AiCompanionPage.tsx`, `server/src/services/aiService.ts`)**
   - Multilingual (**English, Hindi, Marathi**) assistant backed by 7 structured ledger tools (`get_transactions`, `analyse_spending`, `get_pending_refunds`, `analyse_transaction_risk`, `get_upcoming_expenses`, `create_support_ticket`, `get_support_ticket_status`), PII redaction, Web Speech API voice input/output where supported, and a deterministic data-backed fallback when `GEMINI_API_KEY` is omitted.
5. **Weekly Financial Health Report (`client/src/pages/WeeklyReportPage.tsx`, `server/src/services/weeklyReportService.ts`)**
   - Weekly payment health score, top category, unusual alerts, payment problems, pending refunds, upcoming recurring obligations, and 3 prioritized actions.
6. **Security & Permissions (`client/src/pages/SecuritySettingsPage.tsx`, `server/src/routes/securityRoutes.ts`)**
   - Toggleable consent controls, audit log viewer, implemented vs. planned security disclosure, data wipe workflow, and one-click demo data restore.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons, React Router
- **Backend**: Node.js (v26 LTS), Express, TypeScript, Zod, Helmet, `node:sqlite`
- **Cloud Schema Ready**: PostgreSQL / Supabase RLS schema included in `supabase/schema.sql`
- **AI**: Google Gemini API (`gemini-2.5-flash`) with function calling + local deterministic fallback

---

## Setup & Running Locally

### 1. Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
*(Optional)* Set `GEMINI_API_KEY` in `.env` for live Gemini synthesis. Without a key, Paygle AI automatically runs its deterministic tool-backed local engine—never fabricating numbers.

### 2. Install & Run
```bash
npm install
npm --prefix server install
npm --prefix client install
npm run dev
```
- Frontend dev server: `http://localhost:5173`
- Backend REST API: `http://localhost:4000`

### 3. Run Automated Tests
```bash
npm test
```

### 4. Database Setup
- **Local Development**: Automatically initializes and seeds `./server/data/paygle.db` on startup (`server/src/db/seed.ts`) with 110+ synthetic Indian UPI transactions for `aarav.demo@paygle.in` and 44 isolated transactions for `priya.demo@paygle.in`.
- **Supabase / PostgreSQL**: Run `supabase/schema.sql` in your Supabase SQL Editor to provision tables, constraints, indexes, and Row Level Security policies.

---

## Flagship Demo Walkthrough (Judge Script)

1. Open `http://localhost:5173` and click **Enter Interactive Demo** (signs in as **Aarav Kulkarni**; password for manual login is `PaygleDemo@2026`).
2. Review the **Dashboard** KPIs, recent ledger, and simulate a custom UPI payment if desired.
3. Open **Paygle Shield**: inspect the flagged late-night `₹14,800` transfer and duplicate `₹2,499` debit, then test the **Pre-Payment Risk Check** with an unfamiliar UPI ID.
4. Open **Paygle Resolve**: query *"My ₹1,500 payment failed, but the money was deducted"*, inspect the IRCTC `FAILED_DEBITED` diagnosis and refund timeline, and click **Create Support Ticket (Simulated)**. On the ticket detail page, click **Simulate Next Reconciliation Step**.
5. Open **Paygle AI**: ask *"Analyse my financial activity and tell me what I should be careful about this week."* Toggle between **English**, **हिन्दी**, and **मराठी** to see live multilingual responses and tool execution traces.
6. Open **Weekly Report** to inspect the weekly health score and 3 prioritized actions.
7. Open **Security & Privacy** to revoke `ai_financial_analysis`, verify AI blocks ledger reads, inspect the audit log, and restore consent or reset demo data.

---

## API Reference

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/health` | `GET` | Service health & AI configuration status |
| `/api/auth/demo` | `POST` | One-click demo sign-in (`aarav` \| `priya`) |
| `/api/auth/login` / `register` / `logout` / `me` | `POST`/`GET` | Session auth |
| `/api/auth/demo-reset` | `POST` | One-click synthetic dataset reset |
| `/api/transactions` / `/:id` / `/simulate` | `GET`/`POST` | Ledger queries, details & live simulation |
| `/api/pulse/overview` | `GET` | Cash-flow, categories, recurring bills & insights |
| `/api/shield/alerts` / `/scan` / `/precheck` | `GET`/`POST` | Deterministic risk evaluation & alerts |
| `/api/resolve/overview` / `/diagnose/:id` | `GET` | Payment problem diagnosis & refund tracker |
| `/api/resolve/tickets` / `/:id` / `/:id/advance` | `GET`/`POST` | Simulated support case management |
| `/api/ai/chat` | `POST` | Multilingual tool-grounded AI companion |
| `/api/reports/weekly` | `GET` | Weekly Financial Health Report |
| `/api/security/overview` / `/consents/:type` / `/data` | `GET`/`PUT`/`DELETE` | Consent management, audit logs & wipe |

---

## Known Limitations & Future Roadmap

- **Synthetic Data & Simulated Resolution**: All UPI transactions, bank reconciliation timelines, and support tickets are simulated locally. No real Paytm, NPCI, or bank APIs are called.
- **Voice Support**: Voice input/output relies on the browser's Web Speech API (`SpeechRecognition` / `speechSynthesis`), which varies across browsers.
- **Future Roadmap**: RBI Account Aggregator (AA) integration, Paytm UPI partner API webhooks, merchant-verified VPA registry lookup, and Supabase RLS production deployment.
