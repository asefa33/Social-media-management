"use strict";

const { PLATFORM_BY_KEY } = require("../../config/aiContent");

// A hashtag must start with # followed by at least one letter/number/underscore.
// Non-Latin scripts are allowed; whitespace, punctuation-only, and bare "#" are rejected.
const VALID_HASHTAG = /^#[^\s#!@$%^&*()+=[\]{};:'",.<>/?\\|`~-]{1,60}$/;

const normalizeHashtag = (value) => {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "";
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
};

const isValidHashtag = (value) => VALID_HASHTAG.test(String(value ?? "").trim());

const extractHashtags = (text) => {
  const matches = String(text ?? "").match(/#[^\s#]+/g) || [];
  return matches.map(normalizeHashtag);
};

const dedupeHashtags = (hashtags) => {
  const seen = new Set();
  const result = [];

  hashtags.forEach((raw) => {
    const tag = normalizeHashtag(raw);
    if (!tag) return;

    const key = tag.toLowerCase();
    if (seen.has(key)) return;

    seen.add(key);
    result.push(tag);
  });

  return result;
};

/**
 * Turns raw model output (hashtags, a caption, or a comma/space separated
 * list) into a validated, deduplicated hashtag array.
 */
const sanitizeHashtagOutput = (text, { max = 10 } = {}) => {
  const rawTags = String(text ?? "")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const candidates = rawTags.length > 0 ? rawTags : extractHashtags(text);
  const valid = [];
  const invalid = [];

  dedupeHashtags(candidates).forEach((tag) => {
    if (isValidHashtag(tag)) {
      valid.push(tag);
    } else {
      invalid.push(tag);
    }
  });

  const limit = Number.isFinite(max) && max > 0 ? max : 10;

  return {
    hashtags: valid.slice(0, limit),
    invalid,
    truncated: valid.length > limit,
  };
};

/**
 * Validates a piece of content against the company's hashtag rules and the
 * selected platform hashtag guidance. Returns human readable warnings.
 */
const validateContentHashtags = (
  content,
  { hashtagRules = {}, platforms = [] } = {}
) => {
  const warnings = [];
  const tags = extractHashtags(content);
  const unique = dedupeHashtags(tags);

  const invalid = unique.filter((tag) => !isValidHashtag(tag));
  if (invalid.length > 0) {
    warnings.push(`Malformed hashtags: ${invalid.join(", ")}`);
  }

  const maxCount = Number(hashtagRules.maxCount);

  if (Number.isFinite(maxCount) && maxCount >= 0 && unique.length > maxCount) {
    warnings.push(
      `Content uses ${unique.length} hashtags but the company maximum is ${maxCount}.`
    );
  }

  const banned = Array.isArray(hashtagRules.bannedTags)
    ? hashtagRules.bannedTags.map((tag) => normalizeHashtag(tag).toLowerCase())
    : [];
  const usedBanned = unique.filter((tag) =>
    banned.includes(tag.toLowerCase())
  );

  if (usedBanned.length > 0) {
    warnings.push(`Banned hashtags used: ${usedBanned.join(", ")}`);
  }

  const required = Array.isArray(hashtagRules.requiredTags)
    ? hashtagRules.requiredTags.map((tag) => normalizeHashtag(tag))
    : [];
  const lowerUsed = unique.map((tag) => tag.toLowerCase());
  const missingRequired = required.filter(
    (tag) => !lowerUsed.includes(tag.toLowerCase())
  );

  if (missingRequired.length > 0) {
    warnings.push(`Required hashtags missing: ${missingRequired.join(", ")}`);
  }

  const platformLimits = platforms
    .map((key) => ({ key, max: Number(PLATFORM_BY_KEY[key]?.hashtags?.max) }))
    .filter((entry) => Number.isFinite(entry.max));

  platformLimits.forEach((entry) => {
    if (unique.length > entry.max) {
      warnings.push(
        `${entry.key} recommends at most ${entry.max} hashtags; content has ${unique.length}.`
      );
    }
  });

  return warnings;
};

module.exports = {
  normalizeHashtag,
  isValidHashtag,
  extractHashtags,
  dedupeHashtags,
  sanitizeHashtagOutput,
  validateContentHashtags,
};
