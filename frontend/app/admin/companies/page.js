"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Search,
  Plus,
  RefreshCw,
  ShieldAlert,
  Users,
  CheckCircle2,
  Ban,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import { useAuth } from "../../../lib/AuthProvider";
import AdminNav from "../../../components/admin/AdminNav";
import {
  getAdminCompanies,
  createAdminCompany,
  updateAdminCompany,
  updateAdminCompanyStatus,
  deleteAdminCompany,
  searchAdminUsers,
} from "../../../lib/adminCompany";

const initialForm = {
  name: "",
  description: "",
  industry: "",
  website: "",
  contactEmail: "",
  ownerUserId: "",
};

const formatDate = (value) => {
  if (!value) return "�";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "�";

  return date.toLocaleDateString();
};

export default function AdminCompaniesPage() {
  const { user, isLoading: authLoading, isAuthenticated } = useAuth();

  const [companies, setCompanies] = useState([]);
  const [metrics, setMetrics] = useState({
    total: 0,
    active: 0,
    suspended: 0,
  });

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);
const [editingCompany, setEditingCompany] = useState(null);
const [form, setForm] = useState(initialForm);
const [creating, setCreating] = useState(false);

  const [ownerSearch, setOwnerSearch] = useState("");
  const [ownerResults, setOwnerResults] = useState([]);
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [searchingOwners, setSearchingOwners] = useState(false);

  const [updatingCompanyId, setUpdatingCompanyId] = useState(null);

  const isAdmin = isAuthenticated && user?.role === "admin";

  const loadCompanies = useCallback(async (page = 1) => {
    setLoading(true);
    setPageError("");

    try {
      const result = await getAdminCompanies({
        page,
        limit: 10,
        search,
        status: statusFilter,
        sort,
        includeCounts: true,
      });

      setCompanies(Array.isArray(result.data) ? result.data : []);

      setPagination(
        result.pagination || {
          page,
          limit: 10,
          total: 0,
          totalPages: 1,
        }
      );

      setMetrics(
        result.metrics || {
          total: 0,
          active: 0,
          suspended: 0,
        }
      );
    } catch (error) {
      setPageError(error.message || "Could not load companies.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sort]);

  useEffect(() => {
    if (authLoading || !isAdmin) return;

    loadCompanies(1);
  }, [authLoading, isAdmin, loadCompanies]);

  useEffect(() => {
    if (!showCreateForm || ownerSearch.trim().length < 2) {
      setOwnerResults([]);
      return;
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
      } catch (error) {
        if (!cancelled) {
          setActionError(error.message || "Could not search users.");
          setOwnerResults([]);
        }
      } finally {
        if (!cancelled) setSearchingOwners(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ownerSearch, showCreateForm]);

  const handleSearch = (event) => {
    event.preventDefault();
    loadCompanies(1);
  };

  const handleCreateCompany = async (event) => {
    event.preventDefault();
    setActionError("");
    setSuccessMessage("");

    if (!form.name.trim()) {
      setActionError("Company name is required.");
      return;
    }

    if (!selectedOwner?._id) {
      setActionError("Please search for and select a company owner.");
      return;
    }

    setCreating(true);

    try {
      await createAdminCompany({
        ...form,
        name: form.name.trim(),
        ownerUserId: selectedOwner._id,
      });

      setSuccessMessage("Company created successfully.");
      setForm(initialForm);
      setOwnerSearch("");
      setOwnerResults([]);
      setSelectedOwner(null);
      setShowCreateForm(false);

      await loadCompanies(1);
    } catch (error) {
      setActionError(error.message || "Could not create company.");
    } finally {
      setCreating(false);
    }
  };

   const handleEditCompany = (company) => {
  setEditingCompany(company);
  setForm({
    name: company.name || "",
    description: company.description || "",
    industry: company.industry || "",
    website: company.website || "",
    contactEmail: company.contactEmail || "",
    ownerUserId: "",
  });

  setActionError("");
  setSuccessMessage("");
  setShowCreateForm(true);
};

const handleUpdateCompany = async (event) => {
  event.preventDefault();

  if (!editingCompany) return;

  setActionError("");
  setSuccessMessage("");

  if (!form.name.trim()) {
    setActionError("Company name is required.");
    return;
  }

  setCreating(true);

  try {
    await updateAdminCompany(editingCompany._id, {
      name: form.name.trim(),
      description: form.description,
      industry: form.industry,
      website: form.website,
      contactEmail: form.contactEmail,
    });

    setSuccessMessage("Company updated successfully.");
    setEditingCompany(null);
    setForm(initialForm);
    setShowCreateForm(false);

    await loadCompanies(pagination.page);
  } catch (error) {
    setActionError(error.message || "Could not update company.");
  } finally {
    setCreating(false);
  }
};

  const handleStatusChange = async (company) => {
    const nextStatus =
      company.status === "active" ? "suspended" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus === "suspended" ? "suspend" : "reactivate"
      } "${company.name}"?`
    );

    if (!confirmed) return;

    setUpdatingCompanyId(company._id);
    setActionError("");
    setSuccessMessage("");

    try {
      await updateAdminCompanyStatus(company._id, nextStatus);

      setSuccessMessage(
        `Company ${nextStatus === "active" ? "reactivated" : "suspended"} successfully.`
      );

      await loadCompanies(pagination.page);
    } catch (error) {
      setActionError(error.message || "Could not update company status.");
    } finally {
      setUpdatingCompanyId(null);
    }
  };

  const handleDeleteCompany = async (company) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${company.name}"? This company will be hidden, but its data will be preserved.`
    );

    if (!confirmed) return;

    setUpdatingCompanyId(company._id);
    setActionError("");
    setSuccessMessage("");

    try {
      await deleteAdminCompany(company._id);

      setSuccessMessage(`Company "${company.name}" deleted successfully.`);
      await loadCompanies(pagination.page);
    } catch (error) {
      setActionError(error.message || "Could not delete company.");
    } finally {
      setUpdatingCompanyId(null);
    }
  };

  const closeCreateForm = () => {
    setShowCreateForm(false);
    setForm(initialForm);
    setOwnerSearch("");
    setOwnerResults([]);
    setSelectedOwner(null);
    setActionError("");
  };

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
          <RefreshCw className="h-5 w-5 animate-spin" />
          Checking authentication...
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <ShieldAlert className="mx-auto mb-4 h-10 w-10 text-amber-500" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Authentication required
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Please log in to continue.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Go to login
          </Link>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <ShieldAlert className="mx-auto mb-4 h-10 w-10 text-red-500" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Access denied
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Global Admin permission is required to manage companies.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-slate-900"
          >
            Back to home
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <AdminNav />

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400">
              <Building2 className="h-4 w-4" />
              Global Administration
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Company Management
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Create, review, and manage companies across the platform.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setActionError("");
              setSuccessMessage("");
              setShowCreateForm(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Create Company
          </button>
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

        <section className="mb-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            title="Total Companies"
            value={metrics.total}
            icon={<Building2 className="h-5 w-5" />}
          />
          <MetricCard
            title="Active Companies"
            value={metrics.active}
            icon={<CheckCircle2 className="h-5 w-5" />}
            iconClass="bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400"
          />
          <MetricCard
            title="Suspended Companies"
            value={metrics.suspended}
            icon={<Ban className="h-5 w-5" />}
            iconClass="bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400"
          />
        </section>

        {showCreateForm && (
          <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                 {editingCompany ? "Edit Company" : "Create New Company"}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Add a company and assign its initial owner.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCreateForm}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close form"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
               onSubmit={editingCompany ? handleUpdateCompany : handleCreateCompany}
  className="space-y-5"
>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Company Name *">
                  <input
                    required
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                    placeholder="Enter company name"
                    className="form-input"
                  />
                </FormField>

                <FormField label="Industry">
                  <input
                    value={form.industry}
                    onChange={(event) =>
                      setForm({ ...form, industry: event.target.value })
                    }
                    placeholder="e.g. Media, Technology"
                    className="form-input"
                  />
                </FormField>

                <FormField label="Website">
                  <input
                    type="url"
                    value={form.website}
                    onChange={(event) =>
                      setForm({ ...form, website: event.target.value })
                    }
                    placeholder="https://example.com"
                    className="form-input"
                  />
                </FormField>

                <FormField label="Contact Email">
                  <input
                    type="email"
                    value={form.contactEmail}
                    onChange={(event) =>
                      setForm({ ...form, contactEmail: event.target.value })
                    }
                    placeholder="company@example.com"
                    className="form-input"
                  />
                </FormField>
              </div>

              <FormField label="Description">
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  placeholder="Briefly describe the company..."
                  className="form-input resize-y"
                />
              </FormField>

              {!editingCompany && (
<div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Search and Select Company Owner *
                </label>

                {selectedOwner ? (
                  <div className="flex items-center justify-between rounded-xl border border-green-200 bg-green-50 p-3 dark:border-green-900 dark:bg-green-950/30">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300">
                        <Users className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {selectedOwner.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {selectedOwner.email}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOwner(null);
                        setOwnerSearch("");
                      }}
                      className="rounded-lg p-2 text-slate-500 hover:bg-white dark:hover:bg-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      value={ownerSearch}
                      onChange={(event) => setOwnerSearch(event.target.value)}
                      placeholder="Search users by name or email..."
                      className="form-input"
                    />

                    {searchingOwners && (
                      <p className="mt-2 text-xs text-slate-500">
                        Searching users...
                      </p>
                    )}

                    {ownerResults.length > 0 && (
                      <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
                        {ownerResults.map((owner) => (
                          <button
                            key={owner._id}
                            type="button"
                            onClick={() => {
                              setSelectedOwner(owner);
                              setOwnerResults([]);
                              setOwnerSearch("");
                            }}
                            className="flex w-full items-center justify-between border-b border-slate-100 p-3 text-left last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                          >
                            <span>
                              <span className="block text-sm font-medium text-slate-900 dark:text-white">
                                {owner.name}
                              </span>
                              <span className="block text-xs text-slate-500 dark:text-slate-400">
                                {owner.email}
                              </span>
                            </span>
                            <span className="text-xs text-blue-600 dark:text-blue-400">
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
                          No eligible users found. Only regular users can be company owners.
                        </p>
                      )}
                  </>
                )}
              </div>
)}

              <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={closeCreateForm}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || (!editingCompany && !selectedOwner)}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creating && <RefreshCw className="h-4 w-4 animate-spin" />}
                  {creating ? (editingCompany ? "Saving..." : "Creating...") : (editingCompany ? "Save Changes" : "Create Company")}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-5 dark:border-slate-800">
            <div className="mb-4">
              <h2 className="font-bold text-slate-900 dark:text-white">
                All Companies
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Search and manage registered companies.
              </p>
            </div>

            <form
              onSubmit={handleSearch}
              className="flex flex-col gap-3 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search company name..."
                  className="form-input pl-10"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="form-input sm:w-44"
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>

              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className="form-input sm:w-40"
                aria-label="Sort companies"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="name_asc">Name A–Z</option>
                <option value="name_desc">Name Z–A</option>
              </select>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
              >
                <Search className="h-4 w-4" />
                Search
              </button>

              <button
                type="button"
                onClick={() => loadCompanies(1)}
                disabled={loading}
                aria-label="Refresh companies"
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-3 py-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </form>
          </div>

          {loading ? (
            <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-slate-500">
              <RefreshCw className="h-5 w-5 animate-spin" />
              Loading companies...
            </div>
          ) : companies.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
              <Building2 className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
              <h3 className="font-semibold text-slate-800 dark:text-white">
                No companies found
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Try another search or create a new company.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Company</th>
                      <th className="px-5 py-4 font-semibold">Owner</th>
                      <th className="px-5 py-4 font-semibold">Industry</th>
                      <th className="px-5 py-4 font-semibold">Members</th>
                      <th className="px-5 py-4 font-semibold">Social</th>
                      <th className="px-5 py-4 font-semibold">Created</th>
                      <th className="px-5 py-4 font-semibold">Status</th>
                      <th className="px-5 py-4 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {companies.map((company) => {
                      const owner =
                        company.ownerUserId ||
                        company.owner ||
                        company.ownerUser ||
                        company.createdBy ||
                        null;

                      const isActive = company.status === "active";

                      return (
                        <tr
                          key={company._id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-5 py-4">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {company.name || "Unnamed company"}
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {company.slug || company._id}
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <div className="text-slate-800 dark:text-slate-200">
                              {owner?.name || "�"}
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {owner?.email || ""}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                            {company.industry || "�"}
                          </td>
                          <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                            {typeof company.memberCount === "number"
                              ? company.memberCount
                              : "—"}
                          </td>
                          <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                            {typeof company.socialAccountCount === "number"
                              ? `${company.connectedSocialAccountCount || 0}/${company.socialAccountCount}`
                              : "—"}
                          </td>
                          <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                            {formatDate(company.createdAt)}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                                isActive
                                  ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400"
                                  : "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400"
                              }`}
                            >
                              {company.status || "unknown"}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Link
                                href={`/admin/companies/${company._id}`}
                                className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                View
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleEditCompany(company)}
                                className="inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStatusChange(company)}
                                disabled={updatingCompanyId === company._id}
                                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                                isActive
                                  ? "bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300"
                                  : "bg-green-50 text-green-700 hover:bg-green-100 dark:bg-green-950/50 dark:text-green-300"
                              }`}
                            >
                              {updatingCompanyId === company._id ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              ) : isActive ? (
                                <Ban className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              {isActive ? "Suspend" : "Reactivate"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCompany(company)}
                                disabled={updatingCompanyId === company._id}
                                className="inline-flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:bg-red-950/50 dark:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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
                  Page {pagination.page || 1} of {Math.max(pagination.totalPages || 1, 1)}
                  {" � "}
                  {pagination.total || 0} companies
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loading || (pagination.page || 1) <= 1}
                    onClick={() => loadCompanies((pagination.page || 1) - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      loading ||
                      (pagination.page || 1) >= (pagination.totalPages || 1)
                    }
                    onClick={() => loadCompanies((pagination.page || 1) + 1)}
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

function MetricCard({ title, value, icon, iconClass = "" }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {title}
        </p>
        <div
          className={`rounded-xl bg-blue-100 p-2.5 text-blue-700 dark:bg-blue-950 dark:text-blue-400 ${iconClass}`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-4 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
        {value ?? 0}
      </p>
    </div>
  );
}

function FormField({ label, children }) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
      </label>
      {children}
    </div>
  );
}
