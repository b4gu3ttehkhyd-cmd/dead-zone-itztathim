import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirestoreQuotaCooldownActive,
  isFirestoreQuotaError,
  isFirestoreTransientError,
  markFirestoreQuotaExceeded,
  OperationType,
} from '../firebase';
import { isGoogleSitesHost, isStandalonePopout } from '../utils/fullscreenTab';
import { computeSafeCoopPlayerCount } from './coopSaveUtils';
import { deriveFallbackIdentityFromAuth } from './firestoreQuotaGuard';
import {
  deleteOnlinePresenceViaFirestoreRest,
  fetchCoopLeaderboardViaFirestoreRest,
  fetchLeaderboardViaFirestoreRest,
  fetchOnlinePlayersViaFirestoreRest,
  fireAndForgetDeleteOnlinePresenceViaFirestoreRest,
  FIRESTORE_PRESENCE_KEEPALIVE_MS,
  mergeCoopLeaderboardLists,
  mergeLeaderboardLists,
  shouldWriteFirestorePresence,
  upsertLeaderboardEntryViaFirestoreRest,
  upsertOnlinePresenceViaFirestoreRest,
} from './firestoreRestFallback';
import {
  ABILITIES,
  AbilityId,
  AMMO_MODS,
  AmmoModId,
  ARMOR_ORDER,
  ArmorId,
  BIO_PERKS,
  BioPerkId,
  CAMO_ORDER,
  CAMOS,
  CoopLeaderboardEntry,
  CoopLeaderboardPlayer,
  createDefaultUnlockedCamos,
  createDefaultWeaponCamos,
  createDefaultWeaponHeadshots,
  createDefaultWeaponKills,
  isAdminDeveloper,
  LeaderboardEntry,
  MAX_SAVED_RUNS,
  OnlinePlayerEntry,
  OnlinePlayerStatus,
  PersistentStats,
  PlayerCamosData,
  PlayerProfileData,
  PlayerTitleId,
  sanitizePlayerTitleId,
  sanitizePlayerTitles,
  SavedCoopPlayerSnapshot,
  SavedRunSnapshot,
  WEAPON_ORDER,
  WeaponId,
  WEAPONS,
  WeaponUpgradeState,
} from './config';

// =========================================================================
// SESSION STATE & ASYNC TIMEOUT GUARDS
// =========================================================================

const SERVER_TOKEN_STORAGE_KEY = 'dz3d_server_session_token';
const LOCAL_VAULT_SESSION_STORAGE_KEY = 'dz3d_local_vault_session_key';

function loadStoredServerToken(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(SERVER_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveStoredServerToken(token: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (token) {
      window.localStorage.setItem(SERVER_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(SERVER_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

function loadStoredLocalVaultKey(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(LOCAL_VAULT_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveStoredLocalVaultKey(key: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (key) {
      window.localStorage.setItem(LOCAL_VAULT_SESSION_STORAGE_KEY, key);
    } else {
      window.localStorage.removeItem(LOCAL_VAULT_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

let serverSessionToken: string | null = loadStoredServerToken();
let localVaultSessionKey: string | null = loadStoredLocalVaultKey();
let firebasePasswordAuthUnavailable = false;
let passwordAuthInFlight = false;

export function setServerSessionToken(token: string | null): void {
  serverSessionToken = token;
  saveStoredServerToken(token);
}

export function setLocalVaultSessionKey(key: string | null): void {
  localVaultSessionKey = key;
  saveStoredLocalVaultKey(key);
}

export function withTimeout<T>(promise: Promise<T>, ms = 3000, fallback: T | null = null): Promise<T | null> {
  let timer: number | null = null;
  const timeoutPromise = new Promise<T | null>((resolve) => {
    timer = window.setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([
    promise.then((res) => {
      if (timer !== null) window.clearTimeout(timer);
      return res;
    }),
    timeoutPromise,
  ]).catch(() => fallback);
}

function withRejectTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: number | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error(`${label} timed out`)), ms);
  });
  return Promise.race([
    promise.finally(() => {
      if (timer !== null) window.clearTimeout(timer);
    }),
    timeoutPromise,
  ]);
}

export type SaveStorageMode = 'cloud' | 'local-vault' | 'local-fallback';
let lastSaveStorageMode: SaveStorageMode = 'cloud';

export function getLastSaveStorageMode(): SaveStorageMode {
  return lastSaveStorageMode;
}

export function isPasswordAuthInFlight(): boolean {
  return passwordAuthInFlight;
}

const serverLeaderboardListeners = new Set<(entries: LeaderboardEntry[]) => void>();
const localLeaderboardListeners = new Set<(entries: LeaderboardEntry[]) => void>();
const serverCoopLeaderboardListeners = new Set<(entries: CoopLeaderboardEntry[]) => void>();
const localCoopLeaderboardListeners = new Set<(entries: CoopLeaderboardEntry[]) => void>();

export function getServerSessionToken(): string | null {
  return serverSessionToken;
}

export function isServerSessionActive(): boolean {
  return serverSessionToken !== null;
}

export function isLocalVaultSessionActive(): boolean {
  return localVaultSessionKey !== null;
}

export function isCustomSessionActive(): boolean {
  return serverSessionToken !== null || localVaultSessionKey !== null;
}

function isMobileMode(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768 || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function canUseLocalExpressBackend(): boolean {
  if (typeof window === 'undefined') return false;
  if (isStandalonePopout()) return false;
  if (isGoogleSitesHost()) return false;
  return window.location.protocol === 'http:' || window.location.protocol === 'https:';
}

// =========================================================================
// VALIDATION & SANITIZATION HELPERS
// =========================================================================

export function normalizeUsernameKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 20);
}

export function sanitizeDisplayName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .slice(0, 18);
}

export function validateOperatorName(raw: string): {
  valid: boolean;
  displayName: string;
  usernameKey: string;
  error?: string;
} {
  const displayName = sanitizeDisplayName(raw);
  if (displayName.length < 3) {
    return { valid: false, displayName, usernameKey: '', error: 'Operator name must be at least 3 characters.' };
  }
  if (displayName.length > 18) {
    return { valid: false, displayName, usernameKey: '', error: 'Operator name must be 18 characters or fewer.' };
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(displayName)) {
    return {
      valid: false,
      displayName,
      usernameKey: '',
      error: 'Use only letters, numbers, spaces, hyphens, or underscores.',
    };
  }
  const usernameKey = normalizeUsernameKey(displayName);
  if (usernameKey.length < 3 || !/^[a-z0-9_-]+$/.test(usernameKey)) {
    return {
      valid: false,
      displayName,
      usernameKey: '',
      error: 'Operator name must contain at least 3 letters or numbers.',
    };
  }
  return { valid: true, displayName, usernameKey };
}

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function clampNum(val: unknown, min: number, max: number, fallback = min): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

export function createDefaultStats(): PersistentStats {
  return {
    bestScore: 0,
    bestWave: 1,
    bestKills: 0,
    totalKills: 0,
    gamesPlayed: 0,
    weaponKills: createDefaultWeaponKills(),
    weaponHeadshots: createDefaultWeaponHeadshots(),
  };
}

export function createDefaultCamos(): PlayerCamosData {
  return {
    unlocked: createDefaultUnlockedCamos(),
    equipped: createDefaultWeaponCamos(),
  };
}

export function sanitizeStats(raw?: Partial<PersistentStats> | null): PersistentStats {
  const weaponKills = createDefaultWeaponKills();
  const weaponHeadshots = createDefaultWeaponHeadshots();
  for (const wid of WEAPON_ORDER) {
    weaponKills[wid] = clampInt(raw?.weaponKills?.[wid], 0, 10000000, 0);
    weaponHeadshots[wid] = clampInt(raw?.weaponHeadshots?.[wid], 0, 10000000, 0);
  }
  return {
    bestScore: clampInt(raw?.bestScore, 0, 1000000000, 0),
    bestWave: clampInt(raw?.bestWave, 1, 10000, 1),
    bestKills: clampInt(raw?.bestKills, 0, 10000000, 0),
    totalKills: clampInt(raw?.totalKills, 0, 100000000, 0),
    gamesPlayed: clampInt(raw?.gamesPlayed, 0, 1000000, 0),
    weaponKills,
    weaponHeadshots,
  };
}

export function mergeStats(a: PersistentStats, b: PersistentStats): PersistentStats {
  const sa = sanitizeStats(a);
  const sb = sanitizeStats(b);
  const weaponKills = createDefaultWeaponKills();
  const weaponHeadshots = createDefaultWeaponHeadshots();
  for (const wid of WEAPON_ORDER) {
    weaponKills[wid] = Math.max(sa.weaponKills?.[wid] ?? 0, sb.weaponKills?.[wid] ?? 0);
    weaponHeadshots[wid] = Math.max(sa.weaponHeadshots?.[wid] ?? 0, sb.weaponHeadshots?.[wid] ?? 0);
  }
  return {
    bestScore: Math.max(sa.bestScore, sb.bestScore),
    bestWave: Math.max(sa.bestWave, sb.bestWave),
    bestKills: Math.max(sa.bestKills, sb.bestKills),
    totalKills: Math.max(sa.totalKills, sb.totalKills),
    gamesPlayed: Math.max(sa.gamesPlayed, sb.gamesPlayed),
    weaponKills,
    weaponHeadshots,
  };
}

export function sanitizeCamos(raw?: Partial<PlayerCamosData> | null): PlayerCamosData {
  const unlocked = createDefaultUnlockedCamos();
  const equipped = createDefaultWeaponCamos();
  if (raw?.unlocked) {
    for (const cid of CAMO_ORDER) {
      if (raw.unlocked[cid]) unlocked[cid] = true;
    }
  }
  unlocked.default = true;
  if (raw?.equipped) {
    for (const wid of WEAPON_ORDER) {
      const c = raw.equipped[wid];
      if (c && c in CAMOS && unlocked[c]) {
        equipped[wid] = c;
      }
    }
  }
  return { unlocked, equipped };
}

function sanitizeSavedCoopPlayers(rawList: unknown): SavedCoopPlayerSnapshot[] {
  if (!Array.isArray(rawList)) return [];
  const out: SavedCoopPlayerSnapshot[] = [];
  const seenKeys = new Set<string>();
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<SavedCoopPlayerSnapshot>;
    const name = sanitizeDisplayName(String(raw.name || '')) || 'SWAT';
    const usernameKey = normalizeUsernameKey(String(raw.usernameKey || name)) || 'swat';
    if (seenKeys.has(usernameKey)) continue;
    seenKeys.add(usernameKey);

    const ownedWeapons = {} as Record<WeaponId, boolean>;
    const weaponAmmo = {} as Record<WeaponId, number>;
    const weaponReserve = {} as Record<WeaponId, number>;
    const weaponUpgrades = {} as Record<WeaponId, WeaponUpgradeState>;
    for (const wid of WEAPON_ORDER) {
      const w = WEAPONS[wid];
      ownedWeapons[wid] = wid === 'p17' ? true : Boolean(raw.ownedWeapons?.[wid]);
      weaponAmmo[wid] = clampInt(raw.weaponAmmo?.[wid], 0, 5000, w.magSize);
      weaponReserve[wid] = clampInt(raw.weaponReserve?.[wid], 0, 20000, w.maxReserve);
      const u = raw.weaponUpgrades?.[wid];
      weaponUpgrades[wid] = {
        damage: clampInt(u?.damage, 0, 20, 0),
        fireRate: clampInt(u?.fireRate, 0, 20, 0),
        magSize: clampInt(u?.magSize, 0, 20, 0),
        reloadTime: clampInt(u?.reloadTime, 0, 20, 0),
        recoil: clampInt(u?.recoil, 0, 20, 0),
        range: clampInt(u?.range, 0, 20, 0),
      };
    }

    const ownedArmors = {} as Record<ArmorId, boolean>;
    for (const aid of ARMOR_ORDER) {
      ownedArmors[aid] = aid === 'tier0' ? true : Boolean(raw.ownedArmors?.[aid]);
    }
    const armorId: ArmorId = raw.armorId && ownedArmors[raw.armorId] ? raw.armorId : 'tier0';
    const currentWeapon: WeaponId =
      raw.currentWeapon && raw.currentWeapon in WEAPONS && ownedWeapons[raw.currentWeapon] ? raw.currentWeapon : 'p17';
    const bioPerks: Record<BioPerkId, number> = {
      agility: clampInt(raw.bioPerks?.agility, 0, BIO_PERKS.agility.maxLv, 0),
      stamina: clampInt(raw.bioPerks?.stamina, 0, BIO_PERKS.stamina.maxLv, 0),
      regen: clampInt(raw.bioPerks?.regen, 0, BIO_PERKS.regen.maxLv, 0),
      scavenger: clampInt(raw.bioPerks?.scavenger, 0, BIO_PERKS.scavenger.maxLv, 0),
    };
    const ownedAmmoMods: Record<AmmoModId, boolean> = {
      none: true,
      cryo: Boolean(raw.ownedAmmoMods?.cryo),
      fire: Boolean(raw.ownedAmmoMods?.fire),
      lightning: Boolean(raw.ownedAmmoMods?.lightning),
    };
    const ammoMod: AmmoModId =
      raw.ammoMod && raw.ammoMod in AMMO_MODS && ownedAmmoMods[raw.ammoMod] ? raw.ammoMod : 'none';
    const ownedAbilities: Partial<Record<AbilityId, boolean>> = {};
    const abilityUpgrades: Record<AbilityId, number> = { freeze: 0, heal: 0, speed: 0, overdrive: 0, flight: 0 };
    for (const abId of Object.keys(ABILITIES) as AbilityId[]) {
      if (raw.ownedAbilities?.[abId]) ownedAbilities[abId] = true;
      abilityUpgrades[abId] = clampInt(raw.abilityUpgrades?.[abId], 0, 10, 0);
    }
    const equippedAbility: AbilityId | null =
      raw.equippedAbility && raw.equippedAbility in ABILITIES && ownedAbilities[raw.equippedAbility]
        ? raw.equippedAbility
        : null;
    const maxHp = clampNum(raw.maxHp, 100, 10000, 100);
    const hp = clampNum(raw.hp, 1, maxHp, maxHp);

    out.push({
      name,
      usernameKey,
      credits: clampInt(raw.credits, 0, 100000000, 200),
      score: clampInt(raw.score, 0, 1000000000, 0),
      kills: clampInt(raw.kills, 0, 10000000, 0),
      headshots: clampInt(raw.headshots, 0, 10000000, 0),
      hp,
      maxHp,
      armorId,
      ownedArmors,
      currentWeapon,
      ownedWeapons,
      weaponAmmo,
      weaponReserve,
      weaponUpgrades,
      bioPerks,
      ammoMod,
      ownedAmmoMods,
      equippedAbility,
      ownedAbilities,
      abilityUpgrades,
      flightCooldownLv: clampInt(raw.flightCooldownLv, 0, 5, 0),
      grenades: clampInt(raw.grenades, 0, 30, 2),
      barricadesOwned: clampInt(raw.barricadesOwned, 0, 20, 1),
      teamPoints: clampInt(raw.teamPoints, 0, 100_000_000, 600),
      maxGrenades: clampInt(raw.maxGrenades, 1, 30, 6),
      minesOwned: clampInt(raw.minesOwned, 0, 30, 0),
      turretsOwned: clampInt(raw.turretsOwned, 0, 20, 0),
      healingTurretsOwned: clampInt(raw.healingTurretsOwned, 0, 20, 0),
      empCharge: clampInt(raw.empCharge, 0, 100, 0),
    });
    if (out.length >= 3) break;
  }
  return out;
}

export function sanitizeSavedRun(raw: SavedRunSnapshot | null | undefined): SavedRunSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const ownedWeapons = {} as Record<WeaponId, boolean>;
  const weaponAmmo = {} as Record<WeaponId, number>;
  const weaponReserve = {} as Record<WeaponId, number>;
  const weaponUpgrades = {} as Record<WeaponId, WeaponUpgradeState>;
  for (const wid of WEAPON_ORDER) {
    const w = WEAPONS[wid];
    ownedWeapons[wid] = wid === 'p17' ? true : Boolean(raw.ownedWeapons?.[wid]);
    weaponAmmo[wid] = clampInt(raw.weaponAmmo?.[wid], 0, 5000, w.magSize);
    weaponReserve[wid] = clampInt(raw.weaponReserve?.[wid], 0, 20000, w.maxReserve);
    const u = raw.weaponUpgrades?.[wid];
    weaponUpgrades[wid] = {
      damage: clampInt(u?.damage, 0, 20, 0),
      fireRate: clampInt(u?.fireRate, 0, 20, 0),
      magSize: clampInt(u?.magSize, 0, 20, 0),
      reloadTime: clampInt(u?.reloadTime, 0, 20, 0),
      recoil: clampInt(u?.recoil, 0, 20, 0),
      range: clampInt(u?.range, 0, 20, 0),
    };
  }

  const ownedArmors = {} as Record<ArmorId, boolean>;
  for (const aid of ARMOR_ORDER) {
    ownedArmors[aid] = aid === 'tier0' ? true : Boolean(raw.ownedArmors?.[aid]);
  }
  const armorId: ArmorId = raw.armorId && ownedArmors[raw.armorId] ? raw.armorId : 'tier0';
  const currentWeapon: WeaponId =
    raw.currentWeapon && raw.currentWeapon in WEAPONS && ownedWeapons[raw.currentWeapon] ? raw.currentWeapon : 'p17';

  const bioPerks: Record<BioPerkId, number> = {
    agility: clampInt(raw.bioPerks?.agility, 0, BIO_PERKS.agility.maxLv, 0),
    stamina: clampInt(raw.bioPerks?.stamina, 0, BIO_PERKS.stamina.maxLv, 0),
    regen: clampInt(raw.bioPerks?.regen, 0, BIO_PERKS.regen.maxLv, 0),
    scavenger: clampInt(raw.bioPerks?.scavenger, 0, BIO_PERKS.scavenger.maxLv, 0),
  };

  const ownedAmmoMods: Record<AmmoModId, boolean> = {
    none: true,
    cryo: Boolean(raw.ownedAmmoMods?.cryo),
    fire: Boolean(raw.ownedAmmoMods?.fire),
    lightning: Boolean(raw.ownedAmmoMods?.lightning),
  };
  const ammoMod: AmmoModId =
    raw.ammoMod && raw.ammoMod in AMMO_MODS && ownedAmmoMods[raw.ammoMod] ? raw.ammoMod : 'none';

  const ownedAbilities: Partial<Record<AbilityId, boolean>> = {};
  const abilityUpgrades: Record<AbilityId, number> = { freeze: 0, heal: 0, speed: 0, overdrive: 0, flight: 0 };
  for (const abId of Object.keys(ABILITIES) as AbilityId[]) {
    if (raw.ownedAbilities?.[abId]) ownedAbilities[abId] = true;
    abilityUpgrades[abId] = clampInt(raw.abilityUpgrades?.[abId], 0, 10, 0);
  }
  const equippedAbility: AbilityId | null =
    raw.equippedAbility && raw.equippedAbility in ABILITIES && ownedAbilities[raw.equippedAbility]
      ? raw.equippedAbility
      : null;

  const npcOwnedRaw = Array.isArray(raw.npc?.ownedWeapons) ? raw.npc.ownedWeapons : ['p17'];
  const npcOwnedWeapons = Array.from(
    new Set<WeaponId>(['p17', ...npcOwnedRaw.filter((w): w is WeaponId => w in WEAPONS)])
  );
  const npcEquipped: WeaponId =
    raw.npc?.equippedId && npcOwnedWeapons.includes(raw.npc.equippedId) ? raw.npc.equippedId : 'p17';
  const npcUpgrades: Record<string, { dmg: number; rof: number; reload: number; mag: number }> = {};
  for (const wid of npcOwnedWeapons) {
    const nu = raw.npc?.upgrades?.[wid];
    if (nu) {
      npcUpgrades[wid] = {
        dmg: clampInt(nu.dmg, 0, 15, 0),
        rof: clampInt(nu.rof, 0, 15, 0),
        reload: clampInt(nu.reload, 0, 15, 0),
        mag: clampInt(nu.mag, 0, 15, 0),
      };
    }
  }
  const npcMagAmmo: Partial<Record<WeaponId, number>> = {};
  for (const wid of npcOwnedWeapons) {
    npcMagAmmo[wid] = clampInt(raw.npc?.magAmmo?.[wid], 0, 5000, WEAPONS[wid].magSize);
  }

  const maxHp = clampNum(raw.maxHp, 100, 10000, 100);
  const hp = clampNum(raw.hp, 1, maxHp, maxHp);
  const wave = clampInt(raw.wave, 1, 10000, 1);
  const mapStage: 1 | 2 | 3 | 4 | 5 | 6 | 7 =
    wave >= 61 ? 7 : wave >= 51 ? 6 : wave >= 41 ? 5 : wave >= 31 ? 4 : wave >= 21 ? 3 : wave >= 11 ? 2 : 1;
  const savedAt =
    typeof raw.savedAt === 'string' && raw.savedAt.length >= 10 && raw.savedAt.length <= 40
      ? raw.savedAt
      : new Date().toISOString();
  const rawId = typeof raw.id === 'string' ? raw.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
  const id = rawId.length >= 3 ? rawId : `save_${wave}_${Date.parse(savedAt) || 1}`;
  const mode: 'solo' | 'coop' = raw.mode === 'coop' ? 'coop' : 'solo';
  const coopPlayerCount = clampInt(raw.coopPlayerCount, 1, 4, 1);
  const rawCode =
    typeof raw.coopRoomCode === 'string'
      ? raw.coopRoomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
      : '';
  const coopRoomCode = rawCode.length >= 4 ? rawCode : null;

  const coopPlayers = mode === 'coop' ? sanitizeSavedCoopPlayers(raw.coopPlayers) : [];

  return {
    id,
    mode,
    coopPlayerCount: computeSafeCoopPlayerCount(mode, coopPlayerCount, coopPlayers.length),
    coopRoomCode,
    ...(coopPlayers.length > 0 ? { coopPlayers } : {}),
    wave,
    mapStage,
    credits: clampInt(raw.credits, 0, 100000000, 200),
    score: clampInt(raw.score, 0, 1000000000, 0),
    kills: clampInt(raw.kills, 0, 10000000, 0),
    headshots: clampInt(raw.headshots, 0, 10000000, 0),
    hp,
    maxHp,
    armorId,
    ownedArmors,
    currentWeapon,
    ownedWeapons,
    weaponAmmo,
    weaponReserve,
    weaponUpgrades,
    bioPerks,
    ammoMod,
    ownedAmmoMods,
    equippedAbility,
    ownedAbilities,
    abilityUpgrades,
    flightCooldownLv: clampInt(raw.flightCooldownLv, 0, 5, 0),
    grenades: clampInt(raw.grenades, 0, 30, 2),
    barricadesOwned: clampInt(raw.barricadesOwned, 0, 20, 1),
    teamPoints: clampInt(raw.teamPoints, 0, 100_000_000, 600),
    maxGrenades: clampInt(raw.maxGrenades, 1, 30, 6),
    minesOwned: clampInt(raw.minesOwned, 0, 30, 0),
    turretsOwned: clampInt(raw.turretsOwned, 0, 20, 0),
    healingTurretsOwned: clampInt(raw.healingTurretsOwned, 0, 20, 0),
    empCharge: clampInt(raw.empCharge, 0, 100, 0),
    npc: {
      unlocked: Boolean(raw.npc?.unlocked),
      hp: clampNum(raw.npc?.hp, 1, 5000, 100),
      maxHp: clampNum(raw.npc?.maxHp, 100, 5000, 100),
      armor: clampNum(raw.npc?.armor, 0, 5000, 0),
      maxArmor: clampNum(raw.npc?.maxArmor, 100, 5000, 100),
      dmgReduction: clampNum(raw.npc?.dmgReduction, 0, 0.9, 0),
      holdPosition: Boolean(raw.npc?.holdPosition),
      equippedId: npcEquipped,
      ownedWeapons: npcOwnedWeapons,
      upgrades: npcUpgrades,
      magAmmo: npcMagAmmo,
    },
    savedAt,
  };
}

export function sanitizeSavedRunsList(
  rawList: unknown,
  legacyRun?: SavedRunSnapshot | null
): SavedRunSnapshot[] {
  const byId = new Map<string, SavedRunSnapshot>();
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      const clean = sanitizeSavedRun(item as SavedRunSnapshot | null | undefined);
      if (clean && !byId.has(clean.id)) {
        byId.set(clean.id, clean);
      }
    }
  }
  if (byId.size === 0 && legacyRun) {
    const cleanLegacy = sanitizeSavedRun(legacyRun);
    if (cleanLegacy) byId.set(cleanLegacy.id, cleanLegacy);
  }
  return Array.from(byId.values())
    .sort((a, b) => (Date.parse(b.savedAt) || 0) - (Date.parse(a.savedAt) || 0))
    .slice(0, MAX_SAVED_RUNS);
}

export function upsertSavedRunInList(
  existing: SavedRunSnapshot[],
  incoming: SavedRunSnapshot
): SavedRunSnapshot[] {
  const clean = sanitizeSavedRun(incoming);
  if (!clean) return sanitizeSavedRunsList(existing);
  const filtered = sanitizeSavedRunsList(existing).filter((r) => r.id !== clean.id);
  return [clean, ...filtered].slice(0, MAX_SAVED_RUNS);
}

export interface AuthActionError {
  code: string;
  message: string;
}

export function mapAuthError(err: unknown): AuthActionError {
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : 'unknown';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Google Sign-In popup was closed before finishing.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        message: 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: 'Google Sign-In is not available on standalone full-screen tabs. Use Operator Name + Password above!',
      };
    case 'username-taken':
    case 'auth/email-already-in-use':
      return {
        code: 'username-taken',
        message: 'That Operator Name is already taken. Sign in with your password or choose another name.',
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message: 'Incorrect Operator Name or password.',
      };
    default:
      return {
        code,
        message: err instanceof Error ? err.message : 'Authentication failed. Please try again.',
      };
  }
}

