const mongoose = require("mongoose");

const socialAccountSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },

    platform: {
      type: String,
      required: [true, "Platform is required"],
      enum: ["facebook", "instagram", "linkedin", "youtube", "tiktok", "twitter"],
      lowercase: true,
      trim: true,
      index: true,
    },

    // Platform-specific account ID (Facebook Page ID, Instagram Business Account ID, etc.)
    platformAccountId: {
      type: String,
      required: [true, "Platform account ID is required"],
      trim: true,
      maxlength: 200,
    },

    accountName: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },

    username: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },

    profileImage: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    accountType: {
      type: String,
      trim: true,
      maxlength: 50,
      default: "", // e.g., "page", "user", "channel", "business", "creator"
    },

    // Encrypted access token
    accessToken: {
      type: String,
      required: [true, "Access token is required"],
      select: false, // Never return in queries by default
    },

    // Encrypted refresh token (where supported)
    refreshToken: {
      type: String,
      default: "",
      select: false,
    },

    tokenExpiresAt: {
      type: Date,
    },

    grantedScopes: {
      type: [String],
      default: [],
    },
        isActive: {
      type: Boolean,
      default: true,
    },

    status: {
      type: String,
      enum: ["connected", "disconnected", "expired", "revoked", "error"],
      default: "connected",
      lowercase: true,
      trim: true,
      index: true,
    },

    // Disconnect revokes local access but keeps the account record so it can
    // be reconnected. Delete soft-deletes the record and hides it everywhere.
    disconnectedAt: {
      type: Date,
    },

    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },

    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    connectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    connectedAt: {
      type: Date,
      default: Date.now,
    },

    lastTokenRefreshAt: {
      type: Date,
    },

    lastVerifiedAt: {
      type: Date,
    },

    lastError: {
      message: {
        type: String,
        trim: true,
        maxlength: 500,
        default: "",
      },
      code: {
        type: String,
        trim: true,
        maxlength: 100,
        default: "",
      },
      occurredAt: {
        type: Date,
      },
    },

    // Platform-specific metadata (channel info, page info, etc.)
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

// Compound unique index: one platform account per company
socialAccountSchema.index(
  { companyId: 1, platform: 1, platformAccountId: 1 },
  { unique: true }
);

// Index for finding accounts by status
socialAccountSchema.index({ status: 1, tokenExpiresAt: 1 });

// Index for finding accounts needing refresh
socialAccountSchema.index({ status: 1, lastTokenRefreshAt: 1 });

module.exports = mongoose.model("SocialAccount", socialAccountSchema);
