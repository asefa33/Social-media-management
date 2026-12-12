"use strict";

/**
 * Single source of truth for AI Content Studio configuration.
 * The frontend reads this catalog through GET /:companyId/ai/meta.
 *
 * Character limits mirror the platform definitions already used by the
 * publishing UI (frontend/app/publish-post/page.js) and the public platform
 * documentation. Last reviewed: 2026-12-09. Re-verify against each provider's
 * current docs before changing limits.
 */

const PLATFORMS = Object.freeze([
  {
    key: "telegram",
    label: "Telegram",
    charLimit: 4096,
    hashtags: { max: 5, recommended: 3 },
    formatting:
      "Telegram supports plain text with line breaks. Lead with the hook, keep paragraphs short, avoid HTML unless the company guidelines ask for it.",
  },
  {
    key: "facebook",
    label: "Facebook",
    charLimit: 63206,
    hashtags: { max: 10, recommended: 3 },
    formatting:
      "Facebook favors conversational storytelling with short paragraphs and a clear call to action. Hashtags should be minimal.",
  },
  {
    key: "instagram",
    label: "Instagram",
    charLimit: 2200,
    hashtags: { max: 30, recommended: 10 },
    formatting:
      "Instagram captions start with a strong first line, use line breaks, and place hashtags at the end. Media is required to publish.",
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    charLimit: 3000,
    hashtags: { max: 5, recommended: 3 },
    formatting:
      "LinkedIn favors professional insight, structured paragraphs, and a measured tone. Keep hashtags few and relevant.",
  },
  {
    key: "twitter",
    label: "X",
    charLimit: 280,
    hashtags: { max: 3, recommended: 1 },
    formatting:
      "X posts must stay within 280 characters, be concise, and use at most a few hashtags. Threads are not generated automatically.",
  },
  {
    key: "youtube",
    label: "YouTube",
    charLimit: 5000,
    hashtags: { max: 5, recommended: 3 },
    formatting:
      "YouTube output is a video description: a short hook, a scannable summary, timestamps placeholders only when provided, and hashtags. Video media is required to publish.",
  },
  {
    key: "tiktok",
    label: "TikTok",
    charLimit: 2200,
    hashtags: { max: 5, recommended: 3 },
    formatting:
      "TikTok output is a short-form caption or script: punchy hook, casual rhythm, and a small number of trend-aware hashtags. Video media is required to publish.",
  },
]);

const PLATFORM_KEYS = Object.freeze(PLATFORMS.map((platform) => platform.key));

const PLATFORM_BY_KEY = PLATFORMS.reduce((map, platform) => {
  map[platform.key] = platform;
  return map;
}, {});

// Case-insensitive labels and keys, plus the legacy "Both" value used by the
// original generator and stored on older posts.
const PLATFORM_ALIASES = (() => {
  const aliases = { both: ["telegram", "facebook"] };

  PLATFORMS.forEach((platform) => {
    aliases[platform.key] = [platform.key];
    aliases[platform.label.toLowerCase()] = [platform.key];
  });

  aliases.x = ["twitter"];

  return aliases;
})();

const resolvePlatformKeys = (value) => {
  const rawValues = Array.isArray(value) ? value : [value];
  const keys = [];

  rawValues.forEach((item) => {
    const normalized = String(item ?? "").trim().toLowerCase();

    if (!normalized) return;

    const resolved = PLATFORM_ALIASES[normalized];

    if (!resolved) return;

    resolved.forEach((key) => {
      if (!keys.includes(key)) keys.push(key);
    });
  });

  return keys;
};

const getPlatformConfig = (key) => PLATFORM_BY_KEY[key] || null;

const getCombinedCharLimit = (keys) => {
  const limits = keys
    .map((key) => PLATFORM_BY_KEY[key]?.charLimit)
    .filter((limit) => Number.isFinite(limit));

  if (limits.length === 0) return null;

  return Math.min(...limits);
};

const CONTENT_TYPES = Object.freeze([
  {
    key: "caption",
    label: "Social media caption",
    instructions:
      "Write a concise caption suitable for the selected platform, with an optional call to action.",
  },
  {
    key: "post",
    label: "Standard social media post",
    instructions:
      "Write a complete social media post with a hook, body, and closing line suited to the platform.",
  },
  {
    key: "promotional",
    label: "Promotional content",
    instructions:
      "Write promotional content that highlights a clear benefit and call to action without hype or unsupported claims.",
  },
  {
    key: "product_ad",
    label: "Product advertisement",
    instructions:
      "Write a product advertisement focused on the product's real value, using only verified product details.",
  },
  {
    key: "educational",
    label: "Educational content",
    instructions:
      "Write educational content that explains the topic clearly with practical takeaways.",
  },
  {
    key: "article",
    label: "Article",
    instructions:
      "Write a structured article with a headline, short introduction, body sections, and a conclusion.",
  },
  {
    key: "blog",
    label: "Blog post",
    instructions:
      "Write a blog-style post with a headline, engaging introduction, readable sections, and a takeaway.",
  },
  {
    key: "video_script",
    label: "Video script",
    instructions:
      "Write a video script with a spoken hook, scene-by-scene narration, and an ending call to action.",
  },
  {
    key: "youtube_description",
    label: "YouTube description",
    instructions:
      "Write a YouTube video description: hook, summary, key points, and hashtags. Only include timestamps if provided.",
  },
  {
    key: "short_video_script",
    label: "Short-form video script",
    instructions:
      "Write a short-form video script for TikTok/Reels-style content with a strong first-second hook and fast pacing.",
  },
  {
    key: "announcement",
    label: "Announcement",
    instructions:
      "Write a clear announcement covering what happened, why it matters, and what the audience should do next.",
  },
  {
    key: "motivational",
    label: "Motivational content",
    instructions:
      "Write motivational content that is encouraging and grounded, avoiding unrealistic promises.",
  },
  {
    key: "tutorial",
    label: "Tutorial",
    instructions:
      "Write a step-by-step tutorial with numbered steps and practical guidance.",
  },
  {
    key: "product_description",
    label: "Product description",
    instructions:
      "Write a product description that explains features and benefits using only verified product details.",
  },
  {
    key: "custom",
    label: "Custom content",
    instructions:
      "Follow the company's additional instructions closely while staying on topic and respecting brand guidelines.",
  },
]);

