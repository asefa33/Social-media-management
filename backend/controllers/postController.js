const mongoose = require("mongoose");
const Post = require("../models/Post");
const Media = require("../models/Media");
const { hasCompanyPermission } = require("../middleware/requireCompanyPermission");
const {
  deleteTelegramMessage,
} = require("../services/telegram/telegramPublisher");
const {
  normalizePlatform,
  isSupportedPlatform,
  resolvePostPlatform,
  resolvePublisher,
  getPlatformLabel,
} = require("../services/publishing/publisherRegistry");
const {
  validateScheduleTarget,
} = require("../services/publishing/scheduleTargets");
const {
  isValidTimeZone,
  zonedDateTimeToUtc,
} = require("../utils/scheduleTime");
const { recordAuditLog } = require("../services/securityService");

const POST_STATUSES = [
  "draft",
  "pending_approval",
  "approved",
  "rejected",
  "scheduled",
  "publishing",
  "published",
  "publish_failed",
];

const MEMBER_EDITABLE_STATUSES = ["draft", "rejected"];

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getSchedulingStatus = (obj, now = Date.now()) => {
  if (obj.status === "scheduled") {
    const scheduledMs = obj.scheduledAt
      ? new Date(obj.scheduledAt).getTime()
      : NaN;

    return Number.isFinite(scheduledMs) && scheduledMs <= now
      ? "overdue"
      : "scheduled";
  }

  if (obj.status === "publishing" && obj.scheduledAt) return "publishing";
  if (obj.status === "published" && obj.scheduledAt) return "published";
  if (obj.status === "publish_failed" && obj.scheduledAt) return "failed";
  if (obj.scheduleCancelledAt) return "cancelled";

  return "";
};

