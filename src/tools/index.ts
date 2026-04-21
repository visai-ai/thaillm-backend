import { toolCreateAppointment, toolListAppointment } from "./appointments";
import { toolGetHealthEmergencyContact } from "./emergency";
import { toolSearchMedicalFacts } from "./medicalFacts";
import {
  toolCreateMedicalReminder,
  toolListMedicalReminders,
} from "./medicalReminder";
import { toolPreScreening } from "./preScreening";

export const tools = {
  prescreen: toolPreScreening,
  search_medical_facts: toolSearchMedicalFacts,
  get_health_emergency_contact: toolGetHealthEmergencyContact,
  create_appointment: toolCreateAppointment,
  create_reminder: toolCreateMedicalReminder,
  list_appointment: toolListAppointment,
  list_reminder: toolListMedicalReminders,
};

/** Tool name -> chat_conversation.category. Add here when a tool should tag its messages. */
export const TOOL_TO_CATEGORY: Record<string, string> = {
  prescreen: "prescreening",
  search_medical_facts: "information_query",
  get_health_emergency_contact: "emergency_contacts",
  list_reminder: "medicine_scheduling",
  create_reminder: "medicine_scheduling",
  list_appointment: "medical_appointment",
  create_appointment: "medical_appointment",
};

// ============================================================================
// Tool – Category Helpers
// ============================================================================

export function getCategoryForTool(toolName: string): string | undefined {
  return TOOL_TO_CATEGORY[toolName];
}
