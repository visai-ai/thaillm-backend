import logger from "@/config/logger";
import type { SSEStream } from "@/util/llmChatStream";

// ============================================================================
// Types
// ============================================================================

interface StreamBuffer {
  chatroomId: string;
  content: string;
  status: "streaming" | "done";
  subscribers: Set<SSEStream>;
  doneListeners: Set<() => void>;
  cleanupTimer: NodeJS.Timeout | null;
}

// ============================================================================
// State
// ============================================================================

const CLEANUP_TTL_MS = 60_000; // 1 minute after stream completes

const activeBuffers = new Map<string, StreamBuffer>();

// ============================================================================
// Public API
// ============================================================================

/**
 * Initializes a buffer for a chatroom. Call once when the LLM stream starts.
 */
export function initBuffer(chatroomId: string): void {
  const existing = activeBuffers.get(chatroomId);
  if (existing?.cleanupTimer) {
    clearTimeout(existing.cleanupTimer);
  }
  activeBuffers.set(chatroomId, {
    chatroomId,
    content: "",
    status: "streaming",
    subscribers: new Set(),
    doneListeners: new Set(),
    cleanupTimer: null,
  });
  logger.debug({ chatroomId }, "Stream buffer initialized");
}

/**
 * Appends a text chunk to the buffer and broadcasts it to all subscribers.
 */
export function broadcastChunk(chatroomId: string, chunk: string): void {
  const buffer = activeBuffers.get(chatroomId);
  if (!buffer) return;

  buffer.content += chunk;

  for (const subscriber of Array.from(buffer.subscribers)) {
    try {
      subscriber.writeSSE({ event: "message", data: chunk });
    } catch {
      buffer.subscribers.delete(subscriber);
    }
  }
}

/**
 * Marks the stream as done and starts the cleanup TTL.
 * Notifies all subscribers with [DONE] and resolves all waitForDone promises.
 */
export function markDone(chatroomId: string): void {
  const buffer = activeBuffers.get(chatroomId);
  if (!buffer) return;

  buffer.status = "done";

  for (const subscriber of Array.from(buffer.subscribers)) {
    try {
      subscriber.writeSSE({ event: "status", data: "[DONE]" });
    } catch {
      // ignore
    }
  }
  buffer.subscribers.clear();

  for (const listener of Array.from(buffer.doneListeners)) {
    listener();
  }
  buffer.doneListeners.clear();

  buffer.cleanupTimer = setTimeout(() => {
    activeBuffers.delete(chatroomId);
    logger.debug({ chatroomId }, "Stream buffer cleaned up after TTL");
  }, CLEANUP_TTL_MS);

  logger.debug({ chatroomId }, "Stream buffer marked done");
}

/**
 * Returns the current buffer and adds the stream as a subscriber for new chunks.
 * Returns null if no buffer exists for this chatroom.
 */
export function subscribe(
  chatroomId: string,
  stream: SSEStream,
): StreamBuffer | null {
  const buffer = activeBuffers.get(chatroomId);
  if (!buffer) return null;

  if (buffer.status === "streaming") {
    buffer.subscribers.add(stream);
  }

  return buffer;
}

/**
 * Removes a stream from the subscriber set (on client disconnect).
 */
export function unsubscribe(chatroomId: string, stream: SSEStream): void {
  const buffer = activeBuffers.get(chatroomId);
  if (!buffer) return;
  buffer.subscribers.delete(stream);
}

/**
 * Returns a promise that resolves when the stream finishes.
 * Resolves immediately if already done or no buffer exists.
 */
export function waitForDone(chatroomId: string): Promise<void> {
  const buffer = activeBuffers.get(chatroomId);
  if (!buffer || buffer.status === "done") return Promise.resolve();

  return new Promise<void>((resolve) => {
    buffer.doneListeners.add(resolve);
  });
}
