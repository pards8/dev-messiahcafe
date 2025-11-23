import { Router } from 'express'
import { auth, requireRole } from '../middleware/auth.js'
import { upload, uploadToCloudinary } from '../../config/multer.js'
import * as ctrl from '../controllers/fixedBilaoController.js'

const router = Router()

router.get('/', auth, requireRole('admin'), ctrl.list)
router.get('/public', async (req, res) => {
  try {
    const items = await (await import('../models/FixedBilao.js')).default.find({ availability: true }).sort({ name: 1 }).lean()
    res.json(items.map(i => ({ _id: i._id, name: i.name, sizes: i.sizes, imageUrl: i.imageUrl })))
  } catch (e) {
    res.status(500).json({ message: 'Failed to load fixed bilao items' })
  }
})
router.post('/', auth, requireRole('admin'), upload.single('image'), uploadToCloudinary, ctrl.create)
router.put('/:id', auth, requireRole('admin'), upload.single('image'), uploadToCloudinary, ctrl.update)
router.delete('/:id', auth, requireRole('admin'), ctrl.remove)

export default router

