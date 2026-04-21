import "dotenv/config";

import logger from "@/config/logger";
import pinoLogger from "@/middleware/pinoLogger";
import { swaggerUI } from "@hono/swagger-ui";
import { OpenAPIHono } from "@hono/zod-openapi";

import appConfig from "@/config/appConfig";
import { ChatConversationConsumer } from "@/consumer/chatConversationConsumer";
import { EmailTemplateSenderConsumer } from "@/consumer/emailTemplateSenderConsumer";
import { cronService } from "@/service/cronService";

import { cors } from "hono/cors";
import { onCloseDB, runMigrations } from "./db";

import adminCronRoute from "@/route/admin/cron/route";
import AIAppointmentRoute from "@/route/ai-appointment";
import AIChatRoute from "@/route/ai-chat";
import ApiKeyRoute from "@/route/api-key";
import AppointmentRoute from "@/route/appointment";
import AuthRoute from "@/route/auth";
import { ArenaRoute } from "@/route/arena";
import { ChatRoute } from "@/route/chat";
import HealthRoute from "@/route/health";
import MedicalReminderRoute from "@/route/medicalReminderSchedule/route";
import PushNotificationRoute from "@/route/pushNotification";
import UserRoute from "@/route/user";
import { secureHeaders } from "hono/secure-headers";
import { auth } from "./lib/auth";
import { chatConversationPublisherInstance } from "./publisher/chatConversationPublisher";
import { emailTemplateSenderPublisherInstance } from "./publisher/emailTemplateSenderPublisher";
import { seedAdminIfNeeded } from "./service/userService";
import { arenaService } from "@/service/arenaService";

export const frontendHostURL = new URL(appConfig.frontendBaseURL).hostname.replace(
  /\/$/,
  ""
);
export const basePath = new URL(appConfig.appBaseURL).pathname.replace(
  /\/$/,
  ""
);
export const app = new OpenAPIHono().basePath(basePath);
app.use(
  "*",
  cors({
    origin: [
      frontendHostURL,
      "http://localhost:3000",
      "http://localhost:5173",
    ],
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "x-api-key"],
    exposeHeaders: ["Content-Length", "Content-Type"],
    maxAge: 3600,
  })
);
// Make sure preflights are handled
app.options("*", cors());
app.use(secureHeaders());

const port = appConfig.port;

app.use(pinoLogger());

// Add Bearer Auth security scheme to the registry
app.openAPIRegistry.registerComponent("securitySchemes", "BearerAuth", {
  type: "http",
  scheme: "bearer",
  description: "Bearer token authentication",
});

app.openAPIRegistry.registerComponent("securitySchemes", "ApiKeyAuth", {
  type: "apiKey",
  in: "header", // or 'query'
  name: "x-api-key", // or your prefer  red header name
  description: "API Key authentication",
});

// OpenAPI documentation
const docParams = {
  openapi: "3.0.0",
  info: {
    version: "1.0.0",
    title: "BDI API",
    description: "A RESTful API for BDI",
  },
  servers: [
    {
      url: `http://localhost:${port}`,
      description: "Development server",
    },
  ],
};
app.doc("/doc", docParams);
app.doc("/docs/json", docParams);

// better-auth
app.all("/api/auth/*", (c) => auth.handler(c.req.raw));

// Swagger UI
app.get("/docs", swaggerUI({ url: `${basePath}/docs/json` }));

// Health check route
app.route("/", HealthRoute);
// auth route
app.route("/", AuthRoute);

// User routes
app.route("/", UserRoute);

// Appointment routes
app.route("/", AppointmentRoute);

// AI Appointment routes
app.route("/llmaas", AIAppointmentRoute);

// AI Chat (SSE) routes
app.route("/llmaas", AIChatRoute);

// Chat History routes
app.route("/", ChatRoute);

// Arena routes
app.route("/", ArenaRoute);

// Medical Reminder Schedule routes
app.route("/", MedicalReminderRoute);

// API Key routes
app.route("/", ApiKeyRoute);

// Push Notification routes
app.route("/", PushNotificationRoute);

// Cron job management routes (admin only in production)
app.route("/", adminCronRoute);

// Log server startup
logger.info(
  {
    port,
    env: appConfig.appEnv,
    docs: `http://localhost:${port}/docs`,
  },
  `🚀 BDI API Server starting on port ${port}`
);

logger.info(`📚 API documentation available at http://localhost:${port}/docs`);

// Start cron jobs for session cleanup (only if not already set up)
if (appConfig.enableCronJob) {
  // Check if tasks are already set up to prevent duplicates during hot reload
  if (!cronService.isRunning()) {
    cronService.setupTasks();
    cronService.startAll();
    logger.info("🕐 Cron jobs started");
  } else {
    logger.info("🕐 Cron jobs already running, skipping setup");
  }
} else {
  logger.info("🕐 Cron jobs disabled");
}

