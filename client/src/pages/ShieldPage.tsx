import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest, formatDateTime, formatINR } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { RiskBadge } from '../components/RiskBadge';
import { StatusBadge } from '../components/StatusBadge';
import type { RiskAlert, RiskEvaluation } from '../types';

export function ShieldPage() {
  const { t } = useLanguage();
  const [alerts, setAlerts] = useState<RiskAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  // Stage 1: Before Payment pre-check state
  const [merchant, setMerchant] = useState('TechSupport Refund Desk');
  const [merchantUpi, setMerchantUpi] = useState('refundclaim@okaxis');
  const [amount, setAmount] = useState('12500');
  const [notes, setNotes] = useState('Urgent KYC verify or refund link');
  const [precheck, setPrecheck] = useState<RiskEvaluation | null>(null);
  const [checking, setChecking] = useState(false);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ alerts: RiskAlert[] }>('/shield/alerts');
      setAlerts(res.alerts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, []);

  const handleScan = async () => {
    setScanning(true);
    try {
      await apiRequest('/shield/scan', { method: 'POST' });
      await loadAlerts();
    } finally {
      setScanning(false);
    }
  };

  const handleAcknowledge = async (id: string) => {
    await apiRequest(`/shield/alerts/${id}/acknowledge`, { method: 'POST' });
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
  };

  const handlePrecheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    try {
      const res = await apiRequest<{ evaluation: RiskEvaluation }>('/shield/precheck', {
        method: 'POST',
        body: JSON.stringify({
          merchant,
          merchantUpi,
          amount: Number(amount),
          notes,
        }),
      });
      setPrecheck(res.evaluation);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{t('shieldTitle')}</h1>
          <p className="text-xs text-slate-500">
            Deterministic rules + statistical z-score anomaly detection. Unusual signals prompt verification—never false accusations.
          </p>
        </div>
        <button
          type="button"
          onClick={handleScan}
          disabled={scanning}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1220] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Scanning Ledger...' : 'Re-Run Shield Scan'}
        </button>
      </div>

      {/* Stage 1: Before Payment Pre-Check */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Stage 1 (Before Payment): Pre-Payment Risk Check
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Test any unfamiliar recipient, payment request, or amount against your personal transaction baseline before paying.
        </p>

        <form onSubmit={handlePrecheck} className="mt-4 grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
            placeholder="Recipient / Merchant"
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={merchantUpi}
            onChange={(e) => setMerchantUpi(e.target.value)}
            placeholder="UPI ID (e.g. name@bank)"
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="number"
            min="1"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (₹)"
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={checking}
            className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {checking ? 'Evaluating...' : 'Evaluate Risk Score'}
          </button>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional payment note or request message"
            className="sm:col-span-4 rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
        </form>

        {precheck && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RiskBadge level={precheck.risk_level} score={precheck.risk_score} />
                <span className="text-xs font-semibold text-slate-900">{precheck.risk_category}</span>
              </div>
              <span className="text-[11px] text-slate-500">
                Your median debit: {formatINR(precheck.metrics.user_median_debit)} · Z-score: {precheck.metrics.z_score}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-700">{precheck.explanation}</p>
            <ul className="mt-2 list-disc pl-4 space-y-1 text-xs text-slate-600">
              {precheck.evidence.map((ev, i) => (
                <li key={i}>{ev}</li>
              ))}
            </ul>
            <p className="mt-3 rounded bg-white p-2.5 text-xs font-medium text-slate-800 border border-slate-200">
              Recommended Next Step: {precheck.recommended_action}
            </p>
            <p className="mt-2 text-[11px] text-slate-500">{precheck.uncertainty_note}</p>
          </div>
        )}
      </div>

      {/* Detected Alerts List */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Flagged Transaction Alerts ({alerts.length})
        </h2>
        {loading ? (
          <div className="h-40 animate-pulse rounded-lg bg-slate-200" />
        ) : alerts.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-xs text-slate-500">
            No medium or high-risk alerts found in your current ledger.
          </div>
        ) : (
          alerts.map((alert) => (
            <div key={alert.id} className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskBadge level={alert.risk_level} score={alert.risk_score} />
                    {alert.status && <StatusBadge status={alert.status} />}
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {alert.risk_category}
                    </span>
                    <span className="text-xs text-slate-500">
                      {alert.timestamp ? formatDateTime(alert.timestamp) : ''}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">
                    {formatINR(alert.amount || 0)} · {alert.merchant}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ref: {alert.transaction_reference} · VPA: {alert.merchant_upi_masked}
                    {alert.metrics ? ` · Z-score: ${alert.metrics.z_score} · ${alert.metrics.amount_vs_median_ratio}x median` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to={`/transactions/${alert.transaction_id}`}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    View Transaction
                  </Link>
                  {alert.acknowledged ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Reviewed
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAcknowledge(alert.id)}
                      className="rounded-md bg-[#0B1220] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Mark Reviewed
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div className="rounded-md bg-slate-50 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Evidence Signals
                  </div>
                  <ul className="mt-2 list-disc pl-4 space-y-1 text-xs text-slate-700">
                    {alert.evidence.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-md bg-slate-50 p-3.5 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-600" /> Explanation & Next Step
                  </div>
                  <p className="text-xs text-slate-700">{alert.explanation}</p>
                  <p className="text-xs font-medium text-slate-900">
                    Verification step: {alert.recommended_action}
                  </p>
                </div>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Pattern anomaly is an advisory signal, not proof of fraud.
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
