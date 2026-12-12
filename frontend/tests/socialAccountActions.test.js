"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const {
  PLATFORM_LABELS,
  getSocialAccountActionVisibility,
  DisconnectAccountButton,
  DeleteAccountButton,
} = require("../lib/socialAccountActions");

const OAUTH_PLATFORMS = [
  "facebook",
  "instagram",
  "linkedin",
  "youtube",
  "tiktok",
  "twitter",
];
const ALL_PLATFORMS = [...OAUTH_PLATFORMS, "telegram"];
const ALL_STATUSES = [
  "connected",
  "disconnected",
  "inactive",
  "expired",
  "revoked",
  "error",
];

const makeAccount = (platform, state) => ({
  _id: `account-${platform}-${state}`,
  platform,
  status: state === "inactive" ? "connected" : state,
  isActive: state !== "inactive",
});

// Mirrors the page's action row: the disconnect button is rendered only when
// its visibility flag is set, while the delete button follows its own flag.
const renderActionRow = (visibility) =>
  renderToStaticMarkup(
    React.createElement(
      React.Fragment,
      null,
      visibility.showDisconnect
        ? React.createElement(DisconnectAccountButton, {
            onClick: () => {},
            className: "danger",
          })
        : null,
      visibility.showDelete
        ? React.createElement(DeleteAccountButton, {
            onClick: () => {},
            className: "danger-solid",
            icon: React.createElement("svg", { "data-icon": "trash" }),
          })
        : null
    )
  );

const visibilityFor = (account, overrides = {}) =>
  getSocialAccountActionVisibility({
    account,
    canManage: true,
    canConnect: true,
    canDisconnect: true,
    ...overrides,
  });

test("all seven platforms are labelled and deletable in any state", () => {
  assert.deepEqual(
    Object.keys(PLATFORM_LABELS).sort(),
    [...ALL_PLATFORMS].sort()
  );

  for (const platform of ALL_PLATFORMS) {
    for (const state of ALL_STATUSES) {
      const account = makeAccount(platform, state);
      const visibility = visibilityFor(account);

      assert.equal(
        visibility.showDelete,
        true,
        `${platform}/${state} must expose Delete`
      );

      const markup = renderActionRow(visibility);
      assert.match(
        markup,
        />Delete</,
        `${platform}/${state} must render a Delete button`
      );
    }
  }
});

test("Delete is rendered for disconnected records while Disconnect is hidden", () => {
  for (const platform of OAUTH_PLATFORMS) {
    const visibility = visibilityFor(makeAccount(platform, "disconnected"));

    assert.equal(visibility.showDisconnect, false);
    assert.equal(visibility.showDelete, true);

    const markup = renderActionRow(visibility);
    assert.match(markup, />Delete</);
    assert.doesNotMatch(markup, />Disconnect</);
  }
});

test("Disconnect is hidden only once the record is disconnected", () => {
  for (const platform of OAUTH_PLATFORMS) {
    const connected = visibilityFor(makeAccount(platform, "connected"));
    assert.equal(connected.showDisconnect, true);
    assert.equal(connected.showDelete, true);

    const connectedMarkup = renderActionRow(connected);
    assert.match(connectedMarkup, />Disconnect</);
    assert.match(connectedMarkup, />Delete</);

    for (const state of ["revoked", "error", "expired"]) {
      const visibility = visibilityFor(makeAccount(platform, state));
      assert.equal(visibility.showDisconnect, true);
      assert.equal(visibility.showDelete, true);
    }

    const disconnected = visibilityFor(makeAccount(platform, "disconnected"));
    assert.equal(disconnected.showDisconnect, false);
    assert.equal(disconnected.showDelete, true);
  }
});

test("Delete requires the disconnect permission", () => {
  const account = makeAccount("facebook", "disconnected");

  const allowed = visibilityFor(account);
  assert.equal(allowed.showDelete, true);
  assert.match(renderActionRow(allowed), />Delete</);

  const denied = visibilityFor(account, { canDisconnect: false });
  assert.equal(denied.showDelete, false);
  assert.doesNotMatch(renderActionRow(denied), />Delete</);

  // Manage/connect permissions alone never grant deletion.
  const manageOnly = visibilityFor(account, {
    canDisconnect: false,
    canManage: true,
    canConnect: true,
  });
  assert.equal(manageOnly.showDelete, false);
});

test("a record without an id cannot expose Delete", () => {
  const visibility = visibilityFor({ platform: "facebook", status: "connected" });
  assert.equal(visibility.showDelete, false);
  assert.doesNotMatch(renderActionRow(visibility), />Delete</);
});

test("Disconnect and Delete are wired to different endpoints and calls", () => {
  const libSource = fs.readFileSync(
    path.join(__dirname, "..", "lib", "company.js"),
    "utf8"
  );

  const disconnectStart = libSource.indexOf(
    "export const disconnectSocialAccount"
  );
  const deleteStart = libSource.indexOf("export const deleteSocialAccount");
  assert.ok(disconnectStart >= 0, "disconnectSocialAccount must exist");
  assert.ok(deleteStart >= 0, "deleteSocialAccount must exist");

  const disconnectFn = libSource.slice(
    disconnectStart,
    libSource.indexOf("};", disconnectStart) + 2
  );
  const deleteFn = libSource.slice(
    deleteStart,
    libSource.indexOf("};", deleteStart) + 2
  );

  assert.ok(disconnectFn.includes("/disconnect"), "disconnect path is distinct");
  assert.ok(disconnectFn.includes('method: "POST"'));

  assert.ok(!deleteFn.includes("/disconnect"), "delete must not use disconnect");
  assert.ok(deleteFn.includes('method: "DELETE"'));
  assert.notEqual(disconnectFn, deleteFn);

  const pageSource = fs.readFileSync(
    path.join(__dirname, "..", "app", "company", "social", "page.js"),
    "utf8"
  );

  assert.ok(
    pageSource.includes("await deleteSocialAccount(account._id)"),
    "page delete confirmation must call deleteSocialAccount"
  );
  assert.ok(
    pageSource.includes("await disconnectSocialAccount(account._id)"),
    "page disconnect confirmation must call disconnectSocialAccount"
  );
  assert.ok(
    pageSource.includes("actions.showDelete"),
    "Delete must render from the shared, status-independent flag"
  );
});
