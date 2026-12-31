import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  ABILITIES,
  type AbilityId,
  AMMO_MODS,
  type AmmoModId,
  ARMOR_ORDER,
  type ArmorId,
  BIO_PERKS,
  type BioPerkId,
  CAMO_ORDER,
  type CamoId,
  CAMOS,
  type CoopLeaderboardEntry,
  type CoopLeaderboardPlayer,
  createDefaultUnlockedCamos,
  createDefaultWeaponCamos,
  createDefaultWeaponHeadshots,
  createDefaultWeaponKills,
  isAdminDeveloper,
  type LeaderboardEntry,
  MAX_SAVED_RUNS,
  type PersistentStats,
  type PlayerCamosData,
  type PlayerProfileData,
  type PlayerTitleId,
  sanitizePlayerTitleId,
  sanitizePlayerTitles,
  type SavedCoopPlayerSnapshot,
  type SavedRunSnapshot,
  WEAPON_ORDER,
  type WeaponId,
  WEAPONS,
  type WeaponUpgradeState,
} from '../game/config.ts';
import { computeSafeCoopPlayerCount } from '../game/coopSaveUtils.ts';

interface StoredAccount {
  uid: string;
  displayName: string;
  usernameKey: string;
  passwordSalt: string;
  passwordHash: string;
  stats: PersistentStats;
  camos: PlayerCamosData;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  savedRun: SavedRunSnapshot | null;
  savedRuns: SavedRunSnapshot[];
  createdAtMs: number;
  updatedAtMs: number;
}

interface StoredDatabase {
  version: 1;
  accounts: StoredAccount[];
}

interface AuthedRequest extends Request {
  authUid?: string;
}

interface FirebaseAuthedRequest extends Request {
  firebaseUid?: string;
  firebaseEmail?: string;
  firebaseEmailVerified?: boolean;
  firebaseSignInProvider?: string;
}

interface StoredFirebaseCloudSave {
  uid: string;
  displayName: string;
  usernameKey: string;
  stats: PersistentStats;
  camos: PlayerCamosData;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  savedRun: SavedRunSnapshot | null;
  savedRuns: SavedRunSnapshot[];
  deletedSaveIds: string[];
  updatedAtMs: number;
}

interface StoredFirebaseCloudDatabase {
  version: 1;
  profiles: StoredFirebaseCloudSave[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'profiles.json');
const FIREBASE_CLOUD_FILE = path.join(DATA_DIR, 'firebase_cloud_saves.json');
const COOP_LEADERBOARD_FILE = path.join(DATA_DIR, 'coop_leaderboard.json');
const SECRET_FILE = path.join(DATA_DIR, '.session_secret');
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function loadFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: unknown };
      if (typeof parsed.projectId === 'string' && parsed.projectId.length > 0) {
        return parsed.projectId;
      }
    }
  } catch {
    // Fallback below
  }
  return '';
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const firebaseCloudByUid = new Map<string, StoredFirebaseCloudSave>();
let cachedFirebaseCerts: Record<string, string> = {};
let cachedFirebaseCertsExpiryMs = 0;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && now < cachedFirebaseCertsExpiryMs && Object.keys(cachedFirebaseCerts).length > 0) {
    return cachedFirebaseCerts;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await fetch(FIREBASE_CERTS_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) {
      if (Object.keys(cachedFirebaseCerts).length > 0) return cachedFirebaseCerts;
      throw new Error(`Failed to fetch Firebase auth certs (${resp.status})`);
    }
    const certs = (await resp.json()) as Record<string, string>;
    const cc = resp.headers.get('cache-control') || '';
    const maxAgeMatch = /max-age=(\d+)/i.exec(cc);
    const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;
    cachedFirebaseCerts = certs;
    cachedFirebaseCertsExpiryMs = now + maxAgeSec * 1000;
    return certs;
  } catch (err) {
    clearTimeout(timer);
    if (Object.keys(cachedFirebaseCerts).length > 0) {
      return cachedFirebaseCerts;
    }
    throw err;
  }
}

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  signInProvider: string;
}

async function verifyFirebaseTokenPayload(authHeader: string | undefined): Promise<VerifiedFirebaseToken | null> {
  if (!FIREBASE_PROJECT_ID || !authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  let header: { alg?: unknown; kid?: unknown };
  let payload: {
    aud?: unknown;
    iss?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    auth_time?: unknown;
    email?: unknown;
    email_verified?: unknown;
    firebase?: { sign_in_provider?: unknown };
  };
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as { alg?: unknown; kid?: unknown };
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: unknown;
      iss?: unknown;
      sub?: unknown;
      exp?: unknown;
      iat?: unknown;
      auth_time?: unknown;
      email?: unknown;
      email_verified?: unknown;
      firebase?: { sign_in_provider?: unknown };
    };
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
  if (typeof payload.sub !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sub)) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) return null;

  try {
    let certs = await getFirebasePublicCerts(false);
    let certPem = certs[header.kid];
    if (!certPem) {
      certs = await getFirebasePublicCerts(true);
      certPem = certs[header.kid];
    }
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signature = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, signature)) return null;
    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
      emailVerified: payload.email_verified === true,
      signInProvider: typeof payload.firebase?.sign_in_provider === 'string' ? payload.firebase.sign_in_provider : '',
    };
  } catch (err) {
    console.error('Firebase ID token verification failed:', err);
    return null;
  }
}

