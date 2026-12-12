const mongoose = require("mongoose");

const Company = require("../models/Company");
const CompanyMember = require("../models/CompanyMember");
const SocialAccount = require("../models/SocialAccount");
const TelegramConnection = require("../models/TelegramConnection");
const User = require("../models/User");

const { getUniqueCompanySlug } = require("../services/companyService");
const getClientIp = require("../utils/getClientIp");
const {
  recordSecurityEvent,
  recordAuditLog,
} = require("../services/securityService");

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  name_asc: { name: 1 },
  name_desc: { name: -1 },
};

const sendError = (res, error, message = "An unexpected error occurred") => {
  if (error?.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A company with this information already exists.",
    });
  }

  console.error(message, error);

  return res.status(500).json({
    success: false,
    message,
  });
};

const writeAdminLogs = async (req, details) => {
  const common = {
    actorUserId: req.user?._id,
    companyId: details.companyId,
    ip: getClientIp(req),
    userAgent: req.headers["user-agent"],
    metadata: details.metadata || {},
  };

  const tasks = [
    recordSecurityEvent({
      ...common,
      type: details.securityType,
      severity: details.severity || "medium",
      outcome: "success",
      action: details.action,
      resourceType: "company",
      resourceId: details.companyId,
    }),
    recordAuditLog({
      ...common,
      action: details.action,
      resourceType: "company",
      resourceId: details.companyId,
      outcome: "success",
    }),
  ];

  const results = await Promise.allSettled(tasks);

  results.forEach((result) => {
    if (result.status === "rejected") {
      console.error("Admin audit logging failed:", result.reason);
    }
  });
};

const getCompanyPayload = (body = {}) => {
  const allowedFields = [
    "name",
    "description",
    "logoUrl",
    "website",
    "industry",
    "contactEmail",
    "contactPhone",
    "brandVoice",
    "targetAudience",
    "preferredLanguage",
    "contentPreferences",
  ];

  const payload = {};

  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      payload[field] = body[field];
    }
  }

  return payload;
};

// GET /api/admin/companies
const listCompanies = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const search = String(req.query.search || "").trim();
    const status = String(req.query.status || "").trim();

    const filter = {
      deletedAt: null,
    };

    if (["active", "suspended"].includes(status)) {
      filter.status = status;
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { name: regex },
        { slug: regex },
        { contactEmail: regex },
        { industry: regex },
      ];
    }

    const skip = (page - 1) * limit;
    const sort =
      SORT_OPTIONS[String(req.query.sort || "").toLowerCase()] ||
      SORT_OPTIONS.newest;

    const [companies, total, active, suspended] = await Promise.all([
      Company.find(filter)
        .populate("ownerUserId", "name email role")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),

      Company.countDocuments(filter),
      Company.countDocuments({ ...filter, status: "active" }),
      Company.countDocuments({ ...filter, status: "suspended" }),
    ]);

    const includeCounts =
      String(req.query.includeCounts || "").toLowerCase() === "true" ||
      String(req.query.includeCounts || "") === "1";

    let companyList = companies;

    if (includeCounts && companies.length > 0) {
      const companyIds = companies.map((company) => company._id);
      const now = new Date();

      const [memberCounts, socialCounts, telegramCounts] = await Promise.all([
        CompanyMember.aggregate([
          { $match: { companyId: { $in: companyIds } } },
          { $group: { _id: "$companyId", count: { $sum: 1 } } },
        ]),
        SocialAccount.aggregate([
          { $match: { companyId: { $in: companyIds }, deletedAt: null } },
          {
            $group: {
              _id: "$companyId",
              total: { $sum: 1 },
              connected: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$status", "connected"] },
                        { $ne: ["$isActive", false] },
                        {
                          $or: [
                            { $eq: [{ $ifNull: ["$tokenExpiresAt", null] }, null] },
                            { $gt: ["$tokenExpiresAt", now] },
                          ],
                        },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ]),
        TelegramConnection.aggregate([
          { $match: { companyId: { $in: companyIds }, status: "connected" } },
          { $group: { _id: "$companyId", count: { $sum: 1 } } },
        ]),
      ]);

      const toMap = (rows) =>
        new Map(rows.map((row) => [String(row._id), row]));

      const memberMap = toMap(memberCounts);
      const socialMap = toMap(socialCounts);
      const telegramMap = toMap(telegramCounts);

      companyList = companies.map((company) => {
        const key = String(company._id);
        const social = socialMap.get(key) || {};
        const telegramConnected = Number(telegramMap.get(key)?.count || 0);

        return {
          ...company,
          memberCount: Number(memberMap.get(key)?.count || 0),
          socialAccountCount: Number(social.total || 0),
          connectedSocialAccountCount:
            Number(social.connected || 0) + telegramConnected,
          telegramConnected,
        };
      });
    }

    return res.status(200).json({
      success: true,
      data: companyList,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      metrics: {
        total,
        active,
        suspended,
      },
    });
  } catch (error) {
    return sendError(res, error, "Failed to retrieve companies");
  }
};

// GET /api/admin/companies/:companyId
const getCompanyDetails = async (req, res) => {
  try {
    const { companyId } = req.params;

    if (!mongoose.isValidObjectId(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    const company = await Company.findById(companyId)
      .populate("ownerUserId", "name email role")
      .lean();

    if (!company || company.deletedAt) {
      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    const members = await CompanyMember.find({ companyId })
      .populate("userId", "name email role")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        ...company,
        members,
      },
    });
  } catch (error) {
    return sendError(res, error, "Failed to retrieve company details");
  }
};

