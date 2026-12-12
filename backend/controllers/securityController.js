const mongoose = require("mongoose");
const SecurityEvent = require("../models/SecurityEvent");
const AuditLog = require("../models/AuditLog");
const SchedulerRun = require("../models/SchedulerRun");
const getClientIp = require("../utils/getClientIp");
const { recordAuditLog } = require("../services/securityService");
const {
  getSecuritySchedulerConfig,
  getSecuritySchedulerStatus,
} = require("../services/securityScheduler");

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;
const OVERVIEW_PERIOD_DAYS = 30;

const EVENT_SEVERITIES = ["info", "low", "medium", "high", "critical"];
const EVENT_OUTCOMES = ["success", "failure", "denied", "requested"];
const EVENT_ALERT_STATUSES = ["open", "acknowledged", "resolved"];
const AUDIT_OUTCOMES = ["success", "failure", "denied"];

const ALERT_RULES = [
  "login_failures",
  "unauthorized_access",
  "cross_company",
  "ai_rate_limit",
  "password_reset",
  "privileged_change",
];
const ALERT_TYPE_PREFIX = "alert.";

const normalizeAlertRule = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const rule = raw.startsWith(ALERT_TYPE_PREFIX)
    ? raw.slice(ALERT_TYPE_PREFIX.length)
    : raw;
  return ALERT_RULES.includes(rule) ? rule : null;
};

const ANALYTICS_MAX_RANGE_DAYS = 366;
const EVENT_TREND_TYPES = {
  loginSuccesses: "auth.login.success",
  loginFailures: "auth.login.failure",
  authorizationDenials: "authz.forbidden",
  crossCompanyAttempts: "authz.cross_company_attempt",
  aiRateLimits: "ai.rate_limit.exceeded",
  passwordResetRequests: "auth.password_reset.request",
};

const EVENT_SELECT = "-emailHash -ipHash -userAgent";
const AUDIT_SELECT = "-ipHash";
const ALERT_SELECT = "-fingerprint -emailHash -ipHash -userAgent";

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const parseDateParam = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

const parseObjectIdParam = (value) => {
  if (value === undefined || value === null || value === "") {
    return { ok: true, value: undefined };
  }

  if (!mongoose.Types.ObjectId.isValid(value)) {
    return { ok: false };
  }

  return { ok: true, value: new mongoose.Types.ObjectId(value) };
};

const parsePageLimit = (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, parseInt(query.limit, 10) || DEFAULT_PAGE_SIZE)
  );

  return { page, limit };
};

const badRequest = (res, message) =>
  res.status(400).json({ success: false, message });

const getOverview = async (req, res) => {
  try {
    const since = new Date(Date.now() - OVERVIEW_PERIOD_DAYS * DAY_MS);

    const [
      severityCounts,
      typeCounts,
      loginSuccesses,
      loginFailures,
      openAlerts,
      recentEvents,
    ] = await Promise.all([
      SecurityEvent.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: "$severity", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      SecurityEvent.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: "$type", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      SecurityEvent.countDocuments({
        type: "auth.login.success",
        createdAt: { $gte: since },
      }),
      SecurityEvent.countDocuments({
        type: "auth.login.failure",
        createdAt: { $gte: since },
      }),
      SecurityEvent.countDocuments({ alertStatus: "open" }),
      SecurityEvent.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .select(EVENT_SELECT)
        .lean(),
    ]);

    return res.json({
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        periodDays: OVERVIEW_PERIOD_DAYS,
        severityCounts: severityCounts.map((row) => ({
          severity: row._id || "unknown",
          count: row.count,
        })),
        typeCounts: typeCounts.map((row) => ({
          type: row._id || "unknown",
          count: row.count,
        })),
        login: {
          successes: loginSuccesses,
          failures: loginFailures,
        },
        openAlerts,
        recentEvents,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load security overview",
    });
  }
};

