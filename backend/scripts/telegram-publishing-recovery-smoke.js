const assert = require("assert");

const security = require("../services/securityService");
security.recordSecurityEvent = async () => ({ ok: true });
security.recordAuditLog = async () => ({ ok: true });

const tg = require("../services/telegram/telegramClient");
tg.isConfigured = () => true;

let sendImpl = async () => ({ message_id: 42 });
let sendCalls = 0;
tg.getBot = () => ({
  telegram: {
    sendMessage: (...args) => {
      sendCalls += 1;
      return sendImpl(...args);
    },
  },
});

const Post = require("../models/Post");
const TelegramConnection = require("../models/TelegramConnection");
const PublishAttempt = require("../models/PublishAttempt");

const PID = "507f1f77bcf86cd799439011";
const CID = "507f1f77bcf86cd799439012";
const UID = "507f1f77bcf86cd799439013";

const q = (v) => {
  const p = Promise.resolve(v);
  p.lean = () => p;
  p.select = () => p;
  p.sort = () => p;
  p.limit = () => p;
  return p;
};

let postDoc = null;
let existingDoc = null;
let heartbeatModified = 1;
Post.updateCalls = [];
Post.findOneAndUpdate = () => q(postDoc);
Post.findOne = () => q(existingDoc);
Post.updateOne = async (filter, update) => {
  Post.updateCalls.push({ filter, update });
  Post.lastUpdate = { filter, update };
  const isHeartbeat =
    update && update.$set && update.$set.publishingStartedAt instanceof Date;
  return { modifiedCount: isHeartbeat ? heartbeatModified : 1 };
};
TelegramConnection.findOne = () => q({ channelId: "-100123", status: "connected" });
PublishAttempt.create = async (d) => ({ _id: "a1", ...d });
PublishAttempt.updateCalls = [];
PublishAttempt.updateOne = async (filter, update) => {
  PublishAttempt.updateCalls.push({ filter, update });
  PublishAttempt.lastUpdate = { filter, update };
  return { modifiedCount: 1 };
};

const pub = require("../services/telegram/telegramPublisher");
const recovery = require("../services/telegram/telegramRecovery");

const results = [];
const check = (name, fn) => {
  try {
    fn();
    results.push(`PASS ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${error.message}`);
  }
};

const heartbeatCalls = () =>
  Post.updateCalls.filter(
    (c) => c.update && c.update.$set && c.update.$set.publishingStartedAt instanceof Date
  );

