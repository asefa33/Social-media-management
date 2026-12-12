const mongoose = require("mongoose");
const Company = require("../models/Company");
const CompanyMember = require("../models/CompanyMember");
const getClientIp = require("../utils/getClientIp");
const { recordSecurityEvent } = require("../services/securityService");

const requireCompanyMembership = async (req, res, next) => {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const companyId = req.params.companyId || req.params.id;

    if (!companyId || !mongoose.isValidObjectId(companyId)) {
      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    const membership = await CompanyMember.findOne({
      companyId,
      userId: req.user._id,
      status: "active",
    }).lean();

    if (!membership) {
      // Critical: Await cross-company attempt logging to ensure multi-tenant violations are recorded
      await recordSecurityEvent({
        type: "authz.cross_company_attempt",
        severity: "high",
        outcome: "denied",
        actorUserId: req.user._id,
        companyId,
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: {
          method: req.method,
          path: `${req.baseUrl}${req.path}`,
        },
      });

      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    const company = await Company.findById(companyId).lean();

    if (!company || company.status !== "active" || company.deletedAt) {
      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    req.company = company;
    req.companyMembership = membership;
    next();
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not verify company membership",
    });
  }
};

module.exports = requireCompanyMembership;

