import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEME_WEAPONS_VFX,
  OPERATOR_VISUAL_SPECS,
  POOP_GUN_VFX,
  PROJECTILE_SIM_VFX,
  RAILGUN_SIM_VFX,
  SECTOR_SIM_THEMES,
  SPECTER_VISUAL_SPECS,
  WEAPON_THEME_PROFILES,
  computeElevationRampWaypoint,
  computePerimeterDoorWaypoint,
  getConnectedRampGoals,
  getWalkableGroundHeight,
  segmentIntersectsAABB3D,
  validateOperatorPixelMask,
  validateSectorSimLayout,
  validateSpecterPixelMask,
  validateWeaponThemeProfiles,
  type OperatorRole,
  type WalkableSurfaceSpec,
} from './tacticalTheme.ts';
import {
  ABILITIES,
  AMMO_MODS,
  getMapHalfExtent,
  getMapStageForWave,
  MAP_NAMES,
  WEAPON_ORDER,
  WEAPONS,
  ZOMBIE_TYPES,
  type MapStage,
  type ZombieTypeKey,
} from './config.ts';

const ALL_STAGES: MapStage[] = [1, 2, 3, 4, 5, 6, 7];
const ALL_ROLES: OperatorRole[] = ['player', 'admin', 'squadmate'];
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

test('player, admin, and squadmate operator specs have valid 12x12 tactical visor pixel masks', () => {
  for (const role of ALL_ROLES) {
    const res = validateOperatorPixelMask(role);
    assert.equal(res.valid, true, `Operator mask failed for ${role}: ${res.errors.join(', ')}`);
    assert.ok(OPERATOR_VISUAL_SPECS[role].codename.length >= 4);
  }
  // Admin retains distinctive Sovereign Gold secondary trim alongside dried-blood horror trim
  assert.equal(OPERATOR_VISUAL_SPECS.admin.secondaryWireHex, 0xfbbf24);
  assert.equal(OPERATOR_VISUAL_SPECS.player.wireHex, 0x9e2222);
});

test('all 22 weapons (including comedy & meme arsenal) have unique hotkeys and complete theme profiles', () => {
  const res = validateWeaponThemeProfiles(WEAPON_ORDER);
  assert.equal(res.valid, true, `Weapon profiles failed: ${res.errors.join(', ')}`);
  assert.equal(WEAPON_ORDER.length, 22);
  assert.equal(Object.keys(WEAPON_THEME_PROFILES).length, WEAPON_ORDER.length);
  const keyNums = new Set(WEAPON_ORDER.map((id) => WEAPONS[id].keyNum));
  assert.equal(keyNums.size, WEAPON_ORDER.length, 'Every weapon must have a unique hotkey label');
  assert.equal(WEAPON_THEME_PROFILES.railgun.shellStyle, 'none');
  assert.equal(WEAPON_THEME_PROFILES.rpg.shellStyle, 'none');
  assert.equal(WEAPON_THEME_PROFILES.poopgun.shellStyle, 'none');
  assert.equal(WEAPON_THEME_PROFILES.chickengun.shellStyle, 'none');
  assert.equal(WEAPON_THEME_PROFILES.vineboom.shellStyle, 'none');
  assert.equal(WEAPON_THEME_PROFILES.jupiter2011.shellStyle, 'none');
  assert.equal(WEAPON_THEME_PROFILES.shotgun.shellStyle, 'crimson_hull');
  assert.equal(WEAPONS.poopgun.isPoopGun, true);
  assert.equal(WEAPONS.poopgun.cost, 10000);
  assert.equal(WEAPONS.poopgun.keyNum, '=');
  assert.equal(WEAPONS.chickengun.isChickenGun, true);
  assert.equal(WEAPONS.chickengun.keyNum, '[');
  assert.equal(WEAPONS.vineboom.isVineBoom, true);
  assert.equal(WEAPONS.vineboom.keyNum, ']');
  assert.equal(WEAPONS.jupiter2011.isJupiterGun, true);
  assert.equal(WEAPONS.jupiter2011.keyNum, '\\');
  assert.equal(POOP_GUN_VFX.swirlBaseHex, 0x6b3e1b);
  assert.equal(MEME_WEAPONS_VFX.jupiterRedSpotHex, 0xdc2626);
  assert.equal(AMMO_MODS.none.hex, 0xdfd9c3);
  assert.equal(RAILGUN_SIM_VFX.beamPrimaryHex, 0xd99b43);
  assert.equal(PROJECTILE_SIM_VFX.rocketWarheadHex, 0x9e2222);
  assert.doesNotMatch(WEAPONS.railgun.desc, /cyan|blue/i);
});

