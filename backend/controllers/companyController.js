const mongoose = require("mongoose");
const Company = require("../models/Company");
const CompanyMember = require("../models/CompanyMember");
const User = require("../models/User");
const getClientIp = require("../utils/getClientIp");
const {
  getUniqueCompanySlug,
  getUserCompanyMemberships,
} = require("../services/companyService");
const {
  recordSecurityEvent,
  recordAuditLog,
} = require("../services/securityService");
const {
  COMPANY_PERMISSIONS,
  ROLE_PERMISSION_PRESETS,
} = require("../config/companyPermissions");
const {
  hasCompanyPermission,
} = require("../middleware/requireCompanyPermission");

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isValidSlug = (slug) =>
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) &&
  slug.length >= 3 &&
  slug.length <= 60;

const isHttpUrl = (value) => value === "" || /^https?:\/\/\S+$/i.test(value);

const isEmailOrEmpty = (value) => value === "" || /^\S+@\S+\.\S+$/.test(value);

const sanitizeBrandGuidelines = (guidelines) => {
  const bg = isPlainObject(guidelines) ? guidelines : {};
  const hr = isPlainObject(bg.hashtagRules) ? bg.hashtagRules : {};
  const pg = isPlainObject(bg.platformGuidelines) ? bg.platformGuidelines : {};

  return {
    writingStyle: bg.writingStyle || "",
    hashtagRules: {
      maxCount: Number.isFinite(hr.maxCount) ? hr.maxCount : 5,
      requiredTags: Array.isArray(hr.requiredTags) ? hr.requiredTags : [],
      bannedTags: Array.isArray(hr.bannedTags) ? hr.bannedTags : [],
      styleNotes: hr.styleNotes || "",
    },
    platformGuidelines: {
      telegram: pg.telegram || "",
      facebook: pg.facebook || "",
      instagram: pg.instagram || "",
      linkedin: pg.linkedin || "",
      youtube: pg.youtube || "",
      tiktok: pg.tiktok || "",
      x: pg.x || "",
    },
    restrictedTopics: Array.isArray(bg.restrictedTopics) ? bg.restrictedTopics : [],
    externalResearchPolicy: ["disabled", "on_request", "auto"].includes(
      bg.externalResearchPolicy
    )
      ? bg.externalResearchPolicy
      : "on_request",
    allowedExternalDomains: Array.isArray(bg.allowedExternalDomains)
      ? bg.allowedExternalDomains
      : [],
  };
};

const ASSIGNABLE_PRESETS = ["default", "editor", "approver", "publisher", "analyst"];

const COMPANY_PROFILE_FIELDS = [
  "name",
  "description",
  "logoUrl",
  "website",
  "industry",
  "contactEmail",
  "contactPhone",
  "settings",
];

const BRAND_FIELDS = [
  "brandVoice",
  "targetAudience",
  "preferredLanguage",
  "contentPreferences",
  "brandGuidelines",
];

const getRequiredUpdatePermissions = (body) => {
  const required = new Set();

  if (COMPANY_PROFILE_FIELDS.some((field) => body[field] !== undefined)) {
    required.add("company.update");
  }

  if (BRAND_FIELDS.some((field) => body[field] !== undefined)) {
    required.add("brand.manage");
  }

  if (body.products !== undefined) {
    required.add("products.manage");
  }

  return [...required];
};

const serializeMembership = (membership) => ({
  role: membership.role,
  status: membership.status,
  joinedAt: membership.joinedAt,
  permissions: COMPANY_PERMISSIONS.filter((permission) =>
    hasCompanyPermission(membership, permission)
  ),
});

const buildPermissionCatalog = () => ({
  permissions: [...COMPANY_PERMISSIONS],
  presets: ASSIGNABLE_PRESETS.reduce((presets, preset) => {
    presets[preset] = [
      ...(preset === "default"
        ? ROLE_PERMISSION_PRESETS.member
        : ROLE_PERMISSION_PRESETS[preset] || []),
    ];

    return presets;
  }, {}),
});

const sanitizeCompany = (company, owner) => ({
  id: company._id,
  name: company.name,
  slug: company.slug,
  description: company.description || "",
  logoUrl: company.logoUrl || "",
  industry: company.industry || "",
  website: company.website || "",
  contactEmail: company.contactEmail || "",
  contactPhone: company.contactPhone || "",
  brandVoice: company.brandVoice || "",
  targetAudience: company.targetAudience || "",
  preferredLanguage: company.preferredLanguage || "English",
  contentPreferences: company.contentPreferences || "",
  brandGuidelines: sanitizeBrandGuidelines(company.brandGuidelines),
  products: Array.isArray(company.products) ? company.products : [],
  status: company.status,
  settings: company.settings || {},
  owner: owner
    ? {
      id: owner._id || owner.id,
      name: owner.name,
    }
    : null,
  createdAt: company.createdAt,
  updatedAt: company.updatedAt,
});

