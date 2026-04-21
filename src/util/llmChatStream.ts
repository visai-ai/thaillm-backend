import appConfig from "@/config/appConfig";
import logger from "@/config/logger";
import { llmApiUrl, llmHeaders, llmFetchOptions, isOpenAIEndpoint } from "@/lib/llm";
import { chatConversationRepository } from "@/repository/chatConversationRepository";
import { chatService } from "@/service/chatService";
import { getCategoryForTool, TOOL_TO_CATEGORY, tools } from "@/tools";
import { getFailMessage } from "@/tools/toolResultsProcessor";
// Import tool handlers to register them
import "@/tools/appointments";
import "@/tools/medicalReminder";
import "@/tools/preScreening";
import { extractCitationReferencesFromToolResult } from "@/util/citationReferences";
import { broadcastChunk, initBuffer, markDone } from "@/util/streamBuffer";
import fs from "fs";
import { jsonrepair } from "jsonrepair";
import nunjucks from "nunjucks";
import path from "path";
import { parse as parseYaml } from "yaml";
import { zodToJsonSchema } from "zod-to-json-schema";

// ============================================================================
// Types
// ============================================================================

export type SSEStream = {
  writeSSE: (data: { event: string; data: string }) => Promise<void>;
};

export type User = {
  id?: string;
  firstName?: string;
};

export type ConversationData = {
  role?: string;
  content?: string;
  actionType?: string;
  choices?: string[];
  options?: Array<{ label: string; value?: string }>;
  title?: string;
  category?: string;
  hasInput?: boolean;
  disabled?: boolean;
  metadata?: Record<string, any>;
};

type APIMessage = {
  role: "user" | "assistant" | "tool" | "system";
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
  tool_call_id?: string;
};

type APITool = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: string;
      properties?: Record<string, any>;
      required?: string[];
      additionalProperties?: boolean;
      title?: string;
    };
  };
};

export type CoreMessage = {
  role: "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
  tool_call_id?: string;
  responseToConversationId?: string;
  category?: string;
};

type StreamChunk = {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: {
      role?: string;
      content?: string;
      tool_calls?: Array<{
        index: number;
        id?: string;
        type?: "function";
        function?: {
          name?: string;
          arguments?: string;
        };
      }>;
    };
    finish_reason: string | null;
  }>;
};

type ToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

// ============================================================================
// Constants
// ============================================================================
const MAX_STEPS = 10;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

// ============================================================================
// JSON Validation & Repair
// ============================================================================

function validateAndRepairJsonArguments(
  argsStr: string | undefined | null
): string {
  if (!argsStr || !argsStr.trim()) {
    return "{}";
  }

  const trimmed = argsStr.trim();
  // Try to parse as-is first (if already valid JSON, no need to repair)
  try {
    JSON.parse(trimmed);
    return trimmed;
  } catch (e) {
    // If parsing fails, use jsonrepair to fix common issues
    try {
      const repaired = jsonrepair(trimmed);
      // Validate the repaired JSON
      JSON.parse(repaired);
      return repaired;
    } catch (e2) {
      logger.warn(
        { error: e2, original: trimmed.substring(0, 500) },
        "Invalid JSON arguments, returning empty object"
      );
      return "{}";
    }
  }
}

// ============================================================================
// Tool Conversion
// ============================================================================

function convertToolsToAPIFormat(toolsObj: typeof tools): APITool[] {
  return Object.entries(toolsObj).map(([name, tool]) => {
    const schema = tool.parameters as any;
    const jsonSchema = zodToJsonSchema(schema, {
      target: "openApi3",
      $refStrategy: "none",
    }) as any;

    // Extract required fields
    let required: string[] = [];
    if (jsonSchema.required && Array.isArray(jsonSchema.required)) {
      required = jsonSchema.required;
    } else if (jsonSchema.properties) {
      // Fallback: infer from properties
      required = Object.keys(jsonSchema.properties).filter((key) => {
        const prop = jsonSchema.properties[key];
        return !prop.default && prop.type !== "null";
      });
    }

    return {
      type: "function" as const,
      function: {
        name,
        description: tool.description || "",
        parameters: {
          type: "object",
          ...(jsonSchema.properties && { properties: jsonSchema.properties }),
          ...(required.length > 0 && { required }),
          additionalProperties: false,
        },
      },
    };
  });
}

// ============================================================================
// Message History Management
// ============================================================================

async function loadMessageHistory(
  chatroomId: string | undefined
): Promise<CoreMessage[]> {
  if (!chatroomId) {
    return [];
  }

  try {
    const conversations = await chatConversationRepository.findByChatroomId(
      chatroomId
    );

    return conversations
      .filter(
        (conv) =>
          (conv.role === "user" ||
            conv.role === "assistant" ||
            conv.role === "tool") &&
          // Exclude UI-only messages (e.g. prescreen-result with action buttons)
          !conv.actionType
      )
      .map((conv) => {
        const baseMessage: any = {
          role: conv.role,
          content: conv.content,
        };
        if (
          conv.role === "assistant" &&
          conv.toolCalls &&
          conv.toolCalls.length > 0
        ) {
          baseMessage.tool_calls = conv.toolCalls;
          // Set content to null if empty
          if (!conv.content || conv.content.trim() === "") {
            baseMessage.content = null;
          }
        }
        if (conv.toolCallId) {
          baseMessage.tool_call_id = conv.toolCallId;
        }
        return baseMessage;
      }) as CoreMessage[];
  } catch (error) {
    logger.error({ error, chatroomId }, "Error fetching chat history");
    return [];
  }
}

