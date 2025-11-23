import dayjs from 'dayjs';
import Order from '../models/Order.js';
import User from '../models/User.js';
import Delivery from '../models/Delivery.js';
import Settings from '../models/Settings.js';
import { emitOrderCreated, emitOrderUpdated } from '../socket.js';

export const createOrder = async (req, res) => {
  const { items, totalPrice, orderType, address, note, paymentMethod, gcashRef, gcashProofUrl } = req.body;
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: 'No items' });
  if (!req.user || req.user.role !== 'customer') {
    return res.status(403).json({ message: 'Only customers can create orders' });
  }
  // If GCash selected, require 13-digit reference and proof URL
  const pm = (paymentMethod || 'cod');
  if (pm === 'gcash') {
    const ref = typeof gcashRef === 'string' ? gcashRef.trim() : '';
    const url = typeof gcashProofUrl === 'string' ? gcashProofUrl.trim() : '';
    if (!/^\d{13}$/.test(ref)) return res.status(400).json({ message: 'GCash reference must be 13 digits' });
    // Accept Cloudinary URLs (http/https) or legacy /uploads/ paths
    if (!url || (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('/uploads/'))) {
      return res.status(400).json({ message: 'GCash payment proof is required' });
    }
  }
  // Sanitize items to ensure unitAddonsTotal and lineTotal are properly set
  const safeItems = items.map(i => ({
    productId: i.productId || undefined,
    name: String(i.name || ''),
    quantity: Math.max(1, parseInt(i.quantity, 10) || 1),
    price: Number(i.price || 0),
    note: i.note ? String(i.note) : '',
    addons: Array.isArray(i.addons) ? i.addons.map(a => String(a)) : [],
    unitAddonsTotal: Number(i.unitAddonsTotal || 0),
    lineTotal: Number(i.lineTotal || ((Number(i.price||0) + Number(i.unitAddonsTotal||0)) * Math.max(1, parseInt(i.quantity, 10) || 1))),
    bilao: i.bilao ? {
      size: String(i.bilao.size || ''),
      items: Array.isArray(i.bilao.items) ? i.bilao.items.map(bi => ({
        name: String(bi.name || ''),
        itemId: bi.itemId || undefined,
        quantity: Math.max(1, parseInt(bi.quantity, 10) || 1),
        price: Number(bi.price || 0)
      })) : []
    } : undefined,
    fixedBilao: i.fixedBilao ? {
      size: String(i.fixedBilao.size || ''),
      minPeople: Number(i.fixedBilao.minPeople || 0),
      maxPeople: Number(i.fixedBilao.maxPeople || 0),
      description: String(i.fixedBilao.description || '')
    } : undefined
  }))
  const computedTotal = safeItems.reduce((s,i)=> s + Number(i.lineTotal || ((Number(i.price||0)+Number(i.unitAddonsTotal||0))*Number(i.quantity||1))), 0)
  const grandTotal = Number(totalPrice != null ? totalPrice : computedTotal)
  let order = await Order.create({
    customerId: req.user.id,
    items: safeItems,
    totalPrice: grandTotal,
    orderType,
    address,
    note: note || '',
    paymentMethod: pm,
    gcashRef: pm==='gcash' ? String(gcashRef||'').trim() : undefined,
    gcashProofUrl: pm==='gcash' ? String(gcashProofUrl||'').trim() : undefined
  });
  // Persist a human-friendly short order code (MC-<last6>) for easier referencing in UI
  try {
    const code = `MC-${String(order._id).slice(-6)}`;
    await Order.findByIdAndUpdate(order._id, { orderId: code });
    order.orderId = code;
  } catch (e) { /* non-fatal */ }
  order = await order.populate('customerId', 'name email phoneNumber');
  emitOrderCreated(order);
  res.status(201).json(order);
};