function loadFirebaseCloudStoreFromDisk(): void {
  try {
    if (!fs.existsSync(FIREBASE_CLOUD_FILE)) return;
    const raw = fs.readFileSync(FIREBASE_CLOUD_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredFirebaseCloudDatabase>;
    if (!Array.isArray(parsed.profiles)) return;
    firebaseCloudByUid.clear();
    for (const item of parsed.profiles) {
      if (!item || typeof item.uid !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(item.uid)) continue;
      const savedRuns = sanitizeSavedRunsList(item.savedRuns, item.savedRun);
      const deletedSaveIds = Array.isArray(item.deletedSaveIds)
        ? item.deletedSaveIds.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 50)
        : [];
      const equippedTitles = sanitizePlayerTitles(item.equippedTitles, item.equippedTitle);
      firebaseCloudByUid.set(item.uid, {
        uid: item.uid,
        displayName: sanitizeDisplayName(String(item.displayName || 'OPERATOR')) || 'OPERATOR',
        usernameKey: normalizeUsernameKey(String(item.usernameKey || 'operator')) || 'operator',
        stats: sanitizeStats(item.stats),
        camos: sanitizeCamos(item.camos),
        equippedTitle: equippedTitles[0] ?? null,
        equippedTitles,
        savedRun: savedRuns[0] ?? null,
        savedRuns,
        deletedSaveIds,
        updatedAtMs: typeof item.updatedAtMs === 'number' ? item.updatedAtMs : Date.now(),
      });
    }
  } catch (err) {
    console.error('Failed to load Firebase cloud backup store from disk:', err);
  }
}

