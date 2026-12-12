"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  History,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  AlertCircle,
  Search,
  Filter,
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

export default function PublishHistoryPage() {
  const { activeCompany } = useActiveCompany();
  const [publishedPosts, setPublishedPosts] = useState([]);
  const [selectedPost, setSelectedPost] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingAttempts, setLoadingAttempts] = useState(false);
  const [filterPlatform, setFilterPlatform] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  useEffect(() => {
    if (activeCompany?.companyId) {
      fetchPublishedPosts();
    }
  }, [activeCompany]);

  const fetchPublishedPosts = async () => {
    try {
      const token = getToken();
      const response = await fetch(
        `${API_URL}/posts?companyId=${activeCompany.companyId}&status=published`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to fetch posts");
      const data = await response.json();
      setPublishedPosts(data.posts || []);
    } catch (error) {
      console.error("Error fetching posts:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchPublishHistory = async (postId) => {
    setLoadingAttempts(true);
    try {
      const token = getToken();
      const response = await fetch(`${API_URL}/publish/history/${postId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) throw new Error("Failed to fetch history");
      const data = await response.json();
      setAttempts(data.attempts || []);
    } catch (error) {
      console.error("Error fetching history:", error);
      setAttempts([]);
    } finally {
      setLoadingAttempts(false);
    }
  };

  const handlePostSelect = (post) => {
    setSelectedPost(post);
    fetchPublishHistory(post.id);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "sent":
        return "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400";
      case "failed":
        return "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400";
      case "uncertain":
        return "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400";
      case "pending":
        return "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400";
      default:
        return "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-400";
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "sent":
        return <CheckCircle2 size={16} />;
      case "failed":
        return <XCircle size={16} />;
      case "uncertain":
        return <AlertCircle size={16} />;
      case "pending":
        return <Clock size={16} />;
      default:
        return <Clock size={16} />;
    }
  };

  const filteredAttempts = attempts.filter((attempt) => {
    if (filterPlatform !== "all" && attempt.platform !== filterPlatform) {
      return false;
    }
    if (filterStatus !== "all" && attempt.status !== filterStatus) {
      return false;
    }
    return true;
  });

  const platforms = ["telegram", "facebook", "instagram", "linkedin", "twitter", "youtube", "tiktok"];
  const statuses = ["sent", "failed", "uncertain", "pending"];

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
                <History size={25} />
              </div>

              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                  Publishing History
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  View all publish attempts across all platforms
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Left Column: Published Posts */}
            <div>
              <h2 className="text-lg font-semibold mb-4 text-slate-900 dark:text-white">
                Published Posts
              </h2>

              {publishedPosts.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-xl p-8 text-center border border-slate-200 dark:border-slate-800">
                  <History className="mx-auto mb-3 text-slate-400" size={40} />
                  <p className="text-slate-600 dark:text-slate-400">
                    No published posts yet
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                  {publishedPosts.map((post) => (
                    <div
                      key={post.id}
                      onClick={() => handlePostSelect(post)}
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

                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-500">
                        <Clock size={14} />
                        <span>
                          {new Date(post.publishedAt).toLocaleDateString()} at{" "}
                          {new Date(post.publishedAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right Column: Publish Attempts */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Publish Attempts
                </h2>

                {selectedPost && attempts.length > 0 && (
                  <div className="flex items-center gap-2">
                    {/* Platform Filter */}
                    <select
                      value={filterPlatform}
                      onChange={(e) => setFilterPlatform(e.target.value)}
                      className="text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                    >
                      <option value="all">All Platforms</option>
                      {platforms.map((platform) => (
                        <option key={platform} value={platform}>
                          {platform.charAt(0).toUpperCase() + platform.slice(1)}
                        </option>
                      ))}
                    </select>

                    {/* Status Filter */}
                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      className="text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                    >
                      <option value="all">All Statuses</option>
                      {statuses.map((status) => (
                        <option key={status} value={status}>
                          {status.charAt(0).toUpperCase() + status.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {!selectedPost ? (
                <div className="bg-white dark:bg-slate-900 rounded-xl p-8 text-center border border-slate-200 dark:border-slate-800">
                  <Search className="mx-auto mb-3 text-slate-400" size={40} />
                  <p className="text-slate-600 dark:text-slate-400">
                    Select a post to view publish history
                  </p>
                </div>
              ) : loadingAttempts ? (
                <div className="bg-white dark:bg-slate-900 rounded-xl p-8 text-center border border-slate-200 dark:border-slate-800">
                  <Loader2 className="mx-auto mb-3 animate-spin text-blue-600" size={40} />
                  <p className="text-slate-600 dark:text-slate-400">
                    Loading history...
                  </p>
                </div>
              ) : filteredAttempts.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-xl p-8 text-center border border-slate-200 dark:border-slate-800">
                  <Filter className="mx-auto mb-3 text-slate-400" size={40} />
                  <p className="text-slate-600 dark:text-slate-400">
                    No attempts match the selected filters
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                  {filteredAttempts.map((attempt) => (
                    <div
                      key={attempt._id}
                      className="bg-white dark:bg-slate-900 rounded-lg p-4 border border-slate-200 dark:border-slate-800"
                    >
                      {/* Header */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <PlatformIcon platform={attempt.platform} />
                          <span className="font-medium text-slate-900 dark:text-white capitalize">
                            {attempt.platform}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-500">
                            Attempt #{attempt.attempt}
                          </span>
                        </div>

                        <span className={`flex items-center gap-1 text-xs font-medium px-2 py-1 rounded ${getStatusColor(attempt.status)}`}>
                          {getStatusIcon(attempt.status)}
                          {attempt.status}
                        </span>
                      </div>

                      {/* Trigger & Timestamp */}
                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-400 mb-3">
                        <div>
                          <span className="text-slate-500 dark:text-slate-500">Trigger:</span>{" "}
                          <span className="font-medium">{attempt.trigger}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-500">Time:</span>{" "}
                          <span className="font-medium">
                            {new Date(attempt.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                      </div>

                      {/* Platform-specific IDs */}
                      {attempt.status === "sent" && (
                        <div className="bg-slate-50 dark:bg-slate-800 rounded p-2 mb-2">
                          <p className="text-xs text-slate-500 dark:text-slate-500 mb-1">
                            Post ID:
                          </p>
                          <p className="text-xs font-mono text-slate-700 dark:text-slate-300">
                            {attempt[`${attempt.platform}PostId`] ||
                              attempt[`${attempt.platform}MessageId`] ||
                              attempt[`${attempt.platform}MediaId`] ||
                              attempt[`${attempt.platform}VideoId`] ||
                              attempt[`${attempt.platform}TweetId`] ||
                              "N/A"}
                          </p>
                        </div>
                      )}

                      {/* Error Information */}
                      {(attempt.status === "failed" || attempt.status === "uncertain") && (
                        <div className="bg-red-50 dark:bg-red-900/20 rounded p-2">
                          {attempt.errorCategory && (
                            <p className="text-xs text-red-700 dark:text-red-400 font-medium mb-1">
                              Error: {attempt.errorCategory}
                            </p>
                          )}
                          {attempt.errorMessage && (
                            <p className="text-xs text-red-600 dark:text-red-400">
                              {attempt.errorMessage}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </RequireAuth>
  );
}
