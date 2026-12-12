const mongoose = require("mongoose");

const mediaSchema = new mongoose.Schema(
  {
    // Core identification
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },

    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Uploader is required"],
      index: true,
    },

    // File information
    originalFilename: {
      type: String,
      required: [true, "Original filename is required"],
      trim: true,
      maxlength: 255,
    },

    filename: {
      type: String,
      required: [true, "Filename is required"],
      trim: true,
      unique: true,
      index: true,
    },

    storagePath: {
      type: String,
      required: [true, "Storage path is required"],
      trim: true,
    },

    url: {
      type: String,
      required: [true, "URL is required"],
      trim: true,
    },

    // File metadata
    mimeType: {
      type: String,
      required: [true, "MIME type is required"],
      trim: true,
      lowercase: true,
    },

    fileSize: {
      type: Number,
      required: [true, "File size is required"],
      min: 0,
    },

    mediaType: {
      type: String,
      enum: ["image", "video", "document", "other"],
      required: [true, "Media type is required"],
      index: true,
    },

    // Image/video specific metadata
    dimensions: {
      width: {
        type: Number,
        min: 0,
      },
      height: {
        type: Number,
        min: 0,
      },
    },

    duration: {
      type: Number,
      min: 0,
    },

    // Organization
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MediaFolder",
      default: null,
      index: true,
    },

    tags: [
      {
        type: String,
        trim: true,
        lowercase: true,
        maxlength: 50,
      },
    ],

    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    altText: {
      type: String,
      trim: true,
      maxlength: 255,
      default: "",
    },

    // Status and usage tracking
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    usageCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    lastUsedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for efficient queries
mediaSchema.index({ companyId: 1, isActive: 1, createdAt: -1 });
mediaSchema.index({ companyId: 1, mediaType: 1, createdAt: -1 });
mediaSchema.index({ companyId: 1, folderId: 1, createdAt: -1 });
mediaSchema.index({ companyId: 1, tags: 1 });
mediaSchema.index({ companyId: 1, uploadedBy: 1, createdAt: -1 });

// Text index for search
mediaSchema.index({
  originalFilename: "text",
  description: "text",
  tags: "text",
  altText: "text",
});

module.exports = mongoose.model("Media", mediaSchema);
