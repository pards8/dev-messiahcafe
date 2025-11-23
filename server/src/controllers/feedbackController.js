import Feedback from '../models/Feedback.js';
import Order from '../models/Order.js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { emitFeedbackUpdated } from '../socket.js';

// Lazy Gemini client (only if key present)
let geminiClient = null;
let geminiModel = null;
function getGeminiModel(){
  if (geminiModel) return geminiModel;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenerativeAI(key);
  }
  // Use gemini-2.0-flash for free tier API
  geminiModel = geminiClient.getGenerativeModel({ model: 'gemini-2.0-flash' });
  return geminiModel;
}

// Simple in-memory cache to avoid hitting OpenAI repeatedly while viewing the page
// Cache key is based on limit + newest feedback id. TTL default: 2 minutes
let aiSummaryCache = { key: null, at: 0, data: null };
let aiSummaryInFlight = null; // Promise to coalesce concurrent calls
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes

export const createFeedback = async (req, res) => {
  try {
    console.log('[Feedback] Create request received:', {
      body: req.body,
      userId: req.user?.id,
      userRole: req.user?.role
    });
    
    const { orderId, itemId, stars, isAnonymous, comment, q1, q2, q3, q4, q5 } = req.body;
    
    if (!orderId) {
      console.log('[Feedback] ❌ Missing orderId');
      return res.status(400).json({ message: 'Order ID is required' });
    }
    
    if (!req.user || !req.user.id) {
      console.log('[Feedback] ❌ No user in request');
      return res.status(401).json({ message: 'Authentication required' });
    }
    
    const order = await Order.findById(orderId);
    if (!order) {
      console.log('[Feedback] ❌ Order not found:', orderId);
      return res.status(404).json({ message: 'Order not found' });
    }
    
    console.log('[Feedback] Order found:', {
      orderId: order._id,
      customerId: order.customerId,
      status: order.status,
      requestUserId: req.user.id
    });
    
    if (String(order.customerId) !== String(req.user.id)) {
      console.log('[Feedback] ❌ Customer ID mismatch:', {
        orderCustomerId: String(order.customerId),
        requestUserId: String(req.user.id)
      });
      return res.status(403).json({ message: 'You can only submit feedback for your own orders' });
    }
    
    // Allow feedback for Delivered orders (delivery orders) or Completed orders
    // Also allow for "Out for Delivery" in case the status hasn't updated yet
    const allowedStatuses = ['Delivered', 'Completed', 'Out for Delivery'];
    if (!allowedStatuses.includes(order.status)) {
      console.log('[Feedback] ❌ Invalid order status:', order.status);
      return res.status(400).json({ 
        message: `Feedback allowed only after delivery. Current status: ${order.status}` 
      });
    }
    
    // If per-question ratings are provided, compute stars as the rounded average
    const questions = [q1,q2,q3,q4,q5].map(v => typeof v === 'number' ? v : (v ? Number(v) : undefined));
    const haveAll = questions.every(v => typeof v === 'number' && v >= 1 && v <= 5);
    const computedStars = haveAll ? Math.max(1, Math.min(5, Math.round((questions[0]+questions[1]+questions[2]+questions[3]+questions[4]) / 5))) : undefined;
    
    console.log('[Feedback] Creating feedback with data:', {
      orderId,
      customerId: req.user.id,
      stars: computedStars ?? stars,
      q1, q2, q3, q4, q5,
      isAnonymous: !!isAnonymous,
      commentLength: comment ? comment.length : 0
    });
    
    const fb = await Feedback.create({
      orderId,
      customerId: req.user.id,
      itemId: itemId || null,
      stars: computedStars ?? stars,
      isAnonymous: !!isAnonymous,
      comment: (comment || '').toString().slice(0, 1000),
      q1: haveAll ? questions[0] : undefined,
      q2: haveAll ? questions[1] : undefined,
      q3: haveAll ? questions[2] : undefined,
      q4: haveAll ? questions[3] : undefined,
      q5: haveAll ? questions[4] : undefined,
    });
    
    console.log('[Feedback] ✅ Feedback created successfully:', {
      id: String(fb._id),
      orderId: String(fb.orderId),
      customerId: String(fb.customerId),
      stars: fb.stars,
      hasComment: !!fb.comment,
      q1: fb.q1, q2: fb.q2, q3: fb.q3, q4: fb.q4, q5: fb.q5
    });
    
    // Emit socket event to notify admins of new feedback
    try {
      emitFeedbackUpdated(fb);
      console.log('[Feedback] ✅ Socket event emitted');
    } catch (e) {
      console.error('[Feedback] ⚠️ Error emitting socket event:', e);
    }
    
    return res.status(201).json(fb);
  } catch (e) {
    console.error('[Feedback] ❌ Error creating feedback:', e);
    // Duplicate key error from unique index
    if (e && (e.code === 11000 || e.code === '11000')) {
      return res.status(409).json({ message: 'You have already submitted feedback for this order.' });
    }
    return res.status(400).json({ message: e.message || 'Failed to submit feedback' });
  }
};

