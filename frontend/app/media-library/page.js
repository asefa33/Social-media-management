"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Upload,
  FolderPlus,
  Search,
  Grid3x3,
  List,
  Image as ImageIcon,
  Video,
  FileText,
  MoreVertical,
  Trash2,
  Edit2,
  FolderOpen,
  ArrowLeft,
  X,
  Plus,
  Tag,
  Filter,
  Download,
  Eye,
  Folder as FolderIcon,
} from "lucide-react";
import RequireAuth from "../../components/auth/RequireAuth";
import { useActiveCompany } from "../../lib/useActiveCompany";
import {
  uploadMedia,
  listMedia,
  updateMedia,
  deleteMedia,
  createFolder,
  listFolders,
  updateFolder,
  deleteFolder,
  getMediaStats,
} from "../../lib/media";

export default function MediaLibraryPage() {
  const { activeCompany, loading: companyLoading } = useActiveCompany();

  // View state
  const [viewMode, setViewMode] = useState("grid"); // grid | list
  const [currentFolderId, setCurrentFolderId] = useState("root");

  // Data state
  const [media, setMedia] = useState([]);
  const [folders, setFolders] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  // Filters
  const [mediaTypeFilter, setMediaTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [tagFilter, setTagFilter] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(24);

  // Modals
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [showMediaDetailModal, setShowMediaDetailModal] = useState(false);
  const [showEditMediaModal, setShowEditMediaModal] = useState(false);
  const [showEditFolderModal, setShowEditFolderModal] = useState(false);

  // Selected items
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]);

  // File upload
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({});

  // Load media and folders
  const loadData = useCallback(async () => {
    if (!activeCompany?.companyId) return;

    setLoading(true);
    try {
      const [mediaData, foldersData, statsData] = await Promise.all([
        listMedia(activeCompany.companyId, {
          folderId: currentFolderId,
          mediaType: mediaTypeFilter,
          search: searchQuery.trim() || undefined,
          tags: tagFilter.trim() || undefined,
          page,
          limit,
        }),
        listFolders(
          activeCompany.companyId,
          currentFolderId === "root" ? "root" : currentFolderId
        ),
        getMediaStats(activeCompany.companyId),
      ]);

      setMedia(mediaData.media || []);
      setTotal(mediaData.total || 0);
      setFolders(foldersData.folders || []);
      setStats(statsData);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }, [
    activeCompany?.companyId,
    currentFolderId,
    mediaTypeFilter,
    searchQuery,
    tagFilter,
    page,
    limit,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle file upload
  const handleFileSelect = async (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    if (!activeCompany?.companyId) {
      setMessage("Select a company first");
      return;
    }

    setUploading(true);
    setMessage("");

    for (const file of files) {
      try {
        setUploadProgress((prev) => ({ ...prev, [file.name]: 0 }));

        await uploadMedia(activeCompany.companyId, file, {
          folderId:
            currentFolderId === "root" || currentFolderId === "all"
              ? null
              : currentFolderId,
        });

        setUploadProgress((prev) => ({ ...prev, [file.name]: 100 }));
      } catch (error) {
        setMessage(`Failed to upload ${file.name}: ${error.message}`);
      }
    }

    setUploadProgress({});
    setUploading(false);
    setShowUploadModal(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    loadData();
  };

  // Create folder
  const handleCreateFolder = async (folderData) => {
    if (!activeCompany?.companyId) return;

    try {
      await createFolder(activeCompany.companyId, {
        ...folderData,
        parentId:
          currentFolderId === "root" || currentFolderId === "all"
            ? null
            : currentFolderId,
      });
      setShowFolderModal(false);
      setMessage("Folder created successfully");
      loadData();
    } catch (error) {
      setMessage(error.message);
    }
  };

  // Delete media
  const handleDeleteMedia = async (mediaId) => {
    if (!activeCompany?.companyId) return;
    if (!confirm("Are you sure you want to delete this media file?")) return;

    try {
      await deleteMedia(activeCompany.companyId, mediaId);
      setMessage("Media deleted successfully");
      setShowMediaDetailModal(false);
      setSelectedMedia(null);
      loadData();
    } catch (error) {
      setMessage(error.message);
    }
  };

  // Update media
  const handleUpdateMedia = async (mediaId, updates) => {
    if (!activeCompany?.companyId) return;

    try {
      await updateMedia(activeCompany.companyId, mediaId, updates);
      setMessage("Media updated successfully");
      setShowEditMediaModal(false);
      setSelectedMedia(null);
      loadData();
    } catch (error) {
      setMessage(error.message);
    }
  };

  // Delete folder
  const handleDeleteFolder = async (folderId) => {
    if (!activeCompany?.companyId) return;
    if (!confirm("Are you sure you want to delete this folder? All media will be moved to root.")) return;

    try {
      await deleteFolder(activeCompany.companyId, folderId);
      setMessage("Folder deleted successfully");
      setShowEditFolderModal(false);
      setSelectedFolder(null);
      loadData();
    } catch (error) {
      setMessage(error.message);
    }
  };

  // Update folder
  const handleUpdateFolder = async (folderId, updates) => {
    if (!activeCompany?.companyId) return;

    try {
      await updateFolder(activeCompany.companyId, folderId, updates);
      setMessage("Folder updated successfully");
      setShowEditFolderModal(false);
      setSelectedFolder(null);
      loadData();
    } catch (error) {
      setMessage(error.message);
    }
  };

  // Navigate to folder
  const handleFolderClick = (folderId) => {
    setCurrentFolderId(folderId);
    setPage(1);
  };

  // Format file size
  const formatFileSize = (bytes) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  // Get media icon
  const getMediaIcon = (mediaType) => {
    switch (mediaType) {
      case "image":
        return <ImageIcon size={20} />;
      case "video":
        return <Video size={20} />;
      case "document":
        return <FileText size={20} />;
      default:
        return <FileText size={20} />;
    }
  };

  if (companyLoading) {
    return (
      <RequireAuth requiredRole="any">
        <div className="flex min-h-screen items-center justify-center bg-slate-950">
          <div className="text-center">
            <div className="mb-4 inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-600 border-r-transparent"></div>
            <p className="text-slate-400">Loading...</p>
          </div>
        </div>
      </RequireAuth>
    );
  }

  return (
    <RequireAuth requiredRole="any">
      <main className="min-h-screen bg-slate-950 p-4 text-slate-200 sm:p-8">
        <div className="mx-auto max-w-7xl">
          {/* Header */}
          <div className="mb-8">
            <Link
              href="/"
              className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-blue-400"
            >
              <ArrowLeft size={17} />
              Back to Dashboard
            </Link>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-blue-600 p-3 text-white">
                  <ImageIcon size={25} />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-white">
                    Media Library
                  </h1>
                  <p className="text-sm text-slate-400">
                    {stats
                      ? `${stats.totalMedia} files • ${stats.totalFolders} folders • ${stats.totalSizeMB} MB`
                      : "Manage your media files"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowFolderModal(true)}
                  className="flex items-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
                >
                  <FolderPlus size={18} />
                  New Folder
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  <Upload size={18} />
                  {uploading ? "Uploading..." : "Upload Files"}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* Message */}
          {message && (
            <div className="mb-6 rounded-lg border border-blue-900/50 bg-blue-900/20 p-4">
              <p className="text-sm text-blue-200">{message}</p>
            </div>
          )}

          {/* Toolbar */}
          <div className="mb-6 flex flex-wrap items-center gap-4">
            {/* Search */}
            <div className="relative flex-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                size={18}
              />
              <input
                type="text"
                placeholder="Search media..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 py-2 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            {/* Media Type Filter */}
            <select
              value={mediaTypeFilter}
              onChange={(e) => {
                setMediaTypeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="all">All Types</option>
              <option value="image">Images</option>
              <option value="video">Videos</option>
              <option value="document">Documents</option>
              <option value="other">Other</option>
            </select>

            {/* View Mode Toggle */}
            <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 p-1">
              <button
                onClick={() => setViewMode("grid")}
                className={`rounded px-3 py-1.5 text-sm transition ${
                  viewMode === "grid"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Grid3x3 size={16} />
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`rounded px-3 py-1.5 text-sm transition ${
                  viewMode === "list"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <List size={16} />
              </button>
            </div>
          </div>

          {/* Folders */}
          {folders.length > 0 && (
            <div className="mb-6">
              <h2 className="mb-3 text-sm font-semibold text-slate-400">
                FOLDERS
              </h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    onClick={() => handleFolderClick(folder.id)}
                    className="group relative cursor-pointer rounded-lg border border-slate-700 bg-slate-800 p-4 transition hover:border-blue-500 hover:bg-slate-750"
                  >
                    <div className="mb-2 flex items-start justify-between">
                      <FolderIcon
                        size={32}
                        className="text-blue-400"
                        style={{ color: folder.color }}
                      />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedFolder(folder);
                          setShowEditFolderModal(true);
                        }}
                        className="opacity-0 transition group-hover:opacity-100"
                      >
                        <MoreVertical size={16} className="text-slate-400" />
                      </button>
                    </div>
                    <p className="truncate text-sm font-medium text-white">
                      {folder.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {folder.mediaCount || 0} files
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Media Grid/List */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="text-center">
                <div className="mb-4 inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-600 border-r-transparent"></div>
                <p className="text-slate-400">Loading media...</p>
              </div>
            </div>
          ) : media.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-700 py-20">
              <ImageIcon size={48} className="mb-4 text-slate-600" />
              <p className="mb-2 text-lg font-medium text-slate-400">
                No media files yet
              </p>
              <p className="mb-4 text-sm text-slate-500">
                Upload your first file to get started
              </p>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
              >
                <Upload size={18} />
                Upload Files
              </button>
            </div>
          ) : (
            <>
              {viewMode === "grid" ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {media.map((item) => (
                    <MediaCard
                      key={item.id}
                      media={item}
                      onClick={() => {
                        setSelectedMedia(item);
                        setShowMediaDetailModal(true);
                      }}
                      onEdit={() => {
                        setSelectedMedia(item);
                        setShowEditMediaModal(true);
                      }}
                      onDelete={() => handleDeleteMedia(item.id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {media.map((item) => (
                    <MediaListItem
                      key={item.id}
                      media={item}
                      onClick={() => {
                        setSelectedMedia(item);
                        setShowMediaDetailModal(true);
                      }}
                      onEdit={() => {
                        setSelectedMedia(item);
                        setShowEditMediaModal(true);
                      }}
                      onDelete={() => handleDeleteMedia(item.id)}
                      formatFileSize={formatFileSize}
                      getMediaIcon={getMediaIcon}
                    />
                  ))}
                </div>
              )}

              {/* Pagination */}
              {total > limit && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-white transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-slate-400">
                    Page {page} of {Math.ceil(total / limit)}
                  </span>
                  <button
                    onClick={() =>
                      setPage((p) => Math.min(Math.ceil(total / limit), p + 1))
                    }
                    disabled={page >= Math.ceil(total / limit)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-white transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modals */}
        {showFolderModal && (
          <CreateFolderModal
            onClose={() => setShowFolderModal(false)}
            onSubmit={handleCreateFolder}
          />
        )}

        {showMediaDetailModal && selectedMedia && (
          <MediaDetailModal
            media={selectedMedia}
            onClose={() => {
              setShowMediaDetailModal(false);
              setSelectedMedia(null);
            }}
            onEdit={() => {
              setShowMediaDetailModal(false);
              setShowEditMediaModal(true);
            }}
            onDelete={() => handleDeleteMedia(selectedMedia.id)}
            formatFileSize={formatFileSize}
          />
        )}

        {showEditMediaModal && selectedMedia && (
          <EditMediaModal
            media={selectedMedia}
            folders={folders}
            onClose={() => {
              setShowEditMediaModal(false);
              setSelectedMedia(null);
            }}
            onSubmit={(updates) =>
              handleUpdateMedia(selectedMedia.id, updates)
            }
          />
        )}

        {showEditFolderModal && selectedFolder && (
          <EditFolderModal
            folder={selectedFolder}
            onClose={() => {
              setShowEditFolderModal(false);
              setSelectedFolder(null);
            }}
            onSubmit={(updates) =>
              handleUpdateFolder(selectedFolder.id, updates)
            }
            onDelete={() => handleDeleteFolder(selectedFolder.id)}
          />
        )}
      </main>
    </RequireAuth>
  );
}

// Media Card Component
function MediaCard({ media, onClick, onEdit, onDelete }) {
  const [showMenu, setShowMenu] = useState(false);

  return (
    <div
      className="group relative aspect-square cursor-pointer overflow-hidden rounded-lg border border-slate-700 bg-slate-800 transition hover:border-blue-500"
      onClick={onClick}
    >
      {media.mediaType === "image" ? (
        <img
          src={media.url}
          alt={media.altText || media.originalFilename}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-slate-900">
          {media.mediaType === "video" ? (
            <Video size={48} className="text-slate-600" />
          ) : media.mediaType === "document" ? (
            <FileText size={48} className="text-slate-600" />
          ) : (
            <FileText size={48} className="text-slate-600" />
          )}
        </div>
      )}

      {/* Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 transition group-hover:opacity-100">
        <div className="absolute bottom-0 left-0 right-0 p-3">
          <p className="truncate text-xs font-medium text-white">
            {media.originalFilename}
          </p>
        </div>
        <div className="absolute right-2 top-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowMenu(!showMenu);
            }}
            className="rounded-lg bg-black/50 p-1.5 text-white backdrop-blur-sm transition hover:bg-black/70"
          >
            <MoreVertical size={16} />
          </button>

          {showMenu && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-full mt-1 w-40 rounded-lg border border-slate-700 bg-slate-800 py-1 shadow-xl"
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                  setShowMenu(false);
                }}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                <Edit2 size={14} />
                Edit
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                  setShowMenu(false);
                }}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-red-400 transition hover:bg-slate-700"
              >
                <Trash2 size={14} />
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Media List Item Component
function MediaListItem({ media, onClick, onEdit, onDelete, formatFileSize, getMediaIcon }) {
  const [showMenu, setShowMenu] = useState(false);

  return (
    <div
      className="flex cursor-pointer items-center gap-4 rounded-lg border border-slate-700 bg-slate-800 p-4 transition hover:border-blue-500 hover:bg-slate-750"
      onClick={onClick}
    >
      {/* Thumbnail */}
      <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center overflow-hidden rounded bg-slate-900">
        {media.mediaType === "image" ? (
          <img
            src={media.url}
            alt={media.altText || media.originalFilename}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="text-slate-500">{getMediaIcon(media.mediaType)}</div>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="truncate text-sm font-medium text-white">
          {media.originalFilename}
        </p>
        <p className="text-xs text-slate-500">
          {formatFileSize(media.fileSize)} • {new Date(media.createdAt).toLocaleDateString()}
        </p>
      </div>

      {/* Tags */}
      {media.tags && media.tags.length > 0 && (
        <div className="hidden md:flex items-center gap-2">
          {media.tags.slice(0, 3).map((tag, idx) => (
            <span
              key={idx}
              className="rounded-full bg-blue-900/30 px-2 py-1 text-xs text-blue-300"
            >
              {tag}
            </span>
          ))}
          {media.tags.length > 3 && (
            <span className="text-xs text-slate-500">
              +{media.tags.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="relative flex items-center gap-2">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setShowMenu(!showMenu);
          }}
          className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-700 hover:text-white"
        >
          <MoreVertical size={18} />
        </button>

        {showMenu && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full z-10 mt-1 w-40 rounded-lg border border-slate-700 bg-slate-800 py-1 shadow-xl"
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
                setShowMenu(false);
              }}
              className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-slate-300 transition hover:bg-slate-700 hover:text-white"
            >
              <Edit2 size={14} />
              Edit
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
                setShowMenu(false);
              }}
              className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-red-400 transition hover:bg-slate-700"
            >
              <Trash2 size={14} />
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Create Folder Modal
function CreateFolderModal({ onClose, onSubmit }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#6366f1");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({ name: name.trim(), description: description.trim(), color });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl bg-slate-800 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Create Folder</h2>
          <button
            onClick={onClose}
            className="text-slate-400 transition hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Folder Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Product Images"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              required
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Description (optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Folder description..."
              rows={3}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Color
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-10 w-20 rounded-lg border border-slate-700 bg-slate-900 cursor-pointer"
              />
              <span className="text-sm text-slate-400">{color}</span>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              Create Folder
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Media Detail Modal
function MediaDetailModal({ media, onClose, onEdit, onDelete, formatFileSize }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-xl bg-slate-800 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700 p-6">
          <h2 className="text-lg font-semibold text-white">Media Details</h2>
          <button
            onClick={onClose}
            className="text-slate-400 transition hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6">
          {/* Preview */}
          <div className="mb-6 flex items-center justify-center rounded-lg bg-slate-900 p-4">
            {media.mediaType === "image" ? (
              <img
                src={media.url}
                alt={media.altText || media.originalFilename}
                className="max-h-96 rounded"
              />
            ) : media.mediaType === "video" ? (
              <video src={media.url} controls className="max-h-96 rounded" />
            ) : (
              <div className="flex flex-col items-center gap-4 py-12">
                <FileText size={64} className="text-slate-600" />
                <p className="text-sm text-slate-400">Preview not available</p>
              </div>
            )}
          </div>

          {/* Info */}
          <div className="space-y-4">
            <div>
              <p className="mb-1 text-xs font-medium text-slate-500">
                FILENAME
              </p>
              <p className="text-sm text-white">{media.originalFilename}</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="mb-1 text-xs font-medium text-slate-500">SIZE</p>
                <p className="text-sm text-white">
                  {formatFileSize(media.fileSize)}
                </p>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-slate-500">TYPE</p>
                <p className="text-sm capitalize text-white">
                  {media.mediaType}
                </p>
              </div>
            </div>

            {media.dimensions && (
              <div>
                <p className="mb-1 text-xs font-medium text-slate-500">
                  DIMENSIONS
                </p>
                <p className="text-sm text-white">
                  {media.dimensions.width} × {media.dimensions.height} px
                </p>
              </div>
            )}

            {media.description && (
              <div>
                <p className="mb-1 text-xs font-medium text-slate-500">
                  DESCRIPTION
                </p>
                <p className="text-sm text-white">{media.description}</p>
              </div>
            )}

            {media.tags && media.tags.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-slate-500">TAGS</p>
                <div className="flex flex-wrap gap-2">
                  {media.tags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="rounded-full bg-blue-900/30 px-3 py-1 text-xs text-blue-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-1 text-xs font-medium text-slate-500">
                UPLOADED
              </p>
              <p className="text-sm text-white">
                {new Date(media.createdAt).toLocaleString()}
              </p>
            </div>

            <div>
              <p className="mb-1 text-xs font-medium text-slate-500">
                USAGE COUNT
              </p>
              <p className="text-sm text-white">
                Used in {media.usageCount || 0} posts
              </p>
            </div>
          </div>
        </div>

        <div className="flex gap-3 border-t border-slate-700 p-6">
          <button
            onClick={onEdit}
            className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            <Edit2 size={16} />
            Edit
          </button>
          <a
            href={media.url}
            download
            className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            <Download size={16} />
            Download
          </a>
          <button
            onClick={onDelete}
            className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700"
          >
            <Trash2 size={16} />
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// Edit Media Modal
function EditMediaModal({ media, folders, onClose, onSubmit }) {
  const [description, setDescription] = useState(media.description || "");
  const [altText, setAltText] = useState(media.altText || "");
  const [tags, setTags] = useState((media.tags || []).join(", "));
  const [folderId, setFolderId] = useState(media.folderId || "");

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      description: description.trim(),
      altText: altText.trim(),
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      folderId: folderId || null,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl bg-slate-800 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Edit Media</h2>
          <button
            onClick={onClose}
            className="text-slate-400 transition hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Media description..."
              rows={3}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Alt Text (for images)
            </label>
            <input
              type="text"
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder="Alt text for accessibility..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Tags (comma-separated)
            </label>
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="e.g., product, banner, campaign"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Folder
            </label>
            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="">Root (No Folder)</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Edit Folder Modal
function EditFolderModal({ folder, onClose, onSubmit, onDelete }) {
  const [name, setName] = useState(folder.name || "");
  const [description, setDescription] = useState(folder.description || "");
  const [color, setColor] = useState(folder.color || "#6366f1");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({ name: name.trim(), description: description.trim(), color });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl bg-slate-800 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Edit Folder</h2>
          <button
            onClick={onClose}
            className="text-slate-400 transition hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Folder Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Folder name..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              required
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Folder description..."
              rows={3}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-300">
              Color
            </label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-10 w-20 rounded-lg border border-slate-700 bg-slate-900 cursor-pointer"
              />
              <span className="text-sm text-slate-400">{color}</span>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onDelete}
              className="rounded-lg border border-red-700 bg-red-900/20 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-900/30"
            >
              Delete Folder
            </button>
            <div className="flex-1" />
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
