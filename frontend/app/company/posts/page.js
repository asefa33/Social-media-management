"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCompany } from "../../../components/company/CompanyShell";
import {
  approvePost,
  cancelSchedule,
  deletePost,
  getPostStats,
  getPosts,
  getSocialAccounts,
  getTelegramStatus,
  publishPost,
  rejectPost,
  reschedulePost,
  retryPostPublish,
  schedulePost,
  submitPost,
  updatePost,
} from "../../../lib/company";
import {
  STATUS_TABS,
  PLATFORM_LABELS,
  PLATFORM_OPTIONS,
  formatStatus,
  formatDateTime,
  getTabCount,
  getPostActions,
  getPostPlatforms,
  getPostTargetPlatform,
  buildPostQuery,
  summarizeAccounts,
  getAccountSummary,
  getPreview,
} from "../../../lib/postManagement";
import {
  COMMON_TIMEZONES,
  buildSchedulePayload,
  formatInTimeZone,
  getDefaultSchedulePlatform,
  getLocalTimeZone,
  getSchedulePlatforms,
  splitScheduledAtForForm,
  zonedDateTimeToUtc,
} from "../../../lib/scheduling";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Image as ImageIcon,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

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
  cancelled: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  draft: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

const STAT_CARDS = [
  { key: "all", label: "Total Posts", tone: "blue" },
  { key: "draft", label: "Drafts", tone: "slate" },
  { key: "pending_approval", label: "Pending Approval", tone: "amber" },
  { key: "scheduled", label: "Scheduled", tone: "blue" },
  { key: "published", label: "Published", tone: "green" },
  { key: "publish_failed", label: "Failed", tone: "red" },
];

const STAT_TONES = {
  blue: "bg-blue-600 text-white",
  slate: "bg-slate-600 text-white",
  amber: "bg-amber-500 text-white",
  green: "bg-emerald-600 text-white",
  red: "bg-red-600 text-white",
};

const DEFAULT_FILTERS = {
  tab: "all",
  q: "",
  platform: "",
  from: "",
  to: "",
  sort: "newest",
  page: 1,
};

const PAGE_SIZE = 20;

const inputClass =
  "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800";

const dangerButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60";

const smallButton =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800";

const smallDangerButton =
  "inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900/50 dark:text-red-300 dark:hover:bg-red-950/30";

