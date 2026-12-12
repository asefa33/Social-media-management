const mongoose = require("mongoose");
const axios = require("axios");
const Post = require("../../models/Post");
const SocialAccount = require("../../models/SocialAccount");
const PublishAttempt = require("../../models/PublishAttempt");
const {
  recordAuditLog,
  recordSecurityEvent,
} = require("../securityService");
const {
  notifyPostPublished,
  notifyPostFailed,
} = require("../notificationService");

const MAX_SEND_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 500;
const MAX_RETRY_AFTER_MS = 60000;
const TIKTOK_MAX_CAPTION_LENGTH = 2200; // TikTok allows up to 2,200 characters

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Classify errors from TikTok API
 */
const classifySendError = (error) => {
  const response = error?.response;
  const errorData = response?.data?.error;
  const code = errorData?.code;
  const httpStatus = response?.status;

  // Rate limiting
  if (httpStatus === 429 || code === "rate_limit_exceed") {
    return {
      kind: "retryable",
      category: "rate_limited",
      retryAfterMs: 10000,
    };
  }

  // Server errors - retryable
  if (httpStatus >= 500) {
    return {
      kind: "retryable",
      category: "unavailable",
      retryAfterMs: 0,
    };
  }

  // Invalid OAuth access token
  if (httpStatus === 401 || code === "access_token_invalid") {
    return {
      kind: "permanent",
      category: "token_expired",
      retryAfterMs: 0,
    };
  }

  // Permission issues
  if (httpStatus === 403 || code === "permission_denied") {
    return {
      kind: "permanent",
      category: "forbidden",
      retryAfterMs: 0,
    };
  }

  // Invalid parameters
  if (httpStatus === 400 || code === "invalid_params") {
    return {
      kind: "permanent",
      category: "invalid_request",
      retryAfterMs: 0,
    };
  }

  // Not found
  if (httpStatus === 404) {
    return {
      kind: "permanent",
      category: "not_found",
      retryAfterMs: 0,
    };
  }

  // Network/timeout errors
  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT" || error.code === "ENOTFOUND") {
    return {
      kind: "uncertain",
      category: "network_error",
      retryAfterMs: 0,
    };
  }

  // Default to permanent failure
  return {
    kind: "permanent",
    category: "tiktok_error",
    retryAfterMs: 0,
  };
};

/**
 * Map error category to HTTP status
 */
const httpStatusForPublishError = (category) => {
  switch (category) {
    case "invalid_request":
    case "empty_content":
    case "content_too_long":
    case "video_required":
      return 400;
    case "token_expired":
    case "forbidden":
      return 403;
    case "not_found":
      return 404;
    case "rate_limited":
      return 429;
    case "no_connection":
      return 503;
    default:
      return 502;
  }
};

/**
 * Record publishing events for security and audit
 */
const recordPublishEvent = ({
  actorUserId,
  companyId,
  type,
  severity,
  outcome,
  action,
  resourceId,
  metadata = {},
}) => {
  recordSecurityEvent({
    type,
    severity,
    outcome,
    actorUserId,
    companyId,
    action,
    resourceType: "post",
    resourceId,
    metadata,
  });

  recordAuditLog({
    action,
    resourceType: "post",
    resourceId,
    companyId,
    outcome: outcome === "denied" ? "denied" : outcome === "failure" ? "failure" : "success",
    actorUserId,
    metadata,
  });
};

/**
 * Transition post from scheduled/approved to publishing
 */
const transitionToPublishing = async ({ postId, companyId, now }) => {
  const scheduled = await Post.findOneAndUpdate(
    {
      _id: postId,
      companyId,
      status: "scheduled",
      scheduledAt: { $lte: now },
    },
    {
      $set: { status: "publishing", publishingStartedAt: now },
      $inc: { publishAttempts: 1 },
    },
    { new: true }
  ).lean();

  if (scheduled) {
    return { post: scheduled, previousStatus: "scheduled" };
  }

  const approved = await Post.findOneAndUpdate(
    {
      _id: postId,
      companyId,
      status: "approved",
    },
    {
      $set: { status: "publishing", publishingStartedAt: now },
      $inc: { publishAttempts: 1 },
    },
    { new: true }
  ).lean();

  if (approved) {
    return { post: approved, previousStatus: "approved" };
  }

  return null;
};

/**
 * Revert post status on failure
 */
const revertPostStatus = async ({
  postId,
  companyId,
  previousStatus,
  errorCategory,
}) => {
  await Post.updateOne(
    { _id: postId, companyId, status: "publishing" },
    {
      $set: {
        status: previousStatus,
        lastPublishError: errorCategory || "",
        publishingStartedAt: null,
      },
    }
  );
};

