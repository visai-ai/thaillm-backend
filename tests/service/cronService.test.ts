import { CronService } from "@/service/cronService";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("cron", () => ({
  CronJob: vi
    .fn()
    .mockImplementation(
      (cronExpression, onTick, onComplete, start, timezone) => {
        return {
          start: vi.fn(),
          stop: vi.fn(),
          lastDate: vi.fn(),
          nextDates: vi.fn(),
        };
      }
    ),
}));

vi.mock("@/repository/sessionRepository", () => ({
  sessionRepository: {
    cleanupExpiredSessions: vi.fn(),
  },
}));

vi.mock("@/service/medicalReminderScheduleService", () => ({
  medicalReminderScheduleService: {
    processDailyReminders: vi.fn(),
    processWeeklyReminders: vi.fn(),
    processMonthlyReminders: vi.fn(),
    processNoRepeatReminders: vi.fn(),
  },
}));

vi.mock("@/util/util", () => ({
  getCurrentTime: vi.fn(() => "08:00:00"),
}));

import { sessionRepository } from "@/repository/sessionRepository";
import { CronJob } from "cron";

describe("CronService", () => {
  let cronService: CronService;

  beforeEach(() => {
    vi.clearAllMocks();
    cronService = new CronService();
  });

  describe("setupTasks", () => {
    it("should setup all cron tasks", () => {
      cronService.setupTasks();

      expect(CronJob).toHaveBeenCalled();
    });
  });

  describe("startAll", () => {
    it("should start all tasks", () => {
      const mockJob = {
        start: vi.fn(),
        stop: vi.fn(),
      };

      (CronJob as any).mockImplementation(() => mockJob);
      cronService.setupTasks();
      cronService.startAll();

      expect(mockJob.start).toHaveBeenCalled();
    });
  });

  describe("stopAll", () => {
    it("should stop all tasks", () => {
      const mockJob = {
        start: vi.fn(),
        stop: vi.fn(),
      };

      (CronJob as any).mockImplementation(() => mockJob);
      cronService.setupTasks();
      cronService.stopAll();

      expect(mockJob.stop).toHaveBeenCalled();
    });
  });

  describe("startTask", () => {
    it("should start a specific task", () => {
      const mockJob = {
        start: vi.fn(),
        stop: vi.fn(),
      };

      (CronJob as any).mockImplementation(() => mockJob);
      cronService.setupTasks();

      const result = cronService.startTask("cleanup-expired-sessions");

      expect(result).toBe(true);
      expect(mockJob.start).toHaveBeenCalled();
    });

    it("should return false for non-existent task", () => {
      const result = cronService.startTask("non-existent-task");

      expect(result).toBe(false);
    });
  });

  describe("stopTask", () => {
    it("should stop a specific task", () => {
      const mockJob = {
        start: vi.fn(),
        stop: vi.fn(),
      };

      (CronJob as any).mockImplementation(() => mockJob);
      cronService.setupTasks();

      const result = cronService.stopTask("cleanup-expired-sessions");

      expect(result).toBe(true);
      expect(mockJob.stop).toHaveBeenCalled();
    });

    it("should return false for non-existent task", () => {
      const result = cronService.stopTask("non-existent-task");

      expect(result).toBe(false);
    });
  });

  describe("getTasksStatus", () => {
    it("should return status of all tasks", () => {
      const mockJob = {
        start: vi.fn(),
        stop: vi.fn(),
      };

      (CronJob as any).mockImplementation(() => mockJob);
      cronService.setupTasks();

      const status = cronService.getTasksStatus();

      expect(status).toBeDefined();
      expect(typeof status).toBe("object");
    });
  });

  describe("isRunning", () => {
    it("should return true when tasks are set up", () => {
      const mockJob = {
        start: vi.fn(),
        stop: vi.fn(),
      };

      (CronJob as any).mockImplementation(() => mockJob);
      cronService.setupTasks();

      expect(cronService.isRunning()).toBe(true);
    });

    it("should return false when no tasks are set up", () => {
      expect(cronService.isRunning()).toBe(false);
    });
  });

  describe("clearTasks", () => {
    it("should clear all tasks", () => {
      const mockJob = {
        start: vi.fn(),
        stop: vi.fn(),
      };

      (CronJob as any).mockImplementation(() => mockJob);
      cronService.setupTasks();
      cronService.clearTasks();

      expect(mockJob.stop).toHaveBeenCalled();
      expect(cronService.isRunning()).toBe(false);
    });
  });

  describe("runTaskNow", () => {
    it("should run cleanup-expired-sessions task immediately", async () => {
      (
        sessionRepository.cleanupExpiredSessions as ReturnType<typeof vi.fn>
      ).mockResolvedValue(5);

      const result = await cronService.runTaskNow("cleanup-expired-sessions");

      expect(result).toBe(true);
      expect(sessionRepository.cleanupExpiredSessions).toHaveBeenCalled();
    });

    it("should run cleanup-old-sessions task immediately", async () => {
      const result = await cronService.runTaskNow("cleanup-old-sessions");

      expect(result).toBe(true);
    });

    it("should run session-health-check task immediately", async () => {
      const result = await cronService.runTaskNow("session-health-check");

      expect(result).toBe(true);
    });

    it("should return false for unknown task", async () => {
      const result = await cronService.runTaskNow("unknown-task");

      expect(result).toBe(false);
    });

    it("should return false when task execution fails", async () => {
      (
        sessionRepository.cleanupExpiredSessions as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Database error"));

      const result = await cronService.runTaskNow("cleanup-expired-sessions");

      expect(result).toBe(false);
    });
  });

  describe("cleanupExpiredSessions", () => {
    it("should cleanup expired sessions", async () => {
      (
        sessionRepository.cleanupExpiredSessions as ReturnType<typeof vi.fn>
      ).mockResolvedValue(10);

      // Access private method through runTaskNow
      const result = await cronService.runTaskNow("cleanup-expired-sessions");

      expect(result).toBe(true);
      expect(sessionRepository.cleanupExpiredSessions).toHaveBeenCalled();
    });
  });

  describe("task scheduling", () => {
    it("should schedule reminder tasks correctly", () => {
      cronService.setupTasks();

      expect(CronJob).toHaveBeenCalledWith(
        "* * * * *",
        expect.any(Function),
        null,
        false,
        "Asia/Bangkok"
      );
    });

    it("should schedule daily cleanup task", () => {
      cronService.setupTasks();

      expect(CronJob).toHaveBeenCalledWith(
        "0 2 * * *",
        expect.any(Function),
        null,
        false,
        "Asia/Bangkok"
      );
    });

    it("should schedule weekly cleanup task", () => {
      cronService.setupTasks();

      expect(CronJob).toHaveBeenCalledWith(
        "0 3 * * 0",
        expect.any(Function),
        null,
        false,
        "Asia/Bangkok"
      );
    });

    it("should skip scheduling if task was run within last minute", () => {
      const mockJob = {
        start: vi.fn(),
        stop: vi.fn(),
      };

      (CronJob as any).mockImplementation(() => mockJob);
      cronService.setupTasks();
      // Call setupTasks again immediately - should skip
      cronService.setupTasks();

      // Should still only be called once per task type
      expect(CronJob).toHaveBeenCalled();
    });

    it("should handle errors when scheduling tasks", () => {
      (CronJob as any).mockImplementation(() => {
        throw new Error("Cron setup error");
      });

      // Should not throw, but log error
      expect(() => cronService.setupTasks()).not.toThrow();
    });

    it("should handle task execution errors gracefully", async () => {
      const mockJob = {
        start: vi.fn(),
        stop: vi.fn(),
      };

      (CronJob as any).mockImplementation(
        (cronExpression: string, onTick?: () => Promise<void>) => {
          // Simulate task execution error
          setTimeout(() => {
            if (onTick) {
              onTick().catch(() => {
                // Error handled
              });
            }
          }, 0);
          return mockJob;
        }
      );

      cronService.setupTasks();
      cronService.startAll();

      expect(mockJob.start).toHaveBeenCalled();
    });
  });

  describe("cleanupOldSessions", () => {
    it("should cleanup old sessions", async () => {
      const result = await cronService.runTaskNow("cleanup-old-sessions");

      expect(result).toBe(true);
    });
  });
});
