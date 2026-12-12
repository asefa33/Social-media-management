const {
  isValidTimeZone,
  zonedDateTimeToUtc,
  getZonedParts,
} = require('../../../utils/scheduleTime');

describe('scheduleTime', () => {
  describe('isValidTimeZone', () => {
    test('accepts IANA timezones', () => {
      expect(isValidTimeZone('UTC')).toBe(true);
      expect(isValidTimeZone('America/New_York')).toBe(true);
      expect(isValidTimeZone('Africa/Addis_Ababa')).toBe(true);
    });

    test('rejects empty, malformed, and unknown timezones', () => {
      expect(isValidTimeZone('')).toBe(false);
      expect(isValidTimeZone(null)).toBe(false);
      expect(isValidTimeZone('Not/AZone')).toBe(false);
      expect(isValidTimeZone('x'.repeat(65))).toBe(false);
    });
  });

  describe('zonedDateTimeToUtc', () => {
    test('converts a winter New York time to UTC', () => {
      const result = zonedDateTimeToUtc('2026-01-15', '12:00', 'America/New_York');
      expect(result.toISOString()).toBe('2026-01-15T17:00:00.000Z');
    });

    test('applies daylight saving time in summer', () => {
      const result = zonedDateTimeToUtc('2026-07-01', '12:00', 'America/New_York');
      expect(result.toISOString()).toBe('2026-07-01T16:00:00.000Z');
    });

    test('handles timezones ahead of UTC across the date line', () => {
      const result = zonedDateTimeToUtc('2026-01-01', '09:00', 'Asia/Tokyo');
      expect(result.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    });

    test('round-trips the wall clock in the requested timezone', () => {
      const result = zonedDateTimeToUtc('2026-03-15', '18:45', 'Europe/Berlin');
      const parts = getZonedParts(result, 'Europe/Berlin');
      expect(parts).toMatchObject({
        year: 2026,
        month: 3,
        day: 15,
        hour: 18,
        minute: 45,
      });
    });

    test('returns null for a local time skipped by DST', () => {
      // 2026-03-08 02:30 does not exist in America/New_York.
      expect(
        zonedDateTimeToUtc('2026-03-08', '02:30', 'America/New_York')
      ).toBeNull();
    });

    test('rejects invalid dates, times, and formats', () => {
      expect(zonedDateTimeToUtc('2026-13-01', '10:00', 'UTC')).toBeNull();
      expect(zonedDateTimeToUtc('2026-02-30', '10:00', 'UTC')).toBeNull();
      expect(zonedDateTimeToUtc('15/01/2026', '10:00', 'UTC')).toBeNull();
      expect(zonedDateTimeToUtc('2026-01-15', '24:00', 'UTC')).toBeNull();
      expect(zonedDateTimeToUtc('2026-01-15', '9:00', 'UTC')).toBeNull();
      expect(zonedDateTimeToUtc('2026-01-15', '10:00', 'Invalid/Zone')).toBeNull();
    });
  });
});
