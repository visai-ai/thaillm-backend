import logger from "@/config/logger";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../../src/route/medicalReminderSchedule/route";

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

vi.mock("../../../src/lib/auth", () => ({
  betterAuth: {
    api: {},
  },
  expiresIn: 3600,
}));

vi.mock("../../../src/service/pushNotificationService", () => ({
  pushNotificationService: {
    sendNotification: vi.fn(),
    sendNotificationToUser: vi.fn(),
  },
}));

vi.mock("../../../src/service/medicalReminderScheduleService", () => ({
  medicalReminderScheduleService: {
    listMedicalReminders: vi.fn(),
    getMedicalReminderById: vi.fn(),
    createMedicalReminder: vi.fn(),
    updateMedicalReminder: vi.fn(),
    deleteMedicalReminder: vi.fn(),
    getUpcomingMedicalReminders: vi.fn(),
    getHistoryMedicalReminder: vi.fn(),
  },
}));

vi.mock("../../../src/repository/medicalReminderScheduleRepository", () => ({
  medicalReminderScheduleRepository: {
    findScheduleAndTimesById: vi.fn().mockResolvedValue({
      id: "schedule-id",
      medicalReminderScheduleTimes: [
        {
          id: "123e4567-e89b-12d3-a456-426614174001",
          reminderTime: "08:00:00",
        },
      ],
    }),
  },
}));

vi.mock("../../../src/service/medicalReminderResponseService", () => ({
  medicalReminderResponseService: {
    makeResponseMedicalReminder: vi.fn(),
    makeResponse: vi.fn(),
  },
}));

vi.mock("../../../src/service/authService", () => ({
  authService: {
    validateSession: vi.fn(),
  },
}));

