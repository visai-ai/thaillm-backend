import { emailTemplateSenderPublisherInstance } from "@/publisher/emailTemplateSenderPublisher";
import { userSettingRepository } from "@/repository/userSettingRepository";
import mailerService, {
  SendTemplateMailSchema,
  strToEmailTemplatePayload,
} from "@/service/mailerService";
import fs from "fs";
import handlebars from "handlebars";
import path from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/config/appConfig", () => ({
  default: {
    smtp: {
      host: "localhost",
      port: 1025,
      user: "",
      pass: "",
      fromName: "Test",
      mailFrom: "test@test.com",
      useTLS: false,
    },
  },
}));

const { mockSendMail } = vi.hoisted(() => {
  const mockSendMail = vi
    .fn()
    .mockResolvedValue({ messageId: "test-message-id" });
  return { mockSendMail };
});

vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail: mockSendMail,
    })),
  },
}));

vi.mock("@/publisher/emailTemplateSenderPublisher", () => ({
  emailTemplateSenderPublisherInstance: {
    publish: vi.fn(),
  },
}));

vi.mock("@/repository/userSettingRepository", () => ({
  userSettingRepository: {
    findByUserId: vi.fn(),
  },
}));

vi.mock("fs", () => ({
  default: {
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
  },
}));

vi.mock("handlebars", () => ({
  default: {
    compile: vi.fn(
      () => (data: any) => `Compiled template with ${JSON.stringify(data)}`
    ),
  },
}));

