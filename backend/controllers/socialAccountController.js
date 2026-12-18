const SocialAccount = require('../models/SocialAccount');
const CompanyMember = require('../models/CompanyMember');
const mongoose = require('mongoose');
const { hasCompanyPermission } = require('../middleware/requireCompanyPermission');
const { encryptToken, decryptToken } = require('../utils/tokenEncryption');
const metaOAuthService = require('../services/oauth/metaOAuthService');
const linkedinOAuthService = require('../services/oauth/linkedinOAuthService');
const youtubeOAuthService = require('../services/oauth/youtubeOAuthService');
const tiktokOAuthService = require('../services/oauth/tiktokOAuthService');
const twitterOAuthService = require('../services/oauth/twitterOAuthService');


// Map platform names to their OAuth services
const oauthServices = {
  facebook: metaOAuthService,
  instagram: metaOAuthService,
  linkedin: linkedinOAuthService,
  youtube: youtubeOAuthService,
  tiktok: tiktokOAuthService,
  twitter: twitterOAuthService
};
const authorizeCompanyPermission = async (req, res, companyId, permission) => {
  if (!companyId) {
    res.status(400).json({
      success: false,
      message: 'Company ID is required'
    });
    return false;
  }

  const membership = await CompanyMember.findOne({
    companyId,
    userId: req.user._id
  });

  if (!membership || !hasCompanyPermission(membership, permission)) {
    res.status(403).json({
      success: false,
      message: 'You do not have permission to perform this action'
    });
    return false;
  }

  return true;
};

const redirectToOAuthCallback = (res, params = {}) => {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const query = new URLSearchParams(
    Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== null)
    )
  );
  return res.redirect(`${clientUrl}/oauth-callback?${query.toString()}`);
};

/**
 * Get all social accounts for the current company
 * GET /api/social-accounts?companyId=xxx
 */
exports.getAccounts = async (req, res) => {
  try {
    const { companyId } = req.query;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: 'Company ID is required'
      });
    }

    // Verify company-level view permission
    const authorized = await authorizeCompanyPermission(
      req,
      res,
      companyId,
      'social_accounts.view'
    );
    if (!authorized) return;

    const accounts = await SocialAccount.find({ companyId, deletedAt: null })
      .select('-accessToken -refreshToken') // Never expose tokens
      .sort({ connectedAt: -1 });

    res.json({
      success: true,
      accounts
    });
  } catch (error) {
    console.error('Error fetching social accounts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch social accounts'
    });
  }
};

/**
 * Get OAuth authorization URL for a platform
 * POST /api/social-accounts/:platform/auth-url
 */
exports.getAuthUrl = async (req, res) => {
  try {
    const { platform } = req.params;
    const { accountIdentifier, companyId } = req.body || {};

    if (!mongoose.isValidObjectId(companyId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid company ID is required'
      });
    }

    // Verify company-level connect permission
    const authorized = await authorizeCompanyPermission(
      req,
      res,
      companyId,
      'social_accounts.connect'
    );
    if (!authorized) return;

    // Validate platform
    if (!oauthServices[platform]) {
      return res.status(400).json({
        success: false,
        message: `Unsupported platform: ${platform}`
      });
    }

    const service = oauthServices[platform];

    // OAuth services take the initiating user first and company second. Meta also
    // needs the platform because Facebook and Instagram share one service.
    const authResult = platform === 'facebook' || platform === 'instagram'
      ? await service.getAuthUrl(req.user._id, companyId, platform)
      : await service.getAuthUrl(req.user._id, companyId);
    const authUrl = typeof authResult === 'string'
      ? authResult
      : authResult?.url || authResult?.authUrl;

    if (typeof authUrl !== 'string') {
      throw new Error('OAuth provider did not return an authorization URL');
    }

    const parsedAuthUrl = new URL(authUrl);
    if (parsedAuthUrl.protocol !== 'https:') {
      throw new Error('OAuth provider returned an invalid authorization URL');
    }
    const state = typeof authResult === 'object' && authResult
      ? authResult.state || parsedAuthUrl.searchParams.get('state')
      : parsedAuthUrl.searchParams.get('state');
    if (!state) {
      throw new Error('OAuth provider did not return a state value');
    }

    res.json({
      success: true,
      authUrl,
      state
    });
  } catch (error) {
    console.error(`Error generating ${req.params.platform} auth URL:`, error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate authorization URL'
    });
  }
};

