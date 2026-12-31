import type { CoopChatMessage, MultiplayerLobbyState } from './multiplayerTypes';

export const GAME_UPDATE_NUMBER = 79;
export const GAME_VERSION_LABEL = `v.${GAME_UPDATE_NUMBER}`;
export const GAME_UPDATE_TITLE =
  'Update #79: Weapon Recoil Physics, M249 Tuning & Bluetooth Rapid-Fire Audio Fix';

export type VersionMismatchSource = 'cloud' | 'server' | 'coop_host' | 'coop_guest' | 'admin_preview';

export interface GameVersionRecord {
  latestUpdate: number;
  minSupportedUpdate: number;
  versionLabel: string;
  headline: string;
  downloadUrl?: string | null;
  updatedBy?: string | null;
  updatedAtMs?: number;
}

export type AudioCategory = 'master' | 'music' | 'weapons' | 'monsters' | 'explosions' | 'ambience' | 'ui';

export type AudioVolumeSettings = Record<AudioCategory, number>;

export const AUDIO_VOLUME_CATEGORIES: ReadonlyArray<{ id: AudioCategory; label: string; hint: string }> = [
  { id: 'master', label: 'Master Volume', hint: 'Overall level for every sound in the game' },
  { id: 'music', label: 'Music & Soundtracks', hint: 'Menu, combat, deterrent & boss scores' },
  { id: 'weapons', label: 'Gunshots & Weapons', hint: 'Firearms, launchers, reloads & dry-fire' },
  { id: 'monsters', label: 'Monsters & Screams', hint: 'Zombie growls, shrieks & boss roars' },
  { id: 'explosions', label: 'Explosions & Combat FX', hint: 'Blasts, hits, traps, footsteps & impacts' },
  { id: 'ambience', label: 'Horror Ambience', hint: 'Heartbeat, static, creaks & flashlight' },
  { id: 'ui', label: 'Upgrades, Doors & Alerts', hint: 'Shop stingers, wave horns, doors & ziplines' },
];

export const DEFAULT_AUDIO_VOLUMES: AudioVolumeSettings = {
  master: 100,
  music: 100,
  weapons: 100,
  monsters: 100,
  explosions: 100,
  ambience: 100,
  ui: 100,
};

export function sanitizeAudioVolumes(raw: unknown): AudioVolumeSettings {
  const src = raw && typeof raw === 'object' ? (raw as Partial<Record<AudioCategory, unknown>>) : {};
  const clampPct = (v: unknown, fallback: number): number => {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
  };
  return {
    master: clampPct(src.master, DEFAULT_AUDIO_VOLUMES.master),
    music: clampPct(src.music, DEFAULT_AUDIO_VOLUMES.music),
    weapons: clampPct(src.weapons, DEFAULT_AUDIO_VOLUMES.weapons),
    monsters: clampPct(src.monsters, DEFAULT_AUDIO_VOLUMES.monsters),
    explosions: clampPct(src.explosions, DEFAULT_AUDIO_VOLUMES.explosions),
    ambience: clampPct(src.ambience, DEFAULT_AUDIO_VOLUMES.ambience),
    ui: clampPct(src.ui, DEFAULT_AUDIO_VOLUMES.ui),
  };
}

export type WeaponId =
  | 'p17'
  | 'deagle'
  | 'carbine'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'autoshotgun'
  | 'sniper'
  | 'lmg'
  | 'rpg'
  | 'railgun'
  | 'poopgun'
  | 'chickengun'
  | 'vineboom'
  | 'jupiter2011'
  | 'revolver'
  | 'mp5'
  | 'p90'
  | 'scar'
  | 'pump870'
  | 'awm'
  | 'minigun';

export type ArmorId = 'tier0' | 'tier1' | 'tier2' | 'tier3' | 'tier4' | 'tier5' | 'tier6' | 'tier7';
export type BioPerkId = 'agility' | 'stamina' | 'regen' | 'scavenger';
export type AbilityId = 'freeze' | 'heal' | 'speed' | 'overdrive' | 'flight';
export type AmmoModId = 'none' | 'cryo' | 'fire' | 'lightning';
export type CamoId =
  | 'default'
  | 'urban_hex'
  | 'desert_viper'
  | 'crimson_carbon'
  | 'arctic_cryo'
  | 'bio_reactor'
  | 'neon_cyber'
  | 'molten_obsidian'
  | 'void_nebula'
  | 'prismatic_gold';
export type CamoRarity = 'standard' | 'tactical' | 'spec_ops' | 'animated' | 'mastery';
export type ZombieTypeKey =
  | 'shambler'
  | 'sprinter'
  | 'spitter'
  | 'healer'
  | 'leaper'
  | 'tank'
  | 'boss_overlord'
  | 'boss_necromancer'
  | 'boss_executioner';

export type ShopTab = 'weapons' | 'mastery' | 'camos' | 'armor' | 'bio' | 'abilities' | 'ammo';
export type UpgradeStat = 'damage' | 'fireRate' | 'magSize' | 'reloadTime' | 'recoil' | 'range';
export type NpcUpgradeStat = 'dmg' | 'rof' | 'reload' | 'mag';

export interface WeaponDef {
  id: WeaponId;
  keyNum: string;
  shortName: string;
  name: string;
  desc: string;
  cost: number;
  damage: number;
  fireRate: number;
  magSize: number;
  maxReserve: number;
  reloadTime: number;
  pellets: number;
  pierceCount: number;
  spread: number;
  adsFov: number;
  recoil: number;
  recoilPitch: number;
  recoilYaw: number;
  blastRadius?: number;
  isLauncher?: boolean;
  isRailgun?: boolean;
  isShotgun?: boolean;
  isPoopGun?: boolean;
  isChickenGun?: boolean;
  isVineBoom?: boolean;
  isJupiterGun?: boolean;
  headshotMult?: number;
  range?: number;
}

export interface WeaponUpgradeState {
  damage: number;
  fireRate: number;
  magSize: number;
  reloadTime: number;
  recoil: number;
  range: number;
}

export const WEAPON_ORDER: WeaponId[] = [
  'p17',
  'deagle',
  'carbine',
  'smg',
  'shotgun',
  'rifle',
  'autoshotgun',
  'sniper',
  'lmg',
  'rpg',
  'railgun',
  'poopgun',
  'chickengun',
  'revolver',
  'mp5',
  'p90',
  'scar',
  'pump870',
  'awm',
  'minigun',
  'vineboom',
  'jupiter2011',
];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  p17: {
    id: 'p17',
    keyNum: '1',
    shortName: 'GLOCK 17',
    name: 'Glock 17 9mm Sidearm',
    desc: 'Scuffed security-issue 9mm handgun with worn parkerized slide and reliable action.',
    cost: 0,
    damage: 25,
    fireRate: 0.175,
    magSize: 17,
    maxReserve: 153,
    reloadTime: 1.35,
    pellets: 1,
    pierceCount: 1,
    spread: 0.004,
    adsFov: 54,
    recoil: 0.018,
    recoilPitch: 0.013,
    recoilYaw: 0.0055,
    headshotMult: 2.0,
  },
  deagle: {
    id: 'deagle',
    keyNum: '2',
    shortName: 'DESERT EAGLE',
    name: 'Desert Eagle .50 AE',
    desc: 'Pitted blued-steel hand cannon with 2.5x headshot stopping power and 2-target penetration.',
    cost: 320,
    damage: 88,
    fireRate: 0.28,
    magSize: 9,
    maxReserve: 90,
    reloadTime: 1.65,
    pellets: 1,
    pierceCount: 2,
    spread: 0.003,
    adsFov: 50,
    recoil: 0.055,
    recoilPitch: 0.036,
    recoilYaw: 0.014,
    headshotMult: 2.5,
  },
  carbine: {
    id: 'carbine',
    keyNum: '3',
    shortName: 'M4A1',
    name: 'M4A1 SOPMOD Carbine',
    desc: 'Taped-grip automatic service carbine recovered from a collapsed containment corridor.',
    cost: 520,
    damage: 31,
    fireRate: 0.12,
    magSize: 28,
    maxReserve: 224,
    reloadTime: 1.85,
    pellets: 1,
    pierceCount: 1,
    spread: 0.005,
    adsFov: 48,
    recoil: 0.022,
    recoilPitch: 0.014,
    recoilYaw: 0.0075,
    headshotMult: 2.0,
  },
  smg: {
    id: 'smg',
    keyNum: '4',
    shortName: 'KRISS VECTOR',
    name: 'Kriss Vector SMG',
    desc: 'High-RPM close-quarters submachine gun with heat-scorched suppressor.',
    cost: 780,
    damage: 23,
    fireRate: 0.068,
    magSize: 40,
    maxReserve: 320,
    reloadTime: 1.6,
    pellets: 1,
    pierceCount: 1,
    spread: 0.01,
    adsFov: 50,
    recoil: 0.016,
    recoilPitch: 0.0095,
    recoilYaw: 0.0085,
    headshotMult: 1.9,
  },
  shotgun: {
    id: 'shotgun',
    keyNum: '5',
    shortName: 'SPAS-12',
    name: 'Franchi SPAS-12 Shotgun',
    desc: 'Scarred wood-stock 12-gauge firing 9 heavy buckshot pellets that tear through 3 undead.',
    cost: 1200,
    damage: 36,
    fireRate: 0.68,
    magSize: 8,
    maxReserve: 72,
    reloadTime: 2.3,
    pellets: 9,
    pierceCount: 3,
    spread: 0.048,
    adsFov: 52,
    recoil: 0.085,
    recoilPitch: 0.044,
    recoilYaw: 0.016,
    isShotgun: true,
    range: 26,
    headshotMult: 1.7,
  },
  rifle: {
    id: 'rifle',
    keyNum: '6',
    shortName: 'AK-47',
    name: 'AK-47 Assault Rifle',
    desc: 'Weathered steel-frame battle rifle firing armor-piercing rounds through 2 creatures.',
    cost: 1850,
    damage: 46,
    fireRate: 0.105,
    magSize: 42,
    maxReserve: 336,
    reloadTime: 2.05,
    pellets: 1,
    pierceCount: 2,
    spread: 0.004,
    adsFov: 44,
    recoil: 0.03,
    recoilPitch: 0.0185,
    recoilYaw: 0.0095,
    headshotMult: 2.1,
  },
  autoshotgun: {
    id: 'autoshotgun',
    keyNum: '7',
    shortName: 'AA-12 DRUM',
    name: 'AA-12 Corridor Sweeper',
    desc: 'Oil-stained 20-round drum auto-shotgun delivering 8 tight-spread buckshot pellets.',
    cost: 2450,
    damage: 28,
    fireRate: 0.24,
    magSize: 20,
    maxReserve: 140,
    reloadTime: 2.65,
    pellets: 8,
    pierceCount: 3,
    spread: 0.021,
    adsFov: 50,
    recoil: 0.055,
    recoilPitch: 0.028,
    recoilYaw: 0.013,
    isShotgun: true,
    range: 28,
    headshotMult: 1.65,
  },
  sniper: {
    id: 'sniper',
    keyNum: '8',
    shortName: 'BARRETT .50',
    name: 'Barrett M82A1 Anti-Materiel Rifle',
    desc: 'Long-barrel rusted-steel sniper piercing 4 horrors with 3.0x headshot lethality.',
    cost: 2900,
    damage: 215,
    fireRate: 0.78,
    magSize: 6,
    maxReserve: 54,
    reloadTime: 1.9,
    pellets: 1,
    pierceCount: 4,
    spread: 0.0006,
    adsFov: 28,
    recoil: 0.095,
    recoilPitch: 0.052,
    recoilYaw: 0.018,
    headshotMult: 3.0,
  },
  lmg: {
    id: 'lmg',
    keyNum: '9',
    shortName: 'M249 LMG',
    name: 'M249 Saw-Tooth Machine Gun',
    desc: '100-round belt-fed suppression gun dragged from the quarantine barricade.',
    cost: 4200,
    damage: 36,
    fireRate: 0.096,
    magSize: 100,
    maxReserve: 500,
    reloadTime: 3.2,
    pellets: 1,
    pierceCount: 2,
    spread: 0.009,
    adsFov: 48,
    recoil: 0.025,
    recoilPitch: 0.0155,
    recoilYaw: 0.0115,
    headshotMult: 2.0,
  },
  rpg: {
    id: 'rpg',
    keyNum: '0',
    shortName: 'RPG-7',
    name: 'RPG-7 Rocket Launcher',
    desc: 'Rusted olive-iron ordnance tube firing incendiary warheads into undead hordes.',
    cost: 5200,
    damage: 680,
    blastRadius: 8.5,
    fireRate: 1.25,
    magSize: 2,
    maxReserve: 16,
    reloadTime: 2.9,
    pellets: 1,
    pierceCount: 1,
    spread: 0.0015,
    adsFov: 46,
    recoil: 0.12,
    recoilPitch: 0.058,
    recoilYaw: 0.02,
    isLauncher: true,
  },
  railgun: {
    id: 'railgun',
    keyNum: '-',
    shortName: 'ARC-9 COIL',
    name: 'ARC-9 Experimental Coilgun',
    desc: 'Hold to charge a scorching tungsten-arc discharge and violent shockwave detonation.',
    cost: 8000,
    damage: 638,
    blastRadius: 10.2,
    fireRate: 0.45,
    magSize: 4,
    maxReserve: 24,
    reloadTime: 2.7,
    pellets: 1,
    pierceCount: 8,
    spread: 0.0004,
    adsFov: 42,
    recoil: 0.11,
    recoilPitch: 0.046,
    recoilYaw: 0.017,
    isRailgun: true,
    headshotMult: 2.2,
  },
  poopgun: {
    id: 'poopgun',
    keyNum: '=',
    shortName: 'POOP GUN',
    name: 'Plunger-9000 Tactical Poop Cannon',
    desc: 'Pneumatic porcelain blaster firing googly-eyed swirling turds that SPLAT, stink-stun specters, and leave toxic puddles!',
    cost: 10000,
    damage: 760,
    blastRadius: 7.0,
    fireRate: 0.42,
    magSize: 12,
    maxReserve: 96,
    reloadTime: 1.85,
    pellets: 1,
    pierceCount: 1,
    spread: 0.014,
    adsFov: 50,
    recoil: 0.055,
    recoilPitch: 0.024,
    recoilYaw: 0.012,
    isPoopGun: true,
    headshotMult: 2.0,
  },
  chickengun: {
    id: 'chickengun',
    keyNum: '[',
    shortName: 'CHICKEN',
    name: 'Cluck-O-Matic Rubber Chicken Cannon',
    desc: 'Launches shrieking googly-eyed rubber chickens that explode into feathers and panic-stun specters!',
    cost: 3200,
    damage: 340,
    blastRadius: 5.5,
    fireRate: 0.34,
    magSize: 16,
    maxReserve: 128,
    reloadTime: 1.65,
    pellets: 1,
    pierceCount: 1,
    spread: 0.015,
    adsFov: 50,
    recoil: 0.048,
    recoilPitch: 0.021,
    recoilYaw: 0.011,
    isChickenGun: true,
    headshotMult: 1.9,
  },
  vineboom: {
    id: 'vineboom',
    keyNum: ']',
    shortName: 'VINE BOOM',
    name: '1000dB Vine-Boom Bass Cannon',
    desc: 'Blasts an ear-rattling meme bass shockwave beam that pierces 6 specters and yeets crowds backward!',
    cost: 6800,
    damage: 520,
    blastRadius: 6.2,
    fireRate: 0.55,
    magSize: 10,
    maxReserve: 80,
    reloadTime: 1.75,
    pellets: 1,
    pierceCount: 6,
    spread: 0.002,
    adsFov: 48,
    recoil: 0.095,
    recoilPitch: 0.042,
    recoilYaw: 0.016,
    isVineBoom: true,
    headshotMult: 2.2,
  },
  jupiter2011: {
    id: 'jupiter2011',
    keyNum: '\\',
    shortName: 'JUPITER 2011',
    name: 'Jupiter 2011 Incident Anomaly Cannon',
    desc: 'Classified VHS cosmic launcher firing spinning mini-Jupiters that trigger a Great Red Spot gravity vortex!',
    cost: 12500,
    damage: 880,
    blastRadius: 8.8,
    fireRate: 0.72,
    magSize: 6,
    maxReserve: 48,
    reloadTime: 2.2,
    pellets: 1,
    pierceCount: 1,
    spread: 0.006,
    adsFov: 46,
    recoil: 0.11,
    recoilPitch: 0.048,
    recoilYaw: 0.018,
    isJupiterGun: true,
    headshotMult: 2.1,
  },

  revolver: {
    id: 'revolver', keyNum: 'F1', shortName: 'PYTHON .357', name: 'Colt Python .357 Magnum',
    desc: 'Six-shot polished revolver, huge headshot damage, slow reload.',
    cost: 650, damage: 105, fireRate: 0.42, magSize: 6, maxReserve: 72, reloadTime: 2.4,
    pellets: 1, pierceCount: 2, spread: 0.0025, adsFov: 50, recoil: 0.06, recoilPitch: 0.04, recoilYaw: 0.012, headshotMult: 2.6,
  },
  mp5: {
    id: 'mp5', keyNum: 'F2', shortName: 'MP5A3', name: 'HK MP5A3 Submachine Gun',
    desc: 'Smooth controllable 9mm SMG, tight spread, fast reload.',
    cost: 950, damage: 26, fireRate: 0.082, magSize: 32, maxReserve: 288, reloadTime: 1.55,
    pellets: 1, pierceCount: 1, spread: 0.006, adsFov: 50, recoil: 0.014, recoilPitch: 0.008, recoilYaw: 0.006, headshotMult: 2.0,
  },
  p90: {
    id: 'p90', keyNum: 'F3', shortName: 'FN P90', name: 'FN P90 PDW',
    desc: '50-round bullpup hose, armour-piercing 5.7mm through 2 undead.',
    cost: 1600, damage: 24, fireRate: 0.06, magSize: 50, maxReserve: 350, reloadTime: 2.0,
    pellets: 1, pierceCount: 2, spread: 0.009, adsFov: 50, recoil: 0.013, recoilPitch: 0.007, recoilYaw: 0.007, headshotMult: 1.9,
  },
  scar: {
    id: 'scar', keyNum: 'F4', shortName: 'SCAR-L', name: 'FN SCAR-L Assault Rifle',
    desc: 'Modern 5.56 rifle, accurate and hard-hitting at range.',
    cost: 2100, damage: 42, fireRate: 0.098, magSize: 30, maxReserve: 270, reloadTime: 1.9,
    pellets: 1, pierceCount: 2, spread: 0.0035, adsFov: 46, recoil: 0.024, recoilPitch: 0.015, recoilYaw: 0.008, headshotMult: 2.1,
  },
  pump870: {
    id: 'pump870', keyNum: 'F5', shortName: 'REM 870', name: 'Remington 870 Tactical Pump',
    desc: 'Classic pump shotgun, 10 heavy pellets, brutal up close.',
    cost: 1100, damage: 40, fireRate: 0.82, magSize: 7, maxReserve: 63, reloadTime: 2.5,
    pellets: 10, pierceCount: 3, spread: 0.052, adsFov: 52, recoil: 0.095, recoilPitch: 0.05, recoilYaw: 0.018, isShotgun: true, range: 24, headshotMult: 1.7,
  },
  awm: {
    id: 'awm', keyNum: 'F6', shortName: 'AWM .338', name: 'AI AWM Bolt-Action Sniper',
    desc: 'Bolt-action .338 Lapua, one shot deletes heads through 5 undead.',
    cost: 3400, damage: 320, fireRate: 1.35, magSize: 5, maxReserve: 45, reloadTime: 2.6,
    pellets: 1, pierceCount: 5, spread: 0.0004, adsFov: 24, recoil: 0.11, recoilPitch: 0.06, recoilYaw: 0.02, headshotMult: 3.2,
  },
  minigun: {
    id: 'minigun', keyNum: 'F7', shortName: 'M134 MINI', name: 'M134 Minigun',
    desc: 'Spinning 200-round bullet hose. Shreds hordes, eats ammo.',
    cost: 6500, damage: 30, fireRate: 0.045, magSize: 200, maxReserve: 600, reloadTime: 4.2,
    pellets: 1, pierceCount: 2, spread: 0.014, adsFov: 52, recoil: 0.02, recoilPitch: 0.01, recoilYaw: 0.012, headshotMult: 1.8,
  },
};

