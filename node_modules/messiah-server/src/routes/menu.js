import { Router } from 'express';
import { auth, requireRole } from '../middleware/auth.js';
import { listPublic, listAll, createItem, updateItem, deleteItem } from '../controllers/menuController.js';
import { upload, uploadToCloudinary } from '../../config/multer.js';

const router = Router();

router.get('/public', listPublic);
router.get('/', auth, requireRole('admin'), listAll);
router.post('/', auth, requireRole('admin'), upload.single('image'), uploadToCloudinary, createItem);
router.put('/:id', auth, requireRole('admin'), upload.single('image'), uploadToCloudinary, updateItem);
router.delete('/:id', auth, requireRole('admin'), deleteItem);

export default router;
