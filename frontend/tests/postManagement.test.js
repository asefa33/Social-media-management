const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  STATUS_TABS,
  PLATFORM_OPTIONS,
  formatStatus,
  formatDateTime,
  getTabCount,
  getPostActions,
  getPostPlatforms,
  isTelegramPost,
  buildPostQuery,
  summarizeAccounts,
  getAccountSummary,
  mapDashboardStats,
  getPreview,
} = require("../lib/postManagement");

const allowAll = () => true;
const denyAll = () => false;

test("status tabs include every requested workflow stage", () => {
  const keys = STATUS_TABS.map((tab) => tab.key);

  for (const key of [
    "all",
    "draft",
    "pending_approval",
    "scheduled",
    "published",
    "publish_failed",
  ]) {
    assert.ok(keys.includes(key), `missing tab ${key}`);
  }
});

test("platform options cover all seven publishing platforms", () => {
  const values = PLATFORM_OPTIONS.map((option) => option.value).filter(Boolean);

  assert.deepEqual(values.sort(), [
    "facebook",
    "instagram",
    "linkedin",
    "telegram",
    "tiktok",
    "twitter",
    "youtube",
  ]);
});

test("tab counts use real stats and default to zero", () => {
  const stats = {
    total: 9,
    byStatus: { draft: 3, published: 4, pending_approval: 2 },
  };

  assert.equal(getTabCount("all", stats), 9);
  assert.equal(getTabCount("draft", stats), 3);
  assert.equal(getTabCount("published", stats), 4);
  assert.equal(getTabCount("scheduled", stats), 0);
  assert.equal(getTabCount("all", null), 0);
});

test("draft and rejected posts expose edit, delete and submit actions", () => {
  for (const status of ["draft", "rejected"]) {
    const actions = getPostActions({ status }, allowAll);

    assert.equal(actions.view, true);
    assert.equal(actions.edit, true);
    assert.equal(actions.delete, true);
    assert.equal(actions.submit, true);
    assert.equal(actions.approve, false);
    assert.equal(actions.publish, false);
  }
});

test("approval actions are limited to pending posts", () => {
  const pending = getPostActions({ status: "pending_approval" }, allowAll);
  assert.equal(pending.approve, true);
  assert.equal(pending.reject, true);
  assert.equal(pending.edit, false);

  const draft = getPostActions({ status: "draft" }, allowAll);
  assert.equal(draft.approve, false);
  assert.equal(draft.reject, false);
});

test("approved posts expose schedule and publish, failed posts expose retry", () => {
  const approved = getPostActions({ status: "approved" }, allowAll);
  assert.equal(approved.schedule, true);
  assert.equal(approved.publish, true);

  const failed = getPostActions({ status: "publish_failed" }, allowAll);
  assert.equal(failed.retry, true);
  assert.equal(failed.publish, false);

  const published = getPostActions({ status: "published" }, allowAll);
  assert.equal(published.edit, false);
  assert.equal(published.delete, false);
  assert.equal(published.retry, false);
});

test("actions require the matching company permission", () => {
  const noPermissions = getPostActions({ status: "draft" }, denyAll);
  assert.equal(noPermissions.edit, false);
  assert.equal(noPermissions.delete, false);
  assert.equal(noPermissions.submit, false);
  assert.equal(noPermissions.view, true);

  const draftOnly = (permission) => permission === "posts.edit";
  const actions = getPostActions({ status: "draft" }, draftOnly);
  assert.equal(actions.edit, true);
  assert.equal(actions.delete, false);
  assert.equal(actions.submit, false);
});

test("buildPostQuery maps filters and omits empty values", () => {
  assert.deepEqual(
    buildPostQuery({
      tab: "draft",
      q: "launch",
      platform: "telegram",
      from: "2026-01-01",
      to: "2026-01-31",
      sort: "oldest",
      page: 2,
      limit: 20,
    }),
    {
      page: 2,
      limit: 20,
      sort: "oldest",
      status: "draft",
      q: "launch",
      platform: "telegram",
      from: "2026-01-01",
      to: "2026-01-31",
    }
  );

  assert.deepEqual(buildPostQuery({ tab: "all", page: 1 }), {
    page: 1,
    limit: 20,
    sort: "newest",
  });

  assert.equal(buildPostQuery({ sort: "bogus" }).sort, "newest");
});

test("platform helpers normalize platforms and detect Telegram", () => {
  const post = { platform: "telegram", platforms: ["telegram", "facebook"] };

  assert.deepEqual(getPostPlatforms(post), ["telegram", "facebook"]);
  assert.equal(isTelegramPost(post), true);
  assert.equal(isTelegramPost({ platform: "linkedin" }), false);
  assert.deepEqual(getPostPlatforms(null), []);
});

