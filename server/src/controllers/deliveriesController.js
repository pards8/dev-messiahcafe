import Delivery from '../models/Delivery.js'
import DeliveryHistory from '../models/DeliveryHistory.js'
import Order from '../models/Order.js'
import User from '../models/User.js'
import { emitDeliveryUpdated, emitOrderUpdated, emitDeliveryProof } from '../socket.js'

const toPublicUrl = (req, filenameOrUrl) => {
  if (!filenameOrUrl) return null
  // If it's already a full Cloudinary URL (starts with http:// or https://), return as-is
  if (filenameOrUrl.startsWith('http://') || filenameOrUrl.startsWith('https://')) {
    return filenameOrUrl
  }
  // Legacy local file support (for backward compatibility during migration)
  // Use SERVER_PUBLIC_URL if set, otherwise try to use the request origin for network accessibility
  if (process.env.SERVER_PUBLIC_URL) {
    return `${process.env.SERVER_PUBLIC_URL}/uploads/${filenameOrUrl}`
  }
  // Try to get origin from request headers (works for network access)
  const origin = req.get('origin') || req.get('referer')
  if (origin) {
    try {
      const url = new URL(origin)
      return `${url.protocol}//${url.host}/uploads/${filenameOrUrl}`
    } catch {}
  }
  // Fallback: use request host (may be localhost, but better than nothing)
  const base = `${req.protocol}://${req.get('host')}`
  return `${base}/uploads/${filenameOrUrl}`
}

export const getAssigned = async (req, res, next) => {
  try{
    const { riderId } = req.params
    // Backfill: ensure any orders already Out for Delivery have Delivery records
    // Use the shared delivery account "admin:delivery" when riderId is not provided
    const sharedRider = riderId || 'admin:delivery'
    try {
      // Gather existing delivery order ids (as strings)
      const existing = await Delivery.find({}, { orderId: 1, _id: 0 }).lean()
      const existingSet = new Set((existing || []).map(d => String(d.orderId)))
      // Load all Delivery orders currently Out for Delivery
      const orders = await Order.find({ orderType: 'Delivery', status: 'Out for Delivery' }).lean()
      const missing = orders.filter(o => !existingSet.has(String(o._id)))
      if (missing.length) {
        for (const o of missing) {
          let customerName = o.customerName || ''
          let contact = ''
          let address = o.address || ''
          let coords = { lat: 0, lng: 0 }
          if (o.customerId) {
            try {
              const cust = await User.findById(o.customerId).lean()
              if (cust) {
                if (!customerName && cust.name) customerName = cust.name
                if (cust.phoneNumber) contact = cust.phoneNumber
                if (!address) {
                  const da = cust.deliveryAddress || {}
                  const parts = [da.houseNumber, da.street, da.barangay, da.city, da.province, da.country].filter(Boolean)
                  if (parts.length) address = parts.join(', ')
                }
                const c = (cust.deliveryAddress && cust.deliveryAddress.coords) ? cust.deliveryAddress.coords : null
                if (c && typeof c.lat === 'number' && typeof c.lng === 'number') {
                  coords = { lat: c.lat, lng: c.lng }
                } else if (Array.isArray(cust.addresses) && cust.addresses.length) {
                  const def = cust.addresses.find(a => a.isDefault) || cust.addresses[0]
                  const cc = def?.coords
                  if (cc && typeof cc.lat === 'number' && typeof cc.lng === 'number') {
                    coords = { lat: cc.lat, lng: cc.lng }
                  }
                }
              }
            } catch {}
          }
          if (!customerName) customerName = 'Customer'
          if (!address) address = 'Delivery address'
          try {
            const items = Array.isArray(o.items) ? o.items.map(i => ({
              name: String(i.name || ''),
              quantity: Math.max(1, parseInt(i.quantity, 10) || 1),
              note: i.note ? String(i.note) : '',
              addons: Array.isArray(i.addons) ? i.addons.map(a => String(a)) : []
            })) : []
            await Delivery.create({
              orderId: String(o._id),
              riderId: sharedRider,
              customerName,
              contact,
              address,
              location: coords,
              items,
              status: 'Pending'
            })
          } catch {}
        }
      }
    } catch {}
    let list = await Delivery.find({ riderId, status: { $in: ['Pending','Picked Up','On The Way'] } }).sort('-updatedAt')
    // Patch existing deliveries missing items snapshot or contact info
    try {
      for (const d of list) {
        if (!d.items || d.items.length === 0) {
          const o = await Order.findById(d.orderId).lean()
          if (o && Array.isArray(o.items) && o.items.length) {
            const items = o.items.map(i => ({
              name: String(i.name || ''),
              quantity: Math.max(1, parseInt(i.quantity, 10) || 1),
              note: i.note ? String(i.note) : '',
              addons: Array.isArray(i.addons) ? i.addons.map(a => String(a)) : []
            }))
            await Delivery.updateOne({ _id: d._id }, { $set: { items } })
            d.items = items
          }
        }
        try {
          const o = await Order.findById(d.orderId).populate('customerId', 'name phoneNumber').lean()
          const cust = o?.customerId
          const updates = {}
          if (!d.customerName && (o?.customerName || cust?.name)) updates.customerName = o?.customerName || cust?.name
          if (cust?.phoneNumber && cust.phoneNumber !== d.contact) updates.contact = cust.phoneNumber
          if (Object.keys(updates).length) {
            await Delivery.updateOne({ _id: d._id }, { $set: updates })
            Object.assign(d, updates)
          }
        } catch {}
      }
    } catch {}
    res.json(list)
  }catch(e){ next(e) }
}

