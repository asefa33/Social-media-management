const assert = require("assert");
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const SecurityEvent = require("../models/SecurityEvent");
const SchedulerRun = require("../models/SchedulerRun");
const adminRoutes = require("../routes/adminRoutes");
const {
  startSecurityScheduler,
  stopSecurityScheduler,
  runSecurityDetectionTick,
} = require("../services/securityScheduler");

const SCRATCH_DB = "security_phase30_analytics_test";
const DAY_MS = 24 * 60 * 60 * 1000;

const scratchUri = () => {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is required");
  return uri.replace(/(mongodb(\+srv)?:\/\/[^/]+)\/[^?]*/, `$1/${SCRATCH_DB}`);
};

const startOfDayUTC = (date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
const dayKey = (date) => date.toISOString().slice(0, 10);
const dayStart = (offsetDays) =>
  new Date(startOfDayUTC(new Date()).getTime() - offsetDays * DAY_MS);
const atHour = (dayStartDate, hour) => new Date(dayStartDate.getTime() + hour * 3600000);

const collectKeys = (value, keys = new Set()) => {
  if (Array.isArray(value)) {
    value.forEach((item) => collectKeys(item, keys));
  } else if (value && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      keys.add(key);
      collectKeys(nested, keys);
    }
  }
  return keys;
};

