"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  History,
  RefreshCw,
  Search,
} from "lucide-react";

import AdminGuard from "../../../components/admin/AdminGuard";
import AdminNav from "../../../components/admin/AdminNav";
import {
  getAdminActivityLogs,
  getAdminCompanies,
} from "../../../lib/adminCompany";
import {
  formatAdminDateTime,
  getOutcomeBadge,
} from "../../../lib/adminFormat";

const OUTCOME_OPTIONS = [
  { value: "", label: "All outcomes" },
  { value: "success", label: "Success" },
  { value: "failure", label: "Failure" },
  { value: "denied", label: "Denied" },
];

function AdminActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
  });
  const [companies, setCompanies] = useState([]);

  const [search, setSearch] = useState("");
  const [outcome, setOutcome] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLogs = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError("");

      try {
        const result = await getAdminActivityLogs({
          page,
          limit: 20,
          search,
          outcome,
          companyId,
          from: from ? `${from}T00:00:00` : "",
          to: to ? `${to}T23:59:59` : "",
        });

        const data = result.data || {};

        setLogs(Array.isArray(data.logs) ? data.logs : []);
        setPagination({
          page: data.page || page,
          limit: data.limit || 20,
          total: data.total || 0,
        });
      } catch (loadError) {
        setError(loadError.message || "Could not load activity logs.");
      } finally {
        setLoading(false);
      }
    },
    [search, outcome, companyId, from, to]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLogs(1);
    }, 300);

    return () => clearTimeout(timer);
  }, [loadLogs]);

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
    loadLogs(1);
  };

  const totalPages = Math.max(
    1,
    Math.ceil((pagination.total || 0) / (pagination.limit || 20))
  );

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <AdminNav />

        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400">
              <History className="h-4 w-4" />
              Global Administration
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Activity Logs
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Administrative actions recorded in the platform audit log.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadLogs(1)}
              className="font-semibold underline"
            >
              Retry
            </button>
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
                  placeholder="Search action or resource..."
                  className="form-input pl-10"
                />
              </div>

              <select
                value={outcome}
                onChange={(event) => setOutcome(event.target.value)}
                className="form-input"
              >
                {OUTCOME_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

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

              <input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                aria-label="From date"
                className="form-input"
              />

              <div className="flex gap-2">
                <input
                  type="date"
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  aria-label="To date"
                  className="form-input"
                />
                <button
                  type="button"
                  onClick={() => loadLogs(1)}
                  disabled={loading}
                  aria-label="Refresh activity logs"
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
              Loading activity logs...
            </div>
          ) : logs.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
              <History className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
              <h3 className="font-semibold text-slate-800 dark:text-white">
                No activity found
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Administrative actions will appear here as they occur.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Timestamp</th>
                      <th className="px-5 py-4 font-semibold">Administrator</th>
                      <th className="px-5 py-4 font-semibold">Action</th>
                      <th className="px-5 py-4 font-semibold">Company</th>
                      <th className="px-5 py-4 font-semibold">Resource</th>
                      <th className="px-5 py-4 font-semibold">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {logs.map((log) => (
                      <tr
                        key={log._id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="whitespace-nowrap px-5 py-4 text-slate-600 dark:text-slate-300">
                          {formatAdminDateTime(log.createdAt)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {log.actorUserId?.name || "System"}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {log.actorUserId?.email || ""}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className="font-mono text-xs text-slate-800 dark:text-slate-200">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {log.companyId?._id ? (
                            <Link
                              href={`/admin/companies/${log.companyId._id}`}
                              className="font-medium text-slate-800 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-400"
                            >
                              {log.companyId.name || "Unnamed company"}
                            </Link>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="text-slate-700 dark:text-slate-300">
                            {log.resourceType || "—"}
                          </div>
                          <div className="mt-0.5 max-w-[180px] truncate font-mono text-xs text-slate-400">
                            {log.resourceId || ""}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getOutcomeBadge(
                              log.outcome
                            )}`}
                          >
                            {log.outcome || "unknown"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Page {pagination.page || 1} of {totalPages} ·{" "}
                  {pagination.total || 0} entries
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loading || (pagination.page || 1) <= 1}
                    onClick={() => loadLogs((pagination.page || 1) - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={loading || (pagination.page || 1) >= totalPages}
                    onClick={() => loadLogs((pagination.page || 1) + 1)}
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

export default function AdminActivityLogsRoute() {
  return (
    <AdminGuard>
      <AdminActivityLogsPage />
    </AdminGuard>
  );
}
