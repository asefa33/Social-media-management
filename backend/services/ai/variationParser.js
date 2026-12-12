"use strict";

// The prompt asks the model to separate variations with lines like
// "=== VARIATION 1 ===". Parsing is defensive: models occasionally wrap the
// marker in markdown or vary spacing.
const VARIATION_MARKER = /^\s*(?:#{1,6}\s*)?={2,}\s*VARIATION\s+\d+\s*={2,}\s*$/gim;

const stripFences = (value) =>
  String(value ?? "")
    .replace(/^\s*```[a-z]*\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

/**
 * Splits model output into `count` variations. Falls back to the whole text
 * when markers are missing so a partial response is never discarded.
 */
const parseVariationResponse = (text, count = 1) => {
  const raw = String(text ?? "").trim();
  const expected = Math.max(1, Number.parseInt(count, 10) || 1);

  if (!raw) return [];

  const parts = raw
    .split(VARIATION_MARKER)
    .map(stripFences)
    .filter(Boolean);

  if (expected === 1) {
    return [stripFences(raw.replace(VARIATION_MARKER, "").trim())];
  }

  if (parts.length > 1) {
    return parts.slice(0, expected);
  }

  return [stripFences(raw)];
};

module.exports = { parseVariationResponse };
