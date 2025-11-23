import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import dotenv from 'dotenv';
import User from '../models/User.js';
import Settings from '../models/Settings.js';
import { sendVerificationEmail, sendOTPEmail } from '../utils/mailer.js';

dotenv.config();

const signToken = (user) => jwt.sign(
  { id: user._id, role: user.role },
  process.env.JWT_SECRET || 'dev_jwt_secret_change_me',
  { expiresIn: '7d' }
);

export const register = async (req, res) => {
  try {
  const { name, email, phone, password } = req.body;
    const emailNorm = (email || '').trim().toLowerCase();
    if (!name || !emailNorm || !password) return res.status(400).json({ message: 'Missing fields' });
  const existing = await User.findOne({ email: emailNorm });
    if (existing) {
      // If the email exists but not yet verified, refresh credentials and resend verification
      if (!existing.verified) {
        existing.name = name;
        if (phone) existing.phoneNumber = phone;
        await existing.setPassword(password);
        existing.verificationToken = crypto.randomBytes(20).toString('hex');
        // Generate OTP
        const otpCode = String(Math.floor(100000 + Math.random() * 900000));
        existing.otpCode = otpCode;
        existing.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
        await existing.save();
        
        // Try to send OTP email with error handling
        let emailResult = { success: false, error: 'Unknown error' };
        try {
          emailResult = await sendOTPEmail(existing.email, otpCode);
        } catch (emailErr) {
          try { console.error('[auth] Email send error:', emailErr) } catch {}
          emailResult = { success: false, error: emailErr?.message || 'Email service error', otpCode };
        }
        
        // Also send verification link email (fallback) with OTP included
        try {
          await sendVerificationEmail(existing.email, existing.verificationToken, otpCode);
        } catch {}
        
        return res.json({ 
          message: emailResult.success 
            ? 'We refreshed your signup and sent a verification code to your email.' 
            : `We refreshed your signup. ${emailResult.error ? 'Email service unavailable. ' : ''}Your verification code is: ${otpCode}`,
          otpCode: emailResult.success ? undefined : otpCode, // Only send OTP in dev if email failed
          emailSent: emailResult.success
        });
      }
      return res.status(400).json({ message: 'Email already registered' });
    }
    // Validate phone (optional but must be 11 digits if provided)
    if (phone && !/^\d{11}$/.test(String(phone))) {
      return res.status(400).json({ message: 'Phone must be exactly 11 digits' })
    }
    const user = new User({ name, email: emailNorm, phoneNumber: phone ?? undefined });
    await user.setPassword(password);
    user.verificationToken = crypto.randomBytes(20).toString('hex');
    
    // Generate OTP (6 digits)
    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    user.otpCode = otpCode;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    
    // Save user first (even if email fails)
    await user.save();
    
    // Try to send OTP email with comprehensive error handling
    let emailResult = { success: false, error: 'Unknown error' };
    try {
      emailResult = await sendOTPEmail(user.email, otpCode);
    } catch (emailErr) {
      try { console.error('[auth] Email send error:', emailErr) } catch {}
      emailResult = { success: false, error: emailErr?.message || 'Email service error', otpCode };
    }
    
    // Also send verification link email (fallback) with OTP included
    try {
      await sendVerificationEmail(user.email, user.verificationToken, otpCode);
    } catch {}
    
    res.json({ 
      message: emailResult.success 
        ? 'Registered! Please check your email for the verification code.' 
        : `Registered! ${emailResult.error ? 'Email service unavailable. ' : ''}Your verification code is: ${otpCode}`,
      otpCode: emailResult.success ? undefined : otpCode, // Only send OTP in response if email failed
      emailSent: emailResult.success
    });
  } catch (err) {
    try { console.error('[auth] register failed:', err) } catch {}
    if (err?.code === 11000) {
      return res.status(409).json({ message: 'Duplicate key', details: err.keyValue });
    }
    // Mongoose validation
    if (err?.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation failed', details: err.errors });
    }
    res.status(500).json({ message: 'Registration failed' });
  }
};

