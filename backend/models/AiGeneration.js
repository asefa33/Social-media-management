"use strict";

const mongoose = require("mongoose");
const { LIMITS } = require("../config/aiContent");

const aiGenerationSchema = new mongoose.Schema(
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
    kind: {
      type: String,
      enum: ["generate", "transform"],
      required: true,
    },
    // Generation settings (never secrets).
    parameters: {
      topic: { type: String, default: "", maxlength: LIMITS.topic },
      additionalInstructions: {
        type: String,
        default: "",
        maxlength: LIMITS.additionalInstructions,
      },
      targetAudience: {
        type: String,
        default: "",
        maxlength: LIMITS.targetAudience,
      },
      variations: { type: Number, default: 1, min: 1, max: 5 },
      templateId: { type: String, default: "" },
      templateName: { type: String, default: "", maxlength: LIMITS.templateName },
      mode: { type: String, default: "" },
      targetLanguage: { type: String, default: "" },
      targetPlatform: { type: String, default: "" },
    },
    platform: { type: String, required: true, index: true },
    platforms: { type: [String], default: [] },
    contentType: { type: String, default: "" },
    language: { type: String, default: "" },
    tone: { type: String, default: "" },
    // Output is stored only for successful generations and is company-scoped.
    content: { type: String, default: "" },
    variations: { type: [String], default: [] },
    charCount: { type: Number, default: 0 },
    model: { type: String, default: "" },
    provider: { type: String, default: "gemini" },
    usage: {
      inputTokens: { type: Number, default: 0 },
      outputTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
    },
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
      default: null,
    },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

aiGenerationSchema.index({ companyId: 1, createdAt: -1 });
aiGenerationSchema.index({ companyId: 1, kind: 1, createdAt: -1 });
aiGenerationSchema.index({ companyId: 1, platform: 1, createdAt: -1 });
aiGenerationSchema.index({ companyId: 1, contentType: 1, createdAt: -1 });

// Retention: generated content is deleted automatically after 90 days.
aiGenerationSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: LIMITS.historyRetentionDays * 24 * 60 * 60 }
);

module.exports = mongoose.model("AiGeneration", aiGenerationSchema);
