process.env.JWT_SECRET = "test-admin-dashboard-secret";
process.env.SECURITY_HMAC_SECRET = "test-admin-dashboard-hmac";

const express = require("express");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const generateToken = require("../../utils/generateToken");
const User = require("../../models/User");
const Company = require("../../models/Company");
const CompanyMember = require("../../models/CompanyMember");
const SocialAccount = require("../../models/SocialAccount");
const TelegramConnection = require("../../models/TelegramConnection");
const AuditLog = require("../../models/AuditLog");
const adminRoutes = require("../../routes/adminRoutes");
const telegramRoutes = require("../../routes/telegramRoutes");

jest.setTimeout(60000);

const app = express();
app.use(express.json());
app.use("/api/admin", adminRoutes);
app.use("/api/companies", telegramRoutes);
app.use((req, res) =>
  res.status(404).json({ success: false, message: "Not found" })
);

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe("admin dashboard endpoints", () => {
  let mongod;
  let admin;
  let owner;
  let companyA;
  let companyB;
  let deletedCompany;
  let accountA;
  let accountB;
  let tokens;
  let companiesCreatedByCreateFlow = [];

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri(), {
      runtimeAdapters: { os: require("os") },
    });

    admin = await User.create({
      name: "Admin User",
      email: "admin@example.com",
      password: "password123",
      role: "admin",
    });

    owner = await User.create({
      name: "Owner User",
      email: "owner@example.com",
      password: "password123",
      role: "user",
    });

    companyA = await Company.create({
      name: "Alpha Media",
      slug: "alpha-media",
      ownerUserId: owner._id,
      status: "active",
    });

    companyB = await Company.create({
      name: "Beta Media",
      slug: "beta-media",
      ownerUserId: owner._id,
      status: "suspended",
    });

    deletedCompany = await Company.create({
      name: "Deleted Media",
      slug: "deleted-media",
      ownerUserId: owner._id,
      status: "active",
      deletedAt: new Date(),
    });

    await CompanyMember.create({
      companyId: companyA._id,
      userId: owner._id,
      role: "owner",
    });

    accountA = await SocialAccount.create({
      companyId: companyA._id,
      platform: "facebook",
      platformAccountId: "fb-1",
      accountName: "Alpha Facebook",
      accessToken: "secret-access-a",
      refreshToken: "secret-refresh-a",
      status: "connected",
      connectedBy: owner._id,
      tokenExpiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    });

    accountB = await SocialAccount.create({
      companyId: companyB._id,
      platform: "linkedin",
      platformAccountId: "li-1",
      accountName: "Beta LinkedIn",
      accessToken: "secret-access-b",
      status: "connected",
      connectedBy: owner._id,
      tokenExpiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });

    await TelegramConnection.create({
      companyId: companyA._id,
      channelId: "tg-alpha-1",
      channelTitle: "Alpha Channel",
      channelUsername: "alpha_channel",
      botUsername: "alpha_publisher_bot",
      status: "connected",
      connectedAt: new Date(),
      connectedBy: owner._id,
    });

    await AuditLog.create({
      actorUserId: admin._id,
      action: "admin.company.created",
      resourceType: "company",
      resourceId: String(companyA._id),
      companyId: companyA._id,
      outcome: "success",
      expiresAt: new Date(Date.now() + 86400000),
    });

    await AuditLog.create({
      actorUserId: admin._id,
      action: "admin.company.status_changed",
      resourceType: "company",
      resourceId: String(companyB._id),
      companyId: companyB._id,
      outcome: "success",
      expiresAt: new Date(Date.now() + 86400000),
    });

    tokens = {
      admin: generateToken(admin),
      owner: generateToken(owner),
    };
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  afterEach(async () => {
    if (!companiesCreatedByCreateFlow.length) return;
    await CompanyMember.deleteMany({
      companyId: { $in: companiesCreatedByCreateFlow },
    });
    await AuditLog.deleteMany({
      resourceId: { $in: companiesCreatedByCreateFlow.map(String) },
    });
    await SocialAccount.deleteMany({
      companyId: { $in: companiesCreatedByCreateFlow },
    });
    await Company.deleteMany({ _id: { $in: companiesCreatedByCreateFlow } });
    companiesCreatedByCreateFlow = [];
  });

  it("rejects unauthenticated and non-admin access to admin APIs", async () => {
    await request(app).get("/api/admin/overview").expect(401);

    await request(app)
      .get("/api/admin/overview")
      .set(auth(tokens.owner))
      .expect(403);

    await request(app)
      .get("/api/admin/social-accounts")
      .set(auth(tokens.owner))
      .expect(403);

    await request(app)
      .get("/api/admin/activity-logs")
      .set(auth(tokens.owner))
      .expect(403);

    await request(app)
      .patch(`/api/admin/companies/${companyA._id}`)
      .set(auth(tokens.owner))
      .send({ ownerUserId: String(owner._id) })
      .expect(403);

    await request(app)
      .post("/api/admin/companies")
      .send({ name: "Unauthorized Company" })
      .expect(401);

    await request(app)
      .post("/api/admin/companies")
      .set(auth(tokens.owner))
      .send({ name: "Unauthorized Company" })
      .expect(403);
  });

  it("creates a company once, assigns its owner, and opens its details", async () => {
    const payload = {
      name: "Workflow Company",
      description: "Created by the admin dashboard flow",
      industry: "Media",
      website: "https://workflow.example",
      contactEmail: "workflow@example.com",
      // This client-supplied value must be ignored in favor of req.user.
      ownerUserId: String(owner._id),
      createRequestId: "admin-create-workflow-request-001",
    };

    const created = await request(app)
      .post("/api/admin/companies")
      .set(auth(tokens.admin))
      .send(payload)
      .expect(201);

    expect(created.body.success).toBe(true);
    expect(created.body.data.company.name).toBe(payload.name);
    expect(created.body.data.company.slug).toBe("workflow-company");
    expect(created.body.data.company.status).toBe("active");
    expect(created.body.data.company.creationRequestId).toBeUndefined();
    expect(created.body.data.owner.email).toBe(admin.email);

    const companyId = created.body.data.company._id;
    companiesCreatedByCreateFlow.push(companyId);
    const [storedCompany, membership] = await Promise.all([
      Company.findById(companyId).select("+creationRequestId").lean(),
      CompanyMember.findOne({ companyId, userId: admin._id }).lean(),
    ]);
    expect(storedCompany.creationRequestId).toBe(payload.createRequestId);
    expect(String(storedCompany.ownerUserId)).toBe(String(admin._id));
    expect(membership).toMatchObject({ role: "owner", status: "active" });
    expect(String(membership.userId)).toBe(String(admin._id));

    const replay = await request(app)
      .post("/api/admin/companies")
      .set(auth(tokens.admin))
      .send(payload)
      .expect(200);
    expect(replay.body.data.company._id).toBe(companyId);
    expect(await Company.countDocuments({ creationRequestId: payload.createRequestId })).toBe(1);

    const connectedAccount = await SocialAccount.create({
      companyId,
      platform: "facebook",
      platformAccountId: "owner-transfer-page",
      accountName: "Owner Transfer Page",
      accessToken: "test-token",
      connectedBy: admin._id,
      status: "connected",
    });

    await request(app)
      .patch(`/api/admin/companies/${companyId}`)
      .set(auth(tokens.admin))
      .send({ ownerUserId: String(owner._id) })
      .expect(200);

    const [reassignedCompany, previousOwnerMembership, newOwnerMembership] =
      await Promise.all([
        Company.findById(companyId).lean(),
        CompanyMember.findOne({ companyId, userId: admin._id }).lean(),
        CompanyMember.findOne({ companyId, userId: owner._id }).lean(),
      ]);
    expect(String(reassignedCompany.ownerUserId)).toBe(String(owner._id));
    expect(reassignedCompany.description).toBe(payload.description);
    expect(previousOwnerMembership).toMatchObject({
      role: "member",
      status: "active",
      permissionGrants: [],
      permissionDenials: [],
    });
    expect(newOwnerMembership).toMatchObject({
      role: "owner",
      status: "active",
      permissionGrants: [],
      permissionDenials: [],
    });
    expect(String(newOwnerMembership.permissionPreset)).toBe("default");
    expect(await SocialAccount.findById(connectedAccount._id)).toBeTruthy();

    const ownerAudit = await AuditLog.findOne({
      action: "admin.company.owner_changed",
      resourceId: String(companyId),
    }).lean();
    expect(ownerAudit).toBeTruthy();
    expect(String(ownerAudit.actorUserId)).toBe(String(admin._id));

    const details = await request(app)
      .get(`/api/admin/companies/${companyId}`)
      .set(auth(tokens.admin))
      .expect(200);
    expect(details.body.data.name).toBe(payload.name);
    expect(String(details.body.data.ownerUserId._id)).toBe(String(owner._id));

    const secondDistinctRequest = await request(app)
      .post("/api/admin/companies")
      .set(auth(tokens.admin))
      .send({ ...payload, createRequestId: "admin-create-workflow-request-002" })
      .expect(201);
    companiesCreatedByCreateFlow.push(secondDistinctRequest.body.data.company._id);
    expect(secondDistinctRequest.body.data.company.slug).toBe("workflow-company-2");
  });

  it("returns validation errors for invalid company creation fields", async () => {
    const invalidName = await request(app)
      .post("/api/admin/companies")
      .set(auth(tokens.admin))
      .send({ ownerUserId: String(owner._id) })
      .expect(400);
    expect(invalidName.body.message).toMatch(/name is required/i);

    const invalidWebsite = await request(app)
      .post("/api/admin/companies")
      .set(auth(tokens.admin))
      .send({
        name: "Invalid URL Company",
        ownerUserId: String(owner._id),
        website: "javascript:alert(1)",
      })
      .expect(400);
    expect(invalidWebsite.body.message).toMatch(/website url/i);
    expect(await Company.countDocuments({ name: "Invalid URL Company" })).toBe(0);

    const invalidDescription = await request(app)
      .post("/api/admin/companies")
      .set(auth(tokens.admin))
      .send({
        name: "Invalid Description Company",
        ownerUserId: String(owner._id),
        description: "x".repeat(1001),
      })
      .expect(400);
    expect(invalidDescription.body.message).toMatch(/description/i);
    expect(await Company.countDocuments({ name: "Invalid Description Company" })).toBe(0);
  });

  it("returns real overview metrics excluding soft-deleted companies", async () => {
    const res = await request(app)
      .get("/api/admin/overview")
      .set(auth(tokens.admin))
      .expect(200);

    const data = res.body.data;

    expect(data.companies).toEqual({ total: 2, active: 1, suspended: 1 });
    expect(data.socialAccounts.total).toBe(2);
    expect(data.socialAccounts.healthy).toBe(1);
    expect(data.socialAccounts.expired).toBe(1);
    expect(data.socialAccounts.expiringSoon).toBe(1);
    expect(data.telegram.connected).toBe(1);
    expect(data.connectedAccountsTotal).toBe(2);
    expect(data.recentCompanies).toHaveLength(2);
    expect(data.recentCompanies.map((row) => row.slug)).not.toContain(
      "deleted-media"
    );
    expect(data.recentActivity).toHaveLength(2);
    expect(data.recentActivity[0].actorUserId?.name).toBe("Admin User");
    expect(deletedCompany.deletedAt).toBeTruthy();
  });

  it("lists companies with member and social account counts", async () => {
    const res = await request(app)
      .get("/api/admin/companies?includeCounts=true")
      .set(auth(tokens.admin))
      .expect(200);

    expect(res.body.pagination.total).toBe(2);

    const alpha = res.body.data.find((row) => row.slug === "alpha-media");
    const beta = res.body.data.find((row) => row.slug === "beta-media");

    expect(alpha.memberCount).toBe(1);
    expect(alpha.socialAccountCount).toBe(1);
    expect(alpha.telegramConnected).toBe(1);
    expect(alpha.connectedSocialAccountCount).toBe(2);
    expect(beta.socialAccountCount).toBe(1);
    expect(beta.connectedSocialAccountCount).toBe(0);
  });

  it("lists existing OAuth and Telegram accounts without exposing credentials", async () => {
    const res = await request(app)
      .get("/api/admin/social-accounts")
      .set(auth(tokens.admin))
      .expect(200);

    expect(res.body.data.total).toBe(3);
    expect(res.body.data.counts).toEqual({
      total: 3,
      oauth: 2,
      telegram: 1,
      active: 3,
      inactive: 0,
    });

    const serialized = JSON.stringify(res.body);

    expect(serialized).not.toContain("secret-access");
    expect(serialized).not.toContain("secret-refresh");
    expect(serialized).not.toContain("accessToken");
    expect(serialized).not.toContain("refreshToken");

    const ids = res.body.data.accounts.map((row) => String(row._id));
    expect(new Set(ids).size).toBe(3);

    const alpha = res.body.data.accounts.find(
      (row) => row.accountName === "Alpha Facebook"
    );

    expect(alpha.accountKind).toBe("oauth");
    expect(alpha.company.name).toBe("Alpha Media");
    expect(alpha.health.state).toBe("expiring_soon");

    const telegram = res.body.data.accounts.find(
      (row) => row.accountKind === "telegram"
    );

    expect(telegram.platform).toBe("telegram");
    expect(telegram.company.name).toBe("Alpha Media");
    expect(telegram.accountName).toBe("Alpha Channel");
    expect(telegram.username).toBe("alpha_channel");
    expect(telegram.status).toBe("connected");
    expect(telegram.isActive).toBe(true);
    expect(telegram.health.state).toBe("healthy");
    expect(telegram.connectedAt).toBeTruthy();

    const oauthOnly = await request(app)
      .get("/api/admin/social-accounts?platform=facebook")
      .set(auth(tokens.admin))
      .expect(200);

    expect(oauthOnly.body.data.total).toBe(1);
    expect(oauthOnly.body.data.accounts[0].accountName).toBe(
      "Alpha Facebook"
    );

    const telegramOnly = await request(app)
      .get("/api/admin/social-accounts?platform=telegram")
      .set(auth(tokens.admin))
      .expect(200);

    expect(telegramOnly.body.data.total).toBe(1);
    expect(telegramOnly.body.data.accounts[0].accountKind).toBe("telegram");

    const filtered = await request(app)
      .get(`/api/admin/social-accounts?companyId=${companyB._id}`)
      .set(auth(tokens.admin))
      .expect(200);

    expect(filtered.body.data.accounts).toHaveLength(1);
    expect(filtered.body.data.accounts[0].accountName).toBe("Beta LinkedIn");
    expect(filtered.body.data.accounts[0].health.state).toBe("expired");

    const companyAOnly = await request(app)
      .get(`/api/admin/social-accounts?companyId=${companyA._id}`)
      .set(auth(tokens.admin))
      .expect(200);

    expect(companyAOnly.body.data.total).toBe(2);
    expect(
      companyAOnly.body.data.accounts.map((row) => row.accountKind).sort()
    ).toEqual(["oauth", "telegram"]);

    const searchRes = await request(app)
      .get("/api/admin/social-accounts?search=alpha_channel")
      .set(auth(tokens.admin))
      .expect(200);

    expect(searchRes.body.data.total).toBe(1);
    expect(searchRes.body.data.accounts).toHaveLength(1);
    expect(searchRes.body.data.accounts[0].accountKind).toBe("telegram");
    expect(searchRes.body.data.accounts[0].username).toBe("alpha_channel");

    const firstPage = await request(app)
      .get("/api/admin/social-accounts?page=1&limit=2")
      .set(auth(tokens.admin))
      .expect(200);

    expect(firstPage.body.data.total).toBe(3);
    expect(firstPage.body.data.page).toBe(1);
    expect(firstPage.body.data.accounts).toHaveLength(2);

    const secondPage = await request(app)
      .get("/api/admin/social-accounts?page=2&limit=2")
      .set(auth(tokens.admin))
      .expect(200);

    expect(secondPage.body.data.total).toBe(3);
    expect(secondPage.body.data.page).toBe(2);
    expect(secondPage.body.data.accounts).toHaveLength(1);

    const pagedIds = [
      ...firstPage.body.data.accounts.map((row) => String(row._id)),
      ...secondPage.body.data.accounts.map((row) => String(row._id)),
    ];

    expect(new Set(pagedIds).size).toBe(3);

    await request(app)
      .get("/api/admin/social-accounts?platform=myspace")
      .set(auth(tokens.admin))
      .expect(400);
  });

  it("lists a Telegram connection created through the company connect flow", async () => {
    const companyC = await Company.create({
      name: "Gamma Media",
      slug: "gamma-media",
      ownerUserId: owner._id,
      status: "active",
    });

    const now = new Date();

    try {
      // Mirrors the findOneAndUpdate upsert used by telegramController.connectTelegram.
      await TelegramConnection.findOneAndUpdate(
        { companyId: companyC._id },
        {
          $set: {
            channelId: "-100999",
            channelUsername: "gamma_channel",
            channelTitle: "Gamma Channel",
            chatType: "channel",
            botId: 999,
            botUsername: "gamma_publisher_bot",
            status: "connected",
            connectedBy: owner._id,
            connectedAt: now,
            lastVerifiedAt: now,
            lastErrorCategory: "",
            lastErrorAt: null,
          },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );

      const res = await request(app)
        .get("/api/admin/social-accounts?search=gamma_channel")
        .set(auth(tokens.admin))
        .expect(200);

      expect(res.body.data.total).toBe(1);
      expect(res.body.data.accounts).toHaveLength(1);

      const row = res.body.data.accounts[0];

      expect(row.accountKind).toBe("telegram");
      expect(row.platform).toBe("telegram");
      expect(row.accountName).toBe("Gamma Channel");
      expect(row.username).toBe("gamma_channel");
      expect(row.company.name).toBe("Gamma Media");
      expect(row.status).toBe("connected");
      expect(row.isActive).toBe(true);
    } finally {
      await TelegramConnection.deleteOne({ companyId: companyC._id });
      await Company.deleteOne({ _id: companyC._id });
    }
  });

  it("scopes company social accounts to the requested company", async () => {
    const alphaRes = await request(app)
      .get(`/api/admin/companies/${companyA._id}/social-accounts`)
      .set(auth(tokens.admin))
      .expect(200);

    expect(alphaRes.body.data.accounts).toHaveLength(1);
    expect(alphaRes.body.data.accounts[0].accountName).toBe("Alpha Facebook");
    expect(alphaRes.body.data.telegram.channelTitle).toBe("Alpha Channel");
    expect(JSON.stringify(alphaRes.body)).not.toContain("Beta LinkedIn");
    expect(JSON.stringify(alphaRes.body)).not.toContain("secret-access");

    await request(app)
      .get("/api/admin/companies/not-an-id/social-accounts")
      .set(auth(tokens.admin))
      .expect(400);

    await request(app)
      .get(`/api/admin/companies/${deletedCompany._id}/social-accounts`)
      .set(auth(tokens.admin))
      .expect(404);
  });

  it("requires confirmation before disconnecting and records an audit entry", async () => {
    await request(app)
      .patch(`/api/admin/social-accounts/${accountA._id}/disconnect`)
      .set(auth(tokens.admin))
      .send({})
      .expect(400);

    const res = await request(app)
      .patch(`/api/admin/social-accounts/${accountA._id}/disconnect`)
      .set(auth(tokens.admin))
      .send({ confirm: true })
      .expect(200);

    expect(res.body.data.account.status).toBe("disconnected");

    const updated = await SocialAccount.findById(accountA._id)
      .select("+accessToken +refreshToken")
      .lean();

    expect(updated.status).toBe("disconnected");
    expect(updated.isActive).toBe(false);
    expect(updated.accessToken).toBeUndefined();
    expect(updated.refreshToken).toBeUndefined();

    const audit = await AuditLog.findOne({
      action: "admin.social_account.disconnected",
      resourceId: String(accountA._id),
    }).lean();

    expect(audit).toBeTruthy();
    expect(String(audit.companyId)).toBe(String(companyA._id));
    expect(String(audit.actorUserId)).toBe(String(admin._id));
    expect(audit.outcome).toBe("success");
  });

  it("lists activity logs and company-scoped activity", async () => {
    const all = await request(app)
      .get("/api/admin/activity-logs")
      .set(auth(tokens.admin))
      .expect(200);

    expect(all.body.data.total).toBe(3);
    expect(all.body.data.logs[0].action).toBe(
      "admin.social_account.disconnected"
    );
    expect(all.body.data.logs[0].actorUserId?.name).toBe("Admin User");

    const search = await request(app)
      .get("/api/admin/activity-logs?search=status_changed")
      .set(auth(tokens.admin))
      .expect(200);

    expect(search.body.data.total).toBe(1);

    const companyActivity = await request(app)
      .get(`/api/admin/companies/${companyB._id}/activity`)
      .set(auth(tokens.admin))
      .expect(200);

    expect(companyActivity.body.data.total).toBe(1);
    expect(companyActivity.body.data.logs[0].action).toBe(
      "admin.company.status_changed"
    );

    await request(app)
      .get("/api/admin/activity-logs?outcome=bogus")
      .set(auth(tokens.admin))
      .expect(400);
  });

  it("restricts administrative account status changes to admins", async () => {
    const payload = { accountType: "oauth", isActive: false, confirm: true };

    await request(app)
      .patch(`/api/admin/social-accounts/${accountB._id}/status`)
      .send(payload)
      .expect(401);

    await request(app)
      .patch(`/api/admin/social-accounts/${accountB._id}/status`)
      .set(auth(tokens.owner))
      .send(payload)
      .expect(403);

    await request(app)
      .patch(`/api/admin/social-accounts/${accountB._id}/status`)
      .set(auth(tokens.admin))
      .send({ accountType: "oauth", isActive: false })
      .expect(400);

    await request(app)
      .patch(`/api/admin/social-accounts/${accountB._id}/status`)
      .set(auth(tokens.admin))
      .send({ accountType: "bogus", isActive: false, confirm: true })
      .expect(400);

    await request(app)
      .patch("/api/admin/social-accounts/not-an-id/status")
      .set(auth(tokens.admin))
      .send(payload)
      .expect(400);
  });

  it("deactivates a Telegram connection administratively without disconnecting it", async () => {
    const record = await TelegramConnection.findOne({
      companyId: companyA._id,
    }).lean();

    const deactivate = await request(app)
      .patch(`/api/admin/social-accounts/${record._id}/status`)
      .set(auth(tokens.admin))
      .send({ accountType: "telegram", isActive: false, confirm: true })
      .expect(200);

    expect(deactivate.body.data.account.accountKind).toBe("telegram");
    expect(deactivate.body.data.account.isActive).toBe(false);

    const stored = await TelegramConnection.findById(record._id).lean();

    expect(stored.isActive).toBe(false);
    expect(stored.status).toBe("connected");
    expect(stored.channelId).toBe("tg-alpha-1");
    expect(stored.channelTitle).toBe("Alpha Channel");
    expect(stored.channelUsername).toBe("alpha_channel");
    expect(stored.botUsername).toBe("alpha_publisher_bot");
    expect(stored.connectedAt).toEqual(record.connectedAt);

    const list = await request(app)
      .get("/api/admin/social-accounts?platform=telegram")
      .set(auth(tokens.admin))
      .expect(200);

    expect(list.body.data.accounts[0].status).toBe("connected");
    expect(list.body.data.accounts[0].isActive).toBe(false);
    expect(list.body.data.accounts[0].health.state).toBe("inactive");
    expect(list.body.data.counts.inactive).toBe(1);

    const inactiveFilter = await request(app)
      .get("/api/admin/social-accounts?status=inactive")
      .set(auth(tokens.admin))
      .expect(200);

    expect(inactiveFilter.body.data.total).toBe(1);
    expect(inactiveFilter.body.data.accounts[0].accountKind).toBe("telegram");

    const audit = await AuditLog.findOne({
      action: "admin.telegram_connection.deactivated",
      resourceId: String(record._id),
    }).lean();

    expect(audit).toBeTruthy();
    expect(String(audit.companyId)).toBe(String(companyA._id));
    expect(String(audit.actorUserId)).toBe(String(admin._id));
    expect(audit.outcome).toBe("success");

    const companySide = await request(app)
      .get(`/api/companies/${companyA._id}/telegram/status`)
      .set(auth(tokens.owner))
      .expect(200);

    expect(companySide.body.data.connection.status).toBe("connected");
    expect(companySide.body.data.connection.channelTitle).toBe(
      "Alpha Channel"
    );

    await request(app)
      .patch(`/api/admin/social-accounts/${record._id}/status`)
      .set(auth(tokens.admin))
      .send({ accountType: "telegram", isActive: true, confirm: true })
      .expect(200);

    const restored = await TelegramConnection.findById(record._id).lean();
    expect(restored.isActive).toBe(true);
    expect(restored.status).toBe("connected");
  });

  it("deactivates an OAuth account without disconnecting or clearing credentials", async () => {
    const temp = await SocialAccount.create({
      companyId: companyB._id,
      platform: "twitter",
      platformAccountId: "tw-temp",
      accountName: "Temp Twitter",
      accessToken: "secret-temp-access",
      refreshToken: "secret-temp-refresh",
      status: "connected",
      connectedBy: owner._id,
    });

    const res = await request(app)
      .patch(`/api/admin/social-accounts/${temp._id}/status`)
      .set(auth(tokens.admin))
      .send({ accountType: "oauth", isActive: false, confirm: true })
      .expect(200);

    expect(res.body.data.account.accountKind).toBe("oauth");
    expect(res.body.data.account.status).toBe("connected");
    expect(res.body.data.account.isActive).toBe(false);

    const stored = await SocialAccount.findById(temp._id)
      .select("+accessToken +refreshToken")
      .lean();

    expect(stored.status).toBe("connected");
    expect(stored.isActive).toBe(false);
    expect(stored.accessToken).toBe("secret-temp-access");
    expect(stored.refreshToken).toBe("secret-temp-refresh");

    const audit = await AuditLog.findOne({
      action: "admin.social_account.deactivated",
      resourceId: String(temp._id),
    }).lean();

    expect(audit).toBeTruthy();
    expect(String(audit.companyId)).toBe(String(companyB._id));

    await SocialAccount.deleteOne({ _id: temp._id });
  });

  it("refuses administrative status changes for disconnected accounts", async () => {
    const res = await request(app)
      .patch(`/api/admin/social-accounts/${accountA._id}/status`)
      .set(auth(tokens.admin))
      .send({ accountType: "oauth", isActive: true, confirm: true })
      .expect(409);

    expect(res.body.message).toMatch(/connected accounts/i);
  });

  it("requires confirmation and safely deletes OAuth accounts without changing ownership", async () => {
    await request(app)
      .delete(`/api/admin/social-accounts/${accountB._id}`)
      .set(auth(tokens.admin))
      .send({})
      .expect(400);

    const res = await request(app)
      .delete(`/api/admin/social-accounts/${accountB._id}`)
      .set(auth(tokens.admin))
      .send({ confirm: true })
      .expect(200);
    expect(res.body.success).toBe(true);

    const stored = await SocialAccount.findById(accountB._id)
      .select("+accessToken +refreshToken")
      .lean();
    expect(String(stored.companyId)).toBe(String(companyB._id));
    expect(stored.status).toBe("revoked");
    expect(stored.deletedAt).toBeTruthy();
    expect(stored.accessToken).toBeUndefined();
    expect(stored.refreshToken).toBeUndefined();

    const audit = await AuditLog.findOne({
      action: "admin.social_account.deleted",
      resourceId: String(accountB._id),
    }).lean();
    expect(audit).toBeTruthy();
    expect(String(audit.companyId)).toBe(String(companyB._id));
    expect(String(audit.actorUserId)).toBe(String(admin._id));
  });

  it("deletes Telegram connections through the admin endpoint and audits the company", async () => {
    const telegram = await TelegramConnection.findOne({ companyId: companyA._id });
    await request(app)
      .delete(`/api/admin/social-accounts/${telegram._id}`)
      .set(auth(tokens.admin))
      .send({ confirm: true })
      .expect(200);

    expect(await TelegramConnection.findById(telegram._id)).toBeNull();
    const audit = await AuditLog.findOne({
      action: "admin.telegram_connection.deleted",
      resourceId: String(telegram._id),
    }).lean();
    expect(audit).toBeTruthy();
    expect(String(audit.companyId)).toBe(String(companyA._id));
  });
});