// Create order from POS by staff (cashier/admin)
export const createOrderByStaff = async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin' || !['cashier','admin'].includes(req.user.adminRole || '')) {
      return res.status(403).json({ message: 'Only cashier/admin can create POS orders' });
    }
    const { items, totalPrice, orderType = 'Dine-in', address, note, paymentMethod = 'cod', customerName } = req.body || {};
    // For POS, restrict payment method to Cash or GCash only
    const normalizeStaffPaymentMethod = (raw)=>{
      const s = String(raw||'').trim().toLowerCase().replace(/[^a-z]/g,'')
      if (s === 'gcash') return 'gcash'
      // treat anything else (cash, cod, cashondelivery, etc.) as cash-on-delivery
      return 'cod'
    }
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ message: 'No items' });
    // Require a customer name for POS so it shows up in admin history/process
    const name = typeof customerName === 'string' ? customerName.trim() : ''
    if (!name) return res.status(400).json({ message: 'Customer name is required' })
    // Basic sanitization and ensure line totals exist
    const safeItems = items.map(i => ({
      productId: i.productId || undefined,
      name: String(i.name || ''),
      quantity: Math.max(1, parseInt(i.quantity, 10) || 1),
      price: Number(i.price || 0),
      note: i.note ? String(i.note) : '',
      addons: Array.isArray(i.addons) ? i.addons.map(a => String(a)) : [],
      unitAddonsTotal: Number(i.unitAddonsTotal || 0),
      lineTotal: Number(i.lineTotal || ((Number(i.price||0) + Number(i.unitAddonsTotal||0)) * Math.max(1, parseInt(i.quantity, 10) || 1))),
      bilao: i.bilao ? {
        size: String(i.bilao.size || ''),
        items: Array.isArray(i.bilao.items) ? i.bilao.items.map(bi => ({
          name: String(bi.name || ''),
          itemId: bi.itemId || undefined,
          quantity: Math.max(1, parseInt(bi.quantity, 10) || 1),
          price: Number(bi.price || 0)
        })) : []
      } : undefined,
      fixedBilao: i.fixedBilao ? {
        size: String(i.fixedBilao.size || ''),
        minPeople: Number(i.fixedBilao.minPeople || 0),
        maxPeople: Number(i.fixedBilao.maxPeople || 0),
        description: String(i.fixedBilao.description || '')
      } : undefined
    }))
    const computedTotal = safeItems.reduce((s,i)=> s + Number(i.lineTotal || ((Number(i.price||0)+Number(i.unitAddonsTotal||0))*Number(i.quantity||1))), 0)
    const grandTotal = Number(totalPrice != null ? totalPrice : computedTotal)
  let order = await Order.create({
      // customerId omitted for POS orders
      customerName: name,
      items: safeItems,
      totalPrice: grandTotal,
      orderType,
      address: orderType === 'Delivery' ? (address || '') : undefined,
      note: note || '',
      paymentMethod: normalizeStaffPaymentMethod(paymentMethod)
    });
    // Persist a human-friendly short order code (MC-<last6>) for easier referencing in UI
    try {
      const code = `MC-${String(order._id).slice(-6)}`;
      await Order.findByIdAndUpdate(order._id, { orderId: code });
      order.orderId = code;
    } catch (e) { /* non-fatal */ }
    order = await Order.findById(order._id).populate('customerId', 'name email phoneNumber')
    emitOrderCreated(order)
    res.status(201).json(order)
  } catch (e) {
    try { console.error('[orders] createOrderByStaff failed:', e) } catch {}
    res.status(500).json({ message: 'Failed to create POS order' })
  }
};

export const getMyOrders = async (req, res) => {
  if (!req.user || req.user.role !== 'customer'){
    return res.status(403).json({ message: 'Only customers can view their orders' })
  }
  try{
    const DeliveryHistory = (await import('../models/DeliveryHistory.js')).default;
    const orders = await Order.find({ customerId: req.user.id }).sort({ createdAt: -1 });
    // Check for delivery proof for each order
    const ordersWithProof = await Promise.all(orders.map(async (order) => {
      const orderObj = order.toObject ? order.toObject() : order;
      // Check if there's delivery history with proof for this order
      if (orderObj.orderType === 'Delivery') {
        try {
          const history = await DeliveryHistory.findOne({ orderId: orderObj._id, proofImage: { $exists: true, $ne: null } });
          orderObj.hasDeliveryProof = !!history;
        } catch {
          orderObj.hasDeliveryProof = false;
        }
      } else {
        orderObj.hasDeliveryProof = false;
      }
      return orderObj;
    }));
    res.json(ordersWithProof);
  }catch(e){ res.status(400).json({ message: e.message }) }
};

