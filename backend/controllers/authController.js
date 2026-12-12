const crypto = require("crypto");
const User = require("../models/User");
const generateToken = require("../utils/generateToken");
const getClientIp = require("../utils/getClientIp");
const { sendPasswordResetOtpEmail } = require("../services/emailService");
const { getUserCompanyMemberships } = require("../services/companyService");
const {
  recordSecurityEvent,
  recordAuditLog,
} = require("../services/securityService");

const sanitizeUser = (user) => {
  const userObject = user.toObject ? user.toObject() : user;
  delete userObject.password;
  return userObject;
};

const OTP_TTL_MS = 5 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const hashSecret = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");

const hashesMatch = (a, b) => {
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
};

const register = async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    const trimmedName = String(name || "").trim();
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const candidatePassword = String(password || "");

    if (!trimmedName || !normalizedEmail || !candidatePassword) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required",
      });
    }

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    if (candidatePassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password: candidatePassword,
      role: "user",
    });

    const token = generateToken(user);

    recordSecurityEvent({
      type: "auth.register.success",
      severity: "info",
      outcome: "success",
      actorUserId: user._id,
      action: "register",
      resourceType: "user",
      resourceId: String(user._id),
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
    });
    recordAuditLog({
      action: "auth.register",
      resourceType: "user",
      resourceId: String(user._id),
      outcome: "success",
      actorUserId: user._id,
      ip: getClientIp(req),
    });

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: {
        user: sanitizeUser(user),
        token,
        companies: [],
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Registration failed",
      error: error.message,
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const candidatePassword = String(password || "");

    if (!normalizedEmail || !candidatePassword) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({ email: normalizedEmail }).select(
      "+password"
    );

    if (!user) {
      recordSecurityEvent({
        type: "auth.login.failure",
        severity: "low",
        outcome: "failure",
        email: normalizedEmail,
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { reason: "invalid_credentials" },
      });

      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const isPasswordValid = await user.comparePassword(candidatePassword);


    if (!isPasswordValid) {
      recordSecurityEvent({
        type: "auth.login.failure",
        severity: "low",
        outcome: "failure",
        email: normalizedEmail,
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { reason: "invalid_credentials" },
      });

      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const token = generateToken(user);
    const companies = await getUserCompanyMemberships(user._id);

    // Critical: Await login success logging to ensure security audit trail
    await recordSecurityEvent({
      type: "auth.login.success",
      severity: "info",
      outcome: "success",
      actorUserId: user._id,
      action: "login",
      resourceType: "user",
      resourceId: String(user._id),
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
    });
    await recordAuditLog({
      action: "auth.login",
      resourceType: "user",
      resourceId: String(user._id),
      outcome: "success",
      actorUserId: user._id,
      ip: getClientIp(req),
    });

    return res.json({
      success: true,
      message: "Login successful",
      data: {
        user: sanitizeUser(user),
        token,
        companies,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Login failed",
      error: error.message,
    });
  }
};

const getMe = async (req, res) => {
  const companies = await getUserCompanyMemberships(req.user._id);

  return res.json({
    success: true,
    data: {
      user: req.user,
      companies,
    },
  });
};

const forgotPassword = async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const genericResponse = {
      success: true,
      message:
        "If an account exists for this email, a 6-digit verification code has been sent.",
    };

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    recordSecurityEvent({
      type: "auth.password_reset.request",
      severity: "info",
      outcome: "requested",
      email,
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
    });

    const user = await User.findOne({ email });

    if (!user) {
      return res.json(genericResponse);
    }

    const now = Date.now();
    const lastSentAt = user.passwordResetOtpLastSentAt
      ? new Date(user.passwordResetOtpLastSentAt).getTime()
      : 0;

    if (now - lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      return res.json(genericResponse);
    }

    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const otpHash = hashSecret(otp);

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          passwordResetOtpHash: otpHash,
          passwordResetOtpExpires: new Date(now + OTP_TTL_MS),
          passwordResetOtpAttempts: 0,
          passwordResetOtpLastSentAt: new Date(now),
        },
        $unset: {
          passwordResetTokenHash: 1,
          passwordResetTokenExpires: 1,
        },
      }
    );

    try {
      await sendPasswordResetOtpEmail({
        to: user.email,
        userName: user.name,
        otp,
      });
    } catch (emailError) {
      console.error("Password reset OTP email failed:", emailError.message);
    }

    const response = { ...genericResponse };

    if (
      process.env.NODE_ENV !== "production" &&
      (process.env.DEV_EXPOSE_OTP === "true" ||
        process.env.DEV_EXPOSE_RESET_TOKEN === "true")
    ) {
      response.devOtp = otp;
    }

    return res.json(response);
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not process password reset request",
    });
  }
};

