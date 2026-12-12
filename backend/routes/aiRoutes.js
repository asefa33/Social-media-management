const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const requireCompanyMembership = require("../middleware/requireCompanyMembership");
const { requireCompanyPermission } = require("../middleware/requireCompanyPermission");
const {
  generateContent,
  transformContent,
  listTemplates,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  listHistory,
  getHistoryItem,
  getMeta,
} = require("../controllers/aiController");

const withCompanyAccess = (permission) => [
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission(permission),
];

router.get(
  "/:companyId/ai/meta",
  ...withCompanyAccess("ai.generate"),
  getMeta
);

router.post(
  "/:companyId/ai/generate",
  ...withCompanyAccess("ai.generate"),
  generateContent
);

router.post(
  "/:companyId/ai/transform",
  ...withCompanyAccess("ai.generate"),
  transformContent
);

router.get(
  "/:companyId/ai/templates",
  ...withCompanyAccess("ai.generate"),
  listTemplates
);

router.post(
  "/:companyId/ai/templates",
  ...withCompanyAccess("brand.manage"),
  createTemplate
);

router.patch(
  "/:companyId/ai/templates/:templateId",
  ...withCompanyAccess("brand.manage"),
  updateTemplate
);

router.delete(
  "/:companyId/ai/templates/:templateId",
  ...withCompanyAccess("brand.manage"),
  deleteTemplate
);

router.get(
  "/:companyId/ai/history",
  ...withCompanyAccess("ai.generate"),
  listHistory
);

router.get(
  "/:companyId/ai/history/:generationId",
  ...withCompanyAccess("ai.generate"),
  getHistoryItem
);

module.exports = router;
