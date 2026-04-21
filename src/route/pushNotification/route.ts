import logger from "@/config/logger";
import { HTTP_STATUS, OK } from "@/constants/http-status";
import { authRequired } from "@/middleware/auth";
import { pushNotificationService } from "@/service/pushNotificationService";
import ErrorMessage from "@/util/ErrorMessage";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context } from "hono";
import {
  getSubscriptionsRoute,
  subscribeRoute,
  unsubscribeRoute,
} from "./schema";

const app = new OpenAPIHono();

app.use("/api/push/*", authRequired);

app.openapi(getSubscriptionsRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(new ErrorMessage("Unauthorized"), HTTP_STATUS.UNAUTHORIZED);
    }

    const subscriptions =
      await pushNotificationService.getSubscriptionsByUserId(user.id);

    return c.json(
      {
        subscriptions: subscriptions.length,
        endpoints: subscriptions.map((sub) => sub.endpoint),
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Failed to get push notification subscriptions");
    return c.json(
      new ErrorMessage("Failed to get push notification subscriptions"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(subscribeRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(new ErrorMessage("Unauthorized"), HTTP_STATUS.UNAUTHORIZED);
    }

    const body = await c.req.json();
    const { endpoint, keys, userAgent } = body;

    await pushNotificationService.addSubscription(
      {
        endpoint,
        keys,
        userId: user.id,
      },
      userAgent
    );

    return c.json(
      {
        success: true,
        message: "Successfully subscribed to push notifications",
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Failed to subscribe to push notifications");
    return c.json(
      new ErrorMessage("Failed to subscribe to push notifications"),
      HTTP_STATUS.BAD_REQUEST
    );
  }
});

app.openapi(unsubscribeRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(new ErrorMessage("Unauthorized"), HTTP_STATUS.UNAUTHORIZED);
    }

    const endpoint = decodeURIComponent(c.req.param("endpoint") ?? "");

    if (!endpoint) {
      return c.json(
        new ErrorMessage("Endpoint parameter is required"),
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Verify the subscription belongs to the authenticated user
    const userSubscriptions =
      await pushNotificationService.getSubscriptionsByUserId(user.id);
    const subscriptionExists = userSubscriptions.some(
      (sub) => sub.endpoint === endpoint
    );

    if (!subscriptionExists) {
      return c.json(
        new ErrorMessage("Subscription not found or access denied"),
        HTTP_STATUS.NOT_FOUND
      );
    }

    await pushNotificationService.removeSubscription(endpoint);

    return c.json(
      {
        success: true,
        message: "Successfully unsubscribed from push notifications",
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Failed to unsubscribe from push notifications");
    return c.json(
      new ErrorMessage("Failed to unsubscribe from push notifications"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

export default app;
