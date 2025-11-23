import { Router } from 'express';
import { reverseGeocode } from '../controllers/geoController.js';

const router = Router();

// Public reverse geocoding proxy to avoid CORS; rate-limit at the infra level if needed
router.get('/reverse', reverseGeocode);

export default router;