export const listFeedbacks = async (req, res) => {
  const fbs = await Feedback.find().sort({ createdAt: -1 }).populate('customerId', 'name');
  res.json(fbs);
};

// Get current customer's feedbacks (ids only) to help client disable already-rated orders
export const listMyFeedbacks = async (req, res) => {
  if (!req.user || req.user.role !== 'customer') {
    return res.status(403).json({ message: 'Only customers can view their feedback' });
  }
  const docs = await Feedback.find({ customerId: req.user.id }).select('orderId createdAt').lean();
  res.json(docs);
};

// AI summary endpoint (admin-only)
export const summarizeFeedbacks = async (req, res) => {
  try {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(400).json({ message: 'Gemini API key not configured' });
    // Limit to latest N to control token use
    const limit = Math.min(200, Number(req.query.limit) || 100);
    const feedbacks = await Feedback.find().sort({ createdAt: -1 }).limit(limit).lean();
    if (!feedbacks.length) return res.json({ summary: 'No feedback data available to summarize.', model: null });
    const newest = feedbacks[0]?._id || 'none';
    const cacheKey = `${limit}:${newest}`;
    const now = Date.now();
    if (aiSummaryCache.key === cacheKey && aiSummaryCache.data && (now - aiSummaryCache.at) < CACHE_TTL_MS) {
      return res.json({ ...aiSummaryCache.data, cached: true, cacheAgeMs: now - aiSummaryCache.at });
    }
    const sample = feedbacks.map(f => {
      const parts = [];
      parts.push(`Rating:${f.stars}`);
      if (f.comment) parts.push(`Comment:${String(f.comment).replace(/\s+/g,' ').slice(0,180)}`);
      const subs = ['q1','q2','q3','q4','q5'].filter(k=> typeof f[k]==='number').map(k=> `${k.toUpperCase()}:${f[k]}`);
      if (subs.length) parts.push(`Sub:${subs.join(',')}`);
      return parts.join(' | ');
    }).join('\n');
    // Coalesce concurrent requests while a single Gemini call is running
    if (aiSummaryInFlight) {
      try {
        const cached = await aiSummaryInFlight;
        return res.json({ ...cached, cached: true, cacheAgeMs: Date.now() - aiSummaryCache.at });
      } catch (err) {
        // fallthrough to new attempt
      }
    }

    const model = getGeminiModel();
    if (!model) {
      return res.status(400).json({ message: 'Gemini client failed to initialize (missing key).' });
    }
    const prompt = `You are an analyst. Summarize the following customer feedback lines using this exact format structure:

Sentiment Overview

• Positive: [percentage]%
• Neutral: [percentage]%
• Negative: [percentage]%

What Customers Mention Most

• [theme 1]
• [theme 2]
• [theme 3]
• [continue as needed]

Good Comments

• "[quote 1]"
• "[quote 2]"
• [continue as needed]

What Needs Attention

[Action item 1]

[Action item 2]

[Continue as needed]

Unusual Item

• [any unusual or outlier comment that needs attention]

Use bullet points (•) for lists. Avoid using *, -, or markdown formatting. Keep it concise and actionable.

Feedback Data:\n${sample}`;
    
    aiSummaryInFlight = model.generateContent(prompt, {
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 600,
      },
    }).then(result => {
      const response = result.response;
      const text = response.text() || 'No summary generated.';
      const payload = { summary: text, model: 'gemini-2.0-flash', used: feedbacks.length };
      aiSummaryCache = { key: cacheKey, at: Date.now(), data: payload };
      return payload;
    }).catch(err => {
      console.error('[Gemini] Error generating content:', err);
      throw err;
    }).finally(()=> { aiSummaryInFlight = null; });

    const result = await aiSummaryInFlight;
    return res.json(result);
  } catch (e) {
    // Surface useful diagnostics while keeping message concise
    const status = e?.status || e?.response?.status || 500;
    const code = e?.code || e?.response?.data?.error?.code;
    const type = e?.response?.data?.error?.type;
    const details = e?.response?.data?.error?.message || e?.message;
    res.status(status >= 400 && status < 600 ? status : 500).json({
      message: `Failed to generate summary${code ? ` (${code})` : ''}`,
      error: details,
      hint: !process.env.GEMINI_API_KEY ? 'GEMINI_API_KEY missing on server' : undefined
    });
  }
};

// AI health-check: verifies configuration and basic connectivity with a simple completion
export const aiHealth = async (req, res) => {
  try {
    const configured = !!process.env.GEMINI_API_KEY;
    if (!configured) return res.status(200).json({ ok: false, configured });
    const model = getGeminiModel();
    if (!model) return res.status(200).json({ ok: false, configured: false });
    const result = await model.generateContent('ping', {
      generationConfig: {
        maxOutputTokens: 1,
        temperature: 0
      }
    });
    return res.status(200).json({ ok: true, configured, model: 'gemini-2.0-flash' });
  } catch (e) {
    const status = e?.status || e?.response?.status || 500;
    const code = e?.code || e?.response?.data?.error?.code;
    const details = e?.response?.data?.error?.message || e?.message;
    return res.status(200).json({ ok: false, configured: !!process.env.GEMINI_API_KEY, status, code, error: details });
  }
}
