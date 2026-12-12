"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCompany } from "../../../components/company/CompanyShell";
import {
  cancelSchedule,
  getPostStats,
  getPosts,
  publishPost,
  reschedulePost,
} from "../../../lib/company";
import {
  PLATFORM_LABELS,
  PLATFORM_OPTIONS,
  formatStatus,
  getPreview,
} from "../../../lib/postManagement";
import {
  COMMON_TIMEZONES,
  SCHEDULE_TABS,
  buildSchedulePayload,
  buildScheduleQuery,
  filterByScheduleTab,
  formatInTimeZone,
  getLocalDayKey,
  getLocalMonthMatrix,
  getLocalMonthRange,
  getLocalTimeZone,
  getScheduleActions,
  getSchedulePlatforms,
  getSchedulingStatus,
  groupPostsByDay,
  splitScheduledAtForForm,
  zonedDateTimeToUtc,
} from "../../../lib/scheduling";
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  List,
  RefreshCw,
  Search,
  Send,
  X,
  XCircle,
} from "lucide-react";

const STATUS_STYLES = {
  scheduled:
    "bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300",
  overdue: "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300",
  published:
    "bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-300",
  publish_failed:
    "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
  failed: "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
  cancelled: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  publishing:
    "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-300",
};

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
      STATUS_STYLES[status] || STATUS_STYLES.cancelled
    }`}
  >
    {formatStatus(status)}
  </span>
);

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

const localTimeZone = getLocalTimeZone();

const emptyScheduleForm = () => ({
  date: "",
  time: "",
  timezone: localTimeZone,
  platform: "telegram",
});

export default function SchedulePage() {
  const { activeCompanyId, can } = useCompany();

  const [tab, setTab] = useState("upcoming");
  const [view, setView] = useState("list");
  const [platform, setPlatform] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [posts, setPosts] = useState([]);
  const [scheduledPosts, setScheduledPosts] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState({ type: null, post: null });
  const [scheduleForm, setScheduleForm] = useState(emptyScheduleForm);
  const [monthCursor, setMonthCursor] = useState(() => new Date());

  const canView = can("posts.view");

  const loadData = useCallback(async () => {
    if (!activeCompanyId || !canView) return;

    setLoading(true);
    setError("");

    const isScheduledTab = tab === "upcoming" || tab === "overdue";
    const mainQuery = buildScheduleQuery({
      tab,
      platform,
      q: query,
    });

    try {
      const [list, statsData, monthList] = await Promise.all([
        getPosts(activeCompanyId, mainQuery),
        getPostStats(activeCompanyId),
        isScheduledTab
          ? Promise.resolve(null)
          : getPosts(activeCompanyId, {
              status: "scheduled",
              sortBy: "scheduledAt",
              sort: "oldest",
              limit: 100,
            }).catch(() => null),
      ]);

      setPosts(Array.isArray(list?.posts) ? list.posts : []);
      setStats(statsData || null);
      if (monthList) {
        setScheduledPosts(Array.isArray(monthList.posts) ? monthList.posts : []);
      } else {
        setScheduledPosts(Array.isArray(list?.posts) ? list.posts : []);
      }
    } catch (loadError) {
      setError(loadError.message || "Could not load schedules");
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [activeCompanyId, canView, tab, platform, query]);

  const loadCalendar = useCallback(async () => {
    if (!activeCompanyId || !canView) return;

    const range = getLocalMonthRange(monthCursor);

    try {
      const list = await getPosts(activeCompanyId, {
        status: "scheduled",
        sortBy: "scheduledAt",
        sort: "oldest",
        limit: 100,
        from: range.from,
        to: range.to,
        ...(platform ? { platform } : {}),
        ...(query ? { q: query } : {}),
      });

      setScheduledPosts(Array.isArray(list?.posts) ? list.posts : []);
    } catch (loadError) {
      setError(loadError.message || "Could not load the schedule calendar");
      setScheduledPosts([]);
    }
  }, [activeCompanyId, canView, monthCursor, platform, query]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (view !== "calendar") return;
    loadCalendar();
  }, [view, loadCalendar]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const closeModal = () => {
    setModal({ type: null, post: null });
    setScheduleForm(emptyScheduleForm());
  };

  const openReschedule = (post) => {
    const timezone = post.scheduleTimezone || localTimeZone;
    const { date, time } = splitScheduledAtForForm(post.scheduledAt, timezone);

    setScheduleForm({
      date,
      time,
      timezone,
      platform: post.schedulePlatform || getSchedulePlatforms(post)[0] || "telegram",
    });
    setModal({ type: "reschedule", post });
  };

  const runAction = async (action, successMessage) => {
    if (!activeCompanyId) return;

    setBusy(true);

    try {
      await action();
      setNotice({ type: "success", text: successMessage });
      closeModal();
      await loadData();
      if (view === "calendar") await loadCalendar();
    } catch (actionError) {
      setNotice({
        type: "error",
        text: actionError.message || "Action failed",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReschedule = () => {
    if (!modal.post) return;

    if (!scheduleForm.date || !scheduleForm.time) {
      setNotice({ type: "error", text: "Choose a date and time" });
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
      setNotice({ type: "error", text: "Scheduled date must be in the future" });
      return;
    }

    runAction(
      () =>
        reschedulePost(
          activeCompanyId,
          modal.post.id,
          buildSchedulePayload(scheduleForm)
        ),
      "Schedule updated"
    );
  };

  const handleCancel = () => {
    if (!modal.post) return;
    runAction(
      () => cancelSchedule(activeCompanyId, modal.post.id),
      "Schedule cancelled"
    );
  };

  const handlePublishNow = () => {
    if (!modal.post) return;
    runAction(
      () => publishPost(activeCompanyId, modal.post.id),
      "Publishing started"
    );
  };

  const upcoming = useMemo(
    () => filterByScheduleTab(scheduledPosts, "upcoming"),
    [scheduledPosts]
  );
  const overdue = useMemo(
    () => filterByScheduleTab(scheduledPosts, "overdue"),
    [scheduledPosts]
  );

  const visiblePosts = useMemo(() => {
    if (tab === "upcoming" || tab === "overdue") {
      const source = tab === "upcoming" ? upcoming : overdue;
      return [...source].sort(
        (a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)
      );
    }

    return posts;
  }, [tab, upcoming, overdue, posts]);

  const grouped = useMemo(
    () => groupPostsByDay(scheduledPosts, localTimeZone),
    [scheduledPosts]
  );

  const weeks = useMemo(
    () =>
      getLocalMonthMatrix(
        monthCursor.getFullYear(),
        monthCursor.getMonth()
      ),
    [monthCursor]
  );

  const platformOptions = useMemo(
    () => [{ value: "", label: "All platforms" }, ...PLATFORM_OPTIONS.slice(1)],
    []
  );

  const timezoneOptions = useMemo(
    () =>
      COMMON_TIMEZONES.includes(scheduleForm.timezone)
        ? COMMON_TIMEZONES
        : [scheduleForm.timezone, ...COMMON_TIMEZONES],
    [scheduleForm.timezone]
  );

  const scheduleSummary = useMemo(() => {
    const scheduledUtc = zonedDateTimeToUtc(
      scheduleForm.date,
      scheduleForm.time,
      scheduleForm.timezone
    );

    if (!scheduledUtc) return null;

    return {
      utc: scheduledUtc,
      local: formatInTimeZone(scheduledUtc, scheduleForm.timezone),
    };
  }, [scheduleForm]);

  if (!canView) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Your role cannot view scheduled content.
      </div>
    );
  }

  const renderActions = (post) => {
    const actions = getScheduleActions(post, can);
    const status = getSchedulingStatus(post);

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className={smallButton}
          onClick={() => setModal({ type: "view", post })}
        >
          <Eye size={13} /> View
        </button>

        {actions.editSchedule && (
          <button
            type="button"
            className={smallButton}
            disabled={busy}
            onClick={() => openReschedule(post)}
          >
            <CalendarClock size={13} /> Reschedule
          </button>
        )}

        {actions.cancelSchedule && (
          <button
            type="button"
            className={smallDangerButton}
            disabled={busy}
            onClick={() => setModal({ type: "cancel", post })}
          >
            <XCircle size={13} /> Cancel
          </button>
        )}

        {actions.publishNow && (
          <button
            type="button"
            className={smallButton}
            disabled={busy}
            onClick={() => setModal({ type: "publish", post })}
          >
            <Send size={13} /> Publish now
          </button>
        )}

        {status === "overdue" && tab !== "overdue" && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
            <AlertTriangle size={13} /> Overdue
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
            Content Schedule
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage upcoming, overdue, and past publication runs. Times are stored
            in UTC and shown in each schedule&apos;s timezone.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/company/posts" className={secondaryButton}>
            Open posts
          </Link>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => {
              loadData();
              if (view === "calendar") loadCalendar();
            }}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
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
          <button type="button" onClick={loadData} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Scheduled", value: stats?.scheduling?.total },
          { label: "Overdue", value: stats?.scheduling?.overdue },
          { label: "Failed runs", value: stats?.scheduling?.failed },
          { label: "Cancelled", value: stats?.scheduling?.cancelled },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {card.label}
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {typeof card.value === "number" ? card.value : "—"}
            </p>
          </div>
        ))}
      </div>

      {stats?.scheduling?.next && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 p-4 text-sm dark:border-blue-900/40 dark:bg-blue-950/20">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-blue-600 p-2 text-white">
              <Clock size={16} />
            </span>
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">
                Next publication: {stats.scheduling.next.title || "Untitled post"}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {formatInTimeZone(
                  stats.scheduling.next.scheduledAt,
                  stats.scheduling.next.scheduleTimezone
                ) || "—"}{" "}
                ·{" "}
                {PLATFORM_LABELS[stats.scheduling.next.schedulePlatform] ||
                  stats.scheduling.next.schedulePlatform ||
                  "Platform not set"}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {SCHEDULE_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                tab === item.key
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {item.label}
              {item.key === "overdue" && overdue.length > 0 && (
                <span className="ml-2 rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-bold text-white">
                  {overdue.length}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setView("list")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${
              view === "list"
                ? "bg-blue-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <List size={14} /> List
          </button>
          <button
            type="button"
            onClick={() => setView("calendar")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${
              view === "calendar"
                ? "bg-blue-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <CalendarDays size={14} /> Calendar
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <form
          className="flex min-w-[220px] flex-1 items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(searchInput.trim());
          }}
        >
          <label className="flex-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
            Search
            <div className="relative mt-1">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Title or content"
                className={`${inputClass} w-full pl-9`}
              />
            </div>
          </label>
          <button type="submit" className={secondaryButton}>
            Search
          </button>
        </form>

        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Platform
          <select
            value={platform}
            onChange={(event) => setPlatform(event.target.value)}
            className={`${inputClass} mt-1 block`}
          >
            {platformOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className={secondaryButton}
          onClick={() => {
            setSearchInput("");
            setQuery("");
            setPlatform("");
          }}
        >
          Clear
        </button>
      </div>

      {view === "calendar" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <button
              type="button"
              className={secondaryButton}
              onClick={() =>
                setMonthCursor(
                  new Date(
                    monthCursor.getFullYear(),
                    monthCursor.getMonth() - 1,
                    1
                  )
                )
              }
            >
              <ChevronLeft size={15} />
            </button>
            <div className="text-center">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {monthCursor.toLocaleString(undefined, {
                  month: "long",
                  year: "numeric",
                })}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Shown in {localTimeZone}
              </p>
            </div>
            <button
              type="button"
              className={secondaryButton}
              onClick={() =>
                setMonthCursor(
                  new Date(
                    monthCursor.getFullYear(),
                    monthCursor.getMonth() + 1,
                    1
                  )
                )
              }
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {weeks.flat().map(({ date, key, inMonth }) => {
              const dayPosts = grouped.get(key) || [];
              const isToday = key === getLocalDayKey(new Date());

              return (
                <div
                  key={key}
                  className={`min-h-[92px] rounded-lg border p-1.5 text-left ${
                    inMonth
                      ? "border-slate-200 dark:border-slate-800"
                      : "border-transparent opacity-40"
                  } ${isToday ? "bg-blue-50/60 dark:bg-blue-950/20" : ""}`}
                >
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {date.getDate()}
                  </p>
                  <div className="mt-1 space-y-1">
                    {dayPosts.slice(0, 3).map((post) => {
                      const status = getSchedulingStatus(post);

                      return (
                        <button
                          key={post.id || post._id}
                          type="button"
                          onClick={() => setModal({ type: "view", post })}
                          className={`block w-full truncate rounded px-1.5 py-1 text-left text-[11px] font-semibold ${
                            STATUS_STYLES[status] || STATUS_STYLES.scheduled
                          }`}
                          title={post.title || "Untitled post"}
                        >
                          {formatInTimeZone(
                            post.scheduledAt,
                            post.scheduleTimezone || localTimeZone
                          )}
                          {" · "}
                          {post.title || "Untitled"}
                        </button>
                      );
                    })}
                    {dayPosts.length > 3 && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        +{dayPosts.length - 3} more
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <span className="mx-auto mb-3 block h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          Loading schedule...
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <CalendarClock size={28} className="mx-auto text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            Nothing in this view.
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Approved posts can be scheduled from the Posts page.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="min-w-full divide-y divide-slate-200 text-left dark:divide-slate-800">
            <thead className="bg-slate-50 dark:bg-slate-950/60">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="px-4 py-3">Post</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Platform</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Result</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {visiblePosts.map((post) => {
                const status = getSchedulingStatus(post);
                const postId = post.id || post._id;

                return (
                  <tr key={postId} className="align-top text-sm">
                    <td className="max-w-[280px] px-4 py-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {post.title || "Untitled post"}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {getPreview(post)}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
                      <p className="font-semibold text-slate-700 dark:text-slate-200">
                        {formatInTimeZone(
                          post.scheduledAt,
                          post.scheduleTimezone
                        ) || "—"}
                      </p>
                      <p>{post.scheduleTimezone || "UTC"}</p>
                      {post.scheduledRetryAt && status === "scheduled" && (
                        <p className="mt-1 text-amber-600 dark:text-amber-400">
                          Retry at{" "}
                          {formatInTimeZone(
                            post.scheduledRetryAt,
                            post.scheduleTimezone
                          )}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
                      {PLATFORM_LABELS[
                        post.schedulePlatform || post.platform
                      ] ||
                        post.schedulePlatform ||
                        post.platform ||
                        "—"}
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={status || post.status} />
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
                      {post.status === "publish_failed" && post.lastPublishError
                        ? post.lastPublishError
                        : post.publishAttempts
                          ? `${post.publishAttempts} attempt${
                              post.publishAttempts === 1 ? "" : "s"
                            }`
                          : "—"}
                    </td>
                    <td className="px-4 py-4">{renderActions(post)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modal.type === "view" && modal.post && (
        <ModalShell
          title={modal.post.title || "Untitled post"}
          onClose={closeModal}
          footer={
            <>
              <button type="button" className={secondaryButton} onClick={closeModal}>
                Close
              </button>
              {getScheduleActions(modal.post, can).editSchedule && (
                <button
                  type="button"
                  className={primaryButton}
                  onClick={() => openReschedule(modal.post)}
                >
                  <CalendarClock size={15} /> Reschedule
                </button>
              )}
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={getSchedulingStatus(modal.post) || modal.post.status}
            />
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {PLATFORM_LABELS[
                modal.post.schedulePlatform || modal.post.platform
              ] ||
                modal.post.schedulePlatform ||
                modal.post.platform ||
                "No platform"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs text-slate-500 dark:text-slate-400">
            <p>
              Scheduled:{" "}
              {formatInTimeZone(
                modal.post.scheduledAt,
                modal.post.scheduleTimezone
              ) || "—"}
            </p>
            <p>Timezone: {modal.post.scheduleTimezone || "UTC"}</p>
            <p>
              Published:{" "}
              {formatInTimeZone(
                modal.post.publishedAt,
                modal.post.scheduleTimezone
              ) || "—"}
            </p>
            <p>Attempts: {modal.post.publishAttempts || 0}</p>
            {modal.post.scheduledRetryAt && (
              <p>
                Next retry:{" "}
                {formatInTimeZone(
                  modal.post.scheduledRetryAt,
                  modal.post.scheduleTimezone
                )}
              </p>
            )}
            {modal.post.scheduleCancelledAt && (
              <p>
                Cancelled:{" "}
                {formatInTimeZone(
                  modal.post.scheduleCancelledAt,
                  modal.post.scheduleTimezone
                )}
              </p>
            )}
          </div>

          {modal.post.lastPublishError && (
            <p className="rounded-xl bg-red-50 p-3 text-xs text-red-600 dark:bg-red-950/30 dark:text-red-300">
              Last error: {modal.post.lastPublishError}
            </p>
          )}

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Content
            </p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-200">
              {modal.post.content || "—"}
            </p>
          </div>
        </ModalShell>
      )}

      {modal.type === "reschedule" && modal.post && (
        <ModalShell
          title="Reschedule post"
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
                onClick={handleReschedule}
              >
                Update schedule
              </button>
            </>
          }
        >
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
                {getSchedulePlatforms(modal.post).map((item) => (
                  <option key={item} value={item}>
                    {PLATFORM_LABELS[item] || item}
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
                {timezoneOptions.map((timezone) => (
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

          {scheduleSummary ? (
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-950/50 dark:text-slate-300">
              <p>
                <span className="font-semibold">Publishes:</span>{" "}
                {scheduleSummary.local}
              </p>
              <p className="mt-1">
                <span className="font-semibold">Stored as UTC:</span>{" "}
                {scheduleSummary.utc.toISOString()}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a valid local date and time.
            </p>
          )}
        </ModalShell>
      )}

      {modal.type === "cancel" && modal.post && (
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
                onClick={handleCancel}
              >
                <XCircle size={15} /> Cancel schedule
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            The post will return to the approved state and will not publish
            automatically.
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
                onClick={handlePublishNow}
              >
                <Send size={15} /> Publish now
              </button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This is an overdue scheduled post. Publishing now uses the same
            approved content and connected account.
          </p>
        </ModalShell>
      )}
    </div>
  );
}
