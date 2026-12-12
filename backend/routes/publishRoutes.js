const express = require("express");
const router = express.Router();
const {
  publishPost,
  getPublishAccounts,
  getPublishHistory,
  retryPublish,
} = require("../controllers/publishController");
const authMiddleware = require("../middleware/authMiddleware");
const requirePostCompanyMembership = require("../middleware/requirePostCompanyMembership");
const { requireCompanyPermission } = require("../middleware/requireCompanyPermission");

// All routes require authentication and membership in the post's company.
// Membership must run after route matching so req.params.postId is populated.
router.use(authMiddleware);

/**
 * @route   POST /api/publish/:postId
 * @desc    Publish a post to one or more platforms
 * @access  Private (requires company membership)
 */
router.post(
  "/:postId",
  requirePostCompanyMembership,
  requireCompanyPermission("posts.publish"),
  publishPost
);

/**
 * @route   POST /api/publish/:postId/retry
 * @desc    Retry publishing a failed post
 * @access  Private (requires company membership)
 */
router.post(
  "/:postId/retry",
  requirePostCompanyMembership,
  requireCompanyPermission("posts.publish"),
  retryPublish
);

/**
 * @route   GET /api/publish/accounts
 * @desc    Get available publishing accounts grouped by platform
 * @access  Private (requires company membership)
 */
router.get(
  "/accounts",
  requirePostCompanyMembership,
  requireCompanyPermission("social_accounts.view"),
  getPublishAccounts
);

/**
 * @route   GET /api/publish/history/:postId
 * @desc    Get publish attempt history for a post
 * @access  Private (requires company membership)
 */
router.get(
  "/history/:postId",
  requirePostCompanyMembership,
  requireCompanyPermission("posts.view"),
  getPublishHistory
);

module.exports = router;

