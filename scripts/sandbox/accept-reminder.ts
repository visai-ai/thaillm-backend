import { MedicalReminderResponseService } from "@/service/medicalReminderResponseService";
import { mockUserID } from "./create-reminder";
async function main() {
  const medicalReminderResponseService = new MedicalReminderResponseService();
  medicalReminderResponseService.makeResponseMedicalReminder(
    "accepted",
    {
      userId: mockUserID,
      scheduleId: "14d16ddb-1dd0-4909-b8ff-d296e79547e9",
      postponeUntil: "2023-12-31T23:59:59Z",
      purposeReason: "Patient requested to postpone the appointment.",
    }
  );
}

main()
  .then(() => {
    console.log("Script executed successfully.");
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