// =========================================================================
// STANDALONE BROWSER PROFILE VAULT (WORKS 100% ON FULL-SCREEN BLOB & SCHOOL)
// =========================================================================

const LOCAL_VAULT_STORAGE_KEY = 'deadzone3d_profiles_vault_v1';

interface StoredLocalProfile {
  uid: string;
  displayName: string;
  usernameKey: string;
  passwordSalt: string;
  passwordHash: string;
  hashAlg: 'pbkdf2-sha256' | 'sha256-fallback';
  stats: PersistentStats;
  camos: PlayerCamosData;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  savedRun: SavedRunSnapshot | null;
  savedRuns: SavedRunSnapshot[];
  createdAtMs: number;
  updatedAtMs: number;
}

let memoryVaultFallback: Record<string, StoredLocalProfile> = {};

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : '0' + hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

// Constant-time string/hex comparison to avoid early-exit timing leaks
function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// Pure-JS fallback hash only when Web Crypto subtle is unavailable (e.g. non-HTTPS file:)
function fallbackSaltedHash(password: string, saltHex: string): string {
  const input = `${saltHex}:${password}:dz3d_vault_v1`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let round = 0; round < 4096; round++) {
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i) ^ (round & 0xff);
      h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ ((h1 >>> 13) ^ ch), 0x85ebca6b) >>> 0;
      h3 = Math.imul(h3 ^ ((h2 >>> 11) ^ ch), 0xc2b2ae35) >>> 0;
      h4 = Math.imul(h4 ^ ((h3 >>> 7) ^ ch), 0x27d4eb2f) >>> 0;
    }
  }
  return [h1, h2, h3, h4].map((n) => n.toString(16).padStart(8, '0')).join('');
}

async function hashLocalPassword(
  password: string,
  saltHex: string,
  preferredAlg?: 'pbkdf2-sha256' | 'sha256-fallback'
): Promise<{ hash: string; alg: 'pbkdf2-sha256' | 'sha256-fallback' }> {
  if (
    preferredAlg !== 'sha256-fallback' &&
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    try {
      const enc = new TextEncoder();
      const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
      const saltBytes = hexToBytes(saltHex);
      const saltBuffer = saltBytes.buffer.slice(
        saltBytes.byteOffset,
        saltBytes.byteOffset + saltBytes.byteLength
      ) as ArrayBuffer;
      const bits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBuffer,
          iterations: 100000,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return { hash: bytesToHex(new Uint8Array(bits)), alg: 'pbkdf2-sha256' };
    } catch {
      // Fall through to pure-JS fallback
    }
  }
  return { hash: fallbackSaltedHash(password, saltHex), alg: 'sha256-fallback' };
}

function readLocalVault(): Record<string, StoredLocalProfile> {
  try {
    const raw = window.localStorage.getItem(LOCAL_VAULT_STORAGE_KEY);
    if (!raw) return { ...memoryVaultFallback };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...memoryVaultFallback };
    }
    const clean: Record<string, StoredLocalProfile> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const rec = val as Partial<StoredLocalProfile>;
      const usernameKey = normalizeUsernameKey(typeof rec.usernameKey === 'string' ? rec.usernameKey : key);
      if (usernameKey.length < 3) continue;
      if (typeof rec.passwordSalt !== 'string' || typeof rec.passwordHash !== 'string') continue;
      const savedRuns = sanitizeSavedRunsList(rec.savedRuns, rec.savedRun);
      const equippedTitles = sanitizePlayerTitles(rec.equippedTitles, rec.equippedTitle);
      clean[usernameKey] = {
        uid: typeof rec.uid === 'string' && rec.uid.length > 0 ? rec.uid : `local_${usernameKey}`,
        displayName: sanitizeDisplayName(String(rec.displayName || usernameKey)) || usernameKey,
        usernameKey,
        passwordSalt: rec.passwordSalt,
        passwordHash: rec.passwordHash,
        hashAlg: rec.hashAlg === 'sha256-fallback' ? 'sha256-fallback' : 'pbkdf2-sha256',
        stats: sanitizeStats(rec.stats),
        camos: sanitizeCamos(rec.camos),
        equippedTitle: equippedTitles[0] ?? null,
        equippedTitles,
        savedRun: savedRuns[0] ?? null,
        savedRuns,
        createdAtMs: typeof rec.createdAtMs === 'number' ? rec.createdAtMs : Date.now(),
        updatedAtMs: typeof rec.updatedAtMs === 'number' ? rec.updatedAtMs : Date.now(),
      };
    }
    memoryVaultFallback = clean;
    return clean;
  } catch {
    return { ...memoryVaultFallback };
  }
}

function writeLocalVault(vault: Record<string, StoredLocalProfile>): void {
  memoryVaultFallback = vault;
  try {
    window.localStorage.setItem(LOCAL_VAULT_STORAGE_KEY, JSON.stringify(vault));
  } catch {
    // Storage quota or sandbox restriction — kept in memory for current session
  }
}

function toPublicLocalProfile(rec: StoredLocalProfile): PlayerProfileData {
  const savedRuns = sanitizeSavedRunsList(rec.savedRuns, rec.savedRun);
  const equippedTitles = sanitizePlayerTitles(rec.equippedTitles, rec.equippedTitle);
  return {
    uid: rec.uid,
    displayName: rec.displayName,
    usernameKey: rec.usernameKey,
    stats: sanitizeStats(rec.stats),
    camos: sanitizeCamos(rec.camos),
    equippedTitle: equippedTitles[0] ?? null,
    equippedTitles,
    savedRun: savedRuns[0] ?? null,
    savedRuns,
  };
}

function buildLocalLeaderboardEntries(): LeaderboardEntry[] {
  const vault = readLocalVault();
  return Object.values(vault)
    .filter((rec) => rec.stats.bestScore > 0)
    .map((rec) => {
      const equippedTitles = sanitizePlayerTitles(rec.equippedTitles, rec.equippedTitle);
      return {
        uid: rec.uid,
        displayName: rec.displayName,
        usernameKey: rec.usernameKey,
        equippedTitle: equippedTitles[0] ?? null,
        equippedTitles,
        bestScore: rec.stats.bestScore,
        bestWave: rec.stats.bestWave,
        bestKills: rec.stats.bestKills,
        totalKills: rec.stats.totalKills,
        gamesPlayed: rec.stats.gamesPlayed,
        updatedAtMs: rec.updatedAtMs,
      };
    })
    .sort((a, b) => b.bestScore - a.bestScore || b.bestWave - a.bestWave || b.bestKills - a.bestKills)
    .slice(0, 50);
}

function broadcastLocalLeaderboard(): void {
  if (localLeaderboardListeners.size === 0) return;
  const entries = buildLocalLeaderboardEntries();
  for (const cb of localLeaderboardListeners) {
    cb(entries);
  }
}

async function registerInLocalVault(
  displayName: string,
  usernameKey: string,
  password: string
): Promise<PlayerProfileData> {
  const vault = readLocalVault();
  if (vault[usernameKey]) {
    throw { code: 'username-taken' };
  }
  const passwordSalt = generateSaltHex();
  const { hash, alg } = await hashLocalPassword(password, passwordSalt);
  const now = Date.now();
  const rec: StoredLocalProfile = {
    uid: `local_${usernameKey}`,
    displayName,
    usernameKey,
    passwordSalt,
    passwordHash: hash,
    hashAlg: alg,
    stats: createDefaultStats(),
    camos: createDefaultCamos(),
    savedRun: null,
    savedRuns: [],
    createdAtMs: now,
    updatedAtMs: now,
  };
  vault[usernameKey] = rec;
  writeLocalVault(vault);
  setServerSessionToken(null);
  setLocalVaultSessionKey(usernameKey);
  broadcastLocalLeaderboard();
  return toPublicLocalProfile(rec);
}

async function loginInLocalVault(usernameKey: string, password: string): Promise<PlayerProfileData> {
  const vault = readLocalVault();
  const rec = vault[usernameKey];
  if (!rec) {
    throw new Error('No profile found with that Operator Name. Switch to NEW PROFILE to create one.');
  }
  const { hash } = await hashLocalPassword(password, rec.passwordSalt, rec.hashAlg);
  if (!timingSafeEqualHex(hash, rec.passwordHash)) {
    throw new Error('Incorrect password for that Operator Name.');
  }
  setServerSessionToken(null);
  setLocalVaultSessionKey(usernameKey);
  return toPublicLocalProfile(rec);
}

