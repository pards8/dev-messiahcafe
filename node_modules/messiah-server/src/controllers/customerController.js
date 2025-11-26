import User from '../models/User.js';
import Settings from '../models/Settings.js';
import Order from '../models/Order.js';
import { sendPasswordChangeEmail } from '../utils/mailer.js';

export const getCustomersCount = async (req, res) => {
  const count = await User.countDocuments({ role: 'customer' });
  res.json({ count });
};

export const saveAddress = async (req, res) => {
  if(!req.user || req.user.role !== 'customer') return res.status(403).json({ message: 'Only customers' });
  const { houseNumber, street, barangay, city, province, country, coords } = req.body || {};
  if(!street || !barangay || !city) return res.status(400).json({ message: 'Missing required address fields' });
  const user = await User.findById(req.user.id);
  if(!user) return res.status(404).json({ message: 'User not found' });
  user.deliveryAddress = {
    houseNumber: houseNumber || '',
    street: street || '',
    barangay: barangay || '',
    city: city || '',
    province: province || '',
    country: country || '',
    coords: coords && typeof coords === 'object' ? { lat: coords.lat, lng: coords.lng } : undefined,
    updatedAt: new Date()
  };
  // Also upsert into addresses[] and mark as default if it's the first
  const asDoc = {
    houseNumber: houseNumber || '', street: street || '', barangay: barangay || '', city: city || '', province: province || '', country: country || '',
    coords: coords && typeof coords === 'object' ? { lat: coords.lat, lng: coords.lng } : undefined,
    updatedAt: new Date()
  };
  if (!Array.isArray(user.addresses)) user.addresses = [];
  // if identical (street+barangay+city+province+country) exists, update it; else push
  const idx = user.addresses.findIndex(a => (
    (a.street||'')===asDoc.street && (a.barangay||'')===asDoc.barangay && (a.city||'')===asDoc.city && (a.province||'')===asDoc.province && (a.country||'')===asDoc.country
  ));
  if (idx >= 0) {
    user.addresses[idx] = { ...(user.addresses[idx].toObject?.() || user.addresses[idx]), ...asDoc };
  } else {
    const makeDefault = user.addresses.length === 0;
    user.addresses.push({ ...asDoc, isDefault: makeDefault });
    if (makeDefault) {
      // ensure only one default
      user.addresses = user.addresses.map((a,i)=> ({ ...a, isDefault: i===user.addresses.length-1 }));
    }
  }
  await user.save();
  res.json({ ok:true, deliveryAddress: user.deliveryAddress });
};

export const getAddress = async (req,res) => {
  if(!req.user || req.user.role !== 'customer') return res.status(403).json({ message: 'Only customers' });
  const user = await User.findById(req.user.id).select('deliveryAddress');
  if(!user) return res.status(404).json({ message: 'User not found' });
  res.json({ deliveryAddress: user.deliveryAddress || null });
};

// New: list all saved addresses
export const listAddresses = async (req,res) => {
  if(!req.user || req.user.role !== 'customer') return res.status(403).json({ message: 'Only customers' });
  const user = await User.findById(req.user.id).select('addresses');
  if(!user) return res.status(404).json({ message: 'User not found' });
  res.json({ addresses: Array.isArray(user.addresses) ? user.addresses : [] });
};

// New: add or update an address (by index)
export const upsertAddress = async (req,res) => {
  const { index, address } = req.body || {};
  if (!address || !address.street || !address.barangay || !address.city) return res.status(400).json({ message: 'Missing required fields' });
  if(!req.user || req.user.role !== 'customer') return res.status(403).json({ message: 'Only customers' });
  const user = await User.findById(req.user.id);
  if(!user) return res.status(404).json({ message: 'User not found' });
  if (!Array.isArray(user.addresses)) user.addresses = [];
  const doc = { ...address, updatedAt: new Date() };
  if (typeof index === 'number' && index >= 0 && index < user.addresses.length) {
    user.addresses[index] = { ...(user.addresses[index].toObject?.() || user.addresses[index]), ...doc };
  } else {
    user.addresses.push({ ...doc, isDefault: user.addresses.length === 0 });
  }
  await user.save();
  res.json({ addresses: user.addresses });
};

