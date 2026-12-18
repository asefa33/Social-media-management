const mongoose = require("mongoose");

const SocialAccount = require("../models/SocialAccount");
const TelegramConnection = require("../models/TelegramConnection");
const Company = require("../models/Company");

const getClientIp = require("../utils/getClientIp");
const {
  recordSecurityEvent,
  recordAuditLog,
} = require("../services/securityService");

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRING_WINDOW_MS = 7 * DAY_MS;
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;

const SOCIAL_PLATFORMS = [
  "facebook",
  "instagram",
  "linkedin",
  "youtube",
  "tiktok",
  "twitter",
];
const TELEGRAM_PLATFORM = "telegram";
const PLATFORMS = [...SOCIAL_PLATFORMS, TELEGRAM_PLATFORM];
const ACCOUNT_STATUSES = ["connected", "disconnected", "expired", "revoked", "error"];
const STATUS_FILTERS = [...ACCOUNT_STATUSES, "expiring_soon", "inactive"];
const STATUS_CHANGE_REASON = "admin_status_change";

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const badRequest = (res, message) =>
  res.status(400).json({ success: false, message });

const computeHealth = (account, now = new Date()) => {
  const status = String(account.status || "").toLowerCase();
  const expiry = account.tokenExpiresAt ? new Date(account.tokenExpiresAt) : null;
  const hasExpiry = expiry && !Number.isNaN(expiry.getTime());
  const tokenExpired = hasExpiry && expiry.getTime() < now.getTime();
  const isExpired = status === "expired" || tokenExpired;
  const isExpiringSoon =
    !isExpired &&
    hasExpiry &&
    expiry.getTime() < now.getTime() + EXPIRING_WINDOW_MS;

  let state = "unknown";

  if (status === "disconnected") state = "disconnected";
  else if (status === "revoked" || status === "error") state = "error";
  else if (account.isActive === false) state = "inactive";
  else if (isExpired) state = "expired";
  else if (isExpiringSoon) state = "expiring_soon";
  else if (status === "connected") state = "healthy";

  return {
    state,
    isExpired: Boolean(isExpired),
    isExpiringSoon: Boolean(isExpiringSoon),
    tokenExpiresAt: account.tokenExpiresAt || null,
  };
};

// Never include accessToken/refreshToken or other credentials here.
const sanitizeAccount = (account) => {
  const company =
    account.companyId && account.companyId._id
      ? {
          _id: account.companyId._id,
          name: account.companyId.name || "",
          slug: account.companyId.slug || "",
          status: account.companyId.status || "",
        }
      : null;

  const accountKind = account.accountKind === TELEGRAM_PLATFORM ? TELEGRAM_PLATFORM : "oauth";

  return {
    _id: account._id,
    companyId: company ? company._id : account.companyId,
    company,
    accountKind,
    platform: account.platform,
    accountName: account.accountName || "",
    username: account.username || "",
    profileImage: account.profileImage || "",
    accountType: account.accountType || "",
    status: account.status || "unknown",
    isActive: account.isActive !== false,
    connectedAt: account.connectedAt || account.createdAt || null,
    disconnectedAt: account.disconnectedAt || null,
    lastTokenRefreshAt: account.lastTokenRefreshAt || null,
    lastVerifiedAt: account.lastVerifiedAt || null,
    lastError: account.lastError?.occurredAt
      ? {
          message: account.lastError.message || "",
          code: account.lastError.code || "",
          occurredAt: account.lastError.occurredAt,
        }
      : null,
    health: computeHealth(account),
    createdAt: account.createdAt || null,
    updatedAt: account.updatedAt || null,
    ...(accountKind === TELEGRAM_PLATFORM
      ? {
          telegram: {
            channelId: account.channelId || "",
            channelTitle: account.channelTitle || account.accountName || "",
            channelUsername: account.username || "",
            chatType: account.accountType || "",
            botUsername: account.botUsername || "",
            lastErrorCategory: account.lastErrorCategory || "",
            lastErrorAt: account.lastErrorAt || null,
          },
        }
      : {}),
  };
};