// =========================================================================
// EXPRESS SERVER API HELPERS (NON-BLOB LOCAL / PREVIEW SERVER)
// =========================================================================

async function serverApiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (serverSessionToken) {
    headers.set('Authorization', `Bearer ${serverSessionToken}`);
  } else if (!headers.has('Authorization') && auth.currentUser) {
    try {
      const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2000, null);
      if (fbToken) headers.set('Authorization', `Bearer ${fbToken}`);
    } catch {
      // ignore
    }
  }

  let resp: Response;
  const controller = new AbortController();
  const abortTimer = window.setTimeout(() => controller.abort(), 8000);
  try {
    resp = await fetch(url, {
      ...init,
      headers,
      signal: controller.signal,
      credentials: 'same-origin',
    });
    window.clearTimeout(abortTimer);
  } catch {
    window.clearTimeout(abortTimer);
    const netErr = new Error('Server unreachable') as Error & { code?: string };
    netErr.code = 'network-unreachable';
    throw netErr;
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await resp.json()) as Record<string, unknown>;
  } catch {
    // non-JSON error body
  }
  if (!resp.ok) {
    const msg = typeof data.error === 'string' ? data.error : `Request failed (${resp.status})`;
    const err = new Error(msg) as Error & { code?: string; status?: number };
    err.status = resp.status;
    if (typeof data.code === 'string') err.code = data.code;
    throw err;
  }
  return data as T;
}

async function fetchAndBroadcastServerLeaderboard(): Promise<void> {
  if (serverLeaderboardListeners.size === 0) return;
  try {
    const res = await serverApiFetch<{ entries: LeaderboardEntry[] }>('/api/leaderboard');
    const entries = Array.isArray(res.entries) ? res.entries.filter((e) => e.bestScore > 0) : [];
    for (const cb of serverLeaderboardListeners) {
      cb(entries);
    }
  } catch {
    // If server isn't reachable, show standalone vault leaderboard instead
    const localEntries = buildLocalLeaderboardEntries();
    for (const cb of serverLeaderboardListeners) {
      cb(localEntries);
    }
  }
}

// =========================================================================
// OPERATOR NAME + PASSWORD (CLOUD FIREBASE -> SERVER -> STANDALONE VAULT)
// =========================================================================

function getFirebaseCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
    ? (err as { code: string }).code
    : '';
}

function isFirebaseFallbackError(code: string): boolean {
  return (
    code === 'auth/operation-not-allowed' ||
    code === 'auth/network-request-failed' ||
    code === 'auth/unauthorized-domain' ||
    code === 'auth/internal-error' ||
    code === 'auth/configuration-not-found'
  );
}

export async function signUpWithUsernamePassword(rawName: string, password: string): Promise<PlayerProfileData> {
  const check = validateOperatorName(rawName);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid Operator Name.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  if (password.length > 128) {
    throw new Error('Password must be 128 characters or fewer.');
  }

  // 1. Try Firebase Email/Password + Cloud Firestore (works even inside standalone blob tabs if enabled!)
  if (!firebasePasswordAuthUnavailable) {
    const syntheticEmail = `${check.usernameKey}@deadzone3d.local`;
    passwordAuthInFlight = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, password);
      setServerSessionToken(null);
      setLocalVaultSessionKey(null);
      try {
        await updateProfile(cred.user, { displayName: check.displayName }).catch(() => undefined);
        if (isFirestoreQuotaCooldownActive()) {
          throw { code: 'resource-exhausted', message: 'Quota exceeded.' };
        }
        return await claimUsernameAndCreateFirestoreProfile(cred.user, check.displayName, check.usernameKey);
      } catch (profileErr) {
        if (isFirestoreTransientError(profileErr)) {
          if (isFirestoreQuotaError(profileErr)) markFirestoreQuotaExceeded();
          const stats = createDefaultStats();
          const camos = createDefaultCamos();
          writeCloudMirror(cred.user.uid, {
            stats,
            camos,
            equippedTitle: null,
            equippedTitles: [],
            savedRuns: [],
            deletedSaveIds: [],
            ackedResetAtMs: 0,
            updatedAtMs: Date.now(),
          });
          void firebaseServerSyncFetch<FirebaseServerSyncResponse>('/api/firebase-sync/profile', {
            method: 'PUT',
            body: JSON.stringify({
              displayName: check.displayName,
              usernameKey: check.usernameKey,
              stats,
              camos,
              equippedTitle: null,
              equippedTitles: [],
              savedRuns: [],
              deletedSaveIds: [],
            }),
          });
          return {
            uid: cred.user.uid,
            displayName: check.displayName,
            usernameKey: check.usernameKey,
            stats,
            camos,
            equippedTitle: null,
            equippedTitles: [],
            savedRun: null,
            savedRuns: [],
          };
        }
        throw profileErr;
      }
    } catch (err) {
      const code = getFirebaseCode(err);
      if (code === 'auth/email-already-in-use' || code === 'username-taken') {
        throw { code: 'username-taken' };
      }
      if (isFirebaseFallbackError(code)) {
        firebasePasswordAuthUnavailable = true;
      } else {
        // Unexpected Firebase auth error (e.g. weak password)
        throw err;
      }
    } finally {
      passwordAuthInFlight = false;
    }
  }

  // 2. Try local Express backend only when running directly on the non-blob app server
  if (canUseLocalExpressBackend()) {
    try {
      const res = await serverApiFetch<{ token: string; profile: PlayerProfileData }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ displayName: check.displayName, password }),
      });
      setLocalVaultSessionKey(null);
      setServerSessionToken(res.token);
      return res.profile;
    } catch (err) {
      const code = getFirebaseCode(err);
      const status = typeof err === 'object' && err !== null && 'status' in err ? (err as { status?: number }).status : 0;
      if (code === 'username-taken' || (status && status >= 400 && status < 500)) {
        throw err;
      }
      // Network/proxy failure -> seamlessly fall through to Standalone Profile Vault
    }
  }

  // 3. Standalone Profile Vault (works 100% directly on full-screen blob tab, Google Sites, and school networks!)
  return registerInLocalVault(check.displayName, check.usernameKey, password);
}

export async function signInWithUsernamePassword(rawName: string, password: string): Promise<PlayerProfileData> {
  const check = validateOperatorName(rawName);
  if (!check.valid) {
    throw new Error(check.error || 'Enter your Operator Name.');
  }
  if (!password) {
    throw new Error('Enter your password.');
  }

  // 1. Try Firebase Email/Password + Cloud Firestore first (if available)
  if (!firebasePasswordAuthUnavailable) {
    const syntheticEmail = `${check.usernameKey}@deadzone3d.local`;
    passwordAuthInFlight = true;
    try {
      const cred = await signInWithEmailAndPassword(auth, syntheticEmail, password);
      setServerSessionToken(null);
      setLocalVaultSessionKey(null);
      const existingProfile = await loadUserProfile(cred.user.uid);
      if (existingProfile) {
        return existingProfile;
      }
      return await claimUsernameAndCreateFirestoreProfile(cred.user, check.displayName, check.usernameKey);
    } catch (err) {
      const code = getFirebaseCode(err);
      if (isFirebaseFallbackError(code)) {
        firebasePasswordAuthUnavailable = true;
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        // Check if account exists in Standalone Local Vault before rejecting
        const localVault = readLocalVault();
        if (localVault[check.usernameKey]) {
          return loginInLocalVault(check.usernameKey, password);
        }
        throw err;
      } else {
        throw err;
      }
    } finally {
      passwordAuthInFlight = false;
    }
  }

  // 2. Try local Express backend only when running directly on the non-blob app server
  if (canUseLocalExpressBackend()) {
    try {
      const res = await serverApiFetch<{ token: string; profile: PlayerProfileData }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ displayName: check.displayName, password }),
      });
      setLocalVaultSessionKey(null);
      setServerSessionToken(res.token);
      return res.profile;
    } catch (err) {
      const status = typeof err === 'object' && err !== null && 'status' in err ? (err as { status?: number }).status : 0;
      if (status && status >= 400 && status < 500) {
        const localVault = readLocalVault();
        if (localVault[check.usernameKey]) {
          return loginInLocalVault(check.usernameKey, password);
        }
        throw err;
      }
      // Network/proxy failure -> fall through to Standalone Profile Vault
    }
  }

  // 3. Standalone Profile Vault (works 100% directly on full-screen blob tab, Google Sites, and school networks!)
  return loginInLocalVault(check.usernameKey, password);
}

// =========================================================================
// GOOGLE SIGN-IN (FIREBASE AUTH + FIRESTORE)
// =========================================================================

async function claimUsernameAndCreateFirestoreProfile(
  user: User,
  displayName: string,
  usernameKey: string
): Promise<PlayerProfileData> {
  const buildFallbackCreatedProfile = (): PlayerProfileData => {
    const stats = createDefaultStats();
    const camos = createDefaultCamos();
    writeCloudMirror(user.uid, {
      stats,
      camos,
      equippedTitle: null,
      equippedTitles: [],
      savedRuns: [],
      deletedSaveIds: [],
      ackedResetAtMs: 0,
      updatedAtMs: Date.now(),
    });
    void firebaseServerSyncFetch<FirebaseServerSyncResponse>('/api/firebase-sync/profile', {
      method: 'PUT',
      body: JSON.stringify({
        displayName,
        usernameKey,
        stats,
        camos,
        equippedTitle: null,
        equippedTitles: [],
        savedRuns: [],
        deletedSaveIds: [],
      }),
    });
    return {
      uid: user.uid,
      displayName,
      usernameKey,
      stats,
      camos,
      equippedTitle: null,
      equippedTitles: [],
      savedRun: null,
      savedRuns: [],
    };
  };

  if (isFirestoreQuotaCooldownActive()) {
    return buildFallbackCreatedProfile();
  }

  const usernameRef = doc(db, 'usernames', usernameKey);
  try {
    const existing = await getDoc(usernameRef);
    if (existing.exists() && existing.data()?.uid !== user.uid) {
      throw { code: 'username-taken' };
    }
    if (!existing.exists()) {
      await setDoc(usernameRef, {
        uid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: unknown }).code === 'username-taken') {
      throw err;
    }
    if (isFirestoreTransientError(err)) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      return buildFallbackCreatedProfile();
    }
    handleFirestoreError(err, OperationType.WRITE, `usernames/${usernameKey}`);
  }

  const stats = createDefaultStats();
  const camos = createDefaultCamos();
  const profileRef = doc(db, 'profiles', user.uid);
  const leaderboardRef = doc(db, 'leaderboard', user.uid);

  try {
    await setDoc(profileRef, {
      uid: user.uid,
      displayName,
      usernameKey,
      stats,
      camos,
      savedRun: null,
      savedRuns: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isFirestoreTransientError(err)) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      return buildFallbackCreatedProfile();
    }
    handleFirestoreError(err, OperationType.CREATE, `profiles/${user.uid}`);
  }

  try {
    await setDoc(leaderboardRef, {
      uid: user.uid,
      displayName,
      usernameKey,
      bestScore: stats.bestScore,
      bestWave: stats.bestWave,
      bestKills: stats.bestKills,
      totalKills: stats.totalKills,
      gamesPlayed: stats.gamesPlayed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isFirestoreTransientError(err)) {
      if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
      return buildFallbackCreatedProfile();
    }
    handleFirestoreError(err, OperationType.CREATE, `leaderboard/${user.uid}`);
  }

  try {
    await updateProfile(user, { displayName });
  } catch {
    // Non-fatal
  }

  return {
    uid: user.uid,
    displayName,
    usernameKey,
    stats,
    camos,
    savedRun: null,
    savedRuns: [],
  };
}

export async function signInWithGoogle(): Promise<User> {
  setServerSessionToken(null);
  setLocalVaultSessionKey(null);
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function completeGoogleProfileSetup(user: User, rawName: string): Promise<PlayerProfileData> {
  const check = validateOperatorName(rawName);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid Operator Name.');
  }
  return claimUsernameAndCreateFirestoreProfile(user, check.displayName, check.usernameKey);
}

// =========================================================================
// PER-UID GAMEPLAY MIRROR & FIREBASE-AUTHENTICATED SERVER CLOUD BACKUP
// (Stores ONLY non-sensitive gameplay stats/camos/saves — never credentials)
// =========================================================================

interface CloudMirrorRecord {
  stats: PersistentStats;
  camos: PlayerCamosData;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  savedRuns: SavedRunSnapshot[];
  deletedSaveIds: string[];
  ackedResetAtMs?: number;
  updatedAtMs: number;
}

const CLOUD_MIRROR_PREFIX = 'deadzone3d_cloud_mirror_v1_';

function readCloudMirror(uid: string): CloudMirrorRecord | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${CLOUD_MIRROR_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudMirrorRecord>;
    if (!parsed || typeof parsed !== 'object') return null;
    const savedRuns = sanitizeSavedRunsList(parsed.savedRuns, null);
    const deletedSaveIds = Array.isArray(parsed.deletedSaveIds)
      ? parsed.deletedSaveIds.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(-50)
      : [];
    const equippedTitles = sanitizePlayerTitles(parsed.equippedTitles, parsed.equippedTitle);
    return {
      stats: sanitizeStats(parsed.stats),
      camos: sanitizeCamos(parsed.camos),
      equippedTitle: equippedTitles[0] ?? null,
      equippedTitles,
      savedRuns,
      deletedSaveIds,
      ackedResetAtMs: typeof parsed.ackedResetAtMs === 'number' ? parsed.ackedResetAtMs : 0,
      updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : 0,
    };
  } catch {
    return null;
  }
}

function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') return (Number.isFinite(value) ? value : 0) as unknown as T;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

function writeCloudMirror(uid: string, rec: CloudMirrorRecord): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  const equippedTitles = sanitizePlayerTitles(rec.equippedTitles, rec.equippedTitle);
  const cleanStats = sanitizeStats(rec.stats);
  const cleanCamos = sanitizeCamos(rec.camos);
  const cleanRuns = sanitizeSavedRunsList(rec.savedRuns, null);
  const deletedSaveIds = rec.deletedSaveIds.slice(-50);
  const ackedResetAtMs = typeof rec.ackedResetAtMs === 'number' ? rec.ackedResetAtMs : 0;
  const updatedAtMs = rec.updatedAtMs || Date.now();

  const tryCounts = [cleanRuns.length, Math.min(cleanRuns.length, 5), Math.min(cleanRuns.length, 2), Math.min(cleanRuns.length, 1), 0];
  for (const count of tryCounts) {
    try {
      window.localStorage.setItem(
        `${CLOUD_MIRROR_PREFIX}${uid}`,
        JSON.stringify({
          stats: cleanStats,
          camos: cleanCamos,
          equippedTitle: equippedTitles[0] ?? null,
          equippedTitles,
          savedRuns: cleanRuns.slice(0, count),
          deletedSaveIds,
          ackedResetAtMs,
          updatedAtMs,
        })
      );
      return true;
    } catch {
      // Retry with fewer cached runs if storage quota is tight
    }
  }
  return false;
}

function mergeCamosData(base: PlayerCamosData, incoming: PlayerCamosData): PlayerCamosData {
  const cleanBase = sanitizeCamos(base);
  const cleanInc = sanitizeCamos(incoming);
  const unlocked = { ...cleanBase.unlocked };
  for (const cid of CAMO_ORDER) {
    if (cleanInc.unlocked[cid]) unlocked[cid] = true;
  }
  unlocked.default = true;
  return sanitizeCamos({ unlocked, equipped: cleanInc.equipped });
}

interface FirebaseServerSyncResponse {
  found?: boolean;
  ok?: boolean;
  uid?: string;
  displayName?: string;
  usernameKey?: string;
  stats?: PersistentStats;
  camos?: PlayerCamosData;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  savedRun?: SavedRunSnapshot | null;
  savedRuns?: SavedRunSnapshot[];
  deletedSaveIds?: string[];
  updatedAtMs?: number;
}

async function loadUserProfileFromFallback(uid: string): Promise<PlayerProfileData> {
  const [serverRes] = await Promise.allSettled([
    firebaseServerSyncFetch<FirebaseServerSyncResponse>('/api/firebase-sync/profile', { method: 'GET' }),
  ]);
  const srv = serverRes.status === 'fulfilled' && serverRes.value?.found ? serverRes.value : null;
  const mirror = readCloudMirror(uid);
  const deletedIds = new Set<string>(mirror?.deletedSaveIds ?? []);

  let stats = createDefaultStats();
  let camos = createDefaultCamos();
  let equippedTitles: PlayerTitleId[] = [];
  const collectedRuns: SavedRunSnapshot[] = [];

  if (srv) {
    if (srv.stats) stats = mergeStats(stats, sanitizeStats(srv.stats));
    if (srv.camos) camos = mergeCamosData(camos, sanitizeCamos(srv.camos));
    if (srv.equippedTitles?.length || srv.equippedTitle) {
      equippedTitles = sanitizePlayerTitles(srv.equippedTitles, srv.equippedTitle);
    }
    if (Array.isArray(srv.deletedSaveIds)) {
      for (const id of srv.deletedSaveIds) deletedIds.add(id);
    }
    collectedRuns.push(...sanitizeSavedRunsList(srv.savedRuns, srv.savedRun));
  }

  if (mirror) {
    stats = mergeStats(stats, mirror.stats);
    camos = mergeCamosData(camos, mirror.camos);
    if (equippedTitles.length === 0 && (mirror.equippedTitles?.length || mirror.equippedTitle)) {
      equippedTitles = sanitizePlayerTitles(mirror.equippedTitles, mirror.equippedTitle);
    }
    collectedRuns.push(...mirror.savedRuns);
  }

  const equippedTitle: PlayerTitleId | null = equippedTitles[0] ?? null;
  const mergedRuns = sanitizeSavedRunsList(collectedRuns)
    .filter((r) => !deletedIds.has(r.id))
    .slice(0, MAX_SAVED_RUNS);
  const latestRun = mergedRuns[0] ?? null;

  const { displayName, usernameKey } = deriveFallbackIdentityFromAuth({
    serverDisplayName: srv?.displayName,
    serverUsernameKey: srv?.usernameKey,
    authDisplayName: auth.currentUser?.displayName,
    authEmail: auth.currentUser?.email,
  });

  writeCloudMirror(uid, {
    stats,
    camos,
    equippedTitle,
    equippedTitles,
    savedRuns: mergedRuns,
    deletedSaveIds: Array.from(deletedIds),
    ackedResetAtMs: mirror?.ackedResetAtMs ?? 0,
    updatedAtMs: Date.now(),
  });

  return {
    uid,
    displayName,
    usernameKey,
    stats,
    camos,
    equippedTitle,
    equippedTitles,
    savedRun: latestRun,
    savedRuns: mergedRuns,
  };
}