const createCompany = async (req, res) => {
  try {
    const { name, slug, description, settings } = req.body || {};
    const companyName = String(name || "").trim();

    if (companyName.length < 2 || companyName.length > 120) {
      return res.status(400).json({
        success: false,
        message: "Company name must be between 2 and 120 characters",
      });
    }

    let companySlug = String(slug || "").trim().toLowerCase();

    if (companySlug) {
      if (!isValidSlug(companySlug)) {
        return res.status(400).json({
          success: false,
          message:
            "Slug must be 3-60 characters and contain only lowercase letters, numbers and hyphens",
        });
      }

      const slugExists = await Company.exists({ slug: companySlug });

      if (slugExists) {
        return res.status(409).json({
          success: false,
          message: "Company slug is already taken",
        });
      }
    } else {
      companySlug = await getUniqueCompanySlug(companyName);
    }

    const companyDescription =
      description === undefined || description === null
        ? ""
        : String(description).trim();

    if (companyDescription.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Description must be 1000 characters or fewer",
      });
    }

    let companySettings = {};

    if (settings !== undefined) {
      if (!isPlainObject(settings)) {
        return res.status(400).json({
          success: false,
          message: "Settings must be an object",
        });
      }

      if (JSON.stringify(settings).length > 20000) {
        return res.status(400).json({
          success: false,
          message: "Settings payload is too large",
        });
      }

      companySettings = settings;
    }

    const company = await Company.create({
      name: companyName,
      slug: companySlug,
      description: companyDescription,
      status: "active",
      ownerUserId: req.user._id,
      settings: companySettings,
    });

    const membership = await CompanyMember.create({
      companyId: company._id,
      userId: req.user._id,
      role: "owner",
      status: "active",
      joinedAt: new Date(),
    });

    return res.status(201).json({
      success: true,
      message: "Company created successfully",
      data: {
        company: sanitizeCompany(company, req.user),
        membership: {
          id: membership._id,
          role: membership.role,
          status: membership.status,
          joinedAt: membership.joinedAt,
        },
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Company slug is already taken",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not create company",
    });
  }
};

const listMyCompanies = async (req, res) => {
  try {
    const companies = await getUserCompanyMemberships(req.user._id);

    return res.json({
      success: true,
      data: {
        companies,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load companies",
    });
  }
};

const getCompanyDetails = async (req, res) => {
  try {
    const owner = await User.findById(req.company.ownerUserId)
      .select("name")
      .lean();

    const data = {
      company: sanitizeCompany(req.company, owner),
      membership: serializeMembership(req.companyMembership),
    };

    if (hasCompanyPermission(req.companyMembership, "permissions.manage")) {
      data.permissionCatalog = buildPermissionCatalog();
    }

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load company details",
    });
  }
};