// Cache for template and tools to avoid re-reading files on every call
let cachedTemplate: string | null = null;
let cachedTools: any[] | null = null;
let cachedTemplatePath: string | null = null;
let cachedYamlPath: string | null = null;

const START_TURN_TOKEN = "<|im_start|>";
const END_TURN_TOKEN = "<|im_end|>";

/**
 * Renders the system prompt from template files
 * @param tools - Optional tools list or dict. If not provided, loads from YAML file
 * @param personality - Optional personality string
 * @param current_date - Optional current date string (YYYY-MM-DD). If not provided, uses current date
 * @param system_prompt - Optional system prompt string
 * @param use_app_system_prompt - Whether to use app system prompt (default: true)
 * @returns The rendered system prompt content
 * @throws Error if template or YAML file cannot be loaded or rendered
 */
function renderSystemPrompt(
  tools?: any[] | Record<string, any> | null,
  personality?: string | null,
  current_date?: string | null,
  system_prompt?: string | null,
  use_app_system_prompt: boolean = true
): string {
  // Get current date in YYYY-MM-DD format if not provided
  const current_date_value =
    current_date ??
    (() => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(now.getDate()).padStart(2, "0")}`;
    })();

  // Load template file (with caching)
  const templatePath = path.join(
    __dirname,
    "prompting/qwen/chat_templates.jinja"
  );

  if (!cachedTemplate || cachedTemplatePath !== templatePath) {
    if (!fs.existsSync(templatePath)) {
      throw new Error(`Template file not found: ${templatePath}`);
    }
    cachedTemplate = fs.readFileSync(templatePath, "utf-8");
    cachedTemplatePath = templatePath;
  }
  const templateContent = cachedTemplate;

  // Load tools from YAML file if not provided (with caching)
  let toolsToUse: any[] | null = null;
  if (tools !== undefined && tools !== null) {
    // Convert tools to list if it's a dict
    if (Array.isArray(tools)) {
      toolsToUse = tools;
    } else if (typeof tools === "object") {
      toolsToUse = Object.values(tools);
    } else {
      toolsToUse = null;
    }
  } else {
    // Load from YAML file
    const yamlPath = path.join(__dirname, "prompting/tool_calling_prompt.yaml");

    if (!cachedTools || cachedYamlPath !== yamlPath) {
      if (!fs.existsSync(yamlPath)) {
        throw new Error(`YAML file not found: ${yamlPath}`);
      }
      const yamlContent = fs.readFileSync(yamlPath, "utf-8");
      const yamlData = parseYaml(yamlContent);
      cachedTools = (yamlData.tools || []) as any[];
      cachedYamlPath = yamlPath;
    }
    toolsToUse = cachedTools!;
  }

  // Preprocess tools to ensure all fields exist (for nunjucks compatibility with Jinja2 template)
  const processedTools =
    toolsToUse?.map((tool: any) => ({
      name: tool.name,
      description: tool.description,
      when_to_use: tool.when_to_use ?? null,
      when_not_to_use: tool.when_not_to_use ?? null,
      parameters: tool.parameters ?? null,
    })) ?? null;

  // Replace Jinja2 ternary syntax with nunjucks-compatible syntax
  // Convert "value if value is defined else none" to just "value" since we preprocess to include all fields
  // Pattern matches: "tool.when_to_use if tool.when_to_use is defined else none"
  let processedTemplate = templateContent.replace(
    /([\w.]+) if \1 is defined else none/g,
    "$1"
  );

  // Configure nunjucks to match Jinja2 behavior (trim_blocks, lstrip_blocks)
  const env = new nunjucks.Environment(null, {
    autoescape: false,
    trimBlocks: true,
    lstripBlocks: true,
  });

  // Add tojson filter to match Jinja2's tojson filter
  env.addFilter("tojson", (value: any) => {
    return JSON.stringify(value);
  });

  // Render template with variables (matching Python render_messages logic)
  const rendered = env.renderString(processedTemplate, {
    current_date: current_date_value,
    personality: personality ?? null,
    tools: processedTools,
    messages: [],
    system_prompt: system_prompt ?? null,
    use_app_system_prompt: use_app_system_prompt,
    add_generation_prompt: false,
  });

  if (!rendered || rendered.trim().length === 0) {
    throw new Error("Rendered system prompt is empty");
  }

  // Remove START_TURN_TOKEN and END_TURN_TOKEN
  let system_prompt_result = rendered.replace(`${START_TURN_TOKEN}system`, "");
  system_prompt_result = system_prompt_result.replace(END_TURN_TOKEN, "");

  return system_prompt_result.trim();
}

function convertCoreMessageToAPIMessage(msg: CoreMessage): APIMessage {
  const apiMsg: APIMessage = {
    role: msg.role as "user" | "assistant" | "tool",
    content: msg.content,
  };
  if (msg.role === "assistant" && msg.tool_calls) {
    apiMsg.tool_calls = msg.tool_calls;
    // Set content to null if empty for assistant messages with tool_calls
    if (
      !msg.content ||
      (typeof msg.content === "string" && msg.content.trim() === "")
    ) {
      apiMsg.content = null;
    }
  }

  // Always set tool_call_id for tool messages if it exists
  if (msg.role === "tool") {
    if (msg.tool_call_id) {
      apiMsg.tool_call_id = msg.tool_call_id;
    }
  }
  return apiMsg;
}

function prepareMessages(
  historyMessages: CoreMessage[],
  prompt: string,
  pendingMessages: CoreMessage[] = []
): APIMessage[] {
  const SYSTEM_PROMPT: APIMessage = {
    role: "system",
    content: renderSystemPrompt(),
  };

  const lastMessage = historyMessages[historyMessages.length - 1];
  // When prompt is empty (e.g. continuing after tool response), do not add a user message
  const shouldAddPrompt =
    prompt != null &&
    prompt !== "" &&
    (!lastMessage || lastMessage.content !== prompt);

  const messagesWithHistory: CoreMessage[] = shouldAddPrompt
    ? [...historyMessages, { role: "user", content: prompt }]
    : historyMessages;

  const userAssistantMessages = messagesWithHistory.map(
    convertCoreMessageToAPIMessage
  );

  // Convert pending messages to API format and append after prompt
  const pendingApiMessages = pendingMessages.map(
    convertCoreMessageToAPIMessage
  );

  const allMessages = [
    SYSTEM_PROMPT,
    ...userAssistantMessages,
    ...pendingApiMessages,
  ];

  return sanitizeToolCallMessages(allMessages);
}

// OpenAI rejects requests where an assistant message with tool_calls
// has no matching tool response. Strip orphaned pairs from history.
function sanitizeToolCallMessages(messages: APIMessage[]): APIMessage[] {
  const toolResponseIds = new Set(
    messages
      .filter((m) => m.role === "tool" && m.tool_call_id)
      .map((m) => m.tool_call_id!)
  );

  // Collect IDs of tool_calls that survive (have all responses)
  const validToolCallIds = new Set<string>();
  const result: APIMessage[] = [];

  for (const msg of messages) {
    if (msg.role === "assistant" && msg.tool_calls?.length) {
      const allResponded = msg.tool_calls.every((tc) =>
        toolResponseIds.has(tc.id)
      );
      if (!allResponded) {
        logger.warn(
          { missingIds: msg.tool_calls.filter((tc) => !toolResponseIds.has(tc.id)).map((tc) => tc.id) },
          "Stripping assistant message with orphaned tool_calls from history"
        );
        continue;
      }
      msg.tool_calls.forEach((tc) => validToolCallIds.add(tc.id));
    }
    result.push(msg);
  }

  // Strip tool responses whose assistant message was removed
  return result.filter(
    (msg) => msg.role !== "tool" || !msg.tool_call_id || validToolCallIds.has(msg.tool_call_id)
  );
}

// ============================================================================
// API Stream Handling
// ============================================================================

function cleanMessageForAPI(msg: APIMessage): any {
  const cleaned: any = {
    role: msg.role,
  };

  if (msg.role === "tool") {
    cleaned.content = msg.content || "";
    if (msg.tool_call_id) {
      cleaned.tool_call_id = msg.tool_call_id;
    }
  } else if (
    msg.role === "assistant" &&
    msg.tool_calls &&
    msg.tool_calls.length > 0
  ) {
    cleaned.content = msg.content || null;
    cleaned.tool_calls = msg.tool_calls.map((tc) => ({
      id: tc.id,
      type: tc.type,
      function: {
        name: tc.function.name,
        arguments: validateAndRepairJsonArguments(tc.function.arguments),
      },
    }));
  } else {
    cleaned.content = msg.content || "";
  }

  return cleaned;
}

async function* callChatAPIStream(
  messages: APIMessage[],
  apiTools: APITool[],
  model: string = appConfig.llmModel
): AsyncGenerator<StreamChunk, void, unknown> {
  const isOpenAI = isOpenAIEndpoint();
  const cleanedMessages = messages.map(cleanMessageForAPI);

  const requestBody = {
    messages: cleanedMessages,
    model,
    temperature: 0.4,
    stream: true,
    ...(isOpenAI
      ? {
          tools:
            appConfig.llmEnableTools && apiTools.length > 0
              ? apiTools
              : undefined,
        }
      : {
          random_seed: 42,
          chat_template_kwargs: { enable_thinking: false },
        }),
  };

  logger.debug({ requestBody }, "LLM API request body");

  const response = await fetch(llmApiUrl(), {
    method: "POST",
    headers: llmHeaders(),
    body: JSON.stringify(requestBody),
    ...llmFetchOptions(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    logger.error(
      { status: response.status, statusText: response.statusText, errorText },
      "LLM API request failed"
    );
    throw new Error(
      `API request failed: ${response.status} ${response.statusText} - ${errorText}`
    );
  }

  if (!response.body) {
    throw new Error("Response body is null");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullResponseBody = ""; // Accumulate full response for logging

  try {
    while (true) {
      const readResult = await reader.read();
      if (readResult.done) break;

      const { value } = readResult;
      if (!value) continue;

      const decoded = decoder.decode(value, { stream: true });
      buffer += decoded;
      fullResponseBody += decoded; // Accumulate for logging

      const lines = buffer.split("\n");
      buffer = lines.pop() || ""; // Keep incomplete line in buffer

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine || trimmedLine === "data: [DONE]") {
          continue;
        }

        if (trimmedLine.startsWith("data: ")) {
          try {
            const jsonStr = trimmedLine.slice(6); // Remove "data: " prefix
            const chunk: StreamChunk = JSON.parse(jsonStr);
            yield chunk;
          } catch (e) {
            logger.debug(
              { error: e, line: trimmedLine },
              "Failed to parse stream chunk"
            );
          }
        }
      }
    }

    // Process any remaining buffer
    if (buffer.trim()) {
      const trimmedLine = buffer.trim();
      if (trimmedLine.startsWith("data: ") && trimmedLine !== "data: [DONE]") {
        try {
          const jsonStr = trimmedLine.slice(6);
          const chunk: StreamChunk = JSON.parse(jsonStr);
          yield chunk;
        } catch (e) {
          logger.debug({ error: e }, "Failed to parse final stream chunk");
        }
      }
    }

    // Log full response body after streaming completes
    // console.log("API Response Body (full):", fullResponseBody);
  } finally {
    reader.releaseLock();
  }
}

async function getStreamWithRetry(
  messages: APIMessage[],
  apiTools: APITool[],
  model: string
): Promise<AsyncGenerator<StreamChunk, void, unknown>> {
  let retries = 0;
  while (retries < MAX_RETRIES) {
    try {
      return callChatAPIStream(messages, apiTools, model);
    } catch (error) {
      retries++;
      if (retries >= MAX_RETRIES) {
        throw error;
      }
      logger.warn(
        { error, retries, maxRetries: MAX_RETRIES },
        "LLM API call failed, retrying"
      );
      await new Promise((resolve) =>
        setTimeout(resolve, RETRY_DELAY_MS * retries)
      );
    }
  }
  throw new Error("Failed to get API stream after retries");
}

// ============================================================================
// Tool Execution
// ============================================================================

async function executeToolCall(
  toolName: string,
  args: any,
  userContext?: { userId?: string },
  streamContext?: {
    stream?: SSEStream;
    saveAndSendConversation?: (
      conversationData: ConversationData,
      conversationId?: string
    ) => Promise<void>;
    toolCallId?: string; // The LLM tool call ID (e.g. "call_xxx")
    chatroomId?: string;
    responseToConversationId?: string;
    userMessage?: string;
  }
): Promise<string> {
  const tool = tools[toolName as keyof typeof tools];
  if (!tool) {
    logger.error({ toolName }, "Tool not found");
    return JSON.stringify(getFailMessage());
  }

  try {
    const context: any = {
      ...userContext,
      stream: streamContext?.stream,
      saveAndSendConversation: streamContext?.saveAndSendConversation,
      toolCallId: streamContext?.toolCallId,
      chatroomId: streamContext?.chatroomId,
      responseToConversationId: streamContext?.responseToConversationId,
      userMessage: streamContext?.userMessage,
    };
    const result = await (tool.execute as any)(args, context);
    return typeof result === "string" ? result : JSON.stringify(result);
  } catch (error) {
    logger.error(
      {
        toolName,
        error: error instanceof Error ? error.message : String(error),
      },
      "Tool execution failed"
    );
    return JSON.stringify(getFailMessage());
  }
}

// ============================================================================
// Tool Call Parsing from Text Content
// ============================================================================

/**
 * Parses tool calls from text content that may contain <tool_call> tags
 * Returns the cleaned content and extracted tool calls
 * Handles both complete and potentially incomplete tool calls in streaming scenarios
 */
function parseToolCallsFromContent(content: string): {
  cleanedContent: string;
  toolCalls: ToolCall[];
} {
  const toolCalls: ToolCall[] = [];
  let cleanedContent = content;

  // Pattern to match <tool_call> { ... } </tool_call>
  // Using non-greedy match to handle multiple tool calls
  const toolCallPattern = /<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/g;
  let match;
  const matches: Array<{ fullMatch: string; jsonStr: string }> = [];

  // Collect all matches first
  while ((match = toolCallPattern.exec(content)) !== null) {
    matches.push({
      fullMatch: match[0],
      jsonStr: match[1],
    });
  }

  // Parse each tool call
  for (const { fullMatch, jsonStr } of matches) {
    try {
      const toolCallData = JSON.parse(jsonStr);
      if (toolCallData.name) {
        toolCalls.push({
          id: `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          type: "function",
          function: {
            name: toolCallData.name,
            arguments: JSON.stringify(toolCallData.arguments || {}),
          },
        });
      }
    } catch (e) {
      logger.debug(
        { error: e, content: jsonStr },
        "Failed to parse tool call from content"
      );
      // If JSON parsing fails, still remove the tag to clean the content
    }
  }

  // Remove all tool_call tags from content (including malformed ones)
  // First remove complete matches
  cleanedContent = cleanedContent.replace(toolCallPattern, "");

  // Also remove any incomplete tool_call tags that might be at the end
  // This handles cases where streaming is incomplete
  cleanedContent = cleanedContent.replace(/<tool_call>[\s\S]*$/g, "");

  return { cleanedContent, toolCalls };
}

