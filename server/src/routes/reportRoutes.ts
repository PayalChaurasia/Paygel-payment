import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { buildWeeklyReport } from '../services/weeklyReportService.js';
import { logAudit } from '../utils/audit.js';

const router = Router();
router.use(requireAuth);

router.get('/weekly', (req, res) => {
  const report = buildWeeklyReport(req.user!.id);
  logAudit(req.user!.id, 'VIEW_WEEKLY_REPORT', 'weekly_report', req.user!.id, 'Generated weekly financial health report');
  res.json({ report });
});

export default router;
