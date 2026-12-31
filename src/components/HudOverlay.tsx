import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Backpack,
  Bomb,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  Crosshair,
  Crown,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Flashlight,
  Hand,
  HeartPulse,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Minimize2,
  Move,
  Pause,
  Radio,
  RotateCcw,
  RotateCw,
  Search,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { CoopChat } from './CoopChat';
import {
  ABILITIES,
  AbilityId,
  AMMO_MODS,
  ARMOR_TIERS,
  cloneMobileLayout,
  DEFAULT_MOBILE_LAYOUT,
  getAbilityCooldown,
  getPresetMobileLayout,
  getWeaponMasteryProgress,
  getWeaponMasteryRank,
  HudSnapshot,
  isAdminDeveloper,
  isTesterPlayer,
  MAP_NAMES,
  MAP_PREP_DURATION_SEC,
  MOBILE_CONTROL_META,
  MobileControlId,
  MobileHudLayout,
  PORTRAIT_MOBILE_LAYOUT,
  RANDOM_EVENTS,
  resolveMobileSlotForOrientation,
  sanitizePlayerTitles,
  UiScaleSettings,
  WEAPON_MASTERY_RANKS,
  WEAPONS,
} from '../game/config';
import { getHotbarKeyLabel } from '../game/weaponInventory';
import { DeadZoneEngine } from '../game/engine';
import { AdminDevBadge } from './AdminDevBadge';
import { PlayerTitleBadges } from './PlayerTitleBadge';
import { TesterBadge } from './TesterBadge';

interface HudOverlayProps {
  hud: HudSnapshot;
  engine: DeadZoneEngine | null;
  mobileLayout: MobileHudLayout;
  uiScale: UiScaleSettings;
  customizingMobileHud: boolean;
  onUpdateMobileLayout: (next: MobileHudLayout) => void;
  onUpdateUiScale: (next: UiScaleSettings) => void;
  onOpenCustomizer: () => void;
  onCloseCustomizer: () => void;
  onBindRadar: (canvas: HTMLCanvasElement | null) => void;
  onBindDmgLayer: (el: HTMLDivElement | null) => void;
  onEquipWeapon: (id: HudSnapshot['currentWeapon']) => void;
  onRushWave: () => void;
  onOpenShop: () => void;
  onOpenInventory: () => void;
  onOpenNpc: () => void;
  onToggleFlashlight: () => void;
  onToggleDocsCover: () => void;
}

const ABILITY_SHORT_LABELS: Record<AbilityId, string> = {
  freeze: 'FREEZE',
  heal: 'HEAL',
  speed: 'SPEED',
  overdrive: 'OVERDRV',
  flight: 'FLIGHT',
};

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startDeg));
  const y1 = cy + r * Math.sin(rad(startDeg));
  const x2 = cx + r * Math.cos(rad(endDeg));
  const y2 = cy + r * Math.sin(rad(endDeg));
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

/* Circular SVG Radial Progress Ring for tactical cooldowns / EMP / Railgun charge */
const RadialRing: React.FC<{ progress: number; color: string; trackColor?: string; strokeWidth?: number }> = ({
  progress,
  color,
  trackColor = 'rgba(51,65,85,0.55)',
  strokeWidth = 3.5,
}) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const r = 26;
  const circ = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 60 60" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90">
      <circle cx="30" cy="30" r={r} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
      {clamped > 0.005 && (
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - clamped)}
        />
      )}
    </svg>
  );
};

/* ============================================================================
   MOBILE TACTICAL FPS HUD + INTERACTIVE DRAG & RESIZE CUSTOMIZER
   ============================================================================ */
interface MobileHudProps {
  hud: HudSnapshot;
  engine: DeadZoneEngine | null;
  layout: MobileHudLayout;
  uiScale: UiScaleSettings;
  customizing: boolean;
  onUpdateLayout: (next: MobileHudLayout) => void;
  onUpdateUiScale: (next: UiScaleSettings) => void;
  onOpenCustomizer: () => void;
  onCloseCustomizer: () => void;
  onBindRadar: (canvas: HTMLCanvasElement | null) => void;
  onRushWave: () => void;
  onOpenShop: () => void;
  onOpenInventory: () => void;
  onOpenNpc: () => void;
  onToggleFlashlight: () => void;
  onToggleDocsCover: () => void;
  bannerToneCls: string;
}