test('all 7 Tactical Grid Simulation sectors pass spawn, centerpiece, non-overlap, and bounds checks', () => {
  for (const stage of ALL_STAGES) {
    const res = validateSectorSimLayout(stage);
    assert.equal(res.valid, true, `Layout validation failed for stage ${stage}: ${res.errors.join(', ')}`);
    const theme = SECTOR_SIM_THEMES[stage];
    assert.ok(theme.bunkers.length >= 3, `Stage ${stage} should have at least 3 tactical structures`);
    assert.ok(theme.traps.length >= 3, `Stage ${stage} should have at least 3 traps`);
    assert.ok(theme.zipLines.length >= 2, `Stage ${stage} should have at least 2 zip lines`);
    assert.ok(theme.jumpPads.length >= 2, `Stage ${stage} should have at least 2 jump pads`);
  }
});

test('Maps 1 through 7 have completely distinct asymmetric architectural layouts and bespoke archetypes', () => {
  const signatures = new Set<string>();
  const archetypes = new Set<string>();
  for (const stage of ALL_STAGES) {
    const bunkers = SECTOR_SIM_THEMES[stage].bunkers;
    const sig = bunkers
      .map((b) => `${b.cx},${b.cz},${b.w}x${b.d},${b.doorSide}`)
      .sort()
      .join('|');
    assert.equal(signatures.has(sig), false, `Stage ${stage} duplicates another map's building layout`);
    signatures.add(sig);
    for (const b of bunkers) {
      assert.ok(b.archetype, `Stage ${stage} building ${b.name} must define a distinct archetype`);
      assert.equal(archetypes.has(b.archetype!), false, `Duplicate archetype ${b.archetype} found on Stage ${stage}`);
      archetypes.add(b.archetype!);
    }
  }
  assert.equal(signatures.size, 7);
  // Shibuya Fog district: 175m x 175m, 16 enterable Tokyo buildings, all waves stay in Tokyo
  assert.equal(getMapHalfExtent(1), 87.5);
  assert.equal(SECTOR_SIM_THEMES[1].bunkers.length, 16);
  assert.ok(SECTOR_SIM_THEMES[1].bunkers.every((b) => b.archetype?.startsWith('tokyo_')));
  for (const wave of [1, 10, 11, 30, 61, 100]) {
    assert.equal(getMapStageForWave(wave), 1, `Wave ${wave} should stay in Shibuya Fog`);
  }
  assert.ok(SECTOR_SIM_THEMES[7].bunkers.length >= 8, 'Map 7 should feature 8 bespoke multi-level frontier structures');
  assert.ok(SECTOR_SIM_THEMES[7].traps.length >= 6, 'Map 7 should feature at least 6 traps');
  assert.ok(SECTOR_SIM_THEMES[7].zipLines.length >= 6, 'Map 7 should feature at least 6 zip-lines');
});

test('getWalkableGroundHeight handles overhead bridges, sloped N/S/E/W ramps, and rooftop decks', () => {
  const surfaces: WalkableSurfaceSpec[] = [
    { id: 'bridge', kind: 'deck', minX: -10, maxX: 10, minZ: -2, maxZ: 2, yLow: 4.4, yHigh: 4.4 },
    { id: 'rampN', kind: 'ramp', minX: -2, maxX: 2, minZ: 2, maxZ: 12, yLow: 0, yHigh: 4.4, slopeDir: 'N' },
    { id: 'rampE', kind: 'ramp', minX: 10, maxX: 20, minZ: -2, maxZ: 2, yLow: 0, yHigh: 4.4, slopeDir: 'E' },
  ];
  // Walking underneath the overhead skybridge at y = 0 stays at ground level (0)
  assert.equal(getWalkableGroundHeight(surfaces, 0, 0, 0, 0.95), 0);
  // Standing on top of the skybridge stays at y = 4.4
  assert.equal(getWalkableGroundHeight(surfaces, 0, 0, 4.4, 0.95), 4.4);
  // Halfway up the North-climbing ramp (z = 7 of [2..12]) resolves to 2.2m
  assert.ok(Math.abs(getWalkableGroundHeight(surfaces, 0, 7, 2.0, 0.95) - 2.2) < 0.02);
  // Near top of the East-climbing ramp (x = 19 of [10..20]) resolves to 3.96m
  assert.ok(Math.abs(getWalkableGroundHeight(surfaces, 19, 0, 3.6, 0.95) - 3.96) < 0.02);
  // Stepping from top of ramp onto skybridge deck succeeds cleanly
  assert.equal(getWalkableGroundHeight(surfaces, 0, 1.5, 4.2, 0.95), 4.4);
});

