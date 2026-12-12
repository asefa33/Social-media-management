const mongoose = require("mongoose");

const securityEventSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true,
    },
    severity: {
      type: String,
      enum: ["info", "low", "medium", "high", "critical"],
      default: "info",
      index: true,
    },
    outcome: {
      type: String,
      enum: ["success", "failure", "denied", "requested"],
      default: "success",
      index: true,
    },
    actorUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    subjectUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      index: true,
    },
    action: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    resourceType: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
      index: true,
    },
    resourceId: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    emailHash: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
      index: true,
    },
    ipHash: {
      type: String,
      trim: true,
      maxlength: 128,
      default: "",
      index: true,
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    alertStatus: {
      type: String,
      enum: ["open", "acknowledged", "resolved"],
      default: "open",
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    reviewedAt: {
      type: Date,
    },
    kind: {
      type: String,
      enum: ["event", "alert"],
      default: "event",
      index: true,
    },
    fingerprint: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },
    occurrenceCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    lastSeenAt: {
      type: Date,
    },
    alertOpen: {
      type: Boolean,
      default: false,
    },
    windowEventCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    windowStartedAt: {
      type: Date,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

securityEventSchema.index({ createdAt: -1 });
securityEventSchema.index({ type: 1, createdAt: -1 });
securityEventSchema.index({ severity: 1, createdAt: -1 });
securityEventSchema.index({ outcome: 1, createdAt: -1 });
securityEventSchema.index({ actorUserId: 1, createdAt: -1 });
securityEventSchema.index({ companyId: 1, createdAt: -1 });
securityEventSchema.index({ alertStatus: 1, createdAt: -1 });
securityEventSchema.index({ fingerprint: 1, alertStatus: 1 });
securityEventSchema.index(
  { fingerprint: 1 },
  {
    unique: true,
    partialFilterExpression: { kind: "alert", alertOpen: true },
  }
);
securityEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("SecurityEvent", securityEventSchema);
