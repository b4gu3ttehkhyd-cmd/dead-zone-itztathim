import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  computeElevationRampWaypoint,
  computePerimeterDoorWaypoint,
  getConnectedRampGoals,
  MEME_WEAPONS_VFX,
  POOP_GUN_VFX,
  PROJECTILE_SIM_VFX,
  RAILGUN_SIM_VFX,
  SECTOR_SIM_THEMES,
  segmentIntersectsAABB3D,
  WEAPON_THEME_PROFILES,
} from './tacticalTheme';
import {
  computeFlashlightHorrorFlicker,
  computeSconceFlicker,
  evaluateFlashlightSputterBurst,
} from './horrorAtmosphere';
import {
  MAX_EQUIPPED_WEAPONS,
  buildDefaultHotbarFromOwned,
  equipWeaponToHotbarSlot,
  getHotbarSlotIndexFromKeyCode,
  sanitizeEquippedHotbar,
  swapHotbarSlots,
  unequipWeaponFromHotbar,
} from './weaponInventory';
import {
  ABILITIES,
  AbilityId,
  AMMO_MODS,
  AmmoModId,
  ARMOR_ORDER,
  ARMOR_TIERS,
  ArmorId,
  AudioCategory,
  BIO_PERKS,
  BioPerkId,
  BARRICADE_COST_TEAM_POINTS,
  BARRICADE_MAX_HP,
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
  detectIsLowEndDevice,
  detectIsMobileDevice,
  resolveGraphicsProfile,
  DirectionalThreatArc,
  FLIGHT_COOLDOWN_MAX_LV,
  GraphicsMode,
  ThemeMode,
  FLIGHT_COOLDOWN_REDUCTION_PER_LV,
  getAbilityCooldown,
  getFlightCooldownUpgradeCost,
  getMapHalfExtent,
  getMapStageForWave,
  getWeaponMasteryProgress,
  getWeaponMasteryRank,
  HudSnapshot,
  isAdminDeveloper,
  LOOT_TEAM_POINTS,
  MAP_NAMES,
  MAP_PREP_DURATION_SEC,
  MapStage,
  MYSTERY_POOL,
  NPC_ARMOR_SHOP,
  NPC_REVIVE_COST,
  NPC_UNLOCK_COST,
  NpcUpgradeStat,
  PersistentStats,
  PlayerCamosData,
  PlayerTitleId,
  RANDOM_EVENT_DURATION,
  RANDOM_EVENT_ORDER,
  RANDOM_EVENTS,
  RandomEventId,
  RandomEventState,
  sanitizePlayerTitles,
  SavedCoopPlayerSnapshot,
  SavedRunSnapshot,
  ShopTab,
  TEAM_POINTS_START,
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
import { buildWorldMaps, ExplosiveBarrel, FlowFieldNav, InteractiveDoor, WorldMaps, WorldTrap, ZipLine } from './maps';
import { loadWeaponGlb, WEAPON_GLB } from './weaponAssets';
import {
  animateSwatNameplate,
  BarricadeRig,
  buildWeaponViewmodel,
  createBarricadeMesh,
  buildZombieMesh,
  createMineMesh,
  createHealingTurretMesh,
  createPickupModel,
  createSquadMateMesh,
  createSwatPlayerMesh,
  createTurretMesh,
  disposeObjectSafe,
  HealingTurretRig,
  resetZombieRigForPool,
  setZombieRigHitFlash,
  SquadMateRig,
  SwatPlayerRig,
  TurretRig,
  updateSwatNameplate,
  updateZombieEyeShaders,
  WeaponViewRig,
  ZombieRig,
} from './models';
import {
  computeSafeCoopPlayerCount,
  selectCoopTeammatesForSave,
  shouldAcceptCoopLoadoutWhileAwaitingRestore,
} from './coopSaveUtils';
import {
  appendChatMessageIdempotent,
  mergeChatHistory,
  sanitizeChatText,
} from './coopChatUtils';
import {
  AdminPlayerGiftPayload,
  AdminWorldActionPayload,
  CoopChatMessage,
  MultiplayerLobbyState,
  NetBarricadeSnap,
  NetHealingTurretSnap,
  NetMineSnap,
  NetTurretSnap,
  NetZombieSnap,
  RemotePlayerNetState,
  ServerToClientMsg,
  SWAT_BADGE_COLORS,
  WorldSnapshotPayload,
} from './multiplayerTypes';
import { CoopNetClient } from './netClient';
import { zombieFogVisible, zombiePoseDue } from './zombieLod';
import { attachZombieModel, selectNearestZombieModels, zombieModelCap, type ZombieModelInstance } from './zombieModels';
import { WeatherSystem } from './weather';
import { attachPlayerModel, PlayerModelInstance } from './playerModels';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  computeAdaptiveSyncIntervals,
  computeExtrapolationLeadSec,
  estimateJitterSafeVelocity,
  shouldFlushWorldSnapshot,
} from './netSyncUtils';
import { ExplosionSoundKind, SoundEngine } from './sound';
import { BLOOM_TEXTURES, createBloomHalo, getBloodPoolTexture } from './textures';
import {
  computeRunningCameraShake,
  computeSurvivorRigPose,
  computeZombieHorrorPose,
  createEmptyRunningCameraShake,
  createEmptySurvivorPose,
  createEmptyZombiePose,
  selectBloodParticleHex,
} from './horrorAnimation';
import {
  addRecoilImpulse,
  compensateRecoil,
  createRecoilState,
  RecoilState,
  resetRecoilState,
  stepRecoil,
} from './recoil';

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
  screamTimer?: number;
  leapTime: number;
  leapDur: number;
  burnFxCd: number;
  clientVelX?: number;
  clientVelZ?: number;
  clientNetMs?: number;
  hostSnapPrevX?: number;
  hostSnapPrevZ?: number;
  hostSnapPrevMs?: number;
  cachedHasLOS?: boolean;
  losTargetKey?: string;
}

interface DyingZombie {
  group: THREE.Group;
  rig?: ZombieRig;
  vel: THREE.Vector3;
  fallDirX: number;
  fallDirZ: number;
  spinY: number;
  life: number;
  maxLife: number;
}

interface Projectile {
  kind:
    | 'rocket'
    | 'grenade'
    | 'acid'
    | 'npc_rocket'
    | 'poop'
    | 'npc_poop'
    | 'chicken'
    | 'npc_chicken'
    | 'jupiter'
    | 'npc_jupiter';
  mesh: THREE.Object3D;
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
  beamShrink?: boolean;
  baseScaleX?: number;
  baseScaleZ?: number;
  fade?: boolean;
  fadeMats?: THREE.Material[];
  easeOut?: boolean;
  vel?: THREE.Vector3;
  spinVel?: THREE.Vector3;
  gravity?: number;
  light?: THREE.PointLight;
  initialLightIntensity?: number;
}

interface PickupEntity {
  id: number;
  type: 'medkit' | 'rapid' | 'instakill' | 'double' | 'nuke' | 'ammo' | 'loot';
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
  velX: number;
  velY: number;
  velZ: number;
  lastNetMs: number;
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
  mapStage: MapStage;
  pendingLocalUntil?: number;
  placedAt?: number;
  resentOnce?: boolean;
}

interface TurretEntity {
  id: string;
  ownerId: string;
  rig: TurretRig;
  pos: THREE.Vector3;
  mapStage: MapStage;
  fireCd: number;
  flashTimer: number;
  heat: number;
  overheated: boolean;
  targetYaw: number;
  cachedTargetId?: number;
  pendingLocalUntil?: number;
  placedAt?: number;
  resentOnce?: boolean;
}

interface BarricadeEntity {
  id: string;
  ownerId: string;
  rig: BarricadeRig;
  pos: THREE.Vector3;
  ry: number;
  mapStage: MapStage;
  hp: number;
  maxHp: number;
  pendingLocalUntil?: number;
  placedAt?: number;
  resentOnce?: boolean;
  lastHitFxAt?: number;
}

interface HealingTurretEntity {
  id: string;
  ownerId: string;
  rig: HealingTurretRig;
  pos: THREE.Vector3;
  mapStage: MapStage;
  hp: number;
  maxHp: number;
  disabled: boolean;
  animTime: number;
  healFxAccum: number;
  lastHitFxAt?: number;
  losKey?: string;
  pendingLocalUntil?: number;
  placedAt?: number;
  resentOnce?: boolean;
}

export class DeadZoneEngine {
  private container: HTMLElement;
  private radarCanvas: HTMLCanvasElement | null = null;
  private fullMapCanvas: HTMLCanvasElement | null = null;
  private minimapMode: 'follow' | 'full' = 'follow';
  private minimapExpanded = false;
  private zombieClusters: Array<{ x: number; z: number; count: number; radius: number; hasBoss: boolean }> = [];
  private clusterUsed = new Uint8Array(512);
  private zombieClusterStats = { clusterCount: 0, largestCluster: 0, bossCount: 0 };
  private dmgLayer: HTMLElement | null = null;
  private radarTick = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private playerPivot = new THREE.Group();
  private weaponHolder = new THREE.Group();
  private flashlightRig = new THREE.Group();
  private weaponRig: WeaponViewRig | null = null;
  private weaponSwapToken = 0;
  private muzzleFlashGroup = new THREE.Group();
  private muzzleCoreMat!: THREE.MeshBasicMaterial;
  private muzzleWireMat!: THREE.LineBasicMaterial;
  private muzzleHaloSprite!: THREE.Sprite;
  private muzzleFlashTimer = 0;
  private flashlight: THREE.SpotLight;
  private flashlightTarget = new THREE.Object3D();
  private flashlightBeamMesh: THREE.Mesh;
  private flashlightBeamMat: THREE.MeshBasicMaterial;

  private world: WorldMaps;
  private sfx = new SoundEngine();

  private rafId = 0;
  private swGlTimerId: number | null = null;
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
  private hasLastMouse = false;
  private pointerLockIgnoreUntil = 0;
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
  private isLowEnd = detectIsLowEndDevice();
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
  private mobileSprintDown = false;
  private mobileReviveDown = false;
  private mobileSensitivity = 1.0;
  private mobileCustomizerOpen = false;
  private lastTouchTime = 0;
  private lightQuality = 75;
  private dynamicLights = true;
  // PC Max vs Chromebook graphics (itztathim 2026-12-31): same codebase, auto-detect + manual toggle.
  private graphicsMode: GraphicsMode = (() => {
    try {
      const v = window.localStorage.getItem('dz3d_graphics_mode_v1');
      return v === 'pcmax' || v === 'chromebook' ? v : 'auto';
    } catch { return 'auto'; }
  })();
  private pcMaxActive = false;
  private realisticActive = false;
  // Theme switch: auto (device) / cartoon light / realistic PC Max.
  private playerGender: 'male' | 'female' = (() => { try { return window.localStorage.getItem('dz3d_player_gender_v1') === 'female' ? 'female' : 'male'; } catch { return 'male'; } })();
  private themeMode: ThemeMode = (() => {
    try {
      const v = window.localStorage.getItem('dz3d_theme_mode_v1');
      return v === 'cartoon' || v === 'realistic' ? v : 'auto';
    } catch { return 'auto'; }
  })();
  private realisticProps: THREE.Group | null = null;
  private realisticPropsLoaded = false;
  private playerModels = new WeakMap<SwatPlayerRig, { inst: PlayerModelInstance | null; seed: string; badge: number; realistic: boolean; gender?: 'male'|'female'; token: number }>();
  private composer: EffectComposer | null = null;
  private wetStreet: Reflector | null = null;
  private pcMaxProps: THREE.Group | null = null;
  private pcMaxPropsLoaded = false;
  private dayCyclePhase = 0.16;
  private currentNightFactor = 0;

  private wave = 1;
  private mapStage: MapStage = 1;
  private spawnQueue: ZombieTypeKey[] = [];
  private spawnTimer = 0;
  private waveDelayTimer = 0;
  private mapPrepTimer = 0;
  private mapPrepLastBeepSec = 0;
  private pendingOpeningBurst = false;
  private pendingRandomEventWave = 0;
  private nextEntityId = 1;

  private credits = 200;
  private teamPoints = TEAM_POINTS_START;
  private weatherState: NonNullable<WorldSnapshotPayload['weather']> = { kind: 'fog', seed: 1337, intensity: 0.6, windX: 0.4, windZ: 0.1, startedAtWave: 1 };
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
  private equippedHotbar: WeaponId[] = ['p17'];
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
  private cAdsDownAt = 0;
  private cAdsWasActive = false;
  private recoilOffset = 0;
  private recoilState: RecoilState = createRecoilState();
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
  private abilityUpgrades: Record<AbilityId, number> = { freeze: 0, heal: 0, speed: 0, overdrive: 0, flight: 0 };
  private flightCooldownLv = 0;
  private abilityActiveId: AbilityId | null = null;
  private abilityActiveTimer = 0;
  private abilityCooldownTimer = 0;

  // Deployables
  private minesOwned = 0;
  private turretsOwned = 0;
  private healingTurretsOwned = 0;
  private barricadesOwned = 1;
  private mines: MineEntity[] = [];
  private turrets: TurretEntity[] = [];
  private healingTurrets: HealingTurretEntity[] = [];
  private barricades: BarricadeEntity[] = [];
  private deployPreview: 'mine' | 'turret' | 'healingTurret' | 'barricade' | null = null;
  private katanaGroup = new THREE.Group();
  private lastTouchedBarricade: BarricadeEntity | null = null;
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
  private activeRandomEvent: RandomEventState | null = null;
  private lastRandomEventId: RandomEventId | null = null;
  private flashlightOn = true;
  private nearestEnemyDist = Infinity;
  private deterrentMusicActive = false;
  private deterrentMusicHold = 0;
  private horrorFlicker = 1;
  private readonly flashlightBaseIntensity = 166;
  private flashlightFlickerTimer = 0;
  private flashlightFlickerDur = 0;
  private flashlightFlickerSeed = 1.3;
  private nextFlashlightFlickerCd = 5.5;
  private monsterScreamCd = 4.5;
  private autoRushEnabled = false;
  private kHoldActive = false;
  private kHoldTimer = 0;
  private autoRushDrainAccum = 0;
  private static readonly AUTO_RUSH_HOLD_SEC = 5.0;
  private padVelX = 0;
  private padVelZ = 0;
  private jumpPadCd = 0;
  private zipLineCd = 0;
  private zipDismountKeyWasDown = false;
  private readonly trapActiveSec = 10;
  private readonly trapCooldownSec = 30;
  private readonly globalTrapCooldownSec = 12;
  private globalTrapCooldown = 0;
  private adaptivePixelRatio = 1;
  private adaptiveFpsAccum = 0;
  private adaptiveFpsFrames = 0;
  private fpsEmergencyStepDown = false;
  private lightUpdateTick = 0;
  private lastLightStage: MapStage | 0 = 0;
  private simTick = 0;
  private containerW = 1280;
  private containerH = 720;
  private lastEmittedScreen: HudSnapshot['screen'] | null = null;
  private lastEmittedPointerLocked: boolean | null = null;
  private readonly poolTopDist = [Infinity, Infinity, Infinity, Infinity];
  private readonly poolTopX = [0, 0, 0, 0];
  private readonly poolTopY = [0, 0, 0, 0];
  private readonly poolTopZ = [0, 0, 0, 0];
  private readonly poolTopColor = [0xffffff, 0xffffff, 0xffffff, 0xffffff];
  private readonly poolTopRange = [20, 20, 20, 20];
  private readonly poolTopDecay = [1.25, 1.25, 1.25, 1.25];
  private readonly poolTopIntensity = [0, 0, 0, 0];
  private readonly healingTurretFlowFields = new Map<
    string,
    { field: FlowFieldNav; x: number; y: number; z: number; mapStage: MapStage; bakeGen: number }
  >();
  private activeZipLine: {
    line: ZipLine;
    fromEnd: boolean;
    progress: number;
    totalDist: number;
  } | null = null;
  private docsCoverActive = false;
  private thunderTimer = 18;
  private activeProfileUid: string | null = null;
  private equippedTitles: PlayerTitleId[] = [];
  private activeSaveId = '';
  private currentRunHasSaved = false;
  private missionFailSaveDeleted = false;
  private activeRunMode: 'solo' | 'coop' = 'solo';
  private knownCoopPlayerIds = new Set<string>();
  private pausedNetSyncAccum = 0;
  private externalGateActive = true;
  private remoteCoopLoadouts = new Map<string, SavedCoopPlayerSnapshot>();
  private pendingRestoredCoopPlayers = new Map<string, SavedCoopPlayerSnapshot>();
  private restoredCoopClientIds = new Set<string>();
  private awaitingCoopRestoreAckIds = new Set<string>();
  private pendingIncomingCoopRestore: SavedCoopPlayerSnapshot | null = null;
  private appliedCoopRestoreThisMatch = false;
  private lastCoopLoadoutSentAt = 0;
  private lastCoopLoadoutSig = '';
  private coopRunId: string | null = null;
  private coopPeakPlayers = new Map<string, CoopLeaderboardPlayer>();
  private cloudCallbacks: {
    onProfileChanged?: (stats: PersistentStats, camos: PlayerCamosData) => void;
    onAutoSaveRun?: (snapshot: SavedRunSnapshot) => void;
    onRunEnded?: (
      stats: PersistentStats,
      camos: PlayerCamosData,
      wasSolo: boolean,
      failedSaveId?: string | null,
      hadSavedRun?: boolean
    ) => void;
    onCoopLeaderboardSync?: (entry: CoopLeaderboardEntry) => void;
  } = {};

  private generateSaveId(): string {
    return `save_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  private generateDeployId(prefix: 'turret' | 'mine' | 'healingTurret' | 'barricade'): string {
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

  private countOwnedHealingTurrets(): number {
    let n = 0;
    for (let i = 0; i < this.healingTurrets.length; i++) {
      if (this.isLocallyOwnedDeployable(this.healingTurrets[i].ownerId)) n++;
    }
    return n;
  }

  private countOwnedBarricades(): number {
    let n = 0;
    for (let i = 0; i < this.barricades.length; i++) {
      if (this.isLocallyOwnedDeployable(this.barricades[i].ownerId)) n++;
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
  private floatingDmgPool: Array<{
    el: HTMLDivElement;
    worldPos: THREE.Vector3;
    velY: number;
    life: number;
    maxLife: number;
  }> = [];
  private hitArcs: { sx: number; sz: number; alpha: number }[] = [];

  // Entities
  private zombies: ZombieEntity[] = [];
  private zombieModels = new WeakMap<object, ZombieModelInstance | null>();
  private zombieModelTick = 0;
  private weatherSystem: WeatherSystem | null = null;
  private dyingZombies: DyingZombie[] = [];
  private zombieRigPool = new Map<string, ZombieRig[]>();
  private zombieRigPoolTotal = 0;
  private projectiles: Projectile[] = [];
  private fxList: TransientFx[] = [];
  private pickups: PickupEntity[] = [];
  private static readonly MAX_BLOOD_POOLS = 32;
  private bloodPools: Array<{ mesh: THREE.Mesh; mapStage: MapStage; targetScale: number; age: number }> = [];
  private bloodPoolCursor = 0;
  private readonly bloodPoolGeo = new THREE.PlaneGeometry(1, 1);
  private bloodPoolMat: THREE.MeshStandardMaterial | null = null;
  private readonly zombiePoseScratch = createEmptyZombiePose();
  private readonly survivorPoseScratch = createEmptySurvivorPose();
  private readonly runShakeScratch = createEmptyRunningCameraShake();
  private smoothRunX = 0;
  private smoothRunY = 0;
  private smoothRunPitch = 0;
  private smoothRunRoll = 0;

  // Shared VFX geometries/materials (Tactical Crimson-Obsidian Simulation / Vector-Wireframe aesthetic)
  private readonly shellBrassGeo = new THREE.BoxGeometry(0.013, 0.013, 0.036);
  private readonly shellShotgunGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.048, 6);
  private readonly shellBrassMat = new THREE.MeshStandardMaterial({
    color: 0x241013,
    emissive: 0xe62e2e,
    emissiveIntensity: 0.9,
    metalness: 0.85,
    roughness: 0.25,
  });
  private readonly shellRedMat = new THREE.MeshStandardMaterial({
    color: 0xe62e2e,
    emissive: 0x991b1b,
    emissiveIntensity: 0.78,
    metalness: 0.55,
    roughness: 0.3,
  });
  private readonly particleGeo = new THREE.OctahedronGeometry(0.095, 0);
  private readonly beamUnitGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  private readonly explosionCoreGeo = new THREE.OctahedronGeometry(0.62, 0);
  private readonly explosionOrbGeo = new THREE.OctahedronGeometry(0.88, 1);
  private readonly explosionOrbWireGeo = new THREE.EdgesGeometry(this.explosionOrbGeo);
  private readonly explosionRingGeo = new THREE.TorusGeometry(0.8, 0.11, 6, 6);
  private readonly impactRingGeo = new THREE.RingGeometry(0.08, 0.145, 4);
  private readonly smokeGeo = new THREE.OctahedronGeometry(0.45, 0);
  private readonly acidOrbGeo = new THREE.OctahedronGeometry(0.22, 0);
  private readonly rocketGeo = new THREE.ConeGeometry(0.095, 0.42, 6);
  private readonly rocketBodyGeo = new THREE.CylinderGeometry(0.072, 0.052, 0.26, 6);
  private readonly rocketWireGeo = new THREE.EdgesGeometry(this.rocketGeo);
  private readonly npcRocketGeo = new THREE.OctahedronGeometry(0.16, 0);
  private readonly grenadeGeo = new THREE.OctahedronGeometry(0.15, 0);
  private readonly grenadeWireGeo = new THREE.EdgesGeometry(this.grenadeGeo);
  private readonly railVentGeo = new THREE.OctahedronGeometry(0.068, 0);
  private readonly railFlashGeo = new THREE.OctahedronGeometry(0.68, 0);
  private readonly railDomeGeo = new THREE.OctahedronGeometry(0.88, 1);
  private readonly railDomeWireGeo = new THREE.EdgesGeometry(this.railDomeGeo);
  private readonly railGroundTorusGeo = new THREE.TorusGeometry(0.92, 0.125, 6, 6);
  private readonly railTiltedTorusGeo = new THREE.TorusGeometry(0.76, 0.085, 6, 6);
  private readonly shoveArcGeo = new THREE.TorusGeometry(0.88, 0.065, 6, 12, Math.PI * 0.78);
  private readonly bossRingGeo = new THREE.TorusGeometry(0.9, 0.13, 6, 6);
  private readonly railHelixGeo = DeadZoneEngine.createUnitHelixGeo();
  private readonly acidOrbMat = new THREE.MeshBasicMaterial({ color: 0x84cc16, toneMapped: false });
  private readonly rocketHullMat = new THREE.MeshStandardMaterial({
    color: PROJECTILE_SIM_VFX.rocketHullHex,
    emissive: 0x450a0a,
    emissiveIntensity: 0.4,
    metalness: 0.78,
    roughness: 0.34,
  });
  private readonly rocketMat = new THREE.MeshStandardMaterial({
    color: PROJECTILE_SIM_VFX.rocketWarheadHex,
    emissive: 0x991b1b,
    emissiveIntensity: 0.85,
    metalness: 0.65,
    roughness: 0.28,
  });
  private readonly rocketWireMat = new THREE.LineBasicMaterial({
    color: PROJECTILE_SIM_VFX.rocketWireHex,
    toneMapped: false,
  });
  private readonly grenadeMat = new THREE.MeshStandardMaterial({
    color: PROJECTILE_SIM_VFX.grenadeHullHex,
    emissive: 0x450a0a,
    emissiveIntensity: 0.45,
    metalness: 0.75,
    roughness: 0.38,
  });
  private readonly grenadeWireMat = new THREE.LineBasicMaterial({
    color: PROJECTILE_SIM_VFX.grenadeWireHex,
    toneMapped: false,
  });
  private readonly projectileCoreMat = new THREE.MeshBasicMaterial({
    color: PROJECTILE_SIM_VFX.rocketCoreHex,
    toneMapped: false,
  });
  private readonly railHotMat = new THREE.MeshBasicMaterial({
    color: RAILGUN_SIM_VFX.beamCoreHex,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly railPrimaryMat = new THREE.MeshBasicMaterial({
    color: RAILGUN_SIM_VFX.beamPrimaryHex,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly railAuraMat = new THREE.MeshBasicMaterial({
    color: RAILGUN_SIM_VFX.beamAuraHex,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly railFlashMat = new THREE.MeshBasicMaterial({
    color: 0xfdeaea,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly railVentMat = new THREE.MeshBasicMaterial({
    color: RAILGUN_SIM_VFX.ventHex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly sharedEngineGeos = new Set<THREE.BufferGeometry>([
    this.shellBrassGeo,
    this.shellShotgunGeo,
    this.particleGeo,
    this.beamUnitGeo,
    this.railHelixGeo,
    this.explosionCoreGeo,
    this.explosionOrbGeo,
    this.explosionOrbWireGeo,
    this.explosionRingGeo,
    this.impactRingGeo,
    this.smokeGeo,
    this.acidOrbGeo,
    this.rocketGeo,
    this.rocketBodyGeo,
    this.rocketWireGeo,
    this.npcRocketGeo,
    this.grenadeGeo,
    this.grenadeWireGeo,
    this.railVentGeo,
    this.railFlashGeo,
    this.railDomeGeo,
    this.railDomeWireGeo,
    this.railGroundTorusGeo,
    this.railTiltedTorusGeo,
    this.shoveArcGeo,
    this.bossRingGeo,
    this.bloodPoolGeo,
  ]);
  private readonly sharedEngineMats = new Set<THREE.Material>([
    this.shellBrassMat,
    this.shellRedMat,
    this.acidOrbMat,
    this.rocketHullMat,
    this.rocketMat,
    this.rocketWireMat,
    this.grenadeMat,
    this.grenadeWireMat,
    this.projectileCoreMat,
    this.railHotMat,
    this.railPrimaryMat,
    this.railAuraMat,
    this.railFlashMat,
    this.railVentMat,
  ]);
  private readonly particleMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private readonly beamMatCache = new Map<number, THREE.MeshBasicMaterial>();

  // Single-draw-call pooled InstancedMesh particle system (0 per-particle allocations or scene add/remove churn)
  private static readonly MAX_PARTICLES = 160;
  private readonly particleInstMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  private particleMesh!: THREE.InstancedMesh;
  private pActiveCount = 0;
  private readonly pLife = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pPosX = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pPosY = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pPosZ = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pVelX = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pVelY = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pVelZ = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pRotX = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pRotY = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pRotZ = new Float32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pColorHex = new Uint32Array(DeadZoneEngine.MAX_PARTICLES);
  private readonly pMat4 = new THREE.Matrix4();
  private readonly pQuat = new THREE.Quaternion();
  private readonly pEuler = new THREE.Euler();
  private readonly pPosV = new THREE.Vector3();
  private readonly pScaleV = new THREE.Vector3(1, 1, 1);
  private readonly pCol = new THREE.Color();

  // Pre-allocated non-allocating explosion PointLight to prevent runtime shader compilation lag
  private readonly explosionLight = new THREE.PointLight(0xff2438, 0, 32, 1.35);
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
  private coopChat: CoopChatMessage[] = [];
  private chatTyping = false;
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
  private reviveGraceTimer = 0;
  private wasAwaitingAdminLastStand = false;
  private reviveTargetId: string | null = null;
  private reviveTargetName: string | null = null;
  private reviveTargetProgress = 0;
  private reviveSendAccum = 0;
  private revivedByProgress: { byName: string; progress: number; ttl: number } | null = null;
  private netStateAccum = 0;
  private netSnapshotAccum = 0;
  private lastWorldSnapshotSentMs = 0;
  private worldSnapshotDirty = false;
  private netStateSeq = 0;
  private netSnapshotSeq = 0;
  private netStaticSyncCounter = 0;
  private lastSentDoorsSig = '';
  private lastSentPickupsSig = '';
  private lastSentTurretsSig = '';
  private lastSentMinesSig = '';
  private lastSentHealingTurretsSig = '';
  private lastSentBarricadesSig = '';
  private lastSentPlayerStateSig = '';
  private lastSentPlayerStateAt = 0;
  private lastVelSampleX = 0;
  private lastVelSampleY = 0;
  private lastVelSampleZ = 0;
  private lastVelSampleMs = 0;
  private lastSyncedBossMusicState: boolean | null = null;
  private flowUpdateAccum = 99;
  private lastFlowX = 999;
  private lastFlowY = 0;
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
  private readonly turretSnapScratch = new Map<string, NetTurretSnap>();
  private readonly mineSnapScratch = new Map<string, NetMineSnap>();
  private readonly healingTurretSnapScratch = new Map<string, NetHealingTurretSnap>();
  private readonly barricadeSnapScratch = new Map<string, NetBarricadeSnap>();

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
        this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|WARP|Basic Render/i.test(rendererStr);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      this.isSoftwareGl = false;
    }

    this.pcMaxActive = this.resolvePcMax();
    this.realisticActive = this.resolveRealistic();
    this.scene = new THREE.Scene();
    this.containerW = Math.max(1, container.clientWidth || window.innerWidth);
    this.containerH = Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(72, this.containerW / this.containerH, 0.05, this.pcMaxActive ? 280 : 175);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && (this.pcMaxActive || (!this.isMobile && !this.isLowEnd)),
      powerPreference: 'high-performance',
    });
    this.adaptivePixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, this.pcMaxActive ? 2.0 : 1.0);
    this.renderer.setPixelRatio(this.adaptivePixelRatio);
    this.renderer.setSize(this.containerW, this.containerH);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.pcMaxActive ? 1.02 : 0.86;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isMobile;
    this.renderer.shadowMap.type = this.pcMaxActive ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    this.renderer.shadowMap.autoUpdate = this.pcMaxActive; // PC Max: dynamic shadows every frame
    this.renderer.shadowMap.needsUpdate = true;
    container.appendChild(this.renderer.domElement);

    // Pre-bake very low-intensity reflections so metal guns glint slightly without brightening pitch-dark surroundings
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
      this.scene.environmentIntensity = 0.07;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // Fallback safely to analytical lighting if PMREM is unavailable
    }

    // Player rig & camera
    this.playerPivot.position.set(0, 0, 12);
    this.camera.position.set(0, 1.72, 0);
    this.playerPivot.add(this.camera);
    this.scene.add(this.playerPivot);

    // Weapon holder + muzzle flash + flashlight
    this.weaponHolder.position.set(0.24, -0.22, -0.42);
    this.camera.add(this.weaponHolder);

    // Katana melee viewmodel: Antique Katana 01 by Tal Swicegood (Poly Haven), CC0.
    // GLB is ~1.0m along +Y; shown only during meleeAnim swing. Silent fallback to shove arc.
    this.katanaGroup.visible = false;
    this.katanaGroup.position.set(0.28, -0.34, -0.55);
    this.camera.add(this.katanaGroup);
    new GLTFLoader().load(
      `${import.meta.env.BASE_URL || '/'}assets/tokyo/antique-katana.glb`,
      (gltf) => {
        const blade = gltf.scene;
        blade.scale.setScalar(0.85);
        blade.position.y = -0.18;
        blade.traverse((o) => { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; });
        this.katanaGroup.add(blade);
      },
      undefined,
      () => { /* optional model: melee still works without it */ }
    );

    // Realistic warm gunpowder muzzle flash (zero sci-fi crimson wireframes or crystals)
    this.muzzleCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffebb8,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.muzzleWireMat = new THREE.LineBasicMaterial({
      color: 0xff9e3d,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const flashConeGeo = new THREE.ConeGeometry(0.068, 0.28, 7);
    const flashCone = new THREE.Mesh(flashConeGeo, this.muzzleCoreMat);
    flashCone.rotation.x = -Math.PI / 2;
    flashCone.position.z = -0.13;
    const flashBurst = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 7, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffae47,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    flashBurst.scale.set(1.25, 1.25, 1.8);
    flashBurst.position.z = -0.05;
    this.muzzleHaloSprite = createBloomHalo(BLOOM_TEXTURES.amber, 0.48, 0.82);
    this.muzzleFlashGroup.add(flashCone, flashBurst, this.muzzleHaloSprite);
    this.muzzleFlashGroup.visible = false;
    this.weaponHolder.add(this.muzzleFlashGroup);

    // Weapon-mounted high-lumen survival-horror tactical flashlight: swings 1:1 with the gun and cuts a bright, wide, long-reach beam through pitch darkness
    this.flashlightRig.position.copy(this.weaponHolder.position);
    this.flashlight = new THREE.SpotLight(0xf2f8ff, this.flashlightBaseIntensity, 118, Math.PI / 2.95, 0.72, 0.92);
    this.flashlight.position.set(0.035, -0.015, -0.24);
    this.flashlightTarget.position.set(0, -0.02, -32);
    this.flashlightBeamMat = new THREE.MeshBasicMaterial({
      color: 0xe2f0fa,
      transparent: true,
      opacity: 0.062,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const beamGeo = new THREE.ConeGeometry(3.25, 14.8, 12, 1, true);
    beamGeo.translate(0, -7.4, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.flashlightBeamMesh = new THREE.Mesh(beamGeo, this.flashlightBeamMat);
    this.flashlightBeamMesh.position.set(0.035, -0.015, -0.32);
    this.flashlightBeamMesh.rotation.set(0, 0, 0);
    this.flashlightBeamMesh.frustumCulled = false;
    this.flashlightRig.add(this.flashlight, this.flashlightTarget, this.flashlightBeamMesh);
    this.camera.add(this.flashlightRig);
    this.flashlight.target = this.flashlightTarget;

    // Build all maps & restore saved lighting preferences
    this.loadLightingPrefs();
    this.world = buildWorldMaps(this.scene, this.renderer);
    this.world.setLightQuality(this.lightQuality);
    this.currentNightFactor = this.world.updateDayNight(this.dynamicLights ? this.dayCyclePhase : 0.72);
    if (this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = false;
      this.world.dirLight.castShadow = false;
    }
    this.applyGraphicsMode();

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
    this.refreshPlayerModel(this.localSwatRig, this.coopState.selfId || 'local', SWAT_BADGE_COLORS[0]);
    this.scene.add(this.explosionLight);

    // Pre-allocate single-draw-call InstancedMesh particle pool & initialize instanceColor once to avoid mid-wave shader recompile
    this.particleMesh = new THREE.InstancedMesh(
      this.particleGeo,
      this.particleInstMat,
      DeadZoneEngine.MAX_PARTICLES
    );
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.pCol.setHex(0xffffff);
    for (let i = 0; i < DeadZoneEngine.MAX_PARTICLES; i++) {
      this.particleMesh.setColorAt(i, this.pCol);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.particleMesh.instanceColor.needsUpdate = true;
    }
    this.particleMesh.count = 0;
    this.particleMesh.visible = false;
    this.scene.add(this.particleMesh);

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
        toneMapped: false,
      });
      this.beamMatCache.set(colorHex, mat);
      this.sharedEngineMats.add(mat);
    }
    return mat;
  }

  private createVectorRocketMesh(scale = 1.0): THREE.Group {
    const g = new THREE.Group();
    const nose = new THREE.Mesh(this.rocketGeo, this.rocketMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -0.16;
    const noseWire = new THREE.LineSegments(this.rocketWireGeo, this.rocketWireMat);
    noseWire.scale.setScalar(1.06);
    nose.add(noseWire);
    const body = new THREE.Mesh(this.rocketBodyGeo, this.rocketHullMat);
    body.rotation.x = -Math.PI / 2;
    body.position.z = 0.14;
    const thrusterCore = new THREE.Mesh(this.particleGeo, this.projectileCoreMat);
    thrusterCore.position.z = 0.29;
    thrusterCore.scale.set(0.85, 0.85, 1.5);
    g.add(nose, body, thrusterCore);
    if (scale !== 1.0) g.scale.setScalar(scale);
    return g;
  }

  private createVectorGrenadeMesh(): THREE.Group {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    const wire = new THREE.LineSegments(this.grenadeWireGeo, this.grenadeWireMat);
    wire.scale.setScalar(1.12);
    const core = new THREE.Mesh(this.particleGeo, this.projectileCoreMat);
    core.scale.setScalar(0.75);
    g.add(hull, wire, core);
    return g;
  }

  private createPoopProjectileMesh(scale = 1.0): THREE.Group {
    const g = new THREE.Group();
    const poopMat = new THREE.MeshStandardMaterial({
      color: POOP_GUN_VFX.swirlBaseHex,
      emissive: 0x261204,
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.06,
    });
    const darkPoopMat = new THREE.MeshStandardMaterial({
      color: POOP_GUN_VFX.swirlDarkHex,
      roughness: 0.42,
      metalness: 0.04,
    });
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
    const stinkWireMat = new THREE.LineBasicMaterial({
      color: POOP_GUN_VFX.stinkGreenHex,
      transparent: true,
      opacity: 0.72,
    });

    // Classic 3-tier soft-serve swirled poop stack + curly tip
    const baseCoil = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.085, 7, 12), darkPoopMat);
    baseCoil.rotation.x = Math.PI / 2;
    baseCoil.position.y = -0.11;
    const midCoil = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.072, 7, 12), poopMat);
    midCoil.rotation.x = Math.PI / 2;
    midCoil.position.y = 0.015;
    const topCoil = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.052, 6, 10), poopMat);
    topCoil.rotation.x = Math.PI / 2;
    topCoil.position.y = 0.12;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.14, 7), poopMat);
    tip.position.set(0.018, 0.21, 0);
    tip.rotation.z = -0.28;
    const coreFill = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 7), poopMat);
    coreFill.scale.set(1.05, 0.9, 1.05);
    coreFill.position.y = -0.02;

    // Hilarious slightly-derpy cartoon googly eyes facing forward (-Z)
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 7), eyeWhiteMat);
    leftEye.position.set(-0.072, 0.04, -0.165);
    const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 7), eyeWhiteMat);
    rightEye.position.set(0.075, 0.055, -0.16);
    const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), pupilMat);
    leftPupil.position.set(-0.06, 0.052, -0.212);
    const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), pupilMat);
    rightPupil.position.set(0.088, 0.042, -0.21);

    // Subtle stink-green aura ring + 2 tiny buzzing flies orbiting the projectile
    const stinkRing = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.28, 0)),
      stinkWireMat
    );
    const fly1 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 5, 5), pupilMat);
    fly1.position.set(0.27, 0.16, 0.06);
    const fly2 = new THREE.Mesh(new THREE.SphereGeometry(0.02, 5, 5), pupilMat);
    fly2.position.set(-0.26, 0.08, 0.12);

    g.add(baseCoil, midCoil, topCoil, tip, coreFill, leftEye, rightEye, leftPupil, rightPupil, stinkRing, fly1, fly2);
    if (scale !== 1.0) g.scale.setScalar(scale);
    return g;
  }

  private createChickenProjectileMesh(scale = 1.0): THREE.Group {
    const g = new THREE.Group();
    const yellowMat = new THREE.MeshStandardMaterial({
      color: MEME_WEAPONS_VFX.chickenYellowHex,
      emissive: 0x713f12,
      emissiveIntensity: 0.35,
      roughness: 0.36,
      metalness: 0.04,
    });
    const beakMat = new THREE.MeshStandardMaterial({
      color: MEME_WEAPONS_VFX.chickenBeakHex,
      roughness: 0.35,
    });
    const combMat = new THREE.MeshStandardMaterial({
      color: MEME_WEAPONS_VFX.chickenCombHex,
      roughness: 0.4,
    });
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });

    // Plump rubber chicken body + stretched screaming neck + head
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 9, 8), yellowMat);
    body.scale.set(0.85, 0.9, 1.35);
    body.position.set(0, 0, 0.14);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 0.24, 8), yellowMat);
    neck.rotation.x = Math.PI / 2;
    neck.position.set(0, 0.02, -0.05);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), yellowMat);
    head.position.set(0, 0.04, -0.2);

    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.075, 0.09), combMat);
    comb.position.set(0, 0.125, -0.19);

    // Wide-open screaming orange beak
    const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 6), beakMat);
    upperBeak.rotation.x = -Math.PI / 2 + 0.25;
    upperBeak.position.set(0, 0.055, -0.31);
    const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.1, 6), beakMat);
    lowerBeak.rotation.x = -Math.PI / 2 - 0.35;
    lowerBeak.position.set(0, 0.005, -0.3);

    // Panicked cartoon googly eyes
    const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 7), whiteMat);
    lEye.position.set(-0.058, 0.068, -0.24);
    const rEye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 7, 7), whiteMat);
    rEye.position.set(0.058, 0.072, -0.24);
    const lPupil = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), pupilMat);
    lPupil.position.set(-0.065, 0.075, -0.275);
    const rPupil = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), pupilMat);
    rPupil.position.set(0.052, 0.065, -0.278);

    // Flapping side wings & dangling feet
    const wingGeo = new THREE.BoxGeometry(0.24, 0.03, 0.12);
    const lWing = new THREE.Mesh(wingGeo, yellowMat);
    lWing.position.set(-0.18, 0.02, 0.12);
    lWing.rotation.z = 0.35;
    const rWing = new THREE.Mesh(wingGeo, yellowMat);
    rWing.position.set(0.18, 0.02, 0.12);
    rWing.rotation.z = -0.35;

    const legGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.16, 6);
    const lLeg = new THREE.Mesh(legGeo, beakMat);
    lLeg.rotation.x = Math.PI / 2;
    lLeg.position.set(-0.05, -0.02, 0.36);
    const rLeg = new THREE.Mesh(legGeo, beakMat);
    rLeg.rotation.x = Math.PI / 2;
    rLeg.position.set(0.05, -0.02, 0.36);

    g.add(body, neck, head, comb, upperBeak, lowerBeak, lEye, rEye, lPupil, rPupil, lWing, rWing, lLeg, rLeg);
    if (scale !== 1.0) g.scale.setScalar(scale);
    return g;
  }

  private createJupiterProjectileMesh(scale = 1.0): THREE.Group {
    const g = new THREE.Group();
    const bandAMat = new THREE.MeshStandardMaterial({
      color: MEME_WEAPONS_VFX.jupiterBandAHex,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.08,
    });
    const bandBMat = new THREE.MeshStandardMaterial({
      color: MEME_WEAPONS_VFX.jupiterBandBHex,
      emissive: 0x92400e,
      emissiveIntensity: 0.3,
      roughness: 0.45,
    });
    const redSpotMat = new THREE.MeshBasicMaterial({
      color: MEME_WEAPONS_VFX.jupiterRedSpotHex,
      toneMapped: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: MEME_WEAPONS_VFX.jupiterRingHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, toneMapped: false });

    const planet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), bandAMat);
    const eqBand1 = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.032, 6, 16), bandBMat);
    eqBand1.rotation.x = Math.PI / 2;
    eqBand1.position.y = 0.075;
    const eqBand2 = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.03, 6, 16), bandBMat);
    eqBand2.rotation.x = Math.PI / 2;
    eqBand2.position.y = -0.075;

    // Iconic glowing Great Red Spot
    const redSpot = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), redSpotMat);
    redSpot.scale.set(1.35, 0.78, 0.5);
    redSpot.position.set(0.08, -0.06, -0.215);

    // Tilted anomaly ring + 2 orbiting mini-moons
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.41, 24), ringMat);
    ring.rotation.x = Math.PI / 2 + 0.35;
    ring.rotation.y = 0.25;

    const moon1 = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), moonMat);
    moon1.position.set(0.38, 0.09, 0.06);
    const moon2 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), moonMat);
    moon2.position.set(-0.35, -0.08, -0.1);

    g.add(planet, eqBand1, eqBand2, redSpot, ring, moon1, moon2);
    if (scale !== 1.0) g.scale.setScalar(scale);
    return g;
  }

  private spawnImpactRing(pos: THREE.Vector3, colorHex: number, scale = 0.35): void {
    if (this.fxList.length >= 135) return;
    const ring = new THREE.Mesh(
      this.impactRingGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    ring.position.copy(pos);
    ring.lookAt(this.camera.getWorldPosition(this.tmpV4));
    ring.rotation.z += Math.random() * Math.PI;
    ring.scale.setScalar(scale);
    this.scene.add(ring);
    this.fxList.push({
      mesh: ring,
      life: 0.16,
      maxLife: 0.16,
      grow: 2.2,
      fade: true,
      easeOut: true,
    });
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
      const drawable = child as THREE.Mesh | THREE.LineSegments;
      if ((drawable as THREE.Mesh).isMesh || (drawable as THREE.LineSegments).isLineSegments) {
        if (drawable.geometry && !this.sharedEngineGeos.has(drawable.geometry)) {
          drawable.geometry.dispose();
        }
        const mats = Array.isArray(drawable.material) ? drawable.material : [drawable.material];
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

  public setFullMapCanvas(canvas: HTMLCanvasElement | null): void {
    this.fullMapCanvas = canvas;
    if (canvas && this.screen === 'playing' && this.minimapExpanded) this.drawRadar();
  }

  public toggleMinimapMode(): void {
    this.minimapMode = this.minimapMode === 'follow' ? 'full' : 'follow';
    if (this.screen === 'playing') this.drawRadar();
    this.emitHud();
  }

  public toggleMinimapExpanded(force?: boolean): void {
    const next = typeof force === 'boolean' ? force : !this.minimapExpanded;
    if (this.minimapExpanded === next) return;
    this.minimapExpanded = next;
    if (this.screen === 'playing') this.drawRadar();
    this.emitHud();
  }

  public setDamageLayer(el: HTMLElement | null): void {
    if (this.dmgLayer !== el) {
      this.clearFloatingDamage(true);
      this.dmgLayer = el;
    }
  }

  private clearFloatingDamage(destroyPool = false): void {
    for (let i = 0; i < this.floatingDmgNodes.length; i++) {
      const fn = this.floatingDmgNodes[i];
      if (destroyPool) {
        fn.el.remove();
      } else {
        fn.el.style.display = 'none';
        this.floatingDmgPool.push(fn);
      }
    }
    this.floatingDmgNodes.length = 0;
    if (destroyPool) {
      for (let i = 0; i < this.floatingDmgPool.length; i++) {
        this.floatingDmgPool[i].el.remove();
      }
      this.floatingDmgPool.length = 0;
    }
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
    let node: {
      el: HTMLDivElement;
      worldPos: THREE.Vector3;
      velY: number;
      life: number;
      maxLife: number;
    };
    if (this.floatingDmgNodes.length >= 28) {
      node = this.floatingDmgNodes.shift()!;
    } else if (this.floatingDmgPool.length > 0) {
      node = this.floatingDmgPool.pop()!;
      node.el.style.display = 'block';
    } else {
      const el = document.createElement('div');
      el.className = 'fixed top-0 left-0 pointer-events-none font-display font-black select-none will-change-transform whitespace-nowrap';
      el.style.textShadow = '0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)';
      this.dmgLayer.appendChild(el);
      node = {
        el,
        worldPos: new THREE.Vector3(),
        velY: 1.35,
        life: 0.9,
        maxLife: 0.9,
      };
    }
    const el = node.el;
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
    node.worldPos.set(
      worldPos.x + (Math.random() - 0.5) * 0.45,
      worldPos.y + 0.25 + Math.random() * 0.22,
      worldPos.z + (Math.random() - 0.5) * 0.45
    );
    node.velY = isHeadshot ? 1.85 : 1.35;
    node.life = 0.9;
    node.maxLife = 0.9;
    this.floatingDmgNodes.push(node);
  }

  private updateFloatingDamage(dt: number): void {
    if (this.floatingDmgNodes.length === 0) return;
    this.camera.updateMatrixWorld();
    const w = this.containerW;
    const h = this.containerH;
    for (let i = this.floatingDmgNodes.length - 1; i >= 0; i--) {
      const fn = this.floatingDmgNodes[i];
      fn.life -= dt;
      if (fn.life <= 0) {
        fn.el.style.display = 'none';
        this.floatingDmgPool.push(fn);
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
    onRunEnded?: (
      stats: PersistentStats,
      camos: PlayerCamosData,
      wasSolo: boolean,
      failedSaveId?: string | null,
      hadSavedRun?: boolean
    ) => void;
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
    if (!this.isCoopModeActive()) {
      this.stats.bestScore = Math.max(this.stats.bestScore, Math.floor(this.score));
      this.stats.bestWave = Math.max(this.stats.bestWave, Math.floor(this.wave));
      this.stats.bestKills = Math.max(this.stats.bestKills, Math.floor(this.kills));
    }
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
      equippedHotbar: [...this.equippedHotbar],
      weaponAmmo: { ...this.weaponAmmo },
      weaponReserve: { ...this.weaponReserve },
      weaponUpgrades,
      bioPerks: { ...this.bioPerks },
      ammoMod: this.ammoMod,
      ownedAmmoMods: { ...this.ownedAmmoMods },
      equippedAbility: this.equippedAbility,
      ownedAbilities: { ...this.ownedAbilities },
      abilityUpgrades: { ...this.abilityUpgrades },
      flightCooldownLv: this.flightCooldownLv,
      grenades: Math.max(0, Math.floor(this.grenades)),
      maxGrenades: Math.max(1, Math.floor(this.maxGrenades)),
      minesOwned: Math.max(0, Math.floor(this.minesOwned + this.countOwnedMines())),
      turretsOwned: Math.max(0, Math.floor(this.turretsOwned + this.countOwnedTurrets())),
      healingTurretsOwned: Math.max(0, Math.floor(this.healingTurretsOwned + this.countOwnedHealingTurrets())),
      barricadesOwned: Math.max(0, Math.floor(this.barricadesOwned + this.countOwnedBarricades())),
      teamPoints: Math.max(0, Math.floor(this.teamPoints)),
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
      equippedHotbar: ['p17'],
      weaponAmmo,
      weaponReserve,
      weaponUpgrades,
      bioPerks: { agility: 0, stamina: 0, regen: 0, scavenger: 0 },
      ammoMod: 'none',
      ownedAmmoMods: { none: true, cryo: false, fire: false, lightning: false },
      equippedAbility: null,
      ownedAbilities: {},
      abilityUpgrades: { freeze: 0, heal: 0, speed: 0, overdrive: 0, flight: 0 },
      flightCooldownLv: 0,
      grenades: 2,
      maxGrenades: 6,
      minesOwned: 0,
      turretsOwned: 0,
      healingTurretsOwned: 0,
      barricadesOwned: 1,
      teamPoints: TEAM_POINTS_START,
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
      flight: Math.max(0, Math.floor(saved.abilityUpgrades?.flight || 0)),
    };
    this.flightCooldownLv = Math.max(0, Math.min(FLIGHT_COOLDOWN_MAX_LV, Math.floor(saved.flightCooldownLv || 0)));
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
    this.healingTurretsOwned = Math.max(0, Math.floor(saved.healingTurretsOwned || 0));
    this.barricadesOwned = Math.max(0, Math.floor(saved.barricadesOwned ?? 1));
    this.teamPoints = Math.max(0, Math.floor(saved.teamPoints ?? TEAM_POINTS_START));
    this.empCharge = Math.max(0, Math.min(this.empMax, Math.floor(saved.empCharge || 0)));

    const targetWeapon =
      saved.currentWeapon && this.ownedWeapons[saved.currentWeapon] ? saved.currentWeapon : 'p17';
    this.equippedHotbar = saved.equippedHotbar?.length
      ? sanitizeEquippedHotbar(saved.equippedHotbar, this.ownedWeapons, targetWeapon)
      : buildDefaultHotbarFromOwned(this.ownedWeapons, targetWeapon);
    const activeStart = this.equippedHotbar.includes(targetWeapon) ? targetWeapon : this.equippedHotbar[0];
    this.equipWeapon(activeStart, true);
    this.sendLocalNetState(false);
    this.sendLocalCoopLoadout(true, true);
    this.showBanner('CO-OP DATA RESTORED', `Restored ${this.score.toLocaleString()} Pts & $${this.credits.toLocaleString()} Credits!`, 'cyan');
    this.emitHud();
  }

  private sendLocalCoopLoadout(force = false, restored = false): void {
    if (!this.isCoopClient()) return;
    const now = performance.now();
    if (!force && now - this.lastCoopLoadoutSentAt < 2000) return;
    const loadout = this.exportLocalCoopPlayerSnapshot();
    const sig = JSON.stringify(loadout);
    if (!force && sig === this.lastCoopLoadoutSig && now - this.lastCoopLoadoutSentAt < 5000) return;
    this.lastCoopLoadoutSig = sig;
    this.lastCoopLoadoutSentAt = now;
    this.net.send({
      type: 'coop:player_loadout',
      loadout,
      ...(restored ? { restored: true } : {}),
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
      const awaitingRestore = this.awaitingCoopRestoreAckIds.has(p.id);
      const cached = this.remoteCoopLoadouts.get(key) ?? this.pendingRestoredCoopPlayers.get(key);
      const prev = this.coopPeakPlayers.get(key);
      const liveScore = Math.floor((rp && !awaitingRestore ? rp.state.score : undefined) ?? cached?.score ?? p.score ?? 0);
      const liveKills = Math.floor((rp && !awaitingRestore ? rp.state.kills : undefined) ?? cached?.kills ?? p.kills ?? 0);
      const liveHeadshots = Math.floor((rp && !awaitingRestore ? rp.state.headshots : undefined) ?? cached?.headshots ?? p.headshots ?? 0);
      const liveCredits = Math.floor((rp && !awaitingRestore ? rp.state.credits : undefined) ?? cached?.credits ?? p.credits ?? 200);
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

  private sanitizeCoopPlayerForSave(
    raw: Partial<SavedCoopPlayerSnapshot> | null | undefined,
    fallbackName: string,
    keyOverride?: string
  ): SavedCoopPlayerSnapshot {
    const fallback = this.createDefaultCoopPlayerSnapshot(fallbackName);
    const src = raw && typeof raw === 'object' ? raw : fallback;
    const clampIntSafe = (val: unknown, min: number, max: number, def: number): number => {
      const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : def;
      return Math.max(min, Math.min(max, n));
    };
    const ownedWeapons = {} as Record<WeaponId, boolean>;
    const weaponAmmo = {} as Record<WeaponId, number>;
    const weaponReserve = {} as Record<WeaponId, number>;
    const weaponUpgrades = {} as Record<WeaponId, WeaponUpgradeState>;
    for (const wid of WEAPON_ORDER) {
      const w = WEAPONS[wid];
      ownedWeapons[wid] = wid === 'p17' ? true : Boolean(src.ownedWeapons?.[wid]);
      weaponAmmo[wid] = clampIntSafe(src.weaponAmmo?.[wid], 0, 5000, w.magSize);
      weaponReserve[wid] = clampIntSafe(src.weaponReserve?.[wid], 0, 20000, w.maxReserve);
      const u = src.weaponUpgrades?.[wid];
      weaponUpgrades[wid] = {
        damage: clampIntSafe(u?.damage, 0, 20, 0),
        fireRate: clampIntSafe(u?.fireRate, 0, 20, 0),
        magSize: clampIntSafe(u?.magSize, 0, 20, 0),
        reloadTime: clampIntSafe(u?.reloadTime, 0, 20, 0),
        recoil: clampIntSafe(u?.recoil, 0, 20, 0),
        range: clampIntSafe(u?.range, 0, 20, 0),
      };
    }
    const ownedArmors = {} as Record<ArmorId, boolean>;
    for (const aid of ARMOR_ORDER) {
      ownedArmors[aid] = aid === 'tier0' ? true : Boolean(src.ownedArmors?.[aid]);
    }
    const armorId: ArmorId = src.armorId && src.armorId in ARMOR_TIERS && ownedArmors[src.armorId] ? src.armorId : 'tier0';
    const currentWeapon: WeaponId =
      src.currentWeapon && src.currentWeapon in WEAPONS && ownedWeapons[src.currentWeapon] ? src.currentWeapon : 'p17';
    const bioPerks: Record<BioPerkId, number> = {
      agility: clampIntSafe(src.bioPerks?.agility, 0, BIO_PERKS.agility.maxLv, 0),
      stamina: clampIntSafe(src.bioPerks?.stamina, 0, BIO_PERKS.stamina.maxLv, 0),
      regen: clampIntSafe(src.bioPerks?.regen, 0, BIO_PERKS.regen.maxLv, 0),
      scavenger: clampIntSafe(src.bioPerks?.scavenger, 0, BIO_PERKS.scavenger.maxLv, 0),
    };
    const ownedAmmoMods: Record<AmmoModId, boolean> = {
      none: true,
      cryo: Boolean(src.ownedAmmoMods?.cryo),
      fire: Boolean(src.ownedAmmoMods?.fire),
      lightning: Boolean(src.ownedAmmoMods?.lightning),
    };
    const ammoMod: AmmoModId =
      src.ammoMod && src.ammoMod in AMMO_MODS && ownedAmmoMods[src.ammoMod] ? src.ammoMod : 'none';
    const ownedAbilities: Partial<Record<AbilityId, boolean>> = {};
    const abilityUpgrades: Record<AbilityId, number> = { freeze: 0, heal: 0, speed: 0, overdrive: 0, flight: 0 };
    for (const abId of Object.keys(ABILITIES) as AbilityId[]) {
      if (src.ownedAbilities?.[abId]) ownedAbilities[abId] = true;
      abilityUpgrades[abId] = clampIntSafe(src.abilityUpgrades?.[abId], 0, 10, 0);
    }
    const equippedAbility: AbilityId | null =
      src.equippedAbility && src.equippedAbility in ABILITIES && ownedAbilities[src.equippedAbility]
        ? src.equippedAbility
        : null;
    const maxHp = clampIntSafe(src.maxHp, 100, 10000, 100);
    const hp = clampIntSafe(src.hp, 1, maxHp, maxHp);
    const cleanName = (fallbackName || src.name || 'SWAT').trim().slice(0, 18) || 'SWAT';
    const cleanKey = this.normalizeCoopKey(keyOverride || src.usernameKey || cleanName);
    return {
      name: cleanName,
      usernameKey: cleanKey,
      credits: clampIntSafe(src.credits, 0, 100_000_000, 200),
      score: clampIntSafe(src.score, 0, 1_000_000_000, 0),
      kills: clampIntSafe(src.kills, 0, 10_000_000, 0),
      headshots: clampIntSafe(src.headshots, 0, 10_000_000, 0),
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
      flightCooldownLv: clampIntSafe(src.flightCooldownLv, 0, FLIGHT_COOLDOWN_MAX_LV, 0),
      grenades: clampIntSafe(src.grenades, 0, 30, 2),
      maxGrenades: clampIntSafe(src.maxGrenades, 1, 30, 6),
      minesOwned: clampIntSafe(src.minesOwned, 0, 30, 0),
      turretsOwned: clampIntSafe(src.turretsOwned, 0, 20, 0),
      healingTurretsOwned: clampIntSafe(src.healingTurretsOwned, 0, 20, 0),
      barricadesOwned: clampIntSafe(src.barricadesOwned, 0, 20, 1),
      teamPoints: clampIntSafe(src.teamPoints, 0, 100_000_000, TEAM_POINTS_START),
      empCharge: clampIntSafe(src.empCharge, 0, 100, 0),
    };
  }

  private collectSavedCoopTeammates(): SavedCoopPlayerSnapshot[] {
    if (!this.isCoopActive() && this.activeRunMode !== 'coop') return [];
    const hostKey = this.normalizeCoopKey(this.coopState.selfName || 'SWAT-1');
    const pendingSanitized = new Map<string, SavedCoopPlayerSnapshot>();
    const cachedSanitized = new Map<string, SavedCoopPlayerSnapshot>();

    for (const [k, snap] of this.pendingRestoredCoopPlayers.entries()) {
      if (k !== hostKey) {
        pendingSanitized.set(k, this.sanitizeCoopPlayerForSave(snap, snap.name, k));
      }
    }
    for (const [k, snap] of this.remoteCoopLoadouts.entries()) {
      if (k !== hostKey) {
        cachedSanitized.set(k, this.sanitizeCoopPlayerForSave(snap, snap.name, k));
      }
    }

    const livePlayers = [];
    for (const p of this.coopState.players) {
      if (p.id === this.coopState.selfId) continue;
      const key = this.normalizeCoopKey(p.name);
      if (key === hostKey) continue;
      const rp = this.remotePlayers.get(p.id);
      const awaitingRestore = this.awaitingCoopRestoreAckIds.has(p.id);
      const base =
        (awaitingRestore ? pendingSanitized.get(key) : undefined) ||
        cachedSanitized.get(key) ||
        pendingSanitized.get(key) ||
        this.createDefaultCoopPlayerSnapshot(p.name);
      const snapshot = awaitingRestore
        ? this.sanitizeCoopPlayerForSave(base, p.name, key)
        : this.sanitizeCoopPlayerForSave(
            {
              ...base,
              credits: rp ? rp.state.credits : (p.credits ?? base.credits),
              score: rp ? rp.state.score : base.score,
              kills: rp ? rp.state.kills : base.kills,
              headshots: rp ? rp.state.headshots : base.headshots,
              hp: rp ? rp.state.hp : base.hp,
              maxHp: rp ? rp.state.maxHp : base.maxHp,
              armorId: rp?.state.armorId ?? base.armorId,
              ownedArmors: { ...base.ownedArmors, [rp?.state.armorId ?? base.armorId]: true },
              currentWeapon: rp?.state.weapon ?? base.currentWeapon,
              ownedWeapons: { ...base.ownedWeapons, [rp?.state.weapon ?? base.currentWeapon]: true },
            },
            p.name,
            key
          );
      livePlayers.push({
        key,
        name: p.name,
        isAdmin: isAdminDeveloper(p.name),
        snapshot,
      });
    }

    return selectCoopTeammatesForSave({
      hostKey,
      livePlayers,
      pendingRestored: pendingSanitized,
      cachedLoadouts: cachedSanitized,
      maxTeammates: 3,
    });
  }

  public exportSavedRun(): SavedRunSnapshot | null {
    const isCoop = this.isCoopActive() || this.activeRunMode === 'coop' || Boolean(this.coopState.roomCode);
    if (this.isCoopClient() || (this.coopState.roomCode && !this.coopState.isHost)) return null;
    if (
      this.screen !== 'playing' &&
      this.screen !== 'paused' &&
      this.screen !== 'shop' &&
      this.screen !== 'npc' &&
      this.screen !== 'inventory'
    ) {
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
    const savedPlayerCount = computeSafeCoopPlayerCount(
      isCoop ? 'coop' : 'solo',
      this.coopState.players.length,
      coopTeammates.length
    );
    const safeMaxHp = Math.max(100, Math.min(10000, Math.round(Number.isFinite(this.maxHp) ? this.maxHp : 100)));
    const safeHp = Math.max(1, Math.min(safeMaxHp, Math.round(Number.isFinite(this.hp) ? this.hp : safeMaxHp)));
    const safeWave = Math.max(1, Math.min(10000, Math.floor(Number.isFinite(this.wave) ? this.wave : 1)));
    const safeCredits = Math.max(0, Math.min(100_000_000, Math.floor(Number.isFinite(this.credits) ? this.credits : 0)));
    const safeScore = Math.max(0, Math.min(1_000_000_000, Math.floor(Number.isFinite(this.score) ? this.score : 0)));
    const safeKills = Math.max(0, Math.min(10_000_000, Math.floor(Number.isFinite(this.kills) ? this.kills : 0)));
    const safeHeadshots = Math.max(0, Math.min(10_000_000, Math.floor(Number.isFinite(this.headshots) ? this.headshots : 0)));
    const rawRoomCode = isCoop && this.coopState.roomCode
      ? this.coopState.roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
      : '';
    this.currentRunHasSaved = true;
    return {
      id: this.activeSaveId,
      mode: isCoop ? 'coop' : 'solo',
      coopPlayerCount: savedPlayerCount,
      coopRoomCode: rawRoomCode.length >= 4 ? rawRoomCode : null,
      ...(coopTeammates.length > 0 ? { coopPlayers: coopTeammates } : {}),
      wave: safeWave,
      mapStage: this.mapStage,
      credits: safeCredits,
      score: safeScore,
      kills: safeKills,
      headshots: safeHeadshots,
      hp: safeHp,
      maxHp: safeMaxHp,
      armorId: this.armorId,
      ownedArmors: { ...this.ownedArmors },
      currentWeapon: this.currentWeapon,
      ownedWeapons: { ...this.ownedWeapons },
      equippedHotbar: [...this.equippedHotbar],
      weaponAmmo: { ...this.weaponAmmo },
      weaponReserve: { ...this.weaponReserve },
      weaponUpgrades,
      bioPerks: { ...this.bioPerks },
      ammoMod: this.ammoMod,
      ownedAmmoMods: { ...this.ownedAmmoMods },
      equippedAbility: this.equippedAbility,
      ownedAbilities: { ...this.ownedAbilities },
      abilityUpgrades: { ...this.abilityUpgrades },
      flightCooldownLv: this.flightCooldownLv,
      grenades: Math.max(0, Math.floor(this.grenades)),
      maxGrenades: Math.max(1, Math.floor(this.maxGrenades)),
      minesOwned: Math.max(0, Math.floor(this.minesOwned + this.countOwnedMines())),
      turretsOwned: Math.max(0, Math.floor(this.turretsOwned + this.countOwnedTurrets())),
      healingTurretsOwned: Math.max(0, Math.floor(this.healingTurretsOwned + this.countOwnedHealingTurrets())),
      barricadesOwned: Math.max(0, Math.floor(this.barricadesOwned + this.countOwnedBarricades())),
      teamPoints: Math.max(0, Math.floor(this.teamPoints)),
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
    if (!this.isCoopModeActive()) {
      this.stats.bestScore = Math.max(this.stats.bestScore, Math.floor(this.score));
      this.stats.bestWave = Math.max(this.stats.bestWave, this.wave);
      this.stats.bestKills = Math.max(this.stats.bestKills, this.kills);
    }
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
    this.equippedHotbar = ['p17'];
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
    const recoilYaw = base.recoilYaw * Math.pow(0.84, u.recoil) * perks.recoilMult;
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
      recoilYaw,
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
    this.currentRunHasSaved = false;
    this.missionFailSaveDeleted = false;
    this.activeRunMode = fromCoopMatch ? 'coop' : 'solo';
    this.remoteCoopLoadouts.clear();
    this.pendingRestoredCoopPlayers.clear();
    this.restoredCoopClientIds.clear();
    this.awaitingCoopRestoreAckIds.clear();
    this.appliedCoopRestoreThisMatch = false;
    this.lastCoopLoadoutSentAt = 0;
    this.lastCoopLoadoutSig = '';
    this.netStateSeq = 0;
    this.netSnapshotSeq = 0;
    this.netStaticSyncCounter = 0;
    this.lastSentDoorsSig = '';
    this.lastSentPickupsSig = '';
    this.lastSentTurretsSig = '';
    this.lastSentMinesSig = '';
    this.lastSentHealingTurretsSig = '';
    this.lastSentBarricadesSig = '';
    this.lastSentPlayerStateSig = '';
    this.lastSentPlayerStateAt = 0;
    this.lastVelSampleX = 0;
    this.lastVelSampleY = 0;
    this.lastVelSampleZ = 0;
    this.lastVelSampleMs = 0;
    this.lastSyncedBossMusicState = null;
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
    this.world.resetWorldInteractables(false);
    this.activeZipLine = null;
    this.padVelX = 0;
    this.padVelZ = 0;
    this.jumpPadCd = 0;
    this.zipLineCd = 0;
    this.globalTrapCooldown = 0;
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
    this.recoilOffset = 0;
    resetRecoilState(this.recoilState);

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
    this.abilityUpgrades = { freeze: 0, heal: 0, speed: 0, overdrive: 0, flight: 0 };
    this.flightCooldownLv = 0;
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
    this.reviveGraceTimer = 0;
    this.wasAwaitingAdminLastStand = false;
    this.teamGameOverSent = false;
    this.reviveTargetId = null;
    this.reviveTargetName = null;
    this.reviveTargetProgress = 0;
    this.revivedByProgress = null;
    this.grenades = 2;
    this.maxGrenades = 6;
    this.minesOwned = 0;
    this.turretsOwned = 0;
    this.healingTurretsOwned = 0;
    this.barricadesOwned = 1;
    this.teamPoints = TEAM_POINTS_START;
    this.cancelDeployPreview();
    this.meleeCd = 0;
    this.empCharge = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.rapidFireTimer = 0;
    this.instaKillTimer = 0;
    this.doubleCreditsTimer = 0;
    this.activeRandomEvent = null;
    this.lastRandomEventId = null;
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
    this.hasLastMouse = false;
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
    if (fromCoopMatch && !this.coopState.isHost && this.pendingIncomingCoopRestore && !this.appliedCoopRestoreThisMatch) {
      const queuedRestore = this.pendingIncomingCoopRestore;
      this.pendingIncomingCoopRestore = null;
      this.appliedCoopRestoreThisMatch = true;
      this.applyRestoredCoopPlayerSnapshot(queuedRestore);
    } else if (!fromCoopMatch) {
      this.pendingIncomingCoopRestore = null;
    }
    this.emitHud();
  }

  private applySavedRunState(saved: SavedRunSnapshot, isCoopMode: boolean): number {
    this.sfx.init();
    this.clearEntities();
    this.clearRemotePlayers();
    // Leave any active room BEFORE populating restore maps so handleLobbyUpdate cannot wipe them.
    if (this.coopState.roomCode) {
      this.screen = 'menu';
      this.net.leaveRoom();
    }
    this.activeSaveId = saved.id || this.generateSaveId();
    this.currentRunHasSaved = true;
    this.missionFailSaveDeleted = false;
    this.activeRunMode = isCoopMode ? 'coop' : 'solo';
    this.remoteCoopLoadouts.clear();
    this.pendingRestoredCoopPlayers.clear();
    this.restoredCoopClientIds.clear();
    this.awaitingCoopRestoreAckIds.clear();
    this.pendingIncomingCoopRestore = null;
    this.appliedCoopRestoreThisMatch = false;
    this.lastCoopLoadoutSentAt = 0;
    this.lastCoopLoadoutSig = '';
    this.lastSentDoorsSig = '';
    this.lastSentPickupsSig = '';
    this.lastSentTurretsSig = '';
    this.lastSentMinesSig = '';
    this.lastSentHealingTurretsSig = '';
    this.lastSentBarricadesSig = '';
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
    this.world.resetDoors();
    this.world.resetWorldInteractables(false);
    this.activeZipLine = null;
    this.padVelX = 0;
    this.padVelZ = 0;
    this.jumpPadCd = 0;
    this.zipLineCd = 0;
    this.globalTrapCooldown = 0;
    this.resetWeaponState();

    const targetWave = Math.max(1, Math.floor(saved.wave || 1));
    const targetStage: MapStage = getMapStageForWave(targetWave);
    this.wave = targetWave;
    this.mapStage = targetStage;
    this.world.activateMap(targetStage);

    this.playerPivot.position.set(0, 0, 12);
    this.yaw = 0;
    this.pitch = 0;
    this.velY = 0;
    this.recoilOffset = 0;
    resetRecoilState(this.recoilState);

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
      flight: Math.max(0, Math.floor(saved.abilityUpgrades?.flight || 0)),
    };
    this.flightCooldownLv = Math.max(0, Math.min(FLIGHT_COOLDOWN_MAX_LV, Math.floor(saved.flightCooldownLv || 0)));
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
    this.healingTurretsOwned = Math.max(0, Math.floor(saved.healingTurretsOwned || 0));
    this.barricadesOwned = Math.max(0, Math.floor(saved.barricadesOwned ?? 1));
    this.teamPoints = Math.max(0, Math.floor(saved.teamPoints ?? TEAM_POINTS_START));
    this.cancelDeployPreview();
    this.meleeCd = 0;
    this.empCharge = Math.max(0, Math.min(this.empMax, Math.floor(saved.empCharge || 0)));
    this.comboCount = 0;
    this.comboTimer = 0;
    this.rapidFireTimer = 0;
    this.instaKillTimer = 0;
    this.doubleCreditsTimer = 0;
    this.activeRandomEvent = null;
    this.lastRandomEventId = null;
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
    this.equippedHotbar = saved.equippedHotbar?.length
      ? sanitizeEquippedHotbar(saved.equippedHotbar, this.ownedWeapons, startWeapon)
      : buildDefaultHotbarFromOwned(this.ownedWeapons, startWeapon);
    const resolvedStart = this.equippedHotbar.includes(startWeapon) ? startWeapon : this.equippedHotbar[0];
    this.equipWeapon(resolvedStart, true);

    this.keys.clear();
    this.hasLastMouse = false;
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
    this.syncCombatMusic();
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
      this.sfx.startMusic('menu', this.mapStage);
      return;
    }
    if (this.screen === 'gameover') {
      this.sfx.stopAmbientMusic();
      return;
    }
    if (this.hasAliveBoss()) {
      this.sfx.startMusic('boss', this.mapStage);
      return;
    }
    if (this.deterrentMusicActive || this.mapPrepTimer > 0) {
      this.sfx.startMusic('deterrent', this.mapStage);
      return;
    }
    this.sfx.startMusic('combat', this.mapStage);
  }

  public resumeGame(): void {
    if (this.docsCoverActive) return;
    if (this.screen === 'paused' || this.screen === 'shop' || this.screen === 'npc' || this.screen === 'inventory') {
      const wasPaused = this.screen === 'paused';
      this.hasLastMouse = false;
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
      this.hasLastMouse = false;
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
      if (this.screen === 'playing' || this.screen === 'shop' || this.screen === 'npc' || this.screen === 'inventory') {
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
    if (
      this.screen !== 'playing' &&
      this.screen !== 'shop' &&
      this.screen !== 'npc' &&
      this.screen !== 'inventory' &&
      this.screen !== 'paused'
    ) {
      return;
    }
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

  public openInventory(): void {
    if (
      this.screen !== 'playing' &&
      this.screen !== 'inventory' &&
      this.screen !== 'shop' &&
      this.screen !== 'npc' &&
      this.screen !== 'paused'
    ) {
      return;
    }
    if (this.isCoopActive() && this.coopState.pausedBy) {
      if (this.coopState.pausedBy.id !== this.coopState.selfId) {
        this.showToast(`Paused by ${this.coopState.pausedBy.name}`, 2);
        return;
      }
      this.net.sendPause(false);
    }
    this.equippedHotbar = sanitizeEquippedHotbar(this.equippedHotbar, this.ownedWeapons, this.currentWeapon);
    this.screen = 'inventory';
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
    if (
      this.screen !== 'playing' &&
      this.screen !== 'npc' &&
      this.screen !== 'shop' &&
      this.screen !== 'inventory' &&
      this.screen !== 'paused'
    ) {
      return;
    }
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
    if (this.screen === 'playing' || this.screen === 'shop' || this.screen === 'npc' || this.screen === 'inventory') {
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
    this.awaitingCoopRestoreAckIds.clear();
    this.pendingIncomingCoopRestore = null;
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
    const pm = this.playerModels.get(rig);
    if (pm) { pm.token++; pm.inst?.dispose(); this.playerModels.delete(rig); }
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
    this.coopChat = [];
    this.net.createRoom(name);
  }

  public joinCoopRoom(code: string, name: string): void {
    this.coopChat = [];
    if (this.screen !== 'menu') {
      this.returnToMenu();
    }
    this.net.joinRoom(code, name);
  }

  public leaveCoopRoom(): void {
    this.pendingIncomingCoopRestore = null;
    this.awaitingCoopRestoreAckIds.clear();
    this.coopChat = [];
    this.chatTyping = false;
    this.net.leaveRoom();
    this.clearRemotePlayers();
    this.resetGrantedPowers();
    if (this.screen !== 'menu') {
      this.returnToMenu();
    } else {
      this.emitHud();
    }
  }

  public setChatTyping(typing: boolean): void {
    if (this.chatTyping === typing) return;
    this.chatTyping = typing;
    if (typing) {
      this.keys.clear();
      this.mouseDown = false;
      this.fFireDown = false;
      this.isAds = false;
      this.exitPointerLock();
    }
  }

  public sendCoopChat(rawText: string): void {
    if (!this.coopState.roomCode) return;
    const text = sanitizeChatText(rawText);
    if (!text) return;
    const clientMsgId = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    this.net.send({ type: 'coop:chat', text, clientMsgId });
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
    this.sfx.playWeaponDraw(this.currentWeapon);
    this.emitHud();
  }

  private isCoopActive(): boolean {
    return Boolean(this.coopState.roomCode && this.coopState.inGame);
  }

  public isCoopModeActive(): boolean {
    return this.isCoopActive() || this.activeRunMode === 'coop' || Boolean(this.coopState.roomCode);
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
          this.awaitingCoopRestoreAckIds.delete(id);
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
          const savedTeammate = this.pendingRestoredCoopPlayers.get(pKey) ?? this.remoteCoopLoadouts.get(pKey);
          if (savedTeammate) {
            this.pendingRestoredCoopPlayers.set(pKey, savedTeammate);
            this.restoredCoopClientIds.add(p.id);
            this.awaitingCoopRestoreAckIds.add(p.id);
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
            this.refreshPlayerModel(nextRig, p.id, p.badgeColor);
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
        const resendPendingRestores = () => {
          for (const targetId of this.awaitingCoopRestoreAckIds) {
            const targetPlayer = this.coopState.players.find((pl) => pl.id === targetId);
            if (!targetPlayer) continue;
            const targetKey = this.normalizeCoopKey(targetPlayer.name);
            const savedTeammate =
              this.pendingRestoredCoopPlayers.get(targetKey) ?? this.remoteCoopLoadouts.get(targetKey);
            if (savedTeammate) {
              this.net.send({
                type: 'coop:restore_player',
                targetId,
                loadout: savedTeammate,
              });
            }
          }
        };
        this.sendLocalNetState(false);
        this.sendWorldSnapshot(true);
        window.setTimeout(() => {
          if (this.isCoopHost() && this.coopState.inGame) {
            resendPendingRestores();
            this.sendLocalNetState(false);
            this.sendWorldSnapshot(true);
          }
        }, 450);
        window.setTimeout(() => {
          if (this.isCoopHost() && this.coopState.inGame) {
            resendPendingRestores();
            this.sendLocalNetState(false);
            this.sendWorldSnapshot(true);
          }
        }, 1250);
      }
    }
    this.emitHud();
  }

  private enterGameOver(): void {
    if (this.screen === 'gameover') return;
    const wasSolo = !this.isCoopModeActive();
    if (!wasSolo && this.isCoopHost()) {
      this.syncCoopLeaderboardIfEligible();
    }
    const isSaveOwner = wasSolo || this.isCoopHost();
    const hadSavedRun = isSaveOwner && this.currentRunHasSaved;
    const failedSaveId = isSaveOwner && this.activeSaveId ? this.activeSaveId : null;
    this.missionFailSaveDeleted = hadSavedRun;
    this.currentRunHasSaved = false;
    this.screen = 'gameover';
    this.mouseDown = false;
    this.fFireDown = false;
    this.mobileFireDown = false;
    this.isAds = false;
    this.sfx.stopAmbientMusic();
    this.saveStats();
    const exported = this.exportProfileProgress();
    this.cloudCallbacks.onRunEnded?.(exported.stats, exported.camos, wasSolo, failedSaveId, hadSavedRun);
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
      const nowMs = performance.now();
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
          velX: 0,
          velY: 0,
          velZ: 0,
          lastNetMs: nowMs,
          targetYaw: s.yaw,
          targetPitch: s.pitch,
          walkPhase: 0,
          flashTimer: 0,
        };
        this.remotePlayers.set(s.id, rp);
        this.refreshPlayerModel(rig, s.id, badge, s.gender);
        updateSwatNameplate(rp.rig, rp.name, rp.badgeColor, rp.isHost, s.downed, rp.titleIds);
      } else {
        const wasDowned = rp.state.downed;
        const prevGender = rp.state.gender;
        rp.state = s;
        if (prevGender !== s.gender) this.refreshPlayerModel(rp.rig, s.id, rp.badgeColor, s.gender);
        let titlesChanged = false;
        if (summary) {
          const prevTitles = rp.titleIds;
          const nextTitles = sanitizePlayerTitles(summary.titleIds, summary.titleId);
          if (
            nextTitles.length !== prevTitles.length ||
            nextTitles.some((t, idx) => prevTitles[idx] !== t)
          ) {
            rp.titleIds = nextTitles;
            titlesChanged = true;
          }
        }
        const dtSec = (nowMs - rp.lastNetMs) * 0.001;
        const dx = s.x - rp.targetPos.x;
        const dy = s.y - rp.targetPos.y;
        const dz = s.z - rp.targetPos.z;
        const jumpSq = dx * dx + dz * dz;
        if (jumpSq > 64) {
          rp.rig.group.position.set(s.x, s.y, s.z);
          rp.velX = 0;
          rp.velY = 0;
          rp.velZ = 0;
        } else if (typeof s.vx === 'number' && typeof s.vz === 'number') {
          rp.velX = THREE.MathUtils.clamp(s.vx, -30, 30);
          rp.velY = THREE.MathUtils.clamp(typeof s.vy === 'number' ? s.vy : 0, -30, 30);
          rp.velZ = THREE.MathUtils.clamp(s.vz, -30, 30);
        } else if (dtSec > 0.004 && dtSec < 0.45) {
          const invDt = 1 / dtSec;
          const vx = THREE.MathUtils.clamp(dx * invDt, -24, 24);
          const vy = THREE.MathUtils.clamp(dy * invDt, -24, 24);
          const vz = THREE.MathUtils.clamp(dz * invDt, -24, 24);
          rp.velX = rp.velX * 0.4 + vx * 0.6;
          rp.velY = rp.velY * 0.4 + vy * 0.6;
          rp.velZ = rp.velZ * 0.4 + vz * 0.6;
        } else {
          rp.velX = 0;
          rp.velY = 0;
          rp.velZ = 0;
        }
        rp.lastNetMs = nowMs;
        rp.targetPos.set(s.x, s.y, s.z);
        rp.targetYaw = s.yaw;
        rp.targetPitch = s.pitch;
        if (rp.equippedWeapon !== s.weapon || rp.equippedCamo !== nextCamo) {
          rp.equippedWeapon = s.weapon;
          rp.equippedCamo = nextCamo;
          this.setSwatRigWeapon(rp.rig, s.weapon, nextCamo);
        }
        if (wasDowned !== s.downed || titlesChanged) {
          updateSwatNameplate(rp.rig, rp.name, rp.badgeColor, rp.isHost, s.downed, rp.titleIds);
        }
      }
      if (summary) {
        const hpChanged =
          summary.hp !== s.hp ||
          summary.maxHp !== s.maxHp ||
          summary.downed !== s.downed ||
          summary.weapon !== s.weapon;
        summary.hp = s.hp;
        summary.maxHp = s.maxHp;
        summary.downed = s.downed;
        summary.alive = s.hp > 0 && !s.downed;
        summary.weapon = s.weapon;
        summary.kills = s.kills;
        if (typeof s.headshots === 'number') summary.headshots = s.headshots;
        if (typeof s.credits === 'number') summary.credits = s.credits;
        summary.score = s.score;
        if (hpChanged) this.hudDirty = true;
      }
      rp.rig.vestMesh.visible = s.armorId !== 'tier0';
      const hpRatio = Math.max(0.001, Math.min(1, s.hp / Math.max(1, s.maxHp)));
      rp.rig.hpBarFill.scale.x = hpRatio;
      (rp.rig.hpBarFill.material as THREE.MeshBasicMaterial).color.setHex(
        s.downed ? 0xf43f5e : hpRatio < 0.35 ? 0xf59e0b : 0x22c55e
      );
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
        const beamHex = fx.color || PROJECTILE_SIM_VFX.turretBeamHex;
        this.spawnBeam(start, end, beamHex, 0.024, 0.065);
        this.spawnBeam(start, end, PROJECTILE_SIM_VFX.turretCoreHex, 0.01, 0.045);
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
        this.spawnBeam(start, end, fx.color || PROJECTILE_SIM_VFX.empBeamHex, 0.92, 0.72);
        this.spawnBeam(start, end, PROJECTILE_SIM_VFX.empCoreHex, 0.34, 0.56);
        this.triggerExplosionVisualsOnly(end, fx.radius ?? 24, fx.color || PROJECTILE_SIM_VFX.empBeamHex);
      } else if (fx.kind === 'shockwave') {
        const ring = new THREE.Mesh(
          this.bossRingGeo,
          new THREE.MeshBasicMaterial({
            color: fx.color || 0xff2438,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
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
        this.spawnBeam(start, end, fx.color || 0xc084fc, 0.032, 0.14);
        this.spawnBeam(start, end, 0xfdeaea, 0.012, 0.1);
      } else if (fx.kind === 'poop') {
        this.triggerPoopSplatVisualsOnly(end, fx.radius ?? 5.2);
      } else if (fx.kind === 'chicken') {
        this.triggerChickenBlastVisualsOnly(end, fx.radius ?? 5.5);
      } else if (fx.kind === 'vineboom') {
        this.spawnVineBoomVisualsOnly(start, end, fx.radius ?? 6.2);
      } else if (fx.kind === 'jupiter') {
        this.triggerJupiterIncidentVisualsOnly(end, fx.radius ?? 8.8);
      } else if (fx.kind === 'rpg' || fx.kind === 'grenade') {
        this.triggerExplosionVisualsOnly(end, fx.radius ?? 8, fx.color || PROJECTILE_SIM_VFX.rocketBlastHex);
      } else if (fx.kind === 'bullet') {
        this.spawnBeam(start, end, fx.color || 0xff2438, 0.02, 0.075);
        this.spawnBeam(start, end, 0xfdeaea, 0.0085, 0.052);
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
      if (!this.isCoopModeActive() && this.score > this.stats.bestScore) {
        this.stats.bestScore = Math.floor(this.score);
      }
      if (msg.isKill) {
        this.kills += 1;
        this.stats.totalKills += 1;
        if (!this.isCoopModeActive() && this.kills > this.stats.bestKills) {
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
        this.staminaExhausted = false;
        this.damageFlash = 0;
        this.revivedByProgress = null;
        this.localSwatRig.bodyGroup.rotation.x = 0;
        this.localSwatRig.bodyGroup.position.y = 0;
        this.localSwatRig.beacon.visible = false;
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
          const colors = [
            SECTOR_SIM_THEMES[d.mapStage].doorDefaultHex,
            0x475569,
            0x0f766e,
            0x1d4ed8,
            0x7e22ce,
          ];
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
          const colors = [
            SECTOR_SIM_THEMES[d.mapStage].doorDefaultHex,
            0x475569,
            0x0f766e,
            0x1d4ed8,
            0x7e22ce,
          ];
          d.panelMat.color.setHex(colors[d.level - 1] || 0x7e22ce);
          this.sfx.playDoor('lock');
        } else {
          d.isOpen = !d.isOpen;
          d.swingVel = d.isOpen ? 2.8 : -3.4;
          this.sfx.playDoor(d.isOpen ? 'open' : 'close');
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
      if (pk.type === 'loot') {
        this.teamPoints += LOOT_TEAM_POINTS;
        this.net.send({ type: 'pickup:granted', targetId: msg.fromId, kind: 'loot' });
      } else if (pk.type === 'medkit') {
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
      } else if (msg.kind === 'healingTurret') {
        if (!this.healingTurrets.some((h) => h.id === deployId)) {
          const rig = createHealingTurretMesh(false);
          rig.group.position.copy(pos);
          rig.group.visible = msg.mapStage === this.mapStage;
          this.scene.add(rig.group);
          this.healingTurrets.push({
            id: deployId,
            ownerId: msg.fromId,
            rig,
            pos,
            mapStage: msg.mapStage,
            hp: 1000,
            maxHp: 1000,
            disabled: false,
            animTime: 0,
            healFxAccum: 0,
          });
        }
      } else if (msg.kind === 'barricade') {
        if (!this.barricades.some((b) => b.id === deployId)) {
          const rig = createBarricadeMesh(false);
          rig.group.position.copy(pos);
          rig.group.rotation.y = msg.ry ?? 0;
          rig.group.visible = msg.mapStage === this.mapStage;
          this.scene.add(rig.group);
          this.barricades.push({
            id: deployId, ownerId: msg.fromId, rig, pos, ry: msg.ry ?? 0, mapStage: msg.mapStage,
            hp: BARRICADE_MAX_HP, maxHp: BARRICADE_MAX_HP,
          });
          // Host authoritative shared-pool spend for a guest-placed barricade.
          if (this.isCoopHost() && msg.fromId !== this.coopState.selfId) {
            this.teamPoints = Math.max(0, this.teamPoints - BARRICADE_COST_TEAM_POINTS);
          }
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

    if (msg.type === 'deploy:repair') {
      if (this.isCoopHost()) {
        const bar = this.barricades.find((b) => b.id === msg.id);
        if (bar && bar.hp < bar.maxHp) {
          const cost = Math.max(10, Math.ceil((bar.maxHp - bar.hp) * 0.25));
          if (this.teamPoints >= cost) {
            this.teamPoints -= cost;
            bar.hp = bar.maxHp;
            this.updateBarricadeHpBar(bar);
          }
          this.sendWorldSnapshot();
        }
      }
      return;
    }

    if (msg.type === 'deploy:removed') {
      if (msg.kind === 'barricade') {
        const idx = this.barricades.findIndex((b) => b.id === msg.id);
        if (idx !== -1) {
          const rm = this.barricades[idx];
          this.scene.remove(rm.rig.group);
          disposeObjectSafe(rm.rig.group);
          this.barricades.splice(idx, 1);
        }
      } else if (msg.kind === 'healingTurret') {
        const idx = this.healingTurrets.findIndex((h) => h.id === msg.id);
        if (idx !== -1) {
          const rm = this.healingTurrets[idx];
          this.scene.remove(rm.rig.group);
          disposeObjectSafe(rm.rig.group);
          this.healingTurrets.splice(idx, 1);
        }
      } else if (msg.kind === 'turret') {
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

    if (msg.type === 'coop:chat' && msg.message) {
      this.coopChat = appendChatMessageIdempotent(this.coopChat, msg.message);
      this.emitHud();
      return;
    }

    if (msg.type === 'coop:chat_history' && Array.isArray(msg.messages)) {
      this.coopChat = mergeChatHistory(this.coopChat, msg.messages);
      this.emitHud();
      return;
    }

    if (msg.type === 'coop:player_loadout') {
      if (!this.isCoopHost() || !msg.loadout) return;
      const summary = this.coopState.players.find((p) => p.id === msg.fromId);
      const key = this.normalizeCoopKey(summary?.name || msg.loadout.usernameKey || msg.loadout.name || 'swat');
      if (this.awaitingCoopRestoreAckIds.has(msg.fromId)) {
        const pending = this.pendingRestoredCoopPlayers.get(key);
        const looksRestored = shouldAcceptCoopLoadoutWhileAwaitingRestore({
          restored: Boolean(msg.restored),
          incoming: msg.loadout,
          pending,
        });
        if (!looksRestored) {
          return;
        }
        this.awaitingCoopRestoreAckIds.delete(msg.fromId);
        this.pendingRestoredCoopPlayers.delete(key);
      }
      this.remoteCoopLoadouts.set(key, {
        ...msg.loadout,
        name: summary?.name || msg.loadout.name,
        usernameKey: key,
      });
      return;
    }

    if (msg.type === 'coop:restore_player') {
      if (this.coopState.isHost || !msg.loadout) return;
      if (!this.isCoopClient() || this.screen === 'menu') {
        if (!this.appliedCoopRestoreThisMatch) {
          this.pendingIncomingCoopRestore = msg.loadout;
        }
        return;
      }
      if (this.appliedCoopRestoreThisMatch) return;
      this.appliedCoopRestoreThisMatch = true;
      this.pendingIncomingCoopRestore = null;
      this.applyRestoredCoopPlayerSnapshot(msg.loadout);
      return;
    }

    if (msg.type === 'world:snapshot') {
      if (this.isCoopClient()) {
        this.applyWorldSnapshot(msg.snapshot);
      }
    }
  }

  private applyGrantedPickup(kind: 'medkit' | 'rapid' | 'instakill' | 'double' | 'nuke' | 'ammo' | 'loot'): void {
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
    } else if (kind === 'loot') {
      this.refillAllWeaponsAmmo(0.3);
      if (this.barricadesOwned < 6) this.barricadesOwned += 1; else this.credits += 150;
      this.showBanner('HOUSE LOOT', `+${LOOT_TEAM_POINTS} Team Points • +30% Ammo • +1 Barricade [O]`, 'amber');
    }
  }

  private sendWorldSnapshot(forceFull = false): void {
    if (!this.isCoopHost() || this.coopState.players.length <= 1) return;
    const nowMs = performance.now();
    const pressure = this.net.getTransportPressure();
    const intervals = computeAdaptiveSyncIntervals(pressure.usingRelay, pressure.maxBufferedBytes);
    if (
      !shouldFlushWorldSnapshot({
        nowMs,
        lastSentMs: this.lastWorldSnapshotSentMs,
        forceFull,
        dirty: true,
        worldSnapshotMs: intervals.worldSnapshotMs,
        worldBurstFloorMs: intervals.worldBurstFloorMs,
      })
    ) {
      this.worldSnapshotDirty = true;
      return;
    }
    this.netSnapshotAccum = 0;
    this.worldSnapshotDirty = false;
    this.lastWorldSnapshotSentMs = nowMs;

    const boss = this.zombies.find((z) => z.isBoss && z.hp > 0);
    const allDowned =
      this.localDowned &&
      this.coopState.players.every((p) => p.id === this.coopState.selfId || p.downed || !p.alive);
    const hostTimeFrozen =
      (this.canUseDevTools() && this.devFreezeZombies) ||
      this.coopAdminFreeze ||
      this.coopFreezeTimer > 0 ||
      (this.abilityActiveId === 'freeze' && this.abilityActiveTimer > 0);
    const q = (v: number) => Math.round(v * 100) / 100;
    const qv = (v: number) => Math.round(v * 10) / 10;
    const isFullTick = forceFull || this.netStaticSyncCounter % 30 === 0;
    this.netStaticSyncCounter++;

    const zombies: NetZombieSnap[] = [];
    const maxZ = Math.min(80, this.zombies.length);
    for (let i = 0; i < maxZ; i++) {
      const z = this.zombies[i];
      const zx = z.rig.group.position.x;
      const zz = z.rig.group.position.z;
      let zVx = 0;
      let zVz = 0;
      if (z.hostSnapPrevMs !== undefined && z.hostSnapPrevX !== undefined && z.hostSnapPrevZ !== undefined) {
        const dtHost = (nowMs - z.hostSnapPrevMs) * 0.001;
        if (dtHost >= 0.015 && dtHost <= 0.4) {
          zVx = THREE.MathUtils.clamp((zx - z.hostSnapPrevX) / dtHost, -18, 18);
          zVz = THREE.MathUtils.clamp((zz - z.hostSnapPrevZ) / dtHost, -18, 18);
        }
      }
      z.hostSnapPrevX = zx;
      z.hostSnapPrevZ = zz;
      z.hostSnapPrevMs = nowMs;
      const qVx = qv(zVx);
      const qVz = qv(zVz);
      const zSnap: NetZombieSnap = {
        id: z.id,
        t: z.typeKey,
        x: q(zx),
        y: q(z.rig.group.position.y),
        z: q(zz),
        ry: q(z.rig.group.rotation.y),
        hp: Math.max(0, Math.round(z.hp)),
        mhp: Math.round(z.maxHp),
      };
      if (Math.abs(qVx) >= 0.2 || Math.abs(qVz) >= 0.2) {
        zSnap.vx = qVx;
        zSnap.vz = qVz;
      }
      if (z.enraged) zSnap.enraged = true;
      if (z.slowTimer > 0) zSnap.slow = true;
      if (z.burnTimer > 0) zSnap.burn = true;
      if (z.empStunTimer > 0) zSnap.stun = true;
      if (z.attackAnim > 0.2) zSnap.atk = true;
      zombies.push(zSnap);
    }

    let doorsSig = `${this.mapStage}`;
    const doorsList: NonNullable<WorldSnapshotPayload['doors']> = [];
    for (let idx = 0; idx < this.world.doors.length; idx++) {
      const d = this.world.doors[idx];
      if (d.mapStage !== this.mapStage) continue;
      const dHp = Math.round(d.hp);
      const dMhp = Math.round(d.maxHp);
      const dir: 1 | -1 = d.brokenSwingDir === -1 ? -1 : 1;
      doorsSig += `|${idx}:${d.isOpen ? 1 : 0}:${d.isBroken ? 1 : 0}:${dHp}:${d.level}:${dir}`;
      doorsList.push({
        idx,
        open: d.isOpen,
        broken: d.isBroken,
        hp: dHp,
        mhp: dMhp,
        lv: d.level,
        dir,
      });
    }
    const includeDoors = isFullTick || doorsSig !== this.lastSentDoorsSig;
    if (includeDoors) this.lastSentDoorsSig = doorsSig;

    let pickupsSig = `${this.mapStage}`;
    const pickupsList: NonNullable<WorldSnapshotPayload['pickups']> = [];
    const maxP = Math.min(24, this.pickups.length);
    for (let i = 0; i < maxP; i++) {
      const p = this.pickups[i];
      const px = q(p.mesh.position.x);
      const pz = q(p.mesh.position.z);
      pickupsSig += `|${p.id}:${p.type}:${px}:${pz}`;
      pickupsList.push({ id: p.id, t: p.type, x: px, z: pz });
    }
    const includePickups = isFullTick || pickupsSig !== this.lastSentPickupsSig;
    if (includePickups) this.lastSentPickupsSig = pickupsSig;

    let turretsSig = `${this.mapStage}`;
    const turretsList: NonNullable<WorldSnapshotPayload['turrets']> = [];
    for (let i = 0; i < this.turrets.length && turretsList.length < 12; i++) {
      const t = this.turrets[i];
      if (t.mapStage !== this.mapStage) continue;
      const ry = q(t.rig.head.rotation.y);
      const heat = Math.round(t.heat);
      turretsSig += `|${t.id}:${ry}:${heat}:${t.overheated ? 1 : 0}`;
      turretsList.push({
        id: t.id,
        ownerId: t.ownerId,
        x: q(t.pos.x),
        z: q(t.pos.z),
        ry,
        heat,
        overheated: t.overheated,
        mapStage: t.mapStage,
      });
    }
    const includeTurrets = isFullTick || turretsSig !== this.lastSentTurretsSig;
    if (includeTurrets) this.lastSentTurretsSig = turretsSig;

    let minesSig = `${this.mapStage}`;
    const minesList: NonNullable<WorldSnapshotPayload['mines']> = [];
    for (let i = 0; i < this.mines.length && minesList.length < 24; i++) {
      const m = this.mines[i];
      if (m.mapStage !== this.mapStage) continue;
      minesSig += `|${m.id}`;
      minesList.push({
        id: m.id,
        ownerId: m.ownerId,
        x: q(m.pos.x),
        z: q(m.pos.z),
        mapStage: m.mapStage,
      });
    }
    const includeMines = isFullTick || minesSig !== this.lastSentMinesSig;
    if (includeMines) this.lastSentMinesSig = minesSig;

    let healingTurretsSig = `${this.mapStage}`;
    const healingTurretsList: NonNullable<WorldSnapshotPayload['healingTurrets']> = [];
    for (let i = 0; i < this.healingTurrets.length && healingTurretsList.length < 12; i++) {
      const h = this.healingTurrets[i];
      if (h.mapStage !== this.mapStage) continue;
      const hp = Math.max(0, Math.round(h.hp));
      const maxHp = Math.max(1, Math.round(h.maxHp));
      healingTurretsSig += `|${h.id}:${hp}:${h.disabled ? 1 : 0}`;
      healingTurretsList.push({
        id: h.id,
        ownerId: h.ownerId,
        x: q(h.pos.x),
        z: q(h.pos.z),
        hp,
        maxHp,
        disabled: h.disabled,
        mapStage: h.mapStage,
      });
    }
    const includeHealingTurrets = isFullTick || healingTurretsSig !== this.lastSentHealingTurretsSig;
    if (includeHealingTurrets) this.lastSentHealingTurretsSig = healingTurretsSig;

    let barricadesSig = `${this.mapStage}:${Math.floor(this.teamPoints)}`;
    const barricadesList: NonNullable<WorldSnapshotPayload['barricades']> = [];
    for (let i = 0; i < this.barricades.length && barricadesList.length < 24; i++) {
      const b = this.barricades[i];
      if (b.mapStage !== this.mapStage) continue;
      const hp = Math.max(0, Math.round(b.hp));
      barricadesSig += `|${b.id}:${hp}`;
      barricadesList.push({ id: b.id, ownerId: b.ownerId, x: q(b.pos.x), z: q(b.pos.z), ry: q(b.ry), hp, maxHp: Math.round(b.maxHp), mapStage: b.mapStage });
    }
    const includeBarricades = isFullTick || barricadesSig !== this.lastSentBarricadesSig;
    if (includeBarricades) this.lastSentBarricadesSig = barricadesSig;

    const snapshot: WorldSnapshotPayload = {
      seq: ++this.netSnapshotSeq,
      wave: this.wave,
      mapStage: this.mapStage,
      mapPrepTimer: this.mapPrepTimer > 0 ? Math.round(this.mapPrepTimer * 10) / 10 : 0,
      queuedToSpawn: this.spawnQueue.length,
      zombies,
      ...(includeDoors ? { doors: doorsList } : {}),
      ...(includePickups ? { pickups: pickupsList } : {}),
      ...(includeTurrets ? { turrets: turretsList } : {}),
      ...(includeMines ? { mines: minesList } : {}),
      ...(includeHealingTurrets ? { healingTurrets: healingTurretsList } : {}),
      ...(includeBarricades ? { barricades: barricadesList } : {}),
      teamPoints: Math.floor(this.teamPoints),
      weather: { ...this.weatherState },
      timeFrozen: hostTimeFrozen,
      randomEvent: this.activeRandomEvent ? { ...this.activeRandomEvent } : null,
      teamGameOver: this.screen === 'gameover' || (allDowned && !this.hasAdminInMatch()),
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
    const nowMs = performance.now();
    this.clientTimeFrozen = Boolean(snap.timeFrozen);
    const incomingPrep =
      typeof snap.mapPrepTimer === 'number' && Number.isFinite(snap.mapPrepTimer)
        ? Math.max(0, snap.mapPrepTimer)
        : 0;
    if (incomingPrep > 0) {
      if (this.mapPrepTimer <= 0) {
        this.mapPrepTimer = incomingPrep;
        this.mapPrepLastBeepSec = Math.ceil(incomingPrep) + 1;
        this.hudDirty = true;
      } else if (Math.abs(incomingPrep - this.mapPrepTimer) > 0.35) {
        this.mapPrepTimer = incomingPrep;
      }
    } else if (this.mapPrepTimer > 0) {
      this.mapPrepTimer = 0;
      this.mapPrepLastBeepSec = 0;
      this.sfx.playPrepComplete();
      this.hudDirty = true;
    }
    if (snap.randomEvent) {
      const prevEvt = this.activeRandomEvent;
      const isNewEvt =
        !prevEvt ||
        prevEvt.id !== snap.randomEvent.id ||
        prevEvt.wave !== snap.randomEvent.wave ||
        snap.randomEvent.timer > prevEvt.timer + 1.5;
      this.activeRandomEvent = { ...snap.randomEvent };
      if (isNewEvt && snap.randomEvent.id in RANDOM_EVENTS) {
        const def = RANDOM_EVENTS[snap.randomEvent.id];
        this.sfx.playPowerup();
        this.showToast(`RANDOM EVENT: ${def.name} (${Math.ceil(snap.randomEvent.timer)}s)`, 3.4);
      }
    } else if (this.activeRandomEvent) {
      this.activeRandomEvent = null;
    }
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
      if (snap.wave > prevWave && prevWave === 1 && this.credits <= 250 && !this.appliedCoopRestoreThisMatch) {
        this.credits += Math.max(0, (snap.wave - 1) * 450);
        this.sendLocalCoopLoadout(true);
      }
      this.createWaveBounty(this.wave);
      this.checkCamoMilestones();
      this.hudDirty = true;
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
    if (Array.isArray(snap.doors)) {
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
          this.sfx.playDoor('breach');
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
          const colors = [
            SECTOR_SIM_THEMES[d.mapStage].doorDefaultHex,
            0x475569,
            0x0f766e,
            0x1d4ed8,
            0x7e22ce,
          ];
          d.panelMat.color.setHex(colors[d.level - 1] || 0x7e22ce);
          if (d.isBroken) d.panelMat.color.multiplyScalar(0.62);
        }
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
          this.releaseZombieRig(z.rig);
        }
      } else {
        byId.set(z.id, z);
      }
    }

    for (const zs of snap.zombies) {
      const isEnraged = Boolean(zs.enraged);
      const isSlow = Boolean(zs.slow);
      const isBurn = Boolean(zs.burn);
      const isStun = Boolean(zs.stun);
      const isAtk = Boolean(zs.atk);
      let z = byId.get(zs.id);
      if (!z) {
        const cfg = ZOMBIE_TYPES[zs.t];
        const rig = this.acquireZombieRig(zs.t, snap.mapStage);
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
          enraged: isEnraged,
          walkPhase: Math.random() * Math.PI * 2,
          attackCd: 0,
          abilityCd: 3,
          abilityIdx: 0,
          hitFlash: 0,
          slowTimer: isSlow ? 1 : 0,
          burnTimer: isBurn ? 1 : 0,
          burnTick: 0,
          empStunTimer: isStun ? 1 : 0,
          knockVel: new THREE.Vector3(zs.ry, 0, 0),
          stuckTimer: 0,
          lastPos: rig.group.position.clone(),
          flankDir: new THREE.Vector2(),
          flankTimer: 0,
          attackAnim: isAtk ? 0.6 : 0,
          flinchTimer: 0,
          leapTime: 0,
          leapDur: 0,
          burnFxCd: 0,
          clientVelX: typeof zs.vx === 'number' && Number.isFinite(zs.vx) ? zs.vx : 0,
          clientVelZ: typeof zs.vz === 'number' && Number.isFinite(zs.vz) ? zs.vz : 0,
          clientNetMs: nowMs,
        };
        this.zombies.push(z);
      } else {
        // Trigger visible hit flash, flinch & crimson blood spray whenever zombie loses HP (from self, host, teammates, or turrets)
        if (zs.hp < z.hp) {
          if (z.hitFlash <= 0.03) {
            const zPos = z.rig.group.position;
            const s = ZOMBIE_TYPES[z.typeKey].scale;
            this.spawnBloodBurst(this.tmpV6.set(zPos.x, zPos.y + 1.2 * s, zPos.z), 6, false);
          }
          z.hitFlash = Math.max(z.hitFlash, 0.12);
          z.flinchTimer = Math.max(z.flinchTimer, 0.18);
          setZombieRigHitFlash(z.rig, 0x991b1b);
        }
        const dtSec = (nowMs - (z.clientNetMs ?? nowMs)) * 0.001;
        const dx = zs.x - z.lastPos.x;
        const dz = zs.z - z.lastPos.z;
        if (dx * dx + dz * dz > 64) {
          z.rig.group.position.set(zs.x, zs.y, zs.z);
          z.clientVelX = 0;
          z.clientVelZ = 0;
        } else {
          const est = estimateJitterSafeVelocity({
            prevVx: z.clientVelX ?? 0,
            prevVz: z.clientVelZ ?? 0,
            dx,
            dz,
            dtSec,
            hostVx: zs.vx,
            hostVz: zs.vz,
            maxSpeed: 18,
          });
          z.clientVelX = est.vx;
          z.clientVelZ = est.vz;
        }
        z.clientNetMs = nowMs;
        z.hp = zs.hp;
        z.maxHp = zs.mhp;
        z.enraged = isEnraged;
        z.slowTimer = isSlow ? 0.5 : 0;
        z.burnTimer = isBurn ? 0.5 : 0;
        z.empStunTimer = isStun ? 0.5 : 0;
        if (isAtk && z.attackAnim <= 0.05) z.attackAnim = 0.85;
        z.lastPos.set(zs.x, zs.y, zs.z);
        z.knockVel.set(zs.ry, 0, 0);
      }
      z.rig.hpBarFill.scale.x = Math.max(0.001, z.hp / Math.max(1, z.maxHp));
    }
    const bossAliveNow = this.hasAliveBoss();
    if (!sameWaveAndStage || this.lastSyncedBossMusicState !== bossAliveNow) {
      this.lastSyncedBossMusicState = bossAliveNow;
      this.syncCombatMusic();
    }

    // Pickups reconcile
    if (Array.isArray(snap.pickups)) {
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
    }

    // Deployables reconcile (authoritative turrets & mines from Host)
    if (Array.isArray(snap.turrets)) {
      const incomingTurrets = this.turretSnapScratch;
      incomingTurrets.clear();
      for (let i = 0; i < snap.turrets.length; i++) {
        incomingTurrets.set(snap.turrets[i].id, snap.turrets[i]);
      }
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
      const incomingMines = this.mineSnapScratch;
      incomingMines.clear();
      for (let i = 0; i < snap.mines.length; i++) {
        incomingMines.set(snap.mines[i].id, snap.mines[i]);
      }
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

    if (Array.isArray(snap.healingTurrets)) {
      const incomingHealing = this.healingTurretSnapScratch;
      incomingHealing.clear();
      for (let i = 0; i < snap.healingTurrets.length; i++) {
        incomingHealing.set(snap.healingTurrets[i].id, snap.healingTurrets[i]);
      }
      for (let i = this.healingTurrets.length - 1; i >= 0; i--) {
        const h = this.healingTurrets[i];
        if (h.mapStage !== this.mapStage) continue;
        const inc = incomingHealing.get(h.id);
        if (!inc) {
          if (h.pendingLocalUntil && nowMs < h.pendingLocalUntil) {
            if (h.placedAt && !h.resentOnce && nowMs - h.placedAt > 650) {
              h.resentOnce = true;
              this.net.send({
                type: 'deploy:placed',
                id: h.id,
                kind: 'healingTurret',
                x: h.pos.x,
                z: h.pos.z,
                mapStage: h.mapStage,
              });
            }
            continue;
          }
          this.scene.remove(h.rig.group);
          disposeObjectSafe(h.rig.group);
          this.healingTurrets.splice(i, 1);
        } else {
          h.pendingLocalUntil = undefined;
          h.ownerId = inc.ownerId;
          h.hp = inc.hp;
          h.maxHp = inc.maxHp;
          h.disabled = inc.disabled;
          incomingHealing.delete(h.id);
        }
      }
      for (const inc of incomingHealing.values()) {
        if (inc.mapStage !== this.mapStage) continue;
        const pos = new THREE.Vector3(inc.x, 0.06, inc.z);
        const rig = createHealingTurretMesh(false);
        rig.group.position.copy(pos);
        this.scene.add(rig.group);
        this.healingTurrets.push({
          id: inc.id,
          ownerId: inc.ownerId,
          rig,
          pos,
          mapStage: inc.mapStage,
          hp: inc.hp,
          maxHp: inc.maxHp,
          disabled: inc.disabled,
          animTime: 0,
          healFxAccum: 0,
        });
      }
    }

    if (typeof snap.teamPoints === 'number' && Number.isFinite(snap.teamPoints)) {
      this.teamPoints = Math.max(0, Math.floor(snap.teamPoints));
    }
    if (snap.weather && ['clear','fog','rain','storm','snow'].includes(snap.weather.kind)) {
      this.weatherState = { ...snap.weather };
      this.applyWeatherState();
    }
    if (Array.isArray(snap.barricades)) {
      const incoming = this.barricadeSnapScratch;
      incoming.clear();
      for (let i = 0; i < snap.barricades.length; i++) incoming.set(snap.barricades[i].id, snap.barricades[i]);
      for (let i = this.barricades.length - 1; i >= 0; i--) {
        const b = this.barricades[i];
        if (b.mapStage !== this.mapStage) continue;
        const inc = incoming.get(b.id);
        if (!inc) {
          if (b.pendingLocalUntil && nowMs < b.pendingLocalUntil) {
            if (b.placedAt && !b.resentOnce && nowMs - b.placedAt > 650) {
              b.resentOnce = true;
              this.net.send({ type: 'deploy:placed', id: b.id, kind: 'barricade', x: b.pos.x, z: b.pos.z, ry: b.ry, mapStage: b.mapStage });
            }
            continue;
          }
          this.scene.remove(b.rig.group);
          disposeObjectSafe(b.rig.group);
          this.barricades.splice(i, 1);
        } else {
          b.pendingLocalUntil = undefined;
          b.ownerId = inc.ownerId;
          b.hp = inc.hp;
          b.maxHp = inc.maxHp;
          this.updateBarricadeHpBar(b);
          incoming.delete(b.id);
        }
      }
      for (const inc of incoming.values()) {
        if (inc.mapStage !== this.mapStage) continue;
        const pos = new THREE.Vector3(inc.x, 0.06, inc.z);
        const rig = createBarricadeMesh(false);
        rig.group.position.copy(pos);
        rig.group.rotation.y = inc.ry;
        this.scene.add(rig.group);
        const nb: BarricadeEntity = { id: inc.id, ownerId: inc.ownerId, rig, pos, ry: inc.ry, mapStage: inc.mapStage, hp: inc.hp, maxHp: inc.maxHp };
        this.updateBarricadeHpBar(nb);
        this.barricades.push(nb);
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
    this.flashlightBeamMesh.visible = this.flashlightOn && !this.thirdPerson && !this.localDowned;
    if (this.localSwatRig?.flashlightLens) this.localSwatRig.flashlightLens.visible = this.flashlightOn;
    if (this.localSwatRig?.flashlightBeam) this.localSwatRig.flashlightBeam.visible = this.flashlightOn;
    this.sfx.playFlashlightClick(this.flashlightOn);
    this.emitHud();
  }

  private triggerFlashlightFlicker(durationSec?: number): void {
    if (!this.flashlightOn) return;
    const dur = durationSec ?? 0.55 + Math.random() * 0.85;
    this.flashlightFlickerDur = dur;
    this.flashlightFlickerTimer = dur;
    this.flashlightFlickerSeed = 0.7 + Math.random() * 11.5;
    this.sfx.playFlashlightFlicker();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.sfx.setMusicEnabled(enabled);
    this.emitHud();
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfx.setSfxEnabled(enabled);
    this.emitHud();
  }

  public setAudioVolume(category: AudioCategory, pct: number): void {
    this.sfx.setAudioVolume(category, pct);
    this.emitHud();
  }

  public resetAudioVolumes(): void {
    this.sfx.resetAudioVolumes();
    this.emitHud();
  }

  private loadLightingPrefs(): void {
    try {
      const raw = window.localStorage.getItem('dz3d_lighting_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        quality: number;
        dynamicLights: boolean;
      }>;
      if (typeof parsed.quality === 'number' && Number.isFinite(parsed.quality)) {
        this.lightQuality = Math.max(0, Math.min(100, Math.round(parsed.quality)));
      }
      if (typeof parsed.dynamicLights === 'boolean') {
        this.dynamicLights = parsed.dynamicLights;
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveLightingPrefs(): void {
    try {
      window.localStorage.setItem(
        'dz3d_lighting_v1',
        JSON.stringify({
          quality: this.lightQuality,
          dynamicLights: this.dynamicLights,
        })
      );
    } catch {
      // ignore storage errors
    }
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
    this.saveLightingPrefs();
    this.emitHud();
  }

  public setDynamicLights(enabled: boolean): void {
    this.dynamicLights = enabled;
    this.currentNightFactor = this.world.updateDayNight(
      this.dynamicLights ? this.dayCyclePhase : 0.72,
      this.playerPivot.position.x,
      this.playerPivot.position.z
    );
    if (this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = false;
      this.world.dirLight.castShadow = false;
    } else if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.saveLightingPrefs();
    this.emitHud();
  }

  private graphicsProfile() {
    return resolveGraphicsProfile({
      isMobile: this.isMobile,
      isLowEnd: this.isLowEnd,
      cores: navigator.hardwareConcurrency || 4,
      themeMode: this.themeMode,
      graphicsMode: this.graphicsMode,
      isSoftwareGl: this.isSoftwareGl,
    });
  }
  private resolvePcMax(): boolean { return this.graphicsProfile().pcMax; }
  private resolveRealistic(): boolean { return this.graphicsProfile().realistic; }
  private refreshGraphicsProfile(): void {
    this.pcMaxActive = this.resolvePcMax();
    this.realisticActive = this.resolveRealistic();
    this.applyGraphicsMode();
  }

  public setGraphicsMode(mode: GraphicsMode): void {
    this.graphicsMode = mode;
    try { window.localStorage.setItem('dz3d_graphics_mode_v1', mode); } catch { /* ignore */ }
    this.refreshGraphicsProfile();
    this.emitHud();
  }

  public setThemeMode(mode: ThemeMode): void {
    this.themeMode = mode;
    try { window.localStorage.setItem('dz3d_theme_mode_v1', mode); } catch { /* ignore */ }
    this.refreshGraphicsProfile();
    this.refreshAllPlayerModels();
    this.emitHud();
  }

  private applyWeatherState(): void {
    // AllWeatherJS (MIT) precipitation + puddles; host picks per wave,
    // clients apply from world snapshot. Quality follows PC Max toggle.
    if (!this.weatherSystem) {
      this.weatherSystem = new WeatherSystem(this.scene, {
        quality: this.pcMaxActive ? 'high' : 'low',
        seed: this.weatherState.seed,
        groundAt: () => 0,
        roofAt: (x, z) => (this.isInsideAnyHouse(x, z, 0) ? 4.2 : null),
        onThunder: () => { try { this.sfx.playThunder(); } catch { /* audio optional */ } },
        puddleCenter: { x: 0, z: 0 },
        puddleAreaRadius: 48,
      });
    }
    this.weatherSystem.setQuality(this.pcMaxActive ? 'high' : 'low');
    const w = this.weatherState;
    const windSpeed = Math.hypot(w.windX, w.windZ) * 8 + 2;
    const windDirDeg = (Math.atan2(w.windX, -w.windZ) * 180) / Math.PI;
    this.weatherSystem.setState(w.kind, w.intensity, { speed: windSpeed, directionDeg: windDirDeg }, w.seed);
  }
  public setPlayerGender(g: 'male' | 'female'): void {
    this.playerGender = g;
    try { window.localStorage.setItem('dz3d_player_gender_v1', g); } catch { /* ignore */ }
    this.playerModels.delete(this.localSwatRig);
    this.refreshAllPlayerModels(); this.emitHud();
  }
  // Attach/swap themed co-op player model (KayKit cartoon / soldier realistic).
  private refreshPlayerModel(rig: SwatPlayerRig, seed: string, badge: number, gender?: 'male' | 'female'): void {
    const realistic = this.realisticActive;
    const prev = this.playerModels.get(rig);
    if (prev && prev.seed === seed && prev.realistic === realistic && prev.gender === gender && prev.inst) {
      prev.inst.badgeMat.color.setHex(badge);
      return;
    }
    const token = (prev?.token ?? 0) + 1;
    prev?.inst?.dispose();
    const entry = { inst: null as PlayerModelInstance | null, seed, badge, realistic, gender, token };
    this.playerModels.set(rig, entry);
    void attachPlayerModel(rig, seed, badge, realistic, rig === this.localSwatRig ? this.playerGender : gender).then((inst) => {
      if (this.playerModels.get(rig)?.token !== token) { inst?.dispose(); return; }
      entry.inst = inst;
    });
  }

  private refreshAllPlayerModels(): void {
    this.refreshPlayerModel(this.localSwatRig, this.coopState.selfId || this.coopState.selfName || 'local', SWAT_BADGE_COLORS[0]);
    for (const rp of this.remotePlayers.values()) this.refreshPlayerModel(rp.rig, rp.id, rp.badgeColor, rp.state.gender);
  }

  // Realistic-only Poly Haven CC0 props/texture, lazy-loaded on first select.
  private ensureRealisticProps(pc: boolean): void {
    if (pc && !this.realisticPropsLoaded) {
      this.realisticPropsLoaded = true;
      this.realisticProps = new THREE.Group();
      this.scene.add(this.realisticProps);
      const base = `${import.meta.env.BASE_URL || '/'}assets/realistic/`;
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      const spots: Array<[number, number, number]> = [[-8.5, -18, 0.4], [2.5, 8, 1.2], [-9, 22, 2.1], [3, -34, 0.9], [-7.5, 38, 1.7]];
      for (const [px, pz, ry] of spots) {
        loader.load(base + 'barrel-01.glb', (g) => {
          const o = g.scene;
          o.position.set(px, 0, pz); o.rotation.y = ry;
          o.traverse((c) => { c.castShadow = this.pcMaxActive; c.receiveShadow = true; });
          this.realisticProps?.add(o);
        }, undefined, () => { /* optional realistic prop */ });
      }
      new THREE.TextureLoader().load(base + 'asphalt-diff-512.jpg', (tex) => {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 44);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        const road = new THREE.Mesh(
          new THREE.PlaneGeometry(13.5, 172),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.05, transparent: true, opacity: 0.88 })
        );
        road.rotation.x = -Math.PI / 2;
        road.position.set(-4, 0.04, 0);
        road.receiveShadow = true;
        this.realisticProps?.add(road);
      }, undefined, () => { /* optional texture */ });
    }
    if (this.realisticProps) this.realisticProps.visible = this.realisticActive && this.mapStage === 1;
  }

  // PC Max (Three.js examples: EffectComposer/UnrealBloomPass/Reflector) vs Chromebook.
  // Antialias is chosen at renderer creation from saved/auto mode; toggling applies
  // bloom/reflections/shadows/DPR/draw distance live, AA fully after reload.
  private applyGraphicsMode(): void {
    const pc = this.pcMaxActive;
    this.camera.far = pc ? 280 : 175;
    this.camera.updateProjectionMatrix();
    this.adaptivePixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, pc ? 2.0 : 1.0);
    this.renderer.setPixelRatio(this.adaptivePixelRatio);
    this.renderer.toneMappingExposure = pc ? 1.02 : 0.86;
    this.renderer.shadowMap.type = pc ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    this.renderer.shadowMap.autoUpdate = pc;
    this.renderer.shadowMap.enabled = this.graphicsProfile().shadows;
    this.renderer.shadowMap.needsUpdate = true;
    if (this.world?.dirLight) {
      this.world.dirLight.castShadow = this.graphicsProfile().shadows;
      const shadowMap = this.world.dirLight.shadow.map;
      if (shadowMap) { shadowMap.dispose(); this.world.dirLight.shadow.map = null; }
      const size = pc ? 2048 : 1024;
      this.world.dirLight.shadow.mapSize.set(size, size);
    }
    if (pc && !this.composer) {
      try {
        this.composer = new EffectComposer(this.renderer);
        this.composer.setPixelRatio(this.adaptivePixelRatio);
        this.composer.setSize(this.containerW, this.containerH);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        const bloom = new UnrealBloomPass(new THREE.Vector2(this.containerW, this.containerH), 0.55, 0.65, 0.72);
        this.composer.addPass(bloom);
        this.composer.addPass(new OutputPass());
      } catch { this.composer = null; }
    }
    if (pc && !this.wetStreet) {
      try {
        // Wet street: dim planar reflection over stage-1 central road only.
        this.wetStreet = new Reflector(new THREE.PlaneGeometry(13, 172), {
          clipBias: 0.003,
          textureWidth: 1024,
          textureHeight: 1024,
          color: 0x3a454d,
        });
        this.wetStreet.rotation.x = -Math.PI / 2;
        this.wetStreet.position.set(-4, 0.055, 0);
        this.scene.add(this.wetStreet);
      } catch { this.wetStreet = null; }
    }
    if (this.wetStreet) this.wetStreet.visible = pc && this.mapStage === 1;
    if (pc && !this.pcMaxPropsLoaded) {
      this.pcMaxPropsLoaded = true;
      this.pcMaxProps = new THREE.Group();
      this.scene.add(this.pcMaxProps);
      const loader = new GLTFLoader();
      const base = `${import.meta.env.BASE_URL || '/'}assets/tokyo/`;
      const extra: Array<[string, number, number, number]> = [
        ['illuminated-sign-column-e01dcf.glb', -52.5, -22, 0.2],
        ['illuminated-sign-column-e01dcf.glb', 52.5, 22, -0.4],
        ['avenue-street-light-b7000e.glb', -52, -70, Math.PI],
        ['avenue-street-light-b7000e.glb', 52, 70, 0],
        ['vehicle-traffic-signal-7c30fc.glb', -40, -52, Math.PI / 2],
        ['vehicle-traffic-signal-7c30fc.glb', 40, 52, -Math.PI / 2],
        ['subway-entrance-46d10e.glb', -18, -54, 0.6],
        ['illuminated-sign-column-e01dcf.glb', 12, 54, 0.3],
      ];
      for (const [file, px, pz, ry] of extra) {
        loader.load(base + file, (gltf) => {
          const obj = gltf.scene;
          obj.position.set(px, 0, pz);
          obj.rotation.y = ry;
          obj.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
          this.pcMaxProps?.add(obj);
          this.renderer.shadowMap.needsUpdate = true;
        }, undefined, () => { /* optional denser prop */ });
      }
    }
    if (this.pcMaxProps) this.pcMaxProps.visible = pc && this.mapStage === 1;
    this.ensureRealisticProps(this.realisticActive);
    if (this.weatherSystem) this.applyWeatherState(); // quality rebuild on toggle
  }

  public setControlMode(mode: ControlMode): void {
    this.controlMode = mode;
    this.isMobile = mode === 'auto' ? detectIsMobileDevice() : mode === 'mobile';
    this.mobileMoveX = 0;
    this.mobileMoveY = 0;
    this.mobileFireDown = false;
    this.mobileSprintDown = false;
    this.mobileReviveDown = false;
    if (this.isMobile) this.exitPointerLock();
    this.refreshGraphicsProfile();
    this.refreshAllPlayerModels();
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
      this.mobileSprintDown = false;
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
    const dYaw = -dx * sens;
    const prevPitch = this.pitch;
    this.yaw += dYaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -Math.PI / 2 + 0.08, Math.PI / 2 - 0.08);
    compensateRecoil(this.recoilState, this.pitch - prevPitch, dYaw);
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

  public setMobileSprint(holding: boolean): void {
    this.mobileSprintDown = holding && this.screen === 'playing';
  }

  /** One big USE button: place deployable, else door/trap/zip, else mystery box, else barricade repair/pack. */
  public mobileInteract(): void {
    if (this.screen !== 'playing') return;
    if (this.deployPreview) { this.placeDeployPreview(); return; }
    const before = this.toast;
    this.interactNearestDoor();
    if (this.toast !== before) return;
    const boxPos = this.world.animatedProps.mysteryBox.position;
    if (this.playerPivot.position.distanceTo(boxPos) <= 4.2) { this.tryUseMysteryBox(); return; }
    this.toggleDeployPreview('barricade');
  }

  public mobileToggleAds(): void {
    if (this.screen !== 'playing') return;
    this.isAds = !this.isAds;
    this.emitHud();
  }

  public mobileJump(): void {
    if (this.screen !== 'playing') return;
    if (this.activeZipLine) {
      this.dismountZipLine(true);
      return;
    }
    if (this.onGround) {
      this.velY = this.isLowGravityActive() ? 9.1 : 7.4;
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

  public mobileDeploy(kind: 'mine' | 'turret' | 'healingTurret' | 'barricade'): void {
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
      if (!this.equippedHotbar.includes(id)) {
        if (this.equippedHotbar.length < MAX_EQUIPPED_WEAPONS) {
          this.equippedHotbar = [...this.equippedHotbar, id];
          this.equipWeapon(id);
        } else {
          this.showToast(`Hotbar full (10/10) — press [\`] to swap ${w.shortName} in`, 2.6);
        }
      } else {
        this.equipWeapon(id);
      }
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
    this.sfx.playPowerup();
    if (this.equippedHotbar.length < MAX_EQUIPPED_WEAPONS) {
      this.equippedHotbar = [...this.equippedHotbar, id];
      this.equipWeapon(id);
      this.showToast(`Purchased & equipped ${w.name}!`);
    } else {
      this.showToast(`Purchased ${w.name}! Stored in Inventory (press [\`] to equip)`, 2.8);
      this.emitHud();
    }
  }

  public equipToHotbarSlot(weaponId: WeaponId, targetSlotIndex?: number): void {
    if (!this.ownedWeapons[weaponId]) return;
    const res = equipWeaponToHotbarSlot(this.equippedHotbar, this.ownedWeapons, weaponId, targetSlotIndex);
    if (!res.changed) {
      if (this.equippedHotbar.length >= MAX_EQUIPPED_WEAPONS && !this.equippedHotbar.includes(weaponId)) {
        this.showToast('Hotbar full (10/10) — drag onto a numbered slot to swap', 2.4);
      }
      return;
    }
    this.equippedHotbar = res.hotbar;
    if (!this.equippedHotbar.includes(this.currentWeapon)) {
      this.equipWeapon(this.equippedHotbar[0], true);
    }
    this.sfx.playDoor('click');
    this.emitHud();
  }

  public unequipFromHotbar(weaponId: WeaponId): void {
    const res = unequipWeaponFromHotbar(this.equippedHotbar, weaponId);
    if (!res.removed) {
      if (res.reason === 'last_weapon') {
        this.showToast('Keep at least 1 weapon equipped', 2.0);
      }
      return;
    }
    this.equippedHotbar = res.hotbar;
    if (!this.equippedHotbar.includes(this.currentWeapon)) {
      this.equipWeapon(this.equippedHotbar[0], true);
    }
    this.sfx.playDoor('click');
    this.emitHud();
  }

  public swapHotbarPositions(fromIndex: number, toIndex: number): void {
    const next = swapHotbarSlots(this.equippedHotbar, fromIndex, toIndex);
    this.equippedHotbar = next;
    this.sfx.playDoor('click');
    this.emitHud();
  }

  public resetHotbarOrder(): void {
    this.equippedHotbar = buildDefaultHotbarFromOwned(this.ownedWeapons, this.currentWeapon);
    if (!this.equippedHotbar.includes(this.currentWeapon)) {
      this.equipWeapon(this.equippedHotbar[0], true);
    }
    this.sfx.playDoor('click');
    this.emitHud();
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
      this.sfx.playDoor('click');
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
      this.showToast(`Equipped ${cfg.name} [Q]`);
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
    this.showToast(`Unlocked ${cfg.name}! Press [Q] to activate.`);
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

  public upgradeFlightCooldown(): void {
    if (!this.ownedAbilities.flight) return;
    const lv = this.flightCooldownLv;
    if (lv >= FLIGHT_COOLDOWN_MAX_LV) return;
    const cost = getFlightCooldownUpgradeCost(lv);
    if (this.credits < cost) {
      this.showToast(`Need $${cost.toLocaleString()}`);
      return;
    }
    this.credits -= cost;
    this.flightCooldownLv = lv + 1;
    const newCd = getAbilityCooldown('flight', this.flightCooldownLv);
    if (this.equippedAbility === 'flight' && this.abilityCooldownTimer > newCd) {
      this.abilityCooldownTimer = newCd;
    }
    this.sfx.playPowerup();
    this.showToast(
      `Aero Flight Cooldown Lv.${this.flightCooldownLv}/${FLIGHT_COOLDOWN_MAX_LV} (-${FLIGHT_COOLDOWN_REDUCTION_PER_LV}s → ${newCd}s)`
    );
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

  public buySupply(kind: 'medkit' | 'ammo' | 'grenade' | 'mine' | 'turret' | 'healingTurret' | 'barricade'): void {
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
      this.showToast('Bought Auto-Turret! Press [J] to deploy.');
    } else if (kind === 'healingTurret') {
      if (this.healingTurretsOwned + this.countOwnedHealingTurrets() >= 2) return this.showToast('Max 2 Healing Turrets');
      if (this.credits < 6000) return this.showToast('Need $6,000');
      this.credits -= 6000;
      this.healingTurretsOwned += 1;
      this.sfx.playPowerup();
      this.showToast('Bought Healing Turret! Press [M] to deploy.');
    } else if (kind === 'barricade') {
      if (this.barricadesOwned + this.countOwnedBarricades() >= 6) return this.showToast('Max 6 Barricades');
      if (this.teamPoints < BARRICADE_COST_TEAM_POINTS)
        return this.showToast(`Need ${BARRICADE_COST_TEAM_POINTS} team points (earn from kills + house loot)`);
      // Guest: optimistic local spend; host deducts authoritatively on deploy:placed and snapshot resyncs.
      this.teamPoints -= BARRICADE_COST_TEAM_POINTS;
      this.barricadesOwned += 1;
      this.sfx.playPowerup();
      this.showToast('Bought Barricade! Press [O] to place.');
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
    return {
      dmg,
      fireRate,
      magSize,
      reloadTime,
      range,
      isLauncher: !!w.isLauncher,
      isRailgun: !!w.isRailgun,
      isPoopGun: !!w.isPoopGun,
      isChickenGun: !!w.isChickenGun,
      isVineBoom: !!w.isVineBoom,
      isJupiterGun: !!w.isJupiterGun,
    };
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

  private hasPermanentFlight(): boolean {
    return (this.canUseDevTools() && this.devFlight) || this.grantedFlight;
  }

  private hasAbilityFlight(): boolean {
    return this.abilityActiveId === 'flight' && this.abilityActiveTimer > 0;
  }

  private hasFlight(): boolean {
    return this.hasPermanentFlight() || this.hasAbilityFlight();
  }

  private getEffectiveSpeedMult(): number {
    const adminSpd = this.canUseDevTools() ? this.devSpeedMult : 1;
    return Math.max(adminSpd, this.grantedSpeedMult);
  }

  private hasZeroCooldowns(): boolean {
    return (this.canUseDevTools() && this.devZeroCooldowns) || this.grantedZeroCooldowns;
  }

  private isLowGravityActive(): boolean {
    return this.activeRandomEvent?.id === 'low_gravity' && this.activeRandomEvent.timer > 0;
  }

  private isDoubleCreditsEventActive(): boolean {
    return this.activeRandomEvent?.id === 'double_credits' && this.activeRandomEvent.timer > 0;
  }

  private isInfiniteAmmoEventActive(): boolean {
    return this.activeRandomEvent?.id === 'infinite_ammo' && this.activeRandomEvent.timer > 0;
  }

  private isOverdriveEventActive(): boolean {
    return this.activeRandomEvent?.id === 'overdrive_rush' && this.activeRandomEvent.timer > 0;
  }

  private triggerRandomEvent(preferredId?: RandomEventId, waveNum = this.wave, showBigBanner = false): void {
    const pool = RANDOM_EVENT_ORDER.filter((id) => id !== this.lastRandomEventId);
    const chosenId: RandomEventId =
      preferredId && preferredId in RANDOM_EVENTS
        ? preferredId
        : pool[Math.floor(Math.random() * pool.length)] || RANDOM_EVENT_ORDER[0];
    this.lastRandomEventId = chosenId;
    this.activeRandomEvent = {
      id: chosenId,
      timer: RANDOM_EVENT_DURATION,
      duration: RANDOM_EVENT_DURATION,
      wave: waveNum,
    };
    const def = RANDOM_EVENTS[chosenId];
    this.sfx.playPowerup();
    this.showToast(`RANDOM EVENT: ${def.name} (${RANDOM_EVENT_DURATION}s) — ${def.summary}`, 3.8);
    if (showBigBanner) {
      const tone = def.accentColor === 'fuchsia' ? 'rose' : def.accentColor;
      this.showBanner(`RANDOM EVENT: ${def.name}`, def.summary, tone);
    }
  }

  public devTriggerRandomEvent(eventId?: RandomEventId): void {
    if (!this.canUseDevTools()) return;
    if (this.isCoopClient()) {
      this.net.send({ type: 'admin:world_action', action: { kind: 'random_event', eventId } });
      this.showToast('Sent Random Event Trigger to Host');
      return;
    }
    this.triggerRandomEvent(eventId, this.wave, true);
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.emitHud();
  }

  private hasInfiniteAmmo(): boolean {
    return (this.canUseDevTools() && this.devInfiniteAmmo) || this.grantedInfiniteAmmo || this.isInfiniteAmmoEventActive();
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
    if (this.isCoopActive()) {
      this.sendLocalNetState(false, true);
      if (this.isCoopClient()) this.sendLocalCoopLoadout(true);
    }
    this.showToast(`+$${clean.toLocaleString()} Credits`);
    this.emitHud();
  }

  public devGiveScore(amount: number): void {
    if (!this.canUseDevTools()) return;
    const clean = Math.round(Number(amount) || 0);
    if (!clean) return;
    this.score = Math.max(0, this.score + clean);
    if (!this.isCoopModeActive() && this.score > this.stats.bestScore) {
      this.stats.bestScore = this.score;
      this.saveStats();
    }
    if (this.isCoopActive()) {
      this.sendLocalNetState(false, true);
      if (this.isCoopClient()) this.sendLocalCoopLoadout(true);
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
    if (!this.isCoopModeActive() && this.kills > this.stats.bestKills) {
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

  public devSwitchMap(stage: MapStage): void {
    if (!this.canUseDevTools()) return;
    if (this.isCoopClient()) {
      this.net.send({ type: 'admin:world_action', action: { kind: 'switch_map', mapStage: stage } });
      this.showToast(`Sent Sector ${stage} Switch to Host`);
      return;
    }
    this.switchMapStage(stage, { triggerPrep: true });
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
    this.showToast(this.devFlight ? 'INFINITE FLIGHT: ON ([SPACE] Up / [T] Down)' : 'INFINITE FLIGHT: OFF');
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
      this.healingTurretsOwned = Math.max(this.healingTurretsOwned, 2);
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
    this.showToast(this.devFreezeZombies ? 'FREEZE ALL SPECTERS: ON' : 'FREEZE ALL SPECTERS: OFF');
    this.emitHud();
  }

  private optimisticallyReviveRemoteTargets(targetId: string): void {
    if (!this.isCoopActive()) return;
    const shouldReviveId = (id: string): boolean => {
      if (id === this.coopState.selfId) return false;
      if (targetId === 'teammates' || targetId === 'all') return true;
      return id === targetId;
    };
    for (const [id, rp] of this.remotePlayers.entries()) {
      if (!shouldReviveId(id)) continue;
      rp.state.downed = false;
      rp.state.hp = Math.max(100, rp.state.maxHp);
      rp.rig.bodyGroup.rotation.x = 0;
      rp.rig.bodyGroup.position.y = 0;
      rp.rig.beacon.visible = false;
      updateSwatNameplate(rp.rig, rp.name, rp.badgeColor, rp.isHost, false, rp.titleIds);
    }
    for (const p of this.coopState.players) {
      if (!shouldReviveId(p.id)) continue;
      p.downed = false;
      p.alive = true;
      p.hp = Math.max(100, p.maxHp);
    }
  }

  private hasAdminInMatch(): boolean {
    if (this.canUseDevTools()) return true;
    if (this.isCoopActive()) {
      return this.coopState.players.some((p) => isAdminDeveloper(p.name));
    }
    return false;
  }

  private isAllDownedAwaitingAdmin(): boolean {
    if (this.screen !== 'playing' || !this.localDowned) return false;
    if (!this.hasAdminInMatch()) return false;
    if (!this.isCoopActive()) return true;
    return this.coopState.players.every((p) => {
      if (p.id === this.coopState.selfId) return this.localDowned;
      const rp = this.remotePlayers.get(p.id);
      if (rp) return rp.state.downed || rp.state.hp <= 0;
      return p.downed || !p.alive || p.hp <= 0;
    });
  }

  public devLastStandRevive(reviveSquad: boolean): void {
    if (!this.canUseDevTools() || !this.localDowned) return;
    this.localDowned = false;
    this.wasAwaitingAdminLastStand = false;
    this.hp = this.maxHp;
    this.stamina = 100;
    this.staminaExhausted = false;
    this.damageFlash = 0;
    this.reviveGraceTimer = 3.2;
    this.revivedByProgress = null;
    this.localSwatRig.bodyGroup.rotation.x = 0;
    this.localSwatRig.bodyGroup.position.y = 0;
    this.localSwatRig.beacon.visible = false;

    if (this.npc.unlocked && this.npc.downed) {
      this.npc.downed = false;
      this.npc.reviveProgress = 0;
      this.npc.hp = this.npc.maxHp;
      this.npc.armor = this.npc.maxArmor;
      this.npcRig.bodyGroup.rotation.x = 0;
      this.npcRig.bodyGroup.position.y = 0;
      this.npcRig.beacon.visible = false;
    }

    // Knock back nearby zombies slightly on Admin Last Stand revive for breathing room
    if (!this.isCoopClient()) {
      const px = this.playerPivot.position.x;
      const pz = this.playerPivot.position.z;
      for (const z of this.zombies) {
        if (z.hp <= 0) continue;
        const dx = z.rig.group.position.x - px;
        const dz = z.rig.group.position.z - pz;
        const dist = Math.hypot(dx, dz);
        if (dist < 7.5) {
          const inv = 1 / (dist || 1);
          const push = (1 - dist / 7.5) * 16 + 4;
          z.knockVel.set(dx * inv * push, 0, dz * inv * push);
          z.empStunTimer = Math.max(z.empStunTimer, 1.5);
        }
      }
    }

    if (reviveSquad && this.isCoopActive()) {
      this.net.send({
        type: 'admin:grant_player',
        targetId: 'teammates',
        gift: { kind: 'heal_revive' },
      });
      this.optimisticallyReviveRemoteTargets('teammates');
    }

    this.sendLocalNetState(false, true);
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.sfx.playPowerup();
    this.showBanner(
      reviveSquad && this.isCoopActive() ? 'ADMIN SQUAD REVIVE' : 'ADMIN LAST STAND REVIVE',
      reviveSquad && this.isCoopActive()
        ? 'Full squad revived with brief invulnerability!'
        : 'Restored to full HP with brief invulnerability!',
      'emerald'
    );
    this.emitHud();
  }

  public devLastStandFailMission(): void {
    if (!this.canUseDevTools() || this.teamGameOverSent) return;
    this.wasAwaitingAdminLastStand = false;
    if (this.isCoopActive()) {
      this.net.send({ type: 'admin:world_action', action: { kind: 'fail_mission' } });
      if (this.isCoopHost()) {
        this.teamGameOverSent = true;
        this.enterGameOver();
        this.sendWorldSnapshot();
      }
      return;
    }
    this.teamGameOverSent = true;
    this.enterGameOver();
  }

  public devFullHealAndShield(): void {
    if (!this.canUseDevTools()) return;
    this.localDowned = false;
    this.wasAwaitingAdminLastStand = false;
    this.reviveGraceTimer = Math.max(this.reviveGraceTimer, 2.5);
    this.hp = this.maxHp;
    this.stamina = 100;
    this.staminaExhausted = false;
    this.damageFlash = 0;
    this.revivedByProgress = null;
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
    if (this.isCoopActive()) {
      this.net.send({
        type: 'admin:grant_player',
        targetId: 'teammates',
        gift: { kind: 'heal_revive' },
      });
      this.optimisticallyReviveRemoteTargets('teammates');
    }
    this.sendLocalNetState(false, true);
    this.sfx.playPowerup();
    this.showToast(
      this.isCoopActive() ? 'Full Health, Stamina & Squad Revive Sent!' : 'Full Health, Stamina & Squad Restored!'
    );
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
    this.sfx.playDoor('lock');
    this.showToast('All Sector Doors Rebuilt & Reinforced Lv.5!');
    this.emitHud();
  }

  public devKillAllZombies(clearWaveQueue = false): void {
    if (!this.canUseDevTools()) return;
    if (this.isCoopClient()) {
      this.net.send({ type: 'admin:world_action', action: { kind: 'kill_all', clearWaveQueue } });
      this.showToast(clearWaveQueue ? 'Sent Wave Clear to Host' : 'Sent Kill All Undead to Host');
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
    this.showToast(clearWaveQueue ? 'Wave Cleared!' : 'Eliminated All Active Undead!');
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
        this.switchMapStage(action.mapStage, { triggerPrep: true });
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
        this.sfx.playDoor('lock');
        this.showToast(`Admin ${adminName} reinforced all doors to Lv.5!`, 2.6);
        break;
      }
      case 'kill_all': {
        if (action.clearWaveQueue) this.spawnQueue = [];
        for (const z of [...this.zombies]) {
          this.damageZombie(z, z.hp + 999999, false, true, z.rig.group.position.clone(), false);
        }
        this.sfx.playExplosion(1.4);
        this.showToast(`Admin ${adminName} ${action.clearWaveQueue ? 'cleared the wave!' : 'eliminated all undead!'}`, 2.6);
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
        this.showToast(`Admin ${adminName}: ${action.enabled ? 'Undead Frozen!' : 'Undead Unfrozen!'}`, 2.5);
        break;
      }
      case 'random_event': {
        this.triggerRandomEvent(action.eventId, this.wave, true);
        this.showToast(`Admin ${adminName} triggered ${RANDOM_EVENTS[this.activeRandomEvent!.id].name}!`, 3.0);
        break;
      }
      case 'nuke': {
        this.applyGrantedPickup('nuke');
        this.net.send({ type: 'pickup:granted', targetId: 'all', kind: 'nuke' });
        break;
      }
      case 'fail_mission': {
        if (!this.teamGameOverSent) {
          this.teamGameOverSent = true;
          this.enterGameOver();
        }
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
    if (!this.isCoopModeActive() && this.score > this.stats.bestScore) {
      this.stats.bestScore = this.score;
      this.saveStats();
    }
    this.devBuyEverything();
    this.empCharge = this.empMax;
    if (this.playerPivot.position.y < 0.5) {
      this.playerPivot.position.y = 0.6;
    }
    this.sendLocalNetState(false, true);
    if (this.isCoopClient()) this.sendLocalCoopLoadout(true);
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
    // Preserve player's current hotbar order and fill open slots up to 10 weapons
    const mergedHotbar = sanitizeEquippedHotbar(this.equippedHotbar, this.ownedWeapons, this.currentWeapon);
    for (const id of WEAPON_ORDER) {
      if (mergedHotbar.length >= MAX_EQUIPPED_WEAPONS) break;
      if (!mergedHotbar.includes(id)) mergedHotbar.push(id);
    }
    this.equippedHotbar = mergedHotbar;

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

    // 4. Unlock & max all Special Abilities + all 4 Elemental Ammo Mods
    this.ownedAbilities = { freeze: true, heal: true, speed: true, overdrive: true, flight: true };
    this.abilityUpgrades = { freeze: 5, heal: 5, speed: 5, overdrive: 5, flight: 5 };
    this.flightCooldownLv = FLIGHT_COOLDOWN_MAX_LV;
    if (!this.equippedAbility) this.equippedAbility = 'overdrive';
    this.ownedAmmoMods = { none: true, cryo: true, fire: true, lightning: true };
    if (this.ammoMod === 'none') this.ammoMod = 'lightning';

    // 5. Max grenades, C4 mines (6 total), and auto-turrets (2 total)
    this.grenades = this.maxGrenades;
    this.minesOwned = Math.max(0, 6 - this.countOwnedMines());
    this.turretsOwned = Math.max(0, 2 - this.countOwnedTurrets());
    this.healingTurretsOwned = Math.max(0, 2 - this.countOwnedHealingTurrets());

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
    if (this.isCoopActive()) {
      this.sendLocalNetState(false, true);
      if (this.isCoopClient()) this.sendLocalCoopLoadout(true);
    }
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
        if (!this.isCoopModeActive() && this.score > this.stats.bestScore) {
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
          this.stamina = 100;
          this.staminaExhausted = false;
          this.damageFlash = 0;
          this.revivedByProgress = null;
          this.localSwatRig.bodyGroup.rotation.x = 0;
          this.localSwatRig.bodyGroup.position.y = 0;
          this.localSwatRig.beacon.visible = false;
          this.sendLocalNetState(false);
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
        const flyControlsHint = this.isMobile ? 'Hold ASCEND / DESCEND' : '[SPACE] Up / [T] Down';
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
          this.healingTurretsOwned = Math.max(this.healingTurretsOwned, 2);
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
        this.wasAwaitingAdminLastStand = false;
        this.reviveGraceTimer = Math.max(this.reviveGraceTimer, 3.0);
        this.hp = this.maxHp;
        this.stamina = 100;
        this.staminaExhausted = false;
        this.damageFlash = 0;
        this.revivedByProgress = null;
        this.localSwatRig.bodyGroup.rotation.x = 0;
        this.localSwatRig.bodyGroup.position.y = 0;
        this.localSwatRig.beacon.visible = false;
        this.sendLocalNetState(false, true);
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
        this.stamina = 100;
        this.staminaExhausted = false;
        this.damageFlash = 0;
        this.revivedByProgress = null;
        this.localSwatRig.bodyGroup.rotation.x = 0;
        this.localSwatRig.bodyGroup.position.y = 0;
        this.localSwatRig.beacon.visible = false;
        this.credits += 1_000_000;
        this.score += 1_000_000;
        if (!this.isCoopModeActive() && this.score > this.stats.bestScore) {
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
    if (this.isCoopActive()) {
      this.sendLocalNetState(false, true);
      if (this.isCoopClient()) this.sendLocalCoopLoadout(true);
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
    const shouldOptimisticallyRevive =
      gift.kind === 'heal_revive' || gift.kind === 'godlike_bundle' || (gift.kind === 'god_mode' && gift.enabled);
    if (targetId === 'all') {
      this.applySelfAdminGift(gift);
      this.net.send({ type: 'admin:grant_player', targetId: 'teammates', gift });
      if (shouldOptimisticallyRevive) this.optimisticallyReviveRemoteTargets('teammates');
      this.showToast(`Gave ${label} to Everyone in Squad!`, 2.6);
      this.emitHud();
      return;
    }

    if (targetId === 'teammates') {
      this.net.send({ type: 'admin:grant_player', targetId: 'teammates', gift });
      if (shouldOptimisticallyRevive) this.optimisticallyReviveRemoteTargets('teammates');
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
    if (shouldOptimisticallyRevive) this.optimisticallyReviveRemoteTargets(targetPlayer.id);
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
    this.sfx.cancelReload();
    this.inspectAnim = 0;
    this.railgunCharge = 0;
    this.wasChargingRail = false;
    this.recoilState.pendingPitch = 0;
    this.recoilState.pendingYaw = 0;
    this.recoilState.viewYawKick = 0;
    const camoId = this.weaponCamos[id] ?? 'default';
    this.weaponRig = buildWeaponViewmodel(id, true, camoId);
    this.weaponHolder.add(this.weaponRig.root);
    // RETROFLESHED GLB viewmodel swap (glock/m4/spas/barrett): procedural rig
    // shows instantly as fallback, GLB replaces it when loaded. Lazy per gun
    // (~0.5MB) so Chromebook only downloads guns actually equipped.
    const glbSpec = WEAPON_GLB[id];
    if (glbSpec) {
      const rig = this.weaponRig;
      const token = ++this.weaponSwapToken;
      const fallbackChildren = [...rig.root.children];
      void loadWeaponGlb(id).then((tpl) => {
        if (!tpl || token !== this.weaponSwapToken || this.weaponRig !== rig || this.currentWeapon !== id) return;
        const glb = tpl.clone(true);
        glb.scale.setScalar(glbSpec.scale);
        glb.position.set(...glbSpec.position);
        fallbackChildren.forEach((c) => { c.visible = false; });
        rig.root.add(glb);
        rig.muzzlePoint.set(...glbSpec.muzzle);
        rig.adsOffset.set(...glbSpec.ads);
        this.muzzleFlashGroup.position.copy(rig.muzzlePoint);
        const rz = THREE.MathUtils.clamp(rig.muzzlePoint.z * 0.58, -0.52, -0.16);
        this.flashlight.position.set(0.038, -0.015, rz);
        this.flashlightBeamMesh.position.set(0.038, -0.015, rz - 0.06);
        // Protect cached GLB geometry/materials from rig dispose traverse.
        const origDispose = rig.dispose;
        rig.dispose = () => { rig.root.remove(glb); origDispose?.(); };
      });
    }
    this.muzzleFlashGroup.position.copy(this.weaponRig.muzzlePoint);
    // Align tactical weapon-light bezel along the equipped firearm's rail
    const railZ = THREE.MathUtils.clamp(this.weaponRig.muzzlePoint.z * 0.58, -0.52, -0.16);
    this.flashlight.position.set(0.038, -0.015, railZ);
    this.flashlightBeamMesh.position.set(0.038, -0.015, railZ - 0.06);
    this.equipAnim = silent ? 0 : 1.0;
    if (!silent) this.sfx.playWeaponDraw(id);
    if (this.isCoopActive()) this.sendLocalNetState(false, true);
    this.emitHud();
  }

  private cycleWeapon(dir: number): void {
    const equipped = this.equippedHotbar.filter((id) => this.ownedWeapons[id]);
    if (equipped.length <= 1) return;
    const idx = equipped.indexOf(this.currentWeapon);
    const baseIdx = idx >= 0 ? idx : 0;
    const next = equipped[(baseIdx + dir + equipped.length) % equipped.length];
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
    if (this.currentWeapon === 'poopgun') {
      this.sfx.playToiletFlush();
    } else if (this.currentWeapon === 'chickengun') {
      this.sfx.playChickenReload();
    } else if (this.currentWeapon === 'vineboom') {
      this.sfx.playVineBoomReload();
    } else if (this.currentWeapon === 'jupiter2011') {
      this.sfx.playJupiterReload();
    } else {
      this.sfx.playReload(this.currentWeapon, stats.reloadTime);
    }
    if (this.isCoopActive()) this.sendLocalNetState(false, true);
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
      const proj =
        horizLenSq > 1e-6
          ? (toZx * camFwd.x + toZz * camFwd.z) / horizLenSq
          : Math.abs(camFwd.y) > 1e-6
            ? (zPos.y + 1.0 * s - camPos.y) / camFwd.y
            : 0;
      if (proj < minZombieDist || proj >= bestDist) continue;
      const hitX = camPos.x + camFwd.x * proj;
      const hitY = camPos.y + camFwd.y * proj;
      const hitZ = camPos.z + camFwd.z * proj;
      const radial = Math.hypot(hitX - zPos.x, hitZ - zPos.z);
      if (radial < 0.55 * s && hitY >= zPos.y - 0.08 && hitY <= zPos.y + 2.15 * s) {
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
      this.sfx.playWeaponDraw(this.currentWeapon);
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
    const rateMult = (this.rapidFireTimer > 0 ? 0.52 : 1) * (this.isOverdriveEventActive() ? 0.72 : 1);
    this.fireCooldown = zeroCd ? 0.035 : stats.fireRate * rateMult;
    this.recoilOffset = Math.min(0.16, this.recoilOffset + stats.recoil);
    addRecoilImpulse(this.recoilState, {
      recoilPitch: stats.recoilPitch,
      recoilYaw: stats.recoilYaw,
      isAds: this.isAds,
    });

    const themeProfile = WEAPON_THEME_PROFILES[id];
    const hasElementalMod = this.ammoMod !== 'none';
    const primaryFlashHex = hasElementalMod ? AMMO_MODS[this.ammoMod].hex : themeProfile.muzzlePrimaryHex;
    const coreFlashHex = hasElementalMod ? 0xfdeaea : themeProfile.muzzleCoreHex;
    this.muzzleFlashGroup.visible = true;
    this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleFlashGroup.scale.setScalar(themeProfile.muzzleScale);
    this.muzzleCoreMat.color.setHex(coreFlashHex);
    this.muzzleWireMat.color.setHex(primaryFlashHex);
    (this.muzzleHaloSprite.material as THREE.SpriteMaterial).color.setHex(primaryFlashHex);
    this.muzzleFlashTimer = 0.055;
    if (this.thirdPerson) {
      this.localSwatRig.muzzleFlash.visible = true;
      this.localSwatFlashTimer = 0.06;
    }
    this.addCameraShake(stats.isShotgun || stats.isLauncher ? 0.14 : stats.recoil * 0.75);
    this.sfx.playShoot(id, this.abilityActiveId === 'overdrive');

    this.camera.updateMatrixWorld(true);
    const muzzleWorld = this.thirdPerson
      ? this.localSwatRig.muzzleFlash.getWorldPosition(this.tmpV5)
      : this.weaponRig
        ? this.tmpV5.copy(this.weaponRig.muzzlePoint).applyMatrix4(this.weaponHolder.matrixWorld)
        : this.camera.getWorldPosition(this.tmpV5);
    if (this.explosionLightTimer <= 0.06) {
      this.triggerExplosionLight(muzzleWorld, primaryFlashHex, 7.5, 20 * themeProfile.muzzleScale, 0.06);
    }

    if (!stats.isLauncher && !stats.isPoopGun && !stats.isChickenGun && !stats.isVineBoom && !stats.isJupiterGun) {
      this.spawnShellCasing(!!stats.isShotgun);
    }

    if (stats.isChickenGun) {
      const camOrigin = this.camera.getWorldPosition(this.tmpV6);
      const camDir = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(this.camera.getWorldQuaternion(this.tmpQ)).normalize();
      let cOrigin = camOrigin;
      let cDir = camDir;
      if (this.thirdPerson) {
        const aimTarget = this.getCrosshairTargetPoint(75, this.tmpV9);
        cOrigin = this.tmpV8.copy(muzzleWorld);
        cDir = aimTarget.sub(cOrigin).normalize();
      }
      const mesh = this.createChickenProjectileMesh(1.1);
      mesh.position.copy(cOrigin).addScaledVector(cDir, this.thirdPerson ? 0.3 : 0.85);
      mesh.quaternion.setFromUnitVectors(this.tmpUnitFwd, cDir);
      this.scene.add(mesh);
      const lobVel = cDir.clone().multiplyScalar(31);
      lobVel.y += 2.4;
      this.projectiles.push({
        kind: 'chicken',
        mesh,
        vel: lobVel,
        damage: stats.damage * this.getActiveDamageMult(),
        radius: stats.blastRadius || 5.5,
        life: 3.4,
        isPlayer: true,
      });
      this.spawnParticles(muzzleWorld, MEME_WEAPONS_VFX.chickenYellowHex, 4);
      if (this.weaponAmmo[id] === 0) {
        if (this.weaponReserve[id] > 0) this.startReload();
        else this.notifyOutOfAmmo(id);
      }
      return;
    }

    if (stats.isVineBoom) {
      const camOrigin = this.camera.getWorldPosition(this.tmpV6);
      const camDir = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(this.camera.getWorldQuaternion(this.tmpQ)).normalize();
      const { minWallDist, minZombieDist } = this.getThirdPersonMinDists(camOrigin, camDir);
      this.fireVineBoomBlast(camOrigin, muzzleWorld, camDir, stats, minWallDist, minZombieDist);
      if (this.weaponAmmo[id] === 0) {
        if (this.weaponReserve[id] > 0) this.startReload();
        else this.notifyOutOfAmmo(id);
      }
      return;
    }

    if (stats.isJupiterGun) {
      const camOrigin = this.camera.getWorldPosition(this.tmpV6);
      const camDir = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(this.camera.getWorldQuaternion(this.tmpQ)).normalize();
      let jOrigin = camOrigin;
      let jDir = camDir;
      if (this.thirdPerson) {
        const aimTarget = this.getCrosshairTargetPoint(90, this.tmpV9);
        jOrigin = this.tmpV8.copy(muzzleWorld);
        jDir = aimTarget.sub(jOrigin).normalize();
      }
      const mesh = this.createJupiterProjectileMesh(1.12);
      mesh.position.copy(jOrigin).addScaledVector(jDir, this.thirdPerson ? 0.3 : 0.95);
      mesh.quaternion.setFromUnitVectors(this.tmpUnitFwd, jDir);
      this.scene.add(mesh);
      const jVel = jDir.clone().multiplyScalar(26);
      jVel.y += 0.7;
      this.projectiles.push({
        kind: 'jupiter',
        mesh,
        vel: jVel,
        damage: stats.damage * this.getActiveDamageMult(),
        radius: stats.blastRadius || 8.8,
        life: 4.0,
        isPlayer: true,
      });
      this.spawnParticles(muzzleWorld, MEME_WEAPONS_VFX.jupiterRingHex, 5);
      if (this.weaponAmmo[id] === 0) {
        if (this.weaponReserve[id] > 0) this.startReload();
        else this.notifyOutOfAmmo(id);
      }
      return;
    }

    if (stats.isPoopGun) {
      const camOrigin = this.camera.getWorldPosition(this.tmpV6);
      const camDir = this.tmpV7.copy(this.tmpUnitFwd).applyQuaternion(this.camera.getWorldQuaternion(this.tmpQ)).normalize();
      let poopOrigin = camOrigin;
      let poopDir = camDir;
      if (this.thirdPerson) {
        const aimTarget = this.getCrosshairTargetPoint(75, this.tmpV9);
        poopOrigin = this.tmpV8.copy(muzzleWorld);
        poopDir = aimTarget.sub(poopOrigin).normalize();
      }
      const mesh = this.createPoopProjectileMesh(1.08);
      mesh.position.copy(poopOrigin).addScaledVector(poopDir, this.thirdPerson ? 0.3 : 0.85);
      mesh.quaternion.setFromUnitVectors(this.tmpUnitFwd, poopDir);
      this.scene.add(mesh);
      const lobVel = poopDir.clone().multiplyScalar(30);
      lobVel.y += 2.8;
      this.projectiles.push({
        kind: 'poop',
        mesh,
        vel: lobVel,
        damage: stats.damage * this.getActiveDamageMult(),
        radius: stats.blastRadius || 5.2,
        life: 3.4,
        isPlayer: true,
      });
      // Puff of stink-green fumes from the plunger bell!
      this.spawnParticles(muzzleWorld, POOP_GUN_VFX.stinkGreenHex, 4);
      if (this.weaponAmmo[id] === 0) {
        if (this.weaponReserve[id] > 0) this.startReload();
        else this.notifyOutOfAmmo(id);
      }
      return;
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
      const mesh = this.createVectorRocketMesh(1.05);
      mesh.position.copy(rocketOrigin).addScaledVector(rocketDir, this.thirdPerson ? 0.25 : 0.9);
      mesh.quaternion.setFromUnitVectors(this.tmpUnitFwd, rocketDir);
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
    const tracerColor = hasElementalMod ? AMMO_MODS[this.ammoMod].hex : themeProfile.tracerOuterHex;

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

    // Check shootable explosive fuel barrels along ray
    const horizLenSq = dir.x * dir.x + dir.z * dir.z;
    let hitBarrel: ExplosiveBarrel | null = null;
    let hitBarrelDist = wallDist;
    for (let i = 0; i < this.world.barrels.length; i++) {
      const b = this.world.barrels[i];
      if (!b.intact || b.mapStage !== this.mapStage) continue;
      const toBx = b.x - origin.x;
      const toBz = b.z - origin.z;
      const proj = horizLenSq > 1e-6 ? (toBx * dir.x + toBz * dir.z) / horizLenSq : 0;
      if (proj < minZombieDist || proj >= hitBarrelDist) continue;
      const hx = origin.x + dir.x * proj;
      const hy = origin.y + dir.y * proj;
      const hz = origin.z + dir.z * proj;
      if (Math.hypot(hx - b.x, hz - b.z) < 0.6 && hy >= -0.05 && hy <= 1.52) {
        hitBarrel = b;
        hitBarrelDist = proj;
      }
    }

    // Gather zombie hits along ray using exact horizontal ray-cylinder distance
    const hits: Array<{ z: ZombieEntity; dist: number; isHead: boolean; pt: THREE.Vector3 }> = [];
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const s = ZOMBIE_TYPES[z.typeKey].scale;
      const zPos = z.rig.group.position;
      const toZx = zPos.x - origin.x;
      const toZz = zPos.z - origin.z;
      const proj =
        horizLenSq > 1e-6
          ? (toZx * dir.x + toZz * dir.z) / horizLenSq
          : Math.abs(dir.y) > 1e-6
            ? (zPos.y + 1.0 * s - origin.y) / dir.y
            : 0;
      if (proj < minZombieDist || proj > wallDist) continue;

      const hitX = origin.x + dir.x * proj;
      const hitY = origin.y + dir.y * proj;
      const hitZ = origin.z + dir.z * proj;
      const radial = Math.hypot(hitX - zPos.x, hitZ - zPos.z);
      const bodyRadius = 0.55 * s;
      const headY = zPos.y + 1.72 * s;
      const isHead = radial < 0.36 * s && Math.abs(hitY - headY) < 0.36 * s;
      const isBody = radial < bodyRadius && hitY >= zPos.y - 0.08 && hitY <= zPos.y + 2.15 * s;
      if (isHead || isBody) {
        hits.push({ z, dist: proj, isHead, pt: new THREE.Vector3(hitX, hitY, hitZ) });
      }
    }

    if (hits.length > 1) hits.sort((a, b) => a.dist - b.dist);
    let endDist = wallDist;
    const hitLimit = Math.min(hits.length, stats.pierceCount);
    const dmgMult = this.getActiveDamageMult();
    if (hitBarrel && (hitLimit === 0 || hitLimit < stats.pierceCount || hitBarrelDist <= hits[hitLimit - 1].dist)) {
      this.detonateBarrel(hitBarrel);
      if (hitLimit === 0 || hitBarrelDist < hits[0].dist) {
        endDist = hitBarrelDist;
      }
    }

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
        setZombieRigHitFlash(h.z.rig, 0x991b1b);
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
      this.spawnBloodBurst(h.pt, h.isHead ? 10 : 6, h.isHead);
      if (h.isHead || broadcastFx) {
        this.spawnImpactRing(h.pt, h.isHead ? 0xdc2626 : tracerColor, h.isHead ? 0.55 : 0.32);
      }
    }

    const themeProfile = WEAPON_THEME_PROFILES[stats.id];
    const endPt = this.tmpV9.copy(origin).addScaledVector(dir, Math.min(endDist, 75));
    if (hitLimit === 0 && wallDist < maxDist && broadcastFx) {
      this.spawnParticles(endPt, 0xfdeaea, 3);
      this.spawnParticles(endPt, tracerColor, 2);
      this.spawnImpactRing(endPt, tracerColor, themeProfile.impactRingScale);
    }
    // Dual-layer tactical vector pulse beam (crimson/ammoMod sheath + blazing chalk inner core)
    this.spawnBeam(muzzleWorld, endPt, tracerColor, themeProfile.tracerRadius, themeProfile.tracerLife);
    this.spawnBeam(
      muzzleWorld,
      endPt,
      themeProfile.tracerCoreHex,
      Math.max(0.006, themeProfile.tracerRadius * 0.44),
      themeProfile.tracerLife * 0.72
    );
    // Rail-Sniper fires extra miniature crimson hexagonal mach rings along trajectory
    if (stats.id === 'sniper' && broadcastFx) {
      const beamLen = muzzleWorld.distanceTo(endPt);
      if (beamLen > 3) {
        const qAlign = this.tmpQ.setFromUnitVectors(this.tmpUnitPosZ, dir);
        for (let r = 1; r <= 2; r++) {
          const mach = new THREE.Mesh(
            this.explosionRingGeo,
            new THREE.MeshBasicMaterial({
              color: tracerColor,
              transparent: true,
              opacity: 0.85,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              toneMapped: false,
            })
          );
          mach.scale.setScalar(0.16);
          mach.position.copy(muzzleWorld).addScaledVector(dir, (r / 3) * Math.min(beamLen, 36));
          mach.quaternion.copy(qAlign);
          this.scene.add(mach);
          this.fxList.push({
            mesh: mach,
            life: 0.2,
            maxLife: 0.2,
            grow: 1.9,
            fade: true,
            easeOut: true,
            spinVel: new THREE.Vector3(0, 0, 7),
          });
        }
      }
    }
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
    const isOver = chargeAmount > 0.82;
    const blastColorHex = isOver ? RAILGUN_SIM_VFX.blastOverHex : RAILGUN_SIM_VFX.blastHex;
    this.camoFireImpulse = 1.0;
    if (!infAmmo) {
      this.weaponAmmo[id] -= 1;
    }
    this.fireCooldown = zeroCd ? 0.05 : stats.fireRate;
    this.recoilOffset = Math.min(0.24, this.recoilOffset + stats.recoil * power * 1.35);
    addRecoilImpulse(this.recoilState, {
      recoilPitch: stats.recoilPitch,
      recoilYaw: stats.recoilYaw,
      isAds: this.isAds,
      power: power * 1.15,
    });
    this.addCameraShake(0.28 + chargeAmount * 0.45);

    this.muzzleFlashGroup.visible = true;
    this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleFlashGroup.scale.setScalar(WEAPON_THEME_PROFILES.railgun.muzzleScale * (0.9 + chargeAmount * 0.55));
    this.muzzleCoreMat.color.setHex(isOver ? RAILGUN_SIM_VFX.beamOverCoreHex : RAILGUN_SIM_VFX.beamCoreHex);
    this.muzzleWireMat.color.setHex(blastColorHex);
    (this.muzzleHaloSprite.material as THREE.SpriteMaterial).color.setHex(blastColorHex);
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
    if (this.explosionLightTimer <= 0.14) {
      this.triggerExplosionLight(muzzleWorld, blastColorHex, 11, 42 + chargeAmount * 48, 0.14);
    }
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

    // Also detonate directly on elevated or ground hostiles intersected along the Railgun beam
    const railHorizSq = dir.x * dir.x + dir.z * dir.z;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const s = ZOMBIE_TYPES[z.typeKey].scale;
      const zPos = z.rig.group.position;
      const proj =
        railHorizSq > 1e-6
          ? ((zPos.x - origin.x) * dir.x + (zPos.z - origin.z) * dir.z) / railHorizSq
          : Math.abs(dir.y) > 1e-6
            ? (zPos.y + 1.0 * s - origin.y) / dir.y
            : 0;
      if (proj < minWallDist || proj >= stopDist) continue;
      const hx = origin.x + dir.x * proj;
      const hy = origin.y + dir.y * proj;
      const hz = origin.z + dir.z * proj;
      if (Math.hypot(hx - zPos.x, hz - zPos.z) < 0.62 * s && hy >= zPos.y - 0.08 && hy <= zPos.y + 2.15 * s) {
        stopDist = proj;
      }
    }

    const impactPt = this.tmpV8.copy(origin).addScaledVector(dir, stopDist);
    const blastRadius = 4.25 + chargeAmount * 12.75;
    const blastDmg = Math.round(stats.damage * power * this.getActiveDamageMult());

    // Spectacular multi-stage Crimson-Obsidian Vector Railgun hyper-beam, hexagonal shock rings & singularity blast
    this.spawnRailgunBlastVfx(muzzleWorld, impactPt, chargeAmount, blastRadius);
    if (this.isCoopActive()) {
      this.net.send({
        type: 'combat:shoot_fx',
        fx: {
          kind: 'railgun',
          start: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z],
          end: [impactPt.x, impactPt.y, impactPt.z],
          color: blastColorHex,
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
        colorHex: blastColorHex,
      });
    } else {
      this.triggerExplosion(impactPt, blastRadius, blastDmg, blastColorHex, true, true, false, true);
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
    const primaryHex = isOver ? RAILGUN_SIM_VFX.beamOverPrimaryHex : RAILGUN_SIM_VFX.beamPrimaryHex;
    const hotHex = isOver ? RAILGUN_SIM_VFX.beamOverCoreHex : RAILGUN_SIM_VFX.beamCoreHex;

    // 1. Triple-layer Crimson-Chalk Hyper-Vector Beam (deep crimson aura + blazing scarlet sheath + chalk-gold core)
    this.spawnBeam(start, end, RAILGUN_SIM_VFX.beamAuraHex, 0.14 + charge * 0.15, 0.44);
    this.spawnBeam(start, end, primaryHex, 0.08 + charge * 0.085, 0.36);
    this.spawnBeam(start, end, hotHex, 0.034 + charge * 0.036, 0.25);

    // 2. Rotating Crimson-Chalk Energy Helix spiraling along the Railgun shot
    if (len > 1.5) {
      const helixMat = new THREE.MeshBasicMaterial({
        color: isOver ? RAILGUN_SIM_VFX.overchargeGoldHex : hotHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const helixMesh = new THREE.Mesh(this.railHelixGeo, helixMat);
      helixMesh.position.copy(start);
      helixMesh.quaternion.setFromUnitVectors(this.tmpUnitUp, dir);
      const helixR = 0.2 + charge * 0.24;
      helixMesh.scale.set(helixR, len, helixR);
      this.scene.add(helixMesh);
      this.fxList.push({
        mesh: helixMesh,
        life: 0.36,
        maxLife: 0.36,
        fade: true,
        spinVel: new THREE.Vector3(0, 18, 0),
      });

      // 3. Hexagonal Mach Vector Shock Rings spaced along the beam trajectory
      const ringCount = Math.min(4, Math.max(2, Math.floor(len / 7)));
      const qAlign = this.tmpQ.setFromUnitVectors(this.tmpUnitPosZ, dir);
      const ringScale = (0.28 + charge * 0.2) / 0.8;
      for (let i = 1; i <= ringCount; i++) {
        const t = i / (ringCount + 0.5);
        const machRing = new THREE.Mesh(
          this.explosionRingGeo,
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? hotHex : primaryHex,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          })
        );
        machRing.scale.setScalar(ringScale);
        machRing.position.copy(start).addScaledVector(dir, t * len);
        machRing.quaternion.copy(qAlign);
        this.scene.add(machRing);
        this.fxList.push({
          mesh: machRing,
          life: 0.3 + i * 0.04,
          maxLife: 0.3 + i * 0.04,
          grow: 2.5 + charge * 2.8,
          fade: true,
          easeOut: true,
          spinVel: new THREE.Vector3(0, 0, 6),
        });
      }
    }

    // 4. Faceted crimson-chalk cooling-vent plasma crystals at muzzle
    for (let i = 0; i < 4; i++) {
      const vent = new THREE.Mesh(
        this.railVentGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? RAILGUN_SIM_VFX.ventHex : primaryHex,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          toneMapped: false,
        })
      );
      vent.position.copy(start);
      this.scene.add(vent);
      this.fxList.push({
        mesh: vent,
        life: 0.32,
        maxLife: 0.32,
        grow: 2.8,
        fade: true,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.75 + Math.random() * 1.1, (Math.random() - 0.5) * 1.6),
        spinVel: new THREE.Vector3(6, 8, 5),
      });
    }

    // 5. Vector Singularity Detonation at Impact (octahedron core + wireframe-caged plasma dome + hexagonal shock rings)
    const flashCore = new THREE.Mesh(
      this.railFlashGeo,
      new THREE.MeshBasicMaterial({
        color: hotHex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    flashCore.position.copy(end);
    this.scene.add(flashCore);
    this.fxList.push({
      mesh: flashCore,
      life: 0.24,
      maxLife: 0.24,
      grow: radius * 0.82,
      fade: true,
      easeOut: true,
      spinVel: new THREE.Vector3(4, 6, 3),
    });

    const domeGroup = new THREE.Group();
    domeGroup.position.copy(end);
    const plasmaDome = new THREE.Mesh(
      this.railDomeGeo,
      new THREE.MeshBasicMaterial({
        color: primaryHex,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const domeWire = new THREE.LineSegments(
      this.railDomeWireGeo,
      new THREE.LineBasicMaterial({
        color: isOver ? RAILGUN_SIM_VFX.overchargeGoldHex : hotHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    domeWire.scale.setScalar(1.06);
    domeGroup.add(plasmaDome, domeWire);
    this.scene.add(domeGroup);
    this.fxList.push({
      mesh: domeGroup,
      life: 0.44,
      maxLife: 0.44,
      grow: radius * 1.12,
      fade: true,
      easeOut: true,
      spinVel: new THREE.Vector3(1.5, 2.8, 1.2),
    });

    const groundTorus = new THREE.Mesh(
      this.railGroundTorusGeo,
      new THREE.MeshBasicMaterial({
        color: isOver ? RAILGUN_SIM_VFX.overchargeGoldHex : hotHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    groundTorus.rotation.x = Math.PI / 2;
    groundTorus.position.set(end.x, Math.max(0.22, end.y), end.z);
    this.scene.add(groundTorus);
    this.fxList.push({ mesh: groundTorus, life: 0.48, maxLife: 0.48, grow: radius * 1.28, fade: true, easeOut: true });

    const tiltedTorus = new THREE.Mesh(
      this.railTiltedTorusGeo,
      new THREE.MeshBasicMaterial({
        color: primaryHex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    tiltedTorus.position.copy(end);
    tiltedTorus.rotation.set(Math.PI / 3, Math.random() * Math.PI, Math.PI / 5);
    this.scene.add(tiltedTorus);
    this.fxList.push({
      mesh: tiltedTorus,
      life: 0.44,
      maxLife: 0.44,
      grow: radius * 1.18,
      fade: true,
      easeOut: true,
      spinVel: new THREE.Vector3(3.8, 4.6, 2.4),
    });

    // 4 crackling crimson-chalk vector lightning arcs shooting out from impact epicenter
    const arcCount = 4;
    for (let a = 0; a < arcCount; a++) {
      const ang = (a / arcCount) * Math.PI * 2 + Math.random() * 0.45;
      const arcLen = Math.min(radius * 0.92, 3.2 + charge * 6.4);
      const mid = this.tmpV9.set(
        end.x + Math.cos(ang) * arcLen * 0.5,
        end.y + 0.65 + Math.random() * 1.85,
        end.z + Math.sin(ang) * arcLen * 0.5
      );
      const tip = this.tmpV10.set(
        end.x + Math.cos(ang) * arcLen,
        Math.max(0.15, end.y + (Math.random() - 0.3) * 1.5),
        end.z + Math.sin(ang) * arcLen
      );
      this.spawnBeam(end, mid, hotHex, 0.04, 0.24);
      this.spawnBeam(mid, tip, primaryHex, 0.028, 0.22);
    }

    // High-performance explosion flash using preallocated scene light (zero shader recompiles)
    this.triggerExplosionLight(end, primaryHex, radius, 95 + charge * 75, 0.44);

    this.spawnParticles(end, hotHex, 8);
    this.spawnParticles(end, primaryHex, 10);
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
    const mesh = this.createVectorGrenadeMesh();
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
    this.meleeCd = zeroCd ? 0 : 0.65; // katana slash, faster than old shove
    this.meleeAnim = 1.0;
    if (this.isCoopActive()) this.sendLocalNetState(false, true); // katana swing visible immediately
    this.recoilOffset = 0.14;
    this.addCameraShake(0.12);
    this.sfx.playMelee();

    const pPos = this.playerPivot.position;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    // Kinetic crimson-chalk vector shock arc VFX in front of player
    const arcGroup = new THREE.Group();
    arcGroup.position.set(pPos.x + fwdX * 1.4, pPos.y + 1.25, pPos.z + fwdZ * 1.4);
    arcGroup.rotation.x = Math.PI / 2;
    arcGroup.rotation.z = -this.yaw - Math.PI * 0.875;
    const arcOuter = new THREE.Mesh(
      this.shoveArcGeo,
      new THREE.MeshBasicMaterial({
        color: PROJECTILE_SIM_VFX.shoveArcHex,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const arcInner = new THREE.Mesh(
      this.shoveArcGeo,
      new THREE.MeshBasicMaterial({
        color: PROJECTILE_SIM_VFX.shoveCoreHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    arcInner.scale.setScalar(0.84);
    arcGroup.add(arcOuter, arcInner);
    this.scene.add(arcGroup);
    this.fxList.push({ mesh: arcGroup, life: 0.24, maxLife: 0.24, grow: 2.3, fade: true, easeOut: true });

    const dmg = Math.round((150 + this.wave * 14) * this.getActiveDamageMult()); // katana
    let hitAny = false;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const dx = z.rig.group.position.x - pPos.x;
      const dz = z.rig.group.position.z - pPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 11.56) continue; // katana reach 3.4m
      const dist = Math.sqrt(dSq) || 1;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      if (dot < 0.05) continue; // wide katana arc
      hitAny = true;
      const hitPt = this.tmpV6.set(z.rig.group.position.x, z.rig.group.position.y + 1.3, z.rig.group.position.z);
      if (this.isCoopClient()) {
        z.hitFlash = 0.12;
        z.flinchTimer = 0.22;
        setZombieRigHitFlash(z.rig, 0x991b1b);
        this.spawnBloodBurst(hitPt, 6, false);
        this.net.send({
          type: 'combat:hit_zombie',
          zombieId: z.id,
          dmg,
          isHeadshot: false,
          hitPt: [hitPt.x, hitPt.y, hitPt.z],
          ammoMod: 'none',
          knockback: [(dx / dist) * 7, (dz / dist) * 7],
        });
      } else {
        z.knockVel.set((dx / dist) * 7, 0, (dz / dist) * 7);
        this.spawnBloodBurst(hitPt, 8, false);
        this.damageZombie(z, dmg, false, false, hitPt, true);
      }
    }
    if (hitAny) this.showToast('Katana Slash!', 0.9);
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
    this.spawnBeam(sky, pPos, PROJECTILE_SIM_VFX.empBeamHex, 0.95, 0.72);
    this.spawnBeam(sky, pPos, PROJECTILE_SIM_VFX.empCoreHex, 0.36, 0.56);
    const dmg = Math.round((520 + this.wave * 55) * (this.hasOneHitKill() ? 10000 : 1));
    if (this.isCoopActive()) {
      this.net.send({
        type: 'combat:shoot_fx',
        fx: {
          kind: 'emp',
          start: [sky.x, sky.y, sky.z],
          end: [pPos.x, pPos.y, pPos.z],
          color: PROJECTILE_SIM_VFX.empBeamHex,
          radius: 24,
        },
      });
    }
    if (this.isCoopClient()) {
      this.triggerExplosionVisualsOnly(pPos, 24, PROJECTILE_SIM_VFX.empBeamHex);
      this.applyClientExplosionHitVisuals(pPos, 24);
      this.net.send({
        type: 'combat:explosion_req',
        pos: [pPos.x, pPos.y, pPos.z],
        radius: 24,
        maxDamage: dmg,
        colorHex: PROJECTILE_SIM_VFX.empBeamHex,
        empStun: true,
      });
    } else {
      this.triggerExplosion(pPos, 24, dmg, PROJECTILE_SIM_VFX.empBeamHex, true, true, false, false, undefined, 'emp');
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
    this.abilityCooldownTimer = zeroCd ? 0 : getAbilityCooldown(id, this.flightCooldownLv);
    if (id === 'heal') {
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.7));
    } else if (id === 'freeze' && this.isCoopActive()) {
      this.net.send({ type: 'coop:time_freeze', duration: dur });
      if (this.isCoopHost()) this.sendWorldSnapshot();
    } else if (id === 'flight') {
      if (this.playerPivot.position.y < 0.5) {
        this.playerPivot.position.y = 0.6;
        this.onGround = false;
        this.velY = 0;
      }
    }
    this.sfx.playPowerup();
    this.showBanner(
      cfg.name.toUpperCase(),
      id === 'flight' ? `Active for ${dur.toFixed(1)}s — [SPACE] Up / [T] Down` : `Active for ${dur.toFixed(1)}s`,
      'cyan'
    );
    this.emitHud();
  }

  // =========================================================================
  // DEPLOYABLES (C4 MINES [V], AUTO-TURRETS [J], HEALING TURRETS [M])
  // =========================================================================
  private toggleDeployPreview(kind: 'mine' | 'turret' | 'healingTurret' | 'barricade'): void {
    if (this.screen !== 'playing') return;
    // Check if near an existing turret owned by this player to pack it back up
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
        this.sfx.playDoor('click');
        this.showToast('Packed up Auto-Turret!');
        this.emitHud();
        return;
      }
    } else if (kind === 'healingTurret' && !this.deployPreview) {
      const pPos = this.playerPivot.position;
      const idx = this.healingTurrets.findIndex(
        (t) =>
          t.mapStage === this.mapStage &&
          this.isLocallyOwnedDeployable(t.ownerId) &&
          t.pos.distanceTo(pPos) < 3.4
      );
      if (idx !== -1) {
        const removed = this.healingTurrets[idx];
        this.scene.remove(removed.rig.group);
        disposeObjectSafe(removed.rig.group);
        this.healingTurrets.splice(idx, 1);
        this.healingTurretsOwned += 1;
        if (this.isCoopActive()) {
          this.net.send({ type: 'deploy:removed', id: removed.id, kind: 'healingTurret' });
        }
        this.sfx.playDoor('click');
        this.showToast('Packed up Healing Turret!');
        this.emitHud();
        return;
      }
    }

    if (kind === 'barricade' && !this.deployPreview) {
      const pPos = this.playerPivot.position;
      const idx = this.barricades.findIndex(
        (b) => b.mapStage === this.mapStage && this.isLocallyOwnedDeployable(b.ownerId) && b.pos.distanceTo(pPos) < 3.4
      );
      if (idx !== -1) {
        const removed = this.barricades[idx];
        // Damaged barricade: repair with team points instead of packing up.
        if (removed.hp < removed.maxHp) {
          const cost = Math.max(10, Math.ceil((removed.maxHp - removed.hp) * 0.25));
          if (this.teamPoints < cost) return this.showToast(`Need ${cost} team points to repair barricade`);
          if (!this.isCoopClient()) this.teamPoints -= cost;
          else this.net.send({ type: 'deploy:repair', id: removed.id, kind: 'barricade' });
          removed.hp = removed.maxHp;
          if (this.isCoopHost()) this.sendWorldSnapshot();
          this.updateBarricadeHpBar(removed);
          this.sfx.playDoor('click');
          this.showToast(`Repaired barricade (-${cost} team points)`);
          this.emitHud();
          return;
        }
        this.scene.remove(removed.rig.group);
        disposeObjectSafe(removed.rig.group);
        this.barricades.splice(idx, 1);
        this.barricadesOwned += 1;
        if (this.isCoopActive()) this.net.send({ type: 'deploy:removed', id: removed.id, kind: 'barricade' });
        this.sfx.playDoor('click');
        this.showToast('Packed up Barricade!');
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
    if (kind === 'healingTurret' && this.healingTurretsOwned <= 0)
      return this.showToast('No Healing Turrets (Buy in Armory [B])');
    if (kind === 'barricade' && this.barricadesOwned <= 0)
      return this.showToast('No Barricades (Buy with team points in Armory [B])');

    this.cancelDeployPreview();
    this.deployPreview = kind;
    this.previewMesh =
      kind === 'mine'
        ? createMineMesh(true)
        : kind === 'turret'
          ? createTurretMesh(true).group
          : kind === 'barricade'
            ? createBarricadeMesh(true).group
            : createHealingTurretMesh(true).group;
    this.scene.add(this.previewMesh);
    const label = kind === 'mine' ? 'C4 Mine' : kind === 'turret' ? 'Auto-Turret' : kind === 'barricade' ? 'Barricade' : 'Healing Turret';
    this.showToast(`Left-Click to place ${label} (Right-Click to cancel)`);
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
      this.sfx.playDoor('click');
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
      this.sfx.playDoor('click');
      this.showToast('Auto-Turret Online!');
    } else if (this.deployPreview === 'healingTurret' && (infAmmo || this.healingTurretsOwned > 0)) {
      if (!infAmmo) this.healingTurretsOwned -= 1;
      const id = this.generateDeployId('healingTurret');
      const rig = createHealingTurretMesh(false);
      rig.group.position.copy(pos);
      this.scene.add(rig.group);
      this.healingTurrets.push({
        id,
        ownerId,
        rig,
        pos,
        mapStage: this.mapStage,
        hp: 1000,
        maxHp: 1000,
        disabled: false,
        animTime: 0,
        healFxAccum: 0,
        pendingLocalUntil: this.isCoopClient() ? nowMs + 2500 : undefined,
        placedAt: nowMs,
      });
      if (this.isCoopActive()) {
        this.net.send({ type: 'deploy:placed', id, kind: 'healingTurret', x: pos.x, z: pos.z, mapStage: this.mapStage });
      }
      this.sfx.playPowerup();
      this.showToast('Healing Turret Online (1,000 HP • Healing Bubble Active)!');
    } else if (this.deployPreview === 'barricade' && (infAmmo || this.barricadesOwned > 0)) {
      if (!infAmmo) this.barricadesOwned -= 1;
      const id = this.generateDeployId('barricade');
      const rig = createBarricadeMesh(false);
      rig.group.position.copy(pos);
      rig.group.rotation.y = this.yaw;
      this.scene.add(rig.group);
      this.barricades.push({
        id, ownerId, rig, pos, ry: this.yaw, mapStage: this.mapStage,
        hp: BARRICADE_MAX_HP, maxHp: BARRICADE_MAX_HP,
        pendingLocalUntil: this.isCoopClient() ? nowMs + 2500 : undefined,
        placedAt: nowMs,
      });
      if (this.isCoopActive()) {
        this.net.send({ type: 'deploy:placed', id, kind: 'barricade', x: pos.x, z: pos.z, ry: this.yaw, mapStage: this.mapStage });
      }
      this.sfx.playDoor('click');
      this.showToast('Barricade Placed! Zombies must break it.');
    }
    this.cancelDeployPreview();
    this.emitHud();
  }

  private updateBarricadeHpBar(b: BarricadeEntity): void {
    const pct = Math.max(0.001, b.hp / Math.max(1, b.maxHp));
    b.rig.hpBarFill.scale.x = pct;
    b.rig.hpBarFill.position.x = -0.58 * (1 - pct);
    (b.rig.hpBarFill.material as THREE.MeshBasicMaterial).color.setHex(pct > 0.5 ? 0xf59e0b : pct > 0.25 ? 0xf97316 : 0xef4444);
    b.rig.hpBarGroup.visible = b.hp < b.maxHp;
  }

  private damageBarricade(b: BarricadeEntity, dmg: number): void {
    if (b.hp <= 0) return;
    b.hp = Math.max(0, b.hp - dmg);
    this.updateBarricadeHpBar(b);
    const nowMs = performance.now();
    if (nowMs - (b.lastHitFxAt ?? 0) >= 160) {
      b.lastHitFxAt = nowMs;
      this.spawnParticles(this.tmpV6.set(b.pos.x, b.pos.y + 1.0, b.pos.z), 0x92400e, 5);
      this.sfx.playMelee();
    }
    if (b.hp <= 0) {
      const idx = this.barricades.indexOf(b);
      if (idx !== -1) this.barricades.splice(idx, 1);
      this.scene.remove(b.rig.group);
      disposeObjectSafe(b.rig.group);
      this.spawnParticles(this.tmpV6.set(b.pos.x, b.pos.y + 0.9, b.pos.z), 0x78350f, 18);
      this.sfx.playDoor('breach');
      this.showToast('Barricade Destroyed!');
      this.hudDirty = true;
    }
  }

  public repairHealingTurret(id?: string): void {
    const pPos = this.playerPivot.position;
    const target = id
      ? this.healingTurrets.find((h) => h.id === id && h.mapStage === this.mapStage)
      : this.healingTurrets.find(
          (h) => h.mapStage === this.mapStage && h.hp < h.maxHp && h.pos.distanceTo(pPos) < 3.8
        );
    if (!target) return;
    if (target.hp >= target.maxHp) {
      this.showToast('Healing Turret already at max HP (1,000/1,000)');
      return;
    }
    const missing = target.maxHp - target.hp;
    const cost = Math.max(50, Math.ceil(missing * 0.5));
    if (this.credits < cost) {
      this.showToast(`Need $${cost.toLocaleString()} credits to repair Healing Turret`);
      return;
    }
    this.credits -= cost;
    target.hp = target.maxHp;
    target.disabled = false;
    target.rig.healingBubble.visible = true;
    target.rig.bubbleRing.visible = true;
    if (target.rig.light) target.rig.light.visible = true;
    target.rig.head.rotation.x = 0;
    (target.rig.statusLed.material as THREE.MeshBasicMaterial).color.setHex(0x34d399);
    (target.rig.hpBarFill.material as THREE.MeshBasicMaterial).color.setHex(0x10b981);
    target.rig.hpBarFill.scale.x = 1.0;
    target.rig.hpBarFill.position.x = 0;
    this.spawnParticles(new THREE.Vector3(target.pos.x, target.pos.y + 1.2, target.pos.z), 0x10b981, 16);
    this.sfx.playPowerup();
    this.showToast(`Repaired Healing Turret to 1,000 HP (-$${cost.toLocaleString()})!`);
    this.emitHud();
  }

  private damageHealingTurret(ht: HealingTurretEntity, dmg: number): void {
    if (ht.hp <= 0) return;
    ht.hp = Math.max(0, ht.hp - dmg);
    const pct = Math.max(0.001, ht.hp / ht.maxHp);
    ht.rig.hpBarFill.scale.x = pct;
    ht.rig.hpBarFill.position.x = -0.34 * (1 - pct);
    const fillColor = pct > 0.5 ? 0x10b981 : pct > 0.25 ? 0xf59e0b : 0xef4444;
    (ht.rig.hpBarFill.material as THREE.MeshBasicMaterial).color.setHex(fillColor);

    const nowMs = performance.now();
    if (nowMs - (ht.lastHitFxAt ?? 0) >= 140) {
      ht.lastHitFxAt = nowMs;
      this.spawnParticles(this.tmpV6.set(ht.pos.x, ht.pos.y + 1.1, ht.pos.z), 0x10b981, 2);
      this.sfx.playHit();
    }

    if (ht.hp <= 0) {
      ht.disabled = true;
      ht.rig.healingBubble.visible = false;
      ht.rig.bubbleRing.visible = false;
      if (ht.rig.light) ht.rig.light.visible = false;
      ht.rig.head.rotation.x = 0.38;
      (ht.rig.statusLed.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
      (ht.rig.hpBarFill.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
      this.spawnParticles(this.tmpV6.set(ht.pos.x, ht.pos.y + 1.1, ht.pos.z), 0xef4444, 14);
      this.spawnParticles(this.tmpV6.set(ht.pos.x, ht.pos.y + 1.3, ht.pos.z), 0x334155, 10);
      this.sfx.playExplosion(0.35);
      this.addCameraShake(0.08);
      const repairCost = Math.ceil(ht.maxHp * 0.5);
      this.showToast(`Healing Turret Breached! (Approach & press [E] to repair for $${repairCost})`, 3.5);
      this.emitHud();
      return;
    }
    this.hudDirty = true;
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

  private detonateBarrel(b: ExplosiveBarrel): void {
    if (!b.intact) return;
    b.intact = false;
    b.chainDelay = 0;
    b.respawnTimer = 35;
    b.mesh.visible = false;
    const radius = 8.4;
    const dmg = Math.round((320 + this.wave * 34) * this.getActiveDamageMult());
    const center = new THREE.Vector3(b.x, 0.9, b.z);
    if (this.isCoopClient()) {
      this.triggerExplosionVisualsOnly(center, radius, 0xf97316);
      this.applyClientExplosionHitVisuals(center, radius);
      this.net.send({
        type: 'combat:explosion_req',
        pos: [center.x, center.y, center.z],
        radius,
        maxDamage: dmg,
        colorHex: 0xf97316,
      });
      // Local chain-reaction timing for adjacent intact barrels
      for (let i = 0; i < this.world.barrels.length; i++) {
        const nb = this.world.barrels[i];
        if (!nb.intact || nb.mapStage !== this.mapStage || nb.chainDelay > 0) continue;
        if (Math.hypot(nb.x - b.x, nb.z - b.z) <= radius + 0.9) {
          nb.chainDelay = 0.16 + Math.random() * 0.08;
        }
      }
    } else {
      this.triggerExplosion(center, radius, dmg, 0xf97316, true, true, false, false, undefined, 'barrel');
    }
    this.showToast('FUEL BARREL DETONATED!');
  }

  private getNearestWorldTrap(): WorldTrap | null {
    const pPos = this.playerPivot.position;
    if (pPos.y > 3.5) return null;
    let best: WorldTrap | null = null;
    let bestD = 4.6;
    for (let i = 0; i < this.world.traps.length; i++) {
      const t = this.world.traps[i];
      if (t.mapStage !== this.mapStage) continue;
      const d = Math.hypot(t.x - pPos.x, t.z - pPos.z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  private getNearestZipLine(): { line: ZipLine; fromEnd: boolean; dist: number } | null {
    const pPos = this.playerPivot.position;
    if (pPos.y > 5.5) return null;
    let best: { line: ZipLine; fromEnd: boolean; dist: number } | null = null;
    let bestD = 4.2;
    for (let i = 0; i < this.world.zipLines.length; i++) {
      const zl = this.world.zipLines[i];
      if (zl.mapStage !== this.mapStage) continue;
      const dStart = Math.hypot(zl.start.x - pPos.x, zl.start.z - pPos.z);
      if (dStart < bestD) {
        bestD = dStart;
        best = { line: zl, fromEnd: false, dist: dStart };
      }
      const dEnd = Math.hypot(zl.end.x - pPos.x, zl.end.z - pPos.z);
      if (dEnd < bestD) {
        bestD = dEnd;
        best = { line: zl, fromEnd: true, dist: dEnd };
      }
    }
    return best;
  }

  public activateNearestTrap(): void {
    if (this.screen !== 'playing' || this.localDowned) return;
    const t = this.getNearestWorldTrap();
    if (!t) return;
    if (t.activeTimer > 0) {
      this.showToast(`${t.name} active (${Math.ceil(t.activeTimer)}s left)`);
      return;
    }
    const zeroCd = this.hasZeroCooldowns();
    if (!zeroCd && t.cooldownTimer > 0) {
      this.showToast(`${t.name} on cooldown (${Math.ceil(t.cooldownTimer)}s left)`);
      return;
    }
    if (!zeroCd && this.globalTrapCooldown > 0) {
      this.showToast(`Trap Power Grid recharging (${Math.ceil(this.globalTrapCooldown)}s)`);
      return;
    }
    const cost = t.cost;
    if (cost > 0 && this.credits < cost) {
      this.showToast(`Need $${cost.toLocaleString()} for ${t.name}`);
      return;
    }
    if (cost > 0) this.credits -= cost;
    t.activeTimer = this.trapActiveSec;
    t.cooldownTimer = 0;
    t.tickAccum = 0.05;
    t.fxGroup.visible = true;
    this.globalTrapCooldown = zeroCd ? 0 : this.globalTrapCooldownSec;
    this.sfx.playTrapActivate(t.kind);
    this.addCameraShake(0.16);
    const fxColor = t.kind === 'tesla' ? 0x38bdf8 : t.kind === 'cryo' ? 0x67e8f9 : 0xf97316;
    this.spawnParticles(this.tmpV7.set(t.x, 1.5, t.z), fxColor, 16);
    this.showToast(`${t.name.toUpperCase()} ENGAGED! (${this.trapActiveSec}s • ${this.trapCooldownSec}s CD)`);
    this.emitHud();
  }

  public interactNearestZipLine(): void {
    if (this.screen !== 'playing' || this.localDowned) return;
    if (this.activeZipLine) {
      this.dismountZipLine(true);
      return;
    }
    if (this.zipLineCd > 0) return;
    const near = this.getNearestZipLine();
    if (!near) return;
    const totalDist = Math.max(4, near.line.start.distanceTo(near.line.end));
    this.activeZipLine = {
      line: near.line,
      fromEnd: near.fromEnd,
      progress: 0,
      totalDist,
    };
    this.velY = 0;
    this.padVelX = 0;
    this.padVelZ = 0;
    this.onGround = false;
    this.wasOnGround = false;
    this.zipDismountKeyWasDown = this.keys.has('Space');
    this.sfx.playZipLineStart();
    this.showToast(`ZIP-LINE: ${near.line.label.toUpperCase()} — [SPACE] TO DROP`);
    this.emitHud();
  }

  public dismountZipLine(jumpedOff = false): void {
    if (!this.activeZipLine) return;
    const az = this.activeZipLine;
    const a = az.fromEnd ? az.line.end : az.line.start;
    const b = az.fromEnd ? az.line.start : az.line.end;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const carry = az.line.speed * (jumpedOff ? 0.42 : 0.28);
    this.padVelX = (dx / len) * carry;
    this.padVelZ = (dz / len) * carry;
    this.velY = jumpedOff ? 5.2 : 1.8;
    this.activeZipLine = null;
    this.zipLineCd = 0.45;
    this.onGround = false;
    this.wasOnGround = false;
    this.emitHud();
  }

  private interactNearestDoor(): void {
    if (this.activeZipLine) {
      this.dismountZipLine(true);
      return;
    }
    const pPos = this.playerPivot.position;
    const nearZip = this.getNearestZipLine();
    if (nearZip) {
      this.interactNearestZipLine();
      return;
    }
    const damagedTurret = this.healingTurrets.find(
      (h) => h.mapStage === this.mapStage && h.hp < h.maxHp && h.pos.distanceTo(pPos) < 3.8
    );
    if (damagedTurret) {
      this.repairHealingTurret(damagedTurret.id);
      return;
    }

    const nearTrap = this.getNearestWorldTrap();
    const d = this.getNearestDoor();
    if (nearTrap) {
      const trapDist = Math.hypot(nearTrap.x - pPos.x, nearTrap.z - pPos.z);
      const doorDist = d ? Math.hypot(d.cx - pPos.x, d.cz - pPos.z) : Infinity;
      if (trapDist <= doorDist + 0.5) {
        this.activateNearestTrap();
        return;
      }
    }
    if (!d) return;
    const doorIdx = this.world.doors.indexOf(d);
    if (d.isBroken) {
      const cost = this.getDoorRepairCost(d);
      if (this.credits < cost) return this.showToast(`Need $${cost} to rebuild door`);
      this.credits -= cost;
      if (this.isCoopClient()) {
        this.sfx.playDoor('lock');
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
      const colors = [
        SECTOR_SIM_THEMES[d.mapStage].doorDefaultHex,
        0x475569,
        0x0f766e,
        0x1d4ed8,
        0x7e22ce,
      ];
      d.panelMat.color.setHex(colors[d.level - 1] || 0x7e22ce);
      this.sfx.playDoor('lock');
      this.showToast(`Rebuilt ${d.name} Door!`);
    } else {
      if (this.isCoopClient()) {
        this.sfx.playDoor(d.isOpen ? 'close' : 'open');
        this.net.send({ type: 'door:action', doorIdx, action: 'toggle' });
        return;
      }
      d.isOpen = !d.isOpen;
      d.swingVel = d.isOpen ? 2.8 : -3.4;
      this.sfx.playDoor(d.isOpen ? 'open' : 'close');
      // Subtle rusted iron & concrete dust puff when heavy bulkhead door swings/slams
      this.spawnParticles(this.tmpV6.set(d.cx, 1.4, d.cz), 0x57534e, d.isOpen ? 4 : 7);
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
    const colors = [
      SECTOR_SIM_THEMES[d.mapStage].doorDefaultHex,
      0x475569,
      0x0f766e,
      0x1d4ed8,
      0x7e22ce,
    ];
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
      if (this.equippedHotbar.includes(picked)) {
        this.equipWeapon(picked);
      } else if (this.equippedHotbar.length < MAX_EQUIPPED_WEAPONS) {
        this.equippedHotbar = [...this.equippedHotbar, picked];
        this.equipWeapon(picked);
      }
      this.sfx.playPowerup();
      this.showBanner(
        'MYSTERY BOX UNLOCK',
        this.equippedHotbar.includes(picked)
          ? `Acquired ${w.name}!`
          : `Acquired ${w.name}! Press [\`] Inventory to equip`,
        'amber'
      );
      this.emitHud();
    }, 1100);
  }

  public setAutoRushEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    this.autoRushEnabled = next;
    this.kHoldActive = false;
    this.kHoldTimer = 0;
    this.autoRushDrainAccum = 0;
    if (next) {
      this.sfx.playPowerup();
      this.showBanner('AUTO-RUSH ACTIVE', 'All wave monsters spawn at once until turned off', 'amber');
      this.showToast('Auto-Rush ON — Press [K] anytime to turn off', 3.2);
      if (this.screen === 'playing') {
        if (this.isCoopClient()) {
          this.net.send({ type: 'wave:rush' });
        } else if (this.mapPrepTimer > 0) {
          this.finishMapPrepCountdown(true);
        }
      }
    } else {
      this.showToast('Auto-Rush OFF', 2.0);
    }
    this.emitHud();
  }

  public setRushButtonHeld(held: boolean): void {
    if (held) {
      if (this.screen !== 'playing') return;
      if (this.autoRushEnabled) {
        this.setAutoRushEnabled(false);
        return;
      }
      this.triggerBatchRush();
      this.kHoldActive = true;
      this.kHoldTimer = 0;
      this.hudDirty = true;
    } else if (this.kHoldActive) {
      this.kHoldActive = false;
      this.kHoldTimer = 0;
      this.hudDirty = true;
    }
  }

  public triggerBatchRush(): void {
    if (this.screen !== 'playing') return;
    if (this.isCoopClient()) {
      this.net.send({ type: 'wave:rush' });
      return;
    }
    if (this.mapPrepTimer > 0) {
      this.finishMapPrepCountdown(true);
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
  private startMapPrepCountdown(duration = MAP_PREP_DURATION_SEC, deferOpeningBurst = true): void {
    this.mapPrepTimer = Math.max(0, duration);
    this.mapPrepLastBeepSec = Math.ceil(this.mapPrepTimer) + 1;
    this.pendingOpeningBurst = deferOpeningBurst;
    this.spawnTimer = 0;
    this.waveDelayTimer = 0;
    this.hudDirty = true;
  }

  private finishMapPrepCountdown(skipped = false): void {
    this.mapPrepTimer = 0;
    this.mapPrepLastBeepSec = 0;
    this.spawnTimer = 0;
    this.hudDirty = true;
    this.sfx.playPrepComplete();

    if (!this.isCoopClient()) {
      if (this.pendingOpeningBurst) {
        this.pendingOpeningBurst = false;
        const openingBurst = Math.min(
          this.spawnQueue.length,
          Math.max(0, 56 - this.zombies.length),
          Math.min(6, 2 + Math.floor(this.wave * 0.45))
        );
        for (let i = 0; i < openingBurst; i++) {
          const next = this.spawnQueue.shift();
          if (next) this.spawnZombie(next);
        }
      }
      if (this.pendingRandomEventWave > 0) {
        const evtWave = this.pendingRandomEventWave;
        this.pendingRandomEventWave = 0;
        this.triggerRandomEvent(undefined, evtWave, false);
      }
    } else {
      this.pendingOpeningBurst = false;
      this.pendingRandomEventWave = 0;
    }

    const isBossWave = this.wave % 5 === 0;
    const bossCount = isBossWave ? (this.wave >= 51 ? 2 : 1) : 0;
    const waveHostilesCount = this.zombies.length + this.spawnQueue.length;
    this.showBanner(
      bossCount >= 2
        ? `DUAL BOSS WAVE ${this.wave}`
        : isBossWave
          ? `BOSS WAVE ${this.wave}`
          : `WAVE ${this.wave} LIVE`,
      `${MAP_NAMES[this.mapStage]} — ${waveHostilesCount} Hostiles Inbound`,
      isBossWave ? 'rose' : 'emerald'
    );
    if (skipped) {
      this.showToast('Preparation skipped — Hostiles Inbound!');
    }
    if (this.isCoopHost()) this.sendWorldSnapshot();
    this.emitHud();
  }

  private switchMapStage(stage: MapStage, opts?: { triggerPrep?: boolean }): void {
    if (this.mapStage === stage) return;
    this.mapStage = stage;
    this.world.activateMap(stage);
    for (let i = 0; i < this.bloodPools.length; i++) {
      const bp = this.bloodPools[i];
      bp.mesh.visible = bp.mapStage === stage;
    }
    this.world.resetDoors();
    this.world.resetWorldInteractables(false);
    this.activeZipLine = null;
    this.padVelX = 0;
    this.padVelZ = 0;
    this.jumpPadCd = 0;
    this.zipLineCd = 0;
    this.globalTrapCooldown = 0;
    const desiredFar = stage === 7 ? 260 : 175;
    if (this.camera.far !== desiredFar) {
      this.camera.far = desiredFar;
      this.camera.updateProjectionMatrix();
    }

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
    if (this.healingTurrets.length > 0) {
      this.healingTurretsOwned += this.countOwnedHealingTurrets();
      for (let i = 0; i < this.healingTurrets.length; i++) {
        this.scene.remove(this.healingTurrets[i].rig.group);
        disposeObjectSafe(this.healingTurrets[i].rig.group);
      }
      this.healingTurrets = [];
    }

    if (this.barricades.length > 0) {
      this.barricadesOwned += this.countOwnedBarricades();
      for (let i = 0; i < this.barricades.length; i++) {
        this.scene.remove(this.barricades[i].rig.group);
        disposeObjectSafe(this.barricades[i].rig.group);
      }
      this.barricades = [];
    }

    if (opts?.triggerPrep && !this.isCoopClient()) {
      // Re-queue any active hostiles so the squad gets a clean 10s prep window on arrival
      const requeued: ZombieTypeKey[] = [];
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        requeued.push(z.typeKey);
        this.scene.remove(z.rig.group);
        this.releaseZombieRig(z.rig);
      }
      this.zombies = [];
      if (requeued.length > 0) {
        this.spawnQueue.unshift(...requeued);
      }
      this.startMapPrepCountdown(MAP_PREP_DURATION_SEC, true);
    } else {
      // Re-theme any active zombies to match the newly activated sector
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        const oldPos = z.rig.group.position.clone();
        const oldRotY = z.rig.group.rotation.y;
        const oldHpScale = z.rig.hpBarFill.scale.x;
        this.scene.remove(z.rig.group);
        this.releaseZombieRig(z.rig);
        const newRig = this.acquireZombieRig(z.typeKey, stage);
        newRig.group.position.copy(oldPos);
        const cfg = ZOMBIE_TYPES[z.typeKey];
        const housePad = Math.max(3.5, 2.4 + cfg.scale * 1.5);
        if (this.isInsideAnyHouse(newRig.group.position.x, newRig.group.position.z, housePad * 0.75)) {
          this.ejectFromHouses(newRig.group.position, housePad);
        }
        this.resolveCollision(newRig.group.position, 0.65 * cfg.scale);
        newRig.group.rotation.y = oldRotY;
        newRig.hpBarFill.scale.x = oldHpScale;
        z.rig = newRig;
        z.lastPos.copy(newRig.group.position);
        this.scene.add(newRig.group);
      }
    }

    this.playerPivot.position.set(0, 0, 12);
    if (this.npc.unlocked) this.placeNpcNearPlayer();
    if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
    this.showBanner(
      `渋谷 ${MAP_NAMES[stage].toUpperCase()}`,
      opts?.triggerPrep || this.mapPrepTimer > 0
        ? `${MAP_PREP_DURATION_SEC}s Preparation — Deploy Defenses & Armory [B]`
        : 'Deployables returned to inventory',
      'amber'
    );
  }

  private startWave(waveNum: number, isResumed = false): void {
    this.wave = waveNum;
    this.hudDirty = true;
    if (!this.isCoopClient()) {
      const kinds = ['fog','rain','clear','storm','rain','snow','fog','storm'] as const;
      const seed = (waveNum * 2654435761) >>> 0;
      this.weatherState = { kind: kinds[seed % kinds.length], seed, intensity: 0.45 + (seed % 50) / 100, windX: ((seed >> 3) % 100) / 50 - 1, windZ: ((seed >> 7) % 100) / 50 - 1, startedAtWave: waveNum };
      this.applyWeatherState();
    }
    const targetStage: MapStage = getMapStageForWave(waveNum);
    const arrivedNewMap = targetStage !== this.mapStage || waveNum === 1 || isResumed;
    if (targetStage !== this.mapStage) this.switchMapStage(targetStage);
    // Respawn exploded fuel barrels each new wave
    this.world.resetWorldInteractables(true);

    // Clear old house crates; spawn loot containers inside enterable houses each wave
    // (Kenney cardboardBoxClosed GLB, CC0, swapped in async; fallback crate mesh otherwise).
    this.pickups = this.pickups.filter((p) => {
      if (p.type === 'ammo' || p.type === 'loot') {
        this.scene.remove(p.mesh);
        disposeObjectSafe(p.mesh);
        return false;
      }
      return true;
    });
    {
      const spots = this.world.houseSpots.filter((s) => s.mapStage === this.mapStage);
      const streetSpots = this.mapStage === 1 ? [{x:-46,z:-46},{x:46,z:-46},{x:-46,z:46},{x:46,z:46},{x:-4,z:-72},{x:-4,z:72},{x:-72,z:0},{x:72,z:0}] : [];
      const allSpots = [...spots, ...streetSpots];
      const shuffled = [...allSpots].sort(() => Math.random() - 0.5).slice(0, Math.min(6, allSpots.length));
      for (const spot of shuffled) {
        const mesh = createPickupModel('loot');
        mesh.position.set(spot.x, 0.3, spot.z);
        this.scene.add(mesh);
        this.pickups.push({ id: this.nextEntityId++, type: 'loot', mesh, life: 999 });
        new GLTFLoader().load(
          `${import.meta.env.BASE_URL || '/'}assets/tokyo/cardboardBoxClosed.glb`,
          (gltf) => {
            if (!mesh.parent) return;
            while (mesh.children.length > 0) mesh.remove(mesh.children[0]);
            const boxMesh = gltf.scene;
            boxMesh.scale.setScalar(3.2);
            boxMesh.position.set(-0.34, -0.3, 0.34);
            boxMesh.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
            mesh.add(boxMesh);
          },
          undefined,
          () => { /* fallback crate stays */ }
        );
      }
      if (waveNum >= 2 && spots.length > 0) {
        const spot = spots[Math.floor(Math.random() * spots.length)];
        const mesh = createPickupModel('ammo');
        mesh.position.set(spot.x + 1.6, 0.45, spot.z + 1.6);
        this.scene.add(mesh);
        this.pickups.push({ id: this.nextEntityId++, type: 'ammo', mesh, life: 999 });
      }
    }

    // Build wave queue
    this.spawnQueue = [];
    const coopPlayers = this.isCoopActive() ? Math.max(1, this.coopState.players.length) : 1;
    const totalCount = Math.min(120, Math.round((7 + waveNum * 4) * (1 + 0.45 * (coopPlayers - 1))));
    const isBossWave = waveNum % 5 === 0;
    const bossCount = isBossWave ? (waveNum >= 51 ? 2 : 1) : 0;
    if (bossCount > 0) {
      const bossPool: ZombieTypeKey[] = ['boss_overlord', 'boss_necromancer', 'boss_executioner'];
      for (let b = 0; b < bossCount; b++) {
        const idx = Math.floor(Math.random() * bossPool.length);
        const chosen = bossPool.splice(idx, 1)[0] ?? 'boss_overlord';
        this.spawnQueue.push(chosen);
      }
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

    const waveHostilesCount = this.spawnQueue.length;
    this.spawnTimer = 0;
    this.waveDelayTimer = 0;
    this.pendingRandomEventWave = 0;
    this.createWaveBounty(waveNum);

    if (arrivedNewMap) {
      this.startMapPrepCountdown(MAP_PREP_DURATION_SEC, true);
      if (!isResumed && waveNum > 0 && waveNum % 5 === 0) {
        this.pendingRandomEventWave = waveNum;
      }
      this.showBanner(
        isResumed
          ? `RESUMED WAVE ${waveNum} — 渋谷 SHIBUYA FOG`
          : `渋谷 ${MAP_NAMES[this.mapStage].toUpperCase()}`,
        `${MAP_PREP_DURATION_SEC}s Preparation — Deploy Defenses & Armory [B]`,
        isResumed ? 'cyan' : 'amber'
      );
    } else {
      this.mapPrepTimer = 0;
      this.mapPrepLastBeepSec = 0;
      this.pendingOpeningBurst = false;
      const openingBurst = Math.min(
        this.spawnQueue.length,
        Math.max(0, 56 - this.zombies.length),
        Math.min(6, 2 + Math.floor(waveNum * 0.45))
      );
      for (let i = 0; i < openingBurst; i++) {
        const next = this.spawnQueue.shift();
        if (next) this.spawnZombie(next);
      }

      if (!isResumed && waveNum > 0 && waveNum % 5 === 0) {
        this.triggerRandomEvent(undefined, waveNum, false);
      }
      this.showBanner(
        bossCount >= 2
          ? `DUAL BOSS WAVE ${waveNum}`
          : isBossWave
            ? `BOSS WAVE ${waveNum}`
            : `WAVE ${waveNum}`,
        `${MAP_NAMES[this.mapStage]} — ${waveHostilesCount} Hostiles Inbound`,
        isBossWave ? 'rose' : 'emerald'
      );
    }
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
        title: `Eliminate ${target} Undead`,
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
    for (let i = 0; i < this.world.houseZones.length; i++) {
      const hz = this.world.houseZones[i];
      if (hz.mapStage !== this.mapStage) continue;
      if (x >= hz.minX - pad && x <= hz.maxX + pad && z >= hz.minZ - pad && z <= hz.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  private ejectFromHouses(pos: THREE.Vector3, pad: number): void {
    const spawnLimit = getMapHalfExtent(this.mapStage) - 3.0;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (let i = 0; i < this.world.houseZones.length; i++) {
        const hz = this.world.houseZones[i];
        if (hz.mapStage !== this.mapStage) continue;
        const minX = hz.minX - pad;
        const maxX = hz.maxX + pad;
        const minZ = hz.minZ - pad;
        const maxZ = hz.maxZ + pad;
        if (pos.x >= minX && pos.x <= maxX && pos.z >= minZ && pos.z <= maxZ) {
          const dLeft = pos.x - minX;
          const dRight = maxX - pos.x;
          const dTop = pos.z - minZ;
          const dBottom = maxZ - pos.z;
          const best = Math.min(dLeft, dRight, dTop, dBottom);
          if (best === dLeft) pos.x = minX - 0.5;
          else if (best === dRight) pos.x = maxX + 0.5;
          else if (best === dTop) pos.z = minZ - 0.5;
          else pos.z = maxZ + 0.5;
          pos.x = THREE.MathUtils.clamp(pos.x, -spawnLimit, spawnLimit);
          pos.z = THREE.MathUtils.clamp(pos.z, -spawnLimit, spawnLimit);
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  private isSafeOutdoorZombieSpot(
    cx: number,
    cz: number,
    housePad: number,
    blockRad: number,
    zRadius: number,
    minPlayerDist: number
  ): boolean {
    if (this.isInsideAnyHouse(cx, cz, housePad)) return false;
    if (this.isPointBlocked(cx, cz, blockRad)) return false;
    const pPos = this.playerPivot.position;
    if (minPlayerDist > 0) {
      if (Math.hypot(cx - pPos.x, cz - pPos.z) < minPlayerDist) return false;
      const mateDist = Math.max(10, minPlayerDist - 3);
      for (const rp of this.remotePlayers.values()) {
        if (!rp.state.downed && Math.hypot(cx - rp.rig.group.position.x, cz - rp.rig.group.position.z) < mateDist) {
          return false;
        }
      }
    }
    // Simulate post-spawn collision resolution to ensure an adjacent obstacle cannot push the zombie into a house
    const testPos = this.tmpV6.set(cx, 0, cz);
    this.resolveCollision(testPos, zRadius);
    if (this.isInsideAnyHouse(testPos.x, testPos.z, housePad * 0.85)) return false;
    return true;
  }

  private acquireZombieRig(typeKey: ZombieTypeKey, mapStage: MapStage): ZombieRig {
    const stageFlag = mapStage === 5 ? 5 : 0;
    const key = `${typeKey}:${stageFlag}`;
    const bucket = this.zombieRigPool.get(key);
    if (bucket && bucket.length > 0) {
      const rig = bucket.pop()!;
      this.zombieRigPoolTotal = Math.max(0, this.zombieRigPoolTotal - 1);
      resetZombieRigForPool(rig);
      return rig;
    }
    return buildZombieMesh(typeKey, mapStage);
  }

  private releaseZombieRig(rig: ZombieRig): void {
    if (this.disposed || !rig.typeKey) {
      disposeObjectSafe(rig.group);
      return;
    }
    const stageFlag = rig.poolStageKey ?? 0;
    const key = `${rig.typeKey}:${stageFlag}`;
    let bucket = this.zombieRigPool.get(key);
    if (!bucket) {
      bucket = [];
      this.zombieRigPool.set(key, bucket);
    }
    if (bucket.length >= 16 || this.zombieRigPoolTotal >= 80) {
      disposeObjectSafe(rig.group);
      return;
    }
    resetZombieRigForPool(rig);
    bucket.push(rig);
    this.zombieRigPoolTotal++;
  }

  private spawnZombie(typeKey: ZombieTypeKey): void {
    const cfg = ZOMBIE_TYPES[typeKey];
    const rig = this.acquireZombieRig(typeKey, this.mapStage);
    const pPos = this.playerPivot.position;

    // Guaranteed outdoor spawn well clear of every house footprint, porch, and solid obstacle
    const zRadius = 0.65 * cfg.scale;
    const housePad = Math.max(3.5, 2.4 + cfg.scale * 1.5);
    const blockRad = Math.max(1.25, 1.15 * cfg.scale);
    const spawnLimit = getMapHalfExtent(this.mapStage) - 4.0;

    let sx = 0;
    let sz = -46;
    let found = false;

    for (let attempt = 0; attempt < 64; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      let cx: number;
      let cz: number;
      if (attempt < 44) {
        if (this.mapStage === 7 || this.mapStage === 1) {
          // Big districts: spawn in the fog around the player (34-56m on stage 1,
          // inside the ~62m Chromebook fog-cull distance so they walk in visibly)
          const dist = this.mapStage === 1 ? 34 + Math.random() * 22 : 30 + Math.random() * 34;
          cx = THREE.MathUtils.clamp(pPos.x + Math.cos(angle) * dist, -spawnLimit, spawnLimit);
          cz = THREE.MathUtils.clamp(pPos.z + Math.sin(angle) * dist, -spawnLimit, spawnLimit);
        } else {
          const dist = 28 + Math.random() * 20;
          cx = THREE.MathUtils.clamp(Math.cos(angle) * dist, -spawnLimit, spawnLimit);
          cz = THREE.MathUtils.clamp(Math.sin(angle) * dist, -spawnLimit, spawnLimit);
        }
      } else {
        cx = (Math.random() * 2 - 1) * spawnLimit;
        cz = (Math.random() * 2 - 1) * spawnLimit;
      }

      if (!this.isSafeOutdoorZombieSpot(cx, cz, housePad, blockRad, zRadius, attempt < 44 ? 15 : 13)) continue;
      sx = cx;
      sz = cz;
      found = true;
      break;
    }

    if (!found) {
      // Verified open-road fallback spots (strictly filtered outside every house footprint)
      const fallbacks: Array<[number, number]> =
        this.mapStage === 1
          ? [
              [-4, -72], [-4, 72], [-72, 0], [72, 0],
              [-46, -46], [46, -46], [-46, 46], [46, 46],
              [-4, -34], [-4, 34], [-34, 0], [34, 0],
            ]
          : this.mapStage === 7
          ? [
              [-2, -55],
              [-2, 55],
              [-55, 2],
              [55, 2],
              [-2, -98],
              [-2, 98],
              [-98, 2],
              [98, 2],
              [-2, 32],
              [18, 2],
            ]
          : [
              [0, -45],
              [0, 45],
              [-45, 0],
              [45, 0],
              [0, -34],
              [0, 34],
              [-34, 0],
              [34, 0],
              [-4, -40],
              [4, 40],
            ];
      const validFallbacks = fallbacks.filter(([fx, fz]) =>
        this.isSafeOutdoorZombieSpot(fx, fz, housePad, blockRad, zRadius, 0)
      );
      const safePool =
        validFallbacks.length > 0
          ? validFallbacks
          : fallbacks.filter(([fx, fz]) => !this.isInsideAnyHouse(fx, fz, housePad));
      const pool = safePool.length > 0 ? safePool : fallbacks;
      // Prefer outdoor fallback spots reasonably far from the player
      const farPool = pool.filter(([fx, fz]) => Math.hypot(fx - pPos.x, fz - pPos.z) >= 14);
      const pickPool = farPool.length > 0 ? farPool : pool;
      const pick = pickPool[Math.floor(Math.random() * pickPool.length)];
      sx = pick[0];
      sz = pick[1];
    }

    rig.group.position.set(sx, 0, sz);
    this.resolveCollision(rig.group.position, zRadius);
    // Final hard guarantee: if collision pushed near/into any house zone, eject outdoors cleanly
    if (this.isInsideAnyHouse(rig.group.position.x, rig.group.position.z, housePad * 0.75)) {
      this.ejectFromHouses(rig.group.position, housePad);
      this.resolveCollision(rig.group.position, zRadius);
    }
    this.scene.add(rig.group);

    const hpMult = (1 + (this.wave - 1) * 0.14) * (this.isCoopActive() ? 1 + 0.18 * Math.max(0, this.coopState.players.length - 1) : 1);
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
    setZombieRigHitFlash(z.rig, 0x991b1b);

    if (isPlayerCredit) {
      if (z.hp > 0) this.credits += isHeadshot ? 15 : 10;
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
    setZombieRigHitFlash(z.rig, 0);

    // Animate corpse collapse / ragdoll knockback instead of popping out instantly
    if (this.dyingZombies.length >= 20) {
      const oldest = this.dyingZombies.shift();
      if (oldest) {
        this.scene.remove(oldest.group);
        if (oldest.rig) this.releaseZombieRig(oldest.rig);
        else disposeObjectSafe(oldest.group);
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
      rig: z.rig,
      vel: new THREE.Vector3(
        (awayX / awayLen) * launchPower + knockX,
        isExplosion ? 5.2 : isHeadshot ? 2.1 : 0.9,
        (awayZ / awayLen) * launchPower + knockZ
      ),
      fallDirX: Math.random() < 0.5 ? 1 : -1,
      fallDirZ: (Math.random() - 0.5) * 0.9,
      spinY: (Math.random() - 0.5) * (isExplosion ? 8.5 : 3.4),
      life: 0.96,
      maxLife: 0.96,
    });

    this.spawnBloodBurst(this.tmpV6.set(px, py + 1.12 * cfg.scale, pz), z.isBoss ? 22 : isExplosion ? 6 : 12, isHeadshot);
    if (isHeadshot) {
      this.spawnBloodBurst(this.tmpV6.set(px, py + 1.74 * cfg.scale, pz), 10, true);
    }
    this.spawnBloodPool(px, py, pz, (z.isBoss ? 2.3 : 1.25) * cfg.scale);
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
    const dblMult = (this.doubleCreditsTimer > 0 ? 2 : 1) * (this.isDoubleCreditsEventActive() ? 2 : 1);
    const rewardScale = halfReward ? 0.5 : 1.0;

    const creditGain = Math.round((cfg.killCredits + (isHeadshot ? 12 : 0)) * (1 + (this.wave - 1) * 0.03) * comboMult * scavMult * dblMult * rewardScale);
    // Shared team points pool (host/solo authoritative, synced in world snapshot): base-building currency.
    if (!this.isCoopClient()) this.teamPoints += Math.max(5, Math.round(creditGain * 0.5));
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
          credits: Math.round(creditGain * 0.5), // teammates share, not duplicate
          excludeId: rewardTargetId,
          fromKillerName: killerName,
          isBoss: z.isBoss,
          bossName: z.isBoss ? cfg.name : undefined,
        });
      }
    } else {
      this.kills += 1;
      this.stats.totalKills += 1;
      if (!this.isCoopModeActive() && this.kills > this.stats.bestKills) {
        this.stats.bestKills = this.kills;
      }
      if (isHeadshot) this.headshots += 1;
      this.credits += creditGain;
      this.score += scoreGain;
      if (!this.isCoopModeActive() && this.score > this.stats.bestScore) {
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
          credits: Math.round(creditGain * 0.5), // teammates share, not duplicate
          fromKillerName: myName,
          isBoss: z.isBoss,
          bossName: z.isBoss ? cfg.name : undefined,
        });
      }
    }

    // Weighted power-up drop chance (Tactical Nuke: 10% drop rate)
    if (z.isBoss || Math.random() < 0.085) {
      const roll = Math.random();
      const nukeCutoff = 0.1;
      let pType: PickupEntity['type'];
      if (roll < nukeCutoff) pType = 'nuke';
      else if (roll < nukeCutoff + 0.25) pType = 'medkit';
      else if (roll < nukeCutoff + 0.47) pType = 'rapid';
      else if (roll < nukeCutoff + 0.69) pType = 'double';
      else pType = 'instakill';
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

  private triggerExplosionVisualsOnly(
    pos: THREE.Vector3,
    radius: number,
    colorHex: number,
    kind?: ExplosionSoundKind
  ): void {
    const resolvedKind: ExplosionSoundKind =
      kind ??
      (colorHex === PROJECTILE_SIM_VFX.empBeamHex
        ? 'emp'
        : radius >= 10.5
          ? 'rpg'
          : 'frag');
    this.sfx.playExplosion(radius / 8, resolvedKind);
    const distToPlayer = pos.distanceTo(this.playerPivot.position);
    if (distToPlayer < radius * 3.5) {
      this.addCameraShake((1 - distToPlayer / (radius * 3.5)) * Math.min(0.55, radius * 0.048));
    }

    const isEmp = resolvedKind === 'emp';
    const flameOuterHex = isEmp ? colorHex : 0xff5a14;
    const flameInnerHex = isEmp ? 0x93c5fd : 0xb91c1c;

    // 1. Brief blinding incandescent ignition flash core (0.15s)
    const core = new THREE.Mesh(
      this.explosionCoreGeo,
      new THREE.MeshBasicMaterial({
        color: isEmp ? 0xe0f2fe : 0xfff6e5,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    core.position.copy(pos);
    this.scene.add(core);
    this.fxList.push({
      mesh: core,
      life: 0.16,
      maxLife: 0.16,
      grow: radius * 0.62,
      fade: true,
      easeOut: true,
    });

    // 2. Turbulent expanding incandescent fireball (no sci-fi wireframe!)
    const fireball = new THREE.Mesh(
      this.explosionOrbGeo,
      new THREE.MeshBasicMaterial({
        color: flameOuterHex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    fireball.position.set(pos.x, pos.y + 0.25, pos.z);
    this.scene.add(fireball);
    this.fxList.push({
      mesh: fireball,
      life: 0.38,
      maxLife: 0.38,
      grow: radius * 0.92,
      fade: true,
      easeOut: true,
      vel: new THREE.Vector3(0, 1.9, 0),
      spinVel: new THREE.Vector3(1.6, 2.2, 1.3),
    });

    // 3. Secondary rising crimson/ember inner flame plume
    const innerPlume = new THREE.Mesh(
      this.smokeGeo,
      new THREE.MeshBasicMaterial({
        color: flameInnerHex,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    innerPlume.position.set(pos.x, pos.y + 0.45, pos.z);
    this.scene.add(innerPlume);
    this.fxList.push({
      mesh: innerPlume,
      life: 0.5,
      maxLife: 0.5,
      grow: radius * 0.85,
      fade: true,
      easeOut: true,
      vel: new THREE.Vector3(0, 3.4, 0),
      spinVel: new THREE.Vector3(2.4, 1.8, 2.1),
    });

    // 4. Supersonic ground overpressure / dust shockwave ring
    const ring = new THREE.Mesh(
      this.explosionRingGeo,
      new THREE.MeshBasicMaterial({
        color: isEmp ? colorHex : 0xd6c7b2,
        transparent: true,
        opacity: isEmp ? 0.88 : 0.62,
        blending: isEmp ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: false,
        toneMapped: !isEmp,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.14, Math.min(pos.y, 0.45)), pos.z);
    this.scene.add(ring);
    this.fxList.push({ mesh: ring, life: 0.42, maxLife: 0.42, grow: radius * 1.42, fade: true, easeOut: true });

    // 5. Billowing dark charcoal soot & concrete dust plumes rising on blast thermal updraft
    const smokeCount = radius >= 9 ? 6 : 4;
    for (let s = 0; s < smokeCount; s++) {
      const ang = (s / smokeCount) * Math.PI * 2 + Math.random() * 0.6;
      const spread = 0.55 + Math.random() * Math.min(1.6, radius * 0.22);
      const smoke = new THREE.Mesh(
        this.smokeGeo,
        new THREE.MeshBasicMaterial({
          color: s % 2 === 0 ? 0x171412 : 0x26211e,
          transparent: true,
          opacity: 0.64,
          depthWrite: false,
        })
      );
      smoke.position.set(
        pos.x + Math.cos(ang) * spread,
        pos.y + 0.35 + Math.random() * 0.5,
        pos.z + Math.sin(ang) * spread
      );
      this.scene.add(smoke);
      this.fxList.push({
        mesh: smoke,
        life: 0.92 + Math.random() * 0.28,
        maxLife: 1.15,
        grow: 3.4 + Math.min(2.2, radius * 0.18),
        fade: true,
        vel: new THREE.Vector3(Math.cos(ang) * 1.8, 3.1 + Math.random() * 2.5, Math.sin(ang) * 1.8),
        spinVel: new THREE.Vector3(1.5, 2.0, 1.4),
      });
    }

    this.triggerExplosionLight(pos, flameOuterHex, radius, 84, 0.36);

    // 6. Hot incandescent embers + dark flying shrapnel/concrete rubble chunks (instanced pool, zero extra draw calls!)
    this.spawnParticles(pos, isEmp ? colorHex : 0xff7a1a, 16);
    this.spawnParticles(pos, isEmp ? 0xe0f2fe : 0xfef3c7, 8);
    this.spawnParticles(pos, 0x292524, 12);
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
    rewardTargetId?: string,
    kind?: ExplosionSoundKind
  ): void {
    const resolvedKind: ExplosionSoundKind =
      kind ??
      (colorHex === PROJECTILE_SIM_VFX.empBeamHex
        ? 'emp'
        : radius >= 10.5
          ? 'rpg'
          : 'frag');
    if (!skipVisuals) {
      this.triggerExplosionVisualsOnly(pos, radius, colorHex, resolvedKind);
    } else {
      this.sfx.playExplosion(radius / 8, resolvedKind);
      const distToPlayer = pos.distanceTo(this.playerPivot.position);
      if (distToPlayer < radius * 3.5) {
        this.addCameraShake((1 - distToPlayer / (radius * 3.5)) * Math.min(0.55, radius * 0.048));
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

    // Chain-detonate nearby explosive fuel barrels with staggered ignition delay
    for (let i = 0; i < this.world.barrels.length; i++) {
      const b = this.world.barrels[i];
      if (!b.intact || b.mapStage !== this.mapStage || b.chainDelay > 0) continue;
      if (Math.hypot(b.x - pos.x, b.z - pos.z) <= radius + 0.9) {
        b.chainDelay = 0.16 + Math.random() * 0.08;
      }
    }
  }

  private triggerPoopSplatVisualsOnly(pos: THREE.Vector3, radius: number): void {
    this.sfx.playPoopSplat(radius / 5);
    const distToPlayer = pos.distanceTo(this.playerPivot.position);
    if (distToPlayer < radius * 2.5) {
      this.addCameraShake((1 - distToPlayer / (radius * 2.5)) * 0.18);
    }

    // Persistent messy 3D brown splat puddle on the ground / deck surface!
    const groundY = this.world.getGroundHeight(this.mapStage, pos.x, pos.z, pos.y + 0.35, 0.9);
    const puddleGroup = new THREE.Group();
    puddleGroup.position.set(pos.x, groundY + 0.04, pos.z);
    const puddleMat = new THREE.MeshStandardMaterial({
      color: POOP_GUN_VFX.puddleHex,
      roughness: 0.28,
      metalness: 0.06,
      transparent: true,
      opacity: 0.92,
    });
    const mainBlob = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.34, radius * 0.38, 0.06, 11),
      puddleMat
    );
    puddleGroup.add(mainBlob);
    for (let b = 0; b < 5; b++) {
      const ang = (b / 5) * Math.PI * 2 + Math.random() * 0.6;
      const dist = radius * (0.24 + Math.random() * 0.22);
      const subBlob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28 + Math.random() * 0.28, 0.34 + Math.random() * 0.28, 0.05, 8),
        puddleMat
      );
      subBlob.position.set(Math.cos(ang) * dist, 0.005, Math.sin(ang) * dist);
      puddleGroup.add(subBlob);
    }
    this.scene.add(puddleGroup);
    this.fxList.push({
      mesh: puddleGroup,
      life: 6.0,
      maxLife: 6.0,
      fade: true,
    });

    // Expanding toxic stink-green shockwave ring
    const stinkRing = new THREE.Mesh(
      this.explosionRingGeo,
      new THREE.MeshBasicMaterial({
        color: POOP_GUN_VFX.stinkGreenHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    stinkRing.rotation.x = Math.PI / 2;
    stinkRing.position.set(pos.x, Math.max(0.18, groundY + 0.15), pos.z);
    this.scene.add(stinkRing);
    this.fxList.push({ mesh: stinkRing, life: 0.45, maxLife: 0.45, grow: radius * 1.15, fade: true, easeOut: true });

    // Rising green stink clouds!
    for (let s = 0; s < 5; s++) {
      const fume = new THREE.Mesh(
        this.smokeGeo,
        new THREE.MeshBasicMaterial({
          color: s % 2 === 0 ? POOP_GUN_VFX.stinkGreenHex : POOP_GUN_VFX.stinkFogHex,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
        })
      );
      fume.position.set(
        pos.x + (Math.random() - 0.5) * 1.6,
        pos.y + 0.35,
        pos.z + (Math.random() - 0.5) * 1.6
      );
      this.scene.add(fume);
      this.fxList.push({
        mesh: fume,
        life: 0.95,
        maxLife: 0.95,
        grow: 2.8,
        fade: true,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.8, 2.2 + Math.random() * 1.9, (Math.random() - 0.5) * 1.8),
        spinVel: new THREE.Vector3(1.5, 2.2, 1.3),
      });
    }

    // Splattering chocolate-brown chunks & stink sparks!
    this.spawnParticles(pos, POOP_GUN_VFX.swirlBaseHex, 16);
    this.spawnParticles(pos, POOP_GUN_VFX.stinkGreenHex, 10);
  }

  private triggerPoopSplat(
    pos: THREE.Vector3,
    radius: number,
    maxDamage: number,
    isPlayerCredit: boolean,
    rewardTargetId?: string
  ): void {
    this.triggerPoopSplatVisualsOnly(pos, radius);
    const rSq = radius * radius;
    let splattedCount = 0;
    let splatKills = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const zPos = z.rig.group.position;
      const dSq = zPos.distanceToSquared(pos);
      if (dSq > rSq) continue;
      splattedCount++;
      const dist = Math.sqrt(dSq);
      const falloff = 1 - (dist / radius) * 0.48;
      const dmg = Math.round(maxDamage * falloff);
      // Stink-stun slow + comedic backward slip + dramatic flinch!
      z.slowTimer = Math.max(z.slowTimer, 4.0);
      z.flinchTimer = Math.max(z.flinchTimer, 0.42);
      const dx = zPos.x - pos.x;
      const dz = zPos.z - pos.z;
      const len = Math.hypot(dx, dz) || 1;
      z.knockVel.set((dx / len) * 11 * falloff, 0, (dz / len) * 11 * falloff);
      const wasAlive = z.hp > 0;
      this.damageZombie(
        z,
        dmg,
        false,
        true,
        this.tmpV6.set(zPos.x, zPos.y + 1.25, zPos.z),
        isPlayerCredit,
        false,
        rewardTargetId
      );
      if (wasAlive && z.hp <= 0) splatKills++;
      // Tint surviving hit specters stinky brown-green briefly
      if (z.hp > 0) {
        z.hitFlash = 0.25;
        setZombieRigHitFlash(z.rig, POOP_GUN_VFX.stinkFogHex);
      }
    }

    if (isPlayerCredit && (splattedCount >= 2 || splatKills >= 1)) {
      const quips = [
        `SPLAT! ${splattedCount} SPECTERS STINK-STUNNED!`,
        'ROYAL FLUSH! DIRECT DOOKIE HIT!',
        'PLUNGER JUSTICE! CLEANUP ON AISLE 2!',
        'BIO-HAZARD SPLAT! THEY CANNOT HANDLE THE STINK!',
      ];
      if (splattedCount >= 3) {
        this.showToast(`MEGA SPLAT x${splattedCount}! SPECTERS DISGUSTED!`, 2.0);
      } else if (Math.random() < 0.55) {
        this.showToast(quips[Math.floor(Math.random() * quips.length)], 1.8);
      }
    }
  }

  private triggerChickenBlastVisualsOnly(pos: THREE.Vector3, radius: number): void {
    this.sfx.playChickenImpact(radius / 5.5);
    const distToPlayer = pos.distanceTo(this.playerPivot.position);
    if (distToPlayer < radius * 2.4) {
      this.addCameraShake((1 - distToPlayer / (radius * 2.4)) * 0.2);
    }

    const groundY = this.world.getGroundHeight(this.mapStage, pos.x, pos.z, pos.y + 0.35, 0.9);
    const ring = new THREE.Mesh(
      this.explosionRingGeo,
      new THREE.MeshBasicMaterial({
        color: MEME_WEAPONS_VFX.chickenYellowHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.18, groundY + 0.15), pos.z);
    this.scene.add(ring);
    this.fxList.push({ mesh: ring, life: 0.42, maxLife: 0.42, grow: radius * 1.1, fade: true, easeOut: true });

    // Exploding fluttering yellow & white 3D feathers!
    const featherGeo = new THREE.BoxGeometry(0.16, 0.025, 0.06);
    for (let f = 0; f < 14; f++) {
      if (this.fxList.length >= 140) break;
      const featherMat = new THREE.MeshBasicMaterial({
        color: f % 3 === 0 ? MEME_WEAPONS_VFX.chickenFeatherHex : MEME_WEAPONS_VFX.chickenYellowHex,
        transparent: true,
        opacity: 0.95,
      });
      const feather = new THREE.Mesh(featherGeo, featherMat);
      feather.position.set(pos.x, pos.y + 0.35, pos.z);
      const ang = (f / 14) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.8 + Math.random() * 5.0;
      this.scene.add(feather);
      this.fxList.push({
        mesh: feather,
        life: 1.25,
        maxLife: 1.25,
        fade: true,
        gravity: 3.4,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.8 + Math.random() * 3.4, Math.sin(ang) * spd),
        spinVel: new THREE.Vector3(7 + Math.random() * 6, 9 + Math.random() * 6, 6 + Math.random() * 5),
      });
    }

    this.spawnParticles(pos, MEME_WEAPONS_VFX.chickenYellowHex, 14);
    this.spawnParticles(pos, MEME_WEAPONS_VFX.chickenCombHex, 6);
  }

  private triggerChickenBlast(
    pos: THREE.Vector3,
    radius: number,
    maxDamage: number,
    isPlayerCredit: boolean,
    rewardTargetId?: string
  ): void {
    this.triggerChickenBlastVisualsOnly(pos, radius);
    const rSq = radius * radius;
    let hitCount = 0;
    let kills = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const zPos = z.rig.group.position;
      const dSq = zPos.distanceToSquared(pos);
      if (dSq > rSq) continue;
      hitCount++;
      const dist = Math.sqrt(dSq);
      const falloff = 1 - (dist / radius) * 0.45;
      const dmg = Math.round(maxDamage * falloff);
      z.slowTimer = Math.max(z.slowTimer, 3.0);
      z.flinchTimer = Math.max(z.flinchTimer, 0.6);
      const dx = zPos.x - pos.x;
      const dz = zPos.z - pos.z;
      const len = Math.hypot(dx, dz) || 1;
      z.knockVel.set((dx / len) * 12 * falloff, 0, (dz / len) * 12 * falloff);
      const wasAlive = z.hp > 0;
      this.damageZombie(
        z,
        dmg,
        false,
        true,
        this.tmpV6.set(zPos.x, zPos.y + 1.25, zPos.z),
        isPlayerCredit,
        false,
        rewardTargetId
      );
      if (wasAlive && z.hp <= 0) kills++;
      if (z.hp > 0) {
        z.hitFlash = 0.25;
        setZombieRigHitFlash(z.rig, MEME_WEAPONS_VFX.chickenYellowHex);
      }
    }

    if (isPlayerCredit && (hitCount >= 2 || kills >= 1)) {
      const quips = [
        'BWWAAAAK!! POULTRY PANIC!',
        'MAXIMUM RUBBER CHICKEN VELOCITY!',
        `SPECTERS GOT CLUCKED x${hitCount}!`,
        'TACTICAL SQUEAK DEPLOYED!',
      ];
      if (Math.random() < 0.6) {
        this.showToast(quips[Math.floor(Math.random() * quips.length)], 1.8);
      }
    }
  }

  private spawnVineBoomVisualsOnly(start: THREE.Vector3, end: THREE.Vector3, radius: number): void {
    this.sfx.playVineBoom(1.0);
    this.spawnBeam(start, end, MEME_WEAPONS_VFX.vinePrimaryHex, 0.16, 0.26);
    this.spawnBeam(start, end, MEME_WEAPONS_VFX.vineAccentHex, 0.065, 0.2);

    // Expanding subwoofer bass rings spaced along the beam!
    const beamDir = new THREE.Vector3().subVectors(end, start);
    const beamLen = Math.max(1, beamDir.length());
    beamDir.divideScalar(beamLen);
    const ringCount = Math.min(5, Math.max(2, Math.floor(beamLen / 7)));
    for (let r = 1; r <= ringCount; r++) {
      if (this.fxList.length >= 140) break;
      const t = r / (ringCount + 0.35);
      const rPos = new THREE.Vector3().copy(start).addScaledVector(beamDir, beamLen * t);
      const ring = new THREE.Mesh(
        this.explosionRingGeo,
        new THREE.MeshBasicMaterial({
          color: r % 2 === 0 ? MEME_WEAPONS_VFX.vineAccentHex : MEME_WEAPONS_VFX.vinePrimaryHex,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      );
      ring.position.copy(rPos);
      ring.lookAt(end);
      ring.scale.setScalar(0.35);
      this.scene.add(ring);
      this.fxList.push({ mesh: ring, life: 0.34, maxLife: 0.34, grow: 3.4, fade: true, easeOut: true });
    }

    // Ground shockwave ring at bass impact
    const endRing = new THREE.Mesh(
      this.explosionRingGeo,
      new THREE.MeshBasicMaterial({
        color: MEME_WEAPONS_VFX.vinePrimaryHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    endRing.rotation.x = Math.PI / 2;
    endRing.position.set(end.x, Math.max(0.2, end.y), end.z);
    this.scene.add(endRing);
    this.fxList.push({ mesh: endRing, life: 0.42, maxLife: 0.42, grow: radius * 1.1, fade: true, easeOut: true });

    this.triggerExplosionLight(end, MEME_WEAPONS_VFX.vinePrimaryHex, radius, 16, 0.28);
    this.spawnParticles(end, MEME_WEAPONS_VFX.vinePrimaryHex, 14);
    this.spawnParticles(end, MEME_WEAPONS_VFX.vineAccentHex, 10);
  }

  private fireVineBoomBlast(
    origin: THREE.Vector3,
    muzzleWorld: THREE.Vector3,
    dir: THREE.Vector3,
    stats: ReturnType<DeadZoneEngine['getWeaponStats']>,
    minWallDist = 0,
    minZombieDist = 0
  ): void {
    const maxDist = Math.max(46, stats.range || 52);
    const wallStart = minWallDist > 0 ? this.tmpV9.copy(origin).addScaledVector(dir, minWallDist) : origin;
    let stopDist = maxDist;
    const obsList = this.world.stageObstacles[this.mapStage];
    for (let i = 0; i < obsList.length; i++) {
      const ob = obsList[i];
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) continue;
      const d = this.rayIntersectsBox(wallStart, dir, ob, stopDist - minWallDist);
      if (d !== null && minWallDist + d < stopDist) stopDist = minWallDist + d;
    }
    if (dir.y < -0.002) {
      const gd = -origin.y / dir.y;
      if (gd > minWallDist && gd < stopDist) stopDist = gd;
    }

    const endPt = new THREE.Vector3().copy(origin).addScaledVector(dir, stopDist);
    const radius = stats.blastRadius || 6.2;
    this.addCameraShake(0.24);
    this.spawnVineBoomVisualsOnly(muzzleWorld, endPt, radius);

    if (this.isCoopActive()) {
      this.net.send({
        type: 'combat:shoot_fx',
        fx: {
          kind: 'vineboom',
          start: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z],
          end: [endPt.x, endPt.y, endPt.z],
          color: MEME_WEAPONS_VFX.vinePrimaryHex,
          radius,
        },
      });
    }

    // Collect up to pierceCount zombies along the thick bass corridor
    const hits: Array<{ z: ZombieEntity; proj: number; isHead: boolean; pt: THREE.Vector3 }> = [];
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const s = ZOMBIE_TYPES[z.typeKey].scale;
      const zPos = z.rig.group.position;
      const toX = zPos.x - origin.x;
      const toY = zPos.y + 1.05 * s - origin.y;
      const toZ = zPos.z - origin.z;
      const proj = toX * dir.x + toY * dir.y + toZ * dir.z;
      if (proj < minZombieDist || proj > stopDist + 0.6) continue;
      const closestX = origin.x + dir.x * proj;
      const closestY = origin.y + dir.y * proj;
      const closestZ = origin.z + dir.z * proj;
      const radial = Math.hypot(closestX - zPos.x, closestZ - zPos.z);
      if (radial <= 1.25 * s && closestY >= zPos.y - 0.25 && closestY <= zPos.y + 2.35 * s) {
        const isHead = closestY >= zPos.y + 1.45 * s;
        hits.push({ z, proj, isHead, pt: new THREE.Vector3(closestX, closestY, closestZ) });
      }
    }
    hits.sort((a, b) => a.proj - b.proj);
    const pierced = hits.slice(0, stats.pierceCount || 6);
    const dmgMult = this.getActiveDamageMult();
    const baseDmg = stats.damage * dmgMult;
    const hitIds = new Set<number>();

    for (let i = 0; i < pierced.length; i++) {
      const h = pierced[i];
      hitIds.add(h.z.id);
      const dmg = Math.round(baseDmg * (h.isHead ? stats.headshotMult || 2.2 : 1.0));
      const yeetX = dir.x * 18;
      const yeetZ = dir.z * 18;
      if (this.isCoopClient()) {
        h.z.flinchTimer = Math.max(h.z.flinchTimer, 0.55);
        setZombieRigHitFlash(h.z.rig, 0x991b1b);
        this.spawnParticles(h.pt, h.isHead ? 0xfbbf24 : 0xa855f7, 6);
        this.spawnImpactRing(h.pt, h.isHead ? 0xfbbf24 : 0xa855f7, h.isHead ? 0.65 : 0.45);
        this.net.send({
          type: 'combat:hit_zombie',
          zombieId: h.z.id,
          dmg,
          isHeadshot: h.isHead,
          hitPt: [h.pt.x, h.pt.y, h.pt.z],
          ammoMod: this.ammoMod,
          knockback: [yeetX, yeetZ],
        });
      } else {
        h.z.knockVel.set(yeetX, 0, yeetZ);
        h.z.flinchTimer = Math.max(h.z.flinchTimer, 0.55);
        this.damageZombie(h.z, dmg, h.isHead, false, h.pt, true, h.proj < 8);
      }
    }

    // Bass boom splash at impact point for nearby crowd yeet
    const rSq = radius * radius;
    let splashHits = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0 || hitIds.has(z.id)) continue;
      const zPos = z.rig.group.position;
      const dSq = zPos.distanceToSquared(endPt);
      if (dSq > rSq) continue;
      splashHits++;
      const falloff = 1 - (Math.sqrt(dSq) / radius) * 0.55;
      const splashDmg = Math.round(baseDmg * 0.55 * falloff);
      const dx = zPos.x - endPt.x;
      const dz = zPos.z - endPt.z;
      const len = Math.hypot(dx, dz) || 1;
      const kx = (dx / len) * 16 * falloff;
      const kz = (dz / len) * 16 * falloff;
      if (this.isCoopClient()) {
        this.net.send({
          type: 'combat:hit_zombie',
          zombieId: z.id,
          dmg: splashDmg,
          isHeadshot: false,
          hitPt: [zPos.x, zPos.y + 1.1, zPos.z],
          ammoMod: this.ammoMod,
          knockback: [kx, kz],
        });
      } else {
        z.knockVel.set(kx, 0, kz);
        z.flinchTimer = Math.max(z.flinchTimer, 0.45);
        this.damageZombie(z, splashDmg, false, true, this.tmpV6.set(zPos.x, zPos.y + 1.1, zPos.z), true, false);
      }
    }

    const totalHits = pierced.length + splashHits;
    if (totalHits >= 1) {
      const quips = [
        '*VINE BOOM* — CAUGHT IN 4K!',
        'EMOTIONAL DAMAGE!!',
        `1000dB BASS DROP x${totalHits}!`,
        '🤨 *DRAMATIC VINE BOOM* 🤨',
      ];
      if (totalHits >= 3 || Math.random() < 0.65) {
        this.showToast(quips[Math.floor(Math.random() * quips.length)], 1.9);
      }
    }
  }

  private triggerJupiterIncidentVisualsOnly(pos: THREE.Vector3, radius: number): void {
    this.sfx.playJupiterImpact(radius / 8.0);
    const distToPlayer = pos.distanceTo(this.playerPivot.position);
    if (distToPlayer < radius * 2.8) {
      this.addCameraShake((1 - distToPlayer / (radius * 2.8)) * 0.34);
    }

    // Expanding holographic Jupiter gas-giant anomaly sphere!
    const vortexOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 16, 12),
      new THREE.MeshBasicMaterial({
        color: MEME_WEAPONS_VFX.jupiterBandAHex,
        transparent: true,
        opacity: 0.55,
        wireframe: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    vortexOrb.position.copy(pos);
    this.scene.add(vortexOrb);
    this.fxList.push({
      mesh: vortexOrb,
      life: 0.65,
      maxLife: 0.65,
      grow: radius * 0.85,
      fade: true,
      easeOut: true,
      spinVel: new THREE.Vector3(0.8, 3.8, 1.2),
    });

    // Great Red Spot crimson core flash
    const redFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 12, 10),
      new THREE.MeshBasicMaterial({
        color: MEME_WEAPONS_VFX.jupiterRedSpotHex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    redFlash.position.copy(pos);
    this.scene.add(redFlash);
    this.fxList.push({ mesh: redFlash, life: 0.45, maxLife: 0.45, grow: radius * 0.55, fade: true, easeOut: true });

    // Tilted planetary anomaly ring
    const ring = new THREE.Mesh(
      this.explosionRingGeo,
      new THREE.MeshBasicMaterial({
        color: MEME_WEAPONS_VFX.jupiterRingHex,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    ring.rotation.set(Math.PI / 2 + 0.35, 0.25, 0);
    ring.position.set(pos.x, Math.max(0.35, pos.y), pos.z);
    this.scene.add(ring);
    this.fxList.push({
      mesh: ring,
      life: 0.68,
      maxLife: 0.68,
      grow: radius * 1.45,
      fade: true,
      easeOut: true,
      spinVel: new THREE.Vector3(0, 0, 2.5),
    });

    this.triggerExplosionLight(pos, MEME_WEAPONS_VFX.jupiterRedSpotHex, radius, 22, 0.48);
    this.spawnParticles(pos, MEME_WEAPONS_VFX.jupiterBandAHex, 16);
    this.spawnParticles(pos, MEME_WEAPONS_VFX.jupiterRedSpotHex, 12);
    this.spawnParticles(pos, MEME_WEAPONS_VFX.jupiterVortexHex, 10);
  }

  private triggerJupiterIncident(
    pos: THREE.Vector3,
    radius: number,
    maxDamage: number,
    isPlayerCredit: boolean,
    rewardTargetId?: string
  ): void {
    this.triggerJupiterIncidentVisualsOnly(pos, radius);
    const rSq = radius * radius;
    let consumedCount = 0;
    let kills = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const zPos = z.rig.group.position;
      const dSq = zPos.distanceToSquared(pos);
      if (dSq > rSq) continue;
      consumedCount++;
      const dist = Math.sqrt(dSq);
      const falloff = 1 - (dist / radius) * 0.42;
      const dmg = Math.round(maxDamage * falloff);
      // Chaotic Jupiter 2011 gravity vortex swirl + heavy gravity slow!
      z.slowTimer = Math.max(z.slowTimer, 4.5);
      z.flinchTimer = Math.max(z.flinchTimer, 0.55);
      const dx = zPos.x - pos.x;
      const dz = zPos.z - pos.z;
      const len = Math.hypot(dx, dz) || 1;
      const swirlX = (-dz / len) * 9 + (dx / len) * 6;
      const swirlZ = (dx / len) * 9 + (dz / len) * 6;
      z.knockVel.set(swirlX * falloff, 0, swirlZ * falloff);
      const wasAlive = z.hp > 0;
      this.damageZombie(
        z,
        dmg,
        false,
        true,
        this.tmpV6.set(zPos.x, zPos.y + 1.35, zPos.z),
        isPlayerCredit,
        false,
        rewardTargetId
      );
      if (wasAlive && z.hp <= 0) kills++;
      if (z.hp > 0) {
        z.hitFlash = 0.28;
        setZombieRigHitFlash(z.rig, MEME_WEAPONS_VFX.jupiterRedSpotHex);
      }
    }

    if (isPlayerCredit && (consumedCount >= 1 || kills >= 1)) {
      const quips = [
        'JUPITER 2011 INCIDENT DETECTED — DO NOT LOOK AT THE SKY!',
        '[REDACTED 2011] GRAVITY ANOMALY ENGAGED!',
        `THE GREAT RED SPOT CONSUMED ${consumedCount} SPECTER${consumedCount === 1 ? '' : 'S'}!`,
        'VHS ARCHIVE 07/2011: JUPITER IS CLOSER THAN IT APPEARS!',
      ];
      if (consumedCount >= 3 || Math.random() < 0.72) {
        this.showToast(quips[Math.floor(Math.random() * quips.length)], 2.2);
      }
    }
  }

  private sendLocalNetState(walking = false, force = false): void {
    if (!this.isCoopActive() || this.coopState.players.length <= 1) return;
    const q = (v: number) => Math.round(v * 100) / 100;
    const qr = (v: number) => Math.round(v * 1000) / 1000;
    const rawX = this.playerPivot.position.x;
    const rawY = this.playerPivot.position.y;
    const rawZ = this.playerPivot.position.z;
    const now = performance.now();

    let vx = 0;
    let vy = 0;
    let vz = 0;
    if (this.lastVelSampleMs > 0) {
      const dtSec = (now - this.lastVelSampleMs) * 0.001;
      if (dtSec > 0.004 && dtSec < 0.35) {
        vx = q(THREE.MathUtils.clamp((rawX - this.lastVelSampleX) / dtSec, -30, 30));
        vy = q(THREE.MathUtils.clamp((rawY - this.lastVelSampleY) / dtSec, -30, 30));
        vz = q(THREE.MathUtils.clamp((rawZ - this.lastVelSampleZ) / dtSec, -30, 30));
      }
    }
    this.lastVelSampleX = rawX;
    this.lastVelSampleY = rawY;
    this.lastVelSampleZ = rawZ;
    this.lastVelSampleMs = now;

    const px = q(rawX);
    const py = q(rawY);
    const pz = q(rawZ);
    const yaw = qr(this.yaw);
    const pitch = qr(this.pitch);
    const camoId = this.weaponCamos[this.currentWeapon] ?? 'default';
    const hp = Math.max(0, Math.ceil(this.hp));
    const isWalking = walking && !this.localDowned;
    const headshots = Math.max(0, Math.floor(this.headshots));
    const credits = Math.max(0, Math.floor(this.credits));
    const score = Math.floor(this.score);

    const sig = `${px},${py},${pz},${yaw},${pitch},${this.currentWeapon},${camoId},${this.armorId},${hp},${this.maxHp},${this.localDowned ? 1 : 0},${isWalking ? 1 : 0},${this.isReloading ? 1 : 0},${this.meleeAnim > 0 ? 1 : 0},${this.playerGender},${this.kills},${headshots},${credits},${score}`;
    if (
      !force &&
      !isWalking &&
      Math.abs(vx) < 0.02 &&
      Math.abs(vy) < 0.02 &&
      Math.abs(vz) < 0.02 &&
      sig === this.lastSentPlayerStateSig &&
      now - this.lastSentPlayerStateAt < 200
    ) {
      return;
    }
    this.lastSentPlayerStateSig = sig;
    this.lastSentPlayerStateAt = now;

    this.net.send({
      type: 'player:state',
      state: {
        seq: ++this.netStateSeq,
        x: px,
        y: py,
        z: pz,
        ...(Math.abs(vx) >= 0.02 ? { vx } : {}),
        ...(Math.abs(vy) >= 0.02 ? { vy } : {}),
        ...(Math.abs(vz) >= 0.02 ? { vz } : {}),
        yaw,
        pitch,
        weapon: this.currentWeapon,
        camoId,
        armorId: this.armorId,
        hp,
        maxHp: this.maxHp,
        downed: this.localDowned,
        walking: isWalking,
        reloading: this.isReloading,
        melee: this.meleeAnim > 0,
        gender: this.playerGender,
        kills: this.kills,
        headshots,
        credits,
        score,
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
    if (
      this.localDowned ||
      (isCoop
        ? this.screen !== 'playing' && this.screen !== 'shop' && this.screen !== 'npc' && this.screen !== 'inventory'
        : this.screen !== 'playing')
    ) {
      return;
    }
    if (isCoop && this.coopState.pausedBy) return;
    if (this.hasGodMode() || this.reviveGraceTimer > 0) return;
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
        this.sendLocalNetState(false, true);

        const anyOtherStanding = this.coopState.players.some((p) => {
          if (p.id === this.coopState.selfId) return false;
          const rp = this.remotePlayers.get(p.id);
          if (rp) return !rp.state.downed && rp.state.hp > 0;
          return p.alive && !p.downed && p.hp > 0;
        });
        if (!anyOtherStanding && this.isCoopHost() && !this.teamGameOverSent && !this.hasAdminInMatch()) {
          this.teamGameOverSent = true;
          this.enterGameOver();
          this.sendWorldSnapshot();
          return;
        }
        if (this.screen === 'shop' || this.screen === 'npc' || this.screen === 'inventory') {
          this.screen = 'playing';
        }
        if (this.isAllDownedAwaitingAdmin()) {
          if (this.canUseDevTools()) {
            this.wasAwaitingAdminLastStand = true;
            this.exitPointerLock();
            this.showBanner('ADMIN LAST STAND', 'All officers down — Revive or End Mission!', 'amber');
          } else {
            this.showBanner('ALL OFFICERS DOWN', 'Awaiting Admin Developer revive decision...', 'rose');
          }
        } else {
          this.showBanner('SWAT OPERATOR DOWNED', 'Teammates can hold [H] nearby to revive you!', 'rose');
        }
        this.emitHud();
        return;
      }
      if (this.canUseDevTools()) {
        this.localDowned = true;
        this.wasAwaitingAdminLastStand = true;
        this.mouseDown = false;
        this.fFireDown = false;
        this.mobileFireDown = false;
        this.isAds = false;
        this.cancelDeployPreview();
        if (this.screen === 'shop' || this.screen === 'npc' || this.screen === 'inventory') {
          this.screen = 'playing';
        }
        this.exitPointerLock();
        this.showBanner('ADMIN LAST STAND', 'Choose Admin Revive or Mission Failed!', 'amber');
        this.emitHud();
        return;
      }
      this.enterGameOver();
    } else if (isCoop) {
      this.sendLocalNetState(false, true);
    }
  }

  // =========================================================================
  // MAIN UNIFIED GAME LOOP
  // =========================================================================
  private loop = (now: number): void => {
    if (this.disposed) return;

    // Pause heavy WebGL & simulation work while browser tab is hidden to eliminate background GPU/CPU drain
    if (typeof document !== 'undefined' && document.hidden) {
      this.lastTime = now;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    // Animate only active-stage world props (skips all 6 hidden sectors!)
    const tSec = now * 0.001;
    const stg = this.mapStage;
    if (stg === 2) {
      this.world.animatedProps.reactorRingGroup.rotation.y += dt * 0.35;
      const rRings = this.world.animatedProps.reactorRings;
      for (let i = 0; i < rRings.length; i++) {
        rRings[i].rotation.x += dt * (0.45 + i * 0.25);
        rRings[i].rotation.y += dt * (0.6 - i * 0.15);
      }
    } else if (stg === 3) {
      this.world.animatedProps.dnaGroup.rotation.y += dt * 0.7;
    } else if (stg === 4) {
      this.world.animatedProps.riftGroup.rotation.y += dt * 0.95;
      this.world.animatedProps.riftGroup.position.y = 4.3 + Math.sin(tSec * 2.1) * 0.28;
      const rfRings = this.world.animatedProps.riftRings;
      for (let i = 0; i < rfRings.length; i++) {
        rfRings[i].rotation.x += dt * (0.55 + i * 0.3);
        rfRings[i].rotation.z += dt * (0.4 - i * 0.25);
      }
    } else if (stg === 5) {
      this.world.animatedProps.cryoGroup.rotation.y += dt * 0.8;
      this.world.animatedProps.cryoGroup.position.y = 4.5 + Math.sin(tSec * 1.8) * 0.24;
      const cRings = this.world.animatedProps.cryoRings;
      for (let i = 0; i < cRings.length; i++) {
        cRings[i].rotation.y += dt * (i === 0 ? 0.9 : -0.75);
        cRings[i].rotation.z += dt * (0.35 + i * 0.2);
      }
    } else if (stg === 6) {
      this.world.animatedProps.voidGroup.rotation.y += dt * 1.05;
      this.world.animatedProps.voidGroup.position.y = 4.5 + Math.sin(tSec * 2.2) * 0.3;
      const vRings = this.world.animatedProps.voidRings;
      for (let i = 0; i < vRings.length; i++) {
        vRings[i].rotation.x += dt * (0.6 + i * 0.28);
        vRings[i].rotation.y += dt * (0.5 - i * 0.2);
      }
    } else if (stg === 7) {
      const mills = this.world.animatedProps.frontierWindmills;
      for (let i = 0; i < mills.length; i++) {
        mills[i].rotation.z -= dt * (0.95 + i * 0.25);
      }
    }
    this.world.animatedProps.spores.rotation.y += dt * 0.03;
    this.world.animatedProps.mysteryBeam.rotation.y += dt * 1.2;

    // Dynamic map-themed Day/Night cycle & Zero-recompile 4-slot PointLight pool (updated at 30 Hz or immediately on stage change)
    const pPos = this.playerPivot.position;
    if (this.dynamicLights && this.screen !== 'paused' && !this.devPanelOpen) {
      this.dayCyclePhase = (this.dayCyclePhase + dt / 120) % 1;
    }
    this.lightUpdateTick++;
    if ((this.lightUpdateTick & 1) === 0 || this.lastLightStage !== stg) {
      this.lastLightStage = stg;
      this.currentNightFactor = this.world.updateDayNight(
        this.dynamicLights ? this.dayCyclePhase : 0.72,
        this.screen === 'menu' ? 0 : pPos.x,
        this.screen === 'menu' ? 0 : pPos.z
      );
      if (this.isSoftwareGl) {
        this.renderer.shadowMap.enabled = false;
        this.world.dirLight.castShadow = false;
      }
      if (this.pcMaxActive && this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density *= 0.6; // PC Max higher draw distance, fog still hides pop-in
      }

      // Zero-recompile 4-slot dynamic PointLight pool: selects the 4 highest-priority nearby lights
      // (sector fixtures + active Healing Turret emerald glow + active Boss aura glow) with ZERO shader recompiles!
      const lampNightScale = 0.24 + this.currentNightFactor * 0.36;
      const lqScale = (0.28 + (this.lightQuality / 100) * 0.44) * lampNightScale;
      const stageLights = this.world.stageLights[stg];
      const pool = this.world.pooledLights;
      const poolCap = this.lightQuality <= 10 ? 0 : this.lightQuality < 45 ? Math.min(1, pool.length) : pool.length;
      for (let k = 0; k < pool.length; k++) {
        this.poolTopDist[k] = Infinity;
        this.poolTopIntensity[k] = 0;
      }

      const considerPooledLight = (
        scoreSq: number,
        lx: number,
        ly: number,
        lz: number,
        colorHex: number,
        range: number,
        decay: number,
        intensity: number
      ) => {
        if (poolCap === 0 || intensity <= 0.01) return;
        if (scoreSq >= this.poolTopDist[poolCap - 1]) return;
        let pos = poolCap - 1;
        while (pos > 0 && scoreSq < this.poolTopDist[pos - 1]) {
          this.poolTopDist[pos] = this.poolTopDist[pos - 1];
          this.poolTopX[pos] = this.poolTopX[pos - 1];
          this.poolTopY[pos] = this.poolTopY[pos - 1];
          this.poolTopZ[pos] = this.poolTopZ[pos - 1];
          this.poolTopColor[pos] = this.poolTopColor[pos - 1];
          this.poolTopRange[pos] = this.poolTopRange[pos - 1];
          this.poolTopDecay[pos] = this.poolTopDecay[pos - 1];
          this.poolTopIntensity[pos] = this.poolTopIntensity[pos - 1];
          pos--;
        }
        this.poolTopDist[pos] = scoreSq;
        this.poolTopX[pos] = lx;
        this.poolTopY[pos] = ly;
        this.poolTopZ[pos] = lz;
        this.poolTopColor[pos] = colorHex;
        this.poolTopRange[pos] = range;
        this.poolTopDecay[pos] = decay;
        this.poolTopIntensity[pos] = intensity;
      };

      for (let i = 0; i < stageLights.length; i++) {
        const fl = stageLights[i];
        let mult = 1.0;
        if (fl.isFire) {
          mult = 0.78 + Math.sin(tSec * 14 + fl.phase) * 0.15 + Math.sin(tSec * 27 + fl.phase * 2) * 0.12;
        } else if (fl.isFaulty) {
          mult = computeSconceFlicker(tSec, fl.phase, true);
        } else if (fl.isBeacon) {
          mult = Math.sin(tSec * 3.2) > 0.2 ? 1.35 : 0.08;
        } else {
          mult = computeSconceFlicker(tSec, fl.phase, false);
        }
        if (fl.halo) fl.halo.material.opacity = Math.min(1, 0.55 * mult + 0.15);
        if (poolCap === 0) continue;

        const cutoff = fl.distance + 14;
        const dx = fl.x - pPos.x;
        const dz = fl.z - pPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > cutoff * cutoff) continue;

        considerPooledLight(dSq, fl.x, fl.y, fl.z, fl.colorHex, fl.distance, fl.decay, fl.baseIntensity * mult * lqScale);
      }

      if (poolCap > 0) {
        // Active Healing Turrets: emerald illumination via pool (zero shader recompiles!)
        for (let hi = 0; hi < this.healingTurrets.length; hi++) {
          const ht = this.healingTurrets[hi];
          if (ht.mapStage !== stg || ht.hp <= 0 || ht.disabled) continue;
          const dx = ht.pos.x - pPos.x;
          const dz = ht.pos.z - pPos.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > 576) continue;
          considerPooledLight(dSq * 0.65, ht.pos.x, ht.pos.y + 1.2, ht.pos.z, 0x10b981, 9.5, 1.4, 1.35);
        }
        // Active Bosses: dynamic boss aura illumination via pool (zero shader recompiles!)
        for (let zi = 0; zi < this.zombies.length; zi++) {
          const z = this.zombies[zi];
          if (!z.isBoss || z.hp <= 0) continue;
          const zp = z.rig.group.position;
          const dx = zp.x - pPos.x;
          const dz = zp.z - pPos.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > 1024) continue;
          considerPooledLight(dSq * 0.55, zp.x, zp.y + 1.65, zp.z, ZOMBIE_TYPES[z.typeKey].eyeColor, 18, 1.3, 2.2);
        }
      }

      for (let k = 0; k < pool.length; k++) {
        const pl = pool[k];
        if (k >= poolCap || this.poolTopIntensity[k] <= 0.01) {
          pl.intensity = 0;
        } else {
          pl.position.set(this.poolTopX[k], this.poolTopY[k], this.poolTopZ[k]);
          pl.color.setHex(this.poolTopColor[k]);
          pl.distance = this.poolTopRange[k];
          pl.decay = this.poolTopDecay[k];
          pl.intensity = this.poolTopIntensity[k];
        }
      }
    }

    // Animate only doors on the active map (skips all 6 hidden sectors!)
    const activeDoors = this.world.stageDoors[stg];
    for (let di = 0; di < activeDoors.length; di++) {
      const d = activeDoors[di];
      if (d.damageShake > 0) d.damageShake = Math.max(0, d.damageShake - dt * 1.4);

      if (d.isBroken) {
        const targetBrokenRot = d.brokenSwingDir * Math.PI * 0.72;
        const force = (targetBrokenRot - d.pivot.rotation.y) * 38;
        d.swingVel = (d.swingVel + force * dt) * Math.exp(-5.5 * dt);
        d.pivot.rotation.y += d.swingVel * dt;
        d.pivot.rotation.z = THREE.MathUtils.damp(d.pivot.rotation.z, 0.085 * d.brokenSwingDir, 9, dt);
      } else {
        const shakeOffset = d.damageShake > 0 ? Math.sin(tSec * 65) * 0.055 * d.damageShake : 0;
        const targetRot = (d.isOpen ? Math.PI * 0.54 : 0) + shakeOffset;
        // Realistic heavy iron bulkhead inertia with crisp latch settle on close
        const springK = d.isOpen ? 46 : 64;
        const damping = d.isOpen ? 9.5 : 11.2;
        d.swingVel = (d.swingVel + (targetRot - d.pivot.rotation.y) * springK * dt) * Math.exp(-damping * dt);
        d.pivot.rotation.y += d.swingVel * dt;
        // Prevent door slab from penetrating through closed steel frame
        if (!d.isOpen && d.pivot.rotation.y < -0.015) {
          d.pivot.rotation.y = 0;
          d.swingVel *= -0.18;
        }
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
      ? (this.screen === 'playing' || this.screen === 'shop' || this.screen === 'npc' || this.screen === 'inventory') &&
        !isCoopPaused
      : this.screen === 'playing' && !this.devPanelOpen;

    if (simActive) {
      this.pausedNetSyncAccum = 0;
      this.stepPlaying(dt, tSec);
      this.radarTick = (this.radarTick + 1) % 4;
      if (this.radarTick === 0 && this.screen === 'playing') this.drawRadar();

      // Auto-adaptive pixel ratio scaling to keep frame rates silky smooth on any GPU
      if (!this.isSoftwareGl) {
        this.adaptiveFpsFrames++;
        this.adaptiveFpsAccum += dt;
        if (this.adaptiveFpsAccum >= 0.6) {
          const avgFps = this.adaptiveFpsFrames / this.adaptiveFpsAccum;
          this.adaptiveFpsFrames = 0;
          this.adaptiveFpsAccum = 0;
          const maxDpr = Math.min(window.devicePixelRatio || 1, this.pcMaxActive ? 2.0 : 1.0);
          let nextDpr = this.adaptivePixelRatio;
          if (avgFps < 45 && nextDpr > 0.55) {
            nextDpr = Math.max(0.55, Math.round((nextDpr - 0.1) * 100) / 100);
          } else if (avgFps >= 56 && nextDpr < maxDpr) {
            nextDpr = Math.min(maxDpr, Math.round((nextDpr + 0.05) * 100) / 100);
          }
          if (avgFps < 30 && nextDpr <= 0.56 && !this.fpsEmergencyStepDown) {
            this.fpsEmergencyStepDown = true;
            this.renderer.shadowMap.enabled = false;
            this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = false; });
            this.showToast('Performance mode: shadows off to keep FPS smooth', 3);
          }
          if (Math.abs(nextDpr - this.adaptivePixelRatio) >= 0.04) {
            this.adaptivePixelRatio = nextDpr;
            this.renderer.setPixelRatio(this.adaptivePixelRatio);
            this.composer?.setPixelRatio(this.adaptivePixelRatio);
          }
        }
      }
    } else if (isCoopPaused) {
      this.sfx.silenceHorrorAmbience();
      this.nearestEnemyDist = Infinity;
      this.horrorFlicker = computeSconceFlicker(tSec, 0.7, true);
      this.updateRemotePlayers(dt, tSec);
      this.pausedNetSyncAccum += dt;
      if (this.pausedNetSyncAccum >= 0.75) {
        this.pausedNetSyncAccum = 0;
        this.sendLocalNetState(false);
        if (this.isCoopHost()) {
          this.sendWorldSnapshot();
        }
      }
    } else {
      this.sfx.silenceHorrorAmbience();
      this.nearestEnemyDist = Infinity;
      this.horrorFlicker = computeSconceFlicker(tSec, 0.7, true);
    }

    if (this.renderer.shadowMap.enabled && simActive && !this.pcMaxActive) {
      this.shadowTick = (this.shadowTick + 1) % 45;
      if (this.shadowTick === 0) this.renderer.shadowMap.needsUpdate = true;
    }
    if (this.wetStreet) this.wetStreet.visible = this.pcMaxActive && this.mapStage === 1;
    if (this.pcMaxProps) this.pcMaxProps.visible = this.pcMaxActive && this.mapStage === 1;
    if (this.realisticProps) this.realisticProps.visible = this.realisticActive && this.mapStage === 1;
    this.weatherSystem?.update(dt, this.camera);
    if (this.pcMaxActive && this.composer && !this.fpsEmergencyStepDown) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    if (simActive) {
      this.updateFloatingDamage(dt);
    }

    this.hudSyncAccum += dt;
    const hudInterval =
      this.screen === 'playing' || this.screen === 'shop' || this.screen === 'npc' || this.screen === 'inventory'
        ? 0.14
        : 0.45;
    const immediateHudChange =
      this.lastEmittedScreen !== this.screen || this.lastEmittedPointerLocked !== this.pointerLocked;
    if (immediateHudChange || (this.hudDirty && this.hudSyncAccum >= 0.095) || this.hudSyncAccum >= hudInterval) {
      this.hudSyncAccum = 0;
      this.hudDirty = false;
      this.lastEmittedScreen = this.screen;
      this.lastEmittedPointerLocked = this.pointerLocked;
      this.emitHud();
    }

    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.scheduleAfterSoftwareDraw();
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private scheduleAfterSoftwareDraw(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        this.swGlTimerId = null;
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.swGlTimerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.swGlTimerId = window.setTimeout(() => {
            this.swGlTimerId = null;
            if (!this.disposed) this.rafId = requestAnimationFrame(this.loop);
          }, 80);
        }
      };
      this.swGlTimerId = window.setTimeout(poll, 5);
    } else {
      this.swGlTimerId = window.setTimeout(() => {
        this.swGlTimerId = null;
        if (!this.disposed) this.rafId = requestAnimationFrame(this.loop);
      }, 80);
    }
  }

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
    if (this.reviveGraceTimer > 0) this.reviveGraceTimer = Math.max(0, this.reviveGraceTimer - dt);
    const awaitingAdminNow = this.isAllDownedAwaitingAdmin() && admin;
    if (awaitingAdminNow && !this.wasAwaitingAdminLastStand) {
      this.wasAwaitingAdminLastStand = true;
      this.mouseDown = false;
      this.fFireDown = false;
      this.mobileFireDown = false;
      this.isAds = false;
      this.cancelDeployPreview();
      this.exitPointerLock();
      this.showBanner('ADMIN LAST STAND', 'All officers down — Revive or End Mission!', 'amber');
      this.hudDirty = true;
    } else if (!awaitingAdminNow && this.wasAwaitingAdminLastStand) {
      this.wasAwaitingAdminLastStand = false;
    }
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.camoFireImpulse > 0) this.camoFireImpulse = Math.max(0, this.camoFireImpulse - dt * 3.2);
    if (this.outOfAmmoToastCd > 0) this.outOfAmmoToastCd = Math.max(0, this.outOfAmmoToastCd - dt);
    if (this.meleeCd > 0) this.meleeCd = Math.max(0, this.meleeCd - dt);
    if (this.abilityActiveTimer > 0) {
      this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - dt);
      if (this.abilityActiveTimer === 0) {
        if (this.abilityActiveId === 'flight' && !this.hasPermanentFlight()) {
          this.mobileFlyDir = 0;
        }
        this.abilityActiveId = null;
      }
    }
    if (this.abilityCooldownTimer > 0) this.abilityCooldownTimer = Math.max(0, this.abilityCooldownTimer - dt);
    if (this.rapidFireTimer > 0) this.rapidFireTimer = Math.max(0, this.rapidFireTimer - dt);
    if (this.instaKillTimer > 0) this.instaKillTimer = Math.max(0, this.instaKillTimer - dt);
    if (this.doubleCreditsTimer > 0) this.doubleCreditsTimer = Math.max(0, this.doubleCreditsTimer - dt);
    if (this.activeRandomEvent && this.mapPrepTimer <= 0) {
      this.activeRandomEvent.timer = Math.max(0, this.activeRandomEvent.timer - dt);
      if (this.activeRandomEvent.timer <= 0) {
        const endedDef = RANDOM_EVENTS[this.activeRandomEvent.id];
        this.activeRandomEvent = null;
        this.showToast(`${endedDef.name} Event Ended`, 2.0);
      }
    }
    if (
      !this.isCoopClient() &&
      this.mapPrepTimer <= 0 &&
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
        if (this.isCoopActive()) this.sendLocalNetState(false, true);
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
    const overdriveEvent = this.isOverdriveEventActive();
    const canSprintByStamina =
      superSpeed || overdriveEvent || devSpdMult > 1 || zeroCd || (!this.staminaExhausted && this.stamina > 0.5);
    const wantsSprint =
      allowLocalControl &&
      !this.localDowned &&
      (this.keys.has('ShiftLeft') || stickSprint || this.mobileSprintDown) &&
      moving &&
      !this.isAds &&
      canSprintByStamina;

    if (devSpdMult > 1 || zeroCd || overdriveEvent) {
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
      : (wantsSprint ? 10.6 : this.isAds ? 4.4 : 7.0) *
        armor.speedMult *
        agilityMult *
        (superSpeed ? 1.55 : 1) *
        (overdriveEvent ? 1.3 : 1) *
        devSpdMult;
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
    const halfExtent = getMapHalfExtent(this.mapStage);
    const permFlight = this.hasPermanentFlight();
    if (this.jumpPadCd > 0) this.jumpPadCd = Math.max(0, this.jumpPadCd - dt);
    if (this.zipLineCd > 0) this.zipLineCd = Math.max(0, this.zipLineCd - dt);

    if (this.activeZipLine) {
      const spaceNow = allowLocalControl && this.keys.has('Space');
      if (this.localDowned || this.activeZipLine.line.mapStage !== this.mapStage) {
        this.dismountZipLine(false);
      } else if (spaceNow && !this.zipDismountKeyWasDown) {
        this.dismountZipLine(true);
      }
      this.zipDismountKeyWasDown = spaceNow;
    }

    if (this.activeZipLine) {
      const az = this.activeZipLine;
      az.progress += (az.line.speed * dt) / az.totalDist;
      const t = THREE.MathUtils.clamp(az.progress, 0, 1);
      const a = az.fromEnd ? az.line.end : az.line.start;
      const b = az.fromEnd ? az.line.start : az.line.end;
      const px = THREE.MathUtils.lerp(a.x, b.x, t);
      const pz = THREE.MathUtils.lerp(a.z, b.z, t);
      this.playerPivot.position.set(px, az.line.cableY - 1.55, pz);
      az.line.pulleyMesh.position.set(px, az.line.cableY, pz);
      az.line.pulleyMesh.rotation.y += dt * 11;
      this.velY = 0;
      this.onGround = false;
      this.wasOnGround = false;
      if (az.progress >= 1) {
        this.dismountZipLine(false);
      }
    } else {
      if (mLen > 0) {
        const speedScale = keyMoving ? 1 : Math.min(1, stickMag);
        this.playerPivot.position.x += (mx / mLen) * baseSpeed * speedScale * dt;
        this.playerPivot.position.z += (mz / mLen) * baseSpeed * speedScale * dt;
        if (devNoclip || (permFlight && this.playerPivot.position.y > 10.5)) {
          const flyClamp = halfExtent + 70;
          this.playerPivot.position.x = THREE.MathUtils.clamp(this.playerPivot.position.x, -flyClamp, flyClamp);
          this.playerPivot.position.z = THREE.MathUtils.clamp(this.playerPivot.position.z, -flyClamp, flyClamp);
        } else if (devFlight && this.playerPivot.position.y > 10.5) {
          this.playerPivot.position.x = THREE.MathUtils.clamp(this.playerPivot.position.x, -halfExtent, halfExtent);
          this.playerPivot.position.z = THREE.MathUtils.clamp(this.playerPivot.position.z, -halfExtent, halfExtent);
        } else {
          // Pre-step elevation BEFORE horizontal collision so walking off the top of any ramp onto a deck/roof never snags
          if (!devFlight && this.onGround) {
            const preGroundY = this.world.getGroundHeight(
              this.mapStage,
              this.playerPivot.position.x,
              this.playerPivot.position.z,
              this.playerPivot.position.y,
              1.05
            );
            if (preGroundY > this.playerPivot.position.y) {
              this.playerPivot.position.y = preGroundY;
            }
          }
          this.resolveCollision(this.playerPivot.position, 0.55);
        }
        if (!devFlight && this.onGround) {
          const nextGroundY = this.world.getGroundHeight(
            this.mapStage,
            this.playerPivot.position.x,
            this.playerPivot.position.z,
            this.playerPivot.position.y,
            1.05
          );
          if (nextGroundY >= this.playerPivot.position.y - 0.55) {
            this.playerPivot.position.y = nextGroundY;
          } else {
            this.onGround = false;
          }
        }
        if (!this.localDowned) {
          this.stepAccum += dt * (wantsSprint ? 1.5 : 1) * speedScale;
          if (this.stepAccum >= 0.44 && this.onGround) {
            this.stepAccum = 0;
            this.sfx.playFootstep(wantsSprint);
          }
        }
      }

      // Smooth horizontal momentum from Jump Pads & Zip-Line dismounts
      if (Math.abs(this.padVelX) > 0.05 || Math.abs(this.padVelZ) > 0.05) {
        this.playerPivot.position.x += this.padVelX * dt;
        this.playerPivot.position.z += this.padVelZ * dt;
        const drag = Math.exp(-(this.onGround ? 10.5 : 1.05) * dt);
        this.padVelX *= drag;
        this.padVelZ *= drag;
        if (!devNoclip) {
          this.resolveCollision(this.playerPivot.position, 0.55);
        } else {
          this.playerPivot.position.x = THREE.MathUtils.clamp(this.playerPivot.position.x, -halfExtent, halfExtent);
          this.playerPivot.position.z = THREE.MathUtils.clamp(this.playerPivot.position.z, -halfExtent, halfExtent);
        }
      } else {
        this.padVelX = 0;
        this.padVelZ = 0;
      }

      const groundY = this.world.getGroundHeight(
        this.mapStage,
        this.playerPivot.position.x,
        this.playerPivot.position.z,
        this.playerPivot.position.y,
        0.95
      );

      if (devFlight && !this.localDowned) {
        const flyUp = allowLocalControl && (this.keys.has('Space') || this.mobileFlyDir > 0);
        const flyDown =
          allowLocalControl &&
          (this.keys.has('KeyT') ||
            this.keys.has('ArrowDown') ||
            this.mobileFlyDir < 0);
        const vSpd = 12 * Math.max(1, devSpdMult * 0.65);
        if (flyUp && !flyDown) {
          this.velY = vSpd;
        } else if (flyDown && !flyUp) {
          this.velY = -vSpd;
        } else {
          this.velY = THREE.MathUtils.damp(this.velY, 0, 14, dt);
        }
        this.playerPivot.position.y = THREE.MathUtils.clamp(this.playerPivot.position.y + this.velY * dt, groundY, 75);
        this.onGround = this.playerPivot.position.y <= groundY + 0.02;
        if (this.onGround && this.velY < 0) {
          this.playerPivot.position.y = groundY;
          this.velY = 0;
        }
        if (!devNoclip && this.playerPivot.position.y <= 14.0) {
          this.resolveCollision(this.playerPivot.position, 0.55);
        }
        this.wasOnGround = this.onGround;
      } else {
        const lowGrav = this.isLowGravityActive();
        if (allowLocalControl && !this.localDowned && this.keys.has('Space') && this.onGround) {
          this.velY = lowGrav ? 9.1 : 7.4;
          this.onGround = false;
        }
        this.velY -= (lowGrav ? 7.6 : 20) * dt;
        const prevPlayerY = this.playerPivot.position.y;
        this.playerPivot.position.y += this.velY * dt;
        // Overhead ramp/roof ceiling bonk guard so jumping underneath a ramp never clips through its underside
        if (!devNoclip && this.velY > 0) {
          const ceilY = this.getOverheadCeilingY(
            this.playerPivot.position.x,
            this.playerPivot.position.z,
            prevPlayerY,
            0.42
          );
          if (ceilY !== null && this.playerPivot.position.y + 1.72 > ceilY) {
            this.playerPivot.position.y = Math.max(prevPlayerY, ceilY - 1.72);
            this.velY = 0;
          }
        }
        const landY = this.world.getGroundHeight(
          this.mapStage,
          this.playerPivot.position.x,
          this.playerPivot.position.z,
          this.playerPivot.position.y,
          0.95
        );
        if (this.playerPivot.position.y <= landY && this.velY <= 0) {
          if (!this.wasOnGround && this.velY < -3.5) {
            this.landingDip = Math.min(0.11, Math.abs(this.velY) * (lowGrav ? 0.006 : 0.011));
          }
          this.playerPivot.position.y = landY;
          this.velY = 0;
          this.onGround = true;
        } else if (this.onGround && this.playerPivot.position.y > landY + 0.55) {
          this.onGround = false;
        }
        if (!devNoclip && (!this.wasOnGround || !this.onGround)) {
          this.resolveCollision(this.playerPivot.position, 0.55);
        }
        this.wasOnGround = this.onGround;
      }

      // Trigger high-impulse Jump Pads when stepped on
      if (!this.localDowned && this.jumpPadCd <= 0 && this.playerPivot.position.y < 1.35) {
        const px = this.playerPivot.position.x;
        const pz = this.playerPivot.position.z;
        for (let i = 0; i < this.world.jumpPads.length; i++) {
          const pad = this.world.jumpPads[i];
          if (pad.mapStage !== this.mapStage) continue;
          if (Math.hypot(px - pad.x, pz - pad.z) < 1.85) {
            this.velY = this.isLowGravityActive() ? pad.boostVy * 0.78 : pad.boostVy;
            this.padVelX = pad.boostVx;
            this.padVelZ = pad.boostVz;
            this.onGround = false;
            this.wasOnGround = false;
            this.jumpPadCd = 0.65;
            this.sfx.playJumpPad();
            this.addCameraShake(0.14);
            this.spawnParticles(this.tmpV6.set(pad.x, 0.35, pad.z), 0x38bdf8, 14);
            this.spawnParticles(this.tmpV6.set(pad.x, 0.35, pad.z), 0x84cc16, 8);
            break;
          }
        }
      }
    }

    const isFiring = allowLocalControl && (this.mouseDown || this.fFireDown || this.mobileFireDown);
    const recoilStep = stepRecoil(this.recoilState, dt, isFiring);
    if (allowLocalControl && (recoilStep.deltaPitch !== 0 || recoilStep.deltaYaw !== 0)) {
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + recoilStep.deltaPitch,
        -Math.PI / 2 + 0.08,
        Math.PI / 2 - 0.08
      );
      this.yaw += recoilStep.deltaYaw;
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

    const forwardInput = mLen > 0 ? THREE.MathUtils.clamp((mx * fwdX + mz * fwdZ) / mLen, -1, 1) : 0;
    const strafeInput = mLen > 0 ? THREE.MathUtils.clamp((mx * rightX + mz * rightZ) / mLen, -1, 1) : 0;
    const isLocalMoving = mLen > 0 && !this.localDowned;
    const animHpRatio = this.maxHp > 0 ? Math.max(0, Math.min(1, this.hp / this.maxHp)) : 1;
    if (isLocalMoving && this.onGround && !this.activeZipLine) {
      const strideDir = forwardInput < -0.25 && !wantsSprint ? -1 : 1;
      const strideSpeed = wantsSprint && !this.isAds ? 14.5 : this.isAds ? 7.6 : 9.8;
      this.localSwatWalkPhase += dt * strideSpeed * strideDir;
    }
    const runShake = computeRunningCameraShake({
      walkPhase: this.localSwatWalkPhase,
      isMoving: isLocalMoving,
      isSprinting: wantsSprint,
      onGround: this.onGround && !this.activeZipLine,
      isAds: this.isAds,
      downed: this.localDowned,
      strafeInput,
      velY: this.velY,
      hpRatio: animHpRatio,
      hitFlinch: this.damageFlash,
      elapsed,
      out: this.runShakeScratch,
    });
    // Low-pass damp the running camera shake so starts, stops, and strides feel silky-smooth (mouse pitch stays instant)
    this.smoothRunX = THREE.MathUtils.damp(this.smoothRunX, runShake.offsetX, 9.5, dt);
    this.smoothRunY = THREE.MathUtils.damp(this.smoothRunY, runShake.offsetY, 9.5, dt);
    this.smoothRunPitch = THREE.MathUtils.damp(this.smoothRunPitch, runShake.pitchKick, 9.5, dt);
    this.smoothRunRoll = THREE.MathUtils.damp(this.smoothRunRoll, runShake.rollRock, 9.0, dt);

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
      this.world.stageObstacleGrids[this.mapStage].querySegment(
        camAnchorWorld.x,
        camAnchorWorld.z,
        camAnchorWorld.x + worldDir.x * desiredDist,
        camAnchorWorld.z + worldDir.z * desiredDist,
        0.3,
        (ob) => {
          if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) return false;
          const d = this.rayIntersectsBox(camAnchorWorld, worldDir, ob, desiredDist);
          if (d !== null && d < safeDist) safeDist = Math.max(0.45, d - 0.25);
          return false;
        }
      );
      const scaleDist = safeDist / Math.max(0.01, desiredDist);
      const tpShakeScale = wantsSprint && !this.isAds ? 0.55 : 0.3;
      this.camera.position.set(
        shX * scaleDist + shakeX + this.smoothRunX * tpShakeScale,
        1.55 + (shY - 1.55) * scaleDist - this.landingDip + shakeY + this.smoothRunY * tpShakeScale,
        shZ * scaleDist
      );
      this.camera.rotation.set(
        this.pitch + shakeY * 0.35 + this.smoothRunPitch * tpShakeScale,
        0,
        shakeRoll + this.smoothRunRoll * tpShakeScale
      );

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
      this.syncLocalSwatNameplate();
      this.localSwatRig.nameSprite.position.y = this.localDowned
        ? 1.48
        : 2.38;
      animateSwatNameplate(this.localSwatRig, elapsed, this.localDowned);
      computeSurvivorRigPose({
        walkPhase: this.localSwatWalkPhase,
        isMoving: isLocalMoving,
        isSprinting: wantsSprint,
        isReloading: this.isReloading,
        reloadProgress: this.isReloading && this.reloadTotal > 0 ? 1 - this.reloadTimer / this.reloadTotal : undefined,
        downed: this.localDowned,
        aimPitch: this.pitch,
        elapsed,
        recoilImpulse: Math.min(1, this.localSwatFlashTimer * 12),
        isAds: this.isAds,
        isAirborne: !this.onGround && !this.activeZipLine,
        meleeAnim: this.meleeAnim,
        strafeInput,
        forwardInput,
        velY: this.velY,
        landingDip: this.landingDip,
        hitFlinch: this.damageFlash,
        hpRatio: animHpRatio,
        throwAnim: this.throwAnim,
        equipAnim: this.equipAnim,
        out: this.survivorPoseScratch,
      });
      this.applySurvivorRigPose(this.localSwatRig, this.survivorPoseScratch, dt);
      this.playerModels.get(this.localSwatRig)?.inst?.update(dt, {
        moving: isLocalMoving, sprinting: wantsSprint, downed: this.localDowned,
        melee: this.meleeAnim > 0, firing: this.localSwatFlashTimer > 0,
      });
      this.localSwatRig.weaponAnchor.visible = this.meleeAnim <= 0;
    } else {
      this.camera.position.set(
        shakeX + this.smoothRunX,
        1.72 - this.landingDip + shakeY + this.smoothRunY,
        0
      );
      this.camera.rotation.set(
        this.pitch + shakeY * 0.35 + this.smoothRunPitch,
        0,
        shakeRoll + this.smoothRunRoll
      );
    }
    const aspect = this.camera.aspect || 1;
    const portraitFovBoost = aspect < 0.9 ? Math.min(20, (0.9 - aspect) * 44) : 0;
    const baseFov =
      (this.isAds ? WEAPONS[this.currentWeapon].adsFov : this.activeZipLine ? 84 : wantsSprint ? 79.5 : 72) +
      (this.isAds ? 0 : runShake.fovPulse);
    const targetFov = baseFov + (this.isAds ? portraitFovBoost * 0.45 : portraitFovBoost);
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 15, dt);
      this.camera.updateProjectionMatrix();
    }

    // Rich procedural weapon animations: heavy sprint pump, stride figure-8 bob, mouse sway, draw arc, 3-stage reload, melee bash, grenade dip, recoil & ARC-9 Railgun mechanics
    this.recoilOffset = Math.max(0, this.recoilOffset - dt * 0.58);
    this.equipAnim = Math.max(0, this.equipAnim - dt * 3.4);
    this.meleeAnim = Math.max(0, this.meleeAnim - dt * 3.6);
    // Katana viewmodel swing (GLB along +Y): diagonal slash, gun hidden while swinging.
    {
      const swing = this.meleeAnim;
      const katanaVisible = swing > 0 && !showLocalSwat;
      this.katanaGroup.visible = katanaVisible;
      if (this.weaponRig) this.weaponRig.root.visible = !katanaVisible;
      if (katanaVisible) {
        const t = 1 - swing;
        const arc = Math.sin(t * Math.PI);
        this.katanaGroup.position.set(0.34 - arc * 0.42, -0.3 + arc * 0.22, -0.55);
        this.katanaGroup.rotation.set(-0.5 - arc * 0.9, 0.25 - arc * 0.7, 0.9 - t * 2.1);
      }
    }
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
    const fpStrafeAmt = strafeInput;
    const airLagY = !this.onGround && !this.activeZipLine ? THREE.MathUtils.clamp(-this.velY * 0.0056, -0.058, 0.065) : 0;
    const wpStride = Math.sin(this.localSwatWalkPhase);
    const wpCos = Math.cos(this.localSwatWalkPhase);
    const wpSmoothBob = -Math.cos(this.localSwatWalkPhase * 2);
    const bobAmp = isLocalMoving && this.onGround && !this.activeZipLine ? (this.isAds ? 0.0018 : wantsSprint ? 0.032 : 0.014) : 0;
    const bobX = wpCos * bobAmp * (wantsSprint ? 1.15 : 1.05);
    const bobY = wpSmoothBob * bobAmp * 0.65;
    const injuredAmp = animHpRatio < 0.4 ? 1 + (0.4 - animHpRatio) * 2.5 : 1;
    const idleBreathX = Math.cos(elapsed * 1.15 * injuredAmp) * (this.isAds ? 0.00035 : 0.0024 * injuredAmp);
    const idleBreath = Math.sin(elapsed * 2.2 * injuredAmp) * (this.isAds ? 0.0005 : 0.0036 * injuredAmp);
    const swayMult = this.isAds ? 0.22 : 1.0;

    // Realistic weapon-class synchronized 3-stage tactical reload motion (cant/eject -> mag seat/shell thumb -> bolt/pump/slide rack)
    let rldOffY = 0;
    let rldRotX = 0;
    let rldRotZ = 0;
    if (this.isReloading) {
      const p = 1 - this.reloadTimer / Math.max(0.01, this.reloadTotal);
      const isPump = this.currentWeapon === 'shotgun';
      const isHeavyBolt = this.currentWeapon === 'sniper' || this.currentWeapon === 'lmg' || this.currentWeapon === 'rpg';
      if (isPump) {
        if (p < 0.12) {
          const k = p / 0.12;
          rldOffY = -0.085 * k;
          rldRotX = 0.24 * k;
          rldRotZ = -0.52 * k;
        } else if (p < 0.72) {
          // Rhythmic 12-gauge shell insertion nudges synchronized with loading-gate clicks
          const shellWave = Math.abs(Math.sin(((p - 0.12) / 0.6) * Math.PI * 3));
          rldOffY = -0.085 + shellWave * 0.022;
          rldRotX = 0.24 + shellWave * 0.09;
          rldRotZ = -0.52 - shellWave * 0.05;
        } else {
          // Twin-bar pump-action rack kick synchronized with CHICK-CHACK
          const k = 1 - (p - 0.72) / 0.28;
          const pumpKick = Math.sin(((p - 0.72) / 0.28) * Math.PI * 2) * 0.075;
          rldOffY = -0.085 * k + Math.abs(pumpKick) * 0.25;
          rldRotX = 0.24 * k + pumpKick;
          rldRotZ = -0.52 * k;
        }
      } else if (p < 0.24) {
        // Stage 1: Wrist cant & magazine release / cover lift
        const k = p / 0.24;
        const dropDip = p > 0.12 ? Math.sin(((p - 0.12) / 0.12) * Math.PI) * 0.024 : 0;
        rldOffY = -(isHeavyBolt ? 0.135 : 0.11) * k - dropDip;
        rldRotX = -(isHeavyBolt ? 0.48 : 0.44) * k;
        rldRotZ = (isHeavyBolt ? 0.46 : 0.38) * k;
      } else if (p < 0.74) {
        // Stage 2: Fresh magazine insert + decisive upward palm-slap seat impulse at p ≈ 0.50
        const seatDist = Math.abs(p - 0.52);
        const seatSlap = seatDist < 0.09 ? Math.cos((seatDist / 0.09) * (Math.PI * 0.5)) * 0.048 : 0;
        rldOffY = -(isHeavyBolt ? 0.135 : 0.11) + seatSlap;
        rldRotX = -(isHeavyBolt ? 0.48 : 0.44) + seatSlap * 2.8;
        rldRotZ = (isHeavyBolt ? 0.48 : 0.42) - seatSlap * 0.6;
      } else {
        // Stage 3: Bolt / slide / charging-handle rack snap synchronized with metallic lock
        const k = 1 - (p - 0.74) / 0.26;
        const rackPhase = (p - 0.74) / 0.26;
        const rackKick = Math.sin(rackPhase * Math.PI) * (isHeavyBolt ? 0.115 : 0.085);
        rldOffY = -(isHeavyBolt ? 0.135 : 0.11) * k + rackKick * 0.28;
        rldRotX = -(isHeavyBolt ? 0.48 : 0.44) * k + rackKick;
        rldRotZ = (isHeavyBolt ? 0.46 : 0.38) * k;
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
    const throwDip = Math.sin(this.throwAnim * Math.PI) * 0.16;
    const sprintTilt = isLocalMoving && wantsSprint && !this.isAds && !this.isReloading && this.meleeAnim <= 0 && this.inspectAnim <= 0 ? 1 : 0;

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
      idleBreathX -
      fpStrafeAmt * (this.isAds ? 0.004 : 0.018) +
      this.weaponSwayX * swayMult +
      this.recoilState.viewYawKick * (this.isAds ? -0.14 : -0.28) +
      meleeOffX +
      sprintTilt * -0.075 +
      (Math.random() - 0.5) * chargeShake;
    const baseWY =
      (this.isAds ? adsSightY : -0.22) +
      bobY +
      idleBreath +
      airLagY * (this.isAds ? 0.3 : 1.0) +
      this.weaponSwayY * swayMult -
      this.landingDip * (this.isAds ? 0.22 : 0.6) -
      eqSmooth * 0.26 -
      throwDip +
      rldOffY -
      sprintTilt * 0.055 +
      (Math.random() - 0.5) * chargeShake;
    const baseWZ =
      (this.isAds ? adsSightZ : -0.42) +
      this.recoilOffset * (this.isAds ? 0.82 : 1.15) +
      sprintTilt * (0.04 + Math.abs(wpStride) * 0.03) +
      meleeOffZ;

    const targetWX = THREE.MathUtils.lerp(baseWX, 0.02, inspLift);
    const targetWY = THREE.MathUtils.lerp(baseWY, -0.07 + idleBreath, inspLift);
    const targetWZ = THREE.MathUtils.lerp(baseWZ, -0.34, inspLift);
    const posDamp = inspLift > 0.01 ? 10 : 22;

    this.weaponHolder.position.x = THREE.MathUtils.damp(this.weaponHolder.position.x, targetWX, posDamp, dt);
    this.weaponHolder.position.y = THREE.MathUtils.damp(this.weaponHolder.position.y, targetWY, posDamp, dt);
    this.weaponHolder.position.z = THREE.MathUtils.damp(this.weaponHolder.position.z, targetWZ, inspLift > 0.01 ? 10 : 24, dt);

    const walkMoveSwing = isLocalMoving && this.onGround && !this.activeZipLine && !this.isReloading && this.meleeAnim <= 0 && this.inspectAnim <= 0 ? (this.isAds ? 0.1 : wantsSprint ? 1.0 : 0.65) : 0;
    const targetRotX =
      (this.isReloading ? rldRotX : this.recoilOffset * (this.isAds ? 0.82 : 1.72)) +
      airLagY * (this.isAds ? 0.8 : 2.5) -
      eqSmooth * 0.68 -
      throwDip * 2.4 -
      sprintTilt * (0.22 + wpSmoothBob * 0.085) -
      walkMoveSwing * (1 - sprintTilt) * (0.018 + wpSmoothBob * 0.032) +
      this.weaponSwayY * (this.isAds ? 0.28 : 1.65) +
      this.damageFlash * 0.14 +
      inspRotX;
    const targetRotY =
      meleeRotY +
      this.recoilState.viewYawKick * (this.isAds ? 0.55 : 0.95) +
      sprintTilt * (0.48 + wpStride * 0.14) +
      walkMoveSwing * (1 - sprintTilt) * (wpStride * 0.068) -
      this.weaponSwayX * (this.isAds ? 0.35 : 2.45) +
      inspRotY;
    const targetRotZ =
      rldRotZ +
      meleeRotZ -
      eqSmooth * 0.34 +
      sprintTilt * (0.26 + wpCos * 0.11) +
      walkMoveSwing * (1 - sprintTilt) * (wpCos * 0.035) -
      fpStrafeAmt * (this.isAds ? 0.018 : 0.068) +
      this.recoilOffset * Math.sin(elapsed * 42) * (this.isAds ? 0.12 : 0.28) -
      this.weaponSwayX * (this.isAds ? 0.25 : 1.6) +
      inspRotZ;
    const rotDamp = inspLift > 0.01 ? 9 : 20;
    this.weaponHolder.rotation.x = THREE.MathUtils.damp(this.weaponHolder.rotation.x, targetRotX, rotDamp, dt);
    this.weaponHolder.rotation.y = THREE.MathUtils.damp(this.weaponHolder.rotation.y, targetRotY, rotDamp, dt);
    this.weaponHolder.rotation.z = THREE.MathUtils.damp(this.weaponHolder.rotation.z, targetRotZ, rotDamp, dt);

    // Sync weapon-mounted flashlight rig directly to weapon orientation so the light swings wherever the gun points
    if (!showLocalSwat) {
      this.flashlightRig.position.copy(this.weaponHolder.position);
      this.flashlightRig.quaternion.copy(this.weaponHolder.quaternion);
    } else {
      this.flashlightRig.position.set(0.22, -0.14, -0.52);
      const tpSwing = isLocalMoving && this.onGround && !this.activeZipLine ? (wantsSprint ? 1.0 : 0.55) : 0;
      this.flashlightRig.rotation.set(
        -0.04 - wpSmoothBob * 0.055 * tpSwing,
        wpStride * 0.11 * tpSwing,
        0
      );
    }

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
        rp.topRail.position.y = THREE.MathUtils.lerp(rp.topRail.position.y, 0.042 + ch * 0.028, Math.min(1, dt * 18));
        rp.bottomRail.position.y = THREE.MathUtils.lerp(rp.bottomRail.position.y, -0.032 - ch * 0.028, Math.min(1, dt * 18));
        const beamMat = rp.coreBeam.material as THREE.MeshBasicMaterial;
        beamMat.color.setHex(
          overcharged
            ? RAILGUN_SIM_VFX.beamOverCoreHex
            : ch > 0.35
              ? RAILGUN_SIM_VFX.chargeMidHex
              : RAILGUN_SIM_VFX.chargeBaseHex
        );
        rp.coreBeam.scale.set(1 + ch * 0.9, 1 + ch * 0.9, 1);
        rp.coils.forEach((coil, idx) => {
          const mat = coil.material as THREE.MeshStandardMaterial;
          const active = ch >= idx * 0.23;
          mat.emissive.setHex(overcharged ? RAILGUN_SIM_VFX.overchargeGoldHex : RAILGUN_SIM_VFX.chargeMidHex);
          mat.emissiveIntensity = active ? 1.4 + ch * 3.0 + Math.sin(elapsed * 14 + idx) * 0.38 : 0.38;
        });
        rp.muzzleRing.rotation.z += dt * (1.4 + ch * 20);
        (rp.muzzleRing.material as THREE.MeshBasicMaterial).color.setHex(
          overcharged ? RAILGUN_SIM_VFX.overchargeGoldHex : RAILGUN_SIM_VFX.chargeMidHex
        );
        rp.muzzleOrb.visible = ch > 0.04;
        if (rp.muzzleOrb.visible) {
          const orbScale = 0.16 + ch * 1.4 + Math.sin(elapsed * 28) * 0.09 * ch;
          rp.muzzleOrb.scale.setScalar(orbScale);
          rp.muzzleOrb.rotation.x += dt * (4 + ch * 12);
          rp.muzzleOrb.rotation.y += dt * (6 + ch * 16);
          (rp.muzzleOrb.material as THREE.MeshBasicMaterial).color.setHex(
            overcharged ? RAILGUN_SIM_VFX.beamOverCoreHex : RAILGUN_SIM_VFX.chargeOverHex
          );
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
      const py = this.world.getGroundHeight(this.mapStage, px, pz, this.playerPivot.position.y, 1.4);
      this.previewMesh.position.set(px, py + 0.06, pz);
      if (this.deployPreview === 'barricade') this.previewMesh.rotation.y = this.yaw;
      this.previewValid = !this.isPointBlocked(px, pz, 0.7, py);
      this.previewMesh.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (m.color) m.color.setHex(this.previewValid ? 0x22c55e : 0xef4444);
        }
      });
    }

    // Hold [K] for 5 seconds to engage Auto-Rush mode (spawns all monsters at once every wave until turned off)
    if (this.kHoldActive) {
      if (this.screen !== 'playing' || this.autoRushEnabled) {
        this.kHoldActive = false;
        this.kHoldTimer = 0;
        this.hudDirty = true;
      } else {
        this.kHoldTimer = Math.min(DeadZoneEngine.AUTO_RUSH_HOLD_SEC, this.kHoldTimer + dt);
        this.hudDirty = true;
        if (this.kHoldTimer >= DeadZoneEngine.AUTO_RUSH_HOLD_SEC) {
          this.setAutoRushEnabled(true);
        }
      }
    }

    // Wave spawning & World Simulation (Host-authoritative in Co-op, Guest interpolates + syncs)
    if (!this.isCoopClient()) {
      if (this.mapPrepTimer > 0) {
        if (this.autoRushEnabled && !timeFrozen) {
          this.finishMapPrepCountdown(true);
        } else {
          this.mapPrepTimer = Math.max(0, this.mapPrepTimer - dt);
          const wholeSec = Math.ceil(this.mapPrepTimer);
          if (wholeSec > 0 && wholeSec <= 3 && wholeSec < this.mapPrepLastBeepSec) {
            this.mapPrepLastBeepSec = wholeSec;
            this.sfx.playPrepTick(true);
          }
          this.hudDirty = true;
          if (this.mapPrepTimer <= 0) {
            this.finishMapPrepCountdown(false);
          }
        }
      } else if (!timeFrozen) {
        if (this.autoRushEnabled && this.spawnQueue.length > 0) {
          // Smooth micro-bursts (10 zombies every 60ms) spawn the entire wave immediately without a frame-freeze spike
          this.autoRushDrainAccum += dt;
          if (this.autoRushDrainAccum >= 0.06) {
            this.autoRushDrainAccum = 0;
            const burst = Math.min(10, this.spawnQueue.length);
            for (let s = 0; s < burst; s++) {
              const next = this.spawnQueue.shift();
              if (next) this.spawnZombie(next);
            }
            this.hudDirty = true;
          }
        } else if (this.spawnQueue.length > 0 && this.zombies.length < this.graphicsProfile().zombieCap) {
          this.spawnTimer -= dt;
          if (this.spawnTimer <= 0) {
            this.spawnTimer = Math.max(0.11, 0.44 - this.wave * 0.02);
            const batchSize = Math.min(
              this.spawnQueue.length,
              56 - this.zombies.length,
              this.wave <= 2 ? 1 : Math.min(3, 1 + Math.floor((this.wave + 2) / 5))
            );
            for (let s = 0; s < batchSize; s++) {
              const next = this.spawnQueue.shift();
              if (next) this.spawnZombie(next);
            }
          }
        } else if (this.spawnQueue.length === 0 && this.zombies.length === 0) {
          this.waveDelayTimer += dt;
          if (this.waveDelayTimer >= 1.4) {
            this.waveDelayTimer = 0;
            this.advanceBounty('blitz_clear');
            this.advanceBounty('untouchable_clear');
            this.startWave(this.wave + 1);
          }
        }
      }
      this.flowUpdateAccum += dt;
      let flowGoalX = this.playerPivot.position.x;
      let flowGoalY = this.playerPivot.position.y;
      let flowGoalZ = this.playerPivot.position.z;
      if (this.localDowned && this.isCoopHost()) {
        let bestSq = Infinity;
        for (const rp of this.remotePlayers.values()) {
          if (rp.state.downed || rp.state.hp <= 0) continue;
          const dSq = rp.rig.group.position.distanceToSquared(this.playerPivot.position);
          if (dSq < bestSq) {
            bestSq = dSq;
            flowGoalX = rp.rig.group.position.x;
            flowGoalY = rp.rig.group.position.y;
            flowGoalZ = rp.rig.group.position.z;
          }
        }
      }
      const fDx = flowGoalX - this.lastFlowX;
      const fDy = flowGoalY - this.lastFlowY;
      const fDz = flowGoalZ - this.lastFlowZ;
      if (
        this.flowUpdateAccum >= 0.18 &&
        (fDx * fDx + fDz * fDz > 0.56 || Math.abs(fDy) > 0.7 || this.flowUpdateAccum > 1.0)
      ) {
        this.flowUpdateAccum = 0;
        this.lastFlowX = flowGoalX;
        this.lastFlowY = flowGoalY;
        this.lastFlowZ = flowGoalZ;
        if (flowGoalY > 1.25) {
          // Target is upstairs: seed multi-goal BFS at all ground-level ramp mouths connected to their rooftop/catwalk network
          const connectedGroundRamps = getConnectedRampGoals(
            this.world.walkableSurfaces[this.mapStage],
            flowGoalX,
            flowGoalZ,
            flowGoalY
          ).filter((g) => g.yLow <= 0.75);
          if (connectedGroundRamps.length > 0) {
            this.world.flowField.updateMultiGoal(
              connectedGroundRamps.map((g) => ({ x: g.entryX, z: g.entryZ, cost: g.cost }))
            );
          } else {
            this.world.flowField.update(flowGoalX, flowGoalZ, false, true);
          }
        } else {
          this.world.flowField.update(flowGoalX, flowGoalZ, false, false);
        }
      }
      this.updateZombies(dt, timeFrozen);
      if (!timeFrozen) this.updateZombieModels(dt);
      this.updateDeployables(dt, timeFrozen);
      this.updateNpc(dt, timeFrozen);
    } else {
      if (this.autoRushEnabled && !timeFrozen && (this.spawnQueue.length > 0 || this.mapPrepTimer > 0)) {
        this.autoRushDrainAccum += dt;
        if (this.autoRushDrainAccum >= 0.45) {
          this.autoRushDrainAccum = 0;
          this.net.send({ type: 'wave:rush' });
        }
      }
      if (this.mapPrepTimer > 0) {
        this.mapPrepTimer = Math.max(0, this.mapPrepTimer - dt);
        const wholeSec = Math.ceil(this.mapPrepTimer);
        if (wholeSec > 0 && wholeSec <= 3 && wholeSec < this.mapPrepLastBeepSec) {
          this.mapPrepLastBeepSec = wholeSec;
          this.sfx.playPrepTick(true);
        }
        this.hudDirty = true;
      }
      this.updateClientZombiesVisuals(dt, timeFrozen);
      if (!timeFrozen) this.updateZombieModels(dt);
      this.updateClientDeployablesVisuals(dt);
    }
    this.updateDyingZombies(dt);

    // Drive dynamic map-themed GLSL zombie eye emission shaders with live atmospheric tension
    let hasBoss = false;
    let hasEnragedBoss = false;
    let closestSq = 9999;
    const pX = this.playerPivot.position.x;
    const pZ = this.playerPivot.position.z;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      if (z.isBoss) {
        hasBoss = true;
        if (z.enraged) hasEnragedBoss = true;
      }
      const dx = z.rig.group.position.x - pX;
      const dz = z.rig.group.position.z - pZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < closestSq) closestSq = dSq;
    }
    const nearestDist = Number.isFinite(closestSq) ? Math.sqrt(closestSq) : Infinity;
    this.nearestEnemyDist = nearestDist;
    const hpRatio = this.maxHp > 0 ? this.hp / this.maxHp : 1;

    // Live horror deterrent soundtrack director (triggers smoothly during breach countdown, low HP panic, or tight horde pressure)
    if (this.screen === 'playing' && !hasBoss) {
      let aliveCount = 0;
      for (let i = 0; i < this.zombies.length; i++) {
        if (this.zombies[i].hp > 0) aliveCount++;
      }
      const wantsDeterrent =
        this.mapPrepTimer > 0 ||
        hpRatio <= 0.42 ||
        (nearestDist < 12.5 && aliveCount >= 3);
      if (wantsDeterrent) {
        this.deterrentMusicHold = 4.0;
        if (!this.deterrentMusicActive) {
          this.deterrentMusicActive = true;
          this.syncCombatMusic();
        }
      } else if (this.deterrentMusicActive) {
        this.deterrentMusicHold -= dt;
        if (this.deterrentMusicHold <= 0) {
          this.deterrentMusicActive = false;
          this.syncCombatMusic();
        }
      }
    }

    // Periodic & proximity-triggered survival-horror flashlight sputter/flicker bursts
    if (this.screen === 'playing' && !timeFrozen && this.flashlightOn) {
      if (this.flashlightFlickerTimer > 0) {
        this.flashlightFlickerTimer = Math.max(0, this.flashlightFlickerTimer - dt);
      } else {
        const threatRate = nearestDist < 12 ? 2.1 : nearestDist < 22 ? 1.4 : 1.0;
        this.nextFlashlightFlickerCd -= dt * threatRate;
        if (this.nextFlashlightFlickerCd <= 0) {
          this.triggerFlashlightFlicker(0.5 + Math.random() * 0.85);
          this.nextFlashlightFlickerCd = 6.5 + Math.random() * 9.5;
        }
      }
    } else if (!this.flashlightOn) {
      this.flashlightFlickerTimer = 0;
    }

    const baseHorrorFlicker = computeFlashlightHorrorFlicker(elapsed, nearestDist, hpRatio);
    const sputterMult =
      this.flashlightFlickerTimer > 0
        ? evaluateFlashlightSputterBurst(this.flashlightFlickerTimer, this.flashlightFlickerDur, this.flashlightFlickerSeed)
        : 1.0;
    this.horrorFlicker = Math.min(baseHorrorFlicker, sputterMult);

    if (this.flashlightOn) {
      this.flashlight.intensity = this.flashlightBaseIntensity * this.horrorFlicker;
      this.flashlightBeamMesh.visible = !showLocalSwat && this.screen === 'playing';
      this.flashlightBeamMat.opacity = 0.062 * this.horrorFlicker;
    } else {
      this.flashlightBeamMesh.visible = false;
    }
    if (this.localSwatRig.flashlightLens) {
      this.localSwatRig.flashlightLens.visible = this.flashlightOn;
      const lensMat = this.localSwatRig.flashlightLens.material as THREE.MeshBasicMaterial;
      lensMat.opacity = this.flashlightOn ? 0.2 + 0.8 * this.horrorFlicker : 0;
    }
    if (this.localSwatRig.flashlightBeam) {
      this.localSwatRig.flashlightBeam.visible = this.flashlightOn && showLocalSwat && !this.localDowned;
      const beamMat = this.localSwatRig.flashlightBeam.material as THREE.MeshBasicMaterial;
      beamMat.opacity = 0.11 * this.horrorFlicker;
    }

    // Periodic Horror Monster Scream Director: monsters shriek/roar in the dark and spook the flashlight
    if (this.screen === 'playing' && !timeFrozen && this.zombies.length > 0) {
      this.monsterScreamCd -= dt;
      if (this.monsterScreamCd <= 0) {
        this.monsterScreamCd = Math.max(4.5, 7.2 + Math.random() * 7.8 - Math.min(2.2, this.wave * 0.14));
        let chosen: ZombieEntity | null = null;
        let bestScore = -1;
        for (let i = 0; i < this.zombies.length; i++) {
          const z = this.zombies[i];
          if (z.hp <= 0 || z.empStunTimer > 0) continue;
          const d = Math.hypot(z.rig.group.position.x - pX, z.rig.group.position.z - pZ);
          if (d > 42) continue;
          const typeWeight =
            z.isBoss
              ? 1.5
              : z.typeKey === 'sprinter' || z.typeKey === 'leaper' || z.typeKey === 'healer'
                ? 1.25
                : 0.95;
          const proxWeight = Math.max(0.15, 1.35 - d / 36);
          const score = typeWeight * proxWeight * (0.45 + Math.random() * 0.9);
          if (score > bestScore) {
            bestScore = score;
            chosen = z;
          }
        }
        if (chosen) {
          const d = Math.hypot(chosen.rig.group.position.x - pX, chosen.rig.group.position.z - pZ);
          const distRatio = Math.max(0, Math.min(1, d / 38));
          const variant: 'shriek' | 'roar' | 'banshee' | 'rasp' =
            chosen.isBoss || chosen.typeKey === 'tank'
              ? 'roar'
              : chosen.typeKey === 'healer' || chosen.typeKey === 'spitter'
                ? 'banshee'
                : chosen.typeKey === 'sprinter' || chosen.typeKey === 'leaper'
                  ? 'shriek'
                  : 'rasp';
          chosen.screamTimer = 1.15;
          this.sfx.playMonsterScream(variant, distRatio);
          if (d < 22 && Math.random() < 0.72) {
            this.triggerFlashlightFlicker(0.65 + Math.random() * 0.65);
          }
          if (d < 12) {
            this.cameraShake = Math.max(this.cameraShake, 0.24 * (1 - d / 14));
          }
        }
      }
    }

    this.sfx.updateHorrorAmbience(dt, {
      active: this.screen === 'playing' && !this.localDowned,
      hpRatio,
      nearestEnemyDist: nearestDist,
    });

    const waveTension = Math.min(0.28, Math.max(0, (this.wave - 1) * 0.015));
    const bossTension = hasBoss ? (hasEnragedBoss ? 0.5 : 0.35) : 0;
    const proxFactor = closestSq < 484 ? 1 - nearestDist / 22 : 0;
    const crowdFactor = Math.min(1, this.zombies.length / 26);
    const hordeTension = proxFactor * 0.28 + crowdFactor * 0.14;
    const lowHpTension = this.hp < this.maxHp * 0.35 ? 0.16 : 0;
    const nightTension = this.currentNightFactor * 0.14;
    const eyeTension = Math.min(1, waveTension + bossTension + hordeTension + lowHpTension + nightTension);
    updateZombieEyeShaders(elapsed, eyeTension);

    this.updateRemotePlayers(dt, elapsed);
    this.updateTeammateRevive(dt);
    this.updateProjectiles(dt, timeFrozen);
    this.updatePickups(dt, elapsed);
    this.updateFx(dt);
    this.updateWorldInteractables(dt, elapsed, timeFrozen);

    // Adaptive Network State & World Snapshot Broadcasts (up to 45 Hz P2P / 33 Hz relay player, 30 Hz world snapshot)
    if (this.isCoopActive() && this.coopState.players.length > 1) {
      const pressure = this.net.getTransportPressure();
      const intervals = computeAdaptiveSyncIntervals(pressure.usingRelay, pressure.maxBufferedBytes);
      this.netStateAccum += dt;
      if (this.netStateAccum >= intervals.playerStateMs * 0.001) {
        this.netStateAccum = 0;
        this.sendLocalNetState(mLen > 0);
      }
      if (this.isCoopHost()) {
        this.netSnapshotAccum += dt;
        const nowMs = performance.now();
        if (
          shouldFlushWorldSnapshot({
            nowMs,
            lastSentMs: this.lastWorldSnapshotSentMs,
            forceFull: false,
            dirty: this.worldSnapshotDirty,
            worldSnapshotMs: intervals.worldSnapshotMs,
            worldBurstFloorMs: intervals.worldBurstFloorMs,
          })
        ) {
          this.sendWorldSnapshot();
        }
      }
    }
  }

  private updateWorldInteractables(dt: number, elapsed: number, timeFrozen: boolean): void {
    // 1. Animate Jump Pads (pulsing energy ring & glowing directional chevron)
    for (let i = 0; i < this.world.jumpPads.length; i++) {
      const pad = this.world.jumpPads[i];
      if (pad.mapStage !== this.mapStage) continue;
      const pulse = (elapsed * 1.45 + i * 0.37) % 1;
      pad.pulseRing.position.y = 0.14 + pulse * 0.85;
      const sc = 0.78 + pulse * 0.45;
      pad.pulseRing.scale.set(sc, sc, 1);
      const rMat = pad.pulseRing.material as THREE.MeshBasicMaterial;
      if (rMat) rMat.opacity = (1 - pulse) * 0.78;
      pad.chevronMesh.position.y = 0.2 + Math.sin(elapsed * 5.2 + i) * 0.04;
    }

    // 2. Idle Zip-Line trolley rotation
    for (let i = 0; i < this.world.zipLines.length; i++) {
      const zl = this.world.zipLines[i];
      if (zl.mapStage !== this.mapStage) continue;
      if (!this.activeZipLine || this.activeZipLine.line !== zl) {
        zl.pulleyMesh.rotation.y += dt * 1.1;
      }
    }

    // 3. Explosive Fuel Barrels (staggered chain detonation & timed respawn)
    for (let i = 0; i < this.world.barrels.length; i++) {
      const b = this.world.barrels[i];
      if (b.mapStage !== this.mapStage) continue;
      if (b.intact) {
        if (b.chainDelay > 0) {
          b.chainDelay -= dt;
          if (b.chainDelay <= 0) {
            this.detonateBarrel(b);
          }
        }
      } else {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.intact = true;
          b.chainDelay = 0;
          b.mesh.visible = true;
          this.spawnParticles(this.tmpV7.set(b.x, 0.8, b.z), 0xfacc15, 6);
        }
      }
    }

    // 4. Interactive Sector Traps (Tesla / Cryo / Flame hazard pylons + 30s per-trap & 12s grid cooldowns)
    if (this.globalTrapCooldown > 0) {
      this.globalTrapCooldown = Math.max(0, this.globalTrapCooldown - dt);
    }
    const zeroCd = this.hasZeroCooldowns();
    for (let i = 0; i < this.world.traps.length; i++) {
      const t = this.world.traps[i];
      if (t.mapStage !== this.mapStage) continue;
      const fxColor = t.kind === 'tesla' ? 0x8fb4c2 : t.kind === 'cryo' ? 0x9bbec7 : 0xc95b2b;
      if (t.activeTimer > 0) {
        t.activeTimer = Math.max(0, t.activeTimer - dt);
        t.fxGroup.visible = true;
        t.fxGroup.rotation.y += dt * (t.kind === 'tesla' ? 4.2 : t.kind === 'cryo' ? 2.1 : 3.2);
        const s = 0.94 + Math.sin(elapsed * 14 + i) * 0.08;
        t.ringMesh.scale.set(s, s, 1);
        t.statusLedMat.color.setHex(fxColor);
        t.hazardRingMat.color.setHex(fxColor);
        t.hazardRingMat.opacity = 0.42 + Math.sin(elapsed * 14) * 0.14;
        t.halo.scale.setScalar(2.6 + Math.sin(elapsed * 16 + i) * 0.45);

        if (!timeFrozen) {
          t.tickAccum -= dt;
          if (t.tickAccum <= 0) {
            t.tickAccum = 0.45;
            const ang = Math.random() * Math.PI * 2;
            const rr = Math.random() * t.radius * 0.78;
            this.spawnParticles(
              this.tmpV7.set(t.x + Math.cos(ang) * rr, 0.8 + Math.random() * 1.1, t.z + Math.sin(ang) * rr),
              fxColor,
              6
            );
            const tickDmg = Math.round((78 + this.wave * 11) * this.getActiveDamageMult());
            const rSq = t.radius * t.radius;
            if (this.isCoopClient()) {
              let anyInside = false;
              for (let zi = 0; zi < this.zombies.length; zi++) {
                const z = this.zombies[zi];
                if (z.hp <= 0) continue;
                const dx = z.rig.group.position.x - t.x;
                const dz = z.rig.group.position.z - t.z;
                if (dx * dx + dz * dz <= rSq) {
                  anyInside = true;
                  z.hitFlash = Math.max(z.hitFlash, 0.12);
                }
              }
              if (anyInside) {
                this.net.send({
                  type: 'combat:explosion_req',
                  pos: [t.x, 1.0, t.z],
                  radius: t.radius,
                  maxDamage: tickDmg,
                  colorHex: fxColor,
                });
              }
            } else {
              for (let zi = 0; zi < this.zombies.length; zi++) {
                const z = this.zombies[zi];
                if (z.hp <= 0) continue;
                const zPos = z.rig.group.position;
                const dx = zPos.x - t.x;
                const dz = zPos.z - t.z;
                if (dx * dx + dz * dz > rSq) continue;
                this.damageZombie(
                  z,
                  tickDmg,
                  false,
                  true,
                  this.tmpV6.set(zPos.x, zPos.y + 1.15, zPos.z),
                  true
                );
                if (t.kind === 'tesla') {
                  z.empStunTimer = Math.max(z.empStunTimer, z.isBoss ? 0.35 : 0.85);
                } else if (t.kind === 'cryo') {
                  z.slowTimer = Math.max(z.slowTimer, 2.8);
                } else {
                  z.burnTimer = Math.max(z.burnTimer, 3.6);
                }
              }
            }
          }
        }

        if (t.activeTimer <= 0) {
          t.fxGroup.visible = false;
          t.cooldownTimer = zeroCd ? 0 : this.trapCooldownSec;
          t.ringMesh.scale.set(1, 1, 1);
          if (!zeroCd) {
            this.showToast(`${t.name} recharging (${this.trapCooldownSec}s cooldown)`);
          }
          this.emitHud();
        }
      } else {
        t.fxGroup.visible = false;
        if (t.cooldownTimer > 0) {
          t.cooldownTimer = Math.max(0, t.cooldownTimer - dt);
          const readyRatio = 1 - t.cooldownTimer / this.trapCooldownSec;
          t.statusLedMat.color.setHex(readyRatio < 0.65 ? 0x9e2222 : 0xa87538);
          t.hazardRingMat.color.setHex(0x8c6334);
          t.hazardRingMat.opacity = 0.06 + readyRatio * 0.14;
          t.halo.scale.setScalar(1.0 + readyRatio * 0.45);
          if (t.cooldownTimer <= 0) {
            this.showToast(`${t.name} READY!`);
            this.emitHud();
          }
        } else if (!zeroCd && this.globalTrapCooldown > 0) {
          t.statusLedMat.color.setHex(0xa87538);
          t.hazardRingMat.color.setHex(0x8c6334);
          t.hazardRingMat.opacity = 0.12;
          t.halo.scale.setScalar(1.3);
        } else {
          t.statusLedMat.color.setHex(0x6ba87c);
          t.hazardRingMat.color.setHex(t.accentHex);
          t.hazardRingMat.opacity = 0.22;
          t.halo.scale.setScalar(1.65 + Math.sin(elapsed * 3.2 + i) * 0.2);
        }
      }
    }
  }

  private updateRemotePlayers(dt: number, elapsed: number): void {
    const camPos = this.camera.getWorldPosition(this.tmpV3);
    const nowMs = performance.now();
    const posAlpha = 1 - Math.exp(-30 * dt);
    const yawAlpha = 1 - Math.exp(-28 * dt);
    for (const rp of this.remotePlayers.values()) {
      rp.rig.hpBarBg.lookAt(camPos);
      const prevX = rp.rig.group.position.x;
      const prevZ = rp.rig.group.position.z;
      const leadSec = Math.min(0.075, Math.max(0, (nowMs - rp.lastNetMs) * 0.001));
      const decay = leadSec > 0.05 ? Math.max(0, 1 - (leadSec - 0.05) * 20) : 1;
      const goalX = rp.targetPos.x + rp.velX * leadSec * decay;
      const goalY = rp.targetPos.y + rp.velY * leadSec * decay;
      const goalZ = rp.targetPos.z + rp.velZ * leadSec * decay;
      rp.rig.group.position.x += (goalX - rp.rig.group.position.x) * posAlpha;
      rp.rig.group.position.y += (goalY - rp.rig.group.position.y) * posAlpha;
      rp.rig.group.position.z += (goalZ - rp.rig.group.position.z) * posAlpha;
      const moveD = Math.hypot(rp.rig.group.position.x - prevX, rp.rig.group.position.z - prevZ);

      const targetGroupYaw = rp.targetYaw + Math.PI;
      let diff = targetGroupYaw - rp.rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rp.rig.group.rotation.y += diff * yawAlpha;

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
      const isRemoteMoving = !downed && (rp.state.walking || moveD > 0.01);
      if (isRemoteMoving) {
        rp.walkPhase += dt * (moveD > 0.14 ? 13 : 10);
      }
      const remoteGround = this.world.getGroundHeight(this.mapStage, rp.rig.group.position.x, rp.rig.group.position.z, rp.rig.group.position.y, 1.0);
      const isRemoteAirborne = !downed && rp.rig.group.position.y > remoteGround + 0.38;
      computeSurvivorRigPose({
        walkPhase: rp.walkPhase,
        isMoving: isRemoteMoving,
        isSprinting: moveD > 0.14,
        isReloading: Boolean(rp.state.reloading),
        downed,
        aimPitch: rp.targetPitch * 0.85,
        elapsed,
        recoilImpulse: rp.flashTimer > 0 ? Math.min(1, rp.flashTimer * 12) : 0,
        isAirborne: isRemoteAirborne,
        out: this.survivorPoseScratch,
      });
      this.applySurvivorRigPose(rp.rig, this.survivorPoseScratch, dt);
      this.playerModels.get(rp.rig)?.inst?.update(dt, {
        moving: isRemoteMoving, sprinting: moveD > 0.14, downed,
        melee: Boolean(rp.state.melee), firing: rp.flashTimer > 0,
      });
      if (rp.state.melee) rp.rig.weaponAnchor.visible = false;
      else rp.rig.weaponAnchor.visible = true;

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
      setZombieRigHitFlash(z.rig, 0x991b1b);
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

  // Quaternius zombie GLB on nearest zombies only (Chromebook 12 / PC Max 28),
  // procedural rig beyond cap / on load failure.
  private updateZombieModels(dt: number): void {
    this.zombieModelTick++;
    const camPos = this.camera.getWorldPosition(this.tmpV3);
    let active: Set<number> | null = null;
    if ((this.zombieModelTick & 15) === 0) {
      active = selectNearestZombieModels(
        this.zombies.filter((z) => z.hp > 0).map((z) => ({ id: z.id, distSq: z.rig.group.position.distanceToSquared(camPos), isBoss: z.isBoss })),
        this.graphicsProfile().zombieModelCap,
      );
      (this as unknown as { _zombieModelActive?: Set<number> })._zombieModelActive = active;
    }
    const activeSet = (this as unknown as { _zombieModelActive?: Set<number> })._zombieModelActive;
    for (const z of this.zombies) {
      if (z.hp <= 0) continue;
      const want = activeSet ? activeSet.has(z.id) : false;
      let inst = this.zombieModels.get(z.rig);
      if (want && inst === undefined) {
        this.zombieModels.set(z.rig, null); // loading marker
        void attachZombieModel(z.rig, { castShadow: this.pcMaxActive && !this.isMobile }).then((m) => { this.zombieModels.set(z.rig, m); });
        continue;
      }
      if (!inst) continue;
      if (inst.active !== want) inst.setActive(want);
      if (!want || !z.rig.group.visible) continue;
      const state = z.attackAnim > 0 ? 'attack' : z.flinchTimer > 0 ? 'hit'
        : (z.typeKey === 'sprinter' || z.typeKey === 'leaper' || z.speed > 4.2) ? 'run' : 'walk';
      inst.update(dt, state, state === 'run' ? 1.1 : 1);
      if (z.hitFlash > 0) inst.setHitFlash(0x991b1b); else inst.setHitFlash(0x000000);
    }
  }

  private updateClientZombiesVisuals(dt: number, timeFrozen = false): void {
    this.simTick++;
    const camPos = this.camera.getWorldPosition(this.tmpV3);
    const nowMs = performance.now();
    const posAlpha = 1 - Math.exp(-24 * dt);
    const yawAlpha = 1 - Math.exp(-22 * dt);
    for (const z of this.zombies) {
      const zPos = z.rig.group.position;
      const dxCam = zPos.x - camPos.x;
      const dzCam = zPos.z - camPos.z;
      const camDistSq = dxCam * dxCam + dzCam * dzCam;
      // Fog distance culling: past ~58m in Tokyo fog zombies are invisible, skip drawing them (AI still runs)
      if (((z.id + this.simTick) & 3) === 0) {
        z.rig.group.visible = zombieFogVisible(z.rig.group.visible, camDistSq, z.isBoss, this.pcMaxActive ? 110 : 62);
      }
      const showHpBar = z.hp < z.maxHp || z.isBoss;
      z.rig.hpBarBg.visible = showHpBar;
      if (showHpBar && (camDistSq <= 1296 || ((z.id + this.simTick) & 3) === 0)) {
        z.rig.hpBarBg.lookAt(camPos);
      }

      // Hit flash recovery (cached O(1) material variant swap)
      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        setZombieRigHitFlash(z.rig, z.hitFlash > 0 ? 0x991b1b : 0);
      }

      // Burn ember particles on burning zombies
      if (z.burnTimer > 0) {
        z.burnTimer = Math.max(0, z.burnTimer - dt);
        z.burnFxCd -= dt;
        if (z.burnFxCd <= 0) {
          z.burnFxCd = 0.22;
          if (z.rig.group.visible) this.spawnParticles(this.tmpV6.set(zPos.x, zPos.y + 1.15, zPos.z), 0xf97316, 2); // culled far zombie: no particles
        }
      }

      // Frame-rate independent exponential smoothing + smooth decaying velocity lead toward host snapshot
      const leadSec = timeFrozen
        ? 0
        : computeExtrapolationLeadSec((nowMs - (z.clientNetMs ?? nowMs)) * 0.001, 0.065, 0.045);
      const goalX = z.lastPos.x + (z.clientVelX ?? 0) * leadSec;
      const goalZ = z.lastPos.z + (z.clientVelZ ?? 0) * leadSec;
      zPos.x += (goalX - zPos.x) * posAlpha;
      zPos.y += (z.lastPos.y - zPos.y) * posAlpha;
      zPos.z += (goalZ - zPos.z) * posAlpha;
      let diff = z.knockVel.x - z.rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      z.rig.group.rotation.y += diff * yawAlpha;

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
        if (z.rig.group.visible && Math.random() < dt * 5) {
          this.spawnParticles(this.tmpV6.set(zPos.x, zPos.y + 1.3, zPos.z), 0x38bdf8, 1);
        }
        continue;
      }

      // Articulated horror undead animations with distance-based LOD beyond 22m
      const spd = z.slowTimer > 0 ? z.speed * 0.45 : z.speed;
      z.walkPhase += dt * spd * (z.typeKey === 'sprinter' || z.typeKey === 'leaper' ? 2.65 : 2.15);
      if (z.screamTimer && z.screamTimer > 0) {
        z.screamTimer = Math.max(0, z.screamTimer - dt);
      }
      const shouldUpdatePose = zombiePoseDue({
        id: z.id, simTick: this.simTick, camDistSq, isBoss: z.isBoss,
        visible: z.rig.group.visible, attackAnim: z.attackAnim,
        flinchTimer: z.flinchTimer, screamTimer: z.screamTimer ?? 0,
      });
      if (shouldUpdatePose) {
        computeZombieHorrorPose(z.typeKey, z.walkPhase, z.attackAnim, z.flinchTimer, z.id, z.isBoss, this.zombiePoseScratch);
        if (z.screamTimer && z.screamTimer > 0) {
          const sc = Math.sin(Math.min(1, z.screamTimer / 1.15) * Math.PI);
          this.zombiePoseScratch.headPitch -= sc * 0.44;
          this.zombiePoseScratch.headYaw += Math.sin(z.screamTimer * 44) * sc * 0.16;
          this.zombiePoseScratch.jawAngle += sc * 0.62;
          this.zombiePoseScratch.leftArmPitch -= sc * 0.42;
          this.zombiePoseScratch.rightArmPitch -= sc * 0.42;
        }
        this.applyZombiePoseToRig(z.rig, this.zombiePoseScratch);
      }

      if (z.rig.glowSacs.length > 0 && (camDistSq <= 900 || z.isBoss)) {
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

  /**
   * Returns a lazily-baked FlowFieldNav targeting a stationary Healing Turret.
   * Shares the master FlowFieldNav's baked walkability/house grid (zero re-bake cost) and runs the exact
   * same ground or multi-goal elevated ramp BFS that zombies use for the player, computed once per turret!
   */
  private getHealingTurretFlowField(ht: HealingTurretEntity): FlowFieldNav {
    const master = this.world.flowField;
    const bakeGen = master.getBakeGen();
    const existing = this.healingTurretFlowFields.get(ht.id);
    if (
      existing &&
      existing.mapStage === this.mapStage &&
      existing.bakeGen === bakeGen &&
      Math.abs(existing.x - ht.pos.x) <= 0.25 &&
      Math.abs(existing.y - ht.pos.y) <= 0.25 &&
      Math.abs(existing.z - ht.pos.z) <= 0.25
    ) {
      return existing.field;
    }

    const field = existing ? existing.field : new FlowFieldNav(master);
    field.syncStaticGridFrom(master);
    if (ht.pos.y > 1.25) {
      const connectedGroundRamps = getConnectedRampGoals(
        this.world.walkableSurfaces[this.mapStage],
        ht.pos.x,
        ht.pos.z,
        ht.pos.y
      ).filter((g) => g.yLow <= 0.75);
      if (connectedGroundRamps.length > 0) {
        field.updateMultiGoal(
          connectedGroundRamps.map((g) => ({ x: g.entryX, z: g.entryZ, cost: g.cost })),
          true
        );
      } else {
        field.update(ht.pos.x, ht.pos.z, true, true);
      }
    } else {
      field.update(ht.pos.x, ht.pos.z, true, false);
    }
    this.healingTurretFlowFields.set(ht.id, {
      field,
      x: ht.pos.x,
      y: ht.pos.y,
      z: ht.pos.z,
      mapStage: this.mapStage,
      bakeGen,
    });
    return field;
  }

  private updateZombies(dt: number, timeFrozen: boolean): void {
    this.simTick++;
    const pPos = this.playerPivot.position;
    const camPos = this.camera.getWorldPosition(this.tmpV3);
    const nowMs = performance.now();
    const hasWalkableSurfaces = this.world.walkableSurfaces[this.mapStage].length > 0;

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.hp <= 0) {
        this.zombies.splice(i, 1);
        continue;
      }

      const zPos = z.rig.group.position;
      const dxCam = zPos.x - camPos.x;
      const dzCam = zPos.z - camPos.z;
      const camDistSq = dxCam * dxCam + dzCam * dzCam;
      if (((z.id + this.simTick) & 3) === 0) {
        z.rig.group.visible = zombieFogVisible(z.rig.group.visible, camDistSq, z.isBoss, this.pcMaxActive ? 110 : 62);
      }

      // Billboarding HP bar (skip lookAt matrix math when hidden, stagger far > 36m)
      const showHpBar = z.hp < z.maxHp || z.isBoss;
      z.rig.hpBarBg.visible = showHpBar;
      if (showHpBar && (camDistSq <= 1296 || ((z.id + this.simTick) & 3) === 0)) {
        z.rig.hpBarBg.lookAt(camPos);
      }

      // Hit flash recovery (cached O(1) material variant swap)
      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        setZombieRigHitFlash(z.rig, z.hitFlash > 0 ? 0x991b1b : 0);
      }

      // Elemental burn DoT + rising fire embers
      if (z.burnTimer > 0) {
        z.burnTimer -= dt;
        z.burnTick -= dt;
        z.burnFxCd -= dt;
        if (z.burnFxCd <= 0) {
          z.burnFxCd = 0.22;
          if (z.rig.group.visible) this.spawnParticles(this.tmpV6.set(zPos.x, zPos.y + 1.15, zPos.z), 0xf97316, 2); // culled far zombie: no particles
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
        if (z.rig.group.visible && Math.random() < dt * 5) {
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

      const zGroundY = hasWalkableSurfaces
        ? this.world.getGroundHeight(this.mapStage, zPos.x, zPos.z, zPos.y, 0.95)
        : 0;
      // 3D Parabolic jump arc for Leapers & Boss Shockwave Slam
      if (z.leapDur > 0) {
        z.leapTime += dt;
        const t = Math.min(1, z.leapTime / z.leapDur);
        zPos.y = zGroundY + Math.sin(t * Math.PI) * (z.isBoss ? 1.85 : 2.3) * (this.isLowGravityActive() ? 1.55 : 1);
        if (t >= 1) {
          zPos.y = zGroundY;
          z.leapDur = 0;
          z.leapTime = 0;
        }
      } else {
        zPos.y = zGroundY >= zPos.y ? zGroundY : Math.max(zGroundY, zPos.y - 16 * dt);
      }

      // Target nearest alive SWAT player (Host, remote SWAT teammates, or AI Squad Mate) using 3D-weighted distance
      let targetX = pPos.x;
      let targetZ = pPos.z;
      let targetVec: THREE.Vector3 = pPos;
      let targetingNpc = false;
      let targetRemoteId: string | null = null;
      let distPlayer = this.localDowned
        ? 9999
        : Math.hypot(pPos.x - zPos.x, (pPos.y - zPos.y) * 1.35, pPos.z - zPos.z);

      if (this.isCoopHost()) {
        for (const rp of this.remotePlayers.values()) {
          if (rp.state.downed || rp.state.hp <= 0) continue;
          const dR = Math.hypot(
            rp.rig.group.position.x - zPos.x,
            (rp.rig.group.position.y - zPos.y) * 1.35,
            rp.rig.group.position.z - zPos.z
          );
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
        const dNpc = Math.hypot(
          this.npcRig.group.position.x - zPos.x,
          (this.npcRig.group.position.y - zPos.y) * 1.35,
          this.npcRig.group.position.z - zPos.z
        );
        if (dNpc < distPlayer * 0.78 && (dNpc < 6 || this.hasLineOfSight(zPos, this.npcRig.group.position, 0, true))) {
          targetX = this.npcRig.group.position.x;
          targetZ = this.npcRig.group.position.z;
          targetVec = this.npcRig.group.position;
          targetingNpc = true;
          targetRemoteId = null;
        }
      }

      let targetingHealingTurret: HealingTurretEntity | null = null;
      for (let hi = 0; hi < this.healingTurrets.length; hi++) {
        const ht = this.healingTurrets[hi];
        if (ht.mapStage !== this.mapStage || ht.hp <= 0 || ht.disabled) continue;
        const dHt = Math.hypot(ht.pos.x - zPos.x, (ht.pos.y - zPos.y) * 1.35, ht.pos.z - zPos.z);
        if (dHt < 8.5 || dHt < distPlayer * 0.9) {
          if (dHt < Math.hypot(targetX - zPos.x, (targetVec.y - zPos.y) * 1.35, targetZ - zPos.z)) {
            targetX = ht.pos.x;
            targetZ = ht.pos.z;
            targetVec = ht.pos;
            targetingNpc = false;
            targetRemoteId = null;
            targetingHealingTurret = ht;
          }
        }
      }

      // Active World Trap Lure: activated Tesla/Cryo/Flame pylons draw nearby zombies straight into the hazard zone
      let targetingActiveTrap = false;
      if (!targetingHealingTurret && distPlayer > 3.5) {
        const lureRange = z.isBoss ? 12 : this.mapStage === 7 ? 26 : 20;
        let bestTrapDist = Infinity;
        for (let ti = 0; ti < this.world.traps.length; ti++) {
          const wt = this.world.traps[ti];
          if (wt.mapStage !== this.mapStage || wt.activeTimer <= 0) continue;
          const dTrap = Math.hypot(wt.x - zPos.x, wt.z - zPos.z);
          if (dTrap <= lureRange && (dTrap < distPlayer + 6 || dTrap <= wt.radius + 9) && dTrap < bestTrapDist) {
            bestTrapDist = dTrap;
            targetX = wt.x;
            targetZ = wt.z;
            targetVec = this.tmpV5.set(wt.x, 0, wt.z);
            targetingNpc = false;
            targetRemoteId = null;
            targetingActiveTrap = true;
          }
        }
      }

      const dx = targetX - zPos.x;
      const dz = targetZ - zPos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const dyTarget = Math.abs(targetVec.y - zPos.y);
      const dyGround = Math.abs(targetVec.y - zGroundY);
      // Stagger LOS checks for distant zombies (> 4.5m) every 3 frames while keeping close-range LOS 100% live every frame
      const losKey = targetingHealingTurret
        ? (targetingHealingTurret.losKey ?? (targetingHealingTurret.losKey = `ht:${targetingHealingTurret.id}`))
        : targetingNpc
          ? 'npc'
          : targetingActiveTrap
            ? 'trap'
            : targetRemoteId ?? 'p';
      let hasLOS: boolean;
      if (dist >= 22) {
        hasLOS = false;
        z.cachedHasLOS = false;
        z.losTargetKey = losKey;
      } else if (dist <= 4.5 || z.losTargetKey !== losKey || z.cachedHasLOS === undefined || (z.id + this.simTick) % 3 === 0) {
        hasLOS = this.hasLineOfSight(zPos, targetVec, 0, true);
        z.cachedHasLOS = hasLOS;
        z.losTargetKey = losKey;
      } else {
        hasLOS = z.cachedHasLOS;
      }

      // Bidirectional 3D Ramp & Elevated Catwalk/Skybridge AI:
      // - Climbs UP ramps (staging 1.35m in front of ramp mouth first!) when target is upstairs
      // - Walks back DOWN ramps (crossing any catwalks first!) when target goes downstairs
      // - Routes cleanly across connecting skybridges/catwalks when BOTH are upstairs on different roofs!
      const rampWp =
        !targetingActiveTrap && (Math.abs(targetVec.y - zPos.y) > 1.15 || (zPos.y >= 1.15 && targetVec.y >= 1.15))
          ? computeElevationRampWaypoint(
              this.world.walkableSurfaces[this.mapStage],
              zPos.x,
              zPos.z,
              zPos.y,
              targetX,
              targetZ,
              targetVec.y
            )
          : null;

      // Doorway-aware Flow-Field & House-Exit Pathfinding:
      // NEVER let zombies press against house windows or walls when on the opposite side of a house from their target!
      const zombieHouse = zPos.y < 1.8 ? this.getHouseZoneAt(zPos.x, zPos.z) : null;
      const targetHouse = targetVec.y < 1.8 ? this.getHouseZoneAt(targetX, targetZ) : null;
      const differentHouseSide = zombieHouse !== targetHouse;

      let moveX = dx / dist;
      let moveZ = dz / dist;
      let usingFlowField = false;
      const targetIsFlowGoal =
        !targetingNpc &&
        !targetingHealingTurret &&
        !targetingActiveTrap &&
        (!targetRemoteId ||
          (this.localDowned && Math.hypot(targetX - this.lastFlowX, targetZ - this.lastFlowZ) < 2.2));
      // Use the Healing Turret's own full BFS FlowField (identical to player pathfinding!) when targeting a Healing Bot
      const activeFlowField = targetingHealingTurret
        ? this.getHealingTurretFlowField(targetingHealingTurret)
        : targetIsFlowGoal
          ? this.world.flowField
          : null;

      if (rampWp) {
        const rdx = rampWp.x - zPos.x;
        const rdz = rampWp.z - zPos.z;
        const rDist = Math.hypot(rdx, rdz) || 0.001;
        if (rampWp.climbing) {
          // March straight up or down the ramp center cleanly onto the target elevation
          moveX = rdx / rDist;
          moveZ = rdz / rDist;
          usingFlowField = true;
          z.flankTimer = 0;
        } else if (
          activeFlowField &&
          zPos.y < 1.8 &&
          targetVec.y > zPos.y + 1.15 &&
          activeFlowField.sample(zPos.x, zPos.z, this.flowScratch)
        ) {
          // Follow the multi-goal ramp FlowField cleanly around all buildings, walls, and out of doorways straight to the ramp mouth
          moveX = this.flowScratch.x;
          moveZ = this.flowScratch.z;
          usingFlowField = true;
        } else if (
          zombieHouse &&
          this.computeHouseDoorWayVector(zombieHouse, zPos.x, zPos.z, rampWp.x, rampWp.z, true, this.flowScratch)
        ) {
          moveX = this.flowScratch.x;
          moveZ = this.flowScratch.z;
          usingFlowField = true;
        } else {
          moveX = rdx / rDist;
          moveZ = rdz / rDist;
          usingFlowField = true;
        }
      } else {
        const mustPathfind = !hasLOS || dist > 2.4 || differentHouseSide;
        if (mustPathfind) {
          if (activeFlowField && zPos.y < 1.8 && activeFlowField.sample(zPos.x, zPos.z, this.flowScratch)) {
            moveX = this.flowScratch.x;
            moveZ = this.flowScratch.z;
            usingFlowField = true;
          } else if (differentHouseSide) {
            // Explicit perimeter-around-wall doorway staging/exit routing when flow field is unavailable or target is NPC/remote player/trap
            const exitHouse = zombieHouse ?? targetHouse;
            if (exitHouse && this.computeHouseDoorWayVector(exitHouse, zPos.x, zPos.z, targetX, targetZ, zombieHouse !== null, this.flowScratch)) {
              moveX = this.flowScratch.x;
              moveZ = this.flowScratch.z;
              usingFlowField = true;
            }
          }
        }
      }

      // Never allow random flank timers to derail strict doorway routing or ramp ascent/descent
      if (differentHouseSide && !usingFlowField) {
        z.flankTimer = 0;
      }
      if (z.flankTimer > 0 && !(rampWp && rampWp.climbing)) {
        z.flankTimer -= dt;
        moveX = z.flankDir.x;
        moveZ = z.flankDir.y;
      }

      const slowFactor = z.slowTimer > 0 ? (z.isBoss ? 0.75 : 0.55) : 1.0;
      const spd = z.speed * slowFactor;
      const stopDist = targetingActiveTrap
        ? 2.25
        : z.typeKey === 'spitter' && hasLOS && dyGround <= 2.2
          ? 11.5
          : 1.45 * ZOMBIE_TYPES[z.typeKey].scale;
      let bashingDoor = false;

      const blockedByBarricade = dist < 3.5 ? this.barricadeBetween(zPos.x, zPos.z, targetX, targetZ) : null;
      if (dist > stopDist || !hasLOS || dyTarget > 1.35 || dyGround > 1.35 || blockedByBarricade) {
        let stepX = moveX * spd * dt;
        let stepZ = moveZ * spd * dt;
        // 100% Outdoor Room Guard: when both zombie and target are outside, NEVER step inside any room/hangar!
        if (zombieHouse === null && targetHouse === null && zPos.y < 1.8 && !(rampWp && rampWp.climbing)) {
          const enteredHouse = this.getHouseZoneAt(zPos.x + stepX, zPos.z + stepZ);
          if (enteredHouse !== null) {
            const guardFlow = activeFlowField ?? this.world.flowField;
            if (guardFlow.sample(zPos.x, zPos.z, this.flowScratch)) {
              moveX = this.flowScratch.x;
              moveZ = this.flowScratch.z;
              stepX = moveX * spd * dt;
              stepZ = moveZ * spd * dt;
            }
            if (this.getHouseZoneAt(zPos.x + stepX, zPos.z + stepZ) !== null) {
              const hcx = (enteredHouse.minX + enteredHouse.maxX) * 0.5;
              const hcz = (enteredHouse.minZ + enteredHouse.maxZ) * 0.5;
              const outDx = zPos.x - hcx;
              const outDz = zPos.z - hcz;
              const outLen = Math.hypot(outDx, outDz) || 1;
              // Deflect tangentially outward around the building perimeter
              const nx = outDx / outLen;
              const nz = outDz / outLen;
              const dot = moveX * nx + moveZ * nz;
              if (dot < 0) {
                moveX -= nx * (dot - 0.15);
                moveZ -= nz * (dot - 0.15);
                const mLen = Math.hypot(moveX, moveZ) || 1;
                moveX /= mLen;
                moveZ /= mLen;
                stepX = moveX * spd * dt;
                stepZ = moveZ * spd * dt;
              }
            }
          }
        }
        zPos.x += stepX;
        zPos.z += stepZ;
        // Pre-step zombie elevation before horizontal collision so Specters climb smoothly onto rooftops without snagging
        if (z.leapDur <= 0 && hasWalkableSurfaces && stepX * stepX + stepZ * stepZ > 0.0004) {
          const preZGroundY = this.world.getGroundHeight(this.mapStage, zPos.x, zPos.z, zPos.y, 1.05);
          if (preZGroundY > zPos.y) zPos.y = preZGroundY;
        }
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
              this.sfx.playDoor('breach');
              this.addCameraShake(0.18);
              this.showToast(`${hitDoor.name} Door Breached!`);
            }
          }
        }

        // Barricade bashing (clone of door bash): zombies break through placed barricades.
        if (!bashingDoor && this.lastTouchedBarricade && this.lastTouchedBarricade.hp > 0) {
          bashingDoor = true;
          z.stuckTimer = 0;
          z.flankTimer = 0;
          z.attackCd -= dt;
          if (z.attackCd <= 0) {
            z.attackCd = 0.85;
            z.attackAnim = 1.0;
            this.damageBarricade(this.lastTouchedBarricade, z.damage * 1.4);
          }
        }

        // Stuck detection -> route strictly via doorway if on opposite house side, else short corner flank
        if (!bashingDoor) {
          z.stuckTimer += dt;
          if (z.stuckTimer >= 0.65) {
            if (zPos.distanceToSquared(z.lastPos) < 0.055) {
              const exitHouse = differentHouseSide ? (zombieHouse ?? targetHouse) : null;
              if (exitHouse && this.computeHouseDoorWayVector(exitHouse, zPos.x, zPos.z, targetX, targetZ, zombieHouse !== null, this.flowScratch)) {
                z.flankDir.set(this.flowScratch.x, this.flowScratch.z);
                z.flankTimer = 0.9;
              } else if (!differentHouseSide) {
                const sign = Math.random() < 0.5 ? 1 : -1;
                z.flankDir.set(-moveZ * sign, moveX * sign);
                z.flankTimer = 0.55;
              }
            }
            z.lastPos.copy(zPos);
            z.stuckTimer = 0;
          }
        }
      }

      // Smoothly face movement direction when pathing around houses or climbing ramps, or face player directly in sight
      const desiredYaw = rampWp || (usingFlowField && !hasLOS) ? Math.atan2(moveX, moveZ) : Math.atan2(dx, dz);
      let yawDiff = desiredYaw - z.rig.group.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      z.rig.group.rotation.y += yawDiff * Math.min(1, dt * 11);

      // Articulated horror undead animations with distance-based LOD beyond 22m
      z.walkPhase += dt * spd * (z.typeKey === 'sprinter' || z.typeKey === 'leaper' ? 2.65 : 2.15);
      if (z.screamTimer && z.screamTimer > 0) {
        z.screamTimer = Math.max(0, z.screamTimer - dt);
      }
      const shouldUpdatePose = zombiePoseDue({
        id: z.id, simTick: this.simTick, camDistSq, isBoss: z.isBoss,
        visible: z.rig.group.visible, attackAnim: z.attackAnim,
        flinchTimer: z.flinchTimer, screamTimer: z.screamTimer ?? 0,
      });
      if (shouldUpdatePose) {
        computeZombieHorrorPose(z.typeKey, z.walkPhase, z.attackAnim, z.flinchTimer, z.id, z.isBoss, this.zombiePoseScratch);
        if (z.screamTimer && z.screamTimer > 0) {
          const sc = Math.sin(Math.min(1, z.screamTimer / 1.15) * Math.PI);
          this.zombiePoseScratch.headPitch -= sc * 0.44;
          this.zombiePoseScratch.headYaw += Math.sin(z.screamTimer * 44) * sc * 0.16;
          this.zombiePoseScratch.jawAngle += sc * 0.62;
          this.zombiePoseScratch.leftArmPitch -= sc * 0.42;
          this.zombiePoseScratch.rightArmPitch -= sc * 0.42;
        }
        this.applyZombiePoseToRig(z.rig, this.zombiePoseScratch);
      }

      if (z.rig.glowSacs.length > 0 && (camDistSq <= 900 || z.isBoss)) {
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

      // Melee attack (requires true 3D ground & body vertical reach + unobstructed 3D LOS so downstairs zombies can NEVER hit upstairs/flying players)
      z.attackCd -= dt;
      const meleeRange = 1.95 * ZOMBIE_TYPES[z.typeKey].scale;
      const maxMeleeDy = z.isBoss ? 1.8 : 1.35;
      if (
        !targetingActiveTrap &&
        dist <= meleeRange &&
        dyTarget <= maxMeleeDy &&
        dyGround <= maxMeleeDy + 0.35 &&
        hasLOS &&
        !blockedByBarricade &&
        z.attackCd <= 0
      ) {
        z.attackCd = z.enraged ? 0.75 : 1.05;
        z.attackAnim = 1.0;
        if (targetingHealingTurret) this.damageHealingTurret(targetingHealingTurret, z.damage);
        else if (targetingNpc) this.damageNpc(z.damage);
        else if (targetRemoteId) this.net.send({ type: 'player:damage', targetId: targetRemoteId, dmg: z.damage, sx: zPos.x, sz: zPos.z });
        else this.damagePlayer(z.damage, zPos.x, zPos.z);
      }

      // Special zombie & boss abilities
      z.abilityCd -= dt;
      if (!targetingActiveTrap && z.abilityCd <= 0) {
        if (
          z.typeKey === 'spitter' &&
          dist < 24 &&
          dyGround <= 2.2 &&
          hasLOS &&
          this.hasLineOfSight(zPos, targetVec, 0.18, true)
        ) {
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
        } else if (z.typeKey === 'leaper' && dist > 4.5 && dist < 13 && dyTarget <= 1.8 && dyGround <= 1.8 && hasLOS) {
          z.abilityCd = 4.2;
          z.knockVel.set((dx / dist) * 16, 0, (dz / dist) * 16);
          z.leapTime = 0;
          z.leapDur = 0.55;
        } else if (z.isBoss) {
          z.abilityCd = z.enraged ? 4.2 : 6.0;
          const phase = z.abilityIdx++ % 3;
          if (phase === 0) {
            // Shockwave Slam with jump-slam animation + bright ground ring at boss's elevation (strict vertical ground-wave check <= 2.0m)
            z.leapTime = 0;
            z.leapDur = 0.42;
            z.attackAnim = 1.0;
            const slamY = zPos.y + 0.2;
            const ring = new THREE.Mesh(
              this.bossRingGeo,
              new THREE.MeshBasicMaterial({ color: ZOMBIE_TYPES[z.typeKey].eyeColor, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.set(zPos.x, slamY, zPos.z);
            this.scene.add(ring);
            this.fxList.push({ mesh: ring, life: 0.55, maxLife: 0.55, grow: 9.5, fade: true, easeOut: true });
            const pDy = Math.abs(pPos.y - zPos.y);
            const pDyGround = Math.abs(pPos.y - zGroundY);
            const pHorizDist = Math.hypot(pPos.x - zPos.x, pPos.z - zPos.z);
            if (pHorizDist < 12 && pDy <= 3.5) this.addCameraShake(0.32);
            if (!this.localDowned && pDy <= 2.0 && pDyGround <= 2.0 && pHorizDist < 8.5 && this.hasLineOfSight(zPos, pPos, 0, true)) {
              this.damagePlayer(z.damage * 0.9, zPos.x, zPos.z);
            }
            if (this.isCoopHost()) {
              this.net.send({
                type: 'combat:shoot_fx',
                fx: {
                  kind: 'shockwave',
                  start: [zPos.x, slamY, zPos.z],
                  end: [zPos.x, slamY, zPos.z],
                  color: ZOMBIE_TYPES[z.typeKey].eyeColor,
                  radius: 9.5,
                },
              });
              for (const rp of this.remotePlayers.values()) {
                const rpPos = rp.rig.group.position;
                const rpDy = Math.abs(rpPos.y - zPos.y);
                const rpDyGround = Math.abs(rpPos.y - zGroundY);
                const rpHoriz = Math.hypot(rpPos.x - zPos.x, rpPos.z - zPos.z);
                if (!rp.state.downed && rpDy <= 2.0 && rpDyGround <= 2.0 && rpHoriz < 8.5 && this.hasLineOfSight(zPos, rpPos, 0, true)) {
                  this.net.send({ type: 'player:damage', targetId: rp.id, dmg: Math.round(z.damage * 0.9), sx: zPos.x, sz: zPos.z });
                }
              }
            }
          } else if (phase === 1 && hasLOS && this.hasLineOfSight(zPos, targetVec, 0.18, true)) {
            // Triple projectile barrage (only when unobstructed 3D shot exists)
            z.attackAnim = 0.9;
            for (let k = -1; k <= 1; k++) {
              this.tmpV6.set(targetVec.x + k * 2.2, targetVec.y, targetVec.z + k * 1.4);
              this.launchAcidOrb(zPos, this.tmpV6, z.damage * 0.75);
            }
          } else {
            // Boss lunge or Necromancer summon
            if (z.typeKey === 'boss_necromancer' && this.zombies.length < (this.isMobile ? 32 : this.pcMaxActive ? 56 : 40)) {
              z.attackAnim = 1.0;
              this.spawnZombie('sprinter');
              this.spawnZombie('shambler');
            } else if (hasLOS && dyTarget <= 2.0 && dyGround <= 2.0) {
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
    // Animate floor blood pool seep-out spread
    for (let i = 0; i < this.bloodPools.length; i++) {
      const bp = this.bloodPools[i];
      if (!bp.mesh.visible) continue;
      if (bp.age < 0.34) {
        bp.age = Math.min(0.34, bp.age + dt);
        const t = bp.age / 0.34;
        const ease = 1 - (1 - t) * (1 - t);
        bp.mesh.scale.setScalar(bp.targetScale * (0.35 + 0.65 * ease));
      }
    }

    // Update grounded articulated zombie ragdoll / death collapses (runs on both Host and Co-op Clients)
    for (let i = this.dyingZombies.length - 1; i >= 0; i--) {
      const dz = this.dyingZombies[i];
      dz.life -= dt;
      const progress = 1 - Math.max(0, dz.life / dz.maxLife);
      dz.vel.y -= (this.isLowGravityActive() ? 6.5 : 18) * dt;
      dz.group.position.addScaledVector(dz.vel, dt);
      const groundY = this.world.getGroundHeight(this.mapStage, dz.group.position.x, dz.group.position.z, dz.group.position.y + 0.55, 0.95);
      const floorClamp = groundY + 0.09;
      if (dz.group.position.y < floorClamp) {
        dz.group.position.y = floorClamp;
        dz.vel.y = 0;
        dz.vel.x *= 0.8;
        dz.vel.z *= 0.8;
      }
      const targetFall = Math.PI * 0.49 * Math.min(1, progress * 2.4);
      dz.group.rotation.x = THREE.MathUtils.lerp(dz.group.rotation.x, -targetFall, Math.min(1, dt * 13));
      dz.group.rotation.z = THREE.MathUtils.lerp(dz.group.rotation.z, dz.fallDirZ * targetFall * 0.5, Math.min(1, dt * 11));
      dz.group.rotation.y += dz.spinY * dt * (1 - progress);

      if (dz.rig) {
        // Ragdoll limb sprawl & jaw slack on impact
        if (dz.rig.jawMesh) dz.rig.jawMesh.rotation.x = THREE.MathUtils.lerp(dz.rig.jawMesh.rotation.x, 0.72, Math.min(1, dt * 10));
        dz.rig.leftArm.rotation.x = THREE.MathUtils.lerp(dz.rig.leftArm.rotation.x, -0.35, Math.min(1, dt * 9));
        dz.rig.rightArm.rotation.x = THREE.MathUtils.lerp(dz.rig.rightArm.rotation.x, -0.25, Math.min(1, dt * 9));
        dz.rig.leftArm.rotation.z = THREE.MathUtils.lerp(dz.rig.leftArm.rotation.z, -0.58 * dz.fallDirX, Math.min(1, dt * 9));
        dz.rig.rightArm.rotation.z = THREE.MathUtils.lerp(dz.rig.rightArm.rotation.z, 0.58 * dz.fallDirX, Math.min(1, dt * 9));
        if (dz.rig.leftShin) dz.rig.leftShin.rotation.x = THREE.MathUtils.lerp(dz.rig.leftShin.rotation.x, 0.55, Math.min(1, dt * 9));
        if (dz.rig.rightShin) dz.rig.rightShin.rotation.x = THREE.MathUtils.lerp(dz.rig.rightShin.rotation.x, 0.35, Math.min(1, dt * 9));
      }

      if (progress > 0.78) {
        const sinkT = (progress - 0.78) / 0.22;
        dz.group.position.y -= dt * 0.55 * sinkT;
        const shrink = Math.max(0.05, 1 - sinkT);
        dz.group.scale.multiplyScalar(Math.pow(shrink, dt * 7));
      }

      if (dz.life <= 0) {
        this.scene.remove(dz.group);
        if (dz.rig) this.releaseZombieRig(dz.rig);
        else disposeObjectSafe(dz.group);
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
        this.triggerExplosion(m.pos, 9.5, dmg, 0xf97316, false, true, true, false, rewardTargetId, 'c4');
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
      // Fast-path: reuse locked alive target if still in range with LOS; full scan every 3 frames or when target drops
      const rescanAll = (this.simTick + ti) % 3 === 0 || t.cachedTargetId === undefined;
      if (!rescanAll && t.cachedTargetId !== undefined) {
        for (let zi = 0; zi < this.zombies.length; zi++) {
          const z = this.zombies[zi];
          if (z.id === t.cachedTargetId && z.hp > 0) {
            const dSq = z.rig.group.position.distanceToSquared(t.pos);
            if (dSq < 676 && this.hasLineOfSight(t.pos, z.rig.group.position)) {
              bestZ = z;
              bestDSq = dSq;
            }
            break;
          }
        }
      }
      if (!bestZ) {
        for (let zi = 0; zi < this.zombies.length; zi++) {
          const z = this.zombies[zi];
          if (z.hp <= 0) continue;
          const dSq = z.rig.group.position.distanceToSquared(t.pos);
          if (dSq < bestDSq && this.hasLineOfSight(t.pos, z.rig.group.position)) {
            bestDSq = dSq;
            bestZ = z;
          }
        }
        t.cachedTargetId = bestZ ? bestZ.id : undefined;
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
          this.spawnBeam(start, end, PROJECTILE_SIM_VFX.turretBeamHex, 0.024, 0.06);
          this.spawnBeam(start, end, PROJECTILE_SIM_VFX.turretCoreHex, 0.01, 0.042);
          if (this.isCoopHost()) {
            this.net.send({
              type: 'combat:shoot_fx',
              fx: {
                kind: 'turret',
                turretId: t.id,
                start: [start.x, start.y, start.z],
                end: [end.x, end.y, end.z],
                color: PROJECTILE_SIM_VFX.turretBeamHex,
              },
            });
          }
          const rewardTargetId =
            t.ownerId && t.ownerId !== 'local' && t.ownerId !== this.coopState.selfId ? t.ownerId : undefined;
          this.damageZombie(bestZ, 38 + this.wave * 5, false, false, end, false, true, rewardTargetId);
        }
      }
    }

    // Healing Turrets (3D green healing bubble, rapid health restoration, billboard HP bar)
    const camPos = this.camera.getWorldPosition(this.tmpV3);
    const pPos = this.playerPivot.position;
    for (let hi = 0; hi < this.healingTurrets.length; hi++) {
      const ht = this.healingTurrets[hi];
      if (ht.mapStage !== this.mapStage) {
        ht.rig.group.visible = false;
        continue;
      }
      ht.rig.group.visible = true;
      ht.rig.hpBarGroup.lookAt(camPos);

      if (ht.hp <= 0 || ht.disabled) {
        ht.rig.healingBubble.visible = false;
        ht.rig.bubbleRing.visible = false;
        if (ht.rig.light) ht.rig.light.visible = false;
        continue;
      }

      // Active healing turret: lively pulse on 3D green bubble & rotation
      ht.animTime = (ht.animTime || 0) + dt;
      const pulse = 1 + Math.sin(ht.animTime * 3.4) * 0.032;
      ht.rig.healingBubble.scale.setScalar(pulse);
      ht.rig.healingBubble.visible = true;
      ht.rig.bubbleRing.visible = true;
      ht.rig.bubbleRing.rotation.z += dt * 0.9;
      if (ht.rig.light) ht.rig.light.visible = true;

      // Rapid healing bubble radius: 5.5 meters
      const bubbleRadius = 5.5;
      const distToPlayer = pPos.distanceTo(ht.pos);
      if (distToPlayer <= bubbleRadius && !this.localDowned) {
        if (this.hp < this.maxHp) {
          const healPerSec = Math.max(40, this.maxHp * 0.30);
          const healAmount = healPerSec * dt;
          this.hp = Math.min(this.maxHp, this.hp + healAmount);
          ht.healFxAccum = (ht.healFxAccum || 0) + dt;
          if (ht.healFxAccum >= 0.16) {
            ht.healFxAccum = 0;
            this.spawnParticles(this.tmpV6.set(pPos.x, pPos.y + 0.9, pPos.z), 0x10b981, 3);
          }
        }
      }

      // Heal AI Squad Mate if inside bubble
      if (this.npc.unlocked && !this.npc.downed && this.npc.hp < this.npc.maxHp) {
        const distToNpc = this.npcRig.group.position.distanceTo(ht.pos);
        if (distToNpc <= bubbleRadius) {
          const npcHealPerSec = Math.max(40, this.npc.maxHp * 0.30);
          this.npc.hp = Math.min(this.npc.maxHp, this.npc.hp + npcHealPerSec * dt);
        }
      }

      // Heal remote teammates if inside bubble (Co-op Host)
      if (this.isCoopHost()) {
        for (const rp of this.remotePlayers.values()) {
          if (!rp.state.downed && rp.state.hp > 0 && rp.state.hp < rp.state.maxHp) {
            const distToRemote = rp.rig.group.position.distanceTo(ht.pos);
            if (distToRemote <= bubbleRadius) {
              const mateHealPerSec = Math.max(40, rp.state.maxHp * 0.30);
              rp.state.hp = Math.min(rp.state.maxHp, rp.state.hp + mateHealPerSec * dt);
            }
          }
        }
      }
    }

    // Prune stale Healing Turret FlowField cache entries after turret removal/pickup
    if (this.healingTurretFlowFields.size > this.healingTurrets.length) {
      for (const id of this.healingTurretFlowFields.keys()) {
        let alive = false;
        for (let hi = 0; hi < this.healingTurrets.length; hi++) {
          if (this.healingTurrets[hi].id === id) {
            alive = true;
            break;
          }
        }
        if (!alive) this.healingTurretFlowFields.delete(id);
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

    // Follow player (climbing UP/DOWN ramps AND crossing elevated catwalks/skybridges cleanly) unless Hold Position is toggled
    let npcMoving = false;
    if (!this.npc.holdPosition) {
      const npcRampWp =
        Math.abs(pPos.y - nPos.y) > 1.15 || (nPos.y >= 1.15 && pPos.y >= 1.15)
          ? computeElevationRampWaypoint(
              this.world.walkableSurfaces[this.mapStage],
              nPos.x,
              nPos.z,
              nPos.y,
              pPos.x,
              pPos.z,
              pPos.y
            )
          : null;
      const distPSq = nPos.distanceToSquared(pPos);
      if (npcRampWp || distPSq > 17.64) {
        let dirX = 0;
        let dirZ = 0;
        if (
          npcRampWp &&
          !npcRampWp.climbing &&
          nPos.y < 1.8 &&
          pPos.y > nPos.y + 1.15 &&
          this.world.flowField.sample(nPos.x, nPos.z, this.flowScratch)
        ) {
          dirX = this.flowScratch.x;
          dirZ = this.flowScratch.z;
        } else {
          const goalX = npcRampWp ? npcRampWp.x : pPos.x;
          const goalZ = npcRampWp ? npcRampWp.z : pPos.z;
          const dx = goalX - nPos.x;
          const dz = goalZ - nPos.z;
          const distG = Math.hypot(dx, dz) || 0.001;
          dirX = dx / distG;
          dirZ = dz / distG;
        }
        nPos.x += dirX * 6.6 * dt;
        nPos.z += dirZ * 6.6 * dt;
        const preNGroundY = this.world.getGroundHeight(this.mapStage, nPos.x, nPos.z, nPos.y, 1.05);
        if (preNGroundY > nPos.y) nPos.y = preNGroundY;
        this.resolveCollision(nPos, 0.52);
        const nGroundY = this.world.getGroundHeight(this.mapStage, nPos.x, nPos.z, nPos.y, 1.05);
        nPos.y = nGroundY >= nPos.y ? nGroundY : Math.max(nGroundY, nPos.y - 16 * dt);
        this.npc.walkPhase += dt * 10;
        npcMoving = true;
      }
    }

    const st = this.getNpcWeaponStats(this.npc.equippedId);
    const npcRecoil = this.npc.flashTimer > 0 ? Math.min(1, this.npc.flashTimer * 12) : 0;
    const npcRelProg =
      this.npc.isReloading && this.npc.reloadTotal > 0 ? 1 - this.npc.reloadTimer / this.npc.reloadTotal : undefined;
    computeSurvivorRigPose({
      walkPhase: this.npc.walkPhase,
      isMoving: npcMoving,
      isSprinting: false,
      isReloading: this.npc.isReloading,
      reloadProgress: npcRelProg,
      downed: false,
      aimPitch: 0,
      elapsed: performance.now() * 0.001,
      recoilImpulse: npcRecoil,
      out: this.survivorPoseScratch,
    });
    this.applySurvivorRigPose(this.npcRig, this.survivorPoseScratch, dt);

    if (this.npc.isReloading) {
      this.npc.reloadTimer -= dt;
      if (this.npc.reloadTimer <= 0) {
        this.npc.isReloading = false;
        this.npc.reloadTimer = 0;
        this.npc.magAmmo[this.npc.equippedId] = st.magSize;
      }
      return;
    }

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
      if (st.isChickenGun) {
        const dir = this.tmpV8.copy(end).sub(start).normalize();
        const mesh = this.createChickenProjectileMesh(0.95);
        mesh.position.copy(start);
        mesh.quaternion.setFromUnitVectors(this.tmpUnitFwd, dir);
        this.scene.add(mesh);
        const lobVel = dir.clone().multiplyScalar(26);
        lobVel.y += 2.0;
        this.projectiles.push({
          kind: 'npc_chicken',
          mesh,
          vel: lobVel,
          damage: st.dmg,
          radius: 4.8,
          life: 3.2,
          isPlayer: false,
        });
      } else if (st.isVineBoom) {
        this.spawnVineBoomVisualsOnly(start, end, 4.5);
        const dir = this.tmpV8.copy(end).sub(start).normalize();
        bestZ.knockVel.set(dir.x * 15, 0, dir.z * 15);
        this.damageZombie(bestZ, st.dmg, false, false, end, false, false);
      } else if (st.isJupiterGun) {
        const dir = this.tmpV8.copy(end).sub(start).normalize();
        const mesh = this.createJupiterProjectileMesh(0.95);
        mesh.position.copy(start);
        mesh.quaternion.setFromUnitVectors(this.tmpUnitFwd, dir);
        this.scene.add(mesh);
        this.projectiles.push({
          kind: 'npc_jupiter',
          mesh,
          vel: dir.clone().multiplyScalar(23),
          damage: st.dmg,
          radius: 6.5,
          life: 3.6,
          isPlayer: false,
        });
      } else if (st.isPoopGun) {
        const dir = this.tmpV8.copy(end).sub(start).normalize();
        const mesh = this.createPoopProjectileMesh(0.92);
        mesh.position.copy(start);
        mesh.quaternion.setFromUnitVectors(this.tmpUnitFwd, dir);
        this.scene.add(mesh);
        const lobVel = dir.clone().multiplyScalar(25);
        lobVel.y += 2.2;
        this.projectiles.push({
          kind: 'npc_poop',
          mesh,
          vel: lobVel,
          damage: st.dmg,
          radius: 4.8,
          life: 3.2,
          isPlayer: false,
        });
      } else if (st.isLauncher) {
        const dir = this.tmpV8.copy(end).sub(start).normalize();
        const mesh = this.createVectorRocketMesh(0.85);
        mesh.position.copy(start);
        mesh.quaternion.setFromUnitVectors(this.tmpUnitFwd, dir);
        this.scene.add(mesh);
        this.projectiles.push({
          kind: 'npc_rocket',
          mesh,
          vel: dir.clone().multiplyScalar(28),
          damage: st.dmg,
          radius: 6.0,
          life: 3,
          isPlayer: false,
        });
      } else if (st.isRailgun) {
        this.spawnRailgunBlastVfx(start, end, 0.42, 4.2);
        this.triggerExplosion(end, 4.2, st.dmg, RAILGUN_SIM_VFX.blastHex, false, true, false, true);
      } else {
        this.spawnBeam(start, end, PROJECTILE_SIM_VFX.npcBeamHex, 0.022, 0.065);
        this.spawnBeam(start, end, PROJECTILE_SIM_VFX.npcCoreHex, 0.009, 0.045);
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
      if (p.kind === 'grenade') {
        p.vel.y -= (this.isLowGravityActive() ? 7.2 : 18) * dt;
        p.mesh.rotation.x += dt * 7.5;
        p.mesh.rotation.y += dt * 5.2;
      } else if (p.kind === 'poop' || p.kind === 'npc_poop') {
        p.vel.y -= (this.isLowGravityActive() ? 5.2 : 13.5) * dt;
        p.mesh.rotation.x += dt * 8.5;
        p.mesh.rotation.z += dt * 6.2;
        if (this.fxList.length < 110 && Math.random() < 0.72) {
          this.spawnParticles(
            p.mesh.position,
            Math.random() < 0.55 ? POOP_GUN_VFX.stinkGreenHex : POOP_GUN_VFX.swirlBaseHex,
            1
          );
        }
      } else if (p.kind === 'chicken' || p.kind === 'npc_chicken') {
        p.vel.y -= (this.isLowGravityActive() ? 4.8 : 11.8) * dt;
        p.mesh.rotation.x += dt * 11.5;
        p.mesh.rotation.z += dt * 9.0;
        if (this.fxList.length < 110 && Math.random() < 0.65) {
          this.spawnParticles(
            p.mesh.position,
            Math.random() < 0.6 ? MEME_WEAPONS_VFX.chickenYellowHex : MEME_WEAPONS_VFX.chickenFeatherHex,
            1
          );
        }
      } else if (p.kind === 'jupiter' || p.kind === 'npc_jupiter') {
        p.vel.y -= (this.isLowGravityActive() ? 1.4 : 3.2) * dt;
        p.mesh.rotation.y += dt * 6.8;
        p.mesh.rotation.z += dt * 1.9;
        if (this.fxList.length < 110 && Math.random() < 0.78) {
          this.spawnParticles(
            p.mesh.position,
            Math.random() < 0.5 ? MEME_WEAPONS_VFX.jupiterRingHex : MEME_WEAPONS_VFX.jupiterRedSpotHex,
            1
          );
        }
      } else if ((p.kind === 'rocket' || p.kind === 'npc_rocket') && this.fxList.length < 110 && Math.random() < 0.65) {
        this.spawnParticles(p.mesh.position, Math.random() < 0.4 ? PROJECTILE_SIM_VFX.rocketCoreHex : PROJECTILE_SIM_VFX.rocketWireHex, 1);
      }
      const prevX = p.mesh.position.x;
      const prevY = p.mesh.position.y;
      const prevZ = p.mesh.position.z;
      p.mesh.position.addScaledVector(p.vel, dt);

      const mPos = p.mesh.position;
      const projGroundY = this.world.getGroundHeight(this.mapStage, mPos.x, mPos.z, mPos.y, 0.45);
      let hit = p.life <= 0 || mPos.y <= projGroundY + 0.15;
      if (
        !hit &&
        this.segmentHitsObstacle3D(
          prevX,
          prevY,
          prevZ,
          mPos.x,
          mPos.y,
          mPos.z,
          p.kind === 'acid' ? 0.18 : 0.1,
          p.kind === 'acid'
        )
      ) {
        if (p.kind === 'grenade') {
          p.mesh.position.set(prevX, prevY, prevZ);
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
      } else if (
        !hit &&
        (p.kind === 'rocket' ||
          p.kind === 'npc_rocket' ||
          p.kind === 'poop' ||
          p.kind === 'npc_poop' ||
          p.kind === 'chicken' ||
          p.kind === 'npc_chicken' ||
          p.kind === 'jupiter' ||
          p.kind === 'npc_jupiter')
      ) {
        for (let zi = 0; zi < this.zombies.length; zi++) {
          const z = this.zombies[zi];
          if (z.hp <= 0) continue;
          const s = ZOMBIE_TYPES[z.typeKey].scale;
          const hitR = 1.35 * s;
          const zp = z.rig.group.position;
          const dx = zp.x - mPos.x;
          const dy = zp.y + 1.0 * s - mPos.y;
          const dz = zp.z - mPos.z;
          if (dx * dx + dy * dy + dz * dz < hitR * hitR) {
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        if (p.kind === 'chicken' || p.kind === 'npc_chicken') {
          if (this.isCoopClient() && p.isPlayer) {
            this.triggerChickenBlastVisualsOnly(mPos, p.radius);
            this.applyClientExplosionHitVisuals(mPos, p.radius);
            this.net.send({
              type: 'combat:shoot_fx',
              fx: {
                kind: 'chicken',
                start: [mPos.x, mPos.y, mPos.z],
                end: [mPos.x, mPos.y, mPos.z],
                color: MEME_WEAPONS_VFX.chickenYellowHex,
                radius: p.radius,
              },
            });
            this.net.send({
              type: 'combat:explosion_req',
              pos: [mPos.x, mPos.y, mPos.z],
              radius: p.radius,
              maxDamage: Math.round(p.damage),
              colorHex: MEME_WEAPONS_VFX.chickenYellowHex,
            });
          } else {
            this.triggerChickenBlast(mPos, p.radius, p.damage, p.isPlayer);
            if (this.isCoopHost()) {
              this.net.send({
                type: 'combat:shoot_fx',
                fx: {
                  kind: 'chicken',
                  start: [mPos.x, mPos.y, mPos.z],
                  end: [mPos.x, mPos.y, mPos.z],
                  color: MEME_WEAPONS_VFX.chickenYellowHex,
                  radius: p.radius,
                },
              });
            }
          }
        } else if (p.kind === 'jupiter' || p.kind === 'npc_jupiter') {
          if (this.isCoopClient() && p.isPlayer) {
            this.triggerJupiterIncidentVisualsOnly(mPos, p.radius);
            this.applyClientExplosionHitVisuals(mPos, p.radius);
            this.net.send({
              type: 'combat:shoot_fx',
              fx: {
                kind: 'jupiter',
                start: [mPos.x, mPos.y, mPos.z],
                end: [mPos.x, mPos.y, mPos.z],
                color: MEME_WEAPONS_VFX.jupiterRedSpotHex,
                radius: p.radius,
              },
            });
            this.net.send({
              type: 'combat:explosion_req',
              pos: [mPos.x, mPos.y, mPos.z],
              radius: p.radius,
              maxDamage: Math.round(p.damage),
              colorHex: MEME_WEAPONS_VFX.jupiterRedSpotHex,
            });
          } else {
            this.triggerJupiterIncident(mPos, p.radius, p.damage, p.isPlayer);
            if (this.isCoopHost()) {
              this.net.send({
                type: 'combat:shoot_fx',
                fx: {
                  kind: 'jupiter',
                  start: [mPos.x, mPos.y, mPos.z],
                  end: [mPos.x, mPos.y, mPos.z],
                  color: MEME_WEAPONS_VFX.jupiterRedSpotHex,
                  radius: p.radius,
                },
              });
            }
          }
        } else if (p.kind === 'poop' || p.kind === 'npc_poop') {
          if (this.isCoopClient() && p.isPlayer) {
            this.triggerPoopSplatVisualsOnly(mPos, p.radius);
            this.applyClientExplosionHitVisuals(mPos, p.radius);
            this.net.send({
              type: 'combat:shoot_fx',
              fx: {
                kind: 'poop',
                start: [mPos.x, mPos.y, mPos.z],
                end: [mPos.x, mPos.y, mPos.z],
                color: POOP_GUN_VFX.stinkGreenHex,
                radius: p.radius,
              },
            });
            this.net.send({
              type: 'combat:explosion_req',
              pos: [mPos.x, mPos.y, mPos.z],
              radius: p.radius,
              maxDamage: Math.round(p.damage),
              colorHex: POOP_GUN_VFX.stinkGreenHex,
            });
          } else {
            this.triggerPoopSplat(mPos, p.radius, p.damage, p.isPlayer);
            if (this.isCoopHost()) {
              this.net.send({
                type: 'combat:shoot_fx',
                fx: {
                  kind: 'poop',
                  start: [mPos.x, mPos.y, mPos.z],
                  end: [mPos.x, mPos.y, mPos.z],
                  color: POOP_GUN_VFX.stinkGreenHex,
                  radius: p.radius,
                },
              });
            }
          }
        } else if (p.kind === 'rocket' || p.kind === 'grenade' || p.kind === 'npc_rocket') {
          const blastHex = p.kind === 'grenade' ? PROJECTILE_SIM_VFX.grenadeBlastHex : PROJECTILE_SIM_VFX.rocketBlastHex;
          if (this.isCoopClient() && p.isPlayer) {
            this.triggerExplosionVisualsOnly(mPos, p.radius, blastHex);
            this.applyClientExplosionHitVisuals(mPos, p.radius);
            this.net.send({
              type: 'combat:shoot_fx',
              fx: {
                kind: p.kind === 'grenade' ? 'grenade' : 'rpg',
                start: [mPos.x, mPos.y, mPos.z],
                end: [mPos.x, mPos.y, mPos.z],
                color: blastHex,
                radius: p.radius,
              },
            });
            this.net.send({
              type: 'combat:explosion_req',
              pos: [mPos.x, mPos.y, mPos.z],
              radius: p.radius,
              maxDamage: Math.round(p.damage),
              colorHex: blastHex,
            });
          } else {
            this.triggerExplosion(
              mPos,
              p.radius,
              p.damage,
              blastHex,
              p.isPlayer,
              true,
              false,
              false,
              undefined,
              p.kind === 'grenade' ? 'frag' : 'rpg'
            );
            if (this.isCoopHost()) {
              this.net.send({
                type: 'combat:shoot_fx',
                fx: {
                  kind: p.kind === 'grenade' ? 'grenade' : 'rpg',
                  start: [mPos.x, mPos.y, mPos.z],
                  end: [mPos.x, mPos.y, mPos.z],
                  color: blastHex,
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
      if (pk.type !== 'loot') {
        pk.mesh.rotation.y += dt * 2.2;
        pk.mesh.position.y = 0.55 + Math.sin(elapsed * 4 + i) * 0.12;
      }

      if (!this.localDowned && pk.mesh.position.distanceToSquared(pPos) < 4.0) {
        if (this.isCoopClient()) {
          if (!pk.claimedCd || pk.claimedCd <= 0) {
            pk.claimedCd = 0.6;
            this.net.send({ type: 'pickup:claim', pickupId: pk.id });
          }
          continue;
        }
        if (pk.type === 'loot' && !this.isCoopClient()) this.teamPoints += LOOT_TEAM_POINTS;
        this.applyGrantedPickup(pk.type);
        if (this.isCoopHost() && pk.type !== 'medkit' && pk.type !== 'loot') {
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

      if (fx.beamShrink && fx.baseScaleX !== undefined && fx.baseScaleZ !== undefined) {
        const w = Math.max(0.08, ratio);
        fx.mesh.scale.x = fx.baseScaleX * w;
        fx.mesh.scale.z = fx.baseScaleZ * w;
      } else if (fx.grow) {
        const s = 1 + curveT * fx.grow;
        fx.mesh.scale.setScalar(s);
      } else if (fx.shrink) {
        fx.mesh.scale.setScalar(Math.max(0.05, ratio));
      }
      if (fx.fade) {
        if (!fx.fadeMats) {
          const mats: THREE.Material[] = [];
          fx.mesh.traverse((child) => {
            const drawable = child as THREE.Mesh | THREE.LineSegments;
            if ((drawable as THREE.Mesh).isMesh || (drawable as THREE.LineSegments).isLineSegments) {
              const mat = drawable.material as THREE.Material;
              if (mat && !this.sharedEngineMats.has(mat) && 'opacity' in mat) {
                mats.push(mat);
              }
            }
          });
          fx.fadeMats = mats;
        }
        const op = ratio * 0.92;
        for (let m = 0; m < fx.fadeMats.length; m++) {
          (fx.fadeMats[m] as THREE.MeshBasicMaterial).opacity = op;
        }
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
        if (fx.gravity) fx.vel.y -= fx.gravity * (this.isLowGravityActive() ? 0.42 : 1) * dt;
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

    // Update single-draw-call InstancedMesh particle pool (zero allocations, dense swap-remove)
    if (this.pActiveCount > 0) {
      const grav = 14 * (this.isLowGravityActive() ? 0.42 : 1);
      let colorDirty = false;
      for (let i = this.pActiveCount - 1; i >= 0; i--) {
        const life = this.pLife[i] - dt;
        if (life <= 0) {
          const last = this.pActiveCount - 1;
          if (i !== last) {
            this.pLife[i] = this.pLife[last];
            this.pPosX[i] = this.pPosX[last];
            this.pPosY[i] = this.pPosY[last];
            this.pPosZ[i] = this.pPosZ[last];
            this.pVelX[i] = this.pVelX[last];
            this.pVelY[i] = this.pVelY[last];
            this.pVelZ[i] = this.pVelZ[last];
            this.pRotX[i] = this.pRotX[last];
            this.pRotY[i] = this.pRotY[last];
            this.pRotZ[i] = this.pRotZ[last];
            this.pColorHex[i] = this.pColorHex[last];
            this.particleMesh.setColorAt(i, this.pCol.setHex(this.pColorHex[i]));
            colorDirty = true;
          }
          this.pActiveCount = last;
          continue;
        }
        this.pLife[i] = life;
        this.pVelY[i] -= grav * dt;
        let py = this.pPosY[i] + this.pVelY[i] * dt;
        let vx = this.pVelX[i];
        let vy = this.pVelY[i];
        let vz = this.pVelZ[i];
        if (py < 0.04) {
          py = 0.04;
          vy *= -0.35;
          vx *= 0.65;
          vz *= 0.65;
          this.pVelX[i] = vx;
          this.pVelY[i] = vy;
          this.pVelZ[i] = vz;
        }
        const px = this.pPosX[i] + vx * dt;
        const pz = this.pPosZ[i] + vz * dt;
        this.pPosX[i] = px;
        this.pPosY[i] = py;
        this.pPosZ[i] = pz;
        const rx = this.pRotX[i] + 8 * dt;
        const ry = this.pRotY[i] + 10 * dt;
        const rz = this.pRotZ[i] + 6 * dt;
        this.pRotX[i] = rx;
        this.pRotY[i] = ry;
        this.pRotZ[i] = rz;
        this.pEuler.set(rx, ry, rz);
        this.pQuat.setFromEuler(this.pEuler);
        this.pPosV.set(px, py, pz);
        this.pMat4.compose(this.pPosV, this.pQuat, this.pScaleV);
        this.particleMesh.setMatrixAt(i, this.pMat4);
      }
      this.particleMesh.count = this.pActiveCount;
      this.particleMesh.visible = this.pActiveCount > 0;
      if (this.pActiveCount > 0) {
        this.particleMesh.instanceMatrix.needsUpdate = true;
        if (colorDirty && this.particleMesh.instanceColor) {
          this.particleMesh.instanceColor.needsUpdate = true;
        }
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

  private applyZombiePoseToRig(rig: ZombieRig, pose: ReturnType<typeof createEmptyZombiePose>): void {
    rig.leftLeg.rotation.x = pose.leftLegPitch;
    rig.rightLeg.rotation.x = pose.rightLegPitch;
    if (rig.leftShin) rig.leftShin.rotation.x = pose.leftShinPitch;
    if (rig.rightShin) rig.rightShin.rotation.x = pose.rightShinPitch;

    rig.leftArm.rotation.x = pose.leftArmPitch;
    rig.rightArm.rotation.x = pose.rightArmPitch;
    rig.leftArm.rotation.z = pose.leftArmRoll;
    rig.rightArm.rotation.z = pose.rightArmRoll;
    if (rig.leftForearm) rig.leftForearm.rotation.x = pose.leftForearmPitch;
    if (rig.rightForearm) rig.rightForearm.rotation.x = pose.rightForearmPitch;

    if (rig.torsoGroup) {
      rig.torsoGroup.rotation.x = pose.torsoPitch;
      rig.torsoGroup.rotation.y = pose.torsoYaw;
    }
    rig.group.rotation.x = pose.rootPitch;
    rig.group.rotation.z = pose.rootRoll;

    rig.headMesh.rotation.x = pose.headPitch;
    rig.headMesh.rotation.y = pose.headYaw;
    rig.headMesh.rotation.z = pose.headRoll;
    if (rig.jawMesh) rig.jawMesh.rotation.x = pose.jawAngle;
  }

  private applySurvivorRigPose(
    rig: SwatPlayerRig | SquadMateRig,
    pose: ReturnType<typeof createEmptySurvivorPose>,
    dt: number
  ): void {
    if ('upperBody' in rig && rig.upperBody) {
      rig.upperBody.rotation.x = THREE.MathUtils.damp(rig.upperBody.rotation.x, pose.upperPitch, 16, dt);
      rig.upperBody.rotation.y = THREE.MathUtils.damp(rig.upperBody.rotation.y, pose.upperYaw, 14, dt);
      rig.upperBody.position.y = THREE.MathUtils.damp(rig.upperBody.position.y, pose.upperY, 14, dt);
      rig.upperBody.rotation.z = THREE.MathUtils.damp(rig.upperBody.rotation.z, pose.upperRoll, 14, dt);
    }

    if ('headGroup' in rig && rig.headGroup) {
      rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, pose.headPitch, 14, dt);
      rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, pose.headYaw, 10, dt);
      rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, pose.headRoll, 12, dt);
    }

    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, pose.leftLegPitch, 14, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, pose.rightLegPitch, 14, dt);
    if (rig.leftKnee) rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, pose.leftKneePitch, 14, dt);
    if (rig.rightKnee) rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, pose.rightKneePitch, 14, dt);

    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, pose.leftArmPitch, 16, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, pose.rightArmPitch, 16, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, pose.leftArmRoll, 14, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, pose.rightArmRoll, 14, dt);
    if (rig.leftElbow) rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, pose.leftElbowPitch, 16, dt);
    if (rig.rightElbow) rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, pose.rightElbowPitch, 16, dt);

    rig.weaponAnchor.rotation.x = THREE.MathUtils.damp(rig.weaponAnchor.rotation.x, pose.weaponPitch, 18, dt);
    rig.weaponAnchor.rotation.y = THREE.MathUtils.damp(rig.weaponAnchor.rotation.y, pose.weaponYaw, 16, dt);
    rig.weaponAnchor.rotation.z = THREE.MathUtils.damp(rig.weaponAnchor.rotation.z, pose.weaponRoll, 16, dt);
    rig.weaponAnchor.position.z = THREE.MathUtils.damp(rig.weaponAnchor.position.z, 0.42 + pose.weaponOffsetZ, 18, dt);
  }

  private spawnBloodPool(x: number, y: number, z: number, scale = 1.25): void {
    if (!this.bloodPoolMat) {
      this.bloodPoolMat = new THREE.MeshStandardMaterial({
        map: getBloodPoolTexture(),
        color: 0xffffff,
        transparent: true,
        opacity: 0.94,
        roughness: 0.16,
        metalness: 0.14,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      this.sharedEngineMats.add(this.bloodPoolMat);
    }
    const groundY = this.world.getGroundHeight(this.mapStage, x, z, y + 0.5, 0.95);
    const targetScale = scale * (0.9 + Math.random() * 0.42);
    let slot: { mesh: THREE.Mesh; mapStage: MapStage; targetScale: number; age: number };
    if (this.bloodPools.length < DeadZoneEngine.MAX_BLOOD_POOLS) {
      const mesh = new THREE.Mesh(this.bloodPoolGeo, this.bloodPoolMat);
      mesh.rotation.x = -Math.PI / 2;
      this.scene.add(mesh);
      slot = { mesh, mapStage: this.mapStage, targetScale, age: 0 };
      this.bloodPools.push(slot);
    } else {
      slot = this.bloodPools[this.bloodPoolCursor % this.bloodPools.length];
      this.bloodPoolCursor = (this.bloodPoolCursor + 1) % this.bloodPools.length;
    }
    slot.mapStage = this.mapStage;
    slot.targetScale = targetScale;
    slot.age = 0;
    slot.mesh.position.set(x, groundY + 0.024, z);
    slot.mesh.rotation.z = Math.random() * Math.PI * 2;
    slot.mesh.scale.setScalar(targetScale * 0.35);
    slot.mesh.visible = true;
  }

  private spawnBloodBurst(pos: THREE.Vector3, count: number, isHeadshot = false): void {
    const firstBatch = Math.max(1, Math.ceil(count * 0.6));
    const secondBatch = count - firstBatch;
    this.spawnParticles(pos, selectBloodParticleHex(isHeadshot ? 1 : 0, isHeadshot), firstBatch);
    if (secondBatch > 0) {
      this.spawnParticles(pos, selectBloodParticleHex(2, isHeadshot), secondBatch);
    }
  }

  private spawnParticles(pos: THREE.Vector3, colorHex: number, count: number): void {
    const cap = DeadZoneEngine.MAX_PARTICLES;
    let spawned = false;
    this.pCol.setHex(colorHex);
    for (let i = 0; i < count && this.pActiveCount < cap; i++) {
      const slot = this.pActiveCount++;
      this.pLife[slot] = 0.44;
      this.pPosX[slot] = pos.x;
      this.pPosY[slot] = pos.y;
      this.pPosZ[slot] = pos.z;
      this.pVelX[slot] = (Math.random() - 0.5) * 6.5;
      this.pVelY[slot] = 2.2 + Math.random() * 4.5;
      this.pVelZ[slot] = (Math.random() - 0.5) * 6.5;
      this.pRotX[slot] = 0;
      this.pRotY[slot] = 0;
      this.pRotZ[slot] = 0;
      this.pColorHex[slot] = colorHex;
      this.pPosV.set(pos.x, pos.y, pos.z);
      this.pQuat.identity();
      this.pMat4.compose(this.pPosV, this.pQuat, this.pScaleV);
      this.particleMesh.setMatrixAt(slot, this.pMat4);
      this.particleMesh.setColorAt(slot, this.pCol);
      spawned = true;
    }
    if (spawned) {
      this.particleMesh.count = this.pActiveCount;
      this.particleMesh.visible = true;
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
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
    this.fxList.push({
      mesh,
      life,
      maxLife: life,
      beamShrink: true,
      baseScaleX: radius,
      baseScaleZ: radius,
    });
  }

  // =========================================================================
  // COLLISION, RAYCASTING & LINE OF SIGHT
  // =========================================================================
  private resolveCollision(pos: THREE.Vector3, radius: number): InteractiveDoor | null {
    const halfExtent = getMapHalfExtent(this.mapStage);
    pos.x = THREE.MathUtils.clamp(pos.x, -halfExtent, halfExtent);
    pos.z = THREE.MathUtils.clamp(pos.z, -halfExtent, halfExtent);
    let touchedDoor: InteractiveDoor | null = null;
    const grid = this.world.stageObstacleGrids[this.mapStage];
    const footY = pos.y + 0.78;
    const headY = pos.y + 1.72;
    const rSq = radius * radius;
    const queryPad = radius + 0.45;

    grid.queryAABB(pos.x - queryPad, pos.x + queryPad, pos.z - queryPad, pos.z + queryPad, (ob) => {
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) return;
      // Never snag feet against walkable rooftop/catwalk deck slabs when stepping off a ramp onto them
      if (ob.isDeckSlab && pos.y + 0.95 >= ob.minY) return;
      // 3D vertical overlap: skip obstacles completely below feet (walkable roofs/decks) or above head (skybridges)
      if (ob.maxY <= footY || ob.minY >= headY) return;

      const cx = pos.x < ob.minX ? ob.minX : pos.x > ob.maxX ? ob.maxX : pos.x;
      const cz = pos.z < ob.minZ ? ob.minZ : pos.z > ob.maxZ ? ob.maxZ : pos.z;
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < rSq) {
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
    });
    // Placeable barricades: oriented box push-out (2.4m wide, 0.35m deep), blocks players + zombies.
    this.lastTouchedBarricade = null;
    for (let i = 0; i < this.barricades.length; i++) {
      const b = this.barricades[i];
      if (b.mapStage !== this.mapStage || b.hp <= 0) continue;
      if (pos.y > b.pos.y + 1.45) continue;
      const dx = pos.x - b.pos.x;
      const dz = pos.z - b.pos.z;
      if (dx * dx + dz * dz > 4.8) continue;
      const cos = Math.cos(b.ry);
      const sin = Math.sin(b.ry);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const halfW = 1.2 + radius;
      const halfD = 0.18 + radius;
      if (Math.abs(lx) < halfW && Math.abs(lz) < halfD) {
        this.lastTouchedBarricade = b;
        const pushLz = lz >= 0 ? halfD : -halfD;
        pos.x = b.pos.x + lx * cos + pushLz * sin;
        pos.z = b.pos.z - lx * sin + pushLz * cos;
      }
    }
    return touchedDoor;
  }

  private getOverheadCeilingY(x: number, z: number, footBaseY: number, radius: number): number | null {
    const grid = this.world.stageObstacleGrids[this.mapStage];
    const headNow = footBaseY + 1.25;
    let lowestCeil: number | null = null;
    grid.queryAABB(x - radius, x + radius, z - radius, z + radius, (ob) => {
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) return;
      if (ob.minY < headNow) return;
      if (x + radius > ob.minX && x - radius < ob.maxX && z + radius > ob.minZ && z - radius < ob.maxZ) {
        if (lowestCeil === null || ob.minY < lowestCeil) {
          lowestCeil = ob.minY;
        }
      }
    });
    return lowestCeil;
  }

  private barricadeBetween(ax: number, az: number, bx: number, bz: number): BarricadeEntity | null {
    for (const bar of this.barricades) {
      if (bar.mapStage !== this.mapStage || bar.hp <= 0) continue;
      const cos = Math.cos(-bar.ry);
      const sin = Math.sin(-bar.ry);
      const lax = (ax - bar.pos.x) * cos - (az - bar.pos.z) * sin;
      const laz = (ax - bar.pos.x) * sin + (az - bar.pos.z) * cos;
      const lbx = (bx - bar.pos.x) * cos - (bz - bar.pos.z) * sin;
      const lbz = (bx - bar.pos.x) * sin + (bz - bar.pos.z) * cos;
      // Segment vs local box |x|<=1.2, |z|<=0.2 (slab test)
      let t0 = 0;
      let t1 = 1;
      let hit = true;
      for (const [p0, d, half] of [[lax, lbx - lax, 1.2], [laz, lbz - laz, 0.2]] as const) {
        if (Math.abs(d) < 1e-9) { if (Math.abs(p0) > half) { hit = false; break; } }
        else {
          let ta = (-half - p0) / d;
          let tb = (half - p0) / d;
          if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
          if (t0 > t1) { hit = false; break; }
        }
      }
      if (hit) return bar;
    }
    return null;
  }

  private isPointBlocked(x: number, z: number, radius: number, y = 0): boolean {
    for (const bar of this.barricades) {
      if (bar.mapStage !== this.mapStage || bar.hp <= 0 || y > 1.5) continue;
      const cos = Math.cos(-bar.ry);
      const sin = Math.sin(-bar.ry);
      const lx = (x - bar.pos.x) * cos - (z - bar.pos.z) * sin;
      const lz = (x - bar.pos.x) * sin + (z - bar.pos.z) * cos;
      if (Math.abs(lx) < 1.2 + radius && Math.abs(lz) < 0.2 + radius) return true;
    }
    const grid = this.world.stageObstacleGrids[this.mapStage];
    const footY = y + 0.35;
    const headY = y + 1.7;
    return grid.queryAABB(x - radius, x + radius, z - radius, z + radius, (ob) => {
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) return false;
      if (ob.maxY <= footY || ob.minY >= headY) return false;
      return x + radius > ob.minX && x - radius < ob.maxX && z + radius > ob.minZ && z - radius < ob.maxZ;
    });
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

  private getHouseZoneAt(x: number, z: number) {
    const zones = this.world.stageHouseZones[this.mapStage];
    for (let i = 0; i < zones.length; i++) {
      const hz = zones[i];
      if (x >= hz.minX && x <= hz.maxX && z >= hz.minZ && z <= hz.maxZ) return hz;
    }
    return null;
  }

  private computeHouseDoorWayVector(
    house: { minX: number; maxX: number; minZ: number; maxZ: number; name: string },
    fromX: number,
    fromZ: number,
    goalX: number,
    goalZ: number,
    exiting: boolean,
    out: { x: number; z: number }
  ): boolean {
    const doors = this.world.stageDoors[this.mapStage];
    let bestDoor: (typeof doors)[number] | null = null;
    let bestCost = Infinity;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (d.name !== house.name) continue;
      const dToDoor = Math.hypot(d.cx - fromX, d.cz - fromZ);
      const dDoorToGoal = Math.hypot(goalX - d.cx, goalZ - d.cz);
      const openBonus = d.isOpen || d.isBroken ? -2.5 : 0;
      const cost = dToDoor + dDoorToGoal + openBonus;
      if (cost < bestCost) {
        bestCost = cost;
        bestDoor = d;
      }
    }
    if (!bestDoor) return false;

    const wp = computePerimeterDoorWaypoint(house, bestDoor, fromX, fromZ, exiting);
    const vx = wp.x - fromX;
    const vz = wp.z - fromZ;
    const len = Math.hypot(vx, vz);
    if (len < 0.01) return false;
    out.x = vx / len;
    out.z = vz / len;
    return true;
  }

  private segmentHitsObstacle3D(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    pad = 0,
    blockWindows = false
  ): boolean {
    const hitObs = this.world.stageObstacleGrids[this.mapStage].querySegment(ax, az, bx, bz, pad, (ob) => {
      if (ob.isDoor && ob.doorRef && (ob.doorRef.isOpen || ob.doorRef.isBroken)) return false;
      return segmentIntersectsAABB3D(ax, ay, az, bx, by, bz, ob, pad);
    });
    if (hitObs) return true;
    if (blockWindows) {
      return this.world.stageWindowGrids[this.mapStage].querySegment(ax, az, bx, bz, pad, (win) =>
        segmentIntersectsAABB3D(ax, ay, az, bx, by, bz, win, pad)
      );
    }
    return false;
  }

  private hasLineOfSight(a: THREE.Vector3, b: THREE.Vector3, pad = 0, blockWindows = false): boolean {
    const ay = a.y + 1.45;
    const by = b.y + 1.25;
    const dx = b.x - a.x;
    const dy = by - ay;
    const dz = b.z - a.z;
    if (dx * dx + dy * dy + dz * dz < 0.04) return true;
    return !this.segmentHitsObstacle3D(a.x, ay, a.z, b.x, by, b.z, pad, blockWindows);
  }

  // =========================================================================
  // REAL-TIME TACTICAL MINIMAP, ZOMBIE CLUSTERS & FULL-MAP OVERLAY
  // =========================================================================
  private getHeadingLabel(): string {
    // Forward direction is (-sin(yaw), -cos(yaw)); north is -Z (yaw = 0)
    const deg = (((-this.yaw * 180) / Math.PI) % 360 + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
  }

  private computeZombieClusters(): void {
    const zList = this.zombies;
    const n = zList.length;
    if (this.clusterUsed.length < n) {
      this.clusterUsed = new Uint8Array(Math.max(512, n * 2));
    }
    this.clusterUsed.fill(0, 0, n);
    this.zombieClusters.length = 0;

    const clusterRadius = this.mapStage === 7 ? 16 : 11;
    const rSq = clusterRadius * clusterRadius;
    let bossCount = 0;
    let clusterCount = 0;
    let largestCluster = 0;

    for (let i = 0; i < n; i++) {
      if (zList[i].isBoss) bossCount += 1;
    }

    for (let i = 0; i < n; i++) {
      if (this.clusterUsed[i]) continue;
      this.clusterUsed[i] = 1;
      const seedPos = zList[i].rig.group.position;
      let sumX = seedPos.x;
      let sumZ = seedPos.z;
      let count = 1;
      let hasBoss = zList[i].isBoss;
      let maxDistSq = 0;

      for (let j = i + 1; j < n; j++) {
        if (this.clusterUsed[j]) continue;
        const pj = zList[j].rig.group.position;
        const dx = pj.x - seedPos.x;
        const dz = pj.z - seedPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq <= rSq) {
          this.clusterUsed[j] = 1;
          sumX += pj.x;
          sumZ += pj.z;
          count += 1;
          if (zList[j].isBoss) hasBoss = true;
          if (dSq > maxDistSq) maxDistSq = dSq;
        }
      }

      if (count >= 3) {
        clusterCount += 1;
        if (count > largestCluster) largestCluster = count;
        this.zombieClusters.push({
          x: sumX / count,
          z: sumZ / count,
          count,
          radius: Math.max(4.5, Math.sqrt(maxDistSq) + 2.5),
          hasBoss,
        });
      }
    }

    this.zombieClusterStats.clusterCount = clusterCount;
    this.zombieClusterStats.largestCluster = largestCluster;
    this.zombieClusterStats.bossCount = bossCount;
  }

  private drawRadar(): void {
    this.computeZombieClusters();
    if (this.radarCanvas) {
      this.drawTacticalMap(this.radarCanvas, this.minimapMode, false);
    }
    if (this.minimapExpanded && this.fullMapCanvas) {
      this.drawTacticalMap(this.fullMapCanvas, 'full', true);
    }
  }

  private drawTacticalMap(c: HTMLCanvasElement, mode: 'follow' | 'full', detailed: boolean): void {
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    const cx = w / 2;
    const cy = h / 2;
    const halfExtent = getMapHalfExtent(this.mapStage);
    const pad = detailed ? 20 : 8;
    const scale =
      mode === 'full'
        ? (Math.min(w, h) - pad * 2) / (halfExtent * 2)
        : this.mapStage === 7
          ? w / 145
          : this.mapStage === 1
            ? w / 110
            : w / 76;

    const pPos = this.playerPivot.position;
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const nowMs = performance.now();
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.0065);

    const toScreenX = (wx: number, wz: number): number => {
      if (mode === 'full') return cx + wx * scale;
      const dx = wx - pPos.x;
      const dz = wz - pPos.z;
      return cx + (dx * cosY - dz * sinY) * scale;
    };
    const toScreenY = (wx: number, wz: number): number => {
      if (mode === 'full') return cy + wz * scale;
      const dx = wx - pPos.x;
      const dz = wz - pPos.z;
      return cy + (dx * sinY + dz * cosY) * scale;
    };

    ctx.clearRect(0, 0, w, h);
    ctx.save();

    // Tactical rounded viewport clip
    const cornerR = detailed ? 12 : 10;
    ctx.beginPath();
    ctx.moveTo(cornerR, 0);
    ctx.lineTo(w - cornerR, 0);
    ctx.quadraticCurveTo(w, 0, w, cornerR);
    ctx.lineTo(w, h - cornerR);
    ctx.quadraticCurveTo(w, h, w - cornerR, h);
    ctx.lineTo(cornerR, h);
    ctx.quadraticCurveTo(0, h, 0, h - cornerR);
    ctx.lineTo(0, cornerR);
    ctx.quadraticCurveTo(0, 0, cornerR, 0);
    ctx.closePath();
    ctx.clip();

    // Cold dark charcoal-slate horror radar fill
    const dimKey = `${w}x${h}:${detailed ? 1 : 0}`;
    if (!this.radarBgGrad || !this.radarSweepGrad || this.radarDimKey !== dimKey) {
      this.radarDimKey = dimKey;
      const bgGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(w, h) * 0.72);
      bgGrad.addColorStop(0, 'rgba(14, 19, 22, 0.95)');
      bgGrad.addColorStop(1, 'rgba(7, 9, 11, 0.98)');
      this.radarBgGrad = bgGrad;

      const sweepGrad = ctx.createLinearGradient(0, 0, Math.min(w, h) * 0.5, 0);
      sweepGrad.addColorStop(0, 'rgba(223, 217, 195, 0.18)');
      sweepGrad.addColorStop(1, 'rgba(223, 217, 195, 0.01)');
      this.radarSweepGrad = sweepGrad;
    }
    ctx.fillStyle = this.radarBgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle rotating crimson radar scan beam on corner follow mode
    if (!detailed && mode === 'follow') {
      const sweepAng = (nowMs * 0.0021) % (Math.PI * 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(sweepAng);
      ctx.fillStyle = this.radarSweepGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, w * 0.72, -0.4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // World-space tactical grid layer (grid, vector lanes, perimeter, cover, bunkers)
    ctx.save();
    if (mode === 'full') {
      ctx.translate(cx, cy);
    } else {
      ctx.translate(cx, cy);
      ctx.rotate(this.yaw);
      ctx.translate(-pPos.x * scale, -pPos.z * scale);
    }

    const simTheme = SECTOR_SIM_THEMES[this.mapStage] ?? SECTOR_SIM_THEMES[1];
    const arenaSpan = halfExtent * 2 * scale;
    ctx.fillStyle = simTheme.minimapFill;
    ctx.fillRect(-halfExtent * scale, -halfExtent * scale, arenaSpan, arenaSpan);

    // Tactical Simulation Coordinate Grid
    const gridStep = this.mapStage === 7 ? 25 : this.mapStage === 1 ? 22 : 15;
    ctx.strokeStyle = simTheme.minimapGrid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let g = -Math.floor(halfExtent / gridStep) * gridStep; g <= halfExtent; g += gridStep) {
      const gp = g * scale;
      ctx.moveTo(gp, -halfExtent * scale);
      ctx.lineTo(gp, halfExtent * scale);
      ctx.moveTo(-halfExtent * scale, gp);
      ctx.lineTo(halfExtent * scale, gp);
    }
    ctx.stroke();

    // Vector Transit Lanes & Sector Rings
    if (this.mapStage === 7) {
      ctx.fillStyle = 'rgba(230, 46, 46, 0.22)';
      ctx.fillRect(-4.8 * scale, -112 * scale, 9.6 * scale, 224 * scale);
      ctx.fillRect(-112 * scale, -4.8 * scale, 224 * scale, 9.6 * scale);

      const spurs: Array<[number, number, number, number, number]> = [
        [-46, -46, 6.4, 96, 0.78],
        [46, -46, 6.4, 96, -0.78],
        [-46, 46, 6.4, 96, -0.78],
        [46, 46, 6.4, 96, 0.78],
      ];
      ctx.fillStyle = 'rgba(153, 27, 27, 0.28)';
      for (let i = 0; i < spurs.length; i++) {
        const [rx, rz, rw, rl, rot] = spurs[i];
        ctx.save();
        ctx.translate(rx * scale, rz * scale);
        ctx.rotate(-rot);
        ctx.fillRect((-rw / 2) * scale, (-rl / 2) * scale, rw * scale, rl * scale);
        ctx.restore();
      }

      // Central Signal Obelisk & Vector Turbines
      ctx.fillStyle = 'rgba(127, 29, 29, 0.42)';
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
      ctx.lineWidth = 1;
      ctx.fillRect(-3.1 * scale, (-4 - 3.1) * scale, 6.2 * scale, 6.2 * scale);
      ctx.strokeRect(-3.1 * scale, (-4 - 3.1) * scale, 6.2 * scale, 6.2 * scale);
    } else {
      // Unique map-specific ground landmarks on minimap (no more generic identical cross-roads!)
      if (this.mapStage === 1) {
        // Shibuya Fog street grid: central avenue, scramble avenue, ring streets
        ctx.fillStyle = 'rgba(120, 128, 138, 0.16)';
        ctx.fillRect(-11 * scale, -halfExtent * scale, 14 * scale, arenaSpan);
        ctx.fillRect(-halfExtent * scale, -6 * scale, arenaSpan, 12 * scale);
        ctx.fillRect(-51 * scale, -halfExtent * scale, 10 * scale, arenaSpan);
        ctx.fillRect(41 * scale, -halfExtent * scale, 10 * scale, arenaSpan);
        ctx.fillRect(-halfExtent * scale, -51 * scale, arenaSpan, 10 * scale);
        ctx.fillRect(-halfExtent * scale, 41 * scale, arenaSpan, 10 * scale);
      } else if (this.mapStage === 4) {
        // Map 4: Blood-ember abyssal trench
        ctx.fillStyle = 'rgba(153, 27, 27, 0.36)';
        ctx.fillRect(-14.1 * scale, -halfExtent * scale, 5.2 * scale, arenaSpan);
      } else if (this.mapStage === 5) {
        // Map 5: Dark frozen drydock ice sheet in SW
        ctx.fillStyle = 'rgba(100, 116, 139, 0.22)';
        ctx.fillRect(-39 * scale, 16 * scale, 38 * scale, 22 * scale);
      }
      ctx.strokeStyle = simTheme.accentCss;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const ringR = this.mapStage === 2 ? 14.0 : this.mapStage === 3 ? 10.6 : this.mapStage === 6 ? 18.0 : this.mapStage === 1 ? 8.2 : 5.6;
      ctx.arc(0, 0, ringR * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Perimeter Crimson Laser Boundary Frame
    ctx.strokeStyle = 'rgba(230, 46, 46, 0.78)';
    ctx.lineWidth = detailed ? 1.8 : 1.2;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(-halfExtent * scale, -halfExtent * scale, arenaSpan, arenaSpan);
    ctx.setLineDash([]);

    // Solid cover blocks & structures (skip thin rooftop parapet rails so roofs look clean on minimap)
    const obsList = this.world.stageObstacles[this.mapStage];
    ctx.fillStyle = 'rgba(253, 234, 234, 0.22)';
    for (let i = 0; i < obsList.length; i++) {
      const ob = obsList[i];
      if (ob.isDoor || ob.minY > 3.2) continue;
      const ow = ob.maxX - ob.minX;
      const od = ob.maxZ - ob.minZ;
      if (ow > 45 || od > 45 || (ow < 0.7 && od < 0.7)) continue;
      ctx.fillRect(ob.minX * scale, ob.minZ * scale, ow * scale, od * scale);
    }

    // Enterable Tactical Structures
    ctx.fillStyle = 'rgba(230, 46, 46, 0.26)';
    ctx.strokeStyle = 'rgba(253, 234, 234, 0.78)';
    ctx.lineWidth = detailed ? 1.4 : 1;
    for (let i = 0; i < this.world.houseZones.length; i++) {
      const hz = this.world.houseZones[i];
      if (hz.mapStage !== this.mapStage) continue;
      const bw = (hz.maxX - hz.minX) * scale;
      const bd = (hz.maxZ - hz.minZ) * scale;
      ctx.fillRect(hz.minX * scale, hz.minZ * scale, bw, bd);
      ctx.strokeRect(hz.minX * scale, hz.minZ * scale, bw, bd);
    }

    // Walkable Elevated Catwalks, Skybridges & Sloped Ramps
    const wSurfaces = this.world.walkableSurfaces[this.mapStage];
    for (let i = 0; i < wSurfaces.length; i++) {
      const ws = wSurfaces[i];
      const sw = (ws.maxX - ws.minX) * scale;
      const sd = (ws.maxZ - ws.minZ) * scale;
      if (ws.kind === 'ramp') {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.44)';
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
        ctx.lineWidth = detailed ? 1.2 : 0.9;
        ctx.fillRect(ws.minX * scale, ws.minZ * scale, sw, sd);
        ctx.strokeRect(ws.minX * scale, ws.minZ * scale, sw, sd);
      } else {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.52)';
        ctx.lineWidth = detailed ? 1.0 : 0.75;
        ctx.fillRect(ws.minX * scale, ws.minZ * scale, sw, sd);
        ctx.strokeRect(ws.minX * scale, ws.minZ * scale, sw, sd);
      }
    }

    ctx.restore(); // End world-space transform

    // House labels on Expanded Full-Map Overlay
    if (detailed) {
      ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < this.world.houseZones.length; i++) {
        const hz = this.world.houseZones[i];
        if (hz.mapStage !== this.mapStage) continue;
        const lx = toScreenX((hz.minX + hz.maxX) * 0.5, (hz.minZ + hz.maxZ) * 0.5);
        const ly = toScreenY((hz.minX + hz.maxX) * 0.5, (hz.minZ + hz.maxZ) * 0.5);
        const shortName = hz.name.replace(/^(Sector \d+ |Old |Hillcrest |Lakeside |Crossroads |Roadside |Watchman |Ranger |Canyon |Rusty |Timber |Botanical |Blacksmith )/i, '').toUpperCase().slice(0, 18);
        const tw = ctx.measureText(shortName).width;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.76)';
        ctx.fillRect(lx - tw / 2 - 3, ly - 5.5, tw + 6, 11);
        ctx.fillStyle = '#bae6fd';
        ctx.fillText(shortName, lx, ly + 0.5);
      }
    }

    // Interactive Doors (cyan=closed, emerald=open, red=broken)
    for (let i = 0; i < this.world.doors.length; i++) {
      const d = this.world.doors[i];
      if (d.mapStage !== this.mapStage) continue;
      const dx = toScreenX(d.cx, d.cz);
      const dy = toScreenY(d.cx, d.cz);
      if (dx >= 2 && dx <= w - 2 && dy >= 2 && dy <= h - 2) {
        ctx.fillStyle = d.isBroken ? '#f43f5e' : d.isOpen ? '#34d399' : '#38bdf8';
        const ds = detailed ? 4 : 3;
        ctx.fillRect(dx - ds / 2, dy - ds / 2, ds, ds);
      }
    }

    // Aerial Zip-Lines (dashed gold sky cables + anchor dots)
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
    ctx.lineWidth = detailed ? 1.8 : 1.25;
    ctx.setLineDash([4, 3]);
    for (let i = 0; i < this.world.zipLines.length; i++) {
      const zl = this.world.zipLines[i];
      if (zl.mapStage !== this.mapStage) continue;
      const ax = toScreenX(zl.start.x, zl.start.z);
      const ay = toScreenY(zl.start.x, zl.start.z);
      const bx = toScreenX(zl.end.x, zl.end.z);
      const by = toScreenY(zl.end.x, zl.end.z);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fde047';
      const ar = detailed ? 3.2 : 2.3;
      if (ax >= 2 && ax <= w - 2 && ay >= 2 && ay <= h - 2) {
        ctx.beginPath();
        ctx.arc(ax, ay, ar, 0, Math.PI * 2);
        ctx.fill();
      }
      if (bx >= 2 && bx <= w - 2 && by >= 2 && by <= h - 2) {
        ctx.beginPath();
        ctx.arc(bx, by, ar, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.setLineDash([4, 3]);
    }
    ctx.restore();

    // Jump Pads (bright lime/cyan launch rings)
    for (let i = 0; i < this.world.jumpPads.length; i++) {
      const pad = this.world.jumpPads[i];
      if (pad.mapStage !== this.mapStage) continue;
      const jx = toScreenX(pad.x, pad.z);
      const jy = toScreenY(pad.x, pad.z);
      if (jx >= 3 && jx <= w - 3 && jy >= 3 && jy <= h - 3) {
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = detailed ? 1.8 : 1.3;
        ctx.beginPath();
        ctx.arc(jx, jy, detailed ? 4.2 : 3.0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(jx, jy, detailed ? 1.8 : 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Interactive World Traps (colored hazard diamonds)
    for (let i = 0; i < this.world.traps.length; i++) {
      const t = this.world.traps[i];
      if (t.mapStage !== this.mapStage) continue;
      const tx = toScreenX(t.x, t.z);
      const ty = toScreenY(t.x, t.z);
      if (tx >= 4 && tx <= w - 4 && ty >= 4 && ty <= h - 4) {
        const col = t.kind === 'tesla' ? '#38bdf8' : t.kind === 'cryo' ? '#67e8f9' : '#fb923c';
        const r = detailed ? 5.2 : 3.8;
        ctx.fillStyle = t.cooldownTimer > 0 && t.activeTimer <= 0 ? 'rgba(148,163,184,0.65)' : col;
        ctx.beginPath();
        ctx.moveTo(tx, ty - r);
        ctx.lineTo(tx + r, ty);
        ctx.lineTo(tx, ty + r);
        ctx.lineTo(tx - r, ty);
        ctx.closePath();
        ctx.fill();
        if (t.activeTimer > 0) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(tx, ty, r + 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Intact Explosive Fuel Barrels (hazard red dots)
    for (let i = 0; i < this.world.barrels.length; i++) {
      const b = this.world.barrels[i];
      if (!b.intact || b.mapStage !== this.mapStage) continue;
      const bx = toScreenX(b.x, b.z);
      const by = toScreenY(b.x, b.z);
      if (bx >= 2 && bx <= w - 2 && by >= 2 && by <= h - 2) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(bx, by, detailed ? 2.8 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pickups & House Ammo Crates
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      const px = toScreenX(pk.mesh.position.x, pk.mesh.position.z);
      const py = toScreenY(pk.mesh.position.x, pk.mesh.position.z);
      if (px >= 3 && px <= w - 3 && py >= 3 && py <= h - 3) {
        ctx.fillStyle = pk.type === 'ammo' ? '#f59e0b' : pk.type === 'medkit' ? '#22c55e' : '#38bdf8';
        const r = detailed ? 3.8 : 2.8;
        ctx.beginPath();
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r, py);
        ctx.lineTo(px, py + r);
        ctx.lineTo(px - r, py);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Mystery Box (gold square, edge-clamped in follow mode)
    const mb = this.world.animatedProps.mysteryBox.position;
    let mx = toScreenX(mb.x, mb.z);
    let my = toScreenY(mb.x, mb.z);
    if (mode === 'follow') {
      mx = THREE.MathUtils.clamp(mx, 6, w - 6);
      my = THREE.MathUtils.clamp(my, 6, h - 6);
    }
    ctx.fillStyle = '#facc15';
    const ms = detailed ? 7 : 5.5;
    ctx.fillRect(mx - ms / 2, my - ms / 2, ms, ms);
    if (detailed) {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx - ms / 2, my - ms / 2, ms, ms);
    }

    // C4 Mines (small amber dots)
    ctx.fillStyle = '#fb923c';
    for (let i = 0; i < this.mines.length; i++) {
      const mn = this.mines[i];
      if (mn.mapStage !== this.mapStage) continue;
      const mnx = toScreenX(mn.pos.x, mn.pos.z);
      const mny = toScreenY(mn.pos.x, mn.pos.z);
      if (mnx >= 2 && mnx <= w - 2 && mny >= 2 && mny <= h - 2) {
        ctx.beginPath();
        ctx.arc(mnx, mny, detailed ? 2.6 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Auto-Turrets (cyan squares)
    ctx.fillStyle = '#22d3ee';
    for (let i = 0; i < this.turrets.length; i++) {
      const t = this.turrets[i];
      if (t.mapStage !== this.mapStage) continue;
      const tx = toScreenX(t.pos.x, t.pos.z);
      const ty = toScreenY(t.pos.x, t.pos.z);
      if (tx >= 3 && tx <= w - 3 && ty >= 3 && ty <= h - 3) {
        ctx.fillRect(tx - 2.5, ty - 2.5, 5, 5);
      }
    }

    // Healing Bots (emerald crosses + healing bubble)
    for (let i = 0; i < this.healingTurrets.length; i++) {
      const ht = this.healingTurrets[i];
      if (ht.mapStage !== this.mapStage) continue;
      const htx = toScreenX(ht.pos.x, ht.pos.z);
      const hty = toScreenY(ht.pos.x, ht.pos.z);
      if (htx >= 3 && htx <= w - 3 && hty >= 3 && hty <= h - 3) {
        if (ht.hp > 0 && !ht.disabled) {
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.42)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(htx, hty, Math.max(4.5, 5.5 * scale), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = ht.hp <= 0 || ht.disabled ? '#f43f5e' : '#10b981';
        ctx.fillRect(htx - 1.5, hty - 4, 3, 8);
        ctx.fillRect(htx - 4, hty - 1.5, 8, 3);
      }
    }

    // ZOMBIE CLUSTER HEAT ZONES & SWARM INDICATORS (>= 3 zombies grouped)
    for (let i = 0; i < this.zombieClusters.length; i++) {
      const cl = this.zombieClusters[i];
      const clx = toScreenX(cl.x, cl.z);
      const cly = toScreenY(cl.x, cl.z);
      const severe = cl.count >= 10 || cl.hasBoss;
      const medium = cl.count >= 6;
      const offScreen = clx < 6 || clx > w - 6 || cly < 6 || cly > h - 6;

      if (!offScreen) {
        const heatR = Math.max(detailed ? 14 : 10, cl.radius * scale * (1 + pulse * 0.08));
        const grad = ctx.createRadialGradient(clx, cly, 1, clx, cly, heatR);
        if (severe) {
          grad.addColorStop(0, `rgba(244, 63, 94, ${(0.48 + pulse * 0.18).toFixed(2)})`);
          grad.addColorStop(0.65, 'rgba(239, 68, 68, 0.22)');
          grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        } else if (medium) {
          grad.addColorStop(0, 'rgba(249, 115, 22, 0.44)');
          grad.addColorStop(0.65, 'rgba(234, 88, 12, 0.18)');
          grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
        } else {
          grad.addColorStop(0, 'rgba(245, 158, 11, 0.36)');
          grad.addColorStop(0.7, 'rgba(245, 158, 11, 0.14)');
          grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(clx, cly, heatR, 0, Math.PI * 2);
        ctx.fill();

        // Dashed cluster perimeter ring
        ctx.strokeStyle = severe
          ? 'rgba(251, 113, 133, 0.85)'
          : medium
            ? 'rgba(251, 146, 60, 0.78)'
            : 'rgba(251, 191, 36, 0.72)';
        ctx.lineWidth = detailed ? 1.4 : 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(clx, cly, heatR * 0.76, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Cluster size badge (×N)
        const label = `×${cl.count}`;
        ctx.font = detailed
          ? '800 10px ui-monospace, SFMono-Regular, Menlo, monospace'
          : '800 8px ui-monospace, SFMono-Regular, Menlo, monospace';
        const tw = ctx.measureText(label).width;
        const bx = clx;
        const by = cly - heatR * 0.55 - (detailed ? 5 : 3);
        ctx.fillStyle = severe ? 'rgba(136, 19, 55, 0.92)' : 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(bx - tw / 2 - 3, by - (detailed ? 6 : 5), tw + 6, detailed ? 12 : 10);
        ctx.strokeStyle = severe ? '#fb7185' : medium ? '#fb923c' : '#fbbf24';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(bx - tw / 2 - 3, by - (detailed ? 6 : 5), tw + 6, detailed ? 12 : 10);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx, by + 0.5);
      } else if (mode === 'follow') {
        // Off-screen horde directional edge beacon in Follow mode!
        const ex = THREE.MathUtils.clamp(clx, 11, w - 11);
        const ey = THREE.MathUtils.clamp(cly, 11, h - 11);
        ctx.fillStyle = severe ? `rgba(244, 63, 94, ${(0.72 + pulse * 0.25).toFixed(2)})` : 'rgba(249, 115, 22, 0.86)';
        ctx.beginPath();
        ctx.arc(ex, ey, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 7px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${cl.count}`, ex, ey + 0.5);
      }
    }

    // Individual Zombies & Bosses
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      let zx = toScreenX(z.rig.group.position.x, z.rig.group.position.z);
      let zy = toScreenY(z.rig.group.position.x, z.rig.group.position.z);
      const offRange = zx < 4 || zx > w - 4 || zy < 4 || zy > h - 4;
      if (offRange && mode === 'follow') {
        zx = THREE.MathUtils.clamp(zx, 4, w - 4);
        zy = THREE.MathUtils.clamp(zy, 4, h - 4);
      }
      if (z.isBoss) {
        const br = detailed ? 6.2 + pulse * 1.4 : 4.6 + pulse * 0.9;
        ctx.fillStyle = '#e879f9';
        ctx.beginPath();
        ctx.moveTo(zx, zy - br);
        ctx.lineTo(zx + br, zy);
        ctx.lineTo(zx, zy + br);
        ctx.lineTo(zx - br, zy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else {
        ctx.fillStyle = offRange ? 'rgba(239, 68, 68, 0.65)' : '#ef4444';
        ctx.beginPath();
        ctx.arc(zx, zy, detailed ? 2.9 : offRange ? 1.8 : 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Co-op SWAT Squad Teammates
    for (const rp of this.remotePlayers.values()) {
      let rx = toScreenX(rp.rig.group.position.x, rp.rig.group.position.z);
      let ry = toScreenY(rp.rig.group.position.x, rp.rig.group.position.z);
      if (mode === 'follow') {
        rx = THREE.MathUtils.clamp(rx, 6, w - 6);
        ry = THREE.MathUtils.clamp(ry, 6, h - 6);
      }
      const hex = `#${rp.badgeColor.toString(16).padStart(6, '0')}`;
      ctx.fillStyle = rp.state.downed ? '#f43f5e' : hex;
      ctx.beginPath();
      ctx.arc(rx, ry, detailed ? 5.0 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (detailed) {
        ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(rp.name.slice(0, 10), rx, ry - 6);
      }
    }

    // AI Squad Mate
    if (this.npc.unlocked) {
      let nx = toScreenX(this.npcRig.group.position.x, this.npcRig.group.position.z);
      let ny = toScreenY(this.npcRig.group.position.x, this.npcRig.group.position.z);
      if (mode === 'follow') {
        nx = THREE.MathUtils.clamp(nx, 6, w - 6);
        ny = THREE.MathUtils.clamp(ny, 6, h - 6);
      }
      ctx.fillStyle = this.npc.downed ? '#f43f5e' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(nx, ny, detailed ? 4.4 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Local Player Position + Vision Cone + Directional Arrow
    const px = toScreenX(pPos.x, pPos.z);
    const py = toScreenY(pPos.x, pPos.z);
    // In 'follow' mode player always faces UP (-PI/2); in 'full' north-up mode forward is (-sin(yaw), -cos(yaw)) => angle -PI/2 - yaw
    const facingAngle = mode === 'follow' ? -Math.PI / 2 : -Math.PI / 2 - this.yaw;
    const coneLen = detailed ? 32 : 22;
    const coneHalf = 0.56;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(facingAngle);
    const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, coneLen);
    coneGrad.addColorStop(0, 'rgba(52, 211, 153, 0.36)');
    coneGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, coneLen, -coneHalf, coneHalf);
    ctx.closePath();
    ctx.fill();

    // Crisp player directional chevron
    const ps = detailed ? 6.5 : 5.2;
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.moveTo(ps, 0);
    ctx.lineTo(-ps * 0.72, -ps * 0.68);
    ctx.lineTo(-ps * 0.35, 0);
    ctx.lineTo(-ps * 0.72, ps * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    // Compass North Indicator
    const northAngle = mode === 'follow' ? -Math.PI / 2 + this.yaw : -Math.PI / 2;
    const nr = Math.min(w, h) * 0.5 - (detailed ? 11 : 8);
    const ncx = mode === 'full' ? cx : THREE.MathUtils.clamp(cx + Math.cos(northAngle) * nr, 11, w - 11);
    const ncy = mode === 'full' ? (detailed ? 11 : 9) : THREE.MathUtils.clamp(cy + Math.sin(northAngle) * nr, 10, h - 10);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.beginPath();
    ctx.arc(ncx, ncy, detailed ? 8.5 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.font = detailed ? '900 10px ui-monospace, monospace' : '900 8px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', ncx, ncy + 0.5);

    // Distance Scale Bar (on Expanded Full-Map Overlay)
    if (detailed) {
      const meters = this.mapStage === 7 ? 50 : 25;
      const barPx = meters * scale;
      const sx0 = 14;
      const sy0 = h - 14;
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx0, sy0 - 4);
      ctx.lineTo(sx0, sy0);
      ctx.lineTo(sx0 + barPx, sy0);
      ctx.lineTo(sx0 + barPx, sy0 - 4);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${meters}m`, sx0 + 2, sy0 - 5);
    }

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

    for (let i = 0; i < this.hitArcs.length; i++) {
      const h = this.hitArcs[i];
      arcs.push({
        angleDeg: toRelDeg(h.sx, h.sz),
        alpha: Math.min(1, h.alpha),
        isHit: true,
        closeness: 1,
      });
    }

    const prox: DirectionalThreatArc[] = [];
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0) continue;
      const d = Math.hypot(z.rig.group.position.x - pPos.x, z.rig.group.position.z - pPos.z);
      const maxRange = z.isBoss ? 28 : 20;
      if (d < maxRange) {
        const closeness = Math.max(0, Math.min(1, 1 - d / maxRange));
        const alpha = Math.min(1, 0.38 + closeness * 0.62);
        prox.push({
          angleDeg: toRelDeg(z.rig.group.position.x, z.rig.group.position.z),
          alpha,
          isHit: false,
          closeness,
          isBoss: z.isBoss,
        });
      }
    }
    prox.sort((a, b) => ((b.isBoss ? 0.35 : 0) + (b.closeness ?? 0)) - ((a.isBoss ? 0.35 : 0) + (a.closeness ?? 0)));
    for (let i = 0; i < prox.length && arcs.length < 12; i++) {
      arcs.push(prox[i]);
    }
    return arcs;
  }

  private emitHud(): void {
    const activeBosses = this.zombies
      .filter((z) => z.isBoss && z.hp > 0)
      .map((b) => ({
        id: b.id,
        name: ZOMBIE_TYPES[b.typeKey].name,
        hp: Math.max(0, Math.ceil(b.hp)),
        maxHp: b.maxHp,
        enraged: b.enraged,
      }));
    const bossEntity = activeBosses[0] ?? null;
    const door = this.screen === 'playing' && !this.activeZipLine ? this.getNearestDoor() : null;
    const nearTrap = this.screen === 'playing' && !this.activeZipLine ? this.getNearestWorldTrap() : null;
    const nearZip = this.screen === 'playing' ? this.getNearestZipLine() : null;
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

    const damagedHealingTurret =
      this.screen === 'playing'
        ? this.healingTurrets.find(
            (h) => h.mapStage === this.mapStage && h.pos.distanceTo(this.playerPivot.position) < 3.8
          )
        : null;
    const healingTurretPrompt = damagedHealingTurret
      ? {
          id: damagedHealingTurret.id,
          hp: Math.max(0, Math.ceil(damagedHealingTurret.hp)),
          maxHp: damagedHealingTurret.maxHp,
          repairCost:
            damagedHealingTurret.hp < damagedHealingTurret.maxHp
              ? Math.max(50, Math.ceil((damagedHealingTurret.maxHp - damagedHealingTurret.hp) * 0.5))
              : 0,
        }
      : null;

    this.onHudUpdate({
      screen: this.screen,
      pointerLocked: this.pointerLocked,
      wave: this.wave,
      mapStage: this.mapStage,
      mapPrepTimer: this.mapPrepTimer,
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
      equippedHotbar: [...this.equippedHotbar],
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
      flightCooldownLv: this.flightCooldownLv,
      abilityActiveTimer: this.abilityActiveTimer,
      abilityCooldownTimer: this.abilityCooldownTimer,
      minesOwned: this.minesOwned,
      minesPlaced: this.countOwnedMines(),
      turretsOwned: this.turretsOwned,
      turretsPlaced: this.countOwnedTurrets(),
      healingTurretsOwned: this.healingTurretsOwned,
      healingTurretsPlaced: this.countOwnedHealingTurrets(),
      barricadesOwned: this.barricadesOwned,
      barricadesPlaced: this.countOwnedBarricades(),
      teamPoints: Math.floor(this.teamPoints),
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
      randomEvent: this.activeRandomEvent ? { ...this.activeRandomEvent } : null,
      flashlightOn: this.flashlightOn,
      musicEnabled: this.sfx.musicEnabled,
      sfxEnabled: this.sfx.sfxEnabled,
      audioVolumes: this.sfx.getAudioVolumes(),
      autoRushEnabled: this.autoRushEnabled,
      autoRushHoldProgress: this.kHoldActive ? Math.min(1, this.kHoldTimer / DeadZoneEngine.AUTO_RUSH_HOLD_SEC) : 0,
      lightQuality: this.lightQuality,
      dynamicLights: this.dynamicLights,
      graphicsMode: this.graphicsMode,
      themeMode: this.themeMode,
      playerGender: this.playerGender,
      realisticActive: this.realisticActive,
      pcMaxActive: this.pcMaxActive,
      dayCyclePhase: this.dayCyclePhase,
      fps: this.fps,
      boss: bossEntity
        ? {
            name: bossEntity.name,
            hp: bossEntity.hp,
            maxHp: bossEntity.maxHp,
            enraged: bossEntity.enraged,
          }
        : null,
      bosses: activeBosses,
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
      healingTurretPrompt,
      mysteryPrompt:
        mbDist < 4.2
          ? {
              dist: mbDist,
              cost: 1500,
              cooldownWaves: Math.max(0, this.mysteryCooldownWave - this.wave),
              rolling: this.mysteryRolling,
            }
          : null,
      trapPrompt: nearTrap
        ? {
            id: nearTrap.id,
            name: nearTrap.name,
            kind: nearTrap.kind,
            cost: nearTrap.cost,
            activeTimer: nearTrap.activeTimer,
            activeMax: this.trapActiveSec,
            cooldownTimer: nearTrap.cooldownTimer,
            cooldownMax: this.trapCooldownSec,
            globalCooldown: this.hasZeroCooldowns() ? 0 : this.globalTrapCooldown,
          }
        : null,
      trapStatuses:
        this.screen === 'playing'
          ? this.world.traps
              .filter((t) => t.mapStage === this.mapStage && (t.activeTimer > 0 || t.cooldownTimer > 0))
              .map((t) => ({
                id: t.id,
                name: t.name,
                kind: t.kind,
                activeTimer: t.activeTimer,
                activeMax: this.trapActiveSec,
                cooldownTimer: t.cooldownTimer,
                cooldownMax: this.trapCooldownSec,
              }))
          : [],
      zipLinePrompt: this.activeZipLine
        ? {
            id: this.activeZipLine.line.id,
            label: this.activeZipLine.line.label,
            riding: true,
          }
        : nearZip
          ? {
              id: nearZip.line.id,
              label: nearZip.line.label,
              riding: false,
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
      nearestEnemyDist: this.screen === 'playing' ? this.nearestEnemyDist : Infinity,
      horrorFlicker: this.horrorFlicker,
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
      devFlight: this.hasPermanentFlight(),
      abilityFlightActive: this.hasAbilityFlight(),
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
      allDownedAwaitingAdmin: this.isAllDownedAwaitingAdmin(),
      reviveTeammatePrompt: this.reviveTargetName
        ? { name: this.reviveTargetName, progress: this.reviveTargetProgress }
        : null,
      revivedByProgress: this.revivedByProgress
        ? { byName: this.revivedByProgress.byName, progress: this.revivedByProgress.progress }
        : null,
      minimapMode: this.minimapMode,
      minimapExpanded: this.minimapExpanded && this.screen === 'playing',
      playerCoords: {
        x: Math.round(this.playerPivot.position.x),
        z: Math.round(this.playerPivot.position.z),
        heading: this.getHeadingLabel(),
      },
      zombieClusterStats: { ...this.zombieClusterStats },
      missionFailSaveDeleted: this.missionFailSaveDeleted,
      coop: {
        ...this.coopState,
        players: this.coopState.players.map((p) => {
          if (p.id === this.coopState.selfId && this.isCoopActive()) {
            const localHp = Math.max(0, Math.ceil(this.hp));
            return {
              ...p,
              hp: localHp,
              maxHp: this.maxHp,
              downed: this.localDowned,
              alive: localHp > 0 && !this.localDowned,
              weapon: this.currentWeapon,
              kills: this.kills,
              headshots: Math.max(0, Math.floor(this.headshots)),
              credits: Math.max(0, Math.floor(this.credits)),
              score: Math.floor(this.score),
            };
          }
          const rp = this.remotePlayers.get(p.id);
          if (rp) {
            return {
              ...p,
              hp: rp.state.hp,
              maxHp: rp.state.maxHp,
              downed: rp.state.downed,
              alive: rp.state.hp > 0 && !rp.state.downed,
              weapon: rp.state.weapon,
              kills: rp.state.kills,
              headshots: rp.state.headshots ?? p.headshots,
              credits: rp.state.credits ?? p.credits,
              score: rp.state.score,
            };
          }
          return p;
        }),
      },
      coopChat: this.coopChat,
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
      this.releaseZombieRig(this.zombies[i].rig);
    }
    this.zombies = [];
    for (let i = 0; i < this.dyingZombies.length; i++) {
      const dz = this.dyingZombies[i];
      this.scene.remove(dz.group);
      if (dz.rig) this.releaseZombieRig(dz.rig);
      else disposeObjectSafe(dz.group);
    }
    this.dyingZombies = [];
    this.spawnQueue = [];
  }

  private clearEntities(): void {
    this.mapPrepTimer = 0;
    this.mapPrepLastBeepSec = 0;
    this.pendingOpeningBurst = false;
    this.pendingRandomEventWave = 0;
    this.autoRushEnabled = false;
    this.kHoldActive = false;
    this.kHoldTimer = 0;
    this.autoRushDrainAccum = 0;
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
    this.pActiveCount = 0;
    if (this.particleMesh) {
      this.particleMesh.count = 0;
      this.particleMesh.visible = false;
    }
    for (let i = 0; i < this.bloodPools.length; i++) {
      this.bloodPools[i].mesh.visible = false;
    }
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
    for (let i = 0; i < this.healingTurrets.length; i++) {
      this.scene.remove(this.healingTurrets[i].rig.group);
      disposeObjectSafe(this.healingTurrets[i].rig.group);
    }
    this.healingTurrets = [];
    for (let i = 0; i < this.barricades.length; i++) {
      this.scene.remove(this.barricades[i].rig.group);
      disposeObjectSafe(this.barricades[i].rig.group);
    }
    this.barricades = [];
    this.healingTurretFlowFields.clear();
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
    if (this.docsCoverActive || this.chatTyping) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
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
      if (e.repeat) return;
      e.preventDefault();
      // Preserve Admin Developer triple-press backtick shortcut while single-press toggles Weapon Inventory!
      if (this.canUseDevTools()) {
        const now = performance.now();
        this.backtickTimes = this.backtickTimes.filter((t) => now - t < 850);
        this.backtickTimes.push(now);
        if (this.backtickTimes.length >= 3) {
          this.backtickTimes = [];
          if (this.screen === 'inventory') {
            this.screen = 'playing';
          }
          this.devTogglePanel();
          return;
        }
      }
      if (this.devPanelOpen) return;
      if (this.screen === 'inventory') {
        this.resumeGame();
      } else if (this.screen === 'playing' || this.screen === 'shop' || this.screen === 'npc') {
        this.openInventory();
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

    if (e.code === 'Escape' && this.screen === 'inventory') {
      this.resumeGame();
      return;
    }

    if (e.code === 'KeyP' || (e.code === 'Escape' && this.screen !== 'menu' && this.screen !== 'gameover')) {
      this.togglePause();
      return;
    }

    if (e.code === 'KeyB' && (this.screen === 'playing' || this.screen === 'shop' || this.screen === 'inventory')) {
      if (this.screen === 'shop') this.resumeGame();
      else this.openShop();
      return;
    }

    if (e.code === 'KeyN' && (this.screen === 'playing' || this.screen === 'npc' || this.screen === 'inventory')) {
      if (this.screen === 'npc') this.resumeGame();
      else this.openNpcMenu();
      return;
    }

    if (this.screen !== 'playing') return;

    const hotbarSlotIdx = getHotbarSlotIndexFromKeyCode(e.code);
    if (hotbarSlotIdx >= 0) {
      const targetWeapon = this.equippedHotbar[hotbarSlotIdx];
      if (targetWeapon && this.ownedWeapons[targetWeapon]) {
        this.equipWeapon(targetWeapon);
      }
      return;
    }

    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) this.toggleMinimapExpanded();
    } else if (e.code === 'KeyR') this.startReload();
    else if (e.code === 'KeyC') {
      if (!e.repeat) {
        if (this.deployPreview) {
          this.cancelDeployPreview();
          this.emitHud();
        } else {
          this.cAdsDownAt = performance.now();
          this.cAdsWasActive = this.isAds;
          this.isAds = !this.isAds;
          this.emitHud();
        }
      }
    } else if (e.code === 'KeyM') this.toggleDeployPreview('healingTurret');
    else if (e.code === 'KeyG') this.throwGrenade();
    else if (e.code === 'KeyE') this.interactNearestDoor();
    else if (e.code === 'KeyU') this.upgradeNearestDoor();
    else if (e.code === 'KeyV') this.toggleDeployPreview('mine');
    else if (e.code === 'KeyJ') this.toggleDeployPreview('turret');
    else if (e.code === 'KeyO') this.toggleDeployPreview('barricade');
    else if (e.code === 'KeyQ') this.activateEquippedAbility();
    else if (e.code === 'KeyY') this.tryUseMysteryBox();
    else if (e.code === 'KeyZ') this.triggerMeleeShove();
    else if (e.code === 'KeyX') this.triggerOrbitalEmp();
    else if (e.code === 'KeyK') {
      if (!e.repeat) this.setRushButtonHeld(true);
    } else if (e.code === 'KeyF') {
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
    if (e.code === 'KeyK') this.setRushButtonHeld(false);
    if (e.code === 'KeyC') {
      if (!this.cAdsWasActive && this.isAds && performance.now() - this.cAdsDownAt >= 280) {
        this.isAds = false;
        this.emitHud();
      }
    }
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.mouseDown = false;
    this.fFireDown = false;
    this.kHoldActive = false;
    this.kHoldTimer = 0;
    this.mobileFireDown = false;
    this.mobileSprintDown = false;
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
    this.mobileSprintDown = false;
    this.mobileReviveDown = false;
    this.refreshGraphicsProfile();
    this.refreshAllPlayerModels();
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
      this.refreshGraphicsProfile();
      this.refreshAllPlayerModels();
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
    if (this.isAllDownedAwaitingAdmin() && this.canUseDevTools()) return;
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
    if (this.screen !== 'playing' || this.devPanelOpen) {
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.hasLastMouse = true;
      return;
    }
    const sens = this.isAds ? 0.0014 : 0.0022;
    let dmx = 0;
    let dmy = 0;
    if (this.pointerLocked) {
      if (
        performance.now() >= this.pointerLockIgnoreUntil &&
        Math.abs(e.movementX) <= 260 &&
        Math.abs(e.movementY) <= 260
      ) {
        dmx = e.movementX;
        dmy = e.movementY;
        const dYaw = -dmx * sens;
        const prevPitch = this.pitch;
        this.yaw += dYaw;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dmy * sens, -Math.PI / 2 + 0.08, Math.PI / 2 - 0.08);
        compensateRecoil(this.recoilState, this.pitch - prevPitch, dYaw);
      }
    } else if (this.dragLooking || e.buttons === 1 || e.target === this.renderer.domElement) {
      if (this.hasLastMouse) {
        const rawDx = e.clientX - this.lastMouseX;
        const rawDy = e.clientY - this.lastMouseY;
        if (Math.abs(rawDx) < 140 && Math.abs(rawDy) < 140) {
          dmx = rawDx * 1.45;
          dmy = rawDy * 1.45;
          const dYaw = -dmx * sens;
          const prevPitch = this.pitch;
          this.yaw += dYaw;
          this.pitch = THREE.MathUtils.clamp(this.pitch - dmy * sens, -Math.PI / 2 + 0.08, Math.PI / 2 - 0.08);
          compensateRecoil(this.recoilState, this.pitch - prevPitch, dYaw);
        }
      }
    }
    const swayScale = this.isAds ? 0.00018 : 0.00055;
    this.weaponSwayX = THREE.MathUtils.clamp(this.weaponSwayX - dmx * swayScale, -0.045, 0.045);
    this.weaponSwayY = THREE.MathUtils.clamp(this.weaponSwayY + dmy * swayScale, -0.035, 0.035);
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.hasLastMouse = true;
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
    this.hasLastMouse = false;
    if (!wasLocked && this.pointerLocked) {
      this.pointerLockIgnoreUntil = performance.now() + 80;
    }
    if (
      wasLocked &&
      !this.pointerLocked &&
      this.screen === 'playing' &&
      !this.isMobile &&
      !this.docsCoverActive &&
      !this.devPanelOpen &&
      !this.chatTyping &&
      !(this.isAllDownedAwaitingAdmin() && this.canUseDevTools()) &&
      !(this.isCoopActive() && this.coopState.pausedBy)
    ) {
      this.togglePause();
      return;
    }
    this.emitHud();
  };

  private orientationResizeTimerId: number | null = null;

  private onOrientationChange = (): void => {
    this.onResize();
    if (this.orientationResizeTimerId !== null) {
      window.clearTimeout(this.orientationResizeTimerId);
    }
    this.orientationResizeTimerId = window.setTimeout(() => {
      this.orientationResizeTimerId = null;
      if (!this.disposed) this.onResize();
    }, 140);
  };

  private onResize = (): void => {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.containerW = w;
    this.containerH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    if (this.controlMode === 'auto') {
      const detected = detectIsMobileDevice();
      if (detected !== this.isMobile) {
        this.isMobile = detected;
        if (this.isMobile) this.exitPointerLock();
        this.refreshGraphicsProfile();
        this.refreshAllPlayerModels();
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
    window.addEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    if (this.swGlTimerId !== null) {
      window.clearTimeout(this.swGlTimerId);
      this.swGlTimerId = null;
    }
    if (this.orientationResizeTimerId !== null) {
      window.clearTimeout(this.orientationResizeTimerId);
      this.orientationResizeTimerId = null;
    }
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
    window.removeEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.clearEntities();
    for (const bucket of this.zombieRigPool.values()) {
      for (let i = 0; i < bucket.length; i++) {
        disposeObjectSafe(bucket[i].group);
      }
    }
    this.zombieRigPool.clear();
    this.zombieRigPoolTotal = 0;
    this.cancelDeployPreview();
    this.weaponRig?.dispose?.();
    this.npcWeaponRig?.dispose?.();
    disposeObjectSafe(this.scene);
    this.sharedEngineGeos.forEach((g) => g.dispose());
    this.sharedEngineMats.forEach((m) => m.dispose());
    this.particleInstMat.dispose();
    this.particleMatCache.clear();
    this.healingTurretFlowFields.clear();
    this.sfx.dispose();
    this.net.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