function persistFirebaseCloudStoreToDisk(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const payload: StoredFirebaseCloudDatabase = {
      version: 1,
      profiles: Array.from(firebaseCloudByUid.values()),
    };
    const tmpFile = `${FIREBASE_CLOUD_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, FIREBASE_CLOUD_FILE);
  } catch (err) {
    console.error('Failed to persist Firebase cloud backup store to disk:', err);
  }
}

async function requireFirebaseAuth(req: FirebaseAuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const verified = await verifyFirebaseTokenPayload(req.headers.authorization);
    if (!verified) {
      res.status(401).json({ error: 'Valid Firebase session required.' });
      return;
    }
    req.firebaseUid = verified.uid;
    req.firebaseEmail = verified.email;
    req.firebaseEmailVerified = verified.emailVerified;
    req.firebaseSignInProvider = verified.signInProvider;
    next();
  } catch (err) {
    console.warn('requireFirebaseAuth error:', err);
    res.status(401).json({ error: 'Valid Firebase session required.' });
  }
}

function isVerifiedFirebaseAdmin(token: VerifiedFirebaseToken): boolean {
  if (token.emailVerified && token.email === 'b4gu3ttehkhyd@gmail.com') return true;
  if (token.signInProvider === 'password' && token.email === 'itztathim@deadzone3d.local') return true;
  const fbRec = firebaseCloudByUid.get(token.uid);
  return Boolean(fbRec && isAdminDeveloper(fbRec.usernameKey || fbRec.displayName));
}

function loadOrCreateTokenSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const saved = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const TOKEN_SECRET = loadOrCreateTokenSecret();

// Precomputed dummy salt/hash so non-existent login lookups take equivalent scrypt time
const DUMMY_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_HASH = crypto.scryptSync('dummy-timing-guard', DUMMY_SALT, 64, { N: 16384, r: 8, p: 1 }).toString('hex');

const accountsByUid = new Map<string, StoredAccount>();
const uidByUsernameKey = new Map<string, string>();
const authRateMap = new Map<string, { count: number; resetAt: number }>();

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function clampNum(val: unknown, min: number, max: number, fallback = min): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

function normalizeUsernameKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 20);
}

function sanitizeDisplayName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .slice(0, 18);
}

function validateOperatorName(raw: unknown): {
  valid: boolean;
  displayName: string;
  usernameKey: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return { valid: false, displayName: '', usernameKey: '', error: 'Operator name is required.' };
  }
  const displayName = sanitizeDisplayName(raw);
  if (displayName.length < 3 || displayName.length > 18) {
    return {
      valid: false,
      displayName,
      usernameKey: '',
      error: 'Operator name must be 3–18 characters.',
    };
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

function sanitizeStats(raw?: Partial<PersistentStats> | null): PersistentStats {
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

function mergeStats(existing: PersistentStats, incoming: PersistentStats): PersistentStats {
  const a = sanitizeStats(existing);
  const b = sanitizeStats(incoming);
  const weaponKills = createDefaultWeaponKills();
  const weaponHeadshots = createDefaultWeaponHeadshots();
  for (const wid of WEAPON_ORDER) {
    weaponKills[wid] = Math.max(a.weaponKills?.[wid] ?? 0, b.weaponKills?.[wid] ?? 0);
    weaponHeadshots[wid] = Math.max(a.weaponHeadshots?.[wid] ?? 0, b.weaponHeadshots?.[wid] ?? 0);
  }
  return {
    bestScore: Math.max(a.bestScore, b.bestScore),
    bestWave: Math.max(a.bestWave, b.bestWave),
    bestKills: Math.max(a.bestKills, b.bestKills),
    totalKills: Math.max(a.totalKills, b.totalKills),
    gamesPlayed: Math.max(a.gamesPlayed, b.gamesPlayed),
    weaponKills,
    weaponHeadshots,
  };
}

function sanitizeCamos(raw?: Partial<PlayerCamosData> | null): PlayerCamosData {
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

function sanitizeSavedRun(raw: SavedRunSnapshot | null | undefined): SavedRunSnapshot | null {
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

function sanitizeSavedCoopPlayers(rawList: unknown): SavedCoopPlayerSnapshot[] {
  if (!Array.isArray(rawList)) return [];
  const out: SavedCoopPlayerSnapshot[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<SavedCoopPlayerSnapshot>;
    const cleanName = sanitizeDisplayName(String(raw.name || '')) || 'SWAT';
    const cleanKey = normalizeUsernameKey(String(raw.usernameKey || cleanName)) || 'swat';
    if (seen.has(cleanKey)) continue;
    seen.add(cleanKey);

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
      name: cleanName,
      usernameKey: cleanKey,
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

function sanitizeSavedRunsList(rawList: unknown, legacyRun?: SavedRunSnapshot | null): SavedRunSnapshot[] {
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

function loadStoreFromDisk(): void {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredDatabase>;
    if (!Array.isArray(parsed.accounts)) return;
    accountsByUid.clear();
    uidByUsernameKey.clear();
    for (const acc of parsed.accounts) {
      if (!acc || typeof acc.uid !== 'string' || typeof acc.usernameKey !== 'string') continue;
      if (typeof acc.passwordSalt !== 'string' || typeof acc.passwordHash !== 'string') continue;
      const savedRuns = sanitizeSavedRunsList(acc.savedRuns, acc.savedRun);
      const equippedTitles = sanitizePlayerTitles(acc.equippedTitles, acc.equippedTitle);
      const clean: StoredAccount = {
        uid: acc.uid,
        displayName: sanitizeDisplayName(String(acc.displayName || 'OPERATOR')) || 'OPERATOR',
        usernameKey: normalizeUsernameKey(acc.usernameKey),
        passwordSalt: acc.passwordSalt,
        passwordHash: acc.passwordHash,
        stats: sanitizeStats(acc.stats),
        camos: sanitizeCamos(acc.camos),
        equippedTitle: equippedTitles[0] ?? null,
        equippedTitles,
        savedRun: savedRuns[0] ?? null,
        savedRuns,
        createdAtMs: typeof acc.createdAtMs === 'number' ? acc.createdAtMs : Date.now(),
        updatedAtMs: typeof acc.updatedAtMs === 'number' ? acc.updatedAtMs : Date.now(),
      };
      accountsByUid.set(clean.uid, clean);
      uidByUsernameKey.set(clean.usernameKey, clean.uid);
    }
  } catch (err) {
    console.error('Failed to load profile store from disk:', err);
  }
}

function persistStoreToDisk(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const payload: StoredDatabase = {
      version: 1,
      accounts: Array.from(accountsByUid.values()),
    };
    const tmpFile = `${STORE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('Failed to persist profile store to disk:', err);
  }
}

function hashPassword(password: string): Promise<{ salt: string; hash: string }> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) return reject(err);
      resolve({ salt, hash: derivedKey.toString('hex') });
    });
  });
}

function verifyPassword(password: string, salt: string, storedHashHex: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) return reject(err);
      const expected = Buffer.from(storedHashHex, 'hex');
      if (expected.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(expected, derivedKey));
    });
  });
}

function signSessionToken(uid: string, usernameKey: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid,
      usernameKey,
      iat: Date.now(),
      exp: Date.now() + TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const payloadB64 = token.slice(0, dot);
  const sigB64 = token.slice(dot + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: unknown;
      exp?: unknown;
    };
    if (typeof decoded.uid !== 'string' || typeof decoded.exp !== 'number') return null;
    if (decoded.exp < Date.now()) return null;
    if (!accountsByUid.has(decoded.uid)) return null;
    return decoded.uid;
  } catch {
    return null;
  }
}

export async function isRequestFromAdmin(req: express.Request): Promise<boolean> {
  const authHeader = req.headers.authorization;
  if (!authHeader) return false;

  const expressUid = verifySessionToken(authHeader);
  if (expressUid) {
    const acc = accountsByUid.get(expressUid);
    if (acc && isAdminDeveloper(acc.usernameKey || acc.displayName)) {
      return true;
    }
  }

  const fbToken = await verifyFirebaseTokenPayload(authHeader);
  if (fbToken && isVerifiedFirebaseAdmin(fbToken)) {
    return true;
  }

  return false;
}

