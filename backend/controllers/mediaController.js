const mongoose = require("mongoose");
const Media = require("../models/Media");
const MediaFolder = require("../models/MediaFolder");
const { saveFile, deleteFile } = require("../services/storageService");
const { validateFileSize, getMediaType } = require("../middleware/uploadMiddleware");

// Sharp is optional - only used for image dimension extraction
let sharp = null;
try {
  sharp = require("sharp");
} catch (error) {
  console.warn("⚠️ Sharp not installed - image dimensions will not be extracted");
  console.warn("   To enable dimension extraction: npm install sharp");
}

/**
 * Serialize media object for API response
 */
const serializeMedia = (media) => {
  const obj = media.toObject ? media.toObject() : media;

  return {
    id: obj._id,
    companyId: obj.companyId,
    uploadedBy: obj.uploadedBy,
    originalFilename: obj.originalFilename,
    filename: obj.filename,
    url: obj.url,
    mimeType: obj.mimeType,
    fileSize: obj.fileSize,
    mediaType: obj.mediaType,
    dimensions: obj.dimensions || null,
    duration: obj.duration || null,
    folderId: obj.folderId || null,
    tags: obj.tags || [],
    description: obj.description || "",
    altText: obj.altText || "",
    isActive: obj.isActive,
    usageCount: obj.usageCount || 0,
    lastUsedAt: obj.lastUsedAt || null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

/**
 * Serialize folder object
 */
const serializeFolder = (folder) => {
  const obj = folder.toObject ? folder.toObject() : folder;

  return {
    id: obj._id,
    companyId: obj.companyId,
    name: obj.name,
    description: obj.description || "",
    parentId: obj.parentId || null,
    color: obj.color || "#6366f1",
    icon: obj.icon || "Folder",
    isActive: obj.isActive,
    createdBy: obj.createdBy,
    order: obj.order || 0,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

/**
 * Extract image dimensions using sharp (if available)
 */
async function extractImageDimensions(buffer) {
  if (!sharp) {
    return null; // Sharp not installed
  }

  try {
    const metadata = await sharp(buffer).metadata();
    return {
      width: metadata.width,
      height: metadata.height,
    };
  } catch {
    return null;
  }
}

/**
 * Upload media file
 * POST /api/companies/:companyId/media
 */
exports.uploadMedia = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    // Validate file size
    try {
      validateFileSize(req.file);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    // Extract metadata from body
    const { folderId, tags, description, altText } = req.body;

    // Validate folderId if provided
    if (folderId && folderId !== "null" && folderId !== "") {
      if (!mongoose.isValidObjectId(folderId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid folder ID",
        });
      }

      const folder = await MediaFolder.findOne({
        _id: folderId,
        companyId: req.params.companyId,
        isActive: true,
      });

      if (!folder) {
        return res.status(404).json({
          success: false,
          message: "Folder not found",
        });
      }
    }

    // Save file to storage
    const storageData = await saveFile(
      req.file.buffer,
      req.file.originalname,
      req.params.companyId
    );

    // Get media type
    const mediaType = getMediaType(req.file.mimetype);

    // Extract dimensions for images
    let dimensions = null;
    if (mediaType === "image") {
      dimensions = await extractImageDimensions(req.file.buffer);
    }

    // Parse tags
    let parsedTags = [];
    if (tags) {
      try {
        parsedTags = typeof tags === "string" ? JSON.parse(tags) : tags;
        if (!Array.isArray(parsedTags)) parsedTags = [];
      } catch {
        parsedTags = [];
      }
    }

    // Create media record
    const media = await Media.create({
      companyId: req.params.companyId,
      uploadedBy: req.user._id,
      originalFilename: req.file.originalname,
      filename: storageData.filename,
      storagePath: storageData.storagePath,
      url: storageData.url,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      mediaType,
      dimensions,
      folderId: folderId && folderId !== "null" && folderId !== "" ? folderId : null,
      tags: parsedTags,
      description: description || "",
      altText: altText || "",
    });

    return res.status(201).json({
      success: true,
      message: "Media uploaded successfully",
      data: { media: serializeMedia(media) },
    });
  } catch (error) {
    console.error("Upload media error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to upload media",
    });
  }
};

/**
 * List media files
 * GET /api/companies/:companyId/media
 */
exports.listMedia = async (req, res) => {
  try {
    const {
      folderId,
      mediaType,
      tags,
      search,
      page = 1,
      limit = 24,
    } = req.query;

    const filter = {
      companyId: req.params.companyId,
      isActive: true,
    };

    // Filter by folder
    if (folderId === "root") {
      filter.folderId = null;
    } else if (folderId && folderId !== "all") {
      if (!mongoose.isValidObjectId(folderId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid folder ID",
        });
      }
      filter.folderId = folderId;
    }

    // Filter by media type
    if (mediaType && mediaType !== "all") {
      filter.mediaType = mediaType;
    }

    // Filter by tags
    if (tags) {
      const tagArray = tags.split(",").map((tag) => tag.trim().toLowerCase());
      filter.tags = { $in: tagArray };
    }

    // Search
    if (search && search.trim()) {
      filter.$text = { $search: search.trim() };
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));

    const [media, total] = await Promise.all([
      Media.find(filter)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Media.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: {
        media: media.map(serializeMedia),
        total,
        page: pageNum,
        limit: limitNum,
      },
    });
  } catch (error) {
    console.error("List media error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load media",
    });
  }
};

