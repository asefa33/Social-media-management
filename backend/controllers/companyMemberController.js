const mongoose = require("mongoose");
const { COMPANY_PERMISSIONS, ROLE_PERMISSION_PRESETS } = require("../config/companyPermissions");
const { hasCompanyPermission } = require("../middleware/requireCompanyPermission");
const CompanyMember = require("../models/CompanyMember");
const User = require("../models/User");
const getClientIp = require("../utils/getClientIp");
const {
  recordSecurityEvent,
  recordAuditLog,
} = require("../services/securityService");

const MEMBER_POPULATE = {
  path: "userId",
  select: "name email role",
};

const serializeMember = (membership, includeSensitive = true) => {
  const user =
    membership.userId && membership.userId._id ? membership.userId : null;

  if (!user) {
    return null;
  }

  return {
    id: membership._id,
    user: {
      id: user._id,
      name: user.name,
      ...(includeSensitive
        ? {
          email: user.email,
          platformRole: user.role,
        }
        : {}),
    },
    companyRole: membership.role,
    status: membership.status,
    invitedBy: membership.invitedBy,
    joinedAt: membership.joinedAt,
    createdAt: membership.createdAt,
    ...(includeSensitive
      ? {
          permissionPreset: membership.permissionPreset || "default",
          permissionGrants: membership.permissionGrants || [],
          permissionDenials: membership.permissionDenials || [],
        }
      : {}),
  };
};

const listMembers = async (req, res) => {
  try {
    const members = await CompanyMember.find({
      companyId: req.params.companyId,
    })
      .populate(MEMBER_POPULATE)
      .sort({ joinedAt: -1 })
      .lean();

    const canManageMembers = hasCompanyPermission(
      req.companyMembership,
      "permissions.manage"
    );

    return res.json({
      success: true,
      data: {
        members: members
          .map((membership) => serializeMember(membership, canManageMembers))
          .filter(Boolean),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load company members",
    });
  }
};

const addMember = async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const role = String(req.body?.role || "member").trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    if (!["admin", "member"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be admin or member",
      });
    }

    const user = await User.findOne({ email }).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const existingMembership = await CompanyMember.findOne({
      companyId: req.params.companyId,
      userId: user._id,
    });

    if (existingMembership) {
      return res.status(409).json({
        success: false,
        message: "User is already a member of this company",
      });
    }

    const created = await CompanyMember.create({
      companyId: req.params.companyId,
      userId: user._id,
      role,
      status: "active",
      invitedBy: req.user._id,
      joinedAt: new Date(),
    });

    const member = await CompanyMember.findById(created._id)
      .populate(MEMBER_POPULATE)
      .lean();

    recordAuditLog({
      action: "company.member.added",
      resourceType: "company_member",
      resourceId: String(created._id),
      companyId: req.company._id,
      outcome: "success",
      actorUserId: req.user._id,
      ip: getClientIp(req),
      metadata: { companyRole: role, status: "active" },
    });
    recordSecurityEvent({
      type: "company.member.added",
      severity: "low",
      outcome: "success",
      actorUserId: req.user._id,
      subjectUserId: user._id,
      companyId: req.company._id,
      action: "company.member.added",
      resourceType: "company_member",
      resourceId: String(created._id),
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
      metadata: { companyRole: role, status: "active" },
    });

    return res.status(201).json({
      success: true,
      message: "Member added successfully",
      data: {
        member: serializeMember(member, true),
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "User is already a member of this company",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not add company member",
    });
  }
};

