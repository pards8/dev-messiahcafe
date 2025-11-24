# How to Update Your VPS

## 🚀 Method 1: Automatic Update (Recommended)

Once the GitHub webhook is configured, updates happen automatically when you push to the `main` or `master` branch.

### Steps:

1. **Make your changes locally**
   ```bash
   # Make code changes
   # Test locally
   ```

2. **Commit and push to GitHub**
   ```bash
   git add .
   git commit -m "Your update message"
   git push origin main
   # or: git push origin master
   ```

3. **That's it!** The webhook will automatically:
   - Pull the latest code
   - Install dependencies
   - Build the client
   - Restart the server

4. **Check the deployment status:**
   ```bash
   # SSH into your VPS
   ssh user@your-vps-ip
   
   # Check PM2 logs
   pm2 logs messiah-server
   
   # Or check PM2 status
   pm2 status
   ```

### Verify Webhook is Working:

- Check GitHub: Repository → Settings → Webhooks → Your webhook → Recent Deliveries
- Look for green checkmarks (200 status)
- Check server logs for deployment messages

---

## 🔧 Method 2: Manual Update

If the webhook isn't set up or you need to update manually:

### Option A: Using the Deployment Script

```bash
# SSH into your VPS
ssh user@your-vps-ip

# Navigate to your project
cd /path/to/Messiah-Web

# Run the deployment script
bash server/scripts/deploy.sh
```

### Option B: Manual Step-by-Step

```bash
# SSH into your VPS
ssh user@your-vps-ip

# Navigate to your project
cd /path/to/Messiah-Web

# Pull latest code
git pull origin main
# or: git pull origin master

# Update server dependencies
cd server
npm install --production

# Update client dependencies and build
cd ../client
npm install --production
npm run build

# Restart the server
pm2 restart messiah-server

# Check status
pm2 status
pm2 logs messiah-server --lines 50
```

---

## 📋 Quick Update Checklist

- [ ] Code changes committed and pushed to GitHub
- [ ] Webhook configured (for automatic) OR SSH access ready (for manual)
- [ ] Server restarted successfully
- [ ] Application running correctly
- [ ] Check logs for any errors

---

## 🔍 Troubleshooting

### Webhook not triggering?

1. **Check webhook URL is accessible:**
   ```bash
   curl https://your-domain.com/api/webhooks/github
   ```
   Should return: `{"status":"ok",...}`

2. **Check GitHub webhook delivery logs:**
   - Go to: Repository → Settings → Webhooks → Your webhook
   - Click on "Recent Deliveries"
   - Check for errors (red X marks)

3. **Verify secret matches:**
   - GitHub webhook secret must match `GITHUB_WEBHOOK_SECRET` in your `.env` file

### Manual update failing?

1. **Check Git status:**
   ```bash
   git status
   git fetch origin
   ```

2. **Check PM2:**
   ```bash
   pm2 list
   pm2 logs messiah-server
   ```

3. **Check permissions:**
   ```bash
   ls -la server/scripts/deploy.sh
   chmod +x server/scripts/deploy.sh  # If not executable
   ```

4. **Check Node.js and npm:**
   ```bash
   node --version
   npm --version
   ```

### Server not restarting?

```bash
# Check if PM2 process exists
pm2 list

# If not running, start it
cd /path/to/Messiah-Web/server
pm2 start ecosystem.config.js

# Or restart manually
pm2 restart messiah-server

# Check logs
pm2 logs messiah-server --lines 100
```

---

## 🎯 First-Time Setup on VPS

If this is your first time setting up the webhook on VPS:

1. **SSH into your VPS:**
   ```bash
   ssh user@your-vps-ip
   ```

2. **Navigate to project:**
   ```bash
   cd /path/to/Messiah-Web
   ```

3. **Make deployment script executable:**
   ```bash
   chmod +x server/scripts/deploy.sh
   ```

4. **Add webhook secret to `.env`:**
   ```bash
   cd server
   nano .env
   # Add: GITHUB_WEBHOOK_SECRET=your-secret-here
   ```

5. **Generate a secure secret:**
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

6. **Configure GitHub webhook:**
   - Go to: Repository → Settings → Webhooks → Add webhook
   - URL: `https://your-domain.com/api/webhooks/github`
   - Secret: (same as in `.env`)
   - Events: "Just the push event"

7. **Test it:**
   ```bash
   # Make a test commit and push
   git commit --allow-empty -m "Test webhook"
   git push origin main
   ```

---

## 📊 Monitoring Updates

### Check Deployment Status:

```bash
# PM2 status
pm2 status

# Recent logs
pm2 logs messiah-server --lines 50

# Real-time logs
pm2 logs messiah-server

# Check deployment script logs (if you added logging)
tail -f /path/to/logs/deploy.log
```

### Verify Application is Running:

```bash
# Check if server is responding
curl http://localhost:5000/api/health

# Or from your domain
curl https://your-domain.com/api/health
```

---

## 💡 Tips

1. **Always test locally first** before pushing to production
2. **Check logs after deployment** to catch any errors early
3. **Use meaningful commit messages** to track what changed
4. **Keep your `.env` file secure** - never commit it
5. **Backup before major updates** if possible

---

## 🆘 Need Help?

- Check `server/WEBHOOK_SETUP.md` for detailed setup instructions
- Review server logs: `pm2 logs messiah-server`
- Check GitHub webhook delivery logs for errors
- Verify all environment variables are set correctly

