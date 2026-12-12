"use strict";

const {
  COMPANY_PERMISSIONS,
  ROLE_PERMISSION_PRESETS,
} = require("../config/companyPermissions");

const VALID_PERMISSIONS = new Set(COMPANY_PERMISSIONS);

// Admin social-account control is core company functionality. Permission
// denials must not remove it, otherwise an admin can be locked out of
// connecting/managing the company's own accounts.
const ADMIN_ALWAYS_ALLOWED = new Set([
  "social_accounts.view",
  "social_accounts.connect",
  "social_accounts.manage",
  "social_accounts.disconnect",
]);

const hasCompanyPermission = (membership, permission) => {
  if (!membership || !permission || !VALID_PERMISSIONS.has(permission)) {
    return false;
  }

  if (membership.status !== "active") {
    return false;
  }

  const role = membership.role;

  // Only the Owner has immutable full company-level access.
  if (role === "owner") {
    return true;
  }

  if (role === "admin" && ADMIN_ALWAYS_ALLOWED.has(permission)) {
    return true;
  }

  const preset =
    role === "admin"
      ? "admin"
      : membership.permissionPreset || "default";

  const presetPermissions =
    ROLE_PERMISSION_PRESETS[preset] ||
    ROLE_PERMISSION_PRESETS.member;

  const grants = Array.isArray(membership.permissionGrants)
    ? membership.permissionGrants
    : [];

  const denials = Array.isArray(membership.permissionDenials)
    ? membership.permissionDenials
    : [];

  // Explicit denial takes precedence over preset and custom grant.
  if (denials.includes(permission)) {
    return false;
  }

  return (
    presetPermissions.includes(permission) ||
    grants.includes(permission)
  );
};

const requireCompanyPermission = (permission) => {
  return (req, res, next) => {
    if (!req.companyMembership) {
      return res.status(403).json({
        success: false,
        message: "Company membership is required",
      });
    }

    if (!hasCompanyPermission(req.companyMembership, permission)) {
      return res.status(403).json({
        success: false,
        message: "Insufficient company permissions",
        requiredPermission: permission,
      });
    }

    return next();
  };
};

module.exports = {
  hasCompanyPermission,
  requireCompanyPermission,
};
