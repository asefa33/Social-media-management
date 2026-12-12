"use strict";

const mongoose = require("mongoose");
const Company = require("../models/Company");
const AiUsageLog = require("../models/AiUsageLog");
const AiRateLimitCounter = require("../models/AiRateLimitCounter");
const AiGeneration = require("../models/AiGeneration");
const { generateContent: generateWithGemini } = require("../services/ai/geminiService");
const {
  buildGenerationPrompt,
  buildTransformPrompt,
} = require("../services/ai/promptBuilder");
const {
  charCount,
  normalizeContentType,
  validateGenerationInput,
  validateTransformInput,
  validateTemplateInput,
  buildOutputValidation,
} = require("../services/ai/validators");
const { parseVariationResponse } = require("../services/ai/variationParser");
const { sanitizeHashtagOutput, extractHashtags } = require("../services/ai/hashtagUtils");
const { recordSecurityEvent } = require("../services/securityService");
const {
  PLATFORMS,
  CONTENT_TYPES,
  TONES,
  LANGUAGES,
  TRANSFORM_MODES,
  VARIATION_LIMITS,
  LIMITS,
  CONTENT_TYPE_BY_KEY,
  TONE_BY_KEY,
  PLATFORM_BY_KEY,
  getCombinedCharLimit,
  resolvePlatformKeys,
} = require("../config/aiContent");

