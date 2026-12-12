const assert = require("assert");
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const SecurityEvent = require("../models/SecurityEvent");
const AuditLog = require("../models/AuditLog");
const adminRoutes = require("../routes/adminRoutes");

const SCRATCH_DB = "security_phase24_alert_api_test";

const scratchUri = () => {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is required");
  return uri.replace(/(mongodb(\+srv)?:\/\/[^/]+)\/[^?]*/, `$1/${SCRATCH_DB}`);
};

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
  process.env.JWT_SECRET = process.env.JWT_SECRET || "phase24-alert-api-secret";
  process.env.SECURITY_HMAC_SECRET =
    process.env.SECURITY_HMAC_SECRET || "phase24-alert-api-hmac";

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
    AuditLog.ensureIndexes(),
  ]);

  const admin = await User.create({
    name: "Alert API Admin",
    email: "alert-api-admin@example.com",
    password: "TestPassword123!",
    role: "admin",
  });
  const member = await User.create({
    name: "Alert API Member",
    email: "alert-api-member@example.com",
    password: "TestPassword123!",
    role: "user",
  });

  const adminToken = jwt.sign({ id: admin._id }, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });
  const memberToken = jwt.sign({ id: member._id }, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });

  const expiresAt = new Date(Date.now() + 86400000);
  const now = new Date();
  const sensitiveMarkers = {
    emailHash: "dummy-email-hash",
    ipHash: "dummy-ip-hash",
    userAgent: "dummy-user-agent",
  };

  const alerts = await SecurityEvent.insertMany([
    {
      type: "alert.login_failures",
      kind: "alert",
      severity: "medium",
      outcome: "success",
      alertStatus: "open",
      alertOpen: true,
      fingerprint: "fp-login-medium",
      occurrenceCount: 2,
      windowEventCount: 5,
      lastSeenAt: now,
      expiresAt,
      metadata: { reason: "test", count: 5 },
      ...sensitiveMarkers,
    },
    {
      type: "alert.login_failures",
      kind: "alert",
      severity: "high",
      outcome: "success",
      alertStatus: "open",
      alertOpen: true,
      fingerprint: "fp-login-high",
      occurrenceCount: 1,
      windowEventCount: 10,
      lastSeenAt: now,
      expiresAt,
      metadata: { reason: "test", count: 10 },
      ...sensitiveMarkers,
    },
    {
      type: "alert.unauthorized_access",
      kind: "alert",
      severity: "low",
      outcome: "success",
      alertStatus: "acknowledged",
      alertOpen: true,
      fingerprint: "fp-authz-low",
      occurrenceCount: 3,
      windowEventCount: 3,
      lastSeenAt: now,
      reviewedBy: admin._id,
      reviewedAt: now,
      expiresAt,
      metadata: { reason: "test" },
      ...sensitiveMarkers,
    },
    {
      type: "alert.cross_company",
      kind: "alert",
      severity: "critical",
      outcome: "success",
      alertStatus: "resolved",
      alertOpen: false,
      fingerprint: "fp-cross-critical",
      occurrenceCount: 1,
      windowEventCount: 3,
      lastSeenAt: now,
      reviewedBy: admin._id,
      reviewedAt: now,
      expiresAt,
      metadata: { reason: "test" },
      ...sensitiveMarkers,
    },
  ]);

  await SecurityEvent.create({
    type: "auth.login.failure",
    kind: "event",
    severity: "high",
    outcome: "failure",
    expiresAt,
    metadata: { reason: "test" },
    ...sensitiveMarkers,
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

  try {
    let result = await request("GET", "/api/admin/security/alerts");
    assert.strictEqual(result.status, 401);

    result = await request("PATCH", `/api/admin/security/alerts/${alerts[0]._id}`, {
      body: { alertStatus: "acknowledged" },
    });
    assert.strictEqual(result.status, 401);

    result = await request("GET", "/api/admin/security/alerts", {
      token: memberToken,
    });
    assert.strictEqual(result.status, 403);

    result = await request("PATCH", `/api/admin/security/alerts/${alerts[0]._id}`, {
      token: memberToken,
      body: { alertStatus: "acknowledged" },
    });
    assert.strictEqual(result.status, 403);

    result = await request("GET", "/api/admin/security/alerts", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.success, true);
    assert.strictEqual(result.data.data.total, 4);
    assert.strictEqual(result.data.data.alerts.length, 4);
    assert.ok(result.data.data.alerts.every((alert) => alert.kind === "alert"));
    assert.ok(
      !result.data.data.alerts.some((alert) => alert.type === "auth.login.failure")
    );

    const sample = result.data.data.alerts[0];
    for (const key of ["fingerprint", "emailHash", "ipHash", "userAgent"]) {
      assert.ok(!(key in sample), `unexpected sensitive key: ${key}`);
    }

    const responseText = JSON.stringify(result.data);
    assert.ok(!responseText.includes(sensitiveMarkers.emailHash));
    assert.ok(!responseText.includes(sensitiveMarkers.ipHash));
    assert.ok(!responseText.includes(sensitiveMarkers.userAgent));

    const responseKeys = collectKeys(result.data.data.alerts);
    for (const key of ["password", "token", "secret", "authorization", "cookie", "otp", "credential"]) {
      assert.ok(!responseKeys.has(key), `unexpected sensitive key: ${key}`);
    }

    result = await request("GET", "/api/admin/security/alerts?limit=2&page=1", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.alerts.length, 2);
    assert.strictEqual(result.data.data.total, 4);
    assert.strictEqual(result.data.data.page, 1);
    assert.strictEqual(result.data.data.limit, 2);

    result = await request("GET", "/api/admin/security/alerts?limit=2&page=2", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.alerts.length, 2);

    result = await request("GET", "/api/admin/security/alerts?limit=101", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.limit, 100);

    result = await request("GET", "/api/admin/security/alerts?severity=high", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.total, 1);
    assert.ok(result.data.data.alerts.every((alert) => alert.severity === "high"));

    result = await request("GET", "/api/admin/security/alerts?alertStatus=open", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.total, 2);
    assert.ok(
      result.data.data.alerts.every((alert) => alert.alertStatus === "open")
    );

    result = await request("GET", "/api/admin/security/alerts?type=login_failures", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.total, 2);
    assert.ok(
      result.data.data.alerts.every((alert) => alert.type === "alert.login_failures")
    );

    result = await request(
      "GET",
      "/api/admin/security/alerts?type=alert.unauthorized_access",
      { token: adminToken }
    );
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.total, 1);
    assert.strictEqual(
      result.data.data.alerts[0].type,
      "alert.unauthorized_access"
    );

    result = await request("GET", "/api/admin/security/alerts?type=bogus_rule", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 400);

    result = await request("GET", "/api/admin/security/alerts?severity=bogus", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 400);

    result = await request("GET", "/api/admin/security/alerts?alertStatus=bogus", {
      token: adminToken,
    });
    assert.strictEqual(result.status, 400);

    result = await request("PATCH", "/api/admin/security/alerts/not-an-object-id", {
      token: adminToken,
      body: { alertStatus: "acknowledged" },
    });
    assert.strictEqual(result.status, 404);

    result = await request("PATCH", `/api/admin/security/alerts/${alerts[0]._id}`, {
      token: adminToken,
      body: { alertStatus: "open" },
    });
    assert.strictEqual(result.status, 400);

    const target = alerts[0];
    result = await request("PATCH", `/api/admin/security/alerts/${target._id}`, {
      token: adminToken,
      body: {
        alertStatus: "acknowledged",
        fingerprint: "evil-fingerprint",
        severity: "critical",
        occurrenceCount: 999,
        windowEventCount: 999,
        alertOpen: false,
        reviewedBy: member._id.toString(),
      },
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.alert.alertStatus, "acknowledged");
    assert.strictEqual(result.data.data.alert.alertOpen, true);
    assert.strictEqual(
      String(result.data.data.alert.reviewedBy),
      String(admin._id)
    );

    let dbAlert = await SecurityEvent.findById(target._id).lean();
    assert.strictEqual(dbAlert.fingerprint, "fp-login-medium");
    assert.strictEqual(dbAlert.severity, "medium");
    assert.strictEqual(dbAlert.occurrenceCount, 2);
    assert.strictEqual(dbAlert.windowEventCount, 5);
    assert.strictEqual(dbAlert.alertOpen, true);
    assert.strictEqual(String(dbAlert.reviewedBy), String(admin._id));

    result = await request("PATCH", `/api/admin/security/alerts/${target._id}`, {
      token: adminToken,
      body: { alertStatus: "resolved" },
    });
    assert.strictEqual(result.status, 200);
    assert.strictEqual(result.data.data.alert.alertStatus, "resolved");
    assert.strictEqual(result.data.data.alert.alertOpen, false);

    dbAlert = await SecurityEvent.findById(target._id).lean();
    assert.strictEqual(dbAlert.alertStatus, "resolved");
    assert.strictEqual(dbAlert.alertOpen, false);

    const ackAudit = await AuditLog.findOne({
      action: "security.alert.acknowledged",
      resourceId: String(target._id),
    }).lean();
    assert.ok(ackAudit, "missing acknowledgement audit log");
    assert.strictEqual(String(ackAudit.actorUserId), String(admin._id));

    const resolveAudit = await AuditLog.findOne({
      action: "security.alert.resolved",
      resourceId: String(target._id),
    }).lean();
    assert.ok(resolveAudit, "missing resolution audit log");
    assert.strictEqual(String(resolveAudit.actorUserId), String(admin._id));

    console.log("security-phase24-alert-api-smoke: all checks passed");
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
  try {
    await mongoose.disconnect();
  } catch {}
  console.error("security-phase24-alert-api-smoke failed:", error.message);
  process.exit(1);
});
