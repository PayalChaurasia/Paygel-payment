import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { apiRequest, formatDateTime } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

interface SecurityOverview {
  consents: Array<{
    id: string;
    permission_type: string;
    granted: boolean;
    description: string;
    timestamp: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    resource_type: string;
    resource_id: string | null;
    details: string | null;
    timestamp: string;
  }>;
  architecture: {
    implementedProtections: string[];
    plannedProductionIntegrations: string[];
    aiKeyConfigured: boolean;
  };
}

export function SecuritySettingsPage() {
  const { user, resetDemoData } = useAuth();
  const { t } = useLanguage();
  const [data, setData] = useState<SecurityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadSecurity = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<SecurityOverview>('/security/overview');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSecurity();
  }, []);

  const handleToggleConsent = async (permissionType: string, nextGranted: boolean) => {
    await apiRequest(`/security/consents/${permissionType}`, {
      method: 'PUT',
      body: JSON.stringify({ granted: nextGranted }),
    });
    setStatusMessage(`Updated consent "${permissionType}" to ${nextGranted ? 'GRANTED' : 'REVOKED'}.`);
    await loadSecurity();
  };

  const handleDeleteData = async () => {
    const res = await apiRequest<{ message: string }>('/security/data', { method: 'DELETE' });
    setStatusMessage(res.message);
    await loadSecurity();
  };

  const handleRestoreDemo = async () => {
    await resetDemoData();
    setStatusMessage('Demo synthetic dataset restored.');
    await loadSecurity();
  };

  if (loading || !data) return <div className="h-64 animate-pulse rounded-lg bg-slate-200" />;

  const isDemoUser = user?.email.endsWith('.demo@paygle.in');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{t('securityTitle')}</h1>
        <p className="text-xs text-slate-500">
          Consent-first architecture, transparent security disclosures, and verifiable audit trails.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {statusMessage}
        </div>
      )}

      {/* Consent Controls */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
          <Lock className="h-4 w-4 text-emerald-600" /> Data Permissions & Consent Controls
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Try toggling "ai_financial_analysis" off and querying Paygle AI—the backend blocks AI ledger reads immediately when consent is revoked.
        </p>
        <div className="mt-4 divide-y divide-slate-100">
          {data.consents.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-4 py-3">
              <div>
                <div className="text-xs font-semibold text-slate-900">{c.permission_type}</div>
                <div className="text-xs text-slate-600">{c.description}</div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleConsent(c.permission_type, !c.granted)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  c.granted
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {c.granted ? 'Granted' : 'Revoked'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Honest Security Architecture Disclosure */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> Implemented in This Prototype
          </h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-700">
            {data.architecture.implementedProtections.map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Planned Production Integrations</h2>
          <p className="mt-1 text-xs text-slate-500">
            We explicitly separate prototype safeguards from production infrastructure requiring bank/NPCI onboarding:
          </p>
          <ul className="mt-3 list-disc pl-4 space-y-2 text-xs text-slate-700">
            {data.architecture.plannedProductionIntegrations.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
          <div className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            Gemini API Key Status:{' '}
            <strong>
              {data.architecture.aiKeyConfigured
                ? 'Configured on server (live Gemini function calling active)'
                : 'Not configured (using local deterministic tool-backed intelligence fallback)'}
            </strong>
          </div>
        </div>
      </div>

      {/* Data Deletion Workflow */}
      <div className="rounded-lg border border-red-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-red-700">Delete Personal Financial Data</h2>
            <p className="text-xs text-slate-600">
              Permanently wipe your transactions, alerts, refunds, insights, and tickets while retaining an audit log entry.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isDemoUser && (
              <button
                type="button"
                onClick={handleRestoreDemo}
                className="rounded-md border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Restore Demo Dataset
              </button>
            )}
            <button
              type="button"
              onClick={handleDeleteData}
              className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500"
            >
              <Trash2 className="h-3.5 w-3.5" /> Wipe My Financial Data
            </button>
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Security Audit Log (Latest 50 Actions)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Resource</th>
                <th className="px-3 py-2">Details</th>
                <th className="px-3 py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-3 py-2 font-semibold text-slate-900">{log.action}</td>
                  <td className="px-3 py-2 text-slate-600">{log.resource_type}</td>
                  <td className="px-3 py-2 text-slate-600">{log.details || '-'}</td>
                  <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{formatDateTime(log.timestamp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
