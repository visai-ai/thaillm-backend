import { eq } from "drizzle-orm";
import { pushSubscription } from "../../drizzle/schema";
import logger from "../config/logger";
import { db } from "../db";

export interface PushSubscriptionEntity {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePushSubscriptionData {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}

export interface UpdatePushSubscriptionData {
  userAgent?: string | null;
}

export class PushSubscriptionRepository {
  async create(
    data: CreatePushSubscriptionData
  ): Promise<PushSubscriptionEntity> {
    try {
      const [result] = await db
        .insert(pushSubscription)
        .values({
          userId: data.userId,
          endpoint: data.endpoint,
          p256dh: data.p256dh,
          auth: data.auth,
          userAgent: data.userAgent || null,
        })
        .returning();

      logger.info(
        { subscriptionId: result.id, endpoint: result.endpoint },
        "Push subscription created"
      );
      return result as PushSubscriptionEntity;
    } catch (error) {
      logger.error(
        { error, endpoint: data.endpoint },
        "Failed to create push subscription"
      );
      throw error;
    }
  }

  async findByEndpoint(
    endpoint: string
  ): Promise<PushSubscriptionEntity | null> {
    try {
      const [result] = await db
        .select()
        .from(pushSubscription)
        .where(eq(pushSubscription.endpoint, endpoint))
        .limit(1);

      return (result as PushSubscriptionEntity) || null;
    } catch (error) {
      logger.error(
        { error, endpoint },
        "Failed to find push subscription by endpoint"
      );
      throw error;
    }
  }

  async findByUserId(userId: string): Promise<PushSubscriptionEntity[]> {
    try {
      const results = await db
        .select()
        .from(pushSubscription)
        .where(eq(pushSubscription.userId, userId));

      return results as PushSubscriptionEntity[];
    } catch (error) {
      logger.error(
        { error, userId },
        "Failed to find push subscriptions by user ID"
      );
      throw error;
    }
  }

  async update(
    id: string,
    data: UpdatePushSubscriptionData
  ): Promise<PushSubscriptionEntity | null> {
    try {
      const [result] = await db
        .update(pushSubscription)
        .set({
          ...data,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(pushSubscription.id, id))
        .returning();

      if (result) {
        logger.info({ subscriptionId: id }, "Push subscription updated");
      }
      return (result as PushSubscriptionEntity) || null;
    } catch (error) {
      logger.error(
        { error, subscriptionId: id },
        "Failed to update push subscription"
      );
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      const result = await db
        .delete(pushSubscription)
        .where(eq(pushSubscription.id, id))
        .returning();

      if (result.length > 0) {
        logger.info({ subscriptionId: id }, "Push subscription deleted");
        return true;
      }
      return false;
    } catch (error) {
      logger.error(
        { error, subscriptionId: id },
        "Failed to delete push subscription"
      );
      throw error;
    }
  }

  async upsert(
    data: CreatePushSubscriptionData
  ): Promise<PushSubscriptionEntity> {
    try {
      // First try to find existing subscription
      const existing = await this.findByEndpoint(data.endpoint);

      if (existing) {
        // If the subscription has been reassigned to a different user, replace atomically
        if (existing.userId !== data.userId) {
          return await db.transaction(async (tx) => {
            await tx.delete(pushSubscription).where(eq(pushSubscription.id, existing.id));
            const [created] = await tx.insert(pushSubscription).values({
              endpoint: data.endpoint,
              p256dh: data.p256dh,
              auth: data.auth,
              userId: data.userId,
              userAgent: data.userAgent ?? null,
            }).returning();
            return created as PushSubscriptionEntity;
          });
        }
        // Update existing subscription
        const updated = await this.update(existing.id, {
          userAgent: data.userAgent,
        });
        return updated!;
      } else {
        // Create new subscription
        return await this.create(data);
      }
    } catch (error) {
      logger.error(
        { error, endpoint: data.endpoint },
        "Failed to upsert push subscription"
      );
      throw error;
    }
  }
}

export const pushSubscriptionRepository = new PushSubscriptionRepository();
