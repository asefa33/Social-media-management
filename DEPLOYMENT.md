# Deployment Guide

This guide covers deployment options for the Telegram AI Publisher application.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Environment Configuration](#environment-configuration)
- [Deployment Options](#deployment-options)
  - [Docker Compose](#docker-compose)
  - [Manual Deployment](#manual-deployment)
  - [Cloud Platforms](#cloud-platforms)
- [Post-Deployment](#post-deployment)
- [Monitoring](#monitoring)
- [Troubleshooting](#troubleshooting)

## Prerequisites

- Node.js 18+ (for manual deployment)
- Docker & Docker Compose (for containerized deployment)
- MongoDB 6+ (local or cloud instance)
- Domain name with SSL certificate (for production)

## Environment Configuration

### 1. Backend Environment Variables

Copy the production example file:

```bash
cd backend
cp .env.production.example .env
```

**Critical variables to set:**

```env
# Use strong random strings (64+ characters recommended)
JWT_SECRET=<generate-strong-random-string>
SECURITY_HMAC_SECRET=<generate-different-strong-random-string>

# MongoDB with authentication and SSL
MONGO_URI=mongodb+srv://username:password@cluster.mongodb.net/database?ssl=true

# Your production domain
CLIENT_URL=https://yourdomain.com

# API Keys
GEMINI_API_KEY=<your-gemini-key>
TELEGRAM_BOT_TOKEN=<your-bot-token>

# Email (Brevo/Sendinblue)
BREVO_SMTP_HOST=smtp-relay.brevo.com
BREVO_SMTP_PORT=587
BREVO_SMTP_USER=<your-smtp-user>
BREVO_SMTP_KEY=<your-smtp-key>
BREVO_SENDER_EMAIL=noreply@yourdomain.com

# CRITICAL: Must be false in production
DEV_EXPOSE_OTP=false
```

**Generate secure secrets:**

```bash
# Generate JWT_SECRET
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Generate SECURITY_HMAC_SECRET
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 2. Frontend Environment Variables

```bash
cd frontend
cp .env.local.example .env.local
```

```env
NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api
```

### 3. Docker Compose Environment

Create a `.env` file in the root directory:

```env
# MongoDB root password
MONGO_ROOT_PASSWORD=<strong-password>

# Backend variables (copied from backend/.env)
JWT_SECRET=<your-jwt-secret>
GEMINI_API_KEY=<your-key>
# ... etc
```

## Deployment Options

### Option 1: Docker Compose (Recommended)

**Advantages:**
- Complete isolated environment
- Easy to scale
- Consistent across environments
- Includes MongoDB

**Steps:**

1. **Build images:**
   ```bash
   docker-compose build
   ```

2. **Start services:**
   ```bash
   docker-compose up -d
   ```

3. **View logs:**
   ```bash
   docker-compose logs -f
   ```

4. **Create admin user:**
   ```bash
   docker-compose exec backend node scripts/createAdmin.js
   ```

5. **Stop services:**
   ```bash
   docker-compose down
   ```

**Production Docker Compose:**

For production, create `docker-compose.prod.yml`:

```yaml
version: '3.8'

services:
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    restart: always
    environment:
      NODE_ENV: production
    deploy:
      replicas: 2
      resources:
        limits:
          cpus: '1'
          memory: 1G

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    restart: always
    deploy:
      replicas: 2

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./ssl:/etc/nginx/ssl:ro
    depends_on:
      - backend
      - frontend
```

### Option 2: Manual Deployment

**Backend:**

```bash
cd backend

# Install dependencies (production only)
npm ci --only=production

# Start with PM2 for process management
npm install -g pm2
pm2 start server.js --name telegram-ai-backend -i 2

# Save PM2 configuration
pm2 save
pm2 startup
```

**Frontend:**

```bash
cd frontend

# Install and build
npm ci
npm run build

# Start production server
npm start

# Or with PM2
pm2 start npm --name telegram-ai-frontend -- start
```

### Option 3: Cloud Platform Deployment

#### AWS (Elastic Beanstalk / ECS)

1. **Install AWS CLI and EB CLI**
2. **Create Dockerrun.aws.json**
3. **Deploy:**
   ```bash
   eb init
   eb create production-env
   eb deploy
   ```

#### Google Cloud Platform (Cloud Run)

```bash
# Backend
gcloud run deploy telegram-ai-backend \
  --source ./backend \
  --region us-central1 \
  --allow-unauthenticated

# Frontend
gcloud run deploy telegram-ai-frontend \
  --source ./frontend \
  --region us-central1 \
  --allow-unauthenticated
```

#### Heroku

```bash
# Backend
cd backend
heroku create telegram-ai-backend
heroku addons:create mongolab
git push heroku main

# Frontend
cd frontend
heroku create telegram-ai-frontend
git push heroku main
```

#### DigitalOcean App Platform

1. Connect your GitHub repository
2. Configure build settings:
   - **Backend:** Dockerfile, port 5000
   - **Frontend:** Dockerfile, port 3000
3. Add environment variables in dashboard
4. Deploy

#### Railway

1. Connect GitHub repository
2. Add MongoDB database
3. Configure environment variables
4. Deploy automatically on push

## Post-Deployment

### 1. Database Setup

**Create indexes for performance:**

```javascript
// Connect to MongoDB and run:
db.users.createIndex({ email: 1 }, { unique: true });
db.companies.createIndex({ slug: 1 }, { unique: true });
db.companymembers.createIndex({ companyId: 1, userId: 1 }, { unique: true });
db.posts.createIndex({ companyId: 1, status: 1 });
db.posts.createIndex({ scheduledFor: 1 });
db.securityevents.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
db.auditlogs.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
```

### 2. Create Admin User

```bash
# If using Docker
docker-compose exec backend node scripts/createAdmin.js

# If manual deployment
cd backend
node scripts/createAdmin.js
```

### 3. Verify Deployment

```bash
# Health check
curl https://api.yourdomain.com/api/health

# Should return:
# {"success":true,"message":"Server is healthy"}
```

### 4. SSL/HTTPS Setup

**Using Let's Encrypt with Nginx:**

```bash
# Install certbot
sudo apt-get install certbot python3-certbot-nginx

# Obtain certificate
sudo certbot --nginx -d yourdomain.com -d api.yourdomain.com

# Auto-renewal
sudo certbot renew --dry-run
```

**Nginx configuration:**

```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    location / {
        proxy_pass http://frontend:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}

server {
    listen 443 ssl http2;
    server_name api.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    location / {
        proxy_pass http://backend:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## Monitoring

### 1. Application Monitoring

**PM2 Monitoring:**

```bash
pm2 monit
pm2 logs
pm2 status
```

**Docker Monitoring:**

```bash
docker stats
docker-compose logs -f backend
docker-compose logs -f frontend
```

### 2. Database Monitoring

```bash
# MongoDB connection count
db.serverStatus().connections

# Database size
db.stats()

# Slow query log
db.setProfilingLevel(1, { slowms: 100 })
db.system.profile.find().sort({ ts: -1 }).limit(5)
```

### 3. External Monitoring Services

**Recommended tools:**
- **Uptime monitoring:** UptimeRobot, Pingdom
- **Error tracking:** Sentry
- **APM:** New Relic, DataDog
- **Log aggregation:** Papertrail, Loggly

## Backup Strategy

### 1. Database Backups

**Automated MongoDB backup:**

```bash
#!/bin/bash
# backup.sh

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/backups/mongodb"
DB_NAME="telegram-ai-publisher"

mongodump \
  --uri="$MONGO_URI" \
  --out="$BACKUP_DIR/$TIMESTAMP"

# Keep only last 7 days
find $BACKUP_DIR -type d -mtime +7 -exec rm -rf {} \;
```

**Schedule with cron:**

```cron
0 2 * * * /path/to/backup.sh
```

### 2. Application Backups

```bash
# Backup environment and configuration
tar -czf backup-$(date +%Y%m%d).tar.gz \
  .env \
  docker-compose.yml \
  nginx.conf
```

## Scaling

### Horizontal Scaling

**Docker Compose:**

```bash
docker-compose up -d --scale backend=3 --scale frontend=2
```

**Kubernetes:**

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backend
spec:
  replicas: 3
  # ...
```

### Database Scaling

**MongoDB Atlas:**
- Use replica sets for high availability
- Enable auto-scaling
- Configure read replicas

## Troubleshooting

### Common Issues

**1. Server won't start:**
```bash
# Check logs
docker-compose logs backend

# Common causes:
# - Missing environment variables
# - Database connection failure
# - Port already in use
```

**2. Database connection errors:**
```bash
# Test MongoDB connection
mongosh "$MONGO_URI"

# Check environment variable
echo $MONGO_URI
```

**3. 502 Bad Gateway:**
```bash
# Check if backend is running
docker-compose ps
curl http://localhost:5000/api/health

# Check Nginx configuration
nginx -t
```

**4. High memory usage:**
```bash
# Check resource usage
docker stats

# Restart services
docker-compose restart

# Increase limits in docker-compose.yml
```

### Performance Optimization

1. **Enable compression:** Add compression middleware
2. **Cache static assets:** Use CDN
3. **Database indexes:** Ensure proper indexing
4. **Connection pooling:** Configure MongoDB connection pool
5. **Rate limiting:** Protect against abuse

## Security Checklist

- [ ] Strong JWT_SECRET and SECURITY_HMAC_SECRET (64+ chars)
- [ ] DEV_EXPOSE_OTP=false in production
- [ ] MongoDB authentication enabled with SSL
- [ ] HTTPS/SSL certificates configured
- [ ] Environment variables secured (not in version control)
- [ ] Firewall configured (only necessary ports open)
- [ ] Regular security updates (npm audit)
- [ ] Rate limiting enabled
- [ ] CORS properly configured
- [ ] Security headers configured (helmet.js)

## Rollback Procedure

If deployment fails:

```bash
# Docker Compose
docker-compose down
git checkout previous-stable-tag
docker-compose up -d

# PM2
pm2 stop all
git checkout previous-stable-tag
npm ci --only=production
pm2 restart all

# Restore database if needed
mongorestore --uri="$MONGO_URI" /backups/mongodb/[backup-timestamp]
```

## Support

For deployment issues:
- Check application logs
- Review environment configuration
- Consult troubleshooting section
- Open an issue on GitHub

---

**Last Updated:** December 2026
