const mongoose = require("mongoose");
const Post = require("../../models/Post");
const PublishAttempt = require("../../models/PublishAttempt");
const TelegramConnection = require("../../models/TelegramConnection");

const MIN_STUCK_TIMEOUT_MS = 15 * 60 * 1000;
const DEFAULT_STUCK_TIMEOUT_MS = MIN_STUCK_TIMEOUT_MS;
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

const getStuckTimeoutMs = () => {
  const raw = process.env.TELEGRAM_PUBLISH_STUCK_TIMEOUT_MS;

  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return DEFAULT_STUCK_TIMEOUT_MS;
  }

  const value = parseInt(raw, 10);

  if (!Number.isFinite(value) || value <= 0) {
    console.warn(
      "[telegram-recovery] Invalid TELEGRAM_PUBLISH_STUCK_TIMEOUT_MS; using safe default"
    );
    return DEFAULT_STUCK_TIMEOUT_MS;
  }

  if (value < MIN_STUCK_TIMEOUT_MS) {
    console.warn(
      "[telegram-recovery] TELEGRAM_PUBLISH_STUCK_TIMEOUT_MS below minimum; using safe default"
    );
    return DEFAULT_STUCK_TIMEOUT_MS;
  }

  return value;
};

const resolveTimeoutMs = (timeoutMs) => {
  if (Number.isFinite(timeoutMs) && timeoutMs >= MIN_STUCK_TIMEOUT_MS) {
    return timeoutMs;
  }
  return getStuckTimeoutMs();
};

const resolveLimit = (limit) => {
  if (Number.isFinite(limit) && limit > 0) {
    return Math.min(Math.floor(limit), MAX_LIMIT);
  }
  return DEFAULT_LIMIT;
};

const buildStuckFilter = ({ cutoff, companyId }) => {
  const filter = {
    status: "publishing",
    $or: [
      { publishingStartedAt: { $lte: cutoff } },
      {
        publishingStartedAt: { $exists: false },
        updatedAt: { $lte: cutoff },
      },
    ],
  };

  if (companyId && mongoose.isValidObjectId(companyId)) {
    filter.companyId = companyId;
  }

  return filter;
};

const findLatestAttempt = async (postId, companyId) =>
  PublishAttempt.findOne({ postId, companyId })
    .sort({ attempt: -1 })
    .lean();

const resolveAsPublished = async ({ post, attempt }) => {
  let telegramChatId = post.telegramChatId || "";

  if (!telegramChatId) {
    const connection = await TelegramConnection.findOne({
      companyId: post.companyId,
      status: "connected",
    })
      .select("channelId")
      .lean();

    telegramChatId = connection?.channelId
      ? String(connection.channelId)
      : "";
  }

  const result = await Post.updateOne(
    { _id: post._id, companyId: post.companyId, status: "publishing" },
    {
      $set: {
        status: "published",
        publishedAt: attempt.updatedAt || new Date(),
        telegramMessageId: attempt.telegramMessageId,
        telegramChatId,
        lastPublishError: "",
        publishingStartedAt: null,
      },
    }
  );

  return result.modifiedCount > 0;
};

const resolveAsReverted = async ({ post, previousStatus, errorCategory }) => {
  const result = await Post.updateOne(
    { _id: post._id, companyId: post.companyId, status: "publishing" },
    {
      $set: {
        status: previousStatus,
        lastPublishError: errorCategory || "",
        publishingStartedAt: null,
      },
    }
  );

  return result.modifiedCount > 0;
};

const resolveAsUncertain = async ({ post, attempt }) => {
  if (attempt && attempt.status === "pending") {
    await PublishAttempt.updateOne(
      { _id: attempt._id, status: "pending" },
      {
        $set: {
          status: "uncertain",
          errorCategory: "uncertain_delivery",
          errorMessage: "Recovery: delivery outcome uncertain",
        },
      }
    );
  }

  const result = await Post.updateOne(
    { _id: post._id, companyId: post.companyId, status: "publishing" },
    {
      $set: {
        status: "publish_failed",
        lastPublishError: "uncertain_delivery",
        publishingStartedAt: null,
      },
    }
  );

  return result.modifiedCount > 0;
};

const recoverStuckPublishing = async ({
  timeoutMs,
  limit,
  companyId,
} = {}) => {
  const effectiveTimeoutMs = resolveTimeoutMs(timeoutMs);
  const effectiveLimit = resolveLimit(limit);
  const cutoff = new Date(Date.now() - effectiveTimeoutMs);

  const filter = buildStuckFilter({ cutoff, companyId });

  const stuckPosts = await Post.find(filter)
    .sort({ publishingStartedAt: 1, updatedAt: 1 })
    .limit(effectiveLimit)
    .lean();

  const summary = {
    scanned: stuckPosts.length,
    published: 0,
    reverted: 0,
    uncertain: 0,
    skipped: 0,
  };

  for (const post of stuckPosts) {
    const attempt = await findLatestAttempt(post._id, post.companyId);

    if (
      attempt &&
      attempt.status === "sent" &&
      attempt.telegramMessageId !== null &&
      attempt.telegramMessageId !== undefined
    ) {
      const resolved = await resolveAsPublished({ post, attempt });
      if (resolved) summary.published += 1;
      else summary.skipped += 1;
      continue;
    }

    if (
      attempt &&
      attempt.status === "failed" &&
      ["scheduled", "approved"].includes(attempt.previousStatus)
    ) {
      const resolved = await resolveAsReverted({
        post,
        previousStatus: attempt.previousStatus,
        errorCategory: attempt.errorCategory,
      });
      if (resolved) summary.reverted += 1;
      else summary.skipped += 1;
      continue;
    }

    const resolved = await resolveAsUncertain({ post, attempt });
    if (resolved) summary.uncertain += 1;
    else summary.skipped += 1;
  }

  return summary;
};

