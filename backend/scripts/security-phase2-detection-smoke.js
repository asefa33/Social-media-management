const assert = require("assert");
require("dotenv").config();
const mongoose = require("mongoose");
const SecurityEvent = require("../models/SecurityEvent");
const AuditLog = require("../models/AuditLog");
const {
  runDetection,
  upsertAlert,
  severityForCount,
  fingerprintFor,
  windowStartFor,
} = require("../services/securityDetection");
const { sanitizeMetadata } = require("../services/securityService");

const scratchUri = () =>
  process.env.MONGO_URI.replace(/(mongodb(\+srv)?:\/\/[^/]+)\/[^?]*/, "$1/security_phase2_detection_test");

const run = async () => {
  // Pure helpers.
  const t = [{ min: 5, severity: "medium" }, { min: 10, severity: "high" }];
  assert.strictEqual(severityForCount(4, t), null);
  assert.strictEqual(severityForCount(5, t), "medium");
  assert.strictEqual(severityForCount(10, t), "high");
  assert.strictEqual(fingerprintFor("login_failures", "email", "h"), "alert:login_failures:email:h");
  assert.strictEqual(fingerprintFor("login_failures", "email", "h"), fingerprintFor("login_failures", "email", "h"));
  assert.notStrictEqual(fingerprintFor("login_failures", "email", "h"), fingerprintFor("login_failures", "ip", "h"));
  const ws = windowStartFor(10, new Date("2026-01-01T00:07:30Z"));
  assert.strictEqual(ws.toISOString(), "2026-01-01T00:00:00.000Z");
  const meta = sanitizeMetadata({ count: 5, threshold: 10, windowMinutes: 10, password: "x", token: "y" });
  assert.strictEqual(meta.count, 5);
  assert.strictEqual(meta.password, undefined);
  assert.strictEqual(meta.token, undefined);

  await mongoose.connect(scratchUri());
  await mongoose.connection.dropDatabase();
  await SecurityEvent.ensureIndexes();
  await AuditLog.ensureIndexes();

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 86400000);
  const seed = (n) =>
    SecurityEvent.insertMany(
      Array.from({ length: n }, () => ({
        type: "auth.login.failure",
        kind: "event",
        emailHash: "testhash",
        outcome: "failure",
        createdAt: now,
        expiresAt,
      }))
    );

  await seed(5);
  let res = await runDetection();
  assert.ok(res.errors.length === 0, JSON.stringify(res.errors));
  const fp = "alert:login_failures:email:testhash";
  let alerts = await SecurityEvent.find({ fingerprint: fp, kind: "alert" }).lean();
  assert.strictEqual(alerts.length, 1);
  assert.strictEqual(alerts[0].severity, "medium");
  assert.strictEqual(alerts[0].occurrenceCount, 1);
  assert.strictEqual(alerts[0].alertOpen, true);
  assert.strictEqual(alerts[0].windowEventCount, 5);
  assert.ok(!JSON.stringify(alerts[0].metadata).includes("password"));

  res = await runDetection();
  alerts = await SecurityEvent.find({ fingerprint: fp, kind: "alert" }).lean();
  assert.strictEqual(alerts.length, 1);
  assert.strictEqual(alerts[0].occurrenceCount, 2);

  await seed(5);
  res = await runDetection();
  alerts = await SecurityEvent.find({ fingerprint: fp, kind: "alert" }).lean();
  assert.strictEqual(alerts.length, 1);
  assert.strictEqual(alerts[0].severity, "high");
  assert.strictEqual(alerts[0].windowEventCount, 10);

  // Concurrent upserts for same fingerprint must yield one open alert.
  const concFp = "alert:concurrent:test";
  await Promise.all(
    Array.from({ length: 5 }, () =>
      upsertAlert({
        rule: "concurrent",
        fingerprint: concFp,
        severity: "medium",
        windowEventCount: 1,
        windowStartedAt: windowStartFor(10, now),
        metadata: { reason: "concurrency_test" },
      })
    )
  );
  const conc = await SecurityEvent.find({ fingerprint: concFp, kind: "alert", alertOpen: true }).lean();
  assert.strictEqual(conc.length, 1);

  // Resolved recurrence creates a new generation without overwriting history.
  await SecurityEvent.updateOne({ fingerprint: fp, kind: "alert", alertOpen: true }, { $set: { alertOpen: false, alertStatus: "resolved", reviewedAt: new Date() } });
  await upsertAlert({
    rule: "login_failures",
    fingerprint: fp,
    severity: "medium",
    windowEventCount: 5,
    windowStartedAt: windowStartFor(10, now),
    metadata: { reason: "failed_login_threshold" },
  });
  const gens = await SecurityEvent.find({ fingerprint: fp, kind: "alert" }).sort({ createdAt: 1 }).lean();
  assert.strictEqual(gens.length, 2);
  assert.strictEqual(gens[0].alertStatus, "resolved");
  assert.strictEqual(gens[1].alertOpen, true);

  const auditCount = await AuditLog.countDocuments({ action: { $in: ["security.alert.created", "security.alert.escalated"] } });
  assert.ok(auditCount >= 2, `auditCount=${auditCount}`);

  const empty = await runDetection();
  assert.ok(empty && Array.isArray(empty.errors));

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log("security-phase2-detection-smoke: all checks passed");
};

run().catch(async (e) => {
  try { await mongoose.disconnect(); } catch {}
  console.error("security-phase2-detection-smoke failed:", e.message);
  process.exit(1);
});
