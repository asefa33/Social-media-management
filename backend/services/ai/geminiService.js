const { GoogleGenAI } = require("@google/genai");

const DEFAULT_PRIMARY_MODEL = "gemini-3.6-flash";
const DEFAULT_FALLBACK_MODELS = Object.freeze([
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
]);
const DEFAULT_REQUEST_TIMEOUT_MS = 30000;
const DEFAULT_OVERALL_TIMEOUT_MS = 65000;
const MAX_REQUEST_TIMEOUT_MS = 60000;
const MAX_OVERALL_TIMEOUT_MS = 120000;
const MIN_REQUEST_TIMEOUT_MS = 1000;
const MIN_PROVIDER_REQUEST_TIMEOUT_MS = 10000;
const MIN_FALLBACK_BUDGET_MS = 10000;

const readTimeout = (value, fallback, min, max) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(max, Math.max(min, parsed));
};

const getConfig = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = String(process.env.GEMINI_MODEL || DEFAULT_PRIMARY_MODEL).trim();
  const maxOutputTokens = parseInt(process.env.AI_MAX_OUTPUT_TOKENS, 10) || 2048;
  const timeoutMs = readTimeout(
    process.env.AI_TIMEOUT_MS,
    DEFAULT_REQUEST_TIMEOUT_MS,
    MIN_REQUEST_TIMEOUT_MS,
    MAX_REQUEST_TIMEOUT_MS
  );
  const overallTimeoutMs = readTimeout(
    process.env.AI_OVERALL_TIMEOUT_MS,
    Math.max(DEFAULT_OVERALL_TIMEOUT_MS, timeoutMs + 5000),
    MIN_REQUEST_TIMEOUT_MS,
    MAX_OVERALL_TIMEOUT_MS
  );

  return { apiKey, model, maxOutputTokens, timeoutMs, overallTimeoutMs };
};

const extractText = (response) => {
  if (typeof response?.text === "string" && response.text.trim()) {
    return response.text;
  }

  const candidates = Array.isArray(response?.candidates) ? response.candidates : [];

  for (const candidate of candidates) {
    const parts = candidate?.content?.parts;

    if (!Array.isArray(parts)) continue;

    const text = parts
      .map((part) => part?.text || "")
      .join("")
      .trim();

    if (text) return text;
  }

  return "";
};

