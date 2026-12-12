const mongoose = require("mongoose");
const { COMPANY_PERMISSIONS } = require("../config/companyPermissions");

const companyMemberSchema = new mongoose.Schema(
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

    role: {
      type: String,
      enum: ["owner", "admin", "member"],
      required: true,
      default: "member",
    },

    status: {
      type: String,
      enum: ["invited", "active", "suspended"],
      default: "active",
    },

    permissionPreset: {
      type: String,
      enum: ["default", "editor", "approver", "publisher", "analyst"],
      default: "default",
    },

    permissionGrants: {
      type: [{
        type: String,
        enum: COMPANY_PERMISSIONS,
      }],
      default: [],
    },

    permissionDenials: {
      type: [{
        type: String,
        enum: COMPANY_PERMISSIONS,
      }],
      default: [],
    },

    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

companyMemberSchema.index({ companyId: 1, userId: 1 }, { unique: true });
companyMemberSchema.index({ userId: 1, status: 1 });

module.exports = mongoose.model("CompanyMember", companyMemberSchema);
