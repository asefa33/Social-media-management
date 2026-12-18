const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/requireAdmin");

const { getDashboardAnalytics } = require("../controllers/adminController");

const {
  getOverview,
  getEvents,
  getAuditLogs,
  getAlerts,
  updateAlert,
  getAnalytics,
} = require("../controllers/securityController");

const {
  listCompanies,
  getCompanyDetails,
  createCompany,
  updateCompany,
  updateCompanyStatus,
  deleteCompany,
  searchUsers,
} = require("../controllers/adminCompanyController");

const {
  getAdminOverview,
} = require("../controllers/adminOverviewController");

const {
  listSocialAccounts,
  getCompanySocialAccounts,
  disconnectSocialAccount,
  updateSocialAccountStatus,
  deleteSocialAccount,
} = require("../controllers/adminSocialAccountController");

const {
  listActivityLogs,
  getCompanyActivity,
} = require("../controllers/adminActivityController");

// Global Admin analytics
router.get("/analytics", authMiddleware, requireAdmin, getDashboardAnalytics);

// Admin dashboard overview
router.get("/overview", authMiddleware, requireAdmin, getAdminOverview);

// Admin activity log (reuses the existing AuditLog collection)
router.get("/activity-logs", authMiddleware, requireAdmin, listActivityLogs);

// Security management
router.get("/security/overview", authMiddleware, requireAdmin, getOverview);
router.get("/security/events", authMiddleware, requireAdmin, getEvents);
router.get("/security/audit-logs", authMiddleware, requireAdmin, getAuditLogs);
router.get("/security/alerts", authMiddleware, requireAdmin, getAlerts);
router.patch("/security/alerts/:id", authMiddleware, requireAdmin, updateAlert);
router.get("/security/analytics", authMiddleware, requireAdmin, getAnalytics);

// Admin user search (for company owner selection)
router.get("/users", authMiddleware, requireAdmin, searchUsers);

// Global Admin company management
router.get("/companies", authMiddleware, requireAdmin, listCompanies);
router.post("/companies", authMiddleware, requireAdmin, createCompany);
router.get("/companies/:companyId", authMiddleware, requireAdmin, getCompanyDetails);
router.patch("/companies/:companyId", authMiddleware, requireAdmin, updateCompany);
router.patch("/companies/:companyId/status", authMiddleware, requireAdmin, updateCompanyStatus);
router.delete("/companies/:companyId", authMiddleware, requireAdmin, deleteCompany);

// Admin company social account inspection and activity
router.get(
  "/companies/:companyId/social-accounts",
  authMiddleware,
  requireAdmin,
  getCompanySocialAccounts
);
router.get(
  "/companies/:companyId/activity",
  authMiddleware,
  requireAdmin,
  getCompanyActivity
);

// Admin social account management (tokens are never returned)
router.get("/social-accounts", authMiddleware, requireAdmin, listSocialAccounts);
router.patch(
  "/social-accounts/:accountId/status",
  authMiddleware,
  requireAdmin,
  updateSocialAccountStatus
);
router.delete(
  "/social-accounts/:accountId",
  authMiddleware,
  requireAdmin,
  deleteSocialAccount
);
router.patch(
  "/social-accounts/:accountId/disconnect",
  authMiddleware,
  requireAdmin,
  disconnectSocialAccount
);

module.exports = router;
