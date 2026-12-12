# Architecture Documentation

## System Overview

Telegram AI Publisher is a full-stack SaaS application that enables multi-tenant companies to generate AI-powered content and automatically publish it to Telegram channels.

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Client Layer                            │
│  ┌────────────────────────────────────────────────────────┐ │
│  │          Next.js 16 Frontend (React 19)                │ │
│  │  - App Router                                          │ │
│  │  - Tailwind CSS                                        │ │
│  │  - Axios for API calls                                 │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                            │
                       HTTPS/REST API
                            │
┌─────────────────────────────────────────────────────────────┐
│                    Application Layer                         │
│  ┌────────────────────────────────────────────────────────┐ │
│  │        Express 5 Backend (Node.js)                     │ │
│  │  ┌──────────────┬──────────────┬──────────────┐       │ │
│  │  │ Controllers  │  Middleware  │   Routes     │       │ │
│  │  └──────────────┴──────────────┴──────────────┘       │ │
│  │  ┌──────────────────────────────────────────────┐     │ │
│  │  │          Service Layer                       │     │ │
│  │  │  - AI Service (OpenAI/Gemini)                │     │ │
│  │  │  - Telegram Service                          │     │ │
│  │  │  - Security Service                          │     │ │
│  │  │  - Email Service                             │     │ │
│  │  └──────────────────────────────────────────────┘     │ │
│  │  ┌──────────────────────────────────────────────┐     │ │
│  │  │          Background Jobs                     │     │ │
│  │  │  - Telegram Publisher Scheduler              │     │ │
│  │  │  - Telegram Recovery Scheduler               │     │ │
│  │  │  - Security Detection Scheduler              │     │ │
│  │  └──────────────────────────────────────────────┘     │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                            │
                 ┌──────────┼──────────┐
                 │          │          │
        ┌────────▼───┐  ┌──▼─────┐  ┌▼──────────┐
        │  MongoDB   │  │External│  │  External │
        │  Database  │  │   AI   │  │  Telegram │
        │            │  │Services│  │    API    │
        └────────────┘  └────────┘  └───────────┘
```

## Technology Stack

### Backend
- **Runtime:** Node.js 20
- **Framework:** Express 5
- **Database:** MongoDB 7 with Mongoose ODM
- **Authentication:** JWT (jsonwebtoken) + bcryptjs
- **Scheduling:** node-cron
- **Email:** Nodemailer with Brevo SMTP
- **Telegram:** Telegraf library
- **AI:** OpenAI SDK, Google Generative AI SDK

### Frontend
- **Framework:** Next.js 16 (App Router)
- **UI Library:** React 19
- **Styling:** Tailwind CSS 4
- **HTTP Client:** Axios
- **Icons:** Lucide React

### Infrastructure
- **Containerization:** Docker & Docker Compose
- **Process Management:** PM2 (optional)
- **Reverse Proxy:** Nginx (production)

## Core Components

### 1. Authentication System

**Flow:**
```
User → Register/Login → JWT Token → Stored in Client → Sent in Headers
```

**Features:**
- Password hashing with bcrypt (10 salt rounds)
- JWT token-based authentication
- Role-based access control (User, Admin)
- Password reset with OTP verification
- Security event logging

**Models:**
- `User` - User accounts with credentials

### 2. Multi-Tenancy System

**Structure:**
```
Company (Tenant)
  ├── Members (Users with roles)
  │   ├── Owner (full control)
  │   ├── Admin (management)
  │   └── Member (basic access)
  ├── Posts (Content)
  ├── Telegram Connections (Channels)
  └── Settings
```

**Models:**
- `Company` - Tenant organizations
- `CompanyMember` - User-company relationships with roles

**Authorization Layers:**
1. `authMiddleware` - Validates JWT
2. `requireCompanyMembership` - Checks company access
3. `requireCompanyRole` - Enforces role permissions

### 3. Content Management

**Post Lifecycle:**
```
Draft → Pending Approval → Approved → Scheduled → Publishing → Published
                     ↓
                 Rejected
