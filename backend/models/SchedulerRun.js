const mongoose = require("mongoose");

const SCHEDULER_RUN_RETENTION_DAYS = 30;

const schedulerRunSchema = new mongoose.Schema(
  {
    trigger: {
      type: String,
      enum: ["interval", "startup", "manual"],
      default: "interval",
    },
    intervalMs: {
      type: Number,
      default: 0,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    finishedAt: {
      type: Date,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    ok: {
      type: Boolean,
      default: false,
    },
    created: {
      type: Number,
      default: 0,
      min: 0,
    },
    updated: {
      type: Number,
      default: 0,
      min: 0,
    },
    escalated: {
      type: Number,
      default: 0,
      min: 0,
    },
    ruleErrors: {
      type: Number,
      default: 0,
      min: 0,
    },
    errorName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: false }
);

schedulerRunSchema.index({ startedAt: -1 });
schedulerRunSchema.index({ ok: 1, startedAt: -1 });
schedulerRunSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("SchedulerRun", schedulerRunSchema);
module.exports.SCHEDULER_RUN_RETENTION_DAYS = SCHEDULER_RUN_RETENTION_DAYS;
