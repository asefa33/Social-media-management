const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  LOGIN_PATH,
  decodeTokenPayload,
  isTokenExpired,
  buildUserFromToken,
  resolveSession,
  decideTokenVerification,
  sanitizeNextPath,
  resolveLoginDestination,
  createLogoutGate,
} = require("../lib/session");

const toBase64Url = (value) =>
  Buffer.from(typeof value === "string" ? value : JSON.stringify(value))
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const makeToken = (payload) =>
  [
    toBase64Url({ alg: "HS256", typ: "JWT" }),
    toBase64Url(payload),
    "signature",
  ].join(".");

const NOW = 1_800_000_000_000;

const futureExp = Math.floor(NOW / 1000) + 3600;
const pastExp = Math.floor(NOW / 1000) - 3600;

const makeSessionToken = (overrides = {}) =>
  makeToken({ id: "user-1", role: "user", exp: futureExp, ...overrides });

const readSource = (...segments) =>
  fs.readFileSync(path.join(__dirname, "..", ...segments), "utf8");

test("token payload decoding tolerates malformed input", () => {
  const token = makeToken({ id: "user-1", role: "user" });

  assert.equal(decodeTokenPayload(token).id, "user-1");
  assert.equal(decodeTokenPayload("not-a-token"), null);
  assert.equal(decodeTokenPayload("a.b"), null);
  assert.equal(decodeTokenPayload(null), null);
  assert.equal(decodeTokenPayload("a.%%%.b"), null);
});

test("client-side expiry only flags tokens with a past exp", () => {
  assert.equal(isTokenExpired(makeSessionToken({ exp: pastExp }), NOW), true);
  assert.equal(isTokenExpired(makeSessionToken({ exp: futureExp }), NOW), false);
  assert.equal(isTokenExpired(makeToken({ id: "user-1" }), NOW), false);
  assert.equal(isTokenExpired("garbage", NOW), false);
});

test("identity recovery from token requires a valid id and role", () => {
  const recovered = buildUserFromToken(makeSessionToken());

  assert.equal(recovered.id, "user-1");
  assert.equal(recovered.role, "user");
  assert.equal(buildUserFromToken(makeSessionToken({ role: "superuser" })), null);
  assert.equal(buildUserFromToken(makeSessionToken({ id: "" })), null);
  assert.equal(buildUserFromToken(makeSessionToken({ id: 42 })), null);
  assert.equal(buildUserFromToken("garbage"), null);
});

test("session resolution never destroys a valid token when user data is missing", () => {
  const token = makeSessionToken();

  assert.deepEqual(resolveSession({ now: NOW }), { status: "anonymous" });

  const authenticated = resolveSession({
    token,
    user: { _id: "user-1", role: "user" },
    now: NOW,
  });
  assert.equal(authenticated.status, "authenticated");

  const recovered = resolveSession({ token, user: null, now: NOW });
  assert.equal(recovered.status, "recover");
  assert.equal(recovered.token, token);
  assert.equal(recovered.user.role, "user");

  const corrupted = resolveSession({ token, user: ["bad"], now: NOW });
  assert.equal(corrupted.status, "recover");

  assert.equal(resolveSession({ token, user: null, now: NOW }).status, "recover");
});

test("expired or undecodable tokens without user data are not restored", () => {
  const expired = resolveSession({
    token: makeSessionToken({ exp: pastExp }),
    user: null,
    now: NOW,
  });
  assert.equal(expired.status, "expired");

  const invalid = resolveSession({ token: "opaque-token", user: null, now: NOW });
  assert.equal(invalid.status, "invalid");

  const expiredWithUser = resolveSession({
    token: makeSessionToken({ exp: pastExp }),
    user: { _id: "user-1", role: "user" },
    now: NOW,
  });
  assert.equal(expiredWithUser.status, "expired");
});

test("repeated restoration keeps the session stable across Back/Forward and reloads", () => {
  const token = makeSessionToken();
  const user = { _id: "user-1", role: "user", name: "Asefa" };

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const resolved = resolveSession({ token, user, now: NOW });
    assert.equal(resolved.status, "authenticated");
    assert.equal(resolved.token, token);
    assert.equal(resolved.user, user);
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const resolved = resolveSession({ token, user: undefined, now: NOW });
    assert.equal(resolved.status, "recover");
  }
});

