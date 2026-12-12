const jwt = require("jsonwebtoken");
const User = require("../models/User");
const getClientIp = require("../utils/getClientIp");
const { recordSecurityEvent } = require("../services/securityService");

const authMiddleware = async (req, res, next) => {
  try {
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Server authentication is not configured",
      });
    }

    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (!decoded.id) {
      return res.status(401).json({
        success: false,
        message: "Invalid token",
      });
    }

    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      recordSecurityEvent({
        type: "auth.token_invalid",
        severity: "low",
        outcome: "failure",
        actorUserId: decoded.id,
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { reason: "user_not_found" },
      });

      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.passwordChangedAt && decoded.iat) {
      const passwordChangedAtSeconds = Math.floor(
        user.passwordChangedAt.getTime() / 1000
      );

      if (decoded.iat < passwordChangedAtSeconds) {
        return res.status(401).json({
          success: false,
          message: "Session expired. Please log in again.",
        });
      }
    }

    req.user = user;
    next();
  } catch (error) {
    if (
      error?.name === "JsonWebTokenError" ||
      error?.name === "TokenExpiredError" ||
      error?.name === "NotBeforeError"
    ) {
      recordSecurityEvent({
        type: "auth.token_invalid",
        severity: "low",
        outcome: "failure",
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { reason: "invalid_or_expired_token" },
      });
    }

    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

module.exports = authMiddleware;