// ============================================================================
// Stream Processing
// ============================================================================

type StreamProcessingResult = {
  content: string;
  toolCalls: ToolCall[];
};

async function processStreamChunks(
  streamGenerator: AsyncGenerator<StreamChunk, void, unknown>,
  stream: SSEStream,
  chatroomId?: string
): Promise<StreamProcessingResult> {
  let streamedContent = "";
  let lastSentCleanLength = 0; // Track how much clean content we've already sent
  let lastParsedLength = 0; // Track how much content we've already parsed for tool calls
  const parsedToolCalls: ToolCall[] = []; // Accumulate parsed tool calls from content
  const toolCallsMap = new Map<
    number,
    {
      id?: string;
      type: "function";
      function: {
        name: string;
        arguments: string;
      };
    }
  >();
  const sentToolCallIds = new Set<string>(); // Track which tool calls we've already sent

  for await (const chunk of streamGenerator) {
    const choice = chunk.choices?.[0];
    if (!choice) continue;

    const delta = choice.delta;
    // console.log("delta", JSON.stringify(delta, null, 2));
    if (delta.content) {
      streamedContent += delta.content;

      // Check if we have a potential incomplete tool call
      // If streamedContent contains <tool_call> but not </tool_call>, buffer it
      const hasIncompleteToolCall =
        streamedContent.includes("<tool_call>") &&
        !streamedContent.includes("</tool_call>");

      // Only process and send if we don't have an incomplete tool call
      if (!hasIncompleteToolCall) {
        // Parse only the new content (after lastParsedLength) to avoid duplicates
        const newContent = streamedContent.slice(lastParsedLength);
        const {
          cleanedContent: newCleanedContent,
          toolCalls: newParsedToolCalls,
        } = parseToolCallsFromContent(newContent);

        // Send tool_call events
        for (const newToolCall of newParsedToolCalls) {
          if (!sentToolCallIds.has(newToolCall.id)) {
            try {
              const toolCallData = {
                id: newToolCall.id,
                name: newToolCall.function.name,
                arguments: JSON.parse(newToolCall.function.arguments),
              };
              await stream.writeSSE({
                event: "tool_call",
                data: JSON.stringify(toolCallData),
              });
              sentToolCallIds.add(newToolCall.id);
            } catch (e) {
              logger.debug({ error: e }, "Failed to send tool_call event");
            }
          }
        }

        // Accumulate only the new parsed tool calls
        parsedToolCalls.push(...newParsedToolCalls);

        // If we didn't detect tool calls, send the new clean content
        if (newParsedToolCalls.length === 0) {
          lastParsedLength = streamedContent.length;

          const encodedDelta = newCleanedContent.replace(/\n/g, "\\n");
          await stream.writeSSE({ event: "message", data: encodedDelta });
          if (chatroomId) broadcastChunk(chatroomId, encodedDelta);
          lastSentCleanLength += newCleanedContent.length;
        }
      }
    }

    if (delta.tool_calls) {
      for (const toolCallDelta of delta.tool_calls) {
        const index = toolCallDelta.index;
        const isNewToolCall = !toolCallsMap.has(index);

        if (isNewToolCall) {
          toolCallsMap.set(index, {
            id: toolCallDelta.id,
            type: "function",
            function: {
              name: toolCallDelta.function?.name || "",
              arguments: toolCallDelta.function?.arguments || "",
            },
          });
        } else {
          const existing = toolCallsMap.get(index)!;
          if (toolCallDelta.id) existing.id = toolCallDelta.id;
          if (toolCallDelta.function?.name)
            existing.function.name = toolCallDelta.function.name;
          if (toolCallDelta.function?.arguments)
            existing.function.arguments += toolCallDelta.function.arguments;
        }

        // Send tool_call event immediately when we detect a complete tool call
        // Check if we have both id and name (indicating it's complete enough to send)
        const currentToolCall = toolCallsMap.get(index)!;
        if (
          isNewToolCall &&
          currentToolCall.id &&
          currentToolCall.function.name &&
          !sentToolCallIds.has(currentToolCall.id)
        ) {
          try {
            const validatedArgs = validateAndRepairJsonArguments(
              currentToolCall.function.arguments
            );
            const toolCallData = {
              id: currentToolCall.id,
              name: currentToolCall.function.name,
              arguments: JSON.parse(validatedArgs),
            };
            await stream.writeSSE({
              event: "tool_call",
              data: JSON.stringify(toolCallData),
            });
            sentToolCallIds.add(currentToolCall.id);
          } catch (e) {
            // Tool call might not be complete yet, will be sent later
            // Arguments might be incomplete, so we'll try again when complete
          }
        }
      }
    }
  }

  // Get final cleaned content for return value
  const { cleanedContent } = parseToolCallsFromContent(streamedContent);

  // Use only the parsed tool calls (we've been accumulating incrementally)
  const allParsedToolCalls = parsedToolCalls;

  // Combine tool calls from structured format and parsed from content
  const structuredToolCalls = Array.from(toolCallsMap.values())
    .filter((tc) => tc.id && tc.function.name)
    .map((tc) => {
      const validatedArgs = validateAndRepairJsonArguments(
        tc.function.arguments
      );
      return {
        id: tc.id!,
        type: tc.type,
        function: {
          name: tc.function.name,
          arguments: validatedArgs,
        },
      };
    });

  // Merge both sources of tool calls
  // Deduplicate by name and arguments to avoid processing the same tool call twice
  const allToolCallsMap = new Map<string, ToolCall>();

  [...structuredToolCalls, ...allParsedToolCalls].forEach((tc) => {
    const key = `${tc.function.name}_${tc.function.arguments}`;
    if (!allToolCallsMap.has(key)) {
      allToolCallsMap.set(key, tc);
    }
  });

  const allToolCalls = Array.from(allToolCallsMap.values());

  if (allParsedToolCalls.length > 0) {
    logger.debug(
      {
        count: allParsedToolCalls.length,
        tools: allParsedToolCalls.map((tc) => tc.function.name),
      },
      "Parsed tool calls from content"
    );
  }

  return {
    content: cleanedContent,
    toolCalls: allToolCalls,
  };
}

