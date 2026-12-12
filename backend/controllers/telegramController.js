const TelegramConnection = require("../models/TelegramConnection");
const getClientIp = require("../utils/getClientIp");
const {
  recordSecurityEvent,
  recordAuditLog,
} = require("../services/securityService");
const {
  verifyChannelAccess,
} = require("../services/telegram/telegramConnectionService");

const sanitizeConnection = (connection) => {
  if (!connection) {
    return {
      connected: false,
      status: "disconnected",
    };
  }

  const connected = connection.status === "connected";

  return {
    connected,
    status: connection.status || "disconnected",
    channelId: connected ? connection.channelId || "" : "",
    channelTitle: connected ? connection.channelTitle || "" : "",
    channelUsername: connected ? connection.channelUsername || "" : "",
    botUsername: connected ? connection.botUsername || "" : "",
    connectedAt: connected ? connection.connectedAt || null : null,
    lastVerifiedAt: connected ? connection.lastVerifiedAt || null : null,
    lastErrorCategory: connection.lastErrorCategory || "",
  };
};

const httpStatusForCategory = (category) => {
  switch (category) {
    case "invalid_input":
    case "invalid_channel":
      return 400;
    case "forbidden":
    case "missing_permission":
      return 403;
    case "not_configured":
      return 503;
    default:
      return 502;
  }
};

const recordConnectionEvent = ({
  req,
  type,
  severity,
  outcome,
  action,
  metadata = {},
}) => {
  const companyId = req.company?._id;

  recordSecurityEvent({
    type,
    severity,
    outcome,
    actorUserId: req.user?._id,
    companyId,
    action,
    resourceType: "telegram_connection",
    resourceId: companyId ? String(companyId) : "",
    ip: getClientIp(req),
    userAgent: req.headers["user-agent"],
    metadata,
  });
};

const recordConnectionAudit = ({
  req,
  action,
  outcome = "success",
  metadata = {},
}) => {
  const companyId = req.company?._id;

  recordAuditLog({
    action,
    resourceType: "telegram_connection",
    resourceId: companyId ? String(companyId) : "",
    companyId,
    outcome,
    actorUserId: req.user?._id,
    ip: getClientIp(req),
    metadata,
  });
};