// New: delete an address by index
export const deleteAddress = async (req,res) => {
  const { index } = req.body || {};
  if(!req.user || req.user.role !== 'customer') return res.status(403).json({ message: 'Only customers' });
  const user = await User.findById(req.user.id);
  if(!user) return res.status(404).json({ message: 'User not found' });
  if (!Array.isArray(user.addresses)) user.addresses = [];
  if (typeof index !== 'number' || index < 0 || index >= user.addresses.length) return res.status(400).json({ message: 'Invalid index' });
  const removed = user.addresses.splice(index,1)[0];
  // if default removed, make first (if any) default
  if (removed?.isDefault && user.addresses.length) user.addresses[0].isDefault = true;
  await user.save();
  res.json({ addresses: user.addresses });
};

// New: set default address by index
export const setDefaultAddress = async (req,res) => {
  const { index } = req.body || {};
  if(!req.user || req.user.role !== 'customer') return res.status(403).json({ message: 'Only customers' });
  const user = await User.findById(req.user.id);
  if(!user) return res.status(404).json({ message: 'User not found' });
  if (!Array.isArray(user.addresses)) user.addresses = [];
  if (typeof index !== 'number' || index < 0 || index >= user.addresses.length) return res.status(400).json({ message: 'Invalid index' });
  user.addresses = user.addresses.map((a,i)=> ({ ...a.toObject?.() || a, isDefault: i === index }));
  await user.save();
  res.json({ addresses: user.addresses });
};

// POST /api/customers/delivery-fee  { coords: { lat, lng } }
export const calculateDeliveryFee = async (req,res) => {
  if(!req.user || req.user.role !== 'customer') return res.status(403).json({ message: 'Only customers' });
  const { coords } = req.body || {};
  if(!coords || typeof coords.lat !== 'number' || typeof coords.lng !== 'number'){
    return res.status(400).json({ message: 'coords.lat and coords.lng required' });
  }
  // Store reference location (Messiah Cafe) – WRR6+3GV, Calaca, Batangas
  // 13.940332816986029, 120.8112718585466
  const storeLat = 13.940332816986029;
  const storeLng = 120.8112718585466;

  const toRad = d => d * Math.PI / 180;
  const R = 6371; // km
  const dLat = toRad(coords.lat - storeLat);
  const dLon = toRad(coords.lng - storeLng);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(storeLat)) * Math.cos(toRad(coords.lat)) * Math.sin(dLon/2)**2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const distanceKm = R * c; // distance in km

  // Pricing rules:
  // - Fixed base fee: ₱20
  // - Plus ₱5 for every 3 km block AFTER the first 3 km (rounded up to next block)
  //   Examples: 0-3km => +₱0, 3.1-6km => +₱5, 6.1-9km => +₱10, etc.
  const settings = await Settings.getSingleton();
  const baseFee = Number(settings.deliveryFee ?? 20) || 20;
  const blockKm = 3;
  const blockFee = 5;
  const freeThresholdKm = 3; // first 3km included in base
  const chargeable = Math.max(0, distanceKm - freeThresholdKm);
  const blocks = Math.ceil(chargeable / blockKm);
  const extra = blocks * blockFee;
  const fee = Math.round(baseFee + extra);

  res.json({
    distanceKm: Number(distanceKm.toFixed(2)),
    fee,
    breakdown: { baseFee, blockKm, blockFee, freeThresholdKm, blocks, extra }
  });
};