const verifyOtp = async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const otp = String(req.body?.otp || "").trim();
    const invalidResponse = {
      success: false,
      message: "Invalid or expired OTP",
    };

    if (!/^\S+@\S+\.\S+$/.test(email) || !/^\d{6}$/.test(otp)) {
      return res.status(400).json(invalidResponse);
    }

    const user = await User.findOne({ email }).select(
      "+passwordResetOtpHash +passwordResetOtpExpires +passwordResetOtpAttempts +passwordResetOtpLastSentAt"
    );

    if (
      !user ||
      !user.passwordResetOtpHash ||
      !user.passwordResetOtpExpires ||
      user.passwordResetOtpExpires.getTime() < Date.now()
    ) {
      recordSecurityEvent({
        type: "auth.password_reset.verify.failure",
        severity: "low",
        outcome: "failure",
        email,
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { reason: "invalid_or_expired" },
      });

      return res.status(400).json(invalidResponse);
    }

    const attempts = user.passwordResetOtpAttempts || 0;

    if (attempts >= OTP_MAX_ATTEMPTS) {
      recordSecurityEvent({
        type: "auth.password_reset.verify.failure",
        severity: "low",
        outcome: "failure",
        email,
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { reason: "max_attempts" },
      });

      await User.updateOne(
        { _id: user._id },
        {
          $set: { passwordResetOtpAttempts: 0 },
          $unset: {
            passwordResetOtpHash: 1,
            passwordResetOtpExpires: 1,
          },
        }
      );

      return res.status(400).json(invalidResponse);
    }

    const otpHash = hashSecret(otp);

    if (!hashesMatch(otpHash, user.passwordResetOtpHash)) {
      const nextAttempts = attempts + 1;

      recordSecurityEvent({
        type: "auth.password_reset.verify.failure",
        severity: "low",
        outcome: "failure",
        email,
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { reason: "invalid_otp", attempts: nextAttempts },
      });

      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        await User.updateOne(
          { _id: user._id },
          {
            $set: { passwordResetOtpAttempts: 0 },
            $unset: {
              passwordResetOtpHash: 1,
              passwordResetOtpExpires: 1,
            },
          }
        );
      } else {
        await User.updateOne(
          { _id: user._id },
          { $set: { passwordResetOtpAttempts: nextAttempts } }
        );
      }

      return res.status(400).json(invalidResponse);
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenHash = hashSecret(resetToken);
    const resetTokenExpires = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          passwordResetTokenHash: resetTokenHash,
          passwordResetTokenExpires: resetTokenExpires,
        },
        $unset: {
          passwordResetOtpHash: 1,
          passwordResetOtpExpires: 1,
          passwordResetOtpAttempts: 1,
        },
      }
    );

    recordSecurityEvent({
      type: "auth.password_reset.verify.success",
      severity: "info",
      outcome: "success",
      email,
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
    });

    return res.json({
      success: true,
      message: "OTP verified. You can now reset your password.",
      data: {
        resetToken,
        expiresIn: Math.floor(RESET_TOKEN_TTL_MS / 1000),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not verify OTP",
    });
  }
};

