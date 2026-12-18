import { API_URL, getToken } from "./auth";

const adminRequest = async (path, options = {}) => {
  const token = getToken();

  if (!token) {
    throw new Error("Authentication required. Please log in again.");
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }

  if (!response.ok || result?.success !== true) {
    throw new Error(result?.message || "Admin request failed.");
  }

  return result;
};

const buildQuery = (params) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      query.set(key, String(value));
    }
  });

  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
};

export const getAdminCompanies = ({
  page = 1,
  limit = 10,
  search = "",
  status = "",
  sort = "",
  includeCounts = false,
} = {}) =>
  adminRequest(
    `/admin/companies${buildQuery({
      page,
      limit,
      search,
      status,
      sort,
      includeCounts: includeCounts ? "true" : "",
    })}`
  );

export const getAdminCompany = (companyId) =>
  adminRequest(`/admin/companies/${encodeURIComponent(companyId)}`);

export const createAdminCompany = (payload) =>
  adminRequest("/admin/companies", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updateAdminCompany = (companyId, payload) =>
  adminRequest(`/admin/companies/${encodeURIComponent(companyId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const updateAdminCompanyStatus = (companyId, status) =>
  adminRequest(
    `/admin/companies/${encodeURIComponent(companyId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }
  );

  export const deleteAdminCompany = (companyId) =>
  adminRequest(`/admin/companies/${encodeURIComponent(companyId)}`, {
    method: "DELETE",
  });

export const searchAdminUsers = ({
  search = "",
  page = 1,
  limit = 10,
} = {}) =>
  adminRequest(
    `/admin/users${buildQuery({ search, page, limit })}`
  );

export const getAdminOverview = () => adminRequest("/admin/overview");

export const getAdminSocialAccounts = ({
  page = 1,
  limit = 20,
  companyId = "",
  platform = "",
  status = "",
  search = "",
} = {}) =>
  adminRequest(
    `/admin/social-accounts${buildQuery({
      page,
      limit,
      companyId,
      platform,
      status,
      search,
    })}`
  );

export const getAdminCompanySocialAccounts = (companyId) =>
  adminRequest(
    `/admin/companies/${encodeURIComponent(companyId)}/social-accounts`
  );

export const disconnectAdminSocialAccount = (accountId) =>
  adminRequest(
    `/admin/social-accounts/${encodeURIComponent(accountId)}/disconnect`,
    {
      method: "PATCH",
      body: JSON.stringify({ confirm: true }),
    }
  );

export const deleteAdminSocialAccount = (accountId) =>
  adminRequest(`/admin/social-accounts/${encodeURIComponent(accountId)}`, {
    method: "DELETE",
    body: JSON.stringify({ confirm: true }),
  });

export const updateAdminSocialAccountStatus = (
  accountId,
  { accountType, isActive }
) =>
  adminRequest(
    `/admin/social-accounts/${encodeURIComponent(accountId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ accountType, isActive, confirm: true }),
    }
  );

export const getAdminActivityLogs = ({
  page = 1,
  limit = 20,
  search = "",
  outcome = "",
  companyId = "",
  actorUserId = "",
  resourceType = "",
  from = "",
  to = "",
} = {}) =>
  adminRequest(
    `/admin/activity-logs${buildQuery({
      page,
      limit,
      search,
      outcome,
      companyId,
      actorUserId,
      resourceType,
      from,
      to,
    })}`
  );

export const getAdminCompanyActivity = (
  companyId,
  { page = 1, limit = 10 } = {}
) =>
  adminRequest(
    `/admin/companies/${encodeURIComponent(companyId)}/activity${buildQuery({
      page,
      limit,
    })}`
  );
