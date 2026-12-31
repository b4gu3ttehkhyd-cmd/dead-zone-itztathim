import firebaseConfig from '../../firebase-applet-config.json';
import {
  sanitizePlayerTitles,
  type CoopLeaderboardEntry,
  type LeaderboardEntry,
  type OnlinePlayerEntry,
  type OnlinePlayerStatus,
  type PlayerTitleId,
} from './config';

export type FirestoreRestValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

export interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  createTime?: string;
  updateTime?: string;
}

export interface FirestoreRunQueryRow {
  document?: FirestoreRestDocument;
  readTime?: string;
  skippedResults?: number;
}

export interface SanitizedOnlinePresenceDoc {
  uid: string;
  displayName: string;
  equippedTitle: PlayerTitleId | null;
  equippedTitles: PlayerTitleId[];
  status: OnlinePlayerStatus;
  wave: number;
  mapStage: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  coopRoomCode: string | null;
  coopPlayers: number;
  coopMaxPlayers: number;
  coopIsHost: boolean;
}

export interface RestGlobalChatWriteDoc {
  id: string;
  uid: string;
  displayName: string;
  equippedTitle: PlayerTitleId | null;
  equippedTitles: PlayerTitleId[];
  text: string;
}

export interface RestLeaderboardWriteDoc {
  uid: string;
  displayName: string;
  usernameKey: string;
  equippedTitle: PlayerTitleId | null;
  equippedTitles: PlayerTitleId[];
  bestScore: number;
  bestWave: number;
  bestKills: number;
  totalKills: number;
  gamesPlayed: number;
}

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
export const FIRESTORE_DATABASE_PATH = `projects/${PROJECT_ID}/databases/${DATABASE_ID}`;
const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/${FIRESTORE_DATABASE_PATH}/documents`;

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeDisplayNameSimple(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18);
  return cleaned.length >= 3 ? cleaned : 'OPERATOR';
}

function clampMapStage(val: unknown): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  if (val === 7) return 7;
  if (val === 6) return 6;
  if (val === 5) return 5;
  if (val === 4) return 4;
  if (val === 3) return 3;
  if (val === 2) return 2;
  return 1;
}

/**
 * Extracts the document ID from a full Firestore REST resource name.
 */
export function extractFirestoreDocId(name: string | undefined): string {
  if (!name || typeof name !== 'string') return '';
  const idx = name.lastIndexOf('/');
  return idx >= 0 ? name.slice(idx + 1) : name;
}

/**
 * Decodes a single Firestore REST v1 Value object into a plain JS value.
 * Timestamp values are decoded to epoch milliseconds (number).
 */
export function decodeFirestoreValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) {
    const parsed = Number(val.integerValue);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if ('doubleValue' in val) {
    return typeof val.doubleValue === 'number' && Number.isFinite(val.doubleValue) ? val.doubleValue : 0;
  }
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) {
    const ms = Date.parse(val.timestampValue);
    return Number.isFinite(ms) ? ms : 0;
  }
  if ('arrayValue' in val) {
    const arr = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return arr.map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    return decodeFirestoreFields(val.mapValue?.fields);
  }
  return undefined;
}

/**
 * Decodes a Firestore REST v1 fields map into a plain Record<string, unknown>.
 */
export function decodeFirestoreFields(
  fields: Record<string, FirestoreRestValue> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

/**
 * Encodes a plain JS value into a Firestore REST v1 Value object.
 */
export function encodeFirestoreValue(val: unknown): FirestoreRestValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => encodeFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function encodeFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreRestValue> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
    }
  }
  return fields;
}

export function buildLeaderboardRunQueryBody(maxCount = 50): Record<string, unknown> {
  return {
    structuredQuery: {
      from: [{ collectionId: 'leaderboard' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'bestScore' },
          op: 'GREATER_THAN',
          value: { integerValue: '0' },
        },
      },
      orderBy: [{ field: { fieldPath: 'bestScore' }, direction: 'DESCENDING' }],
      limit: maxCount,
    },
  };
}

export function buildCoopLeaderboardRunQueryBody(maxCount = 50): Record<string, unknown> {
  return {
    structuredQuery: {
      from: [{ collectionId: 'coopLeaderboard' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'combinedScore' },
          op: 'GREATER_THAN',
          value: { integerValue: '0' },
        },
      },
      orderBy: [{ field: { fieldPath: 'combinedScore' }, direction: 'DESCENDING' }],
      limit: maxCount,
    },
  };
}

export function buildOnlineRunQueryBody(maxCount = 50): Record<string, unknown> {
  return {
    structuredQuery: {
      from: [{ collectionId: 'online' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'updatedAt' },
          op: 'GREATER_THAN_OR_EQUAL',
          value: { timestampValue: '2020-01-01T00:00:00.000Z' },
        },
      },
      orderBy: [{ field: { fieldPath: 'updatedAt' }, direction: 'DESCENDING' }],
      limit: maxCount,
    },
  };
}

export function buildGlobalChatRunQueryBody(maxCount = 60): Record<string, unknown> {
  return {
    structuredQuery: {
      from: [{ collectionId: 'globalChat' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'createdAt' },
          op: 'GREATER_THAN_OR_EQUAL',
          value: { timestampValue: '2020-01-01T00:00:00.000Z' },
        },
      },
      orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
      limit: maxCount,
    },
  };
}

/**
 * Parses a Firestore REST `documents:runQuery` response for `leaderboard`.
 */
export function parseLeaderboardRestRows(rows: unknown): LeaderboardEntry[] {
  if (!Array.isArray(rows)) return [];
  const entries: LeaderboardEntry[] = [];
  for (const row of rows as FirestoreRunQueryRow[]) {
    if (!row || !row.document) continue;
    const docId = extractFirestoreDocId(row.document.name);
    const d = decodeFirestoreFields(row.document.fields);
    const bestScore = clampInt(d.bestScore, 0, 1000000000, 0);
    if (bestScore <= 0) continue;
    const equippedTitles = sanitizePlayerTitles(d.equippedTitles, d.equippedTitle);
    const updatedAtMs = typeof d.updatedAt === 'number' && Number.isFinite(d.updatedAt) ? d.updatedAt : 0;
    entries.push({
      uid: String(d.uid || docId),
      displayName: String(d.displayName || 'OPERATOR'),
      usernameKey: String(d.usernameKey || ''),
      equippedTitle: equippedTitles[0] ?? null,
      equippedTitles,
      bestScore,
      bestWave: clampInt(d.bestWave, 1, 10000, 1),
      bestKills: clampInt(d.bestKills, 0, 10000000, 0),
      totalKills: clampInt(d.totalKills, 0, 100000000, 0),
      gamesPlayed: clampInt(d.gamesPlayed, 0, 1000000, 0),
      updatedAtMs,
    });
  }
  return entries
    .sort((a, b) => {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      if (b.bestWave !== a.bestWave) return b.bestWave - a.bestWave;
      return b.bestKills - a.bestKills;
    })
    .slice(0, 50);
}

/**
 * Merges two leaderboard arrays (e.g., Firestore REST + Express fallback),
 * deduplicating by uid and usernameKey while preserving the higher score.
 */
export function mergeLeaderboardLists(
  primary: LeaderboardEntry[],
  secondary: LeaderboardEntry[]
): LeaderboardEntry[] {
  const byUid = new Map<string, LeaderboardEntry>();
  const consider = (entry: LeaderboardEntry) => {
    if (!entry || entry.bestScore <= 0) return;
    const key = entry.uid || entry.usernameKey;
    if (!key) return;
    const prev = byUid.get(key);
    if (
      !prev ||
      entry.bestScore > prev.bestScore ||
      (entry.bestScore === prev.bestScore && entry.updatedAtMs > prev.updatedAtMs)
    ) {
      byUid.set(key, entry);
    }
  };
  for (const e of secondary) consider(e);
  for (const e of primary) consider(e);

  return Array.from(byUid.values())
    .sort((a, b) => {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      if (b.bestWave !== a.bestWave) return b.bestWave - a.bestWave;
      return b.bestKills - a.bestKills;
    })
    .slice(0, 50);
}

/**
 * Parses a Firestore REST `documents:runQuery` response for `coopLeaderboard`.
 * Returns plain records so the caller can pass each through `sanitizeCoopLeaderboardEntry`.
 */
export function parseCoopLeaderboardRestRows(rows: unknown): Partial<CoopLeaderboardEntry>[] {
  if (!Array.isArray(rows)) return [];
  const results: Partial<CoopLeaderboardEntry>[] = [];
  for (const row of rows as FirestoreRunQueryRow[]) {
    if (!row || !row.document) continue;
    const docId = extractFirestoreDocId(row.document.name);
    const d = decodeFirestoreFields(row.document.fields);
    const updatedAtMs =
      typeof d.updatedAt === 'number' && Number.isFinite(d.updatedAt) ? d.updatedAt : Date.now();
    results.push({
      ...(d as Partial<CoopLeaderboardEntry>),
      id: String(d.id || docId),
      updatedAtMs,
    });
  }
  return results;
}

export function mergeCoopLeaderboardLists(
  primary: CoopLeaderboardEntry[],
  secondary: CoopLeaderboardEntry[]
): CoopLeaderboardEntry[] {
  const byId = new Map<string, CoopLeaderboardEntry>();
  const consider = (entry: CoopLeaderboardEntry) => {
    if (!entry || !entry.id || entry.combinedScore <= 0 || entry.playerCount < 2) return;
    const prev = byId.get(entry.id);
    if (
      !prev ||
      entry.combinedScore > prev.combinedScore ||
      (entry.combinedScore === prev.combinedScore && entry.updatedAtMs > prev.updatedAtMs)
    ) {
      byId.set(entry.id, entry);
    }
  };
  for (const e of secondary) consider(e);
  for (const e of primary) consider(e);

  return Array.from(byId.values())
    .sort((a, b) => {
      if (b.combinedScore !== a.combinedScore) return b.combinedScore - a.combinedScore;
      if (b.wave !== a.wave) return b.wave - a.wave;
      return b.combinedKills - a.combinedKills;
    })
    .slice(0, 50);
}

/**
 * Parses a Firestore REST `documents:runQuery` response for `online`.
 * Extracts `serverNowMs` from the Firestore `readTime` field (or fallbackMs)
 * so client clock skew never drops live players as stale.
 */
export function parseOnlineRestRows(
  rows: unknown,
  fallbackNowMs = Date.now()
): { players: OnlinePlayerEntry[]; serverNowMs: number } {
  if (!Array.isArray(rows)) {
    return { players: [], serverNowMs: fallbackNowMs };
  }
  let serverNowMs: number | null = null;
  const players: OnlinePlayerEntry[] = [];

  for (const row of rows as FirestoreRunQueryRow[]) {
    if (!row) continue;
    if (typeof row.readTime === 'string') {
      const parsedReadMs = Date.parse(row.readTime);
      if (Number.isFinite(parsedReadMs)) {
        serverNowMs = serverNowMs === null ? parsedReadMs : Math.max(serverNowMs, parsedReadMs);
      }
    }
    if (!row.document) continue;
    const docId = extractFirestoreDocId(row.document.name);
    const d = decodeFirestoreFields(row.document.fields);
    const updatedAtMs =
      typeof d.updatedAt === 'number' && Number.isFinite(d.updatedAt) ? d.updatedAt : fallbackNowMs;
    const rawStatus = typeof d.status === 'string' ? d.status : 'menu';
    const status: OnlinePlayerStatus =
      rawStatus === 'solo' || rawStatus === 'coop_lobby' || rawStatus === 'coop_playing'
        ? rawStatus
        : 'menu';
    const rawCode =
      typeof d.coopRoomCode === 'string'
        ? d.coopRoomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
        : '';
    const coopRoomCode = rawCode.length >= 4 ? rawCode : null;
    const equippedTitles = sanitizePlayerTitles(d.equippedTitles, d.equippedTitle);

    players.push({
      uid: String(d.uid || docId),
      displayName: sanitizeDisplayNameSimple(d.displayName),
      equippedTitle: equippedTitles[0] ?? null,
      equippedTitles,
      status,
      wave: clampInt(d.wave, 1, 10000, 1),
      mapStage: clampMapStage(d.mapStage),
      coopRoomCode,
      coopPlayers: clampInt(d.coopPlayers, 0, 4, 0),
      coopMaxPlayers: clampInt(d.coopMaxPlayers, 1, 4, 4),
      coopIsHost: Boolean(d.coopIsHost),
      updatedAtMs,
    });
  }

  return {
    players,
    serverNowMs: serverNowMs ?? fallbackNowMs,
  };
}

/**
 * Parses a Firestore REST `documents:runQuery` response for `globalChat`.
 */
export function parseGlobalChatRestRows(rows: unknown): Record<string, unknown>[] {
  if (!Array.isArray(rows)) return [];
  const results: Record<string, unknown>[] = [];
  for (const row of rows as FirestoreRunQueryRow[]) {
    if (!row || !row.document) continue;
    const docId = extractFirestoreDocId(row.document.name);
    const d = decodeFirestoreFields(row.document.fields);
    const createdAtMs =
      typeof d.createdAt === 'number' && Number.isFinite(d.createdAt) ? d.createdAt : Date.now();
    results.push({
      ...d,
      id: String(d.id || docId),
      createdAtMs,
    });
  }
  return results;
}

/**
 * Builds a Firestore REST `documents:commit` body for `online/{uid}` with server `REQUEST_TIME`.
 * Strictly conforms to `isValidOnlinePresence` in `firestore.rules`.
 */
export function buildOnlineCommitBody(
  payload: SanitizedOnlinePresenceDoc,
  databasePath = FIRESTORE_DATABASE_PATH
): Record<string, unknown> {
  return {
    writes: [
      {
        update: {
          name: `${databasePath}/documents/online/${payload.uid}`,
          fields: encodeFirestoreFields({
            uid: payload.uid,
            displayName: payload.displayName,
            equippedTitle: payload.equippedTitle,
            equippedTitles: payload.equippedTitles,
            status: payload.status,
            wave: payload.wave,
            mapStage: payload.mapStage,
            coopRoomCode: payload.coopRoomCode,
            coopPlayers: payload.coopPlayers,
            coopMaxPlayers: payload.coopMaxPlayers,
            coopIsHost: payload.coopIsHost,
          }),
        },
        updateTransforms: [
          {
            fieldPath: 'updatedAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      },
    ],
  };
}

/**
 * Builds a Firestore REST `documents:commit` body for creating an immutable `globalChat/{id}` doc.
 * Strictly conforms to `isValidGlobalChatMessage` in `firestore.rules`.
 */
export function buildGlobalChatCommitBody(
  msg: RestGlobalChatWriteDoc,
  databasePath = FIRESTORE_DATABASE_PATH
): Record<string, unknown> {
  return {
    writes: [
      {
        update: {
          name: `${databasePath}/documents/globalChat/${msg.id}`,
          fields: encodeFirestoreFields({
            id: msg.id,
            uid: msg.uid,
            displayName: msg.displayName,
            equippedTitle: msg.equippedTitle,
            equippedTitles: msg.equippedTitles,
            text: msg.text,
          }),
        },
        currentDocument: { exists: false },
        updateTransforms: [
          {
            fieldPath: 'createdAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      },
    ],
  };
}

/**
 * Builds a Firestore REST `documents:commit` body for `leaderboard/{uid}` with server `REQUEST_TIME`.
 * Preserves existing `resetAt` timestamp (if any) to satisfy `firestore.rules` update constraints.
 */
export function buildLeaderboardCommitBody(
  docData: RestLeaderboardWriteDoc,
  existingResetAtIso?: string | null,
  databasePath = FIRESTORE_DATABASE_PATH
): Record<string, unknown> {
  const fields: Record<string, FirestoreRestValue> = encodeFirestoreFields({
    uid: docData.uid,
    displayName: docData.displayName,
    usernameKey: docData.usernameKey,
    equippedTitle: docData.equippedTitle,
    equippedTitles: docData.equippedTitles,
    bestScore: docData.bestScore,
    bestWave: docData.bestWave,
    bestKills: docData.bestKills,
    totalKills: docData.totalKills,
    gamesPlayed: docData.gamesPlayed,
  });
  if (existingResetAtIso) {
    fields.resetAt = { timestampValue: existingResetAtIso };
  }
  return {
    writes: [
      {
        update: {
          name: `${databasePath}/documents/leaderboard/${docData.uid}`,
          fields,
        },
        updateTransforms: [
          {
            fieldPath: 'updatedAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      },
    ],
  };
}

export const FIRESTORE_PRESENCE_KEEPALIVE_MS = 5 * 60 * 1000;

/**
 * Pure event-driven Firestore presence write predicate.
 * Writes immediately whenever the player's state changes (online, start game,
 * wave/sector change, host/join co-op, return to menu), and otherwise only
 * refreshes once per safety keep-alive window (default 5 min) so crashed tabs
 * can still auto-expire without wasting daily write quota.
 */
export function shouldWriteFirestorePresence(
  prevSig: string,
  prevAtMs: number,
  nextSig: string,
  nowMs: number,
  keepaliveMs = FIRESTORE_PRESENCE_KEEPALIVE_MS
): boolean {
  if (!nextSig) return false;
  if (!prevSig || prevSig !== nextSig) return true;
  return nowMs - prevAtMs >= keepaliveMs;
}

const FIRESTORE_REST_WRITE_COOLDOWN_MS = 5 * 60 * 1000;
let firestoreRestWriteCooldownUntil = 0;

export function isFirestoreRestWriteCooldownActive(nowMs = Date.now()): boolean {
  return nowMs < firestoreRestWriteCooldownUntil;
}

export function markFirestoreRestWriteQuotaExceeded(nowMs = Date.now()): void {
  firestoreRestWriteCooldownUntil = Math.max(
    firestoreRestWriteCooldownUntil,
    nowMs + FIRESTORE_REST_WRITE_COOLDOWN_MS
  );
}

async function firestoreRestFetch(
  url: string,
  idToken: string,
  init: RequestInit = {},
  timeoutMs = 5500
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${idToken}`);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const resp = await fetch(url, {
      ...init,
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);
    return resp;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function fetchLeaderboardViaFirestoreRest(idToken: string): Promise<LeaderboardEntry[] | null> {
  const resp = await firestoreRestFetch(`${FIRESTORE_REST_BASE}:runQuery`, idToken, {
    method: 'POST',
    body: JSON.stringify(buildLeaderboardRunQueryBody(50)),
  });
  if (!resp || !resp.ok) return null;
  try {
    const rows = (await resp.json()) as unknown;
    return parseLeaderboardRestRows(rows);
  } catch {
    return null;
  }
}

export async function fetchCoopLeaderboardViaFirestoreRest(
  idToken: string
): Promise<Partial<CoopLeaderboardEntry>[] | null> {
  const resp = await firestoreRestFetch(`${FIRESTORE_REST_BASE}:runQuery`, idToken, {
    method: 'POST',
    body: JSON.stringify(buildCoopLeaderboardRunQueryBody(50)),
  });
  if (!resp || !resp.ok) return null;
  try {
    const rows = (await resp.json()) as unknown;
    return parseCoopLeaderboardRestRows(rows);
  } catch {
    return null;
  }
}

export async function fetchOnlinePlayersViaFirestoreRest(
  idToken: string
): Promise<{ players: OnlinePlayerEntry[]; serverNowMs: number } | null> {
  const resp = await firestoreRestFetch(`${FIRESTORE_REST_BASE}:runQuery`, idToken, {
    method: 'POST',
    body: JSON.stringify(buildOnlineRunQueryBody(50)),
  });
  if (!resp || !resp.ok) return null;
  try {
    const dateHeader = resp.headers.get('date');
    const headerMs = dateHeader ? Date.parse(dateHeader) : NaN;
    const fallbackNowMs = Number.isFinite(headerMs) ? headerMs : Date.now();
    const rows = (await resp.json()) as unknown;
    return parseOnlineRestRows(rows, fallbackNowMs);
  } catch {
    return null;
  }
}

export async function upsertOnlinePresenceViaFirestoreRest(
  idToken: string,
  payload: SanitizedOnlinePresenceDoc
): Promise<boolean> {
  if (isFirestoreRestWriteCooldownActive()) return false;
  const resp = await firestoreRestFetch(`${FIRESTORE_REST_BASE}:commit`, idToken, {
    method: 'POST',
    body: JSON.stringify(buildOnlineCommitBody(payload)),
    keepalive: true,
  });
  if (resp && resp.status === 429) {
    markFirestoreRestWriteQuotaExceeded();
    return false;
  }
  return Boolean(resp && resp.ok);
}

export function fireAndForgetDeleteOnlinePresenceViaFirestoreRest(
  idToken: string,
  uid: string
): boolean {
  if (!idToken || isFirestoreRestWriteCooldownActive()) return false;
  const cleanUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanUid) return false;
  try {
    void fetch(`${FIRESTORE_REST_BASE}/online/${encodeURIComponent(cleanUid)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
      keepalive: true,
    }).catch(() => {
      // Best-effort unload cleanup
    });
    return true;
  } catch {
    return false;
  }
}

export async function deleteOnlinePresenceViaFirestoreRest(
  idToken: string,
  uid: string
): Promise<boolean> {
  if (isFirestoreRestWriteCooldownActive()) return false;
  const cleanUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanUid) return false;
  const resp = await firestoreRestFetch(
    `${FIRESTORE_REST_BASE}/online/${encodeURIComponent(cleanUid)}`,
    idToken,
    {
      method: 'DELETE',
      keepalive: true,
    },
    2500
  );
  if (resp && resp.status === 429) {
    markFirestoreRestWriteQuotaExceeded();
    return false;
  }
  return Boolean(resp && (resp.ok || resp.status === 404));
}

export async function upsertLeaderboardEntryViaFirestoreRest(
  idToken: string,
  docData: RestLeaderboardWriteDoc
): Promise<boolean> {
  if (isFirestoreRestWriteCooldownActive()) return false;
  const cleanUid = docData.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanUid) return false;

  // Read existing doc first to preserve resetAt & usernameKey if present (required by firestore.rules)
  let existingResetAtIso: string | null = null;
  let resolvedUsernameKey = docData.usernameKey;
  const existingResp = await firestoreRestFetch(
    `${FIRESTORE_REST_BASE}/leaderboard/${encodeURIComponent(cleanUid)}`,
    idToken,
    { method: 'GET' },
    3000
  );
  if (existingResp && existingResp.ok) {
    try {
      const existingDoc = (await existingResp.json()) as FirestoreRestDocument;
      const fields = existingDoc.fields;
      if (fields?.resetAt && 'timestampValue' in fields.resetAt) {
        existingResetAtIso = fields.resetAt.timestampValue;
      }
      if (fields?.usernameKey && 'stringValue' in fields.usernameKey && fields.usernameKey.stringValue) {
        resolvedUsernameKey = fields.usernameKey.stringValue;
      }
    } catch {
      // continue with provided fields
    }
  }

  const resp = await firestoreRestFetch(`${FIRESTORE_REST_BASE}:commit`, idToken, {
    method: 'POST',
    body: JSON.stringify(
      buildLeaderboardCommitBody(
        {
          ...docData,
          uid: cleanUid,
          usernameKey: resolvedUsernameKey,
        },
        existingResetAtIso
      )
    ),
  });
  if (resp && resp.status === 429) {
    markFirestoreRestWriteQuotaExceeded();
    return false;
  }
  return Boolean(resp && resp.ok);
}

export async function fetchGlobalChatViaFirestoreRest(
  idToken: string,
  maxCount = 60
): Promise<{ rows: Record<string, unknown>[] | null; forbidden: boolean }> {
  const resp = await firestoreRestFetch(`${FIRESTORE_REST_BASE}:runQuery`, idToken, {
    method: 'POST',
    body: JSON.stringify(buildGlobalChatRunQueryBody(maxCount)),
  });
  if (!resp) return { rows: null, forbidden: false };
  if (resp.status === 403) return { rows: null, forbidden: true };
  if (!resp.ok) return { rows: null, forbidden: false };
  try {
    const rows = (await resp.json()) as unknown;
    return { rows: parseGlobalChatRestRows(rows), forbidden: false };
  } catch {
    return { rows: null, forbidden: false };
  }
}

export async function createGlobalChatViaFirestoreRest(
  idToken: string,
  msg: RestGlobalChatWriteDoc
): Promise<boolean> {
  if (isFirestoreRestWriteCooldownActive()) return false;
  const resp = await firestoreRestFetch(`${FIRESTORE_REST_BASE}:commit`, idToken, {
    method: 'POST',
    body: JSON.stringify(buildGlobalChatCommitBody(msg)),
  });
  if (resp && resp.status === 429) {
    markFirestoreRestWriteQuotaExceeded();
    return false;
  }
  return Boolean(resp && resp.ok);
}

export async function deleteGlobalChatViaFirestoreRest(
  idToken: string,
  messageId: string
): Promise<boolean> {
  if (isFirestoreRestWriteCooldownActive()) return false;
  const cleanId = messageId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanId) return false;
  const resp = await firestoreRestFetch(
    `${FIRESTORE_REST_BASE}/globalChat/${encodeURIComponent(cleanId)}`,
    idToken,
    { method: 'DELETE' }
  );
  if (resp && resp.status === 429) {
    markFirestoreRestWriteQuotaExceeded();
    return false;
  }
  return Boolean(resp && (resp.ok || resp.status === 404));
}
