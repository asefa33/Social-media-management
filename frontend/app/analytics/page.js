"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "../../lib/AuthProvider";
import RequireAuth from "../../components/auth/RequireAuth";
import Skeleton from "../../components/ui/Skeleton";
import { API_URL, getToken } from "../../lib/auth";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";

const getStatusColor = (status) => {
  switch (String(status || "").toLowerCase()) {
    case "published":
    case "approved":
      return "bg-green-100 text-green-700";
    case "pending":
    case "pending_approval":
      return "bg-amber-100 text-amber-700";
    case "scheduled":
      return "bg-blue-100 text-blue-700";
    case "rejected":
      return "bg-red-100 text-red-700";
    case "draft":
      return "bg-slate-100 text-slate-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
};

const formatPostDate = (value) => {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
};

const formatNumber = (value) => Number(value || 0).toLocaleString();

const formatPercent = (rate) => `${(Number(rate || 0) * 100).toFixed(1)}%`;

const formatLatency = (value) => {
  const ms = Number(value || 0);
  if (!ms) return "0 ms";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
};

const StatCard = ({ title, value, subtitle, icon: Icon, color }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex items-center justify-between">
      <div className={`rounded-xl p-3 ${color}`}>
        <Icon size={22} />
      </div>
    </div>
    <p className="mt-4 text-sm text-slate-500">{title}</p>
    <h3 className="mt-1 text-3xl font-bold text-slate-900">{value}</h3>
    {subtitle ? (
      <p className="mt-1 text-xs font-medium text-slate-400">{subtitle}</p>
    ) : null}
  </div>
);

const DistributionBar = ({ label, count, total }) => {
  const percent = total > 0 ? (count / total) * 100 : 0;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="text-slate-500">
          {formatNumber(count)} ({percent.toFixed(1)}%)
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-blue-600"
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
    </div>
  );
};

const DistributionCard = ({ title, items, labelKey }) => {
  const total = items.reduce((sum, item) => sum + Number(item.count || 0), 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="font-bold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs text-slate-500">
        Posts created in the selected range
      </p>

      <div className="mt-5 space-y-4">
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">No data in this range.</p>
        ) : (
          items.map((item, index) => (
            <DistributionBar
              key={`${labelKey}-${item[labelKey] || "unknown"}-${index}`}
              label={item[labelKey] || "unknown"}
              count={item.count}
              total={total}
            />
          ))
        )}
      </div>
    </div>
  );
};

