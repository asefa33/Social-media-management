const { Telegraf } = require("telegraf");

let botInstance = null;

const getBotToken = () => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  return typeof token === "string" && token.trim() ? token.trim() : "";
};

const getBot = () => {
  const token = getBotToken();

  if (!token) {
    return null;
  }

  if (!botInstance) {
    botInstance = new Telegraf(token);
  }

  return botInstance;
};

const resetBot = () => {
  botInstance = null;
};

const extractErrorCode = (error) => {
  return (
    error?.response?.error_code ??
    error?.error_code ??
    error?.code ??
    error?.status ??
    null
  );
};

const categorizeTelegramError = (error) => {
  const code = extractErrorCode(error);

  if (code === 400) {
    return {
      category: "invalid_channel",
      message: "Telegram could not find or access the channel",
    };
  }

  if (code === 403) {
    return {
      category: "forbidden",
      message: "The bot is not allowed to perform this action",
    };
  }

  if (code === 429) {
    return {
      category: "rate_limited",
      message: "Telegram rate limit exceeded. Please try again later.",
    };
  }

  if (
    error?.name === "AbortError" ||
    error?.code === "ETIMEDOUT" ||
    error?.code === "ECONNABORTED" ||
    /timeout/i.test(String(error?.message || ""))
  ) {
    return {
      category: "timeout",
      message: "Telegram request timed out",
    };
  }

  if (
    typeof code === "number" &&
    code >= 500
  ) {
    return {
      category: "unavailable",
      message: "Telegram service is unavailable",
    };
  }

  return {
    category: "telegram_error",
    message: "Telegram request failed",
  };
};

const isConfigured = () => Boolean(getBotToken());

module.exports = {
  getBot,
  getBotToken,
  isConfigured,
  resetBot,
  extractErrorCode,
  categorizeTelegramError,
};
