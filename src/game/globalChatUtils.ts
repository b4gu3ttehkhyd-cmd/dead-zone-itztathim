import { sanitizePlayerTitles, type PlayerProfileData, type PlayerTitleId } from './config.ts';

export const MAX_GLOBAL_CHAT_LENGTH = 160;
export const MAX_GLOBAL_CHAT_HISTORY = 80;
export const GLOBAL_CHAT_COOLDOWN_MS = 1200;

export interface GlobalChatMessage {
  id: string;
  uid: string;
  displayName: string;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  text: string;
  createdAtMs: number;
}

export interface GlobalChatSenderIdentity {
  uid: string;
  displayName: string;
  equippedTitle: PlayerTitleId | null;
  equippedTitles: PlayerTitleId[];
}

/**
 * Sanitize user-typed global chat text: strip control characters, collapse whitespace,
 * trim, and cap at MAX_GLOBAL_CHAT_LENGTH.
 */
export function sanitizeGlobalChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_GLOBAL_CHAT_LENGTH);
}

/**
 * Sanitize an ID so it strictly matches Firestore's `^[a-zA-Z0-9_-]{1,128}$`.
 */
export function sanitizeGlobalChatId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

/**
 * Sanitize an account displayName to match PlayerProfile rules (3..18 chars, safe charset).
 */
export function sanitizeAccountChatName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .slice(0, 18);
}

/**
 * Generate a valid unique Firestore & server document ID for a global chat message.
 */
export function createGlobalChatMessageId(nowMs = Date.now(), randomHex?: string): string {
  const ts = Math.max(0, Math.floor(nowMs)).toString(36);
  const rand =
    randomHex && /^[a-zA-Z0-9_-]+$/.test(randomHex)
      ? randomHex.slice(0, 12)
      : Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
  return sanitizeGlobalChatId(`gc_${ts}_${rand}`);
}

/**
 * Resolve the sender identity strictly from the player's signed-in account profile.
 * Returns null if the user is not signed into an account (or has an invalid displayName).
 */
export function resolveGlobalChatSender(
  profile: Pick<PlayerProfileData, 'uid' | 'displayName' | 'equippedTitle' | 'equippedTitles'> | null | undefined
): GlobalChatSenderIdentity | null {
  if (!profile) return null;
  const uid = sanitizeGlobalChatId(profile.uid);
  const displayName = sanitizeAccountChatName(profile.displayName);
  if (!uid || displayName.length < 3) return null;
  const equippedTitles = sanitizePlayerTitles(profile.equippedTitles, profile.equippedTitle);
  return {
    uid,
    displayName,
    equippedTitle: equippedTitles[0] ?? null,
    equippedTitles,
  };
}

/**
 * Validate and normalize an incoming raw global chat record from Firestore or Express.
 */
export function normalizeGlobalChatMessage(raw: unknown): GlobalChatMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = sanitizeGlobalChatId(r.id);
  const uid = sanitizeGlobalChatId(r.uid);
  const displayName = sanitizeAccountChatName(r.displayName);
  const text = sanitizeGlobalChatText(r.text);
  if (!id || !uid || displayName.length < 3 || !text) return null;
  const createdAtMs =
    typeof r.createdAtMs === 'number' && Number.isFinite(r.createdAtMs) && r.createdAtMs > 0
      ? Math.floor(r.createdAtMs)
      : Date.now();
  const equippedTitles = sanitizePlayerTitles(r.equippedTitles, r.equippedTitle);
  return {
    id,
    uid,
    displayName,
    equippedTitle: equippedTitles[0] ?? null,
    equippedTitles,
    text,
    createdAtMs,
  };
}

/**
 * Merge multiple GlobalChatMessage lists (e.g., Firestore + Express SSE + optimistic local)
 * deduplicated by message id, sorted chronologically (oldest -> newest), capped to maxHistory.
 */
export function mergeGlobalChatMessages(
  lists: readonly (readonly GlobalChatMessage[])[],
  maxHistory = MAX_GLOBAL_CHAT_HISTORY
): GlobalChatMessage[] {
  const byId = new Map<string, GlobalChatMessage>();
  for (const list of lists) {
    for (const msg of list) {
      if (!msg || !msg.id) continue;
      const prev = byId.get(msg.id);
      if (!prev) {
        byId.set(msg.id, msg);
      } else {
        // Prefer the earlier authoritative timestamp if both exist, and keep richer titles
        byId.set(msg.id, {
          ...prev,
          ...msg,
          createdAtMs: Math.min(prev.createdAtMs, msg.createdAtMs),
          equippedTitles:
            msg.equippedTitles && msg.equippedTitles.length > 0
              ? msg.equippedTitles
              : prev.equippedTitles,
          equippedTitle: msg.equippedTitle ?? prev.equippedTitle ?? null,
        });
      }
    }
  }
  const sorted = Array.from(byId.values()).sort((a, b) => {
    if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
    return a.id.localeCompare(b.id);
  });
  return sorted.length > maxHistory ? sorted.slice(sorted.length - maxHistory) : sorted;
}

/**
 * Rate-limit check for client & server anti-spam protection.
 */
export function checkGlobalChatCooldown(
  lastSentAtMs: number,
  nowMs: number,
  cooldownMs = GLOBAL_CHAT_COOLDOWN_MS
): { allowed: boolean; remainingMs: number } {
  if (lastSentAtMs <= 0) return { allowed: true, remainingMs: 0 };
  const elapsed = nowMs - lastSentAtMs;
  if (elapsed >= cooldownMs) return { allowed: true, remainingMs: 0 };
  return { allowed: false, remainingMs: Math.max(0, cooldownMs - elapsed) };
}

/**
 * Compact monospace timestamp label (`HH:MM`) for the global chat feed.
 */
export function formatGlobalChatTime(createdAtMs: number): string {
  const d = new Date(createdAtMs);
  if (Number.isNaN(d.getTime())) return '--:--';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
