const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;
const SALT_LENGTH = 64;

/**
 * Get encryption key from environment with validation
 */
function getEncryptionKey() {
  const key = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY;

  if (!key || key.length < 32) {
    throw new Error(
      "SOCIAL_TOKEN_ENCRYPTION_KEY must be set and at least 32 characters"
    );
  }

  // Derive a 32-byte key using PBKDF2
  return crypto.pbkdf2Sync(key, "social-accounts-salt", 100000, 32, "sha256");
}

/**
 * Encrypt a token value
 * @param {string} plaintext - The token to encrypt
 * @returns {string} - Encrypted token with IV and auth tag
 */
function encryptToken(plaintext) {
  if (!plaintext || typeof plaintext !== "string") {
    throw new Error("Token value must be a non-empty string");
  }

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  // Format: iv:authTag:encrypted
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
}

/**
 * Decrypt a token value
 * @param {string} encryptedToken - The encrypted token string
 * @returns {string} - Decrypted plaintext token
 */
function decryptToken(encryptedToken) {
  if (!encryptedToken || typeof encryptedToken !== "string") {
    throw new Error("Encrypted token must be a non-empty string");
  }

  const parts = encryptedToken.split(":");

  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token format");
  }

  const [ivHex, authTagHex, encrypted] = parts;

  const key = getEncryptionKey();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}

/**
 * Securely compare two tokens using timing-safe comparison
 * @param {string} a - First token
 * @param {string} b - Second token
 * @returns {boolean} - True if tokens match
 */
function compareTokens(a, b) {
  try {
    if (!a || !b || typeof a !== "string" || typeof b !== "string") {
      return false;
    }

    if (a.length !== b.length) {
      return false;
    }

    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}

module.exports = {
  encryptToken,
  decryptToken,
  compareTokens,
};
