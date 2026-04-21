import appConfig from "@/config/appConfig";
import logger from "@/config/logger";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createOllama } from "ollama-ai-provider-v2";
import { createQwen } from "qwen-ai-provider";

// ============================================================================
// Raw fetch helpers for LLM chat/completions endpoint
// ============================================================================

export function llmApiUrl() {
  return `${appConfig.llmBaseURL}/chat/completions`;
}

export function llmHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    ...(appConfig.llmApiKey && {
      Authorization: `Bearer ${appConfig.llmApiKey}`,
      apikey: appConfig.llmApiKey,
      "x-api-key": appConfig.llmApiKey,
    }),
  };
}

export function llmFetchOptions(): { tls?: { rejectUnauthorized: boolean } } {
  return process.env.NODE_ENV !== "production"
    ? { tls: { rejectUnauthorized: false } }
    : {};
}

export function isOpenAIEndpoint() {
  return appConfig.llmBaseURL.includes("openai.com");
}

interface LLMCompletionOptions {
  messages: Array<{ role: string; content: string }>;
  model?: string;
  maxTokens?: number;
  temperature?: number;
}

/**
 * Non-streaming LLM completion. Returns the content string or null on failure.
 */
export async function llmComplete(options: LLMCompletionOptions): Promise<string | null> {
  const {
    messages,
    model = appConfig.llmModel,
    maxTokens = 1024,
    temperature = 0.7,
  } = options;

  try {
    logger.debug({ url: llmApiUrl(), model }, "llmComplete: calling LLM API");
    const response = await fetch(llmApiUrl(), {
      method: "POST",
      headers: llmHeaders(),
      body: JSON.stringify({
        messages,
        model,
        stream: false,
        ...(isOpenAIEndpoint()
          ? { max_completion_tokens: maxTokens }
          : { max_tokens: maxTokens }),
        temperature,
      }),
      ...llmFetchOptions(),
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.warn({ status: response.status, error: errorText }, "LLM completion request failed");
      return null;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === "string" ? content.trim() : null;
  } catch (error) {
    logger.error({ error }, "LLM completion failed");
    return null;
  }
}

// ============================================================================
// AI SDK clients
// ============================================================================

export const llmClient = (model: string) => {
  const client = createOpenAI({
    baseURL: appConfig.llmBaseURL,
    apiKey: appConfig.llmApiKey,
    headers: {
      'apikey': appConfig.llmApiKey, // custom header for iApp's endpoint
    },
    // compatibility: "strict"
    compatibility: "compatible",  // Use compatible mode for 3rd party providers
  });

  return client(model)
};

export const qwenClient = (model: string) => {
  const client = createQwen({
    baseURL: appConfig.llmBaseURL,
    apiKey: appConfig.llmApiKey,
  });

  return client(model)
}

export const ollamaClient = (model: string) => {
  const client = createOllama({
    baseURL: appConfig.llmBaseURL,
    // apiKey: appConfig.ollamaApiKey,
    // compatibility: "compatible",
  });

  return client(model)
}

export const createArenaLlmClient = (baseUrl: string, apiKey: string, model: string) => {
  const client = createOpenAI({
    baseURL: baseUrl,
    apiKey: apiKey,
    headers: {
      apikey: apiKey,
    },
    compatibility: "compatible",
    // Wrap fetch to throw on non-OK responses (e.g. 503 Service Unavailable).
    // Without this, streamText silently receives an empty body and never errors.
    // Throw on non-OK responses (e.g. 503). Without this, streamText
    // silently receives an empty body and never errors.
    fetch: (async (url: RequestInfo | URL, init?: RequestInit) => {
      const response = await globalThis.fetch(url, init);
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(`${response.status} ${response.statusText}${body ? `: ${body.slice(0, 200)}` : ""}`);
      }
      return response;
    }) as typeof globalThis.fetch,
  });
  return client(model);
};