const serializePost = (post) => {
  const obj = post.toObject ? post.toObject() : post;
  const author =
    obj.createdBy &&
    typeof obj.createdBy === "object" &&
    obj.createdBy.name !== undefined
      ? obj.createdBy
      : null;
  const archiver =
    obj.archivedBy &&
    typeof obj.archivedBy === "object" &&
    obj.archivedBy.name !== undefined
      ? obj.archivedBy
      : null;

  return {
    id: obj._id,
    companyId: obj.companyId,
    title: obj.title || "",
    topic: obj.topic || "",
    content: obj.content || "",
    platform: obj.platform || "",
    platforms: Array.isArray(obj.platforms) ? obj.platforms : [],
    attachments: Array.isArray(obj.attachments)
      ? obj.attachments.map((attachment) => ({
          mediaId: attachment.mediaId ? String(attachment.mediaId) : "",
          url: attachment.url || "",
          mediaType: attachment.mediaType || "other",
          filename: attachment.filename || "",
        }))
      : [],
    status: obj.status,
    contentType: obj.contentType || "",
    language: obj.language || "",
    tone: obj.tone || "",
    scheduledAt: obj.scheduledAt || null,
    scheduleTimezone: obj.scheduleTimezone || "",
    schedulePlatform: obj.schedulePlatform || "",
    scheduleAccountId: obj.scheduleAccountId ? String(obj.scheduleAccountId) : null,
    scheduleCancelledAt: obj.scheduleCancelledAt || null,
    scheduledRetryAt: obj.scheduledRetryAt || null,
    schedulingStatus: getSchedulingStatus(obj),
    publishedAt: obj.publishedAt || null,
    archivedAt: obj.archivedAt || null,
    archivedBy: archiver ? archiver._id : obj.archivedBy || null,
    archivedByName: archiver?.name || "",
    telegramChatId: obj.telegramChatId || "",
    telegramMessageId: obj.telegramMessageId ?? null,
    telegramMessageDeletedAt: obj.telegramMessageDeletedAt || null,
    facebookPostId: obj.facebookPostId || "",
    instagramMediaId: obj.instagramMediaId || "",
    linkedinPostId: obj.linkedinPostId || "",
    twitterTweetId: obj.twitterTweetId || "",
    youtubeVideoId: obj.youtubeVideoId || "",
    tiktokVideoId: obj.tiktokVideoId || "",
    publishAttempts: obj.publishAttempts || 0,
    lastPublishError: obj.lastPublishError || "",
    rejectionReason: obj.rejectionReason || "",
    reviewedAt: obj.reviewedAt || null,
    createdBy: author ? author._id : obj.createdBy || null,
    createdByName: author?.name || "",
    reviewedBy: obj.reviewedBy || null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

const sanitizePostInput = (body, { requireContent = false } = {}) => {
  const updates = {};

  const setString = (key, value, maxLength, label) => {
    if (value === undefined) return null;

    const text = String(value ?? "").trim();

    if (text.length > maxLength) {
      return `${label} must be ${maxLength} characters or fewer`;
    }

    updates[key] = text;
    return null;
  };

  const error =
    setString("title", body.title, 200, "Title") ||
    setString("topic", body.topic, 500, "Topic") ||
    setString("content", body.content, 20000, "Content") ||
    setString("platform", body.platform, 50, "Platform") ||
    setString("contentType", body.contentType, 50, "Content type") ||
    setString("language", body.language, 50, "Language") ||
    setString("tone", body.tone, 50, "Tone");

  if (error) {
    return { error };
  }

  if (requireContent && !updates.content) {
    return { error: "Content is required" };
  }

  if (body.platforms !== undefined) {
    if (!Array.isArray(body.platforms) || body.platforms.length > 10) {
      return { error: "Platforms must be an array with at most 10 items" };
    }

    const platforms = body.platforms
      .map((platform) => String(platform ?? "").trim())
      .filter(Boolean);

    if (platforms.some((platform) => platform.length > 50)) {
      return { error: "Platform names must be 50 characters or fewer" };
    }

    updates.platforms = platforms;
  }

  return { updates };
};

const MAX_ATTACHMENTS = 10;

const sanitizeAttachmentIds = (value) => {
  if (value === undefined) return { skip: true };

  if (!Array.isArray(value) || value.length > MAX_ATTACHMENTS) {
    return { error: `Attachments must be an array with at most ${MAX_ATTACHMENTS} items` };
  }

  const ids = [];

  for (const item of value) {
    const rawId =
      typeof item === "string" ? item : item && typeof item === "object"
        ? item.mediaId
        : null;
    const id = String(rawId ?? "").trim();

    if (!mongoose.isValidObjectId(id)) {
      return { error: "Invalid media attachment" };
    }

    if (!ids.includes(id)) ids.push(id);
  }

  return { ids };
};

const resolveAttachments = async (companyId, ids) => {
  if (ids.length === 0) return { attachments: [] };

  const media = await Media.find({
    _id: { $in: ids },
    companyId,
    isActive: true,
  }).lean();

  if (media.length !== ids.length) {
    return { error: "One or more media attachments are invalid" };
  }

  const byId = new Map(media.map((item) => [String(item._id), item]));

  return {
    attachments: ids.map((id) => {
      const item = byId.get(id);
      return {
        mediaId: item._id,
        url: item.url,
        mediaType: item.mediaType,
        filename: item.originalFilename || item.filename || "",
      };
    }),
  };
};

const attachMediaUpdates = async (req, updates) => {
  const { ids, error, skip } = sanitizeAttachmentIds(req.body?.attachments);

  if (skip) return null;
  if (error) return { status: 400, error };

  if (!hasCompanyPermission(req.companyMembership, "media.view")) {
    return { status: 403, error: "You do not have permission to attach media" };
  }

  const resolved = await resolveAttachments(req.params.companyId, ids);
  if (resolved.error) return { status: 400, error: resolved.error };

  updates.attachments = resolved.attachments;
  return null;
};

const canModifyPost = (post, membership) => {
  if (post.status === "published" || post.status === "publishing") return false;

  return (
    MEMBER_EDITABLE_STATUSES.includes(post.status) ||
    hasCompanyPermission(membership, "posts.approve") ||
    hasCompanyPermission(membership, "posts.reject")
  );
};

const recordPostAudit = ({ req, action, post, metadata = {} }) => {
  // Best-effort: audit persistence must never break the request itself.
  recordAuditLog({
    action,
    resourceType: "post",
    resourceId: String(post._id),
    companyId: String(post.companyId),
    outcome: "success",
    actorUserId: req.user?._id,
    metadata,
  });
};

const parseDateBoundary = (value, endOfDay) => {
  const text = String(value ?? "").trim();

  if (!text) return { date: null };

  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return { error: "Date filters must use YYYY-MM-DD format" };
  }

  const date = new Date(`${text}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);

  if (Number.isNaN(date.getTime())) {
    return { error: "Date filter is invalid" };
  }

  return { date };
};

const getPostForCompany = async (companyId, postId) => {
  if (!mongoose.isValidObjectId(postId)) return null;

  return Post.findOne({ _id: postId, companyId });
};

const createPost = async (req, res) => {
  try {
    const { updates, error } = sanitizePostInput(req.body || {}, {
      requireContent: true,
    });

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const attachmentError = await attachMediaUpdates(req, updates);

    if (attachmentError) {
      return res.status(attachmentError.status).json({
        success: false,
        message: attachmentError.error,
      });
    }

    const post = await Post.create({
      ...updates,
      companyId: req.params.companyId,
      status: "draft",
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Post created successfully",
      data: { post: serializePost(post) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not create post",
    });
  }
};

const listPosts = async (req, res) => {
  try {
    const { status, platform, q } = req.query || {};
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const filter = { companyId: req.params.companyId };

    if (status !== undefined && status !== "") {
      const normalizedStatus = String(status).trim().toLowerCase();

      if (normalizedStatus === "cancelled") {
        // Cancelled schedules stay approved so they can be scheduled or
        // published again, but are listed separately.
        filter.status = "approved";
        filter.scheduleCancelledAt = { $ne: null };
      } else {
        if (!POST_STATUSES.includes(normalizedStatus)) {
          return res.status(400).json({
            success: false,
            message: "Invalid post status filter",
          });
        }

        filter.status = normalizedStatus;
      }
    }

    const archivedParam = String(req.query.archived || "").trim().toLowerCase();

    if (archivedParam && !["only", "all"].includes(archivedParam)) {
      return res.status(400).json({
        success: false,
        message: "Archived filter must be only or all",
      });
    }

    if (archivedParam !== "all") {
      filter.archivedAt = archivedParam === "only" ? { $ne: null } : null;
    }

    const andFilters = [];

    const MAX_PLATFORM_FILTER_LENGTH = 50;
    const MAX_SEARCH_LENGTH = 200;

    if (platform !== undefined && String(platform).trim() !== "") {
      const platformValue = String(platform).trim();

      if (platformValue.length > MAX_PLATFORM_FILTER_LENGTH) {
        return res.status(400).json({
          success: false,
          message: "Platform filter is too long",
        });
      }

      const platformRegex = new RegExp(
        `^${escapeRegex(platformValue)}$`,
        "i"
      );

      andFilters.push({
        $or: [{ platform: platformRegex }, { platforms: platformRegex }],
      });
    }

    if (q !== undefined && String(q).trim() !== "") {
      const searchValue = String(q).trim();

      if (searchValue.length > MAX_SEARCH_LENGTH) {
        return res.status(400).json({
          success: false,
          message: "Search query is too long",
        });
      }

      const regex = new RegExp(escapeRegex(searchValue), "i");
      andFilters.push({
        $or: [{ title: regex }, { topic: regex }, { content: regex }],
      });
    }

    const from = parseDateBoundary(req.query.from, false);
    const to = parseDateBoundary(req.query.to, true);

    if (from.error || to.error) {
      return res.status(400).json({
        success: false,
        message: from.error || to.error,
      });
    }

    if (from.date && to.date && from.date.getTime() > to.date.getTime()) {
      return res.status(400).json({
        success: false,
        message: "From date must be before the to date",
      });
    }

    const SCHEDULE_DATE_FIELDS = ["createdAt", "publishedAt", "scheduledAt"];
    const dateFieldParam = String(req.query.dateField || "createdAt").trim();

    if (!SCHEDULE_DATE_FIELDS.includes(dateFieldParam)) {
      return res.status(400).json({
        success: false,
        message: "Date field must be createdAt, publishedAt, or scheduledAt",
      });
    }

    if (from.date || to.date) {
      filter[dateFieldParam] = {
        ...(from.date ? { $gte: from.date } : {}),
        ...(to.date ? { $lte: to.date } : {}),
      };
    }

    const sortParam = String(req.query.sort || "").trim().toLowerCase();

    if (sortParam && !["newest", "oldest"].includes(sortParam)) {
      return res.status(400).json({
        success: false,
        message: "Sort must be newest or oldest",
      });
    }

    const sortByParam = String(req.query.sortBy || "createdAt").trim();

    if (!SCHEDULE_DATE_FIELDS.includes(sortByParam)) {
      return res.status(400).json({
        success: false,
        message: "Sort field must be createdAt, publishedAt, or scheduledAt",
      });
    }

    const sortSpec = {
      [sortByParam]: sortParam === "oldest" ? 1 : -1,
    };

    if (andFilters.length > 0) {
      filter.$and = andFilters;
    }

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("createdBy", "name")
        .populate("archivedBy", "name")
        .lean(),
      Post.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: {
        posts: posts.map(serializePost),
        total,
        page,
        limit,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load posts",
    });
  }
};

const getPost = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.postId)) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    const post = await Post.findOne({
      _id: req.params.postId,
      companyId: req.params.companyId,
    })
      .populate("createdBy", "name")
      .populate("archivedBy", "name")
      .lean();

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    return res.json({
      success: true,
      data: { post: serializePost(post) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load post",
    });
  }
};

const updatePost = async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (!canModifyPost(post, req.companyMembership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to edit this post",
      });
    }

    const { updates, error } = sanitizePostInput(req.body || {});

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const attachmentError = await attachMediaUpdates(req, updates);

    if (attachmentError) {
      return res.status(attachmentError.status).json({
        success: false,
        message: attachmentError.error,
      });
    }

    if (updates.content !== undefined && updates.content.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Content cannot be empty",
      });
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid post updates provided",
      });
    }

    Object.assign(post, updates);
    await post.save();

    return res.json({
      success: true,
      message: "Post updated successfully",
      data: { post: serializePost(post) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not update post",
    });
  }
};

const deletePost = async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    // Published records may be removed from the app (the external platform
    // message is never touched here). In-flight publishes stay locked.
    const deletable =
      post.status === "published" ||
      canModifyPost(post, req.companyMembership);

    if (!deletable) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete this post",
      });
    }

    const deletedStatus = post.status;
    await post.deleteOne();

    recordPostAudit({
      req,
      action: "post.delete",
      post,
      metadata: { status: deletedStatus },
    });

    return res.json({
      success: true,
      message: "Post deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not delete post",
    });
  }
};

const submitPost = async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (!["draft", "rejected"].includes(post.status)) {
      return res.status(409).json({
        success: false,
        message: "Only draft or rejected posts can be submitted for approval",
      });
    }

    post.status = "pending_approval";
    await post.save();

    recordPostAudit({
      req,
      action: "post.submit",
      post,
      metadata: { status: post.status },
    });

    return res.json({
      success: true,
      message: "Post submitted for approval",
      data: { post: serializePost(post) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not submit post",
    });
  }
};

const reviewPost = (nextStatus) => async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (post.status !== "pending_approval") {
      return res.status(409).json({
        success: false,
        message: "Only posts pending approval can be reviewed",
      });
    }

    let rejectionReason = "";

    if (nextStatus === "rejected") {
      rejectionReason = String(req.body?.reason ?? "").trim();

      if (rejectionReason.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Rejection reason must be 1000 characters or fewer",
        });
      }
    }

    post.status = nextStatus;
    post.rejectionReason = nextStatus === "rejected" ? rejectionReason : "";
    post.reviewedAt = new Date();
    post.reviewedBy = req.user._id;
    await post.save();

    recordPostAudit({
      req,
      action: nextStatus === "approved" ? "post.approve" : "post.reject",
      post,
      metadata: {
        status: nextStatus,
        ...(rejectionReason ? { reason: rejectionReason } : {}),
      },
    });

    return res.json({
      success: true,
      message: `Post ${nextStatus === "approved" ? "approved" : "rejected"} successfully`,
      data: { post: serializePost(post) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not review post",
    });
  }
};

const parseSchedulePayload = (body = {}) => {
  const timezoneValue = body.timezone ?? body.scheduleTimezone;
  const timezone =
    timezoneValue === undefined || timezoneValue === null
      ? ""
      : String(timezoneValue).trim();

  if (timezone && !isValidTimeZone(timezone)) {
    return { error: "Timezone is invalid" };
  }

  let scheduledAt;

  if (body.date !== undefined || body.time !== undefined) {
    if (!timezone) {
      return {
        error: "Timezone is required when scheduling with a local date and time",
      };
    }

    scheduledAt = zonedDateTimeToUtc(body.date, body.time, timezone);

    if (!scheduledAt) {
      return {
        error:
          "Scheduled time is invalid or does not exist in the selected timezone",
      };
    }
  } else {
    const scheduledAtValue = body.scheduledAt;

    if (
      scheduledAtValue === undefined ||
      scheduledAtValue === null ||
      String(scheduledAtValue).trim() === ""
    ) {
      return { error: "Scheduled date is required" };
    }

    scheduledAt = new Date(scheduledAtValue);

    if (Number.isNaN(scheduledAt.getTime())) {
      return { error: "Scheduled date must be valid" };
    }
  }

  if (scheduledAt.getTime() <= Date.now()) {
    return { error: "Scheduled date must be in the future" };
  }

  return { scheduledAt, timezone };
};

const resolveSchedulePlatform = (post, requestedPlatform) => {
  const requested = normalizePlatform(requestedPlatform);

  if (requested) {
    if (!isSupportedPlatform(requested)) {
      return {
        error: "Scheduling is not supported for the selected platform",
      };
    }

    const configured = [
      post.platform,
      ...(Array.isArray(post.platforms) ? post.platforms : []),
    ]
      .map(normalizePlatform)
      .filter(Boolean);

    if (configured.length > 0 && !configured.includes(requested)) {
      return {
        error: "The selected platform is not configured for this post",
      };
    }

    return { platform: requested };
  }

  const fallback = resolvePostPlatform(post) || "telegram";

  if (!isSupportedPlatform(fallback)) {
    return { error: "Scheduling is not supported for the selected platform" };
  }

  return { platform: fallback };
};

const prepareScheduleTarget = async (req, post) => {
  const parsed = parseSchedulePayload(req.body || {});

  if (parsed.error) {
    return { status: 400, message: parsed.error };
  }

  if (!String(post.content || "").trim()) {
    return { status: 409, message: "Post content is empty" };
  }

  const platformResult = resolveSchedulePlatform(post, req.body?.platform);

  if (platformResult.error) {
    return { status: 400, message: platformResult.error };
  }

  const target = await validateScheduleTarget({
    companyId: post.companyId,
    platform: platformResult.platform,
    accountId: req.body?.accountId ?? req.body?.scheduleAccountId,
  });

  if (!target.ok) {
    return { status: target.status, message: target.message };
  }

  return { parsed, target };
};

const schedulePost = async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (post.status !== "approved") {
      return res.status(409).json({
        success: false,
        message:
          "Only approved posts can be scheduled. Approve the post before scheduling it.",
      });
    }

    const prepared = await prepareScheduleTarget(req, post);

    if (prepared.message) {
      return res.status(prepared.status).json({
        success: false,
        message: prepared.message,
      });
    }

    const { parsed, target } = prepared;

    // Atomic transition guards against concurrent approvals/cancellations.
    const updated = await Post.findOneAndUpdate(
      { _id: post._id, companyId: post.companyId, status: "approved" },
      {
        $set: {
          status: "scheduled",
          scheduledAt: parsed.scheduledAt,
          scheduleTimezone: parsed.timezone,
          schedulePlatform: target.platform,
          scheduleAccountId: target.accountId,
          scheduleCancelledAt: null,
          scheduledRetryAt: null,
          publishingStartedAt: null,
          lastPublishError: "",
          publishAttempts: 0,
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message:
          "Post status changed while scheduling. Refresh and try again.",
      });
    }

    recordPostAudit({
      req,
      action: "post.schedule",
      post: updated,
      metadata: {
        status: updated.status,
        platform: target.platform,
        timezone: parsed.timezone || "UTC",
      },
    });

    return res.json({
      success: true,
      message: "Post scheduled successfully",
      data: { post: serializePost(updated) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not schedule post",
    });
  }
};

const reschedulePost = async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (post.status !== "scheduled") {
      return res.status(409).json({
        success: false,
        message: "Only scheduled posts can be rescheduled",
      });
    }

    const prepared = await prepareScheduleTarget(req, post);

    if (prepared.message) {
      return res.status(prepared.status).json({
        success: false,
        message: prepared.message,
      });
    }

    const { parsed, target } = prepared;

    const updated = await Post.findOneAndUpdate(
      { _id: post._id, companyId: post.companyId, status: "scheduled" },
      {
        $set: {
          scheduledAt: parsed.scheduledAt,
          scheduleTimezone: parsed.timezone,
          schedulePlatform: target.platform,
          scheduleAccountId: target.accountId,
          scheduleCancelledAt: null,
          scheduledRetryAt: null,
          publishingStartedAt: null,
          lastPublishError: "",
          publishAttempts: 0,
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message:
          "Post is no longer scheduled. Refresh and try again.",
      });
    }

    recordPostAudit({
      req,
      action: "post.reschedule",
      post: updated,
      metadata: {
        platform: target.platform,
        timezone: parsed.timezone || "UTC",
      },
    });

    return res.json({
      success: true,
      message: "Schedule updated successfully",
      data: { post: serializePost(updated) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not reschedule post",
    });
  }
};

const cancelSchedule = async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (post.status !== "scheduled") {
      return res.status(409).json({
        success: false,
        message: "Only scheduled posts can be cancelled",
      });
    }

    const updated = await Post.findOneAndUpdate(
      { _id: post._id, companyId: post.companyId, status: "scheduled" },
      {
        $set: {
          status: "approved",
          scheduleCancelledAt: new Date(),
          scheduledRetryAt: null,
          publishingStartedAt: null,
          lastPublishError: "",
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message:
          "Post is no longer scheduled. Refresh and try again.",
      });
    }

    recordPostAudit({
      req,
      action: "post.schedule.cancel",
      post: updated,
      metadata: {
        status: "cancelled",
        platform: updated.schedulePlatform || "",
        scheduledAt: updated.scheduledAt
          ? updated.scheduledAt.toISOString()
          : null,
      },
    });

    return res.json({
      success: true,
      message: "Schedule cancelled. The post is approved and ready to schedule again.",
      data: { post: serializePost(updated) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not cancel schedule",
    });
  }
};

const publishPost = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.postId)) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    const post = await Post.findOne({
      _id: req.params.postId,
      companyId: req.params.companyId,
    }).lean();

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    const platform = resolvePostPlatform(post);

    if (!isSupportedPlatform(platform)) {
      return res.status(400).json({
        success: false,
        message: "Publishing is not supported for this post's platform",
      });
    }

    if (!String(post.content || "").trim()) {
      return res.status(409).json({
        success: false,
        message: "Post content is empty",
      });
    }

    const publisher = resolvePublisher(platform);
    const accountId =
      platform === "telegram" ? undefined : post.scheduleAccountId || undefined;

    const result = await publisher({
      postId: req.params.postId,
      companyId: req.params.companyId,
      trigger: "manual",
      actorUserId: req.user._id,
      ...(accountId ? { accountId } : {}),
    });

    if (!result.ok) {
      return res.status(result.httpStatus || 500).json({
        success: false,
        message: result.message || "Could not publish post",
      });
    }

    const updated = await Post.findOne({
      _id: req.params.postId,
      companyId: req.params.companyId,
    }).lean();

    return res.json({
      success: true,
      message: `Post published to ${getPlatformLabel(platform)}`,
      data: { post: serializePost(updated) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not publish post",
    });
  }
};

const archivePost = async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (post.status !== "published") {
      return res.status(409).json({
        success: false,
        message: "Only published posts can be archived",
      });
    }

    if (post.archivedAt) {
      return res.status(409).json({
        success: false,
        message: "Post is already archived",
      });
    }

    post.archivedAt = new Date();
    post.archivedBy = req.user._id;
    await post.save();

    recordPostAudit({
      req,
      action: "post.archive",
      post,
      metadata: { status: post.status },
    });

    const serialized = serializePost(post);

    if (!serialized.archivedByName && req.user?.name) {
      serialized.archivedByName = req.user.name;
    }

    return res.json({
      success: true,
      message: "Post archived",
      data: { post: serialized },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not archive post",
    });
  }
};

const restorePost = async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (!post.archivedAt) {
      return res.status(409).json({
        success: false,
        message: "Post is not archived",
      });
    }

    post.archivedAt = null;
    post.archivedBy = null;
    await post.save();

    recordPostAudit({
      req,
      action: "post.restore",
      post,
      metadata: { status: post.status },
    });

    return res.json({
      success: true,
      message: "Post restored from archive",
      data: { post: serializePost(post) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not restore post",
    });
  }
};

const deletePostTelegramMessage = async (req, res) => {
  try {
    const post = await getPostForCompany(req.params.companyId, req.params.postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (post.status !== "published") {
      return res.status(409).json({
        success: false,
        message: "Only published posts can have their Telegram message removed",
      });
    }

    if (post.telegramMessageDeletedAt) {
      return res.status(409).json({
        success: false,
        message: "The Telegram message was already removed",
      });
    }

    const messageId = Number(post.telegramMessageId);

    if (
      !post.telegramChatId ||
      !Number.isSafeInteger(messageId) ||
      messageId <= 0
    ) {
      return res.status(409).json({
        success: false,
        message: "This post has no stored Telegram message reference",
      });
    }

    const result = await deleteTelegramMessage({
      companyId: req.params.companyId,
      postId: post._id,
      chatId: post.telegramChatId,
      messageId,
      actorUserId: req.user._id,
    });

    if (!result.ok) {
      return res.status(result.httpStatus || 502).json({
        success: false,
        message: result.message || "Could not delete the Telegram message",
        code: result.code || "telegram_delete_failed",
      });
    }

    post.telegramMessageDeletedAt = new Date();
    await post.save();

    recordPostAudit({
      req,
      action: "post.telegram.delete",
      post,
      metadata: { status: post.status },
    });

    return res.json({
      success: true,
      message: "Telegram message deleted",
      data: { post: serializePost(post) },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not delete the Telegram message",
    });
  }
};

const getPostStats = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.companyId)) {
      return res.status(404).json({
        success: false,
        message: "Company not found",
      });
    }

    const companyObjectId = new mongoose.Types.ObjectId(req.params.companyId);
    const now = new Date();
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const startOfMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    );

    const [
      rows,
      archivedCount,
      platformRows,
      publishedToday,
      publishedThisMonth,
      overdueSchedules,
      cancelledSchedules,
      failedSchedules,
      nextScheduledPost,
    ] = await Promise.all([
        Post.aggregate([
          { $match: { companyId: companyObjectId, archivedAt: null } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        Post.countDocuments({
          companyId: companyObjectId,
          archivedAt: { $ne: null },
        }),
        Post.aggregate([
          {
            $match: {
              companyId: companyObjectId,
              status: "published",
              archivedAt: null,
            },
          },
          {
            $project: {
              list: {
                $cond: [
                  { $gt: [{ $size: { $ifNull: ["$platforms", []] } }, 0] },
                  "$platforms",
                  {
                    $cond: [
                      { $gt: [{ $strLenCP: { $ifNull: ["$platform", ""] } }, 0] },
                      ["$platform"],
                      [],
                    ],
                  },
                ],
              },
            },
          },
          { $unwind: "$list" },
          { $group: { _id: "$list", count: { $sum: 1 } } },
        ]),
        Post.countDocuments({
          companyId: companyObjectId,
          status: "published",
          archivedAt: null,
          publishedAt: { $gte: startOfToday },
        }),
        Post.countDocuments({
          companyId: companyObjectId,
          status: "published",
          archivedAt: null,
          publishedAt: { $gte: startOfMonth },
        }),
        Post.countDocuments({
          companyId: companyObjectId,
          status: "scheduled",
          archivedAt: null,
          scheduledAt: { $lte: now },
        }),
        Post.countDocuments({
          companyId: companyObjectId,
          status: "approved",
          archivedAt: null,
          scheduleCancelledAt: { $ne: null },
        }),
        Post.countDocuments({
          companyId: companyObjectId,
          status: "publish_failed",
          archivedAt: null,
          scheduledAt: { $ne: null },
        }),
        Post.findOne({
          companyId: companyObjectId,
          status: "scheduled",
          archivedAt: null,
          scheduledAt: { $gt: now },
        })
          .sort({ scheduledAt: 1 })
          .select(
            "title content scheduledAt scheduleTimezone schedulePlatform scheduleAccountId platform platforms status"
          )
          .lean(),
      ]);

    const byStatus = {};
    POST_STATUSES.forEach((status) => {
      byStatus[status] = 0;
    });

    let total = 0;

    for (const row of rows) {
      if (!Object.prototype.hasOwnProperty.call(byStatus, row._id)) continue;

      byStatus[row._id] = row.count;
      total += row.count;
    }

    const byPlatform = {};

    for (const row of platformRows) {
      if (typeof row._id !== "string" || !row._id) continue;

      byPlatform[row._id] = row.count;
    }

    return res.json({
      success: true,
      data: {
        total,
        byStatus,
        archived: archivedCount,
        published: {
          total: byStatus.published,
          today: publishedToday,
          thisMonth: publishedThisMonth,
          failed: byStatus.publish_failed,
          byPlatform,
        },
        scheduling: {
          total: byStatus.scheduled,
          overdue: overdueSchedules,
          cancelled: cancelledSchedules,
          failed: failedSchedules,
          next: nextScheduledPost
            ? {
                id: String(nextScheduledPost._id),
                title: nextScheduledPost.title || "",
                content: String(nextScheduledPost.content || "").slice(0, 200),
                scheduledAt: nextScheduledPost.scheduledAt,
                scheduleTimezone: nextScheduledPost.scheduleTimezone || "",
                schedulePlatform: nextScheduledPost.schedulePlatform || "",
                scheduleAccountId: nextScheduledPost.scheduleAccountId
                  ? String(nextScheduledPost.scheduleAccountId)
                  : null,
                platform: nextScheduledPost.platform || "",
                platforms: Array.isArray(nextScheduledPost.platforms)
                  ? nextScheduledPost.platforms
                  : [],
                status: nextScheduledPost.status,
                schedulingStatus: getSchedulingStatus(nextScheduledPost),
              }
            : null,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load post statistics",
    });
  }
};

module.exports = {
  createPost,
  listPosts,
  getPost,
  getPostStats,
  updatePost,
  deletePost,
  archivePost,
  restorePost,
  deletePostTelegramMessage,
  submitPost,
  approvePost: reviewPost("approved"),
  rejectPost: reviewPost("rejected"),
  schedulePost,
  reschedulePost,
  cancelSchedule,
  publishPost,
};