export const getMyOrderById = async (req, res) => {
  if (!req.user || req.user.role !== 'customer'){
    return res.status(403).json({ message: 'Only customers can view their orders' })
  }
  try{
    const DeliveryHistory = (await import('../models/DeliveryHistory.js')).default;
    const order = await Order.findOne({ _id: req.params.id, customerId: req.user.id }).populate('customerId', 'name email phoneNumber');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const orderObj = order.toObject ? order.toObject() : order;
    // Check if there's delivery proof for this order
    if (orderObj.orderType === 'Delivery') {
      try {
        const history = await DeliveryHistory.findOne({ orderId: orderObj._id, proofImage: { $exists: true, $ne: null } });
        orderObj.hasDeliveryProof = !!history;
      } catch {
        orderObj.hasDeliveryProof = false;
      }
    } else {
      orderObj.hasDeliveryProof = false;
    }
    res.json(orderObj);
  }catch(e){ res.status(400).json({ message: e.message }) }
};

export const getAllOrders = async (req, res) => {
  try {
    const { today, status, start, end, paged, page = '1', limit = '20' } = req.query;
    const filter = {};
    // Date filtering
    if (today === '1' || today === 'true' || today === 'yes') {
      const s = dayjs().startOf('day').toDate();
      const e = dayjs().endOf('day').toDate();
      filter.createdAt = { $gte: s, $lte: e };
    } else if (start && end) {
      const s = dayjs(start).startOf('day').toDate();
      const e = dayjs(end).endOf('day').toDate();
      filter.createdAt = { $gte: s, $lte: e };
    }
    // Status filtering
    if (status && status !== 'All') {
      filter.status = status;
    }
    const isPaged = (paged === '1' || paged === 'true' || paged === 'yes');
    if (isPaged) {
      const pg = Math.max(1, parseInt(page, 10) || 1);
      const lm = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const [total, items] = await Promise.all([
        Order.countDocuments(filter),
        Order.find(filter).sort({ createdAt: -1 }).skip((pg - 1) * lm).limit(lm).populate('customerId', 'name email phoneNumber isFlagged')
      ]);
      const pages = Math.max(1, Math.ceil(total / lm));
      return res.json({ items, total, page: pg, pages, limit: lm });
    }
    // Legacy mode: return full list
    const orders = await Order.find(filter).sort({ createdAt: -1 }).populate('customerId', 'name email phoneNumber isFlagged');
    res.json(orders);
  } catch (e) {
    try { console.error('[orders] getAllOrders failed:', e) } catch {}
    res.status(500).json({ message: 'Failed to load orders' })
  }
};

