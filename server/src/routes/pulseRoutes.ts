import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { buildPulseOverview } from '../services/pulseService.js';

const router = Router();
router.use(requireAuth);

router.get('/overview', (req, res) => {
  const overview = buildPulseOverview(req.user!.id);
  res.json(overview);
});

export default router;
