process.env.JWT_SECRET = 'test-secret-scheduling';

const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const generateToken = require('../../utils/generateToken');
const User = require('../../models/User');
const Company = require('../../models/Company');
const CompanyMember = require('../../models/CompanyMember');
const TelegramConnection = require('../../models/TelegramConnection');
const SocialAccount = require('../../models/SocialAccount');
const Post = require('../../models/Post');
const postRoutes = require('../../routes/postRoutes');
const { zonedDateTimeToUtc } = require('../../utils/scheduleTime');
const {
  publishDueScheduledPosts,
} = require('../../services/telegram/telegramScheduler');

jest.setTimeout(60000);

const app = express();
app.use(express.json());
app.use('/api/posts', postRoutes);
app.use((req, res) => res.status(404).json({ success: false, message: 'Not found' }));

const futureIso = (offsetMs = 60 * 60 * 1000) =>
  new Date(Date.now() + offsetMs).toISOString();

describe('post scheduling', () => {
  let mongod;
  let users;
  let tokens;
  let companyA;
  let companyB;

  const createUser = (email) =>
    User.create({ name: email.split('@')[0], email, password: 'Password123!' });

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
      title: 'Launch post',
      content: 'We are live',
      platform: 'telegram',
      platforms: ['telegram'],
      createdBy: users.owner._id,
      ...overrides,
    });

  const scheduleRequest = (companyId, postId, token, body) =>
    auth(
      request(app)
        .post(`/api/posts/${companyId}/${postId}/schedule`)
        .send(body),
      token
    );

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
      SocialAccount.deleteMany({}),
      Post.deleteMany({}),
    ]);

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

    await TelegramConnection.create({
      companyId: companyA._id,
      channelId: '-1001234567890',
      channelUsername: 'asefa_channel',
      channelTitle: 'Asefa Media',
      status: 'connected',
      connectedBy: users.owner._id,
      connectedAt: new Date(),
    });
  });

  describe('creating a schedule', () => {
    test('schedules an approved post from a local time and stores UTC', async () => {
      const post = await createPost(companyA._id, { status: 'approved' });
      const target = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      const date = target.toISOString().slice(0, 10);

      const res = await scheduleRequest(companyA._id, post._id, tokens.owner, {
        date,
        time: '12:00',
        timezone: 'America/New_York',
        platform: 'telegram',
      });

      expect(res.status).toBe(200);
      expect(res.body.data.post.status).toBe('scheduled');
      expect(res.body.data.post.scheduleTimezone).toBe('America/New_York');
      expect(res.body.data.post.schedulePlatform).toBe('telegram');
      expect(res.body.data.post.schedulingStatus).toBe('scheduled');

      const stored = await Post.findById(post._id).lean();
      const expectedUtc = zonedDateTimeToUtc(date, '12:00', 'America/New_York');
      expect(stored.scheduledAt.getTime()).toBe(expectedUtc.getTime());
      expect(stored.publishAttempts).toBe(0);
    });

    test('accepts an absolute UTC timestamp for compatibility', async () => {
      const post = await createPost(companyA._id, { status: 'approved' });
      const scheduledAt = futureIso();

      const res = await scheduleRequest(companyA._id, post._id, tokens.owner, {
        scheduledAt,
      });

      expect(res.status).toBe(200);
      expect(new Date(res.body.data.post.scheduledAt).toISOString()).toBe(
        scheduledAt
      );
    });

    test.each(['draft', 'pending_approval', 'rejected', 'scheduled'])(
      'refuses to schedule a %s post',
      async (status) => {
        const post = await createPost(companyA._id, {
          status,
          scheduledAt: status === 'scheduled' ? futureIso() : undefined,
        });

        const res = await scheduleRequest(companyA._id, post._id, tokens.owner, {
          scheduledAt: futureIso(),
        });

        expect(res.status).toBe(409);
      }
    );

    test('validates the scheduled time', async () => {
      const post = await createPost(companyA._id, { status: 'approved' });

      const past = await scheduleRequest(companyA._id, post._id, tokens.owner, {
        scheduledAt: new Date(Date.now() - 60000).toISOString(),
      });
      expect(past.status).toBe(400);

      const invalidDate = await scheduleRequest(
        companyA._id,
        post._id,
        tokens.owner,
        { scheduleAt: futureIso(), date: '2026-02-30', time: '10:00', timezone: 'UTC' }
      );
      expect(invalidDate.status).toBe(400);

      const missingTimezone = await scheduleRequest(
        companyA._id,
        post._id,
        tokens.owner,
        { date: '2030-01-01', time: '10:00' }
      );
      expect(missingTimezone.status).toBe(400);

      const invalidTimezone = await scheduleRequest(
        companyA._id,
        post._id,
        tokens.owner,
        { date: '2030-01-01', time: '10:00', timezone: 'Not/AZone' }
      );
      expect(invalidTimezone.status).toBe(400);

      const dstGap = await scheduleRequest(
        companyA._id,
        post._id,
        tokens.owner,
        {
          date: '2027-03-14',
          time: '02:30',
          timezone: 'America/New_York',
        }
      );
      expect(dstGap.status).toBe(400);

      const missing = await scheduleRequest(companyA._id, post._id, tokens.owner, {});
      expect(missing.status).toBe(400);
    });

    test('rejects empty content and unconfigured or unsupported platforms', async () => {
      const empty = await createPost(companyA._id, {
        status: 'approved',
        content: '   ',
      });
      const emptyRes = await scheduleRequest(companyA._id, empty._id, tokens.owner, {
        scheduledAt: futureIso(),
      });
      expect(emptyRes.status).toBe(409);

      const post = await createPost(companyA._id, { status: 'approved' });

      const unsupported = await scheduleRequest(
        companyA._id,
        post._id,
        tokens.owner,
        { scheduledAt: futureIso(), platform: 'myspace' }
      );
      expect(unsupported.status).toBe(400);

      const unconfigured = await scheduleRequest(
        companyA._id,
        post._id,
        tokens.owner,
        { scheduledAt: futureIso(), platform: 'linkedin' }
      );
      expect(unconfigured.status).toBe(400);
    });

    test('rejects disconnected Telegram and unavailable social targets', async () => {
      await TelegramConnection.updateOne(
        { companyId: companyA._id },
        { $set: { status: 'disconnected' } }
      );

      const post = await createPost(companyA._id, { status: 'approved' });
      const telegram = await scheduleRequest(companyA._id, post._id, tokens.owner, {
        scheduledAt: futureIso(),
      });
      expect(telegram.status).toBe(409);

      const socialPost = await createPost(companyA._id, {
        status: 'approved',
        platform: 'facebook',
        platforms: ['facebook'],
      });
      const noAccount = await scheduleRequest(
        companyA._id,
        socialPost._id,
        tokens.owner,
        { scheduledAt: futureIso(), platform: 'facebook' }
      );
      expect(noAccount.status).toBe(409);

      const account = await SocialAccount.create({
        companyId: companyA._id,
        platform: 'facebook',
        platformAccountId: 'page-1',
        accountName: 'Asefa Page',
        accessToken: 'encrypted-token',
        status: 'connected',
        isActive: true,
        connectedBy: users.owner._id,
      });

      const ok = await scheduleRequest(companyA._id, socialPost._id, tokens.owner, {
        scheduledAt: futureIso(),
        platform: 'facebook',
        accountId: String(account._id),
      });
      expect(ok.status).toBe(200);
      expect(ok.body.data.post.scheduleAccountId).toBe(String(account._id));

      const expired = await createPost(companyA._id, {
        status: 'approved',
        platform: 'facebook',
        platforms: ['facebook'],
      });
      await SocialAccount.updateOne(
        { _id: account._id },
        { $set: { tokenExpiresAt: new Date(Date.now() - 60000) } }
      );

      const expiredRes = await scheduleRequest(
        companyA._id,
        expired._id,
        tokens.owner,
        { scheduledAt: futureIso(), platform: 'facebook' }
      );
      expect(expiredRes.status).toBe(409);
    });

    test('enforces permissions and company isolation', async () => {
      const post = await createPost(companyA._id, { status: 'approved' });

      const forbidden = await scheduleRequest(
        companyA._id,
        post._id,
        tokens.editor,
        { scheduledAt: futureIso() }
      );
      expect(forbidden.status).toBe(403);

      const outsider = await scheduleRequest(
        companyA._id,
        post._id,
        tokens.outsider,
        { scheduledAt: futureIso() }
      );
      expect(outsider.status).toBe(404);

      const foreignPost = await createPost(companyB._id, { status: 'approved' });
      const crossCompany = await scheduleRequest(
        companyA._id,
        foreignPost._id,
        tokens.owner,
        { scheduledAt: futureIso() }
      );
      expect(crossCompany.status).toBe(404);
    });
  });

  describe('rescheduling and cancelling', () => {
    test('reschedules a scheduled post and resets retry state', async () => {
      const post = await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        scheduleTimezone: 'UTC',
        schedulePlatform: 'telegram',
        publishAttempts: 2,
        scheduledRetryAt: new Date(Date.now() + 5000),
        lastPublishError: 'rate_limited',
      });
      const nextTime = new Date(Date.now() + 48 * 60 * 60 * 1000);

      const res = await auth(
        request(app)
          .patch(`/api/posts/${companyA._id}/${post._id}/schedule`)
          .send({ scheduledAt: nextTime.toISOString(), timezone: 'Europe/Berlin' }),
        tokens.owner
      );

      expect(res.status).toBe(200);
      expect(new Date(res.body.data.post.scheduledAt).getTime()).toBe(
        nextTime.getTime()
      );
      expect(res.body.data.post.scheduleTimezone).toBe('Europe/Berlin');

      const stored = await Post.findById(post._id).lean();
      expect(stored.publishAttempts).toBe(0);
      expect(stored.scheduledRetryAt).toBeNull();
      expect(stored.lastPublishError).toBe('');
    });

    test('rejects rescheduling posts that are not scheduled', async () => {
      const approved = await createPost(companyA._id, { status: 'approved' });

      const res = await auth(
        request(app)
          .patch(`/api/posts/${companyA._id}/${approved._id}/schedule`)
          .send({ scheduledAt: futureIso() }),
        tokens.owner
      );

      expect(res.status).toBe(409);
    });

    test('cancels a schedule by returning the post to approved', async () => {
      const post = await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        scheduleTimezone: 'UTC',
        schedulePlatform: 'telegram',
      });

      const res = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/schedule/cancel`),
        tokens.owner
      );

      expect(res.status).toBe(200);
      expect(res.body.data.post.status).toBe('approved');
      expect(res.body.data.post.scheduleCancelledAt).toBeTruthy();
      expect(res.body.data.post.schedulingStatus).toBe('cancelled');

      const cancelledList = await auth(
        request(app).get(`/api/posts/${companyA._id}?status=cancelled`),
        tokens.owner
      );
      expect(cancelledList.body.data.posts.map((item) => item.id)).toEqual([
        String(post._id),
      ]);

      const scheduledList = await auth(
        request(app).get(`/api/posts/${companyA._id}?status=scheduled`),
        tokens.owner
      );
      expect(scheduledList.body.data.total).toBe(0);

      const due = await publishDueScheduledPosts({
        publisher: jest.fn(),
        now: new Date(Date.now() + 2 * 60 * 60 * 1000),
      });
      expect(due.selected).toBe(0);
    });

    test('requires posts.schedule for rescheduling and cancelling', async () => {
      const post = await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
      });

      const reschedule = await auth(
        request(app)
          .patch(`/api/posts/${companyA._id}/${post._id}/schedule`)
          .send({ scheduledAt: futureIso() }),
        tokens.publisher
      );
      expect(reschedule.status).toBe(403);

      const cancel = await auth(
        request(app).post(`/api/posts/${companyA._id}/${post._id}/schedule/cancel`),
        tokens.editor
      );
      expect(cancel.status).toBe(403);
    });
  });

  describe('automatic publishing engine', () => {
    test('publishes due scheduled posts and never touches unapproved posts', async () => {
      const due = await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 60 * 1000),
        schedulePlatform: 'telegram',
        platform: 'telegram',
        platforms: ['telegram'],
      });
      await createPost(companyA._id, {
        status: 'approved',
        scheduledAt: new Date(Date.now() - 60 * 1000),
      });
      await createPost(companyA._id, {
        status: 'draft',
        scheduledAt: new Date(Date.now() - 60 * 1000),
      });
      await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
      });

      const publisher = jest.fn(async ({ postId }) => {
        await Post.updateOne(
          { _id: postId },
          { $set: { status: 'published', publishedAt: new Date() } }
        );
        return { ok: true, code: 'published', messageId: 42 };
      });

      const summary = await publishDueScheduledPosts({ publisher });

      expect(summary.selected).toBe(1);
      expect(summary.published).toBe(1);
      expect(publisher).toHaveBeenCalledTimes(1);
      expect(publisher).toHaveBeenCalledWith(
        expect.objectContaining({
          postId: due._id,
          companyId: companyA._id,
          trigger: 'manual',
        })
      );

      const stored = await Post.findById(due._id).lean();
      expect(stored.status).toBe('published');
    });

    test('picks up overdue posts after a restart instead of waiting', async () => {
      const overdue = await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      });

      const publisher = jest.fn(async ({ postId }) => {
        await Post.updateOne(
          { _id: postId },
          { $set: { status: 'published', publishedAt: new Date() } }
        );
        return { ok: true, code: 'published' };
      });

      const summary = await publishDueScheduledPosts({ publisher, trigger: 'startup' });

      expect(summary.published).toBe(1);
      const stored = await Post.findById(overdue._id).lean();
      expect(stored.status).toBe('published');
    });

    test('prevents duplicate publishing when ticks overlap', async () => {
      const post = await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 60 * 1000),
      });

      const publish = jest.fn(async ({ postId, companyId }) => {
        const claimed = await Post.findOneAndUpdate(
          { _id: postId, companyId, status: 'scheduled' },
          { $set: { status: 'publishing' } },
          { new: true }
        );

        if (!claimed) return { ok: false, code: 'conflict', httpStatus: 409 };

        await Post.updateOne(
          { _id: postId },
          { $set: { status: 'published', publishedAt: new Date() } }
        );
        return { ok: true, code: 'published' };
      });

      const [first, second] = await Promise.all([
        publishDueScheduledPosts({ publisher: publish }),
        publishDueScheduledPosts({ publisher: publish }),
      ]);

      expect(first.published + second.published).toBe(1);
      expect(first.published + second.published + first.skipped + second.skipped).toBe(
        first.selected + second.selected
      );

      const stored = await Post.findById(post._id).lean();
      expect(stored.status).toBe('published');
    });

    test('retries transient failures with backoff and then exhausts attempts', async () => {
      const post = await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 60 * 1000),
      });

      const failing = jest.fn(async ({ postId, companyId }) => {
        await Post.updateOne(
          { _id: postId, companyId },
          {
            $set: { status: 'scheduled', lastPublishError: 'rate_limited' },
            $inc: { publishAttempts: 1 },
          }
        );
        return {
          ok: false,
          code: 'rate_limited',
          httpStatus: 429,
          errorCategory: 'rate_limited',
        };
      });

      const first = await publishDueScheduledPosts({
        publisher: failing,
        attemptsAllowed: 2,
        now: new Date(),
      });
      expect(first.retried).toBe(1);

      const afterFirst = await Post.findById(post._id).lean();
      expect(afterFirst.status).toBe('scheduled');
      expect(afterFirst.scheduledRetryAt).toBeInstanceOf(Date);

      // A tick before the retry time must not attempt again.
      const early = await publishDueScheduledPosts({
        publisher: failing,
        attemptsAllowed: 2,
        now: new Date(afterFirst.scheduledRetryAt.getTime() - 1000),
      });
      expect(early.selected).toBe(0);

      // Once the backoff elapsed, the next failure uses up the budget.
      const second = await publishDueScheduledPosts({
        publisher: failing,
        attemptsAllowed: 2,
        now: new Date(afterFirst.scheduledRetryAt.getTime() + 1000),
      });
      expect(second.exhausted).toBe(1);

      const final = await Post.findById(post._id).lean();
      expect(final.status).toBe('publish_failed');
      expect(final.scheduledRetryAt).toBeNull();
      expect(final.publishAttempts).toBe(2);
    });

    test('stops retrying terminal failures immediately', async () => {
      const post = await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 60 * 1000),
      });

      const failing = jest.fn(async () => ({
        ok: false,
        code: 'forbidden',
        httpStatus: 403,
        errorCategory: 'forbidden',
      }));

      const summary = await publishDueScheduledPosts({ publisher: failing });

      expect(summary.exhausted).toBe(1);
      const stored = await Post.findById(post._id).lean();
      expect(stored.status).toBe('publish_failed');
      expect(stored.lastPublishError).toBe('forbidden');
    });
  });

  describe('dashboard scheduling stats', () => {
    test('reports scheduled totals, overdue, cancelled, failed, and the next post', async () => {
      const next = await createPost(companyA._id, {
        title: 'Next up',
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 30 * 60 * 1000),
        scheduleTimezone: 'UTC',
        schedulePlatform: 'telegram',
      });
      await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 90 * 60 * 1000),
      });
      await createPost(companyA._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 30 * 60 * 1000),
      });
      await createPost(companyA._id, {
        status: 'approved',
        scheduleCancelledAt: new Date(),
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
      });
      await createPost(companyA._id, {
        status: 'publish_failed',
        scheduledAt: new Date(Date.now() - 60 * 60 * 1000),
      });
      await createPost(companyB._id, {
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 10 * 60 * 1000),
      });

      const res = await auth(
        request(app).get(`/api/posts/${companyA._id}/stats`),
        tokens.owner
      );

      expect(res.status).toBe(200);
      expect(res.body.data.scheduling.total).toBe(3);
      expect(res.body.data.scheduling.overdue).toBe(1);
      expect(res.body.data.scheduling.cancelled).toBe(1);
      expect(res.body.data.scheduling.failed).toBe(1);
      expect(res.body.data.scheduling.next.id).toBe(String(next._id));
      expect(res.body.data.scheduling.next.schedulePlatform).toBe('telegram');
      expect(res.body.data.scheduling.next.schedulingStatus).toBe('scheduled');
    });

    test('lists scheduled posts ordered by the scheduled time', async () => {
      const later = await createPost(companyA._id, {
        title: 'Later',
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 3 * 60 * 60 * 1000),
      });
      const sooner = await createPost(companyA._id, {
        title: 'Sooner',
        status: 'scheduled',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
      });

      const res = await auth(
        request(app).get(
          `/api/posts/${companyA._id}?status=scheduled&sortBy=scheduledAt&sort=oldest`
        ),
        tokens.owner
      );

      expect(res.status).toBe(200);
      expect(res.body.data.posts.map((item) => item.id)).toEqual([
        String(sooner._id),
        String(later._id),
      ]);
      expect(res.body.data.posts[0].schedulingStatus).toBe('scheduled');
    });
  });
});
