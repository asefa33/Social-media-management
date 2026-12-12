const { PLATFORM_LABELS, getPostPlatforms } = require("./postManagement");

const PUBLISHED_TABS = [
  { key: "published", label: "Published" },
  { key: "failed", label: "Failed" },
  { key: "archived", label: "Archived" },
];

const EXTERNAL_ID_FIELDS = {
  facebook: "facebookPostId",
  instagram: "instagramMediaId",
  linkedin: "linkedinPostId",
  twitter: "twitterTweetId",
  youtube: "youtubeVideoId",
  tiktok: "tiktokVideoId",
  telegram: "telegramMessageId",
};

const buildPublishedQuery = ({
  tab = "published",
  q,
  platform,
  from,
  to,
  sort,
  page,
  limit,
}) => {
  const query = {
    page: page || 1,
    limit: limit || 20,
    sort: sort === "oldest" ? "oldest" : "newest",
  };

  if (tab === "failed") {
    query.status = "publish_failed";
    query.dateField = "createdAt";
    query.sortBy = "createdAt";
  } else {
    query.status = "published";
    query.dateField = "publishedAt";
    query.sortBy = "publishedAt";
  }

  if (tab === "archived") query.archived = "only";

  if (q) query.q = q;
  if (platform) query.platform = platform;
  if (from) query.from = from;
  if (to) query.to = to;

  return query;
};

const isTelegramPublished = (post) =>
  getPostPlatforms(post).includes("telegram");

const hasTelegramMessageReference = (post) => {
  const messageId = Number(post?.telegramMessageId);

  return Boolean(
    post &&
      post.telegramChatId &&
      Number.isSafeInteger(messageId) &&
      messageId > 0
  );
};

const buildTelegramPostUrl = (post, connection) => {
  if (!post || post.telegramMessageDeletedAt) return null;
  if (!hasTelegramMessageReference(post)) return null;
  if (!connection || connection.connected !== true) return null;

  const username = String(connection.channelUsername || "")
    .trim()
    .replace(/^@/, "");

  if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) return null;

  // Only link when the stored channel matches, otherwise the URL could point
  // at a different channel than the one the post was published to.
  if (
    connection.channelId &&
    post.telegramChatId &&
    String(connection.channelId) !== String(post.telegramChatId)
  ) {
    return null;
  }

  return `https://t.me/${username}/${Number(post.telegramMessageId)}`;
};

const getPublishedActions = (post, can, connection) => {
  const check = typeof can === "function" ? can : () => false;
  const status = post?.status;
  const archived = Boolean(post?.archivedAt);
  const telegramPublished = isTelegramPublished(post);

  return {
    view: Boolean(post),
    copy: Boolean(post?.content),
    openTelegram: Boolean(buildTelegramPostUrl(post, connection)),
    archive: Boolean(
      status === "published" && !archived && check("posts.edit")
    ),
    restore: Boolean(
      status === "published" && archived && check("posts.edit")
    ),
    deleteFromApp: Boolean(status === "published" && check("posts.delete")),
    deleteFromTelegram: Boolean(
      status === "published" &&
        telegramPublished &&
        hasTelegramMessageReference(post) &&
        !post.telegramMessageDeletedAt &&
        check("posts.delete")
    ),
    telegramPublished,
  };
};

const getExternalPostIds = (post) => {
  if (!post) return [];

  return getPostPlatforms(post)
    .map((platform) => {
      const field = EXTERNAL_ID_FIELDS[platform];
      const value = field ? post[field] : null;

      if (value === undefined || value === null || value === "") return null;

      return {
        platform,
        label: PLATFORM_LABELS[platform] || platform,
        id: String(value),
      };
    })
    .filter(Boolean);
};

const getPublishedStatsView = (stats) => {
  const published = stats?.published || {};
  const byPlatform = published.byPlatform || {};

  return {
    total: Number(published.total) || 0,
    today: Number(published.today) || 0,
    thisMonth: Number(published.thisMonth) || 0,
    failed: Number(published.failed) || 0,
    archived: Number(stats?.archived) || 0,
    platforms: Object.entries(byPlatform)
      .filter(([, count]) => Number(count) > 0)
      .map(([platform, count]) => ({
        platform,
        label: PLATFORM_LABELS[platform] || platform,
        count: Number(count) || 0,
      }))
      .sort((a, b) => b.count - a.count),
  };
};

module.exports = {
  PUBLISHED_TABS,
  buildPublishedQuery,
  buildTelegramPostUrl,
  hasTelegramMessageReference,
  isTelegramPublished,
  getPublishedActions,
  getExternalPostIds,
  getPublishedStatsView,
};
