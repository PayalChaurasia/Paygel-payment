import crypto from 'node:crypto';
import { getDb } from './database.js';
import { encryptField, hashPassword, maskUpiId } from '../utils/security.js';
import { scanAndSyncRiskAlerts } from '../services/shieldService.js';
import { buildPulseOverview } from '../services/pulseService.js';

interface SeedTxInput {
  id?: string;
  ref?: string;
  amount: number;
  merchant: string;
  upi: string;
  category: string;
  type: 'DEBIT' | 'CREDIT';
  status: string;
  daysAgo: number;
  hourIst?: number;
  minute?: number;
  isRecurring?: boolean;
  notes?: string;
}

function makeTimestamp(daysAgo: number, hourIst = 14, minute = 15): string {
  const now = new Date();
  const base = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  // Convert desired IST hour into UTC
  const utcMinutes = (hourIst * 60 + minute - 330 + 1440) % 1440;
  base.setUTCHours(Math.floor(utcMinutes / 60), utcMinutes % 60, 0, 0);
  if (base.getTime() > now.getTime()) {
    return new Date(now.getTime() - 15 * 60 * 1000).toISOString();
  }
  return base.toISOString();
}

export function ensureSeeded(): void {
  const db = getDb();
  const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (existing.count === 0) {
    seedDatabase();
  }
}

export function seedDatabase(targetUserId?: string): void {
  const db = getDb();

  if (!targetUserId) {
    db.exec('DELETE FROM audit_logs; DELETE FROM consent_records; DELETE FROM financial_insights; DELETE FROM support_tickets; DELETE FROM refunds; DELETE FROM risk_alerts; DELETE FROM transactions; DELETE FROM users;');
  } else {
    db.prepare('DELETE FROM audit_logs WHERE user_id = ?').run(targetUserId);
    db.prepare('DELETE FROM consent_records WHERE user_id = ?').run(targetUserId);
    db.prepare('DELETE FROM financial_insights WHERE user_id = ?').run(targetUserId);
    db.prepare('DELETE FROM support_tickets WHERE user_id = ?').run(targetUserId);
    db.prepare('DELETE FROM refunds WHERE user_id = ?').run(targetUserId);
    db.prepare('DELETE FROM risk_alerts WHERE user_id = ?').run(targetUserId);
    db.prepare('DELETE FROM transactions WHERE user_id = ?').run(targetUserId);
  }

  const nowIso = new Date().toISOString();
  const demoPasswordHash = hashPassword('PaygleDemo@2026');

  const usersToSeed = [
    {
      id: 'usr_aarav_demo',
      name: 'Aarav Kulkarni',
      email: 'aarav.demo@paygle.in',
      language: 'en',
      balance: 24850,
    },
    {
      id: 'usr_priya_demo',
      name: 'Priya Sharma',
      email: 'priya.demo@paygle.in',
      language: 'hi',
      balance: 9420,
    },
  ].filter((u) => !targetUserId || u.id === targetUserId);

  const insertUser = db.prepare(`
    INSERT OR REPLACE INTO users (id, name, email, password_hash, preferred_language, role, account_balance, created_at)
    VALUES (?, ?, ?, ?, ?, 'user', ?, ?)
  `);

  for (const u of usersToSeed) {
    insertUser.run(u.id, u.name, u.email, demoPasswordHash, u.language, u.balance, nowIso);
  }

  // Primary user: 112 realistic Indian UPI transactions spanning 55 days
  if (!targetUserId || targetUserId === 'usr_aarav_demo') {
    const aaravTxs = buildAaravTransactions();
    insertTransactionsAndRelated('usr_aarav_demo', aaravTxs);
    seedConsents('usr_aarav_demo');
    scanAndSyncRiskAlerts('usr_aarav_demo');
    buildPulseOverview('usr_aarav_demo');
  }

  // Secondary isolated demo user: ~42 transactions
  if (!targetUserId || targetUserId === 'usr_priya_demo') {
    const priyaTxs = buildPriyaTransactions();
    insertTransactionsAndRelated('usr_priya_demo', priyaTxs);
    seedConsents('usr_priya_demo');
    scanAndSyncRiskAlerts('usr_priya_demo');
    buildPulseOverview('usr_priya_demo');
  }
}

