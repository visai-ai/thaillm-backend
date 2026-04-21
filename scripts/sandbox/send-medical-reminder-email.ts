import { MedicalReminderResponseService } from "@/service/medicalReminderResponseService";
import { mockUserID } from "./create-reminder";
import { medicalReminderScheduleService } from "@/service/medicalReminderScheduleService";
async function main() {
  await medicalReminderScheduleService.sendEmailReminderSync("test@test.com", {
    dose: "500 mg",
    medicalName: "ยาหวน",
    scheduleDate: "2024-08-13",
    scheduleTime: "08:00",
    mealTiming: "before_meal",
    medicineConsumeSuggestion: [
      { key: "finishAllDoses", label: "ควรรับประทานให้หมด", hasInput: false, inputValue: "" },
      { key: "drinkWater", label: "ควรดื่มน้ำมาก ๆ", hasInput: false, inputValue: "" }
    ]
  });
}

main()
  .then(() => {
    console.log("Script executed successfully.");
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
