"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../lib/AuthProvider";
import { useActiveCompany } from "../../lib/useActiveCompany";
import RequireAuth from "../../components/auth/RequireAuth";
import { API_URL, getToken } from "../../lib/auth";
import { fetchSocialManagementAccounts } from "../../lib/socialManagementAccounts.mjs";
import {
  Plus,
  Edit2,
  Trash2,
  Power,
  CheckCircle,
  XCircle,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Calendar,
  User,
  Settings,
  Search,
  Filter,
  MoreVertical,
  ArrowLeft,
} from "lucide-react";

const PLATFORM_COLORS = {
  telegram: "blue",
  facebook: "blue",
  instagram: "pink",
  linkedin: "blue",
  youtube: "red",
  tiktok: "black",
  twitter: "black",
};

const PLATFORM_ICONS = {
  telegram: "📱",
  facebook: "📘",
  instagram: "📷",
  linkedin: "💼",
  youtube: "🎥",
  tiktok: "🎵",
  twitter: "🐦",
};

export default function SocialManagementPage() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    activeCompanyId,
    activeCompany,
    loading: companiesLoading,
    refreshCompanies,
  } = useActiveCompany();

  const [accounts, setAccounts] = useState([]);
  const [telegramConnection, setTelegramConnection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const loadAttemptRef = useRef(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPlatform, setFilterPlatform] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [showMenu, setShowMenu] = useState(null);
  const [notification, setNotification] = useState(null);
  const [actionLoading, setActionLoading] = useState(null);
  
  // Edit modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [editForm, setEditForm] = useState({
    accountName: "",
    isActive: true,
  });

  useEffect(() => {
    if (companiesLoading) {
      loadAttemptRef.current += 1;
      setLoading(true);
      return undefined;
    }

    if (!activeCompanyId) {
      loadAttemptRef.current += 1;
      setAccounts([]);
      setTelegramConnection(null);
      setLoadError("No active company workspace is available. Refresh workspaces and try again.");
      setLoading(false);
      return undefined;
    }

    loadAllAccounts(activeCompanyId);
    return () => {
      loadAttemptRef.current += 1;
    };
  }, [activeCompanyId, companiesLoading]);

  const loadAllAccounts = async (companyId = activeCompanyId) => {
    const attempt = ++loadAttemptRef.current;
    if (!companyId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError("");
    try {
      const token = getToken();
      const result = await fetchSocialManagementAccounts({
        apiUrl: API_URL,
        companyId,
        token,
      });
      if (attempt === loadAttemptRef.current) {
        setAccounts(result.accounts);
        setTelegramConnection(result.telegramConnection);
      }
    } catch (error) {
      console.error("Error loading accounts:", error);
      if (attempt === loadAttemptRef.current) {
        setLoadError(error.message || "Failed to load social accounts. Try again.");
      }
    } finally {
      if (attempt === loadAttemptRef.current) setLoading(false);
    }
  };

  const handleRetryLoading = () => {
    if (activeCompanyId) {
      loadAllAccounts(activeCompanyId);
    } else {
      setLoading(true);
      setLoadError("");
      refreshCompanies();
    }
  };

  const handleToggleActive = async (accountId, currentStatus) => {
    setActionLoading(accountId);
    try {
      const token = getToken();
      const response = await fetch(
        `${API_URL}/social-accounts/${accountId}/toggle-active`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ isActive: !currentStatus }),
        }
      );

      const data = await response.json();

      if (data.success) {
        showNotification(
          "success",
          `Account ${!currentStatus ? "activated" : "deactivated"}`
        );
        loadAllAccounts();
      } else {
        showNotification("error", data.message || "Failed to update status");
      }
    } catch (error) {
      showNotification("error", "Failed to update account status");
    } finally {
      setActionLoading(null);
    }
  };

  const handleEdit = (account) => {
    setEditingAccount(account);
    setEditForm({
      accountName: account.accountName || "",
      isActive: account.isActive !== false,
    });
    setShowEditModal(true);
  };

  const handleSaveEdit = async () => {
    if (!editingAccount) return;

    setActionLoading(editingAccount._id);
    try {
      const token = getToken();
      const response = await fetch(
        `${API_URL}/social-accounts/${editingAccount._id}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(editForm),
        }
      );

      const data = await response.json();

      if (data.success) {
        showNotification("success", "Account updated successfully");
        setShowEditModal(false);
        setEditingAccount(null);
        loadAllAccounts();
      } else {
        showNotification("error", data.message || "Failed to update account");
      }
    } catch (error) {
      showNotification("error", "Failed to update account");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (accountId, accountName) => {
    if (
      !confirm(
        `Are you sure you want to delete ${accountName}? This action cannot be undone.`
      )
    ) {
      return;
    }

    setActionLoading(accountId);
    try {
      const token = getToken();
      const response = await fetch(`${API_URL}/social-accounts/${accountId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();

      if (data.success) {
        showNotification("success", "Account deleted successfully");
        loadAllAccounts();
      } else {
        showNotification("error", data.message || "Failed to delete account");
      }
    } catch (error) {
      showNotification("error", "Failed to delete account");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRefresh = async (accountId) => {
    setActionLoading(accountId);
    try {
      const token = getToken();
      const response = await fetch(
        `${API_URL}/social-accounts/${accountId}/refresh`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const data = await response.json();

      if (data.success) {
        showNotification("success", "Token refreshed successfully");
        loadAllAccounts();
      } else {
        showNotification("error", data.message || "Failed to refresh token");
      }
    } catch (error) {
      showNotification("error", "Failed to refresh token");
    } finally {
      setActionLoading(null);
    }
  };

  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 5000);
  };

  // Combine all accounts (Telegram + OAuth)
  const allAccounts = [
    ...(telegramConnection?.status === "connected"
      ? [
          {
            _id: "telegram",
            platform: "telegram",
            accountName: telegramConnection.channelTitle || "Telegram Channel",
            platformAccountId: telegramConnection.channelUsername || "",
            isActive: true,
            connectedAt: telegramConnection.connectedAt,
            isTelegram: true,
          },
        ]
      : []),
    ...accounts,
  ];

  // Filter accounts
  const filteredAccounts = allAccounts.filter((account) => {
    const matchesSearch =
      account.accountName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      account.platformAccountId?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesPlatform =
      filterPlatform === "all" || account.platform === filterPlatform;
    const matchesStatus =
      filterStatus === "all" ||
      (filterStatus === "active" && account.isActive !== false) ||
      (filterStatus === "inactive" && account.isActive === false);

    return matchesSearch && matchesPlatform && matchesStatus;
  });

  const stats = {
    total: allAccounts.length,
    active: allAccounts.filter((a) => a.isActive !== false).length,
    inactive: allAccounts.filter((a) => a.isActive === false).length,
  };

  if (loading) {
    return (
      <RequireAuth>
        <div className="min-h-screen bg-slate-950 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
            <p className="text-slate-400">Loading accounts...</p>
          </div>
        </div>
      </RequireAuth>
    );
  }

  return (
    <RequireAuth>
      <div className="min-h-screen bg-slate-950 py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <button
              onClick={() => router.push("/")}
              className="inline-flex items-center text-slate-400 hover:text-white mb-4 transition-colors"
            >
              <ArrowLeft size={20} className="mr-2" />
              Back to Dashboard
            </button>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-white mb-2">
                  Social Media Management
                </h1>
                <p className="text-slate-400">
                  Manage your connected social media accounts
                </p>
              </div>
              <button
                onClick={() => router.push("/")}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors flex items-center"
              >
                <Plus size={20} className="mr-2" />
                Add Account
              </button>
            </div>
          </div>

          {/* Notification */}
          {notification && (
            <div
              className={`mb-6 p-4 rounded-lg ${
                notification.type === "success"
                  ? "bg-green-900/20 border border-green-500 text-green-400"
                  : "bg-red-900/20 border border-red-500 text-red-400"
              }`}
            >
              {notification.message}
            </div>
          )}

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-400 text-sm mb-1">Total Accounts</p>
                  <p className="text-3xl font-bold text-white">{stats.total}</p>
                </div>
                <div className="w-12 h-12 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center">
                  <User size={24} className="text-blue-400" />
                </div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-lg p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-400 text-sm mb-1">Active</p>
                  <p className="text-3xl font-bold text-green-400">{stats.active}</p>
                </div>
                <div className="w-12 h-12 rounded-lg bg-green-500/20 border border-green-500/30 flex items-center justify-center">
                  <CheckCircle size={24} className="text-green-400" />
                </div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-lg p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-400 text-sm mb-1">Inactive</p>
                  <p className="text-3xl font-bold text-slate-400">{stats.inactive}</p>
                </div>
                <div className="w-12 h-12 rounded-lg bg-slate-700 border border-slate-600 flex items-center justify-center">
                  <XCircle size={24} className="text-slate-400" />
                </div>
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Search */}
              <div className="relative">
                <Search
                  size={20}
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  placeholder="Search accounts..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Platform Filter */}
              <select
                value={filterPlatform}
                onChange={(e) => setFilterPlatform(e.target.value)}
                className="w-full px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Platforms</option>
                <option value="telegram">Telegram</option>
                <option value="facebook">Facebook</option>
                <option value="instagram">Instagram</option>
                <option value="linkedin">LinkedIn</option>
                <option value="youtube">YouTube</option>
                <option value="tiktok">TikTok</option>
                <option value="twitter">X (Twitter)</option>
              </select>

              {/* Status Filter */}
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {/* Accounts Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
            {loadError && (
              <div className="p-8 text-center" role="alert">
                <AlertCircle size={40} className="mx-auto text-red-400 mb-3" />
                <p className="font-medium text-red-300">Could not load accounts</p>
                <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">{loadError}</p>
                <button
                  type="button"
                  onClick={handleRetryLoading}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                >
                  <RefreshCw size={16} />
                  Retry
                </button>
              </div>
            )}
            {filteredAccounts.length === 0 ? loadError ? null : (
              <div className="p-12 text-center">
                <AlertCircle size={48} className="mx-auto text-slate-600 mb-4" />
                <p className="text-slate-400 mb-4">No accounts found</p>
                <button
                  onClick={() => router.push("/")}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                >
                  Add Your First Account
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-800 border-b border-slate-700">
                    <tr>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        Platform
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        Account
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        Connected
                      </th>
                      <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredAccounts.map((account) => (
                      <tr
                        key={account._id}
                        className="hover:bg-slate-800/50 transition-colors"
                      >
                        {/* Platform */}
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <span className="text-2xl mr-3">
                              {PLATFORM_ICONS[account.platform]}
                            </span>
                            <span className="text-sm font-medium text-white capitalize">
                              {account.platform}
                            </span>
                          </div>
                        </td>

                        {/* Account */}
                        <td className="px-6 py-4">
                          <div className="text-sm text-white font-medium">
                            {account.accountName}
                          </div>
                          {account.platformAccountId && (
                            <div className="text-xs text-slate-500 mt-1">
                              {account.platformAccountId}
                            </div>
                          )}
                        </td>

                        {/* Status */}
                        <td className="px-6 py-4 whitespace-nowrap">
                          {account.isActive !== false ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-400 border border-green-500/30">
                              <CheckCircle size={12} className="mr-1" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-700 text-slate-400 border border-slate-600">
                              <XCircle size={12} className="mr-1" />
                              Inactive
                            </span>
                          )}
                        </td>

                        {/* Connected Date */}
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400">
                          {account.connectedAt
                            ? new Date(account.connectedAt).toLocaleDateString()
                            : "N/A"}
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end space-x-2">
                            {/* Toggle Active */}
                            {!account.isTelegram && (
                              <button
                                onClick={() =>
                                  handleToggleActive(
                                    account._id,
                                    account.isActive !== false
                                  )
                                }
                                disabled={actionLoading === account._id}
                                className={`p-2 rounded-lg transition-colors ${
                                  account.isActive !== false
                                    ? "bg-slate-800 hover:bg-slate-700 text-slate-400"
                                    : "bg-green-500/20 hover:bg-green-500/30 text-green-400"
                                }`}
                                title={
                                  account.isActive !== false
                                    ? "Deactivate"
                                    : "Activate"
                                }
                              >
                                <Power size={16} />
                              </button>
                            )}

                            {/* Edit */}
                            {!account.isTelegram && (
                              <button
                                onClick={() => handleEdit(account)}
                                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 transition-colors"
                                title="Edit"
                              >
                                <Edit2 size={16} />
                              </button>
                            )}

                            {/* Refresh Token */}
                            {!account.isTelegram && account.refreshToken && (
                              <button
                                onClick={() => handleRefresh(account._id)}
                                disabled={actionLoading === account._id}
                                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 transition-colors"
                                title="Refresh Token"
                              >
                                <RefreshCw size={16} />
                              </button>
                            )}

                            {/* Delete */}
                            {!account.isTelegram && (
                              <button
                                onClick={() =>
                                  handleDelete(account._id, account.accountName)
                                }
                                disabled={actionLoading === account._id}
                                className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400 transition-colors"
                                title="Delete"
                              >
                                <Trash2 size={16} />
                              </button>
                            )}

                            {/* Telegram Manage */}
                            {account.isTelegram && (
                              <button
                                onClick={() => router.push("/")}
                                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 transition-colors"
                                title="Manage"
                              >
                                <Settings size={16} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Edit Modal */}
        {showEditModal && editingAccount && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-lg max-w-md w-full p-6">
              <h2 className="text-xl font-semibold text-white mb-6">
                Edit Account
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Account Name
                  </label>
                  <input
                    type="text"
                    value={editForm.accountName}
                    onChange={(e) =>
                      setEditForm({ ...editForm, accountName: e.target.value })
                    }
                    className="w-full px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="isActive"
                    checked={editForm.isActive}
                    onChange={(e) =>
                      setEditForm({ ...editForm, isActive: e.target.checked })
                    }
                    className="w-4 h-4 text-blue-600 bg-slate-800 border-slate-700 rounded focus:ring-blue-500"
                  />
                  <label
                    htmlFor="isActive"
                    className="ml-2 text-sm text-slate-300"
                  >
                    Account is active
                  </label>
                </div>
              </div>

              <div className="flex space-x-3 mt-6">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setEditingAccount(null);
                  }}
                  className="flex-1 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  disabled={actionLoading === editingAccount._id}
                  className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-lg font-medium transition-colors"
                >
                  {actionLoading === editingAccount._id ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </RequireAuth>
  );
}