```

**Features:**
- Multi-status workflow
- Approval system
- Scheduling capabilities
- Version tracking
- Soft delete support

**Models:**
- `Post` - Content posts with metadata
- `PublishAttempt` - Publishing history

### 4. AI Content Generation

**Architecture:**
```
Request → Rate Limit Check → Provider Selection → Generation → Usage Logging
```

**Supported Providers:**
- OpenAI (GPT models)
- Google Gemini

**Features:**
- Multi-provider support
- Rate limiting (hourly/daily per company)
- Usage tracking and analytics
- Timeout protection
- Error categorization
- Cost tracking

**Models:**
- `AiUsageLog` - Generation history
- `AiRateLimitCounter` - Rate limit tracking

**Rate Limiting:**
- Per-company limits
- Sliding window implementation
- Configurable thresholds

### 5. Telegram Integration

**Components:**

**A. Connection Service**
- Channel verification
- Bot identity verification
- Access control
- Multi-channel support per company

**B. Publishing Service**
- Message sending with retry
- Error categorization
- Status tracking
- Recovery mechanisms

**C. Scheduler System**
```
Scheduler (every 60s)
  → Find scheduled posts
  → Batch processing (10 at a time)
  → Publish to Telegram
  → Update status
  → Retry on failure
```

**D. Recovery System**
```
Recovery Scheduler (every 5min)
  → Find stuck posts
  → Reset status
  → Retry publishing
```

**Models:**
- `TelegramConnection` - Channel configurations
- `PublishAttempt` - Publishing attempts log
- `SchedulerRun` - Scheduler execution tracking

**Error Handling:**
- Rate limit detection
- Permission errors
- Network failures
- Bot configuration issues

### 6. Security & Audit System

**Security Event Types:**
- Authentication failures
- Authorization denials
- Rate limit violations
- Suspicious activities
- Configuration changes

**Features:**
- Event severity levels (info → critical)
- Alert status management
- IP hashing for privacy (HMAC-SHA256)
- Email hashing for anonymization
- Automated detection
- TTL-based retention

**Models:**
- `SecurityEvent` - Security incidents
- `AuditLog` - Action audit trail

**Detection Scheduler:**
```
Every 5 minutes:
  → Check failed login patterns
  → Detect unusual access
  → Flag suspicious behavior
  → Create alerts
```

### 7. Email Service

**Features:**
- SMTP integration (Brevo)
- Password reset emails with OTP
- Transactional email templates
- Secure configuration

## Data Flow Examples

### 1. User Registration Flow

```
1. POST /api/auth/register
   ├─ Validate input
   ├─ Check email uniqueness
   ├─ Hash password (bcrypt)
   ├─ Create user record
   ├─ Generate JWT token
   ├─ Log security event
   └─ Return user + token

2. Client stores token
3. Subsequent requests include: Authorization: Bearer <token>
```

### 2. AI Content Generation Flow

```
1. POST /api/companies/:id/ai/generate
   ├─ Authenticate user
   ├─ Verify company membership
   ├─ Check rate limits
   │  ├─ Hourly: 10 generations
   │  └─ Daily: 50 generations
   ├─ Select AI provider (Gemini/OpenAI)
   ├─ Build prompt with company context
   ├─ Call AI API with timeout (30s)
   ├─ Parse response
   ├─ Log usage (tokens, cost)
   ├─ Increment rate limit counters
   └─ Return generated content
```

### 3. Telegram Publishing Flow

```
1. POST /api/posts/:id/publish
   ├─ Authenticate user
   ├─ Verify post ownership
   ├─ Validate post status
   ├─ Set status to "publishing"
   ├─ Create publish attempt record
   └─ Return immediately

2. Background Scheduler (async):
   ├─ Find posts with status "publishing"
   ├─ Get Telegram connection
   ├─ Initialize bot
   ├─ Send message to channel
   ├─ Handle response
   │  ├─ Success → status = "published"
   │  └─ Failure → retry or mark failed
   ├─ Update publish attempt
   └─ Log security event

