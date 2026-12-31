import { doc, onSnapshot, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreQuotaCooldownActive,
  isFirestoreQuotaError,
  isFirestoreTransientError,
  markFirestoreQuotaExceeded,
  OperationType,
} from '../firebase';
import {
  GAME_UPDATE_NUMBER,
  GAME_UPDATE_TITLE,
  GAME_VERSION_LABEL,
  GameVersionRecord,
  VersionMismatchSource,
} from './config';

export interface VersionMismatchHint {
  requiredUpdate: number;
  versionLabel: string;
  headline: string;
  source: VersionMismatchSource;
  customMessage?: string;
  downloadUrl?: string | null;
  detectedAtMs: number;
}

type HintListener = (hint: VersionMismatchHint) => void;

const hintListeners = new Set<HintListener>();
let latestHint: VersionMismatchHint | null = null;

export function isStandaloneHtmlBuild(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const proto = window.location.protocol;
    const origin = window.location.origin;
    return proto === 'file:' || proto === 'blob:' || proto === 'data:' || origin === 'null';
  } catch {
    return false;
  }
}

function clampUpdateNum(val: unknown, fallback = GAME_UPDATE_NUMBER): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(100000, Math.floor(n)));
}

function sanitizeVersionRecord(raw: Record<string, unknown> | null | undefined): GameVersionRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const latestUpdate = clampUpdateNum(raw.latestUpdate, 0);
  if (latestUpdate < 1) return null;
  const minSupportedUpdate = Math.min(
    latestUpdate,
    clampUpdateNum(raw.minSupportedUpdate, latestUpdate)
  );
  const versionLabel =
    typeof raw.versionLabel === 'string' && raw.versionLabel.trim().length > 0
      ? raw.versionLabel.trim().slice(0, 32)
      : `v.${latestUpdate}`;
  const headline =
    typeof raw.headline === 'string' && raw.headline.trim().length > 0
      ? raw.headline.trim().slice(0, 160)
      : `Update #${latestUpdate}`;
  const rawUrl = typeof raw.downloadUrl === 'string' ? raw.downloadUrl.trim().slice(0, 300) : '';
  const downloadUrl = rawUrl && /^https:\/\/.+/.test(rawUrl) ? rawUrl : null;
  const updatedBy =
    typeof raw.updatedBy === 'string' && raw.updatedBy.trim().length > 0
      ? raw.updatedBy.trim().slice(0, 32)
      : null;

  let updatedAtMs: number | undefined;
  const rawTs = raw.updatedAt;
  if (rawTs instanceof Timestamp) {
    updatedAtMs = rawTs.toMillis();
  } else if (typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs)) {
    updatedAtMs = raw.updatedAtMs;
  }

  return {
    latestUpdate,
    minSupportedUpdate,
    versionLabel,
    headline,
    downloadUrl,
    updatedBy,
    updatedAtMs,
  };
}

