const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  PUBLISHED_TABS,
  buildPublishedQuery,
  buildTelegramPostUrl,
  hasTelegramMessageReference,
  getPublishedActions,
  getExternalPostIds,
  getPublishedStatsView,
} = require("../lib/publishedPosts");

const allowAll = () => true;
const denyAll = () => false;

const connection = {
  connected: true,
  channelId: "-1001234567890",
  channelUsername: "asefa_media",
};

const telegramPost = (overrides = {}) => ({
  id: "post-1",
  status: "published",
  platforms: ["telegram"],
  content: "Hello world",
  telegramChatId: "-1001234567890",
  telegramMessageId: 42,
  ...overrides,
});

test("published tabs cover published, failed, and archived", () => {
  assert.deepEqual(
    PUBLISHED_TABS.map((tab) => tab.key),
    ["published", "failed", "archived"]
  );
});

test("query builder targets the right status and date field per tab", () => {
  const published = buildPublishedQuery({ tab: "published" });
  assert.equal(published.status, "published");
  assert.equal(published.dateField, "publishedAt");
  assert.equal(published.sortBy, "publishedAt");
  assert.equal(published.page, 1);
  assert.equal(published.limit, 20);
  assert.equal(published.archived, undefined);

  const failed = buildPublishedQuery({ tab: "failed" });
  assert.equal(failed.status, "publish_failed");
  assert.equal(failed.dateField, "createdAt");
  assert.equal(failed.sortBy, "createdAt");

  const archived = buildPublishedQuery({ tab: "archived" });
  assert.equal(archived.status, "published");
  assert.equal(archived.archived, "only");
});

test("query builder forwards search, platform, dates, and paging", () => {
  const query = buildPublishedQuery({
    tab: "published",
    q: "launch",
    platform: "telegram",
    from: "2026-01-01",
    to: "2026-01-31",
    sort: "oldest",
    page: 3,
    limit: 10,
  });

  assert.equal(query.q, "launch");
  assert.equal(query.platform, "telegram");
  assert.equal(query.from, "2026-01-01");
  assert.equal(query.to, "2026-01-31");
  assert.equal(query.sort, "oldest");
  assert.equal(query.page, 3);
  assert.equal(query.limit, 10);
});

test("Telegram URL is built only from stored message data and a connected matching channel", () => {
  assert.equal(
    buildTelegramPostUrl(telegramPost(), connection),
    "https://t.me/asefa_media/42"
  );

  assert.equal(
    buildTelegramPostUrl(telegramPost(), { ...connection, channelId: "-100999" }),
    null
  );
  assert.equal(
    buildTelegramPostUrl(telegramPost(), { ...connection, connected: false }),
    null
  );
  assert.equal(
    buildTelegramPostUrl(telegramPost(), { ...connection, channelUsername: "" }),
    null
  );
  assert.equal(
    buildTelegramPostUrl(telegramPost(), {
      ...connection,
      channelUsername: "not a username",
    }),
    null
  );
  assert.equal(
    buildTelegramPostUrl(telegramPost({ telegramMessageId: null }), connection),
    null
  );
  assert.equal(
    buildTelegramPostUrl(telegramPost({ telegramMessageId: 0 }), connection),
    null
  );
  assert.equal(
    buildTelegramPostUrl(
      telegramPost({ telegramMessageDeletedAt: new Date().toISOString() }),
      connection
    ),
    null
  );
  assert.equal(buildTelegramPostUrl(telegramPost(), null), null);
});

test("Telegram message references require a positive safe integer id", () => {
  assert.equal(hasTelegramMessageReference(telegramPost()), true);
  assert.equal(
    hasTelegramMessageReference(telegramPost({ telegramMessageId: "42" })),
    true
  );
  assert.equal(
    hasTelegramMessageReference(telegramPost({ telegramMessageId: "abc" })),
    false
  );
  assert.equal(
    hasTelegramMessageReference(telegramPost({ telegramMessageId: -1 })),
    false
  );
  assert.equal(
    hasTelegramMessageReference(telegramPost({ telegramChatId: "" })),
    false
  );
});

