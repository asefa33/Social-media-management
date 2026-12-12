"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Copy,
  Eye,
  ExternalLink,
  FileText,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import RequireAuth from "../../components/auth/RequireAuth";
import Skeleton from "../../components/ui/Skeleton";
import { useActiveCompany } from "../../lib/useActiveCompany";
import {
  archivePost,
  deletePost,
  deletePostFromTelegram,
  getCompany,
  getPosts,
  getPostStats,
  getSocialAccounts,
  getTelegramStatus,
  restorePost,
} from "../../lib/company";
import {
  PLATFORM_LABELS,
  PLATFORM_OPTIONS,
  formatDateTime,
  summarizeAccounts,
  getAccountSummary,
} from "../../lib/postManagement";
import {
  PUBLISHED_TABS,
  buildPublishedQuery,
  buildTelegramPostUrl,
  getPublishedActions,
  getExternalPostIds,
  getPublishedStatsView,
} from "../../lib/publishedPosts";

const PAGE_SIZE = 20;

const inputClass =
  "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800";

const dangerButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60";

const smallButton =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";

const smallDangerButton =
  "inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900/50 dark:text-red-300 dark:hover:bg-red-950/30";

const STATUS_STYLES = {
  published:
    "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300",
  publish_failed:
    "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300",
};