const updateMember = async (req, res) => {
  try {
    const memberId = req.params.memberId;

    if (!mongoose.isValidObjectId(memberId)) {
      return res.status(404).json({
        success: false,
        message: "Member not found",
      });
    }

    const member = await CompanyMember.findOne({
      _id: memberId,
      companyId: req.params.companyId,
    });

    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Member not found",
      });
    }

    if (member.role === "owner") {
      return res.status(400).json({
        success: false,
        message: "Owner membership cannot be modified",
      });
    }

    const previousRole = member.role;
    const previousStatus = member.status;
    const { role, status } = req.body || {};
    let hasUpdate = false;

    if (role !== undefined) {
      const nextRole = String(role).trim().toLowerCase();

      if (!["admin", "member"].includes(nextRole)) {
        return res.status(400).json({
          success: false,
          message: "Role must be admin or member",
        });
      }

      member.role = nextRole;
      hasUpdate = true;
    }

    if (status !== undefined) {
      const nextStatus = String(status).trim().toLowerCase();

      if (!["active", "suspended"].includes(nextStatus)) {
        return res.status(400).json({
          success: false,
          message: "Status must be active or suspended",
        });
      }

      member.status = nextStatus;
      hasUpdate = true;
    }

    if (!hasUpdate) {
      return res.status(400).json({
        success: false,
        message: "No valid member updates provided",
      });
    }

    await member.save();

    const updated = await CompanyMember.findById(member._id)
      .populate(MEMBER_POPULATE)
      .lean();

    if (member.role !== previousRole) {
      recordAuditLog({
        action: "company.member.role_changed",
        resourceType: "company_member",
        resourceId: String(member._id),
        companyId: req.company._id,
        outcome: "success",
        actorUserId: req.user._id,
        ip: getClientIp(req),
        metadata: { companyRole: member.role, status: member.status },
      });
      recordSecurityEvent({
        type: "company.member.role_changed",
        severity: "medium",
        outcome: "success",
        actorUserId: req.user._id,
        subjectUserId: member.userId,
        companyId: req.company._id,
        action: "company.member.role_changed",
        resourceType: "company_member",
        resourceId: String(member._id),
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { companyRole: member.role, status: member.status },
      });
    }

    if (member.status !== previousStatus) {
      const suspended = member.status === "suspended";

      recordAuditLog({
        action: "company.member.status_changed",
        resourceType: "company_member",
        resourceId: String(member._id),
        companyId: req.company._id,
        outcome: "success",
        actorUserId: req.user._id,
        ip: getClientIp(req),
        metadata: { status: member.status },
      });
      recordSecurityEvent({
        type: suspended ? "company.member.suspended" : "company.member.status_changed",
        severity: suspended ? "medium" : "low",
        outcome: "success",
        actorUserId: req.user._id,
        subjectUserId: member.userId,
        companyId: req.company._id,
        action: "company.member.status_changed",
        resourceType: "company_member",
        resourceId: String(member._id),
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { status: member.status },
      });
    }

    return res.json({
      success: true,
      message: "Member updated successfully",
      data: {
        member: serializeMember(updated, true),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not update company member",
    });
  }
};