test('computeElevationRampWaypoint guides ground actors to connected ramp mouths with zero dead zone', () => {
  const surfaces: WalkableSurfaceSpec[] = [
    // Connected Colonnade roof + twin ramps
    { id: 'colonnade_roof', kind: 'deck', minX: -33.3, maxX: -10.7, minZ: -35.0, maxZ: -23.0, yLow: 4.64, yHigh: 4.64 },
    { id: 'colonnade_east', kind: 'ramp', minX: -11.4, maxX: -2.0, minZ: -30.8, maxZ: -27.2, yLow: 0, yHigh: 4.64, slopeDir: 'W' },
    { id: 'colonnade_west', kind: 'ramp', minX: -42.4, maxX: -32.6, minZ: -30.8, maxZ: -27.2, yLow: 0, yHigh: 4.64, slopeDir: 'E' },
    // Disconnected Guardhouse across the arena (must NOT be chosen when player is on Colonnade!)
    { id: 'guard_roof', kind: 'deck', minX: -36, maxX: -24, minZ: 22, maxZ: 34, yLow: 4.04, yHigh: 4.04 },
    { id: 'guard_ramp', kind: 'ramp', minX: -32.2, maxX: -28.6, minZ: 13.0, maxZ: 21.8, yLow: 0, yHigh: 4.04, slopeDir: 'S' },
  ];

  // Connected ramp graph only returns Colonnade's twin ramps, never the disconnected Guardhouse ramp
  const goals = getConnectedRampGoals(surfaces, -28, -29, 4.64);
  assert.deepEqual(
    goals.map((g) => g.rampId).sort(),
    ['colonnade_east', 'colonnade_west']
  );

  // Same elevation -> returns null (no ramp needed)
  assert.equal(computeElevationRampWaypoint(surfaces, -20, -29, 4.64, -15, -29, 4.64), null);
  assert.equal(computeElevationRampWaypoint(surfaces, 0, 0, 0, 10, 10, 0.5), null);

  // Ground zombie near west side pursuing player on west side of rooftop stages >= 1.0m IN FRONT of West ramp low mouth
  const wpApproach = computeElevationRampWaypoint(surfaces, -40, -18, 0, -30, -29, 4.64);
  assert.ok(wpApproach !== null);
  assert.equal(wpApproach.rampId, 'colonnade_west');
  assert.equal(wpApproach.climbing, false);
  assert.ok(wpApproach.x <= -42.4 - 1.0, `Ramp entry staging must be at least 1m in front of ramp low mouth, got x=${wpApproach.x}`);

  // Zero dead zone: arriving at the 1.35m front-of-ramp staging waypoint immediately triggers climbing=true up onto the roof!
  const wpAtMouth = computeElevationRampWaypoint(surfaces, wpApproach.x, wpApproach.z, 0, -30, -29, 4.64);
  assert.ok(wpAtMouth !== null);
  assert.equal(wpAtMouth.rampId, 'colonnade_west');
  assert.equal(wpAtMouth.climbing, true);
  assert.ok(wpAtMouth.x > -32.6, 'Climb exit waypoint should pull actor cleanly onto the upper deck');

  // Zombie at ground level (y=0) near the MIDDLE of the West ramp must NOT trigger climbing (must walk in front of ramp first!)
  const wpUnderMiddle = computeElevationRampWaypoint(surfaces, -37.5, -29.0, 0, -30, -29, 4.64);
  assert.ok(wpUnderMiddle !== null);
  assert.equal(wpUnderMiddle.climbing, false, 'Ground zombie at middle of ramp must NOT trigger climbing=true');

  // Zombie standing alongside the outer side wall of the West ramp must NOT trigger climbing prematurely
  const wpBesideRamp = computeElevationRampWaypoint(surfaces, -37.5, -25.0, 0, -30, -29, 4.64);
  assert.ok(wpBesideRamp !== null);
  assert.equal(wpBesideRamp.climbing, false);

  // Bidirectional descent: zombie upstairs on Colonnade roof when player goes downstairs walks to ramp top mouth, then straight DOWN to ground!
  const wpDescendApproach = computeElevationRampWaypoint(surfaces, -22, -29, 4.64, -22, -10, 0);
  assert.ok(wpDescendApproach !== null, 'Upstairs zombie should receive a descent waypoint');
  assert.equal(wpDescendApproach.climbing, false);
  const wpDescendAtMouth = computeElevationRampWaypoint(
    surfaces,
    wpDescendApproach.x,
    wpDescendApproach.z,
    4.64,
    -22,
    -10,
    0
  );
  assert.ok(wpDescendAtMouth !== null);
  assert.equal(wpDescendAtMouth.climbing, true, 'Reaching ramp top mouth must immediately trigger ramp descent');
  assert.equal(wpDescendAtMouth.rampId, wpDescendApproach.rampId);
});

