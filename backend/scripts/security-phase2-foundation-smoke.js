const assert = require("assert");

process.env.SECURITY_HMAC_SECRET = "phase2-foundation-smoke-secret";

const {
  sanitizeMetadata,
  hashEmail,
  hashIp,
  recordSecurityEvent,
  recordAuditLog,
} = require("../services/securityService");
const SecurityEvent = require("../models/SecurityEvent");
const AuditLog = require("../models/AuditLog");

const run = async () => {
  // Schema defaults and validation for alert foundation fields.
  const eventDoc = new SecurityEvent({
    type: "test.foundation",
    expiresAt: new Date(Date.now() + 86400000),
  });
  assert.strictEqual(eventDoc.kind, "event");
  assert.strictEqual(eventDoc.occurrenceCount, 1);
  assert.strictEqual(eventDoc.fingerprint, "");
  assert.strictEqual(eventDoc.lastSeenAt, undefined);
  await eventDoc.validate();

  const alertDoc = new SecurityEvent({
    type: "alert.test",
    kind: "alert",
    fingerprint: "alert:test:subject",
    occurrenceCount: 3,
    lastSeenAt: new Date(),
    expiresAt: new Date(Date.now() + 86400000),
  });
  await alertDoc.validate();
  assert.strictEqual(alertDoc.kind, "alert");
  assert.strictEqual(alertDoc.occurrenceCount, 3);

  const invalidKind = new SecurityEvent({
    type: "test.foundation",
    kind: "not-a-kind",
    expiresAt: new Date(Date.now() + 86400000),
  });
  await assert.rejects(() => invalidKind.validate());

  // Metadata whitelist keeps safe fields and strips secrets.
  const sanitized = sanitizeMetadata({
    count: 5,
    threshold: 10,
    windowMinutes: 60,
    distinctCompanies: 3,
    resourceType: "company_member",
    resourceId: "abc123",
    reason: "rate_limit",
    windowType: "hour",
    companyRole: "admin",
    status: "suspended",
    password: "secret",
    token: "jwt",
    otp: "123456",
    cookie: "session=abc",
    authorization: "Bearer xyz",
    email: "user@example.com",
    ip: "203.0.113.1",
    body: { nested: true },
  });

  assert.strictEqual(sanitized.count, 5);
  assert.strictEqual(sanitized.threshold, 10);
  assert.strictEqual(sanitized.windowMinutes, 60);
  assert.strictEqual(sanitized.distinctCompanies, 3);
  assert.strictEqual(sanitized.resourceType, "company_member");
  assert.strictEqual(sanitized.resourceId, "abc123");
  assert.strictEqual(sanitized.reason, "rate_limit");
  assert.strictEqual(sanitized.windowType, "hour");
  assert.strictEqual(sanitized.companyRole, "admin");
  assert.strictEqual(sanitized.status, "suspended");
  assert.strictEqual(sanitized.password, undefined);
  assert.strictEqual(sanitized.token, undefined);
  assert.strictEqual(sanitized.otp, undefined);
  assert.strictEqual(sanitized.cookie, undefined);
  assert.strictEqual(sanitized.authorization, undefined);
  assert.strictEqual(sanitized.email, undefined);
  assert.strictEqual(sanitized.ip, undefined);
  assert.strictEqual(sanitized.body, undefined);

  // HMAC hashing never exposes raw values.
  const emailHash = hashEmail("User@Example.com");
  assert.match(emailHash, /^[a-f0-9]{64}$/);
  assert.ok(!emailHash.includes("user@example.com"));
  const ipHash = hashIp("203.0.113.10");
  assert.match(ipHash, /^[a-f0-9]{64}$/);
  assert.ok(!ipHash.includes("203.0.113.10"));

  const previousSecret = process.env.SECURITY_HMAC_SECRET;
  process.env.SECURITY_HMAC_SECRET = "";
  assert.strictEqual(hashEmail("user@example.com"), "");
  assert.strictEqual(hashIp("203.0.113.10"), "");
  process.env.SECURITY_HMAC_SECRET = previousSecret;

  // AI rate-limit event shape validates and keeps only safe metadata.
  const aiMetadata = sanitizeMetadata({
    windowType: "hour",
    threshold: 10,
    windowMinutes: 60,
  });
  assert.deepStrictEqual(aiMetadata, {
    windowType: "hour",
    threshold: 10,
    windowMinutes: 60,
  });
  const aiEvent = new SecurityEvent({
    type: "ai.rate_limit.exceeded",
    severity: "medium",
    outcome: "denied",
    metadata: aiMetadata,
    expiresAt: new Date(Date.now() + 86400000),
  });
  await aiEvent.validate();

  // Company/member event shapes validate.
  const memberMetadata = sanitizeMetadata({
    companyRole: "admin",
    status: "suspended",
    resourceType: "company_member",
    resourceId: "member-1",
  });
  assert.strictEqual(memberMetadata.companyRole, "admin");
  assert.strictEqual(memberMetadata.status, "suspended");
  const memberEvent = new SecurityEvent({
    type: "company.member.role_changed",
    severity: "medium",
    outcome: "success",
    metadata: memberMetadata,
    expiresAt: new Date(Date.now() + 86400000),
  });
  await memberEvent.validate();

  const companyEvent = new SecurityEvent({
    type: "company.updated",
    severity: "low",
    outcome: "success",
    metadata: { status: "active" },
    expiresAt: new Date(Date.now() + 86400000),
  });
  await companyEvent.validate();

  // Logging failures never throw for invalid input (no DB touched).
  assert.deepStrictEqual(await recordSecurityEvent({}), { ok: false });
  assert.deepStrictEqual(await recordAuditLog({}), { ok: false });

  // AuditLog still validates append-only shape.
  const audit = new AuditLog({
    action: "company.member.added",
    outcome: "success",
    expiresAt: new Date(Date.now() + 86400000),
  });
  await audit.validate();

  console.log("security-phase2-foundation-smoke: all checks passed");
};

run().catch((error) => {
  console.error("security-phase2-foundation-smoke failed:", error.message);
  process.exit(1);
});
