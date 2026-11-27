import * as THREE from 'three';
import {
  ABILITIES,
  AbilityId,
  AMMO_MODS,
  AmmoModId,
  ARMOR_ORDER,
  ARMOR_TIERS,
  ArmorId,
  BIO_PERKS,
  BioPerkId,
  BountyState,
  CAMO_ORDER,
  CamoId,
  CAMOS,
  ControlMode,
  CoopLeaderboardEntry,
  CoopLeaderboardPlayer,
  createDefaultUnlockedCamos,
  createDefaultWeaponCamos,
  createDefaultWeaponHeadshots,
  createDefaultWeaponKills,
  DamageNumberItem,
  detectIsMobileDevice,
  DirectionalThreatArc,
  getWeaponMasteryProgress,
  getWeaponMasteryRank,
  HudSnapshot,
  isAdminDeveloper,
  MAP_NAMES,
  MYSTERY_POOL,
  NPC_ARMOR_SHOP,
  NPC_REVIVE_COST,
  NPC_UNLOCK_COST,
  NpcUpgradeStat,
  PersistentStats,
  PlayerCamosData,
  PlayerTitleId,
  sanitizePlayerTitles,
  SavedCoopPlayerSnapshot,
  SavedRunSnapshot,
  ShopTab,
  UpgradeStat,
  WEAPON_MASTERY_RANKS,
  WeaponMasteryRankDef,
  WEAPON_ORDER,
  WeaponId,
  WEAPONS,
  WeaponUpgradeState,
  ZOMBIE_TYPES,
  ZombieTypeKey,
} from './config';
import { buildWorldMaps, InteractiveDoor, WorldMaps } from './maps';
import {
  animateSwatNameplate,
  buildWeaponViewmodel,
  buildZombieMesh,
  createMineMesh,
  createPickupModel,
  createSquadMateMesh,
  createSwatPlayerMesh,
  createTurretMesh,
  disposeObjectSafe,
  SquadMateRig,
  SwatPlayerRig,
  TurretRig,
  updateSwatNameplate,
  WeaponViewRig,
  ZombieRig,
} from './models';
import {
  AdminPlayerGiftPayload,
  AdminWorldActionPayload,
  MultiplayerLobbyState,
  RemotePlayerNetState,
  ServerToClientMsg,
  SWAT_BADGE_COLORS,
  WorldSnapshotPayload,
} from './multiplayerTypes';
import { CoopNetClient } from './netClient';
import { SoundEngine } from './sound';
import { BLOOM_TEXTURES, createBloomHalo } from './textures';

const STATS_KEY = 'deadzone3d_stats_v2';
const CAMOS_STORAGE_KEY = 'dz3d_camos_v1';

interface ZombieEntity {
  id: number;
  typeKey: ZombieTypeKey;
  rig: ZombieRig;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  isBoss: boolean;
  enraged: boolean;
  walkPhase: number;
  attackCd: number;
  abilityCd: number;
  abilityIdx: number;
  hitFlash: number;
  slowTimer: number;
  burnTimer: number;
  burnTick: number;
  empStunTimer: number;
  knockVel: THREE.Vector3;
  stuckTimer: number;
  lastPos: THREE.Vector3;
  flankDir: THREE.Vector2;
  flankTimer: number;
  attackAnim: number;
  flinchTimer: number;
  leapTime: number;
  leapDur: number;
  burnFxCd: number;
}

interface DyingZombie {
  group: THREE.Group;
  vel: THREE.Vector3;
  fallDirX: number;
  fallDirZ: number;
  spinY: number;
  life: number;
  maxLife: number;
}

interface Projectile {
  kind: 'rocket' | 'grenade' | 'acid' | 'npc_rocket';
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  damage: number;
  radius: number;
  life: number;
  isPlayer: boolean;
  visualOnly?: boolean;
}

interface TransientFx {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  grow?: number;
  shrink?: boolean;
  fade?: boolean;
  easeOut?: boolean;
  vel?: THREE.Vector3;
  spinVel?: THREE.Vector3;
  gravity?: number;
  light?: THREE.PointLight;
  initialLightIntensity?: number;
}

interface PickupEntity {
  id: number;
  type: 'medkit' | 'rapid' | 'instakill' | 'double' | 'nuke' | 'ammo';
  mesh: THREE.Group;
  life: number;
  claimedCd?: number;
}

interface RemotePlayerEntity {
  id: string;
  name: string;
  titleIds: PlayerTitleId[];
  badgeColor: number;
  isHost: boolean;
  rig: SwatPlayerRig;
  equippedWeapon: WeaponId;
  equippedCamo: CamoId;
  state: RemotePlayerNetState;
  targetPos: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
  walkPhase: number;
  flashTimer: number;
}

interface MineEntity {
  id: string;
  ownerId: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  mapStage: 1 | 2 | 3;
  pendingLocalUntil?: number;
  placedAt?: number;
  resentOnce?: boolean;
}

interface TurretEntity {
  id: string;
  ownerId: string;
  rig: TurretRig;
  pos: THREE.Vector3;
  mapStage: 1 | 2 | 3;
  fireCd: number;
  flashTimer: number;
  heat: number;
  overheated: boolean;
  targetYaw: number;
  pendingLocalUntil?: number;
  placedAt?: number;
  resentOnce?: boolean;
}

export class DeadZoneEngine {
  private container: HTMLElement;
  private radarCanvas: HTMLCanvasElement | null = null;
  private dmgLayer: HTMLElement | null = null;
  private radarTick = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private playerPivot = new THREE.Group();
  private weaponHolder = new THREE.Group();
  private weaponRig: WeaponViewRig | null = null;
  private muzzleFlashGroup = new THREE.Group();
  private muzzleLight = new THREE.PointLight(0xfacc15, 0, 16, 1.5);
  private muzzleFlashTimer = 0;
  private flashlight: THREE.SpotLight;
  private flashlightFill: THREE.PointLight;
  private flashlightTarget = new THREE.Object3D();

  private world: WorldMaps;
  private sfx = new SoundEngine();

  private rafId = 0;
  private lastTime = 0;
  private hudSyncAccum = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private fps = 60;
  private disposed = false;

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private fFireDown = false;
  private pointerLocked = false;
  private dragLooking = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private yaw = 0;
  private pitch = 0;
  private velY = 0;
  private onGround = true;
  private stepAccum = 0;
  private backtickTimes: number[] = [];

  // Core game state
  private screen: HudSnapshot['screen'] = 'menu';
  private shopTab: ShopTab = 'weapons';
  private adminDevAuthorized = false;
  private devPanelOpen = false;
  private godMode = false;
  private devFlight = false;
  private devNoclip = false;
  private devSpeedMult = 1;
  private devZeroCooldowns = false;
  private devInfiniteAmmo = false;
  private devOneHitKill = false;
  private devFreezeZombies = false;
  private coopFreezeTimer = 0;
  private coopAdminFreeze = false;
  private clientTimeFrozen = false;
  private grantedGodMode = false;
  private grantedFlight = false;
  private grantedSpeedMult = 1;
  private grantedZeroCooldowns = false;
  private grantedInfiniteAmmo = false;
  private grantedOneHitKill = false;
  private mobileFlyDir: -1 | 0 | 1 = 0;
  private controlMode: ControlMode = 'auto';
  private isMobile = detectIsMobileDevice();
  private autoFire = false;
  private aimAssist = (() => {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem('dz3d_aim_assist_v1') !== '0' : true;
    } catch {
      return true;
    }
  })();
  private mobileMoveX = 0;
  private mobileMoveY = 0;
  private mobileFireDown = false;
  private mobileReviveDown = false;
  private mobileSensitivity = 1.0;
  private mobileCustomizerOpen = false;
  private lastTouchTime = 0;
  private lightQuality = 75;

  private wave = 1;
  private mapStage: 1 | 2 | 3 = 1;
  private spawnQueue: ZombieTypeKey[] = [];
  private spawnTimer = 0;
  private waveDelayTimer = 0;
  private nextEntityId = 1;

  private credits = 200;
  private score = 0;
  private kills = 0;
  private headshots = 0;
  private hp = 100;
  private maxHp = 100;
  private stamina = 100;
  private staminaExhausted = false;

  private armorId: ArmorId = 'tier0';
  private ownedArmors: Record<ArmorId, boolean> = {
    tier0: true,
    tier1: false,
    tier2: false,
    tier3: false,
    tier4: false,
    tier5: false,
    tier6: false,
    tier7: false,
  };

  private currentWeapon: WeaponId = 'p17';
  private ownedWeapons!: Record<WeaponId, boolean>;
  private weaponAmmo!: Record<WeaponId, number>;
  private weaponReserve!: Record<WeaponId, number>;
  private weaponUpgrades!: Record<WeaponId, WeaponUpgradeState>;
  private unlockedCamos: Record<CamoId, boolean> = createDefaultUnlockedCamos();
  private weaponCamos: Record<WeaponId, CamoId> = createDefaultWeaponCamos();
  private camoFireImpulse = 0;

  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadTotal = 1.35;
  private isAds = false;
  private recoilOffset = 0;
  private sustainedRecoil = 0;
  private railgunCharge = 0;
  private wasChargingRail = false;
  private equipAnim = 0;
  private meleeAnim = 0;
  private throwAnim = 0;
  private inspectAnim = 0;
  private landingDip = 0;
  private weaponSwayX = 0;
  private weaponSwayY = 0;
  private cameraShake = 0;
  private wasOnGround = true;

  private grenades = 2;
  private maxGrenades = 6;
  private ammoMod: AmmoModId = 'none';
  private ownedAmmoMods: Record<AmmoModId, boolean> = {
    none: true,
    cryo: false,
    fire: false,
    lightning: false,
  };
  private bioPerks: Record<BioPerkId, number> = { agility: 0, stamina: 0, regen: 0, scavenger: 0 };

  private equippedAbility: AbilityId | null = null;
  private ownedAbilities: Partial<Record<AbilityId, boolean>> = {};
  private abilityUpgrades: Record<AbilityId, number> = { freeze: 0, heal: 0, speed: 0, overdrive: 0 };
  private abilityActiveId: AbilityId | null = null;
  private abilityActiveTimer = 0;
  private abilityCooldownTimer = 0;

  // Deployables
  private minesOwned = 0;
  private turretsOwned = 0;
  private mines: MineEntity[] = [];
  private turrets: TurretEntity[] = [];
  private deployPreview: 'mine' | 'turret' | null = null;
  private previewMesh: THREE.Group | null = null;
  private previewValid = false;

  // Combat specials & timers
  private meleeCd = 0;
  private empCharge = 0;
  private readonly empMax = 100;
  private comboCount = 0;
  private comboTimer = 0;
  private rapidFireTimer = 0;
  private instaKillTimer = 0;
  private doubleCreditsTimer = 0;
  private flashlightOn = true;
  private docsCoverActive = false;
  private thunderTimer = 18;
  private activeProfileUid: string | null = null;
  private equippedTitles: PlayerTitleId[] = [];
  private activeSaveId = '';
  private activeRunMode: 'solo' | 'coop' = 'solo';
  private knownCoopPlayerIds = new Set<string>();
  private pausedNetSyncAccum = 0;
  private externalGateActive = true;
  private remoteCoopLoadouts = new Map<string, SavedCoopPlayerSnapshot>();
  private pendingRestoredCoopPlayers = new Map<string, SavedCoopPlayerSnapshot>();
  private restoredCoopClientIds = new Set<string>();
  private appliedCoopRestoreThisMatch = false;
  private lastCoopLoadoutSentAt = 0;
  private coopRunId: string | null = null;
  private coopPeakPlayers = new Map<string, CoopLeaderboardPlayer>();
  private cloudCallbacks: {
    onProfileChanged?: (stats: PersistentStats, camos: PlayerCamosData) => void;
    onAutoSaveRun?: (snapshot: SavedRunSnapshot) => void;
    onRunEnded?: (stats: PersistentStats, camos: PlayerCamosData, wasSolo: boolean) => void;
    onCoopLeaderboardSync?: (entry: CoopLeaderboardEntry) => void;
  } = {};

  private generateSaveId(): string {
    return `save_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  private generateDeployId(prefix: 'turret' | 'mine'): string {
    const ownerTag = (this.coopState.selfId || 'local').replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'local';
    return `${prefix}_${ownerTag}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  private getLocalOwnerId(): string {
    return this.coopState.selfId || 'local';
  }

  private isLocallyOwnedDeployable(ownerId: string | undefined): boolean {
    if (!ownerId || ownerId === 'local') return true;
    return Boolean(this.coopState.selfId && ownerId === this.coopState.selfId);
  }

  private countOwnedTurrets(): number {
    let n = 0;
    for (let i = 0; i < this.turrets.length; i++) {
      if (this.isLocallyOwnedDeployable(this.turrets[i].ownerId)) n++;
    }
    return n;
  }

  private countOwnedMines(): number {
    let n = 0;
    for (let i = 0; i < this.mines.length; i++) {
      if (this.isLocallyOwnedDeployable(this.mines[i].ownerId)) n++;
    }
    return n;
  }

  // Mystery box
  private mysteryCooldownWave = 0;
  private mysteryRolling = false;

  // Wave objective (competitive credit bonus per wave)
  private bounty:
    | (BountyState & {
        kind: 'headshots' | 'kills' | 'close' | 'streak' | 'blitz' | 'untouchable';
        wave?: number;
        damagedThisWave?: boolean;
        claimedCoop?: boolean;
      })
    | null = null;

  // UI feedback
  private toast: string | null = null;
  private toastTimer = 0;
  private outOfAmmoToastCd = 0;
  private banner: HudSnapshot['banner'] = null;
  private bannerTimer = 0;
  private damageFlash = 0;
  private hitMarkerTimer = 0;
  private hitMarkerHeadshot = false;
  private comboCredits = 0;
  private comboScore = 0;
  private comboKills = 0;
  private comboLastHeadshot = false;
  private comboDisplayTimer = 0;
  private comboResetTimer = 0;
  private comboPopupKey = 0;
  private damageNumbers: (DamageNumberItem & { ttl: number })[] = [];
  private floatingDmgNodes: Array<{
    el: HTMLDivElement;
    worldPos: THREE.Vector3;
    velY: number;
    life: number;
    maxLife: number;
  }> = [];
  private hitArcs: { sx: number; sz: number; alpha: number }[] = [];

  // Entities
  private zombies: ZombieEntity[] = [];
  private dyingZombies: DyingZombie[] = [];
  private projectiles: Projectile[] = [];
  private fxList: TransientFx[] = [];
  private pickups: PickupEntity[] = [];

  // Shared VFX geometries/materials (zero-leak transient meshes, shells, projectiles & particles)
  private readonly shellBrassGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.032, 6);
  private readonly shellShotgunGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.048, 7);
  private readonly shellBrassMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.9, roughness: 0.25 });
  private readonly shellRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.25, roughness: 0.45 });
  private readonly particleGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  private readonly beamUnitGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  private readonly explosionCoreGeo = new THREE.SphereGeometry(0.55, 14, 14);
  private readonly explosionOrbGeo = new THREE.SphereGeometry(0.85, 16, 14);
  private readonly explosionRingGeo = new THREE.TorusGeometry(0.8, 0.12, 8, 28);
  private readonly smokeGeo = new THREE.DodecahedronGeometry(0.45, 0);
  private readonly acidOrbGeo = new THREE.SphereGeometry(0.22, 8, 8);
  private readonly rocketGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8);
  private readonly npcRocketGeo = new THREE.SphereGeometry(0.14, 8, 8);
  private readonly grenadeGeo = new THREE.SphereGeometry(0.14, 10, 10);
  private readonly railVentGeo = new THREE.SphereGeometry(0.06, 6, 6);
  private readonly railFlashGeo = new THREE.SphereGeometry(0.6, 16, 16);
  private readonly railDomeGeo = new THREE.SphereGeometry(0.85, 18, 16);
  private readonly railGroundTorusGeo = new THREE.TorusGeometry(0.9, 0.14, 10, 32);
  private readonly railTiltedTorusGeo = new THREE.TorusGeometry(0.75, 0.09, 8, 28);
  private readonly shoveArcGeo = new THREE.TorusGeometry(0.85, 0.06, 6, 18, Math.PI * 0.75);
  private readonly bossRingGeo = new THREE.TorusGeometry(0.9, 0.14, 8, 28);
  private readonly railHelixGeo = DeadZoneEngine.createUnitHelixGeo();
  private readonly acidOrbMat = new THREE.MeshBasicMaterial({ color: 0x84cc16 });
  private readonly rocketMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  private readonly grenadeMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.6 });
  private readonly railHotMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly railPrimaryMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly railAuraMat = new THREE.MeshBasicMaterial({
    color: 0x0284c7,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly railFlashMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly railVentMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  private readonly sharedEngineGeos = new Set<THREE.BufferGeometry>([
    this.shellBrassGeo,
    this.shellShotgunGeo,
    this.particleGeo,
    this.beamUnitGeo,
    this.railHelixGeo,
    this.explosionCoreGeo,
    this.explosionOrbGeo,
    this.explosionRingGeo,
    this.smokeGeo,
    this.acidOrbGeo,
    this.rocketGeo,
    this.npcRocketGeo,
    this.grenadeGeo,
    this.railVentGeo,
    this.railFlashGeo,
    this.railDomeGeo,
    this.railGroundTorusGeo,
    this.railTiltedTorusGeo,
    this.shoveArcGeo,
    this.bossRingGeo,
  ]);
  private readonly sharedEngineMats = new Set<THREE.Material>([
    this.shellBrassMat,
    this.shellRedMat,
    this.acidOrbMat,
    this.rocketMat,
    this.grenadeMat,
    this.railHotMat,
    this.railPrimaryMat,
    this.railAuraMat,
    this.railFlashMat,
    this.railVentMat,
  ]);
  private readonly particleMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private readonly beamMatCache = new Map<number, THREE.MeshBasicMaterial>();

  // Pre-allocated non-allocating explosion PointLight to prevent runtime shader compilation lag
  private readonly explosionLight = new THREE.PointLight(0x38bdf8, 0, 32, 1.35);
  private explosionLightTimer = 0;
  private explosionLightMax = 0;
  private explosionLightIntensity = 0;
  private lastExplosionDmgTime = 0;
  private explosionDmgCountThisFrame = 0;

  private hudDirty = false;
  private shadowTick = 0;
  private isSoftwareGl = false;
  private radarBgGrad: CanvasGradient | null = null;
  private radarSweepGrad: CanvasGradient | null = null;
  private radarDimKey = '';

  // AI Squad Mate
  private npcRig: SquadMateRig;
  private npcWeaponRig: WeaponViewRig | null = null;
  private npc = {
    unlocked: false,
    hp: 100,
    maxHp: 100,
    armor: 0,
    maxArmor: 100,
    dmgReduction: 0,
    downed: false,
    reviveProgress: 0,
    holdPosition: false,
    equippedId: 'p17' as WeaponId,
    ownedWeapons: new Set<WeaponId>(['p17']),
    upgrades: {} as Record<string, { dmg: number; rof: number; reload: number; mag: number }>,
    magAmmo: {} as Record<string, number>,
    isReloading: false,
    reloadTimer: 0,
    reloadTotal: 1.5,
    fireCd: 0,
    flashTimer: 0,
    walkPhase: 0,
  };

  // Online Co-op Multiplayer + SWAT Police Player Models + 3rd-Person Camera
  private net: CoopNetClient;
  private coopState: MultiplayerLobbyState;
  private wasCoopHost = false;
  private remotePlayers = new Map<string, RemotePlayerEntity>();
  private localSwatRig: SwatPlayerRig;
  private localSwatWeapon: WeaponId = 'p17';
  private localSwatCamo: CamoId = 'default';
  private swatWeaponRigs = new WeakMap<SwatPlayerRig, WeaponViewRig>();
  private localSwatWalkPhase = 0;
  private localSwatFlashTimer = 0;
  private thirdPerson = false;
  private localDowned = false;
  private reviveTargetId: string | null = null;
  private reviveTargetName: string | null = null;
  private reviveTargetProgress = 0;
  private reviveSendAccum = 0;
  private revivedByProgress: { byName: string; progress: number; ttl: number } | null = null;
  private netStateAccum = 0;
  private netSnapshotAccum = 0;
  private flowUpdateAccum = 99;
  private lastFlowX = 999;
  private lastFlowZ = 999;
  private teamGameOverSent = false;

  private stats: PersistentStats = this.loadStats();

  // Reusable math scratch (zero per-frame allocations)
  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpV3 = new THREE.Vector3();
  private readonly tmpV4 = new THREE.Vector3();
  private readonly tmpV5 = new THREE.Vector3();
  private readonly tmpV6 = new THREE.Vector3();
  private readonly tmpV7 = new THREE.Vector3();
  private readonly tmpV8 = new THREE.Vector3();
  private readonly tmpV9 = new THREE.Vector3();
  private readonly tmpV10 = new THREE.Vector3();
  private readonly tmpUnitUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpUnitFwd = new THREE.Vector3(0, 0, -1);
  private readonly tmpUnitPosZ = new THREE.Vector3(0, 0, 1);
  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpQ2 = new THREE.Quaternion();
  private readonly raycaster = new THREE.Raycaster();
  private readonly flowScratch = { x: 0, z: 0 };
  private readonly zombieIdsScratch = new Set<number>();
  private readonly zombieByIdScratch = new Map<number, ZombieEntity>();
  private readonly pickupIdsScratch = new Set<number>();

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Detect software WebGL (SwiftShader/llvmpipe/WARP) safely and release probe context immediately
    try {
      const probe = document.createElement('canvas');
      const gl = (probe.getContext('webgl2') || probe.getContext('webgl')) as WebGLRenderingContext | null;
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const rendererStr = dbg
          ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
          : String(gl.getParameter(gl.RENDERER) || '');
        this.isSoftwareGl = /SwiftShader|llvmpipe|Software Rasterizer|WARP/i.test(rendererStr);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      this.isSoftwareGl = false;
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, container.clientWidth / Math.max(1, container.clientHeight), 0.05, 220);

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.isSoftwareGl, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    container.appendChild(this.renderer.domElement);

    // Player rig & camera
    this.playerPivot.position.set(0, 0, 12);
    this.camera.position.set(0, 1.72, 0);
    this.playerPivot.add(this.camera);
    this.scene.add(this.playerPivot);

    // Weapon holder + muzzle flash + flashlight
    this.weaponHolder.position.set(0.24, -0.22, -0.42);
    this.camera.add(this.weaponHolder);

    // Volumetric cone muzzle flash + amber bloom halo + dynamic muzzle PointLight
    const flashCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.28, 7),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 })
    );
    flashCone.rotation.x = -Math.PI / 2;
    flashCone.position.z = -0.11;
    const flashHalo = createBloomHalo(BLOOM_TEXTURES.amber, 0.52, 0.92);
    this.muzzleFlashGroup.add(flashCone, flashHalo, this.muzzleLight);
    this.muzzleFlashGroup.visible = false;
    this.weaponHolder.add(this.muzzleFlashGroup);

    // High-output directional tactical flashlight + close-range fill light tracking camera aim
    this.flashlight = new THREE.SpotLight(0xfffbeb, 85, 92, Math.PI / 4.2, 0.52, 1.05);
    this.flashlight.position.set(0.14, -0.1, -0.15);
    this.flashlightTarget.position.set(0, -0.04, -18);
    this.flashlightFill = new THREE.PointLight(0xf8fafc, 7.5, 16, 1.25);
    this.flashlightFill.position.set(0, -0.05, -0.65);
    this.camera.add(this.flashlight, this.flashlightTarget, this.flashlightFill);
    this.flashlight.target = this.flashlightTarget;

    // Build all 3 maps
    this.world = buildWorldMaps(this.scene, this.renderer);
    this.world.setLightQuality(this.lightQuality);
    if (this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = false;
      this.world.dirLight.castShadow = false;
    }

    // Build AI Squad Mate (hidden until unlocked)
    this.npcRig = createSquadMateMesh();
    this.npcRig.group.visible = false;
    this.scene.add(this.npcRig.group);

    // Online Co-op Network Client + Local SWAT Police Model (for 3rd-person / downed view)
    this.net = new CoopNetClient(
      (lobby) => this.handleLobbyUpdate(lobby),
      (msg) => this.handleNetworkMsg(msg)
    );
    this.coopState = this.net.state;
    this.localSwatRig = createSwatPlayerMesh(this.coopState.selfName || 'SWAT-1', SWAT_BADGE_COLORS[0], false);
    this.localSwatRig.group.visible = false;
    this.scene.add(this.localSwatRig.group);
    this.scene.add(this.explosionLight);
    this.loadCamoProgress();
    this.localSwatCamo = this.weaponCamos.p17;
    this.setSwatRigWeapon(this.localSwatRig, 'p17', this.localSwatCamo);

    this.resetWeaponState();
    this.equipWeapon('p17', true);
    this.rebuildNpcWeaponMesh();

    this.bindEvents();
    this.emitHud();
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private static createUnitHelixGeo(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const indices: number[] = [];
    const segments = 48;
    const turns = 4;
    const ribbonWidth = 0.09;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = t * Math.PI * 2 * turns;
      const env = Math.sin(t * Math.PI);
      const r = env;
      const y = t;
      const cx = Math.cos(angle) * r;
      const cz = Math.sin(angle) * r;
      positions.push(cx - ribbonWidth * Math.sin(angle), y, cz + ribbonWidth * Math.cos(angle));
      positions.push(cx + ribbonWidth * Math.sin(angle), y, cz - ribbonWidth * Math.cos(angle));
      if (i < segments) {
        const v = i * 2;
        indices.push(v, v + 1, v + 2);
        indices.push(v + 1, v + 3, v + 2);
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private getBeamMaterial(colorHex: number): THREE.MeshBasicMaterial {
    let mat = this.beamMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.beamMatCache.set(colorHex, mat);
      this.sharedEngineMats.add(mat);
    }
    return mat;
  }

  private triggerExplosionLight(pos: THREE.Vector3, colorHex: number, radius: number, intensity: number, duration = 0.38): void {
    this.explosionLight.position.set(pos.x, pos.y + 0.9, pos.z);
    this.explosionLight.color.setHex(colorHex);
    this.explosionLight.distance = Math.max(16, radius * 2.4);
    this.explosionLightMax = duration;
    this.explosionLightTimer = duration;
    this.explosionLightIntensity = intensity;
    this.explosionLight.intensity = intensity;
  }

  private disposeTransientObject(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry && !this.sharedEngineGeos.has(mesh.geometry)) {
          mesh.geometry.dispose();
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (m && !this.sharedEngineMats.has(m)) {
            m.dispose();
          }
        }
      }
    });
  }

  public setRadarCanvas(canvas: HTMLCanvasElement | null): void {
    this.radarCanvas = canvas;
    if (canvas && this.screen === 'playing') this.drawRadar();
  }

  public setDamageLayer(el: HTMLElement | null): void {
    if (this.dmgLayer !== el) {
      this.clearFloatingDamage();
      this.dmgLayer = el;
    }
  }

  private clearFloatingDamage(): void {
    for (const fn of this.floatingDmgNodes) fn.el.remove();
    this.floatingDmgNodes = [];
  }

  private spawnFloatingDamage(worldPos: THREE.Vector3, dmg: number, isHeadshot: boolean, isExplosion: boolean): void {
    if (!this.dmgLayer || dmg <= 0) return;
    if (isExplosion) {
      const now = performance.now();
      if (now - this.lastExplosionDmgTime < 50) {
        this.explosionDmgCountThisFrame++;
        if (this.explosionDmgCountThisFrame > 4) return;
      } else {
        this.lastExplosionDmgTime = now;
        this.explosionDmgCountThisFrame = 1;
      }
    }
    if (this.floatingDmgNodes.length >= 28) {
      const oldest = this.floatingDmgNodes.shift();
      oldest?.el.remove();
    }
    const el = document.createElement('div');
    el.className = 'fixed top-0 left-0 pointer-events-none font-display font-black select-none will-change-transform whitespace-nowrap';
    el.style.textShadow = '0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)';
    if (isHeadshot) {
      el.style.color = '#fcd34d';
      el.style.fontSize = '19px';
      el.textContent = `-${dmg} CRIT`;
    } else if (isExplosion) {
      el.style.color = '#fb923c';
      el.style.fontSize = '18px';
      el.textContent = `-${dmg} BLAST`;
    } else {
      el.style.color = '#f87171';
      el.style.fontSize = '15px';
      el.textContent = `-${dmg}`;
    }
    this.dmgLayer.appendChild(el);
    this.floatingDmgNodes.push({
      el,
      worldPos: worldPos.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.25 + Math.random() * 0.22, (Math.random() - 0.5) * 0.45)
      ),
      velY: isHeadshot ? 1.85 : 1.35,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  private updateFloatingDamage(dt: number): void {
    if (this.floatingDmgNodes.length === 0) return;
    this.camera.updateMatrixWorld();
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    for (let i = this.floatingDmgNodes.length - 1; i >= 0; i--) {
      const fn = this.floatingDmgNodes[i];
      fn.life -= dt;
      if (fn.life <= 0) {
        fn.el.remove();
        this.floatingDmgNodes.splice(i, 1);
        continue;
      }
      fn.worldPos.y += fn.velY * dt;
      fn.velY = Math.max(0.2, fn.velY - dt * 1.4);
      const p = this.tmpV1.copy(fn.worldPos).project(this.camera);
      if (p.z > 1) {
        fn.el.style.opacity = '0';
        continue;
      }
      const sx = (p.x * 0.5 + 0.5) * w;
      const sy = (-p.y * 0.5 + 0.5) * h;
      const t = fn.life / fn.maxLife;
      const scale = t > 0.82 ? 1.2 : 0.85 + t * 0.22;
      fn.el.style.opacity = String(Math.min(1, t * 2.2));
      fn.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
    }
  }

  private loadStats(): PersistentStats {
    const defaultKills = createDefaultWeaponKills();
    const defaultHeadshots = createDefaultWeaponHeadshots();
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          bestScore: 0,
          bestWave: 1,
          bestKills: 0,
          totalKills: 0,
          gamesPlayed: 0,
          ...parsed,
          weaponKills: { ...defaultKills, ...(parsed.weaponKills || {}) },
          weaponHeadshots: { ...defaultHeadshots, ...(parsed.weaponHeadshots || {}) },
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      bestScore: 0,
      bestWave: 1,
      bestKills: 0,
      totalKills: 0,
      gamesPlayed: 0,
      weaponKills: defaultKills,
      weaponHeadshots: defaultHeadshots,
    };
  }

  public setCloudCallbacks(callbacks: {
    onProfileChanged?: (stats: PersistentStats, camos: PlayerCamosData) => void;
    onAutoSaveRun?: (snapshot: SavedRunSnapshot) => void;
    onRunEnded?: (stats: PersistentStats, camos: PlayerCamosData, wasSolo: boolean) => void;
    onCoopLeaderboardSync?: (entry: CoopLeaderboardEntry) => void;
  }): void {
    this.cloudCallbacks = callbacks;
  }

  public applyCloudProfile(
    uid: string,
    displayName: string,
    stats: PersistentStats,
    camos: PlayerCamosData,
    equippedTitle?: PlayerTitleId | null,
    equippedTitles?: PlayerTitleId[]
  ): void {
    this.activeProfileUid = uid;
    this.equippedTitles = sanitizePlayerTitles(equippedTitles, equippedTitle);
    this.net.setTitleIds(this.equippedTitles);
    this.adminDevAuthorized = Boolean(uid) && isAdminDeveloper(displayName);
    if (!this.adminDevAuthorized) {
      this.resetAllDevCheats(true);
    }
    const defaultKills = createDefaultWeaponKills();
    const defaultHeadshots = createDefaultWeaponHeadshots();
    this.stats = {
      bestScore: Math.max(0, Math.floor(stats.bestScore || 0)),
      bestWave: Math.max(1, Math.floor(stats.bestWave || 1)),
      bestKills: Math.max(0, Math.floor(stats.bestKills || 0)),
      totalKills: Math.max(0, Math.floor(stats.totalKills || 0)),
      gamesPlayed: Math.max(0, Math.floor(stats.gamesPlayed || 0)),
      weaponKills: { ...defaultKills, ...(stats.weaponKills || {}) },
      weaponHeadshots: { ...defaultHeadshots, ...(stats.weaponHeadshots || {}) },
    };

    const unlocked = createDefaultUnlockedCamos();
    for (const cid of CAMO_ORDER) {
      if (camos.unlocked?.[cid]) unlocked[cid] = true;
    }
    unlocked.default = true;
    const equipped = createDefaultWeaponCamos();
    for (const wid of WEAPON_ORDER) {
      const c = camos.equipped?.[wid];
      if (c && c in CAMOS && unlocked[c]) equipped[wid] = c;
    }
    this.unlockedCamos = unlocked;
    this.weaponCamos = equipped;
    this.checkCamoMilestones(true);

    this.setCallsign(displayName);
    this.equipWeapon(this.currentWeapon, true);
    this.emitHud();
  }

  public setEquippedTitles(titleIds: PlayerTitleId[]): void {
    this.equippedTitles = sanitizePlayerTitles(titleIds);
    this.net.setTitleIds(this.equippedTitles);
    this.syncLocalSwatNameplate();
    this.emitHud();
  }

  public setEquippedTitle(titleId: PlayerTitleId | null): void {
    this.setEquippedTitles(titleId ? [titleId] : []);
  }

  public resetProfileSession(): void {
    this.activeProfileUid = null;
    this.equippedTitles = [];
    this.net.setTitleIds([]);
    this.adminDevAuthorized = false;
    this.resetAllDevCheats(true);
    this.resetGrantedPowers();
    if (this.coopState.roomCode) {
      this.net.leaveRoom();
    }
    this.returnToMenu();
    this.stats = {
      bestScore: 0,
      bestWave: 1,
      bestKills: 0,
      totalKills: 0,
      gamesPlayed: 0,
      weaponKills: createDefaultWeaponKills(),
      weaponHeadshots: createDefaultWeaponHeadshots(),
    };
    this.unlockedCamos = createDefaultUnlockedCamos();
    this.weaponCamos = createDefaultWeaponCamos();
    this.setCallsign('SWAT-1');
    this.emitHud();
  }

  public syncCareerStats(stats: PersistentStats): void {
    const defaultKills = createDefaultWeaponKills();
    const defaultHeadshots = createDefaultWeaponHeadshots();
    const nextWeaponKills = { ...defaultKills, ...(this.stats.weaponKills || {}) };
    const nextWeaponHeadshots = { ...defaultHeadshots, ...(this.stats.weaponHeadshots || {}) };
    for (const wid of WEAPON_ORDER) {
      nextWeaponKills[wid] = Math.max(nextWeaponKills[wid] ?? 0, Math.floor(stats.weaponKills?.[wid] ?? 0));
      nextWeaponHeadshots[wid] = Math.max(
        nextWeaponHeadshots[wid] ?? 0,
        Math.floor(stats.weaponHeadshots?.[wid] ?? 0)
      );
    }
    this.stats = {
      bestScore: Math.max(this.stats.bestScore, Math.floor(stats.bestScore || 0)),
      bestWave: Math.max(this.stats.bestWave, Math.floor(stats.bestWave || 1)),
      bestKills: Math.max(this.stats.bestKills, Math.floor(stats.bestKills || 0)),
      totalKills: Math.max(this.stats.totalKills, Math.floor(stats.totalKills || 0)),
      gamesPlayed: Math.max(this.stats.gamesPlayed, Math.floor(stats.gamesPlayed || 0)),
      weaponKills: nextWeaponKills,
      weaponHeadshots: nextWeaponHeadshots,
    };
    this.emitHud();
  }

  public resetLeaderboardBestStats(): void {
    this.stats = {
      ...this.stats,
      bestScore: 0,
      bestWave: 1,
      bestKills: 0,
    };
    this.score = 0;
    this.emitHud();
  }

  public exportProfileProgress(): { stats: PersistentStats; camos: PlayerCamosData } {
    this.stats.bestScore = Math.max(this.stats.bestScore, Math.floor(this.score));
    this.stats.bestWave = Math.max(this.stats.bestWave, Math.floor(this.wave));
    this.stats.bestKills = Math.max(this.stats.bestKills, Math.floor(this.kills));
    return {
      stats: {
        bestScore: this.stats.bestScore,
        bestWave: this.stats.bestWave,
        bestKills: this.stats.bestKills,
        totalKills: this.stats.totalKills,
        gamesPlayed: this.stats.gamesPlayed,
        weaponKills: { ...createDefaultWeaponKills(), ...(this.stats.weaponKills || {}) },
        weaponHeadshots: { ...createDefaultWeaponHeadshots(), ...(this.stats.weaponHeadshots || {}) },
      },
      camos: {
        unlocked: { ...this.unlockedCamos },
        equipped: { ...this.weaponCamos },
      },
    };
  }

  private normalizeCoopKey(raw: string): string {
    return (
      raw
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_')
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 20) || 'swat'
    );
  }

  private exportLocalCoopPlayerSnapshot(): SavedCoopPlayerSnapshot {
    const weaponUpgrades = {} as Record<WeaponId, WeaponUpgradeState>;
    for (const wid of WEAPON_ORDER) {
      weaponUpgrades[wid] = { ...this.weaponUpgrades[wid] };
    }
    const rawName = (this.coopState.selfName || 'SWAT').trim().slice(0, 18) || 'SWAT';
    return {
      name: rawName,
      usernameKey: this.normalizeCoopKey(rawName),
      credits: Math.max(0, Math.floor(this.credits)),
      score: Math.max(0, Math.floor(this.score)),
      kills: Math.max(0, Math.floor(this.kills)),
      headshots: Math.max(0, Math.floor(this.headshots)),
      hp: Math.max(1, Math.min(this.maxHp, Math.round(this.hp))),
      maxHp: Math.max(100, Math.round(this.maxHp)),
      armorId: this.armorId,
      ownedArmors: { ...this.ownedArmors },
      currentWeapon: this.currentWeapon,
      ownedWeapons: { ...this.ownedWeapons },
      weaponAmmo: { ...this.weaponAmmo },
      weaponReserve: { ...this.weaponReserve },
      weaponUpgrades,
      bioPerks: { ...this.bioPerks },
      ammoMod: this.ammoMod,
      ownedAmmoMods: { ...this.ownedAmmoMods },
      equippedAbility: this.equippedAbility,
      ownedAbilities: { ...this.ownedAbilities },
      abilityUpgrades: { ...this.abilityUpgrades },
      grenades: Math.max(0, Math.floor(this.grenades)),
      maxGrenades: Math.max(1, Math.floor(this.maxGrenades)),
      minesOwned: Math.max(0, Math.floor(this.minesOwned + this.countOwnedMines())),
      turretsOwned: Math.max(0, Math.floor(this.turretsOwned + this.countOwnedTurrets())),
      empCharge: Math.max(0, Math.min(this.empMax, Math.floor(this.empCharge))),
    };
  }

  private createDefaultCoopPlayerSnapshot(name: string, overrides?: Partial<SavedCoopPlayerSnapshot>): SavedCoopPlayerSnapshot {
    const weaponAmmo = {} as Record<WeaponId, number>;
    const weaponReserve = {} as Record<WeaponId, number>;
    const ownedWeapons = {} as Record<WeaponId, boolean>;
    const weaponUpgrades = {} as Record<WeaponId, WeaponUpgradeState>;
    for (const wid of WEAPON_ORDER) {
      const w = WEAPONS[wid];
      ownedWeapons[wid] = wid === 'p17';
      weaponAmmo[wid] = w.magSize;
      weaponReserve[wid] = w.maxReserve;
      weaponUpgrades[wid] = { damage: 0, fireRate: 0, magSize: 0, reloadTime: 0, recoil: 0, range: 0 };
    }
    const ownedArmors = {} as Record<ArmorId, boolean>;
    for (const aid of ARMOR_ORDER) {
      ownedArmors[aid] = aid === 'tier0';
    }
    const cleanName = name.trim().slice(0, 18) || 'SWAT';
    return {
      name: cleanName,
      usernameKey: this.normalizeCoopKey(cleanName),
      credits: 200,
      score: 0,
      kills: 0,
      headshots: 0,
      hp: 100,
      maxHp: 100,
      armorId: 'tier0',
      ownedArmors,
      currentWeapon: 'p17',
      ownedWeapons,
      weaponAmmo,
      weaponReserve,
      weaponUpgrades,
      bioPerks: { agility: 0, stamina: 0, regen: 0, scavenger: 0 },
      ammoMod: 'none',
      ownedAmmoMods: { none: true, cryo: false, fire: false, lightning: false },
      equippedAbility: null,
      ownedAbilities: {},
      abilityUpgrades: { freeze: 0, heal: 0, speed: 0, overdrive: 0 },
      grenades: 2,
      maxGrenades: 6,
      minesOwned: 0,
      turretsOwned: 0,
      empCharge: 0,
      ...overrides,
    };
  }

  private applyRestoredCoopPlayerSnapshot(saved: SavedCoopPlayerSnapshot): void {
    this.credits = Math.max(0, Math.floor(saved.credits));
    this.score = Math.max(0, Math.floor(saved.score));
    this.kills = Math.max(0, Math.floor(saved.kills));
    this.headshots = Math.max(0, Math.floor(saved.headshots));

    for (const aid of ARMOR_ORDER) {
      this.ownedArmors[aid] = aid === 'tier0' ? true : Boolean(saved.ownedArmors?.[aid]);
    }
    this.armorId = saved.armorId && this.ownedArmors[saved.armorId] ? saved.armorId : 'tier0';
    this.bioPerks = {
      agility: Math.max(0, Math.min(BIO_PERKS.agility.maxLv, Math.floor(saved.bioPerks?.agility || 0))),
      stamina: Math.max(0, Math.min(BIO_PERKS.stamina.maxLv, Math.floor(saved.bioPerks?.stamina || 0))),
      regen: Math.max(0, Math.min(BIO_PERKS.regen.maxLv, Math.floor(saved.bioPerks?.regen || 0))),
      scavenger: Math.max(0, Math.min(BIO_PERKS.scavenger.maxLv, Math.floor(saved.bioPerks?.scavenger || 0))),
    };
    this.ownedAmmoMods = {
      none: true,
      cryo: Boolean(saved.ownedAmmoMods?.cryo),
      fire: Boolean(saved.ownedAmmoMods?.fire),
      lightning: Boolean(saved.ownedAmmoMods?.lightning),
    };
    this.ammoMod = saved.ammoMod && this.ownedAmmoMods[saved.ammoMod] ? saved.ammoMod : 'none';
    this.ownedAbilities = { ...(saved.ownedAbilities || {}) };
    this.abilityUpgrades = {
      freeze: Math.max(0, Math.floor(saved.abilityUpgrades?.freeze || 0)),
      heal: Math.max(0, Math.floor(saved.abilityUpgrades?.heal || 0)),
      speed: Math.max(0, Math.floor(saved.abilityUpgrades?.speed || 0)),
      overdrive: Math.max(0, Math.floor(saved.abilityUpgrades?.overdrive || 0)),
    };
    this.equippedAbility =
      saved.equippedAbility && this.ownedAbilities[saved.equippedAbility] ? saved.equippedAbility : null;
    this.abilityActiveId = null;
    this.abilityActiveTimer = 0;
    this.abilityCooldownTimer = 0;

    for (const wid of WEAPON_ORDER) {
      const w = WEAPONS[wid];
      this.ownedWeapons[wid] = wid === 'p17' ? true : Boolean(saved.ownedWeapons?.[wid]);
      const u = saved.weaponUpgrades?.[wid];
      this.weaponUpgrades[wid] = {
        damage: Math.max(0, Math.floor(u?.damage || 0)),
        fireRate: Math.max(0, Math.floor(u?.fireRate || 0)),
        magSize: Math.max(0, Math.floor(u?.magSize || 0)),
        reloadTime: Math.max(0, Math.floor(u?.reloadTime || 0)),
        recoil: Math.max(0, Math.floor(u?.recoil || 0)),
        range: Math.max(0, Math.floor(u?.range || 0)),
      };
      const ws = this.getWeaponStats(wid);
      this.weaponAmmo[wid] = Math.max(0, Math.min(ws.magSize, Math.floor(saved.weaponAmmo?.[wid] ?? w.magSize)));
      this.weaponReserve[wid] = Math.max(
        0,
        Math.min(ws.maxReserve, Math.floor(saved.weaponReserve?.[wid] ?? w.maxReserve))
      );
    }

    const armorDef = ARMOR_TIERS[this.armorId];
    const computedMaxHp = Math.max(100, armorDef.maxHp + this.bioPerks.regen * 15);
    this.maxHp = Math.max(computedMaxHp, Math.round(saved.maxHp || computedMaxHp));
    this.hp = Math.max(1, Math.min(this.maxHp, Math.round(saved.hp || this.maxHp)));
    this.localDowned = false;
    this.maxGrenades = Math.max(6, 6 + Math.floor(this.bioPerks.scavenger / 2), Math.floor(saved.maxGrenades || 6));
    this.grenades = Math.max(0, Math.min(this.maxGrenades, Math.floor(saved.grenades ?? 2)));
    this.minesOwned = Math.max(0, Math.floor(saved.minesOwned || 0));
    this.turretsOwned = Math.max(0, Math.floor(saved.turretsOwned || 0));
    this.empCharge = Math.max(0, Math.min(this.empMax, Math.floor(saved.empCharge || 0)));

    const targetWeapon =
      saved.currentWeapon && this.ownedWeapons[saved.currentWeapon] ? saved.currentWeapon : 'p17';
    this.equipWeapon(targetWeapon, true);
    this.sendLocalNetState(false);
    this.sendLocalCoopLoadout(true);
    this.showBanner('CO-OP DATA RESTORED', `Restored ${this.score.toLocaleString()} Pts & $${this.credits.toLocaleString()} Credits!`, 'cyan');
    this.emitHud();
  }

  private sendLocalCoopLoadout(force = false): void {
    if (!this.isCoopClient()) return;
    const now = performance.now();
    if (!force && now - this.lastCoopLoadoutSentAt < 2200) return;
    this.lastCoopLoadoutSentAt = now;
    this.net.send({
      type: 'coop:player_loadout',
      loadout: this.exportLocalCoopPlayerSnapshot(),
    });
  }

  private recordCoopPeakPlayers(): void {
    if (!this.isCoopActive() || !this.isCoopHost()) return;
    const hostName = (this.coopState.selfName || 'SWAT-1').trim().slice(0, 18) || 'SWAT-1';
    const hostKey = this.normalizeCoopKey(hostName);
    const prevHost = this.coopPeakPlayers.get(hostKey);
    this.coopPeakPlayers.set(hostKey, {
      name: hostName,
      usernameKey: hostKey,
      isHost: true,
      score: Math.max(prevHost?.score ?? 0, Math.floor(this.score)),
      kills: Math.max(prevHost?.kills ?? 0, Math.floor(this.kills)),
      headshots: Math.max(prevHost?.headshots ?? 0, Math.floor(this.headshots)),
      credits: Math.max(0, Math.floor(this.credits)),
      titleIds: sanitizePlayerTitles(this.equippedTitles),
    });

    for (const p of this.coopState.players) {
      if (p.id === this.coopState.selfId) continue;
      const key = this.normalizeCoopKey(p.name);
      const rp = this.remotePlayers.get(p.id);
      const cached = this.remoteCoopLoadouts.get(key);
      const prev = this.coopPeakPlayers.get(key);
      const liveScore = Math.floor(rp?.state.score ?? p.score ?? cached?.score ?? 0);
      const liveKills = Math.floor(rp?.state.kills ?? p.kills ?? cached?.kills ?? 0);
      const liveHeadshots = Math.floor(rp?.state.headshots ?? p.headshots ?? cached?.headshots ?? 0);
      const liveCredits = Math.floor(rp?.state.credits ?? p.credits ?? cached?.credits ?? 200);
      const titles = sanitizePlayerTitles(rp?.titleIds ?? p.titleIds, p.titleId);
      this.coopPeakPlayers.set(key, {
        name: p.name.trim().slice(0, 18) || 'SWAT',
        usernameKey: key,
        isHost: false,
        score: Math.max(prev?.score ?? 0, liveScore),
        kills: Math.max(prev?.kills ?? 0, liveKills),
        headshots: Math.max(prev?.headshots ?? 0, liveHeadshots),
        credits: liveCredits,
        titleIds: titles.length > 0 ? titles : prev?.titleIds ?? [],
      });
    }
  }

  private syncCoopLeaderboardIfEligible(): void {
    if (!this.isCoopActive() || !this.isCoopHost()) return;
    this.recordCoopPeakPlayers();
    const players = Array.from(this.coopPeakPlayers.values())
      .sort((a, b) => {
        if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
        return b.score - a.score;
      })
      .slice(0, 4);
    if (players.length < 2) return;
    const combinedScore = players.reduce((sum, p) => sum + p.score, 0);
    if (combinedScore <= 0) return;
    if (!this.coopRunId) {
      this.coopRunId = `coop_${this.coopState.roomCode || 'run'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }
    const combinedKills = players.reduce((sum, p) => sum + p.kills, 0);
    const combinedHeadshots = players.reduce((sum, p) => sum + p.headshots, 0);
    const hostName = (this.coopState.selfName || 'OPERATOR').trim().slice(0, 18) || 'OPERATOR';
    const entry: CoopLeaderboardEntry = {
      id: this.coopRunId,
      hostUid: this.activeProfileUid || this.coopState.selfId || 'host',
      hostName,
      playerCount: players.length,
      wave: Math.max(1, Math.floor(this.wave)),
      mapStage: this.mapStage,
      combinedScore,
      combinedKills,
      combinedHeadshots,
      players,
      updatedAtMs: Date.now(),
    };
    this.cloudCallbacks.onCoopLeaderboardSync?.(entry);
  }

  private collectSavedCoopTeammates(): SavedCoopPlayerSnapshot[] {
    if (!this.isCoopActive() && this.activeRunMode !== 'coop') return [];
    const byKey = new Map<string, SavedCoopPlayerSnapshot>();
    const hostKey = this.normalizeCoopKey(this.coopState.selfName || 'SWAT-1');

    // Keep any pending restored players that haven't rejoined yet so re-saving doesn't drop them
    for (const [k, snap] of this.pendingRestoredCoopPlayers.entries()) {
      if (k !== hostKey) {
        byKey.set(k, snap);
      }
    }

    // Merge live connected teammates
    for (const p of this.coopState.players) {
      if (p.id === this.coopState.selfId) continue;
      const key = this.normalizeCoopKey(p.name);
      const rp = this.remotePlayers.get(p.id);
      const base =
        this.remoteCoopLoadouts.get(key) ||
        byKey.get(key) ||
        this.createDefaultCoopPlayerSnapshot(p.name);
      const liveArmor = rp?.state.armorId ?? base.armorId;
      const liveWeapon = rp?.state.weapon ?? base.currentWeapon;
      byKey.set(key, {
        ...base,
        name: p.name.trim().slice(0, 18) || base.name,
        usernameKey: key,
        credits: Math.max(0, Math.floor(rp?.state.credits ?? p.credits ?? base.credits)),
        score: Math.max(0, Math.floor(rp?.state.score ?? p.score ?? base.score)),
        kills: Math.max(0, Math.floor(rp?.state.kills ?? p.kills ?? base.kills)),
        headshots: Math.max(0, Math.floor(rp?.state.headshots ?? p.headshots ?? base.headshots)),
        hp: Math.max(1, Math.round(rp?.state.hp ?? p.hp ?? base.hp)),
        maxHp: Math.max(100, Math.round(rp?.state.maxHp ?? p.maxHp ?? base.maxHp)),
        armorId: liveArmor,
        ownedArmors: { ...base.ownedArmors, [liveArmor]: true },
        currentWeapon: liveWeapon,
        ownedWeapons: { ...base.ownedWeapons, [liveWeapon]: true },
      });
    }

    return Array.from(byKey.values()).slice(0, 4);
  }

  public exportSavedRun(): SavedRunSnapshot | null {
    const isCoop = this.isCoopActive() || this.activeRunMode === 'coop' || Boolean(this.coopState.roomCode);
    if (this.isCoopClient() || (this.coopState.roomCode && !this.coopState.isHost)) return null;
    if (this.screen !== 'playing' && this.screen !== 'paused' && this.screen !== 'shop' && this.screen !== 'npc') {
      return null;
    }
    if (!this.activeSaveId) {
      this.activeSaveId = this.generateSaveId();
    }
    if (isCoop) {
      this.syncCoopLeaderboardIfEligible();
    }
    const weaponUpgrades = {} as Record<WeaponId, WeaponUpgradeState>;
    for (const wid of WEAPON_ORDER) {
      weaponUpgrades[wid] = { ...this.weaponUpgrades[wid] };
    }
    const npcUpgrades: Record<string, { dmg: number; rof: number; reload: number; mag: number }> = {};
    for (const [k, v] of Object.entries(this.npc.upgrades)) {
      npcUpgrades[k] = { ...v };
    }
    const coopTeammates = isCoop ? this.collectSavedCoopTeammates() : [];
    const savedPlayerCount = isCoop
      ? Math.max(1, Math.min(4, Math.max(this.coopState.players.length, coopTeammates.length + 1)))
      : 1;
    return {
      id: this.activeSaveId,
      mode: isCoop ? 'coop' : 'solo',
      coopPlayerCount: savedPlayerCount,
      coopRoomCode: isCoop ? this.coopState.roomCode : null,
      ...(coopTeammates.length > 0 ? { coopPlayers: coopTeammates } : {}),
      wave: Math.max(1, Math.floor(this.wave)),
      mapStage: this.mapStage,
      credits: Math.max(0, Math.floor(this.credits)),
      score: Math.max(0, Math.floor(this.score)),
      kills: Math.max(0, Math.floor(this.kills)),
      headshots: Math.max(0, Math.floor(this.headshots)),
      hp: Math.max(1, Math.min(this.maxHp, Math.round(this.hp))),
      maxHp: Math.max(100, Math.round(this.maxHp)),
      armorId: this.armorId,
      ownedArmors: { ...this.ownedArmors },
      currentWeapon: this.currentWeapon,
      ownedWeapons: { ...this.ownedWeapons },
      weaponAmmo: { ...this.weaponAmmo },
      weaponReserve: { ...this.weaponReserve },
      weaponUpgrades,
      bioPerks: { ...this.bioPerks },
      ammoMod: this.ammoMod,
      ownedAmmoMods: { ...this.ownedAmmoMods },
      equippedAbility: this.equippedAbility,
      ownedAbilities: { ...this.ownedAbilities },
      abilityUpgrades: { ...this.abilityUpgrades },
      grenades: Math.max(0, Math.floor(this.grenades)),
      maxGrenades: Math.max(1, Math.floor(this.maxGrenades)),
      minesOwned: Math.max(0, Math.floor(this.minesOwned + this.countOwnedMines())),
      turretsOwned: Math.max(0, Math.floor(this.turretsOwned + this.countOwnedTurrets())),
      empCharge: Math.max(0, Math.min(this.empMax, Math.floor(this.empCharge))),
      npc: {
        unlocked: this.npc.unlocked,
        hp: Math.max(1, Math.round(this.npc.hp)),
        maxHp: Math.max(100, Math.round(this.npc.maxHp)),
        armor: Math.max(0, Math.round(this.npc.armor)),
        maxArmor: Math.max(100, Math.round(this.npc.maxArmor)),
        dmgReduction: this.npc.dmgReduction,
        holdPosition: this.npc.holdPosition,
        equippedId: this.npc.equippedId,
        ownedWeapons: Array.from(this.npc.ownedWeapons),
        upgrades: npcUpgrades,
        magAmmo: { ...this.npc.magAmmo },
      },
      savedAt: new Date().toISOString(),
    };
  }

  private saveStats(): void {
    this.stats.bestScore = Math.max(this.stats.bestScore, Math.floor(this.score));
    this.stats.bestWave = Math.max(this.stats.bestWave, this.wave);
    this.stats.bestKills = Math.max(this.stats.bestKills, this.kills);
    if (!this.activeProfileUid) {
      try {
        localStorage.setItem(STATS_KEY, JSON.stringify(this.stats));
      } catch {
        // ignore
      }
    } else {
      const exported = this.exportProfileProgress();
      this.cloudCallbacks.onProfileChanged?.(exported.stats, exported.camos);
    }
  }

  public recordWeaponKill(weaponId: WeaponId, isHeadshot: boolean): void {
    if (!this.stats.weaponKills) this.stats.weaponKills = createDefaultWeaponKills();
    if (!this.stats.weaponHeadshots) this.stats.weaponHeadshots = createDefaultWeaponHeadshots();

    const oldKills = this.stats.weaponKills[weaponId] ?? 0;
    const oldRank = getWeaponMasteryRank(oldKills);

    const newKills = oldKills + 1;
    this.stats.weaponKills[weaponId] = newKills;
    if (isHeadshot) {
      this.stats.weaponHeadshots[weaponId] = (this.stats.weaponHeadshots[weaponId] ?? 0) + 1;
    }

    const newRank = getWeaponMasteryRank(newKills);
    if (newRank > oldRank) {
      const def = WEAPON_MASTERY_RANKS[newRank];
      const w = WEAPONS[weaponId];
      this.sfx.playMasteryRankUp();
      this.showBanner(
        'WEAPON MASTERY RANK UP!',
        `${w.shortName} promoted to ${def.title.toUpperCase()} (Rank ${def.roman})!`,
        'amber'
      );
      this.showToast(`[${def.badge}] ${def.bonusDesc}`, 4.2);
    }
    this.saveStats();
  }

  public devAddMasteryKills(weaponId: WeaponId, amount = 25): void {
    if (!this.stats.weaponKills) this.stats.weaponKills = createDefaultWeaponKills();
    if (!this.stats.weaponHeadshots) this.stats.weaponHeadshots = createDefaultWeaponHeadshots();
    const oldKills = this.stats.weaponKills[weaponId] ?? 0;
    const oldRank = getWeaponMasteryRank(oldKills);
    const newKills = oldKills + amount;
    this.stats.weaponKills[weaponId] = newKills;
    const newRank = getWeaponMasteryRank(newKills);
    if (newRank > oldRank) {
      const def = WEAPON_MASTERY_RANKS[newRank];
      const w = WEAPONS[weaponId];
      this.sfx.playMasteryRankUp();
      this.showBanner(
        'MASTERY PROMOTION!',
        `${w.shortName} -> ${def.title.toUpperCase()} (Rank ${def.roman})`,
        'amber'
      );
      this.showToast(`[${def.badge}] ${def.bonusDesc}`, 4.0);
    }
    this.saveStats();
    this.emitHud();
  }

  private loadCamoProgress(): void {
    const unlocked = createDefaultUnlockedCamos();
    const equipped = createDefaultWeaponCamos();
    try {
      const raw = localStorage.getItem(CAMOS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          unlocked?: Partial<Record<CamoId, boolean>>;
          equipped?: Partial<Record<WeaponId, CamoId>>;
        };
        if (parsed.unlocked) {
          for (const cid of CAMO_ORDER) {
            if (parsed.unlocked[cid]) unlocked[cid] = true;
          }
        }
        if (parsed.equipped) {
          for (const wid of WEAPON_ORDER) {
            const c = parsed.equipped[wid];
            if (c && c in CAMOS && unlocked[c]) {
              equipped[wid] = c;
            }
          }
        }
      }
    } catch {
      // ignore storage errors
    }
    this.unlockedCamos = unlocked;
    this.weaponCamos = equipped;
    this.checkCamoMilestones(true);
  }

  private saveCamoProgress(): void {
    if (!this.activeProfileUid) {
      try {
        localStorage.setItem(
          CAMOS_STORAGE_KEY,
          JSON.stringify({ unlocked: this.unlockedCamos, equipped: this.weaponCamos })
        );
      } catch {
        // ignore
      }
    } else {
      const exported = this.exportProfileProgress();
      this.cloudCallbacks.onProfileChanged?.(exported.stats, exported.camos);
    }
  }

  private checkCamoMilestones(silent = false): void {
    const newlyUnlocked: CamoId[] = [];
    if (!this.unlockedCamos.crimson_carbon && this.stats.totalKills >= 35) {
      this.unlockedCamos.crimson_carbon = true;
      newlyUnlocked.push('crimson_carbon');
    }
    if (!this.unlockedCamos.arctic_cryo && this.headshots >= 15) {
      this.unlockedCamos.arctic_cryo = true;
      newlyUnlocked.push('arctic_cryo');
    }
    if (!this.unlockedCamos.prismatic_gold && (this.wave >= 10 || this.stats.bestWave >= 10)) {
      this.unlockedCamos.prismatic_gold = true;
      newlyUnlocked.push('prismatic_gold');
    }
    if (newlyUnlocked.length > 0) {
      this.saveCamoProgress();
      if (!silent) {
        const names = newlyUnlocked.map((id) => CAMOS[id].name).join(' & ');
        this.sfx.playPowerup();
        this.showBanner('WEAPON CAMO UNLOCKED!', `${names} — Equip in Armory [B]`, 'amber');
      }
    }
  }

  private resetWeaponState(): void {
    this.ownedWeapons = {} as Record<WeaponId, boolean>;
    this.weaponAmmo = {} as Record<WeaponId, number>;
    this.weaponReserve = {} as Record<WeaponId, number>;
    this.weaponUpgrades = {} as Record<WeaponId, WeaponUpgradeState>;
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      this.ownedWeapons[id] = id === 'p17';
      this.weaponAmmo[id] = w.magSize;
      this.weaponReserve[id] = w.maxReserve;
      this.weaponUpgrades[id] = { damage: 0, fireRate: 0, magSize: 0, reloadTime: 0, recoil: 0, range: 0 };
    }
  }

  public getWeaponStats(id: WeaponId) {
    const base = WEAPONS[id];
    const u = this.weaponUpgrades[id];
    const kills = this.stats.weaponKills?.[id] ?? 0;
    const masteryRank = getWeaponMasteryRank(kills);
    const masteryDef = WEAPON_MASTERY_RANKS[masteryRank];
    const perks = masteryDef.perks;

    const waveMult = 1 + Math.max(0, this.wave - 1) * 0.0125;
    const damage = Math.round(base.damage * (1 + u.damage * 0.22) * waveMult * perks.damageMult);
    const fireRate = base.isRailgun
      ? base.fireRate
      : Math.max(0.038, base.fireRate * Math.pow(0.89, u.fireRate));
    const chargeTime = base.isRailgun
      ? Math.max(0.42, +(1.8 * Math.pow(0.8, u.fireRate) / perks.reloadSpeedMult).toFixed(2))
      : 0;
    const magSize = Math.round(base.magSize * (1 + u.magSize * 0.25)) + perks.magBonus;
    const maxReserve = Math.round(base.maxReserve * (1 + u.magSize * 0.25)) + perks.magBonus * 6;
    const reloadTime = Math.max(0.4, +( (base.reloadTime * Math.pow(0.87, u.reloadTime)) / perks.reloadSpeedMult ).toFixed(2));
    const recoil = base.recoil * Math.pow(0.84, u.recoil) * perks.recoilMult;
    const recoilPitch = base.recoilPitch * Math.pow(0.84, u.recoil) * perks.recoilMult;
    const range = base.isShotgun ? Math.round((base.range || 26) * (1 + u.range * 0.22)) : 140;
    const headshotMult = +((base.headshotMult || 2.0) * perks.headshotMult).toFixed(2);
    return {
      ...base,
      damage,
      fireRate,
      chargeTime,
      magSize,
      maxReserve,
      reloadTime,
      recoil,
      recoilPitch,
      range,
      headshotMult,
      masteryRank,
      masteryDef,
    };
  }

  public getUpgradeCost(id: WeaponId, stat: UpgradeStat): number {
    const base = Math.max(200, Math.round(WEAPONS[id].cost * 0.35 + 180));
    const lv = this.weaponUpgrades[id][stat];
    return Math.round(base * (1 + lv * 0.85));
  }

  public startNewGame(fromCoopMatch = false, startPaused = false): void {
    this.sfx.init();
    this.activeSaveId = this.generateSaveId();
    this.activeRunMode = fromCoopMatch ? 'coop' : 'solo';
    this.remoteCoopLoadouts.clear();
    this.pendingRestoredCoopPlayers.clear();
    this.restoredCoopClientIds.clear();
    this.appliedCoopRestoreThisMatch = false;
    this.lastCoopLoadoutSentAt = 0;
    this.coopPeakPlayers.clear();
    this.coopRunId =
      fromCoopMatch && this.coopState.isHost
        ? `coop_${this.coopState.roomCode || 'run'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
        : null;
    this.clearEntities();
    if (!fromCoopMatch) {
      this.clearRemotePlayers();
      if (this.coopState.roomCode) this.net.leaveRoom();
    }
    this.world.resetDoors();
    this.resetWeaponState();

    this.wave = 1;
    this.mapStage = 1;
    this.world.activateMap(1);

    // Spread SWAT squad mates cleanly around Sector 1 spawn courtyard
    const mySlot = this.coopState.players.find((p) => p.id === this.coopState.selfId)?.slotIndex ?? 0;
    const spawnOffsets: Array<[number, number]> = [
      [0, 12],
      [-2.4, 13.4],
      [2.4, 13.4],
      [0, 15],
    ];
    const [sx, sz] = fromCoopMatch ? spawnOffsets[mySlot % spawnOffsets.length] : spawnOffsets[0];
    this.playerPivot.position.set(sx, 0, sz);
    this.yaw = 0;
    this.pitch = 0;
    this.velY = 0;

    this.credits = 200;
    this.score = 0;
    this.kills = 0;
    this.headshots = 0;
    this.armorId = 'tier0';
    this.ownedArmors = {
      tier0: true,
      tier1: false,
      tier2: false,
      tier3: false,
      tier4: false,
      tier5: false,
      tier6: false,
      tier7: false,
    };
    this.bioPerks = { agility: 0, stamina: 0, regen: 0, scavenger: 0 };
    this.ammoMod = 'none';
    this.ownedAmmoMods = { none: true, cryo: false, fire: false, lightning: false };
    this.equippedAbility = null;
    this.ownedAbilities = {};
    this.abilityUpgrades = { freeze: 0, heal: 0, speed: 0, overdrive: 0 };
    this.abilityActiveId = null;
    this.abilityActiveTimer = 0;
    this.abilityCooldownTimer = 0;
    this.coopFreezeTimer = 0;
    this.coopAdminFreeze = false;
    this.clientTimeFrozen = false;

    this.maxHp = 100;
    this.hp = 100;
    this.stamina = 100;
    this.staminaExhausted = false;
    this.localDowned = false;
    this.teamGameOverSent = false;
    this.reviveTargetId = null;
    this.reviveTargetName = null;
    this.reviveTargetProgress = 0;
    this.revivedByProgress = null;
    this.grenades = 2;
    this.maxGrenades = 6;
    this.minesOwned = 0;
    this.turretsOwned = 0;
    this.cancelDeployPreview();
    this.meleeCd = 0;
    this.empCharge = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.rapidFireTimer = 0;
    this.instaKillTimer = 0;
    this.doubleCreditsTimer = 0;
    this.mysteryCooldownWave = 0;
    this.mysteryRolling = false;
    this.damageFlash = 0;

    // Reset NPC companion
    this.npc.unlocked = false;
    this.npc.hp = 100;
    this.npc.maxHp = 100;
    this.npc.armor = 0;
    this.npc.maxArmor = 100;
    this.npc.dmgReduction = 0;
    this.npc.downed = false;
    this.npc.reviveProgress = 0;
    this.npc.holdPosition = false;
    this.npc.ownedWeapons = new Set<WeaponId>(['p17']);
    this.npc.equippedId = 'p17';
    this.npc.upgrades = {};
    this.npc.magAmmo = { p17: WEAPONS.p17.magSize };
    this.mobileFlyDir = 0;
    this.resetGrantedPowers();
    if (!this.canUseDevTools()) {
      this.resetAllDevCheats(true);
    } else if (this.godMode) {
      this.hp = this.maxHp;
    }
    this.npc.isReloading = false;
    this.npc.reloadTimer = 0;
    this.npc.reloadTotal = WEAPONS.p17.reloadTime;
    this.npcRig.group.visible = false;
    this.npcRig.bodyGroup.rotation.x = 0;
    this.npcRig.bodyGroup.position.y = 0;
    this.npcRig.beacon.visible = false;
    this.npcRig.weaponAnchor.rotation.x = 0;
    this.localSwatRig.bodyGroup.rotation.x = 0;
    this.localSwatRig.bodyGroup.position.y = 0;
    this.localSwatRig.beacon.visible = false;
    this.rebuildNpcWeaponMesh();

    this.equipWeapon('p17', true);
    this.stats.gamesPlayed += 1;
    this.saveStats();

    this.screen = startPaused ? 'paused' : 'playing';
    this.mouseDown = false;
    this.fFireDown = false;
    this.mobileFireDown = false;
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileReviveDown = false;
    this.syncCombatMusic();
    if (!fromCoopMatch || this.coopState.isHost) {
      this.startWave(1);
    } else {
      this.showBanner('SWAT CO-OP LINKED', 'Syncing tactical sector from Host...', 'cyan');
    }
    if (!this.isMobile && !startPaused) this.requestPointerLock();
    this.emitHud();
  }

  private applySavedRunState(saved: SavedRunSnapshot, isCoopMode: boolean): number {
    this.sfx.init();
    this.activeSaveId = saved.id || this.generateSaveId();
    this.activeRunMode = isCoopMode ? 'coop' : 'solo';
    this.remoteCoopLoadouts.clear();
    this.pendingRestoredCoopPlayers.clear();
    this.restoredCoopClientIds.clear();
    this.appliedCoopRestoreThisMatch = false;
    this.lastCoopLoadoutSentAt = 0;
    this.coopPeakPlayers.clear();
    this.coopRunId = isCoopMode
      ? `coop_${this.activeSaveId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 72)}`
      : null;
    if (isCoopMode && Array.isArray(saved.coopPlayers)) {
      for (const cp of saved.coopPlayers) {
        if (!cp || typeof cp !== 'object') continue;
        const key = this.normalizeCoopKey(cp.usernameKey || cp.name || 'swat');
        this.pendingRestoredCoopPlayers.set(key, cp);
        this.remoteCoopLoadouts.set(key, cp);
      }
    }
    this.clearEntities();
    this.clearRemotePlayers();
    if (this.coopState.roomCode) this.net.leaveRoom();
    this.world.resetDoors();
    this.resetWeaponState();

    const targetWave = Math.max(1, Math.floor(saved.wave || 1));
    const targetStage: 1 | 2 | 3 = targetWave >= 21 ? 3 : targetWave >= 11 ? 2 : 1;
    this.wave = targetWave;
    this.mapStage = targetStage;
    this.world.activateMap(targetStage);

    this.playerPivot.position.set(0, 0, 12);
    this.yaw = 0;
    this.pitch = 0;
    this.velY = 0;

    this.credits = Math.max(0, Math.floor(saved.credits));
    this.score = Math.max(0, Math.floor(saved.score));
    this.kills = Math.max(0, Math.floor(saved.kills));
    this.headshots = Math.max(0, Math.floor(saved.headshots));

    for (const aid of ARMOR_ORDER) {
      this.ownedArmors[aid] = aid === 'tier0' ? true : Boolean(saved.ownedArmors?.[aid]);
    }
    this.armorId = saved.armorId && this.ownedArmors[saved.armorId] ? saved.armorId : 'tier0';
    this.bioPerks = {
      agility: Math.max(0, Math.min(BIO_PERKS.agility.maxLv, Math.floor(saved.bioPerks?.agility || 0))),
      stamina: Math.max(0, Math.min(BIO_PERKS.stamina.maxLv, Math.floor(saved.bioPerks?.stamina || 0))),
      regen: Math.max(0, Math.min(BIO_PERKS.regen.maxLv, Math.floor(saved.bioPerks?.regen || 0))),
      scavenger: Math.max(0, Math.min(BIO_PERKS.scavenger.maxLv, Math.floor(saved.bioPerks?.scavenger || 0))),
    };
    this.ownedAmmoMods = {
      none: true,
      cryo: Boolean(saved.ownedAmmoMods?.cryo),
      fire: Boolean(saved.ownedAmmoMods?.fire),
      lightning: Boolean(saved.ownedAmmoMods?.lightning),
    };
    this.ammoMod = saved.ammoMod && this.ownedAmmoMods[saved.ammoMod] ? saved.ammoMod : 'none';
    this.ownedAbilities = { ...(saved.ownedAbilities || {}) };
    this.abilityUpgrades = {
      freeze: Math.max(0, Math.floor(saved.abilityUpgrades?.freeze || 0)),
      heal: Math.max(0, Math.floor(saved.abilityUpgrades?.heal || 0)),
      speed: Math.max(0, Math.floor(saved.abilityUpgrades?.speed || 0)),
      overdrive: Math.max(0, Math.floor(saved.abilityUpgrades?.overdrive || 0)),
    };
    this.equippedAbility =
      saved.equippedAbility && this.ownedAbilities[saved.equippedAbility] ? saved.equippedAbility : null;
    this.abilityActiveId = null;
    this.abilityActiveTimer = 0;
    this.abilityCooldownTimer = 0;

    for (const wid of WEAPON_ORDER) {
      const w = WEAPONS[wid];
      this.ownedWeapons[wid] = wid === 'p17' ? true : Boolean(saved.ownedWeapons?.[wid]);
      const u = saved.weaponUpgrades?.[wid];
      this.weaponUpgrades[wid] = {
        damage: Math.max(0, Math.floor(u?.damage || 0)),
        fireRate: Math.max(0, Math.floor(u?.fireRate || 0)),
        magSize: Math.max(0, Math.floor(u?.magSize || 0)),
        reloadTime: Math.max(0, Math.floor(u?.reloadTime || 0)),
        recoil: Math.max(0, Math.floor(u?.recoil || 0)),
        range: Math.max(0, Math.floor(u?.range || 0)),
      };
      const ws = this.getWeaponStats(wid);
      this.weaponAmmo[wid] = Math.max(0, Math.min(ws.magSize, Math.floor(saved.weaponAmmo?.[wid] ?? w.magSize)));
      this.weaponReserve[wid] = Math.max(
        0,
        Math.min(ws.maxReserve, Math.floor(saved.weaponReserve?.[wid] ?? w.maxReserve))
      );
    }

    const armorDef = ARMOR_TIERS[this.armorId];
    const computedMaxHp = Math.max(100, armorDef.maxHp + this.bioPerks.regen * 15);
    this.maxHp = Math.max(computedMaxHp, Math.round(saved.maxHp || computedMaxHp));
    this.hp = Math.max(1, Math.min(this.maxHp, Math.round(saved.hp || this.maxHp)));
    this.stamina = 100;
    this.staminaExhausted = false;
    this.localDowned = false;
    this.teamGameOverSent = false;
    this.reviveTargetId = null;
    this.reviveTargetName = null;
    this.reviveTargetProgress = 0;
    this.revivedByProgress = null;
    this.maxGrenades = Math.max(6, 6 + Math.floor(this.bioPerks.scavenger / 2), Math.floor(saved.maxGrenades || 6));
    this.grenades = Math.max(0, Math.min(this.maxGrenades, Math.floor(saved.grenades ?? 2)));
    this.minesOwned = Math.max(0, Math.floor(saved.minesOwned || 0));
    this.turretsOwned = Math.max(0, Math.floor(saved.turretsOwned || 0));
    this.cancelDeployPreview();
    this.meleeCd = 0;
    this.empCharge = Math.max(0, Math.min(this.empMax, Math.floor(saved.empCharge || 0)));
    this.comboCount = 0;
    this.comboTimer = 0;
    this.rapidFireTimer = 0;
    this.instaKillTimer = 0;
    this.doubleCreditsTimer = 0;
    this.mysteryCooldownWave = 0;
    this.mysteryRolling = false;
    this.damageFlash = 0;
    this.mobileFlyDir = 0;
    this.resetGrantedPowers();
    if (!this.canUseDevTools()) {
      this.resetAllDevCheats(true);
    } else if (this.godMode) {
      this.hp = this.maxHp;
    }

    // Restore AI Squad Mate (disabled in Co-op mode)
    const savedNpc = saved.npc;
    this.npc.unlocked = isCoopMode ? false : Boolean(savedNpc?.unlocked);
    this.npc.maxHp = Math.max(100, Math.round(savedNpc?.maxHp || 100));
    this.npc.hp = Math.max(1, Math.min(this.npc.maxHp, Math.round(savedNpc?.hp || this.npc.maxHp)));
    this.npc.maxArmor = Math.max(100, Math.round(savedNpc?.maxArmor || 100));
    this.npc.armor = Math.max(0, Math.min(this.npc.maxArmor, Math.round(savedNpc?.armor || 0)));
    this.npc.dmgReduction = Math.max(0, Math.min(0.9, savedNpc?.dmgReduction || 0));
    this.npc.downed = false;
    this.npc.reviveProgress = 0;
    this.npc.holdPosition = Boolean(savedNpc?.holdPosition);
    const npcOwned = Array.isArray(savedNpc?.ownedWeapons)
      ? savedNpc.ownedWeapons.filter((w): w is WeaponId => w in WEAPONS)
      : ['p17' as WeaponId];
    this.npc.ownedWeapons = new Set<WeaponId>(['p17', ...npcOwned]);
    this.npc.equippedId =
      savedNpc?.equippedId && this.npc.ownedWeapons.has(savedNpc.equippedId) ? savedNpc.equippedId : 'p17';
    this.npc.upgrades = savedNpc?.upgrades ? { ...savedNpc.upgrades } : {};
    this.npc.magAmmo = { p17: WEAPONS.p17.magSize, ...(savedNpc?.magAmmo || {}) };
    this.npc.isReloading = false;
    this.npc.reloadTimer = 0;
    this.npc.reloadTotal = WEAPONS[this.npc.equippedId].reloadTime;
    this.npcRig.group.visible = this.npc.unlocked;
    this.npcRig.bodyGroup.rotation.x = 0;
    this.npcRig.bodyGroup.position.y = 0;
    this.npcRig.beacon.visible = false;
    this.npcRig.weaponAnchor.rotation.x = 0;
    this.localSwatRig.bodyGroup.rotation.x = 0;
    this.localSwatRig.bodyGroup.position.y = 0;
    this.localSwatRig.beacon.visible = false;
    this.rebuildNpcWeaponMesh();
    if (this.npc.unlocked) {
      this.placeNpcNearPlayer();
    }

    const startWeapon =
      saved.currentWeapon && this.ownedWeapons[saved.currentWeapon] ? saved.currentWeapon : 'p17';
    this.equipWeapon(startWeapon, true);

    this.keys.clear();
    this.mouseDown = false;
    this.fFireDown = false;
    this.mobileFireDown = false;
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileReviveDown = false;
    this.isAds = false;
    return targetWave;
  }

  public continueSavedRun(saved: SavedRunSnapshot): void {
    const targetWave = this.applySavedRunState(saved, false);
    this.screen = 'playing';
    this.sfx.startAmbientMusic(false);
    this.startWave(targetWave, true);
    if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
    if (!this.isMobile) this.requestPointerLock();
    this.emitHud();
  }

  public continueSavedCoopRun(saved: SavedRunSnapshot, callsign: string): void {
    const targetWave = this.applySavedRunState(saved, true);
    this.screen = 'paused';
    this.startWave(targetWave, true);
    this.sfx.stopAmbientMusic();
    this.exitPointerLock();
    if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
    this.reopenSavedCoopRoom(callsign);
  }

  public reopenSavedCoopRoom(callsign?: string): void {
    const hostName = (callsign || this.coopState.selfName || 'SWAT-1').trim() || 'SWAT-1';
    this.net.createRoom(hostName, 0, {
      startInGamePaused: true,
      onRoomReady: (code) => {
        this.showToast(`CO-OP SAVE READY — ROOM CODE: ${code}`, 4);
        this.sendLocalNetState(false);
        this.sendWorldSnapshot();
        this.emitHud();
      },
    });
    this.emitHud();
  }

  public setExternalGateActive(active: boolean): void {
    if (this.externalGateActive === active) return;
    this.externalGateActive = active;
    this.syncCombatMusic();
  }

  private hasAliveBoss(): boolean {
    return this.zombies.some((z) => z.isBoss && z.hp > 0);
  }

  private syncCombatMusic(): void {
    if (this.docsCoverActive || this.externalGateActive) {
      this.sfx.stopAmbientMusic();
      return;
    }
    if (this.screen === 'paused' || (this.isCoopActive() && Boolean(this.coopState.pausedBy))) {
      this.sfx.stopAmbientMusic();
      return;
    }
    if (this.screen === 'menu') {
      this.sfx.startMusic('menu');
      return;
    }
    if (this.screen === 'gameover') {
      this.sfx.stopAmbientMusic();
      return;
    }
    this.sfx.startMusic(this.hasAliveBoss() ? 'boss' : 'combat');
  }

  public resumeGame(): void {
    if (this.docsCoverActive) return;
    if (this.screen === 'paused' || this.screen === 'shop' || this.screen === 'npc') {
      const wasPaused = this.screen === 'paused';
      this.screen = 'playing';
      if (wasPaused && this.isCoopActive()) {
        this.net.sendPause(false);
      }
      this.syncCombatMusic();
      if (!this.isMobile) this.requestPointerLock();
      this.emitHud();
    }
  }

  public resumeCoopPause(): void {
    if (!this.isCoopActive()) return;
    this.net.sendPause(false);
    if (this.screen === 'paused') {
      this.screen = 'playing';
      this.syncCombatMusic();
      if (!this.isMobile) this.requestPointerLock();
      this.emitHud();
    }
  }

  public setDocsCoverActive(active: boolean): void {
    this.docsCoverActive = active;
    if (active) {
      this.keys.clear();
      this.mouseDown = false;
      this.fFireDown = false;
      this.isAds = false;
      this.sfx.stopAmbientMusic();
      if (this.screen === 'playing' || this.screen === 'shop' || this.screen === 'npc') {
        this.screen = 'paused';
        this.exitPointerLock();
        if (this.isCoopActive()) this.net.sendPause(true);
        this.emitHud();
      } else {
        this.exitPointerLock();
      }
    } else {
      this.syncCombatMusic();
    }
  }

  public openShop(tab?: ShopTab): void {
    if (this.screen !== 'playing' && this.screen !== 'shop' && this.screen !== 'npc' && this.screen !== 'paused') return;
    if (this.isCoopActive() && this.coopState.pausedBy) {
      if (this.coopState.pausedBy.id !== this.coopState.selfId) {
        this.showToast(`Paused by ${this.coopState.pausedBy.name}`, 2);
        return;
      }
      this.net.sendPause(false);
    }
    if (tab) this.shopTab = tab;
    this.screen = 'shop';
    this.keys.clear();
    this.mouseDown = false;
    this.fFireDown = false;
    this.mobileFireDown = false;
    this.isAds = false;
    this.exitPointerLock();
    this.emitHud();
  }

  public setShopTab(tab: ShopTab): void {
    this.shopTab = tab;
    this.emitHud();
  }

  public openNpcMenu(): void {
    if (this.screen !== 'playing' && this.screen !== 'npc' && this.screen !== 'shop' && this.screen !== 'paused') return;
    if (this.isCoopActive()) {
      this.showToast('AI Squad Mate is disabled in Co-op mode', 2.2);
      return;
    }
    this.screen = 'npc';
    this.keys.clear();
    this.mouseDown = false;
    this.fFireDown = false;
    this.mobileFireDown = false;
    this.isAds = false;
    this.exitPointerLock();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.screen === 'playing' || this.screen === 'shop' || this.screen === 'npc') {
      this.screen = 'paused';
      this.keys.clear();
      this.mouseDown = false;
      this.fFireDown = false;
      this.mobileFireDown = false;
      this.isAds = false;
      this.sfx.stopAmbientMusic();
      this.exitPointerLock();
      if (this.isCoopActive()) {
        this.net.sendPause(true);
      }
    } else if (this.screen === 'paused') {
      this.resumeGame();
      return;
    }
    this.emitHud();
  }

  public returnToMenu(): void {
    this.clearEntities();
    this.clearRemotePlayers();
    this.remoteCoopLoadouts.clear();
    this.pendingRestoredCoopPlayers.clear();
    this.restoredCoopClientIds.clear();
    this.appliedCoopRestoreThisMatch = false;
    this.lastCoopLoadoutSentAt = 0;
    this.coopPeakPlayers.clear();
    this.coopRunId = null;
    this.activeRunMode = 'solo';
    this.resetGrantedPowers();
    this.localSwatRig.group.visible = false;
    this.localDowned = false;
    this.coopFreezeTimer = 0;
    this.coopAdminFreeze = false;
    this.clientTimeFrozen = false;
    this.mouseDown = false;
    this.fFireDown = false;
    this.screen = 'menu';
    this.syncCombatMusic();
    this.exitPointerLock();
    this.emitHud();
  }

  // =========================================================================
  // CO-OP MULTIPLAYER PUBLIC CONTROLS & SWAT MODEL HELPERS
  // =========================================================================
  private disposeSwatPlayerRig(rig: SwatPlayerRig): void {
    const prevWeapon = this.swatWeaponRigs.get(rig);
    if (prevWeapon) {
      prevWeapon.dispose?.();
      this.swatWeaponRigs.delete(rig);
    }
    while (rig.weaponAnchor.children.length > 0) {
      rig.weaponAnchor.remove(rig.weaponAnchor.children[0]);
    }
    const nameMat = rig.nameSprite.material as THREE.SpriteMaterial;
    if (nameMat.map) {
      nameMat.map.dispose();
      nameMat.map = null;
    }
    rig.nameTex?.dispose();
    nameMat.dispose();
    disposeObjectSafe(rig.group);
    this.scene.remove(rig.group);
  }

  private syncLocalSwatNameplate(): void {
    const callsign = this.coopState.selfName || 'SWAT-1';
    const wantsAdminModel = isAdminDeveloper(callsign);
    if (this.localSwatRig.isAdminModel !== wantsAdminModel) {
      const wasVisible = this.localSwatRig.group.visible;
      this.disposeSwatPlayerRig(this.localSwatRig);
      this.localSwatRig = createSwatPlayerMesh(callsign, SWAT_BADGE_COLORS[0], false);
      this.localSwatRig.group.visible = wasVisible;
      this.localSwatRig.group.position.copy(this.playerPivot.position);
      this.localSwatRig.group.rotation.y = this.yaw + Math.PI;
      this.scene.add(this.localSwatRig.group);
      this.localSwatWeapon = this.currentWeapon;
      this.localSwatCamo = this.weaponCamos[this.currentWeapon] ?? 'default';
      this.setSwatRigWeapon(this.localSwatRig, this.localSwatWeapon, this.localSwatCamo);
    }
    updateSwatNameplate(
      this.localSwatRig,
      callsign,
      SWAT_BADGE_COLORS[0],
      this.coopState.isHost,
      this.localDowned,
      this.equippedTitles
    );
    this.localSwatRig.nameSprite.visible = wantsAdminModel;
    this.localSwatRig.hpBarBg.visible = false;
  }

  public setCallsign(name: string): void {
    this.net.setCallsign(name);
    this.syncLocalSwatNameplate();
  }

  public createCoopRoom(name: string): void {
    this.net.createRoom(name);
  }

  public joinCoopRoom(code: string, name: string): void {
    if (this.screen !== 'menu') {
      this.returnToMenu();
    }
    this.net.joinRoom(code, name);
  }

  public leaveCoopRoom(): void {
    this.net.leaveRoom();
    this.clearRemotePlayers();
    this.resetGrantedPowers();
    if (this.screen !== 'menu') {
      this.returnToMenu();
    } else {
      this.emitHud();
    }
  }

  public setCoopReady(ready: boolean): void {
    this.net.setReady(ready);
  }

  public startCoopMatch(): void {
    this.net.startMatch();
  }

  public returnCoopToLobby(): void {
    this.net.returnToLobby();
  }

  public toggleThirdPerson(): void {
    this.thirdPerson = !this.thirdPerson;
    this.showToast(this.thirdPerson ? '3RD PERSON SWAT VIEW: ON' : '1ST PERSON VIEW: ON', 1.4);
    this.emitHud();
  }

  public inspectWeapon(): void {
    if (this.screen !== 'playing' || this.localDowned || this.isReloading) return;
    if (this.inspectAnim > 0.05) {
      this.inspectAnim = 0;
      this.emitHud();
      return;
    }
    this.isAds = false;
    this.inspectAnim = 1.0;
    this.sfx.playDoor();
    this.emitHud();
  }

  private isCoopActive(): boolean {
    return Boolean(this.coopState.roomCode && this.coopState.inGame);
  }

  private isCoopHost(): boolean {
    return this.isCoopActive() && this.coopState.isHost;
  }

  private isCoopClient(): boolean {
    return this.isCoopActive() && !this.coopState.isHost;
  }

  private setSwatRigWeapon(rig: SwatPlayerRig, weaponId: WeaponId, camoId: CamoId = 'default'): void {
    const prevRig = this.swatWeaponRigs.get(rig);
    if (prevRig) {
      prevRig.dispose?.();
    }
    while (rig.weaponAnchor.children.length > 0) {
      rig.weaponAnchor.remove(rig.weaponAnchor.children[0]);
    }
    const wRig = buildWeaponViewmodel(weaponId, false, camoId);
    this.swatWeaponRigs.set(rig, wRig);
    rig.weaponAnchor.add(wRig.root);
  }

  private clearRemotePlayers(): void {
    for (const rp of this.remotePlayers.values()) {
      this.disposeSwatPlayerRig(rp.rig);
    }
    this.remotePlayers.clear();
  }

  private handleLobbyUpdate(lobby: MultiplayerLobbyState): void {
    const prevHost = this.wasCoopHost;
    const wasInCoopGame = Boolean(this.coopState.roomCode && this.coopState.inGame);
    this.coopState = lobby;
    this.wasCoopHost = lobby.isHost;

    if (!lobby.roomCode) {
      this.clearRemotePlayers();
      this.knownCoopPlayerIds.clear();
      this.coopFreezeTimer = 0;
      this.coopAdminFreeze = false;
      this.clientTimeFrozen = false;
      if (wasInCoopGame && this.screen !== 'menu' && this.screen !== 'gameover') {
        this.returnToMenu();
        this.showToast(lobby.error || 'Disconnected from Co-op host.', 4);
        return;
      }
    } else {
      const activeIds = new Set(lobby.players.map((p) => p.id));
      let newlyJoined = false;
      for (const p of lobby.players) {
        if (p.id !== lobby.selfId && !this.knownCoopPlayerIds.has(p.id)) {
          newlyJoined = true;
        }
      }
      this.knownCoopPlayerIds = activeIds;

      for (const [id, rp] of this.remotePlayers) {
        if (!activeIds.has(id)) {
          this.disposeSwatPlayerRig(rp.rig);
          this.remotePlayers.delete(id);
          this.restoredCoopClientIds.delete(id);
        }
      }
      if (this.coopAdminFreeze && !lobby.players.some((p) => isAdminDeveloper(p.name))) {
        this.coopAdminFreeze = false;
        if (this.isCoopHost()) this.sendWorldSnapshot();
      }
      for (const p of lobby.players) {
        if (p.id === lobby.selfId) continue;
        const pKey = this.normalizeCoopKey(p.name);
        if (this.isCoopHost() && lobby.inGame && !this.restoredCoopClientIds.has(p.id)) {
          const savedTeammate = this.pendingRestoredCoopPlayers.get(pKey);
          if (savedTeammate) {
            this.restoredCoopClientIds.add(p.id);
            this.net.send({
              type: 'coop:restore_player',
              targetId: p.id,
              loadout: savedTeammate,
            });
            this.showToast(`Restored ${p.name}'s saved points, credits & gear!`, 3.2);
          }
        }
        const existing = this.remotePlayers.get(p.id);
        if (existing) {
          existing.isHost = p.isHost;
          existing.name = p.name;
          existing.titleIds = sanitizePlayerTitles(p.titleIds, p.titleId);
          existing.badgeColor = p.badgeColor;
          if (existing.rig.isAdminModel !== isAdminDeveloper(p.name)) {
            this.disposeSwatPlayerRig(existing.rig);
            const nextRig = createSwatPlayerMesh(p.name, p.badgeColor, true);
            nextRig.group.position.copy(existing.targetPos);
            nextRig.group.rotation.y = existing.targetYaw + Math.PI;
            nextRig.vestMesh.visible = existing.state.armorId !== 'tier0';
            this.setSwatRigWeapon(nextRig, existing.equippedWeapon, existing.equippedCamo);
            this.scene.add(nextRig.group);
            existing.rig = nextRig;
          }
          updateSwatNameplate(
            existing.rig,
            p.name,
            p.badgeColor,
            p.isHost,
            existing.state.downed,
            existing.titleIds
          );
        }
      }
      if (!prevHost && lobby.isHost && lobby.inGame) {
        this.showBanner('HOST MIGRATED', 'You are now the SWAT Squad Host!', 'amber');
      }
      if (newlyJoined && this.isCoopHost() && lobby.inGame) {
        this.sendLocalNetState(false);
        this.sendWorldSnapshot();
        window.setTimeout(() => {
          if (this.isCoopHost() && this.coopState.inGame) {
            this.sendLocalNetState(false);
            this.sendWorldSnapshot();
          }
        }, 450);
        window.setTimeout(() => {
          if (this.isCoopHost() && this.coopState.inGame) {
            this.sendLocalNetState(false);
            this.sendWorldSnapshot();
          }
        }, 1250);
      }
    }
    this.emitHud();
  }

  private enterGameOver(): void {
    const wasSolo = !this.isCoopActive();
    if (!wasSolo && this.isCoopHost()) {
      this.syncCoopLeaderboardIfEligible();
    }
    this.screen = 'gameover';
    this.mouseDown = false;
    this.fFireDown = false;
    this.mobileFireDown = false;
    this.isAds = false;
    this.sfx.stopAmbientMusic();
    this.saveStats();
    const exported = this.exportProfileProgress();
    this.cloudCallbacks.onRunEnded?.(exported.stats, exported.camos, wasSolo);
    this.exitPointerLock();
    this.emitHud();
  }

  private handleNetworkMsg(msg: ServerToClientMsg): void {
    if (msg.type === 'match:started') {
      this.startNewGame(true, Boolean(msg.pausedBy));
      return;
    }

    if (msg.type === 'match:lobby') {
      this.returnToMenu();
      this.showToast('Squad returned to Co-op Lobby');
      return;
    }

    if (msg.type === 'match:pause') {
      if (msg.paused && msg.pausedBy) {
        this.keys.clear();
        this.mouseDown = false;
        this.fFireDown = false;
        this.mobileFireDown = false;
        this.isAds = false;
        this.sfx.stopAmbientMusic();
        this.exitPointerLock();
        this.showToast(`PAUSED BY SWAT ${msg.pausedBy.name}`, 3);
      } else {
        if (this.screen === 'paused') {
          this.screen = 'playing';
        }
        this.syncCombatMusic();
        this.showToast('Squad Resumed!', 1.5);
      }
      this.emitHud();
      return;
    }

    if (msg.type === 'match:mission_failed') {
      if (!this.teamGameOverSent && this.screen !== 'gameover') {
        this.teamGameOverSent = true;
        this.localDowned = true;
        this.enterGameOver();
      }
      return;
    }

    if (msg.type === 'player:state') {
      const s = msg.state;
      if (s.id === this.coopState.selfId) return;
      let rp = this.remotePlayers.get(s.id);
      const summary = this.coopState.players.find((p) => p.id === s.id);
      const nextCamo: CamoId = s.camoId && s.camoId in CAMOS ? s.camoId : 'default';
      if (!rp) {
        const badge = summary?.badgeColor ?? SWAT_BADGE_COLORS[1];
        const name = summary?.name ?? 'SWAT';
        const isHost = Boolean(summary?.isHost);
        const rig = createSwatPlayerMesh(name, badge, true);
        rig.group.position.set(s.x, s.y, s.z);
        this.setSwatRigWeapon(rig, s.weapon, nextCamo);
        this.scene.add(rig.group);
        rp = {
          id: s.id,
          name,
          titleIds: sanitizePlayerTitles(summary?.titleIds, summary?.titleId),
          badgeColor: badge,
          isHost,
          rig,
          equippedWeapon: s.weapon,
          equippedCamo: nextCamo,
          state: s,
          targetPos: new THREE.Vector3(s.x, s.y, s.z),
          targetYaw: s.yaw,
          targetPitch: s.pitch,
          walkPhase: 0,
          flashTimer: 0,
        };
        this.remotePlayers.set(s.id, rp);
      } else {
        rp.state = s;
        if (summary) {
          rp.titleIds = sanitizePlayerTitles(summary.titleIds, summary.titleId);
        }
        rp.targetPos.set(s.x, s.y, s.z);
        rp.targetYaw = s.yaw;
        rp.targetPitch = s.pitch;
        if (rp.equippedWeapon !== s.weapon || rp.equippedCamo !== nextCamo) {
          rp.equippedWeapon = s.weapon;
          rp.equippedCamo = nextCamo;
          this.setSwatRigWeapon(rp.rig, s.weapon, nextCamo);
        }
      }
      rp.rig.vestMesh.visible = s.armorId !== 'tier0';
      const hpRatio = Math.max(0.001, Math.min(1, s.hp / Math.max(1, s.maxHp)));
      rp.rig.hpBarFill.scale.x = hpRatio;
      (rp.rig.hpBarFill.material as THREE.MeshBasicMaterial).color.setHex(
        s.downed ? 0xf43f5e : hpRatio < 0.35 ? 0xf59e0b : 0x22c55e
      );
      updateSwatNameplate(rp.rig, rp.name, rp.badgeColor, rp.isHost, s.downed, rp.titleIds);
      return;
    }

    if (msg.type === 'combat:shoot_fx') {
      const fx = msg.fx;
      const start = new THREE.Vector3(fx.start[0], fx.start[1], fx.start[2]);
      const end = new THREE.Vector3(fx.end[0], fx.end[1], fx.end[2]);
      if (fx.kind === 'acid') {
        this.spawnVisualAcidOrb(start, end);
        return;
      }
      if (fx.kind === 'turret') {
        this.spawnBeam(start, end, fx.color || 0x38bdf8, 0.022, 0.06);
        let turret: TurretEntity | undefined;
        if (fx.turretId) {
          turret = this.turrets.find((t) => t.id === fx.turretId);
        }
        if (!turret) {
          let bestD = 4.0;
          for (let i = 0; i < this.turrets.length; i++) {
            const t = this.turrets[i];
            if (t.mapStage !== this.mapStage) continue;
            const d = Math.hypot(t.pos.x - start.x, t.pos.z - start.z);
            if (d < bestD) {
              bestD = d;
              turret = t;
            }
          }
        }
        if (turret) {
          turret.targetYaw = Math.atan2(end.x - turret.pos.x, end.z - turret.pos.z);
          turret.rig.head.rotation.y = turret.targetYaw;
          turret.rig.muzzleFlash.visible = true;
          turret.flashTimer = 0.055;
        }
        return;
      }
      const rp = this.remotePlayers.get(msg.fromId);
      if (rp) {
        rp.rig.muzzleFlash.visible = true;
        rp.flashTimer = 0.06;
      }
      if (fx.kind === 'railgun') {
        this.spawnRailgunBlastVfx(start, end, fx.charge ?? 0.65, fx.radius ?? 8);
      } else if (fx.kind === 'emp') {
        this.spawnBeam(start, end, fx.color || 0x38bdf8, 0.9, 0.7);
        this.triggerExplosionVisualsOnly(end, fx.radius ?? 24, fx.color || 0x38bdf8);
      } else if (fx.kind === 'shockwave') {
        const ring = new THREE.Mesh(
          this.bossRingGeo,
          new THREE.MeshBasicMaterial({
            color: fx.color || 0xef4444,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(end.x, 0.2, end.z);
        this.scene.add(ring);
        this.fxList.push({ mesh: ring, life: 0.55, maxLife: 0.55, grow: fx.radius ?? 9.5, fade: true, easeOut: true });
        if (this.playerPivot.position.distanceTo(end) < 12) {
          this.addCameraShake(0.32);
        }
      } else if (fx.kind === 'lightning') {
        this.spawnBeam(start, end, fx.color || 0xa855f7, 0.03, 0.14);
      } else if (fx.kind === 'rpg' || fx.kind === 'grenade') {
        this.triggerExplosionVisualsOnly(end, fx.radius ?? 8, fx.color);
      } else if (fx.kind === 'bullet') {
        this.spawnBeam(start, end, fx.color, 0.02, 0.07);
      }
      return;
    }

    if (msg.type === 'combat:zombie_died') {
      if (!this.isCoopClient()) return;
      const idx = this.zombies.findIndex((zz) => zz.id === msg.zombieId);
      if (idx === -1) return;
      const z = this.zombies[idx];
      this.zombies.splice(idx, 1);
      this.spawnZombieDeathRagdoll(
        z,
        msg.isHeadshot,
        msg.isExplosion,
        this.tmpV5.set(msg.fromX, 0, msg.fromZ)
      );
      if (z.isBoss) {
        this.syncCombatMusic();
      }
      return;
    }

    if (msg.type === 'combat:hit_zombie') {
      if (!this.isCoopHost()) return;
      const z = this.zombies.find((zz) => zz.id === msg.zombieId && zz.hp > 0);
      if (!z) return;
      const pt = new THREE.Vector3(msg.hitPt[0], msg.hitPt[1], msg.hitPt[2]);
      const clampedDmg = Math.max(1, Math.min(5_000_000, Math.round(msg.dmg)));
      if (Array.isArray(msg.knockback) && msg.knockback.length >= 2) {
        z.knockVel.set(msg.knockback[0], 0, msg.knockback[1]);
      }
      this.damageZombie(z, clampedDmg, msg.isHeadshot, false, pt, false, false, msg.fromId);
      if (z.hp > 0) {
        if (msg.ammoMod === 'cryo') z.slowTimer = 3.5;
        else if (msg.ammoMod === 'fire') z.burnTimer = 3.5;
      }
      if (msg.ammoMod === 'lightning') {
        let arcs = 0;
        const zPos = z.rig.group.position;
        for (let i = 0; i < this.zombies.length; i++) {
          const other = this.zombies[i];
          if (other === z || other.hp <= 0 || arcs >= 2) continue;
          if (other.rig.group.position.distanceToSquared(zPos) <= 49) {
            arcs++;
            const shockDmg = Math.max(10, Math.round(clampedDmg * 0.45));
            const toPos = this.tmpV10.set(other.rig.group.position.x, other.rig.group.position.y + 1.2, other.rig.group.position.z);
            this.spawnBeam(pt, toPos, 0xa855f7, 0.03, 0.14);
            this.net.send({
              type: 'combat:shoot_fx',
              fx: {
                kind: 'lightning',
                start: [pt.x, pt.y, pt.z],
                end: [toPos.x, toPos.y, toPos.z],
                color: 0xa855f7,
              },
            });
            this.damageZombie(other, shockDmg, false, false, toPos, false, false, msg.fromId);
          }
        }
      }
      return;
    }

    if (msg.type === 'combat:explosion_req') {
      if (!this.isCoopHost()) return;
      const pos = new THREE.Vector3(msg.pos[0], msg.pos[1], msg.pos[2]);
      const rad = Math.min(28, Math.max(1, msg.radius));
      this.triggerExplosion(
        pos,
        rad,
        Math.min(5_000_000, Math.max(1, msg.maxDamage)),
        msg.colorHex,
        false,
        true,
        false,
        true,
        msg.fromId
      );
      if (msg.empStun) {
        for (const z of this.zombies) {
          if (z.hp > 0 && z.rig.group.position.distanceTo(pos) <= rad) {
            z.empStunTimer = z.isBoss ? 2.5 : 5.0;
          }
        }
      }
      return;
    }

    if (msg.type === 'combat:reward') {
      this.credits += msg.credits;
      this.score += msg.score;
      if (this.score > this.stats.bestScore) {
        this.stats.bestScore = Math.floor(this.score);
      }
      if (msg.isKill) {
        this.kills += 1;
        this.stats.totalKills += 1;
        if (this.kills > this.stats.bestKills) {
          this.stats.bestKills = this.kills;
        }
        if (msg.isHeadshot) this.headshots += 1;
        this.recordWeaponKill(this.currentWeapon, !!msg.isHeadshot);
        this.comboCount += 1;
        this.comboTimer = 4.2;
        this.empCharge = Math.min(this.empMax, this.empCharge + 5);
        this.comboCredits += msg.credits;
        this.comboScore += msg.score;
        this.comboKills += 1;
        this.comboLastHeadshot = msg.isHeadshot;
        this.comboDisplayTimer = 1.8;
        this.comboResetTimer = 5.0;
        this.comboPopupKey = this.nextEntityId++;
        this.advanceBounty('kills');
        this.advanceBounty('streak');
        if (msg.isHeadshot) this.advanceBounty('headshots');
        if (msg.isClose) this.advanceBounty('close');
        this.checkCamoMilestones();
        this.hudDirty = true;
      }
      return;
    }

    if (msg.type === 'combat:team_credit') {
      this.credits += msg.credits;
      this.hudDirty = true;
      this.emitHud();
      if (msg.isBoss) {
        this.showToast(`+$${msg.credits.toLocaleString()} Boss Bounty (${msg.fromKillerName || 'Teammate'})!`, 3.0);
      }
      return;
    }

    if (msg.type === 'player:damage') {
      this.damagePlayer(msg.dmg, msg.sx, msg.sz);
      return;
    }

    if (msg.type === 'player:revive_tick') {
      if (msg.targetId !== this.coopState.selfId || !this.localDowned) return;
      this.revivedByProgress = { byName: msg.fromName, progress: msg.progress, ttl: 0.45 };
      if (msg.complete) {
        this.localDowned = false;
        this.hp = Math.max(30, Math.round(this.maxHp * 0.6));
        this.revivedByProgress = null;
        this.sfx.playPowerup();
        this.showBanner('REVIVED BY SQUAD', `${msg.fromName} got you back in the fight!`, 'emerald');
        this.sendLocalNetState(false);
      }
      this.emitHud();
      return;
    }

    if (msg.type === 'door:action') {
      if (!this.isCoopHost()) return;
      const d = this.world.doors[msg.doorIdx];
      if (!d || d.mapStage !== this.mapStage) return;
      if (msg.action === 'upgrade') {
        if (!d.isBroken && d.level < 5) {
          d.level += 1;
          d.maxHp = 450 * d.level;
          d.hp = d.maxHp;
          const colors = [d.mapStage === 1 ? 0x78350f : 0x334155, 0x475569, 0x0f766e, 0x1d4ed8, 0x7e22ce];
          d.panelMat.color.setHex(colors[d.level - 1] || 0x7e22ce);
          this.sfx.playPowerup();
        }
      } else {
        if (d.isBroken) {
          d.isBroken = false;
          d.isOpen = false;
          d.swingVel = 0;
          d.damageShake = 0;
          d.hp = d.maxHp;
          d.panel.visible = true;
          d.pivot.rotation.z = 0;
          const colors = [d.mapStage === 1 ? 0x78350f : 0x334155, 0x475569, 0x0f766e, 0x1d4ed8, 0x7e22ce];
          d.panelMat.color.setHex(colors[d.level - 1] || 0x7e22ce);
          this.sfx.playDoor();
        } else {
          d.isOpen = !d.isOpen;
          this.sfx.playDoor();
        }
      }
      this.flowUpdateAccum = 99;
      this.sendWorldSnapshot();
      return;
    }

    if (msg.type === 'wave:rush') {
      if (this.isCoopHost()) {
        this.triggerBatchRush();
        this.sendWorldSnapshot();
      }
      return;
    }

    if (msg.type === 'pickup:claim') {
      if (!this.isCoopHost()) return;
      const idx = this.pickups.findIndex((p) => p.id === msg.pickupId);
      if (idx === -1) return;
      const pk = this.pickups[idx];
      this.scene.remove(pk.mesh);
      disposeObjectSafe(pk.mesh);
      this.pickups.splice(idx, 1);
      if (pk.type === 'medkit') {
        this.net.send({ type: 'pickup:granted', targetId: msg.fromId, kind: 'medkit' });
      } else if (pk.type === 'nuke') {
        this.applyGrantedPickup('nuke');
        this.net.send({ type: 'pickup:granted', targetId: 'all', kind: 'nuke' });
      } else {
        this.applyGrantedPickup(pk.type);
        this.net.send({ type: 'pickup:granted', targetId: 'all', kind: pk.type });
      }
      this.sendWorldSnapshot();
      return;
    }

    if (msg.type === 'pickup:granted') {
      this.applyGrantedPickup(msg.kind);
      return;
    }

    if (msg.type === 'admin:grant_player') {
      if (!isAdminDeveloper(msg.fromName)) return;
      this.applyReceivedAdminGift(msg.fromName, msg.gift);
      return;
    }

    if (msg.type === 'admin:world_action') {
      if (!this.isCoopHost() || !isAdminDeveloper(msg.fromName)) return;
      this.executeHostAdminWorldAction(msg.fromName, msg.action);
      return;
    }

    if (msg.type === 'coop:time_freeze') {
      this.coopFreezeTimer = Math.max(this.coopFreezeTimer, msg.duration);
      this.sfx.playPowerup();
      this.showToast(`${msg.fromName} triggered Chrono Freeze (${msg.duration.toFixed(1)}s)!`, 2.5);
      if (this.isCoopHost()) {
        this.sendWorldSnapshot();
      }
      return;
    }

    if (msg.type === 'deploy:placed') {
      const pos = new THREE.Vector3(msg.x, 0.06, msg.z);
      const deployId =
        msg.id ||
        `${msg.kind}_${msg.fromId.slice(-6)}_${Math.round(msg.x * 10)}_${Math.round(msg.z * 10)}`;
      if (msg.kind === 'mine') {
        if (!this.mines.some((m) => m.id === deployId)) {
          const mesh = createMineMesh(false);
          mesh.position.copy(pos);
          mesh.visible = msg.mapStage === this.mapStage;
          this.scene.add(mesh);
          this.mines.push({ id: deployId, ownerId: msg.fromId, mesh, pos, mapStage: msg.mapStage });
        }
      } else {
        if (!this.turrets.some((t) => t.id === deployId)) {
          const rig = createTurretMesh(false);
          rig.group.position.copy(pos);
          rig.group.visible = msg.mapStage === this.mapStage;
          this.scene.add(rig.group);
          this.turrets.push({
            id: deployId,
            ownerId: msg.fromId,
            rig,
            pos,
            mapStage: msg.mapStage,
            fireCd: 0,
            flashTimer: 0,
            heat: 0,
            overheated: false,
            targetYaw: 0,
          });
        }
      }
      if (this.isCoopHost()) {
        this.sendWorldSnapshot();
      }
      return;
    }

    if (msg.type === 'deploy:removed') {
      if (msg.kind === 'turret') {
        const idx = this.turrets.findIndex((t) => t.id === msg.id);
        if (idx !== -1) {
          const rm = this.turrets[idx];
          this.scene.remove(rm.rig.group);
          disposeObjectSafe(rm.rig.group);
          this.turrets.splice(idx, 1);
        }
      } else {
        const idx = this.mines.findIndex((m) => m.id === msg.id);
        if (idx !== -1) {
          const rm = this.mines[idx];
          this.scene.remove(rm.mesh);
          disposeObjectSafe(rm.mesh);
          this.mines.splice(idx, 1);
        }
      }
      if (this.isCoopHost()) {
        this.sendWorldSnapshot();
      }
      return;
    }

    if (msg.type === 'objective:won') {
      if (this.bounty && (msg.wave === this.wave || msg.wave === this.wave - 1)) {
        const isCurrentWave = msg.wave === this.wave;
        if (isCurrentWave) {
          this.bounty.completed = true;
          this.bounty.winnerName = msg.winnerName;
        }
        if (msg.winnerId === this.coopState.selfId) {
          const reward = isCurrentWave ? this.bounty.reward : 250 + msg.wave * 85;
          this.credits += reward;
          this.sfx.playPowerup();
          this.showBanner('OBJECTIVE WON!', `+$${reward.toLocaleString()} Competitive Bonus`, 'amber');
        } else {
          this.showToast(`${msg.winnerName} won Wave ${msg.wave} Objective!`, 2.6);
        }
        this.emitHud();
      }
      return;
    }

    if (msg.type === 'coop:ammo_share') {
      this.receiveTeammateAmmoShare(msg.buyerName);
      return;
    }

    if (msg.type === 'coop:player_loadout') {
      if (!this.isCoopHost() || !msg.loadout) return;
      const summary = this.coopState.players.find((p) => p.id === msg.fromId);
      const key = this.normalizeCoopKey(summary?.name || msg.loadout.usernameKey || msg.loadout.name || 'swat');
      this.remoteCoopLoadouts.set(key, {
        ...msg.loadout,
        name: summary?.name || msg.loadout.name,
        usernameKey: key,
      });
      return;
    }

    if (msg.type === 'coop:restore_player') {
      if (!this.isCoopClient() || !msg.loadout || this.appliedCoopRestoreThisMatch) return;
      this.appliedCoopRestoreThisMatch = true;
      this.applyRestoredCoopPlayerSnapshot(msg.loadout);
      return;
    }

    if (msg.type === 'world:snapshot') {
      if (this.isCoopClient()) {
        this.applyWorldSnapshot(msg.snapshot);
      }
    }
  }

  private applyGrantedPickup(kind: 'medkit' | 'rapid' | 'instakill' | 'double' | 'nuke' | 'ammo'): void {
    this.sfx.playPowerup();
    if (kind === 'medkit') {
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.55));
      this.showBanner('MEDKIT COLLECTED', '+55% Health Restored', 'emerald');
    } else if (kind === 'rapid') {
      this.rapidFireTimer = 14;
      this.showBanner('RAPID FIRE OVERDRIVE', '2x Fire Rate for 14s!', 'cyan');
    } else if (kind === 'instakill') {
      this.instaKillTimer = 12;
      this.showBanner('INSTA-KILL ACTIVE', 'Massive Weapon Damage for 12s!', 'rose');
    } else if (kind === 'double') {
      this.doubleCreditsTimer = 18;
      this.showBanner('DOUBLE CREDITS', '2x Credits on All Kills for 18s!', 'amber');
    } else if (kind === 'nuke') {
      this.showBanner('TACTICAL NUKE', 'Wiping all non-boss hostiles!', 'amber');
      this.sfx.playExplosion(1.5);
      if (!this.isCoopClient()) {
        for (const z of [...this.zombies]) {
          if (!z.isBoss) this.damageZombie(z, z.hp + 999, false, true, z.rig.group.position.clone(), true);
          else this.damageZombie(z, Math.round(z.maxHp * 0.25), false, true, z.rig.group.position.clone(), true);
        }
      }
    } else if (kind === 'ammo') {
      this.refillAllWeaponsAmmo(0.6);
      this.showBanner('HOUSE AMMO CRATE', 'Restocked +60% Reserve Ammo', 'amber');
    }
  }

  private sendWorldSnapshot(): void {
    if (!this.isCoopHost()) return;
    const boss = this.zombies.find((z) => z.isBoss && z.hp > 0);
    const allDowned =
      this.localDowned &&
      this.coopState.players.every((p) => p.id === this.coopState.selfId || p.downed || !p.alive);
    const hostTimeFrozen =
      (this.canUseDevTools() && this.devFreezeZombies) ||
      this.coopAdminFreeze ||
      this.coopFreezeTimer > 0 ||
      (this.abilityActiveId === 'freeze' && this.abilityActiveTimer > 0);
    const q = (v: number) => Math.round(v * 20) * 0.05;
    const snapshot: WorldSnapshotPayload = {
      wave: this.wave,
      mapStage: this.mapStage,
      queuedToSpawn: this.spawnQueue.length,
      zombies: this.zombies.slice(0, 80).map((z) => ({
        id: z.id,
        t: z.typeKey,
        x: q(z.rig.group.position.x),
        y: q(z.rig.group.position.y),
        z: q(z.rig.group.position.z),
        ry: Math.round(z.rig.group.rotation.y * 100) * 0.01,
        hp: Math.max(0, Math.round(z.hp)),
        mhp: Math.round(z.maxHp),
        enraged: z.enraged,
        slow: z.slowTimer > 0,
        burn: z.burnTimer > 0,
        stun: z.empStunTimer > 0,
        atk: z.attackAnim > 0.2,
      })),
      doors: this.world.doors
        .map((d, idx) => ({ d, idx }))
        .filter(({ d }) => d.mapStage === this.mapStage)
        .map(({ d, idx }) => ({
          idx,
          open: d.isOpen,
          broken: d.isBroken,
          hp: Math.round(d.hp),
          mhp: Math.round(d.maxHp),
          lv: d.level,
          dir: d.brokenSwingDir === -1 ? -1 : 1,
        })),
      pickups: this.pickups.slice(0, 24).map((p) => ({
        id: p.id,
        t: p.type,
        x: q(p.mesh.position.x),
        z: q(p.mesh.position.z),
      })),
      turrets: this.turrets
        .filter((t) => t.mapStage === this.mapStage)
        .slice(0, 12)
        .map((t) => ({
          id: t.id,
          ownerId: t.ownerId,
          x: q(t.pos.x),
          z: q(t.pos.z),
          ry: Math.round(t.rig.head.rotation.y * 100) * 0.01,
          heat: Math.round(t.heat),
          overheated: t.overheated,
          mapStage: t.mapStage,
        })),
      mines: this.mines
        .filter((m) => m.mapStage === this.mapStage)
        .slice(0, 24)
        .map((m) => ({
          id: m.id,
          ownerId: m.ownerId,
          x: q(m.pos.x),
          z: q(m.pos.z),
          mapStage: m.mapStage,
        })),
      timeFrozen: hostTimeFrozen,
      teamGameOver: this.screen === 'gameover' || allDowned,
      boss: boss
        ? {
            name: ZOMBIE_TYPES[boss.typeKey].name,
            hp: Math.max(0, Math.ceil(boss.hp)),
            maxHp: boss.maxHp,
            enraged: boss.enraged,
          }
        : null,
      objective: this.bounty
        ? {
            wave: this.wave,
            kind: this.bounty.kind,
            title: this.bounty.title,
            target: this.bounty.target,
            reward: this.bounty.reward,
            winnerName: this.bounty.winnerName ?? null,
            failed: Boolean(this.bounty.failed),
            timeLeftSec: this.bounty.timeLeftSec,
            timeLimitSec: this.bounty.timeLimitSec,
          }
        : null,
    };
    this.net.send({ type: 'world:snapshot', snapshot });
  }

  private applyWorldSnapshot(snap: WorldSnapshotPayload): void {
    const sameWaveAndStage = snap.mapStage === this.mapStage && snap.wave === this.wave;
    this.clientTimeFrozen = Boolean(snap.timeFrozen);
    if (snap.wave !== this.wave) {
      const prevWave = this.wave;
      // If the previous wave just finished cleanly on host, allow eligible client to claim untouchable/blitz objective
      if (snap.wave === prevWave + 1 && this.bounty && this.bounty.wave === prevWave && !this.bounty.completed && !this.bounty.failed && !this.bounty.claimedCoop) {
        if (this.bounty.kind === 'untouchable' && !this.bounty.damagedThisWave) {
          this.bounty.claimedCoop = true;
          this.net.send({ type: 'objective:claim', wave: prevWave });
        } else if (this.bounty.kind === 'blitz' && (this.bounty.timeLeftSec ?? 0) > 0) {
          this.bounty.claimedCoop = true;
          this.net.send({ type: 'objective:claim', wave: prevWave });
        }
      }
      this.wave = snap.wave;
      if (snap.wave > prevWave && prevWave === 1 && this.credits <= 250) {
        this.credits += Math.max(0, (snap.wave - 1) * 450);
      }
      this.createWaveBounty(this.wave);
      this.checkCamoMilestones();
      this.showBanner(`WAVE ${this.wave}`, `${MAP_NAMES[snap.mapStage]} — Squad Synchronized`, 'emerald');
    }
    if (snap.objective && snap.objective.wave === this.wave) {
      if (!this.bounty || this.bounty.wave !== snap.objective.wave) {
        this.createWaveBounty(this.wave);
      }
      if (this.bounty) {
        const rawKind = snap.objective.kind;
        if (
          rawKind === 'headshots' ||
          rawKind === 'kills' ||
          rawKind === 'close' ||
          rawKind === 'streak' ||
          rawKind === 'blitz' ||
          rawKind === 'untouchable'
        ) {
          if (this.bounty.kind !== rawKind) {
            this.bounty.kind = rawKind;
            this.bounty.progress = 0;
            this.bounty.claimedCoop = false;
            this.bounty.completed = false;
            this.bounty.failed = false;
            this.bounty.damagedThisWave = false;
          }
        }
        this.bounty.title = snap.objective.title;
        this.bounty.reward = snap.objective.reward;
        this.bounty.target = snap.objective.target;
        this.bounty.timeLeftSec = snap.objective.timeLeftSec;
        this.bounty.timeLimitSec = snap.objective.timeLimitSec;
        if (snap.objective.winnerName) {
          this.bounty.completed = true;
          this.bounty.winnerName = snap.objective.winnerName;
        }
        if (snap.objective.failed && !this.bounty.completed) {
          this.bounty.failed = true;
        }
      }
    }
    if (snap.mapStage !== this.mapStage) {
      this.switchMapStage(snap.mapStage);
    }

    while (this.spawnQueue.length < snap.queuedToSpawn) this.spawnQueue.push('shambler');
    if (this.spawnQueue.length > snap.queuedToSpawn) this.spawnQueue.length = snap.queuedToSpawn;

    // Doors (sync open/broken/rebuilt state, damage shake, breach particles & swing direction)
    for (const ds of snap.doors) {
      const d = this.world.doors[ds.idx];
      if (!d) continue;
      const wasBroken = d.isBroken;
      const prevHp = d.hp;
      const matDirty = d.level !== ds.lv || d.isBroken !== ds.broken;
      d.isOpen = ds.open;
      d.isBroken = ds.broken;
      d.hp = ds.hp;
      d.maxHp = ds.mhp;
      d.level = ds.lv;
      if (ds.dir === 1 || ds.dir === -1) {
        d.brokenSwingDir = ds.dir;
      }
      if (!wasBroken && ds.broken) {
        d.panel.visible = true;
        d.swingVel = d.brokenSwingDir * 13.5;
        this.spawnParticles(this.tmpV6.set(d.cx, 1.5, d.cz), 0x78350f, 12);
        this.spawnParticles(this.tmpV6.set(d.cx, 1.5, d.cz), 0xfef08a, 4);
        this.sfx.playExplosion(0.45);
        this.showToast(`${d.name} Door Breached!`);
      } else if (wasBroken && !ds.broken) {
        d.panel.visible = true;
        d.swingVel = 0;
        d.damageShake = 0;
        d.pivot.rotation.z = 0;
      } else if (!ds.broken && ds.hp < prevHp) {
        d.damageShake = 0.28;
        this.spawnParticles(this.tmpV6.set(d.cx, 1.5, d.cz), 0x92400e, 5);
      }
      if (matDirty) {
        const colors = [d.mapStage === 1 ? 0x78350f : 0x334155, 0x475569, 0x0f766e, 0x1d4ed8, 0x7e22ce];
        d.panelMat.color.setHex(colors[d.level - 1] || 0x7e22ce);
        if (d.isBroken) d.panelMat.color.multiplyScalar(0.62);
      }
    }

    // Zombies reconcile (zero per-snapshot Map/Set allocation)
    const incomingIds = this.zombieIdsScratch;
    incomingIds.clear();
    for (let i = 0; i < snap.zombies.length; i++) incomingIds.add(snap.zombies[i].id);

    const byId = this.zombieByIdScratch;
    byId.clear();
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (!incomingIds.has(z.id)) {
        this.zombies.splice(i, 1);
        if (sameWaveAndStage) {
          // Fallback death collapse animation if combat:zombie_died arrived late or was skipped
          this.spawnZombieDeathRagdoll(z, false, false);
        } else {
          this.scene.remove(z.rig.group);
          disposeObjectSafe(z.rig.group);
        }
      } else {
        byId.set(z.id, z);
      }
    }

    for (const zs of snap.zombies) {
      let z = byId.get(zs.id);
      if (!z) {
        const cfg = ZOMBIE_TYPES[zs.t];
        const rig = buildZombieMesh(zs.t);
        rig.group.position.set(zs.x, zs.y, zs.z);
        rig.group.rotation.y = zs.ry;
        this.scene.add(rig.group);
        z = {
          id: zs.id,
          typeKey: zs.t,
          rig,
          hp: zs.hp,
          maxHp: zs.mhp,
          speed: cfg.speed,
          damage: cfg.damage,
          isBoss: !!cfg.isBoss,
          enraged: zs.enraged,
          walkPhase: Math.random() * Math.PI * 2,
          attackCd: 0,
          abilityCd: 3,
          abilityIdx: 0,
          hitFlash: 0,
          slowTimer: zs.slow ? 1 : 0,
          burnTimer: zs.burn ? 1 : 0,
          burnTick: 0,
          empStunTimer: zs.stun ? 1 : 0,
          knockVel: new THREE.Vector3(zs.ry, 0, 0),
          stuckTimer: 0,
          lastPos: rig.group.position.clone(),
          flankDir: new THREE.Vector2(),
          flankTimer: 0,
          attackAnim: zs.atk ? 0.6 : 0,
          flinchTimer: 0,
          leapTime: 0,
          leapDur: 0,
          burnFxCd: 0,
        };
        this.zombies.push(z);
      } else {
        // Trigger visible hit flash, flinch & blood spray whenever zombie loses HP (from self, host, teammates, or turrets)
        if (zs.hp < z.hp) {
          if (z.hitFlash <= 0.03) {
            const zPos = z.rig.group.position;
            const s = ZOMBIE_TYPES[z.typeKey].scale;
            this.spawnParticles(this.tmpV6.set(zPos.x, zPos.y + 1.2 * s, zPos.z), 0xdc2626, 4);
          }
          z.hitFlash = Math.max(z.hitFlash, 0.12);
          z.flinchTimer = Math.max(z.flinchTimer, 0.18);
          for (let m = 0; m < z.rig.hitMaterials.length; m++) {
            z.rig.hitMaterials[m].emissive.setHex(0x991b1b);
          }
        }
        z.hp = zs.hp;
        z.maxHp = zs.mhp;
        z.enraged = zs.enraged;
        z.slowTimer = zs.slow ? 0.5 : 0;
        z.burnTimer = zs.burn ? 0.5 : 0;
        z.empStunTimer = zs.stun ? 0.5 : 0;
        if (zs.atk && z.attackAnim <= 0.05) z.attackAnim = 0.85;
        z.lastPos.set(zs.x, zs.y, zs.z);
        z.knockVel.set(zs.ry, 0, 0);
      }
      z.rig.hpBarFill.scale.x = Math.max(0.001, z.hp / Math.max(1, z.maxHp));
    }
    this.syncCombatMusic();

    // Pickups reconcile
    const incomingPk = this.pickupIdsScratch;
    incomingPk.clear();
    for (let i = 0; i < snap.pickups.length; i++) incomingPk.add(snap.pickups[i].id);
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      if (!incomingPk.has(this.pickups[i].id)) {
        const rm = this.pickups[i];
        this.scene.remove(rm.mesh);
        disposeObjectSafe(rm.mesh);
        this.pickups.splice(i, 1);
      }
    }
    for (const ps of snap.pickups) {
      if (!this.pickups.some((p) => p.id === ps.id)) {
        const mesh = createPickupModel(ps.t);
        mesh.position.set(ps.x, 0.55, ps.z);
        this.scene.add(mesh);
        this.pickups.push({ id: ps.id, type: ps.t, mesh, life: 999 });
      }
    }

    // Deployables reconcile (authoritative turrets & mines from Host)
    const nowMs = performance.now();
    if (Array.isArray(snap.turrets)) {
      const incomingTurrets = new Map(snap.turrets.map((t) => [t.id, t]));
      for (let i = this.turrets.length - 1; i >= 0; i--) {
        const t = this.turrets[i];
        if (t.mapStage !== this.mapStage) continue;
        const inc = incomingTurrets.get(t.id);
        if (!inc) {
          if (t.pendingLocalUntil && nowMs < t.pendingLocalUntil) {
            // Re-send once if host hasn't acknowledged our freshly placed turret yet
            if (t.placedAt && !t.resentOnce && nowMs - t.placedAt > 650) {
              t.resentOnce = true;
              this.net.send({
                type: 'deploy:placed',
                id: t.id,
                kind: 'turret',
                x: t.pos.x,
                z: t.pos.z,
                mapStage: t.mapStage,
              });
            }
            continue;
          }
          this.scene.remove(t.rig.group);
          disposeObjectSafe(t.rig.group);
          this.turrets.splice(i, 1);
        } else {
          t.pendingLocalUntil = undefined;
          t.ownerId = inc.ownerId;
          t.targetYaw = inc.ry;
          t.heat = inc.heat;
          t.overheated = inc.overheated;
          incomingTurrets.delete(t.id);
        }
      }
      for (const inc of incomingTurrets.values()) {
        if (inc.mapStage !== this.mapStage) continue;
        const pos = new THREE.Vector3(inc.x, 0.06, inc.z);
        const rig = createTurretMesh(false);
        rig.group.position.copy(pos);
        rig.head.rotation.y = inc.ry;
        this.scene.add(rig.group);
        this.turrets.push({
          id: inc.id,
          ownerId: inc.ownerId,
          rig,
          pos,
          mapStage: inc.mapStage,
          fireCd: 0,
          flashTimer: 0,
          heat: inc.heat,
          overheated: inc.overheated,
          targetYaw: inc.ry,
        });
      }
    }

    if (Array.isArray(snap.mines)) {
      const incomingMines = new Map(snap.mines.map((m) => [m.id, m]));
      for (let i = this.mines.length - 1; i >= 0; i--) {
        const m = this.mines[i];
        if (m.mapStage !== this.mapStage) continue;
        const inc = incomingMines.get(m.id);
        if (!inc) {
          if (m.pendingLocalUntil && nowMs < m.pendingLocalUntil) {
            if (m.placedAt && !m.resentOnce && nowMs - m.placedAt > 650) {
              m.resentOnce = true;
              this.net.send({
                type: 'deploy:placed',
                id: m.id,
                kind: 'mine',
                x: m.pos.x,
                z: m.pos.z,
                mapStage: m.mapStage,
              });
            }
            continue;
          }
          this.scene.remove(m.mesh);
          disposeObjectSafe(m.mesh);
          this.mines.splice(i, 1);
        } else {
          m.pendingLocalUntil = undefined;
          m.ownerId = inc.ownerId;
          incomingMines.delete(m.id);
        }
      }
      for (const inc of incomingMines.values()) {
        if (inc.mapStage !== this.mapStage) continue;
        const pos = new THREE.Vector3(inc.x, 0.06, inc.z);
        const mesh = createMineMesh(false);
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.mines.push({ id: inc.id, ownerId: inc.ownerId, mesh, pos, mapStage: inc.mapStage });
      }
    }

    if (snap.teamGameOver && this.screen !== 'gameover') {
      this.teamGameOverSent = true;
      this.localDowned = true;
      this.enterGameOver();
    }
  }

  public toggleFlashlight(): void {
    this.flashlightOn = !this.flashlightOn;
    this.flashlight.visible = this.flashlightOn;
    this.flashlightFill.visible = this.flashlightOn;
    this.sfx.playDoor();
    this.emitHud();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.sfx.setMusicEnabled(enabled);
    this.emitHud();
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfx.setSfxEnabled(enabled);
    this.emitHud();
  }

  public setLightQuality(val: number): void {
    this.lightQuality = Math.max(0, Math.min(100, Math.round(val)));
    this.world.setLightQuality(this.lightQuality);
    if (this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = false;
      this.world.dirLight.castShadow = false;
    } else if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.emitHud();
  }

  public setControlMode(mode: ControlMode): void {
    this.controlMode = mode;
    this.isMobile = mode === 'auto' ? detectIsMobileDevice() : mode === 'mobile';
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileFireDown = false;
    this.mobileReviveDown = false;
    if (this.isMobile) this.exitPointerLock();
    this.emitHud();
  }

  public setAutoFire(enabled: boolean): void {
    this.autoFire = enabled;
    this.emitHud();
  }

  public setAimAssist(enabled: boolean): void {
    this.aimAssist = enabled;
    try {
      window.localStorage.setItem('dz3d_aim_assist_v1', enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    this.emitHud();
  }

  public setMobileSensitivity(sens: number): void {
    this.mobileSensitivity = THREE.MathUtils.clamp(sens, 0.4, 2.4);
  }

  public setMobileCustomizerOpen(open: boolean): void {
    this.mobileCustomizerOpen = open;
    if (open) {
      this.mobileMoveX = 0;
      this.mobileMoveY = 0;
      this.mobileFireDown = false;
      this.mobileReviveDown = false;
      this.exitPointerLock();
    }
  }

  public setMobileMove(x: number, y: number): void {
    this.mobileMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.mobileMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public applyMobileLook(dx: number, dy: number): void {
    if (this.screen !== 'playing') return;
    const sens = (this.isAds ? 0.0032 : 0.0054) * this.mobileSensitivity;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -Math.PI / 2 + 0.08, Math.PI / 2 - 0.08);
    const swayScale = this.isAds ? 0.00022 : 0.0006;
    this.weaponSwayX = THREE.MathUtils.clamp(this.weaponSwayX - dx * swayScale, -0.045, 0.045);
    this.weaponSwayY = THREE.MathUtils.clamp(this.weaponSwayY + dy * swayScale, -0.035, 0.035);
  }

  public setMobileFire(firing: boolean): void {
    if (this.screen !== 'playing') {
      this.mobileFireDown = false;
      return;
    }
    this.mobileFireDown = firing;
    if (firing) {
      this.sfx.init();
      if (this.deployPreview) this.placeDeployPreview();
      else if (this.currentWeapon !== 'railgun') this.attemptShoot();
    }
  }

  public setMobileRevive(holding: boolean): void {
    this.mobileReviveDown = holding;
  }

  public mobileToggleAds(): void {
    if (this.screen !== 'playing') return;
    this.isAds = !this.isAds;
    this.emitHud();
  }

  public mobileJump(): void {
    if (this.screen !== 'playing') return;
    if (this.onGround) {
      this.velY = 7.4;
      this.onGround = false;
    }
  }

  public mobileReload(): void {
    if (this.screen !== 'playing') return;
    this.startReload();
  }

  public mobileGrenade(): void {
    if (this.screen !== 'playing') return;
    this.throwGrenade();
  }

  public mobileMelee(): void {
    if (this.screen !== 'playing') return;
    this.triggerMeleeShove();
  }

  public mobileEmp(): void {
    if (this.screen !== 'playing') return;
    this.triggerOrbitalEmp();
  }

  public mobileAbility(): void {
    if (this.screen !== 'playing') return;
    this.activateEquippedAbility();
  }

  public mobileDeploy(kind: 'mine' | 'turret'): void {
    if (this.screen !== 'playing') return;
    this.toggleDeployPreview(kind);
  }

  public mobilePlaceDeploy(): void {
    if (this.screen !== 'playing' || !this.deployPreview) return;
    this.placeDeployPreview();
  }

  public mobileCancelDeploy(): void {
    if (!this.deployPreview) return;
    this.cancelDeployPreview();
    this.emitHud();
  }

  public mobileInteractDoor(): void {
    if (this.screen !== 'playing') return;
    this.interactNearestDoor();
  }

  public mobileUpgradeDoor(): void {
    if (this.screen !== 'playing') return;
    this.upgradeNearestDoor();
  }

  public mobileUseMysteryBox(): void {
    if (this.screen !== 'playing') return;
    this.tryUseMysteryBox();
  }

  public mobileCycleWeapon(dir: number): void {
    if (this.screen !== 'playing') return;
    this.cycleWeapon(dir);
  }

  public mobileSquadOrder(): void {
    if (this.screen !== 'playing' || this.isCoopActive()) return;
    if (!this.npc.unlocked) {
      this.openNpcMenu();
      return;
    }
    this.toggleNpcHold();
  }

  public requestPointerLock(): void {
    if (this.isMobile) return;
    try {
      Promise.resolve(this.renderer.domElement.requestPointerLock?.()).catch(() => {
        // fallback drag look handles sandboxed iframes or keyboard-triggered unlocks
      });
    } catch {
      // fallback drag look handles sandboxed iframes
    }
  }

  private exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  private showToast(msg: string, duration = 2.4): void {
    this.toast = msg;
    this.toastTimer = duration;
    this.emitHud();
  }

  private showBanner(title: string, subtitle: string, tone: 'emerald' | 'amber' | 'rose' | 'cyan' = 'emerald'): void {
    this.banner = { title, subtitle, tone };
    this.bannerTimer = 3.2;
    this.emitHud();
  }

  // =========================================================================
  // SHOP & UPGRADE ACTIONS
  // =========================================================================
  public buyOrEquipWeapon(id: WeaponId): void {
    const w = WEAPONS[id];
    if (this.ownedWeapons[id]) {
      this.equipWeapon(id);
      this.emitHud();
      return;
    }
    if (this.credits < w.cost) {
      this.showToast(`Need $${w.cost.toLocaleString()} for ${w.shortName}`);
      return;
    }
    this.credits -= w.cost;
    this.ownedWeapons[id] = true;
    const stats = this.getWeaponStats(id);
    this.weaponAmmo[id] = stats.magSize;
    this.weaponReserve[id] = stats.maxReserve;
    this.equipWeapon(id);
    this.sfx.playPowerup();
    this.showToast(`Purchased ${w.name}!`);
  }

  public upgradeWeapon(id: WeaponId, stat: UpgradeStat): void {
    if (!this.ownedWeapons[id]) return;
    if (this.weaponUpgrades[id][stat] >= 5) return;
    const cost = this.getUpgradeCost(id, stat);
    if (this.credits < cost) {
      this.showToast(`Need $${cost.toLocaleString()}`);
      return;
    }
    this.credits -= cost;
    this.weaponUpgrades[id][stat] += 1;
    if (stat === 'magSize') {
      const s = this.getWeaponStats(id);
      this.weaponAmmo[id] = s.magSize;
      this.weaponReserve[id] = s.maxReserve;
    }
    this.sfx.playPowerup();
    this.emitHud();
  }

  public buyOrEquipArmor(id: ArmorId): void {
    const cfg = ARMOR_TIERS[id];
    if (this.ownedArmors[id]) {
      this.armorId = id;
      this.recalcMaxStats(false);
      this.showToast(`Equipped ${cfg.name}`);
      return;
    }
    if (cfg.reqId && !this.ownedArmors[cfg.reqId]) {
      this.showToast(`Unlock ${ARMOR_TIERS[cfg.reqId].name} first!`);
      return;
    }
    if (this.credits < cfg.cost) {
      this.showToast(`Need $${cfg.cost.toLocaleString()}`);
      return;
    }
    this.credits -= cfg.cost;
    this.ownedArmors[id] = true;
    this.armorId = id;
    this.recalcMaxStats(true);
    this.sfx.playPowerup();
    this.showToast(`Equipped ${cfg.name}!`);
  }

  public buyOrEquipCamo(camoId: CamoId, targetWeaponId?: WeaponId): void {
    const cfg = CAMOS[camoId];
    const wId = targetWeaponId ?? this.currentWeapon;
    if (!this.unlockedCamos[camoId]) {
      if (cfg.milestone && cfg.cost === 0) {
        this.showToast(`Locked: ${cfg.milestone.label}`, 2.6);
        return;
      }
      if (this.credits < cfg.cost) {
        this.showToast(`Need $${cfg.cost.toLocaleString()} for ${cfg.name}`);
        return;
      }
      this.credits -= cfg.cost;
      this.unlockedCamos[camoId] = true;
      this.sfx.playPowerup();
      this.showToast(`Unlocked & equipped ${cfg.name} on ${WEAPONS[wId].shortName}!`);
    } else {
      this.sfx.playDoor();
      this.showToast(`${cfg.name} applied to ${WEAPONS[wId].shortName}`);
    }
    this.weaponCamos[wId] = camoId;
    this.saveCamoProgress();
    if (wId === this.currentWeapon) {
      this.equipWeapon(this.currentWeapon, true);
      this.localSwatCamo = camoId;
      this.setSwatRigWeapon(this.localSwatRig, this.currentWeapon, camoId);
    }
    this.emitHud();
  }

  public applyCamoToAllWeapons(camoId: CamoId): void {
    if (!this.unlockedCamos[camoId]) {
      this.buyOrEquipCamo(camoId, this.currentWeapon);
      if (!this.unlockedCamos[camoId]) return;
    }
    for (const id of WEAPON_ORDER) {
      this.weaponCamos[id] = camoId;
    }
    this.saveCamoProgress();
    this.equipWeapon(this.currentWeapon, true);
    this.localSwatCamo = camoId;
    this.setSwatRigWeapon(this.localSwatRig, this.currentWeapon, camoId);
    this.sfx.playPowerup();
    this.showToast(`${CAMOS[camoId].name} applied to all 11 weapons!`);
    this.emitHud();
  }

  public inspectWeaponFromShop(weaponId?: WeaponId): void {
    const target = weaponId && this.ownedWeapons[weaponId] ? weaponId : this.currentWeapon;
    if (target !== this.currentWeapon) {
      this.equipWeapon(target, true);
    }
    this.resumeGame();
    this.inspectWeapon();
  }

  public upgradeBioPerk(id: BioPerkId): void {
    const cfg = BIO_PERKS[id];
    const lv = this.bioPerks[id];
    if (lv >= cfg.maxLv) return;
    const cost = cfg.baseCost + lv * cfg.costStep;
    if (this.credits < cost) {
      this.showToast(`Need $${cost.toLocaleString()}`);
      return;
    }
    this.credits -= cost;
    this.bioPerks[id] += 1;
    this.recalcMaxStats(true);
    this.sfx.playPowerup();
    this.emitHud();
  }

  private recalcMaxStats(healDiff: boolean): void {
    const armorHp = ARMOR_TIERS[this.armorId].maxHp;
    const nextMax = armorHp + this.bioPerks.regen * 15;
    if (healDiff && nextMax > this.maxHp) {
      this.hp = Math.min(nextMax, this.hp + (nextMax - this.maxHp));
    }
    this.maxHp = nextMax;
    this.hp = Math.min(this.hp, this.maxHp);
    this.maxGrenades = 6 + Math.floor(this.bioPerks.scavenger / 2);
  }

  public buyOrEquipAbility(id: AbilityId): void {
    const cfg = ABILITIES[id];
    if (this.ownedAbilities[id]) {
      this.equippedAbility = id;
      this.showToast(`Equipped ${cfg.name} [T]`);
      return;
    }
    if (this.credits < cfg.cost) {
      this.showToast(`Need $${cfg.cost.toLocaleString()}`);
      return;
    }
    this.credits -= cfg.cost;
    this.ownedAbilities[id] = true;
    this.equippedAbility = id;
    this.sfx.playPowerup();
    this.showToast(`Unlocked ${cfg.name}! Press [T] to activate.`);
  }

  public upgradeAbility(id: AbilityId): void {
    if (!this.ownedAbilities[id]) return;
    const lv = this.abilityUpgrades[id];
    if (lv >= 5) return;
    const cost = 3500 + lv * 2800;
    if (this.credits < cost) {
      this.showToast(`Need $${cost.toLocaleString()}`);
      return;
    }
    this.credits -= cost;
    this.abilityUpgrades[id] += 1;
    this.sfx.playPowerup();
    this.emitHud();
  }

  public buyOrEquipAmmoMod(id: AmmoModId): void {
    const cfg = AMMO_MODS[id];
    if (this.ownedAmmoMods[id]) {
      this.ammoMod = id;
      this.showToast(`Equipped ${cfg.name}`);
      return;
    }
    if (this.credits < cfg.cost) {
      this.showToast(`Need $${cfg.cost.toLocaleString()}`);
      return;
    }
    this.credits -= cfg.cost;
    this.ownedAmmoMods[id] = true;
    this.ammoMod = id;
    this.sfx.playPowerup();
    this.showToast(`Unlocked ${cfg.name}!`);
  }

  public buySupply(kind: 'medkit' | 'ammo' | 'grenade' | 'mine' | 'turret'): void {
    if (kind === 'medkit') {
      if (this.hp >= this.maxHp) return this.showToast('Already at full HP');
      if (this.credits < 250) return this.showToast('Need $250');
      this.credits -= 250;
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.55));
      this.sfx.playPowerup();
      this.showToast('Medkit Applied!');
    } else if (kind === 'ammo') {
      if (this.credits < 180) return this.showToast('Need $180');
      this.credits -= 180;
      this.refillAllWeaponsAmmo(1.0);
      this.sfx.playReload();
      if (this.isCoopActive()) {
        const myName = this.coopState.selfName || 'Teammate';
        this.net.send({ type: 'coop:ammo_bought', buyerName: myName });
        this.showToast('All Weapons Restocked! Teammates received 50% ammo.');
      } else {
        this.showToast('All Weapons Restocked!');
      }
    } else if (kind === 'grenade') {
      if (this.grenades >= this.maxGrenades) return this.showToast('Grenades Full');
      if (this.credits < 220) return this.showToast('Need $220');
      this.credits -= 220;
      this.grenades = Math.min(this.maxGrenades, this.grenades + 2);
      this.sfx.playPowerup();
      this.showToast('+2 Frag Grenades!');
    } else if (kind === 'mine') {
      if (this.minesOwned + this.countOwnedMines() >= 6) return this.showToast('Max 6 C4 Mines');
      if (this.credits < 3000) return this.showToast('Need $3,000');
      this.credits -= 3000;
      this.minesOwned += 1;
      this.sfx.playPowerup();
      this.showToast('Bought C4 Mine! Press [V] to deploy.');
    } else if (kind === 'turret') {
      if (this.turretsOwned + this.countOwnedTurrets() >= 2) return this.showToast('Max 2 Auto-Turrets');
      if (this.credits < 12000) return this.showToast('Need $12,000');
      this.credits -= 12000;
      this.turretsOwned += 1;
      this.sfx.playPowerup();
      this.showToast('Bought Auto-Turret! Press [X] to deploy.');
    }
    this.emitHud();
  }

  // =========================================================================
  // AI SQUAD MATE ACTIONS
  // =========================================================================
  public unlockNpc(): void {
    if (this.isCoopActive()) {
      this.showToast('AI Squad Mate is disabled in Co-op mode', 2.2);
      return;
    }
    if (this.npc.unlocked) return;
    if (this.credits < NPC_UNLOCK_COST) return this.showToast(`Need $${NPC_UNLOCK_COST.toLocaleString()}`);
    this.credits -= NPC_UNLOCK_COST;
    this.npc.unlocked = true;
    this.npc.downed = false;
    this.npc.hp = this.npc.maxHp;
    this.npcRig.group.visible = true;
    this.placeNpcNearPlayer();
    this.sfx.playPowerup();
    this.showBanner('SQUAD MATE DEPLOYED', 'Press [N] to upgrade weapons & armor!', 'cyan');
    this.emitHud();
  }

  public toggleNpcHold(): void {
    if (this.isCoopActive() || !this.npc.unlocked) return;
    this.npc.holdPosition = !this.npc.holdPosition;
    this.showToast(this.npc.holdPosition ? 'Squad Mate: HOLDING POSITION' : 'Squad Mate: FOLLOWING');
    this.emitHud();
  }

  public npcBuyOrEquipWeapon(id: WeaponId): void {
    if (this.isCoopActive() || !this.npc.unlocked) return;
    if (this.npc.ownedWeapons.has(id)) {
      this.npc.equippedId = id;
      this.npc.isReloading = false;
      this.npc.reloadTimer = 0;
      if (this.npc.magAmmo[id] === undefined) {
        this.npc.magAmmo[id] = this.getNpcWeaponStats(id).magSize;
      }
      this.npcRig.weaponAnchor.rotation.x = 0;
      this.rebuildNpcWeaponMesh();
      this.emitHud();
      return;
    }
    const cost = Math.round(WEAPONS[id].cost * 1.15);
    if (this.credits < cost) return this.showToast(`Need $${cost.toLocaleString()}`);
    this.credits -= cost;
    this.npc.ownedWeapons.add(id);
    this.npc.equippedId = id;
    this.npc.magAmmo[id] = this.getNpcWeaponStats(id).magSize;
    this.npc.isReloading = false;
    this.npc.reloadTimer = 0;
    this.npcRig.weaponAnchor.rotation.x = 0;
    this.rebuildNpcWeaponMesh();
    this.sfx.playPowerup();
    this.emitHud();
  }

  public npcUpgradeWeapon(id: WeaponId, stat: NpcUpgradeStat): void {
    if (this.isCoopActive() || !this.npc.unlocked || !this.npc.ownedWeapons.has(id)) return;
    const u = this.getNpcUpgrades(id);
    if (u[stat] >= 5) return;
    const cost = Math.round((WEAPONS[id].cost * 0.3 + 400) * (1 + u[stat] * 0.85));
    if (this.credits < cost) return this.showToast(`Need $${cost.toLocaleString()}`);
    this.credits -= cost;
    u[stat] += 1;
    if (stat === 'mag') this.npc.magAmmo[id] = this.getNpcWeaponStats(id).magSize;
    this.sfx.playPowerup();
    this.emitHud();
  }

  public npcBuyArmor(key: keyof typeof NPC_ARMOR_SHOP): void {
    if (this.isCoopActive() || !this.npc.unlocked) return;
    if (key === 'medkit') {
      const item = NPC_ARMOR_SHOP.medkit;
      if (this.npc.hp >= this.npc.maxHp) return this.showToast('Squad Mate at full HP');
      if (this.credits < item.cost) return this.showToast(`Need $${item.cost}`);
      this.credits -= item.cost;
      this.npc.hp = Math.min(this.npc.maxHp, this.npc.hp + item.amount);
    } else if (key === 'vest') {
      const item = NPC_ARMOR_SHOP.vest;
      if (this.npc.armor >= this.npc.maxArmor) return this.showToast('Squad Armor Full');
      if (this.credits < item.cost) return this.showToast(`Need $${item.cost}`);
      this.credits -= item.cost;
      this.npc.armor = Math.min(this.npc.maxArmor, this.npc.armor + item.amount);
    } else if (key === 'full') {
      const item = NPC_ARMOR_SHOP.full;
      if (this.npc.armor >= this.npc.maxArmor) return this.showToast('Squad Armor Full');
      if (this.credits < item.cost) return this.showToast(`Need $${item.cost}`);
      this.credits -= item.cost;
      this.npc.armor = this.npc.maxArmor;
    } else {
      const item = NPC_ARMOR_SHOP[key];
      const ownedTier = this.npc.maxArmor >= item.maxArmor;
      const cost = ownedTier ? item.refillCost : item.cost;
      if (ownedTier && this.npc.armor >= this.npc.maxArmor) return this.showToast('Armor Already Full');
      if (this.credits < cost) return this.showToast(`Need $${cost.toLocaleString()}`);
      this.credits -= cost;
      this.npc.maxArmor = Math.max(this.npc.maxArmor, item.maxArmor);
      this.npc.dmgReduction = Math.max(this.npc.dmgReduction, item.dmgReduction);
      this.npc.armor = this.npc.maxArmor;
    }
    this.sfx.playPowerup();
    this.emitHud();
  }

  private getNpcUpgrades(id: WeaponId) {
    if (!this.npc.upgrades[id]) this.npc.upgrades[id] = { dmg: 0, rof: 0, reload: 0, mag: 0 };
    return this.npc.upgrades[id];
  }

  private getNpcWeaponStats(id: WeaponId) {
    const w = WEAPONS[id];
    const u = this.getNpcUpgrades(id);
    const playerStats = this.getWeaponStats(id);
    const waveMult = 1 + Math.max(0, this.wave - 1) * 0.0125;
    const pelletFactor = w.pellets > 1 ? Math.round(w.pellets * 0.55) : 1;

    // NPC damage must NEVER exceed player's damage — always capped at 75% of player's damage
    // (Railgun is nerfed further to 55% of player's railgun damage)
    const ratioCap = w.isRailgun ? 0.55 : 0.75;
    const playerEffectiveDmg = playerStats.damage * pelletFactor;
    const maxAllowedDmg = Math.max(1, Math.floor(playerEffectiveDmg * ratioCap));
    const npcUpgradedDmg = Math.max(
      1,
      Math.floor(w.damage * pelletFactor * (1 + u.dmg * 0.22) * waveMult * ratioCap)
    );
    const dmg = Math.min(maxAllowedDmg, npcUpgradedDmg);

    // Nerfed fire rate — Railgun includes full AI charge delay instead of spamming post-shot fireRate
    const fireRate = w.isRailgun
      ? Math.max(1.75, (2.6 + w.fireRate) * Math.pow(0.91, u.rof))
      : Math.max(0.14, w.fireRate * 1.55 * Math.pow(0.94, u.rof));
    const magSize = Math.round(w.magSize * (1 + u.mag * 0.25));
    const reloadTime = Math.max(0.9, w.reloadTime * 1.2 * Math.pow(0.9, u.reload));
    const range = w.isShotgun ? 18 : id === 'sniper' || id === 'railgun' ? 42 : 30;
    return { dmg, fireRate, magSize, reloadTime, range, isLauncher: !!w.isLauncher, isRailgun: !!w.isRailgun };
  }

  private rebuildNpcWeaponMesh(): void {
    if (this.npcWeaponRig) {
      this.npcWeaponRig.dispose?.();
      this.npcRig.weaponAnchor.remove(this.npcWeaponRig.root);
      this.npcWeaponRig = null;
    }
    while (this.npcRig.weaponAnchor.children.length > 0) {
      const child = this.npcRig.weaponAnchor.children[0];
      this.npcRig.weaponAnchor.remove(child);
      disposeObjectSafe(child);
    }
    const rig = buildWeaponViewmodel(this.npc.equippedId, false);
    this.npcWeaponRig = rig;
    this.npcRig.weaponAnchor.add(rig.root);
  }

  private placeNpcNearPlayer(): void {
    this.npcRig.group.position.set(this.playerPivot.position.x + 2.2, 0, this.playerPivot.position.z + 1.4);
    this.resolveCollision(this.npcRig.group.position, 0.55);
  }

  // =========================================================================
  // EXCLUSIVE ADMIN DEVELOPER CONSOLE (Itztathim Account Only)
  // =========================================================================
  private canUseDevTools(): boolean {
    return this.adminDevAuthorized && Boolean(this.activeProfileUid);
  }

  private resetGrantedPowers(): void {
    this.grantedGodMode = false;
    this.grantedFlight = false;
    this.grantedSpeedMult = 1;
    this.grantedZeroCooldowns = false;
    this.grantedInfiniteAmmo = false;
    this.grantedOneHitKill = false;
    this.mobileFlyDir = 0;
  }

  private hasGodMode(): boolean {
    return (this.canUseDevTools() && this.godMode) || this.grantedGodMode;
  }

  private hasFlight(): boolean {
    return (this.canUseDevTools() && this.devFlight) || this.grantedFlight;
  }

  private getEffectiveSpeedMult(): number {
    const adminSpd = this.canUseDevTools() ? this.devSpeedMult : 1;
    return Math.max(adminSpd, this.grantedSpeedMult);
  }

  private hasZeroCooldowns(): boolean {
    return (this.canUseDevTools() && this.devZeroCooldowns) || this.grantedZeroCooldowns;
  }

  private hasInfiniteAmmo(): boolean {
    return (this.canUseDevTools() && this.devInfiniteAmmo) || this.grantedInfiniteAmmo;
  }

  private hasOneHitKill(): boolean {
    return (this.canUseDevTools() && this.devOneHitKill) || this.grantedOneHitKill;
  }

  private resetAllDevCheats(silent = false): void {
    this.devPanelOpen = false;
    this.godMode = false;
    this.devFlight = false;
    this.devNoclip = false;
    this.devSpeedMult = 1;
    this.devZeroCooldowns = false;
    this.devInfiniteAmmo = false;
    this.devOneHitKill = false;
    this.devFreezeZombies = false;
    this.mobileFlyDir = 0;
    if (!silent) {
      this.showToast('All Admin Dev Cheats Reset');
      this.emitHud();
    }
  }

  public devResetAllCheats(): void {
    if (!this.canUseDevTools()) return;
    const wasFrozen = this.devFreezeZombies || this.coopAdminFreeze;
    const keepOpen = this.devPanelOpen;
    this.resetAllDevCheats(true);
    this.coopAdminFreeze = false;
    this.devPanelOpen = keepOpen;
    if (wasFrozen) {
      if (this.isCoopClient()) {
        this.net.send({ type: 'admin:world_action', action: { kind: 'freeze_zombies', enabled: false } });
      } else if (this.isCoopHost()) {
        this.sendWorldSnapshot();
      }
    }
    this.showToast('All Admin Dev Cheats Reset to Default');
    this.emitHud();
  }

  public devGiveCredits(amount: number): void {
    if (!this.canUseDevTools()) return;
    const clean = Math.round(Number(amount) || 0);
    if (!clean) return;
    this.credits = Math.max(0, this.credits + clean);
    this.showToast(`+$${clean.toLocaleString()} Credits`);
    this.emitHud();
  }

  public devGiveScore(amount: number): void {
    if (!this.canUseDevTools()) return;
    const clean = Math.round(Number(amount) || 0);
    if (!clean) return;
    this.score = Math.max(0, this.score + clean);
    if (this.score > this.stats.bestScore) {
      this.stats.bestScore = this.score;
      this.saveStats();
    }
    this.showToast(`+${clean.toLocaleString()} Score Points`);
    this.emitHud();
  }

  public devAddKills(amount: number): void {
    if (!this.canUseDevTools()) return;
    const clean = Math.max(0, Math.round(Number(amount) || 0));
    if (!clean) return;
    this.kills += clean;
    this.stats.totalKills += clean;
    if (this.kills > this.stats.bestKills) {
      this.stats.bestKills = this.kills;
    }
    this.recordWeaponKill(this.currentWeapon, false);
    this.checkCamoMilestones();
    this.saveStats();
    this.showToast(`+${clean.toLocaleString()} Kills Added`);
    this.emitHud();
  }

  public devJumpWave(waveNum: number): void {
    if (!this.canUseDevTools()) return;
    const target = Math.max(1, Math.min(9999, Math.round(Number(waveNum) || 1)));
    if (this.isCoopClient()) {
      this.net.send({ type: 'admin:world_action', action: { kind: 'jump_wave', wave: target } });
      this.showToast(`Sent Wave ${target} Jump to Host`);
      return;
    }
    this.clearZombies();
    this.startWave(target);
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.emitHud();
  }

  public devSwitchMap(stage: 1 | 2 | 3): void {
    if (!this.canUseDevTools()) return;
    if (this.isCoopClient()) {
      this.net.send({ type: 'admin:world_action', action: { kind: 'switch_map', mapStage: stage } });
      this.showToast(`Sent Sector ${stage} Switch to Host`);
      return;
    }
    this.switchMapStage(stage);
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.emitHud();
  }

  public devTogglePanel(open?: boolean): void {
    if (!this.canUseDevTools()) {
      this.devPanelOpen = false;
      return;
    }
    const next = open !== undefined ? open : !this.devPanelOpen;
    this.devPanelOpen = next;
    if (next) {
      this.keys.clear();
      this.mouseDown = false;
      this.fFireDown = false;
      this.mobileFireDown = false;
      this.isAds = false;
      this.dragLooking = false;
      this.mobileMoveX = 0;
      this.mobileMoveY = 0;
      this.mobileFlyDir = 0;
      this.exitPointerLock();
    } else if (this.screen === 'playing' && !this.isMobile) {
      this.requestPointerLock();
    }
    this.emitHud();
  }

  public devToggleGodMode(): void {
    if (!this.canUseDevTools()) return;
    this.godMode = !this.godMode;
    if (this.godMode) {
      this.localDowned = false;
      this.hp = this.maxHp;
      this.damageFlash = 0;
      this.sendLocalNetState(false);
    }
    this.showToast(this.godMode ? 'INFINITE HEALTH: ON' : 'INFINITE HEALTH: OFF');
    this.emitHud();
  }

  public devToggleFlight(): void {
    if (!this.canUseDevTools()) return;
    this.devFlight = !this.devFlight;
    this.mobileFlyDir = 0;
    if (this.devFlight) {
      this.velY = 0;
      if (this.playerPivot.position.y < 0.5) {
        this.playerPivot.position.y = 0.6;
      }
      this.onGround = false;
    } else {
      this.velY = 0;
    }
    this.showToast(this.devFlight ? 'INFINITE FLIGHT: ON ([SPACE] Up / [CTRL or Q] Down)' : 'INFINITE FLIGHT: OFF');
    this.emitHud();
  }

  public devSetMobileFlyDir(dir: -1 | 0 | 1): void {
    if (!this.hasFlight()) {
      this.mobileFlyDir = 0;
      return;
    }
    this.mobileFlyDir = dir;
  }

  public devToggleNoclip(): void {
    if (!this.canUseDevTools()) return;
    this.devNoclip = !this.devNoclip;
    this.showToast(this.devNoclip ? 'NOCLIP (PASS WALLS): ON' : 'NOCLIP: OFF');
    this.emitHud();
  }

  public devSetSpeedMult(mult: number): void {
    if (!this.canUseDevTools()) return;
    const clean = Math.max(1, Math.min(15, Number(mult) || 1));
    this.devSpeedMult = clean;
    if (clean > 1) this.stamina = 100;
    this.showToast(clean === 1 ? 'SUPER SPEED: OFF (1×)' : `SUPER SPEED: ${clean}×`);
    this.emitHud();
  }

  public devToggleZeroCooldowns(): void {
    if (!this.canUseDevTools()) return;
    this.devZeroCooldowns = !this.devZeroCooldowns;
    if (this.devZeroCooldowns) {
      this.fireCooldown = 0;
      this.meleeCd = 0;
      this.abilityCooldownTimer = 0;
      this.empCharge = this.empMax;
      this.mysteryCooldownWave = 0;
      this.stamina = 100;
      for (const t of this.turrets) {
        t.heat = 0;
        t.overheated = false;
        t.fireCd = 0;
      }
      if (this.isReloading) {
        this.reloadTimer = 0;
        this.isReloading = false;
        const stats = this.getWeaponStats(this.currentWeapon);
        this.weaponAmmo[this.currentWeapon] = stats.magSize;
      }
    }
    this.showToast(this.devZeroCooldowns ? 'ZERO COOLDOWNS: ON' : 'ZERO COOLDOWNS: OFF');
    this.emitHud();
  }

  public devToggleInfiniteAmmo(): void {
    if (!this.canUseDevTools()) return;
    this.devInfiniteAmmo = !this.devInfiniteAmmo;
    if (this.devInfiniteAmmo) {
      this.isReloading = false;
      this.reloadTimer = 0;
      this.refillAllWeaponsAmmo(1);
      this.grenades = Math.max(this.grenades, this.maxGrenades);
      this.minesOwned = Math.max(this.minesOwned, 6);
      this.turretsOwned = Math.max(this.turretsOwned, 2);
    }
    this.showToast(this.devInfiniteAmmo ? 'INFINITE AMMO & NO RECOIL: ON' : 'INFINITE AMMO: OFF');
    this.emitHud();
  }

  public devToggleOneHitKill(): void {
    if (!this.canUseDevTools()) return;
    this.devOneHitKill = !this.devOneHitKill;
    this.showToast(this.devOneHitKill ? 'ONE-HIT KILL: ON' : 'ONE-HIT KILL: OFF');
    this.emitHud();
  }

  public devToggleFreezeZombies(): void {
    if (!this.canUseDevTools()) return;
    this.devFreezeZombies = !this.devFreezeZombies;
    if (this.isCoopClient()) {
      this.net.send({
        type: 'admin:world_action',
        action: { kind: 'freeze_zombies', enabled: this.devFreezeZombies },
      });
    } else if (this.isCoopHost()) {
      this.sendWorldSnapshot();
    }
    this.showToast(this.devFreezeZombies ? 'FREEZE ALL ZOMBIES: ON' : 'FREEZE ALL ZOMBIES: OFF');
    this.emitHud();
  }

  public devFullHealAndShield(): void {
    if (!this.canUseDevTools()) return;
    this.localDowned = false;
    this.hp = this.maxHp;
    this.stamina = 100;
    this.damageFlash = 0;
    this.localSwatRig.bodyGroup.rotation.x = 0;
    this.localSwatRig.bodyGroup.position.y = 0;
    this.localSwatRig.beacon.visible = false;
    if (this.npc.unlocked) {
      this.npc.downed = false;
      this.npc.reviveProgress = 0;
      this.npc.hp = this.npc.maxHp;
      this.npc.armor = this.npc.maxArmor;
      this.npcRig.bodyGroup.rotation.x = 0;
      this.npcRig.bodyGroup.position.y = 0;
      this.npcRig.beacon.visible = false;
    }
    this.sendLocalNetState(false);
    this.sfx.playPowerup();
    this.showToast('Full Health, Stamina & Squad Restored!');
    this.emitHud();
  }

  public devRepairAllDoors(): void {
    if (!this.canUseDevTools()) return;
    if (this.isCoopClient()) {
      this.net.send({ type: 'admin:world_action', action: { kind: 'repair_doors' } });
      this.showToast('Sent Door Repair All to Host');
      return;
    }
    for (const d of this.world.doors) {
      if (d.mapStage !== this.mapStage) continue;
      d.isBroken = false;
      d.isOpen = false;
      d.swingVel = 0;
      d.damageShake = 0;
      d.level = 5;
      d.maxHp = 450 * 5;
      d.hp = d.maxHp;
      d.panel.visible = true;
      d.pivot.rotation.z = 0;
      d.panelMat.color.setHex(0x7e22ce);
    }
    this.flowUpdateAccum = 99;
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.sfx.playDoor();
    this.showToast('All Sector Doors Rebuilt & Reinforced Lv.5!');
    this.emitHud();
  }

  public devKillAllZombies(clearWaveQueue = false): void {
    if (!this.canUseDevTools()) return;
    if (this.isCoopClient()) {
      this.net.send({ type: 'admin:world_action', action: { kind: 'kill_all', clearWaveQueue } });
      this.showToast(clearWaveQueue ? 'Sent Wave Clear to Host' : 'Sent Kill All Zombies to Host');
      return;
    }
    if (clearWaveQueue) {
      this.spawnQueue = [];
    }
    for (const z of [...this.zombies]) {
      this.damageZombie(z, z.hp + 999999, false, true, z.rig.group.position.clone(), true);
    }
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.sfx.playExplosion(1.4);
    this.showToast(clearWaveQueue ? 'Wave Cleared!' : 'Eliminated All Active Zombies!');
    this.emitHud();
  }

  public devSpawnZombie(typeKey: ZombieTypeKey, count = 1): void {
    if (!this.canUseDevTools()) return;
    const cleanCount = Math.max(1, Math.min(20, Math.round(count)));
    if (this.isCoopClient()) {
      this.net.send({
        type: 'admin:world_action',
        action: { kind: 'spawn_zombie', zombieType: typeKey, count: cleanCount },
      });
      this.showToast(`Sent Spawn ${cleanCount}× ${ZOMBIE_TYPES[typeKey].name} to Host`);
      return;
    }
    for (let i = 0; i < cleanCount; i++) {
      this.spawnZombie(typeKey);
    }
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.showToast(`Spawned ${cleanCount}× ${ZOMBIE_TYPES[typeKey].name}`);
    this.emitHud();
  }

  public devGrantPowerup(kind: 'medkit' | 'rapid' | 'instakill' | 'double' | 'nuke' | 'ammo'): void {
    if (!this.canUseDevTools()) return;
    if (kind === 'nuke' && this.isCoopClient()) {
      this.net.send({ type: 'admin:world_action', action: { kind: 'nuke' } });
      this.showToast('Sent Tactical Nuke to Host!');
      return;
    }
    this.applyGrantedPickup(kind);
    if (this.isCoopHost() && kind !== 'medkit') {
      this.net.send({ type: 'pickup:granted', targetId: 'all', kind });
    }
    this.emitHud();
  }

  private executeHostAdminWorldAction(adminName: string, action: AdminWorldActionPayload): void {
    if (!this.isCoopHost()) return;
    switch (action.kind) {
      case 'jump_wave': {
        this.clearZombies();
        this.startWave(action.wave);
        this.showToast(`Admin ${adminName} jumped squad to Wave ${action.wave}!`, 3);
        break;
      }
      case 'switch_map': {
        this.switchMapStage(action.mapStage);
        this.showToast(`Admin ${adminName} switched sector to ${MAP_NAMES[action.mapStage]}!`, 3);
        break;
      }
      case 'repair_doors': {
        for (const d of this.world.doors) {
          if (d.mapStage !== this.mapStage) continue;
          d.isBroken = false;
          d.isOpen = false;
          d.swingVel = 0;
          d.damageShake = 0;
          d.level = 5;
          d.maxHp = 450 * 5;
          d.hp = d.maxHp;
          d.panel.visible = true;
          d.pivot.rotation.z = 0;
          d.panelMat.color.setHex(0x7e22ce);
        }
        this.flowUpdateAccum = 99;
        this.sfx.playDoor();
        this.showToast(`Admin ${adminName} reinforced all doors to Lv.5!`, 2.6);
        break;
      }
      case 'kill_all': {
        if (action.clearWaveQueue) this.spawnQueue = [];
        for (const z of [...this.zombies]) {
          this.damageZombie(z, z.hp + 999999, false, true, z.rig.group.position.clone(), false);
        }
        this.sfx.playExplosion(1.4);
        this.showToast(`Admin ${adminName} ${action.clearWaveQueue ? 'cleared the wave!' : 'eliminated all zombies!'}`, 2.6);
        break;
      }
      case 'spawn_zombie': {
        for (let i = 0; i < action.count; i++) {
          this.spawnZombie(action.zombieType);
        }
        this.showToast(`Admin ${adminName} spawned ${action.count}× ${ZOMBIE_TYPES[action.zombieType].name}`, 2.4);
        break;
      }
      case 'freeze_zombies': {
        this.coopAdminFreeze = action.enabled;
        this.showToast(`Admin ${adminName}: ${action.enabled ? 'Zombies Frozen!' : 'Zombies Unfrozen!'}`, 2.5);
        break;
      }
      case 'nuke': {
        this.applyGrantedPickup('nuke');
        this.net.send({ type: 'pickup:granted', targetId: 'all', kind: 'nuke' });
        break;
      }
    }
    this.sendWorldSnapshot();
    this.emitHud();
  }

  public devTriggerEmp(): void {
    if (!this.canUseDevTools()) return;
    this.empCharge = this.empMax;
    this.triggerOrbitalEmp();
    if (this.devZeroCooldowns) {
      this.empCharge = this.empMax;
    }
    this.emitHud();
  }

  public devActivateAllCheatPowers(): void {
    if (!this.canUseDevTools()) return;
    this.godMode = true;
    this.devFlight = true;
    this.devSpeedMult = Math.max(this.devSpeedMult, 3);
    this.devZeroCooldowns = true;
    this.devInfiniteAmmo = true;
    this.devOneHitKill = true;
    this.localDowned = false;
    this.credits += 1000000;
    this.score += 1000000;
    if (this.score > this.stats.bestScore) {
      this.stats.bestScore = this.score;
      this.saveStats();
    }
    this.devBuyEverything();
    this.empCharge = this.empMax;
    if (this.playerPivot.position.y < 0.5) {
      this.playerPivot.position.y = 0.6;
    }
    this.sendLocalNetState(false);
    this.showBanner('ADMIN DEVELOPER GODLIKE MODE', 'Infinite HP • Flight • 3× Speed • Zero CD • +1M Credits/Score', 'amber');
    this.emitHud();
  }

  private applyMaxGearGift(unlockCamosAndNpc: boolean): void {
    // 1. Unlock all 11 player weapons, max all upgrades to Lv.5, and fill ammo
    for (const id of WEAPON_ORDER) {
      this.ownedWeapons[id] = true;
      this.weaponUpgrades[id] = { damage: 5, fireRate: 5, magSize: 5, reloadTime: 5, recoil: 5, range: 5 };
      const stats = this.getWeaponStats(id);
      this.weaponAmmo[id] = stats.magSize;
      this.weaponReserve[id] = stats.maxReserve;
    }

    // 2. Unlock all 8 armor tiers & equip Tier VII Omega Exosuit
    this.ownedArmors = {
      tier0: true,
      tier1: true,
      tier2: true,
      tier3: true,
      tier4: true,
      tier5: true,
      tier6: true,
      tier7: true,
    };
    this.armorId = 'tier7';

    // 2b. Optionally unlock all Weapon Camos for Admin Developer
    if (unlockCamosAndNpc) {
      for (const cid of CAMO_ORDER) {
        this.unlockedCamos[cid] = true;
      }
      this.saveCamoProgress();
    }

    // 3. Max all 4 Bio-Perks & top off HP / stamina
    this.bioPerks = { agility: 5, stamina: 5, regen: 5, scavenger: 5 };
    this.recalcMaxStats(true);
    this.hp = this.maxHp;
    this.stamina = 100;

    // 4. Unlock & max all 4 Special Abilities + all 4 Elemental Ammo Mods
    this.ownedAbilities = { freeze: true, heal: true, speed: true, overdrive: true };
    this.abilityUpgrades = { freeze: 5, heal: 5, speed: 5, overdrive: 5 };
    if (!this.equippedAbility) this.equippedAbility = 'overdrive';
    this.ownedAmmoMods = { none: true, cryo: true, fire: true, lightning: true };
    if (this.ammoMod === 'none') this.ammoMod = 'lightning';

    // 5. Max grenades, C4 mines (6 total), and auto-turrets (2 total)
    this.grenades = this.maxGrenades;
    this.minesOwned = Math.max(0, 6 - this.countOwnedMines());
    this.turretsOwned = Math.max(0, 2 - this.countOwnedTurrets());

    // 6. Unlock & max Spec-Ops AI Squad Mate (solo only — disabled in Co-op mode)
    if (unlockCamosAndNpc && !this.isCoopActive()) {
      const wasLocked = !this.npc.unlocked;
      this.npc.unlocked = true;
      this.npc.downed = false;
      this.npc.reviveProgress = 0;
      this.npc.hp = this.npc.maxHp;
      this.npc.maxArmor = 500;
      this.npc.armor = 500;
      this.npc.dmgReduction = 0.55;
      this.npc.isReloading = false;
      this.npcRig.group.visible = true;
      this.npcRig.bodyGroup.rotation.x = 0;
      this.npcRig.bodyGroup.position.y = 0;
      this.npcRig.beacon.visible = false;
      if (wasLocked) this.placeNpcNearPlayer();

      for (const id of WEAPON_ORDER) {
        this.npc.ownedWeapons.add(id);
        this.npc.upgrades[id] = { dmg: 5, rof: 5, reload: 5, mag: 5 };
        this.npc.magAmmo[id] = this.getNpcWeaponStats(id).magSize;
      }
      this.npc.equippedId = 'railgun';
      this.rebuildNpcWeaponMesh();
    }
  }

  public devBuyEverything(): void {
    if (!this.canUseDevTools()) return;
    this.applyMaxGearGift(true);
    this.sfx.playPowerup();
    this.showBanner(
      'ALL GEAR & UPGRADES MAXED',
      this.isCoopActive()
        ? '11 Guns Lv.5 • Tier VII Armor • All Camos'
        : '11 Guns Lv.5 • Tier VII Armor • All Camos • Maxed AI Squad Mate',
      'amber'
    );
    this.showToast(
      this.isCoopActive()
        ? 'Unlocked & Maxed All Player Gear & Camos!'
        : 'Unlocked & Maxed Everything (Player + Camos + Squad Mate)!'
    );
    this.emitHud();
  }

  private formatGiftLabel(gift: AdminPlayerGiftPayload): string {
    switch (gift.kind) {
      case 'credits':
        return `+$${Math.max(0, Math.round(gift.amount)).toLocaleString()} Credits`;
      case 'score':
        return `+${Math.max(0, Math.round(gift.amount)).toLocaleString()} Points`;
      case 'god_mode':
        return gift.enabled ? 'Infinite Health: ON' : 'Infinite Health: OFF';
      case 'flight':
        return gift.enabled ? 'Infinite Flight: ON' : 'Infinite Flight: OFF';
      case 'speed':
        return gift.mult > 1 ? `Super Speed ${gift.mult}×` : 'Super Speed: OFF (1×)';
      case 'zero_cooldowns':
        return gift.enabled ? 'Zero Cooldowns: ON' : 'Zero Cooldowns: OFF';
      case 'infinite_ammo':
        return gift.enabled ? 'Infinite Ammo: ON' : 'Infinite Ammo: OFF';
      case 'one_hit_kill':
        return gift.enabled ? 'One-Hit Kill: ON' : 'One-Hit Kill: OFF';
      case 'heal_revive':
        return 'Full Heal & Revive';
      case 'max_gear':
        return 'Max Guns Lv.5 + Tier VII + Perks';
      case 'powerup':
        return `${gift.powerup.toUpperCase()} Powerup`;
      case 'godlike_bundle':
        return 'Godlike Bundle (All Powers + Max Gear + $1M)';
      case 'revoke_powers':
        return 'Revoked Gifted Powers';
    }
  }

  private applySelfAdminGift(gift: AdminPlayerGiftPayload): void {
    if (!this.canUseDevTools()) return;
    switch (gift.kind) {
      case 'credits':
        this.devGiveCredits(gift.amount);
        break;
      case 'score':
        this.devGiveScore(gift.amount);
        break;
      case 'god_mode':
        if (this.godMode !== Boolean(gift.enabled)) this.devToggleGodMode();
        break;
      case 'flight':
        if (this.devFlight !== Boolean(gift.enabled)) this.devToggleFlight();
        break;
      case 'speed':
        this.devSetSpeedMult(gift.mult);
        break;
      case 'zero_cooldowns':
        if (this.devZeroCooldowns !== Boolean(gift.enabled)) this.devToggleZeroCooldowns();
        break;
      case 'infinite_ammo':
        if (this.devInfiniteAmmo !== Boolean(gift.enabled)) this.devToggleInfiniteAmmo();
        break;
      case 'one_hit_kill':
        if (this.devOneHitKill !== Boolean(gift.enabled)) this.devToggleOneHitKill();
        break;
      case 'heal_revive':
        this.devFullHealAndShield();
        break;
      case 'max_gear':
        this.devBuyEverything();
        break;
      case 'powerup':
        this.devGrantPowerup(gift.powerup);
        break;
      case 'godlike_bundle':
        this.devActivateAllCheatPowers();
        break;
      case 'revoke_powers':
        this.devResetAllCheats();
        break;
    }
  }

  private applyReceivedAdminGift(fromName: string, gift: AdminPlayerGiftPayload): void {
    const sender = (fromName || 'Admin Developer').slice(0, 24);
    switch (gift.kind) {
      case 'credits': {
        const clean = Math.max(0, Math.min(100_000_000, Math.round(Number(gift.amount) || 0)));
        if (!clean) return;
        this.credits += clean;
        this.sfx.playPowerup();
        this.showBanner(`GIFT FROM ${sender.toUpperCase()}`, `+$${clean.toLocaleString()} Credits Granted!`, 'amber');
        break;
      }
      case 'score': {
        const clean = Math.max(0, Math.min(100_000_000, Math.round(Number(gift.amount) || 0)));
        if (!clean) return;
        this.score += clean;
        if (this.score > this.stats.bestScore) {
          this.stats.bestScore = this.score;
          this.saveStats();
        }
        this.sfx.playPowerup();
        this.showBanner(`GIFT FROM ${sender.toUpperCase()}`, `+${clean.toLocaleString()} Score Points Granted!`, 'cyan');
        break;
      }
      case 'god_mode': {
        this.grantedGodMode = Boolean(gift.enabled);
        if (this.grantedGodMode) {
          this.localDowned = false;
          this.hp = this.maxHp;
          this.damageFlash = 0;
          this.localSwatRig.bodyGroup.rotation.x = 0;
          this.localSwatRig.bodyGroup.position.y = 0;
          this.localSwatRig.beacon.visible = false;
        }
        this.sfx.playPowerup();
        this.showToast(`${sender}: ${this.grantedGodMode ? 'Infinite Health GRANTED!' : 'Infinite Health Removed'}`, 2.6);
        break;
      }
      case 'flight': {
        this.grantedFlight = Boolean(gift.enabled);
        this.mobileFlyDir = 0;
        this.velY = 0;
        if (this.grantedFlight && this.playerPivot.position.y < 0.5) {
          this.playerPivot.position.y = 0.6;
          this.onGround = false;
        }
        this.sfx.playPowerup();
        const flyControlsHint = this.isMobile ? 'Hold ASCEND / DESCEND' : '[SPACE] Up / [CTRL/Q] Down';
        this.showToast(
          `${sender}: ${this.grantedFlight ? `Infinite Flight GRANTED! (${flyControlsHint})` : 'Infinite Flight Removed'}`,
          3.0
        );
        break;
      }
      case 'speed': {
        const clean = Math.max(1, Math.min(15, Number(gift.mult) || 1));
        this.grantedSpeedMult = clean;
        if (clean > 1) this.stamina = 100;
        this.sfx.playPowerup();
        this.showToast(`${sender}: ${clean > 1 ? `Super Speed ${clean}× GRANTED!` : 'Super Speed Reset (1×)'}`, 2.6);
        break;
      }
      case 'zero_cooldowns': {
        this.grantedZeroCooldowns = Boolean(gift.enabled);
        if (this.grantedZeroCooldowns) {
          this.fireCooldown = 0;
          this.meleeCd = 0;
          this.abilityCooldownTimer = 0;
          this.empCharge = this.empMax;
          this.mysteryCooldownWave = 0;
          this.stamina = 100;
          for (const t of this.turrets) {
            t.heat = 0;
            t.overheated = false;
            t.fireCd = 0;
          }
          if (this.isReloading) {
            this.reloadTimer = 0;
            this.isReloading = false;
            const st = this.getWeaponStats(this.currentWeapon);
            this.weaponAmmo[this.currentWeapon] = st.magSize;
          }
        }
        this.sfx.playPowerup();
        this.showToast(`${sender}: ${this.grantedZeroCooldowns ? 'Zero Cooldowns GRANTED!' : 'Zero Cooldowns Removed'}`, 2.6);
        break;
      }
      case 'infinite_ammo': {
        this.grantedInfiniteAmmo = Boolean(gift.enabled);
        if (this.grantedInfiniteAmmo) {
          this.isReloading = false;
          this.reloadTimer = 0;
          this.refillAllWeaponsAmmo(1);
          this.grenades = Math.max(this.grenades, this.maxGrenades);
          this.minesOwned = Math.max(this.minesOwned, 6);
          this.turretsOwned = Math.max(this.turretsOwned, 2);
        }
        this.sfx.playPowerup();
        this.showToast(`${sender}: ${this.grantedInfiniteAmmo ? 'Infinite Ammo GRANTED!' : 'Infinite Ammo Removed'}`, 2.6);
        break;
      }
      case 'one_hit_kill': {
        this.grantedOneHitKill = Boolean(gift.enabled);
        this.sfx.playPowerup();
        this.showToast(`${sender}: ${this.grantedOneHitKill ? 'One-Hit Kill GRANTED!' : 'One-Hit Kill Removed'}`, 2.6);
        break;
      }
      case 'heal_revive': {
        this.localDowned = false;
        this.hp = this.maxHp;
        this.stamina = 100;
        this.damageFlash = 0;
        this.revivedByProgress = null;
        this.localSwatRig.bodyGroup.rotation.x = 0;
        this.localSwatRig.bodyGroup.position.y = 0;
        this.localSwatRig.beacon.visible = false;
        this.sendLocalNetState(false);
        this.sfx.playPowerup();
        this.showBanner('ADMIN HEAL & REVIVE', `${sender} restored your full HP & armor!`, 'emerald');
        break;
      }
      case 'max_gear': {
        this.applyMaxGearGift(false);
        this.sfx.playPowerup();
        this.showBanner(`MAX GEAR GIFTED BY ${sender.toUpperCase()}`, '11 Guns Lv.5 • Tier VII Armor • All Perks & Abilities!', 'amber');
        break;
      }
      case 'powerup': {
        this.applyGrantedPickup(gift.powerup);
        this.showToast(`${sender} gifted ${gift.powerup.toUpperCase()} powerup!`, 2.5);
        break;
      }
      case 'godlike_bundle': {
        this.grantedGodMode = true;
        this.grantedFlight = true;
        if (this.playerPivot.position.y < 0.5) {
          this.playerPivot.position.y = 0.6;
          this.onGround = false;
        }
        this.grantedSpeedMult = Math.max(this.grantedSpeedMult, 3);
        this.grantedZeroCooldowns = true;
        this.grantedInfiniteAmmo = true;
        this.grantedOneHitKill = true;
        this.localDowned = false;
        this.damageFlash = 0;
        this.localSwatRig.bodyGroup.rotation.x = 0;
        this.localSwatRig.bodyGroup.position.y = 0;
        this.localSwatRig.beacon.visible = false;
        this.credits += 1_000_000;
        this.score += 1_000_000;
        if (this.score > this.stats.bestScore) {
          this.stats.bestScore = this.score;
          this.saveStats();
        }
        this.applyMaxGearGift(false);
        this.empCharge = this.empMax;
        this.velY = 0;
        if (this.playerPivot.position.y < 0.5) {
          this.playerPivot.position.y = 0.6;
          this.onGround = false;
        }
        this.sendLocalNetState(false);
        this.sfx.playPowerup();
        this.showBanner(
          `GODLIKE POWERS FROM ${sender.toUpperCase()}`,
          'Inf HP • Flight • 3× Speed • Zero CD • 1-Hit • Max Gear • +$1M!',
          'amber'
        );
        break;
      }
      case 'revoke_powers': {
        this.resetGrantedPowers();
        this.showToast(`${sender} cleared your gifted powers`, 2.6);
        break;
      }
    }
    this.emitHud();
  }

  public devGivePlayerGift(targetId: string, gift: AdminPlayerGiftPayload): void {
    if (!this.canUseDevTools()) return;
    const isCoop = this.isCoopActive();
    if (isCoop && gift.kind === 'powerup' && gift.powerup === 'nuke') {
      if (this.isCoopClient()) {
        this.net.send({ type: 'admin:world_action', action: { kind: 'nuke' } });
      } else {
        this.applyGrantedPickup('nuke');
        this.net.send({ type: 'pickup:granted', targetId: 'all', kind: 'nuke' });
      }
      this.showToast('Detonated Squad Tactical Nuke!', 2.6);
      this.emitHud();
      return;
    }
    if (!isCoop || targetId === 'self' || targetId === this.coopState.selfId) {
      this.applySelfAdminGift(gift);
      return;
    }

    const label = this.formatGiftLabel(gift);
    if (targetId === 'all') {
      this.applySelfAdminGift(gift);
      this.net.send({ type: 'admin:grant_player', targetId: 'teammates', gift });
      this.showToast(`Gave ${label} to Everyone in Squad!`, 2.6);
      this.emitHud();
      return;
    }

    if (targetId === 'teammates') {
      this.net.send({ type: 'admin:grant_player', targetId: 'teammates', gift });
      this.showToast(`Sent ${label} to All Teammates!`, 2.6);
      this.emitHud();
      return;
    }

    const targetPlayer = this.coopState.players.find((p) => p.id === targetId);
    if (!targetPlayer) {
      this.showToast('Selected player is no longer in the room');
      return;
    }
    this.net.send({ type: 'admin:grant_player', targetId: targetPlayer.id, gift });
    this.showToast(`Sent ${label} to ${targetPlayer.name}!`, 2.6);
    this.emitHud();
  }

  // =========================================================================
  // WEAPON EQUIP, RELOAD, SHOOTING, RAILGUN, GRENADES, MELEE, EMP, ABILITY
  // =========================================================================
  public equipWeapon(id: WeaponId, silent = false): void {
    if (!this.ownedWeapons[id]) return;
    if (this.weaponRig) {
      this.weaponRig.dispose?.();
      this.weaponHolder.remove(this.weaponRig.root);
    }
    this.currentWeapon = id;
    this.isReloading = false;
    this.inspectAnim = 0;
    this.railgunCharge = 0;
    this.wasChargingRail = false;
    const camoId = this.weaponCamos[id] ?? 'default';
    this.weaponRig = buildWeaponViewmodel(id, true, camoId);
    this.weaponHolder.add(this.weaponRig.root);
    this.muzzleFlashGroup.position.copy(this.weaponRig.muzzlePoint);
    this.equipAnim = silent ? 0 : 1.0;
    if (!silent) this.sfx.playDoor();
    this.emitHud();
  }

  private cycleWeapon(dir: number): void {
    const owned = WEAPON_ORDER.filter((id) => this.ownedWeapons[id]);
    if (owned.length <= 1) return;
    const idx = owned.indexOf(this.currentWeapon);
    const next = owned[(idx + dir + owned.length) % owned.length];
    this.equipWeapon(next);
  }

  private startReload(): void {
    if (this.isReloading) return;
    const stats = this.getWeaponStats(this.currentWeapon);
    const cur = this.weaponAmmo[this.currentWeapon];
    const res = this.weaponReserve[this.currentWeapon];
    if (this.hasInfiniteAmmo() || this.hasZeroCooldowns()) {
      this.weaponAmmo[this.currentWeapon] = stats.magSize;
      this.weaponReserve[this.currentWeapon] = stats.maxReserve;
      this.isReloading = false;
      this.reloadTimer = 0;
      return;
    }
    if (cur >= stats.magSize) return;
    if (res <= 0) {
      if (cur <= 0) this.notifyOutOfAmmo(this.currentWeapon);
      return;
    }
    this.isReloading = true;
    this.inspectAnim = 0;
    this.reloadTotal = stats.reloadTime;
    this.reloadTimer = stats.reloadTime;
    this.railgunCharge = 0;
    this.sfx.playReload();
  }

  private notifyOutOfAmmo(id: WeaponId): void {
    if (this.outOfAmmoToastCd > 0) return;
    this.outOfAmmoToastCd = 1.6;
    this.sfx.playDryFire();
    const hasOtherAmmo = WEAPON_ORDER.some(
      (w) => w !== id && this.ownedWeapons[w] && (this.weaponAmmo[w] > 0 || this.weaponReserve[w] > 0)
    );
    const shortName = WEAPONS[id].shortName;
    this.showToast(
      hasOtherAmmo
        ? `${shortName} OUT OF AMMO! Switch Weapon or Buy Ammo [B]`
        : `${shortName} OUT OF AMMO! Buy Ammo in Armory [B]`,
      2.3
    );
    this.hudDirty = true;
  }

  private getThirdPersonMinDists(camPos: THREE.Vector3, camFwd: THREE.Vector3): { minWallDist: number; minZombieDist: number } {
    if (!this.thirdPerson) return { minWallDist: 0, minZombieDist: 0 };
    const playerForwardDist = Math.max(
      0,
      (this.playerPivot.position.x - camPos.x) * camFwd.x +
        (this.playerPivot.position.y + 1.4 - camPos.y) * camFwd.y +
        (this.playerPivot.position.z - camPos.z) * camFwd.z
    );
    return {
      minWallDist: Math.max(0, playerForwardDist + 0.15),
      minZombieDist: Math.max(0, playerForwardDist - 0.35),
    };
  }

  private getCrosshairTargetPoint(maxRange: number, out = this.tmpV10): THREE.Vector3 {
    this.camera.updateMatrixWorld(true);
    const camPos = this.camera.getWorldPosition(this.tmpV6);
    const camQuat = this.camera.getWorldQuaternion(this.tmpQ);
    const camFwd = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(camQuat).normalize();
    const { minWallDist, minZombieDist } = this.getThirdPersonMinDists(camPos, camFwd);
    const rayStart = this.tmpV8.copy(camPos).addScaledVector(camFwd, minWallDist);

    let bestDist = maxRange;
    const obsList = this.world.stageObstacles[this.mapStage];
    for (let i = 0; i < obsList.length; i++) {
      const ob = obsList[i];
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) continue;
      const d = this.rayIntersectsBox(rayStart, camFwd, ob, bestDist - minWallDist);
      if (d !== null && minWallDist + d < bestDist) {
        bestDist = minWallDist + d;
      }
    }
    if (camFwd.y < -0.002) {
      const groundD = -camPos.y / camFwd.y;
      if (groundD > minWallDist && groundD < bestDist) bestDist = groundD;
    }

    const horizLenSq = camFwd.x * camFwd.x + camFwd.z * camFwd.z;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const s = ZOMBIE_TYPES[z.typeKey].scale;
      const zPos = z.rig.group.position;
      const toZx = zPos.x - camPos.x;
      const toZz = zPos.z - camPos.z;
      const proj = horizLenSq > 1e-6 ? (toZx * camFwd.x + toZz * camFwd.z) / horizLenSq : 0;
      if (proj < minZombieDist || proj >= bestDist) continue;
      const hitX = camPos.x + camFwd.x * proj;
      const hitY = camPos.y + camFwd.y * proj;
      const hitZ = camPos.z + camFwd.z * proj;
      const radial = Math.hypot(hitX - zPos.x, hitZ - zPos.z);
      if (radial < 0.55 * s && hitY >= 0 && hitY <= 2.1 * s) {
        bestDist = proj;
      }
    }

    return out.copy(camPos).addScaledVector(camFwd, Math.max(minWallDist + 1.2, bestDist));
  }

  private refillAllWeaponsAmmo(fraction: number): void {
    for (const id of WEAPON_ORDER) {
      if (!this.ownedWeapons[id]) continue;
      const stats = this.getWeaponStats(id);
      if (fraction >= 1) {
        this.weaponAmmo[id] = stats.magSize;
        this.weaponReserve[id] = stats.maxReserve;
      } else {
        this.weaponReserve[id] = Math.min(
          stats.maxReserve,
          this.weaponReserve[id] + Math.ceil(stats.maxReserve * fraction)
        );
      }
    }
  }

  public receiveTeammateAmmoShare(buyerName: string): void {
    let replenished = false;
    for (const id of WEAPON_ORDER) {
      if (!this.ownedWeapons[id]) continue;
      const stats = this.getWeaponStats(id);
      const maxTotal = stats.magSize + stats.maxReserve;
      const currentTotal = this.weaponAmmo[id] + this.weaponReserve[id];
      const halfMaxTotal = Math.ceil(maxTotal * 0.5);
      const halfReserve = Math.ceil(stats.maxReserve * 0.5);

      // If teammate has less than half of their max ammo for this weapon, top them up to 50%
      if (currentTotal < halfMaxTotal || this.weaponReserve[id] < halfReserve) {
        const targetReserve = Math.max(halfReserve, halfMaxTotal - this.weaponAmmo[id]);
        if (this.weaponReserve[id] < targetReserve) {
          this.weaponReserve[id] = Math.min(stats.maxReserve, targetReserve);
          replenished = true;
        }
        if (this.weaponAmmo[id] === 0 && this.weaponReserve[id] > 0) {
          const chamber = Math.min(stats.magSize, this.weaponReserve[id]);
          this.weaponAmmo[id] = chamber;
          this.weaponReserve[id] -= chamber;
          replenished = true;
        }
      }
    }

    if (replenished) {
      this.sfx.playReload();
      this.showBanner('TEAM AMMO RESTOCK', `${buyerName} bought ammo! Restocked to 50% max capacity.`, 'emerald');
    } else {
      this.showToast(`${buyerName} bought ammo (your weapons were already >50% capacity)`, 2.5);
    }
    this.emitHud();
  }

  private getActiveDamageMult(): number {
    let mult = 1.0;
    if (this.abilityActiveId === 'overdrive' && this.abilityActiveTimer > 0) mult *= 3.0;
    if (this.instaKillTimer > 0) mult *= 12.0;
    if (this.hasOneHitKill()) mult *= 10000;
    return mult;
  }

  private attemptShoot(): void {
    if (this.screen !== 'playing' || this.localDowned || this.isReloading || this.fireCooldown > 0) return;
    if (this.deployPreview) {
      this.placeDeployPreview();
      return;
    }

    const id = this.currentWeapon;
    if (id === 'railgun') return; // handled by hold-to-charge release

    const infAmmo = this.hasInfiniteAmmo();
    const zeroCd = this.hasZeroCooldowns();
    const stats = this.getWeaponStats(id);

    if (infAmmo) {
      this.weaponAmmo[id] = stats.magSize;
      this.weaponReserve[id] = stats.maxReserve;
    }

    if (this.weaponAmmo[id] <= 0) {
      if (this.weaponReserve[id] > 0) {
        this.startReload();
      } else {
        this.notifyOutOfAmmo(id);
      }
      return;
    }

    this.inspectAnim = 0;
    this.camoFireImpulse = 1.0;
    if (!infAmmo) {
      this.weaponAmmo[id] -= 1;
    }
    this.fireCooldown = zeroCd ? 0.035 : this.rapidFireTimer > 0 ? stats.fireRate * 0.52 : stats.fireRate;
    if (!infAmmo) {
      this.recoilOffset = Math.min(0.16, this.recoilOffset + stats.recoil);
      this.sustainedRecoil = Math.min(1, this.sustainedRecoil + 0.14);
      this.pitch = Math.min(Math.PI / 2 - 0.05, this.pitch + stats.recoilPitch * (1 + this.sustainedRecoil * 0.65));
    }

    this.muzzleFlashGroup.visible = true;
    this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleLight.color.setHex(this.ammoMod === 'cryo' ? 0x38bdf8 : this.ammoMod === 'lightning' ? 0xc084fc : 0xfacc15);
    this.muzzleLight.intensity = 18;
    this.muzzleFlashTimer = 0.05;
    if (this.thirdPerson) {
      this.localSwatRig.muzzleFlash.visible = true;
      this.localSwatFlashTimer = 0.06;
    }
    if (!infAmmo) {
      this.addCameraShake(stats.isShotgun || stats.isLauncher ? 0.14 : stats.recoil * 0.75);
    }
    this.sfx.playShoot(id, this.abilityActiveId === 'overdrive');

    this.camera.updateMatrixWorld(true);
    const muzzleWorld = this.thirdPerson
      ? this.localSwatRig.muzzleFlash.getWorldPosition(this.tmpV5)
      : this.weaponRig
        ? this.tmpV5.copy(this.weaponRig.muzzlePoint).applyMatrix4(this.weaponHolder.matrixWorld)
        : this.camera.getWorldPosition(this.tmpV5);

    if (!stats.isLauncher) {
      this.spawnShellCasing(!!stats.isShotgun);
    }

    if (stats.isLauncher) {
      const camOrigin = this.camera.getWorldPosition(this.tmpV6);
      const camDir = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(this.camera.getWorldQuaternion(this.tmpQ)).normalize();
      let rocketOrigin = camOrigin;
      let rocketDir = camDir;
      if (this.thirdPerson) {
        const aimTarget = this.getCrosshairTargetPoint(90, this.tmpV9);
        rocketOrigin = this.tmpV8.copy(muzzleWorld);
        rocketDir = aimTarget.sub(rocketOrigin).normalize();
      }
      const mesh = new THREE.Mesh(this.rocketGeo, this.rocketMat);
      mesh.position.copy(rocketOrigin).addScaledVector(rocketDir, this.thirdPerson ? 0.25 : 0.9);
      this.scene.add(mesh);
      this.projectiles.push({
        kind: 'rocket',
        mesh,
        vel: rocketDir.clone().multiplyScalar(36),
        damage: stats.damage * this.getActiveDamageMult(),
        radius: stats.blastRadius || 8.5,
        life: 3.5,
        isPlayer: true,
      });
      if (this.weaponAmmo[id] === 0) {
        if (this.weaponReserve[id] > 0) this.startReload();
        else this.notifyOutOfAmmo(id);
      }
      return;
    }

    // Hitscan pellets aligned strictly with camera crosshair ray (ignoring obstacles behind player in 3rd person)
    const camPos = this.camera.getWorldPosition(this.tmpV6);
    const camQuat = this.camera.getWorldQuaternion(this.tmpQ2);
    const camFwd = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(camQuat).normalize();
    const { minWallDist, minZombieDist } = this.getThirdPersonMinDists(camPos, camFwd);
    const spreadScale = this.isAds ? 0.42 : 1.0;
    const tracerColor = AMMO_MODS[this.ammoMod].hex;

    for (let p = 0; p < stats.pellets; p++) {
      const dir = this.tmpV8
        .set(
          (Math.random() - 0.5) * stats.spread * spreadScale,
          (Math.random() - 0.5) * stats.spread * spreadScale,
          -1
        )
        .applyQuaternion(camQuat)
        .normalize();

      this.fireHitscanRay(camPos, muzzleWorld, dir, stats, tracerColor, p === 0, minWallDist, minZombieDist);
    }

    if (this.weaponAmmo[id] === 0) {
      if (this.weaponReserve[id] > 0) this.startReload();
      else this.notifyOutOfAmmo(id);
    }
  }

  private fireHitscanRay(
    origin: THREE.Vector3,
    muzzleWorld: THREE.Vector3,
    dir: THREE.Vector3,
    stats: ReturnType<DeadZoneEngine['getWeaponStats']>,
    tracerColor: number,
    broadcastFx = true,
    minWallDist = 0,
    minZombieDist = 0
  ): void {
    const maxDist = stats.range;
    const wallRayStart = minWallDist > 0 ? this.tmpV9.copy(origin).addScaledVector(dir, minWallDist) : origin;
    // Check world obstacle & ground stop distance starting past player plane
    let wallDist = maxDist;
    const obsList = this.world.stageObstacles[this.mapStage];
    for (let i = 0; i < obsList.length; i++) {
      const ob = obsList[i];
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) continue;
      const d = this.rayIntersectsBox(wallRayStart, dir, ob, wallDist - minWallDist);
      if (d !== null && minWallDist + d < wallDist) wallDist = minWallDist + d;
    }
    if (dir.y < -0.002) {
      const groundD = -origin.y / dir.y;
      if (groundD > minWallDist && groundD < wallDist) wallDist = groundD;
    }

    // Gather zombie hits along ray using exact horizontal ray-cylinder distance
    const hits: Array<{ z: ZombieEntity; dist: number; isHead: boolean; pt: THREE.Vector3 }> = [];
    const horizLenSq = dir.x * dir.x + dir.z * dir.z;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const s = ZOMBIE_TYPES[z.typeKey].scale;
      const zPos = z.rig.group.position;
      const toZx = zPos.x - origin.x;
      const toZz = zPos.z - origin.z;
      const proj = horizLenSq > 1e-6 ? (toZx * dir.x + toZz * dir.z) / horizLenSq : 0;
      if (proj < minZombieDist || proj > wallDist) continue;

      const hitX = origin.x + dir.x * proj;
      const hitY = origin.y + dir.y * proj;
      const hitZ = origin.z + dir.z * proj;
      const radial = Math.hypot(hitX - zPos.x, hitZ - zPos.z);
      const bodyRadius = 0.55 * s;
      const headY = 1.72 * s;
      const isHead = radial < 0.36 * s && Math.abs(hitY - headY) < 0.36 * s;
      const isBody = radial < bodyRadius && hitY >= 0 && hitY <= 2.1 * s;
      if (isHead || isBody) {
        hits.push({ z, dist: proj, isHead, pt: new THREE.Vector3(hitX, hitY, hitZ) });
      }
    }

    if (hits.length > 1) hits.sort((a, b) => a.dist - b.dist);
    let endDist = wallDist;
    const hitLimit = Math.min(hits.length, stats.pierceCount);
    const dmgMult = this.getActiveDamageMult();

    for (let i = 0; i < hitLimit; i++) {
      const h = hits[i];
      endDist = h.dist;
      const hsMult = h.isHead ? stats.headshotMult || 2.0 : 1.0;
      const dmg = Math.round(stats.damage * hsMult * dmgMult);
      if (this.isCoopClient()) {
        this.hitMarkerTimer = 0.12;
        this.hitMarkerHeadshot = h.isHead;
        this.sfx.playHit(h.isHead);
        this.spawnFloatingDamage(h.pt, dmg, h.isHead, false);
        // Immediate local hit flash & recoil flinch animation on client
        h.z.hitFlash = 0.12;
        h.z.flinchTimer = h.isHead ? 0.24 : 0.14;
        for (let m = 0; m < h.z.rig.hitMaterials.length; m++) {
          h.z.rig.hitMaterials[m].emissive.setHex(0x991b1b);
        }
        this.net.send({
          type: 'combat:hit_zombie',
          zombieId: h.z.id,
          dmg,
          isHeadshot: h.isHead,
          hitPt: [h.pt.x, h.pt.y, h.pt.z],
          ammoMod: this.ammoMod,
        });
      } else {
        this.damageZombie(h.z, dmg, h.isHead, false, h.pt, true);
        this.applyElementalProc(h.z, dmg, h.pt);
      }
      this.spawnParticles(h.pt, h.isHead ? 0xfacc15 : 0xdc2626, 5);
    }

    const endPt = this.tmpV9.copy(origin).addScaledVector(dir, Math.min(endDist, 75));
    if (hitLimit === 0 && wallDist < maxDist && broadcastFx) {
      this.spawnParticles(endPt, 0xfef08a, 3);
    }
    this.spawnBeam(muzzleWorld, endPt, tracerColor, 0.018, 0.06);
    if (broadcastFx && this.isCoopActive()) {
      this.net.send({
        type: 'combat:shoot_fx',
        fx: {
          kind: 'bullet',
          start: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z],
          end: [endPt.x, endPt.y, endPt.z],
          color: tracerColor,
        },
      });
    }
  }

  private fireChargedRailgun(chargeAmount: number): void {
    if (this.localDowned) return;
    const id: WeaponId = 'railgun';
    const infAmmo = this.hasInfiniteAmmo();
    const zeroCd = this.hasZeroCooldowns();
    const stats = this.getWeaponStats(id);
    if (infAmmo) {
      this.weaponAmmo[id] = stats.magSize;
      this.weaponReserve[id] = stats.maxReserve;
    }
    if (this.weaponAmmo[id] <= 0) {
      if (this.weaponReserve[id] > 0) this.startReload();
      else this.notifyOutOfAmmo(id);
      return;
    }
    const power = 0.35 + chargeAmount * 1.15;
    this.camoFireImpulse = 1.0;
    if (!infAmmo) {
      this.weaponAmmo[id] -= 1;
    }
    this.fireCooldown = zeroCd ? 0.05 : stats.fireRate;
    if (!infAmmo) {
      this.recoilOffset = Math.min(0.24, this.recoilOffset + stats.recoil * power * 1.35);
      this.pitch = Math.min(Math.PI / 2 - 0.05, this.pitch + stats.recoilPitch * power * 1.25);
      this.addCameraShake(0.28 + chargeAmount * 0.45);
    }

    this.muzzleFlashGroup.visible = true;
    this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleLight.color.setHex(chargeAmount > 0.8 ? 0xfef08a : 0x38bdf8);
    this.muzzleLight.intensity = 38 + chargeAmount * 45;
    this.muzzleFlashTimer = 0.14;
    if (this.thirdPerson) {
      this.localSwatRig.muzzleFlash.visible = true;
      this.localSwatFlashTimer = 0.12;
    }
    this.sfx.playShoot('railgun', chargeAmount > 0.7);

    this.camera.updateMatrixWorld(true);
    const origin = this.camera.getWorldPosition(this.tmpV6);
    const muzzleWorld = this.thirdPerson
      ? this.localSwatRig.muzzleFlash.getWorldPosition(this.tmpV5)
      : this.weaponRig
        ? this.tmpV5.copy(this.weaponRig.muzzlePoint).applyMatrix4(this.weaponHolder.matrixWorld)
        : origin;
    const dir = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(this.camera.getWorldQuaternion(this.tmpQ)).normalize();
    const { minWallDist } = this.getThirdPersonMinDists(origin, dir);
    const rayStart = minWallDist > 0 ? this.tmpV8.copy(origin).addScaledVector(dir, minWallDist) : origin;

    let stopDist = 90;
    const obsList = this.world.stageObstacles[this.mapStage];
    for (let i = 0; i < obsList.length; i++) {
      const ob = obsList[i];
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) continue;
      const d = this.rayIntersectsBox(rayStart, dir, ob, stopDist - minWallDist);
      if (d !== null && minWallDist + d < stopDist) stopDist = minWallDist + d;
    }
    if (dir.y < -0.02) {
      const groundD = -origin.y / dir.y;
      if (groundD > minWallDist && groundD < stopDist) stopDist = groundD;
    }

    const impactPt = this.tmpV8.copy(origin).addScaledVector(dir, stopDist);
    const blastRadius = 4.25 + chargeAmount * 12.75;
    const blastDmg = Math.round(stats.damage * power * this.getActiveDamageMult());

    // Spectacular multi-stage Railgun plasma beam, Mach shock rings, corkscrew helix & blast detonation
    this.spawnRailgunBlastVfx(muzzleWorld, impactPt, chargeAmount, blastRadius);
    if (this.isCoopActive()) {
      this.net.send({
        type: 'combat:shoot_fx',
        fx: {
          kind: 'railgun',
          start: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z],
          end: [impactPt.x, impactPt.y, impactPt.z],
          color: 0x38bdf8,
          radius: blastRadius,
          charge: chargeAmount,
        },
      });
    }
    if (this.isCoopClient()) {
      this.sfx.playExplosion(blastRadius / 8);
      this.applyClientExplosionHitVisuals(impactPt, blastRadius);
      this.net.send({
        type: 'combat:explosion_req',
        pos: [impactPt.x, impactPt.y, impactPt.z],
        radius: blastRadius,
        maxDamage: blastDmg,
        colorHex: 0x38bdf8,
      });
    } else {
      this.triggerExplosion(impactPt, blastRadius, blastDmg, 0x38bdf8, true, true, false, true);
    }

    if (this.weaponAmmo[id] === 0) {
      if (this.weaponReserve[id] > 0) this.startReload();
      else this.notifyOutOfAmmo(id);
    }
  }

  private spawnRailgunBlastVfx(start: THREE.Vector3, end: THREE.Vector3, charge: number, radius: number): void {
    const diff = this.tmpV9.copy(end).sub(start);
    const len = diff.length();
    const dir = diff.normalize();
    const isOver = charge > 0.82;
    const primaryHex = isOver ? 0x7dd3fc : 0x22d3ee;
    const hotHex = isOver ? 0xfef08a : 0xe0f2fe;

    // 1. Multi-layer fading plasma beam (outer aura + cyan plasma sheath + white-hot hypercore)
    this.spawnBeam(start, end, 0x0284c7, 0.14 + charge * 0.14, 0.42);
    this.spawnBeam(start, end, primaryHex, 0.08 + charge * 0.08, 0.34);
    this.spawnBeam(start, end, hotHex, 0.032 + charge * 0.035, 0.24);

    // 2. Pre-compiled rotating energy helix spiraling along the Railgun shot (zero runtime spline allocation)
    if (len > 1.5) {
      const helixMesh = new THREE.Mesh(this.railHelixGeo, this.railHotMat);
      helixMesh.position.copy(start);
      helixMesh.quaternion.setFromUnitVectors(this.tmpUnitUp, dir);
      const helixR = 0.2 + charge * 0.22;
      helixMesh.scale.set(helixR, len, helixR);
      this.scene.add(helixMesh);
      this.fxList.push({
        mesh: helixMesh,
        life: 0.34,
        maxLife: 0.34,
        fade: true,
        spinVel: new THREE.Vector3(0, 16, 0),
      });

      // 3. Sonic Mach shock rings spaced along the beam trajectory
      const ringCount = Math.min(3, Math.max(2, Math.floor(len / 8)));
      const qAlign = this.tmpQ.setFromUnitVectors(this.tmpUnitPosZ, dir);
      const ringScale = (0.28 + charge * 0.18) / 0.8;
      for (let i = 1; i <= ringCount; i++) {
        const t = i / (ringCount + 0.5);
        const machRing = new THREE.Mesh(
          this.explosionRingGeo,
          i % 2 === 0 ? this.railHotMat : this.railPrimaryMat
        );
        machRing.scale.setScalar(ringScale);
        machRing.position.copy(start).addScaledVector(dir, t * len);
        machRing.quaternion.copy(qAlign);
        this.scene.add(machRing);
        this.fxList.push({
          mesh: machRing,
          life: 0.28 + i * 0.04,
          maxLife: 0.28 + i * 0.04,
          grow: 2.4 + charge * 2.6,
          fade: true,
          easeOut: true,
          spinVel: new THREE.Vector3(0, 0, 5),
        });
      }
    }

    // 4. Barrel cooling-vent plasma mist puffs at muzzle
    for (let i = 0; i < 3; i++) {
      const vent = new THREE.Mesh(this.railVentGeo, this.railVentMat);
      vent.position.copy(start);
      this.scene.add(vent);
      this.fxList.push({
        mesh: vent,
        life: 0.32,
        maxLife: 0.32,
        grow: 3.0,
        fade: true,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.7 + Math.random() * 1.0, (Math.random() - 0.5) * 1.5),
      });
    }

    // 5. Plasma Detonation at Impact (reusing shared materials & preallocated scene lighting)
    const flashCore = new THREE.Mesh(this.railFlashGeo, this.railFlashMat);
    flashCore.position.copy(end);
    this.scene.add(flashCore);
    this.fxList.push({ mesh: flashCore, life: 0.22, maxLife: 0.22, grow: radius * 0.8, fade: true, easeOut: true });

    const plasmaDome = new THREE.Mesh(this.railDomeGeo, this.railPrimaryMat);
    plasmaDome.position.copy(end);
    this.scene.add(plasmaDome);
    this.fxList.push({ mesh: plasmaDome, life: 0.42, maxLife: 0.42, grow: radius * 1.1, fade: true, easeOut: true });

    const groundTorus = new THREE.Mesh(this.railGroundTorusGeo, this.railHotMat);
    groundTorus.rotation.x = Math.PI / 2;
    groundTorus.position.set(end.x, Math.max(0.22, end.y), end.z);
    this.scene.add(groundTorus);
    this.fxList.push({ mesh: groundTorus, life: 0.46, maxLife: 0.46, grow: radius * 1.25, fade: true, easeOut: true });

    const tiltedTorus = new THREE.Mesh(this.railTiltedTorusGeo, this.railPrimaryMat);
    tiltedTorus.position.copy(end);
    tiltedTorus.rotation.set(Math.PI / 3, Math.random() * Math.PI, Math.PI / 5);
    this.scene.add(tiltedTorus);
    this.fxList.push({
      mesh: tiltedTorus,
      life: 0.42,
      maxLife: 0.42,
      grow: radius * 1.15,
      fade: true,
      easeOut: true,
      spinVel: new THREE.Vector3(3.5, 4.2, 2.1),
    });

    // 3 crackling plasma lightning arcs shooting out from impact epicenter
    const arcCount = 3;
    for (let a = 0; a < arcCount; a++) {
      const ang = (a / arcCount) * Math.PI * 2 + Math.random() * 0.4;
      const arcLen = Math.min(radius * 0.9, 3.0 + charge * 6.0);
      const mid = this.tmpV9.set(
        end.x + Math.cos(ang) * arcLen * 0.5,
        end.y + 0.6 + Math.random() * 1.8,
        end.z + Math.sin(ang) * arcLen * 0.5
      );
      const tip = this.tmpV10.set(
        end.x + Math.cos(ang) * arcLen,
        end.y + Math.max(0.15, end.y + (Math.random() - 0.3) * 1.5),
        end.z + Math.sin(ang) * arcLen
      );
      this.spawnBeam(end, mid, hotHex, 0.038, 0.22);
      this.spawnBeam(mid, tip, primaryHex, 0.026, 0.20);
    }

    // High-performance explosion flash using preallocated scene light (zero shader recompiles)
    this.triggerExplosionLight(end, 0x38bdf8, radius, 95 + charge * 70, 0.42);

    this.spawnParticles(end, hotHex, 8);
    this.spawnParticles(end, 0x0ea5e9, 8);
  }

  private spawnShellCasing(isShotgun: boolean): void {
    if (this.fxList.length >= 135) return;
    const m = new THREE.Mesh(
      isShotgun ? this.shellShotgunGeo : this.shellBrassGeo,
      isShotgun ? this.shellRedMat : this.shellBrassMat
    );
    m.position.set(0.08, 0.02, -0.08).applyMatrix4(this.weaponHolder.matrixWorld);
    const camQ = this.camera.getWorldQuaternion(this.tmpQ);
    const vel = new THREE.Vector3(2.2 + Math.random() * 1.1, 1.7 + Math.random() * 0.8, 0.3 + Math.random() * 0.5).applyQuaternion(camQ);
    this.scene.add(m);
    this.fxList.push({
      mesh: m,
      life: 0.65,
      maxLife: 0.65,
      vel,
      gravity: 13.5,
      spinVel: new THREE.Vector3(14, 18, 12),
    });
  }

  private addCameraShake(amount: number): void {
    this.cameraShake = Math.min(0.85, Math.max(this.cameraShake, amount));
  }

  private applyElementalProc(z: ZombieEntity, dealtDmg: number, hitPt: THREE.Vector3): void {
    if (this.ammoMod === 'cryo') {
      z.slowTimer = 3.5;
    } else if (this.ammoMod === 'fire') {
      z.burnTimer = 3.5;
    } else if (this.ammoMod === 'lightning') {
      let arcs = 0;
      const zPos = z.rig.group.position;
      for (let i = 0; i < this.zombies.length; i++) {
        const other = this.zombies[i];
        if (other === z || other.hp <= 0 || arcs >= 2) continue;
        if (other.rig.group.position.distanceToSquared(zPos) <= 49) {
          arcs++;
          const shockDmg = Math.max(10, Math.round(dealtDmg * 0.45));
          const toPos = this.tmpV10.set(other.rig.group.position.x, other.rig.group.position.y + 1.2, other.rig.group.position.z);
          this.spawnBeam(hitPt, toPos, 0xa855f7, 0.03, 0.14);
          if (this.isCoopActive()) {
            this.net.send({
              type: 'combat:shoot_fx',
              fx: {
                kind: 'lightning',
                start: [hitPt.x, hitPt.y, hitPt.z],
                end: [toPos.x, toPos.y, toPos.z],
                color: 0xa855f7,
              },
            });
          }
          this.damageZombie(other, shockDmg, false, false, toPos, true);
        }
      }
    }
  }

  private throwGrenade(): void {
    const infAmmo = this.hasInfiniteAmmo();
    if (this.screen !== 'playing' || this.localDowned || (!infAmmo && this.grenades <= 0)) return;
    if (!infAmmo) this.grenades -= 1;
    this.throwAnim = 1.0;
    const origin = this.camera.getWorldPosition(this.tmpV6);
    const dir = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(this.camera.getWorldQuaternion(this.tmpQ)).normalize();
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.copy(origin).addScaledVector(dir, 0.8);
    this.scene.add(mesh);
    this.projectiles.push({
      kind: 'grenade',
      mesh,
      vel: new THREE.Vector3(dir.x * 18, dir.y * 18 + 4.5, dir.z * 18),
      damage: Math.round((420 + this.wave * 32) * (this.hasOneHitKill() ? 10000 : 1)),
      radius: 8.5,
      life: 1.55,
      isPlayer: true,
    });
    this.sfx.playMelee();
    this.emitHud();
  }

  private triggerMeleeShove(): void {
    const zeroCd = this.hasZeroCooldowns();
    if (this.screen !== 'playing' || this.localDowned || (!zeroCd && this.meleeCd > 0)) return;
    this.meleeCd = zeroCd ? 0 : 1.4;
    this.meleeAnim = 1.0;
    this.recoilOffset = 0.14;
    this.addCameraShake(0.12);
    this.sfx.playMelee();

    const pPos = this.playerPivot.position;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    // Kinetic shock arc VFX in front of player
    const arc = new THREE.Mesh(
      this.shoveArcGeo,
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    arc.position.set(pPos.x + fwdX * 1.4, pPos.y + 1.25, pPos.z + fwdZ * 1.4);
    arc.rotation.x = Math.PI / 2;
    arc.rotation.z = -this.yaw - Math.PI * 0.875;
    this.scene.add(arc);
    this.fxList.push({ mesh: arc, life: 0.22, maxLife: 0.22, grow: 2.2, fade: true, easeOut: true });

    const dmg = Math.round((85 + this.wave * 10) * this.getActiveDamageMult());
    let hitAny = false;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const dx = z.rig.group.position.x - pPos.x;
      const dz = z.rig.group.position.z - pPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 17.64) continue;
      const dist = Math.sqrt(dSq) || 1;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      if (dot < 0.25) continue;
      hitAny = true;
      const hitPt = this.tmpV6.set(z.rig.group.position.x, z.rig.group.position.y + 1.3, z.rig.group.position.z);
      if (this.isCoopClient()) {
        z.hitFlash = 0.12;
        z.flinchTimer = 0.22;
        for (let m = 0; m < z.rig.hitMaterials.length; m++) {
          z.rig.hitMaterials[m].emissive.setHex(0x991b1b);
        }
        this.spawnParticles(hitPt, 0xdc2626, 4);
        this.net.send({
          type: 'combat:hit_zombie',
          zombieId: z.id,
          dmg,
          isHeadshot: false,
          hitPt: [hitPt.x, hitPt.y, hitPt.z],
          ammoMod: 'none',
          knockback: [(dx / dist) * 12, (dz / dist) * 12],
        });
      } else {
        z.knockVel.set((dx / dist) * 12, 0, (dz / dist) * 12);
        this.damageZombie(z, dmg, false, false, hitPt, true);
      }
    }
    if (hitAny) this.showToast('Tactical Shove!', 0.9);
  }

  private triggerOrbitalEmp(): void {
    const zeroCd = this.hasZeroCooldowns();
    if (this.screen !== 'playing' || this.localDowned || (!zeroCd && this.empCharge < this.empMax)) {
      this.showToast(`Orbital EMP charging (${Math.floor(this.empCharge)}%)`);
      return;
    }
    this.empCharge = zeroCd ? this.empMax : 0;
    const pPos = this.playerPivot.position.clone();
    const sky = pPos.clone().add(new THREE.Vector3(0, 55, 0));
    this.spawnBeam(sky, pPos, 0x38bdf8, 0.9, 0.7);
    const dmg = Math.round((520 + this.wave * 55) * (this.hasOneHitKill() ? 10000 : 1));
    if (this.isCoopActive()) {
      this.net.send({
        type: 'combat:shoot_fx',
        fx: {
          kind: 'emp',
          start: [sky.x, sky.y, sky.z],
          end: [pPos.x, pPos.y, pPos.z],
          color: 0x38bdf8,
          radius: 24,
        },
      });
    }
    if (this.isCoopClient()) {
      this.triggerExplosionVisualsOnly(pPos, 24, 0x38bdf8);
      this.applyClientExplosionHitVisuals(pPos, 24);
      this.net.send({
        type: 'combat:explosion_req',
        pos: [pPos.x, pPos.y, pPos.z],
        radius: 24,
        maxDamage: dmg,
        colorHex: 0x38bdf8,
        empStun: true,
      });
    } else {
      this.triggerExplosion(pPos, 24, dmg, 0x38bdf8, true, true);
      for (const z of this.zombies) {
        if (z.rig.group.position.distanceTo(pPos) <= 24) {
          z.empStunTimer = z.isBoss ? 2.5 : 5.0;
        }
      }
    }
    this.showBanner('ORBITAL EMP STRIKE', 'Hostiles blasted & EMP-stunned!', 'cyan');
    this.emitHud();
  }

  private activateEquippedAbility(): void {
    const zeroCd = this.hasZeroCooldowns();
    if (this.screen !== 'playing' || !this.equippedAbility) {
      this.showToast('Buy & equip a Special Ability in Armory [B]');
      return;
    }
    if (!zeroCd && this.abilityCooldownTimer > 0) {
      this.showToast(`Ability recharging (${this.abilityCooldownTimer.toFixed(1)}s)`);
      return;
    }
    const id = this.equippedAbility;
    const cfg = ABILITIES[id];
    const lv = this.abilityUpgrades[id];
    const dur = cfg.baseDuration + lv * cfg.durationPerLv;
    this.abilityActiveId = id;
    this.abilityActiveTimer = dur;
    this.abilityCooldownTimer = zeroCd ? 0 : cfg.cooldown;
    if (id === 'heal') {
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.7));
    } else if (id === 'freeze' && this.isCoopActive()) {
      this.net.send({ type: 'coop:time_freeze', duration: dur });
      if (this.isCoopHost()) this.sendWorldSnapshot();
    }
    this.sfx.playPowerup();
    this.showBanner(cfg.name.toUpperCase(), `Active for ${dur.toFixed(1)}s`, 'cyan');
    this.emitHud();
  }

  // =========================================================================
  // DEPLOYABLES (C4 MINES [V] & AUTO-TURRETS [X])
  // =========================================================================
  private toggleDeployPreview(kind: 'mine' | 'turret'): void {
    if (this.screen !== 'playing') return;
    // Check if near an existing turret owned by this player to pack it back up on [X]
    if (kind === 'turret' && !this.deployPreview) {
      const pPos = this.playerPivot.position;
      const idx = this.turrets.findIndex(
        (t) =>
          t.mapStage === this.mapStage &&
          this.isLocallyOwnedDeployable(t.ownerId) &&
          t.pos.distanceTo(pPos) < 3.4
      );
      if (idx !== -1) {
        const removed = this.turrets[idx];
        this.scene.remove(removed.rig.group);
        disposeObjectSafe(removed.rig.group);
        this.turrets.splice(idx, 1);
        this.turretsOwned += 1;
        if (this.isCoopActive()) {
          this.net.send({ type: 'deploy:removed', id: removed.id, kind: 'turret' });
        }
        this.sfx.playDoor();
        this.showToast('Packed up Auto-Turret!');
        this.emitHud();
        return;
      }
    }

    if (this.deployPreview === kind) {
      this.cancelDeployPreview();
      return;
    }
    if (kind === 'mine' && this.minesOwned <= 0) return this.showToast('No C4 Mines (Buy in Armory [B])');
    if (kind === 'turret' && this.turretsOwned <= 0) return this.showToast('No Auto-Turrets (Buy in Armory [B])');

    this.cancelDeployPreview();
    this.deployPreview = kind;
    this.previewMesh = kind === 'mine' ? createMineMesh(true) : createTurretMesh(true).group;
    this.scene.add(this.previewMesh);
    this.showToast(`Left-Click to place ${kind === 'mine' ? 'C4 Mine' : 'Auto-Turret'} (Right-Click to cancel)`);
    this.emitHud();
  }

  private cancelDeployPreview(): void {
    if (this.previewMesh) {
      this.scene.remove(this.previewMesh);
      disposeObjectSafe(this.previewMesh);
      this.previewMesh = null;
    }
    this.deployPreview = null;
  }

  private placeDeployPreview(): void {
    if (!this.deployPreview || !this.previewMesh || !this.previewValid) {
      this.showToast('Spot blocked — move slightly to place');
      return;
    }
    const infAmmo = this.hasInfiniteAmmo();
    const pos = this.previewMesh.position.clone();
    const ownerId = this.getLocalOwnerId();
    const nowMs = performance.now();
    if (this.deployPreview === 'mine' && (infAmmo || this.minesOwned > 0)) {
      if (!infAmmo) this.minesOwned -= 1;
      const id = this.generateDeployId('mine');
      const mesh = createMineMesh(false);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.mines.push({
        id,
        ownerId,
        mesh,
        pos,
        mapStage: this.mapStage,
        pendingLocalUntil: this.isCoopClient() ? nowMs + 2500 : undefined,
        placedAt: nowMs,
      });
      if (this.isCoopActive()) {
        this.net.send({ type: 'deploy:placed', id, kind: 'mine', x: pos.x, z: pos.z, mapStage: this.mapStage });
      }
      this.sfx.playDoor();
      this.showToast('C4 Proximity Mine Armed!');
    } else if (this.deployPreview === 'turret' && (infAmmo || this.turretsOwned > 0)) {
      if (!infAmmo) this.turretsOwned -= 1;
      const id = this.generateDeployId('turret');
      const rig = createTurretMesh(false);
      rig.group.position.copy(pos);
      this.scene.add(rig.group);
      this.turrets.push({
        id,
        ownerId,
        rig,
        pos,
        mapStage: this.mapStage,
        fireCd: 0,
        flashTimer: 0,
        heat: 0,
        overheated: false,
        targetYaw: 0,
        pendingLocalUntil: this.isCoopClient() ? nowMs + 2500 : undefined,
        placedAt: nowMs,
      });
      if (this.isCoopActive()) {
        this.net.send({ type: 'deploy:placed', id, kind: 'turret', x: pos.x, z: pos.z, mapStage: this.mapStage });
      }
      this.sfx.playDoor();
      this.showToast('Auto-Turret Online!');
    }
    this.cancelDeployPreview();
    this.emitHud();
  }

  // =========================================================================
  // INTERACTIVE DOORS ([E] / [U]) & MYSTERY BOX ([Y]) & BATCH RUSH ([K])
  // =========================================================================
  private getNearestDoor(): InteractiveDoor | null {
    let best: InteractiveDoor | null = null;
    let bestD = 3.8;
    const px = this.playerPivot.position.x;
    const pz = this.playerPivot.position.z;
    for (const d of this.world.doors) {
      if (d.mapStage !== this.mapStage) continue;
      const dist = Math.hypot(d.cx - px, d.cz - pz);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  private getDoorRepairCost(d: InteractiveDoor): number {
    return 200 + (d.level - 1) * 150;
  }

  private interactNearestDoor(): void {
    const d = this.getNearestDoor();
    if (!d) return;
    const doorIdx = this.world.doors.indexOf(d);
    if (d.isBroken) {
      const cost = this.getDoorRepairCost(d);
      if (this.credits < cost) return this.showToast(`Need $${cost} to rebuild door`);
      this.credits -= cost;
      if (this.isCoopClient()) {
        this.sfx.playDoor();
        this.net.send({ type: 'door:action', doorIdx, action: 'toggle' });
        this.emitHud();
        return;
      }
      d.isBroken = false;
      d.isOpen = false;
      d.swingVel = 0;
      d.damageShake = 0;
      d.hp = d.maxHp;
      d.panel.visible = true;
      d.pivot.rotation.z = 0;
      const colors = [d.mapStage === 1 ? 0x78350f : 0x334155, 0x475569, 0x0f766e, 0x1d4ed8, 0x7e22ce];
      d.panelMat.color.setHex(colors[d.level - 1] || 0x7e22ce);
      this.sfx.playDoor();
      this.showToast(`Rebuilt ${d.name} Door!`);
    } else {
      if (this.isCoopClient()) {
        this.sfx.playDoor();
        this.net.send({ type: 'door:action', doorIdx, action: 'toggle' });
        return;
      }
      d.isOpen = !d.isOpen;
      this.sfx.playDoor();
    }
    this.flowUpdateAccum = 99;
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.emitHud();
  }

  private upgradeNearestDoor(): void {
    const d = this.getNearestDoor();
    if (!d || d.isBroken || d.level >= 5) return;
    const cost = 350 * d.level;
    if (this.credits < cost) return this.showToast(`Need $${cost} to reinforce door`);
    this.credits -= cost;
    if (this.isCoopClient()) {
      const doorIdx = this.world.doors.indexOf(d);
      this.sfx.playPowerup();
      this.net.send({ type: 'door:action', doorIdx, action: 'upgrade' });
      this.emitHud();
      return;
    }
    d.level += 1;
    d.maxHp = 450 * d.level;
    d.hp = d.maxHp;
    const colors = [d.mapStage === 1 ? 0x78350f : 0x334155, 0x475569, 0x0f766e, 0x1d4ed8, 0x7e22ce];
    d.panelMat.color.setHex(colors[d.level - 1] || 0x7e22ce);
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.sfx.playPowerup();
    this.showToast(`${d.name} Door Upgraded to Lv.${d.level}!`);
    this.emitHud();
  }

  private tryUseMysteryBox(): void {
    const boxPos = this.world.animatedProps.mysteryBox.position;
    if (this.playerPivot.position.distanceTo(boxPos) > 4.2) return;
    if (this.mysteryRolling) return;
    const zeroCd = this.hasZeroCooldowns();
    if (!zeroCd && this.wave < this.mysteryCooldownWave) {
      return this.showToast(`Mystery Box recharging (${this.mysteryCooldownWave - this.wave} waves left)`);
    }
    if (!zeroCd && this.credits < 1500) return this.showToast('Need $1,500 for Mystery Box');
    if (!zeroCd) this.credits -= 1500;
    this.mysteryRolling = true;
    this.mysteryCooldownWave = zeroCd ? 0 : this.wave + 10;
    this.sfx.playPowerup();
    this.showToast('Rolling Mystery Box...');

    setTimeout(() => {
      if (this.disposed) return;
      this.mysteryRolling = false;
      const totalW = MYSTERY_POOL.reduce((s, p) => s + p.weight, 0);
      let roll = Math.random() * totalW;
      let picked: WeaponId = 'rifle';
      for (const item of MYSTERY_POOL) {
        roll -= item.weight;
        if (roll <= 0) {
          picked = item.id;
          break;
        }
      }
      const w = WEAPONS[picked];
      this.ownedWeapons[picked] = true;
      const st = this.getWeaponStats(picked);
      this.weaponAmmo[picked] = st.magSize;
      this.weaponReserve[picked] = st.maxReserve;
      this.equipWeapon(picked);
      this.sfx.playPowerup();
      this.showBanner('MYSTERY BOX UNLOCK', `Acquired ${w.name}!`, 'amber');
      this.emitHud();
    }, 1100);
  }

  public triggerBatchRush(): void {
    if (this.screen !== 'playing') return;
    if (this.isCoopClient()) {
      this.net.send({ type: 'wave:rush' });
      return;
    }
    if (this.spawnQueue.length === 0) return;
    const count = Math.min(30, this.spawnQueue.length);
    for (let i = 0; i < count; i++) {
      const next = this.spawnQueue.shift();
      if (next) this.spawnZombie(next);
    }
    this.showToast(`Rushed ${count} Hostiles!`);
    this.emitHud();
  }

  // =========================================================================
  // WAVES, MAPS, BOUNTIES, ZOMBIE SPAWNING & EXPLOSIONS
  // =========================================================================
  private switchMapStage(stage: 1 | 2 | 3): void {
    if (this.mapStage === stage) return;
    this.mapStage = stage;
    this.world.activateMap(stage);
    this.world.resetDoors();

    // Auto-return player's own deployed turrets & mines to inventory on map switch
    if (this.turrets.length > 0) {
      this.turretsOwned += this.countOwnedTurrets();
      for (let i = 0; i < this.turrets.length; i++) {
        this.scene.remove(this.turrets[i].rig.group);
        disposeObjectSafe(this.turrets[i].rig.group);
      }
      this.turrets = [];
    }
    if (this.mines.length > 0) {
      this.minesOwned += this.countOwnedMines();
      for (let i = 0; i < this.mines.length; i++) {
        this.scene.remove(this.mines[i].mesh);
        disposeObjectSafe(this.mines[i].mesh);
      }
      this.mines = [];
    }

    this.playerPivot.position.set(0, 0, 12);
    if (this.npc.unlocked) this.placeNpcNearPlayer();
    if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
    this.showBanner(`SECTOR TRANSITION: ${MAP_NAMES[stage].toUpperCase()}`, 'Deployables returned to inventory', 'amber');
  }

  private startWave(waveNum: number, isResumed = false): void {
    this.wave = waveNum;
    const targetStage: 1 | 2 | 3 = waveNum >= 21 ? 3 : waveNum >= 11 ? 2 : 1;
    if (targetStage !== this.mapStage) this.switchMapStage(targetStage);

    // Clear old house ammo crates and spawn 1 random house ammo crate on Wave 2+
    this.pickups = this.pickups.filter((p) => {
      if (p.type === 'ammo') {
        this.scene.remove(p.mesh);
        disposeObjectSafe(p.mesh);
        return false;
      }
      return true;
    });
    if (waveNum >= 2) {
      const spots = this.world.houseSpots.filter((s) => s.mapStage === this.mapStage);
      if (spots.length > 0) {
        const spot = spots[Math.floor(Math.random() * spots.length)];
        const mesh = createPickupModel('ammo');
        mesh.position.set(spot.x, 0.45, spot.z);
        this.scene.add(mesh);
        this.pickups.push({ id: this.nextEntityId++, type: 'ammo', mesh, life: 999 });
      }
    }

    // Build wave queue
    this.spawnQueue = [];
    const totalCount = Math.min(85, 7 + waveNum * 4);
    const isBossWave = waveNum % 5 === 0;
    if (isBossWave) {
      const bosses: ZombieTypeKey[] = ['boss_overlord', 'boss_necromancer', 'boss_executioner'];
      this.spawnQueue.push(bosses[Math.floor(Math.random() * bosses.length)]);
    }
    this.syncCombatMusic();

    for (let i = 0; i < totalCount; i++) {
      const r = Math.random();
      if (waveNum <= 2) {
        this.spawnQueue.push(r < 0.86 ? 'shambler' : 'sprinter');
      } else if (waveNum <= 5) {
        this.spawnQueue.push(r < 0.6 ? 'shambler' : r < 0.78 ? 'sprinter' : r < 0.9 ? 'spitter' : 'leaper');
      } else {
        if (r < 0.34) this.spawnQueue.push('shambler');
        else if (r < 0.54) this.spawnQueue.push('sprinter');
        else if (r < 0.68) this.spawnQueue.push('spitter');
        else if (r < 0.79) this.spawnQueue.push('healer');
        else if (r < 0.9) this.spawnQueue.push('leaper');
        else this.spawnQueue.push('tank');
      }
    }

    this.createWaveBounty(waveNum);
    this.showBanner(
      isResumed ? `RESUMED WAVE ${waveNum}` : isBossWave ? `BOSS WAVE ${waveNum}` : `WAVE ${waveNum}`,
      `${MAP_NAMES[this.mapStage]} — ${this.spawnQueue.length} Hostiles Inbound`,
      isResumed ? 'cyan' : isBossWave ? 'rose' : 'emerald'
    );
    this.saveStats();
    this.checkCamoMilestones();
    if (!isResumed && waveNum >= 2 && (!this.isCoopActive() || this.isCoopHost())) {
      if (this.isCoopHost()) {
        this.syncCoopLeaderboardIfEligible();
      }
      if (this.activeProfileUid) {
        const snap = this.exportSavedRun();
        if (snap) {
          this.cloudCallbacks.onAutoSaveRun?.(snap);
          this.showToast(`WAVE ${waveNum} CHECKPOINT SAVED`, 2.2);
        }
      }
    }
    this.emitHud();
  }

  private createWaveBounty(waveNum: number): void {
    const kinds: Array<'headshots' | 'kills' | 'close' | 'streak' | 'blitz' | 'untouchable'> = [
      'kills',
      'headshots',
      'close',
      'streak',
      'blitz',
      'untouchable',
    ];
    const kind = kinds[(waveNum - 1) % kinds.length];
    const isCoop = this.isCoopActive();
    const baseReward = Math.round((450 + waveNum * 150) * (isCoop ? 1.45 : 1));
    if (kind === 'headshots') {
      const target = Math.min(18, 4 + Math.floor(waveNum * 0.75));
      this.bounty = {
        kind,
        wave: waveNum,
        title: `Land ${target} Headshots`,
        progress: 0,
        target,
        reward: baseReward + 100,
        completed: false,
        failed: false,
        winnerName: null,
      };
    } else if (kind === 'kills') {
      const target = Math.min(34, 8 + Math.floor(waveNum * 1.8));
      this.bounty = {
        kind,
        wave: waveNum,
        title: `Eliminate ${target} Zombies`,
        progress: 0,
        target,
        reward: baseReward,
        completed: false,
        failed: false,
        winnerName: null,
      };
    } else if (kind === 'close') {
      const target = Math.min(14, 4 + Math.floor(waveNum * 0.55));
      this.bounty = {
        kind,
        wave: waveNum,
        title: `${target} Close-Range Kills (<8m)`,
        progress: 0,
        target,
        reward: baseReward + 150,
        completed: false,
        failed: false,
        winnerName: null,
      };
    } else if (kind === 'streak') {
      const target = Math.min(18, 4 + Math.floor(waveNum * 0.6));
      this.bounty = {
        kind,
        wave: waveNum,
        title: `Reach a ${target}-Kill Streak`,
        progress: Math.min(target, this.comboCount),
        target,
        reward: baseReward + 200,
        completed: false,
        failed: false,
        winnerName: null,
      };
    } else if (kind === 'blitz') {
      const timeLimitSec = Math.min(125, 48 + waveNum * 4 + (waveNum % 5 === 0 ? 35 : 0));
      this.bounty = {
        kind,
        wave: waveNum,
        title: `Clear Wave Under ${timeLimitSec}s`,
        progress: 0,
        target: 1,
        reward: baseReward + 300,
        completed: false,
        failed: false,
        timeLeftSec: timeLimitSec,
        timeLimitSec,
        winnerName: null,
      };
    } else {
      this.bounty = {
        kind,
        wave: waveNum,
        title: 'Finish Wave Without Taking Damage',
        progress: 0,
        target: 1,
        reward: baseReward + 350,
        completed: false,
        failed: false,
        damagedThisWave: false,
        winnerName: null,
      };
    }
  }

  private advanceBounty(kind: 'headshots' | 'kills' | 'close' | 'streak' | 'blitz_clear' | 'untouchable_clear'): void {
    if (!this.bounty || this.bounty.completed || this.bounty.failed || this.bounty.claimedCoop) return;
    if (kind === 'untouchable_clear') {
      if (this.bounty.kind === 'untouchable' && !this.bounty.damagedThisWave) {
        this.bounty.progress = 1;
        this.completeBounty();
      }
      return;
    }
    if (kind === 'blitz_clear') {
      if (this.bounty.kind === 'blitz' && (this.bounty.timeLeftSec ?? 0) > 0) {
        this.bounty.progress = 1;
        this.completeBounty();
      }
      return;
    }
    if (kind === 'streak' && this.bounty.kind === 'streak') {
      this.bounty.progress = Math.max(this.bounty.progress, Math.min(this.bounty.target, this.comboCount));
      if (this.bounty.progress >= this.bounty.target) this.completeBounty();
      return;
    }
    if (this.bounty.kind === kind) {
      this.bounty.progress += 1;
      if (this.bounty.progress >= this.bounty.target) this.completeBounty();
    }
  }

  private completeBounty(): void {
    if (!this.bounty || this.bounty.completed || this.bounty.failed || this.bounty.claimedCoop) return;
    if (this.isCoopActive()) {
      this.bounty.claimedCoop = true;
      this.net.send({ type: 'objective:claim', wave: this.wave });
      return;
    }
    this.bounty.completed = true;
    this.credits += this.bounty.reward;
    this.sfx.playPowerup();
    this.showToast(`Objective Complete! +$${this.bounty.reward.toLocaleString()} Credits`);
  }

  private isInsideAnyHouse(x: number, z: number, pad = 1.8): boolean {
    for (const hz of this.world.houseZones) {
      if (hz.mapStage !== this.mapStage) continue;
      if (x >= hz.minX - pad && x <= hz.maxX + pad && z >= hz.minZ - pad && z <= hz.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  private spawnZombie(typeKey: ZombieTypeKey): void {
    const cfg = ZOMBIE_TYPES[typeKey];
    const rig = buildZombieMesh(typeKey);
    const pPos = this.playerPivot.position;

    // Pick guaranteed outdoor spawn outside every house footprint and clear of solid walls
    let sx = 0;
    let sz = -46;
    let found = false;
    for (let attempt = 0; attempt < 36; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 28 + Math.random() * 20;
      const cx = THREE.MathUtils.clamp(Math.cos(angle) * dist, -48.5, 48.5);
      const cz = THREE.MathUtils.clamp(Math.sin(angle) * dist, -48.5, 48.5);
      if (this.isInsideAnyHouse(cx, cz, 2.0)) continue;
      if (this.isPointBlocked(cx, cz, 1.15 * cfg.scale)) continue;
      if (Math.hypot(cx - pPos.x, cz - pPos.z) < 15) continue;
      sx = cx;
      sz = cz;
      found = true;
      break;
    }
    if (!found) {
      // Safe open road fallback spots
      const fallbacks: Array<[number, number]> = [
        [0, -45],
        [0, 45],
        [-45, 0],
        [45, 0],
        [-4, -38],
        [4, 38],
      ];
      const pick = fallbacks[Math.floor(Math.random() * fallbacks.length)];
      sx = pick[0];
      sz = pick[1];
    }

    rig.group.position.set(sx, 0, sz);
    this.resolveCollision(rig.group.position, 0.65 * cfg.scale);
    this.scene.add(rig.group);

    const hpMult = 1 + (this.wave - 1) * 0.14;
    const dmgMult = 1 + (this.wave - 1) * 0.12;
    const maxHp = Math.round(cfg.hp * hpMult);
    this.zombies.push({
      id: this.nextEntityId++,
      typeKey,
      rig,
      hp: maxHp,
      maxHp,
      speed: cfg.speed * (1 + Math.min(0.45, (this.wave - 1) * 0.015)),
      damage: Math.round(cfg.damage * dmgMult),
      isBoss: !!cfg.isBoss,
      enraged: false,
      walkPhase: Math.random() * Math.PI * 2,
      attackCd: 0.4,
      abilityCd: 3.5,
      abilityIdx: 0,
      hitFlash: 0,
      slowTimer: 0,
      burnTimer: 0,
      burnTick: 0,
      empStunTimer: 0,
      knockVel: new THREE.Vector3(),
      stuckTimer: 0,
      lastPos: rig.group.position.clone(),
      flankDir: new THREE.Vector2(),
      flankTimer: 0,
      attackAnim: 0,
      flinchTimer: 0,
      leapTime: 0,
      leapDur: 0,
      burnFxCd: 0,
    });
    if (cfg.isBoss) {
      this.sfx.playZombieGrowl(true);
      this.syncCombatMusic();
    }
  }

  private damageZombie(
    z: ZombieEntity,
    dmg: number,
    isHeadshot: boolean,
    isExplosion: boolean,
    worldPos: THREE.Vector3,
    isPlayerCredit: boolean,
    halfReward = false,
    rewardTargetId?: string
  ): void {
    if (z.hp <= 0) return;
    z.hp -= dmg;
    z.hitFlash = 0.12;
    z.flinchTimer = isHeadshot ? 0.24 : 0.14;

    if (isPlayerCredit) {
      this.hitMarkerTimer = 0.12;
      this.hitMarkerHeadshot = isHeadshot;
      this.sfx.playHit(isHeadshot);
    }

    // Spawn live 60 FPS 3D floating damage number above hit point
    this.spawnFloatingDamage(worldPos, dmg, isHeadshot, isExplosion);

    // Boss Enrage below 50% HP
    if (z.isBoss && !z.enraged && z.hp > 0 && z.hp < z.maxHp * 0.5) {
      z.enraged = true;
      z.speed *= 1.26;
      z.damage = Math.round(z.damage * 1.25);
      this.sfx.playZombieGrowl(true);
      this.showToast(`${ZOMBIE_TYPES[z.typeKey].name} ENRAGED!`, 2.6);
    }

    // Update HP bar scale
    const ratio = Math.max(0, z.hp / z.maxHp);
    z.rig.hpBarFill.scale.x = Math.max(0.001, ratio);

    if (z.hp <= 0) {
      this.eliminateZombie(z, isHeadshot, isExplosion, halfReward, rewardTargetId);
    }
  }

  private spawnZombieDeathRagdoll(
    z: ZombieEntity,
    isHeadshot: boolean,
    isExplosion: boolean,
    awayFromPos?: THREE.Vector3
  ): void {
    const cfg = ZOMBIE_TYPES[z.typeKey];
    const pos = z.rig.group.position;
    const px = pos.x;
    const py = pos.y;
    const pz = pos.z;
    z.rig.hpBarBg.visible = false;
    for (let i = 0; i < z.rig.hitMaterials.length; i++) {
      z.rig.hitMaterials[i].emissive.setHex(0x000000);
    }

    // Animate corpse collapse / ragdoll knockback instead of popping out instantly
    if (this.dyingZombies.length >= 20) {
      const oldest = this.dyingZombies.shift();
      if (oldest) {
        this.scene.remove(oldest.group);
        disposeObjectSafe(oldest.group);
      }
    }
    const origin = awayFromPos ?? this.playerPivot.position;
    const awayX = px - origin.x;
    const awayZ = pz - origin.z;
    const awayLen = Math.hypot(awayX, awayZ) || 1;
    const launchPower = isExplosion ? 9.5 : isHeadshot ? 5.2 : 2.8;
    const knockX = this.isCoopClient() ? 0 : z.knockVel.x * 0.35;
    const knockZ = this.isCoopClient() ? 0 : z.knockVel.z * 0.35;
    this.dyingZombies.push({
      group: z.rig.group,
      vel: new THREE.Vector3(
        (awayX / awayLen) * launchPower + knockX,
        isExplosion ? 5.4 : isHeadshot ? 2.4 : 1.1,
        (awayZ / awayLen) * launchPower + knockZ
      ),
      fallDirX: Math.random() < 0.5 ? 1 : -1,
      fallDirZ: (Math.random() - 0.5) * 0.8,
      spinY: (Math.random() - 0.5) * (isExplosion ? 9 : 4),
      life: 0.78,
      maxLife: 0.78,
    });

    this.spawnParticles(this.tmpV6.set(px, py + 1.1, pz), cfg.skinColor, z.isBoss ? 24 : isExplosion ? 4 : 10);
    if (isHeadshot) {
      this.spawnParticles(this.tmpV6.set(px, py + 1.75 * cfg.scale, pz), 0xfacc15, 8);
    }
  }

  private eliminateZombie(
    z: ZombieEntity,
    isHeadshot: boolean,
    isExplosion: boolean,
    halfReward: boolean,
    rewardTargetId?: string
  ): void {
    const cfg = ZOMBIE_TYPES[z.typeKey];
    const pos = z.rig.group.position;
    const px = pos.x;
    const py = pos.y;
    const pz = pos.z;
    const killerRemote =
      rewardTargetId && rewardTargetId !== this.coopState.selfId ? this.remotePlayers.get(rewardTargetId) : undefined;
    const awayOrigin = killerRemote ? killerRemote.rig.group.position : this.playerPivot.position;

    this.spawnZombieDeathRagdoll(z, isHeadshot, isExplosion, awayOrigin);

    if (this.isCoopHost()) {
      this.net.send({
        type: 'combat:zombie_died',
        zombieId: z.id,
        isHeadshot,
        isExplosion,
        fromX: awayOrigin.x,
        fromZ: awayOrigin.z,
      });
    }

    const comboMult = rewardTargetId && rewardTargetId !== this.coopState.selfId ? 1.5 : this.getComboMult();
    const scavMult = 1 + this.bioPerks.scavenger * 0.15;
    const dblMult = this.doubleCreditsTimer > 0 ? 2 : 1;
    const rewardScale = halfReward ? 0.5 : 1.0;

    const creditGain = Math.round((cfg.killCredits + (isHeadshot ? 12 : 0)) * comboMult * scavMult * dblMult * rewardScale);
    const scoreGain = Math.round((cfg.score + (isHeadshot ? cfg.headshotBonus : 0)) * comboMult * rewardScale);

    if (rewardTargetId && rewardTargetId !== this.coopState.selfId) {
      const kPos = killerRemote ? killerRemote.rig.group.position : null;
      const isClose = Boolean(
        kPos &&
          (px - kPos.x) * (px - kPos.x) + (py - kPos.y) * (py - kPos.y) + (pz - kPos.z) * (pz - kPos.z) < 64
      );
      this.net.send({
        type: 'combat:reward',
        targetId: rewardTargetId,
        credits: creditGain,
        score: scoreGain,
        isKill: true,
        isHeadshot,
        isClose,
      });

      // In co-op mode: award kill credits to teammates as well
      if (this.isCoopActive()) {
        this.credits += creditGain;
        this.hudDirty = true;
        this.emitHud();

        const killerName =
          this.coopState.players.find((p) => p.id === rewardTargetId)?.name || 'Teammate';
        if (z.isBoss) {
          this.showToast(`+$${creditGain.toLocaleString()} Boss Bounty (${killerName})!`, 3.0);
        }
        this.net.send({
          type: 'combat:team_credit',
          credits: creditGain,
          excludeId: rewardTargetId,
          fromKillerName: killerName,
          isBoss: z.isBoss,
          bossName: z.isBoss ? cfg.name : undefined,
        });
      }
    } else {
      this.kills += 1;
      this.stats.totalKills += 1;
      if (this.kills > this.stats.bestKills) {
        this.stats.bestKills = this.kills;
      }
      if (isHeadshot) this.headshots += 1;
      this.credits += creditGain;
      this.score += scoreGain;
      if (this.score > this.stats.bestScore) {
        this.stats.bestScore = Math.floor(this.score);
      }
      this.recordWeaponKill(this.currentWeapon, isHeadshot);

      this.comboCount += 1;
      this.comboTimer = 4.2;
      this.empCharge = Math.min(this.empMax, this.empCharge + (z.isBoss ? 35 : 5));

      this.comboCredits += creditGain;
      this.comboScore += scoreGain;
      this.comboKills += 1;
      this.comboLastHeadshot = isHeadshot;
      this.comboDisplayTimer = 1.8;
      this.comboResetTimer = 5.0;
      this.comboPopupKey = this.nextEntityId++;
      this.hudDirty = true;

      this.advanceBounty('kills');
      this.advanceBounty('streak');
      if (isHeadshot) this.advanceBounty('headshots');
      const dxP = px - this.playerPivot.position.x;
      const dyP = py - this.playerPivot.position.y;
      const dzP = pz - this.playerPivot.position.z;
      if (dxP * dxP + dyP * dyP + dzP * dzP < 64) this.advanceBounty('close');
      this.checkCamoMilestones();

      // In co-op mode: award kill credits to all teammate guests
      if (this.isCoopActive()) {
        const myName = this.coopState.selfName || 'Host';
        this.net.send({
          type: 'combat:team_credit',
          credits: creditGain,
          fromKillerName: myName,
          isBoss: z.isBoss,
          bossName: z.isBoss ? cfg.name : undefined,
        });
      }
    }

    // Classic power-up drop chance
    if (z.isBoss || Math.random() < 0.085) {
      const types: Array<PickupEntity['type']> = ['medkit', 'rapid', 'instakill', 'double', 'nuke'];
      const pType = types[Math.floor(Math.random() * types.length)];
      const mesh = createPickupModel(pType);
      mesh.position.set(px, 0.55, pz);
      this.scene.add(mesh);
      this.pickups.push({ id: this.nextEntityId++, type: pType, mesh, life: 20 });
    }

    if (z.isBoss) {
      this.syncCombatMusic();
    }
  }

  private getComboMult(): number {
    if (this.comboCount >= 20) return 4;
    if (this.comboCount >= 12) return 3;
    if (this.comboCount >= 6) return 2;
    if (this.comboCount >= 3) return 1.5;
    return 1;
  }

  private triggerExplosionVisualsOnly(pos: THREE.Vector3, radius: number, colorHex: number): void {
    this.sfx.playExplosion(radius / 8);
    const distToPlayer = pos.distanceTo(this.playerPivot.position);
    if (distToPlayer < radius * 3.2) {
      this.addCameraShake((1 - distToPlayer / (radius * 3.2)) * Math.min(0.55, radius * 0.045));
    }
    const core = new THREE.Mesh(
      this.explosionCoreGeo,
      new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    core.position.copy(pos);
    this.scene.add(core);
    this.fxList.push({ mesh: core, life: 0.2, maxLife: 0.2, grow: radius * 0.72, fade: true, easeOut: true });

    const orb = new THREE.Mesh(
      this.explosionOrbGeo,
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    orb.position.copy(pos);
    this.scene.add(orb);
    this.fxList.push({ mesh: orb, life: 0.42, maxLife: 0.42, grow: radius * 1.05, fade: true, easeOut: true });

    const ring = new THREE.Mesh(
      this.explosionRingGeo,
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.2, pos.y), pos.z);
    this.scene.add(ring);
    this.fxList.push({ mesh: ring, life: 0.44, maxLife: 0.44, grow: radius * 1.25, fade: true, easeOut: true });

    for (let s = 0; s < 4; s++) {
      const smoke = new THREE.Mesh(
        this.smokeGeo,
        new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.45, depthWrite: false })
      );
      smoke.position.set(
        pos.x + (Math.random() - 0.5) * 1.4,
        pos.y + 0.4,
        pos.z + (Math.random() - 0.5) * 1.4
      );
      this.scene.add(smoke);
      this.fxList.push({
        mesh: smoke,
        life: 0.75,
        maxLife: 0.75,
        grow: 3.2,
        fade: true,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, 2.8 + Math.random() * 2.2, (Math.random() - 0.5) * 2.2),
        spinVel: new THREE.Vector3(1.5, 2.1, 1.2),
      });
    }

    this.triggerExplosionLight(pos, colorHex, radius, 75, 0.38);

    this.spawnParticles(pos, colorHex, 18);
    this.spawnParticles(pos, 0xfef08a, 8);
  }

  private triggerExplosion(
    pos: THREE.Vector3,
    radius: number,
    maxDamage: number,
    colorHex: number,
    isPlayerCredit: boolean,
    knockback = true,
    halfReward = false,
    skipVisuals = false,
    rewardTargetId?: string
  ): void {
    if (!skipVisuals) {
      this.triggerExplosionVisualsOnly(pos, radius, colorHex);
    } else {
      this.sfx.playExplosion(radius / 8);
      const distToPlayer = pos.distanceTo(this.playerPivot.position);
      if (distToPlayer < radius * 3.2) {
        this.addCameraShake((1 - distToPlayer / (radius * 3.2)) * Math.min(0.55, radius * 0.045));
      }
    }

    const rSq = radius * radius;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const zPos = z.rig.group.position;
      const dSq = zPos.distanceToSquared(pos);
      if (dSq > rSq) continue;
      const dist = Math.sqrt(dSq);
      const falloff = 1 - (dist / radius) * 0.6;
      const hpBonus = z.isBoss ? 0 : Math.round(z.maxHp * 0.18 * falloff);
      const dmg = Math.round(maxDamage * falloff) + hpBonus;
      if (knockback) {
        const dx = zPos.x - pos.x;
        const dz = zPos.z - pos.z;
        const len = Math.hypot(dx, dz) || 1;
        z.knockVel.set((dx / len) * 15 * falloff, 0, (dz / len) * 15 * falloff);
      }
      this.damageZombie(
        z,
        dmg,
        false,
        true,
        this.tmpV6.set(zPos.x, zPos.y + 1.2, zPos.z),
        isPlayerCredit,
        halfReward,
        rewardTargetId
      );
    }
  }

  private sendLocalNetState(walking = false): void {
    if (!this.isCoopActive()) return;
    const q = (v: number) => Math.round(v * 20) * 0.05;
    this.net.send({
      type: 'player:state',
      state: {
        x: q(this.playerPivot.position.x),
        y: q(this.playerPivot.position.y),
        z: q(this.playerPivot.position.z),
        yaw: Math.round(this.yaw * 200) * 0.005,
        pitch: Math.round(this.pitch * 200) * 0.005,
        weapon: this.currentWeapon,
        camoId: this.weaponCamos[this.currentWeapon] ?? 'default',
        armorId: this.armorId,
        hp: Math.max(0, Math.ceil(this.hp)),
        maxHp: this.maxHp,
        downed: this.localDowned,
        walking: walking && !this.localDowned,
        reloading: this.isReloading,
        kills: this.kills,
        headshots: Math.max(0, Math.floor(this.headshots)),
        credits: Math.max(0, Math.floor(this.credits)),
        score: Math.floor(this.score),
      },
    });
    if (!this.isCoopHost()) {
      this.sendLocalCoopLoadout(false);
    } else {
      this.recordCoopPeakPlayers();
    }
  }

  private damagePlayer(rawDmg: number, sourceX: number, sourceZ: number): void {
    const isCoop = this.isCoopActive();
    if (this.localDowned || (isCoop ? this.screen !== 'playing' && this.screen !== 'shop' && this.screen !== 'npc' : this.screen !== 'playing')) return;
    if (isCoop && this.coopState.pausedBy) return;
    if (this.hasGodMode()) return;
    this.addCameraShake(0.24);
    if (this.abilityActiveId === 'heal' && this.abilityActiveTimer > 0) return; // Nano Heal shield
    const dr = ARMOR_TIERS[this.armorId].dmgReduction;
    const dmg = Math.max(1, Math.round(rawDmg * (1 - dr)));
    this.hp = Math.max(0, this.hp - dmg);
    this.damageFlash = 0.75;
    this.hitArcs.push({ sx: sourceX, sz: sourceZ, alpha: 1.0 });
    if (this.bounty && this.bounty.kind === 'untouchable' && !this.bounty.completed) {
      this.bounty.damagedThisWave = true;
      this.bounty.failed = true;
    }
    this.sfx.playPlayerHurt();

    if (this.hp <= 0) {
      if (this.isCoopActive()) {
        this.localDowned = true;
        this.mouseDown = false;
        this.fFireDown = false;
        this.mobileFireDown = false;
        this.isAds = false;
        this.cancelDeployPreview();
        this.sendLocalNetState(false);

        const anyOtherStanding = this.coopState.players.some(
          (p) => p.id !== this.coopState.selfId && p.alive && !p.downed && p.hp > 0
        );
        if (!anyOtherStanding && this.isCoopHost() && !this.teamGameOverSent) {
          this.teamGameOverSent = true;
          this.enterGameOver();
          this.sendWorldSnapshot();
          return;
        }
        if (this.screen === 'shop' || this.screen === 'npc') {
          this.screen = 'playing';
        }
        this.showBanner('SWAT OPERATOR DOWNED', 'Teammates can hold [H] nearby to revive you!', 'rose');
        this.emitHud();
        return;
      }
      this.enterGameOver();
    }
  }

  // =========================================================================
  // MAIN UNIFIED GAME LOOP
  // =========================================================================
  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    // Animate world props, flickering lights & smooth doors
    const tSec = now * 0.001;
    this.world.animatedProps.reactorRingGroup.rotation.y += dt * 0.35;
    this.world.animatedProps.reactorRings.forEach((ring, i) => {
      ring.rotation.x += dt * (0.45 + i * 0.25);
      ring.rotation.y += dt * (0.6 - i * 0.15);
    });
    this.world.animatedProps.dnaGroup.rotation.y += dt * 0.7;
    this.world.animatedProps.spores.rotation.y += dt * 0.03;
    this.world.animatedProps.mysteryBeam.rotation.y += dt * 1.2;

    const lqScale = 0.4 + (this.lightQuality / 100) * 0.8;
    const pPos = this.playerPivot.position;
    for (const fl of this.world.flickeringLights) {
      if (fl.mapStage !== this.mapStage) continue;
      let mult = 1.0;
      if (fl.isFire) {
        mult = 0.78 + Math.sin(tSec * 14 + fl.phase) * 0.15 + Math.sin(tSec * 27 + fl.phase * 2) * 0.12;
      } else if (fl.isFaulty) {
        mult = Math.sin(tSec * 9 + fl.phase) > -0.55 ? 1.0 : 0.12;
      } else if (fl.isBeacon) {
        mult = Math.sin(tSec * 3.2) > 0.2 ? 1.35 : 0.08;
      } else {
        mult = 0.92 + Math.sin(tSec * 2.4 + fl.phase) * 0.08;
      }
      if (fl.halo) fl.halo.material.opacity = Math.min(1, 0.55 * mult + 0.15);

      if (this.lightQuality <= 10) {
        fl.light.visible = false;
        continue;
      }
      const cutoff = (fl.light.distance || 24) + 18;
      const dx = fl.light.position.x - pPos.x;
      const dz = fl.light.position.z - pPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > cutoff * cutoff) {
        fl.light.visible = false;
      } else {
        fl.light.visible = true;
        fl.light.intensity = fl.baseIntensity * mult * lqScale;
      }
    }

    // Animate all doors on active map (smooth open/close, zombie-bash shudder, and broken spring swing-open!)
    for (const d of this.world.doors) {
      if (d.mapStage !== this.mapStage) continue;
      if (d.damageShake > 0) d.damageShake = Math.max(0, d.damageShake - dt * 1.4);

      if (d.isBroken) {
        const targetBrokenRot = d.brokenSwingDir * Math.PI * 0.72;
        const force = (targetBrokenRot - d.pivot.rotation.y) * 38;
        d.swingVel = (d.swingVel + force * dt) * Math.exp(-5.5 * dt);
        d.pivot.rotation.y += d.swingVel * dt;
        d.pivot.rotation.z = THREE.MathUtils.damp(d.pivot.rotation.z, 0.085 * d.brokenSwingDir, 9, dt);
      } else {
        const shakeOffset = d.damageShake > 0 ? Math.sin(tSec * 65) * 0.055 * d.damageShake : 0;
        const targetRot = (d.isOpen ? Math.PI * 0.52 : 0) + shakeOffset;
        d.pivot.rotation.y = THREE.MathUtils.damp(d.pivot.rotation.y, targetRot, 12, dt);
        d.pivot.rotation.z = THREE.MathUtils.damp(d.pivot.rotation.z, 0, 12, dt);
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        this.hudDirty = true;
      }
    }

    const isCoop = this.isCoopActive();
    const isCoopPaused = isCoop && Boolean(this.coopState.pausedBy);
    const simActive = isCoop
      ? (this.screen === 'playing' || this.screen === 'shop' || this.screen === 'npc') && !isCoopPaused
      : this.screen === 'playing' && !this.devPanelOpen;

    if (simActive) {
      this.pausedNetSyncAccum = 0;
      this.stepPlaying(dt, tSec);
      this.radarTick = (this.radarTick + 1) % 3;
      if (this.radarTick === 0 && this.screen === 'playing') this.drawRadar();
    } else if (isCoopPaused) {
      this.updateRemotePlayers(dt, tSec);
      this.pausedNetSyncAccum += dt;
      if (this.pausedNetSyncAccum >= 0.75) {
        this.pausedNetSyncAccum = 0;
        this.sendLocalNetState(false);
        if (this.isCoopHost()) {
          this.sendWorldSnapshot();
        }
      }
    }

    if (this.renderer.shadowMap.enabled && simActive) {
      this.shadowTick = (this.shadowTick + 1) % 3;
      if (this.shadowTick === 0) this.renderer.shadowMap.needsUpdate = true;
    }

    this.renderer.render(this.scene, this.camera);
    if (simActive) {
      this.updateFloatingDamage(dt);
    }

    this.hudSyncAccum += dt;
    if (this.hudDirty || this.hudSyncAccum >= 0.11) {
      this.hudSyncAccum = 0;
      this.hudDirty = false;
      this.emitHud();
    }
  };

  private stepPlaying(dt: number, elapsed: number): void {
    const admin = this.canUseDevTools();
    const zeroCd = this.hasZeroCooldowns();
    const infAmmo = this.hasInfiniteAmmo();
    const devGod = this.hasGodMode();
    const devFlight = this.hasFlight();
    const devNoclip = admin && this.devNoclip;
    const devSpdMult = this.getEffectiveSpeedMult();
    if (this.coopFreezeTimer > 0) {
      this.coopFreezeTimer = Math.max(0, this.coopFreezeTimer - dt);
    }
    const timeFrozen =
      (admin && this.devFreezeZombies) ||
      this.coopAdminFreeze ||
      this.coopFreezeTimer > 0 ||
      (this.isCoopClient() && this.clientTimeFrozen) ||
      (this.abilityActiveId === 'freeze' && this.abilityActiveTimer > 0);
    const allowLocalControl = this.screen === 'playing' && !this.devPanelOpen;

    if (devGod) {
      this.hp = this.maxHp;
      this.localDowned = false;
      this.damageFlash = 0;
    }
    if (zeroCd) {
      this.meleeCd = 0;
      this.abilityCooldownTimer = 0;
      this.empCharge = this.empMax;
      this.mysteryCooldownWave = 0;
      if (this.isReloading) {
        this.reloadTimer = 0;
      }
    }
    if (infAmmo) {
      const ws = this.getWeaponStats(this.currentWeapon);
      this.weaponAmmo[this.currentWeapon] = ws.magSize;
      this.weaponReserve[this.currentWeapon] = ws.maxReserve;
    }

    // Timers & regen
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.camoFireImpulse > 0) this.camoFireImpulse = Math.max(0, this.camoFireImpulse - dt * 3.2);
    if (this.outOfAmmoToastCd > 0) this.outOfAmmoToastCd = Math.max(0, this.outOfAmmoToastCd - dt);
    if (this.meleeCd > 0) this.meleeCd = Math.max(0, this.meleeCd - dt);
    if (this.abilityActiveTimer > 0) {
      this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - dt);
      if (this.abilityActiveTimer === 0) this.abilityActiveId = null;
    }
    if (this.abilityCooldownTimer > 0) this.abilityCooldownTimer = Math.max(0, this.abilityCooldownTimer - dt);
    if (this.rapidFireTimer > 0) this.rapidFireTimer = Math.max(0, this.rapidFireTimer - dt);
    if (this.instaKillTimer > 0) this.instaKillTimer = Math.max(0, this.instaKillTimer - dt);
    if (this.doubleCreditsTimer > 0) this.doubleCreditsTimer = Math.max(0, this.doubleCreditsTimer - dt);
    if (
      !this.isCoopClient() &&
      this.bounty &&
      this.bounty.kind === 'blitz' &&
      !this.bounty.completed &&
      !this.bounty.failed &&
      !timeFrozen
    ) {
      this.bounty.timeLeftSec = Math.max(0, (this.bounty.timeLeftSec ?? 0) - dt);
      if (this.bounty.timeLeftSec <= 0) {
        this.bounty.failed = true;
      }
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }
    if (this.comboDisplayTimer > 0) {
      this.comboDisplayTimer = Math.max(0, this.comboDisplayTimer - dt);
    }
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) {
        this.comboCredits = 0;
        this.comboScore = 0;
        this.comboKills = 0;
      }
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleFlashGroup.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Passive Bio-Regen
    if (!this.localDowned && this.bioPerks.regen > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.bioPerks.regen * 1.5 * dt);
    }

    if (this.revivedByProgress) {
      this.revivedByProgress.ttl -= dt;
      if (this.revivedByProgress.ttl <= 0) this.revivedByProgress = null;
    }

    // Atmospheric thunder on Map 1
    if (this.mapStage === 1) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 22 + Math.random() * 24;
        this.sfx.playThunder();
      }
    }

    // Reloading
    if (this.isReloading && !this.localDowned) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const stats = this.getWeaponStats(this.currentWeapon);
        const need = stats.magSize - this.weaponAmmo[this.currentWeapon];
        const take = Math.min(need, this.weaponReserve[this.currentWeapon]);
        this.weaponAmmo[this.currentWeapon] += take;
        this.weaponReserve[this.currentWeapon] -= take;
      }
    }

    // Player movement & jumping (frozen while in Shop/NPC menu, crawl slowly when downed in Co-op)
    const armor = ARMOR_TIERS[this.armorId];
    const agilityMult = 1 + this.bioPerks.agility * 0.07;
    const superSpeed = this.abilityActiveId === 'speed' && this.abilityActiveTimer > 0;
    const stickMag = allowLocalControl ? Math.hypot(this.mobileMoveX, this.mobileMoveY) : 0;
    const keyMoving =
      allowLocalControl &&
      (this.keys.has('KeyW') || this.keys.has('KeyS') || this.keys.has('KeyA') || this.keys.has('KeyD'));
    const moving = keyMoving || stickMag > 0.08;
    const stickSprint = this.mobileMoveY > 0.78 && stickMag > 0.82;
    const canSprintByStamina = superSpeed || devSpdMult > 1 || zeroCd || (!this.staminaExhausted && this.stamina > 0.5);
    const wantsSprint =
      allowLocalControl &&
      !this.localDowned &&
      (this.keys.has('ShiftLeft') || stickSprint) &&
      moving &&
      !this.isAds &&
      canSprintByStamina;

    if (devSpdMult > 1 || zeroCd) {
      this.stamina = 100;
      this.staminaExhausted = false;
    } else if (wantsSprint && !superSpeed) {
      const drain = 26 * armor.staminaDrainMult * Math.max(0.25, 1 - this.bioPerks.stamina * 0.14);
      this.stamina = Math.max(0, this.stamina - drain * dt);
      if (this.stamina <= 0.5) {
        this.stamina = 0;
        this.staminaExhausted = true;
      }
    } else {
      const rec = 20 * (1 + this.bioPerks.stamina * 0.25);
      this.stamina = Math.min(100, this.stamina + rec * dt);
      if (this.staminaExhausted && this.stamina >= 18) {
        this.staminaExhausted = false;
      }
    }

    const baseSpeed = this.localDowned
      ? 1.15
      : (wantsSprint ? 10.6 : this.isAds ? 4.4 : 7.0) * armor.speedMult * agilityMult * (superSpeed ? 1.55 : 1) * devSpdMult;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    let mx = 0;
    let mz = 0;
    if (allowLocalControl) {
      if (this.keys.has('KeyW')) {
        mx += fwdX;
        mz += fwdZ;
      }
      if (this.keys.has('KeyS')) {
        mx -= fwdX;
        mz -= fwdZ;
      }
      if (this.keys.has('KeyD')) {
        mx += rightX;
        mz += rightZ;
      }
      if (this.keys.has('KeyA')) {
        mx -= rightX;
        mz -= rightZ;
      }
      if (stickMag > 0.08) {
        mx += fwdX * this.mobileMoveY + rightX * this.mobileMoveX;
        mz += fwdZ * this.mobileMoveY + rightZ * this.mobileMoveX;
      }
    }
    const mLen = Math.hypot(mx, mz);
    if (mLen > 0) {
      const speedScale = keyMoving ? 1 : Math.min(1, stickMag);
      this.playerPivot.position.x += (mx / mLen) * baseSpeed * speedScale * dt;
      this.playerPivot.position.z += (mz / mLen) * baseSpeed * speedScale * dt;
      if (devNoclip || (devFlight && this.playerPivot.position.y > 4.2)) {
        this.playerPivot.position.x = THREE.MathUtils.clamp(this.playerPivot.position.x, -120, 120);
        this.playerPivot.position.z = THREE.MathUtils.clamp(this.playerPivot.position.z, -120, 120);
      } else {
        this.resolveCollision(this.playerPivot.position, 0.55);
      }
      if (!this.localDowned) {
        this.stepAccum += dt * (wantsSprint ? 1.5 : 1) * speedScale;
        if (this.stepAccum >= 0.44 && this.onGround) {
          this.stepAccum = 0;
          this.sfx.playFootstep(wantsSprint);
        }
      }
    }

    if (devFlight && !this.localDowned) {
      const flyUp = allowLocalControl && (this.keys.has('Space') || this.mobileFlyDir > 0);
      const flyDown =
        allowLocalControl &&
        (this.keys.has('ControlLeft') ||
          this.keys.has('ControlRight') ||
          this.keys.has('KeyQ') ||
          this.mobileFlyDir < 0);
      const vSpd = 12 * Math.max(1, devSpdMult * 0.65);
      if (flyUp && !flyDown) {
        this.velY = vSpd;
      } else if (flyDown && !flyUp) {
        this.velY = -vSpd;
      } else {
        this.velY = THREE.MathUtils.damp(this.velY, 0, 14, dt);
      }
      this.playerPivot.position.y = THREE.MathUtils.clamp(this.playerPivot.position.y + this.velY * dt, 0, 75);
      this.onGround = this.playerPivot.position.y <= 0.02;
      if (this.onGround && this.velY < 0) {
        this.playerPivot.position.y = 0;
        this.velY = 0;
      }
      this.wasOnGround = this.onGround;
    } else {
      if (allowLocalControl && !this.localDowned && this.keys.has('Space') && this.onGround) {
        this.velY = 7.4;
        this.onGround = false;
      }
      this.velY -= 20 * dt;
      this.playerPivot.position.y += this.velY * dt;
      if (this.playerPivot.position.y <= 0) {
        if (!this.wasOnGround && this.velY < -3.5) {
          this.landingDip = Math.min(0.11, Math.abs(this.velY) * 0.011);
        }
        this.playerPivot.position.y = 0;
        this.velY = 0;
        this.onGround = true;
      }
      this.wasOnGround = this.onGround;
    }

    // Smooth camera shake decay + landing dip + orientation, 3rd-person SWAT over-shoulder camera, & ADS FOV
    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 9.5, dt);
    this.landingDip = THREE.MathUtils.damp(this.landingDip, 0, 13, dt);
    const shakeX = this.cameraShake > 0.003 ? (Math.random() - 0.5) * this.cameraShake * 0.065 : 0;
    const shakeY = this.cameraShake > 0.003 ? (Math.random() - 0.5) * this.cameraShake * 0.065 : 0;
    const shakeRoll = this.cameraShake > 0.003 ? (Math.random() - 0.5) * this.cameraShake * 0.045 : 0;

    this.playerPivot.rotation.y = this.yaw;
    if (this.inspectAnim > 0 && (this.isAds || this.isReloading || this.localDowned)) {
      this.inspectAnim = 0;
    }
    const showLocalSwat = (this.thirdPerson && this.inspectAnim <= 0) || this.localDowned;
    this.weaponHolder.visible = !showLocalSwat;
    this.localSwatRig.group.visible = showLocalSwat;

    if (showLocalSwat) {
      const shX = this.localDowned ? 0 : this.isAds ? 0.46 : 0.5;
      const shY = this.localDowned ? 1.55 : this.isAds ? 1.8 : 1.98;
      const shZ = this.isAds && !this.localDowned ? 1.45 : 2.65;
      const camAnchorWorld = this.tmpV4.set(
        this.playerPivot.position.x,
        this.playerPivot.position.y + 1.55,
        this.playerPivot.position.z
      );
      const worldDir = this.tmpV5
        .set(shX, shY - 1.55, shZ)
        .applyAxisAngle(this.tmpUnitUp, this.yaw);
      const desiredDist = worldDir.length();
      worldDir.divideScalar(Math.max(0.001, desiredDist));
      let safeDist = desiredDist;
      const obsList = this.world.stageObstacles[this.mapStage];
      for (let i = 0; i < obsList.length; i++) {
        const ob = obsList[i];
        if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) continue;
        const d = this.rayIntersectsBox(camAnchorWorld, worldDir, ob, desiredDist);
        if (d !== null && d < safeDist) safeDist = Math.max(0.45, d - 0.25);
      }
      const scaleDist = safeDist / Math.max(0.01, desiredDist);
      this.camera.position.set(
        shX * scaleDist + shakeX,
        1.55 + (shY - 1.55) * scaleDist - this.landingDip + shakeY,
        shZ * scaleDist
      );
      this.camera.rotation.set(this.pitch + shakeY * 0.35, 0, shakeRoll);

      // Update local SWAT Police operator mesh
      const desiredCamo = this.weaponCamos[this.currentWeapon] ?? 'default';
      if (this.localSwatWeapon !== this.currentWeapon || this.localSwatCamo !== desiredCamo) {
        this.localSwatWeapon = this.currentWeapon;
        this.localSwatCamo = desiredCamo;
        this.setSwatRigWeapon(this.localSwatRig, this.currentWeapon, desiredCamo);
      }
      this.swatWeaponRigs.get(this.localSwatRig)?.updateCamo?.(elapsed, this.camoFireImpulse);
      if (this.localSwatFlashTimer > 0) {
        this.localSwatFlashTimer -= dt;
        if (this.localSwatFlashTimer <= 0) this.localSwatRig.muzzleFlash.visible = false;
      }
      this.localSwatRig.group.position.copy(this.playerPivot.position);
      this.localSwatRig.group.rotation.y = this.yaw + Math.PI;
      this.localSwatRig.bodyGroup.rotation.x = this.localDowned ? -Math.PI / 2 : 0;
      this.localSwatRig.bodyGroup.position.y = this.localDowned ? 0.22 : 0;
      this.localSwatRig.beacon.visible = this.localDowned;
      this.localSwatRig.vestMesh.visible = this.armorId !== 'tier0';
      this.localSwatRig.upperBody.rotation.x = this.localDowned ? 0 : -this.pitch;
      this.localSwatRig.weaponAnchor.rotation.x = this.isReloading ? 0.45 : 0;
      this.syncLocalSwatNameplate();
      this.localSwatRig.nameSprite.position.y = this.localDowned
        ? 1.48
        : 2.38;
      animateSwatNameplate(this.localSwatRig, elapsed, this.localDowned);
      if (mLen > 0 && !this.localDowned) {
        this.localSwatWalkPhase += dt * (wantsSprint ? 13 : 9);
        this.localSwatRig.leftLeg.rotation.x = Math.sin(this.localSwatWalkPhase) * 0.62;
        this.localSwatRig.rightLeg.rotation.x = -Math.sin(this.localSwatWalkPhase) * 0.62;
      } else {
        this.localSwatRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.localSwatRig.leftLeg.rotation.x, 0, 10, dt);
        this.localSwatRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.localSwatRig.rightLeg.rotation.x, 0, 10, dt);
      }
    } else {
      this.camera.position.set(shakeX, 1.72 - this.landingDip + shakeY, 0);
      this.camera.rotation.set(this.pitch + shakeY * 0.35, 0, shakeRoll);
    }
    const targetFov = this.isAds ? WEAPONS[this.currentWeapon].adsFov : wantsSprint ? 78 : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    // Rich procedural weapon animations: figure-8 walk bob, sprint tilt, mouse sway, draw arc, 3-stage reload, melee bash, grenade dip, recoil & ARC-9 Railgun mechanics
    const isFiring = allowLocalControl && (this.mouseDown || this.fFireDown || this.mobileFireDown);
    this.recoilOffset = Math.max(0, this.recoilOffset - dt * 0.58);
    if (!isFiring) this.sustainedRecoil = Math.max(0, this.sustainedRecoil - dt * 2.4);
    this.equipAnim = Math.max(0, this.equipAnim - dt * 3.4);
    this.meleeAnim = Math.max(0, this.meleeAnim - dt * 3.6);
    this.throwAnim = Math.max(0, this.throwAnim - dt * 3.2);
    if (this.inspectAnim > 0) {
      this.inspectAnim = Math.max(0, this.inspectAnim - dt / 2.6);
    }
    this.weaponSwayX = THREE.MathUtils.damp(this.weaponSwayX, 0, 11, dt);
    this.weaponSwayY = THREE.MathUtils.damp(this.weaponSwayY, 0, 11, dt);

    const adsOff = this.weaponRig?.adsOffset;
    const adsSightX = adsOff ? adsOff.x : 0;
    const adsSightY = adsOff ? adsOff.y : -0.09;
    const adsSightZ = adsOff ? adsOff.z : -0.24;
    const chargeShake =
      this.currentWeapon === 'railgun' && this.railgunCharge > 0.05
        ? this.railgunCharge * (this.isAds ? 0.0018 : 0.0055)
        : 0;
    const bobRate = wantsSprint ? 13.5 : 9.5;
    const bobAmp = mLen > 0 && this.onGround ? (this.isAds ? 0.0016 : wantsSprint ? 0.022 : 0.012) : 0;
    const bobX = Math.cos(elapsed * bobRate * 0.5) * bobAmp * 1.1;
    const bobY = Math.abs(Math.sin(elapsed * bobRate * 0.5)) * bobAmp - bobAmp * 0.5;
    const idleBreath = Math.sin(elapsed * 2.2) * (this.isAds ? 0.00045 : 0.003);
    const swayMult = this.isAds ? 0.2 : 1.0;

    // 3-stage tactical reload curve (dip/cant -> mag seat bump -> rack kick)
    let rldOffY = 0;
    let rldRotX = 0;
    let rldRotZ = 0;
    if (this.isReloading) {
      const p = 1 - this.reloadTimer / Math.max(0.01, this.reloadTotal);
      if (p < 0.25) {
        const k = p / 0.25;
        rldOffY = -0.11 * k;
        rldRotX = -0.45 * k;
        rldRotZ = 0.38 * k;
      } else if (p < 0.72) {
        const seatPulse = Math.sin(((p - 0.25) / 0.47) * Math.PI * 2) * 0.025;
        rldOffY = -0.11 + seatPulse;
        rldRotX = -0.45 + seatPulse * 2.2;
        rldRotZ = 0.42;
      } else {
        const k = 1 - (p - 0.72) / 0.28;
        const rackKick = Math.sin(((p - 0.72) / 0.28) * Math.PI) * 0.08;
        rldOffY = -0.11 * k + rackKick * 0.25;
        rldRotX = -0.45 * k + rackKick;
        rldRotZ = 0.38 * k;
      }
    }

    // Melee bash cross-body swing arc
    const mSin = Math.sin(this.meleeAnim * Math.PI);
    const meleeOffX = -mSin * 0.28;
    const meleeOffZ = -mSin * 0.22;
    const meleeRotY = mSin * 0.85;
    const meleeRotZ = mSin * 0.45;

    // Weapon draw arc & grenade toss dip
    const eqSmooth = this.equipAnim * this.equipAnim;
    const throwDip = Math.sin(this.throwAnim * Math.PI) * 0.14;
    const sprintTilt = wantsSprint && !this.isReloading && this.meleeAnim <= 0 && this.inspectAnim <= 0 ? 1 : 0;

    // 3D Weapon Inspect showcase curve (lifts weapon center-screen, rotates to show both profiles & top sight)
    let inspLift = 0;
    let inspRotX = 0;
    let inspRotY = 0;
    let inspRotZ = 0;
    if (this.inspectAnim > 0 && !this.isReloading && !this.isAds && this.meleeAnim <= 0) {
      const p = 1 - this.inspectAnim;
      const ss = (t: number) => {
        const c = THREE.MathUtils.clamp(t, 0, 1);
        return c * c * (3 - 2 * c);
      };
      inspLift = p < 0.16 ? ss(p / 0.16) : p > 0.84 ? ss((1 - p) / 0.16) : 1;
      // Smoothly sweep from left-side showcase (+0.92 rad) to right-side showcase (-0.98 rad)
      const sweep = p < 0.45 ? ss(p / 0.45) : 1 - 2 * ss((p - 0.45) / 0.38);
      const sideBlend = p > 0.83 ? ss((1 - p) / 0.17) : 1;
      inspRotY = (p < 0.45 ? sweep * 0.92 : sweep * 0.96) * sideBlend;
      inspRotZ = (p < 0.45 ? -sweep * 0.36 : -sweep * 0.42) * sideBlend;
      inspRotX = (0.18 + Math.sin(p * Math.PI * 2) * 0.1) * inspLift;
    }

    const baseWX =
      (this.isAds ? adsSightX : 0.24) +
      bobX +
      this.weaponSwayX * swayMult +
      meleeOffX +
      sprintTilt * -0.05 +
      (Math.random() - 0.5) * chargeShake;
    const baseWY =
      (this.isAds ? adsSightY : -0.22) +
      bobY +
      idleBreath +
      this.weaponSwayY * swayMult -
      this.landingDip * (this.isAds ? 0.18 : 0.45) -
      eqSmooth * 0.24 -
      throwDip +
      rldOffY -
      sprintTilt * 0.03 +
      (Math.random() - 0.5) * chargeShake;
    const baseWZ = (this.isAds ? adsSightZ : -0.42) + this.recoilOffset * (this.isAds ? 0.75 : 1.0) + meleeOffZ;

    const targetWX = THREE.MathUtils.lerp(baseWX, 0.02, inspLift);
    const targetWY = THREE.MathUtils.lerp(baseWY, -0.07 + idleBreath, inspLift);
    const targetWZ = THREE.MathUtils.lerp(baseWZ, -0.34, inspLift);
    const posDamp = inspLift > 0.01 ? 10 : 22;

    this.weaponHolder.position.x = THREE.MathUtils.damp(this.weaponHolder.position.x, targetWX, posDamp, dt);
    this.weaponHolder.position.y = THREE.MathUtils.damp(this.weaponHolder.position.y, targetWY, posDamp, dt);
    this.weaponHolder.position.z = THREE.MathUtils.damp(this.weaponHolder.position.z, targetWZ, inspLift > 0.01 ? 10 : 24, dt);

    const targetRotX =
      (this.isReloading ? rldRotX : this.recoilOffset * (this.isAds ? 0.72 : 1.55)) -
      eqSmooth * 0.65 -
      throwDip * 2.2 -
      sprintTilt * 0.16 +
      inspRotX;
    const targetRotY = meleeRotY + sprintTilt * 0.38 - this.weaponSwayX * (this.isAds ? 0.35 : 2.2) + inspRotY;
    const targetRotZ = rldRotZ + meleeRotZ - eqSmooth * 0.32 + sprintTilt * 0.22 - this.weaponSwayX * (this.isAds ? 0.25 : 1.6) + inspRotZ;
    const rotDamp = inspLift > 0.01 ? 9 : 20;
    this.weaponHolder.rotation.x = THREE.MathUtils.damp(this.weaponHolder.rotation.x, targetRotX, rotDamp, dt);
    this.weaponHolder.rotation.y = THREE.MathUtils.damp(this.weaponHolder.rotation.y, targetRotY, rotDamp, dt);
    this.weaponHolder.rotation.z = THREE.MathUtils.damp(this.weaponHolder.rotation.z, targetRotZ, rotDamp, dt);

    if (this.weaponRig?.warheadMesh) {
      this.weaponRig.warheadMesh.visible = this.weaponAmmo.rpg > 0 && !this.isReloading;
    }
    this.weaponRig?.updateCamo?.(elapsed, this.camoFireImpulse);

    // Shooting & Railgun hold-to-charge (only when on active playing HUD)
    if (allowLocalControl && this.currentWeapon === 'railgun' && !this.deployPreview) {
      const stats = this.getWeaponStats('railgun');
      if (isFiring && !this.isReloading && this.fireCooldown <= 0 && this.weaponAmmo.railgun > 0) {
        this.wasChargingRail = true;
        this.railgunCharge = zeroCd ? 1 : Math.min(1, this.railgunCharge + dt / stats.chargeTime);
      } else if (isFiring && !this.isReloading && this.fireCooldown <= 0 && this.weaponAmmo.railgun <= 0) {
        if (this.weaponReserve.railgun > 0) this.startReload();
        else this.notifyOutOfAmmo('railgun');
      } else if (this.wasChargingRail) {
        const ch = this.railgunCharge;
        this.wasChargingRail = false;
        this.railgunCharge = 0;
        this.fireChargedRailgun(ch);
      }
      const rp = this.weaponRig?.railParts;
      if (rp) {
        const ch = this.railgunCharge;
        const overcharged = ch > 0.85;
        rp.topRail.position.y = THREE.MathUtils.lerp(rp.topRail.position.y, 0.042 + ch * 0.026, Math.min(1, dt * 18));
        rp.bottomRail.position.y = THREE.MathUtils.lerp(rp.bottomRail.position.y, -0.032 - ch * 0.026, Math.min(1, dt * 18));
        const beamMat = rp.coreBeam.material as THREE.MeshBasicMaterial;
        beamMat.color.setHex(overcharged ? 0xfef08a : ch > 0.3 ? 0x7dd3fc : 0x38bdf8);
        rp.coreBeam.scale.set(1 + ch * 0.85, 1 + ch * 0.85, 1);
        rp.coils.forEach((coil, idx) => {
          const mat = coil.material as THREE.MeshStandardMaterial;
          const active = ch >= idx * 0.23;
          mat.emissive.setHex(overcharged ? 0xfacc15 : 0x0ea5e9);
          mat.emissiveIntensity = active ? 1.2 + ch * 2.8 + Math.sin(elapsed * 14 + idx) * 0.35 : 0.25;
        });
        rp.muzzleRing.rotation.z += dt * (1.2 + ch * 18);
        (rp.muzzleRing.material as THREE.MeshBasicMaterial).color.setHex(overcharged ? 0xfacc15 : 0x38bdf8);
        rp.muzzleOrb.visible = ch > 0.04;
        if (rp.muzzleOrb.visible) {
          const orbScale = 0.15 + ch * 1.35 + Math.sin(elapsed * 26) * 0.08 * ch;
          rp.muzzleOrb.scale.setScalar(orbScale);
          (rp.muzzleOrb.material as THREE.MeshBasicMaterial).color.setHex(overcharged ? 0xfef08a : 0x7dd3fc);
        }
      }
    } else if (allowLocalControl && isFiring && !this.deployPreview) {
      this.attemptShoot();
    } else if (allowLocalControl && this.isMobile && this.autoFire && !this.deployPreview && !this.isReloading && this.currentWeapon !== 'railgun' && this.hasZombieInCrosshair()) {
      this.attemptShoot();
    }

    // Gentle aim-assist when shooting or ADS (toggleable on/off)
    if (allowLocalControl && this.aimAssist && (isFiring || this.isAds || (this.isMobile && this.autoFire)) && this.zombies.length > 0) {
      this.applyGentleAimAssist(dt);
    }

    // Update deployable placement ghost
    if (this.deployPreview && this.previewMesh) {
      const px = this.playerPivot.position.x + fwdX * 3.0;
      const pz = this.playerPivot.position.z + fwdZ * 3.0;
      this.previewMesh.position.set(px, 0.06, pz);
      this.previewValid = !this.isPointBlocked(px, pz, 0.7);
      this.previewMesh.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (m.color) m.color.setHex(this.previewValid ? 0x22c55e : 0xef4444);
        }
      });
    }

    // Wave spawning & World Simulation (Host-authoritative in Co-op, Guest interpolates + syncs)
    if (!this.isCoopClient()) {
      if (!timeFrozen) {
        if (this.spawnQueue.length > 0 && this.zombies.length < 48) {
          this.spawnTimer -= dt;
          if (this.spawnTimer <= 0) {
            this.spawnTimer = Math.max(0.28, 1.35 - this.wave * 0.045);
            const next = this.spawnQueue.shift();
            if (next) this.spawnZombie(next);
          }
        } else if (this.spawnQueue.length === 0 && this.zombies.length === 0) {
          this.waveDelayTimer += dt;
          if (this.waveDelayTimer >= 3.2) {
            this.waveDelayTimer = 0;
            this.advanceBounty('blitz_clear');
            this.advanceBounty('untouchable_clear');
            this.startWave(this.wave + 1);
          }
        }
      }
      this.flowUpdateAccum += dt;
      let flowGoalX = this.playerPivot.position.x;
      let flowGoalZ = this.playerPivot.position.z;
      if (this.localDowned && this.isCoopHost()) {
        let bestSq = Infinity;
        for (const rp of this.remotePlayers.values()) {
          if (rp.state.downed || rp.state.hp <= 0) continue;
          const dSq = rp.rig.group.position.distanceToSquared(this.playerPivot.position);
          if (dSq < bestSq) {
            bestSq = dSq;
            flowGoalX = rp.rig.group.position.x;
            flowGoalZ = rp.rig.group.position.z;
          }
        }
      }
      const fDx = flowGoalX - this.lastFlowX;
      const fDz = flowGoalZ - this.lastFlowZ;
      if (this.flowUpdateAccum >= 0.18 && (fDx * fDx + fDz * fDz > 0.56 || this.flowUpdateAccum > 1.0)) {
        this.flowUpdateAccum = 0;
        this.lastFlowX = flowGoalX;
        this.lastFlowZ = flowGoalZ;
        this.world.flowField.update(this.lastFlowX, this.lastFlowZ);
      }
      this.updateZombies(dt, timeFrozen);
      this.updateDeployables(dt, timeFrozen);
      this.updateNpc(dt, timeFrozen);
    } else {
      this.updateClientZombiesVisuals(dt, timeFrozen);
      this.updateClientDeployablesVisuals(dt);
    }
    this.updateDyingZombies(dt);

    this.updateRemotePlayers(dt, elapsed);
    this.updateTeammateRevive(dt);
    this.updateProjectiles(dt, timeFrozen);
    this.updatePickups(dt, elapsed);
    this.updateFx(dt);

    // Network State & World Snapshot Broadcasts
    if (this.isCoopActive()) {
      this.netStateAccum += dt;
      if (this.netStateAccum >= 0.065) {
        this.netStateAccum = 0;
        this.sendLocalNetState(mLen > 0);
      }
      if (this.isCoopHost()) {
        this.netSnapshotAccum += dt;
        if (this.netSnapshotAccum >= 0.10) {
          this.netSnapshotAccum = 0;
          this.sendWorldSnapshot();
        }
      }
    }
  }

  private updateRemotePlayers(dt: number, elapsed: number): void {
    const camPos = this.camera.getWorldPosition(this.tmpV3);
    for (const rp of this.remotePlayers.values()) {
      rp.rig.hpBarBg.lookAt(camPos);
      const prevX = rp.rig.group.position.x;
      const prevZ = rp.rig.group.position.z;
      rp.rig.group.position.lerp(rp.targetPos, Math.min(1, dt * 15));
      const moveD = Math.hypot(rp.rig.group.position.x - prevX, rp.rig.group.position.z - prevZ);

      const targetGroupYaw = rp.targetYaw + Math.PI;
      let diff = targetGroupYaw - rp.rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rp.rig.group.rotation.y += diff * Math.min(1, dt * 16);

      const downed = rp.state.downed;
      rp.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rp.rig.bodyGroup.rotation.x, downed ? -Math.PI / 2 : 0, 12, dt);
      rp.rig.bodyGroup.position.y = THREE.MathUtils.damp(rp.rig.bodyGroup.position.y, downed ? 0.22 : 0, 12, dt);
      rp.rig.beacon.visible = downed;
      rp.rig.hpBarBg.position.y = THREE.MathUtils.damp(
        rp.rig.hpBarBg.position.y,
        downed ? 1.15 : rp.rig.isAdminModel ? 2.16 : 2.04,
        12,
        dt
      );
      rp.rig.nameSprite.position.y = THREE.MathUtils.damp(
        rp.rig.nameSprite.position.y,
        downed ? 1.48 : rp.rig.isAdminDev ? 2.38 : 2.28,
        12,
        dt
      );
      animateSwatNameplate(rp.rig, elapsed, downed);
      rp.rig.upperBody.rotation.x = downed ? 0 : THREE.MathUtils.damp(rp.rig.upperBody.rotation.x, -rp.targetPitch * 0.72, 16, dt);
      rp.rig.weaponAnchor.rotation.x = rp.state.reloading ? 0.45 : 0;

      if (!downed && (rp.state.walking || moveD > 0.01)) {
        rp.walkPhase += dt * 11;
        rp.rig.leftLeg.rotation.x = Math.sin(rp.walkPhase) * 0.62;
        rp.rig.rightLeg.rotation.x = -Math.sin(rp.walkPhase) * 0.62;
      } else {
        rp.rig.leftLeg.rotation.x = THREE.MathUtils.damp(rp.rig.leftLeg.rotation.x, 0, 10, dt);
        rp.rig.rightLeg.rotation.x = THREE.MathUtils.damp(rp.rig.rightLeg.rotation.x, 0, 10, dt);
      }

      if (rp.flashTimer > 0) {
        rp.flashTimer -= dt;
        if (rp.flashTimer <= 0) rp.rig.muzzleFlash.visible = false;
      }
      this.swatWeaponRigs.get(rp.rig)?.updateCamo?.(elapsed, rp.flashTimer > 0 ? 1 : 0);
    }
  }

  private updateTeammateRevive(dt: number): void {
    if (!this.isCoopActive() || this.localDowned) {
      this.reviveTargetId = null;
      this.reviveTargetName = null;
      this.reviveTargetProgress = 0;
      return;
    }
    const pPos = this.playerPivot.position;
    let nearest: RemotePlayerEntity | null = null;
    let bestD = 3.8;
    for (const rp of this.remotePlayers.values()) {
      if (!rp.state.downed) continue;
      const d = rp.rig.group.position.distanceTo(pPos);
      if (d < bestD) {
        bestD = d;
        nearest = rp;
      }
    }
    if (!nearest) {
      this.reviveTargetId = null;
      this.reviveTargetName = null;
      this.reviveTargetProgress = 0;
      return;
    }
    if (this.reviveTargetId !== nearest.id) {
      this.reviveTargetId = nearest.id;
      this.reviveTargetProgress = 0;
    }
    this.reviveTargetName = nearest.name;
    const holding = this.keys.has('KeyH') || this.mobileReviveDown;
    if (holding) {
      this.reviveTargetProgress = Math.min(1, this.reviveTargetProgress + dt * 0.48);
      this.reviveSendAccum += dt;
      const complete = this.reviveTargetProgress >= 1;
      if (complete || this.reviveSendAccum >= 0.08) {
        this.reviveSendAccum = 0;
        this.net.send({
          type: 'player:revive_tick',
          targetId: nearest.id,
          progress: this.reviveTargetProgress,
          complete,
        });
      }
      if (complete) {
        this.sfx.playPowerup();
        this.showToast(`Revived ${nearest.name}!`);
        this.reviveTargetProgress = 0;
        this.reviveTargetId = null;
      }
    } else {
      this.reviveTargetProgress = Math.max(0, this.reviveTargetProgress - dt * 1.4);
    }
  }

  private applyClientExplosionHitVisuals(center: THREE.Vector3, radius: number): void {
    const rSq = radius * radius;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      if (z.rig.group.position.distanceToSquared(center) > rSq) continue;
      z.hitFlash = Math.max(z.hitFlash, 0.14);
      z.flinchTimer = Math.max(z.flinchTimer, 0.24);
      for (let m = 0; m < z.rig.hitMaterials.length; m++) {
        z.rig.hitMaterials[m].emissive.setHex(0x991b1b);
      }
    }
  }

  private updateClientDeployablesVisuals(dt: number): void {
    for (let i = 0; i < this.turrets.length; i++) {
      const t = this.turrets[i];
      if (t.mapStage !== this.mapStage) {
        t.rig.group.visible = false;
        continue;
      }
      t.rig.group.visible = true;
      if (t.flashTimer > 0) {
        t.flashTimer -= dt;
        if (t.flashTimer <= 0) t.rig.muzzleFlash.visible = false;
      }
      let yawDiff = t.targetYaw - t.rig.head.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      t.rig.head.rotation.y += yawDiff * Math.min(1, dt * 18);
      (t.rig.statusLed.material as THREE.MeshBasicMaterial).color.setHex(t.overheated ? 0xef4444 : 0x22d3ee);
    }
    for (let i = 0; i < this.mines.length; i++) {
      const m = this.mines[i];
      m.mesh.visible = m.mapStage === this.mapStage;
    }
  }

  private updateClientZombiesVisuals(dt: number, timeFrozen = false): void {
    const camPos = this.camera.getWorldPosition(this.tmpV3);
    const nowMs = performance.now();
    for (const z of this.zombies) {
      const zPos = z.rig.group.position;
      z.rig.hpBarBg.lookAt(camPos);
      z.rig.hpBarBg.visible = z.hp < z.maxHp || z.isBoss;

      // Hit flash recovery (identical to host)
      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        const em = z.hitFlash > 0 ? 0x991b1b : 0x000000;
        for (let m = 0; m < z.rig.hitMaterials.length; m++) {
          z.rig.hitMaterials[m].emissive.setHex(em);
        }
      }

      // Burn ember particles on burning zombies
      if (z.burnTimer > 0) {
        z.burnTimer = Math.max(0, z.burnTimer - dt);
        z.burnFxCd -= dt;
        if (z.burnFxCd <= 0) {
          z.burnFxCd = 0.22;
          this.spawnParticles(this.tmpV6.set(zPos.x, zPos.y + 1.15, zPos.z), 0xf97316, 2);
        }
      }

      // Smoothly interpolate toward lastPos (latest snapshot pos) and knockVel.x (targetYaw)
      zPos.lerp(z.lastPos, Math.min(1, dt * 14));
      let diff = z.knockVel.x - z.rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      z.rig.group.rotation.y += diff * Math.min(1, dt * 12);

      // Freeze zombie gait/animations completely when Freeze All Zombies or Chrono Freeze is active
      if (timeFrozen) continue;

      if (z.flinchTimer > 0) z.flinchTimer = Math.max(0, z.flinchTimer - dt);
      if (z.attackAnim > 0) z.attackAnim = Math.max(0, z.attackAnim - dt * 2.8);

      // EMP electric stun jitter + sparks
      if (z.empStunTimer > 0) {
        z.empStunTimer = Math.max(0, z.empStunTimer - dt);
        z.rig.group.rotation.z = Math.sin(nowMs * 0.055 + z.id) * 0.14;
        z.rig.leftArm.rotation.x = -1.6 + Math.sin(nowMs * 0.07) * 0.35;
        z.rig.rightArm.rotation.x = -1.6 - Math.sin(nowMs * 0.07) * 0.35;
        if (Math.random() < dt * 5) {
          this.spawnParticles(this.tmpV6.set(zPos.x, zPos.y + 1.3, zPos.z), 0x38bdf8, 1);
        }
        continue;
      }

      // Class-specific gait, attack swipe, and hit-flinch recoil animations (matching host)
      const spd = z.slowTimer > 0 ? z.speed * 0.45 : z.speed;
      z.walkPhase += dt * spd * (z.typeKey === 'sprinter' ? 2.6 : 2.1);
      const stride = Math.sin(z.walkPhase);
      const swipe = Math.sin(z.attackAnim * Math.PI);
      const flinch = Math.sin((z.flinchTimer / 0.24) * Math.PI);

      z.rig.leftLeg.rotation.x = stride * (z.typeKey === 'sprinter' ? 0.9 : 0.68);
      z.rig.rightLeg.rotation.x = -stride * (z.typeKey === 'sprinter' ? 0.9 : 0.68);

      const baseArmPitch = z.typeKey === 'sprinter' ? -1.45 : -1.2;
      z.rig.leftArm.rotation.x = baseArmPitch + Math.sin(z.walkPhase * 0.85) * 0.28 - swipe * 0.95;
      z.rig.rightArm.rotation.x = baseArmPitch - Math.sin(z.walkPhase * 0.85) * 0.28 - swipe * 1.15;

      const forwardLean = z.typeKey === 'sprinter' ? 0.24 : z.typeKey === 'leaper' ? 0.18 : 0.06;
      const tankRoll = z.typeKey === 'tank' || z.isBoss ? Math.sin(z.walkPhase) * 0.08 : Math.sin(z.walkPhase) * 0.035;
      z.rig.group.rotation.x = forwardLean + swipe * 0.22 - flinch * 0.26;
      z.rig.group.rotation.z = tankRoll;
      z.rig.headMesh.rotation.x = -flinch * 0.45 + Math.sin(z.walkPhase * 0.5) * 0.08;
      z.rig.headMesh.rotation.z = Math.sin(z.walkPhase * 0.65) * 0.12;

      if (z.rig.glowSacs.length > 0) {
        if (z.typeKey === 'healer') {
          z.rig.glowSacs[0].rotation.y += dt * 2.4;
        } else if (z.typeKey === 'boss_necromancer') {
          for (let idx = 0; idx < z.rig.glowSacs.length; idx++) {
            const orb = z.rig.glowSacs[idx];
            const ang = z.walkPhase * 0.45 + (idx / 3) * Math.PI * 2;
            orb.position.set(Math.cos(ang) * 0.95, 1.85 + Math.sin(ang * 2) * 0.14, Math.sin(ang) * 0.95);
          }
        } else {
          const pulse = 1 + Math.sin(z.walkPhase * 1.4) * 0.14;
          for (let idx = 0; idx < z.rig.glowSacs.length; idx++) {
            z.rig.glowSacs[idx].scale.setScalar(pulse);
          }
        }
      }
    }
  }

  private hasZombieInCrosshair(): boolean {
    if (this.zombies.length === 0) return false;
    const camPos = this.camera.getWorldPosition(this.tmpV6);
    const fwd = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(this.camera.getWorldQuaternion(this.tmpQ)).normalize();
    const maxRange = this.getWeaponStats(this.currentWeapon).range;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const zPos = z.rig.group.position;
      const to = this.tmpV8.set(zPos.x - camPos.x, zPos.y + 1.25 * ZOMBIE_TYPES[z.typeKey].scale - camPos.y, zPos.z - camPos.z);
      const dist = to.length();
      if (dist > maxRange || dist < 0.8) continue;
      to.divideScalar(dist);
      const ang = Math.acos(THREE.MathUtils.clamp(fwd.dot(to), -1, 1));
      const cone = Math.min(0.14, (0.62 * ZOMBIE_TYPES[z.typeKey].scale) / dist + 0.025);
      if (ang < cone && this.hasLineOfSight(this.playerPivot.position, zPos)) {
        return true;
      }
    }
    return false;
  }

  private applyGentleAimAssist(dt: number): void {
    const camPos = this.camera.getWorldPosition(this.tmpV6);
    const fwd = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(this.camera.getWorldQuaternion(this.tmpQ)).normalize();
    let bestZ: ZombieEntity | null = null;
    let bestAngle = this.isMobile ? 0.16 : 0.11;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const zPos = z.rig.group.position;
      const to = this.tmpV8.set(zPos.x - camPos.x, zPos.y + 1.35 * ZOMBIE_TYPES[z.typeKey].scale - camPos.y, zPos.z - camPos.z);
      const dist = to.length();
      if (dist > 34 || dist < 1.2) continue;
      to.divideScalar(dist);
      const ang = Math.acos(THREE.MathUtils.clamp(fwd.dot(to), -1, 1));
      if (ang < bestAngle) {
        bestAngle = ang;
        bestZ = z;
      }
    }
    if (bestZ) {
      const dx = bestZ.rig.group.position.x - camPos.x;
      const dz = bestZ.rig.group.position.z - camPos.z;
      const targetCamYaw = Math.atan2(-dx, -dz);
      const curCamYaw = Math.atan2(-fwd.x, -fwd.z);
      let diff = targetCamYaw - curCamYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * (this.isMobile ? 5.6 : 3.8));
    }
  }

  private updateZombies(dt: number, timeFrozen: boolean): void {
    const pPos = this.playerPivot.position;
    const camPos = this.camera.getWorldPosition(this.tmpV3);
    const nowMs = performance.now();

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.hp <= 0) {
        this.zombies.splice(i, 1);
        continue;
      }

      const zPos = z.rig.group.position;

      // Billboarding HP bar
      z.rig.hpBarBg.lookAt(camPos);
      z.rig.hpBarBg.visible = z.hp < z.maxHp || z.isBoss;

      // Hit flash recovery
      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        const em = z.hitFlash > 0 ? 0x991b1b : 0x000000;
        for (let m = 0; m < z.rig.hitMaterials.length; m++) {
          z.rig.hitMaterials[m].emissive.setHex(em);
        }
      }

      // Elemental burn DoT + rising fire embers
      if (z.burnTimer > 0) {
        z.burnTimer -= dt;
        z.burnTick -= dt;
        z.burnFxCd -= dt;
        if (z.burnFxCd <= 0) {
          z.burnFxCd = 0.22;
          this.spawnParticles(this.tmpV6.set(zPos.x, zPos.y + 1.15, zPos.z), 0xf97316, 2);
        }
        if (z.burnTick <= 0) {
          z.burnTick = 0.55;
          const burnDmg = Math.round(16 + this.wave * 4.5);
          this.damageZombie(z, burnDmg, false, false, this.tmpV6.set(zPos.x, zPos.y + 1.4, zPos.z), false);
          if (z.hp <= 0) continue;
        }
      }

      if (timeFrozen) continue;

      if (z.slowTimer > 0) z.slowTimer -= dt;
      if (z.flinchTimer > 0) z.flinchTimer = Math.max(0, z.flinchTimer - dt);
      if (z.attackAnim > 0) z.attackAnim = Math.max(0, z.attackAnim - dt * 2.8);

      if (z.empStunTimer > 0) {
        z.empStunTimer -= dt;
        // Electric stun jitter animation
        z.rig.group.rotation.z = Math.sin(nowMs * 0.055 + z.id) * 0.14;
        z.rig.leftArm.rotation.x = -1.6 + Math.sin(nowMs * 0.07) * 0.35;
        z.rig.rightArm.rotation.x = -1.6 - Math.sin(nowMs * 0.07) * 0.35;
        if (Math.random() < dt * 5) {
          this.spawnParticles(this.tmpV6.set(zPos.x, zPos.y + 1.3, zPos.z), 0x38bdf8, 1);
        }
        continue;
      }

      // Knockback velocity decay
      if (z.knockVel.lengthSq() > 0.05) {
        zPos.x += z.knockVel.x * dt;
        zPos.z += z.knockVel.z * dt;
        z.knockVel.multiplyScalar(Math.max(0, 1 - dt * 7));
        this.resolveCollision(zPos, 0.55 * ZOMBIE_TYPES[z.typeKey].scale);
      }

      // 3D Parabolic jump arc for Leapers & Boss Shockwave Slam
      if (z.leapDur > 0) {
        z.leapTime += dt;
        const t = Math.min(1, z.leapTime / z.leapDur);
        zPos.y = Math.sin(t * Math.PI) * (z.isBoss ? 1.85 : 2.3);
        if (t >= 1) {
          zPos.y = 0;
          z.leapDur = 0;
          z.leapTime = 0;
        }
      } else {
        zPos.y = 0;
      }

      // Target nearest alive SWAT player (Host, remote SWAT teammates, or AI Squad Mate)
      let targetX = pPos.x;
      let targetZ = pPos.z;
      let targetVec: THREE.Vector3 = pPos;
      let targetingNpc = false;
      let targetRemoteId: string | null = null;
      let distPlayer = this.localDowned ? 9999 : Math.hypot(pPos.x - zPos.x, pPos.z - zPos.z);

      if (this.isCoopHost()) {
        for (const rp of this.remotePlayers.values()) {
          if (rp.state.downed || rp.state.hp <= 0) continue;
          const dR = Math.hypot(rp.rig.group.position.x - zPos.x, rp.rig.group.position.z - zPos.z);
          if (dR < distPlayer) {
            distPlayer = dR;
            targetX = rp.rig.group.position.x;
            targetZ = rp.rig.group.position.z;
            targetVec = rp.rig.group.position;
            targetRemoteId = rp.id;
          }
        }
      }

      if (this.npc.unlocked && !this.npc.downed) {
        const dNpc = Math.hypot(this.npcRig.group.position.x - zPos.x, this.npcRig.group.position.z - zPos.z);
        if (dNpc < distPlayer * 0.78 && (dNpc < 6 || this.hasLineOfSight(zPos, this.npcRig.group.position))) {
          targetX = this.npcRig.group.position.x;
          targetZ = this.npcRig.group.position.z;
          targetVec = this.npcRig.group.position;
          targetingNpc = true;
          targetRemoteId = null;
        }
      }

      const dx = targetX - zPos.x;
      const dz = targetZ - zPos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const hasLOS = dist < 24 && this.hasLineOfSight(zPos, targetVec);

      // Doorway-aware Flow-Field Pathfinding: ALWAYS follow flow field when walls/houses separate zombie & player!
      let moveX = dx / dist;
      let moveZ = dz / dist;
      let usingFlowField = false;
      const targetIsFlowGoal =
        !targetingNpc &&
        (!targetRemoteId ||
          (this.localDowned && Math.hypot(targetX - this.lastFlowX, targetZ - this.lastFlowZ) < 2.2));
      if (targetIsFlowGoal && (!hasLOS || dist > 2.4)) {
        if (this.world.flowField.sample(zPos.x, zPos.z, this.flowScratch)) {
          moveX = this.flowScratch.x;
          moveZ = this.flowScratch.z;
          usingFlowField = true;
        }
      }

      if (z.flankTimer > 0) {
        z.flankTimer -= dt;
        moveX = z.flankDir.x;
        moveZ = z.flankDir.y;
      }

      const slowFactor = z.slowTimer > 0 ? (z.isBoss ? 0.75 : 0.55) : 1.0;
      const spd = z.speed * slowFactor;
      const stopDist = z.typeKey === 'spitter' && hasLOS ? 11.5 : 1.45 * ZOMBIE_TYPES[z.typeKey].scale;
      let bashingDoor = false;

      if (dist > stopDist || !hasLOS) {
        zPos.x += moveX * spd * dt;
        zPos.z += moveZ * spd * dt;
        const hitDoor = this.resolveCollision(zPos, 0.52 * ZOMBIE_TYPES[z.typeKey].scale);

        // Door bashing by zombies (door shudders on each hit, swings violently open when broken!)
        if (hitDoor && !hitDoor.isOpen && !hitDoor.isBroken) {
          bashingDoor = true;
          z.stuckTimer = 0; // never flank away while bashing down a doorway!
          z.flankTimer = 0;
          z.attackCd -= dt;
          if (z.attackCd <= 0) {
            z.attackCd = 0.85;
            z.attackAnim = 1.0;
            hitDoor.hp -= z.damage * 1.4;
            hitDoor.damageShake = 0.28;
            this.spawnParticles(this.tmpV6.set(hitDoor.cx, 1.5, hitDoor.cz), 0x92400e, 7);
            this.sfx.playMelee();
            if (hitDoor.hp <= 0) {
              hitDoor.hp = 0;
              hitDoor.isBroken = true;
              hitDoor.isOpen = true;
              hitDoor.panel.visible = true;
              // Swing door away from the side the zombie pushed from!
              if (hitDoor.isNS) {
                hitDoor.brokenSwingDir = zPos.z < hitDoor.cz ? -1 : 1;
              } else {
                hitDoor.brokenSwingDir = zPos.x < hitDoor.cx ? 1 : -1;
              }
              hitDoor.swingVel = hitDoor.brokenSwingDir * 13.5;
              hitDoor.panelMat.color.multiplyScalar(0.62);
              this.spawnParticles(this.tmpV6.set(hitDoor.cx, 1.5, hitDoor.cz), 0x78350f, 16);
              this.spawnParticles(this.tmpV6.set(hitDoor.cx, 1.5, hitDoor.cz), 0xfef08a, 6);
              this.sfx.playExplosion(0.5);
              this.addCameraShake(0.18);
              this.showToast(`${hitDoor.name} Door Breached!`);
            }
          }
        }

        // Stuck detection -> short flank around corner (never overrides door bashing)
        if (!bashingDoor) {
          z.stuckTimer += dt;
          if (z.stuckTimer >= 0.7) {
            if (zPos.distanceToSquared(z.lastPos) < 0.0484) {
              const sign = Math.random() < 0.5 ? 1 : -1;
              z.flankDir.set(-moveZ * sign, moveX * sign);
              z.flankTimer = 0.55;
            }
            z.lastPos.copy(zPos);
            z.stuckTimer = 0;
          }
        }
      }

      // Smoothly face movement direction when pathing around houses, or face player directly in sight
      const desiredYaw = usingFlowField && !hasLOS ? Math.atan2(moveX, moveZ) : Math.atan2(dx, dz);
      let yawDiff = desiredYaw - z.rig.group.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      z.rig.group.rotation.y += yawDiff * Math.min(1, dt * 11);

      // Rich class-specific gait, attack swipe, and hit-flinch animations
      z.walkPhase += dt * spd * (z.typeKey === 'sprinter' ? 2.6 : 2.1);
      const stride = Math.sin(z.walkPhase);
      const swipe = Math.sin(z.attackAnim * Math.PI);
      const flinch = Math.sin((z.flinchTimer / 0.24) * Math.PI);

      z.rig.leftLeg.rotation.x = stride * (z.typeKey === 'sprinter' ? 0.9 : 0.68);
      z.rig.rightLeg.rotation.x = -stride * (z.typeKey === 'sprinter' ? 0.9 : 0.68);

      const baseArmPitch = z.typeKey === 'sprinter' ? -1.45 : -1.2;
      z.rig.leftArm.rotation.x = baseArmPitch + Math.sin(z.walkPhase * 0.85) * 0.28 - swipe * 0.95;
      z.rig.rightArm.rotation.x = baseArmPitch - Math.sin(z.walkPhase * 0.85) * 0.28 - swipe * 1.15;

      const forwardLean = z.typeKey === 'sprinter' ? 0.24 : z.typeKey === 'leaper' ? 0.18 : 0.06;
      const tankRoll = z.typeKey === 'tank' || z.isBoss ? Math.sin(z.walkPhase) * 0.08 : Math.sin(z.walkPhase) * 0.035;
      z.rig.group.rotation.x = forwardLean + swipe * 0.22 - flinch * 0.26;
      z.rig.group.rotation.z = tankRoll;
      z.rig.headMesh.rotation.x = -flinch * 0.45 + Math.sin(z.walkPhase * 0.5) * 0.08;
      z.rig.headMesh.rotation.z = Math.sin(z.walkPhase * 0.65) * 0.12;

      if (z.rig.glowSacs.length > 0) {
        if (z.typeKey === 'healer') {
          z.rig.glowSacs[0].rotation.y += dt * 2.4;
        } else if (z.typeKey === 'boss_necromancer') {
          for (let idx = 0; idx < z.rig.glowSacs.length; idx++) {
            const orb = z.rig.glowSacs[idx];
            const ang = z.walkPhase * 0.45 + (idx / 3) * Math.PI * 2;
            orb.position.set(Math.cos(ang) * 0.95, 1.85 + Math.sin(ang * 2) * 0.14, Math.sin(ang) * 0.95);
          }
        } else {
          const pulse = 1 + Math.sin(z.walkPhase * 1.4) * 0.14;
          for (let idx = 0; idx < z.rig.glowSacs.length; idx++) {
            z.rig.glowSacs[idx].scale.setScalar(pulse);
          }
        }
      }

      // Melee attack (requires line of sight so zombies can't hit through closed doors/walls)
      z.attackCd -= dt;
      const meleeRange = 1.95 * ZOMBIE_TYPES[z.typeKey].scale;
      if (dist <= meleeRange && hasLOS && z.attackCd <= 0) {
        z.attackCd = z.enraged ? 0.75 : 1.05;
        z.attackAnim = 1.0;
        if (targetingNpc) this.damageNpc(z.damage);
        else if (targetRemoteId) this.net.send({ type: 'player:damage', targetId: targetRemoteId, dmg: z.damage, sx: zPos.x, sz: zPos.z });
        else this.damagePlayer(z.damage, zPos.x, zPos.z);
      }

      // Special zombie & boss abilities
      z.abilityCd -= dt;
      if (z.abilityCd <= 0) {
        if (z.typeKey === 'spitter' && dist < 24 && hasLOS) {
          z.abilityCd = 3.2;
          z.attackAnim = 0.85;
          this.launchAcidOrb(zPos, targetVec, z.damage);
        } else if (z.typeKey === 'healer') {
          z.abilityCd = 4.0;
          // Heals nearby non-boss allies only!
          for (let a = 0; a < this.zombies.length; a++) {
            const ally = this.zombies[a];
            if (ally === z || ally.isBoss || ally.hp <= 0 || ally.hp >= ally.maxHp) continue;
            const aPos = ally.rig.group.position;
            if (aPos.distanceToSquared(zPos) <= 72.25) {
              ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.22));
              this.spawnParticles(this.tmpV6.set(aPos.x, aPos.y + 1.4, aPos.z), 0x10b981, 4);
            }
          }
        } else if (z.typeKey === 'leaper' && dist > 4.5 && dist < 13 && hasLOS) {
          z.abilityCd = 4.2;
          z.knockVel.set((dx / dist) * 16, 0, (dz / dist) * 16);
          z.leapTime = 0;
          z.leapDur = 0.55;
        } else if (z.isBoss) {
          z.abilityCd = z.enraged ? 4.2 : 6.0;
          const phase = z.abilityIdx++ % 3;
          if (phase === 0) {
            // Shockwave Slam with jump-slam animation + bright ring
            z.leapTime = 0;
            z.leapDur = 0.42;
            z.attackAnim = 1.0;
            const ring = new THREE.Mesh(
              this.bossRingGeo,
              new THREE.MeshBasicMaterial({ color: ZOMBIE_TYPES[z.typeKey].eyeColor, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.set(zPos.x, 0.2, zPos.z);
            this.scene.add(ring);
            this.fxList.push({ mesh: ring, life: 0.55, maxLife: 0.55, grow: 9.5, fade: true, easeOut: true });
            if (distPlayer < 12) this.addCameraShake(0.32);
            if (!this.localDowned && pPos.distanceToSquared(zPos) < 72.25 && this.hasLineOfSight(zPos, pPos)) {
              this.damagePlayer(z.damage * 0.9, zPos.x, zPos.z);
            }
            if (this.isCoopHost()) {
              this.net.send({
                type: 'combat:shoot_fx',
                fx: {
                  kind: 'shockwave',
                  start: [zPos.x, 0.2, zPos.z],
                  end: [zPos.x, 0.2, zPos.z],
                  color: ZOMBIE_TYPES[z.typeKey].eyeColor,
                  radius: 9.5,
                },
              });
              for (const rp of this.remotePlayers.values()) {
                if (!rp.state.downed && rp.rig.group.position.distanceToSquared(zPos) < 72.25 && this.hasLineOfSight(zPos, rp.rig.group.position)) {
                  this.net.send({ type: 'player:damage', targetId: rp.id, dmg: Math.round(z.damage * 0.9), sx: zPos.x, sz: zPos.z });
                }
              }
            }
          } else if (phase === 1 && hasLOS) {
            // Triple projectile barrage
            z.attackAnim = 0.9;
            for (let k = -1; k <= 1; k++) {
              this.tmpV6.set(targetVec.x + k * 2.2, targetVec.y, targetVec.z + k * 1.4);
              this.launchAcidOrb(zPos, this.tmpV6, z.damage * 0.75);
            }
          } else {
            // Boss lunge or Necromancer summon
            if (z.typeKey === 'boss_necromancer' && this.zombies.length < 40) {
              z.attackAnim = 1.0;
              this.spawnZombie('sprinter');
              this.spawnZombie('shambler');
            } else if (hasLOS) {
              z.knockVel.set((dx / dist) * 18, 0, (dz / dist) * 18);
              z.leapTime = 0;
              z.leapDur = 0.48;
            }
          }
        }
      }
    }

  }

  private updateDyingZombies(dt: number): void {
    // Update animated zombie ragdoll / death collapses (runs on both Host and Co-op Clients)
    for (let i = this.dyingZombies.length - 1; i >= 0; i--) {
      const dz = this.dyingZombies[i];
      dz.life -= dt;
      const progress = 1 - Math.max(0, dz.life / dz.maxLife);
      dz.vel.y -= 17 * dt;
      dz.group.position.addScaledVector(dz.vel, dt);
      if (dz.group.position.y < 0.08) {
        dz.group.position.y = 0.08;
        dz.vel.y = 0;
        dz.vel.x *= 0.82;
        dz.vel.z *= 0.82;
      }
      const targetFall = (Math.PI * 0.48) * Math.min(1, progress * 2.6);
      dz.group.rotation.x = THREE.MathUtils.lerp(dz.group.rotation.x, -targetFall, Math.min(1, dt * 12));
      dz.group.rotation.z = THREE.MathUtils.lerp(dz.group.rotation.z, dz.fallDirZ * targetFall * 0.45, Math.min(1, dt * 10));
      dz.group.rotation.y += dz.spinY * dt * (1 - progress);

      if (progress > 0.65) {
        const shrink = Math.max(0.01, 1 - (progress - 0.65) / 0.35);
        dz.group.scale.multiplyScalar(Math.pow(shrink, dt * 8));
      }

      if (dz.life <= 0) {
        this.scene.remove(dz.group);
        disposeObjectSafe(dz.group);
        this.dyingZombies.splice(i, 1);
      }
    }
  }

  private launchAcidOrb(fromPos: THREE.Vector3, toPos: THREE.Vector3, damage: number): void {
    const start = this.tmpV7.set(fromPos.x, fromPos.y + 1.5, fromPos.z);
    const dir = this.tmpV8.set(toPos.x - start.x, toPos.y + 1.2 - start.y, toPos.z - start.z);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    else dir.normalize();
    const mesh = new THREE.Mesh(this.acidOrbGeo, this.acidOrbMat);
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.projectiles.push({ kind: 'acid', mesh, vel: dir.clone().multiplyScalar(17), damage, radius: 1.2, life: 3.0, isPlayer: false });
    if (this.isCoopHost()) {
      this.net.send({
        type: 'combat:shoot_fx',
        fx: {
          kind: 'acid',
          start: [start.x, start.y, start.z],
          end: [start.x + dir.x * 10, start.y + dir.y * 10, start.z + dir.z * 10],
          color: 0x84cc16,
        },
      });
    }
  }

  private spawnVisualAcidOrb(start: THREE.Vector3, end: THREE.Vector3): void {
    if (this.screen === 'menu' || this.screen === 'gameover') return;
    const dir = end.clone().sub(start);
    if (dir.lengthSq() < 1e-6) return;
    dir.normalize();
    const mesh = new THREE.Mesh(this.acidOrbGeo, this.acidOrbMat);
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.projectiles.push({
      kind: 'acid',
      mesh,
      vel: dir.multiplyScalar(17),
      damage: 0,
      radius: 1.2,
      life: 3.0,
      isPlayer: false,
      visualOnly: true,
    });
  }

  private updateDeployables(dt: number, timeFrozen: boolean): void {
    // C4 Proximity Mines
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (m.mapStage !== this.mapStage) {
        m.mesh.visible = false;
        continue;
      }
      m.mesh.visible = true;
      let triggered = false;
      for (let zi = 0; zi < this.zombies.length; zi++) {
        const z = this.zombies[zi];
        if (z.hp > 0 && z.rig.group.position.distanceToSquared(m.pos) <= 5.29) {
          triggered = true;
          break;
        }
      }
      if (triggered) {
        this.scene.remove(m.mesh);
        disposeObjectSafe(m.mesh);
        this.mines.splice(i, 1);
        const dmg = 560 + this.wave * 65;
        const rewardTargetId =
          m.ownerId && m.ownerId !== 'local' && m.ownerId !== this.coopState.selfId ? m.ownerId : undefined;
        this.triggerExplosion(m.pos, 9.5, dmg, 0xf97316, false, true, true, false, rewardTargetId);
        if (this.isCoopHost()) {
          this.net.send({
            type: 'combat:shoot_fx',
            fx: {
              kind: 'grenade',
              start: [m.pos.x, m.pos.y, m.pos.z],
              end: [m.pos.x, m.pos.y, m.pos.z],
              color: 0xf97316,
              radius: 9.5,
            },
          });
        }
      }
    }

    // Auto-Turrets (with overheat gauge, LOS check, owner kill attribution & Co-op FX sync)
    for (let ti = 0; ti < this.turrets.length; ti++) {
      const t = this.turrets[ti];
      if (t.mapStage !== this.mapStage) {
        t.rig.group.visible = false;
        continue;
      }
      t.rig.group.visible = true;
      if (t.flashTimer > 0) {
        t.flashTimer -= dt;
        if (t.flashTimer <= 0) t.rig.muzzleFlash.visible = false;
      }
      if (t.fireCd > 0) t.fireCd -= dt;

      if (this.hasZeroCooldowns()) {
        t.heat = 0;
        t.overheated = false;
        (t.rig.statusLed.material as THREE.MeshBasicMaterial).color.setHex(0x22d3ee);
      } else if (t.overheated) {
        t.heat = Math.max(0, t.heat - dt * 24);
        (t.rig.statusLed.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
        if (t.heat <= 0) t.overheated = false;
        continue;
      } else {
        t.heat = Math.max(0, t.heat - dt * 11);
        (t.rig.statusLed.material as THREE.MeshBasicMaterial).color.setHex(0x22d3ee);
      }

      if (timeFrozen) continue;
      let bestZ: ZombieEntity | null = null;
      let bestDSq = 676;
      for (let zi = 0; zi < this.zombies.length; zi++) {
        const z = this.zombies[zi];
        if (z.hp <= 0) continue;
        const dSq = z.rig.group.position.distanceToSquared(t.pos);
        if (dSq < bestDSq && this.hasLineOfSight(t.pos, z.rig.group.position)) {
          bestDSq = dSq;
          bestZ = z;
        }
      }
      if (bestZ) {
        const bzPos = bestZ.rig.group.position;
        const aimYaw = Math.atan2(bzPos.x - t.pos.x, bzPos.z - t.pos.z);
        t.targetYaw = aimYaw;
        t.rig.head.rotation.y = aimYaw;
        if (t.fireCd <= 0) {
          t.fireCd = this.hasZeroCooldowns() ? 0.05 : 0.14;
          if (!this.hasZeroCooldowns()) {
            t.heat += 5.5;
            if (t.heat >= 100) t.overheated = true;
          }
          t.rig.muzzleFlash.visible = true;
          t.flashTimer = 0.04;
          const start = this.tmpV6.set(t.pos.x, t.pos.y + 0.9, t.pos.z);
          const end = this.tmpV7.set(bzPos.x, bzPos.y + 1.2, bzPos.z);
          this.spawnBeam(start, end, 0x38bdf8, 0.02, 0.05);
          if (this.isCoopHost()) {
            this.net.send({
              type: 'combat:shoot_fx',
              fx: {
                kind: 'turret',
                turretId: t.id,
                start: [start.x, start.y, start.z],
                end: [end.x, end.y, end.z],
                color: 0x38bdf8,
              },
            });
          }
          const rewardTargetId =
            t.ownerId && t.ownerId !== 'local' && t.ownerId !== this.coopState.selfId ? t.ownerId : undefined;
          this.damageZombie(bestZ, 38 + this.wave * 5, false, false, end, false, true, rewardTargetId);
        }
      }
    }
  }

  private damageNpc(rawDmg: number): void {
    if (!this.npc.unlocked || this.npc.downed) return;
    const dmg = Math.max(1, Math.round(rawDmg * (1 - this.npc.dmgReduction)));
    if (this.npc.armor > 0) {
      const absorb = Math.min(this.npc.armor, dmg);
      this.npc.armor -= absorb;
      const rem = dmg - absorb;
      this.npc.hp = Math.max(0, this.npc.hp - rem);
    } else {
      this.npc.hp = Math.max(0, this.npc.hp - dmg);
    }
    if (this.npc.hp <= 0) {
      this.npc.downed = true;
      this.npc.reviveProgress = 0;
      this.npcRig.bodyGroup.rotation.x = -Math.PI / 2;
      this.npcRig.bodyGroup.position.y = 0.22;
      this.npcRig.beacon.visible = true;
      this.showToast('SQUAD MATE DOWN! Hold [H] nearby ($5,000 to revive)', 3.5);
    }
  }

  private updateNpc(dt: number, timeFrozen: boolean): void {
    if (this.isCoopActive()) {
      if (this.npcRig.group.visible) this.npcRig.group.visible = false;
      return;
    }
    if (!this.npc.unlocked) return;
    this.npcRig.vestMesh.visible = this.npc.armor > 0;
    const nPos = this.npcRig.group.position;
    const pPos = this.playerPivot.position;

    if (this.npc.downed) {
      if ((this.keys.has('KeyH') || this.mobileReviveDown) && nPos.distanceToSquared(pPos) < 12.96) {
        if (this.credits < NPC_REVIVE_COST) {
          this.npc.reviveProgress = 0;
          if (this.toastTimer <= 0) this.showToast(`Need $${NPC_REVIVE_COST.toLocaleString()} to revive Squad Mate`);
        } else {
          this.npc.reviveProgress = Math.min(1, this.npc.reviveProgress + dt * 0.45);
          if (this.npc.reviveProgress >= 1) {
            this.credits -= NPC_REVIVE_COST;
            this.npc.downed = false;
            this.npc.hp = this.npc.maxHp;
            this.npc.reviveProgress = 0;
            this.npcRig.bodyGroup.rotation.x = 0;
            this.npcRig.bodyGroup.position.y = 0;
            this.npcRig.beacon.visible = false;
            this.sfx.playPowerup();
            this.showToast('Squad Mate Revived!');
          }
        }
      } else {
        this.npc.reviveProgress = Math.max(0, this.npc.reviveProgress - dt);
      }
      return;
    }

    if (this.npc.flashTimer > 0) {
      this.npc.flashTimer -= dt;
      if (this.npc.flashTimer <= 0) this.npcRig.muzzleFlash.visible = false;
    }

    // Follow player unless Hold Position is toggled
    if (!this.npc.holdPosition) {
      const distPSq = nPos.distanceToSquared(pPos);
      if (distPSq > 17.64) {
        const distP = Math.sqrt(distPSq);
        const dx = pPos.x - nPos.x;
        const dz = pPos.z - nPos.z;
        nPos.x += (dx / distP) * 6.4 * dt;
        nPos.z += (dz / distP) * 6.4 * dt;
        this.resolveCollision(nPos, 0.52);
        this.npc.walkPhase += dt * 10;
        this.npcRig.leftLeg.rotation.x = Math.sin(this.npc.walkPhase) * 0.55;
        this.npcRig.rightLeg.rotation.x = -Math.sin(this.npc.walkPhase) * 0.55;
      }
    }

    const st = this.getNpcWeaponStats(this.npc.equippedId);
    if (this.npc.isReloading) {
      this.npcRig.weaponAnchor.rotation.x = 0.55;
      this.npc.reloadTimer -= dt;
      if (this.npc.reloadTimer <= 0) {
        this.npc.isReloading = false;
        this.npc.reloadTimer = 0;
        this.npc.magAmmo[this.npc.equippedId] = st.magSize;
        this.npcRig.weaponAnchor.rotation.x = 0;
      }
      return;
    }
    this.npcRig.weaponAnchor.rotation.x = 0;

    // Auto-reload immediately if magazine is empty even between targets
    const currentMagCheck = this.npc.magAmmo[this.npc.equippedId] ?? st.magSize;
    if (currentMagCheck <= 0) {
      this.npc.isReloading = true;
      this.npc.reloadTimer = st.reloadTime;
      this.npc.reloadTotal = st.reloadTime;
      return;
    }

    if (this.npc.fireCd > 0) this.npc.fireCd -= dt;
    if (timeFrozen || this.npc.fireCd > 0) return;

    let bestZ: ZombieEntity | null = null;
    let bestDSq = st.range * st.range;
    for (let zi = 0; zi < this.zombies.length; zi++) {
      const z = this.zombies[zi];
      if (z.hp <= 0) continue;
      const dSq = z.rig.group.position.distanceToSquared(nPos);
      if (dSq < bestDSq && this.hasLineOfSight(nPos, z.rig.group.position)) {
        bestDSq = dSq;
        bestZ = z;
      }
    }

    if (bestZ) {
      const bzPos = bestZ.rig.group.position;
      this.npcRig.group.rotation.y = Math.atan2(bzPos.x - nPos.x, bzPos.z - nPos.z);
      const curMag = this.npc.magAmmo[this.npc.equippedId] ?? st.magSize;
      if (curMag <= 0) {
        this.npc.isReloading = true;
        this.npc.reloadTimer = st.reloadTime;
        this.npc.reloadTotal = st.reloadTime;
        return;
      }
      const nextMag = curMag - 1;
      this.npc.magAmmo[this.npc.equippedId] = nextMag;
      this.npc.fireCd = st.fireRate;
      this.npcRig.muzzleFlash.visible = true;
      this.npc.flashTimer = 0.05;

      const start = this.tmpV6.set(nPos.x, nPos.y + 1.35, nPos.z);
      const end = this.tmpV7.set(bzPos.x, bzPos.y + 1.25, bzPos.z);
      if (st.isLauncher) {
        const mesh = new THREE.Mesh(this.npcRocketGeo, this.rocketMat);
        mesh.position.copy(start);
        this.scene.add(mesh);
        this.projectiles.push({
          kind: 'npc_rocket',
          mesh,
          vel: this.tmpV8.copy(end).sub(start).normalize().multiplyScalar(28).clone(),
          damage: st.dmg,
          radius: 6.0,
          life: 3,
          isPlayer: false,
        });
      } else if (st.isRailgun) {
        this.spawnRailgunBlastVfx(start, end, 0.42, 4.2);
        this.triggerExplosion(end, 4.2, st.dmg, 0x38bdf8, false, true, false, true);
      } else {
        this.spawnBeam(start, end, 0xfef08a, 0.02, 0.06);
        this.damageZombie(bestZ, st.dmg, false, false, end, false, false);
      }

      if (nextMag <= 0) {
        this.npc.isReloading = true;
        this.npc.reloadTimer = st.reloadTime;
        this.npc.reloadTotal = st.reloadTime;
      }
    }
  }

  private updateProjectiles(dt: number, timeFrozen: boolean): void {
    const pPos = this.playerPivot.position;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (timeFrozen && p.kind === 'acid') continue;
      p.life -= dt;
      if (p.kind === 'grenade') p.vel.y -= 18 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);

      const mPos = p.mesh.position;
      let hit = p.life <= 0 || mPos.y <= 0.15;
      if (!hit && this.isPointBlocked(mPos.x, mPos.z, 0.25)) {
        if (p.kind === 'grenade') {
          p.vel.x *= -0.45;
          p.vel.z *= -0.45;
        } else {
          hit = true;
        }
      }

      if (!hit && p.kind === 'acid') {
        const dx = mPos.x - pPos.x;
        const dy = mPos.y - (pPos.y + 1.2);
        const dz = mPos.z - pPos.z;
        if (!this.localDowned && dx * dx + dy * dy + dz * dz < 1.21) {
          if (!p.visualOnly && !this.isCoopClient()) {
            this.damagePlayer(p.damage, mPos.x, mPos.z);
          }
          hit = true;
        } else if (this.isCoopHost() || p.visualOnly) {
          for (const rp of this.remotePlayers.values()) {
            if (rp.state.downed) continue;
            const rPos = rp.rig.group.position;
            const rdx = mPos.x - rPos.x;
            const rdy = mPos.y - (rPos.y + 1.2);
            const rdz = mPos.z - rPos.z;
            if (rdx * rdx + rdy * rdy + rdz * rdz < 1.21) {
              if (!p.visualOnly && this.isCoopHost()) {
                this.net.send({ type: 'player:damage', targetId: rp.id, dmg: Math.round(p.damage), sx: mPos.x, sz: mPos.z });
              }
              hit = true;
              break;
            }
          }
        }
      } else if (!hit && (p.kind === 'rocket' || p.kind === 'npc_rocket')) {
        for (let zi = 0; zi < this.zombies.length; zi++) {
          const z = this.zombies[zi];
          if (z.hp <= 0) continue;
          const hitR = 1.35 * ZOMBIE_TYPES[z.typeKey].scale;
          if (z.rig.group.position.distanceToSquared(mPos) < hitR * hitR) {
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        if (p.kind === 'rocket' || p.kind === 'grenade' || p.kind === 'npc_rocket') {
          if (this.isCoopClient() && p.isPlayer) {
            this.triggerExplosionVisualsOnly(mPos, p.radius, 0xf97316);
            this.applyClientExplosionHitVisuals(mPos, p.radius);
            this.net.send({
              type: 'combat:shoot_fx',
              fx: {
                kind: p.kind === 'grenade' ? 'grenade' : 'rpg',
                start: [mPos.x, mPos.y, mPos.z],
                end: [mPos.x, mPos.y, mPos.z],
                color: 0xf97316,
                radius: p.radius,
              },
            });
            this.net.send({
              type: 'combat:explosion_req',
              pos: [mPos.x, mPos.y, mPos.z],
              radius: p.radius,
              maxDamage: Math.round(p.damage),
              colorHex: 0xf97316,
            });
          } else {
            this.triggerExplosion(mPos, p.radius, p.damage, 0xf97316, p.isPlayer, true, false);
            if (this.isCoopHost()) {
              this.net.send({
                type: 'combat:shoot_fx',
                fx: {
                  kind: p.kind === 'grenade' ? 'grenade' : 'rpg',
                  start: [mPos.x, mPos.y, mPos.z],
                  end: [mPos.x, mPos.y, mPos.z],
                  color: 0xf97316,
                  radius: p.radius,
                },
              });
            }
          }
        }
        this.scene.remove(p.mesh);
        this.disposeTransientObject(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updatePickups(dt: number, elapsed: number): void {
    const pPos = this.playerPivot.position;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      if (pk.claimedCd && pk.claimedCd > 0) pk.claimedCd -= dt;
      pk.mesh.rotation.y += dt * 2.2;
      pk.mesh.position.y = 0.55 + Math.sin(elapsed * 4 + i) * 0.12;

      if (!this.localDowned && pk.mesh.position.distanceToSquared(pPos) < 4.0) {
        if (this.isCoopClient()) {
          if (!pk.claimedCd || pk.claimedCd <= 0) {
            pk.claimedCd = 0.6;
            this.net.send({ type: 'pickup:claim', pickupId: pk.id });
          }
          continue;
        }
        this.applyGrantedPickup(pk.type);
        if (this.isCoopHost() && pk.type !== 'medkit') {
          this.net.send({ type: 'pickup:granted', targetId: 'all', kind: pk.type });
        }
        this.scene.remove(pk.mesh);
        disposeObjectSafe(pk.mesh);
        this.pickups.splice(i, 1);
        continue;
      }
      if (!this.isCoopClient() && pk.life <= 0) {
        this.scene.remove(pk.mesh);
        disposeObjectSafe(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateFx(dt: number): void {
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      fx.life -= dt;
      const ratio = Math.max(0, fx.life / fx.maxLife);
      const t = 1 - ratio;
      const curveT = fx.easeOut ? 1 - (1 - t) * (1 - t) : t;

      if (fx.grow) {
        const s = 1 + curveT * fx.grow;
        fx.mesh.scale.setScalar(s);
      } else if (fx.shrink) {
        fx.mesh.scale.setScalar(Math.max(0.05, ratio));
      }
      if (fx.fade && (fx.mesh as THREE.Mesh).isMesh) {
        const mat = (fx.mesh as THREE.Mesh).material as THREE.MeshBasicMaterial;
        if (mat && 'opacity' in mat) mat.opacity = ratio * 0.92;
      }
      if (fx.light && fx.initialLightIntensity) {
        fx.light.intensity = fx.initialLightIntensity * ratio * ratio;
      }
      if (fx.spinVel) {
        fx.mesh.rotation.x += fx.spinVel.x * dt;
        fx.mesh.rotation.y += fx.spinVel.y * dt;
        fx.mesh.rotation.z += fx.spinVel.z * dt;
      }
      if (fx.vel) {
        if (fx.gravity) fx.vel.y -= fx.gravity * dt;
        fx.mesh.position.addScaledVector(fx.vel, dt);
        if (fx.gravity && fx.mesh.position.y < 0.04) {
          fx.mesh.position.y = 0.04;
          fx.vel.y *= -0.35;
          fx.vel.x *= 0.65;
          fx.vel.z *= 0.65;
        }
      }
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        this.disposeTransientObject(fx.mesh);
        this.fxList.splice(i, 1);
      }
    }

    if (this.explosionLightTimer > 0) {
      this.explosionLightTimer -= dt;
      if (this.explosionLightTimer <= 0) {
        this.explosionLight.intensity = 0;
      } else {
        const ratio = Math.max(0, this.explosionLightTimer / this.explosionLightMax);
        this.explosionLight.intensity = this.explosionLightIntensity * ratio * ratio;
      }
    }

    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      this.damageNumbers[i].ttl -= dt;
      if (this.damageNumbers[i].ttl <= 0) this.damageNumbers.splice(i, 1);
    }

    for (let i = this.hitArcs.length - 1; i >= 0; i--) {
      this.hitArcs[i].alpha -= dt * 1.1;
      if (this.hitArcs[i].alpha <= 0) this.hitArcs.splice(i, 1);
    }
  }

  private spawnParticles(pos: THREE.Vector3, colorHex: number, count: number): void {
    let mat = this.particleMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.particleMatCache.set(colorHex, mat);
      this.sharedEngineMats.add(mat);
    }
    for (let i = 0; i < count && this.fxList.length < 110; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.fxList.push({
        mesh: m,
        life: 0.44,
        maxLife: 0.44,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6.5, 2.2 + Math.random() * 4.5, (Math.random() - 0.5) * 6.5),
        spinVel: new THREE.Vector3(8, 10, 6),
        gravity: 14,
      });
    }
  }

  private spawnBeam(start: THREE.Vector3, end: THREE.Vector3, colorHex: number, radius: number, life: number): void {
    const diff = this.tmpV4.copy(end).sub(start);
    const len = diff.length();
    if (len < 0.05) return;
    const mesh = new THREE.Mesh(this.beamUnitGeo, this.getBeamMaterial(colorHex));
    mesh.scale.set(radius, len, radius);
    mesh.position.copy(start).addScaledVector(diff, 0.5);
    mesh.quaternion.setFromUnitVectors(this.tmpUnitUp, diff.divideScalar(len));
    this.scene.add(mesh);
    this.fxList.push({ mesh, life, maxLife: life, fade: true });
  }

  // =========================================================================
  // COLLISION, RAYCASTING & LINE OF SIGHT
  // =========================================================================
  private resolveCollision(pos: THREE.Vector3, radius: number): InteractiveDoor | null {
    pos.x = THREE.MathUtils.clamp(pos.x, -52.5, 52.5);
    pos.z = THREE.MathUtils.clamp(pos.z, -52.5, 52.5);
    let touchedDoor: InteractiveDoor | null = null;
    const obsList = this.world.stageObstacles[this.mapStage];

    for (let i = 0; i < obsList.length; i++) {
      const ob = obsList[i];
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) continue;

      const cx = THREE.MathUtils.clamp(pos.x, ob.minX, ob.maxX);
      const cz = THREE.MathUtils.clamp(pos.z, ob.minZ, ob.maxZ);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius) {
        if (ob.isDoor && ob.doorRef) touchedDoor = ob.doorRef;
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          pos.x += (dx / d) * (radius - d);
          pos.z += (dz / d) * (radius - d);
        } else {
          const penX = Math.min(Math.abs(pos.x - ob.minX), Math.abs(ob.maxX - pos.x));
          const penZ = Math.min(Math.abs(pos.z - ob.minZ), Math.abs(ob.maxZ - pos.z));
          if (penX < penZ) pos.x = pos.x < (ob.minX + ob.maxX) / 2 ? ob.minX - radius : ob.maxX + radius;
          else pos.z = pos.z < (ob.minZ + ob.maxZ) / 2 ? ob.minZ - radius : ob.maxZ + radius;
        }
      }
    }
    return touchedDoor;
  }

  private isPointBlocked(x: number, z: number, radius: number): boolean {
    const obsList = this.world.stageObstacles[this.mapStage];
    for (let i = 0; i < obsList.length; i++) {
      const ob = obsList[i];
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) continue;
      if (x + radius > ob.minX && x - radius < ob.maxX && z + radius > ob.minZ && z - radius < ob.maxZ) return true;
    }
    return false;
  }

  private rayIntersectsBox(
    o: THREE.Vector3,
    d: THREE.Vector3,
    b: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number },
    maxD: number
  ): number | null {
    let tmin = 0;
    let tmax = maxD;
    const invX = d.x !== 0 ? 1 / d.x : 1e9;
    let t1 = (b.minX - o.x) * invX;
    let t2 = (b.maxX - o.x) * invX;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));

    const invY = d.y !== 0 ? 1 / d.y : 1e9;
    t1 = (b.minY - o.y) * invY;
    t2 = (b.maxY - o.y) * invY;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));

    const invZ = d.z !== 0 ? 1 / d.z : 1e9;
    t1 = (b.minZ - o.z) * invZ;
    t2 = (b.maxZ - o.z) * invZ;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));

    return tmax >= Math.max(0, tmin) ? tmin : null;
  }

  private hasLineOfSight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const origin = this.tmpV1.set(a.x, 1.3, a.z);
    const dir = this.tmpV2.set(b.x - a.x, 0, b.z - a.z);
    const dist = dir.length();
    if (dist < 0.2) return true;
    dir.divideScalar(dist);
    const obsList = this.world.stageObstacles[this.mapStage];
    for (let i = 0; i < obsList.length; i++) {
      const ob = obsList[i];
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) continue;
      if (this.rayIntersectsBox(origin, dir, ob, dist) !== null) return false;
    }
    return true;
  }

  // =========================================================================
  // BIO-RADAR MINIMAP & HUD SNAPSHOT
  // =========================================================================
  private drawRadar(): void {
    const c = this.radarCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = cx - 2;
    const scale = 1.65;

    const dimKey = `${w}x${h}`;
    if (!this.radarBgGrad || !this.radarSweepGrad || this.radarDimKey !== dimKey) {
      this.radarDimKey = dimKey;
      const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
      bgGrad.addColorStop(0, 'rgba(6, 30, 24, 0.92)');
      bgGrad.addColorStop(1, 'rgba(2, 6, 23, 0.96)');
      this.radarBgGrad = bgGrad;

      const sweepGrad = ctx.createLinearGradient(0, 0, radius, 0);
      sweepGrad.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
      sweepGrad.addColorStop(1, 'rgba(16, 185, 129, 0.02)');
      this.radarSweepGrad = sweepGrad;
    }

    ctx.clearRect(0, 0, w, h);

    // Clip to circular radar aperture
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Deep radar background
    ctx.fillStyle = this.radarBgGrad;
    ctx.fillRect(0, 0, w, h);

    // Rotating tactical sweep cone
    const sweepAng = (performance.now() * 0.0022) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sweepAng);
    ctx.fillStyle = this.radarSweepGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, -0.45, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(radius, 0);
    ctx.stroke();
    ctx.restore();

    // Range rings & crosshairs
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    const pPos = this.playerPivot.position;
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);

    // Map buildings (subtle cyan footprints so player can orient immediately)
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.fillStyle = 'rgba(14, 116, 144, 0.18)';
    ctx.lineWidth = 1;
    const bw = 12 * scale;
    const bd = 10.5 * scale;
    for (let i = 0; i < this.world.houseSpots.length; i++) {
      const hs = this.world.houseSpots[i];
      if (hs.mapStage !== this.mapStage) continue;
      const dx = hs.x - pPos.x;
      const dz = hs.z - pPos.z;
      const hx = cx + (dx * cosY - dz * sinY) * scale;
      const hy = cy + (dx * sinY + dz * cosY) * scale;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(this.yaw);
      ctx.fillRect(-bw / 2, -bd / 2, bw, bd);
      ctx.strokeRect(-bw / 2, -bd / 2, bw, bd);
      ctx.restore();
    }

    // Interactive Doors (cyan=closed, emerald=open, red=broken)
    for (let i = 0; i < this.world.doors.length; i++) {
      const d = this.world.doors[i];
      if (d.mapStage !== this.mapStage) continue;
      const ddx = d.cx - pPos.x;
      const ddz = d.cz - pPos.z;
      const dx = cx + (ddx * cosY - ddz * sinY) * scale;
      const dy = cy + (ddx * sinY + ddz * cosY) * scale;
      if (Math.hypot(dx - cx, dy - cy) < radius - 2) {
        ctx.fillStyle = d.isBroken ? '#f43f5e' : d.isOpen ? '#34d399' : '#38bdf8';
        ctx.fillRect(dx - 2, dy - 2, 4, 4);
      }
    }

    // Pickups & House Ammo Crates (bright gold/emerald diamonds)
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      const pdx = pk.mesh.position.x - pPos.x;
      const pdz = pk.mesh.position.z - pPos.z;
      const px = cx + (pdx * cosY - pdz * sinY) * scale;
      const py = cy + (pdx * sinY + pdz * cosY) * scale;
      if (Math.hypot(px - cx, py - cy) < radius - 3) {
        ctx.fillStyle = pk.type === 'ammo' ? '#f59e0b' : pk.type === 'medkit' ? '#22c55e' : '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(px, py - 3.5);
        ctx.lineTo(px + 3.5, py);
        ctx.lineTo(px, py + 3.5);
        ctx.lineTo(px - 3.5, py);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Mystery Box (gold square, rim-clamped if off-range)
    const mb = this.world.animatedProps.mysteryBox.position;
    const mbdx = mb.x - pPos.x;
    const mbdz = mb.z - pPos.z;
    let mx = cx + (mbdx * cosY - mbdz * sinY) * scale;
    let my = cy + (mbdx * sinY + mbdz * cosY) * scale;
    const md = Math.hypot(mx - cx, my - cy);
    if (md > radius - 4) {
      mx = cx + ((mx - cx) / md) * (radius - 4);
      my = cy + ((my - cy) / md) * (radius - 4);
    }
    ctx.fillStyle = '#facc15';
    ctx.fillRect(mx - 3, my - 3, 6, 6);

    // Auto-Turrets (cyan squares)
    ctx.fillStyle = '#22d3ee';
    for (let i = 0; i < this.turrets.length; i++) {
      const t = this.turrets[i];
      if (t.mapStage !== this.mapStage) continue;
      const tdx = t.pos.x - pPos.x;
      const tdz = t.pos.z - pPos.z;
      const tx = cx + (tdx * cosY - tdz * sinY) * scale;
      const ty = cy + (tdx * sinY + tdz * cosY) * scale;
      if (Math.hypot(tx - cx, ty - cy) < radius - 3) ctx.fillRect(tx - 2.5, ty - 2.5, 5, 5);
    }

    // Co-op SWAT Squad Teammates (badge color or pulsing red when downed)
    for (const rp of this.remotePlayers.values()) {
      const rdx = rp.rig.group.position.x - pPos.x;
      const rdz = rp.rig.group.position.z - pPos.z;
      let rx = cx + (rdx * cosY - rdz * sinY) * scale;
      let ry = cy + (rdx * sinY + rdz * cosY) * scale;
      const rd = Math.hypot(rx - cx, ry - cy);
      if (rd > radius - 4) {
        rx = cx + ((rx - cx) / rd) * (radius - 4);
        ry = cy + ((ry - cy) / rd) * (radius - 4);
      }
      const hex = `#${rp.badgeColor.toString(16).padStart(6, '0')}`;
      ctx.fillStyle = rp.state.downed ? '#f43f5e' : hex;
      ctx.beginPath();
      ctx.arc(rx, ry, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Squad Mate (sky blue circle)
    if (this.npc.unlocked) {
      const ndx = this.npcRig.group.position.x - pPos.x;
      const ndz = this.npcRig.group.position.z - pPos.z;
      let nx = cx + (ndx * cosY - ndz * sinY) * scale;
      let ny = cy + (ndx * sinY + ndz * cosY) * scale;
      const nd = Math.hypot(nx - cx, ny - cy);
      if (nd > radius - 4) {
        nx = cx + ((nx - cx) / nd) * (radius - 4);
        ny = cy + ((ny - cy) / nd) * (radius - 4);
      }
      ctx.fillStyle = this.npc.downed ? '#f43f5e' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(nx, ny, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Zombies (red) & Bosses (pulsing magenta), clamped to edge when out of radar range!
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      const zdx = z.rig.group.position.x - pPos.x;
      const zdz = z.rig.group.position.z - pPos.z;
      let zx = cx + (zdx * cosY - zdz * sinY) * scale;
      let zy = cy + (zdx * sinY + zdz * cosY) * scale;
      const d = Math.hypot(zx - cx, zy - cy);
      const offRange = d > radius - 3.5;
      if (offRange) {
        zx = cx + ((zx - cx) / d) * (radius - 3.5);
        zy = cy + ((zy - cy) / d) * (radius - 3.5);
      }
      ctx.fillStyle = z.isBoss ? '#e879f9' : offRange ? 'rgba(239, 68, 68, 0.72)' : '#ef4444';
      ctx.beginPath();
      ctx.arc(zx, zy, z.isBoss ? 4.4 : offRange ? 2.1 : 2.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player directional triangle (center facing up)
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5.5);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx + 4, cy + 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private computeThreatArcs(): DirectionalThreatArc[] {
    const arcs: DirectionalThreatArc[] = [];
    const pPos = this.playerPivot.position;
    const toRelDeg = (sx: number, sz: number) => {
      const worldAng = Math.atan2(sx - pPos.x, -(sz - pPos.z));
      let rel = ((worldAng + this.yaw) * 180) / Math.PI;
      rel = ((rel % 360) + 360) % 360;
      return rel;
    };

    for (const h of this.hitArcs) {
      arcs.push({ angleDeg: toRelDeg(h.sx, h.sz), alpha: Math.min(1, h.alpha), isHit: true });
    }
    for (const z of this.zombies) {
      const d = Math.hypot(z.rig.group.position.x - pPos.x, z.rig.group.position.z - pPos.z);
      if (d < 10) {
        arcs.push({ angleDeg: toRelDeg(z.rig.group.position.x, z.rig.group.position.z), alpha: (1 - d / 10) * 0.65, isHit: false });
      }
    }
    return arcs.slice(0, 10);
  }

  private emitHud(): void {
    const bossEntity = this.zombies.find((z) => z.isBoss && z.hp > 0);
    const door = this.screen === 'playing' ? this.getNearestDoor() : null;
    const mbDist = this.playerPivot.position.distanceTo(this.world.animatedProps.mysteryBox.position);
    const activeTurret =
      this.turrets.find((t) => t.mapStage === this.mapStage && this.isLocallyOwnedDeployable(t.ownerId)) ??
      this.turrets.find((t) => t.mapStage === this.mapStage);
    const npcStats = this.getNpcWeaponStats(this.npc.equippedId);

    const weaponUpgradesClone = {} as Record<WeaponId, WeaponUpgradeState>;
    for (const id of WEAPON_ORDER) {
      weaponUpgradesClone[id] = { ...this.weaponUpgrades[id] };
    }
    const npcUpgradesClone: Record<string, { dmg: number; rof: number; reload: number; mag: number }> = {};
    for (const key of Object.keys(this.npc.upgrades)) {
      npcUpgradesClone[key] = { ...this.npc.upgrades[key] };
    }

    this.onHudUpdate({
      screen: this.screen,
      pointerLocked: this.pointerLocked,
      wave: this.wave,
      mapStage: this.mapStage,
      zombiesRemaining: this.zombies.length + this.spawnQueue.length,
      queuedToSpawn: this.spawnQueue.length,
      credits: this.credits,
      score: Math.floor(this.score),
      kills: this.kills,
      headshots: this.headshots,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      stamina: Math.round(this.stamina),
      staminaExhausted: this.staminaExhausted,
      armorId: this.armorId,
      ownedArmors: { ...this.ownedArmors },
      currentWeapon: this.currentWeapon,
      ownedWeapons: { ...this.ownedWeapons },
      weaponAmmo: { ...this.weaponAmmo },
      weaponReserve: { ...this.weaponReserve },
      weaponUpgrades: weaponUpgradesClone,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - this.reloadTimer / Math.max(0.1, this.reloadTotal) : 0,
      isAds: this.isAds,
      railgunCharge: this.railgunCharge,
      grenades: this.grenades,
      maxGrenades: this.maxGrenades,
      ammoMod: this.ammoMod,
      ownedAmmoMods: { ...this.ownedAmmoMods },
      bioPerks: { ...this.bioPerks },
      equippedAbility: this.equippedAbility,
      ownedAbilities: { ...this.ownedAbilities },
      abilityUpgrades: { ...this.abilityUpgrades },
      abilityActiveTimer: this.abilityActiveTimer,
      abilityCooldownTimer: this.abilityCooldownTimer,
      minesOwned: this.minesOwned,
      minesPlaced: this.countOwnedMines(),
      turretsOwned: this.turretsOwned,
      turretsPlaced: this.countOwnedTurrets(),
      deployPreview: this.deployPreview,
      turretOverheat: activeTurret ? Math.round(activeTurret.heat) : 0,
      turretCooling: activeTurret ? activeTurret.overheated : false,
      meleeCd: this.meleeCd,
      empCharge: Math.round(this.empCharge),
      empMax: this.empMax,
      comboCount: this.comboCount,
      comboMult: this.getComboMult(),
      comboTimer: this.comboTimer,
      rapidFireTimer: this.rapidFireTimer,
      instaKillTimer: this.instaKillTimer,
      doubleCreditsTimer: this.doubleCreditsTimer,
      flashlightOn: this.flashlightOn,
      musicEnabled: this.sfx.musicEnabled,
      sfxEnabled: this.sfx.sfxEnabled,
      lightQuality: this.lightQuality,
      fps: this.fps,
      boss: bossEntity
        ? {
            name: ZOMBIE_TYPES[bossEntity.typeKey].name,
            hp: Math.max(0, Math.ceil(bossEntity.hp)),
            maxHp: bossEntity.maxHp,
            enraged: bossEntity.enraged,
          }
        : null,
      doorPrompt: door
        ? {
            name: door.name,
            level: door.level,
            hp: Math.ceil(door.hp),
            maxHp: door.maxHp,
            isBroken: door.isBroken,
            isOpen: door.isOpen,
            repairCost: this.getDoorRepairCost(door),
            upgradeCost: 350 * door.level,
          }
        : null,
      mysteryPrompt:
        mbDist < 4.2
          ? {
              dist: mbDist,
              cost: 1500,
              cooldownWaves: Math.max(0, this.mysteryCooldownWave - this.wave),
              rolling: this.mysteryRolling,
            }
          : null,
      bounty: this.bounty
        ? {
            title: this.bounty.title,
            progress: this.bounty.progress,
            target: this.bounty.target,
            reward: this.bounty.reward,
            completed: this.bounty.completed,
            failed: Boolean(this.bounty.failed),
            timeLeftSec: this.bounty.timeLeftSec,
            timeLimitSec: this.bounty.timeLimitSec,
            winnerName: this.bounty.winnerName ?? null,
            kind: this.bounty.kind,
          }
        : null,
      toast: this.toast,
      banner: this.banner,
      damageFlash: this.damageFlash,
      lowHpIntensity: this.hp < this.maxHp * 0.35 ? 1 - this.hp / (this.maxHp * 0.35) : 0,
      hitMarker: { active: this.hitMarkerTimer > 0, isHeadshot: this.hitMarkerHeadshot },
      comboPopup:
        this.comboKills > 0
          ? {
              credits: this.comboCredits,
              score: this.comboScore,
              kills: this.comboKills,
              mult: this.getComboMult(),
              isHeadshot: this.comboLastHeadshot,
              visible: this.comboDisplayTimer > 0,
              key: this.comboPopupKey,
            }
          : null,
      damageNumbers: [],
      threatArcs: this.screen === 'playing' ? this.computeThreatArcs() : [],
      npc: {
        unlocked: this.npc.unlocked,
        hp: Math.ceil(this.npc.hp),
        maxHp: this.npc.maxHp,
        armor: Math.ceil(this.npc.armor),
        maxArmor: this.npc.maxArmor,
        dmgReduction: this.npc.dmgReduction,
        downed: this.npc.downed,
        reviveProgress: this.npc.reviveProgress,
        holdPosition: this.npc.holdPosition,
        equippedId: this.npc.equippedId,
        ownedWeapons: Array.from(this.npc.ownedWeapons),
        upgrades: npcUpgradesClone,
        isReloading: this.npc.isReloading,
        reloadProgress: this.npc.isReloading
          ? Math.min(1, Math.max(0, 1 - this.npc.reloadTimer / Math.max(0.1, this.npc.reloadTotal)))
          : 0,
        magAmmo: this.npc.magAmmo[this.npc.equippedId] ?? npcStats.magSize,
        magSize: npcStats.magSize,
        nearDowned:
          this.npc.unlocked &&
          this.npc.downed &&
          this.npcRig.group.position.distanceTo(this.playerPivot.position) < 3.6,
      },
      stats: {
        ...this.stats,
        weaponKills: { ...this.stats.weaponKills },
        weaponHeadshots: { ...this.stats.weaponHeadshots },
      },
      shopTab: this.shopTab,
      isAdminDev: this.canUseDevTools(),
      devPanelOpen: this.canUseDevTools() && this.devPanelOpen,
      godMode: this.hasGodMode(),
      devFlight: this.hasFlight(),
      devNoclip: this.canUseDevTools() && this.devNoclip,
      devSpeedMult: this.getEffectiveSpeedMult(),
      devZeroCooldowns: this.hasZeroCooldowns(),
      devInfiniteAmmo: this.hasInfiniteAmmo(),
      devOneHitKill: this.hasOneHitKill(),
      devFreezeZombies: this.canUseDevTools() && (this.devFreezeZombies || this.coopAdminFreeze),
      isMobile: this.isMobile,
      controlMode: this.controlMode,
      autoFire: this.autoFire,
      aimAssist: this.aimAssist,
      thirdPerson: this.thirdPerson,
      inspectingWeapon: this.inspectAnim > 0,
      unlockedCamos: { ...this.unlockedCamos },
      weaponCamos: { ...this.weaponCamos },
      localDowned: this.localDowned,
      reviveTeammatePrompt: this.reviveTargetName
        ? { name: this.reviveTargetName, progress: this.reviveTargetProgress }
        : null,
      revivedByProgress: this.revivedByProgress
        ? { byName: this.revivedByProgress.byName, progress: this.revivedByProgress.progress }
        : null,
      coop: { ...this.coopState, players: [...this.coopState.players] },
      equippedTitle: this.equippedTitles[0] ?? null,
      equippedTitles: [...this.equippedTitles],
    });
  }

  // =========================================================================
  // EVENTS & CLEANUP
  // =========================================================================
  private clearZombies(): void {
    for (let i = 0; i < this.zombies.length; i++) {
      this.scene.remove(this.zombies[i].rig.group);
      disposeObjectSafe(this.zombies[i].rig.group);
    }
    this.zombies = [];
    for (let i = 0; i < this.dyingZombies.length; i++) {
      this.scene.remove(this.dyingZombies[i].group);
      disposeObjectSafe(this.dyingZombies[i].group);
    }
    this.dyingZombies = [];
    this.spawnQueue = [];
  }

  private clearEntities(): void {
    this.clearZombies();
    for (let i = 0; i < this.projectiles.length; i++) {
      this.scene.remove(this.projectiles[i].mesh);
      this.disposeTransientObject(this.projectiles[i].mesh);
    }
    this.projectiles = [];
    for (let i = 0; i < this.fxList.length; i++) {
      this.scene.remove(this.fxList[i].mesh);
      this.disposeTransientObject(this.fxList[i].mesh);
    }
    this.fxList = [];
    for (let i = 0; i < this.pickups.length; i++) {
      this.scene.remove(this.pickups[i].mesh);
      disposeObjectSafe(this.pickups[i].mesh);
    }
    this.pickups = [];
    for (let i = 0; i < this.mines.length; i++) {
      this.scene.remove(this.mines[i].mesh);
      disposeObjectSafe(this.mines[i].mesh);
    }
    this.mines = [];
    for (let i = 0; i < this.turrets.length; i++) {
      this.scene.remove(this.turrets[i].rig.group);
      disposeObjectSafe(this.turrets[i].rig.group);
    }
    this.turrets = [];
    this.damageNumbers = [];
    this.clearFloatingDamage();
    this.comboCredits = 0;
    this.comboScore = 0;
    this.comboKills = 0;
    this.comboDisplayTimer = 0;
    this.comboResetTimer = 0;
    this.hitArcs = [];
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.docsCoverActive) return;
    if (!this.externalGateActive) this.sfx.init();
    if (
      this.controlMode === 'auto' &&
      this.isMobile &&
      !this.mobileCustomizerOpen &&
      performance.now() - this.lastTouchTime > 600
    ) {
      this.switchAutoToPc();
    }

    // Exclusive Admin Developer shortcuts (F9 or triple-press backtick `) — ONLY Itztathim
    if (e.code === 'F9') {
      if (this.canUseDevTools()) {
        e.preventDefault();
        this.devTogglePanel();
      }
      return;
    }

    if (e.code === 'Backquote') {
      if (!this.canUseDevTools()) return;
      const now = performance.now();
      this.backtickTimes = this.backtickTimes.filter((t) => now - t < 1100);
      this.backtickTimes.push(now);
      if (this.backtickTimes.length >= 3) {
        this.backtickTimes = [];
        this.devTogglePanel();
      }
      return;
    }

    if (this.devPanelOpen) {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.devTogglePanel(false);
      }
      return;
    }

    this.keys.add(e.code);

    if (e.code === 'KeyP' || (e.code === 'Escape' && this.screen !== 'menu' && this.screen !== 'gameover')) {
      this.togglePause();
      return;
    }

    if (e.code === 'KeyB' && (this.screen === 'playing' || this.screen === 'shop')) {
      if (this.screen === 'shop') this.resumeGame();
      else this.openShop();
      return;
    }

    if (e.code === 'KeyN' && (this.screen === 'playing' || this.screen === 'npc')) {
      if (this.screen === 'npc') this.resumeGame();
      else this.openNpcMenu();
      return;
    }

    if (this.screen !== 'playing') return;

    const wepByKey: Record<string, WeaponId> = {
      Digit1: 'p17',
      Digit2: 'deagle',
      Digit3: 'carbine',
      Digit4: 'smg',
      Digit5: 'shotgun',
      Digit6: 'rifle',
      Digit7: 'autoshotgun',
      Digit8: 'sniper',
      Digit9: 'lmg',
      Digit0: 'rpg',
      Minus: 'railgun',
    };
    if (wepByKey[e.code]) this.equipWeapon(wepByKey[e.code]);
    else if (e.code === 'KeyR') this.startReload();
    else if (e.code === 'KeyC') this.isAds = !this.isAds;
    else if (e.code === 'KeyG') this.throwGrenade();
    else if (e.code === 'KeyE') this.interactNearestDoor();
    else if (e.code === 'KeyU') this.upgradeNearestDoor();
    else if (e.code === 'KeyV') this.toggleDeployPreview('mine');
    else if (e.code === 'KeyX') this.toggleDeployPreview('turret');
    else if (e.code === 'KeyT') this.activateEquippedAbility();
    else if (e.code === 'KeyY') this.tryUseMysteryBox();
    else if (e.code === 'KeyZ') this.triggerMeleeShove();
    else if (e.code === 'KeyJ') this.triggerOrbitalEmp();
    else if (e.code === 'KeyK') this.triggerBatchRush();
    else if (e.code === 'KeyF') {
      if (!e.repeat) {
        this.fFireDown = true;
        this.sfx.init();
        if (this.deployPreview) this.placeDeployPreview();
        else if (this.currentWeapon !== 'railgun') this.attemptShoot();
      }
    } else if (e.code === 'KeyL') {
      this.toggleFlashlight();
    } else if (e.code === 'KeyI') {
      if (!e.repeat) this.inspectWeapon();
    } else if (e.code === 'F5') {
      e.preventDefault();
      this.toggleThirdPerson();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'KeyF') this.fFireDown = false;
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.mouseDown = false;
    this.fFireDown = false;
    this.mobileFireDown = false;
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileReviveDown = false;
    this.mobileFlyDir = 0;
    this.isAds = false;
    this.dragLooking = false;
  };

  private switchAutoToPc(): void {
    if (!this.isMobile) return;
    this.isMobile = false;
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileFireDown = false;
    this.mobileReviveDown = false;
    this.showToast('Switched to PC Controls');
    this.emitHud();
  }

  private onTouchDetect = (): void => {
    this.lastTouchTime = performance.now();
    if (this.controlMode === 'auto' && !this.isMobile && !this.mobileCustomizerOpen) {
      this.isMobile = true;
      this.mouseDown = false;
      this.fFireDown = false;
      this.keys.clear();
      this.exitPointerLock();
      this.emitHud();
    }
  };

  private onPointerDetect = (e: PointerEvent): void => {
    if (!this.docsCoverActive && !this.externalGateActive) {
      this.sfx.init();
    }
    if (e.pointerType === 'touch') {
      this.onTouchDetect();
      return;
    }
    if (
      e.pointerType === 'mouse' &&
      this.controlMode === 'auto' &&
      this.isMobile &&
      !this.mobileCustomizerOpen
    ) {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-keep-mobile="true"]')) return;
      this.switchAutoToPc();
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (
      this.controlMode === 'auto' &&
      this.isMobile &&
      !this.mobileCustomizerOpen &&
      performance.now() - this.lastTouchTime > 700
    ) {
      const target = e.target as HTMLElement | null;
      if (!target?.closest?.('[data-keep-mobile="true"]')) {
        this.switchAutoToPc();
      }
    }
    if (this.isMobile) return;
    if (this.screen !== 'playing' || this.devPanelOpen) return;
    if (e.target !== this.renderer.domElement) return;
    this.sfx.init();
    if (!this.pointerLocked) this.requestPointerLock();

    if (e.button === 0) {
      this.mouseDown = true;
      if (this.deployPreview) this.placeDeployPreview();
      else if (this.currentWeapon !== 'railgun') this.attemptShoot();
    } else if (e.button === 2) {
      if (this.deployPreview) {
        this.cancelDeployPreview();
        this.emitHud();
      } else {
        this.isAds = true;
      }
    } else if (e.button === 1) {
      this.dragLooking = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDown = false;
    if (e.button === 2) this.isAds = false;
    if (e.button === 1) this.dragLooking = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.isMobile) return;
    if (this.screen !== 'playing' || this.devPanelOpen) return;
    const sens = this.isAds ? 0.0014 : 0.0022;
    let dmx = 0;
    let dmy = 0;
    if (this.pointerLocked) {
      dmx = e.movementX;
      dmy = e.movementY;
      this.yaw -= dmx * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dmy * sens, -Math.PI / 2 + 0.08, Math.PI / 2 - 0.08);
    } else if (this.dragLooking || e.buttons === 1 || e.target === this.renderer.domElement) {
      const rawDx = e.clientX - this.lastMouseX;
      const rawDy = e.clientY - this.lastMouseY;
      if (Math.abs(rawDx) < 140 && Math.abs(rawDy) < 140) {
        dmx = rawDx * 1.45;
        dmy = rawDy * 1.45;
        this.yaw -= dmx * sens;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dmy * sens, -Math.PI / 2 + 0.08, Math.PI / 2 - 0.08);
      }
    }
    const swayScale = this.isAds ? 0.00018 : 0.00055;
    this.weaponSwayX = THREE.MathUtils.clamp(this.weaponSwayX - dmx * swayScale, -0.045, 0.045);
    this.weaponSwayY = THREE.MathUtils.clamp(this.weaponSwayY + dmy * swayScale, -0.035, 0.035);
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.screen !== 'playing' || this.devPanelOpen) return;
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.screen === 'playing' && !this.devPanelOpen) e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    const wasLocked = this.pointerLocked;
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (
      wasLocked &&
      !this.pointerLocked &&
      this.screen === 'playing' &&
      !this.isMobile &&
      !this.docsCoverActive &&
      !this.devPanelOpen &&
      !(this.isCoopActive() && this.coopState.pausedBy)
    ) {
      this.togglePause();
      return;
    }
    this.emitHud();
  };

  private onResize = (): void => {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.controlMode === 'auto') {
      const detected = detectIsMobileDevice();
      if (detected !== this.isMobile) {
        this.isMobile = detected;
        if (this.isMobile) this.exitPointerLock();
        this.emitHud();
      }
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', this.onPointerDetect, true);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('touchstart', this.onTouchDetect, { passive: true });
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.onPointerDetect, true);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('touchstart', this.onTouchDetect);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.clearEntities();
    this.cancelDeployPreview();
    this.weaponRig?.dispose?.();
    this.npcWeaponRig?.dispose?.();
    disposeObjectSafe(this.scene);
    this.sharedEngineGeos.forEach((g) => g.dispose());
    this.sharedEngineMats.forEach((m) => m.dispose());
    this.particleMatCache.clear();
    this.sfx.dispose();
    this.net.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
