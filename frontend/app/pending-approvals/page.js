
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ClipboardCheck,
  Clock3,
  CheckCircle2,
  XCircle,
  Save,
  Search,
  FileText,
} from "lucide-react";
import RequireAuth from "../../components/auth/RequireAuth";
import Skeleton from "../../components/ui/Skeleton";
import { useActiveCompany } from "../../lib/useActiveCompany";
import {
  approvePost,
  getCompany,
  getPosts,
  rejectPost,
  updatePost,
} from "../../lib/company";

export default function PendingApprovalsPage() {
  const [posts, setPosts] = useState([]);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState("");
  const [message, setMessage] = useState("");
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [permissions, setPermissions] = useState(null);
  const { activeCompany, loading: companyLoading, error: companyError } =
    useActiveCompany();

  useEffect(() => {
    let cancelled = false;

    if (!activeCompany?.companyId) {
      setPermissions(null);
      return undefined;
    }

    getCompany(activeCompany.companyId)
      .then((data) => {
        if (cancelled) return;
        setPermissions(
          Array.isArray(data?.membership?.permissions)
            ? data.membership.permissions
            : []
        );
      })
      .catch(() => {
        if (!cancelled) setPermissions([]);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCompany?.companyId]);

  // Fall back to the role while permissions are loading so the page does not
  // flash disabled controls for owners/admins.
  const canReview = permissions
    ? permissions.includes("posts.approve") || permissions.includes("posts.reject")
    : ["owner", "admin"].includes(activeCompany?.role);
  const canEdit = permissions
    ? canReview && permissions.includes("posts.edit")
    : canReview;

  const loadPosts = async () => {
    if (!activeCompany?.companyId) {
      setPosts([]);
      setLoadingPosts(false);
      setMessage("Select or create a company to review posts.");
      return;
    }

    setLoadingPosts(true);
    setMessage("");

    try {
      const data = await getPosts(activeCompany.companyId, {
        status: "pending_approval",
        limit: 100,
      });
      setPosts(Array.isArray(data?.posts) ? data.posts : []);
    } catch (error) {
      setPosts([]);
      setMessage(error.message || "Could not load pending posts.");
    } finally {
      setLoadingPosts(false);
    }
  };

  useEffect(() => {
    loadPosts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.companyId]);

  function startEditing(post) {
    if (!canEdit) return;
    setEditingId(post.id);
    setEditContent(post.content);
    setMessage("");
  }

  async function saveEdit(postId) {
    setMessage("");

    try {
      await updatePost(activeCompany.companyId, postId, {
        content: editContent,
      });
      setEditingId(null);
      setEditContent("");
      setMessage("Post updated successfully.");
      await loadPosts();
    } catch (error) {
      setMessage(error.message || "Could not update post.");
    }
  }

  async function reviewPostAction(post, action) {
    if (!canReview) return;

    setMessage("");

    try {
      if (action === "approved") {
        await approvePost(activeCompany.companyId, post.id);
      } else {
        await rejectPost(activeCompany.companyId, post.id);
      }

      setMessage(
        action === "approved"
          ? "Post approved. It has NOT been published."
          : "Post rejected."
      );
      await loadPosts();
    } catch (error) {
      setMessage(error.message || "Could not review post.");
    }
  }

  const filteredPosts = posts.filter((post) => {
    const query = search.toLowerCase();

    return (
      post.topic?.toLowerCase().includes(query) ||
      post.content?.toLowerCase().includes(query) ||
      post.platform?.toLowerCase().includes(query) ||
      (post.platforms || []).join(" ").toLowerCase().includes(query)
    );
  });

  return (
    <RequireAuth requiredRole="any">
      <main className="min-h-screen bg-slate-50 p-4 text-slate-800 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-200 sm:p-8">
        <div className="mx-auto max-w-6xl">

          {/* Header */}
          <div className="mb-8">
            <Link
              href="/"
              className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
            >
              <ArrowLeft size={17} />
              Back to Dashboard
            </Link>

            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-100 p-3 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
                <ClipboardCheck size={25} />
              </div>

              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                  Pending Approvals
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Review generated content before it can be published.
                </p>
              </div>
            </div>
          </div>

          {companyLoading && (
            <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
              Loading pending posts...
            </div>
          )}

          {companyError && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {companyError}
            </div>
          )}

          {/* Summary */}
          <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <Clock3 className="text-amber-600 dark:text-amber-400" size={22} />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Waiting for review
                </p>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {posts.length}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="text-green-600 dark:text-green-400" size={22} />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Approval rule
                </p>
              </div>
              <p className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
                Manual review
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <FileText className="text-blue-600 dark:text-blue-400" size={22} />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Publication
                </p>
              </div>
              <p className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
                Not automatic
              </p>
            </div>
          </section>

          {/* Search */}
          <div className="mb-6 flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900">
            <Search size={19} className="text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by topic, content or platform..."
              className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          {message && (
            <div className="mb-5 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
              {message}
            </div>
          )}

          {/* Posts */}
          <section className="space-y-5" aria-busy={loadingPosts}>
            {loadingPosts ? (
              <>
                <span className="sr-only">Loading pending posts...</span>
                <div aria-hidden="true" className="space-y-5">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <article key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <Skeleton className="h-5 w-48" />
                          <Skeleton className="mt-2 h-3 w-32" />
                        </div>
                        <Skeleton className="h-6 w-16 rounded-full" />
                      </div>
                      <Skeleton className="h-32 w-full rounded-xl" />
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <Skeleton className="h-3 w-24" />
                        <div className="flex gap-2">
                          <Skeleton className="h-9 w-20 rounded-lg" />
                          <Skeleton className="h-9 w-20 rounded-lg" />
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            ) : filteredPosts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900">
                <ClipboardCheck
                  size={40}
                  className="mx-auto mb-4 text-slate-300 dark:text-slate-600"
                />
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                  No pending posts found
                </h2>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  Generate content and save it for approval.
                </p>
                <Link
                  href="/ai-generator"
                  className="mt-5 inline-flex items-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Open AI Generator
                </Link>
              </div>
            ) : (
              filteredPosts.map((post) => (
                <article
                  key={post.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900 sm:p-6"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-bold text-slate-900 dark:text-white">
                        {post.topic || "Untitled post"}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {post.platform} · {post.contentType} · {post.language}
                      </p>
                    </div>

                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                      Pending
                    </span>
                  </div>

                  {editingId === post.id ? (
                    <textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      rows={10}
                      className="w-full rounded-xl border border-blue-300 bg-white p-4 text-sm leading-7 text-slate-800 outline-none transition focus:ring-2 focus:ring-blue-100 dark:border-blue-800 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900"
                    />
                  ) : (
                    <div className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-7 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {post.content}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-400 dark:text-slate-500">
                      Created:{" "}
                      {post.createdAt
                        ? new Date(post.createdAt).toLocaleString()
                        : "Unknown"}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {editingId === post.id ? (
                        <>
                          <button
                            onClick={() => {
                              setEditingId(null);
                              setEditContent("");
                            }}
                            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Cancel
                          </button>

                          <button
                            onClick={() => saveEdit(post.id)}
                            disabled={!canEdit}
                            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <Save size={16} />
                            Save Changes
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => startEditing(post)}
                            disabled={!canEdit}
                            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => reviewPostAction(post, "rejected")}
                            disabled={!canReview}
                            className="flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50"
                          >
                            <XCircle size={16} />
                            Reject
                          </button>

                          <button
                            onClick={() => reviewPostAction(post, "approved")}
                            disabled={!canReview}
                            className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <CheckCircle2 size={16} />
                            Approve
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              ))
            )}
          </section>
        </div>
      </main>
    </RequireAuth>
  );
}
