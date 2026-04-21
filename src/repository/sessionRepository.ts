import logger from "@/config/logger";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { session, user } from "../../drizzle/schema";
import { db } from "../db";
import { PaginatedResult, PaginationParams } from "./base";

export interface CreateSessionData {
  userId: string;
  token: string;
  expiresAt: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface UpdateSessionData {
  token?: string;
  expiresAt?: string;
  isValid?: boolean;
  ipAddress?: string;
  userAgent?: string;
}

export interface SessionEntity {
  id: string;
  userId: string;
  token: string;
  expiresAt: string;
  isValid: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionWithUser extends SessionEntity {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    name: string;
    roles: string[];
    isActive: boolean;
    emailVerified: boolean;
    verifiedAt: string | null;
    acceptTermOfUseAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
}

export class SessionRepository {
  async findById(id: string): Promise<SessionEntity | null> {
    try {
      const sessions = await db
        .select()
        .from(session)
        .where(eq(session.id, id))
        .limit(1);

      if (sessions.length === 0) {
        return null;
      }

      const sessionData = sessions[0];
      return this.mapToEntity(sessionData);
    } catch (error) {
      logger.error({ error, sessionId: id }, "Error finding session by id");
      return null;
    }
  }

  async findByToken(token: string): Promise<SessionEntity | null> {
    try {
      const sessions = await db
        .select()
        .from(session)
        .where(and(eq(session.token, token), eq(session.isValid, true)))
        .limit(1);

      if (sessions.length === 0) {
        return null;
      }

      const sessionData = sessions[0];
      return this.mapToEntity(sessionData);
    } catch (error) {
      logger.error({ error, token }, "Error finding session by token");
      return null;
    }
  }

  async findByTokenWithUser(token: string): Promise<SessionWithUser | null> {
    try {
      const sessionResult = await db
        .select()
        .from(session)
        .innerJoin(user, eq(session.userId, user.id))
        .where(and(eq(session.token, token), eq(session.isValid, true)))
        .limit(1);

      if (sessionResult.length === 0) {
        return null;
      }

      const result = sessionResult[0];
      const sessionData = result.session;
      const userData = result.user;

      // Check if session is expired
      const now = new Date();
      const expiresAt = new Date(sessionData.expiresAt);

      if (now > expiresAt) {
        return null;
      }

      // If user is not active, treat as no session (banned)
      if (userData.isActive === false) {
        return null;
      }

      return {
        id: sessionData.id,
        userId: sessionData.userId,
        token: sessionData.token,
        expiresAt: sessionData.expiresAt,
        isValid: sessionData.isValid,
        ipAddress: sessionData.ipAddress,
        userAgent: sessionData.userAgent,
        createdAt: sessionData.createdAt,
        updatedAt: sessionData.updatedAt,
        user: {
          id: userData.id,
          email: userData.email,
          firstName: userData.firstName,
          lastName: userData.lastName,
          name: userData.name,
          roles: userData.roles,
          isActive: userData.isActive,
          emailVerified: userData.emailVerified,
          verifiedAt: userData.verifiedAt,
          acceptTermOfUseAt: userData.acceptTermOfUseAt,
          createdAt: userData.createdAt,
          updatedAt: userData.updatedAt,
        },
      };
    } catch (error) {
      logger.error(
        { error, token },
        "Error finding session by token with user"
      );
      return null;
    }
  }

  async findActiveSessionsByUserId(userId: string): Promise<SessionEntity[]> {
    try {
      const sessions = await db
        .select()
        .from(session)
        .where(and(eq(session.userId, userId), eq(session.isValid, true)))
        .orderBy(desc(session.updatedAt));

      return sessions.map(this.mapToEntity);
    } catch (error) {
      logger.error(
        { error, userId },
        "Error finding active sessions by user id"
      );
      return [];
    }
  }

  async findAll(
    pagination?: PaginationParams
  ): Promise<PaginatedResult<SessionEntity>> {
    try {
      const page = pagination?.page || 1;
      const limit = pagination?.limit || 10;
      const offset = (page - 1) * limit;

      const [sessions, totalResult] = await Promise.all([
        db
          .select()
          .from(session)
          .orderBy(desc(session.createdAt))
          .limit(limit)
          .offset(offset),
        db.select({ count: count() }).from(session),
      ]);

      const total = totalResult[0].count;
      const totalPages = Math.ceil(total / limit);

      return {
        data: sessions.map(this.mapToEntity),
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      };
    } catch (error) {
      logger.error({ error }, "Error finding all sessions");
      return {
        data: [],
        pagination: {
          page: pagination?.page || 1,
          limit: pagination?.limit || 10,
          total: 0,
          totalPages: 0,
        },
      };
    }
  }

