import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowRight,
  Award,
  Bomb,
  Check,
  Cloud,
  CloudCheck,
  Coins,
  Copy,
  Cpu,
  Crosshair,
  Crown,
  ExternalLink,
  Eye,
  Flame,
  FlaskConical,
  HeartPulse,
  Loader2,
  Lock,
  LogOut,
  Map as MapIcon,
  Maximize2,
  Monitor,
  Package,
  Palette,
  Play,
  RotateCcw,
  Save,
  Settings,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
  Trophy,
  UserRound,
  Users,
  Volume2,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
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
  CAMO_ORDER,
  CamoId,
  CamoRarity,
  CAMOS,
  ControlMode,
  CoopLeaderboardEntry,
  CoopLeaderboardSortKey,
  DEFAULT_UI_SCALE,
  getPlayerTitleDef,
  getUnlockedPlayerTitles,
  getWeaponMasteryProgress,
  getWeaponMasteryRank,
  HudSnapshot,
  isAdminDeveloper,
  isPlayerTitleUnlocked,
  isTesterPlayer,
  LeaderboardEntry,
  LeaderboardSortKey,
  MAP_NAMES,
  MAX_EQUIPPED_TITLES,
  MAX_SAVED_RUNS,
  NPC_ARMOR_SHOP,
  NPC_UNLOCK_COST,
  NpcUpgradeStat,
  OnlinePlayerEntry,
  OnlinePlayerStatus,
  PersistentStats,
  PLAYER_TITLE_ORDER,
  PLAYER_TITLES,
  PlayerProfileData,
  PlayerTitleId,
  PlayerTitleRarity,
  sanitizePlayerTitles,
  SavedRunSnapshot,
  ShopTab,
  UiScaleSettings,
  UpgradeStat,
  WEAPON_MASTERY_RANKS,
  WeaponMasteryRankDef,
  WEAPON_ORDER,
  WeaponId,
  WEAPONS,
} from '../game/config';
import { DeadZoneEngine } from '../game/engine';
import { buildWeaponViewmodel, WeaponViewRig } from '../game/models';
import { isEmbeddedIframe, launchFullScreenGame, preloadStandaloneBundle, getLastBlobUrl } from '../utils/fullscreenTab';
import { AdminDevBadge } from './AdminDevBadge';
import { AdminDevMenu } from './AdminDevMenu';
import { PlayerTitleBadge, PlayerTitleBadges } from './PlayerTitleBadge';
import { TesterBadge } from './TesterBadge';
import { BugFixesModal, UpdateBanner, UpdateNotesModal } from './UpdateNotes';

interface ModalsProps {
  hud: HudSnapshot;
  engine: DeadZoneEngine | null;
  uiScale: UiScaleSettings;
  customizingMobileHud: boolean;
  profile: PlayerProfileData | null;
  isGuest: boolean;
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  coopLeaderboard: CoopLeaderboardEntry[];
  coopLeaderboardLoading: boolean;
  onlinePlayers: OnlinePlayerEntry[];
  selfOnlineUid: string | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  saveError?: string | null;
  onUpdateUiScale: (next: UiScaleSettings) => void;
  onOpenCustomizer: () => void;
  onToggleDocsCover: () => void;
  onSaveProgressNow: (includeSavedRun?: boolean, contextLabel?: string) => Promise<boolean>;
  onContinueSavedRun: (saved: SavedRunSnapshot) => void;
  onDeleteSavedRun: (saveId: string) => Promise<void>;
  onStartFreshSoloRun: () => void;
  onSignOut: () => Promise<void>;
  onOpenAuthGate: () => void;
  onRemoveLeaderboardScore: (targetUid: string) => Promise<void>;
  onRemoveCoopLeaderboardEntry: (runId: string) => Promise<void>;
  onEquipTitles: (titleIds: PlayerTitleId[]) => Promise<boolean>;
}


const UI_PRESETS: Array<{ label: string; value: number }> = [
  { label: 'XS', value: 0.75 },
  { label: 'S', value: 0.85 },
  { label: '100%', value: 1.0 },
  { label: 'L', value: 1.15 },
  { label: 'XL', value: 1.3 },
];

const MenuSizeStepper: React.FC<{
  uiScale: UiScaleSettings;
  onUpdateUiScale: (next: UiScaleSettings) => void;
}> = ({ uiScale, onUpdateUiScale }) => {
  const effectivePct = Math.round(uiScale.overallScale * uiScale.menuScale * 100);
  return (
    <div
      data-keep-mobile="true"
      className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 px-1.5 py-1"
      title="Resize Menu"
    >
      <span className="px-1 font-display text-[9px] font-bold tracking-wider text-slate-400">UI</span>
      <button
        type="button"
        onClick={() => onUpdateUiScale({ ...uiScale, menuScale: Number((uiScale.menuScale - 0.08).toFixed(2)) })}
        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-700 bg-slate-900 font-display text-xs font-black text-slate-200 hover:border-amber-400 hover:text-amber-300"
      >
        -
      </button>
      <button
        type="button"
        onClick={() => onUpdateUiScale({ ...uiScale, menuScale: 1.0 })}
        title="Click to reset Menu Scale to 100%"
        className="min-w-[38px] cursor-pointer text-center font-mono text-[10px] font-bold text-amber-300 hover:text-white"
      >
        {effectivePct}%
      </button>
      <button
        type="button"
        onClick={() => onUpdateUiScale({ ...uiScale, menuScale: Number((uiScale.menuScale + 0.08).toFixed(2)) })}
        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-700 bg-slate-900 font-display text-xs font-black text-slate-200 hover:border-amber-400 hover:text-amber-300"
      >
        +
      </button>
    </div>
  );
};