const TimeSeriesChart = ({ title, subtitle, series, emptyMessage }) => {
  const width = 760;
  const height = 260;
  const padLeft = 40;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 30;

  const pointCount = series[0]?.data?.length || 0;
  const maxValue = Math.max(
    1,
    ...series.flatMap((s) =>
      (s.data || []).map((d) => Number(d[s.valueKey] || 0))
    )
  );
  const hasData = series.some((s) =>
    (s.data || []).some((d) => Number(d[s.valueKey] || 0) > 0)
  );

  const xFor = (index) => {
    if (pointCount <= 1) return padLeft + (width - padLeft - padRight) / 2;
    return (
      padLeft +
      (index / (pointCount - 1)) * (width - padLeft - padRight)
    );
  };

  const yFor = (value) =>
    padTop + (1 - value / maxValue) * (height - padTop - padBottom);

  const firstDate = series[0]?.data?.[0]?.date;
  const lastDate = series[0]?.data?.[pointCount - 1]?.date;
  const midIndex = Math.floor((pointCount - 1) / 2);
  const midDate = series[0]?.data?.[midIndex]?.date;

  return (
    <div className="animate-fade-up rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900">{title}</h3>
          {subtitle ? (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {series.map((s) => (
            <div key={s.name} className="flex items-center gap-2 text-xs">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span className="text-slate-600">{s.name}</span>
            </div>
          ))}
        </div>
      </div>

      {!hasData ? (
        <p className="mt-8 text-center text-sm text-slate-500">
          {emptyMessage || "No data in the selected range."}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-64 w-full min-w-[560px]"
            role="img"
            aria-label={title}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = padTop + ratio * (height - padTop - padBottom);
              const value = Math.round(maxValue * (1 - ratio));
              return (
                <g key={ratio}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#94a3b8"
                  >
                    {value}
                  </text>
                </g>
              );
            })}

            {series.map((s) => {
              const points = (s.data || [])
                .map((d, index) => {
                  const value = Number(d[s.valueKey] || 0);
                  return `${xFor(index)},${yFor(value)}`;
                })
                .join(" ");

              return (
                <g key={s.name}>
                  <polyline
                    points={points}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {(s.data || []).map((d, index) => {
                    const value = Number(d[s.valueKey] || 0);
                    return (
                      <circle
                        key={`${s.name}-${d.date}-${index}`}
                        cx={xFor(index)}
                        cy={yFor(value)}
                        r="3"
                        fill={s.color}
                      />
                    );
                  })}
                </g>
              );
            })}

            <text
              x={padLeft}
              y={height - 8}
              fontSize="10"
              fill="#94a3b8"
            >
              {firstDate}
            </text>
            <text
              x={(padLeft + width - padRight) / 2}
              y={height - 8}
              textAnchor="middle"
              fontSize="10"
              fill="#94a3b8"
            >
              {midDate}
            </text>
            <text
              x={width - padRight}
              y={height - 8}
              textAnchor="end"
              fontSize="10"
              fill="#94a3b8"
            >
              {lastDate}
            </text>
          </svg>
        </div>
      )}
    </div>
  );
};

