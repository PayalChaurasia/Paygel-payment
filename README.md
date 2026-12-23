# 🛡️ PAYGLE GUARDIAN
### Your Money. Your Protection. Your Intelligence.

**An AI-powered financial protection and intelligence platform built for the Paytm Build for India AI Hackathon — Mumbai Edition.**

> Payments shouldn't end when money leaves your account. Paygle Guardian stays with you before, during, and after every important financial decision.

## 🚀 Overview

Digital payments have made transactions faster and more convenient, but users still face critical challenges: fraudulent payment requests, suspicious transactions, failed payments, delayed refunds, and a lack of meaningful financial guidance.

Most payment applications focus on completing transactions. **Paygle Guardian focuses on protecting the user throughout the entire financial journey.**

Built around the themes of **"A Reason to Open Paytm Every Week"** and **"Trust as a Product Feature,"** Paygle Guardian transforms financial activity into actionable intelligence through AI-powered assistance, deterministic fraud detection, payment resolution tracking, and personalized financial insights.

Our goal is simple:

**Move beyond payments. Build financial confidence.**

---

## 💡 The Problem We're Solving

Users frequently encounter problems that existing payment experiences don't fully address:

- **Before payment:** How can users identify suspicious UPI IDs or potentially fraudulent payment requests?
- **During payment:** How can unusual transaction patterns be identified before they become serious financial risks?
- **After payment:** What happens when money is deducted but the transaction fails?
- **Financial awareness:** How can users understand their spending habits and prepare for upcoming expenses?
- **Customer support:** How can users get clear, actionable guidance instead of navigating complicated complaint processes?

## 🎯 Our Solution

Paygle Guardian provides six interconnected modules that turn everyday payment activity into a smarter financial protection experience.

## ✨ Core Features

### 1. Paygle Pulse — Financial Intelligence
**Understand your money before it disappears.**

- Incoming and outgoing cash-flow analysis.
- Daily and weekly spending visualizations.
- 30-day category-wise expense breakdown.
- Automatic recurring payment detection.
- Upcoming 14-day financial obligations.
- Safe discretionary balance calculation.
- Explainable, personalized spending insights.

**Key value:** Helps users understand where their money goes and how much they can safely spend.

Implementation:
- Frontend: `client/src/pages/PulsePage.tsx`
- Backend: `server/src/services/pulseService.ts`

### 2. Paygle Shield — Intelligent Payment Protection
**Your first line of defence against suspicious payments.**

**Before Payment**
- Interactive pre-payment risk assessment.
- Unfamiliar UPI ID detection.
- Unusual transaction amount checks.
- Social-engineering keyword detection.
- Actionable verification recommendations.

**During and After Payment**
- Deterministic fraud detection rules.
- Statistical Z-score anomaly detection.
- Risk categories and explainable risk scores.
- Verifiable evidence behind each alert.
- Uncertainty-aware explanations and recommended actions.

Importantly, risk scores are generated using defined rules and statistical analysis, not invented by an LLM.

**Key value:** Makes payment risks easier to understand before users make potentially harmful decisions.

Implementation:
- Frontend: `client/src/pages/ShieldPage.tsx`
- Backend: `server/src/services/shieldService.ts`

### 3. Paygle Resolve — Payment & Refund Recovery
**Because a failed payment should never leave users confused.**

Tracks the complete simulated payment lifecycle:

`SUCCESS` · `PENDING` · `FAILED` · `FAILED_DEBITED` · `REFUND_INITIATED` · `REFUND_PENDING` · `REFUND_COMPLETED` · `DUPLICATE`

Features:
- Intelligent payment issue diagnosis.
- Failed-but-debited transaction identification.
- Refund status and timeline tracking.
- AI-assisted resolution guidance.
- Simulated support ticket generation.
- Unique case IDs (`PG-CASE-XXXXXX`).
- Step-by-step reconciliation simulation.
- NPCI and RBI Ombudsman escalation guidance.

**Key value:** Gives users visibility into payment problems and a structured path towards resolution.