const sanitizeTelegramConnection = (connection) => {
  if (!connection) return null;

  const isConnected = connection.status === "connected";
  const isAdminActive = connection.isActive !== false;

  return {
    _id: connection._id,
    platform: TELEGRAM_PLATFORM,
    channelId: connection.channelId || "",
    channelUsername: connection.channelUsername || "",
    channelTitle: connection.channelTitle || "",
    chatType: connection.chatType || "",
    botUsername: connection.botUsername || "",
    status: connection.status || "disconnected",
    isActive: isConnected && isAdminActive,
    adminStatus: isAdminActive ? "active" : "inactive",
    connectedAt: connection.connectedAt || null,
    lastVerifiedAt: connection.lastVerifiedAt || null,
    lastErrorCategory: connection.lastErrorCategory || "",
    lastErrorAt: connection.lastErrorAt || null,
    health: {
      state: isConnected
        ? isAdminActive
          ? "healthy"
          : "inactive"
        : "disconnected",
      isExpired: false,
      isExpiringSoon: false,
      tokenExpiresAt: null,
    },
  };
};

const toTelegramListItem = (connection) => ({
  ...connection,
  platform: TELEGRAM_PLATFORM,
  accountKind: TELEGRAM_PLATFORM,
  accountName: connection.channelTitle || "",
  username: connection.channelUsername || "",
  accountType: connection.chatType || "",
  tokenExpiresAt: null,
  lastError: null,
});

const writeAdminSocialLogs = async (req, details) => {
  const common = {
    actorUserId: req.user?._id,
    companyId: details.companyId,
    ip: getClientIp(req),
    userAgent: req.headers["user-agent"],
    metadata: details.metadata || {},
  };
  const resourceType = details.resourceType || "social_account";

  const results = await Promise.allSettled([
    recordSecurityEvent({
      ...common,
      type: details.securityType,
      severity: details.severity || "medium",
      outcome: "success",
      action: details.action,
      resourceType,
      resourceId: details.resourceId,
    }),
    recordAuditLog({
      ...common,
      action: details.action,
      resourceType,
      resourceId: details.resourceId,
      outcome: "success",
    }),
  ]);

  results.forEach((result) => {
    if (result.status === "rejected") {
      console.error("Admin social account audit logging failed:", result.reason);
    }
  });
};

const sortTime = (value) => {
  const time = value ? new Date(value).getTime() : 0;
  return Number.isNaN(time) ? 0 : time;
};

const byMostRecent = (a, b) =>
  sortTime(b.connectedAt) - sortTime(a.connectedAt) ||
  sortTime(b.createdAt) - sortTime(a.createdAt);

const getAccountCounts = async () => {
  const [
    oauthTotal,
    oauthActive,
    oauthInactive,
    telegramTotal,
    telegramActive,
    telegramInactive,
  ] = await Promise.all([
    SocialAccount.countDocuments({ deletedAt: null }),
    SocialAccount.countDocuments({ deletedAt: null, isActive: { $ne: false } }),
    SocialAccount.countDocuments({
      deletedAt: null,
      isActive: false,
      status: "connected",
    }),
    TelegramConnection.countDocuments({}),
    TelegramConnection.countDocuments({ isActive: { $ne: false } }),
    TelegramConnection.countDocuments({ isActive: false, status: "connected" }),
  ]);

  return {
    total: oauthTotal + telegramTotal,
    oauth: oauthTotal,
    telegram: telegramTotal,
    active: oauthActive + telegramActive,
    inactive: oauthInactive + telegramInactive,
  };
};

const attachCompanies = async (items) => {
  if (!items.length) return items;

  const companyIds = [
    ...new Set(
      items
        .map((item) => String(item.companyId || ""))
        .filter((id) => mongoose.isValidObjectId(id))
    ),
  ];

  if (!companyIds.length) return items;

  const companies = await Company.find({ _id: { $in: companyIds } })
    .select("name slug status")
    .lean();
  const byId = new Map(
    companies.map((company) => [String(company._id), company])
  );

  return items.map((item) => {
    const company = byId.get(String(item.companyId || ""));
    return company ? { ...item, companyId: company } : item;
  });
};

