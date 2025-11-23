import { Router } from 'express'
import { auth, requireRole } from '../middleware/auth.js'
import { upload, uploadToCloudinary } from '../../config/multer.js'
import * as ctrl from '../controllers/bilaoSetController.js'

const router = Router()

router.get('/', auth, requireRole('admin'), ctrl.list)
router.get('/public', ctrl.listPublic)
router.post('/', auth, requireRole('admin'), upload.single('image'), uploadToCloudinary, ctrl.create)
router.put('/:id', auth, requireRole('admin'), upload.single('image'), uploadToCloudinary, ctrl.update)
router.delete('/:id', auth, requireRole('admin'), ctrl.remove)

export default router
