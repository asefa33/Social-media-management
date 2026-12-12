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
  Download,
  FileText,
  Printer,
  RefreshCw,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";

const PALETTE = [
  "#2563eb",
  "#16a34a",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#0891b2",
  "#db2777",
  "#65a30d",
  "#ea580c",
  "#475569",
];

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

const ChartCard = ({ title, subtitle, children }) => (
  <div className="animate-fade-up rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <h3 className="font-bold text-slate-900">{title}</h3>
    {subtitle ? (
      <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
    ) : null}
    <div className="mt-4">{children}</div>
  </div>
);

const EmptyChart = ({ message = "No data in the selected range." }) => (
  <p className="py-10 text-center text-sm text-slate-500">{message}</p>
);

const LineChart = ({ title, subtitle, series }) => {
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
    return padLeft + (index / (pointCount - 1)) * (width - padLeft - padRight);
  };
  const yFor = (value) =>
    padTop + (1 - value / maxValue) * (height - padTop - padBottom);
  const baseline = height - padBottom;

  const firstDate = series[0]?.data?.[0]?.date;
  const lastDate = series[0]?.data?.[pointCount - 1]?.date;
  const midIndex = Math.max(0, Math.floor((pointCount - 1) / 2));
  const midDate = series[0]?.data?.[midIndex]?.date;

  return (
    <ChartCard title={title} subtitle={subtitle}>
      <div className="mb-3 flex flex-wrap items-center gap-4">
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

      {!hasData ? (
        <EmptyChart />
      ) : (
        <div className="overflow-x-auto">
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
              const coords = (s.data || []).map((d, index) => ({
                x: xFor(index),
                y: yFor(Number(d[s.valueKey] || 0)),
              }));
              const linePoints = coords.map((p) => `${p.x},${p.y}`).join(" ");
              const areaPoints = s.area
                ? `${coords.map((p) => `${p.x},${p.y}`).join(" ")} ${coords[coords.length - 1]?.x},${baseline} ${coords[0]?.x},${baseline}`
                : null;

              return (
                <g key={s.name}>
                  {areaPoints ? (
                    <polygon
                      points={areaPoints}
                      fill={s.color}
                      opacity="0.12"
                    />
                  ) : null}
                  <polyline
                    points={linePoints}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {coords.map((p, index) => (
                    <circle key={`${s.name}-${index}`} cx={p.x} cy={p.y} r="3" fill={s.color} />
                  ))}
                </g>
              );
            })}

            <text x={padLeft} y={height - 8} fontSize="10" fill="#94a3b8">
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
    </ChartCard>
  );
};

