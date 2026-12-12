const User = require("../models/User");
const Post = require("../models/Post");
const AiUsageLog = require("../models/AiUsageLog");
const Company = require("../models/Company");

const KNOWN_STATUSES = [
  "draft",
  "pending_approval",
  "pending",
  "approved",
  "rejected",
  "scheduled",
  "publishing",
  "published",
  "publish_failed",
];

const capitalize = (value) => {
  const text = String(value || "").trim();
  if (!text) return "Unknown";
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const formatPlatform = (post) => {
  const platforms =
    Array.isArray(post.platforms) && post.platforms.length > 0
      ? post.platforms
      : post.platform
        ? [post.platform]
        : [];

  if (platforms.length === 0) return "Unknown";

  return platforms
    .map((platform) => capitalize(platform))
    .join(", ");
};

const DAY_MS = 24 * 60 * 60 * 1000;

const parseAnalyticsDateRange = (query = {}) => {
  const now = new Date();
  const hasFrom = query.from !== undefined && query.from !== "";
  const hasTo = query.to !== undefined && query.to !== "";

  const parseDate = (value, endOfDay = false) => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
    const date = new Date(isDateOnly ? `${trimmed}T00:00:00.000Z` : trimmed);
    if (Number.isNaN(date.getTime())) return null;
    if (isDateOnly && endOfDay) {
      date.setUTCHours(23, 59, 59, 999);
    }
    return date;
  };

  const fromDate = hasFrom ? parseDate(query.from, false) : null;
  const toDate = hasTo ? parseDate(query.to, true) : null;

  if (hasFrom && !fromDate) return { error: "Invalid 'from' date" };
  if (hasTo && !toDate) return { error: "Invalid 'to' date" };

  let start = fromDate;
  let end = toDate;

  if (!hasFrom && !hasTo) {
    start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 30)
    );
    end = now;
  } else if (hasFrom && !hasTo) {
    end = now;
  } else if (!hasFrom && hasTo) {
    start = new Date(end.getTime() - 30 * DAY_MS);
  }

  if (start.getTime() > end.getTime()) {
    return { error: "'from' must be before or equal to 'to'" };
  }

  return { fromDate: start, toDate: end };
};

const eachDayUTC = (fromDate, toDate) => {
  const days = [];
  const cursor = new Date(
    Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate())
  );
  const end = new Date(
    Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth(), toDate.getUTCDate())
  );

  while (cursor.getTime() <= end.getTime()) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return days;
};

const buildDailySeries = (rows, fromDate, toDate, fields) => {
  const byDate = new Map((rows || []).map((row) => [row._id, row]));

  return eachDayUTC(fromDate, toDate).map((date) => {
    const row = byDate.get(date) || {};
    const entry = { date };

    for (const field of fields) {
      entry[field] = Number(row[field] || 0);
    }

    return entry;
  });
};

const ratio = (part, total) =>
  total > 0 ? Math.round((part / total) * 10000) / 10000 : 0;

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

const computePercentile = (values, percentile) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1)
  );
  return sorted[index];
};

