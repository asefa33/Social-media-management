const { GoogleGenAI } = require("@google/genai");

const getConfig = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  // gemini-3.8-flash is listed for this API key (ModelService.ListModels,
  // 2026-12-10); the old gemini-3-flash-preview default returns 404.
  // Generation can return up to 5 variations, so the default budget is 2048.
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const maxOutputTokens = parseInt(process.env.AI_MAX_OUTPUT_TOKENS, 10) || 2048;
  const timeoutMs = parseInt(process.env.AI_TIMEOUT_MS, 10) || 30000;

  return { apiKey, model, maxOutputTokens, timeoutMs };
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
    error?.name === "GeminiTimeoutError" ||
    error?.name === "APIConnectionTimeoutError" ||
    error?.code === "ETIMEDOUT" ||
    /timeout/i.test(message)
  ) {
    return { category: "timeout", status: 504, message: "AI provider request timed out" };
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

const MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 500;
const MAX_RETRY_DELAY_MS = 5000;
const MIN_ATTEMPT_BUDGET_MS = 1000;
const RETRYABLE_UPSTREAM_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const RETRYABLE_NETWORK_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "EAI_AGAIN",
  "EPIPE",
]);

const parseRetryAfterMs = (value) => {
  const text = String(value || "").trim();

  if (!text) return null;
  if (/^\d+$/.test(text)) return Number(text) * 1000;

  const timestamp = Date.parse(text);

  if (Number.isNaN(timestamp)) return null;

  return Math.max(0, timestamp - Date.now());
};

const isRetryableFailure = (mapped, error, diagnostics) => {
  if (
    mapped.category === "authentication" ||
    mapped.category === "invalid_request" ||
    mapped.category === "configuration" ||
    // A timed-out request may still be generating upstream; retrying would duplicate it.
    mapped.category === "timeout"
  ) {
    return false;
  }

  if (diagnostics.upstreamStatus !== null) {
    return RETRYABLE_UPSTREAM_STATUSES.has(diagnostics.upstreamStatus);
  }

  const code = String(error?.code || error?.cause?.code || "");

  return RETRYABLE_NETWORK_CODES.has(code);
};

const DEFAULT_FALLBACK_MODEL = "gemini-3.6-flash";
const MIN_FALLBACK_BUDGET_MS = 2000;
const AVAILABILITY_STATUSES = new Set([500, 502, 503, 504]);

const getFallbackModel = (primaryModel) => {
  const configured = String(process.env.GEMINI_FALLBACK_MODEL || "").trim();
  const fallback = configured || DEFAULT_FALLBACK_MODEL;

  return fallback && fallback !== primaryModel ? fallback : "";
};

// Fallback is only for transient availability failures. Quota/rate limits,
// auth, invalid requests and timeouts must not trigger a different model.
const isFallbackEligible = (mapped, diagnostics) =>
  mapped.category === "unavailable" &&
  AVAILABILITY_STATUSES.has(diagnostics.upstreamStatus);

const getRetryDelayMs = (attemptNumber, retryAfterMs) => {
  if (Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    return retryAfterMs;
  }

  const backoff = RETRY_BASE_DELAY_MS * 2 ** (attemptNumber - 1);
  const capped = Math.min(MAX_RETRY_DELAY_MS, backoff);

  // Equal jitter: half fixed, half random, so retries do not stampede upstream.
  return Math.round(capped / 2 + Math.random() * (capped / 2));
};

const sleepWithCancel = (ms) => {
  let timerId;

  const promise = new Promise((resolve) => {
    timerId = setTimeout(resolve, ms);
  });

  return {
    promise,
    cancel: () => clearTimeout(timerId),
  };
};

const generateContent = async ({ instructions, input }) => {
  const { apiKey, model, maxOutputTokens, timeoutMs } = getConfig();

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
  const deadlineAt = startedAt + timeoutMs;
  let timeoutId;

  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const error = new Error("AI provider request timed out");
      error.name = "GeminiTimeoutError";
      reject(error);
    }, timeoutMs);
  });

  const requestOnce = (modelToUse) =>
    Promise.race([
      client.models.generateContent({
        model: modelToUse,
        contents: input,
        config: {
          systemInstruction: instructions,
          maxOutputTokens,
        },
      }),
      timeoutPromise,
    ]);

  try {
    let lastFailure = null;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      try {
        const response = await requestOnce(model);

        return {
          ok: true,
          text: extractText(response),
          usage: normalizeUsage(response?.usageMetadata),
          latencyMs: Date.now() - startedAt,
          model,
          provider: "gemini",
        };
      } catch (error) {
        const mapped = categorizeError(error);
        const diagnostics = extractDiagnostics(error);
        lastFailure = { mapped, diagnostics };

        if (
          attempt >= MAX_ATTEMPTS ||
          !isRetryableFailure(mapped, error, diagnostics)
        ) {
          break;
        }

        const delayMs = getRetryDelayMs(
          attempt,
          parseRetryAfterMs(diagnostics.retryAfter)
        );
        const remainingMs = deadlineAt - Date.now();

        if (delayMs + MIN_ATTEMPT_BUDGET_MS > remainingMs) {
          break;
        }

        const wait = sleepWithCancel(delayMs);
        let readyToRetry = false;

        try {
          await Promise.race([wait.promise, timeoutPromise]);
          readyToRetry = true;
        } catch {
          // Overall timeout elapsed during backoff; report the upstream failure.
        } finally {
          wait.cancel();
        }

        if (!readyToRetry) break;
      }
    }

    let finalFailure = lastFailure;
    let finalModel = model;

    if (
      lastFailure &&
      isFallbackEligible(lastFailure.mapped, lastFailure.diagnostics) &&
      deadlineAt - Date.now() >= MIN_FALLBACK_BUDGET_MS
    ) {
      const fallbackModel = getFallbackModel(model);

      if (fallbackModel) {
        // Record why the primary model was abandoned before trying the fallback.
        logProviderError({
          category: lastFailure.mapped.category,
          upstreamStatus: lastFailure.diagnostics.upstreamStatus,
          errorCode: lastFailure.diagnostics.errorCode,
          requestId: lastFailure.diagnostics.requestId,
          retryAfter: lastFailure.diagnostics.retryAfter,
          detail: lastFailure.diagnostics.detail,
          latencyMs: Date.now() - startedAt,
          model,
        });

        try {
          const response = await requestOnce(fallbackModel);

          return {
            ok: true,
            text: extractText(response),
            usage: normalizeUsage(response?.usageMetadata),
            latencyMs: Date.now() - startedAt,
            model: fallbackModel,
            provider: "gemini",
          };
        } catch (error) {
          finalFailure = {
            mapped: categorizeError(error),
            diagnostics: extractDiagnostics(error),
          };
          finalModel = fallbackModel;
        }
      }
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
    clearTimeout(timeoutId);
  }
};

module.exports = {
  generateContent,
  getConfig,
  categorizeError,
  extractDiagnostics,
};
