process.env.JWT_SECRET = 'test-secret-for-ai-routes';
process.env.AI_MAX_GENERATIONS_PER_HOUR = '100';
process.env.AI_MAX_GENERATIONS_PER_DAY = '1000';

jest.mock('../../services/ai/geminiService', () => ({
  generateContent: jest.fn(),
}));

const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { generateContent: mockGenerateContent } = require('../../services/ai/geminiService');
const generateToken = require('../../utils/generateToken');
const User = require('../../models/User');
const Company = require('../../models/Company');
const CompanyMember = require('../../models/CompanyMember');
const Media = require('../../models/Media');
const Post = require('../../models/Post');
const AiGeneration = require('../../models/AiGeneration');
const AiUsageLog = require('../../models/AiUsageLog');
const aiRoutes = require('../../routes/aiRoutes');
const postRoutes = require('../../routes/postRoutes');

jest.setTimeout(60000);

const app = express();
app.use(express.json());
app.use('/api/companies', aiRoutes);
app.use('/api/posts', postRoutes);
app.use((req, res) => res.status(404).json({ success: false, message: 'Not found' }));

const providerSuccess = (text = 'Generated content', usage = {}) => ({
  ok: true,
  text,
  usage: {
    inputTokens: usage.inputTokens || 10,
    outputTokens: usage.outputTokens || 20,
    totalTokens: usage.totalTokens || 30,
  },
  latencyMs: 5,
  model: 'mock-model',
  provider: 'gemini',
});

