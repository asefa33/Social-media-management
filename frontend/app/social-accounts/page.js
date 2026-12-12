"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { getToken, API_URL } from "../../lib/auth";
const API_BASE_URL = API_URL.replace(/\/api\/?$/, "");

// Platform configurations
const PLATFORMS = [
  {
    id: "telegram",
    name: "Telegram",
    icon: "📱",
    color: "from-blue-500 to-cyan-500",
    type: "existing", // Existing integration
    description: "Publish to Telegram channels"
  },
  {
    id: "facebook",
    name: "Facebook",
    icon: "📘",
    color: "from-blue-600 to-blue-700",
    type: "oauth",
    description: "Share to Facebook pages"
  },
  {
    id: "instagram",
    name: "Instagram",
    icon: "📷",
    color: "from-pink-500 to-purple-600",
    type: "oauth",
    description: "Post to Instagram business accounts"
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    icon: "💼",
    color: "from-blue-700 to-blue-800",
    type: "oauth",
    description: "Share to LinkedIn profiles and pages"
  },
  {
    id: "youtube",
    name: "YouTube",
    icon: "🎥",
    color: "from-red-600 to-red-700",
    type: "oauth",
    description: "Upload videos to YouTube channel"
  },
  {
    id: "tiktok",
    name: "TikTok",
    icon: "🎵",
    color: "from-black to-pink-600",
    type: "oauth",
    description: "Post videos to TikTok"
  },
  {
    id: "twitter",
    name: "X (Twitter)",
    icon: "🐦",
    color: "from-gray-800 to-black",
    type: "oauth",
    description: "Post tweets and threads"
  }
];

function SocialAccountsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [connectedAccounts, setConnectedAccounts] = useState([]);
  const [telegramConnection, setTelegramConnection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(null);
  const [notification, setNotification] = useState(null);

  useEffect(() => {
    // Check for OAuth callback results
    const success = searchParams.get("success");
    const error = searchParams.get("error");
    const accountName = searchParams.get("account");

    if (success) {
      showNotification("success", `${success} connected successfully${accountName ? `: ${accountName}` : ""}!`);
      // Clean URL
      window.history.replaceState({}, "", "/social-accounts");
    } else if (error) {
      showNotification("error", decodeURIComponent(error));
      // Clean URL
      window.history.replaceState({}, "", "/social-accounts");
    }

    fetchConnectedAccounts();
  }, [searchParams]);

  const fetchConnectedAccounts = async () => {
    try {
      setLoading(true);
     const token = getToken();

      if (!token) {
        router.push("/login");
        return;
      }

      // Fetch OAuth social accounts
      const socialResponse = await fetch(`${API_BASE_URL}/api/social-accounts`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (socialResponse.ok) {
        const socialData = await socialResponse.json();
        setConnectedAccounts(socialData.accounts || []);
      }

      // Fetch existing Telegram connection
      const companyId = localStorage.getItem("companyId");
      if (companyId) {
        const telegramResponse = await fetch(
          `${API_BASE_URL}/api/companies/${companyId}/telegram/connection`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (telegramResponse.ok) {
          const telegramData = await telegramResponse.json();
          setTelegramConnection(telegramData.connection);
        }
      }
    } catch (error) {
      console.error("Error fetching accounts:", error);
      showNotification("error", "Failed to load connected accounts");
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async (platform) => {
    if (platform === "telegram") {
      router.push("/telegram");
      return;
    }

    try {
      setConnecting(platform);
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API_BASE_URL}/api/social-accounts/${platform}/auth-url`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (data.success && data.authUrl) {
        // Redirect to OAuth provider
        window.location.href = data.authUrl;
      } else {
        showNotification("error", data.message || "Failed to initiate connection");
        setConnecting(null);
      }
    } catch (error) {
      console.error(`Error connecting to ${platform}:`, error);
      showNotification("error", "Failed to initiate connection");
      setConnecting(null);
    }
  };

  const handleDisconnect = async (accountId, platform) => {
    if (!confirm(`Disconnect this ${platform} account? This action cannot be undone.`)) {
      return;
    }

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API_BASE_URL}/api/social-accounts/${accountId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (data.success) {
        showNotification("success", `${platform} account disconnected`);
        fetchConnectedAccounts();
      } else {
        showNotification("error", data.message || "Failed to disconnect account");
      }
    } catch (error) {
      console.error(`Error disconnecting ${platform}:`, error);
      showNotification("error", "Failed to disconnect account");
    }
  };

  const handleRefreshToken = async (accountId, platform) => {
    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API_BASE_URL}/api/social-accounts/${accountId}/refresh`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (data.success) {
        showNotification("success", "Token refreshed successfully");
        fetchConnectedAccounts();
      } else {
        showNotification("error", data.message || "Failed to refresh token");
      }
    } catch (error) {
      console.error(`Error refreshing token for ${platform}:`, error);
      showNotification("error", "Failed to refresh token");
    }
  };

  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 5000);
  };

  const isConnected = (platformId) => {
    if (platformId === "telegram") {
      return telegramConnection?.status === "connected";
    }
    return connectedAccounts.some(account => account.platform === platformId);
  };

  const getConnectedAccount = (platformId) => {
    return connectedAccounts.find(account => account.platform === platformId);
  };

  const isTokenExpiring = (account) => {
    if (!account?.tokenExpiresAt) return false;
    const expiryDate = new Date(account.tokenExpiresAt);
    const now = new Date();
    const daysUntilExpiry = (expiryDate - now) / (1000 * 60 * 60 * 24);
    return daysUntilExpiry < 7 && daysUntilExpiry > 0;
  };

  const isTokenExpired = (account) => {
    if (!account?.tokenExpiresAt) return false;
    return new Date(account.tokenExpiresAt) < new Date();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-purple-500 mx-auto mb-4"></div>
          <p className="text-gray-400">Loading social accounts...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center text-gray-400 hover:text-white mb-4 transition-colors"
          >
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Dashboard
          </Link>
          <h1 className="text-3xl font-bold text-white mb-2">Social Accounts</h1>
          <p className="text-gray-400">
            Connect your social media accounts to publish content across multiple platforms
          </p>
        </div>

        {/* Notification */}
        {notification && (
          <div
            className={`mb-6 p-4 rounded-lg ${notification.type === "success"
              ? "bg-green-900/20 border border-green-500 text-green-400"
              : "bg-red-900/20 border border-red-500 text-red-400"
              }`}
          >
            {notification.message}
          </div>
        )}

        {/* Platform Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {PLATFORMS.map((platform) => {
            const connected = isConnected(platform.id);
            const account = getConnectedAccount(platform.id);
            const expiring = account && isTokenExpiring(account);
            const expired = account && isTokenExpired(account);

            return (
              <div
                key={platform.id}
                className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden hover:border-gray-600 transition-all"
              >
                {/* Platform Header */}
                <div className={`bg-gradient-to-r ${platform.color} p-6`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <span className="text-4xl">{platform.icon}</span>
                      <div>
                        <h3 className="text-xl font-bold text-white">{platform.name}</h3>
                        <p className="text-sm text-white/80">{platform.description}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Platform Body */}
                <div className="p-6">
                  {connected ? (
                    <div className="space-y-4">
                      {/* Connected Status */}
                      <div className="flex items-center space-x-2">
                        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                        <span className="text-sm text-green-400">Connected</span>
                      </div>

                      {/* Account Info */}
                      {account && (
                        <div className="space-y-2">
                          <p className="text-white font-medium">{account.accountName}</p>
                          {account.platformAccountId && (
                            <p className="text-sm text-gray-400">
                              ID: {account.platformAccountId}
                            </p>
                          )}
                          {account.connectedAt && (
                            <p className="text-xs text-gray-500">
                              Connected {new Date(account.connectedAt).toLocaleDateString()}
                            </p>
                          )}

                          {/* Token Status */}
                          {expired && (
                            <div className="mt-3 p-2 bg-red-900/20 border border-red-500 rounded text-sm text-red-400">
                              ⚠️ Token expired - Reconnect required
                            </div>
                          )}
                          {expiring && !expired && (
                            <div className="mt-3 p-2 bg-yellow-900/20 border border-yellow-500 rounded text-sm text-yellow-400">
                              ⚠️ Token expiring soon
                            </div>
                          )}
                        </div>
                      )}

                      {platform.id === "telegram" && telegramConnection && (
                        <div className="space-y-2">
                          <p className="text-white font-medium">
                            {telegramConnection.username || "Telegram Bot"}
                          </p>
                          <p className="text-sm text-gray-400">
                            Phone: {telegramConnection.phoneNumber}
                          </p>
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex flex-col gap-2 pt-2">
                        {account?.refreshToken && (expired || expiring) && (
                          <button
                            onClick={() => handleRefreshToken(account._id, platform.name)}
                            className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors text-sm font-medium"
                          >
                            Refresh Token
                          </button>
                        )}

                        {account ? (
                          <button
                            onClick={() => handleDisconnect(account._id, platform.name)}
                            className="w-full px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 rounded-lg transition-colors text-sm font-medium"
                          >
                            Disconnect
                          </button>
                        ) : platform.id === "telegram" && (
                          <Link
                            href="/telegram"
                            className="w-full px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg transition-colors text-sm font-medium text-center"
                          >
                            Manage Connection
                          </Link>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-sm text-gray-400">Not connected</p>
                      <button
                        onClick={() => handleConnect(platform.id)}
                        disabled={connecting === platform.id}
                        className="w-full px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white rounded-lg transition-colors font-medium flex items-center justify-center"
                      >
                        {connecting === platform.id ? (
                          <>
                            <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Connecting...
                          </>
                        ) : (
                          `Connect ${platform.name}`
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Help Section */}
        <div className="mt-12 bg-gray-800 border border-gray-700 rounded-lg p-6">
          <h2 className="text-xl font-bold text-white mb-4">Need Help?</h2>
          <div className="space-y-3 text-gray-400">
            <p>
              <strong className="text-white">Why connect social accounts?</strong><br />
              Connect your accounts to automatically publish AI-generated content across all your platforms.
            </p>
            <p>
              <strong className="text-white">Is it secure?</strong><br />
              Yes. All access tokens are encrypted at rest and never exposed to the frontend. We use industry-standard OAuth 2.0 protocols.
            </p>
            <p>
              <strong className="text-white">Can I disconnect anytime?</strong><br />
              Absolutely. You can disconnect any account at any time. Your data will be removed from our system.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SocialAccountsPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-purple-500 mx-auto mb-4"></div>
          <p className="text-gray-400">Loading social accounts...</p>
        </div>
      </div>
    }>
      <SocialAccountsContent />
    </Suspense>
  );
}