async function firebaseServerSyncFetch<T>(url: string, init: RequestInit = {}): Promise<T | null> {
  if (!canUseLocalExpressBackend() || !auth.currentUser) return null;
  const controller = new AbortController();
  const abortTimer = window.setTimeout(() => controller.abort(), 2500);
  try {
    const idToken = await withTimeout(auth.currentUser.getIdToken(), 1200, null);
    if (!idToken) return null;
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${idToken}`);
    if (!headers.has('Content-Type') && init.body) {
      headers.set('Content-Type', 'application/json');
    }
    const resp = await fetch(url, {
      ...init,
      headers,
      signal: controller.signal,
      credentials: 'same-origin',
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(abortTimer);
  }
}

export async function loadUserProfile(uid: string): Promise<PlayerProfileData | null> {
  if (isFirestoreQuotaCooldownActive()) {
    return loadUserProfileFromFallback(uid);
  }

  const ref = doc(db, 'profiles', uid);
  let data: Record<string, unknown>;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    data = snap.data() as Record<string, unknown>;
  } catch (err) {
    if (isFirestoreTransientError(err)) {
      if (isFirestoreQuotaError(err)) {
        markFirestoreQuotaExceeded();
      }
      return loadUserProfileFromFallback(uid);
    }
    handleFirestoreError(err, OperationType.GET, `profiles/${uid}`);
  }

  let stats = sanitizeStats(data.stats as Partial<PersistentStats>);
  let camos = sanitizeCamos(data.camos as Partial<PlayerCamosData>);
  let equippedTitles = sanitizePlayerTitles(data.equippedTitles, data.equippedTitle);
  const parentRuns = sanitizeSavedRunsList(
    data.savedRuns,
    data.savedRun as SavedRunSnapshot | null | undefined
  );

  // Load supplementary sources in parallel (Firestore subcollections, leaderboard reset marker, server backup, local mirror)
  const [progressRes, savesRes, serverRes, leaderboardRes] = await Promise.allSettled([
    getDoc(doc(db, 'profiles', uid, 'progress', 'current')),
    getDocs(query(collection(db, 'profiles', uid, 'saves'), where('uid', '==', uid), limit(MAX_SAVED_RUNS))),
    firebaseServerSyncFetch<FirebaseServerSyncResponse>('/api/firebase-sync/profile', { method: 'GET' }),
    getDoc(doc(db, 'leaderboard', uid)),
  ]);

  const mirror = readCloudMirror(uid);
  const deletedIds = new Set<string>(mirror?.deletedSaveIds ?? []);
  const collectedRuns: SavedRunSnapshot[] = [];

  if (progressRes.status === 'fulfilled' && progressRes.value.exists()) {
    const pd = progressRes.value.data();
    stats = mergeStats(stats, sanitizeStats(pd.stats as Partial<PersistentStats>));
    camos = mergeCamosData(camos, sanitizeCamos(pd.camos as Partial<PlayerCamosData>));
    if (
      Object.prototype.hasOwnProperty.call(pd, 'equippedTitles') ||
      Object.prototype.hasOwnProperty.call(pd, 'equippedTitle')
    ) {
      equippedTitles = sanitizePlayerTitles(pd.equippedTitles, pd.equippedTitle);
    }
  }

  if (savesRes.status === 'fulfilled') {
    savesRes.value.forEach((slotDoc) => {
      const sd = slotDoc.data();
      const clean = sanitizeSavedRun((sd.snapshot || sd) as SavedRunSnapshot | null | undefined);
      if (clean) collectedRuns.push(clean);
    });
  }

  if (serverRes.status === 'fulfilled' && serverRes.value && serverRes.value.found) {
    const srv = serverRes.value;
    if (srv.stats) stats = mergeStats(stats, sanitizeStats(srv.stats));
    if (srv.camos) camos = mergeCamosData(camos, sanitizeCamos(srv.camos));
    if (equippedTitles.length === 0 && (srv.equippedTitles?.length || srv.equippedTitle)) {
      equippedTitles = sanitizePlayerTitles(srv.equippedTitles, srv.equippedTitle);
    }
    if (Array.isArray(srv.deletedSaveIds)) {
      for (const id of srv.deletedSaveIds) deletedIds.add(id);
    }
    collectedRuns.push(...sanitizeSavedRunsList(srv.savedRuns, srv.savedRun));
  }

  if (mirror) {
    stats = mergeStats(stats, mirror.stats);
    camos = mergeCamosData(camos, mirror.camos);
    if (equippedTitles.length === 0 && (mirror.equippedTitles?.length || mirror.equippedTitle)) {
      equippedTitles = sanitizePlayerTitles(mirror.equippedTitles, mirror.equippedTitle);
    }
    collectedRuns.push(...mirror.savedRuns);
  }
  const equippedTitle: PlayerTitleId | null = equippedTitles[0] ?? null;

  let ackedResetAtMs = mirror?.ackedResetAtMs ?? 0;
  let pendingLeaderboardReset = false;
  if (leaderboardRes.status === 'fulfilled' && leaderboardRes.value.exists()) {
    const lbData = leaderboardRes.value.data();
    const lbResetAtMs = lbData.resetAt instanceof Timestamp ? lbData.resetAt.toMillis() : 0;
    const lbBestScore = clampInt(lbData.bestScore, 0, 1000000000, 0);
    if (lbResetAtMs > ackedResetAtMs && lbBestScore === 0) {
      pendingLeaderboardReset = true;
      ackedResetAtMs = lbResetAtMs;
      stats = {
        ...stats,
        bestScore: 0,
        bestWave: 1,
        bestKills: 0,
      };
    }
  }

  collectedRuns.push(...parentRuns);
  const mergedRuns = sanitizeSavedRunsList(collectedRuns).filter((r) => !deletedIds.has(r.id)).slice(0, MAX_SAVED_RUNS);
  const latestRun = mergedRuns[0] ?? null;

  writeCloudMirror(uid, {
    stats,
    camos,
    equippedTitle,
    equippedTitles,
    savedRuns: mergedRuns,
    deletedSaveIds: Array.from(deletedIds),
    ackedResetAtMs,
    updatedAtMs: Date.now(),
  });

  if (pendingLeaderboardReset) {
    void Promise.allSettled([
      updateDoc(ref, { stats, updatedAt: serverTimestamp() }),
      updateDoc(doc(db, 'profiles', uid, 'progress', 'current'), { stats, updatedAt: serverTimestamp() }),
      firebaseServerSyncFetch<FirebaseServerSyncResponse>('/api/firebase-sync/profile', {
        method: 'PUT',
        body: JSON.stringify({
          displayName: sanitizeDisplayName(String(data.displayName || 'OPERATOR')) || 'OPERATOR',
          usernameKey: normalizeUsernameKey(String(data.usernameKey || 'operator')) || 'operator',
          stats,
          camos,
          equippedTitle,
          equippedTitles,
          resetBestStats: true,
        }),
      }),
    ]);
  }

  const cleanDisplayName = sanitizeDisplayName(String(data.displayName || 'OPERATOR')) || 'OPERATOR';
  const cleanUsernameKey = normalizeUsernameKey(String(data.usernameKey || 'operator')) || 'operator';

  // Best-effort backfill of username reservation if this legacy account lacks one
  if (auth.currentUser && auth.currentUser.uid === uid && cleanUsernameKey.length >= 3) {
    void (async () => {
      try {
        const uRef = doc(db, 'usernames', cleanUsernameKey);
        const uSnap = await getDoc(uRef);
        if (!uSnap.exists()) {
          await setDoc(uRef, {
            uid,
            displayName: cleanDisplayName,
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal
      }
    })();
  }

  return {
    uid,
    displayName: cleanDisplayName,
    usernameKey: cleanUsernameKey,
    stats,
    camos,
    equippedTitle,
    equippedTitles,
    savedRun: latestRun,
    savedRuns: mergedRuns,
  };
}

// =========================================================================
// UNIFIED PROGRESS SYNC, SAVED RUNS & LEADERBOARD
// =========================================================================

export function upsertLeaderboardEntry(
  entries: LeaderboardEntry[],
  profile: PlayerProfileData
): LeaderboardEntry[] {
  const bestScore = clampInt(profile.stats.bestScore, 0, 1000000000, 0);
  if (bestScore <= 0) {
    return entries
      .filter((entry) => entry.uid !== profile.uid && entry.bestScore > 0)
      .sort((a, b) => b.bestScore - a.bestScore || b.bestWave - a.bestWave || b.bestKills - a.bestKills)
      .slice(0, 50);
  }
  const equippedTitles = sanitizePlayerTitles(profile.equippedTitles, profile.equippedTitle);
  const nextEntry: LeaderboardEntry = {
    uid: profile.uid,
    displayName: profile.displayName,
    usernameKey: profile.usernameKey,
    equippedTitle: equippedTitles[0] ?? null,
    equippedTitles,
    bestScore,
    bestWave: clampInt(profile.stats.bestWave, 1, 10000, 1),
    bestKills: clampInt(profile.stats.bestKills, 0, 10000000, 0),
    totalKills: clampInt(profile.stats.totalKills, 0, 100000000, 0),
    gamesPlayed: clampInt(profile.stats.gamesPlayed, 0, 1000000, 0),
    updatedAtMs: Date.now(),
  };
  let found = false;
  const merged = entries
    .filter((entry) => entry.bestScore > 0)
    .map((entry) => {
      if (entry.uid !== profile.uid) return entry;
      found = true;
      return {
        ...entry,
        displayName: nextEntry.displayName,
        usernameKey: nextEntry.usernameKey,
        equippedTitle: nextEntry.equippedTitle,
        equippedTitles: nextEntry.equippedTitles,
        bestScore: Math.max(entry.bestScore, nextEntry.bestScore),
        bestWave: Math.max(entry.bestWave, nextEntry.bestWave),
        bestKills: Math.max(entry.bestKills, nextEntry.bestKills),
        totalKills: Math.max(entry.totalKills, nextEntry.totalKills),
        gamesPlayed: Math.max(entry.gamesPlayed, nextEntry.gamesPlayed),
        updatedAtMs: Math.max(entry.updatedAtMs, nextEntry.updatedAtMs),
      };
    });
  if (!found) {
    merged.push(nextEntry);
  }
  return merged
    .sort((a, b) => b.bestScore - a.bestScore || b.bestWave - a.bestWave || b.bestKills - a.bestKills)
    .slice(0, 50);
}

export async function syncProfileAndLeaderboard(
  profile: PlayerProfileData,
  nextStats: PersistentStats,
  nextCamos: PlayerCamosData,
  savedRunUpsert?: SavedRunSnapshot | null,
  options?: {
    resetBestStats?: boolean;
    skipLeaderboardSync?: boolean;
    equippedTitle?: PlayerTitleId | null;
    equippedTitles?: PlayerTitleId[];
  }
): Promise<PlayerProfileData> {
  const resetBestStats = Boolean(options?.resetBestStats);
  const isCoopSync = Boolean(options?.skipLeaderboardSync || savedRunUpsert?.mode === 'coop');
  const baseProfileStats = resetBestStats
    ? { ...sanitizeStats(profile.stats), bestScore: 0, bestWave: 1, bestKills: 0 }
    : profile.stats;
  const incomingStats = isCoopSync && !resetBestStats
    ? {
        ...nextStats,
        bestScore: sanitizeStats(profile.stats).bestScore,
        bestWave: sanitizeStats(profile.stats).bestWave,
        bestKills: sanitizeStats(profile.stats).bestKills,
      }
    : nextStats;
  const stats = mergeStats(baseProfileStats, incomingStats);
  if (resetBestStats) {
    stats.bestScore = 0;
    stats.bestWave = 1;
    stats.bestKills = 0;
  } else if (isCoopSync) {
    stats.bestScore = sanitizeStats(profile.stats).bestScore;
    stats.bestWave = sanitizeStats(profile.stats).bestWave;
    stats.bestKills = sanitizeStats(profile.stats).bestKills;
  }
  const camos = sanitizeCamos(nextCamos);
  const hasExplicitTitles =
    options !== undefined && Object.prototype.hasOwnProperty.call(options, 'equippedTitles');
  const hasExplicitTitle =
    options !== undefined && Object.prototype.hasOwnProperty.call(options, 'equippedTitle');
  const equippedTitles: PlayerTitleId[] = hasExplicitTitles
    ? sanitizePlayerTitles(options?.equippedTitles)
    : hasExplicitTitle
      ? sanitizePlayerTitles(undefined, options?.equippedTitle)
      : sanitizePlayerTitles(profile.equippedTitles, profile.equippedTitle);
  const equippedTitle: PlayerTitleId | null = equippedTitles[0] ?? null;
  const baseRuns = sanitizeSavedRunsList(profile.savedRuns, profile.savedRun);
  const hasSavedRunUpsert = Boolean(savedRunUpsert);
  const savedRuns = savedRunUpsert ? upsertSavedRunInList(baseRuns, savedRunUpsert) : baseRuns;
  const savedRun = savedRuns[0] ?? null;

  // Standalone Profile Vault sync (bypass if on mobile and authenticated with Firebase Cloud)
  if (localVaultSessionKey && !(isMobileMode() && auth.currentUser)) {
    const vault = readLocalVault();
    const existingRec = vault[localVaultSessionKey];
    const now = Date.now();
    const preservedStats =
      isCoopSync && !resetBestStats && existingRec
        ? {
            ...stats,
            bestScore: sanitizeStats(existingRec.stats).bestScore,
            bestWave: sanitizeStats(existingRec.stats).bestWave,
            bestKills: sanitizeStats(existingRec.stats).bestKills,
          }
        : stats;
    const rec: StoredLocalProfile = existingRec
      ? {
          ...existingRec,
          stats: preservedStats,
          camos,
          equippedTitle,
          equippedTitles,
          savedRuns: hasSavedRunUpsert ? savedRuns : existingRec.savedRuns,
          savedRun: hasSavedRunUpsert ? savedRun : existingRec.savedRun,
          updatedAtMs: now,
        }
      : {
          uid: profile.uid,
          displayName: profile.displayName,
          usernameKey: profile.usernameKey,
          passwordSalt: generateSaltHex(),
          passwordHash: generateSaltHex(),
          hashAlg: 'sha256-fallback',
          stats: preservedStats,
          camos,
          equippedTitle,
          equippedTitles,
          savedRun: hasSavedRunUpsert ? savedRun : profile.savedRun,
          savedRuns: hasSavedRunUpsert ? savedRuns : baseRuns,
          createdAtMs: now,
          updatedAtMs: now,
        };
    vault[localVaultSessionKey] = rec;
    writeLocalVault(vault);
    if (!isCoopSync || resetBestStats) {
      broadcastLocalLeaderboard();
    }
    lastSaveStorageMode = 'local-vault';
    return toPublicLocalProfile(rec);
  }

  // Express server sync
  if (serverSessionToken) {
    const mirrorSaved = writeCloudMirror(profile.uid, {
      stats,
      camos,
      equippedTitle,
      equippedTitles,
      savedRuns,
      deletedSaveIds: [],
      updatedAtMs: Date.now(),
    });
    const body: Record<string, unknown> = { stats, camos, equippedTitle, equippedTitles, resetBestStats };
    if (hasSavedRunUpsert) {
      body.savedRun = savedRun;
      body.savedRuns = savedRuns;
    }
    try {
      const res = await serverApiFetch<{ profile: PlayerProfileData }>('/api/profile/progress', {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      if (!isCoopSync || resetBestStats) {
        void fetchAndBroadcastServerLeaderboard();
      }
      const normalizedRuns = sanitizeSavedRunsList(res.profile.savedRuns, res.profile.savedRun);
      const resolvedTitles = sanitizePlayerTitles(
        res.profile.equippedTitles ?? equippedTitles,
        res.profile.equippedTitle ?? equippedTitle
      );
      lastSaveStorageMode = 'cloud';
      return {
        ...res.profile,
        equippedTitle: resolvedTitles[0] ?? null,
        equippedTitles: resolvedTitles,
        savedRuns: normalizedRuns,
        savedRun: normalizedRuns[0] ?? null,
      };
    } catch (err) {
      const errCode = getFirebaseCode(err);
      if (mirrorSaved && (errCode === 'network-unreachable' || !errCode)) {
        lastSaveStorageMode = 'local-fallback';
        return {
          ...profile,
          stats,
          camos,
          equippedTitle,
          equippedTitles,
          savedRuns,
          savedRun,
        };
      }
      throw err;
    }
  }

  // Cloud Firestore sync — require active Firebase Auth session matching this profile
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) {
    throw new Error('Session expired — please sign out and sign back in to save.');
  }

  const profileRef = doc(db, 'profiles', profile.uid);
  const leaderboardRef = doc(db, 'leaderboard', profile.uid);
  const cleanDisplayName = sanitizeDisplayName(profile.displayName) || 'OPERATOR';
  const cleanUsernameKey = normalizeUsernameKey(profile.usernameKey || cleanDisplayName) || 'operator';
  const cleanUpsert = savedRunUpsert ? sanitizeSavedRun(savedRunUpsert) : null;
  const existingMirror = readCloudMirror(profile.uid);
  const deletedIds = new Set<string>(existingMirror?.deletedSaveIds ?? []);
  if (cleanUpsert) {
    deletedIds.delete(cleanUpsert.id);
  }

  // Check if an admin reset this user's leaderboard score since last ack (bounded timeout so it never hangs)
  let ackedResetAtMs = existingMirror?.ackedResetAtMs ?? 0;
  let forceClearFromAdminReset = resetBestStats;
  let existingLeaderboardSnapData: Record<string, unknown> | null = null;
  if (!isCoopSync || resetBestStats) {
    try {
      const preLbSnap = await withTimeout(getDoc(leaderboardRef), 900, null);
      if (preLbSnap && preLbSnap.exists()) {
        const lbData = preLbSnap.data() as Record<string, unknown>;
        existingLeaderboardSnapData = lbData;
        const lbResetAtMs = lbData.resetAt instanceof Timestamp ? lbData.resetAt.toMillis() : 0;
        const lbBestScore = clampInt(lbData.bestScore, 0, 1000000000, 0);
        if (resetBestStats) {
          ackedResetAtMs = Math.max(Date.now(), lbResetAtMs, ackedResetAtMs);
        } else if (lbResetAtMs > ackedResetAtMs && lbBestScore === 0) {
          forceClearFromAdminReset = true;
          ackedResetAtMs = lbResetAtMs;
        }
      } else if (resetBestStats) {
        ackedResetAtMs = Math.max(Date.now(), ackedResetAtMs);
      }
    } catch {
      if (resetBestStats) ackedResetAtMs = Math.max(Date.now(), ackedResetAtMs);
    }
  }

  const mirrorStatsBase =
    forceClearFromAdminReset && existingMirror
      ? { ...sanitizeStats(existingMirror.stats), bestScore: 0, bestWave: 1, bestKills: 0 }
      : existingMirror?.stats;
  let finalStats = mirrorStatsBase ? mergeStats(mirrorStatsBase, stats) : stats;
  if (forceClearFromAdminReset) {
    finalStats = { ...finalStats, bestScore: 0, bestWave: 1, bestKills: 0 };
  }
  let finalCamos = existingMirror ? mergeCamosData(existingMirror.camos, camos) : camos;
  let finalSavedRuns = sanitizeSavedRunsList(
    cleanUpsert
      ? [cleanUpsert, ...baseRuns, ...(existingMirror?.savedRuns ?? [])]
      : [...baseRuns, ...(existingMirror?.savedRuns ?? [])]
  )
    .filter((r) => !deletedIds.has(r.id))
    .slice(0, MAX_SAVED_RUNS);
  let finalSavedRun = finalSavedRuns[0] ?? null;

  // 0. Write local gameplay mirror IMMEDIATELY so progress is safely persisted even if cloud is slow/offline
  let mirrorSavedOk = writeCloudMirror(profile.uid, {
    stats: finalStats,
    camos: finalCamos,
    equippedTitle,
    equippedTitles,
    savedRuns: finalSavedRuns,
    deletedSaveIds: Array.from(deletedIds),
    ackedResetAtMs,
    updatedAtMs: Date.now(),
  });

  // If Firestore is in quota cooldown, persist directly via Express server backup + Firestore REST leaderboard + local mirror
  if (isFirestoreQuotaCooldownActive()) {
    const serverRes = await firebaseServerSyncFetch<FirebaseServerSyncResponse>('/api/firebase-sync/profile', {
      method: 'PUT',
      body: JSON.stringify({
        displayName: cleanDisplayName,
        usernameKey: cleanUsernameKey,
        stats: finalStats,
        camos: finalCamos,
        equippedTitle,
        equippedTitles,
        savedRuns: finalSavedRuns,
        savedRunUpsert: cleanUpsert,
        deletedSaveIds: Array.from(deletedIds),
        resetBestStats: forceClearFromAdminReset,
      }),
    });
    if (!forceClearFromAdminReset && finalStats.bestScore > 0 && auth.currentUser) {
      try {
        const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2500, null);
        if (fbToken) {
          void upsertLeaderboardEntryViaFirestoreRest(fbToken, {
            uid: profile.uid,
            displayName: cleanDisplayName,
            usernameKey: cleanUsernameKey,
            equippedTitle,
            equippedTitles,
            bestScore: finalStats.bestScore,
            bestWave: finalStats.bestWave,
            bestKills: finalStats.bestKills,
            totalKills: finalStats.totalKills,
            gamesPlayed: finalStats.gamesPlayed,
          });
        }
      } catch {
        // Best-effort REST leaderboard sync
      }
    }
    lastSaveStorageMode = serverRes?.ok ? 'cloud' : 'local-fallback';
    return {
      ...profile,
      displayName: cleanDisplayName,
      usernameKey: cleanUsernameKey,
      stats: finalStats,
      camos: finalCamos,
      equippedTitle,
      equippedTitles,
      savedRun: finalSavedRun,
      savedRuns: finalSavedRuns,
    };
  }

  // 1-3. Run Firestore subcollections, parent profile doc, and server backup concurrently with strict timeouts
  const CLOUD_WRITE_TIMEOUT_MS = 4500;
  let subcollectionSavedOk = false;
  let subcollectionErr: unknown = null;
  let parentSavedOk = false;
  let profileErr: unknown = null;
  let serverSavedOk = false;

  const runSubcollectionSave = async () => {
    const progressRef = doc(db, 'profiles', profile.uid, 'progress', 'current');
    const progressWrite = withRejectTimeout(
      setDoc(
        progressRef,
        stripUndefinedDeep({
          uid: profile.uid,
          stats: finalStats,
          camos: finalCamos,
          equippedTitle,
          equippedTitles,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      ),
      CLOUD_WRITE_TIMEOUT_MS,
      'Cloud progress subcollection save'
    );

    let saveSlotWrite: Promise<unknown> = Promise.resolve();
    if (cleanUpsert) {
      const saveSlotRef = doc(db, 'profiles', profile.uid, 'saves', cleanUpsert.id);
      saveSlotWrite = withRejectTimeout(
        setDoc(
          saveSlotRef,
          stripUndefinedDeep({
            uid: profile.uid,
            saveId: cleanUpsert.id,
            wave: cleanUpsert.wave,
            mapStage: cleanUpsert.mapStage,
            mode: cleanUpsert.mode,
            score: cleanUpsert.score,
            savedAt: cleanUpsert.savedAt,
            snapshot: cleanUpsert,
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        ),
        CLOUD_WRITE_TIMEOUT_MS,
        'Cloud save slot subcollection save'
      );
    }

    const [progRes, slotRes] = await Promise.allSettled([progressWrite, saveSlotWrite]);
    if (cleanUpsert ? slotRes.status === 'fulfilled' : progRes.status === 'fulfilled') {
      subcollectionSavedOk = true;
    }
    if (progRes.status === 'rejected' && slotRes.status === 'rejected') {
      throw progRes.reason || slotRes.reason;
    }
  };

  const subcollectionTask = (async () => {
    try {
      await runSubcollectionSave();
    } catch (err) {
      subcollectionErr = err;
      console.warn('Firestore subcollection sync fell back:', err);
    }
  })();

  const parentProfileTask = (async () => {
    const deadlineMs = Date.now() + 5000;
    const remMs = () => Math.max(800, deadlineMs - Date.now());
    const profilePatch: Record<string, unknown> = stripUndefinedDeep({
      stats: finalStats,
      camos: finalCamos,
      equippedTitle,
      equippedTitles,
      updatedAt: serverTimestamp(),
    });
    if (hasSavedRunUpsert) {
      profilePatch.savedRun = stripUndefinedDeep(finalSavedRun);
      profilePatch.savedRuns = stripUndefinedDeep(finalSavedRuns);
    }

    try {
      const profSnap = await withRejectTimeout(getDoc(profileRef), 3000, 'Cloud profile read');
      if (profSnap.exists()) {
        const cloudData = profSnap.data();
        const cloudStatsBase = forceClearFromAdminReset
          ? { ...sanitizeStats(cloudData.stats as Partial<PersistentStats>), bestScore: 0, bestWave: 1, bestKills: 0 }
          : sanitizeStats(cloudData.stats as Partial<PersistentStats>);
        finalStats = mergeStats(cloudStatsBase, finalStats);
        if (forceClearFromAdminReset) {
          finalStats = { ...finalStats, bestScore: 0, bestWave: 1, bestKills: 0 };
        } else if (isCoopSync) {
          finalStats = {
            ...finalStats,
            bestScore: cloudStatsBase.bestScore,
            bestWave: cloudStatsBase.bestWave,
            bestKills: cloudStatsBase.bestKills,
          };
        }
        const cloudCamos = sanitizeCamos(cloudData.camos as Partial<PlayerCamosData>);
        finalCamos = mergeCamosData(cloudCamos, finalCamos);

        const cloudRuns = sanitizeSavedRunsList(
          cloudData.savedRuns,
          cloudData.savedRun as SavedRunSnapshot | null | undefined
        );
        const combinedRuns = sanitizeSavedRunsList(
          cleanUpsert ? [cleanUpsert, ...finalSavedRuns, ...cloudRuns] : [...finalSavedRuns, ...cloudRuns]
        )
          .filter((r) => !deletedIds.has(r.id))
          .slice(0, MAX_SAVED_RUNS);
        finalSavedRuns = combinedRuns;
        finalSavedRun = finalSavedRuns[0] ?? null;

        const hasValidCreatedAt = cloudData.createdAt instanceof Timestamp;
        const fullRepairedDoc = stripUndefinedDeep({
          uid: profile.uid,
          displayName: cleanDisplayName,
          usernameKey: cleanUsernameKey,
          stats: finalStats,
          camos: finalCamos,
          equippedTitle,
          equippedTitles,
          savedRun: finalSavedRun,
          savedRuns: finalSavedRuns,
          createdAt: hasValidCreatedAt ? cloudData.createdAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const activePatch: Record<string, unknown> = stripUndefinedDeep({
          stats: finalStats,
          camos: finalCamos,
          equippedTitle,
          equippedTitles,
          updatedAt: serverTimestamp(),
        });
        if (hasSavedRunUpsert || 'savedRun' in cloudData || 'savedRuns' in cloudData) {
          activePatch.savedRun = stripUndefinedDeep(finalSavedRun);
          activePatch.savedRuns = stripUndefinedDeep(finalSavedRuns);
        }
        try {
          await withRejectTimeout(updateDoc(profileRef, activePatch), remMs(), 'Cloud profile update');
          parentSavedOk = true;
        } catch (updErr) {
          if (Date.now() < deadlineMs - 500) {
            await withRejectTimeout(setDoc(profileRef, fullRepairedDoc), remMs(), 'Cloud profile write');
            parentSavedOk = true;
          } else {
            throw updErr;
          }
        }
      } else {
        await withRejectTimeout(
          setDoc(
            profileRef,
            stripUndefinedDeep({
              uid: profile.uid,
              displayName: cleanDisplayName,
              usernameKey: cleanUsernameKey,
              stats: finalStats,
              camos: finalCamos,
              equippedTitle,
              equippedTitles,
              savedRun: finalSavedRun,
              savedRuns: finalSavedRuns,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          ),
          remMs(),
          'Cloud profile create'
        );
        parentSavedOk = true;
      }
    } catch (err) {
      // Direct update fallback: only run within remaining deadline so parent sync never overshoots save budget
      const remaining = deadlineMs - Date.now();
      if (remaining > 600) {
        try {
          await withRejectTimeout(
            updateDoc(profileRef, profilePatch),
            Math.min(2200, remaining),
            'Cloud profile direct fallback update'
          );
          parentSavedOk = true;
          profileErr = null;
        } catch (directErr) {
          profileErr = err;
          console.warn('Firestore parent profile sync skipped:', directErr);
        }
      } else {
        profileErr = err;
        console.warn('Firestore parent profile sync timed out:', err);
      }
    }
  })();

  const serverBackupTask = (async () => {
    const serverRes = await firebaseServerSyncFetch<FirebaseServerSyncResponse>('/api/firebase-sync/profile', {
      method: 'PUT',
      body: JSON.stringify({
        displayName: cleanDisplayName,
        usernameKey: cleanUsernameKey,
        stats: finalStats,
        camos: finalCamos,
        equippedTitle,
        equippedTitles,
        savedRuns: finalSavedRuns,
        savedRunUpsert: cleanUpsert,
        deletedSaveIds: Array.from(deletedIds),
        resetBestStats: forceClearFromAdminReset,
      }),
    });
    if (serverRes && serverRes.ok) {
      serverSavedOk = true;
      if (serverRes.stats) {
        const srvStats = forceClearFromAdminReset
          ? { ...sanitizeStats(serverRes.stats), bestScore: 0, bestWave: 1, bestKills: 0 }
          : sanitizeStats(serverRes.stats);
        finalStats = mergeStats(finalStats, srvStats);
        if (forceClearFromAdminReset) {
          finalStats = { ...finalStats, bestScore: 0, bestWave: 1, bestKills: 0 };
        }
      }
      if (serverRes.camos) finalCamos = mergeCamosData(finalCamos, sanitizeCamos(serverRes.camos));
      if (Array.isArray(serverRes.savedRuns)) {
        finalSavedRuns = sanitizeSavedRunsList(serverRes.savedRuns, serverRes.savedRun);
        finalSavedRun = finalSavedRuns[0] ?? null;
      }
    }
  })();

  // Wait for fast subcollection save + server backup first; if subcollection already persisted the save slot,
  // cap extra wait on the heavy parent profile document so Co-op Host saves never stall on large parent docs.
  await Promise.all([
    withTimeout(subcollectionTask, 5000, undefined),
    withTimeout(serverBackupTask, 1800, undefined),
  ]);
  await withTimeout(parentProfileTask, subcollectionSavedOk || serverSavedOk ? 1200 : 5200, undefined);

  if (!subcollectionSavedOk && parentSavedOk) {
    // Retry secondary subcollection mirror in background so save UI never stalls
    void runSubcollectionSave().catch(() => undefined);
  }

  // 4. Refresh per-UID local mirror with any merged cloud/server data
  mirrorSavedOk =
    writeCloudMirror(profile.uid, {
      stats: finalStats,
      camos: finalCamos,
      equippedTitle,
      equippedTitles,
      savedRuns: finalSavedRuns,
      deletedSaveIds: Array.from(deletedIds),
      ackedResetAtMs,
      updatedAtMs: Date.now(),
    }) || mirrorSavedOk;

  // 5. Public leaderboard sync (Solo bests only — never sync Co-op matches to Solo leaderboard)
  if (!isCoopSync || forceClearFromAdminReset) void (async () => {
    try {
      const lbSnap = existingLeaderboardSnapData ? null : await withTimeout(getDoc(leaderboardRef), 2000, null);
      const lbExists = existingLeaderboardSnapData !== null || Boolean(lbSnap?.exists());
      const lbData = existingLeaderboardSnapData ?? (lbSnap?.exists() ? lbSnap.data() : null);
      const fullLeaderboardDoc: Record<string, unknown> = {
        uid: profile.uid,
        displayName: cleanDisplayName,
        usernameKey: cleanUsernameKey,
        equippedTitle,
        equippedTitles,
        bestScore: finalStats.bestScore,
        bestWave: finalStats.bestWave,
        bestKills: finalStats.bestKills,
        totalKills: finalStats.totalKills,
        gamesPlayed: finalStats.gamesPlayed,
        updatedAt: serverTimestamp(),
      };
      if (lbExists) {
        if (lbData?.resetAt instanceof Timestamp) {
          fullLeaderboardDoc.resetAt = lbData.resetAt;
        }
        try {
          await withRejectTimeout(
            updateDoc(leaderboardRef, {
              equippedTitle,
              equippedTitles,
              bestScore: finalStats.bestScore,
              bestWave: finalStats.bestWave,
              bestKills: finalStats.bestKills,
              totalKills: finalStats.totalKills,
              gamesPlayed: finalStats.gamesPlayed,
              updatedAt: serverTimestamp(),
            }),
            3000,
            'Leaderboard update'
          );
        } catch {
          await withRejectTimeout(setDoc(leaderboardRef, fullLeaderboardDoc), 3000, 'Leaderboard write');
        }
      } else {
        await withRejectTimeout(setDoc(leaderboardRef, fullLeaderboardDoc), 3000, 'Leaderboard create');
      }
    } catch (err) {
      console.warn('Firestore leaderboard sync skipped:', err);
    }
  })();

  const anyCloudSaved = subcollectionSavedOk || parentSavedOk || serverSavedOk;

  if (anyCloudSaved) {
    lastSaveStorageMode = 'cloud';
  } else if (mirrorSavedOk) {
    // Cloud was unreachable/timed out, but local device vault saved safely so the player never loses progress or gets stuck
    lastSaveStorageMode = 'local-fallback';
  } else {
    const rootErr = subcollectionErr || profileErr || new Error('Could not save progress to cloud storage.');
    handleFirestoreError(rootErr, OperationType.WRITE, `profiles/${profile.uid}/saves`);
  }

  return {
    ...profile,
    stats: finalStats,
    camos: finalCamos,
    equippedTitle,
    equippedTitles,
    savedRun: finalSavedRun,
    savedRuns: finalSavedRuns,
  };
}

export async function deleteSavedRunFromProfile(
  profile: PlayerProfileData,
  saveId: string
): Promise<PlayerProfileData> {
  const existingRuns = sanitizeSavedRunsList(profile.savedRuns, profile.savedRun);
  const nextRuns = existingRuns.filter((r) => r.id !== saveId);
  const nextLatest = nextRuns[0] ?? null;

  if (localVaultSessionKey) {
    const vault = readLocalVault();
    const rec = vault[localVaultSessionKey];
    if (rec) {
      rec.savedRuns = nextRuns;
      rec.savedRun = nextLatest;
      rec.updatedAtMs = Date.now();
      vault[localVaultSessionKey] = rec;
      writeLocalVault(vault);
      return toPublicLocalProfile(rec);
    }
  }

  if (serverSessionToken) {
    const res = await serverApiFetch<{ profile: PlayerProfileData }>(
      `/api/profile/saved-run/${encodeURIComponent(saveId)}`,
      { method: 'DELETE' }
    );
    const normalizedRuns = sanitizeSavedRunsList(res.profile.savedRuns, res.profile.savedRun);
    return {
      ...res.profile,
      savedRuns: normalizedRuns,
      savedRun: normalizedRuns[0] ?? null,
    };
  }

  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) {
    throw new Error('Session expired — please sign out and sign back in to manage saves.');
  }

  const cleanSaveId = saveId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const existingMirror = readCloudMirror(profile.uid);
  const deletedIds = new Set<string>(existingMirror?.deletedSaveIds ?? []);
  if (cleanSaveId) deletedIds.add(cleanSaveId);

  let resolvedRuns = nextRuns.filter((r) => !deletedIds.has(r.id));
  let resolvedLatest = resolvedRuns[0] ?? null;

  // 1-3. Run Firestore subcollection delete, parent profile update, and server backup delete concurrently with strict timeouts
  let subDeleteOk = false;
  let parentDeleteOk = false;
  let serverDeleteOk = false;

  const subDeleteTask = (async () => {
    if (!cleanSaveId) return;
    try {
      await withRejectTimeout(
        deleteDoc(doc(db, 'profiles', profile.uid, 'saves', cleanSaveId)),
        3500,
        'Cloud save slot delete'
      );
      subDeleteOk = true;
    } catch (err) {
      console.warn('Firestore subcollection save delete skipped:', err);
    }
  })();

  const parentDeleteTask = (async () => {
    try {
      const profileRef = doc(db, 'profiles', profile.uid);
      const profSnap = await withRejectTimeout(getDoc(profileRef), 2500, 'Cloud profile read for save delete');
      if (profSnap.exists()) {
        const cloudData = profSnap.data();
        const cloudRuns = sanitizeSavedRunsList(
          cloudData.savedRuns,
          cloudData.savedRun as SavedRunSnapshot | null | undefined
        );
        resolvedRuns = sanitizeSavedRunsList([...resolvedRuns, ...cloudRuns]).filter((r) => !deletedIds.has(r.id));
        resolvedLatest = resolvedRuns[0] ?? null;
        await withRejectTimeout(
          updateDoc(profileRef, {
            savedRuns: resolvedRuns,
            savedRun: resolvedLatest,
            updatedAt: serverTimestamp(),
          }),
          3000,
          'Cloud profile save delete update'
        );
        parentDeleteOk = true;
      }
    } catch (err) {
      console.warn('Firestore parent save delete skipped:', err);
    }
  })();

  const serverDeleteTask = (async () => {
    if (!cleanSaveId) return;
    const srvDel = await firebaseServerSyncFetch<FirebaseServerSyncResponse>(
      `/api/firebase-sync/saved-run/${encodeURIComponent(cleanSaveId)}`,
      { method: 'DELETE' }
    );
    if (srvDel && srvDel.ok) {
      serverDeleteOk = true;
    }
  })();

  await withTimeout(Promise.all([subDeleteTask, parentDeleteTask, serverDeleteTask]), 5000, undefined);

  // 4. Update per-UID local mirror so deleted slot stays deleted while preserving titles & reset ack
  const preservedTitles = sanitizePlayerTitles(
    profile.equippedTitles ?? existingMirror?.equippedTitles,
    profile.equippedTitle ?? existingMirror?.equippedTitle
  );
  const mirrorOk = writeCloudMirror(profile.uid, {
    stats: profile.stats,
    camos: profile.camos,
    equippedTitle: preservedTitles[0] ?? null,
    equippedTitles: preservedTitles,
    savedRuns: resolvedRuns,
    deletedSaveIds: Array.from(deletedIds),
    ackedResetAtMs: existingMirror?.ackedResetAtMs ?? 0,
    updatedAtMs: Date.now(),
  });

  if (!subDeleteOk && !parentDeleteOk && !serverDeleteOk && !mirrorOk) {
    throw new Error('Could not delete saved mission. Please try again.');
  }

  return {
    ...profile,
    savedRun: resolvedLatest,
    savedRuns: resolvedRuns,
  };
}

export async function clearSavedRunInCloud(profile: PlayerProfileData): Promise<PlayerProfileData> {
  const latest = profile.savedRuns[0] ?? profile.savedRun;
  if (!latest) return profile;
  return deleteSavedRunFromProfile(profile, latest.id);
}

export async function removePlayerFromLeaderboardScore(
  targetUid: string,
  currentProfile: PlayerProfileData | null
): Promise<{ entries?: LeaderboardEntry[]; updatedSelfProfile?: PlayerProfileData | null }> {
  const cleanTargetUid = targetUid.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanTargetUid)) {
    throw new Error('Invalid player ID.');
  }

  const isCallerAdmin =
    isAdminDeveloper(currentProfile?.usernameKey || currentProfile?.displayName) ||
    (auth.currentUser?.email?.toLowerCase() === 'b4gu3ttehkhyd@gmail.com' && auth.currentUser?.emailVerified === true);
  const isSelfTarget = currentProfile?.uid === cleanTargetUid || auth.currentUser?.uid === cleanTargetUid;
  if (!isCallerAdmin && !isSelfTarget) {
    throw new Error('Only Admin Developer Itztathim can remove another player from the leaderboard.');
  }

  // 1. Standalone Local Profile Vault
  if (localVaultSessionKey) {
    const vault = readLocalVault();
    let updatedSelf: PlayerProfileData | null = null;
    for (const [key, rec] of Object.entries(vault)) {
      if (rec.uid === cleanTargetUid || rec.usernameKey === cleanTargetUid) {
        rec.stats = {
          ...sanitizeStats(rec.stats),
          bestScore: 0,
          bestWave: 1,
          bestKills: 0,
        };
        rec.updatedAtMs = Date.now();
        vault[key] = rec;
        if (currentProfile && rec.uid === currentProfile.uid) {
          updatedSelf = toPublicLocalProfile(rec);
        }
      }
    }
    writeLocalVault(vault);
    const entries = buildLocalLeaderboardEntries();
    broadcastLocalLeaderboard();
    return { entries, updatedSelfProfile: updatedSelf };
  }

  // 2. Express Server
  if (serverSessionToken) {
    const res = await serverApiFetch<{
      ok: boolean;
      entries: LeaderboardEntry[];
      selfProfile?: PlayerProfileData;
    }>(`/api/leaderboard/${encodeURIComponent(cleanTargetUid)}`, {
      method: 'DELETE',
    });
    await fetchAndBroadcastServerLeaderboard();
    return {
      entries: Array.isArray(res.entries) ? res.entries.filter((e) => e.bestScore > 0) : [],
      updatedSelfProfile: res.selfProfile ?? null,
    };
  }

  // 3. Cloud Firestore
  if (!auth.currentUser) {
    throw new Error('Session expired — please sign in again.');
  }

  const leaderboardRef = doc(db, 'leaderboard', cleanTargetUid);
  try {
    const lbSnap = await getDoc(leaderboardRef);
    if (lbSnap.exists()) {
      const lbData = lbSnap.data() as Record<string, unknown>;
      const allowedKeys = new Set([
        'uid',
        'displayName',
        'usernameKey',
        'equippedTitle',
        'equippedTitles',
        'bestScore',
        'bestWave',
        'bestKills',
        'totalKills',
        'gamesPlayed',
        'resetAt',
        'updatedAt',
      ]);
      const hasLegacyOrMissingFields =
        typeof lbData.uid !== 'string' ||
        lbData.uid !== cleanTargetUid ||
        typeof lbData.displayName !== 'string' ||
        lbData.displayName.length < 3 ||
        typeof lbData.usernameKey !== 'string' ||
        lbData.usernameKey.length < 3 ||
        typeof lbData.bestScore !== 'number' ||
        typeof lbData.bestWave !== 'number' ||
        lbData.bestWave < 1 ||
        typeof lbData.totalKills !== 'number' ||
        typeof lbData.gamesPlayed !== 'number' ||
        typeof lbData.bestKills !== 'number' ||
        !(lbData.updatedAt instanceof Timestamp) ||
        ('resetAt' in lbData && !(lbData.resetAt instanceof Timestamp)) ||
        Object.keys(lbData).some((k) => !allowedKeys.has(k));

      const buildLegacyResetDoc = () => {
        const rawDisplay = typeof lbData.displayName === 'string' ? lbData.displayName : '';
        const safeDisplayName =
          rawDisplay.length >= 3 && rawDisplay.length <= 18 && /^[a-zA-Z0-9 _-]+$/.test(rawDisplay)
            ? rawDisplay
            : sanitizeDisplayName(String(lbData.displayName || currentProfile?.displayName || 'OPERATOR')) || 'OPERATOR';
        const rawUserKey = typeof lbData.usernameKey === 'string' ? lbData.usernameKey : '';
        const safeUsernameKey =
          rawUserKey.length >= 3 && rawUserKey.length <= 20 && /^[a-z0-9_-]+$/.test(rawUserKey)
            ? rawUserKey
            : normalizeUsernameKey(String(lbData.usernameKey || safeDisplayName)) || 'operator';
        const safeTitles = sanitizePlayerTitles(lbData.equippedTitles, lbData.equippedTitle);
        return {
          uid: cleanTargetUid,
          displayName: safeDisplayName,
          usernameKey: safeUsernameKey,
          equippedTitle: safeTitles[0] ?? null,
          equippedTitles: safeTitles,
          bestScore: 0,
          bestWave: 1,
          bestKills: 0,
          totalKills: clampInt(lbData.totalKills, 0, 100000000, 0),
          gamesPlayed: clampInt(lbData.gamesPlayed, 0, 1000000, 0),
          resetAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
      };

      if (hasLegacyOrMissingFields) {
        try {
          await setDoc(leaderboardRef, buildLegacyResetDoc());
        } catch {
          await deleteDoc(leaderboardRef);
        }
      } else {
        try {
          await updateDoc(leaderboardRef, {
            bestScore: 0,
            bestWave: 1,
            bestKills: 0,
            resetAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          try {
            await setDoc(leaderboardRef, buildLegacyResetDoc());
          } catch {
            await deleteDoc(leaderboardRef);
          }
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leaderboard/${cleanTargetUid}`);
  }

  // Also clear server cloud backup if express backend is reachable
  await firebaseServerSyncFetch<{ ok: boolean }>(`/api/leaderboard/${encodeURIComponent(cleanTargetUid)}`, {
    method: 'DELETE',
  });

  // If resetting self, clear self's profile/progress/mirror so old bestScore isn't re-uploaded
  let updatedSelfProfile: PlayerProfileData | null = null;
  if (currentProfile && currentProfile.uid === cleanTargetUid) {
    const clearedStats: PersistentStats = {
      ...sanitizeStats(currentProfile.stats),
      bestScore: 0,
      bestWave: 1,
      bestKills: 0,
    };
    const clearedProfile: PlayerProfileData = {
      ...currentProfile,
      stats: clearedStats,
    };
    updatedSelfProfile = await syncProfileAndLeaderboard(clearedProfile, clearedStats, currentProfile.camos, null, {
      resetBestStats: true,
    });
  }

  return { updatedSelfProfile };
}

