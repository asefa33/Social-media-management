process.env.JWT_SECRET = 'test-secret-social-account-permissions';
process.env.SOCIAL_TOKEN_ENCRYPTION_KEY =
  'test-social-token-encryption-key-1234567890';
process.env.CLIENT_URL = 'http://localhost:3000';

jest.mock('../../services/oauth/metaOAuthService', () => ({
  getAuthUrl: jest.fn(),
  handleCallback: jest.fn(),
}));

jest.mock('../../services/oauth/linkedinOAuthService', () => ({
  getAuthUrl: jest.fn(),
  refreshToken: jest.fn(),
  handleCallback: jest.fn(),
}));

jest.mock('../../services/oauth/youtubeOAuthService', () => ({
  getAuthUrl: jest.fn(),
  refreshToken: jest.fn(),
  handleCallback: jest.fn(),
}));

jest.mock('../../services/oauth/tiktokOAuthService', () => ({
  getAuthUrl: jest.fn(),
  refreshToken: jest.fn(),
  handleCallback: jest.fn(),
}));

jest.mock('../../services/oauth/twitterOAuthService', () => ({
  getAuthUrl: jest.fn(),
  refreshToken: jest.fn(),
  handleCallback: jest.fn(),
}));

jest.mock('../../services/telegram/telegramConnectionService', () => ({
  verifyChannelAccess: jest.fn(),
}));

const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const metaOAuthService = require('../../services/oauth/metaOAuthService');
const linkedinOAuthService = require('../../services/oauth/linkedinOAuthService');
const youtubeOAuthService = require('../../services/oauth/youtubeOAuthService');
const tiktokOAuthService = require('../../services/oauth/tiktokOAuthService');
const twitterOAuthService = require('../../services/oauth/twitterOAuthService');
const {
  verifyChannelAccess,
} = require('../../services/telegram/telegramConnectionService');
const { encryptToken, decryptToken } = require('../../utils/tokenEncryption');
const generateToken = require('../../utils/generateToken');
const User = require('../../models/User');
const Company = require('../../models/Company');
const CompanyMember = require('../../models/CompanyMember');
const SocialAccount = require('../../models/SocialAccount');
const TelegramConnection = require('../../models/TelegramConnection');
const socialAccountRoutes = require('../../routes/socialAccountRoutes');
const telegramRoutes = require('../../routes/telegramRoutes');

jest.setTimeout(60000);

const SOCIAL_PERMISSIONS = [
  'social_accounts.view',
  'social_accounts.connect',
  'social_accounts.manage',
  'social_accounts.disconnect',
];

const app = express();
app.use(express.json());
app.use('/api/social-accounts', socialAccountRoutes);
app.use('/api/companies', telegramRoutes);
app.use((req, res) => res.status(404).json({ success: false, message: 'Not found' }));

const providerVerification = () => ({
  ok: true,
  channelId: '-1001234567890',
  channelUsername: 'asefa_media',
  channelTitle: 'Asefa Media',
  chatType: 'channel',
  botId: 123456,
  botUsername: 'asefa_bot',
});

