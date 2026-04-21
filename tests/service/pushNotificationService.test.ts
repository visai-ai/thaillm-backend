import { pushNotificationService } from "@/service/pushNotificationService";
import { beforeEach, describe, expect, it, vi } from "vitest";
import webpush from "web-push";

vi.mock("@/config/appConfig", () => ({
  default: {
    vapidPublicKey: "test-vapid-public-key",
    vapidPrivateKey: "test-vapid-private-key",
  },
}));

vi.mock("web-push", () => ({
  default: {
    setVapidDetails: vi.fn(),
    sendNotification: vi.fn(),
  },
}));

vi.mock("@/repository/pushSubscriptionRepository", () => ({
  pushSubscriptionRepository: {
    upsert: vi.fn(),
    findByUserId: vi.fn(),
    findByEndpoint: vi.fn(),
    delete: vi.fn(),
  },
}));

import { pushSubscriptionRepository } from "@/repository/pushSubscriptionRepository";

const mockSubscription = {
  id: "sub-1",
  userId: "user-1",
  endpoint: "https://example.com/push",
  p256dh: "test-p256dh-key",
  auth: "test-auth-key",
  userAgent: "test-user-agent",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe("PushNotificationService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("addSubscription", () => {
    it("should add a new push subscription", async () => {
      (
        pushSubscriptionRepository.upsert as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockSubscription);

      await pushNotificationService.addSubscription({
        endpoint: "https://example.com/push",
        keys: {
          p256dh: "test-p256dh-key",
          auth: "test-auth-key",
        },
        userId: "user-1",
      });

      expect(pushSubscriptionRepository.upsert).toHaveBeenCalledWith({
        userId: "user-1",
        endpoint: "https://example.com/push",
        p256dh: "test-p256dh-key",
        auth: "test-auth-key",
        userAgent: null,
      });
    });

    it("should add subscription with user agent", async () => {
      (
        pushSubscriptionRepository.upsert as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockSubscription);

      await pushNotificationService.addSubscription(
        {
          endpoint: "https://example.com/push",
          keys: {
            p256dh: "test-p256dh-key",
            auth: "test-auth-key",
          },
          userId: "user-1",
        },
        "Mozilla/5.0"
      );

      expect(pushSubscriptionRepository.upsert).toHaveBeenCalledWith({
        userId: "user-1",
        endpoint: "https://example.com/push",
        p256dh: "test-p256dh-key",
        auth: "test-auth-key",
        userAgent: "Mozilla/5.0",
      });
    });

    it("should throw error when upsert fails", async () => {
      (
        pushSubscriptionRepository.upsert as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Database error"));

      await expect(
        pushNotificationService.addSubscription({
          endpoint: "https://example.com/push",
          keys: {
            p256dh: "test-p256dh-key",
            auth: "test-auth-key",
          },
          userId: "user-1",
        })
      ).rejects.toThrow();
    });
  });

  describe("getSubscriptionsByUserId", () => {
    it("should return subscriptions for a user", async () => {
      (
        pushSubscriptionRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue([mockSubscription]);

      const result = await pushNotificationService.getSubscriptionsByUserId(
        "user-1"
      );

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual(mockSubscription);
      expect(pushSubscriptionRepository.findByUserId).toHaveBeenCalledWith(
        "user-1"
      );
    });

    it("should return empty array when no subscriptions found", async () => {
      (
        pushSubscriptionRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue([]);

      const result = await pushNotificationService.getSubscriptionsByUserId(
        "user-1"
      );

      expect(result).toEqual([]);
    });

    it("should throw error when repository fails", async () => {
      (
        pushSubscriptionRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Database error"));

      await expect(
        pushNotificationService.getSubscriptionsByUserId("user-1")
      ).rejects.toThrow();
    });
  });

  describe("removeSubscription", () => {
    it("should remove a subscription by endpoint", async () => {
      (
        pushSubscriptionRepository.findByEndpoint as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockSubscription);
      (
        pushSubscriptionRepository.delete as ReturnType<typeof vi.fn>
      ).mockResolvedValue(true);

      await pushNotificationService.removeSubscription(
        "https://example.com/push"
      );

      expect(pushSubscriptionRepository.findByEndpoint).toHaveBeenCalledWith(
        "https://example.com/push"
      );
      expect(pushSubscriptionRepository.delete).toHaveBeenCalledWith("sub-1");
    });

    it("should not throw error when subscription not found", async () => {
      (
        pushSubscriptionRepository.findByEndpoint as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      await expect(
        pushNotificationService.removeSubscription("https://example.com/push")
      ).resolves.not.toThrow();
    });

    it("should handle errors gracefully", async () => {
      (
        pushSubscriptionRepository.findByEndpoint as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Database error"));

      await expect(
        pushNotificationService.removeSubscription("https://example.com/push")
      ).rejects.toThrow();
    });
  });

  describe("sendNotificationToUser", () => {
    it("should send notification to user with multiple subscriptions", async () => {
      const subscriptions = [
        mockSubscription,
        { ...mockSubscription, id: "sub-2" },
      ];

      (
        pushSubscriptionRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue(subscriptions);
      (webpush.sendNotification as ReturnType<typeof vi.fn>).mockResolvedValue(
        {}
      );

      const result = await pushNotificationService.sendNotificationToUser(
        "user-1",
        "Test Title",
        "Test Body",
        { url: "/test" }
      );

      expect(result.successful).toBe(2);
      expect(result.failed).toBe(0);
      expect(result.results).toHaveLength(2);
      expect(webpush.sendNotification).toHaveBeenCalledTimes(2);
    });

    it("should return zero when user has no subscriptions", async () => {
      (
        pushSubscriptionRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue([]);

      const result = await pushNotificationService.sendNotificationToUser(
        "user-1",
        "Test Title",
        "Test Body"
      );

      expect(result.successful).toBe(0);
      expect(result.failed).toBe(0);
      expect(result.results).toEqual([]);
    });

    it("should handle failed notifications and delete invalid subscriptions", async () => {
      (
        pushSubscriptionRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue([mockSubscription]);
      (
        pushSubscriptionRepository.findByEndpoint as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockSubscription);
      (
        pushSubscriptionRepository.delete as ReturnType<typeof vi.fn>
      ).mockResolvedValue(true);

      const error = new Error("410 Gone");
      (webpush.sendNotification as ReturnType<typeof vi.fn>).mockRejectedValue(
        error
      );

      const result = await pushNotificationService.sendNotificationToUser(
        "user-1",
        "Test Title",
        "Test Body"
      );

      expect(result.successful).toBe(0);
      expect(result.failed).toBe(1);
      expect(pushSubscriptionRepository.delete).toHaveBeenCalled();
    });

    it("should handle partial success", async () => {
      const subscriptions = [
        mockSubscription,
        { ...mockSubscription, id: "sub-2" },
      ];

      (
        pushSubscriptionRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue(subscriptions);
      (webpush.sendNotification as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce({})
        .mockRejectedValueOnce(new Error("Network error"));

      const result = await pushNotificationService.sendNotificationToUser(
        "user-1",
        "Test Title",
        "Test Body"
      );

      expect(result.successful).toBe(1);
      expect(result.failed).toBe(1);
    });
  });
});