export function subscribeLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void,
  onError?: (err: Error) => void,
  preferNonFirestore = false
): Unsubscribe {
  // Standalone Profile Vault live leaderboard (or guest on standalone blob/Google Sites)
  if (localVaultSessionKey || (preferNonFirestore && !serverSessionToken && !canUseLocalExpressBackend())) {
    localLeaderboardListeners.add(onData);
    onData(buildLocalLeaderboardEntries());
    const handleStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_VAULT_STORAGE_KEY || e.key === null) {
        onData(buildLocalLeaderboardEntries());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      localLeaderboardListeners.delete(onData);
      window.removeEventListener('storage', handleStorage);
    };
  }

  // Helper: Firestore REST + Express merged leaderboard polling when WebChannel SDK hits quota/transient errors
  const startCloudRestLeaderboardFallback = (): (() => void) => {
    let closed = false;
    let restEntries: LeaderboardEntry[] = [];
    let expressEntries: LeaderboardEntry[] = [];
    let hasReceivedData = false;

    const emitMerged = () => {
      if (closed) return;
      const merged = mergeLeaderboardLists(restEntries, expressEntries);
      if (merged.length > 0 || hasReceivedData) {
        onData(merged);
      }
    };

    const pollOnce = async () => {
      if (closed) return;
      const tasks: Promise<void>[] = [];

      if (auth.currentUser) {
        tasks.push(
          (async () => {
            try {
              const idToken = await withTimeout(auth.currentUser!.getIdToken(), 2500, null);
              if (!idToken || closed) return;
              const rows = await fetchLeaderboardViaFirestoreRest(idToken);
              if (rows !== null && !closed) {
                restEntries = rows;
                hasReceivedData = true;
                emitMerged();
              }
            } catch {
              // ignore transient REST errors
            }
          })()
        );
      }

      if (canUseLocalExpressBackend()) {
        tasks.push(
          (async () => {
            try {
              const res = await serverApiFetch<{ entries: LeaderboardEntry[] }>('/api/leaderboard');
              if (!closed) {
                expressEntries = Array.isArray(res.entries)
                  ? res.entries.filter((e) => e.bestScore > 0)
                  : [];
                hasReceivedData = true;
                emitMerged();
              }
            } catch {
              // ignore Express fallback errors
            }
          })()
        );
      }

      await Promise.all(tasks);
      if (!closed && !hasReceivedData) {
        onData(buildLocalLeaderboardEntries());
      }
    };

    void pollOnce();
    const timer = window.setInterval(() => {
      void pollOnce();
    }, 15000);
    return () => {
      closed = true;
      window.clearInterval(timer);
    };
  };

  // Express-only session or guest mode (not signed into Firebase Auth)
  if (serverSessionToken || preferNonFirestore || !auth.currentUser) {
    serverLeaderboardListeners.add(onData);
    void fetchAndBroadcastServerLeaderboard();
    const timer = window.setInterval(() => {
      void fetchAndBroadcastServerLeaderboard();
    }, 10000);
    return () => {
      serverLeaderboardListeners.delete(onData);
      window.clearInterval(timer);
    };
  }

  // Signed into Firebase Auth while WebChannel SDK is in quota cooldown -> query Firestore REST v1 directly
  if (isFirestoreQuotaCooldownActive()) {
    return startCloudRestLeaderboardFallback();
  }

  // Live Cloud Firestore leaderboard (when signed in via Firebase Auth)
  let fallbackCleanup: (() => void) | null = null;
  const q = query(
    collection(db, 'leaderboard'),
    where('bestScore', '>', 0),
    orderBy('bestScore', 'desc'),
    limit(50)
  );
  const unsub = onSnapshot(
    q,
    (snapshot) => {
      const entries: LeaderboardEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const bestScore = clampInt(d.bestScore, 0, 1000000000, 0);
        if (bestScore <= 0) return;
        const ts = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : 0;
        const equippedTitles = sanitizePlayerTitles(d.equippedTitles, d.equippedTitle);
        entries.push({
          uid: String(d.uid || docSnap.id),
          displayName: String(d.displayName || 'OPERATOR'),
          usernameKey: String(d.usernameKey || ''),
          equippedTitle: equippedTitles[0] ?? null,
          equippedTitles,
          bestScore,
          bestWave: clampInt(d.bestWave, 1, 10000, 1),
          bestKills: clampInt(d.bestKills, 0, 10000000, 0),
          totalKills: clampInt(d.totalKills, 0, 100000000, 0),
          gamesPlayed: clampInt(d.gamesPlayed, 0, 1000000, 0),
          updatedAtMs: ts,
        });
      });
      onData(entries);
    },
    (err) => {
      if (isFirestoreTransientError(err)) {
        if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
        if (!fallbackCleanup) {
          fallbackCleanup = startCloudRestLeaderboardFallback();
        }
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, 'leaderboard');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
  return () => {
    unsub();
    fallbackCleanup?.();
  };
}