const StatusBadge = ({ status }) => (
  <span
    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
      STATUS_STYLES[status] || STATUS_STYLES.draft
    }`}
  >
    {formatStatus(status)}
  </span>
);

const displayStatus = (post) =>
  post?.schedulingStatus === "cancelled" ? "cancelled" : post?.status;

const ModalShell = ({ title, onClose, children, footer }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
    <button
      type="button"
      aria-label="Close dialog"
      onClick={onClose}
      className="absolute inset-0 bg-slate-900/50"
    />
    <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label="Close"
        >
          <X size={18} />
        </button>
      </div>
      <div className="mt-4 space-y-4">{children}</div>
      {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
    </div>
  </div>
);

const DEFAULT_SCHEDULE_FORM = {
  date: "",
  time: "",
  timezone: getLocalTimeZone(),
  platform: "telegram",
};

export default function CompanyPostsPage() {
  const { activeCompanyId, can } = useCompany();

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [posts, setPosts] = useState([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState(null);
  const [accountMap, setAccountMap] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState({
    type: null,
    post: null,
    reason: "",
  });
  const [scheduleForm, setScheduleForm] = useState(DEFAULT_SCHEDULE_FORM);
  const [editForm, setEditForm] = useState({ title: "", topic: "", content: "" });

  const canViewAccounts = can("social_accounts.view");
  const canCreate = can("posts.create");

  const loadPosts = useCallback(async () => {
    if (!activeCompanyId) return;

    setLoading(true);
    setError("");

    try {
      const [list, statsData] = await Promise.all([
        getPosts(activeCompanyId, buildPostQuery({ ...filters, limit: PAGE_SIZE })),
        getPostStats(activeCompanyId),
      ]);

      setPosts(Array.isArray(list?.posts) ? list.posts : []);
      setTotal(Number(list?.total) || 0);
      setStats(statsData || null);
    } catch (loadError) {
      setError(loadError.message || "Could not load posts");
      setPosts([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [activeCompanyId, filters]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  useEffect(() => {
    let cancelled = false;

    setAccountMap(null);

    if (!activeCompanyId || !canViewAccounts) return undefined;

    const loadAccounts = async () => {
      const [accounts, telegram] = await Promise.all([
        getSocialAccounts(activeCompanyId).catch(() => null),
        getTelegramStatus(activeCompanyId).catch(() => null),
      ]);

      if (!cancelled && accounts) {
        setAccountMap(summarizeAccounts(accounts, telegram));
      }
    };

    loadAccounts();

    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, canViewAccounts]);

  useEffect(() => {
    if (!notice) return undefined;

    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const closeModal = () => {
    setModal({ type: null, post: null, reason: "" });
    setScheduleForm(DEFAULT_SCHEDULE_FORM);
  };

  const openSchedule = (post, type) => {
    const timezone = post.scheduleTimezone || getLocalTimeZone();
    const { date, time } =
      type === "reschedule"
        ? splitScheduledAtForForm(post.scheduledAt, timezone)
        : { date: "", time: "" };

    setScheduleForm({
      date,
      time,
      timezone,
      platform: getDefaultSchedulePlatform(post),
    });
    setModal({ type, post, reason: "" });
  };

  const runAction = async (action, successMessage) => {
    if (!activeCompanyId) return;

    setBusy(true);
    setError("");

    try {
      await action();
      setNotice({ type: "success", text: successMessage });
      closeModal();
      await loadPosts();
    } catch (actionError) {
      setNotice({
        type: "error",
        text: actionError.message || "Action failed",
      });
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (post) => {
    setEditForm({
      title: post.title || "",
      topic: post.topic || "",
      content: post.content || "",
    });
    setModal({ type: "edit", post, reason: "" });
  };

  const handleSaveEdit = () => {
    if (!modal.post) return;

    if (!editForm.content.trim()) {
      setNotice({ type: "error", text: "Content cannot be empty" });
      return;
    }

    runAction(
      () => updatePost(activeCompanyId, modal.post.id, editForm),
      "Post updated"
    );
  };

  const handleSchedule = () => {
    if (!modal.post) return;

    if (!scheduleForm.date || !scheduleForm.time) {
      setNotice({ type: "error", text: "Choose a date and time to schedule" });
      return;
    }

    const scheduledAt = zonedDateTimeToUtc(
      scheduleForm.date,
      scheduleForm.time,
      scheduleForm.timezone
    );

    if (!scheduledAt) {
      setNotice({
        type: "error",
        text: "That local time is invalid or does not exist in the selected timezone",
      });
      return;
    }

    if (scheduledAt.getTime() <= Date.now()) {
      setNotice({
        type: "error",
        text: "Scheduled date must be in the future",
      });
      return;
    }

    const payload = buildSchedulePayload(scheduleForm);

    if (modal.type === "reschedule") {
      runAction(
        () => reschedulePost(activeCompanyId, modal.post.id, payload),
        "Schedule updated"
      );
      return;
    }

    runAction(
      () => schedulePost(activeCompanyId, modal.post.id, payload),
      "Post scheduled"
    );
  };

  const handleReject = () => {
    if (!modal.post) return;

    if (modal.reason.trim().length < 3) {
      setNotice({
        type: "error",
        text: "Please provide a rejection reason (at least 3 characters)",
      });
      return;
    }

    runAction(
      () =>
        rejectPost(activeCompanyId, modal.post.id, {
          reason: modal.reason.trim(),
        }),
      "Post rejected"
    );
  };

  const handlePublish = () => {
    if (!modal.post) return;

    const platform = getPostTargetPlatform(modal.post);

    runAction(
      () => publishPost(activeCompanyId, modal.post.id),
      `Post published to ${PLATFORM_LABELS[platform] || platform}`
    );
  };

  const handleRetry = () => {
    if (!modal.post) return;

    const platform = getPostTargetPlatform(modal.post);

    runAction(
      () =>
        retryPostPublish(modal.post.id, {
          platform,
          platforms: [platform],
        }),
      "Publishing retried"
    );
  };

  const handleCancelSchedule = () => {
    if (!modal.post) return;

    runAction(
      () => cancelSchedule(activeCompanyId, modal.post.id),
      "Schedule cancelled"
    );
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = filters.page;

  const statsValue = useMemo(
    () => STAT_CARDS.map((card) => ({ ...card, value: getTabCount(card.key, stats) })),
    [stats]
  );

  const renderAccount = (platform) => {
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

  const renderActions = (post) => {
    const actions = getPostActions(post, can);
    const targetPlatform = getPostTargetPlatform(post);
    const targetLabel = PLATFORM_LABELS[targetPlatform] || targetPlatform;
    const targetAccount = accountMap
      ? getAccountSummary(accountMap, targetPlatform)
      : null;
    // Only block on a confirmed missing account; backend re-validates anyway.
    const publishDisabled = Boolean(targetAccount && !targetAccount.connected);

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className={smallButton}
          onClick={() => setModal({ type: "view", post, reason: "" })}
        >
          <Eye size={13} /> View
        </button>

        {actions.edit && (
          <button type="button" className={smallButton} onClick={() => openEdit(post)}>
            <Pencil size={13} /> Edit
          </button>
        )}

        {actions.submit && (
          <button
            type="button"
            className={smallButton}
            disabled={busy}
            onClick={() =>
              runAction(
                () => submitPost(activeCompanyId, post.id),
                "Post submitted for approval"
              )
            }
          >
            Submit
          </button>
        )}

        {actions.approve && (
          <button
            type="button"
            className={smallButton}
            disabled={busy}
            onClick={() =>
              runAction(
                () => approvePost(activeCompanyId, post.id),
                "Post approved"
              )
            }
          >
            <CheckCircle2 size={13} /> Approve
          </button>
        )}

        {actions.reject && (
          <button
            type="button"
            className={smallDangerButton}
            onClick={() => setModal({ type: "reject", post, reason: "" })}
          >
            <XCircle size={13} /> Reject
          </button>
        )}

        {actions.schedule && (
          <button
            type="button"
            className={smallButton}
            disabled={busy || publishDisabled}
            title={
              publishDisabled
                ? `Connect a ${targetLabel} account in Social Accounts first.`
                : `Schedule automatic publishing to ${targetLabel}`
            }
            onClick={() => openSchedule(post, "schedule")}
          >
            <CalendarClock size={13} /> Schedule
          </button>
        )}

        {actions.reschedule && (
          <button
            type="button"
            className={smallButton}
            disabled={busy}
            onClick={() => openSchedule(post, "reschedule")}
          >
            <CalendarClock size={13} /> Reschedule
          </button>
        )}

        {actions.cancelSchedule && (
          <button
            type="button"
            className={smallDangerButton}
            disabled={busy}
            onClick={() => setModal({ type: "cancelSchedule", post, reason: "" })}
          >
            <X size={13} /> Cancel schedule
          </button>
        )}

        {actions.publish && (
          <button
            type="button"
            className={smallButton}
            disabled={busy || publishDisabled}
            title={
              publishDisabled
                ? `Connect a ${targetLabel} account in Social Accounts first.`
                : `Publish now to ${targetLabel}`
            }
            onClick={() => setModal({ type: "publish", post, reason: "" })}
          >
            <Send size={13} /> Publish Now
          </button>
        )}

        {actions.retry && (
          <button
            type="button"
            className={smallButton}
            disabled={busy || publishDisabled}
            title={`Retry the failed ${targetLabel} publish`}
            onClick={() => setModal({ type: "retry", post, reason: "" })}
          >
            <RotateCcw size={13} /> Retry
          </button>
        )}

        {actions.delete && (
          <button
            type="button"
            className={smallDangerButton}
            onClick={() => setModal({ type: "delete", post, reason: "" })}
          >
            <Trash2 size={13} /> Delete
          </button>
        )}
      </div>
    );
  };

  const renderDates = (post) => (
    <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
      <p>
        <span className="font-semibold">Created:</span>{" "}
        {formatDateTime(post.createdAt) || "—"}
      </p>
      {post.scheduledAt && (
        <p>
          <span className="font-semibold">Scheduled:</span>{" "}
          {formatInTimeZone(post.scheduledAt, post.scheduleTimezone) ||
            formatDateTime(post.scheduledAt) ||
            "—"}
        </p>
      )}
      {post.publishedAt && (
        <p>
          <span className="font-semibold">Published:</span>{" "}
          {formatDateTime(post.publishedAt) || "—"}
        </p>
      )}
      <p>
        <span className="font-semibold">Updated:</span>{" "}
        {formatDateTime(post.updatedAt) || "—"}
      </p>
    </div>
  );

  const renderPostMeta = (post) => {
    const platforms = getPostPlatforms(post);

    return (
      <div className="space-y-1.5">
        {platforms.length > 0 ? (
          platforms.map((platform) => (
            <div key={platform} className="flex flex-col">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {getAccountSummary(accountMap, platform).label}
              </span>
              {renderAccount(platform)}
            </div>
          ))
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-500">
            No platform set
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Posts
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create, review, schedule, and publish your company posts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={secondaryButton}
            onClick={() => loadPosts()}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          {canCreate && (
            <Link href="/ai-generator" className={primaryButton}>
              <Plus size={16} /> Create Post
            </Link>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-sm ${
            notice.type === "success"
              ? "border-green-200 bg-green-50 text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <span>{error}</span>
          <button type="button" onClick={() => loadPosts()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {statsValue.map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, tab: card.key, page: 1 }))}
            className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md dark:bg-slate-900 ${
              filters.tab === card.key
                ? "border-blue-500 ring-1 ring-blue-500"
                : "border-slate-200 dark:border-slate-800"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {card.label}
              </p>
              <span className={`rounded-lg p-1.5 ${STAT_TONES[card.tone]}`}>
                <FileText size={14} />
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {card.value}
            </p>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, tab: tab.key, page: 1 }))}
            className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${
              filters.tab === tab.key
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {tab.label}
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                filters.tab === tab.key
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {getTabCount(tab.key, stats)}
            </span>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-end gap-2">
          <form
            className="flex min-w-[220px] flex-1 items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setFilters((prev) => ({
                ...prev,
                q: searchInput.trim(),
                page: 1,
              }));
            }}
          >
            <label className="flex-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Search content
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
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  platform: event.target.value,
                  page: 1,
                }))
              }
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
            From
            <input
              type="date"
              value={filters.from}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, from: event.target.value, page: 1 }))
              }
              className={`${inputClass} mt-1 block`}
            />
          </label>

          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            To
            <input
              type="date"
              value={filters.to}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, to: event.target.value, page: 1 }))
              }
              className={`${inputClass} mt-1 block`}
            />
          </label>

          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Sort
            <select
              value={filters.sort}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, sort: event.target.value, page: 1 }))
              }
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
              setFilters(DEFAULT_FILTERS);
            }}
          >
            Clear
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          {loading
            ? "Loading posts..."
            : `Showing ${posts.length} of ${total} post${total === 1 ? "" : "s"}`}
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <span className="mx-auto mb-3 block h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          Loading posts...
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <FileText size={28} className="mx-auto text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            No posts match these filters.
          </p>
          {canCreate && (
            <Link href="/ai-generator" className={`${primaryButton} mt-4`}>
              <Plus size={16} /> Create your first post
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 md:block">
            <table className="min-w-full divide-y divide-slate-200 text-left dark:divide-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-950/60">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-3">Content</th>
                  <th className="px-4 py-3">Platform / Account</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Author</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {posts.map((post) => (
                  <tr key={post.id} className="align-top text-sm">
                    <td className="max-w-[280px] px-4 py-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {post.title || "Untitled post"}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {getPreview(post)}
                      </p>
                      {post.attachments?.length > 0 && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          <ImageIcon size={12} /> {post.attachments.length} attachment
                          {post.attachments.length === 1 ? "" : "s"}
                        </p>
                      )}
                      {post.status === "rejected" && post.rejectionReason && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                          Rejected: {post.rejectionReason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-4">{renderPostMeta(post)}</td>
                    <td className="px-4 py-4">
                      <StatusBadge status={displayStatus(post)} />
                      {post.status === "publish_failed" && post.lastPublishError && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                          {post.lastPublishError}
                        </p>
                      )}
                      {post.status === "published" && post.telegramMessageId && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Telegram msg #{post.telegramMessageId}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-4">{renderDates(post)}</td>
                    <td className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
                      {post.createdByName || "—"}
                    </td>
                    <td className="px-4 py-4">{renderActions(post)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {posts.map((post) => (
              <div
                key={post.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">
                      {post.title || "Untitled post"}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {getPreview(post)}
                    </p>
                  </div>
                  <StatusBadge status={displayStatus(post)} />
                </div>

                {post.status === "rejected" && post.rejectionReason && (
                  <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                    Rejected: {post.rejectionReason}
                  </p>
                )}

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Platform / Account
                    </p>
                    <div className="mt-1">{renderPostMeta(post)}</div>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Dates
                    </p>
                    <div className="mt-1">{renderDates(post)}</div>
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  Author: {post.createdByName || "—"}
                </p>

                <div className="mt-3">{renderActions(post)}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            className={secondaryButton}
            disabled={page <= 1 || loading}
            onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
          >
            <ChevronLeft size={15} /> Previous
          </button>
          <span className="text-slate-500 dark:text-slate-400">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className={secondaryButton}
            disabled={page >= totalPages || loading}
            onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
          >
            Next <ChevronRight size={15} />
          </button>
        </div>
      )}

      {modal.type === "view" && modal.post && (
        <ModalShell
          title={modal.post.title || "Untitled post"}
          onClose={closeModal}
          footer={
            <button type="button" className={secondaryButton} onClick={closeModal}>
              Close
            </button>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={displayStatus(modal.post)} />
            {getPostPlatforms(modal.post).map((platform) => (
              <span
                key={platform}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              >
                {getAccountSummary(accountMap, platform).label}
              </span>
            ))}
          </div>

          {modal.post.topic && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Topic
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {modal.post.topic}
              </p>
            </div>
          )}

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Content
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-200">
              {modal.post.content || "—"}
            </p>
          </div>

          {modal.post.rejectionReason && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Rejection reason
              </p>
              <p className="text-sm text-red-600 dark:text-red-400">
                {modal.post.rejectionReason}
              </p>
            </div>
          )}

          {modal.post.attachments?.length > 0 && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Attachments
              </p>
              <ul className="mt-1 space-y-1">
                {modal.post.attachments.map((attachment, index) => (
                  <li key={`${attachment.mediaId || index}`} className="text-sm">
                    <a
                      href={attachment.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {attachment.filename || `Attachment ${index + 1}`}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 text-xs text-slate-500 dark:text-slate-400">
            <p>Created: {formatDateTime(modal.post.createdAt) || "—"}</p>
            <p>Updated: {formatDateTime(modal.post.updatedAt) || "—"}</p>
            <p>
              Scheduled:{" "}
              {formatInTimeZone(
                modal.post.scheduledAt,
                modal.post.scheduleTimezone
              ) || "—"}
            </p>
            <p>Published: {formatDateTime(modal.post.publishedAt) || "—"}</p>
            <p>Author: {modal.post.createdByName || "—"}</p>
            <p>Publish attempts: {modal.post.publishAttempts || 0}</p>
            {modal.post.schedulePlatform && (
              <p>
                Schedule target:{" "}
                {PLATFORM_LABELS[modal.post.schedulePlatform] ||
                  modal.post.schedulePlatform}
              </p>
            )}
            {modal.post.scheduleTimezone && (
              <p>Timezone: {modal.post.scheduleTimezone}</p>
            )}
          </div>

          {modal.post.lastPublishError && (
            <p className="rounded-xl bg-red-50 p-3 text-xs text-red-600 dark:bg-red-950/30 dark:text-red-300">
              Last publish error: {modal.post.lastPublishError}
            </p>
          )}
        </ModalShell>
      )}

      {modal.type === "edit" && modal.post && (
        <ModalShell
          title="Edit post"
          onClose={closeModal}
          footer={
            <>
              <button type="button" className={secondaryButton} onClick={closeModal}>
                Cancel
              </button>
              <button
                type="button"
                className={primaryButton}
                disabled={busy}
                onClick={handleSaveEdit}
              >
                Save changes
              </button>
            </>
          }
        >
          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
            Title
            <input
              value={editForm.title}
              onChange={(event) =>
                setEditForm((prev) => ({ ...prev, title: event.target.value }))
              }
              className={`${inputClass} mt-1 w-full`}
              maxLength={200}
            />
          </label>
          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
            Topic
            <input
              value={editForm.topic}
              onChange={(event) =>
                setEditForm((prev) => ({ ...prev, topic: event.target.value }))
              }
              className={`${inputClass} mt-1 w-full`}
              maxLength={500}
            />
          </label>
          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
            Content
            <textarea
              value={editForm.content}
              onChange={(event) =>
                setEditForm((prev) => ({ ...prev, content: event.target.value }))
              }
              className={`${inputClass} mt-1 h-48 w-full resize-y`}
              maxLength={20000}
            />
          </label>
        </ModalShell>
      )}

      {modal.type === "reject" && modal.post && (
        <ModalShell
          title="Reject post"
          onClose={closeModal}
          footer={
            <>
              <button type="button" className={secondaryButton} onClick={closeModal}>
                Cancel
              </button>
              <button
                type="button"
                className={dangerButton}
                disabled={busy}
                onClick={handleReject}
              >
                Reject post
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            The author will see this reason and can revise the post before
            resubmitting it for approval.
          </p>
          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
            Rejection reason
            <textarea
              value={modal.reason}
              onChange={(event) =>
                setModal((prev) => ({ ...prev, reason: event.target.value }))
              }
              className={`${inputClass} mt-1 h-28 w-full resize-y`}
              maxLength={1000}
              placeholder="Explain what needs to change"
            />
          </label>
        </ModalShell>
      )}

      {(modal.type === "schedule" || modal.type === "reschedule") &&
        modal.post && (
          <ModalShell
            title={
              modal.type === "reschedule" ? "Reschedule post" : "Schedule post"
            }
            onClose={closeModal}
            footer={
              <>
                <button type="button" className={secondaryButton} onClick={closeModal}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={primaryButton}
                  disabled={busy}
                  onClick={handleSchedule}
                >
                  {modal.type === "reschedule" ? "Update schedule" : "Schedule"}
                </button>
              </>
            }
          >
            <p className="text-sm text-slate-600 dark:text-slate-300">
              The post will publish automatically at this time to the selected
              connected account. The server stores the exact UTC time.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                Platform
                <select
                  value={scheduleForm.platform}
                  onChange={(event) =>
                    setScheduleForm((prev) => ({
                      ...prev,
                      platform: event.target.value,
                    }))
                  }
                  className={`${inputClass} mt-1 w-full`}
                >
                  {getSchedulePlatforms(modal.post).map((platform) => (
                    <option key={platform} value={platform}>
                      {PLATFORM_LABELS[platform] || platform}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                Timezone
                <select
                  value={scheduleForm.timezone}
                  onChange={(event) =>
                    setScheduleForm((prev) => ({
                      ...prev,
                      timezone: event.target.value,
                    }))
                  }
                  className={`${inputClass} mt-1 w-full`}
                >
                  {(COMMON_TIMEZONES.includes(scheduleForm.timezone)
                    ? COMMON_TIMEZONES
                    : [scheduleForm.timezone, ...COMMON_TIMEZONES]
                  ).map((timezone) => (
                    <option key={timezone} value={timezone}>
                      {timezone}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                Date
                <input
                  type="date"
                  value={scheduleForm.date}
                  onChange={(event) =>
                    setScheduleForm((prev) => ({
                      ...prev,
                      date: event.target.value,
                    }))
                  }
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>

              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                Time
                <input
                  type="time"
                  value={scheduleForm.time}
                  onChange={(event) =>
                    setScheduleForm((prev) => ({
                      ...prev,
                      time: event.target.value,
                    }))
                  }
                  className={`${inputClass} mt-1 w-full`}
                />
              </label>
            </div>

            {accountMap && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Account:{" "}
                <span className="font-semibold">
                  {getAccountSummary(accountMap, scheduleForm.platform).accountName}
                </span>
                {!getAccountSummary(accountMap, scheduleForm.platform)
                  .connected && (
                  <span className="ml-1 text-amber-600 dark:text-amber-400">
                    (not connected)
                  </span>
                )}
              </p>
            )}

            {(() => {
              const utc = zonedDateTimeToUtc(
                scheduleForm.date,
                scheduleForm.time,
                scheduleForm.timezone
              );

              if (!utc) {
                return (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Select a valid local date and time.
                  </p>
                );
              }

              return (
                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-950/50 dark:text-slate-300">
                  <p>
                    <span className="font-semibold">Publishes:</span>{" "}
                    {formatInTimeZone(utc, scheduleForm.timezone)}
                  </p>
                  <p className="mt-1">
                    <span className="font-semibold">Stored as UTC:</span>{" "}
                    {utc.toISOString()}
                  </p>
                </div>
              );
            })()}

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Content preview
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words rounded-xl border border-slate-200 p-3 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
                {getPreview(modal.post, 280) || "—"}
              </p>
            </div>
          </ModalShell>
        )}

      {modal.type === "cancelSchedule" && modal.post && (
        <ModalShell
          title="Cancel schedule"
          onClose={closeModal}
          footer={
            <>
              <button type="button" className={secondaryButton} onClick={closeModal}>
                Keep schedule
              </button>
              <button
                type="button"
                className={dangerButton}
                disabled={busy}
                onClick={handleCancelSchedule}
              >
                <X size={15} /> Cancel schedule
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            The post will return to the approved state and will not publish
            automatically. You can schedule it again later.
          </p>
        </ModalShell>
      )}

      {modal.type === "publish" && modal.post && (
        <ModalShell
          title="Publish now"
          onClose={closeModal}
          footer={
            <>
              <button type="button" className={secondaryButton} onClick={closeModal}>
                Cancel
              </button>
              <button
                type="button"
                className={primaryButton}
                disabled={busy}
                onClick={handlePublish}
              >
                <Send size={15} /> Publish now
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This will publish the post to{" "}
            <span className="font-semibold">
              {accountMap
                ? getAccountSummary(
                    accountMap,
                    getPostTargetPlatform(modal.post)
                  ).accountName
                : "the connected account"}
            </span>{" "}
            on{" "}
            {PLATFORM_LABELS[getPostTargetPlatform(modal.post)] ||
              getPostTargetPlatform(modal.post)}
            . Publishing cannot be undone from this page.
          </p>
        </ModalShell>
      )}

      {modal.type === "retry" && modal.post && (
        <ModalShell
          title="Retry publishing"
          onClose={closeModal}
          footer={
            <>
              <button type="button" className={secondaryButton} onClick={closeModal}>
                Cancel
              </button>
              <button
                type="button"
                className={primaryButton}
                disabled={busy}
                onClick={handleRetry}
              >
                <RotateCcw size={15} /> Retry publish
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Retrying is only allowed for posts whose publishing failed. The post
            will be published again to the connected{" "}
            {PLATFORM_LABELS[getPostTargetPlatform(modal.post)] ||
              getPostTargetPlatform(modal.post)}{" "}
            account.
          </p>
          {modal.post.lastPublishError && (
            <p className="rounded-xl bg-red-50 p-3 text-xs text-red-600 dark:bg-red-950/30 dark:text-red-300">
              Last error: {modal.post.lastPublishError}
            </p>
          )}
        </ModalShell>
      )}

      {modal.type === "delete" && modal.post && (
        <ModalShell
          title="Delete post"
          onClose={closeModal}
          footer={
            <>
              <button type="button" className={secondaryButton} onClick={closeModal}>
                Cancel
              </button>
              <button
                type="button"
                className={dangerButton}
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => deletePost(activeCompanyId, modal.post.id),
                    "Post deleted"
                  )
                }
              >
                <Trash2 size={15} /> Delete post
              </button>
            </>
          }
        >
          <div className="flex items-start gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <p>
              Delete “{modal.post.title || "Untitled post"}”? This removes the
              post permanently and cannot be undone.
            </p>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
