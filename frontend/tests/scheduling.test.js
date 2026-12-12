const test = require("node:test");
const assert = require("node:assert/strict");

const {
  SCHEDULE_TABS,
  COMMON_TIMEZONES,
  getLocalTimeZone,
  isValidTimeZone,
  zonedDateTimeToUtc,
  toDateInputValue,
  toTimeInputValue,
  formatInTimeZone,
  buildSchedulePayload,
  splitScheduledAtForForm,
  getSchedulePlatforms,
  getDefaultSchedulePlatform,
  getSchedulingStatus,
  getScheduleActions,
  buildScheduleQuery,
  filterByScheduleTab,
  getLocalMonthMatrix,
  getLocalMonthRange,
  groupPostsByDay,
} = require("../lib/scheduling");

const allowAll = () => true;
const denyAll = () => false;

test("schedule tabs cover upcoming, overdue, and history views", () => {
  assert.deepEqual(
    SCHEDULE_TABS.map((tab) => tab.key),
    ["upcoming", "overdue", "published", "failed", "cancelled"]
  );
});

test("timezone helpers validate IANA zones", () => {
  assert.equal(isValidTimeZone("UTC"), true);
  assert.equal(isValidTimeZone("America/New_York"), true);
  assert.equal(isValidTimeZone("Not/AZone"), false);
  assert.equal(isValidTimeZone(""), false);
  assert.ok(COMMON_TIMEZONES.includes("UTC"));
  assert.ok(getLocalTimeZone().length > 0);
});

test("zonedDateTimeToUtc converts wall-clock times to UTC", () => {
  assert.equal(
    zonedDateTimeToUtc("2026-01-15", "12:00", "America/New_York").toISOString(),
    "2026-01-15T17:00:00.000Z"
  );
  assert.equal(
    zonedDateTimeToUtc("2026-07-01", "12:00", "America/New_York").toISOString(),
    "2026-07-01T16:00:00.000Z"
  );
  assert.equal(
    zonedDateTimeToUtc("2026-01-01", "09:00", "Asia/Tokyo").toISOString(),
    "2026-01-01T00:00:00.000Z"
  );
});

test("zonedDateTimeToUtc rejects invalid or DST-skipped wall-clock times", () => {
  assert.equal(zonedDateTimeToUtc("2026-03-08", "02:30", "America/New_York"), null);
  assert.equal(zonedDateTimeToUtc("2026-02-30", "10:00", "UTC"), null);
  assert.equal(zonedDateTimeToUtc("2026-13-01", "10:00", "UTC"), null);
  assert.equal(zonedDateTimeToUtc("15/01/2026", "10:00", "UTC"), null);
  assert.equal(zonedDateTimeToUtc("2026-01-15", "24:00", "UTC"), null);
  assert.equal(zonedDateTimeToUtc("2026-01-15", "10:00", "Bad/Zone"), null);
});

test("input value helpers mirror the stored UTC instant in a timezone", () => {
  const instant = "2026-01-15T17:00:00.000Z";

  assert.equal(toDateInputValue(instant, "America/New_York"), "2026-01-15");
  assert.equal(toTimeInputValue(instant, "America/New_York"), "12:00");
  assert.equal(toDateInputValue(instant, "Asia/Tokyo"), "2026-01-16");
  assert.equal(toTimeInputValue(instant, "Asia/Tokyo"), "02:00");
  assert.equal(toDateInputValue(null, "UTC"), "");
});

test("formatInTimeZone renders a readable local time and tolerates bad input", () => {
  const formatted = formatInTimeZone(
    "2026-01-15T17:00:00.000Z",
    "America/New_York"
  );

  assert.ok(formatted.includes("2026"));
  assert.ok(/12:00/.test(formatted));
  assert.equal(formatInTimeZone(null, "UTC"), null);
  assert.equal(formatInTimeZone("not-a-date", "UTC"), null);
});

test("schedule payload includes only provided targeting fields", () => {
  assert.deepEqual(
    buildSchedulePayload({
      date: "2026-02-01",
      time: "09:30",
      timezone: "UTC",
      platform: "telegram",
      accountId: "abc",
    }),
    {
      date: "2026-02-01",
      time: "09:30",
      timezone: "UTC",
      platform: "telegram",
      accountId: "abc",
    }
  );

  assert.deepEqual(
    buildSchedulePayload({ date: "2026-02-01", time: "09:30", timezone: "UTC" }),
    { date: "2026-02-01", time: "09:30", timezone: "UTC" }
  );
});

test("splitScheduledAtForForm prefills date and time in the schedule timezone", () => {
  assert.deepEqual(
    splitScheduledAtForForm("2026-01-15T17:00:00.000Z", "America/New_York"),
    { date: "2026-01-15", time: "12:00" }
  );
  assert.deepEqual(splitScheduledAtForForm(null, "UTC"), {
    date: "",
    time: "",
  });
});

