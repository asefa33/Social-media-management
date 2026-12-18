import { API_URL, getToken } from "./auth";

const ACTIVE_COMPANY_KEY = "active_company_id";

const authHeaders = () => {
  const token = getToken();

  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const request = async (path, options = {}) => {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...authHeaders(),
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.success !== true) {
    throw new Error(data?.message || "Request failed");
  }

  return data.data;
};

export const createCompany = (payload) =>
  request("/companies", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const getCompanies = () => request("/companies");

export const getCompany = (companyId) => request(`/companies/${companyId}`);

export const generateAI = (companyId, payload) =>
  request(`/companies/${companyId}/ai/generate`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateCompany = (companyId, payload) =>
  request(`/companies/${companyId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const getCompanyMembers = (companyId) =>
  request(`/companies/${companyId}/members`);

export const addCompanyMember = (companyId, payload) =>
  request(`/companies/${companyId}/members`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateCompanyMember = (companyId, memberId, payload) =>
  request(`/companies/${companyId}/members/${memberId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const updateCompanyMemberPermissions = (companyId, memberId, payload) =>
  request(`/companies/${companyId}/members/${memberId}/permissions`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const removeCompanyMember = (companyId, memberId) =>
  request(`/companies/${companyId}/members/${memberId}`, {
    method: "DELETE",
  });

export const getActiveCompanyId = () => {
  if (typeof window === "undefined") return null;

  try {
    return window.localStorage.getItem(ACTIVE_COMPANY_KEY);
  } catch {
    return null;
  }
};

export const setActiveCompanyId = (companyId) => {
  if (typeof window === "undefined") return;

  try {
    if (!companyId) {
      window.localStorage.removeItem(ACTIVE_COMPANY_KEY);
      return;
    }

    window.localStorage.setItem(ACTIVE_COMPANY_KEY, String(companyId));
  } catch {
    // Browser storage can be unavailable.
  }
};

const postPath = (companyId, suffix = "") =>
  `/posts/${companyId}${suffix}`;

export const getPosts = (companyId, params = {}) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  });

  const queryString = query.toString();

  return request(
    postPath(companyId, queryString ? `?${queryString}` : "")
  );
};

export const getPost = (companyId, postId) =>
  request(postPath(companyId, `/${postId}`));

export const createPost = (companyId, payload) =>
  request(postPath(companyId), {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updatePost = (companyId, postId, payload) =>
  request(postPath(companyId, `/${postId}`), {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const deletePost = (companyId, postId) =>
  request(postPath(companyId, `/${postId}`), {
    method: "DELETE",
  });

export const deletePostFromTelegram = (companyId, postId) =>
  request(postPath(companyId, `/${postId}/telegram-message`), {
    method: "DELETE",
  });

export const archivePost = (companyId, postId) =>
  request(postPath(companyId, `/${postId}/archive`), {
    method: "POST",
  });

export const restorePost = (companyId, postId) =>
  request(postPath(companyId, `/${postId}/restore`), {
    method: "POST",
  });

export const submitPost = (companyId, postId) =>
  request(postPath(companyId, `/${postId}/submit`), {
    method: "POST",
  });

export const approvePost = (companyId, postId) =>
  request(postPath(companyId, `/${postId}/approve`), {
    method: "POST",
  });

export const rejectPost = (companyId, postId, payload = {}) =>
  request(postPath(companyId, `/${postId}/reject`), {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const schedulePost = (companyId, postId, payload = {}) =>
  request(postPath(companyId, `/${postId}/schedule`), {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const reschedulePost = (companyId, postId, payload = {}) =>
  request(postPath(companyId, `/${postId}/schedule`), {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const cancelSchedule = (companyId, postId) =>
  request(postPath(companyId, `/${postId}/schedule/cancel`), {
    method: "POST",
  });

export const publishPost = (companyId, postId) =>
  request(postPath(companyId, `/${postId}/publish`), {
    method: "POST",
  });

export const getPostStats = (companyId) =>
  request(postPath(companyId, "/stats"));

// Publishing endpoints use an { ok } envelope instead of { success, data }.
export const retryPostPublish = async (postId, payload = {}) => {
  const token = getToken();
  const response = await fetch(`${API_URL}/publish/${postId}/retry`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.ok !== true) {
    throw new Error(data?.message || "Could not retry publishing");
  }

  return data;
};

// Telegram Connection Management
export const getTelegramStatus = (companyId) =>
  request(`/companies/${companyId}/telegram/status`);

export const connectTelegram = (companyId, channel) =>
  request(`/companies/${companyId}/telegram/connect`, {
    method: "POST",
    body: JSON.stringify({ channel }),
  });

export const testTelegramConnection = (companyId) =>
  request(`/companies/${companyId}/telegram/test`, {
    method: "POST",
  });

export const disconnectTelegram = (companyId) =>
  request(`/companies/${companyId}/telegram/connection`, {
    method: "DELETE",
  });

export const deleteTelegramConnection = (companyId) =>
  request(`/companies/${companyId}/telegram/connection/record`, {
    method: "DELETE",
  });


// AI Content Studio
const aiPath = (companyId, suffix = "") =>
  `/companies/${companyId}/ai${suffix}`;

export const getAiMeta = (companyId) => request(aiPath(companyId, "/meta"));

export const transformAI = (companyId, payload) =>
  request(aiPath(companyId, "/transform"), {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const getAiTemplates = (companyId) =>
  request(aiPath(companyId, "/templates"));

export const createAiTemplate = (companyId, payload) =>
  request(aiPath(companyId, "/templates"), {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateAiTemplate = (companyId, templateId, payload) =>
  request(aiPath(companyId, `/templates/${templateId}`), {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const deleteAiTemplate = (companyId, templateId) =>
  request(aiPath(companyId, `/templates/${templateId}`), {
    method: "DELETE",
  });

export const getAiHistory = (companyId, params = {}) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  });

  const queryString = query.toString();

  return request(
    aiPath(companyId, `/history${queryString ? `?${queryString}` : ""}`)
  );
};

export const getAiGeneration = (companyId, generationId) =>
  request(aiPath(companyId, `/history/${generationId}`));

// Media library (read-only use from the AI studio)
export const getCompanyMedia = (companyId, params = {}) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  });

  const queryString = query.toString();

  return request(
    `/companies/${companyId}/media${queryString ? `?${queryString}` : ""}`
  );
};

// Social accounts use a { success, accounts } envelope without a data wrapper.
export const getSocialAccounts = async (companyId) => {
  const token = getToken();
  const response = await fetch(
    `${API_URL}/social-accounts?companyId=${encodeURIComponent(companyId)}`,
    {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    }
  );

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.success !== true) {
    throw new Error(data?.message || "Could not load social accounts");
  }

  return Array.isArray(data.accounts) ? data.accounts : [];
};

const socialAccountRequest = async (path, options = {}) => {
  const token = getToken();
  const response = await fetch(`${API_URL}/social-accounts${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.success !== true) {
    throw new Error(data?.message || "Social account request failed");
  }

  return data;
};

export const getSocialAccountAuthUrl = async (companyId, platform, accountIdentifier) => {
  if (!companyId || ["undefined", "null"].includes(String(companyId))) {
    throw new Error("Select an active company before connecting a social account.");
  }

  const supportedPlatforms = new Set([
    "facebook",
    "instagram",
    "linkedin",
    "youtube",
    "tiktok",
    "twitter",
  ]);
  if (!supportedPlatforms.has(platform)) {
    throw new Error("This social platform is not supported.");
  }

  const data = await socialAccountRequest(`/${platform}/auth-url`, {
    method: "POST",
    body: JSON.stringify({
      companyId,
      ...(accountIdentifier ? { accountIdentifier } : {}),
    }),
  });

  let parsedAuthUrl;
  try {
    parsedAuthUrl = new URL(data.authUrl);
  } catch {
    throw new Error("The authorization service did not return a valid URL.");
  }

  if (parsedAuthUrl.protocol !== "https:") {
    throw new Error("The authorization service returned an insecure URL.");
  }

  return { authUrl: data.authUrl, state: data.state };
};

export const updateSocialAccount = async (accountId, payload) => {
  const data = await socialAccountRequest(`/${accountId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

  return data.account || null;
};

export const setSocialAccountActive = async (accountId, isActive) => {
  const data = await socialAccountRequest(`/${accountId}/toggle-active`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });

  return data.account || null;
};

export const disconnectSocialAccount = async (accountId) => {
  await socialAccountRequest(`/${accountId}/disconnect`, { method: "POST" });
};

export const deleteSocialAccount = async (accountId) => {
  await socialAccountRequest(`/${accountId}`, { method: "DELETE" });
};

export const refreshSocialAccountToken = async (accountId) => {
  await socialAccountRequest(`/${accountId}/refresh`, { method: "POST" });
};

