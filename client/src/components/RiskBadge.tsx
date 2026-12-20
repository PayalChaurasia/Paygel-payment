import React from 'react';
import type { RiskLevel } from '../types';

export function RiskBadge({ level, score }: { level: RiskLevel | string; score?: number }) {
  const styles: Record<string, string> = {
    HIGH: 'bg-red-50 text-red-700 border-red-200',
    MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
    LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${styles[level] || styles.LOW}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          level === 'HIGH' ? 'bg-red-600' : level === 'MEDIUM' ? 'bg-amber-500' : 'bg-emerald-600'
        }`}
      />
      {level}
      {typeof score === 'number' ? ` · ${score}` : ''}
    </span>
  );
}
