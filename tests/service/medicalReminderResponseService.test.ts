import { MedicalReminderResponseService } from "@/service/medicalReminderResponseService";
import { beforeEach, describe, expect, it, vi } from "vitest";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

vi.mock("@/config/appConfig", () => ({
  default: {
    vapidPublicKey: "test-vapid-public-key",
    vapidPrivateKey: "test-vapid-private-key",
  },
}));

vi.mock("@/util/util", () => ({
  getCurrentDate: () => "2026-04-01",
  getCurrentTime: () => "08:00:00",
}));


vi.mock("@/service/pushNotificationService", () => ({
  pushNotificationService: {
    sendNotification: vi.fn(),
    sendNotificationToUser: vi.fn(),
  },
}));

vi.mock("@/repository/medicalReminderInstanceRepository", () => ({
  medicalReminderInstanceRepository: {
    findById: vi.fn(),
    updateInstance: vi.fn(),
    deleteByScheduleTimeAndDate: vi.fn(),
    findByScheduleTimeAndDate: vi.fn(),
  },
}));

import { medicalReminderInstanceRepository as mockInstanceRepo } from "@/repository/medicalReminderInstanceRepository";

describe("MedicalReminderResponseService", () => {
  let service: MedicalReminderResponseService;

  const instanceId = "instance-id-1";
  const userId = "user-id-1";

  const mockInstance = {
    id: instanceId,
    scheduleId: "schedule-id-1",
    scheduleTimeId: "time-id-1",
    userId: userId,
    reminderDate: "2026-04-01",
    reminderTime: "08:00:00",
    medicalName: "Paracetamol",
    dose: 1,
    doseUnit: "เม็ด",
    mealTiming: "before_meal",
    mealPeriod: "breakfast",
    status: "pending",
    respondedAt: null,
    notifiedAt: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    service = new MedicalReminderResponseService();
  });

  describe("accept", () => {
    it("should accept and set status to accepted with respondedAt", async () => {
      mockInstanceRepo.findById.mockResolvedValue(mockInstance);
      mockInstanceRepo.updateInstance.mockResolvedValue({
        ...mockInstance,
        status: "accepted",
        respondedAt: "2026-04-01T08:05:00Z",
      });

      const result = await service.makeResponseMedicalReminder(
        instanceId,
        "accepted",
        userId
      );

      expect(mockInstanceRepo.updateInstance).toHaveBeenCalledWith(
        instanceId,
        "accepted",
        { respondedAt: expect.any(String) }
      );
      expect(result.status).toBe("accepted");
    });
  });

  describe("skip", () => {
    it("should skip and set status to skipped with respondedAt", async () => {
      mockInstanceRepo.findById.mockResolvedValue(mockInstance);
      mockInstanceRepo.updateInstance.mockResolvedValue({
        ...mockInstance,
        status: "skipped",
        respondedAt: "2026-04-01T08:05:00Z",
      });

      const result = await service.makeResponseMedicalReminder(
        instanceId,
        "skipped",
        userId
      );

      expect(mockInstanceRepo.updateInstance).toHaveBeenCalledWith(
        instanceId,
        "skipped",
        { respondedAt: expect.any(String) }
      );
      expect(result.status).toBe("skipped");
    });
  });

  describe("postpone same day", () => {
    it("should move instance time and keep status pending", async () => {
      mockInstanceRepo.findById.mockResolvedValue(mockInstance);
      mockInstanceRepo.updateInstance.mockResolvedValue({
        ...mockInstance,
        reminderTime: "08:30:00",
        status: "pending",
      });

      const result = await service.makeResponseMedicalReminder(
        instanceId,
        "postponed",
        userId,
        { postponeUntil: "2026-04-01T08:30:00+07:00" }
      );

      expect(mockInstanceRepo.updateInstance).toHaveBeenCalledWith(
        instanceId,
        "pending",
        {
          reminderDate: "2026-04-01",
          reminderTime: "08:30:00",
          respondedAt: null,
          notifiedAt: null,
        }
      );
      expect(mockInstanceRepo.deleteByScheduleTimeAndDate).not.toHaveBeenCalled();
      expect(result.status).toBe("pending");
    });
  });

  describe("postpone cross-midnight", () => {
    it("should delete target pending instance and move to next day", async () => {
      mockInstanceRepo.findById.mockResolvedValue(mockInstance);
      mockInstanceRepo.findByScheduleTimeAndDate.mockResolvedValue({
        ...mockInstance,
        id: "tomorrow-instance",
        reminderDate: "2026-04-02",
        status: "pending",
      });
      mockInstanceRepo.deleteByScheduleTimeAndDate.mockResolvedValue(undefined);
      mockInstanceRepo.updateInstance.mockResolvedValue({
        ...mockInstance,
        reminderDate: "2026-04-02",
        reminderTime: "00:30:00",
        status: "pending",
      });

      await service.makeResponseMedicalReminder(
        instanceId,
        "postponed",
        userId,
        { postponeUntil: "2026-04-02T00:30:00+07:00" }
      );

      expect(mockInstanceRepo.findByScheduleTimeAndDate).toHaveBeenCalledWith(
        "time-id-1",
        "2026-04-02"
      );
      expect(mockInstanceRepo.deleteByScheduleTimeAndDate).toHaveBeenCalledWith(
        "time-id-1",
        "2026-04-02"
      );
      expect(mockInstanceRepo.updateInstance).toHaveBeenCalledWith(
        instanceId,
        "pending",
        {
          reminderDate: "2026-04-02",
          reminderTime: "00:30:00",
          respondedAt: null,
          notifiedAt: null,
        }
      );
    });

    it("should reject postpone to date with responded instance", async () => {
      mockInstanceRepo.findById.mockResolvedValue(mockInstance);
      mockInstanceRepo.findByScheduleTimeAndDate.mockResolvedValue({
        ...mockInstance,
        id: "tomorrow-instance",
        reminderDate: "2026-04-02",
        status: "accepted",
      });

      await expect(
        service.makeResponseMedicalReminder(instanceId, "postponed", userId, {
          postponeUntil: "2026-04-02T08:00:00+07:00",
        })
      ).rejects.toThrow();
    });
  });

  describe("error cases", () => {
    it("should throw when instance not found", async () => {
      (mockInstanceRepo.findById as any).mockResolvedValue(null);

      await expect(
        service.makeResponseMedicalReminder(instanceId, "accepted", userId)
      ).rejects.toThrow();
    });

    it("should throw when userId does not match", async () => {
      (mockInstanceRepo.findById as any).mockResolvedValue(mockInstance);

      await expect(
        service.makeResponseMedicalReminder(instanceId, "accepted", "f1111111-1111-1111-1111-111111111111")
      ).rejects.toThrow();
    });
  });
});
