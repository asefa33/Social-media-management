const mongoose = require("mongoose");
const Post = require("../../models/Post");
const TelegramConnection = require("../../models/TelegramConnection");
const PublishAttempt = require("../../models/PublishAttempt");
const {
  getBot,
  isConfigured,
  extractErrorCode,
} = require("./telegramClient");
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
const TELEGRAM_MAX_MESSAGE_LENGTH = 4096;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toChatId = (channelId) => {
  const text = String(channelId || "").trim();

  if (/^-?\d+$/.test(text)) {
    const numeric = Number(text);
    return Number.isSafeInteger(numeric) ? numeric : text;
  }

  return text;
};

const classifySendError = (error) => {
  const rawCode = extractErrorCode(error);
  const code = typeof rawCode === "number" ? rawCode : null;

  if (code === null) {
    return {
      kind: "uncertain",
      category: "network_error",
      retryAfterMs: 0,
    };
  }

  if (code === 429) {
    const retryAfter =
      error?.response?.parameters?.retry_after ??
      error?.parameters?.retry_after;
    const seconds = Number(retryAfter);
    const retryAfterMs = Number.isFinite(seconds)
      ? Math.min(Math.max(seconds, 0) * 1000, MAX_RETRY_AFTER_MS)
      : 1000;

    return {
      kind: "retryable",
      category: "rate_limited",
      retryAfterMs,
    };
  }

  if (code >= 500) {
    return {
      kind: "retryable",
      category: "unavailable",
      retryAfterMs: 0,
    };
  }

  if (code === 400) {
    return {
      kind: "permanent",
      category: "invalid_request",
      retryAfterMs: 0,
    };
  }

  if (code === 403) {
    return {
      kind: "permanent",
      category: "forbidden",
      retryAfterMs: 0,
    };
  }

  if (code === 404) {
    return {
      kind: "permanent",
      category: "not_found",
      retryAfterMs: 0,
    };
  }

  return {
    kind: "permanent",
    category: "telegram_error",
    retryAfterMs: 0,
  };
};

const httpStatusForPublishError = (category) => {
  switch (category) {
    case "invalid_request":
    case "empty_content":
    case "content_too_long":
      return 400;
    case "forbidden":
      return 403;
    case "not_found":
      return 404;
    case "rate_limited":
      return 429;
    case "not_configured":
      return 503;
    default:
      return 502;
  }
};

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

const markPostPublished = async ({ postId, companyId, messageId, chatId }) => {
  await Post.updateOne(
    { _id: postId, companyId, status: "publishing" },
    {
      $set: {
        status: "published",
        publishedAt: new Date(),
        telegramMessageId: messageId ?? null,
        telegramChatId: chatId || "",
        lastPublishError: "",
        publishingStartedAt: null,
      },
    }
  );
};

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

const refreshPublishingLease = async ({ postId, companyId }) => {
  const result = await Post.updateOne(
    { _id: postId, companyId, status: "publishing" },
    { $set: { publishingStartedAt: new Date() } }
  );

  return result.modifiedCount === 1;
};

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
      "Telegram",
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
    metadata: { status: errorCategory, trigger },
  });
};