test('computeElevationRampWaypoint routes upstairs zombies across connecting catwalks/skybridges to another roof or ramp', () => {
  // Exact Map 6 East Skybridge Network: Viaduct <-> Citadel Arch Skybridge <-> Observatory
  const eastNetwork: WalkableSurfaceSpec[] = [
    { id: 'viaduct', kind: 'deck', minX: 25.0, maxX: 36.0, minZ: -17.0, maxZ: 9.0, yLow: 4.64, yHigh: 4.64 },
    { id: 'skybridge', kind: 'deck', minX: 26.3, maxX: 30.7, minZ: 8.6, maxZ: 21.4, yLow: 4.64, yHigh: 4.64 },
    { id: 'observatory', kind: 'deck', minX: 18.0, maxX: 34.0, minZ: 21.0, maxZ: 35.0, yLow: 4.44, yHigh: 4.44 },
    { id: 'viaduct_ramp', kind: 'ramp', minX: 28.8, maxX: 32.4, minZ: -26.5, maxZ: -16.6, yLow: 0, yHigh: 4.64, slopeDir: 'S' },
  ];

  // Zombie stuck near SW corner of Viaduct (25.5, 8.2) chasing player on Observatory (22, 28):
  // Must align with the Skybridge opening (x ~ 28.5) instead of walking straight into the SW parapet corner!
  const wpFromCorner = computeElevationRampWaypoint(eastNetwork, 25.5, 8.2, 4.64, 22, 28, 4.44);
  assert.ok(wpFromCorner !== null, 'Elevated zombie on Viaduct must route via Skybridge to Observatory');
  assert.ok(wpFromCorner.x >= 26.3 && wpFromCorner.x <= 30.7, `Expected alignment with Skybridge X [26.3..30.7], got x=${wpFromCorner.x}`);

  // Once aligned at x=28.5 on Viaduct, next waypoint pulls straight onto the Skybridge (z > 9.0)
  const wpOntoBridge = computeElevationRampWaypoint(eastNetwork, 28.5, 7.6, 4.64, 22, 28, 4.44);
  assert.ok(wpOntoBridge !== null);
  assert.ok(wpOntoBridge.z > 9.0 && wpOntoBridge.x >= 26.3 && wpOntoBridge.x <= 30.7);

  // Zombie on Observatory (22, 28, y=4.44) descending when player goes downstairs -> must cross Skybridge back toward Viaduct North Ramp!
  const wpObsDown = computeElevationRampWaypoint(eastNetwork, 22, 28, 4.44, 0, 0, 0);
  assert.ok(wpObsDown !== null);
  assert.ok(wpObsDown.x >= 26.3 && wpObsDown.x <= 30.7, `Expected Observatory descent to route toward Skybridge X [26.3..30.7], got x=${wpObsDown.x}`);
});

