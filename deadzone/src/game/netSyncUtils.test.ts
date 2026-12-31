import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_PLAYER_STATE_P2P_MS,
  BASE_PLAYER_STATE_RELAY_MS,
  BASE_WORLD_SNAPSHOT_MS,
  computeAdaptiveSyncIntervals,
  computeExtrapolationLeadSec,
  estimateJitterSafeVelocity,
  isVolatileFastPayload,
  MIN_WORLD_SNAPSHOT_BURST_MS,
  shouldDropFastFrameForBackpressure,
  shouldFlushWorldSnapshot,
} from './netSyncUtils';

test('computeAdaptiveSyncIntervals delivers 30Hz snapshots under healthy load and backs off under congestion', () => {
  const p2pHealthy = computeAdaptiveSyncIntervals(false, 0);
  assert.equal(p2pHealthy.worldSnapshotMs, BASE_WORLD_SNAPSHOT_MS);
  assert.equal(p2pHealthy.worldBurstFloorMs, MIN_WORLD_SNAPSHOT_BURST_MS);
  assert.equal(p2pHealthy.playerStateMs, BASE_PLAYER_STATE_P2P_MS);

  const relayHealthy = computeAdaptiveSyncIntervals(true, 1024);
  assert.equal(relayHealthy.worldSnapshotMs, BASE_WORLD_SNAPSHOT_MS);
  assert.equal(relayHealthy.playerStateMs, BASE_PLAYER_STATE_RELAY_MS);

  const warn = computeAdaptiveSyncIntervals(true, 32 * 1024);
  assert.ok(warn.worldSnapshotMs > BASE_WORLD_SNAPSHOT_MS);
  assert.ok(warn.playerStateMs >= BASE_PLAYER_STATE_RELAY_MS);

  const high = computeAdaptiveSyncIntervals(false, 80 * 1024);
  assert.ok(high.worldSnapshotMs > warn.worldSnapshotMs);
  assert.ok(high.playerStateMs > warn.playerStateMs);
});

test('shouldFlushWorldSnapshot coalesces multi-event bursts within 22ms while flushing forceFull immediately', () => {
  // Force full always flushes even 1ms later
  assert.equal(
    shouldFlushWorldSnapshot({
      nowMs: 1001,
      lastSentMs: 1000,
      forceFull: true,
      dirty: false,
      worldSnapshotMs: 33,
      worldBurstFloorMs: 22,
    }),
    true
  );

  // Dirty burst within 10ms is coalesced (prevents 10x RPG/shotgun storm)
  assert.equal(
    shouldFlushWorldSnapshot({
      nowMs: 1010,
      lastSentMs: 1000,
      forceFull: false,
      dirty: true,
      worldSnapshotMs: 33,
      worldBurstFloorMs: 22,
    }),
    false
  );

  // Dirty burst flushes promptly once burst floor (22ms) is reached
  assert.equal(
    shouldFlushWorldSnapshot({
      nowMs: 1022,
      lastSentMs: 1000,
      forceFull: false,
      dirty: true,
      worldSnapshotMs: 33,
      worldBurstFloorMs: 22,
    }),
    true
  );

  // Steady heartbeat waits for full 33ms tick
  assert.equal(
    shouldFlushWorldSnapshot({
      nowMs: 1025,
      lastSentMs: 1000,
      forceFull: false,
      dirty: false,
      worldSnapshotMs: 33,
      worldBurstFloorMs: 22,
    }),
    false
  );
  assert.equal(
    shouldFlushWorldSnapshot({
      nowMs: 1033,
      lastSentMs: 1000,
      forceFull: false,
      dirty: false,
      worldSnapshotMs: 33,
      worldBurstFloorMs: 22,
    }),
    true
  );
});

test('estimateJitterSafeVelocity uses host velocity and suppresses bunched-packet spikes', () => {
  // Authoritative host velocity takes precedence
  const fromHost = estimateJitterSafeVelocity({
    prevVx: 0,
    prevVz: 0,
    dx: 10,
    dz: -10,
    dtSec: 0.002,
    hostVx: 4.5,
    hostVz: -3.2,
  });
  assert.deepEqual(fromHost, { vx: 4.5, vz: -3.2 });

  // Bunched frames (<16ms) keep prior smoothed velocity instead of spiking to ±18
  const bunched = estimateJitterSafeVelocity({
    prevVx: 3,
    prevVz: -2,
    dx: 0.5,
    dz: -0.5,
    dtSec: 0.005,
  });
  assert.deepEqual(bunched, { vx: 3, vz: -2 });

  // Stale gap (>400ms) resets velocity cleanly to 0
  const stale = estimateJitterSafeVelocity({
    prevVx: 6,
    prevVz: 6,
    dx: 1,
    dz: 1,
    dtSec: 0.6,
  });
  assert.deepEqual(stale, { vx: 0, vz: 0 });
});

test('computeExtrapolationLeadSec and backpressure helpers behave safely', () => {
  assert.equal(computeExtrapolationLeadSec(0), 0);
  assert.equal(computeExtrapolationLeadSec(0.03), 0.03);
  const decayed = computeExtrapolationLeadSec(0.065);
  assert.ok(decayed >= 0.045 && decayed <= 0.065);

  assert.equal(shouldDropFastFrameForBackpressure(10 * 1024), false);
  assert.equal(shouldDropFastFrameForBackpressure(100 * 1024), true);

  assert.equal(isVolatileFastPayload({ type: 'world:snapshot' }), true);
  assert.equal(isVolatileFastPayload({ type: 'player:state' }), true);
  assert.equal(isVolatileFastPayload({ type: 'combat:shoot_fx' }), true);
  assert.equal(isVolatileFastPayload({ type: 'room:state' }), false);
  assert.equal(isVolatileFastPayload({ type: 'coop:chat' }), false);
});
