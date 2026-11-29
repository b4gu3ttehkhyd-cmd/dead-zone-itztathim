import React, { useEffect, useState } from 'react';
import {
  Bomb,
  Check,
  Copy,
  Crown,
  Download,
  Flame,
  Gauge,
  Ghost,
  Gift,
  HeartPulse,
  Infinity as InfinityIcon,
  Layers,
  MapPin,
  PackageOpen,
  Plane,
  Plus,
  RotateCcw,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  DEV_SPEED_PRESETS,
  GAME_UPDATE_NUMBER,
  GAME_VERSION_LABEL,
  GameVersionRecord,
  HudSnapshot,
  isAdminDeveloper,
  LeaderboardEntry,
  MAP_NAMES,
  RANDOM_EVENT_ORDER,
  RANDOM_EVENTS,
  ZOMBIE_TYPES,
  ZombieTypeKey,
} from '../game/config';
import { DeadZoneEngine } from '../game/engine';
import { AdminPlayerGiftPayload, SWAT_BADGE_COLORS } from '../game/multiplayerTypes';
import { fetchGoogleSitesBundleHtml } from '../utils/fullscreenTab';
import { AdminDevBadge } from './AdminDevBadge';

interface AdminDevMenuProps {
  hud: HudSnapshot;
  engine: DeadZoneEngine | null;
  profileName?: string | null;
  profileUid?: string | null;
  leaderboard?: LeaderboardEntry[];
  onRemoveLeaderboardScore?: (targetUid: string) => Promise<void>;
  cloudVersion?: GameVersionRecord | null;
  onPublishCloudVersion?: (targetUpdate: number, headline?: string) => Promise<GameVersionRecord>;
  onPreviewWrongUpdate?: () => void;
  menuScale?: number;
}

type DevTab = 'powers' | 'gifts' | 'currency' | 'gear' | 'world';

const ZOMBIE_SPAWN_LIST: ZombieTypeKey[] = [
  'shambler',
  'sprinter',
  'spitter',
  'leaper',
  'healer',
  'tank',
  'boss_overlord',
  'boss_necromancer',
  'boss_executioner',
];

function badgeCssHex(colorNum: number): string {
  return `#${colorNum.toString(16).padStart(6, '0')}`;
}

interface ToggleCardProps {
  active: boolean;
  label: string;
  hint: string;
  icon: React.ReactNode;
  onClick: () => void;
}