// =========================================================================
// CO-OP SQUAD LEADERBOARD (SEPARATE MULTI-PLAYER MATCH RECORDS)
// =========================================================================

const LOCAL_COOP_LEADERBOARD_KEY = 'deadzone3d_coop_leaderboard_v1';

export function sanitizeCoopLeaderboardEntry(
  raw: Partial<CoopLeaderboardEntry> | null | undefined
): CoopLeaderboardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';
  const hostUid = typeof raw.hostUid === 'string' ? raw.hostUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';
  if (!id || !hostUid) return null;
  const hostName = sanitizeDisplayName(String(raw.hostName || 'OPERATOR')) || 'OPERATOR';
  const rawPlayers = Array.isArray(raw.players) ? raw.players : [];
  const players: CoopLeaderboardPlayer[] = [];
  const seen = new Set<string>();
  for (const p of rawPlayers) {
    if (!p || typeof p !== 'object') continue;
    const pr = p as Partial<CoopLeaderboardPlayer>;
    const name = sanitizeDisplayName(String(pr.name || '')) || 'SWAT';
    const usernameKey = normalizeUsernameKey(String(pr.usernameKey || name)) || 'swat';
    if (seen.has(usernameKey)) continue;
    seen.add(usernameKey);
    players.push({
      name,
      usernameKey,
      isHost: Boolean(pr.isHost),
      score: clampInt(pr.score, 0, 1000000000, 0),
      kills: clampInt(pr.kills, 0, 10000000, 0),
      headshots: clampInt(pr.headshots, 0, 10000000, 0),
      credits: clampInt(pr.credits, 0, 100000000, 0),
      titleIds: sanitizePlayerTitles(pr.titleIds),
    });
    if (players.length >= 4) break;
  }
  if (players.length < 2) return null;
  const combinedScore = Math.min(4000000000, players.reduce((sum, p) => sum + p.score, 0));
  const combinedKills = Math.min(40000000, players.reduce((sum, p) => sum + p.kills, 0));
  const combinedHeadshots = Math.min(40000000, players.reduce((sum, p) => sum + p.headshots, 0));
  const wave = clampInt(raw.wave, 1, 10000, 1);
  const mapStage: 1 | 2 | 3 | 4 | 5 | 6 | 7 =
    raw.mapStage === 7 || wave >= 61
      ? 7
      : raw.mapStage === 6 || wave >= 51
        ? 6
        : raw.mapStage === 5 || wave >= 41
          ? 5
          : raw.mapStage === 4 || wave >= 31
            ? 4
            : raw.mapStage === 3 || wave >= 21
              ? 3
              : raw.mapStage === 2 || wave >= 11
                ? 2
                : 1;
  return {
    id,
    hostUid,
    hostName,
    playerCount: players.length,
    wave,
    mapStage,
    combinedScore,
    combinedKills,
    combinedHeadshots,
    players,
    updatedAtMs: typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs) ? raw.updatedAtMs : Date.now(),
  };
}