/**
 * Get single media item
 * GET /api/companies/:companyId/media/:mediaId
 */
exports.getMedia = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.mediaId)) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    const media = await Media.findOne({
      _id: req.params.mediaId,
      companyId: req.params.companyId,
    }).lean();

    if (!media) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    return res.json({
      success: true,
      data: { media: serializeMedia(media) },
    });
  } catch (error) {
    console.error("Get media error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load media",
    });
  }
};

/**
 * Update media metadata
 * PATCH /api/companies/:companyId/media/:mediaId
 */
exports.updateMedia = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.mediaId)) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    const media = await Media.findOne({
      _id: req.params.mediaId,
      companyId: req.params.companyId,
    });

    if (!media) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    const { folderId, tags, description, altText } = req.body;

    // Update allowed fields
    if (folderId !== undefined) {
      if (folderId === null || folderId === "null" || folderId === "") {
        media.folderId = null;
      } else {
        if (!mongoose.isValidObjectId(folderId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid folder ID",
          });
        }

        const folder = await MediaFolder.findOne({
          _id: folderId,
          companyId: req.params.companyId,
          isActive: true,
        });

        if (!folder) {
          return res.status(404).json({
            success: false,
            message: "Folder not found",
          });
        }

        media.folderId = folderId;
      }
    }

    if (tags !== undefined) {
      if (Array.isArray(tags)) {
        media.tags = tags.slice(0, 20).map((tag) => String(tag).trim().toLowerCase());
      }
    }

    if (description !== undefined) {
      media.description = String(description).trim().substring(0, 500);
    }

    if (altText !== undefined) {
      media.altText = String(altText).trim().substring(0, 255);
    }

    await media.save();

    return res.json({
      success: true,
      message: "Media updated successfully",
      data: { media: serializeMedia(media) },
    });
  } catch (error) {
    console.error("Update media error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update media",
    });
  }
};

/**
 * Delete media file
 * DELETE /api/companies/:companyId/media/:mediaId
 */
exports.deleteMedia = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.mediaId)) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    const media = await Media.findOne({
      _id: req.params.mediaId,
      companyId: req.params.companyId,
    });

    if (!media) {
      return res.status(404).json({
        success: false,
        message: "Media not found",
      });
    }

    // Soft delete - mark as inactive
    media.isActive = false;
    await media.save();

    // Optionally delete file from storage (uncomment if needed)
    // await deleteFile(media.storagePath);

    return res.json({
      success: true,
      message: "Media deleted successfully",
    });
  } catch (error) {
    console.error("Delete media error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete media",
    });
  }
};

/**
 * Create media folder
 * POST /api/companies/:companyId/media-folders
 */
exports.createFolder = async (req, res) => {
  try {
    const { name, description, parentId, color, icon } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Folder name is required",
      });
    }

    // Validate parentId if provided
    if (parentId && parentId !== "null" && parentId !== "") {
      if (!mongoose.isValidObjectId(parentId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid parent folder ID",
        });
      }

      const parentFolder = await MediaFolder.findOne({
        _id: parentId,
        companyId: req.params.companyId,
        isActive: true,
      });

      if (!parentFolder) {
        return res.status(404).json({
          success: false,
          message: "Parent folder not found",
        });
      }
    }

    // Check for duplicate folder name
    const existing = await MediaFolder.findOne({
      companyId: req.params.companyId,
      parentId: parentId && parentId !== "null" && parentId !== "" ? parentId : null,
      name: name.trim(),
      isActive: true,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Folder with this name already exists",
      });
    }

    const folder = await MediaFolder.create({
      companyId: req.params.companyId,
      name: name.trim(),
      description: description || "",
      parentId: parentId && parentId !== "null" && parentId !== "" ? parentId : null,
      color: color || "#6366f1",
      icon: icon || "Folder",
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Folder created successfully",
      data: { folder: serializeFolder(folder) },
    });
  } catch (error) {
    console.error("Create folder error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create folder",
    });
  }
};

/**
 * List media folders
 * GET /api/companies/:companyId/media-folders
 */
