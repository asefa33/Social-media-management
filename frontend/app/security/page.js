"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "../../lib/AuthProvider";
import RequireAuth from "../../components/auth/RequireAuth";
import Skeleton from "../../components/ui/Skeleton";
import { API_URL, getToken } from "../../lib/auth";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

const SEVERITY_COLORS = {
  info: "bg-blue-100 text-blue-700",
  low: "bg-slate-100 text-slate-700",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-orange-100 text-orange-700",
  critical: "bg-red-100 text-red-700",
};

const OUTCOME_COLORS = {
  success: "bg-green-100 text-green-700",
  failure: "bg-red-100 text-red-700",
  denied: "bg-amber-100 text-amber-700",
  requested: "bg-blue-100 text-blue-700",
};

const ALERT_COLORS = {
  open: "bg-red-100 text-red-700",
  acknowledged: "bg-amber-100 text-amber-700",
  resolved: "bg-green-100 text-green-700",
};

const ALERT_RULES = [
  "login_failures",
  "unauthorized_access",
  "cross_company",
  "ai_rate_limit",
  "password_reset",
  "privileged_change",
];

const EVENT_TREND_SERIES = [
  { key: "loginSuccesses", label: "Login successes", color: "#16a34a" },
  { key: "loginFailures", label: "Login failures", color: "#dc2626" },
  { key: "authorizationDenials", label: "Authz denials", color: "#d97706" },
  { key: "crossCompanyAttempts", label: "Cross-company", color: "#7c3aed" },
  { key: "aiRateLimits", label: "AI rate limits", color: "#0891b2" },
  { key: "passwordResetRequests", label: "Password resets", color: "#db2777" },
];

const ALERT_DAILY_SERIES = [
  { key: "created", label: "Created", color: "#2563eb" },
  { key: "resolved", label: "Resolved", color: "#22c55e" },
];

const CHART_COLORS = {
  info: "#94a3b8",
  low: "#38bdf8",
  medium: "#f59e0b",
  high: "#f97316",
  critical: "#ef4444",
  open: "#ef4444",
  acknowledged: "#f59e0b",
  resolved: "#22c55e",
};

const RULE_PALETTE = [
  "#2563eb",
  "#7c3aed",
  "#0891b2",
  "#db2777",
  "#f97316",
  "#16a34a",
];

const formatDuration = (ms) => {
  if (ms === null || ms === undefined) return "—";
  const value = Number(ms);
  if (!Number.isFinite(value)) return "—";
  if (value < 1000) return `${Math.round(value)}ms`;
  return `${(value / 1000).toFixed(1)}s`;
};