// ============================================================================
// Tool Call Processing
// ============================================================================

async function processToolCalls(
  toolCalls: ToolCall[],
  user: User | undefined,
  chatroomId: string | undefined,
  stream: SSEStream,
  saveAndSendConversation?: (
    conversationData: ConversationData,
    conversationId?: string
  ) => Promise<void>,
  userConversationId?: string,
  userMessage?: string
): Promise<{ toolMessages: APIMessage[]; hasPending: boolean }> {
  const toolMessages: APIMessage[] = [];
  let hasPending = false;

  for (const toolCall of toolCalls) {
    try {
      const toolName = toolCall.function.name;
      let toolArgs: any = {};

      try {
        const validatedArgsStr = validateAndRepairJsonArguments(
          toolCall.function.arguments
        );
        toolArgs = JSON.parse(validatedArgsStr);
      } catch (e) {
        logger.debug(
          { error: e, arguments: toolCall.function.arguments },
          "Failed to parse tool arguments"
        );
        toolArgs = {};
      }

      // For search_medical_facts, resolve the query with fallback and send debug info
      const resolvedArgs =
        toolName === "search_medical_facts"
          ? {
              ...toolArgs,
              query: toolArgs.query || userMessage || "",
              _fallback: !toolArgs.query && userMessage ? true : undefined,
            }
          : toolArgs;

      // Send tool_call_debug event with resolved args
      try {
        await stream.writeSSE({
          event: "tool_call_debug",
          data: JSON.stringify({
            id: toolCall.id,
            name: toolName,
            arguments: resolvedArgs,
          }),
        });
      } catch (e) {
        logger.debug({ error: e }, "Failed to send tool_call_debug event");
      }

      const toolResult = await executeToolCall(
        toolName,
        toolArgs,
        user ? { userId: user.id } : undefined,
        {
          stream,
          saveAndSendConversation,
          toolCallId: toolCall.id,
          chatroomId,
          responseToConversationId: userConversationId,
          userMessage,
        }
      );

      // Check if tool result indicates pending (waiting for frontend)
      let isPending = false;
      try {
        const parsedResult = JSON.parse(toolResult);
        if (parsedResult.pending === true && parsedResult.id) {
          isPending = true;
        }
      } catch (e) {
        // Not JSON or doesn't have pending flag, continue normally
      }

      if (isPending) {
        // Tool is pending frontend response - don't complete yet
        // The tool already created the pending record and sent tool_wait event
        // Send tool_result event
        try {
          await stream.writeSSE({
            event: "tool_result",
            data: JSON.stringify({
              id: toolCall.id,
              name: toolName,
            }),
          });
        } catch (e) {
          logger.debug({ error: e }, "Failed to send tool_result event");
        }
        // Don't add to toolMessages or save to database yet
        // This will be done when frontend responds
        hasPending = true;
        continue; // Skip to next tool call
      }

      // Send tool_result event
      // For search_medical_facts, include citationReferences (citation number -> { url, title }) so the frontend can render clickable links
      let toolResultPayload: {
        id: string;
        name: string;
        citationReferences?: Record<number, { url: string; title?: string }>;
      } = {
        id: toolCall.id,
        name: toolName,
      };
      if (toolName === "search_medical_facts") {
        const citationRefs =
          extractCitationReferencesFromToolResult(toolResult);
        if (citationRefs) {
          toolResultPayload.citationReferences = citationRefs;
        }
      }
      try {
        await stream.writeSSE({
          event: "tool_result",
          data: JSON.stringify(toolResultPayload),
        });
      } catch (e) {
        logger.debug({ error: e }, "Failed to send tool_result event");
      }

      const toolCategory = getCategoryForTool(toolName);
      const toolMessage: APIMessage = {
        role: "tool",
        content: toolResult,
        tool_call_id: toolCall.id,
        ...(toolCategory && { category: toolCategory }),
      };
      toolMessages.push(toolMessage);

      if (chatroomId) {
        try {
          await chatService.upsertConversation({
            chatroomId,
            role: "tool",
            content: compactJson(toolResult),
            toolCallId: toolCall.id,
            responseToConversationId: userConversationId,
            ...(toolCategory && { category: toolCategory }),
          });
        } catch (error) {
          logger.error(
            { error, chatroomId, toolCallId: toolCall.id },
            "Failed to save tool result to database"
          );
          // Continue processing other tool calls even if one fails
        }
      }
    } catch (error) {
      logger.error(
        { error, toolName: toolCall.function.name, toolCallId: toolCall.id },
        "Error processing tool call, skipping..."
      );
      // Continue with next tool call
      continue;
    }
  }

  return { toolMessages, hasPending };
}

