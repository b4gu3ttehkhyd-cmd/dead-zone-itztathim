import { isAdminDeveloper, type SavedCoopPlayerSnapshot } from './config.ts';

export type DeployableKind = 'mine' | 'turret' | 'healingTurret' | 'barricade';

export function sanitizeDeployableKind(raw: unknown): DeployableKind {
  if (raw === 'turret') return 'turret';
  if (raw === 'healingTurret') return 'healingTurret';
  if (raw === 'barricade') return 'barricade';
  return 'mine';
}

export function computeSafeCoopPlayerCount(
  mode: 'solo' | 'coop',
  reportedCount: number,
  teammateCount: number
): number {
  if (mode !== 'coop') return 1;
  const safeReported = Number.isFinite(reportedCount) ? Math.round(reportedCount) : 1;
  const safeTeammates = Math.max(0, Math.min(3, Math.floor(Number.isFinite(teammateCount) ? teammateCount : 0)));
  return Math.max(1, Math.min(4, Math.max(safeReported, safeTeammates + 1)));
}

/**
 * While the host is waiting for a rejoining teammate to apply `coop:restore_player`,
 * ignore fresh Wave-1 default `coop:player_loadout` packets so they do not wipe the
 * teammate's saved credits, gear, or upgrades (including when saved score/kills were 0).
 */
export function shouldAcceptCoopLoadoutWhileAwaitingRestore(params: {
  restored?: boolean;
  incoming: Pick<SavedCoopPlayerSnapshot, 'score' | 'kills'>;
  pending: Pick<SavedCoopPlayerSnapshot, 'score' | 'kills'> | undefined;
}): boolean {
  const { restored, incoming, pending } = params;
  if (!pending) return true;
  if (restored) return true;
  if (pending.score > 0 && incoming.score >= pending.score) return true;
  if (pending.kills > 0 && incoming.kills >= pending.kills) return true;
  return false;
}

export interface LiveCoopTeammateCandidate {
  key: string;
  name: string;
  isAdmin: boolean;
  snapshot: SavedCoopPlayerSnapshot;
}

/**
 * Selects up to `maxTeammates` (default 3, i.e., Host + 3 teammates = 4 total SWAT players)
 * to store in a Co-op save snapshot.
 *
 * Priority ensures that an Admin Developer dropping in mid-match (or leaving afterward)
 * NEVER evicts original/active non-admin squad mates from the save, while still saving
 * an active Admin teammate if a slot is available.
 */
export function selectCoopTeammatesForSave(params: {
  hostKey: string;
  livePlayers: LiveCoopTeammateCandidate[];
  pendingRestored: ReadonlyMap<string, SavedCoopPlayerSnapshot>;
  cachedLoadouts: ReadonlyMap<string, SavedCoopPlayerSnapshot>;
  maxTeammates?: number;
}): SavedCoopPlayerSnapshot[] {
  const maxTeammates = Math.max(0, Math.min(3, params.maxTeammates ?? 3));
  const candidates = new Map<string, { priority: number; order: number; snapshot: SavedCoopPlayerSnapshot }>();
  let orderCounter = 0;

  const upsert = (key: string, priority: number, snapshot: SavedCoopPlayerSnapshot) => {
    if (!key || key === params.hostKey) return;
    const prev = candidates.get(key);
    if (!prev || priority < prev.priority) {
      candidates.set(key, {
        priority,
        order: prev ? prev.order : orderCounter++,
        snapshot,
      });
    } else if (priority === prev.priority) {
      candidates.set(key, {
        priority,
        order: prev.order,
        snapshot,
      });
    }
  };

  // Priority 0: live connected non-admin teammates
  // Priority 3: live connected admin teammates
  for (const live of params.livePlayers) {
    upsert(live.key, live.isAdmin ? 3 : 0, live.snapshot);
  }

  // Priority 1: pending restored non-admin teammates (saved squad mates not yet rejoined)
  // Priority 4: pending restored admin teammates
  for (const [key, snap] of params.pendingRestored.entries()) {
    const admin = isAdminDeveloper(snap.name) || isAdminDeveloper(key);
    upsert(key, admin ? 4 : 1, snap);
  }

  // Priority 2: disconnected non-admin teammates captured earlier in the match
  // Priority 5: disconnected admin teammates captured earlier in the match
  for (const [key, snap] of params.cachedLoadouts.entries()) {
    const admin = isAdminDeveloper(snap.name) || isAdminDeveloper(key);
    upsert(key, admin ? 5 : 2, snap);
  }

  return Array.from(candidates.values())
    .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.order - b.order))
    .slice(0, maxTeammates)
    .map((entry) => entry.snapshot);
}

export function raceWithTimeout<T>(promise: Promise<T>, timeoutMs: number, fallbackValue: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      timer = null;
      resolve(fallbackValue);
    }, Math.max(0, timeoutMs));
  });
  return Promise.race([
    promise.finally(() => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    }),
    timeoutPromise,
  ]);
}

export interface BoundedQueueEnqueueOptions {
  /** Max time to wait for prior queued ops before starting this op (default: opTimeoutMs). */
  maxQueueWaitMs?: number;
  /** Max time this op itself may hold the queue slot (default: queue's defaultOpTimeoutMs). */
  opTimeoutMs?: number;
}

/**
 * Serializes async cloud operations while guaranteeing that a stalled/never-settling
 * operation (e.g., an offline Firestore write) can NEVER deadlock later saves or Save & Leave.
 */
export function createBoundedAsyncQueue(defaultOpTimeoutMs = 10_000) {
  let tail: Promise<void> = Promise.resolve();

  const enqueue = <T,>(
    op: () => Promise<T>,
    options?: BoundedQueueEnqueueOptions
  ): Promise<T> => {
    const opTimeoutMs = Math.max(50, options?.opTimeoutMs ?? defaultOpTimeoutMs);
    const maxQueueWaitMs = Math.max(50, options?.maxQueueWaitMs ?? opTimeoutMs);

    const prevTail = tail;
    const readyToStart = raceWithTimeout(prevTail, maxQueueWaitMs, undefined);

    const resultPromise = readyToStart.then(() => op());

    // Advance tail with a hard upper bound once this op starts so a hung `op()` can never wedge future callers.
    const settledOrTimedOut = readyToStart.then(() =>
      raceWithTimeout(
        resultPromise.then(
          () => undefined,
          () => undefined
        ),
        opTimeoutMs,
        undefined
      )
    );
    tail = settledOrTimedOut;

    return resultPromise;
  };

  return { enqueue };
}

