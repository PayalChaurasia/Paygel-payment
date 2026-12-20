export type SupportedLang = 'en' | 'hi' | 'mr';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface User {
  id: string;
  name: string;
  email: string;
  preferred_language: SupportedLang;
  role: string;
  account_balance: number;
}

export interface Transaction {
  id: string;
  user_id: string;
  transaction_reference: string;
  amount: number;
  merchant: string;
  merchant_upi_masked: string;
  category: string;
  transaction_type: 'DEBIT' | 'CREDIT';
  status: string;
  timestamp: string;
  risk_level: RiskLevel;
  is_recurring: number;
  notes: string | null;
}

export interface RiskEvaluation {
  risk_category: string;
  risk_score: number;
  risk_level: RiskLevel;
  evidence: string[];
  explanation: string;
  recommended_action: string;
  uncertainty_note: string;
  metrics: {
    user_median_debit: number;
    user_mean_debit: number;
    category_median_debit: number | null;
    z_score: number;
    category_z_score: number | null;
    amount_vs_median_ratio: number;
    is_new_merchant: boolean;
    vpa_mismatch: boolean;
    sample_size: number;
  };
}

export interface RiskAlert {
  id: string;
  user_id: string;
  transaction_id: string;
  risk_category: string;
  risk_score: number;
  risk_level: RiskLevel;
  evidence: string[];
  explanation: string;
  recommended_action: string;
  acknowledged: boolean;
  created_at: string;
  transaction_reference?: string;
  amount?: number;
  merchant?: string;
  merchant_upi_masked?: string;
  category?: string;
  status?: string;
  timestamp?: string;
  metrics?: RiskEvaluation['metrics'];
}

export interface PulseOverview {
  summary: {
    accountBalance: number;
    totalIncoming: number;
    totalOutgoing: number;
    netCashFlow: number;
    thisWeekSpend: number;
    usualWeeklyAverage: number;
    weeklyDeltaPercent: number;
    thisMonthSpend: number;
    transactionCount: number;
    upcomingRecurringTotal: number;
    projectedSafeDiscretionary: number;
  };
  categories: Array<{ category: string; total: number; count: number; sharePercent: number }>;
  dailySeries: Array<{ date: string; label: string; spend: number; income: number }>;
  weeklySeries: Array<{ week: string; spend: number; income: number }>;
  recurringPayments: Array<{
    merchant: string;
    category: string;
    estimatedAmount: number;
    occurrences: number;
    lastPaidAt: string;
    nextExpectedDate: string;
    cadenceDays: number;
  }>;
  unusualSpending: Array<{
    transactionId: string;
    merchant: string;
    amount: number;
    category: string;
    timestamp: string;
    reason: string;
  }>;
  insights: Array<{
    id: string;
    insight_type: string;
    fact_type?: 'CONFIRMED_FACT' | 'PREDICTION';
    title: string;
    explanation: string;
    supporting_data: Record<string, unknown>;
  }>;
  forecast?: {
    next14DaysRecurringEstimate: number;
    avgDailyVariableSpend: number;
    projected14DayVariableSpend: number;
    totalProjected14DayOutflow: number;
    projectedSafeDiscretionary: number;
    methodology: string;
  };
}

export interface RefundRecord {
  id: string;
  user_id: string;
  transaction_id: string;
  refund_amount: number;
  refund_status: string;
  expected_date: string;
  timeline: Array<{ stage: string; detail: string; timestamp: string; completed: boolean }>;
  updated_at: string;
  transaction_reference?: string;
  merchant?: string;
  tx_status?: string;
  tx_timestamp?: string;
}

export interface SupportTicket {
  id: string;
  user_id: string;
  transaction_id: string | null;
  ticket_reference: string;
  issue_type: string;
  description: string;
  ticket_status: string;
  checklist: string[];
  timeline: Array<{ step: string; detail: string; timestamp: string; simulated: boolean }>;
  created_at: string;
  updated_at: string;
  merchant?: string;
  amount?: number;
  transaction_reference?: string;
}

export interface WeeklyReport {
  periodStart: string;
  periodEnd: string;
  totalSpentThisWeek: number;
  usualWeeklyAverage: number;
  weeklyDeltaPercent: number;
  biggestCategory: { category: string; amount: number; sharePercent: number } | null;
  unusualTransactions: Array<{
    id: string;
    merchant: string;
    amount: number;
    risk_level: string;
    risk_score: number;
    risk_category: string;
    explanation: string;
    timestamp: string;
  }>;
  paymentProblems: Array<{
    id: string;
    transaction_reference: string;
    merchant: string;
    amount: number;
    status: string;
    timestamp: string;
  }>;
  pendingRefunds: Array<{
    id: string;
    transaction_id: string;
    merchant: string;
    refund_amount: number;
    refund_status: string;
    expected_date: string;
  }>;
  recurringExpenses: Array<{
    merchant: string;
    category: string;
    estimatedAmount: number;
    nextExpectedDate: string;
  }>;
  upcomingObligationsTotal: number;
  healthScore: number;
  healthLabel: string;
  actionableInsights: Array<{
    title: string;
    detail: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
  }>;
}
