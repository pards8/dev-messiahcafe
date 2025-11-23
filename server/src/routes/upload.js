import express from 'express'
import { auth } from '../middleware/auth.js'
import { upload, uploadToCloudinary } from '../../config/multer.js'

const router = express.Router()

// Generic image upload endpoint. Returns { success: true, url: 'Cloudinary URL' }
// Optional query param: ?folder=category-name (e.g., ?folder=menu-items)
// Or specify in body: { type: 'category-name' }
router.post('/', auth, upload.single('file'), uploadToCloudinary, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' })
    // Cloudinary returns the URL in req.file.path (set by uploadToCloudinary middleware)
    const url = req.file.path
    console.log('[Upload Route] ✅ Returning Cloudinary URL:', url)
    return res.json({ success: true, url })
  } catch (e) {
    try { console.error('[upload] failed', e) } catch {}
    return res.status(500).json({ message: 'Upload failed' })
  }
})

// Test endpoint to check Cloudinary configuration (no auth required for testing)
router.get('/test-config', async (req, res) => {
  const hasCloudName = !!process.env.CLOUDINARY_CLOUD_NAME;
  const hasApiKey = !!process.env.CLOUDINARY_API_KEY;
  const hasApiSecret = !!process.env.CLOUDINARY_API_SECRET;
  
  res.json({
    configured: hasCloudName && hasApiKey && hasApiSecret,
    hasCloudName,
    hasApiKey,
    hasApiSecret,
    cloudName: hasCloudName ? process.env.CLOUDINARY_CLOUD_NAME : 'NOT SET',
    message: hasCloudName && hasApiKey && hasApiSecret 
      ? 'Cloudinary is configured correctly' 
      : 'Cloudinary is NOT configured. Please set environment variables in your .env file.'
  });
})

// Test endpoint to directly upload a simple test image to Cloudinary (no auth required for testing)
router.post('/test-upload', upload.single('test'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'No file uploaded' });
  }

  const fs = await import('fs');
  const cloudinary = (await import('../../config/cloudinary.js')).default;
  const tempFilePath = req.file.path;
  
  console.log('[Test Upload] Temp file path:', tempFilePath);
  console.log('[Test Upload] File exists?', fs.existsSync(tempFilePath));
  
  try {
    console.log('[Test Upload] Attempting Cloudinary upload...');
    const result = await cloudinary.uploader.upload(tempFilePath, {
      folder: 'messiah-cafe',
      allowed_formats: ['jpg', 'jpeg', 'png'],
    });
    
    console.log('[Test Upload] ✅ Success!', result.secure_url);
    
    // Delete temp file
    fs.unlinkSync(tempFilePath);
    
    res.json({
      success: true,
      url: result.secure_url,
      public_id: result.public_id,
      folder: result.folder,
      message: 'Test upload successful! Check your Cloudinary dashboard in the messiah-cafe folder.'
    });
  } catch (error) {
    console.error('[Test Upload] ❌ Error:', error);
    console.error('[Test Upload] Error details:', {
      message: error.message,
      http_code: error.http_code,
      name: error.name
    });
    
    // Clean up temp file
    try {
      fs.unlinkSync(tempFilePath);
    } catch (e) {}
    
    res.status(500).json({
      success: false,
      error: error.message,
      details: error.http_code || error.name,
      message: 'Test upload failed. Check server console for details.'
    });
  }
})

export default router
