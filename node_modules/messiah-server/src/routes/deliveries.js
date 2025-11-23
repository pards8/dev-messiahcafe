import { Router } from 'express'
import { getAssigned, updateStatus, uploadProof, getHistory, getAllHistory } from '../controllers/deliveriesController.js'
import { upload, uploadToCloudinary } from '../../config/multer.js'
import { auth, requireRole, requireAdminSubrole } from '../middleware/auth.js'

const router = Router()

// Note: Protect with admin auth (delivery subrole). You can refine middleware to check subroles.
router.get('/assigned/:riderId', auth, requireRole('admin'), requireAdminSubrole('delivery','admin'), getAssigned)
// All delivery history (admin) - shows delivered proofs
router.get('/history', auth, requireRole('admin'), requireAdminSubrole('delivery','admin'), getAllHistory)
router.patch('/update-status/:deliveryId', auth, requireRole('admin'), requireAdminSubrole('delivery','admin'), updateStatus)
router.post('/proof/:deliveryId', auth, requireRole('admin'), requireAdminSubrole('delivery','admin'), upload.single('photo'), uploadToCloudinary, uploadProof)
router.get('/history/:riderId', auth, requireRole('admin'), requireAdminSubrole('delivery','admin'), getHistory)

export default router
