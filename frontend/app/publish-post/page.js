"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Send,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  RefreshCw,
  Clock,
  ExternalLink,
  Image as ImageIcon,
} from "lucide-react";
import RequireAuth from "../../components/auth/RequireAuth";
import { useActiveCompany } from "../../lib/useActiveCompany";
import { API_URL, getToken } from "../../lib/auth";

// Platform icons
const PlatformIcon = ({ platform }) => {
  const icons = {
    telegram: "📱",
    facebook: "📘",
    instagram: "📷",
    linkedin: "💼",
    twitter: "🐦",
    youtube: "📺",
    tiktok: "🎵",
  };
  return <span className="text-xl">{icons[platform] || "📱"}</span>;
};

export default function PublishPostPage() {
  const { activeCompany } = useActiveCompany();
  const [posts, setPosts] = useState([]);
  const [accounts, setAccounts] = useState({});
  const [selectedPost, setSelectedPost] = useState(null);
  const [selectedPlatforms, setSelectedPlatforms] = useState([]);
  const [selectedAccounts, setSelectedAccounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState(null);
  const [message, setMessage] = useState("");

  // Platform configurations
  const platformConfigs = {
    telegram: { name: "Telegram", charLimit: 4096, requiresMedia: false },
    facebook: { name: "Facebook", charLimit: 63206, requiresMedia: false },
    instagram: { name: "Instagram", charLimit: 2200, requiresMedia: true },
    linkedin: { name: "LinkedIn", charLimit: 3000, requiresMedia: false },
    twitter: { name: "Twitter", charLimit: 280, requiresMedia: false },
    youtube: { name: "YouTube", charLimit: 5000, requiresMedia: true, type: "video" },
    tiktok: { name: "TikTok", charLimit: 2200, requiresMedia: true, type: "video" },
  };

  useEffect(() => {
    if (activeCompany?.companyId) {
      fetchPosts();
      fetchAccounts();
    }
  }, [activeCompany]);

  const fetchPosts = async () => {
    try {
      const token = getToken();
      const response = await fetch(
        `${API_URL}/posts/${activeCompany.companyId}?status=approved`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to fetch posts");
      const data = await response.json();
      setPosts(data?.data?.posts || []);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchAccounts = async () => {
    try {
      const token = getToken();
      const response = await fetch(
        `${API_URL}/publish/accounts?companyId=${activeCompany.companyId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to fetch accounts");
      const data = await response.json();
      setAccounts(data.accounts || {});
    } catch (error) {
      console.error("Error fetching accounts:", error);
    }
  };

  const handlePlatformToggle = (platform) => {
    setSelectedPlatforms((prev) => {
      if (prev.includes(platform)) {
        return prev.filter((p) => p !== platform);
      } else {
        return [...prev, platform];
      }
    });
  };

  const handleAccountSelect = (platform, accountId) => {
    setSelectedAccounts((prev) => ({
      ...prev,
      [platform]: accountId,
    }));
  };

  const handlePublish = async () => {
    if (!selectedPost) {
      setMessage("Please select a post first");
      return;
    }

    if (selectedPlatforms.length === 0) {
      setMessage("Please select at least one platform");
      return;
    }

    // Validate media requirements
    const hasMedia = selectedPost.attachments && selectedPost.attachments.length > 0;
    const hasVideo = selectedPost.attachments?.some(att => att.mediaType === "video");

    for (const platform of selectedPlatforms) {
      const config = platformConfigs[platform];
      
      if (config.requiresMedia && !hasMedia) {
        setMessage(`${config.name} requires media attachments`);
        return;
      }

      if (config.type === "video" && !hasVideo) {
        setMessage(`${config.name} requires a video attachment`);
        return;
      }

      // Check character limit
      const contentLength = (selectedPost.content || "").length;
      if (contentLength > config.charLimit) {
        setMessage(`Content exceeds ${config.name} character limit (${contentLength}/${config.charLimit})`);
        return;
      }
    }

    setPublishing(true);
    setMessage("");
    setPublishResult(null);

    try {
      const token = getToken();
      const response = await fetch(`${API_URL}/publish/${selectedPost.id}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          platforms: selectedPlatforms,
          accountIds: selectedAccounts,
        }),
      });

      const data = await response.json();

      if (response.ok || response.status === 207) {
        // 207 = Multi-Status (partial success)
        setPublishResult(data);
        setMessage(data.message);
        
        // Refresh posts
        fetchPosts();
      } else {
        throw new Error(data.message || "Failed to publish");
      }
    } catch (error) {
      setMessage(error.message);
      setPublishResult({ ok: false, errors: [{ platform: "system", error: error.message }] });
    } finally {
      setPublishing(false);
    }
  };

  const handleRetry = async (platform) => {
    if (!selectedPost) return;

    setPublishing(true);
    setMessage("");

    try {
      const token = getToken();
      const response = await fetch(`${API_URL}/publish/${selectedPost.id}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          platforms: [platform],
          accountIds: { [platform]: selectedAccounts[platform] },
        }),
      });

      const data = await response.json();
      
      if (response.ok) {
        setMessage(`Successfully published to ${platform}`);
        // Update publish result
        setPublishResult((prev) => ({
          ...prev,
          results: {
            ...prev.results,
            [platform]: data.results[platform],
          },
        }));
      } else {
        throw new Error(data.message || "Failed to retry");
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setPublishing(false);
    }
  };

  const getCharacterCount = () => {
    if (!selectedPost) return 0;
    return (selectedPost.content || "").length;
  };

  const getMostRestrictiveLimit = () => {
    if (selectedPlatforms.length === 0) return null;
    
    return Math.min(
      ...selectedPlatforms.map((p) => platformConfigs[p].charLimit)
    );
  };

  if (loading) {
    return (
      <RequireAuth requiredRole="any">
        <main className="min-h-screen bg-slate-50 dark:bg-slate-950 p-8">
          <div className="flex items-center justify-center py-20">
            <Loader2 className="animate-spin text-blue-600" size={40} />
          </div>
        </main>
      </RequireAuth>
    );
  }

  return (
    <RequireAuth requiredRole="any">
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-8 text-slate-800 dark:text-slate-200 transition-colors duration-300">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition mb-5"
            >
              <ArrowLeft size={17} />
              Back to Dashboard
            </Link>

            <div className="flex items-center gap-3">
              <div className="bg-blue-600 text-white rounded-xl p-3">
                <Send size={25} />
              </div>

              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                  Multi-Platform Publishing
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Publish approved posts to multiple social media platforms
                </p>
              </div>
            </div>
          </div>

          {/* Message */}
          {message && (
            <div className={`mb-6 rounded-lg p-4 ${
              message.includes("success") || message.includes("Successfully")
                ? "bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200"
                : "bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200"
            }`}>
              <div className="flex items-center gap-2">
                {message.includes("success") || message.includes("Successfully") ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <AlertCircle size={18} />
                )}
                <p className="text-sm font-medium">{message}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Left Column: Post Selection */}
            <div>
              <h2 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">
                Select Post to Publish
              </h2>

              {posts.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-xl p-8 text-center border border-slate-200 dark:border-slate-800">
                  <Clock className="mx-auto mb-3 text-slate-400" size={40} />
                  <p className="text-slate-600 dark:text-slate-400 mb-4">
                    No approved posts available
                  </p>
                  <Link
                    href="/ai-generator"
                    className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
                  >
                    Create New Post
                  </Link>
                </div>
              ) : (
                <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                  {posts.map((post) => (
                    <div
                      key={post.id}
                      onClick={() => setSelectedPost(post)}
                      className={`bg-white dark:bg-slate-900 rounded-lg p-4 border-2 cursor-pointer transition ${
                        selectedPost?.id === post.id
                          ? "border-blue-600 shadow-lg"
                          : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <h3 className="font-semibold text-slate-900 dark:text-white">
                          {post.title || "Untitled Post"}
                        </h3>
                        {selectedPost?.id === post.id && (
                          <CheckCircle2 className="text-blue-600 flex-shrink-0" size={20} />
                        )}
                      </div>
                      
                      <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 mb-2">
                        {post.content}
                      </p>

                      <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-500">
                        <span>{(post.content || "").length} characters</span>
                        {post.attachments && post.attachments.length > 0 && (
                          <span className="flex items-center gap-1">
                            <ImageIcon size={14} />
                            {post.attachments.length} media
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Character Counter */}
              {selectedPost && selectedPlatforms.length > 0 && (
                <div className="mt-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-blue-900 dark:text-blue-200">
                      Character Count
                    </span>
                    <span className={`text-sm font-mono ${
                      getCharacterCount() > getMostRestrictiveLimit()
                        ? "text-red-600 dark:text-red-400"
                        : "text-blue-600 dark:text-blue-400"
                    }`}>
                      {getCharacterCount()} / {getMostRestrictiveLimit()}
                    </span>
                  </div>
                  {getCharacterCount() > getMostRestrictiveLimit() && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-2">
                      Content exceeds the character limit for selected platforms
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Right Column: Platform Selection */}
            <div>
              <h2 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">
                Select Platforms
              </h2>

              <div className="space-y-3 mb-6">
                {Object.keys(platformConfigs).map((platform) => {
                  const config = platformConfigs[platform];
                  const platformAccounts = accounts[platform] || [];
                  const hasAccounts = platformAccounts.length > 0;

                  return (
                    <div
                      key={platform}
                      className="bg-white dark:bg-slate-900 rounded-lg p-4 border border-slate-200 dark:border-slate-800"
                    >
                      <div className="flex items-start gap-3">
                        {/* Checkbox */}
                        <input
                          type="checkbox"
                          id={`platform-${platform}`}
                          checked={selectedPlatforms.includes(platform)}
                          onChange={() => handlePlatformToggle(platform)}
                          disabled={!hasAccounts}
                          className="mt-1 w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                        />

                        <div className="flex-1">
                          <label
                            htmlFor={`platform-${platform}`}
                            className={`flex items-center gap-2 font-medium cursor-pointer ${
                              !hasAccounts ? "opacity-50" : ""
                            }`}
                          >
                            <PlatformIcon platform={platform} />
                            <span className="text-slate-900 dark:text-white">
                              {config.name}
                            </span>
                            
                            {/* Requirements badges */}
                            <div className="flex items-center gap-1 ml-auto">
                              <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-1 rounded">
                                {config.charLimit} chars
                              </span>
                              {config.requiresMedia && (
                                <span className="text-xs bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 px-2 py-1 rounded">
                                  Media required
                                </span>
                              )}
                              {config.type === "video" && (
                                <span className="text-xs bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 px-2 py-1 rounded">
                                  Video only
                                </span>
                              )}
                            </div>
                          </label>

                          {/* Account Selection */}
                          {hasAccounts && selectedPlatforms.includes(platform) && (
                            <select
                              value={selectedAccounts[platform] || ""}
                              onChange={(e) => handleAccountSelect(platform, e.target.value)}
                              className="mt-2 w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            >
                              <option value="">Select account...</option>
                              {platformAccounts.map((account) => (
                                <option key={account.id} value={account.id}>
                                  {account.accountName || account.username || `Account ${account.id.slice(-6)}`}
                                </option>
                              ))}
                            </select>
                          )}

                          {!hasAccounts && (
                            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">
                              No connected accounts. 
                              <Link href="/social-management" className="text-blue-600 dark:text-blue-400 ml-1 hover:underline">
                                Connect {config.name}
                              </Link>
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Publish Button */}
              <button
                onClick={handlePublish}
                disabled={
                  !selectedPost ||
                  selectedPlatforms.length === 0 ||
                  publishing ||
                  getCharacterCount() > getMostRestrictiveLimit()
                }
                className="w-full bg-blue-600 text-white rounded-lg px-6 py-4 font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
              >
                {publishing ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    Publishing...
                  </>
                ) : (
                  <>
                    <Send size={20} />
                    Publish to {selectedPlatforms.length} Platform{selectedPlatforms.length !== 1 ? "s" : ""}
                  </>
                )}
              </button>

              {/* Publish Results */}
              {publishResult && (
                <div className="mt-6 bg-white dark:bg-slate-900 rounded-lg p-6 border border-slate-200 dark:border-slate-800">
                  <h3 className="font-semibold mb-4 text-slate-900 dark:text-white">
                    Publishing Results
                  </h3>

                  <div className="space-y-3">
                    {selectedPlatforms.map((platform) => {
                      const result = publishResult.results?.[platform];
                      const config = platformConfigs[platform];

                      if (!result) return null;

                      return (
                        <div
                          key={platform}
                          className={`rounded-lg p-4 border ${
                            result.ok
                              ? "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800"
                              : "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800"
                          }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-2">
                              <PlatformIcon platform={platform} />
                              <span className="font-medium text-slate-900 dark:text-white">
                                {config.name}
                              </span>
                            </div>

                            {result.ok ? (
                              <CheckCircle2 className="text-green-600 dark:text-green-400" size={20} />
                            ) : (
                              <XCircle className="text-red-600 dark:text-red-400" size={20} />
                            )}
                          </div>

                          <p className="text-sm mt-2 text-slate-700 dark:text-slate-300">
                            {result.message || (result.ok ? "Published successfully" : "Publishing failed")}
                          </p>

                          {result.ok && result[`${platform}PostId`] && (
                            <p className="text-xs text-slate-500 dark:text-slate-500 mt-2 font-mono">
                              ID: {result[`${platform}PostId`]}
                            </p>
                          )}

                          {!result.ok && (
                            <button
                              onClick={() => handleRetry(platform)}
                              disabled={publishing}
                              className="mt-3 inline-flex items-center gap-2 text-sm bg-red-600 dark:bg-red-700 text-white px-3 py-1.5 rounded-lg hover:bg-red-700 dark:hover:bg-red-800 disabled:opacity-50 transition"
                            >
                              <RefreshCw size={14} />
                              Retry
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </RequireAuth>
  );
}
