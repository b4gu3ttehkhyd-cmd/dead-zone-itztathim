import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SECTOR_SIM_THEMES,
  SPECTER_VISUAL_SPECS,
  validateSectorSimLayout,
  validateSpecterPixelMask,
} from './tacticalTheme.ts';
import {
  ABILITIES,
  MAP_NAMES,
  ZOMBIE_TYPES,
  type MapStage,
  type ZombieTypeKey,
} from './config.ts';

const ALL_STAGES: MapStage[] = [1, 2, 3, 4, 5, 6, 7];
const ALL_ARCHETYPES: ZombieTypeKey[] = [
  'shambler',
  'sprinter',
  'spitter',
  'healer',
  'leaper',
  'tank',
  'boss_overlord',
  'boss_necromancer',
  'boss_executioner',
];

test('all 9 Tactical Glitch Specter archetypes have valid 12x12 pixel masks', () => {
  for (const key of ALL_ARCHETYPES) {
    const res = validateSpecterPixelMask(key);
    assert.equal(res.valid, true, `Mask validation failed for ${key}: ${res.errors.join(', ')}`);
    assert.ok(SPECTER_VISUAL_SPECS[key].codename.length >= 4);
  }
});

test('all 7 Tactical Grid Simulation sectors pass spawn, centerpiece, and bounds checks', () => {
  for (const stage of ALL_STAGES) {
    const res = validateSectorSimLayout(stage);
    assert.equal(res.valid, true, `Layout validation failed for stage ${stage}: ${res.errors.join(', ')}`);
    const theme = SECTOR_SIM_THEMES[stage];
    assert.ok(theme.bunkers.length >= 4, `Stage ${stage} should have at least 4 tactical bunkers`);
    assert.ok(theme.traps.length >= 3, `Stage ${stage} should have at least 3 traps`);
    assert.ok(theme.zipLines.length >= 2, `Stage ${stage} should have at least 2 zip lines`);
    assert.ok(theme.jumpPads.length >= 2, `Stage ${stage} should have at least 2 jump pads`);
  }
});

test('every sector theme maintains distinct non-empty simulation identity', () => {
  const titles = new Set(ALL_STAGES.map((s) => SECTOR_SIM_THEMES[s].simTitle));
  assert.equal(titles.size, 7, 'Each of the 7 sectors must have a unique simulation title');
});

test('MAP_NAMES, ZOMBIE_TYPES, and flight control copy reflect Simulation Sectors, Specters, and [T] descent', () => {
  const expectedMapNames = [
    'Crimson Grid Command',
    'Containment Ring Grid',
    'Helix Telemetry Matrix',
    'Obsidian Fault Matrix',
    'Zero-Kelvin Vector',
    'Astrolabe Crucible',
    'Macro-Grid Horizon',
  ];
  assert.deepEqual(
    ALL_STAGES.map((s) => MAP_NAMES[s]),
    expectedMapNames
  );

  for (const key of ALL_ARCHETYPES) {
    const displayName = ZOMBIE_TYPES[key].name;
    assert.ok(!/zombie|shambler|necromancer|executioner|spitter/i.test(displayName), `Unexpected legacy enemy name: ${displayName}`);
  }

  assert.match(ABILITIES.flight.desc, /\[T\] Down/);
  assert.doesNotMatch(ABILITIES.flight.desc, /\[CTRL\]/i);
});
