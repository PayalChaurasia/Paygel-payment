import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, LifeBuoy, ShieldAlert } from 'lucide-react';
import { apiRequest, formatDateTime, formatINR } from '../api/client';
import { RiskBadge } from '../components/RiskBadge';
import { StatusBadge } from '../components/StatusBadge';
import type { RefundRecord, RiskEvaluation, SupportTicket, Transaction } from '../types';

interface TxDetailPayload {
  transaction: Transaction;
  liveRiskEvaluation: RiskEvaluation;
  refund: RefundRecord | null;
  tickets: SupportTicket[];
}

export function TransactionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<TxDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<TxDetailPayload>(`/transactions/${id}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load transaction'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleQuickTicket = async () => {
    if (!data) return;
    setCreating(true);
    try {
      const res = await apiRequest<{ ticket: SupportTicket }>('/resolve/tickets', {
        method: 'POST',
        body: JSON.stringify({
          transaction_id: data.transaction.id,
          issue_type:
            data.transaction.status === 'DUPLICATE'
              ? 'DUPLICATE_CHARGE'
              : data.transaction.status === 'FAILED_DEBITED'
                ? 'FAILED_PAYMENT_DEBITED'
                : 'DELAYED_REFUND',
          description: `Investigating ${data.transaction.status} payment of ₹${data.transaction.amount} to ${data.transaction.merchant} (Ref: ${data.transaction.transaction_reference}).`,
        }),
      });
      navigate(`/tickets/${res.ticket.id}`);
    } finally {
      setCreating(false);
    }
  };

  if (loading) return <div className="h-64 animate-pulse rounded-lg bg-slate-200" />;
  if (error || !data) {
    return (
      <div className="space-y-3">
        <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
        </Link>
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {error || 'Transaction not found.'}
        </div>
      </div>
    );
  }

  const { transaction: tx, liveRiskEvaluation: risk, refund, tickets } = data;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Ledger
        </Link>
        <button
          type="button"
          disabled={creating}
          onClick={handleQuickTicket}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1220] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          <LifeBuoy className="h-3.5 w-3.5" />
          {creating ? 'Creating Simulated Case...' : 'Raise Simulated Support Ticket'}
        </button>
      </div>

      {/* Summary Card */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={tx.status} />
              <RiskBadge level={risk.risk_level} score={risk.risk_score} />
              <span className="text-xs text-slate-500">{tx.category}</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">{tx.merchant}</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Reference: {tx.transaction_reference} · Masked VPA: {tx.merchant_upi_masked} · {formatDateTime(tx.timestamp)}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-xs uppercase tracking-wider text-slate-500">Amount</div>
            <div className="text-3xl font-bold tabular-nums text-slate-900">
              {tx.transaction_type === 'CREDIT' ? '+' : ''}
              {formatINR(tx.amount)}
            </div>
          </div>
        </div>
        {tx.notes && (
          <div className="mt-4 rounded-md bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-medium">Note:</span> {tx.notes}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Shield Evaluation */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-emerald-600" /> Paygle Shield Risk Assessment
            </h2>
            <RiskBadge level={risk.risk_level} score={risk.risk_score} />
          </div>
          <p className="text-xs text-slate-700">{risk.explanation}</p>
          <div className="rounded-md bg-slate-50 p-3">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Evidence & Baseline</div>
            <ul className="mt-1.5 list-disc pl-4 space-y-1 text-xs text-slate-700">
              {risk.evidence.map((ev, i) => (
                <li key={i}>{ev}</li>
              ))}
            </ul>
          </div>
          <p className="text-xs font-medium text-slate-900">Recommended action: {risk.recommended_action}</p>
          <p className="text-[11px] text-slate-500">{risk.uncertainty_note}</p>
        </div>

        {/* Refund / Resolution Timeline */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-blue-600" /> Payment & Refund Timeline
          </h2>
          {refund ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-xs">
                <span>
                  Refund Status: <strong className="text-slate-900">{refund.refund_status}</strong>
                </span>
                <span>Expected: {new Date(refund.expected_date).toLocaleDateString('en-IN')}</span>
              </div>
              <div className="space-y-3 pt-1">
                {refund.timeline.map((step, i) => (
                  <div key={i} className="flex gap-3 text-xs">
                    <CheckCircle2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${step.completed ? 'text-emerald-600' : 'text-amber-500'}`}
                    />
                    <div>
                      <div className="font-semibold text-slate-900">{step.stage}</div>
                      <div className="text-slate-600">{step.detail}</div>
                      <div className="text-[11px] text-slate-400">{formatDateTime(step.timestamp)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              No refund flow attached to this transaction. If you encountered a debit issue, click "Raise Simulated Support Ticket" above or open{' '}
              <Link to="/resolve" className="text-emerald-700 font-medium hover:underline">
                Paygle Resolve
              </Link>
              .
            </p>
          )}

          {tickets.length > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <div className="text-xs font-semibold text-slate-900">Linked Support Cases</div>
              <div className="mt-2 space-y-2">
                {tickets.map((t) => (
                  <Link
                    key={t.id}
                    to={`/tickets/${t.id}`}
                    className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-900">{t.ticket_reference}</span>
                    <StatusBadge status={t.ticket_status} />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