const resetPassword = async (req, res) => {
  try {
    const token = String(req.body?.token || "").trim();
    const password = String(req.body?.password || "");

    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Reset token is required",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    const tokenHash = hashSecret(token);
    const user = await User.findOne({ passwordResetTokenHash: tokenHash }).select(
      "+passwordResetTokenHash +passwordResetTokenExpires"
    );

    if (
      !user ||
      !user.passwordResetTokenExpires ||
      user.passwordResetTokenExpires.getTime() < Date.now()
    ) {
      recordSecurityEvent({
        type: "auth.password_reset.complete.failure",
        severity: "low",
        outcome: "failure",
        resourceType: "password_reset",
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
        metadata: { reason: "invalid_or_expired_token" },
      });

      return res.status(400).json({
        success: false,
        message: "Invalid or expired reset token",
      });
    }

    await User.updateOne(
      { _id: user._id },
      {
        $unset: {
          passwordResetTokenHash: 1,
          passwordResetTokenExpires: 1,
          passwordResetOtpHash: 1,
          passwordResetOtpExpires: 1,
          passwordResetOtpAttempts: 1,
        },
      }
    );

    user.password = password;
    user.passwordChangedAt = new Date();
    await user.save();

    recordSecurityEvent({
      type: "auth.password_reset.complete.success",
      severity: "info",
      outcome: "success",
      actorUserId: user._id,
      action: "password_reset",
      resourceType: "user",
      resourceId: String(user._id),
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
    });
    recordAuditLog({
      action: "auth.password_reset.complete",
      resourceType: "user",
      resourceId: String(user._id),
      outcome: "success",
      actorUserId: user._id,
      ip: getClientIp(req),
    });

    return res.json({
      success: true,
      message: "Password reset successful. You can now log in with your new password.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Password reset failed",
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
  forgotPassword,
  verifyOtp,
  resetPassword,
};

// Update user profile
const updateProfile = async (req, res) => {
  try {
   const { name, email, bio } = req.body || {};

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
    // Validate and update email
if (email !== undefined) {
  const normalizedEmail = String(email).trim().toLowerCase();

  if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
    return res.status(400).json({
      success: false,
      message: "Please provide a valid email address",
    });
  }

  const existingUser = await User.findOne({
    email: normalizedEmail,
    _id: { $ne: user._id },
  });

  if (existingUser) {
    return res.status(409).json({
      success: false,
      message: "This email address is already in use",
    });
  }

  user.email = normalizedEmail;
}

    // Update allowed fields
    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (!trimmedName) {
        return res.status(400).json({
          success: false,
          message: "Name cannot be empty",
        });
      }
      user.name = trimmedName;
    }

    if (bio !== undefined) {
      user.bio = String(bio).trim().substring(0, 500);
    }

    await user.save();

    recordAuditLog({
      action: "user.profile.update",
      resourceType: "user",
      resourceId: String(user._id),
      outcome: "success",
      actorUserId: user._id,
      ip: getClientIp(req),
    });

    return res.json({
      success: true,
      message: "Profile updated successfully",
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error("Update profile error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update profile",
    });
  }
};

// Change password
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters",
      });
    }

    const user = await User.findById(req.user._id).select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Verify current password
    const isMatch = await user.matchPassword(currentPassword);

    if (!isMatch) {
      recordSecurityEvent({
        type: "auth.password.change.failed",
        severity: "medium",
        outcome: "failure",
        actorUserId: user._id,
        action: "change_password",
        resourceType: "user",
        resourceId: String(user._id),
        reason: "Invalid current password",
        ip: getClientIp(req),
        userAgent: req.headers["user-agent"],
      });

      return res.status(401).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    recordSecurityEvent({
      type: "auth.password.change.success",
      severity: "info",
      outcome: "success",
      actorUserId: user._id,
      action: "change_password",
      resourceType: "user",
      resourceId: String(user._id),
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
    });

    recordAuditLog({
      action: "user.password.change",
      resourceType: "user",
      resourceId: String(user._id),
      outcome: "success",
      actorUserId: user._id,
      ip: getClientIp(req),
    });

    return res.json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    console.error("Change password error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to change password",
    });
  }
};

// Update user preferences
const updatePreferences = async (req, res) => {
  try {
    const { preferences } = req.body || {};

    if (!preferences || typeof preferences !== "object") {
      return res.status(400).json({
        success: false,
        message: "Invalid preferences data",
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.preferences = preferences;
    await user.save();

    return res.json({
      success: true,
      message: "Preferences updated successfully",
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error("Update preferences error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update preferences",
    });
  }
};

module.exports = {
  register,
  verifyOtp,
  login,
  forgotPassword,
  resetPassword,
  getMe,
  updateProfile,
  changePassword,
  updatePreferences,
};

/**
 * Upload avatar
 */
const uploadAvatar = async (req, res) => {
  try {
    const userId = req.user.id;
    const file = req.file;

    if (!file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    // Validate file type
    if (!file.mimetype.startsWith("image/")) {
      return res.status(400).json({
        success: false,
        message: "Only image files are allowed",
      });
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      return res.status(400).json({
        success: false,
        message: "Image size must be less than 5MB",
      });
    }

    // Save file to upload directory
    const path = require("path");
    const fs = require("fs");
    const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, "../uploads");
    const avatarsDir = path.join(uploadDir, "avatars");

    // Ensure avatars directory exists
    if (!fs.existsSync(avatarsDir)) {
      fs.mkdirSync(avatarsDir, { recursive: true });
    }

    // Generate unique filename
    const fileExtension = path.extname(file.originalname);
    const filename = `avatar-${userId}-${Date.now()}${fileExtension}`;
    const filepath = path.join(avatarsDir, filename);

    // Write file
    fs.writeFileSync(filepath, file.buffer);

    // Update user avatar path
    const avatarUrl = `/uploads/avatars/${filename}`;

    const user = await User.findByIdAndUpdate(
      userId,
      { avatar: avatarUrl },
      { new: true }
    ).select("-password");

    recordAuditLog({
      action: "user.avatar.upload",
      resourceType: "user",
      resourceId: userId,
      outcome: "success",
      actorUserId: userId,
      metadata: { filename },
    });

    return res.status(200).json({
      success: true,
      message: "Avatar uploaded successfully",
      avatar: avatarUrl,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error("Upload avatar error:", error);

    recordAuditLog({
      action: "user.avatar.upload",
      resourceType: "user",
      resourceId: req.user.id,
      outcome: "failure",
      actorUserId: req.user.id,
      metadata: { error: error.message },
    });

    return res.status(500).json({
      success: false,
      message: "Server error while uploading avatar",
      error: error.message,
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
  forgotPassword,
  verifyOtp,
  resetPassword,
  updateProfile,
  changePassword,
  updatePreferences,
  uploadAvatar,
};
