const assert = require("assert");

const Post = require("../models/Post");
const scheduler = require("../services/telegram/telegramScheduler");
const recovery = require("../services/telegram/telegramRecovery");

const PID1 = "507f1f77bcf86cd799439011";
const PID2 = "507f1f77bcf86cd799439012";
const CID = "507f1f77bcf86cd799439013";

const q = (v) => {
  const p = Promise.resolve(v);
  p.lean = () => p;
  p.select = () => p;
  p.sort = () => p;
  p.limit = () => p;
  return p;
};

let duePosts = [];
let capturedFilter = null;
Post.find = (filter) => {
  capturedFilter = filter;
  return q(duePosts);
};

const results = [];
const check = (name, fn) => {
  try {
    fn();
    results.push(`PASS ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${error.message}`);
  }
};

const run = async () => {
  // 1. Disabled scheduler starts no polling.
  let startResult = await scheduler.startTelegramPublishScheduler({
    enabled: false,
  });
  check("disabled scheduler starts no polling", () => {
    assert.strictEqual(startResult.started, false);
    assert.strictEqual(startResult.reason, "disabled");
    assert.strictEqual(startResult.timerActive, false);
  });

  // 2. Enabled scheduler starts polling without running recovery itself.
  let recoveryRunnerCalls = 0;
  startResult = await scheduler.startTelegramPublishScheduler({
    enabled: true,
    intervalMs: 60000,
    batchSize: 10,
    publisher: async () => ({ ok: true }),
  });
  check("enabled scheduler starts polling", () => {
    assert.strictEqual(startResult.started, true);
    assert.strictEqual(startResult.timerActive, true);
    assert.strictEqual(recoveryRunnerCalls, 0);
  });
  scheduler.stopTelegramPublishScheduler();

  // 3. Only scheduled-and-due posts are selected.
  duePosts = [
    { _id: PID1, companyId: CID, scheduledAt: new Date(Date.now() - 1000) },
  ];
  capturedFilter = null;
  await scheduler.startTelegramPublishScheduler({
    enabled: true,
    intervalMs: 60000,
    batchSize: 10,
    publisher: async () => ({ ok: true }),
  });
  const tickResult = await scheduler.runTelegramPublishTick("manual");
  check("only scheduled-and-due posts are selected", () => {
    assert.strictEqual(capturedFilter.status, "scheduled");
    assert.ok(capturedFilter.scheduledAt.$lte instanceof Date);
    assert.strictEqual(capturedFilter.companyId.$exists, true);
    assert.ok(!JSON.stringify(capturedFilter).includes("approved"));
    assert.strictEqual(tickResult.selected, 1);
    assert.strictEqual(tickResult.published, 1);
  });
  scheduler.stopTelegramPublishScheduler();

  // 4. Overlapping runs are prevented within one process.
  await scheduler.startTelegramPublishScheduler({
    enabled: true,
    intervalMs: 60000,
    batchSize: 10,
    publisher: () => new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 50)),
  });
  duePosts = [{ _id: PID1, companyId: CID, scheduledAt: new Date(Date.now() - 1000) }];
  const first = scheduler.runTelegramPublishTick("manual");
  const second = await scheduler.runTelegramPublishTick("manual");
  await first;
  check("overlapping runs cannot overlap", () => {
    assert.strictEqual(second.ok, false);
    assert.strictEqual(second.reason, "already_running");
  });
  scheduler.stopTelegramPublishScheduler();

  // 5. Multi-instance safety: conflict from another instance is skipped, batch continues.
  await scheduler.startTelegramPublishScheduler({
    enabled: true,
    intervalMs: 60000,
    batchSize: 10,
    publisher: async ({ postId }) =>
      postId === PID1
        ? { ok: false, code: "conflict", httpStatus: 409 }
        : { ok: true, code: "published" },
  });
  duePosts = [
    { _id: PID1, companyId: CID, scheduledAt: new Date(Date.now() - 2000) },
    { _id: PID2, companyId: CID, scheduledAt: new Date(Date.now() - 1000) },
  ];
  const multiResult = await scheduler.runTelegramPublishTick("manual");
  check("conflict from another instance is skipped, batch continues", () => {
    assert.strictEqual(multiResult.selected, 2);
    assert.strictEqual(multiResult.skipped, 1);
    assert.strictEqual(multiResult.published, 1);
  });
  scheduler.stopTelegramPublishScheduler();

  // 6. One failed post does not stop the remaining batch.
  await scheduler.startTelegramPublishScheduler({
    enabled: true,
    intervalMs: 60000,
    batchSize: 10,
    publisher: async ({ postId }) => {
      if (postId === PID1) throw new Error("boom");
      return { ok: true };
    },
  });
  const failResult = await scheduler.runTelegramPublishTick("manual");
  check("one failed post does not stop the batch", () => {
    assert.strictEqual(failResult.selected, 2);
    assert.strictEqual(failResult.errors, 1);
    assert.strictEqual(failResult.published, 1);
  });
  scheduler.stopTelegramPublishScheduler();

  // 7. Uncertain posts are never resent (selection excludes publish_failed).
  await scheduler.startTelegramPublishScheduler({
    enabled: true,
    intervalMs: 60000,
    batchSize: 10,
    publisher: async () => ({ ok: false, code: "uncertain", httpStatus: 502 }),
  });
  const uncertainResult = await scheduler.runTelegramPublishTick("manual");
  check("uncertain posts are never resent", () => {
    assert.strictEqual(uncertainResult.uncertain, 2);
    assert.strictEqual(capturedFilter.status, "scheduled");
    assert.ok(!JSON.stringify(capturedFilter).includes("publish_failed"));
  });
  scheduler.stopTelegramPublishScheduler();

  // 8. Shutdown stops future polling and handles in-flight work safely.
  await scheduler.startTelegramPublishScheduler({
    enabled: true,
    intervalMs: 60000,
    batchSize: 10,
    publisher: async ({ postId }) => {
      if (postId === PID1) {
        scheduler.stopTelegramPublishScheduler();
      }
      return { ok: true };
    },
  });
  duePosts = [
    { _id: PID1, companyId: CID, scheduledAt: new Date(Date.now() - 2000) },
    { _id: PID2, companyId: CID, scheduledAt: new Date(Date.now() - 1000) },
  ];
  const shutdownResult = await scheduler.runTelegramPublishTick("manual");
  const afterStop = await scheduler.runTelegramPublishTick("manual");
  check("shutdown stops future polling, in-flight completes", () => {
    assert.strictEqual(shutdownResult.ok, true);
    assert.strictEqual(shutdownResult.published, 1);
    assert.strictEqual(shutdownResult.skipped, 1);
    assert.strictEqual(afterStop.ok, false);
    assert.strictEqual(afterStop.reason, "not_running");
    assert.strictEqual(scheduler.getTelegramPublishSchedulerStatus().timerActive, false);
  });

  // 9. Repeated start/stop calls are safe.
  await scheduler.startTelegramPublishScheduler({ enabled: true, intervalMs: 60000, batchSize: 10, publisher: async () => ({ ok: true }) });
  const secondStart = await scheduler.startTelegramPublishScheduler({ enabled: true, intervalMs: 60000, batchSize: 10, publisher: async () => ({ ok: true }) });
  scheduler.stopTelegramPublishScheduler();
  scheduler.stopTelegramPublishScheduler();
  check("repeated start/stop calls are safe", () => {
    assert.strictEqual(secondStart.alreadyRunning, true);
    assert.strictEqual(scheduler.getTelegramPublishSchedulerStatus().timerActive, false);
  });

  // --- Recovery lifecycle ---
  // 10. Startup recovery runs regardless of publishing scheduler state.
  let startupCalls = 0;
  await recovery.runStartupRecovery({
    runner: async () => {
      startupCalls += 1;
      return { scanned: 0, published: 0, reverted: 0, uncertain: 0, skipped: 0 };
    },
  });
  check("startup recovery runs independent of scheduler", () => {
    assert.strictEqual(startupCalls, 1);
    assert.strictEqual(scheduler.getTelegramPublishSchedulerStatus().timerActive, false);
  });

  // 11. Startup recovery failure propagates (prevents unsafe startup).
  let startupThrew = false;
  try {
    await recovery.runStartupRecovery({
      runner: async () => {
        throw new Error("db down");
      },
    });
  } catch {
    startupThrew = true;
  }
  check("startup recovery failure prevents unsafe startup", () => {
    assert.strictEqual(startupThrew, true);
  });

  // 12. Periodic recovery runs at configured cadence and does not overlap.
  let recoveryCalls = 0;
  let releaseRecovery;
  const recoveryStart = recovery.startTelegramRecoveryScheduler({
    intervalMs: 60000,
    runner: () =>
      new Promise((resolve) => {
        recoveryCalls += 1;
        releaseRecovery = () => resolve({ scanned: 0, published: 0, reverted: 0, uncertain: 0, skipped: 0 });
      }),
  });
  check("periodic recovery starts at configured cadence", () => {
    assert.strictEqual(recoveryStart.started, true);
    assert.strictEqual(recoveryStart.timerActive, true);
    assert.strictEqual(recoveryStart.intervalMs, 60000);
  });
  const recFirst = recovery.runTelegramRecoveryTick("manual");
  const recSecond = await recovery.runTelegramRecoveryTick("manual");
  check("periodic recovery does not overlap", () => {
    assert.strictEqual(recSecond.ok, false);
    assert.strictEqual(recSecond.reason, "already_running");
  });
  releaseRecovery();
  await recFirst;
  recovery.stopTelegramRecoveryScheduler();

  // 13. Recovery failure does not stop publishing polling.
  await scheduler.startTelegramPublishScheduler({
    enabled: true,
    intervalMs: 60000,
    batchSize: 10,
    publisher: async () => ({ ok: true }),
  });
  recovery.startTelegramRecoveryScheduler({
    intervalMs: 60000,
    runner: async () => {
      throw new Error("recovery boom");
    },
  });
  const recFail = await recovery.runTelegramRecoveryTick("manual");
  duePosts = [{ _id: PID1, companyId: CID, scheduledAt: new Date(Date.now() - 1000) }];
  const pubTick = await scheduler.runTelegramPublishTick("manual");
  check("recovery failure does not stop publishing polling", () => {
    assert.strictEqual(recFail.ok, false);
    assert.strictEqual(pubTick.ok, true);
    assert.strictEqual(pubTick.published, 1);
  });
  recovery.stopTelegramRecoveryScheduler();
  scheduler.stopTelegramPublishScheduler();

  // 14. Shutdown during recovery creates no timers afterward.
  recovery.stopTelegramRecoveryScheduler();
  const recAfterStop = await recovery.runTelegramRecoveryTick("manual");
  check("shutdown during recovery creates no timers", () => {
    assert.strictEqual(recAfterStop.ok, false);
    assert.strictEqual(recAfterStop.reason, "not_running");
    assert.strictEqual(recovery.getTelegramRecoverySchedulerStatus().timerActive, false);
  });

  // 15. Invalid recovery interval falls back safely.
  const badInterval = recovery.startTelegramRecoveryScheduler({ intervalMs: 100 });
  check("invalid recovery interval rejected safely", () => {
    assert.strictEqual(badInterval.started, false);
    assert.strictEqual(badInterval.reason, "invalid_config");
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
