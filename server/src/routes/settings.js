import { Router } from 'express';
import { auth, requireRole, requireAdminSubrole } from '../middleware/auth.js';
import { getSettings, updateSettings, isOpen, getPublicPayment, getHours, updateHours, uploadGcashQr } from '../controllers/settingsController.js';
import { upload, uploadToCloudinary } from '../../config/multer.js';

const router = Router();

router.get('/public/is-open', isOpen);
router.get('/public/payment', getPublicPayment);
// Settings should only be accessible to main admin, not cashier/delivery subroles
router.get('/', auth, requireRole('admin'), requireAdminSubrole('admin'), getSettings);
router.put('/', auth, requireRole('admin'), requireAdminSubrole('admin'), updateSettings);
router.get('/hours', auth, requireRole('admin'), requireAdminSubrole('admin'), getHours);
router.put('/hours', auth, requireRole('admin'), requireAdminSubrole('admin'), updateHours);
router.post('/qr', auth, requireRole('admin'), requireAdminSubrole('admin'), upload.single('qr'), uploadToCloudinary, uploadGcashQr);

export default router;
