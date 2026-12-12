const PLATFORM_LABELS = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  tiktok: "TikTok",
  twitter: "X (Twitter)",
  telegram: "Telegram",
};

const COMMON_TIMEZONES = [
  "UTC",
  "Africa/Addis_Ababa",
  "Africa/Lagos",
  "Africa/Nairobi",
  "Africa/Cairo",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Sao_Paulo",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Istanbul",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

const SCHEDULE_TABS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "overdue", label: "Overdue" },
  { key: "published", label: "Published" },
  { key: "failed", label: "Failed" },
  { key: "cancelled", label: "Cancelled" },
];

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

const getPlatformLabel = (platform) =>
  PLATFORM_LABELS[platform] || platform || "Unknown";

const getLocalTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

const isValidTimeZone = (value) => {
  if (typeof value !== "string") return false;

  const timeZone = value.trim();

  if (!timeZone || timeZone.length > 64) return false;

  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
};

const getZonedParts = (date, timeZone) => {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = {};

  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
};

const partsToUtcMs = (parts) =>
  Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    0
  );

// Mirrors the backend conversion so the UI previews exactly what the server
// will store. Returns null for invalid input or DST-skipped wall-clock times.
const zonedDateTimeToUtc = (dateValue, timeValue, timeZone) => {
  const dateText = String(dateValue ?? "").trim();
  const timeText = String(timeValue ?? "").trim();

  if (!DATE_PATTERN.test(dateText) || !TIME_PATTERN.test(timeText)) return null;
  if (!isValidTimeZone(timeZone)) return null;

  const [year, month, day] = dateText.split("-").map(Number);
  const [hour, minute] = timeText.split(":").map(Number);

  const calendarCheck = new Date(Date.UTC(year, month - 1, day));

  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  const targetMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guessMs = targetMs;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const actualMs = partsToUtcMs(getZonedParts(new Date(guessMs), timeZone));
    const delta = targetMs - actualMs;

    if (delta === 0) break;

    guessMs += delta;
  }

  const result = new Date(guessMs);

  if (Number.isNaN(result.getTime())) return null;

  if (partsToUtcMs(getZonedParts(result, timeZone)) !== targetMs) return null;

  return result;
};

const pad = (value) => String(value).padStart(2, "0");

const toDateInputValue = (value, timeZone) => {
  if (!value) return "";

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = getZonedParts(date, isValidTimeZone(timeZone) ? timeZone : "UTC");

  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
};

const toTimeInputValue = (value, timeZone) => {
  if (!value) return "";

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = getZonedParts(date, isValidTimeZone(timeZone) ? timeZone : "UTC");

  return `${pad(parts.hour)}:${pad(parts.minute)}`;
};

const formatInTimeZone = (value, timeZone) => {
  if (!value) return null;

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const options = {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  };

  try {
    if (isValidTimeZone(timeZone)) {
      options.timeZone = timeZone;
    }

    return new Intl.DateTimeFormat(undefined, options).format(date);
  } catch {
    return date.toLocaleString();
  }
};

const buildSchedulePayload = ({
  date,
  time,
  timezone,
  platform,
  accountId,
}) => {
  const payload = { date, time, timezone };

  if (platform) payload.platform = platform;
  if (accountId) payload.accountId = String(accountId);

  return payload;
};

const splitScheduledAtForForm = (scheduledAt, timezone) => {
  if (!scheduledAt) return { date: "", time: "" };

  const zone = isValidTimeZone(timezone) ? timezone : getLocalTimeZone();

  return {
    date: toDateInputValue(scheduledAt, zone),
    time: toTimeInputValue(scheduledAt, zone),
  };
};

const getSchedulePlatforms = (post) => {
  if (!post) return ["telegram"];

  const explicit = post.schedulePlatform ? [post.schedulePlatform] : [];
  const list = Array.isArray(post.platforms) ? post.platforms : [];
  const single = post.platform ? [post.platform] : [];
  const combined = [...new Set([...explicit, ...single, ...list].filter(Boolean))];

  return combined.length > 0 ? combined : ["telegram"];
};

const getDefaultSchedulePlatform = (post) => {
  if (!post) return "telegram";
  if (post.schedulePlatform) return post.schedulePlatform;

  return getSchedulePlatforms(post)[0] || "telegram";
};

const getSchedulingStatus = (post) => {
  if (!post) return "";
  if (post.schedulingStatus) return post.schedulingStatus;

  if (post.status === "scheduled") {
    return post.scheduledAt && new Date(post.scheduledAt).getTime() <= Date.now()
      ? "overdue"
      : "scheduled";
  }

  return post.scheduleCancelledAt ? "cancelled" : post.status || "";
};

