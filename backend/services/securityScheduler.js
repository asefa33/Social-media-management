const mongoose = require("mongoose");
const { runDetection } = require("./securityDetection");
const SchedulerRun = require("../models/SchedulerRun");

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_INTERVAL_MS = 300000;
const MIN_INTERVAL_MS = 1000;
const MAX_INTERVAL_MS = 24 * 60 * 60 * 1000;

let timer = null;
let running = false;
let started = false;
let enabled = false;
let intervalMs = DEFAULT_INTERVAL_MS;
let lastRunAt = null;
let lastResult = null;
let detectionRunner = runDetection;
let signalHandlers = null;

const parseBoolean = (value) => {
  if (typeof value === "boolean") return value;
  if (value === undefined || value === null) return false;

  const normalized = String(value).trim().toLowerCase();
  return ["true", "1", "yes", "on"].includes(normalized);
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

const resolveConfig = (options = {}) => {
  const enabledValue =
    options.enabled !== undefined
      ? options.enabled
      : process.env.SECURITY_DETECTION_ENABLED;
  const intervalValue =
    options.intervalMs !== undefined
      ? options.intervalMs
      : process.env.SECURITY_DETECTION_INTERVAL_MS;
  const runImmediatelyValue =
    options.runImmediately !== undefined
      ? options.runImmediately
      : process.env.SECURITY_DETECTION_RUN_ON_START;

  return {
    enabled: parseBoolean(enabledValue),
    intervalMs: parseIntervalMs(intervalValue),
    runImmediately: parseBoolean(runImmediatelyValue),
  };
};

const sanitizeResult = (result) => ({
  ok: true,
  created: Number(result?.created) || 0,
  updated: Number(result?.updated) || 0,
  escalated: Number(result?.escalated) || 0,
  ruleErrors: Array.isArray(result?.errors) ? result.errors.length : 0,
});

const sanitizeError = (error) => ({
  ok: false,
  errorName: error?.name || "Error",
});

const recordSchedulerRun = async (doc) => {
  if (mongoose.connection.readyState !== 1) return;

  try {
    await SchedulerRun.create(doc);
  } catch (error) {
    console.error("Security detection scheduler run record failed", {
      errorName: error?.name || "Error",
    });
  }
};

const runSecurityDetectionTick = async (trigger = "manual") => {
  if (running) {
    console.log("Security detection run skipped (previous run in progress)");
    return;
  }

  running = true;
  const startedAtDate = new Date();
  const startedAt = startedAtDate.getTime();
  console.log("Security detection run started");

  const runDoc = {
    trigger,
    intervalMs: timer ? intervalMs : 0,
    startedAt: startedAtDate,
    expiresAt: new Date(
      startedAtDate.getTime() +
      SchedulerRun.SCHEDULER_RUN_RETENTION_DAYS * DAY_MS
    ),
  };

  try {
    const result = await detectionRunner();
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt;
    lastRunAt = finishedAt.toISOString();
    lastResult = sanitizeResult(result);

    runDoc.finishedAt = finishedAt;
    runDoc.durationMs = durationMs;
    runDoc.ok = true;
    runDoc.created = lastResult.created;
    runDoc.updated = lastResult.updated;
    runDoc.escalated = lastResult.escalated;
    runDoc.ruleErrors = lastResult.ruleErrors;

    console.log(
      `Security detection run completed (durationMs=${durationMs}, created=${lastResult.created}, updated=${lastResult.updated}, escalated=${lastResult.escalated}, ruleErrors=${lastResult.ruleErrors})`
    );
  } catch (error) {
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt;
    lastRunAt = finishedAt.toISOString();
    lastResult = sanitizeError(error);

    runDoc.finishedAt = finishedAt;
    runDoc.durationMs = durationMs;
    runDoc.ok = false;
    runDoc.errorName = lastResult.errorName;

    console.error(
      `Security detection run failed (durationMs=${durationMs}, error=${lastResult.errorName})`
    );
  } finally {
    running = false;
    await recordSchedulerRun(runDoc);
  }
};

const getSecuritySchedulerStatus = () => ({
  enabled,
  started,
  running,
  timerActive: timer !== null,
  intervalMs: timer ? intervalMs : null,
  lastRunAt,
  lastResult,
});

const handleSignal = (signal) => {
  console.log(`Security detection scheduler stopping (${signal})`);
  stopSecurityScheduler();
};

const registerSignalHandlers = () => {
  if (signalHandlers) return;

  const onSigint = () => handleSignal("SIGINT");
  const onSigterm = () => handleSignal("SIGTERM");

  process.on("SIGINT", onSigint);
  process.on("SIGTERM", onSigterm);

  signalHandlers = { onSigint, onSigterm };
};

const unregisterSignalHandlers = () => {
  if (!signalHandlers) return;

  process.removeListener("SIGINT", signalHandlers.onSigint);
  process.removeListener("SIGTERM", signalHandlers.onSigterm);
  signalHandlers = null;
};

const startSecurityScheduler = (options = {}) => {
  if (started) {
    return { ...getSecuritySchedulerStatus(), alreadyRunning: true };
  }

  const config = resolveConfig(options);
  enabled = config.enabled;

  if (!config.enabled) {
    return {
      ...getSecuritySchedulerStatus(),
      started: false,
      reason: "disabled",
      alreadyRunning: false,
    };
  }

  if (!config.intervalMs) {
    console.warn(
      "Security detection scheduler disabled: invalid interval configuration"
    );
    return {
      ...getSecuritySchedulerStatus(),
      started: false,
      reason: "invalid_interval",
      alreadyRunning: false,
    };
  }

  detectionRunner =
    typeof options.runner === "function" ? options.runner : runDetection;
  intervalMs = config.intervalMs;
  started = true;
  lastRunAt = null;
  lastResult = null;

  registerSignalHandlers();
  timer = setInterval(() => runSecurityDetectionTick("interval"), intervalMs);

  console.log(`Security detection scheduler started (intervalMs=${intervalMs})`);

  if (config.runImmediately) {
    runSecurityDetectionTick("startup");
  }

  return { ...getSecuritySchedulerStatus(), alreadyRunning: false };
};

const stopSecurityScheduler = () => {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }

  unregisterSignalHandlers();

  started = false;
  enabled = false;
  intervalMs = DEFAULT_INTERVAL_MS;
  lastRunAt = null;
  lastResult = null;
  detectionRunner = runDetection;
};

const getSecuritySchedulerConfig = () => resolveConfig({});

module.exports = {
  startSecurityScheduler,
  stopSecurityScheduler,
  getSecuritySchedulerStatus,
  getSecuritySchedulerConfig,
  runSecurityDetectionTick,
};
