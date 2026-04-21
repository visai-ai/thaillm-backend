import { getCurrentTime } from "@/util/util";
import { CronJob } from "cron";
import logger from "../config/logger";
import { sessionRepository } from "../repository/sessionRepository";
import { medicalReminderScheduleService } from "./medicalReminderScheduleService";

export class CronService {
  private tasks: Map<string, CronJob> = new Map();
  private lastRun: Map<string, Date> = new Map();

  constructor() {}

  setupTasks() {
    // Stop and clear any existing tasks to prevent duplicates on hot-reload
    this.clearTasks();

    // Daily cleanup of expired sessions at 2:00 AM
    this.scheduleTask(
      "cleanup-expired-sessions",
      "0 2 * * *",
      this.cleanupExpiredSessions.bind(this),
      "Daily cleanup of expired sessions"
    );

    // Weekly cleanup of old invalid sessions at 3:00 AM on Sundays
    this.scheduleTask(
      "cleanup-old-sessions",
      "0 3 * * 0",
      this.cleanupOldSessions.bind(this),
      "Weekly cleanup of old invalid sessions"
    );

    // Process pending reminder instances every minute
    this.scheduleTask(
      "reminder-process",
      "* * * * *",
      async () => {
        const currentTime = getCurrentTime();
        await medicalReminderScheduleService.processReminders(currentTime);
      },
      "Process pending reminder instances"
    );

  }

  private scheduleTask(
    name: string,
    cronExpression: string,
    task: () => Promise<void>,
    description: string
  ) {
    try {
      const now = new Date();
      const ONE_MINUTE = 60 * 1000; // '* * * * *' // every minute
      const last = this.lastRun.get(name);
      if (last && now.getTime() - last.getTime() < ONE_MINUTE) {
        logger.warn(
          { taskName: name, lastRun: this.lastRun.get(name) },
          "Task was already run within the last minute, skipping scheduling"
        );
        return;
      }
      this.lastRun.set(name, now);
      const job = new CronJob(
        cronExpression,
        async () => {
          logger.info(
            { taskName: name, description },
            "Starting scheduled task"
          );
          const startTime = Date.now();

          try {
            await task();
            const duration = Date.now() - startTime;
            logger.info(
              {
                taskName: name,
                duration: `${duration}ms`,
              },
              "Scheduled task completed successfully"
            );
          } catch (error) {
            logger.error(
              {
                taskName: name,
                error,
                duration: `${Date.now() - startTime}ms`,
              },
              "Scheduled task failed"
            );
          }
        },
        null,
        false,
        "Asia/Bangkok" // set your timezone if needed
      );

      this.tasks.set(name, job);
      logger.info(
        {
          taskName: name,
          cronExpression,
          description,
        },
        "Cron task scheduled"
      );
    } catch (error) {
      logger.error(
        {
          taskName: name,
          cronExpression,
          error,
        },
        "Failed to schedule cron task"
      );
    }
  }

  private async cleanupExpiredSessions(): Promise<void> {
    try {
      logger.info("Starting expired sessions cleanup");

      const cleanedCount = await sessionRepository.cleanupExpiredSessions();

      logger.info({ cleanedCount }, "Expired sessions cleanup completed");
    } catch (error) {
      logger.error({ error }, "Failed to cleanup expired sessions");
      throw error;
    }
  }

  private async cleanupOldSessions(): Promise<void> {
    try {
      logger.info("Starting old sessions cleanup");

      const cleanedCount = await sessionRepository.cleanupExpiredSessions();

      logger.info({ cleanedCount }, "Old sessions cleanup completed");
    } catch (error) {
      logger.error({ error }, "Failed to cleanup old sessions");
      throw error;
    }
  }

  private async sessionHealthCheck(): Promise<void> {
    try {
      logger.debug("Starting session health check");
      // Add custom session check logic here
      logger.debug("Session health check completed");
    } catch (error) {
      logger.error({ error }, "Session health check failed");
      throw error;
    }
  }

  public startAll(): void {
    logger.info("Starting all cron tasks");

    this.tasks.forEach((task, name) => {
      try {
        task.start();
        logger.info({ taskName: name }, "Cron task started");
      } catch (error) {
        logger.error({ taskName: name, error }, "Failed to start cron task");
      }
    });
  }

  public stopAll(): void {
    logger.info("Stopping all cron tasks");

    this.tasks.forEach((task, name) => {
      try {
        task.stop();
        logger.info({ taskName: name }, "Cron task stopped");
      } catch (error) {
        logger.error({ taskName: name, error }, "Failed to stop cron task");
      }
    });
  }

  public startTask(taskName: string): boolean {
    const task = this.tasks.get(taskName);
    if (task) {
      task.start();
      logger.info({ taskName }, "Cron task started");
      return true;
    }
    logger.warn({ taskName }, "Cron task not found");
    return false;
  }

  public stopTask(taskName: string): boolean {
    const task = this.tasks.get(taskName);
    if (task) {
      task.stop();
      logger.info({ taskName }, "Cron task stopped");
      return true;
    }
    logger.warn({ taskName }, "Cron task not found");
    return false;
  }

  public getTasksStatus(): Record<string, string> {
    const status: Record<string, string> = {};
    this.tasks.forEach((_, name) => {
      status[name] = "scheduled"; // `cron` does not expose running status directly
    });
    return status;
  }

  public isRunning(): boolean {
    return this.tasks.size > 0;
  }

  public clearTasks(): void {
    this.tasks.forEach((task) => {
      task.stop();
    });
    this.tasks.clear();
    // Do NOT clear lastRun here — it guards against duplicate scheduling on hot-reload
  }

  public async runTaskNow(taskName: string): Promise<boolean> {
    try {
      logger.info({ taskName }, "Running task immediately");

      switch (taskName) {
        case "cleanup-expired-sessions":
          await this.cleanupExpiredSessions();
          break;
        case "cleanup-old-sessions":
          await this.cleanupOldSessions();
          break;
        case "session-health-check":
          await this.sessionHealthCheck();
          break;
        case "reminder-process": {
          const currentTime = getCurrentTime();
          await medicalReminderScheduleService.processReminders(currentTime);
          break;
        }
        default:
          logger.warn({ taskName }, "Unknown task name");
          return false;
      }

      logger.info({ taskName }, "Task executed successfully");
      return true;
    } catch (error) {
      logger.error({ taskName, error }, "Failed to execute task immediately");
      return false;
    }
  }
}

// Create singleton instance
export const cronService = new CronService();
