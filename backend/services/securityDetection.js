const mongoose = require("mongoose");
const SecurityEvent = require("../models/SecurityEvent");
const { recordAuditLog, sanitizeMetadata } = require("./securityService");

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const ALERT_RETENTION_DAYS = 90;

const SEVERITY_ORDER = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };

const severityRank = (severity) => SEVERITY_ORDER[severity] ?? 0;

const severityForCount = (count, thresholds = []) => {
  let result = null;
  for (const t of thresholds) {
    if (count >= t.min) result = t.severity;
  }
  return result;
};

const fingerprintFor = (rule, scope, value) =>
  `alert:${rule}:${scope}:${String(value)}`;

const windowStartFor = (windowMinutes, now = new Date()) =>
  new Date(Math.floor(now.getTime() / (windowMinutes * MINUTE_MS)) * (windowMinutes * MINUTE_MS));

const cleanId = (value) =>
  value && mongoose.Types.ObjectId.isValid(value) ? value : null;

const toObjectId = (value) => {
  if (!value) return undefined;
  if (value instanceof mongoose.Types.ObjectId) return value;
  if (typeof value === "string" && mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }
  return undefined;
};

const upsertAlert = async ({
  rule,
  fingerprint,
  severity,
  windowEventCount,
  windowStartedAt,
  actorUserId,
  subjectUserId,
  companyId,
  resourceType = "",
  resourceId = "",
  metadata = {},
}) => {
  const now = new Date();
  const doc = {
    type: `alert.${rule}`,
    kind: "alert",
    alertStatus: "open",
    alertOpen: true,
    fingerprint,
    severity,
    occurrenceCount: 1,
    windowEventCount,
    windowStartedAt,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + ALERT_RETENTION_DAYS * DAY_MS),
    action: rule,
    resourceType,
    resourceId,
    metadata: sanitizeMetadata(metadata),
  };

  const actor = toObjectId(actorUserId);
  const subject = toObjectId(subjectUserId);
  const company = toObjectId(companyId);
  if (actor) doc.actorUserId = actor;
  if (subject) doc.subjectUserId = subject;
  if (company) doc.companyId = company;

  try {
    const created = await SecurityEvent.create(doc);
    await recordAuditLog({
      action: "security.alert.created",
      resourceType: "security_alert",
      resourceId: String(created._id),
      outcome: "success",
      metadata: { reason: "alert_created", count: windowEventCount },
    });
    return { created: true, updated: false, escalated: false };
  } catch (error) {
    if (error && error.code === 11000) {
      const existing = await SecurityEvent.findOneAndUpdate(
        { fingerprint, kind: "alert", alertOpen: true },
        {
          $inc: { occurrenceCount: 1 },
          $set: {
            lastSeenAt: now,
            windowEventCount,
            windowStartedAt,
            resourceType,
            resourceId,
          },
        },
        { new: true }
      );

      if (!existing) {
        return { created: false, updated: false, escalated: false };
      }

      let escalated = false;
      if (severityRank(severity) > severityRank(existing.severity)) {
        const escalatedDoc = await SecurityEvent.findOneAndUpdate(
          { _id: existing._id, severity: existing.severity },
          { $set: { severity } },
          { new: true }
        );
        if (escalatedDoc) {
          escalated = true;
          await recordAuditLog({
            action: "security.alert.escalated",
            resourceType: "security_alert",
            resourceId: String(existing._id),
            outcome: "success",
            metadata: { reason: "alert_escalated", count: windowEventCount },
          });
        }
      }

      return { created: false, updated: true, escalated };
    }
    throw error;
  }
};

const groupThresholds = async ({ match, groupId, thresholds, rule, scope, windowMinutes, now, build }) => {
  const since = new Date(now.getTime() - windowMinutes * MINUTE_MS);
  const rows = await SecurityEvent.aggregate([
    { $match: { ...match, createdAt: { $gte: since } } },
    { $group: { _id: groupId, count: { $sum: 1 } } },
    { $match: { _id: { $nin: [null, ""] }, count: { $gte: thresholds[0].min } } },
  ]);

  let created = 0;
  let updated = 0;
  let escalated = 0;

  for (const row of rows) {
    const count = row.count;
    const severity = severityForCount(count, thresholds);
    if (!severity) continue;
    const result = await upsertAlert({
      rule,
      fingerprint: fingerprintFor(rule, scope, row._id),
      severity,
      windowEventCount: count,
      windowStartedAt: windowStartFor(windowMinutes, now),
      metadata: { count, threshold: thresholds[thresholds.length - 1].min, windowMinutes, ...build(row) },
      ...build(row, true),
    });
    if (result.created) created += 1;
    if (result.updated) updated += 1;
    if (result.escalated) escalated += 1;
  }

  return { created, updated, escalated };
};

const runRule = async (name, fn, results) => {
  try {
    const r = await fn();
    results.created += r.created || 0;
    results.updated += r.updated || 0;
    results.escalated += r.escalated || 0;
  } catch (error) {
    results.errors.push({ rule: name, message: error.message });
  }
};

