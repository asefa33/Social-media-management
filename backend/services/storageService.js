const fs = require("fs").promises;
const path = require("path");
const crypto = require("crypto");

/**
 * Storage Service
 * Handles file storage operations (local filesystem)
 * Can be extended to support cloud storage (S3, Cloudinary, etc.)
 */

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "../uploads");
const BASE_URL = process.env.BASE_URL || "http://localhost:5000";

/**
 * Initialize storage directory
 */
async function initializeStorage() {
  try {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    console.log("✅ Storage directory initialized:", UPLOAD_DIR);
  } catch (error) {
    console.error("❌ Failed to initialize storage directory:", error.message);
    throw error;
  }
}

/**
 * Generate unique filename with extension
 */
function generateUniqueFilename(originalFilename) {
  const ext = path.extname(originalFilename).toLowerCase();
  const timestamp = Date.now();
  const randomHash = crypto.randomBytes(8).toString("hex");
  return `${timestamp}-${randomHash}${ext}`;
}

/**
 * Save file to storage
 * @param {Buffer} buffer - File buffer
 * @param {string} originalFilename - Original filename
 * @param {string} companyId - Company ID for organization
 * @returns {Promise<Object>} Storage metadata
 */
async function saveFile(buffer, originalFilename, companyId) {
  try {
    // Create company-specific directory
    const companyDir = path.join(UPLOAD_DIR, companyId);
    await fs.mkdir(companyDir, { recursive: true });

    // Generate unique filename
    const filename = generateUniqueFilename(originalFilename);
    const storagePath = path.join(companyDir, filename);
    const relativePath = path.join(companyId, filename);

    // Write file to disk
    await fs.writeFile(storagePath, buffer);

    // Generate public URL
    const url = `${BASE_URL}/uploads/${relativePath.replace(/\\/g, "/")}`;

    return {
      filename,
      storagePath: relativePath,
      url,
    };
  } catch (error) {
    console.error("❌ Storage service saveFile error:", error.message);
    throw new Error("Failed to save file to storage");
  }
}

/**
 * Delete file from storage
 * @param {string} storagePath - Relative storage path
 * @returns {Promise<boolean>}
 */
async function deleteFile(storagePath) {
  try {
    const fullPath = path.join(UPLOAD_DIR, storagePath);
    await fs.unlink(fullPath);
    return true;
  } catch (error) {
    // File might not exist - log but don't throw
    console.warn("⚠️ Storage service deleteFile warning:", error.message);
    return false;
  }
}

/**
 * Check if file exists
 * @param {string} storagePath - Relative storage path
 * @returns {Promise<boolean>}
 */
async function fileExists(storagePath) {
  try {
    const fullPath = path.join(UPLOAD_DIR, storagePath);
    await fs.access(fullPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get file stats
 * @param {string} storagePath - Relative storage path
 * @returns {Promise<Object|null>}
 */
async function getFileStats(storagePath) {
  try {
    const fullPath = path.join(UPLOAD_DIR, storagePath);
    const stats = await fs.stat(fullPath);
    return {
      size: stats.size,
      createdAt: stats.birthtime,
      modifiedAt: stats.mtime,
    };
  } catch {
    return null;
  }
}

/**
 * Get storage usage for a company
 * @param {string} companyId
 * @returns {Promise<Object>}
 */
async function getCompanyStorageUsage(companyId) {
  try {
    const companyDir = path.join(UPLOAD_DIR, companyId);
    const files = await fs.readdir(companyDir);

    let totalSize = 0;
    let fileCount = 0;

    for (const file of files) {
      const stats = await fs.stat(path.join(companyDir, file));
      if (stats.isFile()) {
        totalSize += stats.size;
        fileCount++;
      }
    }

    return {
      totalSize,
      fileCount,
      totalSizeMB: (totalSize / (1024 * 1024)).toFixed(2),
    };
  } catch {
    return {
      totalSize: 0,
      fileCount: 0,
      totalSizeMB: "0.00",
    };
  }
}

module.exports = {
  initializeStorage,
  saveFile,
  deleteFile,
  fileExists,
  getFileStats,
  getCompanyStorageUsage,
  UPLOAD_DIR,
};
