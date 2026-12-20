import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarCheck,
  LifeBuoy,
  Plus,
  Search,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { apiRequest, formatDateTime, formatINR } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { MetricCard } from '../components/MetricCard';
import { RiskBadge } from '../components/RiskBadge';
import { StatusBadge } from '../components/StatusBadge';
import type { PulseOverview, RefundRecord, RiskAlert, Transaction } from '../types';

export function DashboardPage() {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [pulse, setPulse] = useState<PulseOverview | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [alerts, setAlerts] = useState<RiskAlert[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showSimModal, setShowSimModal] = useState(false);

  // Simulator form state
  const [simMerchant, setSimMerchant] = useState('Zomato');
  const [simUpi, setSimUpi] = useState('zomato@okicici');
  const [simAmount, setSimAmount] = useState('450');
  const [simCategory, setSimCategory] = useState('Food & Dining');
  const [simStatus, setSimStatus] = useState<'SUCCESS' | 'FAILED_DEBITED' | 'PENDING' | 'DUPLICATE'>('SUCCESS');
  const [simNotes, setSimNotes] = useState('');
  const [simSubmitting, setSimSubmitting] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [pulseRes, txRes, shieldRes, resolveRes] = await Promise.all([
        apiRequest<PulseOverview>('/pulse/overview'),
        apiRequest<{ transactions: Transaction[] }>('/transactions?limit=50'),
        apiRequest<{ alerts: RiskAlert[] }>('/shield/alerts'),
        apiRequest<{ refunds: RefundRecord[] }>('/resolve/overview'),
      ]);
      setPulse(pulseRes);
      setTransactions(txRes.transactions);
      setAlerts(shieldRes.alerts);
      setRefunds(resolveRes.refunds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleSimulateTx = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimSubmitting(true);
    try {
      await apiRequest('/transactions/simulate', {
        method: 'POST',
        body: JSON.stringify({
          merchant: simMerchant,
          merchantUpi: simUpi,
          amount: Number(simAmount),
          category: simCategory,
          status: simStatus,
          notes: simNotes || undefined,
        }),
      });
      setShowSimModal(false);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not simulate transaction');
    } finally {
      setSimSubmitting(false);
    }
  };

  const filteredTx = transactions.filter((tx) => {
    const matchesStatus = statusFilter === 'ALL' || tx.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      tx.merchant.toLowerCase().includes(q) ||
      tx.transaction_reference.toLowerCase().includes(q) ||
      tx.category.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-64 rounded bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-lg bg-slate-200" />
          ))}
        </div>
        <div className="h-80 rounded-lg bg-slate-200" />
      </div>
    );
  }

  const pendingRefundList = refunds.filter((r) => r.refund_status !== 'COMPLETED');
  const pendingRefundTotal = pendingRefundList.reduce((s, r) => s + r.refund_amount, 0);
  const highRiskCount = alerts.filter((a) => a.risk_level === 'HIGH').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Welcome back, {user?.name}
          </h1>
          <p className="text-xs text-slate-500">
            Unified financial protection across Paygle Pulse, Shield, and Resolve.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSimModal(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> {t('simulatePayment')}
          </button>
          <Link
            to="/weekly-report"
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <CalendarCheck className="h-3.5 w-3.5" /> {t('navWeekly')}
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t('balanceLabel')}
          value={formatINR(pulse?.summary.accountBalance || 0)}
          hint={`Safe after upcoming bills: ${formatINR(pulse?.summary.projectedSafeDiscretionary || 0)}`}
          tone="emerald"
          icon={<Wallet className="h-4 w-4" />}
        />
        <MetricCard
          label={t('thisWeekSpend')}
          value={formatINR(pulse?.summary.thisWeekSpend || 0)}
          hint={`Usual avg: ${formatINR(pulse?.summary.usualWeeklyAverage || 0)} (${(pulse?.summary.weeklyDeltaPercent || 0) >= 0 ? '+' : ''}${pulse?.summary.weeklyDeltaPercent || 0}%)`}
          icon={<Activity className="h-4 w-4" />}
        />
        <MetricCard
          label={t('flaggedAlerts')}
          value={`${alerts.length} (${highRiskCount} High)`}
          hint="Deterministic rule & z-score detections"
          tone={highRiskCount > 0 ? 'red' : 'amber'}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <MetricCard
          label={t('pendingRefunds')}
          value={formatINR(pendingRefundTotal)}
          hint={`${pendingRefundList.length} unresolved refund / debit case(s)`}
          tone={pendingRefundList.length > 0 ? 'amber' : 'emerald'}
          icon={<LifeBuoy className="h-4 w-4" />}
        />
      </div>

      {/* Attention Banners: Shield + Resolve + AI */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Top Shield Alert */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-red-700 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" /> Paygle Shield Watch
              </span>
              {alerts[0] && <RiskBadge level={alerts[0].risk_level} score={alerts[0].risk_score} />}
            </div>
            {alerts[0] ? (
              <div className="mt-3">
                <p className="text-sm font-semibold text-slate-900">
                  {formatINR(alerts[0].amount || 0)} · {alerts[0].merchant}
                </p>
                <p className="mt-1 text-xs text-slate-600 line-clamp-3">{alerts[0].explanation}</p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">No active anomalies detected.</p>
            )}
          </div>
          <Link
            to="/shield"
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-900 hover:text-emerald-700"
          >
            Inspect in Paygle Shield <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Top Resolve Case */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
                <LifeBuoy className="h-3.5 w-3.5" /> Active Refund Watch
              </span>
              {pendingRefundList[0] && <StatusBadge status={pendingRefundList[0].tx_status || 'FAILED_DEBITED'} />}
            </div>
            {pendingRefundList[0] ? (
              <div className="mt-3">
                <p className="text-sm font-semibold text-slate-900">
                  {formatINR(pendingRefundList[0].refund_amount)} · {pendingRefundList[0].merchant}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Ref {pendingRefundList[0].transaction_reference} · Status:{' '}
                  <span className="font-medium">{pendingRefundList[0].refund_status}</span>
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">All refunds completed.</p>
            )}
          </div>
          <Link
            to="/resolve"
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-900 hover:text-emerald-700"
          >
            Open Paygle Resolve <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Top Explainable Pulse Insight */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
              <Bot className="h-3.5 w-3.5" /> Pulse Intelligence
            </span>
            {pulse?.insights[0] ? (
              <div className="mt-3">
                <p className="text-sm font-semibold text-slate-900">{pulse.insights[0].title}</p>
                <p className="mt-1 text-xs text-slate-600 line-clamp-3">{pulse.insights[0].explanation}</p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">Add transactions to generate insights.</p>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <Link
              to="/pulse"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 hover:text-emerald-700"
            >
              View Pulse <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link to="/ai" className="text-xs font-semibold text-emerald-700 hover:underline">
              Ask Paygle AI
            </Link>
          </div>
        </div>
      </div>

      {/* Transaction Ledger */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{t('recentTransactions')}</h2>
            <p className="text-xs text-slate-500">Click any transaction to inspect Shield evidence, refund timeline, or raise a ticket.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search merchant or ref..."
                className="rounded-md border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">Success</option>
              <option value="FAILED_DEBITED">Failed · Debited</option>
              <option value="PENDING">Pending</option>
              <option value="REFUND_PENDING">Refund Pending</option>
              <option value="REFUND_INITIATED">Refund Initiated</option>
              <option value="DUPLICATE">Duplicate</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 font-medium">Merchant & Reference</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Date (IST)</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Shield Risk</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTx.slice(0, 25).map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link to={`/transactions/${tx.id}`} className="font-semibold text-slate-900 hover:text-emerald-700">
                      {tx.merchant}
                    </Link>
                    <div className="text-[11px] text-slate-500">
                      {tx.transaction_reference} · {tx.merchant_upi_masked}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{tx.category}</td>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDateTime(tx.timestamp)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={tx.status} />
                  </td>
                  <td className="px-4 py-3">
                    <RiskBadge level={tx.risk_level} />
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                      tx.transaction_type === 'CREDIT' ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {tx.transaction_type === 'CREDIT' ? '+' : '-'}
                    {formatINR(tx.amount)}
                  </td>
                </tr>
              ))}
              {filteredTx.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No matching transactions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Simulate Payment Modal */}
      {showSimModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">Simulate UPI Transaction</h3>
            <p className="mt-1 text-xs text-slate-500">
              Add a simulated payment to see Paygle Shield risk scoring and Paygle Resolve update live.
            </p>
            <form onSubmit={handleSimulateTx} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Merchant Name</label>
                <input
                  type="text"
                  required
                  value={simMerchant}
                  onChange={(e) => setSimMerchant(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Amount (₹)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={simAmount}
                    onChange={(e) => setSimAmount(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Merchant UPI</label>
                  <input
                    type="text"
                    required
                    value={simUpi}
                    onChange={(e) => setSimUpi(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Category</label>
                  <select
                    value={simCategory}
                    onChange={(e) => setSimCategory(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option>Food & Dining</option>
                    <option>Shopping</option>
                    <option>Travel & Commute</option>
                    <option>Utilities</option>
                    <option>Groceries</option>
                    <option>Entertainment</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Simulated Status</label>
                  <select
                    value={simStatus}
                    onChange={(e) => setSimStatus(e.target.value as typeof simStatus)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="SUCCESS">Success</option>
                    <option value="FAILED_DEBITED">Failed (Money Deducted)</option>
                    <option value="PENDING">Pending</option>
                    <option value="DUPLICATE">Duplicate</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Notes (optional)</label>
                <input
                  type="text"
                  value={simNotes}
                  onChange={(e) => setSimNotes(e.target.value)}
                  placeholder="e.g. Urgent KYC verification link"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSimModal(false)}
                  className="rounded-md border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={simSubmitting}
                  className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {simSubmitting ? 'Saving...' : 'Create Simulated Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