const publishPostToTelegram = async ({
  postId,
  companyId,
  trigger = "manual",
  actorUserId,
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
      metadata: { status: existing.status || "unknown", trigger },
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
    });
  } catch {
    attempt = null;
  }

  const connection = await TelegramConnection.findOne({
    companyId,
    status: "connected",
  }).lean();

  if (!connection || !connection.channelId) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "no_connection",
        errorMessage: "No active Telegram connection",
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
      message: "Telegram channel is not connected for this company",
    };
  }

  if (!isConfigured() || !getBot()) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "not_configured",
        errorMessage: "Telegram bot is not configured",
        actorUserId,
        trigger,
      });
    } else {
      await revertPostStatus({
        postId: post._id,
        companyId,
        previousStatus,
        errorCategory: "not_configured",
      });
    }

    return {
      ok: false,
      code: "not_configured",
      httpStatus: 503,
      message: "Telegram bot is not configured",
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

  if (text.length > TELEGRAM_MAX_MESSAGE_LENGTH) {
    if (attempt) {
      await failBeforeSend({
        attempt,
        post,
        previousStatus,
        errorCategory: "content_too_long",
        errorMessage: "Post content exceeds Telegram message limit",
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
      message: "Post content exceeds the Telegram message length limit",
    };
  }

  const bot = getBot();
  const chatId = toChatId(connection.channelId);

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
      const message = await bot.telegram.sendMessage(chatId, text);
      const messageId = message?.message_id ?? null;

      if (attempt) {
        await updateAttempt(attempt._id, {
          status: "sent",
          telegramMessageId: messageId ?? undefined,
        });

        if (messageId !== null && messageId !== undefined) {
          try {
            await PublishAttempt.updateOne(
              {
                _id: attempt._id,
                $or: [
                  { telegramMessageId: { $exists: false } },
                  { telegramMessageId: null },
                ],
              },
              { $set: { telegramMessageId: messageId } }
            );
          } catch {
            // Best-effort preservation of the confirmed message id.
          }
        }
      }

      await markPostPublished({
        postId: post._id,
        companyId,
        messageId,
        chatId: String(connection.channelId),
      });

      // Send notification to post creator
      if (post.createdBy) {
        await notifyPostPublished(
          post.createdBy,
          companyId,
          post,
          "Telegram"
        );
      }

      recordPublishEvent({
        actorUserId,
        companyId,
        type: "post.publish.published",
        severity: "low",
        outcome: "success",
        action: "post.publish",
        resourceId: String(post._id),
        metadata: { status: "published", trigger },
      });

      return {
        ok: true,
        code: "published",
        httpStatus: 200,
        messageId,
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
          metadata: { status: "uncertain_delivery", trigger },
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
            errorMessage: "Telegram rejected the message",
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
            "Telegram",
            classification.category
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
          metadata: { status: classification.category, trigger },
        });

        return {
          ok: false,
          code: "publish_failed",
          httpStatus: httpStatusForPublishError(classification.category),
          message: "Telegram publishing failed",
          errorCategory: classification.category,
        };
      }

      if (sendIndex < MAX_SEND_ATTEMPTS - 1) {
        const delay =
          classification.retryAfterMs ||
          RETRY_BASE_DELAY_MS * (sendIndex + 1);
        await sleep(delay);
        continue;
      }

      if (attempt) {
        await updateAttempt(attempt._id, {
          status: "failed",
          errorCategory: classification.category,
          errorMessage: "Telegram publishing failed after retries",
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
          "Telegram",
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
        metadata: { status: classification.category, trigger },
      });

      return {
        ok: false,
        code: "publish_failed",
        httpStatus: httpStatusForPublishError(classification.category),
        message: "Telegram publishing failed after retries",
        errorCategory: classification.category,
      };
    }
  }

  return {
    ok: false,
    code: "publish_failed",
    httpStatus: 502,
    message: "Telegram publishing failed",
  };
};

const classifyDeleteError = (error) => {
  const rawCode = extractErrorCode(error);
  const code = typeof rawCode === "number" ? rawCode : null;

  if (code === null) {
    return {
      code: "uncertain_delivery",
      httpStatus: 502,
      message:
        "The Telegram deletion outcome is uncertain. Refresh the post before retrying.",
    };
  }

  if (code === 400) {
    return {
      code: "cannot_delete",
      httpStatus: 409,
      message:
        "Telegram could not delete this message. It may be too old, already removed, or not deletable by the bot.",
    };
  }

  if (code === 403) {
    return {
      code: "forbidden",
      httpStatus: 403,
      message: "The bot is not allowed to delete messages in this channel.",
    };
  }

  if (code === 404) {
    return {
      code: "not_found",
      httpStatus: 404,
      message: "The Telegram message or channel was not found.",
    };
  }

  if (code === 429) {
    return {
      code: "rate_limited",
      httpStatus: 429,
      message: "Telegram rate limit exceeded. Please try again later.",
    };
  }

  if (code >= 500) {
    return {
      code: "unavailable",
      httpStatus: 502,
      message: "Telegram is temporarily unavailable.",
    };
  }

  return {
    code: "telegram_error",
    httpStatus: 502,
    message: "Telegram rejected the deletion request.",
  };
};

