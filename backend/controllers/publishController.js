const { publishPostToTelegram } = require("../services/telegram/telegramPublisher");
const { publishPostToFacebook } = require("../services/facebook/facebookPublisher");
const { publishPostToInstagram } = require("../services/instagram/instagramPublisher");
const { publishPostToLinkedIn } = require("../services/linkedin/linkedinPublisher");
const { publishPostToTwitter } = require("../services/twitter/twitterPublisher");
const { publishPostToYouTube } = require("../services/youtube/youtubePublisher");
const { publishPostToTikTok } = require("../services/tiktok/tiktokPublisher");
const Post = require("../models/Post");
const SocialAccount = require("../models/SocialAccount");
const mongoose = require("mongoose");

/**
 * Publish a post to one or multiple platforms
 * POST /api/publish/:postId
 */
exports.publishPost = async (req, res) => {
  try {
    const { postId } = req.params;
    const { platforms, accountIds } = req.body; // platforms: array of platform names, accountIds: map of platform -> accountId
    const userId = req.user.id;
    const companyId = req.company._id;

    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({
        ok: false,
        message: "Invalid post ID",
      });
    }

    // Fetch post to verify ownership and status
    const post = await Post.findOne({
      _id: postId,
      companyId,
    }).lean();

    if (!post) {
      return res.status(404).json({
        ok: false,
        message: "Post not found",
      });
    }

    // Determine which platforms to publish to
    let targetPlatforms = platforms || post.platforms || [];

    if (!Array.isArray(targetPlatforms) || targetPlatforms.length === 0) {
      return res.status(400).json({
        ok: false,
        message: "No platforms specified for publishing",
      });
    }

    // Normalize platform names
    targetPlatforms = targetPlatforms.map((p) => String(p).toLowerCase().trim());

    const results = {};
    const errors = [];

    // Publish to each platform
    for (const platform of targetPlatforms) {
      const accountId = accountIds && accountIds[platform] ? accountIds[platform] : null;

      let result;

      switch (platform) {
        case "telegram":
          result = await publishPostToTelegram({
            postId,
            companyId,
            trigger: "manual",
            actorUserId: userId,
          });
          break;

        case "facebook":
          result = await publishPostToFacebook({
            postId,
            companyId,
            trigger: "manual",
            actorUserId: userId,
            accountId,
          });
          break;

        case "instagram":
          result = await publishPostToInstagram({
            postId,
            companyId,
            trigger: "manual",
            actorUserId: userId,
            accountId,
          });
          break;

        case "linkedin":
          result = await publishPostToLinkedIn({
            postId,
            companyId,
            trigger: "manual",
            actorUserId: userId,
            accountId,
          });
          break;

        case "twitter":
          result = await publishPostToTwitter({
            postId,
            companyId,
            trigger: "manual",
            actorUserId: userId,
            accountId,
          });
          break;

        case "youtube":
          result = await publishPostToYouTube({
            postId,
            companyId,
            trigger: "manual",
            actorUserId: userId,
            accountId,
          });
          break;

        case "tiktok":
          result = await publishPostToTikTok({
            postId,
            companyId,
            trigger: "manual",
            actorUserId: userId,
            accountId,
          });
          break;

        default:
          result = {
            ok: false,
            code: "unsupported_platform",
            httpStatus: 400,
            message: `Platform "${platform}" is not supported`,
          };
      }

      results[platform] = result;

      if (!result.ok) {
        errors.push({
          platform,
          error: result.message || result.code,
        });
      }
    }

    // Determine overall success
    const successCount = Object.values(results).filter((r) => r.ok).length;
    const totalCount = targetPlatforms.length;

    if (successCount === totalCount) {
      return res.status(200).json({
        ok: true,
        message: `Post published successfully to ${successCount} platform(s)`,
        results,
      });
    } else if (successCount > 0) {
      return res.status(207).json({
        // 207 Multi-Status
        ok: false,
        message: `Post published to ${successCount}/${totalCount} platform(s)`,
        results,
        errors,
      });
    } else {
      return res.status(502).json({
        ok: false,
        message: "Failed to publish to all platforms",
        results,
        errors,
      });
    }
  } catch (error) {
    console.error("Publish error:", error);
    return res.status(500).json({
      ok: false,
      message: "Server error while publishing",
    });
  }
};

/**
 * Get available accounts for publishing
 * GET /api/publish/accounts
 */
exports.getPublishAccounts = async (req, res) => {
  try {
    const companyId = req.company._id;

    // Fetch all connected social accounts
    const accounts = await SocialAccount.find({
      companyId,
      status: "connected",
      deletedAt: null,
    })
      .select("-accessToken -refreshToken")
      .lean();

    // Group by platform
    const grouped = accounts.reduce((acc, account) => {
      const platform = account.platform;
      if (!acc[platform]) {
        acc[platform] = [];
      }
      acc[platform].push({
        id: account._id,
        accountName: account.accountName,
        username: account.username,
        accountId: account.platformAccountId,
        accountType: account.accountType,
        profileImage: account.profileImage,
        connectedAt: account.connectedAt,
      });
      return acc;
    }, {});

    return res.status(200).json({
      ok: true,
      accounts: grouped,
    });
  } catch (error) {
    console.error("Get publish accounts error:", error);
    return res.status(500).json({
      ok: false,
      message: "Server error while fetching accounts",
    });
  }
};

/**
 * Get publish history for a post
 * GET /api/publish/history/:postId
 */
exports.getPublishHistory = async (req, res) => {
  try {
    const { postId } = req.params;
    const companyId = req.company._id;

    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({
        ok: false,
        message: "Invalid post ID",
      });
    }

    const PublishAttempt = require("../models/PublishAttempt");

    const attempts = await PublishAttempt.find({
      postId,
      companyId,
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      ok: true,
      attempts,
    });
  } catch (error) {
    console.error("Get publish history error:", error);
    return res.status(500).json({
      ok: false,
      message: "Server error while fetching publish history",
    });
  }
};

/**
 * Republish a failed post
 * POST /api/publish/:postId/retry
 */
exports.retryPublish = async (req, res) => {
  try {
    const { postId } = req.params;
    const { platform } = req.body;
    const userId = req.user.id;
    const companyId = req.company._id;

    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({
        ok: false,
        message: "Invalid post ID",
      });
    }

    if (!platform) {
      return res.status(400).json({
        ok: false,
        message: "Platform is required",
      });
    }

    // Fetch post
    const post = await Post.findOne({
      _id: postId,
      companyId,
    }).lean();

    if (!post) {
      return res.status(404).json({
        ok: false,
        message: "Post not found",
      });
    }

    // Never reset published/other states: only a failed publish may be retried.
    if (post.status !== "publish_failed") {
      return res.status(409).json({
        ok: false,
        message: "Only posts that failed to publish can be retried",
      });
    }

    // Claim the retry atomically so two concurrent requests cannot both republish.
    const claimed = await Post.findOneAndUpdate(
      { _id: postId, companyId, status: "publish_failed" },
      { $set: { status: "approved", lastPublishError: "" } }
    );

    if (!claimed) {
      return res.status(409).json({
        ok: false,
        message: "Post is no longer eligible for a publish retry",
      });
    }

    // Call the publish endpoint internally
    return exports.publishPost(req, res);
  } catch (error) {
    console.error("Retry publish error:", error);
    return res.status(500).json({
      ok: false,
      message: "Server error while retrying publish",
    });
  }
};