function sortCoopLeaderboardList(list: CoopLeaderboardEntry[]): CoopLeaderboardEntry[] {
  return [...list]
    .filter((e) => e.combinedScore > 0 && e.playerCount >= 2)
    .sort((a, b) => {
      if (b.combinedScore !== a.combinedScore) return b.combinedScore - a.combinedScore;
      if (b.wave !== a.wave) return b.wave - a.wave;
      return b.combinedKills - a.combinedKills;
    })
    .slice(0, 50);
}

let memoryCoopLeaderboardFallback: CoopLeaderboardEntry[] = [];

function readLocalCoopLeaderboard(): CoopLeaderboardEntry[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_COOP_LEADERBOARD_KEY);
    if (!raw) return [...memoryCoopLeaderboardFallback];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...memoryCoopLeaderboardFallback];
    const cleaned = parsed
      .map((item) => sanitizeCoopLeaderboardEntry(item as Partial<CoopLeaderboardEntry>))
      .filter((item): item is CoopLeaderboardEntry => item !== null && item.combinedScore > 0);
    const sorted = sortCoopLeaderboardList(cleaned);
    memoryCoopLeaderboardFallback = sorted;
    return sorted;
  } catch {
    return [...memoryCoopLeaderboardFallback];
  }
}

function writeLocalCoopLeaderboard(entries: CoopLeaderboardEntry[]): void {
  const sorted = sortCoopLeaderboardList(entries);
  memoryCoopLeaderboardFallback = sorted;
  try {
    window.localStorage.setItem(LOCAL_COOP_LEADERBOARD_KEY, JSON.stringify(sorted));
  } catch {
    // Storage restricted — kept in memory for current session
  }
}

function broadcastLocalCoopLeaderboard(): void {
  if (localCoopLeaderboardListeners.size === 0) return;
  const entries = readLocalCoopLeaderboard();
  for (const cb of localCoopLeaderboardListeners) {
    cb(entries);
  }
}

async function fetchAndBroadcastServerCoopLeaderboard(): Promise<void> {
  if (serverCoopLeaderboardListeners.size === 0) return;
  try {
    const res = await serverApiFetch<{ entries: CoopLeaderboardEntry[] }>('/api/coop-leaderboard');
    const entries = Array.isArray(res.entries)
      ? res.entries
          .map((e) => sanitizeCoopLeaderboardEntry(e))
          .filter((e): e is CoopLeaderboardEntry => e !== null && e.combinedScore > 0)
      : [];
    for (const cb of serverCoopLeaderboardListeners) {
      cb(sortCoopLeaderboardList(entries));
    }
  } catch {
    const localEntries = readLocalCoopLeaderboard();
    for (const cb of serverCoopLeaderboardListeners) {
      cb(localEntries);
    }
  }
}

export function upsertCoopLeaderboardList(
  existing: CoopLeaderboardEntry[],
  incoming: CoopLeaderboardEntry
): CoopLeaderboardEntry[] {
  const clean = sanitizeCoopLeaderboardEntry(incoming);
  if (!clean || clean.combinedScore <= 0) return existing;
  const next = existing.filter((e) => e.id !== clean.id);
  next.push(clean);
  return sortCoopLeaderboardList(next);
}

export async function syncCoopLeaderboardEntry(
  entry: CoopLeaderboardEntry,
  currentProfile: PlayerProfileData | null
): Promise<CoopLeaderboardEntry | null> {
  const clean = sanitizeCoopLeaderboardEntry({
    ...entry,
    hostUid: auth.currentUser?.uid || currentProfile?.uid || entry.hostUid,
  });
  if (!clean || clean.combinedScore <= 0 || clean.playerCount < 2) return null;

  // Always update local cache so standalone/offline tabs reflect the run immediately
  const existingLocal = readLocalCoopLeaderboard();
  writeLocalCoopLeaderboard(upsertCoopLeaderboardList(existingLocal, clean));
  broadcastLocalCoopLeaderboard();

  // 1. Standalone Local Vault or Guest without Firestore/Express
  if (localVaultSessionKey || (!auth.currentUser && !serverSessionToken && !canUseLocalExpressBackend())) {
    return clean;
  }

  // 2. Express Server session
  if (serverSessionToken || (!auth.currentUser && canUseLocalExpressBackend())) {
    try {
      const res = await serverApiFetch<{ ok: boolean; entry?: CoopLeaderboardEntry }>('/api/coop-leaderboard', {
        method: 'POST',
        body: JSON.stringify({ entry: clean }),
      });
      await fetchAndBroadcastServerCoopLeaderboard();
      return res.entry ? sanitizeCoopLeaderboardEntry(res.entry) ?? clean : clean;
    } catch {
      return clean;
    }
  }

  // 3. Cloud Firestore (plus best-effort Express mirror)
  if (!auth.currentUser) return clean;
  const hostUid = auth.currentUser.uid;
  const firestoreEntry: CoopLeaderboardEntry = { ...clean, hostUid };
  try {
    await withRejectTimeout(
      setDoc(doc(db, 'coopLeaderboard', firestoreEntry.id), {
        id: firestoreEntry.id,
        hostUid,
        hostName: firestoreEntry.hostName,
        playerCount: firestoreEntry.playerCount,
        wave: firestoreEntry.wave,
        mapStage: firestoreEntry.mapStage,
        combinedScore: firestoreEntry.combinedScore,
        combinedKills: firestoreEntry.combinedKills,
        combinedHeadshots: firestoreEntry.combinedHeadshots,
        players: firestoreEntry.players,
        updatedAt: serverTimestamp(),
      }),
      3500,
      'Co-op leaderboard write'
    );
  } catch (err) {
    console.warn('Firestore co-op leaderboard sync skipped:', err);
  }

  if (canUseLocalExpressBackend()) {
    void serverApiFetch('/api/coop-leaderboard', {
      method: 'POST',
      body: JSON.stringify({ entry: firestoreEntry }),
    }).catch(() => {
      // ignore Express mirror errors
    });
  }

  return firestoreEntry;
}

export async function removeCoopLeaderboardEntry(
  runId: string,
  currentProfile: PlayerProfileData | null
): Promise<CoopLeaderboardEntry[] | undefined> {
  const cleanId = runId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanId) {
    throw new Error('Invalid co-op match ID.');
  }

  const nextLocal = readLocalCoopLeaderboard().filter((e) => e.id !== cleanId);
  writeLocalCoopLeaderboard(nextLocal);
  broadcastLocalCoopLeaderboard();

  if (localVaultSessionKey) {
    return nextLocal;
  }

  if (serverSessionToken) {
    const res = await serverApiFetch<{ ok: boolean; entries: CoopLeaderboardEntry[] }>(
      `/api/coop-leaderboard/${encodeURIComponent(cleanId)}`,
      { method: 'DELETE' }
    );
    await fetchAndBroadcastServerCoopLeaderboard();
    return Array.isArray(res.entries) ? res.entries : nextLocal;
  }

  if (!auth.currentUser) {
    if (canUseLocalExpressBackend()) {
      await serverApiFetch(`/api/coop-leaderboard/${encodeURIComponent(cleanId)}`, { method: 'DELETE' });
      await fetchAndBroadcastServerCoopLeaderboard();
      return nextLocal;
    }
    return nextLocal;
  }

  const isCallerAdmin =
    isAdminDeveloper(currentProfile?.usernameKey || currentProfile?.displayName) ||
    auth.currentUser.uid === 'l8JSUfU70Ken9S3fsEXCFxseqhB3' ||
    (auth.currentUser.email?.toLowerCase() === 'b4gu3ttehkhyd@gmail.com' && auth.currentUser.emailVerified === true);

  const ref = doc(db, 'coopLeaderboard', cleanId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      if (data.hostUid !== auth.currentUser.uid && !isCallerAdmin) {
        throw new Error('Only the match Host or Admin Developer can remove this co-op entry.');
      }
      await deleteDoc(ref);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `coopLeaderboard/${cleanId}`);
  }

  if (canUseLocalExpressBackend()) {
    void serverApiFetch(`/api/coop-leaderboard/${encodeURIComponent(cleanId)}`, {
      method: 'DELETE',
    }).catch(() => {
      // ignore Express cleanup errors
    });
  }

  return undefined;
}

export function subscribeCoopLeaderboard(
  onData: (entries: CoopLeaderboardEntry[]) => void,
  onError?: (err: Error) => void,
  preferNonFirestore = false
): Unsubscribe {
  if (localVaultSessionKey || (preferNonFirestore && !serverSessionToken && !canUseLocalExpressBackend())) {
    localCoopLeaderboardListeners.add(onData);
    onData(readLocalCoopLeaderboard());
    const handleStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_COOP_LEADERBOARD_KEY || e.key === null) {
        onData(readLocalCoopLeaderboard());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      localCoopLeaderboardListeners.delete(onData);
      window.removeEventListener('storage', handleStorage);
    };
  }

  const startCloudRestCoopFallback = (): (() => void) => {
    let closed = false;
    let restEntries: CoopLeaderboardEntry[] = [];
    let expressEntries: CoopLeaderboardEntry[] = [];
    let hasReceivedData = false;

    const emitMerged = () => {
      if (closed) return;
      const merged = mergeCoopLeaderboardLists(restEntries, expressEntries);
      if (merged.length > 0 || hasReceivedData) {
        onData(merged);
      }
    };

    const pollOnce = async () => {
      if (closed) return;
      const tasks: Promise<void>[] = [];

      if (auth.currentUser) {
        tasks.push(
          (async () => {
            try {
              const idToken = await withTimeout(auth.currentUser!.getIdToken(), 2500, null);
              if (!idToken || closed) return;
              const rawRows = await fetchCoopLeaderboardViaFirestoreRest(idToken);
              if (rawRows !== null && !closed) {
                restEntries = sortCoopLeaderboardList(
                  rawRows
                    .map((item) => sanitizeCoopLeaderboardEntry(item))
                    .filter((item): item is CoopLeaderboardEntry => item !== null && item.combinedScore > 0)
                );
                hasReceivedData = true;
                emitMerged();
              }
            } catch {
              // ignore transient REST errors
            }
          })()
        );
      }

      if (canUseLocalExpressBackend()) {
        tasks.push(
          (async () => {
            try {
              const res = await serverApiFetch<{ entries: CoopLeaderboardEntry[] }>('/api/coop-leaderboard');
              if (!closed) {
                expressEntries = Array.isArray(res.entries)
                  ? sortCoopLeaderboardList(
                      res.entries
                        .map((e) => sanitizeCoopLeaderboardEntry(e))
                        .filter((e): e is CoopLeaderboardEntry => e !== null && e.combinedScore > 0)
                    )
                  : [];
                hasReceivedData = true;
                emitMerged();
              }
            } catch {
              // ignore Express fallback errors
            }
          })()
        );
      }

      await Promise.all(tasks);
      if (!closed && !hasReceivedData) {
        onData(readLocalCoopLeaderboard());
      }
    };

    void pollOnce();
    const timer = window.setInterval(() => {
      void pollOnce();
    }, 15000);
    return () => {
      closed = true;
      window.clearInterval(timer);
    };
  };

  if (serverSessionToken || preferNonFirestore || !auth.currentUser) {
    serverCoopLeaderboardListeners.add(onData);
    void fetchAndBroadcastServerCoopLeaderboard();
    const timer = window.setInterval(() => {
      void fetchAndBroadcastServerCoopLeaderboard();
    }, 10000);
    return () => {
      serverCoopLeaderboardListeners.delete(onData);
      window.clearInterval(timer);
    };
  }

  if (isFirestoreQuotaCooldownActive()) {
    return startCloudRestCoopFallback();
  }

  let fallbackCleanup: (() => void) | null = null;
  const q = query(
    collection(db, 'coopLeaderboard'),
    where('combinedScore', '>', 0),
    orderBy('combinedScore', 'desc'),
    limit(50)
  );
  const unsub = onSnapshot(
    q,
    (snapshot) => {
      const entries: CoopLeaderboardEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as Partial<CoopLeaderboardEntry> & { updatedAt?: unknown };
        const ts = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now();
        const clean = sanitizeCoopLeaderboardEntry({
          ...d,
          id: docSnap.id,
          updatedAtMs: ts,
        });
        if (clean && clean.combinedScore > 0) {
          entries.push(clean);
        }
      });
      onData(sortCoopLeaderboardList(entries));
    },
    (err) => {
      if (isFirestoreTransientError(err)) {
        if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
        if (!fallbackCleanup) {
          fallbackCleanup = startCloudRestCoopFallback();
        }
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, 'coopLeaderboard');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
  return () => {
    unsub();
    fallbackCleanup?.();
  };
}

  // =========================================================================
  // LIVE ONLINE PRESENCE & ONE-CLICK CO-OP DISCOVERY
  // =========================================================================

  export interface OnlinePresencePayload {
    uid: string;
    displayName: string;
    equippedTitle?: PlayerTitleId | null;
    equippedTitles?: PlayerTitleId[];
    status: OnlinePlayerStatus;
    wave: number;
    mapStage: 1 | 2 | 3 | 4 | 5 | 6 | 7;
    coopRoomCode: string | null;
    coopPlayers: number;
    coopMaxPlayers: number;
    coopIsHost: boolean;
  }

  const ONLINE_STALE_MS = 390_000;
  let lastFirestorePresenceKey = '';
  let lastFirestorePresenceAtMs = 0;
  let cachedPresenceAuthUid = '';
  let cachedPresenceIdToken = '';

  function sanitizePresencePayload(raw: OnlinePresencePayload): {
    uid: string;
    displayName: string;
    equippedTitle: PlayerTitleId | null;
    equippedTitles: PlayerTitleId[];
    status: OnlinePlayerStatus;
    wave: number;
    mapStage: 1 | 2 | 3 | 4 | 5 | 6 | 7;
    coopRoomCode: string | null;
    coopPlayers: number;
    coopMaxPlayers: number;
    coopIsHost: boolean;
  } | null {
    const cleanUid = raw.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (!cleanUid) return null;
    let cleanName = sanitizeDisplayName(raw.displayName);
    if (cleanName.length < 3) cleanName = 'OPERATOR';
    const wave = clampInt(raw.wave, 1, 10000, 1);
    const mapStage: 1 | 2 | 3 | 4 | 5 | 6 | 7 =
      raw.mapStage === 7
        ? 7
        : raw.mapStage === 6
          ? 6
          : raw.mapStage === 5
            ? 5
            : raw.mapStage === 4
              ? 4
              : raw.mapStage === 3
                ? 3
                : raw.mapStage === 2
                  ? 2
                  : 1;
    const rawCode =
      typeof raw.coopRoomCode === 'string'
        ? raw.coopRoomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
        : '';
    const coopRoomCode = rawCode.length >= 4 ? rawCode : null;
    const isCoop = (raw.status === 'coop_lobby' || raw.status === 'coop_playing') && coopRoomCode !== null;
    const equippedTitles = sanitizePlayerTitles(raw.equippedTitles, raw.equippedTitle);

    return {
      uid: cleanUid,
      displayName: cleanName,
      equippedTitle: equippedTitles[0] ?? null,
      equippedTitles,
      status: isCoop ? raw.status : raw.status === 'solo' ? 'solo' : 'menu',
      wave,
      mapStage,
      coopRoomCode: isCoop ? coopRoomCode : null,
      coopPlayers: isCoop ? clampInt(raw.coopPlayers, 1, 4, 1) : 0,
      coopMaxPlayers: 4,
      coopIsHost: isCoop ? Boolean(raw.coopIsHost) : false,
    };
  }

