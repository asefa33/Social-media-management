const OpenAIModule = require("openai");
const OpenAI = OpenAIModule.default || OpenAIModule;

const getConfig = () => {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const maxOutputTokens = parseInt(process.env.AI_MAX_OUTPUT_TOKENS, 10) || 800;
  const timeoutMs = parseInt(process.env.AI_TIMEOUT_MS, 10) || 30000;

  return { apiKey, model, maxOutputTokens, timeoutMs };
};

const extractText = (response) => {
  if (response?.output_text) {
    return String(response.output_text);
  }

  const output = Array.isArray(response?.output) ? response.output : [];

  for (const item of output) {
    if (item?.type !== "message" || !Array.isArray(item.content)) continue;

    for (const part of item.content) {
      if (part?.type === "output_text" && part.text) {
        return String(part.text);
      }
      if (part?.text) {
        return String(part.text);
      }
    }
  }

  return "";
};

const normalizeUsage = (usage) => {
  if (!usage) {
    return { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  }

  const inputTokens = usage.input_tokens ?? usage.prompt_tokens ?? 0;
  const outputTokens = usage.output_tokens ?? usage.completion_tokens ?? 0;
  const totalTokens = usage.total_tokens ?? inputTokens + outputTokens;

  return {
    inputTokens: inputTokens || 0,
    outputTokens: outputTokens || 0,
    totalTokens: totalTokens || 0,
  };
};

const categorizeError = (error) => {
  const status = error?.status || error?.statusCode || error?.response?.status;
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

const generateContent = async ({ instructions, input }) => {
  const { apiKey, model, maxOutputTokens, timeoutMs } = getConfig();

  if (!apiKey) {
    return {
      ok: false,
      category: "configuration",
      status: 503,
      message: "AI service is not configured",
    };
  }

  if (!model) {
    return {
      ok: false,
      category: "configuration",
      status: 503,
      message: "AI model is not configured",
    };
  }

  let client;

  try {
    client = new OpenAI({ apiKey, timeout: timeoutMs, maxRetries: 1 });
  } catch {
    return {
      ok: false,
      category: "configuration",
      status: 503,
      message: "AI service is not configured",
    };
  }

  const startedAt = Date.now();

  try {
    const response = await client.responses.create({
      model,
      instructions,
      input,
      store: false,
      max_output_tokens: maxOutputTokens,
    });

    return {
      ok: true,
      text: extractText(response),
      usage: normalizeUsage(response?.usage),
      latencyMs: Date.now() - startedAt,
      model,
    };
  } catch (error) {
    const mapped = categorizeError(error);

    return {
      ok: false,
      ...mapped,
      latencyMs: Date.now() - startedAt,
      model,
    };
  }
};

module.exports = {
  generateContent,
  getConfig,
};
