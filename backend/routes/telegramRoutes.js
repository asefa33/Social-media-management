const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const requireCompanyMembership = require("../middleware/requireCompanyMembership");
const { requireCompanyPermission } = require("../middleware/requireCompanyPermission");
const {
  getTelegramStatus,
  connectTelegram,
  testTelegram,
  disconnectTelegram,
  deleteTelegram,
} = require("../controllers/telegramController");

router.get(
  "/:companyId/telegram/status",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("social_accounts.view"),
  getTelegramStatus
);

router.post(
  "/:companyId/telegram/connect",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("social_accounts.connect"),
  connectTelegram
);

router.post(
  "/:companyId/telegram/test",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("social_accounts.manage"),
  testTelegram
);

router.delete(
  "/:companyId/telegram/connection",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("social_accounts.disconnect"),
  disconnectTelegram
);

router.delete(
  "/:companyId/telegram/connection/record",
  authMiddleware,
  requireCompanyMembership,
  requireCompanyPermission("social_accounts.disconnect"),
  deleteTelegram
);

module.exports = router;
