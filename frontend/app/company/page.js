"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCompany } from "../../components/company/CompanyShell";
import {
  createCompany,
  getCompany,
  getCompanyMembers,
  getPostStats,
  getPosts,
  getSocialAccounts,
  getTelegramStatus,
} from "../../lib/company";
import { formatInTimeZone } from "../../lib/scheduling";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Link2,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  UserRound,
  Users,
} from "lucide-react";

const PLATFORM_LABELS = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  tiktok: "TikTok",
  twitter: "X (Twitter)",
  telegram: "Telegram",
};

const PLATFORM_ORDER = [
  "facebook",
  "instagram",
  "linkedin",
  "youtube",
  "tiktok",
  "twitter",
  "telegram",
];

const STATUS_STYLES = {
  published:
    "bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-300",
  scheduled: "bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300",
  pending_approval:
    "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300",
  approved:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300",
  rejected: "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
  publishing:
    "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-300",
  publish_failed:
    "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
  draft: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

const formatStatus = (status) =>
  status
    ? status
        .split("_")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ")
    : "Unknown";

const formatDate = (value) => {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const isTokenExpired = (account) =>
  Boolean(account?.tokenExpiresAt) &&
  new Date(account.tokenExpiresAt) < new Date();

const StatCard = ({ label, value, hint, icon: Icon, tone = "blue", href }) => {
  const tones = {
    blue: "bg-blue-600 text-white",
    green: "bg-emerald-600 text-white",
    amber: "bg-amber-500 text-white",
    violet: "bg-violet-600 text-white",
  };

  const content = (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {value}
          </p>
        </div>
        <span className={`rounded-xl p-2.5 ${tones[tone] || tones.blue}`}>
          <Icon size={20} />
        </span>
      </div>
      {hint && (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full">
        {content}
      </Link>
    );
  }

  return content;
};

const SectionCard = ({ title, description, action, children }) => (
  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
    <div className="mt-4">{children}</div>
  </section>
);

const CreateCompanyForm = ({ onCreate, saving, error, message }) => {
  const [form, setForm] = useState({ name: "", description: "" });
  const [formError, setFormError] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();

    const name = form.name.trim();

    if (name.length < 2) {
      setFormError("Company name must be at least 2 characters.");
      return;
    }

    setFormError("");
    onCreate({ name, description: form.description.trim() });
  };

  const sharedClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white";

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-blue-600 p-3 text-white">
          <Building2 size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Create Your Company
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Start a workspace to manage your brand, products, and members.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
            Company Name
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, name: event.target.value }))
            }
            placeholder="Enter company name"
            className={sharedClass}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
            Description
          </label>
          <textarea
            value={form.description}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, description: event.target.value }))
            }
            placeholder="Short description of your company"
            rows={4}
            className={sharedClass}
          />
        </div>

        {(formError || error) && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
            {formError || error}
          </div>
        )}

        {message && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300">
            {message}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
        >
          <Plus size={17} />
          {saving ? "Creating..." : "Create Company"}
        </button>
      </form>
    </div>
  );
};