const DEFAULT_RECOVERY_INTERVAL_MS = 5 * 60 * 1000;
const MIN_RECOVERY_INTERVAL_MS = 60 * 1000;
const MAX_RECOVERY_INTERVAL_MS = 24 * 60 * 60 * 1000;

let recoveryTimer = null;
let recoveryRunning = false;
let recoveryStarted = false;
let recoveryStopping = false;
let recoveryIntervalMs = DEFAULT_RECOVERY_INTERVAL_MS;
let recoveryRunner = recoverStuckPublishing;

const parseRecoveryIntervalMs = (value) => {
  if (value === undefined || value === null || value === "") {
    return DEFAULT_RECOVERY_INTERVAL_MS;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;

  const rounded = Math.floor(parsed);
  if (rounded < MIN_RECOVERY_INTERVAL_MS || rounded > MAX_RECOVERY_INTERVAL_MS) {
    return null;
  }

  return rounded;
};

const getTelegramRecoverySchedulerStatus = () => ({
  started: recoveryStarted,
  running: recoveryRunning,
  stopping: recoveryStopping,
  timerActive: recoveryTimer !== null,
  intervalMs: recoveryTimer ? recoveryIntervalMs : null,
});

const runTelegramRecoveryTick = async (trigger = "manual") => {
  if (recoveryRunning) {
    return { ok: false, skipped: true, reason: "already_running" };
  }

  if (recoveryStopping || !recoveryStarted) {
    return { ok: false, skipped: true, reason: "not_running" };
  }

  recoveryRunning = true;

  try {
    const summary = await recoveryRunner();

    console.log(
      `Telegram recovery tick completed (trigger=${trigger}, scanned=${Number(summary?.scanned) || 0}, published=${Number(summary?.published) || 0}, reverted=${Number(summary?.reverted) || 0}, uncertain=${Number(summary?.uncertain) || 0}, skipped=${Number(summary?.skipped) || 0})`
    );

    return { ok: true, ...summary };
  } catch (error) {
    console.error("Telegram recovery tick failed", {
      errorName: error?.name || "Error",
    });

    return { ok: false, errorName: error?.name || "Error" };
  } finally {
    recoveryRunning = false;
  }
};

const startTelegramRecoveryScheduler = (options = {}) => {
  if (recoveryStarted) {
    return { ...getTelegramRecoverySchedulerStatus(), alreadyRunning: true };
  }

  const intervalValue =
    options.intervalMs !== undefined
      ? options.intervalMs
      : process.env.TELEGRAM_RECOVERY_INTERVAL_MS;

  const parsedInterval = parseRecoveryIntervalMs(intervalValue);

  if (parsedInterval === null) {
    console.warn(
      "Telegram recovery scheduler disabled: invalid interval configuration"
    );
    return {
      ...getTelegramRecoverySchedulerStatus(),
      started: false,
      reason: "invalid_config",
      alreadyRunning: false,
    };
  }

  recoveryRunner =
    typeof options.runner === "function" ? options.runner : recoverStuckPublishing;
  recoveryIntervalMs = parsedInterval;
  recoveryStarted = true;
  recoveryStopping = false;

  recoveryTimer = setInterval(() => {
    runTelegramRecoveryTick("interval");
  }, recoveryIntervalMs);

  console.log(
    `Telegram recovery scheduler started (intervalMs=${recoveryIntervalMs})`
  );

  return { ...getTelegramRecoverySchedulerStatus(), alreadyRunning: false };
};

const stopTelegramRecoveryScheduler = () => {
  recoveryStopping = true;

  if (recoveryTimer) {
    clearInterval(recoveryTimer);
    recoveryTimer = null;
  }

  recoveryStarted = false;
  recoveryIntervalMs = DEFAULT_RECOVERY_INTERVAL_MS;
  recoveryRunner = recoverStuckPublishing;
};

const runStartupRecovery = async (options = {}) => {
  const runner =
    typeof options.runner === "function" ? options.runner : recoverStuckPublishing;

  const summary = await runner();

  console.log(
    `Telegram startup recovery completed (scanned=${Number(summary?.scanned) || 0}, published=${Number(summary?.published) || 0}, reverted=${Number(summary?.reverted) || 0}, uncertain=${Number(summary?.uncertain) || 0}, skipped=${Number(summary?.skipped) || 0})`
  );

  return summary;
};

module.exports = {
  recoverStuckPublishing,
  getStuckTimeoutMs,
  DEFAULT_STUCK_TIMEOUT_MS,
  MIN_STUCK_TIMEOUT_MS,
  runStartupRecovery,
  startTelegramRecoveryScheduler,
  stopTelegramRecoveryScheduler,
  getTelegramRecoverySchedulerStatus,
  runTelegramRecoveryTick,
};
