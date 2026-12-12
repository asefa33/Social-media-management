const Post = require("../../models/Post");
const {
  resolvePublisher,
  resolvePostPlatform,
  isSupportedPlatform,
  getPlatformLabel,
} = require("../publishing/publisherRegistry");

const DEFAULT_INTERVAL_MS = 60000;
const MIN_INTERVAL_MS = 5000;
const MAX_INTERVAL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_BATCH_SIZE = 10;
const MIN_BATCH_SIZE = 1;
const MAX_BATCH_SIZE = 100;
const DEFAULT_MAX_ATTEMPTS = 5;
const MAX_MAX_ATTEMPTS = 20;
const DEFAULT_RETRY_BASE_MS = 60 * 1000;
const MAX_RETRY_DELAY_MS = 6 * 60 * 60 * 1000;

// Errors that cannot be fixed by retrying the same target automatically.
const TERMINAL_ERROR_CATEGORIES = new Set([
  "invalid_request",
  "forbidden",
  "not_found",
  "content_too_long",
  "empty_content",
  "token_expired",
  "missing_permission",
  "unsupported_platform",
]);

let timer = null;
let running = false;
let started = false;
let stopping = false;
let enabled = false;
let intervalMs = DEFAULT_INTERVAL_MS;
let batchSize = DEFAULT_BATCH_SIZE;
let maxAttempts = DEFAULT_MAX_ATTEMPTS;
let retryBaseMs = DEFAULT_RETRY_BASE_MS;
let lastRunAt = null;
let lastResult = null;
let publisherOverride = null;

const parseBoolean = (value) => {
  if (typeof value === "boolean") return value;
  if (value === undefined || value === null) return false;

  const normalized = String(value).trim().toLowerCase();
  return ["true", "1", "yes", "on"].includes(normalized);
};

const parseBooleanWithDefault = (value, defaultValue) => {
  if (value === undefined || value === null || String(value).trim() === "") {
    return defaultValue;
  }

  return parseBoolean(value);
};