/**
 * Handle OAuth callback
 * GET /api/social-accounts/:platform/callback
 */
exports.handleCallback = async (req, res) => {
  try {
    const { platform } = req.params;
    const { code, state, error, error_description } = req.query;

    // Check for OAuth errors
    if (error) {
      console.error(`OAuth error for ${platform}:`, error, error_description);
      return redirectToOAuthCallback(res, {
        error: error_description || error,
        platform,
      });
    }

    // Validate required parameters
    if (!code || !state) {
      return redirectToOAuthCallback(res, {
        error: 'Missing authorization code or state',
        platform,
      });
    }

    // Validate platform
    if (!oauthServices[platform]) {
      return redirectToOAuthCallback(res, {
        error: `Unsupported platform: ${platform}`,
        platform,
      });
    }

    const service = oauthServices[platform];

    // Exchange code for tokens and save account
    const result = await service.handleCallback(code, state, platform);

    if (!result.success || !mongoose.isValidObjectId(result.companyId)) {
      return redirectToOAuthCallback(res, {
        error: result.message || 'Authorization did not include a valid company workspace',
        platform,
        ...(result.companyId ? { companyId: result.companyId } : {}),
      });
    }

    return redirectToOAuthCallback(res, {
      success: platform,
      account: result.accountName || 'connected',
      companyId: result.companyId,
    });
  } catch (error) {
    console.error(`Error handling ${req.params.platform} callback:`, error);
    return redirectToOAuthCallback(res, {
      error: 'Authentication failed. Please try again.',
      platform: req.params.platform,
    });
  }
};

/**
 * Disconnect a social account
 * POST /api/social-accounts/:accountId/disconnect
 *
 * Revokes the stored credentials and pauses publishing while keeping the
 * account record so it can be reconnected later.
 */
exports.disconnectAccount = async (req, res) => {
  try {
    const { accountId } = req.params;

    const account = await SocialAccount.findOne({
      _id: accountId,
      deletedAt: null,
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: 'Social account not found'
      });
    }

    // Verify company-level disconnect permission
    const authorized = await authorizeCompanyPermission(
      req,
      res,
      account.companyId,
      'social_accounts.disconnect'
    );
    if (!authorized) return;

    const disconnectedAt = new Date();

    await SocialAccount.updateOne(
      { _id: account._id, deletedAt: null },
      {
        $set: {
          status: 'disconnected',
          isActive: false,
          disconnectedAt,
        },
        $unset: { accessToken: '', refreshToken: '' },
      }
    );

    res.json({
      success: true,
      message: `${account.platform} account disconnected successfully`,
      account: {
        _id: account._id,
        platform: account.platform,
        status: 'disconnected',
        isActive: false,
        disconnectedAt,
      }
    });
  } catch (error) {
    console.error('Error disconnecting social account:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to disconnect account'
    });
  }
};

/**
 * Delete a social account
 * DELETE /api/social-accounts/:accountId
 *
 * Soft-deletes the account: credentials are cleared, the record is hidden
 * from every company view, and the platform unique key is released so the
 * same account can be connected again later.
 */
exports.deleteAccount = async (req, res) => {
  try {
    const { accountId } = req.params;

    const account = await SocialAccount.findOne({
      _id: accountId,
      deletedAt: null,
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: 'Social account not found'
      });
    }

    // Verify company-level disconnect permission
    const authorized = await authorizeCompanyPermission(
      req,
      res,
      account.companyId,
      'social_accounts.disconnect'
    );
    if (!authorized) return;

    const deletedAt = new Date();

    const result = await SocialAccount.updateOne(
      { _id: account._id, deletedAt: null },
      {
        $set: {
          deletedAt,
          deletedBy: req.user._id,
          status: 'revoked',
          isActive: false,
          // Release the compound unique key without dropping the index.
          platformAccountId: `deleted-${account._id}-${deletedAt.getTime()}`,
        },
        $unset: { accessToken: '', refreshToken: '' },
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Social account not found'
      });
    }

    res.json({
      success: true,
      message: `${account.platform} account deleted successfully`
    });
  } catch (error) {
    console.error('Error deleting social account:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete account'
    });
  }
};

/**
 * Toggle account active status
 * PATCH /api/social-accounts/:accountId/toggle-active
 */
