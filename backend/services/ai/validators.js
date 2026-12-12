"use strict";

const {
  CONTENT_TYPE_BY_KEY,
  CONTENT_TYPES,
  LANGUAGES,
  LIMITS,
  TONE_BY_KEY,
  TONES,
  TRANSFORM_MODE_BY_KEY,
  VARIATION_LIMITS,
  getCombinedCharLimit,
  resolvePlatformKeys,
} = require("../../config/aiContent");
const { validateContentHashtags } = require("./hashtagUtils");

const CONTENT_TYPE_BY_LABEL = new Map(
  CONTENT_TYPES.map((type) => [type.label.toLowerCase(), type.key])
);
const TONE_BY_LABEL = new Map(
  TONES.map((tone) => [tone.label.toLowerCase(), tone.key])
);
const LANGUAGE_BY_LOWER = new Map(
  LANGUAGES.map((language) => [language.toLowerCase(), language])
);

const normalizeContentType = (value) => {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return null;
  if (CONTENT_TYPE_BY_KEY[text]) return text;
  return CONTENT_TYPE_BY_LABEL.get(text) || null;
};

const normalizeTone = (value) => {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return null;
  if (TONE_BY_KEY[text]) return text;
  return TONE_BY_LABEL.get(text) || null;
};

const normalizeLanguage = (value) => {
  const text = String(value ?? "").trim();
  if (!text || ["default", "company", "company default"].includes(text.toLowerCase())) {
    return { value: null };
  }
  const canonical = LANGUAGE_BY_LOWER.get(text.toLowerCase());
  return canonical ? { value: canonical } : { error: "Unsupported language" };
};

const normalizeTransformMode = (value) => {
  const key = String(value ?? "").trim().toLowerCase();
  return TRANSFORM_MODE_BY_KEY[key] ? key : null;
};

const charCount = (value) => Array.from(String(value ?? "")).length;

const validateGenerationInput = (body = {}) => {
  const topic = String(body.topic ?? "").trim();

  if (!topic) return { error: "Topic is required" };
  if (topic.length > LIMITS.topic) {
    return { error: `Topic must be ${LIMITS.topic} characters or fewer` };
  }

  const platformInput = body.platform ?? "both";
  const platforms = resolvePlatformKeys(platformInput);

  if (platforms.length === 0) return { error: "Unsupported platform" };

  const contentType = normalizeContentType(body.contentType ?? "post");
  if (!contentType) return { error: "Unsupported content type" };

  const tone = normalizeTone(body.tone ?? "professional");
  if (!tone) return { error: "Unsupported tone" };

  const language = normalizeLanguage(body.language);
  if (language.error) return { error: language.error };

  const targetAudience = String(body.targetAudience ?? "").trim();
  if (targetAudience.length > LIMITS.targetAudience) {
    return {
      error: `Target audience must be ${LIMITS.targetAudience} characters or fewer`,
    };
  }

  const additionalInstructions = String(body.additionalInstructions ?? "").trim();
  if (additionalInstructions.length > LIMITS.additionalInstructions) {
    return {
      error: `Additional instructions must be ${LIMITS.additionalInstructions} characters or fewer`,
    };
  }

  const rawVariations = body.variations === undefined ? 1 : Number(body.variations);
  const variations = Number.isInteger(rawVariations) ? rawVariations : NaN;

  if (
    !Number.isInteger(variations) ||
    variations < 1 ||
    variations > VARIATION_LIMITS.max
  ) {
    return {
      error: `Variations must be between 1 and ${VARIATION_LIMITS.max}`,
    };
  }

  const templateId =
    body.templateId === undefined || body.templateId === null
      ? ""
      : String(body.templateId).trim();

  if (templateId.length > 64) {
    return { error: "Invalid template reference" };
  }

  return {
    value: {
      topic,
      platformInput: String(platformInput),
      platforms,
      contentType,
      language: language.value,
      tone,
      targetAudience,
      additionalInstructions,
      variations,
      templateId,
    },
  };
};