const getLimit = (name, fallback) => {
  const value = parseInt(process.env[name], 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const windowStartFor = (windowMs) =>
  new Date(Math.floor(Date.now() / windowMs) * windowMs);

const incrementCounter = async ({
  key,
  scope,
  windowType,
  windowStart,
  expiresAt,
}) =>
  AiRateLimitCounter.findOneAndUpdate(
    { key },
    {
      $inc: { count: 1 },
      $setOnInsert: { key, scope, windowType, windowStart, expiresAt },
    },
    { upsert: true, new: true }
  ).lean();

const consumeRateLimit = async ({ companyId, userId }) => {
  const hourLimit = getLimit("AI_MAX_GENERATIONS_PER_HOUR", 10);
  const dayLimit = getLimit("AI_MAX_GENERATIONS_PER_DAY", 50);
  const hourStart = windowStartFor(HOUR_MS);
  const dayStart = windowStartFor(DAY_MS);
  const hourExpires = new Date(hourStart.getTime() + HOUR_MS);
  const dayExpires = new Date(dayStart.getTime() + DAY_MS);

  const specs = [
    {
      key: `company:${companyId}:hour:${hourStart.toISOString()}`,
      scope: "company",
      windowType: "hour",
      windowStart: hourStart,
      expiresAt: hourExpires,
      limit: hourLimit,
    },
    {
      key: `user:${userId}:hour:${hourStart.toISOString()}`,
      scope: "user",
      windowType: "hour",
      windowStart: hourStart,
      expiresAt: hourExpires,
      limit: hourLimit,
    },
    {
      key: `company:${companyId}:day:${dayStart.toISOString()}`,
      scope: "company",
      windowType: "day",
      windowStart: dayStart,
      expiresAt: dayExpires,
      limit: dayLimit,
    },
    {
      key: `user:${userId}:day:${dayStart.toISOString()}`,
      scope: "user",
      windowType: "day",
      windowStart: dayStart,
      expiresAt: dayExpires,
      limit: dayLimit,
    },
  ];

  const existing = await AiRateLimitCounter.find({
    key: { $in: specs.map((spec) => spec.key) },
  }).lean();
  const countByKey = new Map(existing.map((doc) => [doc.key, doc.count || 0]));

  for (const spec of specs) {
    if ((countByKey.get(spec.key) || 0) >= spec.limit) {
      return {
        allowed: false,
        windowType: spec.windowType,
        threshold: spec.limit,
        windowMinutes: spec.windowType === "hour" ? 60 : 1440,
        message:
          spec.windowType === "hour"
            ? "AI generation hourly limit reached. Please try again later."
            : "AI generation daily limit reached. Please try again tomorrow.",
      };
    }
  }

  const [companyHour, userHour, companyDay, userDay] = await Promise.all(
    specs.map((spec) => incrementCounter(spec))
  );

  if (companyHour.count > hourLimit || userHour.count > hourLimit) {
    await AiRateLimitCounter.updateMany(
      { key: { $in: specs.map((spec) => spec.key) }, count: { $gt: 0 } },
      { $inc: { count: -1 } }
    ).catch(() => {});

    return {
      allowed: false,
      windowType: "hour",
      threshold: hourLimit,
      windowMinutes: 60,
      message: "AI generation hourly limit reached. Please try again later.",
    };
  }

  if (companyDay.count > dayLimit || userDay.count > dayLimit) {
    await AiRateLimitCounter.updateMany(
      { key: { $in: specs.map((spec) => spec.key) }, count: { $gt: 0 } },
      { $inc: { count: -1 } }
    ).catch(() => {});

    return {
      allowed: false,
      windowType: "day",
      threshold: dayLimit,
      windowMinutes: 1440,
      message: "AI generation daily limit reached. Please try again tomorrow.",
    };
  }

  return { allowed: true };
};

const logUsage = async ({
  companyId,
  userId,
  model,
  status,
  errorCategory,
  inputTokens,
  outputTokens,
  totalTokens,
  latencyMs,
}) => {
  try {
    await AiUsageLog.create({
      companyId,
      userId,
      provider: "gemini",
      model: model || "",
      inputTokens: inputTokens || 0,
      outputTokens: outputTokens || 0,
      totalTokens: totalTokens || 0,
      latencyMs: latencyMs || 0,
      status,
      errorCategory: errorCategory || "",
    });
  } catch {
    // Usage logging must never break generation responses.
  }
};

const usagePayload = (usage = {}) => ({
  inputTokens: usage.inputTokens || 0,
  outputTokens: usage.outputTokens || 0,
  totalTokens: usage.totalTokens || 0,
});

const denyRateLimited = (req, res, company, rateLimit) => {
  recordSecurityEvent({
    type: "ai.rate_limit.exceeded",
    severity: "medium",
    outcome: "denied",
    actorUserId: req.user._id,
    companyId: company._id,
    action: "ai.generate",
    resourceType: "ai_generation",
    metadata: {
      windowType: rateLimit.windowType,
      threshold: rateLimit.threshold,
      windowMinutes: rateLimit.windowMinutes,
    },
  });

  return res.status(429).json({ success: false, message: rateLimit.message });
};

const getCompanyTemplates = (company) =>
  Array.isArray(company?.settings?.aiTemplates) ? company.settings.aiTemplates : [];

const persistTemplates = async (companyId, templates) => {
  const company = await Company.findById(companyId);

  if (!company) return null;

  company.settings = { ...(company.settings || {}), aiTemplates: templates };
  company.markModified("settings");
  await company.save();

  return company.settings.aiTemplates;
};

const buildHashtagRules = (company) => company?.brandGuidelines?.hashtagRules || {};

const generateContent = async (req, res) => {
  try {
    const { value, error } = validateGenerationInput(req.body || {});

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const company = req.company;

    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }

    let template = null;

    if (value.templateId) {
      template = getCompanyTemplates(company).find(
        (item) => String(item.id) === value.templateId
      );

      if (!template) {
        return res.status(404).json({ success: false, message: "Template not found" });
      }
    }

    const rateLimit = await consumeRateLimit({
      companyId: company._id,
      userId: req.user._id,
    });

    if (!rateLimit.allowed) {
      return denyRateLimited(req, res, company, rateLimit);
    }

    const contentTypeLabel =
      CONTENT_TYPE_BY_KEY[value.contentType]?.label || "Standard social media post";
    const toneLabel = TONE_BY_KEY[value.tone]?.label || "Professional";
    const language = value.language || company.preferredLanguage || "English";

    const promptPreferences = {
      topic: value.topic,
      platform: value.platformInput,
      platforms: value.platforms,
      contentType: contentTypeLabel,
      language,
      tone: toneLabel,
      targetAudience: value.targetAudience,
      additionalInstructions: value.additionalInstructions,
      variations: value.variations,
      templateInstructions: template?.instructions || "",
    };

    const { instructions, input } = buildGenerationPrompt({
      company,
      preferences: promptPreferences,
    });
    const result = await generateWithGemini({ instructions, input });

    if (!result.ok) {
      await logUsage({
        companyId: company._id,
        userId: req.user._id,
        model: result.model || "",
        status: "error",
        errorCategory: result.category || "provider_error",
        latencyMs: result.latencyMs || 0,
      });

      return res.status(result.status || 502).json({
        success: false,
        message: result.message || "AI provider request failed",
      });
    }

    const rawContent = String(result.text || "").trim();

    if (!rawContent) {
      await logUsage({
        companyId: company._id,
        userId: req.user._id,
        model: result.model || "",
        status: "error",
        errorCategory: "empty_response",
        latencyMs: result.latencyMs || 0,
      });

      return res.status(502).json({
        success: false,
        message: "AI provider returned empty content",
      });
    }

    const parsed =
      value.variations > 1
        ? parseVariationResponse(rawContent, value.variations)
        : [rawContent];
    const variations = parsed.map((item) => String(item).trim()).filter(Boolean);

    if (variations.length === 0) {
      await logUsage({
        companyId: company._id,
        userId: req.user._id,
        model: result.model || "",
        status: "error",
        errorCategory: "empty_response",
        latencyMs: result.latencyMs || 0,
      });

      return res.status(502).json({
        success: false,
        message: "AI provider returned empty content",
      });
    }

    const content = variations[0];
    const hashtagRules = buildHashtagRules(company);
    const validation = buildOutputValidation(content, {
      platforms: value.platforms,
      hashtagRules,
    });
    const warnings = [...validation.warnings];

    if (value.variations > 1 && variations.length < value.variations) {
      warnings.push(
        `Requested ${value.variations} variations but received ${variations.length}.`
      );
    }

    const usage = result.usage || {};

    await logUsage({
      companyId: company._id,
      userId: req.user._id,
      model: result.model || "",
      status: "success",
      inputTokens: usage.inputTokens || 0,
      outputTokens: usage.outputTokens || 0,
      totalTokens: usage.totalTokens || 0,
      latencyMs: result.latencyMs || 0,
    });

    let generationId = null;
    try {
      const generation = await AiGeneration.create({
        companyId: company._id,
        userId: req.user._id,
        kind: "generate",
        parameters: {
          topic: value.topic,
          additionalInstructions: value.additionalInstructions,
          targetAudience: value.targetAudience,
          variations: value.variations,
          templateId: value.templateId,
          templateName: template?.name || "",
        },
        platform: value.platforms[0],
        platforms: value.platforms,
        contentType: value.contentType,
        language,
        tone: value.tone,
        content,
        variations,
        charCount: charCount(content),
        model: result.model || "",
        provider: "gemini",
        usage: usagePayload(usage),
      });
      generationId = String(generation._id);
    } catch {
      // History persistence must never break generation.
    }

    return res.json({
      success: true,
      data: {
        content,
        variations,
        suggested: {
          title: value.topic,
          topic: value.topic,
          platform: value.platformInput,
          platforms: value.platforms,
          platformLabels: value.platforms.map(
            (key) => PLATFORM_BY_KEY[key]?.label || key
          ),
          contentType: value.contentType,
          contentTypeLabel,
          language,
          tone: value.tone,
          toneLabel,
        },
        validation: {
          ...validation,
          variationWarnings: variations.map((item) =>
            buildOutputValidation(item, { platforms: value.platforms, hashtagRules })
              .warnings
          ),
        },
        warnings,
        generationId,
        usage: usagePayload(usage),
        companyId: String(company._id),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not generate content",
    });
  }
};

const transformContent = async (req, res) => {
  try {
    const { value, error } = validateTransformInput(req.body || {});

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const company = req.company;

    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }

    const rateLimit = await consumeRateLimit({
      companyId: company._id,
      userId: req.user._id,
    });

    if (!rateLimit.allowed) {
      return denyRateLimited(req, res, company, rateLimit);
    }

    const { instructions, input } = buildTransformPrompt({
      company,
      input: {
        text: value.text,
        mode: value.mode,
        platforms: value.platforms,
        tone: value.tone,
        language: value.language,
        targetLanguage: value.targetLanguage,
        targetPlatform: value.targetPlatform,
        hashtagCount: value.hashtagCount,
      },
    });
    const result = await generateWithGemini({ instructions, input });

    if (!result.ok) {
      await logUsage({
        companyId: company._id,
        userId: req.user._id,
        model: result.model || "",
        status: "error",
        errorCategory: result.category || "provider_error",
        latencyMs: result.latencyMs || 0,
      });

      return res.status(result.status || 502).json({
        success: false,
        message: result.message || "AI provider request failed",
      });
    }

    let content = String(result.text || "").trim();
    let hashtags = null;

    if (value.mode === "hashtags") {
      const sanitized = sanitizeHashtagOutput(content, { max: value.hashtagCount });
      content = sanitized.hashtags.join(" ");
      hashtags = sanitized.hashtags;

      if (hashtags.length === 0) {
        await logUsage({
          companyId: company._id,
          userId: req.user._id,
          model: result.model || "",
          status: "error",
          errorCategory: "invalid_output",
          latencyMs: result.latencyMs || 0,
        });

        return res.status(502).json({
          success: false,
          message: "AI provider did not return valid hashtags",
        });
      }
    }

    if (!content) {
      await logUsage({
        companyId: company._id,
        userId: req.user._id,
        model: result.model || "",
        status: "error",
        errorCategory: "empty_response",
        latencyMs: result.latencyMs || 0,
      });

      return res.status(502).json({
        success: false,
        message: "AI provider returned empty content",
      });
    }

    const usage = result.usage || {};
    const validation =
      value.mode === "hashtags" || value.mode === "emojis"
        ? { length: charCount(content), charLimit: null, exceedsLimit: false, warnings: [] }
        : buildOutputValidation(content, {
            platforms: value.platforms,
            hashtagRules: buildHashtagRules(company),
            charLimit: getCombinedCharLimit(value.platforms),
          });

    await logUsage({
      companyId: company._id,
      userId: req.user._id,
      model: result.model || "",
      status: "success",
      inputTokens: usage.inputTokens || 0,
      outputTokens: usage.outputTokens || 0,
      totalTokens: usage.totalTokens || 0,
      latencyMs: result.latencyMs || 0,
    });

    let generationId = null;
    try {
      const generation = await AiGeneration.create({
        companyId: company._id,
        userId: req.user._id,
        kind: "transform",
        parameters: {
          mode: value.mode,
          targetLanguage: value.targetLanguage || "",
          targetPlatform: value.targetPlatform || "",
        },
        platform: value.platforms[0],
        platforms: value.platforms,
        language: value.targetLanguage || value.language || company.preferredLanguage || "English",
        tone: value.tone || "",
        content,
        variations: [],
        charCount: charCount(content),
        model: result.model || "",
        provider: "gemini",
        usage: usagePayload(usage),
      });
      generationId = String(generation._id);
    } catch {
      // History persistence must never break transform responses.
    }

    return res.json({
      success: true,
      data: {
        content,
        mode: value.mode,
        hashtags,
        validation,
        generationId,
        usage: usagePayload(usage),
        companyId: String(company._id),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not transform content",
    });
  }
};

const listTemplates = async (req, res) => {
  try {
    const templates = [...getCompanyTemplates(req.company)].sort(
      (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)
    );

    return res.json({
      success: true,
      data: { templates, limit: LIMITS.templatesPerCompany },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Could not load templates",
    });
  }
};

const createTemplate = async (req, res) => {
  try {
    const { updates, error } = validateTemplateInput(req.body || {});

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const templates = getCompanyTemplates(req.company);

    if (templates.length >= LIMITS.templatesPerCompany) {
      return res.status(400).json({
        success: false,
        message: `A company can have at most ${LIMITS.templatesPerCompany} templates`,
      });
    }

    const now = new Date().toISOString();
    const template = {
      id: new mongoose.Types.ObjectId().toString(),
      name: updates.name,
      instructions: updates.instructions,
      platform: updates.platform || "",
      contentType: updates.contentType || "",
      createdAt: now,
      updatedAt: now,
    };

    await persistTemplates(req.company._id, [...templates, template]);

    return res.status(201).json({ success: true, data: template });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Could not create template",
    });
  }
};

