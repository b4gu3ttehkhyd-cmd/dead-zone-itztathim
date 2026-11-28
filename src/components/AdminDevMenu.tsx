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
  HudSnapshot,
  isAdminDeveloper,
  LeaderboardEntry,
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
    className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors duration-150 ${
      active
        ? 'border-amber-400/90 bg-gradient-to-r from-amber-500/20 via-emerald-500/15 to-cyan-500/20 shadow-[0_0_16px_rgba(251,191,36,0.2)]'
        : 'border-slate-700/80 bg-slate-900/90 hover:border-slate-500 hover:bg-slate-800/80'
    }`}
  >
    <div className="flex min-w-0 items-center gap-2.5">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
          active
            ? 'border-amber-300/80 bg-amber-400/20 text-amber-200'
            : 'border-slate-700 bg-slate-800 text-slate-400'
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className={`truncate font-display text-xs font-black ${active ? 'text-white' : 'text-slate-200'}`}>
          {label}
        </div>
        <div className="truncate text-[10px] text-slate-400">{hint}</div>
      </div>
    </div>
    <span
      className={`shrink-0 rounded-md px-2 py-0.5 font-display text-[10px] font-black ${
        active ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-400'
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
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/90 p-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) engine.devTogglePanel(false);
      }}
    >
      <div
        style={menuScale === 1 ? undefined : { transform: `scale(${menuScale})`, transformOrigin: 'center' }}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-amber-400/80 bg-slate-950/98 shadow-[0_0_50px_rgba(251,191,36,0.28)]"
      >
        {/* Top Admin Header */}
        <div className="admin-dev-row flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/40 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/80 bg-amber-500/20 text-amber-200">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-display text-sm font-black tracking-wider text-amber-200 sm:text-base">
                  Itztathim
                </h2>
                <span className="text-xs text-slate-400">•</span>
                <AdminDevBadge size="xs" />
                <span className="font-display text-xs font-black tracking-wider text-amber-200/80 sm:text-sm">
                  CONSOLE
                </span>
              </div>
              <p className="text-[10px] text-amber-100/75">
                Exclusive Developer Sandbox • Wave {hud.wave} • ${hud.credits.toLocaleString()} Credits •{' '}
                {hud.score.toLocaleString()} Pts
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => engine.devActivateAllCheatPowers()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-cyan-300 px-3 py-1.5 font-display text-[11px] font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>GODLIKE ALL</span>
            </button>
            <button
              type="button"
              onClick={() => engine.devResetAllCheats()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-600 bg-slate-900 px-2.5 py-1.5 font-display text-[10px] font-bold text-slate-200 hover:border-rose-400 hover:text-rose-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>RESET</span>
            </button>
            <button
              type="button"
              onClick={() => engine.devTogglePanel(false)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 font-display text-[10px] font-black text-white hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" />
              <span>{hud.screen === 'playing' ? 'RESUME' : 'CLOSE'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-5 gap-1 border-b border-slate-800 bg-slate-900/70 p-1.5">
          {(
            [
              { id: 'powers', label: 'POWERS', icon: <Zap className="h-3.5 w-3.5" /> },
              {
                id: 'gifts',
                label: isCoop ? `GIFTS (${players.length})` : 'SQUAD GIFTS',
                icon: <Gift className="h-3.5 w-3.5" />,
              },
              { id: 'currency', label: 'POINTS & $', icon: <Plus className="h-3.5 w-3.5" /> },
              { id: 'gear', label: 'GEAR & DROPS', icon: <Swords className="h-3.5 w-3.5" /> },
              { id: 'world', label: 'WORLD & HTML', icon: <Skull className="h-3.5 w-3.5" /> },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex cursor-pointer items-center justify-center gap-1 rounded-lg px-1 py-2 font-display text-[9px] font-black transition sm:text-[11px] ${
                tab === item.id
                  ? 'border border-amber-400/80 bg-amber-500/20 text-amber-200 shadow'
                  : 'border border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Tab Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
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
                  hint="[SPACE] Fly Up • [CTRL / Q] Fly Down"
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
                  label="Freeze All Zombies"
                  hint="Stops zombie movement, spawns & attacks"
                  icon={<Snowflake className="h-4 w-4" />}
                  onClick={() => engine.devToggleFreezeZombies()}
                />
              </div>

              {/* Super Speed Multiplier */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display text-xs font-black text-cyan-200">
                    <Gauge className="h-4 w-4 text-cyan-300" />
                    <span>SUPER SPEED MULTIPLIER (UNLIMITED STAMINA)</span>
                  </div>
                  <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono text-xs font-bold text-cyan-200">
                    {hud.devSpeedMult}×
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {DEV_SPEED_PRESETS.map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      onClick={() => engine.devSetSpeedMult(mult)}
                      className={`cursor-pointer rounded-lg border py-2 font-display text-xs font-black transition ${
                        hud.devSpeedMult === mult
                          ? 'border-cyan-300 bg-cyan-400/25 text-white'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-cyan-500/60'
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
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-400/70 bg-emerald-500/15 py-2.5 font-display text-xs font-black text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Shield className="h-4 w-4" />
                  <span>FULL HEAL + REVIVE SELF &amp; SQUAD</span>
                </button>
                <button
                  type="button"
                  onClick={() => engine.devRepairAllDoors()}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-purple-400/70 bg-purple-500/15 py-2.5 font-display text-xs font-black text-purple-200 hover:bg-purple-500/25"
                >
                  <Wrench className="h-4 w-4" />
                  <span>REBUILD &amp; LV.5 ALL SECTOR DOORS</span>
                </button>
              </div>
            </>
          )}

          {tab === 'gifts' && (
            <div className="space-y-4">
              {/* Step 1: Click Player / Group in Co-op */}
              <div className="rounded-xl border border-amber-400/40 bg-slate-900/85 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-xs font-black text-amber-200">
                    <Users className="h-4 w-4 text-amber-300" />
                    <span>
                      {isCoop
                        ? `STEP 1: CLICK CO-OP PLAYER TO GIFT (ROOM ${hud.coop.roomCode})`
                        : 'STEP 1: TARGET PLAYER (JOIN OR HOST CO-OP TO GIFT TEAMMATES)'}
                    </span>
                  </div>
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 font-display text-[10px] font-black text-amber-200">
                    TARGET: {resolvedTargetName}
                  </span>
                </div>

                {isCoop ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTargetId('teammates')}
                        className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
                          selectedTargetId === 'teammates'
                            ? 'border-cyan-300 bg-cyan-500/25 text-white shadow'
                            : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-cyan-500/60'
                        }`}
                      >
                        <span className="font-display text-xs font-black">ALL TEAMMATES</span>
                        <span className="font-mono text-[10px] text-cyan-200">{teammates.length} player(s)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTargetId('all')}
                        className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
                          selectedTargetId === 'all'
                            ? 'border-amber-300 bg-amber-500/25 text-white shadow'
                            : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-amber-500/60'
                        }`}
                      >
                        <span className="font-display text-xs font-black">EVERYONE (SELF + SQUAD)</span>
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
                            className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition ${
                              selected
                                ? 'border-emerald-300 bg-emerald-500/20 shadow-[0_0_14px_rgba(52,211,153,0.28)]'
                                : 'border-slate-700/80 bg-slate-950/90 hover:border-slate-500'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-display text-xs font-black text-slate-950"
                                style={{ backgroundColor: colorHex }}
                              >
                                {p.slotIndex + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span
                                    className={`truncate font-display text-xs font-black ${
                                      isAdminDeveloper(p.name) ? 'text-amber-200' : 'text-white'
                                    }`}
                                  >
                                    {p.name}
                                  </span>
                                  {isSelf && (
                                    <span className="rounded bg-sky-500/25 px-1 py-0.2 font-display text-[8px] font-black text-sky-200">
                                      YOU
                                    </span>
                                  )}
                                  {p.isHost && (
                                    <span className="rounded bg-amber-500/25 px-1 py-0.2 font-display text-[8px] font-black text-amber-200">
                                      HOST
                                    </span>
                                  )}
                                  {p.downed && (
                                    <span className="rounded bg-rose-500/30 px-1 py-0.2 font-display text-[8px] font-black text-rose-200">
                                      DOWN
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono text-[10px] text-slate-400">
                                  HP {Math.round(p.hp)}/{Math.round(p.maxHp)} • {p.kills} Kills •{' '}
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
                                  className="cursor-pointer rounded-md border border-emerald-300 bg-emerald-400 px-2 py-0.5 font-display text-[9px] font-black text-slate-950 hover:bg-emerald-300"
                                >
                                  REVIVE
                                </button>
                              )}
                              <span
                                className={`rounded-md px-2 py-0.5 font-display text-[9px] font-black ${
                                  selected ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-400'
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
                  <div className="rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs text-slate-300">
                    You are currently in Solo mode. Open <span className="font-bold text-amber-300">Co-op Multiplayer</span> to
                    invite friends—their clickable player cards will appear right here automatically! (Testing below applies to{' '}
                    <span className="font-bold text-cyan-300">Itztathim</span>.)
                  </div>
                )}

                {giftFeedback && (
                  <div className="mt-2 rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-3 py-1.5 font-display text-[11px] font-black text-emerald-200">
                    {giftFeedback}
                  </div>
                )}
              </div>

              {/* Step 2: Quick Bundles */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => sendGift({ kind: 'godlike_bundle' }, 'Godlike Package')}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-400 via-yellow-300 to-cyan-300 py-2.5 font-display text-xs font-black text-slate-950 shadow-lg hover:brightness-110"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>GIVE GODLIKE PACKAGE (ALL + $1M)</span>
                </button>
                <button
                  type="button"
                  onClick={() => sendGift({ kind: 'revoke_powers' }, 'Clear Gifted Powers')}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-500/70 bg-rose-500/15 py-2.5 font-display text-xs font-black text-rose-200 hover:bg-rose-500/30"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>REVOKE GIFTED POWERS</span>
                </button>
              </div>

              {/* Credits & Score Gifts */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-amber-400/40 bg-slate-900/80 p-3">
                  <div className="mb-2 font-display text-xs font-black text-amber-300">GIVE CREDITS ($)</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[10000, 50000, 100000, 1000000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() =>
                          sendGift({ kind: 'credits', amount: amt }, `+$${amt.toLocaleString()} Credits`)
                        }
                        className="cursor-pointer rounded-lg border border-amber-400/60 bg-amber-500/15 py-1.5 font-display text-[11px] font-black text-amber-200 hover:bg-amber-500/30"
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
                      className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-white outline-none focus:border-amber-400"
                      placeholder="Custom $"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Math.max(1, Math.round(Number(giftCredits) || 0));
                        sendGift({ kind: 'credits', amount: amt }, `+$${amt.toLocaleString()} Credits`);
                      }}
                      className="cursor-pointer rounded-lg bg-amber-400 px-3 py-1 font-display text-[11px] font-black text-slate-950 hover:bg-amber-300"
                    >
                      SEND $
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-cyan-400/40 bg-slate-900/80 p-3">
                  <div className="mb-2 font-display text-xs font-black text-cyan-300">GIVE SCORE POINTS</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[10000, 50000, 100000, 1000000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() =>
                          sendGift({ kind: 'score', amount: amt }, `+${amt.toLocaleString()} Points`)
                        }
                        className="cursor-pointer rounded-lg border border-cyan-400/60 bg-cyan-500/15 py-1.5 font-display text-[11px] font-black text-cyan-200 hover:bg-cyan-500/30"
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
                      className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-white outline-none focus:border-cyan-400"
                      placeholder="Custom pts"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Math.max(1, Math.round(Number(giftScore) || 0));
                        sendGift({ kind: 'score', amount: amt }, `+${amt.toLocaleString()} Points`);
                      }}
                      className="cursor-pointer rounded-lg bg-cyan-400 px-3 py-1 font-display text-[11px] font-black text-slate-950 hover:bg-cyan-300"
                    >
                      SEND PTS
                    </button>
                  </div>
                </div>
              </div>

              {/* Grant / Remove Powers */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <div className="mb-2 font-display text-xs font-black text-emerald-200">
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
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2"
                    >
                      <span className="font-display text-[11px] font-black text-slate-200">{pwr.label}</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => sendGift(pwr.onGift, `${pwr.label} ON`)}
                          className="cursor-pointer rounded bg-emerald-400 px-2 py-0.5 font-display text-[10px] font-black text-slate-950 hover:bg-emerald-300"
                        >
                          GIVE ON
                        </button>
                        <button
                          type="button"
                          onClick={() => sendGift(pwr.offGift, `${pwr.label} OFF`)}
                          className="cursor-pointer rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-display text-[10px] font-black text-slate-300 hover:border-rose-400 hover:text-rose-200"
                        >
                          OFF
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Super Speed Grant */}
                <div className="mt-2.5">
                  <div className="mb-1 font-display text-[10px] font-black text-cyan-300">SUPER SPEED MULTIPLIER</div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {DEV_SPEED_PRESETS.map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => sendGift({ kind: 'speed', mult }, `${mult}× Speed`)}
                        className="cursor-pointer rounded-lg border border-cyan-500/40 bg-slate-950 py-1.5 font-display text-[11px] font-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/20"
                      >
                        {mult === 1 ? '1× RESET' : `${mult}× SPD`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Instant Gear & Powerups for Target */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <div className="mb-2 font-display text-xs font-black text-purple-200">
                  INSTANT GEAR, REVIVE &amp; POWERUP GIFTS
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => sendGift({ kind: 'heal_revive' }, 'Full Heal & Revive')}
                    className="cursor-pointer rounded-lg border border-emerald-400/70 bg-emerald-500/15 py-2 font-display text-xs font-black text-emerald-200 hover:bg-emerald-500/30"
                  >
                    FULL HEAL + INSTANT REVIVE
                  </button>
                  <button
                    type="button"
                    onClick={() => sendGift({ kind: 'max_gear' }, 'All Guns Lv.5 + Tier VII + Perks')}
                    className="cursor-pointer rounded-lg border border-amber-400/70 bg-amber-500/15 py-2 font-display text-xs font-black text-amber-200 hover:bg-amber-500/30"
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
                      className="cursor-pointer rounded-lg border border-slate-700 bg-slate-950 py-1.5 font-display text-[10px] font-black text-slate-200 hover:border-amber-400 hover:text-amber-200"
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
              <div className="rounded-xl border border-amber-400/40 bg-slate-900/80 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-xs font-black text-amber-300">ADD CREDITS ($)</span>
                  <span className="font-mono text-xs font-bold text-amber-200">
                    Current: ${hud.credits.toLocaleString()}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {[10000, 100000, 1000000, 10000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => engine.devGiveCredits(amt)}
                      className="cursor-pointer rounded-lg border border-amber-400/60 bg-amber-500/15 py-2 font-display text-xs font-black text-amber-200 hover:bg-amber-500/30"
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
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-amber-400"
                    placeholder="Custom credits amount"
                  />
                  <button
                    type="button"
                    onClick={() => engine.devGiveCredits(Number(customCredits) || 0)}
                    className="cursor-pointer rounded-lg bg-amber-400 px-4 py-1.5 font-display text-xs font-black text-slate-950 hover:bg-amber-300"
                  >
                    GIVE CREDITS
                  </button>
                </div>
              </div>

              {/* Score / Points Injector */}
              <div className="rounded-xl border border-cyan-400/40 bg-slate-900/80 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-xs font-black text-cyan-300">ADD POINTS (SCORE)</span>
                  <span className="font-mono text-xs font-bold text-cyan-200">
                    Current: {hud.score.toLocaleString()} pts
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {[10000, 100000, 1000000, 10000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => engine.devGiveScore(amt)}
                      className="cursor-pointer rounded-lg border border-cyan-400/60 bg-cyan-500/15 py-2 font-display text-xs font-black text-cyan-200 hover:bg-cyan-500/30"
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
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-cyan-400"
                    placeholder="Custom points amount"
                  />
                  <button
                    type="button"
                    onClick={() => engine.devGiveScore(Number(customScore) || 0)}
                    className="cursor-pointer rounded-lg bg-cyan-400 px-4 py-1.5 font-display text-xs font-black text-slate-950 hover:bg-cyan-300"
                  >
                    GIVE POINTS
                  </button>
                </div>
              </div>

              {/* Kill Counter Booster */}
              <div className="rounded-xl border border-rose-400/40 bg-slate-900/80 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-xs font-black text-rose-300">ADD KILLS (CAMO MILESTONES)</span>
                  <span className="font-mono text-xs font-bold text-rose-200">Match Kills: {hud.kills}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[25, 100, 500].map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => engine.devAddKills(k)}
                      className="cursor-pointer rounded-lg border border-rose-400/60 bg-rose-500/15 py-2 font-display text-xs font-black text-rose-200 hover:bg-rose-500/30"
                    >
                      +{k} KILLS
                    </button>
                  ))}
                </div>
              </div>

              {/* Global Leaderboard Score Remover (Non-Banning) */}
              {onRemoveLeaderboardScore && (
                <div className="rounded-xl border border-amber-400/50 bg-slate-900/90 p-3">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-amber-300" />
                      <span className="font-display text-xs font-black text-amber-300">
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
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-display text-[10px] font-black transition disabled:opacity-60 ${
                          lbConfirmUid === profileUid
                            ? 'border-rose-300 bg-rose-600 text-white hover:bg-rose-500'
                            : 'border-rose-500/60 bg-rose-950/60 text-rose-200 hover:border-rose-400 hover:text-white'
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
                  <p className="mb-2.5 text-[10px] text-slate-400">
                    Removes a player&apos;s current score from the leaderboard (including yours) so test points don&apos;t
                    stay ranked. Players are not banned and automatically rejoin as soon as they score again.
                  </p>

                  {lbFeedback && (
                    <div className="mb-2 rounded-lg border border-amber-400/50 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200">
                      {lbFeedback}
                    </div>
                  )}

                  {leaderboard.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/60 px-3 py-2 text-center text-[11px] text-slate-400">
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
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/90 px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="font-mono text-[10px] font-black text-amber-300">#{idx + 1}</span>
                              <span className="truncate font-display text-[11px] font-bold text-white">
                                {entry.displayName}
                              </span>
                              {isSelf && (
                                <span className="rounded bg-emerald-500/20 px-1 py-0.5 font-mono text-[9px] font-black text-emerald-300">
                                  YOU
                                </span>
                              )}
                              <span className="font-mono text-[10px] text-sky-300">W{entry.bestWave}</span>
                              <span className="font-mono text-[10px] font-bold text-amber-300">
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
                                    className="cursor-pointer rounded bg-rose-600 px-2 py-0.5 font-display text-[9px] font-black text-white hover:bg-rose-500 disabled:opacity-60"
                                  >
                                    {isResetting ? '...' : 'CONFIRM'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isResetting}
                                    onClick={() => setLbConfirmUid(null)}
                                    className="cursor-pointer rounded border border-slate-600 bg-slate-800 px-2 py-0.5 font-display text-[9px] font-bold text-slate-300 hover:bg-slate-700"
                                  >
                                    CANCEL
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setLbConfirmUid(entry.uid)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-500/50 bg-rose-950/60 px-2 py-0.5 font-display text-[9px] font-black text-rose-200 hover:border-rose-400 hover:bg-rose-900/70 hover:text-white"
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
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-amber-300 bg-gradient-to-r from-amber-500/30 via-purple-500/25 to-cyan-500/30 py-3 font-display text-sm font-black text-white shadow-lg hover:brightness-110"
              >
                <PackageOpen className="h-5 w-5 text-amber-300" />
                <span>UNLOCK &amp; MAX EVERYTHING (11 GUNS LV.5 + TIER VII + ALL CAMOS + PERKS + SQUAD)</span>
              </button>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <div className="mb-2 font-display text-xs font-black text-slate-200">
                  INSTANT POWERUPS &amp; ORBITAL STRIKES
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('medkit')}
                    className="cursor-pointer rounded-lg border border-emerald-400/60 bg-emerald-500/15 py-2 font-display text-xs font-black text-emerald-200 hover:bg-emerald-500/30"
                  >
                    + MEDKIT HEAL
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('rapid')}
                    className="cursor-pointer rounded-lg border border-cyan-400/60 bg-cyan-500/15 py-2 font-display text-xs font-black text-cyan-200 hover:bg-cyan-500/30"
                  >
                    2× RAPID FIRE (14s)
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('instakill')}
                    className="cursor-pointer rounded-lg border border-rose-400/60 bg-rose-500/15 py-2 font-display text-xs font-black text-rose-200 hover:bg-rose-500/30"
                  >
                    INSTA-KILL (12s)
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('double')}
                    className="cursor-pointer rounded-lg border border-amber-400/60 bg-amber-500/15 py-2 font-display text-xs font-black text-amber-200 hover:bg-amber-500/30"
                  >
                    2× CREDITS (18s)
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devGrantPowerup('ammo')}
                    className="cursor-pointer rounded-lg border border-sky-400/60 bg-sky-500/15 py-2 font-display text-xs font-black text-sky-200 hover:bg-sky-500/30"
                  >
                    REFILL ALL AMMO
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.devTriggerEmp()}
                    className="cursor-pointer rounded-lg border border-indigo-400/60 bg-indigo-500/20 py-2 font-display text-xs font-black text-indigo-200 hover:bg-indigo-500/35"
                  >
                    FIRE ORBITAL EMP
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => engine.devGrantPowerup('nuke')}
                  className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-orange-400/80 bg-orange-500/20 py-2.5 font-display text-xs font-black text-orange-200 hover:bg-orange-500/35"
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
              <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-black text-amber-200">
                    GOOGLE SITES SINGLE-FILE HTML BUNDLE
                  </span>
                  <span className="font-mono text-[10px] text-amber-100/75">dead-zone-3d-singlefile.html</span>
                </div>
                <p className="mb-2.5 text-[11px] text-slate-300">
                  Copy or download the full self-contained HTML bundle (includes Admin Developer title, cheat menu &amp;
                  Co-op Squad Gifting) and paste it into a Google Sites Embed Code block.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyGoogleSitesBundle()}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-400 px-3 py-2 font-display text-xs font-black text-slate-950 hover:bg-amber-300"
                  >
                    {bundleCopyState === 'copied' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>
                      {bundleCopyState === 'copying'
                        ? 'LOADING BUNDLE...'
                        : bundleCopyState === 'copied'
                          ? 'COPIED HTML TO CLIPBOARD!'
                          : bundleCopyState === 'error'
                            ? 'CLIPBOARD BLOCKED — USE DOWNLOAD'
                            : 'COPY GOOGLE SITES HTML'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadGoogleSitesBundle()}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-cyan-400/70 bg-cyan-500/20 px-3 py-2 font-display text-xs font-black text-cyan-100 hover:bg-cyan-500/30"
                  >
                    <Download className="h-4 w-4" />
                    <span>DOWNLOAD .HTML BUNDLE</span>
                  </button>
                </div>
              </div>

              {/* Switch Map Sector */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <div className="mb-2 flex items-center gap-2 font-display text-xs font-black text-slate-200">
                  <MapPin className="h-4 w-4 text-amber-300" />
                  <span>SWITCH SECTOR MAP (ACTIVE: SECTOR {hud.mapStage})</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {(
                    [
                      { s: 1, name: 'SECTOR 1: SUBURBAN' },
                      { s: 2, name: 'SECTOR 2: BIO-LAB' },
                      { s: 3, name: 'SECTOR 3: DARK CORE' },
                      { s: 4, name: 'SECTOR 4: OBSIDIAN RIFT' },
                      { s: 5, name: 'SECTOR 5: CRYO SPIRE' },
                      { s: 6, name: 'SECTOR 6: ASTRAL VOID' },
                      { s: 7, name: 'SECTOR 7: FRONTIER VALLEY' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.s}
                      type="button"
                      onClick={() => engine.devSwitchMap(m.s)}
                      className={`cursor-pointer rounded-lg border py-2 font-display text-[11px] font-black transition ${
                        hud.mapStage === m.s
                          ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Jump Wave */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <div className="mb-2 flex items-center gap-2 font-display text-xs font-black text-slate-200">
                  <Layers className="h-4 w-4 text-emerald-300" />
                  <span>JUMP TO ANY WAVE (CURRENT: WAVE {hud.wave})</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                  {[1, 11, 21, 31, 41, 51, 61, 100].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => engine.devJumpWave(w)}
                      className="cursor-pointer rounded-lg border border-slate-700 bg-slate-950 py-1.5 font-display text-xs font-black text-slate-200 hover:border-emerald-400 hover:text-emerald-200"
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
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-emerald-400"
                    placeholder="Custom wave number"
                  />
                  <button
                    type="button"
                    onClick={() => engine.devJumpWave(Number(customWave) || 1)}
                    className="cursor-pointer rounded-lg bg-emerald-400 px-4 py-1.5 font-display text-xs font-black text-slate-950 hover:bg-emerald-300"
                  >
                    JUMP WAVE
                  </button>
                </div>
              </div>

              {/* Random Event Trigger (Wave 5, 10, 15... / Sandbox) */}
              <div className="rounded-xl border border-cyan-500/40 bg-slate-900/85 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-xs font-black text-cyan-200">
                    <Sparkles className="h-4 w-4 text-cyan-300" />
                    <span>TRIGGER RANDOM EVENT (30s)</span>
                  </div>
                  {hud.randomEvent && (
                    <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
                      {RANDOM_EVENTS[hud.randomEvent.id].shortName} {hud.randomEvent.timer.toFixed(1)}s
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  <button
                    type="button"
                    onClick={() => engine.devTriggerRandomEvent()}
                    className="cursor-pointer rounded-lg border border-amber-400/70 bg-amber-500/20 px-2 py-2 font-display text-[11px] font-black text-amber-200 transition-colors hover:bg-amber-500/35"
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
                        className={`cursor-pointer rounded-lg border px-2 py-2 font-display text-[11px] font-black transition-colors ${
                          active
                            ? 'border-cyan-300 bg-cyan-500/30 text-white'
                            : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-cyan-400/70 hover:text-cyan-200'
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
                  className="cursor-pointer rounded-xl border border-rose-500/70 bg-rose-500/15 py-2.5 font-display text-xs font-black text-rose-200 hover:bg-rose-500/30"
                >
                  KILL ALL ACTIVE ZOMBIES ({hud.zombiesRemaining})
                </button>
                <button
                  type="button"
                  onClick={() => engine.devKillAllZombies(true)}
                  className="cursor-pointer rounded-xl border border-purple-500/70 bg-purple-500/20 py-2.5 font-display text-xs font-black text-purple-200 hover:bg-purple-500/35"
                >
                  CLEAR &amp; SKIP CURRENT WAVE
                </button>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-black text-rose-300">SPAWN ZOMBIE / BOSS</span>
                  <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 p-0.5">
                    {([1, 5] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setSpawnCount(cnt)}
                        className={`cursor-pointer rounded px-2 py-0.5 font-display text-[10px] font-black ${
                          spawnCount === cnt ? 'bg-rose-500 text-white' : 'text-slate-400 hover:text-white'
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
                        className={`cursor-pointer rounded-lg border px-2 py-2 font-display text-[11px] font-black transition ${
                          def.isBoss
                            ? 'border-amber-400/70 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30'
                            : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-rose-400/70 hover:text-rose-200'
                        }`}
                      >
                        +{spawnCount} {def.name.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

