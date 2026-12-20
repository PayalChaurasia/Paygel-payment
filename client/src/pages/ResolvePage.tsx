import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, FilePlus2, LifeBuoy, Search } from 'lucide-react';
import { apiRequest, formatDateTime, formatINR } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { StatusBadge } from '../components/StatusBadge';
import type { RefundRecord, SupportTicket, Transaction } from '../types';

interface DiagnosisPayload {
  transaction: Transaction;
  refund: RefundRecord | null;
  diagnosisTitle: string;
  simulatedStatusExplanation: string;
  nextStep: string;
  checklist: string[];
  realWorldEscalation: string;
  existingTickets: SupportTicket[];
}

export function ResolvePage() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [issues, setIssues] = useState<Array<Transaction & { refund?: RefundRecord | null }>>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState<DiagnosisPayload | null>(null);
  const [assistantQuery, setAssistantQuery] = useState('My ₹1,500 payment failed, but the money was deducted.');
  const [matchReason, setMatchReason] = useState<string | null>(null);
  const [issueDescription, setIssueDescription] = useState('');
  const [issueType, setIssueType] = useState('FAILED_PAYMENT_DEBITED');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const loadResolve = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        issues: Array<Transaction & { refund?: RefundRecord | null }>;
        tickets: SupportTicket[];
      }>('/resolve/overview');
      setIssues(res.issues);
      setTickets(res.tickets);

      const defaultTx = res.issues.find((i) => i.status === 'FAILED_DEBITED') || res.issues[0];
      if (defaultTx) {
        setSelectedId(defaultTx.id);
        await fetchDiagnosis(defaultTx.id);
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchDiagnosis = async (txId: string) => {
    const res = await apiRequest<{ diagnosis: DiagnosisPayload }>(`/resolve/diagnose/${txId}`);
    setDiagnosis(res.diagnosis);
    const tx = res.diagnosis.transaction;
    setIssueType(
      tx.status === 'DUPLICATE'
        ? 'DUPLICATE_CHARGE'
        : tx.status === 'FAILED_DEBITED'
          ? 'FAILED_PAYMENT_DEBITED'
          : tx.status === 'PENDING'
            ? 'PENDING_SETTLEMENT'
            : 'DELAYED_REFUND',
    );
    setIssueDescription(
      `Payment of ₹${tx.amount} to ${tx.merchant} (Ref: ${tx.transaction_reference}) shows status ${tx.status}. Requesting simulated reconciliation tracking.`,
    );
  };

  useEffect(() => {
    loadResolve();
  }, []);

  const handleAssistantMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{
      matchedTransactionId: string | null;
      diagnosis: DiagnosisPayload | null;
      matchReason: string;
    }>('/resolve/assist', {
      method: 'POST',
      body: JSON.stringify({ query: assistantQuery }),
    });
    setMatchReason(res.matchReason);
    if (res.matchedTransactionId && res.diagnosis) {
      setSelectedId(res.matchedTransactionId);
      setDiagnosis(res.diagnosis);
      const tx = res.diagnosis.transaction;
      setIssueType(
        tx.status === 'DUPLICATE'
          ? 'DUPLICATE_CHARGE'
          : tx.status === 'FAILED_DEBITED'
            ? 'FAILED_PAYMENT_DEBITED'
            : tx.status === 'PENDING'
              ? 'PENDING_SETTLEMENT'
              : 'DELAYED_REFUND',
      );
      setIssueDescription(
        `Payment of ₹${tx.amount} to ${tx.merchant} (Ref: ${tx.transaction_reference}) shows status ${tx.status}. Requesting simulated reconciliation tracking.`,
      );
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiRequest<{ ticket: SupportTicket }>('/resolve/tickets', {
        method: 'POST',
        body: JSON.stringify({
          transaction_id: selectedId || null,
          issue_type: issueType,
          description: issueDescription,
        }),
      });
      navigate(`/tickets/${res.ticket.id}`);
    } finally {
      setCreating(false);
    }
  };

  if (loading) return <div className="h-64 animate-pulse rounded-lg bg-slate-200" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{t('resolveTitle')}</h1>
        <p className="text-xs text-slate-500">
          Investigate failed-debited UPI transfers, pending refunds, and duplicate debits. Simulated support cases include real-world NPCI escalation checklists.
        </p>
      </div>

      {/* Resolution Assistant Quick Matcher */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
          <LifeBuoy className="h-3.5 w-3.5" /> Interactive Resolution Assistant
        </div>
        <form onSubmit={handleAssistantMatch} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={assistantQuery}
              onChange={(e) => setAssistantQuery(e.target.value)}
              placeholder='Describe your issue, e.g., "My ₹1,500 payment failed, but the money was deducted."'
              className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-[#0B1220] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Identify & Diagnose Transaction
          </button>
        </form>
        {matchReason && (
          <p className="mt-2 text-xs font-medium text-emerald-700">{matchReason}</p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: Issue Selector */}
        <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Payment Issues & Refunds ({issues.length})</h2>
          </div>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {issues.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  fetchDiagnosis(item.id);
                }}
                className={`w-full px-4 py-3 text-left transition-colors ${
                  selectedId === item.id ? 'bg-emerald-50/70 border-l-2 border-emerald-600' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{item.merchant}</span>
                  <span className="text-xs font-bold tabular-nums text-slate-900">{formatINR(item.amount)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <StatusBadge status={item.status} />
                  <span className="text-[11px] text-slate-500">{item.transaction_reference}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Diagnosis & Ticket Creation */}
        <div className="lg:col-span-3 space-y-5">
          {diagnosis ? (
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <StatusBadge status={diagnosis.transaction.status} />
                  <h2 className="mt-2 text-base font-bold text-slate-900">{diagnosis.diagnosisTitle}</h2>
                  <p className="text-xs text-slate-500">
                    {diagnosis.transaction.merchant} · {formatINR(diagnosis.transaction.amount)} · Ref {diagnosis.transaction.transaction_reference}
                  </p>
                </div>
                <Link
                  to={`/transactions/${diagnosis.transaction.id}`}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Full Details
                </Link>
              </div>

              <div className="rounded-md bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1.5">
                <p>{diagnosis.simulatedStatusExplanation}</p>
                <p className="font-semibold text-slate-900">Next Step: {diagnosis.nextStep}</p>
              </div>

              {diagnosis.refund && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Refund Timeline
                  </h3>
                  <div className="mt-2 space-y-2">
                    {diagnosis.refund.timeline.map((step, i) => (
                      <div key={i} className="flex gap-2.5 text-xs">
                        <CheckCircle2
                          className={`mt-0.5 h-4 w-4 shrink-0 ${step.completed ? 'text-emerald-600' : 'text-amber-500'}`}
                        />
                        <div>
                          <span className="font-semibold text-slate-900">{step.stage}</span>
                          <p className="text-slate-600">{step.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Resolution Checklist
                </h3>
                <ul className="mt-2 list-disc pl-4 space-y-1 text-xs text-slate-700">
                  {diagnosis.checklist.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900 flex gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
                <span>{diagnosis.realWorldEscalation}</span>
              </div>

              {/* Create Simulated Support Ticket Form */}
              <form onSubmit={handleCreateTicket} className="border-t border-slate-200 pt-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <FilePlus2 className="h-4 w-4 text-emerald-600" /> Create Simulated Support Case
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">Issue Type</label>
                    <select
                      value={issueType}
                      onChange={(e) => setIssueType(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs"
                    >
                      <option value="FAILED_PAYMENT_DEBITED">Failed Payment · Money Deducted</option>
                      <option value="DELAYED_REFUND">Delayed Refund</option>
                      <option value="DUPLICATE_CHARGE">Duplicate Charge</option>
                      <option value="PENDING_SETTLEMENT">Pending Settlement</option>
                      <option value="SUSPICIOUS_ACTIVITY">Suspicious Activity</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">Case Description</label>
                  <textarea
                    rows={2}
                    required
                    minLength={8}
                    value={issueDescription}
                    onChange={(e) => setIssueDescription(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {creating ? 'Logging Simulated Case...' : 'Create Support Ticket (Simulated)'}
                </button>
              </form>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-white p-6 text-xs text-slate-500">
              Select a transaction on the left to inspect its resolution status.
            </div>
          )}

          {/* Existing Support Tickets */}
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">Your Support Tickets ({tickets.length})</h3>
            <div className="mt-3 space-y-2">
              {tickets.map((tkt) => (
                <Link
                  key={tkt.id}
                  to={`/tickets/${tkt.id}`}
                  className="flex items-center justify-between rounded-md border border-slate-200 px-3.5 py-2.5 text-xs hover:bg-slate-50"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {tkt.ticket_reference} · {tkt.issue_type.replace(/_/g, ' ')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {tkt.merchant ? `${tkt.merchant} (${formatINR(tkt.amount || 0)}) · ` : ''}
                      {formatDateTime(tkt.created_at)}
                    </div>
                  </div>
                  <StatusBadge status={tkt.ticket_status} />
                </Link>
              ))}
              {tickets.length === 0 && (
                <p className="text-xs text-slate-500">
                  No support tickets yet. Select the ₹1,500 failed payment above and create one to test the case workflow.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
