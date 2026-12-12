const express = require('express');
const router = express.Router();
const {
  getAccounts,
  getAuthUrl,
  handleCallback,
  disconnectAccount,
  deleteAccount,
  refreshToken,
  getAccountHealth,
  toggleActive,
  updateAccount,
} = require('../controllers/socialAccountController');
const authMiddleware = require('../middleware/authMiddleware');
const requireCompanyMembership = require('../middleware/requireCompanyMembership');

/**
 * @route   GET /api/social-accounts
 * @desc    Get all social accounts for current user's companies
 * @access  Private (Authenticated users)
 */
router.get('/', authMiddleware, getAccounts);

/**
 * @route   POST /api/social-accounts/:platform/auth-url
 * @desc    Get OAuth authorization URL for a platform
 * @access  Private (Authenticated users)
 * @params  platform: facebook | instagram | linkedin | youtube | tiktok | twitter
 * @body    accountIdentifier (optional): Account URL, username, or ID to connect
 */
router.post('/:platform/auth-url', authMiddleware, getAuthUrl);

/**
 * @route   GET /api/social-accounts/:platform/callback
 * @desc    Handle OAuth callback from platform
 * @access  Public (OAuth callback)
 * @note    This endpoint is called by the OAuth provider after user authorization
 */
router.get('/:platform/callback', handleCallback);

/**
 * @route   PATCH /api/social-accounts/:accountId/toggle-active
 * @desc    Toggle account active status
 * @access  Private (Authenticated users)
 */
router.patch('/:accountId/toggle-active', authMiddleware, toggleActive);

/**
 * @route   PATCH /api/social-accounts/:accountId
 * @desc    Update account details
 * @access  Private (Authenticated users)
 */
router.patch('/:accountId', authMiddleware, updateAccount);

/**
 * @route   POST /api/social-accounts/:accountId/disconnect
 * @desc    Disconnect an account and revoke stored credentials (record kept)
 * @access  Private (Authenticated users)
 */
router.post('/:accountId/disconnect', authMiddleware, disconnectAccount);

/**
 * @route   DELETE /api/social-accounts/:accountId
 * @desc    Delete (soft-delete) a social account
 * @access  Private (Authenticated users)
 */
router.delete('/:accountId', authMiddleware, deleteAccount);

/**
 * @route   POST /api/social-accounts/:accountId/refresh
 * @desc    Refresh account access token
 * @access  Private (Authenticated users)
 */
router.post('/:accountId/refresh', authMiddleware, refreshToken);

/**
 * @route   GET /api/social-accounts/:accountId/health
 * @desc    Get account connection health status
 * @access  Private (Authenticated users)
 */
router.get('/:accountId/health', authMiddleware, getAccountHealth);

module.exports = router;
