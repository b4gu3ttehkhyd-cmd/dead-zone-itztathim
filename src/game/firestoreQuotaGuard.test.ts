import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createFirestoreQuotaGuard,
  deriveFallbackIdentityFromAuth,
  isFirestorePermissionDeniedError,
  isFirestoreQuotaError,
  isFirestoreTransientError,
} from './firestoreQuotaGuard.ts';

test('isFirestoreQuotaError detects resource-exhausted codes and Quota exceeded messages', () => {
  assert.equal(isFirestoreQuotaError({ code: 'resource-exhausted', message: 'Quota exceeded.' }), true);
  assert.equal(isFirestoreQuotaError(new Error('Quota exceeded.')), true);
  assert.equal(isFirestoreQuotaError(new Error('{"error":"Quota exceeded."}')), true);
  assert.equal(isFirestoreQuotaError({ code: 'permission-denied', message: 'Missing permissions' }), false);
});

test('isFirestoreTransientError detects quota, offline, and unavailable errors without matching permission-denied', () => {
  assert.equal(isFirestoreTransientError({ code: 'resource-exhausted' }), true);
  assert.equal(isFirestoreTransientError({ code: 'unavailable' }), true);
  assert.equal(isFirestoreTransientError(new Error('Failed to get document because the client is offline.')), true);
  assert.equal(isFirestoreTransientError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }), false);
  assert.equal(isFirestorePermissionDeniedError({ code: 'permission-denied' }), true);
});

test('createFirestoreQuotaGuard activates cooldown and expires cleanly', () => {
  const guard = createFirestoreQuotaGuard(60_000);
  assert.equal(guard.isQuotaCooldownActive(1000), false);

  guard.markQuotaExceeded(1000);
  assert.equal(guard.isQuotaCooldownActive(1500), true);
  assert.equal(guard.isQuotaCooldownActive(60_999), true);
  assert.equal(guard.isQuotaCooldownActive(61_000), false);

  guard.markQuotaExceeded(70_000);
  guard.reset();
  assert.equal(guard.isQuotaCooldownActive(70_500), false);
});

test('deriveFallbackIdentityFromAuth prioritizes server displayName, then Firebase displayName, then synthetic email', () => {
  assert.deepEqual(
    deriveFallbackIdentityFromAuth({
      serverDisplayName: 'Itztathim',
      serverUsernameKey: 'itztathim',
      authDisplayName: 'Ignored',
      authEmail: 'itztathim@deadzone3d.local',
    }),
    { displayName: 'Itztathim', usernameKey: 'itztathim' }
  );

  assert.deepEqual(
    deriveFallbackIdentityFromAuth({
      authDisplayName: 'Itztathim',
      authEmail: 'itztathim@deadzone3d.local',
    }),
    { displayName: 'Itztathim', usernameKey: 'itztathim' }
  );

  assert.deepEqual(
    deriveFallbackIdentityFromAuth({
      authDisplayName: null,
      authEmail: 'ghost_99@deadzone3d.local',
    }),
    { displayName: 'ghost_99', usernameKey: 'ghost_99' }
  );
});
