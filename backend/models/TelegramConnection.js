const mongoose = require("mongoose");

const telegramConnectionSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      unique: true,
      index: true,
    },

    channelId: {
      type: String,
      trim: true,
      maxlength: 64,
      default: "",
    },

    channelUsername: {
      type: String,
      trim: true,
      maxlength: 64,
      default: "",
    },

    channelTitle: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },

    chatType: {
      type: String,
      trim: true,
      maxlength: 32,
      default: "",
    },

    botId: {
      type: Number,
    },

    botUsername: {
      type: String,
      trim: true,
      maxlength: 64,
      default: "",
    },

    status: {
      type: String,
      enum: ["connected", "disconnected"],
      default: "disconnected",
      lowercase: true,
      trim: true,
    },

    // Administrative status controlled by platform admins. It never changes the
    // Telegram connection itself; missing values are treated as active.
    isActive: {
      type: Boolean,
      default: true,
    },

    connectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    connectedAt: {
      type: Date,
    },

    lastVerifiedAt: {
      type: Date,
    },

    lastErrorCategory: {
      type: String,
      trim: true,
      maxlength: 64,
      default: "",
    },

    lastErrorAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

telegramConnectionSchema.index({ companyId: 1 }, { unique: true });
telegramConnectionSchema.index({ status: 1, updatedAt: -1 });

module.exports = mongoose.model("TelegramConnection", telegramConnectionSchema);
