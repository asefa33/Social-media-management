const mongoose = require("mongoose");

const postSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      trim: true,
    },

    topic: {
      type: String,
      trim: true,
    },

    content: {
      type: String,
      required: [true, "Content is required"],
    },

    // Media attachments
    attachments: [
      {
        mediaId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Media",
        },
        url: {
          type: String,
          trim: true,
        },
        mediaType: {
          type: String,
          enum: ["image", "video", "document", "other"],
        },
        filename: {
          type: String,
          trim: true,
        },
      },
    ],

    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },

    platform: {
      type: String,
      trim: true,
    },

    platforms: [
      {
        type: String,
        trim: true,
      },
    ],

    status: {
      type: String,
      enum: [
        "draft",
        "pending_approval",
        "approved",
        "rejected",
        "scheduled",
        "publishing",
        "published",
        "publish_failed",
      ],
      default: "draft",
      lowercase: true,
      trim: true,
    },

    contentType: {
      type: String,
      trim: true,
    },

    language: {
      type: String,
      trim: true,
    },

    tone: {
      type: String,
      trim: true,
    },

    scheduledAt: {
      type: Date,
    },

    // IANA timezone used when the user picked the publication time. The
    // scheduledAt instant itself is always stored in UTC.
    scheduleTimezone: {
      type: String,
      trim: true,
      maxlength: 64,
      default: "",
    },

    schedulePlatform: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 32,
      default: "",
    },

    scheduleAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SocialAccount",
      default: null,
    },

    // Set when an operator cancels a schedule; the post returns to approved.
    scheduleCancelledAt: {
      type: Date,
      default: null,
    },

    // Earliest time the scheduler may retry a failed scheduled publication.
    scheduledRetryAt: {
      type: Date,
      default: null,
    },

    publishedAt: {
      type: Date,
    },

    archivedAt: {
      type: Date,
      default: null,
    },

    archivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    telegramMessageId: {
      type: Number,
    },

    telegramMessageDeletedAt: {
      type: Date,
      default: null,
    },

    telegramChatId: {
      type: String,
      trim: true,
      maxlength: 64,
      default: "",
    },

    // Facebook fields
    facebookPostId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },

    facebookPageId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },

    // Instagram fields
    instagramMediaId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },

    instagramUserId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },

    // LinkedIn fields
    linkedinPostId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },

    linkedinUrn: {
      type: String,
      trim: true,
      maxlength: 256,
      default: "",
    },

    // Twitter fields
    twitterTweetId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },

    // YouTube fields
    youtubeVideoId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },

    // TikTok fields
    tiktokVideoId: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },

    publishAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    publishingStartedAt: {
      type: Date,
    },

    lastPublishError: {
      type: String,
      trim: true,
      maxlength: 64,
      default: "",
    },

    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    reviewedAt: {
      type: Date,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

postSchema.index({ companyId: 1, status: 1, createdAt: -1 });
postSchema.index({ companyId: 1, status: 1, publishedAt: -1 });
postSchema.index({ companyId: 1, archivedAt: 1, status: 1, publishedAt: -1 });
postSchema.index({ companyId: 1, createdBy: 1, createdAt: -1 });
postSchema.index({ status: 1, createdAt: -1 });
postSchema.index({ status: 1, scheduledAt: 1 });
postSchema.index({ status: 1, scheduledAt: 1, scheduledRetryAt: 1 });
postSchema.index({ companyId: 1, status: 1, scheduledAt: 1 });
postSchema.index({ platform: 1, status: 1 });
postSchema.index({ platforms: 1, status: 1 });

module.exports = mongoose.model("Post", postSchema);