const validateTransformInput = (body = {}) => {
  const text = String(body.text ?? "").trim();

  if (!text) return { error: "Text is required" };
  if (charCount(text) > LIMITS.transformText) {
    return {
      error: `Text must be ${LIMITS.transformText} characters or fewer`,
    };
  }

  const mode = normalizeTransformMode(body.mode);
  if (!mode) return { error: "Unsupported transformation mode" };

  const platformInput = body.platform ?? "telegram";
  const platforms = resolvePlatformKeys(platformInput);

  if (platforms.length === 0) return { error: "Unsupported platform" };

  const tone = body.tone === undefined ? null : normalizeTone(body.tone);
  if (body.tone !== undefined && !tone) return { error: "Unsupported tone" };

  const language = normalizeLanguage(body.language);
  if (language.error) return { error: language.error };

  let targetLanguage = null;
  if (mode === "translate") {
    const resolved = normalizeLanguage(body.targetLanguage);
    if (resolved.error) return { error: resolved.error };
    if (!resolved.value) return { error: "Target language is required" };
    targetLanguage = resolved.value;
  }

  let targetPlatform = null;
  if (mode === "adapt_platform") {
    const resolved = resolvePlatformKeys(body.targetPlatform);
    if (resolved.length === 0) return { error: "Target platform is required" };
    targetPlatform = resolved[0];
  }

  let hashtagCount = null;
  if (mode === "hashtags") {
    const raw = body.hashtagCount === undefined ? 10 : Number(body.hashtagCount);
    if (!Number.isInteger(raw) || raw < 1 || raw > LIMITS.hashtagsOutput) {
      return {
        error: `Hashtag count must be between 1 and ${LIMITS.hashtagsOutput}`,
      };
    }
    hashtagCount = raw;
  }

  return {
    value: {
      text,
      mode,
      platformInput: String(platformInput),
      platforms,
      tone,
      language: language.value,
      targetLanguage,
      targetPlatform,
      hashtagCount,
    },
  };
};

const validateTemplateInput = (body = {}, { partial = false } = {}) => {
  const updates = {};

  if (!partial || body.name !== undefined) {
    const name = String(body.name ?? "").trim();
    if (!name) return { error: "Template name is required" };
    if (name.length > LIMITS.templateName) {
      return {
        error: `Template name must be ${LIMITS.templateName} characters or fewer`,
      };
    }
    updates.name = name;
  }

  if (!partial || body.instructions !== undefined) {
    const instructions = String(body.instructions ?? "").trim();
    if (!instructions) return { error: "Template instructions are required" };
    if (instructions.length > LIMITS.templateInstructions) {
      return {
        error: `Template instructions must be ${LIMITS.templateInstructions} characters or fewer`,
      };
    }
    updates.instructions = instructions;
  }

  if (body.platform !== undefined) {
    const raw = String(body.platform ?? "").trim();
    if (!raw) {
      updates.platform = "";
    } else {
      const platforms = resolvePlatformKeys(raw);
      if (platforms.length === 0) return { error: "Unsupported template platform" };
      updates.platform = platforms[0];
    }
  }

  if (body.contentType !== undefined) {
    const raw = String(body.contentType ?? "").trim();
    if (!raw) {
      updates.contentType = "";
    } else {
      const contentType = normalizeContentType(raw);
      if (!contentType) return { error: "Unsupported template content type" };
      updates.contentType = contentType;
    }
  }

  return { updates };
};

const buildOutputValidation = (content, { platforms = [], hashtagRules = {}, charLimit }) => {
  const length = charCount(content);
  const warnings = validateContentHashtags(content, { hashtagRules, platforms });
  const limit = Number.isFinite(charLimit) ? charLimit : getCombinedCharLimit(platforms);
  const exceedsLimit = Number.isFinite(limit) && length > limit;

  if (exceedsLimit) {
    warnings.push(
      `Content is ${length} characters but the selected platform limit is ${limit}.`
    );
  }

  return { length, charLimit: Number.isFinite(limit) ? limit : null, exceedsLimit, warnings };
};

module.exports = {
  charCount,
  normalizeContentType,
  normalizeTone,
  normalizeLanguage,
  validateGenerationInput,
  validateTransformInput,
  validateTemplateInput,
  buildOutputValidation,
};
