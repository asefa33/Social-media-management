const mongoose = require("mongoose");

const publishAttemptSchema = new mongoose.Schema(
  {
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
      required: [true, "Post is required"],
      index: true,
    },

    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },

    attempt: {
      type: Number,
      required: true,
      min: 1,
    },

    trigger: {
      type: String,
      enum: ["manual", "scheduler", "reconcile"],
      default: "manual",
      lowercase: true,
      trim: true,
    },

    previousStatus: {
      type: String,
      trim: true,
      maxlength: 32,
      default: "",
    },

    status: {
      type: String,
      enum: ["pending", "sent", "failed", "uncertain"],
      default: "pending",
      lowercase: true,
      trim: true,
    },

    platform: {
      type: String,
      enum: ["telegram", "facebook", "instagram", "linkedin", "twitter", "youtube", "tiktok"],
      trim: true,
      lowercase: true,
    },

    telegramMessageId: {
      type: Number,
    },

    facebookPostId: {
      type: String,
      trim: true,
    },

    instagramMediaId: {
      type: String,
      trim: true,
    },

    linkedinPostId: {
      type: String,
      trim: true,
    },

    twitterTweetId: {
      type: String,
      trim: true,
    },

    youtubeVideoId: {
      type: String,
      trim: true,
    },

    tiktokVideoId: {
      type: String,
      trim: true,
    },

    errorCategory: {
      type: String,
      trim: true,
      maxlength: 64,
      default: "",
    },

    errorMessage: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },
  },
  { timestamps: true }
);

publishAttemptSchema.index({ postId: 1, attempt: 1 }, { unique: true });
publishAttemptSchema.index({ companyId: 1, createdAt: -1 });
publishAttemptSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model("PublishAttempt", publishAttemptSchema);
