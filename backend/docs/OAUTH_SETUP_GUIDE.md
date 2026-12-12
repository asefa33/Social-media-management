# OAuth Setup Guide

This guide explains how to configure OAuth integrations for all supported social media platforms. Each platform requires creating a developer application and configuring OAuth credentials.

## Table of Contents

1. [Facebook & Instagram (Meta)](#facebook--instagram-meta)
2. [LinkedIn](#linkedin)
3. [YouTube (Google)](#youtube-google)
4. [TikTok](#tiktok)
5. [X (Twitter)](#x-twitter)
6. [Environment Configuration](#environment-configuration)

---

## Facebook & Instagram (Meta)

**Note:** Facebook and Instagram use the same OAuth app since they're both Meta platforms.

### Setup Steps

1. **Create Meta App**
   - Go to [Meta for Developers](https://developers.facebook.com/)
   - Click "My Apps" → "Create App"
   - Choose "Business" as app type
   - Fill in app details

2. **Add Products**
   - Add "Facebook Login" product
   - Add "Instagram Graph API" product (for Instagram)

3. **Configure OAuth Settings**
   - Go to "Facebook Login" → "Settings"
   - Add Valid OAuth Redirect URIs:
     - Development: `http://localhost:5000/api/social-accounts/facebook/callback`
     - Production: `https://yourdomain.com/api/social-accounts/facebook/callback`

4. **Get Credentials**
   - Go to "Settings" → "Basic"
   - Copy **App ID** → `META_APP_ID`
   - Copy **App Secret** → `META_APP_SECRET`

5. **Required Permissions**
   - `pages_show_list` - List Facebook pages
   - `pages_read_engagement` - Read page engagement
   - `pages_manage_posts` - Publish to pages
   - `instagram_basic` - Basic Instagram data
   - `instagram_content_publish` - Post to Instagram

6. **Business Verification** (Required for Production)
   - Meta requires business verification before going live
   - Follow Meta's business verification process

### Environment Variables
```env
META_APP_ID=your_app_id
META_APP_SECRET=your_app_secret
META_REDIRECT_URI=http://localhost:5000/api/social-accounts/facebook/callback
```

---

## LinkedIn

### Setup Steps

1. **Create LinkedIn App**
   - Go to [LinkedIn Developers](https://www.linkedin.com/developers/)
   - Click "Create App"
   - Fill in app details (name, LinkedIn page, etc.)

2. **Configure OAuth Settings**
   - Go to "Auth" tab
   - Add Redirect URLs:
     - Development: `http://localhost:5000/api/social-accounts/linkedin/callback`
     - Production: `https://yourdomain.com/api/social-accounts/linkedin/callback`

3. **Request API Access**
   - Go to "Products" tab
   - Request access to "Sign In with LinkedIn using OpenID Connect"
   - Request access to "Share on LinkedIn" (required for posting)

4. **Get Credentials**
   - Go to "Auth" tab
   - Copy **Client ID** → `LINKEDIN_CLIENT_ID`
   - Copy **Client Secret** → `LINKEDIN_CLIENT_SECRET`

5. **Required Scopes**
   - `openid` - User authentication
   - `profile` - User profile data
   - `email` - User email
   - `w_member_social` - Post on behalf of user

### Environment Variables
```env
LINKEDIN_CLIENT_ID=your_client_id
LINKEDIN_CLIENT_SECRET=your_client_secret
LINKEDIN_REDIRECT_URI=http://localhost:5000/api/social-accounts/linkedin/callback
```

---

## YouTube (Google)

### Setup Steps

1. **Create Google Cloud Project**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select existing one

2. **Enable YouTube Data API v3**
   - Go to "APIs & Services" → "Library"
   - Search for "YouTube Data API v3"
   - Click "Enable"

3. **Create OAuth Credentials**
   - Go to "APIs & Services" → "Credentials"
   - Click "Create Credentials" → "OAuth client ID"
   - Choose "Web application" as application type
   - Add Authorized redirect URIs:
     - Development: `http://localhost:5000/api/social-accounts/youtube/callback`
     - Production: `https://yourdomain.com/api/social-accounts/youtube/callback`

4. **Configure OAuth Consent Screen**
   - Go to "APIs & Services" → "OAuth consent screen"
   - Configure app information
   - Add test users (for development)
   - Add required scopes

5. **Get Credentials**
   - Copy **Client ID** → `GOOGLE_CLIENT_ID`
   - Copy **Client Secret** → `GOOGLE_CLIENT_SECRET`

6. **Required Scopes**
   - `https://www.googleapis.com/auth/youtube.readonly` - Read channel info
   - `https://www.googleapis.com/auth/youtube.upload` - Upload videos
   - `https://www.googleapis.com/auth/youtube` - Full access

### Environment Variables
```env
GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/social-accounts/youtube/callback
```

---

## TikTok

### Setup Steps

1. **Register TikTok Developer Account**
   - Go to [TikTok for Developers](https://developers.tiktok.com/)
   - Sign in with TikTok account
   - Complete developer registration

2. **Create App**
   - Go to "Manage Apps" → "Create new app"
   - Fill in app details

3. **Configure Login Kit**
   - Enable "Login Kit" product
   - Add Redirect URIs:
     - Development: `http://localhost:5000/api/social-accounts/tiktok/callback`
     - Production: `https://yourdomain.com/api/social-accounts/tiktok/callback`

4. **Get Credentials**
   - Go to app settings
   - Copy **Client Key** → `TIKTOK_CLIENT_KEY`
   - Copy **Client Secret** → `TIKTOK_CLIENT_SECRET`

5. **Required Scopes**
   - `user.info.basic` - Basic user information
   - `video.list` - List user's videos
   - `video.upload` - Upload videos (requires approval)

6. **App Review** (Required for Production)
   - Submit app for review to access video upload
   - Provide use case and demo video

### Environment Variables
```env
TIKTOK_CLIENT_KEY=your_client_key
TIKTOK_CLIENT_SECRET=your_client_secret
TIKTOK_REDIRECT_URI=http://localhost:5000/api/social-accounts/tiktok/callback
```

---

## X (Twitter)

### Setup Steps

1. **Create Twitter Developer Account**
   - Go to [Twitter Developer Portal](https://developer.twitter.com/)
   - Apply for developer account (may require approval)

2. **Create Project and App**
   - Create a new project
   - Create an app under the project

3. **Configure OAuth 2.0**
   - Go to app settings → "User authentication settings"
   - Enable OAuth 2.0
   - Set app type to "Web App"
   - Add Callback URIs:
     - Development: `http://localhost:5000/api/social-accounts/twitter/callback`
     - Production: `https://yourdomain.com/api/social-accounts/twitter/callback`

4. **Get Credentials**
   - Go to "Keys and tokens" tab
   - Under OAuth 2.0 section:
     - Copy **Client ID** → `X_CLIENT_ID`
     - Copy **Client Secret** → `X_CLIENT_SECRET`

5. **Required Scopes**
   - `tweet.read` - Read tweets
   - `tweet.write` - Post tweets
   - `users.read` - Read user profile
   - `offline.access` - Refresh tokens

6. **API Access Level**
   - Free tier: Limited tweet volume
   - Basic tier ($100/month): Higher limits
   - Pro tier ($5000/month): Full access

### Environment Variables
```env
X_CLIENT_ID=your_client_id
X_CLIENT_SECRET=your_client_secret
X_REDIRECT_URI=http://localhost:5000/api/social-accounts/twitter/callback
```

---

## Environment Configuration

### Complete .env Setup

Add all OAuth credentials to your `backend/.env` file:

```env
# Social Media OAuth Integration
# Token encryption key (REQUIRED - minimum 32 characters)
SOCIAL_TOKEN_ENCRYPTION_KEY=generate_a_secure_random_32_character_key_here

# Meta (Facebook & Instagram)
META_APP_ID=
META_APP_SECRET=
META_REDIRECT_URI=http://localhost:5000/api/social-accounts/facebook/callback

# LinkedIn
LINKEDIN_CLIENT_ID=
LINKEDIN_CLIENT_SECRET=
LINKEDIN_REDIRECT_URI=http://localhost:5000/api/social-accounts/linkedin/callback

# Google (YouTube)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:5000/api/social-accounts/youtube/callback

# TikTok
TIKTOK_CLIENT_KEY=
TIKTOK_CLIENT_SECRET=
TIKTOK_REDIRECT_URI=http://localhost:5000/api/social-accounts/tiktok/callback

# X (Twitter)
X_CLIENT_ID=
X_CLIENT_SECRET=
X_REDIRECT_URI=http://localhost:5000/api/social-accounts/twitter/callback
```

### Generate Encryption Key

Generate a secure 32+ character encryption key:

**Node.js:**
```javascript
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**PowerShell:**
```powershell
-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
```

---

## Security Best Practices

1. **Never commit credentials to version control**
   - Use `.env` file (already in `.gitignore`)
   - Use environment variables in production

2. **Use different credentials for development and production**
   - Separate apps for dev/prod environments
   - Different redirect URIs

3. **Rotate secrets regularly**
   - Change OAuth secrets periodically
   - Regenerate encryption keys on schedule

4. **Monitor OAuth usage**
   - Check developer dashboards for unusual activity
   - Set up rate limit alerts

5. **HTTPS in Production**
   - All redirect URIs must use HTTPS in production
   - Use valid SSL certificates

---

## Testing OAuth Integration

### Without Credentials (Development)

The OAuth integration code is fully implemented and can be deployed. However, actual connections require:

1. Valid OAuth credentials from each platform
2. Developer account approval (some platforms)
3. App review/verification (Facebook, TikTok)

### With Credentials

1. Add credentials to `.env`
2. Restart backend server
3. Navigate to `/social-accounts` in frontend
4. Click "Connect" on any platform
5. Complete OAuth flow in popup/redirect
6. Verify connection appears in dashboard

---

## Troubleshooting

### "Invalid redirect URI" error
- Ensure redirect URI in `.env` matches exactly what's configured in developer portal
- Check for trailing slashes (should not have them)
- Verify protocol (http vs https)

### "Invalid client" error
- Double-check client ID and secret
- Ensure no extra whitespace in `.env`
- Verify credentials are for correct environment

### "Insufficient permissions" error
- Request required scopes in developer portal
- Some scopes require app review
- Re-authenticate after adding new scopes

### Token expired
- Use the "Refresh Token" button in UI
- Check if platform provides refresh tokens
- Some platforms require re-authentication

---

## Platform-Specific Notes

### Facebook/Instagram
- Requires business verification for production
- Pages must grant permissions to your app
- Instagram requires business/creator account

### LinkedIn
- "Share on LinkedIn" access requires application review
- Personal profiles and company pages use different APIs

### YouTube
- Video uploads count against daily quota
- Quota increases require application
- Thumbnails and metadata have specific requirements

### TikTok
- Video upload requires app review
- Strict content guidelines
- Limited to business accounts in some regions

### X (Twitter)
- Free tier has significant limitations
- API access is paid for most use cases
- Rate limits are strictly enforced

---

## Support

For platform-specific issues:
- **Meta:** [Meta Developer Community](https://developers.facebook.com/community/)
- **LinkedIn:** [LinkedIn Developer Forums](https://www.linkedin.com/help/linkedin/answer/a1340614)
- **Google:** [Google API Support](https://developers.google.com/youtube/v3/support)
- **TikTok:** [TikTok Developer Support](https://developers.tiktok.com/support)
- **X:** [Twitter Developer Forums](https://twittercommunity.com/c/api/7)