test('computePerimeterDoorWaypoint routes outside actors around building corners to the door and never through window walls', () => {
  const house = { minX: -10, maxX: 10, minZ: -6, maxZ: 6 };
  const southDoor = { cx: 0, cz: 6, isNS: true, doorW: 2.9 };

  // Actor standing outside the North window wall (opposite the South door) must steer to a perimeter corner, never through the house
  const fromNorth = computePerimeterDoorWaypoint(house, southDoor, -3, -9, false);
  assert.ok(
    fromNorth.x < house.minX || fromNorth.x > house.maxX,
    `Expected corner detour outside house X bounds, got (${fromNorth.x}, ${fromNorth.z})`
  );

  // Actor standing outside the West window wall must steer to the SW corner on the door side
  const fromWest = computePerimeterDoorWaypoint(house, southDoor, -13, 0, false);
  assert.ok(fromWest.x < house.minX && fromWest.z > house.maxZ);

  // Actor aligned in front of the South door enters straight inside
  const atFront = computePerimeterDoorWaypoint(house, southDoor, 0.2, 8.2, false);
  assert.ok(atFront.z < southDoor.cz, 'Actor at door threshold should step straight inside');

  // Actor inside the room exits straight out through the South door
  const exiting = computePerimeterDoorWaypoint(house, southDoor, 0.1, 4.2, true);
  assert.ok(exiting.z > southDoor.cz, 'Indoor actor near door should step straight outside');
});

test('segmentIntersectsAABB3D blocks downstairs-to-upstairs rays through roof slabs and fast acid orbs through thin walls', () => {
  const roofSlab = { minX: -33.3, maxX: -10.7, minY: 4.36, maxY: 4.64, minZ: -35.0, maxZ: -23.0 };
  const thinWall = { minX: -10.25, maxX: -9.75, minY: 0, maxY: 4.4, minZ: -35.0, maxZ: -23.0 };

  // Purely vertical ray directly underneath a player on the roof MUST be blocked by the roof slab
  assert.equal(segmentIntersectsAABB3D(-22, 1.45, -29, -22, 5.89, -29, roofSlab, 0), true);
  // Sloped ray from downstairs to upstairs MUST be blocked by the roof slab
  assert.equal(segmentIntersectsAABB3D(-25, 1.45, -26, -18, 5.89, -31, roofSlab, 0), true);
  // Fast acid orb moving 0.9m across a 0.5m thin wall MUST be caught by swept segment test
  assert.equal(segmentIntersectsAABB3D(-10.5, 1.5, -28, -9.6, 1.5, -28, thinWall, 0.18), true);
  // Unobstructed shot in open corridor clears both boxes
  assert.equal(segmentIntersectsAABB3D(0, 1.5, 0, 8, 1.5, 4, thinWall, 0.18), false);
  assert.equal(segmentIntersectsAABB3D(0, 1.5, 0, 8, 1.5, 4, roofSlab, 0.18), false);
});

test('every sector theme maintains distinct non-empty simulation identity', () => {
  const titles = new Set(ALL_STAGES.map((s) => SECTOR_SIM_THEMES[s].simTitle));
  assert.equal(titles.size, 7, 'Each of the 7 sectors must have a unique simulation title');
});

test('MAP_NAMES, ZOMBIE_TYPES, and flight control copy reflect Realistic Horror Locations, Undead/Stalkers, and [T] descent', () => {
  const expectedMapNames = [
    'Shibuya Fog — Tokyo Base Defense',
    'Blackout Containment Wing',
    'St. Jude Quarantine Morgue',
    'Ashfall Boiler Basement',
    'Sub-Zero Cold Storage',
    'Sunken Catacomb Vault',
    'The Endless Dead Hall',
  ];
  assert.deepEqual(
    ALL_STAGES.map((s) => MAP_NAMES[s]),
    expectedMapNames
  );

  for (const key of ALL_ARCHETYPES) {
    const displayName = ZOMBIE_TYPES[key].name;
    assert.ok(displayName.length >= 6, `Expected horror display name for ${key}`);
    assert.ok(!/glitch|vector|daemon|monolith|specter/i.test(displayName), `Unexpected legacy sim enemy name: ${displayName}`);
  }

  assert.match(ABILITIES.flight.desc, /\[T\] Down/);
  assert.doesNotMatch(ABILITIES.flight.desc, /\[CTRL\]/i);
});