const updateTemplate = async (req, res) => {
  try {
    const templates = getCompanyTemplates(req.company);
    const index = templates.findIndex(
      (item) => String(item.id) === String(req.params.templateId)
    );

    if (index === -1) {
      return res.status(404).json({ success: false, message: "Template not found" });
    }

    const { updates, error } = validateTemplateInput(req.body || {}, { partial: true });

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const template = {
      ...templates[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    const next = [...templates];
    next[index] = template;

    await persistTemplates(req.company._id, next);

    return res.json({ success: true, data: template });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Could not update template",
    });
  }
};

const deleteTemplate = async (req, res) => {
  try {
    const templates = getCompanyTemplates(req.company);
    const next = templates.filter(
      (item) => String(item.id) !== String(req.params.templateId)
    );

    if (next.length === templates.length) {
      return res.status(404).json({ success: false, message: "Template not found" });
    }

    await persistTemplates(req.company._id, next);

    return res.json({ success: true });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Could not delete template",
    });
  }
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const listHistory = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      LIMITS.historyMaxPageSize,
      Math.max(1, parseInt(req.query.limit, 10) || LIMITS.historyPageSize)
    );
    const filter = { companyId: req.company._id };

    if (req.query.kind) {
      const kind = String(req.query.kind).trim();
      if (!["generate", "transform"].includes(kind)) {
        return res.status(400).json({ success: false, message: "Unsupported kind filter" });
      }
      filter.kind = kind;
    }

    if (req.query.platform) {
      const platforms = resolvePlatformKeys(req.query.platform);
      if (platforms.length === 0) {
        return res.status(400).json({ success: false, message: "Unsupported platform filter" });
      }
      filter.platforms = platforms[0];
    }

    if (req.query.contentType) {
      const contentType = normalizeContentType(req.query.contentType);
      if (!contentType) {
        return res.status(400).json({ success: false, message: "Unsupported content type filter" });
      }
      filter.contentType = contentType;
    }

    if (req.query.mode) {
      const mode = String(req.query.mode).trim();
      if (mode.length > 64) {
        return res.status(400).json({ success: false, message: "Invalid mode filter" });
      }
      filter["parameters.mode"] = mode;
    }

    if (req.query.q) {
      const q = String(req.query.q).trim();
      if (q.length > LIMITS.historySearch) {
        return res.status(400).json({ success: false, message: "Search term is too long" });
      }
      if (q) {
        const pattern = new RegExp(escapeRegex(q), "i");
        filter.$or = [
          { "parameters.topic": pattern },
          { content: pattern },
        ];
      }
    }

    const dateFilter = {};
    if (req.query.from) {
      const from = new Date(req.query.from);
      if (Number.isNaN(from.getTime())) {
        return res.status(400).json({ success: false, message: "Invalid from date" });
      }
      dateFilter.$gte = from;
    }
    if (req.query.to) {
      const to = new Date(req.query.to);
      if (Number.isNaN(to.getTime())) {
        return res.status(400).json({ success: false, message: "Invalid to date" });
      }
      dateFilter.$lte = to;
    }
    if (Object.keys(dateFilter).length > 0) filter.createdAt = dateFilter;

    const [total, docs] = await Promise.all([
      AiGeneration.countDocuments(filter),
      AiGeneration.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const items = docs.map((doc) => ({
      id: String(doc._id),
      kind: doc.kind,
      platform: doc.platform,
      platforms: doc.platforms || [],
      contentType: doc.contentType || "",
      language: doc.language || "",
      tone: doc.tone || "",
      topic: doc.parameters?.topic || "",
      mode: doc.parameters?.mode || "",
      charCount: doc.charCount || 0,
      preview: String(doc.content || "").slice(0, 280),
      postId: doc.postId ? String(doc.postId) : null,
      createdAt: doc.createdAt,
    }));

    return res.json({
      success: true,
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          pages: Math.max(1, Math.ceil(total / limit)),
        },
        retentionDays: LIMITS.historyRetentionDays,
      },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Could not load AI history",
    });
  }
};

