"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  History,
  Link2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import AdminGuard from "../../components/admin/AdminGuard";
import AdminNav from "../../components/admin/AdminNav";
import { getAdminOverview } from "../../lib/adminCompany";
import {
  formatAdminDate,
  formatAdminDateTime,
  getCompanyStatusBadge,
  getOutcomeBadge,
} from "../../lib/adminFormat";

function MetricCard({ title, value, hint, icon, accentClass = "" }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {title}
        </p>
        <div
          className={`rounded-xl bg-blue-100 p-2.5 text-blue-700 dark:bg-blue-950 dark:text-blue-400 ${accentClass}`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-4 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
        {value ?? 0}
      </p>
      {hint && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
      )}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        />
      ))}
    </div>
  );
}

function AdminOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getAdminOverview();
      setData(result.data || null);
    } catch (loadError) {
      setError(loadError.message || "Could not load admin overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const companies = data?.companies || { total: 0, active: 0, suspended: 0 };
  const social = data?.socialAccounts || {};
  const telegram = data?.telegram || {};
  const recentCompanies = Array.isArray(data?.recentCompanies)
    ? data.recentCompanies
    : [];
  const recentActivity = Array.isArray(data?.recentActivity)
    ? data.recentActivity
    : [];

  const connectedTotal = Number(data?.connectedAccountsTotal || 0);
  const needsAttention =
    Number(social.expired || 0) +
    Number(social.disconnected || 0) +
    Number(social.error || 0);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <AdminNav />

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400">
              <ShieldCheck className="h-4 w-4" />
              Global Administration
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Platform Overview
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Real-time platform metrics for companies and connected social
              accounts.
            </p>
          </div>

          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadOverview}
              className="font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !data ? (
          <OverviewSkeleton />
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <MetricCard
                title="Total Companies"
                value={companies.total}
                icon={<Building2 className="h-5 w-5" />}
              />
              <MetricCard
                title="Active Companies"
                value={companies.active}
                icon={<CheckCircle2 className="h-5 w-5" />}
                accentClass="bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400"
              />
              <MetricCard
                title="Suspended Companies"
                value={companies.suspended}
                icon={<Ban className="h-5 w-5" />}
                accentClass="bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400"
              />
              <MetricCard
                title="Connected Social Accounts"
                value={connectedTotal}
                hint={`${Number(telegram.connected || 0)} connected Telegram channel(s)`}
                icon={<Link2 className="h-5 w-5" />}
              />
              <MetricCard
                title="Healthy Accounts"
                value={social.healthy}
                hint={`${Number(social.expiringSoon || 0)} expiring within 7 days`}
                icon={<ShieldCheck className="h-5 w-5" />}
                accentClass="bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400"
              />
              <MetricCard
                title="Needs Attention"
                value={needsAttention}
                hint="Disconnected, expired, or errored accounts"
                icon={<ShieldAlert className="h-5 w-5" />}
                accentClass="bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400"
              />
            </section>

            <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <HealthChip label="Expiring soon" value={social.expiringSoon} />
              <HealthChip label="Expired" value={social.expired} />
              <HealthChip label="Disconnected" value={social.disconnected} />
              <HealthChip label="Error / revoked" value={social.error} />
            </section>

            <div className="mt-8 grid gap-6 lg:grid-cols-2">
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <h2 className="font-bold text-slate-900 dark:text-white">
                      Recent Company Registrations
                    </h2>
                  </div>
                  <Link
                    href="/admin/companies"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    All companies
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {recentCompanies.length === 0 ? (
                  <div className="flex min-h-40 flex-col items-center justify-center px-5 text-center">
                    <Building2 className="mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No companies registered yet.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentCompanies.map((company) => (
                      <li key={company._id}>
                        <Link
                          href={`/admin/companies/${company._id}`}
                          className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                              {company.name || "Unnamed company"}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {company.slug || company._id} ·{" "}
                              {company.ownerUserId?.email || "No owner"}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getCompanyStatusBadge(
                                company.status
                              )}`}
                            >
                              {company.status || "unknown"}
                            </span>
                            <span className="text-xs text-slate-400 dark:text-slate-500">
                              {formatAdminDate(company.createdAt)}
                            </span>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <h2 className="font-bold text-slate-900 dark:text-white">
                      Recent Administrative Activity
                    </h2>
                  </div>
                  <Link
                    href="/admin/activity-logs"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    View all
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {recentActivity.length === 0 ? (
                  <div className="flex min-h-40 flex-col items-center justify-center px-5 text-center">
                    <Activity className="mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No administrative activity recorded yet.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentActivity.map((log) => (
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
                            {log.companyId?.name
                              ? ` · ${log.companyId.name}`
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
              </section>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function HealthChip({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
        {value ?? 0}
      </p>
    </div>
  );
}

export default function AdminOverviewRoute() {
  return (
    <AdminGuard>
      <AdminOverviewPage />
    </AdminGuard>
  );
}
