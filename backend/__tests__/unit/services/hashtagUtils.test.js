const {
  sanitizeHashtagOutput,
  validateContentHashtags,
  extractHashtags,
} = require('../../../services/ai/hashtagUtils');

describe('hashtagUtils', () => {
  it('deduplicates, validates and truncates hashtags', () => {
    const result = sanitizeHashtagOutput('#alpha #beta #alpha #gamma', { max: 2 });

    expect(result.hashtags).toEqual(['#alpha', '#beta']);
    expect(result.truncated).toBe(true);
  });

  it('rejects malformed hashtags', () => {
    const result = sanitizeHashtagOutput('#ok # #) $bad');

    expect(result.hashtags).toContain('#ok');
    expect(result.hashtags).not.toContain('#');
    expect(result.invalid.length).toBeGreaterThan(0);
  });

  it('extracts hashtags from mixed text', () => {
    expect(extractHashtags('Launch day #NewProduct and #Growth')).toEqual([
      '#NewProduct',
      '#Growth',
    ]);
  });

  it('warns about banned, missing required and over-limit hashtags', () => {
    const warnings = validateContentHashtags('Hello #Spam #One #Two', {
      hashtagRules: {
        bannedTags: ['#Spam'],
        requiredTags: ['#MustInclude'],
        maxCount: 1,
      },
      platforms: ['telegram'],
    });

    expect(warnings.some((warning) => warning.includes('Banned hashtags used'))).toBe(true);
    expect(warnings.some((warning) => warning.includes('Required hashtags missing'))).toBe(true);
    expect(warnings.some((warning) => warning.includes('company maximum'))).toBe(true);
  });
});
