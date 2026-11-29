/**
 * Payload-First Security Rule Verification Spec for Dead Zone 3D
 * Verifies the 12 adversarial "Dirty Dozen" payloads against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actorUid: string | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Profile Read',
    actorUid: null,
    operation: 'get',
    path: '/profiles/alice_uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User Profile Read',
    actorUid: 'bob_uid',
    operation: 'get',
    path: '/profiles/alice_uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Profile Collection Scrape',
    actorUid: 'bob_uid',
    operation: 'list',
    path: '/profiles',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity Spoofing on Profile Create',
    actorUid: 'bob_uid',
    operation: 'create',
    path: '/profiles/bob_uid',
    payload: { uid: 'alice_uid', displayName: 'Bob', usernameKey: 'bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection on Profile Update',
    actorUid: 'bob_uid',
    operation: 'update',
    path: '/profiles/bob_uid',
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable Field Tampering (usernameKey / createdAt)',
    actorUid: 'bob_uid',
    operation: 'update',
    path: '/profiles/bob_uid',
    payload: { usernameKey: 'hijacked_name' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Forged Client Timestamp on Profile Create',
    actorUid: 'bob_uid',
    operation: 'create',
    path: '/profiles/bob_uid',
    payload: {
      uid: 'bob_uid',
      displayName: 'Bob',
      usernameKey: 'bob',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-User Leaderboard Overwrite',
    actorUid: 'bob_uid',
    operation: 'update',
    path: '/leaderboard/alice_uid',
    payload: { bestScore: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Leaderboard Value Poisoning (Negative/Overflow Score)',
    actorUid: 'bob_uid',
    operation: 'update',
    path: '/leaderboard/bob_uid',
    payload: { bestScore: -100, bestWave: 9999999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Oversized Display Name Poisoning',
    actorUid: 'bob_uid',
    operation: 'create',
    path: '/leaderboard/bob_uid',
    payload: { uid: 'bob_uid', displayName: 'A'.repeat(500), usernameKey: 'bob', bestScore: 10 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Username Hijacking via Update',
    actorUid: 'bob_uid',
    operation: 'update',
    path: '/usernames/alice',
    payload: { uid: 'bob_uid', displayName: 'Bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Username Collection Enumeration',
    actorUid: 'bob_uid',
    operation: 'list',
    path: '/usernames',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Cross-User Presence Hijack',
    actorUid: 'bob_uid',
    operation: 'update',
    path: '/online/alice_uid',
    payload: { uid: 'alice_uid', status: 'menu' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Presence Room Code & Status Poisoning',
    actorUid: 'bob_uid',
    operation: 'create',
    path: '/online/bob_uid',
    payload: {
      uid: 'bob_uid',
      displayName: 'Bob',
      status: 'admin_hack',
      wave: 1,
      mapStage: 1,
      coopRoomCode: 'bad!code',
      coopPlayers: 1,
      coopMaxPlayers: 4,
      coopIsHost: true,
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 15,
    name: 'Non-Admin Version Spoofing on /appMeta/version',
    actorUid: 'bob_uid',
    operation: 'update',
    path: '/appMeta/version',
    payload: {
      latestUpdate: 9999,
      minSupportedUpdate: 9999,
      versionLabel: 'v.9999',
      headline: 'Fake forced update',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 16,
    name: 'AppMeta Collection Enumeration',
    actorUid: 'bob_uid',
    operation: 'list',
    path: '/appMeta',
    expected: 'PERMISSION_DENIED',
  },
];


