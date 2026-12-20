import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { askPaygleAi } from '../services/aiService.js';

const router = Router();
router.use(requireAuth);

const chatSchema = z.object({
  message: z.string().min(2).max(1200),
  language: z.enum(['en', 'hi', 'mr']).default('en'),
});

router.post('/chat', validateBody(chatSchema), async (req, res) => {
  const { message, language } = req.body as z.infer<typeof chatSchema>;
  const response = await askPaygleAi(req.user!.id, message, language);
  res.json(response);
});

export default router;
