import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  isNull,
  lt,
  sql,
} from "drizzle-orm";
import { appointment, user } from "../../drizzle/schema";
import { db } from "../db";
import { PaginatedResult, PaginationParams } from "./base";

dayjs.extend(utc);
dayjs.extend(timezone);

export type AlternativeDate = { date: string; time: string };

export interface AppointmentEntity {
  id: string;
  userId: string | null;
  description: string | null;
  appointmentDate: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  expectedTimeSlot: string;
  reason: string;
  reasonDetail: string | null;
  note: string | null;
  status: string; // e.g., 'scheduled', 'completed', 'cancelled'
  hospitalName: string | null;
  hospitalEmail: string | null;
  departmentName: string | null;
  alternativeDates: AlternativeDate[] | null;
}

export interface AppointmentEntityWithEmail extends AppointmentEntity {
  userEmail: string | null;
}

export interface CreateAppointmentData {
  userId?: string;
  description?: string;
  appointmentDate: string;
  status?: string;
  expectedTimeSlot: string;
  reason?: string;
  reasonDetail?: string | null;
  note?: string | null;
  hospitalName?: string | null;
  departmentName?: string | null;
  hospitalEmail?: string | null;
  alternativeDates?: AlternativeDate[] | null;
}

export interface UpdateAppointmentData {
  userId?: string;
  description?: string;
  appointmentDate: string;
  status?: string;
  expectedTimeSlot: string;
  reason?: string;
  reasonDetail?: string | null;
  note?: string | null;
  hospitalName?: string | null;
  departmentName?: string | null;
  hospitalEmail?: string | null;
  alternativeDates?: AlternativeDate[] | null;
}

export interface AppointmentRepositoryFindAllParams {
  userId?: string;
  pagination?: PaginationParams;
  futureOnly?: boolean;
  historyOnly?: boolean;
}

export interface AppointmentRepositoryFindByIdParams {
  userId?: string;
}

export class AppointmentRepository {
  async findById(
    id: string,
    params: AppointmentRepositoryFindByIdParams
  ): Promise<AppointmentEntity | null> {
    const query = db.select().from(appointment);
    const conditions = [eq(appointment.id, id), isNull(appointment.deletedAt)];

    if (params.userId !== undefined && params.userId !== null) {
      conditions.push(eq(appointment.userId, params.userId));
    }
    query.where(and(...conditions));

    const rows = await query.limit(1);
    if (!rows.length) return null;
    return rows[0] as AppointmentEntity;
  }

