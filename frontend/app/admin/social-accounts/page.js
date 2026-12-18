"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Link2,
  Power,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Unplug,
  X,
} from "lucide-react";

import AdminGuard from "../../../components/admin/AdminGuard";
import AdminNav from "../../../components/admin/AdminNav";
import {
  disconnectAdminSocialAccount,
  deleteAdminSocialAccount,
  getAdminCompanies,
  getAdminSocialAccounts,
  updateAdminSocialAccountStatus,
} from "../../../lib/adminCompany";
import {
  ADMIN_PLATFORM_LABELS,
  ADMIN_PLATFORM_OPTIONS,
  formatAdminDate,
  formatAdminDateTime,
  getHealthBadge,
} from "../../../lib/adminFormat";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "connected", label: "Connected" },
  { value: "expiring_soon", label: "Expiring soon" },
  { value: "expired", label: "Expired" },
  { value: "disconnected", label: "Disconnected" },
  { value: "inactive", label: "Inactive (administrative)" },
  { value: "error", label: "Error" },
  { value: "revoked", label: "Revoked" },
];

const EMPTY_COUNTS = {
  total: 0,
  oauth: 0,
  telegram: 0,
  active: 0,
  inactive: 0,
};

function AdminSocialAccountsPage() {
  const [accounts, setAccounts] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
  });
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [companies, setCompanies] = useState([]);

  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("");
  const [status, setStatus] = useState("");
  const [companyId, setCompanyId] = useState("");

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [disconnectingId, setDisconnectingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);
  const [selectedAccount, setSelectedAccount] = useState(null);

  const loadAccounts = useCallback(
    async (page = 1) => {
      setLoading(true);
      setPageError("");

      try {
        const result = await getAdminSocialAccounts({
          page,
          limit: 20,
          search,
          platform,
          status,
          companyId,
        });

        const data = result.data || {};

        setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
        setCounts({ ...EMPTY_COUNTS, ...(data.counts || {}) });
        setPagination({
          page: data.page || page,
          limit: data.limit || 20,
          total: data.total || 0,
        });
      } catch (error) {
        setPageError(error.message || "Could not load social accounts.");
      } finally {
        setLoading(false);
      }
    },
    [search, platform, status, companyId]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAccounts(1);
    }, 300);

    return () => clearTimeout(timer);
  }, [loadAccounts]);

  useEffect(() => {
    let cancelled = false;

    const loadCompanyOptions = async () => {
      try {
        const result = await getAdminCompanies({ page: 1, limit: 100 });

        if (!cancelled) {
          setCompanies(Array.isArray(result.data) ? result.data : []);
        }
      } catch {
        if (!cancelled) setCompanies([]);
      }
    };

    loadCompanyOptions();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSearch = (event) => {
    event.preventDefault();
    loadAccounts(1);
  };

  const handleDisconnect = async (account) => {
    const confirmed = window.confirm(
      `Disconnect the ${ADMIN_PLATFORM_LABELS[account.platform] || account.platform} account "${account.accountName || account.username || account._id}"? Publishing to this account will stop until the company reconnects it.`
    );

    if (!confirmed) return;

    setDisconnectingId(account._id);
    setActionError("");
    setSuccessMessage("");

    try {
      await disconnectAdminSocialAccount(account._id);
      setSuccessMessage(
        `Account "${account.accountName || account.username || account._id}" disconnected.`
      );
      setSelectedAccount(null);
      await loadAccounts(pagination.page);
    } catch (error) {
      setActionError(error.message || "Could not disconnect the account.");
    } finally {
      setDisconnectingId(null);
    }
  };

  const handleToggleStatus = async (account) => {
    const isTelegram = account.accountKind === "telegram";
    const nextActive = account.isActive === false;
    const actionLabel = nextActive ? "Activate" : "Deactivate";
    const accountLabel =
      account.accountName || account.username || account._id;

    const confirmed = window.confirm(
      `${actionLabel} the ${
        ADMIN_PLATFORM_LABELS[account.platform] || account.platform
      } account "${accountLabel}" for ${
        account.company?.name || "this company"
      }? This only changes the administrative status; the connection and stored credentials are preserved.`
    );

    if (!confirmed) return;

    setStatusUpdatingId(account._id);
    setActionError("");
    setSuccessMessage("");

    try {
      await updateAdminSocialAccountStatus(account._id, {
        accountType: isTelegram ? "telegram" : "oauth",
        isActive: nextActive,
      });
      setSuccessMessage(
        `Account "${accountLabel}" ${nextActive ? "activated" : "deactivated"}.`
      );
      setSelectedAccount(null);
      await loadAccounts(pagination.page);
    } catch (error) {
      setActionError(error.message || "Could not update the account status.");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleDelete = async (account) => {
    const label = account.accountName || account.username || account._id;
    const confirmed = window.confirm(
      `Delete the ${ADMIN_PLATFORM_LABELS[account.platform] || account.platform} account "${label}" from ${account.company?.name || "this company"}? This permanently removes the connection from active account views and clears stored OAuth credentials. The company will need to connect it again to publish.`
    );
    if (!confirmed) return;

    setDeletingId(account._id);
    setActionError("");
    setSuccessMessage("");
    try {
      await deleteAdminSocialAccount(account._id);
      setSuccessMessage(`Account "${label}" deleted.`);
      setSelectedAccount(null);
      await loadAccounts(pagination.page);
    } catch (error) {
      setActionError(error.message || "Could not delete the account.");
    } finally {
      setDeletingId(null);
    }
  };

  const totalPages = Math.max(
    1,
    Math.ceil((pagination.total || 0) / (pagination.limit || 20))
  );

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <AdminNav />

        <div className="mb-6">
          <div className="mb-2 flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400">
            <Link2 className="h-4 w-4" />
            Global Administration
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Social Accounts
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Inspect existing OAuth social accounts and Telegram channel
            connections across all companies. Access tokens, refresh tokens and
            bot credentials are never exposed.
          </p>
        </div>

        <div className="mb-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Total Accounts
            </p>
            <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">
              {counts.total}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {counts.oauth} OAuth · {counts.telegram} Telegram
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Active
            </p>
            <p className="mt-1 text-3xl font-bold text-green-600 dark:text-green-400">
              {counts.active}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Administratively active
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Inactive
            </p>
            <p className="mt-1 text-3xl font-bold text-amber-600 dark:text-amber-400">
              {counts.inactive}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Deactivated by an administrator
            </p>
          </div>
        </div>

        <div className="mb-5 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Telegram channel connections are shown from each company&apos;s
          existing connection record and can be activated or deactivated here
          without changing the connection. Reconnecting or reauthorizing an
          account must be performed by the company owner from the company
          workspace using the existing connection flow.
        </div>

        {pageError && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {pageError}
          </div>
        )}

        {actionError && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError("")}
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {successMessage && (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700 dark:border-green-900 dark:bg-green-950/40 dark:text-green-300">
            {successMessage}
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-5 dark:border-slate-800">
            <form
              onSubmit={handleSearch}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
            >
              <div className="relative lg:col-span-2">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search account name or username..."
                  className="form-input pl-10"
                />
              </div>

              <select
                value={companyId}
                onChange={(event) => setCompanyId(event.target.value)}
                className="form-input"
              >
                <option value="">All companies</option>
                {companies.map((company) => (
                  <option key={company._id} value={company._id}>
                    {company.name}
                  </option>
                ))}
              </select>

              <select
                value={platform}
                onChange={(event) => setPlatform(event.target.value)}
                className="form-input"
              >
                {ADMIN_PLATFORM_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="form-input"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
                >
                  <Search className="h-4 w-4" />
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => loadAccounts(1)}
                  disabled={loading}
                  aria-label="Refresh social accounts"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-3 py-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                  />
                </button>
              </div>
            </form>
          </div>

          {loading ? (
            <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-slate-500">
              <RefreshCw className="h-5 w-5 animate-spin" />
              Loading social accounts...
            </div>
          ) : accounts.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
              <Link2 className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
              <h3 className="font-semibold text-slate-800 dark:text-white">
                No social accounts found
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Try another search or clear the filters.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1120px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Company</th>
                      <th className="px-5 py-4 font-semibold">Platform</th>
                      <th className="px-5 py-4 font-semibold">Account</th>
                      <th className="px-5 py-4 font-semibold">Status</th>
                      <th className="px-5 py-4 font-semibold">Access</th>
                      <th className="px-5 py-4 font-semibold">Health</th>
                      <th className="px-5 py-4 font-semibold">Connected</th>
                      <th className="px-5 py-4 font-semibold">Token expiry</th>
                      <th className="px-5 py-4 text-right font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {accounts.map((account) => {
                      const health = getHealthBadge(account.health?.state);
                      const isTelegram = account.accountKind === "telegram";
                      const isConnected = account.status === "connected";
                      const isDisconnected =
                        account.status === "disconnected";
                      const isActive = account.isActive !== false;

                      return (
                        <tr
                          key={account._id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-5 py-4">
                            {account.company?._id ? (
                              <Link
                                href={`/admin/companies/${account.company._id}`}
                                className="font-semibold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                              >
                                {account.company.name || "Unnamed company"}
                              </Link>
                            ) : (
                              <span className="text-slate-500">Unknown</span>
                            )}
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {account.company?.slug || ""}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-slate-700 dark:text-slate-300">
                            <div>
                              {ADMIN_PLATFORM_LABELS[account.platform] ||
                                account.platform}
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {isTelegram
                                ? "Telegram channel"
                                : "OAuth connection"}
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {account.accountName || account.username || "—"}
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {account.username
                                ? `@${account.username}`
                                : account.accountType || ""}
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {account.status || "unknown"}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                                isActive
                                  ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400"
                                  : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400"
                              }`}
                            >
                              {isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${health.className}`}
                            >
                              {health.label}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                            {formatAdminDate(account.connectedAt)}
                          </td>
                          <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                            {account.tokenExpiresAt
                              ? formatAdminDate(account.tokenExpiresAt)
                              : "—"}
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedAccount(account)}
                                className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
                              >
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(account)}
                                disabled={
                                  !isConnected ||
                                  statusUpdatingId === account._id
                                }
                                title={
                                  isConnected
                                    ? isActive
                                      ? "Deactivate account"
                                      : "Activate account"
                                    : "Only connected accounts can be activated or deactivated"
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                                  isActive
                                    ? "bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
                                    : "bg-green-50 text-green-700 hover:bg-green-100 dark:bg-green-950/50 dark:text-green-300"
                                }`}
                              >
                                {statusUpdatingId === account._id ? (
                                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Power className="h-3.5 w-3.5" />
                                )}
                                {isActive ? "Deactivate" : "Activate"}
                              </button>
                              {!isTelegram && (
                                <button
                                  type="button"
                                  onClick={() => handleDisconnect(account)}
                                  disabled={
                                    isDisconnected ||
                                    disconnectingId === account._id
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-red-950/50 dark:text-red-300"
                                >
                                  {disconnectingId === account._id ? (
                                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Unplug className="h-3.5 w-3.5" />
                                  )}
                                  Disconnect
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDelete(account)}
                                disabled={deletingId === account._id}
                                title="Delete account"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-red-950/50 dark:text-red-300"
                              >
                                {deletingId === account._id ? (
                                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Page {pagination.page || 1} of {totalPages} ·{" "}
                  {pagination.total || 0} accounts
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loading || (pagination.page || 1) <= 1}
                    onClick={() => loadAccounts((pagination.page || 1) - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={loading || (pagination.page || 1) >= totalPages}
                    onClick={() => loadAccounts((pagination.page || 1) + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {selectedAccount && (
        <AccountDetailsModal
          account={selectedAccount}
          onClose={() => setSelectedAccount(null)}
          onDisconnect={handleDisconnect}
          onToggleStatus={handleToggleStatus}
          onDelete={handleDelete}
          disconnecting={disconnectingId === selectedAccount._id}
          deleting={deletingId === selectedAccount._id}
          statusUpdating={statusUpdatingId === selectedAccount._id}
        />
      )}

      <style jsx>{`
        .form-input {
          width: 100%;
          border: 1px solid rgb(226 232 240);
          border-radius: 0.75rem;
          background: white;
          padding: 0.7rem 0.85rem;
          color: rgb(15 23 42);
          font-size: 0.875rem;
          outline: none;
        }

        .form-input:focus {
          border-color: rgb(59 130 246);
          box-shadow: 0 0 0 3px rgb(59 130 246 / 12%);
        }

        :global(.dark) .form-input {
          border-color: rgb(51 65 85);
          background: rgb(15 23 42);
          color: rgb(248 250 252);
        }

        :global(.dark) .form-input::placeholder {
          color: rgb(148 163 184);
        }
      `}</style>
    </main>
  );
}

function AccountDetailsModal({
  account,
  onClose,
  onDisconnect,
  onToggleStatus,
  onDelete,
  disconnecting,
  deleting,
  statusUpdating,
}) {
  const health = getHealthBadge(account.health?.state);
  const isTelegram = account.accountKind === "telegram";
  const isConnected = account.status === "connected";
  const isActive = account.isActive !== false;
  const telegram = account.telegram || {};
  const lastErrorCategory =
    telegram.lastErrorCategory || account.lastErrorCategory || "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close details"
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/50"
      />

      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {account.accountName || account.username || "Social account"}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {ADMIN_PLATFORM_LABELS[account.platform] || account.platform}
              {account.company?.name ? ` · ${account.company.name}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {account.status || "unknown"}
          </span>
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
              isActive
                ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400"
                : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400"
            }`}
          >
            {isActive ? "Active" : "Inactive"}
          </span>
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${health.className}`}
          >
            {health.label}
          </span>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Detail
            label="Account type"
            value={isTelegram ? "Telegram channel" : "OAuth connection"}
          />
          <Detail
            label="Administrative status"
            value={isActive ? "Active" : "Inactive"}
          />
          <Detail
            label="Connected at"
            value={formatAdminDateTime(account.connectedAt)}
          />
          <Detail
            label="Last verified"
            value={formatAdminDateTime(account.lastVerifiedAt)}
          />

          {isTelegram ? (
            <>
              <Detail
                label="Channel ID"
                value={telegram.channelId || account.channelId || "—"}
              />
              <Detail
                label="Channel username"
                value={telegram.channelUsername ? `@${telegram.channelUsername}` : "—"}
              />
              <Detail label="Chat type" value={telegram.chatType || "—"} />
              <Detail
                label="Bot username"
                value={telegram.botUsername ? `@${telegram.botUsername}` : "—"}
              />
            </>
          ) : (
            <>
              <Detail
                label="Username"
                value={account.username ? `@${account.username}` : "—"}
              />
              <Detail
                label="Disconnected at"
                value={formatAdminDateTime(account.disconnectedAt)}
              />
              <Detail
                label="Last token refresh"
                value={formatAdminDateTime(account.lastTokenRefreshAt)}
              />
              <Detail
                label="Token expiry"
                value={formatAdminDateTime(account.tokenExpiresAt)}
              />
            </>
          )}
        </dl>

        {account.lastError && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4" />
              Last error
            </div>
            <p className="mt-1 break-words">
              {account.lastError.message || "Unknown error"}
            </p>
            <p className="mt-1 text-xs">
              {account.lastError.code || ""}{" "}
              {account.lastError.occurredAt
                ? `· ${formatAdminDateTime(account.lastError.occurredAt)}`
                : ""}
            </p>
          </div>
        )}

        {isTelegram && lastErrorCategory && (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4" />
              Last error category
            </div>
            <p className="mt-1 break-words">{lastErrorCategory}</p>
          </div>
        )}

        <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
          Credentials are not exposed through the admin API. Deactivating only
          changes the administrative status; the connection and credentials are
          preserved. Reconnecting or reauthorizing must be performed by the
          company owner from the company workspace.
        </p>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => onToggleStatus(account)}
            disabled={!isConnected || statusUpdating}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 ${
              isActive
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-green-600 hover:bg-green-700"
            }`}
          >
            {statusUpdating ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Power className="h-4 w-4" />
            )}
            {isActive ? "Deactivate account" : "Activate account"}
          </button>
          {!isTelegram && (
            <button
              type="button"
              onClick={() => onDisconnect(account)}
              disabled={disconnecting || account.status === "disconnected"}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {disconnecting ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Unplug className="h-4 w-4" />
              )}
              Disconnect account
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(account)}
            disabled={deleting}
            className="inline-flex items-center gap-2 rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {deleting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Delete account
          </button>
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </dt>
      <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
        {value || "—"}
      </dd>
    </div>
  );
}

export default function AdminSocialAccountsRoute() {
  return (
    <AdminGuard>
      <AdminSocialAccountsPage />
    </AdminGuard>
  );
}