const CONTENT_TYPE_BY_KEY = CONTENT_TYPES.reduce((map, type) => {
  map[type.key] = type;
  return map;
}, {});

const TONES = Object.freeze([
  { key: "professional", label: "Professional" },
  { key: "friendly", label: "Friendly" },
  { key: "simple", label: "Simple" },
  { key: "technical", label: "Technical" },
  { key: "persuasive", label: "Persuasive" },
  { key: "educational", label: "Educational" },
  { key: "creative", label: "Creative" },
  { key: "inspirational", label: "Inspirational" },
  { key: "humorous", label: "Humorous" },
  { key: "formal", label: "Formal" },
  { key: "conversational", label: "Conversational" },
]);

const TONE_KEYS = Object.freeze(TONES.map((tone) => tone.key));

const TONE_BY_KEY = TONES.reduce((map, tone) => {
  map[tone.key] = tone;
  return map;
}, {});

const LANGUAGES = Object.freeze([
  "English",
  "Amharic",
  "Afaan Oromoo",
  "Oromo",
  "Afar",
  "Somali",
  "Tigrinya",
  "Other",
]);

const TRANSFORM_MODES = Object.freeze([
  { key: "rewrite", label: "Rewrite", instructions: "Rewrite the text while keeping the same meaning and intent." },
  { key: "expand", label: "Expand", instructions: "Expand the text with useful detail while staying on topic." },
  { key: "shorten", label: "Shorten", instructions: "Shorten the text while preserving the key message." },
  { key: "summarize", label: "Summarize", instructions: "Summarize the text into a compact version that keeps the main points." },
  { key: "improve", label: "Improve writing", instructions: "Improve clarity, flow, and readability without changing the meaning." },
  { key: "fix_grammar", label: "Fix grammar", instructions: "Correct grammar errors, keeping wording and meaning otherwise unchanged." },
  { key: "fix_spelling", label: "Fix spelling", instructions: "Correct spelling errors, keeping wording and meaning otherwise unchanged." },
  { key: "change_tone", label: "Change tone", instructions: "Rewrite the text in the requested tone while preserving meaning." },
  { key: "simplify", label: "Simplify language", instructions: "Simplify the language so it is easy to understand, without losing key facts." },
  { key: "professional", label: "Make more professional", instructions: "Make the text more professional and polished while preserving meaning." },
  { key: "persuasive", label: "Make more persuasive", instructions: "Make the text more persuasive without inventing claims, guarantees, or urgency." },
  { key: "hashtags", label: "Generate hashtags", instructions: "Extract or generate relevant hashtags for the text and selected platform." },
  { key: "emojis", label: "Suggest emojis", instructions: "Suggest a small set of relevant emojis for the text, tone, and platform." },
  { key: "translate", label: "Translate", instructions: "Translate the text into the requested target language, preserving formatting and meaning." },
  { key: "adapt_platform", label: "Adapt for platform", instructions: "Adapt the text to the requested target platform's format, length, and conventions." },
]);

const TRANSFORM_MODE_KEYS = Object.freeze(
  TRANSFORM_MODES.map((mode) => mode.key)
);

const TRANSFORM_MODE_BY_KEY = TRANSFORM_MODES.reduce((map, mode) => {
  map[mode.key] = mode;
  return map;
}, {});

const VARIATION_LIMITS = Object.freeze({ min: 2, max: 5 });

const LIMITS = Object.freeze({
  topic: 500,
  additionalInstructions: 500,
  targetAudience: 300,
  transformText: 8000,
  templateName: 120,
  templateInstructions: 2000,
  templatesPerCompany: 50,
  templatePlatforms: 20,
  hashtagsOutput: 30,
  historyPageSize: 20,
  historyMaxPageSize: 50,
  historySearch: 200,
  historyRetentionDays: 90,
});

module.exports = {
  PLATFORMS,
  PLATFORM_KEYS,
  PLATFORM_BY_KEY,
  PLATFORM_ALIASES,
  CONTENT_TYPES,
  CONTENT_TYPE_BY_KEY,
  TONES,
  TONE_KEYS,
  TONE_BY_KEY,
  LANGUAGES,
  TRANSFORM_MODES,
  TRANSFORM_MODE_KEYS,
  TRANSFORM_MODE_BY_KEY,
  VARIATION_LIMITS,
  LIMITS,
  resolvePlatformKeys,
  getPlatformConfig,
  getCombinedCharLimit,
};
