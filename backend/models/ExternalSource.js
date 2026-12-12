const mongoose = require("mongoose");

const externalSourceSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: [true, "Company is required"],
      index: true,
    },
    url: {
      type: String,
      required: [true, "Source URL is required"],
      trim: true,
      maxlength: 1000,
    },
    domain: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 255,
      default: "",
    },
    title: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    publisher: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    retrievedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    verificationStatus: {
      type: String,
      enum: ["unverified", "provider_grounded", "user_supplied"],
      default: "unverified",
    },
    provider: {
      type: String,
      trim: true,
      maxlength: 64,
      default: "",
    },
    snippet: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

externalSourceSchema.index({ companyId: 1, retrievedAt: -1 });
externalSourceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("ExternalSource", externalSourceSchema);
