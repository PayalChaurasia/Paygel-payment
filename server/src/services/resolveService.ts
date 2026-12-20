import crypto from 'node:crypto';
import { getDb } from '../db/database.js';
import type { TransactionRow } from './shieldService.js';
import { logAudit } from '../utils/audit.js';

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

export interface SupportTicketRecord {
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

export interface ResolutionDiagnosis {
  transaction: TransactionRow;
  refund: RefundRecord | null;
  diagnosisTitle: string;
  simulatedStatusExplanation: string;
  nextStep: string;
  checklist: string[];
  realWorldEscalation: string;
  existingTickets: SupportTicketRecord[];
}

export function getPaymentIssuesAndRefunds(userId: string): {
  issues: Array<TransactionRow & { refund?: RefundRecord | null }>;
  refunds: RefundRecord[];
  tickets: SupportTicketRecord[];
} {
  const db = getDb();

  const issueTransactions = db
    .prepare(
      `SELECT * FROM transactions
       WHERE user_id = ?
         AND status IN ('FAILED', 'FAILED_DEBITED', 'PENDING', 'REFUND_INITIATED', 'REFUND_PENDING', 'REFUND_COMPLETED', 'DUPLICATE')
       ORDER BY timestamp DESC`,
    )
    .all(userId) as unknown as TransactionRow[];

  const rawRefunds = db
    .prepare(
      `SELECT r.*, t.transaction_reference, t.merchant, t.status AS tx_status, t.timestamp AS tx_timestamp
       FROM refunds r
       JOIN transactions t ON t.id = r.transaction_id
       WHERE r.user_id = ?
       ORDER BY r.updated_at DESC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const refunds: RefundRecord[] = rawRefunds.map((row) => ({
    id: String(row.id),
    user_id: String(row.user_id),
    transaction_id: String(row.transaction_id),
    refund_amount: Number(row.refund_amount),
    refund_status: String(row.refund_status),
    expected_date: String(row.expected_date),
    timeline: JSON.parse(String(row.timeline || '[]')),
    updated_at: String(row.updated_at),
    transaction_reference: String(row.transaction_reference),
    merchant: String(row.merchant),
    tx_status: String(row.tx_status),
    tx_timestamp: String(row.tx_timestamp),
  }));

  const refundByTxId = new Map(refunds.map((r) => [r.transaction_id, r]));
  const issues = issueTransactions.map((tx) => ({
    ...tx,
    refund: refundByTxId.get(tx.id) || null,
  }));

  const tickets = listSupportTickets(userId);
  return { issues, refunds, tickets };
}

export function diagnoseTransaction(userId: string, transactionId: string): ResolutionDiagnosis | null {
  const db = getDb();
  const tx = db
    .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
    .get(transactionId, userId) as unknown as TransactionRow | undefined;

  if (!tx) return null;

  const rawRefund = db
    .prepare('SELECT * FROM refunds WHERE transaction_id = ? AND user_id = ?')
    .get(transactionId, userId) as Record<string, unknown> | undefined;

  const refund: RefundRecord | null = rawRefund
    ? {
        id: String(rawRefund.id),
        user_id: String(rawRefund.user_id),
        transaction_id: String(rawRefund.transaction_id),
        refund_amount: Number(rawRefund.refund_amount),
        refund_status: String(rawRefund.refund_status),
        expected_date: String(rawRefund.expected_date),
        timeline: JSON.parse(String(rawRefund.timeline || '[]')),
        updated_at: String(rawRefund.updated_at),
      }
    : null;

  const existingTickets = listSupportTickets(userId).filter((t) => t.transaction_id === transactionId);

  let diagnosisTitle = 'Transaction Status Verified';
  let simulatedStatusExplanation = `Transaction ${tx.transaction_reference} for ₹${Number(tx.amount).toLocaleString('en-IN')} at ${tx.merchant} is marked ${tx.status}.`;
  let nextStep = 'No action required unless you do not recognise this payment.';
  let checklist = [
    'Verify the merchant name and UPI reference number in your bank statement.',
    'Keep the transaction receipt screenshot for your records.',
  ];

  if (tx.status === 'FAILED_DEBITED') {
    diagnosisTitle = 'Failed Payment with Account Debited (Auto-Reconciliation Window)';
    simulatedStatusExplanation =
      `Simulated status: ₹${Number(tx.amount).toLocaleString('en-IN')} was debited from your account, but ${tx.merchant} did not receive final settlement. ` +
      (refund
        ? `Current refund tracker state is "${refund.refund_status}" with expected reversal by ${new Date(refund.expected_date).toLocaleDateString('en-IN')}.`
        : 'Bank reconciliation is pending.');
    nextStep =
      'Wait for the T+1 to T+5 working day NPCI auto-reversal window if recent, and log a simulated support case below to track your resolution checklist.';
    checklist = [
      `Save UPI Reference Number: ${tx.transaction_reference} and debit timestamp.`,
      'Check your bank SMS / passbook to confirm the debit did not auto-reverse within 24 hours.',
      'Do NOT retry the payment immediately if merchant order status still shows "Payment Pending".',
      'Create a Paygle simulated support case to assemble dispute evidence before contacting your bank/NPCI.',
    ];
  } else if (tx.status === 'DUPLICATE') {
    const sibling = db
      .prepare(
        `SELECT transaction_reference, timestamp FROM transactions
         WHERE user_id = ? AND id != ? AND LOWER(merchant) = LOWER(?) AND ABS(amount - ?) < 0.01
         ORDER BY timestamp DESC LIMIT 1`,
      )
      .get(userId, tx.id, tx.merchant, Number(tx.amount)) as
      | { transaction_reference: string; timestamp: string }
      | undefined;

    diagnosisTitle = 'Potential Duplicate Charge Detected';
    simulatedStatusExplanation =
      `Simulated status: Two identical ₹${Number(tx.amount).toLocaleString('en-IN')} debits to ${tx.merchant} occurred within minutes` +
      (sibling ? ` (${sibling.transaction_reference} and ${tx.transaction_reference}). ` : '. ') +
      `One payment is flagged as a duplicate debit.`;
    nextStep = 'Raise a duplicate-debit support ticket with both UPI references for merchant refund reconciliation.';
    checklist = [
      sibling
        ? `Capture both UPI references: original ${sibling.transaction_reference} and duplicate ${tx.transaction_reference}.`
        : 'Capture both UPI transaction IDs showing identical amount and timestamp proximity.',
      'Check merchant order history to confirm only one order/invoice was generated.',
      'Submit a duplicate-debit dispute through your UPI app or issuing bank with both references.',
    ];
  } else if (tx.status === 'PENDING') {
    diagnosisTitle = 'Payment Pending NPCI/Bank Confirmation';
    simulatedStatusExplanation =
      `Simulated status: Payment of ₹${Number(tx.amount).toLocaleString('en-IN')} to ${tx.merchant} is awaiting final settlement response from the beneficiary bank.`;
    nextStep = 'Avoid re-paying for 30–60 minutes until the pending status settles to SUCCESS or FAILED.';
    checklist = [
      'Wait up to 60 minutes for NPCI settlement status update.',
      'Check merchant app order status before initiating a second payment.',
    ];
  } else if (tx.status === 'REFUND_INITIATED' || tx.status === 'REFUND_PENDING') {
    diagnosisTitle = 'Refund In Progress';
    simulatedStatusExplanation =
      `Simulated status: Merchant/acquirer has initiated a ₹${Number(tx.amount).toLocaleString('en-IN')} refund (${tx.status}). ` +
      (refund
        ? `Expected credit date: ${new Date(refund.expected_date).toLocaleDateString('en-IN')}.`
        : '');
    nextStep = 'Monitor the refund timeline. Escalate to your issuing bank if not credited after 5 business days.';
    checklist = [
      'Keep the merchant refund reference / credit note.',
      'Verify the original source bank account (refunds return only to the debiting account).',
    ];
  } else if (tx.status === 'REFUND_COMPLETED') {
    diagnosisTitle = 'Refund Credited';
    simulatedStatusExplanation = `Simulated status: ₹${Number(tx.amount).toLocaleString('en-IN')} has been refunded to your source account.`;
    nextStep = 'Confirm the credit entry in your bank statement.';
  }

  return {
    transaction: tx,
    refund,
    diagnosisTitle,
    simulatedStatusExplanation,
    nextStep,
    checklist,
    realWorldEscalation:
      'Prototype notice: Tickets created here are simulated for demonstration and do not submit real bank or NPCI disputes. ' +
      'For real-world UPI issues in India: (1) Raise a dispute inside your UPI app using the 12-digit UTR/RRN, ' +
      '(2) Contact your issuing bank grievance officer if unresolved after 5 working days, or ' +
      '(3) Escalate on the NPCI UPI Dispute Redressal Mechanism / RBI Ombudsman (cms.rbi.org.in).',
    existingTickets,
  };
}

export function createSupportTicket(
  userId: string,
  input: { transaction_id?: string | null; issue_type: string; description: string },
): SupportTicketRecord {
  const db = getDb();
  let linkedTx: TransactionRow | undefined;
  if (input.transaction_id) {
    linkedTx = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(input.transaction_id, userId) as unknown as TransactionRow | undefined;
    if (!linkedTx) {
      throw new Error('Referenced transaction not found for this user.');
    }
  }

  const now = new Date().toISOString();
  const id = `tkt_${crypto.randomUUID().slice(0, 12)}`;
  const ticketReference = `PG-CASE-${Math.floor(100000 + Math.random() * 900000)}`;

  const checklist = linkedTx
    ? [
        `Verify UPI Reference: ${linkedTx.transaction_reference} (₹${Number(linkedTx.amount).toLocaleString('en-IN')})`,
        'Attach bank debit SMS or passbook entry showing UTR/RRN.',
        'Confirm merchant order ID failed or remained unpaid.',
        'Monitor simulated T+3 bank reconciliation update or escalate via RBI/NPCI if real transaction.',
      ]
    : [
        'Record date, amount, and merchant UPI reference.',
        'Keep bank SMS confirmation for verification.',
        'Escalate to issuing bank grievance desk if unresolved after 5 business days.',
      ];

  const timeline = [
    {
      step: 'Simulated Case Created',
      detail: `Support case ${ticketReference} logged in Paygle Resolve prototype.`,
      timestamp: now,
      simulated: true,
    },
    {
      step: 'Evidence Checklist Generated',
      detail: linkedTx
        ? `Linked transaction ${linkedTx.transaction_reference} (${linkedTx.merchant}) with status ${linkedTx.status}.`
        : 'General payment resolution checklist attached.',
      timestamp: now,
      simulated: true,
    },
    {
      step: 'Awaiting Simulated Bank Reconciliation',
      detail: 'Prototype note: This does not transmit a live complaint to Paytm, NPCI, or your bank.',
      timestamp: now,
      simulated: true,
    },
  ];

  db.prepare(
    `INSERT INTO support_tickets (
      id, user_id, transaction_id, ticket_reference, issue_type, description,
      ticket_status, checklist, timeline, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    linkedTx?.id ?? null,
    ticketReference,
    input.issue_type,
    input.description,
    'OPEN',
    JSON.stringify(checklist),
    JSON.stringify(timeline),
    now,
    now,
  );

  logAudit(userId, 'CREATE_SUPPORT_TICKET', 'support_ticket', id, `Created simulated ticket ${ticketReference}`);

  return getSupportTicketById(userId, id)!;
}

export function listSupportTickets(userId: string): SupportTicketRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT st.*, t.merchant, t.amount, t.transaction_reference
       FROM support_tickets st
       LEFT JOIN transactions t ON t.id = st.transaction_id
       WHERE st.user_id = ?
       ORDER BY st.created_at DESC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  return rows.map(mapTicketRow);
}

export function getSupportTicketById(userId: string, ticketId: string): SupportTicketRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT st.*, t.merchant, t.amount, t.transaction_reference
       FROM support_tickets st
       LEFT JOIN transactions t ON t.id = st.transaction_id
       WHERE (st.id = ? OR st.ticket_reference = ?) AND st.user_id = ?`,
    )
    .get(ticketId, ticketId, userId) as Record<string, unknown> | undefined;

  return row ? mapTicketRow(row) : null;
}

export function advanceSimulatedTicket(userId: string, ticketId: string): SupportTicketRecord | null {
  const ticket = getSupportTicketById(userId, ticketId);
  if (!ticket) return null;

  const order = ['OPEN', 'UNDER_REVIEW', 'BANK_RECONCILIATION', 'RESOLVED'];
  const idx = order.indexOf(ticket.ticket_status);
  const nextStatus = idx >= 0 && idx < order.length - 1 ? order[idx + 1] : 'RESOLVED';
  const now = new Date().toISOString();

  const stepDescriptions: Record<string, string> = {
    UNDER_REVIEW: 'Simulated Paygle triage checked transaction status and debit timestamp.',
    BANK_RECONCILIATION: 'Simulated NPCI/issuing-bank UTR reconciliation requested.',
    RESOLVED: 'Simulated resolution completed: reversal confirmed in prototype ledger.',
  };

  const nextTimeline = [
    ...ticket.timeline,
    {
      step: `Status updated to ${nextStatus}`,
      detail: stepDescriptions[nextStatus] || 'Simulated status update recorded.',
      timestamp: now,
      simulated: true,
    },
  ];

  const db = getDb();
  db.prepare(
    `UPDATE support_tickets SET ticket_status = ?, timeline = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
  ).run(nextStatus, JSON.stringify(nextTimeline), now, ticket.id, userId);

  // Keep linked refund & transaction state synchronized in the prototype ledger
  if (ticket.transaction_id) {
    const linkedRefund = db
      .prepare('SELECT * FROM refunds WHERE transaction_id = ? AND user_id = ?')
      .get(ticket.transaction_id, userId) as Record<string, unknown> | undefined;

    if (linkedRefund && (nextStatus === 'BANK_RECONCILIATION' || nextStatus === 'RESOLVED')) {
      const existingRefundTimeline = JSON.parse(String(linkedRefund.timeline || '[]')) as Array<{
        stage: string;
        detail: string;
        timestamp: string;
        completed: boolean;
      }>;
      const newRefundStatus = nextStatus === 'RESOLVED' ? 'COMPLETED' : 'PENDING_BANK';
      const newStage = {
        stage:
          nextStatus === 'RESOLVED'
            ? 'Simulated Refund Credited'
            : 'Simulated Bank Reconciliation Active',
        detail:
          nextStatus === 'RESOLVED'
            ? `Linked case ${ticket.ticket_reference} resolved in prototype; refund marked COMPLETED.`
            : `Linked case ${ticket.ticket_reference} entered simulated bank UTR reconciliation.`,
        timestamp: now,
        completed: nextStatus === 'RESOLVED',
      };
      db.prepare('UPDATE refunds SET refund_status = ?, timeline = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        newRefundStatus,
        JSON.stringify([...existingRefundTimeline, newStage]),
        now,
        String(linkedRefund.id),
        userId,
      );

      if (nextStatus === 'RESOLVED') {
        db.prepare(
          `UPDATE transactions SET status = 'REFUND_COMPLETED'
           WHERE id = ? AND user_id = ? AND status IN ('FAILED_DEBITED', 'REFUND_INITIATED', 'REFUND_PENDING', 'DUPLICATE')`,
        ).run(ticket.transaction_id, userId);
      }
    }
  }

  logAudit(userId, 'ADVANCE_SIMULATED_TICKET', 'support_ticket', ticket.id, `Updated to ${nextStatus}`);
  return getSupportTicketById(userId, ticket.id);
}