export const updateStatus = async (req, res, next) => {
  try{
    const { deliveryId } = req.params
    const { status, notes } = req.body || {}
    if (!status) return res.status(400).json({ message:'status required' })
    const d = await Delivery.findById(deliveryId)
    if (!d) return res.status(404).json({ message:'Not found' })
    d.status = status
    if (notes) d.notes = notes
    await d.save()
    // Also reflect status in the related order + notify customer via websockets
    try {
      const order = await Order.findById(d.orderId).populate('customerId','name email phoneNumber')
      if (order) {
        const prev = order.status
        if (status === 'On The Way' || status === 'Picked Up') {
          // Normalize rider state to order state
          if (order.status !== 'Out for Delivery') {
            order.status = 'Out for Delivery'
          }
        } else if (status === 'Delivered') {
          order.status = 'Delivered'
        }
        await order.save()
        // Emit both orderUpdated (for general UIs) and deliveryUpdated (for customer bell shortcuts)
        try { emitOrderUpdated(await Order.findById(order._id).populate('customerId','name email phoneNumber')) } catch {}
        try { if (order.customerId) emitDeliveryUpdated(order.customerId._id || order.customerId, { status, orderId: String(order._id) }) } catch {}
        try { console.log('[deliveries] rider updated status', { deliveryId: String(d._id), order: String(order._id), from: prev, to: order.status, riderStatus: status }) } catch {}
      }
    } catch {}
    // If delivered or failed, persist to history (only if proof not uploaded yet)
    // If proof is uploaded, uploadProof will handle creating/updating the history entry
    if ((status === 'Delivered' || status === 'Failed') && !d.proofImage){
      // Check if history entry already exists
      const existing = await DeliveryHistory.findOne({ orderId: d.orderId })
      if (!existing) {
        await DeliveryHistory.create({
          riderId: d.riderId,
          orderId: d.orderId,
          customerName: d.customerName,
          address: d.address,
          deliveryDate: new Date(),
          status,
          notes: d.notes,
          proofImage: null
        })
      }
    }
    res.json(d)
  }catch(e){ next(e) }
}

export const uploadProof = async (req, res, next) => {
  try{
    const { deliveryId } = req.params
    const { notes } = req.body || {}
    const d = await Delivery.findById(deliveryId)
    if (!d) return res.status(404).json({ message:'Not found' })
    if (!req.file) return res.status(400).json({ message:'photo required' })
    // Cloudinary returns the full URL in req.file.path
    d.proofImage = req.file.path
    if (notes) d.notes = notes
    d.status = 'Delivered'
    await d.save()
      // Update order status to Delivered and notify related order/customers and admins
      try {
        const order = await Order.findById(d.orderId).populate('customerId','name email phoneNumber')
        if (order) {
          // Update order status to Delivered when proof is uploaded
          if (order.status !== 'Delivered') {
            order.status = 'Delivered'
            await order.save()
          }
          try { emitOrderUpdated(await Order.findById(order._id).populate('customerId','name email phoneNumber')) } catch {}
          try { if (order.customerId) emitDeliveryUpdated(order.customerId._id || order.customerId, { status: 'Delivered', orderId: String(order._id) }) } catch {}
        }
      } catch {}

      // History (persist delivered proof) - update existing or create new
      let history = await DeliveryHistory.findOne({ orderId: d.orderId })
      if (history) {
        // Update existing history entry with proof image
        history.proofImage = d.proofImage
        history.notes = d.notes || history.notes
        history.status = 'Delivered'
        history.deliveryDate = new Date()
        await history.save()
        // Refresh to get updated document
        history = await DeliveryHistory.findById(history._id).lean()
      } else {
        // Create new history entry
        history = await DeliveryHistory.create({
          riderId: String(d.riderId || ''),
          orderId: d.orderId,
          customerName: d.customerName,
          address: d.address,
          deliveryDate: new Date(),
          status: 'Delivered',
          notes: d.notes,
          proofImage: d.proofImage
        })
        history = history.toObject ? history.toObject() : history
      }
      // Emit to admins a deliveryProof payload with a public URL
      try {
        const payload = { ...history, proofUrl: toPublicUrl(req, history.proofImage) }
        try { emitDeliveryProof(payload) } catch {}
      } catch {}

      res.json({ ...d.toObject(), proofUrl: toPublicUrl(req, d.proofImage) })
  }catch(e){ next(e) }
}

export const getHistory = async (req, res, next) => {
  try{
    const { riderId } = req.params
    const list = await DeliveryHistory.find({ riderId }).sort('-deliveryDate')
    // add public proof URL for convenience
    const mapped = (list || []).map(l => ({ ...l.toObject ? l.toObject() : l, proofUrl: toPublicUrl(req, l.proofImage) }))
    res.json(mapped)
  }catch(e){ next(e) }
}

export const getAllHistory = async (req, res, next) => {
  try{
    const DeliveryRider = (await import('../models/DeliveryRider.js')).default
    const mongoose = (await import('mongoose')).default
    const list = await DeliveryHistory.find({}).sort('-deliveryDate').lean()
    
    // Resolve rider names
    const mapped = await Promise.all((list || []).map(async (l) => {
      const obj = { ...l, proofUrl: toPublicUrl(req, l.proofImage) }
      // Check if riderId is a valid ObjectId (individual rider account)
      if (mongoose.Types.ObjectId.isValid(l.riderId) && String(l.riderId).length === 24) {
        try {
          const rider = await DeliveryRider.findById(l.riderId).lean()
          if (rider) {
            obj.riderName = rider.name
          } else {
            obj.riderName = 'Unknown Rider'
          }
        } catch {
          obj.riderName = 'Unknown Rider'
        }
      } else {
        // It's a string identifier like "admin:delivery" - use shared account name
        obj.riderName = 'Shared Delivery Account'
      }
      return obj
    }))
    
    res.json(mapped)
  }catch(e){ next(e) }
}
