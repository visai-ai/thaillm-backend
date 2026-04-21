import { appointmentService } from "@/service/appointmentService";

async function main() {
  const reminderTime = "09:00:00";
  const currentDate = "2025-08-19"
   await appointmentService.jobScheduleListAppointment(currentDate, reminderTime);
}

main()
  .catch((error) => {
    console.error("Error running migrations:", error);
    process.exit(1);
  })
  .then(() => {
    process.exit(0);
  });