const parseIntervalMs = (value) => {
  if (value === undefined || value === null || value === "") {
    return DEFAULT_INTERVAL_MS;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;

  const rounded = Math.floor(parsed);
  if (rounded < MIN_INTERVAL_MS || rounded > MAX_INTERVAL_MS) return null;

  return rounded;
};

const parseBatchSize = (value) => {
  if (value === undefined || value === null || value === "") {
    return DEFAULT_BATCH_SIZE;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;

  const rounded = Math.floor(parsed);
  if (rounded < MIN_BATCH_SIZE || rounded > MAX_BATCH_SIZE) return null;

  return rounded;
};

const parseMaxAttempts = (value) => {
  if (value === undefined || value === null || value === "") {
    return DEFAULT_MAX_ATTEMPTS;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_MAX_ATTEMPTS;

  const rounded = Math.floor(parsed);
  if (rounded < 1 || rounded > MAX_MAX_ATTEMPTS) return DEFAULT_MAX_ATTEMPTS;

  return rounded;
};

const resolveConfig = (options = {}) => {
  const enabledValue =
    options.enabled !== undefined
      ? options.enabled
      : process.env.TELEGRAM_PUBLISH_SCHEDULER_ENABLED;
  const intervalValue =
    options.intervalMs !== undefined
      ? options.intervalMs
      : process.env.TELEGRAM_PUBLISH_INTERVAL_MS;
  const batchValue =
    options.batchSize !== undefined
      ? options.batchSize
      : process.env.TELEGRAM_PUBLISH_BATCH_SIZE;
  const attemptsValue =
    options.maxAttempts !== undefined
      ? options.maxAttempts
      : process.env.SCHEDULE_MAX_ATTEMPTS;
  const retryBaseValue =
    options.retryBaseMs !== undefined
      ? options.retryBaseMs
      : process.env.SCHEDULE_RETRY_BASE_MS;

  return {
    // Scheduled publishing is a core feature, so it runs unless explicitly
    // disabled with TELEGRAM_PUBLISH_SCHEDULER_ENABLED=false.
    enabled: parseBooleanWithDefault(enabledValue, true),
    intervalMs: parseIntervalMs(intervalValue),
    batchSize: parseBatchSize(batchValue),
    maxAttempts: parseMaxAttempts(attemptsValue),
    retryBaseMs:
      Number.isFinite(Number(retryBaseValue)) && Number(retryBaseValue) > 0
        ? Math.min(Math.floor(Number(retryBaseValue)), MAX_RETRY_DELAY_MS)
        : DEFAULT_RETRY_BASE_MS,
  };
};

const sanitizeSummary = (summary) => ({
  ok: true,
  trigger: summary?.trigger || "manual",
  selected: Number(summary?.selected) || 0,
  published: Number(summary?.published) || 0,
  failed: Number(summary?.failed) || 0,
  uncertain: Number(summary?.uncertain) || 0,
  retried: Number(summary?.retried) || 0,
  exhausted: Number(summary?.exhausted) || 0,
  skipped: Number(summary?.skipped) || 0,
  errors: Number(summary?.errors) || 0,
});

const getTelegramPublishSchedulerStatus = () => ({
  enabled,
  started,
  running,
  stopping,
  timerActive: timer !== null,
  intervalMs: timer ? intervalMs : null,
  batchSize: timer ? batchSize : null,
  maxAttempts,
  lastRunAt,
  lastResult,
});

const selectDuePosts = async (limit, now = new Date()) =>
  Post.find({
    status: "scheduled",
    scheduledAt: { $lte: now },
    companyId: { $exists: true, $ne: null },
    $or: [
      { scheduledRetryAt: null },
      { scheduledRetryAt: { $exists: false } },
      { scheduledRetryAt: { $lte: now } },
    ],
  })
    .sort({ scheduledAt: 1 })
    .limit(limit)
    .select(
      "_id companyId scheduledAt scheduleTimezone schedulePlatform scheduleAccountId platform platforms publishAttempts"
    )
    .lean();

const getRetryDelayMs = (attempts) => {
  const exponent = Math.max(0, Math.min(Number(attempts) || 1, 6) - 1);
  return Math.min(retryBaseMs * 2 ** exponent, MAX_RETRY_DELAY_MS);
};

// Applies the controlled retry policy after a scheduled publish failed. The
// publishers revert the post to "scheduled"; this function either schedules a
// backed-off retry or ends the retry budget as publish_failed.
const applyScheduleFailurePolicy = async ({
  post,
  result,
  attemptsAllowed,
  now = new Date(),
}) => {
  const current = await Post.findOne({
    _id: post._id,
    companyId: post.companyId,
  })
    .select("status publishAttempts")
    .lean();

  if (!current || current.status !== "scheduled") return "none";

  const attempts = Number(current.publishAttempts) || 0;
  const errorCategory = String(
    result?.errorCategory || result?.code || "publish_failed"
  ).slice(0, 64);
  const terminal =
    result?.code === "unsupported_platform" ||
    TERMINAL_ERROR_CATEGORIES.has(result?.errorCategory);

  if (terminal || attempts >= attemptsAllowed) {
    const updated = await Post.updateOne(
      { _id: post._id, companyId: post.companyId, status: "scheduled" },
      {
        $set: {
          status: "publish_failed",
          lastPublishError: errorCategory,
          scheduledRetryAt: null,
          publishingStartedAt: null,
        },
      }
    );

    return updated.modifiedCount > 0 ? "exhausted" : "none";
  }

  const retryAt = new Date(now.getTime() + getRetryDelayMs(attempts));
  const updated = await Post.updateOne(
    { _id: post._id, companyId: post.companyId, status: "scheduled" },
    {
      $set: {
        scheduledRetryAt: retryAt,
        lastPublishError: errorCategory,
        publishingStartedAt: null,
      },
    }
  );

  return updated.modifiedCount > 0 ? "retrying" : "none";
};

const dispatchScheduledPost = async ({
  post,
  trigger,
  publisher,
}) => {
  const platform = resolvePostPlatform(post);

  if (!isSupportedPlatform(platform)) {
    return {
      ok: false,
      code: "unsupported_platform",
      errorCategory: "unsupported_platform",
      terminal: true,
      message: "Scheduled platform is not supported",
    };
  }

  const resolvedPublisher =
    typeof publisher === "function" ? publisher : resolvePublisher(platform);

  if (typeof resolvedPublisher !== "function") {
    return {
      ok: false,
      code: "unsupported_platform",
      errorCategory: "unsupported_platform",
      terminal: true,
      message: "No publisher is available for the scheduled platform",
    };
  }

  const accountId =
    platform === "telegram" ? undefined : post.scheduleAccountId || undefined;

  try {
    return await resolvedPublisher({
      postId: post._id,
      companyId: post.companyId,
      trigger,
      ...(accountId ? { accountId } : {}),
    });
  } catch (error) {
    return {
      ok: false,
      code: "publish_failed",
      httpStatus: 502,
      message: `${getPlatformLabel(platform)} publishing failed`,
    };
  }
};

// Publishes all due scheduled posts. Exported so tests and scripts can run a
// single tick with an injected publisher instead of waiting for the timer.
const publishDueScheduledPosts = async ({
  trigger = "manual",
  publisher,
  limit = batchSize,
  attemptsAllowed = maxAttempts,
  now = new Date(),
} = {}) => {
  const posts = await selectDuePosts(limit, now);

  const summary = {
    ok: true,
    trigger,
    selected: posts.length,
    published: 0,
    failed: 0,
    uncertain: 0,
    retried: 0,
    exhausted: 0,
    skipped: 0,
    errors: 0,
  };

  for (const post of posts) {
    if (stopping) {
      summary.skipped += 1;
      continue;
    }

    let result;

    try {
      result = await dispatchScheduledPost({ post, trigger, publisher });
    } catch {
      summary.errors += 1;
      continue;
    }

    if (result?.ok) {
      summary.published += 1;
      continue;
    }

    if (result?.code === "uncertain") {
      summary.uncertain += 1;
      continue;
    }

    if (result?.code === "conflict" || result?.code === "lease_lost") {
      summary.skipped += 1;
      continue;
    }

    summary.failed += 1;

    try {
      const policy = await applyScheduleFailurePolicy({
        post,
        result,
        attemptsAllowed,
        now,
      });

      if (policy === "retrying") summary.retried += 1;
      if (policy === "exhausted") summary.exhausted += 1;
    } catch {
      summary.errors += 1;
    }
  }

  return summary;
};

const runTelegramPublishTick = async (trigger = "manual") => {
  if (running) {
    return { ok: false, skipped: true, reason: "already_running" };
  }

  if (stopping || !started) {
    return { ok: false, skipped: true, reason: "not_running" };
  }

  running = true;

  try {
    const summary = await publishDueScheduledPosts({
      trigger,
      publisher: publisherOverride || undefined,
      limit: batchSize,
      attemptsAllowed: maxAttempts,
    });

    lastRunAt = new Date().toISOString();
    lastResult = sanitizeSummary(summary);

    console.log(
      `Scheduled publish tick completed (trigger=${trigger}, selected=${summary.selected}, published=${summary.published}, failed=${summary.failed}, uncertain=${summary.uncertain}, retried=${summary.retried}, exhausted=${summary.exhausted}, skipped=${summary.skipped}, errors=${summary.errors})`
    );

    return summary;
  } catch (error) {
    lastRunAt = new Date().toISOString();
    lastResult = { ok: false, errorName: error?.name || "Error" };

    console.error("Scheduled publish tick failed", {
      errorName: error?.name || "Error",
    });

    return { ok: false, errorName: error?.name || "Error" };
  } finally {
    running = false;
  }
};

const startTelegramPublishScheduler = async (options = {}) => {
  if (started) {
    return { ...getTelegramPublishSchedulerStatus(), alreadyRunning: true };
  }

  const config = resolveConfig(options);
  enabled = config.enabled;

  if (!config.enabled) {
    return {
      ...getTelegramPublishSchedulerStatus(),
      started: false,
      reason: "disabled",
      alreadyRunning: false,
    };
  }

  if (!config.intervalMs || !config.batchSize) {
    console.warn(
      "Scheduled publish scheduler disabled: invalid interval or batch configuration"
    );
    return {
      ...getTelegramPublishSchedulerStatus(),
      started: false,
      reason: "invalid_config",
      alreadyRunning: false,
    };
  }

  publisherOverride =
    typeof options.publisher === "function" ? options.publisher : null;
  intervalMs = config.intervalMs;
  batchSize = config.batchSize;
  maxAttempts = config.maxAttempts;
  retryBaseMs = config.retryBaseMs;
  lastRunAt = null;
  lastResult = null;

  started = true;
  stopping = false;

  timer = setInterval(() => {
    runTelegramPublishTick("interval");
  }, intervalMs);

  console.log(
    `Scheduled publish scheduler started (intervalMs=${intervalMs}, batchSize=${batchSize}, maxAttempts=${maxAttempts})`
  );

  // Overdue posts (including those due while the server was down) publish as
  // soon as the server is ready instead of waiting for the first interval.
  if (options.runOnStart === true) {
    runTelegramPublishTick("startup");
  }

  return { ...getTelegramPublishSchedulerStatus(), alreadyRunning: false };
};

const stopTelegramPublishScheduler = () => {
  stopping = true;

  if (timer) {
    clearInterval(timer);
    timer = null;
  }

  started = false;
  enabled = false;
  intervalMs = DEFAULT_INTERVAL_MS;
  batchSize = DEFAULT_BATCH_SIZE;
  maxAttempts = DEFAULT_MAX_ATTEMPTS;
  retryBaseMs = DEFAULT_RETRY_BASE_MS;
  lastRunAt = null;
  lastResult = null;
  publisherOverride = null;
};

const getTelegramPublishSchedulerConfig = () => resolveConfig({});

module.exports = {
  startTelegramPublishScheduler,
  stopTelegramPublishScheduler,
  getTelegramPublishSchedulerStatus,
  getTelegramPublishSchedulerConfig,
  runTelegramPublishTick,
  publishDueScheduledPosts,
  applyScheduleFailurePolicy,
  selectDuePosts,
  getRetryDelayMs,
  DEFAULT_MAX_ATTEMPTS,
};
