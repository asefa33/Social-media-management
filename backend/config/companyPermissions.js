"use strict";

const COMPANY_PERMISSIONS = Object.freeze([
  "company.view",
  "company.update",

  "members.view",
  "members.manage",
  "permissions.manage",

  "brand.manage",
  "products.manage",
  "guidelines.manage",

  "posts.view",
  "posts.create",
  "posts.edit",
  "posts.delete",
  "posts.submit",
  "posts.approve",
  "posts.reject",
  "posts.schedule",
  "posts.publish",

  "social_accounts.view",
  "social_accounts.connect",
  "social_accounts.manage",
  "social_accounts.disconnect",

  "ai.generate",

  "media.view",
  "media.upload",
  "media.manage",

  "analytics.view",
  "audit.view",
]);

const ALL_PERMISSIONS = [...COMPANY_PERMISSIONS];

const ROLE_PERMISSION_PRESETS = Object.freeze({
  owner: ALL_PERMISSIONS,

  admin: ALL_PERMISSIONS.filter(
    (permission) => permission !== "company.delete"
  ),

  member: [
    "company.view",
    "members.view",
    "posts.view",
    "posts.create",
    "posts.edit",
    "posts.delete",
    "posts.submit",
    "social_accounts.view",
    "ai.generate",
    "media.view",
    "media.upload",
  ],

  editor: [
    "company.view",
    "posts.view",
    "posts.create",
    "posts.edit",
    "posts.delete",
    "posts.submit",
    "ai.generate",
    "media.view",
    "media.upload",
  ],

  approver: [
    "company.view",
    "posts.view",
    "posts.approve",
    "posts.reject",
  ],

  publisher: [
    "company.view",
    "posts.view",
    "posts.publish",
    "social_accounts.view",
  ],

  analyst: [
    "company.view",
    "posts.view",
    "social_accounts.view",
    "analytics.view",
  ],
});

module.exports = {
  COMPANY_PERMISSIONS,
  ROLE_PERMISSION_PRESETS,
};
