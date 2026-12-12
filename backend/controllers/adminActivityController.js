const mongoose = require("mongoose");

const AuditLog = require("../models/AuditLog");
const Company = require("../models/Company");

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;
const AUDIT_OUTCOMES = ["success", "failure", "denied"];

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const badRequest = (res, message) =>
  res.status(400).json({ success: false, message });

const parseDateParam = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

const buildFilter = (query = {}) => {
  const filter = {};

  if (query.action !== undefined && query.action !== "") {
    const action = String(query.action).trim();
    if (action.length > 100) return { error: "Invalid action filter" };
    filter.action = action;
  }

  if (query.resourceType !== undefined && query.resourceType !== "") {
    const resourceType = String(query.resourceType).trim();
    if (resourceType.length > 100) {
      return { error: "Invalid resourceType filter" };
    }
    filter.resourceType = resourceType;
  }

  if (query.outcome !== undefined && query.outcome !== "") {
    const outcome = String(query.outcome).trim();
    if (!AUDIT_OUTCOMES.includes(outcome)) {
      return { error: "Invalid outcome filter" };
    }
    filter.outcome = outcome;
  }

  const search = String(query.search || "").trim();
  if (search) {
    const regex = new RegExp(escapeRegex(search.slice(0, 100)), "i");
    filter.$or = [{ action: regex }, { resourceType: regex }];
  }

  const from = parseDateParam(query.from);
  const to = parseDateParam(query.to);

  if (from === undefined || to === undefined) {
    return { error: "Invalid date filter" };
  }

  if (from && to && from.getTime() > to.getTime()) {
    return { error: "'from' must be before or equal to 'to'" };
  }

  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }

  if (query.companyId !== undefined && query.companyId !== "") {
    if (!mongoose.isValidObjectId(query.companyId)) {
      return { error: "Invalid companyId filter" };
    }
    filter.companyId = query.companyId;
  }

  if (query.actorUserId !== undefined && query.actorUserId !== "") {
    if (!mongoose.isValidObjectId(query.actorUserId)) {
      return { error: "Invalid actorUserId filter" };
    }
    filter.actorUserId = query.actorUserId;
  }

  return { filter };
};

const parsePageLimit = (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_PAGE_SIZE)
  );

  return { page, limit };
};

const fetchActivityLogs = async (filter, page, limit) => {
  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("-ipHash")
      .populate("actorUserId", "name email role")
      .populate("companyId", "name slug")
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return { logs, total, page, limit };
};

// GET /api/admin/activity-logs
const listActivityLogs = async (req, res) => {
  try {
    const query = req.query || {};
    const { page, limit } = parsePageLimit(query);
    const built = buildFilter(query);

    if (built.error) return badRequest(res, built.error);

    const data = await fetchActivityLogs(built.filter, page, limit);

    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Admin activity logs failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not load activity logs",
    });
  }
};

// GET /api/admin/companies/:companyId/activity
const getCompanyActivity = async (req, res) => {
  try {
    const { companyId } = req.params;

    if (!mongoose.isValidObjectId(companyId)) {
      return badRequest(res, "Invalid company ID");
    }

    const company = await Company.findOne({ _id: companyId, deletedAt: null })
      .select("name slug")
      .lean();

    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    const query = req.query || {};
    const { page, limit } = parsePageLimit(query);
    const data = await fetchActivityLogs(
      { companyId: company._id },
      page,
      limit
    );

    return res.status(200).json({
      success: true,
      data: { ...data, company },
    });
  } catch (error) {
    console.error("Admin company activity failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not load company activity",
    });
  }
};

module.exports = {
  listActivityLogs,
  getCompanyActivity,
};