export const updateStatus = async (req, res) => {
  try {
    const { status } = req.body;
    let order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const allowed = ['Pending','Preparing','Ready','Out for Delivery','Delivered'];
    const next = typeof status === 'string' ? status.trim() : '';
    if (next && !allowed.includes(next)) return res.status(400).json({ message: 'Invalid status' });
    // Security: only Delivery staff can mark Delivery orders as Delivered
    if (next === 'Delivered' && order.orderType === 'Delivery') {
      const role = req?.user?.role;
      const adminRole = req?.user?.adminRole || '';
      if (!(role === 'admin' && adminRole === 'delivery')) {
        return res.status(403).json({ message: 'Only Delivery staff can mark delivery orders as Delivered' });
      }
    }
    const prev = order.status;
    order.status = next || order.status;

    // Keep Ready as an explicit stage for all order types.
    // Do NOT auto-advance POS or non-delivery orders from Ready to Delivered.
    // Advancing to Delivered must be explicit (or by delivery/customer confirm for Delivery orders).
    if (order.status === 'Out for Delivery') {

      // Auto-create a Delivery record so it shows up in the Rider UI
      if (order.orderType === 'Delivery') {
        const existing = await Delivery.findOne({ orderId: String(order._id) });
        if (!existing) {
          // Determine rider id: prefer explicit riderId in request, else the acting admin's id, else default delivery account id
          const requestedRiderId = typeof req.body?.riderId === 'string' && req.body.riderId.trim() ? req.body.riderId.trim() : null;
          const actingId = req?.user?.id || null; // e.g., 'admin:delivery'
          const actingRole = req?.user?.adminRole || 'admin';
          // Prefer explicit riderId from request, else if acting admin is delivery use that id, else fall back to shared delivery account
          const riderId = requestedRiderId || (actingRole === 'delivery' ? actingId : 'admin:delivery');

          // Resolve customer details
          let customerName = order.customerName || '';
          let contact = '';
          let address = order.address || '';
          let coords = { lat: 0, lng: 0 };
          if (order.customerId) {
            try {
              const cust = await User.findById(order.customerId).lean();
              if (cust) {
                if (!customerName && cust.name) customerName = cust.name;
                if (cust.phoneNumber) contact = cust.phoneNumber;
                // Prefer explicit order address; else use customer's saved deliveryAddress
                if (!address) {
                  const da = cust.deliveryAddress || {};
                  const parts = [da.houseNumber, da.street, da.barangay, da.city, da.province, da.country].filter(Boolean);
                  if (parts.length) address = parts.join(', ');
                }
                const c = (cust.deliveryAddress && cust.deliveryAddress.coords) ? cust.deliveryAddress.coords : null;
                if (c && typeof c.lat === 'number' && typeof c.lng === 'number') {
                  coords = { lat: c.lat, lng: c.lng };
                } else if (Array.isArray(cust.addresses) && cust.addresses.length) {
                  const def = cust.addresses.find(a => a.isDefault) || cust.addresses[0];
                  const cc = def?.coords;
                  if (cc && typeof cc.lat === 'number' && typeof cc.lng === 'number') {
                    coords = { lat: cc.lat, lng: cc.lng };
                  }
                }
              }
            } catch {}
          }
          // Fallback name if still blank
          if (!customerName) customerName = 'Customer';
          if (!address) address = 'Delivery address';

          await Delivery.create({
            orderId: String(order._id),
            riderId,
            customerName,
            contact,
            address,
            location: coords,
            items: Array.isArray(order.items) ? order.items.map(i => ({
              name: String(i.name || ''),
              quantity: Math.max(1, parseInt(i.quantity, 10) || 1),
              note: i.note ? String(i.note) : '',
              addons: Array.isArray(i.addons) ? i.addons.map(a => String(a)) : []
            })) : [],
            status: 'Pending'
          });
        }
      }
    }
    await order.save();
    order = await Order.findById(order._id).populate('customerId', 'name email phoneNumber');
  try { console.log('[orders] status updated', { id: String(order._id), orderId: order.orderId, from: prev, to: order.status }) } catch {}
    emitOrderUpdated(order);
    res.json(order);
  } catch (e) {
    try { console.error('[orders] updateStatus failed:', e) } catch {}
    res.status(500).json({ message: 'Failed to update status' })
  }
};

// Delivery staff confirms delivery for orders that are Out for Delivery
export const confirmDelivered = async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin' || req.user.adminRole !== 'delivery') {
      return res.status(403).json({ message: 'Only Delivery staff can confirm delivery' });
    }
    let order = await Order.findOne({ _id: req.params.id });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.orderType !== 'Delivery') return res.status(400).json({ message: 'Only delivery orders can be confirmed by customer' });
    if (order.status !== 'Out for Delivery') return res.status(400).json({ message: 'Order is not out for delivery' });
    const prev = order.status;
    order.status = 'Delivered';
    await order.save();
    order = await Order.findById(order._id).populate('customerId', 'name email phoneNumber');
    try { console.log('[orders] customer confirmed delivered', { id: String(order._id), from: prev, to: order.status }) } catch {}
    emitOrderUpdated(order);
    res.json(order);
  } catch (e) {
    try { console.error('[orders] confirmDelivered failed:', e) } catch {}
    res.status(500).json({ message: 'Failed to confirm delivery' });
  }
};