  async findAll({
    userId,
    pagination,
    futureOnly,
    historyOnly,
  }: AppointmentRepositoryFindAllParams): Promise<
    PaginatedResult<AppointmentEntity>
  > {
    const page = pagination?.page || 1;
    const limit = pagination?.limit || 20;
    const offset = (page - 1) * limit;

    const today = dayjs().tz("Asia/Bangkok").startOf("day").toISOString();

    const conditions = [isNull(appointment.deletedAt)];

    if (userId) {
      conditions.push(eq(appointment.userId, userId));
    }

    if (futureOnly) {
      conditions.push(
        gte(
          sql`${appointment.appointmentDate} AT TIME ZONE 'UTC' AT TIME ZONE '+07:00'`,
          sql`${today} AT TIME ZONE 'UTC' AT TIME ZONE '+07:00'`
        )
      );
    } else if (historyOnly) {
      conditions.push(
        lt(
          sql`${appointment.appointmentDate} AT TIME ZONE 'UTC' AT TIME ZONE '+07:00'`,
          sql`${today} AT TIME ZONE 'UTC' AT TIME ZONE '+07:00'`
        )
      );
    }

    const countQuery = db.select({ count: count() }).from(appointment);
    if (conditions.length > 0) {
      countQuery.where(and(...conditions));
    }
    const totalResult = await countQuery;
    const total = totalResult[0]?.count || 0;
    const dataQuery = db.select().from(appointment).limit(limit).offset(offset);

    if (conditions.length > 0) {
      dataQuery.where(and(...conditions));
    }

    // Apply ordering based on filter type
    if (historyOnly) {
      // History: order from new to old (descending by date only in timezone +7, then by time)
      dataQuery.orderBy(
        desc(
          sql`DATE(${appointment.appointmentDate} AT TIME ZONE 'UTC' AT TIME ZONE '+07:00')`
        ),
        desc(appointment.expectedTimeSlot)
      );
    } else if (futureOnly) {
      // Future: order from old to new (ascending by date only in timezone +7, then by time)
      dataQuery.orderBy(
        asc(
          sql`DATE(${appointment.appointmentDate} AT TIME ZONE 'UTC' AT TIME ZONE '+07:00')`
        ),
        asc(appointment.expectedTimeSlot)
      );
    } else {
      // Default: order by creation date descending
      dataQuery.orderBy(desc(appointment.createdAt));
    }

    const rows = await dataQuery;
    return {
      data: rows as AppointmentEntity[],
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async create(data: CreateAppointmentData): Promise<AppointmentEntity> {
    const insertData = {
      userId: data.userId ?? null,
      description: data.description ?? null,
      appointmentDate: data.appointmentDate,
      status: data.status || "",
      expectedTimeSlot: data.expectedTimeSlot,
      reason: data.reason ?? "",
      reasonDetail: data.reasonDetail ?? null,
      note: data.note ?? null,
      hospitalName: data.hospitalName ?? "",
      departmentName: data.departmentName ?? "",
      hospitalEmail: data.hospitalEmail ?? "",
      alternativeDates: data.alternativeDates ?? null,
    };
    const rows = await db.insert(appointment).values(insertData).returning();
    return rows[0] as AppointmentEntity;
  }

  async update(
    id: string,
    data: UpdateAppointmentData
  ): Promise<AppointmentEntity | null> {
    const updateData = {
      userId: data.userId ?? null,
      description: data.description ?? null,
      appointmentDate: data.appointmentDate
        ? dayjs(data.appointmentDate).toISOString()
        : undefined,
      expectedTimeSlot: data.expectedTimeSlot,
      reason: data.reason ?? "",
      reasonDetail: data.reasonDetail ?? null,
      note: data.note ?? "",
      status: data.status || "",
      hospitalName: data.hospitalName ?? "",
      departmentName: data.departmentName ?? "",
      hospitalEmail: data.hospitalEmail ?? "",
      alternativeDates: data.alternativeDates ?? null,
    };

    const rows = await db
      .update(appointment)
      .set(updateData)
      .where(and(eq(appointment.id, id), isNull(appointment.deletedAt)))
      .returning();
    return rows.length ? (rows[0] as AppointmentEntity) : null;
  }

  async delete(id: string): Promise<boolean> {
    try {
      await db
        .update(appointment)
        .set({ deletedAt: new Date().toISOString() })
        .where(eq(appointment.id, id));
      return true;
    } catch {
      return false;
    }
  }

  async updateStatus(
    id: string,
    status: string
  ): Promise<AppointmentEntity | null> {
    const rows = await db
      .update(appointment)
      .set({ status })
      .where(and(eq(appointment.id, id), isNull(appointment.deletedAt)))
      .returning();
    return rows.length ? (rows[0] as AppointmentEntity) : null;
  }

  async findActiveAppointments(
    selectedDate: string,
    expectedTime: string
  ): Promise<AppointmentEntityWithEmail[]> {
    const rows = await db
      .select({
        id: appointment.id,
        userId: appointment.userId,
        description: appointment.description,
        appointmentDate: appointment.appointmentDate,
        createdAt: appointment.createdAt,
        updatedAt: appointment.updatedAt,
        deletedAt: appointment.deletedAt,
        expectedTimeSlot: appointment.expectedTimeSlot,
        reason: appointment.reason,
        reasonDetail: appointment.reasonDetail,
        note: appointment.note,
        status: appointment.status,
        hospitalName: appointment.hospitalName,
        departmentName: appointment.departmentName,
        alternativeDates: appointment.alternativeDates,
        userEmail: user.email,
      })
      .from(appointment)
      .leftJoin(user, eq(appointment.userId, user.id))
      .where(
        and(
          gte(appointment.appointmentDate, selectedDate),
          lt(appointment.appointmentDate, dayjs(selectedDate).add(1, "day").format("YYYY-MM-DD")),
          eq(appointment.expectedTimeSlot, expectedTime),
          isNull(appointment.deletedAt),
          eq(appointment.status, "active")
        )
      );
    return rows as AppointmentEntityWithEmail[];
  }
}

export const appointmentRepository = new AppointmentRepository();