test("account summaries only include connected accounts and Telegram channel", () => {
  const map = summarizeAccounts(
    [
      { platform: "facebook", accountName: "Page", status: "connected" },
      { platform: "linkedin", accountName: "Old", status: "disconnected" },
    ],
    {
      connection: {
        connected: true,
        channelTitle: "Asefa Media",
        channelUsername: "asefa_media",
      },
    }
  );

  assert.equal(map.facebook.accountName, "Page");
  assert.equal(map.linkedin, undefined);
  assert.equal(map.telegram.accountName, "Asefa Media");

  const fallback = getAccountSummary(map, "youtube");
  assert.equal(fallback.connected, false);
  assert.equal(fallback.accountName, "Not connected");

  const noAccounts = getAccountSummary(null, "telegram");
  assert.equal(noAccounts.accountName, "Not connected");
});

test("formatting helpers handle values and invalid input", () => {
  assert.equal(formatStatus("pending_approval"), "Pending Approval");
  assert.equal(formatStatus(""), "Unknown");
  assert.equal(formatDateTime(null), null);
  assert.equal(formatDateTime("not-a-date"), null);
  assert.ok(formatDateTime("2026-01-01T10:00:00.000Z"));
});

test("preview collapses whitespace and truncates long content", () => {
  assert.equal(getPreview({ content: "  hello   world  " }), "hello world");
  assert.equal(getPreview(null), "");

  const long = getPreview({ content: "x".repeat(500) }, 50);
  assert.equal(long.length, 50);
  assert.ok(long.endsWith("…"));
});

test("Posts page is wired to the real company APIs and permissions", () => {
  const page = fs.readFileSync(
    path.join(__dirname, "..", "app", "company", "posts", "page.js"),
    "utf8"
  );

  for (const required of [
    "getPosts",
    "getPostStats",
    "submitPost",
    "approvePost",
    "rejectPost",
    "schedulePost",
    "publishPost",
    "retryPostPublish",
    "deletePost",
    "updatePost",
    "getPostActions",
    '/ai-generator',
  ]) {
    assert.ok(page.includes(required), `page missing ${required}`);
  }

  const helper = fs.readFileSync(
    path.join(__dirname, "..", "lib", "postManagement.js"),
    "utf8"
  );

  assert.ok(helper.includes('"posts.approve"'));
  assert.ok(helper.includes('"posts.publish"'));
  assert.ok(page.includes("buildPostQuery"), "page must use tested query builder");
  assert.ok(
    !page.includes("accessToken") && !page.includes("refreshToken"),
    "page must not reference credentials"
  );
});

test("sidebar exposes the Posts route behind posts.view", () => {
  const shell = fs.readFileSync(
    path.join(__dirname, "..", "components", "company", "CompanyShell.jsx"),
    "utf8"
  );

  const postsItem = shell.match(
    /href:\s*"\/company\/posts"[\s\S]{0,120}permission:\s*"posts\.view"/
  );

  assert.ok(postsItem, "Posts nav item must require posts.view");
});

test("company API layer supports stats, rejection reasons and retry", () => {
  const api = fs.readFileSync(
    path.join(__dirname, "..", "lib", "company.js"),
    "utf8"
  );

  assert.ok(api.includes("getPostStats"));
  assert.ok(api.includes('"/stats"'));
  assert.ok(api.includes("rejectPost = (companyId, postId, payload = {})"));
  assert.ok(api.includes("retryPostPublish"));
  assert.ok(api.includes("/publish/${postId}/retry"));
});

test("dashboard stats map published total without fabrication", () => {
  const mapped = mapDashboardStats({
    total: 4,
    byStatus: {
      draft: 1,
      pending_approval: 1,
      scheduled: 1,
      published: 1,
      publish_failed: 0,
    },
    published: { total: 1 },
  });

  assert.equal(mapped.publishedPosts, 1);
  assert.equal(mapped.totalPosts, 4);
  assert.equal(mapped.draftPosts, 1);
  assert.equal(mapped.pendingApprovals, 1);
  assert.equal(mapped.scheduledPosts, 1);
});

test("dashboard stats ignore draft, pending and failed posts for published", () => {
  const mapped = mapDashboardStats({
    total: 3,
    byStatus: { draft: 1, pending_approval: 1, publish_failed: 1 },
    published: { total: 0 },
  });

  assert.equal(mapped.publishedPosts, 0);
});

test("dashboard stats count a multi-platform published post once", () => {
  const mapped = mapDashboardStats({
    total: 1,
    byStatus: { published: 1 },
    published: {
      total: 1,
      byPlatform: { telegram: 1, facebook: 1 },
    },
  });

  assert.equal(mapped.publishedPosts, 1);
});

test("dashboard stats default to zero when stats are unavailable", () => {
  assert.deepEqual(mapDashboardStats(null), {
    socialAccounts: 0,
    publishedPosts: 0,
    scheduledPosts: 0,
    pendingApprovals: 0,
    totalPosts: 0,
    draftPosts: 0,
  });
});

test("main dashboard loads company-scoped stats instead of admin analytics", () => {
  const page = fs.readFileSync(
    path.join(__dirname, "..", "app", "page.js"),
    "utf8"
  );

  assert.ok(page.includes("getPostStats(activeCompanyId)"));
  assert.ok(page.includes("mapDashboardStats"));
  assert.ok(!page.includes("/admin/analytics"));
});
