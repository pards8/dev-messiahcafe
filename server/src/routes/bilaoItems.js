import { Router } from 'express'
import { auth, requireRole } from '../middleware/auth.js'
import { upload, uploadToCloudinary } from '../../config/multer.js'
import * as ctrl from '../controllers/bilaoItemController.js'

const router = Router()

router.get('/', auth, requireRole('admin'), ctrl.list)
router.get('/public', async (req,res)=>{
	try{
		const items = await (await import('../models/BilaoItem.js')).default.find({ availability: true }).sort({ name: 1 }).lean()
		res.json(items.map(i=> ({ _id:i._id, name:i.name, price:i.price, imageUrl:i.imageUrl })))
	}catch(e){ res.status(500).json({ message: 'Failed to load bilao items' }) }
})
router.post('/', auth, requireRole('admin'), upload.single('image'), uploadToCloudinary, ctrl.create)
router.put('/:id', auth, requireRole('admin'), upload.single('image'), uploadToCloudinary, ctrl.update)
router.delete('/:id', auth, requireRole('admin'), ctrl.remove)

export default router