// POST /api/admin/companies
const createCompany = async (req, res) => {
  let createdCompany = null;

  try {
    const { ownerUserId } = req.body;
    const payload = getCompanyPayload(req.body);

    if (!payload.name || typeof payload.name !== "string") {
      return res.status(400).json({
        success: false,
        message: "Company name is required",
      });
    }

    payload.name = payload.name.trim();

    if (payload.name.length < 2 || payload.name.length > 120) {
      return res.status(400).json({
        success: false,
        message: "Company name must be between 2 and 120 characters",
      });
    }

    if (!mongoose.isValidObjectId(ownerUserId)) {
      return res.status(400).json({
        success: false,
        message: "A valid ownerUserId is required",
      });
    }

    const owner = await User.findById(ownerUserId).select(
      "_id name email role"
    );

    if (!owner) {
      return res.status(404).json({
        success: false,
        message: "Selected owner user was not found",
      });
    }

    if (owner.role === "admin") {
      return res.status(400).json({
        success: false,
        message: "A global admin cannot be assigned as a company owner",
      });
    }

    if (
      payload.contactEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.contactEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid company contact email",
      });
    }

    const slug = await getUniqueCompanySlug(payload.name);

    createdCompany = await Company.create({
      ...payload,
      slug,
      ownerUserId: owner._id,
      status: "active",
    });

    try {
      await CompanyMember.create({
        companyId: createdCompany._id,
        userId: owner._id,
        role: "owner",
        status: "active",
        invitedBy: req.user._id,
        joinedAt: new Date(),
      });
    } catch (membershipError) {
      await Company.deleteOne({ _id: createdCompany._id });
      createdCompany = null;
      throw membershipError;
    }

    await writeAdminLogs(req, {
      action: "admin.company.created",
      securityType: "admin.company.created",
      companyId: createdCompany._id,
      metadata: {
        companyName: createdCompany.name,
        ownerUserId: String(owner._id),
      },
    });

    return res.status(201).json({
      success: true,
      message: "Company created successfully",
      data: {
        company: createdCompany,
        owner: {
          _id: owner._id,
          name: owner.name,
          email: owner.email,
        },
      },
    });
  } catch (error) {
    return sendError(res, error, "Failed to create company");
  }
};

// PATCH /api/admin/companies/:companyId
const updateCompany = async (req, res) => {
  try {
    const { companyId } = req.params;

    if (!mongoose.isValidObjectId(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    const payload = getCompanyPayload(req.body);

    if (Object.keys(payload).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid company fields were provided",
      });
    }

    if (payload.name !== undefined) {
      if (typeof payload.name !== "string") {
        return res.status(400).json({
          success: false,
          message: "Company name must be a string",
        });
      }

      payload.name = payload.name.trim();

      if (payload.name.length < 2 || payload.name.length > 120) {
        return res.status(400).json({
          success: false,
          message: "Company name must be between 2 and 120 characters",
        });
      }
    }

    if (
      payload.contactEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.contactEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid company contact email",
      });
    }

    const company = await Company.findById(companyId);

    if (!company || company.deletedAt) {
      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    Object.assign(company, payload);
    await company.save();

    await writeAdminLogs(req, {
      action: "admin.company.updated",
      securityType: "admin.company.updated",
      companyId: company._id,
      metadata: {
        updatedFields: Object.keys(payload),
      },
    });

    return res.status(200).json({
      success: true,
      message: "Company updated successfully",
      data: company,
    });
  } catch (error) {
    return sendError(res, error, "Failed to update company");
  }
};

// PATCH /api/admin/companies/:companyId/status
const updateCompanyStatus = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { status } = req.body;

    if (!mongoose.isValidObjectId(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    if (!["active", "suspended"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be either active or suspended",
      });
    }

    const company = await Company.findById(companyId);

    if (!company || company.deletedAt) {
      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    const previousStatus = company.status;

    if (previousStatus === status) {
      return res.status(200).json({
        success: true,
        message: `Company is already ${status}`,
        data: company,
      });
    }

    company.status = status;
    await company.save();

    await writeAdminLogs(req, {
      action: "admin.company.status_changed",
      securityType: "admin.company.status_changed",
      companyId: company._id,
      severity: status === "suspended" ? "high" : "medium",
      metadata: {
        previousStatus,
        newStatus: status,
      },
    });

    return res.status(200).json({
      success: true,
      message: `Company ${status === "suspended" ? "suspended" : "reactivated"} successfully`,
      data: company,
    });
  } catch (error) {
    return sendError(res, error, "Failed to update company status");
  }
};

// DELETE /api/admin/companies/:companyId
const deleteCompany = async (req, res) => {
  try {
    const { companyId } = req.params;

    if (!mongoose.isValidObjectId(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID",
      });
    }

    const company = await Company.findOneAndUpdate(
      {
        _id: companyId,
        deletedAt: null,
      },
      {
        $set: { deletedAt: new Date() },
      },
      { new: true }
    );

    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Company not found or already deleted",
      });
    }

    await writeAdminLogs(req, {
      action: "admin.company.deleted",
      securityType: "admin.company.deleted",
      companyId: company._id,
      severity: "high",
      metadata: {
        companyName: company.name,
        deletedAt: company.deletedAt,
        deletionType: "soft_delete",
      },
    });

    return res.status(200).json({
      success: true,
      message: "Company deleted successfully",
      data: {
        _id: company._id,
        deletedAt: company.deletedAt,
      },
    });
  } catch (error) {
    return sendError(res, error, "Failed to delete company");
  }
};

// GET /api/admin/users
const searchUsers = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const filter = {
      role: "user",
    };

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { name: regex },
        { email: regex },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("name email role")
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      User.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return sendError(res, error, "Failed to search users");
  }
};

module.exports = {
  listCompanies,
  getCompanyDetails,
  createCompany,
  updateCompany,
  updateCompanyStatus,
  deleteCompany,
  searchUsers,
};
