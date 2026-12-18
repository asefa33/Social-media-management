"use client";

import { useState, useEffect } from "react";
import React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../lib/AuthProvider";
import { useActiveCompany } from "../lib/useActiveCompany";
import { useTheme } from "./ThemeProvider";
import RequireAuth from "../components/auth/RequireAuth";
import NotificationDropdown from "../components/NotificationDropdown";
import { API_URL, getToken } from "../lib/auth";
import {
  getTelegramStatus,
  connectTelegram,
  testTelegramConnection,
  disconnectTelegram,
  getPostStats,
  getPosts,
} from "../lib/company";
import { mapDashboardStats } from "../lib/postManagement";

import {
  LayoutDashboard,
  Sparkles,
  Calendar,
  CheckCircle,
  Send,
  Image as ImageIcon,
  Link2,
  BarChart3,
  Users,
  Settings,
  Menu,
  X,
  Bell,
  Search,
  ChevronDown,
  ChevronRight,
  Plus,
  Building2,
  User,
  LogOut,
  Clock,
  TrendingUp,
  Activity,
  Briefcase,
  FileText,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  Video,
  Share2,
  Hash,
  Moon,
  Sun,
} from "lucide-react";

// Navigation structure
const navigationGroups = [
  {
    title: "Overview",
    items: [
      { name: "Dashboard", icon: LayoutDashboard, path: "/" },
    ],
  },
  {
    title: "Content Management",
    items: [
      { name: "AI Content Studio", icon: Sparkles, path: "/ai-generator" },
      { name: "Multi-Platform Publishing", icon: Send, path: "/publish-post" },
      { name: "Content Calendar", icon: Calendar, path: "/content-history" },
      { name: "Approval Center", icon: CheckCircle, path: "/pending-approvals" },
      { name: "Publishing", icon: Send, path: "/published-posts" },
      { name: "Media Library", icon: ImageIcon, path: "/media-library" },
    ],
  },
  {
    title: "Social Management",
    items: [
      { name: "Social Accounts", icon: Link2, path: "/social-management" },
      { name: "Analytics", icon: BarChart3, path: "/analytics" },
    ],
  },
  {
  title: "Administration",
  items: [
    { name: "Team & Permissions", icon: Users, path: "/company/members" },
    { name: "Company Management", icon: Building2, path: "/admin/companies", adminOnly: true },
    { name: "Settings", icon: Settings, path: "/settings" },
  ],
},
];

