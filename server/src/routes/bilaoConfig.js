import { Router } from 'express'
import { getPublic, getAdmin, updateConfig } from '../controllers/bilaoConfigController.js'

const router = Router()

router.get('/', getPublic)
router.get('/admin', ...getAdmin)
router.put('/', ...updateConfig)

export default router