function toPublicProfile(acc: StoredAccount): PlayerProfileData {
  const savedRuns = sanitizeSavedRunsList(acc.savedRuns, acc.savedRun);
  const equippedTitles = sanitizePlayerTitles(acc.equippedTitles, acc.equippedTitle);
  return {
    uid: acc.uid,
    displayName: acc.displayName,
    usernameKey: acc.usernameKey,
    stats: sanitizeStats(acc.stats),
    camos: sanitizeCamos(acc.camos),
    equippedTitle: equippedTitles[0] ?? null,
    equippedTitles,
    savedRun: savedRuns[0] ?? null,
    savedRuns,
  };
}

function toLeaderboardEntry(acc: StoredAccount): LeaderboardEntry {
  const equippedTitles = sanitizePlayerTitles(acc.equippedTitles, acc.equippedTitle);
  return {
    uid: acc.uid,
    displayName: acc.displayName,
    usernameKey: acc.usernameKey,
    equippedTitle: equippedTitles[0] ?? null,
    equippedTitles,
    bestScore: acc.stats.bestScore,
    bestWave: acc.stats.bestWave,
    bestKills: acc.stats.bestKills,
    totalKills: acc.stats.totalKills,
    gamesPlayed: acc.stats.gamesPlayed,
    updatedAtMs: acc.updatedAtMs,
  };
}

function getSortedLeaderboardEntries(): LeaderboardEntry[] {
  const mergedByKey = new Map<string, LeaderboardEntry>();
  const consider = (entry: LeaderboardEntry) => {
    if (entry.bestScore <= 0) return;
    const key = entry.uid || entry.usernameKey;
    if (!key) return;
    const prev = mergedByKey.get(key);
    if (
      !prev ||
      entry.bestScore > prev.bestScore ||
      (entry.bestScore === prev.bestScore && entry.updatedAtMs > prev.updatedAtMs)
    ) {
      mergedByKey.set(key, entry);
    }
  };

  for (const acc of accountsByUid.values()) {
    if (acc.stats.bestScore > 0) {
      consider(toLeaderboardEntry(acc));
    }
  }
  for (const fb of firebaseCloudByUid.values()) {
    if (fb.stats.bestScore > 0) {
      const equippedTitles = sanitizePlayerTitles(fb.equippedTitles, fb.equippedTitle);
      consider({
        uid: fb.uid,
        displayName: fb.displayName,
        usernameKey: fb.usernameKey,
        equippedTitle: equippedTitles[0] ?? null,
        equippedTitles,
        bestScore: fb.stats.bestScore,
        bestWave: fb.stats.bestWave,
        bestKills: fb.stats.bestKills,
        totalKills: fb.stats.totalKills,
        gamesPlayed: fb.stats.gamesPlayed,
        updatedAtMs: fb.updatedAtMs,
      });
    }
  }

  return Array.from(mergedByKey.values())
    .sort((a, b) => {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      if (b.bestWave !== a.bestWave) return b.bestWave - a.bestWave;
      return b.bestKills - a.bestKills;
    })
    .slice(0, 50);
}

function checkRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const existing = authRateMap.get(key);
  if (!existing || existing.resetAt <= now) {
    authRateMap.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
    next();
    return;
  }
  existing.count += 1;
  if (existing.count > 30) {
    res.status(429).json({ error: 'Too many authentication attempts. Wait a few minutes and try again.' });
    return;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const uid = verifySessionToken(req.headers.authorization);
  if (!uid) {
    res.status(401).json({ error: 'Authentication required. Please sign in again.' });
    return;
  }
  req.authUid = uid;
  next();
}

const coopLeaderboardById = new Map<string, CoopLeaderboardEntry>();

function sanitizeCoopLeaderboardEntry(raw: Partial<CoopLeaderboardEntry> | null | undefined): CoopLeaderboardEntry | null {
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
  const combinedScore = players.reduce((sum, p) => sum + p.score, 0);
  const combinedKills = players.reduce((sum, p) => sum + p.kills, 0);
  const combinedHeadshots = players.reduce((sum, p) => sum + p.headshots, 0);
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
    combinedScore: Math.min(4000000000, combinedScore),
    combinedKills: Math.min(40000000, combinedKills),
    combinedHeadshots: Math.min(40000000, combinedHeadshots),
    players,
    updatedAtMs: typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs) ? raw.updatedAtMs : Date.now(),
  };
}

