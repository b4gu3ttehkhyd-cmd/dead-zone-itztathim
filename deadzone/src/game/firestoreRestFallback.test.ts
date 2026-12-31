import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGlobalChatCommitBody,
  buildLeaderboardCommitBody,
  buildOnlineCommitBody,
  decodeFirestoreFields,
  decodeFirestoreValue,
  encodeFirestoreValue,
  extractFirestoreDocId,
  mergeLeaderboardLists,
  parseCoopLeaderboardRestRows,
  parseGlobalChatRestRows,
  parseLeaderboardRestRows,
  parseOnlineRestRows,
  shouldWriteFirestorePresence,
} from './firestoreRestFallback';
import type { LeaderboardEntry } from './config';

test('decodeFirestoreValue handles primitives, timestamps, arrays, and maps', () => {
  assert.equal(decodeFirestoreValue({ stringValue: 'Itztathim' }), 'Itztathim');
  assert.equal(decodeFirestoreValue({ integerValue: '4118548' }), 4118548);
  assert.equal(decodeFirestoreValue({ doubleValue: 12.5 }), 12.5);
  assert.equal(decodeFirestoreValue({ booleanValue: true }), true);
  assert.equal(decodeFirestoreValue({ nullValue: null }), null);
  assert.equal(
    decodeFirestoreValue({ timestampValue: '2026-12-01T23:00:00.000Z' }),
    Date.parse('2026-12-01T23:00:00.000Z')
  );
  assert.deepEqual(
    decodeFirestoreValue({
      arrayValue: { values: [{ stringValue: 'creator' }, { stringValue: 'og_tester' }] },
    }),
    ['creator', 'og_tester']
  );
  assert.deepEqual(
    decodeFirestoreFields({
      a: { integerValue: '7' },
      b: { mapValue: { fields: { nested: { booleanValue: false } } } },
    }),
    { a: 7, b: { nested: false } }
  );
});

test('encodeFirestoreValue encodes nulls, integers, doubles, arrays, and objects', () => {
  assert.deepEqual(encodeFirestoreValue(null), { nullValue: null });
  assert.deepEqual(encodeFirestoreValue(42), { integerValue: '42' });
  assert.deepEqual(encodeFirestoreValue(3.5), { doubleValue: 3.5 });
  assert.deepEqual(encodeFirestoreValue(true), { booleanValue: true });
  assert.deepEqual(encodeFirestoreValue(['creator']), {
    arrayValue: { values: [{ stringValue: 'creator' }] },
  });
});

test('extractFirestoreDocId returns trailing document id segment', () => {
  assert.equal(
    extractFirestoreDocId('projects/p/databases/d/documents/leaderboard/uid_123'),
    'uid_123'
  );
  assert.equal(extractFirestoreDocId('uid_456'), 'uid_456');
  assert.equal(extractFirestoreDocId(undefined), '');
});

test('parseLeaderboardRestRows filters zero scores, extracts titles, and sorts descending', () => {
  const rows = [
    {
      readTime: '2026-12-01T23:10:00.000Z',
      document: {
        name: 'projects/p/databases/d/documents/leaderboard/u1',
        fields: {
          uid: { stringValue: 'u1' },
          displayName: { stringValue: 'Itztathim' },
          usernameKey: { stringValue: 'itztathim' },
          bestScore: { integerValue: '4118548' },
          bestWave: { integerValue: '100' },
          bestKills: { integerValue: '5500' },
          totalKills: { integerValue: '9999' },
          gamesPlayed: { integerValue: '20' },
          equippedTitles: { arrayValue: { values: [{ stringValue: 'vanguard' }] } },
          updatedAt: { timestampValue: '2026-12-01T22:00:00.000Z' },
        },
      },
    },
    {
      readTime: '2026-12-01T23:10:00.000Z',
      document: {
        name: 'projects/p/databases/d/documents/leaderboard/u2',
        fields: {
          uid: { stringValue: 'u2' },
          displayName: { stringValue: 'Carson gay' },
          usernameKey: { stringValue: 'carson_gay' },
          bestScore: { integerValue: '24634883' },
          bestWave: { integerValue: '469' },
          bestKills: { integerValue: '12345' },
          totalKills: { integerValue: '25000' },
          gamesPlayed: { integerValue: '40' },
          updatedAt: { timestampValue: '2026-12-01T22:05:00.000Z' },
        },
      },
    },
    {
      readTime: '2026-12-01T23:10:00.000Z',
      document: {
        name: 'projects/p/databases/d/documents/leaderboard/u3',
        fields: {
          uid: { stringValue: 'u3' },
          displayName: { stringValue: 'ZeroScore' },
          bestScore: { integerValue: '0' },
        },
      },
    },
  ];

  const parsed = parseLeaderboardRestRows(rows);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].displayName, 'Carson gay');
  assert.equal(parsed[0].bestScore, 24634883);
  assert.equal(parsed[1].displayName, 'Itztathim');
  assert.equal(parsed[1].bestWave, 100);
  assert.deepEqual(parsed[1].equippedTitles, ['vanguard']);
});

