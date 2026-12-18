jest.mock("@google/genai", () => ({ GoogleGenAI: jest.fn() }));

const { GoogleGenAI } = require("@google/genai");
const { generateContent } = require("../../../services/ai/geminiService");

const successResponse = (text = "Generated copy") => ({
  text,
  usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 12, totalTokenCount: 22 },
});

const providerError = (status, message = "upstream error") => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const setupProvider = (implementation) => {
  const call = jest.fn(implementation);
  GoogleGenAI.mockImplementation(() => ({ models: { generateContent: call } }));
  return call;
};

describe("Gemini provider behavior with mocked SDK", () => {
  const envKeys = [
    "GEMINI_API_KEY", "GEMINI_MODEL", "GEMINI_FALLBACK_MODEL",
    "GEMINI_FALLBACK_MODELS", "AI_TIMEOUT_MS", "AI_OVERALL_TIMEOUT_MS",
  ];
  const previous = {};

  beforeAll(() => {
    for (const key of envKeys) previous[key] = process.env[key];
  });

  afterAll(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "mock-only-key";
    process.env.GEMINI_MODEL = "mock-primary";
    process.env.GEMINI_FALLBACK_MODEL = "";
    process.env.GEMINI_FALLBACK_MODELS = "mock-fallback,mock-last";
    process.env.AI_TIMEOUT_MS = "10000";
    process.env.AI_OVERALL_TIMEOUT_MS = "20000";
    GoogleGenAI.mockReset();
  });

  it("returns successful generated text and normalized usage from the primary", async () => {
    const call = setupProvider().mockResolvedValueOnce(successResponse());
    const result = await generateContent({ instructions: "system", input: "topic" });
    expect(result).toMatchObject({ ok: true, text: "Generated copy", model: "mock-primary", provider: "gemini" });
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 12, totalTokens: 22 });
    expect(call).toHaveBeenCalledTimes(1);
    expect(call.mock.calls[0][0].model).toBe("mock-primary");
  });

  it.each([
    ["504 deadline", providerError(504, "Deadline expired before operation could complete.")],
    ["SDK deadline code", Object.assign(new Error("deadline"), { code: "DEADLINE_EXCEEDED" })],
    ["503 unavailable", providerError(503)],
  ])("falls back once after primary %s", async (_label, error) => {
    const call = setupProvider()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(successResponse("Fallback copy"));
    const result = await generateContent({ instructions: "system", input: "topic" });
    expect(result).toMatchObject({ ok: true, text: "Fallback copy", model: "mock-fallback" });
    expect(call.mock.calls.map(([args]) => args.model)).toEqual(["mock-primary", "mock-fallback"]);
  });

  it("tries each distinct configured fallback once and returns the final sanitized error", async () => {
    const call = setupProvider().mockRejectedValue(providerError(503, "private upstream details"));
    const result = await generateContent({ instructions: "system", input: "topic" });
    expect(result).toMatchObject({ ok: false, category: "unavailable", status: 502, model: "mock-last" });
    expect(result.message).toBe("AI provider is unavailable");
    expect(call.mock.calls.map(([args]) => args.model)).toEqual(["mock-primary", "mock-fallback", "mock-last"]);
  });

  it("does not retry a local per-request timeout", async () => {
    process.env.AI_TIMEOUT_MS = "1000";
    const call = setupProvider(() => new Promise(() => {}));
    const result = await generateContent({ instructions: "system", input: "topic" });
    expect(result).toMatchObject({ ok: false, category: "timeout", status: 504 });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("does not retry a rate limit or duplicate a possibly accepted request", async () => {
    const call = setupProvider().mockRejectedValue(providerError(429));
    const result = await generateContent({ instructions: "system", input: "topic" });
    expect(result).toMatchObject({ ok: false, category: "rate_limit", status: 429 });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("does not retry an ambiguous network failure", async () => {
    const error = Object.assign(new Error("connection reset"), { code: "ECONNRESET" });
    const call = setupProvider().mockRejectedValue(error);
    const result = await generateContent({ instructions: "system", input: "topic" });
    expect(result).toMatchObject({ ok: false, category: "provider_error", status: 502 });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("classifies an empty provider response without invoking fallback", async () => {
    const call = setupProvider().mockResolvedValue({ candidates: [] });
    const result = await generateContent({ instructions: "system", input: "topic" });
    expect(result).toMatchObject({ ok: false, category: "invalid_response", status: 502 });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("does not send a provider request when the overall budget is below 10 seconds", async () => {
    process.env.AI_TIMEOUT_MS = "5000";
    process.env.AI_OVERALL_TIMEOUT_MS = "1000";
    const call = setupProvider(() => new Promise(() => {}));
    const result = await generateContent({ instructions: "system", input: "topic" });
    expect(result).toMatchObject({ ok: false, category: "timeout", status: 504 });
    expect(call).not.toHaveBeenCalled();
  });

  it("deduplicates fallbacks and never repeats the primary model", async () => {
    process.env.GEMINI_FALLBACK_MODELS = "mock-primary,mock-fallback,mock-fallback";
    const call = setupProvider().mockRejectedValue(providerError(503));
    await generateContent({ instructions: "system", input: "topic" });
    expect(call.mock.calls.map(([args]) => args.model)).toEqual(["mock-primary", "mock-fallback"]);
  });
});

