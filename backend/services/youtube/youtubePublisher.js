const mongoose = require("mongoose");
const axios = require("axios");
const fs = require("fs");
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
const YOUTUBE_MAX_TITLE_LENGTH = 100;
const YOUTUBE_MAX_DESCRIPTION_LENGTH = 5000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Classify errors from YouTube API
 */
const classifySendError = (error) => {
  const response = error?.response;
  const errorData = response?.data?.error;
  const code = errorData?.code;
  const httpStatus = response?.status;

  // Rate limiting
  if (httpStatus === 429 || code === 403) {
    // YouTube uses 403 for quota exceeded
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
  if (httpStatus === 401) {
    return {
      kind: "permanent",
      category: "token_expired",
      retryAfterMs: 0,
    };
  }

  // Invalid parameters
  if (httpStatus === 400) {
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
    category: "youtube_error",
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
const markPostPublished = async ({ postId, companyId, youtubeVideoId, post }) => {
  await Post.updateOne(
    { _id: postId, companyId, status: "publishing" },
    {
      $set: {
        status: "published",
        publishedAt: new Date(),
        youtubeVideoId: youtubeVideoId || "",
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
      "YouTube"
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
      "YouTube",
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
    metadata: { platform: "youtube", status: errorCategory, trigger },
  });
};

/**
 * Main function to publish video to YouTube
 * YouTube requires resumable upload for videos
 * NOTE: This is a simplified implementation - full resumable upload requires chunking
 */
const publishPostToYouTube = async ({
  postId,
  companyId,
  trigger = "manual",
  actorUserId,
  accountId, // Specific YouTube channel to publish to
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
      metadata: { platform: "youtube", status: existing.status || "unknown", trigger },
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
      platform: "youtube",
    });
  } catch {
    attempt = null;
  }

  // Find active YouTube connection
  const query = {
    companyId,
    platform: "youtube",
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
        errorMessage: "No active YouTube connection",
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
      message: "YouTube channel is not connected for this company",
    };
  }

  // YouTube requires video
  const hasVideo = post.attachments && post.attachments.some(att => att.mediaType === "video");
  if (!hasVideo) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "video_required",
        errorMessage: "YouTube requires a video file",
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
      message: "YouTube requires a video file",
    };
  }

  const title = String(post.title || "Untitled Video").trim();
  const description = String(post.content || "").trim();

  if (title.length > YOUTUBE_MAX_TITLE_LENGTH) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "content_too_long",
        errorMessage: "Title exceeds YouTube limit",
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
      message: "Title exceeds the YouTube title length limit",
    };
  }

  if (description.length > YOUTUBE_MAX_DESCRIPTION_LENGTH) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "content_too_long",
        errorMessage: "Description exceeds YouTube limit",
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
      message: "Description exceeds the YouTube description length limit",
    };
  }

  const accessToken = connection.accessToken;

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
      // YouTube Resumable Upload Process
      // Step 1: Initialize resumable upload session
      const metadata = {
        snippet: {
          title: title,
          description: description,
          categoryId: "22", // People & Blogs (default)
        },
        status: {
          privacyStatus: "public", // Can be: public, private, unlisted
        },
      };

      const initResponse = await axios.post(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        metadata,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
            "X-Upload-Content-Type": "video/*",
          },
          timeout: 30000,
        }
      );

      const uploadUrl = initResponse.headers.location;

      if (!uploadUrl) {
        throw new Error("Failed to get upload URL from YouTube");
      }

      // Step 2: Upload video file
      // For production: This should stream from file system or fetch from URL
      // For now: Assume video is accessible via URL

      // Fetch video content
      const videoResponse = await axios.get(videoAttachment.url, {
        responseType: "arraybuffer",
        timeout: 300000, // 5 minutes for large videos
      });

      const videoBuffer = videoResponse.data;
      const videoSize = videoBuffer.byteLength;

      // Upload video to YouTube
      const uploadResponse = await axios.put(
        uploadUrl,
        videoBuffer,
        {
          headers: {
            "Content-Length": videoSize,
            "Content-Type": "video/*",
          },
          timeout: 600000, // 10 minutes for upload
          maxContentLength: Infinity,
          maxBodyLength: Infinity,
        }
      );

      const youtubeVideoId = uploadResponse?.data?.id || null;

      if (!youtubeVideoId) {
        throw new Error("No video ID returned from YouTube");
      }

      if (attempt) {
        await updateAttempt(attempt._id, {
          status: "sent",
          youtubeVideoId: youtubeVideoId || undefined,
        });
      }

      await markPostPublished({
        postId: post._id,
        companyId,
        youtubeVideoId,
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
        metadata: { platform: "youtube", status: "published", trigger, youtubeVideoId },
      });

      return {
        ok: true,
        code: "published",
        httpStatus: 200,
        youtubeVideoId,
        postId: String(post._id),
        message: "Video uploaded successfully. Processing may take a few minutes.",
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
          metadata: { platform: "youtube", status: "uncertain_delivery", trigger },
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
            errorMessage: error?.response?.data?.error?.message || "YouTube rejected the video",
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
          metadata: { platform: "youtube", status: classification.category, trigger },
        });

        return {
          ok: false,
          code: "publish_failed",
          httpStatus: httpStatusForPublishError(classification.category),
          message: error?.response?.data?.error?.message || "YouTube publishing failed",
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
          errorMessage: "YouTube publishing failed after retries",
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
        metadata: { platform: "youtube", status: classification.category, trigger },
      });

      return {
        ok: false,
        code: "publish_failed",
        httpStatus: httpStatusForPublishError(classification.category),
        message: "YouTube publishing failed after retries",
        errorCategory: classification.category,
      };
    }
  }

  return {
    ok: false,
    code: "publish_failed",
    httpStatus: 502,
    message: "YouTube publishing failed",
  };
};

module.exports = {
  publishPostToYouTube,
  classifySendError,
  MAX_SEND_ATTEMPTS,
  YOUTUBE_MAX_TITLE_LENGTH,
  YOUTUBE_MAX_DESCRIPTION_LENGTH,
};