const updateCompany = async (req, res) => {
  try {
    const body = req.body || {};

    const requiredPermissions = getRequiredUpdatePermissions(body);
    const missingPermissions = requiredPermissions.filter(
      (permission) => !hasCompanyPermission(req.companyMembership, permission)
    );

    if (missingPermissions.length > 0) {
      return res.status(403).json({
        success: false,
        message: "Insufficient company permissions",
        requiredPermissions: missingPermissions,
      });
    }

    const updates = {};

    if (body.name !== undefined) {
      const value = String(body.name || "").trim();
      if (value.length < 2 || value.length > 120) {
        return res.status(400).json({
          success: false,
          message: "Company name must be between 2 and 120 characters",
        });
      }
      updates.name = value;
    }

    if (body.description !== undefined) {
      const value = String(body.description ?? "").trim();
      if (value.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Description must be 1000 characters or fewer",
        });
      }
      updates.description = value;
    }

    for (const key of ["logoUrl", "website"]) {
      if (body[key] !== undefined) {
        const value = String(body[key] ?? "").trim();
        if (value.length > 500 || !isHttpUrl(value)) {
          return res.status(400).json({
            success: false,
            message: `${key} must be a valid http(s) URL or empty`,
          });
        }
        updates[key] = value;
      }
    }

    if (body.industry !== undefined) {
      const value = String(body.industry ?? "").trim();
      if (value.length > 120) {
        return res.status(400).json({
          success: false,
          message: "Industry must be 120 characters or fewer",
        });
      }
      updates.industry = value;
    }

    if (body.contactEmail !== undefined) {
      const value = String(body.contactEmail ?? "").trim().toLowerCase();
      if (value.length > 254 || !isEmailOrEmpty(value)) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid contact email",
        });
      }
      updates.contactEmail = value;
    }

    if (body.contactPhone !== undefined) {
      const value = String(body.contactPhone ?? "").trim();
      if (value.length > 50) {
        return res.status(400).json({
          success: false,
          message: "Contact phone must be 50 characters or fewer",
        });
      }
      updates.contactPhone = value;
    }

    if (body.brandVoice !== undefined) {
      const value = String(body.brandVoice ?? "").trim();
      if (value.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Brand voice must be 1000 characters or fewer",
        });
      }
      updates.brandVoice = value;
    }

    if (body.targetAudience !== undefined) {
      const value = String(body.targetAudience ?? "").trim();
      if (value.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Target audience must be 1000 characters or fewer",
        });
      }
      updates.targetAudience = value;
    }

    if (body.preferredLanguage !== undefined) {
      const value = String(body.preferredLanguage ?? "").trim();
      if (value.length > 50) {
        return res.status(400).json({
          success: false,
          message: "Preferred language must be 50 characters or fewer",
        });
      }
      updates.preferredLanguage = value;
    }

    if (body.contentPreferences !== undefined) {
      const value = String(body.contentPreferences ?? "").trim();
      if (value.length > 2000) {
        return res.status(400).json({
          success: false,
          message: "Content preferences must be 2000 characters or fewer",
        });
      }
      updates.contentPreferences = value;
    }

    if (body.brandGuidelines !== undefined) {
      if (!isPlainObject(body.brandGuidelines)) {
        return res.status(400).json({
          success: false,
          message: "Brand guidelines must be an object",
        });
      }

      const bg = body.brandGuidelines;
      const existingBg = sanitizeBrandGuidelines(req.company?.brandGuidelines);
      const nextBg = {
        ...existingBg,
        hashtagRules: { ...existingBg.hashtagRules },
        platformGuidelines: { ...existingBg.platformGuidelines },
      };

      if (bg.writingStyle !== undefined) {
        const value = String(bg.writingStyle ?? "").trim();
        if (value.length > 1000) {
          return res.status(400).json({
            success: false,
            message: "Writing style must be 1000 characters or fewer",
          });
        }
        nextBg.writingStyle = value;
      }

      if (bg.hashtagRules !== undefined) {
        if (!isPlainObject(bg.hashtagRules)) {
          return res.status(400).json({
            success: false,
            message: "Hashtag rules must be an object",
          });
        }
        const hr = bg.hashtagRules;
        if (hr.maxCount !== undefined) {
          const count = Number(hr.maxCount);
          if (!Number.isInteger(count) || count < 0 || count > 30) {
            return res.status(400).json({
              success: false,
              message: "Hashtag maxCount must be an integer between 0 and 30",
            });
          }
          nextBg.hashtagRules.maxCount = count;
        }
        for (const tagField of ["requiredTags", "bannedTags"]) {
          if (hr[tagField] !== undefined) {
            if (!Array.isArray(hr[tagField]) || hr[tagField].length > 30) {
              return res.status(400).json({
                success: false,
                message: `${tagField} must be an array with at most 30 items`,
              });
            }
            const tags = hr[tagField].map((t) => String(t ?? "").trim()).filter(Boolean);
            if (tags.some((t) => t.length > 50)) {
              return res.status(400).json({
                success: false,
                message: `Each tag in ${tagField} must be 50 characters or fewer`,
              });
            }
            nextBg.hashtagRules[tagField] = tags;
          }
        }
        if (hr.styleNotes !== undefined) {
          const notes = String(hr.styleNotes ?? "").trim();
          if (notes.length > 500) {
            return res.status(400).json({
              success: false,
              message: "Hashtag style notes must be 500 characters or fewer",
            });
          }
          nextBg.hashtagRules.styleNotes = notes;
        }
      }

      if (bg.platformGuidelines !== undefined) {
        if (!isPlainObject(bg.platformGuidelines)) {
          return res.status(400).json({
            success: false,
            message: "Platform guidelines must be an object",
          });
        }
        for (const platformKey of ["telegram", "facebook", "instagram", "linkedin", "youtube", "tiktok", "x"]) {
          if (bg.platformGuidelines[platformKey] !== undefined) {
            const text = String(bg.platformGuidelines[platformKey] ?? "").trim();
            if (text.length > 1000) {
              return res.status(400).json({
                success: false,
                message: `${platformKey} guidelines must be 1000 characters or fewer`,
              });
            }
            nextBg.platformGuidelines[platformKey] = text;
          }
        }
      }

      if (bg.restrictedTopics !== undefined) {
        if (!Array.isArray(bg.restrictedTopics) || bg.restrictedTopics.length > 50) {
          return res.status(400).json({
            success: false,
            message: "Restricted topics must be an array with at most 50 items",
          });
        }
        const topics = bg.restrictedTopics.map((t) => String(t ?? "").trim()).filter(Boolean);
        if (topics.some((t) => t.length > 100)) {
          return res.status(400).json({
            success: false,
            message: "Each restricted topic must be 100 characters or fewer",
          });
        }
        nextBg.restrictedTopics = topics;
      }

      if (bg.externalResearchPolicy !== undefined) {
        const policy = String(bg.externalResearchPolicy ?? "").trim();
        if (!["disabled", "on_request", "auto"].includes(policy)) {
          return res.status(400).json({
            success: false,
            message: "externalResearchPolicy must be disabled, on_request, or auto",
          });
        }
        nextBg.externalResearchPolicy = policy;
      }

      if (bg.allowedExternalDomains !== undefined) {
        if (
          !Array.isArray(bg.allowedExternalDomains) ||
          bg.allowedExternalDomains.length > 50
        ) {
          return res.status(400).json({
            success: false,
            message: "allowedExternalDomains must be an array with at most 50 items",
          });
        }
        const domains = bg.allowedExternalDomains
          .map((d) => String(d ?? "").trim().toLowerCase())
          .filter(Boolean);
        if (domains.some((d) => d.length > 255 || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d))) {
          return res.status(400).json({
            success: false,
            message: "Each allowed external domain must be a valid domain name",
          });
        }
        nextBg.allowedExternalDomains = domains;
      }

      updates.brandGuidelines = nextBg;
    }

    if (body.settings !== undefined) {
      if (!isPlainObject(body.settings)) {
        return res.status(400).json({
          success: false,
          message: "Settings must be an object",
        });
      }
      if (JSON.stringify(body.settings).length > 20000) {
        return res.status(400).json({
          success: false,
          message: "Settings payload is too large",
        });
      }
      updates.settings = body.settings;
    }

    if (body.products !== undefined) {
      if (!Array.isArray(body.products) || body.products.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Products must be an array with at most 100 items",
        });
      }

      const products = [];

      for (const item of body.products) {
        if (!isPlainObject(item)) {
          return res.status(400).json({
            success: false,
            message: "Each product or service must be an object",
          });
        }

        const name = String(item.name || "").trim();
        const description = String(item.description ?? "").trim();
        const kind = String(item.kind || "product").trim().toLowerCase();
        const link = String(item.link ?? "").trim();
        const price = String(item.price ?? "").trim();

        if (!name || name.length > 120) {
          return res.status(400).json({
            success: false,
            message: "Product or service name is required and must be 120 characters or fewer",
          });
        }
        if (description.length > 1000) {
          return res.status(400).json({
            success: false,
            message: "Product or service description must be 1000 characters or fewer",
          });
        }
        if (!["product", "service"].includes(kind)) {
          return res.status(400).json({
            success: false,
            message: "Product kind must be product or service",
          });
        }
        if (link.length > 500 || !isHttpUrl(link)) {
          return res.status(400).json({
            success: false,
            message: "Product or service link must be a valid http(s) URL or empty",
          });
        }
        if (price.length > 50) {
          return res.status(400).json({
            success: false,
            message: "Product or service price must be 50 characters or fewer",
          });
        }

        const product = { name, description, kind, link, price };
        if (item._id && mongoose.isValidObjectId(item._id)) {
          product._id = item._id;
        }
        products.push(product);
      }

      updates.products = products;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid company updates provided",
      });
    }

    const updated = await Company.findByIdAndUpdate(
      req.company._id,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    const owner = await User.findById(updated.ownerUserId).select("name").lean();

    // Critical: Await company update logging to ensure audit trail for privileged operations
    await recordAuditLog({
      action: "company.updated",
      resourceType: "company",
      resourceId: String(updated._id),
      companyId: updated._id,
      outcome: "success",
      actorUserId: req.user._id,
      ip: getClientIp(req),
      metadata: { status: updated.status },
    });
    await recordSecurityEvent({
      type: "company.updated",
      severity: "low",
      outcome: "success",
      actorUserId: req.user._id,
      companyId: updated._id,
      action: "company.updated",
      resourceType: "company",
      resourceId: String(updated._id),
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
      metadata: { status: updated.status },
    });

    const data = {
      company: sanitizeCompany(updated, owner),
      membership: serializeMembership(req.companyMembership),
    };

    if (hasCompanyPermission(req.companyMembership, "permissions.manage")) {
      data.permissionCatalog = buildPermissionCatalog();
    }

    return res.json({
      success: true,
      message: "Company updated successfully",
      data,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      const firstError = error.errors ? Object.values(error.errors)[0] : null;
      return res.status(400).json({
        success: false,
        message: firstError?.message || "Invalid company data",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not update company",
    });
  }
};

module.exports = {
  createCompany,
  listMyCompanies,
  getCompanyDetails,
  updateCompany,
};

