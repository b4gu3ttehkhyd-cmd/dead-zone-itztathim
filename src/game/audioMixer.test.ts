import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_VOLUME_CATEGORIES,
  DEFAULT_AUDIO_VOLUMES,
  GAME_UPDATE_NUMBER,
  GAME_VERSION_LABEL,
  sanitizeAudioVolumes,
} from './config';

test('GAME_UPDATE_NUMBER is updated to 78', () => {
  assert.equal(GAME_UPDATE_NUMBER, 78);
  assert.equal(GAME_VERSION_LABEL, 'v.78');
});

test('sanitizeAudioVolumes clamps, rounds, and falls back safely for every audio category', () => {
  assert.deepEqual(sanitizeAudioVolumes(null), DEFAULT_AUDIO_VOLUMES);
  assert.deepEqual(sanitizeAudioVolumes('invalid'), DEFAULT_AUDIO_VOLUMES);

  const sanitized = sanitizeAudioVolumes({
    master: 145,
    music: -20,
    weapons: 62.7,
    monsters: '48',
    explosions: Number.NaN,
    ambience: 0,
    ui: 35.2,
  });

  assert.deepEqual(sanitized, {
    master: 100,
    music: 0,
    weapons: 63,
    monsters: 48,
    explosions: 100,
    ambience: 0,
    ui: 35,
  });
});

test('AUDIO_VOLUME_CATEGORIES covers all 7 mixer channels', () => {
  const ids = AUDIO_VOLUME_CATEGORIES.map((c) => c.id);
  assert.deepEqual(ids, ['master', 'music', 'weapons', 'monsters', 'explosions', 'ambience', 'ui']);
});
