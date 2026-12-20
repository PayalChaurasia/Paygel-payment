import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  advanceSimulatedTicket,
  createSupportTicket,
  diagnoseTransaction,
  getPaymentIssuesAndRefunds,
  getSupportTicketById,
  listSupportTickets,
  resolveAssistantQuery,
} from '../services/resolveService.js';
import { sanitizeUntrustedText } from '../utils/security.js';

const router = Router();
router.use(requireAuth);

const createTicketSchema = z.object({
  transaction_id: z.string().nullable().optional(),
  issue_type: z.enum([
    'FAILED_PAYMENT_DEBITED',
    'DELAYED_REFUND',
    'DUPLICATE_CHARGE',
    'PENDING_SETTLEMENT',
    'SUSPICIOUS_ACTIVITY',
    'OTHER',
  ]),
  description: z.string().min(8).max(1000),
});

const assistSchema = z.object({
  query: z.string().min(2).max(500),
});

router.get('/overview', (req, res) => {
  const data = getPaymentIssuesAndRefunds(req.user!.id);
  res.json(data);
});

router.post('/assist', validateBody(assistSchema), (req, res) => {
  const { query } = req.body as z.infer<typeof assistSchema>;
  const result = resolveAssistantQuery(req.user!.id, sanitizeUntrustedText(query));
  res.json(result);
});

router.get('/diagnose/:transactionId', (req, res) => {
  const diagnosis = diagnoseTransaction(req.user!.id, req.params.transactionId);
  if (!diagnosis) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }
  res.json({ diagnosis });
});

router.get('/tickets', (req, res) => {
  res.json({ tickets: listSupportTickets(req.user!.id) });
});

router.get('/tickets/:id', (req, res) => {
  const ticket = getSupportTicketById(req.user!.id, req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Support ticket not found.' });
    return;
  }
  res.json({ ticket });
});

router.post('/tickets', validateBody(createTicketSchema), (req, res) => {
  const body = req.body as z.infer<typeof createTicketSchema>;
  try {
    const ticket = createSupportTicket(req.user!.id, {
      transaction_id: body.transaction_id ?? null,
      issue_type: body.issue_type,
      description: sanitizeUntrustedText(body.description),
    });
    res.status(201).json({ ticket });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create ticket' });
  }
});

router.post('/tickets/:id/advance', (req, res) => {
  const updated = advanceSimulatedTicket(req.user!.id, req.params.id);
  if (!updated) {
    res.status(404).json({ error: 'Support ticket not found.' });
    return;
  }
  res.json({ ticket: updated });
});

export default router;