test("only an explicit 401 ends a recovered session", () => {
  assert.equal(decideTokenVerification({ status: 401 }), "expire");
  assert.equal(
    decideTokenVerification({ status: 401, ok: true, success: true }),
    "expire"
  );

  assert.equal(decideTokenVerification({ status: 200, ok: true, success: true }), "update");
  assert.equal(decideTokenVerification({ status: 200, ok: true, success: false }), "keep");
  assert.equal(decideTokenVerification({ status: 403, ok: false }), "keep");
  assert.equal(decideTokenVerification({ status: 404, ok: false }), "keep");
  assert.equal(decideTokenVerification({ status: 500, ok: false }), "keep");
  assert.equal(decideTokenVerification({ status: 503, ok: false }), "keep");
  assert.equal(decideTokenVerification({}), "keep");
});

test("next-path sanitization rejects open redirects and login loops", () => {
  assert.equal(sanitizeNextPath("/company/posts?tab=1"), "/company/posts?tab=1");
  assert.equal(sanitizeNextPath("  /home  "), "/home");
  assert.equal(sanitizeNextPath("https://evil.example"), "");
  assert.equal(sanitizeNextPath("//evil.example"), "");
  assert.equal(sanitizeNextPath("/\\evil.example"), "");
  assert.equal(sanitizeNextPath("/login"), "");
  assert.equal(sanitizeNextPath("/login?next=/home"), "");
  assert.equal(sanitizeNextPath("/login/extra"), "");
  assert.equal(sanitizeNextPath(null), "");
  assert.equal(sanitizeNextPath(undefined), "");
  assert.equal(LOGIN_PATH, "/login");
});

test("login destination honors a safe next path before role defaults", () => {
  assert.equal(resolveLoginDestination({ role: "admin" }), "/");
  assert.equal(resolveLoginDestination({ role: "user" }), "/company");
  assert.equal(resolveLoginDestination(null), "/company");
  assert.equal(
    resolveLoginDestination({ role: "user" }, "/company/posts?status=failed"),
    "/company/posts?status=failed"
  );
  assert.equal(
    resolveLoginDestination({ role: "user" }, "//evil.example"),
    "/company"
  );
  assert.equal(
    resolveLoginDestination({ role: "user" }, "/login"),
    "/company"
  );
});

test("logout gate runs a single clear-and-redirect during concurrent 401s", () => {
  const gate = createLogoutGate();
  let runs = 0;
  const task = () => {
    runs += 1;
  };

  assert.equal(gate.hasEnded(), false);
  assert.equal(gate.attempt(task), true);
  assert.equal(gate.attempt(task), false);
  assert.equal(gate.attempt(task), false);
  assert.equal(runs, 1);
  assert.equal(gate.hasEnded(), true);

  gate.reset();
  assert.equal(gate.hasEnded(), false);
  assert.equal(gate.attempt(task), true);
  assert.equal(runs, 2);

  const ignoreTask = createLogoutGate();
  assert.equal(ignoreTask.attempt(null), true);
});

test("AuthProvider restores recovered sessions and only clears on real expiry", () => {
  const source = readSource("lib", "AuthProvider.jsx");

  assert.match(source, /resolveSession/);
  assert.match(source, /decideTokenVerification/);
  assert.match(source, /createLogoutGate/);
  assert.match(source, /router\.replace\("\/login"\)/);
  assert.doesNotMatch(source, /router\.push\(/);
  assert.match(
    source,
    /if \(resolved\.status === "expired" \|\| resolved\.status === "invalid"\) \{\s*clearAuth\(\);/
  );
  assert.doesNotMatch(source, /if \(!nextToken \|\| !nextUser\)/);
});

test("RequireAuth preserves the intended destination instead of logging out", () => {
  const source = readSource("components", "auth", "RequireAuth.jsx");

  assert.match(source, /usePathname/);
  assert.match(source, /if \(isLoading\) return;/);
  assert.match(source, /router\.replace\(loginPath\)/);
  assert.match(source, /\?next=\$\{encodeURIComponent\(current\)\}/);
  assert.match(source, /requiredRole === "admin" && role === "user"/);
  assert.doesNotMatch(source, /logout\(\)/);
  assert.doesNotMatch(source, /window\.location\.href/);
});

test("login page redirects authenticated users and uses replace with next", () => {
  const source = readSource("app", "(public)", "login", "page.js");

  assert.match(source, /resolveLoginDestination/);
  assert.match(source, /router\.replace\(resolveLoginDestination\(user, readNextPath\(\)\)\)/);
  assert.match(source, /authLoading/);
  assert.match(source, /isSubmitting/);
  assert.doesNotMatch(source, /router\.push\(/);
  assert.doesNotMatch(source, /isLoading\b(?!:)/);
});

test("protected pages still log out only on explicit 401 responses", () => {
  for (const page of ["analytics", "security", "reports"]) {
    const source = readSource("app", page, "page.js");
    assert.match(source, /status === 401/, `${page} should check 401`);
    assert.match(source, /logout\(\)/, `${page} should call logout on 401`);
  }
});
