const mongoose = require("mongoose");

const knowledgeDocumentSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },
    sourceType: {
      type: String,
      enum: ["uploaded_document", "approved_post"],
      required: true,
    },
    sourcePostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
    },
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: 200,
    },
    category: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    mimeType: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    originalFilename: {
      type: String,
      trim: true,
      maxlength: 255,
      default: "",
    },
    fileSizeBytes: {
      type: Number,
      min: 0,
      default: 0,
    },
    sha256Hash: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
    },
    storageKey: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
      select: false,
    },
    status: {
      type: String,
      enum: ["active", "archived", "deleted"],
      default: "active",
    },
    processingStatus: {
      type: String,
      enum: ["pending", "processing", "ready", "failed"],
      default: "pending",
    },
    processingError: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    chunkCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    embeddingModel: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    embeddingDimensions: {
      type: Number,
      min: 1,
      default: 768,
    },
    sourceVersion: {
      type: Number,
      min: 1,
      default: 1,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

knowledgeDocumentSchema.index({ companyId: 1, status: 1, createdAt: -1 });
knowledgeDocumentSchema.index({ companyId: 1, processingStatus: 1, createdAt: 1 });
knowledgeDocumentSchema.index({ companyId: 1, sha256Hash: 1 });
knowledgeDocumentSchema.index(
  { companyId: 1, sourcePostId: 1 },
  {
    unique: true,
    partialFilterExpression: { sourcePostId: { $type: "objectId" } },
  }
);

module.exports = mongoose.model("KnowledgeDocument", knowledgeDocumentSchema);
