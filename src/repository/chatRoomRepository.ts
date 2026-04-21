import { and, desc, eq, isNull } from "drizzle-orm";
import { chatRoom } from "../../drizzle/schema";
import logger from "../config/logger";
import { db } from "../db";

export interface CreateChatRoomData {
  id?: string;
  title: string;
  description?: string;
  userId: string;
}

export interface UpdateChatRoomData {
  title?: string;
  description?: string;
}

export interface ChatRoomEntity {
  id: string;
  title: string;
  description?: string | null;
  userId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export class ChatRoomRepository {
  async findByUserId(userId: string): Promise<ChatRoomEntity[]> {
    try {
      const rooms = await db
        .select()
        .from(chatRoom)
        .where(and(eq(chatRoom.userId, userId), isNull(chatRoom.deletedAt)))
        .orderBy(desc(chatRoom.createdAt));

      return rooms.map((room) => ({
        id: room.id,
        title: room.title,
        description: room.description,
        userId: room.userId || "",
        createdAt: room.createdAt || "",
        updatedAt: room.updatedAt || "",
        deletedAt: room.deletedAt,
      }));
    } catch (error) {
      logger.error({ error, userId }, "Error finding chat rooms by user id");
      return [];
    }
  }

  async findById(id: string): Promise<ChatRoomEntity | null> {
    try {
      const rooms = await db
        .select()
        .from(chatRoom)
        .where(and(eq(chatRoom.id, id), isNull(chatRoom.deletedAt)))
        .limit(1);

      if (rooms.length === 0) {
        return null;
      }

      const room = rooms[0];
      return {
        id: room.id,
        title: room.title,
        description: room.description,
        userId: room.userId || "",
        createdAt: room.createdAt || "",
        updatedAt: room.updatedAt || "",
        deletedAt: room.deletedAt,
      };
    } catch (error) {
      logger.error({ error, roomId: id }, "Error finding chat room by id");
      return null;
    }
  }

  async create(data: CreateChatRoomData): Promise<ChatRoomEntity> {
    try {
      const insertedRooms = await db
        .insert(chatRoom)
        .values({
          id: data.id,
          title: data.title,
          description: data.description,
          userId: data.userId,
        })
        .returning();

      const room = insertedRooms[0];
      return {
        id: room.id,
        title: room.title,
        description: room.description,
        userId: room.userId || "",
        createdAt: room.createdAt || "",
        updatedAt: room.updatedAt || "",
        deletedAt: room.deletedAt,
      };
    } catch (error: unknown) {
      const err = error as { cause?: { code?: string; constraint?: string }; code?: string; constraint?: string };
      const pg = err.cause ?? err;
      const isDuplicateKey = pg?.code === "23505" && pg?.constraint === "chat_room_pkey";
      if (isDuplicateKey && data.id) {
        const existing = await this.findById(data.id);
        if (existing && existing.userId === data.userId) {
          return existing;
        }
      }
      logger.error(
        { error, userId: data.userId, title: data.title },
        "Error creating chat room"
      );
      throw error;
    }
  }

  async update(
    id: string,
    data: UpdateChatRoomData
  ): Promise<ChatRoomEntity | null> {
    try {
      const updatedRooms = await db
        .update(chatRoom)
        .set({
          ...data,
          updatedAt: new Date().toISOString(),
        })
        .where(and(eq(chatRoom.id, id), isNull(chatRoom.deletedAt)))
        .returning();

      if (updatedRooms.length === 0) {
        return null;
      }

      const room = updatedRooms[0];
      return {
        id: room.id,
        title: room.title,
        description: room.description,
        userId: room.userId || "",
        createdAt: room.createdAt || "",
        updatedAt: room.updatedAt || "",
        deletedAt: room.deletedAt,
      };
    } catch (error) {
      logger.error({ error, roomId: id }, "Error updating chat room");
      return null;
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      // Soft delete
      await db
        .update(chatRoom)
        .set({
          deletedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(chatRoom.id, id));
      return true;
    } catch (error) {
      logger.error({ error, roomId: id }, "Error deleting chat room");
      return false;
    }
  }

  async countByUserId(userId: string): Promise<number> {
    try {
      const result = await db
        .select({ count: chatRoom.id })
        .from(chatRoom)
        .where(and(eq(chatRoom.userId, userId), isNull(chatRoom.deletedAt)));

      return result.length;
    } catch (error) {
      logger.error({ error, userId }, "Error counting chat rooms by user id");
      return 0;
    }
  }
}

export const chatRoomRepository = new ChatRoomRepository();
