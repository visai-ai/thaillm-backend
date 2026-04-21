import logger from "@/config/logger";
import { getInstructions } from "@/tools/toolResultsProcessor";
import { emergencyContact } from "@/util/emergencyContact";
import { tool } from "ai";
import { z } from "zod";

export const toolGetHealthEmergencyContactResult = JSON.stringify({
  is_success: true,
  instruction: getInstructions().get_health_emergency_contact || "",
  emergency_contacts: emergencyContact,
});

export const toolGetHealthEmergencyContact = tool({
  parameters: z.object({}),
  execute: async () => {
    try {
      logger.info("call tool_get_health_emergency_contact");

      return toolGetHealthEmergencyContactResult;
    } catch (error) {
      logger.error("Error in tool_get_health_emergency_contact:", error);
      throw error;
    }
  },
});
