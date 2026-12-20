import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FastForward, Info } from 'lucide-react';
import { apiRequest, formatDateTime, formatINR } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import type { SupportTicket } from '../types';

export function TicketDetailPage() {
  const { id } = useParams();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<{ ticket: SupportTicket }>(`/resolve/tickets/${id}`)
      .then((res) => setTicket(res.ticket))
      .finally(() => setLoading(false));
  }, [id]);

  const handleAdvance = async () => {
    if (!ticket) return;
    setAdvancing(true);
    try {
      const res = await apiRequest<{ ticket: SupportTicket }>(`/resolve/tickets/${ticket.id}/advance`, {
        method: 'POST',
      });
      setTicket(res.ticket);
    } finally {
      setAdvancing(false);
    }
  };

  if (loading) return <div className="h-64 animate-pulse rounded-lg bg-slate-200" />;
  if (!ticket) {
    return (
      <div className="space-y-3">
        <Link to="/resolve" className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Paygle Resolve
        </Link>
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          Support ticket not found.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/resolve" className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Paygle Resolve
        </Link>
        {ticket.ticket_status !== 'RESOLVED' && (
          <button
            type="button"
            disabled={advancing}
            onClick={handleAdvance}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <FastForward className="h-3.5 w-3.5" />
            {advancing ? 'Updating...' : 'Simulate Next Reconciliation Step'}
          </button>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">{ticket.ticket_reference}</span>
              <StatusBadge status={ticket.ticket_status} />
            </div>
            <h1 className="mt-1 text-xl font-bold text-slate-900">{ticket.issue_type.replace(/_/g, ' ')}</h1>
            <p className="text-xs text-slate-500">
              Created {formatDateTime(ticket.created_at)}
              {ticket.merchant ? ` · Linked: ${ticket.merchant} (${formatINR(ticket.amount || 0)})` : ''}
            </p>
          </div>
          {ticket.transaction_id && (
            <Link
              to={`/transactions/${ticket.transaction_id}`}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Inspect Transaction
            </Link>
          )}
        </div>

        <p className="rounded-md bg-slate-50 p-3.5 text-xs text-slate-700">{ticket.description}</p>

        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900 flex gap-2">
          <Info className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            Simulated Prototype Case: This ticket demonstrates Paygle Resolve’s triage workflow and does not file an actual NPCI or bank complaint.
          </span>
        </div>

        <div className="grid gap-6 md:grid-cols-2 pt-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Action Checklist</h2>
            <ul className="mt-3 space-y-2 text-xs text-slate-700">
              {ticket.checklist.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Case Timeline</h2>
            <div className="mt-3 space-y-3">
              {ticket.timeline.map((step, idx) => (
                <div key={idx} className="border-l-2 border-emerald-500 pl-3 text-xs">
                  <div className="font-semibold text-slate-900">{step.step}</div>
                  <div className="text-slate-600">{step.detail}</div>
                  <div className="text-[11px] text-slate-400">{formatDateTime(step.timestamp)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
