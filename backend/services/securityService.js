const crypto = require("crypto");
const mongoose = require("mongoose");
const SecurityEvent = require("../models/SecurityEvent");
const AuditLog = require("../models/AuditLog");

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_METADATA_BYTES = 2000;
const MAX_STRING_LENGTH = 200;

const EVENT_SEVERITIES = ["info", "low", "medium", "high", "critical"];
const EVENT_OUTCOMES = ["success", "failure", "denied", "requested"];
const EVENT_ALERT_STATUSES = ["open", "acknowledged", "resolved"];
const KIND_VALUES = ["event", "alert"];
const AUDIT_OUTCOMES = ["success", "failure", "denied"];

const ALLOWED_METADATA_KEYS = new Set([
  "reason",
  "role",
  "companyRole",
  "requiredRole",
  "requiredRoles",
  "status",
  "method",
  "path",
  "limit",
  "page",
  "count",
  "windowType",
  "scope",
  "provider",
  "model",
  "errorCategory",
  "statusCode",
  "attempts",
  "remaining",
  "resource",
  "threshold",
  "windowMinutes",
  "distinctCompanies",
  "resourceType",
  "resourceId",
  "documentId",
  "chunkCount",
  "sourceType",
  "externalCount",
  "fileSizeBytes",
  "mimeType",
]);

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const truncate = (value, max = MAX_STRING_LENGTH) => {
  const text = String(value ?? "").trim();
  return text.length > max ? text.slice(0, max) : text;
};

const getHmacSecret = () => {
  const secret = process.env.SECURITY_HMAC_SECRET;
  return typeof secret === "string" && secret.trim() ? secret.trim() : "";
};

const hashValue = (value) => {
  const secret = getHmacSecret();
  const normalized = String(value ?? "").trim();

  if (!secret || !normalized) return "";

  return crypto.createHmac("sha256", secret).update(normalized).digest("hex");
};

const hashEmail = (email) =>
  hashValue(String(email ?? "").trim().toLowerCase());

const hashIp = (ip) => hashValue(ip);

const toObjectId = (value) => {
  if (!value) return undefined;
  if (value instanceof mongoose.Types.ObjectId) return value;
  if (typeof value === "string" && mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }
  return undefined;
};

const sanitizeMetadata = (input) => {
  if (!isPlainObject(input)) return {};

  const sanitized = {};

  for (const [key, value] of Object.entries(input)) {
    if (!ALLOWED_METADATA_KEYS.has(key)) continue;

    if (typeof value === "string") {
      sanitized[key] = truncate(value, MAX_STRING_LENGTH);
    } else if (typeof value === "number" && Number.isFinite(value)) {
      sanitized[key] = value;
    } else if (typeof value === "boolean" || value === null) {
      sanitized[key] = value;
    }
  }

  let serialized = "";
  try {
    serialized = JSON.stringify(sanitized);
  } catch {
    return {};
  }

  while (serialized.length > MAX_METADATA_BYTES && Object.keys(sanitized).length > 0) {
    const lastKey = Object.keys(sanitized).pop();
    delete sanitized[lastKey];
    try {
      serialized = JSON.stringify(sanitized);
    } catch {
      return {};
    }
  }

  return serialized.length <= MAX_METADATA_BYTES ? sanitized : {};
};

const retentionDays = (envName, fallback) => {
  const value = parseInt(process.env[envName], 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const expiresAtFor = (days) => new Date(Date.now() + days * DAY_MS);

const pickEnum = (value, allowed, fallback) =>
  allowed.includes(value) ? value : fallback;

const buildSecurityDoc = (input = {}) => {
  const type = truncate(input.type, 100);

  if (!type) return null;

  const doc = {
    type,
    severity: pickEnum(input.severity, EVENT_SEVERITIES, "info"),
    outcome: pickEnum(input.outcome, EVENT_OUTCOMES, "success"),
    action: truncate(input.action, 100),
    resourceType: truncate(input.resourceType, 100),
    resourceId: truncate(input.resourceId, 100),
    emailHash: hashEmail(input.email),
    ipHash: hashIp(input.ip),
    userAgent: truncate(input.userAgent, 300),
    metadata: sanitizeMetadata(input.metadata),
    alertStatus: pickEnum(input.alertStatus, EVENT_ALERT_STATUSES, "open"),
    kind: pickEnum(input.kind, KIND_VALUES, "event"),
    occurrenceCount:
      Number.isFinite(input.occurrenceCount) && input.occurrenceCount >= 1
        ? Math.floor(input.occurrenceCount)
        : 1,
    expiresAt:
      input.expiresAt instanceof Date && !Number.isNaN(input.expiresAt.getTime())
        ? input.expiresAt
        : expiresAtFor(retentionDays("SECURITY_EVENT_RETENTION_DAYS", 90)),
  };

  const fingerprint = truncate(input.fingerprint, 200);
  if (fingerprint) doc.fingerprint = fingerprint;
  if (input.lastSeenAt instanceof Date && !Number.isNaN(input.lastSeenAt.getTime())) {
    doc.lastSeenAt = input.lastSeenAt;
  }

  const actorUserId = toObjectId(input.actorUserId);
  const subjectUserId = toObjectId(input.subjectUserId);
  const companyId = toObjectId(input.companyId);
  const reviewedBy = toObjectId(input.reviewedBy);

  if (actorUserId) doc.actorUserId = actorUserId;
  if (subjectUserId) doc.subjectUserId = subjectUserId;
  if (companyId) doc.companyId = companyId;
  if (reviewedBy) doc.reviewedBy = reviewedBy;
  if (input.reviewedAt instanceof Date && !Number.isNaN(input.reviewedAt.getTime())) {
    doc.reviewedAt = input.reviewedAt;
  }

  return doc;
};

const buildAuditDoc = (input = {}) => {
  const action = truncate(input.action, 100);

  if (!action) return null;

  const doc = {
    action,
    resourceType: truncate(input.resourceType, 100),
    resourceId: truncate(input.resourceId, 100),
    outcome: pickEnum(input.outcome, AUDIT_OUTCOMES, "success"),
    metadata: sanitizeMetadata(input.metadata),
    ipHash: hashIp(input.ip),
    expiresAt:
      input.expiresAt instanceof Date && !Number.isNaN(input.expiresAt.getTime())
        ? input.expiresAt
        : expiresAtFor(retentionDays("AUDIT_LOG_RETENTION_DAYS", 365)),
  };

  const actorUserId = toObjectId(input.actorUserId);
  const companyId = toObjectId(input.companyId);

  if (actorUserId) doc.actorUserId = actorUserId;
  if (companyId) doc.companyId = companyId;

  return doc;
};

const recordSecurityEvent = async (input = {}) => {
  try {
    const doc = buildSecurityDoc(input);

    if (!doc) return { ok: false };

    await SecurityEvent.create(doc);
    return { ok: true };
  } catch {
    return { ok: false };
  }
};

const recordAuditLog = async (input = {}) => {
  try {
    const doc = buildAuditDoc(input);

    if (!doc) return { ok: false };

    await AuditLog.create(doc);
    return { ok: true };
  } catch {
    return { ok: false };
  }
};

module.exports = {
  recordSecurityEvent,
  recordAuditLog,
  sanitizeMetadata,
  hashEmail,
  hashIp,
};