export interface ArmorDef {
  id: ArmorId;
  tierNum: number;
  reqId?: ArmorId;
  name: string;
  shortLabel: string;
  cost: number;
  maxHp: number;
  dmgReduction: number;
  speedMult: number;
  staminaDrainMult: number;
  desc: string;
}

export const ARMOR_TIERS: Record<ArmorId, ArmorDef> = {
  tier0: {
    id: 'tier0',
    tierNum: 0,
    name: 'Standard Recon Vest',
    shortLabel: 'RECON (100% SPD)',
    cost: 0,
    maxHp: 100,
    dmgReduction: 0,
    speedMult: 1.0,
    staminaDrainMult: 1.0,
    desc: 'Ultralight tactical harness with full 100% sprint mobility.',
  },
  tier1: {
    id: 'tier1',
    tierNum: 1,
    reqId: 'tier0',
    name: 'Tier I: Kevlar Flak Vest',
    shortLabel: 'TIER I (93% SPD)',
    cost: 450,
    maxHp: 135,
    dmgReduction: 0.18,
    speedMult: 0.93,
    staminaDrainMult: 1.12,
    desc: '+35 Max HP, 18% Damage Reduction, 93% Move Speed.',
  },
  tier2: {
    id: 'tier2',
    tierNum: 2,
    reqId: 'tier1',
    name: 'Tier II: Ceramic Plate Carrier',
    shortLabel: 'TIER II (85% SPD)',
    cost: 1050,
    maxHp: 175,
    dmgReduction: 0.32,
    speedMult: 0.85,
    staminaDrainMult: 1.25,
    desc: '+75 Max HP, 32% Damage Reduction, 85% Move Speed.',
  },
  tier3: {
    id: 'tier3',
    tierNum: 3,
    reqId: 'tier2',
    name: 'Tier III: Exo-Titanium Rig',
    shortLabel: 'TIER III (76% SPD)',
    cost: 2100,
    maxHp: 225,
    dmgReduction: 0.46,
    speedMult: 0.76,
    staminaDrainMult: 1.42,
    desc: '+125 Max HP, 46% Damage Reduction, 76% Move Speed.',
  },
  tier4: {
    id: 'tier4',
    tierNum: 4,
    reqId: 'tier3',
    name: 'Tier IV: Juggernaut Dreadnought',
    shortLabel: 'TIER IV (67% SPD)',
    cost: 3600,
    maxHp: 280,
    dmgReduction: 0.6,
    speedMult: 0.67,
    staminaDrainMult: 1.65,
    desc: '+180 Max HP, 60% Damage Reduction, 67% Move Speed.',
  },
  tier5: {
    id: 'tier5',
    tierNum: 5,
    reqId: 'tier4',
    name: 'Tier V: Valkyrie Nano-Weave',
    shortLabel: 'TIER V (74% SPD)',
    cost: 6400,
    maxHp: 350,
    dmgReduction: 0.7,
    speedMult: 0.74,
    staminaDrainMult: 1.45,
    desc: '+250 Max HP, 70% Damage Reduction, 74% Move Speed (Servo-Assisted).',
  },
  tier6: {
    id: 'tier6',
    tierNum: 6,
    reqId: 'tier5',
    name: 'Tier VI: Aegis Cryo-Plating',
    shortLabel: 'TIER VI (70% SPD)',
    cost: 11000,
    maxHp: 440,
    dmgReduction: 0.78,
    speedMult: 0.7,
    staminaDrainMult: 1.5,
    desc: '+340 Max HP, 78% Damage Reduction, 70% Move Speed.',
  },
  tier7: {
    id: 'tier7',
    tierNum: 7,
    reqId: 'tier6',
    name: 'Tier VII: Omega Singularity Exosuit',
    shortLabel: 'TIER VII (82% SPD)',
    cost: 18500,
    maxHp: 560,
    dmgReduction: 0.85,
    speedMult: 0.82,
    staminaDrainMult: 1.25,
    desc: '+460 Max HP, 85% Damage Reduction, 82% Move Speed (Apex Reactor Suit).',
  },
};

export const ARMOR_ORDER: ArmorId[] = ['tier0', 'tier1', 'tier2', 'tier3', 'tier4', 'tier5', 'tier6', 'tier7'];

export interface CamoDef {
  id: CamoId;
  name: string;
  rarity: CamoRarity;
  cost: number;
  animated: boolean;
  desc: string;
  milestone?: {
    stat: 'totalKills' | 'headshots' | 'bestWave';
    target: number;
    label: string;
  };
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
}

export const CAMO_ORDER: CamoId[] = [
  'default',
  'urban_hex',
  'desert_viper',
  'crimson_carbon',
  'arctic_cryo',
  'bio_reactor',
  'neon_cyber',
  'molten_obsidian',
  'void_nebula',
  'prismatic_gold',
];

export const CAMOS: Record<CamoId, CamoDef> = {
  default: {
    id: 'default',
    name: 'Weathered Blued Steel',
    rarity: 'standard',
    cost: 0,
    animated: false,
    desc: 'Oil-stained parkerized steel, scarred walnut stock, and dull worn iron hardware.',
    primaryHex: '#25292d',
    secondaryHex: '#121518',
    accentHex: '#9e2222',
  },
  urban_hex: {
    id: 'urban_hex',
    name: 'Urban Hex Digital',
    rarity: 'tactical',
    cost: 450,
    animated: true,
    desc: 'Angular titanium hex side-shrouds, vented muzzle compensator & pulsing tactical laser module.',
    primaryHex: '#475569',
    secondaryHex: '#1e293b',
    accentHex: '#cbd5e1',
  },
  desert_viper: {
    id: 'desert_viper',
    name: 'Desert Viper',
    rarity: 'tactical',
    cost: 650,
    animated: true,
    desc: 'Serrated brass heat-shield vents, fang stabilizer fins & reactive desert-mirage thermal glow.',
    primaryHex: '#b48a54',
    secondaryHex: '#5c4023',
    accentHex: '#f59e0b',
  },
  crimson_carbon: {
    id: 'crimson_carbon',
    name: 'Crimson Carbon',
    rarity: 'spec_ops',
    cost: 1200,
    animated: true,
    milestone: { stat: 'totalKills', target: 35, label: '35 Total Kills' },
    desc: 'Swept 3K carbon-fiber aero winglets, crimson muzzle fangs & fire-reactive overdrive vents.',
    primaryHex: '#1e1b22',
    secondaryHex: '#991b1b',
    accentHex: '#ef4444',
  },
  arctic_cryo: {
    id: 'arctic_cryo',
    name: 'Arctic Cryo-Shard',
    rarity: 'spec_ops',
    cost: 1600,
    animated: true,
    milestone: { stat: 'headshots', target: 15, label: '15 Run Headshots' },
    desc: 'Glacial barrel blades, cryo-coolant manifolds & levitating frost shards spinning along the frame.',
    primaryHex: '#cbd5e1',
    secondaryHex: '#0284c7',
    accentHex: '#7dd3fc',
  },
  bio_reactor: {
    id: 'bio_reactor',
    name: 'Bio-Hazard Pulse',
    rarity: 'animated',
    cost: 2800,
    animated: true,
    desc: 'Twin pressurized mutagen canisters, hazard collars & surging bioluminescent plasma coils.',
    primaryHex: '#064e3b',
    secondaryHex: '#052e16',
    accentHex: '#34d399',
  },
  neon_cyber: {
    id: 'neon_cyber',
    name: 'Hyper-Cyber Grid',
    rarity: 'animated',
    cost: 4200,
    animated: true,
    desc: 'Levitating holo-rails, counter-rotating neon barrel gyro ring & firing plasma data surges.',
    primaryHex: '#0f172a',
    secondaryHex: '#0284c7',
    accentHex: '#22d3ee',
  },
  molten_obsidian: {
    id: 'molten_obsidian',
    name: 'Molten Obsidian',
    rarity: 'animated',
    cost: 5800,
    animated: true,
    desc: 'Breathing volcanic obsidian armor plates, magma muzzle fangs & orbiting incandescent embers.',
    primaryHex: '#18181b',
    secondaryHex: '#9a3412',
    accentHex: '#f97316',
  },
  void_nebula: {
    id: 'void_nebula',
    name: 'Void Nebula',
    rarity: 'animated',
    cost: 7500,
    animated: true,
    desc: 'Dark-matter containment prongs, orbiting GLSL plasma singularity ring & levitating void prisms.',
    primaryHex: '#1e1b4b',
    secondaryHex: '#7e22ce',
    accentHex: '#e879f9',
  },
  prismatic_gold: {
    id: 'prismatic_gold',
    name: '24K Damascus Gold',
    rarity: 'mastery',
    cost: 12000,
    animated: true,
    milestone: { stat: 'bestWave', target: 10, label: 'Reach Wave 10' },
    desc: 'Mastery 24K royal filigree shroud, gilded crown fins & orbiting prismatic diamond satellites.',
    primaryHex: '#f59e0b',
    secondaryHex: '#78350f',
    accentHex: '#fef08a',
  },
};

export function createDefaultWeaponCamos(): Record<WeaponId, CamoId> {
  return {
    p17: 'default',
    deagle: 'default',
    carbine: 'default',
    smg: 'default',
    shotgun: 'default',
    rifle: 'default',
    autoshotgun: 'default',
    sniper: 'default',
    lmg: 'default',
    rpg: 'default',
    railgun: 'default',
    poopgun: 'default',
    chickengun: 'default',
    vineboom: 'default',
    jupiter2011: 'default',
    revolver: 'default', mp5: 'default', p90: 'default', scar: 'default', pump870: 'default', awm: 'default', minigun: 'default',
  };
}

export function createDefaultUnlockedCamos(): Record<CamoId, boolean> {
  return {
    default: true,
    urban_hex: false,
    desert_viper: false,
    crimson_carbon: false,
    arctic_cryo: false,
    bio_reactor: false,
    neon_cyber: false,
    molten_obsidian: false,
    void_nebula: false,
    prismatic_gold: false,
  };
}

export interface BioPerkDef {
  id: BioPerkId;
  name: string;
  desc: string;
  baseCost: number;
  costStep: number;
  maxLv: number;
  accent: string;
}

export const BIO_PERKS: Record<BioPerkId, BioPerkDef> = {
  agility: {
    id: 'agility',
    name: 'Agility & Sprint Speed',
    desc: '+7% movement & sprint speed per level (up to +35%).',
    baseCost: 750,
    costStep: 650,
    maxLv: 5,
    accent: 'emerald',
  },
  stamina: {
    id: 'stamina',
    name: 'Stamina & Lung Capacity',
    desc: '-14% sprint stamina drain & +25% stamina recovery per level.',
    baseCost: 650,
    costStep: 550,
    maxLv: 5,
    accent: 'sky',
  },
  regen: {
    id: 'regen',
    name: 'Bio-Cellular Regen',
    desc: '+1.5 HP/sec passive regen & +15 Max HP per level.',
    baseCost: 950,
    costStep: 800,
    maxLv: 5,
    accent: 'rose',
  },
  scavenger: {
    id: 'scavenger',
    name: 'Bounty & Scavenger',
    desc: '+15% bonus credits per kill & +1 Max Grenade every 2 levels.',
    baseCost: 850,
    costStep: 700,
    maxLv: 5,
    accent: 'amber',
  },
};

