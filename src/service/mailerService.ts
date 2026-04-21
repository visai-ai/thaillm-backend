import fs from "fs";
import handlebars from "handlebars";
import nodemailer from "nodemailer";
import path from "path";
import { z } from "zod";

import appConfig from "@/config/appConfig";
import logger from "@/config/logger";
import { emailTemplateSenderPublisherInstance } from "@/publisher/emailTemplateSenderPublisher";
import { userSettingRepository } from "@/repository/userSettingRepository";
import dotenv from "dotenv";
dotenv.config();

interface MailerServiceConfig {
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpFromName?: string;
  smtpMailFrom?: string;
  useTLS?: boolean;
}
class MailerService {
  private transporter;
  private from: string;

  //constructor to initialize the transporter with SMTP settings
  /**
   * @param {MailerServiceConfig} param - Configuration for the mailer service
   * @param {string} [param.smtpHost] - SMTP host (default: 'localhost')
   * @param {number} [param.smtpPort] - SMTP port (default: 1025)
   * @param {string} [param.smtpUser] - SMTP username (optional)
   * @param {string} [param.smtpPass] - SMTP password (optional)
   * @param {string} [param.smtpFromName] - Name to display in the "From" field (default: 'No Reply')
   * @param {string} [param.smtpMailFrom] - Email address to use in the "From" field (default: 'no-reply@example.com')
   * @param {boolean} [param.useTLS] - Whether to use TLS (default: false)
   */
  constructor(param: MailerServiceConfig) {
    const transporteConfig = {
      host: param.smtpHost || "localhost",
      port: param.smtpPort || 1025,
      secure: param.useTLS === true, // Use TLS if configured
      auth:
        param.smtpUser && param.smtpPass
          ? {
              user: param.smtpUser,
              pass: param.smtpPass,
            }
          : undefined,
    };
    this.transporter = nodemailer.createTransport(transporteConfig);
    const mailform = param.smtpFromName || "No Reply";
    const mailfrom = param.smtpMailFrom || "no-reply@example.com";
    this.from = `${mailform} <${mailfrom}>`;
  }

  /**
   * Send a simple email
   * @param {string} to - Recipient email address
   * @param {string} subject - Email subject
   * @param {string} text - Plain text body
   * @param {string} [html] - Optional HTML body
   */
  async sendMail({
    to,
    subject,
    text,
    html,
    cc,
  }: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    cc?: string[]; // Updated to string[]
  }) {
    const mailOptions = {
      from: this.from,
      to,
      cc, // Pass the array of CC recipients
      subject,
      text,
      html,
    };
    return this.transporter.sendMail(mailOptions);
  }

  /**
   * Generate HTML from a Handlebars template
   * @param {string} templateName - Name of the template file (without extension)
   * @param {object} templateData - Data to inject into the template
   * @returns {string} Rendered HTML
   */
  private generateTemplate(
    templateName: string,
    data: Record<string, any>,
    ext: "hbs" | "txt.hbs"
  ): string {
    const templatesDir = path.join(__dirname, "../../templates");
    const templatePath = path.join(templatesDir, `${templateName}.${ext}`);
    if (!fs.existsSync(templatePath)) {
      logger.error({ templatePath }, "Template file not found");
      return "";
    }

    const source = fs.readFileSync(templatePath, "utf8");
    const compiled = handlebars.compile(source);
    return compiled(data);
  }

  /**
   * Send an email using a Handlebars template
   * @param {string} to - Recipient email address
   * @param {string} subject - Email subject
   * @param {string} templateName - Name of the template file (without extension)
   * @param {object} templateData - Data to inject into the template
   */
  async sendTemplateMail({
    to,
    subject,
    templateName,
    templateData,
    cc,
  }: {
    to: string;
    subject: string;
    templateName: string;
    templateData: Record<string, any>;
    cc?: string[]; // Updated to string[]
  }) {
    const html = this.generateTemplate(templateName, templateData, "hbs");
    const text = this.generateTemplate(templateName, templateData, "txt.hbs");
    await this.sendMail({ to, subject, text, html, cc });
  }

  async sendTemplateMailToQueue({
    to,
    subject,
    templateName,
    templateData,
    cc,
    userId,
  }: {
    to: string;
    subject: string;
    templateName: string;
    templateData: Record<string, any>;
    cc?: string[]; // Updated to string[]
    userId?: string | null;
  }) {
    const message: SendTemplateMailType = {
      to: to,
      subject: subject,
      templateName: templateName,
      templateData: templateData,
      cc: cc, // Include CC array in the message payload
    };
    if (userId) {
      try {
        // check if user has notifications enabled
        const setting = await userSettingRepository.findByUserId(userId);
        if (setting && !setting.enableEmailNotification) {
          logger.info(`Email notification disabled for user ${userId}`);
          return;
        }
      } catch {
        logger.error(`Failed to fetch user settings for user ${userId}`);
      }
    }
    await emailTemplateSenderPublisherInstance.publish(message);
  }
}

// Schema for sendTemplateMail payload
export const SendTemplateMailSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(2).max(100),
  templateName: z.string().min(1),
  templateData: z.record(z.any()),
  cc: z.array(z.string().email()).optional(), // Updated to string[]
});

// Usage example:
// const payload = { to: "test@example.com", subject: "Hello", templateName: "welcome", templateData: {} };
// SendTemplateMailSchema.parse(payload);

export type SendTemplateMailType = z.infer<typeof SendTemplateMailSchema>;

export function strToEmailTemplatePayload(
  str: string
): SendTemplateMailType | null {
  try {
    const json = JSON.parse(str);
    return SendTemplateMailSchema.parse(json);
  } catch (error) {
    logger.error({ error }, "Failed to parse email template payload");
    return null;
  }
}

export default new MailerService({
  smtpHost: appConfig.smtp.host || "localhost",
  smtpPort: appConfig.smtp.port || 1025,
  smtpUser: appConfig.smtp.user || "",
  smtpPass: appConfig.smtp.pass || "",
  useTLS: appConfig.smtp.useTLS || false,
  smtpFromName: appConfig.smtp.fromName || "No Reply",
  smtpMailFrom: appConfig.smtp.mailFrom || "no-reply@example.com",
});
