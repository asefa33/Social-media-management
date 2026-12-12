process.env.JWT_SECRET = 'test-secret-published-posts';

jest.mock('../../services/telegram/telegramClient', () => {
  const actual = jest.requireActual('../../services/telegram/telegramClient');

  return {
    getBot: jest.fn(),
    isConfigured: jest.fn(),
    extractErrorCode: actual.extractErrorCode,
    categorizeTelegramError: actual.categorizeTelegramError,
  };
});

const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const {
  getBot,
  isConfigured,
} = require('../../services/telegram/telegramClient');
const generateToken = require('../../utils/generateToken');
const User = require('../../models/User');
const Company = require('../../models/Company');
const CompanyMember = require('../../models/CompanyMember');
const Post = require('../../models/Post');
const postRoutes = require('../../routes/postRoutes');

jest.setTimeout(60000);

const app = express();
app.use(express.json());
app.use('/api/posts', postRoutes);
app.use((req, res) => res.status(404).json({ success: false, message: 'Not found' }));

describe('published posts management', () => {
  let mongod;
  let users;
  let tokens;
  let companyA;
  let companyB;
  let fakeBot;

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

  const createPost = (companyId, overrides = {}) =>
    Post.create({
      companyId,
      title: 'Published post',
      content: 'Published content',
      platform: 'telegram',
      platforms: ['telegram'],
      createdBy: users.owner._id,
      ...overrides,
    });

  const createPublished = (companyId, overrides = {}) =>
    createPost(companyId, {
      status: 'published',
      publishedAt: new Date(),
      ...overrides,
    });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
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
      Post.deleteMany({}),
    ]);

    jest.clearAllMocks();

    fakeBot = {
      telegram: {
        getMe: jest.fn().mockResolvedValue({ id: 555, username: 'asefa_bot' }),
        getChatMember: jest.fn().mockResolvedValue({
          status: 'administrator',
          can_delete_messages: true,
        }),
        deleteMessage: jest.fn().mockResolvedValue(true),
      },
    };

    getBot.mockReturnValue(fakeBot);
    isConfigured.mockReturnValue(true);

    users = {
      owner: await createUser('owner@example.com'),
      editor: await createUser('editor@example.com'),
      publisher: await createUser('publisher@example.com'),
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
    await membership(users.editor._id, companyA._id, {
      role: 'member',
      permissionPreset: 'editor',
    });
    await membership(users.publisher._id, companyA._id, {
      role: 'member',
      permissionPreset: 'publisher',
    });
    await membership(users.outsider._id, companyB._id, { role: 'owner' });
  });

  describe('listing, search, filters, and pagination', () => {
    test('requires authentication', async () => {
      const res = await request(app).get(`/api/posts/${companyA._id}`);
      expect(res.status).toBe(401);
    });

    test('excludes archived posts by default and exposes them with archived=only', async () => {
      await createPublished(companyA._id, { title: 'Active' });
      await createPublished(companyA._id, {
        title: 'Archived',
        archivedAt: new Date(),
        archivedBy: users.owner._id,
      });

      const defaultList = await auth(
        request(app).get(`/api/posts/${companyA._id}?status=published`),
        tokens.owner
      );
      expect(defaultList.status).toBe(200);
      expect(defaultList.body.data.posts.map((post) => post.title)).toEqual([
        'Active',
      ]);

      const archivedOnly = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?status=published&archived=only`
        ),
        tokens.owner
      );
      expect(archivedOnly.body.data.posts.map((post) => post.title)).toEqual([
        'Archived',
      ]);
      expect(archivedOnly.body.data.posts[0].archivedAt).toBeTruthy();

      const all = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?status=published&archived=all`
        ),
        tokens.owner
      );
      expect(all.body.data.total).toBe(2);

      const invalid = await auth(
        request(app).get(`/api/posts/${companyA._id}?archived=maybe`),
        tokens.owner
      );
      expect(invalid.status).toBe(400);
    });

    test('filters by publishedAt and sorts by publishedAt', async () => {
      await createPublished(companyA._id, {
        title: 'January',
        publishedAt: new Date('2026-01-10T10:00:00.000Z'),
      });
      await createPublished(companyA._id, {
        title: 'July',
        publishedAt: new Date('2026-07-10T10:00:00.000Z'),
      });

      const filtered = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?status=published&dateField=publishedAt&from=2026-06-01`
        ),
        tokens.owner
      );
      expect(filtered.body.data.posts.map((post) => post.title)).toEqual([
        'July',
      ]);

      const oldest = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?status=published&sort=oldest&sortBy=publishedAt`
        ),
        tokens.owner
      );
      expect(oldest.body.data.posts.map((post) => post.title)).toEqual([
        'January',
        'July',
      ]);

      const invalidField = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?dateField=updatedAt`
        ),
        tokens.owner
      );
      expect(invalidField.status).toBe(400);

      const invalidSortField = await auth(
        request(app).get(`/api/posts/${companyA._id}?sortBy=title`),
        tokens.owner
      );
      expect(invalidSortField.status).toBe(400);
    });

    test('searches title or content and filters by platform', async () => {
      await createPublished(companyA._id, {
        title: 'Launch announcement',
        content: 'Our new product ships today',
        platform: 'telegram',
        platforms: ['telegram'],
      });
      await createPublished(companyA._id, {
        title: 'Hiring',
        content: 'We are hiring designers',
        platform: 'facebook',
        platforms: ['facebook'],
      });

      const search = await auth(
        request(app).get(`/api/posts/${companyA._id}?q=designers`),
        tokens.owner
      );
      expect(search.body.data.posts.map((post) => post.title)).toEqual([
        'Hiring',
      ]);

      const platform = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?platform=facebook&status=published`
        ),
        tokens.owner
      );
      expect(platform.body.data.posts.map((post) => post.title)).toEqual([
        'Hiring',
      ]);
    });

    test('paginates published posts', async () => {
      for (let index = 1; index <= 3; index += 1) {
        await createPublished(companyA._id, {
          title: `Post ${index}`,
          publishedAt: new Date(`2026-03-0${index}T10:00:00.000Z`),
        });
      }

      const pageTwo = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?status=published&limit=2&page=2&sort=oldest`
        ),
        tokens.owner
      );

      expect(pageTwo.status).toBe(200);
      expect(pageTwo.body.data.total).toBe(3);
      expect(pageTwo.body.data.posts).toHaveLength(1);
      expect(pageTwo.body.data.posts[0].title).toBe('Post 3');
    });
  });

  describe('statistics', () => {
    test('returns real counts for published, today, month, failed, archived, and platforms', async () => {
      const now = new Date();
      const lastMonth = new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000);

      await createPublished(companyA._id, {
        platforms: ['telegram', 'facebook'],
        platform: 'telegram',
        publishedAt: now,
      });
      await createPublished(companyA._id, {
        platforms: ['telegram'],
        platform: 'telegram',
        publishedAt: lastMonth,
      });
      await createPublished(companyA._id, {
        title: 'Archived',
        platforms: ['telegram'],
        platform: 'telegram',
        archivedAt: new Date(),
      });
      await createPost(companyA._id, {
        title: 'Failed',
        status: 'publish_failed',
        platforms: ['facebook'],
        platform: 'facebook',
      });
      await createPost(companyA._id, { title: 'Draft', status: 'draft' });
      await createPublished(companyB._id, { title: 'Foreign' });

      const res = await auth(
        request(app).get(`/api/posts/${companyA._id}/stats`),
        tokens.owner
      );

      expect(res.status).toBe(200);
      expect(res.body.data.published.total).toBe(2);
      expect(res.body.data.published.today).toBe(1);
      expect(res.body.data.published.thisMonth).toBe(1);
      expect(res.body.data.published.failed).toBe(1);
      expect(res.body.data.archived).toBe(1);
      expect(res.body.data.published.byPlatform).toEqual({
        telegram: 2,
        facebook: 1,
      });
    });
  });

  describe('archive and restore', () => {
    test('archives a published post and hides it from the default list', async () => {
      const post = await createPublished(companyA._id);

      const res = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/archive`),
        tokens.editor
      );

      expect(res.status).toBe(200);
      expect(res.body.data.post.archivedAt).toBeTruthy();
      expect(res.body.data.post.archivedByName).toBe('editor');

      const stored = await Post.findById(post._id).lean();
      expect(stored.archivedAt).toBeInstanceOf(Date);

      const list = await auth(
        request(app).get(`/api/posts/${companyA._id}?status=published`),
        tokens.owner
      );
      expect(list.body.data.total).toBe(0);
    });

    test('restores an archived post', async () => {
      const post = await createPublished(companyA._id, {
        archivedAt: new Date(),
        archivedBy: users.owner._id,
      });

      const res = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/restore`),
        tokens.editor
      );

      expect(res.status).toBe(200);
      expect(res.body.data.post.archivedAt).toBeNull();

      const stored = await Post.findById(post._id).lean();
      expect(stored.archivedAt).toBeNull();
      expect(stored.archivedBy ?? null).toBeNull();
    });

    test('rejects archive for non-published or already archived posts', async () => {
      const draft = await createPost(companyA._id, { status: 'draft' });
      const archived = await createPublished(companyA._id, {
        archivedAt: new Date(),
      });

      const draftRes = await auth(
        request(app).post(`/api/posts/${companyA._id}/${draft._id}/archive`),
        tokens.owner
      );
      expect(draftRes.status).toBe(409);

      const archivedRes = await auth(
        request(app).post(
          `/api/posts/${companyA._id}/${archived._id}/archive`
        ),
        tokens.owner
      );
      expect(archivedRes.status).toBe(409);

      const restoreRes = await auth(
        request(app).post(
          `/api/posts/${companyA._id}/${draft._id}/restore`
        ),
        tokens.owner
      );
      expect(restoreRes.status).toBe(409);
    });

    test('requires posts.edit for archive and restore', async () => {
      const post = await createPublished(companyA._id);

      const archiveRes = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/archive`),
        tokens.publisher
      );
      expect(archiveRes.status).toBe(403);

      const archiveCrossCompany = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/restore`),
        tokens.outsider
      );
      expect(archiveCrossCompany.status).toBe(404);
    });
  });

  describe('delete from app', () => {
    test('deletes a published post record for users with posts.delete', async () => {
      const post = await createPublished(companyA._id);

      const res = await auth(
        request(app).delete(`/api/posts/${companyA._id}/${post._id}`),
        tokens.owner
      );

      expect(res.status).toBe(200);
      expect(await Post.findById(post._id)).toBeNull();
    });

    test('rejects deletion for users without posts.delete', async () => {
      const post = await createPublished(companyA._id);

      const res = await auth(
        request(app).delete(`/api/posts/${companyA._id}/${post._id}`),
        tokens.publisher
      );

      expect(res.status).toBe(403);
      expect(await Post.findById(post._id)).not.toBeNull();
    });

    test('rejects deleting a post that is currently publishing', async () => {
      const post = await createPost(companyA._id, { status: 'publishing' });

      const res = await auth(
        request(app).delete(`/api/posts/${companyA._id}/${post._id}`),
        tokens.owner
      );

      expect(res.status).toBe(403);
      expect(await Post.findById(post._id)).not.toBeNull();
    });

    test('does not allow deleting posts across companies', async () => {
      const foreignPost = await createPublished(companyB._id);

      const res = await auth(
        request(app).delete(
          `/api/posts/${companyA._id}/${foreignPost._id}`
        ),
        tokens.owner
      );

      expect(res.status).toBe(404);
      expect(await Post.findById(foreignPost._id)).not.toBeNull();
    });
  });

  describe('delete from Telegram', () => {
    test('requires authentication', async () => {
      const post = await createPublished(companyA._id, {
        telegramChatId: '-1001234567890',
        telegramMessageId: 42,
      });

      const res = await request(app).delete(
        `/api/posts/${companyA._id}/${post._id}/telegram-message`
      );

      expect(res.status).toBe(401);
      expect(fakeBot.telegram.deleteMessage).not.toHaveBeenCalled();
    });

    test('deletes the Telegram message and keeps the local record marked', async () => {
      const post = await createPublished(companyA._id, {
        telegramChatId: '-1001234567890',
        telegramMessageId: 42,
      });

      const res = await auth(
        request(app).delete(
          `/api/posts/${companyA._id}/${post._id}/telegram-message`
        ),
        tokens.owner
      );

      expect(res.status).toBe(200);
      expect(fakeBot.telegram.getChatMember).toHaveBeenCalledWith(
        -1001234567890,
        555
      );
      expect(fakeBot.telegram.deleteMessage).toHaveBeenCalledWith(
        -1001234567890,
        42
      );

      const stored = await Post.findById(post._id).lean();
      expect(stored).not.toBeNull();
      expect(stored.telegramMessageDeletedAt).toBeInstanceOf(Date);

      const secondAttempt = await auth(
        request(app).delete(
          `/api/posts/${companyA._id}/${post._id}/telegram-message`
        ),
        tokens.owner
      );
      expect(secondAttempt.status).toBe(409);
      expect(fakeBot.telegram.deleteMessage).toHaveBeenCalledTimes(1);
    });

    test('rejects posts without a stored Telegram message reference', async () => {
      const post = await createPublished(companyA._id, {
        telegramMessageId: null,
      });

      const res = await auth(
        request(app).delete(
          `/api/posts/${companyA._id}/${post._id}/telegram-message`
        ),
        tokens.owner
      );

      expect(res.status).toBe(409);
      expect(fakeBot.telegram.deleteMessage).not.toHaveBeenCalled();
    });

    test('blocks deletion when the bot lacks permission and does not touch the record', async () => {
      fakeBot.telegram.getChatMember.mockResolvedValue({
        status: 'administrator',
        can_delete_messages: false,
      });

      const post = await createPublished(companyA._id, {
        telegramChatId: '-1001234567890',
        telegramMessageId: 42,
      });

      const res = await auth(
        request(app).delete(
          `/api/posts/${companyA._id}/${post._id}/telegram-message`
        ),
        tokens.owner
      );

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('missing_permission');
      expect(fakeBot.telegram.deleteMessage).not.toHaveBeenCalled();

      const stored = await Post.findById(post._id).lean();
      expect(stored.telegramMessageDeletedAt).toBeNull();
    });

    test('maps Telegram API failures and leaves the record unchanged', async () => {
      fakeBot.telegram.deleteMessage.mockRejectedValue({
        response: { error_code: 400, description: 'Bad Request: message too old' },
      });

      const post = await createPublished(companyA._id, {
        telegramChatId: '-1001234567890',
        telegramMessageId: 42,
      });

      const res = await auth(
        request(app).delete(
          `/api/posts/${companyA._id}/${post._id}/telegram-message`
        ),
        tokens.owner
      );

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('cannot_delete');

      const stored = await Post.findById(post._id).lean();
      expect(stored.telegramMessageDeletedAt).toBeNull();
    });

    test('requires posts.delete and enforces company isolation', async () => {
      const post = await createPublished(companyA._id, {
        telegramChatId: '-1001234567890',
        telegramMessageId: 42,
      });

      const forbidden = await auth(
        request(app).delete(
          `/api/posts/${companyA._id}/${post._id}/telegram-message`
        ),
        tokens.publisher
      );
      expect(forbidden.status).toBe(403);

      const foreignPost = await createPublished(companyB._id, {
        telegramChatId: '-1001234567890',
        telegramMessageId: 42,
      });

      const crossCompany = await auth(
        request(app).delete(
          `/api/posts/${companyA._id}/${foreignPost._id}/telegram-message`
        ),
        tokens.owner
      );
      expect(crossCompany.status).toBe(404);

      expect(fakeBot.telegram.deleteMessage).not.toHaveBeenCalled();
    });
  });
});
