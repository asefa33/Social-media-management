const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

/**
 * Upload media file
 */
export async function uploadMedia(companyId, file, metadata = {}) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const formData = new FormData();
  formData.append("file", file);

  if (metadata.folderId) formData.append("folderId", metadata.folderId);
  if (metadata.tags) formData.append("tags", JSON.stringify(metadata.tags));
  if (metadata.description) formData.append("description", metadata.description);
  if (metadata.altText) formData.append("altText", metadata.altText);

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to upload media");
  }

  return data.data;
}

/**
 * List media files
 */
export async function listMedia(companyId, filters = {}) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const params = new URLSearchParams();
  if (filters.folderId) params.append("folderId", filters.folderId);
  if (filters.mediaType) params.append("mediaType", filters.mediaType);
  if (filters.tags) params.append("tags", filters.tags);
  if (filters.search) params.append("search", filters.search);
  if (filters.page) params.append("page", filters.page);
  if (filters.limit) params.append("limit", filters.limit);

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media?${params}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to load media");
  }

  return data.data;
}

/**
 * Get single media item
 */
export async function getMedia(companyId, mediaId) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media/${mediaId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to load media");
  }

  return data.data;
}

/**
 * Update media metadata
 */
export async function updateMedia(companyId, mediaId, updates) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media/${mediaId}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to update media");
  }

  return data.data;
}

/**
 * Delete media file
 */
export async function deleteMedia(companyId, mediaId) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media/${mediaId}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to delete media");
  }

  return data;
}

/**
 * Create media folder
 */
export async function createFolder(companyId, folderData) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media-folders`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(folderData),
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to create folder");
  }

  return data.data;
}

/**
 * List media folders
 */
export async function listFolders(companyId, parentId = null) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const params = new URLSearchParams();
  if (parentId) params.append("parentId", parentId);

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media-folders?${params}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to load folders");
  }

  return data.data;
}

/**
 * Update media folder
 */
export async function updateFolder(companyId, folderId, updates) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media-folders/${folderId}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to update folder");
  }

  return data.data;
}

/**
 * Delete media folder
 */
export async function deleteFolder(companyId, folderId) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media-folders/${folderId}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to delete folder");
  }

  return data;
}

/**
 * Get media library stats
 */
export async function getMediaStats(companyId) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Not authenticated");

  const response = await fetch(
    `${API_BASE_URL}/api/companies/${companyId}/media/stats`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Failed to load stats");
  }

  return data.data;
}
