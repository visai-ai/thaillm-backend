import appConfig from "@/config/appConfig";
import webpush from "web-push";
import logger from "../config/logger";
import {
  PushSubscriptionEntity,
  pushSubscriptionRepository,
} from "../repository/pushSubscriptionRepository";

// Set VAPID details
webpush.setVapidDetails(
  "mailto:your-email@example.com",
  appConfig.vapidPublicKey || "",
  appConfig.vapidPrivateKey || ""
);

export interface PushSubscriptionData {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userId: string;
}

export class PushNotificationService {
  async addSubscription(
    subscription: PushSubscriptionData,
    userAgent?: string
  ): Promise<void> {
    try {
      await pushSubscriptionRepository.upsert({
        userId: subscription.userId,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        userAgent: userAgent || null,
      });

      logger.info(
        { endpoint: subscription.endpoint, userId: subscription.userId },
        "Push subscription added/updated"
      );
    } catch (error) {
      logger.error(
        { error, endpoint: subscription.endpoint },
        "Failed to add push subscription"
      );
      throw error;
    }
  }

  async getSubscriptionsByUserId(
    userId: string
  ): Promise<PushSubscriptionEntity[]> {
    try {
      return await pushSubscriptionRepository.findByUserId(userId);
    } catch (error) {
      logger.error(
        { error, userId },
        "Failed to get push subscriptions by user ID"
      );
      throw error;
    }
  }

  async removeSubscription(endpoint: string): Promise<void> {
    try {
      const subscription = await pushSubscriptionRepository.findByEndpoint(
        endpoint
      );
      if (subscription) {
        await pushSubscriptionRepository.delete(subscription.id);
        logger.info({ endpoint }, "Push subscription deleted");
      }
    } catch (error) {
      logger.error({ error, endpoint }, "Failed to remove push subscription");
      throw error;
    }
  }

  async sendNotificationToUser(
    userId: string,
    title: string,
    body: string,
    data?: any
  ): Promise<{ successful: number; failed: number; results: any[] }> {
    try {
      const subscriptions = await this.getSubscriptionsByUserId(userId);

      if (subscriptions.length === 0) {
        logger.warn({ userId }, "No push subscriptions found for user");
        return { successful: 0, failed: 0, results: [] };
      }

      const payload = JSON.stringify({
        title,
        body,
        icon: "/pwa/icon-192x192.png",
        badge: "/icons/clock-fast-forward.svg",
        data: data || { url: "/" },
      });

      logger.info(
        { userId, subscriptionCount: subscriptions.length, title, body },
        "Sending push notification to user"
      );

      const results = await Promise.allSettled(
        subscriptions.map(async (subscription) => {
          const subscriptionData = {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: subscription.p256dh,
              auth: subscription.auth,
            },
          };

          try {
            await webpush.sendNotification(subscriptionData, payload);
            logger.info(
              { userId, endpoint: subscription.endpoint },
              "Push notification sent successfully to user"
            );
            return { success: true, endpoint: subscription.endpoint };
          } catch (error) {
            const errorMessage =
              error instanceof Error ? error.message : String(error);

            // Enhanced error logging for debugging
            logger.error(
              {
                userId,
                endpoint: subscription.endpoint,
                error: errorMessage,
                errorType:
                  error instanceof Error
                    ? error.constructor.name
                    : typeof error,
                subscriptionData: {
                  endpoint: subscriptionData.endpoint,
                  hasKeys: !!subscriptionData.keys,
                  keyLength: subscriptionData.keys
                    ? Object.keys(subscriptionData.keys).length
                    : 0,
                },
              },
              "Failed to send push notification to user"
            );

            // If subscription is invalid, delete it
            if (
              errorMessage.includes("410") ||
              errorMessage.includes("expired") ||
              errorMessage.includes("unexpected response code") ||
              errorMessage.includes("InvalidRegistration")
            ) {
              logger.warn(
                { userId, endpoint: subscription.endpoint },
                "Deleting invalid subscription for user"
              );
              await this.removeSubscription(subscription.endpoint);
            }

            return {
              success: false,
              endpoint: subscription.endpoint,
              error: errorMessage,
            };
          }
        })
      );

      const successful = results.filter(
        (result) => result.status === "fulfilled" && result.value.success
      ).length;
      const failed = results.length - successful;

      logger.info(
        { userId, successful, failed, total: results.length },
        "User push notification batch completed"
      );

      return {
        successful,
        failed,
        results: results.map((result) =>
          result.status === "fulfilled" ? result.value : result.reason
        ),
      };
    } catch (error) {
      logger.error({ error, userId }, "Failed to send notifications to user");
      throw error;
    }
  }
}

// Create singleton instance
export const pushNotificationService = new PushNotificationService();
