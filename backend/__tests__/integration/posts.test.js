process.env.JWT_SECRET = 'test-secret-posts-management';

jest.mock('../../services/telegram/telegramPublisher', () => ({
  publishPostToTelegram: jest.fn(),
}));

const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { publishPostToTelegram } = require('../../services/telegram/telegramPublisher');
const generateToken = require('../../utils/generateToken');
const User = require('../../models/User');
const Company = require('../../models/Company');
const CompanyMember = require('../../models/CompanyMember');
const TelegramConnection = require('../../models/TelegramConnection');
const Post = require('../../models/Post');
const postRoutes = require('../../routes/postRoutes');
const publishRoutes = require('../../routes/publishRoutes');

jest.setTimeout(60000);

const app = express();
app.use(express.json());
app.use('/api/posts', postRoutes);
app.use('/api/publish', publishRoutes);
app.use((req, res) => res.status(404).json({ success: false, message: 'Not found' }));

const futureDate = () => new Date(Date.now() + 60 * 60 * 1000);

describe('company posts management', () => {
  let mongod;
  let users;
  let tokens;
  let companyA;
  let companyB;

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
      title: 'Post title',
      content: 'Post content',
      platform: 'telegram',
      platforms: ['telegram'],
      createdBy: users.owner._id,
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
      TelegramConnection.deleteMany({}),
      Post.deleteMany({}),
    ]);

    jest.clearAllMocks();

    publishPostToTelegram.mockResolvedValue({
      ok: true,
      code: 'published',
      httpStatus: 200,
      messageId: 77,
      postId: 'post-id',
    });

    users = {
      owner: await createUser('owner@example.com'),
      editor: await createUser('editor@example.com'),
      approver: await createUser('approver@example.com'),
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
    await membership(users.approver._id, companyA._id, {
      role: 'member',
      permissionPreset: 'approver',
    });
    await membership(users.publisher._id, companyA._id, {
      role: 'member',
      permissionPreset: 'publisher',
    });
    await membership(users.outsider._id, companyB._id, { role: 'owner' });

    await TelegramConnection.create({
      companyId: companyA._id,
      channelId: '-1001234567890',
      channelTitle: 'Asefa Media',
      status: 'connected',
      connectedBy: users.owner._id,
      connectedAt: new Date(),
    });
  });

  describe('listing and company isolation', () => {
    test('requires authentication', async () => {
      const res = await request(app).get(`/api/posts/${companyA._id}`);
      expect(res.status).toBe(401);
    });

    test('rejects non-members without revealing the company', async () => {
      const res = await auth(
        request(app).get(`/api/posts/${companyA._id}`),
        tokens.outsider
      );
      expect(res.status).toBe(404);
    });

    test('lists only posts from the requested company with author names', async () => {
      await createPost(companyA._id);
      await createPost(companyB._id);

      const res = await auth(
        request(app).get(`/api/posts/${companyA._id}`),
        tokens.editor
      );

      expect(res.status).toBe(200);
      expect(res.body.data.total).toBe(1);
      expect(res.body.data.posts[0].companyId).toBe(String(companyA._id));
      expect(res.body.data.posts[0].createdByName).toBe('owner');
    });

    test('does not expose posts across companies by id', async () => {
      const foreignPost = await createPost(companyB._id);

      const res = await auth(
        request(app).get(`/api/posts/${companyA._id}/${foreignPost._id}`),
        tokens.owner
      );

      expect(res.status).toBe(404);
    });

    test('supports oldest/newest sorting', async () => {
      const older = await createPost(companyA._id, { title: 'Older' });
      const newer = await createPost(companyA._id, { title: 'Newer' });

      await Post.collection.updateOne(
        { _id: older._id },
        { $set: { createdAt: new Date('2026-01-01T00:00:00.000Z') } }
      );
      await Post.collection.updateOne(
        { _id: newer._id },
        { $set: { createdAt: new Date('2026-02-01T00:00:00.000Z') } }
      );

      const newestFirst = await auth(
        request(app).get(`/api/posts/${companyA._id}?sort=newest`),
        tokens.owner
      );
      expect(newestFirst.body.data.posts.map((post) => post.title)).toEqual([
        'Newer',
        'Older',
      ]);

      const oldestFirst = await auth(
        request(app).get(`/api/posts/${companyA._id}?sort=oldest`),
        tokens.owner
      );
      expect(oldestFirst.body.data.posts.map((post) => post.title)).toEqual([
        'Older',
        'Newer',
      ]);

      const invalid = await auth(
        request(app).get(`/api/posts/${companyA._id}?sort=random`),
        tokens.owner
      );
      expect(invalid.status).toBe(400);
    });

    test('filters by created date range and validates the format', async () => {
      const january = await createPost(companyA._id, { title: 'January' });
      await createPost(companyA._id, { title: 'February' });

      await Post.collection.updateOne(
        { _id: january._id },
        { $set: { createdAt: new Date('2026-01-15T12:00:00.000Z') } }
      );

      const inRange = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?from=2026-01-01&to=2026-01-31`
        ),
        tokens.owner
      );
      expect(inRange.body.data.posts.map((post) => post.title)).toEqual([
        'January',
      ]);

      const outOfRange = await auth(
        request(app).get(`/api/posts/${companyA._id}?from=2027-01-01`),
        tokens.owner
      );
      expect(outOfRange.body.data.total).toBe(0);

      const invalid = await auth(
        request(app).get(`/api/posts/${companyA._id}?from=not-a-date`),
        tokens.owner
      );
      expect(invalid.status).toBe(400);

      const reversed = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?from=2026-03-01&to=2026-01-01`
        ),
        tokens.owner
      );
      expect(reversed.status).toBe(400);
    });
  });

  describe('create, edit and delete', () => {
    test('creates a draft through the permissioned endpoint', async () => {
      const res = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}`)
          .send({
            title: 'Launch',
            topic: 'Product',
            content: 'We are live',
            platform: 'telegram',
            platforms: ['telegram'],
          }),
        tokens.editor
      );

      expect(res.status).toBe(201);
      expect(res.body.data.post.status).toBe('draft');
      expect(res.body.data.post.companyId).toBe(String(companyA._id));

      const stored = await Post.findById(res.body.data.post.id).lean();
      expect(stored.status).toBe('draft');
      expect(String(stored.createdBy)).toBe(String(users.editor._id));
    });

    test('rejects a publish-only member from creating posts', async () => {
      const res = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}`)
          .send({ content: 'Nope' }),
        tokens.publisher
      );

      expect(res.status).toBe(403);
    });

    test('edits a draft and blocks members without posts.edit', async () => {
      const post = await createPost(companyA._id);

      const ownerEdit = await auth(
        request(app)
          .patch(`/api/posts/${companyA._id}/${post._id}`)
          .send({ title: 'Updated title' }),
        tokens.editor
      );
      expect(ownerEdit.status).toBe(200);
      expect(ownerEdit.body.data.post.title).toBe('Updated title');

      const publisherEdit = await auth(
        request(app)
          .patch(`/api/posts/${companyA._id}/${post._id}`)
          .send({ title: 'Nope' }),
        tokens.publisher
      );
      expect(publisherEdit.status).toBe(403);
    });

    test('deletes drafts and published records but never an in-flight post', async () => {
      const draft = await createPost(companyA._id);
      const published = await createPost(companyA._id, {
        status: 'published',
        publishedAt: new Date(),
      });
      const publishing = await createPost(companyA._id, {
        status: 'publishing',
      });

      const deleteDraft = await auth(
        request(app).delete(`/api/posts/${companyA._id}/${draft._id}`),
        tokens.editor
      );
      expect(deleteDraft.status).toBe(200);
      expect(await Post.findById(draft._id)).toBeNull();

      const deletePublished = await auth(
        request(app).delete(`/api/posts/${companyA._id}/${published._id}`),
        tokens.owner
      );
      expect(deletePublished.status).toBe(200);
      expect(await Post.findById(published._id)).toBeNull();

      const deletePublishing = await auth(
        request(app).delete(`/api/posts/${companyA._id}/${publishing._id}`),
        tokens.owner
      );
      expect(deletePublishing.status).toBe(403);
      expect(await Post.findById(publishing._id)).not.toBeNull();
    });
  });

  describe('approval workflow', () => {
    test('submits, approves, and enforces status transitions', async () => {
      const post = await createPost(companyA._id);

      const submit = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/submit`),
        tokens.editor
      );
      expect(submit.status).toBe(200);
      expect(submit.body.data.post.status).toBe('pending_approval');

      const approve = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}/${post._id}/approve`),
        tokens.approver
      );
      expect(approve.status).toBe(200);
      expect(approve.body.data.post.status).toBe('approved');

      const doubleApprove = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/approve`),
        tokens.approver
      );
      expect(doubleApprove.status).toBe(409);
    });

    test('stores a rejection reason, allows resubmission, and clears it on approval', async () => {
      const post = await createPost(companyA._id, {
        status: 'pending_approval',
      });

      const reject = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}/${post._id}/reject`)
          .send({ reason: 'Add pricing details' }),
        tokens.approver
      );
      expect(reject.status).toBe(200);
      expect(reject.body.data.post.status).toBe('rejected');
      expect(reject.body.data.post.rejectionReason).toBe('Add pricing details');

      const listed = await auth(
        request(app).get(`/api/posts/${companyA._id}/${post._id}`),
        tokens.editor
      );
      expect(listed.body.data.post.rejectionReason).toBe('Add pricing details');

      const resubmit = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/submit`),
        tokens.editor
      );
      expect(resubmit.status).toBe(200);

      const approve = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/approve`),
        tokens.approver
      );
      expect(approve.status).toBe(200);
      expect(approve.body.data.post.rejectionReason).toBe('');
    });

    test('rejects an oversized rejection reason', async () => {
      const post = await createPost(companyA._id, {
        status: 'pending_approval',
      });

      const res = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}/${post._id}/reject`)
          .send({ reason: 'x'.repeat(1001) }),
        tokens.approver
      );

      expect(res.status).toBe(400);
    });

    test('blocks members without approval permissions', async () => {
      const post = await createPost(companyA._id, {
        status: 'pending_approval',
      });

      const res = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/approve`),
        tokens.editor
      );

      expect(res.status).toBe(403);
    });
  });

  describe('scheduling', () => {
    test('schedules an approved post in the future', async () => {
      const post = await createPost(companyA._id, { status: 'approved' });
      const scheduledAt = futureDate();

      const res = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}/${post._id}/schedule`)
          .send({ scheduledAt: scheduledAt.toISOString() }),
        tokens.owner
      );

      expect(res.status).toBe(200);
      expect(res.body.data.post.status).toBe('scheduled');
      expect(new Date(res.body.data.post.scheduledAt).getTime()).toBe(
        scheduledAt.getTime()
      );
    });

    test('validates status and scheduling dates', async () => {
      const draft = await createPost(companyA._id);

      const wrongStatus = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}/${draft._id}/schedule`)
          .send({ scheduledAt: futureDate().toISOString() }),
        tokens.owner
      );
      expect(wrongStatus.status).toBe(409);

      const approved = await createPost(companyA._id, { status: 'approved' });

      const past = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}/${approved._id}/schedule`)
          .send({ scheduledAt: new Date(Date.now() - 60000).toISOString() }),
        tokens.owner
      );
      expect(past.status).toBe(400);

      const missing = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}/${approved._id}/schedule`)
          .send({}),
        tokens.owner
      );
      expect(missing.status).toBe(400);
    });

    test('requires posts.schedule permission', async () => {
      const post = await createPost(companyA._id, { status: 'approved' });

      const res = await auth(
        request(app)
          .post(`/api/posts/${companyA._id}/${post._id}/schedule`)
          .send({ scheduledAt: futureDate().toISOString() }),
        tokens.editor
      );

      expect(res.status).toBe(403);
    });
  });

  describe('Telegram publishing', () => {
    test('publishes an approved post through the existing publisher service', async () => {
      const post = await createPost(companyA._id, { status: 'approved' });

      const res = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/publish`),
        tokens.publisher
      );

      expect(res.status).toBe(200);
      expect(publishPostToTelegram).toHaveBeenCalledWith(
        expect.objectContaining({
          postId: String(post._id),
          companyId: String(companyA._id),
          trigger: 'manual',
          actorUserId: users.publisher._id,
        })
      );
    });

    test('propagates duplicate publication conflicts from the publisher', async () => {
      const post = await createPost(companyA._id, { status: 'published' });
      publishPostToTelegram.mockResolvedValue({
        ok: false,
        code: 'conflict',
        httpStatus: 409,
        message:
          'Post is not eligible for publishing or is already being published',
      });

      const res = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/publish`),
        tokens.owner
      );

      expect(res.status).toBe(409);
    });

    test('requires posts.publish permission', async () => {
      const post = await createPost(companyA._id, { status: 'approved' });

      const res = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/publish`),
        tokens.editor
      );

      expect(res.status).toBe(403);
    });

    test('retries only failed publishes', async () => {
      const failed = await createPost(companyA._id, {
        status: 'publish_failed',
        lastPublishError: 'rate_limited',
      });

      const retry = await auth(
        request(app)
          .post(`/api/publish/${failed._id}/retry`)
          .send({ platform: 'telegram', platforms: ['telegram'] }),
        tokens.publisher
      );

      expect(retry.status).toBe(200);
      expect(publishPostToTelegram).toHaveBeenCalled();

      const stored = await Post.findById(failed._id).lean();
      expect(stored.status).toBe('approved');
      expect(stored.lastPublishError).toBe('');
    });

    test('never republishes an already published post via retry', async () => {
      const published = await createPost(companyA._id, {
        status: 'published',
        publishedAt: new Date(),
      });

      const retry = await auth(
        request(app)
          .post(`/api/publish/${published._id}/retry`)
          .send({ platform: 'telegram', platforms: ['telegram'] }),
        tokens.publisher
      );

      expect(retry.status).toBe(409);
      expect(publishPostToTelegram).not.toHaveBeenCalled();

      const stored = await Post.findById(published._id).lean();
      expect(stored.status).toBe('published');
    });
  });

  describe('statistics', () => {
    test('returns company-scoped status counts', async () => {
      await createPost(companyA._id);
      await createPost(companyA._id);
      await createPost(companyA._id, { status: 'pending_approval' });
      await createPost(companyA._id, { status: 'published' });
      await createPost(companyA._id, { status: 'publish_failed' });
      await createPost(companyB._id, { status: 'published' });

      const res = await auth(
        request(app).get(`/api/posts/${companyA._id}/stats`),
        tokens.approver
      );

      expect(res.status).toBe(200);
      expect(res.body.data.total).toBe(5);
      expect(res.body.data.byStatus.draft).toBe(2);
      expect(res.body.data.byStatus.pending_approval).toBe(1);
      expect(res.body.data.byStatus.published).toBe(1);
      expect(res.body.data.byStatus.publish_failed).toBe(1);
      expect(res.body.data.byStatus.scheduled).toBe(0);
    });

    test('keeps statistics company-scoped for non-members', async () => {
      const res = await auth(
        request(app).get(`/api/posts/${companyA._id}/stats`),
        tokens.outsider
      );

      expect(res.status).toBe(404);
    });
  });
});
