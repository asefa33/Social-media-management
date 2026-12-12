const mongoose = require("mongoose");

const mediaFolderSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },

    name: {
      type: String,
      required: [true, "Folder name is required"],
      trim: true,
      maxlength: 100,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MediaFolder",
      default: null,
      index: true,
    },

    color: {
      type: String,
      trim: true,
      default: "#6366f1",
      match: /^#[0-9A-F]{6}$/i,
    },

    icon: {
      type: String,
      trim: true,
      default: "Folder",
      maxlength: 50,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Creator is required"],
    },

    order: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes
mediaFolderSchema.index({ companyId: 1, isActive: 1, order: 1 });
mediaFolderSchema.index({ companyId: 1, parentId: 1, order: 1 });

// Unique folder name per company and parent
mediaFolderSchema.index(
  { companyId: 1, parentId: 1, name: 1 },
  { unique: true }
);

module.exports = mongoose.model("MediaFolder", mediaFolderSchema);
