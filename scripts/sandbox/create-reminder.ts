import { MedicalReminderScheduleService } from "@/service/medicalReminderScheduleService";
export const mockUserID = `01983f6e-850b-7e45-a90a-2a69fc3036eb`;
async function main() {
  const service = new MedicalReminderScheduleService();
  await service.createMedicalReminder({
    userId: mockUserID,
    status: "active",
    medicalReminderScheduleTimes: [
      {
        mealTiming: "before_meal",
        mealPeriod: "breakfast",
        reminderTime: "08:00",
      },
      {
        mealTiming: "after_meal",
        mealPeriod: "lunch",
        reminderTime: "12:00",
      },
      {
        mealTiming: "with_meal",
        mealPeriod: "dinner",
        reminderTime: "18:00",
      },
    ],
    recommendation: [],
    medicalName: "APTX4869",
    timezone: "Asia/Bangkok",
    repeatType: "weekly",
    doseUnit: "เม็ด",
    dayOfWeeks: ["monday"],
    dateOfMonths: [],
    dose: 1,
    startDate: "2025-07-26",
    endDate: "2025-07-27",
  });
}

main()
  .then(() => {
    console.log("Mock data created successfully");
    process.exit(0);
  })
  .catch((error) => {
    console.error("Error creating mock data:", error);
    process.exit(1);
  });
