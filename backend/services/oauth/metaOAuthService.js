const axios = require("axios");
const BaseOAuthService = require("./baseOAuthService");
const SocialAccount = require("../../models/SocialAccount");
const { encryptToken, decryptToken } = require("../../utils/tokenEncryption");

const META_OAUTH_URL = "https://www.facebook.com/v18.0/dialog/oauth";
const META_TOKEN_URL = "https://graph.facebook.com/v18.0/oauth/access_token";
const META_GRAPH_URL = "https://graph.facebook.com/v18.0";

class MetaOAuthService extends BaseOAuthService {
  /**
   * Get Facebook/Instagram authorization URL
   */
  static async getAuthUrl(userId, companyId, platform = "facebook") {
    const state = await this.generateState(platform, userId, companyId);

    const params = {
      client_id: process.env.META_APP_ID,
      redirect_uri: process.env.META_REDIRECT_URI,
      state,
      scope: this.getScopes(platform),
      response_type: "code",
    };

    return `${META_OAUTH_URL}?${this.buildQueryString(params)}`;
  }

  /**
   * Get required scopes for platform
   */
  static getScopes(platform) {
    if (platform === "instagram") {
      return "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement";
    }
    return "pages_show_list,pages_read_engagement,pages_manage_posts";
  }

  /**
   * Exchange authorization code for access token
   */
  static async exchangeCode(code) {
    try {
      const params = {
        client_id: process.env.META_APP_ID,
        client_secret: process.env.META_APP_SECRET,
        redirect_uri: process.env.META_REDIRECT_URI,
        code,
      };

      const response = await axios.get(META_TOKEN_URL, { params });

      if (!response.data || !response.data.access_token) {
        throw new Error("Failed to obtain access token from Meta");
      }

      return {
        accessToken: response.data.access_token,
        expiresIn: response.data.expires_in || 5184000, // Default 60 days
      };
    } catch (error) {
      if (error.response?.data) {
        throw new Error(this.parseOAuthError(error.response.data));
      }
      throw error;
    }
  }

  /**
   * Get long-lived token (Facebook pages have permanent tokens)
   */
  static async getLongLivedToken(shortLivedToken) {
    try {
      const params = {
        grant_type: "fb_exchange_token",
        client_id: process.env.META_APP_ID,
        client_secret: process.env.META_APP_SECRET,
        fb_exchange_token: shortLivedToken,
      };

      const response = await axios.get(META_TOKEN_URL, { params });

      return {
        accessToken: response.data.access_token,
        expiresIn: response.data.expires_in || 5184000,
      };
    } catch (error) {
      if (error.response?.data) {
        throw new Error(this.parseOAuthError(error.response.data));
      }
      throw error;
    }
  }

  /**
   * Get user's Facebook pages
   */
  static async getPages(accessToken) {
    try {
      const url = `${META_GRAPH_URL}/me/accounts`;
      const params = {
        access_token: accessToken,
        fields: "id,name,access_token,picture",
      };

      const response = await axios.get(url, { params });

      if (!response.data || !response.data.data) {
        return [];
      }

      return response.data.data.map((page) => ({
        platformAccountId: page.id,
        accountName: page.name,
        profileImage: page.picture?.data?.url || "",
        accessToken: page.access_token, // Page-specific token
        accountType: "page",
      }));
    } catch (error) {
      console.error("Error fetching Facebook pages:", error.message);
      return [];
    }
  }

  /**
   * Get Instagram Business Accounts connected to pages
   */
  static async getInstagramAccounts(accessToken) {
    try {
      // First get pages
      const pages = await this.getPages(accessToken);
      const instagramAccounts = [];

      for (const page of pages) {
        try {
          const url = `${META_GRAPH_URL}/${page.platformAccountId}`;
          const params = {
            access_token: page.accessToken,
            fields:
              "instagram_business_account{id,name,username,profile_picture_url}",
          };

          const response = await axios.get(url, { params });

          if (response.data?.instagram_business_account) {
            const ig = response.data.instagram_business_account;
            instagramAccounts.push({
              platformAccountId: ig.id,
              accountName: ig.name || ig.username,
              username: ig.username,
              profileImage: ig.profile_picture_url || "",
              accessToken: page.accessToken, // Use page token
              accountType: "business",
              metadata: {
                linkedPageId: page.platformAccountId,
                linkedPageName: page.accountName,
              },
            });
          }
        } catch (error) {
          // Page doesn't have Instagram account - skip
          continue;
        }
      }

      return instagramAccounts;
    } catch (error) {
      console.error("Error fetching Instagram accounts:", error.message);
      return [];
    }
  }

  static async handleCallback(code, state, platform) {
    const context = await this.validateState(state, platform);
    if (!context) return { success: false, message: "Invalid or expired authorization state" };

    const shortLivedToken = await this.exchangeCode(code);
    const tokenData = await this.getLongLivedToken(shortLivedToken.accessToken);
    const accounts = platform === "instagram"
      ? await this.getInstagramAccounts(tokenData.accessToken)
      : await this.getPages(tokenData.accessToken);

    if (!accounts.length) {
      return {
        success: false,
        message: `No ${platform === "instagram" ? "Instagram business" : "Facebook page"} accounts were available to connect`,
      };
    }

    const savedAccounts = await Promise.all(accounts.map((account) =>
      this.saveAccount(context.companyId, context.userId, platform, {
        ...account,
        expiresIn: tokenData.expiresIn,
      })
    ));

    return {
      success: true,
      accountName: savedAccounts.map((account) => account.accountName).filter(Boolean).join(", "),
      companyId: context.companyId,
    };
  }

  /**
   * Save connected account
   */
  static async saveAccount(companyId, userId, platform, accountData) {
    const encryptedToken = encryptToken(accountData.accessToken);

    const expiresAt = accountData.expiresIn
      ? new Date(Date.now() + accountData.expiresIn * 1000)
      : null;

    const account = await SocialAccount.findOneAndUpdate(
      {
        companyId,
        platform,
        platformAccountId: accountData.platformAccountId,
      },
      {
        companyId,
        platform,
        platformAccountId: accountData.platformAccountId,
        accountName: accountData.accountName,
        username: accountData.username || "",
        profileImage: accountData.profileImage || "",
        accountType: accountData.accountType || "",
        accessToken: encryptedToken,
        tokenExpiresAt: expiresAt,
        grantedScopes: [],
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
   * Verify page access token is still valid
   */
  static async verifyToken(accessToken) {
    try {
      const url = `${META_GRAPH_URL}/me`;
      const params = { access_token: accessToken };

      await axios.get(url, { params });
      return true;
    } catch (error) {
      return false;
    }
  }
}

module.exports = MetaOAuthService;
