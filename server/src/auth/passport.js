import passport from 'passport';
import { Strategy as FacebookStrategy } from 'passport-facebook';
import crypto from 'crypto';
import User from '../models/User.js';

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id).lean();
    done(null, user || null);
  } catch (e) {
    done(e);
  }
});

export const isFacebookAuthConfigured = Boolean(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET);

if (!isFacebookAuthConfigured) {
  // Avoid crashing server if not configured; routes can guard and redirect.
  console.warn('[auth] Facebook OAuth not configured: set FACEBOOK_APP_ID and FACEBOOK_APP_SECRET');
} else {
  passport.use(new FacebookStrategy({
    clientID: process.env.FACEBOOK_APP_ID,
    clientSecret: process.env.FACEBOOK_APP_SECRET,
    callbackURL: process.env.FACEBOOK_CALLBACK_URL || '/auth/facebook/callback',
    profileFields: ['id', 'displayName', 'emails', 'photos']
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const email = profile.emails && profile.emails[0] ? profile.emails[0].value.toLowerCase() : undefined;
      const photo = profile.photos && profile.photos[0] ? profile.photos[0].value : undefined;

      let user = await User.findOne({ $or: [ { facebookId: profile.id }, ...(email ? [{ email }] : []) ] });
      if (!user) {
        user = new User({
          name: profile.displayName || 'Facebook User',
          email: email || `${profile.id}@facebook.local`,
          role: 'customer',
          verified: true,
          facebookId: profile.id,
          photo
        });
        await user.setPassword(crypto.randomBytes(12).toString('hex'));
        await user.save();
      } else {
        let changed = false;
        if (!user.facebookId) { user.facebookId = profile.id; changed = true; }
        if (photo && user.photo !== photo) { user.photo = photo; changed = true; }
        if (!user.verified) { user.verified = true; changed = true; }
        if (changed) await user.save();
      }
      return done(null, user);
    } catch (e) {
      return done(e);
    }
  }));
}

export default passport;
