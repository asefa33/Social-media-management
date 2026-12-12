const assert = require("assert");

const {
  startSecurityScheduler,
  stopSecurityScheduler,
  getSecuritySchedulerStatus,
  runSecurityDetectionTick,
} = require("../services/securityScheduler");

const captureLogs = async (fn) => {
  const logs = [];
  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;

  console.log = (...args) => logs.push(args.join(" "));
  console.warn = (...args) => logs.push(args.join(" "));
  console.error = (...args) => logs.push(args.join(" "));

  try {
    await fn();
  } finally {
    console.log = originalLog;
    console.warn = originalWarn;
    console.error = originalError;
  }

  return logs;
};

const run = async () => {
  // Disabled scheduler does not start.
  await captureLogs(async () => {
    const status = startSecurityScheduler({
      enabled: false,
      intervalMs: 1000,
      runner: async () => ({}),
    });

    assert.strictEqual(status.started, false);
    assert.strictEqual(status.reason, "disabled");
    assert.strictEqual(status.timerActive, false);
    stopSecurityScheduler();
  });

  // Enabled scheduler starts once; repeated init does not duplicate timers.
  let intervalRuns = 0;
  await captureLogs(async () => {
    const runner = async () => {
      intervalRuns += 1;
      return { created: 0, updated: 0, escalated: 0, errors: [] };
    };

    const first = startSecurityScheduler({
      enabled: true,
      intervalMs: 60000,
      runner,
    });
    assert.strictEqual(first.started, true);
    assert.strictEqual(first.alreadyRunning, false);
    assert.strictEqual(first.timerActive, true);
    assert.strictEqual(first.intervalMs, 60000);

    const second = startSecurityScheduler({
      enabled: true,
      intervalMs: 60000,
      runner,
    });
    assert.strictEqual(second.started, true);
    assert.strictEqual(second.alreadyRunning, true);
    assert.strictEqual(second.timerActive, true);

    const status = getSecuritySchedulerStatus();
    assert.strictEqual(status.started, true);
    assert.strictEqual(status.running, false);

    stopSecurityScheduler();
    assert.strictEqual(getSecuritySchedulerStatus().timerActive, false);
    assert.strictEqual(getSecuritySchedulerStatus().started, false);
  });
  assert.strictEqual(intervalRuns, 0);

  // Overlapping runs are prevented.
  let releaseRun;
  let overlapRuns = 0;
  await captureLogs(async () => {
    const runner = () => {
      overlapRuns += 1;
      return new Promise((resolve) => {
        releaseRun = () =>
          resolve({ created: 1, updated: 0, escalated: 0, errors: [] });
      });
    };

    startSecurityScheduler({ enabled: true, intervalMs: 60000, runner });

    const firstTick = runSecurityDetectionTick();
    const secondTick = runSecurityDetectionTick();

    releaseRun();
    await firstTick;
    await secondTick;

    assert.strictEqual(overlapRuns, 1);
    stopSecurityScheduler();
  });

  // Detection errors are caught and sanitized.
  const errorLogs = await captureLogs(async () => {
    const runner = async () => {
      throw new Error("mongodb://user:secret-password@host/db token=abc123");
    };

    startSecurityScheduler({ enabled: true, intervalMs: 60000, runner });
    await runSecurityDetectionTick();

    const status = getSecuritySchedulerStatus();
    assert.strictEqual(status.lastResult.ok, false);
    assert.strictEqual(status.lastResult.errorName, "Error");
    stopSecurityScheduler();
  });

  const errorJoined = errorLogs.join("\n");
  assert.ok(errorJoined.includes("Security detection run failed"));
  assert.ok(!errorJoined.includes("secret-password"));
  assert.ok(!errorJoined.includes("mongodb://"));
  assert.ok(!errorJoined.includes("token=abc123"));

  // Safe result fields are logged; sensitive result fields are not.
  const resultLogs = await captureLogs(async () => {
    const runner = async () => ({
      created: 1,
      updated: 2,
      escalated: 3,
      errors: [{ rule: "login_failures", message: "sensitive-detail" }],
      fingerprint: "fp-secret",
      emailHash: "hash-secret",
    });

    startSecurityScheduler({ enabled: true, intervalMs: 60000, runner });
    await runSecurityDetectionTick();
    stopSecurityScheduler();
  });

  const resultJoined = resultLogs.join("\n");
  assert.ok(resultJoined.includes("Security detection run completed"));
  assert.ok(resultJoined.includes("created=1"));
  assert.ok(resultJoined.includes("updated=2"));
  assert.ok(resultJoined.includes("escalated=3"));
  assert.ok(resultJoined.includes("ruleErrors=1"));
  assert.ok(!resultJoined.includes("sensitive-detail"));
  assert.ok(!resultJoined.includes("fp-secret"));
  assert.ok(!resultJoined.includes("hash-secret"));

  // Invalid interval values are rejected safely.
  for (const badInterval of [10, "abc", 0, -5, 86400001]) {
    await captureLogs(async () => {
      const status = startSecurityScheduler({
        enabled: true,
        intervalMs: badInterval,
        runner: async () => ({}),
      });

      assert.strictEqual(status.started, false);
      assert.strictEqual(status.reason, "invalid_interval");
      assert.strictEqual(status.timerActive, false);
      stopSecurityScheduler();
    });
  }

  // Explicit immediate run is supported; default startup does not run immediately.
  let immediateRuns = 0;
  await captureLogs(async () => {
    const runner = async () => {
      immediateRuns += 1;
      return { created: 0, updated: 0, escalated: 0, errors: [] };
    };

    startSecurityScheduler({
      enabled: true,
      intervalMs: 60000,
      runner,
      runImmediately: true,
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.strictEqual(immediateRuns, 1);
    stopSecurityScheduler();
  });

  // Stopping when not started is safe.
  stopSecurityScheduler();

  console.log("security-phase25-scheduler-smoke: all checks passed");
};

run().catch((error) => {
  stopSecurityScheduler();
  console.error("security-phase25-scheduler-smoke failed:", error.message);
  process.exit(1);
});
