import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_TITLES,
  PLAYER_TITLE_CATEGORY,
  PLAYER_TITLE_ORDER,
  getUnlockedPlayerTitles,
  isPlayerTitleUnlocked,
  sanitizePlayerTitleId,
  sanitizePlayerTitles,
  type PersistentStats,
} from './config';

function makeStats(overrides: Partial<PersistentStats> = {}): PersistentStats {
  return {
    bestScore: 0,
    bestWave: 1,
    bestKills: 0,
    totalKills: 0,
    gamesPlayed: 0,
    weaponKills: {},
    weaponHeadshots: {},
    ...overrides,
  };
}

test('every title in PLAYER_TITLE_ORDER is uniquely defined, categorized, and Firestore-safe', () => {
  const unique = new Set(PLAYER_TITLE_ORDER);
  assert.equal(unique.size, PLAYER_TITLE_ORDER.length, 'PLAYER_TITLE_ORDER must not contain duplicates');
  assert.equal(
    PLAYER_TITLE_ORDER.length,
    Object.keys(PLAYER_TITLES).length,
    'PLAYER_TITLE_ORDER must include every entry in PLAYER_TITLES'
  );
  for (const id of PLAYER_TITLE_ORDER) {
    assert.match(id, /^[a-z0-9_]{1,32}$/, `Title ID "${id}" must satisfy Firestore regex`);
    assert.ok(PLAYER_TITLES[id], `Missing definition for ${id}`);
    assert.ok(PLAYER_TITLE_CATEGORY[id], `Missing category for ${id}`);
  }
});

test('wave titles scale up to Wave 1,000 cleanly', () => {
  const waveMilestones: Array<[keyof typeof PLAYER_TITLES, number]> = [
    ['wave_500', 500],
    ['wave_550', 550],
    ['wave_600', 600],
    ['wave_650', 650],
    ['wave_700', 700],
    ['wave_750', 750],
    ['wave_800', 800],
    ['wave_850', 850],
    ['wave_900', 900],
    ['wave_950', 950],
    ['wave_1000', 1000],
  ];

  for (const [id, target] of waveMilestones) {
    assert.equal(PLAYER_TITLE_CATEGORY[id], 'waves');
    assert.equal(isPlayerTitleUnlocked(id, makeStats({ bestWave: target - 1 })), false);
    assert.equal(isPlayerTitleUnlocked(id, makeStats({ bestWave: target })), true);
    const prog = PLAYER_TITLES[id].getProgress(makeStats({ bestWave: target }));
    assert.equal(prog.pct, 100);
    assert.equal(prog.target, target);
  }
});

test('kill titles scale up to 100,000 total kills and 10,000 single-game kills', () => {
  const totalKillMilestones: Array<[keyof typeof PLAYER_TITLES, number]> = [
    ['kills_15k', 15_000],
    ['kills_35k', 35_000],
    ['kills_65k', 65_000],
    ['kills_75k', 75_000],
    ['kills_100k', 100_000],
  ];

  for (const [id, target] of totalKillMilestones) {
    assert.equal(PLAYER_TITLE_CATEGORY[id], 'kills');
    assert.equal(isPlayerTitleUnlocked(id, makeStats({ totalKills: target - 1 })), false);
    assert.equal(isPlayerTitleUnlocked(id, makeStats({ totalKills: target })), true);
    assert.equal(PLAYER_TITLES[id].getProgress(makeStats({ totalKills: target })).pct, 100);
  }

  assert.equal(isPlayerTitleUnlocked('game_kills_5k', makeStats({ bestKills: 4_999 })), false);
  assert.equal(isPlayerTitleUnlocked('game_kills_5k', makeStats({ bestKills: 5_000 })), true);
  assert.equal(isPlayerTitleUnlocked('game_kills_10k', makeStats({ bestKills: 9_999 })), false);
  assert.equal(isPlayerTitleUnlocked('game_kills_10k', makeStats({ bestKills: 10_000 })), true);
});

test('points titles scale up to 1,000,000,000 (1B) points', () => {
  const pointMilestones: Array<[keyof typeof PLAYER_TITLES, number]> = [
    ['score_250k', 250_000],
    ['score_500k', 500_000],
    ['score_25m', 25_000_000],
    ['score_50m', 50_000_000],
    ['score_100m', 100_000_000],
    ['score_250m', 250_000_000],
    ['score_500m', 500_000_000],
    ['score_750m', 750_000_000],
    ['score_1b', 1_000_000_000],
  ];

  for (const [id, target] of pointMilestones) {
    assert.equal(PLAYER_TITLE_CATEGORY[id], 'points');
    assert.equal(isPlayerTitleUnlocked(id, makeStats({ bestScore: target - 1 })), false);
    assert.equal(isPlayerTitleUnlocked(id, makeStats({ bestScore: target })), true);
    assert.equal(PLAYER_TITLES[id].getProgress(makeStats({ bestScore: target })).pct, 100);
  }
});

test('sanitizePlayerTitles accepts new high-tier titles and respects max equipped limit', () => {
  assert.equal(sanitizePlayerTitleId('wave_1000'), 'wave_1000');
  assert.equal(sanitizePlayerTitleId('kills_100k'), 'kills_100k');
  assert.equal(sanitizePlayerTitleId('score_1b'), 'score_1b');
  assert.deepEqual(sanitizePlayerTitles(['wave_1000', 'score_1b', 'kills_100k']), ['wave_1000', 'score_1b']);

  const maxed = getUnlockedPlayerTitles(
    makeStats({
      gamesPlayed: 5,
      bestWave: 1000,
      totalKills: 100_000,
      bestKills: 10_000,
      bestScore: 1_000_000_000,
      weaponHeadshots: { p17: 300 },
    })
  );
  assert.equal(maxed.length, PLAYER_TITLE_ORDER.length);
});