export const verify = async (req, res) => {
  const { token } = req.query;
  const user = await User.findOne({ verificationToken: token });
  if (!user) return res.status(400).json({ message: 'Invalid token' });
  user.verified = true;
  user.verificationToken = undefined;
  user.otpCode = undefined;
  user.otpExpires = undefined;
  await user.save();
  res.json({ message: 'Verified. You can now login.' });
};

export const verifyOTP = async (req, res) => {
  try {
    const { email, otpCode } = req.body;
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm || !otpCode) {
      return res.status(400).json({ message: 'Email and OTP code required' });
    }
    
    const user = await User.findOne({ email: emailNorm });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    
    if (user.verified) {
      return res.json({ message: 'Account already verified' });
    }
    
    // Check if OTP matches and is not expired
    if (!user.otpCode || user.otpCode !== String(otpCode)) {
      return res.status(400).json({ message: 'Invalid OTP code' });
    }
    
    if (!user.otpExpires || new Date() > user.otpExpires) {
      return res.status(400).json({ message: 'OTP code has expired. Please request a new one.' });
    }
    
    // Verify the user
    user.verified = true;
    user.verificationToken = undefined;
    user.otpCode = undefined;
    user.otpExpires = undefined;
    await user.save();
    
    res.json({ message: 'Account verified successfully. You can now login.' });
  } catch (err) {
    try { console.error('[auth] verifyOTP failed:', err) } catch {}
    res.status(500).json({ message: 'Verification failed' });
  }
};

export const resendOTP = async (req, res) => {
  try {
    const { email } = req.body || {};
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm) return res.status(400).json({ message: 'Email required' });
    
    const user = await User.findOne({ email: emailNorm });
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.verified) return res.json({ message: 'Already verified' });
    
    // Generate new OTP
    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    user.otpCode = otpCode;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await user.save();
    
    // Try to send OTP email with error handling
    let emailResult = { success: false, error: 'Unknown error' };
    try {
      emailResult = await sendOTPEmail(user.email, otpCode);
    } catch (emailErr) {
      try { console.error('[auth] Resend OTP email error:', emailErr) } catch {}
      emailResult = { success: false, error: emailErr?.message || 'Email service error', otpCode };
    }
    
    res.json({ 
      message: emailResult.success 
        ? 'Verification code sent to your email.' 
        : `Email service unavailable. Your verification code is: ${otpCode}`,
      otpCode: emailResult.success ? undefined : otpCode,
      emailSent: emailResult.success
    });
  } catch (err) {
    try { console.error('[auth] resendOTP failed:', err) } catch {}
    res.status(500).json({ message: 'Failed to resend OTP' });
  }
};

// Check if email exists (for better UX in login form)
export const checkEmail = async (req, res) => {
  try {
    const { email } = req.body;
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm) return res.status(400).json({ exists: false });
    const user = await User.findOne({ email: emailNorm });
    res.json({ exists: !!user });
  } catch (err) {
    res.status(500).json({ exists: false });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;
  const emailNorm = (email || '').trim().toLowerCase();
  const user = await User.findOne({ email: emailNorm });
  if (!user) return res.status(401).json({ message: 'Invalid credentials' });
  if (!user.verified) return res.status(403).json({ message: 'Please verify your email' });
  const ok = await user.comparePassword(password);
  if (!ok) return res.status(401).json({ message: 'Invalid credentials' });
  const token = signToken(user);
  res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role, phoneNumber: user.phoneNumber || null, photo: user.photo || null } });
};

export const adminLogin = async (req, res) => {
  // adminBasicAuth middleware validates; issue JWT with role=admin and adminRole scope
  const adminRole = (req.admin && req.admin.adminRole) || String(req.body?.role || 'admin');
  const adminId = req.admin?.id || `admin:${adminRole}`;
  const token = jwt.sign(
    { id: adminId, role: 'admin', adminRole },
    process.env.JWT_SECRET || 'dev_jwt_secret_change_me',
    { expiresIn: '7d' }
  );
  const settings = await Settings.getSingleton();
  let username, name;
  if (adminRole === 'cashier') {
    username = settings.cashierUsername;
  } else if (adminRole === 'delivery') {
    // If it's an individual rider (has riderId), fetch their details
    if (req.admin?.riderId) {
      const DeliveryRider = (await import('../models/DeliveryRider.js')).default;
      const rider = await DeliveryRider.findById(req.admin.riderId).lean();
      if (rider) {
        username = rider.username;
        name = rider.name;
      } else {
        username = settings.deliveryUsername;
      }
    } else {
      username = settings.deliveryUsername;
    }
  } else {
    username = settings.adminUsername;
  }
  res.json({ token, admin: { username, name, role: adminRole, id: adminId } });
};