function sortOnlinePlayers(list: OnlinePlayerEntry[]): OnlinePlayerEntry[] {
  const rank = (s: OnlinePlayerStatus): number => {
    if (s === 'coop_playing') return 0;
    if (s === 'coop_lobby') return 1;
    if (s === 'solo') return 2;
    return 3;
  };
  return [...list].sort((a, b) => {
    const rDiff = rank(a.status) - rank(b.status);
    if (rDiff !== 0) return rDiff;
    if (a.coopIsHost !== b.coopIsHost) return a.coopIsHost ? -1 : 1;
    return b.updatedAtMs - a.updatedAtMs;
  });
}

export async function upsertOnlinePresence(payload: OnlinePresencePayload): Promise<void> {
  const clean = sanitizePresencePayload(payload);
  if (!clean) return;

  if (canUseLocalExpressBackend()) {
    void fetch('/api/online', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clean),
      keepalive: true,
    }).catch(() => {
      // Ignore Express fallback error when offline or static
    });
  }

  if (
    auth.currentUser &&
    auth.currentUser.uid === clean.uid &&
    !localVaultSessionKey &&
    !serverSessionToken
  ) {
    // Keep a cached ID token fresh so tab-close/pagehide DELETE can run synchronously with keepalive
    void auth.currentUser
      .getIdToken()
      .then((tok) => {
        if (tok && auth.currentUser?.uid === clean.uid) {
          cachedPresenceAuthUid = clean.uid;
          cachedPresenceIdToken = tok;
        }
      })
      .catch(() => {
        // ignore token refresh failure
      });

    const nowMs = Date.now();
    const presenceSig = [
      clean.uid,
      clean.displayName,
      clean.equippedTitles.join(','),
      clean.status,
      clean.wave,
      clean.mapStage,
      clean.coopRoomCode ?? '',
      clean.coopPlayers,
      clean.coopIsHost ? '1' : '0',
    ].join('|');
    if (
      !shouldWriteFirestorePresence(
        lastFirestorePresenceKey,
        lastFirestorePresenceAtMs,
        presenceSig,
        nowMs,
        FIRESTORE_PRESENCE_KEEPALIVE_MS
      )
    ) {
      return;
    }
    lastFirestorePresenceKey = presenceSig;
    lastFirestorePresenceAtMs = nowMs;

    if (isFirestoreQuotaCooldownActive()) {
      try {
        const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2500, null);
        if (fbToken) {
          cachedPresenceAuthUid = clean.uid;
          cachedPresenceIdToken = fbToken;
          await upsertOnlinePresenceViaFirestoreRest(fbToken, clean);
        }
      } catch {
        // Ignore transient REST errors
      }
      return;
    }

    try {
      await setDoc(doc(db, 'online', clean.uid), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (isFirestoreTransientError(err)) {
        if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
        try {
          const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2500, null);
          if (fbToken) {
            cachedPresenceAuthUid = clean.uid;
            cachedPresenceIdToken = fbToken;
            await upsertOnlinePresenceViaFirestoreRest(fbToken, clean);
          }
        } catch {
          // Ignore transient REST errors
        }
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `online/${clean.uid}`);
    }
  }
}

export async function removeOnlinePresence(
  uid: string,
  options?: { unloading?: boolean }
): Promise<void> {
  const cleanUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanUid) return;

  lastFirestorePresenceKey = '';
  lastFirestorePresenceAtMs = 0;

  if (canUseLocalExpressBackend()) {
    void fetch(`/api/online/${encodeURIComponent(cleanUid)}`, {
      method: 'DELETE',
      keepalive: true,
    }).catch(() => {
      // Ignore network errors during unload/signout
    });
  }

  if (auth.currentUser && auth.currentUser.uid === cleanUid && !localVaultSessionKey && !serverSessionToken) {
    // During pagehide/beforeunload, fire synchronous keepalive REST DELETE so browser teardown doesn't cancel it
    if (options?.unloading && cachedPresenceAuthUid === cleanUid && cachedPresenceIdToken) {
      fireAndForgetDeleteOnlinePresenceViaFirestoreRest(cachedPresenceIdToken, cleanUid);
      return;
    }

    if (isFirestoreQuotaCooldownActive()) {
      try {
        const fbToken =
          cachedPresenceAuthUid === cleanUid && cachedPresenceIdToken
            ? cachedPresenceIdToken
            : await withTimeout(auth.currentUser.getIdToken(), 1500, null);
        if (fbToken) {
          await deleteOnlinePresenceViaFirestoreRest(fbToken, cleanUid);
        }
      } catch {
        // Best-effort cleanup on sign-out / tab close
      }
      return;
    }
    try {
      await withTimeout(deleteDoc(doc(db, 'online', cleanUid)), 2000, null);
    } catch {
      try {
        const fbToken =
          cachedPresenceAuthUid === cleanUid && cachedPresenceIdToken
            ? cachedPresenceIdToken
            : await withTimeout(auth.currentUser.getIdToken(), 1500, null);
        if (fbToken) {
          await deleteOnlinePresenceViaFirestoreRest(fbToken, cleanUid);
        }
      } catch {
        // Best-effort cleanup on sign-out / tab close
      }
    }
  }
}

export function subscribeOnlinePlayers(
  onData: (players: OnlinePlayerEntry[]) => void,
  onError?: (err: Error) => void,
  preferNonFirestore = false
): Unsubscribe {
  const firestoreRows = new Map<string, OnlinePlayerEntry>();
  const expressRows = new Map<string, OnlinePlayerEntry>();
  let anchorServerMs: number | null = null;
  let anchorLocalMs = Date.now();
  let expressServerMs: number | null = null;
  let expressLocalMs = Date.now();
  let disposed = false;

  const emitCombined = () => {
    if (disposed) return;
    const nowLocalMs = Date.now();
    const nowServerMs = anchorServerMs !== null ? anchorServerMs + (nowLocalMs - anchorLocalMs) : nowLocalMs;
    const nowExpressMs = expressServerMs !== null ? expressServerMs + (nowLocalMs - expressLocalMs) : nowLocalMs;
    const merged = new Map<string, { entry: OnlinePlayerEntry; ageMs: number }>();

    for (const [uid, entry] of expressRows.entries()) {
      const ageMs = entry.updatedAtMs > 0 ? Math.max(0, nowExpressMs - entry.updatedAtMs) : 0;
      if (ageMs > ONLINE_STALE_MS) continue;
      merged.set(uid, { entry, ageMs });
    }
    for (const [uid, entry] of firestoreRows.entries()) {
      const ageMs = entry.updatedAtMs > 0 ? Math.max(0, nowServerMs - entry.updatedAtMs) : 0;
      if (ageMs > ONLINE_STALE_MS) continue;
      const prev = merged.get(uid);
      if (!prev || ageMs <= prev.ageMs) {
        merged.set(uid, { entry, ageMs });
      }
    }

    const selfUid =
      auth.currentUser?.uid ||
      (localVaultSessionKey ? `local_${localVaultSessionKey}` : '');
    const viewerIsAdmin =
      Boolean(auth.currentUser?.email?.toLowerCase() === 'b4gu3ttehkhyd@gmail.com') ||
      Boolean(auth.currentUser?.displayName && isAdminDeveloper(auth.currentUser.displayName)) ||
      Boolean(localVaultSessionKey && isAdminDeveloper(localVaultSessionKey));

    const finalPlayers = Array.from(merged.values()).map(({ entry: p }) => {
      if (viewerIsAdmin || (selfUid && p.uid === selfUid)) {
        return p;
      }
      return {
        ...p,
        coopRoomCode: null,
      };
    });

    onData(sortOnlinePlayers(finalPlayers));
  };

  let unsubFirestore: Unsubscribe | null = null;
  let firestoreRestTimer: number | null = null;

  const startFirestoreRestOnlinePolling = () => {
    if (firestoreRestTimer !== null || disposed || !auth.currentUser) return;
    const pollRestOnline = async () => {
      if (disposed || !auth.currentUser) return;
      try {
        const idToken = await withTimeout(auth.currentUser.getIdToken(), 2500, null);
        if (!idToken || disposed) return;
        const res = await fetchOnlinePlayersViaFirestoreRest(idToken);
        if (!res || disposed) return;
        anchorServerMs = res.serverNowMs;
        anchorLocalMs = Date.now();
        firestoreRows.clear();
        for (const p of res.players) {
          firestoreRows.set(p.uid, p);
        }
        emitCombined();
      } catch {
        // Ignore transient REST errors
      }
    };
    void pollRestOnline();
    firestoreRestTimer = window.setInterval(() => {
      void pollRestOnline();
    }, 8000);
  };

  if (!preferNonFirestore && auth.currentUser && !localVaultSessionKey && !serverSessionToken) {
    if (isFirestoreQuotaCooldownActive()) {
      startFirestoreRestOnlinePolling();
    } else {
      const minTs = Timestamp.fromMillis(Date.UTC(2020, 0, 1));
      const q = query(
        collection(db, 'online'),
        where('updatedAt', '>=', minTs),
        orderBy('updatedAt', 'desc'),
        limit(50)
      );
      unsubFirestore = onSnapshot(
        q,
        (snapshot) => {
          firestoreRows.clear();
          const selfUid = auth.currentUser?.uid ?? '';
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            const tsMs = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now();
            if (docSnap.id === selfUid && d.updatedAt instanceof Timestamp) {
              anchorServerMs = tsMs;
              anchorLocalMs = Date.now();
            }
            const rawStatus = typeof d.status === 'string' ? d.status : 'menu';
            const status: OnlinePlayerStatus =
              rawStatus === 'solo' || rawStatus === 'coop_lobby' || rawStatus === 'coop_playing'
                ? rawStatus
                : 'menu';
            const rawCode =
              typeof d.coopRoomCode === 'string'
                ? d.coopRoomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
                : '';
            const coopRoomCode = rawCode.length >= 4 ? rawCode : null;
            const equippedTitles = sanitizePlayerTitles(d.equippedTitles, d.equippedTitle);
            firestoreRows.set(docSnap.id, {
              uid: String(d.uid || docSnap.id),
              displayName: sanitizeDisplayName(String(d.displayName || 'OPERATOR')) || 'OPERATOR',
              equippedTitle: equippedTitles[0] ?? null,
              equippedTitles,
              status,
              wave: clampInt(d.wave, 1, 10000, 1),
              mapStage:
                d.mapStage === 7
                  ? 7
                  : d.mapStage === 6
                    ? 6
                    : d.mapStage === 5
                      ? 5
                      : d.mapStage === 4
                        ? 4
                        : d.mapStage === 3
                          ? 3
                          : d.mapStage === 2
                            ? 2
                            : 1,
              coopRoomCode,
              coopPlayers: clampInt(d.coopPlayers, 0, 4, 0),
              coopMaxPlayers: clampInt(d.coopMaxPlayers, 1, 4, 4),
              coopIsHost: Boolean(d.coopIsHost),
              updatedAtMs: tsMs,
            });
          });
          emitCombined();
        },
        (err) => {
          if (isFirestoreTransientError(err)) {
            if (isFirestoreQuotaError(err)) markFirestoreQuotaExceeded();
            startFirestoreRestOnlinePolling();
            return;
          }
          try {
            handleFirestoreError(err, OperationType.LIST, 'online');
          } catch (wrapped) {
            onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      );
    }
  }

  let expressTimer: number | null = null;
  let sseAbort: AbortController | null = null;
  let sseReconnectTimer: number | null = null;
  let sseConnected = false;

  const applyExpressSnapshot = (res: { players?: OnlinePlayerEntry[]; serverNowMs?: number }) => {
    if (disposed) return;
    if (typeof res.serverNowMs === 'number' && Number.isFinite(res.serverNowMs)) {
      expressServerMs = res.serverNowMs;
      expressLocalMs = Date.now();
    } else {
      expressServerMs = Date.now();
      expressLocalMs = expressServerMs;
    }
    expressRows.clear();
    if (Array.isArray(res.players)) {
      for (const p of res.players) {
        if (p && typeof p.uid === 'string') {
          expressRows.set(p.uid, p);
        }
      }
    }
    emitCombined();
  };

  if (canUseLocalExpressBackend()) {
    const getOnlinePath = (base: string) => {
      const selfUid = auth.currentUser?.uid || (localVaultSessionKey ? `local_${localVaultSessionKey}` : '');
      return selfUid ? `${base}?selfUid=${encodeURIComponent(selfUid)}` : base;
    };

    const pollExpressOnline = async () => {
      try {
        const res = await serverApiFetch<{ players: OnlinePlayerEntry[]; serverNowMs?: number }>(
          getOnlinePath('/api/online')
        );
        applyExpressSnapshot(res);
      } catch {
        // Ignore if Express API isn't mounted (e.g. static hosting)
      }
    };

    const connectExpressStream = async () => {
      if (disposed) return;
      sseAbort?.abort();
      const controller = new AbortController();
      sseAbort = controller;
      try {
        const headers = new Headers();
        if (serverSessionToken) {
          headers.set('Authorization', `Bearer ${serverSessionToken}`);
        } else if (auth.currentUser) {
          try {
            const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2000, null);
            if (fbToken) headers.set('Authorization', `Bearer ${fbToken}`);
          } catch {
            // ignore
          }
        }
        if (disposed || controller.signal.aborted) return;
        const resp = await fetch(getOnlinePath('/api/online/stream'), {
          headers,
          signal: controller.signal,
          credentials: 'same-origin',
        });
        if (!resp.ok || !resp.body) {
          throw new Error(`SSE unavailable (${resp.status})`);
        }
        sseConnected = true;
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!disposed && !controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let boundary = buffer.indexOf('\n\n');
          while (boundary !== -1) {
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            for (const line of frame.split('\n')) {
              if (line.startsWith('data:')) {
                const jsonStr = line.slice(5).trim();
                if (jsonStr) {
                  try {
                    const parsed = JSON.parse(jsonStr) as {
                      players?: OnlinePlayerEntry[];
                      serverNowMs?: number;
                    };
                    applyExpressSnapshot(parsed);
                  } catch {
                    // ignore malformed chunk
                  }
                }
              }
            }
            boundary = buffer.indexOf('\n\n');
          }
        }
      } catch {
        // Fallback polling takes over seamlessly until SSE reconnects
      } finally {
        sseConnected = false;
        if (!disposed && sseAbort === controller) {
          sseReconnectTimer = window.setTimeout(() => {
            if (!disposed) void connectExpressStream();
          }, 2000);
        }
      }
    };

    void pollExpressOnline();
    void connectExpressStream();
    expressTimer = window.setInterval(() => {
      if (!sseConnected) {
        void pollExpressOnline();
      }
    }, 2500);
  } else if (!unsubFirestore) {
    emitCombined();
  }

  const pruneTimer = window.setInterval(emitCombined, 5000);

  return () => {
    disposed = true;
    unsubFirestore?.();
    if (firestoreRestTimer !== null) window.clearInterval(firestoreRestTimer);
    sseAbort?.abort();
    if (sseReconnectTimer !== null) window.clearTimeout(sseReconnectTimer);
    if (expressTimer !== null) window.clearInterval(expressTimer);
    window.clearInterval(pruneTimer);
  };
}

export async function signOutProfile(): Promise<void> {
  if (auth.currentUser) {
    await removeOnlinePresence(auth.currentUser.uid);
  }
  serverSessionToken = null;
  localVaultSessionKey = null;
  if (auth.currentUser) {
    await signOut(auth);
  }
}

