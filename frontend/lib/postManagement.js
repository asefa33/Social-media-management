const POST_STATUSES = [
  "draft",
  "pending_approval",
  "approved",
  "rejected",
  "scheduled",
  "publishing",
  "published",
  "publish_failed",
];

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "pending_approval", label: "Pending Approval" },
  { key: "scheduled", label: "Scheduled" },
  { key: "published", label: "Published" },
  { key: "publish_failed", label: "Failed" },
  { key: "rejected", label: "Rejected" },
  { key: "cancelled", label: "Cancelled" },
];

const PLATFORM_LABELS = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  tiktok: "TikTok",
  twitter: "X (Twitter)",
  telegram: "Telegram",
};

const PLATFORM_OPTIONS = [
  { value: "", label: "All platforms" },
  ...Object.entries(PLATFORM_LABELS).map(([value, label]) => ({ value, label })),
];

const formatStatus = (status) =>
  status
    ? String(status)
        .split("_")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
    : "Unknown";

const formatDateTime = (value) => {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getTabCount = (tabKey, stats) => {
  if (!stats) return 0;

  if (tabKey === "all") return stats.total || 0;
  if (tabKey === "cancelled") {
    return (stats.scheduling && stats.scheduling.cancelled) || 0;
  }

  return (stats.byStatus && stats.byStatus[tabKey]) || 0;
};

const getPostActions = (post, can) => {
  const status = post?.status;
  const check = typeof can === "function" ? can : () => false;
  const editable = status === "draft" || status === "rejected";

  return {
    view: Boolean(post),
    edit: Boolean(editable && check("posts.edit")),
    delete: Boolean(editable && check("posts.delete")),
    submit: Boolean(editable && check("posts.submit")),
    approve: Boolean(status === "pending_approval" && check("posts.approve")),
    reject: Boolean(status === "pending_approval" && check("posts.reject")),
    schedule: Boolean(status === "approved" && check("posts.schedule")),
    reschedule: Boolean(status === "scheduled" && check("posts.schedule")),
    cancelSchedule: Boolean(status === "scheduled" && check("posts.schedule")),
    publish: Boolean(status === "approved" && check("posts.publish")),
    retry: Boolean(status === "publish_failed" && check("posts.publish")),
  };
};

const getPostPlatforms = (post) => {
  if (!post) return [];

  const list = Array.isArray(post.platforms) ? post.platforms : [];
  const single = post.platform ? [post.platform] : [];

  return [...new Set([...list, ...single].filter(Boolean))];
};

const isTelegramPost = (post) => getPostPlatforms(post).includes("telegram");

const getPostTargetPlatform = (post) => {
  if (!post) return "telegram";
  if (post.schedulePlatform) return post.schedulePlatform;

  return getPostPlatforms(post)[0] || "telegram";
};

const buildPostQuery = ({ tab, q, platform, from, to, sort, page, limit }) => {
  const query = {
    page: page || 1,
    limit: limit || 20,
    sort: sort === "oldest" ? "oldest" : "newest",
  };

  if (tab && tab !== "all") query.status = tab;
  if (q) query.q = q;
  if (platform) query.platform = platform;
  if (from) query.from = from;
  if (to) query.to = to;

  return query;
};

const summarizeAccounts = (accounts, telegramStatus) => {
  const map = {};

  (Array.isArray(accounts) ? accounts : []).forEach((account) => {
    if (!account || account.status !== "connected" || !account.platform) return;
    if (map[account.platform]) return;

    map[account.platform] = {
      platform: account.platform,
      label: PLATFORM_LABELS[account.platform] || account.platform,
      accountName:
        account.accountName || account.username || "Connected account",
      connected: true,
    };
  });

  const connection = telegramStatus?.connection;

  if (connection?.connected) {
    map.telegram = {
      platform: "telegram",
      label: "Telegram",
      accountName:
        connection.channelTitle ||
        (connection.channelUsername
          ? `@${connection.channelUsername}`
          : "Connected channel"),
      connected: true,
    };
  }

  return map;
};

const getAccountSummary = (accountMap, platform) =>
  (accountMap && accountMap[platform]) || {
    platform,
    label: PLATFORM_LABELS[platform] || platform || "Unknown",
    accountName: "Not connected",
    connected: false,
  };

const toCount = (value) => {
  const count = Number(value);

  return Number.isFinite(count) && count > 0 ? count : 0;
};

const mapDashboardStats = (stats, telegramConnected = false) => {
  const byStatus = (stats && stats.byStatus) || {};

  return {
    socialAccounts: telegramConnected ? 1 : 0,
    publishedPosts: toCount(stats?.published?.total),
    scheduledPosts: toCount(byStatus.scheduled),
    pendingApprovals: toCount(byStatus.pending_approval),
    totalPosts: toCount(stats?.total),
    draftPosts: toCount(byStatus.draft),
  };
};

const getPreview = (post, maxLength = 160) => {
  const text = String(post?.content || "")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= maxLength) return text;

  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
};

module.exports = {
  POST_STATUSES,
  STATUS_TABS,
  PLATFORM_LABELS,
  PLATFORM_OPTIONS,
  formatStatus,
  formatDateTime,
  getTabCount,
  getPostActions,
  getPostPlatforms,
  getPostTargetPlatform,
  isTelegramPost,
  buildPostQuery,
  summarizeAccounts,
  getAccountSummary,
  mapDashboardStats,
  getPreview,
};
