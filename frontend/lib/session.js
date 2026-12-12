const LOGIN_PATH = "/login";

const decodeBase64Url = (segment) => {
  const normalized = String(segment || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");

  if (typeof atob !== "function") return null;

  return atob(padded);
};

const decodeTokenPayload = (token) => {
  if (typeof token !== "string") return null;

  const parts = token.split(".");

  if (parts.length !== 3) return null;

  try {
    const decoded = decodeBase64Url(parts[1]);

    if (!decoded) return null;

    const payload = JSON.parse(decoded);

    return payload && typeof payload === "object" && !Array.isArray(payload)
      ? payload
      : null;
  } catch {
    return null;
  }
};

// Client-side only: used to avoid restoring an already-expired session.
// The backend remains the authority for token validity.
const isTokenExpired = (token, now = Date.now()) => {
  const payload = decodeTokenPayload(token);

  if (!payload || typeof payload.exp !== "number") return false;

  return payload.exp * 1000 <= now;
};

const buildUserFromToken = (token) => {
  const payload = decodeTokenPayload(token);

  if (!payload || typeof payload.id !== "string" || !payload.id) return null;
  if (payload.role !== "user" && payload.role !== "admin") return null;

  return {
    _id: payload.id,
    id: payload.id,
    role: payload.role,
    name: "",
    email: "",
  };
};

const resolveSession = ({ token, user, now = Date.now() } = {}) => {
  if (!token) return { status: "anonymous" };

  if (isTokenExpired(token, now)) return { status: "expired" };

  if (user && typeof user === "object" && !Array.isArray(user)) {
    return { status: "authenticated", token, user };
  }

  // A valid token with a missing or unreadable user record must not destroy
  // the session. Reconstruct the minimum identity from the token and verify
  // with the server in the background.
  const recovered = buildUserFromToken(token);

  if (recovered) return { status: "recover", token, user: recovered };

  return { status: "invalid" };
};

const decideTokenVerification = ({ status, ok, success } = {}) => {
  if (status === 401) return "expire";
  if (ok === true && success === true) return "update";

  // 403/404/5xx, network failures, and malformed responses must not end the
  // session; only an explicit 401 does.
  return "keep";
};

const sanitizeNextPath = (raw) => {
  const value = typeof raw === "string" ? raw.trim() : "";

  if (!value.startsWith("/")) return "";
  if (value.startsWith("//") || value.includes("\\")) return "";

  if (
    value === LOGIN_PATH ||
    value.startsWith(`${LOGIN_PATH}?`) ||
    value.startsWith(`${LOGIN_PATH}/`)
  ) {
    return "";
  }

  return value;
};

const resolveLoginDestination = (user, nextPath) => {
  const safeNext = sanitizeNextPath(nextPath);

  if (safeNext) return safeNext;

  return user?.role === "admin" ? "/" : "/company";
};

// Concurrent 401 responses can request logout in the same navigation window.
// The gate guarantees a single clear-and-redirect until the session is
// restored or a new login succeeds.
const createLogoutGate = () => {
  let ended = false;

  return {
    attempt(task) {
      if (ended) return false;

      ended = true;

      if (typeof task === "function") task();

      return true;
    },
    reset() {
      ended = false;
    },
    hasEnded() {
      return ended;
    },
  };
};

module.exports = {
  LOGIN_PATH,
  decodeTokenPayload,
  isTokenExpired,
  buildUserFromToken,
  resolveSession,
  decideTokenVerification,
  sanitizeNextPath,
  resolveLoginDestination,
  createLogoutGate,
};
