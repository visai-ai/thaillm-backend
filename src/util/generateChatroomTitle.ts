import { llmComplete } from "@/lib/llm";

/**
 * Hardcoded titles for known button prompts — skips the LLM call entirely.
 */
export const KNOWN_PROMPT_TITLES: Record<string, string> = {
  "ประเมินอาการเบื้องต้น": "ประเมินอาการเบื้องต้น",
  "จัดตารางทานยา": "จัดตารางทานยา",
  "เพิ่มการแจ้งเตือนทานยาใหม่": "เพิ่มการแจ้งเตือนทานยา",
  "ดู-แก้ไข-ยกเลิกตารางทานยา": "จัดการตารางทานยา",
  "ทำนัดหมายแพทย์": "ทำนัดหมายแพทย์",
  "เพิ่มนัดหมายแพทย์": "เพิ่มนัดหมายแพทย์",
  "ดู-แก้ไข-ยกเลิกนัดหมายแพทย์": "จัดการนัดหมายแพทย์",
  "เบอร์ฉุกเฉิน": "เบอร์ฉุกเฉิน",
  "ฉันต้องการเบอร์อื่น": "เบอร์ฉุกเฉิน",
  "ประเมินอาการใหม่": "ประเมินอาการเบื้องต้น",
};

const SYSTEM_PROMPT =
  "Generate a short title (max 8 words) for this conversation. Use the same language as the user. Reply with ONLY the title, no quotes or punctuation wrapping.";

/**
 * Calls the LLM (non-streaming) to generate a short chatroom title
 * based on the user's first message. Returns null on any failure.
 */
export async function generateChatroomTitle(
  userMessage: string,
): Promise<string | null> {
  const raw = await llmComplete({
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userMessage },
    ],
    maxTokens: 50,
    temperature: 0.7,
  });

  if (!raw) return null;

  // Strip surrounding quotes and whitespace
  const title = raw.replace(/^["'""]+|["'""]+$/g, "").trim();
  return title || null;
}