const getDashboardAnalytics = async (req, res) => {
  try {
    const dateRange = parseAnalyticsDateRange(req.query || {});

    if (dateRange.error) {
      return res.status(400).json({ success: false, message: dateRange.error });
    }

    const { fromDate, toDate } = dateRange;
    const dateMatch = { $gte: fromDate, $lte: toDate };

    const [
      totalUsers,
      totalPosts,
      statusCounts,
      platformBreakdown,
      recentPosts,
    ] = await Promise.all([
      User.countDocuments({}),
      Post.countDocuments({}),
      Post.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),
      Post.aggregate([
        {
          $project: {
            platformList: {
              $cond: [
                { $isArray: "$platforms" },
                {
                  $cond: [
                    { $gt: [{ $size: "$platforms" }, 0] },
                    "$platforms",
                    {
                      $cond: [
                        {
                          $and: [
                            { $ne: ["$platform", null] },
                            { $ne: ["$platform", ""] },
                          ],
                        },
                        ["$platform"],
                        [],
                      ],
                    },
                  ],
                },
                {
                  $cond: [
                    {
                      $and: [
                        { $ne: ["$platform", null] },
                        { $ne: ["$platform", ""] },
                      ],
                    },
                    ["$platform"],
                    [],
                  ],
                },
              ],
            },
            status: 1,
          },
        },
        { $unwind: "$platformList" },
        {
          $group: {
            _id: {
              platform: { $toLower: "$platformList" },
              status: { $toLower: { $ifNull: ["$status", "unknown"] } },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.platform": 1, "_id.status": 1 } },
      ]),
      Post.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .select(
          "title topic platform platforms status contentType language createdAt publishedAt reviewedAt scheduledAt"
        )
        .lean(),
    ]);

    const statusMap = statusCounts.reduce((acc, item) => {
      const status = String(item._id || "").toLowerCase();
      if (status) acc[status] = item.count;
      return acc;
    }, {});

    const totals = {
      users: totalUsers,
      posts: totalPosts,
      pendingApprovals:
        (statusMap.pending_approval || 0) + (statusMap.pending || 0),
      drafts: statusMap.draft || 0,
      approvedPosts: statusMap.approved || 0,
      rejectedPosts: statusMap.rejected || 0,
      publishedPosts: statusMap.published || 0,
      scheduledPosts: statusMap.scheduled || 0,
    };

    const byPlatformMap = {};

    for (const row of platformBreakdown) {
      const platformKey = String(row._id?.platform || "unknown").toLowerCase();
      const statusKey = String(row._id?.status || "unknown").toLowerCase();
      const normalizedStatusKey =
        statusKey === "pending_approval" ? "pending" : statusKey;
      const platformName = capitalize(platformKey);

      if (!byPlatformMap[platformName]) {
        byPlatformMap[platformName] = {
          platform: platformName,
          total: 0,
          pending: 0,
          approved: 0,
          rejected: 0,
          published: 0,
          scheduled: 0,
          other: 0,
        };
      }

      const bucket = byPlatformMap[platformName];
      bucket.total += row.count;

      if (KNOWN_STATUSES.includes(normalizedStatusKey)) {
        bucket[normalizedStatusKey] += row.count;
      } else {
        bucket.other += row.count;
      }
    }

    const byPlatform = Object.values(byPlatformMap).sort((a, b) =>
      a.platform.localeCompare(b.platform)
    );

    const recentActivityPosts = recentPosts.map((post) => ({
      id: post._id.toString(),
      title: post.title || post.topic || "Untitled post",
      platform: formatPlatform(post),
      status: capitalize(post.status),
      date: post.publishedAt || post.reviewedAt || post.createdAt || null,
      createdAt: post.createdAt || null,
      contentType: post.contentType || "",
      language: post.language || "",
    }));

    const [
      postTimeSeriesResult,
      distributionResult,
      aiUsageResult,
      aiLatencyDocs,
      companySummaryResult,
    ] = await Promise.all([
      Post.aggregate([
        {
          $facet: {
            created: [
              { $match: { createdAt: dateMatch } },
              {
                $group: {
                  _id: {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$createdAt",
                      timezone: "UTC",
                    },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
            published: [
              { $match: { publishedAt: dateMatch } },
              {
                $group: {
                  _id: {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$publishedAt",
                      timezone: "UTC",
                    },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
            scheduled: [
              { $match: { scheduledAt: dateMatch } },
              {
                $group: {
                  _id: {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$scheduledAt",
                      timezone: "UTC",
                    },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
          },
        },
      ]),
      Post.aggregate([
        { $match: { createdAt: dateMatch } },
        {
          $facet: {
            byStatus: [
              { $group: { _id: "$status", count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
            byContentType: [
              { $group: { _id: "$contentType", count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
            byLanguage: [
              { $group: { _id: "$language", count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
          },
        },
      ]),
      AiUsageLog.aggregate([
        {
          $match: {
            createdAt: dateMatch,
            $or: [{ operation: "generate" }, { operation: { $exists: false } }],
          },
        },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  requests: { $sum: 1 },
                  successes: {
                    $sum: { $cond: [{ $eq: ["$status", "success"] }, 1, 0] },
                  },
                  errors: {
                    $sum: { $cond: [{ $eq: ["$status", "error"] }, 1, 0] },
                  },
                  inputTokens: { $sum: "$inputTokens" },
                  outputTokens: { $sum: "$outputTokens" },
                  totalTokens: { $sum: "$totalTokens" },
                  avgLatencyMs: { $avg: "$latencyMs" },
                },
              },
            ],
            byModel: [
              {
                $group: {
                  _id: { provider: "$provider", model: "$model" },
                  requests: { $sum: 1 },
                  successes: {
                    $sum: { $cond: [{ $eq: ["$status", "success"] }, 1, 0] },
                  },
                  errors: {
                    $sum: { $cond: [{ $eq: ["$status", "error"] }, 1, 0] },
                  },
                  totalTokens: { $sum: "$totalTokens" },
                  avgLatencyMs: { $avg: "$latencyMs" },
                },
              },
              { $sort: { requests: -1 } },
            ],
            byErrorCategory: [
              { $match: { errorCategory: { $nin: [null, ""] } } },
              { $group: { _id: "$errorCategory", count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
            daily: [
              {
                $group: {
                  _id: {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: "$createdAt",
                      timezone: "UTC",
                    },
                  },
                  requests: { $sum: 1 },
                  successes: {
                    $sum: { $cond: [{ $eq: ["$status", "success"] }, 1, 0] },
                  },
                  errors: {
                    $sum: { $cond: [{ $eq: ["$status", "error"] }, 1, 0] },
                  },
                },
              },
              { $sort: { _id: 1 } },
            ],
          },
        },
      ]),
      AiUsageLog.find({
        createdAt: dateMatch,
        $or: [{ operation: "generate" }, { operation: { $exists: false } }],
      })
        .select("latencyMs")
        .lean(),
      Company.aggregate([
        {
          $facet: {
            total: [{ $count: "count" }],
            active: [{ $match: { status: "active" } }, { $count: "count" }],
            suspended: [
              { $match: { status: "suspended" } },
              { $count: "count" },
            ],
          },
        },
      ]),
    ]);

    const postSeries = postTimeSeriesResult[0] || {};
    const distributionFacet = distributionResult[0] || {};
    const aiFacet = aiUsageResult[0] || {};
    const aiTotalsRow = (aiFacet.totals || [])[0] || {};
    const companyFacet = companySummaryResult[0] || {};

    const timeSeries = {
      postsCreated: buildDailySeries(postSeries.created || [], fromDate, toDate, [
        "count",
      ]),
      postsPublished: buildDailySeries(
        postSeries.published || [],
        fromDate,
        toDate,
        ["count"]
      ),
      postsScheduled: buildDailySeries(
        postSeries.scheduled || [],
        fromDate,
        toDate,
        ["count"]
      ),
      aiGenerations: buildDailySeries(aiFacet.daily || [], fromDate, toDate, [
        "requests",
        "successes",
        "errors",
      ]),
    };

    const latencies = (aiLatencyDocs || []).map(
      (doc) => Number(doc.latencyMs) || 0
    );
    const requests = Number(aiTotalsRow.requests || 0);
    const successes = Number(aiTotalsRow.successes || 0);
    const errors = Number(aiTotalsRow.errors || 0);

    const aiUsage = {
      totals: {
        requests,
        successes,
        errors,
        successRate: ratio(successes, requests),
        errorRate: ratio(errors, requests),
        inputTokens: Number(aiTotalsRow.inputTokens || 0),
        outputTokens: Number(aiTotalsRow.outputTokens || 0),
        totalTokens: Number(aiTotalsRow.totalTokens || 0),
        avgLatencyMs: round2(aiTotalsRow.avgLatencyMs || 0),
        p95LatencyMs: round2(computePercentile(latencies, 95)),
      },
      byModel: (aiFacet.byModel || []).map((row) => {
        const rowRequests = Number(row.requests || 0);
        const rowSuccesses = Number(row.successes || 0);
        const rowErrors = Number(row.errors || 0);

        return {
          provider: row._id?.provider || "",
          model: row._id?.model || "",
          requests: rowRequests,
          successes: rowSuccesses,
          errors: rowErrors,
          successRate: ratio(rowSuccesses, rowRequests),
          totalTokens: Number(row.totalTokens || 0),
          avgLatencyMs: round2(row.avgLatencyMs || 0),
        };
      }),
      byErrorCategory: (aiFacet.byErrorCategory || []).map((row) => ({
        errorCategory: row._id || "unknown",
        count: Number(row.count || 0),
      })),
    };

    const toLabel = (value) =>
      value === null || value === undefined || value === ""
        ? "unknown"
        : String(value);

    const distribution = {
      byStatus: (distributionFacet.byStatus || []).map((row) => ({
        status: toLabel(row._id),
        count: Number(row.count || 0),
      })),
      byContentType: (distributionFacet.byContentType || []).map((row) => ({
        contentType: toLabel(row._id),
        count: Number(row.count || 0),
      })),
      byLanguage: (distributionFacet.byLanguage || []).map((row) => ({
        language: toLabel(row._id),
        count: Number(row.count || 0),
      })),
    };

    const companies = {
      total: Number(companyFacet.total?.[0]?.count || 0),
      active: Number(companyFacet.active?.[0]?.count || 0),
      suspended: Number(companyFacet.suspended?.[0]?.count || 0),
    };

    return res.json({
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        totals,
        publishingStats: {
          byPlatform,
        },
        recentActivity: {
          count: recentActivityPosts.length,
          posts: recentActivityPosts,
        },
        timeSeries,
        aiUsage,
        distribution,
        companies,
      },
    });
  } catch (error) {
    console.error("Dashboard analytics failed:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not load dashboard analytics",
    });
  }
};

module.exports = {
  getDashboardAnalytics,
};
