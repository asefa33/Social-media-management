"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useCompany } from "../../../components/company/CompanyShell";
import {
  getSocialAccountAuthUrl,
  getSocialAccounts,
  getTelegramStatus,
  connectTelegram,
  testTelegramConnection,
  disconnectTelegram,
  deleteTelegramConnection,
  updateSocialAccount,
  setSocialAccountActive,
  disconnectSocialAccount,
  deleteSocialAccount,
  refreshSocialAccountToken,
} from "../../../lib/company";
import {
  PLATFORM_LABELS,
  REFRESH_SUPPORTED,
  getSocialAccountActionVisibility,
  DisconnectAccountButton,
  DeleteAccountButton,
} from "../../../lib/socialAccountActions";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  Music2,
  Pencil,
  Plug,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Unplug,
  X,
} from "lucide-react";

const BrandIcon = ({ platform, size = 21 }) => {
  if (platform === "tiktok") return <Music2 size={size} />;
  if (platform === "telegram") return <Send size={size} />;

  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": true,
  };

  if (platform === "facebook") {
    return (
      <svg {...common}>
        <path d="M13.6 21v-7.2h2.4l.4-2.9h-2.8V9.1c0-.8.2-1.4 1.4-1.4h1.5V5.1c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.1H8.2v2.9h2.4V21h3z" />
      </svg>
    );
  }

  if (platform === "instagram") {
    return (
      <svg {...common}>
        <rect
          x="3.5"
          y="3.5"
          width="17"
          height="17"
          rx="4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle
          cx="12"
          cy="12"
          r="4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle cx="17" cy="7" r="1.2" />
      </svg>
    );
  }

  if (platform === "linkedin") {
    return (
      <svg {...common}>
        <rect x="3" y="9" width="3.6" height="12" rx="0.5" />
        <circle cx="4.8" cy="4.8" r="2" />
        <path d="M10 9h3.4v1.7c.6-1 1.7-2 3.5-2 2.6 0 4.1 1.7 4.1 4.9V21h-3.6v-6.7c0-1.6-.6-2.5-1.9-2.5-1.4 0-2.1 1-2.1 2.5V21H10V9z" />
      </svg>
    );
  }

  if (platform === "youtube") {
    return (
      <svg {...common}>
        <rect
          x="2.5"
          y="6"
          width="19"
          height="12"
          rx="3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path d="M10.2 9l5 3-5 3z" />
      </svg>
    );
  }

  if (platform === "twitter") {
    return (
      <svg {...common}>
        <path
          d="M4.5 4.5l15 15M19.5 4.5l-15 15"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return null;
};

const OAUTH_PLATFORMS = [
  {
    id: "facebook",
    name: "Facebook",
    description: "Pages and profiles",
    tone: "bg-blue-600",
  },
  {
    id: "instagram",
    name: "Instagram",
    description: "Business and creator accounts",
    tone: "bg-gradient-to-br from-pink-500 to-purple-600",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    description: "Profiles and company pages",
    tone: "bg-sky-700",
  },
  {
    id: "youtube",
    name: "YouTube",
    description: "Video channels",
    tone: "bg-red-600",
  },
  {
    id: "tiktok",
    name: "TikTok",
    description: "Creator accounts",
    tone: "bg-slate-900",
  },
  {
    id: "twitter",
    name: "X (Twitter)",
    description: "Posts and threads",
    tone: "bg-slate-900",
  },
];

const EXPIRY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const formatDate = (value, withTime = false) => {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
};

const getAccountHealth = (account) => {
  if (account.isActive === false) {
    return {
      label: "Inactive",
      tone: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
      detail: "Publishing is paused for this account.",
      needsAttention: false,
    };
  }

  if (account.status === "revoked") {
    return {
      label: "Access revoked",
      tone: "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
      detail: "Reconnect this account to restore access.",
      needsAttention: true,
    };
  }

  if (account.status === "error") {
    return {
      label: "Connection error",
      tone: "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
      detail: "Reconnect or refresh the token to recover this connection.",
      needsAttention: true,
    };
  }

  if (account.status === "disconnected") {
    return {
      label: "Disconnected",
      tone: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
      detail:
        "This connection is paused and its credentials were revoked. Reconnect to resume publishing, or delete the account.",
      needsAttention: true,
    };
  }

  if (account.status === "expired") {
    return {
      label: "Expired",
      tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300",
      detail: "The access token has expired. Reconnect to keep publishing.",
      needsAttention: true,
    };
  }

  if (account.tokenExpiresAt) {
    const expiresAt = new Date(account.tokenExpiresAt);

    if (!Number.isNaN(expiresAt.getTime())) {
      const remaining = expiresAt.getTime() - Date.now();

      if (remaining <= 0) {
        return {
          label: "Expired",
          tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300",
          detail: `Token expired ${formatDate(account.tokenExpiresAt)}. Reconnect to continue.`,
          needsAttention: true,
        };
      }

      if (remaining < EXPIRY_WINDOW_MS) {
        return {
          label: "Expiring soon",
          tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300",
          detail: `Token expires ${formatDate(account.tokenExpiresAt)}.`,
          needsAttention: true,
        };
      }
    }
  }

  return {
    label: "Connected",
    tone: "bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-300",
    detail: account.tokenExpiresAt
      ? `Token expires ${formatDate(account.tokenExpiresAt)}.`
      : "No token expiry was reported by the provider.",
    needsAttention: false,
  };
};

const StatusBadge = ({ tone, children }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}
  >
    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
    {children}
  </span>
);

