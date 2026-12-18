jest.mock("../../../models/OAuthState", () => ({
  create: jest.fn().mockResolvedValue({}),
  findOneAndUpdate: jest.fn().mockResolvedValue({}),
}));

const OAuthState = require("../../../models/OAuthState");
const MetaOAuthService = require("../../../services/oauth/metaOAuthService");
const LinkedInOAuthService = require("../../../services/oauth/linkedinOAuthService");
const YouTubeOAuthService = require("../../../services/oauth/youtubeOAuthService");
const TikTokOAuthService = require("../../../services/oauth/tiktokOAuthService");
const TwitterOAuthService = require("../../../services/oauth/twitterOAuthService");

const userId = "64b000000000000000000001";
const companyId = "64b000000000000000000002";

describe("OAuth authorization URL context", () => {
  beforeAll(() => {
    Object.assign(process.env, {
      META_APP_ID: "meta-client",
      META_REDIRECT_URI: "http://localhost:5000/api/social-accounts/facebook/callback",
      LINKEDIN_CLIENT_ID: "linkedin-client",
      LINKEDIN_REDIRECT_URI: "http://localhost:5000/api/social-accounts/linkedin/callback",
      GOOGLE_CLIENT_ID: "google-client",
      GOOGLE_REDIRECT_URI: "http://localhost:5000/api/social-accounts/youtube/callback",
      TIKTOK_CLIENT_KEY: "tiktok-client",
      TIKTOK_REDIRECT_URI: "http://localhost:5000/api/social-accounts/tiktok/callback",
      X_CLIENT_ID: "x-client",
      X_REDIRECT_URI: "http://localhost:5000/api/social-accounts/twitter/callback",
    });
  });

  beforeEach(() => jest.clearAllMocks());

  test.each([
    ["facebook", MetaOAuthService, "https://www.facebook.com/v18.0/dialog/oauth", "facebook"],
    ["instagram", MetaOAuthService, "https://www.facebook.com/v18.0/dialog/oauth", "instagram"],
    ["linkedin", LinkedInOAuthService, "https://www.linkedin.com/oauth/v2/authorization", null],
    ["youtube", YouTubeOAuthService, "https://accounts.google.com/o/oauth2/v2/auth", null],
    ["tiktok", TikTokOAuthService, "https://www.tiktok.com/v2/auth/authorize", null],
    ["twitter", TwitterOAuthService, "https://twitter.com/i/oauth2/authorize", null],
  ])("creates the %s URL with the user and company in OAuth state", async (platform, service, expectedUrl, metaPlatform) => {
    const url = await service.getAuthUrl(userId, companyId, metaPlatform);
    const parsed = new URL(url);
    const storedState = OAuthState.create.mock.calls[0][0];

    expect(`${parsed.origin}${parsed.pathname}`).toBe(expectedUrl);
    expect(parsed.searchParams.get("state")).toBe(storedState.state);
    expect(storedState).toMatchObject({ userId, companyId, platform });
    expect(storedState.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });
});