const updateMemberPermissions = async (req, res) => {
  try {
    const { companyId, memberId } = req.params;

    if (
      !mongoose.isValidObjectId(companyId) ||
      !mongoose.isValidObjectId(memberId)
    ) {
      return res.status(404).json({
        success: false,
        message: "Member not found",
      });
    }

    const member = await CompanyMember.findOne({
      _id: memberId,
      companyId,
    });

    if (!member || member.role === "owner") {
      return res.status(404).json({
        success: false,
        message: "Editable company member not found",
      });
    }

    const body = req.body || {};
    const allowedPresets = [
      "default",
      "editor",
      "approver",
      "publisher",
      "analyst",
    ];

    const hasPreset = Object.prototype.hasOwnProperty.call(
      body,
      "permissionPreset"
    );
    const hasGrants = Object.prototype.hasOwnProperty.call(
      body,
      "permissionGrants"
    );
    const hasDenials = Object.prototype.hasOwnProperty.call(
      body,
      "permissionDenials"
    );

    if (!hasPreset && !hasGrants && !hasDenials) {
      return res.status(400).json({
        success: false,
        message: "No permission updates provided",
      });
    }

    if (
      hasPreset &&
      !allowedPresets.includes(body.permissionPreset)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid permission preset",
        allowedPresets,
      });
    }

    const validatePermissionList = (value, fieldName) => {
      if (!Array.isArray(value)) {
        return {
          valid: false,
          message: `${fieldName} must be an array`,
        };
      }

      if (
        value.some(
          (permission) =>
            typeof permission !== "string" ||
            !COMPANY_PERMISSIONS.includes(permission)
        )
      ) {
        return {
          valid: false,
          message: `${fieldName} contains an invalid permission`,
        };
      }

      return {
        valid: true,
        values: [...new Set(value)],
      };
    };

    let grants = member.permissionGrants || [];
    let denials = member.permissionDenials || [];

    if (hasGrants) {
      const result = validatePermissionList(
        body.permissionGrants,
        "permissionGrants"
      );

      if (!result.valid) {
        return res.status(400).json({
          success: false,
          message: result.message,
        });
      }

      grants = result.values;
    }

    if (hasDenials) {
      const result = validatePermissionList(
        body.permissionDenials,
        "permissionDenials"
      );

      if (!result.valid) {
        return res.status(400).json({
          success: false,
          message: result.message,
        });
      }

      denials = result.values;
    }

    const conflictingPermissions = grants.filter((permission) =>
      denials.includes(permission)
    );

    if (conflictingPermissions.length > 0) {
      return res.status(400).json({
        success: false,
        message: "A permission cannot be both granted and denied",
        conflictingPermissions,
      });
    }

    const actorIsOwner = req.companyMembership?.role === "owner";

    if (!actorIsOwner) {
      if (String(member.userId) === String(req.user._id)) {
        return res.status(403).json({
          success: false,
          message: "You cannot change your own permissions",
        });
      }

      if (member.role === "admin") {
        return res.status(403).json({
          success: false,
          message: "Only the company owner can change admin permissions",
        });
      }

      const actorPermissions = COMPANY_PERMISSIONS.filter((permission) =>
        hasCompanyPermission(req.companyMembership, permission)
      );

      const targetPreset = hasPreset
        ? body.permissionPreset
        : member.permissionPreset || "default";

      const targetPresetPermissions =
        ROLE_PERMISSION_PRESETS[targetPreset] || ROLE_PERMISSION_PRESETS.member;

      const targetEffectivePermissions = new Set(
        [...targetPresetPermissions, ...grants].filter(
          (permission) => !denials.includes(permission)
        )
      );

      const excessivePermissions = [...targetEffectivePermissions].filter(
        (permission) => !actorPermissions.includes(permission)
      );

      if (excessivePermissions.length > 0) {
        return res.status(403).json({
          success: false,
          message: "You cannot grant permissions you do not have",
          excessivePermissions,
        });
      }
    }

    if (hasPreset) member.permissionPreset = body.permissionPreset;
    if (hasGrants) member.permissionGrants = grants;
    if (hasDenials) member.permissionDenials = denials;

    await member.save();

    await Promise.all([
      recordAuditLog({
        action: "company.member.permissions_updated",
        resourceType: "company_member",
        resourceId: String(member._id),
        companyId: req.company._id,
        outcome: "success",
        actorUserId: req.user._id,
        ip: getClientIp(req),
        metadata: {
          role: member.role,
          count: grants.length + denials.length,
        },
      }),
      recordSecurityEvent({
        type: "company.member.permissions_updated",
        severity: "medium",
        outcome: "success",
        actorUserId: req.user._id,
        subjectUserId: member.userId,
        companyId: req.company._id,
        action: "company.member.permissions_updated",
        resourceType: "company_member",
        resourceId: String(member._id),
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: {
          role: member.role,
          count: grants.length + denials.length,
        },
      }),
    ]);

    const updated = await CompanyMember.findById(member._id)
      .populate(MEMBER_POPULATE)
      .lean();

    return res.json({
      success: true,
      message: "Member permissions updated successfully",
      data: {
        member: serializeMember(updated, true),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not update member permissions",
    });
  }
};
const removeMember = async (req, res) => {
  try {
    const memberId = req.params.memberId;

    if (!mongoose.isValidObjectId(memberId)) {
      return res.status(404).json({
        success: false,
        message: "Member not found",
      });
    }

    const member = await CompanyMember.findOne({
      _id: memberId,
      companyId: req.params.companyId,
    });

    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Member not found",
      });
    }

    if (member.role === "owner") {
      return res.status(400).json({
        success: false,
        message: "Owner membership cannot be removed",
      });
    }

    await CompanyMember.deleteOne({ _id: member._id });

    recordAuditLog({
      action: "company.member.removed",
      resourceType: "company_member",
      resourceId: String(member._id),
      companyId: req.company._id,
      outcome: "success",
      actorUserId: req.user._id,
      ip: getClientIp(req),
      metadata: { companyRole: member.role, status: member.status },
    });
    recordSecurityEvent({
      type: "company.member.removed",
      severity: "medium",
      outcome: "success",
      actorUserId: req.user._id,
      subjectUserId: member.userId,
      companyId: req.company._id,
      action: "company.member.removed",
      resourceType: "company_member",
      resourceId: String(member._id),
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
      metadata: { companyRole: member.role, status: member.status },
    });

    return res.json({
      success: true,
      message: "Member removed successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not remove company member",
    });
  }
};

module.exports = {
  listMembers,
  addMember,
  updateMember,
  updateMemberPermissions,
  removeMember,
};








