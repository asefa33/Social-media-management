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
const FACEBOOK_MAX_MESSAGE_LENGTH = 63206; // Facebook allows up to 63,206 characters

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Classify errors from Facebook API
 */
const classifySendError = (error) => {
  const response = error?.response;
  const errorData = response?.data?.error;
  const code = errorData?.code;
  const subcode = errorData?.error_subcode;
  const httpStatus = response?.status;

  // Rate limiting
  if (code === 4 || code === 17 || code === 32 || code === 613) {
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
  if (code === 200 || code === 10) {
    return {
      kind: "permanent",
      category: "forbidden",
      retryAfterMs: 0,
    };
  }

  // Invalid parameters
  if (code === 100) {
    return {
      kind: "permanent",
      category: "invalid_request",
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
    category: "facebook_error",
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
const markPostPublished = async ({ postId, companyId, facebookPostId, pageId, post }) => {
  await Post.updateOne(
    { _id: postId, companyId, status: "publishing" },
    {
      $set: {
        status: "published",
        publishedAt: new Date(),
        facebookPostId: facebookPostId || "",
        facebookPageId: pageId || "",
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
      "Facebook"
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
      "Facebook",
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
    metadata: { platform: "facebook", status: errorCategory, trigger },
  });
};

/**
 * Main function to publish post to Facebook
 */
const publishPostToFacebook = async ({
  postId,
  companyId,
  trigger = "manual",
  actorUserId,
  accountId, // Specific Facebook account/page to publish to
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
      metadata: { platform: "facebook", status: existing.status || "unknown", trigger },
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
      platform: "facebook",
    });
  } catch {
    attempt = null;
  }

  // Find active Facebook connection
  const query = {
    companyId,
    platform: "facebook",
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
        errorMessage: "No active Facebook connection",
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
      message: "Facebook page is not connected for this company",
    };
  }

  const text = String(post.content || "").trim();

  if (!text) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "empty_content",
        errorMessage: "Post content is empty",
        actorUserId,
        trigger,
      });
    } else {
      await revertPostStatus({
        postId: post._id,
        companyId,
        previousStatus,
        errorCategory: "empty_content",
      });
    }

    return {
      ok: false,
      code: "empty_content",
      httpStatus: 400,
      message: "Post content is empty",
    };
  }

  if (text.length > FACEBOOK_MAX_MESSAGE_LENGTH) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "content_too_long",
        errorMessage: "Post content exceeds Facebook message limit",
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
      message: "Post content exceeds the Facebook message length limit",
    };
  }

  const pageId = connection.platformAccountId;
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
      let postResponse;

      // Check if post has media attachments
      const hasMedia = post.attachments && post.attachments.length > 0;

      if (hasMedia) {
        // TODO: Handle media uploads (requires Media model lookup and file access)
        // For now, publish as text-only post
        postResponse = await axios.post(
          `https://graph.facebook.com/v18.0/${pageId}/feed`,
          {
            message: text,
            access_token: accessToken,
          },
          {
            timeout: 30000,
          }
        );
      } else {
        // Text-only post
        postResponse = await axios.post(
          `https://graph.facebook.com/v18.0/${pageId}/feed`,
          {
            message: text,
            access_token: accessToken,
          },
          {
            timeout: 30000,
          }
        );
      }

      const facebookPostId = postResponse?.data?.id || null;

      if (attempt) {
        await updateAttempt(attempt._id, {
          status: "sent",
          facebookPostId: facebookPostId || undefined,
        });
      }

      await markPostPublished({
        postId: post._id,
        companyId,
        facebookPostId,
        pageId,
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
        metadata: { platform: "facebook", status: "published", trigger, facebookPostId },
      });

      return {
        ok: true,
        code: "published",
        httpStatus: 200,
        facebookPostId,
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
          metadata: { platform: "facebook", status: "uncertain_delivery", trigger },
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
            errorMessage: error?.response?.data?.error?.message || "Facebook rejected the message",
          });
        }

        await revertPostStatus({
          postId: post._id,
          companyId,
          previousStatus,
          errorCategory: classification.category,
        });

        // Send failure notification to post creator
        if (post.createdBy) {
          await notifyPostFailed(
            post.createdBy,
            companyId,
            post,
            "Facebook",
            error?.response?.data?.error?.message || classification.category
          );
        }

        recordPublishEvent({
          actorUserId,
          companyId,
          type: "post.publish.failed",
          severity: "medium",
          outcome: "failure",
          action: "post.publish",
          resourceId: String(post._id),
          metadata: { platform: "facebook", status: classification.category, trigger },
        });

        return {
          ok: false,
          code: "publish_failed",
          httpStatus: httpStatusForPublishError(classification.category),
          message: error?.response?.data?.error?.message || "Facebook publishing failed",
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
          errorMessage: "Facebook publishing failed after retries",
        });
      }

      await revertPostStatus({
        postId: post._id,
        companyId,
        previousStatus,
        errorCategory: classification.category,
      });

      // Send failure notification to post creator
      if (post.createdBy) {
        await notifyPostFailed(
          post.createdBy,
          companyId,
          post,
          "Facebook",
          "Failed after retries"
        );
      }

      recordPublishEvent({
        actorUserId,
        companyId,
        type: "post.publish.failed",
        severity: "medium",
        outcome: "failure",
        action: "post.publish",
        resourceId: String(post._id),
        metadata: { platform: "facebook", status: classification.category, trigger },
      });

      return {
        ok: false,
        code: "publish_failed",
        httpStatus: httpStatusForPublishError(classification.category),
        message: "Facebook publishing failed after retries",
        errorCategory: classification.category,
      };
    }
  }

  return {
    ok: false,
    code: "publish_failed",
    httpStatus: 502,
    message: "Facebook publishing failed",
  };
};

module.exports = {
  publishPostToFacebook,
  classifySendError,
  MAX_SEND_ATTEMPTS,
  FACEBOOK_MAX_MESSAGE_LENGTH,
};
