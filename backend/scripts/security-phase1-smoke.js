const assert = require("assert");

process.env.SECURITY_HMAC_SECRET = "phase1-smoke-secret";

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
  // Metadata whitelist strips secrets and non-whitelisted keys.
  const sanitized = sanitizeMetadata({
    reason: "invalid_credentials",
    attempts: 3,
    path: "/api/auth/login",
    password: "super-secret",
    token: "jwt-token",
    otp: "123456",
    nested: { a: 1 },
  });

  assert.strictEqual(sanitized.reason, "invalid_credentials");
  assert.strictEqual(sanitized.attempts, 3);
  assert.strictEqual(sanitized.path, "/api/auth/login");
  assert.strictEqual(sanitized.password, undefined);
  assert.strictEqual(sanitized.token, undefined);
  assert.strictEqual(sanitized.otp, undefined);
  assert.strictEqual(sanitized.nested, undefined);

  // Long strings are truncated.
  const long = sanitizeMetadata({ reason: "x".repeat(500) });
  assert.strictEqual(long.reason.length, 200);

  // HMAC hashing does not expose raw values and requires the secret.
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

  // Invalid inputs return failure without throwing or touching the DB.
  const badEvent = await recordSecurityEvent({});
  assert.deepStrictEqual(badEvent, { ok: false });

  const badAudit = await recordAuditLog({});
  assert.deepStrictEqual(badAudit, { ok: false });

  // Model validation accepts a minimal valid event and rejects bad enums.
  const validEvent = new SecurityEvent({
    type: "auth.login.failure",
    severity: "low",
    outcome: "failure",
    expiresAt: new Date(Date.now() + 86400000),
  });
  await validEvent.validate();

  const invalidEvent = new SecurityEvent({
    type: "auth.login.failure",
    severity: "not-a-severity",
    outcome: "failure",
    expiresAt: new Date(Date.now() + 86400000),
  });
  await assert.rejects(() => invalidEvent.validate());

  const validAudit = new AuditLog({
    action: "auth.login",
    outcome: "success",
    expiresAt: new Date(Date.now() + 86400000),
  });
  await validAudit.validate();

  console.log("security-phase1-smoke: all checks passed");
};

run().catch((error) => {
  console.error("security-phase1-smoke failed:", error.message);
  process.exit(1);
});
