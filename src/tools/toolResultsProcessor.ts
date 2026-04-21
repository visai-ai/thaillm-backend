/**
 * Tool Results Processor
 * Utility functions for formatting tool call results, similar to the Python ToolResultsProcessor
 */

import { randomUUID } from "crypto";
import dayjs from "dayjs";
import fs from "fs";
import path from "path";
import { parse as parseYaml } from "yaml";

// ============================================================================
// Types
// ============================================================================

export type ToolResult = {
  is_success: boolean;
  instruction: string;
  [key: string]: any;
};

// ============================================================================
// Config Management
// ============================================================================

const CONFIG_PATH = path.join(
  __dirname,
  "../util/prompting/tool_calling_prompt.yaml"
);

let cachedConfig: any = null;
let cachedInstructions: Record<string, string> = {};

/**
 * Load instructions from config file
 */
function loadConfig(): void {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`Config file not found: ${CONFIG_PATH}`);
  }
  const yamlContent = fs.readFileSync(CONFIG_PATH, "utf-8");
  cachedConfig = parseYaml(yamlContent);
  cachedInstructions = cachedConfig?.tool_instructions || {};
}

/**
 * Reload instructions from the config file
 */
export function reloadToolInstructions(): void {
  cachedConfig = null;
  cachedInstructions = {};
  loadConfig();
}

/**
 * Get instructions, loading config if needed
 */
export function getInstructions(): Record<string, string> {
  if (!cachedConfig || Object.keys(cachedInstructions).length === 0) {
    loadConfig();
  }
  return cachedInstructions;
}

/**
 * Returns a standardized fail message for tool calls
 */
export function getFailMessage(): ToolResult {
  return {
    is_success: false,
    instruction: getInstructions().fail_message || "",
  };
}

export function formatDate(dateString: string): string {
  try {
    return dayjs(dateString).format("YYYY-MM-DD HH:mm:ss");
  } catch (e) {
    return dateString;
  }
}

export function randomToolCallId(): string {
  const uuid = randomUUID().replace(/-/g, "");
  return `chatcmpl-${uuid.slice(0, -1)}`;
}

export function getToolCallTurnOpenAICompletion(
  toolName: string,
  arguments_: Record<string, any> = {},
  parameterNames: string[] = [],
  toolCallId?: string
): {
  role: "assistant";
  content: null;
  tool_calls: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
} {
  // Validate that all argument keys are in parameter names
  for (const key of Object.keys(arguments_)) {
    if (!parameterNames.includes(key)) {
      throw new Error(
        `Invalid argument key "${key}". Valid parameters are: ${parameterNames.join(
          ", "
        )}`
      );
    }
  }

  const id = toolCallId ?? randomToolCallId();
  return {
    role: "assistant",
    content: null,
    tool_calls: [
      {
        id,
        type: "function",
        function: {
          name: toolName,
          arguments: JSON.stringify(arguments_),
        },
      },
    ],
  };
}

export function getToolResultTurnOpenAICompletion(
  toolContent: string,
  toolCallId: string
): {
  role: "tool";
  content: string;
  tool_call_id: string;
} {
  return {
    role: "tool",
    content: toolContent,
    tool_call_id: toolCallId,
  };
}