exports.toggleActive = async (req, res) => {
  try {
    const { accountId } = req.params;
    const { isActive } = req.body;
    const userId = req.user._id;

    const account = await SocialAccount.findOne({
      _id: accountId,
      deletedAt: null,
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: 'Social account not found'
      });
    }

    // Verify company-level manage permission
    const authorized = await authorizeCompanyPermission(
      req,
      res,
      account.companyId,
      'social_accounts.manage'
    );
    if (!authorized) return;

    account.isActive = isActive;
    await account.save();

    res.json({
      success: true,
      message: `Account ${isActive ? 'activated' : 'deactivated'} successfully`,
      account: {
        _id: account._id,
        isActive: account.isActive,
      }
    });
  } catch (error) {
    console.error('Error toggling account status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update account status'
    });
  }
};

/**
 * Update account details
 * PATCH /api/social-accounts/:accountId
 */
exports.updateAccount = async (req, res) => {
  try {
    const { accountId } = req.params;
    const { accountName, isActive } = req.body;
    const userId = req.user._id;

    const account = await SocialAccount.findOne({
      _id: accountId,
      deletedAt: null,
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: 'Social account not found'
      });
    }

    // Verify company-level manage permission
    const authorized = await authorizeCompanyPermission(
      req,
      res,
      account.companyId,
      'social_accounts.manage'
    );
    if (!authorized) return;

    // Update fields
    if (accountName !== undefined) account.accountName = accountName;
    if (isActive !== undefined) account.isActive = isActive;

    await account.save();

    res.json({
      success: true,
      message: 'Account updated successfully',
      account: {
        _id: account._id,
        accountName: account.accountName,
        isActive: account.isActive,
      }
    });
  } catch (error) {
    console.error('Error updating account:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update account'
    });
  }
};

/**
 * Refresh account token (for platforms that support refresh)
 * POST /api/social-accounts/:accountId/refresh
 */
exports.refreshToken = async (req, res) => {
  try {
    const { accountId } = req.params;

    const account = await SocialAccount.findOne({
      _id: accountId,
      deletedAt: null,
    }).select(
      '+accessToken +refreshToken'
    );

    if (!account) {
      return res.status(404).json({
        success: false,
        message: 'Social account not found'
      });
    }

    const authorized = await authorizeCompanyPermission(
      req,
      res,
      account.companyId,
      'social_accounts.manage'
    );
    if (!authorized) return;

    if (!account.refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'This account does not support token refresh'
      });
    }

    const service = oauthServices[account.platform];

    if (!service || typeof service.refreshToken !== 'function') {
      return res.status(400).json({
        success: false,
        message: `Token refresh not supported for ${account.platform}`
      });
    }

    const refreshed = await service.refreshToken(
      decryptToken(account.refreshToken)
    );

    account.accessToken = encryptToken(refreshed.accessToken);

    if (refreshed.refreshToken) {
      account.refreshToken = encryptToken(refreshed.refreshToken);
    }

    account.tokenExpiresAt = new Date(
      Date.now() + (refreshed.expiresIn || 3600) * 1000
    );
    account.lastTokenRefreshAt = new Date();
    account.status = 'connected';

    await account.save();

    res.json({
      success: true,
      message: 'Token refreshed successfully'
    });
  } catch (error) {
    console.error('Error refreshing token:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to refresh token'
    });
  }
};

/**
 * Get account health status (token expiry, connection status)
 * GET /api/social-accounts/:accountId/health
 */
exports.getAccountHealth = async (req, res) => {
  try {
    const { accountId } = req.params;

    const account = await SocialAccount.findOne({
      _id: accountId,
      deletedAt: null,
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: 'Social account not found'
      });
    }

    const authorized = await authorizeCompanyPermission(
      req,
      res,
      account.companyId,
      'social_accounts.view'
    );
    if (!authorized) return;

    const now = new Date();
    const isExpired = account.tokenExpiresAt && account.tokenExpiresAt < now;
    const isExpiringSoon = account.tokenExpiresAt &&
      account.tokenExpiresAt < new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days

    res.json({
      success: true,
      health: {
        platform: account.platform,
        accountName: account.accountName,
        isActive: account.isActive,
        isExpired,
        isExpiringSoon,
        tokenExpiresAt: account.tokenExpiresAt,
        hasRefreshToken: !!account.refreshToken,
        lastUsedAt: account.lastUsedAt,
        connectedAt: account.connectedAt
      }
    });
  } catch (error) {
    console.error('Error checking account health:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check account health'
    });
  }
};