/**
 * Mark post as uncertain delivery
 */
const markPostUncertain = async ({ postId, companyId, errorCategory }) => {
  await Post.updateOne(
    { _id: postId, companyId, status: "publishing" },
    {
      $set: {
        status: "publish_failed",
        lastPublishError: errorCategory || "uncertain_delivery",
        publishingStartedAt: null,
      },
    }
  );
};

/**
 * Mark post as successfully published
 */
const markPostPublished = async ({ postId, companyId, tiktokVideoId, post }) => {
  await Post.updateOne(
    { _id: postId, companyId, status: "publishing" },
    {
      $set: {
        status: "published",
        publishedAt: new Date(),
        tiktokVideoId: tiktokVideoId || "",
        lastPublishError: "",
        publishingStartedAt: null,
      },
    }
  );

  // Send notification to post creator
  if (post?.createdBy) {
    await notifyPostPublished(
      post.createdBy,
      companyId,
      post,
      "TikTok"
    );
  }
};

/**
 * Update publish attempt record
 */
const updateAttempt = async (attemptId, fields) => {
  try {
    await PublishAttempt.updateOne(
      { _id: attemptId, status: "pending" },
      { $set: fields }
    );
  } catch {
    // Attempt bookkeeping must never break the publishing flow.
  }
};

/**
 * Refresh the publishing lease
 */
const refreshPublishingLease = async ({ postId, companyId }) => {
  const result = await Post.updateOne(
    { _id: postId, companyId, status: "publishing" },
    { $set: { publishingStartedAt: new Date() } }
  );

  return result.modifiedCount === 1;
};

/**
 * Handle failure before sending
 */
const failBeforeSend = async ({
  attempt,
  post,
  previousStatus,
  errorCategory,
  errorMessage,
  actorUserId,
  trigger,
}) => {
  await updateAttempt(attempt._id, {
    status: "failed",
    errorCategory,
    errorMessage: errorMessage || "",
  });
  await revertPostStatus({
    postId: post._id,
    companyId: post.companyId,
    previousStatus,
    errorCategory,
  });

  // Send failure notification to post creator
  if (post.createdBy) {
    await notifyPostFailed(
      post.createdBy,
      post.companyId,
      post,
      "TikTok",
      errorMessage || errorCategory
    );
  }

  recordPublishEvent({
    actorUserId,
    companyId: post.companyId,
    type: "post.publish.failed",
    severity: "medium",
    outcome: "failure",
    action: "post.publish",
    resourceId: String(post._id),
    metadata: { platform: "tiktok", status: errorCategory, trigger },
  });
};

/**
 * Main function to publish video to TikTok
 * TikTok requires multi-step process: Initialize → Upload → Publish
 * NOTE: This is a simplified implementation
 */