const MobileHudLayer: React.FC<MobileHudProps> = ({
  hud,
  engine,
  layout,
  uiScale,
  customizing,
  onUpdateLayout,
  onUpdateUiScale,
  onOpenCustomizer,
  onCloseCustomizer,
  onBindRadar,
  onRushWave,
  onOpenShop,
  onOpenInventory,
  onOpenNpc,
  onToggleFlashlight,
  onToggleDocsCover,
  bannerToneCls,
}) => {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickTouchIdRef = useRef<number | null>(null);
  const stickOriginRef = useRef<{ x: number; y: number } | null>(null);
  const stickMouseActiveRef = useRef(false);

  const lookTouchIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookMouseActiveRef = useRef(false);

  const fireTouchIdRef = useRef<number | null>(null);
  const fireLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fireMouseActiveRef = useRef(false);
  const flyTouchIdRef = useRef<number | null>(null);
  const flyMouseActiveRef = useRef(false);
  const lastTouchActionRef = useRef(0);

  // Customizer drag state
  const [selectedId, setSelectedId] = useState<MobileControlId>('fire');
  const [dockBottom, setDockBottom] = useState(false);
  const [dockHidden, setDockHidden] = useState(false);
  const draggingRef = useRef<{
    id: MobileControlId;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);
  const zoneResizingRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startW: number;
    startH: number;
  } | null>(null);

  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickAnchorPos, setStickAnchorPos] = useState<{ x: number; y: number } | null>(null);
  const [stickSprint, setStickSprint] = useState(false);
  const [fireHeld, setFireHeld] = useState(false);
  const [sprintHeld, setSprintHeld] = useState(false);
  const [flyHeldDir, setFlyHeldDir] = useState<-1 | 0 | 1>(0);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [mobileChatReadCount, setMobileChatReadCount] = useState(0);
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 800,
    vh: typeof window !== 'undefined' ? window.innerHeight : 600,
  }));

  useEffect(() => {
    const syncViewport = () => {
      setViewport({
        vw: window.innerWidth || 800,
        vh: window.innerHeight || 600,
      });
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, []);

  const isPortrait = viewport.vh > viewport.vw * 1.04;
  const isCompactPortrait = isPortrait && viewport.vw < 560;
  const isShortLandscape = !isPortrait && viewport.vh < 430;
  const viewportFitScale = isCompactPortrait
    ? Math.max(0.84, Math.min(1, viewport.vw / 415))
    : isShortLandscape
      ? Math.max(0.82, Math.min(1, viewport.vh / 440))
      : 1;

  useEffect(() => {
    if (mobileChatOpen || !hud.coop.roomCode) {
      setMobileChatReadCount(hud.coopChat.length);
    }
  }, [mobileChatOpen, hud.coopChat.length, hud.coop.roomCode]);

  const mobileChatUnread = Math.max(0, hud.coopChat.length - mobileChatReadCount);

  const handleTouchTap = (e: React.TouchEvent, action: () => void) => {
    if (customizing) return;
    e.stopPropagation();
    lastTouchActionRef.current = Date.now();
    action();
  };

  const handleClickTap = (action: () => void) => {
    if (customizing) return;
    if (Date.now() - lastTouchActionRef.current < 550) return;
    action();
  };

  useEffect(() => {
    if (!customizing) setDockHidden(false);
  }, [customizing]);

  useEffect(() => {
    if ((!hud.devFlight && !hud.abilityFlightActive) || customizing) {
      flyTouchIdRef.current = null;
      flyMouseActiveRef.current = false;
      setFlyHeldDir(0);
      engine?.devSetMobileFlyDir(0);
    }
  }, [hud.devFlight, hud.abilityFlightActive, customizing, engine]);

  useEffect(() => {
    return () => {
      engine?.setMobileMove(0, 0);
      engine?.setMobileFire(false);
      engine?.setMobileSprint(false);
      engine?.setMobileRevive(false);
      engine?.devSetMobileFlyDir(0);
    };
  }, [engine]);

  // Global mouse-up & blur safety net (for testing Mobile Mode on desktop / preventing stuck holds)
  useEffect(() => {
    if (customizing) return;
    const onWinMouseMove = (e: MouseEvent) => {
      if (stickMouseActiveRef.current) {
        updateStickFromClient(e.clientX, e.clientY);
      } else if (fireMouseActiveRef.current) {
        const dx = e.clientX - fireLastRef.current.x;
        const dy = e.clientY - fireLastRef.current.y;
        fireLastRef.current = { x: e.clientX, y: e.clientY };
        engine?.applyMobileLook(dx, dy);
      } else if (lookMouseActiveRef.current) {
        const dx = e.clientX - lookLastRef.current.x;
        const dy = e.clientY - lookLastRef.current.y;
        lookLastRef.current = { x: e.clientX, y: e.clientY };
        engine?.applyMobileLook(dx, dy);
      }
    };
    const onWinMouseUp = () => {
      if (stickMouseActiveRef.current) {
        stickMouseActiveRef.current = false;
        resetStick();
      }
      if (fireMouseActiveRef.current) {
        fireMouseActiveRef.current = false;
        setFireHeld(false);
        engine?.setMobileFire(false);
      }
      if (flyMouseActiveRef.current) {
        flyMouseActiveRef.current = false;
        setFlyHeldDir(0);
        engine?.devSetMobileFlyDir(0);
      }
      if (lookMouseActiveRef.current) {
        lookMouseActiveRef.current = false;
      }
    };
    const onWinBlur = () => {
      onWinMouseUp();
      setSprintHeld(false);
      engine?.setMobileSprint(false);
      if (flyTouchIdRef.current !== null) {
        flyTouchIdRef.current = null;
        setFlyHeldDir(0);
        engine?.devSetMobileFlyDir(0);
      }
    };
    window.addEventListener('mousemove', onWinMouseMove);
    window.addEventListener('mouseup', onWinMouseUp);
    window.addEventListener('blur', onWinBlur);
    return () => {
      window.removeEventListener('mousemove', onWinMouseMove);
      window.removeEventListener('mouseup', onWinMouseUp);
      window.removeEventListener('blur', onWinBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, customizing, layout.floatingJoystick, layout.globalScale, layout.controls.joystick.scale]);

  const STICK_MAX_R = 44;

  const getEffectiveStickScale = () => Math.max(0.5, layout.controls.joystick.scale * layout.globalScale);

  const clampFloatingOrigin = (clientX: number, clientY: number) => {
    const pad = Math.min(72, 46 * getEffectiveStickScale());
    const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 600;
    return {
      x: Math.max(pad, Math.min(vw - pad, clientX)),
      y: Math.max(pad, Math.min(vh - pad, clientY)),
    };
  };

  const updateStickFromClient = (clientX: number, clientY: number) => {
    let cx = 0;
    let cy = 0;
    let scaleFactor = getEffectiveStickScale();

    if (layout.floatingJoystick && stickOriginRef.current) {
      cx = stickOriginRef.current.x;
      cy = stickOriginRef.current.y;
    } else {
      const base = stickBaseRef.current;
      if (!base) return;
      const rect = base.getBoundingClientRect();
      scaleFactor = Math.max(0.5, rect.width / 128);
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
    }

    const maxR = STICK_MAX_R * scaleFactor;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    const nx = dx / maxR;
    const ny = -dy / maxR; // +ny = forward
    const mag = Math.hypot(nx, ny);
    setKnobPos({ x: dx / scaleFactor, y: dy / scaleFactor });
    setStickSprint(ny > 0.78 && mag > 0.82);
    engine?.setMobileMove(nx, ny);
  };

  const resetStick = () => {
    stickTouchIdRef.current = null;
    stickOriginRef.current = null;
    setStickAnchorPos(null);
    setKnobPos({ x: 0, y: 0 });
    setStickSprint(false);
    engine?.setMobileMove(0, 0);
  };

  // --- Full-Screen Look Pad Handlers ---
  const handleLookTouchStart = (e: React.TouchEvent) => {
    if (customizing || lookTouchIdRef.current !== null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (
        t.identifier === stickTouchIdRef.current ||
        t.identifier === fireTouchIdRef.current ||
        t.identifier === flyTouchIdRef.current
      ) {
        continue;
      }
      lookTouchIdRef.current = t.identifier;
      lookLastRef.current = { x: t.clientX, y: t.clientY };
      break;
    }
  };

  const handleLookTouchMove = (e: React.TouchEvent) => {
    if (customizing || lookTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchIdRef.current) {
        const dx = t.clientX - lookLastRef.current.x;
        const dy = t.clientY - lookLastRef.current.y;
        lookLastRef.current = { x: t.clientX, y: t.clientY };
        engine?.applyMobileLook(dx, dy);
        break;
      }
    }
  };

  const handleLookTouchEnd = (e: React.TouchEvent) => {
    if (lookTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchIdRef.current) {
        lookTouchIdRef.current = null;
        break;
      }
    }
  };

  // --- Free Floating Left-Side Touch Zone Handlers (z-15, strictly below all buttons at z-22) ---
  const handleZoneTouchStart = (e: React.TouchEvent) => {
    if (customizing || !layout.floatingJoystick) return;
    if (stickTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    e.stopPropagation();
    stickTouchIdRef.current = t.identifier;
    const origin = clampFloatingOrigin(t.clientX, t.clientY);
    stickOriginRef.current = origin;
    setStickAnchorPos(origin);
    setKnobPos({ x: 0, y: 0 });
    setStickSprint(false);
    engine?.setMobileMove(0, 0);
  };

  const handleZoneTouchMove = (e: React.TouchEvent) => {
    if (customizing || !layout.floatingJoystick || stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === stickTouchIdRef.current) {
        e.stopPropagation();
        updateStickFromClient(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleZoneTouchEnd = (e: React.TouchEvent) => {
    if (stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === stickTouchIdRef.current) {
        e.stopPropagation();
        resetStick();
        break;
      }
    }
  };

  // --- Fixed-Mode Virtual Left Joystick Handlers (used only when user switches to FIXED STICK) ---
  const handleStickTouchStart = (e: React.TouchEvent) => {
    if (customizing || layout.floatingJoystick) return;
    e.stopPropagation();
    if (stickTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    stickTouchIdRef.current = t.identifier;
    updateStickFromClient(t.clientX, t.clientY);
  };

  const handleStickTouchMove = (e: React.TouchEvent) => {
    if (customizing || layout.floatingJoystick) return;
    e.stopPropagation();
    if (stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === stickTouchIdRef.current) {
        updateStickFromClient(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleStickTouchEnd = (e: React.TouchEvent) => {
    if (customizing || layout.floatingJoystick) return;
    e.stopPropagation();
    if (stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === stickTouchIdRef.current) {
        resetStick();
        break;
      }
    }
  };

  // --- Customizer Touch-Zone Corner Resize Handlers ---
  const startZoneResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!customizing) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedId('joystick');
    zoneResizingRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startW: layout.joystickZoneWidth,
      startH: layout.joystickZoneHeight,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const moveZoneResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const rz = zoneResizingRef.current;
    if (!customizing || !rz || rz.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const dwPct = ((e.clientX - rz.startClientX) / vw) * 100;
    const dhPct = ((rz.startClientY - e.clientY) / vh) * 100;
    const next = cloneMobileLayout(layout);
    next.joystickZoneWidth = Math.max(20, Math.min(65, Math.round(rz.startW + dwPct)));
    next.joystickZoneHeight = Math.max(25, Math.min(95, Math.round(rz.startH + dhPct)));
    onUpdateLayout(next);
  };

  const endZoneResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const rz = zoneResizingRef.current;
    if (!rz || rz.pointerId !== e.pointerId) return;
    zoneResizingRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // --- Primary FIRE Trigger (Hold-to-Fire + Drag-to-Aim) ---
  const handleFireTouchStart = (e: React.TouchEvent) => {
    if (customizing) return;
    e.stopPropagation();
    if (fireTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    fireTouchIdRef.current = t.identifier;
    fireLastRef.current = { x: t.clientX, y: t.clientY };
    setFireHeld(true);
    engine?.setMobileFire(true);
  };

  const handleFireTouchMove = (e: React.TouchEvent) => {
    if (customizing) return;
    e.stopPropagation();
    if (fireTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === fireTouchIdRef.current) {
        const dx = t.clientX - fireLastRef.current.x;
        const dy = t.clientY - fireLastRef.current.y;
        fireLastRef.current = { x: t.clientX, y: t.clientY };
        engine?.applyMobileLook(dx, dy);
        break;
      }
    }
  };

  const handleFireTouchEnd = (e: React.TouchEvent) => {
    if (customizing) return;
    e.stopPropagation();
    if (fireTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === fireTouchIdRef.current) {
        fireTouchIdRef.current = null;
        setFireHeld(false);
        engine?.setMobileFire(false);
        break;
      }
    }
  };

  // --- Admin / Gifted Flight ASCEND & DESCEND Hold Controls ---
  const handleFlyTouchStart = (dir: -1 | 1, e: React.TouchEvent) => {
    if (customizing) return;
    e.stopPropagation();
    lastTouchActionRef.current = Date.now();
    const t = e.changedTouches[0];
    if (t) {
      flyTouchIdRef.current = t.identifier;
    }
    flyMouseActiveRef.current = false;
    setFlyHeldDir(dir);
    engine?.devSetMobileFlyDir(dir);
  };

  const handleFlyTouchEnd = (e: React.TouchEvent) => {
    if (customizing) return;
    e.stopPropagation();
    if (flyTouchIdRef.current === null) {
      setFlyHeldDir(0);
      engine?.devSetMobileFlyDir(0);
      return;
    }
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === flyTouchIdRef.current) {
        flyTouchIdRef.current = null;
        setFlyHeldDir(0);
        engine?.devSetMobileFlyDir(0);
        break;
      }
    }
  };

  const handleFlyMouseDown = (dir: -1 | 1, e: React.MouseEvent) => {
    if (customizing || e.button !== 0) return;
    if (Date.now() - lastTouchActionRef.current < 550) return;
    e.stopPropagation();
    flyMouseActiveRef.current = true;
    setFlyHeldDir(dir);
    engine?.devSetMobileFlyDir(dir);
  };

  // --- Customizer Pointer Drag Helpers ---
  const startDragSlot = (id: MobileControlId, e: React.PointerEvent<HTMLDivElement>) => {
    if (!customizing) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(id);
    const slot = resolveMobileSlotForOrientation(layout, id, isPortrait);
    draggingRef.current = {
      id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: slot.x,
      startY: slot.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
  };

  const moveDragSlot = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!customizing || !drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const dxPct = ((e.clientX - drag.startClientX) / vw) * 100;
    const dyPct = ((e.clientY - drag.startClientY) / vh) * 100;
    const nextX = Math.max(4, Math.min(96, Number((drag.startX + dxPct).toFixed(2))));
    const nextY = Math.max(5, Math.min(95, Number((drag.startY + dyPct).toFixed(2))));
    const next = cloneMobileLayout(layout);
    next.controls[drag.id] = { ...next.controls[drag.id], x: nextX, y: nextY };
    onUpdateLayout(next);
  };

  const endDragSlot = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    draggingRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const updateSelectedScale = (scale: number) => {
    const next = cloneMobileLayout(layout);
    next.controls[selectedId].scale = Math.max(0.6, Math.min(1.8, scale));
    onUpdateLayout(next);
  };

  const resetSelectedSlot = () => {
    const next = cloneMobileLayout(layout);
    const baseLayout = isPortrait ? PORTRAIT_MOBILE_LAYOUT : DEFAULT_MOBILE_LAYOUT;
    next.controls[selectedId] = { ...baseLayout.controls[selectedId] };
    if (selectedId === 'joystick') {
      next.floatingJoystick = baseLayout.floatingJoystick;
      next.joystickZoneWidth = baseLayout.joystickZoneWidth;
      next.joystickZoneHeight = baseLayout.joystickZoneHeight;
    }
    onUpdateLayout(next);
  };

  const renderSlot = (id: MobileControlId, content: React.ReactNode) => {
    const slot = resolveMobileSlotForOrientation(layout, id, isPortrait);
    const effectiveScale = slot.scale * layout.globalScale * viewportFitScale;
    const isSelected = customizing && selectedId === id;
    const isFloatingStickGameplay = id === 'joystick' && layout.floatingJoystick && !customizing;

    const leftVal = isFloatingStickGameplay && stickAnchorPos ? `${stickAnchorPos.x}px` : `${slot.x}%`;
    const topVal = isFloatingStickGameplay && stickAnchorPos ? `${stickAnchorPos.y}px` : `${slot.y}%`;
    const opacityVal = customizing
      ? 1
      : isFloatingStickGameplay
        ? stickAnchorPos
          ? layout.opacity
          : layout.opacity * 0.42
        : layout.opacity;
    const zVal = isSelected
      ? 45
      : customizing
        ? id === 'joystick'
          ? 34
          : 36
        : isFloatingStickGameplay
          ? 18
          : id === 'joystick'
            ? 18
            : id === 'flight'
              ? 26
              : id === 'interactPrompts'
                ? 25
                : 22;

    return (
      <div
        key={id}
        data-keep-mobile="true"
        onPointerDown={(e) => startDragSlot(id, e)}
        onPointerMove={moveDragSlot}
        onPointerUp={endDragSlot}
        onPointerCancel={endDragSlot}
        onTouchStart={(e) => {
          if (!customizing && id !== 'joystick') e.stopPropagation();
        }}
        onMouseDown={(e) => {
          if (!customizing && id !== 'joystick') e.stopPropagation();
        }}
        style={{
          left: leftVal,
          top: topVal,
          transform: `translate(-50%, -50%) scale(${effectiveScale.toFixed(3)})`,
          opacity: opacityVal,
          zIndex: zVal,
        }}
        className={`${
          isFloatingStickGameplay ? 'pointer-events-none' : 'pointer-events-auto'
        } fixed touch-none select-none ${customizing ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        {customizing && (
          <div
            className={`pointer-events-none absolute -inset-1.5 border-2 border-dashed transition ${
              isSelected
                ? 'border-[#9e2222] bg-[#9e2222]/14 shadow-[0_0_18px_rgba(158,34,34,0.45)]'
                : 'border-[rgba(188,198,194,0.30)] bg-[#0a0e11]/20'
            }`}
          />
        )}
        {isSelected && (
          <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap border border-[#9e2222] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#e4e1d6] shadow">
            {MOBILE_CONTROL_META[id].short} • {Math.round(slot.scale * 100)}%
          </div>
        )}
        <div className={customizing ? 'pointer-events-none' : ''}>{content}</div>
      </div>
    );
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const curWep = WEAPONS[hud.currentWeapon];
  const curMasteryKills = hud.stats.weaponKills?.[hud.currentWeapon] ?? 0;
  const curMasteryProg = getWeaponMasteryProgress(curMasteryKills);
  const curAmmo = hud.weaponAmmo[hud.currentWeapon] ?? 0;
  const curReserve = hud.weaponReserve[hud.currentWeapon] ?? 0;
  const curMagSize = Math.max(1, engine?.getWeaponStats(hud.currentWeapon).magSize ?? curWep.magSize);
  const lowAmmo = curAmmo === 0 || curAmmo / curMagSize <= 0.22;
  const outOfAmmo = curAmmo === 0 && curReserve === 0;
  const needsReload = curAmmo === 0 && curReserve > 0 && !hud.isReloading;
  const isLowHealth = !hud.localDowned && hud.hp > 0 && hud.hp < hud.maxHp * 0.35;
  const isOutOfStamina = !hud.localDowned && (hud.staminaExhausted || hud.stamina <= 2);
  const isLowStamina = !hud.localDowned && !isOutOfStamina && hud.stamina < 30;
  const ammoModCfg = AMMO_MODS[hud.ammoMod];
  const abilityCfg = hud.equippedAbility ? ABILITIES[hud.equippedAbility] : null;
  const empPct = Math.max(0, Math.min(1, hud.empCharge / Math.max(1, hud.empMax)));
  const empReady = hud.empCharge >= hud.empMax;

  let abilityRingProgress = 0;
  let abilityRingColor = '#9e2222';
  if (abilityCfg) {
    if (hud.abilityActiveTimer > 0) {
      const lv = hud.abilityUpgrades[abilityCfg.id] ?? 0;
      const totalDur = abilityCfg.baseDuration + lv * abilityCfg.durationPerLv;
      abilityRingProgress = hud.abilityActiveTimer / Math.max(0.1, totalDur);
      abilityRingColor = '#4c7c66';
    } else if (hud.abilityCooldownTimer > 0) {
      const totalCd = getAbilityCooldown(abilityCfg.id, hud.flightCooldownLv);
      abilityRingProgress = 1 - hud.abilityCooldownTimer / Math.max(1, totalCd);
      abilityRingColor = '#9e2222';
    } else {
      abilityRingProgress = 1;
      abilityRingColor = '#4c7c66';
    }
  }

  const meleeReady = hud.meleeCd <= 0;
  const meleeProgress = meleeReady ? 1 : Math.max(0, 1 - hud.meleeCd / 0.65);
  const selectedSlot = layout.controls[selectedId];

  return (
    <>
      {/* Full-Screen Touch Aim / Look Surface (disabled while customizing) */}
      {!customizing && (
        <div
          className="pointer-events-auto fixed inset-0 z-10 touch-none"
          onTouchStart={handleLookTouchStart}
          onTouchMove={handleLookTouchMove}
          onTouchEnd={handleLookTouchEnd}
          onTouchCancel={handleLookTouchEnd}
          onMouseDown={(e) => {
            if (e.button !== 0 || hud.controlMode === 'auto') return;
            lookMouseActiveRef.current = true;
            lookLastRef.current = { x: e.clientX, y: e.clientY };
          }}
        />
      )}

      {isPortrait && !customizing && hud.screen === 'playing' && (
        <button
          type="button"
          data-keep-mobile="true"
          aria-label="Rotate phone to landscape and enter fullscreen"
          onTouchStart={(e) => e.stopPropagation()}
          onClick={() => {
            const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
            void el.requestFullscreen?.().then(() => {
              const o = screen.orientation as ScreenOrientation & { lock?: (v: string) => Promise<void> };
              return o.lock?.('landscape');
            }).catch(() => { /* rotation still works manually */ });
          }}
          className="pointer-events-auto fixed left-1/2 top-[max(0.5rem,env(safe-area-inset-top))] z-[28] -translate-x-1/2 border border-amber-400/80 bg-[#0a0e11]/94 px-3 py-2 font-mono text-[10px] font-bold tracking-wider text-amber-200 shadow-xl active:scale-95"
        >
          ROTATE PHONE SIDEWAYS • TAP FOR FULLSCREEN
        </button>
      )}

      {/* FREE FLOATING LEFT-SIDE JOYSTICK TOUCH ZONE (z-15: sits ABOVE look pad at z-10, STRICTLY BELOW all buttons at z-22 so moved buttons on the left NEVER get blocked) */}
      {!customizing && layout.floatingJoystick && (
        <div
          data-keep-mobile="true"
          className="pointer-events-auto fixed bottom-0 left-0 z-[15] touch-none"
          style={{
            width: `${layout.joystickZoneWidth}%`,
            height: `${layout.joystickZoneHeight}%`,
          }}
          onTouchStart={handleZoneTouchStart}
          onTouchMove={handleZoneTouchMove}
          onTouchEnd={handleZoneTouchEnd}
          onTouchCancel={handleZoneTouchEnd}
          onMouseDown={(e) => {
            if (e.button !== 0 || hud.controlMode === 'auto') return;
            e.stopPropagation();
            stickMouseActiveRef.current = true;
            const origin = clampFloatingOrigin(e.clientX, e.clientY);
            stickOriginRef.current = origin;
            setStickAnchorPos(origin);
            setKnobPos({ x: 0, y: 0 });
            setStickSprint(false);
            engine?.setMobileMove(0, 0);
          }}
        />
      )}

      {/* Customizer Blueprint Grid Backdrop */}
      {customizing && (
        <div
          data-keep-mobile="true"
          className="pointer-events-auto fixed inset-0 z-30 bg-[#0a0e11]/80"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(158,34,34,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(158,34,34,0.14) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
      )}

      {/* Customizer Visual Editor for Free Left Joystick Touch Area (z-32, BELOW all draggable buttons at z-36 so buttons inside left zone remain 100% draggable) */}
      {customizing && layout.floatingJoystick && (
        <div
          data-keep-mobile="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            setSelectedId('joystick');
          }}
          style={{
            width: `${layout.joystickZoneWidth}%`,
            height: `${layout.joystickZoneHeight}%`,
          }}
          className={`pointer-events-auto fixed bottom-0 left-0 z-[32] border-r-2 border-t-2 border-dashed transition-colors ${
            selectedId === 'joystick'
              ? 'border-[#9e2222] bg-[#9e2222]/14 shadow-[inset_0_0_28px_rgba(158,34,34,0.20)]'
              : 'border-[#4c7c66]/70 bg-[#4c7c66]/10'
          }`}
        >
          <div className="pointer-events-none absolute left-2 top-2 border border-[#4c7c66]/60 bg-[#0a0e11]/95 px-2 py-0.5 font-mono text-[9px] font-bold tracking-wider text-[#b4d1c2] shadow">
            FREE MOVE TOUCH ZONE • {Math.round(layout.joystickZoneWidth)}% × {Math.round(layout.joystickZoneHeight)}%
          </div>
          <div className="pointer-events-none absolute bottom-2 left-2 bg-[#0a0e11]/85 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#e4e1d6]/75">
            Buttons placed here stay clickable on top
          </div>
          {/* Draggable Top-Right Corner Handle to Resize Touch Zone Directly */}
          <div
            data-keep-mobile="true"
            onPointerDown={startZoneResize}
            onPointerMove={moveZoneResize}
            onPointerUp={endZoneResize}
            onPointerCancel={endZoneResize}
            title="Drag corner to resize movement touch area"
            className="pointer-events-auto absolute -right-3 -top-3 z-[46] flex h-8 w-8 cursor-nesw-resize items-center justify-center border-2 border-[#e4e1d6] bg-[#8e1f1f] text-[#f2efe4] shadow-lg active:scale-95"
          >
            <Move className="h-4 w-4" />
          </div>
        </div>
      )}

      {/* TOP LEFT: Compact Bio-Radar + Squad Mate (ABOVE) + Player Vitality */}
      {hud.screen === 'playing' && !customizing && (
        <div
          className={`pointer-events-none fixed left-2 z-20 flex items-start gap-1.5 sm:gap-2 ${
            isCompactPortrait ? 'top-12' : 'top-2'
          }`}
          style={{
            paddingLeft: 'env(safe-area-inset-left)',
            paddingTop: 'env(safe-area-inset-top)',
            transform: `scale(${(uiScale.hudScale * (isShortLandscape ? 0.88 : 1)).toFixed(3)})`,
            transformOrigin: 'top left',
          }}
        >
          <div
            data-keep-mobile="true"
            className={`pointer-events-auto relative shrink-0 overflow-hidden border border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/92 p-0.5 shadow-[0_0_16px_rgba(158,34,34,0.16)] ${
              isCompactPortrait ? 'h-20 w-20' : isShortLandscape ? 'h-20 w-20' : 'h-24 w-24 sm:h-28 sm:w-28'
            }`}
            onTouchStart={(e) => {
              e.stopPropagation();
              handleTouchTap(e, () => engine?.toggleMinimapExpanded());
            }}
            onClick={(e) => {
              e.stopPropagation();
              handleClickTap(() => engine?.toggleMinimapExpanded());
            }}
          >
            <canvas ref={onBindRadar} width={160} height={160} className="h-full w-full" />
            <button
              type="button"
              data-keep-mobile="true"
              aria-label="Toggle minimap follow or full view"
              onTouchStart={(e) => {
                e.stopPropagation();
                handleTouchTap(e, () => engine?.toggleMinimapMode());
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleClickTap(() => engine?.toggleMinimapMode());
              }}
              className="absolute left-1 top-1 border border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/92 px-1 py-0.5 font-mono text-[7px] font-bold tracking-wider text-[#e4e1d6]"
            >
              {hud.minimapMode === 'full' ? 'ALL' : 'LOC'}
            </button>
            <span className="pointer-events-none absolute right-1 top-1 border border-[rgba(188,198,194,0.25)] bg-[#0a0e11]/90 p-0.5 text-[#c95656]">
              <Maximize2 className="h-2.5 w-2.5" />
            </span>
            {hud.zombieClusterStats.largestCluster >= 3 && (
              <span className="pointer-events-none absolute bottom-1 right-1 border border-[#9e2222] bg-[#0a0e11]/92 px-1 py-0.2 font-mono text-[7px] font-bold text-[#e4e1d6]">
                ×{hud.zombieClusterStats.largestCluster}
              </span>
            )}
            <span className="pointer-events-none absolute bottom-1 left-1 bg-[#0a0e11]/90 px-1 py-0.2 font-mono text-[7px] font-bold text-[#b4d1c2]">
              {hud.playerCoords.heading}
            </span>
          </div>

          <div className={`flex flex-col gap-1 ${isCompactPortrait ? 'w-32' : 'w-36 sm:w-44'}`}>
            {/* Co-op SWAT Squad Roster (Mobile) */}
            {hud.coop.roomCode && (
              <div className="border border-[rgba(188,198,194,0.30)] bg-[#0a0e11]/92 px-2 py-1 shadow">
                <div className="flex items-center justify-between text-[8px] font-bold">
                  <span className="font-mono tracking-wider text-[#c95656]">
                    SWAT • {hud.coop.roomCode}
                  </span>
                  <span className="font-mono tabular-nums text-[#e4e1d6]/75">{hud.coop.players.length}/4</span>
                </div>
                {hud.coop.players
                  .filter((p) => p.id !== hud.coop.selfId)
                  .map((p) => {
                    const pPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
                    const pAdmin = isAdminDeveloper(p.name);
                    const pTester = !pAdmin && isTesterPlayer(p.name);
                    return (
                      <div key={p.id} className="mt-1">
                        <div className="flex items-center justify-between gap-1 text-[8px] font-bold">
                          <span className="flex min-w-0 items-center gap-1 truncate text-[#e4e1d6]">
                            <span
                              className="inline-block h-1.5 w-1.5 shrink-0"
                              style={{ backgroundColor: `#${p.badgeColor.toString(16).padStart(6, '0')}` }}
                            />
                            <span
                              className={`truncate ${
                                pAdmin ? 'font-bold text-amber-200' : pTester ? 'font-bold text-purple-200' : ''
                              }`}
                            >
                              {p.name}
                            </span>
                            {pAdmin && (
                              <>
                                <span className="shrink-0 text-[#e4e1d6]/40">•</span>
                                <AdminDevBadge size="xs" />
                              </>
                            )}
                            {pTester && (
                              <>
                                <span className="shrink-0 text-[#e4e1d6]/40">•</span>
                                <TesterBadge size="xs" />
                              </>
                            )}
                            <PlayerTitleBadges
                              titleIds={p.titleIds}
                              legacyTitleId={p.titleId}
                              size="xs"
                              dotClassName="shrink-0 text-[#e4e1d6]/40"
                            />
                          </span>
                          <span className={p.downed ? 'text-[#c95656]' : p.alive ? 'text-[#b4d1c2]' : 'text-[#e4e1d6]/40'}>
                            {p.downed ? 'DOWN' : p.alive ? `${p.hp}` : 'KIA'}
                          </span>
                        </div>
                        <div className="mt-0.5 h-1 w-full overflow-hidden bg-[#182026]">
                          <div
                            className={`h-full ${p.downed ? 'bg-[#9e2222]' : 'bg-[#4c7c66]'}`}
                            style={{ width: `${pPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Squad Mate Compact Status DIRECTLY ABOVE Player Vitality */}
            {hud.npc.unlocked && (
              <div className="border border-[rgba(188,198,194,0.30)] bg-[#0a0e11]/92 px-2 py-1 shadow">
                <div className="flex items-center justify-between text-[9px] font-bold">
                  <span className="font-mono tracking-wider text-[#e4e1d6]">
                    SQUAD • {hud.npc.holdPosition ? 'HOLD' : 'FOLLOW'}
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      hud.npc.downed
                        ? 'text-[#c95656]'
                        : hud.npc.isReloading
                          ? 'text-amber-300'
                          : 'text-[#b4d1c2]'
                    }`}
                  >
                    {hud.npc.downed
                      ? 'DOWN'
                      : hud.npc.isReloading
                        ? 'RLD'
                        : `${hud.npc.magAmmo}/${hud.npc.magSize}`}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.npc.downed || hud.npc.hp / Math.max(1, hud.npc.maxHp) < 0.3 ? 'bg-[#9e2222]' : 'bg-[#4c7c66]'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, (hud.npc.hp / Math.max(1, hud.npc.maxHp)) * 100))}%` }}
                  />
                </div>
                <div className="mt-0.5 h-1 w-full overflow-hidden bg-[#182026]">
                  <div
                    className={`h-full ${hud.npc.isReloading ? 'bg-amber-400' : 'bg-[#e4e1d6]/75'}`}
                    style={{
                      width: hud.npc.isReloading
                        ? `${Math.round(hud.npc.reloadProgress * 100)}%`
                        : `${Math.max(0, Math.min(100, (hud.npc.armor / Math.max(1, hud.npc.maxArmor)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Player Vitality & Stamina */}
            <div
              className={`border bg-[#0a0e11]/92 px-2 py-1.5 shadow ${
                isLowHealth
                  ? 'warn-flash border-[#9e2222] shadow-[0_0_12px_rgba(158,34,34,0.50)]'
                  : isAdminDeveloper(hud.coop.selfName)
                    ? 'border-amber-400/80 shadow-[0_0_12px_rgba(250,204,21,0.22)]'
                    : isTesterPlayer(hud.coop.selfName)
                      ? 'border-purple-400/75 shadow-[0_0_12px_rgba(168,85,247,0.24)]'
                      : 'border-[rgba(188,198,194,0.30)]'
              }`}
            >
              {(isAdminDeveloper(hud.coop.selfName) ||
                isTesterPlayer(hud.coop.selfName) ||
                sanitizePlayerTitles(hud.equippedTitles, hud.equippedTitle).length > 0) && (
                <div
                  className={`mb-1 flex flex-wrap items-center gap-1 border-b pb-1 font-mono text-[9px] font-bold ${
                    isAdminDeveloper(hud.coop.selfName)
                      ? 'border-amber-400/30 text-amber-200'
                      : isTesterPlayer(hud.coop.selfName)
                        ? 'border-purple-400/30 text-purple-200'
                        : 'border-[rgba(188,198,194,0.20)] text-[#e4e1d6]'
                  }`}
                >
                  <span className="truncate">{hud.coop.selfName}</span>
                  {isAdminDeveloper(hud.coop.selfName) && (
                    <>
                      <span className="shrink-0 text-[#e4e1d6]/40">•</span>
                      <AdminDevBadge size="xs" />
                    </>
                  )}
                  {!isAdminDeveloper(hud.coop.selfName) && isTesterPlayer(hud.coop.selfName) && (
                    <>
                      <span className="shrink-0 text-[#e4e1d6]/40">•</span>
                      <TesterBadge size="xs" />
                    </>
                  )}
                  <PlayerTitleBadges
                    titleIds={hud.equippedTitles}
                    legacyTitleId={hud.equippedTitle}
                    size="xs"
                    dotClassName="shrink-0 text-[#e4e1d6]/40"
                  />
                </div>
              )}
              <div className="flex items-baseline justify-between">
                <span className={`font-mono text-[9px] font-bold tracking-wider ${isLowHealth ? 'text-[#c95656]' : 'text-[#b4d1c2]'}`}>
                  {hud.godMode ? 'INVINCIBLE' : isLowHealth ? 'LOW HP!' : 'HP'}
                </span>
                <span className={`font-mono text-xs font-bold tabular-nums ${isLowHealth ? 'text-[#c95656]' : 'text-[#e4e1d6]'}`}>
                  {hud.hp}
                  <span className="text-[9px] font-normal text-[#e4e1d6]/55">/{hud.maxHp}</span>
                </span>
              </div>
              <div className="mt-0.5 h-2 w-full overflow-hidden bg-[#182026]">
                <div
                  className={`h-full transition-all duration-100 ${hpPct < 35 ? 'bg-[#9e2222]' : 'bg-[#4c7c66]'}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between font-mono text-[8px] font-bold">
                <span
                  className={
                    isOutOfStamina
                      ? 'warn-flash text-[#c95656]'
                      : isLowStamina
                        ? 'warn-flash text-amber-300'
                        : 'text-[#e4e1d6]/55'
                  }
                >
                  {isOutOfStamina ? 'OUT OF STAMINA!' : isLowStamina ? 'LOW STAMINA!' : 'STAMINA'}
                </span>
                <span
                  className={`tabular-nums ${
                    isOutOfStamina ? 'text-[#c95656]' : isLowStamina ? 'text-amber-300' : 'text-[#e4e1d6]/85'
                  }`}
                >
                  {Math.round(hud.stamina)}%
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                <div
                  className={`h-full transition-all duration-100 ${
                    isOutOfStamina
                      ? 'warn-flash bg-[#9e2222]'
                      : isLowStamina
                        ? 'bg-amber-400'
                        : 'bg-[#e4e1d6]/80'
                  }`}
                  style={{ width: `${hud.stamina}%` }}
                />
              </div>
            </div>

            {/* Mobile Wave Objective */}
            {hud.bounty && (
              <div
                className={`border px-2 py-1 shadow ${
                  hud.bounty.completed
                    ? 'border-[#4c7c66] bg-[#0a0e11]/92'
                    : hud.bounty.failed
                      ? 'border-[#9e2222]/60 bg-[#0a0e11]/88 opacity-80'
                      : 'border-[rgba(188,198,194,0.35)] bg-[#0a0e11]/92'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-mono text-[8px] font-bold">
                  <span className="truncate tracking-wider text-[#c95656]">
                    {hud.coop.roomCode ? 'SQUAD OBJ' : `W${hud.wave} OBJ`}
                  </span>
                  <span className="shrink-0 tabular-nums text-amber-300">
                    +${hud.bounty.reward.toLocaleString()}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[9px] font-semibold text-[#e4e1d6]">{hud.bounty.title}</div>
                <div className="mt-1 h-1 w-full overflow-hidden bg-[#182026]">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hud.bounty.completed
                        ? 'bg-[#4c7c66]'
                        : hud.bounty.failed
                          ? 'bg-[#9e2222]'
                          : 'bg-amber-400'
                    }`}
                    style={{
                      width: `${
                        hud.bounty.completed
                          ? 100
                          : hud.bounty.failed
                            ? 100
                            : hud.bounty.timeLeftSec !== undefined && hud.bounty.timeLimitSec
                              ? Math.max(4, Math.min(100, (hud.bounty.timeLeftSec / hud.bounty.timeLimitSec) * 100))
                              : Math.max(4, Math.min(100, (hud.bounty.progress / Math.max(1, hud.bounty.target)) * 100))
                      }%`,
                    }}
                  />
                </div>
                <div className="mt-0.5 flex items-center justify-between font-mono text-[8px] font-bold">
                  <span
                    className={
                      hud.bounty.completed
                        ? 'text-[#b4d1c2]'
                        : hud.bounty.failed
                          ? 'text-[#c95656]'
                          : 'text-[#e4e1d6]/70'
                    }
                  >
                    {hud.bounty.completed
                      ? hud.bounty.winnerName
                        ? `WON: ${hud.bounty.winnerName}`
                        : 'COMPLETED'
                      : hud.bounty.failed
                        ? 'FAILED'
                        : hud.bounty.timeLeftSec !== undefined
                          ? `${Math.ceil(hud.bounty.timeLeftSec)}s LEFT`
                          : `${hud.bounty.progress}/${hud.bounty.target}`}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TOP CENTER: Compact Wave / Hostiles / Credits + Boss Bar + Banner */}
      {hud.screen === 'playing' && !customizing && (
        <div
          className="pointer-events-none fixed left-1/2 top-2 z-20 flex -translate-x-1/2 flex-col items-center gap-1"
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            transform: `scale(${uiScale.hudScale})`,
            transformOrigin: 'top center',
          }}
        >
          <div className="flex items-center gap-2 border border-[rgba(188,198,194,0.35)] bg-[#0a0e11]/92 px-2.5 py-1 shadow-lg sm:gap-3.5 sm:px-4">
            <div className="text-center">
              <div className="font-mono text-[7px] font-bold tracking-widest text-[#e4e1d6]/55 sm:text-[8px]">WAVE</div>
              <div className="font-display text-xs leading-tight text-[#b4d1c2] sm:text-sm">{hud.wave}</div>
            </div>
            <div className="h-4 w-px bg-[rgba(188,198,194,0.20)] sm:h-5" />
            <div className="text-center">
              <div className="font-mono text-[7px] font-bold tracking-widest text-[#e4e1d6]/55 sm:text-[8px]">LEFT</div>
              <div className="font-display text-xs leading-tight text-[#c95656] sm:text-sm">{hud.zombiesRemaining}</div>
            </div>
            <div className="h-4 w-px bg-[rgba(188,198,194,0.20)] sm:h-5" />
            <div className="text-center">
              <div className="font-mono text-[7px] font-bold tracking-widest text-[#e4e1d6]/55 sm:text-[8px]">CREDITS</div>
              <div className="font-display text-xs leading-tight text-amber-300 sm:text-sm">
                ${hud.credits.toLocaleString()}
              </div>
            </div>
            <div className="h-4 w-px bg-[rgba(188,198,194,0.20)] sm:h-5" />
            <div className="text-center">
              <div className="font-mono text-[7px] font-bold tracking-widest text-[#e4e1d6]/55 sm:text-[8px]">POINTS</div>
              <div className="font-display text-xs leading-tight text-[#e4e1d6] sm:text-sm">
                {hud.score.toLocaleString()}
              </div>
            </div>
            <div className="h-4 w-px bg-[rgba(188,198,194,0.20)] sm:h-5" />
            <div className="text-center">
              <div className="font-mono text-[7px] font-bold tracking-widest text-amber-300/70 sm:text-[8px]">TEAM</div>
              <div className="font-display text-xs leading-tight text-amber-300 sm:text-sm">{hud.teamPoints.toLocaleString()}</div>
            </div>
          </div>

          {(hud.rapidFireTimer > 0 || hud.instaKillTimer > 0 || hud.doubleCreditsTimer > 0) && (
            <div className="flex flex-wrap justify-center gap-1">
              {hud.rapidFireTimer > 0 && (
                <span className="border border-cyan-400/70 bg-[#0a0e11]/92 px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums text-cyan-300">
                  RAPID {hud.rapidFireTimer.toFixed(1)}s
                </span>
              )}
              {hud.instaKillTimer > 0 && (
                <span className="border border-[#9e2222] bg-[#0a0e11]/92 px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums text-[#c95656]">
                  INSTA {hud.instaKillTimer.toFixed(1)}s
                </span>
              )}
              {hud.doubleCreditsTimer > 0 && (
                <span className="border border-amber-400/70 bg-[#0a0e11]/92 px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums text-amber-300">
                  2X$ {hud.doubleCreditsTimer.toFixed(1)}s
                </span>
              )}
            </div>
          )}

          {hud.mapPrepTimer > 0 && (() => {
            const pct = Math.max(0, Math.min(100, (hud.mapPrepTimer / MAP_PREP_DURATION_SEC) * 100));
            const urgent = hud.mapPrepTimer <= 3;
            return (
              <div
                className={`pointer-events-auto w-[min(90vw,16.5rem)] border bg-[#0a0e11]/95 px-2.5 py-1.5 shadow-lg sm:w-72 ${
                  urgent
                    ? 'warn-flash border-[#9e2222] shadow-[0_0_18px_rgba(158,34,34,0.45)]'
                    : 'border-[#dfd9c3]/45 shadow-[0_0_16px_rgba(0,0,0,0.65)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[9px] font-bold">
                  <span className={`flex min-w-0 flex-1 items-center gap-1 ${urgent ? 'text-[#c95656]' : 'text-[#dfd9c3]'}`}>
                    <Timer className="h-3 w-3 shrink-0" />
                    <span className="truncate">SECTOR {hud.mapStage} PREP</span>
                  </span>
                  <span
                    className={`shrink-0 font-display text-sm tabular-nums ${
                      urgent ? 'text-[#c95656]' : 'text-[#e4e1d6]'
                    }`}
                  >
                    {hud.mapPrepTimer.toFixed(1)}s
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2 font-mono text-[8px] text-[#e4e1d6]/72">
                  <span className="truncate">Deploy turrets, mines &amp; Armory</span>
                  <button
                    type="button"
                    onTouchStart={(e) => handleTouchTap(e, () => engine?.triggerBatchRush())}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => handleClickTap(() => engine?.triggerBatchRush())}
                    className="min-h-[30px] shrink-0 cursor-pointer border border-[#dfd9c3]/50 bg-[#1a2227] px-2.5 py-1 font-bold text-[#dfd9c3] active:bg-[#dfd9c3] active:text-[#0a0e11]"
                  >
                    READY
                  </button>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden bg-[#182026]">
                  <div
                    className={`h-full transition-all duration-100 ${urgent ? 'bg-[#9e2222]' : 'bg-[#dfd9c3]/75'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {hud.randomEvent && hud.randomEvent.timer > 0 && (() => {
            const evtDef = RANDOM_EVENTS[hud.randomEvent.id];
            const pct = Math.max(0, Math.min(100, (hud.randomEvent.timer / Math.max(1, hud.randomEvent.duration)) * 100));
            const themeClass =
              evtDef.accentColor === 'cyan'
                ? 'border-cyan-400/80 bg-[#0a0e11]/94 text-cyan-200'
                : evtDef.accentColor === 'amber'
                  ? 'border-amber-400/80 bg-[#0a0e11]/94 text-amber-200'
                  : evtDef.accentColor === 'emerald'
                    ? 'border-[#4c7c66] bg-[#0a0e11]/94 text-[#b4d1c2]'
                    : 'border-fuchsia-400/80 bg-[#0a0e11]/94 text-fuchsia-200';
            const barClass =
              evtDef.accentColor === 'cyan'
                ? 'bg-cyan-400'
                : evtDef.accentColor === 'amber'
                  ? 'bg-amber-400'
                  : evtDef.accentColor === 'emerald'
                    ? 'bg-[#4c7c66]'
                    : 'bg-fuchsia-400';
            return (
              <div className={`w-52 border px-2.5 py-1 shadow-lg sm:w-64 ${themeClass}`}>
                <div className="flex items-center justify-between gap-1 font-mono text-[9px] font-bold">
                  <span className="flex items-center gap-1 truncate">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span className="truncate">EVENT: {evtDef.name}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">{hud.randomEvent.timer.toFixed(1)}s</span>
                </div>
                <div className="mt-0.5 h-1 w-full overflow-hidden bg-[#182026]">
                  <div className={`h-full transition-all duration-100 ${barClass}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })()}

          {(() => {
            const activeBosses =
              hud.bosses && hud.bosses.length > 0
                ? hud.bosses
                : hud.boss
                  ? [{ id: 0, ...hud.boss }]
                  : [];
            if (activeBosses.length === 0) return null;
            return (
              <div className="flex flex-col items-center gap-1">
                {activeBosses.map((b) => (
                  <div
                    key={b.id}
                    className="w-52 border border-[#9e2222] bg-[#0a0e11]/95 px-2.5 py-1 shadow-lg sm:w-64"
                  >
                    <div className="flex items-center justify-between font-mono text-[9px] font-bold text-[#e4e1d6]">
                      <span className="truncate text-[#c95656]">
                        {b.name} {b.enraged ? '• ENRAGED' : ''}
                      </span>
                      <span className="tabular-nums">{b.hp.toLocaleString()}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                      <div
                        className="h-full bg-[#9e2222] transition-all duration-100"
                        style={{ width: `${(b.hp / Math.max(1, b.maxHp)) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}

          {isLowHealth && (
            <div className="warn-flash border-2 border-[#9e2222] bg-[#0a0e11]/95 px-3 py-1 text-center shadow-[0_0_16px_rgba(158,34,34,0.50)]">
              <div className="font-mono text-[10px] font-bold tracking-wider text-[#e4e1d6]">
                LOW HEALTH ({hud.hp} HP) — BUY MEDKIT IN ARMORY
              </div>
            </div>
          )}

          {isOutOfStamina && (
            <div className="warn-flash border-2 border-orange-500 bg-[#0a0e11]/95 px-3 py-1 text-center shadow-[0_0_16px_rgba(249,115,22,0.45)]">
              <div className="font-mono text-[10px] font-bold tracking-wider text-orange-200">
                OUT OF STAMINA ({Math.round(hud.stamina)}%) — RECOVERING
              </div>
            </div>
          )}

          {isLowStamina && (
            <div className="warn-flash border border-amber-400 bg-[#0a0e11]/92 px-3 py-1 text-center">
              <div className="font-mono text-[10px] font-bold tracking-wider text-amber-200">
                LOW STAMINA ({Math.round(hud.stamina)}%)
              </div>
            </div>
          )}

          {outOfAmmo && (
            <div className="warn-flash border border-amber-400 bg-[#0a0e11]/94 px-3 py-1 text-center shadow-lg">
              <div className="font-mono text-[10px] font-bold tracking-wider text-amber-200">
                OUT OF AMMO ({curWep.shortName}) — SWITCH WEAPON OR ARMORY
              </div>
            </div>
          )}

          {hud.banner && (
            <div className={`border bg-[#0a0e11]/94 px-3 py-1 text-center shadow ${bannerToneCls}`}>
              <div className="font-display text-xs tracking-wider">{hud.banner.title}</div>
              <div className="font-mono text-[10px] text-[#e4e1d6]/75">{hud.banner.subtitle}</div>
            </div>
          )}

          {hud.toast && (
            <div className="border border-[rgba(188,198,194,0.32)] bg-[#0a0e11]/92 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#e4e1d6]">
              {hud.toast}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          ALL 17 CUSTOMIZABLE MOBILE CONTROLS (DRAG & RESIZE INDIVIDUALLY)
         ==================================================================== */}

      {/* 16. CUSTOMIZABLE CONTEXTUAL PROMPTS (Door / Revive / Mystery Box / Deploy / Railgun Charge) */}
      {(customizing ||
        (hud.screen === 'playing' &&
          ((hud.currentWeapon === 'railgun' && hud.railgunCharge > 0.01) ||
            Boolean(hud.deployPreview) ||
            hud.npc.nearDowned ||
            Boolean(hud.reviveTeammatePrompt) ||
            Boolean(hud.doorPrompt) ||
            Boolean(hud.healingTurretPrompt) ||
            Boolean(hud.trapPrompt) ||
            Boolean(hud.zipLinePrompt) ||
            Boolean(hud.mysteryPrompt)))) &&
        renderSlot(
          'interactPrompts',
          <div className="flex flex-col items-center gap-1.5" onTouchStart={(e) => e.stopPropagation()}>
            {customizing ? (
              <div className="flex flex-col items-center gap-1 border border-[#9e2222]/80 bg-[#0a0e11]/95 px-3 py-2 text-center shadow-xl">
                <div className="flex items-center gap-1.5">
                  <span className="bg-[#8e1f1f] px-2.5 py-1 font-mono text-[9px] font-bold text-[#f2efe4]">
                    OPEN DOOR
                  </span>
                  <span className="border border-[#4c7c66] bg-[#11171b] px-2 py-1 font-mono text-[9px] font-bold text-[#b4d1c2]">
                    UPGRADE
                  </span>
                </div>
                <div className="border border-[rgba(188,198,194,0.36)] bg-[#11171b] px-2.5 py-0.5 font-mono text-[9px] font-bold text-[#e4e1d6]">
                  HOLD TO REVIVE / MYSTERY BOX
                </div>
              </div>
            ) : (
              <>
                {hud.currentWeapon === 'railgun' && hud.railgunCharge > 0.01 && (
                  <div className="pointer-events-none w-44 border border-cyan-400/80 bg-[#0a0e11]/94 px-2.5 py-1">
                    <div className="flex justify-between font-mono text-[9px] font-bold text-cyan-300">
                      <span>ARC-9 CHARGE</span>
                      <span className="tabular-nums">{Math.round(hud.railgunCharge * 100)}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                      <div className="h-full bg-cyan-400" style={{ width: `${hud.railgunCharge * 100}%` }} />
                    </div>
                  </div>
                )}

                {hud.deployPreview && (
                  <div className="flex items-center gap-2 border border-[#9e2222] bg-[#0a0e11]/95 p-1.5 shadow-xl">
                    <button
                      type="button"
                      onTouchStart={(e) => handleTouchTap(e, () => engine?.mobilePlaceDeploy())}
                      onClick={() => handleClickTap(() => engine?.mobilePlaceDeploy())}
                      className="min-h-[44px] border border-[#4c7c66] bg-[#365b4a] px-3.5 font-mono text-[11px] font-bold text-[#f2efe4] active:scale-95"
                    >
                      PLACE {hud.deployPreview === 'mine' ? 'C4 MINE' : hud.deployPreview === 'barricade' ? 'BARRICADE' : 'TURRET'}
                    </button>
                    <button
                      type="button"
                      onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileCancelDeploy())}
                      onClick={() => handleClickTap(() => engine?.mobileCancelDeploy())}
                      className="min-h-[44px] border border-[#9e2222] bg-[#11171b] px-3 font-mono text-[11px] font-bold text-[#e4e1d6] active:scale-95"
                    >
                      CANCEL
                    </button>
                  </div>
                )}

                {hud.npc.nearDowned && (
                  <button
                    type="button"
                    onTouchStart={(e) => {
                      e.stopPropagation();
                      engine?.setMobileRevive(true);
                    }}
                    onTouchEnd={(e) => {
                      e.stopPropagation();
                      engine?.setMobileRevive(false);
                    }}
                    onTouchCancel={() => engine?.setMobileRevive(false)}
                    onMouseDown={() => engine?.setMobileRevive(true)}
                    onMouseUp={() => engine?.setMobileRevive(false)}
                    onMouseLeave={() => engine?.setMobileRevive(false)}
                    className="min-h-[46px] min-w-[210px] border-2 border-[#9e2222] bg-[#0a0e11]/95 px-4 py-1.5 text-center shadow-xl active:scale-95"
                  >
                    <div className="font-mono text-[11px] font-bold text-[#e4e1d6]">
                      HOLD TO REVIVE SQUAD ($5,000)
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden bg-[#182026]">
                      <div
                        className="h-full bg-[#4c7c66]"
                        style={{ width: `${Math.round(hud.npc.reviveProgress * 100)}%` }}
                      />
                    </div>
                  </button>
                )}

                {hud.reviveTeammatePrompt && (
                  <button
                    type="button"
                    onTouchStart={(e) => {
                      e.stopPropagation();
                      engine?.setMobileRevive(true);
                    }}
                    onTouchEnd={(e) => {
                      e.stopPropagation();
                      engine?.setMobileRevive(false);
                    }}
                    onTouchCancel={() => engine?.setMobileRevive(false)}
                    onMouseDown={() => engine?.setMobileRevive(true)}
                    onMouseUp={() => engine?.setMobileRevive(false)}
                    onMouseLeave={() => engine?.setMobileRevive(false)}
                    className="min-h-[46px] min-w-[210px] border-2 border-[#4c7c66] bg-[#0a0e11]/95 px-4 py-1.5 text-center shadow-xl active:scale-95"
                  >
                    <div className="font-mono text-[11px] font-bold text-[#b4d1c2]">
                      HOLD TO REVIVE {hud.reviveTeammatePrompt.name.toUpperCase()}
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden bg-[#182026]">
                      <div
                        className="h-full bg-[#4c7c66]"
                        style={{ width: `${Math.round(hud.reviveTeammatePrompt.progress * 100)}%` }}
                      />
                    </div>
                  </button>
                )}

                {hud.zipLinePrompt && (
                  <button
                    type="button"
                    onTouchStart={(e) => handleTouchTap(e, () => engine?.interactNearestZipLine())}
                    onClick={() => handleClickTap(() => engine?.interactNearestZipLine())}
                    className="min-h-[44px] border-2 border-amber-400/90 bg-[#0a0e11]/95 px-4 py-1.5 font-mono text-[11px] font-bold text-amber-200 shadow-xl active:scale-95"
                  >
                    {hud.zipLinePrompt.riding
                      ? `DROP OFF ZIP-LINE (${hud.zipLinePrompt.label.toUpperCase()})`
                      : `RIDE ZIP-LINE • ${hud.zipLinePrompt.label.toUpperCase()}`}
                  </button>
                )}

                {hud.trapPrompt && (
                  <button
                    type="button"
                    disabled={
                      hud.trapPrompt.activeTimer > 0 ||
                      hud.trapPrompt.cooldownTimer > 0 ||
                      hud.trapPrompt.globalCooldown > 0
                    }
                    onTouchStart={(e) => handleTouchTap(e, () => engine?.activateNearestTrap())}
                    onClick={() => handleClickTap(() => engine?.activateNearestTrap())}
                    className={`min-h-[44px] min-w-[215px] border-2 px-4 py-1.5 font-mono text-[11px] font-bold shadow-xl active:scale-95 disabled:opacity-85 ${
                      hud.trapPrompt.cooldownTimer > 0 || hud.trapPrompt.globalCooldown > 0
                        ? 'border-amber-400/80 bg-[#0a0e11]/95 text-amber-200'
                        : hud.trapPrompt.kind === 'flame'
                          ? 'border-[#9e2222] bg-[#11171b]/95 text-[#e4e1d6]'
                          : hud.trapPrompt.kind === 'cryo'
                            ? 'border-cyan-300/90 bg-[#0a0e11]/95 text-cyan-200'
                            : 'border-amber-300/90 bg-[#0a0e11]/95 text-amber-200'
                    }`}
                  >
                    <div>
                      {hud.trapPrompt.activeTimer > 0
                        ? `${hud.trapPrompt.name.toUpperCase()} ACTIVE (${Math.ceil(hud.trapPrompt.activeTimer)}s)`
                        : hud.trapPrompt.cooldownTimer > 0
                          ? `COOLDOWN • ${hud.trapPrompt.name.toUpperCase()} (${Math.ceil(hud.trapPrompt.cooldownTimer)}s)`
                          : hud.trapPrompt.globalCooldown > 0
                            ? `TRAP GRID COOLING (${Math.ceil(hud.trapPrompt.globalCooldown)}s)`
                            : `ACTIVATE ${hud.trapPrompt.name.toUpperCase()} (${hud.trapPrompt.cost > 0 ? `$${hud.trapPrompt.cost.toLocaleString()}` : 'FREE'})`}
                    </div>
                    {(hud.trapPrompt.activeTimer > 0 || hud.trapPrompt.cooldownTimer > 0) && (
                      <div className="mt-1 h-1.5 w-full overflow-hidden bg-[#182026]">
                        <div
                          className={hud.trapPrompt.activeTimer > 0 ? 'h-full bg-[#4c7c66]' : 'h-full bg-amber-400'}
                          style={{
                            width: `${Math.round(
                              hud.trapPrompt.activeTimer > 0
                                ? (hud.trapPrompt.activeTimer / Math.max(1, hud.trapPrompt.activeMax)) * 100
                                : (1 - hud.trapPrompt.cooldownTimer / Math.max(1, hud.trapPrompt.cooldownMax)) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    )}
                  </button>
                )}

                {hud.healingTurretPrompt && (
                  <button
                    type="button"
                    disabled={hud.healingTurretPrompt.repairCost <= 0}
                    onTouchStart={(e) => handleTouchTap(e, () => engine?.repairHealingTurret(hud.healingTurretPrompt!.id))}
                    onClick={() => handleClickTap(() => engine?.repairHealingTurret(hud.healingTurretPrompt!.id))}
                    className={`min-h-[44px] border-2 px-4 py-1.5 font-mono text-[11px] font-bold shadow-xl active:scale-95 ${
                      hud.healingTurretPrompt.repairCost > 0
                        ? 'border-[#4c7c66] bg-[#0a0e11]/95 text-[#b4d1c2]'
                        : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/90 text-[#e4e1d6]/55'
                    }`}
                  >
                    {hud.healingTurretPrompt.repairCost > 0
                      ? `REPAIR TURRET ($${hud.healingTurretPrompt.repairCost.toLocaleString()}) • HP ${hud.healingTurretPrompt.hp}/${hud.healingTurretPrompt.maxHp}`
                      : `HEALING TURRET • 1,000/1,000 HP (OPTIMAL)`}
                  </button>
                )}

                {hud.doorPrompt && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 border border-[#9e2222]/80 bg-[#0a0e11]/95 p-1.5 shadow-xl">
                    <button
                      type="button"
                      onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileInteractDoor())}
                      onClick={() => handleClickTap(() => engine?.mobileInteractDoor())}
                      className="min-h-[42px] border border-[#9e2222] bg-[#8e1f1f] px-3 font-mono text-[10px] font-bold text-[#f2efe4] active:scale-95"
                    >
                      {hud.doorPrompt.isBroken
                        ? `REBUILD ($${hud.doorPrompt.repairCost})`
                        : `${hud.doorPrompt.isOpen ? 'CLOSE' : 'OPEN'} ${hud.doorPrompt.name}`}
                    </button>
                    {!hud.doorPrompt.isBroken && hud.doorPrompt.level < 5 && (
                      <button
                        type="button"
                        onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileUpgradeDoor())}
                        onClick={() => handleClickTap(() => engine?.mobileUpgradeDoor())}
                        className="min-h-[42px] border border-[#4c7c66] bg-[#11171b] px-3 font-mono text-[10px] font-bold text-[#b4d1c2] active:scale-95"
                      >
                        UPGRADE Lv.{hud.doorPrompt.level + 1} (${hud.doorPrompt.upgradeCost})
                      </button>
                    )}
                  </div>
                )}

                {hud.mysteryPrompt && (
                  <button
                    type="button"
                    disabled={hud.mysteryPrompt.rolling || hud.mysteryPrompt.cooldownWaves > 0}
                    onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileUseMysteryBox())}
                    onClick={() => handleClickTap(() => engine?.mobileUseMysteryBox())}
                    className="min-h-[44px] border-2 border-amber-400/90 bg-[#0a0e11]/95 px-4 py-1.5 font-mono text-[11px] font-bold text-amber-200 shadow-xl active:scale-95 disabled:opacity-70"
                  >
                    {hud.mysteryPrompt.rolling
                      ? 'MYSTERY BOX ROLLING...'
                      : hud.mysteryPrompt.cooldownWaves > 0
                        ? `BOX RECHARGING (${hud.mysteryPrompt.cooldownWaves}W)`
                        : `OPEN MYSTERY BOX ($${hud.mysteryPrompt.cost.toLocaleString()})`}
                  </button>
                )}
              </>
            )}
          </div>
        )}

      {/* 17. DOCS COVER-UP BUTTON (1-Tap Instant Google Docs Disguise • Double-Tap Blue Docs Icon to Return) */}
      {renderSlot(
        'docsCover',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, onToggleDocsCover)}
          onClick={() => handleClickTap(onToggleDocsCover)}
          aria-label="Docs Cover-Up"
          title="Open Google Docs Cover (Double-tap blue Docs icon or 2×O to return)"
          className="flex h-11 min-w-[58px] items-center justify-center gap-1 border border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/92 px-2.5 font-mono text-[9px] font-bold text-[#e4e1d6] shadow-xl active:scale-95"
        >
          <FileText className="h-3.5 w-3.5 text-[#c95656]" />
          <span>DOCS</span>
        </button>
      )}

      {/* 1. QUICK MENU BAR (Shop, Squad, Flashlight, Customize HUD, Pause) */}
      {renderSlot(
        'topActions',
        <div
          className={`flex items-center gap-1 border border-[rgba(188,198,194,0.32)] bg-[#0a0e11]/94 p-0.5 shadow-xl ${
            isCompactPortrait ? 'max-w-[204px] flex-wrap justify-end' : 'flex-nowrap'
          }`}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => handleClickTap(onOpenShop)}
            onTouchStart={(e) => handleTouchTap(e, onOpenShop)}
            aria-label="Armory Shop"
            className="flex h-10 min-w-[40px] items-center justify-center gap-1 border border-[#9e2222] bg-[#8e1f1f] px-2 font-mono text-[9px] font-bold text-[#f2efe4] active:scale-95"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>SHOP</span>
          </button>
          <button
            type="button"
            onClick={() => handleClickTap(onOpenInventory)}
            onTouchStart={(e) => handleTouchTap(e, onOpenInventory)}
            aria-label="Weapon Inventory"
            className="flex h-10 min-w-[40px] items-center justify-center gap-1 border border-[rgba(188,198,194,0.32)] bg-[#11171b] px-2 font-mono text-[9px] font-bold text-[#e4e1d6] active:scale-95"
          >
            <Backpack className="h-3.5 w-3.5 text-[#c95656]" />
            <span>INV</span>
          </button>
          {!hud.coop.roomCode ? (
            <button
              type="button"
              onClick={() => handleClickTap(onOpenNpc)}
              onTouchStart={(e) => handleTouchTap(e, onOpenNpc)}
              aria-label="Squad Mate NPC"
              className="flex h-10 min-w-[40px] items-center justify-center gap-1 border border-[rgba(188,198,194,0.30)] bg-[#11171b] px-1.5 font-mono text-[9px] font-bold text-[#e4e1d6] active:scale-95"
            >
              <Users className="h-3.5 w-3.5 text-[#c95656]" />
              <span className="hidden lg:inline">NPC</span>
            </button>
          ) : (
            <button
              type="button"
              data-keep-mobile="true"
              onClick={() => handleClickTap(() => setMobileChatOpen((v) => !v))}
              onTouchStart={(e) => handleTouchTap(e, () => setMobileChatOpen((v) => !v))}
              aria-label="Squad Chat"
              className={`relative flex h-10 min-w-[40px] items-center justify-center gap-1 border px-1.5 font-mono text-[9px] font-bold active:scale-95 ${
                mobileChatOpen
                  ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4]'
                  : 'border-[rgba(188,198,194,0.32)] bg-[#11171b] text-[#e4e1d6]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">CHAT</span>
              {mobileChatUnread > 0 && !mobileChatOpen && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center bg-[#8e1f1f] px-1 font-mono text-[8px] font-bold text-[#f2efe4]">
                  {mobileChatUnread > 9 ? '9+' : mobileChatUnread}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => handleClickTap(onToggleFlashlight)}
            onTouchStart={(e) => handleTouchTap(e, onToggleFlashlight)}
            aria-label="Flashlight"
            className={`flex h-10 w-10 items-center justify-center border active:scale-95 ${
              hud.flashlightOn
                ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                : 'border-[rgba(188,198,194,0.22)] bg-[#11171b] text-[#e4e1d6]/65'
            }`}
          >
            <Flashlight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleClickTap(() => engine?.toggleThirdPerson())}
            onTouchStart={(e) => handleTouchTap(e, () => engine?.toggleThirdPerson())}
            aria-label="Toggle 3rd Person Camera"
            title="3rd Person SWAT View"
            className={`flex h-10 w-10 items-center justify-center border active:scale-95 ${
              hud.thirdPerson
                ? 'border-[#9e2222] bg-[#9e2222]/20 text-[#e4e1d6]'
                : 'border-[rgba(188,198,194,0.22)] bg-[#11171b] text-[#e4e1d6]/65'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleClickTap(() => engine?.inspectWeapon())}
            onTouchStart={(e) => handleTouchTap(e, () => engine?.inspectWeapon())}
            aria-label="Inspect Weapon"
            title="Inspect Weapon in 3D"
            className={`flex h-10 min-w-[40px] items-center justify-center gap-1 border px-1.5 font-mono text-[9px] font-bold active:scale-95 ${
              hud.inspectingWeapon
                ? 'border-[#4c7c66] bg-[#4c7c66]/20 text-[#b4d1c2]'
                : 'border-[rgba(188,198,194,0.22)] bg-[#11171b] text-[#e4e1d6]/80'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">INSPECT</span>
          </button>
          {hud.isAdminDev && (
            <button
              type="button"
              onClick={() => handleClickTap(() => engine?.devTogglePanel(true))}
              onTouchStart={(e) => handleTouchTap(e, () => engine?.devTogglePanel(true))}
              aria-label="Admin Dev Menu"
              title="Itztathim Admin Dev Menu"
              className="flex h-10 min-w-[40px] items-center justify-center gap-1 border border-amber-400/85 bg-[#11171b] px-1.5 font-mono text-[9px] font-bold text-amber-200 active:scale-95"
            >
              <Crown className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden lg:inline">DEV</span>
            </button>
          )}
          <button
            type="button"
            data-keep-mobile="true"
            onClick={() => handleClickTap(onOpenCustomizer)}
            onTouchStart={(e) => handleTouchTap(e, onOpenCustomizer)}
            aria-label="Customize Mobile HUD"
            title="Customize Buttons"
            className="flex h-10 w-10 items-center justify-center border border-[#4c7c66]/70 bg-[#11171b] text-[#b4d1c2] active:scale-95"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleClickTap(() => engine?.togglePause())}
            onTouchStart={(e) => handleTouchTap(e, () => engine?.togglePause())}
            aria-label="Pause"
            className="flex h-10 w-10 items-center justify-center border border-[rgba(188,198,194,0.32)] bg-[#11171b] text-[#e4e1d6] active:scale-95"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* CO-OP SQUAD CHAT (Mobile Drawer + Transient Preview) */}
      {hud.coop.roomCode && !customizing && (
        <CoopChat
          messages={hud.coopChat}
          roomCode={hud.coop.roomCode}
          selfId={hud.coop.selfId}
          engine={engine}
          variant="hud-mobile"
          mobileOpen={mobileChatOpen}
          onMobileClose={() => setMobileChatOpen(false)}
        />
      )}

      {/* ADMIN / GIFTED / ABILITY FLIGHT CONTROLS FOR MOBILE */}
      {(hud.devFlight || hud.abilityFlightActive) &&
        renderSlot(
          'flight',
          <div
            data-keep-mobile="true"
            className="flex touch-none select-none flex-col gap-1.5"
            style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', touchAction: 'none' }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              data-keep-mobile="true"
              onTouchStart={(e) => handleFlyTouchStart(1, e)}
              onTouchMove={(e) => e.stopPropagation()}
              onTouchEnd={handleFlyTouchEnd}
              onTouchCancel={handleFlyTouchEnd}
              onMouseDown={(e) => handleFlyMouseDown(1, e)}
              onMouseUp={(e) => {
                if (!flyMouseActiveRef.current) return;
                e.stopPropagation();
                flyMouseActiveRef.current = false;
                setFlyHeldDir(0);
                engine?.devSetMobileFlyDir(0);
              }}
              onContextMenu={(e) => e.preventDefault()}
              style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', touchAction: 'none' }}
              className={`pointer-events-auto flex h-13 w-[68px] touch-none select-none flex-col items-center justify-center border-2 font-mono text-[9px] font-bold shadow-xl transition-transform ${
                flyHeldDir === 1
                  ? 'scale-95 border-[#4c7c66] bg-[#365b4a] text-[#f2efe4]'
                  : 'border-[#4c7c66]/80 bg-[#0a0e11]/92 text-[#b4d1c2]'
              }`}
            >
              <ArrowUp className="pointer-events-none h-4 w-4" />
              <span className="pointer-events-none">ASCEND</span>
            </button>
            <button
              type="button"
              data-keep-mobile="true"
              onTouchStart={(e) => handleFlyTouchStart(-1, e)}
              onTouchMove={(e) => e.stopPropagation()}
              onTouchEnd={handleFlyTouchEnd}
              onTouchCancel={handleFlyTouchEnd}
              onMouseDown={(e) => handleFlyMouseDown(-1, e)}
              onMouseUp={(e) => {
                if (!flyMouseActiveRef.current) return;
                e.stopPropagation();
                flyMouseActiveRef.current = false;
                setFlyHeldDir(0);
                engine?.devSetMobileFlyDir(0);
              }}
              onContextMenu={(e) => e.preventDefault()}
              style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', touchAction: 'none' }}
              className={`pointer-events-auto flex h-13 w-[68px] touch-none select-none flex-col items-center justify-center border-2 font-mono text-[9px] font-bold shadow-xl transition-transform ${
                flyHeldDir === -1
                  ? 'scale-95 border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4]'
                  : 'border-[#9e2222]/80 bg-[#0a0e11]/92 text-[#e4e1d6]'
              }`}
            >
              <ArrowDown className="pointer-events-none h-4 w-4" />
              <span className="pointer-events-none">DESCEND</span>
            </button>
          </div>
        )}

      {/* 2. VIRTUAL ANALOG MOVEMENT JOYSTICK (Free Floating Left Zone or Fixed • Push Up = Auto-Sprint) */}
      {renderSlot(
        'joystick',
        <div
          ref={stickBaseRef}
          onTouchStart={handleStickTouchStart}
          onTouchMove={handleStickTouchMove}
          onTouchEnd={handleStickTouchEnd}
          onTouchCancel={handleStickTouchEnd}
          onMouseDown={(e) => {
            if (customizing || layout.floatingJoystick || hud.controlMode === 'auto') return;
            e.stopPropagation();
            stickMouseActiveRef.current = true;
            updateStickFromClient(e.clientX, e.clientY);
          }}
          className={`relative flex h-32 w-32 items-center justify-center rounded-full border-2 bg-[#0a0e11]/82 shadow-xl transition-colors ${
            stickSprint
              ? 'border-[#4c7c66] shadow-[0_0_24px_rgba(76,124,102,0.45)]'
              : stickAnchorPos
                ? 'border-[#9e2222]'
                : 'border-[rgba(188,198,194,0.36)]'
          }`}
        >
          <span
            className={`pointer-events-none absolute top-1.5 font-mono text-[8px] font-bold tracking-widest ${
              stickSprint ? 'text-[#b4d1c2]' : 'text-[#e4e1d6]/60'
            }`}
          >
            SPRINT
          </span>
          {layout.floatingJoystick && !stickAnchorPos && (
            <span className="pointer-events-none absolute bottom-1.5 font-mono text-[7px] font-bold tracking-wider text-[#c95656]/85">
              FREE STICK
            </span>
          )}
          <span className="pointer-events-none absolute h-0.5 w-16 bg-[rgba(188,198,194,0.22)]" />
          <span className="pointer-events-none absolute h-16 w-0.5 bg-[rgba(188,198,194,0.22)]" />
          <div
            className={`pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border-2 shadow-lg ${
              stickSprint
                ? 'border-[#b4d1c2] bg-[#4c7c66]/85'
                : 'border-[#9e2222] bg-[#182026]/90'
            }`}
            style={{
              transform: `translate3d(${knobPos.x.toFixed(1)}px, ${knobPos.y.toFixed(1)}px, 0)`,
            }}
          >
            <div className="h-4 w-4 rounded-full bg-[#e4e1d6]/90" />
          </div>
        </div>
      )}

      {/* 3. PRIMARY FIRE / CHARGE TRIGGER (Hold-to-Fire + Drag-to-Aim + Railgun Ring) */}
      {renderSlot(
        'fire',
        <button
          type="button"
          onTouchStart={handleFireTouchStart}
          onTouchMove={handleFireTouchMove}
          onTouchEnd={handleFireTouchEnd}
          onTouchCancel={handleFireTouchEnd}
          onMouseDown={(e) => {
            if (customizing || hud.controlMode === 'auto') return;
            e.stopPropagation();
            fireMouseActiveRef.current = true;
            fireLastRef.current = { x: e.clientX, y: e.clientY };
            setFireHeld(true);
            engine?.setMobileFire(true);
          }}
          className={`relative flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 font-mono text-xs font-bold tracking-wider shadow-2xl transition-transform ${
            fireHeld
              ? 'scale-95 border-[#e4e1d6] bg-[#8e1f1f] text-[#f2efe4] shadow-[0_0_28px_rgba(158,34,34,0.55)]'
              : 'border-[#9e2222] bg-[#11171b]/94 text-[#e4e1d6] shadow-[0_0_20px_rgba(158,34,34,0.45)]'
          }`}
        >
          {hud.currentWeapon === 'railgun' && (
            <RadialRing progress={hud.railgunCharge} color="#22d3ee" trackColor="rgba(228,225,214,0.2)" strokeWidth={4} />
          )}
          <Crosshair className={`h-7 w-7 ${fireHeld ? 'text-[#f2efe4]' : 'text-[#c95656]'}`} />
          <span className="mt-0.5 text-[10px]">
            {hud.currentWeapon === 'railgun' ? 'CHARGE' : 'FIRE'}
          </span>
        </button>
      )}

      {/* 4. ADS / IRON SIGHTS TOGGLE */}
      {renderSlot(
        'ads',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileToggleAds())}
          onClick={() => handleClickTap(() => engine?.mobileToggleAds())}
          className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 font-mono text-[9px] font-bold shadow-xl active:scale-95 ${
            hud.isAds
              ? 'border-[#9e2222] bg-[#8e1f1f] text-[#f2efe4] shadow-[0_0_18px_rgba(158,34,34,0.55)]'
              : 'border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/90 text-[#e4e1d6]'
          }`}
        >
          <Crosshair className="h-5 w-5" />
          <span>ADS</span>
        </button>
      )}

      {/* 5. JUMP BUTTON */}
      {renderSlot(
        'jump',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileJump())}
          onClick={() => handleClickTap(() => engine?.mobileJump())}
          className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/90 font-mono text-[9px] font-bold text-[#e4e1d6] shadow-xl active:scale-95 active:border-[#4c7c66]"
        >
          <ArrowUp className="h-5 w-5 text-[#c95656]" />
          <span>JUMP</span>
        </button>
      )}

      {renderSlot(
        'sprint',
        <button
          type="button"
          aria-label="Hold to sprint"
          onTouchStart={(e) => { if (customizing) return; e.stopPropagation(); lastTouchActionRef.current = Date.now(); setSprintHeld(true); engine?.setMobileSprint(true); }}
          onTouchEnd={(e) => { e.stopPropagation(); setSprintHeld(false); engine?.setMobileSprint(false); }}
          onTouchCancel={() => { setSprintHeld(false); engine?.setMobileSprint(false); }}
          onMouseDown={(e) => { if (customizing) return; e.stopPropagation(); setSprintHeld(true); engine?.setMobileSprint(true); }}
          onMouseUp={() => { setSprintHeld(false); engine?.setMobileSprint(false); }}
          onMouseLeave={() => { setSprintHeld(false); engine?.setMobileSprint(false); }}
          className={`flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border-2 font-mono text-[8px] font-bold shadow-xl active:scale-95 ${sprintHeld || stickSprint ? 'border-[#b4d1c2] bg-[#365b4a] text-[#f2efe4]' : 'border-[#4c7c66]/80 bg-[#0a0e11]/90 text-[#b4d1c2]'}`}
        >
          <Zap className="h-5 w-5" />
          <span>SPRINT</span>
        </button>
      )}

      {renderSlot(
        'interact',
        <button
          type="button"
          aria-label="Interact, place, open door or use"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileInteract())}
          onClick={() => handleClickTap(() => engine?.mobileInteract())}
          className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 font-mono text-[9px] font-bold shadow-xl active:scale-95 ${hud.deployPreview ? 'border-amber-400 bg-amber-950/95 text-amber-100' : 'border-[rgba(188,198,194,0.42)] bg-[#0a0e11]/90 text-[#e4e1d6]'}`}
        >
          <Hand className="h-5 w-5 text-amber-300" />
          <span>{hud.deployPreview ? 'PLACE' : 'USE'}</span>
        </button>
      )}

      {/* 6. RELOAD BUTTON (with Radial Progress & Low-Ammo Alert) */}
      {renderSlot(
        'reload',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileReload())}
          onClick={() => handleClickTap(() => engine?.mobileReload())}
          className={`relative flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 font-mono text-[9px] font-bold shadow-xl active:scale-95 ${
            hud.isReloading
              ? 'border-[#dc2626] bg-[#140a0b]/95 text-[#fca5a5]'
              : lowAmmo
                ? 'border-[#9e2222] bg-[#9e2222]/25 text-[#e4e1d6] shadow-[0_0_16px_rgba(158,34,34,0.50)]'
                : 'border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/90 text-[#e4e1d6]'
          }`}
        >
          {hud.isReloading && <RadialRing progress={hud.reloadProgress} color="#dc2626" />}
          <RotateCw className={`h-4 w-4 ${hud.isReloading ? 'animate-spin' : ''}`} />
          <span className="mt-0.5 tabular-nums">{hud.isReloading ? `${Math.round(hud.reloadProgress * 100)}%` : 'RLD'}</span>
        </button>
      )}

      {/* 7. FRAG GRENADE BUTTON */}
      {renderSlot(
        'frag',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileGrenade())}
          onClick={() => handleClickTap(() => engine?.mobileGrenade())}
          className={`relative flex h-14 w-[62px] flex-col items-center justify-between overflow-hidden border-2 px-1.5 py-1.5 font-mono shadow-xl active:scale-95 ${
            hud.grenades > 0
              ? 'border-[#b91c1c]/85 bg-[#0a0e11]/94 text-[#e4e1d6]'
              : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11]/85 text-[#e4e1d6]/45'
          }`}
        >
          <div className="flex items-center gap-1">
            <Bomb className={`h-3.5 w-3.5 ${hud.grenades > 0 ? 'text-[#dc2626]' : 'text-[#e4e1d6]/40'}`} />
            <span className="text-[9px] font-bold tracking-wide">FRAG</span>
          </div>
          <span className="text-xs font-bold leading-none tabular-nums">
            {hud.grenades}/{hud.maxGrenades}
          </span>
          <div className="h-1 w-full overflow-hidden bg-[#182026]">
            <div
              className="h-full bg-amber-400 transition-all duration-150"
              style={{ width: `${Math.round((hud.grenades / Math.max(1, hud.maxGrenades)) * 100)}%` }}
            />
          </div>
        </button>
      )}

      {/* 8. MELEE SHOVE BUTTON (with Radial Cooldown Ring) */}
      {renderSlot(
        'melee',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileMelee())}
          onClick={() => handleClickTap(() => engine?.mobileMelee())}
          className={`relative flex h-13 w-13 flex-col items-center justify-center rounded-full border-2 font-mono text-[8px] font-bold shadow-xl active:scale-95 ${
            meleeReady
              ? 'border-[#4c7c66] bg-[#0a0e11]/92 text-[#b4d1c2]'
              : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/85 text-[#e4e1d6]/50'
          }`}
        >
          <RadialRing progress={meleeProgress} color={meleeReady ? '#4c7c66' : '#9e2222'} strokeWidth={3} />
          <Hand className="h-4 w-4" />
          <span className="mt-0.5 tabular-nums">{meleeReady ? 'KATANA' : `${hud.meleeCd.toFixed(1)}s`}</span>
        </button>
      )}

      {/* 9. SPECIAL ABILITY BUTTON (Clear Tactile Button + Duration/Cooldown Bar) */}
      {renderSlot(
        'ability',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileAbility())}
          onClick={() => handleClickTap(() => engine?.mobileAbility())}
          className={`relative flex h-16 w-[68px] flex-col items-center justify-between overflow-hidden border-2 px-1.5 py-1.5 font-mono shadow-xl active:scale-95 ${
            hud.abilityActiveTimer > 0
              ? 'border-[#4c7c66] bg-[#4c7c66]/25 text-[#e4e1d6] shadow-[0_0_18px_rgba(76,124,102,0.45)]'
              : abilityCfg && hud.abilityCooldownTimer <= 0
                ? 'border-[#9e2222] bg-[#11171b]/95 text-[#e4e1d6]'
                : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/90 text-[#e4e1d6]/60'
          }`}
        >
          <div className="flex items-center gap-0.5">
            <Zap className={`h-3.5 w-3.5 shrink-0 ${hud.abilityActiveTimer > 0 ? 'text-[#b4d1c2]' : 'text-[#c95656]'}`} />
            <span className="max-w-[44px] truncate text-[9px] font-bold tracking-wide">
              {abilityCfg ? ABILITY_SHORT_LABELS[abilityCfg.id] : 'SKILL'}
            </span>
          </div>
          <span
            className={`text-[10px] font-bold leading-none tabular-nums ${
              hud.abilityActiveTimer > 0
                ? 'text-[#b4d1c2]'
                : abilityCfg && hud.abilityCooldownTimer <= 0
                  ? 'text-[#e4e1d6]'
                  : 'text-[#e4e1d6]/60'
            }`}
          >
            {hud.abilityActiveTimer > 0
              ? `${hud.abilityActiveTimer.toFixed(1)}s`
              : hud.abilityCooldownTimer > 0
                ? `${Math.ceil(hud.abilityCooldownTimer)}s`
                : abilityCfg
                  ? 'READY'
                  : 'SHOP'}
          </span>
          <div className="h-1.5 w-full overflow-hidden bg-[#182026]">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${Math.round(abilityRingProgress * 100)}%`,
                backgroundColor: abilityRingColor,
              }}
            />
          </div>
        </button>
      )}

      {/* 10. ORBITAL EMP BUTTON (Flashes Electric Sky-Cyan When Ready) */}
      {renderSlot(
        'emp',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileEmp())}
          onClick={() => handleClickTap(() => engine?.mobileEmp())}
          className={`relative flex h-16 w-[68px] flex-col items-center justify-between overflow-hidden border-2 px-1.5 py-1.5 font-mono shadow-xl active:scale-95 ${
            empReady
              ? 'emp-ready-flash border-sky-200 bg-sky-500/40 text-white'
              : 'border-[rgba(188,198,194,0.30)] bg-[#0a0e11]/92 text-[#e4e1d6]'
          }`}
        >
          <div className="flex items-center gap-1">
            <Radio className={`h-3.5 w-3.5 ${empReady ? 'text-white' : 'text-sky-400'}`} />
            <span className="text-[9px] font-bold tracking-wide">EMP</span>
          </div>
          <span
            className={`text-[10px] font-bold leading-none tabular-nums ${
              empReady ? 'text-white' : 'text-sky-300'
            }`}
          >
            {empReady ? 'READY!' : `${hud.empCharge}%`}
          </span>
          <div className="h-1.5 w-full overflow-hidden bg-[#182026]">
            <div
              className={`h-full transition-all duration-150 ${empReady ? 'bg-sky-200' : 'bg-sky-400'}`}
              style={{ width: `${Math.round(empPct * 100)}%` }}
            />
          </div>
        </button>
      )}

      {/* 11. C4 PROXIMITY MINE BUTTON */}
      {renderSlot(
        'mine',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileDeploy('mine'))}
          onClick={() => handleClickTap(() => engine?.mobileDeploy('mine'))}
          className={`relative flex h-12 w-[58px] flex-col items-center justify-between overflow-hidden border-2 px-1.5 py-1 font-mono shadow-xl active:scale-95 ${
            hud.deployPreview === 'mine'
              ? 'border-[#9e2222] bg-[#1a2228]/95 text-[#e4e1d6]'
              : hud.minesOwned > 0
                ? 'border-amber-400/85 bg-[#0a0e11]/94 text-[#e4e1d6]'
                : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11]/88 text-[#e4e1d6]/50'
          }`}
        >
          <div className="flex items-center gap-1">
            <Flame className={`h-3 w-3 ${hud.minesOwned > 0 || hud.minesPlaced > 0 ? 'text-[#c95656]' : 'text-[#e4e1d6]/40'}`} />
            <span className="text-[8px] font-bold tracking-wide">C4</span>
          </div>
          <span className="text-[10px] font-bold leading-none tabular-nums">
            {hud.deployPreview === 'mine'
              ? 'PLACE'
              : hud.minesOwned > 0
                ? `${hud.minesOwned} RDY`
                : hud.minesPlaced > 0
                  ? `${hud.minesPlaced} SET`
                  : '0'}
          </span>
          <div className="h-1 w-full overflow-hidden bg-[#182026]">
            <div
              className={`h-full ${hud.minesOwned > 0 || hud.deployPreview === 'mine' ? 'bg-[#9e2222]' : 'bg-[#182026]'}`}
              style={{ width: hud.minesOwned > 0 || hud.minesPlaced > 0 ? '100%' : '0%' }}
            />
          </div>
        </button>
      )}

      {/* 12. AUTO-TURRET BUTTON (Clear Button + Overheat Bar) */}
      {renderSlot(
        'turret',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileDeploy('turret'))}
          onClick={() => handleClickTap(() => engine?.mobileDeploy('turret'))}
          className={`relative flex h-12 w-[60px] flex-col items-center justify-between overflow-hidden border-2 px-1 py-1 font-mono shadow-xl active:scale-95 ${
            hud.deployPreview === 'turret'
              ? 'border-[#9e2222] bg-[#1a2228]/95 text-[#e4e1d6]'
              : hud.turretsOwned > 0 || hud.turretsPlaced > 0
                ? 'border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/94 text-[#e4e1d6]'
                : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11]/88 text-[#e4e1d6]/50'
          }`}
        >
          <div className="flex items-center gap-0.5">
            <Cpu className={`h-3 w-3 ${hud.turretsOwned > 0 || hud.turretsPlaced > 0 ? 'text-[#e4e1d6]' : 'text-[#e4e1d6]/40'}`} />
            <span className="text-[8px] font-bold tracking-wide">TURRET</span>
          </div>
          <span className="text-[10px] font-bold leading-none tabular-nums">
            {hud.deployPreview === 'turret'
              ? 'PLACE'
              : hud.turretsOwned > 0
                ? `${hud.turretsOwned} RDY`
                : hud.turretsPlaced > 0
                  ? `${hud.turretsPlaced} LIVE`
                  : '0'}
          </span>
          <div className="h-1 w-full overflow-hidden bg-[#182026]">
            <div
              className={`h-full transition-all duration-100 ${
                hud.turretsPlaced > 0
                  ? hud.turretCooling
                    ? 'bg-[#9e2222]'
                    : 'bg-[#4c7c66]'
                  : hud.turretsOwned > 0
                    ? 'bg-[#e4e1d6]'
                    : 'bg-[#182026]'
              }`}
              style={{
                width:
                  hud.turretsPlaced > 0
                    ? `${Math.max(8, hud.turretOverheat)}%`
                    : hud.turretsOwned > 0
                      ? '100%'
                      : '0%',
              }}
            />
          </div>
        </button>
      )}

      {/* 12b. HEALING TURRET BUTTON */}
      {renderSlot(
        'healingTurret',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileDeploy('healingTurret'))}
          onClick={() => handleClickTap(() => engine?.mobileDeploy('healingTurret'))}
          className={`relative flex h-12 w-[58px] flex-col items-center justify-between overflow-hidden border-2 px-1 py-1 font-mono shadow-xl active:scale-95 ${
            hud.deployPreview === 'healingTurret'
              ? 'border-[#4c7c66] bg-[#0f1c17]/95 text-[#e4e1d6]'
              : hud.healingTurretsOwned > 0 || hud.healingTurretsPlaced > 0
                ? 'border-[#4c7c66]/85 bg-[#0a0e11]/94 text-[#b4d1c2]'
                : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11]/88 text-[#e4e1d6]/50'
          }`}
        >
          <div className="flex items-center gap-0.5">
            <HeartPulse className={`h-3 w-3 ${hud.healingTurretsOwned > 0 || hud.healingTurretsPlaced > 0 ? 'text-[#89bba3]' : 'text-[#e4e1d6]/40'}`} />
            <span className="text-[8px] font-bold tracking-wide">HEAL</span>
          </div>
          <span className="text-[10px] font-bold leading-none tabular-nums">
            {hud.deployPreview === 'healingTurret'
              ? 'PLACE'
              : hud.healingTurretsOwned > 0
                ? `${hud.healingTurretsOwned} RDY`
                : hud.healingTurretsPlaced > 0
                  ? `${hud.healingTurretsPlaced} LIVE`
                  : '0'}
          </span>
          <div className="h-1 w-full overflow-hidden bg-[#182026]">
            <div
              className={`h-full transition-all duration-100 ${
                hud.healingTurretsPlaced > 0 || hud.healingTurretsOwned > 0 ? 'bg-[#4c7c66]' : 'bg-[#182026]'
              }`}
              style={{
                width: hud.healingTurretsPlaced > 0 || hud.healingTurretsOwned > 0 ? '100%' : '0%',
              }}
            />
          </div>
        </button>
      )}

      {renderSlot(
        'barricade',
        <button
          type="button"
          onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileDeploy('barricade'))}
          onClick={() => handleClickTap(() => engine?.mobileDeploy('barricade'))}
          className={`relative flex h-12 w-[58px] flex-col items-center justify-between overflow-hidden border-2 px-1 py-1 font-mono shadow-xl active:scale-95 ${
            hud.deployPreview === 'barricade'
              ? 'border-amber-400 bg-[#1c150a]/95 text-[#e4e1d6]'
              : hud.barricadesOwned > 0 || hud.barricadesPlaced > 0
                ? 'border-amber-500/85 bg-[#0a0e11]/94 text-amber-200'
                : 'border-[rgba(188,198,194,0.20)] bg-[#0a0e11]/88 text-[#e4e1d6]/50'
          }`}
        >
          <span className="text-[8px] font-bold tracking-wide">WALL</span>
          <span className="text-[10px] font-bold leading-none tabular-nums">
            {hud.deployPreview === 'barricade' ? 'PLACE' : hud.barricadesOwned > 0 ? `${hud.barricadesOwned} RDY` : hud.barricadesPlaced > 0 ? `${hud.barricadesPlaced} LIVE` : '0'}
          </span>
          <div className="h-1 w-full overflow-hidden bg-[#182026]">
            <div className="h-full bg-amber-500" style={{ width: hud.barricadesOwned > 0 || hud.barricadesPlaced > 0 ? '100%' : '0%' }} />
          </div>
        </button>
      )}

      {/* 13. QUICK SQUAD ORDER BUTTON (Follow / Hold / Unlock — Solo only) */}
      {!hud.coop.roomCode &&
        renderSlot(
          'squadOrder',
          <button
            type="button"
            onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileSquadOrder())}
            onClick={() => handleClickTap(() => engine?.mobileSquadOrder())}
            className={`flex h-11 min-w-[64px] items-center justify-center gap-1 border-2 px-2.5 font-mono text-[9px] font-bold shadow-xl active:scale-95 ${
              hud.npc.downed
                ? 'border-[#9e2222] bg-[#9e2222]/30 text-[#e4e1d6]'
                : hud.npc.unlocked
                  ? hud.npc.holdPosition
                    ? 'border-amber-400 bg-[#0a0e11]/92 text-amber-200'
                    : 'border-[#4c7c66] bg-[#0a0e11]/92 text-[#b4d1c2]'
                  : 'border-[rgba(188,198,194,0.30)] bg-[#0a0e11]/90 text-[#e4e1d6]/80'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>
              {hud.npc.downed
                ? 'DOWN!'
                : hud.npc.unlocked
                  ? hud.npc.holdPosition
                    ? 'HOLD'
                    : 'FOLLOW'
                  : 'SQUAD'}
            </span>
          </button>
        )}

      {/* 14. RUSH WAVE BUTTON (Tap to Rush, Hold 5s for Auto-Rush, Tap again to turn OFF) */}
      {renderSlot(
        'rush',
        <button
          type="button"
          onTouchStart={(e) => {
            if (customizing) return;
            e.preventDefault();
            e.stopPropagation();
            if (engine) engine.setRushButtonHeld(true);
            else onRushWave();
          }}
          onTouchEnd={(e) => {
            if (customizing) return;
            e.preventDefault();
            e.stopPropagation();
            engine?.setRushButtonHeld(false);
          }}
          onTouchCancel={() => {
            if (!customizing) engine?.setRushButtonHeld(false);
          }}
          onMouseDown={(e) => {
            if (customizing) return;
            e.stopPropagation();
            if (engine) engine.setRushButtonHeld(true);
            else onRushWave();
          }}
          onMouseUp={() => {
            if (!customizing) engine?.setRushButtonHeld(false);
          }}
          onMouseLeave={() => {
            if (!customizing) engine?.setRushButtonHeld(false);
          }}
          className={`relative flex h-11 min-w-[72px] items-center justify-center gap-1 overflow-hidden border-2 px-2.5 font-mono text-[9px] font-bold shadow-xl active:scale-95 ${
            hud.autoRushEnabled
              ? 'border-amber-400 bg-amber-950/90 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.45)]'
              : hud.queuedToSpawn > 0 || hud.autoRushHoldProgress > 0.01
                ? 'border-[#9e2222] bg-[#1a2228]/94 text-[#e4e1d6] shadow-[0_0_14px_rgba(158,34,34,0.40)]'
                : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/88 text-[#e4e1d6]/55'
          }`}
        >
          {!hud.autoRushEnabled && hud.autoRushHoldProgress > 0.01 && (
            <span
              className="pointer-events-none absolute inset-y-0 left-0 bg-amber-500/35"
              style={{ width: `${Math.round(hud.autoRushHoldProgress * 100)}%` }}
            />
          )}
          <ShieldAlert className={`relative h-3.5 w-3.5 ${hud.autoRushEnabled ? 'text-amber-300' : 'text-[#c95656]'}`} />
          <span className="relative tabular-nums">
            {hud.autoRushEnabled
              ? 'AUTO ON'
              : hud.autoRushHoldProgress > 0.01
                ? `HOLD ${(hud.autoRushHoldProgress * 5).toFixed(1)}s`
                : hud.queuedToSpawn > 0
                  ? `RUSH +${Math.min(30, hud.queuedToSpawn)}`
                  : 'RUSH'}
          </span>
        </button>
      )}

      {/* 15. WEAPON SWITCHER & AMMO BAR */}
      {renderSlot(
        'weaponBar',
        <div
          className={`flex items-center gap-1 border bg-[#0a0e11]/94 p-1 shadow-xl ${
            outOfAmmo ? 'warn-flash border-[#9e2222] shadow-[0_0_14px_rgba(158,34,34,0.50)]' : 'border-[rgba(188,198,194,0.36)]'
          }`}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileCycleWeapon(-1))}
            onClick={() => handleClickTap(() => engine?.mobileCycleWeapon(-1))}
            aria-label="Previous Weapon"
            className="flex h-11 w-9 items-center justify-center border border-[rgba(188,198,194,0.25)] bg-[#11171b] text-[#e4e1d6] active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileReload())}
            onClick={() => handleClickTap(() => engine?.mobileReload())}
            className="flex min-h-[44px] min-w-[116px] flex-col items-center justify-center px-2 py-0.5 text-center active:bg-[#182026] sm:min-w-[136px]"
          >
            <div className="flex items-center gap-1">
              <span className="font-mono text-[10px] font-bold tracking-wide text-amber-300">
                {curWep.shortName}
              </span>
              <span
                className="px-1 py-0.2 font-mono text-[8px] font-bold"
                style={{
                  color: curMasteryProg.currentDef.color,
                  backgroundColor: `${curMasteryProg.currentDef.color}25`,
                  border: `1px solid ${curMasteryProg.currentDef.color}60`,
                }}
              >
                ★{curMasteryProg.currentDef.badge}
              </span>
              {outOfAmmo ? (
                <span className="bg-[#8e1f1f] px-1 font-mono text-[8px] font-bold text-[#f2efe4]">
                  EMPTY
                </span>
              ) : needsReload ? (
                <span className="bg-amber-400 px-1 font-mono text-[8px] font-bold text-[#0a0e11]">
                  RELOAD
                </span>
              ) : (
                ammoModCfg.short && (
                  <span className="border border-cyan-400/50 bg-[#11171b] px-1 font-mono text-[8px] font-bold text-cyan-300">
                    {ammoModCfg.short}
                  </span>
                )
              )}
            </div>
            <div className={`font-display text-sm leading-tight tabular-nums ${outOfAmmo || lowAmmo ? 'text-[#c95656]' : 'text-[#e4e1d6]'}`}>
              {curAmmo}
              <span className="font-mono text-[11px] font-normal text-[#e4e1d6]/55"> / {curReserve}</span>
            </div>
            {hud.isReloading && (
              <div className="mt-0.5 h-1 w-full overflow-hidden bg-[#182026]">
                <div className="h-full bg-amber-400" style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }} />
              </div>
            )}
          </button>

          <button
            type="button"
            onTouchStart={(e) => handleTouchTap(e, () => engine?.mobileCycleWeapon(1))}
            onClick={() => handleClickTap(() => engine?.mobileCycleWeapon(1))}
            aria-label="Next Weapon"
            className="flex h-11 w-9 items-center justify-center border border-[rgba(188,198,194,0.25)] bg-[#11171b] text-[#e4e1d6] active:scale-95"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* ====================================================================
          FLOATING MOBILE HUD CUSTOMIZER DOCK (DRAG ANY BUTTON, RESIZE, SAVE)
         ==================================================================== */}
      {customizing && dockHidden && (
        <div
          data-keep-mobile="true"
          className={`pointer-events-auto fixed left-1/2 z-50 flex max-w-[94vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 border-2 border-[#9e2222] bg-[#0a0e11]/95 px-2.5 py-2 shadow-[0_0_24px_rgba(158,34,34,0.30)] ${
            dockBottom
              ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
              : 'top-[max(0.75rem,env(safe-area-inset-top))]'
          }`}
        >
          <button
            type="button"
            onClick={() => setDockHidden(false)}
            className="flex min-h-[40px] cursor-pointer items-center gap-1.5 border border-[#9e2222]/70 bg-[#8e1f1f]/15 px-3 py-1 font-mono text-[11px] font-bold tracking-wider text-[#e4e1d6] hover:bg-[#9e2222] hover:text-[#f2efe4]"
          >
            <Eye className="h-4 w-4 text-[#c95656]" />
            <span>SHOW PANEL</span>
          </button>
          <button
            type="button"
            onClick={() => setDockBottom((v) => !v)}
            title="Move floating bar to top or bottom"
            className="min-h-[40px] cursor-pointer border border-[#9e2222]/30 bg-[#11171b] px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6]/75 hover:border-[#9e2222]/60 hover:text-[#e4e1d6]"
          >
            {dockBottom ? 'MOVE TOP' : 'MOVE BTM'}
          </button>
          <button
            type="button"
            onClick={onCloseCustomizer}
            className="flex min-h-[40px] cursor-pointer items-center gap-1 border border-[#4c7c66] bg-[#365b4a] px-3 py-1 font-mono text-[10px] font-bold text-[#f2efe4] hover:bg-[#b4d1c2]"
          >
            <Check className="h-3.5 w-3.5" />
            <span>SAVE &amp; DONE</span>
          </button>
        </div>
      )}

      {customizing && !dockHidden && (
        <div
          data-keep-mobile="true"
          className={`custom-scroll pointer-events-auto fixed left-1/2 z-50 max-h-[82dvh] w-[94vw] max-w-xl -translate-x-1/2 overflow-y-auto border-2 border-[#9e2222]/80 bg-[#0a0e11]/97 p-3 shadow-[0_0_30px_rgba(0,0,0,0.85)] ${
            dockBottom
              ? 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
              : 'top-[max(0.75rem,env(safe-area-inset-top))]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#9e2222]/25 pb-2">
            <div className="flex items-center gap-2">
              <Move className="h-4 w-4 text-[#c95656]" />
              <div>
                <div className="font-display text-sm tracking-wider text-[#e4e1d6]">
                  CUSTOMIZE MOBILE BUTTONS
                </div>
                <div className="font-mono text-[10px] text-[#e4e1d6]/55">
                  Drag any button to move • Tap to resize — Selected:{' '}
                  <strong className="text-[#e4e1d6]">{MOBILE_CONTROL_META[selectedId].label}</strong>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDockHidden(true)}
                title="Hide this panel so you can see and test buttons with full screen clear"
                className="flex cursor-pointer items-center gap-1 border border-[#9e2222]/60 bg-[#9e2222]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6] hover:bg-[#9e2222]/30"
              >
                <EyeOff className="h-3.5 w-3.5 text-[#c95656]" />
                <span>HIDE / MINIMIZE</span>
              </button>
              <button
                type="button"
                onClick={() => setDockBottom((v) => !v)}
                className="cursor-pointer border border-[#9e2222]/30 bg-[#11171b] px-2 py-1 font-mono text-[9px] font-bold text-[#e4e1d6]/75 hover:border-[#9e2222]/60"
              >
                MOVE BAR {dockBottom ? 'TOP' : 'BOTTOM'}
              </button>
              <button
                type="button"
                onClick={onCloseCustomizer}
                className="flex cursor-pointer items-center gap-1 border border-[#4c7c66] bg-[#365b4a] px-3 py-1 font-mono text-[10px] font-bold text-[#f2efe4] hover:bg-[#b4d1c2]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>SAVE & DONE</span>
              </button>
            </div>
          </div>

          {/* Per-Button & Global Sliders */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="border border-[#9e2222]/40 bg-[#11171b] px-2.5 py-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                <span className="text-[#c95656]">{MOBILE_CONTROL_META[selectedId].short} SIZE</span>
                <div className="flex items-center gap-1.5">
                  <span className="tabular-nums text-[#e4e1d6]">{Math.round(selectedSlot.scale * 100)}%</span>
                  <button
                    type="button"
                    onClick={resetSelectedSlot}
                    className="cursor-pointer border border-[#9e2222]/30 bg-[#0a0e11] px-1.5 py-0.5 text-[9px] text-[#e4e1d6]/75 hover:border-[#9e2222] hover:text-[#e4e1d6]"
                  >
                    RESET
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={60}
                max={180}
                value={Math.round(selectedSlot.scale * 100)}
                onChange={(e) => updateSelectedScale(Number(e.target.value) / 100)}
                className="mt-1 w-full accent-[#9e2222]"
              />
            </div>

            <div className="border border-[#9e2222]/25 bg-[#11171b] px-2.5 py-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                <span className="text-[#e4e1d6]/80">ALL BUTTONS SIZE</span>
                <span className="tabular-nums text-[#e4e1d6]">{Math.round(layout.globalScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={70}
                max={140}
                value={Math.round(layout.globalScale * 100)}
                onChange={(e) => {
                  const next = cloneMobileLayout(layout);
                  next.globalScale = Number(e.target.value) / 100;
                  onUpdateLayout(next);
                }}
                className="mt-1 w-full accent-[#9e2222]"
              />
            </div>

            <div className="border border-[#9e2222]/25 bg-[#11171b] px-2.5 py-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                <span className="text-[#b4d1c2]">HUD & RADAR SIZE</span>
                <span className="tabular-nums text-[#e4e1d6]">{Math.round(uiScale.hudScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={65}
                max={140}
                value={Math.round(uiScale.hudScale * 100)}
                onChange={(e) => onUpdateUiScale({ ...uiScale, hudScale: Number(e.target.value) / 100 })}
                className="mt-1 w-full accent-[#4c7c66]"
              />
            </div>

            <div className="border border-[#9e2222]/25 bg-[#11171b] px-2.5 py-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                <span className="text-[#e4e1d6]/80">OPACITY / AIM SENS</span>
                <span className="tabular-nums text-[#e4e1d6]">
                  {Math.round(layout.opacity * 100)}% • {layout.sensitivity.toFixed(2)}x
                </span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={35}
                  max={100}
                  title="Button Opacity"
                  value={Math.round(layout.opacity * 100)}
                  onChange={(e) => {
                    const next = cloneMobileLayout(layout);
                    next.opacity = Number(e.target.value) / 100;
                    onUpdateLayout(next);
                  }}
                  className="w-full accent-[#4c7c66]"
                />
                <input
                  type="range"
                  min={40}
                  max={220}
                  title="Aim Sensitivity"
                  value={Math.round(layout.sensitivity * 100)}
                  onChange={(e) => {
                    const next = cloneMobileLayout(layout);
                    next.sensitivity = Number(e.target.value) / 100;
                    onUpdateLayout(next);
                  }}
                  className="w-full accent-[#9e2222]"
                />
              </div>
            </div>
          </div>

          {/* Free Joystick Touch Area Controls */}
          <div className="mt-2 border border-[#4c7c66]/40 bg-[#11171b] px-2.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold tracking-wider text-[#b4d1c2]">
                  LEFT JOYSTICK TOUCH AREA
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = cloneMobileLayout(layout);
                    next.floatingJoystick = !next.floatingJoystick;
                    onUpdateLayout(next);
                  }}
                  className={`cursor-pointer border px-2 py-0.5 font-mono text-[9px] font-bold transition ${
                    layout.floatingJoystick
                      ? 'border-[#4c7c66] bg-[#4c7c66]/20 text-[#b4d1c2]'
                      : 'border-[#9e2222]/30 bg-[#0a0e11] text-[#e4e1d6]/70'
                  }`}
                >
                  {layout.floatingJoystick ? 'FREE FLOAT: ON' : 'LOCKED STICK'}
                </button>
              </div>
              <span className="font-mono text-[9px] text-[#e4e1d6]/50">
                {layout.floatingJoystick ? 'Drag amber corner handle or sliders' : 'Switch to Free Float to touch anywhere'}
              </span>
            </div>
            {layout.floatingJoystick && (
              <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between font-mono text-[9px] font-bold text-[#e4e1d6]/75">
                    <span>ZONE WIDTH</span>
                    <span className="tabular-nums text-[#b4d1c2]">{Math.round(layout.joystickZoneWidth)}%</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={65}
                    value={Math.round(layout.joystickZoneWidth)}
                    onChange={(e) => {
                      const next = cloneMobileLayout(layout);
                      next.joystickZoneWidth = Number(e.target.value);
                      onUpdateLayout(next);
                    }}
                    className="mt-0.5 w-full accent-[#4c7c66]"
                  />
                </div>
                <div>
                  <div className="flex justify-between font-mono text-[9px] font-bold text-[#e4e1d6]/75">
                    <span>ZONE HEIGHT</span>
                    <span className="tabular-nums text-[#b4d1c2]">{Math.round(layout.joystickZoneHeight)}%</span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={95}
                    value={Math.round(layout.joystickZoneHeight)}
                    onChange={(e) => {
                      const next = cloneMobileLayout(layout);
                      next.joystickZoneHeight = Number(e.target.value);
                      onUpdateLayout(next);
                    }}
                    className="mt-0.5 w-full accent-[#4c7c66]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Presets, Aim Assist & Reset All */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 font-mono text-[9px] font-bold text-[#e4e1d6]/55">PRESETS:</span>
              {(
                [
                  ['default', 'LANDSCAPE'],
                  ['portrait', 'PORTRAIT'],
                  ['large', 'LARGE THUMBS'],
                  ['compact', 'COMPACT'],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateLayout(getPresetMobileLayout(preset))}
                  className="min-h-[36px] cursor-pointer border border-[#9e2222]/30 bg-[#11171b] px-2.5 py-1 font-mono text-[9px] font-bold text-[#e4e1d6]/85 hover:border-[#9e2222]"
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => engine?.setAimAssist(!hud.aimAssist)}
                className={`min-h-[36px] cursor-pointer border px-2.5 py-1 font-mono text-[9px] font-bold transition ${
                  hud.aimAssist
                    ? 'border-[#4c7c66] bg-[#4c7c66]/20 text-[#b4d1c2]'
                    : 'border-[#9e2222]/30 bg-[#11171b] text-[#e4e1d6]/55'
                }`}
              >
                AIM ASSIST: {hud.aimAssist ? 'ON' : 'OFF'}
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateLayout(cloneMobileLayout(isPortrait ? PORTRAIT_MOBILE_LAYOUT : DEFAULT_MOBILE_LAYOUT))
              }
              className="flex min-h-[36px] cursor-pointer items-center gap-1 border border-[#9e2222]/70 bg-[#8e1f1f]/15 px-2.5 py-1 font-mono text-[9px] font-bold text-[#e4e1d6] hover:bg-[#9e2222] hover:text-[#f2efe4]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>RESET ALL</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  engine,
  mobileLayout,
  uiScale,
  customizingMobileHud,
  onUpdateMobileLayout,
  onUpdateUiScale,
  onOpenCustomizer,
  onCloseCustomizer,
  onBindRadar,
  onBindDmgLayer,
  onEquipWeapon,
  onRushWave,
  onOpenShop,
  onOpenInventory,
  onOpenNpc,
  onToggleFlashlight,
  onToggleDocsCover,
}) => {
  if (hud.screen !== 'playing' && !customizingMobileHud) return null;

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const curWep = WEAPONS[hud.currentWeapon];
  const curMasteryKills = hud.stats.weaponKills?.[hud.currentWeapon] ?? 0;
  const curMasteryProg = getWeaponMasteryProgress(curMasteryKills);
  const curAmmo = hud.weaponAmmo[hud.currentWeapon] ?? 0;
  const curReserve = hud.weaponReserve[hud.currentWeapon] ?? 0;
  const curMagSize = Math.max(1, engine?.getWeaponStats(hud.currentWeapon).magSize ?? curWep.magSize);
  const lowAmmo = curAmmo === 0 || curAmmo / curMagSize <= 0.22;
  const outOfAmmo = curAmmo === 0 && curReserve === 0;
  const needsReload = curAmmo === 0 && curReserve > 0 && !hud.isReloading;
  const isLowHealth = !hud.localDowned && hud.hp > 0 && hud.hp < hud.maxHp * 0.35;
  const isOutOfStamina = !hud.localDowned && (hud.staminaExhausted || hud.stamina <= 2);
  const isLowStamina = !hud.localDowned && !isOutOfStamina && hud.stamina < 30;
  const lowStaminaIntensity = isOutOfStamina ? 1 : isLowStamina ? Math.max(0, Math.min(1, 1 - hud.stamina / 30)) : 0;
  const ammoModCfg = AMMO_MODS[hud.ammoMod];
  const abilityCfg = hud.equippedAbility ? ABILITIES[hud.equippedAbility] : null;
  const desktopEmpPct = Math.max(0, Math.min(1, hud.empCharge / Math.max(1, hud.empMax)));
  const desktopEmpReady = hud.empCharge >= hud.empMax;
  const desktopAbilityBarPct = (() => {
    if (!abilityCfg) return 0;
    if (hud.abilityActiveTimer > 0) {
      const lv = hud.abilityUpgrades[abilityCfg.id] ?? 0;
      const totalDur = abilityCfg.baseDuration + lv * abilityCfg.durationPerLv;
      return Math.max(0, Math.min(1, hud.abilityActiveTimer / Math.max(0.1, totalDur)));
    }
    if (hud.abilityCooldownTimer > 0) {
      const totalCd = getAbilityCooldown(abilityCfg.id, hud.flightCooldownLv);
      return Math.max(0, Math.min(1, 1 - hud.abilityCooldownTimer / Math.max(0.1, totalCd)));
    }
    return 1;
  })();
  const desktopAbilityReady = Boolean(abilityCfg) && hud.abilityActiveTimer <= 0 && hud.abilityCooldownTimer <= 0;
  const desktopGrenadePct = Math.max(0, Math.min(1, hud.grenades / Math.max(1, hud.maxGrenades)));
  const desktopMeleeReady = hud.meleeCd <= 0;
  const desktopMeleePct = desktopMeleeReady ? 1 : Math.max(0, 1 - hud.meleeCd / 0.65);

  const bannerToneCls =
    hud.banner?.tone === 'rose'
      ? 'border-[#9e2222] text-[#c95656]'
      : hud.banner?.tone === 'amber'
        ? 'border-[#9e2222]/85 text-[#dfd9c3]'
        : hud.banner?.tone === 'cyan'
          ? 'border-[#6d8f87]/80 text-[#b4d1c2]'
          : 'border-[#4c7c66] text-[#b4d1c2]';

  const showMobileHud = hud.isMobile || customizingMobileHud;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden">
      {/* Damage & Flashing Low HP Vignettes */}
      {hud.screen === 'playing' && hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0"
          style={{
            background: `radial-gradient(circle, transparent 42%, rgba(220,38,38,${(hud.damageFlash * 0.65).toFixed(2)}) 100%)`,
          }}
        />
      )}
      {hud.screen === 'playing' && (isOutOfStamina || isLowStamina) && (
        <div
          className="low-hp-flash fixed inset-0"
          style={{
            background: isOutOfStamina
              ? 'radial-gradient(circle, transparent 48%, rgba(127,29,29,0.48) 100%)'
              : `radial-gradient(circle, transparent 54%, rgba(88,16,20,${Math.max(0.26, lowStaminaIntensity * 0.42).toFixed(2)}) 100%)`,
          }}
        />
      )}
      {hud.screen === 'playing' && (hud.lowHpIntensity > 0.05 || isLowHealth) && (
        <div
          className="low-hp-flash fixed inset-0"
          style={{
            background: `radial-gradient(circle, transparent 48%, rgba(220,38,38,${Math.max(0.42, hud.lowHpIntensity * 0.72).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Live 60 FPS 3D-Projected Floating Damage Counter Layer */}
      <div ref={onBindDmgLayer} className="pointer-events-none fixed inset-0 z-20 overflow-hidden" />

      {/* 360-degree Survival-Horror Blood-Seeker Location & Threat Ring */}
      {hud.screen === 'playing' && !customizingMobileHud && (
        <svg
          width="248"
          height="248"
          viewBox="0 0 248 248"
          className="pointer-events-none fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 overflow-visible"
        >
          <defs>
            <filter id="horror-ring-glow" x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="3.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Persistent Dark Ritual/Tactical Perimeter Ring */}
          <circle
            cx="124"
            cy="124"
            r="98"
            fill="none"
            stroke={hud.threatArcs.length > 0 ? 'rgba(185, 28, 28, 0.52)' : 'rgba(127, 29, 29, 0.32)'}
            strokeWidth="1.5"
            strokeDasharray="10 7 2 7"
          />
          <circle
            cx="124"
            cy="124"
            r="91"
            fill="none"
            stroke={hud.threatArcs.length > 0 ? 'rgba(127, 29, 29, 0.42)' : 'rgba(69, 10, 10, 0.28)'}
            strokeWidth="1"
          />

          {/* 12 Etched Perimeter Ticks (4 Cardinal Crimson Spikes + 8 Minor Iron Notches) */}
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
            const isCardinal = deg % 90 === 0;
            return (
              <g key={deg} transform={`rotate(${deg} 124 124)`}>
                {isCardinal ? (
                  <polygon
                    points="124,20 120.5,28 127.5,28"
                    fill={hud.threatArcs.length > 0 ? 'rgba(220, 38, 38, 0.72)' : 'rgba(153, 27, 27, 0.48)'}
                  />
                ) : (
                  <line
                    x1="124"
                    y1="26"
                    x2="124"
                    y2="32"
                    stroke="rgba(153, 27, 27, 0.36)"
                    strokeWidth="1.2"
                  />
                )}
              </g>
            );
          })}

          {/* Dynamic Enemy Proximity & Arterial Hit Claw Indicators */}
          {hud.threatArcs.map((arc, idx) => {
            const closeness = arc.closeness ?? arc.alpha;
            const isDangerClose = !arc.isHit && (closeness > 0.68 || Boolean(arc.isBoss));
            const halfSpan = arc.isHit
              ? 22
              : arc.isBoss
                ? 24
                : 12 + closeness * 11;
            const ringR = arc.isHit ? 82 : 95;
            const arcOpacity = Math.max(0.42, Math.min(1, arc.alpha));

            return (
              <g
                key={idx}
                opacity={arcOpacity}
                filter="url(#horror-ring-glow)"
                className={isDangerClose || arc.isHit ? 'animate-pulse' : undefined}
              >
                {/* Wide dark coagulated blood shadow halo */}
                <path
                  d={describeArc(124, 124, ringR, arc.angleDeg - halfSpan, arc.angleDeg + halfSpan)}
                  fill="none"
                  stroke={arc.isHit ? '#450a0a' : '#7f1d1d'}
                  strokeWidth={arc.isHit ? 14 : isDangerClose ? 11 : 8}
                  strokeLinecap="butt"
                  opacity={0.85}
                />
                {/* Primary vivid crimson threat arc */}
                <path
                  d={describeArc(124, 124, ringR, arc.angleDeg - halfSpan * 0.92, arc.angleDeg + halfSpan * 0.92)}
                  fill="none"
                  stroke={arc.isHit ? '#ef4444' : isDangerClose ? '#dc2626' : '#b91c1c'}
                  strokeWidth={arc.isHit ? 6.5 : isDangerClose ? 5 : 3.6}
                  strokeLinecap="round"
                />
                {/* Razor arterial inner vein glint */}
                <path
                  d={describeArc(124, 124, ringR, arc.angleDeg - halfSpan * 0.55, arc.angleDeg + halfSpan * 0.55)}
                  fill="none"
                  stroke={arc.isHit ? '#fecaca' : '#fca5a5'}
                  strokeWidth={arc.isHit ? 2 : 1.4}
                  strokeLinecap="round"
                  opacity={isDangerClose || arc.isHit ? 0.9 : 0.6}
                />

                {/* Outward-pointing serrated Horror Blood-Fang / Triple Claw Spikes */}
                {arc.isHit ? (
                  <g transform={`rotate(${arc.angleDeg} 124 124)`}>
                    <polygon points="124,22 117.5,40 130.5,40" fill="#ef4444" stroke="#450a0a" strokeWidth="1.2" />
                    <polygon points="111,30 107,43 116,41" fill="#dc2626" />
                    <polygon points="137,30 132,41 141,43" fill="#dc2626" />
                  </g>
                ) : (
                  <g transform={`rotate(${arc.angleDeg} 124 124)`}>
                    <polygon
                      points={
                        arc.isBoss
                          ? '124,4 115,27 124,22 133,27'
                          : isDangerClose
                            ? '124,8 117,27 124,23 131,27'
                            : '124,13 118.5,27 124,24 129.5,27'
                      }
                      fill={isDangerClose ? '#ef4444' : '#dc2626'}
                      stroke="#450a0a"
                      strokeWidth="1.2"
                    />
                    <polygon
                      points={isDangerClose ? '124,13 121.5,23 126.5,23' : '124,17 122.2,24 125.8,24'}
                      fill="#fecaca"
                      opacity={0.85}
                    />
                    {isDangerClose && (
                      <>
                        <polygon points="111,22 108,31 115,29" fill="#991b1b" />
                        <polygon points="137,22 133,29 140,31" fill="#991b1b" />
                      </>
                    )}
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      )}

      {/* Center Crosshair + Hitmarker + Kill Combo Popup */}
      {hud.screen === 'playing' && !customizingMobileHud && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
          <div style={{ transform: `scale(${uiScale.crosshairScale})`, transformOrigin: 'center center' }}>
            {(!hud.isAds || hud.thirdPerson) && (
              <div className={`relative transition-all duration-100 ${hud.isAds && hud.thirdPerson ? 'h-5 w-5' : 'h-7 w-7'}`}>
                <span className={`absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2 shadow-[0_0_2px_rgba(0,0,0,0.95)] ${hud.isAds ? 'bg-[#dfd9c3]' : 'bg-[#e4e1d6]/90'}`} />
                <span className={`absolute bottom-0 left-1/2 h-2 w-0.5 -translate-x-1/2 shadow-[0_0_2px_rgba(0,0,0,0.95)] ${hud.isAds ? 'bg-[#dfd9c3]' : 'bg-[#e4e1d6]/90'}`} />
                <span className={`absolute left-0 top-1/2 h-0.5 w-2 -translate-y-1/2 shadow-[0_0_2px_rgba(0,0,0,0.95)] ${hud.isAds ? 'bg-[#dfd9c3]' : 'bg-[#e4e1d6]/90'}`} />
                <span className={`absolute right-0 top-1/2 h-0.5 w-2 -translate-y-1/2 shadow-[0_0_2px_rgba(0,0,0,0.95)] ${hud.isAds ? 'bg-[#dfd9c3]' : 'bg-[#e4e1d6]/90'}`} />
                <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e4e1d6] shadow-[0_0_2px_rgba(0,0,0,0.95)]" />
              </div>
            )}

            {hud.hitMarker.active && (
              <div
                className={`absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 ${
                  hud.hitMarker.isHeadshot ? 'border-[#c95656]' : 'border-[#e4e1d6]'
                }`}
              />
            )}
          </div>

          {/* Accumulating Kill Point & Credit Counter Beside Crosshair */}
          {hud.comboPopup && (
            <div
              key={hud.comboPopup.key}
              className={`kill-pop fixed left-1/2 top-1/2 flex flex-col items-start whitespace-nowrap transition-opacity duration-200 ${
                hud.comboPopup.visible ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ transform: 'translate(32px, -50%)' }}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="font-display text-base font-black text-emerald-300"
                  style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}
                >
                  +${hud.comboPopup.credits.toLocaleString()}
                </span>
                {hud.comboPopup.mult > 1 && (
                  <span className="rounded border border-amber-400/50 bg-amber-400/20 px-1 py-0.5 font-display text-[10px] font-black text-amber-300">
                    {hud.comboPopup.mult}x
                  </span>
                )}
              </div>
              <div
                className="font-display text-xs font-black tracking-wide text-amber-300"
                style={{ textShadow: '0 2px 5px rgba(0,0,0,0.95)' }}
              >
                +{hud.comboPopup.score.toLocaleString()} PTS
                {hud.comboPopup.isHeadshot ? ' • HEADSHOT' : ''}
              </div>
              {hud.comboPopup.kills >= 2 && (
                <div
                  className="font-display text-[10px] font-bold tracking-wider text-rose-300"
                  style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
                >
                  {hud.comboPopup.kills} KILL STREAK
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* LOCAL SWAT DOWNED / ADMIN LAST STAND OVERLAY */}
      {hud.screen === 'playing' && !customizingMobileHud && hud.localDowned && (
        <div
          className={`${
            hud.allDownedAwaitingAdmin && hud.isAdminDev ? 'pointer-events-auto' : 'pointer-events-none'
          } fixed left-1/2 top-1/3 z-30 -translate-x-1/2 -translate-y-1/2`}
        >
          {hud.allDownedAwaitingAdmin && hud.isAdminDev ? (
            <div className="w-80 max-w-[92vw] border-2 border-amber-400/90 bg-[#0a0e11]/95 px-4 py-3.5 text-center shadow-2xl">
              <div className="font-mono text-xs font-bold uppercase tracking-widest text-amber-300">
                ADMIN LAST STAND
              </div>
              <div className="mt-1 text-xs font-semibold text-[#e4e1d6]/85">
                {hud.coop.inGame && hud.coop.players.length > 1
                  ? 'All SWAT officers are down. Revive before mission failure?'
                  : 'You are down. Use Admin Revive before mission failure?'}
              </div>
              <div className="mt-3 flex flex-col gap-2">
                {hud.coop.inGame && hud.coop.players.length > 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => engine?.devLastStandRevive(true)}
                      className="w-full cursor-pointer border border-[#4c7c66] bg-[#365b4a] px-3 py-2 font-mono text-xs font-bold tracking-wider text-[#f2efe4] transition hover:bg-[#b4d1c2]"
                    >
                      REVIVE FULL SQUAD (FULL HP)
                    </button>
                    <button
                      type="button"
                      onClick={() => engine?.devLastStandRevive(false)}
                      className="w-full cursor-pointer border border-amber-400 bg-amber-400 px-3 py-1.5 font-mono text-[11px] font-bold tracking-wider text-[#0a0e11] transition hover:bg-amber-300"
                    >
                      REVIVE SELF ONLY
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => engine?.devLastStandRevive(false)}
                    className="w-full cursor-pointer border border-[#4c7c66] bg-[#365b4a] px-3 py-2 font-mono text-xs font-bold tracking-wider text-[#f2efe4] transition hover:bg-[#b4d1c2]"
                  >
                    ADMIN REVIVE (FULL HP)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => engine?.devLastStandFailMission()}
                  className="w-full cursor-pointer border border-[#9e2222]/70 bg-[#8e1f1f]/15 px-3 py-1.5 font-mono text-[11px] font-bold tracking-wider text-[#e4e1d6] transition hover:bg-[#9e2222] hover:text-[#f2efe4]"
                >
                  FAIL MISSION
                </button>
              </div>
            </div>
          ) : (
            <div className="w-72 border-2 border-[#9e2222] bg-[#0a0e11]/95 px-4 py-2.5 text-center shadow-2xl">
              <div className="font-display text-base tracking-wider text-[#c95656]">
                {hud.allDownedAwaitingAdmin ? 'ALL OFFICERS DOWN' : 'OFFICER DOWN'}
              </div>
              <div className="mt-0.5 text-[11px] font-semibold text-[#e4e1d6]/85">
                {hud.revivedByProgress
                  ? `SWAT ${hud.revivedByProgress.byName} IS REVIVING YOU...`
                  : hud.allDownedAwaitingAdmin
                    ? 'Awaiting Admin Developer revive decision...'
                    : 'Awaiting SWAT teammate revive — hold still!'}
              </div>
              {hud.revivedByProgress && (
                <div className="mt-2 h-2 w-full overflow-hidden border border-[#9e2222]/30 bg-[#11171b]">
                  <div
                    className="h-full bg-[#4c7c66] transition-all duration-75"
                    style={{ width: `${Math.round(hud.revivedByProgress.progress * 100)}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MOBILE HUD (+ CUSTOMIZER) vs PC HUD */}
      {showMobileHud ? (
        <MobileHudLayer
          hud={hud}
          engine={engine}
          layout={mobileLayout}
          uiScale={uiScale}
          customizing={customizingMobileHud}
          onUpdateLayout={onUpdateMobileLayout}
          onUpdateUiScale={onUpdateUiScale}
          onOpenCustomizer={onOpenCustomizer}
          onCloseCustomizer={onCloseCustomizer}
          onBindRadar={onBindRadar}
          onRushWave={onRushWave}
          onOpenShop={onOpenShop}
          onOpenInventory={onOpenInventory}
          onOpenNpc={onOpenNpc}
          onToggleFlashlight={onToggleFlashlight}
          onToggleDocsCover={onToggleDocsCover}
          bannerToneCls={bannerToneCls}
        />
      ) : (
        <>
          {/* Top Left: Bio-Radar + Bounty + FPS */}
          <div
            className="fixed left-3 top-3 flex flex-col gap-2"
            style={{ transform: `scale(${uiScale.hudScale})`, transformOrigin: 'top left' }}
          >
            <div className="pointer-events-auto relative w-44 overflow-hidden border border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/92 shadow-[0_0_24px_rgba(158,34,34,0.16)]">
              <div className="flex items-center justify-between border-b border-[rgba(188,198,194,0.22)] bg-[#11171b] px-2 py-1">
                <span className="flex items-center gap-1 font-mono text-[9px] font-bold tracking-wider text-[#e4e1d6]">
                  <MapIcon className="h-2.5 w-2.5 text-[#c95656]" />
                  <span>MINIMAP</span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => engine?.toggleMinimapMode()}
                    title="Switch between Follow Radar and Full-Arena Overview"
                    className="cursor-pointer border border-[rgba(188,198,194,0.32)] bg-[#0a0e11] px-1.5 py-0.5 font-mono text-[8px] font-bold tracking-wider text-[#e4e1d6] transition hover:border-[#9e2222] hover:bg-[#8e1f1f] hover:text-[#f2efe4]"
                  >
                    {hud.minimapMode === 'full' ? 'FULL' : 'FOLLOW'}
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => engine?.toggleMinimapExpanded()}
                    title="Expand Full Tactical Map [TAB]"
                    className="cursor-pointer border border-[rgba(188,198,194,0.32)] bg-[#0a0e11] px-1 py-0.5 font-mono text-[8px] font-bold text-[#c95656] transition hover:border-[#9e2222] hover:bg-[#8e1f1f] hover:text-[#f2efe4]"
                  >
                    TAB
                  </button>
                </div>
              </div>
              <div
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => engine?.toggleMinimapExpanded()}
                title="Click or press [TAB] to toggle Full Tactical Map Overlay"
                className="relative h-40 w-full cursor-pointer p-1"
              >
                <canvas ref={onBindRadar} width={220} height={220} className="h-full w-full" />
                {hud.zombieClusterStats.clusterCount > 0 && (
                  <span className="pointer-events-none absolute right-2 top-2 border border-[#9e2222] bg-[#0a0e11]/94 px-1.5 py-0.5 font-mono text-[8px] font-bold text-[#e4e1d6] shadow">
                    {hud.zombieClusterStats.clusterCount} SWARM{hud.zombieClusterStats.clusterCount > 1 ? 'S' : ''} • MAX ×
                    {hud.zombieClusterStats.largestCluster}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between border-t border-[rgba(188,198,194,0.20)] bg-[#11171b] px-2 py-1 font-mono text-[8px] tabular-nums text-[#e4e1d6]/75">
                <span className="flex items-center gap-1 text-[#b4d1c2]">
                  <Compass className="h-2.5 w-2.5" />
                  {hud.playerCoords.heading}
                </span>
                <span>
                  X:{hud.playerCoords.x} Z:{hud.playerCoords.z}
                </span>
                <span className="text-[#c9be9e]">{hud.mapStage === 7 ? '228m' : '108m'}</span>
              </div>
            </div>

            {hud.bounty && (
              <div
                className={`w-56 border border-l-2 px-2.5 py-2 text-xs shadow-lg ${
                  hud.bounty.completed
                    ? 'border-[#4c7c66] border-l-[#4c7c66] bg-[#070a0c]/94'
                    : hud.bounty.failed
                      ? 'border-[#9e2222]/60 border-l-[#9e2222] bg-[#070a0c]/88 opacity-80'
                      : 'border-[rgba(165,176,172,0.28)] border-l-[#9e2222]/80 bg-[#070a0c]/94'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px] font-bold text-[#c95656]">
                  <span>{hud.coop.roomCode ? `SQUAD OBJECTIVE (W${hud.wave})` : `WAVE ${hud.wave} OBJECTIVE`}</span>
                  <span className="border border-[#b59c6b]/45 bg-[#11171b] px-1.5 py-0.5 tabular-nums text-[#d4c392]">
                    +${hud.bounty.reward.toLocaleString()}
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-semibold text-[#e4e1d6]">{hud.bounty.title}</div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#14191d]">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hud.bounty.completed
                        ? 'bg-[#4c7c66]'
                        : hud.bounty.failed
                          ? 'bg-[#9e2222]'
                          : 'bg-[#b59c6b]'
                    }`}
                    style={{
                      width: `${
                        hud.bounty.completed
                          ? 100
                          : hud.bounty.failed
                            ? 100
                            : hud.bounty.timeLeftSec !== undefined && hud.bounty.timeLimitSec
                              ? Math.max(4, Math.min(100, (hud.bounty.timeLeftSec / hud.bounty.timeLimitSec) * 100))
                              : Math.max(4, Math.min(100, (hud.bounty.progress / Math.max(1, hud.bounty.target)) * 100))
                      }%`,
                    }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between font-mono text-[10px]">
                  <span
                    className={`font-bold tabular-nums ${
                      hud.bounty.completed
                        ? 'text-[#b4d1c2]'
                        : hud.bounty.failed
                          ? 'text-[#c95656]'
                          : 'text-[#e4e1d6]/75'
                    }`}
                  >
                    {hud.bounty.completed
                      ? hud.bounty.winnerName
                        ? `WON BY ${hud.bounty.winnerName}`
                        : 'COMPLETED'
                      : hud.bounty.failed
                        ? 'FAILED'
                        : hud.bounty.timeLeftSec !== undefined
                          ? `${Math.ceil(hud.bounty.timeLeftSec)}s REMAINING`
                          : `${hud.bounty.progress} / ${hud.bounty.target}`}
                  </span>
                  {hud.comboCount >= 3 && (
                    <span className="font-bold text-amber-300">
                      COMBO {hud.comboCount} ({hud.comboMult}x)
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="w-fit border border-[rgba(165,176,172,0.22)] border-l-2 border-l-[#9e2222]/75 bg-[#070a0c]/92 px-2 py-0.5 font-mono text-[10px] tabular-nums text-[#d8d4c8]/70">
              {hud.fps} FPS • {MAP_NAMES[hud.mapStage]}
            </div>
          </div>

          {/* Top Center: Wave / Infected / Scrap + Boss Bar + Banner */}
          <div
            className="fixed left-1/2 top-3 flex -translate-x-1/2 flex-col items-center gap-2"
            style={{ transform: `scale(${uiScale.hudScale})`, transformOrigin: 'top center' }}
          >
            <div className="flex items-center gap-4 border border-[rgba(165,176,172,0.28)] border-b-2 border-b-[#9e2222]/70 bg-[#070a0c]/94 px-5 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.75)]">
              <div className="text-center">
                <div className="font-mono text-[9px] font-bold tracking-[0.18em] text-[#e4e1d6]/50">WAVE</div>
                <div className="font-display text-xl leading-tight text-[#dfd9c3]">{hud.wave}</div>
              </div>
              <div className="h-7 w-px bg-[rgba(165,176,172,0.18)]" />
              <div className="text-center">
                <div className="font-mono text-[9px] font-bold tracking-[0.18em] text-[#e4e1d6]/50">INFECTED</div>
                <div className="font-display text-xl leading-tight text-[#c95656]">{hud.zombiesRemaining}</div>
              </div>
              <div className="h-7 w-px bg-[rgba(165,176,172,0.18)]" />
              <div className="text-center">
                <div className="font-mono text-[9px] font-bold tracking-[0.18em] text-[#e4e1d6]/50">SCRAP</div>
                <div className="font-display text-xl leading-tight text-[#d4c392]">${hud.credits.toLocaleString()}</div>
              </div>
              <div className="h-7 w-px bg-[rgba(165,176,172,0.18)]" />
              <div className="text-center">
                <div className="font-mono text-[9px] font-bold tracking-[0.18em] text-[#e4e1d6]/50">SCORE</div>
                <div className="font-display text-lg leading-tight text-[#e4e1d6]/90">{hud.score.toLocaleString()}</div>
              </div>
              <div className="h-7 w-px bg-[rgba(165,176,172,0.18)]" />
              <div className="text-center">
                <div className="font-mono text-[9px] font-bold tracking-[0.18em] text-amber-300/70">TEAM</div>
                <div className="font-display text-xl leading-tight text-amber-300">{hud.teamPoints.toLocaleString()}</div>
              </div>
            </div>

            {/* Active Power-Up Timers */}
            {(hud.rapidFireTimer > 0 || hud.instaKillTimer > 0 || hud.doubleCreditsTimer > 0) && (
              <div className="flex gap-2">
                {hud.rapidFireTimer > 0 && (
                  <span className="border border-[#7aa094]/70 bg-[#070a0c]/95 px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#b4d1c2]">
                    OVERDRIVE {hud.rapidFireTimer.toFixed(1)}s
                  </span>
                )}
                {hud.instaKillTimer > 0 && (
                  <span className="border border-[#9e2222] bg-[#070a0c]/95 px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#c95656]">
                    LETHAL ROUNDS {hud.instaKillTimer.toFixed(1)}s
                  </span>
                )}
                {hud.doubleCreditsTimer > 0 && (
                  <span className="border border-[#b59c6b]/70 bg-[#070a0c]/95 px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#dfd9c3]">
                    2X SCRAP {hud.doubleCreditsTimer.toFixed(1)}s
                  </span>
                )}
              </div>
            )}

            {/* New Map 10s Preparation Countdown */}
            {hud.mapPrepTimer > 0 && (() => {
              const pct = Math.max(0, Math.min(100, (hud.mapPrepTimer / MAP_PREP_DURATION_SEC) * 100));
              const urgent = hud.mapPrepTimer <= 3;
              return (
                <div
                  className={`pointer-events-auto w-[23rem] max-w-[92vw] border bg-[#0a0e11]/95 px-3.5 py-2 shadow-lg ${
                    urgent
                      ? 'warn-flash border-[#9e2222] shadow-[0_0_24px_rgba(158,34,34,0.50)]'
                      : 'border-[#dfd9c3]/45 shadow-[0_0_22px_rgba(0,0,0,0.75)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <span
                      className={`flex min-w-0 flex-1 items-center gap-1.5 font-mono text-[11px] font-bold tracking-[0.06em] ${
                        urgent ? 'text-[#c95656]' : 'text-[#dfd9c3]'
                      }`}
                    >
                      <Timer className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        SECTOR {hud.mapStage} PREP // {MAP_NAMES[hud.mapStage].toUpperCase()}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-display text-lg leading-none tabular-nums ${
                        urgent ? 'text-[#c95656]' : 'text-[#e4e1d6]'
                      }`}
                    >
                      {hud.mapPrepTimer.toFixed(1)}s
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[10px] text-[#e4e1d6]/72">
                    <span className="truncate">Deploy Turrets, Mines &amp; Armory [B]</span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={() => engine?.triggerBatchRush()}
                      className="shrink-0 cursor-pointer border border-[#dfd9c3]/50 bg-[#182026] px-2 py-0.5 text-[9px] font-bold text-[#dfd9c3] transition hover:bg-[#dfd9c3] hover:text-[#0a0e11]"
                    >
                      START NOW [K]
                    </button>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                    <div
                      className={`h-full transition-all duration-100 ${urgent ? 'bg-[#9e2222]' : 'bg-[#dfd9c3]/75'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })()}

            {/* Active Random Event Banner (Every 5 Waves) */}
            {hud.randomEvent && hud.randomEvent.timer > 0 && (() => {
              const evtDef = RANDOM_EVENTS[hud.randomEvent.id];
              const pct = Math.max(0, Math.min(100, (hud.randomEvent.timer / Math.max(1, hud.randomEvent.duration)) * 100));
              const themeClass =
                evtDef.accentColor === 'cyan'
                  ? 'border-cyan-400/80 bg-[#0a0e11]/95 text-cyan-200'
                  : evtDef.accentColor === 'amber'
                    ? 'border-amber-400/80 bg-[#0a0e11]/95 text-amber-200'
                    : evtDef.accentColor === 'emerald'
                      ? 'border-[#4c7c66] bg-[#0a0e11]/95 text-[#b4d1c2]'
                      : 'border-fuchsia-400/80 bg-[#0a0e11]/95 text-fuchsia-200';
              const barClass =
                evtDef.accentColor === 'cyan'
                  ? 'bg-cyan-400'
                  : evtDef.accentColor === 'amber'
                    ? 'bg-amber-400'
                    : evtDef.accentColor === 'emerald'
                      ? 'bg-[#4c7c66]'
                      : 'bg-fuchsia-400';
              return (
                <div className={`w-80 border px-3 py-1.5 shadow-lg ${themeClass}`}>
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-bold">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>RANDOM EVENT: {evtDef.name}</span>
                    </span>
                    <span className="tabular-nums text-xs">{hud.randomEvent.timer.toFixed(1)}s</span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-[#e4e1d6]/80">{evtDef.summary}</div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden bg-[#182026]">
                    <div className={`h-full transition-all duration-100 ${barClass}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })()}

            {/* Boss Health Bar(s) — supports Dual Boss Waves on Wave 51+ */}
            {(() => {
              const activeBosses =
                hud.bosses && hud.bosses.length > 0
                  ? hud.bosses
                  : hud.boss
                    ? [{ id: 0, ...hud.boss }]
                    : [];
              if (activeBosses.length === 0) return null;
              return (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {activeBosses.map((b) => (
                    <div
                      key={b.id}
                      className={`${activeBosses.length > 1 ? 'w-64' : 'w-80'} border border-[#9e2222] bg-[#0a0e11]/95 px-3 py-1.5 shadow-lg`}
                    >
                      <div className="flex items-center justify-between font-mono text-[11px] font-bold text-[#e4e1d6]">
                        <span className="truncate text-[#c95656]">
                          {b.name} {b.enraged ? '• ENRAGED' : ''}
                        </span>
                        <span className="ml-2 shrink-0 tabular-nums">
                          {b.hp.toLocaleString()} / {b.maxHp.toLocaleString()}
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden bg-[#182026]">
                        <div
                          className="h-full bg-[#9e2222] transition-all duration-100"
                          style={{ width: `${(b.hp / Math.max(1, b.maxHp)) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            {isLowHealth && (
              <div className="warn-flash border-2 border-[#9e2222] bg-[#0a0e11]/95 px-4 py-1.5 text-center shadow-[0_0_20px_rgba(158,34,34,0.55)]">
                <div className="font-mono text-xs font-bold tracking-wider text-[#e4e1d6]">
                  LOW HEALTH ({hud.hp} / {hud.maxHp} HP) — USE MEDKIT IN ARMORY [B]
                </div>
              </div>
            )}

            {isOutOfStamina && (
              <div className="warn-flash border-2 border-orange-500 bg-[#0a0e11]/95 px-4 py-1.5 text-center shadow-[0_0_20px_rgba(249,115,22,0.5)]">
                <div className="font-mono text-xs font-bold tracking-wider text-orange-200">
                  OUT OF STAMINA ({Math.round(hud.stamina)}%) — RECOVERING BREATH
                </div>
              </div>
            )}

            {isLowStamina && (
              <div className="warn-flash border border-amber-400 bg-[#0a0e11]/94 px-4 py-1.5 text-center">
                <div className="font-mono text-xs font-bold tracking-wider text-amber-200">
                  LOW STAMINA ({Math.round(hud.stamina)}%) — RELEASE SHIFT TO RECOVER
                </div>
              </div>
            )}

            {outOfAmmo && (
              <div className="warn-flash border border-amber-400 bg-[#0a0e11]/95 px-4 py-1 text-center shadow-lg">
                <div className="font-mono text-xs font-bold tracking-wider text-amber-200">
                  OUT OF AMMO ({curWep.shortName}) — SWITCH WEAPON OR BUY AMMO [B]
                </div>
              </div>
            )}

            {hud.banner && (
              <div className={`border bg-[#0a0e11]/94 px-4 py-1.5 text-center shadow-lg ${bannerToneCls}`}>
                <div className="font-display text-sm tracking-wider">{hud.banner.title}</div>
                <div className="font-mono text-[11px] text-[#e4e1d6]/75">{hud.banner.subtitle}</div>
              </div>
            )}

            {hud.toast && (
              <div className="border border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/94 px-3 py-1 font-mono text-xs font-bold text-[#e4e1d6]">
                {hud.toast}
              </div>
            )}
          </div>

          {/* Top Right: Utility Stack (Armory, Pause, Flashlight, Cam, Inspect, Docs, Rush) */}
          <div
            className="pointer-events-auto fixed right-3 top-3 flex w-48 flex-col gap-1.5 text-[11px]"
            style={{ transform: `scale(${uiScale.hudScale})`, transformOrigin: 'top right' }}
          >
            <div className="flex gap-1.5">
              <button
                onClick={onOpenShop}
                className="flex-1 cursor-pointer border border-[#9e2222] bg-[#8e1f1f] py-1 font-mono text-[10px] font-bold tracking-wider text-[#f2efe4] transition hover:bg-[#a62626]"
              >
                ARMORY [B]
              </button>
              <button
                type="button"
                onClick={() => engine?.togglePause()}
                title="Pause Match [P / Esc]"
                className="cursor-pointer border border-[rgba(188,198,194,0.32)] bg-[#0a0e11]/92 px-2.5 py-1 font-mono text-[10px] font-bold text-[#e4e1d6] transition hover:border-[#9e2222] hover:bg-[#11171b]"
              >
                [P]
              </button>
            </div>

            <button
              onClick={onToggleFlashlight}
              className={`cursor-pointer border px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider transition ${
                hud.flashlightOn
                  ? 'border-[#b59c6b]/65 bg-[#11171b]/94 text-[#dfd9c3] hover:bg-[#182026]'
                  : 'border-[rgba(165,176,172,0.22)] bg-[#070a0c]/92 text-[#e4e1d6]/60 hover:border-[#9e2222] hover:text-[#e4e1d6]'
              }`}
            >
              [L] FLASHLIGHT: {hud.flashlightOn ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => engine?.toggleThirdPerson()}
              className={`cursor-pointer border px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider transition ${
                hud.thirdPerson
                  ? 'border-[#9e2222] bg-[#9e2222]/20 text-[#e4e1d6] hover:bg-[#9e2222]/30'
                  : 'border-[rgba(188,198,194,0.25)] bg-[#0a0e11]/92 text-[#e4e1d6]/65 hover:border-[#9e2222] hover:text-[#e4e1d6]'
              }`}
            >
              [F5] SWAT CAM: {hud.thirdPerson ? '3RD' : '1ST'}
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => engine?.inspectWeapon()}
              className={`flex cursor-pointer items-center justify-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider transition ${
                hud.inspectingWeapon
                  ? 'border-[#4c7c66] bg-[#4c7c66]/20 text-[#b4d1c2]'
                  : 'border-[rgba(188,198,194,0.25)] bg-[#0a0e11]/92 text-[#e4e1d6]/85 hover:border-[#9e2222] hover:text-[#e4e1d6]'
              }`}
            >
              <Search className="h-3 w-3 text-[#c95656]" />
              <span>{hud.inspectingWeapon ? 'INSPECTING...' : '[I] INSPECT WEAPON'}</span>
            </button>

            <button
              onClick={onToggleDocsCover}
              className="cursor-pointer border border-[rgba(188,198,194,0.25)] bg-[#0a0e11]/92 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-[#e4e1d6]/85 transition hover:border-[#9e2222] hover:bg-[#11171b]"
            >
              [2×O] DOCS COVER
            </button>

            {hud.isAdminDev && (
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => engine?.devTogglePanel(true)}
                className="flex cursor-pointer items-center justify-center gap-1.5 border border-amber-400/85 bg-[#11171b]/95 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.22)] transition hover:bg-amber-400/20"
              >
                <Crown className="h-3 w-3 text-amber-300" />
                <span>[F9] ADMIN DEV</span>
              </button>
            )}

            {hud.autoRushEnabled ? (
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => engine?.setAutoRushEnabled(false)}
                className="flex cursor-pointer items-center justify-center gap-1.5 border border-amber-400/90 bg-amber-950/90 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-amber-100 shadow-[0_0_14px_rgba(245,158,11,0.28)] transition hover:bg-amber-900/90"
              >
                <ShieldAlert className="h-3 w-3 text-amber-300" />
                <span>AUTO-RUSH: ON [K]</span>
              </button>
            ) : (
              hud.queuedToSpawn > 0 && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (engine) engine.setRushButtonHeld(true);
                    else onRushWave();
                  }}
                  onMouseUp={() => engine?.setRushButtonHeld(false)}
                  onMouseLeave={() => engine?.setRushButtonHeld(false)}
                  className="cursor-pointer border border-[#9e2222] bg-[#1a2228]/94 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-[#e4e1d6] transition hover:bg-[#8e1f1f] hover:text-[#f2efe4]"
                >
                  [K] RUSH (+{Math.min(30, hud.queuedToSpawn)}) · HOLD 5s AUTO
                </button>
              )
            )}
          </div>

          {/* Contextual Center-Bottom Prompts: Railgun Charge, Hold-K Auto-Rush, Door, Mystery Box, NPC Revive */}
          <div
            className="fixed bottom-[142px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5"
            style={{ transform: `scale(${uiScale.hudScale})`, transformOrigin: 'bottom center' }}
          >
            {!hud.autoRushEnabled && hud.autoRushHoldProgress > 0.01 && (
              <div className="w-64 border border-amber-400/85 bg-[#0a0e11]/95 px-3 py-1.5">
                <div className="flex justify-between font-mono text-[10px] font-bold text-amber-200">
                  <span>HOLD [K] FOR AUTO-RUSH</span>
                  <span className="tabular-nums">{(hud.autoRushHoldProgress * 5).toFixed(1)}s / 5.0s</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden bg-[#182026]">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.min(100, Math.round(hud.autoRushHoldProgress * 100))}%` }}
                  />
                </div>
              </div>
            )}

            {hud.currentWeapon === 'railgun' && hud.railgunCharge > 0.01 && (
              <div className="w-56 border border-cyan-400/80 bg-[#0a0e11]/94 px-3 py-1.5">
                <div className="flex justify-between font-mono text-[10px] font-bold text-cyan-300">
                  <span>ARC-9 PLASMA CHARGE</span>
                  <span className="tabular-nums">{Math.round(hud.railgunCharge * 100)}%</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden bg-[#182026]">
                  <div className="h-full bg-cyan-400" style={{ width: `${hud.railgunCharge * 100}%` }} />
                </div>
              </div>
            )}

            {hud.npc.nearDowned && (
              <div className="border border-[#9e2222] bg-[#0a0e11]/95 px-3.5 py-1.5 text-center font-mono text-xs font-bold text-[#e4e1d6]">
                Hold [H] to Revive Squad Mate ($5,000) — {Math.round(hud.npc.reviveProgress * 100)}%
              </div>
            )}

            {hud.reviveTeammatePrompt && (
              <div className="border border-[#4c7c66] bg-[#0a0e11]/95 px-3.5 py-1.5 text-center font-mono text-xs font-bold text-[#b4d1c2]">
                Hold [H] to Revive SWAT {hud.reviveTeammatePrompt.name} — {Math.round(hud.reviveTeammatePrompt.progress * 100)}%
              </div>
            )}

            {hud.zipLinePrompt && (
              <div className="border border-amber-400/85 bg-[#0a0e11]/95 px-3.5 py-1.5 text-center text-xs shadow-lg">
                <div className="font-mono text-[11px] font-bold text-amber-300">
                  {hud.zipLinePrompt.riding
                    ? `RIDING ZIP-LINE • ${hud.zipLinePrompt.label.toUpperCase()}`
                    : `AERIAL ZIP-LINE • ${hud.zipLinePrompt.label.toUpperCase()}`}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[#e4e1d6]/85">
                  {hud.zipLinePrompt.riding
                    ? '[SPACE] or [E] Drop Off Early • Free Aim & Fire Enabled'
                    : '[E] Latch & Ride Across Sector'}
                </div>
              </div>
            )}

            {hud.trapPrompt && (
              <div
                className={`min-w-[260px] border bg-[#0a0e11]/95 px-3.5 py-1.5 text-center text-xs shadow-lg ${
                  hud.trapPrompt.cooldownTimer > 0 || hud.trapPrompt.globalCooldown > 0
                    ? 'border-amber-400/80'
                    : hud.trapPrompt.kind === 'flame'
                      ? 'border-[#9e2222]'
                      : hud.trapPrompt.kind === 'cryo'
                        ? 'border-cyan-300/85'
                        : 'border-amber-300/85'
                }`}
              >
                <div
                  className={`font-mono text-[11px] font-bold ${
                    hud.trapPrompt.cooldownTimer > 0 || hud.trapPrompt.globalCooldown > 0
                      ? 'text-amber-300'
                      : hud.trapPrompt.kind === 'flame'
                        ? 'text-[#c95656]'
                        : hud.trapPrompt.kind === 'cryo'
                          ? 'text-cyan-200'
                          : 'text-amber-200'
                  }`}
                >
                  {hud.trapPrompt.name.toUpperCase()} ({hud.trapPrompt.kind.toUpperCase()} TRAP)
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[#e4e1d6]/85">
                  {hud.trapPrompt.activeTimer > 0
                    ? `ACTIVE — ${Math.ceil(hud.trapPrompt.activeTimer)}s / ${hud.trapPrompt.activeMax}s`
                    : hud.trapPrompt.cooldownTimer > 0
                      ? `ON COOLDOWN — Recharging (${Math.ceil(hud.trapPrompt.cooldownTimer)}s / ${hud.trapPrompt.cooldownMax}s)`
                      : hud.trapPrompt.globalCooldown > 0
                        ? `TRAP GRID COOLING — Ready in ${Math.ceil(hud.trapPrompt.globalCooldown)}s`
                        : `[E] Activate Hazard Trap (${hud.trapPrompt.cost > 0 ? `$${hud.trapPrompt.cost.toLocaleString()}` : 'FREE'}) • ${hud.trapPrompt.activeMax}s / ${hud.trapPrompt.cooldownMax}s CD`}
                </div>
                {(hud.trapPrompt.activeTimer > 0 || hud.trapPrompt.cooldownTimer > 0) && (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                    <div
                      className={hud.trapPrompt.activeTimer > 0 ? 'h-full bg-[#4c7c66]' : 'h-full bg-amber-400'}
                      style={{
                        width: `${Math.round(
                          hud.trapPrompt.activeTimer > 0
                            ? (hud.trapPrompt.activeTimer / Math.max(1, hud.trapPrompt.activeMax)) * 100
                            : (1 - hud.trapPrompt.cooldownTimer / Math.max(1, hud.trapPrompt.cooldownMax)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {!hud.trapPrompt && hud.trapStatuses.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {hud.trapStatuses.map((ts) => {
                  const active = ts.activeTimer > 0;
                  const pct = Math.round(
                    active
                      ? (ts.activeTimer / Math.max(1, ts.activeMax)) * 100
                      : (1 - ts.cooldownTimer / Math.max(1, ts.cooldownMax)) * 100
                  );
                  return (
                    <div
                      key={ts.id}
                      className={`min-w-[165px] border bg-[#0a0e11]/92 px-2.5 py-1 text-[10px] shadow ${
                        active ? 'border-[#4c7c66] text-[#b4d1c2]' : 'border-amber-400/70 text-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono font-bold">
                        <span className="truncate">{ts.name.toUpperCase()}</span>
                        <span className="tabular-nums">
                          {active ? `${Math.ceil(ts.activeTimer)}s` : `CD ${Math.ceil(ts.cooldownTimer)}s`}
                        </span>
                      </div>
                      <div className="mt-0.5 h-1 w-full overflow-hidden bg-[#182026]">
                        <div
                          className={active ? 'h-full bg-[#4c7c66]' : 'h-full bg-amber-400'}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {hud.healingTurretPrompt && (
              <div className="border border-[#4c7c66] bg-[#0a0e11]/95 px-3.5 py-1.5 text-center text-xs">
                <div className="font-mono text-[11px] font-bold text-[#b4d1c2]">
                  HEALING TURRET • HP {hud.healingTurretPrompt.hp}/{hud.healingTurretPrompt.maxHp}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[#e4e1d6]/85">
                  {hud.healingTurretPrompt.repairCost > 0
                    ? `[E] Repair Healing Turret ($${hud.healingTurretPrompt.repairCost.toLocaleString()})`
                    : 'Healing Turret Active • Max Integrity (1,000 HP)'}
                </div>
              </div>
            )}

            {hud.doorPrompt && (
              <div className="border border-[#9e2222]/85 bg-[#0a0e11]/95 px-3.5 py-1.5 text-center text-xs">
                <div className="font-mono text-[11px] font-bold text-[#c95656]">
                  {hud.doorPrompt.name} DOOR (Lv.{hud.doorPrompt.level}) • HP {hud.doorPrompt.hp}/{hud.doorPrompt.maxHp}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[#e4e1d6]/85">
                  {hud.doorPrompt.isBroken
                    ? `[E] Rebuild Door ($${hud.doorPrompt.repairCost})`
                    : `[E] ${hud.doorPrompt.isOpen ? 'Close' : 'Open'} Door${
                        hud.doorPrompt.level < 5 ? `  •  [U] Upgrade Lv.${hud.doorPrompt.level + 1} ($${hud.doorPrompt.upgradeCost})` : '  •  MAX LV'
                      }`}
                </div>
              </div>
            )}

            {hud.mysteryPrompt && (
              <div className="border border-amber-400/85 bg-[#0a0e11]/95 px-3.5 py-1.5 text-center font-mono text-xs font-bold text-amber-200">
                {hud.mysteryPrompt.rolling
                  ? 'Mystery Box Rolling...'
                  : hud.mysteryPrompt.cooldownWaves > 0
                    ? `Mystery Box Recharging (${hud.mysteryPrompt.cooldownWaves} waves left)`
                    : `[Y] Open Mystery Box ($${hud.mysteryPrompt.cost.toLocaleString()})`}
              </div>
            )}

            {!hud.pointerLocked && (
              <div className="border border-[rgba(188,198,194,0.24)] bg-[#0a0e11]/90 px-3 py-0.5 font-mono text-[10px] text-[#e4e1d6]/75">
                Click viewport to lock mouse aim • [P] Pause • [B] Armory
              </div>
            )}
          </div>

          {/* Bottom Left: Co-op Squad Chat + SWAT Squad + NPC Squad Mate + Player Vitality */}
          <div
            className="fixed bottom-3 left-3 flex w-64 flex-col gap-2"
            style={{ transform: `scale(${uiScale.hudScale})`, transformOrigin: 'bottom left' }}
          >
            {hud.coop.roomCode && (
              <CoopChat
                messages={hud.coopChat}
                roomCode={hud.coop.roomCode}
                selfId={hud.coop.selfId}
                engine={engine}
                variant="hud-pc"
                disabled={hud.screen !== 'playing'}
              />
            )}

            {hud.coop.roomCode && (
              <div className="border border-[rgba(188,198,194,0.35)] bg-[#0a0e11]/92 p-2.5 shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold tracking-wider text-[#c95656]">
                    SWAT SQUAD • {hud.coop.roomCode}
                  </span>
                  <span className="font-mono text-[10px] font-bold tabular-nums text-[#e4e1d6]/75">
                    {hud.coop.players.length}/4
                  </span>
                </div>
                {hud.coop.players.filter((p) => p.id !== hud.coop.selfId).length === 0 ? (
                  <div className="mt-1 font-mono text-[10px] text-[#e4e1d6]/55">
                    Waiting for squadmates to join code <span className="font-bold text-amber-300">{hud.coop.roomCode}</span>
                  </div>
                ) : (
                  <div className="mt-1.5 space-y-1.5">
                    {hud.coop.players
                      .filter((p) => p.id !== hud.coop.selfId)
                      .map((p) => {
                        const pPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
                        const pAdmin = isAdminDeveloper(p.name);
                        const pTester = !pAdmin && isTesterPlayer(p.name);
                        return (
                          <div key={p.id}>
                            <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                              <span className="flex min-w-0 items-center gap-1.5 truncate text-[#e4e1d6]">
                                <span
                                  className="h-2 w-2 shrink-0 border border-white/40"
                                  style={{ backgroundColor: `#${p.badgeColor.toString(16).padStart(6, '0')}` }}
                                />
                                <span
                                  className={`truncate ${
                                    pAdmin ? 'font-bold text-amber-200' : pTester ? 'font-bold text-purple-200' : ''
                                  }`}
                                >
                                  {p.name}
                                </span>
                                {pAdmin && (
                                  <>
                                    <span className="shrink-0 text-[#e4e1d6]/40">•</span>
                                    <AdminDevBadge size="xs" />
                                  </>
                                )}
                                {pTester && (
                                  <>
                                    <span className="shrink-0 text-[#e4e1d6]/40">•</span>
                                    <TesterBadge size="xs" />
                                  </>
                                )}
                                <PlayerTitleBadges
                                  titleIds={p.titleIds}
                                  legacyTitleId={p.titleId}
                                  size="xs"
                                  dotClassName="shrink-0 text-[#e4e1d6]/40"
                                />
                              </span>
                              <span
                                className={`shrink-0 font-mono text-[9px] tabular-nums ${
                                  p.downed ? 'text-[#c95656]' : p.alive ? 'text-[#b4d1c2]' : 'text-[#e4e1d6]/40'
                                }`}
                              >
                                {p.downed ? 'DOWNED' : p.alive ? `${p.hp}/${p.maxHp} • ${WEAPONS[p.weapon].shortName}` : 'KIA'}
                              </span>
                            </div>
                            <div className="mt-0.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                              <div
                                className={`h-full transition-all duration-100 ${p.downed ? 'bg-[#9e2222]' : 'bg-[#4c7c66]'}`}
                                style={{ width: `${pPct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {hud.npc.unlocked && (
              <div className="border border-[rgba(188,198,194,0.35)] bg-[#0a0e11]/92 p-2.5 shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold tracking-wider text-[#e4e1d6]">SQUAD MATE</span>
                  <span
                    className={`font-mono text-[10px] font-bold ${
                      hud.npc.downed
                        ? 'text-[#c95656]'
                        : hud.npc.isReloading
                          ? 'text-amber-300'
                          : hud.npc.holdPosition
                            ? 'text-amber-200'
                            : 'text-[#b4d1c2]'
                    }`}
                  >
                    {hud.npc.downed
                      ? 'DOWNED'
                      : hud.npc.isReloading
                        ? 'RELOADING'
                        : hud.npc.holdPosition
                          ? 'HOLD'
                          : 'FOLLOW'}
                  </span>
                </div>

                <div className="mt-1.5 flex items-baseline justify-between font-mono text-[10px] font-bold">
                  <span className="text-[#e4e1d6]/55">HP</span>
                  <span className="tabular-nums text-[#e4e1d6]">
                    {hud.npc.hp} <span className="text-[#e4e1d6]/50">/ {hud.npc.maxHp}</span>
                  </span>
                </div>
                <div className="mt-0.5 h-2 w-full overflow-hidden bg-[#182026]">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.npc.downed || hud.npc.hp / Math.max(1, hud.npc.maxHp) < 0.3 ? 'bg-[#9e2222]' : 'bg-[#4c7c66]'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, (hud.npc.hp / Math.max(1, hud.npc.maxHp)) * 100))}%` }}
                  />
                </div>

                <div className="mt-1.5 flex items-baseline justify-between font-mono text-[10px] font-bold">
                  <span className="text-[#e4e1d6]/55">ARMOR</span>
                  <span className="tabular-nums text-[#e4e1d6]/85">
                    {hud.npc.armor} <span className="text-[#e4e1d6]/50">/ {hud.npc.maxArmor}</span>
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                  <div
                    className="h-full bg-[#e4e1d6]/75 transition-all duration-100"
                    style={{ width: `${Math.max(0, Math.min(100, (hud.npc.armor / Math.max(1, hud.npc.maxArmor)) * 100))}%` }}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] font-bold">
                  <span className="text-[#e4e1d6]/75">{WEAPONS[hud.npc.equippedId].shortName}</span>
                  <span className={`tabular-nums ${hud.npc.isReloading ? 'text-amber-300' : 'text-[#e4e1d6]'}`}>
                    {hud.npc.isReloading ? 'RELOADING...' : `${hud.npc.magAmmo} / ${hud.npc.magSize}`}
                  </span>
                </div>
                {hud.npc.isReloading && (
                  <div className="mt-1 h-1 w-full overflow-hidden bg-[#182026]">
                    <div
                      className="h-full bg-amber-400 transition-all duration-75"
                      style={{ width: `${Math.round(hud.npc.reloadProgress * 100)}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {!hud.coop.roomCode && (
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={onOpenNpc}
                className="pointer-events-auto flex w-full cursor-pointer items-center justify-between border border-[rgba(188,198,194,0.35)] bg-[#0a0e11]/92 px-3 py-1.5 font-mono text-[10px] font-bold tracking-wider text-[#e4e1d6] shadow-lg transition hover:border-[#9e2222] hover:bg-[#11171b]"
              >
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[#c95656]" />
                  <span>SQUAD MATE</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className={`font-mono text-[10px] font-bold ${
                      hud.npc.downed
                        ? 'text-[#c95656]'
                        : hud.npc.unlocked
                          ? hud.npc.holdPosition
                            ? 'text-amber-300'
                            : 'text-[#b4d1c2]'
                          : 'text-amber-300'
                    }`}
                  >
                    {hud.npc.downed
                      ? 'DOWNED'
                      : hud.npc.unlocked
                        ? hud.npc.holdPosition
                          ? 'HOLD'
                          : 'FOLLOW'
                        : 'HIRE'}
                  </span>
                  <kbd className="border border-[rgba(188,198,194,0.32)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#e4e1d6]">
                    N
                  </kbd>
                </span>
              </button>
            )}

            <div
              className={`border border-l-2 bg-[#070a0c]/94 p-3 shadow-[0_8px_24px_rgba(0,0,0,0.75)] ${
                isLowHealth
                  ? 'warn-flash border-[#9e2222] border-l-[#c95656] shadow-[0_0_18px_rgba(158,34,34,0.55)]'
                  : isAdminDeveloper(hud.coop.selfName)
                    ? 'border-[#b59c6b]/70 border-l-[#d4c392]'
                    : isTesterPlayer(hud.coop.selfName)
                      ? 'border-[#7e6a99]/70 border-l-[#a591bf]'
                      : 'border-[rgba(165,176,172,0.28)] border-l-[#9e2222]/80'
              }`}
            >
              {(isAdminDeveloper(hud.coop.selfName) ||
                isTesterPlayer(hud.coop.selfName) ||
                sanitizePlayerTitles(hud.equippedTitles, hud.equippedTitle).length > 0 ||
                hud.devFlight ||
                hud.abilityFlightActive ||
                hud.devZeroCooldowns ||
                hud.devInfiniteAmmo ||
                hud.devOneHitKill ||
                hud.devNoclip ||
                hud.devFreezeZombies ||
                hud.devSpeedMult > 1) && (
                <div
                  className={`mb-2 space-y-1 border-b pb-1.5 ${
                    isTesterPlayer(hud.coop.selfName) && !isAdminDeveloper(hud.coop.selfName)
                      ? 'border-[#7e6a99]/35'
                      : isAdminDeveloper(hud.coop.selfName)
                        ? 'border-[#b59c6b]/35'
                        : 'border-[rgba(165,176,172,0.18)]'
                  }`}
                >
                  {(isAdminDeveloper(hud.coop.selfName) ||
                    isTesterPlayer(hud.coop.selfName) ||
                    sanitizePlayerTitles(hud.equippedTitles, hud.equippedTitle).length > 0) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`truncate font-mono text-[11px] font-bold tracking-wide ${
                          isAdminDeveloper(hud.coop.selfName)
                            ? 'text-[#dfd9c3]'
                            : isTesterPlayer(hud.coop.selfName)
                              ? 'text-[#c2b2d6]'
                              : 'text-[#e4e1d6]'
                        }`}
                      >
                        {hud.coop.selfName}
                      </span>
                      {isAdminDeveloper(hud.coop.selfName) && (
                        <>
                          <span className="shrink-0 text-[10px] text-[#e4e1d6]/40">•</span>
                          <AdminDevBadge size="xs" />
                        </>
                      )}
                      {!isAdminDeveloper(hud.coop.selfName) && isTesterPlayer(hud.coop.selfName) && (
                        <>
                          <span className="shrink-0 text-[10px] text-[#e4e1d6]/40">•</span>
                          <TesterBadge size="xs" />
                        </>
                      )}
                      <PlayerTitleBadges
                        titleIds={hud.equippedTitles}
                        legacyTitleId={hud.equippedTitle}
                        size="xs"
                        dotClassName="shrink-0 text-[10px] text-[#e4e1d6]/40"
                      />
                    </div>
                  )}
                  {(hud.devFlight ||
                    hud.abilityFlightActive ||
                    hud.devZeroCooldowns ||
                    hud.devInfiniteAmmo ||
                    hud.devOneHitKill ||
                    hud.devNoclip ||
                    hud.devFreezeZombies ||
                    hud.devSpeedMult > 1) && (
                    <div className="flex flex-wrap gap-1 pt-0.5 font-mono text-[8px] font-bold">
                      {(hud.devFlight || hud.abilityFlightActive) && (
                        <span className="border border-[#7aa094]/50 bg-[#11171b] px-1 py-0.5 text-[#b4d1c2]">
                          {hud.devFlight
                            ? 'FLIGHT (SPACE/T)'
                            : `AERO FLIGHT ${hud.abilityActiveTimer.toFixed(1)}s (SPACE/T)`}
                        </span>
                      )}
                      {hud.devSpeedMult > 1 && (
                        <span className="border border-[#4c7c66]/50 bg-[#11171b] px-1 py-0.5 text-[#b4d1c2]">
                          {hud.devSpeedMult}× SPD
                        </span>
                      )}
                      {hud.devZeroCooldowns && (
                        <span className="border border-[#b59c6b]/50 bg-[#11171b] px-1 py-0.5 text-[#dfd9c3]">0 CD</span>
                      )}
                      {hud.devInfiniteAmmo && (
                        <span className="border border-[#4c7c66]/50 bg-[#11171b] px-1 py-0.5 text-[#b4d1c2]">INF AMMO</span>
                      )}
                      {hud.devOneHitKill && (
                        <span className="border border-[#9e2222]/70 bg-[#11171b] px-1 py-0.5 text-[#c95656]">1-HIT</span>
                      )}
                      {hud.devNoclip && (
                        <span className="border border-[#7e6a99]/50 bg-[#11171b] px-1 py-0.5 text-[#c2b2d6]">NOCLIP</span>
                      )}
                      {hud.devFreezeZombies && (
                        <span className="border border-[#7aa094]/50 bg-[#11171b] px-1 py-0.5 text-[#b4d1c2]">FROZEN</span>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-1.5">
                  <span className={`font-mono text-[11px] font-bold tracking-wider ${isLowHealth ? 'text-[#c95656]' : 'text-[#b4d1c2]'}`}>
                    {isLowHealth ? 'BLEEDING OUT!' : 'PULSE'}
                  </span>
                  {hud.godMode && (
                    <span className="border border-[#4c7c66]/70 bg-[#4c7c66]/15 px-1.5 py-0.2 font-mono text-[9px] font-bold text-[#b4d1c2]">
                      INF HP
                    </span>
                  )}
                </div>
                <span className={`font-display text-lg tabular-nums ${isLowHealth ? 'text-[#c95656]' : 'text-[#e4e1d6]'}`}>
                  {hud.hp} <span className="font-mono text-xs text-[#e4e1d6]/45">/ {hud.maxHp}</span>
                </span>
              </div>
              <div className="mt-1 h-2.5 w-full overflow-hidden bg-[#14191d]">
                <div
                  className={`h-full transition-all duration-100 ${hpPct < 35 ? 'bg-[#9e2222]' : 'bg-[#4c7c66]'}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between font-mono text-[10px] font-bold">
                <span
                  className={
                    isOutOfStamina
                      ? 'warn-flash text-[#c95656]'
                      : isLowStamina
                        ? 'warn-flash text-[#d4c392]'
                        : 'text-[#e4e1d6]/50'
                  }
                >
                  {isOutOfStamina
                    ? 'EXHAUSTED!'
                    : isLowStamina
                      ? 'WINDED!'
                      : 'STAMINA'}
                </span>
                <span
                  className={
                    isOutOfStamina
                      ? 'text-[#c95656]'
                      : isLowStamina
                        ? 'text-[#d4c392]'
                        : 'text-[#e4e1d6]/80'
                  }
                >
                  {isOutOfStamina || isLowStamina ? `${Math.round(hud.stamina)}%` : ARMOR_TIERS[hud.armorId].shortLabel}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden bg-[#14191d]">
                <div
                  className={`h-full transition-all duration-100 ${
                    isOutOfStamina
                      ? 'warn-flash bg-[#9e2222]'
                      : isLowStamina
                        ? 'bg-[#b59c6b]'
                        : 'bg-[#dfd9c3]/75'
                  }`}
                  style={{ width: `${hud.stamina}%` }}
                />
              </div>
            </div>
          </div>

          {/* Bottom Center Tactical Action Buttons: Active Left-Hand Combat (Q, X, Z, G, V) | Deployables (J, M) */}
          <div
            className="pointer-events-auto fixed bottom-[62px] left-1/2 flex -translate-x-1/2 items-stretch gap-1.5"
            style={{ transform: `scale(${uiScale.hudScale})`, transformOrigin: 'bottom center' }}
          >
            {/* 1. SPECIAL ABILITY [Q] */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => (abilityCfg ? engine?.mobileAbility() : onOpenShop())}
              title={abilityCfg ? `Activate ${abilityCfg.name} [Q]` : 'Unlock Ability in Armory [B]'}
              className={`group flex min-w-[108px] cursor-pointer flex-col justify-between border px-2.5 py-1.5 text-left shadow-lg transition hover:-translate-y-0.5 active:scale-95 ${
                hud.abilityActiveTimer > 0
                  ? 'border-[#4c7c66] bg-[#4c7c66]/25 text-[#e4e1d6]'
                  : desktopAbilityReady
                    ? 'border-[#9e2222] bg-[#11171b]/95 text-[#e4e1d6] hover:bg-[#182026]'
                    : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/92 text-[#e4e1d6]/65 hover:border-[#9e2222]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Zap
                    className={`h-3.5 w-3.5 ${
                      hud.abilityActiveTimer > 0
                        ? 'text-[#89bba3]'
                        : desktopAbilityReady
                          ? 'text-[#c95656]'
                          : 'text-[#e4e1d6]/45'
                    }`}
                  />
                  <span className="max-w-[74px] truncate font-mono text-[10px] font-bold tracking-wider">
                    {abilityCfg ? ABILITY_SHORT_LABELS[abilityCfg.id] : 'ABILITY'}
                  </span>
                </span>
                <kbd className="border border-[rgba(188,198,194,0.29)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#e4e1d6]">
                  Q
                </kbd>
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span
                  className={`font-mono text-[10px] font-bold tracking-wider leading-none ${
                    hud.abilityActiveTimer > 0
                      ? 'text-[#b4d1c2]'
                      : desktopAbilityReady
                        ? 'text-[#c95656]'
                        : 'text-[#e4e1d6]/50'
                  }`}
                >
                  {hud.abilityActiveTimer > 0
                    ? 'ACTIVE'
                    : hud.abilityCooldownTimer > 0
                      ? 'COOLDOWN'
                      : abilityCfg
                        ? 'READY'
                        : 'ARMORY'}
                </span>
                <span className="font-mono text-xs font-bold leading-none tabular-nums text-[#e4e1d6]">
                  {hud.abilityActiveTimer > 0
                    ? `${hud.abilityActiveTimer.toFixed(1)}s`
                    : hud.abilityCooldownTimer > 0
                      ? `${Math.ceil(hud.abilityCooldownTimer)}s`
                      : abilityCfg
                        ? '100%'
                        : '[B]'}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.abilityActiveTimer > 0
                      ? 'bg-[#4c7c66]'
                      : desktopAbilityReady
                        ? 'bg-[#9e2222]'
                        : 'bg-[#9e2222]/60'
                  }`}
                  style={{ width: `${Math.round(desktopAbilityBarPct * 100)}%` }}
                />
              </div>
            </button>

            {/* 2. BLACKOUT EMP [X] — Horror weathered crimson/tungsten surge control */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => engine?.mobileEmp()}
              title="Trigger Blackout EMP Surge [X]"
              className={`group flex min-w-[110px] cursor-pointer flex-col justify-between border px-2.5 py-1.5 text-left shadow-lg transition hover:-translate-y-0.5 active:scale-95 ${
                desktopEmpReady
                  ? 'border-[#dfd9c3]/80 bg-[#9e2222]/35 text-[#f2efe4]'
                  : 'border-[rgba(165,176,172,0.26)] bg-[#070a0c]/94 text-[#e4e1d6]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Radio className={`h-3.5 w-3.5 ${desktopEmpReady ? 'text-[#dfd9c3]' : 'text-[#8da6ad]'}`} />
                  <span className="font-mono text-[10px] font-bold tracking-wider">BLACKOUT</span>
                </span>
                <kbd
                  className={`border px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none ${
                    desktopEmpReady
                      ? 'border-[#dfd9c3] bg-[#dfd9c3] text-[#070a0c]'
                      : 'border-[rgba(165,176,172,0.26)] bg-[#11171b] text-[#e4e1d6]'
                  }`}
                >
                  X
                </kbd>
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span
                  className={`font-mono text-[10px] font-bold tracking-wider leading-none ${
                    desktopEmpReady ? 'text-[#dfd9c3]' : 'text-[#8da6ad]'
                  }`}
                >
                  {desktopEmpReady ? 'READY!' : 'CHARGING'}
                </span>
                <span className="font-mono text-xs font-bold leading-none tabular-nums text-[#e4e1d6]">
                  {hud.empCharge}%
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#14191d]">
                <div
                  className={`h-full transition-all duration-150 ${desktopEmpReady ? 'bg-[#dfd9c3]' : 'bg-[#7a949c]'}`}
                  style={{ width: `${Math.round(desktopEmpPct * 100)}%` }}
                />
              </div>
            </button>

            {/* 3. MELEE SHOVE [Z] */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => engine?.mobileMelee()}
              title="Melee Shove [Z]"
              className={`group flex min-w-[96px] cursor-pointer flex-col justify-between border px-2.5 py-1.5 text-left shadow-lg transition hover:-translate-y-0.5 active:scale-95 ${
                desktopMeleeReady
                  ? 'border-[#4c7c66] bg-[#0a0e11]/94 text-[#e4e1d6] hover:bg-[#11171b]'
                  : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/90 text-[#e4e1d6]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Hand className={`h-3.5 w-3.5 ${desktopMeleeReady ? 'text-[#89bba3]' : 'text-[#e4e1d6]/40'}`} />
                  <span className="font-mono text-[10px] font-bold tracking-wider">SHOVE</span>
                </span>
                <kbd className="border border-[rgba(188,198,194,0.29)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#e4e1d6]">
                  Z
                </kbd>
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span
                  className={`font-mono text-[10px] font-bold tracking-wider leading-none ${
                    desktopMeleeReady ? 'text-[#b4d1c2]' : 'text-[#e4e1d6]/45'
                  }`}
                >
                  {desktopMeleeReady ? 'READY' : 'WAIT'}
                </span>
                <span className="font-mono text-xs font-bold leading-none tabular-nums text-[#e4e1d6]">
                  {desktopMeleeReady ? '100%' : `${hud.meleeCd.toFixed(1)}s`}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                <div
                  className={`h-full transition-all duration-100 ${desktopMeleeReady ? 'bg-[#4c7c66]' : 'bg-[#9e2222]/60'}`}
                  style={{ width: `${Math.round(desktopMeleePct * 100)}%` }}
                />
              </div>
            </button>

            {/* 4. GRENADE [G] */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => engine?.mobileGrenade()}
              title="Throw Frag Grenade [G]"
              className={`group flex min-w-[98px] cursor-pointer flex-col justify-between border px-2.5 py-1.5 text-left shadow-lg transition hover:-translate-y-0.5 active:scale-95 ${
                hud.grenades > 0
                  ? 'border-[#b59c6b]/70 bg-[#070a0c]/94 text-[#e4e1d6] hover:bg-[#11171b]'
                  : 'border-[rgba(165,176,172,0.20)] bg-[#070a0c]/90 text-[#e4e1d6]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Bomb className={`h-3.5 w-3.5 ${hud.grenades > 0 ? 'text-[#d4c392]' : 'text-[#e4e1d6]/40'}`} />
                  <span className="font-mono text-[10px] font-bold tracking-wider">GRENADE</span>
                </span>
                <kbd className="border border-[rgba(165,176,172,0.26)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#e4e1d6]">
                  G
                </kbd>
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-sm font-bold leading-none tabular-nums text-[#e4e1d6]">
                  {hud.grenades}
                  <span className="text-[11px] font-normal text-[#e4e1d6]/50">/{hud.maxGrenades}</span>
                </span>
                <span className={`font-mono text-[9px] font-bold tracking-wide ${hud.grenades > 0 ? 'text-[#d4c392]' : 'text-[#e4e1d6]/45'}`}>
                  {hud.grenades > 0 ? 'READY' : 'EMPTY'}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#14191d]">
                <div
                  className="h-full bg-[#b59c6b] transition-all duration-150"
                  style={{ width: `${Math.round(desktopGrenadePct * 100)}%` }}
                />
              </div>
            </button>

            {/* 5. C4 PROXIMITY MINE [V] */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => engine?.mobileDeploy('mine')}
              title="Plant C4 Proximity Mine [V]"
              className={`group flex min-w-[98px] cursor-pointer flex-col justify-between border px-2.5 py-1.5 text-left shadow-lg transition hover:-translate-y-0.5 active:scale-95 ${
                hud.deployPreview === 'mine'
                  ? 'border-[#9e2222] bg-[#9e2222]/25 text-[#e4e1d6]'
                  : hud.minesOwned > 0 || hud.minesPlaced > 0
                    ? 'border-[#9e2222]/80 bg-[#0a0e11]/94 text-[#e4e1d6] hover:bg-[#11171b]'
                    : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/90 text-[#e4e1d6]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Flame className={`h-3.5 w-3.5 ${hud.minesOwned > 0 || hud.minesPlaced > 0 ? 'text-[#c95656]' : 'text-[#e4e1d6]/40'}`} />
                  <span className="font-mono text-[10px] font-bold tracking-wider">C4 MINE</span>
                </span>
                <kbd className="border border-[rgba(188,198,194,0.29)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#e4e1d6]">
                  V
                </kbd>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="font-mono text-sm font-bold leading-none tabular-nums text-[#e4e1d6]">
                  {hud.minesOwned}
                  {hud.minesPlaced > 0 && (
                    <span className="ml-1 text-[10px] font-bold text-amber-300">({hud.minesPlaced} SET)</span>
                  )}
                </span>
                <span
                  className={`font-mono text-[9px] font-bold tracking-wide ${
                    hud.deployPreview === 'mine'
                      ? 'text-[#e4e1d6]'
                      : hud.minesOwned > 0
                        ? 'text-amber-300'
                        : hud.minesPlaced > 0
                          ? 'text-[#b4d1c2]'
                          : 'text-[#e4e1d6]/45'
                  }`}
                >
                  {hud.deployPreview === 'mine'
                    ? 'PLACING'
                    : hud.minesOwned > 0
                      ? 'READY'
                      : hud.minesPlaced > 0
                        ? 'ARMED'
                        : 'SHOP'}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                <div
                  className="h-full bg-[#9e2222] transition-all duration-150"
                  style={{ width: hud.minesOwned > 0 || hud.minesPlaced > 0 ? '100%' : '0%' }}
                />
              </div>
            </button>

            <div className="mx-0.5 my-1 w-px self-stretch bg-[rgba(188,198,194,0.24)]" />

            {/* 6. AUTO-TURRET [J] */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => engine?.mobileDeploy('turret')}
              title="Deploy Auto-Turret [J]"
              className={`group flex min-w-[104px] cursor-pointer flex-col justify-between border px-2.5 py-1.5 text-left shadow-lg transition hover:-translate-y-0.5 active:scale-95 ${
                hud.deployPreview === 'turret'
                  ? 'border-[#9e2222] bg-[#9e2222]/25 text-[#e4e1d6]'
                  : hud.turretsOwned > 0 || hud.turretsPlaced > 0
                    ? 'border-[rgba(188,198,194,0.36)] bg-[#0a0e11]/94 text-[#e4e1d6] hover:bg-[#11171b]'
                    : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/90 text-[#e4e1d6]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Cpu className={`h-3.5 w-3.5 ${hud.turretsOwned > 0 || hud.turretsPlaced > 0 ? 'text-[#e4e1d6]' : 'text-[#e4e1d6]/40'}`} />
                  <span className="font-mono text-[10px] font-bold tracking-wider">TURRET</span>
                </span>
                <kbd className="border border-[rgba(188,198,194,0.29)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#e4e1d6]">
                  J
                </kbd>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="font-mono text-sm font-bold leading-none tabular-nums text-[#e4e1d6]">
                  {hud.turretsOwned}
                  {hud.turretsPlaced > 0 && (
                    <span className="ml-1 text-[10px] font-bold text-[#b4d1c2]">({hud.turretsPlaced} ON)</span>
                  )}
                </span>
                <span
                  className={`font-mono text-[9px] font-bold tracking-wide ${
                    hud.deployPreview === 'turret'
                      ? 'text-[#e4e1d6]'
                      : hud.turretCooling
                        ? 'text-[#c95656]'
                        : hud.turretsOwned > 0
                          ? 'text-amber-300'
                          : hud.turretsPlaced > 0
                            ? 'text-[#b4d1c2]'
                            : 'text-[#e4e1d6]/45'
                  }`}
                >
                  {hud.deployPreview === 'turret'
                    ? 'PLACING'
                    : hud.turretCooling
                      ? 'COOLING'
                      : hud.turretsOwned > 0
                        ? 'READY'
                        : hud.turretsPlaced > 0
                          ? 'LIVE'
                          : 'SHOP'}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.turretsPlaced > 0
                      ? hud.turretCooling
                        ? 'bg-[#9e2222]'
                        : 'bg-[#4c7c66]'
                      : hud.turretsOwned > 0
                        ? 'bg-[#e4e1d6]'
                        : 'bg-[#182026]'
                  }`}
                  style={{
                    width:
                      hud.turretsPlaced > 0
                        ? `${Math.max(8, hud.turretOverheat)}%`
                        : hud.turretsOwned > 0
                          ? '100%'
                          : '0%',
                  }}
                />
              </div>
            </button>

            {/* 7. HEALING TURRET [M] */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => engine?.mobileDeploy('healingTurret')}
              title="Deploy Healing Turret [M] • 1,000 HP • Green Healing Bubble"
              className={`group flex min-w-[104px] cursor-pointer flex-col justify-between border px-2.5 py-1.5 text-left shadow-lg transition hover:-translate-y-0.5 active:scale-95 ${
                hud.deployPreview === 'healingTurret'
                  ? 'border-[#4c7c66] bg-[#4c7c66]/25 text-[#e4e1d6]'
                  : hud.healingTurretsOwned > 0 || hud.healingTurretsPlaced > 0
                    ? 'border-[#4c7c66]/80 bg-[#0a0e11]/94 text-[#e4e1d6] hover:bg-[#11171b]'
                    : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/90 text-[#e4e1d6]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <HeartPulse className={`h-3.5 w-3.5 ${hud.healingTurretsOwned > 0 || hud.healingTurretsPlaced > 0 ? 'text-[#89bba3]' : 'text-[#e4e1d6]/40'}`} />
                  <span className="font-mono text-[10px] font-bold tracking-wider">MED RIG</span>
                </span>
                <kbd className="border border-[rgba(165,176,172,0.26)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#e4e1d6]">
                  M
                </kbd>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="font-mono text-sm font-bold leading-none tabular-nums text-[#e4e1d6]">
                  {hud.healingTurretsOwned}
                  {hud.healingTurretsPlaced > 0 && (
                    <span className="ml-1 text-[10px] font-bold text-[#b4d1c2]">({hud.healingTurretsPlaced} ON)</span>
                  )}
                </span>
                <span
                  className={`font-mono text-[9px] font-bold tracking-wide ${
                    hud.deployPreview === 'healingTurret'
                      ? 'text-[#b4d1c2]'
                      : hud.healingTurretsOwned > 0 || hud.healingTurretsPlaced > 0
                        ? 'text-[#b4d1c2]'
                        : 'text-[#e4e1d6]/45'
                  }`}
                >
                  {hud.deployPreview === 'healingTurret'
                    ? 'PLACING'
                    : hud.healingTurretsOwned > 0
                      ? 'READY'
                      : hud.healingTurretsPlaced > 0
                        ? '1000 HP'
                        : 'SHOP'}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                <div
                  className="h-full bg-[#4c7c66] transition-all duration-150"
                  style={{ width: hud.healingTurretsOwned > 0 || hud.healingTurretsPlaced > 0 ? '100%' : '0%' }}
                />
              </div>
            </button>
            {/* BARRICADE [O] */}
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => engine?.mobileDeploy('barricade')}
              title="Place Barricade [O] • 900 HP • Buy with team points, zombies must break it"
              className={`group flex min-w-[104px] cursor-pointer flex-col justify-between border px-2.5 py-1.5 text-left shadow-lg transition hover:-translate-y-0.5 active:scale-95 ${
                hud.deployPreview === 'barricade'
                  ? 'border-amber-400 bg-amber-500/25 text-[#e4e1d6]'
                  : hud.barricadesOwned > 0 || hud.barricadesPlaced > 0
                    ? 'border-amber-500/80 bg-[#0a0e11]/94 text-[#e4e1d6] hover:bg-[#11171b]'
                    : 'border-[rgba(188,198,194,0.22)] bg-[#0a0e11]/90 text-[#e4e1d6]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold tracking-wider">BARRICADE</span>
                <kbd className="border border-[rgba(165,176,172,0.26)] bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#e4e1d6]">O</kbd>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="font-mono text-sm font-bold leading-none tabular-nums text-[#e4e1d6]">
                  {hud.barricadesOwned}
                  {hud.barricadesPlaced > 0 && <span className="ml-1 text-[10px] font-bold text-amber-300">({hud.barricadesPlaced} ON)</span>}
                </span>
                <span className="font-mono text-[9px] font-bold tracking-wide text-amber-300">
                  {hud.deployPreview === 'barricade' ? 'PLACING' : hud.barricadesOwned > 0 ? 'READY' : hud.barricadesPlaced > 0 ? '900 HP' : 'SHOP'}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#182026]">
                <div className="h-full bg-amber-500 transition-all duration-150" style={{ width: hud.barricadesOwned > 0 || hud.barricadesPlaced > 0 ? '100%' : '0%' }} />
              </div>
            </button>
          </div>

          {/* Bottom Center: Dynamic Equipped Weapon Hotbar (1..N, max 10) + Inventory [`] */}
          <div
            className="pointer-events-auto fixed bottom-3 left-1/2 flex -translate-x-1/2 items-stretch gap-1 border border-[rgba(188,198,194,0.32)] bg-[#0a0e11]/92 p-1"
            style={{ transform: `scale(${uiScale.hudScale})`, transformOrigin: 'bottom center' }}
          >
            {hud.equippedHotbar
              .filter((id) => hud.ownedWeapons[id])
              .map((id, slotIdx) => {
                const w = WEAPONS[id];
                const active = hud.currentWeapon === id;
                const wKills = hud.stats.weaponKills?.[id] ?? 0;
                const wDef = WEAPON_MASTERY_RANKS[getWeaponMasteryRank(wKills)];
                const keyLabel = getHotbarKeyLabel(slotIdx);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onEquipWeapon(id)}
                    className={`cursor-pointer px-2 py-1 text-left transition ${
                      active
                        ? 'border border-[#9e2222] bg-[#9e2222]/20 text-[#e4e1d6]'
                        : 'border border-transparent bg-[#11171b] text-[#e4e1d6]/55 hover:border-[rgba(188,198,194,0.29)] hover:text-[#e4e1d6]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[9px] leading-none tabular-nums">
                      <span className={active ? 'font-bold text-[#c95656]' : ''}>[{keyLabel}]</span>
                      {wDef.rank > 0 && (
                        <span className="ml-1 text-[8px] font-bold" style={{ color: wDef.color }}>
                          ★{wDef.roman}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] font-bold leading-none">{w.shortName}</div>
                  </button>
                );
              })}
            <button
              type="button"
              onClick={onOpenInventory}
              title="Open Weapon Inventory [`]"
              className="ml-0.5 flex cursor-pointer flex-col items-center justify-center border border-[rgba(188,198,194,0.22)] bg-[#070a0c] px-2 py-1 font-mono text-[#e4e1d6]/70 transition hover:border-[#9e2222] hover:bg-[#11171b] hover:text-[#e4e1d6]"
            >
              <span className="text-[9px] leading-none text-[#c95656]">[`]</span>
              <span className="mt-0.5 text-[10px] font-bold leading-none">INV</span>
            </button>
          </div>

          {/* Bottom Right: Weapon Ammo, Grenades, Elemental Mod & Mastery Rank */}
          <div
            className={`fixed bottom-3 right-3 w-64 border border-r-2 bg-[#070a0c]/94 p-3 shadow-[0_8px_24px_rgba(0,0,0,0.75)] ${
              outOfAmmo
                ? 'warn-flash border-[#9e2222] border-r-[#c95656] shadow-[0_0_18px_rgba(158,34,34,0.55)]'
                : 'border-[rgba(165,176,172,0.28)] border-r-[#9e2222]/80'
            }`}
            style={{ transform: `scale(${uiScale.hudScale})`, transformOrigin: 'bottom right' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-[#dfd9c3]">{curWep.shortName}</span>
                <span
                  className="px-1.5 py-0.2 font-mono text-[8px] font-bold"
                  style={{
                    color: curMasteryProg.currentDef.color,
                    backgroundColor: `${curMasteryProg.currentDef.color}20`,
                    border: `1px solid ${curMasteryProg.currentDef.color}55`,
                  }}
                  title={`Mastery Rank ${curMasteryProg.currentDef.roman}: ${curMasteryProg.currentDef.title} (${curMasteryKills} kills) • ${curMasteryProg.currentDef.bonusDesc}`}
                >
                  ★ {curMasteryProg.currentDef.badge}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {outOfAmmo ? (
                  <span className="border border-[#9e2222] bg-[#8e1f1f] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#f2efe4]">
                    EMPTY
                  </span>
                ) : needsReload ? (
                  <span className="border border-[#b59c6b]/70 bg-[#b59c6b]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#dfd9c3]">
                    RELOAD [R]
                  </span>
                ) : null}
                {ammoModCfg.short && (
                  <span className="border border-[#7a949c]/60 bg-[#11171b] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#b4c9cf]">
                    {ammoModCfg.short}
                  </span>
                )}
              </div>
            </div>

            {/* Weapon Mastery Progress Bar */}
            <div className="mt-1 flex items-center justify-between font-mono text-[8px] text-[#e4e1d6]/50">
              <span style={{ color: curMasteryProg.currentDef.color }}>
                RANK {curMasteryProg.currentDef.roman} {curMasteryProg.currentDef.title.toUpperCase()}
              </span>
              <span className="tabular-nums">
                {curMasteryKills}{' '}
                {curMasteryProg.nextDef ? `/ ${curMasteryProg.nextDef.killsRequired} KILLS` : 'MAX'}
              </span>
            </div>
            <div className="mt-0.5 h-1 w-full overflow-hidden bg-[#14191d]">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${Math.round(curMasteryProg.ratio * 100)}%`,
                  backgroundColor: curMasteryProg.currentDef.color,
                }}
              />
            </div>

            <div className="mt-1 flex items-baseline justify-between">
              <div className={`font-display text-2xl tabular-nums ${outOfAmmo || lowAmmo ? 'text-[#c95656]' : 'text-[#e4e1d6]'}`}>
                {curAmmo} <span className="font-mono text-sm font-normal text-[#e4e1d6]/50">/ {curReserve}</span>
              </div>
              <span className="font-mono text-[10px] font-bold tracking-wider text-[#e4e1d6]/50">
                [R] RELOAD
              </span>
            </div>
            {hud.isReloading && (
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#14191d]">
                <div className="h-full bg-[#b59c6b]" style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }} />
              </div>
            )}
          </div>
        </>
      )}

      {/* EXPANDED REAL-TIME FULL-MAP TACTICAL OVERLAY ([TAB] on PC / Tap Minimap on Mobile) */}
      {hud.screen === 'playing' && hud.minimapExpanded && !customizingMobileHud && (
        <div
          data-keep-mobile="true"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-3"
        >
          <div
            data-keep-mobile="true"
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto flex w-full max-w-[460px] flex-col overflow-hidden border-2 border-[#9e2222]/80 bg-[#0a0e11]/95 shadow-[0_0_48px_rgba(158,34,34,0.22)]"
          >
            <div className="flex items-center justify-between border-b border-[#9e2222]/30 bg-[#11171b] px-3 py-2">
              <div>
                <div className="flex items-center gap-1.5 font-display text-sm tracking-wider text-[#e4e1d6]">
                  <MapIcon className="h-3.5 w-3.5 text-[#c95656]" />
                  <span>
                    SECTOR {hud.mapStage}: {MAP_NAMES[hud.mapStage].toUpperCase()}
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-[#e4e1d6]/55">
                  {hud.mapStage === 7
                    ? '228m × 228m MACRO-GRID • 6 BUNKERS'
                    : '108m × 108m SECTOR • MACRO-GRID AT WAVE 61'}{' '}
                  • POS X:
                  {hud.playerCoords.x} Z:{hud.playerCoords.z} ({hud.playerCoords.heading})
                </div>
              </div>
              <button
                type="button"
                data-keep-mobile="true"
                onClick={() => engine?.toggleMinimapExpanded(false)}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  engine?.toggleMinimapExpanded(false);
                }}
                className="flex cursor-pointer items-center gap-1 border border-[#9e2222]/40 bg-[#0a0e11] px-2 py-1 font-mono text-[10px] font-bold text-[#e4e1d6] transition hover:border-[#9e2222] hover:bg-[#8e1f1f] hover:text-[#f2efe4]"
              >
                <Minimize2 className="h-3 w-3" />
                <span>{hud.isMobile ? 'CLOSE' : 'TAB'}</span>
                <X className="h-3 w-3" />
              </button>
            </div>

            <div className="relative flex items-center justify-center bg-[#0a0e11] p-2">
              <canvas
                ref={(el) => engine?.setFullMapCanvas(el)}
                width={420}
                height={420}
                className="aspect-square w-full max-w-[420px] border border-[#9e2222]/30"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#9e2222]/25 bg-[#11171b] px-3 py-2 text-[10px]">
              <div className="flex flex-wrap items-center gap-2.5 font-mono text-[#e4e1d6]/80">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 bg-[#4c7c66]" />
                  YOU
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 bg-[#9e2222]" />
                  SPECTERS ({hud.zombiesRemaining})
                </span>
                <span className="flex items-center gap-1 text-amber-300">
                  <span className="inline-block h-2 w-2 border border-amber-400 bg-amber-500/40" />
                  CLUSTERS: {hud.zombieClusterStats.clusterCount}
                  {hud.zombieClusterStats.largestCluster >= 3 ? ` (MAX ×${hud.zombieClusterStats.largestCluster})` : ''}
                </span>
                {hud.zombieClusterStats.bossCount > 0 && (
                  <span className="flex items-center gap-1 font-bold text-fuchsia-300">
                    <span className="inline-block h-2 w-2 rotate-45 bg-fuchsia-400" />
                    BOSS ×{hud.zombieClusterStats.bossCount}
                  </span>
                )}
              </div>
              <span className="font-mono text-[9px] text-amber-300">■ MYSTERY BOX</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