Implementation:
- Frontend: `client/src/pages/ResolvePage.tsx`
- Backend: `server/src/services/resolveService.ts`

### 4. Paygle AI Companion — Your Personal Financial Assistant
**Ask questions about your money. Get answers grounded in your financial data.**

A multilingual financial assistant supporting:
- English
- हिन्दी
- मराठी

The assistant uses seven structured ledger tools:

1. `get_transactions`
2. `analyse_spending`
3. `get_pending_refunds`
4. `analyse_transaction_risk`
5. `get_upcoming_expenses`
6. `create_support_ticket`
7. `get_support_ticket_status`

Additional capabilities:
- Google Gemini API integration.
- Function calling for structured financial operations.
- PII redaction.
- Voice input and output using the Web Speech API, where supported.
- Tool execution traces for transparency.
- Deterministic, data-backed fallback when the Gemini API key is unavailable.

**Example user query:**

"Analyse my financial activity and tell me what I should be careful about this week."

The assistant uses available financial tools to generate a response based on actual demo ledger records rather than fabricating transaction figures.

Implementation:
- Frontend: `client/src/pages/AiCompanionPage.tsx`
- Backend: `server/src/services/aiService.ts`

### 5. Weekly Financial Health Report
**A reason to check your financial health every week.**

Provides a consolidated financial report containing:

- Weekly financial health score.
- Highest-spending category.
- Unusual transaction alerts.
- Payment problems and pending refunds.
- Upcoming recurring obligations.
- Three prioritized financial recommendations.

**Key value:** Converts transaction history into practical actions users can take to improve their financial habits.

Implementation:
- Frontend: `client/src/pages/WeeklyReportPage.tsx`
- Backend: `server/src/services/weeklyReportService.ts`

### 6. Security & Privacy — Trust by Design
**Financial intelligence should never come at the cost of user privacy.**

Features:
- User-controlled consent settings.
- Toggleable AI financial analysis permissions.
- Audit log viewer.
- Consent enforcement for protected AI operations.
- Data wipe workflow.
- One-click synthetic demo data restoration.
- Transparent disclosure of implemented and planned security capabilities.

**Key value:** Gives users visibility and control over how their financial information is accessed.

Implementation:
- Frontend: `client/src/pages/SecuritySettingsPage.tsx`
- Backend: `server/src/routes/securityRoutes.ts`

---

## 🏗️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4 |
| Visualizations | Recharts |
| Icons | Lucide React |
| Routing | React Router |
| Backend | Node.js, Express, TypeScript |
| Validation | Zod |
| Database | SQLite (`node:sqlite`) |
| Cloud-ready schema | PostgreSQL / Supabase |
| AI Engine | Google Gemini 2.5 Flash |
| AI Integration | Function Calling |
| Voice | Web Speech API |

### Architecture

```text
              USER
                |
                v
       PAYGLE GUARDIAN UI
        React + TypeScript
                |
                v
         EXPRESS REST API
                |
       +--------+---------+
       |        |         |
       v        v         v
     PULSE    SHIELD    RESOLVE
       |        |         |
       +--------+---------+
                |
       +--------+---------+
       |                  |
       v                  v
   AI COMPANION       FINANCIAL
   GEMINI API         DATABASE
       |                  |
       v                  v
  7 LEDGER TOOLS     SQLITE / SEED DATA
       |
       v
  WEEKLY REPORT
  SECURITY & PRIVACY
```

---

## ⚙️ Getting Started

### Prerequisites

- Node.js and npm.
- Git.
- A code editor such as VS Code.

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd paygle-guardian
```

### 2. Configure Environment Variables

Copy the example environment file:

```bash
cp .env.example .env
```

Add your Gemini API key if you want live Gemini-powered responses:

```env
GEMINI_API_KEY=your_gemini_api_key
```

The Gemini integration is optional. Without the key, the application automatically uses its deterministic, tool-backed local engine.

### 3. Install Dependencies

```bash
npm install
npm --prefix server install
npm
