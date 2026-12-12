const {
  validateGenerationInput,
  validateTransformInput,
  validateTemplateInput,
  buildOutputValidation,
} = require('../../../services/ai/validators');

describe('validateGenerationInput', () => {
  it('accepts minimal input with defaults', () => {
    const { value, error } = validateGenerationInput({ topic: 'Launch' });

    expect(error).toBeUndefined();
    expect(value.platforms).toEqual(['telegram', 'facebook']);
    expect(value.contentType).toBe('post');
    expect(value.tone).toBe('professional');
    expect(value.variations).toBe(1);
  });

  it('accepts labels and the X alias', () => {
    const { value } = validateGenerationInput({
      topic: 'Launch',
      platform: 'X',
      contentType: 'Tutorial',
      tone: 'Conversational',
      language: 'Amharic',
    });

    expect(value.platforms).toEqual(['twitter']);
    expect(value.contentType).toBe('tutorial');
    expect(value.tone).toBe('conversational');
    expect(value.language).toBe('Amharic');
  });

  it('rejects missing topic, unknown platform and too many variations', () => {
    expect(validateGenerationInput({}).error).toBe('Topic is required');
    expect(
      validateGenerationInput({ topic: 'A', platform: 'Myspace' }).error
    ).toBe('Unsupported platform');
    expect(
      validateGenerationInput({ topic: 'A', variations: 6 }).error
    ).toMatch(/between 1 and 5/);
  });

  it('resolves company default language to null', () => {
    const { value } = validateGenerationInput({
      topic: 'A',
      language: 'company',
    });

    expect(value.language).toBeNull();
  });
});

describe('validateTransformInput', () => {
  const text = 'Some existing content to edit.';

  it('requires text and a known mode', () => {
    expect(validateTransformInput({ mode: 'rewrite' }).error).toBe('Text is required');
    expect(validateTransformInput({ text, mode: 'explode' }).error).toBe(
      'Unsupported transformation mode'
    );
  });

  it('requires target language for translation', () => {
    expect(validateTransformInput({ text, mode: 'translate' }).error).toBe(
      'Target language is required'
    );
    expect(
      validateTransformInput({ text, mode: 'translate', targetLanguage: 'Amharic' }).value
        .targetLanguage
    ).toBe('Amharic');
  });

  it('requires target platform for adaptation', () => {
    expect(validateTransformInput({ text, mode: 'adapt_platform' }).error).toBe(
      'Target platform is required'
    );
  });

  it('validates hashtag count bounds', () => {
    expect(
      validateTransformInput({ text, mode: 'hashtags', hashtagCount: 0 }).error
    ).toMatch(/between 1 and 30/);
    expect(
      validateTransformInput({ text, mode: 'hashtags', hashtagCount: 12 }).value
        .hashtagCount
    ).toBe(12);
  });
});

describe('validateTemplateInput', () => {
  it('requires name and instructions on create', () => {
    expect(validateTemplateInput({}).error).toBe('Template name is required');
    expect(
      validateTemplateInput({ name: 'Promo' }).error
    ).toBe('Template instructions are required');
  });

  it('supports partial updates and validates associations', () => {
    const { updates, error } = validateTemplateInput(
      { platform: 'instagram', contentType: 'caption' },
      { partial: true }
    );

    expect(error).toBeUndefined();
    expect(updates).toEqual({ platform: 'instagram', contentType: 'caption' });
  });
});

describe('buildOutputValidation', () => {
  it('flags over-limit content and hashtag warnings', () => {
    const result = buildOutputValidation('Hello #Spam #Spam', {
      platforms: ['twitter'],
      hashtagRules: { bannedTags: ['#Spam'], maxCount: 1 },
    });

    expect(result.length).toBeGreaterThan(0);
    expect(result.charLimit).toBe(280);
    expect(result.exceedsLimit).toBe(false);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('detects content above the platform limit', () => {
    const result = buildOutputValidation('a'.repeat(300), { platforms: ['twitter'] });

    expect(result.exceedsLimit).toBe(true);
    expect(result.charLimit).toBe(280);
  });
});
