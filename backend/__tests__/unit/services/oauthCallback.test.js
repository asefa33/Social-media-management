const MetaOAuthService = require("../../../services/oauth/metaOAuthService");
const LinkedInOAuthService = require("../../../services/oauth/linkedinOAuthService");
const YouTubeOAuthService = require("../../../services/oauth/youtubeOAuthService");
const TikTokOAuthService = require("../../../services/oauth/tiktokOAuthService");
const TwitterOAuthService = require("../../../services/oauth/twitterOAuthService");

const context = {
  userId: "64b000000000000000000001",
  companyId: "64b000000000000000000002",
  codeVerifier: "verified-pkce-code",
};
const tokenData = { accessToken: "provider-access-token", refreshToken: "provider-refresh-token" };
const accountData = { platformAccountId: "provider-account", accountName: "Asefa" };
const savedAccount = { accountName: "Asefa" };

describe("OAuth callbacks preserve validated company context", () => {
  afterEach(() => jest.restoreAllMocks());

  test.each(["facebook", "instagram"])("saves %s accounts to the state company", async (platform) => {
    jest.spyOn(MetaOAuthService, "validateState").mockResolvedValue(context);
    jest.spyOn(MetaOAuthService, "exchangeCode").mockResolvedValue(tokenData);
    jest.spyOn(MetaOAuthService, "getLongLivedToken").mockResolvedValue(tokenData);
    jest.spyOn(MetaOAuthService, platform === "instagram" ? "getInstagramAccounts" : "getPages")
      .mockResolvedValue([accountData]);
    jest.spyOn(MetaOAuthService, "saveAccount").mockResolvedValue(savedAccount);

    const result = await MetaOAuthService.handleCallback("code", "state", platform);

    expect(MetaOAuthService.validateState).toHaveBeenCalledWith("state", platform);
    expect(MetaOAuthService.saveAccount).toHaveBeenCalledWith(
      context.companyId,
      context.userId,
      platform,
      expect.objectContaining(accountData)
    );
    expect(result).toMatchObject({ success: true, companyId: context.companyId });
  });

  test("saves LinkedIn accounts to the state company", async () => {
    jest.spyOn(LinkedInOAuthService, "validateState").mockResolvedValue(context);
    jest.spyOn(LinkedInOAuthService, "exchangeCode").mockResolvedValue(tokenData);
    jest.spyOn(LinkedInOAuthService, "getUserProfile").mockResolvedValue(accountData);
    jest.spyOn(LinkedInOAuthService, "getProfilePicture").mockResolvedValue("image-url");
    jest.spyOn(LinkedInOAuthService, "saveAccount").mockResolvedValue(savedAccount);

    const result = await LinkedInOAuthService.handleCallback("code", "state");

    expect(LinkedInOAuthService.saveAccount).toHaveBeenCalledWith(
      context.companyId,
      context.userId,
      expect.objectContaining({ ...accountData, profileImage: "image-url" }),
      tokenData
    );
    expect(result).toMatchObject({ success: true, companyId: context.companyId });
  });

  test("saves YouTube accounts to the state company", async () => {
    jest.spyOn(YouTubeOAuthService, "validateState").mockResolvedValue(context);
    jest.spyOn(YouTubeOAuthService, "exchangeCode").mockResolvedValue(tokenData);
    jest.spyOn(YouTubeOAuthService, "getChannelInfo").mockResolvedValue(accountData);
    jest.spyOn(YouTubeOAuthService, "saveAccount").mockResolvedValue(savedAccount);

    const result = await YouTubeOAuthService.handleCallback("code", "state");

    expect(YouTubeOAuthService.saveAccount).toHaveBeenCalledWith(
      context.companyId,
      context.userId,
      accountData,
      tokenData
    );
    expect(result).toMatchObject({ success: true, companyId: context.companyId });
  });

  test.each([
    ["TikTok", TikTokOAuthService],
    ["X/Twitter", TwitterOAuthService],
  ])("saves %s accounts to the state company using PKCE", async (_label, service) => {
    jest.spyOn(service, "validateState").mockResolvedValue(context);
    jest.spyOn(service, "exchangeCode").mockResolvedValue(tokenData);
    jest.spyOn(service, "getUserInfo").mockResolvedValue(accountData);
    jest.spyOn(service, "saveAccount").mockResolvedValue(savedAccount);

    const result = await service.handleCallback("code", "state");

    expect(service.exchangeCode).toHaveBeenCalledWith("code", context.codeVerifier);
    expect(service.saveAccount).toHaveBeenCalledWith(
      context.companyId,
      context.userId,
      accountData,
      tokenData
    );
    expect(result).toMatchObject({ success: true, companyId: context.companyId });
  });

  test("refuses a callback with invalid state without saving accounts", async () => {
    jest.spyOn(YouTubeOAuthService, "validateState").mockResolvedValue(null);
    const saveAccount = jest.spyOn(YouTubeOAuthService, "saveAccount");

    const result = await YouTubeOAuthService.handleCallback("code", "invalid-state");

    expect(result.success).toBe(false);
    expect(saveAccount).not.toHaveBeenCalled();
  });
});
