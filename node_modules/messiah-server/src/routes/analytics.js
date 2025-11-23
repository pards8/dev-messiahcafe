import { Router } from 'express';
import { auth, requireRole } from '../middleware/auth.js';
import { salesOverTime, categoryDistribution, bilaoBreakdown, funnelStatus, kpis, feedbackAverages, ordersOverTime, customersOverTime } from '../controllers/analyticsController.js';

const router = Router();

router.get('/sales', auth, requireRole('admin'), salesOverTime);
router.get('/orders', auth, requireRole('admin'), ordersOverTime);
router.get('/customers', auth, requireRole('admin'), customersOverTime);
router.get('/categories', auth, requireRole('admin'), categoryDistribution);
router.get('/bilao', auth, requireRole('admin'), bilaoBreakdown);
router.get('/funnel', auth, requireRole('admin'), funnelStatus);
router.get('/kpis', auth, requireRole('admin'), kpis);
router.get('/feedback-averages', auth, requireRole('admin'), feedbackAverages);

export default router;
