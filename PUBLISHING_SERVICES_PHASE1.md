# Publishing Services Implementation - Phase 1

## Overview
Phase 1 implementation of multi-platform publishing services for AI Social Media Management Platform. This phase adds Facebook and Instagram publishers with full error handling, retry logic, and audit logging.

## ✅ Completed Components

### 1. Publisher Services
#### **Facebook Publisher** (`backend/services/facebook/facebookPublisher.js`)
- ✅ Full publishing workflow with retry logic (3 attempts)
- ✅ Facebook Graph API v18.0 integration
- ✅ Error classification (retryable, permanent, uncertain)
- ✅ Rate limiting detection and handling
- ✅ Token expiration detection
- ✅ Content validation (empty, too long)
- ✅ Publishing lease management
- ✅ Audit and security event logging
- ✅ Support for text posts (media support planned)
- ✅ Publishes to Facebook Pages via Page ID
- **Character Limit:** 63,206 characters

#### **Instagram Publisher** (`backend/services/instagram/instagramPublisher.js`)
- ✅ Full publishing workflow with retry logic (3 attempts)
- ✅ Instagram Graph API v18.0 integration (2-step process)
- ✅ Container creation → Publish flow
- ✅ Error classification with Instagram-specific codes
- ✅ Requires media (Instagram doesn't support text-only)
- ✅ Caption validation (2,200 character limit)
- ✅ Publishing lease management
- ✅ Audit and security event logging
- ✅ Works with Instagram Business Accounts
- **Caption Limit:** 2,200 characters

### 2. Controller & Routes
#### **Publish Controller** (`backend/controllers/publishController.js`)
- ✅ `publishPost()` - Multi-platform orchestration
- ✅ `getPublishAccounts()` - Fetch connected accounts by platform
- ✅ `getPublishHistory()` - View publish attempt history
- ✅ `retryPublish()` - Retry failed posts
- ✅ Partial success handling (207 Multi-Status)
- ✅ Platform-specific account selection
- ✅ Comprehensive error aggregation

#### **Publish Routes** (`backend/routes/publishRoutes.js`)
- ✅ `POST /api/publish/:postId` - Publish to platforms
- ✅ `POST /api/publish/:postId/retry` - Retry failed publish
- ✅ `GET /api/publish/accounts` - Get available accounts
- ✅ `GET /api/publish/history/:postId` - Get publish history
- ✅ Authentication & company membership required

### 3. Data Models
#### **Post Model Updates** (`backend/models/Post.js`)
Added platform-specific fields:
```javascript
// Facebook
facebookPostId: String
facebookPageId: String

// Instagram
instagramMediaId: String
instagramUserId: String

// LinkedIn (placeholder)
linkedinPostId: String
linkedinUrn: String

// Twitter (placeholder)
twitterTweetId: String

// YouTube (placeholder)
youtubeVideoId: String

// TikTok (placeholder)
tiktokVideoId: String
```

#### **PublishAttempt Model Updates** (`backend/models/PublishAttempt.js`)
Added fields:
```javascript
platform: ["telegram", "facebook", "instagram", "linkedin", "twitter", "youtube", "tiktok"]
facebookPostId: String
instagramMediaId: String
linkedinPostId: String
twitterTweetId: String
youtubeVideoId: String
tiktokVideoId: String
```

### 4. Server Integration
- ✅ Registered `/api/publish` routes in `server.js`
- ✅ Integrated with existing authentication middleware
- ✅ Company membership validation

## 📊 Architecture Pattern

Both publishers follow the **Telegram Publisher Pattern**:

1. **Transition to Publishing** - Lock post status
2. **Create Attempt Record** - Track attempt in database
3. **Validation** - Check connection, content, permissions
4. **Retry Loop** - Up to 3 attempts with exponential backoff
5. **Error Classification** - Categorize as retryable/permanent/uncertain
6. **Status Updates** - Update post and attempt records
7. **Event Logging** - Security and audit trail

## 🔄 Publishing Flow

```
Client Request → publishController.publishPost()
                    ↓
            Determine target platforms
                    ↓
        Loop through each platform:
                    ↓
   ┌─────────────────────────────────────┐
   │  Platform-Specific Publisher        │
   │  (Facebook, Instagram, etc.)        │
   │                                      │
   │  1. Lock post (status: publishing)  │
   │  2. Create attempt record           │
   │  3. Find connection (SocialAccount) │
   │  4. Validate content                │
   │  5. Retry loop (up to 3x)          │
   │  6. API call to platform           │
   │  7. Handle response/errors         │
   │  8. Update post & attempt status   │
   │  9. Log security event             │
   └─────────────────────────────────────┘
                    ↓
            Aggregate results
                    ↓
    Return success/partial/failure response
```

## 🔐 Security Features

1. **Publishing Lease** - Prevents concurrent publishing
2. **Audit Logging** - Every publish attempt logged
3. **Security Events** - Success/failure/denial tracked
4. **Token Protection** - Access tokens never exposed in queries (`.select("+accessToken")`)
5. **Company Isolation** - All queries scoped to companyId
6. **User Attribution** - actorUserId tracked for all actions

## 🚨 Error Handling

### Error Categories
- **Retryable:** Rate limits, server errors (500+)
- **Permanent:** Invalid tokens, permissions, bad requests (400, 403, 404)
- **Uncertain:** Network timeouts, connection errors

### Error Recovery
- Retryable errors: Automatic retry with exponential backoff
- Permanent errors: Revert post status, log error
- Uncertain errors: Mark post as `publish_failed`, requires manual review

## 📋 API Usage Examples

### Publish to Multiple Platforms
```javascript
POST /api/publish/60d5ec49f1b2c8a4f8e4b123
Content-Type: application/json
Authorization: Bearer <token>

{
  "platforms": ["facebook", "instagram"],
  "accountIds": {
    "facebook": "60d5ec49f1b2c8a4f8e4b456",
    "instagram": "60d5ec49f1b2c8a4f8e4b789"
  }
}
```

### Response - Full Success
```json
{
  "ok": true,
  "message": "Post published successfully to 2 platform(s)",
  "results": {
    "facebook": {
      "ok": true,
      "code": "published",
      "httpStatus": 200,
      "facebookPostId": "123456789_987654321",
      "postId": "60d5ec49f1b2c8a4f8e4b123"
    },
    "instagram": {
      "ok": true,
      "code": "published",
      "httpStatus": 200,
      "instagramMediaId": "17895695668004550",
      "postId": "60d5ec49f1b2c8a4f8e4b123"
    }
  }
}
```

### Response - Partial Success (207 Multi-Status)
```json
{
  "ok": false,
  "message": "Post published to 1/2 platform(s)",
  "results": {
    "facebook": {
      "ok": true,
      "code": "published",
      "httpStatus": 200,
      "facebookPostId": "123456789_987654321"
    },
    "instagram": {
      "ok": false,
      "code": "token_expired",
      "httpStatus": 403,
      "message": "Access token has expired",
      "errorCategory": "token_expired"
    }
  },
  "errors": [
    {
      "platform": "instagram",
      "error": "Access token has expired"
    }
  ]
}
```

### Get Available Accounts
```javascript
GET /api/publish/accounts
Authorization: Bearer <token>
```

Response:
```json
{
  "ok": true,
  "accounts": {
    "facebook": [
      {
        "id": "60d5ec49f1b2c8a4f8e4b456",
        "accountName": "My Business Page",
        "username": "@mybusiness",
        "accountId": "123456789",
        "accountType": "page",
        "profileImage": "https://...",
        "connectedAt": "2024-01-15T10:30:00Z"
      }
    ],
    "instagram": [
      {
        "id": "60d5ec49f1b2c8a4f8e4b789",
        "accountName": "My Business",
        "username": "@mybusiness",
        "accountId": "17841405309211844",
        "accountType": "business",
        "profileImage": "https://...",
        "connectedAt": "2024-01-15T10:35:00Z"
      }
    ]
  }
}
```

## 🔄 Integration with Existing Features

### Works With:
- ✅ **Post Creation** - Posts can specify target platforms
- ✅ **Post Approval** - Only approved/scheduled posts can publish
- ✅ **Social Accounts** - Uses existing SocialAccount OAuth connections
- ✅ **Security Service** - Full audit and security event logging
- ✅ **Company Isolation** - All operations scoped to company
- ✅ **Telegram Publisher** - Compatible with existing Telegram flow

### Scheduler Integration (Future)
The publishers are ready for scheduler integration:
- Trigger parameter supports: `manual`, `scheduler`, `reconcile`
- Posts with `scheduledAt` date can be auto-published
- Compatible with existing `telegramScheduler.js` pattern

## 🚧 TODO - Phase 2

### LinkedIn Publisher
- LinkedIn API v2 integration
- UGC Posts API
- Asset upload for media
- Rich media support

### Twitter Publisher
- Twitter API v2 integration
- Tweet creation
- Media upload (chunked upload)
- Thread support

### YouTube Publisher
- YouTube Data API v3 integration
- Video upload (resumable)
- Metadata management
- Thumbnail upload

### TikTok Publisher
- TikTok for Developers API
- Video upload
- Content posting
- Creator tools integration

## 🧪 Testing Requirements

### Unit Tests Needed:
- [ ] Facebook error classification
- [ ] Instagram error classification
- [ ] Publishing lease logic
- [ ] Retry logic and backoff
- [ ] Multi-platform orchestration

### Integration Tests Needed:
- [ ] End-to-end Facebook publishing
- [ ] End-to-end Instagram publishing
- [ ] Multi-platform publishing
- [ ] Partial failure scenarios
- [ ] Token expiration handling
- [ ] Rate limit handling

### Manual Testing:
1. **Facebook Publishing**
   - Connect Facebook Page via OAuth
   - Create post with text content
   - Publish to Facebook
   - Verify post appears on Facebook Page
   - Check publish history

2. **Instagram Publishing**
   - Connect Instagram Business Account via OAuth
   - Create post with image + caption
   - Publish to Instagram
   - Verify post appears on Instagram feed
   - Check publish history

3. **Multi-Platform Publishing**
   - Create post targeting both platforms
   - Publish simultaneously
   - Verify success on both platforms
   - Test partial failure scenarios

4. **Error Scenarios**
   - Test with expired token
   - Test with disconnected account
   - Test with invalid content
   - Test network timeout
   - Verify error messages and retry behavior

## 📝 Configuration

### Environment Variables (Already Set)
```bash
# Facebook/Instagram use the same Graph API
# OAuth connections store access tokens in SocialAccount model
# No additional env vars required for publishing
```

### Database Indexes
Both publishers use existing indexes:
- `SocialAccount`: `{ companyId: 1, platform: 1, status: 1 }`
- `Post`: `{ _id: 1, companyId: 1, status: 1 }`
- `PublishAttempt`: `{ postId: 1, attempt: 1 }`, `{ companyId: 1, createdAt: -1 }`

## 🎯 Next Steps

1. **Frontend Integration** (Week 3-4)
   - Update Post Composer to select platforms
   - Add platform/account selection UI
   - Display publish status per platform
   - Show publish history timeline

2. **LinkedIn & Twitter Publishers** (Week 2)
   - Implement following same pattern
   - Add platform-specific validations
   - Test with real accounts

3. **YouTube & TikTok Publishers** (Week 2)
   - Video upload complexity
   - Longer processing times
   - Different API patterns

4. **Scheduler Integration** (Week 3)
   - Multi-platform scheduler
   - Staggered publishing support
   - Failure recovery per platform

## 📚 Documentation Created
- ✅ This file: `PUBLISHING_SERVICES_PHASE1.md`
- 📌 Previous: `MISSING_FEATURES_ANALYSIS.md`
- 📌 Previous: `NEXT_STEPS_ROADMAP.md`

---

**Status:** Phase 1 Backend Complete ✅  
**Next:** LinkedIn & Twitter Publishers (Phase 2)  
**Time:** ~2 hours of focused development  
**Lines of Code:** ~1,500 lines added
