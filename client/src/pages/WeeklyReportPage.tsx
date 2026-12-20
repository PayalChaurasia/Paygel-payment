import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, LifeBuoy, ShieldAlert, TrendingUp } from 'lucide-react';
import { apiRequest, formatDateTime, formatINR } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { MetricCard } from '../components/MetricCard';
import { RiskBadge } from '../components/RiskBadge';
import { StatusBadge } from '../components/StatusBadge';
import type { WeeklyReport } from '../types';

export function WeeklyReportPage() {
  const { t } = useLanguage();
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ report: WeeklyReport }>('/reports/weekly')
      .then((res) => setReport(res.report))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load weekly report'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="h-64 animate-pulse rounded-lg bg-slate-200" />;
  if (error || !report) {
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-4 text-xs text-red-700">
        {error || 'Report unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-lg border border-slate-800 bg-[#0B1220] p-6 text-white">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <CalendarCheck className="h-4 w-4" /> A Reason to Open Paytm Every Week
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{t('weeklyReportTitle')}</h1>
            <p className="mt-1 text-xs text-slate-400">
              Window: {new Date(report.periodStart).toLocaleDateString('en-IN')} –{' '}
              {new Date(report.periodEnd).toLocaleDateString('en-IN')}
            </p>
          </div>
          <div className="rounded-lg border border-slate-700 bg-slate-900 px-5 py-3 text-left sm:text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Payment Health Score</div>
            <div className="text-3xl font-bold tabular-nums text-emerald-400">{report.healthScore}/100</div>
            <div className="text-xs text-slate-300">{report.healthLabel}</div>
          </div>
        </div>
      </div>

      {/* Core Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total Money Spent (7d)"
          value={formatINR(report.totalSpentThisWeek)}
          hint={`Usual weekly avg: ${formatINR(report.usualWeeklyAverage)} (${report.weeklyDeltaPercent >= 0 ? '+' : ''}${report.weeklyDeltaPercent}%)`}
        />
        <MetricCard
          label="Biggest Spending Category"
          value={report.biggestCategory ? report.biggestCategory.category : 'None'}
          hint={
            report.biggestCategory
              ? `${formatINR(report.biggestCategory.amount)} (${report.biggestCategory.sharePercent}% of week)`
              : 'No debits recorded'
          }
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <MetricCard
          label="Pending Refunds"
          value={`${report.pendingRefunds.length}`}
          hint={`Total ${formatINR(report.pendingRefunds.reduce((s, r) => s + r.refund_amount, 0))} awaiting credit`}
          tone={report.pendingRefunds.length > 0 ? 'amber' : 'emerald'}
          icon={<LifeBuoy className="h-4 w-4" />}
        />
        <MetricCard
          label="Upcoming Obligations (14d)"
          value={formatINR(report.upcomingObligationsTotal)}
          hint={`${report.recurringExpenses.length} recurring items tracked`}
          tone="amber"
        />
      </div>

      {/* Three Actionable Insights */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Three Actionable Insights for This Week</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {report.actionableInsights.map((ins, i) => (
            <div key={i} className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500">ACTION #{i + 1}</span>
                <RiskBadge level={ins.priority} />
              </div>
              <h3 className="mt-2 text-sm font-semibold text-slate-900">{ins.title}</h3>
              <p className="mt-1.5 text-xs text-slate-600">{ins.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Unusual Transactions & Payment Problems */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-red-600" /> Unusual Transactions
            </h2>
            <Link to="/shield" className="text-xs font-medium text-emerald-700 hover:underline">
              Open Shield
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {report.unusualTransactions.map((tx) => (
              <Link
                key={tx.id}
                to={`/transactions/${tx.id}`}
                className="block rounded-md border border-slate-200 p-3 hover:bg-slate-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{tx.merchant}</span>
                  <div className="flex items-center gap-2">
                    <RiskBadge level={tx.risk_level} score={tx.risk_score} />
                    <span className="text-xs font-bold tabular-nums">{formatINR(tx.amount)}</span>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-600">{tx.explanation}</p>
              </Link>
            ))}
            {report.unusualTransactions.length === 0 && (
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" /> No unusual transactions flagged.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <LifeBuoy className="h-4 w-4 text-amber-600" /> Payment Problems & Pending Refunds
            </h2>
            <Link to="/resolve" className="text-xs font-medium text-emerald-700 hover:underline">
              Open Resolve
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {report.paymentProblems.map((p) => (
              <Link
                key={p.id}
                to={`/transactions/${p.id}`}
                className="flex items-center justify-between rounded-md border border-slate-200 p-3 text-xs hover:bg-slate-50"
              >
                <div>
                  <div className="font-semibold text-slate-900">{p.merchant}</div>
                  <div className="text-[11px] text-slate-500">
                    {p.transaction_reference} · {formatDateTime(p.timestamp)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={p.status} />
                  <span className="font-bold tabular-nums">{formatINR(p.amount)}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Recurring Expenses */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Recurring Expenses & Upcoming Obligations</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {report.recurringExpenses.map((r) => (
            <div key={r.merchant} className="rounded-md border border-slate-200 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{r.merchant}</span>
                <span className="font-bold tabular-nums">{formatINR(r.estimatedAmount)}</span>
              </div>
              <div className="mt-1 text-slate-500">
                {r.category} · Due {new Date(r.nextExpectedDate).toLocaleDateString('en-IN')}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