export interface AbilityDef {
  id: AbilityId;
  name: string;
  desc: string;
  cost: number;
  baseDuration: number;
  durationPerLv: number;
  cooldown: number;
  color: string;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  freeze: {
    id: 'freeze',
    name: 'Time Freeze',
    desc: 'Freezes all specters, bosses, abilities & enemy projectiles.',
    cost: 12000,
    baseDuration: 4.5,
    durationPerLv: 1.5,
    cooldown: 28,
    color: '#38bdf8',
  },
  heal: {
    id: 'heal',
    name: 'Nano Heal',
    desc: 'Instant +70% HP restore + temporary invulnerability shield.',
    cost: 10000,
    baseDuration: 5.0,
    durationPerLv: 1.5,
    cooldown: 24,
    color: '#34d399',
  },
  speed: {
    id: 'speed',
    name: 'Super Speed',
    desc: 'Massive movement boost & infinite sprint stamina.',
    cost: 11000,
    baseDuration: 5.0,
    durationPerLv: 1.5,
    cooldown: 22,
    color: '#fbbf24',
  },
  overdrive: {
    id: 'overdrive',
    name: '3x Damage',
    desc: 'Multiplies all player weapon damage by 3x.',
    cost: 15000,
    baseDuration: 5.0,
    durationPerLv: 1.5,
    cooldown: 30,
    color: '#f43f5e',
  },
  flight: {
    id: 'flight',
    name: 'Aero Flight',
    desc: 'Engage tactical thrusters to fly for 10s ([SPACE] Up • [T] Down).',
    cost: 25000,
    baseDuration: 10.0,
    durationPerLv: 1.5,
    cooldown: 60,
    color: '#818cf8',
  },
};

export const FLIGHT_COOLDOWN_MAX_LV = 5;
export const FLIGHT_COOLDOWN_REDUCTION_PER_LV = 6; // 60s -> 54s -> 48s -> 42s -> 36s -> 30s

export function getFlightCooldownUpgradeCost(lv: number): number {
  const safeLv = Math.max(0, Math.floor(lv || 0));
  return 4000 + safeLv * 3000;
}

export function getAbilityCooldown(id: AbilityId, flightCooldownLv = 0): number {
  const base = ABILITIES[id].cooldown;
  if (id !== 'flight') return base;
  const clampedLv = Math.max(0, Math.min(FLIGHT_COOLDOWN_MAX_LV, Math.floor(flightCooldownLv || 0)));
  return Math.max(15, base - clampedLv * FLIGHT_COOLDOWN_REDUCTION_PER_LV);
}

export interface AmmoModDef {
  id: AmmoModId;
  name: string;
  short: string;
  cost: number;
  hex: number;
  desc: string;
}

export const AMMO_MODS: Record<AmmoModId, AmmoModDef> = {
  none: {
    id: 'none',
    name: 'Standard Ballistic Rounds',
    short: '',
    cost: 0,
    hex: 0xdfd9c3,
    desc: 'Weathered brass-cased lead rounds with warm powder muzzle flash.',
  },
  cryo: {
    id: 'cryo',
    name: 'Cryo Rounds',
    short: 'CRYO',
    cost: 3500,
    hex: 0x38bdf8,
    desc: 'Slows hit specters by 45% (Bosses 25%) for 3.5 seconds.',
  },
  fire: {
    id: 'fire',
    name: 'Incendiary Rounds',
    short: 'FIRE',
    cost: 4500,
    hex: 0xf97316,
    desc: 'Ignites hit specters for 3.5s, dealing wave-scaled burn damage.',
  },
  lightning: {
    id: 'lightning',
    name: 'Chain Lightning',
    short: 'SHOCK',
    cost: 6000,
    hex: 0xa855f7,
    desc: 'Arcs 45% shock damage to up to 2 nearby specters within 7m.',
  },
};

export interface ZombieDef {
  name: string;
  hp: number;
  speed: number;
  damage: number;
  scale: number;
  skinColor: number;
  shirtColor: number;
  eyeColor: number;
  score: number;
  killCredits: number;
  headshotBonus: number;
  isBoss?: boolean;
  bossStyle?: 'overlord' | 'necromancer' | 'executioner';
}

export const ZOMBIE_TYPES: Record<ZombieTypeKey, ZombieDef> = {
  shambler: {
    name: 'Corridor Shambler',
    hp: 150, // Glock 25dmg=6 shots, katana one-shots wave 1
    speed: 3.1,
    damage: 14,
    scale: 1.0,
    skinColor: 0x9fa399,
    shirtColor: 0x262b2c,
    eyeColor: 0xd9d4bc,
    score: 100,
    killCredits: 22,
    headshotBonus: 55,
  },
  sprinter: {
    name: 'Hollow Runner',
    hp: 155,
    speed: 5.3,
    damage: 11,
    scale: 0.92,
    skinColor: 0x918d82,
    shirtColor: 0x3a2422,
    eyeColor: 0xe6d6a8,
    score: 140,
    killCredits: 32,
    headshotBonus: 80,
  },
  spitter: {
    name: 'Bile Wretch',
    hp: 260,
    speed: 2.85,
    damage: 12,
    scale: 1.05,
    skinColor: 0x7c8a6e,
    shirtColor: 0x1d261e,
    eyeColor: 0xaab86c,
    score: 190,
    killCredits: 45,
    headshotBonus: 110,
  },
  healer: {
    name: 'Ward Nurse',
    hp: 290,
    speed: 2.95,
    damage: 12,
    scale: 1.04,
    skinColor: 0xb6b8ae,
    shirtColor: 0x747a77,
    eyeColor: 0xc2d6c4,
    score: 230,
    killCredits: 60,
    headshotBonus: 135,
  },
  leaper: {
    name: 'Shadow Stalker',
    hp: 240,
    speed: 4.3,
    damage: 18,
    scale: 0.96,
    skinColor: 0x1a1e22,
    shirtColor: 0x0b0e11,
    eyeColor: 0xe4e0d0,
    score: 210,
    killCredits: 50,
    headshotBonus: 120,
  },
  tank: {
    name: 'Butcher Husk',
    hp: 820,
    speed: 2.15,
    damage: 28,
    scale: 1.48,
    skinColor: 0x7e7571,
    shirtColor: 0x2e1a1a,
    eyeColor: 0xc46b5e,
    score: 350,
    killCredits: 85,
    headshotBonus: 190,
  },
  boss_overlord: {
    name: 'THE HALLWAY WARDEN',
    hp: 2800,
    speed: 5.35,
    damage: 38,
    scale: 2.15,
    skinColor: 0x87837a,
    shirtColor: 0x15181b,
    eyeColor: 0xd94848,
    score: 1200,
    killCredits: 360,
    headshotBonus: 550,
    isBoss: true,
    bossStyle: 'overlord',
  },
  boss_necromancer: {
    name: 'THE PLAGUE SURGEON',
    hp: 3400,
    speed: 5.25,
    damage: 34,
    scale: 2.05,
    skinColor: 0x9ca496,
    shirtColor: 0x1e2624,
    eyeColor: 0xb5cca3,
    score: 1600,
    killCredits: 480,
    headshotBonus: 700,
    isBoss: true,
    bossStyle: 'necromancer',
  },
  boss_executioner: {
    name: 'THE IRON EXECUTIONER',
    hp: 4200,
    speed: 4.15,
    damage: 44,
    scale: 2.25,
    skinColor: 0x6b6f72,
    shirtColor: 0x14171a,
    eyeColor: 0xdfd9c3,
    score: 2200,
    killCredits: 650,
    headshotBonus: 900,
    isBoss: true,
    bossStyle: 'executioner',
  },
};

export const NPC_UNLOCK_COST = 25000;
export const NPC_REVIVE_COST = 5000;

export const NPC_ARMOR_SHOP = {
  medkit: { label: 'Field Medkit (+50 HP)', cost: 200, amount: 50 },
  vest: { label: 'Kevlar Vest (+75 Armor)', cost: 600, amount: 75 },
  full: { label: 'Full Tactical Plate (Fill Armor)', cost: 950 },
  exo: { label: 'Juggernaut Exo-Armor (Max 200)', cost: 5200, refillCost: 1200, maxArmor: 200, dmgReduction: 0 },
  titan: { label: 'Titan Nano-Armor (Max 350)', cost: 8500, refillCost: 2500, maxArmor: 350, dmgReduction: 0 },
  aegis: {
    label: 'Aegis Dreadnought (Max 500 + 35% DR)',
    cost: 16000,
    refillCost: 4400,
    maxArmor: 500,
    dmgReduction: 0.35,
  },
} as const;

export const MYSTERY_POOL: Array<{ id: WeaponId; weight: number }> = [
  { id: 'deagle', weight: 16 },
  { id: 'carbine', weight: 15 },
  { id: 'smg', weight: 14 },
  { id: 'shotgun', weight: 12 },
  { id: 'rifle', weight: 11 },
  { id: 'autoshotgun', weight: 9 },
  { id: 'sniper', weight: 8 },
  { id: 'lmg', weight: 6 },
  { id: 'rpg', weight: 5 },
  { id: 'railgun', weight: 4 },
  { id: 'poopgun', weight: 3 },
  { id: 'chickengun', weight: 7 },
  { id: 'vineboom', weight: 5 },
  { id: 'jupiter2011', weight: 3 },
  { id: 'revolver', weight: 13 },
  { id: 'mp5', weight: 13 },
  { id: 'p90', weight: 10 },
  { id: 'scar', weight: 10 },
  { id: 'pump870', weight: 11 },
  { id: 'awm', weight: 7 },
  { id: 'minigun', weight: 4 },
];

export type MapStage = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export function getMapStageForWave(wave: number): MapStage {
  // Shibuya Fog is a standalone game: every wave stays in the Tokyo district.
  // Stages 2-7 remain defined only for legacy saves / admin stage selection.
  void wave;
  return 1;
}

export function clampMapStage(raw: unknown, fallbackWave?: number): MapStage {
  if (raw === 7) return 7;
  if (raw === 6) return 6;
  if (raw === 5) return 5;
  if (raw === 4) return 4;
  if (raw === 3) return 3;
  if (raw === 2) return 2;
  if (raw === 1) return 1;
  return fallbackWave !== undefined ? getMapStageForWave(fallbackWave) : 1;
}

export function getMapHalfExtent(stage: MapStage): number {
  // Stage 1 Shibuya Fog district: 175m x 175m Tokyo street grid.
  if (stage === 1) return 87.5;
  return stage === 7 ? 112.5 : 52.5;
}

export const MAP_PREP_DURATION_SEC = 10;
export const BARRICADE_COST_TEAM_POINTS = 400;
export const BARRICADE_MAX_HP = 900;
export const TEAM_POINTS_START = 600;
export const LOOT_TEAM_POINTS = 120; // 6 crates/wave max, barricade=400 stays meaningful

export const MAP_NAMES: Record<MapStage, string> = {
  1: 'Shibuya Fog — Tokyo Base Defense',
  2: 'Blackout Containment Wing',
  3: 'St. Jude Quarantine Morgue',
  4: 'Ashfall Boiler Basement',
  5: 'Sub-Zero Cold Storage',
  6: 'Sunken Catacomb Vault',
  7: 'The Endless Dead Hall',
};

export interface WeaponMasteryRankDef {
  rank: number;
  title: string;
  badge: string;
  roman: string;
  killsRequired: number;
  color: string;
  borderColor: string;
  bgColor: string;
  badgeBg: string;
  bonusDesc: string;
  perks: {
    damageMult: number;
    reloadSpeedMult: number;
    recoilMult: number;
    magBonus: number;
    headshotMult: number;
  };
}

export const WEAPON_MASTERY_RANKS: WeaponMasteryRankDef[] = [
  {
    rank: 0,
    title: 'Recruit',
    badge: 'REC',
    roman: '0',
    killsRequired: 0,
    color: '#94a3b8',
    borderColor: 'border-slate-700',
    bgColor: 'bg-slate-900/60',
    badgeBg: 'bg-slate-800 text-slate-300 border-slate-700',
    bonusDesc: 'Standard issue field specifications',
    perks: { damageMult: 1.0, reloadSpeedMult: 1.0, recoilMult: 1.0, magBonus: 0, headshotMult: 1.0 },
  },
  {
    rank: 1,
    title: 'Marksman',
    badge: 'MRK',
    roman: 'I',
    killsRequired: 20,
    color: '#38bdf8',
    borderColor: 'border-sky-500/70',
    bgColor: 'bg-sky-950/40',
    badgeBg: 'bg-sky-500/20 text-sky-300 border-sky-400/60',
    bonusDesc: '+3% Damage • +5% Reload Speed',
    perks: { damageMult: 1.03, reloadSpeedMult: 1.05, recoilMult: 0.96, magBonus: 0, headshotMult: 1.04 },
  },
  {
    rank: 2,
    title: 'Specialist',
    badge: 'SPC',
    roman: 'II',
    killsRequired: 50,
    color: '#34d399',
    borderColor: 'border-emerald-500/70',
    bgColor: 'bg-emerald-950/40',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60',
    bonusDesc: '+6% Damage • +8% Reload • -8% Recoil',
    perks: { damageMult: 1.06, reloadSpeedMult: 1.08, recoilMult: 0.92, magBonus: 1, headshotMult: 1.08 },
  },
  {
    rank: 3,
    title: 'Veteran',
    badge: 'VET',
    roman: 'III',
    killsRequired: 100,
    color: '#c084fc',
    borderColor: 'border-purple-500/70',
    bgColor: 'bg-purple-950/40',
    badgeBg: 'bg-purple-500/20 text-purple-300 border-purple-400/60',
    bonusDesc: '+10% Damage • +12% Reload • -12% Recoil • +12% Headshots',
    perks: { damageMult: 1.1, reloadSpeedMult: 1.12, recoilMult: 0.88, magBonus: 2, headshotMult: 1.12 },
  },
  {
    rank: 4,
    title: 'Elite',
    badge: 'ELT',
    roman: 'IV',
    killsRequired: 180,
    color: '#fb923c',
    borderColor: 'border-amber-500/80',
    bgColor: 'bg-amber-950/40',
    badgeBg: 'bg-amber-500/25 text-amber-300 border-amber-400/70',
    bonusDesc: '+14% Damage • +15% Reload • -16% Recoil • +16% Headshots • Extra Ammo',
    perks: { damageMult: 1.14, reloadSpeedMult: 1.15, recoilMult: 0.84, magBonus: 3, headshotMult: 1.16 },
  },
  {
    rank: 5,
    title: 'Apex Master',
    badge: 'APEX',
    roman: 'V',
    killsRequired: 300,
    color: '#facc15',
    borderColor: 'border-yellow-400',
    bgColor: 'bg-yellow-950/50',
    badgeBg: 'bg-yellow-400/25 text-yellow-300 border-yellow-300/80',
    bonusDesc: 'APEX MASTERY: +18% Damage • +20% Reload • -20% Recoil • +22% Headshots • Golden Prestige Crest',
    perks: { damageMult: 1.18, reloadSpeedMult: 1.2, recoilMult: 0.8, magBonus: 4, headshotMult: 1.22 },
  },
];

export function getWeaponMasteryRank(kills: number): number {
  for (let i = WEAPON_MASTERY_RANKS.length - 1; i >= 0; i--) {
    if (kills >= WEAPON_MASTERY_RANKS[i].killsRequired) {
      return i;
    }
  }
  return 0;
}

