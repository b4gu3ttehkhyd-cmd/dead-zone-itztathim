export const DEFAULT_FIRESTORE_QUOTA_COOLDOWN_MS = 5 * 60 * 1000;

export function getErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string') return code.toLowerCase();
  }
  return '';
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string') return msg;
  }
  return String(err ?? '');
}

/**
 * Returns true when Firestore rejected an operation due to daily/rate quota exhaustion.
 */
export function isFirestoreQuotaError(err: unknown): boolean {
  const code = getErrorCode(err);
  if (code === 'resource-exhausted' || code === 'firestore/resource-exhausted') {
    return true;
  }
  const msg = getErrorMessage(err);
  return /quota exceeded|resource[- ]exhausted/i.test(msg);
}

/**
 * Returns true for transient Firestore availability/quota failures where falling back
 * to Express server sync + local mirror preserves full gameplay and profile data.
 */
export function isFirestoreTransientError(err: unknown): boolean {
  if (isFirestoreQuotaError(err)) return true;
  const code = getErrorCode(err);
  if (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'cancelled' ||
    code === 'aborted'
  ) {
    return true;
  }
  const msg = getErrorMessage(err);
  return /client is offline|network|unavailable|deadline exceeded/i.test(msg);
}

export function isFirestorePermissionDeniedError(err: unknown): boolean {
  const code = getErrorCode(err);
  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return true;
  }
  const msg = getErrorMessage(err);
  return /missing or insufficient permissions|permission[- ]denied/i.test(msg);
}

export interface FirestoreQuotaGuard {
  markQuotaExceeded: (nowMs?: number) => void;
  isQuotaCooldownActive: (nowMs?: number) => boolean;
  reset: () => void;
}

export function createFirestoreQuotaGuard(
  cooldownMs = DEFAULT_FIRESTORE_QUOTA_COOLDOWN_MS
): FirestoreQuotaGuard {
  let cooldownUntilMs = 0;
  return {
    markQuotaExceeded(nowMs = Date.now()) {
      cooldownUntilMs = Math.max(cooldownUntilMs, nowMs + Math.max(1000, cooldownMs));
    },
    isQuotaCooldownActive(nowMs = Date.now()) {
      return cooldownUntilMs > 0 && nowMs < cooldownUntilMs;
    },
    reset() {
      cooldownUntilMs = 0;
    },
  };
}

/**
 * Derive a clean operator displayName and usernameKey from Express backup or Firebase Auth
 * when Firestore profile reads are temporarily quota-exhausted.
 */
export function deriveFallbackIdentityFromAuth(params: {
  serverDisplayName?: unknown;
  serverUsernameKey?: unknown;
  authDisplayName?: unknown;
  authEmail?: unknown;
}): { displayName: string; usernameKey: string } {
  const sanitizeName = (raw: unknown): string => {
    if (typeof raw !== 'string') return '';
    return raw
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .slice(0, 18);
  };
  const normalizeKey = (raw: unknown): string => {
    if (typeof raw !== 'string') return '';
    return raw
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 20);
  };

  const emailLocal =
    typeof params.authEmail === 'string' && params.authEmail.includes('@')
      ? params.authEmail.split('@')[0]
      : '';

  const candidates = [
    sanitizeName(params.serverDisplayName),
    sanitizeName(params.authDisplayName),
    sanitizeName(emailLocal),
  ];
  const displayName = candidates.find((c) => c.length >= 3) || 'OPERATOR';
  const usernameKey =
    normalizeKey(params.serverUsernameKey) ||
    normalizeKey(displayName) ||
    normalizeKey(emailLocal) ||
    'operator';

  return { displayName, usernameKey };
}