const formatInterval = (ms) => {
  if (ms === null || ms === undefined) return "—";
  const value = Number(ms);
  if (!Number.isFinite(value)) return "—";
  if (value >= 60000) return `${(value / 60000).toFixed(value % 60000 === 0 ? 0 : 1)}m`;
  return `${(value / 1000).toFixed(0)}s`;
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatNumber = (value) => Number(value || 0).toLocaleString();

const Badge = ({ value, colors }) => (
  <span
    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${colors[value] || "bg-slate-100 text-slate-700"
      }`}
  >
    {value || "unknown"}
  </span>
);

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

const FilterInput = ({ label, children }) => (
  <div>
    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
      {label}
    </label>
    {children}
  </div>
);

const DateInput = ({ value, onChange }) => (
  <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
    <CalendarDays size={16} className="text-slate-400" />
    <input
      type="date"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="bg-transparent text-sm text-slate-700 outline-none"
    />
  </div>
);

const Pagination = ({ page, limit, total, onPageChange }) => {
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm">
      <span className="text-slate-500">
        Page {page} of {totalPages} · {formatNumber(total)} total
      </span>
      <div className="flex items-center gap-2">
        <button
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
        >
          Previous
        </button>
        <button
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
};

const AnalyticsLineChart = ({ title, data, series, height = 180 }) => {
  const width = 640;
  const padLeft = 34;
  const padRight = 12;
  const padTop = 12;
  const padBottom = 26;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  if (!data || data.length === 0) {
    return (
      <div className="animate-fade-up rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="font-bold text-slate-900">{title}</h3>
        <p className="mt-4 text-sm text-slate-500">No data for this range.</p>
      </div>
    );
  }

  const maxValue = Math.max(
    1,
    ...data.flatMap((row) => series.map((s) => Number(row[s.key] || 0)))
  );
  const xFor = (index) =>
    padLeft + (data.length <= 1 ? innerW / 2 : (index / (data.length - 1)) * innerW);
  const yFor = (value) => padTop + innerH - (value / maxValue) * innerH;
  const pointsFor = (key) =>
    data.map((row, index) => `${xFor(index)},${yFor(Number(row[key] || 0))}`).join(" ");

  const labelIndexes =
    data.length <= 1
      ? [0]
      : [0, Math.floor((data.length - 1) / 2), data.length - 1];

  return (
    <div className="animate-fade-up rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="font-bold text-slate-900">{title}</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full">
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + innerH - ratio * innerH;
          return (
            <g key={ratio}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e2e8f0" strokeWidth="1" />
              <text x={padLeft - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#94a3b8">
                {Math.round(maxValue * ratio)}
              </text>
            </g>
          );
        })}
        {series.map((s) => (
          <polyline
            key={s.key}
            points={pointsFor(s.key)}
            fill="none"
            stroke={s.color}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {labelIndexes.map((index) => (
          <text
            key={index}
            x={xFor(index)}
            y={height - 8}
            textAnchor="middle"
            fontSize="9"
            fill="#94a3b8"
          >
            {String(data[index]?.date || "").slice(5)}
          </text>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {series.map((s) => (
          <div key={s.key} className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            {s.label}
          </div>
        ))}
      </div>
    </div>
  );
};

const AnalyticsBarChart = ({ title, data, getColor }) => {
  const max = Math.max(1, ...data.map((item) => Number(item.value || 0)));

  return (
    <div className="animate-fade-up rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="font-bold text-slate-900">{title}</h3>
      {data.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No data for this range.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {data.map((item, index) => (
            <div key={item.label}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{item.label}</span>
                <span className="text-slate-500">{formatNumber(item.value)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-2 rounded-full"
                  style={{
                    width: `${(Number(item.value || 0) / max) * 100}%`,
                    backgroundColor: getColor ? getColor(item, index) : item.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const buildQuery = (params) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  });

  const qs = query.toString();
  return qs ? `?${qs}` : "";
};

export default function SecurityPage() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === "admin";

  const [overview, setOverview] = useState(null);
  const [eventsData, setEventsData] = useState(null);
  const [auditData, setAuditData] = useState(null);
  const [alertsData, setAlertsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [eventFilters, setEventFilters] = useState({
    type: "",
    severity: "",
    outcome: "",
    alertStatus: "",
    from: "",
    to: "",
  });
  const [eventQuery, setEventQuery] = useState({ page: 1, limit: 20 });

  const [auditFilters, setAuditFilters] = useState({
    action: "",
    resourceType: "",
    outcome: "",
    from: "",
    to: "",
  });
  const [auditQuery, setAuditQuery] = useState({ page: 1, limit: 20 });
  const [alertFilters, setAlertFilters] = useState({ severity: "", alertStatus: "", type: "" });
  const [alertQuery, setAlertQuery] = useState({ page: 1, limit: 20 });

  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const [analyticsDraft, setAnalyticsDraft] = useState({ from: "", to: "" });
  const [analyticsApplied, setAnalyticsApplied] = useState({ from: "", to: "" });

  const request = useCallback(async (path, options = {}) => {
    const token = getToken();
    if (!token) throw new Error("Authentication token missing");

    const response = await fetch(`${API_URL}${path}`, {
      method: options.method || "GET",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await response.json().catch(() => null);

    if (response.status === 401) {
      logout();
      throw new Error("Session expired");
    }

    if (!response.ok || data?.success !== true) {
      throw new Error(data?.message || "Request failed");
    }

    return data.data;
  }, [logout]);

  const loadAnalytics = useCallback(async () => {
    if (!isAdmin) {
      setAnalytics(null);
      setAnalyticsLoading(false);
      setAnalyticsError("");
      return;
    }

    setAnalyticsLoading(true);
    setAnalyticsError("");

    try {
      const params = new URLSearchParams();
      if (analyticsApplied.from) params.set("from", analyticsApplied.from);
      if (analyticsApplied.to) params.set("to", analyticsApplied.to);
      const qs = params.toString();
      const data = await request(`/admin/security/analytics${qs ? `?${qs}` : ""}`);
      setAnalytics(data);
    } catch (err) {
      setAnalytics(null);
      setAnalyticsError(err?.message || "Could not load analytics");
    } finally {
      setAnalyticsLoading(false);
    }
  }, [isAdmin, request, analyticsApplied]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, reloadKey]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!isAdmin) {
        setLoading(false);
        setOverview(null);
        setEventsData(null);
        setAuditData(null);
        setAlertsData(null);
        setError("");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const [overviewData, eventsResult, auditResult, alertsResult] = await Promise.all([
          request("/admin/security/overview"),
          request(`/admin/security/events${buildQuery(eventQuery)}`),
          request(`/admin/security/audit-logs${buildQuery(auditQuery)}`),
          request(`/admin/security/alerts${buildQuery(alertQuery)}`),
        ]);

        if (!cancelled) {
          setOverview(overviewData);
          setEventsData(eventsResult);
          setAuditData(auditResult);
          setAlertsData(alertsResult);
        }
      } catch (err) {
        if (!cancelled) {
          setOverview(null);
          setEventsData(null);
          setAuditData(null);
          setAlertsData(null);
          setError(err?.message || "Could not load security data");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [isAdmin, eventQuery, auditQuery, alertQuery, reloadKey, request]);

  const severityCounts = overview?.severityCounts || [];
  const typeCounts = overview?.typeCounts || [];
  const recentEvents = overview?.recentEvents || [];
  const events = eventsData?.events || [];
  const auditLogs = auditData?.logs || [];
  const alerts = alertsData?.alerts || [];

  const analyticsOverview = analytics?.overview || null;
  const analyticsEventTrends = analytics?.eventTrends || [];
  const analyticsAlerts = analytics?.alertAnalytics || null;
  const schedulerHealth = analytics?.scheduler || null;

  const applyAnalyticsFilters = () => {
    setAnalyticsError("");
    setAnalyticsApplied({ ...analyticsDraft });
  };

  const resetAnalyticsFilters = () => {
    setAnalyticsDraft({ from: "", to: "" });
    setAnalyticsApplied({ from: "", to: "" });
    setAnalyticsError("");
  };

  const totalEvents30d = useMemo(
    () => severityCounts.reduce((sum, row) => sum + Number(row.count || 0), 0),
    [severityCounts]
  );
  const highCritical30d = useMemo(
    () =>
      severityCounts
        .filter((row) => ["high", "critical"].includes(row.severity))
        .reduce((sum, row) => sum + Number(row.count || 0), 0),
    [severityCounts]
  );

  const alertDailyData = useMemo(() => {
    const createdMap = new Map(
      (analyticsAlerts?.dailyCreated || []).map((row) => [row.date, Number(row.count || 0)])
    );
    const resolvedMap = new Map(
      (analyticsAlerts?.dailyResolved || []).map((row) => [row.date, Number(row.count || 0)])
    );
    return analyticsEventTrends.map((row) => ({
      date: row.date,
      created: createdMap.get(row.date) || 0,
      resolved: resolvedMap.get(row.date) || 0,
    }));
  }, [analyticsAlerts, analyticsEventTrends]);

  const applyEventFilters = () => {
    if (eventFilters.from && eventFilters.to && eventFilters.from > eventFilters.to) {
      setError("'From' date must be before or equal to 'To' date.");
      return;
    }
    setError("");
    setEventQuery({ ...eventFilters, page: 1, limit: eventQuery.limit });
  };

  const resetEventFilters = () => {
    setEventFilters({ type: "", severity: "", outcome: "", alertStatus: "", from: "", to: "" });
    setError("");
    setEventQuery({ page: 1, limit: eventQuery.limit });
  };

  const applyAuditFilters = () => {
    if (auditFilters.from && auditFilters.to && auditFilters.from > auditFilters.to) {
      setError("'From' date must be before or equal to 'To' date.");
      return;
    }
    setError("");
    setAuditQuery({ ...auditFilters, page: 1, limit: auditQuery.limit });
  };

  const resetAuditFilters = () => {
    setAuditFilters({ action: "", resourceType: "", outcome: "", from: "", to: "" });
    setError("");
    setAuditQuery({ page: 1, limit: auditQuery.limit });
  };

  const applyAlertFilters = () => {
    setError("");
    setAlertQuery({ ...alertFilters, page: 1, limit: alertQuery.limit });
  };

  const resetAlertFilters = () => {
    setAlertFilters({ severity: "", alertStatus: "", type: "" });
    setError("");
    setAlertQuery({ page: 1, limit: alertQuery.limit });
  };

  const reviewAlert = async (id, alertStatus) => {
    if (alertStatus === "resolved") {
      const confirmed = window.confirm("Resolve this alert? This cannot be undone.");
      if (!confirmed) return;
    }

    setError("");
    try {
      await request(`/admin/security/alerts/${id}`, {
        method: "PATCH",
        body: { alertStatus },
      });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err?.message || "Could not update alert");
    }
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
                <h1 className="text-2xl font-bold text-slate-900">Security Center</h1>
                <p className="text-sm text-slate-500">
                  Platform-wide security events and audit logs
                </p>
              </div>
            </div>

            <button
              onClick={() => setReloadKey((k) => k + 1)}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>

          {error ? (
            <div className="mb-6 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <span className="flex items-center gap-2">
                <AlertTriangle size={16} />
                {error}
              </span>
              <button
                onClick={() => setReloadKey((k) => k + 1)}
                className="font-semibold text-red-700 underline"
              >
                Retry
              </button>
            </div>
          ) : null}

          {loading ? (
            <div aria-busy="true">
              <span className="sr-only">Loading security data...</span>
              <div aria-hidden="true" className="space-y-8">
                <section>
                  <Skeleton className="mb-4 h-6 w-24" />
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
                    {Array.from({ length: 5 }).map((_, index) => (
                      <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <Skeleton className="h-12 w-12 rounded-xl" />
                        <Skeleton className="mt-4 h-4 w-24" />
                        <Skeleton className="mt-2 h-8 w-16" />
                        <Skeleton className="mt-2 h-3 w-20" />
                      </div>
                    ))}
                  </div>
                </section>
                <section>
                  <Skeleton className="mb-4 h-6 w-28" />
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
                  <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
                    <Skeleton className="h-72 rounded-2xl" />
                    <Skeleton className="h-72 rounded-2xl" />
                  </div>
                  <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
                    <Skeleton className="h-56 rounded-2xl" />
                    <Skeleton className="h-56 rounded-2xl" />
                    <Skeleton className="h-56 rounded-2xl" />
                  </div>
                  <Skeleton className="mt-5 h-40 rounded-2xl" />
                </section>
                <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                  <Skeleton className="h-56 rounded-2xl" />
                  <Skeleton className="h-56 rounded-2xl" />
                  <Skeleton className="h-56 rounded-2xl" />
                </section>
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-72 rounded-2xl" />
                ))}
              </div>
            </div>
          ) : !overview ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
              No security data available.
            </div>
          ) : (
            <div className="space-y-8">
              {/* Overview cards */}
              <section>
                <h2 className="mb-4 text-lg font-bold text-slate-900">Overview</h2>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
                  <StatCard
                    title="Open Alerts"
                    value={formatNumber(overview.openAlerts)}
                    subtitle="All time"
                    icon={ShieldAlert}
                    color="bg-red-100 text-red-600"
                  />
                  <StatCard
                    title="Login Successes"
                    value={formatNumber(overview.login?.successes)}
                    subtitle="Last 30 days"
                    icon={CheckCircle2}
                    color="bg-green-100 text-green-600"
                  />
                  <StatCard
                    title="Login Failures"
                    value={formatNumber(overview.login?.failures)}
                    subtitle="Last 30 days"
                    icon={AlertTriangle}
                    color="bg-amber-100 text-amber-600"
                  />
                  <StatCard
                    title="Total Events"
                    value={formatNumber(totalEvents30d)}
                    subtitle="Last 30 days"
                    icon={Activity}
                    color="bg-blue-100 text-blue-600"
                  />
                  <StatCard
                    title="High / Critical"
                    value={formatNumber(highCritical30d)}
                    subtitle="Last 30 days"
                    icon={ShieldAlert}
                    color="bg-orange-100 text-orange-600"
                  />
                </div>
              </section>

              {/* Analytics */}
              <section>
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Analytics</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {analytics?.range
                        ? `Showing ${analytics.range.days} days (${String(analytics.range.from).slice(0, 10)} to ${String(analytics.range.to).slice(0, 10)})`
                        : "Security event and alert trends"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <FilterInput label="From">
                      <DateInput
                        value={analyticsDraft.from}
                        onChange={(value) => setAnalyticsDraft({ ...analyticsDraft, from: value })}
                      />
                    </FilterInput>
                    <FilterInput label="To">
                      <DateInput
                        value={analyticsDraft.to}
                        onChange={(value) => setAnalyticsDraft({ ...analyticsDraft, to: value })}
                      />
                    </FilterInput>
                    <button
                      onClick={applyAnalyticsFilters}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      Apply
                    </button>
                    <button
                      onClick={resetAnalyticsFilters}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                {analyticsLoading && !analytics ? (
                  <div aria-busy="true">
                    <span className="sr-only">Loading analytics...</span>
                    <div aria-hidden="true" className="space-y-6">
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
                      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                        <Skeleton className="h-72 rounded-2xl" />
                        <Skeleton className="h-72 rounded-2xl" />
                      </div>
                      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                        <Skeleton className="h-56 rounded-2xl" />
                        <Skeleton className="h-56 rounded-2xl" />
                        <Skeleton className="h-56 rounded-2xl" />
                      </div>
                      <Skeleton className="h-40 rounded-2xl" />
                    </div>
                  </div>
                ) : analyticsError ? (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
                    {analyticsError}
                  </div>
                ) : !analytics ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
                    No analytics data available.
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                      <StatCard
                        title="Security events"
                        value={formatNumber(analyticsOverview?.totalEvents)}
                        subtitle="Selected range"
                        icon={Activity}
                        color="bg-blue-100 text-blue-600"
                      />
                      <StatCard
                        title="Alerts"
                        value={formatNumber(analyticsOverview?.totalAlerts)}
                        subtitle="Selected range"
                        icon={ShieldAlert}
                        color="bg-violet-100 text-violet-600"
                      />
                      <StatCard
                        title="Open alerts"
                        value={formatNumber(analyticsOverview?.openAlerts)}
                        subtitle="Selected range"
                        icon={AlertTriangle}
                        color="bg-red-100 text-red-600"
                      />
                      <StatCard
                        title="High / critical"
                        value={formatNumber(analyticsOverview?.highCriticalAlerts)}
                        subtitle="Selected range"
                        icon={CheckCircle2}
                        color="bg-orange-100 text-orange-600"
                      />
                    </div>

                    <AnalyticsLineChart
                      title="Daily event trends"
                      data={analyticsEventTrends}
                      series={EVENT_TREND_SERIES}
                    />

                    <AnalyticsLineChart
                      title="Daily alert trend"
                      data={alertDailyData}
                      series={ALERT_DAILY_SERIES}
                    />

                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                      <AnalyticsBarChart
                        title="Alerts by severity"
                        data={(analyticsAlerts?.bySeverity || []).map((row) => ({
                          label: row.severity,
                          value: row.count,
                          color: CHART_COLORS[row.severity] || "#64748b",
                        }))}
                      />
                      <AnalyticsBarChart
                        title="Alerts by status"
                        data={(analyticsAlerts?.byStatus || []).map((row) => ({
                          label: row.status,
                          value: row.count,
                          color: CHART_COLORS[row.status] || "#64748b",
                        }))}
                      />
                      <AnalyticsBarChart
                        title="Alerts by rule"
                        data={(analyticsAlerts?.byRule || []).map((row, index) => ({
                          label: row.rule,
                          value: row.count,
                          color: RULE_PALETTE[index % RULE_PALETTE.length],
                        }))}
                      />
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex items-center gap-2">
                        <Clock3 size={18} className="text-slate-500" />
                        <h3 className="font-bold text-slate-900">Scheduler health</h3>
                      </div>
                      {schedulerHealth ? (
                        <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <p className="text-xs font-semibold uppercase text-slate-500">Enabled</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {schedulerHealth.enabled ? "Yes" : "No"}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase text-slate-500">Interval</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {formatInterval(schedulerHealth.intervalMs)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase text-slate-500">State</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {schedulerHealth.started
                                ? schedulerHealth.running
                                  ? "Running"
                                  : "Started"
                                : "Stopped"}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase text-slate-500">Last run</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {schedulerHealth.lastRun
                                ? formatDateTime(schedulerHealth.lastRun.startedAt)
                                : "—"}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase text-slate-500">Last duration</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {formatDuration(schedulerHealth.lastRunDurationMs)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase text-slate-500">Last result</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {schedulerHealth.lastRunResult
                                ? schedulerHealth.lastRunResult.ok
                                  ? "Success"
                                  : `Failed (${schedulerHealth.lastRunResult.errorName || "Error"})`
                                : "—"}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase text-slate-500">Last success</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {schedulerHealth.lastSuccessfulRun
                                ? formatDateTime(schedulerHealth.lastSuccessfulRun.startedAt)
                                : "—"}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase text-slate-500">Last failure</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {schedulerHealth.lastFailedRun
                                ? `${formatDateTime(schedulerHealth.lastFailedRun.startedAt)} (${schedulerHealth.lastFailedRun.errorName || "Error"})`
                                : "—"}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-4 text-sm text-slate-500">No scheduler data available.</p>
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* Distributions + recent */}
              <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="font-bold text-slate-900">By severity</h3>
                  <p className="mt-1 text-xs text-slate-500">Last 30 days</p>
                  <div className="mt-4 space-y-2">
                    {severityCounts.length === 0 ? (
                      <p className="text-sm text-slate-500">No events in this period.</p>
                    ) : (
                      severityCounts.map((row) => (
                        <div key={row.severity} className="flex items-center justify-between text-sm">
                          <Badge value={row.severity} colors={SEVERITY_COLORS} />
                          <span className="font-semibold text-slate-700">{formatNumber(row.count)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="font-bold text-slate-900">Top event types</h3>
                  <p className="mt-1 text-xs text-slate-500">Last 30 days</p>
                  <div className="mt-4 space-y-2">
                    {typeCounts.length === 0 ? (
                      <p className="text-sm text-slate-500">No events in this period.</p>
                    ) : (
                      typeCounts.map((row) => (
                        <div key={row.type} className="flex items-center justify-between gap-3 text-sm">
                          <span className="truncate text-slate-700">{row.type}</span>
                          <span className="font-semibold text-slate-700">{formatNumber(row.count)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 p-5">
                    <h3 className="font-bold text-slate-900">Recent events</h3>
                    <p className="mt-1 text-xs text-slate-500">Latest security events</p>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {recentEvents.length === 0 ? (
                      <p className="p-6 text-center text-sm text-slate-500">No recent events.</p>
                    ) : (
                      recentEvents.map((event, index) => (
                        <div key={event._id || index} className="border-b border-slate-100 p-4 last:border-0">
                          <div className="flex items-center justify-between gap-3">
                            <span className="truncate text-sm font-semibold text-slate-800">{event.type}</span>
                            <span className="text-xs text-slate-400">{formatDateTime(event.createdAt)}</span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <Badge value={event.severity} colors={SEVERITY_COLORS} />
                            <Badge value={event.outcome} colors={OUTCOME_COLORS} />
                            <Badge value={event.alertStatus} colors={ALERT_COLORS} />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </section>

              {/* Alerts */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                  <div>
                    <h3 className="font-bold text-slate-900">Alerts</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Open alerts: {formatNumber(overview.openAlerts)}
                    </p>
                  </div>
                </div>

                <div className="border-b border-slate-100 p-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <FilterInput label="Rule">
                      <select
                        value={alertFilters.type}
                        onChange={(e) => setAlertFilters({ ...alertFilters, type: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      >
                        <option value="">All</option>
                        {ALERT_RULES.map((rule) => (
                          <option key={rule} value={rule}>{rule}</option>
                        ))}
                      </select>
                    </FilterInput>
                    <FilterInput label="Severity">
                      <select
                        value={alertFilters.severity}
                        onChange={(e) => setAlertFilters({ ...alertFilters, severity: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      >
                        <option value="">All</option>
                        {["info", "low", "medium", "high", "critical"].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </FilterInput>
                    <FilterInput label="Status">
                      <select
                        value={alertFilters.alertStatus}
                        onChange={(e) => setAlertFilters({ ...alertFilters, alertStatus: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      >
                        <option value="">All</option>
                        {["open", "acknowledged", "resolved"].map((a) => (
                          <option key={a} value={a}>{a}</option>
                        ))}
                      </select>
                    </FilterInput>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      onClick={applyAlertFilters}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      Apply
                    </button>
                    <button
                      onClick={resetAlertFilters}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Time</th>
                        <th className="px-5 py-3 font-semibold">Rule</th>
                        <th className="px-5 py-3 font-semibold">Severity</th>
                        <th className="px-5 py-3 font-semibold">Status</th>
                        <th className="px-5 py-3 font-semibold">Occurrences</th>
                        <th className="px-5 py-3 font-semibold">Window</th>
                        <th className="px-5 py-3 font-semibold">Last seen</th>
                        <th className="px-5 py-3 font-semibold">Reviewed</th>
                        <th className="px-5 py-3 font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {alerts.length === 0 ? (
                        <tr>
                          <td colSpan="9" className="px-5 py-10 text-center text-sm text-slate-500">
                            No alerts found.
                          </td>
                        </tr>
                      ) : (
                        alerts.map((alert, index) => (
                          <tr key={alert._id || index} className="hover:bg-slate-50">
                            <td className="px-5 py-3 text-sm text-slate-500">{formatDateTime(alert.createdAt)}</td>
                            <td className="px-5 py-3 text-sm font-semibold text-slate-800">{alert.type}</td>
                            <td className="px-5 py-3"><Badge value={alert.severity} colors={SEVERITY_COLORS} /></td>
                            <td className="px-5 py-3"><Badge value={alert.alertStatus} colors={ALERT_COLORS} /></td>
                            <td className="px-5 py-3 text-sm text-slate-600">{formatNumber(alert.occurrenceCount)}</td>
                            <td className="px-5 py-3 text-sm text-slate-600">{formatNumber(alert.windowEventCount)}</td>
                            <td className="px-5 py-3 text-sm text-slate-500">{formatDateTime(alert.lastSeenAt)}</td>
                            <td className="px-5 py-3 text-sm text-slate-500">{formatDateTime(alert.reviewedAt)}</td>
                            <td className="px-5 py-3">
                              <div className="flex flex-wrap gap-2">
                                {alert.alertStatus !== "acknowledged" && alert.alertStatus !== "resolved" ? (
                                  <button
                                    onClick={() => reviewAlert(alert._id, "acknowledged")}
                                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                  >
                                    Acknowledge
                                  </button>
                                ) : null}
                                {alert.alertStatus !== "resolved" ? (
                                  <button
                                    onClick={() => reviewAlert(alert._id, "resolved")}
                                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                                  >
                                    Resolve
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={alertsData?.page || 1}
                  limit={alertsData?.limit || alertQuery.limit}
                  total={alertsData?.total || 0}
                  onPageChange={(page) => setAlertQuery({ ...alertQuery, page })}
                />
              </section>

              {/* Event history */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 p-5">
                  <h3 className="font-bold text-slate-900">Event history</h3>
                  <p className="mt-1 text-xs text-slate-500">Filter and paginate security events</p>
                </div>

                <div className="border-b border-slate-100 p-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
                    <FilterInput label="Type">
                      <input
                        type="text"
                        value={eventFilters.type}
                        onChange={(e) => setEventFilters({ ...eventFilters, type: e.target.value })}
                        placeholder="auth.login.failure"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      />
                    </FilterInput>
                    <FilterInput label="Severity">
                      <select
                        value={eventFilters.severity}
                        onChange={(e) => setEventFilters({ ...eventFilters, severity: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      >
                        <option value="">All</option>
                        {["info", "low", "medium", "high", "critical"].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </FilterInput>
                    <FilterInput label="Outcome">
                      <select
                        value={eventFilters.outcome}
                        onChange={(e) => setEventFilters({ ...eventFilters, outcome: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      >
                        <option value="">All</option>
                        {["success", "failure", "denied", "requested"].map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </select>
                    </FilterInput>
                    <FilterInput label="Alert status">
                      <select
                        value={eventFilters.alertStatus}
                        onChange={(e) => setEventFilters({ ...eventFilters, alertStatus: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      >
                        <option value="">All</option>
                        {["open", "acknowledged", "resolved"].map((a) => (
                          <option key={a} value={a}>{a}</option>
                        ))}
                      </select>
                    </FilterInput>
                    <FilterInput label="From">
                      <DateInput value={eventFilters.from} onChange={(v) => setEventFilters({ ...eventFilters, from: v })} />
                    </FilterInput>
                    <FilterInput label="To">
                      <DateInput value={eventFilters.to} onChange={(v) => setEventFilters({ ...eventFilters, to: v })} />
                    </FilterInput>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      onClick={applyEventFilters}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      Apply
                    </button>
                    <button
                      onClick={resetEventFilters}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Time</th>
                        <th className="px-5 py-3 font-semibold">Type</th>
                        <th className="px-5 py-3 font-semibold">Severity</th>
                        <th className="px-5 py-3 font-semibold">Outcome</th>
                        <th className="px-5 py-3 font-semibold">Action</th>
                        <th className="px-5 py-3 font-semibold">Resource</th>
                        <th className="px-5 py-3 font-semibold">Alert</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {events.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="px-5 py-10 text-center text-sm text-slate-500">
                            No security events found.
                          </td>
                        </tr>
                      ) : (
                        events.map((event, index) => (
                          <tr key={event._id || index} className="hover:bg-slate-50">
                            <td className="px-5 py-3 text-sm text-slate-500">{formatDateTime(event.createdAt)}</td>
                            <td className="px-5 py-3 text-sm font-semibold text-slate-800">{event.type}</td>
                            <td className="px-5 py-3"><Badge value={event.severity} colors={SEVERITY_COLORS} /></td>
                            <td className="px-5 py-3"><Badge value={event.outcome} colors={OUTCOME_COLORS} /></td>
                            <td className="px-5 py-3 text-sm text-slate-600">{event.action || "—"}</td>
                            <td className="px-5 py-3 text-sm text-slate-600">
                              {event.resourceType ? `${event.resourceType}${event.resourceId ? `:${event.resourceId}` : ""}` : "—"}
                            </td>
                            <td className="px-5 py-3"><Badge value={event.alertStatus} colors={ALERT_COLORS} /></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={eventsData?.page || 1}
                  limit={eventsData?.limit || eventQuery.limit}
                  total={eventsData?.total || 0}
                  onPageChange={(page) => setEventQuery({ ...eventQuery, page })}
                />
              </section>

              {/* Audit log viewer */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 p-5">
                  <div className="flex items-center gap-2">
                    <FileText size={18} className="text-blue-600" />
                    <h3 className="font-bold text-slate-900">Audit log</h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">Append-only record of security-relevant actions</p>
                </div>

                <div className="border-b border-slate-100 p-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    <FilterInput label="Action">
                      <input
                        type="text"
                        value={auditFilters.action}
                        onChange={(e) => setAuditFilters({ ...auditFilters, action: e.target.value })}
                        placeholder="auth.login"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      />
                    </FilterInput>
                    <FilterInput label="Resource type">
                      <input
                        type="text"
                        value={auditFilters.resourceType}
                        onChange={(e) => setAuditFilters({ ...auditFilters, resourceType: e.target.value })}
                        placeholder="user"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      />
                    </FilterInput>
                    <FilterInput label="Outcome">
                      <select
                        value={auditFilters.outcome}
                        onChange={(e) => setAuditFilters({ ...auditFilters, outcome: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none"
                      >
                        <option value="">All</option>
                        {["success", "failure", "denied"].map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </select>
                    </FilterInput>
                    <FilterInput label="From">
                      <DateInput value={auditFilters.from} onChange={(v) => setAuditFilters({ ...auditFilters, from: v })} />
                    </FilterInput>
                    <FilterInput label="To">
                      <DateInput value={auditFilters.to} onChange={(v) => setAuditFilters({ ...auditFilters, to: v })} />
                    </FilterInput>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      onClick={applyAuditFilters}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      Apply
                    </button>
                    <button
                      onClick={resetAuditFilters}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Time</th>
                        <th className="px-5 py-3 font-semibold">Actor</th>
                        <th className="px-5 py-3 font-semibold">Action</th>
                        <th className="px-5 py-3 font-semibold">Resource</th>
                        <th className="px-5 py-3 font-semibold">Company</th>
                        <th className="px-5 py-3 font-semibold">Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditLogs.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="px-5 py-10 text-center text-sm text-slate-500">
                            No audit logs found.
                          </td>
                        </tr>
                      ) : (
                        auditLogs.map((log, index) => (
                          <tr key={log._id || index} className="hover:bg-slate-50">
                            <td className="px-5 py-3 text-sm text-slate-500">{formatDateTime(log.createdAt)}</td>
                            <td className="px-5 py-3 text-sm text-slate-600">{log.actorUserId || "—"}</td>
                            <td className="px-5 py-3 text-sm font-semibold text-slate-800">{log.action}</td>
                            <td className="px-5 py-3 text-sm text-slate-600">
                              {log.resourceType ? `${log.resourceType}${log.resourceId ? `:${log.resourceId}` : ""}` : "—"}
                            </td>
                            <td className="px-5 py-3 text-sm text-slate-600">{log.companyId || "—"}</td>
                            <td className="px-5 py-3"><Badge value={log.outcome} colors={OUTCOME_COLORS} /></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={auditData?.page || 1}
                  limit={auditData?.limit || auditQuery.limit}
                  total={auditData?.total || 0}
                  onPageChange={(page) => setAuditQuery({ ...auditQuery, page })}
                />
              </section>
            </div>
          )}
        </main>
      </div>
    </RequireAuth>
  );
}
