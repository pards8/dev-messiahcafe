#!/bin/bash

# GitHub Webhook Deployment Script
# This script is executed when a push is made to the main/master branch

set -e  # Exit on error

echo "=========================================="
echo "Starting deployment at $(date)"
echo "=========================================="

# Get the project root directory (parent of server directory)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$PROJECT_ROOT"

echo "Project root: $PROJECT_ROOT"

# Pull latest changes from GitHub
echo ""
echo "📥 Pulling latest changes from GitHub..."
git fetch origin
git reset --hard origin/main || git reset --hard origin/master

# Get the latest commit info
LATEST_COMMIT=$(git rev-parse HEAD)
LATEST_MESSAGE=$(git log -1 --pretty=%B)
echo "Latest commit: $LATEST_COMMIT"
echo "Commit message: $LATEST_MESSAGE"

# Install/update server dependencies
echo ""
echo "📦 Installing server dependencies..."
cd "$PROJECT_ROOT/server"
npm install --production

# Install/update client dependencies
echo ""
echo "📦 Installing client dependencies..."
cd "$PROJECT_ROOT/client"
npm install --production

# Build client
echo ""
echo "🏗️  Building client..."
npm run build

# Restart server using PM2 (if installed)
if command -v pm2 &> /dev/null; then
    echo ""
    echo "🔄 Restarting server with PM2..."
    pm2 restart messiah-server || pm2 start npm --name "messiah-server" -- start --prefix server
    pm2 save
else
    echo ""
    echo "⚠️  PM2 not found. Please restart the server manually."
    echo "   You can install PM2 with: npm install -g pm2"
fi

echo ""
echo "=========================================="
echo "✅ Deployment completed successfully!"
echo "=========================================="
echo "Deployment finished at $(date)"