describe('company social account permissions', () => {
  let mongod;
  let users;
  let tokens;
  let companyA;
  let companyB;
  let accountA;

  const createUser = (email) =>
    User.create({
      name: email.split('@')[0],
      email,
      password: 'Password123!',
    });

  const membership = (userId, companyId, overrides = {}) =>
    CompanyMember.create({
      userId,
      companyId,
      role: 'member',
      status: 'active',
      ...overrides,
    });

  const auth = (req, token) =>
    token ? req.set('Authorization', `Bearer ${token}`) : req;

  const createAccount = (companyId, overrides = {}) =>
    SocialAccount.create({
      companyId,
      platform: 'facebook',
      platformAccountId: `page-${new mongoose.Types.ObjectId()}`,
      accountName: 'Asefa Page',
      accessToken: encryptToken('existing-access-token'),
      connectedBy: users.owner._id,
      ...overrides,
    });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    // Jest's VM cannot resolve the driver's dynamic import('os'); without this
    // the client metadata is silently emptied and mongod rejects the handshake.
    await mongoose.connect(mongod.getUri(), {
      runtimeAdapters: { os: require('os') },
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Company.deleteMany({}),
      CompanyMember.deleteMany({}),
      SocialAccount.deleteMany({}),
      TelegramConnection.deleteMany({}),
    ]);

    jest.clearAllMocks();

    users = {
      owner: await createUser('owner@example.com'),
      admin: await createUser('admin@example.com'),
      adminDenied: await createUser('admin-denied@example.com'),
      member: await createUser('member@example.com'),
      grantedMember: await createUser('granted@example.com'),
      outsider: await createUser('outsider@example.com'),
    };

    tokens = Object.fromEntries(
      Object.entries(users).map(([key, user]) => [key, generateToken(user)])
    );

    companyA = await Company.create({
      name: 'Asefa Media',
      slug: 'asefa-media',
      ownerUserId: users.owner._id,
    });

    companyB = await Company.create({
      name: 'Other Co',
      slug: 'other-co',
      ownerUserId: users.outsider._id,
    });

    await membership(users.owner._id, companyA._id, { role: 'owner' });
    await membership(users.admin._id, companyA._id, { role: 'admin' });
    await membership(users.adminDenied._id, companyA._id, {
      role: 'admin',
      permissionDenials: SOCIAL_PERMISSIONS,
    });
    await membership(users.member._id, companyA._id, { role: 'member' });
    await membership(users.grantedMember._id, companyA._id, {
      role: 'member',
      permissionGrants: ['social_accounts.connect', 'social_accounts.disconnect'],
    });
    await membership(users.outsider._id, companyB._id, { role: 'member' });

    accountA = await createAccount(companyA._id);

    metaOAuthService.getAuthUrl.mockResolvedValue(
      'https://www.facebook.com/v18.0/dialog/oauth?state=oauth-state'
    );
    [linkedinOAuthService, youtubeOAuthService, tiktokOAuthService, twitterOAuthService]
      .forEach((service) => {
        service.getAuthUrl.mockResolvedValue(
          'https://provider.example/oauth?state=oauth-state'
        );
      });
    [metaOAuthService, linkedinOAuthService, youtubeOAuthService, tiktokOAuthService, twitterOAuthService]
      .forEach((service) => {
        service.handleCallback.mockResolvedValue({
          success: true,
          accountName: 'Connected Account',
          companyId: String(companyA._id),
        });
      });
    linkedinOAuthService.refreshToken.mockResolvedValue({
      accessToken: 'refreshed-access-token',
      refreshToken: 'refreshed-refresh-token',
      expiresIn: 3600,
    });
    verifyChannelAccess.mockResolvedValue(providerVerification());
  });

  describe('owner access', () => {
    test('lists, connects, manages, disconnects and deletes social accounts', async () => {
      const list = await auth(
        request(app).get(`/api/social-accounts?companyId=${companyA._id}`),
        tokens.owner
      );
      expect(list.status).toBe(200);
      expect(list.body.accounts).toHaveLength(1);
      expect(list.body.accounts[0].accessToken).toBeUndefined();
      expect(list.body.accounts[0].refreshToken).toBeUndefined();

      const connect = await auth(
        request(app)
          .post('/api/social-accounts/facebook/auth-url')
          .send({ companyId: String(companyA._id) }),
        tokens.owner
      );
      expect(connect.status).toBe(200);
      expect(connect.body.authUrl).toBe(
        'https://www.facebook.com/v18.0/dialog/oauth?state=oauth-state'
      );

      const manage = await auth(
        request(app)
          .patch(`/api/social-accounts/${accountA._id}`)
          .send({ accountName: 'Owner Renamed' }),
        tokens.owner
      );
      expect(manage.status).toBe(200);
      expect(manage.body.account.accountName).toBe('Owner Renamed');

      const disconnect = await auth(
        request(app).post(`/api/social-accounts/${accountA._id}/disconnect`),
        tokens.owner
      );
      expect(disconnect.status).toBe(200);

      const afterDisconnect = await SocialAccount.findById(accountA._id).select(
        '+accessToken +refreshToken'
      );
      expect(afterDisconnect).not.toBeNull();
      expect(afterDisconnect.status).toBe('disconnected');
      expect(afterDisconnect.isActive).toBe(false);
      expect(afterDisconnect.accessToken).toBeUndefined();
      expect(afterDisconnect.disconnectedAt).toBeInstanceOf(Date);

      // Disconnect keeps the record visible so it can be reconnected.
      const listAfterDisconnect = await auth(
        request(app).get(`/api/social-accounts?companyId=${companyA._id}`),
        tokens.owner
      );
      expect(listAfterDisconnect.body.accounts).toHaveLength(1);
      expect(listAfterDisconnect.body.accounts[0].status).toBe('disconnected');

      const deleteResponse = await auth(
        request(app).delete(`/api/social-accounts/${accountA._id}`),
        tokens.owner
      );
      expect(deleteResponse.status).toBe(200);

      const afterDelete = await SocialAccount.findById(accountA._id);
      expect(afterDelete).not.toBeNull();
      expect(afterDelete.deletedAt).toBeInstanceOf(Date);
      expect(afterDelete.status).toBe('revoked');
      expect(afterDelete.platformAccountId).toMatch(/^deleted-/);

      const listAfterDelete = await auth(
        request(app).get(`/api/social-accounts?companyId=${companyA._id}`),
        tokens.owner
      );
      expect(listAfterDelete.body.accounts).toHaveLength(0);

      // The company itself and any other company data must be untouched.
      expect(await Company.findById(companyA._id)).not.toBeNull();
    });
  });

  describe('admin access', () => {
    test.each(['facebook', 'instagram', 'linkedin', 'youtube', 'tiktok', 'twitter'])(
      'starts a %s OAuth connection',
      async (platform) => {
        const res = await auth(
          request(app)
            .post(`/api/social-accounts/${platform}/auth-url`)
            .send({ companyId: String(companyA._id) }),
          tokens.admin
        );

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.authUrl).toMatch(/^https:\/\//);
        expect(res.body.state).toBeTruthy();

        const service = platform === 'facebook' || platform === 'instagram'
          ? metaOAuthService
          : {
              linkedin: linkedinOAuthService,
              youtube: youtubeOAuthService,
              tiktok: tiktokOAuthService,
              twitter: twitterOAuthService,
            }[platform];
        const expectedArgs = [users.admin._id, String(companyA._id)];
        if (platform === 'facebook' || platform === 'instagram') {
          expectedArgs.push(platform);
        }
        expect(service.getAuthUrl).toHaveBeenCalledWith(...expectedArgs);
        expect(res.body.authUrl).not.toContain('undefined');
      }
    );

    test.each(['facebook', 'instagram', 'linkedin', 'youtube', 'tiktok', 'twitter'])(
      'returns from %s OAuth to the validated company workspace',
      async (platform) => {
        const res = await request(app)
          .get(`/api/social-accounts/${platform}/callback?code=oauth-code&state=oauth-state`)
          .expect(302);
        const redirect = new URL(res.headers.location);
        const service = platform === 'facebook' || platform === 'instagram'
          ? metaOAuthService
          : {
              linkedin: linkedinOAuthService,
              youtube: youtubeOAuthService,
              tiktok: tiktokOAuthService,
              twitter: twitterOAuthService,
            }[platform];

        expect(redirect.origin).toBe('http://localhost:3000');
        expect(redirect.pathname).toBe('/oauth-callback');
        expect(redirect.searchParams.get('success')).toBe(platform);
        expect(redirect.searchParams.get('companyId')).toBe(String(companyA._id));
        expect(service.handleCallback).toHaveBeenCalledWith(
          'oauth-code',
          'oauth-state',
          platform
        );
      }
    );

    test('lists, connects, manages, disconnects and deletes social accounts', async () => {
      const list = await auth(
        request(app).get(`/api/social-accounts?companyId=${companyA._id}`),
        tokens.admin
      );
      expect(list.status).toBe(200);
      expect(list.body.accounts).toHaveLength(1);

      const connect = await auth(
        request(app)
          .post('/api/social-accounts/facebook/auth-url')
          .send({ companyId: String(companyA._id) }),
        tokens.admin
      );
      expect(connect.status).toBe(200);

      const manage = await auth(
        request(app)
          .patch(`/api/social-accounts/${accountA._id}`)
          .send({ isActive: false }),
        tokens.admin
      );
      expect(manage.status).toBe(200);
      expect(manage.body.account.isActive).toBe(false);

      const disconnect = await auth(
        request(app).post(`/api/social-accounts/${accountA._id}/disconnect`),
        tokens.admin
      );
      expect(disconnect.status).toBe(200);
      expect(disconnect.body.account.status).toBe('disconnected');

      const deleteResponse = await auth(
        request(app).delete(`/api/social-accounts/${accountA._id}`),
        tokens.admin
      );
      expect(deleteResponse.status).toBe(200);

      const stored = await SocialAccount.findById(accountA._id);
      expect(stored).not.toBeNull();
      expect(stored.deletedAt).toBeInstanceOf(Date);
      expect(stored.deletedBy.toString()).toBe(users.admin._id.toString());
      expect(await Company.findById(companyA._id)).not.toBeNull();

      const secondDelete = await auth(
        request(app).delete(`/api/social-accounts/${accountA._id}`),
        tokens.admin
      );
      expect(secondDelete.status).toBe(404);
    });

    test('deleting an account never affects another company account', async () => {
      const companyBAccount = await createAccount(companyB._id, {
        accountName: 'Other Company Page',
      });

      const deleteResponse = await auth(
        request(app).delete(`/api/social-accounts/${accountA._id}`),
        tokens.admin
      );
      expect(deleteResponse.status).toBe(200);

      const otherAccount = await SocialAccount.findById(companyBAccount._id);
      expect(otherAccount).not.toBeNull();
      expect(otherAccount.deletedAt).toBeNull();
      expect(await Company.findById(companyB._id)).not.toBeNull();
    });

    test.each([
      ['disconnected', { status: 'disconnected', isActive: false }],
      ['inactive', { isActive: false }],
      ['revoked', { status: 'revoked' }],
    ])(
      'deletes a %s account record directly',
      async (label, overrides) => {
        await SocialAccount.updateOne(
          { _id: accountA._id },
          { $set: overrides }
        );

        const deleteResponse = await auth(
          request(app).delete(`/api/social-accounts/${accountA._id}`),
          tokens.admin
        );
        expect(deleteResponse.status).toBe(200);
        expect(deleteResponse.body.success).toBe(true);

        const stored = await SocialAccount.findById(accountA._id);
        expect(stored).not.toBeNull();
        expect(stored.deletedAt).toBeInstanceOf(Date);
        expect(stored.status).toBe('revoked');
        expect(stored.platformAccountId).toMatch(/^deleted-/);

        const list = await auth(
          request(app).get(`/api/social-accounts?companyId=${companyA._id}`),
          tokens.admin
        );
        expect(list.body.accounts).toHaveLength(0);

        // Deleting a record of any status never removes the company.
        expect(await Company.findById(companyA._id)).not.toBeNull();
      }
    );

    test('keeps social permissions despite explicit denials', async () => {
      const deniedMembership = await CompanyMember.findOne({
        companyId: companyA._id,
        userId: users.adminDenied._id,
      });
      expect(deniedMembership.permissionDenials).toEqual(
        expect.arrayContaining(SOCIAL_PERMISSIONS)
      );

      const list = await auth(
        request(app).get(`/api/social-accounts?companyId=${companyA._id}`),
        tokens.adminDenied
      );
      expect(list.status).toBe(200);

      const connect = await auth(
        request(app)
          .post('/api/social-accounts/facebook/auth-url')
          .send({ companyId: String(companyA._id) }),
        tokens.adminDenied
      );
      expect(connect.status).toBe(200);

      const manage = await auth(
        request(app)
          .patch(`/api/social-accounts/${accountA._id}`)
          .send({ accountName: 'Denied Admin Renamed' }),
        tokens.adminDenied
      );
      expect(manage.status).toBe(200);
      expect(manage.body.account.accountName).toBe('Denied Admin Renamed');

      const accountToDelete = await createAccount(companyA._id);

      const disconnect = await auth(
        request(app).post(
          `/api/social-accounts/${accountToDelete._id}/disconnect`
        ),
        tokens.adminDenied
      );
      expect(disconnect.status).toBe(200);

      const deleteResponse = await auth(
        request(app).delete(`/api/social-accounts/${accountToDelete._id}`),
        tokens.adminDenied
      );
      expect(deleteResponse.status).toBe(200);

      const deleted = await SocialAccount.findById(accountToDelete._id);
      expect(deleted).not.toBeNull();
      expect(deleted.deletedAt).toBeInstanceOf(Date);
    });

    test('refreshes supported account tokens', async () => {
      const linkedinAccount = await createAccount(companyA._id, {
        platform: 'linkedin',
        platformAccountId: 'linkedin-user-1',
        refreshToken: encryptToken('current-refresh-token'),
        tokenExpiresAt: new Date(Date.now() - 60 * 1000),
      });

      const response = await auth(
        request(app).post(`/api/social-accounts/${linkedinAccount._id}/refresh`),
        tokens.admin
      );

      expect(response.status).toBe(200);
      expect(linkedinOAuthService.refreshToken).toHaveBeenCalledWith(
        'current-refresh-token'
      );

      const stored = await SocialAccount.findById(linkedinAccount._id).select(
        '+accessToken +refreshToken'
      );
      expect(decryptToken(stored.accessToken)).toBe('refreshed-access-token');
      expect(decryptToken(stored.refreshToken)).toBe('refreshed-refresh-token');
      expect(stored.lastTokenRefreshAt).toBeInstanceOf(Date);
      expect(stored.tokenExpiresAt.getTime()).toBeGreaterThan(Date.now());
    });
  });

  describe('member access', () => {
    test('default member can view but cannot connect or disconnect', async () => {
      const list = await auth(
        request(app).get(`/api/social-accounts?companyId=${companyA._id}`),
        tokens.member
      );
      expect(list.status).toBe(200);

      const connect = await auth(
        request(app)
          .post('/api/social-accounts/facebook/auth-url')
          .send({ companyId: String(companyA._id) }),
        tokens.member
      );
      expect(connect.status).toBe(403);

      const disconnect = await auth(
        request(app).post(`/api/social-accounts/${accountA._id}/disconnect`),
        tokens.member
      );
      expect(disconnect.status).toBe(403);

      const deleteResponse = await auth(
        request(app).delete(`/api/social-accounts/${accountA._id}`),
        tokens.member
      );
      expect(deleteResponse.status).toBe(403);

      const untouched = await SocialAccount.findById(accountA._id);
      expect(untouched).not.toBeNull();
      expect(untouched.deletedAt).toBeNull();
    });

    test('member with explicit grants can connect, disconnect and delete', async () => {
      const connect = await auth(
        request(app)
          .post('/api/social-accounts/facebook/auth-url')
          .send({ companyId: String(companyA._id) }),
        tokens.grantedMember
      );
      expect(connect.status).toBe(200);

      const disconnect = await auth(
        request(app).post(`/api/social-accounts/${accountA._id}/disconnect`),
        tokens.grantedMember
      );
      expect(disconnect.status).toBe(200);

      const deleteResponse = await auth(
        request(app).delete(`/api/social-accounts/${accountA._id}`),
        tokens.grantedMember
      );
      expect(deleteResponse.status).toBe(200);

      const deleted = await SocialAccount.findById(accountA._id);
      expect(deleted).not.toBeNull();
      expect(deleted.deletedAt).toBeInstanceOf(Date);
    });
  });

  describe('company isolation', () => {
    test('member of another company cannot view, connect to or disconnect company A accounts', async () => {
      const foreignList = await auth(
        request(app).get(`/api/social-accounts?companyId=${companyA._id}`),
        tokens.outsider
      );
      expect(foreignList.status).toBe(403);

      const foreignConnect = await auth(
        request(app)
          .post('/api/social-accounts/facebook/auth-url')
          .send({ companyId: String(companyA._id) }),
        tokens.outsider
      );
      expect(foreignConnect.status).toBe(403);

      const foreignDisconnect = await auth(
        request(app).post(`/api/social-accounts/${accountA._id}/disconnect`),
        tokens.outsider
      );
      expect(foreignDisconnect.status).toBe(403);

      const foreignDelete = await auth(
        request(app).delete(`/api/social-accounts/${accountA._id}`),
        tokens.outsider
      );
      expect(foreignDelete.status).toBe(403);

      const untouched = await SocialAccount.findById(accountA._id);
      expect(untouched).not.toBeNull();
      expect(untouched.deletedAt).toBeNull();
      expect(untouched.status).toBe('connected');
    });

    test('member only sees accounts belonging to their own company', async () => {
      const ownAccount = await createAccount(companyB._id);

      const response = await auth(
        request(app).get(`/api/social-accounts?companyId=${companyB._id}`),
        tokens.outsider
      );

      expect(response.status).toBe(200);
      expect(response.body.accounts).toHaveLength(1);
      expect(response.body.accounts[0]._id).toBe(String(ownAccount._id));
    });
  });

  describe('unauthenticated access', () => {
    test('rejects social account routes without a session', async () => {
      const list = await request(app).get(
        `/api/social-accounts?companyId=${companyA._id}`
      );
      expect(list.status).toBe(401);

      const connect = await request(app)
        .post('/api/social-accounts/facebook/auth-url')
        .send({ companyId: String(companyA._id) });
      expect(connect.status).toBe(401);

      const manage = await request(app)
        .patch(`/api/social-accounts/${accountA._id}`)
        .send({ accountName: 'Nope' });
      expect(manage.status).toBe(401);

      const disconnect = await request(app).post(
        `/api/social-accounts/${accountA._id}/disconnect`
      );
      expect(disconnect.status).toBe(401);

      const deleteResponse = await request(app).delete(
        `/api/social-accounts/${accountA._id}`
      );
      expect(deleteResponse.status).toBe(401);

      const untouched = await SocialAccount.findById(accountA._id);
      expect(untouched).not.toBeNull();
      expect(untouched.deletedAt).toBeNull();
    });

    test('rejects telegram routes without a session', async () => {
      const status = await request(app).get(
        `/api/companies/${companyA._id}/telegram/status`
      );
      expect(status.status).toBe(401);

      const connect = await request(app)
        .post(`/api/companies/${companyA._id}/telegram/connect`)
        .send({ channel: '@asefa_media' });
      expect(connect.status).toBe(401);
    });
  });

  describe('telegram for company admins', () => {
    test('admin can read status and connect a channel', async () => {
      const initial = await auth(
        request(app).get(`/api/companies/${companyA._id}/telegram/status`),
        tokens.admin
      );
      expect(initial.status).toBe(200);
      expect(initial.body.data.connection.connected).toBe(false);

      const connect = await auth(
        request(app)
          .post(`/api/companies/${companyA._id}/telegram/connect`)
          .send({ channel: '@asefa_media' }),
        tokens.admin
      );
      expect(connect.status).toBe(200);
      expect(connect.body.data.connection.connected).toBe(true);
      expect(connect.body.data.connection.channelTitle).toBe('Asefa Media');

      const after = await auth(
        request(app).get(`/api/companies/${companyA._id}/telegram/status`),
        tokens.admin
      );
      expect(after.status).toBe(200);
      expect(after.body.data.connection.connected).toBe(true);

      const test = await auth(
        request(app).post(`/api/companies/${companyA._id}/telegram/test`),
        tokens.admin
      );
      expect(test.status).toBe(200);
      expect(test.body.success).toBe(true);
    });

    test('admin with social permission denials can still manage telegram', async () => {
      const status = await auth(
        request(app).get(`/api/companies/${companyA._id}/telegram/status`),
        tokens.adminDenied
      );
      expect(status.status).toBe(200);

      const connect = await auth(
        request(app)
          .post(`/api/companies/${companyA._id}/telegram/connect`)
          .send({ channel: '@asefa_media' }),
        tokens.adminDenied
      );
      expect(connect.status).toBe(200);
      expect(connect.body.data.connection.connected).toBe(true);
    });

    test('default member cannot connect a telegram channel', async () => {
      const connect = await auth(
        request(app)
          .post(`/api/companies/${companyA._id}/telegram/connect`)
          .send({ channel: '@asefa_media' }),
        tokens.member
      );
      expect(connect.status).toBe(403);
      expect(connect.body.requiredPermission).toBe('social_accounts.connect');
    });
  });

  describe('telegram disconnect vs delete', () => {
    const seedConnection = (companyId, overrides = {}) =>
      TelegramConnection.create({
        companyId,
        channelId: '-1001234567890',
        channelUsername: 'asefa_media',
        channelTitle: 'Asefa Media',
        chatType: 'channel',
        botId: 123456,
        botUsername: 'asefa_bot',
        status: 'connected',
        connectedBy: users.owner._id,
        connectedAt: new Date(),
        lastVerifiedAt: new Date(),
        ...overrides,
      });

    test('disconnect keeps the record while delete removes it, leaving the company intact', async () => {
      await seedConnection(companyA._id);

      const disconnect = await auth(
        request(app).delete(`/api/companies/${companyA._id}/telegram/connection`),
        tokens.admin
      );
      expect(disconnect.status).toBe(200);
      expect(disconnect.body.data.connection.status).toBe('disconnected');

      const afterDisconnect = await TelegramConnection.findOne({
        companyId: companyA._id,
      });
      expect(afterDisconnect).not.toBeNull();
      expect(afterDisconnect.status).toBe('disconnected');
      expect(afterDisconnect.channelId).toBe('');

      const deleteResponse = await auth(
        request(app).delete(
          `/api/companies/${companyA._id}/telegram/connection/record`
        ),
        tokens.admin
      );
      expect(deleteResponse.status).toBe(200);
      expect(deleteResponse.body.success).toBe(true);

      const afterDelete = await TelegramConnection.findOne({
        companyId: companyA._id,
      });
      expect(afterDelete).toBeNull();

      // The company and other companies' connections are untouched.
      expect(await Company.findById(companyA._id)).not.toBeNull();
    });

    test('admin can delete a connected telegram record without affecting another company', async () => {
      await seedConnection(companyA._id);
      const companyBConnection = await seedConnection(companyB._id, {
        channelUsername: 'other_media',
        channelTitle: 'Other Media',
      });

      const deleteResponse = await auth(
        request(app).delete(
          `/api/companies/${companyA._id}/telegram/connection/record`
        ),
        tokens.admin
      );
      expect(deleteResponse.status).toBe(200);

      expect(
        await TelegramConnection.findOne({ companyId: companyA._id })
      ).toBeNull();
      expect(await Company.findById(companyA._id)).not.toBeNull();

      const untouched = await TelegramConnection.findById(companyBConnection._id);
      expect(untouched).not.toBeNull();
      expect(untouched.channelUsername).toBe('other_media');
      expect(await Company.findById(companyB._id)).not.toBeNull();
    });

    test('admin with social permission denials can still delete telegram records', async () => {
      await seedConnection(companyA._id);

      const deleteResponse = await auth(
        request(app).delete(
          `/api/companies/${companyA._id}/telegram/connection/record`
        ),
        tokens.adminDenied
      );
      expect(deleteResponse.status).toBe(200);
      expect(
        await TelegramConnection.findOne({ companyId: companyA._id })
      ).toBeNull();
    });

    test('default member cannot delete a telegram record', async () => {
      await seedConnection(companyA._id);

      const deleteResponse = await auth(
        request(app).delete(
          `/api/companies/${companyA._id}/telegram/connection/record`
        ),
        tokens.member
      );
      expect(deleteResponse.status).toBe(403);
      expect(deleteResponse.body.requiredPermission).toBe(
        'social_accounts.disconnect'
      );

      const untouched = await TelegramConnection.findOne({
        companyId: companyA._id,
      });
      expect(untouched).not.toBeNull();
      expect(untouched.status).toBe('connected');
    });

    test('a user from another company cannot delete the telegram record', async () => {
      await seedConnection(companyA._id);

      const deleteResponse = await auth(
        request(app).delete(
          `/api/companies/${companyA._id}/telegram/connection/record`
        ),
        tokens.outsider
      );
      // Non-members are treated as if the company does not exist.
      expect(deleteResponse.status).toBe(404);

      const untouched = await TelegramConnection.findOne({
        companyId: companyA._id,
      });
      expect(untouched).not.toBeNull();
      expect(untouched.status).toBe('connected');
    });

    test('deleting a missing telegram record returns 404', async () => {
      const deleteResponse = await auth(
        request(app).delete(
          `/api/companies/${companyA._id}/telegram/connection/record`
        ),
        tokens.admin
      );
      expect(deleteResponse.status).toBe(404);
    });

    test('rejects deleting a telegram record without a session', async () => {
      await seedConnection(companyA._id);

      const deleteResponse = await request(app).delete(
        `/api/companies/${companyA._id}/telegram/connection/record`
      );
      expect(deleteResponse.status).toBe(401);

      const untouched = await TelegramConnection.findOne({
        companyId: companyA._id,
      });
      expect(untouched).not.toBeNull();
    });
  });
});