function loadCoopLeaderboardFromDisk(): void {
  try {
    if (!fs.existsSync(COOP_LEADERBOARD_FILE)) return;
    const raw = fs.readFileSync(COOP_LEADERBOARD_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { entries?: unknown[] };
    if (!Array.isArray(parsed.entries)) return;
    coopLeaderboardById.clear();
    for (const item of parsed.entries) {
      const clean = sanitizeCoopLeaderboardEntry(item as Partial<CoopLeaderboardEntry>);
      if (clean && clean.combinedScore > 0) {
        coopLeaderboardById.set(clean.id, clean);
      }
    }
  } catch (err) {
    console.error('Failed to load co-op leaderboard from disk:', err);
  }
}

function persistCoopLeaderboardToDisk(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const payload = { version: 1, entries: Array.from(coopLeaderboardById.values()) };
    const tmpFile = `${COOP_LEADERBOARD_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, COOP_LEADERBOARD_FILE);
  } catch (err) {
    console.error('Failed to persist co-op leaderboard to disk:', err);
  }
}

function getSortedCoopLeaderboardEntries(): CoopLeaderboardEntry[] {
  return Array.from(coopLeaderboardById.values())
    .filter((e) => e.combinedScore > 0 && e.playerCount >= 2)
    .sort((a, b) => {
      if (b.combinedScore !== a.combinedScore) return b.combinedScore - a.combinedScore;
      if (b.wave !== a.wave) return b.wave - a.wave;
      return b.combinedKills - a.combinedKills;
    })
    .slice(0, 50);
}

export function registerProfileRoutes(app: express.Express): void {
  loadStoreFromDisk();
  loadFirebaseCloudStoreFromDisk();
  loadCoopLeaderboardFromDisk();

  const jsonParser = express.json({ limit: '2mb' });

  app.post('/api/auth/register', jsonParser, checkRateLimit, async (req: Request, res: Response) => {
    try {
      const nameCheck = validateOperatorName(req.body?.displayName);
      if (!nameCheck.valid) {
        res.status(400).json({ error: nameCheck.error || 'Invalid Operator Name.' });
        return;
      }
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }

      if (uidByUsernameKey.has(nameCheck.usernameKey)) {
        res.status(409).json({
          code: 'username-taken',
          error: 'That Operator Name is already taken. Sign in or pick another name.',
        });
        return;
      }

      const { salt, hash } = await hashPassword(password);
      const now = Date.now();
      const uid = `op_${crypto.randomUUID()}`;
      const account: StoredAccount = {
        uid,
        displayName: nameCheck.displayName,
        usernameKey: nameCheck.usernameKey,
        passwordSalt: salt,
        passwordHash: hash,
        stats: sanitizeStats(),
        camos: sanitizeCamos(),
        savedRun: null,
        savedRuns: [],
        createdAtMs: now,
        updatedAtMs: now,
      };

      accountsByUid.set(uid, account);
      uidByUsernameKey.set(account.usernameKey, uid);
      persistStoreToDisk();

      const token = signSessionToken(uid, account.usernameKey);
      res.status(201).json({ token, profile: toPublicProfile(account) });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Could not create profile right now. Please try again.' });
    }
  });

  app.post('/api/auth/login', jsonParser, checkRateLimit, async (req: Request, res: Response) => {
    try {
      const nameCheck = validateOperatorName(req.body?.displayName);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!nameCheck.valid || !password || password.length > 128) {
        res.status(400).json({ error: 'Enter your Operator Name and password.' });
        return;
      }

      const uid = uidByUsernameKey.get(nameCheck.usernameKey);
      const account = uid ? accountsByUid.get(uid) : undefined;
      if (!account) {
        await verifyPassword(password, DUMMY_SALT, DUMMY_HASH);
        res.status(401).json({ error: 'Incorrect Operator Name or password.' });
        return;
      }

      const ok = await verifyPassword(password, account.passwordSalt, account.passwordHash);
      if (!ok) {
        res.status(401).json({ error: 'Incorrect Operator Name or password.' });
        return;
      }

      const token = signSessionToken(account.uid, account.usernameKey);
      res.json({ token, profile: toPublicProfile(account) });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Could not sign in right now. Please try again.' });
    }
  });

  app.get('/api/profile/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const account = req.authUid ? accountsByUid.get(req.authUid) : undefined;
    if (!account) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json({ profile: toPublicProfile(account) });
  });

  app.put('/api/profile/progress', jsonParser, requireAuth, (req: AuthedRequest, res: Response) => {
    const account = req.authUid ? accountsByUid.get(req.authUid) : undefined;
    if (!account) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const resetBestStats = req.body?.resetBestStats === true;
    if (req.body?.stats && typeof req.body.stats === 'object') {
      const baseStats = resetBestStats
        ? { ...sanitizeStats(account.stats), bestScore: 0, bestWave: 1, bestKills: 0 }
        : account.stats;
      account.stats = mergeStats(baseStats, req.body.stats as PersistentStats);
      if (resetBestStats) {
        account.stats.bestScore = 0;
        account.stats.bestWave = 1;
        account.stats.bestKills = 0;
      }
    } else if (resetBestStats) {
      account.stats = { ...sanitizeStats(account.stats), bestScore: 0, bestWave: 1, bestKills: 0 };
    }
    if (req.body?.camos && typeof req.body.camos === 'object') {
      account.camos = sanitizeCamos(req.body.camos as PlayerCamosData);
    }
    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'equippedTitles')) {
      const cleanTitles = sanitizePlayerTitles(req.body.equippedTitles);
      account.equippedTitles = cleanTitles;
      account.equippedTitle = cleanTitles[0] ?? null;
    } else if (Object.prototype.hasOwnProperty.call(req.body || {}, 'equippedTitle')) {
      const single = sanitizePlayerTitleId(req.body.equippedTitle);
      account.equippedTitle = single;
      account.equippedTitles = single ? [single] : [];
    }
    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'savedRuns')) {
      account.savedRuns = sanitizeSavedRunsList(req.body.savedRuns, null);
      account.savedRun = account.savedRuns[0] ?? null;
    } else if (Object.prototype.hasOwnProperty.call(req.body || {}, 'savedRun')) {
      const clean = sanitizeSavedRun(req.body.savedRun as SavedRunSnapshot | null);
      if (clean) {
        const rest = sanitizeSavedRunsList(account.savedRuns, account.savedRun).filter((r) => r.id !== clean.id);
        account.savedRuns = [clean, ...rest].slice(0, MAX_SAVED_RUNS);
        account.savedRun = account.savedRuns[0] ?? null;
      }
    }
    account.updatedAtMs = Date.now();
    persistStoreToDisk();

    res.json({ profile: toPublicProfile(account) });
  });

  app.delete('/api/profile/saved-run/:saveId', requireAuth, (req: AuthedRequest, res: Response) => {
    const account = req.authUid ? accountsByUid.get(req.authUid) : undefined;
    if (!account) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const saveId = String(req.params.saveId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    account.savedRuns = sanitizeSavedRunsList(account.savedRuns, account.savedRun).filter((r) => r.id !== saveId);
    account.savedRun = account.savedRuns[0] ?? null;
    account.updatedAtMs = Date.now();
    persistStoreToDisk();
    res.json({ profile: toPublicProfile(account) });
  });

  app.delete('/api/profile/saved-run', requireAuth, (req: AuthedRequest, res: Response) => {
    const account = req.authUid ? accountsByUid.get(req.authUid) : undefined;
    if (!account) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    account.savedRuns = [];
    account.savedRun = null;
    account.updatedAtMs = Date.now();
    persistStoreToDisk();
    res.json({ profile: toPublicProfile(account) });
  });

  app.get('/api/leaderboard', (_req: Request, res: Response) => {
    res.json({ entries: getSortedLeaderboardEntries() });
  });

  const handleLeaderboardScoreReset = async (req: Request, res: Response) => {
    const expressUid = verifySessionToken(req.headers.authorization);
    const fbToken = expressUid ? null : await verifyFirebaseTokenPayload(req.headers.authorization);
    if (!expressUid && !fbToken) {
      res.status(401).json({ error: 'Authentication required to reset leaderboard score.' });
      return;
    }

    const rawTarget =
      typeof req.params.targetUid === 'string'
        ? req.params.targetUid
        : typeof req.body?.targetUid === 'string'
          ? req.body.targetUid
          : '';
    const targetUid = rawTarget.trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
      res.status(400).json({ error: 'Invalid player ID.' });
      return;
    }

    const callerExpressAcc = expressUid ? accountsByUid.get(expressUid) : undefined;
    const isCallerAdmin = callerExpressAcc
      ? isAdminDeveloper(callerExpressAcc.usernameKey || callerExpressAcc.displayName)
      : fbToken
        ? isVerifiedFirebaseAdmin(fbToken)
        : false;
    const callerUid = expressUid || fbToken?.uid || '';
    if (!isCallerAdmin && callerUid !== targetUid) {
      res.status(403).json({ error: 'Only Admin Developer Itztathim can remove another player from the leaderboard.' });
      return;
    }

    let updatedAny = false;
    const targetAcc = accountsByUid.get(targetUid);
    if (targetAcc) {
      targetAcc.stats = {
        ...sanitizeStats(targetAcc.stats),
        bestScore: 0,
        bestWave: 1,
        bestKills: 0,
      };
      targetAcc.updatedAtMs = Date.now();
      persistStoreToDisk();
      updatedAny = true;
    }

    const targetFb = firebaseCloudByUid.get(targetUid);
    if (targetFb) {
      targetFb.stats = {
        ...sanitizeStats(targetFb.stats),
        bestScore: 0,
        bestWave: 1,
        bestKills: 0,
      };
      targetFb.updatedAtMs = Date.now();
      persistFirebaseCloudStoreToDisk();
      updatedAny = true;
    }

    res.json({
      ok: true,
      updated: updatedAny,
      targetUid,
      entries: getSortedLeaderboardEntries(),
      selfProfile: callerExpressAcc && callerExpressAcc.uid === targetUid ? toPublicProfile(callerExpressAcc) : undefined,
    });
  };

  app.delete('/api/leaderboard/:targetUid', (req: Request, res: Response) => {
    void handleLeaderboardScoreReset(req, res);
  });

  app.post('/api/leaderboard/reset', jsonParser, (req: Request, res: Response) => {
    void handleLeaderboardScoreReset(req, res);
  });

  // =========================================================================
  // CO-OP SQUAD LEADERBOARD ROUTES
  // =========================================================================

  app.get('/api/coop-leaderboard', (_req: Request, res: Response) => {
    res.json({ entries: getSortedCoopLeaderboardEntries() });
  });

  app.post('/api/coop-leaderboard', jsonParser, async (req: Request, res: Response) => {
    const expressUid = verifySessionToken(req.headers.authorization);
    const fbToken = expressUid ? null : await verifyFirebaseTokenPayload(req.headers.authorization);
    const callerUid = expressUid || fbToken?.uid || '';
    if (!callerUid) {
      res.status(401).json({ error: 'Authentication required to record co-op leaderboard.' });
      return;
    }
    const incoming = req.body?.entry as Partial<CoopLeaderboardEntry> | undefined;
    const clean = sanitizeCoopLeaderboardEntry(incoming ? { ...incoming, hostUid: callerUid } : null);
    if (!clean || clean.combinedScore <= 0) {
      res.status(400).json({ error: 'Invalid co-op squad entry.' });
      return;
    }
    const existing = coopLeaderboardById.get(clean.id);
    if (existing && existing.hostUid !== callerUid) {
      res.status(403).json({ error: 'Only the match host can update this co-op entry.' });
      return;
    }
    clean.updatedAtMs = Date.now();
    coopLeaderboardById.set(clean.id, clean);
    persistCoopLeaderboardToDisk();
    res.json({ ok: true, entry: clean, entries: getSortedCoopLeaderboardEntries() });
  });

  app.delete('/api/coop-leaderboard/:runId', async (req: Request, res: Response) => {
    const expressUid = verifySessionToken(req.headers.authorization);
    const fbToken = expressUid ? null : await verifyFirebaseTokenPayload(req.headers.authorization);
    const callerUid = expressUid || fbToken?.uid || '';
    if (!callerUid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const runId = String(req.params.runId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (!runId) {
      res.status(400).json({ error: 'Invalid co-op run ID.' });
      return;
    }
    const existing = coopLeaderboardById.get(runId);
    const callerExpressAcc = expressUid ? accountsByUid.get(expressUid) : undefined;
    const isCallerAdmin = callerExpressAcc
      ? isAdminDeveloper(callerExpressAcc.usernameKey || callerExpressAcc.displayName)
      : fbToken
        ? isVerifiedFirebaseAdmin(fbToken)
        : false;
    if (existing && existing.hostUid !== callerUid && !isCallerAdmin) {
      res.status(403).json({ error: 'Only the match host or Admin Developer can remove this co-op entry.' });
      return;
    }
    coopLeaderboardById.delete(runId);
    persistCoopLeaderboardToDisk();
    res.json({ ok: true, entries: getSortedCoopLeaderboardEntries() });
  });

  // =========================================================================
  // FIREBASE-AUTHENTICATED CLOUD SAVE BACKUP ROUTES
  // =========================================================================

  app.get('/api/firebase-sync/profile', (req: FirebaseAuthedRequest, res: Response, next: NextFunction) => {
    void requireFirebaseAuth(req, res, next);
  }, (req: FirebaseAuthedRequest, res: Response) => {
    const uid = req.firebaseUid;
    if (!uid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const rec = firebaseCloudByUid.get(uid);
    if (!rec) {
      res.json({ found: false });
      return;
    }
    const equippedTitles = sanitizePlayerTitles(rec.equippedTitles, rec.equippedTitle);
    res.json({
      found: true,
      uid: rec.uid,
      displayName: rec.displayName,
      usernameKey: rec.usernameKey,
      stats: sanitizeStats(rec.stats),
      camos: sanitizeCamos(rec.camos),
      equippedTitle: equippedTitles[0] ?? null,
      equippedTitles,
      savedRun: rec.savedRuns[0] ?? null,
      savedRuns: sanitizeSavedRunsList(rec.savedRuns, rec.savedRun),
      deletedSaveIds: rec.deletedSaveIds,
      updatedAtMs: rec.updatedAtMs,
    });
  });

  app.put('/api/firebase-sync/profile', jsonParser, (req: FirebaseAuthedRequest, res: Response, next: NextFunction) => {
    void requireFirebaseAuth(req, res, next);
  }, (req: FirebaseAuthedRequest, res: Response) => {
    const uid = req.firebaseUid;
    if (!uid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const existing = firebaseCloudByUid.get(uid);
    const displayName =
      sanitizeDisplayName(String(req.body?.displayName || existing?.displayName || 'OPERATOR')) || 'OPERATOR';
    const usernameKey =
      normalizeUsernameKey(String(req.body?.usernameKey || existing?.usernameKey || displayName)) || 'operator';

    const resetBestStats = req.body?.resetBestStats === true;
    const incomingStats =
      req.body?.stats && typeof req.body.stats === 'object' ? sanitizeStats(req.body.stats as PersistentStats) : null;
    const baseStats = existing
      ? resetBestStats
        ? { ...sanitizeStats(existing.stats), bestScore: 0, bestWave: 1, bestKills: 0 }
        : sanitizeStats(existing.stats)
      : sanitizeStats();
    const stats = incomingStats ? mergeStats(baseStats, incomingStats) : baseStats;
    if (resetBestStats) {
      stats.bestScore = 0;
      stats.bestWave = 1;
      stats.bestKills = 0;
    }

    const baseCamos = existing ? sanitizeCamos(existing.camos) : sanitizeCamos();
    let camos = baseCamos;
    if (req.body?.camos && typeof req.body.camos === 'object') {
      const incCamos = sanitizeCamos(req.body.camos as PlayerCamosData);
      const mergedUnlocked = { ...baseCamos.unlocked };
      for (const cid of CAMO_ORDER) {
        if (incCamos.unlocked[cid]) mergedUnlocked[cid] = true;
      }
      mergedUnlocked.default = true;
      camos = sanitizeCamos({ unlocked: mergedUnlocked, equipped: incCamos.equipped });
    }

    const deletedSet = new Set<string>(existing?.deletedSaveIds ?? []);
    if (Array.isArray(req.body?.deletedSaveIds)) {
      for (const id of req.body.deletedSaveIds) {
        if (typeof id === 'string' && id.length > 0) deletedSet.add(id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64));
      }
    }

    let savedRuns = existing ? sanitizeSavedRunsList(existing.savedRuns, existing.savedRun) : [];
    const incomingUpsert =
      req.body?.savedRunUpsert && typeof req.body.savedRunUpsert === 'object'
        ? sanitizeSavedRun(req.body.savedRunUpsert as SavedRunSnapshot)
        : null;
    if (incomingUpsert) {
      deletedSet.delete(incomingUpsert.id);
    }
    if (Array.isArray(req.body?.savedRuns)) {
      const incomingList = sanitizeSavedRunsList(req.body.savedRuns, null);
      savedRuns = sanitizeSavedRunsList([...incomingList, ...savedRuns]);
    }
    if (incomingUpsert) {
      savedRuns = sanitizeSavedRunsList([incomingUpsert, ...savedRuns.filter((r) => r.id !== incomingUpsert.id)]);
    }
    savedRuns = savedRuns.filter((r) => !deletedSet.has(r.id)).slice(0, MAX_SAVED_RUNS);

    const equippedTitles = Object.prototype.hasOwnProperty.call(req.body || {}, 'equippedTitles')
      ? sanitizePlayerTitles(req.body.equippedTitles)
      : Object.prototype.hasOwnProperty.call(req.body || {}, 'equippedTitle')
        ? sanitizePlayerTitles(undefined, req.body.equippedTitle)
        : sanitizePlayerTitles(existing?.equippedTitles, existing?.equippedTitle);
    const equippedTitle = equippedTitles[0] ?? null;

    const record: StoredFirebaseCloudSave = {
      uid,
      displayName,
      usernameKey,
      stats,
      camos,
      equippedTitle,
      equippedTitles,
      savedRun: savedRuns[0] ?? null,
      savedRuns,
      deletedSaveIds: Array.from(deletedSet).slice(-50),
      updatedAtMs: Date.now(),
    };
    firebaseCloudByUid.set(uid, record);
    persistFirebaseCloudStoreToDisk();

    res.json({
      ok: true,
      stats: record.stats,
      camos: record.camos,
      equippedTitle: record.equippedTitle ?? null,
      equippedTitles: record.equippedTitles ?? [],
      savedRun: record.savedRun,
      savedRuns: record.savedRuns,
      deletedSaveIds: record.deletedSaveIds,
      updatedAtMs: record.updatedAtMs,
    });
  });

  app.delete(
    '/api/firebase-sync/saved-run/:saveId',
    (req: FirebaseAuthedRequest, res: Response, next: NextFunction) => {
      void requireFirebaseAuth(req, res, next);
    },
    (req: FirebaseAuthedRequest, res: Response) => {
      const uid = req.firebaseUid;
      if (!uid) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const saveId = String(req.params.saveId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!saveId) {
        res.status(400).json({ error: 'Invalid save ID.' });
        return;
      }
      const existing = firebaseCloudByUid.get(uid);
      const deletedSet = new Set<string>(existing?.deletedSaveIds ?? []);
      deletedSet.add(saveId);
      const savedRuns = existing
        ? sanitizeSavedRunsList(existing.savedRuns, existing.savedRun).filter((r) => r.id !== saveId)
        : [];
      const preservedTitles = sanitizePlayerTitles(existing?.equippedTitles, existing?.equippedTitle);
      const record: StoredFirebaseCloudSave = {
        uid,
        displayName: existing?.displayName || 'OPERATOR',
        usernameKey: existing?.usernameKey || 'operator',
        stats: existing ? sanitizeStats(existing.stats) : sanitizeStats(),
        camos: existing ? sanitizeCamos(existing.camos) : sanitizeCamos(),
        equippedTitle: preservedTitles[0] ?? null,
        equippedTitles: preservedTitles,
        savedRun: savedRuns[0] ?? null,
        savedRuns,
        deletedSaveIds: Array.from(deletedSet).slice(-50),
        updatedAtMs: Date.now(),
      };
      firebaseCloudByUid.set(uid, record);
      persistFirebaseCloudStoreToDisk();
      res.json({
        ok: true,
        savedRun: record.savedRun,
        savedRuns: record.savedRuns,
        deletedSaveIds: record.deletedSaveIds,
      });
    }
  );
}