const getEvents = async (req, res) => {
  try {
    const query = req.query || {};
    const { page, limit } = parsePageLimit(query);

    const filter = {};

    if (query.type !== undefined && query.type !== "") {
      const type = String(query.type).trim();
      if (type.length > 100) return badRequest(res, "Invalid type filter");
      filter.type = type;
    }

    if (query.severity !== undefined && query.severity !== "") {
      const severity = String(query.severity).trim();
      if (!EVENT_SEVERITIES.includes(severity)) {
        return badRequest(res, "Invalid severity filter");
      }
      filter.severity = severity;
    }

    if (query.outcome !== undefined && query.outcome !== "") {
      const outcome = String(query.outcome).trim();
      if (!EVENT_OUTCOMES.includes(outcome)) {
        return badRequest(res, "Invalid outcome filter");
      }
      filter.outcome = outcome;
    }

    if (query.alertStatus !== undefined && query.alertStatus !== "") {
      const alertStatus = String(query.alertStatus).trim();
      if (!EVENT_ALERT_STATUSES.includes(alertStatus)) {
        return badRequest(res, "Invalid alertStatus filter");
      }
      filter.alertStatus = alertStatus;
    }

    const from = parseDateParam(query.from);
    const to = parseDateParam(query.to);

    if (from === undefined || to === undefined) {
      return badRequest(res, "Invalid date filter");
    }

    if (from && to && from.getTime() > to.getTime()) {
      return badRequest(res, "'from' must be before or equal to 'to'");
    }

    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = from;
      if (to) filter.createdAt.$lte = to;
    }

    const actorUserId = parseObjectIdParam(query.actorUserId);
    if (!actorUserId.ok) return badRequest(res, "Invalid actorUserId filter");
    if (actorUserId.value) filter.actorUserId = actorUserId.value;

    const companyId = parseObjectIdParam(query.companyId);
    if (!companyId.ok) return badRequest(res, "Invalid companyId filter");
    if (companyId.value) filter.companyId = companyId.value;

    const [events, total] = await Promise.all([
      SecurityEvent.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select(EVENT_SELECT)
        .lean(),
      SecurityEvent.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: {
        events,
        total,
        page,
        limit,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load security events",
    });
  }
};

const getAuditLogs = async (req, res) => {
  try {
    const query = req.query || {};
    const { page, limit } = parsePageLimit(query);

    const filter = {};

    for (const key of ["action", "resourceType", "resourceId"]) {
      if (query[key] !== undefined && query[key] !== "") {
        const value = String(query[key]).trim();
        if (value.length > 100) return badRequest(res, `Invalid ${key} filter`);
        filter[key] = value;
      }
    }

    if (query.outcome !== undefined && query.outcome !== "") {
      const outcome = String(query.outcome).trim();
      if (!AUDIT_OUTCOMES.includes(outcome)) {
        return badRequest(res, "Invalid outcome filter");
      }
      filter.outcome = outcome;
    }

    const from = parseDateParam(query.from);
    const to = parseDateParam(query.to);

    if (from === undefined || to === undefined) {
      return badRequest(res, "Invalid date filter");
    }

    if (from && to && from.getTime() > to.getTime()) {
      return badRequest(res, "'from' must be before or equal to 'to'");
    }

    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = from;
      if (to) filter.createdAt.$lte = to;
    }

    const actorUserId = parseObjectIdParam(query.actorUserId);
    if (!actorUserId.ok) return badRequest(res, "Invalid actorUserId filter");
    if (actorUserId.value) filter.actorUserId = actorUserId.value;

    const companyId = parseObjectIdParam(query.companyId);
    if (!companyId.ok) return badRequest(res, "Invalid companyId filter");
    if (companyId.value) filter.companyId = companyId.value;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select(AUDIT_SELECT)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: {
        logs,
        total,
        page,
        limit,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load audit logs",
    });
  }
};

const getAlerts = async (req, res) => {
  try {
    const query = req.query || {};
    const { page, limit } = parsePageLimit(query);
    const filter = { kind: "alert" };

    if (query.severity !== undefined && query.severity !== "") {
      const severity = String(query.severity).trim();
      if (!EVENT_SEVERITIES.includes(severity)) {
        return badRequest(res, "Invalid severity filter");
      }
      filter.severity = severity;
    }

    if (query.alertStatus !== undefined && query.alertStatus !== "") {
      const alertStatus = String(query.alertStatus).trim();
      if (!EVENT_ALERT_STATUSES.includes(alertStatus)) {
        return badRequest(res, "Invalid alertStatus filter");
      }
      filter.alertStatus = alertStatus;
    }

    if (query.type !== undefined && query.type !== "") {
      const rule = normalizeAlertRule(query.type);
      if (!rule) return badRequest(res, "Invalid type filter");
      filter.type = `${ALERT_TYPE_PREFIX}${rule}`;
    }

    const [alerts, total] = await Promise.all([
      SecurityEvent.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select(ALERT_SELECT)
        .lean(),
      SecurityEvent.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: { alerts, total, page, limit },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load security alerts",
    });
  }
};

