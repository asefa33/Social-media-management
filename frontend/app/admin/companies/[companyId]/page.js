"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  Building2,
  CheckCircle2,
  History,
  Link2,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Unplug,
  Users,
  X,
} from "lucide-react";

import AdminGuard from "../../../../components/admin/AdminGuard";
import AdminNav from "../../../../components/admin/AdminNav";
import {
  disconnectAdminSocialAccount,
  getAdminCompany,
  getAdminCompanyActivity,
  getAdminCompanySocialAccounts,
  searchAdminUsers,
  updateAdminCompany,
  updateAdminCompanyStatus,
} from "../../../../lib/adminCompany";
import {
  ADMIN_PLATFORM_LABELS,
  formatAdminDate,
  formatAdminDateTime,
  getCompanyStatusBadge,
  getHealthBadge,
  getOutcomeBadge,
} from "../../../../lib/adminFormat";

function CompanyDetailsPage() {
  const params = useParams();
  const companyId = params?.companyId;

  const [company, setCompany] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [telegram, setTelegram] = useState(null);
  const [activity, setActivity] = useState([]);
  const [activityTotal, setActivityTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [disconnectingId, setDisconnectingId] = useState(null);
  const [showOwnerForm, setShowOwnerForm] = useState(false);
  const [ownerSearch, setOwnerSearch] = useState("");
  const [ownerResults, setOwnerResults] = useState([]);
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [searchingOwners, setSearchingOwners] = useState(false);
  const [assigningOwner, setAssigningOwner] = useState(false);

  const loadDetails = useCallback(async () => {
    if (!companyId) return;

    setLoading(true);
    setError("");

    try {
      const [companyResult, socialResult, activityResult] = await Promise.all([
        getAdminCompany(companyId),
        getAdminCompanySocialAccounts(companyId),
        getAdminCompanyActivity(companyId, { page: 1, limit: 10 }),
      ]);

      setCompany(companyResult.data || null);

      const socialData = socialResult.data || {};
      setAccounts(Array.isArray(socialData.accounts) ? socialData.accounts : []);
      setTelegram(socialData.telegram || null);

      const activityData = activityResult.data || {};
      setActivity(Array.isArray(activityData.logs) ? activityData.logs : []);
      setActivityTotal(activityData.total || 0);
    } catch (loadError) {
      setError(loadError.message || "Could not load company details.");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  useEffect(() => {
    if (!showOwnerForm || ownerSearch.trim().length < 2) {
      setOwnerResults([]);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingOwners(true);
      try {
        const result = await searchAdminUsers({
          search: ownerSearch.trim(),
          page: 1,
          limit: 10,
        });
        if (!cancelled) {
          setOwnerResults(Array.isArray(result.data) ? result.data : []);
        }
      } catch (searchError) {
        if (!cancelled) {
          setActionError(searchError.message || "Could not search users.");
          setOwnerResults([]);
        }
      } finally {
        if (!cancelled) setSearchingOwners(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ownerSearch, showOwnerForm]);

  const handleStatusChange = async () => {
    if (!company) return;

    const nextStatus = company.status === "active" ? "suspended" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus === "suspended" ? "suspend" : "reactivate"
      } "${company.name}"?`
    );

    if (!confirmed) return;

    setUpdatingStatus(true);
    setActionError("");
    setSuccessMessage("");

    try {
      await updateAdminCompanyStatus(company._id, nextStatus);
      setSuccessMessage(
        `Company ${nextStatus === "active" ? "reactivated" : "suspended"} successfully.`
      );
      await loadDetails();
    } catch (statusError) {
      setActionError(
        statusError.message || "Could not update company status."
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAssignOwner = async () => {
    if (!company || !selectedOwner?._id || assigningOwner) return;
    const confirmed = window.confirm(
      `Assign ${selectedOwner.name} (${selectedOwner.email}) as the owner of "${company.name}"? The current owner will become a regular member.`
    );
    if (!confirmed) return;

    setAssigningOwner(true);
    setActionError("");
    setSuccessMessage("");
    try {
      await updateAdminCompany(company._id, { ownerUserId: selectedOwner._id });
      setSuccessMessage(`Company owner changed to ${selectedOwner.name}.`);
      setShowOwnerForm(false);
      setOwnerSearch("");
      setOwnerResults([]);
      setSelectedOwner(null);
      await loadDetails();
    } catch (ownerError) {
      setActionError(ownerError.message || "Could not change the company owner.");
    } finally {
      setAssigningOwner(false);
    }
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
      await loadDetails();
    } catch (disconnectError) {
      setActionError(
        disconnectError.message || "Could not disconnect the account."
      );
    } finally {
      setDisconnectingId(null);
    }
  };

  if (loading && !company) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <AdminNav />
          <div className="flex min-h-64 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <RefreshCw className="h-5 w-5 animate-spin" />
            Loading company details...
          </div>
        </div>
      </main>
    );
  }

  if (error && !company) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <AdminNav />
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <p>{error}</p>
            <div className="mt-3 flex gap-3">
              <button
                type="button"
                onClick={loadDetails}
                className="font-semibold underline"
              >
                Retry
              </button>
              <Link
                href="/admin/companies"
                className="font-semibold underline"
              >
                Back to companies
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!company) {
    return null;
  }

  const members = Array.isArray(company.members) ? company.members : [];
  const owner = company.ownerUserId || null;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <AdminNav />

        <Link
          href="/admin/companies"
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          All companies
        </Link>

        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {company.name}
              </h1>
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getCompanyStatusBadge(
                  company.status
                )}`}
              >
                {company.status || "unknown"}
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {company.slug || company._id}
              {company.industry ? ` · ${company.industry}` : ""}
              {company.createdAt
                ? ` · Registered ${formatAdminDate(company.createdAt)}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadDetails}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleStatusChange}
              disabled={updatingStatus}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${
                company.status === "active"
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "bg-green-600 text-white hover:bg-green-700"
              }`}
            >
              {updatingStatus ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : company.status === "active" ? (
                <Ban className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {company.status === "active" ? "Suspend company" : "Reactivate company"}
            </button>
          </div>
        </div>

        {actionError && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {actionError}
          </div>
        )}

        {successMessage && (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700 dark:border-green-900 dark:bg-green-950/40 dark:text-green-300">
            {successMessage}
          </div>
        )}

        <div className="grid gap-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="mb-4 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-bold text-slate-900 dark:text-white">
                Company information
              </h2>
            </div>

            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <Detail label="Owner">
                {owner ? (
                  <>
                    <span className="block font-semibold text-slate-900 dark:text-white">
                      {owner.name}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {owner.email}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowOwnerForm((open) => !open);
                        setOwnerSearch("");
                        setOwnerResults([]);
                        setSelectedOwner(null);
                        setActionError("");
                      }}
                      className="mt-2 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {showOwnerForm ? "Cancel owner change" : "Change owner"}
                    </button>
                  </>
                ) : (
                  "—"
                )}
              </Detail>
              <Detail label="Contact email">
                {company.contactEmail || "—"}
              </Detail>
              <Detail label="Contact phone">
                {company.contactPhone || "—"}
              </Detail>
              <Detail label="Website">
                {company.website ? (
                  <a
                    href={company.website}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {company.website}
                  </a>
                ) : (
                  "—"
                )}
              </Detail>
              <Detail label="Preferred language">
                {company.preferredLanguage || "—"}
              </Detail>
              <Detail label="Members">{members.length}</Detail>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Description
                </dt>
                <dd className="mt-1 whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                  {company.description || "—"}
                </dd>
              </div>
            </dl>

            {showOwnerForm && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/50">
                <label
                  htmlFor="new-company-owner"
                  className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Search for a registered user
                </label>
                {selectedOwner ? (
                  <div className="flex items-center justify-between rounded-lg border border-green-200 bg-green-50 p-3 dark:border-green-900 dark:bg-green-950/30">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {selectedOwner.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {selectedOwner.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedOwner(null)}
                      aria-label="Clear selected owner"
                      className="rounded-lg p-2 text-slate-500 hover:bg-white dark:hover:bg-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="new-company-owner"
                        value={ownerSearch}
                        onChange={(event) => setOwnerSearch(event.target.value)}
                        placeholder="Search by name or email (2+ characters)"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    {searchingOwners && (
                      <p className="mt-2 text-xs text-slate-500">Searching users…</p>
                    )}
                    {ownerResults.length > 0 && (
                      <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                        {ownerResults.map((user) => (
                          <button
                            key={user._id}
                            type="button"
                            onClick={() => setSelectedOwner(user)}
                            className="flex w-full items-center justify-between border-b border-slate-100 p-3 text-left last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                          >
                            <span>
                              <span className="block text-sm font-medium text-slate-900 dark:text-white">
                                {user.name}
                              </span>
                              <span className="block text-xs text-slate-500 dark:text-slate-400">
                                {user.email}
                              </span>
                            </span>
                            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                              Select
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {ownerSearch.trim().length >= 2 &&
                      !searchingOwners &&
                      ownerResults.length === 0 && (
                        <p className="mt-2 text-xs text-slate-500">
                          No eligible registered users found.
                        </p>
                      )}
                  </>
                )}

                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowOwnerForm(false);
                      setSelectedOwner(null);
                      setOwnerSearch("");
                    }}
                    disabled={assigningOwner}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-white disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAssignOwner}
                    disabled={assigningOwner || !selectedOwner?._id || String(selectedOwner?._id) === String(owner?._id)}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {assigningOwner && <RefreshCw className="h-4 w-4 animate-spin" />}
                    {assigningOwner ? "Saving…" : "Save owner change"}
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-bold text-slate-900 dark:text-white">
                Team members
              </h2>
            </div>

            {members.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No team members recorded.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Member</th>
                      <th className="px-5 py-3 font-semibold">Role</th>
                      <th className="px-5 py-3 font-semibold">Status</th>
                      <th className="px-5 py-3 font-semibold">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {members.map((member) => (
                      <tr key={member._id}>
                        <td className="px-5 py-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {member.userId?.name || "Unknown"}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {member.userId?.email || ""}
                          </div>
                        </td>
                        <td className="px-5 py-3 capitalize text-slate-700 dark:text-slate-300">
                          {member.role || "—"}
                        </td>
                        <td className="px-5 py-3 capitalize text-slate-700 dark:text-slate-300">
                          {member.status || "—"}
                        </td>
                        <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                          {formatAdminDate(member.joinedAt || member.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <Link2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-bold text-slate-900 dark:text-white">
                Social accounts
              </h2>
            </div>

            {accounts.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No OAuth social accounts connected for this company.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Platform</th>
                      <th className="px-5 py-3 font-semibold">Account</th>
                      <th className="px-5 py-3 font-semibold">Status</th>
                      <th className="px-5 py-3 font-semibold">Health</th>
                      <th className="px-5 py-3 font-semibold">Connected</th>
                      <th className="px-5 py-3 font-semibold">Expiry</th>
                      <th className="px-5 py-3 text-right font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {accounts.map((account) => {
                      const health = getHealthBadge(account.health?.state);

                      return (
                        <tr key={account._id}>
                          <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                            {ADMIN_PLATFORM_LABELS[account.platform] ||
                              account.platform}
                          </td>
                          <td className="px-5 py-3">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {account.accountName || account.username || "—"}
                            </div>
                            {account.lastError?.message && (
                              <div className="mt-0.5 max-w-[240px] truncate text-xs text-red-600 dark:text-red-400">
                                {account.lastError.message}
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                            {account.status || "unknown"}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${health.className}`}
                            >
                              {health.label}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                            {formatAdminDate(account.connectedAt)}
                          </td>
                          <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                            {account.tokenExpiresAt
                              ? formatAdminDate(account.tokenExpiresAt)
                              : "—"}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDisconnect(account)}
                              disabled={
                                account.status === "disconnected" ||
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
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="mb-2 flex items-center gap-2">
                <Send className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Telegram channel
                </h3>
              </div>

              {telegram ? (
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <Detail label="Channel">
                    {telegram.channelTitle ||
                      telegram.channelUsername ||
                      telegram.channelId ||
                      "—"}
                  </Detail>
                  <Detail label="Status">{telegram.status}</Detail>
                  <Detail label="Connected">
                    {formatAdminDateTime(telegram.connectedAt)}
                  </Detail>
                  <Detail label="Last verified">
                    {formatAdminDateTime(telegram.lastVerifiedAt)}
                  </Detail>
                  {telegram.lastErrorCategory && (
                    <Detail label="Last error category">
                      {telegram.lastErrorCategory}
                    </Detail>
                  )}
                </dl>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No Telegram channel connection recorded for this company.
                </p>
              )}

              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Reconnecting accounts requires the existing OAuth or Telegram
                connection flow from the company workspace. Credentials are
                never exposed to administrators.
              </p>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="font-bold text-slate-900 dark:text-white">
                  Recent activity
                </h2>
              </div>
              <Link
                href="/admin/activity-logs"
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                All activity
              </Link>
            </div>

            {activity.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No administrative activity recorded for this company yet.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {activity.map((log) => (
                  <li
                    key={log._id}
                    className="flex items-start justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {log.action}
                      </p>
                      <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                        {log.actorUserId?.name || "System"}
                        {log.resourceType
                          ? ` · ${log.resourceType}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getOutcomeBadge(
                          log.outcome
                        )}`}
                      >
                        {log.outcome || "unknown"}
                      </span>
                      <span className="whitespace-nowrap text-xs text-slate-400 dark:text-slate-500">
                        {formatAdminDateTime(log.createdAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {activityTotal > activity.length && (
              <div className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Showing the latest {activity.length} of {activityTotal} entries.
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </dt>
      <dd className="mt-1 text-slate-800 dark:text-slate-200">{children || "—"}</dd>
    </div>
  );
}

export default function AdminCompanyDetailsRoute() {
  return (
    <AdminGuard>
      <CompanyDetailsPage />
    </AdminGuard>
  );
}
