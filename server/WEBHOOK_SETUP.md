# GitHub Webhook Setup Guide

This guide will help you set up automatic deployment on your VPS using GitHub webhooks.

## Prerequisites

- VPS with SSH access
- Node.js and npm installed
- Git installed
- PM2 installed (for process management)
- Nginx or similar reverse proxy
- Your repository cloned on the VPS

## Step 1: Install PM2 (if not already installed)

```bash
npm install -g pm2
```

## Step 2: Set Up PM2 Process

Create or update `ecosystem.config.js` in the server directory:

```javascript
module.exports = {
  apps: [{
    name: 'messiah-server',
    script: './src/server.js',
    instances: 1,
    exec_mode: 'fork',
    env: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G'
  }]
};
```

Start your server with PM2:

```bash
cd /path/to/Messiah-Web/server
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # Follow instructions to enable PM2 on system boot
```

## Step 3: Make Deployment Script Executable

On your VPS, make the deployment script executable:

```bash
chmod +x /path/to/Messiah-Web/server/scripts/deploy.sh
```

## Step 4: Configure Environment Variables

Add to your `server/.env` file:

```env
GITHUB_WEBHOOK_SECRET=your-secret-here-make-it-random-and-long
```

Generate a secure secret:

```bash
# On Linux/Mac
openssl rand -hex 32

# Or use Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Step 5: Configure Nginx (if using Nginx)

Add this to your Nginx configuration (`/etc/nginx/sites-available/messiah-web`):
hdwahjdawhj
```nginx
server {xsadwadwa
    listen 443 ssl http2;
    server_name your-domain.com;

    # SSL certificates
    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    # Webhook endpoint
    location /api/webhooks {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 60s;
    }

    # Other API routes
    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # Socket.IO
    location /socket.io {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # Frontend
    location / {
        root /path/to/Messiah-Web/client/dist;
        try_files $uri $uri/ /index.html;
    }
}
```

Reload Nginx:

```bash
sudo nginx -t  # Test configuration
sudo systemctl reload nginx
```

## Step 6: Configure GitHub Webhook

1. Go to your GitHub repository
2. Navigate to **Settings** → **Webhooks** → **Add webhook**
3. Fill in the details:
   - **Payload URL**: `https://your-domain.com/api/webhooks/github`
   - **Content type**: `application/json`
   - **Secret**: The same secret you set in `GITHUB_WEBHOOK_SECRET`
   - **Which events**: Select "Just the push event" (or "Let me select individual events" and choose "Push")
   - **Active**: ✓ (checked)

4. Click **Add webhook**

## Step 7: Test the Webhook

1. Make a test commit and push to your `main` or `master` branch:

```bash
git add .
git commit -m "Test webhook deployment"
git push origin main
```

2. Check your server logs:

```bash
# PM2 logs
pm2 logs messiah-server

# Or check the deployment script output
tail -f /path/to/Messiah-Web/server/logs/out.log
```

3. Verify the webhook was received:
   - Check GitHub webhook delivery logs (in repository Settings → Webhooks → your webhook → Recent Deliveries)
   - Check your server console/logs

## Step 8: Verify Deployment

After pushing, verify:
- Server restarted successfully
- Latest code is deployed
- Application is running correctly

## Troubleshooting

### Webhook not triggering

1. Check webhook URL is accessible:
   ```bash
   curl https://your-domain.com/api/webhooks/github
   ```
   Should return: `{"status":"ok","message":"GitHub webhook endpoint is active",...}`

2. Check GitHub webhook delivery logs for errors

3. Verify secret matches in both GitHub and `.env` file

### Signature verification failing

- Ensure `GITHUB_WEBHOOK_SECRET` in `.env` matches the secret in GitHub webhook settings
- Check server logs for signature mismatch errors

### Deployment script not executing

1. Check script permissions:
   ```bash
   ls -la server/scripts/deploy.sh
   # Should show: -rwxr-xr-x
   ```

2. Test script manually:
   ```bash
   bash server/scripts/deploy.sh
   ```

3. Check PM2 is installed and server is running:
   ```bash
   pm2 list
   ```

### Git pull failing

- Ensure the VPS has proper Git credentials configured
- Check repository permissions
- Verify you're in the correct directory

## Security Notes

- **Always use HTTPS** for webhook endpoints
- **Never commit** `GITHUB_WEBHOOK_SECRET` to your repository
- **Use a strong, random secret** (at least 32 characters)
- **Verify signatures** in production (already implemented)
- **Monitor webhook deliveries** in GitHub for suspicious activity

## Manual Deployment

If you need to deploy manually without a webhook:

```bash
cd /path/to/Messiah-Web
bash server/scripts/deploy.sh
```

Or manually:

```bash
cd /path/to/Messiah-Web
git pull origin main
cd server && npm install --production
cd ../client && npm install --production && npm run build
pm2 restart messiah-server
```