const deleteTelegramMessage = async ({
  companyId,
  postId,
  chatId,
  messageId,
  actorUserId,
}) => {
  if (!mongoose.isValidObjectId(companyId)) {
    return {
      ok: false,
      code: "not_found",
      httpStatus: 404,
      message: "Company not found",
    };
  }

  const numericMessageId = Number(messageId);

  if (
    !chatId ||
    !Number.isSafeInteger(numericMessageId) ||
    numericMessageId <= 0
  ) {
    return {
      ok: false,
      code: "invalid_message",
      httpStatus: 409,
      message: "Post has no stored Telegram message reference",
    };
  }

  if (!isConfigured() || !getBot()) {
    return {
      ok: false,
      code: "not_configured",
      httpStatus: 503,
      message: "Telegram bot is not configured",
    };
  }

  const bot = getBot();
  const targetChatId = toChatId(chatId);

  let botId;

  try {
    const me = await bot.telegram.getMe();
    botId = me?.id;
  } catch (error) {
    const mapped = classifyDeleteError(error);

    recordPublishEvent({
      actorUserId,
      companyId,
      type: "post.telegram.delete.failed",
      severity: "medium",
      outcome: "failure",
      action: "post.telegram.delete",
      resourceId: String(postId),
      metadata: { status: mapped.code },
    });

    return {
      ok: false,
      code: "permission_check_failed",
      httpStatus: 502,
      message: "Could not verify the Telegram bot identity.",
    };
  }

  if (!botId) {
    return {
      ok: false,
      code: "permission_check_failed",
      httpStatus: 502,
      message: "Could not verify the Telegram bot identity.",
    };
  }

  let member;

  try {
    member = await bot.telegram.getChatMember(targetChatId, botId);
  } catch (error) {
    const mapped = classifyDeleteError(error);

    recordPublishEvent({
      actorUserId,
      companyId,
      type: "post.telegram.delete.failed",
      severity: "medium",
      outcome: "failure",
      action: "post.telegram.delete",
      resourceId: String(postId),
      metadata: { status: mapped.code },
    });

    return {
      ok: false,
      code: "permission_check_failed",
      httpStatus: 502,
      message: "Could not verify Telegram deletion permissions for this channel.",
    };
  }

  const isAdmin =
    member &&
    (member.status === "administrator" || member.status === "creator");
  const canDelete =
    member?.status === "creator" || member?.can_delete_messages === true;

  if (!isAdmin || !canDelete) {
    recordPublishEvent({
      actorUserId,
      companyId,
      type: "post.telegram.delete.denied",
      severity: "medium",
      outcome: "denied",
      action: "post.telegram.delete",
      resourceId: String(postId),
      metadata: { status: "missing_permission" },
    });

    return {
      ok: false,
      code: "missing_permission",
      httpStatus: 403,
      message:
        "The bot must be a channel administrator allowed to delete messages.",
    };
  }

  try {
    await bot.telegram.deleteMessage(targetChatId, numericMessageId);

    recordPublishEvent({
      actorUserId,
      companyId,
      type: "post.telegram.deleted",
      severity: "low",
      outcome: "success",
      action: "post.telegram.delete",
      resourceId: String(postId),
      metadata: { status: "deleted" },
    });

    return {
      ok: true,
      code: "deleted",
      httpStatus: 200,
      message: "Telegram message deleted",
    };
  } catch (error) {
    const mapped = classifyDeleteError(error);

    recordPublishEvent({
      actorUserId,
      companyId,
      type: "post.telegram.delete.failed",
      severity: "medium",
      outcome: "failure",
      action: "post.telegram.delete",
      resourceId: String(postId),
      metadata: { status: mapped.code },
    });

    return {
      ok: false,
      code: mapped.code,
      httpStatus: mapped.httpStatus,
      message: mapped.message,
    };
  }
};

module.exports = {
  publishPostToTelegram,
  deleteTelegramMessage,
  classifySendError,
  classifyDeleteError,
  toChatId,
  MAX_SEND_ATTEMPTS,
  TELEGRAM_MAX_MESSAGE_LENGTH,
};