// DEV/Recovery: Reset admin username/password with a bootstrap token
export const adminBootstrap = async (req, res) => {
  try {
    const { token, username, password } = req.body || {};
    const expected = process.env.ADMIN_BOOTSTRAP_TOKEN || 'dev_bootstrap';
    if (!token || token !== expected) return res.status(403).json({ message: 'Forbidden' });
    if (!password) return res.status(400).json({ message: 'Missing password' });
    const settings = await Settings.getSingleton();
    if (username) settings.adminUsername = username;
    await settings.setAdminPassword(password);
    await settings.save();
    res.json({ message: 'Admin credentials reset', admin: { username: settings.adminUsername } });
  } catch (e) {
    res.status(500).json({ message: 'Bootstrap failed' });
  }
};

export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body || {};
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm) return res.status(400).json({ message: 'Email required' });
    const user = await User.findOne({ email: emailNorm });
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.verified) return res.json({ message: 'Already verified' });
    
    // Generate new verification token and OTP
    user.verificationToken = crypto.randomBytes(20).toString('hex');
    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    user.otpCode = otpCode;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await user.save();
    
    // Try to send OTP email
    let emailResult = { success: false, error: 'Unknown error' };
    try {
      emailResult = await sendOTPEmail(user.email, otpCode);
    } catch (emailErr) {
      try { console.error('[auth] Resend verification email error:', emailErr) } catch {}
      emailResult = { success: false, error: emailErr?.message || 'Email service error', otpCode };
    }
    
    // Also send verification link email (fallback) with OTP included
    try {
      await sendVerificationEmail(user.email, user.verificationToken, otpCode);
    } catch {}
    
    res.json({ 
      message: emailResult.success 
        ? 'Verification code sent to your email.' 
        : `Email service unavailable. Your verification code is: ${otpCode}`,
      otpCode: emailResult.success ? undefined : otpCode,
      emailSent: emailResult.success
    });
  } catch (err) {
    try { console.error('[auth] resendVerification failed:', err) } catch {}
    res.status(500).json({ message: 'Failed to resend verification' });
  }
};

export const facebookLogin = async (req, res) => {
  try {
    const { accessToken } = req.body || {};
    if (!accessToken) return res.status(400).json({ message: 'Missing accessToken' });
    // Optionally use appsecret_proof for extra security if secret present
    const appSecret = process.env.FACEBOOK_APP_SECRET;
    let proof = '';
    if (appSecret) {
      const h = crypto.createHmac('sha256', appSecret);
      h.update(accessToken);
      proof = `&appsecret_proof=${h.digest('hex')}`;
    }
    // Verify token and fetch profile
    const profileRes = await fetch(`https://graph.facebook.com/v18.0/me?fields=id,name,email${proof}`, { headers: { Authorization: `Bearer ${accessToken}` } });
    const profile = await profileRes.json();
    if (!profile || profile.error || !profile.id) {
      return res.status(401).json({ message: 'Invalid Facebook token', details: profile?.error });
    }
    // Find by facebookId or email
    let user = await User.findOne({ $or: [ { facebookId: profile.id }, { email: (profile.email||'').toLowerCase() } ] });
    if (!user) {
      user = new User({
        name: profile.name || 'Facebook User',
        email: (profile.email || `${profile.id}@facebook.local`).toLowerCase(),
        verified: true,
        role: 'customer'
      });
      // set a random password to satisfy schema; not used for fb auth
      await user.setPassword(crypto.randomBytes(12).toString('hex'));
    }
    user.facebookId = profile.id;
    user.verified = true;
    await user.save();
  const token = signToken(user);
  res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role, phoneNumber: user.phoneNumber || null, photo: user.photo || null } });
  } catch (e) {
    res.status(500).json({ message: 'Facebook login failed' });
  }
};
