import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bot,
  CalendarCheck,
  CheckCircle2,
  LifeBuoy,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#0B1220] text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-slate-900">PAYGLE GUARDIAN</span>
              <p className="text-[11px] text-slate-500">Paytm Build for India AI Hackathon</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign In
            </Link>
            <Link
              to="/login?demo=aarav"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1220] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Launch Demo <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="bg-[#0B1220] text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Trust as a Product Feature · A Reason to Open Paytm Every Week
            </div>
            <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-5xl">
              Your Money. Your Protection. Your Intelligence.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-300 sm:text-lg">
              Payments should not end when money leaves your account. Paygle Guardian stays with you
              <strong className="text-white"> before, during, and after </strong>
              every UPI decision—detecting anomalies, resolving failed debits, and turning transaction noise into weekly clarity.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/login?demo=aarav"
                className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                Enter Interactive Demo <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#architecture"
                className="inline-flex items-center gap-2 rounded-md border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                Explore 3-Stage Protection
              </a>
            </div>
            <p className="mt-4 text-xs text-slate-400">
              Prototype disclosure: Uses synthetic Indian UPI datasets & simulated bank/NPCI dispute workflows. Does not claim live Paytm or NPCI production integration.
            </p>
          </div>
        </div>
      </section>

      {/* 3 Stages */}
      <section id="architecture" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-8">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Three-Stage Financial Protection Loop
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Deterministic statistical models + explainable AI across the entire payment lifecycle.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">1. Before Payment</span>
            <h3 className="mt-2 flex items-center gap-2 text-base font-semibold text-slate-900">
              <ShieldAlert className="h-4 w-4 text-emerald-600" /> Pre-Payment Shield Check
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Screen unfamiliar UPI IDs, abnormal transfer amounts against your historical median, and social-engineering lure keywords before pressing Pay.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">2. During Payment</span>
            <h3 className="mt-2 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Activity className="h-4 w-4 text-amber-600" /> Explainable Anomaly Signals
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Every risk score is computed deterministically using z-scores and rules—never guessed by an LLM—and presented with clear evidence and uncertainty.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">3. After Payment</span>
            <h3 className="mt-2 flex items-center gap-2 text-base font-semibold text-slate-900">
              <LifeBuoy className="h-4 w-4 text-blue-600" /> Resolve & Weekly Pulse
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Track failed-but-debited UPI payments, monitor refund reconciliation timelines, log simulated support tickets, and review weekly financial health.
            </p>
          </div>
        </div>
      </section>

      {/* Core Modules */}
      <section className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Five Integrated Modules</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Activity,
                title: 'Paygle Pulse',
                desc: 'Daily/weekly/monthly spend intelligence, recurring bill detection, and cash-flow safety buffers.',
              },
              {
                icon: ShieldAlert,
                title: 'Paygle Shield',
                desc: 'Deterministic fraud-risk rules, z-score anomaly alerts, duplicate detection, and verification checklists.',
              },
              {
                icon: LifeBuoy,
                title: 'Paygle Resolve',
                desc: 'Failed-debited diagnosis, refund lifecycle tracker, and simulated support ticket timelines.',
              },
              {
                icon: Bot,
                title: 'Paygle AI Companion',
                desc: 'Function-calling assistant in English, Hindi, and Marathi with PII redaction & voice support.',
              },
              {
                icon: CalendarCheck,
                title: 'Weekly Health Report',
                desc: 'Actionable weekly digest highlighting top spend, unusual alerts, pending refunds, and obligations.',
              },
              {
                icon: Lock,
                title: 'Security & Consent First',
                desc: 'Toggleable data permissions, AES-256 VPA encryption, prompt-injection defense, and audit logs.',
              },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.title} className="rounded-lg border border-slate-200 p-5">
                  <Icon className="h-5 w-5 text-emerald-600" />
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">{m.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{m.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-6 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Ready to test the full end-to-end hackathon demo?
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Includes 110+ synthetic Indian UPI transactions, suspicious alerts, a ₹1,500 failed debit case, and multilingual AI.
              </p>
            </div>
            <Link
              to="/login?demo=aarav"
              className="shrink-0 rounded-md bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Open Demo Workspace
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