export function getWeaponMasteryProgress(kills: number): {
  rank: number;
  currentDef: WeaponMasteryRankDef;
  nextDef: WeaponMasteryRankDef | null;
  killsIntoRank: number;
  killsNeeded: number;
  ratio: number;
  isMax: boolean;
} {
  const rank = getWeaponMasteryRank(kills);
  const currentDef = WEAPON_MASTERY_RANKS[rank];
  const nextDef = rank < WEAPON_MASTERY_RANKS.length - 1 ? WEAPON_MASTERY_RANKS[rank + 1] : null;
  if (!nextDef) {
    return {
      rank,
      currentDef,
      nextDef: null,
      killsIntoRank: kills - currentDef.killsRequired,
      killsNeeded: 0,
      ratio: 1,
      isMax: true,
    };
  }
  const span = nextDef.killsRequired - currentDef.killsRequired;
  const progress = Math.max(0, kills - currentDef.killsRequired);
  return {
    rank,
    currentDef,
    nextDef,
    killsIntoRank: progress,
    killsNeeded: span,
    ratio: Math.min(1, Math.max(0, progress / span)),
    isMax: false,
  };
}

export function createDefaultWeaponKills(): Record<WeaponId, number> {
  return {
    p17: 0,
    deagle: 0,
    carbine: 0,
    smg: 0,
    shotgun: 0,
    rifle: 0,
    autoshotgun: 0,
    sniper: 0,
    lmg: 0,
    rpg: 0,
    railgun: 0,
    poopgun: 0,
    chickengun: 0,
    vineboom: 0,
    jupiter2011: 0,
    revolver: 0, mp5: 0, p90: 0, scar: 0, pump870: 0, awm: 0, minigun: 0,
  };
}

export function createDefaultWeaponHeadshots(): Record<WeaponId, number> {
  return {
    p17: 0,
    deagle: 0,
    carbine: 0,
    smg: 0,
    shotgun: 0,
    rifle: 0,
    autoshotgun: 0,
    sniper: 0,
    lmg: 0,
    rpg: 0,
    railgun: 0,
    poopgun: 0,
    chickengun: 0,
    vineboom: 0,
    jupiter2011: 0,
    revolver: 0, mp5: 0, p90: 0, scar: 0, pump870: 0, awm: 0, minigun: 0,
  };
}

export interface PersistentStats {
  bestScore: number;
  bestWave: number;
  bestKills: number;
  totalKills: number;
  gamesPlayed: number;
  weaponKills?: Partial<Record<WeaponId, number>>;
  weaponHeadshots?: Partial<Record<WeaponId, number>>;
}

export interface PlayerCamosData {
  unlocked: Record<CamoId, boolean>;
  equipped: Record<WeaponId, CamoId>;
}

export interface SavedRunNpcSnapshot {
  unlocked: boolean;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  dmgReduction: number;
  holdPosition: boolean;
  equippedId: WeaponId;
  ownedWeapons: WeaponId[];
  upgrades: Record<string, { dmg: number; rof: number; reload: number; mag: number }>;
  magAmmo: Partial<Record<WeaponId, number>>;
}

export const MAX_SAVED_RUNS = 10;

export type SavedRunMode = 'solo' | 'coop';

export interface SavedCoopPlayerSnapshot {
  name: string;
  usernameKey: string;
  credits: number;
  score: number;
  kills: number;
  headshots: number;
  hp: number;
  maxHp: number;
  armorId: ArmorId;
  ownedArmors: Record<ArmorId, boolean>;
  currentWeapon: WeaponId;
  ownedWeapons: Record<WeaponId, boolean>;
  equippedHotbar?: WeaponId[];
  weaponAmmo: Record<WeaponId, number>;
  weaponReserve: Record<WeaponId, number>;
  weaponUpgrades: Record<WeaponId, WeaponUpgradeState>;
  bioPerks: Record<BioPerkId, number>;
  ammoMod: AmmoModId;
  ownedAmmoMods: Record<AmmoModId, boolean>;
  equippedAbility: AbilityId | null;
  ownedAbilities: Partial<Record<AbilityId, boolean>>;
  abilityUpgrades: Record<AbilityId, number>;
  flightCooldownLv?: number;
  grenades: number;
  maxGrenades: number;
  minesOwned: number;
  turretsOwned: number;
  healingTurretsOwned?: number;
  barricadesOwned?: number;
  teamPoints?: number;
  empCharge: number;
}

export interface SavedRunSnapshot {
  id: string;
  mode: SavedRunMode;
  coopPlayerCount?: number;
  coopRoomCode?: string | null;
  coopPlayers?: SavedCoopPlayerSnapshot[];
  wave: number;
  mapStage: MapStage;
  credits: number;
  score: number;
  kills: number;
  headshots: number;
  hp: number;
  maxHp: number;
  armorId: ArmorId;
  ownedArmors: Record<ArmorId, boolean>;
  currentWeapon: WeaponId;
  ownedWeapons: Record<WeaponId, boolean>;
  equippedHotbar?: WeaponId[];
  weaponAmmo: Record<WeaponId, number>;
  weaponReserve: Record<WeaponId, number>;
  weaponUpgrades: Record<WeaponId, WeaponUpgradeState>;
  bioPerks: Record<BioPerkId, number>;
  ammoMod: AmmoModId;
  ownedAmmoMods: Record<AmmoModId, boolean>;
  equippedAbility: AbilityId | null;
  ownedAbilities: Partial<Record<AbilityId, boolean>>;
  abilityUpgrades: Record<AbilityId, number>;
  flightCooldownLv?: number;
  grenades: number;
  maxGrenades: number;
  minesOwned: number;
  turretsOwned: number;
  healingTurretsOwned?: number;
  barricadesOwned?: number;
  teamPoints?: number;
  empCharge: number;
  npc: SavedRunNpcSnapshot;
  savedAt: string;
}

export interface PlayerProfileData {
  uid: string;
  displayName: string;
  usernameKey: string;
  stats: PersistentStats;
  camos: PlayerCamosData;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  savedRun: SavedRunSnapshot | null;
  savedRuns: SavedRunSnapshot[];
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  usernameKey: string;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  bestScore: number;
  bestWave: number;
  bestKills: number;
  totalKills: number;
  gamesPlayed: number;
  updatedAtMs: number;
}

export type LeaderboardSortKey = 'bestScore' | 'bestWave' | 'bestKills';

export interface CoopLeaderboardPlayer {
  name: string;
  usernameKey: string;
  isHost: boolean;
  score: number;
  kills: number;
  headshots: number;
  credits: number;
  titleIds: PlayerTitleId[];
}

export interface CoopLeaderboardEntry {
  id: string;
  hostUid: string;
  hostName: string;
  playerCount: number;
  wave: number;
  mapStage: MapStage;
  combinedScore: number;
  combinedKills: number;
  combinedHeadshots: number;
  players: CoopLeaderboardPlayer[];
  updatedAtMs: number;
}

export type CoopLeaderboardSortKey = 'combinedScore' | 'wave' | 'combinedKills';

export type OnlinePlayerStatus = 'menu' | 'solo' | 'coop_lobby' | 'coop_playing';

export interface OnlinePlayerEntry {
  uid: string;
  displayName: string;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  status: OnlinePlayerStatus;
  wave: number;
  mapStage: MapStage;
  coopRoomCode: string | null;
  coopPlayers: number;
  coopMaxPlayers: number;
  coopIsHost: boolean;
  updatedAtMs: number;
}

export interface DamageNumberItem {
  id: number;
  x: number;
  y: number;
  dmg: number;
  isHeadshot: boolean;
  isExplosion: boolean;
}

export interface DirectionalThreatArc {
  angleDeg: number;
  alpha: number;
  isHit: boolean;
  closeness?: number;
  isBoss?: boolean;
}

export interface DoorPromptState {
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  isBroken: boolean;
  isOpen: boolean;
  repairCost: number;
  upgradeCost: number;
}

export interface BountyState {
  title: string;
  progress: number;
  target: number;
  reward: number;
  completed: boolean;
  failed?: boolean;
  timeLeftSec?: number;
  timeLimitSec?: number;
  winnerName?: string | null;
  kind?: string;
}

export type RandomEventId = 'low_gravity' | 'double_credits' | 'infinite_ammo' | 'overdrive_rush';

export interface RandomEventDef {
  id: RandomEventId;
  name: string;
  shortName: string;
  summary: string;
  accentColor: 'cyan' | 'amber' | 'emerald' | 'fuchsia';
}

export interface RandomEventState {
  id: RandomEventId;
  timer: number;
  duration: number;
  wave: number;
}

export const RANDOM_EVENT_DURATION = 30;
export const RANDOM_EVENT_ORDER: RandomEventId[] = [
  'low_gravity',
  'double_credits',
  'infinite_ammo',
  'overdrive_rush',
];

export const RANDOM_EVENTS: Record<RandomEventId, RandomEventDef> = {
  low_gravity: {
    id: 'low_gravity',
    name: 'LOW GRAVITY',
    shortName: 'LOW GRAV',
    summary: 'Moon-jump physics & floating debris for 30s',
    accentColor: 'cyan',
  },
  double_credits: {
    id: 'double_credits',
    name: 'DOUBLE CREDITS',
    shortName: '2X CREDITS',
    summary: 'All specter & boss kills pay 2× credits for 30s',
    accentColor: 'amber',
  },
  infinite_ammo: {
    id: 'infinite_ammo',
    name: 'INFINITE AMMO',
    shortName: 'INF AMMO',
    summary: 'Bottomless magazines, grenades & deployables for 30s',
    accentColor: 'emerald',
  },
  overdrive_rush: {
    id: 'overdrive_rush',
    name: 'HYPER OVERDRIVE',
    shortName: 'OVERDRIVE',
    summary: 'Unlimited stamina, +30% speed & faster fire rate for 30s',
    accentColor: 'fuchsia',
  },
};

export interface HudSnapshot {
  screen: 'menu' | 'playing' | 'paused' | 'shop' | 'npc' | 'inventory' | 'gameover';
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  pointerLocked: boolean;
  wave: number;
  mapStage: MapStage;
  mapPrepTimer: number;
  zombiesRemaining: number;
  queuedToSpawn: number;
  credits: number;
  score: number;
  kills: number;
  headshots: number;
  hp: number;
  maxHp: number;
  stamina: number;
  staminaExhausted: boolean;
  armorId: ArmorId;
  ownedArmors: Record<ArmorId, boolean>;
  currentWeapon: WeaponId;
  ownedWeapons: Record<WeaponId, boolean>;
  equippedHotbar: WeaponId[];
  weaponAmmo: Record<WeaponId, number>;
  weaponReserve: Record<WeaponId, number>;
  weaponUpgrades: Record<WeaponId, WeaponUpgradeState>;
  unlockedCamos: Record<CamoId, boolean>;
  weaponCamos: Record<WeaponId, CamoId>;
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  railgunCharge: number;
  grenades: number;
  maxGrenades: number;
  ammoMod: AmmoModId;
  ownedAmmoMods: Record<AmmoModId, boolean>;
  bioPerks: Record<BioPerkId, number>;
  equippedAbility: AbilityId | null;
  ownedAbilities: Partial<Record<AbilityId, boolean>>;
  abilityUpgrades: Record<AbilityId, number>;
  flightCooldownLv: number;
  abilityActiveTimer: number;
  abilityCooldownTimer: number;
  minesOwned: number;
  minesPlaced: number;
  turretsOwned: number;
  turretsPlaced: number;
  healingTurretsOwned: number;
  healingTurretsPlaced: number;
  barricadesOwned: number;
  barricadesPlaced: number;
  teamPoints: number;
  deployPreview: 'mine' | 'turret' | 'healingTurret' | 'barricade' | null;
  turretOverheat: number;
  turretCooling: boolean;
  meleeCd: number;
  empCharge: number;
  empMax: number;
  comboCount: number;
  comboMult: number;
  comboTimer: number;
  rapidFireTimer: number;
  instaKillTimer: number;
  doubleCreditsTimer: number;
  randomEvent: RandomEventState | null;
  flashlightOn: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  audioVolumes: AudioVolumeSettings;
  autoRushEnabled: boolean;
  autoRushHoldProgress: number;
  lightQuality: number;
  dynamicLights: boolean;
  graphicsMode: GraphicsMode;
  themeMode: ThemeMode;
  playerGender: 'male' | 'female';
  realisticActive: boolean;
  pcMaxActive: boolean;
  dayCyclePhase: number;
  fps: number;
  boss: { name: string; hp: number; maxHp: number; enraged: boolean } | null;
  bosses: Array<{ id: number; name: string; hp: number; maxHp: number; enraged: boolean }>;
  doorPrompt: DoorPromptState | null;
  healingTurretPrompt: { id: string; hp: number; maxHp: number; repairCost: number } | null;
  mysteryPrompt: { dist: number; cost: number; cooldownWaves: number; rolling: boolean } | null;
  trapPrompt: {
    id: string;
    name: string;
    kind: 'tesla' | 'cryo' | 'flame';
    cost: number;
    activeTimer: number;
    activeMax: number;
    cooldownTimer: number;
    cooldownMax: number;
    globalCooldown: number;
  } | null;
  trapStatuses: Array<{
    id: string;
    name: string;
    kind: 'tesla' | 'cryo' | 'flame';
    activeTimer: number;
    activeMax: number;
    cooldownTimer: number;
    cooldownMax: number;
  }>;
  zipLinePrompt: {
    id: string;
    label: string;
    riding: boolean;
  } | null;
  bounty: BountyState | null;
  toast: string | null;
  banner: { title: string; subtitle: string; tone: 'emerald' | 'amber' | 'rose' | 'cyan' } | null;
  damageFlash: number;
  lowHpIntensity: number;
  nearestEnemyDist: number;
  horrorFlicker: number;
  hitMarker: { active: boolean; isHeadshot: boolean };
  comboPopup: {
    credits: number;
    score: number;
    kills: number;
    mult: number;
    isHeadshot: boolean;
    visible: boolean;
    key: number;
  } | null;
  damageNumbers: DamageNumberItem[];
  threatArcs: DirectionalThreatArc[];
  npc: {
    unlocked: boolean;
    hp: number;
    maxHp: number;
    armor: number;
    maxArmor: number;
    dmgReduction: number;
    downed: boolean;
    reviveProgress: number;
    holdPosition: boolean;
    equippedId: WeaponId;
    ownedWeapons: WeaponId[];
    upgrades: Record<string, { dmg: number; rof: number; reload: number; mag: number }>;
    isReloading: boolean;
    reloadProgress: number;
    magAmmo: number;
    magSize: number;
    nearDowned: boolean;
  };
  stats: PersistentStats;
  shopTab: ShopTab;
  isAdminDev: boolean;
  devPanelOpen: boolean;
  godMode: boolean;
  devFlight: boolean;
  abilityFlightActive: boolean;
  devNoclip: boolean;
  devSpeedMult: number;
  devZeroCooldowns: boolean;
  devInfiniteAmmo: boolean;
  devOneHitKill: boolean;
  devFreezeZombies: boolean;
  isMobile: boolean;
  controlMode: ControlMode;
  autoFire: boolean;
  aimAssist: boolean;
  thirdPerson: boolean;
  inspectingWeapon: boolean;
  localDowned: boolean;
  allDownedAwaitingAdmin: boolean;
  reviveTeammatePrompt: { name: string; progress: number } | null;
  revivedByProgress: { byName: string; progress: number } | null;
  minimapMode: 'follow' | 'full';
  minimapExpanded: boolean;
  playerCoords: { x: number; z: number; heading: string };
  zombieClusterStats: { clusterCount: number; largestCluster: number; bossCount: number };
  missionFailSaveDeleted: boolean;
  coop: MultiplayerLobbyState;
  coopChat: CoopChatMessage[];
}

export type ControlMode = 'auto' | 'pc' | 'mobile';
export type GraphicsMode = 'auto' | 'chromebook' | 'pcmax';
// Theme switch (itztathim 2026-12-31): cartoon low-poly vs realistic PC Max.
export type ThemeMode = 'auto' | 'cartoon' | 'realistic';

