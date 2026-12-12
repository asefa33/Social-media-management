
const TOKEN_KEY = "auth_token";
const USER_KEY = "auth_user";
const LEGACY_TOKEN_KEY = "admin_token";
const LEGACY_USER_KEY = "admin_user";

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const isBrowser = () => typeof window !== "undefined";

const removeFromStorage = (storage) => {
  try {
    storage.removeItem(TOKEN_KEY);
    storage.removeItem(USER_KEY);
    storage.removeItem(LEGACY_TOKEN_KEY);
    storage.removeItem(LEGACY_USER_KEY);
  } catch {
    // Browser storage can be unavailable.
  }
};

export function clearAuth() {
  if (!isBrowser()) return;

  removeFromStorage(window.localStorage);
  removeFromStorage(window.sessionStorage);
}

export function saveAuth({ token, user, rememberMe = false }) {
  if (!isBrowser()) return false;

  if (
    typeof token !== "string" ||
    !token.trim() ||
    !user ||
    typeof user !== "object" ||
    Array.isArray(user)
  ) {
    return false;
  }

  try {
    clearAuth();

    const storage = rememberMe
      ? window.localStorage
      : window.sessionStorage;

    storage.setItem(TOKEN_KEY, token);
    storage.setItem(USER_KEY, JSON.stringify(user));

    return true;
  } catch {
    return false;
  }
}

export function getToken() {
  if (!isBrowser()) return null;

  try {
    return (
      window.localStorage.getItem(TOKEN_KEY) ||
      window.sessionStorage.getItem(TOKEN_KEY)
    );
  } catch {
    return null;
  }
}

export function getCurrentUser() {
  if (!isBrowser()) return null;

  try {
    const rawUser =
      window.localStorage.getItem(USER_KEY) ||
      window.sessionStorage.getItem(USER_KEY);

    if (!rawUser) return null;

    const user = JSON.parse(rawUser);

    return user && typeof user === "object" && !Array.isArray(user)
      ? user
      : null;
  } catch {
    return null;
  }
}
