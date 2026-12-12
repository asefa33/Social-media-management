const {
  getBot,
  isConfigured,
  categorizeTelegramError,
} = require("./telegramClient");

const NUMERIC_CHAT_ID = /^-?\d{1,20}$/;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{5,32}$/;

const MAX_CHANNEL_INPUT_LENGTH = 100;

const parseChannelInput = (input) => {
  const raw = String(input ?? "").trim();

  if (!raw) {
    return { error: "Channel username or chat ID is required" };
  }

  if (raw.length > MAX_CHANNEL_INPUT_LENGTH) {
    return { error: "Channel username or chat ID is too long" };
  }

  if (NUMERIC_CHAT_ID.test(raw)) {
    return {
      kind: "chat_id",
      apiRef: raw,
      channelUsername: "",
    };
  }

  const withoutAt = raw.startsWith("@") ? raw.slice(1) : raw;

  if (!USERNAME_PATTERN.test(withoutAt)) {
    return {
      error:
        "Enter a valid Telegram channel username (e.g. @mychannel) or numeric chat ID",
    };
  }

  return {
    kind: "username",
    apiRef: `@${withoutAt}`,
    channelUsername: withoutAt,
  };
};

const verifyBotIdentity = async (bot) => {
  const me = await bot.telegram.getMe();

  return {
    botId: me?.id ?? null,
    botUsername: me?.username ? String(me.username) : "",
  };
};

const verifyChannelAccess = async ({ channelInput }) => {
  if (!isConfigured()) {
    return {
      ok: false,
      category: "not_configured",
      message: "Telegram bot is not configured",
    };
  }

  const parsed = parseChannelInput(channelInput);

  if (parsed.error) {
    return {
      ok: false,
      category: "invalid_input",
      message: parsed.error,
    };
  }

  const bot = getBot();

  if (!bot) {
    return {
      ok: false,
      category: "not_configured",
      message: "Telegram bot is not configured",
    };
  }

  try {
    const { botId, botUsername } = await verifyBotIdentity(bot);

    const chat = await bot.telegram.getChat(parsed.apiRef);

    if (!chat || !chat.id) {
      return {
        ok: false,
        category: "invalid_channel",
        message: "Telegram could not find or access the channel",
      };
    }

    if (chat.type !== "channel") {
      return {
        ok: false,
        category: "invalid_channel",
        message: "The provided chat is not a Telegram channel",
      };
    }

    const member = await bot.telegram.getChatMember(chat.id, botId);

    const isAdmin =
      member &&
      (member.status === "administrator" || member.status === "creator");

    const canPost = member ? member.can_post_messages !== false : false;

    if (!isAdmin || !canPost) {
      return {
        ok: false,
        category: "missing_permission",
        message:
          "The bot must be a channel administrator with posting permission",
      };
    }

    return {
      ok: true,
      channelId: String(chat.id),
      channelUsername:
        chat.username || parsed.channelUsername || "",
      channelTitle: chat.title ? String(chat.title) : "",
      chatType: chat.type,
      botId,
      botUsername,
    };
  } catch (error) {
    const mapped = categorizeTelegramError(error);

    return {
      ok: false,
      category: mapped.category,
      message: mapped.message,
    };
  }
};

module.exports = {
  parseChannelInput,
  verifyChannelAccess,
};