const StatusBadge = ({ post }) => {
  if (post.archivedAt) {
    return (
      <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
        Archived
      </span>
    );
  }

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold ${
        STATUS_STYLES[post.status] || STATUS_STYLES.published
      }`}
    >
      {post.status === "publish_failed" ? "Failed" : "Published"}
    </span>
  );
};

const DialogShell = ({ title, onClose, children, footer }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <button
      type="button"
      aria-label="Close dialog"
      onClick={onClose}
      className="absolute inset-0"
    />
    <div className="relative z-10 max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label="Close"
        >
          <X size={18} />
        </button>
      </div>
      {children}
      {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
    </div>
  </div>
);

export default function PublishedPostsPage() {
  const [posts, setPosts] = useState([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState("published");
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({
    q: "",
    platform: "",
    from: "",
    to: "",
    sort: "newest",
    page: 1,
  });
  const [permissions, setPermissions] = useState(null);
  const [telegramConnection, setTelegramConnection] = useState(null);
  const [accountMap, setAccountMap] = useState(null);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState(null);
  const [selectedPost, setSelectedPost] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const { activeCompany, loading: companyLoading, error: companyError } =
    useActiveCompany();

  const companyId = activeCompany?.companyId || null;

  const can = useCallback(
    (permission) => {
      if (!activeCompany) return false;
      if (permissions !== null) {
        return Array.isArray(permissions) && permissions.includes(permission);
      }

      return activeCompany.role === "owner";
    },
    [permissions, activeCompany]
  );

  useEffect(() => {
    let cancelled = false;

    const loadPermissions = async () => {
      setPermissions(null);

      if (!companyId) return;

      try {
        const data = await getCompany(companyId);

        if (!cancelled) {
          setPermissions(
            Array.isArray(data?.membership?.permissions)
              ? data.membership.permissions
              : []
          );
        }
      } catch {
        if (!cancelled) setPermissions([]);
      }
    };

    loadPermissions();

    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const canViewAccounts = can("social_accounts.view");

  useEffect(() => {
    let cancelled = false;

    setAccountMap(null);
    setTelegramConnection(null);

    if (!companyId || !canViewAccounts) return undefined;

    const loadAccounts = async () => {
      const [accounts, telegramStatus] = await Promise.all([
        getSocialAccounts(companyId).catch(() => null),
        getTelegramStatus(companyId).catch(() => null),
      ]);

      if (cancelled) return;

      const connection = telegramStatus?.connection || null;
      setTelegramConnection(connection);

      if (accounts) {
        setAccountMap(summarizeAccounts(accounts, telegramStatus));
      }
    };

    loadAccounts();

    return () => {
      cancelled = true;
    };
  }, [companyId, canViewAccounts]);

  const loadPosts = useCallback(async () => {
    if (!companyId) {
      setPosts([]);
      setTotal(0);
      setLoadingPosts(false);
      return;
    }

    setLoadingPosts(true);

    try {
      const [list, statsData] = await Promise.all([
        getPosts(
          companyId,
          buildPublishedQuery({ tab, ...filters, limit: PAGE_SIZE })
        ),
        getPostStats(companyId),
      ]);

      setPosts(Array.isArray(list?.posts) ? list.posts : []);
      setTotal(Number(list?.total) || 0);
      setStats(statsData || null);
    } catch (error) {
      setPosts([]);
      setTotal(0);
      setNotice({
        type: "error",
        text: error.message || "Could not load published posts.",
      });
    } finally {
      setLoadingPosts(false);
    }
  }, [companyId, tab, filters]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  useEffect(() => {
    if (!notice) return undefined;

    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const statsView = useMemo(() => getPublishedStatsView(stats), [stats]);

  const runAction = async (key, action, successText) => {
    if (!companyId) return;

    setBusyId(key);

    try {
      await action();
      setNotice({ type: "success", text: successText });
      setConfirm(null);
      setSelectedPost(null);
      await loadPosts();
    } catch (error) {
      setNotice({
        type: "error",
        text: error.message || "Action failed",
      });
    } finally {
      setBusyId("");
    }
  };

  const copyContent = async (post) => {
    try {
      await navigator.clipboard.writeText(post.content || "");
      setNotice({ type: "success", text: "Post content copied." });
    } catch {
      setNotice({
        type: "error",
        text: "Copy failed. Please copy the content manually.",
      });
    }
  };

  const updateFilter = (key, value) =>
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = filters.page;

  const renderAccountLine = (platform) => {
    if (!accountMap) {
      return (
        <span className="text-xs text-slate-400 dark:text-slate-500">
          Account info unavailable
        </span>
      );
    }

    const summary = getAccountSummary(accountMap, platform);

    return (
      <span
        className={`text-xs ${
          summary.connected
            ? "text-slate-500 dark:text-slate-400"
            : "text-amber-600 dark:text-amber-400"
        }`}
      >
        {summary.accountName}
      </span>
    );
  };

  const renderPlatforms = (post) => {
    const platforms = Array.isArray(post.platforms) && post.platforms.length > 0
      ? post.platforms
      : post.platform
        ? [post.platform]
        : [];

    if (platforms.length === 0) {
      return (
        <span className="text-xs text-slate-400 dark:text-slate-500">
          No platform recorded
        </span>
      );
    }

    return (
      <div className="space-y-1">
        {platforms.map((platform) => (
          <div key={platform} className="flex flex-col">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {PLATFORM_LABELS[platform] || platform}
            </span>
            {renderAccountLine(platform)}
          </div>
        ))}
      </div>
    );
  };

  const renderActions = (post) => {
    const actions = getPublishedActions(post, can, telegramConnection);
    const telegramUrl = buildTelegramPostUrl(post, telegramConnection);
    const busy = Boolean(busyId);

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className={smallButton}
          onClick={() => setSelectedPost(post)}
        >
          <Eye size={13} /> View
        </button>

        <button
          type="button"
          className={smallButton}
          onClick={() => copyContent(post)}
        >
          <Copy size={13} /> Copy
        </button>

        {actions.openTelegram && (
          <a
            href={telegramUrl}
            target="_blank"
            rel="noreferrer"
            className={smallButton}
          >
            <ExternalLink size={13} /> Open in Telegram
          </a>
        )}

        {actions.archive && (
          <button
            type="button"
            className={smallButton}
            disabled={busy}
            onClick={() =>
              runAction(
                `archive-${post.id}`,
                () => archivePost(companyId, post.id),
                "Post archived"
              )
            }
          >
            <Archive size={13} /> Archive
          </button>
        )}

        {actions.restore && (
          <button
            type="button"
            className={smallButton}
            disabled={busy}
            onClick={() =>
              runAction(
                `restore-${post.id}`,
                () => restorePost(companyId, post.id),
                "Post restored from archive"
              )
            }
          >
            <RotateCcw size={13} /> Restore
          </button>
        )}

        {actions.deleteFromApp && (
          <button
            type="button"
            className={smallDangerButton}
            disabled={busy}
            onClick={() => setConfirm({ type: "delete-app", post })}
          >
            <Trash2 size={13} /> Delete from App
          </button>
        )}

        {actions.deleteFromTelegram && (
          <button
            type="button"
            className={smallDangerButton}
            disabled={busy}
            onClick={() => setConfirm({ type: "delete-telegram", post })}
          >
            <Trash2 size={13} /> Delete from Telegram
          </button>
        )}
      </div>
    );
  };

  const emptyCopy = {
    published: {
      title: "No published posts found",
      text: "Posts will appear here after they have actually been published.",
    },
    failed: {
      title: "No failed publishes",
      text: "Posts that fail to publish will appear here with their error details.",
    },
    archived: {
      title: "No archived posts",
      text: "Archive a published post to keep it out of the active list.",
    },
  }[tab];

  return (
    <RequireAuth requiredRole="any">
      <main className="min-h-screen bg-slate-50 p-4 text-slate-800 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-200 sm:p-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-8">
            <Link
              href="/"
              className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
            >
              <ArrowLeft size={17} />
              Back to Dashboard
            </Link>

            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-green-100 p-3 text-green-600 dark:bg-green-950 dark:text-green-400">
                  <Send size={25} />
                </div>

                <div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                    Published Posts
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    View, archive, and remove published content.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className={secondaryButton}
                onClick={() => loadPosts()}
                disabled={loadingPosts}
              >
                <RefreshCw size={15} className={loadingPosts ? "animate-spin" : ""} />
                Refresh
              </button>
            </div>
          </div>

          {companyLoading && (
            <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
              Loading published posts...
            </div>
          )}

          {companyError && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {companyError}
            </div>
          )}

          {notice && (
            <div
              className={`mb-5 flex items-start justify-between gap-3 rounded-xl border p-4 text-sm ${
                notice.type === "success"
                  ? "border-green-200 bg-green-50 text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300"
                  : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </div>
          )}

          <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {[
              { label: "Total Published", value: statsView.total, icon: FileText },
              { label: "Published Today", value: statsView.today, icon: CalendarDays },
              { label: "This Month", value: statsView.thisMonth, icon: Send },
              { label: "Failed", value: statsView.failed, icon: AlertTriangle },
              { label: "Archived", value: statsView.archived, icon: Archive },
            ].map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-4 transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Icon size={16} />
                  <p className="text-xs font-semibold">{label}</p>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                  {stats ? value : "—"}
                </p>
              </div>
            ))}
          </section>

          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Published by platform
            </p>
            {stats && statsView.platforms.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {statsView.platforms.map((entry) => (
                  <span
                    key={entry.platform}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {entry.label}: {entry.count}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                No platform totals yet.
              </p>
            )}
          </section>

          <div className="mb-4 flex flex-wrap gap-2">
            {PUBLISHED_TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setFilters((prev) => ({ ...prev, page: 1 }));
                }}
                className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  tab === item.key
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-wrap items-end gap-2">
              <form
                className="flex min-w-[220px] flex-1 items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  updateFilter("q", searchInput.trim());
                }}
              >
                <label className="flex-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Search
                  <div className="mt-1 flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search
                        size={15}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        value={searchInput}
                        onChange={(event) => setSearchInput(event.target.value)}
                        placeholder="Title, topic, or content"
                        className={`${inputClass} w-full pl-9`}
                      />
                    </div>
                    <button type="submit" className={secondaryButton}>
                      Search
                    </button>
                  </div>
                </label>
              </form>

              <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Platform
                <select
                  value={filters.platform}
                  onChange={(event) => updateFilter("platform", event.target.value)}
                  className={`${inputClass} mt-1 block`}
                >
                  {PLATFORM_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {tab === "failed" ? "Created from" : "Published from"}
                <input
                  type="date"
                  value={filters.from}
                  onChange={(event) => updateFilter("from", event.target.value)}
                  className={`${inputClass} mt-1 block`}
                />
              </label>

              <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                To
                <input
                  type="date"
                  value={filters.to}
                  onChange={(event) => updateFilter("to", event.target.value)}
                  className={`${inputClass} mt-1 block`}
                />
              </label>

              <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Sort
                <select
                  value={filters.sort}
                  onChange={(event) => updateFilter("sort", event.target.value)}
                  className={`${inputClass} mt-1 block`}
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </label>

              <button
                type="button"
                className={secondaryButton}
                onClick={() => {
                  setSearchInput("");
                  setFilters({
                    q: "",
                    platform: "",
                    from: "",
                    to: "",
                    sort: "newest",
                    page: 1,
                  });
                }}
              >
                Clear
              </button>
            </div>

            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              {loadingPosts
                ? "Loading posts..."
                : `Showing ${posts.length} of ${total} post${total === 1 ? "" : "s"}`}
            </p>
          </section>

          {!companyId && !companyLoading ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
              <Send size={40} className="mx-auto mb-4 text-slate-300 dark:text-slate-600" />
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                No company selected
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Select or create a company to view published posts.
              </p>
            </div>
          ) : loadingPosts ? (
            <>
              <span className="sr-only">Loading published posts...</span>
              <section aria-hidden="true" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <article
                    key={index}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div>
                        <Skeleton className="h-5 w-44" />
                        <Skeleton className="mt-2 h-3 w-24" />
                      </div>
                      <Skeleton className="h-6 w-16 rounded-full" />
                    </div>
                    <Skeleton className="h-28 w-full rounded-xl" />
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <Skeleton className="h-3 w-24" />
                      <div className="flex gap-2">
                        <Skeleton className="h-9 w-16 rounded-lg" />
                        <Skeleton className="h-9 w-16 rounded-lg" />
                      </div>
                    </div>
                  </article>
                ))}
              </section>
            </>
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900">
              <Send size={40} className="mx-auto mb-4 text-slate-300 dark:text-slate-600" />
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                {emptyCopy.title}
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                {emptyCopy.text}
              </p>
              <Link
                href="/pending-approvals"
                className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                View Pending Approvals
              </Link>
            </div>
          ) : (
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {posts.map((post) => (
                <article
                  key={post.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate font-bold text-slate-900 dark:text-white">
                        {post.title || "Untitled post"}
                      </h2>
                      <div className="mt-2">{renderPlatforms(post)}</div>
                    </div>

                    <StatusBadge post={post} />
                  </div>

                  <div className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-7 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {post.content?.length > 220
                      ? `${post.content.slice(0, 220)}...`
                      : post.content}
                  </div>

                  {post.status === "publish_failed" && post.lastPublishError && (
                    <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
                      Last error: {post.lastPublishError}
                    </p>
                  )}

                  {post.telegramMessageDeletedAt && (
                    <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                      Removed from Telegram on{" "}
                      {formatDateTime(post.telegramMessageDeletedAt) || "—"}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 text-xs text-slate-400 dark:text-slate-500">
                      <p className="flex items-center gap-2">
                        <CalendarDays size={15} />
                        {post.publishedAt
                          ? formatDateTime(post.publishedAt)
                          : `Created ${formatDateTime(post.createdAt) || "—"}`}
                      </p>
                      <p>By {post.createdByName || "—"}</p>
                    </div>

                    {renderActions(post)}
                  </div>
                </article>
              ))}
            </section>
          )}

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                className={secondaryButton}
                disabled={page <= 1 || loadingPosts}
                onClick={() =>
                  setFilters((prev) => ({ ...prev, page: prev.page - 1 }))
                }
              >
                Previous
              </button>
              <span className="text-slate-500 dark:text-slate-400">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className={secondaryButton}
                disabled={page >= totalPages || loadingPosts}
                onClick={() =>
                  setFilters((prev) => ({ ...prev, page: prev.page + 1 }))
                }
              >
                Next
              </button>
            </div>
          )}

          {confirm && (
            <DialogShell
              title={
                confirm.type === "delete-telegram"
                  ? "Delete from Telegram"
                  : "Delete from App"
              }
              onClose={() => setConfirm(null)}
              footer={
                <>
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() => setConfirm(null)}
                    disabled={Boolean(busyId)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={dangerButton}
                    disabled={Boolean(busyId)}
                    onClick={() => {
                      if (confirm.type === "delete-telegram") {
                        runAction(
                          `tg-delete-${confirm.post.id}`,
                          () => deletePostFromTelegram(companyId, confirm.post.id),
                          "Telegram message deleted. The local record was kept and marked as removed."
                        );
                      } else {
                        runAction(
                          `app-delete-${confirm.post.id}`,
                          () => deletePost(companyId, confirm.post.id),
                          "Post record deleted from the app"
                        );
                      }
                    }}
                  >
                    {busyId ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        Working...
                      </>
                    ) : (
                      <>
                        <Trash2 size={15} />
                        {confirm.type === "delete-telegram"
                          ? "Delete from Telegram"
                          : "Delete from App"}
                      </>
                    )}
                  </button>
                </>
              }
            >
              <div className="flex items-start gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                {confirm.type === "delete-telegram" ? (
                  <p>
                    This deletes the actual message from the Telegram channel
                    using the connected bot. This cannot be undone. The local
                    post record is kept and marked as removed from Telegram. If
                    Telegram refuses the deletion (permissions, message age, or
                    API errors), nothing is changed locally.
                  </p>
                ) : (
                  <p>
                    This removes the post record from the app only. It does{" "}
                    <strong>not</strong> delete the post from Telegram or any
                    other connected platform, and it cannot be undone.
                  </p>
                )}
              </div>
            </DialogShell>
          )}

          {selectedPost && (
            <DialogShell
              title="Published Post Details"
              onClose={() => setSelectedPost(null)}
              footer={
                <>
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() => copyContent(selectedPost)}
                  >
                    <Copy size={15} /> Copy
                  </button>
                  {buildTelegramPostUrl(selectedPost, telegramConnection) && (
                    <a
                      href={buildTelegramPostUrl(selectedPost, telegramConnection)}
                      target="_blank"
                      rel="noreferrer"
                      className={primaryButton}
                    >
                      <ExternalLink size={15} /> Open in Telegram
                    </a>
                  )}
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() => setSelectedPost(null)}
                  >
                    Close
                  </button>
                </>
              }
            >
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <StatusBadge post={selectedPost} />
                {selectedPost.telegramMessageDeletedAt && (
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                    Removed from Telegram
                  </span>
                )}
              </div>

              <h3 className="font-semibold text-slate-900 dark:text-white">
                {selectedPost.title || "Untitled post"}
              </h3>
              <div className="mt-2">{renderPlatforms(selectedPost)}</div>

              <div className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-7 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {selectedPost.content || "No content"}
              </div>

              <dl className="mt-4 grid grid-cols-1 gap-2 text-xs text-slate-500 dark:text-slate-400 sm:grid-cols-2">
                <div>
                  <dt className="font-semibold">Published</dt>
                  <dd>{formatDateTime(selectedPost.publishedAt) || "—"}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Created</dt>
                  <dd>{formatDateTime(selectedPost.createdAt) || "—"}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Last updated</dt>
                  <dd>{formatDateTime(selectedPost.updatedAt) || "—"}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Author</dt>
                  <dd>{selectedPost.createdByName || "—"}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Publish attempts</dt>
                  <dd>{selectedPost.publishAttempts || 0}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Status</dt>
                  <dd>
                    {selectedPost.status === "publish_failed"
                      ? "Failed"
                      : "Published"}
                  </dd>
                </div>
                {selectedPost.archivedAt && (
                  <div>
                    <dt className="font-semibold">Archived</dt>
                    <dd>
                      {formatDateTime(selectedPost.archivedAt) || "—"}
                      {selectedPost.archivedByName
                        ? ` by ${selectedPost.archivedByName}`
                        : ""}
                    </dd>
                  </div>
                )}
              </dl>

              {getExternalPostIds(selectedPost).length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Platform IDs
                  </p>
                  <ul className="mt-1 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {getExternalPostIds(selectedPost).map((entry) => (
                      <li key={entry.platform}>
                        {entry.label}: {entry.id}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedPost.lastPublishError && (
                <p className="mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
                  Last publish error: {selectedPost.lastPublishError}
                </p>
              )}
            </DialogShell>
          )}
        </div>
      </main>
    </RequireAuth>
  );
}