exports.listFolders = async (req, res) => {
  try {
    const { parentId } = req.query;

    const filter = {
      companyId: req.params.companyId,
      isActive: true,
    };

    if (parentId === "root") {
      filter.parentId = null;
    } else if (parentId && parentId !== "all") {
      if (!mongoose.isValidObjectId(parentId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid parent folder ID",
        });
      }
      filter.parentId = parentId;
    }

    const folders = await MediaFolder.find(filter)
      .sort({ order: 1, name: 1 })
      .lean();

    // Get media count for each folder
    const folderIds = folders.map((f) => f._id);
    const mediaCounts = await Media.aggregate([
      {
        $match: {
          companyId: new mongoose.Types.ObjectId(req.params.companyId),
          folderId: { $in: folderIds },
          isActive: true,
        },
      },
      {
        $group: {
          _id: "$folderId",
          count: { $sum: 1 },
        },
      },
    ]);

    const countMap = {};
    mediaCounts.forEach((item) => {
      countMap[item._id.toString()] = item.count;
    });

    const foldersWithCounts = folders.map((folder) => ({
      ...serializeFolder(folder),
      mediaCount: countMap[folder._id.toString()] || 0,
    }));

    return res.json({
      success: true,
      data: { folders: foldersWithCounts },
    });
  } catch (error) {
    console.error("List folders error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load folders",
    });
  }
};

/**
 * Update media folder
 * PATCH /api/companies/:companyId/media-folders/:folderId
 */
exports.updateFolder = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.folderId)) {
      return res.status(404).json({
        success: false,
        message: "Folder not found",
      });
    }

    const folder = await MediaFolder.findOne({
      _id: req.params.folderId,
      companyId: req.params.companyId,
    });

    if (!folder) {
      return res.status(404).json({
        success: false,
        message: "Folder not found",
      });
    }

    const { name, description, color, icon, order } = req.body;

    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (!trimmedName) {
        return res.status(400).json({
          success: false,
          message: "Folder name cannot be empty",
        });
      }

      // Check for duplicate name
      const existing = await MediaFolder.findOne({
        companyId: req.params.companyId,
        parentId: folder.parentId,
        name: trimmedName,
        isActive: true,
        _id: { $ne: req.params.folderId },
      });

      if (existing) {
        return res.status(409).json({
          success: false,
          message: "Folder with this name already exists",
        });
      }

      folder.name = trimmedName;
    }

    if (description !== undefined) {
      folder.description = String(description).trim().substring(0, 500);
    }

    if (color !== undefined) {
      folder.color = String(color).trim() || "#6366f1";
    }

    if (icon !== undefined) {
      folder.icon = String(icon).trim() || "Folder";
    }

    if (order !== undefined) {
      folder.order = parseInt(order, 10) || 0;
    }

    await folder.save();

    return res.json({
      success: true,
      message: "Folder updated successfully",
      data: { folder: serializeFolder(folder) },
    });
  } catch (error) {
    console.error("Update folder error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update folder",
    });
  }
};

/**
 * Delete media folder
 * DELETE /api/companies/:companyId/media-folders/:folderId
 */
exports.deleteFolder = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.folderId)) {
      return res.status(404).json({
        success: false,
        message: "Folder not found",
      });
    }

    const folder = await MediaFolder.findOne({
      _id: req.params.folderId,
      companyId: req.params.companyId,
    });

    if (!folder) {
      return res.status(404).json({
        success: false,
        message: "Folder not found",
      });
    }

    // Check if folder has subfolders
    const subfolderCount = await MediaFolder.countDocuments({
      parentId: req.params.folderId,
      isActive: true,
    });

    if (subfolderCount > 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot delete folder with subfolders",
      });
    }

    // Move all media in this folder to root (optional: or prevent deletion)
    await Media.updateMany(
      { folderId: req.params.folderId },
      { folderId: null }
    );

    // Soft delete
    folder.isActive = false;
    await folder.save();

    return res.json({
      success: true,
      message: "Folder deleted successfully",
    });
  } catch (error) {
    console.error("Delete folder error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete folder",
    });
  }
};

/**
 * Get media library stats
 * GET /api/companies/:companyId/media/stats
 */
exports.getMediaStats = async (req, res) => {
  try {
    const stats = await Media.aggregate([
      {
        $match: {
          companyId: new mongoose.Types.ObjectId(req.params.companyId),
          isActive: true,
        },
      },
      {
        $group: {
          _id: "$mediaType",
          count: { $sum: 1 },
          totalSize: { $sum: "$fileSize" },
        },
      },
    ]);

    const totalMedia = await Media.countDocuments({
      companyId: req.params.companyId,
      isActive: true,
    });

    const totalFolders = await MediaFolder.countDocuments({
      companyId: req.params.companyId,
      isActive: true,
    });

    const statsByType = {};
    let totalSize = 0;

    stats.forEach((stat) => {
      statsByType[stat._id] = {
        count: stat.count,
        totalSize: stat.totalSize,
      };
      totalSize += stat.totalSize;
    });

    return res.json({
      success: true,
      data: {
        totalMedia,
        totalFolders,
        totalSize,
        totalSizeMB: (totalSize / (1024 * 1024)).toFixed(2),
        byType: statsByType,
      },
    });
  } catch (error) {
    console.error("Get media stats error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load media stats",
    });
  }
};
