import { Router } from 'express';
import { auth, requireRole } from '../middleware/auth.js';
import { getRiders, getRider, createRider, updateRider, deleteRider } from '../controllers/deliveryRiderController.js';

const router = Router();

// All routes require admin authentication
router.get('/', auth, requireRole('admin'), getRiders);
router.get('/:id', auth, requireRole('admin'), getRider);
router.post('/', auth, requireRole('admin'), createRider);
router.put('/:id', auth, requireRole('admin'), updateRider);
router.delete('/:id', auth, requireRole('admin'), deleteRider);

export default router;