// GET /api/admin/social-accounts
const listSocialAccounts = async (req, res) => {
  try {
    const query = req.query || {};
    const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
    const limit = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_PAGE_SIZE)
    );

    const now = new Date();
    const oauthMatch = { deletedAt: null };
    const telegramMatch = {};

    let platformFilter = "";
    if (query.platform !== undefined && query.platform !== "") {
      platformFilter = String(query.platform).trim().toLowerCase();
      if (platformFilter === "x") platformFilter = "twitter";

      if (!PLATFORMS.includes(platformFilter)) {
        return badRequest(res, "Invalid platform filter");
      }
    }

    if (query.companyId !== undefined && query.companyId !== "") {
      if (!mongoose.isValidObjectId(query.companyId)) {
        return badRequest(res, "Invalid companyId filter");
      }

      const companyObjectId = new mongoose.Types.ObjectId(query.companyId);
      oauthMatch.companyId = companyObjectId;
      telegramMatch.companyId = companyObjectId;
    }

    if (platformFilter && platformFilter !== TELEGRAM_PLATFORM) {
      oauthMatch.platform = platformFilter;
    }

    const includeOauth = platformFilter !== TELEGRAM_PLATFORM;
    let includeTelegram =
      !platformFilter || platformFilter === TELEGRAM_PLATFORM;

    if (query.status !== undefined && query.status !== "") {
      const status = String(query.status).trim().toLowerCase();

      if (!STATUS_FILTERS.includes(status)) {
        return badRequest(res, "Invalid status filter");
      }

      if (status === "expiring_soon") {
        oauthMatch.status = "connected";
        oauthMatch.tokenExpiresAt = {
          $gte: now,
          $lte: new Date(now.getTime() + EXPIRING_WINDOW_MS),
        };
        includeTelegram = false;
      } else if (status === "inactive") {
        oauthMatch.isActive = false;
        oauthMatch.status = "connected";
        telegramMatch.isActive = false;
        telegramMatch.status = "connected";
      } else {
        oauthMatch.status = status;
        telegramMatch.status = status;

        if (["expired", "error", "revoked"].includes(status)) {
          includeTelegram = false;
        }
      }
    }

    const search = String(query.search || "").trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search.slice(0, 100)), "i");
      oauthMatch.$or = [
        { accountName: regex },
        { username: regex },
        { platformAccountId: regex },
      ];
      telegramMatch.$or = [
        { channelTitle: regex },
        { channelUsername: regex },
        { channelId: regex },
      ];
    }

    // Fetch the top page*limit rows from each collection. The global top
    // page*limit rows are always contained in this union, so the merged
    // in-memory sort and slice stay correct for any page.
    const fetchLimit = page * limit;
    const [
      oauthAccounts,
      telegramConnections,
      oauthMatchedTotal,
      telegramMatchedTotal,
      counts,
    ] = await Promise.all([
      includeOauth
        ? SocialAccount.find(oauthMatch)
            .sort({ connectedAt: -1, createdAt: -1 })
            .limit(fetchLimit)
            .select("-accessToken -refreshToken")
            .lean()
        : [],
      includeTelegram
        ? TelegramConnection.find(telegramMatch)
            .sort({ connectedAt: -1, createdAt: -1 })
            .limit(fetchLimit)
            .lean()
        : [],
      includeOauth ? SocialAccount.countDocuments(oauthMatch) : 0,
      includeTelegram ? TelegramConnection.countDocuments(telegramMatch) : 0,
      getAccountCounts(),
    ]);

    const merged = [
      ...(includeOauth
        ? oauthAccounts.map((account) => ({
            ...account,
            accountKind: "oauth",
          }))
        : []),
      ...(includeTelegram
        ? telegramConnections.map(toTelegramListItem)
        : []),
    ].sort(byMostRecent);

    const pageItems = merged.slice((page - 1) * limit, page * limit);
    const withCompanies = await attachCompanies(pageItems);

    return res.status(200).json({
      success: true,
      data: {
        accounts: withCompanies.map(sanitizeAccount),
        total: oauthMatchedTotal + telegramMatchedTotal,
        page,
        limit,
        counts,
      },
    });
  } catch (error) {
    console.error("Admin social accounts list failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not load social accounts",
    });
  }
};

// GET /api/admin/companies/:companyId/social-accounts
const getCompanySocialAccounts = async (req, res) => {
  try {
    const { companyId } = req.params;

    if (!mongoose.isValidObjectId(companyId)) {
      return badRequest(res, "Invalid company ID");
    }

    const company = await Company.findOne({ _id: companyId, deletedAt: null })
      .select("name slug status")
      .lean();

    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    const [accounts, telegramConnection] = await Promise.all([
      SocialAccount.find({ companyId, deletedAt: null })
        .select("-accessToken -refreshToken")
        .sort({ connectedAt: -1 })
        .lean(),
      TelegramConnection.findOne({ companyId }).lean(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        company,
        accounts: accounts.map((account) =>
          sanitizeAccount({ ...account, companyId: company })
        ),
        telegram: sanitizeTelegramConnection(telegramConnection),
      },
    });
  } catch (error) {
    console.error("Admin company social accounts failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not load company social accounts",
    });
  }
};