const getHistoryItem = async (req, res) => {
  try {
    const { generationId } = req.params;

    if (!mongoose.isValidObjectId(generationId)) {
      return res.status(404).json({ success: false, message: "Generation not found" });
    }

    const doc = await AiGeneration.findOne({
      _id: generationId,
      companyId: req.company._id,
    }).lean();

    if (!doc) {
      return res.status(404).json({ success: false, message: "Generation not found" });
    }

    return res.json({ success: true, data: doc });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Could not load generation",
    });
  }
};

const getMeta = async (req, res) => {
  try {
    const company = req.company;

    return res.json({
      success: true,
      data: {
        platforms: PLATFORMS.map((platform) => ({
          key: platform.key,
          label: platform.label,
          charLimit: platform.charLimit,
          hashtags: platform.hashtags,
          formatting: platform.formatting,
        })),
        contentTypes: CONTENT_TYPES.map(({ key, label }) => ({ key, label })),
        tones: TONES.map(({ key, label }) => ({ key, label })),
        languages: LANGUAGES,
        transformModes: TRANSFORM_MODES,
        variationLimits: VARIATION_LIMITS,
        limits: {
          topic: LIMITS.topic,
          additionalInstructions: LIMITS.additionalInstructions,
          targetAudience: LIMITS.targetAudience,
          transformText: LIMITS.transformText,
          hashtagsOutput: LIMITS.hashtagsOutput,
          historyPageSize: LIMITS.historyPageSize,
          historyMaxPageSize: LIMITS.historyMaxPageSize,
        },
        companyDefaults: {
          preferredLanguage: company?.preferredLanguage || "English",
          targetAudience: company?.targetAudience || "",
        },
      },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Could not load AI configuration",
    });
  }
};

module.exports = {
  generateContent,
  transformContent,
  listTemplates,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  listHistory,
  getHistoryItem,
  getMeta,
};
