const getClientIp = require("../utils/getClientIp");
const { recordSecurityEvent } = require("../services/securityService");

const requireAdmin = async (req, res, next) => {
  if (!req.user || req.user.role !== "admin") {
    // Critical: Await admin denial logging to ensure privilege escalation attempts are recorded
    await recordSecurityEvent({
      type: "authz.forbidden",
      severity: "medium",
      outcome: "denied",
      actorUserId: req.user?._id,
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
      metadata: {
        requiredRole: "admin",
        method: req.method,
        path: `${req.baseUrl}${req.path}`,
      },
    });

    return res.status(403).json({
      success: false,
      message: "Admin access required",
    });
  }

  next();
};

module.exports = requireAdmin;
