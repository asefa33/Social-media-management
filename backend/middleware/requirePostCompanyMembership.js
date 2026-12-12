"use strict";

const mongoose = require("mongoose");
const Company = require("../models/Company");
const CompanyMember = require("../models/CompanyMember");
const Post = require("../models/Post");
const getClientIp = require("../utils/getClientIp");
const { recordSecurityEvent } = require("../services/securityService");

const notFound = (res, message = "Company not found") =>
  res.status(404).json({ success: false, message });

// Resolves the company from a postId (publishing routes) or an explicit
// companyId parameter, then validates active membership for that company.
const requirePostCompanyMembership = async (req, res, next) => {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    let companyId =
      req.params.companyId ||
      req.params.id ||
      req.body?.companyId ||
      req.query?.companyId ||
      null;

    if (req.params.postId) {
      if (!mongoose.isValidObjectId(req.params.postId)) {
        return notFound(res, "Post not found");
      }

      const post = await Post.findById(req.params.postId)
        .select("companyId")
        .lean();

      if (!post) {
        return notFound(res, "Post not found");
      }

      if (companyId && String(companyId) !== String(post.companyId)) {
        return notFound(res, "Post not found");
      }

      companyId = post.companyId;
    }

    if (!companyId || !mongoose.isValidObjectId(companyId)) {
      return notFound(res);
    }

    const membership = await CompanyMember.findOne({
      companyId,
      userId: req.user._id,
      status: "active",
    }).lean();

    if (!membership) {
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

      return notFound(res);
    }

    const company = await Company.findById(companyId).lean();

    if (!company || company.status !== "active" || company.deletedAt) {
      return notFound(res);
    }

    req.company = company;
    req.companyMembership = membership;
    next();
  } catch {
    return res.status(500).json({
      success: false,
      message: "Could not verify company membership",
    });
  }
};

module.exports = requirePostCompanyMembership;
