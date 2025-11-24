import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { errorHandler, notFound } from './middleware/error.js';
import authRoutes from './routes/auth.js';
import menuRoutes from './routes/menu.js';
import orderRoutes from './routes/orders.js';
import feedbackRoutes from './routes/feedback.js';
import settingsRoutes from './routes/settings.js';
import analyticsRoutes from './routes/analytics.js';
import customersRoutes from './routes/customers.js';
import addonsRoutes from './routes/addons.js';
import bilaoItemsRoutes from './routes/bilaoItems.js';
import bilaoSetsRoutes from './routes/bilaoSets.js';
import bilaoConfigRoutes from './routes/bilaoConfig.js';
import fixedBilaoRoutes from './routes/fixedBilao.js';
import geoRoutes from './routes/geo.js';
import deliveriesRoutes from './routes/deliveries.js';
import deliveryRidersRoutes from './routes/deliveryRiders.js';
import uploadRoutes from './routes/upload.js';
import webhookRoutes from './routes/webhooks.js';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import passport from 'passport';
import './auth/passport.js';
import oauthRoutes from './routes/passportAuth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();

const envOrigins = [
	process.env.CLIENT_URL,
	...(process.env.CLIENT_URLS ? process.env.CLIENT_URLS.split(',') : [])
].filter(Boolean).map(s => s.trim());
const defaultDevOrigins = [
	'http://localhost:5173',
	'http://127.0.0.1:5173',
	'http://localhost:5174',
	'http://127.0.0.1:5174'
];
const allowedOrigins = Array.from(new Set([...defaultDevOrigins, ...envOrigins]));

const isDev = process.env.NODE_ENV !== 'production';

if (isDev) {
  // In development, reflect any origin to avoid CORS blocks from localhost, LAN IPs, and ngrok
  app.use(cors({ origin: true, credentials: true }));
} else {
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true
  }));
}

// Webhook routes MUST be before express.json() to get raw body for signature verification
app.use('/api/webhooks', webhookRoutes);

// Now apply JSON parsing for all other routes
app.use(express.json());
app.use(morgan('dev'));
// Static uploads folder removed - now using Cloudinary for all image uploads
// app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

// Sessions (stored in MongoDB) for Passport
app.use(session({
	secret: process.env.SESSION_SECRET || 'change_me',
	resave: false,
	saveUninitialized: false,
	store: MongoStore.create({ mongoUrl: process.env.MONGO_URI }),
	cookie: {
		sameSite: 'lax',
		secure: false
	}
}));

app.use(passport.initialize());
app.use(passport.session());

app.get('/api/health', (req, res) => res.json({
	ok: true,
	env: process.env.NODE_ENV || 'development',
	geminiConfigured: !!process.env.GEMINI_API_KEY
}));

// OAuth routes (no /api prefix)
app.use(oauthRoutes);

app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/feedbacks', feedbackRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/customers', customersRoutes);
app.use('/api/addons', addonsRoutes);
app.use('/api/bilao-items', bilaoItemsRoutes);
app.use('/api/bilao-sets', bilaoSetsRoutes);
app.use('/api/bilao-config', bilaoConfigRoutes);
app.use('/api/fixed-bilao', fixedBilaoRoutes);
app.use('/api/geo', geoRoutes);
app.use('/api/deliveries', deliveriesRoutes);
app.use('/api/delivery-riders', deliveryRidersRoutes);
app.use('/api/upload', uploadRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