const run = async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "phase30-analytics-secret";
  process.env.SECURITY_HMAC_SECRET =
    process.env.SECURITY_HMAC_SECRET || "phase30-analytics-hmac";
  process.env.SECURITY_DETECTION_ENABLED = "false";
  delete process.env.SECURITY_DETECTION_INTERVAL_MS;
  delete process.env.SECURITY_DETECTION_RUN_ON_START;

  await mongoose.connect(scratchUri());
  assert.strictEqual(
    mongoose.connection.name,
    SCRATCH_DB,
    "Refusing to run against a non-scratch database"
  );
  await mongoose.connection.dropDatabase();
  await Promise.all([
    User.ensureIndexes(),
    SecurityEvent.ensureIndexes(),
    SchedulerRun.ensureIndexes(),
  ]);

  const admin = await User.create({
    name: "Analytics Admin",
    email: "analytics-admin@example.com",
    password: "TestPassword123!",
    role: "admin",
  });
  const member = await User.create({
    name: "Analytics Member",
    email: "analytics-member@example.com",
    password: "TestPassword123!",
    role: "user",
  });

  const adminToken = jwt.sign({ id: admin._id }, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });
  const memberToken = jwt.sign({ id: member._id }, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });

  const app = express();
  app.use(express.json());
  app.use("/api/admin", adminRoutes);

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const request = async (method, path, { token, body } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
  };

  const sensitiveMarkers = {
    emailHash: "dummy-email-hash",
    ipHash: "dummy-ip-hash",
    userAgent: "dummy-user-agent",
    fingerprint: "dummy-fingerprint",
  };

  try {
    // Auth guard: unauthenticated request.
    let result = await request("GET", "/api/admin/security/analytics");
    assert.strictEqual(result.status, 401);

    // Empty database behavior + disabled scheduler health.
    result = await request("GET", "/api/admin/security/analytics", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.success, true);
    assert.strictEqual(result.data.data.overview.totalEvents, 0);
    assert.strictEqual(result.data.data.overview.totalAlerts, 0);
    assert.strictEqual(result.data.data.eventTrends.length, 30);
    assert.ok(result.data.data.eventTrends.every((row) => row.loginSuccesses === 0));
    assert.strictEqual(result.data.data.alertAnalytics.bySeverity.length, 5);
    assert.strictEqual(result.data.data.alertAnalytics.byStatus.length, 3);
    assert.strictEqual(result.data.data.alertAnalytics.byRule.length, 6);
    assert.strictEqual(result.data.data.scheduler.enabled, false);
    assert.strictEqual(result.data.data.scheduler.lastRun, null);
    assert.strictEqual(result.data.data.scheduler.lastSuccessfulRun, null);
    assert.strictEqual(result.data.data.scheduler.lastFailedRun, null);
    assert.strictEqual(result.data.data.scheduler.lastRunResult, null);

    // Seed known records on day0 (today) and day2 (two days ago).
    const day0 = dayStart(0);
    const day2 = dayStart(2);
    const expiresAt = new Date(Date.now() + 86400000);

    const eventSeeds = [
      { type: "auth.login.success", day: day0, hour: 1 },
      { type: "auth.login.success", day: day0, hour: 2 },
      { type: "auth.login.failure", day: day0, hour: 3 },
      { type: "auth.login.failure", day: day2, hour: 4 },
      { type: "authz.forbidden", day: day0, hour: 5 },
      { type: "authz.cross_company_attempt", day: day2, hour: 6 },
      { type: "ai.rate_limit.exceeded", day: day0, hour: 7 },
      { type: "auth.password_reset.request", day: day2, hour: 8 },
      { type: "company.updated", day: day0, hour: 9 },
    ];

    await SecurityEvent.collection.insertMany(
      eventSeeds.map((seed) => ({
        type: seed.type,
        kind: "event",
        severity: "info",
        outcome: "success",
        createdAt: atHour(seed.day, seed.hour),
        expiresAt,
        metadata: { reason: "analytics_test" },
        ...sensitiveMarkers,
      }))
    );

    const alertSeeds = [
      {
        type: "alert.login_failures",
        severity: "medium",
        alertStatus: "open",
        alertOpen: true,
        day: day0,
        hour: 1,
        reviewedAt: null,
      },
      {
        type: "alert.login_failures",
        severity: "high",
        alertStatus: "acknowledged",
        alertOpen: true,
        day: day0,
        hour: 2,
        reviewedAt: atHour(day0, 3),
      },
      {
        type: "alert.unauthorized_access",
        severity: "low",
        alertStatus: "resolved",
        alertOpen: false,
        day: day2,
        hour: 4,
        reviewedAt: atHour(day2, 5),
      },
      {
        type: "alert.cross_company",
        severity: "critical",
        alertStatus: "open",
        alertOpen: true,
        day: day2,
        hour: 6,
        reviewedAt: null,
      },
      {
        type: "alert.ai_rate_limit",
        severity: "medium",
        alertStatus: "resolved",
        alertOpen: false,
        day: day0,
        hour: 7,
        reviewedAt: atHour(day0, 8),
      },
    ];

    await SecurityEvent.collection.insertMany(
      alertSeeds.map((seed, index) => ({
        type: seed.type,
        kind: "alert",
        severity: seed.severity,
        outcome: "success",
        alertStatus: seed.alertStatus,
        alertOpen: seed.alertOpen,
        action: seed.type.replace(/^alert\./, ""),
        occurrenceCount: 1,
        windowEventCount: 1,
        lastSeenAt: atHour(seed.day, seed.hour),
        reviewedBy: seed.reviewedAt ? admin._id : undefined,
        reviewedAt: seed.reviewedAt,
        createdAt: atHour(seed.day, seed.hour),
        expiresAt,
        metadata: { reason: "analytics_test" },
        ...sensitiveMarkers,
        fingerprint: `fp-${index}`,
      }))
    );

    // Explicit date range covering day2..day0 (3 days).
    const fromKey = dayKey(day2);
    const toKey = dayKey(day0);
    result = await request(
      "GET",
      `/api/admin/security/analytics?from=${fromKey}&to=${toKey}`,
      { token: adminToken }
    );
    assert.strictEqual(result.status, 200);
    const analytics = result.data.data;
    assert.strictEqual(analytics.range.days, 3);
    assert.strictEqual(analytics.eventTrends.length, 3);
    assert.strictEqual(analytics.alertAnalytics.dailyCreated.length, 3);
    assert.strictEqual(analytics.alertAnalytics.dailyResolved.length, 3);

    assert.strictEqual(analytics.overview.totalEvents, 9);
    assert.strictEqual(analytics.overview.totalAlerts, 5);
    assert.strictEqual(analytics.overview.openAlerts, 2);
    assert.strictEqual(analytics.overview.acknowledgedAlerts, 1);
    assert.strictEqual(analytics.overview.resolvedAlerts, 2);
    assert.strictEqual(analytics.overview.highCriticalAlerts, 2);

    const day0Row = analytics.eventTrends.find((row) => row.date === toKey);
    const day1Row = analytics.eventTrends.find((row) => row.date === dayKey(dayStart(1)));
    const day2Row = analytics.eventTrends.find((row) => row.date === fromKey);

    assert.strictEqual(day0Row.loginSuccesses, 2);
    assert.strictEqual(day0Row.loginFailures, 1);
    assert.strictEqual(day0Row.authorizationDenials, 1);
    assert.strictEqual(day0Row.crossCompanyAttempts, 0);
    assert.strictEqual(day0Row.aiRateLimits, 1);
    assert.strictEqual(day0Row.passwordResetRequests, 0);

    assert.strictEqual(day1Row.loginSuccesses, 0);
    assert.strictEqual(day1Row.loginFailures, 0);
    assert.strictEqual(day1Row.authorizationDenials, 0);
    assert.strictEqual(day1Row.crossCompanyAttempts, 0);
    assert.strictEqual(day1Row.aiRateLimits, 0);
    assert.strictEqual(day1Row.passwordResetRequests, 0);

    assert.strictEqual(day2Row.loginSuccesses, 0);
    assert.strictEqual(day2Row.loginFailures, 1);
    assert.strictEqual(day2Row.authorizationDenials, 0);
    assert.strictEqual(day2Row.crossCompanyAttempts, 1);
    assert.strictEqual(day2Row.aiRateLimits, 0);
    assert.strictEqual(day2Row.passwordResetRequests, 1);

    const severityMap = new Map(
      analytics.alertAnalytics.bySeverity.map((row) => [row.severity, row.count])
    );
    assert.strictEqual(severityMap.get("medium"), 2);
    assert.strictEqual(severityMap.get("high"), 1);
    assert.strictEqual(severityMap.get("low"), 1);
    assert.strictEqual(severityMap.get("critical"), 1);
    assert.strictEqual(severityMap.get("info"), 0);

    const statusMap = new Map(
      analytics.alertAnalytics.byStatus.map((row) => [row.status, row.count])
    );
    assert.strictEqual(statusMap.get("open"), 2);
    assert.strictEqual(statusMap.get("acknowledged"), 1);
    assert.strictEqual(statusMap.get("resolved"), 2);

    const ruleMap = new Map(
      analytics.alertAnalytics.byRule.map((row) => [row.rule, row.count])
    );
    assert.strictEqual(ruleMap.get("login_failures"), 2);
    assert.strictEqual(ruleMap.get("unauthorized_access"), 1);
    assert.strictEqual(ruleMap.get("cross_company"), 1);
    assert.strictEqual(ruleMap.get("ai_rate_limit"), 1);
    assert.strictEqual(ruleMap.get("password_reset"), 0);
    assert.strictEqual(ruleMap.get("privileged_change"), 0);

    const createdDay0 = analytics.alertAnalytics.dailyCreated.find(
      (row) => row.date === toKey
    );
    const createdDay2 = analytics.alertAnalytics.dailyCreated.find(
      (row) => row.date === fromKey
    );
    const resolvedDay0 = analytics.alertAnalytics.dailyResolved.find(
      (row) => row.date === toKey
    );
    const resolvedDay2 = analytics.alertAnalytics.dailyResolved.find(
      (row) => row.date === fromKey
    );
    assert.strictEqual(createdDay0.count, 3);
    assert.strictEqual(createdDay2.count, 2);
    assert.strictEqual(resolvedDay0.count, 1);
    assert.strictEqual(resolvedDay2.count, 1);

    // Invalid ranges and formats.
    result = await request(
      "GET",
      `/api/admin/security/analytics?from=${toKey}&to=${fromKey}`,
      { token: adminToken }
    );
    assert.strictEqual(result.status, 400);

    result = await request("GET", "/api/admin/security/analytics?from=not-a-date", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 400);

    // Default range is 30 days.
    result = await request("GET", "/api/admin/security/analytics", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.range.days, 30);

    // Sensitive-field exclusion.
    const responseText = JSON.stringify(result.data);
    assert.ok(!responseText.includes(sensitiveMarkers.emailHash));
    assert.ok(!responseText.includes(sensitiveMarkers.ipHash));
    assert.ok(!responseText.includes(sensitiveMarkers.userAgent));
    assert.ok(!responseText.includes(sensitiveMarkers.fingerprint));
    const responseKeys = collectKeys(result.data.data);
    for (const key of [
      "password",
      "token",
      "secret",
      "authorization",
      "cookie",
      "otp",
      "credential",
      "emailHash",
      "ipHash",
      "userAgent",
      "fingerprint",
    ]) {
      assert.ok(!responseKeys.has(key), `unexpected sensitive key: ${key}`);
    }

    // Auth guard: non-admin request (records an authz.forbidden event).
    result = await request("GET", "/api/admin/security/analytics", {
      token: memberToken,
    });
    assert.strictEqual(result.status, 403);

    // Scheduler health after successful and failed runs.
    process.env.SECURITY_DETECTION_ENABLED = "true";
    process.env.SECURITY_DETECTION_INTERVAL_MS = "60000";
    process.env.SECURITY_DETECTION_RUN_ON_START = "false";

    let schedulerCalls = 0;
    const runner = async () => {
      schedulerCalls += 1;
      if (schedulerCalls === 1) {
        return { created: 1, updated: 0, escalated: 0, errors: [] };
      }
      throw new Error("scheduler-secret-detail");
    };

    startSecurityScheduler({ enabled: true, intervalMs: 60000, runner });
    await runSecurityDetectionTick("manual");
    await runSecurityDetectionTick("manual");
    stopSecurityScheduler();

    result = await request("GET", "/api/admin/security/analytics", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    const scheduler = result.data.data.scheduler;
    assert.strictEqual(scheduler.enabled, true);
    assert.strictEqual(scheduler.intervalMs, 60000);
    assert.strictEqual(scheduler.started, false);
    assert.strictEqual(scheduler.running, false);
    assert.strictEqual(scheduler.timerActive, false);

    assert.ok(scheduler.lastSuccessfulRun);
    assert.strictEqual(scheduler.lastSuccessfulRun.ok, true);
    assert.strictEqual(scheduler.lastSuccessfulRun.created, 1);

    assert.ok(scheduler.lastFailedRun);
    assert.strictEqual(scheduler.lastFailedRun.ok, false);
    assert.strictEqual(scheduler.lastFailedRun.errorName, "Error");

    assert.ok(scheduler.lastRun);
    assert.strictEqual(scheduler.lastRun.ok, false);
    assert.strictEqual(scheduler.lastRunResult.ok, false);
    assert.strictEqual(scheduler.lastRunResult.errorName, "Error");
    assert.strictEqual(typeof scheduler.lastRunDurationMs, "number");

    const schedulerText = JSON.stringify(scheduler);
    assert.ok(!schedulerText.includes("scheduler-secret-detail"));

    console.log("security-phase30-analytics-smoke: all checks passed");
  } finally {
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
};

run().catch(async (error) => {
  stopSecurityScheduler();
  try {
    await mongoose.disconnect();
  } catch { }
  console.error("security-phase30-analytics-smoke failed:", error.stack || error.message);
  process.exit(1);
});
