const Company = require("../models/Company");
const SocialAccount = require("../models/SocialAccount");
const TelegramConnection = require("../models/TelegramConnection");
const AuditLog = require("../models/AuditLog");

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRING_WINDOW_MS = 7 * DAY_MS;
const RECENT_COMPANIES_LIMIT = 5;
const RECENT_ACTIVITY_LIMIT = 8;

const firstCount = (rows) => Number(rows?.[0]?.count || 0);

const reduceStatusCounts = (rows = []) =>
  rows.reduce((acc, row) => {
    const key = String(row._id || "").toLowerCase();
    if (key) acc[key] = Number(row.count || 0);
    return acc;
  }, {});

// GET /api/admin/overview
const getAdminOverview = async (req, res) => {
  try {
    const now = new Date();
    const expiringBefore = new Date(now.getTime() + EXPIRING_WINDOW_MS);

    const [companyFacet, socialFacet, telegramFacet, recentCompanies, recentActivity] =
      await Promise.all([
        Company.aggregate([
          { $match: { deletedAt: null } },
          {
            $facet: {
              total: [{ $count: "count" }],
              active: [{ $match: { status: "active" } }, { $count: "count" }],
              suspended: [
                { $match: { status: "suspended" } },
                { $count: "count" },
              ],
            },
          },
        ]),
        SocialAccount.aggregate([
          { $match: { deletedAt: null } },
          {
            $facet: {
              total: [{ $count: "count" }],
              byStatus: [
                { $group: { _id: "$status", count: { $sum: 1 } } },
              ],
              healthy: [
                {
                  $match: {
                    status: "connected",
                    isActive: { $ne: false },
                    $or: [
                      { tokenExpiresAt: null },
                      { tokenExpiresAt: { $gt: now } },
                    ],
                  },
                },
                { $count: "count" },
              ],
              expiringSoon: [
                {
                  $match: {
                    status: "connected",
                    tokenExpiresAt: { $gte: now, $lte: expiringBefore },
                  },
                },
                { $count: "count" },
              ],
              tokenExpired: [
                {
                  $match: {
                    status: "connected",
                    tokenExpiresAt: { $lt: now },
                  },
                },
                { $count: "count" },
              ],
            },
          },
        ]),
        TelegramConnection.aggregate([
          {
            $facet: {
              total: [{ $count: "count" }],
              connected: [
                { $match: { status: "connected" } },
                { $count: "count" },
              ],
              disconnected: [
                { $match: { status: "disconnected" } },
                { $count: "count" },
              ],
            },
          },
        ]),
        Company.find({ deletedAt: null })
          .sort({ createdAt: -1 })
          .limit(RECENT_COMPANIES_LIMIT)
          .select("name slug status industry createdAt ownerUserId")
          .populate("ownerUserId", "name email")
          .lean(),
        AuditLog.find({})
          .sort({ createdAt: -1 })
          .limit(RECENT_ACTIVITY_LIMIT)
          .select("-ipHash")
          .populate("actorUserId", "name email role")
          .populate("companyId", "name slug")
          .lean(),
      ]);

    const companyData = companyFacet[0] || {};
    const socialData = socialFacet[0] || {};
    const telegramData = telegramFacet[0] || {};

    const socialStatusCounts = reduceStatusCounts(socialData.byStatus);

    const socialAccounts = {
      total: firstCount(socialData.total),
      healthy: firstCount(socialData.healthy),
      expiringSoon: firstCount(socialData.expiringSoon),
      expired:
        (socialStatusCounts.expired || 0) + firstCount(socialData.tokenExpired),
      disconnected: socialStatusCounts.disconnected || 0,
      error: (socialStatusCounts.error || 0) + (socialStatusCounts.revoked || 0),
    };

    const telegram = {
      total: firstCount(telegramData.total),
      connected: firstCount(telegramData.connected),
      disconnected: firstCount(telegramData.disconnected),
    };

    return res.status(200).json({
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        companies: {
          total: firstCount(companyData.total),
          active: firstCount(companyData.active),
          suspended: firstCount(companyData.suspended),
        },
        socialAccounts,
        telegram,
        connectedAccountsTotal: socialAccounts.healthy + telegram.connected,
        recentCompanies,
        recentActivity,
      },
    });
  } catch (error) {
    console.error("Admin overview failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not load admin overview",
    });
  }
};

module.exports = {
  getAdminOverview,
};
