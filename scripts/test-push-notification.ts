import webpush from "web-push";

// Set VAPID details (same as in the service)
webpush.setVapidDetails(
  "mailto:your-email@example.com",
  process.env.VAPID_KEYS_PUBLIC_KEY || "",
  process.env.VAPID_KEYS_PRIVATE_KEY || ""
);

async function testPushNotification() {
  console.log("Testing push notification configuration...");

  // Test with a sample subscription (you'll need to replace this with a real one)
  const testSubscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/",
    keys: {
      p256dh: "", // You'll need to get this from a real subscription
      auth: "", // You'll need to get this from a real subscription
    },
  };

  const payload = JSON.stringify({
    title: "Test Notification",
    body: "This is a test notification from the backend" + Date.now(),
    icon: "/pwa/icon-192x192.png",
    badge: "/icons/clock-fast-forward.svg",
    data: { url: "/" },
  });

  try {
    console.log("Sending test notification...");
    console.log("Subscription endpoint:", testSubscription.endpoint);
    console.log("Payload:", payload);

    await webpush.sendNotification(testSubscription, payload);
    console.log("✅ Test notification sent successfully!");
  } catch (error) {
    console.error("❌ Failed to send test notification:");
    console.error(
      "Error type:",
      error instanceof Error ? error.constructor.name : typeof error
    );
    console.error("Error:", error);
    console.error(
      "Error message:",
      error instanceof Error ? error.message : String(error)
    );

    if (error instanceof Error) {
      console.error("Error stack:", error.stack);
    }

    // Check for specific error types
    if (error instanceof Error) {
      if (error.message.includes("unexpected response code")) {
        console.log("\n🔍 Troubleshooting tips:");
        console.log("1. Check if the VAPID keys are correct");
        console.log("2. Verify the subscription endpoint is valid");
        console.log("3. Make sure the subscription hasn't expired");
        console.log("4. Check if the FCM project is properly configured");
      }
    }
  }
}

// Run the test
testPushNotification().catch(console.error);
