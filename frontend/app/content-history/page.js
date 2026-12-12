
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  History,
  CheckCircle,
  XCircle,
  Eye,
  X,
  FileText,
  ArrowLeft,
} from "lucide-react";
import RequireAuth from "../../components/auth/RequireAuth";
import Skeleton from "../../components/ui/Skeleton";
import { useExitAnimation } from "../../lib/useExitAnimation";
import { useActiveCompany } from "../../lib/useActiveCompany";
import { getPosts } from "../../lib/company";

export default function ContentHistoryPage() {
  const [posts, setPosts] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedPost, setSelectedPost] = useState(null);
  const [lastSelectedPost, setLastSelectedPost] = useState(null);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [message, setMessage] = useState("");
  const { activeCompany, loading: companyLoading, error: companyError } =
    useActiveCompany();

  useEffect(() => {
    if (selectedPost) setLastSelectedPost(selectedPost);
  }, [selectedPost]);

  const postModalExit = useExitAnimation(Boolean(selectedPost), 180);
  const modalPost = selectedPost || lastSelectedPost;

  useEffect(() => {
    let cancelled = false;

    const loadPosts = async () => {
      if (!activeCompany?.companyId) {
        setPosts([]);
        setLoadingPosts(false);
        setMessage("Select or create a company to view content history.");
        return;
      }

      setLoadingPosts(true);
      setMessage("");

      try {
        const [approved, rejected] = await Promise.all([
          getPosts(activeCompany.companyId, { status: "approved", limit: 100 }),
          getPosts(activeCompany.companyId, { status: "rejected", limit: 100 }),
        ]);

        if (!cancelled) {
          const approvedPosts = Array.isArray(approved?.posts)
            ? approved.posts
            : [];
          const rejectedPosts = Array.isArray(rejected?.posts)
            ? rejected.posts
            : [];
          setPosts([...approvedPosts, ...rejectedPosts]);
        }
      } catch {
        if (!cancelled) {
          setPosts([]);
          setMessage("Could not load content history.");
        }
      } finally {
        if (!cancelled) {
          setLoadingPosts(false);
        }
      }
    };

    loadPosts();

    return () => {
      cancelled = true;
    };
  }, [activeCompany?.companyId]);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        (post.topic || "").toLowerCase().includes(searchText) ||
        (post.content || "").toLowerCase().includes(searchText) ||
        (post.platform || "").toLowerCase().includes(searchText) ||
        (post.platforms || []).join(" ").toLowerCase().includes(searchText);

      const matchesStatus =
        statusFilter === "All" || post.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [posts, search, statusFilter]);

  const approvedCount = posts.filter(
    (post) => post.status === "approved"
  ).length;

  const rejectedCount = posts.filter(
    (post) => post.status === "rejected"
  ).length;

  const formatDate = (date) => {
    if (!date) return "Date unavailable";
    return new Date(date).toLocaleString();
  };

  const formatStatus = (status) => {
    if (!status) return "Unknown";
    return status.charAt(0).toUpperCase() + status.slice(1).replace("_", " ");
  };

  return (
    <RequireAuth requiredRole="any">
      <div className="min-h-screen bg-slate-50 p-4 text-slate-800 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-200 md:p-8">
        <div className="mx-auto max-w-7xl">

          {/* Header */}
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Link
                href="/"
                className="mb-4 inline-flex items-center gap-2 text-sm text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
              >
                <ArrowLeft size={16} />
                Back to Dashboard
              </Link>

              <h1 className="flex items-center gap-3 text-2xl font-bold text-slate-900 dark:text-white md:text-3xl">
                <History className="text-blue-600 dark:text-blue-400" />
                Content History
              </h1>

              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                View all previously approved and rejected content.
              </p>
            </div>

            <Link
              href="/ai-generator"
              className="rounded-lg bg-blue-600 px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Generate New Content
            </Link>
          </div>

          {companyLoading && (
            <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
              Loading content history...
            </div>
          )}

          {companyError && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {companyError}
            </div>
          )}

          {message && (
            <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
              {message}
            </div>
          )}

          {/* Statistics */}
          <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Total Reviewed
                </p>
                <History className="text-blue-600 dark:text-blue-400" />
              </div>
              <h2 className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {posts.length}
              </h2>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Approved
                </p>
                <CheckCircle className="text-green-600" />
              </div>
              <h2 className="mt-3 text-3xl font-bold text-green-600">
                {approvedCount}
              </h2>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Rejected
                </p>
                <XCircle className="text-red-600" />
              </div>
              <h2 className="mt-3 text-3xl font-bold text-red-600">
                {rejectedCount}
              </h2>
            </div>
          </div>

          {/* Search and Filter */}
          <div className="mb-6 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:flex-row">
            <div className="relative flex-1">
              <Search
                size={19}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search by topic, content or platform..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="All">All Statuses</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {/* History Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-5 dark:border-slate-800">
              <h2 className="font-semibold text-slate-900 dark:text-white">
                Reviewed Posts
              </h2>
            </div>

            {loadingPosts ? (
              <>
                <span className="sr-only">Loading content history...</span>
                <div aria-hidden="true" className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                      <tr>
                        <th className="px-5 py-4 font-medium">Topic</th>
                        <th className="px-5 py-4 font-medium">Platform</th>
                        <th className="px-5 py-4 font-medium">Status</th>
                        <th className="px-5 py-4 font-medium">Date</th>
                        <th className="px-5 py-4 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {Array.from({ length: 5 }).map((_, index) => (
                        <tr key={index}>
                          <td className="px-5 py-4"><Skeleton className="h-4 w-40" /></td>
                          <td className="px-5 py-4"><Skeleton className="h-4 w-20" /></td>
                          <td className="px-5 py-4"><Skeleton className="h-6 w-16 rounded-full" /></td>
                          <td className="px-5 py-4"><Skeleton className="h-4 w-24" /></td>
                          <td className="px-5 py-4 text-right"><Skeleton className="ml-auto h-8 w-16 rounded-lg" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : filteredPosts.length === 0 ? (
              <div className="px-5 py-16 text-center">
                <FileText
                  size={45}
                  className="mx-auto mb-4 text-slate-300 dark:text-slate-600"
                />
                <h3 className="font-semibold text-slate-700 dark:text-slate-200">
                  No history found
                </h3>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  Approved or rejected posts will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-5 py-4 font-medium">Topic</th>
                      <th className="px-5 py-4 font-medium">Platform</th>
                      <th className="px-5 py-4 font-medium">Status</th>
                      <th className="px-5 py-4 font-medium">Date</th>
                      <th className="px-5 py-4 text-right font-medium">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredPosts.map((post) => (
                      <tr
                        key={post.id}
                        className="transition hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <td className="max-w-xs px-5 py-4 font-medium text-slate-800 dark:text-slate-200">
                          <span className="line-clamp-2">
                            {post.topic || "Untitled Post"}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
                          {post.platform || "Unknown"}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${post.status === "approved"
                              ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                              : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                              }`}
                          >
                            {formatStatus(post.status)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-slate-500 dark:text-slate-400">
                          {formatDate(post.reviewedAt || post.createdAt)}
                        </td>

                        <td className="px-5 py-4 text-right">
                          <button
                            onClick={() => setSelectedPost(post)}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-blue-600 transition hover:bg-blue-50 dark:border-slate-700 dark:text-blue-400 dark:hover:bg-slate-800"
                          >
                            <Eye size={16} />
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Post Details Modal */}
        {postModalExit.mounted && modalPost && (
          <div className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ${postModalExit.closing ? "animate-fade-out" : "animate-fade-in"}`}>
            <div className={`max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900 ${postModalExit.closing ? "animate-scale-out" : "animate-scale-in"}`}>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Post Details
                </h2>

                <button
                  onClick={() => setSelectedPost(null)}
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    Topic
                  </p>
                  <p className="mt-1 font-semibold text-slate-800 dark:text-slate-200">
                    {modalPost.topic || "Untitled Post"}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-400">
                      Platform
                    </p>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">
                      {modalPost.platform || "Unknown"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-400">
                      Status
                    </p>
                    <p className="mt-1 font-semibold text-slate-700 dark:text-slate-300">
                      {formatStatus(modalPost.status)}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    Content
                  </p>
                  <div className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-7 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {modalPost.content || "No content available."}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    Reviewed Date
                  </p>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                    {formatDate(modalPost.reviewedAt || modalPost.createdAt)}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedPost(null)}
                className="mt-6 w-full rounded-lg bg-slate-900 py-3 font-semibold text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </RequireAuth>
  );
}