export async function fetchServerVersion(): Promise<GameVersionRecord | null> {
  if (typeof window === 'undefined' || isStandaloneHtmlBuild()) return null;
  try {
    const res = await fetch(`/api/version?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    return sanitizeVersionRecord(data);
  } catch {
    return null;
  }
}

export function subscribeCloudVersion(
  onUpdate: (record: GameVersionRecord | null) => void
): () => void {
  if (!auth.currentUser || isFirestoreQuotaCooldownActive()) {
    onUpdate(null);
    return () => {};
  }
  const ref = doc(db, 'appMeta', 'version');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(sanitizeVersionRecord(snap.data() as Record<string, unknown>));
    },
    (err) => {
      if (isFirestoreQuotaError(err)) {
        markFirestoreQuotaExceeded();
        onUpdate(null);
        return;
      }
      const code = (err as { code?: string } | null)?.code ?? '';
      if (code !== 'permission-denied' && code !== 'unavailable' && !isFirestoreTransientError(err)) {
        try {
          handleFirestoreError(err, OperationType.GET, 'appMeta/version');
        } catch {
          // Swallow after structured telemetry logging so gameplay is never interrupted
        }
      }
    }
  );
}

export async function publishCloudVersion(options?: {
  latestUpdate?: number;
  minSupportedUpdate?: number;
  versionLabel?: string;
  headline?: string;
  downloadUrl?: string | null;
  updatedBy?: string | null;
}): Promise<GameVersionRecord> {
  if (!auth.currentUser) {
    throw new Error('Sign in with your Admin account to publish version metadata.');
  }
  const latestUpdate = clampUpdateNum(options?.latestUpdate, GAME_UPDATE_NUMBER);
  const minSupportedUpdate = Math.min(
    latestUpdate,
    clampUpdateNum(options?.minSupportedUpdate, latestUpdate)
  );
  const versionLabel = (options?.versionLabel?.trim() || `v.${latestUpdate}`).slice(0, 32);
  const headline = (options?.headline?.trim() || GAME_UPDATE_TITLE).slice(0, 160);
  const rawUrl =
    typeof options?.downloadUrl === 'string'
      ? options.downloadUrl.trim().slice(0, 300)
      : typeof window !== 'undefined' && /^https:\/\//.test(window.location.origin)
        ? window.location.origin.slice(0, 300)
        : '';
  const downloadUrl = rawUrl && /^https:\/\/.+/.test(rawUrl) ? rawUrl : null;
  const updatedBy =
    typeof options?.updatedBy === 'string' && options.updatedBy.trim().length > 0
      ? options.updatedBy.trim().slice(0, 32)
      : null;

  const ref = doc(db, 'appMeta', 'version');
  try {
    await setDoc(ref, {
      latestUpdate,
      minSupportedUpdate,
      versionLabel,
      headline,
      downloadUrl,
      updatedBy,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'appMeta/version');
  }

  return {
    latestUpdate,
    minSupportedUpdate,
    versionLabel,
    headline,
    downloadUrl,
    updatedBy,
    updatedAtMs: Date.now(),
  };
}

export function reportVersionMismatchHint(params: {
  requiredUpdate: number;
  source: VersionMismatchSource;
  versionLabel?: string;
  headline?: string;
  customMessage?: string;
  downloadUrl?: string | null;
}): void {
  const requiredUpdate = clampUpdateNum(params.requiredUpdate, GAME_UPDATE_NUMBER);
  const hint: VersionMismatchHint = {
    requiredUpdate,
    versionLabel: (params.versionLabel?.trim() || `v.${requiredUpdate}`).slice(0, 32),
    headline: (params.headline?.trim() || `Update #${requiredUpdate}`).slice(0, 160),
    source: params.source,
    customMessage: params.customMessage,
    downloadUrl: params.downloadUrl ?? null,
    detectedAtMs: Date.now(),
  };
  latestHint = hint;
  for (const listener of hintListeners) {
    try {
      listener(hint);
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeVersionMismatchHints(listener: HintListener): () => void {
  hintListeners.add(listener);
  if (latestHint) {
    listener(latestHint);
  }
  return () => {
    hintListeners.delete(listener);
  };
}

export function clearVersionMismatchHint(): void {
  latestHint = null;
}

export function reloadToLatestUpdate(): void {
  if (typeof window === 'undefined' || isStandaloneHtmlBuild()) return;
  const doReload = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('_dzv', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  };
  const cleanupTasks: Promise<unknown>[] = [];
  try {
    if ('serviceWorker' in navigator) {
      cleanupTasks.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {})
      );
    }
    if ('caches' in window) {
      cleanupTasks.push(
        window.caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
          .catch(() => {})
      );
    }
  } catch {
    // ignore storage access errors
  }
  if (cleanupTasks.length > 0) {
    Promise.race([Promise.all(cleanupTasks), new Promise((r) => window.setTimeout(r, 1200))]).finally(doReload);
  } else {
    doReload();
  }
}

export function getLocalVersionSummary(): GameVersionRecord {
  return {
    latestUpdate: GAME_UPDATE_NUMBER,
    minSupportedUpdate: GAME_UPDATE_NUMBER,
    versionLabel: GAME_VERSION_LABEL,
    headline: GAME_UPDATE_TITLE,
  };
}