describe('AI Content Studio routes', () => {
  let mongod;
  let owner;
  let ownerToken;
  let outsiderToken;
  let suspendedToken;
  let deniedToken;
  let companyA;
  let companyB;
  let companyBToken;

  const createUser = async (email) =>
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

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    // Jest's VM cannot resolve the driver's dynamic import('os'); without this the
    // client metadata is silently emptied and mongod rejects the handshake.
    await mongoose.connect(mongod.getUri(), {
      appName: 'ai-content-studio-tests',
      driverInfo: { name: 'ai-content-studio-tests', version: '1.0.0' },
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
      Media.deleteMany({}),
      Post.deleteMany({}),
      AiGeneration.deleteMany({}),
      AiUsageLog.deleteMany({}),
    ]);
    mockGenerateContent.mockReset();

    owner = await createUser('owner@example.com');
    const outsider = await createUser('outsider@example.com');
    const suspended = await createUser('suspended@example.com');
    const denied = await createUser('denied@example.com');
    const ownerB = await createUser('ownerb@example.com');

    companyA = await Company.create({
      name: 'Asefa Media',
      slug: 'asefa-media',
      ownerUserId: owner._id,
      preferredLanguage: 'English',
      brandGuidelines: {
        hashtagRules: { maxCount: 3, requiredTags: [], bannedTags: ['#Spam'] },
      },
      settings: { aiTemplates: [] },
    });
    companyB = await Company.create({
      name: 'Other Co',
      slug: 'other-co',
      ownerUserId: ownerB._id,
      settings: { aiTemplates: [] },
    });

    await CompanyMember.create({ userId: owner._id, companyId: companyA._id, role: 'owner' });
    await CompanyMember.create({
      userId: ownerB._id,
      companyId: companyB._id,
      role: 'owner',
    });
    await membership(suspended._id, companyA._id, { status: 'suspended' });
    await membership(denied._id, companyA._id, {
      permissionDenials: ['ai.generate'],
    });

    ownerToken = generateToken(owner);
    outsiderToken = generateToken(outsider);
    suspendedToken = generateToken(suspended);
    deniedToken = generateToken(denied);
    companyBToken = generateToken(ownerB);
  });

  describe('authorization', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/generate`)
        .send({ topic: 'Test' });

      expect(response.status).toBe(401);
      expect(mockGenerateContent).not.toHaveBeenCalled();
    });

    it('rejects non-members with 404', async () => {
      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/generate`)
        .set('Authorization', `Bearer ${outsiderToken}`)
        .send({ topic: 'Test' });

      expect(response.status).toBe(404);
    });

    it('rejects suspended memberships with 404', async () => {
      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/generate`)
        .set('Authorization', `Bearer ${suspendedToken}`)
        .send({ topic: 'Test' });

      expect(response.status).toBe(404);
    });

    it('rejects members without ai.generate with 403', async () => {
      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/generate`)
        .set('Authorization', `Bearer ${deniedToken}`)
        .send({ topic: 'Test' });

      expect(response.status).toBe(403);
      expect(response.body.requiredPermission).toBe('ai.generate');
    });
  });

  describe('generation', () => {
    it('generates content, logs usage, stores history and never leaks keys', async () => {
      mockGenerateContent.mockResolvedValue(providerSuccess('Hello #Asefa'));

      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/generate`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          topic: 'Launch',
          platform: 'Both',
          contentType: 'Announcement',
          tone: 'Friendly',
          language: 'English',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.content).toBe('Hello #Asefa');
      expect(response.body.data.variations).toEqual(['Hello #Asefa']);
      expect(response.body.data.generationId).toBeTruthy();
      expect(JSON.stringify(response.body)).not.toContain('GEMINI_API_KEY');

      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
      expect(await AiGeneration.countDocuments({ companyId: companyA._id })).toBe(1);
      expect(await AiUsageLog.countDocuments({ companyId: companyA._id })).toBe(1);

      const prompt = mockGenerateContent.mock.calls[0][0];
      expect(prompt.instructions).toContain('Telegram (telegram)');
      expect(prompt.input).toContain('Asefa Media');
    });

    it('returns multiple parsed variations from one provider call', async () => {
      mockGenerateContent.mockResolvedValue(
        providerSuccess(
          '=== VARIATION 1 ===\nFirst version\n=== VARIATION 2 ===\nSecond version'
        )
      );

      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/generate`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ topic: 'Launch', platform: 'telegram', variations: 2 });

      expect(response.status).toBe(200);
      expect(response.body.data.variations).toEqual(['First version', 'Second version']);
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it('rejects invalid platform input', async () => {
      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/generate`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ topic: 'Launch', platform: 'myspace' });

      expect(response.status).toBe(400);
      expect(mockGenerateContent).not.toHaveBeenCalled();
    });
  });

  describe('transform', () => {
    it('transforms text and sanitizes hashtag output', async () => {
      mockGenerateContent.mockResolvedValue(
        providerSuccess('#alpha #beta #alpha #bad!')
      );

      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/transform`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          text: 'Some text to convert',
          mode: 'hashtags',
          platform: 'telegram',
          hashtagCount: 5,
        });

      expect(response.status).toBe(200);
      expect(response.body.data.content).toBe('#alpha #beta');
      expect(response.body.data.hashtags).toEqual(['#alpha', '#beta']);
      expect(await AiGeneration.countDocuments({ companyId: companyA._id, kind: 'transform' })).toBe(1);
    });

    it('requires a target language for translation', async () => {
      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/transform`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ text: 'Hello', mode: 'translate' });

      expect(response.status).toBe(400);
      expect(mockGenerateContent).not.toHaveBeenCalled();
    });
  });

  describe('templates', () => {
    it('creates templates with brand.manage and scopes them per company', async () => {
      const created = await request(app)
        .post(`/api/companies/${companyA._id}/ai/templates`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Promo', instructions: 'End with a call to action.' });

      expect(created.status).toBe(201);
      const templateId = created.body.data.id;

      const listA = await request(app)
        .get(`/api/companies/${companyA._id}/ai/templates`)
        .set('Authorization', `Bearer ${ownerToken}`);
      const listB = await request(app)
        .get(`/api/companies/${companyB._id}/ai/templates`)
        .set('Authorization', `Bearer ${companyBToken}`);

      expect(listA.body.data.templates).toHaveLength(1);
      expect(listB.body.data.templates).toHaveLength(0);

      mockGenerateContent.mockResolvedValue(providerSuccess('ok'));
      const usingForeignTemplate = await request(app)
        .post(`/api/companies/${companyA._id}/ai/generate`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ topic: 'Launch', platform: 'telegram', templateId });

      expect(usingForeignTemplate.status).toBe(200);

      const foreignTemplateId = created.body.data.id;
      const usingOnB = await request(app)
        .post(`/api/companies/${companyB._id}/ai/generate`)
        .set('Authorization', `Bearer ${companyBToken}`)
        .send({ topic: 'Launch', platform: 'telegram', templateId: foreignTemplateId });

      expect(usingOnB.status).toBe(404);
    });

    it('forbids template creation without brand.manage', async () => {
      const response = await request(app)
        .post(`/api/companies/${companyA._id}/ai/templates`)
        .set('Authorization', `Bearer ${deniedToken}`)
        .send({ name: 'Promo', instructions: 'x' });

      expect(response.status).toBe(403);
    });
  });

  describe('history', () => {
    it('lists generations for the company and hides them from other companies', async () => {
      mockGenerateContent.mockResolvedValue(providerSuccess('History content'));

      await request(app)
        .post(`/api/companies/${companyA._id}/ai/generate`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ topic: 'History topic', platform: 'telegram' });

      const list = await request(app)
        .get(`/api/companies/${companyA._id}/ai/history`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(list.status).toBe(200);
      expect(list.body.data.items).toHaveLength(1);
      expect(list.body.data.items[0].topic).toBe('History topic');

      const generationId = list.body.data.items[0].id;
      const otherCompanyDetail = await request(app)
        .get(`/api/companies/${companyB._id}/ai/history/${generationId}`)
        .set('Authorization', `Bearer ${companyBToken}`);

      expect(otherCompanyDetail.status).toBe(404);
    });
  });

  describe('meta', () => {
    it('returns the seven-platform catalog', async () => {
      const response = await request(app)
        .get(`/api/companies/${companyA._id}/ai/meta`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.platforms).toHaveLength(7);
      expect(response.body.data.contentTypes).toHaveLength(15);
      expect(response.body.data.tones).toHaveLength(11);
      expect(response.body.data.transformModes).toHaveLength(15);
    });
  });

  describe('post media attachments', () => {
    const createMedia = (companyId, filename) =>
      Media.create({
        companyId,
        uploadedBy: owner._id,
        originalFilename: filename,
        filename,
        storagePath: `uploads/${filename}`,
        url: `/uploads/${filename}`,
        mimeType: 'image/png',
        fileSize: 1024,
        mediaType: 'image',
      });

    it('persists company media attachments on a draft', async () => {
      const media = await createMedia(companyA._id, 'image-a.png');

      const response = await request(app)
        .post(`/api/posts/${companyA._id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          content: 'Draft with media',
          attachments: [{ mediaId: String(media._id) }],
        });

      expect(response.status).toBe(201);
      expect(response.body.data.post.attachments).toHaveLength(1);
      expect(response.body.data.post.attachments[0]).toMatchObject({
        mediaId: String(media._id),
        url: '/uploads/image-a.png',
        mediaType: 'image',
      });

      const stored = await Post.findById(response.body.data.post.id).lean();
      expect(stored.attachments).toHaveLength(1);
    });

    it('rejects attachments from another company', async () => {
      const foreignMedia = await createMedia(companyB._id, 'image-b.png');

      const response = await request(app)
        .post(`/api/posts/${companyA._id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          content: 'Draft with foreign media',
          attachments: [{ mediaId: String(foreignMedia._id) }],
        });

      expect(response.status).toBe(400);
      expect(await Post.countDocuments({ companyId: companyA._id })).toBe(0);
    });
  });
});