if (appConfig.dbAutoMigration) {
  runMigrations()
    .then(async () => {
      logger.info("Database migrations completed successfully");
      // Seed admin after migrations to ensure schema is ready
      seedAdminIfNeeded().catch((error) => {
        logger.error({ error }, "Seed admin failed after migrations");
      });
      await arenaService.seedFromEnv();
    })
    .catch((error) => {
      logger.info("Database migrations not successful");
      console.log(error);
    });
}
// Also attempt seeding when auto-migration is disabled
if (!appConfig.dbAutoMigration) {
  seedAdminIfNeeded().catch((error) => {
    logger.error({ error }, "Seed admin failed (no migrations path)");
  });
  arenaService.seedFromEnv().catch((error) => {
    logger.error({ error }, "Seed arena models failed (no migrations path)");
  });
}

// Global email consumer reference
let globalEmailConsumer: EmailTemplateSenderConsumer | null = null;
// Global chat conversation consumer reference
let globalChatConversationConsumer: ChatConversationConsumer | null = null;

// Prevent multiple instances during hot reload
let isShuttingDown = false;
let serverInstance: any = null;
let isBootstrapRunning = false;

// Graceful shutdown
const shutdown = async () => {
  if (isShuttingDown) {
    logger.info("Shutdown already in progress, skipping...");
    return;
  }

  isShuttingDown = true;
  logger.info("Graceful shutdown initiated...");

  try {
    // Stop cron jobs only once
    if (cronService) {
      cronService.stopAll();
      cronService.clearTasks();
      logger.info("Cron jobs stopped");
    }

    // Close database connections
    await onCloseDB();
    logger.info("Database connections closed");

    // Stop email consumer if it exists
    if (globalEmailConsumer) {
      await globalEmailConsumer.stop();
      logger.info("Email consumer stopped");
    }

    // Stop chat conversation consumer if it exists
    if (globalChatConversationConsumer) {
      await globalChatConversationConsumer.stop();
      logger.info("Chat conversation consumer stopped");
    }

    // Stop server if it exists
    if (serverInstance) {
      serverInstance.stop();
      logger.info("Server stopped");
    }

    // Reset global flags
    isBootstrapRunning = false;
    serverInstance = null;
    globalEmailConsumer = null;
    globalChatConversationConsumer = null;

    // Perform other cleanup tasks if needed

    logger.info("Cleanup completed. Exiting...");
    process.exit(0);
  } catch (error) {
    logger.error({ error }, "Error during shutdown");
    process.exit(1);
  }
};

// Remove existing signal handlers to prevent duplicates during hot reload
process.removeAllListeners("SIGINT");
process.removeAllListeners("SIGTERM");

// Listen for termination signals
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

import { testDatabaseConnection } from "./db";

async function bootstrap() {
  // Check if already shutting down, server already exists, or bootstrap already running
  if (isShuttingDown || serverInstance || isBootstrapRunning) {
    logger.info(
      "Server already running, shutting down, or bootstrap in progress, skipping bootstrap"
    );
    return false;
  }

  isBootstrapRunning = true;
  logger.info("Bootstrap process starting");

  // First test database connection
  logger.info("Testing database connection");
  const dbConnected = await testDatabaseConnection();

  if (!dbConnected) {
    logger.error("Failed to connect to database. Application will not start.");
    process.exit(1);
  }

  logger.info("Database connection successful");

  // Continue with other bootstrap tasks
  try {
    const rabbitMQURL = appConfig.rabbitMQ.url;
    const queueName = appConfig.rabbitMQ.emailTemplateQueue;

    logger.info("Starting email template consumer");
    if (!globalEmailConsumer) {
      globalEmailConsumer = new EmailTemplateSenderConsumer(
        rabbitMQURL,
        queueName
      );
      await globalEmailConsumer.start();
    } else {
      logger.info("Email consumer already exists, skipping creation");
    }

    logger.info("Connecting to email template publisher");
    await emailTemplateSenderPublisherInstance.connect();

    // Start chat conversation consumer
    const chatConversationQueueName = appConfig.rabbitMQ.chatConversationQueue;
    logger.info("Starting chat conversation consumer");
    if (!globalChatConversationConsumer) {
      globalChatConversationConsumer = new ChatConversationConsumer(
        rabbitMQURL,
        chatConversationQueueName
      );
      await globalChatConversationConsumer.start();
    } else {
      logger.info(
        "Chat conversation consumer already exists, skipping creation"
      );
    }

    logger.info("Connecting to chat conversation publisher");
    await chatConversationPublisherInstance.connect();

    logger.info("Bootstrap completed successfully");
    isBootstrapRunning = false;
    return true;
  } catch (error) {
    logger.error({ error }, "Bootstrap process failed");
    isBootstrapRunning = false;
    return false;
  }
}

bootstrap()
  .then((success) => {
    if (success) {
      logger.info(`Starting server on port ${port}`);
      serverInstance = Bun.serve({
        fetch: app.fetch,
        port: port,
        idleTimeout: 60,
      });
      logger.info(`Server started successfully on port ${port}`);
    } else {
      logger.error(
        "Failed to complete bootstrap process. Server will not start."
      );
      process.exit(1);
    }
  })
  .catch((error) => {
    logger.error({ error }, "Fatal error during bootstrap");
    process.exit(1);
  });
