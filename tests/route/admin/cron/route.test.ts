import logger from "@/config/logger";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../../../src/route/admin/cron/route";

beforeAll(() => {
  logger.level = "silent";
});

vi.mock("@/middleware/auth", () => ({
  authRequired: vi.fn(async (_c: any, next: any) => next()),
  adminRequired: vi.fn(async (_c: any, next: any) => next()),
}));

vi.mock("@/service", () => {
  const mockGetTasksStatus = vi.fn();
  const mockRunTaskNow = vi.fn();
  const mockStartTask = vi.fn();
  const mockStopTask = vi.fn();

  return {
    cronService: {
      getTasksStatus: mockGetTasksStatus,
      runTaskNow: mockRunTaskNow,
      startTask: mockStartTask,
      stopTask: mockStopTask,
    },
    // Export mocks so we can access them in tests
    __mocks: {
      mockGetTasksStatus,
      mockRunTaskNow,
      mockStartTask,
      mockStopTask,
    },
  };
});

describe("Admin Cron Route", () => {
  const mockTasksStatus: Record<string, string> = {
    "cleanup-expired-sessions": "scheduled",
    "cleanup-old-sessions": "scheduled",
  };

  // Get mocks from the mocked module
  let mockGetTasksStatus: ReturnType<typeof vi.fn>;
  let mockRunTaskNow: ReturnType<typeof vi.fn>;
  let mockStartTask: ReturnType<typeof vi.fn>;
  let mockStopTask: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    // Get the mocks from the service module
    const serviceModule = await import("@/service");
    const mocks = (serviceModule as any).__mocks;
    mockGetTasksStatus = mocks.mockGetTasksStatus;
    mockRunTaskNow = mocks.mockRunTaskNow;
    mockStartTask = mocks.mockStartTask;
    mockStopTask = mocks.mockStopTask;

    // Reset mock return values
    mockGetTasksStatus.mockReturnValue({});
    mockRunTaskNow.mockResolvedValue(true);
    mockStartTask.mockReturnValue(true);
    mockStopTask.mockReturnValue(true);
  });

  describe("GET /admin/cron/status", () => {
    it("should return 200 with cron status", async () => {
      mockGetTasksStatus.mockReturnValue(mockTasksStatus);

      const res = await app.request("/admin/cron/status", {
        method: "GET",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.tasks).toEqual(mockTasksStatus);
    });

    it("should return 500 on service error", async () => {
      mockGetTasksStatus.mockImplementation(() => {
        throw new Error("Service error");
      });

      const res = await app.request("/admin/cron/status", {
        method: "GET",
      });

      expect(res.status).toBe(500);
    });
  });

  describe("POST /admin/cron/cleanup-sessions", () => {
    it("should trigger session cleanup and return 200", async () => {
      mockRunTaskNow.mockResolvedValue(true);

      const res = await app.request("/admin/cron/cleanup-sessions", {
        method: "POST",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.message).toBe("Session cleanup executed successfully");
      expect(mockRunTaskNow).toHaveBeenCalledWith("cleanup-expired-sessions");
    });

    it("should return 400 when cleanup fails", async () => {
      mockRunTaskNow.mockResolvedValue(false);

      const res = await app.request("/admin/cron/cleanup-sessions", {
        method: "POST",
      });

      expect(res.status).toBe(400);
    });

    it("should return 500 on service error", async () => {
      mockRunTaskNow.mockRejectedValue(new Error("Service error"));

      const res = await app.request("/admin/cron/cleanup-sessions", {
        method: "POST",
      });

      expect(res.status).toBe(500);
    });
  });

  describe("POST /admin/cron/start-task", () => {
    it("should start task and return 200", async () => {
      mockStartTask.mockReturnValue(true);

      const res = await app.request("/admin/cron/start-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskName: "test-task" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.message).toContain("started successfully");
    });

    it("should return 400 when taskName missing", async () => {
      const res = await app.request("/admin/cron/start-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      expect(res.status).toBe(400);
    });

    it("should return 400 when task not found", async () => {
      mockStartTask.mockReturnValue(false);

      const res = await app.request("/admin/cron/start-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskName: "non-existent-task" }),
      });

      expect(res.status).toBe(400);
    });

    it("should return 500 on service error", async () => {
      mockStartTask.mockImplementation(() => {
        throw new Error("Service error");
      });

      const res = await app.request("/admin/cron/start-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskName: "test-task" }),
      });

      expect(res.status).toBe(500);
    });
  });

  describe("POST /admin/cron/stop-task", () => {
    it("should stop task and return 200", async () => {
      mockStopTask.mockReturnValue(true);

      const res = await app.request("/admin/cron/stop-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskName: "test-task" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.message).toContain("stopped successfully");
    });

    it("should return 400 when taskName missing", async () => {
      const res = await app.request("/admin/cron/stop-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      expect(res.status).toBe(400);
    });

    it("should return 400 when task not found", async () => {
      mockStopTask.mockReturnValue(false);

      const res = await app.request("/admin/cron/stop-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskName: "non-existent-task" }),
      });

      expect(res.status).toBe(400);
    });

    it("should return 500 on service error", async () => {
      mockStopTask.mockImplementation(() => {
        throw new Error("Service error");
      });

      const res = await app.request("/admin/cron/stop-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskName: "test-task" }),
      });

      expect(res.status).toBe(500);
    });
  });

  describe("POST /admin/cron/execute-task", () => {
    it("should execute task and return 200", async () => {
      mockRunTaskNow.mockResolvedValue(true);

      const res = await app.request("/admin/cron/execute-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskName: "test-task" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.message).toContain("executed successfully");
    });

    it("should return 400 when taskName missing", async () => {
      const res = await app.request("/admin/cron/execute-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      expect(res.status).toBe(400);
    });

    it("should return 400 when task not found", async () => {
      mockRunTaskNow.mockResolvedValue(false);

      const res = await app.request("/admin/cron/execute-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskName: "non-existent-task" }),
      });

      expect(res.status).toBe(400);
    });

    it("should return 500 on service error", async () => {
      mockRunTaskNow.mockRejectedValue(new Error("Service error"));

      const res = await app.request("/admin/cron/execute-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskName: "test-task" }),
      });

      expect(res.status).toBe(500);
    });
  });
});
