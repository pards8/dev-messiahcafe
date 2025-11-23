import { v2 as cloudinary } from 'cloudinary';

// Configure Cloudinary
const config = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
};

cloudinary.config(config);

// Log configuration status (without exposing secrets)
if (config.cloud_name && config.api_key && config.api_secret) {
  console.log('[Cloudinary] ✅ Configured with cloud_name:', config.cloud_name);
} else {
  console.warn('[Cloudinary] ⚠️ Not fully configured. Missing:', {
    cloud_name: !config.cloud_name,
    api_key: !config.api_key,
    api_secret: !config.api_secret
  });
}

export default cloudinary;