test("action visibility respects status, permissions, and Telegram references", () => {
  const active = getPublishedActions(
    telegramPost(),
    allowAll,
    connection
  );
  assert.equal(active.view, true);
  assert.equal(active.copy, true);
  assert.equal(active.openTelegram, true);
  assert.equal(active.archive, true);
  assert.equal(active.restore, false);
  assert.equal(active.deleteFromApp, true);
  assert.equal(active.deleteFromTelegram, true);

  const withoutPermissions = getPublishedActions(
    telegramPost(),
    denyAll,
    connection
  );
  assert.equal(withoutPermissions.archive, false);
  assert.equal(withoutPermissions.deleteFromApp, false);
  assert.equal(withoutPermissions.deleteFromTelegram, false);

  const archived = getPublishedActions(
    telegramPost({ archivedAt: new Date().toISOString() }),
    allowAll,
    connection
  );
  assert.equal(archived.archive, false);
  assert.equal(archived.restore, true);
  assert.equal(archived.deleteFromApp, true);

  const failed = getPublishedActions(
    telegramPost({ status: "publish_failed" }),
    allowAll,
    connection
  );
  assert.equal(failed.archive, false);
  assert.equal(failed.restore, false);
  assert.equal(failed.deleteFromApp, false);
  assert.equal(failed.deleteFromTelegram, false);

  const removed = getPublishedActions(
    telegramPost({ telegramMessageDeletedAt: new Date().toISOString() }),
    allowAll,
    connection
  );
  assert.equal(removed.openTelegram, false);
  assert.equal(removed.deleteFromTelegram, false);
});

test("external post ids map per platform and skip empty values", () => {
  const ids = getExternalPostIds({
    platforms: ["telegram", "facebook", "instagram"],
    telegramMessageId: 42,
    facebookPostId: "fb_123",
    instagramMediaId: "",
  });

  assert.deepEqual(ids, [
    { platform: "telegram", label: "Telegram", id: "42" },
    { platform: "facebook", label: "Facebook", id: "fb_123" },
  ]);
});

test("stats view normalizes backend counters and platform totals", () => {
  const view = getPublishedStatsView({
    archived: 4,
    published: {
      total: 10,
      today: 2,
      thisMonth: 6,
      failed: 1,
      byPlatform: { telegram: 7, facebook: 3, linkedin: 0 },
    },
  });

  assert.equal(view.total, 10);
  assert.equal(view.today, 2);
  assert.equal(view.thisMonth, 6);
  assert.equal(view.failed, 1);
  assert.equal(view.archived, 4);
  assert.deepEqual(view.platforms, [
    { platform: "telegram", label: "Telegram", count: 7 },
    { platform: "facebook", label: "Facebook", count: 3 },
  ]);

  const empty = getPublishedStatsView(null);
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.platforms, []);
});

test("published posts page uses backend filters, permissions, and no browser alerts", () => {
  const pagePath = path.join(__dirname, "..", "app", "published-posts", "page.js");
  const source = fs.readFileSync(pagePath, "utf8");

  assert.match(source, /buildPublishedQuery/);
  assert.match(source, /getPostStats/);
  assert.match(source, /getCompany\(companyId\)/);
  assert.match(source, /membership\?\.permissions/);
  assert.match(source, /getTelegramStatus/);
  assert.match(source, /archivePost/);
  assert.match(source, /restorePost/);
  assert.match(source, /deletePostFromTelegram/);
  assert.match(source, /navigator\.clipboard\.writeText/);
  assert.match(source, /Delete from Telegram/);
  assert.match(source, /Open in Telegram/);
  assert.match(source, /Copy/);
  assert.doesNotMatch(source, /window\.alert/);
  assert.doesNotMatch(source, /window\.confirm/);
  assert.doesNotMatch(source, /TELEGRAM_BOT_TOKEN/);
  assert.doesNotMatch(source, /https:\/\/t\.me\//);
});
