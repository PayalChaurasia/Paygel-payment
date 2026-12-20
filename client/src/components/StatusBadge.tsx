import React from 'react';

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    SUCCESS: { label: 'Success', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    PENDING: { label: 'Pending', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    FAILED: { label: 'Failed', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
    FAILED_DEBITED: { label: 'Failed · Debited', cls: 'bg-red-50 text-red-700 border-red-200' },
    REFUND_INITIATED: { label: 'Refund Initiated', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    REFUND_PENDING: { label: 'Refund Pending', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    REFUND_COMPLETED: { label: 'Refund Completed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    DUPLICATE: { label: 'Duplicate Debit', cls: 'bg-red-50 text-red-700 border-red-200' },
    OPEN: { label: 'Open', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    UNDER_REVIEW: { label: 'Under Review', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    BANK_RECONCILIATION: { label: 'Bank Reconciliation', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    RESOLVED: { label: 'Resolved', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  };
  const info = map[status] || { label: status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${info.cls}`}>
      {info.label}
    </span>
  );
}