export type MobileControlId =
  | 'joystick'
  | 'fire'
  | 'ads'
  | 'jump'
  | 'sprint'
  | 'interact'
  | 'reload'
  | 'frag'
  | 'melee'
  | 'ability'
  | 'emp'
  | 'mine'
  | 'turret'
  | 'healingTurret'
  | 'barricade'
  | 'rush'
  | 'squadOrder'
  | 'weaponBar'
  | 'topActions'
  | 'docsCover'
  | 'interactPrompts'
  | 'flight';

export interface MobileControlSlot {
  x: number;
  y: number;
  scale: number;
}

export interface MobileHudLayout {
  opacity: number;
  globalScale: number;
  sensitivity: number;
  floatingJoystick: boolean;
  joystickZoneWidth: number;
  joystickZoneHeight: number;
  controls: Record<MobileControlId, MobileControlSlot>;
}

export const MOBILE_CONTROL_META: Record<MobileControlId, { label: string; short: string }> = {
  joystick: { label: 'Free Movement Stick & Zone', short: 'STICK' },
  fire: { label: 'Fire / Charge Trigger', short: 'FIRE' },
  ads: { label: 'Aim Down Sights (ADS)', short: 'ADS' },
  jump: { label: 'Jump', short: 'JUMP' },
  sprint: { label: 'Hold to Sprint', short: 'SPRINT' },
  interact: { label: 'Interact / Place / Use', short: 'USE' },
  reload: { label: 'Reload', short: 'RELOAD' },
  frag: { label: 'Frag Grenade', short: 'FRAG' },
  melee: { label: 'Katana Slash', short: 'KATANA' },
  ability: { label: 'Special Ability', short: 'ABILITY' },
  emp: { label: 'Orbital EMP', short: 'EMP' },
  mine: { label: 'C4 Proximity Mine', short: 'C4 MINE' },
  turret: { label: 'Auto-Turret', short: 'TURRET' },
  healingTurret: { label: 'Healing Turret', short: 'HEAL BOT' },
  barricade: { label: 'Barricade', short: 'BARRICADE' },
  rush: { label: 'Rush Wave', short: 'RUSH' },
  squadOrder: { label: 'Squad Follow / Hold', short: 'SQUAD' },
  weaponBar: { label: 'Weapon Switcher', short: 'WEAPONS' },
  topActions: { label: 'Quick Menu Bar', short: 'MENU BAR' },
  docsCover: { label: 'Docs Cover-Up Button', short: 'DOCS' },
  interactPrompts: { label: 'Door / Revive / Box Buttons', short: 'PROMPTS' },
  flight: { label: 'Flight Ascend / Descend', short: 'FLIGHT' },
};

export const MOBILE_CONTROL_IDS: MobileControlId[] = [
  'joystick',
  'fire',
  'ads',
  'jump',
  'sprint',
  'interact',
  'reload',
  'frag',
  'melee',
  'ability',
  'emp',
  'mine',
  'turret',
  'healingTurret',
  'barricade',
  'rush',
  'squadOrder',
  'weaponBar',
  'topActions',
  'docsCover',
  'interactPrompts',
  'flight',
];

export const DEFAULT_MOBILE_LAYOUT: MobileHudLayout = {
  opacity: 0.92,
  globalScale: 1.0,
  sensitivity: 1.0,
  floatingJoystick: true,
  joystickZoneWidth: 45,
  joystickZoneHeight: 72,
  controls: {
    joystick: { x: 14, y: 77, scale: 1.0 },
    fire: { x: 88, y: 76, scale: 1.1 },
    ads: { x: 75, y: 63, scale: 1.0 },
    jump: { x: 90, y: 55, scale: 1.0 },
    sprint: { x: 27, y: 77, scale: 0.95 },
    interact: { x: 54, y: 58, scale: 1.0 },
    reload: { x: 72, y: 81, scale: 1.0 },
    frag: { x: 64, y: 69, scale: 0.96 },
    melee: { x: 61, y: 86, scale: 0.96 },
    ability: { x: 92, y: 36, scale: 1.02 },
    emp: { x: 81, y: 36, scale: 1.02 },
    mine: { x: 92, y: 22, scale: 0.92 },
    turret: { x: 81, y: 22, scale: 0.92 },
    healingTurret: { x: 70, y: 22, scale: 0.92 },
    barricade: { x: 59, y: 22, scale: 0.92 },
    squadOrder: { x: 8, y: 50, scale: 0.95 },
    rush: { x: 19, y: 50, scale: 0.92 },
    weaponBar: { x: 42, y: 90, scale: 1.0 },
    topActions: { x: 84, y: 7, scale: 1.0 },
    docsCover: { x: 65, y: 7, scale: 0.92 },
    interactPrompts: { x: 48, y: 73, scale: 1.0 },
    flight: { x: 66, y: 46, scale: 1.0 },
  },
};

export const PORTRAIT_MOBILE_LAYOUT: MobileHudLayout = {
  opacity: 0.92,
  globalScale: 0.96,
  sensitivity: 1.0,
  floatingJoystick: true,
  joystickZoneWidth: 46,
  joystickZoneHeight: 56,
  controls: {
    joystick: { x: 21, y: 77, scale: 0.94 },
    fire: { x: 84, y: 76, scale: 1.05 },
    ads: { x: 85, y: 63, scale: 0.92 },
    jump: { x: 64, y: 70, scale: 0.92 },
    sprint: { x: 38, y: 54, scale: 0.9 },
    interact: { x: 50, y: 46, scale: 0.94 },
    reload: { x: 63, y: 81, scale: 0.92 },
    frag: { x: 86, y: 52, scale: 0.88 },
    melee: { x: 45, y: 81, scale: 0.86 },
    ability: { x: 87, y: 40, scale: 0.88 },
    emp: { x: 87, y: 29, scale: 0.88 },
    mine: { x: 13, y: 55, scale: 0.86 },
    turret: { x: 13, y: 45, scale: 0.86 },
    healingTurret: { x: 13, y: 35, scale: 0.86 },
    barricade: { x: 13, y: 16, scale: 0.86 },
    squadOrder: { x: 14, y: 64, scale: 0.86 },
    rush: { x: 34, y: 64, scale: 0.86 },
    weaponBar: { x: 50, y: 92, scale: 0.92 },
    topActions: { x: 68, y: 15, scale: 0.9 },
    docsCover: { x: 13, y: 26, scale: 0.86 },
    interactPrompts: { x: 50, y: 56, scale: 0.94 },
    flight: { x: 66, y: 54, scale: 0.92 },
  },
};

export function resolveMobileSlotForOrientation(
  layout: MobileHudLayout,
  id: MobileControlId,
  isPortrait: boolean
): MobileControlSlot {
  const slot = layout.controls[id];
  if (!isPortrait) return slot;
  const def = DEFAULT_MOBILE_LAYOUT.controls[id];
  // If user has not manually moved this control from the default landscape coordinates,
  // seamlessly adapt it to the non-overlapping portrait layout.
  const isUnmodifiedDefault =
    Math.abs(slot.x - def.x) < 0.05 &&
    Math.abs(slot.y - def.y) < 0.05 &&
    Math.abs(slot.scale - def.scale) < 0.05;
  return isUnmodifiedDefault ? PORTRAIT_MOBILE_LAYOUT.controls[id] : slot;
}

const MOBILE_LAYOUT_STORAGE_KEY = 'dz3d_mobile_layout_v1';

export function cloneMobileLayout(src: MobileHudLayout): MobileHudLayout {
  const controls = {} as Record<MobileControlId, MobileControlSlot>;
  for (const id of MOBILE_CONTROL_IDS) {
    controls[id] = { ...src.controls[id] };
  }
  return {
    opacity: src.opacity,
    globalScale: src.globalScale,
    sensitivity: src.sensitivity,
    floatingJoystick: src.floatingJoystick,
    joystickZoneWidth: src.joystickZoneWidth,
    joystickZoneHeight: src.joystickZoneHeight,
    controls,
  };
}

export function getPresetMobileLayout(preset: 'default' | 'large' | 'compact' | 'portrait'): MobileHudLayout {
  if (preset === 'portrait') {
    return cloneMobileLayout(PORTRAIT_MOBILE_LAYOUT);
  }
  const base = cloneMobileLayout(DEFAULT_MOBILE_LAYOUT);
  if (preset === 'large') {
    base.globalScale = 1.18;
    base.joystickZoneWidth = 50;
    base.joystickZoneHeight = 78;
    base.controls.fire.scale = 1.25;
    base.controls.joystick.scale = 1.15;
    base.controls.ability.scale = 1.15;
    base.controls.emp.scale = 1.15;
  } else if (preset === 'compact') {
    base.globalScale = 0.85;
    base.opacity = 0.82;
    base.joystickZoneWidth = 38;
    base.joystickZoneHeight = 62;
  }
  return base;
}

export function loadMobileHudLayout(): MobileHudLayout {
  const fallback = cloneMobileLayout(DEFAULT_MOBILE_LAYOUT);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(MOBILE_LAYOUT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<MobileHudLayout>;
    if (typeof parsed.opacity === 'number') fallback.opacity = Math.max(0.35, Math.min(1, parsed.opacity));
    if (typeof parsed.globalScale === 'number') fallback.globalScale = Math.max(0.65, Math.min(1.45, parsed.globalScale));
    if (typeof parsed.sensitivity === 'number') fallback.sensitivity = Math.max(0.4, Math.min(2.4, parsed.sensitivity));
    if (typeof parsed.floatingJoystick === 'boolean') fallback.floatingJoystick = parsed.floatingJoystick;
    if (typeof parsed.joystickZoneWidth === 'number') {
      fallback.joystickZoneWidth = Math.max(20, Math.min(65, parsed.joystickZoneWidth));
    }
    if (typeof parsed.joystickZoneHeight === 'number') {
      fallback.joystickZoneHeight = Math.max(25, Math.min(95, parsed.joystickZoneHeight));
    }
    if (parsed.controls && typeof parsed.controls === 'object') {
      for (const id of MOBILE_CONTROL_IDS) {
        const slot = (parsed.controls as Partial<Record<MobileControlId, MobileControlSlot>>)[id];
        if (slot && typeof slot.x === 'number' && typeof slot.y === 'number' && typeof slot.scale === 'number') {
          fallback.controls[id] = {
            x: Math.max(4, Math.min(96, slot.x)),
            y: Math.max(5, Math.min(95, slot.y)),
            scale: Math.max(0.55, Math.min(1.85, slot.scale)),
          };
        }
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return fallback;
}

export function saveMobileHudLayout(layout: MobileHudLayout): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MOBILE_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // ignore storage quota errors
  }
}

export interface UiScaleSettings {
  overallScale: number;
  menuScale: number;
  hudScale: number;
  crosshairScale: number;
}

export const DEFAULT_UI_SCALE: UiScaleSettings = {
  overallScale: 1.0,
  menuScale: 1.0,
  hudScale: 1.0,
  crosshairScale: 1.0,
};

const UI_SCALE_STORAGE_KEY = 'dz3d_ui_scale_v1';

export function clampUiScaleSettings(raw: Partial<UiScaleSettings>): UiScaleSettings {
  const clamp = (v: unknown, min: number, max: number, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;
  return {
    overallScale: clamp(raw.overallScale, 0.65, 1.35, DEFAULT_UI_SCALE.overallScale),
    menuScale: clamp(raw.menuScale, 0.7, 1.35, DEFAULT_UI_SCALE.menuScale),
    hudScale: clamp(raw.hudScale, 0.65, 1.4, DEFAULT_UI_SCALE.hudScale),
    crosshairScale: clamp(raw.crosshairScale, 0.6, 1.8, DEFAULT_UI_SCALE.crosshairScale),
  };
}

export function loadUiScaleSettings(): UiScaleSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_UI_SCALE };
  try {
    const raw = window.localStorage.getItem(UI_SCALE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UI_SCALE };
    return clampUiScaleSettings(JSON.parse(raw) as Partial<UiScaleSettings>);
  } catch {
    return { ...DEFAULT_UI_SCALE };
  }
}

export function saveUiScaleSettings(settings: UiScaleSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_SCALE_STORAGE_KEY, JSON.stringify(clampUiScaleSettings(settings)));
  } catch {
    // ignore storage quota errors
  }
}

export function detectIsMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua);
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const coarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const noHover = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const smallViewport = Math.min(window.innerWidth, window.innerHeight) <= 900;
  return mobileUa || isIpadOs || (coarsePointer && noHover) || (hasTouch && coarsePointer && smallViewport);
}

export function detectIsLowEndDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/CrOS/.test(ua)) return true;
  const cores = navigator.hardwareConcurrency || 8;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return cores <= 4 && dpr <= 1.25;
}

export interface GraphicsProfile {
  pcMax: boolean;
  realistic: boolean;
  dprCap: number;
  zombieCap: number;
  zombieModelCap: number;
  shadowMapSize: number;
  shadows: boolean;
}

/** Phone-safe profile: realistic models may stay, PC-Max rendering never runs on mobile. */
export function resolveGraphicsProfile(input: {
  isMobile: boolean;
  isLowEnd: boolean;
  cores: number;
  themeMode: ThemeMode;
  graphicsMode: GraphicsMode;
  isSoftwareGl?: boolean;
}): GraphicsProfile {
  const pcMax = !input.isSoftwareGl && !input.isMobile && input.themeMode !== 'cartoon' &&
    input.graphicsMode !== 'chromebook' &&
    (input.themeMode === 'realistic' || input.graphicsMode === 'pcmax' ||
      (!input.isLowEnd && input.cores >= 6));
  const realistic = input.themeMode === 'realistic' || (input.themeMode === 'auto' && pcMax);
  return {
    pcMax,
    realistic,
    dprCap: pcMax ? 2 : 1,
    zombieCap: input.isMobile ? 40 : pcMax ? 84 : 56,
    zombieModelCap: input.isMobile ? 8 : pcMax ? 28 : 12,
    shadowMapSize: pcMax ? 2048 : 1024,
    shadows: !input.isSoftwareGl && !input.isMobile,
  };
}

export const ADMIN_DEV_USERNAME_KEY = 'itztathim';
export const ADMIN_DEV_TITLE = 'Admin';
export const DEV_SPEED_PRESETS = [1, 2, 3, 5, 8] as const;

export function isAdminDeveloper(nameOrKey?: string | null): boolean {
  if (!nameOrKey) return false;
  const normalized = nameOrKey
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
  return normalized === ADMIN_DEV_USERNAME_KEY;
}

export const TESTER_USERNAME_KEYS = new Set<string>(['gugugaga']);
export const TESTER_TITLE = 'Tester';

export function isTesterPlayer(nameOrKey?: string | null): boolean {
  if (!nameOrKey) return false;
  const normalized = nameOrKey
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
  return TESTER_USERNAME_KEYS.has(normalized);
}