export default function CompanyWorkspacePage() {
  const {
    companies,
    activeCompany,
    activeCompanyId,
    role,
    permissions,
    can,
    setActiveCompany,
    refreshCompanies,
    loading,
  } = useCompany();

  const [createState, setCreateState] = useState({
    saving: false,
    error: "",
    message: "",
  });
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!activeCompanyId) {
      setDashboard(null);
      return;
    }

    let cancelled = false;

    const loadDashboard = async () => {
      setDashboardLoading(true);
      setDashboardError("");

      const requests = {
        details: getCompany(activeCompanyId),
      };

      const canViewPosts = can("posts.view");
      const canViewMembers = can("members.view");
      const canViewSocial = can("social_accounts.view");

      if (canViewPosts) {
        requests.published = getPosts(activeCompanyId, {
          status: "published",
          limit: 1,
        });
        requests.scheduled = getPosts(activeCompanyId, {
          status: "scheduled",
          limit: 1,
        });
        requests.upcoming = getPosts(activeCompanyId, {
          status: "scheduled",
          sortBy: "scheduledAt",
          sort: "oldest",
          limit: 3,
        });
        requests.stats = getPostStats(activeCompanyId);
        requests.pending = getPosts(activeCompanyId, {
          status: "pending_approval",
          limit: 1,
        });
        requests.recent = getPosts(activeCompanyId, { limit: 6 });
      }

      if (canViewMembers) {
        requests.members = getCompanyMembers(activeCompanyId);
      }

      if (canViewSocial) {
        requests.social = getSocialAccounts(activeCompanyId);
        requests.telegram = getTelegramStatus(activeCompanyId);
      }

      const keys = Object.keys(requests);
      const settled = await Promise.allSettled(
        keys.map((key) => requests[key])
      );

      if (cancelled) return;

      const results = {};
      const failed = [];

      settled.forEach((result, index) => {
        if (result.status === "fulfilled") {
          results[keys[index]] = result.value;
        } else {
          failed.push(keys[index]);
        }
      });

      const counts = {
        published:
          typeof results.published?.total === "number"
            ? results.published.total
            : null,
        scheduled:
          typeof results.scheduled?.total === "number"
            ? results.scheduled.total
            : null,
        pending:
          typeof results.pending?.total === "number"
            ? results.pending.total
            : null,
      };

      const recentPosts = Array.isArray(results.recent?.posts)
        ? results.recent.posts
        : [];

      const accounts = Array.isArray(results.social) ? results.social : null;
      const telegramConnected =
        results.telegram?.connection?.status === "connected";

      setDashboard({
        details: results.details || null,
        counts,
        scheduling: results.stats?.scheduling || null,
        upcomingSchedules: Array.isArray(results.upcoming?.posts)
          ? results.upcoming.posts
          : [],
        members: Array.isArray(results.members?.members)
          ? results.members.members
          : null,
        accounts,
        telegram:
          results.telegram?.connection?.status === "connected"
            ? results.telegram.connection
            : null,
        telegramFetched: Boolean(results.telegram),
        recentPosts,
        availability: {
          posts: canViewPosts,
          members: canViewMembers,
          social: canViewSocial,
        },
      });

      if (!results.details) {
        setDashboardError("Could not load your company dashboard.");
      } else if (failed.length > 0) {
        setDashboardError(
          "Some dashboard data could not be loaded. The affected sections are marked as unavailable."
        );
      }

      setDashboardLoading(false);
    };

    loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, can, refreshKey]);

  const handleCreateCompany = async (payload) => {
    if (createState.saving) return;

    setCreateState({ saving: true, error: "", message: "" });

    try {
      const data = await createCompany(payload);

      setCreateState({
        saving: false,
        error: "",
        message: "Company created successfully.",
      });
      refreshCompanies();

      if (data?.company?.id) {
        setActiveCompany(data.company.id);
      }
    } catch (error) {
      setCreateState({
        saving: false,
        error: error.message || "Could not create company.",
        message: "",
      });
    }
  };

  const connectedPlatforms = useMemo(() => {
    if (!dashboard) return null;
    if (!dashboard.accounts) return null;

    const platforms = new Set();

    dashboard.accounts.forEach((account) => {
      if (account.status === "connected" && account.isActive !== false) {
        platforms.add(account.platform);
      }
    });

    if (dashboard.telegram?.status === "connected") {
      platforms.add("telegram");
    }

    return platforms;
  }, [dashboard]);

  const connectedCount = connectedPlatforms ? connectedPlatforms.size : null;

  const socialAlerts = useMemo(() => {
    if (!dashboard?.accounts) return [];

    return dashboard.accounts
      .filter(
        (account) =>
          account.status !== "connected" || isTokenExpired(account)
      )
      .map((account) => ({
        id: account._id,
        platform: account.platform,
        accountName: account.accountName || account.username,
      }));
  }, [dashboard]);

  if (loading) {
    return null;
  }

  if (companies.length === 0) {
    return (
      <CreateCompanyForm
        onCreate={handleCreateCompany}
        saving={createState.saving}
        error={createState.error}
        message={createState.message}
      />
    );
  }

  const companyName =
    dashboard?.details?.company?.name || activeCompany?.name || "Your company";
  const companyDescription = dashboard?.details?.company?.description || "";
  const membershipRole =
    dashboard?.details?.membership?.role || role || activeCompany?.role;

  const quickActions = [
    {
      label: "Connect social account",
      description: "Link Facebook, Instagram, LinkedIn, YouTube, TikTok, X or Telegram.",
      href: "/company/social",
      icon: Link2,
      visible: can("social_accounts.connect"),
    },
    {
      label: "Create AI content",
      description: "Generate posts with your brand voice and templates.",
      href: "/ai-generator",
      icon: Sparkles,
      visible: can("ai.generate"),
    },
    {
      label: "Schedule content",
      description: "Draft a post and schedule it for publishing.",
      href: "/publish-post",
      icon: CalendarClock,
      visible: can("posts.create"),
    },
    {
      label: "Manage schedule",
      description: "Track upcoming, overdue, and past publication runs.",
      href: "/company/schedule",
      icon: Clock,
      visible: can("posts.view"),
    },
    {
      label: "Review approvals",
      description: "Approve or reject posts waiting for review.",
      href: "/pending-approvals",
      icon: CheckCircle2,
      visible: can(["posts.approve", "posts.reject"]),
    },
    {
      label: "Team & permissions",
      description: "Review company members and their access.",
      href: "/company/members",
      icon: Users,
      visible: can("members.view"),
    },
  ].filter((action) => action.visible);

  const pendingCount = dashboard?.counts?.pending ?? null;
  const permissionsPending = permissions === null;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="rounded-2xl bg-blue-600 p-4 text-white">
              <Building2 size={28} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Company Owner Dashboard
              </p>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Welcome to {companyName}
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                {companyDescription ||
                  "Monitor your social connections, team, and content pipeline from one place."}
              </p>
              <p className="mt-2 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <UserRound size={13} />
                Your role: {membershipRole || "member"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={dashboardLoading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              size={16}
              className={dashboardLoading ? "animate-spin" : ""}
            />
            {dashboardLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {dashboardError && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" />
          <span>{dashboardError}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Connected Platforms"
          value={
            connectedCount === null
              ? "—"
              : `${connectedCount}/${PLATFORM_ORDER.length}`
          }
          hint={
            connectedCount === null
              ? "Unavailable"
              : socialAlerts.length > 0
                ? `${socialAlerts.length} account${socialAlerts.length === 1 ? "" : "s"} need attention`
                : "All connected accounts are healthy"
          }
          icon={Link2}
          tone="blue"
          href={can("social_accounts.view") ? "/company/social" : undefined}
        />
        <StatCard
          label="Team Members"
          value={
            permissionsPending
              ? "—"
              : dashboard?.members
                ? dashboard.members.length
                : can("members.view")
                  ? "—"
                  : "Restricted"
          }
          hint={
            permissionsPending
              ? "Checking permissions..."
              : can("members.view")
                ? dashboard?.members
                  ? "Active company memberships"
                  : "Unavailable"
                : "Your role cannot view team members"
          }
          icon={Users}
          tone="violet"
          href={can("members.view") ? "/company/members" : undefined}
        />
        <StatCard
          label="Published Posts"
          value={dashboard?.counts?.published ?? "—"}
          hint={
            permissionsPending
              ? "Checking permissions..."
              : can("posts.view")
                ? "Published across your channels"
                : "Your role cannot view posts"
          }
          icon={Send}
          tone="green"
          href={can("posts.view") ? "/published-posts" : undefined}
        />
        <StatCard
          label="Scheduled Posts"
          value={
            dashboard?.scheduling
              ? dashboard.scheduling.total
              : (dashboard?.counts?.scheduled ?? "—")
          }
          hint={
            permissionsPending
              ? "Checking permissions..."
              : !can("posts.view")
                ? "Your role cannot view posts"
                : dashboard?.scheduling?.next
                  ? `Next: ${formatInTimeZone(
                      dashboard.scheduling.next.scheduledAt,
                      dashboard.scheduling.next.scheduleTimezone
                    )}`
                  : dashboard?.scheduling?.overdue
                    ? `${dashboard.scheduling.overdue} overdue run${
                        dashboard.scheduling.overdue === 1 ? "" : "s"
                      }`
                    : "Waiting for their publish time"
          }
          icon={Clock}
          tone="amber"
          href={can("posts.view") ? "/company/schedule" : undefined}
        />
      </div>

      {(pendingCount > 0 || can(["posts.approve", "posts.reject"])) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-amber-100 p-2.5 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              <FileText size={18} />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {pendingCount === null
                  ? "Review the approval queue"
                  : `${pendingCount} post${pendingCount === 1 ? "" : "s"} awaiting approval`}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Keep your publishing pipeline moving.
              </p>
            </div>
          </div>
          {can(["posts.approve", "posts.reject"]) && (
            <Link
              href="/pending-approvals"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Open Approval Center
              <ArrowRight size={15} />
            </Link>
          )}
        </div>
      )}

      {can("posts.view") && (
        <SectionCard
          title="Upcoming Publications"
          description="The next scheduled posts and their publishing targets."
          action={
            <Link
              href="/company/schedule"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              Manage schedule
              <ArrowRight size={14} />
            </Link>
          }
        >
          {dashboardLoading && !dashboard ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
              Loading schedule...
            </div>
          ) : !dashboard?.upcomingSchedules?.length ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No scheduled publications yet. Approve a post, then schedule it
              from the Posts page.
            </p>
          ) : (
            <div className="space-y-2">
              {dashboard.upcomingSchedules.map((post) => {
                const overdue = post.schedulingStatus === "overdue";

                return (
                  <div
                    key={post.id}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {post.title || "Untitled post"}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatInTimeZone(
                          post.scheduledAt,
                          post.scheduleTimezone
                        ) || "—"}{" "}
                        ·{" "}
                        {PLATFORM_LABELS[
                          post.schedulePlatform || post.platform
                        ] ||
                          post.schedulePlatform ||
                          post.platform ||
                          "No platform"}
                      </p>
                    </div>
                    <span
                      className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${
                        overdue
                          ? "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300"
                          : "bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300"
                      }`}
                    >
                      {overdue ? "Overdue" : "Scheduled"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          title="Quick Actions"
          description="The most common tasks for your role."
        >
          {quickActions.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {permissionsPending
                ? "Checking your permissions..."
                : "No actions are available for your current permissions."}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {quickActions.map(({ label, description, href, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="group rounded-xl border border-slate-200 p-4 transition hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-700 dark:hover:border-blue-800 dark:hover:bg-blue-950/20"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Icon
                      size={17}
                      className="text-blue-600 dark:text-blue-400"
                    />
                    {label}
                  </div>
                  <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    {description}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Social Account Health"
          description="Live connection status for each platform."
          action={
            can("social_accounts.view") && (
              <Link
                href="/company/social"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
              >
                Manage accounts
                <ArrowRight size={14} />
              </Link>
            )
          }
        >
          {permissionsPending ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Checking your permissions...
            </p>
          ) : !can("social_accounts.view") ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Your role cannot view social account connections.
            </p>
          ) : (
            <div className="space-y-2">
              {PLATFORM_ORDER.map((platform) => {
                const connected = connectedPlatforms?.has(platform);
                const unavailable = connectedPlatforms === null;

                return (
                  <div
                    key={platform}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-950/50"
                  >
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {PLATFORM_LABELS[platform]}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        unavailable
                          ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                          : connected
                            ? "bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-300"
                            : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          unavailable
                            ? "bg-slate-400"
                            : connected
                              ? "bg-green-500"
                              : "bg-slate-400"
                        }`}
                      />
                      {unavailable
                        ? "Unavailable"
                        : connected
                          ? "Connected"
                          : "Not connected"}
                    </span>
                  </div>
                );
              })}

              {dashboard?.telegramFetched === false && (
                <p className="pt-1 text-xs text-slate-500 dark:text-slate-400">
                  Telegram status could not be loaded.
                </p>
              )}
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="Recent Content Activity"
        description="Latest posts created across your workspace."
        action={
          can("posts.view") && (
            <Link
              href="/content-history"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              View content library
              <ArrowRight size={14} />
            </Link>
          )
        }
      >
        {permissionsPending ? (
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            Checking your permissions...
          </div>
        ) : !can("posts.view") ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Your role cannot view post activity.
          </p>
        ) : dashboardLoading && !dashboard ? (
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            Loading activity...
          </div>
        ) : !dashboard?.recentPosts?.length ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
            <Activity
              size={22}
              className="mx-auto text-slate-400 dark:text-slate-500"
            />
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              No post activity yet
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Generate your first post to see activity here.
            </p>
            {can("ai.generate") && (
              <Link
                href="/ai-generator"
                className="mt-3 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                <Sparkles size={15} />
                Create AI content
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {dashboard.recentPosts.map((post) => {
              const createdAt = formatDate(post.createdAt);
              const status = post.status || "draft";

              return (
                <div
                  key={post.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {post.topic || "Untitled post"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {post.platform
                        ? PLATFORM_LABELS[post.platform] || post.platform
                        : "No platform"}
                      {createdAt ? ` · ${createdAt}` : ""}
                    </p>
                  </div>
                  <span
                    className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${
                      STATUS_STYLES[status] || STATUS_STYLES.draft
                    }`}
                  >
                    {formatStatus(status)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {can("company.view") && (
        <div className="grid gap-4 md:grid-cols-2">
          <Link
            href="/company/profile"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-800"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Company Profile
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              Keep your company name, description, logo, industry, website, and
              contact details up to date.
            </p>
            <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-400">
              Open profile settings
              <ArrowRight
                size={15}
                className="transition group-hover:translate-x-0.5"
              />
            </span>
          </Link>

          <Link
            href="/company/profile"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-800"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Brand & Products
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              Define your brand voice, audience, language, content preferences,
              and products or services.
            </p>
            <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-400">
              Configure brand settings
              <ArrowRight
                size={15}
                className="transition group-hover:translate-x-0.5"
              />
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
