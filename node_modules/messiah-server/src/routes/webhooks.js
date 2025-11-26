import { Router } from 'express';
import express from 'express';
import crypto from 'crypto';
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import { fileURLToPath } from 'url';

const router = Router();
const execAsync = promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Middleware to verify GitHub webhook signature
const verifyGitHubSignature = (req, res, next) => {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  const signature = req.headers['x-hub-signature-256'];
  
  if (!secret) {
    console.warn('⚠️  WARNING: GITHUB_WEBHOOK_SECRET not set - webhook signature verification disabled');
    // In production, this should fail
    if (process.env.NODE_ENV === 'production') {
      return res.status(500).json({ error: 'Webhook secret not configured' });
    }
    return next();
  }

  if (!signature) {
    return res.status(401).json({ error: 'Missing X-Hub-Signature-256 header' });
  }

  // GitHub sends signature as "sha256=<hash>"
  const providedSig = signature.replace('sha256=', '');
  
  // Use raw body for signature verification (must match exactly what GitHub sent)
  const payload = req.rawBody || '';
  
  if (!payload) {
    return res.status(400).json({ error: 'Missing request body' });
  }
  
  // Calculate expected signature
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  // Compare signatures
  if (providedSig !== expectedSignature) {
    console.error('GitHub webhook signature mismatch');
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }

  next();
};

// GitHub webhook endpoint
// Use raw body middleware to capture body for signature verification
router.post('/github', express.raw({ type: 'application/json' }), (req, res, next) => {
  // Store raw body for signature verification
  // req.body will be a Buffer when express.raw() is used BEFORE express.json()
  req.rawBody = Buffer.isBuffer(req.body) 
    ? req.body.toString('utf8') 
    : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  
  // Debug logging
  console.log('Webhook received - Body type:', typeof req.body, 'Is Buffer:', Buffer.isBuffer(req.body));
  console.log('Webhook received - Body length:', req.rawBody?.length || 0);
  console.log('Webhook received - First 100 chars:', req.rawBody?.substring(0, 100) || 'empty');
  
  // Parse JSON for use in handler
  try {
    if (!req.rawBody || req.rawBody.trim() === '') {
      console.error('Webhook error: Empty request body');
      return res.status(400).json({ error: 'Empty request body' });
    }
    req.body = JSON.parse(req.rawBody);
    next();
  } catch (e) {
    console.error('Webhook JSON parse error:', e.message);
    console.error('Received body:', req.rawBody?.substring(0, 200));
    return res.status(400).json({ error: 'Invalid JSON payload', details: e.message });
  }
}, verifyGitHubSignature, (req, res) => {
  // Wrap async handler to ensure proper error handling
  (async () => {
    try {
      const { ref, commits, repository } = req.body;
    
    // Only deploy on push to main/master branch
    const branch = ref ? ref.replace('refs/heads/', '') : '';
    const isMainBranch = branch === 'main' || branch === 'master';
    
    if (!isMainBranch) {
      console.log(`Webhook received for branch: ${branch}, skipping deployment`);
      return res.json({ 
        received: true, 
        message: `Branch ${branch} ignored, only main/master triggers deployment` 
      });
    }

    console.log('🚀 GitHub webhook triggered - starting deployment...');
    console.log(`Repository: ${repository?.full_name || 'unknown'}`);
    console.log(`Branch: ${branch}`);
    console.log(`Commits: ${commits?.length || 0}`);
    
    // Send immediate response to GitHub (don't wait for deployment)
    res.json({ 
      received: true, 
      message: 'Deployment started',
      branch,
      commits: commits?.length || 0
    });

    // Run deployment script asynchronously
    const projectRoot = path.resolve(__dirname, '../../..');
    const deployScript = path.resolve(__dirname, '../../scripts/deploy.sh');
    
    console.log(`Executing deployment script: ${deployScript}`);
    
    execAsync(`bash ${deployScript}`, {
      cwd: projectRoot,
      env: { ...process.env, PATH: process.env.PATH }
    })
      .then(({ stdout, stderr }) => {
        console.log('✅ Deployment completed successfully');
        if (stdout) console.log('STDOUT:', stdout);
        if (stderr) console.log('STDERR:', stderr);
      })
      .catch((error) => {
        console.error('❌ Deployment failed:', error.message);
        if (error.stdout) console.error('STDOUT:', error.stdout);
        if (error.stderr) console.error('STDERR:', error.stderr);
      });

    } catch (error) {
      console.error('GitHub webhook error:', error);
      // Still respond 200 to prevent GitHub from retrying
      if (!res.headersSent) {
        res.status(200).json({ 
          received: true, 
          error: 'Webhook received but processing failed',
          message: error.message 
        });
      }
    }
  })().catch(err => {
    console.error('Unhandled webhook error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });
});

// Health check for webhook endpoint
router.get('/github', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'GitHub webhook endpoint is active',
    configured: !!process.env.GITHUB_WEBHOOK_SECRET
  });
});

export default router;