async function saveAssistantMessage(
  content: string,
  toolCalls: ToolCall[],
  chatroomId: string | undefined,
  userConversationId?: string
): Promise<void> {
  if (toolCalls.length > 0 && chatroomId) {
    try {
      const lastTool = toolCalls[toolCalls.length - 1];
      const category = getCategoryForTool(lastTool?.function?.name ?? "");
      await chatService.upsertConversation({
        chatroomId,
        role: "assistant",
        content: content || "",
        toolCalls: toolCalls,
        responseToConversationId: userConversationId,
        ...(category && { category }),
      });
    } catch (error) {
      logger.error(
        { error, chatroomId },
        "Failed to save assistant message with tool_calls"
      );
    }
  }
}

// ============================================================================
// Main Handler
// ============================================================================

/**
 * Compacts JSON string (removes \n and indentation). Returns original if not valid JSON.
 */
function compactJson(content: string): string {
  if (!content || typeof content !== "string") return content;
  try {
    const parsed = JSON.parse(content);
    return JSON.stringify(parsed);
  } catch {
    return content;
  }
}

/**
 * Saves pending messages to the database for conversation continuity
 */
async function savePendingMessages(
  pendingMessages: CoreMessage[],
  chatroomId: string
): Promise<void> {
  for (const msg of pendingMessages) {
    const raw = msg.content || "";
    const content = msg.role === "tool" ? compactJson(raw) : raw;
    await chatService.upsertConversation({
      chatroomId,
      role: msg.role,
      content,
      toolCalls: msg.tool_calls,
      toolCallId: msg.tool_call_id,
      responseToConversationId: msg.responseToConversationId,
      category: msg.category,
    });
  }
}

