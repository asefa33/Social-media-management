const {
  parseVariationResponse,
} = require('../../../services/ai/variationParser');

describe('parseVariationResponse', () => {
  it('splits marked variations', () => {
    const text = [
      '=== VARIATION 1 ===',
      'First version',
      '=== VARIATION 2 ===',
      'Second version',
      '=== VARIATION 3 ===',
      'Third version',
    ].join('\n');

    expect(parseVariationResponse(text, 3)).toEqual([
      'First version',
      'Second version',
      'Third version',
    ]);
  });

  it('handles markdown-wrapped markers', () => {
    const text = '## === VARIATION 1 ===\nA\n### === VARIATION 2 ===\nB';

    expect(parseVariationResponse(text, 2)).toEqual(['A', 'B']);
  });

  it('falls back to the whole text when markers are missing', () => {
    expect(parseVariationResponse('Only one block', 3)).toEqual(['Only one block']);
  });

  it('returns an empty list for empty input', () => {
    expect(parseVariationResponse('   ', 2)).toEqual([]);
  });

  it('strips surrounding code fences', () => {
    const text = '```\n=== VARIATION 1 ===\nHello\n```';

    expect(parseVariationResponse(text, 1)).toEqual(['Hello']);
  });
});