  async create(data: CreateSessionData): Promise<SessionEntity> {
    try {
      const now = new Date().toISOString();
      const sessionData = {
        userId: data.userId,
        token: data.token,
        expiresAt: data.expiresAt,
        isValid: true,
        ipAddress: data.ipAddress || null,
        userAgent: data.userAgent || null,
        createdAt: now,
        updatedAt: now,
      };

      const sessions = await db.insert(session).values(sessionData).returning();

      return this.mapToEntity(sessions[0]);
    } catch (error) {
      logger.error({ error }, "Error creating session");
      throw error;
    }
  }

  async update(
    id: string,
    data: UpdateSessionData
  ): Promise<SessionEntity | null> {
    try {
      const updateData = {
        ...data,
        updatedAt: new Date().toISOString(),
      };

      const sessions = await db
        .update(session)
        .set(updateData)
        .where(eq(session.id, id))
        .returning();

      if (sessions.length === 0) {
        return null;
      }

      return this.mapToEntity(sessions[0]);
    } catch (error) {
      logger.error({ error, id }, "Error updating session");
      return null;
    }
  }

  async updateByToken(
    token: string,
    data: UpdateSessionData
  ): Promise<SessionEntity | null> {
    try {
      const updateData = {
        ...data,
        updatedAt: new Date().toISOString(),
      };

      const sessions = await db
        .update(session)
        .set(updateData)
        .where(eq(session.token, token))
        .returning();

      if (sessions.length === 0) {
        return null;
      }

      return this.mapToEntity(sessions[0]);
    } catch (error) {
      logger.error({ error, token }, "Error updating session by token");
      return null;
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      const result = await db
        .delete(session)
        .where(eq(session.id, id))
        .returning();

      return result.length > 0;
    } catch (error) {
      logger.error({ error, id }, "Error deleting session");
      return false;
    }
  }

  async invalidateSession(token: string): Promise<boolean> {
    try {
      const result = await db
        .update(session)
        .set({
          isValid: false,
          updatedAt: new Date().toISOString(),
        })
        .where(and(eq(session.token, token), eq(session.isValid, true)))
        .returning();

      return result.length > 0;
    } catch (error) {
      logger.error({ error, token }, "Error invalidating session");
      return false;
    }
  }

  async invalidateAllUserSessions(userId: string): Promise<number> {
    try {
      const result = await db
        .update(session)
        .set({
          isValid: false,
          updatedAt: new Date().toISOString(),
        })
        .where(and(eq(session.userId, userId), eq(session.isValid, true)))
        .returning();

      return result.length;
    } catch (error) {
      logger.error({ error, userId }, "Error invalidating all user sessions");
      return 0;
    }
  }

  async extendSession(
    token: string,
    extensionTimeMs: number = 7 * 24 * 60 * 60 * 1000
  ): Promise<SessionEntity | null> {
    try {
      const now = new Date();
      const newExpiresAt = new Date(
        now.getTime() + extensionTimeMs
      ).toISOString();

      const sessions = await db
        .update(session)
        .set({
          expiresAt: newExpiresAt,
          updatedAt: now.toISOString(),
        })
        .where(and(eq(session.token, token), eq(session.isValid, true)))
        .returning();

      if (sessions.length === 0) {
        return null;
      }

      return this.mapToEntity(sessions[0]);
    } catch (error) {
      logger.error({ error, token }, "Error extending session");
      return null;
    }
  }

  async cleanupExpiredSessions(): Promise<number> {
    try {
      const now = new Date().toISOString();

      // First, mark expired sessions as invalid
      const invalidatedResult = await db
        .update(session)
        .set({
          isValid: false,
          updatedAt: now,
        })
        .where(
          and(eq(session.isValid, true), sql`${session.expiresAt} < ${now}`)
        )
        .returning();

      const DAYS = 7;
      // Then delete sessions that have been invalid for more than DAYS
      const passedDaysAgo = new Date(
        Date.now() - DAYS * 24 * 60 * 60 * 1000
      ).toISOString();

      const deletedResult = await db
        .delete(session)
        .where(
          and(
            eq(session.isValid, false),
            sql`${session.updatedAt} < ${passedDaysAgo}`
          )
        )
        .returning();

      logger.info(
        {
          invalidatedResultLength: invalidatedResult.length,
          deletedResultLength: deletedResult.length,
        },
        "Cleaned up expired sessions"
      );

      return invalidatedResult.length + deletedResult.length;
    } catch (error) {
      logger.error({ error }, "Error cleaning up expired sessions");
      return 0;
    }
  }

  private mapToEntity(sessionData: any): SessionEntity {
    return {
      id: sessionData.id,
      userId: sessionData.userId,
      token: sessionData.token,
      expiresAt: sessionData.expiresAt,
      isValid: sessionData.isValid,
      ipAddress: sessionData.ipAddress,
      userAgent: sessionData.userAgent,
      createdAt: sessionData.createdAt,
      updatedAt: sessionData.updatedAt,
    };
  }
}

export const sessionRepository = new SessionRepository();
