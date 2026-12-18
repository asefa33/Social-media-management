
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

// Validate environment variables before starting
const { validateEnv, getEnvInfo } = require("./utils/validateEnv");
if (!validateEnv()) {
  console.error("❌ Server startup aborted due to environment validation errors");
  process.exit(1);
}

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const companyRoutes = require("./routes/companyRoutes");
const telegramRoutes = require("./routes/telegramRoutes");
const postRoutes = require("./routes/postRoutes");
const aiRoutes = require("./routes/aiRoutes");
const socialAccountRoutes = require("./routes/socialAccountRoutes");
const publishRoutes = require("./routes/publishRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const mediaRoutes = require("./routes/mediaRoutes");
const mediaFolderRoutes = require("./routes/mediaFolderRoutes");
const { initializeStorage } = require("./services/storageService");
const swaggerOptions = require("./swagger");
const setUploadResponseHeaders = require("./utils/uploadResponseHeaders");
const {
  startSecurityScheduler,
  stopSecurityScheduler,
} = require("./services/securityScheduler");
const {
  startTelegramPublishScheduler,
  stopTelegramPublishScheduler,
} = require("./services/telegram/telegramScheduler");
const {
  runStartupRecovery,
  startTelegramRecoveryScheduler,
  stopTelegramRecoveryScheduler,
} = require("./services/telegram/telegramRecovery");

const app = express();

// Trust proxy - enables correct IP extraction behind reverse proxies (nginx, ALB, etc.)
// Set to 1 to trust the first proxy hop
// In production, verify this matches your infrastructure
app.set("trust proxy", 1);

// Middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json());

// Serve uploaded files statically
const path = require("path");
const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, "uploads");
app.use(
  "/uploads",
  express.static(uploadDir, { setHeaders: setUploadResponseHeaders })
);

// Home route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "AI Social Media Publisher API is running!",
  });
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Server is healthy",
  });
});

// The Swagger packages are not installed in this project. Serve the existing
// OpenAPI definition as JSON without adding a runtime dependency or altering
// any API routes.
app.get(["/api-docs", "/api-docs/openapi.json"], (req, res) => {
  res.json(swaggerOptions.swaggerDefinition);
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/companies", aiRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/companies", telegramRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/social-accounts", socialAccountRoutes);
app.use("/api/publish", publishRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/companies/:companyId/media", mediaRoutes);
app.use("/api/companies/:companyId/media-folders", mediaFolderRoutes);

// Error handling
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");
app.use(notFoundHandler);
app.use(errorHandler);

// Start server after database connection
const startServer = async () => {
  try {
    await connectDB();

    // Initialize storage directory
    await initializeStorage();

    await runStartupRecovery();
    startTelegramRecoveryScheduler();
    await startTelegramPublishScheduler({ runOnStart: true });

    const PORT = process.env.PORT || 5000;

    const server = app.listen(PORT, () => {
      console.log(`\n🚀 Server running on http://localhost:${PORT}`);
      console.log(`📚 API Documentation: http://localhost:${PORT}/api-docs`);
      console.log(`🏥 Health Check: http://localhost:${PORT}/api/health`);

      const envInfo = getEnvInfo();
      console.log('\n📊 Server Configuration:');
      console.log(`   Environment: ${envInfo.nodeEnv}`);
      console.log(`   Node.js: ${envInfo.nodeVersion}`);
      console.log(`   Database: ${envInfo.hasDatabase ? '✅' : '❌'}`);
      console.log(`   AI Provider: ${envInfo.hasAI ? '✅' : '❌'}`);
      console.log(`   Telegram: ${envInfo.hasTelegram ? '✅' : '❌'}`);
      console.log(`   Email: ${envInfo.hasEmail ? '✅' : '❌'}`);
      console.log(`   Telegram Scheduler: ${envInfo.schedulersEnabled.telegram ? '✅ Enabled' : '⏸️  Disabled'}`);
      console.log(`   Security Scheduler: ${envInfo.schedulersEnabled.security ? '✅ Enabled' : '⏸️  Disabled'}`);
      console.log('');
    });

    startSecurityScheduler();

    const shutdown = (signal) => {
      console.log(`Received ${signal}, shutting down...`);
      stopSecurityScheduler();
      stopTelegramPublishScheduler();
      stopTelegramRecoveryScheduler();

      if (typeof server.closeAllConnections === "function") {
        server.closeAllConnections();
      }

      server.close(() => {
        mongoose.disconnect().finally(() => process.exit(0));
      });

      setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  startServer();
}

module.exports = app;