const normalizeUsage = (usage) => {
  if (!usage) {
    return { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  }

  const inputTokens = usage.promptTokenCount ?? usage.input_tokens ?? 0;
  const outputTokens = usage.candidatesTokenCount ?? usage.output_tokens ?? 0;
  const totalTokens =
    usage.totalTokenCount ?? usage.total_tokens ?? inputTokens + outputTokens;

  return {
    inputTokens: inputTokens || 0,
    outputTokens: outputTokens || 0,
    totalTokens: totalTokens || 0,
  };
};

const categorizeError = (error) => {
  const status = [error?.status, error?.statusCode, error?.response?.status].find(
    (value) => typeof value === "number"
  );
  const message = String(error?.message || "");
  const errorCode = String(
    error?.code || error?.error?.code || error?.statusText || ""
  ).toUpperCase();

  if (status === 401 || status === 403) {
    return { category: "authentication", status: 502, message: "AI provider authentication failed" };
  }

  if (status === 429) {
    return { category: "rate_limit", status: 429, message: "AI provider rate limit exceeded" };
  }

  if (status === 400) {
    return { category: "invalid_request", status: 400, message: "AI provider rejected the request" };
  }

  if (
    status === 504 ||
    errorCode === "DEADLINE_EXCEEDED" ||
    /deadline expired/i.test(message)
  ) {
    return { category: "deadline_exceeded", status: 504, message: "Gemini could not complete the request before its deadline" };
  }

  if (
    error?.name === "GeminiTimeoutError" ||
    error?.name === "GeminiOverallTimeoutError" ||
    error?.name === "APIConnectionTimeoutError" ||
    error?.code === "ETIMEDOUT" ||
    /timeout/i.test(message)
  ) {
    return { category: "timeout", status: 504, message: "AI provider request timed out" };
  }

  if (error?.name === "GeminiInvalidResponseError") {
    return { category: "invalid_response", status: 502, message: "AI provider returned an invalid response" };
  }

  if (typeof status === "number" && status >= 500) {
    return { category: "unavailable", status: 502, message: "AI provider is unavailable" };
  }

  return { category: "provider_error", status: 502, message: "AI provider request failed" };
};

const getHeaderValue = (headers, name) => {
  if (!headers) return "";

  if (typeof headers.get === "function") {
    return headers.get(name) || headers.get(name.toLowerCase()) || "";
  }

  const lowerName = name.toLowerCase();

  if (headers[lowerName] !== undefined) return headers[lowerName];
  if (headers[name] !== undefined) return headers[name];

  return "";
};

const safeDiagnosticString = (value, maxLength = 120) => {
  if (value === undefined || value === null) return "";

  const text = String(value)
    .replace(/[\x00-\x1f\x7f]/g, " ")
    .trim();

  return text.slice(0, maxLength);
};

const safeErrorCode = (value) => {
  const text = safeDiagnosticString(value, 80);
  return /^[A-Za-z0-9_.:-]+$/.test(text) ? text : "";
};

const parseUpstreamErrorBody = (message) => {
  if (typeof message !== "string" || !message.trim().startsWith("{")) return null;

  try {
    const parsed = JSON.parse(message);
    return parsed && typeof parsed.error === "object" ? parsed.error : null;
  } catch {
    return null;
  }
};

const extractDiagnostics = (error) => {
  try {
    const status = [
      error?.status,
      error?.statusCode,
      error?.response?.status,
      error?.error?.status,
    ].find((value) => typeof value === "number" && Number.isFinite(value));

    // SDK 3.x errors carry the API-key style JSON body in `message`, so the
    // Google status ("UNAVAILABLE") and reason can still be surfaced safely.
    const body = parseUpstreamErrorBody(error?.message);
    const code =
      error?.code ?? error?.error?.code ?? error?.statusText ?? body?.status ?? "";
    const headerSources = [error?.headers, error?.response?.headers, error?.error?.headers];

    let requestId = "";
    let retryAfter = "";

    for (const headers of headerSources) {
      if (!requestId) {
        requestId =
          getHeaderValue(headers, "x-request-id") || getHeaderValue(headers, "request-id");
      }

      if (!retryAfter) {
        retryAfter = getHeaderValue(headers, "retry-after");
      }

      if (requestId && retryAfter) break;
    }

    return {
      upstreamStatus: typeof status === "number" ? status : null,
      errorCode: safeErrorCode(code),
      requestId: safeDiagnosticString(requestId, 120),
      retryAfter: safeDiagnosticString(retryAfter, 120),
      detail: safeDiagnosticString(
        body?.message || error?.error?.message || "",
        160
      ),
    };
  } catch {
    return {
      upstreamStatus: null,
      errorCode: "",
      requestId: "",
      retryAfter: "",
      detail: "",
    };
  }
};

const logProviderError = ({
  category,
  upstreamStatus,
  errorCode,
  requestId,
  retryAfter,
  latencyMs,
  model,
  detail,
}) => {
  try {
    console.error("[gemini] provider error", {
      category,
      upstreamStatus,
      errorCode,
      requestId,
      retryAfter,
      latencyMs,
      model,
      detail,
    });
  } catch {
    // Diagnostic logging must never break generation responses.
  }
};

const getFallbackModels = (primaryModel) => {
  const list = String(process.env.GEMINI_FALLBACK_MODELS || "").trim();
  const single = String(process.env.GEMINI_FALLBACK_MODEL || "").trim();
  const configured = list
    ? list.split(",").map((model) => model.trim()).filter(Boolean)
    : single
      ? [single]
      : ["gemini-3.6-flash", ...DEFAULT_FALLBACK_MODELS];

  return [...new Set(configured)].filter((model) => model && model !== primaryModel);
};

const isFallbackEligible = (mapped, diagnostics) =>
  [500, 502, 503, 504].includes(diagnostics.upstreamStatus) ||
  mapped.category === "deadline_exceeded" ||
  mapped.category === "unavailable";

const toSuccessResult = (response, model, startedAt) => {
  const text = extractText(response);
  if (!text.trim()) {
    const error = new Error("AI provider returned an invalid response");
    error.name = "GeminiInvalidResponseError";
    throw error;
  }

  return {
    ok: true,
    text,
    usage: normalizeUsage(response?.usageMetadata),
    latencyMs: Date.now() - startedAt,
    model,
    provider: "gemini",
  };
};

const generateContent = async ({ instructions, input }) => {
  const { apiKey, model, maxOutputTokens, timeoutMs, overallTimeoutMs } = getConfig();

  if (!apiKey) {
    return {
      ok: false,
      category: "configuration",
      status: 503,
      message: "AI service is not configured",
      provider: "gemini",
    };
  }

  if (!model) {
    return {
      ok: false,
      category: "configuration",
      status: 503,
      message: "AI model is not configured",
      provider: "gemini",
    };
  }

  let client;

  try {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: timeoutMs,
        retryOptions: {
          attempts: 1,
        },
      },
    });
  } catch {
    return {
      ok: false,
      category: "configuration",
      status: 503,
      message: "AI service is not configured",
      provider: "gemini",
    };
  }

  const startedAt = Date.now();
  const deadlineAt = startedAt + overallTimeoutMs;
  const activeControllers = new Set();
  let overallTimer;
  let overallReject;
  const overallError = () => {
    const error = new Error("AI generation exceeded its overall deadline");
    error.name = "GeminiOverallTimeoutError";
    return error;
  };
  const overallPromise = new Promise((_, reject) => {
    overallReject = reject;
    overallTimer = setTimeout(() => {
      reject(overallError());
      for (const controller of activeControllers) controller.abort();
    }, overallTimeoutMs);
  });
  // This promise is raced below and also needs a handler while calls are between models.
  overallPromise.catch(() => {});

  const requestOnce = async (modelToUse) => {
    const remainingMs = deadlineAt - Date.now();

    // Google Gemini rejects manually configured HTTP deadlines below 10 seconds.
    // Never send a provider request when the overall budget cannot support that minimum.
    if (remainingMs < MIN_PROVIDER_REQUEST_TIMEOUT_MS) {
      throw overallError();
    }

    const controller = new AbortController();
    activeControllers.add(controller);

    // The SDK timeout must be at least 10 seconds, while the local timeout
    // still respects the configured AI_TIMEOUT_MS value.
    const requestBudgetMs = Math.min(
      Math.max(timeoutMs, MIN_PROVIDER_REQUEST_TIMEOUT_MS),
      remainingMs
    );
    const localTimeoutMs = Math.min(timeoutMs, remainingMs);

    let requestTimer;
    const localTimeout = new Promise((_, reject) => {
      requestTimer = setTimeout(() => {
        const error = new Error("AI provider request timed out");
        error.name = "GeminiTimeoutError";
        reject(error);
        controller.abort();
      }, localTimeoutMs);
    });
    try {
      return await Promise.race([
        client.models.generateContent({
          model: modelToUse,
          contents: input,
          config: {
            systemInstruction: instructions,
            maxOutputTokens,
            abortSignal: controller.signal,
            httpOptions: { timeout: requestBudgetMs },
          },
        }),
        localTimeout,
        overallPromise,
      ]);
    } finally {
      clearTimeout(requestTimer);
      activeControllers.delete(controller);
    }
  };

  try {
    let finalFailure = null;
    let finalModel = model;
    const models = [model, ...getFallbackModels(model)];

    for (let index = 0; index < models.length; index += 1) {
      const modelToUse = models[index];
      try {
        const response = await requestOnce(modelToUse);
        return toSuccessResult(response, modelToUse, startedAt);
      } catch (error) {
        const mapped = categorizeError(error);
        const diagnostics = extractDiagnostics(error);
        finalFailure = { mapped, diagnostics };
        finalModel = modelToUse;
        const hasFallback = index + 1 < models.length;
        const fallbackTimeAvailable = deadlineAt - Date.now() >= MIN_FALLBACK_BUDGET_MS;
        if (!hasFallback || !isFallbackEligible(mapped, diagnostics) || !fallbackTimeAvailable) break;
      }
    }

    if (!finalFailure) {
      finalFailure = {
        mapped: categorizeError(overallError()),
        diagnostics: extractDiagnostics(overallError()),
      };
    }

    const { mapped, diagnostics } = finalFailure;
    const latencyMs = Date.now() - startedAt;

    logProviderError({
      category: mapped.category,
      upstreamStatus: diagnostics.upstreamStatus,
      errorCode: diagnostics.errorCode,
      requestId: diagnostics.requestId,
      retryAfter: diagnostics.retryAfter,
      detail: diagnostics.detail,
      latencyMs,
      model: finalModel,
    });

    return {
      ok: false,
      ...mapped,
      latencyMs,
      model: finalModel,
      provider: "gemini",
    };
  } finally {
    clearTimeout(overallTimer);
    if (Date.now() >= deadlineAt) overallReject?.(overallError());
  }
};

module.exports = {
  generateContent,
  getConfig,
  categorizeError,
  extractDiagnostics,
};