3. Recovery Scheduler (periodic):
   ├─ Find stuck posts (publishing > 15min)
   ├─ Reset status to "scheduled"
   └─ Allow retry by main scheduler
```

### 4. Security Detection Flow

```
Every 5 minutes:
1. Find recent failed login attempts
   ├─ Group by IP hash
   ├─ Count occurrences
   └─ If > threshold → create alert

2. Find unusual access patterns
   ├─ User accessing multiple companies
   ├─ Unusual time patterns
   └─ Create security events

3. Check rate limit violations
   └─ Create alerts for repeated violations
```

## Database Schema

### Collections Overview

| Collection | Purpose | Key Indexes |
|------------|---------|-------------|
| users | User accounts | email (unique) |
| companies | Tenant organizations | slug (unique) |
| companymembers | Membership relations | companyId + userId (unique) |
| posts | Content posts | companyId, status, scheduledFor |
| telegramconnections | Channel configs | companyId |
| aiusagelogs | AI generation history | companyId, timestamp |
| airatelimitcounters | Rate limit tracking | companyId, windowStart |
| securityevents | Security incidents | severity, alertStatus, expiresAt (TTL) |
| auditlogs | Action audit trail | actorUserId, expiresAt (TTL) |
| publishattempts | Publishing history | postId, companyId |
| schedulerruns | Scheduler tracking | schedulerName, timestamp |

### Key Relationships

```
User ──┬──> CompanyMember ──> Company
       │                        │
       │                        ├──> Post
       │                        ├──> TelegramConnection
       │                        ├──> AiUsageLog
       │                        └──> AiRateLimitCounter
       │
       ├──> SecurityEvent
       └──> AuditLog

Post ──> PublishAttempt
```

## API Architecture

### RESTful Endpoints

**Authentication:**
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user
- `POST /api/auth/forgot-password` - Request password reset
- `POST /api/auth/verify-otp` - Verify OTP
- `POST /api/auth/reset-password` - Reset password

**Companies:**
- `POST /api/companies` - Create company
- `GET /api/companies/:id` - Get company
- `PUT /api/companies/:id` - Update company
- `DELETE /api/companies/:id` - Delete company
- `GET /api/companies/:id/members` - List members
- `POST /api/companies/:id/members` - Add member
- `PUT /api/companies/:id/members/:userId` - Update member
- `DELETE /api/companies/:id/members/:userId` - Remove member

**Posts:**
- `POST /api/posts` - Create post
- `GET /api/posts` - List posts (filtered by company)
- `GET /api/posts/:id` - Get post
- `PUT /api/posts/:id` - Update post
- `DELETE /api/posts/:id` - Delete post
- `POST /api/posts/:id/approve` - Approve post
- `POST /api/posts/:id/reject` - Reject post
- `POST /api/posts/:id/publish` - Trigger publish

**AI:**
- `POST /api/companies/:id/ai/generate` - Generate content
- `GET /api/companies/:id/ai/usage` - Get usage stats

**Telegram:**
- `POST /api/companies/:id/telegram/connect` - Connect channel
- `GET /api/companies/:id/telegram/connections` - List connections
- `GET /api/companies/:id/telegram/connections/:connId` - Get connection
- `PUT /api/companies/:id/telegram/connections/:connId` - Update connection
- `DELETE /api/companies/:id/telegram/connections/:connId` - Remove connection

**Admin:**
- `GET /api/admin/users` - List all users
- `GET /api/admin/companies` - List all companies
- `GET /api/admin/security/events` - Security events

### Middleware Pipeline

```
Request
  ↓
1. CORS handling
  ↓
2. JSON body parser
  ↓
3. Route matching
  ↓
4. authMiddleware (if protected)
  ↓
5. requireCompanyMembership (if company route)
  ↓
6. requireCompanyRole (if role required)
  ↓
7. Controller logic
  ↓
8. Error handler (if error thrown)
  ↓
