import dotenv from "dotenv";

dotenv.config();

interface AppConfig {
  postgresURL: string;
  authSecret: string;
  port: number;
  appEnv: string;
  enableCronJob: boolean;
  appBaseURL: string;
  frontendBaseURL: string;
  frontendEmailVerificationCallbackURL: string;
  frontendEmailVerificationFailedCallbackURL: string;
  frontendResetPasswordCallbackURL: string;
  llmBaseURL: string;
  llmApiKey: string;
  llmModel: string;
  llmEnableTools: boolean;
  mcpBaseURL: string;
  dbAutoMigration?: boolean;
  google: {
    clientId: string;
    clientSecret: string;
  };
  smtp: {
    host: string;
    port: number;
    user: string;
    pass: string;
    fromName: string;
    mailFrom: string;
    useTLS: boolean;
  };
  rabbitMQ: {
    url: string;
    emailTemplateQueue: string;
    chatConversationQueue: string;
  };
  adminEmails: string[];
  vapidPublicKey: string;
  vapidPrivateKey: string;
  medicalFactsApiURL: string;
  medicalFactsApiKey: string;
  prescreenApiURL: string;
  arenaModels: { name: string; baseUrl: string; apiKey: string; model: string }[];
}

const appConfig: AppConfig = {
  port: parseInt(process.env.PORT || "3001", 10),
  postgresURL:
    process.env.DATABASE_URL ||
    `postgresql://postgres:password@localhost:5439/postgres`,
  appEnv: process.env.NODE_ENV || "development",
  authSecret: process.env.AUTH_SECRET || "your-secret-key-change-in-production",
  appBaseURL: process.env.APP_BASE_URL || "http://localhost:3001",
  frontendBaseURL: process.env.FRONTEND_BASE_URL || "http://localhost:3000",
  frontendEmailVerificationCallbackURL:
    process.env.FRONTEND_EMAIL_VERIFICATION_CALLBACK_URL ||
    "http://localhost:3000/auth/verify-email",
  frontendEmailVerificationFailedCallbackURL:
    process.env.FRONTEND_EMAIL_VERIFICATION_FAILED_CALLBACK_URL ||
    "http://localhost:3000/auth/login",
  frontendResetPasswordCallbackURL:
    process.env.FRONTEND_RESET_PASSWORD_CALLBACK_URL ||
    "http://localhost:3000/auth/reset-password",

  llmBaseURL: process.env.LLM_BASE_URL || "https://ollama.safesuk.dev/api",
  llmApiKey: process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || "",
  llmModel: process.env.LLM_MODEL || "Qwen/Qwen3-30B-A3B-GPTQ-Int4",
  llmEnableTools: process.env.LLM_ENABLE_TOOLS === "true" || false,
  mcpBaseURL: process.env.MCP_BASE_URL || "http://localhost:8050",
  dbAutoMigration: process.env.DB_AUTO_MIGRATION === "true" || false,
  enableCronJob: process.env.ENABLE_CRON_JOB === "true" || false,
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  },

  smtp: {
    host: process.env.SMTP_HOST || "localhost",
    port: parseInt(process.env.SMTP_PORT || "1025", 10),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    fromName: process.env.SMTP_FROM_NAME || "No Reply",
    mailFrom: process.env.SMTP_MAIL_FROM || "",
    useTLS: process.env.SMTP_USE_TLS === "true" || false,
  },

  rabbitMQ: {
    url: process.env.RABBITMQ_URL || "amqp://guest:guest@localhost:5672",
    emailTemplateQueue:
      process.env.EMAIL_TEMPLATE_QUEUE || "bdi.email.template.queue",
    chatConversationQueue:
      process.env.CHAT_CONVERSATION_QUEUE || "bdi.chat.conversation.queue",
  },
  adminEmails: (
    process.env.ADMIN_EMAILS || "nattapats_visai@vistec.ac.th"
  ).split(","),
  vapidPublicKey: process.env.VAPID_KEYS_PUBLIC_KEY || "",
  vapidPrivateKey: process.env.VAPID_KEYS_PRIVATE_KEY || "",
  medicalFactsApiURL: process.env.MEDICAL_FACTS_API_URL || "",
  medicalFactsApiKey: process.env.MEDICAL_FACTS_API_KEY || "",
  prescreenApiURL: process.env.PRESCREEN_API_URL || "http://0.0.0.0:8080/api/v1",
  arenaModels: Array.from({ length: 5 }, (_, i) => ({
    name: process.env[`LLM_ARENA_${i + 1}_NAME`] || "",
    baseUrl: process.env[`LLM_ARENA_${i + 1}_BASE_URL`] || "",
    apiKey: process.env[`LLM_ARENA_${i + 1}_API_KEY`] || "",
    model: process.env[`LLM_ARENA_${i + 1}_MODEL`] || "",
  })).filter((m) => m.name && m.baseUrl && m.model),
};

export default appConfig;
