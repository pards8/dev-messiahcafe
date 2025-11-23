import { Router } from 'express';
import { auth, requireRole, requireAdminSubrole } from '../middleware/auth.js';
import { createOrder, createOrderByStaff, getMyOrders, getMyOrderById, getAllOrders, updateStatus, confirmDelivered, confirmDeliveredByCustomer, cancelOrderByCustomer, deleteOrderIfCanceled, cancelOrderByAdmin } from '../controllers/orderController.js';

const router = Router();

router.post('/', auth, requireRole('customer'), createOrder);
router.post('/pos', auth, requireRole('admin'), requireAdminSubrole('cashier','admin'), createOrderByStaff);
router.get('/me', auth, requireRole('customer'), getMyOrders);
router.get('/:id', auth, requireRole('customer'), getMyOrderById);
router.get('/', auth, requireRole('admin'), getAllOrders);
router.patch('/:id/status', auth, requireRole('admin'), updateStatus);
// Delivery staff confirms delivery
// Delivery staff confirm (legacy/admin)
router.patch('/:id/confirm-delivered', auth, requireRole('admin'), requireAdminSubrole('delivery'), confirmDelivered);
// Customer confirm (preferred)
router.post('/:id/confirm-delivered', auth, requireRole('customer'), confirmDeliveredByCustomer);
// Customer cancels their own order (Pending only)
router.post('/:id/cancel', auth, requireRole('customer'), cancelOrderByCustomer);
// Admin cancels order (e.g., invalid GCash proof)
router.post('/:id/admin-cancel', auth, requireRole('admin'), cancelOrderByAdmin);
// Admin can delete canceled orders
router.delete('/:id', auth, requireRole('admin'), deleteOrderIfCanceled);

export default router;
