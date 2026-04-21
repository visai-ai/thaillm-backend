import { and, count, desc, eq, gte, lte } from "drizzle-orm";
import { notification } from "../../drizzle/schema";
import { db } from "../db";
import { PaginatedResult, PaginationParams } from "./base";

export interface NotificationEntity {
  id: string;
  userId: string;
  scheduleId: string;
  scheduleTimeId: string;
  title: string;
  message?: string | null;
  triggerAt: string;
  sentAt?: string | null;
  readAt?: string | null;
  status: "pending" | "sent" | "read" | "failed";
  createdAt?: string;
  updatedAt?: string;
  reminderTime: string;
}

export interface CreateNotificationData {
  userId: string;
  scheduleId: string;
  scheduleTimeId: string;
  title: string;
  message?: string;
  triggerAt: string;
  status?: "pending" | "sent" | "read" | "failed";
  reminderTime: string; // Added reminderTime to match the upsert method
}

export interface UpdateNotificationData {
  title?: string;
  message?: string | null;
  triggerAt?: string;
  sentAt?: string | null;
  readAt?: string | null;
  status?: "pending" | "sent" | "read" | "failed";
}

export interface FindAllNotificationParams {
  filterParams?: {
    userId?: string;
    scheduleId?: string;
    status?: "pending" | "sent" | "read" | "failed";
    timeRange?: {
      start: string;
      end: string;
    };
  };
  pagination?: PaginationParams;
}

export class NotificationRepository {
  async findById(id: string): Promise<NotificationEntity | null> {
    const rows = await db
      .select()
      .from(notification)
      .where(eq(notification.id, id))
      .limit(1);
    if (!rows.length) return null;
    return rows[0] as NotificationEntity;
  }

  async findByUserId(userId: string): Promise<NotificationEntity[]> {
    const rows = await db
      .select()
      .from(notification)
      .where(eq(notification.userId, userId))
      .orderBy(desc(notification.triggerAt));

    return rows as NotificationEntity[];
  }

  async findAll({
    filterParams,
    pagination,
  }: FindAllNotificationParams): Promise<PaginatedResult<NotificationEntity>> {
    const page = pagination?.page || 1;
    const limit = pagination?.limit || 20;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (filterParams?.userId) {
      conditions.push(eq(notification.userId, filterParams.userId));
    }

    if (filterParams?.scheduleId) {
      conditions.push(eq(notification.scheduleId, filterParams.scheduleId));
    }

    if (filterParams?.status) {
      conditions.push(eq(notification.status, filterParams.status));
    }

    if (filterParams?.timeRange) {
      const { start, end } = filterParams.timeRange;
      conditions.push(
        and(
          gte(notification.triggerAt, start),
          lte(notification.triggerAt, end)
        )
      );
    }

    const baseQuery = db.select().from(notification);
    const totalQuery = db.select({ count: count() }).from(notification);

    if (conditions.length > 0) {
      const combinedWhere = and(...conditions);
      baseQuery.where(combinedWhere);
      totalQuery.where(combinedWhere);
    }

    const totalResult = await totalQuery;
    const total = totalResult[0]?.count || 0;

    const query = baseQuery
      .orderBy(desc(notification.triggerAt))
      .limit(limit)
      .offset(offset);

    const rows = await query;
    return {
      data: rows as NotificationEntity[],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async create(data: CreateNotificationData): Promise<NotificationEntity> {
    const insertData = { ...data };
    const rows = await db.insert(notification).values(insertData).returning();
    return rows[0] as NotificationEntity;
  }

  async update(
    id: string,
    data: UpdateNotificationData
  ): Promise<NotificationEntity | null> {
    const rows = await db
      .update(notification)
      .set(data)
      .where(eq(notification.id, id))
      .returning();
    return rows.length ? (rows[0] as NotificationEntity) : null;
  }

  async delete(id: string): Promise<boolean> {
    await db.delete(notification).where(eq(notification.id, id));
    return true;
  }

  async save(data: CreateNotificationData): Promise<NotificationEntity> {
    const rows = await db
      .insert(notification)
      .values(data)
      .onConflictDoUpdate({
        target: [notification.scheduleTimeId, notification.userId],
        set: {
          title: data.title,
          message: data.message,
          triggerAt: data.triggerAt,
          status: data.status,
          reminderTime: data.reminderTime,
          updatedAt: new Date().toISOString(),
        },
      })
      .returning();

    return rows[0] as NotificationEntity;
  }
}

export const notificationRepository = new NotificationRepository();