export default function AnalyticsPage() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === "admin";

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });

  useEffect(() => {
    let cancelled = false;

    const loadAnalytics = async () => {
      if (!isAdmin) {
        setLoading(false);
        setAnalytics(null);
        setError("");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const token = getToken();

        if (!token) {
          throw new Error("Authentication token missing");
        }

        const params = new URLSearchParams();
        if (range.from) params.set("from", range.from);
        if (range.to) params.set("to", range.to);

        const query = params.toString();
        const response = await fetch(
          `${API_URL}/admin/analytics${query ? `?${query}` : ""}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json().catch(() => null);

        if (response.status === 401) {
          logout();
          return;
        }

        if (!response.ok || data?.success !== true) {
          throw new Error(data?.message || "Could not load analytics");
        }

        if (!cancelled) {
          setAnalytics(data.data || null);
        }
      } catch (err) {
        if (!cancelled) {
          setAnalytics(null);
          setError(err?.message || "Could not load analytics");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, [isAdmin, range, logout]);

  const totals = analytics?.totals || {};
  const companies = analytics?.companies || {};
  const timeSeries = analytics?.timeSeries || {};
  const aiUsage = analytics?.aiUsage || {};
  const aiTotals = aiUsage.totals || {};
  const distribution = analytics?.distribution || {};
  const recentPosts = analytics?.recentActivity?.posts || [];

  const postSeries = useMemo(
    () => [
      {
        name: "Created",
        valueKey: "count",
        color: "#2563eb",
        data: timeSeries.postsCreated || [],
      },
      {
        name: "Published",
        valueKey: "count",
        color: "#16a34a",
        data: timeSeries.postsPublished || [],
      },
      {
        name: "Scheduled",
        valueKey: "count",
        color: "#d97706",
        data: timeSeries.postsScheduled || [],
      },
    ],
    [timeSeries]
  );

  const aiSeries = useMemo(() => {
    const data = timeSeries.aiGenerations || [];
    return [
      { name: "Requests", valueKey: "requests", color: "#2563eb", data },
      { name: "Successes", valueKey: "successes", color: "#16a34a", data },
      { name: "Errors", valueKey: "errors", color: "#dc2626", data },
    ];
  }, [timeSeries]);

  const byStatus = distribution.byStatus || [];
  const byContentType = distribution.byContentType || [];
  const byLanguage = distribution.byLanguage || [];
  const byModel = aiUsage.byModel || [];
  const byErrorCategory = aiUsage.byErrorCategory || [];

  const handleApply = () => {
    if (from && to && from > to) {
      setError("'From' date must be before or equal to 'To' date.");
      return;
    }
    setError("");
    setRange({ from, to });
  };

  const handleReset = () => {
    setFrom("");
    setTo("");
    setError("");
    setRange({ from: "", to: "" });
  };

  return (
    <RequireAuth requiredRole="admin">
      <div className="min-h-screen bg-slate-50 text-slate-800">
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 hover:bg-slate-50"
                title="Back to dashboard"
              >
                <ArrowLeft size={20} />
              </Link>
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  Analytics
                </h1>
                <p className="text-sm text-slate-500">
                  Platform-wide content and AI usage metrics
                </p>
              </div>
            </div>

            <button
              onClick={() => setRange({ ...range })}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>

          {/* Date range filters */}
          <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  From
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
                  <CalendarDays size={16} className="text-slate-400" />
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className="bg-transparent text-sm text-slate-700 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  To
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
                  <CalendarDays size={16} className="text-slate-400" />
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="bg-transparent text-sm text-slate-700 outline-none"
                  />
                </div>
              </div>

              <button
                onClick={handleApply}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Apply
              </button>

              <button
                onClick={handleReset}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Reset
              </button>

              <p className="ml-auto text-xs text-slate-400">
                Default: last 30 days. Filters apply to charts, AI usage, and
                distributions.
              </p>
            </div>
          </div>

          {error ? (
            <div className="mb-6 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <span className="flex items-center gap-2">
                <AlertTriangle size={16} />
                {error}
              </span>
              <button
                onClick={() => setRange({ ...range })}
                className="font-semibold text-red-700 underline"
              >
                Retry
              </button>
            </div>
          ) : null}

          {loading ? (
            <div aria-busy="true">
              <span className="sr-only">Loading analytics...</span>
              <div aria-hidden="true" className="space-y-8">
                <section>
                  <Skeleton className="mb-4 h-6 w-32" />
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-6">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <Skeleton className="h-12 w-12 rounded-xl" />
                        <Skeleton className="mt-4 h-4 w-20" />
                        <Skeleton className="mt-2 h-8 w-16" />
                        <Skeleton className="mt-2 h-3 w-24" />
                      </div>
                    ))}
                  </div>
                </section>
                <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                  <Skeleton className="h-80 rounded-2xl" />
                  <Skeleton className="h-80 rounded-2xl" />
                </section>
                <section>
                  <Skeleton className="mb-4 h-6 w-24" />
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-6">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <Skeleton className="h-12 w-12 rounded-xl" />
                        <Skeleton className="mt-4 h-4 w-20" />
                        <Skeleton className="mt-2 h-8 w-16" />
                        <Skeleton className="mt-2 h-3 w-24" />
                      </div>
                    ))}
                  </div>
                </section>
                <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                  <Skeleton className="h-80 rounded-2xl" />
                  <Skeleton className="h-80 rounded-2xl" />
                </section>
                <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                  <Skeleton className="h-64 rounded-2xl" />
                  <Skeleton className="h-64 rounded-2xl" />
                  <Skeleton className="h-64 rounded-2xl" />
                </section>
              </div>
            </div>
          ) : !analytics ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
              No analytics data available.
            </div>
          ) : (
            <div className="space-y-8">
              {/* Summary cards */}
              <section>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900">
                    Overview
                  </h2>
                  <p className="text-xs text-slate-500">
                    &quot;Published&quot; is a database workflow status, not
                    confirmed external social-media publishing.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-6">
                  <StatCard
                    title="Users"
                    value={formatNumber(totals.users)}
                    subtitle="Registered"
                    icon={Users}
                    color="bg-purple-100 text-purple-600"
                  />
                  <StatCard
                    title="Posts"
                    value={formatNumber(totals.posts)}
                    subtitle="All time"
                    icon={FileText}
                    color="bg-blue-100 text-blue-600"
                  />
                  <StatCard
                    title="Published"
                    value={formatNumber(totals.publishedPosts)}
                    subtitle="Workflow status"
                    icon={CheckCircle2}
                    color="bg-green-100 text-green-600"
                  />
                  <StatCard
                    title="Drafts"
                    value={formatNumber(totals.drafts)}
                    subtitle="All time"
                    icon={FileText}
                    color="bg-slate-100 text-slate-600"
                  />
                  <StatCard
                    title="Pending Approvals"
                    value={formatNumber(totals.pendingApprovals)}
                    subtitle="Needs review"
                    icon={Clock3}
                    color="bg-amber-100 text-amber-600"
                  />
                  <StatCard
                    title="Companies"
                    value={formatNumber(companies.total)}
                    subtitle={`${formatNumber(companies.active)} active · ${formatNumber(companies.suspended)} suspended`}
                    icon={Building2}
                    color="bg-indigo-100 text-indigo-600"
                  />
                </div>
              </section>

              {/* Time series charts */}
              <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <TimeSeriesChart
                  title="Posts created / published / scheduled"
                  subtitle="Daily counts in the selected range"
                  series={postSeries}
                />
                <TimeSeriesChart
                  title="AI generations"
                  subtitle="Daily requests, successes, and errors"
                  series={aiSeries}
                />
              </section>

              {/* AI usage */}
              <section>
                <div className="mb-4 flex items-center gap-2">
                  <Sparkles size={18} className="text-blue-600" />
                  <h2 className="text-lg font-bold text-slate-900">
                    AI usage
                  </h2>
                </div>

                <div className="mb-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-6">
                  <StatCard
                    title="Requests"
                    value={formatNumber(aiTotals.requests)}
                    subtitle="Selected range"
                    icon={Activity}
                    color="bg-blue-100 text-blue-600"
                  />
                  <StatCard
                    title="Successes"
                    value={formatNumber(aiTotals.successes)}
                    subtitle="Selected range"
                    icon={CheckCircle2}
                    color="bg-green-100 text-green-600"
                  />
                  <StatCard
                    title="Errors"
                    value={formatNumber(aiTotals.errors)}
                    subtitle="Selected range"
                    icon={AlertTriangle}
                    color="bg-red-100 text-red-600"
                  />
                  <StatCard
                    title="Success rate"
                    value={formatPercent(aiTotals.successRate)}
                    subtitle="Selected range"
                    icon={BarChart3}
                    color="bg-emerald-100 text-emerald-600"
                  />
                  <StatCard
                    title="Avg latency"
                    value={formatLatency(aiTotals.avgLatencyMs)}
                    subtitle="Per request"
                    icon={Clock3}
                    color="bg-amber-100 text-amber-600"
                  />
                  <StatCard
                    title="Total tokens"
                    value={formatNumber(aiTotals.totalTokens)}
                    subtitle="Input + output"
                    icon={Sparkles}
                    color="bg-indigo-100 text-indigo-600"
                  />
                </div>

                <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 p-5">
                      <h3 className="font-bold text-slate-900">By model</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Provider and model breakdown
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-5 py-3 font-semibold">Model</th>
                            <th className="px-5 py-3 font-semibold">Requests</th>
                            <th className="px-5 py-3 font-semibold">Success</th>
                            <th className="px-5 py-3 font-semibold">Errors</th>
                            <th className="px-5 py-3 font-semibold">Rate</th>
                            <th className="px-5 py-3 font-semibold">Tokens</th>
                            <th className="px-5 py-3 font-semibold">Avg ms</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {byModel.length === 0 ? (
                            <tr>
                              <td
                                colSpan="7"
                                className="px-5 py-8 text-center text-sm text-slate-500"
                              >
                                No AI usage in this range.
                              </td>
                            </tr>
                          ) : (
                            byModel.map((row, index) => (
                              <tr key={`${row.provider}-${row.model}-${index}`} className="hover:bg-slate-50">
                                <td className="px-5 py-3 text-sm font-semibold text-slate-800">
                                  {row.provider || "unknown"} / {row.model || "unknown"}
                                </td>
                                <td className="px-5 py-3 text-sm text-slate-600">
                                  {formatNumber(row.requests)}
                                </td>
                                <td className="px-5 py-3 text-sm text-green-600">
                                  {formatNumber(row.successes)}
                                </td>
                                <td className="px-5 py-3 text-sm text-red-600">
                                  {formatNumber(row.errors)}
                                </td>
                                <td className="px-5 py-3 text-sm text-slate-600">
                                  {formatPercent(row.successRate)}
                                </td>
                                <td className="px-5 py-3 text-sm text-slate-600">
                                  {formatNumber(row.totalTokens)}
                                </td>
                                <td className="px-5 py-3 text-sm text-slate-600">
                                  {formatLatency(row.avgLatencyMs)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="font-bold text-slate-900">By error category</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Failed AI requests grouped by category
                    </p>
                    <div className="mt-5 space-y-4">
                      {byErrorCategory.length === 0 ? (
                        <p className="text-sm text-slate-500">
                          No AI errors in this range.
                        </p>
                      ) : (
                        byErrorCategory.map((item, index) => {
                          const total = byErrorCategory.reduce(
                            (sum, i) => sum + Number(i.count || 0),
                            0
                          );
                          return (
                            <DistributionBar
                              key={`${item.errorCategory}-${index}`}
                              label={item.errorCategory || "unknown"}
                              count={item.count}
                              total={total}
                            />
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Distributions */}
              <section>
                <h2 className="mb-4 text-lg font-bold text-slate-900">
                  Distributions
                </h2>
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                  <DistributionCard
                    title="By status"
                    items={byStatus}
                    labelKey="status"
                  />
                  <DistributionCard
                    title="By content type"
                    items={byContentType}
                    labelKey="contentType"
                  />
                  <DistributionCard
                    title="By language"
                    items={byLanguage}
                    labelKey="language"
                  />
                </div>
              </section>

              {/* Recent activity */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 p-5">
                  <div>
                    <h3 className="font-bold text-slate-900">Recent activity</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Latest posts across all companies
                    </p>
                  </div>
                  <Link
                    href="/published-posts"
                    className="text-sm font-semibold text-blue-600 hover:text-blue-700"
                  >
                    View all
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-6 py-4 font-semibold">Title</th>
                        <th className="px-6 py-4 font-semibold">Platform</th>
                        <th className="px-6 py-4 font-semibold">Date</th>
                        <th className="px-6 py-4 font-semibold">Status</th>
                        <th className="px-6 py-4 font-semibold">Type</th>
                        <th className="px-6 py-4 font-semibold">Language</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentPosts.length === 0 ? (
                        <tr>
                          <td
                            colSpan="6"
                            className="px-6 py-10 text-center text-sm text-slate-500"
                          >
                            No recent posts found.
                          </td>
                        </tr>
                      ) : (
                        recentPosts.map((post, index) => (
                          <tr key={post.id || index} className="hover:bg-slate-50">
                            <td className="px-6 py-4 text-sm font-semibold text-slate-800">
                              {post.title || "Untitled post"}
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">
                              {post.platform || "Unknown"}
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-500">
                              {formatPostDate(post.date)}
                            </td>
                            <td className="px-6 py-4">
                              <span
                                className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusColor(post.status)}`}
                              >
                                {post.status || "Unknown"}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">
                              {post.contentType || "—"}
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">
                              {post.language || "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
    </RequireAuth>
  );
}