/**
 * Executes one step of the LLM conversation loop
 * Returns the result of processing the LLM response
 */
async function executeLLMStep(
  currentMessages: APIMessage[],
  apiTools: APITool[],
  stream: SSEStream,
  chatroomId: string | undefined,
  user: User | undefined,
  saveAndSendConversation: (
    conversationData: ConversationData,
    conversationId?: string
  ) => Promise<void>,
  userConversationId: string | undefined,
  userMessage?: string
): Promise<{
  assistantMessage: APIMessage;
  content: string;
  toolMessages: APIMessage[];
  shouldStop: boolean;
  hasPending: boolean;
}> {
  try {
    // Get LLM response stream
    const streamGenerator = await getStreamWithRetry(
      currentMessages,
      apiTools,
      appConfig.llmModel
    );

    // Process stream and collect content/tool calls
    const { content, toolCalls } = await processStreamChunks(
      streamGenerator,
      stream,
      chatroomId
    );

    // Build assistant message
    const assistantMessage: APIMessage = {
      role: "assistant",
      content: content || null,
      tool_calls: toolCalls,
    };

    // Save assistant message with tool calls to database
    try {
      await saveAssistantMessage(
        content,
        toolCalls,
        chatroomId,
        userConversationId
      );
    } catch (error) {
      logger.error(
        { error, chatroomId },
        "Failed to save assistant message, continuing..."
      );
      // Continue even if save fails
    }

    // No tool calls means conversation is complete
    if (toolCalls.length === 0) {
      return {
        assistantMessage,
        content,
        toolMessages: [],
        shouldStop: true,
        hasPending: false,
      };
    }

    // Process tool calls
    const { toolMessages, hasPending } = await processToolCalls(
      toolCalls,
      user,
      chatroomId,
      stream,
      saveAndSendConversation,
      userConversationId,
      userMessage
    );

    return {
      assistantMessage,
      content,
      toolMessages,
      shouldStop: hasPending, // Stop if waiting for frontend
      hasPending,
    };
  } catch (error) {
    logger.error({ error, chatroomId }, "Error in executeLLMStep");
    throw error;
  }
}

