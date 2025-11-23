import { Router } from 'express';
import passport from 'passport';
import jwt from 'jsonwebtoken';
import { isFacebookAuthConfigured } from '../auth/passport.js';

const router = Router();

const clientBase = process.env.CLIENT_URL || '/';
const fbScopes = (process.env.FACEBOOK_SCOPES || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

router.get('/auth/facebook', (req, res, next) => {
  if (!isFacebookAuthConfigured) return res.redirect(`${clientBase}/login`);
  next();
}, (req, res, next) => {
  // If scopes are provided via env, request them; otherwise request minimal (no explicit scopes)
  const opts = fbScopes.length ? { scope: fbScopes } : undefined;
  return passport.authenticate('facebook', opts)(req, res, next);
});

router.get('/auth/facebook/callback', (req, res, next) => {
  if (!isFacebookAuthConfigured) return res.redirect(`${clientBase}/login`);
  next();
}, passport.authenticate('facebook', { failureRedirect: `${clientBase}/login` }), (req, res) => {
  try {
    const user = req.user;
    const token = jwt.sign(
      { id: user._id || user.id, role: user.role || 'customer' },
      process.env.JWT_SECRET || 'dev_jwt_secret_change_me',
      { expiresIn: '7d' }
    );
    // Send token back to SPA to store; SPA will exchange for user via /api/auth/me
    const url = new URL(`${clientBase}/login`);
    url.searchParams.set('fbToken', token);
    res.redirect(url.toString());
  } catch (e) {
    res.redirect(`${clientBase}/login`);
  }
});

export default router;
