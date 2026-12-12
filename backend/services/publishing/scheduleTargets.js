const mongoose = require("mongoose");
const TelegramConnection = require("../../models/TelegramConnection");
const SocialAccount = require("../../models/SocialAccount");
const {
  normalizePlatform,
  isSupportedPlatform,
  getPlatformLabel,
} = require("./publisherRegistry");

const fail = (status, message) => ({ ok: false, status, message });

// Validates that the requested platform/account is connected for the company.
// Scheduling must never point at a disconnected, deleted, or unsupported target.
const validateScheduleTarget = async ({ companyId, platform, accountId }) => {
  const normalizedPlatform = normalizePlatform(platform);
  const label = getPlatformLabel(normalizedPlatform);

  if (!isSupportedPlatform(normalizedPlatform)) {
    return fail(400, "Scheduling is not supported for the selected platform");
  }

  if (normalizedPlatform === "telegram") {
    const connection = await TelegramConnection.findOne({
      companyId,
      status: "connected",
      channelId: { $nin: ["", null] },
    })
      .select("channelId channelTitle channelUsername")
      .lean();

    if (!connection) {
      return fail(409, "Connect a Telegram channel before scheduling");
    }

    return {
      ok: true,
      platform: "telegram",
      accountId: null,
      accountName:
        connection.channelTitle ||
        (connection.channelUsername
          ? `@${connection.channelUsername}`
          : connection.channelId),
    };
  }

  let account = null;

  if (accountId !== undefined && accountId !== null && String(accountId).trim() !== "") {
    if (!mongoose.isValidObjectId(accountId)) {
      return fail(400, "Selected social account is invalid");
    }

    account = await SocialAccount.findOne({
      _id: accountId,
      companyId,
      platform: normalizedPlatform,
      deletedAt: null,
    }).lean();

    if (!account) {
      return fail(404, "Selected social account was not found");
    }
  } else {
    account = await SocialAccount.findOne({
      companyId,
      platform: normalizedPlatform,
      deletedAt: null,
      status: "connected",
      isActive: true,
    })
      .sort({ connectedAt: -1 })
      .lean();
  }

  if (!account) {
    return fail(409, `Connect a ${label} account before scheduling`);
  }

  if (account.status !== "connected" || account.isActive === false) {
    return fail(
      409,
      `${label} account is disconnected. Reconnect it before scheduling`
    );
  }

  if (
    account.tokenExpiresAt &&
    new Date(account.tokenExpiresAt).getTime() <= Date.now()
  ) {
    return fail(
      409,
      `${label} access token has expired. Reconnect the account before scheduling`
    );
  }

  return {
    ok: true,
    platform: normalizedPlatform,
    accountId: account._id,
    accountName: account.accountName || account.username || label,
  };
};

module.exports = {
  validateScheduleTarget,
};
