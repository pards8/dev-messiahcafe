import { Router } from 'express';
import { adminBasicAuth, auth } from '../middleware/auth.js';
import { register, verify, verifyOTP, login, adminLogin, resendVerification, resendOTP, facebookLogin, adminBootstrap, checkEmail } from '../controllers/authController.js';
import User from '../models/User.js';

const router = Router();

router.post('/register', register);
router.get('/verify', verify);
router.post('/verify-otp', verifyOTP);
router.post('/check-email', checkEmail);
router.post('/login', login);
router.post('/admin/login', adminBasicAuth, adminLogin);
// Legacy Facebook login endpoint (no longer used by the client)
router.post('/facebook', facebookLogin);
router.post('/resend', resendVerification);
router.post('/resend-otp', resendOTP);
router.get('/me', auth, async (req, res) => {
	try {
		const id = req.user?.id || req.user?._id
		if (!id) return res.json({ user: null })
		const u = await User.findById(id).lean()
		if (!u) return res.json({ user: null })
		const user = {
			id: String(u._id),
			name: u.name,
			email: u.email,
			role: u.role,
			photo: u.photo || null,
			phoneNumber: u.phoneNumber || null,
			verified: !!u.verified
		}
		res.json({ user })
	} catch (e) {
		res.json({ user: null })
	}
});
// Dev only: bootstrap/reset admin credentials when locked out
router.post('/admin/bootstrap', adminBootstrap);

export default router;