const UiSizePanel: React.FC<{
  uiScale: UiScaleSettings;
  onUpdateUiScale: (next: UiScaleSettings) => void;
  compact?: boolean;
}> = ({ uiScale, onUpdateUiScale, compact = false }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      data-keep-mobile="true"
      className={`${compact ? 'mt-3' : 'mt-3 sm:mt-4'} rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-left`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-amber-300" />
          <div>
            <div className="font-display text-[10px] font-black tracking-wider text-slate-200">
              UI & MENU SIZE
            </div>
            <div className="text-[10px] text-slate-400">
              Overall <span className="font-mono text-amber-300">{Math.round(uiScale.overallScale * 100)}%</span> • Menus{' '}
              <span className="font-mono text-sky-300">{Math.round(uiScale.menuScale * 100)}%</span> • HUD{' '}
              <span className="font-mono text-emerald-300">{Math.round(uiScale.hudScale * 100)}%</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {UI_PRESETS.map((p) => {
            const active =
              Math.abs(uiScale.overallScale - p.value) < 0.03 &&
              Math.abs(uiScale.menuScale - 1.0) < 0.03 &&
              Math.abs(uiScale.hudScale - 1.0) < 0.03;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() =>
                  onUpdateUiScale({
                    ...uiScale,
                    overallScale: p.value,
                    menuScale: 1.0,
                    hudScale: 1.0,
                  })
                }
                className={`cursor-pointer rounded-md border px-2 py-1 font-display text-[9px] font-black transition ${
                  active
                    ? 'border-amber-400 bg-amber-400 text-slate-950'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                {p.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="cursor-pointer rounded-md border border-sky-500/60 bg-sky-500/15 px-2 py-1 font-display text-[9px] font-black text-sky-200 hover:bg-sky-500/25"
          >
            {expanded ? 'HIDE' : 'CUSTOMIZE'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-2.5 space-y-2 border-t border-slate-800/90 pt-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-[10px] font-bold">
                <span className="text-amber-300">OVERALL UI</span>
                <span className="font-mono text-white">{Math.round(uiScale.overallScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={65}
                max={135}
                value={Math.round(uiScale.overallScale * 100)}
                onChange={(e) => onUpdateUiScale({ ...uiScale, overallScale: Number(e.target.value) / 100 })}
                className="mt-0.5 w-full accent-amber-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[10px] font-bold">
                <span className="text-sky-300">MENUS & SHOP</span>
                <span className="font-mono text-white">{Math.round(uiScale.menuScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={70}
                max={135}
                value={Math.round(uiScale.menuScale * 100)}
                onChange={(e) => onUpdateUiScale({ ...uiScale, menuScale: Number(e.target.value) / 100 })}
                className="mt-0.5 w-full accent-sky-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[10px] font-bold">
                <span className="text-emerald-300">IN-GAME HUD</span>
                <span className="font-mono text-white">{Math.round(uiScale.hudScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={65}
                max={140}
                value={Math.round(uiScale.hudScale * 100)}
                onChange={(e) => onUpdateUiScale({ ...uiScale, hudScale: Number(e.target.value) / 100 })}
                className="mt-0.5 w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[10px] font-bold">
                <span className="text-rose-300">CROSSHAIR</span>
                <span className="font-mono text-white">{Math.round(uiScale.crosshairScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={60}
                max={180}
                value={Math.round(uiScale.crosshairScale * 100)}
                onChange={(e) => onUpdateUiScale({ ...uiScale, crosshairScale: Number(e.target.value) / 100 })}
                className="mt-0.5 w-full accent-rose-400"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onUpdateUiScale({ ...DEFAULT_UI_SCALE })}
              className="cursor-pointer rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 font-display text-[9px] font-black text-slate-300 hover:border-rose-400 hover:text-rose-200"
            >
              RESET ALL UI SIZES
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const UPGRADE_LABELS: Array<{ key: UpgradeStat; label: string; railLabel?: string; accent: string }> = [
  { key: 'damage', label: 'DMG', accent: 'bg-amber-400' },
  { key: 'fireRate', label: 'RATE', railLabel: 'CHG', accent: 'bg-fuchsia-400' },
  { key: 'magSize', label: 'MAG', accent: 'bg-orange-400' },
  { key: 'reloadTime', label: 'RLD', accent: 'bg-sky-400' },
  { key: 'recoil', label: 'REC', accent: 'bg-emerald-400' },
];

const WEAPON_CLASS_TAG: Record<WeaponId, string> = {
  p17: 'SIDEARM',
  deagle: 'HAND CANNON',
  carbine: 'CARBINE',
  smg: 'SMG',
  shotgun: 'SHOTGUN',
  rifle: 'ASSAULT',
  autoshotgun: 'AUTO SHOTGUN',
  sniper: 'RAIL SNIPER',
  lmg: 'HEAVY LMG',
  rpg: 'LAUNCHER',
  railgun: 'PROTOTYPE',
};

const CAMO_RARITY_STYLE: Record<CamoRarity, string> = {
  standard: 'border-slate-600/80 bg-slate-800/80 text-slate-300',
  tactical: 'border-sky-500/60 bg-sky-500/15 text-sky-300',
  spec_ops: 'border-rose-500/60 bg-rose-500/15 text-rose-300',
  animated: 'border-fuchsia-500/60 bg-fuchsia-500/15 text-fuchsia-300',
  mastery: 'border-amber-400/75 bg-amber-500/20 text-amber-300',
};

const camoSwatchGradient = (c: { primaryHex: string; secondaryHex: string; accentHex: string }) =>
  `linear-gradient(135deg, ${c.primaryHex} 0%, ${c.secondaryHex} 52%, ${c.accentHex} 100%)`;

const CamoPreviewStage: React.FC<{
  weaponId: WeaponId;
  camoId: CamoId;
  autoSpin: boolean;
  pulseSeq: number;
}> = ({ weaponId, camoId, autoSpin, pulseSeq }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const autoSpinRef = useRef(autoSpin);
  autoSpinRef.current = autoSpin;
  const firePulseRef = useRef(0);

  useEffect(() => {
    if (pulseSeq > 0) firePulseRef.current = 1.0;
  }, [pulseSeq]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const w = Math.max(300, el.clientWidth || 520);
    const h = Math.max(200, el.clientHeight || 240);
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.04, 30);
    camera.position.set(0, 0.09, 0.85);
    camera.lookAt(0, 0, 0);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.3);
    keyLight.position.set(1.8, 2.2, 2.4);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
    rimLight.position.set(-2.0, 1.2, -1.8);
    const underLight = new THREE.PointLight(0xf59e0b, 1.2, 4);
    underLight.position.set(0.3, -0.6, 0.7);
    scene.add(new THREE.AmbientLight(0xffffff, 0.35), keyLight, rimLight, underLight);

    // Subtle grounded turntable ring
    const ringGeo = new THREE.RingGeometry(0.24, 0.275, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(CAMOS[camoId].accentHex || '#38bdf8'),
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = -0.175;
    scene.add(ringMesh);

    const turntable = new THREE.Group();
    scene.add(turntable);

    const rig: WeaponViewRig = buildWeaponViewmodel(weaponId, true, camoId);
    // Align weapon profile laterally along X-axis and center via bounding box
    rig.root.rotation.y = Math.PI / 2;
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z, 0.25);
    const fitScale = 0.68 / maxDim;
    rig.root.scale.setScalar(fitScale);
    rig.root.position.set(-center.x * fitScale, -center.y * fitScale, -center.z * fitScale);
    turntable.add(rig.root);
    turntable.rotation.set(0.1, -0.45, 0);

    let dragActive = false;
    let lastX = 0;
    let lastY = 0;
    let rotY = -0.45;
    let rotX = 0.1;

    const dom = renderer.domElement;
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.display = 'block';
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';

    const onDown = (e: PointerEvent) => {
      dragActive = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.style.cursor = 'grabbing';
      dom.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragActive) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      rotY += dx * 0.011;
      rotX = THREE.MathUtils.clamp(rotX + dy * 0.008, -0.75, 0.75);
    };
    const onUp = () => {
      dragActive = false;
      dom.style.cursor = 'grab';
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!renderer || !el) return;
            const nw = Math.max(260, el.clientWidth);
            const nh = Math.max(180, el.clientHeight);
            camera.aspect = nw / nh;
            camera.updateProjectionMatrix();
            renderer.setSize(nw, nh);
          })
        : null;
    ro?.observe(el);

    let rafId = 0;
    let lastNow = performance.now();
    const startNow = lastNow;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const elapsed = (now - startNow) * 0.001;

      if (!dragActive && autoSpinRef.current) {
        rotY += dt * 0.65;
      }
      if (firePulseRef.current > 0) {
        firePulseRef.current = Math.max(0, firePulseRef.current - dt * 2.4);
      }

      turntable.rotation.y = rotY;
      turntable.rotation.x = rotX;
      turntable.position.y = Math.sin(elapsed * 2.1) * 0.014;
      rig.updateCamo?.(elapsed, firePulseRef.current);
      ringMesh.rotation.z = elapsed * 0.35;

      renderer?.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      rig.dispose?.();
      ringGeo.dispose();
      ringMat.dispose();
      envRT.dispose();
      renderer?.dispose();
    };
  }, [weaponId, camoId]);

  return (
    <div
      ref={mountRef}
      className="relative h-52 w-full overflow-hidden rounded-xl border border-slate-700/80 bg-[radial-gradient(ellipse_at_center,rgba(30,41,59,0.92)_0%,rgba(2,6,23,0.98)_72%)] sm:h-60"
    />
  );
};

export const Modals: React.FC<ModalsProps> = ({
  hud,
  engine,
  uiScale,
  customizingMobileHud,
  profile,
  isGuest,
  leaderboard,
  leaderboardLoading,
  coopLeaderboard,
  coopLeaderboardLoading,
  onlinePlayers,
  selfOnlineUid,
  saveStatus,
  saveError,
  onUpdateUiScale,
  onOpenCustomizer,
  onToggleDocsCover,
  onSaveProgressNow,
  onContinueSavedRun,
  onDeleteSavedRun,
  onStartFreshSoloRun,
  onSignOut,
  onOpenAuthGate,
  onRemoveLeaderboardScore,
  onRemoveCoopLeaderboardEntry,
  onEquipTitles,
}) => {
  const embedded = useMemo(() => isEmbeddedIframe(), []);
  const [launchStatus, setLaunchStatus] = useState<'idle' | 'opened' | 'blocked'>('idle');
  const [callsign, setCallsign] = useState(() => profile?.displayName || hud.coop.selfName || 'SWAT-1');
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [leaderboardMode, setLeaderboardMode] = useState<'solo' | 'coop'>('solo');
  const [leaderboardSort, setLeaderboardSort] = useState<LeaderboardSortKey>('bestScore');
  const [coopLeaderboardSort, setCoopLeaderboardSort] = useState<CoopLeaderboardSortKey>('combinedScore');
  const [removingLeaderboardUid, setRemovingLeaderboardUid] = useState<string | null>(null);
  const [confirmRemoveLeaderboardUid, setConfirmRemoveLeaderboardUid] = useState<string | null>(null);
  const [removingCoopRunId, setRemovingCoopRunId] = useState<string | null>(null);
  const [confirmRemoveCoopRunId, setConfirmRemoveCoopRunId] = useState<string | null>(null);
  const [leaderboardFeedback, setLeaderboardFeedback] = useState<string | null>(null);
  const [manualSaveFlash, setManualSaveFlash] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [savingAndLeaving, setSavingAndLeaving] = useState(false);
  const manualSaveTimerRef = useRef<number | null>(null);
  const [confirmDeleteSaveId, setConfirmDeleteSaveId] = useState<string | null>(null);
  const [titlePickerOpen, setTitlePickerOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [bugFixesModalOpen, setBugFixesModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [equippingTitleKey, setEquippingTitleKey] = useState<string | null>(null);

  const effectiveTitleStats = useMemo<PersistentStats>(() => {
    const pStats = profile?.stats;
    const hStats = hud.stats;
    const weaponKills = { ...(pStats?.weaponKills || {}), ...(hStats.weaponKills || {}) };
    const weaponHeadshots = { ...(pStats?.weaponHeadshots || {}), ...(hStats.weaponHeadshots || {}) };
    for (const wid of WEAPON_ORDER) {
      weaponKills[wid] = Math.max(pStats?.weaponKills?.[wid] ?? 0, hStats.weaponKills?.[wid] ?? 0);
      weaponHeadshots[wid] = Math.max(pStats?.weaponHeadshots?.[wid] ?? 0, hStats.weaponHeadshots?.[wid] ?? 0);
    }
    return {
      bestScore: Math.max(pStats?.bestScore ?? 0, hStats.bestScore ?? 0),
      bestWave: Math.max(pStats?.bestWave ?? 1, hStats.bestWave ?? 1),
      bestKills: Math.max(pStats?.bestKills ?? 0, hStats.bestKills ?? 0),
      totalKills: Math.max(pStats?.totalKills ?? 0, hStats.totalKills ?? 0),
      gamesPlayed: Math.max(pStats?.gamesPlayed ?? 0, hStats.gamesPlayed ?? 0),
      weaponKills,
      weaponHeadshots,
    };
  }, [profile?.stats, hud.stats]);

  const unlockedTitleIds = useMemo(
    () => getUnlockedPlayerTitles(effectiveTitleStats, profile?.camos),
    [effectiveTitleStats, profile?.camos]
  );

  const equippedTitleIds = useMemo(
    () => sanitizePlayerTitles(profile?.equippedTitles, profile?.equippedTitle),
    [profile?.equippedTitles, profile?.equippedTitle]
  );

  const handleUpdateTitles = async (nextTitles: PlayerTitleId[], busyKey: string) => {
    if (!profile || equippingTitleKey !== null) return;
    setEquippingTitleKey(busyKey);
    try {
      await onEquipTitles(sanitizePlayerTitles(nextTitles));
    } finally {
      setEquippingTitleKey(null);
    }
  };

  useEffect(() => {
    return () => {
      if (manualSaveTimerRef.current !== null) {
        window.clearTimeout(manualSaveTimerRef.current);
        manualSaveTimerRef.current = null;
      }
    };
  }, []);

  const triggerManualSave = async (includeSavedRun = true, contextLabel?: string) => {
    if (manualSaveTimerRef.current !== null) {
      window.clearTimeout(manualSaveTimerRef.current);
      manualSaveTimerRef.current = null;
    }
    setManualSaveFlash('saving');
    let ok = false;
    try {
      ok = await onSaveProgressNow(includeSavedRun, contextLabel);
    } catch {
      ok = false;
    }
    setManualSaveFlash(ok ? 'saved' : 'error');
    manualSaveTimerRef.current = window.setTimeout(() => {
      manualSaveTimerRef.current = null;
      setManualSaveFlash('idle');
    }, ok ? 2400 : 3400);
  };
  const [deletingSaveId, setDeletingSaveId] = useState<string | null>(null);
  const [camoWeaponId, setCamoWeaponId] = useState<WeaponId>(hud.currentWeapon);
  const [previewCamoId, setPreviewCamoId] = useState<CamoId>(() => hud.weaponCamos[hud.currentWeapon] ?? 'default');
  const [camoAutoSpin, setCamoAutoSpin] = useState(true);
  const [camoPulseSeq, setCamoPulseSeq] = useState(0);

  const [selectedSquadForCodeEntry, setSelectedSquadForCodeEntry] = useState<{
    hostName: string;
    wave: number;
    status: OnlinePlayerStatus;
  } | null>(null);
  const [promptedCode, setPromptedCode] = useState('');
  const [promptCodeError, setPromptCodeError] = useState<string | null>(null);

  const viewerIsAdminDev = Boolean(
    (profile && isAdminDeveloper(profile.usernameKey || profile.displayName)) || hud.isAdminDev
  );

  const handleJoinSquadWithPromptedCode = () => {
    const clean = promptedCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) {
      setPromptCodeError('Enter a valid 4-8 character room code.');
      return;
    }
    if (!engine) return;
    engine.joinCoopRoom(clean, profile?.displayName || callsign);
    setSelectedSquadForCodeEntry(null);
    setPromptedCode('');
    setPromptCodeError(null);
  };

  const handleConfirmRemoveLeaderboardScore = async (entry: LeaderboardEntry) => {
    setRemovingLeaderboardUid(entry.uid);
    setLeaderboardFeedback(null);
    try {
      await onRemoveLeaderboardScore(entry.uid);
      const isSelf = profile?.uid === entry.uid;
      setLeaderboardFeedback(
        isSelf
          ? 'Your leaderboard record was cleared. Play again anytime to set a new rank!'
          : `Removed ${entry.displayName}'s current score from the leaderboard. They can re-enter anytime by scoring points again.`
      );
      setConfirmRemoveLeaderboardUid(null);
    } catch (err) {
      setLeaderboardFeedback(err instanceof Error ? err.message : 'Could not clear leaderboard score.');
    } finally {
      setRemovingLeaderboardUid(null);
    }
  };

  const handleConfirmRemoveCoopEntry = async (entry: CoopLeaderboardEntry) => {
    setRemovingCoopRunId(entry.id);
    setLeaderboardFeedback(null);
    try {
      await onRemoveCoopLeaderboardEntry(entry.id);
      setLeaderboardFeedback(
        `Removed ${entry.hostName}'s ${entry.playerCount}-player Co-op squad record from the Co-op Leaderboard.`
      );
      setConfirmRemoveCoopRunId(null);
    } catch (err) {
      setLeaderboardFeedback(err instanceof Error ? err.message : 'Could not remove Co-op squad record.');
    } finally {
      setRemovingCoopRunId(null);
    }
  };

  const savedRunsList: SavedRunSnapshot[] = useMemo(() => {
    if (!profile) return [];
    if (Array.isArray(profile.savedRuns) && profile.savedRuns.length > 0) return profile.savedRuns;
    return profile.savedRun ? [profile.savedRun] : [];
  }, [profile]);

  const formatSavedTimestamp = (iso: string): string => {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  useEffect(() => {
    if (profile?.displayName) {
      setCallsign(profile.displayName);
    }
  }, [profile?.displayName]);

  const sortedLeaderboard = useMemo(() => {
    return [...leaderboard].sort((a, b) => {
      if (b[leaderboardSort] !== a[leaderboardSort]) return b[leaderboardSort] - a[leaderboardSort];
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      if (b.bestWave !== a.bestWave) return b.bestWave - a.bestWave;
      return b.bestKills - a.bestKills;
    });
  }, [leaderboard, leaderboardSort]);

  const sortedCoopLeaderboard = useMemo(() => {
    return [...coopLeaderboard].sort((a, b) => {
      if (b[coopLeaderboardSort] !== a[coopLeaderboardSort]) return b[coopLeaderboardSort] - a[coopLeaderboardSort];
      if (b.combinedScore !== a.combinedScore) return b.combinedScore - a.combinedScore;
      if (b.wave !== a.wave) return b.wave - a.wave;
      return b.combinedKills - a.combinedKills;
    });
  }, [coopLeaderboard, coopLeaderboardSort]);

  const showSoloActionCol = useMemo(
    () => viewerIsAdminDev || Boolean(profile && sortedLeaderboard.some((e) => e.uid === profile.uid)),
    [viewerIsAdminDev, profile, sortedLeaderboard]
  );

  useEffect(() => {
    setCamoWeaponId(hud.currentWeapon);
    setPreviewCamoId(hud.weaponCamos[hud.currentWeapon] ?? 'default');
  }, [hud.currentWeapon, hud.shopTab]);

  useEffect(() => {
    if (embedded) {
      void preloadStandaloneBundle();
    }
  }, [embedded]);

  useEffect(() => {
    if (hud.screen !== 'menu' && hud.screen !== 'paused' && settingsModalOpen) {
      setSettingsModalOpen(false);
    }
  }, [hud.screen, settingsModalOpen]);

  useEffect(() => {
    if (!settingsModalOpen || (hud.screen !== 'menu' && hud.screen !== 'paused') || customizingMobileHud) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setSettingsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [settingsModalOpen, hud.screen, customizingMobileHud]);

  if (!engine || customizingMobileHud) return null;

  const selfCoopPlayer = hud.coop.players.find((p) => p.id === hud.coop.selfId) ?? null;

  const handleCopyRoomCode = () => {
    if (!hud.coop.roomCode) return;
    try {
      void navigator.clipboard?.writeText(hud.coop.roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const menuCardStyle: React.CSSProperties =
    uiScale.menuScale === 1
      ? {}
      : {
          transform: `scale(${uiScale.menuScale})`,
          transformOrigin: 'center center',
          maxWidth: `calc(96vw / ${uiScale.menuScale})`,
          maxHeight: `calc(92vh / ${uiScale.menuScale})`,
        };

  const handleOpenFullScreen = (forceNewTab = false) => {
    const result = launchFullScreenGame(forceNewTab);
    if (result === 'tab-opened') {
      setLaunchStatus('opened');
    } else if (result === 'blocked') {
      setLaunchStatus('blocked');
    }
  };

  return (
    <>
      {/* MAIN MENU */}
      {hud.screen === 'menu' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/88 p-3 sm:p-4">
          <div
            style={menuCardStyle}
            className="custom-scroll max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 p-4 shadow-2xl sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 sm:pb-4">
              <div>
                <h1 className="font-display text-2xl font-black tracking-wider text-rose-500 sm:text-3xl">DEAD ZONE 3D</h1>
                <p className="text-xs text-slate-400 sm:text-sm">
                  3 Sectors • 11 Upgradeable Weapons • Boss Waves • AI Squad Mate
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => engine.setMusicEnabled(!hud.musicEnabled)}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold ${
                    hud.musicEnabled
                      ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700 bg-slate-800 text-slate-400'
                  }`}
                >
                  MUSIC: {hud.musicEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => engine.setSfxEnabled(!hud.sfxEnabled)}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold ${
                    hud.sfxEnabled
                      ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700 bg-slate-800 text-slate-400'
                  }`}
                >
                  SFX: {hud.sfxEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(true)}
                  className="cursor-pointer rounded-lg border border-amber-400/65 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
                >
                  UPDATES
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/65 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>SETTINGS</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleDocsCover}
                  className="cursor-pointer rounded-lg border border-blue-400/70 bg-blue-500/15 px-3 py-1.5 text-xs font-bold text-blue-200 hover:bg-blue-500/25"
                >
                  DOCS COVER
                </button>
              </div>
            </div>

            {/* Operator Profile Strip */}
            {profile ? (
              (() => {
                const profileIsAdminDev = isAdminDeveloper(profile.usernameKey || profile.displayName);
                const profileIsTester = !profileIsAdminDev && isTesterPlayer(profile.usernameKey || profile.displayName);
                return (
                  <div
                    className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                      profileIsAdminDev
                        ? 'admin-dev-row border-amber-400/75 shadow-[0_0_24px_rgba(250,204,21,0.18)]'
                        : profileIsTester
                          ? 'tester-row border-purple-400/75 shadow-[0_0_24px_rgba(168,85,247,0.22)]'
                          : 'border-emerald-500/40 bg-emerald-950/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                          profileIsAdminDev
                            ? 'border-amber-300/80 bg-amber-500/20 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                            : profileIsTester
                              ? 'border-purple-400/80 bg-purple-500/20 text-purple-300 shadow-[0_0_12px_rgba(192,132,252,0.5)]'
                              : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {profileIsAdminDev ? (
                          <Crown className="h-4 w-4" />
                        ) : profileIsTester ? (
                          <FlaskConical className="h-4 w-4" />
                        ) : (
                          <UserRound className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-display text-sm font-black tracking-wide ${
                              profileIsAdminDev ? 'text-amber-200' : profileIsTester ? 'text-purple-200' : 'text-white'
                            }`}
                          >
                            {profile.displayName}
                          </span>
                          {profileIsAdminDev && (
                            <>
                              <span className="text-xs text-slate-400">•</span>
                              <AdminDevBadge size="xs" />
                            </>
                          )}
                          {profileIsTester && (
                            <>
                              <span className="text-xs text-slate-400">•</span>
                              <TesterBadge size="xs" />
                            </>
                          )}
                          <PlayerTitleBadges
                            titleIds={profile.equippedTitles}
                            legacyTitleId={profile.equippedTitle}
                            size="xs"
                            dotClassName="text-xs text-slate-400"
                            onClick={() => setTitlePickerOpen(true)}
                            buttonTitle="Click to change your Operator Titles (up to 2)"
                          />
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              saveStatus === 'error'
                                ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            }`}
                          >
                            {saveStatus === 'saving' ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin text-sky-300" />
                                <span className="text-sky-200">SYNCING</span>
                              </>
                            ) : saveStatus === 'error' ? (
                              <>
                                <Cloud className="h-3 w-3" />
                                <span>SYNC ERROR</span>
                              </>
                            ) : (
                              <>
                                <CloudCheck className="h-3 w-3" />
                                <span>SAVED PROFILE</span>
                              </>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded border border-sky-400/50 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                            <Save className="h-3 w-3" />
                            <span>MY SAVED: {savedRunsList.length}</span>
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Games Played: {hud.stats.gamesPlayed} • Progress &amp; saves auto-synced to your account
                        </div>
                        {saveStatus === 'error' && saveError && (
                          <div className="mt-1 text-[10px] font-semibold text-rose-300">
                            Sync error: {saveError}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTitlePickerOpen(true)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/65 bg-cyan-500/15 px-2.5 py-1.5 font-display text-[10px] font-black text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.18)] transition hover:border-cyan-300 hover:bg-cyan-500/25 hover:text-white"
                      >
                        <Award className="h-3.5 w-3.5 text-cyan-300" />
                        <span>
                          TITLES ({unlockedTitleIds.length}/{PLAYER_TITLE_ORDER.length})
                        </span>
                      </button>
                      {profileIsAdminDev && hud.isAdminDev && (
                        <button
                          type="button"
                          onClick={() => engine.devTogglePanel(true)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300/80 bg-gradient-to-r from-amber-500/25 via-yellow-500/20 to-cyan-500/25 px-3 py-1.5 font-display text-[10px] font-black text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.3)] transition hover:brightness-115"
                        >
                          <Crown className="h-3.5 w-3.5 text-amber-300" />
                          <span>ADMIN DEV MENU</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onSignOut()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-display text-[10px] font-black text-slate-200 transition hover:border-rose-400/70 hover:bg-rose-950/50 hover:text-rose-200"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>SWITCH / SIGN OUT</span>
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : isGuest ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/20 px-3 py-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/50 bg-amber-500/15 text-amber-300">
                    <UserRound className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-black tracking-wide text-amber-200">
                        GUEST OPERATOR
                      </span>
                      <span className="rounded border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        UNRANKED
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Sign in or create a profile to save your progress &amp; rank on the Global Leaderboard
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenAuthGate}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-display text-[10px] font-black text-slate-950 transition hover:bg-emerald-400"
                >
                  <UserRound className="h-3.5 w-3.5" />
                  <span>SIGN IN / CREATE PROFILE</span>
                </button>
              </div>
            ) : null}

            {/* Latest Update Summary */}
            <UpdateBanner
              onOpenFullNotes={() => setUpdateModalOpen(true)}
              onOpenFullBugFixes={() => setBugFixesModalOpen(true)}
              className="mt-3"
            />

            {/* Wave 61 Huge Map Milestone Notice */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/55 bg-gradient-to-r from-amber-950/60 via-orange-950/45 to-slate-950 px-3.5 py-2.5 shadow-[0_0_20px_rgba(245,158,11,0.12)]">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-400/60 bg-amber-500/20 text-amber-300">
                  <MapIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-xs font-black tracking-wider text-amber-300">
                    HUGE NEW MAP AT WAVE 61: SHATTERED FRONTIER VALLEY
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-200">
                    Reach <span className="font-bold text-amber-300">Wave 61</span> in Solo or Co-op to unlock a massive{' '}
                    <span className="font-bold text-white">228m × 228m open valley</span> (4× arena size) with 4 overhead sky zip-lines, 8 jump pads, 10 barrels &amp; 5 traps.
                  </div>
                </div>
              </div>
              <div className="shrink-0 rounded-lg border border-amber-400/45 bg-slate-950/85 px-2.5 py-1 font-mono text-[10px] font-black text-amber-200">
                {hud.stats.bestWave >= 61
                  ? `UNLOCKED • BEST W${hud.stats.bestWave}`
                  : `BEST W${hud.stats.bestWave} • ${61 - hud.stats.bestWave} TO GO`}
              </div>
            </div>

            {/* Persistent Records */}
            <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:mt-3.5 sm:grid-cols-4">
              {[
                ['BEST WAVE', hud.stats.bestWave],
                ['HIGH SCORE', hud.stats.bestScore.toLocaleString()],
                ['BEST KILLS', hud.stats.bestKills],
                ['TOTAL KILLS', hud.stats.totalKills.toLocaleString()],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-xl border border-slate-800 bg-slate-950 p-2 sm:p-2.5">
                  <div className="text-[10px] font-bold tracking-wider text-slate-400">{label}</div>
                  <div className="mt-0.5 font-display text-base font-black text-amber-300 sm:text-lg">{val}</div>
                </div>
              ))}
            </div>

            {/* GLOBAL LEADERBOARD */}
            <div className="mt-3 rounded-xl border border-amber-500/40 bg-slate-950/90 p-3 sm:mt-4 sm:p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  {leaderboardMode === 'coop' ? (
                    <Users className="h-4 w-4 text-sky-400" />
                  ) : (
                    <Trophy className="h-4 w-4 text-amber-400" />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-display text-xs font-black tracking-wider ${
                          leaderboardMode === 'coop' ? 'text-sky-300' : 'text-amber-300'
                        }`}
                      >
                        {leaderboardMode === 'coop' ? 'CO-OP SQUADS LEADERBOARD' : 'GLOBAL LEADERBOARD'}
                      </span>
                      <div className="inline-flex items-center rounded-md border border-slate-700 bg-slate-900 p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setLeaderboardMode('solo');
                            setLeaderboardFeedback(null);
                          }}
                          className={`cursor-pointer rounded px-2 py-0.5 font-display text-[9px] font-black transition ${
                            leaderboardMode === 'solo'
                              ? 'bg-amber-400 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          SOLO ({sortedLeaderboard.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLeaderboardMode('coop');
                            setLeaderboardFeedback(null);
                          }}
                          className={`cursor-pointer rounded px-2 py-0.5 font-display text-[9px] font-black transition ${
                            leaderboardMode === 'coop'
                              ? 'bg-sky-400 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          CO-OP SQUADS ({sortedCoopLeaderboard.length})
                        </button>
                      </div>
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {leaderboardMode === 'coop'
                        ? 'Multi-player Co-op runs ranked by combined squad points, wave reached & every member’s independent stats'
                        : viewerIsAdminDev
                          ? 'Admin: Remove any entry or clear your own score — players can rejoin by scoring again'
                          : 'Best single-game records — clear your own entry anytime'}
                    </div>
                  </div>
                </div>
                {leaderboardMode === 'solo' ? (
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['bestScore', 'MAX PTS'],
                        ['bestWave', 'WAVE'],
                        ['bestKills', 'MAX KILLS'],
                      ] as Array<[LeaderboardSortKey, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setLeaderboardSort(key)}
                        className={`cursor-pointer rounded-md border px-2 py-1 font-display text-[10px] font-black transition ${
                          leaderboardSort === key
                            ? 'border-amber-400 bg-amber-400 text-slate-950'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['combinedScore', 'COMBINED PTS'],
                        ['wave', 'WAVE'],
                        ['combinedKills', 'COMBINED KILLS'],
                      ] as Array<[CoopLeaderboardSortKey, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setCoopLeaderboardSort(key)}
                        className={`cursor-pointer rounded-md border px-2 py-1 font-display text-[10px] font-black transition ${
                          coopLeaderboardSort === key
                            ? 'border-sky-400 bg-sky-400 text-slate-950'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {leaderboardFeedback && (
                <div className="mt-2 rounded-lg border border-amber-400/50 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200">
                  {leaderboardFeedback}
                </div>
              )}

              {leaderboardMode === 'solo' ? (
                <div className="custom-scroll mt-2 max-h-52 overflow-y-auto">
                  {leaderboardLoading ? (
                    <div className="py-5 text-center text-xs text-slate-400">Loading leaderboard rankings...</div>
                  ) : sortedLeaderboard.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      No operators ranked yet. Deploy and set the first record!
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800/80 text-[10px] font-bold tracking-wider text-slate-500">
                          <th className="py-1.5 pr-2 pl-1.5">RANK</th>
                          <th className="py-1.5 pr-2">OPERATOR</th>
                          <th className="py-1.5 pr-2 text-right">BEST WAVE</th>
                          <th className="py-1.5 pr-2 text-right">MAX POINTS</th>
                          <th className="py-1.5 pr-1.5 text-right">MAX KILLS</th>
                          {showSoloActionCol && (
                            <th className="py-1.5 pr-1.5 text-right">{viewerIsAdminDev ? 'ADMIN' : 'ACTION'}</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {sortedLeaderboard.slice(0, 25).map((entry, idx) => {
                          const isSelf = profile?.uid === entry.uid;
                          const canRemove = viewerIsAdminDev || isSelf;
                          const entryIsAdminDev = isAdminDeveloper(entry.usernameKey || entry.displayName);
                          const entryIsTester = !entryIsAdminDev && isTesterPlayer(entry.usernameKey || entry.displayName);
                          const rank = idx + 1;
                          const isConfirmingRemove = confirmRemoveLeaderboardUid === entry.uid;
                          const isRemovingEntry = removingLeaderboardUid === entry.uid;
                          return (
                            <tr
                              key={entry.uid}
                              className={
                                entryIsAdminDev
                                  ? 'admin-dev-row text-amber-50'
                                  : entryIsTester
                                    ? 'tester-row text-purple-50'
                                    : isSelf
                                      ? 'bg-emerald-500/15 text-emerald-100'
                                      : rank <= 3
                                        ? 'bg-amber-500/5 text-slate-100'
                                        : 'text-slate-300'
                              }
                            >
                              <td className="py-1.5 pr-2 pl-1.5 font-mono font-black">
                                {rank === 1 ? (
                                  <span className="inline-flex items-center gap-1 text-amber-300">
                                    <Crown className="h-3.5 w-3.5" />1
                                  </span>
                                ) : rank === 2 ? (
                                  <span className="text-slate-200">#2</span>
                                ) : rank === 3 ? (
                                  <span className="text-orange-300">#3</span>
                                ) : (
                                  <span className="text-slate-500">#{rank}</span>
                                )}
                              </td>
                              <td className="py-1.5 pr-2 font-display font-bold">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span
                                    className={`max-w-[130px] truncate ${
                                      entryIsAdminDev
                                        ? 'font-bold text-amber-200'
                                        : entryIsTester
                                          ? 'font-bold text-purple-200'
                                          : ''
                                    }`}
                                  >
                                    {entry.displayName}
                                  </span>
                                  {entryIsAdminDev && (
                                    <>
                                      <span className="text-slate-400">•</span>
                                      <AdminDevBadge size="xs" />
                                    </>
                                  )}
                                  {entryIsTester && (
                                    <>
                                      <span className="text-slate-400">•</span>
                                      <TesterBadge size="xs" />
                                    </>
                                  )}
                                  <PlayerTitleBadges
                                    titleIds={entry.equippedTitles}
                                    legacyTitleId={entry.equippedTitle}
                                    size="xs"
                                  />
                                  {isSelf && (
                                    <span className="rounded bg-emerald-500/25 px-1 py-0.5 font-mono text-[9px] font-black text-emerald-300">
                                      YOU
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-1.5 pr-2 text-right font-mono font-bold text-sky-300">
                                W{entry.bestWave}
                              </td>
                              <td className="py-1.5 pr-2 text-right font-mono font-bold text-amber-300">
                                {entry.bestScore.toLocaleString()}
                              </td>
                              <td className="py-1.5 pr-1.5 text-right font-mono font-bold text-emerald-300">
                                {entry.bestKills.toLocaleString()}
                              </td>
                              {showSoloActionCol && (
                                <td className="py-1.5 pr-1.5 text-right">
                                  {canRemove ? (
                                    isConfirmingRemove ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={isRemovingEntry}
                                          onClick={() => void handleConfirmRemoveLeaderboardScore(entry)}
                                          className="cursor-pointer rounded bg-rose-600 px-1.5 py-0.5 font-display text-[9px] font-black text-white hover:bg-rose-500 disabled:opacity-60"
                                        >
                                          {isRemovingEntry ? '...' : 'CONFIRM'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isRemovingEntry}
                                          onClick={() => setConfirmRemoveLeaderboardUid(null)}
                                          className="cursor-pointer rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5 font-display text-[9px] font-bold text-slate-300 hover:bg-slate-700"
                                        >
                                          NO
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        title={`Clear ${entry.displayName}'s current score from leaderboard`}
                                        onClick={() => setConfirmRemoveLeaderboardUid(entry.uid)}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-500/50 bg-rose-950/60 px-1.5 py-0.5 font-display text-[9px] font-black text-rose-200 transition hover:border-rose-400 hover:bg-rose-900/70 hover:text-white"
                                      >
                                        <Trash2 className="h-2.5 w-2.5" />
                                        <span>{isSelf ? 'CLEAR MINE' : 'REMOVE'}</span>
                                      </button>
                                    )
                                  ) : null}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div className="custom-scroll mt-2 max-h-64 space-y-2 overflow-y-auto pr-0.5">
                  {coopLeaderboardLoading ? (
                    <div className="py-5 text-center text-xs text-slate-400">Loading Co-op Squad records...</div>
                  ) : sortedCoopLeaderboard.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      No Co-op Squad runs recorded yet. Host a 2–4 player Co-op match and clear waves or save to rank your squad!
                    </div>
                  ) : (
                    sortedCoopLeaderboard.slice(0, 20).map((entry, idx) => {
                      const rank = idx + 1;
                      const isHostOwner = Boolean(profile && profile.uid === entry.hostUid);
                      const canRemoveCoop = viewerIsAdminDev || isHostOwner;
                      const isConfirmingCoop = confirmRemoveCoopRunId === entry.id;
                      const isRemovingCoop = removingCoopRunId === entry.id;
                      return (
                        <div
                          key={entry.id}
                          className={`rounded-lg border px-2.5 py-2 ${
                            rank === 1
                              ? 'border-amber-400/50 bg-amber-500/5'
                              : isHostOwner
                                ? 'border-sky-400/45 bg-sky-950/25'
                                : 'border-slate-800 bg-slate-900/65'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-black">
                                {rank === 1 ? (
                                  <span className="inline-flex items-center gap-1 text-amber-300">
                                    <Crown className="h-3.5 w-3.5" />#1
                                  </span>
                                ) : rank === 2 ? (
                                  <span className="text-slate-200">#2</span>
                                ) : rank === 3 ? (
                                  <span className="text-orange-300">#3</span>
                                ) : (
                                  <span className="text-slate-500">#{rank}</span>
                                )}
                              </span>
                              <span className="rounded border border-sky-400/50 bg-sky-500/15 px-1.5 py-0.5 font-display text-[9px] font-black text-sky-200">
                                {entry.playerCount} PLAYERS
                              </span>
                              <span className="font-mono text-[11px] font-black text-sky-300">
                                WAVE {entry.wave}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                ({MAP_NAMES[entry.mapStage]})
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-mono font-black text-amber-300">
                                {entry.combinedScore.toLocaleString()} COMBINED PTS
                              </span>
                              <span className="text-slate-600">•</span>
                              <span className="font-mono font-bold text-emerald-300">
                                {entry.combinedKills.toLocaleString()} KILLS
                              </span>
                              <span className="text-slate-600">•</span>
                              <span className="font-mono font-bold text-cyan-300">
                                {entry.combinedHeadshots.toLocaleString()} HS
                              </span>
                              {canRemoveCoop && (
                                isConfirmingCoop ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={isRemovingCoop}
                                      onClick={() => void handleConfirmRemoveCoopEntry(entry)}
                                      className="cursor-pointer rounded bg-rose-600 px-1.5 py-0.5 font-display text-[9px] font-black text-white hover:bg-rose-500 disabled:opacity-60"
                                    >
                                      {isRemovingCoop ? '...' : 'CONFIRM'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isRemovingCoop}
                                      onClick={() => setConfirmRemoveCoopRunId(null)}
                                      className="cursor-pointer rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5 font-display text-[9px] font-bold text-slate-300 hover:bg-slate-700"
                                    >
                                      NO
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    title="Remove Co-op squad record"
                                    onClick={() => setConfirmRemoveCoopRunId(entry.id)}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-500/50 bg-rose-950/60 px-1.5 py-0.5 font-display text-[9px] font-black text-rose-200 transition hover:border-rose-400 hover:bg-rose-900/70 hover:text-white"
                                  >
                                    <Trash2 className="h-2.5 w-2.5" />
                                    <span>REMOVE</span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {entry.players.map((p) => {
                              const pIsAdmin = isAdminDeveloper(p.usernameKey || p.name);
                              const pIsTester = !pIsAdmin && isTesterPlayer(p.usernameKey || p.name);
                              return (
                                <div
                                  key={`${entry.id}-${p.usernameKey}`}
                                  className="flex items-center justify-between gap-2 rounded border border-slate-800/80 bg-slate-950/75 px-2 py-1"
                                >
                                  <div className="flex min-w-0 flex-wrap items-center gap-1">
                                    <span
                                      className={`truncate font-display text-[10px] font-bold ${
                                        pIsAdmin
                                          ? 'text-amber-200'
                                          : pIsTester
                                            ? 'text-purple-200'
                                            : 'text-slate-100'
                                      }`}
                                    >
                                      {p.name}
                                    </span>
                                    {p.isHost && (
                                      <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono text-[8px] font-black text-sky-300">
                                        HOST
                                      </span>
                                    )}
                                    {pIsAdmin && <AdminDevBadge size="xs" />}
                                    {pIsTester && <TesterBadge size="xs" />}
                                    <PlayerTitleBadges titleIds={p.titleIds} size="xs" />
                                  </div>
                                  <div className="shrink-0 font-mono text-[10px] text-slate-300">
                                    <span className="font-bold text-amber-300">{p.score.toLocaleString()}</span>
                                    <span className="text-slate-500"> pts</span>
                                    <span className="mx-1 text-slate-600">|</span>
                                    <span className="font-bold text-emerald-300">{p.kills}</span>
                                    <span className="text-slate-500"> k</span>
                                    <span className="mx-1 text-slate-600">|</span>
                                    <span className="font-bold text-cyan-300">{p.headshots}</span>
                                    <span className="text-slate-500"> hs</span>
                                    <span className="mx-1 text-slate-600">|</span>
                                    <span className="text-yellow-300">${p.credits.toLocaleString()}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* MY SAVED MISSIONS (For Signed-In Operators & Co-op Host) */}
            {(!hud.coop.roomCode || hud.coop.isHost) && profile && (
              <div className="mt-3 rounded-xl border border-emerald-400/60 bg-emerald-950/25 p-3 shadow-lg sm:mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/25 pb-2">
                  <div className="flex items-center gap-2">
                    <Save className="h-4 w-4 text-emerald-300" />
                    <div>
                      <div className="font-display text-xs font-black tracking-wider text-emerald-300">
                        MY SAVED MISSIONS ({savedRunsList.length}/{MAX_SAVED_RUNS})
                      </div>
                      <div className="text-[10px] text-slate-300">
                        Continue any saved Solo or Co-op Host run • Dying deletes that run&apos;s save
                      </div>
                    </div>
                  </div>
                </div>

                {savedRunsList.length === 0 ? (
                  <div className="mt-2.5 rounded-lg border border-dashed border-emerald-500/35 bg-slate-950/60 px-3 py-2.5 text-center text-[11px] text-slate-300">
                    No saved missions yet — pause mid-game (<span className="font-mono font-bold text-amber-300">P / ESC</span>) and click{' '}
                    <span className="font-bold text-emerald-300">SAVE PROGRESS</span> (or{' '}
                    <span className="font-bold text-sky-300">SAVE CO-OP PROGRESS</span> as host).
                  </div>
                ) : (
                  <div className="custom-scroll mt-2.5 max-h-52 space-y-2 overflow-y-auto pr-0.5">
                    {savedRunsList.map((save, idx) => {
                      const isCoopSave = save.mode === 'coop';
                      const coopMateCount = save.coopPlayers?.length ?? 0;
                      const coopTotalPlayers = save.coopPlayerCount || (coopMateCount > 0 ? coopMateCount + 1 : 1);
                      const isConfirming = confirmDeleteSaveId === save.id;
                      const isDeleting = deletingSaveId === save.id;
                      const timeLabel = formatSavedTimestamp(save.savedAt);
                      return (
                        <div
                          key={save.id || `${save.savedAt}-${idx}`}
                          className={`flex flex-wrap items-center justify-between gap-2.5 rounded-lg border px-3 py-2.5 ${
                            isCoopSave
                              ? 'border-sky-400/50 bg-sky-950/35'
                              : 'border-emerald-500/35 bg-slate-950/75'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-[11px] font-black tracking-wider text-white">
                                SAVE #{idx + 1}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 font-display text-[9px] font-black tracking-wider ${
                                  isCoopSave
                                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                                    : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                                }`}
                              >
                                {isCoopSave ? 'CO-OP HOST' : 'SOLO'}
                              </span>
                              {isCoopSave && coopTotalPlayers > 1 && (
                                <span className="rounded border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-0.5 font-display text-[9px] font-black tracking-wider text-cyan-200">
                                  {coopTotalPlayers} PLAYERS
                                </span>
                              )}
                              <span className="font-display text-[11px] font-black text-amber-300">
                                WAVE {save.wave}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                ({MAP_NAMES[save.mapStage]})
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300">
                              <span>${save.credits.toLocaleString()} Credits</span>
                              <span>•</span>
                              <span>{save.score.toLocaleString()} Pts</span>
                              <span>•</span>
                              <span>{save.kills} Kills</span>
                              {timeLabel && (
                                <>
                                  <span>•</span>
                                  <span className="text-slate-400">{timeLabel}</span>
                                </>
                              )}
                            </div>
                            {isCoopSave && (
                              <div className="mt-1 space-y-1 text-[10px] text-sky-300/90">
                                <div>
                                  {coopMateCount > 0
                                    ? `Includes Host + ${coopMateCount} squad mate${coopMateCount === 1 ? "'s" : "s'"} points, credits, kills & weapons — resumes paused with a Room Code.`
                                    : 'Resumes paused with a live Room Code so friends can rejoin before combat starts.'}
                                </div>
                                {coopMateCount > 0 && save.coopPlayers && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {save.coopPlayers.map((mp) => (
                                      <span
                                        key={`${save.id}-mate-${mp.usernameKey}`}
                                        className="rounded border border-sky-500/35 bg-slate-950/70 px-1.5 py-0.5 font-mono text-[9px] text-sky-200"
                                      >
                                        {mp.name}: {mp.score.toLocaleString()} pts • ${mp.credits.toLocaleString()}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {isConfirming ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={async () => {
                                    setDeletingSaveId(save.id);
                                    await onDeleteSavedRun(save.id);
                                    setDeletingSaveId(null);
                                    setConfirmDeleteSaveId(null);
                                  }}
                                  className="cursor-pointer rounded-lg border border-rose-400 bg-rose-600 px-2.5 py-1.5 font-display text-[10px] font-black text-white transition hover:bg-rose-500 disabled:opacity-60"
                                >
                                  {isDeleting ? 'DELETING...' : 'CONFIRM DELETE'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteSaveId(null)}
                                  className="cursor-pointer rounded-lg border border-slate-600 bg-slate-800 px-2 py-1.5 font-display text-[10px] font-bold text-slate-300 hover:bg-slate-700"
                                >
                                  CANCEL
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onContinueSavedRun(save)}
                                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 font-display text-[11px] font-black tracking-wider text-slate-950 shadow transition ${
                                    isCoopSave
                                      ? 'bg-sky-400 hover:bg-sky-300'
                                      : 'bg-emerald-500 hover:bg-emerald-400'
                                  }`}
                                >
                                  <Play className="h-3.5 w-3.5" />
                                  <span>{isCoopSave ? 'HOST RESUME' : 'CONTINUE'}</span>
                                </button>
                                <button
                                  type="button"
                                  title="Delete saved mission"
                                  onClick={() => setConfirmDeleteSaveId(save.id)}
                                  className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-rose-500/50 bg-rose-950/60 p-2 text-rose-300 transition hover:border-rose-400 hover:bg-rose-900/70 hover:text-white"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ONLINE CO-OP (SWAT SQUAD VIA ROOM CODE) */}
            <div className="mt-3 rounded-xl border border-sky-500/45 bg-slate-950/85 p-3 sm:mt-4 sm:p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wifi className={`h-4 w-4 ${hud.coop.connected ? 'text-emerald-400' : 'text-sky-400'}`} />
                  <div>
                    <div className="font-display text-xs font-black tracking-wider text-sky-300">
                      ONLINE CO-OP • SWAT SQUAD (UP TO 4 PLAYERS)
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Play across different networks with a 5-character room code • Full SWAT Police 3D models & [F5] 3rd-Person Cam
                    </div>
                  </div>
                </div>
                {hud.coop.roomCode && (
                  <span className="rounded-md border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 font-display text-[10px] font-black text-emerald-300">
                    SQUAD {hud.coop.players.length}/4
                  </span>
                )}
              </div>

              {!hud.coop.roomCode ? (
                <div className="mt-2.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-[10px] font-bold tracking-wider text-slate-400" htmlFor="coop-callsign">
                      CALLSIGN
                    </label>
                    <input
                      id="coop-callsign"
                      type="text"
                      maxLength={14}
                      value={callsign}
                      onChange={(e) => {
                        setCallsign(e.target.value);
                        engine.setCallsign(e.target.value);
                      }}
                      placeholder="SWAT-1"
                      className="min-w-[140px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-display text-xs font-bold text-white outline-none focus:border-sky-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={hud.coop.connecting}
                      onClick={() => engine.createCoopRoom(callsign)}
                      className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-sky-400/70 bg-sky-500/20 px-3 py-2 font-display text-xs font-black text-sky-200 transition hover:bg-sky-500/35 disabled:opacity-60"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>{hud.coop.connecting ? 'CONNECTING...' : 'HOST SWAT ROOM'}</span>
                    </button>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        maxLength={6}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && joinCode.trim().length >= 4) {
                            engine.joinCoopRoom(joinCode, callsign);
                          }
                        }}
                        placeholder="CODE"
                        className="w-28 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-center font-mono text-sm font-black tracking-[0.2em] text-amber-300 uppercase outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        disabled={hud.coop.connecting || joinCode.trim().length < 4}
                        onClick={() => engine.joinCoopRoom(joinCode, callsign)}
                        className="cursor-pointer rounded-lg bg-amber-400 px-3.5 py-2 font-display text-xs font-black text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        JOIN
                      </button>
                    </div>
                  </div>

                  {viewerIsAdminDev && (() => {
                    const quickJoinTarget = onlinePlayers.find(
                      (p) =>
                        p.uid !== selfOnlineUid &&
                        Boolean(p.coopRoomCode) &&
                        p.coopPlayers < p.coopMaxPlayers &&
                        (p.status === 'coop_lobby' || (p.status === 'coop_playing' && p.coopPlayers >= 2))
                    );
                    return (
                      <div className="pt-0.5">
                        <button
                          type="button"
                          disabled={hud.coop.connecting || !quickJoinTarget}
                          onClick={() => {
                            if (quickJoinTarget?.coopRoomCode) {
                              engine.joinCoopRoom(quickJoinTarget.coopRoomCode, profile?.displayName || callsign);
                            }
                          }}
                          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-amber-400/80 bg-gradient-to-r from-amber-400/25 via-amber-300/35 to-amber-500/25 px-3 py-1.5 font-display text-[11px] font-black text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.25)] transition hover:border-amber-300 hover:from-amber-400/35 hover:to-amber-500/35 disabled:cursor-not-allowed disabled:opacity-50"
                          title={
                            quickJoinTarget
                              ? 'Admin Privilege: Join a Co-op squad or lobby without needing a room code'
                              : 'No Co-op lobbies or 2+ player squads online (Admin cannot join solo matches)'
                          }
                        >
                          <Crown className="h-3.5 w-3.5 text-amber-300" />
                          <span>
                            {quickJoinTarget
                              ? 'ADMIN QUICK JOIN CO-OP (NO CODE REQUIRED)'
                              : 'ADMIN QUICK JOIN — NO CO-OP SQUADS (SOLO LOCKED)'}
                          </span>
                        </button>
                      </div>
                    );
                  })()}

                  {hud.coop.error && (
                    <div className="rounded-lg border border-rose-500/50 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300">
                      {hud.coop.error}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-2.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/40 bg-slate-900 px-3 py-2">
                    <div>
                      <div className="text-[9px] font-bold tracking-widest text-slate-400">ROOM CODE — SHARE WITH SQUAD</div>
                      <div className="font-mono text-xl font-black tracking-[0.25em] text-amber-300">
                        {hud.coop.roomCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyRoomCode}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-display text-[10px] font-black text-slate-200 hover:border-sky-400"
                    >
                      {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedCode ? 'COPIED' : 'COPY CODE'}</span>
                    </button>
                  </div>

                  {/* 4 SWAT Slots */}
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {Array.from({ length: 4 }).map((_, idx) => {
                      const p = hud.coop.players[idx];
                      if (!p) {
                        return (
                          <div
                            key={`empty-${idx}`}
                            className="flex items-center justify-between rounded-lg border border-dashed border-slate-800 bg-slate-950/60 px-2.5 py-2 text-[11px] text-slate-500"
                          >
                            <span>SWAT UNIT #{idx + 1}</span>
                            <span className="font-mono text-[10px]">OPEN SLOT</span>
                          </div>
                        );
                      }
                      const isSelf = p.id === hud.coop.selfId;
                      const playerIsAdminDev = isAdminDeveloper(p.name);
                      const playerIsTester = !playerIsAdminDev && isTesterPlayer(p.name);
                      return (
                        <div
                          key={p.id}
                          className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 ${
                            playerIsAdminDev
                              ? 'admin-dev-row border-amber-400/75'
                              : playerIsTester
                                ? 'tester-row border-purple-400/75'
                                : isSelf
                                  ? 'border-sky-400/70 bg-sky-500/15'
                                  : 'border-slate-700/80 bg-slate-900'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
                              style={{ backgroundColor: `#${p.badgeColor.toString(16).padStart(6, '0')}` }}
                            />
                            <span
                              className={`truncate font-display text-xs font-bold ${
                                playerIsAdminDev ? 'text-amber-200' : playerIsTester ? 'text-purple-200' : 'text-white'
                              }`}
                            >
                              {p.name}
                              {isSelf ? ' (YOU)' : ''}
                            </span>
                            {playerIsAdminDev && (
                              <>
                                <span className="text-slate-400">•</span>
                                <AdminDevBadge size="xs" />
                              </>
                            )}
                            {playerIsTester && (
                              <>
                                <span className="text-slate-400">•</span>
                                <TesterBadge size="xs" />
                              </>
                            )}
                            <PlayerTitleBadges
                              titleIds={p.titleIds}
                              legacyTitleId={p.titleId}
                              size="xs"
                            />
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {p.isHost && (
                              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-display text-[9px] font-black text-amber-300">
                                HOST
                              </span>
                            )}
                            <span
                              className={`rounded px-1.5 py-0.5 font-display text-[9px] font-black ${
                                p.ready || p.isHost
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {p.isHost ? 'LEADER' : p.ready ? 'READY' : 'STANDBY'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {hud.coop.error && (
                    <div className="rounded-lg border border-rose-500/50 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-300">
                      {hud.coop.error}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {hud.coop.isHost ? (
                      <button
                        type="button"
                        onClick={() => engine.startCoopMatch()}
                        className="flex-1 cursor-pointer rounded-xl bg-emerald-500 py-3 font-display text-sm font-black tracking-wider text-slate-950 shadow-lg transition hover:bg-emerald-400"
                      >
                        DEPLOY SWAT SQUAD ({hud.coop.players.length}/4)
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => engine.setCoopReady(!(selfCoopPlayer?.ready ?? false))}
                        className={`flex-1 cursor-pointer rounded-xl py-3 font-display text-sm font-black tracking-wider transition ${
                          selfCoopPlayer?.ready
                            ? 'border border-emerald-400 bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35'
                            : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                        }`}
                      >
                        {selfCoopPlayer?.ready ? 'READY ✓ (WAITING FOR HOST)' : 'MARK READY'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => engine.leaveCoopRoom()}
                      className="cursor-pointer rounded-xl border border-rose-500/60 bg-rose-950/60 px-4 py-3 font-display text-xs font-black text-rose-200 hover:bg-rose-900/70"
                    >
                      LEAVE ROOM
                    </button>
                  </div>
                </div>
              )}

              {/* LIVE ONLINE PLAYERS & ONE-CLICK CO-OP JOIN */}
              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                    <span className="font-display text-[11px] font-black tracking-wider text-emerald-300">
                      ONLINE PLAYERS ({onlinePlayers.length})
                    </span>
                  </div>
                  <div className="text-[10px] font-bold text-slate-400">
                    {onlinePlayers.filter((p) => p.status === 'coop_lobby' || p.status === 'coop_playing').length} in Co-op •{' '}
                    {viewerIsAdminDev ? (
                      <span className="font-black text-amber-300">Admin bypass: Join Co-op squads (Solo locked)</span>
                    ) : (
                      'Room Code required to join'
                    )}
                  </div>
                </div>

                {onlinePlayers.length === 0 ? (
                  <div className="py-2.5 text-center text-[11px] text-slate-400">
                    {isGuest
                      ? viewerIsAdminDev
                        ? 'Sign in with an Operator Profile to see all global online players and join Co-op matches without codes.'
                        : 'Sign in with an Operator Profile to see global online players. Squad Room Code required to join.'
                      : 'No operators detected online yet. Stay connected or host a Co-op room!'}
                  </div>
                ) : (
                  <div className="custom-scroll mt-2 max-h-52 space-y-1.5 overflow-y-auto pr-1">
                    {onlinePlayers.map((op) => {
                      const isSelf = op.uid === selfOnlineUid;
                      const opIsAdminDev = isAdminDeveloper(op.displayName);
                      const opIsTester = !opIsAdminDev && isTesterPlayer(op.displayName);
                      const isCoop = (op.status === 'coop_lobby' || op.status === 'coop_playing');
                      const isSoloActiveMatch = op.status === 'solo' || (op.status === 'coop_playing' && op.coopPlayers <= 1);
                      const inSameSquad = Boolean(hud.coop.roomCode && op.coopRoomCode && hud.coop.roomCode === op.coopRoomCode);
                      const squadFull = op.coopPlayers >= op.coopMaxPlayers;

                      return (
                        <div
                          key={op.uid}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                            opIsAdminDev
                              ? 'admin-dev-row border-amber-400/70'
                              : opIsTester
                                ? 'tester-row border-purple-400/70'
                                : isSelf
                                  ? 'border-sky-400/50 bg-sky-950/35'
                                  : isCoop
                                    ? 'border-emerald-500/45 bg-slate-950/90'
                                    : 'border-slate-800 bg-slate-950/75'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {op.coopIsHost && <Crown className="h-3 w-3 shrink-0 text-amber-300" />}
                              <span
                                className={`truncate font-display text-xs font-black ${
                                  opIsAdminDev ? 'text-amber-200' : opIsTester ? 'text-purple-200' : 'text-white'
                                }`}
                              >
                                {op.displayName}
                              </span>
                              {opIsAdminDev && (
                                <>
                                  <span className="text-[10px] text-slate-400">•</span>
                                  <AdminDevBadge size="xs" />
                                </>
                              )}
                              {opIsTester && (
                                <>
                                  <span className="text-[10px] text-slate-400">•</span>
                                  <TesterBadge size="xs" />
                                </>
                              )}
                              <PlayerTitleBadges
                                titleIds={op.equippedTitles}
                                legacyTitleId={op.equippedTitle}
                                size="xs"
                                dotClassName="text-[10px] text-slate-400"
                              />
                              {isSelf && (
                                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-display text-[9px] font-black text-sky-300">
                                  YOU
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                              {op.status === 'coop_playing' ? (
                                <span className="rounded border border-emerald-400/50 bg-emerald-500/15 px-1.5 py-0.5 font-display text-[9px] font-black text-emerald-300">
                                  CO-OP IN-GAME • WAVE {op.wave}
                                </span>
                              ) : op.status === 'coop_lobby' ? (
                                <span className="rounded border border-sky-400/50 bg-sky-500/15 px-1.5 py-0.5 font-display text-[9px] font-black text-sky-300">
                                  CO-OP LOBBY
                                </span>
                              ) : op.status === 'solo' ? (
                                <span className="rounded border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 font-display text-[9px] font-black text-amber-300">
                                  SOLO • WAVE {op.wave}
                                </span>
                              ) : (
                                <span className="rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-display text-[9px] font-bold text-slate-300">
                                  IN MENU
                                </span>
                              )}
                              {(op.status === 'coop_playing' || op.status === 'solo') && (
                                <span className="text-slate-400">{MAP_NAMES[op.mapStage]}</span>
                              )}
                              {isCoop && (
                                <span className="font-mono text-[10px] font-bold text-sky-300">
                                  ({op.coopPlayers}/{op.coopMaxPlayers} SWAT)
                                </span>
                              )}
                              {isCoop && viewerIsAdminDev && op.coopRoomCode && (
                                <span className="rounded border border-amber-500/40 bg-amber-950/70 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                                  CODE: {op.coopRoomCode}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0">
                            {isCoop ? (
                              inSameSquad ? (
                                <span className="rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 font-display text-[10px] font-black text-emerald-300">
                                  IN YOUR SQUAD
                                </span>
                              ) : squadFull ? (
                                <span className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 font-display text-[10px] font-black text-slate-400">
                                  FULL ({op.coopPlayers}/{op.coopMaxPlayers})
                                </span>
                              ) : viewerIsAdminDev ? (
                                isSoloActiveMatch ? (
                                  <span
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 font-display text-[10px] font-black text-slate-400"
                                    title="Admin cannot join 1-player solo matches (keeps the map saveable)"
                                  >
                                    <Lock className="h-3 w-3 shrink-0 text-amber-400/70" />
                                    <span>SOLO • NO JOIN</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={hud.coop.connecting}
                                    onClick={() =>
                                      op.coopRoomCode &&
                                      engine.joinCoopRoom(
                                        op.coopRoomCode,
                                        profile?.displayName || callsign
                                      )
                                    }
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/80 bg-gradient-to-r from-amber-400 to-amber-500 px-3 py-1.5 font-display text-[10px] font-black text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.35)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                                    title="Admin Privilege: Drop directly into this Co-op squad without entering a code"
                                  >
                                    <Crown className="h-3 w-3 shrink-0" />
                                    <span>
                                      {hud.coop.connecting
                                        ? 'JOINING...'
                                        : op.status === 'coop_playing'
                                          ? `ADMIN JOIN W${op.wave}`
                                          : 'ADMIN JOIN'}
                                    </span>
                                  </button>
                                )
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedSquadForCodeEntry({
                                      hostName: op.displayName,
                                      wave: op.wave,
                                      status: op.status,
                                    });
                                    setPromptedCode('');
                                    setPromptCodeError(null);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-display text-[10px] font-bold text-slate-300 transition hover:border-amber-400/60 hover:text-white"
                                  title="Squad is private. Room code from squad host required to join."
                                >
                                  <Lock className="h-3 w-3 shrink-0 text-amber-400" />
                                  <span>ENTER CODE</span>
                                </button>
                              )
                            ) : (
                              <span
                                className="font-mono text-[10px] text-slate-500"
                                title={op.status === 'solo' ? 'Solo matches cannot be joined (keeps map saves working)' : undefined}
                              >
                                {op.status === 'solo'
                                  ? viewerIsAdminDev
                                    ? 'SOLO • NO JOIN'
                                    : 'SOLO RUN'
                                  : 'ONLINE'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Cross-Network P2P Status Bar */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700/60 bg-slate-900/60 px-2.5 py-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[9px] font-bold tracking-widest text-emerald-300">
                    FREE P2P CROSS-NETWORK • WORKS ON ANY WEBSITE (NO LOGIN)
                  </div>
                  <div className="text-[10px] text-slate-300">
                    {viewerIsAdminDev ? (
                      <span className="font-bold text-amber-300">
                        Admin Privilege Active: Join Co-op lobbies &amp; 2+ player squads without codes (solo matches locked to protect saves).
                      </span>
                    ) : (
                      <span>
                        Enter a 5-character squad Room Code to join friends. Only Admin can join Co-op matches without codes.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Screen + Deploy Row */}
            <div className={`mt-4 grid grid-cols-1 gap-2.5 sm:mt-4 ${hud.coop.roomCode ? '' : 'sm:grid-cols-2'}`}>
              <button
                type="button"
                onClick={() => handleOpenFullScreen(embedded)}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-amber-300/80 bg-amber-500/20 py-3.5 font-display text-sm font-black tracking-wider text-amber-200 transition hover:bg-amber-500/35 hover:text-white"
              >
                {embedded ? <ExternalLink className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                <span>{embedded ? '1. OPEN FULL-SCREEN TAB' : 'FULL SCREEN'}</span>
              </button>
              {!hud.coop.roomCode && (
                <button
                  type="button"
                  onClick={onStartFreshSoloRun}
                  className="cursor-pointer rounded-xl bg-rose-600 py-3.5 font-display text-sm font-black tracking-widest text-white shadow-lg transition hover:bg-rose-500"
                >
                  {savedRunsList.length > 0
                    ? 'START NEW SOLO MISSION'
                    : embedded
                      ? '2. DEPLOY TO DEAD ZONE'
                      : 'DEPLOY TO DEAD ZONE'}
                </button>
              )}
            </div>

            {launchStatus === 'opened' && (
              <div className="mt-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-center text-xs font-semibold text-emerald-300">
                Opened in a new full-screen tab! Switch to that tab to play.
              </div>
            )}
            {launchStatus === 'blocked' && (
              <div className="mt-2.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-center text-xs font-semibold text-rose-300">
                Pop-up blocked — allow pop-ups in your browser and press FULL SCREEN again.
              </div>
            )}
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.screen === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
          <div
            style={menuCardStyle}
            className="custom-scroll max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-700/90 bg-slate-900/95 p-5 text-center shadow-2xl backdrop-blur-sm sm:p-6"
          >
            <h2 className="font-display text-2xl font-black text-white">MISSION PAUSED</h2>
            <p className="mt-1 text-xs text-slate-400">
              Wave {hud.wave} • {hud.kills} Kills • ${hud.credits.toLocaleString()} Credits
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-amber-300/90">
              {hud.wave >= 61
                ? `Sector 7: ${MAP_NAMES[hud.mapStage]} (Huge 228m × 228m Map)`
                : `Sector ${hud.mapStage}: ${MAP_NAMES[hud.mapStage]} • Huge Frontier Valley map unlocks at Wave 61 (${61 - hud.wave} waves away)`}
            </p>
            {hud.runMode === 'coop' && (hud.coop.roomCode || hud.coop.connecting || hud.coop.error) && (
              <div className="mt-3 rounded-xl border border-sky-400/50 bg-sky-950/35 p-3 text-center">
                {hud.coop.roomCode ? (
                  <>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="font-display text-[11px] font-black tracking-wider text-sky-300">
                        CO-OP ROOM CODE:
                      </span>
                      <span className="rounded-lg border border-sky-300/60 bg-slate-950 px-2.5 py-0.5 font-mono text-base font-black tracking-[0.22em] text-white">
                        {hud.coop.roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyRoomCode}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-400/60 bg-sky-500/20 px-2.5 py-1 font-display text-[10px] font-black text-sky-100 hover:bg-sky-500/35"
                      >
                        {copiedCode ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedCode ? 'COPIED' : 'COPY CODE'}</span>
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                      {hud.coop.players.map((p) => {
                        const pAdmin = isAdminDeveloper(p.name);
                        const pTester = !pAdmin && isTesterPlayer(p.name);
                        return (
                          <span
                            key={p.id}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-display text-[10px] font-black ${
                              pAdmin
                                ? 'admin-dev-row border-amber-400/75 text-amber-100'
                                : pTester
                                  ? 'tester-row border-purple-400/75 text-purple-100'
                                  : p.isHost
                                    ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                                    : 'border-sky-400/40 bg-slate-900/90 text-sky-100'
                            }`}
                          >
                            {p.isHost && <Crown className="h-3 w-3 text-amber-300" />}
                            <span>{p.name}</span>
                            {pAdmin && (
                              <>
                                <span className="text-slate-400">•</span>
                                <AdminDevBadge size="xs" />
                              </>
                            )}
                            {pTester && (
                              <>
                                <span className="text-slate-400">•</span>
                                <TesterBadge size="xs" />
                              </>
                            )}
                            <PlayerTitleBadges
                              titleIds={p.titleIds}
                              legacyTitleId={p.titleId}
                              size="xs"
                            />
                            {p.id === hud.coop.selfId && <span className="text-slate-400">(YOU)</span>}
                          </span>
                        );
                      })}
                      <span className="text-[10px] font-bold text-slate-400">
                        ({hud.coop.players.length}/4 SWAT)
                      </span>
                    </div>
                    <div className="mt-1.5 text-[10px] text-sky-200/85">
                      Friends can enter code <strong className="font-mono text-white">{hud.coop.roomCode}</strong> on the Main Menu to rejoin while paused!
                    </div>
                  </>
                ) : hud.coop.connecting ? (
                  <div className="font-display text-xs font-black tracking-wider text-sky-300">
                    OPENING CO-OP ROOM FOR SAVED MISSION...
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="rounded-lg border border-rose-500/50 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200">
                      {hud.coop.error}
                    </div>
                    <button
                      type="button"
                      onClick={() => engine.reopenSavedCoopRoom(profile?.displayName || callsign)}
                      className="cursor-pointer rounded-lg bg-sky-400 px-3 py-1.5 font-display text-[11px] font-black text-slate-950 hover:bg-sky-300"
                    >
                      REOPEN CO-OP ROOM
                    </button>
                  </div>
                )}
                {hud.coop.pausedBy && (
                  <div className="mt-2 rounded-lg border border-amber-400/60 bg-amber-500/15 px-3 py-1 font-display text-[11px] font-black tracking-wide text-amber-200">
                    {`PAUSED BY SWAT ${hud.coop.pausedBy.name}${hud.coop.pausedBy.id === hud.coop.selfId ? ' (YOU)' : ''}`}
                  </div>
                )}
              </div>
            )}
            {!hud.coop.roomCode &&
              onlinePlayers.some((op) => (op.status === 'coop_lobby' || op.status === 'coop_playing')) && (
                <div className="mt-3 rounded-xl border border-emerald-500/40 bg-slate-950/85 p-2.5 text-left">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5">
                    <span className="font-display text-[10px] font-black tracking-wider text-emerald-300">
                      LIVE CO-OP SQUADS {viewerIsAdminDev || hud.runMode === 'solo' ? '(SOLO LOCKED)' : '(CODE REQUIRED)'}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{onlinePlayers.length} ONLINE</span>
                  </div>
                  <div className="custom-scroll mt-1.5 max-h-32 space-y-1.5 overflow-y-auto pr-1">
                    {onlinePlayers
                      .filter((op) => (op.status === 'coop_lobby' || op.status === 'coop_playing'))
                      .map((op) => {
                        const squadFull = op.coopPlayers >= op.coopMaxPlayers;
                        const isSoloActiveMatch = op.status === 'coop_playing' && op.coopPlayers <= 1;
                        return (
                          <div
                            key={op.uid}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1 truncate font-display text-[11px] font-black text-white">
                                {op.coopIsHost && <Crown className="h-3 w-3 shrink-0 text-amber-300" />}
                                <span className="truncate">{op.displayName}</span>
                                {isAdminDeveloper(op.displayName) && (
                                  <>
                                    <span className="text-[10px] text-slate-400">•</span>
                                    <AdminDevBadge size="xs" />
                                  </>
                                )}
                                {!isAdminDeveloper(op.displayName) && isTesterPlayer(op.displayName) && (
                                  <>
                                    <span className="text-[10px] text-slate-400">•</span>
                                    <TesterBadge size="xs" />
                                  </>
                                )}
                                <PlayerTitleBadges
                                  titleIds={op.equippedTitles}
                                  legacyTitleId={op.equippedTitle}
                                  size="xs"
                                  dotClassName="text-[10px] text-slate-400"
                                />
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {op.status === 'coop_playing' ? `In-Game • Wave ${op.wave}` : 'In Lobby'} • {op.coopPlayers}/{op.coopMaxPlayers} SWAT
                              </div>
                            </div>
                            {squadFull ? (
                              <span className="rounded bg-slate-800 px-2 py-1 font-display text-[9px] font-black text-slate-400">
                                FULL
                              </span>
                            ) : viewerIsAdminDev || hud.runMode === 'solo' ? (
                              <span
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-800/90 px-2.5 py-1 font-display text-[9px] font-black text-slate-400"
                                title={
                                  isSoloActiveMatch
                                    ? 'Admin cannot join 1-player solo matches (keeps maps saveable)'
                                    : 'Save & Return to Main Menu before joining Co-op so your Solo map save is protected'
                                }
                              >
                                <Lock className="h-3 w-3 text-amber-400/75" />
                                <span>{isSoloActiveMatch ? 'SOLO LOCKED' : 'MENU TO JOIN'}</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSquadForCodeEntry({
                                    hostName: op.displayName,
                                    wave: op.wave,
                                    status: op.status,
                                  });
                                  setPromptedCode('');
                                  setPromptCodeError(null);
                                }}
                                className="shrink-0 cursor-pointer inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 font-display text-[10px] font-bold text-slate-300 hover:border-amber-400/60 hover:text-white"
                                title="Room code required to join"
                              >
                                <Lock className="h-3 w-3 text-amber-400" />
                                <span>ENTER CODE</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                  <div className="mt-2 text-center text-[9px] text-slate-400">
                    {viewerIsAdminDev || hud.runMode === 'solo' ? (
                      <span className="font-bold text-amber-300">
                        {hud.runMode === 'solo'
                          ? 'Solo runs stay Solo — Save & Return to Main Menu to join Co-op squads'
                          : 'Admin join disabled in Solo mode — Save & Return to Main Menu to join multi-player Co-op squads'}
                      </span>
                    ) : (
                      'Squads are private • Room code required to join (Only Admin can join without codes)'
                    )}
                  </div>
                </div>
              )}
            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={hud.coop.connecting && !hud.coop.roomCode}
                onClick={() => engine.resumeGame()}
                className="cursor-pointer rounded-xl bg-emerald-500 py-2.5 font-display text-sm font-black text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {hud.coop.connecting && !hud.coop.roomCode ? 'CONNECTING CO-OP ROOM...' : 'RESUME COMBAT'}
              </button>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(true)}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-400/75 bg-cyan-500/15 py-2.5 font-display text-sm font-black text-cyan-200 transition hover:bg-cyan-500/25"
              >
                <Settings className="h-4 w-4 text-cyan-300" />
                <span>SETTINGS (CONTROLS, AUDIO &amp; LIGHTS)</span>
              </button>
              {hud.isAdminDev && isAdminDeveloper(profile?.usernameKey || profile?.displayName) && (
                <button
                  type="button"
                  onClick={() => engine.devTogglePanel(true)}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-300/80 bg-gradient-to-r from-amber-500/25 via-yellow-500/20 to-cyan-500/25 py-2.5 font-display text-sm font-black text-amber-200 shadow-[0_0_18px_rgba(251,191,36,0.28)] transition hover:brightness-115"
                >
                  <Crown className="h-4 w-4 text-amber-300" />
                  <span>ADMIN DEVELOPER MENU [F9]</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => engine.toggleThirdPerson()}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-2.5 font-display text-sm font-black ${
                  hud.thirdPerson
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Eye className="h-4 w-4" />
                <span>3RD PERSON SWAT: {hud.thirdPerson ? 'ON' : 'OFF'} [F5]</span>
              </button>
              <button
                type="button"
                onClick={onToggleDocsCover}
                className="cursor-pointer rounded-xl border border-blue-400/70 bg-blue-500/15 py-2.5 font-display text-sm font-black text-blue-200 hover:bg-blue-500/25"
              >
                DOCS COVER-UP {hud.isMobile ? '(2× TAP ICON TO RETURN)' : '[2×O]'}
              </button>
              {(!hud.coop.roomCode || hud.coop.isHost) && profile && (
                <button
                  type="button"
                  disabled={manualSaveFlash === 'saving' || savingAndLeaving}
                  onClick={() => void triggerManualSave(true)}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-2.5 font-display text-sm font-black transition disabled:cursor-not-allowed ${
                    manualSaveFlash === 'saving'
                      ? 'border-sky-400 bg-sky-500/25 text-sky-100 animate-pulse'
                      : manualSaveFlash === 'saved'
                        ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                        : manualSaveFlash === 'error'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : hud.coop.roomCode
                            ? 'border-sky-400/75 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                            : 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  }`}
                >
                  {manualSaveFlash === 'saving' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : manualSaveFlash === 'saved' ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>
                    {manualSaveFlash === 'saving'
                      ? hud.coop.roomCode
                        ? 'SAVING CO-OP...'
                        : 'SAVING MISSION...'
                      : manualSaveFlash === 'saved'
                        ? hud.coop.roomCode
                          ? 'CO-OP SAVED ✓'
                          : 'MISSION SAVED ✓'
                        : manualSaveFlash === 'error'
                          ? 'SAVE FAILED — RETRY'
                          : hud.coop.roomCode
                            ? 'SAVE CO-OP PROGRESS'
                            : 'SAVE PROGRESS'}
                  </span>
                </button>
              )}
              {(!hud.coop.roomCode || hud.coop.isHost) && !profile && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] font-semibold text-amber-200">
                  Playing as Guest — sign in to an Operator Profile on the Main Menu to save Solo &amp; Co-op missions.
                </div>
              )}
              {manualSaveFlash === 'error' && saveError && (
                <div className="rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-1.5 text-[11px] font-semibold text-rose-200">
                  {saveError}
                </div>
              )}
              {hud.coop.roomCode ? (
                <>
                  {hud.coop.isHost && (
                    <button
                      type="button"
                      disabled={savingAndLeaving}
                      onClick={async () => {
                        setSavingAndLeaving(true);
                        try {
                          if (profile) {
                            await onSaveProgressNow(true, 'SAVING & RETURNING TO LOBBY');
                          }
                        } finally {
                          setSavingAndLeaving(false);
                        }
                        engine.returnCoopToLobby();
                      }}
                      className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-400/70 bg-sky-500/15 py-2.5 font-display text-sm font-black text-sky-200 hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-75"
                    >
                      {savingAndLeaving && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>
                        {savingAndLeaving
                          ? 'SAVING & RETURNING...'
                          : profile
                            ? 'SAVE & RETURN SQUAD TO LOBBY'
                            : 'RETURN SQUAD TO LOBBY'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={savingAndLeaving}
                    onClick={async () => {
                      setSavingAndLeaving(true);
                      try {
                        if (profile) {
                          await onSaveProgressNow(hud.coop.isHost, 'SAVING & LEAVING CO-OP');
                        }
                      } finally {
                        setSavingAndLeaving(false);
                      }
                      engine.leaveCoopRoom();
                    }}
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-500/60 bg-rose-950/60 py-2.5 font-display text-sm font-bold text-rose-200 hover:bg-rose-900/70 disabled:cursor-not-allowed disabled:opacity-75"
                  >
                    {savingAndLeaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {savingAndLeaving
                        ? 'SAVING & LEAVING...'
                        : hud.coop.isHost && profile
                          ? 'SAVE & LEAVE CO-OP TO MAIN MENU'
                          : 'LEAVE CO-OP & MAIN MENU'}
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={savingAndLeaving}
                  onClick={async () => {
                    setSavingAndLeaving(true);
                    try {
                      if (profile) {
                        await onSaveProgressNow(true, 'SAVING & QUITTING');
                      }
                    } finally {
                      setSavingAndLeaving(false);
                    }
                    engine.returnToMenu();
                  }}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 py-2.5 font-display text-sm font-bold text-slate-300 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-75"
                >
                  {savingAndLeaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {savingAndLeaving
                      ? 'SAVING & QUITTING...'
                      : profile
                        ? 'SAVE & QUIT TO MAIN MENU'
                        : 'QUIT TO MAIN MENU'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CO-OP PAUSED BY ANOTHER OFFICER OVERLAY */}
      {hud.coop.roomCode &&
        hud.coop.pausedBy &&
        hud.screen !== 'paused' &&
        hud.screen !== 'gameover' &&
        hud.screen !== 'menu' && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/90 p-4">
            <div
              style={menuCardStyle}
              className="w-full max-w-sm rounded-2xl border-2 border-amber-400/80 bg-slate-900 p-6 text-center shadow-2xl"
            >
              <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-sky-400/50 bg-sky-500/15 px-3 py-0.5 font-display text-[10px] font-black text-sky-200">
                CO-OP ROOM {hud.coop.roomCode} • WAVE {hud.wave}
              </div>
              <h2 className="mt-3 font-display text-2xl font-black tracking-wider text-amber-300">
                GAME PAUSED
              </h2>
              <p className="mt-2 font-display text-sm font-black text-white">
                PAUSED BY SWAT {hud.coop.pausedBy.name}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                {MAP_NAMES[hud.mapStage]} • Squad Ready ({hud.coop.players.length}/4 SWAT)
              </p>
              <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                {hud.coop.players.map((p) => {
                  const pAdmin = isAdminDeveloper(p.name);
                  const pTester = !pAdmin && isTesterPlayer(p.name);
                  return (
                    <span
                      key={p.id}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-display text-[10px] font-black ${
                        pAdmin
                          ? 'admin-dev-row border-amber-400/75 text-amber-100'
                          : pTester
                            ? 'tester-row border-purple-400/75 text-purple-100'
                            : p.isHost
                              ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                              : 'border-sky-400/40 bg-slate-950 text-sky-100'
                      }`}
                    >
                      {p.isHost && <Crown className="h-3 w-3 text-amber-300" />}
                      <span>{p.name}</span>
                      {pAdmin && (
                        <>
                          <span className="text-slate-400">•</span>
                          <AdminDevBadge size="xs" />
                        </>
                      )}
                      {pTester && (
                        <>
                          <span className="text-slate-400">•</span>
                          <TesterBadge size="xs" />
                        </>
                      )}
                      <PlayerTitleBadges
                        titleIds={p.titleIds}
                        legacyTitleId={p.titleId}
                        size="xs"
                      />
                    </span>
                  );
                })}
              </div>
              <p className="mt-2.5 text-xs text-slate-400">
                Combat is paused for all officers until {hud.coop.pausedBy.name} resumes.
              </p>
              {(hud.coop.pausedBy.id === hud.coop.selfId || hud.coop.isHost) && (
                <button
                  type="button"
                  onClick={() => engine.resumeCoopPause()}
                  className="mt-4 w-full cursor-pointer rounded-xl bg-emerald-500 py-2.5 font-display text-sm font-black text-slate-950 transition hover:bg-emerald-400"
                >
                  RESUME SQUAD MATCH
                </button>
              )}
              {hud.coop.isHost && profile && (
                <button
                  type="button"
                  disabled={manualSaveFlash === 'saving' || savingAndLeaving}
                  onClick={() => void triggerManualSave(true)}
                  className={`mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border py-2.5 font-display text-xs font-black transition disabled:cursor-not-allowed ${
                    manualSaveFlash === 'saving'
                      ? 'border-sky-400 bg-sky-500/25 text-sky-100 animate-pulse'
                      : manualSaveFlash === 'saved'
                        ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                        : manualSaveFlash === 'error'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-sky-400/75 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                  }`}
                >
                  {manualSaveFlash === 'saving' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : manualSaveFlash === 'saved' ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>
                    {manualSaveFlash === 'saving'
                      ? 'SAVING CO-OP...'
                      : manualSaveFlash === 'saved'
                        ? 'CO-OP SAVED ✓'
                        : manualSaveFlash === 'error'
                          ? 'SAVE FAILED — RETRY'
                          : 'SAVE CO-OP PROGRESS'}
                  </span>
                </button>
              )}
              {hud.coop.isHost && manualSaveFlash === 'error' && saveError && (
                <div className="mt-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-1.5 text-[11px] font-semibold text-rose-200">
                  {saveError}
                </div>
              )}
              <button
                type="button"
                disabled={savingAndLeaving}
                onClick={async () => {
                  if (hud.coop.isHost && profile) {
                    setSavingAndLeaving(true);
                    try {
                      await onSaveProgressNow(true, 'SAVING & LEAVING CO-OP');
                    } finally {
                      setSavingAndLeaving(false);
                    }
                  }
                  engine.leaveCoopRoom();
                }}
                className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/60 py-2 font-display text-xs font-bold text-rose-200 transition hover:bg-rose-900/70 disabled:cursor-not-allowed disabled:opacity-75"
              >
                {savingAndLeaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {savingAndLeaving
                    ? 'SAVING & LEAVING...'
                    : hud.coop.isHost && profile
                      ? 'SAVE & LEAVE CO-OP ROOM'
                      : 'LEAVE CO-OP ROOM'}
                </span>
              </button>
            </div>
          </div>
        )}

      {/* ARMORY SHOP MODAL [B] */}
      {hud.screen === 'shop' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-3 sm:p-4">
          <div
            style={menuCardStyle}
            className="flex max-h-[92vh] w-full max-w-6xl flex-col rounded-2xl border border-slate-700/90 bg-slate-900 p-4 sm:p-5 shadow-2xl"
          >
            {/* Armory Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-400/10 text-amber-300">
                  <Wrench className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-black tracking-wider text-white">TACTICAL ARMORY</h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>Wave {hud.wave}</span>
                    <span>•</span>
                    <span>Armor: <strong className="text-sky-300">{ARMOR_TIERS[hud.armorId].name}</strong></span>
                    <span>•</span>
                    <span>HP: <strong className="text-emerald-300">{hud.hp}/{hud.maxHp}</strong></span>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-display text-[9px] font-black ${
                        hud.coop.roomCode
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {hud.coop.roomCode ? 'CO-OP LIVE — DOES NOT PAUSE' : 'PAUSED WHILE IN MENU'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {hud.toast && (
                  <div className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200">
                    {hud.toast}
                  </div>
                )}
                <MenuSizeStepper uiScale={uiScale} onUpdateUiScale={onUpdateUiScale} />
                <div className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-slate-950 px-3.5 py-1.5">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <span className="font-display text-base font-black text-amber-300">
                    ${hud.credits.toLocaleString()}
                  </span>
                  {hud.coop?.roomCode && (
                    <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-300">
                      Personal Wallet
                    </span>
                  )}
                </div>
                <button
                  onClick={() => engine.resumeGame()}
                  className="cursor-pointer rounded-xl bg-emerald-500 px-4 py-2 font-display text-xs font-black tracking-wider text-slate-950 transition hover:bg-emerald-400"
                >
                  CLOSE {hud.isMobile ? '' : '[B]'}
                </button>
              </div>
            </div>

            {/* Quick Supplies & Deployables Bar */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {(
                [
                  {
                    k: 'medkit' as const,
                    label: 'MEDKIT (+55% HP)',
                    sub: hud.hp >= hud.maxHp ? 'FULL HP' : `${hud.hp}/${hud.maxHp} HP`,
                    cost: 250,
                    disabled: hud.hp >= hud.maxHp,
                    icon: HeartPulse,
                    tone: 'text-emerald-400',
                  },
                  {
                    k: 'ammo' as const,
                    label: 'MAX AMMO CRATE',
                    sub: hud.coop?.inGame ? 'Refill you + 50% for team' : 'Refill all guns',
                    cost: 180,
                    disabled: false,
                    icon: Package,
                    tone: 'text-amber-300',
                  },
                  {
                    k: 'grenade' as const,
                    label: '+2 FRAG GRENADES',
                    sub: `${hud.grenades}/${hud.maxGrenades} carried`,
                    cost: 220,
                    disabled: hud.grenades >= hud.maxGrenades,
                    icon: Bomb,
                    tone: 'text-orange-400',
                  },
                  {
                    k: 'mine' as const,
                    label: 'C4 PROXIMITY MINE',
                    sub: `${hud.minesOwned + hud.minesPlaced}/6 total [V]`,
                    cost: 3000,
                    disabled: hud.minesOwned + hud.minesPlaced >= 6,
                    icon: Flame,
                    tone: 'text-rose-400',
                  },
                  {
                    k: 'turret' as const,
                    label: 'AUTO-TURRET',
                    sub: `${hud.turretsOwned + hud.turretsPlaced}/2 total [X]`,
                    cost: 12000,
                    disabled: hud.turretsOwned + hud.turretsPlaced >= 2,
                    icon: Cpu,
                    tone: 'text-cyan-400',
                  },
                  {
                    k: 'healingTurret' as const,
                    label: 'HEALING TURRET',
                    sub: `${hud.healingTurretsOwned + hud.healingTurretsPlaced}/2 total [M]`,
                    cost: 6000,
                    disabled: hud.healingTurretsOwned + hud.healingTurretsPlaced >= 2,
                    icon: HeartPulse,
                    tone: 'text-emerald-300',
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const canAfford = hud.credits >= item.cost;
                return (
                  <button
                    key={item.k}
                    disabled={item.disabled}
                    onClick={() => engine.buySupply(item.k)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                      item.disabled
                        ? 'cursor-not-allowed border-slate-800 bg-slate-950/50 opacity-55'
                        : canAfford
                          ? 'cursor-pointer border-slate-700 bg-slate-950 hover:border-amber-400 hover:bg-slate-900'
                          : 'cursor-pointer border-slate-800 bg-slate-950/80 opacity-80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Icon className={`h-3.5 w-3.5 shrink-0 ${item.tone}`} />
                        <span className="truncate text-[10px] font-bold text-slate-200">{item.label}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">{item.sub}</div>
                    </div>
                    <div
                      className={`shrink-0 font-display text-xs font-black ${
                        item.disabled ? 'text-emerald-400' : canAfford ? 'text-amber-300' : 'text-rose-400'
                      }`}
                    >
                      {item.disabled ? 'FULL' : `$${item.cost.toLocaleString()}`}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Shop Tabs */}
            <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
              {(
                [
                  ['weapons', 'WEAPONS & GUNSMITH', Crosshair],
                  ['mastery', 'WEAPON MASTERY', Award],
                  ['camos', 'WEAPON CAMOS', Palette],
                  ['armor', 'BODY ARMOR', Shield],
                  ['bio', 'BIO-PERKS', HeartPulse],
                  ['abilities', 'ABILITIES [T]', Zap],
                  ['ammo', 'ELEMENTAL AMMO', Sparkles],
                ] as Array<[ShopTab, string, React.FC<{ className?: string }>]>
              ).map(([tab, label, Icon]) => (
                <button
                  key={tab}
                  onClick={() => engine.setShopTab(tab)}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 font-display text-[10px] font-black tracking-wide transition sm:text-[11px] ${
                    hud.shopTab === tab
                      ? 'bg-amber-400 text-slate-950 shadow-md'
                      : 'border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="custom-scroll mt-3 flex-1 overflow-y-auto pr-1">
              {/* WEAPONS & GUNSMITH */}
              {hud.shopTab === 'weapons' && (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {WEAPON_ORDER.map((id) => {
                    const w = WEAPONS[id];
                    const owned = hud.ownedWeapons[id];
                    const equipped = hud.currentWeapon === id;
                    const upg = hud.weaponUpgrades[id];
                    const stats = engine.getWeaponStats(id);
                    const canAfford = hud.credits >= w.cost;
                    const upgList = w.isShotgun
                      ? [...UPGRADE_LABELS, { key: 'range' as UpgradeStat, label: 'RNG', accent: 'bg-cyan-400' }]
                      : UPGRADE_LABELS;
                    const dmgBar = Math.min(100, Math.round(((stats.damage * (w.pellets > 1 ? w.pellets * 0.55 : 1)) / 650) * 100));
                    const rofBar = w.isRailgun
                      ? Math.min(100, Math.round(((2.0 - stats.chargeTime) / 1.65) * 100))
                      : Math.min(100, Math.round(((1 / Math.max(0.05, stats.fireRate)) / 18) * 100));
                    const magBar = Math.min(100, Math.round((stats.magSize / 100) * 100));

                    return (
                      <div
                        key={id}
                        className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                          equipped
                            ? 'border-emerald-500/70 bg-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.12)]'
                            : owned
                              ? 'border-slate-700/80 bg-slate-950/90'
                              : 'border-slate-800/80 bg-slate-950/65'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                                  [{w.keyNum}]
                                </span>
                                <span className="font-display text-sm font-black text-white">{w.name}</span>
                              </div>
                              <div className="mt-1 flex items-center gap-2">
                                <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-display text-[9px] font-bold tracking-wider text-slate-300">
                                  {WEAPON_CLASS_TAG[id]}
                                </span>
                                {owned && (
                                  <span className="font-mono text-[10px] text-emerald-300">
                                    AMMO {hud.weaponAmmo[id]}/{hud.weaponReserve[id]}
                                  </span>
                                )}
                              </div>
                              {(() => {
                                const mKills = hud.stats.weaponKills?.[id] ?? 0;
                                const mProg = getWeaponMasteryProgress(mKills);
                                return (
                                  <div
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      engine.setShopTab('mastery');
                                    }}
                                    className="mt-1.5 flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-0.5 transition hover:border-slate-700"
                                    title="Click to view Weapon Mastery Ranks"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className="rounded px-1.5 py-0.2 font-display text-[8px] font-black"
                                        style={{
                                          color: mProg.currentDef.color,
                                          backgroundColor: `${mProg.currentDef.color}20`,
                                          border: `1px solid ${mProg.currentDef.color}50`,
                                        }}
                                      >
                                        ★ {mProg.currentDef.badge}
                                      </span>
                                      <span className="font-display text-[9px] font-bold text-slate-200">
                                        RANK {mProg.currentDef.roman}: {mProg.currentDef.title.toUpperCase()}
                                      </span>
                                    </div>
                                    <span className="font-mono text-[9px] text-slate-400">
                                      {mKills} {mProg.nextDef ? `/ ${mProg.nextDef.killsRequired} K` : 'MAX'}
                                    </span>
                                  </div>
                                );
                              })()}
                            </div>
                            <button
                              onClick={() => engine.buyOrEquipWeapon(id)}
                              className={`shrink-0 cursor-pointer rounded-xl px-3.5 py-2 font-display text-[11px] font-black transition ${
                                equipped
                                  ? 'bg-emerald-500 text-slate-950'
                                  : owned
                                    ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                                    : canAfford
                                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                      : 'border border-slate-700 bg-slate-800 text-slate-400 hover:border-slate-600'
                              }`}
                            >
                              {equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `$${w.cost.toLocaleString()}`}
                            </button>
                          </div>

                          <p className="mt-1.5 text-xs text-slate-400">{w.desc}</p>

                          {/* Visual Weapon Stat Bars */}
                          <div className="mt-2.5 grid grid-cols-3 gap-2.5 text-[10px]">
                            <div>
                              <div className="flex justify-between text-slate-400">
                                <span>DAMAGE</span>
                                <span className="font-mono font-bold text-slate-200">
                                  {stats.damage}
                                  {w.pellets > 1 ? `x${w.pellets}` : ''}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                                <div className="h-full bg-amber-400" style={{ width: `${Math.max(10, dmgBar)}%` }} />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-slate-400">
                                <span>{w.isRailgun ? 'CHARGE' : 'FIRE RATE'}</span>
                                <span className="font-mono font-bold text-slate-200">
                                  {w.isRailgun ? `${stats.chargeTime}s` : `${(1 / stats.fireRate).toFixed(1)}/s`}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                                <div className="h-full bg-fuchsia-400" style={{ width: `${Math.max(12, rofBar)}%` }} />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-slate-400">
                                <span>MAG / RLD</span>
                                <span className="font-mono font-bold text-slate-200">
                                  {stats.magSize} • {stats.reloadTime}s
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                                <div className="h-full bg-sky-400" style={{ width: `${Math.max(10, magBar)}%` }} />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Gunsmith 5-Pip Upgrades */}
                        {owned && (
                          <div className={`mt-3 grid gap-1.5 border-t border-slate-800/80 pt-2.5 ${w.isShotgun ? 'grid-cols-6' : 'grid-cols-5'}`}>
                            {upgList.map((u) => {
                              const lv = upg[u.key];
                              const cost = engine.getUpgradeCost(id, u.key);
                              const lbl = w.isRailgun && u.railLabel ? u.railLabel : u.label;
                              const max = lv >= 5;
                              const affordUpg = hud.credits >= cost;
                              return (
                                <button
                                  key={u.key}
                                  disabled={max}
                                  onClick={() => engine.upgradeWeapon(id, u.key)}
                                  className={`rounded-lg border px-1.5 py-1.5 text-center transition ${
                                    max
                                      ? 'cursor-default border-emerald-500/40 bg-emerald-950/35 text-emerald-300'
                                      : affordUpg
                                        ? 'cursor-pointer border-slate-700 bg-slate-900 text-slate-100 hover:border-amber-400'
                                        : 'cursor-pointer border-slate-800 bg-slate-900/60 text-slate-400'
                                  }`}
                                >
                                  <div className="font-display text-[9px] font-black">{lbl}</div>
                                  <div className="my-1 flex justify-center gap-0.5">
                                    {[0, 1, 2, 3, 4].map((pip) => (
                                      <span
                                        key={pip}
                                        className={`h-1 w-2 rounded-sm ${pip < lv ? u.accent : 'bg-slate-700'}`}
                                      />
                                    ))}
                                  </div>
                                  <div
                                    className={`font-mono text-[9px] font-bold ${
                                      max ? 'text-emerald-300' : affordUpg ? 'text-amber-300' : 'text-rose-400'
                                    }`}
                                  >
                                    {max ? 'MAX' : `$${cost.toLocaleString()}`}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* WEAPON MASTERY ARSENAL */}
              {hud.shopTab === 'mastery' && (
                <div className="space-y-3.5">
                  {/* Top Mastery Overview Banner */}
                  <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950/40 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Award className="h-5 w-5 text-amber-400" />
                          <span className="font-display text-sm font-black tracking-wider text-amber-300">
                            WEAPON MASTERY ARSENAL
                          </span>
                        </div>
                        <p className="mt-1 max-w-xl text-xs text-slate-300">
                          Eliminate zombies with each firearm to rank up your permanent Weapon Mastery. Each rank grants permanent passive buffs including extra damage, faster tactical reloads, tighter recoil control, and headshot multipliers.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-center">
                        <div className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-1.5">
                          <div className="text-[10px] text-slate-400">TOTAL KILLS</div>
                          <div className="font-mono text-base font-black text-amber-300">
                            {Object.values(hud.stats.weaponKills || {}).reduce((a, b) => a + (b || 0), 0)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-1.5">
                          <div className="text-[10px] text-slate-400">HEADSHOTS</div>
                          <div className="font-mono text-base font-black text-amber-400">
                            {Object.values(hud.stats.weaponHeadshots || {}).reduce((a, b) => a + (b || 0), 0)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-1.5">
                          <div className="text-[10px] text-slate-400">APEX MASTERS</div>
                          <div className="font-mono text-base font-black text-yellow-400">
                            {WEAPON_ORDER.filter((id) => getWeaponMasteryRank(hud.stats.weaponKills?.[id] ?? 0) === 5).length}/11
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Mastery Tiers Legend */}
                    <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-6 border-t border-slate-800/80 pt-2.5">
                      {WEAPON_MASTERY_RANKS.map((rk) => (
                        <div
                          key={rk.rank}
                          className="flex flex-col items-center rounded-lg border border-slate-800 bg-slate-950/60 p-1.5 text-center"
                        >
                          <div className="flex items-center gap-1 font-display text-[10px] font-black" style={{ color: rk.color }}>
                            <span>★ {rk.badge}</span>
                            <span className="text-slate-400 font-mono text-[9px]">(R{rk.roman})</span>
                          </div>
                          <div className="text-[9px] text-slate-400">{rk.killsRequired} Kills</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Weapon Mastery Cards Grid */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {WEAPON_ORDER.map((id) => {
                      const w = WEAPONS[id];
                      const kills = hud.stats.weaponKills?.[id] ?? 0;
                      const headshots = hud.stats.weaponHeadshots?.[id] ?? 0;
                      const prog = getWeaponMasteryProgress(kills);
                      const curDef = prog.currentDef;
                      const nextDef = prog.nextDef;
                      const owned = hud.ownedWeapons[id];
                      const equipped = hud.currentWeapon === id;

                      return (
                        <div
                          key={id}
                          className="flex flex-col justify-between rounded-2xl border bg-slate-950/90 p-3.5 transition"
                          style={{
                            borderColor: `${curDef.color}55`,
                            boxShadow: curDef.rank >= 4 ? `0 0 16px ${curDef.color}25` : undefined,
                          }}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                                    [{w.keyNum}]
                                  </span>
                                  <span className="font-display text-sm font-black text-white">{w.name}</span>
                                </div>
                                <div className="mt-1 flex items-center gap-2">
                                  <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-display text-[9px] font-bold text-slate-400">
                                    {WEAPON_CLASS_TAG[id]}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {headshots} Headshots
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-col items-end gap-1">
                                <span
                                  className="flex items-center gap-1 rounded-lg px-2 py-0.5 font-display text-[10px] font-black"
                                  style={{
                                    color: curDef.color,
                                    backgroundColor: `${curDef.color}20`,
                                    border: `1px solid ${curDef.color}70`,
                                  }}
                                >
                                  ★ {curDef.badge} • RANK {curDef.roman}
                                </span>
                                <span className="font-display text-[9px] font-bold" style={{ color: curDef.color }}>
                                  {curDef.title.toUpperCase()}
                                </span>
                              </div>
                            </div>

                            {/* Progress bar to next rank */}
                            <div className="mt-3">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="font-display text-slate-400">
                                  {nextDef ? `NEXT: ${nextDef.title.toUpperCase()} (RANK ${nextDef.roman})` : 'MAXED APEX MASTERY'}
                                </span>
                                <span className="font-mono font-bold text-slate-200">
                                  {kills} {nextDef ? `/ ${nextDef.killsRequired} KILLS` : 'KILLS'}
                                </span>
                              </div>
                              <div className="mt-1 h-2 w-full overflow-hidden rounded bg-slate-800">
                                <div
                                  className="h-full transition-all duration-300"
                                  style={{
                                    width: `${Math.round(prog.ratio * 100)}%`,
                                    backgroundColor: curDef.color,
                                  }}
                                />
                              </div>
                            </div>

                            {/* Active Bonuses & Next Perk */}
                            <div className="mt-2.5 space-y-1 rounded-xl border border-slate-800/80 bg-slate-900/50 p-2 text-[10px]">
                              <div className="flex items-center gap-1 text-slate-300">
                                <span className="font-display font-bold text-emerald-400">ACTIVE:</span>
                                <span>{curDef.bonusDesc}</span>
                              </div>
                              {nextDef && (
                                <div className="flex items-center gap-1 text-slate-400">
                                  <span className="font-display font-bold text-sky-400">UNLOCKS AT {nextDef.killsRequired}K:</span>
                                  <span>{nextDef.bonusDesc}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5">
                            <span className="text-[10px] text-slate-400">
                              {equipped ? 'Currently Equipped' : owned ? 'Owned in Armory' : `Unlock in Weapons tab for $${w.cost.toLocaleString()}`}
                            </span>
                            {owned ? (
                              <button
                                onClick={() => engine.equipWeapon(id)}
                                disabled={equipped}
                                className={`cursor-pointer rounded-xl px-3 py-1 font-display text-[10px] font-black transition ${
                                  equipped
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-default'
                                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                }`}
                              >
                                {equipped ? 'EQUIPPED' : 'EQUIP'}
                              </button>
                            ) : (
                              <button
                                onClick={() => engine.setShopTab('weapons')}
                                className="cursor-pointer rounded-xl border border-slate-700 bg-slate-900 px-3 py-1 font-display text-[10px] font-bold text-slate-300 hover:border-slate-500"
                              >
                                VIEW IN SHOP
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* BODY ARMOR (CLEAR TIER-BY-TIER PROGRESSION) */}
              {hud.shopTab === 'armor' && (
                <div className="space-y-3">
                  {/* Sequential Progression Banner + Stepper */}
                  <div className="rounded-2xl border border-sky-500/35 bg-slate-950/90 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-xs font-black tracking-wider text-sky-300">
                          SEQUENTIAL ARMOR PROGRESSION — UNLOCK TIER BY TIER
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Each armor tier must be unlocked in order (Tier I → Tier VII). You can swap freely between any owned tiers.
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {ARMOR_ORDER.map((id, idx) => {
                        const a = ARMOR_TIERS[id];
                        const owned = hud.ownedArmors[id];
                        const equipped = hud.armorId === id;
                        const reqMet = !a.reqId || hud.ownedArmors[a.reqId];
                        return (
                          <React.Fragment key={id}>
                            <div
                              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                                equipped
                                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                                  : owned
                                    ? 'border-sky-500/50 bg-sky-500/10 text-sky-200'
                                    : reqMet
                                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                                      : 'border-slate-800 bg-slate-900 text-slate-500'
                              }`}
                            >
                              {owned ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : reqMet ? (
                                <Shield className="h-3.5 w-3.5" />
                              ) : (
                                <Lock className="h-3 w-3" />
                              )}
                              <span>
                                {a.tierNum === 0 ? 'T0 Recon' : `Tier ${a.tierNum}`}
                              </span>
                            </div>
                            {idx < ARMOR_ORDER.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-slate-600" />}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>

                  {/* Armor Tier Cards */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {ARMOR_ORDER.map((id) => {
                      const a = ARMOR_TIERS[id];
                      const owned = hud.ownedArmors[id];
                      const equipped = hud.armorId === id;
                      const reqMet = !a.reqId || hud.ownedArmors[a.reqId];
                      const canAfford = hud.credits >= a.cost;
                      const prevTierName = a.reqId ? ARMOR_TIERS[a.reqId].name : '';

                      return (
                        <div
                          key={id}
                          className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                            equipped
                              ? 'border-emerald-400/80 bg-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.14)]'
                              : owned
                                ? 'border-sky-500/45 bg-slate-950/90'
                                : reqMet
                                  ? 'border-amber-400/60 bg-slate-950/90'
                                  : 'border-slate-800/80 bg-slate-950/50 opacity-70'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`rounded px-1.5 py-0.5 font-display text-[10px] font-black ${
                                      owned
                                        ? 'bg-sky-500/20 text-sky-300'
                                        : reqMet
                                          ? 'bg-amber-400/20 text-amber-300'
                                          : 'bg-slate-800 text-slate-400'
                                    }`}
                                  >
                                    TIER {a.tierNum}
                                  </span>
                                  <span className="font-display text-sm font-black text-white">{a.name}</span>
                                </div>
                                <p className="mt-1 text-xs text-slate-400">{a.desc}</p>
                              </div>

                              <span
                                className={`shrink-0 rounded-lg border px-2 py-0.5 font-display text-[10px] font-black ${
                                  equipped
                                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                                    : owned
                                      ? 'border-sky-400/40 bg-sky-500/15 text-sky-300'
                                      : reqMet
                                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                                        : 'border-slate-700 bg-slate-900 text-slate-400'
                                }`}
                              >
                                {equipped ? 'EQUIPPED' : owned ? 'OWNED' : reqMet ? 'NEXT UNLOCK' : 'LOCKED'}
                              </span>
                            </div>

                            {/* Stat Comparison Grid */}
                            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                              <div className="rounded-lg border border-slate-800 bg-slate-900/90 py-1.5">
                                <div className="text-[9px] font-bold text-slate-400">MAX HP</div>
                                <div className="font-display text-xs font-black text-emerald-300">{a.maxHp}</div>
                              </div>
                              <div className="rounded-lg border border-slate-800 bg-slate-900/90 py-1.5">
                                <div className="text-[9px] font-bold text-slate-400">ARMOR DR</div>
                                <div className="font-display text-xs font-black text-sky-300">
                                  {Math.round(a.dmgReduction * 100)}%
                                </div>
                              </div>
                              <div className="rounded-lg border border-slate-800 bg-slate-900/90 py-1.5">
                                <div className="text-[9px] font-bold text-slate-400">SPEED</div>
                                <div className="font-display text-xs font-black text-amber-300">
                                  {Math.round(a.speedMult * 100)}%
                                </div>
                              </div>
                              <div className="rounded-lg border border-slate-800 bg-slate-900/90 py-1.5">
                                <div className="text-[9px] font-bold text-slate-400">STAMINA</div>
                                <div className="font-display text-xs font-black text-slate-200">
                                  {Math.round(a.staminaDrainMult * 100)}%
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3">
                            {!owned && !reqMet && (
                              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-rose-300">
                                <Lock className="h-3.5 w-3.5 shrink-0" />
                                <span>Requires {prevTierName} first</span>
                              </div>
                            )}
                            <button
                              disabled={equipped || (!owned && !reqMet)}
                              onClick={() => engine.buyOrEquipArmor(id)}
                              className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 font-display text-xs font-black transition ${
                                equipped
                                  ? 'cursor-default border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                                  : owned
                                    ? 'cursor-pointer bg-sky-500 text-slate-950 hover:bg-sky-400'
                                    : !reqMet
                                      ? 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                                      : canAfford
                                        ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300'
                                        : 'cursor-pointer border border-rose-500/40 bg-slate-900 text-rose-300 hover:bg-slate-800'
                              }`}
                            >
                              {equipped ? (
                                <>
                                  <Check className="h-4 w-4" />
                                  <span>EQUIPPED ARMOR</span>
                                </>
                              ) : owned ? (
                                <span>EQUIP TIER {a.tierNum} ARMOR</span>
                              ) : !reqMet ? (
                                <>
                                  <Lock className="h-3.5 w-3.5" />
                                  <span>LOCKED • UNLOCK TIER {a.tierNum - 1} FIRST (${a.cost.toLocaleString()})</span>
                                </>
                              ) : canAfford ? (
                                <span>UNLOCK TIER {a.tierNum} — ${a.cost.toLocaleString()}</span>
                              ) : (
                                <span>
                                  NEED ${(a.cost - hud.credits).toLocaleString()} MORE (${a.cost.toLocaleString()})
                                </span>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* BIO-PERKS */}
              {hud.shopTab === 'bio' && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {(Object.keys(BIO_PERKS) as BioPerkId[]).map((id) => {
                    const p = BIO_PERKS[id];
                    const lv = hud.bioPerks[id];
                    const cost = p.baseCost + lv * p.costStep;
                    const maxed = lv >= p.maxLv;
                    const canAfford = hud.credits >= cost;
                    return (
                      <div key={id} className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950 p-4">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-display text-sm font-black text-emerald-300">{p.name}</span>
                            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                              LV {lv}/{p.maxLv}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-400">{p.desc}</p>
                          <div className="mt-3 flex gap-1">
                            {Array.from({ length: p.maxLv }).map((_, i) => (
                              <div
                                key={i}
                                className={`h-2 flex-1 rounded-full ${i < lv ? 'bg-emerald-400' : 'bg-slate-800'}`}
                              />
                            ))}
                          </div>
                        </div>
                        <button
                          disabled={maxed}
                          onClick={() => engine.upgradeBioPerk(id)}
                          className={`mt-3 w-full rounded-xl py-2 font-display text-xs font-black transition ${
                            maxed
                              ? 'cursor-default border border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                              : canAfford
                                ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300'
                                : 'cursor-pointer border border-slate-700 bg-slate-900 text-rose-300'
                          }`}
                        >
                          {maxed
                            ? 'PERK MAXED'
                            : canAfford
                              ? `UPGRADE LV.${lv + 1} — $${cost.toLocaleString()}`
                              : `NEED $${(cost - hud.credits).toLocaleString()} MORE ($${cost.toLocaleString()})`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* SPECIAL ABILITIES */}
              {hud.shopTab === 'abilities' && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {(Object.keys(ABILITIES) as AbilityId[]).map((id) => {
                    const ab = ABILITIES[id];
                    const owned = !!hud.ownedAbilities[id];
                    const equipped = hud.equippedAbility === id;
                    const lv = hud.abilityUpgrades[id];
                    const upgCost = 3500 + lv * 2800;
                    const dur = ab.baseDuration + lv * ab.durationPerLv;
                    const canAffordBuy = hud.credits >= ab.cost;
                    const canAffordUpg = hud.credits >= upgCost;
                    return (
                      <div
                        key={id}
                        className={`rounded-2xl border p-4 ${
                          equipped ? 'border-cyan-400/80 bg-slate-950' : 'border-slate-800 bg-slate-950/90'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-sm font-black text-cyan-300">{ab.name}</div>
                            <p className="mt-1 text-xs text-slate-400">{ab.desc}</p>
                            <div className="mt-2 flex gap-3 text-[11px] font-semibold text-slate-300">
                              <span>Duration: <strong className="text-cyan-300">{dur.toFixed(1)}s</strong></span>
                              <span>Cooldown: <strong className="text-slate-200">{ab.cooldown}s</strong></span>
                            </div>
                          </div>
                          <button
                            onClick={() => engine.buyOrEquipAbility(id)}
                            className={`shrink-0 cursor-pointer rounded-xl px-3.5 py-2 font-display text-xs font-black ${
                              equipped
                                ? 'bg-emerald-500 text-slate-950'
                                : owned
                                  ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                                  : canAffordBuy
                                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                    : 'border border-slate-700 bg-slate-900 text-rose-300'
                            }`}
                          >
                            {equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `$${ab.cost.toLocaleString()}`}
                          </button>
                        </div>
                        {owned && (
                          <div className="mt-3 border-t border-slate-800 pt-2.5">
                            <div className="mb-2 flex gap-1">
                              {[0, 1, 2, 3, 4].map((pip) => (
                                <div key={pip} className={`h-1.5 flex-1 rounded-full ${pip < lv ? 'bg-cyan-400' : 'bg-slate-800'}`} />
                              ))}
                            </div>
                            <button
                              disabled={lv >= 5}
                              onClick={() => engine.upgradeAbility(id)}
                              className={`w-full rounded-xl border py-1.5 font-display text-[11px] font-black transition ${
                                lv >= 5
                                  ? 'cursor-default border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                                  : canAffordUpg
                                    ? 'cursor-pointer border-cyan-500/60 bg-slate-900 text-cyan-200 hover:bg-slate-800'
                                    : 'cursor-pointer border-slate-800 bg-slate-900/70 text-rose-300'
                              }`}
                            >
                              {lv >= 5
                                ? 'DURATION MAXED (LV.5)'
                                : `UPGRADE DURATION LV.${lv + 1}/5 — $${upgCost.toLocaleString()}`}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* WEAPON CAMOS */}
              {hud.shopTab === 'camos' && (
                <div className="space-y-3">
                  {/* Weapon Selector Strip */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-[11px] font-black tracking-wider text-amber-300">
                        SELECT WEAPON TO CUSTOMIZE (11 WEAPONS)
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Active Finish:{' '}
                        <strong className="text-white">
                          {CAMOS[hud.weaponCamos[camoWeaponId] ?? 'default'].name}
                        </strong>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {WEAPON_ORDER.map((wid) => {
                        const w = WEAPONS[wid];
                        const owned = hud.ownedWeapons[wid];
                        const selected = camoWeaponId === wid;
                        const activeCamo = CAMOS[hud.weaponCamos[wid] ?? 'default'];
                        return (
                          <button
                            key={wid}
                            type="button"
                            onClick={() => {
                              setCamoWeaponId(wid);
                              setPreviewCamoId(hud.weaponCamos[wid] ?? 'default');
                            }}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                              selected
                                ? 'border-amber-400 bg-amber-400/15 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.22)]'
                                : owned
                                  ? 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                                  : 'border-slate-800/80 bg-slate-950 text-slate-500 hover:border-slate-700'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-white/25"
                              style={{ backgroundImage: camoSwatchGradient(activeCamo) }}
                            />
                            <span>{w.shortName}</span>
                            {wid === hud.currentWeapon && (
                              <span className="rounded bg-emerald-500/20 px-1 text-[8px] font-black text-emerald-300">
                                EQUIPPED
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interactive 3D Camo Preview Stage */}
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.2fr_1fr]">
                    <div className="relative">
                      <CamoPreviewStage
                        weaponId={camoWeaponId}
                        camoId={previewCamoId}
                        autoSpin={camoAutoSpin}
                        pulseSeq={camoPulseSeq}
                      />
                      <div className="pointer-events-none absolute left-3 top-2.5 flex items-center gap-2">
                        <span className="rounded border border-slate-700 bg-slate-950/90 px-2 py-0.5 font-display text-[10px] font-black text-white">
                          {WEAPONS[camoWeaponId].name}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-display text-[9px] font-black ${
                            CAMO_RARITY_STYLE[CAMOS[previewCamoId].rarity]
                          }`}
                        >
                          {CAMOS[previewCamoId].rarity}
                        </span>
                      </div>
                      <div className="pointer-events-none absolute bottom-2.5 left-3 text-[10px] font-semibold text-slate-400">
                        Drag to rotate 3D weapon
                      </div>
                      <div className="absolute bottom-2 right-2.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCamoPulseSeq((n) => n + 1)}
                          className="cursor-pointer rounded-lg border border-sky-500/60 bg-slate-950/90 px-2.5 py-1 font-display text-[9px] font-black text-sky-300 hover:bg-slate-800"
                        >
                          PULSE FX
                        </button>
                        <button
                          type="button"
                          onClick={() => setCamoAutoSpin((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 font-display text-[9px] font-black ${
                            camoAutoSpin
                              ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                              : 'border-slate-700 bg-slate-950/90 text-slate-400'
                          }`}
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{camoAutoSpin ? 'SPIN ON' : 'SPIN OFF'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Preview Details & Quick Actions */}
                    <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/95 p-3.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-base font-black text-white">
                              {CAMOS[previewCamoId].name}
                            </div>
                            <p className="mt-1 text-xs text-slate-400">{CAMOS[previewCamoId].desc}</p>
                          </div>
                          <div
                            className={`camo-shimmer h-10 w-10 shrink-0 rounded-xl border border-white/20 ${
                              CAMOS[previewCamoId].animated ? 'camo-flow' : ''
                            }`}
                            style={{ backgroundImage: camoSwatchGradient(CAMOS[previewCamoId]) }}
                          />
                        </div>

                        {CAMOS[previewCamoId].milestone && !hud.unlockedCamos[previewCamoId] && (
                          <div className="mt-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[11px] font-semibold text-amber-200">
                            <div>Free Unlock Milestone: {CAMOS[previewCamoId].milestone?.label} (or buy now)</div>
                            <div className="mt-1 font-mono text-[10px] text-amber-300">
                              {previewCamoId === 'crimson_carbon'
                                ? `Progress: ${Math.min(35, hud.stats.totalKills)} / 35 Total Kills`
                                : previewCamoId === 'arctic_cryo'
                                  ? `Progress: ${Math.min(15, hud.headshots)} / 15 Run Headshots`
                                  : `Progress: Wave ${Math.min(10, Math.max(hud.wave, hud.stats.bestWave))} / 10`}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-3 space-y-2">
                        <button
                          type="button"
                          onClick={() => engine.buyOrEquipCamo(previewCamoId, camoWeaponId)}
                          className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 font-display text-xs font-black transition ${
                            hud.weaponCamos[camoWeaponId] === previewCamoId
                              ? 'border border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                              : hud.unlockedCamos[previewCamoId]
                                ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                                : CAMOS[previewCamoId].cost === 0
                                  ? 'border border-slate-700 bg-slate-900 text-slate-400'
                                  : hud.credits >= CAMOS[previewCamoId].cost
                                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                    : 'border border-rose-500/40 bg-slate-900 text-rose-300'
                          }`}
                        >
                          {hud.weaponCamos[camoWeaponId] === previewCamoId ? (
                            <>
                              <Check className="h-4 w-4" />
                              <span>EQUIPPED ON {WEAPONS[camoWeaponId].shortName}</span>
                            </>
                          ) : hud.unlockedCamos[previewCamoId] ? (
                            <span>APPLY TO {WEAPONS[camoWeaponId].shortName}</span>
                          ) : CAMOS[previewCamoId].cost === 0 ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>MILESTONE LOCKED</span>
                            </>
                          ) : (
                            <span>
                              UNLOCK & APPLY — ${CAMOS[previewCamoId].cost.toLocaleString()}
                            </span>
                          )}
                        </button>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => engine.applyCamoToAllWeapons(previewCamoId)}
                            className="cursor-pointer rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 font-display text-[10px] font-black text-slate-200 hover:border-amber-400 hover:text-amber-200"
                          >
                            APPLY TO ALL 11
                          </button>
                          <button
                            type="button"
                            disabled={!hud.ownedWeapons[camoWeaponId]}
                            onClick={() => engine.inspectWeaponFromShop(camoWeaponId)}
                            className={`flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 font-display text-[10px] font-black transition ${
                              hud.ownedWeapons[camoWeaponId]
                                ? 'cursor-pointer border-cyan-500/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                                : 'cursor-not-allowed border-slate-800 bg-slate-900/50 text-slate-500'
                            }`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>INSPECT 3D [I]</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Camo Skin Grid */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {CAMO_ORDER.map((cid) => {
                      const c = CAMOS[cid];
                      const unlocked = hud.unlockedCamos[cid];
                      const equippedOnSelected = (hud.weaponCamos[camoWeaponId] ?? 'default') === cid;
                      const previewing = previewCamoId === cid;
                      const canAfford = hud.credits >= c.cost;
                      return (
                        <div
                          key={cid}
                          onClick={() => setPreviewCamoId(cid)}
                          className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-3 transition ${
                            equippedOnSelected
                              ? 'border-emerald-400/80 bg-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.16)]'
                              : previewing
                                ? 'border-amber-400/80 bg-slate-950'
                                : 'border-slate-800 bg-slate-950/85 hover:border-slate-600'
                          }`}
                        >
                          <div>
                            <div
                              className={`camo-shimmer relative h-14 w-full overflow-hidden rounded-xl border border-white/15 ${
                                c.animated ? 'camo-flow' : ''
                              }`}
                              style={{ backgroundImage: camoSwatchGradient(c) }}
                            >
                              <div className="absolute left-2 top-1.5 flex items-center gap-1">
                                <span
                                  className={`rounded border px-1.5 py-0.5 font-display text-[8px] font-black uppercase shadow ${
                                    CAMO_RARITY_STYLE[c.rarity]
                                  }`}
                                >
                                  {c.rarity.replace('_', ' ')}
                                </span>
                                {c.animated && (
                                  <span className="rounded border border-cyan-400/50 bg-slate-950/80 px-1.5 py-0.5 font-display text-[8px] font-black text-cyan-300">
                                    ANIMATED
                                  </span>
                                )}
                              </div>
                              {equippedOnSelected && (
                                <span className="absolute right-2 top-1.5 rounded bg-emerald-500 px-1.5 py-0.5 font-display text-[8px] font-black text-slate-950 shadow">
                                  ACTIVE
                                </span>
                              )}
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span className="font-display text-xs font-black text-white">{c.name}</span>
                              {!unlocked && (
                                <span
                                  className={`font-display text-[10px] font-black ${
                                    c.cost === 0
                                      ? 'text-amber-300'
                                      : canAfford
                                        ? 'text-amber-300'
                                        : 'text-rose-400'
                                  }`}
                                >
                                  {c.cost === 0 ? 'FREE' : `$${c.cost.toLocaleString()}`}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {!unlocked && c.milestone ? `Free at ${c.milestone.label} — ${c.desc}` : c.desc}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewCamoId(cid);
                              engine.buyOrEquipCamo(cid, camoWeaponId);
                            }}
                            className={`mt-2.5 w-full cursor-pointer rounded-xl py-1.5 font-display text-[10px] font-black transition ${
                              equippedOnSelected
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : unlocked
                                  ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                                  : c.cost === 0
                                    ? 'border border-slate-700 bg-slate-900 text-slate-400'
                                    : canAfford
                                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                      : 'border border-rose-500/40 bg-slate-900 text-rose-300'
                            }`}
                          >
                            {equippedOnSelected
                              ? 'EQUIPPED'
                              : unlocked
                                ? `EQUIP ON ${WEAPONS[camoWeaponId].shortName}`
                                : c.cost === 0
                                  ? 'LOCKED (MILESTONE)'
                                  : `BUY & APPLY — $${c.cost.toLocaleString()}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ELEMENTAL AMMO */}
              {hud.shopTab === 'ammo' && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {(Object.keys(AMMO_MODS) as AmmoModId[]).map((id) => {
                    const m = AMMO_MODS[id];
                    const owned = hud.ownedAmmoMods[id];
                    const equipped = hud.ammoMod === id;
                    const canAfford = hud.credits >= m.cost;
                    const Icon = id === 'cryo' ? Snowflake : id === 'fire' ? Flame : id === 'lightning' ? Zap : Crosshair;
                    const iconColor =
                      id === 'cryo'
                        ? 'text-sky-400'
                        : id === 'fire'
                          ? 'text-orange-400'
                          : id === 'lightning'
                            ? 'text-purple-400'
                            : 'text-slate-300';
                    return (
                      <div
                        key={id}
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${
                          equipped ? 'border-purple-400/80 bg-slate-950' : 'border-slate-800 bg-slate-950/90'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-900">
                            <Icon className={`h-5 w-5 ${iconColor}`} />
                          </div>
                          <div>
                            <div className="font-display text-sm font-black text-white">{m.name}</div>
                            <p className="mt-0.5 text-xs text-slate-400">{m.desc}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => engine.buyOrEquipAmmoMod(id)}
                          className={`shrink-0 cursor-pointer rounded-xl px-4 py-2 font-display text-xs font-black ${
                            equipped
                              ? 'bg-emerald-500 text-slate-950'
                              : owned
                                ? 'bg-purple-400 text-slate-950 hover:bg-purple-300'
                                : canAfford
                                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                  : 'border border-slate-700 bg-slate-900 text-rose-300'
                          }`}
                        >
                          {equipped ? 'ACTIVE' : owned ? 'EQUIP' : `$${m.cost.toLocaleString()}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI SQUAD MATE MODAL [N] (Solo only) */}
      {hud.screen === 'npc' && !hud.coop.roomCode && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/88 p-3 sm:p-4">
          <div
            style={menuCardStyle}
            className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-cyan-500/50 bg-slate-900 p-4 shadow-2xl sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-lg font-black text-cyan-300 sm:text-xl">SPEC-OPS AI SQUAD MATE</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>
                    Credits: <span className="font-bold text-amber-300">${hud.credits.toLocaleString()}</span>
                    {hud.npc.unlocked &&
                      ` • HP ${hud.npc.hp}/${hud.npc.maxHp} • ARMOR ${hud.npc.armor}/${hud.npc.maxArmor}`}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-display text-[9px] font-black ${
                      hud.coop.roomCode
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {hud.coop.roomCode ? 'CO-OP LIVE — DOES NOT PAUSE' : 'PAUSED WHILE IN MENU'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hud.toast && (
                  <div className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3 py-1 text-xs font-bold text-cyan-200">
                    {hud.toast}
                  </div>
                )}
                <MenuSizeStepper uiScale={uiScale} onUpdateUiScale={onUpdateUiScale} />
                {hud.npc.unlocked && (
                  <button
                    onClick={() => engine.toggleNpcHold()}
                    className="cursor-pointer rounded-lg border border-cyan-400/60 bg-slate-800 px-3 py-1.5 text-xs font-bold text-cyan-200"
                  >
                    MODE: {hud.npc.holdPosition ? 'HOLD POSITION' : 'FOLLOW ME'}
                  </button>
                )}
                <button
                  onClick={() => engine.resumeGame()}
                  className="cursor-pointer rounded-lg bg-emerald-500 px-4 py-1.5 font-display text-xs font-black text-slate-950"
                >
                  CLOSE {hud.isMobile ? '' : '[N]'}
                </button>
              </div>
            </div>

            {!hud.npc.unlocked ? (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-300">
                  Deploy an autonomous Spec-Ops AI Squad Mate who fights alongside you with upgradeable weapons & armor.
                </p>
                <button
                  onClick={() => engine.unlockNpc()}
                  className="mt-5 cursor-pointer rounded-xl bg-cyan-400 px-8 py-3 font-display text-sm font-black text-slate-950 hover:bg-cyan-300"
                >
                  DEPLOY SQUAD MATE (${NPC_UNLOCK_COST.toLocaleString()})
                </button>
              </div>
            ) : (
              <div className="custom-scroll mt-3 flex-1 space-y-4 overflow-y-auto pr-1">
                {/* Armor & Medkit */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {(Object.keys(NPC_ARMOR_SHOP) as Array<keyof typeof NPC_ARMOR_SHOP>).map((k) => {
                    const item = NPC_ARMOR_SHOP[k];
                    const isTier = 'maxArmor' in item;
                    const cost = isTier && hud.npc.maxArmor >= item.maxArmor ? item.refillCost : item.cost;
                    return (
                      <button
                        key={k}
                        onClick={() => engine.npcBuyArmor(k)}
                        className="cursor-pointer rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-left hover:border-cyan-400"
                      >
                        <div className="text-[11px] font-bold text-slate-200">{item.label}</div>
                        <div className="font-display text-xs font-black text-amber-300">${cost.toLocaleString()}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Squad Mate Weapons */}
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {WEAPON_ORDER.map((id) => {
                    const w = WEAPONS[id];
                    const owned = hud.npc.ownedWeapons.includes(id);
                    const equipped = hud.npc.equippedId === id;
                    const buyCost = Math.round(w.cost * 1.15);
                    const upg = hud.npc.upgrades[id] || { dmg: 0, rof: 0, reload: 0, mag: 0 };
                    return (
                      <div key={id} className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                        <div className="flex items-center justify-between">
                          <div className="font-display text-xs font-black text-white">{w.name}</div>
                          <button
                            onClick={() => engine.npcBuyOrEquipWeapon(id)}
                            className={`cursor-pointer rounded-lg px-3 py-1 font-display text-[11px] font-black ${
                              equipped
                                ? 'bg-emerald-500 text-slate-950'
                                : owned
                                  ? 'bg-slate-700 text-white'
                                  : 'bg-amber-400 text-slate-950'
                            }`}
                          >
                            {equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `$${buyCost.toLocaleString()}`}
                          </button>
                        </div>
                        {owned && (
                          <div className="mt-2 grid grid-cols-4 gap-1">
                            {(['dmg', 'rof', 'reload', 'mag'] as NpcUpgradeStat[]).map((st) => {
                              const lv = upg[st];
                              const cost = Math.round((w.cost * 0.3 + 400) * (1 + lv * 0.85));
                              return (
                                <button
                                  key={st}
                                  disabled={lv >= 5}
                                  onClick={() => engine.npcUpgradeWeapon(id, st)}
                                  className="cursor-pointer rounded border border-slate-700 bg-slate-900 py-1 text-[10px] font-bold text-slate-200 hover:border-cyan-400 disabled:opacity-50"
                                >
                                  <div>{st.toUpperCase()} {lv}/5</div>
                                  <div className="text-[9px] text-amber-300">{lv >= 5 ? 'MAX' : `$${cost}`}</div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* GAME OVER SCREEN */}
      {hud.screen === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-4">
          <div
            style={menuCardStyle}
            className="w-full max-w-md rounded-2xl border border-rose-500/60 bg-slate-900 p-6 text-center shadow-2xl"
          >
            <h2 className="font-display text-3xl font-black tracking-wider text-rose-500">MISSION FAILED</h2>
            <p className="mt-1 text-xs text-slate-400">
              {hud.coop.roomCode
                ? `All SWAT officers are down on Wave ${hud.wave}`
                : `Your sector fell on Wave ${hud.wave}`}
            </p>
            {hud.coop.roomCode && (
              <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-sky-400/50 bg-sky-500/15 px-3 py-0.5 font-display text-[10px] font-black text-sky-200">
                CO-OP ROOM {hud.coop.roomCode}
              </div>
            )}
            <div className="mt-3 flex items-center justify-center gap-2.5 rounded-xl border border-rose-500/50 bg-rose-950/55 px-3.5 py-2.5 text-left shadow-inner">
              <Trash2 className="h-4 w-4 shrink-0 text-rose-400" />
              <div>
                <div className="font-display text-xs font-black tracking-wider text-rose-300">
                  SAVE DELETED
                </div>
                <div className="text-[11px] leading-snug text-rose-100/85">
                  {hud.coop.roomCode && !hud.coop.isHost
                    ? 'Squad defeated — Host run save erased because the mission was lost.'
                    : hud.missionFailSaveDeleted
                      ? 'You lost the mission — this run’s saved progress has been permanently deleted.'
                      : 'Mission lost — run progress erased with no save kept on defeat.'}
                </div>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {[
                ['FINAL SCORE', hud.score.toLocaleString()],
                ['WAVE REACHED', hud.wave],
                ['ZOMBIES KILLED', hud.kills],
                ['HEADSHOTS', hud.headshots],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                  <div className="text-[10px] font-bold text-slate-400">{label}</div>
                  <div className="font-display text-lg font-black text-white">{val}</div>
                </div>
              ))}
            </div>
            {hud.coop.roomCode ? (
              <div className="mt-5 flex flex-col gap-2">
                {hud.coop.isHost ? (
                  <button
                    onClick={() => engine.returnCoopToLobby()}
                    className="w-full cursor-pointer rounded-xl bg-sky-500 py-3 font-display text-sm font-black text-slate-950 hover:bg-sky-400"
                  >
                    RETURN TO SWAT LOBBY
                  </button>
                ) : (
                  <div className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 font-display text-xs font-bold text-slate-400">
                    WAITING FOR HOST TO RETURN TO LOBBY...
                  </div>
                )}
                <button
                  onClick={() => engine.leaveCoopRoom()}
                  className="w-full cursor-pointer rounded-xl border border-rose-500/60 bg-rose-950/60 py-2.5 font-display text-xs font-black text-rose-200 hover:bg-rose-900/70"
                >
                  LEAVE CO-OP & MAIN MENU
                </button>
              </div>
            ) : (
              <div className="mt-5 flex gap-2.5">
                <button
                  onClick={() => engine.startNewGame()}
                  className="flex-1 cursor-pointer rounded-xl bg-rose-600 py-3 font-display text-sm font-black text-white hover:bg-rose-500"
                >
                  PLAY AGAIN
                </button>
                <button
                  onClick={() => engine.returnToMenu()}
                  className="flex-1 cursor-pointer rounded-xl border border-slate-700 bg-slate-800 py-3 font-display text-sm font-bold text-slate-200 hover:bg-slate-700"
                >
                  MAIN MENU
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SQUAD ROOM CODE ENTRY MODAL FOR REGULAR OPERATORS */}
      {selectedSquadForCodeEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          onClick={() => setSelectedSquadForCodeEntry(null)}
        >
          <div
            style={menuCardStyle}
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-400" />
                <h3 className="font-display text-sm font-black text-white">
                  JOIN {selectedSquadForCodeEntry.hostName.toUpperCase()}'S SQUAD
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSquadForCodeEntry(null)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <p className="text-xs text-slate-300">
                Squad matches are private to teammates. Enter the 5-character Room Code given by this squad's host to join.
              </p>

              <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] font-semibold text-amber-300">
                🔒 Only Admin can join squads without a room code. Teammates must enter the host's room code.
              </div>

              <div>
                <label className="mb-1.5 block font-display text-[10px] font-bold tracking-wider text-slate-400" htmlFor="squad-dialog-code">
                  SQUAD ROOM CODE
                </label>
                <input
                  id="squad-dialog-code"
                  type="text"
                  maxLength={6}
                  autoFocus
                  value={promptedCode}
                  onChange={(e) => {
                    setPromptedCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                    setPromptCodeError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleJoinSquadWithPromptedCode();
                    }
                  }}
                  placeholder="CODE"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-center font-mono text-lg font-black tracking-[0.25em] text-amber-300 uppercase outline-none focus:border-amber-400"
                />
                {promptCodeError && (
                  <p className="mt-1.5 text-[11px] font-semibold text-rose-400">{promptCodeError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedSquadForCodeEntry(null)}
                  className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 font-display text-xs font-bold text-slate-300 hover:bg-slate-700 hover:text-white"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  disabled={promptedCode.trim().length < 4 || hud.coop.connecting}
                  onClick={handleJoinSquadWithPromptedCode}
                  className="cursor-pointer rounded-xl bg-amber-400 px-5 py-2 font-display text-xs font-black text-slate-950 shadow transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {hud.coop.connecting ? 'CONNECTING...' : 'JOIN SQUAD'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OPERATOR TITLES PICKER MODAL */}
      {titlePickerOpen && profile && (() => {
        const equippedDefs = equippedTitleIds
          .map((id) => getPlayerTitleDef(id))
          .filter((d): d is NonNullable<typeof d> => d !== null);
        const profileIsAdmin = isAdminDeveloper(profile.usernameKey || profile.displayName);
        const profileIsTest = !profileIsAdmin && isTesterPlayer(profile.usernameKey || profile.displayName);
        const rarityStyle: Record<PlayerTitleRarity, { label: string; cls: string }> = {
          starter: { label: 'STARTER', cls: 'border-slate-600/80 bg-slate-800/80 text-slate-300' },
          tactical: { label: 'TACTICAL', cls: 'border-sky-500/60 bg-sky-500/15 text-sky-300' },
          veteran: { label: 'VETERAN', cls: 'border-amber-500/60 bg-amber-500/15 text-amber-300' },
          elite: { label: 'ELITE', cls: 'border-violet-400/65 bg-violet-500/15 text-violet-200' },
          legendary: { label: 'LEGENDARY', cls: 'border-amber-300/80 bg-amber-500/20 text-amber-200' },
          mythic: { label: 'MYTHIC', cls: 'border-fuchsia-400/80 bg-fuchsia-500/20 text-fuchsia-200' },
        };
        const greetingTitles = equippedDefs.map((d) => d.name.toUpperCase()).join(' • ');

        return (
          <div
            className="pointer-events-auto fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-5"
            onClick={() => setTitlePickerOpen(false)}
          >
            <div
              className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-cyan-400/50 bg-slate-900/95 shadow-[0_0_50px_rgba(6,182,212,0.22)]"
              style={{ transform: `scale(${uiScale.menuScale})` }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/80 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/55 bg-cyan-500/15 text-cyan-300">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-black tracking-wider text-white sm:text-lg">
                      OPERATOR TITLES
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Equip up to {MAX_EQUIPPED_TITLES} titles at once • Displayed beside your name everywhere
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-black text-emerald-200">
                    {equippedTitleIds.length}/{MAX_EQUIPPED_TITLES} EQUIPPED
                  </span>
                  <span className="rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 font-mono text-[11px] font-black text-cyan-200">
                    {unlockedTitleIds.length} / {PLAYER_TITLE_ORDER.length} UNLOCKED
                  </span>
                  <button
                    type="button"
                    onClick={() => setTitlePickerOpen(false)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 transition hover:border-rose-400/70 hover:text-white"
                    aria-label="Close Titles Modal"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Live Nameplate, Dual Slots & Welcome Preview */}
              <div className="space-y-2.5 border-b border-slate-800 bg-slate-950/60 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-display text-[9px] font-black tracking-[0.2em] text-slate-400">
                      LIVE NAMEPLATE &amp; WELCOME PREVIEW
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-display text-sm font-black tracking-wide ${
                          profileIsAdmin ? 'text-amber-200' : profileIsTest ? 'text-purple-200' : 'text-white'
                        }`}
                      >
                        {profile.displayName}
                      </span>
                      {profileIsAdmin && (
                        <>
                          <span className="text-xs text-slate-400">•</span>
                          <AdminDevBadge size="xs" />
                        </>
                      )}
                      {profileIsTest && (
                        <>
                          <span className="text-xs text-slate-400">•</span>
                          <TesterBadge size="xs" />
                        </>
                      )}
                      {equippedDefs.length > 0 ? (
                        <PlayerTitleBadges
                          titleIds={equippedTitleIds}
                          size="sm"
                          dotClassName="text-xs text-slate-400"
                        />
                      ) : (
                        <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          No Custom Titles
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Login greeting:{' '}
                      <span className="font-display font-bold text-cyan-200">
                        {greetingTitles
                          ? `WELCOME BACK, ${greetingTitles} ${profile.displayName}`
                          : `WELCOME BACK, ${profile.displayName}`}
                      </span>
                    </div>
                  </div>

                  {equippedTitleIds.length > 0 && (
                    <button
                      type="button"
                      disabled={equippingTitleKey !== null}
                      onClick={() => void handleUpdateTitles([], '__clear_all__')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-display text-[10px] font-black text-slate-300 transition hover:border-rose-400/70 hover:bg-rose-950/50 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {equippingTitleKey === '__clear_all__' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                      <span>CLEAR ALL</span>
                    </button>
                  )}
                </div>

                {/* Equipped Dual Slot Strip */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[0, 1].map((slotIdx) => {
                    const slotTitleId = equippedTitleIds[slotIdx] ?? null;
                    const slotDef = getPlayerTitleDef(slotTitleId);
                    const removeKey = `__remove_slot_${slotIdx}__`;
                    return (
                      <div
                        key={slotIdx}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                          slotDef
                            ? 'border-emerald-400/50 bg-emerald-950/25'
                            : 'border-dashed border-slate-700/80 bg-slate-900/60'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] font-black text-slate-300">
                            SLOT {slotIdx + 1}
                          </span>
                          {slotDef ? (
                            <PlayerTitleBadge titleId={slotDef.id} size="xs" />
                          ) : (
                            <span className="truncate font-mono text-[10px] text-slate-500">
                              Empty — pick a title below
                            </span>
                          )}
                        </div>
                        {slotDef && (
                          <button
                            type="button"
                            disabled={equippingTitleKey !== null}
                            onClick={() => {
                              const next = equippedTitleIds.filter((t) => t !== slotDef.id);
                              void handleUpdateTitles(next, removeKey);
                            }}
                            title={`Remove ${slotDef.name} from Slot ${slotIdx + 1}`}
                            className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded border border-slate-700 bg-slate-900 text-slate-400 transition hover:border-rose-400/70 hover:bg-rose-950/60 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {equippingTitleKey === removeKey ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <X className="h-3 w-3" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Titles Grid */}
              <div className="custom-scroll flex-1 overflow-y-auto p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {PLAYER_TITLE_ORDER.map((id) => {
                    const def = PLAYER_TITLES[id];
                    const unlocked = isPlayerTitleUnlocked(id, effectiveTitleStats, profile.camos);
                    const slotIndex = equippedTitleIds.indexOf(id);
                    const equipped = slotIndex !== -1;
                    const progress = def.getProgress(effectiveTitleStats, profile.camos);
                    const rMeta = rarityStyle[def.rarity];
                    const isBusyAny = equippingTitleKey !== null;

                    return (
                      <div
                        key={id}
                        className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 transition ${
                          equipped
                            ? 'border-emerald-400/80 bg-emerald-950/25 shadow-[0_0_18px_rgba(52,211,153,0.18)]'
                            : unlocked
                              ? 'border-slate-700/90 bg-slate-950/80 hover:border-cyan-400/60'
                              : 'border-slate-800/90 bg-slate-950/50 opacity-75'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <PlayerTitleBadge titleId={id} size="sm" />
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-black tracking-wider ${rMeta.cls}`}
                            >
                              {rMeta.label}
                            </span>
                          </div>

                          <div className="text-[11px] font-medium text-slate-300">{def.unlockLabel}</div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between font-mono text-[10px]">
                              <span className={unlocked ? 'font-bold text-emerald-300' : 'text-slate-400'}>
                                {progress.label}
                              </span>
                              <span className={unlocked ? 'font-black text-emerald-300' : 'text-slate-400'}>
                                {progress.pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${progress.pct}%`,
                                  backgroundColor: unlocked ? '#34d399' : def.accentHex,
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
                          {equipped ? (
                            <>
                              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1 font-display text-[10px] font-black text-emerald-200">
                                <Check className="h-3.5 w-3.5" />
                                <span>SLOT {slotIndex + 1}</span>
                              </span>
                              <button
                                type="button"
                                disabled={isBusyAny}
                                onClick={() => {
                                  const next = equippedTitleIds.filter((t) => t !== id);
                                  void handleUpdateTitles(next, `unequip:${id}`);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-display text-[10px] font-black text-slate-300 transition hover:border-rose-400/70 hover:bg-rose-950/60 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {equippingTitleKey === `unequip:${id}` ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <X className="h-3 w-3" />
                                )}
                                <span>REMOVE</span>
                              </button>
                            </>
                          ) : unlocked ? (
                            equippedTitleIds.length < MAX_EQUIPPED_TITLES ? (
                              <button
                                type="button"
                                disabled={isBusyAny}
                                onClick={() => {
                                  const next = [...equippedTitleIds, id];
                                  void handleUpdateTitles(next, `equip:${id}`);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1 font-display text-[10px] font-black text-slate-950 shadow transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {equippingTitleKey === `equip:${id}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {equippingTitleKey === `equip:${id}`
                                    ? 'EQUIPPING...'
                                    : `EQUIP SLOT ${equippedTitleIds.length + 1}`}
                                </span>
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusyAny}
                                  onClick={() => {
                                    const next: PlayerTitleId[] = [id, equippedTitleIds[1]].filter(
                                      (x): x is PlayerTitleId => Boolean(x)
                                    );
                                    void handleUpdateTitles(next, `slot1:${id}`);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/70 bg-cyan-500/20 px-2.5 py-1 font-display text-[10px] font-black text-cyan-200 transition hover:bg-cyan-400 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {equippingTitleKey === `slot1:${id}` ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Sparkles className="h-3 w-3" />
                                  )}
                                  <span>SLOT 1</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusyAny}
                                  onClick={() => {
                                    const next: PlayerTitleId[] = [equippedTitleIds[0], id].filter(
                                      (x): x is PlayerTitleId => Boolean(x)
                                    );
                                    void handleUpdateTitles(next, `slot2:${id}`);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-400/70 bg-sky-500/20 px-2.5 py-1 font-display text-[10px] font-black text-sky-200 transition hover:bg-sky-400 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {equippingTitleKey === `slot2:${id}` ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Sparkles className="h-3 w-3" />
                                  )}
                                  <span>SLOT 2</span>
                                </button>
                              </div>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 font-display text-[10px] font-bold text-slate-500">
                              <Lock className="h-3 w-3" />
                              <span>LOCKED</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SETTINGS MODAL (Audio, Controls, Keybinds, Lighting & Display — Main Menu & Pause Menu) */}
      {(hud.screen === 'menu' || hud.screen === 'paused') && settingsModalOpen && (
        <div
          className={`fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 ${
            hud.screen === 'paused' ? 'bg-slate-950/60' : 'bg-slate-950/88'
          }`}
          onClick={() => setSettingsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
        >
          <div
            style={menuCardStyle}
            onClick={(e) => e.stopPropagation()}
            className="custom-scroll max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900/95 p-4 text-left shadow-2xl backdrop-blur-sm sm:p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Settings className="h-4 w-4 text-cyan-400" />
                  <span className="font-display text-[11px] font-black tracking-[0.2em] text-cyan-300 uppercase">
                    {hud.screen === 'paused' ? 'Pause Settings' : 'Dead Zone 3D'}
                  </span>
                  <span className="text-xs text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-medium text-slate-400">Settings</span>
                </div>
                <h2
                  id="settings-modal-title"
                  className="mt-1.5 font-display text-lg font-black tracking-wide text-slate-100 sm:text-xl"
                >
                  Controls, Audio, Lights &amp; Display
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                aria-label="Close settings"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-300 transition hover:border-slate-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Audio Section */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 font-display text-[10px] font-bold tracking-[0.2em] text-emerald-300 uppercase">
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Audio</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/85 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => engine.setMusicEnabled(!hud.musicEnabled)}
                    className={`cursor-pointer rounded-lg border px-3.5 py-1.5 font-display text-[11px] font-black transition ${
                      hud.musicEnabled
                        ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500'
                    }`}
                  >
                    MUSIC: {hud.musicEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.setSfxEnabled(!hud.sfxEnabled)}
                    className={`cursor-pointer rounded-lg border px-3.5 py-1.5 font-display text-[11px] font-black transition ${
                      hud.sfxEnabled
                        ? 'border-sky-400/70 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500'
                    }`}
                  >
                    SFX: {hud.sfxEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* Controls & Keybinds Section */}
              <div className="border-t border-slate-800/90 pt-4">
                <div className="mb-2 font-display text-[10px] font-bold tracking-[0.2em] text-cyan-300 uppercase">
                  Controls &amp; Keybinds
                </div>

                {/* Device & Controls Mode Auto-Switch Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/85 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    {hud.isMobile ? (
                      <Smartphone className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Monitor className="h-4 w-4 text-sky-400" />
                    )}
                    <div className="text-left">
                      <div className="font-display text-[10px] font-black tracking-wider text-slate-200">
                        CONTROLS MODE
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Active:{' '}
                        <span className={hud.isMobile ? 'font-bold text-emerald-300' : 'font-bold text-sky-300'}>
                          {hud.isMobile ? 'MOBILE TOUCH' : 'PC KEYBOARD & MOUSE'}
                        </span>
                        {hud.controlMode === 'auto' && (
                          <span className="ml-1 text-slate-500">• Touch = Mobile, Mouse/Key = PC</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['auto', 'AUTO'],
                        ['pc', 'PC'],
                        ['mobile', 'MOBILE'],
                      ] as Array<[ControlMode, string]>
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        data-keep-mobile={mode === 'mobile' ? 'true' : undefined}
                        onClick={() => engine.setControlMode(mode)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1.5 font-display text-[10px] font-black transition ${
                          hud.controlMode === mode
                            ? 'border-amber-400 bg-amber-400 text-slate-950'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {label}
                      </button>
                    ))}

                    <button
                      type="button"
                      data-keep-mobile="true"
                      onClick={() => engine.setAimAssist(!hud.aimAssist)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 font-display text-[10px] font-black transition ${
                        hud.aimAssist
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      AIM ASSIST: {hud.aimAssist ? 'ON' : 'OFF'}
                    </button>

                    {hud.isMobile && (
                      <button
                        type="button"
                        data-keep-mobile="true"
                        onClick={() => engine.setAutoFire(!hud.autoFire)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1.5 font-display text-[10px] font-black transition ${
                          hud.autoFire
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                            : 'border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        AUTO-FIRE: {hud.autoFire ? 'ON' : 'OFF'}
                      </button>
                    )}

                    <button
                      type="button"
                      data-keep-mobile="true"
                      onClick={() => {
                        setSettingsModalOpen(false);
                        onOpenCustomizer();
                      }}
                      className="flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-400/70 bg-emerald-500/15 px-2.5 py-1.5 font-display text-[10px] font-black text-emerald-200 transition hover:bg-emerald-500/25"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      <span>CUSTOMIZE HUD</span>
                    </button>
                  </div>
                </div>

                {/* Controls Summary (Adapts Automatically to Mobile or PC) */}
                {hud.isMobile ? (
                  <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 rounded-xl border border-emerald-500/30 bg-slate-950/80 p-3 text-xs text-slate-300 sm:grid-cols-2 sm:p-3.5">
                    <div><span className="font-bold text-emerald-300">Free Left Stick</span> — Touch Anywhere on Left to Move &amp; Sprint</div>
                    <div><span className="font-bold text-emerald-300">Drag Screen</span> — Look &amp; Aim (Aim Assist {hud.aimAssist ? 'On' : 'Off'})</div>
                    <div><span className="font-bold text-emerald-300">Hold FIRE + Drag</span> — Shoot / Charge Railgun &amp; Track</div>
                    <div><span className="font-bold text-emerald-300">EMP / SKILL / C4 / TURRET</span> — Dedicated Tactical Buttons</div>
                    <div><span className="font-bold text-emerald-300">DOCS Button</span> — Instant Cover (2× Tap Blue Icon to Return)</div>
                    <div><span className="font-bold text-emerald-300">CUSTOMIZE HUD</span> — Move All Buttons, Prompts &amp; Touch Zone</div>
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs text-slate-300 sm:grid-cols-2 sm:p-3.5">
                    <div><span className="font-bold text-amber-300">WASD / Shift / Space</span> — Move, Sprint, Jump (Flight Up)</div>
                    <div><span className="font-bold text-amber-300">LMB or F / RMB or C</span> — Fire (Hold Railgun) / Aim (ADS)</div>
                    <div><span className="font-bold text-amber-300">1–0, - / Scroll</span> — Switch Weapons</div>
                    <div><span className="font-bold text-amber-300">R / G / Z / J</span> — Reload / Frag / Shove / EMP</div>
                    <div><span className="font-bold text-amber-300">B / N / T / Q</span> — Armory / Squad / Ability (Flight Down)</div>
                    <div><span className="font-bold text-amber-300">E / U / Y / Tab</span> — Doors / Upgrade / Mystery Box / Map</div>
                    <div><span className="font-bold text-amber-300">V / X / M / L</span> — C4 / Turret / Heal Bot / Flashlight</div>
                    <div><span className="font-bold text-amber-300">K / H / P / 2×O</span> — Rush / Revive / Pause / Docs Cover</div>
                  </div>
                )}
              </div>

              {/* Lighting & Display Section */}
              <div className="border-t border-slate-800/90 pt-4">
                <div className="font-display text-[10px] font-bold tracking-[0.2em] text-amber-300 uppercase">
                  Display, Lighting &amp; Graphics
                </div>

                {/* Dynamic Map-Themed Day/Night Cycle Toggle */}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <Sun className="h-4 w-4 text-amber-300" />
                    <div>
                      <div className="font-display text-[10px] font-black tracking-wider text-slate-200">
                        DYNAMIC DAY / NIGHT LIGHTS
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {hud.dynamicLights
                          ? `Map-themed cycle active (${
                              hud.dayCyclePhase < 0.08 || hud.dayCyclePhase >= 0.92
                                ? 'Dawn'
                                : hud.dayCyclePhase < 0.42
                                  ? 'Daylight'
                                  : hud.dayCyclePhase < 0.58
                                    ? 'Sunset'
                                    : 'Night'
                            })`
                          : 'Locked to classic map night atmosphere'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => engine.setDynamicLights(!hud.dynamicLights)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 font-display text-[10px] font-black transition ${
                      hud.dynamicLights
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500'
                    }`}
                  >
                    {hud.dynamicLights ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* UI & Menu Size Customizer */}
                <UiSizePanel uiScale={uiScale} onUpdateUiScale={onUpdateUiScale} />

                {/* Lighting Quality Slider */}
                <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2 sm:mt-3.5 sm:px-4 sm:py-2.5">
                  <span className="text-[11px] font-bold text-slate-300 sm:text-xs">LIGHTING &amp; SHADOW QUALITY</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={hud.lightQuality}
                    onChange={(e) => engine.setLightQuality(Number(e.target.value))}
                    className="w-32 accent-emerald-400 sm:w-44"
                  />
                  <span className="w-10 text-right font-mono text-xs text-emerald-300">{hud.lightQuality}%</span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="cursor-pointer rounded-xl bg-cyan-400 px-5 py-2 font-display text-xs font-black tracking-wider text-slate-950 uppercase transition hover:bg-cyan-300"
              >
                {hud.screen === 'paused' ? 'Back to Pause Menu' : 'Done'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LATEST UPDATE NOTES MODAL */}
      <UpdateNotesModal
        open={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        menuScale={uiScale.menuScale}
      />

      {/* ALL BUG FIXES MODAL */}
      <BugFixesModal
        open={bugFixesModalOpen}
        onClose={() => setBugFixesModalOpen(false)}
        menuScale={uiScale.menuScale}
      />

      {/* EXCLUSIVE ADMIN DEVELOPER CONSOLE (Itztathim Account Only) */}
      <AdminDevMenu
        hud={hud}
        engine={engine}
        profileName={profile?.usernameKey || profile?.displayName}
        profileUid={profile?.uid ?? null}
        leaderboard={leaderboard}
        onRemoveLeaderboardScore={onRemoveLeaderboardScore}
        menuScale={uiScale.menuScale}
      />
    </>
  );
};
