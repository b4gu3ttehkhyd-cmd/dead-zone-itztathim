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
import { CoopChat } from './CoopChat';
import { GlobalMenuChat } from './GlobalMenuChat';
import { WeaponInventoryModal } from './WeaponInventoryModal';
import { getHotbarKeyLabel } from '../game/weaponInventory';
import type { GlobalChatMessage } from '../game/globalChatUtils';
import {
  ABILITIES,
  AbilityId,
  AMMO_MODS,
  AmmoModId,
  ARMOR_ORDER,
  ARMOR_TIERS,
  ArmorId,
  AUDIO_VOLUME_CATEGORIES,
  BIO_PERKS,
  BioPerkId,
  CAMO_ORDER,
  CamoId,
  CamoRarity,
  CAMOS,
  ControlMode,
  CoopLeaderboardEntry,
  CoopLeaderboardSortKey,
  DEFAULT_AUDIO_VOLUMES,
  DEFAULT_UI_SCALE,
  FLIGHT_COOLDOWN_MAX_LV,
  FLIGHT_COOLDOWN_REDUCTION_PER_LV,
  GAME_UPDATE_NUMBER,
  GameVersionRecord,
  getAbilityCooldown,
  getFlightCooldownUpgradeCost,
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
  PLAYER_TITLE_CATEGORY,
  PLAYER_TITLE_ORDER,
  PLAYER_TITLES,
  PlayerProfileData,
  PlayerTitleCategory,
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
import { raceWithTimeout } from '../game/coopSaveUtils';
import { DeadZoneEngine } from '../game/engine';
import { buildWeaponViewmodel, WeaponViewRig } from '../game/models';
import { isEmbeddedIframe, launchFullScreenGame, preloadStandaloneBundle, getLastBlobUrl } from '../utils/fullscreenTab';
import { AdminDevBadge } from './AdminDevBadge';
import { PlayerTitleBadge, PlayerTitleBadges } from './PlayerTitleBadge';
import { PWAInstallButton } from './PWAInstallButton';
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
  globalChatMessages: GlobalChatMessage[];
  onSendGlobalChat: (text: string) => Promise<void>;
  onDeleteGlobalChat: (messageId: string) => Promise<void>;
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
  cloudVersion?: GameVersionRecord | null;
  onPublishCloudVersion?: (targetUpdate: number, headline?: string) => Promise<GameVersionRecord>;
  onPreviewWrongUpdate?: () => void;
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
      className="flex items-center gap-1 border border-[rgba(188,198,194,0.22)] bg-[#11171b] px-1.5 py-1"
      title="Resize Menu"
    >
      <span className="px-1 font-mono text-[9px] font-bold tracking-wider text-[#e4e1d6]/55 uppercase">UI</span>
      <button
        type="button"
        onClick={() => onUpdateUiScale({ ...uiScale, menuScale: Number((uiScale.menuScale - 0.08).toFixed(2)) })}
        className="flex h-6 w-6 cursor-pointer items-center justify-center border border-[rgba(188,198,194,0.20)] bg-[#0a0e11] font-mono text-xs font-bold text-[#e4e1d6] transition hover:border-[#9e2222] hover:text-[#c95656]"
      >
        -
      </button>
      <button
        type="button"
        onClick={() => onUpdateUiScale({ ...uiScale, menuScale: 1.0 })}
        title="Click to reset Menu Scale to 100%"
        className="min-w-[38px] cursor-pointer text-center font-mono text-[10px] font-bold text-[#c95656] hover:text-[#e4e1d6]"
      >
        {effectivePct}%
      </button>
      <button
        type="button"
        onClick={() => onUpdateUiScale({ ...uiScale, menuScale: Number((uiScale.menuScale + 0.08).toFixed(2)) })}
        className="flex h-6 w-6 cursor-pointer items-center justify-center border border-[rgba(188,198,194,0.20)] bg-[#0a0e11] font-mono text-xs font-bold text-[#e4e1d6] transition hover:border-[#9e2222] hover:text-[#c95656]"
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
      className={`${compact ? 'mt-3' : 'mt-3 sm:mt-4'} border border-[rgba(188,198,194,0.19)] bg-[#11171b] px-3 py-2.5 text-left`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#c95656]" />
          <div>
            <div className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#e4e1d6] uppercase">
              UI &amp; MENU SIZE
            </div>
            <div className="font-mono text-[10px] text-[#e4e1d6]/55">
              Overall <span className="text-[#c95656]">{Math.round(uiScale.overallScale * 100)}%</span> · Menus{' '}
              <span className="text-[#e4e1d6]">{Math.round(uiScale.menuScale * 100)}%</span> · HUD{' '}
              <span className="text-[#89bba3]">{Math.round(uiScale.hudScale * 100)}%</span>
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
                className={`cursor-pointer border px-2 py-1 font-mono text-[9px] font-bold transition ${
                  active
                    ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4]'
                    : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/75 hover:border-[#9e2222] hover:text-[#e4e1d6]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="cursor-pointer border border-[#4c7c66]/60 bg-[#4c7c66]/15 px-2 py-1 font-mono text-[9px] font-bold text-[#b4d1c2] transition hover:bg-[#4c7c66]/25"
          >
            {expanded ? 'HIDE' : 'CUSTOMIZE'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-2.5 space-y-2 border-t border-[rgba(188,198,194,0.16)] pt-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <div className="flex justify-between font-mono text-[10px] font-bold">
                <span className="text-[#c95656]">OVERALL UI</span>
                <span className="text-[#e4e1d6]">{Math.round(uiScale.overallScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={65}
                max={135}
                value={Math.round(uiScale.overallScale * 100)}
                onChange={(e) => onUpdateUiScale({ ...uiScale, overallScale: Number(e.target.value) / 100 })}
                className="mt-0.5 w-full accent-[#9e2222]"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-[10px] font-bold">
                <span className="text-[#e4e1d6]/80">MENUS &amp; SHOP</span>
                <span className="text-[#e4e1d6]">{Math.round(uiScale.menuScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={70}
                max={135}
                value={Math.round(uiScale.menuScale * 100)}
                onChange={(e) => onUpdateUiScale({ ...uiScale, menuScale: Number(e.target.value) / 100 })}
                className="mt-0.5 w-full accent-[#9e2222]"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-[10px] font-bold">
                <span className="text-[#89bba3]">IN-GAME HUD</span>
                <span className="text-[#e4e1d6]">{Math.round(uiScale.hudScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={65}
                max={140}
                value={Math.round(uiScale.hudScale * 100)}
                onChange={(e) => onUpdateUiScale({ ...uiScale, hudScale: Number(e.target.value) / 100 })}
                className="mt-0.5 w-full accent-[#4c7c66]"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-[10px] font-bold">
                <span className="text-[#c95656]">CROSSHAIR</span>
                <span className="text-[#e4e1d6]">{Math.round(uiScale.crosshairScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={60}
                max={180}
                value={Math.round(uiScale.crosshairScale * 100)}
                onChange={(e) => onUpdateUiScale({ ...uiScale, crosshairScale: Number(e.target.value) / 100 })}
                className="mt-0.5 w-full accent-[#9e2222]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onUpdateUiScale({ ...DEFAULT_UI_SCALE })}
              className="cursor-pointer border border-[rgba(188,198,194,0.25)] bg-[#0a0e11] px-2.5 py-1 font-mono text-[9px] font-bold text-[#e4e1d6]/75 transition hover:border-[#9e2222] hover:text-[#e4e1d6]"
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
  poopgun: 'BIO-PLUNGER',
  chickengun: 'CLUCK CANNON',
  jupiter2011: 'PLANETARY',
  vineboom: 'SONIC MEME',
  revolver: 'REVOLVER', mp5: 'SMG', p90: 'PDW', scar: 'ASSAULT', pump870: 'PUMP SHOTGUN', awm: 'BOLT SNIPER', minigun: 'MINIGUN',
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

    const keyLight = new THREE.DirectionalLight(0xece4cc, 2.65);
    keyLight.position.set(1.8, 2.2, 2.4);
    const rimLight = new THREE.DirectionalLight(0x8ea9b5, 1.65);
    rimLight.position.set(-2.0, 1.3, -1.7);
    const underLight = new THREE.PointLight(0x9e7d62, 1.0, 4);
    underLight.position.set(0.3, -0.6, 0.7);
    scene.add(new THREE.AmbientLight(0xd8dedc, 0.45), keyLight, rimLight, underLight);

    // Subtle grounded turntable ring
    const ringGeo = new THREE.RingGeometry(0.24, 0.275, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(camoId === 'default' ? '#dfd9c3' : CAMOS[camoId].accentHex || '#dfd9c3'),
      transparent: true,
      opacity: camoId === 'default' ? 0.34 : 0.48,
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
      className="relative h-52 w-full overflow-hidden border border-[rgba(188,198,194,0.24)] bg-[radial-gradient(ellipse_at_center,rgba(22,30,36,0.92)_0%,rgba(10,14,17,0.96)_74%)] sm:h-60"
    />
  );
};

const ModalsInner: React.FC<ModalsProps> = ({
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
  globalChatMessages,
  onSendGlobalChat,
  onDeleteGlobalChat,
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
  cloudVersion,
  onPublishCloudVersion,
  onPreviewWrongUpdate,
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
  const [titleCategoryFilter, setTitleCategoryFilter] = useState<'all' | PlayerTitleCategory>('all');
  const titleListScrollRef = useRef<HTMLDivElement | null>(null);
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
    if (hud.screen === 'menu') {
      setManualSaveFlash('idle');
      setSavingAndLeaving(false);
    }
  }, [hud.screen]);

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
      ok = await raceWithTimeout(
        onSaveProgressNow(includeSavedRun, contextLabel).catch(() => false),
        9500,
        false
      );
    } catch {
      ok = false;
    }
    setManualSaveFlash(ok ? 'saved' : 'error');
    manualSaveTimerRef.current = window.setTimeout(() => {
      manualSaveTimerRef.current = null;
      setManualSaveFlash('idle');
    }, ok ? 2400 : 3400);
  };

  const runSaveBeforeLeave = async (
    shouldSave: boolean,
    includeSavedRun: boolean,
    contextLabel: string,
    leaveAction: () => void
  ) => {
    if (savingAndLeaving) return;
    if (!shouldSave) {
      leaveAction();
      return;
    }
    setSavingAndLeaving(true);
    try {
      await raceWithTimeout(
        onSaveProgressNow(includeSavedRun, contextLabel).catch(() => false),
        7000,
        false
      );
    } catch {
      // Never block leaving the Co-op room or returning to lobby/menu
    } finally {
      setSavingAndLeaving(false);
      leaveAction();
    }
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
          maxHeight: `calc(92dvh / ${uiScale.menuScale})`,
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
      {/* MAIN MENU — DERELICT QUARANTINE TERMINAL */}
      {hud.screen === 'menu' && (
        <div className="dz-horror-corridor safe-pad fixed inset-0 z-30 flex items-center justify-center bg-[#07090b] sm:p-4">
          <div
            style={menuCardStyle}
            className="horror-panel flex max-h-[96dvh] w-full max-w-[1420px] flex-col overflow-hidden bg-[#0a0e11]/90 lg:h-[92dvh]"
          >
            {/* Horizontal Top Bar */}
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[rgba(188,198,194,0.18)] bg-[#080c0f]/95 px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 sm:gap-x-4">
                <h1 className="dz-hero-shadow-sm font-display text-xl tracking-[0.12em] text-[#e4e1d6] sm:text-3xl whitespace-nowrap">
                  DEAD ZONE 3D
                </h1>
                <span className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#dfd9c3]/75 uppercase whitespace-nowrap sm:tracking-[0.18em]">
                  [ QUARANTINE FEED · ACTIVE ]
                </span>
                <span className="hidden font-mono text-[11px] text-[#8b9694] xl:inline whitespace-nowrap">
                  7 Haunted Sectors · {WEAPON_ORDER.length} Weapons · Boss Waves · AI Survivor
                </span>
              </div>

              <div className="touch-scroll-x flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0">
                <button
                  type="button"
                  onClick={() => engine.setMusicEnabled(!hud.musicEnabled)}
                  className={`min-h-[40px] shrink-0 cursor-pointer border px-3 py-1.5 font-mono text-[11px] font-bold uppercase whitespace-nowrap transition sm:min-h-0 ${
                    hud.musicEnabled
                      ? 'border-[#4c7c66]/70 bg-[#4c7c66]/15 text-[#b4d1c2]'
                      : 'border-[rgba(188,198,194,0.17)] bg-[#11171b] text-[#e4e1d6]/55'
                  }`}
                >
                  MUSIC: {hud.musicEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => engine.setSfxEnabled(!hud.sfxEnabled)}
                  className={`min-h-[40px] shrink-0 cursor-pointer border px-3 py-1.5 font-mono text-[11px] font-bold uppercase whitespace-nowrap transition sm:min-h-0 ${
                    hud.sfxEnabled
                      ? 'border-[#4c7c66]/70 bg-[#4c7c66]/15 text-[#b4d1c2]'
                      : 'border-[rgba(188,198,194,0.17)] bg-[#11171b] text-[#e4e1d6]/55'
                  }`}
                >
                  SFX: {hud.sfxEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(true)}
                  className="min-h-[40px] shrink-0 cursor-pointer border border-[rgba(188,198,194,0.36)] bg-[#8e1f1f]/15 px-3 py-1.5 font-mono text-[11px] font-bold text-[#e4e1d6] uppercase whitespace-nowrap transition hover:bg-[#9e2222] hover:text-[#f2efe4] sm:min-h-0"
                >
                  UPDATES
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(true)}
                  className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 border border-[rgba(188,198,194,0.23)] bg-[#11171b] px-3 py-1.5 font-mono text-[11px] font-bold text-[#e4e1d6]/85 uppercase whitespace-nowrap transition hover:border-[#9e2222] hover:text-[#e4e1d6] sm:min-h-0"
                >
                  <Settings className="h-3.5 w-3.5 text-[#c95656]" />
                  <span>SETTINGS</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleDocsCover}
                  className="min-h-[40px] shrink-0 cursor-pointer border border-[rgba(188,198,194,0.20)] bg-[#11171b] px-3 py-1.5 font-mono text-[11px] font-bold text-[#e4e1d6]/75 uppercase whitespace-nowrap transition hover:border-[#9e2222] hover:text-[#e4e1d6] sm:min-h-0"
                >
                  DOCS COVER
                </button>
                <PWAInstallButton variant="header" />
              </div>
            </header>

            {/* Horizontal 3-Column Command Deck */}
            <div className="custom-scroll grid min-h-0 flex-1 grid-cols-1 gap-px overflow-y-auto bg-[rgba(188,198,194,0.16)] lg:grid-cols-[330px_1fr_410px] lg:overflow-hidden">
              {/* COLUMN 1: OPERATOR IDENTITY, CAREER RECORDS, MILESTONE & DEPLOY */}
              <aside className="custom-scroll flex flex-col justify-between gap-3.5 bg-[#0a0e11] p-4 lg:overflow-y-auto">
                <div className="space-y-3.5">
                  {/* Operator Profile Card */}
                  {profile ? (
                    (() => {
                      const profileIsAdminDev = isAdminDeveloper(profile.usernameKey || profile.displayName);
                      const profileIsTester = !profileIsAdminDev && isTesterPlayer(profile.usernameKey || profile.displayName);
                      return (
                        <div
                          className={`border p-3 ${
                            profileIsAdminDev
                              ? 'admin-dev-row border-amber-400/75 shadow-[0_0_20px_rgba(250,204,21,0.14)]'
                              : profileIsTester
                                ? 'tester-row border-purple-400/75 shadow-[0_0_20px_rgba(168,85,247,0.16)]'
                                : 'border-[rgba(188,198,194,0.24)] bg-[#11171b]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center border ${
                                profileIsAdminDev
                                  ? 'border-amber-300/80 bg-amber-500/20 text-amber-300'
                                  : profileIsTester
                                    ? 'border-purple-400/80 bg-purple-500/20 text-purple-300'
                                    : 'border-[#4c7c66]/60 bg-[#4c7c66]/15 text-[#89bba3]'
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
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`truncate font-display text-base tracking-wide ${
                                    profileIsAdminDev ? 'text-amber-200' : profileIsTester ? 'text-purple-200' : 'text-[#e4e1d6]'
                                  }`}
                                >
                                  {profile.displayName}
                                </span>
                                {profileIsAdminDev && <AdminDevBadge size="xs" />}
                                {profileIsTester && <TesterBadge size="xs" />}
                                <PlayerTitleBadges
                                  titleIds={profile.equippedTitles}
                                  legacyTitleId={profile.equippedTitle}
                                  size="xs"
                                  dotClassName="text-xs text-[#e4e1d6]/40"
                                  onClick={() => setTitlePickerOpen(true)}
                                  buttonTitle="Click to change your Operator Titles (up to 2)"
                                />
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px]">
                                <span
                                  className={`inline-flex items-center gap-1 ${
                                    saveStatus === 'error' ? 'text-[#c95656]' : 'text-[#89bba3]'
                                  }`}
                                >
                                  {saveStatus === 'saving' ? (
                                    <>
                                      <Loader2 className="h-3 w-3 animate-spin text-[#e4e1d6]" />
                                      <span className="text-[#e4e1d6]">SYNCING</span>
                                    </>
                                  ) : saveStatus === 'error' ? (
                                    <>
                                      <Cloud className="h-3 w-3" />
                                      <span>SYNC ERROR</span>
                                    </>
                                  ) : (
                                    <>
                                      <CloudCheck className="h-3 w-3" />
                                      <span>SYNCED</span>
                                    </>
                                  )}
                                </span>
                                <span className="text-[#e4e1d6]/30">·</span>
                                <span className="text-[#e4e1d6]/70">SAVES: {savedRunsList.length}</span>
                                <span className="text-[#e4e1d6]/30">·</span>
                                <span className="text-[#e4e1d6]/55">RUNS: {hud.stats.gamesPlayed}</span>
                              </div>
                              {saveStatus === 'error' && saveError && (
                                <div className="mt-1 font-mono text-[10px] text-[#c95656]">
                                  Sync error: {saveError}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[rgba(188,198,194,0.14)] pt-2.5">
                            <button
                              type="button"
                              onClick={() => setTitlePickerOpen(true)}
                              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 border border-[rgba(188,198,194,0.29)] bg-[#0a0e11] px-2 py-1.5 font-mono text-[10px] font-bold text-[#e4e1d6] uppercase whitespace-nowrap transition hover:border-[#9e2222] hover:bg-[#9e2222]/15"
                            >
                              <Award className="h-3 w-3 text-[#c95656]" />
                              <span>TITLES ({unlockedTitleIds.length}/{PLAYER_TITLE_ORDER.length})</span>
                            </button>
                            {profileIsAdminDev && hud.isAdminDev && (
                              <button
                                type="button"
                                onClick={() => engine.devTogglePanel(true)}
                                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 border border-amber-300/80 bg-amber-500/20 px-2 py-1.5 font-mono text-[10px] font-bold text-amber-200 uppercase whitespace-nowrap transition hover:bg-amber-500/30"
                              >
                                <Crown className="h-3 w-3 text-amber-300" />
                                <span>ADMIN MENU</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void onSignOut()}
                              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[rgba(188,198,194,0.20)] bg-[#0a0e11] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#e4e1d6]/75 uppercase transition hover:border-[#9e2222] hover:bg-[#9e2222]/15 hover:text-[#e4e1d6]"
                            >
                              <LogOut className="h-3 w-3" />
                              <span>SWITCH / SIGN OUT</span>
                            </button>
                          </div>
                        </div>
                      );
                    })()
                  ) : isGuest ? (
                    <div className="border border-[rgba(188,198,194,0.24)] bg-[#11171b] p-3">
                      <div className="flex items-start gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[rgba(188,198,194,0.32)] bg-[#9e2222]/12 text-[#c95656]">
                          <UserRound className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-display text-base tracking-wide text-[#e4e1d6]">
                              GUEST OPERATOR
                            </span>
                            <span className="font-mono text-[10px] font-bold text-[#c95656]">UNRANKED</span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-[#e4e1d6]/60">
                            Sign in to save missions, unlock camos &amp; rank on the leaderboard.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenAuthGate}
                        className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#4c7c66] bg-[#365b4a] px-3 py-2 font-mono text-[11px] font-bold tracking-[0.08em] text-[#f2efe4] uppercase transition hover:bg-[#43705b]"
                      >
                        <UserRound className="h-3.5 w-3.5" />
                        <span>SIGN IN / CREATE PROFILE</span>
                      </button>
                    </div>
                  ) : null}

                  {/* Persistent Records (2x2 Grid) */}
                  <div className="grid grid-cols-2 gap-px border border-[rgba(188,198,194,0.19)] bg-[rgba(188,198,194,0.16)] text-left">
                    {[
                      ['BEST WAVE', hud.stats.bestWave],
                      ['HIGH SCORE', hud.stats.bestScore.toLocaleString()],
                      ['BEST KILLS', hud.stats.bestKills],
                      ['TOTAL KILLS', hud.stats.totalKills.toLocaleString()],
                    ].map(([label, val]) => (
                      <div key={String(label)} className="bg-[#11171b] px-3 py-2.5">
                        <div className="font-mono text-[9px] font-bold tracking-[0.14em] text-[#e4e1d6]/50">
                          {label}
                        </div>
                        <div className="mt-0.5 font-mono text-base font-bold text-[#e4e1d6]">{val}</div>
                      </div>
                    ))}
                  </div>

                  {/* Wave 61 Huge Map Milestone Notice */}
                  <div className="border border-[rgba(188,198,194,0.24)] bg-[#11171b] p-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[rgba(188,198,194,0.14)] pb-2">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-[0.12em] text-[#c95656] uppercase">
                        <MapIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>SECTOR 7 MILESTONE</span>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-[#89bba3]">
                        {hud.stats.bestWave >= 61 ? `UNLOCKED` : `${61 - hud.stats.bestWave} WAVES LEFT`}
                      </span>
                    </div>
                    <div className="mt-2 font-display text-sm tracking-wide text-[#e4e1d6]">
                      THE FOGGY VALE (WAVE 61)
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#8b9694]">
                      Vast 228m × 228m shrouded valley (4× arena) with 4 overhead lines, 8 jump pads, 10 barrels &amp; 5 traps.
                    </p>
                  </div>
                </div>

                {/* Anchored Deploy & Full-Screen Actions */}
                <div className="space-y-2 border-t border-[rgba(188,198,194,0.17)] pt-3.5">
                  {!hud.coop.roomCode && (
                    <button
                      type="button"
                      onClick={onStartFreshSoloRun}
                      className="horror-btn-primary w-full cursor-pointer px-4 py-3.5 font-display text-lg tracking-[0.12em] uppercase"
                    >
                      {savedRunsList.length > 0
                        ? 'ENTER NEW SOLO RUN'
                        : embedded
                          ? '2. ENTER THE DEAD ZONE'
                          : 'ENTER THE DEAD ZONE'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenFullScreen(embedded)}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 border-2 border-[rgba(188,198,194,0.36)] bg-transparent px-4 py-2.5 font-mono text-xs font-bold tracking-[0.12em] text-[#e4e1d6] uppercase transition hover:border-[#9e2222] hover:bg-[#9e2222]/15"
                  >
                    {embedded ? <ExternalLink className="h-4 w-4 text-[#c95656]" /> : <Maximize2 className="h-4 w-4 text-[#c95656]" />}
                    <span>{embedded ? '1. OPEN FULL-SCREEN TAB' : 'FULL SCREEN'}</span>
                  </button>

                  {launchStatus === 'opened' && (
                    <div className="border border-[#4c7c66]/50 bg-[#4c7c66]/15 px-3 py-1.5 text-center font-mono text-[11px] font-bold text-[#b4d1c2]">
                      Opened in a new full-screen tab! Switch to that tab to play.
                    </div>
                  )}
                  {launchStatus === 'blocked' && (
                    <div className="border border-[#9e2222]/60 bg-[#9e2222]/15 px-3 py-1.5 text-center font-mono text-[11px] font-bold text-[#e4e1d6]">
                      Pop-up blocked — allow pop-ups and press FULL SCREEN again.
                    </div>
                  )}
                </div>
              </aside>

              {/* COLUMN 2: CO-OP OPERATIONS DECK & SAVED MISSIONS */}
              <main className="custom-scroll flex flex-col gap-3.5 bg-[#0a0e11] p-4 lg:overflow-y-auto">
                {/* ONLINE CO-OP (SWAT SQUAD VIA ROOM CODE) */}
                <section className="border border-[rgba(188,198,194,0.22)] bg-[#11171b]/85 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(188,198,194,0.14)] pb-2.5">
                    <div className="flex items-center gap-2">
                      <Wifi className={`h-4 w-4 ${hud.coop.connected ? 'text-[#89bba3]' : 'text-[#c95656]'}`} />
                      <div>
                        <div className="font-mono text-[11px] font-bold tracking-[0.14em] text-[#c95656] uppercase">
                          ONLINE CO-OP · SWAT SQUAD (UP TO 4 PLAYERS)
                        </div>
                        <div className="text-[11px] text-[#e4e1d6]/55">
                          Cross-network 5-character room codes · 3D SWAT Police models &amp; [F5] 3rd-Person Cam
                        </div>
                      </div>
                    </div>
                    {hud.coop.roomCode && (
                      <span className="border border-[#4c7c66]/60 bg-[#4c7c66]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#b4d1c2]">
                        SQUAD {hud.coop.players.length}/4
                      </span>
                    )}
                  </div>

                  {!hud.coop.roomCode ? (
                    <div className="mt-3 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#e4e1d6]/60 uppercase"
                          htmlFor="coop-callsign"
                        >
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
                          className="min-w-[140px] flex-1 border border-[rgba(188,198,194,0.22)] bg-[#0a0e11] px-2.5 py-1.5 font-mono text-xs font-bold text-[#e4e1d6] outline-none focus:border-[#9e2222]"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={hud.coop.connecting}
                          onClick={() => engine.createCoopRoom(callsign)}
                          className="flex cursor-pointer items-center justify-center gap-2 border border-[#9e2222] bg-[#8e1f1f]/15 px-3 py-2 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6] uppercase transition hover:bg-[#9e2222] hover:text-[#f2efe4] disabled:opacity-60"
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
                            className="w-28 flex-1 border border-[rgba(188,198,194,0.22)] bg-[#0a0e11] px-2.5 py-1.5 text-center font-mono text-sm font-bold tracking-[0.2em] text-[#e4e1d6] uppercase outline-none focus:border-[#9e2222]"
                          />
                          <button
                            type="button"
                            disabled={hud.coop.connecting || joinCode.trim().length < 4}
                            onClick={() => engine.joinCoopRoom(joinCode, callsign)}
                            className="cursor-pointer border border-[#4c7c66] bg-[#365b4a] px-4 py-2 font-mono text-xs font-bold text-[#f2efe4] uppercase transition hover:bg-[#43705b] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            JOIN
                          </button>
                        </div>
                      </div>

                      {viewerIsAdminDev && (
                        <button
                          type="button"
                          disabled={hud.coop.connecting}
                          onClick={() => {
                            const activeRooms = onlinePlayers.filter(
                              (p) =>
                                (p.status === 'coop_lobby' || p.status === 'coop_playing') &&
                                p.coopRoomCode &&
                                p.uid !== selfOnlineUid
                            );
                            const target =
                              activeRooms.find((p) => p.coopPlayers < p.coopMaxPlayers) ?? activeRooms[0];
                            if (target?.coopRoomCode) {
                              engine.joinCoopRoom(target.coopRoomCode, profile?.displayName || callsign);
                            } else {
                              engine.joinCoopRoom('ANY', profile?.displayName || callsign);
                            }
                          }}
                          className="flex w-full cursor-pointer items-center justify-center gap-2 border border-amber-400/80 bg-amber-500/20 px-3 py-1.5 font-mono text-[11px] font-bold text-amber-200 uppercase transition hover:bg-amber-500/30"
                          title="Admin Privilege: Join any active SWAT squad without needing a room code"
                        >
                          <Crown className="h-3.5 w-3.5 text-amber-300" />
                          <span>ADMIN QUICK JOIN (NO CODE REQUIRED)</span>
                        </button>
                      )}

                      {hud.coop.error && (
                        <div className="border border-[#9e2222]/60 bg-[#9e2222]/15 px-2.5 py-1.5 font-mono text-[11px] text-[#e4e1d6]">
                          {hud.coop.error}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border border-[rgba(188,198,194,0.26)] bg-[#0a0e11] px-3 py-2">
                        <div>
                          <div className="font-mono text-[9px] font-bold tracking-[0.16em] text-[#c95656] uppercase">
                            ROOM CODE — SHARE WITH SQUAD
                          </div>
                          <div className="font-mono text-xl font-bold tracking-[0.25em] text-[#e4e1d6]">
                            {hud.coop.roomCode}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyRoomCode}
                          className="flex cursor-pointer items-center gap-1.5 border border-[rgba(188,198,194,0.29)] bg-[#11171b] px-3 py-1.5 font-mono text-[10px] font-bold text-[#e4e1d6] uppercase transition hover:border-[#9e2222]"
                        >
                          {copiedCode ? <Check className="h-3.5 w-3.5 text-[#89bba3]" /> : <Copy className="h-3.5 w-3.5 text-[#c95656]" />}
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
                                className="flex items-center justify-between border border-dashed border-[rgba(188,198,194,0.16)] bg-[#0a0e11] px-2.5 py-2 font-mono text-[11px] text-[#e4e1d6]/40"
                              >
                                <span>SWAT UNIT #{idx + 1}</span>
                                <span className="text-[10px]">OPEN SLOT</span>
                              </div>
                            );
                          }
                          const isSelf = p.id === hud.coop.selfId;
                          const playerIsAdminDev = isAdminDeveloper(p.name);
                          const playerIsTester = !playerIsAdminDev && isTesterPlayer(p.name);
                          return (
                            <div
                              key={p.id}
                              className={`flex items-center justify-between gap-1.5 border px-2.5 py-2 ${
                                playerIsAdminDev
                                  ? 'admin-dev-row border-amber-400/75'
                                  : playerIsTester
                                    ? 'tester-row border-purple-400/75'
                                    : isSelf
                                      ? 'border-[#4c7c66]/70 bg-[#4c7c66]/12'
                                      : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11]'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 border border-white/40"
                                  style={{ backgroundColor: `#${p.badgeColor.toString(16).padStart(6, '0')}` }}
                                />
                                <span
                                  className={`truncate font-display text-sm ${
                                    playerIsAdminDev ? 'text-amber-200' : playerIsTester ? 'text-purple-200' : 'text-[#e4e1d6]'
                                  }`}
                                >
                                  {p.name}
                                  {isSelf ? ' (YOU)' : ''}
                                </span>
                                {playerIsAdminDev && <AdminDevBadge size="xs" />}
                                {playerIsTester && <TesterBadge size="xs" />}
                                <PlayerTitleBadges
                                  titleIds={p.titleIds}
                                  legacyTitleId={p.titleId}
                                  size="xs"
                                />
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5 font-mono text-[9px] font-bold">
                                {p.isHost && <span className="text-[#c95656]">HOST</span>}
                                <span className={p.ready || p.isHost ? 'text-[#89bba3]' : 'text-[#e4e1d6]/45'}>
                                  {p.isHost ? 'LEADER' : p.ready ? 'READY' : 'STANDBY'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {hud.coop.error && (
                        <div className="border border-[#9e2222]/60 bg-[#9e2222]/15 px-2.5 py-1 font-mono text-[11px] text-[#e4e1d6]">
                          {hud.coop.error}
                        </div>
                      )}

                      {/* Co-op Lobby Squad Chat (persists seamlessly into match) */}
                      <CoopChat
                        messages={hud.coopChat}
                        roomCode={hud.coop.roomCode}
                        selfId={hud.coop.selfId}
                        engine={engine}
                        variant="lobby"
                      />

                      <div className="flex flex-wrap gap-2">
                        {hud.coop.isHost ? (
                          <button
                            type="button"
                            onClick={() => engine.startCoopMatch()}
                            className="flex-1 cursor-pointer border-2 border-[#4c7c66] bg-[#365b4a] py-2.5 font-display text-base tracking-wider text-[#f2efe4] transition hover:bg-[#43705b]"
                          >
                            DEPLOY SWAT SQUAD ({hud.coop.players.length}/4)
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => engine.setCoopReady(!(selfCoopPlayer?.ready ?? false))}
                            className={`flex-1 cursor-pointer border-2 py-2.5 font-display text-base tracking-wider transition ${
                              selfCoopPlayer?.ready
                                ? 'border-[#4c7c66] bg-[#4c7c66]/20 text-[#b4d1c2]'
                                : 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-transparent hover:text-[#e4e1d6]'
                            }`}
                          >
                            {selfCoopPlayer?.ready ? 'READY ✓ (WAITING FOR HOST)' : 'MARK READY'}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => engine.leaveCoopRoom()}
                          className="cursor-pointer border border-[#9e2222]/65 bg-[#8e1f1f]/12 px-4 py-2.5 font-mono text-xs font-bold text-[#e4e1d6] uppercase transition hover:bg-[#9e2222] hover:text-[#f2efe4]"
                        >
                          LEAVE ROOM
                        </button>
                      </div>
                    </div>
                  )}

                  {/* LIVE ONLINE PLAYERS & ONE-CLICK CO-OP JOIN */}
                  <div className="mt-3 border border-[rgba(188,198,194,0.17)] bg-[#0a0e11] p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(188,198,194,0.14)] pb-2">
                      <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#89bba3] uppercase">
                        ONLINE OPERATORS ({onlinePlayers.length})
                      </span>
                      <div className="font-mono text-[10px] text-[#e4e1d6]/55">
                        {onlinePlayers.filter((p) => p.status === 'coop_lobby' || p.status === 'coop_playing').length} in Co-op ·{' '}
                        {viewerIsAdminDev ? (
                          <span className="font-bold text-amber-300">Admin bypass active</span>
                        ) : (
                          'Room code required'
                        )}
                      </div>
                    </div>

                    {onlinePlayers.length === 0 ? (
                      <div className="py-3 text-center text-[11px] text-[#e4e1d6]/55">
                        {isGuest
                          ? 'Sign in with an Operator Profile to see online operators. Room Code required to join.'
                          : 'No other operators detected online yet. Stay connected or host a Co-op room.'}
                      </div>
                    ) : (
                      <div className="custom-scroll mt-2 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                        {onlinePlayers.map((op) => {
                          const isSelf = op.uid === selfOnlineUid;
                          const opIsAdminDev = isAdminDeveloper(op.displayName);
                          const opIsTester = !opIsAdminDev && isTesterPlayer(op.displayName);
                          const isCoop = op.status === 'coop_lobby' || op.status === 'coop_playing';
                          const inSameSquad = Boolean(hud.coop.roomCode && op.coopRoomCode && hud.coop.roomCode === op.coopRoomCode);
                          const squadFull = op.coopPlayers >= op.coopMaxPlayers;

                          return (
                            <div
                              key={op.uid}
                              className={`flex flex-wrap items-center justify-between gap-2 border px-2.5 py-2 ${
                                opIsAdminDev
                                  ? 'admin-dev-row border-amber-400/70'
                                  : opIsTester
                                    ? 'tester-row border-purple-400/70'
                                    : isSelf
                                      ? 'border-[#4c7c66]/50 bg-[#4c7c66]/10'
                                      : isCoop
                                        ? 'border-[rgba(188,198,194,0.27)] bg-[#11171b]'
                                        : 'border-[rgba(188,198,194,0.14)] bg-[#11171b]/65'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {op.coopIsHost && <Crown className="h-3 w-3 shrink-0 text-amber-300" />}
                                  <span
                                    className={`truncate font-display text-sm ${
                                      opIsAdminDev ? 'text-amber-200' : opIsTester ? 'text-purple-200' : 'text-[#e4e1d6]'
                                    }`}
                                  >
                                    {op.displayName}
                                  </span>
                                  {opIsAdminDev && <AdminDevBadge size="xs" />}
                                  {opIsTester && <TesterBadge size="xs" />}
                                  <PlayerTitleBadges
                                    titleIds={op.equippedTitles}
                                    legacyTitleId={op.equippedTitle}
                                    size="xs"
                                    dotClassName="text-[10px] text-[#e4e1d6]/40"
                                  />
                                  {isSelf && <span className="font-mono text-[9px] font-bold text-[#89bba3]">YOU</span>}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#e4e1d6]/55">
                                  <span
                                    className={
                                      op.status === 'coop_playing'
                                        ? 'text-[#89bba3]'
                                        : op.status === 'coop_lobby'
                                          ? 'text-[#c95656]'
                                          : 'text-[#e4e1d6]/70'
                                    }
                                  >
                                    {op.status === 'coop_playing'
                                      ? `CO-OP W${op.wave}`
                                      : op.status === 'coop_lobby'
                                        ? 'CO-OP LOBBY'
                                        : op.status === 'solo'
                                          ? `SOLO W${op.wave}`
                                          : 'IN MENU'}
                                  </span>
                                  {(op.status === 'coop_playing' || op.status === 'solo') && (
                                    <>
                                      <span>·</span>
                                      <span>{MAP_NAMES[op.mapStage]}</span>
                                    </>
                                  )}
                                  {isCoop && (
                                    <>
                                      <span>·</span>
                                      <span>{op.coopPlayers}/{op.coopMaxPlayers} SWAT</span>
                                    </>
                                  )}
                                  {isCoop && viewerIsAdminDev && op.coopRoomCode && (
                                    <>
                                      <span>·</span>
                                      <span className="text-amber-300">CODE {op.coopRoomCode}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="shrink-0">
                                {isCoop ? (
                                  inSameSquad ? (
                                    <span className="font-mono text-[10px] font-bold text-[#89bba3]">IN YOUR SQUAD</span>
                                  ) : squadFull ? (
                                    <span className="font-mono text-[10px] text-[#e4e1d6]/45">
                                      FULL ({op.coopPlayers}/{op.coopMaxPlayers})
                                    </span>
                                  ) : viewerIsAdminDev ? (
                                    <button
                                      type="button"
                                      disabled={hud.coop.connecting}
                                      onClick={() =>
                                        engine.joinCoopRoom(
                                          op.coopRoomCode || 'ANY',
                                          profile?.displayName || callsign
                                        )
                                      }
                                      className="inline-flex cursor-pointer items-center gap-1.5 border border-amber-400 bg-amber-400 px-2.5 py-1 font-mono text-[10px] font-bold text-[#0a0e11] uppercase transition hover:brightness-110 disabled:opacity-50"
                                      title="Admin Privilege: Drop directly into this squad without entering a code"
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
                                      className="inline-flex cursor-pointer items-center gap-1.5 border border-[rgba(188,198,194,0.29)] bg-[#0a0e11] px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6] uppercase transition hover:border-[#9e2222]"
                                      title="Squad is private. Room code from squad host required to join."
                                    >
                                      <Lock className="h-3 w-3 shrink-0 text-[#c95656]" />
                                      <span>ENTER CODE</span>
                                    </button>
                                  )
                                ) : (
                                  <span className="font-mono text-[10px] text-[#e4e1d6]/40">
                                    {op.status === 'solo' ? 'SOLO RUN' : 'ONLINE'}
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
                  <div className="mt-2.5 border-t border-[rgba(188,198,194,0.14)] pt-2 font-mono text-[10px] text-[#e4e1d6]/55">
                    <span className="font-bold text-[#89bba3]">P2P CROSS-NETWORK</span> ·{' '}
                    {viewerIsAdminDev ? (
                      <span className="text-amber-300">
                        Admin Privilege Active — Click ADMIN JOIN on any squad to drop in without a code.
                      </span>
                    ) : (
                      <span>Enter a 5-character squad Room Code to join friends across networks.</span>
                    )}
                  </div>
                </section>

                {/* MY SAVED MISSIONS (For Signed-In Operators & Co-op Host) */}
                {(!hud.coop.roomCode || hud.coop.isHost) && profile && (
                  <section className="border border-[#4c7c66]/40 bg-[#11171b]/85 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(188,198,194,0.14)] pb-2">
                      <div className="flex items-center gap-2">
                        <Save className="h-4 w-4 text-[#89bba3]" />
                        <div>
                          <div className="font-mono text-[11px] font-bold tracking-[0.14em] text-[#89bba3] uppercase">
                            MY SAVED MISSIONS ({savedRunsList.length}/{MAX_SAVED_RUNS})
                          </div>
                          <div className="text-[11px] text-[#e4e1d6]/55">
                            Continue any saved Solo or Co-op Host run · Dying deletes that run&apos;s save
                          </div>
                        </div>
                      </div>
                    </div>

                    {savedRunsList.length === 0 ? (
                      <div className="mt-2.5 border border-dashed border-[rgba(188,198,194,0.20)] bg-[#0a0e11] px-3 py-3 text-center text-[11px] text-[#e4e1d6]/65">
                        No saved missions yet — pause mid-game (<span className="font-mono font-bold text-[#c95656]">P / ESC</span>) and click{' '}
                        <span className="font-bold text-[#89bba3]">SAVE PROGRESS</span> or{' '}
                        <span className="font-bold text-[#e4e1d6]">SAVE CO-OP PROGRESS</span>.
                      </div>
                    ) : (
                      <div className="custom-scroll mt-2.5 max-h-56 space-y-2 overflow-y-auto pr-0.5">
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
                              className={`flex flex-wrap items-center justify-between gap-2.5 border px-3 py-2.5 ${
                                isCoopSave
                                  ? 'border-[rgba(188,198,194,0.32)] bg-[#0a0e11]'
                                  : 'border-[#4c7c66]/35 bg-[#0a0e11]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                  <span className="font-bold text-[#e4e1d6]">SAVE #{idx + 1}</span>
                                  <span className="text-[#e4e1d6]/30">·</span>
                                  <span className={isCoopSave ? 'font-bold text-[#c95656]' : 'font-bold text-[#89bba3]'}>
                                    {isCoopSave ? `CO-OP HOST (${coopTotalPlayers}P)` : 'SOLO'}
                                  </span>
                                  <span className="text-[#e4e1d6]/30">·</span>
                                  <span className="font-bold text-[#e4e1d6]">WAVE {save.wave}</span>
                                  <span className="text-[10px] text-[#e4e1d6]/50">({MAP_NAMES[save.mapStage]})</span>
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#e4e1d6]/65">
                                  <span>${save.credits.toLocaleString()} Credits</span>
                                  <span>·</span>
                                  <span>{save.score.toLocaleString()} Pts</span>
                                  <span>·</span>
                                  <span>{save.kills} Kills</span>
                                  {timeLabel && (
                                    <>
                                      <span>·</span>
                                      <span className="text-[#e4e1d6]/45">{timeLabel}</span>
                                    </>
                                  )}
                                </div>
                                {isCoopSave && coopMateCount > 0 && save.coopPlayers && (
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {save.coopPlayers.map((mp) => (
                                      <span
                                        key={`${save.id}-mate-${mp.usernameKey}`}
                                        className="border border-[rgba(188,198,194,0.20)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] text-[#e4e1d6]/75"
                                      >
                                        {mp.name}: {mp.score.toLocaleString()} pts · ${mp.credits.toLocaleString()}
                                      </span>
                                    ))}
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
                                      className="cursor-pointer border border-[#9e2222] bg-[#8e1f1f] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#f2efe4] uppercase disabled:opacity-60"
                                    >
                                      {isDeleting ? 'DELETING...' : 'CONFIRM'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => setConfirmDeleteSaveId(null)}
                                      className="cursor-pointer border border-[rgba(188,198,194,0.22)] bg-[#11171b] px-2 py-1.5 font-mono text-[10px] font-bold text-[#e4e1d6]/75 uppercase"
                                    >
                                      CANCEL
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onContinueSavedRun(save)}
                                      className={`inline-flex cursor-pointer items-center gap-1.5 px-3 py-2 font-mono text-[11px] font-semibold tracking-wider text-[#f2efe4] uppercase transition ${
                                        isCoopSave
                                          ? 'bg-[#8e1f1f] hover:bg-[#a62626]'
                                          : 'bg-[#365b4a] hover:bg-[#43705b]'
                                      }`}
                                    >
                                      <Play className="h-3.5 w-3.5" />
                                      <span>{isCoopSave ? 'HOST RESUME' : 'CONTINUE'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      title="Delete saved mission"
                                      onClick={() => setConfirmDeleteSaveId(save.id)}
                                      className="inline-flex cursor-pointer items-center justify-center border border-[#9e2222]/50 bg-[#8e1f1f]/12 p-2 text-[#c95656] transition hover:bg-[#9e2222] hover:text-[#f2efe4]"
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
                  </section>
                )}
              </main>

              {/* COLUMN 3: GLOBAL / CO-OP LEADERBOARD & INTELLIGENCE REPORT */}
              <aside className="custom-scroll flex flex-col gap-3.5 bg-[#0a0e11] p-4 lg:overflow-y-auto">
                {/* GLOBAL LEADERBOARD */}
                <section className="border border-[rgba(188,198,194,0.22)] bg-[#11171b]/85 p-3.5">
                  <div className="space-y-2 border-b border-[rgba(188,198,194,0.14)] pb-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {leaderboardMode === 'coop' ? (
                          <Users className="h-4 w-4 text-[#c95656]" />
                        ) : (
                          <Trophy className="h-4 w-4 text-[#c95656]" />
                        )}
                        <span className="font-mono text-[11px] font-bold tracking-[0.14em] text-[#c95656] uppercase">
                          {leaderboardMode === 'coop' ? 'CO-OP SQUADS' : 'GLOBAL LEADERBOARD'}
                        </span>
                      </div>

                      <div className="inline-flex border border-[rgba(188,198,194,0.22)] bg-[#0a0e11]">
                        <button
                          type="button"
                          onClick={() => {
                            setLeaderboardMode('solo');
                            setLeaderboardFeedback(null);
                          }}
                          className={`cursor-pointer px-2 py-1 font-mono text-[9px] font-bold uppercase transition ${
                            leaderboardMode === 'solo'
                              ? 'bg-[#8e1f1f] text-[#f2efe4]'
                              : 'text-[#e4e1d6]/70 hover:text-[#e4e1d6]'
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
                          className={`cursor-pointer px-2 py-1 font-mono text-[9px] font-bold uppercase transition ${
                            leaderboardMode === 'coop'
                              ? 'bg-[#8e1f1f] text-[#f2efe4]'
                              : 'text-[#e4e1d6]/70 hover:text-[#e4e1d6]'
                          }`}
                        >
                          CO-OP ({sortedCoopLeaderboard.length})
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-[10px] text-[#e4e1d6]/50">
                        {leaderboardMode === 'coop' ? 'Ranked squad runs' : 'Best single-game records'}
                      </span>
                      {leaderboardMode === 'solo' ? (
                        <div className="flex items-center gap-1">
                          {(
                            [
                              ['bestScore', 'PTS'],
                              ['bestWave', 'WAVE'],
                              ['bestKills', 'KILLS'],
                            ] as Array<[LeaderboardSortKey, string]>
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setLeaderboardSort(key)}
                              className={`cursor-pointer border px-2 py-0.5 font-mono text-[9px] font-bold uppercase transition ${
                                leaderboardSort === key
                                  ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4]'
                                  : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/70 hover:text-[#e4e1d6]'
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
                              ['combinedScore', 'PTS'],
                              ['wave', 'WAVE'],
                              ['combinedKills', 'KILLS'],
                            ] as Array<[CoopLeaderboardSortKey, string]>
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setCoopLeaderboardSort(key)}
                              className={`cursor-pointer border px-2 py-0.5 font-mono text-[9px] font-bold uppercase transition ${
                                coopLeaderboardSort === key
                                  ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4]'
                                  : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/70 hover:text-[#e4e1d6]'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {leaderboardFeedback && (
                    <div className="mt-2 border border-[#9e2222]/50 bg-[#9e2222]/12 px-2.5 py-1.5 font-mono text-[10px] text-[#e4e1d6]">
                      {leaderboardFeedback}
                    </div>
                  )}

                  {leaderboardMode === 'solo' ? (
                    <div className="custom-scroll mt-2 max-h-56 overflow-y-auto">
                      {leaderboardLoading ? (
                        <div className="py-5 text-center font-mono text-xs text-[#e4e1d6]/55">
                          Loading leaderboard rankings...
                        </div>
                      ) : sortedLeaderboard.length === 0 ? (
                        <div className="py-5 text-center font-mono text-xs text-[#e4e1d6]/55">
                          No operators ranked yet. Deploy and set the first record!
                        </div>
                      ) : (
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-[rgba(188,198,194,0.14)] font-mono text-[9px] font-bold tracking-wider text-[#e4e1d6]/45">
                              <th className="py-1.5 pr-1.5 pl-1">#</th>
                              <th className="py-1.5 pr-1.5">OPERATOR</th>
                              <th className="py-1.5 pr-1.5 text-right">W</th>
                              <th className="py-1.5 pr-1.5 text-right">PTS</th>
                              <th className="py-1.5 pr-1 text-right">K</th>
                              {showSoloActionCol && <th className="py-1.5 pr-1 text-right">ACT</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[rgba(188,198,194,0.11)]">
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
                                          ? 'bg-[#4c7c66]/15 text-[#e4e1d6]'
                                          : rank <= 3
                                            ? 'bg-[#9e2222]/8 text-[#e4e1d6]'
                                            : 'text-[#e4e1d6]/80'
                                  }
                                >
                                  <td className="py-1.5 pr-1.5 pl-1 font-mono text-[11px] font-bold">
                                    {rank === 1 ? (
                                      <span className="inline-flex items-center gap-0.5 text-amber-300">
                                        <Crown className="h-3 w-3" />1
                                      </span>
                                    ) : (
                                      <span className={rank <= 3 ? 'text-[#c95656]' : 'text-[#e4e1d6]/45'}>#{rank}</span>
                                    )}
                                  </td>
                                  <td className="py-1.5 pr-1.5 font-display text-xs">
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span
                                        className={`max-w-[105px] truncate ${
                                          entryIsAdminDev
                                            ? 'text-amber-200'
                                            : entryIsTester
                                              ? 'text-purple-200'
                                              : ''
                                        }`}
                                      >
                                        {entry.displayName}
                                      </span>
                                      {entryIsAdminDev && <AdminDevBadge size="xs" />}
                                      {entryIsTester && <TesterBadge size="xs" />}
                                      <PlayerTitleBadges
                                        titleIds={entry.equippedTitles}
                                        legacyTitleId={entry.equippedTitle}
                                        size="xs"
                                      />
                                      {isSelf && <span className="font-mono text-[8px] font-bold text-[#89bba3]">YOU</span>}
                                    </div>
                                  </td>
                                  <td className="py-1.5 pr-1.5 text-right font-mono text-[11px] text-[#e4e1d6]/75">
                                    W{entry.bestWave}
                                  </td>
                                  <td className="py-1.5 pr-1.5 text-right font-mono text-[11px] font-bold text-[#e4e1d6]">
                                    {entry.bestScore.toLocaleString()}
                                  </td>
                                  <td className="py-1.5 pr-1 text-right font-mono text-[11px] text-[#89bba3]">
                                    {entry.bestKills.toLocaleString()}
                                  </td>
                                  {showSoloActionCol && (
                                    <td className="py-1.5 pr-1 text-right">
                                      {canRemove ? (
                                        isConfirmingRemove ? (
                                          <div className="inline-flex items-center gap-1">
                                            <button
                                              type="button"
                                              disabled={isRemovingEntry}
                                              onClick={() => void handleConfirmRemoveLeaderboardScore(entry)}
                                              className="cursor-pointer bg-[#8e1f1f] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#f2efe4] disabled:opacity-60"
                                            >
                                              {isRemovingEntry ? '...' : 'OK'}
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isRemovingEntry}
                                              onClick={() => setConfirmRemoveLeaderboardUid(null)}
                                              className="cursor-pointer border border-[rgba(188,198,194,0.22)] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[9px] text-[#e4e1d6]/70"
                                            >
                                              NO
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            title={`Clear ${entry.displayName}'s current score from leaderboard`}
                                            onClick={() => setConfirmRemoveLeaderboardUid(entry.uid)}
                                            className="inline-flex cursor-pointer items-center gap-0.5 border border-[#9e2222]/50 bg-[#8e1f1f]/12 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#e4e1d6] hover:bg-[#9e2222] hover:text-[#f2efe4]"
                                          >
                                            <Trash2 className="h-2.5 w-2.5" />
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
                    <div className="custom-scroll mt-2 max-h-60 space-y-2 overflow-y-auto pr-0.5">
                      {coopLeaderboardLoading ? (
                        <div className="py-5 text-center font-mono text-xs text-[#e4e1d6]/55">
                          Loading Co-op Squad records...
                        </div>
                      ) : sortedCoopLeaderboard.length === 0 ? (
                        <div className="py-5 text-center font-mono text-xs text-[#e4e1d6]/55">
                          No Co-op Squad runs recorded yet.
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
                              className={`border px-2.5 py-2 ${
                                rank === 1
                                  ? 'border-amber-400/50 bg-amber-500/8'
                                  : isHostOwner
                                    ? 'border-[#4c7c66]/45 bg-[#4c7c66]/10'
                                    : 'border-[rgba(188,198,194,0.16)] bg-[#0a0e11]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px]">
                                <div className="flex items-center gap-1.5">
                                  <span className={rank === 1 ? 'font-bold text-amber-300' : 'text-[#c95656]'}>
                                    #{rank}
                                  </span>
                                  <span className="font-bold text-[#e4e1d6]">W{entry.wave}</span>
                                  <span className="text-[#e4e1d6]/45">· {entry.playerCount}P</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-[#e4e1d6]">{entry.combinedScore.toLocaleString()} pts</span>
                                  <span className="text-[#89bba3]">{entry.combinedKills}k</span>
                                  {canRemoveCoop && (
                                    isConfirmingCoop ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={isRemovingCoop}
                                          onClick={() => void handleConfirmRemoveCoopEntry(entry)}
                                          className="cursor-pointer bg-[#8e1f1f] px-1.5 py-0.5 text-[9px] font-bold text-[#f2efe4]"
                                        >
                                          OK
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isRemovingCoop}
                                          onClick={() => setConfirmRemoveCoopRunId(null)}
                                          className="cursor-pointer border border-[rgba(188,198,194,0.22)] px-1.5 py-0.5 text-[9px] text-[#e4e1d6]/70"
                                        >
                                          NO
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        title="Remove Co-op squad record"
                                        onClick={() => setConfirmRemoveCoopRunId(entry.id)}
                                        className="cursor-pointer text-[#c95656] hover:text-[#e4e1d6]"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    )
                                  )}
                                </div>
                              </div>

                              <div className="mt-1.5 space-y-1">
                                {entry.players.map((p) => {
                                  const pIsAdmin = isAdminDeveloper(p.usernameKey || p.name);
                                  const pIsTester = !pIsAdmin && isTesterPlayer(p.usernameKey || p.name);
                                  return (
                                    <div
                                      key={`${entry.id}-${p.usernameKey}`}
                                      className="flex items-center justify-between gap-2 border border-[rgba(188,198,194,0.14)] bg-[#11171b]/80 px-2 py-1"
                                    >
                                      <div className="flex min-w-0 flex-wrap items-center gap-1">
                                        <span
                                          className={`truncate font-display text-[11px] ${
                                            pIsAdmin
                                              ? 'text-amber-200'
                                              : pIsTester
                                                ? 'text-purple-200'
                                                : 'text-[#e4e1d6]'
                                          }`}
                                        >
                                          {p.name}
                                        </span>
                                        {p.isHost && <span className="font-mono text-[8px] font-bold text-[#c95656]">HOST</span>}
                                        {pIsAdmin && <AdminDevBadge size="xs" />}
                                        {pIsTester && <TesterBadge size="xs" />}
                                        <PlayerTitleBadges titleIds={p.titleIds} size="xs" />
                                      </div>
                                      <div className="shrink-0 font-mono text-[9px] text-[#e4e1d6]/65">
                                        {p.score.toLocaleString()}p · {p.kills}k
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
                </section>

                {/* Latest Update Summary */}
                <UpdateBanner
                  compact
                  onOpenFullNotes={() => setUpdateModalOpen(true)}
                  onOpenFullBugFixes={() => setBugFixesModalOpen(true)}
                />

                {/* GLOBAL MENU CHAT (LIVE ACROSS ALL OPERATORS) */}
                <GlobalMenuChat
                  messages={globalChatMessages}
                  profile={profile}
                  isGuest={isGuest}
                  onlineCount={onlinePlayers.length}
                  viewerIsAdminDev={viewerIsAdminDev}
                  onSendMessage={onSendGlobalChat}
                  onDeleteMessage={onDeleteGlobalChat}
                  onOpenAuthGate={onOpenAuthGate}
                />
              </aside>
            </div>

            {/* Bottom Terminal Bar */}
            <footer className="hidden shrink-0 items-center justify-between border-t border-[rgba(188,198,194,0.17)] bg-[#0a0e11] px-5 py-2 font-mono text-[10px] tracking-[0.14em] text-[#e4e1d6]/45 uppercase lg:flex">
              <span className="text-[#c95656]">CORRIDOR_WARD: /DZ3D/BLACKOUT</span>
              <span>UPDATE #{GAME_UPDATE_NUMBER} · QUARANTINE TERMINAL</span>
            </footer>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.screen === 'paused' && (
        <div className="safe-pad fixed inset-0 z-30 flex items-center justify-center bg-[#0a0e11]/82 sm:p-4">
          <div
            style={menuCardStyle}
            className="custom-scroll max-h-[92dvh] w-full max-w-md overflow-y-auto border border-[rgba(188,198,194,0.30)] bg-[#0a0e11]/96 p-4 text-center shadow-2xl sm:p-6"
          >
            <div className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#c95656] uppercase">
              [ SIMULATION HALTED ]
            </div>
            <h2 className="dz-hero-shadow-sm mt-1 font-display text-3xl text-[#e4e1d6]">MISSION PAUSED</h2>
            <p className="mt-1 font-mono text-xs text-[#e4e1d6]/65">
              Wave {hud.wave} · {hud.kills} Kills · ${hud.credits.toLocaleString()} Credits
            </p>
            <p className="mt-1 text-[11px] font-semibold text-[#c95656]/90">
              {hud.wave >= 61
                ? `Sector 7: ${MAP_NAMES[hud.mapStage]} (Huge 228m × 228m Map)`
                : `Sector ${hud.mapStage}: ${MAP_NAMES[hud.mapStage]} • Macro-Grid Horizon unlocks at Wave 61 (${61 - hud.wave} waves away)`}
            </p>
            {(hud.coop.roomCode || hud.coop.connecting || hud.coop.error) && (
              <div className="mt-3 border border-[rgba(188,198,194,0.27)] bg-[#11171b] p-3 text-center">
                {hud.coop.roomCode ? (
                  <>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#c95656] uppercase">
                        CO-OP ROOM CODE:
                      </span>
                      <span className="border border-[#9e2222]/60 bg-[#0a0e11] px-2.5 py-0.5 font-mono text-base font-black tracking-[0.22em] text-[#e4e1d6]">
                        {hud.coop.roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyRoomCode}
                        className="inline-flex cursor-pointer items-center gap-1 border border-[rgba(188,198,194,0.32)] bg-[#0a0e11] px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6] transition hover:border-[#9e2222] hover:bg-[#9e2222]/15"
                      >
                        {copiedCode ? <Check className="h-3 w-3 text-[#89bba3]" /> : <Copy className="h-3 w-3 text-[#c95656]" />}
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
                            className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10px] font-bold ${
                              pAdmin
                                ? 'admin-dev-row border-amber-400/75 text-amber-100'
                                : pTester
                                  ? 'tester-row border-purple-400/75 text-purple-100'
                                  : p.isHost
                                    ? 'border-[#9e2222]/65 bg-[#9e2222]/15 text-[#e4e1d6]'
                                    : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/85'
                            }`}
                          >
                            {p.isHost && <Crown className="h-3 w-3 text-amber-300" />}
                            <span>{p.name}</span>
                            {pAdmin && (
                              <>
                                <span className="text-[#e4e1d6]/40">·</span>
                                <AdminDevBadge size="xs" />
                              </>
                            )}
                            {pTester && (
                              <>
                                <span className="text-[#e4e1d6]/40">·</span>
                                <TesterBadge size="xs" />
                              </>
                            )}
                            <PlayerTitleBadges
                              titleIds={p.titleIds}
                              legacyTitleId={p.titleId}
                              size="xs"
                            />
                            {p.id === hud.coop.selfId && <span className="text-[#e4e1d6]/50">(YOU)</span>}
                          </span>
                        );
                      })}
                      <span className="font-mono text-[10px] font-bold text-[#e4e1d6]/55">
                        ({hud.coop.players.length}/4 SWAT)
                      </span>
                    </div>
                    <div className="mt-1.5 text-[10px] text-[#e4e1d6]/65">
                      Friends can enter code <strong className="font-mono text-[#e4e1d6]">{hud.coop.roomCode}</strong> on the Main Menu to rejoin while paused.
                    </div>
                  </>
                ) : hud.coop.connecting ? (
                  <div className="font-mono text-xs font-bold tracking-[0.12em] text-[#c95656] uppercase">
                    OPENING CO-OP ROOM FOR SAVED MISSION...
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="border border-[#9e2222]/60 bg-[#9e2222]/15 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#e4e1d6]">
                      {hud.coop.error}
                    </div>
                    <button
                      type="button"
                      onClick={() => engine.reopenSavedCoopRoom(profile?.displayName || callsign)}
                      className="cursor-pointer border border-[#9e2222] bg-[#8e1f1f] px-3 py-1.5 font-mono text-[11px] font-bold text-[#f2efe4] uppercase transition hover:bg-[#a62626]"
                    >
                      REOPEN CO-OP ROOM
                    </button>
                  </div>
                )}
                {hud.coop.pausedBy && (
                  <div className="mt-2 border border-[#9e2222]/55 bg-[#9e2222]/15 px-3 py-1 font-mono text-[11px] font-bold tracking-[0.1em] text-[#e4e1d6] uppercase">
                    {`PAUSED BY SWAT ${hud.coop.pausedBy.name}${hud.coop.pausedBy.id === hud.coop.selfId ? ' (YOU)' : ''}`}
                  </div>
                )}
              </div>
            )}
            {!hud.coop.roomCode &&
              onlinePlayers.some((op) => (op.status === 'coop_lobby' || op.status === 'coop_playing')) && (
                <div className="mt-3 border border-[rgba(188,198,194,0.22)] bg-[#11171b] p-2.5 text-left">
                  <div className="flex items-center justify-between gap-2 border-b border-[rgba(188,198,194,0.14)] pb-1.5">
                    <span className="font-mono text-[10px] font-bold tracking-[0.12em] text-[#89bba3] uppercase">
                      LIVE CO-OP SQUADS {viewerIsAdminDev ? '(ADMIN: NO CODE)' : '(CODE REQUIRED)'}
                    </span>
                    <span className="font-mono text-[10px] text-[#e4e1d6]/55">{onlinePlayers.length} ONLINE</span>
                  </div>
                  <div className="custom-scroll mt-1.5 max-h-32 space-y-1.5 overflow-y-auto pr-1">
                    {onlinePlayers
                      .filter((op) => (op.status === 'coop_lobby' || op.status === 'coop_playing'))
                      .map((op) => {
                        const squadFull = op.coopPlayers >= op.coopMaxPlayers;
                        return (
                          <div
                            key={op.uid}
                            className="flex items-center justify-between gap-2 border border-[rgba(188,198,194,0.16)] bg-[#0a0e11] px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1 truncate font-mono text-[11px] font-bold text-[#e4e1d6]">
                                {op.coopIsHost && <Crown className="h-3 w-3 shrink-0 text-amber-300" />}
                                <span className="truncate">{op.displayName}</span>
                                {isAdminDeveloper(op.displayName) && (
                                  <>
                                    <span className="text-[10px] text-[#e4e1d6]/40">·</span>
                                    <AdminDevBadge size="xs" />
                                  </>
                                )}
                                {!isAdminDeveloper(op.displayName) && isTesterPlayer(op.displayName) && (
                                  <>
                                    <span className="text-[10px] text-[#e4e1d6]/40">·</span>
                                    <TesterBadge size="xs" />
                                  </>
                                )}
                                <PlayerTitleBadges
                                  titleIds={op.equippedTitles}
                                  legacyTitleId={op.equippedTitle}
                                  size="xs"
                                  dotClassName="text-[10px] text-[#e4e1d6]/40"
                                />
                              </div>
                              <div className="font-mono text-[10px] text-[#e4e1d6]/55">
                                {op.status === 'coop_playing' ? `In-Game · Wave ${op.wave}` : 'In Lobby'} · {op.coopPlayers}/{op.coopMaxPlayers} SWAT
                              </div>
                            </div>
                            {squadFull ? (
                              <span className="border border-[rgba(188,198,194,0.16)] bg-[#11171b] px-2 py-1 font-mono text-[9px] font-bold text-[#e4e1d6]/45">
                                FULL
                              </span>
                            ) : viewerIsAdminDev ? (
                              <button
                                type="button"
                                disabled={hud.coop.connecting}
                                onClick={() =>
                                  engine.joinCoopRoom(
                                    op.coopRoomCode || 'ANY',
                                    profile?.displayName || callsign
                                  )
                                }
                                className="shrink-0 cursor-pointer inline-flex items-center gap-1 border border-amber-400/80 bg-gradient-to-r from-amber-400 to-amber-500 px-2.5 py-1 font-mono text-[10px] font-black text-[#0a0e11] shadow hover:brightness-110 disabled:opacity-50"
                                title="Admin Privilege: Drop in without entering code"
                              >
                                <Crown className="h-3 w-3" />
                                <span>{op.status === 'coop_playing' ? `ADMIN JOIN W${op.wave}` : 'ADMIN JOIN'}</span>
                              </button>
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
                                className="shrink-0 cursor-pointer inline-flex items-center gap-1 border border-[rgba(188,198,194,0.25)] bg-[#11171b] px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6]/85 transition hover:border-[#9e2222] hover:text-[#e4e1d6]"
                                title="Room code required to join"
                              >
                                <Lock className="h-3 w-3 text-[#c95656]" />
                                <span>ENTER CODE</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                  <div className="mt-2 text-center font-mono text-[9px] text-[#e4e1d6]/50">
                    {viewerIsAdminDev ? (
                      <span className="font-bold text-amber-300">Admin: Click any squad to join immediately without code</span>
                    ) : (
                      'Squads are private · Room code required to join (Only Admin can join without codes)'
                    )}
                  </div>
                </div>
              )}
            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={hud.coop.connecting && !hud.coop.roomCode}
                onClick={() => engine.resumeGame()}
                className="cursor-pointer border-2 border-[#4c7c66] bg-[#365b4a] py-2.5 font-display text-base tracking-wide text-[#f2efe4] transition hover:bg-[#43705b] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {hud.coop.connecting && !hud.coop.roomCode ? 'CONNECTING CO-OP ROOM...' : 'RESUME COMBAT'}
              </button>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(true)}
                className="flex cursor-pointer items-center justify-center gap-2 border border-[rgba(188,198,194,0.32)] bg-[#11171b] py-2.5 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6] uppercase transition hover:border-[#9e2222] hover:bg-[#9e2222]/15"
              >
                <Settings className="h-4 w-4 text-[#c95656]" />
                <span>SETTINGS (CONTROLS, AUDIO &amp; LIGHTS)</span>
              </button>
              {hud.isAdminDev && isAdminDeveloper(profile?.usernameKey || profile?.displayName) && (
                <button
                  type="button"
                  onClick={() => engine.devTogglePanel(true)}
                  className="flex cursor-pointer items-center justify-center gap-2 border border-amber-300/80 bg-gradient-to-r from-amber-500/25 via-yellow-500/20 to-cyan-500/25 py-2.5 font-mono text-xs font-bold tracking-[0.1em] text-amber-200 uppercase shadow-[0_0_18px_rgba(251,191,36,0.28)] transition hover:brightness-115"
                >
                  <Crown className="h-4 w-4 text-amber-300" />
                  <span>ADMIN DEVELOPER MENU [F9]</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => engine.toggleThirdPerson()}
                className={`flex cursor-pointer items-center justify-center gap-2 border py-2.5 font-mono text-xs font-bold tracking-[0.1em] uppercase transition ${
                  hud.thirdPerson
                    ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2] hover:bg-[#4c7c66]/25'
                    : 'border-[rgba(188,198,194,0.20)] bg-[#11171b] text-[#e4e1d6]/85 hover:border-[#9e2222] hover:text-[#e4e1d6]'
                }`}
              >
                <Eye className="h-4 w-4" />
                <span>3RD PERSON SWAT: {hud.thirdPerson ? 'ON' : 'OFF'} [F5]</span>
              </button>
              <button
                type="button"
                onClick={onToggleDocsCover}
                className="cursor-pointer border border-[rgba(188,198,194,0.20)] bg-[#11171b] py-2.5 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6]/80 uppercase transition hover:border-[#9e2222] hover:text-[#e4e1d6]"
              >
                DOCS COVER-UP {hud.isMobile ? '(2× TAP ICON TO RETURN)' : '[2×O]'}
              </button>
              {(!hud.coop.roomCode || hud.coop.isHost) && profile && (
                <button
                  type="button"
                  disabled={manualSaveFlash === 'saving' || savingAndLeaving}
                  onClick={() => void triggerManualSave(true)}
                  className={`flex cursor-pointer items-center justify-center gap-2 border py-2.5 font-mono text-xs font-bold tracking-[0.1em] uppercase transition disabled:cursor-not-allowed ${
                    manualSaveFlash === 'saving'
                      ? 'border-[#9e2222] bg-[#9e2222]/20 text-[#e4e1d6] animate-pulse'
                      : manualSaveFlash === 'saved'
                        ? 'border-[#4c7c66] bg-[#4c7c66]/20 text-[#b4d1c2]'
                        : manualSaveFlash === 'error'
                          ? 'border-[#9e2222] bg-[#9e2222]/25 text-[#e4e1d6]'
                          : 'border-[#4c7c66]/65 bg-[#4c7c66]/12 text-[#b4d1c2] hover:bg-[#4c7c66]/22'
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
                <div className="border border-[rgba(188,198,194,0.22)] bg-[#11171b] px-3 py-2 font-mono text-[11px] text-[#e4e1d6]/70">
                  Playing as Guest — sign in to an Operator Profile on the Main Menu to save Solo &amp; Co-op missions.
                </div>
              )}
              {manualSaveFlash === 'error' && saveError && (
                <div className="border border-[#9e2222]/60 bg-[#9e2222]/15 px-3 py-1.5 font-mono text-[11px] text-[#e4e1d6]">
                  {saveError}
                </div>
              )}
              {hud.coop.roomCode ? (
                <>
                  {hud.coop.isHost && (
                    <button
                      type="button"
                      disabled={savingAndLeaving}
                      onClick={() =>
                        void runSaveBeforeLeave(
                          Boolean(profile),
                          true,
                          'SAVING & RETURNING TO LOBBY',
                          () => engine.returnCoopToLobby()
                        )
                      }
                      className="flex cursor-pointer items-center justify-center gap-2 border border-[rgba(188,198,194,0.32)] bg-[#11171b] py-2.5 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6] uppercase transition hover:border-[#9e2222] hover:bg-[#9e2222]/15 disabled:cursor-not-allowed disabled:opacity-75"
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
                    onClick={() =>
                      void runSaveBeforeLeave(
                        Boolean(profile),
                        hud.coop.isHost,
                        'SAVING & LEAVING CO-OP',
                        () => engine.leaveCoopRoom()
                      )
                    }
                    className="flex cursor-pointer items-center justify-center gap-2 border border-[#9e2222]/70 bg-[#8e1f1f]/15 py-2.5 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6] uppercase transition hover:bg-[#9e2222] hover:text-[#f2efe4] disabled:cursor-not-allowed disabled:opacity-75"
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
                  onClick={() =>
                    void runSaveBeforeLeave(
                      Boolean(profile),
                      true,
                      'SAVING & QUITTING',
                      () => engine.returnToMenu()
                    )
                  }
                  className="flex cursor-pointer items-center justify-center gap-2 border border-[#9e2222]/65 bg-[#8e1f1f]/12 py-2.5 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6] uppercase transition hover:bg-[#9e2222] hover:text-[#f2efe4] disabled:cursor-not-allowed disabled:opacity-75"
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
          <div className="safe-pad fixed inset-0 z-40 flex items-center justify-center bg-[#0a0e11]/92 sm:p-4">
            <div
              style={menuCardStyle}
              className="custom-scroll max-h-[92dvh] w-full max-w-sm overflow-y-auto border-2 border-[#9e2222]/75 bg-[#0a0e11] p-5 text-center shadow-2xl sm:p-6"
            >
              <div className="mx-auto inline-flex items-center gap-2 border border-[rgba(188,198,194,0.32)] bg-[#11171b] px-3 py-0.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#c95656] uppercase">
                CO-OP ROOM {hud.coop.roomCode} · WAVE {hud.wave}
              </div>
              <h2 className="dz-hero-shadow-sm mt-3 font-display text-3xl tracking-wider text-[#e4e1d6]">
                GAME PAUSED
              </h2>
              <p className="mt-2 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6] uppercase">
                PAUSED BY SWAT {hud.coop.pausedBy.name}
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#e4e1d6]/65">
                {MAP_NAMES[hud.mapStage]} · Squad Ready ({hud.coop.players.length}/4 SWAT)
              </p>
              <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                {hud.coop.players.map((p) => {
                  const pAdmin = isAdminDeveloper(p.name);
                  const pTester = !pAdmin && isTesterPlayer(p.name);
                  return (
                    <span
                      key={p.id}
                      className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10px] font-bold ${
                        pAdmin
                          ? 'admin-dev-row border-amber-400/75 text-amber-100'
                          : pTester
                            ? 'tester-row border-purple-400/75 text-purple-100'
                            : p.isHost
                              ? 'border-[#9e2222]/65 bg-[#9e2222]/15 text-[#e4e1d6]'
                              : 'border-[rgba(188,198,194,0.20)] bg-[#11171b] text-[#e4e1d6]/85'
                      }`}
                    >
                      {p.isHost && <Crown className="h-3 w-3 text-amber-300" />}
                      <span>{p.name}</span>
                      {pAdmin && (
                        <>
                          <span className="text-[#e4e1d6]/40">·</span>
                          <AdminDevBadge size="xs" />
                        </>
                      )}
                      {pTester && (
                        <>
                          <span className="text-[#e4e1d6]/40">·</span>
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
              <p className="mt-2.5 text-xs text-[#e4e1d6]/60">
                Combat is paused for all officers until {hud.coop.pausedBy.name} resumes.
              </p>
              {(hud.coop.pausedBy.id === hud.coop.selfId || hud.coop.isHost) && (
                <button
                  type="button"
                  onClick={() => engine.resumeCoopPause()}
                  className="mt-4 w-full cursor-pointer border-2 border-[#4c7c66] bg-[#365b4a] py-2.5 font-display text-base tracking-wide text-[#f2efe4] transition hover:bg-[#43705b]"
                >
                  RESUME SQUAD MATCH
                </button>
              )}
              {hud.coop.isHost && profile && (
                <button
                  type="button"
                  disabled={manualSaveFlash === 'saving' || savingAndLeaving}
                  onClick={() => void triggerManualSave(true)}
                  className={`mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 border py-2.5 font-mono text-xs font-bold tracking-[0.1em] uppercase transition disabled:cursor-not-allowed ${
                    manualSaveFlash === 'saving'
                      ? 'border-[#9e2222] bg-[#9e2222]/20 text-[#e4e1d6] animate-pulse'
                      : manualSaveFlash === 'saved'
                        ? 'border-[#4c7c66] bg-[#4c7c66]/20 text-[#b4d1c2]'
                        : manualSaveFlash === 'error'
                          ? 'border-[#9e2222] bg-[#9e2222]/25 text-[#e4e1d6]'
                          : 'border-[#4c7c66]/65 bg-[#4c7c66]/12 text-[#b4d1c2] hover:bg-[#4c7c66]/22'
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
                <div className="mt-2 border border-[#9e2222]/60 bg-[#9e2222]/15 px-3 py-1.5 font-mono text-[11px] text-[#e4e1d6]">
                  {saveError}
                </div>
              )}
              <button
                type="button"
                disabled={savingAndLeaving}
                onClick={() =>
                  void runSaveBeforeLeave(
                    Boolean(hud.coop.isHost && profile),
                    true,
                    'SAVING & LEAVING CO-OP',
                    () => engine.leaveCoopRoom()
                  )
                }
                className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 border border-[#9e2222]/70 bg-[#8e1f1f]/15 py-2 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6] uppercase transition hover:bg-[#9e2222] hover:text-[#f2efe4] disabled:cursor-not-allowed disabled:opacity-75"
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

      {/* WEAPON INVENTORY MODAL [`] */}
      {hud.screen === 'inventory' && engine && (
        <WeaponInventoryModal hud={hud} engine={engine} menuScale={uiScale.menuScale} />
      )}

      {/* ARMORY SHOP MODAL [B] */}
      {hud.screen === 'shop' && (
        <div className="dz-horror-corridor safe-pad fixed inset-0 z-30 flex items-center justify-center bg-[#0a0e11]/92 sm:p-4">
          <div
            style={menuCardStyle}
            className="flex max-h-[94dvh] w-full max-w-6xl flex-col border border-[rgba(188,198,194,0.30)] bg-[#0a0e11]/98 p-3 shadow-2xl sm:p-5"
          >
            {/* Armory Header */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[rgba(188,198,194,0.18)] pb-2.5 sm:gap-3 sm:pb-3">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="hidden h-10 w-10 items-center justify-center border border-[#9e2222]/60 bg-[#11171b] text-[#c95656] sm:flex">
                  <Wrench className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="dz-hero-shadow-sm font-display text-xl tracking-wider text-[#e4e1d6] sm:text-2xl">SURVIVOR ARMORY</h2>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-[#e4e1d6]/60 sm:text-[11px]">
                    <span>WAVE {hud.wave}</span>
                    <span>·</span>
                    <span>ARMOR: <strong className="text-[#e4e1d6]">{ARMOR_TIERS[hud.armorId].name}</strong></span>
                    <span>·</span>
                    <span>HP: <strong className="text-[#b4d1c2]">{hud.hp}/{hud.maxHp}</strong></span>
                    <span
                      className={`border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.1em] uppercase ${
                        hud.coop.roomCode
                          ? 'border-[#4c7c66]/50 bg-[#4c7c66]/10 text-[#b4d1c2]'
                          : 'border-[rgba(188,198,194,0.29)] bg-[#11171b] text-[#c95656]'
                      }`}
                    >
                      {hud.coop.roomCode ? 'CO-OP LIVE — DOES NOT PAUSE' : 'PAUSED WHILE IN MENU'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {hud.toast && (
                  <div className="border border-[#9e2222]/60 bg-[#9e2222]/15 px-2.5 py-1 font-mono text-[11px] font-bold text-[#e4e1d6] sm:px-3 sm:py-1.5 sm:text-xs">
                    {hud.toast}
                  </div>
                )}
                <div className="hidden sm:block">
                  <MenuSizeStepper uiScale={uiScale} onUpdateUiScale={onUpdateUiScale} />
                </div>
                <div className="flex min-h-[40px] items-center gap-1.5 border border-[rgba(188,198,194,0.32)] bg-[#11171b] px-3 py-1.5 sm:min-h-0 sm:px-3.5">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <span className="font-mono text-sm font-black tabular-nums text-[#e4e1d6] sm:text-base">
                    ${hud.credits.toLocaleString()}
                  </span>
                  {hud.coop?.roomCode && (
                    <span className="border border-[rgba(188,198,194,0.25)] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.1em] text-[#e4e1d6]/75">
                      WALLET
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => engine.openInventory()}
                  className="min-h-[44px] cursor-pointer border border-[rgba(188,198,194,0.32)] bg-[#11171b] px-3 py-2 font-mono text-xs font-bold tracking-[0.08em] text-[#e4e1d6] uppercase transition hover:border-[#9e2222] hover:text-[#f2efe4] sm:min-h-0"
                >
                  LOADOUT {hud.isMobile ? '' : '[`]'}
                </button>
                <button
                  onClick={() => engine.resumeGame()}
                  className="min-h-[44px] cursor-pointer border border-[#4c7c66] bg-[#365b4a] px-4 py-2 font-mono text-xs font-bold tracking-[0.1em] text-[#f2efe4] uppercase transition hover:bg-[#43705b] sm:min-h-0"
                >
                  CLOSE {hud.isMobile ? '' : '[B]'}
                </button>
              </div>
            </div>

            {/* Quick Supplies & Deployables Bar */}
            <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-7">
              {(
                [
                  {
                    k: 'medkit' as const,
                    label: 'MEDKIT (+55% HP)',
                    sub: hud.hp >= hud.maxHp ? 'FULL HP' : `${hud.hp}/${hud.maxHp} HP`,
                    cost: 250,
                    disabled: hud.hp >= hud.maxHp,
                    icon: HeartPulse,
                    tone: 'text-[#89bba3]',
                  },
                  {
                    k: 'ammo' as const,
                    label: 'MAX AMMO CRATE',
                    sub: hud.coop?.inGame ? 'Refill you + 50% for team' : 'Refill all guns',
                    cost: 180,
                    disabled: false,
                    icon: Package,
                    tone: 'text-[#c95656]',
                  },
                  {
                    k: 'grenade' as const,
                    label: '+2 FRAG GRENADES',
                    sub: `${hud.grenades}/${hud.maxGrenades} carried`,
                    cost: 220,
                    disabled: hud.grenades >= hud.maxGrenades,
                    icon: Bomb,
                    tone: 'text-[#c95656]',
                  },
                  {
                    k: 'mine' as const,
                    label: 'C4 MINE',
                    sub: `${hud.minesOwned + hud.minesPlaced}/6 total [V]`,
                    cost: 3000,
                    disabled: hud.minesOwned + hud.minesPlaced >= 6,
                    icon: Flame,
                    tone: 'text-[#c95656]',
                  },
                  {
                    k: 'turret' as const,
                    label: 'AUTO-TURRET',
                    sub: `${hud.turretsOwned + hud.turretsPlaced}/2 total [J]`,
                    cost: 12000,
                    disabled: hud.turretsOwned + hud.turretsPlaced >= 2,
                    icon: Cpu,
                    tone: 'text-[#e4e1d6]',
                  },
                  {
                    k: 'barricade' as const,
                    label: 'BARRICADE (TEAM PTS)',
                    sub: `${hud.barricadesOwned + hud.barricadesPlaced}/6 total [O] • ${hud.teamPoints} team pts`,
                    cost: 400,
                    disabled: hud.barricadesOwned + hud.barricadesPlaced >= 6,
                    icon: Shield,
                    tone: 'text-amber-300',
                  },
                  {
                    k: 'healingTurret' as const,
                    label: 'HEALING TURRET',
                    sub: `${hud.healingTurretsOwned + hud.healingTurretsPlaced}/2 total [M]`,
                    cost: 6000,
                    disabled: hud.healingTurretsOwned + hud.healingTurretsPlaced >= 2,
                    icon: HeartPulse,
                    tone: 'text-[#89bba3]',
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const canAfford = item.k === 'barricade' ? hud.teamPoints >= item.cost : hud.credits >= item.cost;
                return (
                  <button
                    key={item.k}
                    disabled={item.disabled}
                    onClick={() => engine.buySupply(item.k)}
                    className={`flex items-center justify-between gap-2 border px-3 py-2 text-left transition ${
                      item.disabled
                        ? 'cursor-not-allowed border-[rgba(188,198,194,0.14)] bg-[#0a0e11] opacity-55'
                        : canAfford
                          ? 'cursor-pointer border-[rgba(188,198,194,0.24)] bg-[#11171b] hover:border-[#9e2222] hover:bg-[#182026]'
                          : 'cursor-pointer border-[rgba(188,198,194,0.14)] bg-[#0a0e11] opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Icon className={`h-3.5 w-3.5 shrink-0 ${item.tone}`} />
                        <span className="truncate font-mono text-[10px] font-bold text-[#e4e1d6]">{item.label}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[9px] text-[#e4e1d6]/55">{item.sub}</div>
                    </div>
                    <div
                      className={`shrink-0 font-mono text-xs font-bold tabular-nums ${
                        item.disabled ? 'text-[#89bba3]' : canAfford ? 'text-[#e4e1d6]' : 'text-[#c95656]/75'
                      }`}
                    >
                      {item.disabled ? 'FULL' : item.k === 'barricade' ? `${item.cost} TEAM` : `$${item.cost.toLocaleString()}`}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Shop Tabs */}
            <div className="touch-scroll-x mt-2.5 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:mt-3 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0 lg:grid-cols-7">
              {(
                [
                  ['weapons', 'WEAPONS', Crosshair],
                  ['mastery', 'MASTERY', Award],
                  ['camos', 'CAMOS', Palette],
                  ['armor', 'BODY ARMOR', Shield],
                  ['bio', 'BIO-PERKS', HeartPulse],
                  ['abilities', 'ABILITIES [Q]', Zap],
                  ['ammo', 'AMMO MODS', Sparkles],
                ] as Array<[ShopTab, string, React.FC<{ className?: string }>]>
              ).map(([tab, label, Icon]) => (
                <button
                  key={tab}
                  onClick={() => engine.setShopTab(tab)}
                  className={`flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 border px-3 py-2 font-mono text-[10px] font-bold tracking-[0.08em] uppercase whitespace-nowrap transition sm:min-h-0 sm:px-2.5 sm:py-2.5 sm:text-[11px] ${
                    hud.shopTab === tab
                      ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4]'
                      : 'border-[rgba(188,198,194,0.19)] bg-[#11171b] text-[#e4e1d6]/75 hover:border-[#9e2222] hover:text-[#e4e1d6]'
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
                      ? [...UPGRADE_LABELS, { key: 'range' as UpgradeStat, label: 'RNG', accent: 'bg-[#9e2222]' }]
                      : UPGRADE_LABELS;
                    const dmgBar = Math.min(100, Math.round(((stats.damage * (w.pellets > 1 ? w.pellets * 0.55 : 1)) / 650) * 100));
                    const rofBar = w.isRailgun
                      ? Math.min(100, Math.round(((2.0 - stats.chargeTime) / 1.65) * 100))
                      : Math.min(100, Math.round(((1 / Math.max(0.05, stats.fireRate)) / 18) * 100));
                    const magBar = Math.min(100, Math.round((stats.magSize / 100) * 100));

                    return (
                      <div
                        key={id}
                        className={`flex flex-col justify-between border p-3.5 transition ${
                          equipped
                            ? 'border-[#4c7c66] bg-[#11171b]'
                            : owned
                              ? 'border-[rgba(188,198,194,0.24)] bg-[#11171b]'
                              : 'border-[rgba(188,198,194,0.14)] bg-[#0a0e11]'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                {(() => {
                                  const hotbarIdx = hud.equippedHotbar.indexOf(id);
                                  if (hotbarIdx >= 0) {
                                    return (
                                      <span className="border border-[rgba(188,198,194,0.28)] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#c95656]">
                                        [{getHotbarKeyLabel(hotbarIdx)}]
                                      </span>
                                    );
                                  }
                                  if (owned) {
                                    return (
                                      <span className="border border-[rgba(188,198,194,0.22)] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.06em] text-[#e4e1d6]/60 uppercase">
                                        STASH
                                      </span>
                                    );
                                  }
                                  return null;
                                })()}
                                <span className="font-display text-base tracking-wide text-[#e4e1d6]">{w.name}</span>
                              </div>
                              <div className="mt-1 flex items-center gap-2">
                                <span className="border border-[rgba(188,198,194,0.17)] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.1em] text-[#e4e1d6]/70 uppercase">
                                  {WEAPON_CLASS_TAG[id]}
                                </span>
                                {id === 'chickengun' && (
                                  <span className="border border-[#facc15]/60 bg-[#facc15]/15 px-1.5 py-0.5 font-mono text-[9px] font-black tracking-[0.1em] text-[#fef08a] uppercase">
                                    V.70 FEATURED
                                  </span>
                                )}
                                {owned && (
                                  <span className="font-mono text-[10px] font-bold text-[#b4d1c2]">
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
                                    className="mt-1.5 flex cursor-pointer items-center justify-between gap-1.5 border border-[rgba(188,198,194,0.16)] bg-[#0a0e11] px-2 py-0.5 transition hover:border-[#9e2222]"
                                    title="Click to view Weapon Mastery Ranks"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className="px-1.5 py-0.2 font-mono text-[8px] font-black"
                                        style={{
                                          color: mProg.currentDef.color,
                                          backgroundColor: `${mProg.currentDef.color}20`,
                                          border: `1px solid ${mProg.currentDef.color}50`,
                                        }}
                                      >
                                        ★ {mProg.currentDef.badge}
                                      </span>
                                      <span className="font-mono text-[9px] font-bold text-[#e4e1d6]/85">
                                        RANK {mProg.currentDef.roman}: {mProg.currentDef.title.toUpperCase()}
                                      </span>
                                    </div>
                                    <span className="font-mono text-[9px] tabular-nums text-[#e4e1d6]/55">
                                      {mKills} {mProg.nextDef ? `/ ${mProg.nextDef.killsRequired} K` : 'MAX'}
                                    </span>
                                  </div>
                                );
                              })()}
                            </div>
                            <button
                              onClick={() => engine.buyOrEquipWeapon(id)}
                              className={`shrink-0 cursor-pointer border px-3.5 py-2 font-mono text-[11px] font-bold tracking-[0.08em] uppercase transition ${
                                equipped
                                  ? 'border-[#4c7c66] bg-[#365b4a] text-[#f2efe4]'
                                  : owned
                                    ? 'border-[#e4e1d6]/55 bg-[#0a0e11] text-[#e4e1d6] hover:border-[#e4e1d6] hover:bg-[#e4e1d6] hover:text-[#0a0e11]'
                                    : canAfford
                                      ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-[#a62626]'
                                      : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/45 hover:border-[#9e2222]/60'
                              }`}
                            >
                              {equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `$${w.cost.toLocaleString()}`}
                            </button>
                          </div>

                          <p className="mt-1.5 text-xs text-[#e4e1d6]/65">{w.desc}</p>

                          {/* Visual Weapon Stat Bars */}
                          <div className="mt-2.5 grid grid-cols-3 gap-2.5 font-mono text-[10px]">
                            <div>
                              <div className="flex justify-between text-[#e4e1d6]/55">
                                <span>DAMAGE</span>
                                <span className="font-bold tabular-nums text-[#e4e1d6]">
                                  {stats.damage}
                                  {w.pellets > 1 ? `x${w.pellets}` : ''}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden bg-[#182026]">
                                <div className="h-full bg-[#9e2222]" style={{ width: `${Math.max(10, dmgBar)}%` }} />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[#e4e1d6]/55">
                                <span>{w.isRailgun ? 'CHARGE' : 'FIRE RATE'}</span>
                                <span className="font-bold tabular-nums text-[#e4e1d6]">
                                  {w.isRailgun ? `${stats.chargeTime}s` : `${(1 / stats.fireRate).toFixed(1)}/s`}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden bg-[#182026]">
                                <div className="h-full bg-[#e4e1d6]/80" style={{ width: `${Math.max(12, rofBar)}%` }} />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[#e4e1d6]/55">
                                <span>MAG / RLD</span>
                                <span className="font-bold tabular-nums text-[#e4e1d6]">
                                  {stats.magSize} · {stats.reloadTime}s
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 overflow-hidden bg-[#182026]">
                                <div className="h-full bg-[#4c7c66]" style={{ width: `${Math.max(10, magBar)}%` }} />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Gunsmith 5-Pip Upgrades */}
                        {owned && (
                          <div className={`mt-3 grid gap-1.5 border-t border-[rgba(188,198,194,0.14)] pt-2.5 ${w.isShotgun ? 'grid-cols-6' : 'grid-cols-5'}`}>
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
                                  className={`border px-1.5 py-1.5 text-center transition ${
                                    max
                                      ? 'cursor-default border-[#4c7c66]/50 bg-[#4c7c66]/12 text-[#b4d1c2]'
                                      : affordUpg
                                        ? 'cursor-pointer border-[rgba(188,198,194,0.25)] bg-[#0a0e11] text-[#e4e1d6] hover:border-[#9e2222] hover:bg-[#9e2222]/15'
                                        : 'cursor-pointer border-[rgba(188,198,194,0.14)] bg-[#0a0e11] text-[#e4e1d6]/45'
                                  }`}
                                >
                                  <div className="font-mono text-[9px] font-bold">{lbl}</div>
                                  <div className="my-1 flex justify-center gap-0.5">
                                    {[0, 1, 2, 3, 4].map((pip) => (
                                      <span
                                        key={pip}
                                        className={`h-1 w-2 ${pip < lv ? (max ? 'bg-[#4c7c66]' : 'bg-[#9e2222]') : 'bg-[#1d262d]'}`}
                                      />
                                    ))}
                                  </div>
                                  <div
                                    className={`font-mono text-[9px] font-bold tabular-nums ${
                                      max ? 'text-[#b4d1c2]' : affordUpg ? 'text-[#e4e1d6]' : 'text-[#c95656]/75'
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
                  <div className="border border-[rgba(188,198,194,0.27)] bg-[#11171b] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Award className="h-5 w-5 text-[#c95656]" />
                          <span className="font-mono text-xs font-bold tracking-[0.14em] text-[#c95656] uppercase">
                            WEAPON MASTERY ARSENAL
                          </span>
                        </div>
                        <p className="mt-1 max-w-xl text-xs text-[#e4e1d6]/70">
                          Eliminate specters with each firearm to rank up your permanent Weapon Mastery. Each rank grants permanent passive buffs including extra damage, faster tactical reloads, tighter recoil control, and headshot multipliers.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-center">
                        <div className="border border-[rgba(188,198,194,0.20)] bg-[#0a0e11] px-3 py-1.5">
                          <div className="font-mono text-[9px] text-[#e4e1d6]/55">TOTAL KILLS</div>
                          <div className="font-mono text-base font-black tabular-nums text-[#e4e1d6]">
                            {Object.values(hud.stats.weaponKills || {}).reduce((a, b) => a + (b || 0), 0)}
                          </div>
                        </div>
                        <div className="border border-[rgba(188,198,194,0.20)] bg-[#0a0e11] px-3 py-1.5">
                          <div className="font-mono text-[9px] text-[#e4e1d6]/55">HEADSHOTS</div>
                          <div className="font-mono text-base font-black tabular-nums text-[#c95656]">
                            {Object.values(hud.stats.weaponHeadshots || {}).reduce((a, b) => a + (b || 0), 0)}
                          </div>
                        </div>
                        <div className="border border-[rgba(188,198,194,0.20)] bg-[#0a0e11] px-3 py-1.5">
                          <div className="font-mono text-[9px] text-[#e4e1d6]/55">APEX MASTERS</div>
                          <div className="font-mono text-base font-black tabular-nums text-amber-300">
                            {WEAPON_ORDER.filter((id) => getWeaponMasteryRank(hud.stats.weaponKills?.[id] ?? 0) === 5).length}/{WEAPON_ORDER.length}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Mastery Tiers Legend */}
                    <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[rgba(188,198,194,0.14)] pt-2.5 sm:grid-cols-3 md:grid-cols-6">
                      {WEAPON_MASTERY_RANKS.map((rk) => (
                        <div
                          key={rk.rank}
                          className="flex flex-col items-center border border-[rgba(188,198,194,0.14)] bg-[#0a0e11] p-1.5 text-center"
                        >
                          <div className="flex items-center gap-1 font-mono text-[10px] font-bold" style={{ color: rk.color }}>
                            <span>★ {rk.badge}</span>
                            <span className="font-mono text-[9px] text-[#e4e1d6]/50">(R{rk.roman})</span>
                          </div>
                          <div className="font-mono text-[9px] text-[#e4e1d6]/55">{rk.killsRequired} Kills</div>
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
                          className="flex flex-col justify-between border bg-[#11171b] p-3.5 transition"
                          style={{
                            borderColor: `${curDef.color}55`,
                            boxShadow: curDef.rank >= 4 ? `0 0 16px ${curDef.color}25` : undefined,
                          }}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="border border-[rgba(188,198,194,0.25)] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#c95656]">
                                    [{w.keyNum}]
                                  </span>
                                  <span className="font-display text-base tracking-wide text-[#e4e1d6]">{w.name}</span>
                                </div>
                                <div className="mt-1 flex items-center gap-2">
                                  <span className="border border-[rgba(188,198,194,0.16)] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#e4e1d6]/65 uppercase">
                                    {WEAPON_CLASS_TAG[id]}
                                  </span>
                                  <span className="font-mono text-[10px] text-[#e4e1d6]/55">
                                    {headshots} Headshots
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-col items-end gap-1">
                                <span
                                  className="flex items-center gap-1 px-2 py-0.5 font-mono text-[10px] font-bold"
                                  style={{
                                    color: curDef.color,
                                    backgroundColor: `${curDef.color}20`,
                                    border: `1px solid ${curDef.color}70`,
                                  }}
                                >
                                  ★ {curDef.badge} · RANK {curDef.roman}
                                </span>
                                <span className="font-mono text-[9px] font-bold" style={{ color: curDef.color }}>
                                  {curDef.title.toUpperCase()}
                                </span>
                              </div>
                            </div>

                            {/* Progress bar to next rank */}
                            <div className="mt-3">
                              <div className="flex items-center justify-between font-mono text-[10px]">
                                <span className="text-[#e4e1d6]/60">
                                  {nextDef ? `NEXT: ${nextDef.title.toUpperCase()} (RANK ${nextDef.roman})` : 'MAXED APEX MASTERY'}
                                </span>
                                <span className="font-bold tabular-nums text-[#e4e1d6]">
                                  {kills} {nextDef ? `/ ${nextDef.killsRequired} KILLS` : 'KILLS'}
                                </span>
                              </div>
                              <div className="mt-1 h-2 w-full overflow-hidden bg-[#182026]">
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
                            <div className="mt-2.5 space-y-1 border border-[rgba(188,198,194,0.14)] bg-[#0a0e11] p-2 text-[10px]">
                              <div className="flex items-center gap-1 text-[#e4e1d6]/85">
                                <span className="font-mono font-bold text-[#89bba3]">ACTIVE:</span>
                                <span>{curDef.bonusDesc}</span>
                              </div>
                              {nextDef && (
                                <div className="flex items-center gap-1 text-[#e4e1d6]/55">
                                  <span className="font-mono font-bold text-[#c95656]">UNLOCKS AT {nextDef.killsRequired}K:</span>
                                  <span>{nextDef.bonusDesc}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-[rgba(188,198,194,0.14)] pt-2.5">
                            <span className="font-mono text-[10px] text-[#e4e1d6]/55">
                              {equipped ? 'Currently Equipped' : owned ? 'Owned in Armory' : `Unlock in Weapons tab for $${w.cost.toLocaleString()}`}
                            </span>
                            {owned ? (
                              <button
                                onClick={() => engine.equipWeapon(id)}
                                disabled={equipped}
                                className={`cursor-pointer border px-3 py-1 font-mono text-[10px] font-bold uppercase transition ${
                                  equipped
                                    ? 'cursor-default border-[#4c7c66]/50 bg-[#4c7c66]/15 text-[#b4d1c2]'
                                    : 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-[#a62626]'
                                }`}
                              >
                                {equipped ? 'EQUIPPED' : 'EQUIP'}
                              </button>
                            ) : (
                              <button
                                onClick={() => engine.setShopTab('weapons')}
                                className="cursor-pointer border border-[rgba(188,198,194,0.24)] bg-[#0a0e11] px-3 py-1 font-mono text-[10px] font-bold text-[#e4e1d6]/80 uppercase transition hover:border-[#9e2222] hover:text-[#e4e1d6]"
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
                  <div className="border border-[rgba(188,198,194,0.27)] bg-[#11171b] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-xs font-bold tracking-[0.14em] text-[#c95656] uppercase">
                          SEQUENTIAL ARMOR PROGRESSION — UNLOCK TIER BY TIER
                        </div>
                        <p className="mt-0.5 text-xs text-[#e4e1d6]/65">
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
                              className={`flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] font-bold ${
                                equipped
                                  ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                                  : owned
                                    ? 'border-[#e4e1d6]/40 bg-[#0a0e11] text-[#e4e1d6]'
                                    : reqMet
                                      ? 'border-[#9e2222] bg-[#9e2222]/15 text-[#e4e1d6]'
                                      : 'border-[rgba(188,198,194,0.14)] bg-[#0a0e11] text-[#e4e1d6]/40'
                              }`}
                            >
                              {owned ? (
                                <Check className="h-3.5 w-3.5 text-[#89bba3]" />
                              ) : reqMet ? (
                                <Shield className="h-3.5 w-3.5 text-[#c95656]" />
                              ) : (
                                <Lock className="h-3 w-3" />
                              )}
                              <span>
                                {a.tierNum === 0 ? 'T0 RECON' : `TIER ${a.tierNum}`}
                              </span>
                            </div>
                            {idx < ARMOR_ORDER.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-[#e4e1d6]/30" />}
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
                          className={`flex flex-col justify-between border p-4 transition ${
                            equipped
                              ? 'border-[#4c7c66] bg-[#11171b]'
                              : owned
                                ? 'border-[rgba(188,198,194,0.24)] bg-[#11171b]'
                                : reqMet
                                  ? 'border-[#9e2222]/65 bg-[#11171b]'
                                  : 'border-[rgba(188,198,194,0.14)] bg-[#0a0e11] opacity-70'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                      owned
                                        ? 'border-[#4c7c66]/50 bg-[#4c7c66]/15 text-[#b4d1c2]'
                                        : reqMet
                                          ? 'border-[#9e2222]/60 bg-[#9e2222]/15 text-[#e4e1d6]'
                                          : 'border-[rgba(188,198,194,0.16)] bg-[#0a0e11] text-[#e4e1d6]/45'
                                    }`}
                                  >
                                    TIER {a.tierNum}
                                  </span>
                                  <span className="font-display text-base tracking-wide text-[#e4e1d6]">{a.name}</span>
                                </div>
                                <p className="mt-1 text-xs text-[#e4e1d6]/65">{a.desc}</p>
                              </div>

                              <span
                                className={`shrink-0 border px-2 py-0.5 font-mono text-[9px] font-bold tracking-[0.08em] uppercase ${
                                  equipped
                                    ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                                    : owned
                                      ? 'border-[rgba(188,198,194,0.25)] bg-[#0a0e11] text-[#e4e1d6]/85'
                                      : reqMet
                                        ? 'border-[#9e2222] bg-[#9e2222]/15 text-[#e4e1d6]'
                                        : 'border-[rgba(188,198,194,0.14)] bg-[#0a0e11] text-[#e4e1d6]/45'
                                }`}
                              >
                                {equipped ? 'EQUIPPED' : owned ? 'OWNED' : reqMet ? 'NEXT UNLOCK' : 'LOCKED'}
                              </span>
                            </div>

                            {/* Stat Comparison Grid */}
                            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                              <div className="border border-[rgba(188,198,194,0.16)] bg-[#0a0e11] py-1.5">
                                <div className="font-mono text-[9px] font-bold text-[#e4e1d6]/50">MAX HP</div>
                                <div className="font-mono text-xs font-black tabular-nums text-[#b4d1c2]">{a.maxHp}</div>
                              </div>
                              <div className="border border-[rgba(188,198,194,0.16)] bg-[#0a0e11] py-1.5">
                                <div className="font-mono text-[9px] font-bold text-[#e4e1d6]/50">ARMOR DR</div>
                                <div className="font-mono text-xs font-black tabular-nums text-[#c95656]">
                                  {Math.round(a.dmgReduction * 100)}%
                                </div>
                              </div>
                              <div className="border border-[rgba(188,198,194,0.16)] bg-[#0a0e11] py-1.5">
                                <div className="font-mono text-[9px] font-bold text-[#e4e1d6]/50">SPEED</div>
                                <div className="font-mono text-xs font-black tabular-nums text-[#e4e1d6]">
                                  {Math.round(a.speedMult * 100)}%
                                </div>
                              </div>
                              <div className="border border-[rgba(188,198,194,0.16)] bg-[#0a0e11] py-1.5">
                                <div className="font-mono text-[9px] font-bold text-[#e4e1d6]/50">STAMINA</div>
                                <div className="font-mono text-xs font-black tabular-nums text-[#e4e1d6]/85">
                                  {Math.round(a.staminaDrainMult * 100)}%
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3">
                            {!owned && !reqMet && (
                              <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#c95656]">
                                <Lock className="h-3.5 w-3.5 shrink-0" />
                                <span>Requires {prevTierName} first</span>
                              </div>
                            )}
                            <button
                              disabled={equipped || (!owned && !reqMet)}
                              onClick={() => engine.buyOrEquipArmor(id)}
                              className={`flex w-full items-center justify-center gap-1.5 border py-2.5 font-mono text-xs font-bold tracking-[0.08em] uppercase transition ${
                                equipped
                                  ? 'cursor-default border-[#4c7c66]/55 bg-[#4c7c66]/15 text-[#b4d1c2]'
                                  : owned
                                    ? 'cursor-pointer border-[#e4e1d6]/55 bg-[#0a0e11] text-[#e4e1d6] hover:bg-[#e4e1d6] hover:text-[#0a0e11]'
                                    : !reqMet
                                      ? 'cursor-not-allowed border-[rgba(188,198,194,0.14)] bg-[#0a0e11] text-[#e4e1d6]/40'
                                      : canAfford
                                        ? 'cursor-pointer border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-[#a62626]'
                                        : 'cursor-pointer border-[#9e2222]/45 bg-[#0a0e11] text-[#c95656] hover:bg-[#182026]'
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
                                  <span>LOCKED · UNLOCK TIER {a.tierNum - 1} FIRST (${a.cost.toLocaleString()})</span>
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
                      <div key={id} className="flex flex-col justify-between border border-[rgba(188,198,194,0.22)] bg-[#11171b] p-4">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-display text-base tracking-wide text-[#e4e1d6]">{p.name}</span>
                            <span className="border border-[#4c7c66]/50 bg-[#4c7c66]/15 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[#b4d1c2]">
                              LV {lv}/{p.maxLv}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#e4e1d6]/65">{p.desc}</p>
                          <div className="mt-3 flex gap-1">
                            {Array.from({ length: p.maxLv }).map((_, i) => (
                              <div
                                key={i}
                                className={`h-2 flex-1 ${i < lv ? 'bg-[#4c7c66]' : 'bg-[#1d262d]'}`}
                              />
                            ))}
                          </div>
                        </div>
                        <button
                          disabled={maxed}
                          onClick={() => engine.upgradeBioPerk(id)}
                          className={`mt-3 w-full border py-2 font-mono text-xs font-bold tracking-[0.08em] uppercase transition ${
                            maxed
                              ? 'cursor-default border-[#4c7c66]/50 bg-[#4c7c66]/15 text-[#b4d1c2]'
                              : canAfford
                                ? 'cursor-pointer border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-[#a62626]'
                                : 'cursor-pointer border-[rgba(188,198,194,0.25)] bg-[#0a0e11] text-[#c95656]'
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
                    const cd = getAbilityCooldown(id, hud.flightCooldownLv);
                    const cdLv = id === 'flight' ? hud.flightCooldownLv : 0;
                    const cdCost = getFlightCooldownUpgradeCost(cdLv);
                    const canAffordBuy = hud.credits >= ab.cost;
                    const canAffordUpg = hud.credits >= upgCost;
                    const canAffordCdUpg = hud.credits >= cdCost;
                    return (
                      <div
                        key={id}
                        className={`border p-4 ${
                          equipped ? 'border-[#4c7c66] bg-[#11171b]' : 'border-[rgba(188,198,194,0.22)] bg-[#11171b]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-base tracking-wide text-[#e4e1d6]">{ab.name}</div>
                            <p className="mt-1 text-xs text-[#e4e1d6]/65">{ab.desc}</p>
                            <div className="mt-2 flex gap-3 font-mono text-[11px] font-bold text-[#e4e1d6]/70">
                              <span>DURATION: <strong className="text-[#b4d1c2]">{dur.toFixed(1)}s</strong></span>
                              <span>
                                COOLDOWN:{' '}
                                <strong className={id === 'flight' && cdLv > 0 ? 'text-[#b4d1c2]' : 'text-[#e4e1d6]'}>
                                  {cd}s
                                </strong>
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => engine.buyOrEquipAbility(id)}
                            className={`shrink-0 cursor-pointer border px-3.5 py-2 font-mono text-xs font-bold tracking-[0.08em] uppercase transition ${
                              equipped
                                ? 'border-[#4c7c66] bg-[#365b4a] text-[#f2efe4]'
                                : owned
                                  ? 'border-[#e4e1d6]/55 bg-[#0a0e11] text-[#e4e1d6] hover:bg-[#e4e1d6] hover:text-[#0a0e11]'
                                  : canAffordBuy
                                    ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-[#a62626]'
                                    : 'border-[rgba(188,198,194,0.25)] bg-[#0a0e11] text-[#c95656]'
                            }`}
                          >
                            {equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `$${ab.cost.toLocaleString()}`}
                          </button>
                        </div>
                        {owned && (
                          <div className="mt-3 space-y-2.5 border-t border-[rgba(188,198,194,0.14)] pt-2.5">
                            <div>
                              <div className="mb-2 flex gap-1">
                                {[0, 1, 2, 3, 4].map((pip) => (
                                  <div key={pip} className={`h-1.5 flex-1 ${pip < lv ? 'bg-[#9e2222]' : 'bg-[#1d262d]'}`} />
                                ))}
                              </div>
                              <button
                                disabled={lv >= 5}
                                onClick={() => engine.upgradeAbility(id)}
                                className={`w-full border py-1.5 font-mono text-[11px] font-bold tracking-[0.08em] uppercase transition ${
                                  lv >= 5
                                    ? 'cursor-default border-[#4c7c66]/50 bg-[#4c7c66]/15 text-[#b4d1c2]'
                                    : canAffordUpg
                                      ? 'cursor-pointer border-[rgba(188,198,194,0.32)] bg-[#0a0e11] text-[#e4e1d6] hover:border-[#9e2222] hover:bg-[#9e2222]/15'
                                      : 'cursor-pointer border-[rgba(188,198,194,0.18)] bg-[#0a0e11] text-[#c95656]/80'
                                }`}
                              >
                                {lv >= 5
                                  ? 'DURATION MAXED (LV.5)'
                                  : `UPGRADE DURATION LV.${lv + 1}/5 — $${upgCost.toLocaleString()}`}
                              </button>
                            </div>
                            {id === 'flight' && (
                              <div>
                                <div className="mb-2 flex gap-1">
                                  {[0, 1, 2, 3, 4].map((pip) => (
                                    <div key={pip} className={`h-1.5 flex-1 ${pip < cdLv ? 'bg-[#818cf8]' : 'bg-[#1d262d]'}`} />
                                  ))}
                                </div>
                                <button
                                  disabled={cdLv >= FLIGHT_COOLDOWN_MAX_LV}
                                  onClick={() => engine.upgradeFlightCooldown()}
                                  className={`w-full border py-1.5 font-mono text-[11px] font-bold tracking-[0.08em] uppercase transition ${
                                    cdLv >= FLIGHT_COOLDOWN_MAX_LV
                                      ? 'cursor-default border-[#4c7c66]/50 bg-[#4c7c66]/15 text-[#b4d1c2]'
                                      : canAffordCdUpg
                                        ? 'cursor-pointer border-[rgba(129,140,248,0.55)] bg-[#0a0e11] text-[#e4e1d6] hover:border-[#818cf8] hover:bg-[#818cf8]/15'
                                        : 'cursor-pointer border-[rgba(188,198,194,0.18)] bg-[#0a0e11] text-[#c95656]/80'
                                  }`}
                                >
                                  {cdLv >= FLIGHT_COOLDOWN_MAX_LV
                                    ? `COOLDOWN MAXED (${cd}s)`
                                    : `UPGRADE COOLDOWN LV.${cdLv + 1}/${FLIGHT_COOLDOWN_MAX_LV} (-${FLIGHT_COOLDOWN_REDUCTION_PER_LV}s) — $${cdCost.toLocaleString()}`}
                                </button>
                              </div>
                            )}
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
                  <div className="border border-[rgba(188,198,194,0.24)] bg-[#11171b] p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold tracking-[0.14em] text-[#c95656] uppercase">
                        SELECT WEAPON TO CUSTOMIZE ({WEAPON_ORDER.length} WEAPONS)
                      </span>
                      <span className="font-mono text-[11px] text-[#e4e1d6]/60">
                        ACTIVE FINISH:{' '}
                        <strong className="text-[#e4e1d6]">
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
                            className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1.5 font-mono text-[11px] font-bold transition ${
                              selected
                                ? 'border-[#9e2222] bg-[#9e2222]/20 text-[#e4e1d6]'
                                : owned
                                  ? 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/85 hover:border-[#9e2222]'
                                  : 'border-[rgba(188,198,194,0.14)] bg-[#0a0e11] text-[#e4e1d6]/40 hover:border-[rgba(188,198,194,0.25)]'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 border border-white/25"
                              style={{ backgroundImage: camoSwatchGradient(activeCamo) }}
                            />
                            <span>{w.shortName}</span>
                            {wid === hud.currentWeapon && (
                              <span className="border border-[#4c7c66]/50 bg-[#4c7c66]/15 px-1 font-mono text-[8px] font-bold text-[#b4d1c2]">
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
                        <span className="border border-[rgba(188,198,194,0.29)] bg-[#0a0e11]/92 px-2 py-0.5 font-mono text-[10px] font-bold text-[#e4e1d6]">
                          {WEAPONS[camoWeaponId].name}
                        </span>
                        <span
                          className={`border px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                            CAMO_RARITY_STYLE[CAMOS[previewCamoId].rarity]
                          }`}
                        >
                          {CAMOS[previewCamoId].rarity}
                        </span>
                      </div>
                      <div className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-[10px] text-[#e4e1d6]/55">
                        Drag to rotate 3D weapon
                      </div>
                      <div className="absolute bottom-2 right-2.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCamoPulseSeq((n) => n + 1)}
                          className="cursor-pointer border border-[#9e2222]/60 bg-[#0a0e11]/92 px-2.5 py-1 font-mono text-[9px] font-bold text-[#e4e1d6] transition hover:bg-[#8e1f1f] hover:text-[#f2efe4]"
                        >
                          PULSE FX
                        </button>
                        <button
                          type="button"
                          onClick={() => setCamoAutoSpin((v) => !v)}
                          className={`flex cursor-pointer items-center gap-1 border px-2.5 py-1 font-mono text-[9px] font-bold ${
                            camoAutoSpin
                              ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                              : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/92 text-[#e4e1d6]/60'
                          }`}
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{camoAutoSpin ? 'SPIN ON' : 'SPIN OFF'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Preview Details & Quick Actions */}
                    <div className="flex flex-col justify-between border border-[rgba(188,198,194,0.24)] bg-[#11171b] p-3.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-lg tracking-wide text-[#e4e1d6]">
                              {CAMOS[previewCamoId].name}
                            </div>
                            <p className="mt-1 text-xs text-[#e4e1d6]/65">{CAMOS[previewCamoId].desc}</p>
                          </div>
                          <div
                            className={`camo-shimmer h-10 w-10 shrink-0 border border-white/20 ${
                              CAMOS[previewCamoId].animated ? 'camo-flow' : ''
                            }`}
                            style={{ backgroundImage: camoSwatchGradient(CAMOS[previewCamoId]) }}
                          />
                        </div>

                        {CAMOS[previewCamoId].milestone && !hud.unlockedCamos[previewCamoId] && (
                          <div className="mt-2.5 border border-[#9e2222]/45 bg-[#0a0e11] px-2.5 py-2 text-[11px] font-semibold text-[#e4e1d6]/85">
                            <div>Free Unlock Milestone: {CAMOS[previewCamoId].milestone?.label} (or buy now)</div>
                            <div className="mt-1 font-mono text-[10px] text-[#c95656]">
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
                          className={`flex w-full cursor-pointer items-center justify-center gap-1.5 border py-2.5 font-mono text-xs font-bold tracking-[0.08em] uppercase transition ${
                            hud.weaponCamos[camoWeaponId] === previewCamoId
                              ? 'border-[#4c7c66]/60 bg-[#4c7c66]/15 text-[#b4d1c2]'
                              : hud.unlockedCamos[previewCamoId]
                                ? 'border-[#e4e1d6]/60 bg-[#0a0e11] text-[#e4e1d6] hover:bg-[#e4e1d6] hover:text-[#0a0e11]'
                                : CAMOS[previewCamoId].cost === 0
                                  ? 'border-[rgba(188,198,194,0.16)] bg-[#0a0e11] text-[#e4e1d6]/45'
                                  : hud.credits >= CAMOS[previewCamoId].cost
                                    ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-[#a62626]'
                                    : 'border-[#9e2222]/45 bg-[#0a0e11] text-[#c95656]'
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
                              UNLOCK &amp; APPLY — ${CAMOS[previewCamoId].cost.toLocaleString()}
                            </span>
                          )}
                        </button>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => engine.applyCamoToAllWeapons(previewCamoId)}
                            className="cursor-pointer border border-[rgba(188,198,194,0.25)] bg-[#0a0e11] px-2.5 py-2 font-mono text-[10px] font-bold text-[#e4e1d6] uppercase transition hover:border-[#9e2222] hover:bg-[#9e2222]/15"
                          >
                            APPLY TO ALL {WEAPON_ORDER.length}
                          </button>
                          <button
                            type="button"
                            disabled={!hud.ownedWeapons[camoWeaponId]}
                            onClick={() => engine.inspectWeaponFromShop(camoWeaponId)}
                            className={`flex items-center justify-center gap-1 border px-2.5 py-2 font-mono text-[10px] font-bold uppercase transition ${
                              hud.ownedWeapons[camoWeaponId]
                                ? 'cursor-pointer border-[rgba(188,198,194,0.25)] bg-[#0a0e11] text-[#e4e1d6] hover:border-[#9e2222] hover:bg-[#9e2222]/15'
                                : 'cursor-not-allowed border-[rgba(188,198,194,0.14)] bg-[#0a0e11] text-[#e4e1d6]/35'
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
                          className={`group flex cursor-pointer flex-col justify-between border p-3 transition ${
                            equippedOnSelected
                              ? 'border-[#4c7c66] bg-[#11171b]'
                              : previewing
                                ? 'border-[#9e2222] bg-[#11171b]'
                                : 'border-[rgba(188,198,194,0.17)] bg-[#0a0e11] hover:border-[#9e2222]/65'
                          }`}
                        >
                          <div>
                            <div
                              className={`camo-shimmer relative h-14 w-full overflow-hidden border border-white/15 ${
                                c.animated ? 'camo-flow' : ''
                              }`}
                              style={{ backgroundImage: camoSwatchGradient(c) }}
                            >
                              <div className="absolute left-2 top-1.5 flex items-center gap-1">
                                <span
                                  className={`border px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase shadow ${
                                    CAMO_RARITY_STYLE[c.rarity]
                                  }`}
                                >
                                  {c.rarity.replace('_', ' ')}
                                </span>
                                {c.animated && (
                                  <span className="border border-[#9e2222]/60 bg-[#0a0e11]/90 px-1.5 py-0.5 font-mono text-[8px] font-bold text-[#e4e1d6]">
                                    ANIMATED
                                  </span>
                                )}
                              </div>
                              {equippedOnSelected && (
                                <span className="absolute right-2 top-1.5 bg-[#365b4a] px-1.5 py-0.5 font-mono text-[8px] font-black text-[#f2efe4] shadow">
                                  ACTIVE
                                </span>
                              )}
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span className="font-display text-sm tracking-wide text-[#e4e1d6]">{c.name}</span>
                              {!unlocked && (
                                <span
                                  className={`font-mono text-[10px] font-bold tabular-nums ${
                                    c.cost === 0
                                      ? 'text-[#89bba3]'
                                      : canAfford
                                        ? 'text-[#e4e1d6]'
                                        : 'text-[#c95656]'
                                  }`}
                                >
                                  {c.cost === 0 ? 'FREE' : `$${c.cost.toLocaleString()}`}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#e4e1d6]/60">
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
                            className={`mt-2.5 w-full cursor-pointer border py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] uppercase transition ${
                              equippedOnSelected
                                ? 'border-[#4c7c66]/55 bg-[#4c7c66]/15 text-[#b4d1c2]'
                                : unlocked
                                  ? 'border-[#e4e1d6]/55 bg-[#0a0e11] text-[#e4e1d6] hover:bg-[#e4e1d6] hover:text-[#0a0e11]'
                                  : c.cost === 0
                                    ? 'border-[rgba(188,198,194,0.14)] bg-[#0a0e11] text-[#e4e1d6]/45'
                                    : canAfford
                                      ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-[#a62626]'
                                      : 'border-[#9e2222]/45 bg-[#0a0e11] text-[#c95656]'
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
                            : 'text-[#e4e1d6]/80';
                    return (
                      <div
                        key={id}
                        className={`flex items-center justify-between gap-3 border p-4 ${
                          equipped ? 'border-[#4c7c66] bg-[#11171b]' : 'border-[rgba(188,198,194,0.22)] bg-[#11171b]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[rgba(188,198,194,0.22)] bg-[#0a0e11]">
                            <Icon className={`h-5 w-5 ${iconColor}`} />
                          </div>
                          <div>
                            <div className="font-display text-base tracking-wide text-[#e4e1d6]">{m.name}</div>
                            <p className="mt-0.5 text-xs text-[#e4e1d6]/65">{m.desc}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => engine.buyOrEquipAmmoMod(id)}
                          className={`shrink-0 cursor-pointer border px-4 py-2 font-mono text-xs font-bold tracking-[0.08em] uppercase transition ${
                            equipped
                              ? 'border-[#4c7c66] bg-[#365b4a] text-[#f2efe4]'
                              : owned
                                ? 'border-[#e4e1d6]/55 bg-[#0a0e11] text-[#e4e1d6] hover:bg-[#e4e1d6] hover:text-[#0a0e11]'
                                : canAfford
                                  ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-[#a62626]'
                                  : 'border-[rgba(188,198,194,0.25)] bg-[#0a0e11] text-[#c95656]'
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
        <div className="dz-horror-corridor safe-pad fixed inset-0 z-30 flex items-center justify-center bg-[#0a0e11]/92 sm:p-4">
          <div
            style={menuCardStyle}
            className="flex max-h-[94dvh] w-full max-w-4xl flex-col border border-[rgba(188,198,194,0.30)] bg-[#0a0e11]/98 p-3.5 shadow-2xl sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(188,198,194,0.17)] pb-3">
              <div>
                <h2 className="dz-hero-shadow-sm font-display text-xl text-[#e4e1d6] sm:text-2xl">SPEC-OPS AI SQUAD MATE</h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#e4e1d6]/60">
                  <span>
                    CREDITS: <span className="font-bold tabular-nums text-[#e4e1d6]">${hud.credits.toLocaleString()}</span>
                    {hud.npc.unlocked &&
                      ` · HP ${hud.npc.hp}/${hud.npc.maxHp} · ARMOR ${hud.npc.armor}/${hud.npc.maxArmor}`}
                  </span>
                  <span
                    className={`border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.1em] uppercase ${
                      hud.coop.roomCode
                        ? 'border-[#4c7c66]/50 bg-[#4c7c66]/10 text-[#b4d1c2]'
                        : 'border-[rgba(188,198,194,0.29)] bg-[#11171b] text-[#c95656]'
                    }`}
                  >
                    {hud.coop.roomCode ? 'CO-OP LIVE — DOES NOT PAUSE' : 'PAUSED WHILE IN MENU'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hud.toast && (
                  <div className="border border-[#9e2222]/60 bg-[#9e2222]/15 px-3 py-1 font-mono text-xs font-bold text-[#e4e1d6]">
                    {hud.toast}
                  </div>
                )}
                <div className="hidden sm:block">
                  <MenuSizeStepper uiScale={uiScale} onUpdateUiScale={onUpdateUiScale} />
                </div>
                {hud.npc.unlocked && (
                  <button
                    onClick={() => engine.toggleNpcHold()}
                    className={`min-h-[42px] cursor-pointer border px-3 py-1.5 font-mono text-[11px] font-bold tracking-[0.08em] uppercase transition sm:min-h-0 ${
                      hud.npc.holdPosition
                        ? 'border-[#9e2222] bg-[#9e2222]/20 text-[#e4e1d6]'
                        : 'border-[rgba(188,198,194,0.27)] bg-[#11171b] text-[#e4e1d6] hover:border-[#9e2222]'
                    }`}
                  >
                    MODE: {hud.npc.holdPosition ? 'HOLD POSITION' : 'FOLLOW ME'}
                  </button>
                )}
                <button
                  onClick={() => engine.resumeGame()}
                  className="min-h-[44px] cursor-pointer border border-[#4c7c66] bg-[#365b4a] px-4 py-1.5 font-mono text-xs font-bold tracking-[0.1em] text-[#f2efe4] uppercase transition hover:bg-[#43705b] sm:min-h-0"
                >
                  CLOSE {hud.isMobile ? '' : '[N]'}
                </button>
              </div>
            </div>

            {!hud.npc.unlocked ? (
              <div className="py-10 text-center">
                <p className="mx-auto max-w-md text-sm text-[#e4e1d6]/75">
                  Deploy an autonomous Spec-Ops AI Squad Mate who fights alongside you with upgradeable weapons &amp; armor.
                </p>
                <button
                  onClick={() => engine.unlockNpc()}
                  className="mt-5 cursor-pointer border-2 border-[#9e2222] bg-[#8e1f1f] px-8 py-3 font-display text-base tracking-wide text-[#f2efe4] transition hover:bg-[#a62626]"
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
                        className="cursor-pointer border border-[rgba(188,198,194,0.22)] bg-[#11171b] p-2.5 text-left transition hover:border-[#9e2222] hover:bg-[#182026]"
                      >
                        <div className="font-mono text-[11px] font-bold text-[#e4e1d6]">{item.label}</div>
                        <div className="mt-0.5 font-mono text-xs font-black tabular-nums text-[#c95656]">${cost.toLocaleString()}</div>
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
                      <div
                        key={id}
                        className={`border p-3 ${
                          equipped ? 'border-[#4c7c66] bg-[#11171b]' : 'border-[rgba(188,198,194,0.19)] bg-[#11171b]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-display text-sm tracking-wide text-[#e4e1d6]">{w.name}</div>
                          <button
                            onClick={() => engine.npcBuyOrEquipWeapon(id)}
                            className={`cursor-pointer border px-3 py-1 font-mono text-[10px] font-bold tracking-[0.08em] uppercase transition ${
                              equipped
                                ? 'border-[#4c7c66] bg-[#365b4a] text-[#f2efe4]'
                                : owned
                                  ? 'border-[#e4e1d6]/55 bg-[#0a0e11] text-[#e4e1d6] hover:bg-[#e4e1d6] hover:text-[#0a0e11]'
                                  : 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] hover:bg-[#a62626]'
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
                                  className={`cursor-pointer border py-1 font-mono text-[10px] font-bold transition disabled:cursor-default ${
                                    lv >= 5
                                      ? 'border-[#4c7c66]/50 bg-[#4c7c66]/12 text-[#b4d1c2]'
                                      : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11] text-[#e4e1d6] hover:border-[#9e2222]'
                                  }`}
                                >
                                  <div>{st.toUpperCase()} {lv}/5</div>
                                  <div className={`text-[9px] tabular-nums ${lv >= 5 ? 'text-[#b4d1c2]' : 'text-[#c95656]'}`}>
                                    {lv >= 5 ? 'MAX' : `$${cost}`}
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
              </div>
            )}
          </div>
        </div>
      )}

      {/* GAME OVER SCREEN */}
      {hud.screen === 'gameover' && (
        <div className="dz-horror-corridor safe-pad fixed inset-0 z-30 flex items-center justify-center bg-[#0a0e11]/92 sm:p-4">
          <div
            style={menuCardStyle}
            className="custom-scroll max-h-[92dvh] w-full max-w-md overflow-y-auto border-2 border-[#9e2222]/75 bg-[#0a0e11] p-5 text-center shadow-2xl sm:p-6"
          >
            <div className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#c95656] uppercase">
              [ SQUAD ELIMINATED ]
            </div>
            <h2 className="dz-hero-shadow-sm mt-1 font-display text-3xl tracking-wider text-[#e4e1d6] sm:text-4xl">MISSION FAILED</h2>
            <p className="mt-1.5 font-mono text-xs text-[#e4e1d6]/65">
              {hud.coop.roomCode
                ? `All SWAT officers are down on Wave ${hud.wave}`
                : `Your sector fell on Wave ${hud.wave}`}
            </p>
            {hud.coop.roomCode && (
              <div className="mt-2 inline-flex items-center gap-2 border border-[rgba(188,198,194,0.32)] bg-[#11171b] px-3 py-0.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#c95656] uppercase">
                CO-OP ROOM {hud.coop.roomCode}
              </div>
            )}
            <div className="mt-3 flex items-center justify-center gap-2.5 border border-[#9e2222]/55 bg-[#11171b] px-3.5 py-2.5 text-left">
              <Trash2 className="h-4 w-4 shrink-0 text-[#c95656]" />
              <div>
                <div className="font-mono text-[11px] font-bold tracking-[0.12em] text-[#c95656] uppercase">
                  SAVE DELETED
                </div>
                <div className="text-[11px] leading-snug text-[#e4e1d6]/80">
                  {hud.coop.roomCode && !hud.coop.isHost
                    ? 'Squad defeated — Host run save erased because the mission was lost.'
                    : hud.missionFailSaveDeleted
                      ? 'You lost the mission — this run’s saved progress has been permanently deleted.'
                      : 'Mission lost — run progress erased with no save kept on defeat.'}
                </div>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-px border border-[rgba(188,198,194,0.20)] bg-[rgba(188,198,194,0.16)]">
              {[
                ['FINAL SCORE', hud.score.toLocaleString()],
                ['WAVE REACHED', hud.wave],
                ['SPECTERS KILLED', hud.kills],
                ['HEADSHOTS', hud.headshots],
              ].map(([label, val]) => (
                <div key={String(label)} className="bg-[#11171b] p-3">
                  <div className="font-mono text-[9px] font-bold tracking-[0.1em] text-[#e4e1d6]/55">{label}</div>
                  <div className="mt-0.5 font-mono text-lg font-black tabular-nums text-[#e4e1d6]">{val}</div>
                </div>
              ))}
            </div>
            {hud.coop.roomCode ? (
              <div className="mt-5 flex flex-col gap-2">
                {hud.coop.isHost ? (
                  <button
                    onClick={() => engine.returnCoopToLobby()}
                    className="w-full cursor-pointer border-2 border-[#9e2222] bg-[#8e1f1f] py-3 font-display text-base tracking-wide text-[#f2efe4] transition hover:bg-[#a62626]"
                  >
                    RETURN TO SWAT LOBBY
                  </button>
                ) : (
                  <div className="w-full border border-[rgba(188,198,194,0.22)] bg-[#11171b] py-3 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6]/65 uppercase">
                    WAITING FOR HOST TO RETURN TO LOBBY...
                  </div>
                )}
                <button
                  onClick={() => engine.leaveCoopRoom()}
                  className="w-full cursor-pointer border border-[rgba(188,198,194,0.32)] bg-[#11171b] py-2.5 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6] uppercase transition hover:border-[#9e2222] hover:bg-[#9e2222]/15"
                >
                  LEAVE CO-OP &amp; MAIN MENU
                </button>
              </div>
            ) : (
              <div className="mt-5 flex gap-2.5">
                <button
                  onClick={() => engine.startNewGame()}
                  className="flex-1 cursor-pointer border-2 border-[#9e2222] bg-[#8e1f1f] py-3 font-display text-base tracking-wide text-[#f2efe4] transition hover:bg-[#a62626]"
                >
                  PLAY AGAIN
                </button>
                <button
                  onClick={() => engine.returnToMenu()}
                  className="flex-1 cursor-pointer border border-[rgba(188,198,194,0.30)] bg-[#11171b] py-3 font-mono text-xs font-bold tracking-[0.1em] text-[#e4e1d6] uppercase transition hover:border-[#9e2222] hover:bg-[#9e2222]/15"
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
          className="safe-pad fixed inset-0 z-50 flex items-center justify-center bg-[#0a0e11]/92 sm:p-4"
          onClick={() => setSelectedSquadForCodeEntry(null)}
        >
          <div
            style={menuCardStyle}
            className="custom-scroll max-h-[92dvh] w-full max-w-sm overflow-y-auto border border-[rgba(188,198,194,0.32)] bg-[#0a0e11] p-4 shadow-2xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[rgba(188,198,194,0.16)] pb-3">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#c95656]" />
                <h3 className="font-mono text-xs font-bold tracking-[0.12em] text-[#e4e1d6] uppercase">
                  JOIN {selectedSquadForCodeEntry.hostName.toUpperCase()}&apos;S SQUAD
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSquadForCodeEntry(null)}
                className="flex h-10 w-10 cursor-pointer items-center justify-center border border-[rgba(188,198,194,0.22)] bg-[#11171b] text-[#e4e1d6]/70 transition hover:border-[#9e2222] hover:text-[#e4e1d6] sm:h-8 sm:w-8"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <p className="text-xs text-[#e4e1d6]/70">
                Squad matches are private to teammates. Enter the 5-character Room Code given by this squad&apos;s host to join.
              </p>

              <div className="border border-[rgba(188,198,194,0.25)] bg-[#11171b] p-2.5 font-mono text-[11px] font-semibold text-[#e4e1d6]/85">
                Only Admin can join squads without a room code. Teammates must enter the host&apos;s room code.
              </div>

              <div>
                <label className="mb-1.5 block font-mono text-[10px] font-bold tracking-[0.14em] text-[#c95656] uppercase" htmlFor="squad-dialog-code">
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
                  className="w-full border border-[rgba(188,198,194,0.29)] bg-[#11171b] px-3 py-2.5 text-center font-mono text-lg font-black tracking-[0.25em] text-[#e4e1d6] uppercase outline-none focus:border-[#9e2222]"
                />
                {promptCodeError && (
                  <p className="mt-1.5 font-mono text-[11px] font-semibold text-[#c95656]">{promptCodeError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedSquadForCodeEntry(null)}
                  className="cursor-pointer border border-[rgba(188,198,194,0.24)] bg-[#11171b] px-4 py-2 font-mono text-xs font-bold text-[#e4e1d6]/80 uppercase transition hover:border-[#9e2222] hover:text-[#e4e1d6]"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  disabled={promptedCode.trim().length < 4 || hud.coop.connecting}
                  onClick={handleJoinSquadWithPromptedCode}
                  className="cursor-pointer border border-[#9e2222] bg-[#8e1f1f] px-5 py-2 font-mono text-xs font-bold tracking-[0.1em] text-[#f2efe4] uppercase transition hover:bg-[#a62626] disabled:cursor-not-allowed disabled:opacity-50"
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
          starter: { label: 'STARTER', cls: 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11] text-[#e4e1d6]/75' },
          tactical: { label: 'TACTICAL', cls: 'border-sky-500/60 bg-sky-500/15 text-sky-300' },
          veteran: { label: 'VETERAN', cls: 'border-amber-500/60 bg-amber-500/15 text-amber-300' },
          elite: { label: 'ELITE', cls: 'border-violet-400/65 bg-violet-500/15 text-violet-200' },
          legendary: { label: 'LEGENDARY', cls: 'border-amber-300/80 bg-amber-500/20 text-amber-200' },
          mythic: { label: 'MYTHIC', cls: 'border-fuchsia-400/80 bg-fuchsia-500/20 text-fuchsia-200' },
        };
        const greetingTitles = equippedDefs.map((d) => d.name.toUpperCase()).join(' · ');

        return (
          <div
            className="safe-pad pointer-events-auto fixed inset-0 z-[75] flex items-center justify-center bg-[#0a0e11]/94 sm:p-5"
            onClick={() => setTitlePickerOpen(false)}
          >
            <div
              className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden border border-[rgba(188,198,194,0.32)] bg-[#0a0e11] shadow-2xl"
              style={menuCardStyle}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(188,198,194,0.17)] bg-[#11171b] px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center border border-[#9e2222]/60 bg-[#0a0e11] text-[#c95656]">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg tracking-wider text-[#e4e1d6] sm:text-xl">
                      OPERATOR TITLES
                    </h2>
                    <p className="font-mono text-[10px] text-[#e4e1d6]/60">
                      Equip up to {MAX_EQUIPPED_TITLES} titles at once · Displayed beside your name everywhere
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="border border-[#4c7c66]/50 bg-[#4c7c66]/12 px-2.5 py-1 font-mono text-[10px] font-bold text-[#b4d1c2]">
                    {equippedTitleIds.length}/{MAX_EQUIPPED_TITLES} EQUIPPED
                  </span>
                  <span className="border border-[rgba(188,198,194,0.25)] bg-[#0a0e11] px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6]/85">
                    {unlockedTitleIds.length} / {PLAYER_TITLE_ORDER.length} UNLOCKED
                  </span>
                  <button
                    type="button"
                    onClick={() => setTitlePickerOpen(false)}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center border border-[rgba(188,198,194,0.24)] bg-[#0a0e11] text-[#e4e1d6]/75 transition hover:border-[#9e2222] hover:text-[#e4e1d6] sm:h-8 sm:w-8"
                    aria-label="Close Titles Modal"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Live Nameplate, Dual Slots & Welcome Preview */}
              <div className="space-y-2.5 border-b border-[rgba(188,198,194,0.16)] bg-[#0a0e11] px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-mono text-[9px] font-bold tracking-[0.18em] text-[#c95656] uppercase">
                      LIVE NAMEPLATE &amp; WELCOME PREVIEW
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-mono text-sm font-black tracking-wide ${
                          profileIsAdmin ? 'text-amber-200' : profileIsTest ? 'text-purple-200' : 'text-[#e4e1d6]'
                        }`}
                      >
                        {profile.displayName}
                      </span>
                      {profileIsAdmin && (
                        <>
                          <span className="text-xs text-[#e4e1d6]/40">·</span>
                          <AdminDevBadge size="xs" />
                        </>
                      )}
                      {profileIsTest && (
                        <>
                          <span className="text-xs text-[#e4e1d6]/40">·</span>
                          <TesterBadge size="xs" />
                        </>
                      )}
                      {equippedDefs.length > 0 ? (
                        <PlayerTitleBadges
                          titleIds={equippedTitleIds}
                          size="sm"
                          dotClassName="text-xs text-[#e4e1d6]/40"
                        />
                      ) : (
                        <span className="border border-[rgba(188,198,194,0.19)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[10px] text-[#e4e1d6]/55">
                          No Custom Titles
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#e4e1d6]/60">
                      Login greeting:{' '}
                      <span className="font-bold text-[#e4e1d6]">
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
                      className="inline-flex cursor-pointer items-center gap-1.5 border border-[rgba(188,198,194,0.27)] bg-[#11171b] px-3 py-1.5 font-mono text-[10px] font-bold text-[#e4e1d6]/80 uppercase transition hover:border-[#9e2222] hover:bg-[#9e2222]/15 hover:text-[#e4e1d6] disabled:cursor-not-allowed disabled:opacity-50"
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
                        className={`flex items-center justify-between gap-2 border px-2.5 py-1.5 ${
                          slotDef
                            ? 'border-[#4c7c66]/60 bg-[#4c7c66]/10'
                            : 'border-dashed border-[rgba(188,198,194,0.20)] bg-[#11171b]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 border border-[rgba(188,198,194,0.20)] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#e4e1d6]/75">
                            SLOT {slotIdx + 1}
                          </span>
                          {slotDef ? (
                            <PlayerTitleBadge titleId={slotDef.id} size="xs" />
                          ) : (
                            <span className="truncate font-mono text-[10px] text-[#e4e1d6]/45">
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
                            className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center border border-[rgba(188,198,194,0.24)] bg-[#0a0e11] text-[#e4e1d6]/70 transition hover:border-[#9e2222] hover:bg-[#9e2222]/20 hover:text-[#e4e1d6] disabled:cursor-not-allowed disabled:opacity-50"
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

              {/* Category Filter Bar */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[rgba(188,198,194,0.16)] bg-[#11171b] px-4 py-2 sm:px-5">
                {(
                  [
                    { id: 'all', label: 'ALL' },
                    { id: 'waves', label: 'WAVES · 1K' },
                    { id: 'kills', label: 'KILLS · 100K' },
                    { id: 'points', label: 'POINTS · 1B' },
                    { id: 'combat', label: 'COMBAT' },
                  ] as const
                ).map((tab) => {
                  const catIds =
                    tab.id === 'all'
                      ? PLAYER_TITLE_ORDER
                      : PLAYER_TITLE_ORDER.filter((tid) => PLAYER_TITLE_CATEGORY[tid] === tab.id);
                  const unlockedCount = catIds.filter((tid) => unlockedTitleIds.includes(tid)).length;
                  const active = titleCategoryFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setTitleCategoryFilter(tab.id);
                        if (titleListScrollRef.current) {
                          titleListScrollRef.current.scrollTop = 0;
                        }
                      }}
                      className={`cursor-pointer border px-2.5 py-1 font-mono text-[10px] font-bold tracking-[0.08em] uppercase ${
                        active
                          ? 'border-[#b83232] bg-[#9e2222] text-white'
                          : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11] text-[#e4e1d6]/75 hover:border-[#9e2222] hover:text-[#e4e1d6]'
                      }`}
                    >
                      {tab.label} ({unlockedCount}/{catIds.length})
                    </button>
                  );
                })}
              </div>

              {/* Titles Grid */}
              <div ref={titleListScrollRef} className="custom-scroll flex-1 overflow-y-auto p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {PLAYER_TITLE_ORDER.filter(
                    (id) => titleCategoryFilter === 'all' || PLAYER_TITLE_CATEGORY[id] === titleCategoryFilter
                  ).map((id) => {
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
                        className={`flex flex-col justify-between gap-2.5 border p-3 transition ${
                          equipped
                            ? 'border-[#4c7c66] bg-[#11171b]'
                            : unlocked
                              ? 'border-[rgba(188,198,194,0.24)] bg-[#11171b] hover:border-[#9e2222]'
                              : 'border-[rgba(188,198,194,0.14)] bg-[#0a0e11] opacity-75'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <PlayerTitleBadge titleId={id} size="sm" />
                            <span
                              className={`border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.1em] ${rMeta.cls}`}
                            >
                              {rMeta.label}
                            </span>
                          </div>

                          <div className="text-[11px] font-medium text-[#e4e1d6]/75">{def.unlockLabel}</div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between font-mono text-[10px]">
                              <span className={unlocked ? 'font-bold text-[#b4d1c2]' : 'text-[#e4e1d6]/55'}>
                                {progress.label}
                              </span>
                              <span className={unlocked ? 'font-black text-[#b4d1c2]' : 'text-[#e4e1d6]/55'}>
                                {progress.pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden bg-[#182026]">
                              <div
                                className="h-full transition-all duration-300"
                                style={{
                                  width: `${progress.pct}%`,
                                  backgroundColor: unlocked ? '#4c7c66' : def.accentHex,
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
                          {equipped ? (
                            <>
                              <span className="inline-flex items-center gap-1 border border-[#4c7c66]/65 bg-[#4c7c66]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#b4d1c2]">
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
                                className="inline-flex cursor-pointer items-center gap-1 border border-[rgba(188,198,194,0.24)] bg-[#0a0e11] px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6]/80 transition hover:border-[#9e2222] hover:bg-[#9e2222]/15 hover:text-[#e4e1d6] disabled:cursor-not-allowed disabled:opacity-50"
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
                                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#9e2222] bg-[#8e1f1f] px-3 py-1 font-mono text-[10px] font-bold text-[#f2efe4] uppercase transition hover:bg-[#a62626] disabled:cursor-not-allowed disabled:opacity-50"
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
                                  className="inline-flex cursor-pointer items-center gap-1 border border-[#9e2222]/70 bg-[#8e1f1f]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6] transition hover:bg-[#9e2222] hover:text-[#f2efe4] disabled:cursor-not-allowed disabled:opacity-50"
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
                                  className="inline-flex cursor-pointer items-center gap-1 border border-[#e4e1d6]/45 bg-[#0a0e11] px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6] transition hover:bg-[#e4e1d6] hover:text-[#0a0e11] disabled:cursor-not-allowed disabled:opacity-50"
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
                            <span className="inline-flex items-center gap-1 border border-[rgba(188,198,194,0.14)] bg-[#0a0e11] px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6]/40">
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
          className={`safe-pad fixed inset-0 z-[70] flex items-center justify-center sm:p-5 ${
            hud.screen === 'paused' ? 'bg-[#0a0e11]/78' : 'bg-[#0a0e11]/92'
          }`}
          onClick={() => setSettingsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
        >
          <div
            style={menuCardStyle}
            onClick={(e) => e.stopPropagation()}
            className="custom-scroll max-h-[92dvh] w-full max-w-2xl overflow-y-auto border border-[rgba(188,198,194,0.30)] bg-[#0a0e11]/98 p-4 text-left shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[rgba(188,198,194,0.17)] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Settings className="h-4 w-4 text-[#c95656]" />
                  <span className="font-mono text-[11px] font-bold tracking-[0.16em] text-[#c95656] uppercase">
                    {hud.screen === 'paused' ? 'Pause Settings' : 'Dead Zone 3D'}
                  </span>
                  <span className="text-xs text-[#e4e1d6]/30" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-xs text-[#e4e1d6]/60">Settings</span>
                </div>
                <h2
                  id="settings-modal-title"
                  className="mt-1.5 font-display text-xl tracking-wide text-[#e4e1d6] sm:text-2xl"
                >
                  Controls, Audio, Lights &amp; Display
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                aria-label="Close settings"
                className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-[rgba(188,198,194,0.24)] bg-[#11171b] text-[#e4e1d6]/75 transition hover:border-[#9e2222] hover:text-[#e4e1d6] sm:h-8 sm:w-8"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-3">
              {/* Audio & Volume Mixer Section */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-[0.18em] text-[#c95656] uppercase">
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Audio &amp; Volume Mixer</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => engine.resetAudioVolumes()}
                    className="cursor-pointer border border-[rgba(188,198,194,0.22)] bg-[#11171b] px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] text-[#e4e1d6]/75 uppercase transition hover:border-[#9e2222] hover:text-[#e4e1d6]"
                  >
                    Reset 100%
                  </button>
                </div>
                <div className="space-y-2.5 border border-[rgba(188,198,194,0.20)] bg-[#11171b] p-3">
                  <div className="flex flex-wrap items-center gap-2 border-b border-[rgba(188,198,194,0.14)] pb-2.5">
                    <button
                      type="button"
                      onClick={() => engine.setMusicEnabled(!hud.musicEnabled)}
                      className={`min-h-[40px] cursor-pointer border px-3.5 py-1.5 font-mono text-[11px] font-bold tracking-[0.08em] uppercase transition sm:min-h-0 ${
                        hud.musicEnabled
                          ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                          : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/55 hover:border-[#9e2222] hover:text-[#e4e1d6]'
                      }`}
                    >
                      MUSIC: {hud.musicEnabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.setSfxEnabled(!hud.sfxEnabled)}
                      className={`min-h-[40px] cursor-pointer border px-3.5 py-1.5 font-mono text-[11px] font-bold tracking-[0.08em] uppercase transition sm:min-h-0 ${
                        hud.sfxEnabled
                          ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                          : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/55 hover:border-[#9e2222] hover:text-[#e4e1d6]'
                      }`}
                    >
                      SFX: {hud.sfxEnabled ? 'ON' : 'OFF'}
                    </button>
                    <span className="font-mono text-[10px] text-[#e4e1d6]/55">
                      Tune down individual sound channels live
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {AUDIO_VOLUME_CATEGORIES.map((cat) => {
                      const val = hud.audioVolumes?.[cat.id] ?? DEFAULT_AUDIO_VOLUMES[cat.id];
                      const isMaster = cat.id === 'master';
                      return (
                        <label
                          key={cat.id}
                          className={`flex flex-col gap-1 border border-[rgba(188,198,194,0.14)] bg-[#0a0e11]/90 px-2.5 py-2 ${
                            isMaster ? 'sm:col-span-2 border-[#9e2222]/45' : ''
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-mono text-[10px] font-bold tracking-[0.08em] text-[#e4e1d6] uppercase">
                              {cat.label}
                            </span>
                            <span
                              className={`font-mono text-[11px] font-bold tabular-nums ${
                                val === 0 ? 'text-[#e4e1d6]/45' : isMaster ? 'text-[#dfd9c3]' : 'text-[#b4d1c2]'
                              }`}
                            >
                              {val}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={val}
                            aria-label={cat.label}
                            onChange={(e) => engine.setAudioVolume(cat.id, Number(e.target.value))}
                            className="w-full cursor-pointer accent-[#9e2222]"
                          />
                          <span className="font-mono text-[9px] text-[#e4e1d6]/50">{cat.hint}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Controls & Keybinds Section */}
              <div className="border-t border-[rgba(188,198,194,0.16)] pt-3">
                <div className="mb-1.5 font-mono text-[10px] font-bold tracking-[0.18em] text-[#c95656] uppercase">
                  Controls &amp; Keybinds
                </div>

                {/* Device & Controls Mode Auto-Switch Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[rgba(188,198,194,0.20)] bg-[#11171b] px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    {hud.isMobile ? (
                      <Smartphone className="h-4 w-4 text-[#89bba3]" />
                    ) : (
                      <Monitor className="h-4 w-4 text-[#c95656]" />
                    )}
                    <div className="text-left">
                      <div className="font-mono text-[10px] font-bold tracking-[0.1em] text-[#e4e1d6] uppercase">
                        CONTROLS MODE
                      </div>
                      <div className="font-mono text-[10px] text-[#e4e1d6]/60">
                        Active:{' '}
                        <span className={hud.isMobile ? 'font-bold text-[#b4d1c2]' : 'font-bold text-[#e4e1d6]'}>
                          {hud.isMobile ? 'MOBILE TOUCH' : 'PC KEYBOARD & MOUSE'}
                        </span>
                        {hud.controlMode === 'auto' && (
                          <span className="ml-1 text-[#e4e1d6]/45">· Touch = Mobile, Mouse/Key = PC</span>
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
                        className={`min-h-[40px] cursor-pointer border px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] uppercase transition sm:min-h-0 sm:px-2.5 ${
                          hud.controlMode === mode
                            ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4]'
                            : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/75 hover:border-[#9e2222] hover:text-[#e4e1d6]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}

                    <button
                      type="button"
                      data-keep-mobile="true"
                      onClick={() => engine.setAimAssist(!hud.aimAssist)}
                      className={`min-h-[40px] cursor-pointer border px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] uppercase transition sm:min-h-0 sm:px-2.5 ${
                        hud.aimAssist
                          ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                          : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/55'
                      }`}
                    >
                      AIM ASSIST: {hud.aimAssist ? 'ON' : 'OFF'}
                    </button>

                    {hud.isMobile && (
                      <button
                        type="button"
                        data-keep-mobile="true"
                        onClick={() => engine.setAutoFire(!hud.autoFire)}
                        className={`min-h-[40px] cursor-pointer border px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] uppercase transition sm:min-h-0 sm:px-2.5 ${
                          hud.autoFire
                            ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                            : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/55'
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
                      className="flex min-h-[40px] cursor-pointer items-center gap-1 border border-[rgba(188,198,194,0.32)] bg-[#0a0e11] px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] text-[#e4e1d6] uppercase transition hover:border-[#9e2222] hover:bg-[#9e2222]/15 sm:min-h-0 sm:px-2.5"
                    >
                      <SlidersHorizontal className="h-3 w-3 text-[#c95656]" />
                      <span>CUSTOMIZE HUD</span>
                    </button>
                    <PWAInstallButton variant="compact" />
                  </div>
                </div>

                {/* Controls Summary (Adapts Automatically to Mobile or PC) */}
                {hud.isMobile ? (
                  <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 border border-[#4c7c66]/35 bg-[#11171b] p-3 text-xs text-[#e4e1d6]/75 sm:grid-cols-2 sm:p-3.5">
                    <div><span className="font-mono font-bold text-[#b4d1c2]">Free Left Stick</span> — Touch Anywhere on Left to Move &amp; Sprint</div>
                    <div><span className="font-mono font-bold text-[#b4d1c2]">Drag Screen</span> — Look &amp; Aim (Aim Assist {hud.aimAssist ? 'On' : 'Off'})</div>
                    <div><span className="font-mono font-bold text-[#b4d1c2]">Hold FIRE + Drag</span> — Shoot / Charge Railgun &amp; Track</div>
                    <div><span className="font-mono font-bold text-[#b4d1c2]">EMP / SKILL / C4 / TURRET</span> — Dedicated Tactical Buttons</div>
                    <div><span className="font-mono font-bold text-[#b4d1c2]">DOCS Button</span> — Instant Cover (2× Tap Blue Icon to Return)</div>
                    <div><span className="font-mono font-bold text-[#b4d1c2]">CUSTOMIZE HUD</span> — Move All Buttons, Prompts &amp; Touch Zone</div>
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 border border-[rgba(188,198,194,0.17)] bg-[#11171b] p-3 text-xs text-[#e4e1d6]/75 sm:grid-cols-2 sm:p-3.5">
                    <div><span className="font-mono font-bold text-[#c95656]">WASD / Shift / Space / T</span> — Move, Sprint, Jump / Flight Up &amp; Down</div>
                    <div><span className="font-mono font-bold text-[#c95656]">LMB or F / RMB or C</span> — Fire (Hold Railgun) / Aim (ADS)</div>
                    <div><span className="font-mono font-bold text-[#c95656]">1–9, 0 / Scroll</span> — Switch Equipped Hotbar Weapons</div>
                    <div><span className="font-mono font-bold text-[#c95656]">` (Backtick)</span> — Weapon Inventory (Equip, Unequip &amp; Reorder Hotkeys)</div>
                    <div><span className="font-mono font-bold text-[#c95656]">Q / X / Z / G / V / O</span> — Ability / EMP / Katana / Frag / C4 Mine / Barricade</div>
                    <div><span className="font-mono font-bold text-[#c95656]">R / B / N / Tab</span> — Reload / Armory / Squad / Tactical Map</div>
                    <div><span className="font-mono font-bold text-[#c95656]">E / U / Y / H</span> — Interact / Upgrade / Mystery Box / Revive</div>
                    <div><span className="font-mono font-bold text-[#c95656]">J / M / L / I</span> — Auto-Turret / Heal Bot / Flashlight / Inspect</div>
                    <div><span className="font-mono font-bold text-[#c95656]">/ / K (Hold 5s Auto) / P / 2×O</span> — Co-op Chat / Rush / Pause / Docs Cover</div>
                  </div>
                )}
              </div>

              {/* Lighting & Display Section */}
              <div className="border-t border-[rgba(188,198,194,0.16)] pt-3">
                <div className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#c95656] uppercase">
                  Display, Lighting &amp; Graphics
                </div>

                {/* Dynamic Map-Themed Day/Night Cycle Toggle */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-[rgba(188,198,194,0.20)] bg-[#11171b] px-3.5 py-2">
                  <div className="flex items-center gap-2">
                    <Sun className="h-4 w-4 text-[#c95656]" />
                    <div>
                      <div className="font-mono text-[10px] font-bold tracking-[0.1em] text-[#e4e1d6] uppercase">
                        DYNAMIC DAY / NIGHT LIGHTS
                      </div>
                      <div className="font-mono text-[10px] text-[#e4e1d6]/60">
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
                    className={`cursor-pointer border px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.1em] uppercase transition ${
                      hud.dynamicLights
                        ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                        : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/55 hover:border-[#9e2222] hover:text-[#e4e1d6]'
                    }`}
                  >
                    {hud.dynamicLights ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* Theme: Cartoon Light (KayKit) vs Realistic PC Max */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-[rgba(188,198,194,0.20)] bg-[#11171b] px-3.5 py-2">
                  <div>
                    <div className="font-mono text-[10px] font-bold tracking-[0.1em] text-[#e4e1d6] uppercase">
                      Theme — {hud.realisticActive ? 'Realistic active' : 'Cartoon Light active'}
                    </div>
                    <div className="font-mono text-[10px] text-[#e4e1d6]/60">
                      Cartoon: KayKit adventurer players, low-poly Tokyo, Chromebook smooth. Realistic: black tactical soldier players (male/female below), Poly Haven props/asphalt, bloom + wet reflections + shadows. Switch anytime, same co-op game. Credits: Polyfork Tokyo (CC BY 4.0), Kenney/KayKit/Quaternius/Mint/Poly Haven (CC0), RETROFLESHED Arsenal guns, AllWeatherJS (MIT), Three.js (MIT). Full credits in assets/tokyo/CREDITS.md.
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {(['auto', 'cartoon', 'realistic'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => engine.setThemeMode(mode)}
                        className={`cursor-pointer border px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.1em] uppercase transition ${
                          hud.themeMode === mode
                            ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                            : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/55 hover:border-[#9e2222] hover:text-[#e4e1d6]'
                        }`}
                      >
                        {mode === 'cartoon' ? 'Cartoon' : mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Realistic player gender */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-[rgba(188,198,194,0.20)] bg-[#11171b] px-3.5 py-2">
                  <div className="font-mono text-[10px] font-bold tracking-[0.1em] text-[#e4e1d6] uppercase">Black Tactical Soldier — {hud.playerGender}</div>
                  <div className="flex gap-1.5">
                    {(['male', 'female'] as const).map((g) => (
                      <button key={g} type="button" onClick={() => engine.setPlayerGender(g)}
                        className={`cursor-pointer border px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.1em] uppercase transition ${hud.playerGender === g ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]' : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/55'}`}>{g}</button>
                    ))}
                  </div>
                </div>
                {/* Graphics mode: Chromebook vs PC Max */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-[rgba(188,198,194,0.20)] bg-[#11171b] px-3.5 py-2">
                  <div>
                    <div className="font-mono text-[10px] font-bold tracking-[0.1em] text-[#e4e1d6] uppercase">
                      Graphics Mode — {hud.pcMaxActive ? 'PC Max active' : 'Chromebook mode'}
                    </div>
                    <div className="font-mono text-[10px] text-[#e4e1d6]/60">
                      PC Max: neon bloom, wet street reflections, dynamic soft shadows, denser props, more zombies, longer draw distance. Antialias applies after reload.
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {(['auto', 'chromebook', 'pcmax'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => engine.setGraphicsMode(mode)}
                        className={`cursor-pointer border px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.1em] uppercase transition ${
                          hud.graphicsMode === mode
                            ? 'border-[#4c7c66] bg-[#4c7c66]/15 text-[#b4d1c2]'
                            : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11] text-[#e4e1d6]/55 hover:border-[#9e2222] hover:text-[#e4e1d6]'
                        }`}
                      >
                        {mode === 'pcmax' ? 'PC Max' : mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* UI & Menu Size Customizer */}
                <UiSizePanel uiScale={uiScale} onUpdateUiScale={onUpdateUiScale} />

                {/* Lighting Quality Slider */}
                <div className="mt-2.5 flex items-center justify-between gap-3 border border-[rgba(188,198,194,0.20)] bg-[#11171b] px-3.5 py-2 sm:px-4">
                  <span className="font-mono text-[11px] font-bold text-[#e4e1d6]/85 sm:text-xs">LIGHTING &amp; SHADOW QUALITY</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={hud.lightQuality}
                    onChange={(e) => engine.setLightQuality(Number(e.target.value))}
                    className="w-32 accent-[#9e2222] sm:w-44"
                  />
                  <span className="w-10 text-right font-mono text-xs font-bold tabular-nums text-[#b4d1c2]">{hud.lightQuality}%</span>
                </div>
              </div>
            </div>

            <div className="mt-3.5 flex justify-end border-t border-[rgba(188,198,194,0.16)] pt-3">
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="cursor-pointer border border-[#9e2222] bg-[#8e1f1f] px-5 py-2 font-mono text-xs font-bold tracking-[0.12em] text-[#f2efe4] uppercase transition hover:bg-[#a62626]"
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
    </>
  );
};

export const Modals = React.memo(ModalsInner, (prev, next) => {
  // During active gameplay with no co-op pause overlay, Modals renders nothing; skip 4,900-line re-renders on every HUD tick.
  if (
    prev.hud.screen === 'playing' &&
    next.hud.screen === 'playing' &&
    !prev.hud.coop.pausedBy &&
    !next.hud.coop.pausedBy &&
    prev.customizingMobileHud === next.customizingMobileHud &&
    prev.engine === next.engine
  ) {
    return true;
  }
  return false;
});