const updateAlert = async (req, res) => {
  try {
    const { id } = req.params;
    const nextStatus = String(req.body?.alertStatus || "").trim();

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, message: "Alert not found" });
    }

    if (!["acknowledged", "resolved"].includes(nextStatus)) {
      return badRequest(res, "alertStatus must be acknowledged or resolved");
    }

    const alert = await SecurityEvent.findOne({ _id: id, kind: "alert" }).lean();

    if (!alert) {
      return res.status(404).json({ success: false, message: "Alert not found" });
    }

    if (alert.alertStatus === "resolved") {
      return res.status(409).json({
        success: false,
        message: "Alert is already resolved",
      });
    }

    const now = new Date();
    const update = {
      $set: {
        alertStatus: nextStatus,
        reviewedBy: req.user._id,
        reviewedAt: now,
      },
    };

    if (nextStatus === "resolved") {
      update.$set.alertOpen = false;
    }

    const updated = await SecurityEvent.findOneAndUpdate(
      { _id: id, kind: "alert", alertStatus: { $ne: "resolved" } },
      update,
      { new: true }
    )
      .select(ALERT_SELECT)
      .lean();

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Alert is already resolved",
      });
    }

    const auditResult = await recordAuditLog({
      action: `security.alert.${nextStatus}`,
      resourceType: "security_alert",
      resourceId: String(updated._id),
      outcome: "success",
      actorUserId: req.user._id,
      ip: getClientIp(req),
      metadata: { reason: "alert_review", status: nextStatus },
    });

    if (!auditResult.ok) {
      console.error("Failed to record security alert review audit", {
        alertId: String(updated._id),
        action: `security.alert.${nextStatus}`,
      });
    }

    return res.json({
      success: true,
      message: `Alert ${nextStatus} successfully`,
      data: { alert: updated },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not update security alert",
    });
  }
};

const startOfDayUTC = (date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

const dayKeyUTC = (date) => date.toISOString().slice(0, 10);

const parseAnalyticsDate = (value, endOfDay) => {
  if (value === undefined || value === null || value === "") {
    return { ok: true, value: null };
  }

  const raw = String(value).trim();
  let date;

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    date = endOfDay
      ? new Date(`${raw}T23:59:59.999Z`)
      : new Date(`${raw}T00:00:00.000Z`);
  } else {
    date = new Date(raw);
  }

  if (Number.isNaN(date.getTime())) return { ok: false, value: null };
  return { ok: true, value: date };
};

const buildAnalyticsRange = (query = {}) => {
  const fromParsed = parseAnalyticsDate(query.from, false);
  const toParsed = parseAnalyticsDate(query.to, true);

  if (!fromParsed.ok || !toParsed.ok) {
    return { ok: false, message: "Invalid date filter" };
  }

  let fromDate = fromParsed.value;
  let toDate = toParsed.value;

  if (!fromDate && !toDate) {
    const todayStart = startOfDayUTC(new Date()).getTime();
    fromDate = new Date(todayStart - (OVERVIEW_PERIOD_DAYS - 1) * DAY_MS);
    toDate = new Date(todayStart);
  } else if (!fromDate) {
    fromDate = new Date(
      startOfDayUTC(toDate).getTime() - (OVERVIEW_PERIOD_DAYS - 1) * DAY_MS
    );
  } else if (!toDate) {
    toDate = new Date();
  }

  const fromDay = startOfDayUTC(fromDate);
  const toDay = startOfDayUTC(toDate);

  if (fromDay.getTime() > toDay.getTime()) {
    return { ok: false, message: "'from' must be before or equal to 'to'" };
  }

  const daysCount = Math.floor((toDay.getTime() - fromDay.getTime()) / DAY_MS) + 1;
  if (daysCount > ANALYTICS_MAX_RANGE_DAYS) {
    return { ok: false, message: "Date range too large" };
  }

  const days = [];
  for (let i = 0; i < daysCount; i += 1) {
    const dayStart = new Date(fromDay.getTime() + i * DAY_MS);
    days.push({ key: dayKeyUTC(dayStart), start: dayStart });
  }

  return {
    ok: true,
    from: fromDay,
    toExclusive: new Date(toDay.getTime() + DAY_MS),
    days,
    daysCount,
  };
};