const runDetection = async () => {
  const now = new Date();
  const results = { created: 0, updated: 0, escalated: 0, errors: [] };

  const loginThresholds = [
    { min: 5, severity: "medium" },
    { min: 10, severity: "high" },
  ];

  await runRule("login_failures_email", () =>
    groupThresholds({
      match: { type: "auth.login.failure" },
      groupId: "$emailHash",
      thresholds: loginThresholds,
      rule: "login_failures",
      scope: "email",
      windowMinutes: 10,
      now,
      build: (row) => ({ reason: "failed_login_threshold" }),
    }), results);

  await runRule("login_failures_ip", () =>
    groupThresholds({
      match: { type: "auth.login.failure" },
      groupId: "$ipHash",
      thresholds: loginThresholds,
      rule: "login_failures",
      scope: "ip",
      windowMinutes: 10,
      now,
      build: (row) => ({ reason: "failed_login_threshold" }),
    }), results);

  const denialThresholds = [
    { min: 10, severity: "medium" },
    { min: 20, severity: "high" },
  ];
  const denialMatch = { type: { $in: ["authz.forbidden", "authz.cross_company_attempt"] } };

  await runRule("unauthorized_actor", () =>
    groupThresholds({
      match: denialMatch,
      groupId: "$actorUserId",
      thresholds: denialThresholds,
      rule: "unauthorized_access",
      scope: "actor",
      windowMinutes: 15,
      now,
      build: (row, ids) => ({
        reason: "authorization_denial_threshold",
        actorUserId: ids ? row._id : undefined,
      }),
    }), results);

  await runRule("unauthorized_ip", () =>
    groupThresholds({
      match: denialMatch,
      groupId: "$ipHash",
      thresholds: denialThresholds,
      rule: "unauthorized_access",
      scope: "ip",
      windowMinutes: 15,
      now,
      build: (row) => ({ reason: "authorization_denial_threshold" }),
    }), results);

  await runRule("cross_company", async () => {
    const since = new Date(now.getTime() - 10 * MINUTE_MS);
    const rows = await SecurityEvent.aggregate([
      { $match: { type: "authz.cross_company_attempt", createdAt: { $gte: since }, actorUserId: { $ne: null } } },
      { $group: { _id: "$actorUserId", companies: { $addToSet: "$companyId" } } },
      { $match: { $expr: { $gte: [{ $size: "$companies" }, 3] } } },
    ]);
    let created = 0, updated = 0, escalated = 0;
    for (const row of rows) {
      const distinctCompanies = row.companies.filter(Boolean).length;
      const r = await upsertAlert({
        rule: "cross_company",
        fingerprint: fingerprintFor("cross_company", "actor", row._id),
        severity: "high",
        windowEventCount: distinctCompanies,
        windowStartedAt: windowStartFor(10, now),
        actorUserId: row._id,
        metadata: { reason: "cross_company_threshold", distinctCompanies, windowMinutes: 10 },
      });
      if (r.created) created += 1;
      if (r.updated) updated += 1;
      if (r.escalated) escalated += 1;
    }
    return { created, updated, escalated };
  }, results);

  const aiThresholds = [
    { min: 3, severity: "medium" },
    { min: 5, severity: "high" },
  ];

  await runRule("ai_rate_limit_user", () =>
    groupThresholds({
      match: { type: "ai.rate_limit.exceeded" },
      groupId: "$actorUserId",
      thresholds: aiThresholds,
      rule: "ai_rate_limit",
      scope: "user",
      windowMinutes: 60,
      now,
      build: (row, ids) => ({
        reason: "ai_rate_limit_threshold",
        actorUserId: ids ? row._id : undefined,
      }),
    }), results);

  await runRule("ai_rate_limit_company", () =>
    groupThresholds({
      match: { type: "ai.rate_limit.exceeded" },
      groupId: "$companyId",
      thresholds: aiThresholds,
      rule: "ai_rate_limit",
      scope: "company",
      windowMinutes: 60,
      now,
      build: (row, ids) => ({
        reason: "ai_rate_limit_threshold",
        companyId: ids ? row._id : undefined,
      }),
    }), results);

  const resetThresholds = [
    { min: 3, severity: "medium" },
    { min: 5, severity: "high" },
  ];

  await runRule("password_reset", () =>
    groupThresholds({
      match: { type: "auth.password_reset.request" },
      groupId: "$emailHash",
      thresholds: resetThresholds,
      rule: "password_reset",
      scope: "email",
      windowMinutes: 60,
      now,
      build: (row) => ({ reason: "password_reset_threshold" }),
    }), results);

  await runRule("privileged_changes", async () => {
    const since = new Date(now.getTime() - 15 * MINUTE_MS);
    const events = await SecurityEvent.find({
      type: { $in: ["company.member.role_changed", "company.member.removed", "company.member.suspended", "company.updated"] },
      kind: { $ne: "alert" },
      createdAt: { $gte: since },
    }).limit(100).lean();

    let created = 0, updated = 0, escalated = 0;
    for (const ev of events) {
      const resourceId = ev.resourceId || String(ev._id);
      const r = await upsertAlert({
        rule: "privileged_change",
        fingerprint: fingerprintFor("privileged_change", ev.type, resourceId),
        severity: "medium",
        windowEventCount: 1,
        windowStartedAt: windowStartFor(15, now),
        actorUserId: ev.actorUserId,
        subjectUserId: ev.subjectUserId,
        companyId: ev.companyId,
        resourceType: ev.resourceType || "",
        resourceId,
        metadata: { reason: "privileged_change_review", resourceType: ev.resourceType || "", resourceId, status: ev.metadata?.status || "" },
      });
      if (r.created) created += 1;
      if (r.updated) updated += 1;
      if (r.escalated) escalated += 1;
    }
    return { created, updated, escalated };
  }, results);

  return results;
};

module.exports = {
  runDetection,
  upsertAlert,
  severityForCount,
  fingerprintFor,
  windowStartFor,
  severityRank,
};
