const {
  PLATFORMS,
  PLATFORM_KEYS,
  CONTENT_TYPES,
  TONES,
  TRANSFORM_MODES,
  resolvePlatformKeys,
  getCombinedCharLimit,
} = require('../../../config/aiContent');

describe('aiContent catalog', () => {
  it('defines all seven platforms with consistent keys', () => {
    expect(PLATFORM_KEYS).toEqual([
      'telegram',
      'facebook',
      'instagram',
      'linkedin',
      'twitter',
      'youtube',
      'tiktok',
    ]);
    expect(PLATFORMS.every((platform) => platform.charLimit > 0)).toBe(true);
  });

  it('resolves legacy Both to Telegram and Facebook', () => {
    expect(resolvePlatformKeys('Both')).toEqual(['telegram', 'facebook']);
    expect(resolvePlatformKeys('both')).toEqual(['telegram', 'facebook']);
  });

  it('resolves labels, keys and X alias', () => {
    expect(resolvePlatformKeys('Telegram')).toEqual(['telegram']);
    expect(resolvePlatformKeys('X')).toEqual(['twitter']);
    expect(resolvePlatformKeys('Instagram')).toEqual(['instagram']);
    expect(resolvePlatformKeys('unknown')).toEqual([]);
  });

  it('uses the strictest limit when multiple platforms are selected', () => {
    expect(getCombinedCharLimit(['facebook', 'twitter'])).toBe(280);
    expect(getCombinedCharLimit(['telegram'])).toBe(4096);
    expect(getCombinedCharLimit(['nope'])).toBeNull();
  });

  it('exposes the full content type, tone and transform catalogs', () => {
    expect(CONTENT_TYPES).toHaveLength(15);
    expect(TONES).toHaveLength(11);
    expect(TRANSFORM_MODES).toHaveLength(15);
  });
});
