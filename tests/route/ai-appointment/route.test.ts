import logger from "@/config/logger";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../../src/route/ai-appointment/route";

beforeAll(() => {
  logger.level = "silent";
});

vi.mock("../../../src/config/appConfig", () => ({
  default: {
    google: {
      clientId: "test-client-id",
      clientSecret: "test-client-secret",
    },
    vapidPublicKey: "test-vapid-public-key",
    vapidPrivateKey: "test-vapid-private-key",
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
  appConfig: {
    google: {
      clientId: "test-client-id",
      clientSecret: "test-client-secret",
    },
    vapidPublicKey: "test-vapid-public-key",
    vapidPrivateKey: "test-vapid-private-key",
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
}));

vi.mock("../../../src/middleware/auth", () => ({
  authRequired: vi.fn(async (c: any, next: any) => await next()),
  apiKeyRequired: vi.fn(async (c: any, next: any) => await next()),
}));

vi.mock("../../../src/service/appointmentService", () => ({
  appointmentService: {
    getAppointments: vi.fn(),
    createAppointment: vi.fn(),
  },
}));

describe("AI Appointment Route", () => {
  const mockAppointment = {
    id: "123e4567-e89b-12d3-a456-426614174000",
    userId: "user-id-123",
    appointmentDate: "2024-01-01T10:00:00Z",
    description: "Test appointment",
    expectedTimeSlot: "10:00:00",
    reason: "Checkup",
    note: null,
    status: "scheduled",
    hospitalName: null,
    departmentName: null,
    hospitalEmail: null,
    reasonDetail: null,
    alternativeDates: null,
    deletedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /appointments", () => {
    it("should return 200 with paginated appointments", async () => {
      const { appointmentService } = await import(
        "../../../src/service/appointmentService"
      );
      vi.mocked(appointmentService.getAppointments).mockResolvedValue({
        data: [mockAppointment],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });

      const res = await app.request("/appointments?page=1&limit=10&userId=user-id-123", {
        method: "GET",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data).toHaveLength(1);
      expect(body.pagination.total).toBe(1);
    });

    it("should return 200 with default pagination", async () => {
      const { appointmentService } = await import(
        "../../../src/service/appointmentService"
      );
      vi.mocked(appointmentService.getAppointments).mockResolvedValue({
        data: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      });

      const res = await app.request("/appointments?userId=user-id-123", {
        method: "GET",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data).toEqual([]);
    });
  });

  describe("POST /appointments", () => {
    it("should create appointment and return 201", async () => {
      const { appointmentService } = await import(
        "../../../src/service/appointmentService"
      );
      vi.mocked(appointmentService.createAppointment).mockResolvedValue(
        mockAppointment
      );

      const res = await app.request("/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: "user-id-123",
          date: "2024-01-01T10:00:00Z",
          description: "Test appointment",
          expectedTimeSlot: "10:00:00",
          reason: "Checkup",
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe(mockAppointment.id);
    });

    it("should return 400 when body invalid", async () => {
      const res = await app.request("/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      expect(res.status).toBe(400);
    });
  });
});
