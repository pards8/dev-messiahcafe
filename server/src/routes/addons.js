import { Router } from 'express';
import { auth, requireRole } from '../middleware/auth.js';
import { getPublicByCategory, getAll, upsertByCategory, deleteByCategory, getAdminByCategory, getPublicGlobal, getAdminGlobal, upsertGlobal } from '../controllers/addonsController.js';

const router = Router();

// Public
router.get('/public', getPublicGlobal);
router.get('/public/:category', getPublicByCategory);

// Admin
router.get('/', auth, requireRole('admin'), getAll);
router.get('/global', auth, requireRole('admin'), getAdminGlobal);
router.put('/global', auth, requireRole('admin'), upsertGlobal);
router.get('/:category', auth, requireRole('admin'), getAdminByCategory);
router.put('/:category', auth, requireRole('admin'), upsertByCategory);
router.delete('/:category', auth, requireRole('admin'), deleteByCategory);

export default router;