const BarChart = ({ title, subtitle, data, color = "#2563eb" }) => {
  const width = 760;
  const height = 260;
  const padLeft = 40;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 54;

  const maxValue = Math.max(1, ...data.map((d) => Number(d.value || 0)));
  const hasData = data.some((d) => Number(d.value || 0) > 0);
  const band = data.length
    ? (width - padLeft - padRight) / data.length
    : width - padLeft - padRight;
  const barWidth = Math.min(64, band * 0.6);

  return (
    <ChartCard title={title} subtitle={subtitle}>
      {!hasData ? (
        <EmptyChart />
      ) : (
        <div className="overflow-x-auto">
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

            {data.map((d, index) => {
              const value = Number(d.value || 0);
              const barHeight = (value / maxValue) * (height - padTop - padBottom);
              const x = padLeft + index * band + (band - barWidth) / 2;
              const y = height - padBottom - barHeight;
              const label = String(d.label || "unknown");
              const shortLabel = label.length > 14 ? `${label.slice(0, 13)}…` : label;

              return (
                <g key={`${label}-${index}`}>
                  <rect x={x} y={y} width={barWidth} height={barHeight} rx="6" fill={d.color || color} />
                  <text
                    x={x + barWidth / 2}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#475569"
                  >
                    {formatNumber(value)}
                  </text>
                  <text
                    x={x + barWidth / 2}
                    y={height - padBottom + 16}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                    transform={`rotate(-35 ${x + barWidth / 2} ${height - padBottom + 16})`}
                  >
                    {shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </ChartCard>
  );
};

const DonutChart = ({ title, subtitle, data }) => {
  const total = data.reduce((sum, d) => sum + Number(d.value || 0), 0);
  const hasData = total > 0;
  const size = 220;
  const stroke = 28;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <ChartCard title={title} subtitle={subtitle}>
      {!hasData ? (
        <EmptyChart />
      ) : (
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title}>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={stroke}
            />
            {data.map((d, index) => {
              const value = Number(d.value || 0);
              const length = (value / total) * circumference;
              const dashArray = `${length} ${circumference - length}`;
              const dashOffset = -offset;
              offset += length;
              return (
                <circle
                  key={`${d.label}-${index}`}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={d.color || PALETTE[index % PALETTE.length]}
                  strokeWidth={stroke}
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
              );
            })}
            <text
              x={size / 2}
              y={size / 2 - 6}
              textAnchor="middle"
              fontSize="22"
              fontWeight="700"
              fill="#0f172a"
            >
              {formatNumber(total)}
            </text>
            <text
              x={size / 2}
              y={size / 2 + 16}
              textAnchor="middle"
              fontSize="11"
              fill="#64748b"
            >
              total
            </text>
          </svg>

          <div className="w-full space-y-2">
            {data.map((d, index) => {
              const value = Number(d.value || 0);
              const percent = total > 0 ? (value / total) * 100 : 0;
              return (
                <div key={`${d.label}-${index}`} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: d.color || PALETTE[index % PALETTE.length] }}
                    />
                    <span className="text-slate-700">{d.label || "unknown"}</span>
                  </div>
                  <span className="text-slate-500">
                    {formatNumber(value)} ({percent.toFixed(1)}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </ChartCard>
  );
};

const csvEscape = (value) => {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
};

export default function ReportsPage() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === "admin";
  const [generatedAt] = useState(() => new Date());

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
        if (!token) throw new Error("Authentication token missing");

        const params = new URLSearchParams();
        if (range.from) params.set("from", range.from);
        if (range.to) params.set("to", range.to);
        const query = params.toString();

        const response = await fetch(
          `${API_URL}/admin/analytics${query ? `?${query}` : ""}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );

        const data = await response.json().catch(() => null);

        if (response.status === 401) {
          logout();
          return;
        }

        if (!response.ok || data?.success !== true) {
          throw new Error(data?.message || "Could not load report data");
        }

        if (!cancelled) setAnalytics(data.data || null);
      } catch (err) {
        if (!cancelled) {
          setAnalytics(null);
          setError(err?.message || "Could not load report data");
        }
      } finally {
        if (!cancelled) setLoading(false);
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
  const byPlatform = analytics?.publishingStats?.byPlatform || [];

  const postsCreatedSeries = useMemo(
    () => [
      {
        name: "Posts created",
        valueKey: "count",
        color: "#2563eb",
        data: timeSeries.postsCreated || [],
      },
    ],
    [timeSeries]
  );

  const postsPublishedSeries = useMemo(
    () => [
      {
        name: "Published (workflow status)",
        valueKey: "count",
        color: "#16a34a",
        area: true,
        data: timeSeries.postsPublished || [],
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

  const platformData = useMemo(
    () =>
      byPlatform.map((p, index) => ({
        label: p.platform || "Unknown",
        value: Number(p.total || 0),
        color: PALETTE[index % PALETTE.length],
      })),
    [byPlatform]
  );

  const statusData = useMemo(
    () =>
      (distribution.byStatus || []).map((item, index) => ({
        label: item.status || "unknown",
        value: Number(item.count || 0),
        color: PALETTE[index % PALETTE.length],
      })),
    [distribution]
  );

  const modelData = useMemo(
    () =>
      (aiUsage.byModel || []).map((row, index) => ({
        label: row.model || row.provider || "unknown",
        value: Number(row.requests || 0),
        color: PALETTE[index % PALETTE.length],
      })),
    [aiUsage]
  );

  const errorData = useMemo(
    () =>
      (aiUsage.byErrorCategory || []).map((item, index) => ({
        label: item.errorCategory || "unknown",
        value: Number(item.count || 0),
        color: PALETTE[(index + 3) % PALETTE.length],
      })),
    [aiUsage]
  );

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

  const handlePrint = () => {
    if (typeof window !== "undefined") window.print();
  };

  const handleExportCSV = () => {
    if (!analytics) return;

    const rows = [];
    rows.push(["AI Publisher Report"]);
    rows.push(["Generated At", generatedAt.toLocaleString()]);
    rows.push(["Date From", range.from || "Default (last 30 days)"]);
    rows.push(["Date To", range.to || "Default (last 30 days)"]);
    rows.push([]);
    rows.push(["Summary"]);
    rows.push(["Metric", "Value"]);
    rows.push(["Total Users", totals.users ?? 0]);
    rows.push(["Total Posts", totals.posts ?? 0]);
    rows.push(["Published Posts (workflow status)", totals.publishedPosts ?? 0]);
    rows.push(["Draft Posts", totals.drafts ?? 0]);
    rows.push(["Rejected Posts", totals.rejectedPosts ?? 0]);
    rows.push(["Pending Approvals", totals.pendingApprovals ?? 0]);
    rows.push(["Total Companies", companies.total ?? 0]);
    rows.push(["Active Companies", companies.active ?? 0]);
    rows.push(["Suspended Companies", companies.suspended ?? 0]);
    rows.push(["AI Generation Requests", aiTotals.requests ?? 0]);
    rows.push(["AI Successes", aiTotals.successes ?? 0]);
    rows.push(["AI Errors", aiTotals.errors ?? 0]);
    rows.push(["AI Success Rate", formatPercent(aiTotals.successRate)]);
    rows.push(["AI Avg Latency (ms)", aiTotals.avgLatencyMs ?? 0]);
    rows.push(["AI Total Tokens", aiTotals.totalTokens ?? 0]);
    rows.push([]);
    rows.push(["Recent Posts"]);
    rows.push(["Title", "Platform", "Date", "Status", "Content Type", "Language"]);
    recentPosts.forEach((post) => {
      rows.push([
        post.title || "Untitled post",
        post.platform || "Unknown",
        formatPostDate(post.date),
        post.status || "Unknown",
        post.contentType || "",
        post.language || "",
      ]);
    });

    const csv = rows.map((r) => r.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ai-publisher-report-${generatedAt.toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <RequireAuth requiredRole="admin">
      <div className="min-h-screen bg-slate-50 text-slate-800 print:bg-white">
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
          {/* Header */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 hover:bg-slate-50"
                title="Back to dashboard"
              >
                <ArrowLeft size={20} />
              </Link>
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
                <p className="text-sm text-slate-500">
                  Platform-wide content and AI usage report
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setRange({ ...range })}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                <RefreshCw size={16} />
                Refresh
              </button>
              <button
                onClick={handleExportCSV}
                disabled={!analytics}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download size={16} />
                Export CSV
              </button>
              <button
                onClick={handlePrint}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Printer size={16} />
                Print Report
              </button>
            </div>
          </div>

          {/* Report meta */}
          <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:border-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Report summary</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Generated {generatedAt.toLocaleString()}
                </p>
              </div>
              <p className="max-w-xl text-xs text-slate-500">
                &quot;Published&quot; is a database workflow status, not verified
                external social-media publishing. Totals, platform breakdown,
                recent posts, and company counts are all-time and are not
                affected by the date filter. Charts, distributions, and AI usage
                respect the selected range.
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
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
                Default: last 30 days.
              </p>
            </div>
          </div>

          {error ? (
            <div className="mb-6 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 print:hidden">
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
              <span className="sr-only">Loading report...</span>
              <div aria-hidden="true" className="space-y-8">
                <section>
                  <Skeleton className="mb-4 h-6 w-24" />
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, index) => (
                      <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <Skeleton className="h-12 w-12 rounded-xl" />
                        <Skeleton className="mt-4 h-4 w-24" />
                        <Skeleton className="mt-2 h-8 w-16" />
                        <Skeleton className="mt-2 h-3 w-20" />
                      </div>
                    ))}
                  </div>
                </section>
                <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                  <Skeleton className="h-80 rounded-2xl" />
                  <Skeleton className="h-80 rounded-2xl" />
                </section>
                <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                  <Skeleton className="h-72 rounded-2xl" />
                  <Skeleton className="h-72 rounded-2xl" />
                </section>
                <section>
                  <Skeleton className="mb-4 h-6 w-24" />
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, index) => (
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
                  <div className="space-y-5">
                    <Skeleton className="h-64 rounded-2xl" />
                    <Skeleton className="h-64 rounded-2xl" />
                  </div>
                </section>
                <section>
                  <Skeleton className="mb-4 h-6 w-32" />
                  <Skeleton className="h-64 rounded-2xl" />
                </section>
              </div>
            </div>
          ) : !analytics ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
              No report data available.
            </div>
          ) : (
            <div className="space-y-8">
              {/* Summary cards */}
              <section>
                <h2 className="mb-4 text-lg font-bold text-slate-900">Summary</h2>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard title="Total Users" value={formatNumber(totals.users)} subtitle="Registered" icon={Users} color="bg-purple-100 text-purple-600" />
                  <StatCard title="Total Posts" value={formatNumber(totals.posts)} subtitle="All time" icon={FileText} color="bg-blue-100 text-blue-600" />
                  <StatCard title="Published Posts" value={formatNumber(totals.publishedPosts)} subtitle="Workflow status" icon={CheckCircle2} color="bg-green-100 text-green-600" />
                  <StatCard title="Draft Posts" value={formatNumber(totals.drafts)} subtitle="All time" icon={FileText} color="bg-slate-100 text-slate-600" />
                  <StatCard title="Rejected Posts" value={formatNumber(totals.rejectedPosts)} subtitle="All time" icon={XCircle} color="bg-red-100 text-red-600" />
                  <StatCard title="Total Companies" value={formatNumber(companies.total)} subtitle={`${formatNumber(companies.active)} active · ${formatNumber(companies.suspended)} suspended`} icon={Building2} color="bg-indigo-100 text-indigo-600" />
                  <StatCard title="AI Generation Requests" value={formatNumber(aiTotals.requests)} subtitle="Selected range" icon={Sparkles} color="bg-cyan-100 text-cyan-600" />
                  <StatCard title="AI Success Rate" value={formatPercent(aiTotals.successRate)} subtitle="Selected range" icon={Activity} color="bg-emerald-100 text-emerald-600" />
                </div>
              </section>

              {/* Time series */}
              <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <LineChart
                  title="Posts created over time"
                  subtitle="Daily counts in the selected range"
                  series={postsCreatedSeries}
                />
                <LineChart
                  title="Published posts over time"
                  subtitle="Daily workflow-status counts in the selected range"
                  series={postsPublishedSeries}
                />
              </section>

              {/* Platform + status */}
              <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <BarChart
                  title="Posts by platform"
                  subtitle="All-time totals per platform"
                  data={platformData}
                />
                <DonutChart
                  title="Post status distribution"
                  subtitle="Posts created in the selected range"
                  data={statusData}
                />
              </section>

              {/* AI usage */}
              <section>
                <div className="mb-4 flex items-center gap-2">
                  <Sparkles size={18} className="text-blue-600" />
                  <h2 className="text-lg font-bold text-slate-900">AI usage</h2>
                </div>

                <div className="mb-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard title="Requests" value={formatNumber(aiTotals.requests)} subtitle="Selected range" icon={Activity} color="bg-blue-100 text-blue-600" />
                  <StatCard title="Successes" value={formatNumber(aiTotals.successes)} subtitle="Selected range" icon={CheckCircle2} color="bg-green-100 text-green-600" />
                  <StatCard title="Errors" value={formatNumber(aiTotals.errors)} subtitle="Selected range" icon={AlertTriangle} color="bg-red-100 text-red-600" />
                  <StatCard title="Avg latency" value={formatLatency(aiTotals.avgLatencyMs)} subtitle="Per request" icon={Clock3} color="bg-amber-100 text-amber-600" />
                </div>

                <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                  <LineChart
                    title="AI generations over time"
                    subtitle="Daily requests, successes, and errors"
                    series={aiSeries}
                  />
                  <div className="space-y-5">
                    <BarChart
                      title="AI requests by model"
                      subtitle="Selected range"
                      data={modelData}
                      color="#7c3aed"
                    />
                    <BarChart
                      title="AI errors by category"
                      subtitle="Selected range"
                      data={errorData}
                      color="#dc2626"
                    />
                  </div>
                </div>

                {/* Model breakdown table */}
                <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 p-5">
                    <h3 className="font-bold text-slate-900">Model breakdown</h3>
                    <p className="mt-1 text-xs text-slate-500">Provider and model usage in the selected range</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left">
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
                        {(aiUsage.byModel || []).length === 0 ? (
                          <tr>
                            <td colSpan="7" className="px-5 py-8 text-center text-sm text-slate-500">
                              No AI usage in this range.
                            </td>
                          </tr>
                        ) : (
                          (aiUsage.byModel || []).map((row, index) => (
                            <tr key={`${row.provider}-${row.model}-${index}`} className="hover:bg-slate-50">
                              <td className="px-5 py-3 text-sm font-semibold text-slate-800">
                                {row.provider || "unknown"} / {row.model || "unknown"}
                              </td>
                              <td className="px-5 py-3 text-sm text-slate-600">{formatNumber(row.requests)}</td>
                              <td className="px-5 py-3 text-sm text-green-600">{formatNumber(row.successes)}</td>
                              <td className="px-5 py-3 text-sm text-red-600">{formatNumber(row.errors)}</td>
                              <td className="px-5 py-3 text-sm text-slate-600">{formatPercent(row.successRate)}</td>
                              <td className="px-5 py-3 text-sm text-slate-600">{formatNumber(row.totalTokens)}</td>
                              <td className="px-5 py-3 text-sm text-slate-600">{formatLatency(row.avgLatencyMs)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>

              {/* Recent posts report */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 p-5">
                  <h3 className="font-bold text-slate-900">Recent posts report</h3>
                  <p className="mt-1 text-xs text-slate-500">Latest posts across all companies (all-time)</p>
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
                          <td colSpan="6" className="px-6 py-10 text-center text-sm text-slate-500">
                            No recent posts found.
                          </td>
                        </tr>
                      ) : (
                        recentPosts.map((post, index) => (
                          <tr key={post.id || index} className="hover:bg-slate-50">
                            <td className="px-6 py-4 text-sm font-semibold text-slate-800">{post.title || "Untitled post"}</td>
                            <td className="px-6 py-4 text-sm text-slate-600">{post.platform || "Unknown"}</td>
                            <td className="px-6 py-4 text-sm text-slate-500">{formatPostDate(post.date)}</td>
                            <td className="px-6 py-4">
                              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusColor(post.status)}`}>
                                {post.status || "Unknown"}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">{post.contentType || "—"}</td>
                            <td className="px-6 py-4 text-sm text-slate-600">{post.language || "—"}</td>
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