Response
```

## Background Jobs

### 1. Telegram Publisher Scheduler

**Interval:** 60 seconds (configurable)

**Process:**
```javascript
1. Query scheduled posts (status="scheduled", scheduledFor <= now)
2. Limit to batch size (default: 10)
3. For each post:
   - Update status to "publishing"
   - Get Telegram connection
   - Send message
   - Update status based on result
4. Log scheduler run
```

### 2. Telegram Recovery Scheduler

**Interval:** 5 minutes (configurable)

**Process:**
```javascript
1. Find stuck posts (status="publishing", updatedAt > 15 min ago)
2. Reset status to "scheduled"
3. Allow main scheduler to retry
4. Log recovery action
```

### 3. Security Detection Scheduler

**Interval:** 5 minutes (configurable)

**Process:**
```javascript
1. Analyze recent security events
2. Detect patterns:
   - Failed login attempts
   - Rate limit violations
   - Unusual access
3. Create alerts for suspicious activity
4. Log detection run
```

## Security Architecture

### Authentication & Authorization

**Layers:**
1. **Network Layer:** HTTPS, CORS
2. **Application Layer:** JWT validation
3. **Business Layer:** Role-based access control
4. **Data Layer:** Row-level security (company isolation)

### Data Protection

**At Rest:**
- Password hashing (bcrypt, 10 rounds)
- Sensitive field exclusion in queries
- TTL on logs for GDPR compliance

**In Transit:**
- HTTPS/TLS encryption
- Secure headers (helmet.js recommended)

**Privacy:**
- IP hashing (HMAC-SHA256)
- Email hashing for logs
- Metadata sanitization

### Rate Limiting

**AI Generation:**
- Per-company limits
- Sliding window counters
- Configurable thresholds

**Future:** API rate limiting recommended

## Scalability Considerations

### Current Limitations

- Single-instance architecture
- In-memory job scheduling
- No distributed locking
- No caching layer

### Scaling Strategy

**Horizontal Scaling:**
1. Use PM2 clustering or Docker replicas
2. Implement Redis for distributed locking
3. Move schedulers to dedicated workers
4. Use message queue (Bull, RabbitMQ)

**Database Scaling:**
1. MongoDB replica sets
2. Read replicas for analytics
3. Sharding for multi-tenancy

**Caching:**
1. Redis for sessions
2. CDN for static assets
3. API response caching

## Monitoring & Observability

### Health Checks

- `GET /api/health` - Basic health
- Database connection status
- External service availability

### Logging

**Current:** Console logging
**Recommended:** Structured logging (Winston, Pino)

### Metrics

**Track:**
- Request rates
- Error rates
- Response times
- Database query performance
- Background job success/failure
- AI API usage and costs

## Deployment Architecture

**Recommended Production Setup:**

```
Internet
  ↓
Load Balancer (AWS ALB / Nginx)
  ↓
┌─────────────────────────────────────┐
│  Application Servers (2+)           │
│  ├─ Backend (Node.js)               │
│  └─ Frontend (Next.js)              │
└─────────────────────────────────────┘
  ↓
┌─────────────────────────────────────┐
│  Database Layer                     │
│  └─ MongoDB Replica Set             │
└─────────────────────────────────────┘
  ↓
┌─────────────────────────────────────┐
│  External Services                  │
│  ├─ OpenAI / Gemini API             │
│  ├─ Telegram Bot API                │
│  └─ Email Service (Brevo)           │
└─────────────────────────────────────┘
```

## Future Enhancements

### Planned Features
- WebSocket for real-time updates
- Multi-platform publishing (Facebook, Twitter, LinkedIn)
- Advanced analytics dashboard
- Media attachment support
- Content calendar view
- Webhook integrations
- Mobile app

### Technical Improvements
- Microservices architecture
- Event-driven design
- GraphQL API option
- Full test coverage (target: 80%+)
- Performance monitoring (APM)
- CI/CD automation

---

**Last Updated:** December 2026
