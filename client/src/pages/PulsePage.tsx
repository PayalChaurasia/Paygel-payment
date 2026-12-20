import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CalendarClock, Info, TrendingUp } from 'lucide-react';
import { apiRequest, formatINR } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { MetricCard } from '../components/MetricCard';
import type { PulseOverview } from '../types';

const COLORS = ['#059669', '#0284c7', '#d97706', '#6366f1', '#dc2626', '#64748b'];

export function PulsePage() {
  const { t } = useLanguage();
  const [pulse, setPulse] = useState<PulseOverview | null>(null);
  const [granularity, setGranularity] = useState<'daily' | 'weekly'>('daily');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<PulseOverview>('/pulse/overview')
      .then(setPulse)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load Pulse'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="h-64 animate-pulse rounded-lg bg-slate-200" />;
  if (error || !pulse) {
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-4 text-xs text-red-700">
        {error || 'No Pulse data available.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{t('pulseTitle')}</h1>
        <p className="text-xs text-slate-500">
          Every figure below is calculated directly from your stored transaction ledger—never fabricated.
        </p>
      </div>

      {/* KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total Incoming (Confirmed)"
          value={formatINR(pulse.summary.totalIncoming)}
          hint="Verified credits in ledger"
          tone="emerald"
        />
        <MetricCard
          label="Total Outgoing (Confirmed)"
          value={formatINR(pulse.summary.totalOutgoing)}
          hint={`${pulse.summary.transactionCount} total ledger entries`}
        />
        <MetricCard
          label="Upcoming Recurring (14d Forecast)"
          value={formatINR(pulse.summary.upcomingRecurringTotal)}
          hint={`Estimate across ${pulse.recurringPayments.length} recurring merchants`}
          tone="amber"
          icon={<CalendarClock className="h-4 w-4" />}
        />
        <MetricCard
          label="Safe Discretionary (Projected)"
          value={formatINR(pulse.summary.projectedSafeDiscretionary)}
          hint={`From ${formatINR(pulse.summary.accountBalance)} balance`}
          tone="emerald"
          icon={<TrendingUp className="h-4 w-4" />}
        />
      </div>

      {/* 14-Day Forecast Methodology Banner */}
      {pulse.forecast && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-block rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900 mr-2">
              Statistical Forecast
            </span>
            <strong>Projected 14-Day Total Outflow: {formatINR(pulse.forecast.totalProjected14DayOutflow)}</strong>
            <span className="ml-2 text-amber-900">{pulse.forecast.methodology}</span>
          </div>
        </div>
      )}

      {/* Explainable Insights */}
      <div className="grid gap-4 md:grid-cols-3">
        {pulse.insights.map((ins) => (
          <div key={ins.id} className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                <Info className="h-3.5 w-3.5" /> {ins.insight_type.replace('_', ' ')}
              </div>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                  ins.fact_type === 'PREDICTION'
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {ins.fact_type === 'PREDICTION' ? 'Prediction' : 'Confirmed Fact'}
              </span>
            </div>
            <h3 className="mt-2 text-sm font-semibold text-slate-900">{ins.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{ins.explanation}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-emerald-600" /> Spending & Income Cash Flow
              </h2>
              <p className="text-xs text-slate-500">Toggle between 14-day daily view and 6-week baseline trend</p>
            </div>
            <div className="flex rounded-md border border-slate-200 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setGranularity('daily')}
                className={`rounded px-2.5 py-1 font-medium ${
                  granularity === 'daily' ? 'bg-[#0B1220] text-white' : 'text-slate-600'
                }`}
              >
                Daily
              </button>
              <button
                type="button"
                onClick={() => setGranularity('weekly')}
                className={`rounded px-2.5 py-1 font-medium ${
                  granularity === 'weekly' ? 'bg-[#0B1220] text-white' : 'text-slate-600'
                }`}
              >
                Weekly
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={granularity === 'daily' ? pulse.dailySeries : pulse.weeklySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey={granularity === 'daily' ? 'label' : 'week'} tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="spend" name="Outgoing" fill="#0B1220" radius={[3, 3, 0, 0]} />
                <Bar dataKey="income" name="Incoming" fill="#059669" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">30-Day Category Mix</h2>
          <div className="mt-2 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pulse.categories.slice(0, 6)}
                  dataKey="total"
                  nameKey="category"
                  innerRadius={45}
                  outerRadius={72}
                  paddingAngle={2}
                >
                  {pulse.categories.slice(0, 6).map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val: number) => formatINR(val)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1.5">
            {pulse.categories.slice(0, 6).map((c, idx) => (
              <div key={c.category} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-700">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                  />
                  {c.category}
                </span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {formatINR(c.total)} ({c.sharePercent}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recurring Payments & Unusual Spend */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Detected Recurring Payments</h2>
          <p className="text-xs text-slate-500">Used to project upcoming 14-day obligations</p>
          <div className="mt-4 divide-y divide-slate-100">
            {pulse.recurringPayments.map((r) => (
              <div key={r.merchant} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{r.merchant}</div>
                  <div className="text-slate-500">
                    {r.category} · Next expected {new Date(r.nextExpectedDate).toLocaleDateString('en-IN')}
                  </div>
                </div>
                <div className="font-semibold tabular-nums text-slate-900">{formatINR(r.estimatedAmount)}</div>
              </div>
            ))}
            {pulse.recurringPayments.length === 0 && (
              <p className="py-4 text-xs text-slate-500">No recurring patterns detected yet.</p>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Unusual Spending Outliers</h2>
          <p className="text-xs text-slate-500">Transactions exceeding 2.8x your historical average debit</p>
          <div className="mt-4 divide-y divide-slate-100">
            {pulse.unusualSpending.map((u) => (
              <div key={u.transactionId} className="py-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <Link to={`/transactions/${u.transactionId}`} className="font-semibold text-slate-900 hover:text-emerald-700">
                    {u.merchant}
                  </Link>
                  <span className="font-semibold tabular-nums text-red-700">{formatINR(u.amount)}</span>
                </div>
                <p className="mt-1 text-slate-500">{u.reason}</p>
              </div>
            ))}
            {pulse.unusualSpending.length === 0 && (
              <p className="py-4 text-xs text-slate-500">No statistical spending spikes detected.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
