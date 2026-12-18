const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fetchSocialManagementAccounts } = require("../lib/socialManagementAccounts.mjs");

const response = (ok, body) => ({
  ok,
  json: async () => body,
});

test("loads connected OAuth accounts and Telegram connection without changing statuses", async () => {
  const account = { _id: "account-1", platform: "facebook", status: "connected", isActive: true };
  const telegramConnection = { status: "connected", channelTitle: "News" };
  const result = await fetchSocialManagementAccounts({
    apiUrl: "https://api.example.test/api",
    companyId: "company-1",
    token: "token",
    fetchImpl: async (url) =>
      url.includes("social-accounts?")
        ? response(true, { success: true, accounts: [account] })
        : response(true, { success: true, data: { connection: telegramConnection } }),
  });

  assert.deepEqual(result, {
    accounts: [account],
    telegramConnection,
  });
});

test("treats empty account and Telegram responses as a successful empty state", async () => {
  const result = await fetchSocialManagementAccounts({
    apiUrl: "https://api.example.test/api",
    companyId: "company-1",
    token: "token",
    fetchImpl: async (url) =>
      url.includes("social-accounts?")
        ? response(true, { success: true, accounts: [] })
        : response(true, { success: true, data: { connection: null } }),
  });

  assert.deepEqual(result, { accounts: [], telegramConnection: null });
});

test("surfaces API errors so the page can end loading and offer retry", async () => {
  await assert.rejects(
    fetchSocialManagementAccounts({
      apiUrl: "https://api.example.test/api",
      companyId: "company-1",
      token: "token",
      fetchImpl: async (url) =>
        url.includes("social-accounts?")
          ? response(false, { success: false, message: "Company not found" })
          : response(true, { success: true, data: { connection: null } }),
    }),
    /Company not found/
  );
});

test("social management clears loading after a request and offers recovery for missing workspaces", () => {
  const pageSource = fs.readFileSync(
    path.join(__dirname, "../app/social-management/page.js"),
    "utf8"
  );

  assert.match(pageSource, /finally\s*\{\s*if \(attempt === loadAttemptRef\.current\) setLoading\(false\)/);
  assert.match(pageSource, /if \(!activeCompanyId\)[\s\S]*?setLoading\(false\)/);
  assert.match(pageSource, /onClick=\{handleRetryLoading\}/);
});