const Modal = ({ title, description, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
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
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label="Close dialog"
        >
          <X size={18} />
        </button>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  </div>
);

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800";
const dangerButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30";
const dangerSolidButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60";

export default function CompanySocialAccountsPage() {
  const { activeCompanyId, setActiveCompany, permissions, can, loading: shellLoading } =
    useCompany();

  const [state, setState] = useState({
    loading: true,
    accounts: [],
    accountsError: "",
    telegram: null,
    telegramError: "",
  });
  const [notice, setNotice] = useState(null);
  const [busyAction, setBusyAction] = useState("");
  const [connectingPlatform, setConnectingPlatform] = useState(null);
  const [manageAccount, setManageAccount] = useState(null);
  const [telegramModal, setTelegramModal] = useState({
    open: false,
    channel: "",
    error: "",
  });
  const [confirmState, setConfirmState] = useState(null);

  const popupRef = useRef(null);
  const popupWatcherRef = useRef(null);
  const popupResultRef = useRef(false);

  const canView = can("social_accounts.view");
  const canConnect = can("social_accounts.connect");
  const canManage = can("social_accounts.manage");
  const canDisconnect = can("social_accounts.disconnect");

  const clearPopupWatcher = useCallback(() => {
    if (popupWatcherRef.current) {
      clearInterval(popupWatcherRef.current);
      popupWatcherRef.current = null;
    }
  }, []);

  const closePopup = useCallback(() => {
    clearPopupWatcher();

    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.close();
    }

    popupRef.current = null;
  }, [clearPopupWatcher]);

  const loadAccounts = useCallback(async () => {
    if (!activeCompanyId || !canView) {
      setState({
        loading: false,
        accounts: [],
        accountsError: "",
        telegram: null,
        telegramError: "",
      });
      return;
    }

    setState((prev) => ({ ...prev, loading: true }));

    const [accountsResult, telegramResult] = await Promise.allSettled([
      getSocialAccounts(activeCompanyId),
      getTelegramStatus(activeCompanyId),
    ]);

    setState({
      loading: false,
      accounts:
        accountsResult.status === "fulfilled" ? accountsResult.value : [],
      accountsError:
        accountsResult.status === "rejected"
          ? accountsResult.reason?.message || "Could not load social accounts."
          : "",
      telegram:
        telegramResult.status === "fulfilled"
          ? telegramResult.value?.connection || null
          : null,
      telegramError:
        telegramResult.status === "rejected"
          ? telegramResult.reason?.message ||
            "Could not load the Telegram connection."
          : "",
    });
  }, [activeCompanyId, canView]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthStatus = params.get("oauth");
    if (oauthStatus === "success") {
      setNotice({ type: "success", message: "Social account connected successfully." });
    } else if (oauthStatus === "error") {
      setNotice({
        type: "error",
        message: params.get("message") || "Authorization did not complete.",
      });
    }
  }, []);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.origin !== window.location.origin) return;

      const data = event.data || {};

      if (data.type !== "oauth-success" && data.type !== "oauth-error") {
        return;
      }

      popupResultRef.current = true;
      closePopup();
      setConnectingPlatform(null);

      if (data.type === "oauth-success") {
        if (data.companyId && String(data.companyId) !== String(activeCompanyId)) {
          setActiveCompany(data.companyId);
        } else {
          loadAccounts();
        }
        const platformName =
          PLATFORM_LABELS[data.platform] || data.platform || "Account";
        setNotice({
          type: "success",
          message: `${platformName} connected successfully${
            data.account ? `: ${data.account}` : ""
          }.`,
        });
      } else {
        if (data.companyId && String(data.companyId) !== String(activeCompanyId)) {
          setActiveCompany(data.companyId);
        }
        setNotice({
          type: "error",
          message: data.message || "Authorization did not complete.",
        });
      }
    };

    window.addEventListener("message", handleMessage);

    return () => {
      window.removeEventListener("message", handleMessage);
      clearPopupWatcher();
    };
  }, [loadAccounts, closePopup, clearPopupWatcher, activeCompanyId, setActiveCompany]);

  const handleConnect = async (platform) => {
    if (!activeCompanyId) {
      setNotice({
        type: "error",
        message: "Select an active company before connecting a social account.",
      });
      return;
    }
    if (!canConnect || connectingPlatform) return;

    setConnectingPlatform(platform);
    setNotice(null);
    clearPopupWatcher();
    popupResultRef.current = false;

    const width = 520;
    const height = 700;
    const left = Math.max(
      0,
      Math.round(window.screenX + (window.outerWidth - width) / 2)
    );
    const top = Math.max(
      0,
      Math.round(window.screenY + (window.outerHeight - height) / 2)
    );

    // Open synchronously so the browser keeps treating this as a user gesture.
    const popup = window.open(
      "about:blank",
      `social-oauth-${platform}`,
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );

    if (!popup) {
      setConnectingPlatform(null);
      setNotice({
        type: "error",
        message:
          "Your browser blocked the authorization window. Allow popups for this site and try again.",
      });
      return;
    }

    popupRef.current = popup;
    popup.focus?.();

    try {
      popup.document.write(
        "<title>Connecting…</title><body style=\"margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;color:#475569;font-size:14px\">Waiting for the authorization page…</body>"
      );
      popup.document.close();
    } catch {
      // The popup may already be navigating; this is best effort only.
    }

    popupWatcherRef.current = setInterval(() => {
      if (!popupRef.current || popupRef.current.closed) {
        clearPopupWatcher();

        if (!popupResultRef.current) {
          setConnectingPlatform(null);
          setNotice({
            type: "info",
            message: "The connection was cancelled before it completed.",
          });
        }
      }
    }, 800);

    try {
      const { authUrl } = await getSocialAccountAuthUrl(
        activeCompanyId,
        platform
      );

      if (!popupRef.current || popupRef.current.closed) {
        clearPopupWatcher();
        setConnectingPlatform(null);
        return;
      }

      if (!authUrl) {
        throw new Error("The authorization service did not return a valid URL.");
      }
      popupRef.current.location.replace(authUrl);

      setNotice({
        type: "info",
        message: `Complete the ${PLATFORM_LABELS[platform]} authorization in the popup window.`,
      });
    } catch (error) {
      closePopup();
      setConnectingPlatform(null);
      setNotice({
        type: "error",
        message: error.message || "Could not start the connection.",
      });
    }
  };

  const handleTelegramConnect = async (event) => {
    event.preventDefault();

    if (!activeCompanyId || !canConnect) return;

    const channel = telegramModal.channel.trim();

    if (channel.length < 2) {
      setTelegramModal((prev) => ({
        ...prev,
        error: "Enter the channel username or link.",
      }));
      return;
    }

    setTelegramModal((prev) => ({ ...prev, error: "" }));
    setBusyAction("telegram-connect");

    try {
      await connectTelegram(activeCompanyId, channel);
      setTelegramModal({ open: false, channel: "", error: "" });
      setNotice({
        type: "success",
        message: "Telegram channel connected successfully.",
      });
      loadAccounts();
    } catch (error) {
      setTelegramModal((prev) => ({
        ...prev,
        error: error.message || "Could not connect the Telegram channel.",
      }));
    } finally {
      setBusyAction("");
    }
  };

  const handleTelegramTest = async () => {
    if (!activeCompanyId || !canManage) return;

    setBusyAction("telegram-test");
    setNotice(null);

    try {
      await testTelegramConnection(activeCompanyId);
      setNotice({
        type: "success",
        message: "Telegram connection verified successfully.",
      });
      loadAccounts();
    } catch (error) {
      setNotice({
        type: "error",
        message: error.message || "The Telegram connection test failed.",
      });
    } finally {
      setBusyAction("");
    }
  };

  const handleRefreshToken = async (account) => {
    if (!activeCompanyId || !canManage) return;

    setBusyAction(`refresh-${account._id}`);
    setNotice(null);

    try {
      await refreshSocialAccountToken(account._id);
      setNotice({
        type: "success",
        message: `${PLATFORM_LABELS[account.platform] || "Account"} token refreshed successfully.`,
      });
      loadAccounts();
    } catch (error) {
      setNotice({
        type: "error",
        message: error.message || "Could not refresh the access token.",
      });
    } finally {
      setBusyAction("");
    }
  };

  const handleSaveManage = async (event) => {
    event.preventDefault();

    if (!manageAccount || !canManage) return;

    const accountName = manageAccount.accountName.trim();

    if (!accountName) {
      setManageAccount((prev) => ({
        ...prev,
        error: "Account name cannot be empty.",
      }));
      return;
    }

    setBusyAction("manage-save");

    try {
      await updateSocialAccount(manageAccount.account._id, { accountName });
      setManageAccount(null);
      setNotice({ type: "success", message: "Account updated successfully." });
      loadAccounts();
    } catch (error) {
      setManageAccount((prev) => ({
        ...prev,
        error: error.message || "Could not update the account.",
      }));
    } finally {
      setBusyAction("");
    }
  };

  const handleToggleActive = async (account) => {
    if (!canManage) return;

    setBusyAction(`toggle-${account._id}`);
    setNotice(null);

    try {
      await setSocialAccountActive(account._id, account.isActive === false);
      setNotice({
        type: "success",
        message:
          account.isActive === false
            ? "Account activated successfully."
            : "Account deactivated. Publishing is paused for it.",
      });
      loadAccounts();
    } catch (error) {
      setNotice({
        type: "error",
        message: error.message || "Could not update the account status.",
      });
    } finally {
      setBusyAction("");
    }
  };

  const runConfirm = async () => {
    if (!confirmState || !canDisconnect) return;

    if (confirmState.type === "telegram" || confirmState.type === "telegram-delete") {
      const isDelete = confirmState.type === "telegram-delete";
      setBusyAction(isDelete ? "telegram-delete" : "telegram-disconnect");

      try {
        if (isDelete) {
          await deleteTelegramConnection(activeCompanyId);
        } else {
          await disconnectTelegram(activeCompanyId);
        }

        setConfirmState(null);
        setNotice({
          type: "success",
          message: isDelete
            ? "Telegram connection deleted."
            : "Telegram channel disconnected.",
        });
        loadAccounts();
      } catch (error) {
        setConfirmState(null);
        setNotice({
          type: "error",
          message:
            error.message ||
            (isDelete
              ? "Could not delete the Telegram connection."
              : "Could not disconnect Telegram."),
        });
      } finally {
        setBusyAction("");
      }

      return;
    }

    const account = confirmState.account;
    const isDelete = confirmState.type === "account-delete";
    setBusyAction(`${isDelete ? "delete" : "disconnect"}-${account._id}`);

    try {
      if (isDelete) {
        await deleteSocialAccount(account._id);
      } else {
        await disconnectSocialAccount(account._id);
      }

      setConfirmState(null);
      setNotice({
        type: "success",
        message: isDelete
          ? `${PLATFORM_LABELS[account.platform] || "Account"} deleted.`
          : `${PLATFORM_LABELS[account.platform] || "Account"} disconnected.`,
      });
      loadAccounts();
    } catch (error) {
      setConfirmState(null);
      setNotice({
        type: "error",
        message:
          error.message ||
          (isDelete
            ? "Could not delete the account."
            : "Could not disconnect the account."),
      });
    } finally {
      setBusyAction("");
    }
  };

  if (shellLoading) return null;

  if (!activeCompanyId) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <Plug
          size={28}
          className="mx-auto text-slate-400 dark:text-slate-500"
        />
        <h1 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">
          No active company
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Create or select a company before connecting social accounts.
        </p>
        <Link href="/company" className={`${primaryButton} mt-4`}>
          Go to workspace
        </Link>
      </div>
    );
  }

  if (!canView) {
    if (permissions === null) {
      return (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <Loader2 size={18} className="animate-spin text-blue-600" />
          Checking your permissions...
        </div>
      );
    }

    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <Lock
          size={28}
          className="mx-auto text-slate-400 dark:text-slate-500"
        />
        <h1 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">
          Social accounts are restricted
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Your role does not include permission to view social account
          connections. Ask a company owner or admin for access.
        </p>
      </div>
    );
  }

  const noticeStyles = {
    success:
      "border-green-200 bg-green-50 text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300",
    error:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300",
    info: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300",
  };

  const accountsByPlatform = (platform) =>
    state.accounts.filter((account) => account.platform === platform);

  const telegramConnected = state.telegram?.status === "connected";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Social Accounts
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Connect the channels your company publishes to. Access tokens are
            encrypted on the server and never shown in this interface.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAccounts}
          disabled={state.loading}
          className={secondaryButton}
        >
          <RefreshCw
            size={16}
            className={state.loading ? "animate-spin" : ""}
          />
          {state.loading ? "Refreshing..." : "Refresh status"}
        </button>
      </div>

      {notice && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-sm ${
            noticeStyles[notice.type] || noticeStyles.info
          }`}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="shrink-0 rounded p-0.5 opacity-70 transition hover:opacity-100"
            aria-label="Dismiss message"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {(state.accountsError || state.telegramError) && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" />
          <div className="space-y-1">
            {state.accountsError && <p>{state.accountsError}</p>}
            {state.telegramError && <p>{state.telegramError}</p>}
          </div>
        </div>
      )}

      {state.loading && state.accounts.length === 0 ? (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <Loader2 size={18} className="animate-spin text-blue-600" />
          Loading social account connections...
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {OAUTH_PLATFORMS.map((platform) => {
            const accounts = accountsByPlatform(platform.id);
            const connectedAccounts = accounts.filter(
              (account) => account.status === "connected"
            );
            const needsAttention = accounts.some(
              (account) => getAccountHealth(account).needsAttention
            );
            const isConnectingThis = connectingPlatform === platform.id;

            return (
              <section
                key={platform.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-xl text-white ${platform.tone}`}
                    >
                      <BrandIcon platform={platform.id} />
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        {platform.name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {platform.description}
                      </p>
                    </div>
                  </div>

                  {connectedAccounts.length > 0 ? (
                    <StatusBadge
                      tone={
                        needsAttention
                          ? "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300"
                          : "bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-300"
                      }
                    >
                      {needsAttention ? "Needs attention" : "Connected"}
                    </StatusBadge>
                  ) : accounts.length > 0 ? (
                    <StatusBadge tone="bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                      Reconnect required
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      Not connected
                    </StatusBadge>
                  )}
                </div>

                <div className="mt-4 flex-1 space-y-3">
                  {accounts.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      No {platform.name} account is connected for this company.
                    </div>
                  ) : (
                    accounts.map((account) => {
                      const health = getAccountHealth(account);
                      const actions = getSocialAccountActionVisibility({
                        account,
                        canManage,
                        canConnect,
                        canDisconnect,
                        needsAttention: health.needsAttention,
                      });
                      const refreshBusy =
                        busyAction === `refresh-${account._id}`;
                      const toggleBusy =
                        busyAction === `toggle-${account._id}`;

                      return (
                        <div
                          key={account._id}
                          className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                {account.accountName ||
                                  account.username ||
                                  "Connected account"}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {[
                                  account.username
                                    ? `@${account.username.replace(/^@/, "")}`
                                    : null,
                                  account.accountType,
                                  account.connectedAt
                                    ? `Connected ${formatDate(account.connectedAt)}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ") || "Connection details"}
                              </p>
                            </div>
                            <StatusBadge tone={health.tone}>
                              {health.label}
                            </StatusBadge>
                          </div>

                          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                            {health.detail}
                          </p>

                          {account.lastTokenRefreshAt && (
                            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                              Last token refresh{" "}
                              {formatDate(account.lastTokenRefreshAt, true)}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap gap-2">
                            {actions.showManage && (
                              <button
                                type="button"
                                onClick={() =>
                                  setManageAccount({
                                    account,
                                    accountName: account.accountName || "",
                                    error: "",
                                  })
                                }
                                className={secondaryButton}
                              >
                                <Pencil size={14} />
                                Manage
                              </button>
                            )}

                            {actions.showRefresh && (
                              <button
                                type="button"
                                onClick={() => handleRefreshToken(account)}
                                disabled={refreshBusy}
                                className={secondaryButton}
                              >
                                <RefreshCw
                                  size={14}
                                  className={refreshBusy ? "animate-spin" : ""}
                                />
                                {refreshBusy ? "Refreshing..." : "Refresh token"}
                              </button>
                            )}

                            {actions.showReconnect && (
                              <button
                                type="button"
                                onClick={() => handleConnect(account.platform)}
                                disabled={isConnectingThis}
                                className={secondaryButton}
                              >
                                <Plug size={14} />
                                Reconnect
                              </button>
                            )}

                            {actions.showToggleActive && (
                              <button
                                type="button"
                                onClick={() => handleToggleActive(account)}
                                disabled={toggleBusy}
                                className={secondaryButton}
                              >
                                {toggleBusy ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : account.isActive === false ? (
                                  <ShieldCheck size={14} />
                                ) : (
                                  <Unplug size={14} />
                                )}
                                {account.isActive === false
                                  ? "Activate"
                                  : "Deactivate"}
                              </button>
                            )}

                            {actions.showDisconnect && (
                              <DisconnectAccountButton
                                onClick={() =>
                                  setConfirmState({
                                    type: "account-disconnect",
                                    account,
                                  })
                                }
                                className={dangerButton}
                              />
                            )}

                            {actions.showDelete && (
                              <DeleteAccountButton
                                onClick={() =>
                                  setConfirmState({
                                    type: "account-delete",
                                    account,
                                  })
                                }
                                className={dangerSolidButton}
                                icon={<Trash2 size={14} />}
                              />
                            )}
                          </div>

                          {account.status === "connected" &&
                            !REFRESH_SUPPORTED.has(account.platform) &&
                            health.needsAttention && (
                              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                Token refresh is not supported for{" "}
                                {platform.name}. Reconnect the account to renew
                                access.
                              </p>
                            )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                  {canConnect ? (
                    <button
                      type="button"
                      onClick={() => handleConnect(platform.id)}
                      disabled={isConnectingThis}
                      className={primaryButton}
                    >
                      {isConnectingThis ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Plug size={15} />
                      )}
                      {isConnectingThis
                        ? "Waiting for authorization..."
                        : accounts.length > 0
                          ? `Connect another ${platform.name} account`
                          : `Connect ${platform.name}`}
                    </button>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Your role can view this connection but cannot start a new
                      authorization.
                    </p>
                  )}
                </div>
              </section>
            );
          })}

          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500 text-white">
                  <Send size={21} />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Telegram
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Publishing channel via your connected bot
                  </p>
                </div>
              </div>

              {telegramConnected ? (
                <StatusBadge tone="bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-300">
                  Connected
                </StatusBadge>
              ) : state.telegram?.status === "error" ? (
                <StatusBadge tone="bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
                  Needs attention
                </StatusBadge>
              ) : (
                <StatusBadge tone="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Not connected
                </StatusBadge>
              )}
            </div>

            <div className="mt-4 flex-1">
              {telegramConnected ? (
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {state.telegram.channelTitle ||
                      state.telegram.channelUsername ||
                      "Connected channel"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {[
                      state.telegram.channelUsername
                        ? `@${state.telegram.channelUsername.replace(/^@/, "")}`
                        : null,
                      state.telegram.botUsername
                        ? `Bot @${state.telegram.botUsername.replace(/^@/, "")}`
                        : null,
                      state.telegram.connectedAt
                        ? `Connected ${formatDate(state.telegram.connectedAt)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Telegram connection"}
                  </p>
                  {state.telegram.lastVerifiedAt && (
                    <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                      Last verified{" "}
                      {formatDate(state.telegram.lastVerifiedAt, true)}
                    </p>
                  )}
                  {state.telegram.lastErrorCategory && (
                    <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                      <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                      Last error: {state.telegram.lastErrorCategory}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {canManage && (
                      <button
                        type="button"
                        onClick={handleTelegramTest}
                        disabled={busyAction === "telegram-test"}
                        className={secondaryButton}
                      >
                        {busyAction === "telegram-test" ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <ShieldCheck size={14} />
                        )}
                        Test connection
                      </button>
                    )}
                    {canConnect && (
                      <button
                        type="button"
                        onClick={() =>
                          setTelegramModal({
                            open: true,
                            channel:
                              state.telegram.channelUsername || "",
                            error: "",
                          })
                        }
                        className={secondaryButton}
                      >
                        <Plug size={14} />
                        Reconnect
                      </button>
                    )}
                    {canDisconnect && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            type: "telegram",
                          })
                        }
                        className={dangerButton}
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {state.telegram?.lastErrorCategory
                    ? `The channel could not be reached: ${state.telegram.lastErrorCategory}. Verify the bot is an admin in the channel.`
                    : "No Telegram channel is connected. Connect the bot to the target channel to publish there."}
                </div>
              )}
            </div>

            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              {canConnect || (canDisconnect && state.telegram) ? (
                <div className="flex flex-wrap gap-2">
                  {canConnect && (
                    <button
                      type="button"
                      onClick={() =>
                        setTelegramModal({
                          open: true,
                          channel: state.telegram?.channelUsername || "",
                          error: "",
                        })
                      }
                      className={`${primaryButton} flex-1`}
                    >
                      <Send size={15} />
                      {telegramConnected
                        ? "Change Telegram channel"
                        : "Connect Telegram"}
                    </button>
                  )}
                  {canDisconnect && state.telegram && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({ type: "telegram-delete" })
                      }
                      className={dangerSolidButton}
                    >
                      <Trash2 size={15} />
                      Delete
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Your role can view the Telegram connection but cannot change
                  it.
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Connection security
        </h2>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
          <li className="flex items-start gap-2">
            <CheckCircle2
              size={16}
              className="mt-0.5 shrink-0 text-green-600 dark:text-green-400"
            />
            OAuth authorization uses provider-hosted sign-in and validates the
            state parameter before saving an account.
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2
              size={16}
              className="mt-0.5 shrink-0 text-green-600 dark:text-green-400"
            />
            Access and refresh tokens are encrypted at rest and are never
            exposed to this page or to other members of a different company.
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2
              size={16}
              className="mt-0.5 shrink-0 text-green-600 dark:text-green-400"
            />
            Disconnecting an account removes it from this company. Revoke the
            app from the provider side as well if you want to fully remove
            access.
          </li>
        </ul>
      </div>

      {manageAccount && (
        <Modal
          title="Manage account"
          description={`${PLATFORM_LABELS[manageAccount.account.platform] || "Social"} account settings`}
          onClose={() => setManageAccount(null)}
        >
          <form onSubmit={handleSaveManage} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Display name
              </label>
              <input
                type="text"
                value={manageAccount.accountName}
                onChange={(event) =>
                  setManageAccount((prev) => ({
                    ...prev,
                    accountName: event.target.value,
                    error: "",
                  }))
                }
                className={inputClass}
                placeholder="Account display name"
              />
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Connected platform account ID:{" "}
              <span className="font-mono">
                {manageAccount.account.platformAccountId}
              </span>
            </p>

            {manageAccount.error && (
              <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                {manageAccount.error}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setManageAccount(null)}
                className={secondaryButton}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction === "manage-save"}
                className={primaryButton}
              >
                {busyAction === "manage-save" && (
                  <Loader2 size={15} className="animate-spin" />
                )}
                Save changes
              </button>
            </div>
          </form>
        </Modal>
      )}

      {telegramModal.open && (
        <Modal
          title="Connect Telegram channel"
          description="The bot must be an administrator of the channel you enter."
          onClose={() =>
            setTelegramModal({ open: false, channel: "", error: "" })
          }
        >
          <form onSubmit={handleTelegramConnect} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Channel username or link
              </label>
              <input
                type="text"
                value={telegramModal.channel}
                onChange={(event) =>
                  setTelegramModal((prev) => ({
                    ...prev,
                    channel: event.target.value,
                    error: "",
                  }))
                }
                className={inputClass}
                placeholder="@companychannel or https://t.me/companychannel"
                autoFocus
              />
            </div>

            {telegramModal.error && (
              <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                {telegramModal.error}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  setTelegramModal({ open: false, channel: "", error: "" })
                }
                className={secondaryButton}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction === "telegram-connect"}
                className={primaryButton}
              >
                {busyAction === "telegram-connect" && (
                  <Loader2 size={15} className="animate-spin" />
                )}
                Verify and connect
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirmState && (
        <Modal
          title={
            confirmState.type === "telegram"
              ? "Disconnect Telegram?"
              : confirmState.type === "telegram-delete"
                ? "Delete Telegram connection?"
                : confirmState.type === "account-delete"
                  ? `Delete ${
                      PLATFORM_LABELS[confirmState.account.platform] ||
                      "this account"
                    }?`
                  : `Disconnect ${
                      PLATFORM_LABELS[confirmState.account.platform] ||
                      "this account"
                    }?`
          }
          description={
            confirmState.type === "telegram"
              ? "Scheduled and future posts will no longer publish through Telegram until you reconnect."
              : confirmState.type === "telegram-delete"
                ? "The Telegram connection record will be permanently removed from this company so you can connect a channel from scratch. This does not delete the company, the Telegram channel, or any other company's connections."
                : confirmState.type === "account-delete"
                  ? "The account will be removed from this company's connected accounts and its stored credentials cleared. This does not delete the company or any other company's accounts."
                  : "The account stays in the list, but publishing pauses and its stored credentials are revoked until you reconnect it."
          }
          onClose={() => setConfirmState(null)}
        >
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmState(null)}
              className={secondaryButton}
            >
              {confirmState.type === "account-delete" ||
              confirmState.type === "telegram-delete"
                ? "Cancel"
                : "Keep connected"}
            </button>
            <button
              type="button"
              onClick={runConfirm}
              disabled={Boolean(busyAction)}
              className={dangerSolidButton}
            >
              {busyAction.startsWith("disconnect") ||
              busyAction.startsWith("delete-") ||
              busyAction === "telegram-disconnect" ||
              busyAction === "telegram-delete" ? (
                <Loader2 size={15} className="animate-spin" />
              ) : null}
              {confirmState.type === "account-delete"
                ? "Delete account"
                : confirmState.type === "telegram-delete"
                  ? "Delete connection"
                  : "Disconnect"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
