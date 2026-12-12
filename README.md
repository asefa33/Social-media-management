# Telegram AI Publisher

A comprehensive SaaS platform for AI-powered content generation and automated publishing to Telegram channels.

## 🚀 Features

- **Multi-tenant Architecture** - Support for multiple companies with role-based access control
- **AI Content Generation** - Integrated with OpenAI and Google Gemini for intelligent content creation
- **Automated Telegram Publishing** - Scheduled posting with retry mechanisms and recovery
- **Security Monitoring** - Comprehensive security event logging and anomaly detection
- **Rate Limiting** - AI usage limits and abuse prevention
- **Audit Trail** - Complete audit logging for compliance

## 📋 Prerequisites

- Node.js 18+ 
- MongoDB 6+
- npm or yarn

## 🛠️ Tech Stack

**Backend:**
- Node.js with Express 5
- MongoDB with Mongoose
- JWT Authentication
- OpenAI & Google Gemini APIs
- Telegraf (Telegram Bot API)
- Node-cron for scheduling

**Frontend:**
- Next.js 16 (App Router)
- React 19
- Tailwind CSS 4
- Axios for API calls

## 📦 Installation

### Backend Setup

```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your configuration
npm run dev
```

### Frontend Setup

```bash
cd frontend
npm install
cp .env.local.example .env.local
# Edit .env.local with your configuration
npm run dev
```

## 🔧 Environment Variables

### Backend (.env)

```env
# Server
PORT=5000
CLIENT_URL=http://localhost:3000

# Database
MONGO_URI=mongodb://localhost:27017/telegram-ai-publisher

# Authentication
JWT_SECRET=your-secret-key-here
JWT_EXPIRE=7d

# AI Providers
GEMINI_API_KEY=your-gemini-key
GEMINI_MODEL=gemini-1.5-flash
AI_MAX_OUTPUT_TOKENS=800
AI_MAX_GENERATIONS_PER_HOUR=10
AI_MAX_GENERATIONS_PER_DAY=50

# Telegram
TELEGRAM_BOT_TOKEN=your-bot-token

# Telegram Scheduler
TELEGRAM_PUBLISH_SCHEDULER_ENABLED=true
TELEGRAM_PUBLISH_INTERVAL_MS=60000
TELEGRAM_PUBLISH_BATCH_SIZE=10

# Email (Brevo SMTP)
BREVO_SMTP_HOST=smtp-relay.brevo.com
BREVO_SMTP_PORT=587
BREVO_SMTP_USER=your-user
BREVO_SMTP_KEY=your-key
BREVO_SENDER_EMAIL=noreply@yourdomain.com

# Security
SECURITY_HMAC_SECRET=your-hmac-secret
SECURITY_DETECTION_ENABLED=true
SECURITY_DETECTION_INTERVAL_MS=300000
```

### Frontend (.env.local)

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

## 🗄️ Database Setup

1. Install MongoDB locally or use MongoDB Atlas
2. Create a database named `telegram-ai-publisher`
3. The application will auto-create collections on first run

### Create Admin User

```bash
cd backend
node scripts/createAdmin.js
```

## 🧪 Testing

```bash
# Backend tests
cd backend
npm test

# Frontend tests
cd frontend
npm test

# Run smoke tests
node scripts/security-phase1-smoke.js
node scripts/telegram-scheduler-smoke.js
```

## 📚 API Documentation

API documentation is available at `http://localhost:5000/api-docs` when the server is running.

## 🏗️ Project Structure

```
telegram-ai-publisher/
├── backend/
│   ├── config/           # Database configuration
│   ├── controllers/      # Route controllers
│   ├── middleware/       # Auth & validation middleware
│   ├── models/           # MongoDB schemas
│   ├── routes/           # API routes
│   ├── services/         # Business logic
│   │   ├── ai/          # AI service integrations
│   │   └── telegram/    # Telegram service
│   ├── scripts/         # Utility scripts
│   └── server.js        # Express app entry point
├── frontend/
│   ├── app/             # Next.js pages
│   │   ├── (public)/   # Public routes
│   │   ├── company/    # Company management
│   │   ├── security/   # Security dashboard
│   │   └── settings/   # User settings
│   └── package.json
└── docker-compose.yml
```

## 🐳 Docker Deployment

```bash
# Build and run with Docker Compose
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

## 🔐 Security Features

- JWT-based authentication with secure password hashing
- Role-based access control (User, Admin)
- Company-level permissions (Owner, Admin, Member)
- IP and email hashing for privacy
- Security event logging with severity levels
- Automated security detection
- Rate limiting for AI usage
- Audit trail for all actions

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the ISC License.

## 🆘 Support

For issues and questions:
- Open an issue on GitHub
- Contact: support@yourdomain.com

## 🗺️ Roadmap

- [ ] Multi-platform support (Facebook, Twitter, LinkedIn)
- [ ] Advanced analytics dashboard
- [ ] Media attachment support (images, videos)
- [ ] Content calendar view
- [ ] Team collaboration features
- [ ] Webhook support for Telegram
- [ ] Mobile app

## 👥 Authors

- Your Name - Initial work

## 🙏 Acknowledgments

- OpenAI for GPT integration
- Google for Gemini AI
- Telegram for Bot API
- All contributors
