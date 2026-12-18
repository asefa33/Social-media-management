const axios = require("axios");
const BaseOAuthService = require("./baseOAuthService");
const SocialAccount = require("../../models/SocialAccount");
const { encryptToken } = require("../../utils/tokenEncryption");

const GOOGLE_OAUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const YOUTUBE_API_URL = "https://www.googleapis.com/youtube/v3";

class YouTubeOAuthService extends BaseOAuthService {
  /**
   * Get YouTube/Google authorization URL
   */
  static async getAuthUrl(userId, companyId) {
    const state = await this.generateState("youtube", userId, companyId);

    const params = {
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.upload",
      access_type: "offline", // Request refresh token
      prompt: "consent", // Force consent to get refresh token
      state,
    };

    return `${GOOGLE_OAUTH_URL}?${this.buildQueryString(params)}`;
  }

  /**
   * Exchange authorization code for access token
   */
  static async exchangeCode(code) {
    try {
      const params = {
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: process.env.GOOGLE_REDIRECT_URI,
        grant_type: "authorization_code",
      };

      const response = await axios.post(GOOGLE_TOKEN_URL, params, {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });

      if (!response.data || !response.data.access_token) {
        throw new Error("Failed to obtain access token from Google");
      }

      return {
        accessToken: response.data.access_token,
        refreshToken: response.data.refresh_token || null,
        expiresIn: response.data.expires_in || 3600,
        scope: response.data.scope || "",
      };
    } catch (error) {
      if (error.response?.data) {
        throw new Error(this.parseOAuthError(error.response.data));
      }
      throw error;
    }
  }

  /**
   * Get YouTube channel information
   */
  static async getChannelInfo(accessToken) {
    try {
      const url = `${YOUTUBE_API_URL}/channels`;
      const params = {
        part: "snippet,contentDetails,statistics",
        mine: true,
      };
      const headers = {
        Authorization: `Bearer ${accessToken}`,
      };

      const response = await axios.get(url, { params, headers });

      if (!response.data || !response.data.items || response.data.items.length === 0) {
        throw new Error("No YouTube channel found for this account");
      }

      const channel = response.data.items[0];
      const snippet = channel.snippet || {};
      const statistics = channel.statistics || {};

      return {
        platformAccountId: channel.id,
        accountName: snippet.title || "",
        username: snippet.customUrl || "",
        profileImage: snippet.thumbnails?.default?.url || "",
        accountType: "channel",
        metadata: {
          description: snippet.description || "",
          publishedAt: snippet.publishedAt,
          subscriberCount: statistics.subscriberCount || "0",
          videoCount: statistics.videoCount || "0",
          viewCount: statistics.viewCount || "0",
        },
      };
    } catch (error) {
      console.error("Error fetching YouTube channel:", error.message);
      throw error;
    }
  }

  static async handleCallback(code, state) {
    const context = await this.validateState(state, "youtube");
    if (!context) return { success: false, message: "Invalid or expired authorization state" };

    const tokenData = await this.exchangeCode(code);
    const accountData = await this.getChannelInfo(tokenData.accessToken);
    const account = await this.saveAccount(
      context.companyId,
      context.userId,
      accountData,
      tokenData
    );

    return {
      success: true,
      accountName: account.accountName,
      companyId: context.companyId,
    };
  }

  /**
   * Save connected account
   */
  static async saveAccount(companyId, userId, accountData, tokenData) {
    const encryptedToken = encryptToken(tokenData.accessToken);
    const encryptedRefreshToken = tokenData.refreshToken
      ? encryptToken(tokenData.refreshToken)
      : "";

    const expiresAt = tokenData.expiresIn
      ? new Date(Date.now() + tokenData.expiresIn * 1000)
      : null;

    const scopes = tokenData.scope
      ? tokenData.scope.split(" ")
      : [];

    const account = await SocialAccount.findOneAndUpdate(
      {
        companyId,
        platform: "youtube",
        platformAccountId: accountData.platformAccountId,
      },
      {
        companyId,
        platform: "youtube",
        platformAccountId: accountData.platformAccountId,
        accountName: accountData.accountName,
        username: accountData.username,
        profileImage: accountData.profileImage,
        accountType: accountData.accountType,
        accessToken: encryptedToken,
        refreshToken: encryptedRefreshToken,
        tokenExpiresAt: expiresAt,
        grantedScopes: scopes,
        status: "connected",
        connectedBy: userId,
        connectedAt: new Date(),
        lastVerifiedAt: new Date(),
        metadata: accountData.metadata || {},
      },
      { upsert: true, new: true, runValidators: true }
    );

    return account;
  }

  /**
   * Refresh access token
   */
  static async refreshToken(refreshToken) {
    try {
      const params = {
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      };

      const response = await axios.post(GOOGLE_TOKEN_URL, params, {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });

      if (!response.data || !response.data.access_token) {
        throw new Error("Failed to refresh Google token");
      }

      return {
        accessToken: response.data.access_token,
        expiresIn: response.data.expires_in || 3600,
        // Google doesn't return new refresh token on refresh
        refreshToken: refreshToken,
      };
    } catch (error) {
      if (error.response?.data) {
        throw new Error(this.parseOAuthError(error.response.data));
      }
      throw error;
    }
  }
}

module.exports = YouTubeOAuthService;
