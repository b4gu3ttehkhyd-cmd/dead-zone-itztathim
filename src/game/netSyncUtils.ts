/**
 * Pure Co-op synchronization scheduling, adaptive tick-rate control,
 * backpressure guards, and jitter-resistant velocity extrapolation utilities.
 */

export const BASE_WORLD_SNAPSHOT_MS = 33; // ~30 Hz (upgraded from 45ms / ~22 Hz)
export const MIN_WORLD_SNAPSHOT_BURST_MS = 22; // ~45 Hz burst floor for event-triggered flushes (coalesces multi-hit/explosion storms)
export const BASE_PLAYER_STATE_P2P_MS = 22; // ~45 Hz on direct WebRTC P2P
export const BASE_PLAYER_STATE_RELAY_MS = 30; // ~33 Hz on /ws server relay
export const FAST_BACKPRESSURE_WARN_BYTES = 24 * 1024;
export const FAST_BACKPRESSURE_HIGH_BYTES = 64 * 1024;
export const FAST_BACKPRESSURE_DROP_BYTES = 80 * 1024;

export interface AdaptiveSyncIntervals {
  worldSnapshotMs: number;
  worldBurstFloorMs: number;
  playerStateMs: number;
}

/**
 * Compute adaptive Co-op sync intervals based on transport type (P2P vs /ws relay)
 * and current socket/DataChannel buffered bytes so healthy links run at high tick
 * rates while congested links back off cleanly without bufferbloat lag.
 */
export function computeAdaptiveSyncIntervals(
  usingRelay: boolean,
  maxBufferedBytes: number
): AdaptiveSyncIntervals {
  const buffered = Number.isFinite(maxBufferedBytes) && maxBufferedBytes > 0 ? maxBufferedBytes : 0;
  const basePlayerMs = usingRelay ? BASE_PLAYER_STATE_RELAY_MS : BASE_PLAYER_STATE_P2P_MS;

  if (buffered >= FAST_BACKPRESSURE_HIGH_BYTES) {
    return {
      worldSnapshotMs: 62, // ~16 Hz while draining congestion
      worldBurstFloorMs: 45,
      playerStateMs: 48, // ~21 Hz
    };
  }
  if (buffered >= FAST_BACKPRESSURE_WARN_BYTES) {
    return {
      worldSnapshotMs: 46, // ~22 Hz
      worldBurstFloorMs: 32,
      playerStateMs: Math.max(basePlayerMs, 36), // ~28 Hz
    };
  }
  return {
    worldSnapshotMs: BASE_WORLD_SNAPSHOT_MS, // ~30 Hz
    worldBurstFloorMs: MIN_WORLD_SNAPSHOT_BURST_MS, // ~45 Hz event flush floor
    playerStateMs: basePlayerMs, // ~45 Hz P2P / ~33 Hz relay
  };
}

/**
 * Decide whether a queued/triggered world snapshot should flush right now.
 * Prevents single-frame shotgun/explosion/nuke storms from serializing 10+ full
 * world snapshots in 1ms while keeping event updates responsive (<22ms).
 */
export function shouldFlushWorldSnapshot(params: {
  nowMs: number;
  lastSentMs: number;
  forceFull: boolean;
  dirty: boolean;
  worldSnapshotMs: number;
  worldBurstFloorMs: number;
}): boolean {
  if (params.forceFull) return true;
  const elapsed = params.nowMs - params.lastSentMs;
  if (elapsed < 0) return true; // clock guard
  if (params.dirty) {
    return elapsed >= params.worldBurstFloorMs;
  }
  return elapsed >= params.worldSnapshotMs;
}

/**
 * Returns true if a volatile high-frequency frame (world:snapshot, player:state, combat:shoot_fx)
 * should be skipped because the transport send buffer is already backed up.
 */
export function shouldDropFastFrameForBackpressure(
  bufferedBytes: number,
  thresholdBytes = FAST_BACKPRESSURE_DROP_BYTES
): boolean {
  return Number.isFinite(bufferedBytes) && bufferedBytes > thresholdBytes;
}

/**
 * Estimate smooth entity velocity from incoming snapshot delta while suppressing
 * packet-bunching spikes (when two packets arrive <16ms apart on jittery Wi-Fi).
 */
export function estimateJitterSafeVelocity(params: {
  prevVx: number;
  prevVz: number;
  dx: number;
  dz: number;
  dtSec: number;
  hostVx?: number;
  hostVz?: number;
  maxSpeed?: number;
}): { vx: number; vz: number } {
  const cap = params.maxSpeed ?? 18;
  const clamp = (v: number) => Math.max(-cap, Math.min(cap, v));

  // Prefer authoritative host velocity whenever supplied in the snapshot
  if (
    typeof params.hostVx === 'number' &&
    Number.isFinite(params.hostVx) &&
    typeof params.hostVz === 'number' &&
    Number.isFinite(params.hostVz)
  ) {
    return { vx: clamp(params.hostVx), vz: clamp(params.hostVz) };
  }

  // Suppress spikes from bunched frames (<16ms apart) by retaining prior smoothed velocity
  if (params.dtSec < 0.016) {
    return { vx: clamp(params.prevVx), vz: clamp(params.prevVz) };
  }

  // Reset velocity after long stalls (>400ms) so entities don't launch across the arena
  if (params.dtSec > 0.4) {
    return { vx: 0, vz: 0 };
  }

  const rawVx = clamp(params.dx / params.dtSec);
  const rawVz = clamp(params.dz / params.dtSec);
  return {
    vx: params.prevVx * 0.45 + rawVx * 0.55,
    vz: params.prevVz * 0.45 + rawVz * 0.55,
  };
}

/**
 * Compute smooth velocity lead distance with automatic decay so entities glide
 * cleanly between snapshots and decelerate smoothly instead of rubber-banding
 * during transient packet loss.
 */
export function computeExtrapolationLeadSec(
  ageSec: number,
  maxLeadSec = 0.065,
  decayStartSec = 0.045
): number {
  if (!Number.isFinite(ageSec) || ageSec <= 0) return 0;
  const clamped = Math.min(maxLeadSec, ageSec);
  if (clamped <= decayStartSec) return clamped;
  const over = clamped - decayStartSec;
  const span = Math.max(0.001, maxLeadSec - decayStartSec);
  const decay = Math.max(0, 1 - over / span);
  return decayStartSec + over * decay;
}

const FAST_RELAY_PAYLOAD_TYPES = new Set<string>([
  'world:snapshot',
  'player:state',
  'combat:shoot_fx',
]);

/**
 * Identify volatile high-frequency Co-op messages that can safely be dropped
 * per-guest on the relay server when that specific guest's socket buffer is congested.
 */
export function isVolatileFastPayload(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const t = (payload as { type?: unknown }).type;
  return typeof t === 'string' && FAST_RELAY_PAYLOAD_TYPES.has(t);
}
