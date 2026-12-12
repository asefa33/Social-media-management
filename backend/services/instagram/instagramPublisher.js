const mongoose = require("mongoose");
const axios = require("axios");
const Post = require("../../models/Post");
const SocialAccount = require("../../models/SocialAccount");
const PublishAttempt = require("../../models/PublishAttempt");
const Media = require("../../models/Media");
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
const INSTAGRAM_MAX_CAPTION_LENGTH = 2200; // Instagram allows up to 2,200 characters

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Classify errors from Instagram API
 */
const classifySendError = (error) => {
  const response = error?.response;
  const errorData = response?.data?.error;
  const code = errorData?.code;
  const subcode = errorData?.error_subcode;
  const type = errorData?.type;
  const httpStatus = response?.status;

  // Rate limiting
  if (code === 4 || code === 17 || code === 32 || type === "OAuthRateLimitException") {
    return {
      kind: "retryable",
      category: "rate_limited",
      retryAfterMs: 5000,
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
  if (code === 190 || subcode === 463 || subcode === 467) {
    return {
      kind: "permanent",
      category: "token_expired",
      retryAfterMs: 0,
    };
  }

  // Permission issues
  if (code === 200 || code === 10 || type === "OAuthPermissionException") {
    return {
      kind: "permanent",
      category: "forbidden",
      retryAfterMs: 0,
    };
  }

  // Invalid parameters
  if (code === 100 || type === "OAuthInvalidParameterException") {
    return {
      kind: "permanent",
      category: "invalid_request",
      retryAfterMs: 0,
    };
  }

  // Media-specific errors
  if (code === 352 || code === 368) {
    return {
      kind: "permanent",
      category: "media_error",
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
    category: "instagram_error",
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
    case "media_required":
    case "media_error":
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
const markPostPublished = async ({ postId, companyId, instagramMediaId, igUserId, post }) => {
  await Post.updateOne(
    { _id: postId, companyId, status: "publishing" },
    {
      $set: {
        status: "published",
        publishedAt: new Date(),
        instagramMediaId: instagramMediaId || "",
        instagramUserId: igUserId || "",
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
      "Instagram"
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
      "Instagram",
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
    metadata: { platform: "instagram", status: errorCategory, trigger },
  });
};

/**
 * Main function to publish post to Instagram
 * Instagram requires a 2-step process: Create container → Publish container
 */
const publishPostToInstagram = async ({
  postId,
  companyId,
  trigger = "manual",
  actorUserId,
  accountId, // Specific Instagram account to publish to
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
      metadata: { platform: "instagram", status: existing.status || "unknown", trigger },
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
      platform: "instagram",
    });
  } catch {
    attempt = null;
  }

  // Find active Instagram connection
  const query = {
    companyId,
    platform: "instagram",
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
        errorMessage: "No active Instagram connection",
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
      message: "Instagram account is not connected for this company",
    };
  }

  const caption = String(post.content || "").trim();

  // Instagram requires media - cannot post text-only
  const hasMedia = post.attachments && post.attachments.length > 0;
  if (!hasMedia) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "media_required",
        errorMessage: "Instagram requires at least one image or video",
        actorUserId,
        trigger,
      });
    } else {
      await revertPostStatus({
        postId: post._id,
        companyId,
        previousStatus,
        errorCategory: "media_required",
      });
    }

    return {
      ok: false,
      code: "media_required",
      httpStatus: 400,
      message: "Instagram requires at least one image or video",
    };
  }

  if (caption.length > INSTAGRAM_MAX_CAPTION_LENGTH) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "content_too_long",
        errorMessage: "Post caption exceeds Instagram limit",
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
      message: "Post caption exceeds the Instagram caption length limit",
    };
  }

  const igUserId = connection.platformAccountId;
  const accessToken = connection.accessToken;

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
      // Instagram 2-step publishing process
      // Step 1: Create media container
      // TODO: Handle actual media URLs from Media model
      // For now, this is a placeholder - requires media upload implementation

      const firstMedia = post.attachments[0];

      // This would need actual media URL from Media model
      const mediaUrl = firstMedia.url || "";

      if (!mediaUrl) {
        throw new Error("Media URL not available");
      }

      // Create container
      const containerPayload = {
        image_url: mediaUrl, // For images
        caption: caption || "",
        access_token: accessToken,
      };

      const containerResponse = await axios.post(
        `https://graph.facebook.com/v18.0/${igUserId}/media`,
        containerPayload,
        {
          timeout: 30000,
        }
      );

      const containerId = containerResponse.data.id;

      // Step 2: Publish the container
      const publishResponse = await axios.post(
        `https://graph.facebook.com/v18.0/${igUserId}/media_publish`,
        {
          creation_id: containerId,
          access_token: accessToken,
        },
        {
          timeout: 30000,
        }
      );

      const instagramMediaId = publishResponse?.data?.id || null;

      if (attempt) {
        await updateAttempt(attempt._id, {
          status: "sent",
          instagramMediaId: instagramMediaId || undefined,
        });
      }

      await markPostPublished({
        postId: post._id,
        companyId,
        instagramMediaId,
        igUserId,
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
        metadata: { platform: "instagram", status: "published", trigger, instagramMediaId },
      });

      return {
        ok: true,
        code: "published",
        httpStatus: 200,
        instagramMediaId,
        postId: String(post._id),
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
          metadata: { platform: "instagram", status: "uncertain_delivery", trigger },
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
            errorMessage: error?.response?.data?.error?.message || "Instagram rejected the post",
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
          metadata: { platform: "instagram", status: classification.category, trigger },
        });

        return {
          ok: false,
          code: "publish_failed",
          httpStatus: httpStatusForPublishError(classification.category),
          message: error?.response?.data?.error?.message || "Instagram publishing failed",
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
          errorMessage: "Instagram publishing failed after retries",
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
        metadata: { platform: "instagram", status: classification.category, trigger },
      });

      return {
        ok: false,
        code: "publish_failed",
        httpStatus: httpStatusForPublishError(classification.category),
        message: "Instagram publishing failed after retries",
        errorCategory: classification.category,
      };
    }
  }

  return {
    ok: false,
    code: "publish_failed",
    httpStatus: 502,
    message: "Instagram publishing failed",
  };
};

module.exports = {
  publishPostToInstagram,
  classifySendError,
  MAX_SEND_ATTEMPTS,
  INSTAGRAM_MAX_CAPTION_LENGTH,
};
