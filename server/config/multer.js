import multer from 'multer';
import path from 'path';
import fs from 'fs';
import cloudinary from './cloudinary.js';

// Create temp uploads directory if it doesn't exist (for temporary storage before Cloudinary upload)
const tempUploadsDir = path.resolve(process.cwd(), 'temp-uploads');
if (!fs.existsSync(tempUploadsDir)) {
  fs.mkdirSync(tempUploadsDir, { recursive: true });
}

// Use disk storage temporarily, then upload to Cloudinary in middleware
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, tempUploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    const base = path.basename(file.originalname, ext).replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    cb(null, `${Date.now()}-${base}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  // Allow only image files
  if (!file.mimetype.startsWith('image/')) {
    return cb(new Error('Only image uploads allowed'), false);
  }
  // Further validate allowed formats
  const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png'];
  if (!allowedMimes.includes(file.mimetype.toLowerCase())) {
    return cb(new Error('Only JPG, JPEG, and PNG images are allowed'), false);
  }
  cb(null, true);
};

const multerUpload = multer({ 
  storage, 
  fileFilter, 
  limits: { fileSize: 2 * 1024 * 1024 } // 2MB limit
});

// Helper function to determine Cloudinary folder based on route/context
const getCloudinaryFolder = (req) => {
  // Check if folder is specified in request body or query
  if (req.body?.cloudinaryFolder) {
    return req.body.cloudinaryFolder;
  }
  if (req.query?.folder) {
    return req.query.folder;
  }

  // Determine folder based on route path
  const path = req.path || req.route?.path || '';
  
  if (path.includes('/menu') || path.includes('/menu-items')) {
    return 'messiah-cafe/menu-items';
  }
  if (path.includes('/bilao-items') || path.includes('/boodle-fight')) {
    return 'messiah-cafe/bilao-items';
  }
  if (path.includes('/fixed-bilao') || path.includes('/bilao')) {
    return 'messiah-cafe/bilao';
  }
  if (path.includes('/bilao-sets')) {
    return 'messiah-cafe/bilao-sets';
  }
  if (path.includes('/deliveries') || path.includes('/proof')) {
    return 'messiah-cafe/delivery-proof';
  }
  if (path.includes('/settings') || path.includes('/qr')) {
    return 'messiah-cafe/settings';
  }
  if (path.includes('/upload') && req.body?.type) {
    // Generic upload with type specified
    return `messiah-cafe/${req.body.type}`;
  }
  
  // Default folder
  return 'messiah-cafe/general';
};

// Middleware to upload to Cloudinary after multer saves the file
export const upload = multerUpload;
export const uploadToCloudinary = async (req, res, next) => {
  if (!req.file) {
    return next();
  }

  // Check if Cloudinary is configured
  const hasCloudName = !!process.env.CLOUDINARY_CLOUD_NAME;
  const hasApiKey = !!process.env.CLOUDINARY_API_KEY;
  const hasApiSecret = !!process.env.CLOUDINARY_API_SECRET;

  if (!hasCloudName || !hasApiKey || !hasApiSecret) {
    console.error('[Cloudinary] ❌ Environment variables not set!');
    return res.status(500).json({ 
      message: 'Cloudinary not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your .env file.' 
    });
  }

  try {
    // Save temp file path before replacing
    const tempFilePath = req.file.path;
    const folder = getCloudinaryFolder(req);
    
    console.log('[Cloudinary] 📤 Uploading file to Cloudinary...');
    console.log('[Cloudinary] Folder:', folder);
    console.log('[Cloudinary] Temp file path:', tempFilePath);
    console.log('[Cloudinary] File exists?', fs.existsSync(tempFilePath));
    console.log('[Cloudinary] File size:', req.file.size, 'bytes');

    // Verify file exists before upload
    if (!fs.existsSync(tempFilePath)) {
      throw new Error(`Temp file does not exist: ${tempFilePath}`);
    }

    // Upload to Cloudinary with specific folder
    console.log('[Cloudinary] Calling cloudinary.uploader.upload...');
    const result = await cloudinary.uploader.upload(tempFilePath, {
      folder: folder,
      allowed_formats: ['jpg', 'jpeg', 'png'],
      resource_type: 'auto',
    });

    console.log('[Cloudinary] ✅ Upload successful!');
    console.log('[Cloudinary] URL:', result.secure_url);
    console.log('[Cloudinary] Public ID:', result.public_id);
    console.log('[Cloudinary] Folder:', result.folder || 'root');

    // Replace file path with Cloudinary URL
    req.file.path = result.secure_url;
    req.file.cloudinaryId = result.public_id;

    // Delete local temp file
    fs.unlink(tempFilePath, (err) => {
      if (err) {
        console.error('[Cloudinary] ⚠️ Error deleting temp file:', err);
      } else {
        console.log('[Cloudinary] 🗑️ Temp file deleted:', tempFilePath);
      }
    });

    next();
  } catch (error) {
    console.error('[Cloudinary] ❌ Upload error:', error);
    console.error('[Cloudinary] Error details:', {
      message: error.message,
      http_code: error.http_code,
      name: error.name
    });
    
    // Delete temp file on error
    const tempFilePath = req.file.path;
    try {
      fs.unlinkSync(tempFilePath);
      console.log('[Cloudinary] 🗑️ Temp file deleted after error');
    } catch (e) {
      console.error('[Cloudinary] ⚠️ Could not delete temp file:', e);
    }
    
    return res.status(500).json({ 
      message: 'Failed to upload image to Cloudinary: ' + (error.message || 'Unknown error'),
      error: error.http_code || error.name || 'Upload failed'
    });
  }
};