const getScheduleActions = (post, can) => {
  const check = typeof can === "function" ? can : () => false;
  const status = post?.status;
  const schedulingStatus = getSchedulingStatus(post);

  return {
    editSchedule: Boolean(status === "scheduled" && check("posts.schedule")),
    cancelSchedule: Boolean(status === "scheduled" && check("posts.schedule")),
    publishNow: Boolean(
      check("posts.publish") &&
        (status === "approved" ||
          (status === "scheduled" && schedulingStatus === "overdue"))
    ),
  };
};

const buildScheduleQuery = ({ tab = "upcoming", platform, q, from, to, page } = {}) => {
  const base = {
    page: page || 1,
    limit: 50,
  };

  if (platform) base.platform = platform;
  if (q) base.q = q;

  if (tab === "published") {
    base.status = "published";
    base.sortBy = "publishedAt";
    base.sort = "newest";
  } else if (tab === "failed") {
    base.status = "publish_failed";
    base.sortBy = "scheduledAt";
    base.sort = "newest";
  } else if (tab === "cancelled") {
    base.status = "cancelled";
  } else {
    base.status = "scheduled";
    base.sortBy = "scheduledAt";
    base.sort = "oldest";
  }

  if (from) base.from = from;
  if (to) base.to = to;

  return base;
};

// Upcoming and Overdue share one scheduled query; the split is done on the
// already-loaded page using the exact timestamps.
const filterByScheduleTab = (posts, tab, now = Date.now()) => {
  const list = Array.isArray(posts) ? posts : [];

  if (tab === "upcoming") {
    return list.filter(
      (post) => new Date(post.scheduledAt).getTime() > now
    );
  }

  if (tab === "overdue") {
    return list.filter(
      (post) => new Date(post.scheduledAt).getTime() <= now
    );
  }

  return list;
};

const getMonthMatrix = (year, month) => {
  const first = new Date(Date.UTC(year, month, 1));
  const start = new Date(first);
  start.setUTCDate(first.getUTCDate() - first.getUTCDay());

  const weeks = [];

  for (let week = 0; week < 6; week += 1) {
    const days = [];

    for (let day = 0; day < 7; day += 1) {
      const current = new Date(start);
      current.setUTCDate(start.getUTCDate() + week * 7 + day);

      days.push({
        date: current,
        inMonth: current.getUTCMonth() === month,
      });
    }

    weeks.push(days);
  }

  return weeks;
};

const getMonthRange = (year, month) => {
  const from = new Date(Date.UTC(year, month, 1));
  const to = new Date(Date.UTC(year, month + 1, 0));

  return {
    from: `${from.getUTCFullYear()}-${pad(from.getUTCMonth() + 1)}-01`,
    to: `${to.getUTCFullYear()}-${pad(to.getUTCMonth() + 1)}-${pad(
      to.getUTCDate()
    )}`,
  };
};

// Local-time day key so calendar cells and grouped posts agree for the
// viewer's timezone.
const getLocalDayKey = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const getLocalMonthMatrix = (year, month) => {
  const first = new Date(year, month, 1);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());

  const weeks = [];

  for (let week = 0; week < 6; week += 1) {
    const days = [];

    for (let day = 0; day < 7; day += 1) {
      const current = new Date(start);
      current.setDate(start.getDate() + week * 7 + day);

      days.push({
        date: current,
        key: getLocalDayKey(current),
        inMonth: current.getMonth() === month,
      });
    }

    weeks.push(days);
  }

  return weeks;
};

// One-day buffer around the local month covers timezone offset differences
// between the viewer and the UTC-stored timestamps.
const getLocalMonthRange = (date) => {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0);

  const from = new Date(first);
  from.setDate(first.getDate() - 1);

  const to = new Date(last);
  to.setDate(last.getDate() + 1);

  return { from: getLocalDayKey(from), to: getLocalDayKey(to) };
};

const groupPostsByDay = (posts, timeZone) => {
  const map = new Map();

  (Array.isArray(posts) ? posts : []).forEach((post) => {
    if (!post?.scheduledAt) return;

    const date = new Date(post.scheduledAt);
    if (Number.isNaN(date.getTime())) return;

    const key = toDateInputValue(date, timeZone);
    if (!map.has(key)) map.set(key, []);

    map.get(key).push(post);
  });

  return map;
};

module.exports = {
  PLATFORM_LABELS,
  COMMON_TIMEZONES,
  SCHEDULE_TABS,
  DATE_PATTERN,
  TIME_PATTERN,
  getPlatformLabel,
  getLocalTimeZone,
  isValidTimeZone,
  getZonedParts,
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
  getMonthMatrix,
  getMonthRange,
  getLocalDayKey,
  getLocalMonthMatrix,
  getLocalMonthRange,
  groupPostsByDay,
};
