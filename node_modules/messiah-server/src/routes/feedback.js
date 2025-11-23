import { Router } from 'express';
import { auth, requireRole } from '../middleware/auth.js';
import { createFeedback, listFeedbacks, listMyFeedbacks, summarizeFeedbacks, aiHealth } from '../controllers/feedbackController.js';

const router = Router();

router.post('/', auth, createFeedback);
router.get('/', auth, requireRole('admin'), listFeedbacks);
router.get('/mine', auth, listMyFeedbacks);
router.get('/ai-summary', auth, requireRole('admin'), summarizeFeedbacks);
router.get('/ai-health', auth, requireRole('admin'), aiHealth);

export default router;