const run = async () => {
  // --- Existing publisher behavior + heartbeat ---
  postDoc = { _id: PID, companyId: CID, status: "publishing", publishAttempts: 1, content: "Hello" };
  existingDoc = null;
  heartbeatModified = 1;
  sendImpl = async () => ({ message_id: 42 });
  sendCalls = 0;
  Post.updateCalls = [];
  PublishAttempt.updateCalls = [];
  let r = await pub.publishPostToTelegram({ postId: PID, companyId: CID, trigger: "manual", actorUserId: UID });
  check("publisher success", () => {
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.messageId, 42);
    assert.strictEqual(sendCalls, 1);
    assert.strictEqual(Post.lastUpdate.filter.status, "publishing");
    assert.strictEqual(String(Post.lastUpdate.filter.companyId), CID);
    assert.strictEqual(Post.lastUpdate.update.$set.status, "published");
    assert.strictEqual(Post.lastUpdate.update.$set.publishingStartedAt, null);
  });
  check("heartbeat refreshed before send", () => {
    const beats = heartbeatCalls();
    assert.strictEqual(beats.length, 1);
    assert.strictEqual(beats[0].filter.status, "publishing");
    assert.strictEqual(String(beats[0].filter.companyId), CID);
    assert.strictEqual(String(beats[0].filter._id), PID);
  });
  check("attempt updates are pending-guarded and message id preserved", () => {
    const sentUpdate = PublishAttempt.updateCalls.find(
      (c) => c.update && c.update.$set && c.update.$set.status === "sent"
    );
    assert.ok(sentUpdate, "expected a sent attempt update");
    assert.strictEqual(sentUpdate.filter.status, "pending");
    const preserve = PublishAttempt.updateCalls.find(
      (c) => c.update && c.update.$set && c.update.$set.telegramMessageId === 42 && !c.update.$set.status
    );
    assert.ok(preserve, "expected message id preservation update");
    assert.ok(preserve.filter.$or, "preservation update must not overwrite status");
  });

  let n = 0;
  sendImpl = async () => {
    n += 1;
    if (n === 1) throw { response: { error_code: 429, parameters: { retry_after: 0 } } };
    return { message_id: 7 };
  };
  sendCalls = 0;
  Post.updateCalls = [];
  r = await pub.publishPostToTelegram({ postId: PID, companyId: CID });
  check("publisher 429 retry then success", () => {
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.messageId, 7);
    assert.strictEqual(sendCalls, 2);
  });
  check("heartbeat refreshed before each retry", () => {
    assert.strictEqual(heartbeatCalls().length, 2);
  });

  sendImpl = async () => {
    throw { response: { error_code: 403 } };
  };
  sendCalls = 0;
  r = await pub.publishPostToTelegram({ postId: PID, companyId: CID });
  check("publisher permanent 403", () => {
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.errorCategory, "forbidden");
    assert.strictEqual(sendCalls, 1);
    assert.strictEqual(Post.lastUpdate.filter.status, "publishing");
    assert.strictEqual(Post.lastUpdate.update.$set.status, "scheduled");
  });

  sendImpl = async () => {
    throw { code: "ECONNRESET" };
  };
  sendCalls = 0;
  r = await pub.publishPostToTelegram({ postId: PID, companyId: CID });
  check("publisher uncertain network", () => {
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.code, "uncertain");
    assert.strictEqual(sendCalls, 1);
    assert.strictEqual(Post.lastUpdate.update.$set.status, "publish_failed");
    assert.strictEqual(Post.lastUpdate.update.$set.publishingStartedAt, null);
  });

  heartbeatModified = 0;
  sendImpl = async () => ({ message_id: 42 });
  sendCalls = 0;
  r = await pub.publishPostToTelegram({ postId: PID, companyId: CID });
  check("heartbeat loss stops publish before send", () => {
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.code, "lease_lost");
    assert.strictEqual(sendCalls, 0);
  });
  heartbeatModified = 1;

  postDoc = null;
  existingDoc = { status: "publish_failed" };
  r = await pub.publishPostToTelegram({ postId: PID, companyId: CID });
  check("publish_failed post is not resent", () => {
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.code, "conflict");
    assert.strictEqual(r.httpStatus, 409);
  });

  // --- Timeout validation ---
  const originalTimeoutEnv = process.env.TELEGRAM_PUBLISH_STUCK_TIMEOUT_MS;
  process.env.TELEGRAM_PUBLISH_STUCK_TIMEOUT_MS = "60000";
  check("timeout below 15 minutes rejected safely", () => {
    assert.strictEqual(recovery.getStuckTimeoutMs(), recovery.MIN_STUCK_TIMEOUT_MS);
    assert.strictEqual(recovery.MIN_STUCK_TIMEOUT_MS, 15 * 60 * 1000);
  });
  process.env.TELEGRAM_PUBLISH_STUCK_TIMEOUT_MS = "not-a-number";
  check("invalid timeout rejected safely", () => {
    assert.strictEqual(recovery.getStuckTimeoutMs(), recovery.MIN_STUCK_TIMEOUT_MS);
  });
  delete process.env.TELEGRAM_PUBLISH_STUCK_TIMEOUT_MS;
  check("default timeout is valid", () => {
    assert.strictEqual(recovery.getStuckTimeoutMs(), recovery.MIN_STUCK_TIMEOUT_MS);
    assert.strictEqual(recovery.DEFAULT_STUCK_TIMEOUT_MS, recovery.MIN_STUCK_TIMEOUT_MS);
  });
  if (originalTimeoutEnv !== undefined) {
    process.env.TELEGRAM_PUBLISH_STUCK_TIMEOUT_MS = originalTimeoutEnv;
  }

  // --- Recovery ---
  const oldDate = new Date(Date.now() - 60 * 60 * 1000);
  let recoveryPosts = [];
  let latestAttempt = null;
  let recoveryFilter = null;
  Post.find = (filter) => {
    recoveryFilter = filter;
    return q(recoveryPosts);
  };
  PublishAttempt.findOne = () => q(latestAttempt);

  recoveryPosts = [
    { _id: PID, companyId: CID, status: "publishing", publishingStartedAt: oldDate, telegramChatId: "" },
  ];
  latestAttempt = null;
  let summary = await recovery.recoverStuckPublishing({ timeoutMs: 900000 });
  check("recovery: crash before attempt creation -> uncertain", () => {
    assert.strictEqual(summary.uncertain, 1);
    assert.strictEqual(Post.lastUpdate.filter.status, "publishing");
    assert.strictEqual(String(Post.lastUpdate.filter.companyId), CID);
    assert.strictEqual(Post.lastUpdate.update.$set.status, "publish_failed");
    assert.strictEqual(Post.lastUpdate.update.$set.lastPublishError, "uncertain_delivery");
  });

  latestAttempt = { _id: "a1", status: "pending", attempt: 1, previousStatus: "scheduled" };
  summary = await recovery.recoverStuckPublishing({ timeoutMs: 900000 });
  check("recovery: pending attempt -> uncertain, attempt marked", () => {
    assert.strictEqual(summary.uncertain, 1);
    assert.strictEqual(Post.lastUpdate.update.$set.status, "publish_failed");
    assert.strictEqual(PublishAttempt.lastUpdate.update.$set.status, "uncertain");
    assert.strictEqual(PublishAttempt.lastUpdate.filter.status, "pending");
  });

  latestAttempt = {
    _id: "a1",
    status: "sent",
    attempt: 1,
    telegramMessageId: 99,
    updatedAt: new Date(),
  };
  summary = await recovery.recoverStuckPublishing({ timeoutMs: 900000 });
  check("recovery: sent attempt preserves message id -> published", () => {
    assert.strictEqual(summary.published, 1);
    assert.strictEqual(Post.lastUpdate.update.$set.status, "published");
    assert.strictEqual(Post.lastUpdate.update.$set.telegramMessageId, 99);
    assert.strictEqual(Post.lastUpdate.filter.status, "publishing");
  });

  latestAttempt = {
    _id: "a1",
    status: "failed",
    attempt: 1,
    previousStatus: "scheduled",
    errorCategory: "forbidden",
  };
  summary = await recovery.recoverStuckPublishing({ timeoutMs: 900000 });
  check("recovery: failed attempt reverts to previous status", () => {
    assert.strictEqual(summary.reverted, 1);
    assert.strictEqual(Post.lastUpdate.update.$set.status, "scheduled");
    assert.strictEqual(Post.lastUpdate.update.$set.lastPublishError, "forbidden");
  });

  recoveryPosts = [];
  summary = await recovery.recoverStuckPublishing({ timeoutMs: 900000 });
  check("recovery: idempotent second run", () => {
    assert.strictEqual(summary.scanned, 0);
    assert.strictEqual(summary.published + summary.reverted + summary.uncertain, 0);
  });

  recoveryPosts = [
    { _id: PID, companyId: CID, status: "publishing", publishingStartedAt: oldDate },
  ];
  latestAttempt = null;
  recoveryFilter = null;
  await recovery.recoverStuckPublishing({ timeoutMs: 900000, companyId: CID });
  check("recovery: company-scoped filter", () => {
    assert.strictEqual(String(recoveryFilter.companyId), CID);
    assert.strictEqual(recoveryFilter.status, "publishing");
    assert.ok(Array.isArray(recoveryFilter.$or));
  });

  // --- Editing/deleting while publishing ---
  const postController = require("../controllers/postController");
  Post.findOne = () => q({ status: "publishing" });
  const mkRes = () => {
    const res = {};
    res.status = (c) => {
      res.code = c;
      return res;
    };
    res.json = (b) => {
      res.body = b;
      return res;
    };
    return res;
  };
  const req = {
    params: { companyId: CID, postId: PID },
    companyMembership: { role: "owner" },
    body: { title: "New title" },
  };
  let res = mkRes();
  await postController.updatePost(req, res);
  check("updatePost rejects publishing post", () => {
    assert.strictEqual(res.code, 403);
  });
  res = mkRes();
  await postController.deletePost(req, res);
  check("deletePost rejects publishing post", () => {
    assert.strictEqual(res.code, 403);
  });

  console.log(results.join("\n"));
  const failed = results.filter((line) => line.startsWith("FAIL"));
  if (failed.length > 0) {
    process.exit(1);
  }
  console.log("ALL TESTS PASSED");
};

run().catch((error) => {
  console.error("TEST RUNNER ERROR", error);
  process.exit(1);
});
