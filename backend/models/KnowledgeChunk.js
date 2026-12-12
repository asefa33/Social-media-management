const mongoose = require("mongoose");

const knowledgeChunkSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "KnowledgeDocument",
      required: [true, "Knowledge document is required"],
      index: true,
    },
    sourcePostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
    },
    sourceType: {
      type: String,
      enum: ["uploaded_document", "approved_post"],
      required: true,
    },
    status: {
      type: String,
      enum: ["active", "stale", "deleted"],
      default: "active",
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    headingPath: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    content: {
      type: String,
      required: [true, "Chunk content is required"],
      trim: true,
      maxlength: 12000,
    },
    tokenEstimate: {
      type: Number,
      min: 0,
      default: 0,
    },
    embedding: {
      type: [Number],
      required: [true, "Embedding vector is required"],
      validate: {
        validator(values) {
          return Array.isArray(values) && values.length > 0;
        },
        message: "Embedding vector must not be empty",
      },
    },
    embeddingModel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    embeddingDimensions: {
      type: Number,
      required: true,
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
  },
  { timestamps: true }
);

knowledgeChunkSchema.index(
  { companyId: 1, documentId: 1, sourceVersion: 1, chunkIndex: 1 },
  { unique: true }
);
knowledgeChunkSchema.index({ companyId: 1, status: 1, sourceType: 1 });
knowledgeChunkSchema.index({ documentId: 1, status: 1 });

module.exports = mongoose.model("KnowledgeChunk", knowledgeChunkSchema);