// Mock middleware FIRST before route imports to prevent hoisting issues
vi.mock("../../../src/middleware/auth", () => {
  const mockAuthRequired = async (c: any, next: any) => {
    const authHeader = c.req.header("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return c.json({ message: "Unauthorized" }, 401);
    }
    c.set("user", {
      id: "775A901B-C1EB-49EE-BB73-47726C727A63",
      email: "test@example.com",
      firstName: "John",
      lastName: "Doe",
      name: "John Doe",
      roles: ["user"],
      isActive: true,
      emailVerified: true,
      verifiedAt: new Date().toISOString(),
      acceptTermOfUseAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    await next();
  };
  return {
    authRequired: mockAuthRequired,
    apiKeyRequired: vi.fn(async (c: any, next: any) => await next()),
  };
});

describe("Medical Reminder Schedule Route", () => {
  const mockUserId = "775A901B-C1EB-49EE-BB73-47726C727A63";
  const mockReminderId = "123e4567-e89b-12d3-a456-426614174000";
  const mockScheduleTimeId = "123e4567-e89b-12d3-a456-426614174001";
  const mockScheduleTimeIdForResponse = "123e4567-e89b-12d3-a456-426614174001"; // Must match mocked repository response

  const mockReminder = {
    id: mockReminderId,
    userId: mockUserId,
    status: "active",
    medicalName: "Test Medicine",
    repeatType: "daily",
    startDate: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockUpcomingReminder = {
    instanceId: mockScheduleTimeId,
    scheduleId: mockReminderId,
    scheduleTimeId: mockScheduleTimeId,
    medicalName: "Test Medicine",
    dose: 1,
    doseUnit: "tablet",
    mealPeriod: "breakfast" as const,
    mealTiming: "before_meal" as const,
    date: "2024-01-01",
    time: "08:00",
    scheduleTimeStatus: "pending",
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const { authService } = await import("../../../src/service/authService");
    vi.mocked(authService.validateSession).mockResolvedValue({
      session: {
        id: "session-id",
        userId: mockUserId,
        token: "valid-token",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        isValid: true,
        ipAddress: "127.0.0.1",
        userAgent: "test-agent",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      user: {
        id: mockUserId,
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        name: "John Doe",
        roles: ["user"],
        emailVerified: true,
        isActive: true,
        verifiedAt: new Date().toISOString(),
        acceptTermOfUseAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
  });

  describe("POST /medical-reminders/response", () => {
    it("should make response and return 200", async () => {
      const { medicalReminderResponseService } = await import(
        "../../../src/service/medicalReminderResponseService"
      );
      const mockInstanceResponse = {
        id: "instance-id",
        scheduleId: mockReminderId,
        scheduleTimeId: mockScheduleTimeId,
        status: "accepted" as const,
        reminderTime: "08:00:00",
        reminderDate: "2026-04-01",
        respondedAt: new Date().toISOString(),
        medicalName: "Test Medicine",
        dose: 1,
        doseUnit: "เม็ด",
        mealTiming: "before_meal",
        mealPeriod: "breakfast",
      };
      vi.mocked(
        medicalReminderResponseService.makeResponseMedicalReminder
      ).mockResolvedValue(mockInstanceResponse as any);

      const res = await app.request("/medical-reminders/response", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          responseType: "accepted",
          instanceId: "123e4567-e89b-12d3-a456-426614174001",
          scheduleId: mockReminderId,
          scheduleTimeId: "123e4567-e89b-12d3-a456-426614174001",
        }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.scheduleId).toBe(mockReminderId);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/medical-reminders/response", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          responseType: "accepted",
          instanceId: mockScheduleTimeId,
          scheduleId: mockReminderId,
          scheduleTimeId: mockScheduleTimeId,
        }),
      });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /medical-reminders/history", () => {
    it("should return 200 with history", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.getHistoryMedicalReminder
      ).mockResolvedValue({
        data: [
          {
            id: "history-id",
            medicalName: "Test Medicine",
            scheduleTimeStatus: "completed",
            mealPeriod: "breakfast",
            mealTiming: "before_meal",
            scheduleTimeId: mockScheduleTimeId,
            updatedAt: new Date().toISOString(),
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });

      const res = await app.request(
        "/medical-reminders/schedules/history?page=1&limit=10",
        {
          method: "GET",
          headers: { Authorization: "Bearer valid-token" },
        }
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.list).toHaveLength(1);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/medical-reminders/schedules/history", {
        method: "GET",
      });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /medical-reminders/schedules/upcoming", () => {
    it("should return 200 with upcoming reminders", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.getUpcomingMedicalReminders
      ).mockResolvedValue([mockUpcomingReminder]);

      const res = await app.request("/medical-reminders/schedules/upcoming", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.list).toHaveLength(1);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/medical-reminders/schedules/upcoming", {
        method: "GET",
      });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /medical-reminders/schedules", () => {
    it("should return 200 with reminders list", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.listMedicalReminders
      ).mockResolvedValue([mockReminder as any]);

      const res = await app.request("/medical-reminders/schedules", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.list).toHaveLength(1);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/medical-reminders", { method: "GET" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /medical-reminders/:id", () => {
    it("should return 200 with reminder", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.getMedicalReminderById
      ).mockResolvedValue(mockReminder as any);

      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "GET",
          headers: { Authorization: "Bearer valid-token" },
        }
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.item.id).toBe(mockReminderId);
    });

    it("should return 404 when reminder not found", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.getMedicalReminderById
      ).mockResolvedValue(null);

      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "GET",
          headers: { Authorization: "Bearer valid-token" },
        }
      );

      expect(res.status).toBe(404);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "GET",
        }
      );
      expect(res.status).toBe(401);
    });
  });

  describe("POST /medical-reminders/schedules", () => {
    it("should create reminder and return 201", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.createMedicalReminder
      ).mockResolvedValue(mockReminder as any);

      const res = await app.request("/medical-reminders/schedules", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          medicalName: "Test Medicine",
          repeatType: "daily",
          startDate: new Date().toISOString().split("T")[0],
          endDate: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
          status: "active",
          dose: 1,
          doseUnit: "tablet",
          medicalReminderScheduleTimes: [
            {
              reminderTime: "08:00",
              mealTiming: "before_meal",
              mealPeriod: "breakfast",
            },
          ],
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe(mockReminderId);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/medical-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicalName: "Test Medicine",
          repeatType: "daily",
          startDate: new Date().toISOString(),
        }),
      });
      expect(res.status).toBe(401);
    });
  });

  describe("PUT /medical-reminders/schedules/:id", () => {
    it("should update reminder and return 200", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.updateMedicalReminder
      ).mockResolvedValue({
        ...mockReminder,
        status: "inactive",
      } as any);

      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer valid-token",
          },
          body: JSON.stringify({
            status: "inactive",
            medicalName: "Test Medicine",
            dose: 1,
            doseUnit: "tablet",
            startDate: new Date().toISOString().split("T")[0],
            endDate: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
          }),
        }
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe("inactive");
    });

    it("should return 404 when reminder not found", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      // Service returns null when reminder not found
      vi.mocked(
        medicalReminderScheduleService.updateMedicalReminder
      ).mockResolvedValue(null);

      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer valid-token",
          },
          body: JSON.stringify({
            status: "inactive",
            medicalName: "Test Medicine",
            dose: 1,
            doseUnit: "tablet",
            startDate: new Date().toISOString().split("T")[0],
            endDate: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
          }),
        }
      );

      expect(res.status).toBe(404);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "inactive" }),
        }
      );
      expect(res.status).toBe(401);
    });
  });

  describe("DELETE /medical-reminders/schedules/:id", () => {
    it("should delete reminder and return 200", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      // Service returns boolean, but route expects object - this is a route bug
      // Mock to return true for success
      vi.mocked(
        medicalReminderScheduleService.deleteMedicalReminder
      ).mockResolvedValue(true as any);

      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "DELETE",
          headers: { Authorization: "Bearer valid-token" },
        }
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.message).toBe("Medical reminder deleted successfully");
    });

    it("should return 404 when reminder not found", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      // Service returns boolean - false means not found
      vi.mocked(
        medicalReminderScheduleService.deleteMedicalReminder
      ).mockResolvedValue(false);

      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "DELETE",
          headers: { Authorization: "Bearer valid-token" },
        }
      );

      expect(res.status).toBe(404);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "DELETE",
        }
      );
      expect(res.status).toBe(401);
    });

    it("should return 500 when service throws error", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.deleteMedicalReminder
      ).mockRejectedValue(new Error("Service error"));

      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "DELETE",
          headers: { Authorization: "Bearer valid-token" },
        }
      );

      expect(res.status).toBe(500);
    });
  });

  describe("Error handling", () => {
    it("should return 500 when getHistoryMedicalReminder fails", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      // Reset the mock to ensure it throws an error
      vi.mocked(
        medicalReminderScheduleService.getHistoryMedicalReminder
      ).mockReset();
      vi.mocked(
        medicalReminderScheduleService.getHistoryMedicalReminder
      ).mockImplementation(() => {
        throw new Error("Database error");
      });

      const res = await app.request(
        "/medical-reminders/schedules/history?page=1&limit=10",
        {
          method: "GET",
          headers: { Authorization: "Bearer valid-token" },
        }
      );

      expect(res.status).toBe(500);
    });

    it("should return 500 when getUpcomingMedicalReminders fails", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.getUpcomingMedicalReminders
      ).mockRejectedValue(new Error("Database error"));

      const res = await app.request("/medical-reminders/schedules/upcoming", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(500);
    });

    it("should return 500 when listMedicalReminders fails", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.listMedicalReminders
      ).mockRejectedValue(new Error("Database error"));

      const res = await app.request("/medical-reminders/schedules", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(500);
    });

    it("should return 500 when createMedicalReminder fails", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.createMedicalReminder
      ).mockRejectedValue(new Error("Database error"));

      const res = await app.request("/medical-reminders/schedules", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          userId: mockUserId,
          medicalName: "Test Medication",
          repeatType: "daily",
          startDate: new Date().toISOString().split("T")[0],
          endDate: new Date().toISOString().split("T")[0],
          medicalReminderScheduleTimes: [
            {
              reminderTime: "08:00",
              mealTiming: "before_meal",
              mealPeriod: "breakfast",
            },
          ],
        }),
      });

      expect(res.status).toBe(500);
    });

    it("should return 500 when updateMedicalReminder fails", async () => {
      const { medicalReminderScheduleService } = await import(
        "../../../src/service/medicalReminderScheduleService"
      );
      vi.mocked(
        medicalReminderScheduleService.updateMedicalReminder
      ).mockRejectedValue(new Error("Database error"));

      const res = await app.request(
        `/medical-reminders/schedules/${mockReminderId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer valid-token",
          },
          body: JSON.stringify({
            medicalName: "Updated Medication",
            startDate: new Date().toISOString().split("T")[0],
            endDate: new Date().toISOString().split("T")[0],
          }),
        }
      );

      expect(res.status).toBe(500);
    });

    it("should return 500 when makeResponse fails", async () => {
      const { medicalReminderResponseService } = await import(
        "../../../src/service/medicalReminderResponseService"
      );
      vi.mocked(
        medicalReminderResponseService.makeResponseMedicalReminder
      ).mockReset();
      vi.mocked(
        medicalReminderResponseService.makeResponseMedicalReminder
      ).mockRejectedValue(new Error("Database error"));

      const res = await app.request("/medical-reminders/response", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          instanceId: mockScheduleTimeId,
          scheduleId: mockReminderId,
          scheduleTimeId: mockScheduleTimeId,
          responseType: "accepted",
        }),
      });

      expect(res.status).toBe(500);
    });
  });
});
