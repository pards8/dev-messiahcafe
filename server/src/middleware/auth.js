import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import Settings from '../models/Settings.js';
import DeliveryRider from '../models/DeliveryRider.js';

dotenv.config();

export const auth = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.substring(7) : null;
  if (!token) return res.status(401).json({ message: 'No token' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev_jwt_secret_change_me');
    req.user = decoded; // { id, role, adminRole }
    // Ensure adminRole defaults to 'admin' for backward compatibility with old tokens
    if (req.user.role === 'admin' && !req.user.adminRole) {
      req.user.adminRole = 'admin';
    }
    next();
  } catch (e) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

export const requireRole = (role) => (req, res, next) => {
  if (!req.user || req.user.role !== role) return res.status(403).json({ message: 'Forbidden' });
  next();
};

export const adminBasicAuth = async (req, res, next) => {
  // For admin/cashier/delivery login route: check credentials in Settings or DeliveryRider
  const { username, password, role = 'admin' } = req.body || {};
  if (!username || !password) return res.status(400).json({ message: 'Missing credentials' });
  const settings = await Settings.getSingleton();
  let ok = false;
  let adminRole = 'admin';
  let riderId = null;
  
  if (role === 'cashier') {
    ok = settings.cashierUsername === username && await settings.compareCashierPassword(password);
    adminRole = 'cashier';
  } else if (role === 'delivery') {
    // First check individual rider accounts
    const rider = await DeliveryRider.findOne({ username: username.trim().toLowerCase(), isActive: true });
    if (rider) {
      ok = await rider.comparePassword(password);
      if (ok) {
        adminRole = 'delivery';
        riderId = rider._id.toString();
      }
    } else {
      // Fallback to shared delivery account
      ok = settings.deliveryUsername === username && await settings.compareDeliveryPassword(password);
      if (ok) {
        adminRole = 'delivery';
      }
    }
  } else {
    ok = settings.adminUsername === username && await settings.compareAdminPassword(password);
    adminRole = 'admin';
  }
  
  if (!ok) return res.status(401).json({ message: 'Invalid credentials' });
  
  // For individual riders, use their MongoDB ID; for shared accounts, use admin:delivery format
  const id = riderId || `admin:${adminRole}`;
  req.admin = { id, role: 'admin', adminRole, riderId };
  next();
};

// Require that the authenticated admin belongs to one of the specified subroles.
// Usage: requireAdminSubrole('delivery') or requireAdminSubrole('cashier','admin')
export const requireAdminSubrole = (...subroles) => (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });
  // If no subroles specified, any admin is allowed
  if (!subroles || subroles.length === 0) return next();
  // Default to 'admin' if adminRole is not set (for backward compatibility)
  const ar = req.user.adminRole || 'admin';
  if (!subroles.includes(ar)) {
    return res.status(403).json({ message: 'Insufficient admin scope. This action requires main admin access.' });
  }
  next();
};