test('mergeLeaderboardLists deduplicates by uid and keeps higher score', () => {
  const base: LeaderboardEntry = {
    uid: 'u1',
    displayName: 'Itztathim',
    usernameKey: 'itztathim',
    equippedTitle: null,
    equippedTitles: [],
    bestScore: 2300000,
    bestWave: 100,
    bestKills: 3000,
    totalKills: 5000,
    gamesPlayed: 10,
    updatedAtMs: 1000,
  };
  const newer: LeaderboardEntry = { ...base, bestScore: 4118548, updatedAtMs: 2000 };
  const other: LeaderboardEntry = { ...base, uid: 'u2', displayName: 'John', usernameKey: 'john', bestScore: 9289954 };

  const merged = mergeLeaderboardLists([newer, other], [base]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].uid, 'u2');
  assert.equal(merged[1].uid, 'u1');
  assert.equal(merged[1].bestScore, 4118548);
});

test('parseOnlineRestRows anchors serverNowMs from Firestore readTime to eliminate clock skew', () => {
  const readIso = '2026-12-01T23:15:00.000Z';
  const playerIso = '2026-12-01T23:14:48.000Z';
  const rows = [
    {
      readTime: readIso,
      document: {
        name: 'projects/p/databases/d/documents/online/player_1',
        fields: {
          uid: { stringValue: 'player_1' },
          displayName: { stringValue: 'Justin' },
          status: { stringValue: 'solo' },
          wave: { integerValue: '14' },
          mapStage: { integerValue: '2' },
          coopRoomCode: { nullValue: null },
          coopPlayers: { integerValue: '0' },
          coopMaxPlayers: { integerValue: '4' },
          coopIsHost: { booleanValue: false },
          updatedAt: { timestampValue: playerIso },
        },
      },
    },
  ];

  const res = parseOnlineRestRows(rows, 12345);
  assert.equal(res.serverNowMs, Date.parse(readIso));
  assert.equal(res.players.length, 1);
  assert.equal(res.players[0].displayName, 'Justin');
  assert.equal(res.players[0].status, 'solo');
  assert.equal(res.players[0].wave, 14);
  assert.equal(res.serverNowMs - res.players[0].updatedAtMs, 12_000);
});

test('parseCoopLeaderboardRestRows and parseGlobalChatRestRows decode documents cleanly', () => {
  const coopRows = parseCoopLeaderboardRestRows([
    {
      document: {
        name: 'projects/p/databases/d/documents/coopLeaderboard/run_99',
        fields: {
          hostUid: { stringValue: 'h1' },
          hostName: { stringValue: 'John' },
          combinedScore: { integerValue: '50000' },
          updatedAt: { timestampValue: '2026-12-01T22:00:00.000Z' },
        },
      },
    },
  ]);
  assert.equal(coopRows.length, 1);
  assert.equal(coopRows[0].id, 'run_99');
  assert.equal(coopRows[0].combinedScore, 50000);

  const chatRows = parseGlobalChatRestRows([
    {
      document: {
        name: 'projects/p/databases/d/documents/globalChat/msg_1',
        fields: {
          uid: { stringValue: 'u1' },
          displayName: { stringValue: 'Viper4940' },
          text: { stringValue: 'hello squad' },
          createdAt: { timestampValue: '2026-12-01T22:00:00.000Z' },
        },
      },
    },
  ]);
  assert.equal(chatRows.length, 1);
  assert.equal(chatRows[0].id, 'msg_1');
  assert.equal(chatRows[0].text, 'hello squad');
});