export type PlayerTitleId =
  | 'rookie'
  | 'survivor'
  | 'breacher'
  | 'sharpshooter'
  | 'hunter'
  | 'vanguard'
  | 'exterminator'
  | 'high_roller'
  | 'deadeye'
  | 'wave_breaker'
  | 'reaper'
  | 'warlord'
  | 'apex_slayer'
  | 'deadzone_legend'
  | 'score_1m'
  | 'score_5m'
  | 'score_10m'
  | 'frontliner'
  | 'siege_master'
  | 'night_stalker'
  | 'juggernaut'
  | 'titan_slayer'
  | 'undying'
  | 'eternal_warden'
  | 'omega_sentinel'
  | 'centurion'
  | 'wave_125'
  | 'wave_150'
  | 'wave_175'
  | 'wave_200'
  | 'wave_225'
  | 'wave_250'
  | 'wave_275'
  | 'wave_300'
  | 'wave_325'
  | 'wave_350'
  | 'wave_375'
  | 'wave_400'
  | 'wave_425'
  | 'wave_450'
  | 'wave_475'
  | 'wave_500'
  | 'wave_550'
  | 'wave_600'
  | 'wave_650'
  | 'wave_700'
  | 'wave_750'
  | 'wave_800'
  | 'wave_850'
  | 'wave_900'
  | 'wave_950'
  | 'wave_1000'
  | 'first_blood'
  | 'butcher'
  | 'slaughterer'
  | 'executioner'
  | 'kills_15k'
  | 'annihilator'
  | 'kills_35k'
  | 'apocalypse'
  | 'kills_65k'
  | 'kills_75k'
  | 'kills_100k'
  | 'rampage'
  | 'unstoppable'
  | 'killing_machine'
  | 'one_man_army'
  | 'horde_breaker'
  | 'game_kills_5k'
  | 'game_kills_10k'
  | 'score_250k'
  | 'score_500k'
  | 'score_25m'
  | 'score_50m'
  | 'score_100m'
  | 'score_250m'
  | 'score_500m'
  | 'score_750m'
  | 'score_1b';

export type PlayerTitleCategory = 'waves' | 'kills' | 'points' | 'combat';

export const MAX_EQUIPPED_TITLES = 2;

export type PlayerTitleRarity = 'starter' | 'tactical' | 'veteran' | 'elite' | 'legendary' | 'mythic';

export type PlayerTitleIconKind =
  | 'shield'
  | 'flame'
  | 'swords'
  | 'crosshair'
  | 'target'
  | 'award'
  | 'skull'
  | 'trophy'
  | 'zap'
  | 'star'
  | 'crown'
  | 'sparkles';

export interface PlayerTitleProgress {
  current: number;
  target: number;
  pct: number;
  label: string;
}

export interface PlayerTitleDef {
  id: PlayerTitleId;
  name: string;
  rarity: PlayerTitleRarity;
  unlockLabel: string;
  accentHex: string;
  badgeClass: string;
  iconClass: string;
  textClass: string;
  iconKind: PlayerTitleIconKind;
  getProgress: (stats: PersistentStats, camos?: PlayerCamosData | null) => PlayerTitleProgress;
  isUnlocked: (stats: PersistentStats, camos?: PlayerCamosData | null) => boolean;
}

export function getTotalCareerHeadshots(stats?: PersistentStats | null): number {
  if (!stats?.weaponHeadshots) return 0;
  let total = 0;
  for (const v of Object.values(stats.weaponHeadshots)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) total += Math.floor(v);
  }
  return total;
}

function makeSimpleProgress(current: number, target: number, unit: string): PlayerTitleProgress {
  const safeCur = Math.max(0, Math.floor(current));
  const pct = target <= 0 ? 100 : Math.min(100, Math.round((safeCur / target) * 100));
  return {
    current: safeCur,
    target,
    pct,
    label: `${Math.min(safeCur, target).toLocaleString()} / ${target.toLocaleString()} ${unit}`,
  };
}

