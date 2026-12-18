const readSuccessfulResponse = async (response, fallbackMessage) => {
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success !== true) {
    throw new Error(data?.message || fallbackMessage);
  }
  return data;
};

export async function fetchSocialManagementAccounts({
  apiUrl,
  companyId,
  token,
  fetchImpl = fetch,
}) {
  const headers = { Authorization: `Bearer ${token}` };
  const [oauthResponse, telegramResponse] = await Promise.all([
    fetchImpl(`${apiUrl}/social-accounts?companyId=${encodeURIComponent(companyId)}`, {
      headers,
    }),
    fetchImpl(`${apiUrl}/companies/${encodeURIComponent(companyId)}/telegram/status`, {
      headers,
    }),
  ]);

  const [oauthData, telegramData] = await Promise.all([
    readSuccessfulResponse(oauthResponse, "Could not load social accounts."),
    readSuccessfulResponse(telegramResponse, "Could not load Telegram connection."),
  ]);

  return {
    accounts: Array.isArray(oauthData.accounts) ? oauthData.accounts : [],
    telegramConnection: telegramData.data?.connection || null,
  };
}