test('commit builders emit exact REQUEST_TIME transforms and schema fields', () => {
  const onlineBody = buildOnlineCommitBody(
    {
      uid: 'u1',
      displayName: 'Viper4940',
      equippedTitle: null,
      equippedTitles: [],
      status: 'menu',
      wave: 1,
      mapStage: 1,
      coopRoomCode: null,
      coopPlayers: 0,
      coopMaxPlayers: 4,
      coopIsHost: false,
    },
    'projects/p/databases/d'
  ) as { writes: Array<{ update: { name: string; fields: Record<string, unknown> }; updateTransforms: Array<{ fieldPath: string; setToServerValue: string }> }> };

  assert.equal(onlineBody.writes[0].update.name, 'projects/p/databases/d/documents/online/u1');
  assert.equal(onlineBody.writes[0].updateTransforms[0].fieldPath, 'updatedAt');
  assert.equal(onlineBody.writes[0].updateTransforms[0].setToServerValue, 'REQUEST_TIME');
  assert.equal('updatedAt' in onlineBody.writes[0].update.fields, false);

  const chatBody = buildGlobalChatCommitBody(
    {
      id: 'msg_abc',
      uid: 'u1',
      displayName: 'Viper4940',
      equippedTitle: null,
      equippedTitles: [],
      text: 'gg',
    },
    'projects/p/databases/d'
  ) as { writes: Array<{ currentDocument: { exists: boolean }; updateTransforms: Array<{ fieldPath: string }> }> };
  assert.equal(chatBody.writes[0].currentDocument.exists, false);
  assert.equal(chatBody.writes[0].updateTransforms[0].fieldPath, 'createdAt');

  const lbBody = buildLeaderboardCommitBody(
    {
      uid: 'u1',
      displayName: 'Viper4940',
      usernameKey: 'viper4940',
      equippedTitle: null,
      equippedTitles: [],
      bestScore: 1500,
      bestWave: 5,
      bestKills: 45,
      totalKills: 45,
      gamesPlayed: 1,
    },
    '2026-11-01T00:00:00.000Z',
    'projects/p/databases/d'
  ) as { writes: Array<{ update: { fields: Record<string, unknown> } }> };
  assert.deepEqual(lbBody.writes[0].update.fields.resetAt, {
    timestampValue: '2026-11-01T00:00:00.000Z',
  });
});

test('shouldWriteFirestorePresence writes immediately on state transitions and skips unchanged pings until 5-min safety keepalive', () => {
  const t0 = 1_000_000;
  const menuSig = 'u1|Viper4940||menu|1|1||0|0';
  const soloSig = 'u1|Viper4940||solo|1|1||0|0';
  const coopHostSig = 'u1|Viper4940||coop_lobby|1|1|ABCD1|1|1';

  // Initial come-online writes immediately
  assert.equal(shouldWriteFirestorePresence('', 0, menuSig, t0), true);
  // Sitting in menu after 45s or 4m59s does NOT write
  assert.equal(shouldWriteFirestorePresence(menuSig, t0, menuSig, t0 + 45_000), false);
  assert.equal(shouldWriteFirestorePresence(menuSig, t0, menuSig, t0 + 299_000), false);
  // Starting a solo game writes immediately
  assert.equal(shouldWriteFirestorePresence(menuSig, t0, soloSig, t0 + 10_000), true);
  // Returning to menu writes immediately
  assert.equal(shouldWriteFirestorePresence(soloSig, t0 + 10_000, menuSig, t0 + 25_000), true);
  // Hosting a co-op room writes immediately
  assert.equal(shouldWriteFirestorePresence(menuSig, t0 + 25_000, coopHostSig, t0 + 30_000), true);
  // Safety keep-alive fires after 5 full minutes of unchanged state
  assert.equal(shouldWriteFirestorePresence(menuSig, t0, menuSig, t0 + 300_000), true);
});