// PATCH /api/admin/social-accounts/:accountId/disconnect
const disconnectSocialAccount = async (req, res) => {
  try {
    const { accountId } = req.params;

    if (!mongoose.isValidObjectId(accountId)) {
      return badRequest(res, "Invalid social account ID");
    }

    if (req.body?.confirm !== true) {
      return badRequest(
        res,
        "Explicit confirmation is required to disconnect a social account"
      );
    }

    const account = await SocialAccount.findOne({
      _id: accountId,
      deletedAt: null,
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        message: "Social account not found",
      });
    }

    if (account.status === "disconnected" && !account.isActive) {
      return res.status(200).json({
        success: true,
        message: "Social account is already disconnected",
        data: {
          account: {
            _id: account._id,
            platform: account.platform,
            status: "disconnected",
            disconnectedAt: account.disconnectedAt || null,
          },
        },
      });
    }

    const disconnectedAt = new Date();

    await SocialAccount.updateOne(
      { _id: account._id, deletedAt: null },
      {
        $set: {
          status: "disconnected",
          isActive: false,
          disconnectedAt,
        },
        $unset: { accessToken: "", refreshToken: "" },
      }
    );

    await writeAdminSocialLogs(req, {
      action: "admin.social_account.disconnected",
      securityType: "admin.social_account.disconnected",
      companyId: account.companyId,
      resourceId: String(account._id),
      metadata: {
        provider: account.platform,
        resource: account.accountName || account.username || "",
        status: account.status || "",
        reason: "admin_disconnect",
      },
    });

    return res.status(200).json({
      success: true,
      message: "Social account disconnected successfully",
      data: {
        account: {
          _id: account._id,
          platform: account.platform,
          status: "disconnected",
          disconnectedAt,
        },
      },
    });
  } catch (error) {
    console.error("Admin social account disconnect failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not disconnect social account",
    });
  }
};

// PATCH /api/admin/social-accounts/:accountId/status
const updateSocialAccountStatus = async (req, res) => {
  try {
    const { accountId } = req.params;
    const { accountType, isActive, confirm } = req.body || {};

    if (!mongoose.isValidObjectId(accountId)) {
      return badRequest(res, "Invalid social account ID");
    }

    if (confirm !== true) {
      return badRequest(
        res,
        "Explicit confirmation is required to change an account status"
      );
    }

    if (accountType !== "oauth" && accountType !== TELEGRAM_PLATFORM) {
      return badRequest(res, "Invalid accountType");
    }

    if (typeof isActive !== "boolean") {
      return badRequest(res, "isActive must be a boolean");
    }

    const notConnectedMessage =
      "Only connected accounts can be activated or deactivated administratively. Disconnected accounts must be reconnected by the company owner.";

    if (accountType === TELEGRAM_PLATFORM) {
      const connection = await TelegramConnection.findById(accountId).lean();

      if (!connection) {
        return res.status(404).json({
          success: false,
          message: "Telegram connection not found",
        });
      }

      if (connection.status !== "connected") {
        return res.status(409).json({
          success: false,
          message: notConnectedMessage,
        });
      }

      const currentlyActive = connection.isActive !== false;

      if (currentlyActive === isActive) {
        return res.status(200).json({
          success: true,
          message: `Telegram connection is already ${
            isActive ? "active" : "inactive"
          }`,
          data: { account: sanitizeAccount(toTelegramListItem(connection)) },
        });
      }

      // Administrative only: credentials, bot info and connection state are preserved.
      await TelegramConnection.updateOne(
        { _id: connection._id },
        { $set: { isActive } }
      );

      await writeAdminSocialLogs(req, {
        action: `admin.telegram_connection.${
          isActive ? "activated" : "deactivated"
        }`,
        securityType: `admin.telegram_connection.${
          isActive ? "activated" : "deactivated"
        }`,
        severity: "low",
        resourceType: "telegram_connection",
        companyId: connection.companyId,
        resourceId: String(connection._id),
        metadata: {
          provider: TELEGRAM_PLATFORM,
          resource: connection.channelTitle || connection.channelUsername || "",
          status: "connected",
          reason: STATUS_CHANGE_REASON,
        },
      });

      return res.status(200).json({
        success: true,
        message: `Telegram connection ${
          isActive ? "activated" : "deactivated"
        }`,
        data: {
          account: sanitizeAccount(
            toTelegramListItem({ ...connection, isActive })
          ),
        },
      });
    }

    const account = await SocialAccount.findOne({
      _id: accountId,
      deletedAt: null,
    }).lean();

    if (!account) {
      return res.status(404).json({
        success: false,
        message: "Social account not found",
      });
    }

    if (account.status !== "connected") {
      return res.status(409).json({
        success: false,
        message: notConnectedMessage,
      });
    }

    const currentlyActive = account.isActive !== false;

    if (currentlyActive === isActive) {
      return res.status(200).json({
        success: true,
        message: `Social account is already ${
          isActive ? "active" : "inactive"
        }`,
        data: { account: sanitizeAccount(account) },
      });
    }

    await SocialAccount.updateOne(
      { _id: account._id, deletedAt: null },
      { $set: { isActive } }
    );

    await writeAdminSocialLogs(req, {
      action: `admin.social_account.${isActive ? "activated" : "deactivated"}`,
      securityType: `admin.social_account.${
        isActive ? "activated" : "deactivated"
      }`,
      severity: "low",
      companyId: account.companyId,
      resourceId: String(account._id),
      metadata: {
        provider: account.platform,
        resource: account.accountName || account.username || "",
        status: account.status,
        reason: STATUS_CHANGE_REASON,
      },
    });

    return res.status(200).json({
      success: true,
      message: `Social account ${isActive ? "activated" : "deactivated"}`,
      data: {
        account: sanitizeAccount({ ...account, isActive }),
      },
    });
  } catch (error) {
    console.error("Admin social account status update failed:", error);

    return res.status(500).json({
      success: false,
      message: "Could not update social account status",
    });
  }
};