export default function DashboardPage() {
  const router = useRouter();
  const { logout, user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isAdmin = user?.role === "admin";

  // Company context
  const {
    activeCompany,
    activeCompanyId,
    setActiveCompany,
    companies,
    loading: companiesLoading,
    error: companiesError,
    refreshCompanies,
  } = useActiveCompany();

  // UI State
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [workspaceSwitcherOpen, setWorkspaceSwitcherOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Dashboard Stats
  const [stats, setStats] = useState({
    socialAccounts: 0,
    publishedPosts: 0,
    scheduledPosts: 0,
    pendingApprovals: 0,
    totalPosts: 0,
    draftPosts: 0,
  });
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState("");

  // Telegram Status
  const [telegramStatus, setTelegramStatus] = useState({
    loading: true,
    connected: false,
    channelTitle: "",
    channelUsername: "",
    botUsername: "",
  });

  // Telegram Actions
  const [telegramAction, setTelegramAction] = useState({
    loading: false,
    error: "",
    success: "",
  });
  const [telegramChannelInput, setTelegramChannelInput] = useState("");
  const [showTelegramConnect, setShowTelegramConnect] = useState(false);

  // OAuth Social Accounts
  const [socialAccounts, setSocialAccounts] = useState([]);
  const [socialAccountsLoading, setSocialAccountsLoading] = useState(true);
  const [showSocialModal, setShowSocialModal] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState(null);
  const [socialAction, setSocialAction] = useState({
    loading: false,
    error: "",
    success: "",
  });

  // Recent Activity
  const [recentPosts, setRecentPosts] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);

  // Load dashboard stats scoped to the active company
  useEffect(() => {
    let cancelled = false;

    const loadStats = async () => {
      if (!activeCompanyId) {
        setStats(mapDashboardStats(null, false));
        setRecentPosts([]);
        setStatsLoading(false);
        setRecentLoading(false);
        return;
      }

      setStatsLoading(true);
      setStatsError("");

      try {
        const [statsData, postsData] = await Promise.all([
          getPostStats(activeCompanyId),
          getPosts(activeCompanyId, { limit: 5, sort: "newest" }),
        ]);

        if (cancelled) return;

        setStats(mapDashboardStats(statsData, telegramStatus.connected));
        setRecentPosts(Array.isArray(postsData?.posts) ? postsData.posts : []);
      } catch (error) {
        console.error("Failed to load stats:", error);
        if (!cancelled) {
          setStatsError(error.message || "Failed to load dashboard stats");
        }
      } finally {
        if (!cancelled) {
          setStatsLoading(false);
          setRecentLoading(false);
        }
      }
    };

    loadStats();

    return () => {
      cancelled = true;
    };
  }, [activeCompanyId, telegramStatus.connected]);

  // Load Telegram status
  useEffect(() => {
    let cancelled = false;

    const loadTelegramStatus = async () => {
      if (!activeCompanyId) {
        setTelegramStatus({ loading: false, connected: false });
        return;
      }

      setTelegramStatus((prev) => ({ ...prev, loading: true }));

      try {
        const data = await getTelegramStatus(activeCompanyId);
        const connection = data?.connection || {};

        if (!cancelled) {
          setTelegramStatus({
            loading: false,
            connected: connection.connected || false,
            channelTitle: connection.channelTitle || "",
            channelUsername: connection.channelUsername || "",
            botUsername: connection.botUsername || "",
          });
        }
      } catch (error) {
        if (!cancelled) {
          setTelegramStatus({ loading: false, connected: false });
        }
      }
    };

    loadTelegramStatus();

    return () => {
      cancelled = true;
    };
  }, [activeCompanyId]);

  // Load OAuth social accounts
  useEffect(() => {
    let cancelled = false;

    const loadSocialAccounts = async () => {
      if (!activeCompanyId) {
        setSocialAccounts([]);
        setSocialAccountsLoading(false);
        return;
      }

      setSocialAccountsLoading(true);

      try {
        const token = getToken();
        const response = await fetch(
          `${API_URL}/social-accounts?companyId=${activeCompanyId}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.message || "Failed to load accounts");
        }

        const data = await response.json();

        if (!cancelled && data.success) {
          setSocialAccounts(data.accounts || []);
        }
      } catch (error) {
        console.error("Failed to load social accounts:", error);
        if (!cancelled) {
          setSocialAccounts([]);
        }
      } finally {
        if (!cancelled) {
          setSocialAccountsLoading(false);
        }
      }
    };

    loadSocialAccounts();

    return () => {
      cancelled = true;
    };
  }, [activeCompanyId]);

  // Handle Telegram Connect
  const handleTelegramConnect = async () => {
    if (!activeCompanyId || !telegramChannelInput.trim()) {
      setTelegramAction({
        loading: false,
        error: "Please enter a channel",
        success: "",
      });
      return;
    }

    setTelegramAction({ loading: true, error: "", success: "" });

    try {
      await connectTelegram(activeCompanyId, telegramChannelInput.trim());
      const data = await getTelegramStatus(activeCompanyId);
      const connection = data?.connection || {};

      setTelegramStatus({
        loading: false,
        connected: connection.connected || false,
        channelTitle: connection.channelTitle || "",
        channelUsername: connection.channelUsername || "",
        botUsername: connection.botUsername || "",
      });

      setTelegramAction({
        loading: false,
        error: "",
        success: "Telegram connected successfully",
      });
      setShowTelegramConnect(false);
      setTelegramChannelInput("");
    } catch (error) {
      setTelegramAction({
        loading: false,
        error: error.message || "Failed to connect",
        success: "",
      });
    }
  };

  // Handle Telegram Test
  const handleTelegramTest = async () => {
    if (!activeCompanyId) return;

    setTelegramAction({ loading: true, error: "", success: "" });

    try {
      await testTelegramConnection(activeCompanyId);
      setTelegramAction({
        loading: false,
        error: "",
        success: "Test message sent successfully",
      });
    } catch (error) {
      setTelegramAction({
        loading: false,
        error: error.message || "Test failed",
        success: "",
      });
    }
  };

  // Handle Telegram Disconnect
  const handleTelegramDisconnect = async () => {
    if (!activeCompanyId) return;
    if (!confirm("Disconnect Telegram channel?")) return;

    setTelegramAction({ loading: true, error: "", success: "" });

    try {
      await disconnectTelegram(activeCompanyId);
      setTelegramStatus({
        loading: false,
        connected: false,
        channelTitle: "",
        channelUsername: "",
        botUsername: "",
      });
      setTelegramAction({
        loading: false,
        error: "",
        success: "Telegram disconnected",
      });
    } catch (error) {
      setTelegramAction({
        loading: false,
        error: error.message || "Failed to disconnect",
        success: "",
      });
    }
  };

  // Handle OAuth Platform Connection
  const handleOAuthConnect = async (platform, accountIdentifier = "") => {
    if (!activeCompanyId) return;

    setSocialAction({ loading: true, error: "", success: "" });

    try {
      const token = getToken();

      // Build request body with companyId and optional account identifier
      const requestBody = {
        companyId: activeCompanyId,
        ...(accountIdentifier && { accountIdentifier }),
      };

      const response = await fetch(
        `${API_URL}/social-accounts/${platform}/auth-url`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
        }
      );

      const data = await response.json();

      if (!data.success || !data.authUrl) {
        throw new Error(data.message || "Failed to get authorization URL");
      }

      // Open OAuth popup
      const width = 600;
      const height = 700;
      const left = window.screen.width / 2 - width / 2;
      const top = window.screen.height / 2 - height / 2;

      const popup = window.open(
        data.authUrl,
        "oauth",
        `width=${width},height=${height},left=${left},top=${top}`
      );

      if (!popup) {
        throw new Error("Popup blocked. Please allow popups for this site.");
      }

      // Poll for popup closure and listen for message
      const checkPopup = setInterval(() => {
        if (popup.closed) {
          clearInterval(checkPopup);
          setSocialAction({ loading: false, error: "", success: "" });
        }
      }, 500);

      // Listen for OAuth result
      const handleMessage = (event) => {
        if (event.data.type === "oauth-success") {
          clearInterval(checkPopup);
          window.removeEventListener("message", handleMessage);

          setSocialAction({
            loading: false,
            error: "",
            success: `${event.data.platform} connected successfully!`,
          });

          // Reload social accounts
          loadSocialAccountsAfterConnect();

          // Close modal after 2 seconds
          setTimeout(() => {
            setShowSocialModal(false);
            setSocialAction({ loading: false, error: "", success: "" });
          }, 2000);
        } else if (event.data.type === "oauth-error") {
          clearInterval(checkPopup);
          window.removeEventListener("message", handleMessage);

          setSocialAction({
            loading: false,
            error: event.data.message || "Connection failed",
            success: "",
          });
        }
      };

      window.addEventListener("message", handleMessage);
    } catch (error) {
      setSocialAction({
        loading: false,
        error: error.message || "Failed to connect",
        success: "",
      });
    }
  };

  // Reload social accounts after connection
  const loadSocialAccountsAfterConnect = async () => {
    try {
      const token = getToken();
      const response = await fetch(
        `${API_URL}/social-accounts?companyId=${activeCompanyId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setSocialAccounts(data.accounts || []);
        }
      }
    } catch (error) {
      console.error("Failed to reload accounts:", error);
    }
  };

  // Handle OAuth Platform Disconnect
  const handleOAuthDisconnect = async (accountId, platform) => {
    if (!confirm(`Disconnect ${platform}? This action cannot be undone.`)) {
      return;
    }

    setSocialAction({ loading: true, error: "", success: "" });

    try {
      const token = getToken();
      const response = await fetch(`${API_URL}/social-accounts/${accountId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.message || "Failed to disconnect");
      }

      setSocialAction({
        loading: false,
        error: "",
        success: `${platform} disconnected`,
      });

      // Reload accounts
      loadSocialAccountsAfterConnect();

      // Close modal after 1 second
      setTimeout(() => {
        setShowSocialModal(false);
        setSocialAction({ loading: false, error: "", success: "" });
      }, 1000);
    } catch (error) {
      setSocialAction({
        loading: false,
        error: error.message || "Failed to disconnect",
        success: "",
      });
    }
  };

  const handleLogout = () => {
    logout();
  };

  const handleNavigation = (path) => {
    // Check if the route exists
    const existingRoutes = [
      "/",
      "/ai-generator",
      "/content-history",
      "/pending-approvals",
      "/published-posts",
      "/media-library",
      "/profile",
      "/analytics",
      "/company/members",
      "/settings",
      "/security",
      "/reports",
      "/social-management",
      "/admin/companies",
    ];

    if (existingRoutes.includes(path)) {
      router.push(path);
    } else {
      // Routes not yet implemented - stay on dashboard
      console.log(`Route ${path} not yet implemented`);
    }
  };

  // Helper: Check if platform is connected
  // Helper: Check if platform has an active connection
const isPlatformConnected = (platformId) => {
  return socialAccounts.some((account) => {
    if (account.platform !== platformId) return false;

    const isStatusConnected = account.status === "connected";
    const isActive = account.isActive !== false;

    const isTokenValid =
      !account.tokenExpiresAt ||
      new Date(account.tokenExpiresAt).getTime() > Date.now();

    return isStatusConnected && isActive && isTokenValid;
  });
};
  // Helper: Get account for platform
  const getAccountForPlatform = (platformId) => {
    return socialAccounts.find((account) => account.platform === platformId);
  };

  // Platform cards data
  const platformCards = [
    {
      name: "Telegram",
      id: "telegram",
      icon: MessageSquare,
      color: "blue",
      status: telegramStatus.connected ? "connected" : "not_connected",
      loading: telegramStatus.loading,
      canConnect: true,
      type: "telegram",
    },
    {
      name: "Facebook",
      id: "facebook",
      icon: Share2,
      color: "blue",
      status: isPlatformConnected("facebook") ? "connected" : "not_connected",
      loading: socialAccountsLoading,
      canConnect: true,
      type: "oauth",
    },
    {
      name: "Instagram",
      id: "instagram",
      icon: ImageIcon,
      color: "pink",
      status: isPlatformConnected("instagram") ? "connected" : "not_connected",
      loading: socialAccountsLoading,
      canConnect: true,
      type: "oauth",
    },
    {
      name: "LinkedIn",
      id: "linkedin",
      icon: Briefcase,
      color: "blue",
      status: isPlatformConnected("linkedin") ? "connected" : "not_connected",
      loading: socialAccountsLoading,
      canConnect: true,
      type: "oauth",
    },
    {
      name: "YouTube",
      id: "youtube",
      icon: Video,
      color: "red",
      status: isPlatformConnected("youtube") ? "connected" : "not_connected",
      loading: socialAccountsLoading,
      canConnect: true,
      type: "oauth",
    },
    {
      name: "TikTok",
      id: "tiktok",
      icon: Video,
      color: "black",
      status: isPlatformConnected("tiktok") ? "connected" : "not_connected",
      loading: socialAccountsLoading,
      canConnect: true,
      type: "oauth",
    },
    {
      name: "X (Twitter)",
      id: "twitter",
      icon: Hash,
      color: "black",
      status: isPlatformConnected("twitter") ? "connected" : "not_connected",
      loading: socialAccountsLoading,
      canConnect: true,
      type: "oauth",
    },
  ];

 return (
  <RequireAuth>
    <div
      className={`dashboard-root flex h-screen ${
        theme === "dark"
          ? "bg-slate-950 text-slate-100"
          : "bg-slate-100 text-slate-900"
      }`}
    >
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-64 transform bg-slate-900 border-r border-slate-800 transition-transform duration-300 lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"
            }`}
        >
          {/* Logo */}
          <div className="flex items-center justify-between h-16 px-6 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                <Sparkles size={18} className="text-white" />
              </div>
              <span className="text-lg font-semibold text-white">Social AI</span>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1 rounded-lg hover:bg-slate-800 text-slate-400"
            >
              <X size={20} />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-6 space-y-6 overflow-y-auto">
            {navigationGroups.map((group) => (
              <div key={group.title}>
                <h3 className="px-3 mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  {group.title}
                </h3>
                <ul className="space-y-1">
                  {group.items
  .filter((item) => !item.adminOnly || isAdmin)
  .map((item) => {
                    const Icon = item.icon;
                    const isActive = item.path === "/";
                    return (
                      <li key={item.name}>
                        <button
                          onClick={() => handleNavigation(item.path)}
                          className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${isActive
                            ? "bg-slate-800 text-white"
                            : "text-slate-400 hover:text-white hover:bg-slate-800/50"
                            }`}
                        >
                          <Icon size={18} />
                          <span>{item.name}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        {/* Main Content */}
        <div className="flex-1 flex flex-col lg:ml-64">
          {/* Top Navigation */}
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-800/80 bg-slate-900/95 px-4 backdrop-blur sm:px-6">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-lg hover:bg-slate-800 text-slate-400"
              >
                <Menu size={20} />
              </button>

              {/* Workspace Switcher */}
              <div className="relative">
                <button
                  onClick={() => setWorkspaceSwitcherOpen(!workspaceSwitcherOpen)}
                  className="flex max-w-[min(70vw,20rem)] items-center space-x-3 rounded-xl border border-slate-700/80 bg-slate-800/80 px-3 py-2 transition-colors hover:bg-slate-700 sm:px-4"
                >
                  <Building2 size={18} className="text-blue-400" />
                  <div className="text-left">
                    <div className="text-xs text-slate-400">Workspace</div>
                    <div className="text-sm font-medium text-white">
                      {activeCompany?.name || (companiesLoading ? "Loading workspace…" : "No active workspace")}
                    </div>
                  </div>
                  <ChevronDown size={16} className="text-slate-400" />
                </button>

                {/* Workspace Dropdown */}
                {workspaceSwitcherOpen && (
                  <div className="absolute left-0 top-full z-50 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-slate-700 bg-slate-800 shadow-2xl shadow-black/30">
                    <div className="p-2">
                      <div className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase">
                        My Company
                      </div>
                      {companiesLoading ? (
                        <div className="px-3 py-4 text-sm text-slate-400">
                          Loading companies...
                        </div>
                      ) : companies.some((company) => company.companyStatus === "active") ? (
                        companies.filter((company) => company.companyStatus === "active").map((company) => (
                          <button
                            key={company.companyId}
                            onClick={() => {
                              setActiveCompany(company.companyId);
                              setWorkspaceSwitcherOpen(false);
                            }}
                            className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-left transition-colors ${activeCompanyId === company.companyId
                              ? "bg-slate-700 text-white"
                              : "text-slate-300 hover:bg-slate-700/50"
                              }`}
                          >
                            <Building2 size={16} />
                            <span className="text-sm">{company.name}</span>
                          </button>
                        ))
                      ) : (
                        <div className="px-3 py-4 text-sm text-slate-400">
                          No active company workspaces are available.
                        </div>
                      )}
                    </div>

                    <div className="border-t border-slate-700 p-2">
                      <div className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase">
                        My Personal Brand
                      </div>
                      <div className="px-3 py-2 rounded-lg bg-slate-900/50 border border-slate-700/50">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm text-slate-400">Personal Brand</span>
                          <span className="px-2 py-0.5 text-xs bg-amber-500/20 text-amber-400 rounded-full border border-amber-500/30">
                            Coming Soon
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          Personal brand workspace will be available in a future update
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right side - User Menu */}
            <div className="flex items-center space-x-3">
              {/* Notification Bell */}
              <NotificationDropdown />

              {/* Theme Toggle */}
              <button
  onClick={toggleTheme}
  className={`p-2 rounded-lg transition-colors ${
    theme === "dark"
      ? "text-slate-400 hover:bg-slate-800 hover:text-white"
      : "text-slate-600 hover:bg-slate-200 hover:text-slate-900"
  }`}
  title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
  aria-label="Toggle dark mode"
>
  {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
</button>

              {/* User Menu */}

              {/* User Menu */}
              <div className="relative">
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center space-x-2 px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  {user?.avatar ? (
                    <img
                      src={user.avatar.startsWith('http')
                        ? user.avatar
                       : `${API_URL.replace(/\/api$/, "")}${user.avatar}`}
                      alt={user.name}
                      className="w-8 h-8 rounded-full object-cover ring-2 ring-slate-700"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '';
                        e.target.style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
                      <User size={16} className="text-white" />
                    </div>
                  )}
                  <span className="text-sm font-medium text-white">
                    {user?.name || user?.email || "User"}
                  </span>
                  <ChevronDown size={16} className="text-slate-400" />
                </button>

                {userMenuOpen && (
                  <div className="absolute top-full right-0 mt-2 w-56 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-50">
                    <div className="p-2">
                      {/* Profile */}
                      <button
                        onClick={() => {
                          router.push("/profile");
                          setUserMenuOpen(false);
                        }}
                        className="w-full flex items-center space-x-2 px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-700 transition-colors"
                      >
                        <User size={16} />
                        <span>Profile Settings</span>
                      </button>

                      <div className="my-1 border-t border-slate-700" />

                      {/* Logout */}
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center space-x-2 px-3 py-2 rounded-lg text-sm text-red-400 hover:bg-slate-700 transition-colors"
                      >
                        <LogOut size={16} />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Page Content */}
          <main className="flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900/80 via-slate-950 to-slate-950 p-4 sm:p-6 lg:p-8">
            <div className="mx-auto w-full max-w-7xl">
            {/* Welcome Header */}
            <div className="mb-8 flex flex-col gap-4 rounded-3xl border border-slate-800 bg-slate-900/55 p-5 shadow-xl shadow-black/10 sm:p-7 md:flex-row md:items-end md:justify-between">
              <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">Asefa Media AI · Overview</p>
              <h1 className="mb-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Welcome back, {user?.name?.split(" ")[0] || "Admin"}
              </h1>
              <p className="text-sm text-slate-400 sm:text-base">
                Here&apos;s what&apos;s happening with your social media today.
              </p>
              </div>
              {activeCompany && <div className="flex items-center gap-2 self-start rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-300 md:self-auto"><Building2 size={16} className="text-blue-300" /><span className="max-w-56 truncate">{activeCompany.name}</span></div>}
            </div>

            {companiesLoading ? (
              <div className="flex min-h-64 flex-col items-center justify-center rounded-3xl border border-slate-800 bg-slate-900/60 text-slate-400" role="status">
                <Loader2 className="mb-3 animate-spin text-blue-400" size={28} />
                <p className="font-medium text-slate-200">Loading your workspaces</p>
                <p className="mt-1 text-sm">Preparing your dashboard…</p>
              </div>
            ) : !activeCompanyId ? (
              <div className="flex min-h-72 flex-col items-center justify-center rounded-3xl border border-dashed border-slate-700 bg-slate-900/50 px-6 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-300"><Building2 size={26} /></div>
                <h2 className="text-lg font-semibold text-white">No active workspace</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">
                  {companiesError || "You do not have an active company workspace yet. Ask a company administrator to restore access or invite you to an active company."}
                </p>
                {companiesError && <button type="button" onClick={refreshCompanies} className="mt-5 rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800">Try again</button>}
              </div>
            ) : (
            <>

            {/* Stats Grid */}
            <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Total Posts"
                value={stats.totalPosts}
                icon={FileText}
                color="blue"
                loading={statsLoading}
                subtitle="All time"
              />
              <StatCard
                title="Published Posts"
                value={stats.publishedPosts}
                icon={CheckCircle2}
                color="green"
                loading={statsLoading}
                subtitle="Live content"
              />
              <StatCard
                title="Scheduled Posts"
                value={stats.scheduledPosts}
                icon={Clock}
                color="purple"
                loading={statsLoading}
                subtitle="Queued"
              />
              <StatCard
                title="Pending Approvals"
                value={stats.pendingApprovals}
                icon={AlertCircle}
                color="amber"
                loading={statsLoading}
                subtitle="Needs review"
              />
            </div>

            {/* Error State */}
            {statsError && (
              <div className="mb-6 flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300" role="alert">
                <div className="flex items-center space-x-2">
                  <AlertCircle size={16} />
                  <span>{statsError}</span>
                </div>
              </div>
            )}

            {/* Quick Actions */}
            <div className="mb-8">
              <div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Get things done</p><h2 className="mt-1 text-xl font-semibold text-white">Quick Actions</h2></div></div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                <QuickActionCard
                  title="AI Content Studio"
                  description="Generate content with AI"
                  icon={Sparkles}
                  onClick={() => router.push("/ai-generator")}
                />
                <QuickActionCard
                  title="View All Posts"
                  description="Manage your content"
                  icon={FileText}
                  onClick={() => router.push("/content-history")}
                />
                <QuickActionCard
                  title="Pending Approvals"
                  description="Review waiting posts"
                  icon={CheckCircle}
                  onClick={() => router.push("/pending-approvals")}
                  badge={stats.pendingApprovals > 0 ? stats.pendingApprovals : null}
                />
              </div>
            </div>

            {/* Social Platforms */}
            <div className="mb-8">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-white">Social Platforms</h2>
                {telegramAction.success && (
                  <div className="px-4 py-2 bg-green-500/20 text-green-400 rounded-lg text-sm border border-green-500/30">
                    {telegramAction.success}
                  </div>
                )}
                {telegramAction.error && (
                  <div className="px-4 py-2 bg-red-500/20 text-red-400 rounded-lg text-sm border border-red-500/30">
                    {telegramAction.error}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {platformCards.map((platform) => (
                  <PlatformCard
                    key={platform.name}
                    platform={platform}
                    onManage={() => {
                      if (platform.type === "telegram") {
                        setShowTelegramConnect(true);
                      } else if (platform.type === "oauth") {
                        setSelectedPlatform(platform);
                        setShowSocialModal(true);
                      }
                    }}
                  />
                ))}
              </div>

              {/* Telegram Connection Modal */}
              {showTelegramConnect && (
                <TelegramConnectionModal
                  telegramStatus={telegramStatus}
                  telegramAction={telegramAction}
                  telegramChannelInput={telegramChannelInput}
                  setTelegramChannelInput={setTelegramChannelInput}
                  onConnect={handleTelegramConnect}
                  onTest={handleTelegramTest}
                  onDisconnect={handleTelegramDisconnect}
                  onClose={() => {
                    setShowTelegramConnect(false);
                    setTelegramAction({ loading: false, error: "", success: "" });
                  }}
                />
              )}

              {/* OAuth Social Connection Modal */}
              {showSocialModal && selectedPlatform && (
                <SocialConnectionModal
                  platform={selectedPlatform}
                  account={getAccountForPlatform(selectedPlatform.id)}
                  socialAction={socialAction}
                  onConnect={(accountIdentifier) =>
                    handleOAuthConnect(selectedPlatform.id, accountIdentifier)
                  }
                  onDisconnect={(accountId) =>
                    handleOAuthDisconnect(accountId, selectedPlatform.name)
                  }
                  onClose={() => {
                    setShowSocialModal(false);
                    setSelectedPlatform(null);
                    setSocialAction({ loading: false, error: "", success: "" });
                  }}
                />
              )}
            </div>

            {/* Recent Activity */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-4">
                <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Latest updates</p><h2 className="mt-1 text-xl font-semibold text-white">Recent Posts</h2></div>
                {recentPosts.length > 0 && (
                  <button
                    onClick={() => router.push("/content-history")}
                    className="text-sm text-blue-400 hover:text-blue-300 flex items-center space-x-1 transition-colors"
                  >
                    <span>View All</span>
                    <ChevronRight size={16} />
                  </button>
                )}
              </div>
              <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 shadow-lg shadow-black/10">
                {recentLoading ? (
                  <div className="space-y-3 p-5" role="status" aria-label="Loading recent posts">
                    {[0, 1, 2].map((item) => <div key={item} className="flex animate-pulse items-center gap-4 rounded-xl bg-slate-800/50 p-4"><div className="h-10 w-10 rounded-xl bg-slate-700"/><div className="flex-1 space-y-2"><div className="h-3 w-1/3 rounded bg-slate-700"/><div className="h-3 w-2/3 rounded bg-slate-800"/></div></div>)}
                  </div>
                ) : recentPosts.length > 0 ? (
                  <div className="divide-y divide-slate-800/80">
                    {recentPosts.slice(0, 5).map((post) => (
                      <RecentPostItem key={post.id} post={post} />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center px-6 py-12 text-center text-slate-400">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-slate-300"><FileText size={22} /></div>
                    <p className="font-medium text-slate-200">No posts yet</p>
                    <p className="mt-1 text-sm">Create your first post to start building your publishing history.</p>
                    <button
                      onClick={() => router.push("/ai-generator")}
                      className="mt-5 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/40 transition hover:bg-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-300"
                    >
                      Create Your First Post
                    </button>
                  </div>
                )}
              </div>
            </div>
            </>
            )}
            </div>
          </main>
        </div>

        {/* Mobile Sidebar Overlay */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          />
        )}

        {/* Click outside handlers */}
        {workspaceSwitcherOpen && (
          <div
            onClick={() => setWorkspaceSwitcherOpen(false)}
            className="fixed inset-0 z-40"
          />
        )}
        {userMenuOpen && (
          <div
            onClick={() => setUserMenuOpen(false)}
            className="fixed inset-0 z-40"
          />
        )}
      </div>
    </RequireAuth>
  );
}

// Stat Card Component
function StatCard({ title, value, icon: Icon, color, loading, subtitle }) {
  const colorClasses = {
    blue: "bg-blue-500/10 text-blue-300 ring-blue-400/20",
    green: "bg-emerald-500/10 text-emerald-300 ring-emerald-400/20",
    purple: "bg-violet-500/10 text-violet-300 ring-violet-400/20",
    amber: "bg-amber-500/10 text-amber-300 ring-amber-400/20",
  };

  return (
    <div className="group rounded-2xl border border-slate-800/90 bg-slate-900/80 p-5 shadow-lg shadow-black/10 transition duration-200 hover:-translate-y-0.5 hover:border-slate-700 hover:bg-slate-900 sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${colorClasses[color]}`}>
          <Icon size={21} />
        </div>
        <span className="h-1.5 w-1.5 rounded-full bg-slate-600 transition group-hover:bg-blue-400" />
      </div>
      <div>
        <p className="mb-1 text-sm font-medium text-slate-400">{title}</p>
        {loading ? (
          <div className="h-9 w-20 animate-pulse rounded-lg bg-slate-800" />
        ) : (
          <>
            <p className="mb-1 text-3xl font-semibold tracking-tight text-white">{value}</p>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </>
        )}
      </div>
    </div>
  );
}

// Quick Action Card Component
function QuickActionCard({ title, description, icon: Icon, onClick, badge }) {
  return (
    <button
      onClick={onClick}
      className="group relative flex min-h-28 w-full items-start gap-4 rounded-2xl border border-slate-800/90 bg-slate-900/75 p-5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-blue-500/40 hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-400/60"
    >
      {badge !== null && badge > 0 && (
        <div className="absolute right-4 top-4 flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-500 px-1.5 text-xs font-bold text-white">
          {badge > 99 ? "99+" : badge}
        </div>
      )}
      <div className="flex min-w-0 items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-300 ring-1 ring-blue-400/20 transition group-hover:bg-blue-500/15">
          <Icon size={21} />
        </div>
        <div className="min-w-0 pr-4">
          <h3 className="mb-1 font-semibold text-slate-100">{title}</h3>
          <p className="text-sm leading-5 text-slate-400">{description}</p>
        </div>
      </div>
    </button>
  );
}

// Platform Card Component
function PlatformCard({ platform, onManage }) {
  const { name, icon: Icon, status, loading } = platform;

  const statusConfig = {
    connected: {
      badge: "Connected",
      badgeColor: "bg-green-500/20 text-green-400 border-green-500/30",
      buttonText: "Manage",
      buttonEnabled: true,
    },
    not_connected: {
      badge: "Not Connected",
      badgeColor: "bg-slate-700 text-slate-400 border-slate-600",
      buttonText: "Connect",
      buttonEnabled: true,
    },
    coming_soon: {
      badge: "Coming Soon",
      badgeColor: "bg-amber-500/20 text-amber-400 border-amber-500/30",
      buttonText: "Not Available",
      buttonEnabled: false,
    },
  };

  const config = statusConfig[status] || statusConfig.not_connected;

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-5 transition duration-200 hover:border-slate-700 hover:bg-slate-900">
      <div className="flex items-start justify-between mb-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-800/80">
          {loading ? (
            <Loader2 className="animate-spin text-slate-400" size={24} />
          ) : (
            <Icon size={24} className="text-slate-400" />
          )}
        </div>
        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${config.badgeColor}`}>
          {config.badge}
        </span>
      </div>
      <h3 className="mb-4 min-h-6 font-semibold text-white">{name}</h3>
      <button
        onClick={onManage}
        disabled={!config.buttonEnabled || loading}
        className={`w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400/60 ${config.buttonEnabled && !loading
          ? "bg-blue-600 hover:bg-blue-700 text-white"
          : "bg-slate-800 text-slate-500 cursor-not-allowed"
          }`}
      >
        {config.buttonText}
      </button>
    </div>
  );
}

// Telegram Connection Modal Component
function TelegramConnectionModal({
  telegramStatus,
  telegramAction,
  telegramChannelInput,
  setTelegramChannelInput,
  onConnect,
  onTest,
  onDisconnect,
  onClose,
}) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg max-w-lg w-full p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-white">Telegram Connection</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400"
          >
            <X size={20} />
          </button>
        </div>

        {telegramStatus.connected ? (
          <div className="space-y-4">
            <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg">
              <div className="flex items-center space-x-2 mb-2">
                <CheckCircle2 className="text-green-400" size={20} />
                <span className="text-green-400 font-medium">Connected to Telegram</span>
              </div>
              <div className="text-sm text-slate-300 space-y-1">
                <p><strong>Channel:</strong> {telegramStatus.channelTitle} ({telegramStatus.channelUsername})</p>
                <p><strong>Bot:</strong> {telegramStatus.botUsername}</p>
              </div>
            </div>

            {telegramAction.error && (
              <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                {telegramAction.error}
              </div>
            )}

            {telegramAction.success && (
              <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg text-green-400 text-sm">
                {telegramAction.success}
              </div>
            )}

            <div className="flex space-x-3">
              <button
                onClick={onTest}
                disabled={telegramAction.loading}
                className="flex-1 py-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-lg font-medium transition-colors"
              >
                {telegramAction.loading ? "Testing..." : "Test Connection"}
              </button>
              <button
                onClick={onDisconnect}
                disabled={telegramAction.loading}
                className="flex-1 py-2 px-4 bg-red-600 hover:bg-red-700 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-lg font-medium transition-colors"
              >
                {telegramAction.loading ? "Disconnecting..." : "Disconnect"}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Channel Username or Link
              </label>
              <input
                type="text"
                value={telegramChannelInput}
                onChange={(e) => setTelegramChannelInput(e.target.value)}
                placeholder="@channel or t.me/channel"
                className="w-full px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="p-4 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-300 space-y-2">
              <p className="font-medium text-white">Setup Instructions:</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>Add your bot to the channel as an administrator</li>
                <li>Grant "Post Messages" permission</li>
                <li>Enter channel username or link above</li>
              </ol>
            </div>

            {telegramAction.error && (
              <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                {telegramAction.error}
              </div>
            )}

            <button
              onClick={onConnect}
              disabled={telegramAction.loading || !telegramChannelInput.trim()}
              className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-lg font-medium transition-colors"
            >
              {telegramAction.loading ? "Connecting..." : "Connect Channel"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Social Connection Modal Component (Facebook, Instagram, LinkedIn, YouTube, TikTok, Twitter)
function SocialConnectionModal({
  platform,
  account,
  socialAction,
  onConnect,
  onDisconnect,
  onClose,
}) {
 const [accountInput, setAccountInput] = React.useState("");

const hasAccount = !!account;

const isTokenValid =
  !account?.tokenExpiresAt ||
  new Date(account.tokenExpiresAt).getTime() > Date.now();

const isConnected =
  hasAccount &&
  account.status === "connected" &&
  account.isActive !== false &&
  isTokenValid;

  // Platform-specific instructions and input configurations
  const platformConfig = {
    facebook: {
      inputLabel: "Facebook Page URL or ID (Optional)",
      inputPlaceholder: "https://facebook.com/yourpage or Page ID",
      inputHelp: "Leave empty to select from your pages after authorization",
      instructions: [
        "You'll be redirected to Facebook to authorize",
        "If you specified a Page URL/ID, we'll connect that page",
        "Otherwise, you can select from your available pages",
        "Grant the necessary permissions",
      ],
    },
    instagram: {
      inputLabel: "Instagram Business Account Username (Optional)",
      inputPlaceholder: "@yourbusiness or username",
      inputHelp: "Leave empty to select from your Instagram business accounts",
      instructions: [
        "You'll be redirected to Facebook (Instagram uses Facebook Login)",
        "If you specified an Instagram username, we'll connect that account",
        "Otherwise, you can select from your Instagram business accounts",
        "Must be an Instagram Business or Creator account",
      ],
    },
    linkedin: {
      inputLabel: "LinkedIn Profile or Company Page URL (Optional)",
      inputPlaceholder: "https://linkedin.com/in/username or company URL",
      inputHelp: "Leave empty to use your personal profile",
      instructions: [
        "You'll be redirected to LinkedIn to authorize",
        "Sign in to your LinkedIn account",
        "If you specified a company page, we'll connect that",
        "Grant posting permissions",
      ],
    },
    youtube: {
      inputLabel: "YouTube Channel URL or ID (Optional)",
      inputPlaceholder: "https://youtube.com/@channel or Channel ID",
      inputHelp: "Leave empty to select your default channel",
      instructions: [
        "You'll be redirected to Google to authorize",
        "Sign in to your Google account",
        "If you specified a channel, we'll connect that one",
        "Grant upload and manage permissions",
      ],
    },
    tiktok: {
      inputLabel: "TikTok Username (Optional)",
      inputPlaceholder: "@username",
      inputHelp: "Leave empty to use your default account",
      instructions: [
        "You'll be redirected to TikTok to authorize",
        "Sign in to your TikTok account",
        "Grant video upload permissions",
        "Must be a TikTok Business account for posting",
      ],
    },
    twitter: {
      inputLabel: "X (Twitter) Username (Optional)",
      inputPlaceholder: "@username",
      inputHelp: "Leave empty to use the authenticated account",
      instructions: [
        "You'll be redirected to X (Twitter) to authorize",
        "Sign in to your X account",
        "Grant tweet posting permissions",
        "We'll connect the account you sign in with",
      ],
    },
  };

  const config = platformConfig[platform.id] || {
    inputLabel: "Account URL or Username (Optional)",
    inputPlaceholder: "Enter account identifier",
    inputHelp: "Leave empty for default account",
    instructions: [
      "You'll be redirected to authorize",
      "Sign in to your account",
      "Grant the necessary permissions",
    ],
  };

  const handleConnect = () => {
    // Pass the input value to the connect handler
    onConnect(accountInput.trim());
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-lg max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-white">{platform.name} Connection</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400"
          >
            <X size={20} />
          </button>
        </div>

        {hasAccount ? (
          <div className="space-y-4">
            <div
  className={`p-4 rounded-lg border ${
    isConnected
      ? "bg-green-500/10 border-green-500/30"
      : "bg-amber-500/10 border-amber-500/30"
  }`}
>
  <div className="flex items-center space-x-2 mb-2">
    {isConnected ? (
      <CheckCircle2 className="text-green-400" size={20} />
    ) : (
      <span className="text-amber-400 font-medium">!</span>
    )}
    <span
      className={`font-medium ${
        isConnected ? "text-green-400" : "text-amber-400"
      }`}
    >
      {isConnected
        ? `Connected to ${platform.name}`
        : "Connection needs attention"}
    </span>
  </div>
              <div className="text-sm text-slate-300 space-y-1">
                <p><strong>Account:</strong> {account.accountName}</p>
                {account.platformAccountId && (
                  <p className="text-xs text-slate-500">ID: {account.platformAccountId}</p>
                )}
                {account.connectedAt && (
                  <p className="text-xs text-slate-500">
                    Connected {new Date(account.connectedAt).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>

            {socialAction.error && (
              <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                {socialAction.error}
              </div>
            )}

            {socialAction.success && (
              <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg text-green-400 text-sm">
                {socialAction.success}
              </div>
            )}

            {!isConnected && (
  <button
    onClick={handleConnect}
    disabled={socialAction.loading}
    className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-lg font-medium transition-colors"
  >
    {socialAction.loading ? "Reconnecting..." : `Reconnect ${platform.name}`}
  </button>
)}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Account Input Field */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {config.inputLabel}
              </label>
              <input
                type="text"
                value={accountInput}
                onChange={(e) => setAccountInput(e.target.value)}
                placeholder={config.inputPlaceholder}
                className="w-full px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-slate-500">{config.inputHelp}</p>
            </div>

            {/* Setup Instructions */}
            <div className="p-4 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-300 space-y-2">
              <p className="font-medium text-white">Setup Instructions:</p>
              <ol className="list-decimal list-inside space-y-1">
                {config.instructions.map((instruction, index) => (
                  <li key={index}>{instruction}</li>
                ))}
              </ol>
            </div>

            {socialAction.error && (
              <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                {socialAction.error}
              </div>
            )}

            {socialAction.success && (
              <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg text-green-400 text-sm">
                {socialAction.success}
              </div>
            )}

            {socialAction.loading ? (
              <div className="text-center py-4">
                <Loader2 className="inline-block animate-spin text-blue-400 mb-2" size={32} />
                <p className="text-slate-300 text-sm">Opening authorization window...</p>
                <p className="text-slate-500 text-xs mt-1">
                  Please complete the authorization in the popup window
                </p>
              </div>
            ) : (
              <button
                onClick={handleConnect}
                className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
              >
                Connect {platform.name}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Recent Post Item Component
function RecentPostItem({ post }) {
  const statusColors = {
    published: "bg-green-500/20 text-green-400 border-green-500/30",
    scheduled: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    pending_approval: "bg-amber-500/20 text-amber-400 border-amber-500/30",
    draft: "bg-slate-700 text-slate-400 border-slate-600",
  };

  const statusColor = statusColors[post.status] || statusColors.draft;

  return (
    <div className="p-4 transition-colors hover:bg-slate-800/35 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize ${statusColor}`}>
              {post.status?.replace("_", " ")}
            </span>
            {post.platform && (
              <span className="text-xs text-slate-500">{post.platform}</span>
            )}
          </div>
          <p className="mb-1 truncate font-semibold text-slate-100">
            {post.title || post.topic || "Untitled Post"}
          </p>
          <p className="line-clamp-2 text-sm leading-5 text-slate-400">
            {post.content?.substring(0, 120)}{post.content?.length > 120 ? "…" : ""}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs text-slate-500">
            {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
