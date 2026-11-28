import type { CoopChatMessage } from './multiplayerTypes';

export const MAX_COOP_CHAT_LENGTH = 160;
export const MAX_COOP_CHAT_HISTORY = 50;

/**
 * Sanitizes a raw Co-op chat message: strips non-printable control characters,
 * normalizes whitespace, trims edges, and caps length to MAX_COOP_CHAT_LENGTH.
 */
export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    // Strip ASCII control characters (including CR/LF/TAB) except standard spaces
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_COOP_CHAT_LENGTH);
  return cleaned;
}

/**
 * Idempotently appends a chat message to history, deduplicating by message id
 * and capping the history to the latest `maxMessages` entries.
 */
export function appendChatMessageIdempotent(
  history: CoopChatMessage[],
  incoming: CoopChatMessage,
  maxMessages = MAX_COOP_CHAT_HISTORY
): CoopChatMessage[] {
  if (!incoming || !incoming.id) return history;
  if (history.some((m) => m.id === incoming.id)) {
    return history;
  }
  const next = [...history, incoming];
  if (next.length > maxMessages) {
    return next.slice(next.length - maxMessages);
  }
  return next;
}

/**
 * Idempotently merges a batch of server/host chat history messages with any
 * existing local messages, preserving chronological order and deduplicating by id.
 */
export function mergeChatHistory(
  existing: CoopChatMessage[],
  incoming: CoopChatMessage[],
  maxMessages = MAX_COOP_CHAT_HISTORY
): CoopChatMessage[] {
  if (!Array.isArray(incoming) || incoming.length === 0) return existing;
  const byId = new Map<string, CoopChatMessage>();
  for (const m of existing) {
    if (m && m.id) byId.set(m.id, m);
  }
  for (const m of incoming) {
    if (m && m.id && !byId.has(m.id)) {
      byId.set(m.id, m);
    }
  }
  const merged = Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
  if (merged.length > maxMessages) {
    return merged.slice(merged.length - maxMessages);
  }
  return merged;
}

export interface KeyEventLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  target?: {
    tagName?: string;
    isContentEditable?: boolean;
  } | null;
}

/**
 * Returns true when a keyboard event should open Roblox-style `/` Co-op chat.
 * Ignores modifier combos, key repeats, and events originating inside inputs.
 */
export function shouldOpenChatOnKey(e: KeyEventLike): boolean {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false;
  const isSlash = e.key === '/' || e.code === 'Slash';
  if (!isSlash) return false;
  const target = e.target;
  if (target) {
    const tag = (target.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      return false;
    }
  }
  return true;
}