const publishPostToTikTok = async ({
  postId,
  companyId,
  trigger = "manual",
  actorUserId,
  accountId, // Specific TikTok account to publish to
}) => {
  if (
    !mongoose.isValidObjectId(postId) ||
    !mongoose.isValidObjectId(companyId)
  ) {
    return {
      ok: false,
      code: "not_found",
      httpStatus: 404,
      message: "Post not found",
    };
  }

  const now = new Date();
  const transitioned = await transitionToPublishing({
    postId,
    companyId,
    now,
  });

  if (!transitioned) {
    const existing = await Post.findOne({
      _id: postId,
      companyId,
    })
      .select("status scheduledAt")
      .lean();

    if (!existing) {
      return {
        ok: false,
        code: "not_found",
        httpStatus: 404,
        message: "Post not found",
      };
    }

    recordPublishEvent({
      actorUserId,
      companyId,
      type: "post.publish.denied",
      severity: "low",
      outcome: "denied",
      action: "post.publish",
      resourceId: String(postId),
      metadata: { platform: "tiktok", status: existing.status || "unknown", trigger },
    });

    return {
      ok: false,
      code: "conflict",
      httpStatus: 409,
      message:
        "Post is not eligible for publishing or is already being published",
      postStatus: existing.status,
    };
  }

  const { post, previousStatus } = transitioned;
  const attemptNumber = post.publishAttempts || 1;

  let attempt;
  try {
    attempt = await PublishAttempt.create({
      postId: post._id,
      companyId,
      attempt: attemptNumber,
      trigger,
      status: "pending",
      previousStatus,
      platform: "tiktok",
    });
  } catch {
    attempt = null;
  }

  // Find active TikTok connection
  const query = {
    companyId,
    platform: "tiktok",
    status: "connected",
  };

  if (accountId) {
    query._id = accountId;
  }

  const connection = await SocialAccount.findOne(query).select("+accessToken").lean();

  if (!connection || !connection.platformAccountId || !connection.accessToken) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "no_connection",
        errorMessage: "No active TikTok connection",
        actorUserId,
        trigger,
      });
    } else {
      await revertPostStatus({
        postId: post._id,
        companyId,
        previousStatus,
        errorCategory: "no_connection",
      });
    }

    return {
      ok: false,
      code: "no_connection",
      httpStatus: 409,
      message: "TikTok account is not connected for this company",
    };
  }

  // TikTok requires video
  const hasVideo = post.attachments && post.attachments.some(att => att.mediaType === "video");
  if (!hasVideo) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "video_required",
        errorMessage: "TikTok requires a video file",
        actorUserId,
        trigger,
      });
    } else {
      await revertPostStatus({
        postId: post._id,
        companyId,
        previousStatus,
        errorCategory: "video_required",
      });
    }

    return {
      ok: false,
      code: "video_required",
      httpStatus: 400,
      message: "TikTok requires a video file",
    };
  }

  const caption = String(post.content || "").trim();

  if (caption.length > TIKTOK_MAX_CAPTION_LENGTH) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "content_too_long",
        errorMessage: "Caption exceeds TikTok limit",
        actorUserId,
        trigger,
      });
    } else {
      await revertPostStatus({
        postId: post._id,
        companyId,
        previousStatus,
        errorCategory: "content_too_long",
      });
    }

    return {
      ok: false,
      code: "content_too_long",
      httpStatus: 400,
      message: "Caption exceeds the TikTok caption length limit",
    };
  }

  const accessToken = connection.accessToken;
  const openId = connection.platformAccountId; // TikTok uses open_id

  // Get video attachment
  const videoAttachment = post.attachments?.find(att => att.mediaType === "video");
  if (!videoAttachment || !videoAttachment.url) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "video_required",
        errorMessage: "Video file URL not available",
        actorUserId,
        trigger,
      });
    } else {
      await revertPostStatus({
        postId: post._id,
        companyId,
        previousStatus,
        errorCategory: "video_required",
      });
    }

    return {
      ok: false,
      code: "video_required",
      httpStatus: 400,
      message: "Video file URL not available",
    };
  }

  // Publishing loop with retries
  for (let sendIndex = 0; sendIndex < MAX_SEND_ATTEMPTS; sendIndex += 1) {
    const leaseRefresh = await refreshPublishingLease({
      postId: post._id,
      companyId,
    });

    if (!leaseRefresh) {
      return {
        ok: false,
        code: "lease_lost",
        httpStatus: 409,
        message: "Publishing ownership was lost before send",
      };
    }

    try {
      // TikTok Content Posting API Process
      // Step 1: Initialize video upload
      const initPayload = {
        post_info: {
          title: caption || title || "Untitled",
          privacy_level: "PUBLIC_TO_EVERYONE", // Options: PUBLIC_TO_EVERYONE, MUTUAL_FOLLOW_FRIENDS, SELF_ONLY
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false,
          video_cover_timestamp_ms: 1000, // Cover image at 1 second
        },
        source_info: {
          source: "PULL_FROM_URL",
          video_url: videoAttachment.url,
        },
      };

      const initResponse = await axios.post(
        "https://open.tiktokapis.com/v2/post/publish/video/init/",
        initPayload,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json; charset=UTF-8",
          },
          params: {
            open_id: openId,
          },
          timeout: 30000,
        }
      );

      const publishId = initResponse?.data?.data?.publish_id;

      if (!publishId) {
        throw new Error("Failed to get publish ID from TikTok");
      }

      // Step 2: Check status (TikTok processes asynchronously)
      // Poll for completion
      let statusCheckAttempts = 0;
      const maxStatusChecks = 20; // Check up to 20 times (10 minutes)
      let videoPublished = false;
      let tiktokVideoId = null;

      while (statusCheckAttempts < maxStatusChecks && !videoPublished) {
        await sleep(30000); // Wait 30 seconds between checks

        const statusResponse = await axios.post(
          "https://open.tiktokapis.com/v2/post/publish/status/fetch/",
          {
            publish_id: publishId,
          },
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json; charset=UTF-8",
            },
            timeout: 30000,
          }
        );

        const status = statusResponse?.data?.data?.status;
        const failReason = statusResponse?.data?.data?.fail_reason;

        if (status === "PUBLISH_COMPLETE") {
          videoPublished = true;
          // TikTok doesn't return video ID in some regions
          tiktokVideoId = publishId; // Use publish_id as reference
        } else if (status === "FAILED") {
          throw new Error(`TikTok video processing failed: ${failReason || "Unknown reason"}`);
        } else if (status === "PROCESSING_UPLOAD" || status === "PROCESSING_DOWNLOAD" || status === "SENDING_TO_USER_INBOX") {
          // Still processing, continue loop
          statusCheckAttempts++;
        } else {
          // Unknown status
          throw new Error(`Unknown TikTok processing status: ${status}`);
        }
      }

      if (!videoPublished) {
        // Timeout waiting for processing
        throw new Error("TikTok video processing timeout - video may still be processing");
      }

      if (attempt) {
        await updateAttempt(attempt._id, {
          status: "sent",
          tiktokVideoId: tiktokVideoId || undefined,
        });
      }

      await markPostPublished({
        postId: post._id,
        companyId,
        tiktokVideoId,
        post,
      });

      recordPublishEvent({
        actorUserId,
        companyId,
        type: "post.publish.published",
        severity: "low",
        outcome: "success",
        action: "post.publish",
        resourceId: String(post._id),
        metadata: { platform: "tiktok", status: "published", trigger, tiktokVideoId },
      });

      return {
        ok: true,
        code: "published",
        httpStatus: 200,
        tiktokVideoId,
        postId: String(post._id),
        message: "Video uploaded successfully to TikTok",
      };
    } catch (error) {
      const classification = classifySendError(error);

      if (classification.kind === "uncertain") {
        if (attempt) {
          await updateAttempt(attempt._id, {
            status: "uncertain",
            errorCategory: classification.category,
            errorMessage: "Delivery outcome uncertain",
          });
        }

        await markPostUncertain({
          postId: post._id,
          companyId,
          errorCategory: "uncertain_delivery",
        });

        recordPublishEvent({
          actorUserId,
          companyId,
          type: "post.publish.uncertain",
          severity: "high",
          outcome: "failure",
          action: "post.publish",
          resourceId: String(post._id),
          metadata: { platform: "tiktok", status: "uncertain_delivery", trigger },
        });

        return {
          ok: false,
          code: "uncertain",
          httpStatus: 502,
          message:
            "Publishing outcome is uncertain and requires manual reconciliation",
        };
      }

      if (classification.kind === "permanent") {
        if (attempt) {
          await updateAttempt(attempt._id, {
            status: "failed",
            errorCategory: classification.category,
            errorMessage: error?.response?.data?.error?.message || "TikTok rejected the video",
          });
        }

        await revertPostStatus({
          postId: post._id,
          companyId,
          previousStatus,
          errorCategory: classification.category,
        });

        recordPublishEvent({
          actorUserId,
          companyId,
          type: "post.publish.failed",
          severity: "medium",
          outcome: "failure",
          action: "post.publish",
          resourceId: String(post._id),
          metadata: { platform: "tiktok", status: classification.category, trigger },
        });

        return {
          ok: false,
          code: "publish_failed",
          httpStatus: httpStatusForPublishError(classification.category),
          message: error?.response?.data?.error?.message || error.message || "TikTok publishing failed",
          errorCategory: classification.category,
        };
      }

      // Retryable error
      if (sendIndex < MAX_SEND_ATTEMPTS - 1) {
        const delay =
          classification.retryAfterMs ||
          RETRY_BASE_DELAY_MS * (sendIndex + 1);
        await sleep(delay);
        continue;
      }

      // Max retries exceeded
      if (attempt) {
        await updateAttempt(attempt._id, {
          status: "failed",
          errorCategory: classification.category,
          errorMessage: "TikTok publishing failed after retries",
        });
      }

      await revertPostStatus({
        postId: post._id,
        companyId,
        previousStatus,
        errorCategory: classification.category,
      });

      recordPublishEvent({
        actorUserId,
        companyId,
        type: "post.publish.failed",
        severity: "medium",
        outcome: "failure",
        action: "post.publish",
        resourceId: String(post._id),
        metadata: { platform: "tiktok", status: classification.category, trigger },
      });

      return {
        ok: false,
        code: "publish_failed",
        httpStatus: httpStatusForPublishError(classification.category),
        message: "TikTok publishing failed after retries",
        errorCategory: classification.category,
      };
    }
  }

  return {
    ok: false,
    code: "publish_failed",
    httpStatus: 502,
    message: "TikTok publishing failed",
  };
};

module.exports = {
  publishPostToTikTok,
  classifySendError,
  MAX_SEND_ATTEMPTS,
  TIKTOK_MAX_CAPTION_LENGTH,
};




