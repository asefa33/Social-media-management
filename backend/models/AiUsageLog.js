const mongoose = require("mongoose");

const aiUsageLogSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    provider: {
      type: String,
      trim: true,
      default: "gemini",
    },
    operation: {
      type: String,
      enum: ["generate", "embed_query", "embed_document"],
      default: "generate",
    },
    model: {
      type: String,
      trim: true,
      default: "",
    },
    inputTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    outputTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    latencyMs: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ["success", "error"],
      default: "success",
    },
    errorCategory: {
      type: String,
      trim: true,
      default: "",
    },
    ragUsed: {
      type: Boolean,
      default: false,
    },
    retrievedChunkCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    retrievedSources: [
      {
        documentId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "KnowledgeDocument",
        },
        chunkId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "KnowledgeChunk",
        },
        sourceType: {
          type: String,
          trim: true,
          maxlength: 50,
          default: "",
        },
        score: {
          type: Number,
          default: 0,
        },
      },
    ],
    externalSources: [
      {
        externalSourceId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "ExternalSource",
        },
        url: {
          type: String,
          trim: true,
          maxlength: 1000,
          default: "",
        },
        title: {
          type: String,
          trim: true,
          maxlength: 300,
          default: "",
        },
        verificationStatus: {
          type: String,
          trim: true,
          maxlength: 50,
          default: "",
        },
      },
    ],
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
    },
    moderationFlags: [
      {
        type: String,
        trim: true,
        maxlength: 100,
      },
    ],
  },
  { timestamps: true }
);

aiUsageLogSchema.index({ companyId: 1, createdAt: -1 });
aiUsageLogSchema.index({ userId: 1, createdAt: -1 });
aiUsageLogSchema.index({ companyId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("AiUsageLog", aiUsageLogSchema);