/**
 * Sends an error event to the SSE stream
 */
async function sendStreamError(
  stream: SSEStream,
  error: unknown
): Promise<void> {
  const errorMessage =
    error instanceof Error ? error.message : "An unknown error occurred";

  await stream.writeSSE({
    event: "error",
    data: JSON.stringify({ error: errorMessage }),
  });
}

/**
 * Main LLM chat stream handler
 *
 * Manages the conversation loop between user prompts, LLM responses, and tool calls.
 * The loop continues until either:
 * - LLM responds without tool calls (conversation complete)
 * - A tool call requires frontend input (pending state)
 * - Maximum steps reached
 */
export async function handleLLMChatStream(
  stream: SSEStream,
  prompt: string,
  chatroomId: string | undefined,
  user: User | undefined,
  saveAndSendConversation: (
    conversationData: ConversationData,
    conversationId?: string
  ) => Promise<void>,
  pendingMessages: CoreMessage[] = [],
  userConversationId?: string,
  responseCategory?: string
): Promise<void> {
  // Initialize stream buffer for reconnection support
  if (chatroomId) initBuffer(chatroomId);

  try {
    // Step 1: Load conversation history
    const historyMessages = await loadMessageHistory(chatroomId);

    // Step 2: Persist pending messages (for conversation resumption)
    if (pendingMessages.length > 0 && chatroomId) {
      try {
        await savePendingMessages(pendingMessages, chatroomId);
      } catch (error) {
        logger.error({ error, chatroomId }, "Failed to save pending messages");
      }
    }

    // Step 3: Build initial message array
    const apiMessages = prepareMessages(
      historyMessages,
      prompt,
      pendingMessages
    );
    const apiTools = convertToolsToAPIFormat(tools);

    let fullContent = "";
    let isPendingFrontend = false;
    // Seed from pending messages so hardcoded tool calls (e.g. emergency
    // contacts) propagate their category to the final assistant message.
    let lastCategoryToolName: string | undefined;
    for (const pm of pendingMessages) {
      for (const tc of pm.tool_calls ?? []) {
        const name = tc.function?.name;
        if (name && name in TOOL_TO_CATEGORY) lastCategoryToolName = name;
      }
    }
    const currentMessages = [...apiMessages];

    // Step 4: Conversation loop
    for (let step = 1; step <= MAX_STEPS; step++) {
      logger.debug({ step, chatroomId }, "Executing LLM conversation step");

      const result = await executeLLMStep(
        currentMessages,
        apiTools,
        stream,
        chatroomId,
        user,
        saveAndSendConversation,
        userConversationId,
        prompt
      );

      for (const tc of result.assistantMessage.tool_calls ?? []) {
        const name = tc.function?.name;
        if (name && name in TOOL_TO_CATEGORY) lastCategoryToolName = name;
      }

      // Add assistant message to conversation
      currentMessages.push(result.assistantMessage);
      fullContent += result.content;

      // Add tool responses to conversation
      if (result.toolMessages.length > 0) {
        currentMessages.push(...result.toolMessages);
      }

      // Send debug info with LLM response included
      if (appConfig.appEnv === "development") {
        const debugMessages = currentMessages.map(cleanMessageForAPI);
        await stream.writeSSE({
          event: "debug",
          data: JSON.stringify({ step, messages: debugMessages }),
        });
      }

      // Check if we should stop the loop
      if (result.shouldStop) {
        if (result.hasPending) {
          isPendingFrontend = true;
          logger.debug(
            { chatroomId },
            "Tool call pending frontend response, pausing conversation"
          );
        }
        break;
      }
    }

    // Log all LLM responses from the conversation
    const llmResponses: Array<{
      role: string;
      content?: string | null;
      toolCalls?: Array<{ name: string; arguments: string }>;
      toolCallId?: string;
      toolResult?: any;
    }> = [];

    for (const msg of currentMessages) {
      if (msg.role === "assistant") {
        const entry: (typeof llmResponses)[number] = {
          role: "assistant",
          content: msg.content,
        };
        if (msg.tool_calls && msg.tool_calls.length > 0) {
          entry.toolCalls = msg.tool_calls.map((tc) => ({
            name: tc.function.name,
            arguments: tc.function.arguments,
          }));
        }
        llmResponses.push(entry);
      } else if (msg.role === "tool") {
        let toolResult: any = msg.content;
        try {
          toolResult = JSON.parse(msg.content || "");
        } catch {
          // keep as string
        }
        llmResponses.push({
          role: "tool",
          toolCallId: msg.tool_call_id,
          toolResult,
        });
      }
    }

    // Step 5: Save final conversation (skip if waiting for frontend)
    if (!isPendingFrontend) {
      const finalCategory =
        getCategoryForTool(lastCategoryToolName ?? "") || responseCategory;
      await saveAndSendConversation(
        {
          role: "assistant",
          content: fullContent,
          ...(finalCategory && { category: finalCategory }),
        },
        undefined
      );
    }
  } catch (error) {
    logger.error({ error, chatroomId }, "Error processing LLM chat stream");
    await sendStreamError(stream, error);
  } finally {
    // Mark stream buffer done so reconnecting clients get [DONE]
    if (chatroomId) markDone(chatroomId);
  }
}