const ToggleCard: React.FC<ToggleCardProps> = React.memo(({ active, label, hint, icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex cursor-pointer items-center justify-between gap-2 border px-3 py-2.5 text-left transition-colors duration-150 ${
      active
        ? 'border-[#66bb6a] bg-[#1b0a0a]'
        : 'border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] hover:border-[#e62e2e] hover:bg-[#240e0e]'
    }`}
  >
    <div className="flex min-w-0 items-center gap-2.5">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center border ${
          active
            ? 'border-[#66bb6a]/70 bg-[#66bb6a]/15 text-[#a5d6a7]'
            : 'border-[rgba(230,46,46,0.26)] bg-[#140808] text-[#fdeaea]/60'
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className={`truncate font-mono text-xs font-bold ${active ? 'text-[#fdeaea]' : 'text-[#fdeaea]/85'}`}>
          {label}
        </div>
        <div className="truncate font-mono text-[10px] text-[#fdeaea]/55">{hint}</div>
      </div>
    </div>
    <span
      className={`shrink-0 border px-2 py-0.5 font-mono text-[10px] font-black ${
        active
          ? 'border-[#66bb6a] bg-[#66bb6a] text-[#140808]'
          : 'border-[rgba(230,46,46,0.24)] bg-[#140808] text-[#fdeaea]/45'
      }`}
    >
      {active ? 'ON' : 'OFF'}
    </span>
  </button>
));

export const AdminDevMenu: React.FC<AdminDevMenuProps> = ({
  hud,
  engine,
  profileName,
  profileUid = null,
  leaderboard = [],
  onRemoveLeaderboardScore,
  cloudVersion = null,
  onPublishCloudVersion,
  onPreviewWrongUpdate,
  menuScale = 1,
}) => {
  const [tab, setTab] = useState<DevTab>('powers');
  const [customCredits, setCustomCredits] = useState('250000');
  const [customScore, setCustomScore] = useState('250000');
  const [giftCredits, setGiftCredits] = useState('50000');
  const [giftScore, setGiftScore] = useState('50000');
  const [customWave, setCustomWave] = useState('25');
  const [spawnCount, setSpawnCount] = useState<1 | 5>(1);
  const [selectedTargetId, setSelectedTargetId] = useState<string>('teammates');
  const [giftFeedback, setGiftFeedback] = useState<string | null>(null);
  const [bundleCopyState, setBundleCopyState] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle');
  const [lbResettingUid, setLbResettingUid] = useState<string | null>(null);
  const [lbConfirmUid, setLbConfirmUid] = useState<string | null>(null);
  const [lbFeedback, setLbFeedback] = useState<string | null>(null);
  const [targetUpdateInput, setTargetUpdateInput] = useState(String(GAME_UPDATE_NUMBER));
  const [versionPublishState, setVersionPublishState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [versionPublishMsg, setVersionPublishMsg] = useState<string | null>(null);

  const isCoop = Boolean(hud.coop.roomCode);
  const players = hud.coop.players;
  const teammates = players.filter((p) => p.id !== hud.coop.selfId);

  useEffect(() => {
    if (!isCoop) {
      setSelectedTargetId('self');
      return;
    }
    if (selectedTargetId === 'all' || selectedTargetId === 'teammates') return;
    if (selectedTargetId === 'self') {
      setSelectedTargetId(teammates.length > 0 ? 'teammates' : hud.coop.selfId ?? 'all');
      return;
    }
    const stillExists = players.some((p) => p.id === selectedTargetId);
    if (!stillExists) {
      setSelectedTargetId(teammates.length > 0 ? teammates[0].id : hud.coop.selfId ?? 'all');
    }
  }, [isCoop, players, teammates, selectedTargetId, hud.coop.selfId]);

  if (!hud.isAdminDev || !hud.devPanelOpen || !isAdminDeveloper(profileName) || !engine) {
    return null;
  }

  const resolveTargetNameFor = (targetId: string): string => {
    if (!isCoop || targetId === 'self' || targetId === hud.coop.selfId) {
      return `${hud.coop.selfName || 'Itztathim'} (You)`;
    }
    if (targetId === 'teammates') {
      return `All Teammates (${teammates.length})`;
    }
    if (targetId === 'all') {
      return `Everyone (${players.length})`;
    }
    return players.find((p) => p.id === targetId)?.name || 'Selected Player';
  };

  const resolvedTargetName = resolveTargetNameFor(selectedTargetId);

  const sendGiftToTarget = (targetId: string, gift: AdminPlayerGiftPayload, summaryLabel: string) => {
    engine.devGivePlayerGift(targetId, gift);
    const msg = `Sent ${summaryLabel} → ${resolveTargetNameFor(targetId)}`;
    setGiftFeedback(msg);
    window.setTimeout(() => {
      setGiftFeedback((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const sendGift = (gift: AdminPlayerGiftPayload, summaryLabel: string) => {
    sendGiftToTarget(selectedTargetId, gift, summaryLabel);
  };

  const handleLeaderboardClear = async (targetUid: string, targetName: string) => {
    if (!onRemoveLeaderboardScore) return;
    setLbResettingUid(targetUid);
    setLbFeedback(null);
    try {
      await onRemoveLeaderboardScore(targetUid);
      setLbFeedback(`Removed ${targetName}'s current leaderboard score. They can re-enter anytime by playing again.`);
      setLbConfirmUid(null);
    } catch (err) {
      setLbFeedback(err instanceof Error ? err.message : 'Failed to clear leaderboard score.');
    } finally {
      setLbResettingUid(null);
    }
  };

  const handleCopyGoogleSitesBundle = async () => {
    setBundleCopyState('copying');
    try {
      const html = await fetchGoogleSitesBundleHtml();
      if (!html) {
        setBundleCopyState('error');
        return;
      }
      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(html);
          copied = true;
        } catch {
          copied = false;
        }
      }
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = html;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, html.length);
        copied = document.execCommand('copy');
        ta.remove();
      }
      setBundleCopyState(copied ? 'copied' : 'error');
      window.setTimeout(() => setBundleCopyState('idle'), 3000);
    } catch {
      setBundleCopyState('error');
      window.setTimeout(() => setBundleCopyState('idle'), 3000);
    }
  };

  const handleDownloadGoogleSitesBundle = async () => {
    const html = await fetchGoogleSitesBundleHtml();
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dead-zone-3d-singlefile.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      className="dz-dot-grid safe-pad fixed inset-0 z-[75] flex items-center justify-center bg-[#140808]/92 sm:p-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) engine.devTogglePanel(false);
      }}
    >
      <div
        style={
          menuScale === 1
            ? undefined
            : {
                transform: `scale(${menuScale})`,
                transformOrigin: 'center',
                maxWidth: `calc(96vw / ${menuScale})`,
                maxHeight: `calc(92dvh / ${menuScale})`,
              }
        }
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden border-2 border-amber-400/80 bg-[#140808] shadow-[0_0_40px_rgba(251,191,36,0.2)]"
      >
        {/* Top Admin Header */}
        <div className="admin-dev-row flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/40 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-amber-300/80 bg-amber-500/20 text-amber-200">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-display text-base tracking-wider text-amber-200 sm:text-lg">
                  Itztathim
                </h2>
                <span className="text-xs text-[#fdeaea]/40">·</span>
                <AdminDevBadge size="xs" />
                <span className="font-mono text-xs font-bold tracking-[0.12em] text-amber-200/85 uppercase">
                  CONSOLE
                </span>
              </div>
              <p className="font-mono text-[10px] text-amber-100/75">
                Exclusive Developer Sandbox · Wave {hud.wave} · ${hud.credits.toLocaleString()} Credits ·{' '}
                {hud.score.toLocaleString()} Pts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => engine.devActivateAllCheatPowers()}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 border border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-3 py-1.5 font-mono text-[10px] font-black text-[#140808] uppercase transition hover:brightness-110 sm:min-h-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>GODLIKE ALL</span>
            </button>
            <button
              type="button"
              onClick={() => engine.devResetAllCheats()}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 border border-[rgba(230,46,46,0.4)] bg-[#1b0a0a] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#fdeaea]/85 uppercase transition hover:border-[#e62e2e] hover:text-[#fdeaea] sm:min-h-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>RESET</span>
            </button>
            <button
              type="button"
              onClick={() => engine.devTogglePanel(false)}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 border border-[#66bb6a] bg-[#66bb6a] px-3 py-1.5 font-mono text-[10px] font-black text-[#140808] uppercase transition hover:bg-[#7cc980] sm:min-h-0 sm:px-2.5"
            >
              <X className="h-3.5 w-3.5" />
              <span>{hud.screen === 'playing' ? 'RESUME' : 'CLOSE'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="touch-scroll-x flex flex-nowrap gap-1 overflow-x-auto border-b border-[rgba(230,46,46,0.25)] bg-[#1b0a0a] p-1.5 sm:grid sm:grid-cols-5 sm:overflow-visible">
          {(
            [
              { id: 'powers', label: 'POWERS', icon: <Zap className="h-3.5 w-3.5 shrink-0" /> },
              {
                id: 'gifts',
                label: isCoop ? `GIFTS (${players.length})` : 'SQUAD GIFTS',
                icon: <Gift className="h-3.5 w-3.5 shrink-0" />,
              },
              { id: 'currency', label: 'POINTS & $', icon: <Plus className="h-3.5 w-3.5 shrink-0" /> },
              { id: 'gear', label: 'GEAR & DROPS', icon: <Swords className="h-3.5 w-3.5 shrink-0" /> },
              { id: 'world', label: 'WORLD & HTML', icon: <Skull className="h-3.5 w-3.5 shrink-0" /> },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1 border px-2.5 py-2 font-mono text-[10px] font-bold tracking-[0.08em] uppercase whitespace-nowrap transition sm:min-h-0 sm:px-1 sm:text-[11px] ${
                tab === item.id
                  ? 'border-[#e62e2e] bg-[#e62e2e] text-[#140808]'
                  : 'border-[rgba(230,46,46,0.2)] bg-[#140808] text-[#fdeaea]/70 hover:border-[#e62e2e] hover:text-[#fdeaea]'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Tab Content */}
        <div className="custom-scroll flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
          {tab === 'powers' && (
            <>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <ToggleCard
                  active={hud.godMode}
                  label="Infinite Health"
                  hint="Immortal, locked full HP, never downed"
                  icon={<HeartPulse className="h-4 w-4" />}
                  onClick={() => engine.devToggleGodMode()}
                />
                <ToggleCard
                  active={hud.devFlight}
                  label="Infinite Flight"
                  hint="[SPACE] Fly Up · [T] Fly Down"
                  icon={<Plane className="h-4 w-4" />}
                  onClick={() => engine.devToggleFlight()}
                />
                <ToggleCard
                  active={hud.devZeroCooldowns}
                  label="Zero Cooldowns"
                  hint="Hyper-fire, 0s reload, instant EMP/Ability/Box"
                  icon={<Zap className="h-4 w-4" />}
                  onClick={() => engine.devToggleZeroCooldowns()}
                />
                <ToggleCard
                  active={hud.devInfiniteAmmo}
                  label="Infinite Ammo & No Recoil"
                  hint="Bottomless mag, grenades, mines & turrets"
                  icon={<InfinityIcon className="h-4 w-4" />}
                  onClick={() => engine.devToggleInfiniteAmmo()}
                />
                <ToggleCard
                  active={hud.devOneHitKill}
                  label="One-Hit Kill"
                  hint="10,000× weapon, melee & blast damage"
                  icon={<Flame className="h-4 w-4" />}
                  onClick={() => engine.devToggleOneHitKill()}
                />
                <ToggleCard
                  active={hud.devNoclip}
                  label="Noclip (Pass Walls)"
                  hint="Walk or fly directly through buildings"
                  icon={<Ghost className="h-4 w-4" />}
                  onClick={() => engine.devToggleNoclip()}
                />
                <ToggleCard
                  active={hud.devFreezeZombies}
                  label="Freeze All Specters"
                  hint="Stops specter movement, spawns & attacks"
                  icon={<Snowflake className="h-4 w-4" />}
                  onClick={() => engine.devToggleFreezeZombies()}
                />
              </div>

              {/* Super Speed Multiplier */}
              <div className="border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.1em] text-[#e62e2e] uppercase">
                    <Gauge className="h-4 w-4" />
                    <span>SUPER SPEED MULTIPLIER (UNLIMITED STAMINA)</span>
                  </div>
                  <span className="border border-[rgba(230,46,46,0.4)] bg-[#140808] px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[#fdeaea]">
                    {hud.devSpeedMult}×
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {DEV_SPEED_PRESETS.map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      onClick={() => engine.devSetSpeedMult(mult)}
                      className={`cursor-pointer border py-2 font-mono text-xs font-bold transition ${
                        hud.devSpeedMult === mult
                          ? 'border-[#e62e2e] bg-[#e62e2e] text-[#140808]'
                          : 'border-[rgba(230,46,46,0.28)] bg-[#140808] text-[#fdeaea]/80 hover:border-[#e62e2e]'
                      }`}
                    >
                      {mult === 1 ? '1× NORMAL' : `${mult}× SPEED`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Recovery Actions */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => engine.devFullHealAndShield()}
                  className="flex cursor-pointer items-center justify-center gap-2 border border-[#66bb6a]/70 bg-[#66bb6a]/15 py-2.5 font-mono text-xs font-bold text-[#a5d6a7] uppercase transition hover:bg-[#66bb6a]/25"
                >
                  <Shield className="h-4 w-4" />
                  <span>FULL HEAL + REVIVE SELF &amp; SQUAD</span>
                </button>
                <button
                  type="button"
                  onClick={() => engine.devRepairAllDoors()}
                  className="flex cursor-pointer items-center justify-center gap-2 border border-[rgba(230,46,46,0.45)] bg-[#1b0a0a] py-2.5 font-mono text-xs font-bold text-[#fdeaea] uppercase transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                >
                  <Wrench className="h-4 w-4 text-[#e62e2e]" />
                  <span>REBUILD &amp; LV.5 ALL SECTOR DOORS</span>
                </button>
              </div>
            </>
          )}

          {tab === 'gifts' && (
            <div className="space-y-4">
              {/* Step 1: Click Player / Group in Co-op */}
              <div className="border border-amber-400/45 bg-[#1b0a0a] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.08em] text-amber-200 uppercase">
                    <Users className="h-4 w-4 text-amber-300" />
                    <span>
                      {isCoop
                        ? `STEP 1: CLICK CO-OP PLAYER TO GIFT (ROOM ${hud.coop.roomCode})`
                        : 'STEP 1: TARGET PLAYER (JOIN OR HOST CO-OP TO GIFT TEAMMATES)'}
                    </span>
                  </div>
                  <span className="border border-amber-400/50 bg-[#140808] px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                    TARGET: {resolvedTargetName}
                  </span>
                </div>

                {isCoop ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTargetId('teammates')}
                        className={`flex cursor-pointer items-center justify-between border px-3 py-2 text-left transition ${
                          selectedTargetId === 'teammates'
                            ? 'border-[#e62e2e] bg-[#e62e2e]/20 text-[#fdeaea]'
                            : 'border-[rgba(230,46,46,0.28)] bg-[#140808] text-[#fdeaea]/75 hover:border-[#e62e2e]'
                        }`}
                      >
                        <span className="font-mono text-xs font-bold">ALL TEAMMATES</span>
                        <span className="font-mono text-[10px] text-[#fdeaea]/65">{teammates.length} player(s)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTargetId('all')}
                        className={`flex cursor-pointer items-center justify-between border px-3 py-2 text-left transition ${
                          selectedTargetId === 'all'
                            ? 'border-amber-300 bg-amber-500/20 text-[#fdeaea]'
                            : 'border-[rgba(230,46,46,0.28)] bg-[#140808] text-[#fdeaea]/75 hover:border-amber-400'
                        }`}
                      >
                        <span className="font-mono text-xs font-bold">EVERYONE (SELF + SQUAD)</span>
                        <span className="font-mono text-[10px] text-amber-200">{players.length} total</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {players.map((p) => {
                        const selected = selectedTargetId === p.id;
                        const isSelf = p.id === hud.coop.selfId;
                        const colorHex = badgeCssHex(
                          p.badgeColor ?? SWAT_BADGE_COLORS[p.slotIndex % SWAT_BADGE_COLORS.length]
                        );
                        return (
                          <div
                            key={p.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedTargetId(p.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedTargetId(p.id);
                              }
                            }}
                            className={`flex cursor-pointer items-center justify-between gap-2 border p-2.5 text-left transition ${
                              selected
                                ? 'border-[#66bb6a] bg-[#66bb6a]/15'
                                : 'border-[rgba(230,46,46,0.26)] bg-[#140808] hover:border-[#e62e2e]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="flex h-7 w-7 shrink-0 items-center justify-center font-mono text-xs font-black text-[#140808]"
                                style={{ backgroundColor: colorHex }}
                              >
                                {p.slotIndex + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span
                                    className={`truncate font-mono text-xs font-bold ${
                                      isAdminDeveloper(p.name) ? 'text-amber-200' : 'text-[#fdeaea]'
                                    }`}
                                  >
                                    {p.name}
                                  </span>
                                  {isSelf && (
                                    <span className="border border-[rgba(230,46,46,0.35)] bg-[#1b0a0a] px-1 font-mono text-[8px] font-bold text-[#fdeaea]/75">
                                      YOU
                                    </span>
                                  )}
                                  {p.isHost && (
                                    <span className="border border-amber-400/50 bg-amber-500/20 px-1 font-mono text-[8px] font-bold text-amber-200">
                                      HOST
                                    </span>
                                  )}
                                  {p.downed && (
                                    <span className="border border-[#e62e2e] bg-[#e62e2e]/20 px-1 font-mono text-[8px] font-bold text-[#fdeaea]">
                                      DOWN
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono text-[10px] text-[#fdeaea]/55">
                                  HP {Math.round(p.hp)}/{Math.round(p.maxHp)} · {p.kills} Kills ·{' '}
                                  {p.score.toLocaleString()} pts
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {p.downed && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    sendGiftToTarget(p.id, { kind: 'heal_revive' }, 'Full Heal & Revive');
                                  }}
                                  className="cursor-pointer border border-[#66bb6a] bg-[#66bb6a] px-2 py-0.5 font-mono text-[9px] font-black text-[#140808] hover:bg-[#7cc980]"
                                >
                                  REVIVE
                                </button>
                              )}
                              <span
                                className={`border px-2 py-0.5 font-mono text-[9px] font-bold ${
                                  selected
                                    ? 'border-[#66bb6a] bg-[#66bb6a] text-[#140808]'
                                    : 'border-[rgba(230,46,46,0.24)] bg-[#1b0a0a] text-[#fdeaea]/55'
                                }`}
                              >
                                {selected ? 'SELECTED' : 'SELECT'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="border border-[rgba(230,46,46,0.24)] bg-[#140808] px-3 py-2 text-xs text-[#fdeaea]/75">
                    You are currently in Solo mode. Open <span className="font-bold text-amber-300">Co-op Multiplayer</span> to
                    invite friends—their clickable player cards will appear right here automatically. (Testing below applies to{' '}
                    <span className="font-bold text-[#fdeaea]">Itztathim</span>.)
                  </div>
                )}

                {giftFeedback && (
                  <div className="mt-2 border border-[#66bb6a]/70 bg-[#66bb6a]/15 px-3 py-1.5 font-mono text-[11px] font-bold text-[#a5d6a7]">
                    {giftFeedback}
                  </div>
                )}
              </div>

              {/* Step 2: Quick Bundles */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => sendGift({ kind: 'godlike_bundle' }, 'Godlike Package')}
                  className="flex cursor-pointer items-center justify-center gap-2 border border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 py-2.5 font-mono text-xs font-black text-[#140808] uppercase transition hover:brightness-110"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>GIVE GODLIKE PACKAGE (ALL + $1M)</span>
                </button>
                <button
                  type="button"
                  onClick={() => sendGift({ kind: 'revoke_powers' }, 'Clear Gifted Powers')}
                  className="flex cursor-pointer items-center justify-center gap-2 border border-[#e62e2e]/70 bg-[#e62e2e]/15 py-2.5 font-mono text-xs font-bold text-[#fdeaea] uppercase transition hover:bg-[#e62e2e] hover:text-[#140808]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>REVOKE GIFTED POWERS</span>
                </button>
              </div>

              {/* Credits & Score Gifts */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="border border-amber-400/40 bg-[#1b0a0a] p-3">
                  <div className="mb-2 font-mono text-xs font-bold tracking-[0.1em] text-amber-300 uppercase">GIVE CREDITS ($)</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[10000, 50000, 100000, 1000000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() =>
                          sendGift({ kind: 'credits', amount: amt }, `+$${amt.toLocaleString()} Credits`)
                        }
                        className="cursor-pointer border border-amber-400/50 bg-amber-500/15 py-1.5 font-mono text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/30"
                      >
                        +${amt >= 1000000 ? `${amt / 1000000}M` : `${amt / 1000}K`}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={giftCredits}
                      onChange={(e) => setGiftCredits(e.target.value)}
                      className="min-w-0 flex-1 border border-[rgba(230,46,46,0.34)] bg-[#140808] px-2.5 py-1 font-mono text-xs text-[#fdeaea] outline-none focus:border-amber-400"
                      placeholder="Custom $"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Math.max(1, Math.round(Number(giftCredits) || 0));
                        sendGift({ kind: 'credits', amount: amt }, `+$${amt.toLocaleString()} Credits`);
                      }}
                      className="cursor-pointer border border-amber-400 bg-amber-400 px-3 py-1 font-mono text-[11px] font-black text-[#140808] hover:bg-amber-300"
                    >
                      SEND $
                    </button>
                  </div>
                </div>

                <div className="border border-[rgba(230,46,46,0.35)] bg-[#1b0a0a] p-3">
                  <div className="mb-2 font-mono text-xs font-bold tracking-[0.1em] text-[#e62e2e] uppercase">GIVE SCORE POINTS</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[10000, 50000, 100000, 1000000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() =>
                          sendGift({ kind: 'score', amount: amt }, `+${amt.toLocaleString()} Points`)
                        }
                        className="cursor-pointer border border-[rgba(230,46,46,0.45)] bg-[#140808] py-1.5 font-mono text-[11px] font-bold text-[#fdeaea] transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                      >
                        +{amt >= 1000000 ? `${amt / 1000000}M` : `${amt / 1000}K`} PTS
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={giftScore}
                      onChange={(e) => setGiftScore(e.target.value)}
                      className="min-w-0 flex-1 border border-[rgba(230,46,46,0.34)] bg-[#140808] px-2.5 py-1 font-mono text-xs text-[#fdeaea] outline-none focus:border-[#e62e2e]"
                      placeholder="Custom pts"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Math.max(1, Math.round(Number(giftScore) || 0));
                        sendGift({ kind: 'score', amount: amt }, `+${amt.toLocaleString()} Points`);
                      }}
                      className="cursor-pointer border border-[#e62e2e] bg-[#e62e2e] px-3 py-1 font-mono text-[11px] font-black text-[#140808] hover:bg-[#ff4242]"
                    >
                      SEND PTS
                    </button>
                  </div>
                </div>
              </div>

              {/* Grant / Remove Powers */}
              <div className="border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] p-3">
                <div className="mb-2 font-mono text-xs font-bold tracking-[0.1em] text-[#a5d6a7] uppercase">
                  GRANT OR REMOVE CHEAT POWERS
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      {
                        label: 'Infinite Health',
                        onGift: { kind: 'god_mode', enabled: true } as AdminPlayerGiftPayload,
                        offGift: { kind: 'god_mode', enabled: false } as AdminPlayerGiftPayload,
                      },
                      {
                        label: 'Infinite Flight',
                        onGift: { kind: 'flight', enabled: true } as AdminPlayerGiftPayload,
                        offGift: { kind: 'flight', enabled: false } as AdminPlayerGiftPayload,
                      },
                      {
                        label: 'Zero Cooldowns',
                        onGift: { kind: 'zero_cooldowns', enabled: true } as AdminPlayerGiftPayload,
                        offGift: { kind: 'zero_cooldowns', enabled: false } as AdminPlayerGiftPayload,
                      },
                      {
                        label: 'Infinite Ammo',
                        onGift: { kind: 'infinite_ammo', enabled: true } as AdminPlayerGiftPayload,
                        offGift: { kind: 'infinite_ammo', enabled: false } as AdminPlayerGiftPayload,
                      },
                      {
                        label: 'One-Hit Kill',
                        onGift: { kind: 'one_hit_kill', enabled: true } as AdminPlayerGiftPayload,
                        offGift: { kind: 'one_hit_kill', enabled: false } as AdminPlayerGiftPayload,
                      },
                    ] as const
                  ).map((pwr) => (
                    <div
                      key={pwr.label}
                      className="flex items-center justify-between gap-2 border border-[rgba(230,46,46,0.22)] bg-[#140808] px-2.5 py-2"
                    >
                      <span className="font-mono text-[11px] font-bold text-[#fdeaea]">{pwr.label}</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => sendGift(pwr.onGift, `${pwr.label} ON`)}
                          className="cursor-pointer border border-[#66bb6a] bg-[#66bb6a] px-2 py-0.5 font-mono text-[10px] font-black text-[#140808] hover:bg-[#7cc980]"
                        >
                          GIVE ON
                        </button>
                        <button
                          type="button"
                          onClick={() => sendGift(pwr.offGift, `${pwr.label} OFF`)}
                          className="cursor-pointer border border-[rgba(230,46,46,0.34)] bg-[#1b0a0a] px-2 py-0.5 font-mono text-[10px] font-bold text-[#fdeaea]/75 hover:border-[#e62e2e] hover:text-[#fdeaea]"
                        >
                          OFF
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Super Speed Grant */}
                <div className="mt-2.5">
                  <div className="mb-1 font-mono text-[10px] font-bold tracking-[0.1em] text-[#e62e2e] uppercase">SUPER SPEED MULTIPLIER</div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {DEV_SPEED_PRESETS.map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => sendGift({ kind: 'speed', mult }, `${mult}× Speed`)}
                        className="cursor-pointer border border-[rgba(230,46,46,0.34)] bg-[#140808] py-1.5 font-mono text-[11px] font-bold text-[#fdeaea] transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                      >
                        {mult === 1 ? '1× RESET' : `${mult}× SPD`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Instant Gear & Powerups for Target */}
              <div className="border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] p-3">
                <div className="mb-2 font-mono text-xs font-bold tracking-[0.1em] text-[#e62e2e] uppercase">
                  INSTANT GEAR, REVIVE &amp; POWERUP GIFTS
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => sendGift({ kind: 'heal_revive' }, 'Full Heal & Revive')}
                    className="cursor-pointer border border-[#66bb6a]/70 bg-[#66bb6a]/15 py-2 font-mono text-xs font-bold text-[#a5d6a7] uppercase transition hover:bg-[#66bb6a]/25"
                  >
                    FULL HEAL + INSTANT REVIVE
                  </button>
                  <button
                    type="button"
                    onClick={() => sendGift({ kind: 'max_gear' }, 'All Guns Lv.5 + Tier VII + Perks')}
                    className="cursor-pointer border border-amber-400/70 bg-amber-500/15 py-2 font-mono text-xs font-bold text-amber-200 uppercase transition hover:bg-amber-500/30"
                  >
                    MAX GUNS LV.5 + TIER VII + PERKS
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {(
                    [
                      { id: 'medkit', label: 'MEDKIT' },
                      { id: 'rapid', label: '2× FIRE' },
                      { id: 'instakill', label: '1-HIT (12s)' },
                      { id: 'double', label: '2× $$$' },
                      { id: 'ammo', label: 'AMMO' },
                      { id: 'nuke', label: 'NUKE' },
                    ] as const
                  ).map((pk) => (
                    <button
                      key={pk.id}
                      type="button"
                      onClick={() => sendGift({ kind: 'powerup', powerup: pk.id }, `${pk.label} Powerup`)}
                      className="cursor-pointer border border-[rgba(230,46,46,0.3)] bg-[#140808] py-1.5 font-mono text-[10px] font-bold text-[#fdeaea] transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                    >
                      {pk.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'currency' && (
            <div className="space-y-4">
              {/* Credits Injector */}
              <div className="border border-amber-400/40 bg-[#1b0a0a] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-xs font-bold tracking-[0.1em] text-amber-300 uppercase">ADD CREDITS ($)</span>
                  <span className="font-mono text-xs font-bold tabular-nums text-amber-200">
                    Current: ${hud.credits.toLocaleString()}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {[10000, 100000, 1000000, 10000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => engine.devGiveCredits(amt)}
                      className="cursor-pointer border border-amber-400/55 bg-amber-500/15 py-2 font-mono text-xs font-bold text-amber-200 transition hover:bg-amber-500/30"
                    >
                      +${amt >= 1000000 ? `${amt / 1000000}M` : `${amt / 1000}K`}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={customCredits}
                    onChange={(e) => setCustomCredits(e.target.value)}
                    className="flex-1 border border-[rgba(230,46,46,0.34)] bg-[#140808] px-3 py-1.5 font-mono text-xs text-[#fdeaea] outline-none focus:border-amber-400"
                    placeholder="Custom credits amount"
                  />
                  <button
                    type="button"
                    onClick={() => engine.devGiveCredits(Number(customCredits) || 0)}
                    className="cursor-pointer border border-amber-400 bg-amber-400 px-4 py-1.5 font-mono text-xs font-black text-[#140808] uppercase hover:bg-amber-300"
                  >
                    GIVE CREDITS
                  </button>
                </div>
              </div>

              {/* Score / Points Injector */}
              <div className="border border-[rgba(230,46,46,0.35)] bg-[#1b0a0a] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-xs font-bold tracking-[0.1em] text-[#e62e2e] uppercase">ADD POINTS (SCORE)</span>
                  <span className="font-mono text-xs font-bold tabular-nums text-[#fdeaea]">
                    Current: {hud.score.toLocaleString()} pts
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {[10000, 100000, 1000000, 10000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => engine.devGiveScore(amt)}
                      className="cursor-pointer border border-[rgba(230,46,46,0.45)] bg-[#140808] py-2 font-mono text-xs font-bold text-[#fdeaea] transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                    >
                      +{amt >= 1000000 ? `${amt / 1000000}M` : `${amt / 1000}K`} PTS
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={customScore}
                    onChange={(e) => setCustomScore(e.target.value)}
                    className="flex-1 border border-[rgba(230,46,46,0.34)] bg-[#140808] px-3 py-1.5 font-mono text-xs text-[#fdeaea] outline-none focus:border-[#e62e2e]"
                    placeholder="Custom points amount"
                  />
                  <button
                    type="button"
                    onClick={() => engine.devGiveScore(Number(customScore) || 0)}
                    className="cursor-pointer border border-[#e62e2e] bg-[#e62e2e] px-4 py-1.5 font-mono text-xs font-black text-[#140808] uppercase hover:bg-[#ff4242]"
                  >
                    GIVE POINTS
                  </button>
                </div>
              </div>

              {/* Kill Counter Booster */}
              <div className="border border-[rgba(230,46,46,0.35)] bg-[#1b0a0a] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-xs font-bold tracking-[0.1em] text-[#e62e2e] uppercase">ADD KILLS (CAMO MILESTONES)</span>
                  <span className="font-mono text-xs font-bold tabular-nums text-[#fdeaea]">Match Kills: {hud.kills}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[25, 100, 500].map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => engine.devAddKills(k)}
                      className="cursor-pointer border border-[#e62e2e]/60 bg-[#e62e2e]/15 py-2 font-mono text-xs font-bold text-[#fdeaea] transition hover:bg-[#e62e2e] hover:text-[#140808]"
                    >
                      +{k} KILLS
                    </button>
                  ))}
                </div>
              </div>

              {/* Global Leaderboard Score Remover (Non-Banning) */}
              {onRemoveLeaderboardScore && (
                <div className="border border-amber-400/50 bg-[#1b0a0a] p-3">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-amber-300" />
                      <span className="font-mono text-xs font-bold tracking-[0.08em] text-amber-300 uppercase">
                        GLOBAL LEADERBOARD RESET (ADMIN)
                      </span>
                    </div>
                    {profileUid && (
                      <button
                        type="button"
                        disabled={lbResettingUid === profileUid}
                        onClick={() =>
                          lbConfirmUid === profileUid
                            ? void handleLeaderboardClear(profileUid, profileName || 'Itztathim')
                            : setLbConfirmUid(profileUid)
                        }
                        className={`inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] font-bold uppercase transition disabled:opacity-60 ${
                          lbConfirmUid === profileUid
                            ? 'border-[#e62e2e] bg-[#e62e2e] text-[#140808]'
                            : 'border-[#e62e2e]/60 bg-[#140808] text-[#fdeaea] hover:bg-[#e62e2e]/20'
                        }`}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>
                          {lbResettingUid === profileUid
                            ? 'CLEARING MY SCORE...'
                            : lbConfirmUid === profileUid
                              ? 'CLICK AGAIN TO CONFIRM SELF CLEAR'
                              : 'REMOVE MY SCORE FROM LEADERBOARD'}
                        </span>
                      </button>
                    )}
                  </div>
                  <p className="mb-2.5 text-[10px] text-[#fdeaea]/60">
                    Removes a player&apos;s current score from the leaderboard (including yours) so test points don&apos;t
                    stay ranked. Players are not banned and automatically rejoin as soon as they score again.
                  </p>

                  {lbFeedback && (
                    <div className="mb-2 border border-amber-400/50 bg-amber-500/10 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-amber-200">
                      {lbFeedback}
                    </div>
                  )}

                  {leaderboard.length === 0 ? (
                    <div className="border border-dashed border-[rgba(230,46,46,0.3)] bg-[#140808] px-3 py-2 text-center font-mono text-[11px] text-[#fdeaea]/55">
                      No players currently ranked on the leaderboard.
                    </div>
                  ) : (
                    <div className="custom-scroll max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                      {leaderboard.map((entry, idx) => {
                        const isSelf = profileUid === entry.uid;
                        const isConfirm = lbConfirmUid === entry.uid;
                        const isResetting = lbResettingUid === entry.uid;
                        return (
                          <div
                            key={entry.uid}
                            className="flex flex-wrap items-center justify-between gap-2 border border-[rgba(230,46,46,0.22)] bg-[#140808] px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="font-mono text-[10px] font-black text-amber-300">#{idx + 1}</span>
                              <span className="truncate font-mono text-[11px] font-bold text-[#fdeaea]">
                                {entry.displayName}
                              </span>
                              {isSelf && (
                                <span className="border border-[#66bb6a]/50 bg-[#66bb6a]/15 px-1 py-0.5 font-mono text-[9px] font-black text-[#a5d6a7]">
                                  YOU
                                </span>
                              )}
                              <span className="font-mono text-[10px] text-[#e62e2e]">W{entry.bestWave}</span>
                              <span className="font-mono text-[10px] font-bold tabular-nums text-amber-300">
                                {entry.bestScore.toLocaleString()} pts
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {isConfirm ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isResetting}
                                    onClick={() => void handleLeaderboardClear(entry.uid, entry.displayName)}
                                    className="cursor-pointer border border-[#e62e2e] bg-[#e62e2e] px-2 py-0.5 font-mono text-[9px] font-black text-[#140808] hover:bg-[#ff4242] disabled:opacity-60"
                                  >
                                    {isResetting ? '...' : 'CONFIRM'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isResetting}
                                    onClick={() => setLbConfirmUid(null)}
                                    className="cursor-pointer border border-[rgba(230,46,46,0.3)] bg-[#1b0a0a] px-2 py-0.5 font-mono text-[9px] font-bold text-[#fdeaea]/75 hover:border-[#e62e2e]"
                                  >
                                    CANCEL
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setLbConfirmUid(entry.uid)}
                                  className="inline-flex cursor-pointer items-center gap-1 border border-[#e62e2e]/50 bg-[#e62e2e]/12 px-2 py-0.5 font-mono text-[9px] font-bold text-[#fdeaea] transition hover:bg-[#e62e2e] hover:text-[#140808]"
                                >
                                  <Trash2 className="h-2.5 w-2.5" />
                                  <span>{isSelf ? 'REMOVE MY SCORE' : 'REMOVE SCORE'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'gear' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => engine.devBuyEverything()}
                className="flex w-full cursor-pointer items-center justify-center gap-2 border-2 border-amber-300 bg-gradient-to-r from-amber-500/25 via-[#e62e2e]/20 to-amber-500/25 py-3 font-mono text-xs font-black tracking-[0.08em] text-[#fdeaea] uppercase transition hover:brightness-115"
              >
                <PackageOpen className="h-5 w-5 text-amber-300" />
                <span>UNLOCK &amp; MAX EVERYTHING (11 GUNS LV.5 + TIER VII + ALL CAMOS + PERKS + SQUAD)</span>
              </button>

              <div className="border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] p-3">
                <div className="mb-2 font-mono text-xs font-bold tracking-[0.1em] text-[#e62e2e] uppercase">
                  INSTANT POWERUPS &amp; ORBITAL STRIKES
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('medkit')}
                    className="cursor-pointer border border-[#66bb6a]/60 bg-[#66bb6a]/15 py-2 font-mono text-xs font-bold text-[#a5d6a7] transition hover:bg-[#66bb6a]/25"
                  >
                    + MEDKIT HEAL
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('rapid')}
                    className="cursor-pointer border border-[rgba(230,46,46,0.4)] bg-[#140808] py-2 font-mono text-xs font-bold text-[#fdeaea] transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                  >
                    2× RAPID FIRE (14s)
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('instakill')}
                    className="cursor-pointer border border-[#e62e2e]/65 bg-[#e62e2e]/15 py-2 font-mono text-xs font-bold text-[#fdeaea] transition hover:bg-[#e62e2e] hover:text-[#140808]"
                  >
                    INSTA-KILL (12s)
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('double')}
                    className="cursor-pointer border border-amber-400/60 bg-amber-500/15 py-2 font-mono text-xs font-bold text-amber-200 transition hover:bg-amber-500/30"
                  >
                    2× CREDITS (18s)
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('ammo')}
                    className="cursor-pointer border border-[rgba(230,46,46,0.4)] bg-[#140808] py-2 font-mono text-xs font-bold text-[#fdeaea] transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                  >
                    REFILL ALL AMMO
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devTriggerEmp()}
                    className="cursor-pointer border border-[rgba(230,46,46,0.4)] bg-[#140808] py-2 font-mono text-xs font-bold text-[#fdeaea] transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                  >
                    FIRE ORBITAL EMP
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => engine.devGrantPowerup('nuke')}
                  className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 border border-[#e62e2e] bg-[#e62e2e] py-2.5 font-mono text-xs font-black tracking-[0.1em] text-[#140808] uppercase transition hover:bg-[#ff4242]"
                >
                  <Bomb className="h-4 w-4" />
                  <span>DROP TACTICAL NUKE</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'world' && (
            <div className="space-y-4">
              {/* Google Sites Standalone HTML Bundle Export */}
              <div className="border border-amber-400/50 bg-[#1b0a0a] p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold tracking-[0.08em] text-amber-200 uppercase">
                    GOOGLE SITES SINGLE-FILE HTML BUNDLE
                  </span>
                  <span className="font-mono text-[10px] text-amber-100/70">dead-zone-3d-singlefile.html</span>
                </div>
                <p className="mb-2.5 text-[11px] text-[#fdeaea]/70">
                  Copy or download the full self-contained HTML bundle (includes Admin Developer title, cheat menu &amp;
                  Co-op Squad Gifting) and paste it into a Google Sites Embed Code block.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyGoogleSitesBundle()}
                    className="flex cursor-pointer items-center justify-center gap-1.5 border border-amber-300 bg-amber-400 px-3 py-2 font-mono text-xs font-black text-[#140808] uppercase transition hover:bg-amber-300"
                  >
                    {bundleCopyState === 'copied' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>
                      {bundleCopyState === 'copying'
                        ? 'LOADING BUNDLE...'
                        : bundleCopyState === 'copied'
                          ? 'COPIED HTML TO CLIPBOARD'
                          : bundleCopyState === 'error'
                            ? 'CLIPBOARD BLOCKED — USE DOWNLOAD'
                            : 'COPY GOOGLE SITES HTML'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadGoogleSitesBundle()}
                    className="flex cursor-pointer items-center justify-center gap-1.5 border border-[rgba(230,46,46,0.45)] bg-[#140808] px-3 py-2 font-mono text-xs font-bold text-[#fdeaea] uppercase transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                  >
                    <Download className="h-4 w-4 text-[#e62e2e]" />
                    <span>DOWNLOAD .HTML BUNDLE</span>
                  </button>
                </div>
              </div>

              {/* Switch Map Sector */}
              <div className="border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] p-3">
                <div className="mb-2 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.08em] text-[#e62e2e] uppercase">
                  <MapPin className="h-4 w-4" />
                  <span>SWITCH SECTOR MAP (ACTIVE: SECTOR {hud.mapStage})</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {([1, 2, 3, 4, 5, 6, 7] as const).map((s) => ({
                    s,
                    name: `SECTOR ${s}: ${MAP_NAMES[s].toUpperCase()}`,
                  })).map((m) => (
                    <button
                      key={m.s}
                      type="button"
                      onClick={() => engine.devSwitchMap(m.s)}
                      className={`cursor-pointer border py-2 font-mono text-[10px] font-bold transition ${
                        hud.mapStage === m.s
                          ? 'border-[#e62e2e] bg-[#e62e2e] text-[#140808]'
                          : 'border-[rgba(230,46,46,0.28)] bg-[#140808] text-[#fdeaea]/80 hover:border-[#e62e2e]'
                      }`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Jump Wave */}
              <div className="border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] p-3">
                <div className="mb-2 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.08em] text-[#a5d6a7] uppercase">
                  <Layers className="h-4 w-4" />
                  <span>JUMP TO ANY WAVE (CURRENT: WAVE {hud.wave})</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                  {[1, 11, 21, 31, 41, 51, 61, 100].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => engine.devJumpWave(w)}
                      className="cursor-pointer border border-[rgba(230,46,46,0.3)] bg-[#140808] py-1.5 font-mono text-xs font-bold text-[#fdeaea] transition hover:border-[#66bb6a] hover:text-[#a5d6a7]"
                    >
                      W{w}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={customWave}
                    onChange={(e) => setCustomWave(e.target.value)}
                    className="flex-1 border border-[rgba(230,46,46,0.34)] bg-[#140808] px-3 py-1.5 font-mono text-xs text-[#fdeaea] outline-none focus:border-[#66bb6a]"
                    placeholder="Custom wave number"
                  />
                  <button
                    type="button"
                    onClick={() => engine.devJumpWave(Number(customWave) || 1)}
                    className="cursor-pointer border border-[#66bb6a] bg-[#66bb6a] px-4 py-1.5 font-mono text-xs font-black text-[#140808] uppercase hover:bg-[#7cc980]"
                  >
                    JUMP WAVE
                  </button>
                </div>
              </div>

              {/* Random Event Trigger (Wave 5, 10, 15... / Sandbox) */}
              <div className="border border-[rgba(230,46,46,0.34)] bg-[#1b0a0a] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.08em] text-[#e62e2e] uppercase">
                    <Sparkles className="h-4 w-4" />
                    <span>TRIGGER RANDOM EVENT (30s)</span>
                  </div>
                  {hud.randomEvent && (
                    <span className="border border-[#e62e2e]/50 bg-[#140808] px-2 py-0.5 font-mono text-[10px] font-bold text-[#fdeaea]">
                      {RANDOM_EVENTS[hud.randomEvent.id].shortName} {hud.randomEvent.timer.toFixed(1)}s
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  <button
                    type="button"
                    onClick={() => engine.devTriggerRandomEvent()}
                    className="cursor-pointer border border-amber-400/70 bg-amber-500/20 px-2 py-2 font-mono text-[10px] font-bold text-amber-200 uppercase transition hover:bg-amber-500/35"
                  >
                    RANDOM PICK
                  </button>
                  {RANDOM_EVENT_ORDER.map((evtId) => {
                    const def = RANDOM_EVENTS[evtId];
                    const active = hud.randomEvent?.id === evtId;
                    return (
                      <button
                        key={evtId}
                        type="button"
                        onClick={() => engine.devTriggerRandomEvent(evtId)}
                        className={`cursor-pointer border px-2 py-2 font-mono text-[10px] font-bold uppercase transition ${
                          active
                            ? 'border-[#e62e2e] bg-[#e62e2e] text-[#140808]'
                            : 'border-[rgba(230,46,46,0.28)] bg-[#140808] text-[#fdeaea]/85 hover:border-[#e62e2e]'
                        }`}
                      >
                        {def.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Arena Wipe & Zombie Spawner */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => engine.devKillAllZombies(false)}
                  className="cursor-pointer border border-[#e62e2e]/70 bg-[#e62e2e]/15 py-2.5 font-mono text-xs font-bold text-[#fdeaea] uppercase transition hover:bg-[#e62e2e] hover:text-[#140808]"
                >
                  KILL ALL ACTIVE SPECTERS ({hud.zombiesRemaining})
                </button>
                <button
                  type="button"
                  onClick={() => engine.devKillAllZombies(true)}
                  className="cursor-pointer border border-[rgba(230,46,46,0.45)] bg-[#1b0a0a] py-2.5 font-mono text-xs font-bold text-[#fdeaea] uppercase transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/15"
                >
                  CLEAR &amp; SKIP CURRENT WAVE
                </button>
              </div>

              <div className="border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold tracking-[0.1em] text-[#e62e2e] uppercase">SPAWN SPECTER / BOSS</span>
                  <div className="flex items-center gap-1 border border-[rgba(230,46,46,0.34)] bg-[#140808] p-0.5">
                    {([1, 5] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setSpawnCount(cnt)}
                        className={`cursor-pointer px-2 py-0.5 font-mono text-[10px] font-black ${
                          spawnCount === cnt ? 'bg-[#e62e2e] text-[#140808]' : 'text-[#fdeaea]/60 hover:text-[#fdeaea]'
                        }`}
                      >
                        ×{cnt}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {ZOMBIE_SPAWN_LIST.map((zk) => {
                    const def = ZOMBIE_TYPES[zk];
                    return (
                      <button
                        key={zk}
                        type="button"
                        onClick={() => engine.devSpawnZombie(zk, spawnCount)}
                        className={`cursor-pointer border px-2 py-2 font-mono text-[10px] font-bold uppercase transition ${
                          def.isBoss
                            ? 'border-amber-400/70 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30'
                            : 'border-[rgba(230,46,46,0.28)] bg-[#140808] text-[#fdeaea]/85 hover:border-[#e62e2e] hover:text-[#fdeaea]'
                        }`}
                      >
                        +{spawnCount} {def.name.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Version Guard / Outdated Update Broadcast */}
              <div className="border border-[rgba(230,46,46,0.34)] bg-[#1b0a0a] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.08em] text-[#e62e2e] uppercase">
                    <Shield className="h-4 w-4" />
                    <span>VERSION GUARD (WRONG-UPDATE ALERT)</span>
                  </div>
                  <span className="border border-[rgba(230,46,46,0.35)] bg-[#140808] px-2 py-0.5 font-mono text-[10px] font-bold text-[#fdeaea]">
                    BUILD {GAME_VERSION_LABEL} · CLOUD {cloudVersion ? cloudVersion.versionLabel : 'UNSET'}
                  </span>
                </div>
                <p className="mb-2.5 text-[11px] leading-relaxed text-[#fdeaea]/65">
                  Any player on a build older than the Cloud version (web tab, standalone HTML file, or Co-op joiner) is alerted that they are not on the right update.
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={targetUpdateInput}
                    onChange={(e) => setTargetUpdateInput(e.target.value)}
                    className="w-24 border border-[rgba(230,46,46,0.34)] bg-[#140808] px-2.5 py-1.5 font-mono text-xs text-[#fdeaea] outline-none focus:border-[#e62e2e]"
                    placeholder={String(GAME_UPDATE_NUMBER)}
                  />
                  {onPublishCloudVersion && (
                    <button
                      type="button"
                      disabled={versionPublishState === 'saving'}
                      onClick={() => {
                        const parsed = Math.max(1, Math.min(100000, Math.floor(Number(targetUpdateInput) || GAME_UPDATE_NUMBER)));
                        setVersionPublishState('saving');
                        setVersionPublishMsg(null);
                        void onPublishCloudVersion(parsed)
                          .then((res) => {
                            setVersionPublishState('saved');
                            setVersionPublishMsg(`Published ${res.versionLabel} as latest update.`);
                          })
                          .catch((err) => {
                            setVersionPublishState('error');
                            setVersionPublishMsg(err instanceof Error ? err.message : 'Failed to publish version.');
                          });
                      }}
                      className="cursor-pointer border border-[#66bb6a] bg-[#66bb6a] px-3 py-1.5 font-mono text-[11px] font-black text-[#140808] uppercase transition hover:bg-[#7cc980] disabled:opacity-50"
                    >
                      {versionPublishState === 'saving' ? 'PUBLISHING...' : `PUBLISH v.${Math.max(1, Math.floor(Number(targetUpdateInput) || GAME_UPDATE_NUMBER))}`}
                    </button>
                  )}
                  {onPreviewWrongUpdate && (
                    <button
                      type="button"
                      onClick={() => {
                        engine.devTogglePanel(false);
                        onPreviewWrongUpdate();
                      }}
                      className="cursor-pointer border border-[#e62e2e]/70 bg-[#140808] px-3 py-1.5 font-mono text-[11px] font-bold text-[#fdeaea] uppercase transition hover:border-[#e62e2e] hover:bg-[#e62e2e]/20"
                    >
                      PREVIEW ALERT
                    </button>
                  )}
                </div>
                {versionPublishMsg && (
                  <div
                    className={`mt-2 font-mono text-[10px] font-bold ${
                      versionPublishState === 'error' ? 'text-[#e62e2e]' : 'text-[#a5d6a7]'
                    }`}
                  >
                    {versionPublishMsg}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

