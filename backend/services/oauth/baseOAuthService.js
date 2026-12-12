const crypto = require("crypto");
const OAuthState = require("../../models/OAuthState");

// OAuth state expires in 10 minutes
const STATE_EXPIRY_MS = 10 * 60 * 1000;

/**
 * Base OAuth Service with common OAuth utilities
 */
class BaseOAuthService {
  /**
   * Generate a secure random OAuth state parameter
   * @param {string} platform - Platform name
   * @param {string} userId - User ID initiating OAuth
   * @param {string} companyId - Company ID for the connection
   * @param {object} metadata - Additional metadata to store
   * @returns {Promise<string>} - Generated state string
   */
  static async generateState(platform, userId, companyId, metadata = {}) {
    const state = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + STATE_EXPIRY_MS);

    await OAuthState.create({
      state,
      platform,
      userId,
      companyId,
      metadata,
      used: false,
      expiresAt,
    });

    return state;
  }

  /**
   * Validate and consume an OAuth state
   * @param {string} state - State parameter from OAuth callback
   * @param {string} platform - Expected platform
   * @returns {Promise<object|null>} - State data if valid, null otherwise
   */
  static async validateState(state, platform) {
    if (!state || typeof state !== "string") {
      return null;
    }

    try {
      const stateDoc = await OAuthState.findOne({
        state,
        platform,
        used: false,
        expiresAt: { $gt: new Date() },
      });

      if (!stateDoc) {
        return null;
      }

      // Mark as used to prevent replay
      stateDoc.used = true;
      await stateDoc.save();

      return {
        userId: stateDoc.userId.toString(),
        companyId: stateDoc.companyId.toString(),
        codeVerifier: stateDoc.codeVerifier,
        metadata: stateDoc.metadata || {},
      };
    } catch (error) {
      console.error("State validation error:", error.message);
      return null;
    }
  }

  /**
   * Generate PKCE code verifier and challenge
   * @returns {object} - { codeVerifier, codeChallenge, codeChallengeMethod }
   */
  static generatePKCE() {
    const codeVerifier = crypto.randomBytes(32).toString("base64url");

    const codeChallenge = crypto
      .createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");

    return {
      codeVerifier,
      codeChallenge,
      codeChallengeMethod: "S256",
    };
  }

  /**
   * Build query string from parameters
   * @param {object} params - Query parameters
   * @returns {string} - URL-encoded query string
   */
  static buildQueryString(params) {
    return Object.entries(params)
      .filter(([_, value]) => value !== undefined && value !== null)
      .map(
        ([key, value]) =>
          `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
      )
      .join("&");
  }

  /**
   * Parse error from OAuth provider response
   * @param {object} data - Response data
   * @returns {string} - Error message
   */
  static parseOAuthError(data) {
    if (data.error_description) {
      return data.error_description;
    }

    if (data.error) {
      return typeof data.error === "string" ? data.error : JSON.stringify(data.error);
    }

    if (data.message) {
      return data.message;
    }

    return "Unknown OAuth error";
  }

  /**
   * Check if token is expired or expiring soon
   * @param {Date} expiresAt - Token expiration date
   * @param {number} bufferMs - Buffer time in milliseconds (default 5 minutes)
   * @returns {boolean} - True if expired or expiring soon
   */
  static isTokenExpired(expiresAt, bufferMs = 5 * 60 * 1000) {
    if (!expiresAt) {
      return false;
    }

    const expiryTime = new Date(expiresAt).getTime();
    const now = Date.now();

    return expiryTime <= now + bufferMs;
  }
}

module.exports = BaseOAuthService;
