const multer = require("multer");

/**
 * Multer configuration for media uploads
 * Uses memory storage - files are processed in memory then saved via storageService
 */

// File size limits (in bytes)
const MAX_FILE_SIZE = {
  image: 10 * 1024 * 1024, // 10 MB
  video: 100 * 1024 * 1024, // 100 MB
  document: 25 * 1024 * 1024, // 25 MB
};

// Allowed MIME types
const ALLOWED_MIME_TYPES = {
  image: [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/webp",
    "image/svg+xml",
  ],
  video: [
    "video/mp4",
    "video/mpeg",
    "video/quicktime",
    "video/x-msvideo",
    "video/webm",
  ],
  document: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "text/csv",
  ],
};

/**
 * Get media type from MIME type
 */
function getMediaType(mimeType) {
  if (!mimeType) return "other";

  const type = mimeType.split("/")[0];

  if (ALLOWED_MIME_TYPES.image.includes(mimeType)) return "image";
  if (ALLOWED_MIME_TYPES.video.includes(mimeType)) return "video";
  if (ALLOWED_MIME_TYPES.document.includes(mimeType)) return "document";

  return "other";
}

/**
 * File filter function
 */
function fileFilter(req, file, cb) {
  const mediaType = getMediaType(file.mimetype);

  // Check if MIME type is allowed
  const allAllowedTypes = [
    ...ALLOWED_MIME_TYPES.image,
    ...ALLOWED_MIME_TYPES.video,
    ...ALLOWED_MIME_TYPES.document,
  ];

  if (!allAllowedTypes.includes(file.mimetype)) {
    return cb(
      new Error(
        `File type not allowed. Allowed types: images, videos, documents`
      ),
      false
    );
  }

  // Store mediaType in file object for later use
  file.mediaType = mediaType;

  cb(null, true);
}

/**
 * Multer configuration
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(...Object.values(MAX_FILE_SIZE)), // Use largest limit
  },
  fileFilter,
});

/**
 * Validate file size based on media type
 */
function validateFileSize(file) {
  const mediaType = getMediaType(file.mimetype);
  const maxSize = MAX_FILE_SIZE[mediaType] || MAX_FILE_SIZE.document;

  if (file.size > maxSize) {
    throw new Error(
      `File size exceeds limit for ${mediaType}. Maximum: ${(maxSize / (1024 * 1024)).toFixed(0)} MB`
    );
  }

  return true;
}

module.exports = {
  upload,
  validateFileSize,
  getMediaType,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE,
};
