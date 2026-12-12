const getClientIp = require("../utils/getClientIp");
const { recordSecurityEvent } = require("../services/securityService");

const requireCompanyRole = (roles = []) => {
  const allowedRoles = Array.isArray(roles) ? roles : [roles];

  return (req, res, next) => {
    const role = req.companyMembership?.role;

    if (!role || !allowedRoles.includes(role)) {
      recordSecurityEvent({
        type: "authz.forbidden",
        severity: "medium",
        outcome: "denied",
        actorUserId: req.user?._id,
        companyId: req.company?._id || req.params?.companyId,
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: {
          requiredRoles: allowedRoles.join(","),
          companyRole: role || "",
          method: req.method,
          path: `${req.baseUrl}${req.path}`,
        },
      });

      return res.status(403).json({
        success: false,
        message: "Insufficient company permissions",
      });
    }

    next();
  };
};

module.exports = requireCompanyRole;
