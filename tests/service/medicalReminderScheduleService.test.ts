import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { beforeEach, describe, expect, it, vi } from "vitest";

dayjs.extend(utc);
dayjs.extend(timezone);

vi.mock("@/config/appConfig", () => ({
  default: {
    vapidPublicKey: "test-vapid-public-key",
    vapidPrivateKey: "test-vapid-private-key",
    frontendBaseURL: "http://localhost:3000",
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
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

vi.mock("@/mq/publisher", () => ({
  RabbitPublisher: vi.fn().mockImplementation(() => ({
    connect: vi.fn(),
    publish: vi.fn(),
    close: vi.fn(),
  })),
}));

vi.mock("@/publisher/emailTemplateSenderPublisher", () => ({
  emailTemplateSenderPublisherInstance: {
    connect: vi.fn(),
    publish: vi.fn(),
    close: vi.fn(),
  },
}));

vi.mock("@/service/pushNotificationService", () => ({
  pushNotificationService: {
    sendNotification: vi.fn(),
    sendNotificationToUser: vi.fn(),
  },
}));

vi.mock("@/service/mailerService", () => {
  const mock = {
    sendTemplateMail: vi.fn().mockResolvedValue(undefined),
    sendTemplateMailToQueue: vi.fn().mockResolvedValue(undefined),
  };
  return { default: mock, mailerService: mock };
});

vi.mock("@/util/util", () => ({
  getCurrentDate: () => "2026-04-01",
  getCurrentTime: () => "08:00:00",
}));


vi.mock("@/repository/medicalReminderScheduleRepository", () => ({
  medicalReminderScheduleRepository: {
    create: vi.fn(),
    findById: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    findScheduleAndTimesById: vi.fn(),
    findScheduleAndTimes: vi.fn(),
    updateStatus: vi.fn(),
  },
}));

vi.mock("@/repository/medicalReminderInstanceRepository", () => ({
  medicalReminderInstanceRepository: {
    findByUserAndDate: vi.fn(),
    findPendingByDateAndTime: vi.fn(),
    claimPendingByDateAndTime: vi.fn(),
    markNotified: vi.fn(),
    deleteByScheduleId: vi.fn(),
    deleteFuturePendingByScheduleId: vi.fn(),
    getHistory: vi.fn(),
  },
}));

vi.mock("@/repository/notificationRepository", () => ({
  notificationRepository: {
    create: vi.fn(),
  },
}));

vi.mock("@/service/medicalReminderInstanceService", () => ({
  medicalReminderInstanceService: {
    generateInstances: vi.fn().mockResolvedValue(6),
    regenerateInstances: vi.fn().mockResolvedValue(6),
  },
}));

vi.mock("@/repository", () => ({
  medicalReminderInstanceRepository: {
    findByUserAndDate: vi.fn(),
    findPendingByDateAndTime: vi.fn(),
    claimPendingByDateAndTime: vi.fn(),
    markNotified: vi.fn(),
    deleteByScheduleId: vi.fn(),
    deleteFuturePendingByScheduleId: vi.fn(),
    getHistory: vi.fn(),
  },
  medicalReminderScheduleRepository: {
    create: vi.fn(),
    findById: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    findScheduleAndTimesById: vi.fn(),
    findScheduleAndTimes: vi.fn(),
    updateStatus: vi.fn(),
  },
}));

vi.mock("pg", () => ({
  Pool: vi.fn().mockImplementation(() => ({
    connect: vi.fn(),
    query: vi.fn(),
    end: vi.fn(),
    on: vi.fn(),
  })),
}));

vi.mock("@/db", () => ({
  db: {},
  onCloseDB: vi.fn(),
  runMigrations: vi.fn(),
  testDatabaseConnection: vi.fn(),
}));

import { medicalReminderScheduleRepository as mockScheduleRepo } from "@/repository/medicalReminderScheduleRepository";
import { medicalReminderInstanceRepository as mockInstanceRepo } from "@/repository/medicalReminderInstanceRepository";
import { notificationRepository as mockNotificationRepo } from "@/repository/notificationRepository";
import { MedicalReminderScheduleService } from "@/service/medicalReminderScheduleService";

describe("MedicalReminderScheduleService", () => {
  let service: MedicalReminderScheduleService;

  const userId = "01981b75-efef-722a-8c02-b61b4d12062f";
  const scheduleId = "14d16ddb-1dd0-4909-b8ff-d296e79547e9";

  const mockScheduleData = {
    medicalName: "Paracetamol",
    status: "active",
    repeatType: "daily" as const,
    startDate: "2026-04-01" as string,
    endDate: "2026-04-05" as string,
    dose: 1,
    doseUnit: "เม็ด",
    dayOfWeeks: [],
    dateOfMonths: [],
    userId,
    medicalReminderScheduleTimes: [
      { reminderTime: "08:00", mealTiming: "before_meal", mealPeriod: "breakfast" },
    ],
  };

  const mockScheduleEntity = {
    id: scheduleId,
    userId,
    status: "active",
    medicalName: "Paracetamol",
    repeatType: "daily",
    dose: 1,
    doseUnit: "เม็ด",
    medicalReminderScheduleTimes: [
      { id: "time-id-1", mealPeriod: "breakfast", mealTiming: "before_meal", reminderTime: "08:00" },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    service = new MedicalReminderScheduleService();
  });

  // ─── CRUD ───────────────────────────────────────────────

  describe("createMedicalReminder", () => {
    it("should create a schedule and generate instances", async () => {
      mockScheduleRepo.create.mockResolvedValue(mockScheduleEntity);
      mockScheduleRepo.findScheduleAndTimesById.mockResolvedValue(mockScheduleEntity);

      const result = await service.createMedicalReminder(mockScheduleData);

      expect(result.id).toBe(scheduleId);
      expect(mockScheduleRepo.create).toHaveBeenCalled();
      expect(mockScheduleRepo.findScheduleAndTimesById).toHaveBeenCalledWith(
        scheduleId,
        { userId }
      );
    });

    it("should throw for invalid data", async () => {
      await expect(
        service.createMedicalReminder(null as any)
      ).rejects.toThrow();
    });

    it("should throw for daily without endDate", async () => {
      await expect(
        service.createMedicalReminder({
          ...mockScheduleData,
          endDate: undefined,
        } as any)
      ).rejects.toThrow();
    });

    it("should throw for weekly without dayOfWeeks", async () => {
      await expect(
        service.createMedicalReminder({
          ...mockScheduleData,
          repeatType: "weekly" as const,
          dayOfWeeks: [],
        })
      ).rejects.toThrow();
    });
  });

  describe("updateMedicalReminder", () => {
    it("should update schedule and regenerate instances", async () => {
      vi.mocked(mockScheduleRepo.update).mockResolvedValue(mockScheduleEntity as any);
      vi.mocked(mockScheduleRepo.findScheduleAndTimesById).mockResolvedValue(mockScheduleEntity as any);

      const result = await service.updateMedicalReminder(scheduleId, {
        ...mockScheduleData,
        startDate: "2026-04-01" as string,
        endDate: "2026-04-05" as string,
      } as any);

      expect(result).toBeTruthy();
      expect(mockScheduleRepo.update).toHaveBeenCalled();
    });

    it("should return null when schedule not found", async () => {
      vi.mocked(mockScheduleRepo.update).mockResolvedValue(null);

      const result = await service.updateMedicalReminder(scheduleId, {
        ...mockScheduleData,
        startDate: "2026-04-01" as string,
        endDate: "2026-04-05" as string,
      } as any);

      expect(result).toBeNull();
    });
  });

  describe("deleteMedicalReminder", () => {
    it("should delete future pending instances and soft-delete schedule", async () => {
      mockScheduleRepo.findById.mockResolvedValue({ ...mockScheduleEntity, userId });
      mockScheduleRepo.delete.mockResolvedValue(true);
      mockInstanceRepo.deleteFuturePendingByScheduleId.mockResolvedValue(undefined);

      const result = await service.deleteMedicalReminder(scheduleId, userId);

      expect(result).toBe(true);
      expect(mockInstanceRepo.deleteFuturePendingByScheduleId).toHaveBeenCalledWith(
        scheduleId,
        "2026-04-01"
      );
    });

    it("should throw NOT_FOUND when schedule does not exist", async () => {
      vi.mocked(mockScheduleRepo.findById).mockResolvedValue(null);

      await expect(
        service.deleteMedicalReminder(scheduleId, userId)
      ).rejects.toThrow();
    });

    it("should throw FORBIDDEN when user does not own schedule", async () => {
      vi.mocked(mockScheduleRepo.findById).mockResolvedValue({ ...mockScheduleEntity, userId: "f1111111-1111-1111-1111-111111111111" } as any);

      await expect(
        service.deleteMedicalReminder(scheduleId, userId)
      ).rejects.toThrow();
    });
  });

  describe("getMedicalReminderById", () => {
    it("should return schedule with times", async () => {
      mockScheduleRepo.findScheduleAndTimesById.mockResolvedValue(mockScheduleEntity);

      const result = await service.getMedicalReminderById(scheduleId, { userId });

      expect(result).toEqual(mockScheduleEntity);
    });

    it("should throw NOT_FOUND when not found", async () => {
      vi.mocked(mockScheduleRepo.findScheduleAndTimesById).mockResolvedValue(null);

      await expect(
        service.getMedicalReminderById(scheduleId, { userId })
      ).rejects.toThrow();
    });
  });

  describe("listMedicalReminders", () => {
    it("should return list of schedules", async () => {
      mockScheduleRepo.findScheduleAndTimes.mockResolvedValue([mockScheduleEntity]);

      const result = await service.listMedicalReminders({ userId });

      expect(result).toHaveLength(1);
    });

    it("should return empty array when none found", async () => {
      mockScheduleRepo.findScheduleAndTimes.mockResolvedValue(null);

      const result = await service.listMedicalReminders({ userId });

      expect(result).toEqual([]);
    });
  });

  // ─── Upcoming ───────────────────────────────────────────

  describe("getUpcomingMedicalReminders", () => {
    it("should return today's instances mapped to response shape", async () => {
      mockInstanceRepo.findByUserAndDate.mockResolvedValue([
        {
          id: "inst-1",
          scheduleId: "sch-1",
          scheduleTimeId: "time-1",
          medicalName: "Paracetamol",
          dose: 1,
          doseUnit: "เม็ด",
          mealTiming: "before_meal",
          mealPeriod: "breakfast",
          reminderDate: "2026-04-01",
          reminderTime: "08:00:00",
          status: "pending",
        },
      ]);

      const result = await service.getUpcomingMedicalReminders(userId);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        instanceId: "inst-1",
        scheduleId: "sch-1",
        scheduleTimeId: "time-1",
        medicalName: "Paracetamol",
        dose: 1,
        doseUnit: "เม็ด",
        mealTiming: "before_meal",
        mealPeriod: "breakfast",
        date: "2026-04-01",
        time: "08:00",
        scheduleTimeStatus: "pending",
      });
      expect(mockInstanceRepo.findByUserAndDate).toHaveBeenCalledWith(userId, "2026-04-01");
    });

    it("should return empty array when no instances", async () => {
      mockInstanceRepo.findByUserAndDate.mockResolvedValue([]);

      const result = await service.getUpcomingMedicalReminders(userId);

      expect(result).toEqual([]);
    });

    it("should return accepted/skipped instances as-is", async () => {
      mockInstanceRepo.findByUserAndDate.mockResolvedValue([
        {
          id: "inst-1",
          scheduleId: "sch-1",
          scheduleTimeId: "time-1",
          medicalName: "Paracetamol",
          dose: 1,
          doseUnit: "เม็ด",
          mealTiming: "before_meal",
          mealPeriod: "breakfast",
          reminderDate: "2026-04-01",
          reminderTime: "08:00:00",
          status: "accepted",
        },
      ]);

      const result = await service.getUpcomingMedicalReminders(userId);

      expect(result[0].scheduleTimeStatus).toBe("accepted");
    });
  });

  // ─── Cron ───────────────────────────────────────────────

  describe("processReminders", () => {
    it("should find and notify pending instances at matching time", async () => {
      mockInstanceRepo.claimPendingByDateAndTime.mockResolvedValue([
        {
          id: "inst-1",
          scheduleId: "sch-1",
          scheduleTimeId: "time-1",
          userId,
          userEmail: "user@test.com",
          medicalName: "Paracetamol",
          dose: 1,
          doseUnit: "เม็ด",
          mealTiming: "before_meal",
          mealPeriod: "breakfast",
          reminderDate: "2026-04-01",
          reminderTime: "08:00:00",
          status: "pending",
          notifiedAt: null,
        },
      ]);
      mockNotificationRepo.create.mockResolvedValue({});

      await service.processReminders("08:00:00");

      expect(mockInstanceRepo.claimPendingByDateAndTime).toHaveBeenCalledWith(
        "2026-04-01",
        "08:00:00"
      );
      expect(mockNotificationRepo.create).toHaveBeenCalled();
    });

    it("should not send email when userEmail is missing", async () => {
      const mailerService = (await import("@/service/mailerService")).default;

      mockInstanceRepo.claimPendingByDateAndTime.mockResolvedValue([
        {
          id: "inst-1",
          scheduleId: "sch-1",
          scheduleTimeId: "time-1",
          userId,
          userEmail: undefined,
          medicalName: "Paracetamol",
          dose: 1,
          doseUnit: "เม็ด",
          mealTiming: "before_meal",
          mealPeriod: "breakfast",
          reminderDate: "2026-04-01",
          reminderTime: "08:00:00",
          status: "pending",
          notifiedAt: null,
        },
      ]);
      mockNotificationRepo.create.mockResolvedValue({});

      await service.processReminders("08:00:00");

      expect(mailerService.sendTemplateMailToQueue).not.toHaveBeenCalled();
    });

    it("should not process when no pending instances", async () => {
      mockInstanceRepo.claimPendingByDateAndTime.mockResolvedValue([]);

      await service.processReminders("08:00:00");

      expect(mockNotificationRepo.create).not.toHaveBeenCalled();
    });

    it("should skip instances without userId", async () => {
      mockInstanceRepo.claimPendingByDateAndTime.mockResolvedValue([
        {
          id: "inst-1",
          userId: null,
          medicalName: "Test",
          dose: 1,
          doseUnit: "เม็ด",
          mealTiming: "before_meal",
          mealPeriod: "breakfast",
          reminderTime: "08:00:00",
          status: "pending",
          notifiedAt: null,
        },
      ]);

      await service.processReminders("08:00:00");

      expect(mockNotificationRepo.create).not.toHaveBeenCalled();
    });
  });

  // ─── History ────────────────────────────────────────────

  describe("getHistoryMedicalReminder", () => {
    it("should return mapped history from instance repository", async () => {
      mockInstanceRepo.getHistory.mockResolvedValue({
        data: [
          {
            id: "inst-1",
            medicalName: "Paracetamol",
            status: "accepted",
            mealPeriod: "breakfast",
            mealTiming: "before_meal",
            scheduleTimeId: "time-1",
            respondedAt: "2026-04-01T08:05:00Z",
            updatedAt: "2026-04-01T08:05:00Z",
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });

      const result = await service.getHistoryMedicalReminder(userId, {
        page: 1,
        limit: 10,
      });

      expect(result.data).toHaveLength(1);
      expect(result.data[0].scheduleTimeStatus).toBe("accepted");
      expect(result.data[0].medicalName).toBe("Paracetamol");
      expect(result.pagination.total).toBe(1);
    });
  });

  // ─── Email ──────────────────────────────────────────────

  describe("sendEmailReminder", () => {
    it("should send email and push notification", async () => {
      const mailerService = (await import("@/service/mailerService")).default;
      const { pushNotificationService } = await import(
        "@/service/pushNotificationService"
      );

      await service.sendEmailReminder(
        "test@test.com",
        {
          dose: "จำนวน 1",
          medicalName: "Paracetamol",
          mealTiming: "ก่อนอาหาร",
          scheduleDate: "2026-04-01",
          scheduleTime: "08:00",
        },
        userId
      );

      expect(mailerService.sendTemplateMailToQueue).toHaveBeenCalled();
      expect(pushNotificationService.sendNotificationToUser).toHaveBeenCalledWith(
        userId,
        expect.any(String),
        expect.any(String),
        expect.any(Object)
      );
    });

    it("should skip push when no userId", async () => {
      const { pushNotificationService } = await import(
        "@/service/pushNotificationService"
      );

      await service.sendEmailReminder("test@test.com", {
        dose: "จำนวน 1",
        medicalName: "Paracetamol",
        mealTiming: "ก่อนอาหาร",
        scheduleDate: "2026-04-01",
        scheduleTime: "08:00",
      });

      expect(pushNotificationService.sendNotificationToUser).not.toHaveBeenCalled();
    });

    it("should handle push notification errors gracefully", async () => {
      const { pushNotificationService } = await import(
        "@/service/pushNotificationService"
      );
      (pushNotificationService.sendNotificationToUser as any).mockRejectedValue(
        new Error("Push failed")
      );

      await expect(
        service.sendEmailReminder(
          "test@test.com",
          {
            dose: "จำนวน 1",
            medicalName: "Paracetamol",
            mealTiming: "ก่อนอาหาร",
            scheduleDate: "2026-04-01",
            scheduleTime: "08:00",
          },
          userId
        )
      ).resolves.not.toThrow();
    });
  });
});