// Customer confirms delivery (customer-only route) - now requires proof to be uploaded first
export const confirmDeliveredByCustomer = async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'customer') {
      return res.status(403).json({ message: 'Only the customer can confirm delivery' });
    }
    const DeliveryHistory = (await import('../models/DeliveryHistory.js')).default;
    let order = await Order.findOne({ _id: req.params.id, customerId: req.user.id });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.orderType !== 'Delivery') return res.status(400).json({ message: 'Only delivery orders can be confirmed by customer' });
    
    // Order must be "Delivered" (set when rider uploads proof)
    if (order.status !== 'Delivered') {
      return res.status(400).json({ message: 'Order must be delivered (proof uploaded) before you can mark as done' });
    }
    
    // Check if delivery proof exists
    const history = await DeliveryHistory.findOne({ orderId: order._id, proofImage: { $exists: true, $ne: null } });
    if (!history) {
      return res.status(400).json({ message: 'Delivery proof must be uploaded before you can mark the order as done' });
    }
    
    // Order is already "Delivered", so we just return it (customer is confirming receipt)
    // The frontend will use this to open the rating modal
    order = await Order.findById(order._id).populate('customerId', 'name email phoneNumber');
    try { console.log('[orders] customer confirmed receipt (mark as done)', { id: String(order._id), status: order.status }) } catch {}
    emitOrderUpdated(order);
    res.json(order);
  } catch (e) {
    try { console.error('[orders] confirmDeliveredByCustomer failed:', e) } catch {}
    res.status(500).json({ message: 'Failed to confirm delivery' });
  }
};

// Customer can cancel their own order only if it's still Pending
export const cancelOrderByCustomer = async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'customer') {
      return res.status(403).json({ message: 'Only customers can cancel their orders' });
    }
    const { cancelReason } = req.body || {};
    const reason = typeof cancelReason === 'string' ? cancelReason.trim() : '';
    if (!reason) return res.status(400).json({ message: 'Cancellation reason is required' });
    let order = await Order.findOne({ _id: req.params.id, customerId: req.user.id });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.status !== 'Pending') return res.status(400).json({ message: 'Only Pending orders can be canceled' });
    order.status = 'Canceled';
    order.cancelReason = reason.slice(0, 300);
    order.canceledAt = new Date();
    await order.save();
    order = await Order.findById(order._id).populate('customerId', 'name email phoneNumber');
    try { console.log('[orders] order canceled by customer', { id: String(order._id) }) } catch {}
    emitOrderUpdated(order);
    res.json(order);
  } catch (e) {
    try { console.error('[orders] cancelOrderByCustomer failed:', e) } catch {}
    res.status(500).json({ message: 'Failed to cancel order' });
  }
};

// Admin can cancel orders (e.g., invalid payment proof) if not already Delivered/Canceled
export const cancelOrderByAdmin = async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only admins can cancel orders' });
    }
    const { cancelReason } = req.body || {};
    const reasonRaw = typeof cancelReason === 'string' ? cancelReason.trim() : '';
    const reason = reasonRaw || 'Canceled by admin';
    let order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    // Allow cancellation for GCash and COD orders (fraud screening for GCash, fake orders for COD)
    if (order.paymentMethod !== 'gcash' && order.paymentMethod !== 'cod') {
      return res.status(400).json({ message: 'Only GCash and Cash on Delivery orders can be canceled via this action' });
    }
    if (order.status === 'Delivered') return res.status(400).json({ message: 'Delivered orders cannot be canceled' });
    if (order.status === 'Canceled') return res.status(400).json({ message: 'Order already canceled' });
    // Only allow cancellation in Pending status
    if (order.status !== 'Pending') {
      return res.status(400).json({ message: 'Only Pending orders can be canceled' });
    }
    const prev = order.status;
    order.status = 'Canceled';
    order.cancelReason = reason.slice(0, 300);
    order.canceledAt = new Date();
    await order.save();
    order = await Order.findById(order._id).populate('customerId', 'name email phoneNumber');
    try { console.log('[orders] order canceled by admin', { id: String(order._id), from: prev }) } catch {}
    emitOrderUpdated(order);
    res.json(order);
  } catch (e) {
    try { console.error('[orders] cancelOrderByAdmin failed:', e) } catch {}
    res.status(500).json({ message: 'Failed to cancel order' });
  }
};

// Admin can permanently delete (trash) canceled orders
export const deleteOrderIfCanceled = async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only admins can delete orders' })
    }
    const id = req.params.id
    const order = await Order.findById(id)
    if (!order) return res.status(404).json({ message: 'Order not found' })
    if (order.status !== 'Canceled') {
      return res.status(400).json({ message: 'Only canceled orders can be deleted' })
    }
    await Order.deleteOne({ _id: id })
    return res.json({ ok: true, deletedId: String(id) })
  } catch (e) {
    try { console.error('[orders] deleteOrderIfCanceled failed:', e) } catch {}
    res.status(500).json({ message: 'Failed to delete order' })
  }
};