export function resolveAssistantQuery(
  userId: string,
  query: string,
): { matchedTransactionId: string | null; diagnosis: ResolutionDiagnosis | null; matchReason: string } {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM transactions WHERE user_id = ? ORDER BY
       CASE WHEN status IN ('FAILED_DEBITED', 'DUPLICATE', 'REFUND_PENDING', 'REFUND_INITIATED', 'PENDING') THEN 0 ELSE 1 END,
       timestamp DESC`,
    )
    .all(userId) as unknown as TransactionRow[];

  const q = query.toLowerCase();
  const amountMatch = query.replace(/,/g, '').match(/\b(\d{2,7})\b/);
  const targetAmt = amountMatch ? Number(amountMatch[1]) : null;
  const refMatch = query.match(/\b(UPI\d+)\b/i);

  let matched: TransactionRow | undefined;
  let matchReason = 'Matched most recent unresolved payment issue in your ledger.';

  if (refMatch) {
    matched = rows.find((r) => r.transaction_reference.toLowerCase() === refMatch[1].toLowerCase());
    if (matched) matchReason = `Exact UPI reference match (${matched.transaction_reference}).`;
  }

  if (!matched && targetAmt !== null) {
    matched = rows.find((r) => Math.abs(Number(r.amount) - targetAmt) < 0.01);
    if (matched) matchReason = `Matched amount ₹${targetAmt.toLocaleString('en-IN')} in your transaction ledger.`;
  }

  if (!matched) {
    matched = rows.find((r) => q.includes(r.merchant.toLowerCase()));
    if (matched) matchReason = `Matched merchant "${matched.merchant}".`;
  }

  if (!matched && (q.includes('duplicate') || q.includes('twice'))) {
    matched = rows.find((r) => r.status === 'DUPLICATE');
    if (matched) matchReason = 'Matched duplicate debit transaction.';
  }

  if (!matched && (q.includes('fail') || q.includes('deducted'))) {
    matched = rows.find((r) => r.status === 'FAILED_DEBITED' || r.status === 'FAILED');
    if (matched) matchReason = 'Matched failed/debited payment.';
  }

  if (!matched) {
    matched = rows.find((r) => r.status !== 'SUCCESS') || rows[0];
  }

  if (!matched) {
    return { matchedTransactionId: null, diagnosis: null, matchReason: 'No transactions found in your ledger.' };
  }

  return {
    matchedTransactionId: matched.id,
    diagnosis: diagnoseTransaction(userId, matched.id),
    matchReason,
  };
}

function mapTicketRow(row: Record<string, unknown>): SupportTicketRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    transaction_id: row.transaction_id ? String(row.transaction_id) : null,
    ticket_reference: String(row.ticket_reference),
    issue_type: String(row.issue_type),
    description: String(row.description),
    ticket_status: String(row.ticket_status),
    checklist: JSON.parse(String(row.checklist || '[]')),
    timeline: JSON.parse(String(row.timeline || '[]')),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    merchant: row.merchant ? String(row.merchant) : undefined,
    amount: row.amount !== null && row.amount !== undefined ? Number(row.amount) : undefined,
    transaction_reference: row.transaction_reference ? String(row.transaction_reference) : undefined,
  };
}