test("schedule platform helpers prefer the stored target", () => {
  assert.deepEqual(
    getSchedulePlatforms({ platform: "telegram", platforms: ["telegram"] }),
    ["telegram"]
  );
  assert.equal(
    getDefaultSchedulePlatform({
      schedulePlatform: "facebook",
      platform: "telegram",
      platforms: ["telegram", "facebook"],
    }),
    "facebook"
  );
  assert.equal(getDefaultSchedulePlatform({}), "telegram");
  assert.deepEqual(getSchedulePlatforms(null), ["telegram"]);
});

test("scheduling status derives overdue and cancelled states", () => {
  assert.equal(
    getSchedulingStatus({
      status: "scheduled",
      scheduledAt: new Date(Date.now() - 60000).toISOString(),
    }),
    "overdue"
  );
  assert.equal(
    getSchedulingStatus({
      status: "scheduled",
      scheduledAt: new Date(Date.now() + 60000).toISOString(),
    }),
    "scheduled"
  );
  assert.equal(
    getSchedulingStatus({ status: "approved", scheduleCancelledAt: new Date() }),
    "cancelled"
  );
  assert.equal(getSchedulingStatus(null), "");
});

test("schedule actions require permissions and terminal states", () => {
  const scheduled = { status: "scheduled", scheduledAt: new Date(Date.now() + 60000).toISOString() };
  const overdue = { status: "scheduled", scheduledAt: new Date(Date.now() - 60000).toISOString() };
  const approved = { status: "approved" };

  const actions = getScheduleActions(scheduled, allowAll);
  assert.equal(actions.editSchedule, true);
  assert.equal(actions.cancelSchedule, true);
  assert.equal(actions.publishNow, false);

  assert.equal(getScheduleActions(overdue, allowAll).publishNow, true);
  assert.equal(getScheduleActions(approved, allowAll).publishNow, true);

  const none = getScheduleActions(scheduled, denyAll);
  assert.equal(none.editSchedule, false);
  assert.equal(none.cancelSchedule, false);
  assert.equal(none.publishNow, false);
});

test("buildScheduleQuery maps tabs to backend filters", () => {
  assert.deepEqual(buildScheduleQuery({ tab: "upcoming", platform: "telegram", q: "launch" }), {
    page: 1,
    limit: 50,
    platform: "telegram",
    q: "launch",
    status: "scheduled",
    sortBy: "scheduledAt",
    sort: "oldest",
  });

  assert.equal(buildScheduleQuery({ tab: "published" }).sortBy, "publishedAt");
  assert.equal(buildScheduleQuery({ tab: "failed" }).status, "publish_failed");
  assert.equal(buildScheduleQuery({ tab: "cancelled" }).status, "cancelled");
  assert.equal(buildScheduleQuery({ tab: "overdue" }).status, "scheduled");
});

test("filterByScheduleTab splits by exact time", () => {
  const now = Date.now();
  const posts = [
    { id: "past", scheduledAt: new Date(now - 1000).toISOString() },
    { id: "future", scheduledAt: new Date(now + 3600000).toISOString() },
  ];

  assert.deepEqual(
    filterByScheduleTab(posts, "overdue", now).map((post) => post.id),
    ["past"]
  );
  assert.deepEqual(
    filterByScheduleTab(posts, "upcoming", now).map((post) => post.id),
    ["future"]
  );
  assert.equal(filterByScheduleTab(posts, "published", now).length, 2);
});

test("local month matrix starts on Sunday and covers six weeks", () => {
  const weeks = getLocalMonthMatrix(2026, 2);
  const days = weeks.flat();

  assert.equal(weeks.length, 6);
  assert.equal(days.length, 42);
  assert.equal(days[0].date.getDay(), 0);
  assert.equal(
    days.filter((day) => day.inMonth).length,
    31
  );
  assert.ok(days.every((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.key)));
});

test("local month range buffers one day on each side", () => {
  const range = getLocalMonthRange(new Date(2026, 1, 15));

  assert.deepEqual(range, { from: "2026-01-31", to: "2026-03-01" });
});

test("groupPostsByDay groups by the viewer timezone date", () => {
  const posts = [
    { id: "a", scheduledAt: "2026-01-15T15:00:00.000Z" },
    { id: "b", scheduledAt: "2026-01-15T23:30:00.000Z" },
    { id: "c", scheduledAt: "2026-01-15T01:00:00.000Z" },
  ];

  const tokyo = groupPostsByDay(posts, "Asia/Tokyo");
  assert.deepEqual(
    tokyo.get("2026-01-16").map((post) => post.id),
    ["a", "b"]
  );
  assert.deepEqual(
    tokyo.get("2026-01-15").map((post) => post.id),
    ["c"]
  );

  const newYork = groupPostsByDay(posts, "America/New_York");
  assert.deepEqual(
    newYork.get("2026-01-15").map((post) => post.id),
    ["a", "b"]
  );
  assert.deepEqual(
    newYork.get("2026-01-14").map((post) => post.id),
    ["c"]
  );
});