export const PLAYER_TITLES: Record<PlayerTitleId, PlayerTitleDef> = {
  rookie: {
    id: 'rookie',
    name: 'Rookie',
    rarity: 'starter',
    unlockLabel: 'Unlocked by default for all Operators',
    accentHex: '#94a3b8',
    badgeClass: 'border-slate-400/60 bg-slate-800/90',
    iconClass: 'text-slate-300',
    textClass: 'text-slate-200',
    iconKind: 'shield',
    getProgress: () => ({ current: 1, target: 1, pct: 100, label: 'Starter Title' }),
    isUnlocked: () => true,
  },
  survivor: {
    id: 'survivor',
    name: 'Survivor',
    rarity: 'starter',
    unlockLabel: 'Complete 1 match or reach Wave 2',
    accentHex: '#34d399',
    badgeClass: 'border-emerald-400/65 bg-emerald-950/90',
    iconClass: 'text-emerald-300',
    textClass: 'text-emerald-200',
    iconKind: 'shield',
    getProgress: (s) => {
      const done = (s.gamesPlayed || 0) >= 1 || (s.bestWave || 1) >= 2;
      return done
        ? { current: 1, target: 1, pct: 100, label: 'Completed' }
        : { current: 0, target: 1, pct: 0, label: '0 / 1 Match' };
    },
    isUnlocked: (s) => (s.gamesPlayed || 0) >= 1 || (s.bestWave || 1) >= 2,
  },
  breacher: {
    id: 'breacher',
    name: 'Breacher',
    rarity: 'tactical',
    unlockLabel: 'Reach Wave 3 in any match',
    accentHex: '#38bdf8',
    badgeClass: 'border-sky-400/70 bg-sky-950/90',
    iconClass: 'text-sky-300',
    textClass: 'text-sky-200',
    iconKind: 'swords',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 3, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 3,
  },
  sharpshooter: {
    id: 'sharpshooter',
    name: 'Sharpshooter',
    rarity: 'tactical',
    unlockLabel: 'Land 50 lifetime headshots',
    accentHex: '#22d3ee',
    badgeClass: 'border-cyan-400/70 bg-cyan-950/90',
    iconClass: 'text-cyan-300',
    textClass: 'text-cyan-200',
    iconKind: 'crosshair',
    getProgress: (s) => makeSimpleProgress(getTotalCareerHeadshots(s), 50, 'Headshots'),
    isUnlocked: (s) => getTotalCareerHeadshots(s) >= 50,
  },
  hunter: {
    id: 'hunter',
    name: 'Specter Hunter',
    rarity: 'tactical',
    unlockLabel: 'Eliminate 150 specters total',
    accentHex: '#2dd4bf',
    badgeClass: 'border-teal-400/70 bg-teal-950/90',
    iconClass: 'text-teal-300',
    textClass: 'text-teal-200',
    iconKind: 'target',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 150, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 150,
  },
  vanguard: {
    id: 'vanguard',
    name: 'Sector Vanguard',
    rarity: 'veteran',
    unlockLabel: 'Reach Wave 6 in any match',
    accentHex: '#60a5fa',
    badgeClass: 'border-blue-400/75 bg-blue-950/90 shadow-[0_0_10px_rgba(59,130,246,0.28)]',
    iconClass: 'text-blue-300',
    textClass: 'text-blue-100',
    iconKind: 'award',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 6, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 6,
  },
  exterminator: {
    id: 'exterminator',
    name: 'Exterminator',
    rarity: 'veteran',
    unlockLabel: 'Eliminate 500 specters total',
    accentHex: '#fb923c',
    badgeClass: 'border-orange-400/75 bg-orange-950/90 shadow-[0_0_10px_rgba(251,146,60,0.28)]',
    iconClass: 'text-orange-300',
    textClass: 'text-orange-200',
    iconKind: 'flame',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 500, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 500,
  },
  high_roller: {
    id: 'high_roller',
    name: 'High Roller',
    rarity: 'veteran',
    unlockLabel: 'Score 25,000+ in a single match',
    accentHex: '#facc15',
    badgeClass: 'border-amber-400/75 bg-amber-950/90 shadow-[0_0_10px_rgba(250,204,21,0.28)]',
    iconClass: 'text-amber-300',
    textClass: 'text-amber-200',
    iconKind: 'trophy',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 25000, 'Score'),
    isUnlocked: (s) => (s.bestScore || 0) >= 25000,
  },
  deadeye: {
    id: 'deadeye',
    name: 'Deadeye',
    rarity: 'elite',
    unlockLabel: 'Land 250 lifetime headshots',
    accentHex: '#c084fc',
    badgeClass: 'border-violet-400/80 bg-violet-950/90 shadow-[0_0_12px_rgba(167,139,250,0.35)]',
    iconClass: 'text-violet-300',
    textClass: 'text-violet-100',
    iconKind: 'crosshair',
    getProgress: (s) => makeSimpleProgress(getTotalCareerHeadshots(s), 250, 'Headshots'),
    isUnlocked: (s) => getTotalCareerHeadshots(s) >= 250,
  },
  wave_breaker: {
    id: 'wave_breaker',
    name: 'Wave Breaker',
    rarity: 'elite',
    unlockLabel: 'Reach Wave 10 in any match',
    accentHex: '#38bdf8',
    badgeClass: 'border-cyan-300/85 bg-slate-900/95 shadow-[0_0_14px_rgba(34,211,238,0.38)]',
    iconClass: 'text-cyan-300',
    textClass: 'text-cyan-100',
    iconKind: 'zap',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 10, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 10,
  },
  reaper: {
    id: 'reaper',
    name: 'Grim Reaper',
    rarity: 'elite',
    unlockLabel: 'Eliminate 1,500 specters total',
    accentHex: '#fb7185',
    badgeClass: 'border-rose-400/80 bg-rose-950/90 shadow-[0_0_14px_rgba(244,63,94,0.38)]',
    iconClass: 'text-rose-300',
    textClass: 'text-rose-100',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 1500, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 1500,
  },
  warlord: {
    id: 'warlord',
    name: 'Warlord',
    rarity: 'legendary',
    unlockLabel: 'Reach Wave 15 in any match',
    accentHex: '#f59e0b',
    badgeClass: 'title-legendary-badge border-amber-300/85 bg-slate-950/95',
    iconClass: 'text-amber-300',
    textClass: 'title-legendary-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 15, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 15,
  },
  apex_slayer: {
    id: 'apex_slayer',
    name: 'Apex Slayer',
    rarity: 'legendary',
    unlockLabel: 'Score 100,000+ in a single match',
    accentHex: '#fbbf24',
    badgeClass: 'title-legendary-badge border-yellow-300/85 bg-slate-950/95',
    iconClass: 'text-yellow-300',
    textClass: 'title-legendary-text',
    iconKind: 'star',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 100000, 'Score'),
    isUnlocked: (s) => (s.bestScore || 0) >= 100000,
  },
  deadzone_legend: {
    id: 'deadzone_legend',
    name: 'Shibuya Fog Legend',
    rarity: 'mythic',
    unlockLabel: 'Eliminate 5,000 specters total',
    accentHex: '#e879f9',
    badgeClass: 'title-mythic-badge border-fuchsia-300/90 bg-slate-950/95',
    iconClass: 'text-fuchsia-300',
    textClass: 'title-mythic-text',
    iconKind: 'sparkles',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 5000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 5000,
  },
  score_1m: {
    id: 'score_1m',
    name: 'Overlord',
    rarity: 'legendary',
    unlockLabel: 'Score 1,000,000+ in a single match',
    accentHex: '#f59e0b',
    badgeClass: 'title-legendary-badge border-amber-300/90 bg-slate-950/95',
    iconClass: 'text-amber-300',
    textClass: 'title-legendary-text',
    iconKind: 'trophy',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 1_000_000, 'Score'),
    isUnlocked: (s) => (s.bestScore || 0) >= 1_000_000,
  },
  score_5m: {
    id: 'score_5m',
    name: 'Ascendant',
    rarity: 'mythic',
    unlockLabel: 'Score 5,000,000+ in a single match',
    accentHex: '#38bdf8',
    badgeClass: 'title-mythic-badge border-cyan-300/90 bg-slate-950/95',
    iconClass: 'text-cyan-300',
    textClass: 'title-mythic-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 5_000_000, 'Score'),
    isUnlocked: (s) => (s.bestScore || 0) >= 5_000_000,
  },
  score_10m: {
    id: 'score_10m',
    name: 'Godslayer',
    rarity: 'mythic',
    unlockLabel: 'Score 10,000,000+ in a single match',
    accentHex: '#f43f5e',
    badgeClass: 'title-mythic-badge border-rose-300/95 bg-slate-950/95 shadow-[0_0_16px_rgba(244,63,94,0.45)]',
    iconClass: 'text-rose-300',
    textClass: 'title-mythic-text',
    iconKind: 'sparkles',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 10_000_000, 'Score'),
    isUnlocked: (s) => (s.bestScore || 0) >= 10_000_000,
  },
  frontliner: {
    id: 'frontliner',
    name: 'Frontliner',
    rarity: 'tactical',
    unlockLabel: 'Reach Wave 5 in any match',
    accentHex: '#34d399',
    badgeClass: 'border-emerald-400/75 bg-emerald-950/90',
    iconClass: 'text-emerald-300',
    textClass: 'text-emerald-200',
    iconKind: 'swords',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 5, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 5,
  },
  siege_master: {
    id: 'siege_master',
    name: 'Siege Master',
    rarity: 'veteran',
    unlockLabel: 'Reach Wave 8 in any match',
    accentHex: '#fb923c',
    badgeClass: 'border-orange-400/75 bg-orange-950/90 shadow-[0_0_10px_rgba(251,146,60,0.28)]',
    iconClass: 'text-orange-300',
    textClass: 'text-orange-200',
    iconKind: 'shield',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 8, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 8,
  },
  night_stalker: {
    id: 'night_stalker',
    name: 'Night Stalker',
    rarity: 'elite',
    unlockLabel: 'Reach Wave 12 in any match',
    accentHex: '#818cf8',
    badgeClass: 'border-indigo-400/80 bg-indigo-950/95 shadow-[0_0_12px_rgba(129,140,248,0.35)]',
    iconClass: 'text-indigo-300',
    textClass: 'text-indigo-100',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 12, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 12,
  },
  juggernaut: {
    id: 'juggernaut',
    name: 'Juggernaut',
    rarity: 'legendary',
    unlockLabel: 'Reach Wave 20 in any match',
    accentHex: '#f59e0b',
    badgeClass: 'title-legendary-badge border-amber-300/85 bg-slate-950/95',
    iconClass: 'text-amber-300',
    textClass: 'title-legendary-text',
    iconKind: 'shield',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 20, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 20,
  },
  titan_slayer: {
    id: 'titan_slayer',
    name: 'Titan Slayer',
    rarity: 'legendary',
    unlockLabel: 'Reach Wave 30 in any match',
    accentHex: '#fb7185',
    badgeClass: 'title-legendary-badge border-rose-300/85 bg-slate-950/95',
    iconClass: 'text-rose-300',
    textClass: 'title-legendary-text',
    iconKind: 'swords',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 30, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 30,
  },
  undying: {
    id: 'undying',
    name: 'The Undying',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 40 in any match',
    accentHex: '#22d3ee',
    badgeClass: 'title-mythic-badge border-cyan-300/90 bg-slate-950/95',
    iconClass: 'text-cyan-300',
    textClass: 'title-mythic-text',
    iconKind: 'flame',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 40, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 40,
  },
  eternal_warden: {
    id: 'eternal_warden',
    name: 'Eternal Warden',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 50 in any match',
    accentHex: '#c084fc',
    badgeClass: 'title-mythic-badge border-purple-300/90 bg-slate-950/95',
    iconClass: 'text-purple-300',
    textClass: 'title-mythic-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 50, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 50,
  },
  omega_sentinel: {
    id: 'omega_sentinel',
    name: 'Omega Sentinel',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 75 in any match',
    accentHex: '#38bdf8',
    badgeClass: 'title-mythic-badge border-sky-300/95 bg-slate-950/95 shadow-[0_0_14px_rgba(56,189,248,0.45)]',
    iconClass: 'text-sky-300',
    textClass: 'title-mythic-text',
    iconKind: 'zap',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 75, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 75,
  },
  centurion: {
    id: 'centurion',
    name: 'Wave 100 Immortal',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 100 in any match',
    accentHex: '#facc15',
    badgeClass: 'title-mythic-badge border-amber-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(250,204,21,0.5)]',
    iconClass: 'text-amber-300',
    textClass: 'title-mythic-text',
    iconKind: 'sparkles',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 100, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 100,
  },
  wave_125: {
    id: 'wave_125',
    name: 'Void Strider',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 125 in any match',
    accentHex: '#a78bfa',
    badgeClass: 'title-mythic-badge border-violet-300/90 bg-slate-950/95 shadow-[0_0_14px_rgba(167,139,250,0.45)]',
    iconClass: 'text-violet-300',
    textClass: 'title-mythic-text',
    iconKind: 'zap',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 125, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 125,
  },
  wave_150: {
    id: 'wave_150',
    name: 'Abyssal Breaker',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 150 in any match',
    accentHex: '#34d399',
    badgeClass: 'title-mythic-badge border-emerald-300/90 bg-slate-950/95 shadow-[0_0_15px_rgba(52,211,153,0.45)]',
    iconClass: 'text-emerald-300',
    textClass: 'title-mythic-text',
    iconKind: 'swords',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 150, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 150,
  },
  wave_175: {
    id: 'wave_175',
    name: 'Chrono Warden',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 175 in any match',
    accentHex: '#22d3ee',
    badgeClass: 'title-mythic-badge border-cyan-300/95 bg-slate-950/95 shadow-[0_0_16px_rgba(34,211,238,0.45)]',
    iconClass: 'text-cyan-300',
    textClass: 'title-mythic-text',
    iconKind: 'shield',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 175, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 175,
  },
  wave_200: {
    id: 'wave_200',
    name: 'Wave 200 Sovereign',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 200 in any match',
    accentHex: '#fbbf24',
    badgeClass: 'title-mythic-badge border-amber-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(251,191,36,0.52)]',
    iconClass: 'text-amber-300',
    textClass: 'title-mythic-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 200, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 200,
  },
  wave_225: {
    id: 'wave_225',
    name: 'Nebula Reaver',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 225 in any match',
    accentHex: '#e879f9',
    badgeClass: 'title-mythic-badge border-fuchsia-300/95 bg-slate-950/95 shadow-[0_0_16px_rgba(232,121,249,0.48)]',
    iconClass: 'text-fuchsia-300',
    textClass: 'title-mythic-text',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 225, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 225,
  },
  wave_250: {
    id: 'wave_250',
    name: 'Wave 250 Vanguard',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 250 in any match',
    accentHex: '#fb7185',
    badgeClass: 'title-mythic-badge border-rose-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(251,113,133,0.52)]',
    iconClass: 'text-rose-300',
    textClass: 'title-mythic-text',
    iconKind: 'flame',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 250, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 250,
  },
  wave_275: {
    id: 'wave_275',
    name: 'Quantum Executor',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 275 in any match',
    accentHex: '#38bdf8',
    badgeClass: 'title-mythic-badge border-sky-300/95 bg-slate-950/95 shadow-[0_0_16px_rgba(56,189,248,0.5)]',
    iconClass: 'text-sky-300',
    textClass: 'title-mythic-text',
    iconKind: 'crosshair',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 275, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 275,
  },
  wave_300: {
    id: 'wave_300',
    name: 'Wave 300 Spartan',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 300 in any match',
    accentHex: '#f97316',
    badgeClass: 'title-mythic-badge border-orange-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(249,115,22,0.55)]',
    iconClass: 'text-orange-300',
    textClass: 'title-mythic-text',
    iconKind: 'swords',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 300, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 300,
  },
  wave_325: {
    id: 'wave_325',
    name: 'Starfall Architect',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 325 in any match',
    accentHex: '#818cf8',
    badgeClass: 'title-mythic-badge border-indigo-300/95 bg-slate-950/95 shadow-[0_0_17px_rgba(129,140,248,0.52)]',
    iconClass: 'text-indigo-300',
    textClass: 'title-mythic-text',
    iconKind: 'star',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 325, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 325,
  },
  wave_350: {
    id: 'wave_350',
    name: 'Astral Sovereign',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 350 in any match',
    accentHex: '#2dd4bf',
    badgeClass: 'title-mythic-badge border-teal-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(45,212,191,0.52)]',
    iconClass: 'text-teal-300',
    textClass: 'title-mythic-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 350, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 350,
  },
  wave_375: {
    id: 'wave_375',
    name: 'Singularity Lord',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 375 in any match',
    accentHex: '#c084fc',
    badgeClass: 'title-mythic-badge border-purple-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(192,132,252,0.55)]',
    iconClass: 'text-purple-300',
    textClass: 'title-mythic-text',
    iconKind: 'zap',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 375, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 375,
  },
  wave_400: {
    id: 'wave_400',
    name: 'Wave 400 Ascended',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 400 in any match',
    accentHex: '#fde047',
    badgeClass: 'title-mythic-badge border-yellow-300/95 bg-slate-950/95 shadow-[0_0_20px_rgba(253,224,71,0.58)]',
    iconClass: 'text-yellow-300',
    textClass: 'title-mythic-text',
    iconKind: 'trophy',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 400, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 400,
  },
  wave_425: {
    id: 'wave_425',
    name: 'Galactic Tyrant',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 425 in any match',
    accentHex: '#f43f5e',
    badgeClass: 'title-mythic-badge border-rose-300/95 bg-slate-950/95 shadow-[0_0_20px_rgba(244,63,94,0.58)]',
    iconClass: 'text-rose-300',
    textClass: 'title-mythic-text',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 425, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 425,
  },
  wave_450: {
    id: 'wave_450',
    name: 'Rift Omniscient',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 450 in any match',
    accentHex: '#67e8f9',
    badgeClass: 'title-mythic-badge border-cyan-200/95 bg-slate-950/95 shadow-[0_0_20px_rgba(103,232,249,0.6)]',
    iconClass: 'text-cyan-200',
    textClass: 'title-mythic-text',
    iconKind: 'award',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 450, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 450,
  },
  wave_475: {
    id: 'wave_475',
    name: 'Apex Infinity',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 475 in any match',
    accentHex: '#f0abfc',
    badgeClass: 'title-mythic-badge border-fuchsia-200/95 bg-slate-950/95 shadow-[0_0_22px_rgba(240,171,252,0.62)]',
    iconClass: 'text-fuchsia-200',
    textClass: 'title-mythic-text',
    iconKind: 'star',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 475, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 475,
  },
  wave_500: {
    id: 'wave_500',
    name: 'Wave 500 Transcendent',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 500 in any match',
    accentHex: '#fef08a',
    badgeClass: 'title-mythic-badge border-amber-200 bg-slate-950 shadow-[0_0_24px_rgba(254,240,138,0.75)]',
    iconClass: 'text-amber-200',
    textClass: 'title-mythic-text',
    iconKind: 'sparkles',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 500, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 500,
  },
  first_blood: {
    id: 'first_blood',
    name: 'First Blood',
    rarity: 'starter',
    unlockLabel: 'Eliminate 25 specters total',
    accentHex: '#34d399',
    badgeClass: 'border-emerald-400/70 bg-emerald-950/90',
    iconClass: 'text-emerald-300',
    textClass: 'text-emerald-200',
    iconKind: 'swords',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 25, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 25,
  },
  rampage: {
    id: 'rampage',
    name: 'Rampage',
    rarity: 'tactical',
    unlockLabel: 'Get 100+ kills in a single game',
    accentHex: '#38bdf8',
    badgeClass: 'border-sky-400/75 bg-sky-950/90',
    iconClass: 'text-sky-300',
    textClass: 'text-sky-200',
    iconKind: 'flame',
    getProgress: (s) => makeSimpleProgress(s.bestKills || 0, 100, 'Game Kills'),
    isUnlocked: (s) => (s.bestKills || 0) >= 100,
  },
  unstoppable: {
    id: 'unstoppable',
    name: 'Unstoppable',
    rarity: 'veteran',
    unlockLabel: 'Get 250+ kills in a single game',
    accentHex: '#fbbf24',
    badgeClass: 'border-amber-400/75 bg-amber-950/90 shadow-[0_0_10px_rgba(251,191,36,0.28)]',
    iconClass: 'text-amber-300',
    textClass: 'text-amber-200',
    iconKind: 'zap',
    getProgress: (s) => makeSimpleProgress(s.bestKills || 0, 250, 'Game Kills'),
    isUnlocked: (s) => (s.bestKills || 0) >= 250,
  },
  butcher: {
    id: 'butcher',
    name: 'Horde Butcher',
    rarity: 'veteran',
    unlockLabel: 'Eliminate 1,000 specters total',
    accentHex: '#fb923c',
    badgeClass: 'border-orange-400/75 bg-orange-950/90 shadow-[0_0_10px_rgba(251,146,60,0.3)]',
    iconClass: 'text-orange-300',
    textClass: 'text-orange-200',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 1000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 1000,
  },
  killing_machine: {
    id: 'killing_machine',
    name: 'Killing Machine',
    rarity: 'elite',
    unlockLabel: 'Get 500+ kills in a single game',
    accentHex: '#c084fc',
    badgeClass: 'border-violet-400/80 bg-violet-950/95 shadow-[0_0_12px_rgba(192,132,252,0.38)]',
    iconClass: 'text-violet-300',
    textClass: 'text-violet-100',
    iconKind: 'target',
    getProgress: (s) => makeSimpleProgress(s.bestKills || 0, 500, 'Game Kills'),
    isUnlocked: (s) => (s.bestKills || 0) >= 500,
  },
  slaughterer: {
    id: 'slaughterer',
    name: 'Slaughterhouse',
    rarity: 'elite',
    unlockLabel: 'Eliminate 3,000 specters total',
    accentHex: '#fb7185',
    badgeClass: 'border-rose-400/80 bg-rose-950/95 shadow-[0_0_14px_rgba(244,63,94,0.38)]',
    iconClass: 'text-rose-300',
    textClass: 'text-rose-100',
    iconKind: 'flame',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 3000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 3000,
  },
  one_man_army: {
    id: 'one_man_army',
    name: 'One-Man Army',
    rarity: 'legendary',
    unlockLabel: 'Get 1,000+ kills in a single game',
    accentHex: '#f59e0b',
    badgeClass: 'title-legendary-badge border-amber-300/90 bg-slate-950/95',
    iconClass: 'text-amber-300',
    textClass: 'title-legendary-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestKills || 0, 1000, 'Game Kills'),
    isUnlocked: (s) => (s.bestKills || 0) >= 1000,
  },
  executioner: {
    id: 'executioner',
    name: 'Executioner',
    rarity: 'legendary',
    unlockLabel: 'Eliminate 10,000 specters total',
    accentHex: '#fb7185',
    badgeClass: 'title-legendary-badge border-rose-300/90 bg-slate-950/95',
    iconClass: 'text-rose-300',
    textClass: 'title-legendary-text',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 10_000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 10_000,
  },
  horde_breaker: {
    id: 'horde_breaker',
    name: 'Horde Extinction',
    rarity: 'mythic',
    unlockLabel: 'Get 2,500+ kills in a single game',
    accentHex: '#f43f5e',
    badgeClass: 'title-mythic-badge border-rose-300/95 bg-slate-950/95 shadow-[0_0_16px_rgba(244,63,94,0.45)]',
    iconClass: 'text-rose-300',
    textClass: 'title-mythic-text',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.bestKills || 0, 2500, 'Game Kills'),
    isUnlocked: (s) => (s.bestKills || 0) >= 2500,
  },
  annihilator: {
    id: 'annihilator',
    name: 'Annihilator',
    rarity: 'mythic',
    unlockLabel: 'Eliminate 25,000 specters total',
    accentHex: '#e879f9',
    badgeClass: 'title-mythic-badge border-fuchsia-300/95 bg-slate-950/95 shadow-[0_0_16px_rgba(232,121,249,0.45)]',
    iconClass: 'text-fuchsia-300',
    textClass: 'title-mythic-text',
    iconKind: 'zap',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 25_000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 25_000,
  },
  apocalypse: {
    id: 'apocalypse',
    name: 'Harbinger of Extinction',
    rarity: 'mythic',
    unlockLabel: 'Eliminate 50,000 specters total',
    accentHex: '#f43f5e',
    badgeClass: 'title-mythic-badge border-rose-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(244,63,94,0.55)]',
    iconClass: 'text-rose-300',
    textClass: 'title-mythic-text',
    iconKind: 'sparkles',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 50_000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 50_000,
  },
  // ==================== WAVES 550 → 1,000 ====================
  wave_550: {
    id: 'wave_550',
    name: 'Eclipse Warden',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 550 in any match',
    accentHex: '#a78bfa',
    badgeClass: 'title-mythic-badge border-violet-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(167,139,250,0.55)]',
    iconClass: 'text-violet-300',
    textClass: 'title-mythic-text',
    iconKind: 'shield',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 550, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 550,
  },
  wave_600: {
    id: 'wave_600',
    name: 'Wave 600 Colossus',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 600 in any match',
    accentHex: '#38bdf8',
    badgeClass: 'title-mythic-badge border-sky-300/95 bg-slate-950/95 shadow-[0_0_20px_rgba(56,189,248,0.58)]',
    iconClass: 'text-sky-300',
    textClass: 'title-mythic-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 600, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 600,
  },
  wave_650: {
    id: 'wave_650',
    name: 'Supernova Breaker',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 650 in any match',
    accentHex: '#fb923c',
    badgeClass: 'title-mythic-badge border-orange-300/95 bg-slate-950/95 shadow-[0_0_20px_rgba(251,146,60,0.58)]',
    iconClass: 'text-orange-300',
    textClass: 'title-mythic-text',
    iconKind: 'flame',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 650, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 650,
  },
  wave_700: {
    id: 'wave_700',
    name: 'Wave 700 Leviathan',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 700 in any match',
    accentHex: '#2dd4bf',
    badgeClass: 'title-mythic-badge border-teal-300/95 bg-slate-950/95 shadow-[0_0_20px_rgba(45,212,191,0.58)]',
    iconClass: 'text-teal-300',
    textClass: 'title-mythic-text',
    iconKind: 'swords',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 700, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 700,
  },
  wave_750: {
    id: 'wave_750',
    name: 'Hyperion Sentinel',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 750 in any match',
    accentHex: '#f43f5e',
    badgeClass: 'title-mythic-badge border-rose-300/95 bg-slate-950/95 shadow-[0_0_22px_rgba(244,63,94,0.62)]',
    iconClass: 'text-rose-300',
    textClass: 'title-mythic-text',
    iconKind: 'zap',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 750, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 750,
  },
  wave_800: {
    id: 'wave_800',
    name: 'Wave 800 Archon',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 800 in any match',
    accentHex: '#c084fc',
    badgeClass: 'title-mythic-badge border-purple-300/95 bg-slate-950/95 shadow-[0_0_22px_rgba(192,132,252,0.62)]',
    iconClass: 'text-purple-300',
    textClass: 'title-mythic-text',
    iconKind: 'star',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 800, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 800,
  },
  wave_850: {
    id: 'wave_850',
    name: 'Void Monarch',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 850 in any match',
    accentHex: '#e879f9',
    badgeClass: 'title-mythic-badge border-fuchsia-300/95 bg-slate-950/95 shadow-[0_0_22px_rgba(232,121,249,0.64)]',
    iconClass: 'text-fuchsia-300',
    textClass: 'title-mythic-text',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 850, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 850,
  },
  wave_900: {
    id: 'wave_900',
    name: 'Wave 900 Cataclysm',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 900 in any match',
    accentHex: '#fbbf24',
    badgeClass: 'title-mythic-badge border-amber-300/95 bg-slate-950/95 shadow-[0_0_24px_rgba(251,191,36,0.68)]',
    iconClass: 'text-amber-300',
    textClass: 'title-mythic-text',
    iconKind: 'flame',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 900, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 900,
  },
  wave_950: {
    id: 'wave_950',
    name: 'Apex Chronos',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 950 in any match',
    accentHex: '#67e8f9',
    badgeClass: 'title-mythic-badge border-cyan-200 bg-slate-950 shadow-[0_0_24px_rgba(103,232,249,0.7)]',
    iconClass: 'text-cyan-200',
    textClass: 'title-mythic-text',
    iconKind: 'trophy',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 950, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 950,
  },
  wave_1000: {
    id: 'wave_1000',
    name: 'Wave 1,000 Eternal',
    rarity: 'mythic',
    unlockLabel: 'Reach Wave 1,000 in any match',
    accentHex: '#fef08a',
    badgeClass: 'title-mythic-badge border-yellow-200 bg-slate-950 shadow-[0_0_28px_rgba(254,240,138,0.85)]',
    iconClass: 'text-yellow-200',
    textClass: 'title-mythic-text',
    iconKind: 'sparkles',
    getProgress: (s) => makeSimpleProgress(s.bestWave || 1, 1000, 'Waves'),
    isUnlocked: (s) => (s.bestWave || 1) >= 1000,
  },
  // ==================== KILLS UP TO 100,000 ====================
  kills_15k: {
    id: 'kills_15k',
    name: 'Dread Harvester',
    rarity: 'legendary',
    unlockLabel: 'Eliminate 15,000 specters total',
    accentHex: '#f97316',
    badgeClass: 'title-legendary-badge border-orange-300/90 bg-slate-950/95',
    iconClass: 'text-orange-300',
    textClass: 'title-legendary-text',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 15_000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 15_000,
  },
  kills_35k: {
    id: 'kills_35k',
    name: 'Specter Nemesis',
    rarity: 'mythic',
    unlockLabel: 'Eliminate 35,000 specters total',
    accentHex: '#fb7185',
    badgeClass: 'title-mythic-badge border-rose-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(251,113,133,0.5)]',
    iconClass: 'text-rose-300',
    textClass: 'title-mythic-text',
    iconKind: 'swords',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 35_000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 35_000,
  },
  kills_65k: {
    id: 'kills_65k',
    name: 'Cataclysm Reaper',
    rarity: 'mythic',
    unlockLabel: 'Eliminate 65,000 specters total',
    accentHex: '#c084fc',
    badgeClass: 'title-mythic-badge border-purple-300/95 bg-slate-950/95 shadow-[0_0_20px_rgba(192,132,252,0.58)]',
    iconClass: 'text-purple-300',
    textClass: 'title-mythic-text',
    iconKind: 'flame',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 65_000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 65_000,
  },
  kills_75k: {
    id: 'kills_75k',
    name: 'Oblivion Scythe',
    rarity: 'mythic',
    unlockLabel: 'Eliminate 75,000 specters total',
    accentHex: '#e879f9',
    badgeClass: 'title-mythic-badge border-fuchsia-300/95 bg-slate-950/95 shadow-[0_0_22px_rgba(232,121,249,0.62)]',
    iconClass: 'text-fuchsia-300',
    textClass: 'title-mythic-text',
    iconKind: 'skull',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 75_000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 75_000,
  },
  kills_100k: {
    id: 'kills_100k',
    name: '100K Extermination God',
    rarity: 'mythic',
    unlockLabel: 'Eliminate 100,000 specters total',
    accentHex: '#fef08a',
    badgeClass: 'title-mythic-badge border-yellow-200 bg-slate-950 shadow-[0_0_28px_rgba(254,240,138,0.85)]',
    iconClass: 'text-yellow-200',
    textClass: 'title-mythic-text',
    iconKind: 'sparkles',
    getProgress: (s) => makeSimpleProgress(s.totalKills || 0, 100_000, 'Kills'),
    isUnlocked: (s) => (s.totalKills || 0) >= 100_000,
  },
  game_kills_5k: {
    id: 'game_kills_5k',
    name: 'Legion Eraser',
    rarity: 'mythic',
    unlockLabel: 'Get 5,000+ kills in a single game',
    accentHex: '#38bdf8',
    badgeClass: 'title-mythic-badge border-sky-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(56,189,248,0.52)]',
    iconClass: 'text-sky-300',
    textClass: 'title-mythic-text',
    iconKind: 'zap',
    getProgress: (s) => makeSimpleProgress(s.bestKills || 0, 5_000, 'Game Kills'),
    isUnlocked: (s) => (s.bestKills || 0) >= 5_000,
  },
  game_kills_10k: {
    id: 'game_kills_10k',
    name: '10K Single-Run Slayer',
    rarity: 'mythic',
    unlockLabel: 'Get 10,000+ kills in a single game',
    accentHex: '#f43f5e',
    badgeClass: 'title-mythic-badge border-rose-300/95 bg-slate-950 shadow-[0_0_24px_rgba(244,63,94,0.72)]',
    iconClass: 'text-rose-300',
    textClass: 'title-mythic-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestKills || 0, 10_000, 'Game Kills'),
    isUnlocked: (s) => (s.bestKills || 0) >= 10_000,
  },
  // ==================== POINTS (SCORE) UP TO 1 BILLION ====================
  score_250k: {
    id: 'score_250k',
    name: 'Score Virtuoso',
    rarity: 'elite',
    unlockLabel: 'Score 250,000+ points in a single match',
    accentHex: '#38bdf8',
    badgeClass: 'border-sky-300/85 bg-slate-900/95 shadow-[0_0_14px_rgba(56,189,248,0.38)]',
    iconClass: 'text-sky-300',
    textClass: 'text-sky-100',
    iconKind: 'trophy',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 250_000, 'Pts'),
    isUnlocked: (s) => (s.bestScore || 0) >= 250_000,
  },
  score_500k: {
    id: 'score_500k',
    name: 'Half-Million Titan',
    rarity: 'legendary',
    unlockLabel: 'Score 500,000+ points in a single match',
    accentHex: '#fbbf24',
    badgeClass: 'title-legendary-badge border-amber-300/90 bg-slate-950/95',
    iconClass: 'text-amber-300',
    textClass: 'title-legendary-text',
    iconKind: 'star',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 500_000, 'Pts'),
    isUnlocked: (s) => (s.bestScore || 0) >= 500_000,
  },
  score_25m: {
    id: 'score_25m',
    name: '25M Sovereign',
    rarity: 'mythic',
    unlockLabel: 'Score 25,000,000+ points in a single match',
    accentHex: '#34d399',
    badgeClass: 'title-mythic-badge border-emerald-300/95 bg-slate-950/95 shadow-[0_0_18px_rgba(52,211,153,0.52)]',
    iconClass: 'text-emerald-300',
    textClass: 'title-mythic-text',
    iconKind: 'trophy',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 25_000_000, 'Pts'),
    isUnlocked: (s) => (s.bestScore || 0) >= 25_000_000,
  },
  score_50m: {
    id: 'score_50m',
    name: '50M Paragon',
    rarity: 'mythic',
    unlockLabel: 'Score 50,000,000+ points in a single match',
    accentHex: '#22d3ee',
    badgeClass: 'title-mythic-badge border-cyan-300/95 bg-slate-950/95 shadow-[0_0_20px_rgba(34,211,238,0.55)]',
    iconClass: 'text-cyan-300',
    textClass: 'title-mythic-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 50_000_000, 'Pts'),
    isUnlocked: (s) => (s.bestScore || 0) >= 50_000_000,
  },
  score_100m: {
    id: 'score_100m',
    name: '100M Centurion',
    rarity: 'mythic',
    unlockLabel: 'Score 100,000,000+ points in a single match',
    accentHex: '#a78bfa',
    badgeClass: 'title-mythic-badge border-violet-300/95 bg-slate-950/95 shadow-[0_0_20px_rgba(167,139,250,0.58)]',
    iconClass: 'text-violet-300',
    textClass: 'title-mythic-text',
    iconKind: 'zap',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 100_000_000, 'Pts'),
    isUnlocked: (s) => (s.bestScore || 0) >= 100_000_000,
  },
  score_250m: {
    id: 'score_250m',
    name: '250M Dominion',
    rarity: 'mythic',
    unlockLabel: 'Score 250,000,000+ points in a single match',
    accentHex: '#e879f9',
    badgeClass: 'title-mythic-badge border-fuchsia-300/95 bg-slate-950/95 shadow-[0_0_22px_rgba(232,121,249,0.62)]',
    iconClass: 'text-fuchsia-300',
    textClass: 'title-mythic-text',
    iconKind: 'star',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 250_000_000, 'Pts'),
    isUnlocked: (s) => (s.bestScore || 0) >= 250_000_000,
  },
  score_500m: {
    id: 'score_500m',
    name: '500M Empyrean',
    rarity: 'mythic',
    unlockLabel: 'Score 500,000,000+ points in a single match',
    accentHex: '#fb7185',
    badgeClass: 'title-mythic-badge border-rose-300/95 bg-slate-950/95 shadow-[0_0_24px_rgba(251,113,133,0.66)]',
    iconClass: 'text-rose-300',
    textClass: 'title-mythic-text',
    iconKind: 'flame',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 500_000_000, 'Pts'),
    isUnlocked: (s) => (s.bestScore || 0) >= 500_000_000,
  },
  score_750m: {
    id: 'score_750m',
    name: '750M Celestial',
    rarity: 'mythic',
    unlockLabel: 'Score 750,000,000+ points in a single match',
    accentHex: '#38bdf8',
    badgeClass: 'title-mythic-badge border-sky-200 bg-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.72)]',
    iconClass: 'text-sky-200',
    textClass: 'title-mythic-text',
    iconKind: 'crown',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 750_000_000, 'Pts'),
    isUnlocked: (s) => (s.bestScore || 0) >= 750_000_000,
  },
  score_1b: {
    id: 'score_1b',
    name: '1B Billionaire Legend',
    rarity: 'mythic',
    unlockLabel: 'Score 1,000,000,000+ points in a single match',
    accentHex: '#fef08a',
    badgeClass: 'title-mythic-badge border-yellow-200 bg-slate-950 shadow-[0_0_28px_rgba(254,240,138,0.88)]',
    iconClass: 'text-yellow-200',
    textClass: 'title-mythic-text',
    iconKind: 'sparkles',
    getProgress: (s) => makeSimpleProgress(s.bestScore || 0, 1_000_000_000, 'Pts'),
    isUnlocked: (s) => (s.bestScore || 0) >= 1_000_000_000,
  },
};

