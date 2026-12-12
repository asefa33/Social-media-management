const mongoose = require("mongoose");

const aiRateLimitCounterSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    scope: {
      type: String,
      enum: ["company", "user"],
      required: true,
    },
    windowType: {
      type: String,
      enum: ["hour", "day"],
      required: true,
    },
    windowStart: {
      type: Date,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    count: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: false }
);

aiRateLimitCounterSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("AiRateLimitCounter", aiRateLimitCounterSchema);
