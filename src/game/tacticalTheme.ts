import type { MapStage, ZombieTypeKey } from './config';

export interface SpecterVisualSpec {
  codename: string;
  hullHex: number;
  armorHex: number;
  wireHex: number;
  visorPrimaryHex: string;
  visorAccentHex: string;
  visorBgHex: string;
  coreHex: number;
  haloKey: 'red' | 'green' | 'cyan' | 'amber' | 'purple';
  /** 12 rows of 12 chars: '#' = primary visor ink, '+' = accent crimson/glow, '.' = obsidian dark */
  pixelMask: readonly string[];
}

export const SPECTER_VISUAL_SPECS: Record<ZombieTypeKey, SpecterVisualSpec> = {
  shambler: {
    codename: 'GLITCH STALKER',
    hullHex: 0x16090b,
    armorHex: 0x241013,
    wireHex: 0xe62e2e,
    visorPrimaryHex: '#fdeaea',
    visorAccentHex: '#e62e2e',
    visorBgHex: '#0c0405',
    coreHex: 0xe62e2e,
    haloKey: 'red',
    // Cracked crimson [X_X] tactical skull-grid visor
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+.#..#..#+.',
      '.+..##..#.+.',
      '.+.#..#...+.',
      '.+........+.',
      '.+..####..+.',
      '.+.#.##.#.+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
  sprinter: {
    codename: 'VECTOR DASHER',
    hullHex: 0x180a08,
    armorHex: 0x2b120e,
    wireHex: 0xff4d2e,
    visorPrimaryHex: '#fde047',
    visorAccentHex: '#e62e2e',
    visorBgHex: '#0d0404',
    coreHex: 0xff5a1f,
    haloKey: 'amber',
    // Forward-slash speed chevrons >>>
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+.#..#...+.',
      '.+..#..#..+.',
      '.+...#..#.+.',
      '.+..#..#..+.',
      '.+.#..#...+.',
      '.+........+.',
      '.+.######.+.',
      '.++++++++++.',
      '............',
    ],
  },
  spitter: {
    codename: 'CORROSIVE NODE',
    hullHex: 0x10160c,
    armorHex: 0x1a2414,
    wireHex: 0x84cc16,
    visorPrimaryHex: '#bef264',
    visorAccentHex: '#e62e2e',
    visorBgHex: '#080c06',
    coreHex: 0x84cc16,
    haloKey: 'green',
    // Caustic emitter matrix [:::]
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+.##..##.+.',
      '.+.##..##.+.',
      '.+........+.',
      '.+.#.##.#.+.',
      '.+..####..+.',
      '.+.#.##.#.+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
  healer: {
    codename: 'TRIAGE DAEMON',
    hullHex: 0x1a1518,
    armorHex: 0x2d2428,
    wireHex: 0x10b981,
    visorPrimaryHex: '#6ee7b7',
    visorAccentHex: '#fdeaea',
    visorBgHex: '#07120e',
    coreHex: 0x10b981,
    haloKey: 'green',
    // Clinical triage [+_+] visor
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+..#..#..+.',
      '.+.######.+.',
      '.+..#..#..+.',
      '.+........+.',
      '.+...##...+.',
      '.+..####..+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
  leaper: {
    codename: 'PHASE HUNTER',
    hullHex: 0x0d1218,
    armorHex: 0x18222e,
    wireHex: 0x38bdf8,
    visorPrimaryHex: '#7dd3fc',
    visorAccentHex: '#e62e2e',
    visorBgHex: '#060a10',
    coreHex: 0x38bdf8,
    haloKey: 'cyan',
    // Predator diamond optic [<>]
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+...##...+.',
      '.+..#++#..+.',
      '.+.#+##+#.+.',
      '.+.##++##.+.',
      '.+.#+##+#.+.',
      '.+..#++#..+.',
      '.+...##...+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
  tank: {
    codename: 'SIEGE MONOLITH',
    hullHex: 0x170a14,
    armorHex: 0x281224,
    wireHex: 0xf43f5e,
    visorPrimaryHex: '#fdeaea',
    visorAccentHex: '#d946ef',
    visorBgHex: '#0b040a',
    coreHex: 0xd946ef,
    haloKey: 'purple',
    // Heavy fortress blast slit [===]
    pixelMask: [
      '............',
      '.++++++++++.',
      '.++++++++++.',
      '.+........+.',
      '.+########+.',
      '.+#++++++#+.',
      '.+########+.',
      '.+........+.',
      '.+.##..##.+.',
      '.++++++++++.',
      '.++++++++++.',
      '............',
    ],
  },
  boss_overlord: {
    codename: 'OVERLORD-01',
    hullHex: 0x140608,
    armorHex: 0x2a0b10,
    wireHex: 0xff2438,
    visorPrimaryHex: '#fdeaea',
    visorAccentHex: '#ff2438',
    visorBgHex: '#090203',
    coreHex: 0xff2438,
    haloKey: 'red',
    // Crowned crimson glitch overlord mask
    pixelMask: [
      '.#..####..#.',
      '.##+####+##.',
      '.++++++++++.',
      '.+###++###+.',
      '.+#.#++#.#+.',
      '.+###++###+.',
      '.+...++...+.',
      '.+.#.##.#.+.',
      '.+.##++##.+.',
      '.+.#.##.#.+.',
      '.++++++++++.',
      '............',
    ],
  },
  boss_necromancer: {
    codename: 'DAEMON ARCHITECT',
    hullHex: 0x091410,
    armorHex: 0x12261e,
    wireHex: 0x10b981,
    visorPrimaryHex: '#a7f3d0',
    visorAccentHex: '#e62e2e',
    visorBgHex: '#040a08',
    coreHex: 0x10b981,
    haloKey: 'green',
    // Tri-optic architect glitch mask
    pixelMask: [
      '....####....',
      '.++++++++++.',
      '.+...##...+.',
      '.+.##..##.+.',
      '.+.##..##.+.',
      '.+...++...+.',
      '.+..#++#..+.',
      '.+.#.##.#.+.',
      '.+.#....#.+.',
      '.+..####..+.',
      '.++++++++++.',
      '............',
    ],
  },
  boss_executioner: {
    codename: 'TITAN SENTINEL',
    hullHex: 0x0b101c,
    armorHex: 0x182238,
    wireHex: 0x38bdf8,
    visorPrimaryHex: '#e0f2fe',
    visorAccentHex: '#e62e2e',
    visorBgHex: '#04070e',
    coreHex: 0x38bdf8,
    haloKey: 'cyan',
    // Tactical sentinel bar visor
    pixelMask: [
      '.++++++++++.',
      '.+##+##+##+.',
      '.+........+.',
      '.+########+.',
      '.+###++###+.',
      '.+########+.',
      '.+........+.',
      '.+.######.+.',
      '.+.#+##+#.+.',
      '.+..####..+.',
      '.++++++++++.',
      '............',
    ],
  },
};

export interface SectorBunkerSpec {
  name: string;
  cx: number;
  cz: number;
  w: number;
  d: number;
  h: number;
  doorSide: 'N' | 'S' | 'E' | 'W';
}

export interface SectorSimTheme {
  stage: MapStage;
  simTitle: string;
  floorBaseCss: string;
  gridMajorCss: string;
  gridMinorCss: string;
  accentCss: string;
  accentHex: number;
  secondaryHex: number;
  wallBaseCss: string;
  wallPanelCss: string;
  roofBaseCss: string;
  doorDefaultHex: number;
  haloKey: 'red' | 'green' | 'cyan' | 'amber' | 'purple';
  minimapFill: string;
  minimapGrid: string;
  bunkers: SectorBunkerSpec[];
  mysteryBox: [number, number];
  traps: Array<{ id: string; name: string; kind: 'tesla' | 'cryo' | 'flame'; x: number; z: number }>;
  jumpPads: Array<{ id: string; x: number; z: number; vx: number; vy: number; vz: number }>;
  zipLines: Array<{ id: string; label: string; sx: number; sz: number; ex: number; ez: number; y: number; speed: number }>;
  barrels: Array<[number, number]>;
}

export const SECTOR_SIM_THEMES: Record<MapStage, SectorSimTheme> = {
  // 1: Military Outpost — Tactical Command Grid (Crimson / Chalk)
  1: {
    stage: 1,
    simTitle: 'TACTICAL COMMAND GRID',
    floorBaseCss: '#140808',
    gridMajorCss: '#e62e2e',
    gridMinorCss: 'rgba(230, 46, 46, 0.22)',
    accentCss: '#e62e2e',
    accentHex: 0xe62e2e,
    secondaryHex: 0xfdeaea,
    wallBaseCss: '#190b0c',
    wallPanelCss: '#251214',
    roofBaseCss: '#120708',
    doorDefaultHex: 0x261013,
    haloKey: 'red',
    minimapFill: 'rgba(28, 10, 12, 0.56)',
    minimapGrid: 'rgba(230, 46, 46, 0.24)',
    bunkers: [
      { name: 'Command Bunker', cx: -26, cz: -24, w: 12.5, d: 10.5, h: 4.5, doorSide: 'S' },
      { name: 'Armory Vault', cx: 26, cz: -24, w: 12.5, d: 10.5, h: 4.5, doorSide: 'W' },
      { name: 'Radar Node', cx: -26, cz: 25, w: 11.5, d: 10.5, h: 4.4, doorSide: 'E' },
      { name: 'Triage Bay', cx: 26, cz: 25, w: 12.0, d: 10.5, h: 4.4, doorSide: 'N' },
    ],
    mysteryBox: [0, -16],
    traps: [
      { id: 's1_trap_south_ave', name: 'South Vector Coil', kind: 'tesla', x: 0, z: 36 },
      { id: 's1_trap_east_courtyard', name: 'East Thermal Grid', kind: 'flame', x: 28, z: 0 },
      { id: 's1_trap_west_lane', name: 'West Pulse Pylon', kind: 'tesla', x: -28, z: 0 },
    ],
    jumpPads: [
      { id: 's1_pad_nw', x: -12, z: -36, vx: 11, vy: 11.5, vz: 6 },
      { id: 's1_pad_se', x: 12, z: 36, vx: -11, vy: 11.5, vz: -6 },
    ],
    zipLines: [
      { id: 's1_zip_n', label: 'North Vector Span', sx: -39, sz: -36, ex: 39, ez: -36, y: 7.4, speed: 24 },
      { id: 's1_zip_s', label: 'South Vector Span', sx: 39, sz: 38, ex: -39, ez: 38, y: 7.4, speed: 24 },
    ],
    barrels: [
      [-10, -10], [10, -10], [-14, 14], [14, 14], [0, 26], [-34, 4], [34, -4], [0, -34],
    ],
  },
  // 2: Toxic Reactor Yard — Containment Ring Simulation (Crimson / Acid Amber)
  2: {
    stage: 2,
    simTitle: 'CONTAINMENT RING SIMULATION',
    floorBaseCss: '#120a08',
    gridMajorCss: '#e62e2e',
    gridMinorCss: 'rgba(234, 179, 8, 0.2)',
    accentCss: '#eab308',
    accentHex: 0xeab308,
    secondaryHex: 0xe62e2e,
    wallBaseCss: '#18100b',
    wallPanelCss: '#24180f',
    roofBaseCss: '#110b07',
    doorDefaultHex: 0x261a0e,
    haloKey: 'amber',
    minimapFill: 'rgba(30, 18, 10, 0.56)',
    minimapGrid: 'rgba(234, 179, 8, 0.22)',
    bunkers: [
      { name: 'Reactor Control', cx: -29, cz: -27, w: 12, d: 10, h: 4.8, doorSide: 'E' },
      { name: 'Coolant Vault', cx: 29, cz: -27, w: 12, d: 10, h: 4.8, doorSide: 'S' },
      { name: 'Decon Chamber', cx: -29, cz: 27, w: 12, d: 10, h: 4.8, doorSide: 'N' },
      { name: 'Turbine Hub', cx: 29, cz: 27, w: 12, d: 10, h: 4.8, doorSide: 'W' },
    ],
    mysteryBox: [0, -17],
    traps: [
      { id: 's2_trap_north_spill', name: 'North Spillway Cryo', kind: 'cryo', x: 0, z: -36 },
      { id: 's2_trap_east_cool', name: 'East Ring Arc Pylon', kind: 'tesla', x: 32, z: 0 },
      { id: 's2_trap_west_yard', name: 'West Core Incinerator', kind: 'flame', x: -32, z: 0 },
    ],
    jumpPads: [
      { id: 's2_pad_ne', x: 18, z: -18, vx: -10, vy: 11.5, vz: 10 },
      { id: 's2_pad_sw', x: -18, z: 18, vx: 10, vy: 11.5, vz: -10 },
    ],
    zipLines: [
      { id: 's2_zip_w', label: 'West Conduit Line', sx: -41, sz: -14, ex: -41, ez: 14, y: 7.8, speed: 24 },
      { id: 's2_zip_e', label: 'East Conduit Line', sx: 41, sz: 14, ex: 41, ez: -14, y: 7.8, speed: 24 },
    ],
    barrels: [
      [-12, 0], [12, 0], [0, 22], [-20, -14], [20, 14], [-14, 34], [14, -34], [24, -12],
    ],
  },
  // 3: Bio-Research Citadel — Helix Telemetry Lab (Crimson / Optic Cyan)
  3: {
    stage: 3,
    simTitle: 'HELIX TELEMETRY GRID',
    floorBaseCss: '#0f090e',
    gridMajorCss: '#e62e2e',
    gridMinorCss: 'rgba(56, 189, 248, 0.22)',
    accentCss: '#38bdf8',
    accentHex: 0x38bdf8,
    secondaryHex: 0xe62e2e,
    wallBaseCss: '#14111c',
    wallPanelCss: '#1f1a2b',
    roofBaseCss: '#0d0b14',
    doorDefaultHex: 0x161c2e,
    haloKey: 'cyan',
    minimapFill: 'rgba(18, 16, 30, 0.56)',
    minimapGrid: 'rgba(56, 189, 248, 0.22)',
    bunkers: [
      { name: 'Helix Vault Alpha', cx: -27, cz: -25, w: 12.5, d: 10.5, h: 4.8, doorSide: 'S' },
      { name: 'Helix Vault Beta', cx: 27, cz: -25, w: 12.5, d: 10.5, h: 4.8, doorSide: 'S' },
      { name: 'Specimen Annex', cx: -27, cz: 26, w: 12.5, d: 10.5, h: 4.8, doorSide: 'N' },
      { name: 'Telemetry Core', cx: 27, cz: 26, w: 12.5, d: 10.5, h: 4.8, doorSide: 'N' },
    ],
    mysteryBox: [0, -16],
    traps: [
      { id: 's3_trap_east_prom', name: 'East Helix Shock Spire', kind: 'tesla', x: 30, z: 0 },
      { id: 's3_trap_west_atrium', name: 'West Stasis Chamber', kind: 'cryo', x: -30, z: 0 },
      { id: 's3_trap_ne_plaza', name: 'North Purge Burner', kind: 'flame', x: 0, z: -36 },
    ],
    jumpPads: [
      { id: 's3_pad_n', x: 0, z: -26, vx: 0, vy: 11.8, vz: 13 },
      { id: 's3_pad_s', x: 0, z: 34, vx: 0, vy: 11.8, vz: -13 },
    ],
    zipLines: [
      { id: 's3_zip_diag1', label: 'NW-NE Telemetry Zip', sx: -38, sz: -39, ex: 38, ez: -39, y: 8.0, speed: 25 },
      { id: 's3_zip_diag2', label: 'SW-SE Telemetry Zip', sx: 38, sz: 39, ex: -38, ez: 39, y: 8.0, speed: 25 },
    ],
    barrels: [
      [-11, -11], [11, -11], [-11, 16], [11, 16], [-34, -8], [34, 8], [0, 24], [18, -32],
    ],
  },
  // 4: Obsidian Rift Nexus — Fractured Fault-Line Matrix (Crimson / Molten Ember)
  4: {
    stage: 4,
    simTitle: 'FRACTURED FAULT-LINE MATRIX',
    floorBaseCss: '#140607',
    gridMajorCss: '#ff3324',
    gridMinorCss: 'rgba(249, 115, 22, 0.24)',
    accentCss: '#f97316',
    accentHex: 0xf97316,
    secondaryHex: 0xe62e2e,
    wallBaseCss: '#1c0a0a',
    wallPanelCss: '#2b100e',
    roofBaseCss: '#140707',
    doorDefaultHex: 0x331111,
    haloKey: 'red',
    minimapFill: 'rgba(38, 10, 12, 0.58)',
    minimapGrid: 'rgba(249, 115, 22, 0.24)',
    bunkers: [
      { name: 'NW Rift Bastion', cx: -28, cz: -28, w: 12, d: 11, h: 5.0, doorSide: 'E' },
      { name: 'NE Magma Relay', cx: 28, cz: -28, w: 12, d: 11, h: 5.0, doorSide: 'W' },
      { name: 'SW Fault Vault', cx: -28, cz: 28, w: 12, d: 11, h: 5.0, doorSide: 'E' },
      { name: 'SE Ember Core', cx: 28, cz: 28, w: 12, d: 11, h: 5.0, doorSide: 'W' },
    ],
    mysteryBox: [0, -16],
    traps: [
      { id: 's4_trap_nw_caldera', name: 'North Fault Geyser', kind: 'flame', x: 0, z: -36 },
      { id: 's4_trap_se_trench', name: 'South Fault Inferno', kind: 'flame', x: 0, z: 36 },
      { id: 's4_trap_east_ridge', name: 'East Rift Surge Coil', kind: 'tesla', x: 32, z: 0 },
    ],
    jumpPads: [
      { id: 's4_pad_w', x: -24, z: 0, vx: 13, vy: 12.2, vz: 0 },
      { id: 's4_pad_e', x: 24, z: 0, vx: -13, vy: 12.2, vz: 0 },
    ],
    zipLines: [
      { id: 's4_zip_n', label: 'North Rift Bridge Zip', sx: -40, sz: -14, ex: 40, ez: -14, y: 8.2, speed: 26 },
      { id: 's4_zip_s', label: 'South Rift Bridge Zip', sx: 40, sz: 14, ex: -40, ez: 14, y: 8.2, speed: 26 },
    ],
    barrels: [
      [-14, -14], [14, -14], [-14, 14], [14, 14], [-34, 0], [34, 0], [0, 24], [-10, -34],
    ],
  },
  // 5: Cryo Spire Outpost — Zero-Kelvin Vector Grid (Crimson / Frost White)
  5: {
    stage: 5,
    simTitle: 'ZERO-KELVIN VECTOR GRID',
    floorBaseCss: '#0c0b12',
    gridMajorCss: '#e62e2e',
    gridMinorCss: 'rgba(125, 211, 252, 0.24)',
    accentCss: '#7dd3fc',
    accentHex: 0x7dd3fc,
    secondaryHex: 0xe62e2e,
    wallBaseCss: '#121622',
    wallPanelCss: '#1c2436',
    roofBaseCss: '#0b0e18',
    doorDefaultHex: 0x16243a,
    haloKey: 'cyan',
    minimapFill: 'rgba(14, 24, 38, 0.56)',
    minimapGrid: 'rgba(125, 211, 252, 0.24)',
    bunkers: [
      { name: 'North Spire Vault', cx: 0, cz: -33, w: 14, d: 10, h: 4.9, doorSide: 'S' },
      { name: 'South Relay Hold', cx: 0, cz: 35, w: 14, d: 10, h: 4.9, doorSide: 'N' },
      { name: 'West Cryo Bay', cx: -33, cz: 0, w: 10, d: 14, h: 4.9, doorSide: 'E' },
      { name: 'East Conduit Hold', cx: 33, cz: 0, w: 10, d: 14, h: 4.9, doorSide: 'W' },
    ],
    mysteryBox: [0, -15],
    traps: [
      { id: 's5_trap_ne_glacier', name: 'NE Zero-K Core', kind: 'cryo', x: 26, z: -26 },
      { id: 's5_trap_sw_trench', name: 'SW Polar Surge Coil', kind: 'tesla', x: -26, z: 26 },
      { id: 's5_trap_west_ridge', name: 'NW Thermal De-Icer', kind: 'flame', x: -26, z: -26 },
    ],
    jumpPads: [
      { id: 's5_pad_se', x: 24, z: 24, vx: -11, vy: 12.2, vz: -11 },
      { id: 's5_pad_nw', x: -18, z: -18, vx: 11, vy: 12.2, vz: 11 },
    ],
    zipLines: [
      { id: 's5_zip_1', label: 'NW-SE Spire Arc', sx: -39, sz: -39, ex: 39, ez: -39, y: 8.4, speed: 26 },
      { id: 's5_zip_2', label: 'SW-SE Spire Arc', sx: -39, sz: 39, ex: 39, ez: 39, y: 8.4, speed: 26 },
    ],
    barrels: [
      [-14, -14], [14, -14], [-14, 14], [14, 14], [-20, 0], [20, 0], [0, 22], [28, 28],
    ],
  },
  // 6: Astral Void Sanctuary — Dual-Boss Orbit Matrix (Crimson / Astral Violet-Gold)
  6: {
    stage: 6,
    simTitle: 'DUAL-BOSS ORBIT MATRIX',
    floorBaseCss: '#110714',
    gridMajorCss: '#e62e2e',
    gridMinorCss: 'rgba(192, 132, 252, 0.24)',
    accentCss: '#c084fc',
    accentHex: 0xc084fc,
    secondaryHex: 0xfacc15,
    wallBaseCss: '#1a0c22',
    wallPanelCss: '#281436',
    roofBaseCss: '#110718',
    doorDefaultHex: 0x2a1038,
    haloKey: 'purple',
    minimapFill: 'rgba(30, 12, 42, 0.58)',
    minimapGrid: 'rgba(192, 132, 252, 0.24)',
    bunkers: [
      { name: 'NW Astral Sanctum', cx: -30, cz: -30, w: 12, d: 11, h: 5.2, doorSide: 'S' },
      { name: 'NE Orbit Vault', cx: 30, cz: -30, w: 12, d: 11, h: 5.2, doorSide: 'S' },
      { name: 'SW Void Reliquary', cx: -30, cz: 30, w: 12, d: 11, h: 5.2, doorSide: 'N' },
      { name: 'SE Crucible Hold', cx: 30, cz: 30, w: 12, d: 11, h: 5.2, doorSide: 'N' },
    ],
    mysteryBox: [0, -17],
    traps: [
      { id: 's6_trap_east_conduit', name: 'East Astral Storm', kind: 'tesla', x: 34, z: 0 },
      { id: 's6_trap_south_void', name: 'South Stasis Ring', kind: 'cryo', x: 0, z: 36 },
      { id: 's6_trap_west_sanctum', name: 'West Solar Conduit', kind: 'flame', x: -34, z: 0 },
    ],
    jumpPads: [
      { id: 's6_pad_n', x: 0, z: -34, vx: 0, vy: 12.6, vz: 14 },
      { id: 's6_pad_e', x: 22, z: 0, vx: -12, vy: 12.2, vz: 0 },
    ],
    zipLines: [
      { id: 's6_zip_w', label: 'West Orbit Rail', sx: -41, sz: -18, ex: -41, ez: 18, y: 8.6, speed: 27 },
      { id: 's6_zip_e', label: 'East Orbit Rail', sx: 41, sz: 18, ex: 41, ez: -18, y: 8.6, speed: 27 },
    ],
    barrels: [
      [-15, -15], [15, -15], [-15, 15], [15, 15], [-24, 0], [24, 0], [0, 24], [0, -26],
    ],
  },
  // 7: Shattered Frontier Valley — Macro-Grid Horizon Expanse (228m x 228m)
  7: {
    stage: 7,
    simTitle: 'MACRO-GRID HORIZON EXPANSE',
    floorBaseCss: '#140908',
    gridMajorCss: '#e62e2e',
    gridMinorCss: 'rgba(245, 158, 11, 0.22)',
    accentCss: '#f59e0b',
    accentHex: 0xf59e0b,
    secondaryHex: 0xe62e2e,
    wallBaseCss: '#1c0f0c',
    wallPanelCss: '#2b1812',
    roofBaseCss: '#140a08',
    doorDefaultHex: 0x301710,
    haloKey: 'amber',
    minimapFill: 'rgba(32, 14, 10, 0.56)',
    minimapGrid: 'rgba(245, 158, 11, 0.22)',
    bunkers: [
      { name: 'North Relay Citadel', cx: -52, cz: -58, w: 16, d: 13, h: 5.4, doorSide: 'S' },
      { name: 'East Supply Bastion', cx: 60, cz: -46, w: 15, d: 13, h: 5.2, doorSide: 'W' },
      { name: 'West Rail-Grid Yard', cx: -62, cz: 50, w: 16, d: 13, h: 5.2, doorSide: 'E' },
      { name: 'South Command Ridge', cx: 56, cz: 56, w: 16, d: 13, h: 5.4, doorSide: 'N' },
      { name: 'Central Outpost Hub', cx: -28, cz: -12, w: 13, d: 11, h: 4.8, doorSide: 'E' },
      { name: 'Eastern Watch Vault', cx: 34, cz: 16, w: 13, d: 11, h: 4.8, doorSide: 'W' },
    ],
    mysteryBox: [12, -14],
    traps: [
      { id: 's7_trap_farmhouse', name: 'North Relay Coil', kind: 'tesla', x: -32, z: -72 },
      { id: 's7_trap_chapel', name: 'East Ridge Inferno', kind: 'flame', x: 52, z: -18 },
      { id: 's7_trap_sawmill', name: 'SE Valley Cryo Vent', kind: 'cryo', x: 74, z: 32 },
      { id: 's7_trap_motel', name: 'South Grid Surge Pylon', kind: 'tesla', x: -18, z: 62 },
      { id: 's7_trap_canyon', name: 'West Corridor Burner', kind: 'flame', x: -66, z: -4 },
    ],
    jumpPads: [
      { id: 's7_pad_nw', x: -34, z: -34, vx: 14, vy: 13.5, vz: 10 },
      { id: 's7_pad_ne', x: 34, z: -34, vx: -12, vy: 13.5, vz: 12 },
      { id: 's7_pad_sw', x: -38, z: 36, vx: 13, vy: 13.5, vz: -11 },
      { id: 's7_pad_se', x: 38, z: 36, vx: -13, vy: 13.5, vz: -11 },
    ],
    zipLines: [
      { id: 's7_zip_n', label: 'North Grid Express', sx: -84, sz: -42, ex: 84, ez: -42, y: 9.6, speed: 34 },
      { id: 's7_zip_s', label: 'South Grid Express', sx: 84, sz: 44, ex: -84, ez: 44, y: 9.6, speed: 34 },
      { id: 's7_zip_w', label: 'West Frontier Vector', sx: -80, sz: -78, ex: -80, ez: 78, y: 9.6, speed: 34 },
      { id: 's7_zip_e', label: 'East Frontier Vector', sx: 82, sz: 78, ex: 82, ez: -78, y: 9.6, speed: 34 },
    ],
    barrels: [
      [-16, -24], [18, -26], [-20, 24], [20, 26], [-46, 12], [46, -12],
      [-74, -24], [74, 16], [0, 48], [0, -48], [-48, 72], [48, -72],
    ],
  },
};

export interface LayoutValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateSectorSimLayout(stage: MapStage): LayoutValidationResult {
  const theme = SECTOR_SIM_THEMES[stage];
  const errors: string[] = [];
  const halfExtent = stage === 7 ? 112.5 : 52.5;
  const spawnX = 0;
  const spawnZ = 12;

  if (!theme) {
    return { valid: false, errors: [`Missing theme for stage ${stage}`] };
  }

  for (const b of theme.bunkers) {
    const minX = b.cx - b.w / 2;
    const maxX = b.cx + b.w / 2;
    const minZ = b.cz - b.d / 2;
    const maxZ = b.cz + b.d / 2;
    if (minX < -halfExtent + 4 || maxX > halfExtent - 4 || minZ < -halfExtent + 4 || maxZ > halfExtent - 4) {
      errors.push(`Stage ${stage} bunker ${b.name} exceeds safe inner bounds`);
    }
    // Spawn clearance (player spawns at (0, 12))
    const pad = 4.0;
    if (spawnX > minX - pad && spawnX < maxX + pad && spawnZ > minZ - pad && spawnZ < maxZ + pad) {
      errors.push(`Stage ${stage} bunker ${b.name} encroaches on player spawn (0, 12)`);
    }
    // Center centerpiece clearance (0, 0)
    const centerPad = 5.5;
    if (0 > minX - centerPad && 0 < maxX + centerPad && 0 > minZ - centerPad && 0 < maxZ + centerPad) {
      errors.push(`Stage ${stage} bunker ${b.name} encroaches on centerpiece (0, 0)`);
    }
  }

  // Mystery box must be within bounds and clear of bunkers
  const [mx, mz] = theme.mysteryBox;
  if (Math.abs(mx) > halfExtent - 6 || Math.abs(mz) > halfExtent - 6) {
    errors.push(`Stage ${stage} mystery box out of bounds`);
  }
  for (const b of theme.bunkers) {
    if (
      mx > b.cx - b.w / 2 - 2 &&
      mx < b.cx + b.w / 2 + 2 &&
      mz > b.cz - b.d / 2 - 2 &&
      mz < b.cz + b.d / 2 + 2
    ) {
      errors.push(`Stage ${stage} mystery box overlaps bunker ${b.name}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateSpecterPixelMask(typeKey: ZombieTypeKey): LayoutValidationResult {
  const spec = SPECTER_VISUAL_SPECS[typeKey];
  const errors: string[] = [];
  if (!spec) return { valid: false, errors: [`Missing spec for ${typeKey}`] };
  if (spec.pixelMask.length !== 12) {
    errors.push(`${typeKey} pixelMask must have 12 rows`);
  }
  let litPixels = 0;
  for (let r = 0; r < spec.pixelMask.length; r++) {
    const row = spec.pixelMask[r];
    if (row.length !== 12) {
      errors.push(`${typeKey} row ${r} must be 12 chars`);
    }
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '#' || ch === '+') litPixels++;
      else if (ch !== '.') errors.push(`${typeKey} invalid pixel char '${ch}' at (${r},${c})`);
    }
  }
  if (litPixels < 12) {
    errors.push(`${typeKey} pixel mask has too few lit pixels (${litPixels})`);
  }
  return { valid: errors.length === 0, errors };
}