const getTelegramStatus = async (req, res) => {
  try {
    const connection = await TelegramConnection.findOne({
      companyId: req.company._id,
    }).lean();

    return res.json({
      success: true,
      data: {
        connection: sanitizeConnection(connection),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not load Telegram connection status",
    });
  }
};

const connectTelegram = async (req, res) => {
  try {
    const channelInput = req.body?.channel;

    const verification = await verifyChannelAccess({ channelInput });

    if (!verification.ok) {
      const status = httpStatusForCategory(verification.category);

      if (req.company?._id) {
        try {
          await TelegramConnection.findOneAndUpdate(
            { companyId: req.company._id },
            {
              $set: {
                lastErrorCategory: verification.category || "telegram_error",
                lastErrorAt: new Date(),
              },
            },
            { upsert: false }
          );
        } catch {
          // Best-effort error bookkeeping must not break the response.
        }
      }

      recordConnectionEvent({
        req,
        type: "telegram.connection.failed",
        severity: status === 403 ? "medium" : "low",
        outcome: "failure",
        action: "telegram.connect",
        metadata: { status: verification.category || "telegram_error" },
      });

      return res.status(status).json({
        success: false,
        message: verification.message || "Could not connect Telegram channel",
      });
    }

    const now = new Date();

    const connection = await TelegramConnection.findOneAndUpdate(
      { companyId: req.company._id },
      {
        $set: {
          channelId: verification.channelId,
          channelUsername: verification.channelUsername || "",
          channelTitle: verification.channelTitle || "",
          chatType: verification.chatType || "channel",
          botId: verification.botId,
          botUsername: verification.botUsername || "",
          status: "connected",
          connectedBy: req.user._id,
          connectedAt: now,
          lastVerifiedAt: now,
          lastErrorCategory: "",
          lastErrorAt: null,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();

    recordConnectionAudit({
      req,
      action: "telegram.connection.connected",
      outcome: "success",
      metadata: { status: "connected" },
    });
    recordConnectionEvent({
      req,
      type: "telegram.connection.connected",
      severity: "low",
      outcome: "success",
      action: "telegram.connect",
      metadata: { status: "connected" },
    });

    return res.json({
      success: true,
      message: "Telegram channel connected successfully",
      data: {
        connection: sanitizeConnection(connection),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not connect Telegram channel",
    });
  }
};

const testTelegram = async (req, res) => {
  try {
    const connection = await TelegramConnection.findOne({
      companyId: req.company._id,
    }).lean();

    if (!connection || connection.status !== "connected" || !connection.channelId) {
      return res.status(409).json({
        success: false,
        message: "No active Telegram connection to test",
      });
    }

    const verification = await verifyChannelAccess({
      channelInput: connection.channelId,
    });

    if (!verification.ok) {
      try {
        await TelegramConnection.updateOne(
          { _id: connection._id },
          {
            $set: {
              lastErrorCategory: verification.category || "telegram_error",
              lastErrorAt: new Date(),
            },
          }
        );
      } catch {
        // Best-effort error bookkeeping must not break the response.
      }

      recordConnectionEvent({
        req,
        type: "telegram.connection.test_failed",
        severity: "medium",
        outcome: "failure",
        action: "telegram.test",
        metadata: { status: verification.category || "telegram_error" },
      });

      return res.status(httpStatusForCategory(verification.category)).json({
        success: false,
        message: verification.message || "Telegram connection test failed",
      });
    }

    const updated = await TelegramConnection.findOneAndUpdate(
      { _id: connection._id },
      {
        $set: {
          channelUsername: verification.channelUsername || connection.channelUsername || "",
          channelTitle: verification.channelTitle || connection.channelTitle || "",
          botId: verification.botId,
          botUsername: verification.botUsername || "",
          lastVerifiedAt: new Date(),
          lastErrorCategory: "",
          lastErrorAt: null,
        },
      },
      { new: true }
    ).lean();

    recordConnectionAudit({
      req,
      action: "telegram.connection.tested",
      outcome: "success",
      metadata: { status: "connected" },
    });
    recordConnectionEvent({
      req,
      type: "telegram.connection.tested",
      severity: "low",
      outcome: "success",
      action: "telegram.test",
      metadata: { status: "connected" },
    });

    return res.json({
      success: true,
      message: "Telegram connection verified",
      data: {
        connection: sanitizeConnection(updated),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not test Telegram connection",
    });
  }
};

const disconnectTelegram = async (req, res) => {
  try {
    const connection = await TelegramConnection.findOne({
      companyId: req.company._id,
    });

    if (!connection) {
      return res.status(404).json({
        success: false,
        message: "Telegram connection not found",
      });
    }

    connection.status = "disconnected";
    connection.channelId = "";
    connection.channelUsername = "";
    connection.channelTitle = "";
    connection.chatType = "";
    connection.botId = null;
    connection.botUsername = "";
    connection.connectedBy = null;
    connection.connectedAt = null;
    connection.lastVerifiedAt = null;
    connection.lastErrorCategory = "";
    connection.lastErrorAt = null;

    await connection.save();

    recordConnectionAudit({
      req,
      action: "telegram.connection.disconnected",
      outcome: "success",
      metadata: { status: "disconnected" },
    });
    recordConnectionEvent({
      req,
      type: "telegram.connection.disconnected",
      severity: "low",
      outcome: "success",
      action: "telegram.disconnect",
      metadata: { status: "disconnected" },
    });

    return res.json({
      success: true,
      message: "Telegram connection disconnected",
      data: {
        connection: sanitizeConnection(connection.toObject()),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not disconnect Telegram connection",
    });
  }
};

const deleteTelegram = async (req, res) => {
  try {
    const connection = await TelegramConnection.findOne({
      companyId: req.company._id,
    });

    if (!connection) {
      return res.status(404).json({
        success: false,
        message: "Telegram connection not found",
      });
    }

    await connection.deleteOne();

    recordConnectionAudit({
      req,
      action: "telegram.connection.deleted",
      outcome: "success",
      metadata: { status: "deleted" },
    });
    recordConnectionEvent({
      req,
      type: "telegram.connection.deleted",
      severity: "medium",
      outcome: "success",
      action: "telegram.delete",
      metadata: { status: "deleted" },
    });

    return res.json({
      success: true,
      message: "Telegram connection deleted",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Could not delete Telegram connection",
    });
  }
};

module.exports = {
  getTelegramStatus,
  connectTelegram,
  testTelegram,
  disconnectTelegram,
  deleteTelegram,
};