const sanitizeSchedulerRun = (run) => {
  if (!run) return null;

  return {
    trigger: run.trigger,
    intervalMs: run.intervalMs,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    durationMs: run.durationMs,
    ok: run.ok,
    created: run.created,
    updated: run.updated,
    escalated: run.escalated,
    ruleErrors: run.ruleErrors,
    errorName: run.ok ? "" : run.errorName || "",
  };
};

const countByKey = (rows, keyFn) => {
  const map = new Map();
  rows.forEach((row) => {
    const key = keyFn(row);
    map.set(key, (map.get(key) || 0) + (row.count || 0));
  });
  return map;
};

const getAnalytics = async (req, res) => {
  try {
    const range = buildAnalyticsRange(req.query || {});
    if (!range.ok) return badRequest(res, range.message);

    const { from, toExclusive, days } = range;
    const createdAtMatch = { $gte: from, $lt: toExclusive };

    const schedulerConfig = getSecuritySchedulerConfig();
    const schedulerStatus = getSecuritySchedulerStatus();

    const [
      totalEvents,
      totalAlerts,
      openAlerts,
      acknowledgedAlerts,
      resolvedAlerts,
      highCriticalAlerts,
      eventTrendRows,
      alertSeverityRows,
      alertRuleRows,
      alertStatusRows,
      alertCreatedRows,
      alertResolvedRows,
      lastOkRun,
      lastFailRun,
      lastRun,
    ] = await Promise.all([
      SecurityEvent.countDocuments({ kind: "event", createdAt: createdAtMatch }),
      SecurityEvent.countDocuments({ kind: "alert", createdAt: createdAtMatch }),
      SecurityEvent.countDocuments({
        kind: "alert",
        alertStatus: "open",
        createdAt: createdAtMatch,
      }),
      SecurityEvent.countDocuments({
        kind: "alert",
        alertStatus: "acknowledged",
        createdAt: createdAtMatch,
      }),
      SecurityEvent.countDocuments({
        kind: "alert",
        alertStatus: "resolved",
        createdAt: createdAtMatch,
      }),
      SecurityEvent.countDocuments({
        kind: "alert",
        severity: { $in: ["high", "critical"] },
        createdAt: createdAtMatch,
      }),
      SecurityEvent.aggregate([
        {
          $match: {
            kind: "event",
            createdAt: createdAtMatch,
            type: { $in: Object.values(EVENT_TREND_TYPES) },
          },
        },
        {
          $group: {
            _id: {
              day: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: "UTC",
                },
              },
              type: "$type",
            },
            count: { $sum: 1 },
          },
        },
      ]),
      SecurityEvent.aggregate([
        { $match: { kind: "alert", createdAt: createdAtMatch } },
        { $group: { _id: "$severity", count: { $sum: 1 } } },
      ]),
      SecurityEvent.aggregate([
        { $match: { kind: "alert", createdAt: createdAtMatch } },
        { $group: { _id: "$type", count: { $sum: 1 } } },
      ]),
      SecurityEvent.aggregate([
        { $match: { kind: "alert", createdAt: createdAtMatch } },
        { $group: { _id: "$alertStatus", count: { $sum: 1 } } },
      ]),
      SecurityEvent.aggregate([
        { $match: { kind: "alert", createdAt: createdAtMatch } },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "UTC",
              },
            },
            count: { $sum: 1 },
          },
        },
      ]),
      SecurityEvent.aggregate([
        {
          $match: {
            kind: "alert",
            alertStatus: "resolved",
            reviewedAt: createdAtMatch,
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$reviewedAt",
                timezone: "UTC",
              },
            },
            count: { $sum: 1 },
          },
        },
      ]),
      SchedulerRun.findOne({ ok: true }).sort({ startedAt: -1 }).lean(),
      SchedulerRun.findOne({ ok: false }).sort({ startedAt: -1 }).lean(),
      SchedulerRun.findOne({}).sort({ startedAt: -1 }).lean(),
    ]);

    const trendMap = new Map();
    eventTrendRows.forEach((row) => {
      const key = row._id?.day;
      if (!key) return;
      if (!trendMap.has(key)) trendMap.set(key, {});
      trendMap.get(key)[row._id.type] = row.count;
    });

    const eventTrends = days.map((day) => {
      const row = trendMap.get(day.key) || {};
      return {
        date: day.key,
        loginSuccesses: row[EVENT_TREND_TYPES.loginSuccesses] || 0,
        loginFailures: row[EVENT_TREND_TYPES.loginFailures] || 0,
        authorizationDenials: row[EVENT_TREND_TYPES.authorizationDenials] || 0,
        crossCompanyAttempts: row[EVENT_TREND_TYPES.crossCompanyAttempts] || 0,
        aiRateLimits: row[EVENT_TREND_TYPES.aiRateLimits] || 0,
        passwordResetRequests: row[EVENT_TREND_TYPES.passwordResetRequests] || 0,
      };
    });

    const severityCounts = countByKey(alertSeverityRows, (row) => row._id);
    const statusCounts = countByKey(alertStatusRows, (row) => row._id);
    const ruleCounts = new Map(ALERT_RULES.map((rule) => [rule, 0]));
    alertRuleRows.forEach((row) => {
      const type = String(row._id || "");
      const rule = type.startsWith(ALERT_TYPE_PREFIX)
        ? type.slice(ALERT_TYPE_PREFIX.length)
        : type;
      if (ALERT_RULES.includes(rule)) {
        ruleCounts.set(rule, (ruleCounts.get(rule) || 0) + (row.count || 0));
      }
    });

    const createdMap = countByKey(alertCreatedRows, (row) => row._id);
    const resolvedMap = countByKey(alertResolvedRows, (row) => row._id);

    const lastRunResult = lastRun
      ? lastRun.ok
        ? {
          ok: true,
          created: lastRun.created,
          updated: lastRun.updated,
          escalated: lastRun.escalated,
          ruleErrors: lastRun.ruleErrors,
        }
        : { ok: false, errorName: lastRun.errorName || "" }
      : null;

    return res.json({
      success: true,
      data: {
        range: {
          from: from.toISOString(),
          to: new Date(toExclusive.getTime() - 1).toISOString(),
          days: days.length,
        },
        overview: {
          totalEvents,
          totalAlerts,
          openAlerts,
          acknowledgedAlerts,
          resolvedAlerts,
          highCriticalAlerts,
        },
        eventTrends,
        alertAnalytics: {
          bySeverity: EVENT_SEVERITIES.map((severity) => ({
            severity,
            count: severityCounts.get(severity) || 0,
          })),
          byRule: ALERT_RULES.map((rule) => ({
            rule,
            count: ruleCounts.get(rule) || 0,
          })).sort((a, b) => b.count - a.count || a.rule.localeCompare(b.rule)),
          byStatus: EVENT_ALERT_STATUSES.map((status) => ({
            status,
            count: statusCounts.get(status) || 0,
          })),
          dailyCreated: days.map((day) => ({
            date: day.key,
            count: createdMap.get(day.key) || 0,
          })),
          dailyResolved: days.map((day) => ({
            date: day.key,
            count: resolvedMap.get(day.key) || 0,
          })),
        },
        scheduler: {
          enabled: schedulerConfig.enabled,
          intervalMs: schedulerConfig.intervalMs,
          started: schedulerStatus.started,
          running: schedulerStatus.running,
          timerActive: schedulerStatus.timerActive,
          lastSuccessfulRun: sanitizeSchedulerRun(lastOkRun),
          lastFailedRun: sanitizeSchedulerRun(lastFailRun),
          lastRun: sanitizeSchedulerRun(lastRun),
          lastRunDurationMs: lastRun?.durationMs ?? null,
          lastRunResult,
        },
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load security analytics",
    });
  }
};

module.exports = {
  getOverview,
  getEvents,
  getAuditLogs,
  getAlerts,
  updateAlert,
  getAnalytics,
};
