const axios = require("axios");
const BaseOAuthService = require("./baseOAuthService");
const SocialAccount = require("../../models/SocialAccount");
const { encryptToken } = require("../../utils/tokenEncryption");

const TIKTOK_OAUTH_URL = "https://www.tiktok.com/v2/auth/authorize";
const TIKTOK_TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/";
const TIKTOK_USER_URL = "https://open.tiktokapis.com/v2/user/info/";

class TikTokOAuthService extends BaseOAuthService {
  /**
   * Get TikTok authorization URL
   */
  static async getAuthUrl(userId, companyId) {
    const state = await this.generateState("tiktok", userId, companyId);
    const pkce = this.generatePKCE();

    // Store code verifier in state metadata
    await this.updateStateWithPKCE(state, pkce.codeVerifier);

    const params = {
      client_key: process.env.TIKTOK_CLIENT_KEY,
      scope: "user.info.basic,video.publish",
      response_type: "code",
      redirect_uri: process.env.TIKTOK_REDIRECT_URI,
      state,
      code_challenge: pkce.codeChallenge,
      code_challenge_method: pkce.codeChallengeMethod,
    };

    return `${TIKTOK_OAUTH_URL}?${this.buildQueryString(params)}`;
  }

  /**
   * Update state with PKCE code verifier
   */
  static async updateStateWithPKCE(state, codeVerifier) {
    const OAuthState = require("../../models/OAuthState");
    await OAuthState.findOneAndUpdate(
      { state },
      { codeVerifier }
    );
  }

  /**
   * Exchange authorization code for access token
   */
  static async exchangeCode(code, codeVerifier) {
    try {
      const data = {
        client_key: process.env.TIKTOK_CLIENT_KEY,
        client_secret: process.env.TIKTOK_CLIENT_SECRET,
        code,
        grant_type: "authorization_code",
        redirect_uri: process.env.TIKTOK_REDIRECT_URI,
        code_verifier: codeVerifier,
      };

      const response = await axios.post(TIKTOK_TOKEN_URL, data, {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });

      if (
        !response.data ||
        response.data.error ||
        !response.data.data?.access_token
      ) {
        throw new Error(
          response.data?.error_description ||
            response.data?.message ||
            "Failed to obtain access token from TikTok"
        );
      }

      const tokenData = response.data.data;

      return {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || null,
        expiresIn: tokenData.expires_in || 86400, // Default 24 hours
        scope: tokenData.scope || "",
        openId: tokenData.open_id,
      };
    } catch (error) {
      if (error.response?.data) {
        throw new Error(this.parseOAuthError(error.response.data));
      }
      throw error;
    }
  }

  /**
   * Get TikTok user information
   */
  static async getUserInfo(accessToken) {
    try {
      const url = TIKTOK_USER_URL;
      const params = {
        fields: "open_id,union_id,avatar_url,display_name,username",
      };
      const headers = {
        Authorization: `Bearer ${accessToken}`,
      };

      const response = await axios.get(url, { params, headers });

      if (!response.data || response.data.error || !response.data.data?.user) {
        throw new Error("Failed to get TikTok user info");
      }

      const user = response.data.data.user;

      return {
        platformAccountId: user.open_id,
        accountName: user.display_name || "",
        username: user.username || "",
        profileImage: user.avatar_url || "",
        accountType: "user",
        metadata: {
          unionId: user.union_id || "",
        },
      };
    } catch (error) {
      console.error("Error fetching TikTok user info:", error.message);
      throw error;
    }
  }

  static async handleCallback(code, state) {
    const context = await this.validateState(state, "tiktok");
    if (!context) return { success: false, message: "Invalid or expired authorization state" };
    if (!context.codeVerifier) {
      return { success: false, message: "Authorization verification failed. Please try again." };
    }

    const tokenData = await this.exchangeCode(code, context.codeVerifier);
    const accountData = await this.getUserInfo(tokenData.accessToken);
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

    const scopes = tokenData.scope ? tokenData.scope.split(",") : [];

    const account = await SocialAccount.findOneAndUpdate(
      {
        companyId,
        platform: "tiktok",
        platformAccountId: accountData.platformAccountId,
      },
      {
        companyId,
        platform: "tiktok",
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
      const data = {
        client_key: process.env.TIKTOK_CLIENT_KEY,
        client_secret: process.env.TIKTOK_CLIENT_SECRET,
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      };

      const response = await axios.post(TIKTOK_TOKEN_URL, data, {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });

      if (!response.data || response.data.error || !response.data.data?.access_token) {
        throw new Error("Failed to refresh TikTok token");
      }

      const tokenData = response.data.data;

      return {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || refreshToken,
        expiresIn: tokenData.expires_in || 86400,
      };
    } catch (error) {
      if (error.response?.data) {
        throw new Error(this.parseOAuthError(error.response.data));
      }
      throw error;
    }
  }
}

module.exports = TikTokOAuthService;
