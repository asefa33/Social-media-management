const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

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

// Converts a wall-clock date/time in an IANA timezone to the matching UTC
// instant. Returns null for invalid input or local times skipped by DST.
const zonedDateTimeToUtc = (dateValue, timeValue, timeZone) => {
  const dateText = String(dateValue ?? "").trim();
  const timeText = String(timeValue ?? "").trim();

  if (!DATE_PATTERN.test(dateText) || !TIME_PATTERN.test(timeText)) return null;
  if (!isValidTimeZone(timeZone)) return null;

  const [year, month, day] = dateText.split("-").map(Number);
  const [hour, minute] = timeText.split(":").map(Number);

  // Reject calendar dates that Date.UTC would silently roll over (Feb 30, month 13).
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

  // A wall-clock time skipped by a DST transition must not be silently moved.
  if (partsToUtcMs(getZonedParts(result, timeZone)) !== targetMs) return null;

  return result;
};

module.exports = {
  DATE_PATTERN,
  TIME_PATTERN,
  isValidTimeZone,
  getZonedParts,
  zonedDateTimeToUtc,
};