// PUT /api/customers/profile { name, phoneNumber }
export const updateProfile = async (req, res) => {
  try {
    if(!req.user || req.user.role !== 'customer') return res.status(403).json({ message: 'Only customers' });
    const { name, phoneNumber } = req.body || {};
    const nameTrim = (name||'').trim();
    if (!nameTrim) return res.status(400).json({ message: 'Name is required' });
    if (phoneNumber && !/^\d{11}$/.test(String(phoneNumber))) return res.status(400).json({ message: 'Phone must be exactly 11 digits' });
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    user.name = nameTrim;
    user.phoneNumber = phoneNumber || undefined;
    await user.save();
    res.json({ ok:true, user: { id:user._id, name:user.name, email:user.email, phoneNumber:user.phoneNumber } });
  } catch (e) {
    res.status(400).json({ message: e.message || 'Update failed' });
  }
}

// PUT /api/customers/password { currentPassword, newPassword, confirmPassword }
export const changePassword = async (req, res) => {
  try {
    if(!req.user || req.user.role !== 'customer') return res.status(403).json({ message: 'Only customers' });
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    
    if (!currentPassword) return res.status(400).json({ message: 'Current password is required' });
    if (!newPassword) return res.status(400).json({ message: 'New password is required' });
    if (newPassword.length < 6) return res.status(400).json({ message: 'New password must be at least 6 characters' });
    if (newPassword !== confirmPassword) return res.status(400).json({ message: 'New password and confirmation do not match' });
    
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    
    // Verify current password
    const isCurrentPasswordValid = await user.comparePassword(currentPassword);
    if (!isCurrentPasswordValid) {
      // Use 400 so the client does not treat this as an auth error and force logout
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    
    // Check if new password is same as current
    const isSamePassword = await user.comparePassword(newPassword);
    if (isSamePassword) {
      return res.status(400).json({ message: 'New password must be different from current password' });
    }
    
    // Update password
    await user.setPassword(newPassword);
    await user.save();
    
    // Send email notification
    try {
      await sendPasswordChangeEmail(user.email, user.name);
    } catch (emailErr) {
      // Log error but don't fail the password change
      try { console.error('[customer] Password change email failed:', emailErr) } catch {}
    }
    
    res.json({ ok: true, message: 'Password changed successfully' });
  } catch (e) {
    res.status(400).json({ message: e.message || 'Password change failed' });
  }
}

// Admin: Get all customers with their flagged status and order count
export const getCustomersList = async (req, res) => {
  try {
    const customers = await User.find({ role: 'customer' })
      .select('name email phoneNumber isFlagged createdAt')
      .sort({ createdAt: -1 })
      .lean();
    
    // Get order counts for each customer
    const customerIds = customers.map(c => c._id);
    const orderCounts = await Order.aggregate([
      { $match: { customerId: { $in: customerIds } } },
      { $group: { _id: '$customerId', count: { $sum: 1 } } }
    ]);
    
    // Create a map of customerId -> order count
    const orderCountMap = {};
    orderCounts.forEach(item => {
      orderCountMap[item._id.toString()] = item.count;
    });
    
    // Add order count to each customer
    const customersWithOrderCount = customers.map(customer => ({
      ...customer,
      orderCount: orderCountMap[customer._id.toString()] || 0
    }));
    
    res.json(customersWithOrderCount);
  } catch (e) {
    res.status(500).json({ message: 'Failed to load customers' });
  }
};

// Admin: Toggle flagged status for a customer
export const toggleCustomerFlag = async (req, res) => {
  try {
    const { id } = req.params;
    const { isFlagged } = req.body;
    
    if (typeof isFlagged !== 'boolean') {
      return res.status(400).json({ message: 'isFlagged must be a boolean' });
    }
    
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: 'Customer not found' });
    if (user.role !== 'customer') {
      return res.status(400).json({ message: 'Can only flag customers' });
    }
    
    user.isFlagged = isFlagged;
    await user.save();
    
    res.json({ ok: true, user: { id: user._id, name: user.name, email: user.email, phoneNumber: user.phoneNumber, isFlagged: user.isFlagged } });
  } catch (e) {
    res.status(400).json({ message: e.message || 'Failed to update flag status' });
  }
};