describe("MailerService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendMail.mockClear();
  });

  describe("sendMail", () => {
    it("should send a simple email", async () => {
      const result = await mailerService.sendMail({
        to: "test@example.com",
        subject: "Test Subject",
        text: "Test Body",
      });

      expect(mockSendMail).toHaveBeenCalledWith({
        from: expect.stringContaining("test@test.com"),
        to: "test@example.com",
        subject: "Test Subject",
        text: "Test Body",
        html: undefined,
        cc: undefined,
      });
      expect(result.messageId).toBe("test-message-id");
    });

    it("should send email with HTML and CC", async () => {
      await mailerService.sendMail({
        to: "test@example.com",
        subject: "Test Subject",
        text: "Test Body",
        html: "<p>Test HTML</p>",
        cc: ["cc1@example.com", "cc2@example.com"],
      });

      expect(mockSendMail).toHaveBeenCalledWith({
        from: expect.stringContaining("test@test.com"),
        to: "test@example.com",
        subject: "Test Subject",
        text: "Test Body",
        html: "<p>Test HTML</p>",
        cc: ["cc1@example.com", "cc2@example.com"],
      });
    });
  });

  describe("sendTemplateMail", () => {
    it("should send email using template", async () => {
      const templatePath = path.join(__dirname, "../../templates/test.hbs");
      const textTemplatePath = path.join(
        __dirname,
        "../../templates/test.txt.hbs"
      );

      (fs.existsSync as ReturnType<typeof vi.fn>).mockReturnValue(true);
      (fs.readFileSync as ReturnType<typeof vi.fn>).mockReturnValue(
        "Template content"
      );

      await mailerService.sendTemplateMail({
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: { name: "John" },
      });

      expect(fs.existsSync).toHaveBeenCalledWith(templatePath);
      expect(fs.existsSync).toHaveBeenCalledWith(textTemplatePath);
      expect(handlebars.compile).toHaveBeenCalled();
      // sendMail is called but not awaited, wait a bit for the promise to execute
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(mockSendMail).toHaveBeenCalled();
    });

    it("should handle missing template file gracefully", async () => {
      (fs.existsSync as ReturnType<typeof vi.fn>).mockReturnValue(false);

      await mailerService.sendTemplateMail({
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "nonexistent",
        templateData: {},
      });

      // sendMail is called but not awaited, wait a bit for the promise to execute
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(mockSendMail).toHaveBeenCalled();
    });

    it("should send template email with CC", async () => {
      (fs.existsSync as ReturnType<typeof vi.fn>).mockReturnValue(true);
      (fs.readFileSync as ReturnType<typeof vi.fn>).mockReturnValue(
        "Template content"
      );

      await mailerService.sendTemplateMail({
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: {},
        cc: ["cc@example.com"],
      });

      // sendMail is called but not awaited, wait a bit for the promise to execute
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          cc: ["cc@example.com"],
        })
      );
    });
  });

  describe("sendTemplateMailToQueue", () => {
    it("should publish email to queue when user settings allow", async () => {
      (
        userSettingRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        id: "setting-1",
        userId: "user-1",
        enableEmailNotification: true,
      });

      (
        emailTemplateSenderPublisherInstance.publish as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      await mailerService.sendTemplateMailToQueue({
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: {},
        userId: "user-1",
      });

      expect(emailTemplateSenderPublisherInstance.publish).toHaveBeenCalled();
    });

    it("should skip publishing when email notifications are disabled", async () => {
      (
        userSettingRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        id: "setting-1",
        userId: "user-1",
        enableEmailNotification: false,
      });

      await mailerService.sendTemplateMailToQueue({
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: {},
        userId: "user-1",
      });

      expect(
        emailTemplateSenderPublisherInstance.publish
      ).not.toHaveBeenCalled();
    });

    it("should publish when user settings not found (default enabled)", async () => {
      (
        userSettingRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      (
        emailTemplateSenderPublisherInstance.publish as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      await mailerService.sendTemplateMailToQueue({
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: {},
        userId: "user-1",
      });

      expect(emailTemplateSenderPublisherInstance.publish).toHaveBeenCalled();
    });

    it("should publish when userId is not provided", async () => {
      (
        emailTemplateSenderPublisherInstance.publish as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      await mailerService.sendTemplateMailToQueue({
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: {},
      });

      expect(emailTemplateSenderPublisherInstance.publish).toHaveBeenCalled();
    });

    it("should include CC in queue message", async () => {
      (
        emailTemplateSenderPublisherInstance.publish as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      await mailerService.sendTemplateMailToQueue({
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: {},
        cc: ["cc@example.com"],
      });

      expect(emailTemplateSenderPublisherInstance.publish).toHaveBeenCalledWith(
        expect.objectContaining({
          cc: ["cc@example.com"],
        })
      );
    });
  });

  describe("strToEmailTemplatePayload", () => {
    it("should parse valid JSON string to email template payload", () => {
      const validPayload = {
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: { name: "John" },
      };

      const result = strToEmailTemplatePayload(JSON.stringify(validPayload));

      expect(result).toEqual(validPayload);
    });

    it("should return null for invalid JSON", () => {
      const result = strToEmailTemplatePayload("invalid json");

      expect(result).toBeNull();
    });

    it("should return null for invalid payload structure", () => {
      const invalidPayload = {
        to: "not-an-email",
        subject: "T",
      };

      const result = strToEmailTemplatePayload(JSON.stringify(invalidPayload));

      expect(result).toBeNull();
    });

    it("should handle payload with CC", () => {
      const validPayload = {
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: {},
        cc: ["cc1@example.com", "cc2@example.com"],
      };

      const result = strToEmailTemplatePayload(JSON.stringify(validPayload));

      expect(result).toEqual(validPayload);
    });
  });

  describe("SendTemplateMailSchema", () => {
    it("should validate correct payload", () => {
      const payload = {
        to: "test@example.com",
        subject: "Test Subject",
        templateName: "test",
        templateData: {},
      };

      const result = SendTemplateMailSchema.safeParse(payload);

      expect(result.success).toBe(true);
    });

    it("should reject invalid email", () => {
      const payload = {
        to: "not-an-email",
        subject: "Test Subject",
        templateName: "test",
        templateData: {},
      };

      const result = SendTemplateMailSchema.safeParse(payload);

      expect(result.success).toBe(false);
    });

    it("should reject short subject", () => {
      const payload = {
        to: "test@example.com",
        subject: "T",
        templateName: "test",
        templateData: {},
      };

      const result = SendTemplateMailSchema.safeParse(payload);

      expect(result.success).toBe(false);
    });
  });
});
