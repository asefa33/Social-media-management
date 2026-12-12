const { publishPostToTelegram } = require("../telegram/telegramPublisher");
const { publishPostToFacebook } = require("../facebook/facebookPublisher");
const { publishPostToInstagram } = require("../instagram/instagramPublisher");
const { publishPostToLinkedIn } = require("../linkedin/linkedinPublisher");
const { publishPostToTwitter } = require("../twitter/twitterPublisher");
const { publishPostToYouTube } = require("../youtube/youtubePublisher");
const { publishPostToTikTok } = require("../tiktok/tiktokPublisher");

const PUBLISHERS = Object.freeze({
  telegram: publishPostToTelegram,
  facebook: publishPostToFacebook,
  instagram: publishPostToInstagram,
  linkedin: publishPostToLinkedIn,
  twitter: publishPostToTwitter,
  youtube: publishPostToYouTube,
  tiktok: publishPostToTikTok,
});

const SUPPORTED_PLATFORMS = Object.freeze(Object.keys(PUBLISHERS));

const PLATFORM_LABELS = Object.freeze({
  telegram: "Telegram",
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  twitter: "X (Twitter)",
  youtube: "YouTube",
  tiktok: "TikTok",
});

const normalizePlatform = (value) =>
  String(value ?? "").trim().toLowerCase();

const isSupportedPlatform = (value) =>
  SUPPORTED_PLATFORMS.includes(normalizePlatform(value));

const getPlatformLabel = (value) =>
  PLATFORM_LABELS[normalizePlatform(value)] || "the selected platform";

const resolvePublisher = (value) => PUBLISHERS[normalizePlatform(value)] || null;

// A post stores its scheduling target explicitly. Legacy scheduled posts fall
// back to their first configured platform, then to Telegram.
const resolvePostPlatform = (post) => {
  if (!post) return "";

  const explicit = normalizePlatform(post.schedulePlatform);
  if (explicit) return explicit;

  const single = normalizePlatform(post.platform);
  if (single) return single;

  if (Array.isArray(post.platforms)) {
    const first = post.platforms.map(normalizePlatform).find(Boolean);
    if (first) return first;
  }

  return "telegram";
};

module.exports = {
  PUBLISHERS,
  SUPPORTED_PLATFORMS,
  PLATFORM_LABELS,
  normalizePlatform,
  isSupportedPlatform,
  getPlatformLabel,
  resolvePublisher,
  resolvePostPlatform,
};
