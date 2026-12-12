"use strict";

const React = require("react");

// Central action-visibility rules for the social accounts page. Delete is tied
// only to the disconnect permission and to the record existing, so a stored
// account can always be removed even when it is disconnected, inactive,
// expired, revoked, or in an error state. Disconnect stays limited to records
// that are still connected.

const PLATFORM_LABELS = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  tiktok: "TikTok",
  twitter: "X (Twitter)",
  telegram: "Telegram",
};

const REFRESH_SUPPORTED = new Set(["linkedin", "youtube", "tiktok", "twitter"]);

const getSocialAccountActionVisibility = ({
  account,
  canManage = false,
  canConnect = false,
  canDisconnect = false,
  needsAttention = false,
  refreshSupported,
} = {}) => {
  const hasRecord = Boolean(account && account._id);
  const isConnected = account?.status === "connected";
  const canRefresh =
    refreshSupported === undefined
      ? REFRESH_SUPPORTED.has(account?.platform)
      : Boolean(refreshSupported);

  return {
    hasRecord,
    showManage: Boolean(canManage && hasRecord),
    showRefresh: Boolean(canManage && hasRecord && isConnected && canRefresh),
    showReconnect: Boolean(
      canConnect && hasRecord && (!isConnected || needsAttention)
    ),
    showToggleActive: Boolean(canManage && hasRecord && isConnected),
    showDisconnect: Boolean(
      canDisconnect && hasRecord && account.status !== "disconnected"
    ),
    showDelete: Boolean(canDisconnect && hasRecord),
  };
};

const DisconnectAccountButton = ({ onClick, className }) =>
  React.createElement(
    "button",
    { type: "button", onClick, className },
    "Disconnect"
  );

const DeleteAccountButton = ({ onClick, className, icon = null }) =>
  React.createElement(
    "button",
    { type: "button", onClick, className },
    icon,
    "Delete"
  );

module.exports = {
  PLATFORM_LABELS,
  REFRESH_SUPPORTED,
  getSocialAccountActionVisibility,
  DisconnectAccountButton,
  DeleteAccountButton,
};
