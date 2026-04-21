import { medicalReminderScheduleService } from "@/service/medicalReminderScheduleService";


async function main() {
  const reminderTime = "08:00:00";
  await medicalReminderScheduleService.processNoRepeatReminders(
    formatTimeStrbackingZero(reminderTime)
  );
}

main()
  .catch((error) => {
    console.error("Error running migrations:", error);
    process.exit(1);
  })
  .then(() => {
    process.exit(0);
  });

function formatTimeStrbackingZero(time: string): string {
  // Ensure the time string is in HH:MM format
  return time.replace(/:\d{2}$/, ":00");
}