function seedConsents(userId: string): void {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const consents = [
    {
      type: 'transaction_history_read',
      granted: 1,
      desc: 'Read-only access to synthetic UPI transaction records for Pulse & Shield analysis.',
    },
    {
      type: 'ai_financial_analysis',
      granted: 1,
      desc: 'Allow Paygle AI Companion to query redacted spending, risk, and refund summaries.',
    },
    {
      type: 'anomaly_alerts',
      granted: 1,
      desc: 'Enable deterministic statistical anomaly and duplicate payment alerts.',
    },
    {
      type: 'weekly_health_report',
      granted: 1,
      desc: 'Generate weekly Paygle Pulse & Resolve summary reports.',
    },
  ];

  const stmt = db.prepare(`
    INSERT OR REPLACE INTO consent_records (id, user_id, permission_type, granted, description, timestamp)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const c of consents) {
    stmt.run(`cns_${crypto.randomUUID().slice(0, 10)}`, userId, c.type, c.granted, c.desc, nowIso);
  }
}

function insertTransactionsAndRelated(userId: string, items: SeedTxInput[]): void {
  const db = getDb();
  const nowIso = new Date().toISOString();

  const insertTx = db.prepare(`
    INSERT INTO transactions (
      id, user_id, transaction_reference, amount, merchant, merchant_upi_encrypted,
      merchant_upi_masked, category, transaction_type, status, timestamp, risk_level,
      is_recurring, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'LOW', ?, ?, ?)
  `);

  const insertRefund = db.prepare(`
    INSERT INTO refunds (id, user_id, transaction_id, refund_amount, refund_status, expected_date, timeline, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  items.forEach((item, index) => {
    const txId = item.id || `tx_${userId.slice(4, 9)}_${String(index + 1).padStart(3, '0')}`;
    const ref = item.ref || `UPI${4629001100 + index * 37}`;
    const ts = makeTimestamp(item.daysAgo, item.hourIst ?? 13, item.minute ?? ((index * 7) % 55));

    insertTx.run(
      txId,
      userId,
      ref,
      item.amount,
      item.merchant,
      encryptField(item.upi),
      maskUpiId(item.upi),
      item.category,
      item.type,
      item.status,
      ts,
      item.isRecurring ? 1 : 0,
      item.notes || null,
      nowIso,
    );

    if (
      item.status === 'FAILED_DEBITED' ||
      item.status === 'REFUND_INITIATED' ||
      item.status === 'REFUND_PENDING' ||
      item.status === 'REFUND_COMPLETED' ||
      item.status === 'DUPLICATE'
    ) {
      const refundStatus =
        item.status === 'FAILED_DEBITED' || item.status === 'DUPLICATE'
          ? 'DEBITED_AWAITING_RECONCILIATION'
          : item.status === 'REFUND_INITIATED'
            ? 'INITIATED'
            : item.status === 'REFUND_PENDING'
              ? 'PENDING_BANK'
              : 'COMPLETED';

      const expected = new Date(new Date(ts).getTime() + 4 * 24 * 60 * 60 * 1000).toISOString();
      const timeline = [
        {
          stage: 'UPI Debit Captured',
          detail: `₹${item.amount.toLocaleString('en-IN')} debited from linked bank account (${ref}).`,
          timestamp: ts,
          completed: true,
        },
        {
          stage:
            item.status === 'DUPLICATE'
              ? 'Duplicate Debit Flagged'
              : item.status === 'FAILED_DEBITED'
                ? 'Merchant Settlement Failed'
                : 'Merchant Refund Triggered',
          detail:
            item.status === 'FAILED_DEBITED'
              ? 'Beneficiary confirmation timed out; auto-reversal reconciliation queued.'
              : item.status === 'DUPLICATE'
                ? 'Identical back-to-back charge detected; eligible for duplicate refund.'
                : 'Merchant issued refund credit note to acquiring bank.',
          timestamp: new Date(new Date(ts).getTime() + 18 * 60 * 1000).toISOString(),
          completed: true,
        },
        {
          stage: refundStatus === 'COMPLETED' ? 'Credited to Source Account' : 'Awaiting Bank Settlement (T+1 to T+5 days)',
          detail:
            refundStatus === 'COMPLETED'
              ? `₹${item.amount.toLocaleString('en-IN')} successfully reconciled back to source account.`
              : 'Simulated reconciliation window active in prototype.',
          timestamp: refundStatus === 'COMPLETED' ? expected : nowIso,
          completed: refundStatus === 'COMPLETED',
        },
      ];

      insertRefund.run(
        `ref_${txId}`,
        userId,
        txId,
        item.amount,
        refundStatus,
        expected,
        JSON.stringify(timeline),
        nowIso,
      );
    }
  });
}

function buildAaravTransactions(): SeedTxInput[] {
  const list: SeedTxInput[] = [
    // Salary credits
    { amount: 72000, merchant: 'TechNova India Payroll', upi: 'payroll@icici', category: 'Income', type: 'CREDIT', status: 'SUCCESS', daysAgo: 46, hourIst: 10 },
    { amount: 72000, merchant: 'TechNova India Payroll', upi: 'payroll@icici', category: 'Income', type: 'CREDIT', status: 'SUCCESS', daysAgo: 16, hourIst: 10 },

    // Recurring monthly obligations (~₹2,400 due within next 14 days for upcoming estimate!)
    { amount: 649, merchant: 'Netflix India', upi: 'netflix.pay@okicici', category: 'Subscriptions', type: 'DEBIT', status: 'SUCCESS', daysAgo: 52, hourIst: 9, isRecurring: true },
    { amount: 649, merchant: 'Netflix India', upi: 'netflix.pay@okicici', category: 'Subscriptions', type: 'DEBIT', status: 'SUCCESS', daysAgo: 22, hourIst: 9, isRecurring: true },

    { amount: 799, merchant: 'JioFiber Broadband', upi: 'jiofiber@jio', category: 'Utilities', type: 'DEBIT', status: 'SUCCESS', daysAgo: 49, hourIst: 11, isRecurring: true },
    { amount: 799, merchant: 'JioFiber Broadband', upi: 'jiofiber@jio', category: 'Utilities', type: 'DEBIT', status: 'SUCCESS', daysAgo: 19, hourIst: 11, isRecurring: true },

    { amount: 950, merchant: 'Tata Power Mumbai', upi: 'tatapower@okhdfcbank', category: 'Utilities', type: 'DEBIT', status: 'SUCCESS', daysAgo: 50, hourIst: 12, isRecurring: true },
    { amount: 960, merchant: 'Tata Power Mumbai', upi: 'tatapower@okhdfcbank', category: 'Utilities', type: 'DEBIT', status: 'SUCCESS', daysAgo: 20, hourIst: 12, isRecurring: true },

    { amount: 18500, merchant: 'Andheri Residency Rent', upi: 'sanjay.landlord@okaxis', category: 'Housing & Rent', type: 'DEBIT', status: 'SUCCESS', daysAgo: 43, hourIst: 10, isRecurring: true },
    { amount: 18500, merchant: 'Andheri Residency Rent', upi: 'sanjay.landlord@okaxis', category: 'Housing & Rent', type: 'DEBIT', status: 'SUCCESS', daysAgo: 13, hourIst: 10, isRecurring: true },

    { amount: 119, merchant: 'Spotify India', upi: 'spotify@okicici', category: 'Subscriptions', type: 'DEBIT', status: 'SUCCESS', daysAgo: 41, hourIst: 8, isRecurring: true },
    { amount: 119, merchant: 'Spotify India', upi: 'spotify@okicici', category: 'Subscriptions', type: 'DEBIT', status: 'SUCCESS', daysAgo: 11, hourIst: 8, isRecurring: true },

    // Flagship Resolve scenarios (including exact ₹1,500 failed payment with money deducted!)
    {
      id: 'tx_aarav_failed_1500',
      ref: 'UPI4629884122',
      amount: 1500,
      merchant: 'IRCTC Rail Connect',
      upi: 'irctc.rail@sbi',
      category: 'Travel & Commute',
      type: 'DEBIT',
      status: 'FAILED_DEBITED',
      daysAgo: 2,
      hourIst: 18,
      minute: 22,
      notes: 'Tatkal ticket checkout timed out after UPI PIN entry; ₹1,500 debited.',
    },
    {
      id: 'tx_aarav_refund_pending',
      ref: 'UPI4629712309',
      amount: 1299,
      merchant: 'Myntra Designs',
      upi: 'myntra@okaxis',
      category: 'Shopping',
      type: 'DEBIT',
      status: 'REFUND_PENDING',
      daysAgo: 4,
      hourIst: 16,
      notes: 'Order returned at doorstep; refund awaiting bank settlement.',
    },
    {
      id: 'tx_aarav_refund_initiated',
      ref: 'UPI4629654410',
      amount: 640,
      merchant: 'BookMyShow',
      upi: 'bms@okicici',
      category: 'Entertainment',
      type: 'DEBIT',
      status: 'REFUND_INITIATED',
      daysAgo: 3,
      hourIst: 20,
      notes: 'Cancelled IMAX show tickets.',
    },
    {
      id: 'tx_aarav_refund_done',
      ref: 'UPI4629103322',
      amount: 890,
      merchant: 'Amazon Pay India',
      upi: 'amazonpay@apl',
      category: 'Shopping',
      type: 'DEBIT',
      status: 'REFUND_COMPLETED',
      daysAgo: 14,
      hourIst: 15,
      notes: 'Damaged USB-C hub returned and refunded.',
    },
    {
      id: 'tx_aarav_pending_1',
      ref: 'UPI4629901188',
      amount: 420,
      merchant: 'Mahanagar Gas Ltd',
      upi: 'mgl.bill@okhdfcbank',
      category: 'Utilities',
      type: 'DEBIT',
      status: 'PENDING',
      daysAgo: 0,
      hourIst: 11,
      minute: 5,
      notes: 'Piped gas bill awaiting NPCI settlement confirmation.',
    },
    {
      id: 'tx_aarav_failed_clean',
      ref: 'UPI4629500192',
      amount: 310,
      merchant: 'Swiggy',
      upi: 'swiggy@okicici',
      category: 'Food & Dining',
      type: 'DEBIT',
      status: 'FAILED',
      daysAgo: 6,
      hourIst: 21,
      notes: 'Bank server declined before debit.',
    },

    // Flagship Shield suspicious scenarios
    {
      id: 'tx_aarav_shield_high',
      ref: 'UPI4629994411',
      amount: 14800,
      merchant: 'Vortex Digital Mart KYC Verify',
      upi: 'vortex.urgent@okaxis',
      category: 'Shopping',
      type: 'DEBIT',
      status: 'SUCCESS',
      daysAgo: 1,
      hourIst: 2,
      minute: 14,
      notes: 'Late night transfer to unfamiliar recipient with KYC wording.',
    },
    {
      id: 'tx_aarav_dup_1',
      ref: 'UPI4629880011',
      amount: 2499,
      merchant: 'QuickKart Electronics',
      upi: 'quickkart@ybl',
      category: 'Shopping',
      type: 'DEBIT',
      status: 'SUCCESS',
      daysAgo: 2,
      hourIst: 17,
      minute: 10,
    },
    {
      id: 'tx_aarav_dup_2',
      ref: 'UPI4629880012',
      amount: 2499,
      merchant: 'QuickKart Electronics',
      upi: 'quickkart@ybl',
      category: 'Shopping',
      type: 'DEBIT',
      status: 'DUPLICATE',
      daysAgo: 2,
      hourIst: 17,
      minute: 13,
      notes: 'Duplicate debit detected 3 minutes after previous charge.',
    },
    {
      id: 'tx_aarav_shield_med',
      ref: 'UPI4629873301',
      amount: 5400,
      merchant: 'Horizon Wellness Studio',
      upi: 'horizonstudio@paytm',
      category: 'Health & Fitness',
      type: 'DEBIT',
      status: 'SUCCESS',
      daysAgo: 5,
      hourIst: 19,
      minute: 40,
      notes: 'First-time high-ticket merchant.',
    },
  ];

  // Fill 90+ realistic recurring daily/weekly Indian UPI transactions over last 54 days
  // Deliberately make this week's Food & Dining ~22-35% higher than prior weeks for realistic insight!
  const dailyPatterns: Array<{ merchant: string; upi: string; category: string; amount: number }> = [
    { merchant: 'Zomato', upi: 'zomato@okicici', category: 'Food & Dining', amount: 340 },
    { merchant: 'Swiggy', upi: 'swiggy@okicici', category: 'Food & Dining', amount: 285 },
    { merchant: 'Zepto Instant', upi: 'zepto@ybl', category: 'Groceries', amount: 460 },
    { merchant: 'Blinkit', upi: 'blinkit@okhdfcbank', category: 'Groceries', amount: 390 },
    { merchant: 'Mumbai Metro One', upi: 'mumbaimetro@sbi', category: 'Travel & Commute', amount: 60 },
    { merchant: 'Uber India', upi: 'uber@okaxis', category: 'Travel & Commute', amount: 215 },
    { merchant: 'Chai Point', upi: 'chaipoint@paytm', category: 'Food & Dining', amount: 140 },
    { merchant: 'Apollo Pharmacy', upi: 'apollopharmacy@okicici', category: 'Health & Fitness', amount: 420 },
    { merchant: 'DMart Ready', upi: 'dmart@okhdfcbank', category: 'Groceries', amount: 1120 },
    { merchant: 'Blue Tokai Coffee', upi: 'bluetokai@paytm', category: 'Food & Dining', amount: 290 },
    { merchant: 'Rapido Bike Taxi', upi: 'rapido@ybl', category: 'Travel & Commute', amount: 95 },
    { merchant: 'Amazon Pay India', upi: 'amazonpay@apl', category: 'Shopping', amount: 749 },
  ];

  // Prior weeks (days 8 to 54): ~72 steady transactions
  for (let i = 0; i < 74; i += 1) {
    const p = dailyPatterns[i % dailyPatterns.length];
    const daysAgo = 8 + Math.floor((i * 46) / 74);
    const variance = ((i % 5) - 2) * 20;
    list.push({
      amount: Math.max(45, p.amount + variance),
      merchant: p.merchant,
      upi: p.upi,
      category: p.category,
      type: 'DEBIT',
      status: 'SUCCESS',
      daysAgo,
      hourIst: 9 + (i % 12),
      minute: (i * 11) % 58,
    });
  }

  // Last 7 days: slightly elevated Food & Dining + daily commute/groceries (18 transactions)
  const thisWeekExtras: Array<{ merchant: string; upi: string; category: string; amount: number; daysAgo: number; hour: number }> = [
    { merchant: 'Zomato', upi: 'zomato@okicici', category: 'Food & Dining', amount: 520, daysAgo: 0, hour: 13 },
    { merchant: 'Swiggy', upi: 'swiggy@okicici', category: 'Food & Dining', amount: 460, daysAgo: 1, hour: 20 },
    { merchant: 'Mumbai Metro One', upi: 'mumbaimetro@sbi', category: 'Travel & Commute', amount: 80, daysAgo: 1, hour: 9 },
    { merchant: 'Zepto Instant', upi: 'zepto@ybl', category: 'Groceries', amount: 540, daysAgo: 2, hour: 18 },
    { merchant: 'Blue Tokai Coffee', upi: 'bluetokai@paytm', category: 'Food & Dining', amount: 340, daysAgo: 2, hour: 11 },
    { merchant: 'Zomato', upi: 'zomato@okicici', category: 'Food & Dining', amount: 610, daysAgo: 3, hour: 21 },
    { merchant: 'Uber India', upi: 'uber@okaxis', category: 'Travel & Commute', amount: 270, daysAgo: 3, hour: 19 },
    { merchant: 'Blinkit', upi: 'blinkit@okhdfcbank', category: 'Groceries', amount: 410, daysAgo: 4, hour: 17 },
    { merchant: 'Swiggy', upi: 'swiggy@okicici', category: 'Food & Dining', amount: 390, daysAgo: 4, hour: 13 },
    { merchant: 'Apollo Pharmacy', upi: 'apollopharmacy@okicici', category: 'Health & Fitness', amount: 360, daysAgo: 5, hour: 16 },
    { merchant: 'Chai Point', upi: 'chaipoint@paytm', category: 'Food & Dining', amount: 180, daysAgo: 5, hour: 10 },
    { merchant: 'Zomato', upi: 'zomato@okicici', category: 'Food & Dining', amount: 480, daysAgo: 6, hour: 20 },
    { merchant: 'Mumbai Metro One', upi: 'mumbaimetro@sbi', category: 'Travel & Commute', amount: 60, daysAgo: 6, hour: 9 },
    { merchant: 'BookMyShow', upi: 'bms@okicici', category: 'Entertainment', amount: 720, daysAgo: 5, hour: 18 },
    { merchant: 'DMart Ready', upi: 'dmart@okhdfcbank', category: 'Groceries', amount: 980, daysAgo: 6, hour: 12 },
    { merchant: 'Rapido Bike Taxi', upi: 'rapido@ybl', category: 'Travel & Commute', amount: 110, daysAgo: 1, hour: 15 },
  ];

  for (const e of thisWeekExtras) {
    list.push({
      amount: e.amount,
      merchant: e.merchant,
      upi: e.upi,
      category: e.category,
      type: 'DEBIT',
      status: 'SUCCESS',
      daysAgo: e.daysAgo,
      hourIst: e.hour,
    });
  }

  return list;
}

function buildPriyaTransactions(): SeedTxInput[] {
  const list: SeedTxInput[] = [
    { amount: 18000, merchant: 'Parent Allowance', upi: 'rakesh.sharma@sbi', category: 'Income', type: 'CREDIT', status: 'SUCCESS', daysAgo: 32, hourIst: 10 },
    { amount: 18000, merchant: 'Parent Allowance', upi: 'rakesh.sharma@sbi', category: 'Income', type: 'CREDIT', status: 'SUCCESS', daysAgo: 2, hourIst: 10 },
    { amount: 299, merchant: 'Jio Prepaid', upi: 'jio@jio', category: 'Utilities', type: 'DEBIT', status: 'SUCCESS', daysAgo: 31, hourIst: 11, isRecurring: true },
    { amount: 299, merchant: 'Jio Prepaid', upi: 'jio@jio', category: 'Utilities', type: 'DEBIT', status: 'SUCCESS', daysAgo: 1, hourIst: 11, isRecurring: true },
    {
      id: 'tx_priya_failed_750',
      ref: 'UPI4630112200',
      amount: 750,
      merchant: 'College Hostel Mess',
      upi: 'hostelmess@okicici',
      category: 'Food & Dining',
      type: 'DEBIT',
      status: 'FAILED_DEBITED',
      daysAgo: 2,
      hourIst: 14,
    },
    {
      id: 'tx_priya_shield',
      ref: 'UPI4630998811',
      amount: 4999,
      merchant: 'Campus Prize Claim',
      upi: 'prizeclaim@ybl',
      category: 'Shopping',
      type: 'DEBIT',
      status: 'SUCCESS',
      daysAgo: 1,
      hourIst: 1,
      notes: 'Suspicious prize claim wording.',
    },
  ];

  const studentMerchants = [
    { merchant: 'Namma Metro', upi: 'bmrcl@sbi', category: 'Travel & Commute', amount: 45 },
    { merchant: 'Swiggy', upi: 'swiggy@okicici', category: 'Food & Dining', amount: 190 },
    { merchant: 'Zomato', upi: 'zomato@okicici', category: 'Food & Dining', amount: 220 },
    { merchant: 'Blinkit', upi: 'blinkit@okhdfcbank', category: 'Groceries', amount: 260 },
    { merchant: 'Printo Stationery', upi: 'printo@paytm', category: 'Education', amount: 140 },
  ];

  for (let i = 0; i < 38; i += 1) {
    const m = studentMerchants[i % studentMerchants.length];
    list.push({
      amount: m.amount + (i % 4) * 15,
      merchant: m.merchant,
      upi: m.upi,
      category: m.category,
      type: 'DEBIT',
      status: 'SUCCESS',
      daysAgo: Math.floor((i * 34) / 38),
      hourIst: 11 + (i % 9),
    });
  }

  return list;
}