// DELETE /api/admin/social-accounts/:accountId
// OAuth records use the same soft-delete semantics as company deletion. Telegram
// connections are removed using the existing company-side deletion semantics.
const deleteSocialAccount = async (req, res) => {
  try {
    const { accountId } = req.params;

    if (!mongoose.isValidObjectId(accountId)) {
      return badRequest(res, "Invalid social account ID");
    }
    if (req.body?.confirm !== true) {
      return badRequest(res, "Explicit confirmation is required to delete a social account");
    }

    const oauthAccount = await SocialAccount.findOne({ _id: accountId, deletedAt: null });
    if (oauthAccount) {
      const deletedAt = new Date();
      const result = await SocialAccount.updateOne(
        { _id: oauthAccount._id, deletedAt: null },
        {
          $set: {
            deletedAt,
            deletedBy: req.user._id,
            status: "revoked",
            isActive: false,
            platformAccountId: `deleted-${oauthAccount._id}-${deletedAt.getTime()}`,
          },
          $unset: { accessToken: "", refreshToken: "" },
        }
      );
      if (result.matchedCount === 0) {
        return res.status(404).json({ success: false, message: "Social account not found" });
      }
      await writeAdminSocialLogs(req, {
        action: "admin.social_account.deleted",
        securityType: "admin.social_account.deleted",
        companyId: oauthAccount.companyId,
        resourceId: String(oauthAccount._id),
        metadata: { provider: oauthAccount.platform, resource: oauthAccount.accountName || oauthAccount.username || "", reason: "admin_delete" },
      });
      return res.status(200).json({ success: true, message: "Social account deleted successfully" });
    }

    const telegram = await TelegramConnection.findById(accountId);
    if (!telegram) {
      return res.status(404).json({ success: false, message: "Social account not found" });
    }
    await telegram.deleteOne();
    await writeAdminSocialLogs(req, {
      action: "admin.telegram_connection.deleted",
      securityType: "admin.telegram_connection.deleted",
      resourceType: "telegram_connection",
      companyId: telegram.companyId,
      resourceId: String(telegram._id),
      metadata: { provider: TELEGRAM_PLATFORM, resource: telegram.channelTitle || telegram.channelUsername || "", reason: "admin_delete" },
    });
    return res.status(200).json({ success: true, message: "Telegram connection deleted successfully" });
  } catch (error) {
    console.error("Admin social account delete failed:", error);
    return res.status(500).json({ success: false, message: "Could not delete social account" });
  }
};

module.exports = {
  listSocialAccounts,
  getCompanySocialAccounts,
  disconnectSocialAccount,
  updateSocialAccountStatus,
  deleteSocialAccount,
};