export const PLAYER_TITLE_CATEGORY: Record<PlayerTitleId, PlayerTitleCategory> = {
  rookie: 'combat',
  survivor: 'combat',
  sharpshooter: 'combat',
  deadeye: 'combat',
  breacher: 'waves',
  frontliner: 'waves',
  vanguard: 'waves',
  siege_master: 'waves',
  wave_breaker: 'waves',
  night_stalker: 'waves',
  warlord: 'waves',
  juggernaut: 'waves',
  titan_slayer: 'waves',
  undying: 'waves',
  eternal_warden: 'waves',
  omega_sentinel: 'waves',
  centurion: 'waves',
  wave_125: 'waves',
  wave_150: 'waves',
  wave_175: 'waves',
  wave_200: 'waves',
  wave_225: 'waves',
  wave_250: 'waves',
  wave_275: 'waves',
  wave_300: 'waves',
  wave_325: 'waves',
  wave_350: 'waves',
  wave_375: 'waves',
  wave_400: 'waves',
  wave_425: 'waves',
  wave_450: 'waves',
  wave_475: 'waves',
  wave_500: 'waves',
  wave_550: 'waves',
  wave_600: 'waves',
  wave_650: 'waves',
  wave_700: 'waves',
  wave_750: 'waves',
  wave_800: 'waves',
  wave_850: 'waves',
  wave_900: 'waves',
  wave_950: 'waves',
  wave_1000: 'waves',
  first_blood: 'kills',
  hunter: 'kills',
  exterminator: 'kills',
  butcher: 'kills',
  reaper: 'kills',
  slaughterer: 'kills',
  deadzone_legend: 'kills',
  executioner: 'kills',
  kills_15k: 'kills',
  annihilator: 'kills',
  kills_35k: 'kills',
  apocalypse: 'kills',
  kills_65k: 'kills',
  kills_75k: 'kills',
  kills_100k: 'kills',
  rampage: 'kills',
  unstoppable: 'kills',
  killing_machine: 'kills',
  one_man_army: 'kills',
  horde_breaker: 'kills',
  game_kills_5k: 'kills',
  game_kills_10k: 'kills',
  high_roller: 'points',
  apex_slayer: 'points',
  score_250k: 'points',
  score_500k: 'points',
  score_1m: 'points',
  score_5m: 'points',
  score_10m: 'points',
  score_25m: 'points',
  score_50m: 'points',
  score_100m: 'points',
  score_250m: 'points',
  score_500m: 'points',
  score_750m: 'points',
  score_1b: 'points',
};

export const PLAYER_TITLE_ORDER: PlayerTitleId[] = [
  'rookie',
  'survivor',
  'first_blood',
  'breacher',
  'frontliner',
  'sharpshooter',
  'rampage',
  'hunter',
  'vanguard',
  'siege_master',
  'unstoppable',
  'exterminator',
  'butcher',
  'high_roller',
  'wave_breaker',
  'night_stalker',
  'deadeye',
  'killing_machine',
  'reaper',
  'slaughterer',
  'warlord',
  'juggernaut',
  'one_man_army',
  'apex_slayer',
  'score_250k',
  'score_500k',
  'deadzone_legend',
  'executioner',
  'kills_15k',
  'titan_slayer',
  'undying',
  'eternal_warden',
  'horde_breaker',
  'game_kills_5k',
  'game_kills_10k',
  'annihilator',
  'kills_35k',
  'apocalypse',
  'kills_65k',
  'kills_75k',
  'kills_100k',
  'omega_sentinel',
  'centurion',
  'wave_125',
  'wave_150',
  'wave_175',
  'wave_200',
  'wave_225',
  'wave_250',
  'wave_275',
  'wave_300',
  'wave_325',
  'wave_350',
  'wave_375',
  'wave_400',
  'wave_425',
  'wave_450',
  'wave_475',
  'wave_500',
  'wave_550',
  'wave_600',
  'wave_650',
  'wave_700',
  'wave_750',
  'wave_800',
  'wave_850',
  'wave_900',
  'wave_950',
  'wave_1000',
  'score_1m',
  'score_5m',
  'score_10m',
  'score_25m',
  'score_50m',
  'score_100m',
  'score_250m',
  'score_500m',
  'score_750m',
  'score_1b',
];

export function sanitizePlayerTitleId(raw: unknown): PlayerTitleId | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase() as PlayerTitleId;
  return Object.prototype.hasOwnProperty.call(PLAYER_TITLES, trimmed) ? trimmed : null;
}

export function sanitizePlayerTitles(rawList: unknown, legacySingle?: unknown): PlayerTitleId[] {
  const out: PlayerTitleId[] = [];
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      const clean = sanitizePlayerTitleId(item);
      if (clean && !out.includes(clean)) {
        out.push(clean);
        if (out.length >= MAX_EQUIPPED_TITLES) break;
      }
    }
    return out;
  }
  const single = sanitizePlayerTitleId(legacySingle);
  return single ? [single] : [];
}

export function getPlayerTitleDef(id?: PlayerTitleId | string | null): PlayerTitleDef | null {
  const clean = sanitizePlayerTitleId(id);
  return clean ? PLAYER_TITLES[clean] : null;
}

export function isPlayerTitleUnlocked(
  id: PlayerTitleId,
  stats?: PersistentStats | null,
  camos?: PlayerCamosData | null
): boolean {
  const def = PLAYER_TITLES[id];
  if (!def) return false;
  const safeStats: PersistentStats = stats ?? {
    bestScore: 0,
    bestWave: 1,
    bestKills: 0,
    totalKills: 0,
    gamesPlayed: 0,
  };
  return def.isUnlocked(safeStats, camos);
}

export function getUnlockedPlayerTitles(
  stats?: PersistentStats | null,
  camos?: PlayerCamosData | null
): PlayerTitleId[] {
  return PLAYER_TITLE_ORDER.filter((id) => isPlayerTitleUnlocked(id, stats, camos));
}



