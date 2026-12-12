const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const requireCompanyMembership = require("../middleware/requireCompanyMembership");
const { requireCompanyPermission } = require("../middleware/requireCompanyPermission");
const {
  createCompany,
  listMyCompanies,
  getCompanyDetails,
  updateCompany,
} = require("../controllers/companyController");
const {
  listMembers,
  addMember,
  updateMember,
  updateMemberPermissions,
  removeMember,
} = require("../controllers/companyMemberController");

router.post("/", authMiddleware, createCompany);
router.get("/", authMiddleware, listMyCompanies);
router.get(
  "/:companyId",
  authMiddleware,
  requireCompanyMembership,
  getCompanyDetails
);
router.patch(
  "/:companyId",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("company.update"),
  updateCompany
);
router.get(
  "/:companyId/members",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("members.view"),
  listMembers
);
router.post(
  "/:companyId/members",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("members.manage"),
  addMember
);
router.patch(
  "/:companyId/members/:memberId/permissions",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("permissions.manage"),
  updateMemberPermissions
);
router.patch(
  "/:companyId/members/:memberId",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("members.manage"),
  updateMember
);
router.delete(
  "/:companyId/members/:memberId",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("members.manage"),
  removeMember
);

module.exports = router;


