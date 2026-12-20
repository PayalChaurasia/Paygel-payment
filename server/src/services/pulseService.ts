import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import type { TransactionRow } from './shieldService.js';

export interface CategorySpend {
  category: string;
  total: number;
  count: number;
  sharePercent: number;
}

export interface RecurringPayment {
  merchant: string;
  category: string;
  estimatedAmount: number;
  occurrences: number;
  lastPaidAt: string;
  nextExpectedDate: string;
  cadenceDays: number;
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
  categories: CategorySpend[];
  dailySeries: Array<{ date: string; label: string; spend: number; income: number }>;
  weeklySeries: Array<{ week: string; spend: number; income: number }>;
  recurringPayments: RecurringPayment[];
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
    fact_type: 'CONFIRMED_FACT' | 'PREDICTION';
    title: string;
    explanation: string;
    supporting_data: Record<string, unknown>;
  }>;
  forecast: {
    next14DaysRecurringEstimate: number;
    avgDailyVariableSpend: number;
    projected14DayVariableSpend: number;
    totalProjected14DayOutflow: number;
    projectedSafeDiscretionary: number;
    methodology: string;
  };
}

export function buildPulseOverview(userId: string): PulseOverview {
  const db = getDb();
  const user = db.prepare('SELECT account_balance FROM users WHERE id = ?').get(userId) as
    | { account_balance: number }
    | undefined;
  const accountBalance = Number(user?.account_balance ?? 0);

  const transactions = db
    .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY timestamp DESC')
    .all(userId) as unknown as TransactionRow[];

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const sevenDaysAgo = now - 7 * dayMs;
  const thirtyDaysAgo = now - 30 * dayMs;

  let totalIncoming = 0;
  let totalOutgoing = 0;
  let thisWeekSpend = 0;
  let thisMonthSpend = 0;

  const categoryMap = new Map<string, { total: number; count: number }>();
  const priorWeeklyTotals = new Map<number, number>();
  const dailyMap = new Map<string, { spend: number; income: number }>();

  // Prepare last 14 days buckets
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now - i * dayMs);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { spend: 0, income: 0 });
  }

  for (const tx of transactions) {
    const amt = Number(tx.amount);
    const ts = new Date(tx.timestamp).getTime();
    const dateKey = tx.timestamp.slice(0, 10);

    // Count actual settled debits + failed_debited (money left account) for outgoing cashflow accuracy
    const isSettledOrDebited = tx.status !== 'FAILED';
    if (!isSettledOrDebited) continue;

    if (tx.transaction_type === 'CREDIT') {
      totalIncoming += amt;
      if (dailyMap.has(dateKey)) {
        dailyMap.get(dateKey)!.income += amt;
      }
      continue;
    }

    totalOutgoing += amt;
    if (ts >= thirtyDaysAgo) {
      thisMonthSpend += amt;
      const catEntry = categoryMap.get(tx.category) || { total: 0, count: 0 };
      catEntry.total += amt;
      catEntry.count += 1;
      categoryMap.set(tx.category, catEntry);
    }

    if (ts >= sevenDaysAgo) {
      thisWeekSpend += amt;
    } else {
      const weekBucket = Math.floor((now - ts) / (7 * dayMs));
      if (weekBucket >= 1 && weekBucket <= 6) {
        priorWeeklyTotals.set(weekBucket, (priorWeeklyTotals.get(weekBucket) || 0) + amt);
      }
    }

    if (dailyMap.has(dateKey)) {
      dailyMap.get(dateKey)!.spend += amt;
    }
  }

  const priorWeeksArray = Array.from(priorWeeklyTotals.values());
  const usualWeeklyAverage =
    priorWeeksArray.length > 0
      ? Math.round(priorWeeksArray.reduce((s, v) => s + v, 0) / priorWeeksArray.length)
      : Math.round(thisWeekSpend);

  const weeklyDeltaPercent =
    usualWeeklyAverage > 0
      ? Math.round(((thisWeekSpend - usualWeeklyAverage) / usualWeeklyAverage) * 100)
      : 0;

  const categories: CategorySpend[] = Array.from(categoryMap.entries())
    .map(([category, info]) => ({
      category,
      total: Math.round(info.total),
      count: info.count,
      sharePercent: thisMonthSpend > 0 ? Math.round((info.total / thisMonthSpend) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const dailySeries = Array.from(dailyMap.entries()).map(([date, val]) => ({
    date,
    label: new Date(date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    spend: Math.round(val.spend),
    income: Math.round(val.income),
  }));

  // Build 6 weekly buckets (W-5 .. This Week)
  const weeklySeries: Array<{ week: string; spend: number; income: number }> = [];
  for (let w = 5; w >= 0; w -= 1) {
    const start = now - (w + 1) * 7 * dayMs;
    const end = now - w * 7 * dayMs;
    let wSpend = 0;
    let wIncome = 0;
    for (const tx of transactions) {
      if (tx.status === 'FAILED') continue;
      const ts = new Date(tx.timestamp).getTime();
      if (ts >= start && ts < end) {
        if (tx.transaction_type === 'CREDIT') wIncome += Number(tx.amount);
        else wSpend += Number(tx.amount);
      }
    }
    weeklySeries.push({
      week: w === 0 ? 'This Week' : `${w}w ago`,
      spend: Math.round(wSpend),
      income: Math.round(wIncome),
    });
  }

  // Recurring payment detection (is_recurring flag OR >= 2 debits to same merchant with similar amounts)
  const merchantGroups = new Map<string, TransactionRow[]>();
  for (const tx of transactions) {
    if (tx.transaction_type !== 'DEBIT' || tx.status === 'FAILED') continue;
    const key = tx.merchant.trim().toLowerCase();
    const list = merchantGroups.get(key) || [];
    list.push(tx);
    merchantGroups.set(key, list);
  }

  const recurringPayments: RecurringPayment[] = [];
  for (const [, list] of merchantGroups.entries()) {
    const sorted = [...list].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
    const flaggedRecurring = sorted.some((t) => t.is_recurring === 1);
    if (!flaggedRecurring && sorted.length < 2) continue;
    if (!flaggedRecurring) {
      // Require consistent billing cadence (>10 days apart) for unflagged detection
      const gapDays =
        (new Date(sorted[0].timestamp).getTime() - new Date(sorted[sorted.length - 1].timestamp).getTime()) /
        dayMs;
      if (gapDays < 10) continue;
    }

    const latest = sorted[0];
    const avgAmt = Math.round(sorted.reduce((s, t) => s + Number(t.amount), 0) / sorted.length);
    const cadenceDays = sorted.length >= 2
      ? Math.max(
          7,
          Math.min(
            31,
            Math.round(
              (new Date(sorted[0].timestamp).getTime() - new Date(sorted[1].timestamp).getTime()) / dayMs,
            ),
          ),
        )
      : 30;
    const nextDate = new Date(new Date(latest.timestamp).getTime() + cadenceDays * dayMs);
    // Keep upcoming date in the future for clarity
    while (nextDate.getTime() < now) {
      nextDate.setDate(nextDate.getDate() + cadenceDays);
    }

    recurringPayments.push({
      merchant: latest.merchant,
      category: latest.category,
      estimatedAmount: avgAmt,
      occurrences: sorted.length,
      lastPaidAt: latest.timestamp,
      nextExpectedDate: nextDate.toISOString(),
      cadenceDays,
    });
  }

  recurringPayments.sort(
    (a, b) => new Date(a.nextExpectedDate).getTime() - new Date(b.nextExpectedDate).getTime(),
  );

  // Upcoming obligations in the next 14 days
  const fourteenDaysAhead = now + 14 * dayMs;
  const upcomingRecurringTotal = recurringPayments
    .filter((r) => new Date(r.nextExpectedDate).getTime() <= fourteenDaysAhead)
    .reduce((sum, r) => sum + r.estimatedAmount, 0);

  const projectedSafeDiscretionary = Math.max(0, Math.round(accountBalance - upcomingRecurringTotal));

  // Unusual spending based on category mean comparison
  const debitTxs = transactions.filter((t) => t.transaction_type === 'DEBIT' && t.status !== 'FAILED');
  const debitAmts = debitTxs.map((t) => Number(t.amount));
  const avgDebit = debitAmts.length > 0 ? debitAmts.reduce((s, v) => s + v, 0) / debitAmts.length : 0;
  const unusualSpending = debitTxs
    .filter((t) => Number(t.amount) > avgDebit * 2.8 && t.risk_level !== 'LOW')
    .slice(0, 5)
    .map((t) => ({
      transactionId: t.id,
      merchant: t.merchant,
      amount: Number(t.amount),
      category: t.category,
      timestamp: t.timestamp,
      reason: `₹${Number(t.amount).toLocaleString('en-IN')} is ${(Number(t.amount) / Math.max(1, avgDebit)).toFixed(1)}x your average debit of ₹${Math.round(avgDebit).toLocaleString('en-IN')}.`,
    }));

  // Explainable category weekly comparison across ALL categories (Food & Dining + top surging category)
  const topCat = categories[0];
  const categoryWeeklyChanges: Array<{
    category: string;
    thisWeek: number;
    weeklyAvg: number;
    deltaPercent: number;
  }> = [];

  const distinctCategories = Array.from(new Set(debitTxs.map((t) => t.category)));
  const baselineWeeks = Math.max(1, priorWeeksArray.length);
  for (const cat of distinctCategories) {
    const catThisWeek = debitTxs
      .filter((t) => t.category === cat && new Date(t.timestamp).getTime() >= sevenDaysAgo)
      .reduce((s, t) => s + Number(t.amount), 0);
    const catPrior = debitTxs
      .filter((t) => t.category === cat && new Date(t.timestamp).getTime() < sevenDaysAgo)
      .reduce((s, t) => s + Number(t.amount), 0);
    const catWeeklyAvg = Math.round(catPrior / baselineWeeks);
    if (catWeeklyAvg >= 150) {
      const deltaPercent = Math.round(((catThisWeek - catWeeklyAvg) / catWeeklyAvg) * 100);
      categoryWeeklyChanges.push({
        category: cat,
        thisWeek: Math.round(catThisWeek),
        weeklyAvg: catWeeklyAvg,
        deltaPercent,
      });
    }
  }
  categoryWeeklyChanges.sort((a, b) => Math.abs(b.deltaPercent) - Math.abs(a.deltaPercent));

  const foodChange =
    categoryWeeklyChanges.find((c) => c.category === 'Food & Dining') || categoryWeeklyChanges[0];

  // 14-day variable spend projection (excluding recurring rent/subscriptions to avoid double counting)
  const variableDebitsLast30 = debitTxs
    .filter((t) => t.is_recurring === 0 && new Date(t.timestamp).getTime() >= thirtyDaysAgo)
    .reduce((s, t) => s + Number(t.amount), 0);
  const avgDailyVariableSpend = Math.round(variableDebitsLast30 / 30);
  const projected14DayVariableSpend = avgDailyVariableSpend * 14;
  const totalProjected14DayOutflow = upcomingRecurringTotal + projected14DayVariableSpend;

  const insights: PulseOverview['insights'] = [];

  if (foodChange) {
    const direction = foodChange.deltaPercent >= 0 ? 'more' : 'less';
    insights.push({
      id: `ins_${crypto.createHash('md5').update(`${userId}-cat`).digest('hex').slice(0, 10)}`,
      insight_type: 'CATEGORY_TREND',
      fact_type: 'CONFIRMED_FACT',
      title: `${foodChange.category} is ${Math.abs(foodChange.deltaPercent)}% ${direction} than your weekly baseline`,
      explanation: `Confirmed ledger fact: You spent ₹${foodChange.thisWeek.toLocaleString('en-IN')} on ${foodChange.category} over the last 7 days compared to your ${baselineWeeks}-week average of ₹${foodChange.weeklyAvg.toLocaleString('en-IN')}/week.`,
      supporting_data: {
        category: foodChange.category,
        thisWeekSpend: foodChange.thisWeek,
        usualWeeklyAverage: foodChange.weeklyAvg,
        deltaPercent: foodChange.deltaPercent,
      },
    });
  }

  insights.push({
    id: `ins_${crypto.createHash('md5').update(`${userId}-recurring`).digest('hex').slice(0, 10)}`,
    insight_type: 'UPCOMING_OBLIGATION',
    fact_type: 'PREDICTION',
    title: `Estimated ₹${upcomingRecurringTotal.toLocaleString('en-IN')} in upcoming recurring bills (14d)`,
    explanation: `Statistical prediction: Based on ${recurringPayments.filter((r) => new Date(r.nextExpectedDate).getTime() <= fourteenDaysAhead).length} recurring billing cycle(s), Paygle estimates ₹${upcomingRecurringTotal.toLocaleString('en-IN')} due within 14 days—leaving ₹${projectedSafeDiscretionary.toLocaleString('en-IN')} safe discretionary balance from ₹${accountBalance.toLocaleString('en-IN')}.`,
    supporting_data: {
      upcomingRecurringTotal,
      accountBalance,
      projectedSafeDiscretionary,
    },
  });

  if (topCat) {
    insights.push({
      id: `ins_${crypto.createHash('md5').update(`${userId}-topcat`).digest('hex').slice(0, 10)}`,
      insight_type: 'TOP_CATEGORY',
      fact_type: 'CONFIRMED_FACT',
      title: `${topCat.category} accounts for ${topCat.sharePercent}% of your 30-day spending`,
      explanation: `Confirmed ledger fact: Across ${topCat.count} transactions in the last 30 days, ${topCat.category} totalled ₹${topCat.total.toLocaleString('en-IN')} out of ₹${Math.round(thisMonthSpend).toLocaleString('en-IN')} total monthly outflow.`,
      supporting_data: {
        category: topCat.category,
        total: topCat.total,
        sharePercent: topCat.sharePercent,
        transactionCount: topCat.count,
      },
    });
  }

  // Persist fresh insights in financial_insights table so DB stays synchronized
  db.prepare('DELETE FROM financial_insights WHERE user_id = ?').run(userId);
  const insStmt = db.prepare(`
    INSERT INTO financial_insights (id, user_id, insight_type, title, explanation, supporting_data, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const nowIso = new Date().toISOString();
  for (const ins of insights) {
    insStmt.run(
      ins.id,
      userId,
      ins.insight_type,
      ins.title,
      ins.explanation,
      JSON.stringify(ins.supporting_data),
      nowIso,
    );
  }

  return {
    summary: {
      accountBalance: Math.round(accountBalance),
      totalIncoming: Math.round(totalIncoming),
      totalOutgoing: Math.round(totalOutgoing),
      netCashFlow: Math.round(totalIncoming - totalOutgoing),
      thisWeekSpend: Math.round(thisWeekSpend),
      usualWeeklyAverage,
      weeklyDeltaPercent,
      thisMonthSpend: Math.round(thisMonthSpend),
      transactionCount: transactions.length,
      upcomingRecurringTotal,
      projectedSafeDiscretionary,
    },
    categories,
    dailySeries,
    weeklySeries,
    recurringPayments,
    unusualSpending,
    insights,
    forecast: {
      next14DaysRecurringEstimate: upcomingRecurringTotal,
      avgDailyVariableSpend,
      projected14DayVariableSpend,
      totalProjected14DayOutflow,
      projectedSafeDiscretionary,
      methodology: `Calculated from ₹${avgDailyVariableSpend.toLocaleString('en-IN')}/day 30-day non-recurring average × 14 days (₹${projected14DayVariableSpend.toLocaleString('en-IN')}) + ₹${upcomingRecurringTotal.toLocaleString('en-IN')} scheduled recurring obligations.`,
    },
  };
}
