const axios = require("axios");
const BaseOAuthService = require("./baseOAuthService");
const SocialAccount = require("../../models/SocialAccount");
const { encryptToken } = require("../../utils/tokenEncryption");

const LINKEDIN_OAUTH_URL = "https://www.linkedin.com/oauth/v2/authorization";
const LINKEDIN_TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
const LINKEDIN_API_URL = "https://api.linkedin.com/v2";

class LinkedInOAuthService extends BaseOAuthService {
  /**
   * Get LinkedIn authorization URL
   */
  static async getAuthUrl(userId, companyId) {
    const state = await this.generateState("linkedin", userId, companyId);

    const params = {
      response_type: "code",
      client_id: process.env.LINKEDIN_CLIENT_ID,
      redirect_uri: process.env.LINKEDIN_REDIRECT_URI,
      state,
      scope: "r_liteprofile w_member_social",
    };

    return `${LINKEDIN_OAUTH_URL}?${this.buildQueryString(params)}`;
  }

  /**
   * Exchange authorization code for access token
   */
  static async exchangeCode(code) {
    try {
      const params = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: process.env.LINKEDIN_CLIENT_ID,
        client_secret: process.env.LINKEDIN_CLIENT_SECRET,
        redirect_uri: process.env.LINKEDIN_REDIRECT_URI,
      });

      const response = await axios.post(LINKEDIN_TOKEN_URL, params.toString(), {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });

      if (!response.data || !response.data.access_token) {
        throw new Error("Failed to obtain access token from LinkedIn");
      }

      return {
        accessToken: response.data.access_token,
        expiresIn: response.data.expires_in || 5184000, // Default 60 days
        refreshToken: response.data.refresh_token || null,
      };
    } catch (error) {
      if (error.response?.data) {
        throw new Error(this.parseOAuthError(error.response.data));
      }
      throw error;
    }
  }

  /**
   * Get LinkedIn user profile
   */
  static async getUserProfile(accessToken) {
    try {
      const url = `${LINKEDIN_API_URL}/me`;
      const headers = {
        Authorization: `Bearer ${accessToken}`,
      };

      const response = await axios.get(url, { headers });

      if (!response.data) {
        throw new Error("Failed to get LinkedIn profile");
      }

      const profile = response.data;
      const firstName = profile.localizedFirstName || "";
      const lastName = profile.localizedLastName || "";

      return {
        platformAccountId: profile.id,
        accountName: `${firstName} ${lastName}`.trim(),
        username: "",
        profileImage: "",
        accountType: "member",
      };
    } catch (error) {
      console.error("Error fetching LinkedIn profile:", error.message);
      throw error;
    }
  }

  /**
   * Get profile picture
   */
  static async getProfilePicture(accessToken) {
    try {
      const url = `${LINKEDIN_API_URL}/me`;
      const params = {
        projection:
          "(id,profilePicture(displayImage~:playableStreams))",
      };
      const headers = {
        Authorization: `Bearer ${accessToken}`,
      };

      const response = await axios.get(url, { params, headers });

      const displayImage =
        response.data?.profilePicture?.["displayImage~"]?.elements;

      if (displayImage && displayImage.length > 0) {
        // Get the largest image
        const images = displayImage[0].identifiers;
        if (images && images.length > 0) {
          return images[0].identifier;
        }
      }

      return "";
    } catch (error) {
      console.error("Error fetching LinkedIn profile picture:", error.message);
      return "";
    }
  }

  static async handleCallback(code, state) {
    const context = await this.validateState(state, "linkedin");
    if (!context) return { success: false, message: "Invalid or expired authorization state" };

    const tokenData = await this.exchangeCode(code);
    const accountData = await this.getUserProfile(tokenData.accessToken);
    accountData.profileImage = await this.getProfilePicture(tokenData.accessToken);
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

    const account = await SocialAccount.findOneAndUpdate(
      {
        companyId,
        platform: "linkedin",
        platformAccountId: accountData.platformAccountId,
      },
      {
        companyId,
        platform: "linkedin",
        platformAccountId: accountData.platformAccountId,
        accountName: accountData.accountName,
        username: accountData.username,
        profileImage: accountData.profileImage,
        accountType: accountData.accountType,
        accessToken: encryptedToken,
        refreshToken: encryptedRefreshToken,
        tokenExpiresAt: expiresAt,
        grantedScopes: ["r_liteprofile", "w_member_social"],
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
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: process.env.LINKEDIN_CLIENT_ID,
        client_secret: process.env.LINKEDIN_CLIENT_SECRET,
      });

      const response = await axios.post(LINKEDIN_TOKEN_URL, params.toString(), {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });

      if (!response.data || !response.data.access_token) {
        throw new Error("Failed to refresh LinkedIn token");
      }

      return {
        accessToken: response.data.access_token,
        expiresIn: response.data.expires_in || 5184000,
        refreshToken: response.data.refresh_token || refreshToken,
      };
    } catch (error) {
      if (error.response?.data) {
        throw new Error(this.parseOAuthError(error.response.data));
      }
      throw error;
    }
  }
}

module.exports = LinkedInOAuthService;
