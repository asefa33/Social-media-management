const axios = require("axios");
const BaseOAuthService = require("./baseOAuthService");
const SocialAccount = require("../../models/SocialAccount");
const { encryptToken } = require("../../utils/tokenEncryption");

const TWITTER_OAUTH_URL = "https://twitter.com/i/oauth2/authorize";
const TWITTER_TOKEN_URL = "https://api.twitter.com/2/oauth2/token";
const TWITTER_USER_URL = "https://api.twitter.com/2/users/me";

class TwitterOAuthService extends BaseOAuthService {
  /**
   * Get X (Twitter) authorization URL with PKCE
   */
  static async getAuthUrl(userId, companyId) {
    const state = await this.generateState("twitter", userId, companyId);
    const pkce = this.generatePKCE();

    // Store code verifier in state metadata
    await this.updateStateWithPKCE(state, pkce.codeVerifier);

    const params = {
      response_type: "code",
      client_id: process.env.X_CLIENT_ID,
      redirect_uri: process.env.X_REDIRECT_URI,
      scope: "tweet.read tweet.write users.read offline.access",
      state,
      code_challenge: pkce.codeChallenge,
      code_challenge_method: pkce.codeChallengeMethod,
    };

    return `${TWITTER_OAUTH_URL}?${this.buildQueryString(params)}`;
  }

  /**
   * Update state with PKCE code verifier
   */
  static async updateStateWithPKCE(state, codeVerifier) {
    const OAuthState = require("../../models/OAuthState");
    await OAuthState.findOneAndUpdate({ state }, { codeVerifier });
  }

  /**
   * Exchange authorization code for access token
   */
  static async exchangeCode(code, codeVerifier) {
    try {
      const params = new URLSearchParams({
        code,
        grant_type: "authorization_code",
        client_id: process.env.X_CLIENT_ID,
        redirect_uri: process.env.X_REDIRECT_URI,
        code_verifier: codeVerifier,
      });

      // Twitter requires Basic Auth with client_id as username and empty password
      const auth = Buffer.from(
        `${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET || ""}`
      ).toString("base64");

      const response = await axios.post(
        TWITTER_TOKEN_URL,
        params.toString(),
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Basic ${auth}`,
          },
        }
      );

      if (!response.data || !response.data.access_token) {
        throw new Error("Failed to obtain access token from X");
      }

      return {
        accessToken: response.data.access_token,
        refreshToken: response.data.refresh_token || null,
        expiresIn: response.data.expires_in || 7200, // Default 2 hours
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
   * Get X user information
   */
  static async getUserInfo(accessToken) {
    try {
      const url = TWITTER_USER_URL;
      const params = {
        "user.fields": "id,name,username,profile_image_url",
      };
      const headers = {
        Authorization: `Bearer ${accessToken}`,
      };

      const response = await axios.get(url, { params, headers });

      if (!response.data || !response.data.data) {
        throw new Error("Failed to get X user info");
      }

      const user = response.data.data;

      return {
        platformAccountId: user.id,
        accountName: user.name || "",
        username: user.username || "",
        profileImage: user.profile_image_url || "",
        accountType: "user",
      };
    } catch (error) {
      console.error("Error fetching X user info:", error.message);
      throw error;
    }
  }

  static async handleCallback(code, state) {
    const context = await this.validateState(state, "twitter");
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

    const scopes = tokenData.scope ? tokenData.scope.split(" ") : [];

    const account = await SocialAccount.findOneAndUpdate(
      {
        companyId,
        platform: "twitter",
        platformAccountId: accountData.platformAccountId,
      },
      {
        companyId,
        platform: "twitter",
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
      const params = new URLSearchParams({
        refresh_token: refreshToken,
        grant_type: "refresh_token",
        client_id: process.env.X_CLIENT_ID,
      });

      const auth = Buffer.from(
        `${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET || ""}`
      ).toString("base64");

      const response = await axios.post(
        TWITTER_TOKEN_URL,
        params.toString(),
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Basic ${auth}`,
          },
        }
      );

      if (!response.data || !response.data.access_token) {
        throw new Error("Failed to refresh X token");
      }

      return {
        accessToken: response.data.access_token,
        refreshToken: response.data.refresh_token || refreshToken,
        expiresIn: response.data.expires_in || 7200,
      };
    } catch (error) {
      if (error.response?.data) {
        throw new Error(this.parseOAuthError(error.response.data));
      }
      throw error;
    }
  }
}

module.exports = TwitterOAuthService;
