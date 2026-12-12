const mongoose = require("mongoose");

const oauthStateSchema = new mongoose.Schema(
  {
    state: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    platform: {
      type: String,
      required: true,
      enum: ["facebook", "instagram", "linkedin", "youtube", "tiktok", "twitter"],
      lowercase: true,
      trim: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },

    // PKCE code verifier for platforms that support it
    codeVerifier: {
      type: String,
      default: "",
    },

    // Additional data needed for callback processing
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    used: {
      type: Boolean,
      default: false,
      index: true,
    },

    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

// TTL index to auto-delete expired states
oauthStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Index for finding unused states
oauthStateSchema.index({ used: 1, expiresAt: 1 });

module.exports = mongoose.model("OAuthState", oauthStateSchema);
