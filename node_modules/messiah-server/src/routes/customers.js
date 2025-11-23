import { Router } from 'express';
import { auth, requireRole, requireAdminSubrole } from '../middleware/auth.js';
import { getCustomersCount, saveAddress, getAddress, calculateDeliveryFee, listAddresses, upsertAddress, deleteAddress, setDefaultAddress, updateProfile, changePassword, getCustomersList, toggleCustomerFlag } from '../controllers/customerController.js';

const router = Router();

router.get('/count', auth, requireRole('admin'), getCustomersCount);
router.post('/address', auth, requireRole('customer'), saveAddress);
router.get('/address', auth, requireRole('customer'), getAddress);
router.get('/addresses', auth, requireRole('customer'), listAddresses);
router.post('/addresses', auth, requireRole('customer'), upsertAddress);
router.delete('/addresses', auth, requireRole('customer'), deleteAddress);
router.post('/addresses/default', auth, requireRole('customer'), setDefaultAddress);
router.post('/delivery-fee', auth, requireRole('customer'), calculateDeliveryFee);
router.put('/profile', auth, requireRole('customer'), updateProfile);
router.put('/password', auth, requireRole('customer'), changePassword);

// Admin routes for customer management
router.get('/admin/list', auth, requireAdminSubrole('admin'), getCustomersList);
router.put('/admin/:id/flag', auth, requireAdminSubrole('admin'), toggleCustomerFlag);

export default router;
