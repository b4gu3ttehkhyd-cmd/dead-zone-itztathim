import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Megaphone, Wrench, X } from 'lucide-react';

export interface GameUpdateSection {
  id: string;
  category: string;
  title: string;
  summary: string;
  changes: string[];
}

export const LATEST_UPDATE_HEADLINE = 'Update #65: Ultra-Fast Cloud & Chromebook Saving, Wave 61 Colossal Map Notice & Spawning Overhaul';

export const LATEST_UPDATE_HIGHLIGHTS: string[] = [
  'Instant Chromebook & Local-First Saving (<1ms): Progress and mission snapshots write immediately to local device storage and race-confirm the fastest primary cloud save, removing slow pre-save reads and long stalls.',
  'Automatic ChromeOS & Background Save Protection: Switching tabs, closing the Chromebook lid, or closing the browser automatically flushes an instant local emergency save and silent cloud sync so progress is never lost.',
  'Wave 61 Colossal Map Notice & Spawning Overhaul: Main Menu milestone banner for the massive 228m × 228m Shattered Frontier Valley at Wave 61, paired with faster zombie spawn rates and heavier opening bursts.',
];

export const LATEST_BUG_FIXES: string[] = [
  'Chromebook Touchscreen Input Hijack Fixed: Prevented touchscreen Chromebooks from accidentally locking into mobile virtual joysticks when using trackpad or physical keyboard.',
  'Co-op "Saving..." Infinite Stall Fixed: Removed blocking pre-save leaderboard lookups and secondary backup waits so saving finishes in milliseconds instead of hanging on "SAVING...".',
  'Solo Saved Runs Turning into Co-op Fixed: Resuming a saved Solo match now properly enforces Solo mode and prevents external squad joins from corrupting saved runs.',
];

export const BUG_FIX_HEADLINE = 'Complete Bug Fixes Log (From the Start)';

export const BUG_FIX_SECTIONS: GameUpdateSection[] = [
  {
    id: 'update-65-chromebook-and-save-fixes',
    category: 'UPDATE #65 BUG FIXES · CHROMEBOOK, SAVES & NETWORKING',
    title: 'Chromebook Controls, Co-op Save Stalls & Solo Run Integrity',
    summary: 'Eliminated Chromebook touch conflicts, infinite Co-op saving hangs, and saved run corruption.',
    changes: [
      'Chromebook Touchscreen / Trackpad Conflict Fixed: Fixed Chromebooks with touchscreens from mistakenly triggering mobile touch HUD mode when using the touchpad and physical keyboard.',
      'Co-op "Saving..." Stall Resolved: Removed redundant blocking Firestore pre-reads and secondary server waits that caused Co-op hosts to get stuck on "SAVING...".',
      'Saved Solo Run Co-op Conversion Guard: Prevented resumed Solo saves from turning into Co-op lobbies and blocked external admin joins during active solo matches.',
      'Healing Turret Inventory Persistence: Fixed healingTurretsOwned resetting to 0 when saving and reloading Solo or Co-op games.',
      'Wave 61 Boundary Position Clamping: Expanded network coordinate clamps so players and projectiles in the 228m Shattered Frontier Valley transmit smoothly without rubber-banding.',
    ],
  },
  {
    id: 'coop-sync-and-performance',
    category: 'CO-OP SYNC & PERFORMANCE',
    title: 'Co-op Lag Elimination & Faster State / Cloud Sync',
    summary: 'Resolved packet queuing stalls, choppy movement, bloated payloads, and slow Co-op save handshakes.',
    changes: [
      'WebRTC Head-of-Line Blocking & Direct Guest Mesh Fixed: Split Co-op networking into a dedicated unordered/unreliable fast channel plus direct guest-to-guest P2P fast links for player movement and shooting FX (skipping the Host relay hop), with sequence/dedup guards and buffer overflow protection.',
      'Choppy Remote Movement & Delayed Squad HUD Fixed: Raised Co-op player state sync to 60 Hz (~16ms) with exact sender velocity prediction, immediate flushes on weapon swap/reload/damage, 30-exp exponential smoothing, and real-time squad HUD HP/downed/score updates alongside ~22 Hz world snapshots.',
      'Slow Menu Online Players & Live Game Discovery Fixed: Replaced 6-second menu roster polling with real-time Server-Sent Events (/api/online/stream), freshness-ordered Firestore merging, 12s heartbeats, and instant wave-change broadcasting so live Co-op squads and Solo games update immediately.',
      'Payload Bloat, Nameplate & Menu Re-Render Lag Fixed: Replaced bloated float rounding with clean decimal quantization, delta-filtered doors/pickups/turrets/mines, omitted idle zombie flags, throttled animated Admin/Tester nameplate canvas redraws to 10 FPS, and slowed idle menu HUD refreshes.',
      'Slow Loadout & Cloud Save Sync Fixed: Added dirty-checked 350ms Co-op loadout syncing and skipped redundant Solo Leaderboard pre-reads during Co-op saves so saving finishes faster.',
    ],
  },
  {
    id: 'coop-saves-and-scores',
    category: 'CO-OP & SAVES',
    title: 'Co-op Score Restoration & Multi-Player Save Reliability',
    summary: 'Resolved progression loss and save failures when playing or resuming Co-op matches with teammates.',
    changes: [
      'Co-op Teammate Score Save & Restore: Fixed a bug where teammates’ credits saved but their points reset to 0 on save and resume. Fixed room-join packet ordering, raised score sync clamps, buffered incoming restore payloads until match start, and blocked initial 0-score sync packets from overwriting restored points.',
      'Multi-Player Co-op Save Failures: Fixed Co-op host mission saves failing or timing out when other players were in the lobby or match by hardening teammate snapshot sanitization across Cloud Firestore, the Express server, and local profile vaults.',
      'Solo vs. Co-op Isolation: Fixed Co-op matches and Co-op saves accidentally counting toward Solo personal bests and appearing on the Solo Leaderboard.',
    ],
  },
  {
    id: 'leaderboards-and-permissions',
    category: 'LEADERBOARDS & ACCOUNTS',
    title: 'Leaderboard Self-Removal & Schema Repair',
    summary: 'Fixed permission errors and sync issues when clearing or updating Leaderboard records.',
    changes: [
      'Solo Leaderboard Self-Clear (CLEAR MINE): Fixed Firestore permission errors when resetting your own Solo Leaderboard entry.',
      'Legacy Entry Repair & Sync Guard: Added automatic repair for legacy or drifted leaderboard documents and cleared synced profile best stats on reset so wiped scores do not immediately re-upload.',
      'Full-Screen Bundle Session Sync: Preserved clean profile and authentication behavior when launching the standalone single-file full-screen tab.',
    ],
  },
  {
    id: 'admin-dev-console',
    category: 'ADMIN DEV CONSOLE',
    title: 'Dev Menu Hover Stability & Teammate Revives',
    summary: 'Fixed interactive usability issues inside the Admin Dev Console during live Solo and Co-op matches.',
    changes: [
      'Hover Flashing Fixed: Fixed Admin Dev Menu buttons and toggle cards rapidly flashing/flickering on hover so every option clicks reliably without racing re-renders.',
      'Co-op Teammate Revives: Fixed squad heal/revive not reviving downed Co-op teammates and added working instant REVIVE buttons directly on downed player cards.',
    ],
  },
  {
    id: 'combat-audio-and-controls',
    category: 'GAMEPLAY, AUDIO & INPUT',
    title: 'Co-op Visual Sync, Audio State, Performance & Touch Input',
    summary: 'Eliminated visual bleed, audio overlap, shader stutter, and stuck input edge cases across gameplay.',
    changes: [
      'Co-op Combat & Random Event Sync: Synced Wave-5 Random Event timers, sentry turret target locks, zombie hit flinches, and death animations across Host and all connected squadmates.',
      'Isolated Zombie Hit Flashes: Separated per-zombie skin and shirt materials so damaging one zombie never tints neighboring zombies.',
      'Music Transitions & Pause Muting: Fixed Menu, Wave Combat, and Boss music transitions so tracks pause cleanly while paused and resume accurately.',
      'Explosion Light Pre-Allocation: Pre-allocated scene explosion lighting to eliminate mid-wave shader compilation stutter.',
      'Mobile HUD Touch Release Safety: Added global mouse-up and window-blur listeners so held touch/joystick controls never get stuck.',
    ],
  },
];

export const GAME_UPDATE_SECTIONS: GameUpdateSection[] = [
  {
    id: 'update-65-fast-saves-chromebook-wave61',
    category: 'UPDATE #65 · CLOUD SAVING, PERFORMANCE & WORLD',
    title: 'Ultra-Fast Chromebook Saving, Wave 61 Colossal Map Notice & Spawning Acceleration',
    summary:
      'Engineered sub-millisecond local-first saving, ChromeOS tab/lid emergency persistence, full Co-op squad teammate saves, Wave 61 milestone alerts, and faster hostile spawn pacing.',
    changes: [
      'Sub-Millisecond Save Confirmation: Progress writes immediately (<1ms) to the local device mirror and confirms as soon as the fastest primary cloud write completes, moving secondary mirrors and backups to background tasks.',
      'Chromebook & Mobile Background Flush: Closing your Chromebook lid, switching tabs, or closing Chrome triggers an instant emergency local flush and silent cloud sync so progress is never lost to sleep or idle freezes.',
      'Solo Run Preservation & Admin Solo Guard: Resuming saved Solo runs is locked to solo play to prevent accidental Co-op conversions, and Admin joins are blocked on 1-player solo matches to keep maps permanently saveable.',
      'Full Co-op Squad Snapshot & Restore: Host saves snapshot up to 3 teammates (score, credits, kills, loadouts, and healing turrets) and restore them automatically upon room rejoin.',
      'Wave 61 Huge Map Milestone Alert: Prominent Main Menu telemetry card guiding players toward the massive 228m × 228m Shattered Frontier Valley at Wave 61 with expanded network coordinate bounds.',
      'Accelerated Zombie Spawning: Faster spawn intervals and heavier opening wave bursts for high-tempo survival action.',
    ],
  },
  {
    id: 'update-64-healing-bot-buff',
    category: 'UPDATE #64 · DEPLOYABLES & SUPPORT',
    title: 'Rapid Healing Bot Restoration Boost',
    summary:
      'Dramatically accelerated Healing Turret health regeneration inside the 5.5m emerald bubble so squads can hold defensive positions under heavy fire.',
    changes: [
      '4.5×+ Faster Healing Rate: Increased Healing Bot recovery from 12 HP/s to at least 55 HP/s (and up to 42% of max HP per second for armored/bio-perked builds).',
      'Full Squad Coverage: Applies rapid healing simultaneously to the local player, AI Squad Mate, and connected Co-op teammates inside the 5.5m healing radius.',
      'Faster Visual Pulse & Particles: Boosted emerald bubble ring rotation speed and particle emission cadence while actively healing.',
    ],
  },
  {
    id: 'update-63-permadeath-saves-traps',
    category: 'UPDATE #63 · SAVES & TRAP PLACEMENT',
    title: 'Lost-Run Save Deletion, Open-Space Trap Clearings & $2,000 Cost',
    summary:
      'Enforced true defeat stakes on mission saves alongside verified unobstructed trap hazard rings across every sector.',
    changes: [
      'Automatic Save Deletion on Defeat: Failing a Solo or Co-op Host mission permanently deletes that run’s save across Cloud Firestore, server backups, and local storage while keeping separate un-failed save slots untouched.',
      'Mission Failed Save Indicator: Added a clear SAVE DELETED banner directly on the Mission Failed screen confirming the lost run’s saved progress has been erased.',
      'Race-Safe Auto-Save Guard: Serialized cloud save and delete operations so an in-flight Wave 2+ auto-save can never restore a save after defeat.',
      'Open-Space Trap Rings & $2,000 Fee: Positioned all 23 trap hazard rings across Maps 1–7 in verified wide-open spaces clear of walls, vehicles, trees, and props, and enforced the $2,000 trap activation cost.',
    ],
  },
  {
    id: 'update-62-trap-lure',
    category: 'UPDATE #62 · TRAP AI & COLLISION',
    title: 'Active Trap Zombie Luring & Trap Pylon Collision Polish',
    summary:
      'Activated world traps now pull nearby zombies directly into the danger zone while preventing clipping into central trap emitters.',
    changes: [
      'Active Trap Lure Beacon: Turning on a Tesla, Cryo, or Flame trap now draws nearby zombies (up to 20m across Maps 1–6 and 26m on Frontier Valley) straight into the trap’s 5.8m hazard zone instead of letting them veer around it.',
      'Doorway-Safe Trap Routing: Lured zombies inside buildings automatically exit through the nearest doorway to reach active traps outside.',
      'Trap Base & Spire Collision: Flattened the trap floor plate for smooth entry into the hazard ring and reinforced the central spire collider so zombies never clip into the pylon.',
    ],
  },
  {
    id: 'update-61-traps-fps-pathing',
    category: 'UPDATE #61 · WORLD, PERFORMANCE & AI',
    title: 'Unique Per-Map Trap Layouts, Trap Cooldowns & FPS Engine Overhaul',
    summary:
      'Tailored hazard pylon placements for every sector, balanced trap cooldowns with HUD telemetry, and dramatically improved 3D rendering frame rates.',
    changes: [
      'Unique Trap Positions Per Map: Replaced identical trap coordinates with 3 sector-specific trap positions on Maps 1–6 and 5 landmark trap spots across Shattered Frontier Valley, all spaced cleanly clear of houses, doorways, vehicles, jump pads, and zip-line towers.',
      'Balanced Trap Cooldowns: Traps now run a 10-second active hazard cycle followed by a 60-second per-trap recharge and a 12-second global power-grid cooldown, complete with 3D LED/ring status feedback and live HUD countdown cards.',
      'FPS Performance Overhaul: Consolidated ~75+ per-map point lights into a fixed 4-slot pooled light rig to stop mid-game shader recompilation stutters, mounted only the active map, froze static world transforms, throttled shadow and minimap updates, removed canvas backdrop blurs, and enabled automatic adaptive resolution scaling.',
      'Zombie House & Window Pathfinding Fix: Stopped thin house walls from leaking through the flow field, blocked false zombie sightlines through open windows, and added doorway-aware exit routing so indoor zombies reliably walk back out the door when you are outside.',
    ],
  },
  {
    id: 'update-60-interactive-world',
    category: 'UPDATE #60 · INTERACTIVE ARENA GEAR',
    title: 'Interactive World Traps, Explosive Barrels, Jump Pads & Aerial Zip-Lines',
    summary:
      'Transformed every sector into a reactive battlefield with environmental hazards, chain-reaction explosives, and rapid aerial traversal.',
    changes: [
      'Interactive Tesla, Cryo & Flame Traps: Activate sector hazard pylons with [E] ($2,000) to shock, freeze-slow, or ignite nearby zombies with wave-scaled damage.',
      'Shootable Explosive Fuel Barrels & Jump Pads: Detonate chain-reacting red fuel barrels that respawn each wave, or launch across arenas using directional Jump Pads.',
      'Two-Way Overhead Zip-Lines: Latch onto overhead sky cables with [E] (including 4 cross-valley zip-lines in Frontier Valley) while aiming and firing freely, or drop early with [SPACE]/[E].',
    ],
  },
  {
    id: 'low-latency-coop-sync',
    category: 'MULTIPLAYER ENGINE',
    title: 'High-Speed Dual-Channel Co-op Sync & Smoothing',
    summary:
      'Overhauled the Co-op P2P transport, snapshot compression, client prediction, and save sync pipeline for fluid multiplayer combat.',
    changes: [
      'Dual-Channel WebRTC & Direct P2P Guest Mesh: Streams live player states and gunfire VFX directly between guests over unordered/unreliable fast channels (with sequence dedup and seamless Host relay fallback), keeping combat hits, revives, doors, and restores on the reliable lane.',
      '60 Hz Player Sync, Instant Flushes & Live Squad HUD: Upgraded player state sync to 60 Hz (~16ms) with exact sender velocity dead-reckoning, immediate state flushes on weapon switch/reload/damage, tighter exponential smoothing, ~22 Hz world snapshots, and live HUD HP/score merging.',
      'Delta Snapshots & Frame Optimization: Sends doors, pickups, turrets, and mines only on changes or periodic resyncs, strips idle boolean flags, dirty-checks Co-op loadouts at 350ms, skips redundant Solo Leaderboard reads during Co-op cloud saves, and throttles nameplate/menu redraws.',
    ],
  },
  {
    id: 'random-events-and-maps',
    category: 'GAMEPLAY & WORLD',
    title: 'Random Events Every 5 Waves & Detailed 3D Sectors',
    summary:
      'Dynamic 30-second modifiers spice up Boss waves every 5 rounds alongside richer architectural and exterior detail across all three maps.',
    changes: [
      'Random Events automatically trigger on Waves 5, 10, 15, ... for 30 seconds: Low Gravity (moon jumps & floating debris), Double Credits (2× kill payouts), Infinite Ammo (unlimited mags, grenades & deployables), and Hyper Overdrive (unlimited stamina, +30% speed & faster fire rate).',
      'Sector 1 (Military Outpost), Sector 2 (Toxic Reactor Yard), and Sector 3 (Bio-Research Citadel) now feature sidewalks, zebra crosswalks, storm grates, perimeter watchtowers, outer horizon scenery, overhead pipe bridges, mezzanine glass balconies, quarantine archways, and illuminated tech panels.',
      'Fixed Admin Dev Console buttons flashing on hover and added direct 30-second Random Event sandbox triggers and instant teammate REVIVE buttons.',
    ],
  },
  {
    id: 'coop-squad-leaderboard',
    category: 'CO-OP COMPETITIVE',
    title: 'Dedicated Co-op Squads Leaderboard',
    summary:
      'Compete together in multiplayer with a dedicated Co-op Squads ranking board completely separated from the Solo Operator Leaderboard.',
    changes: [
      'Added a CO-OP SQUADS tab in the Global Leaderboard alongside SOLO, sortable by Combined Points, Wave Reached, or Combined Kills.',
      'Co-op matches and saves are strictly isolated from Solo personal bests and the Solo Leaderboard.',
      'Each squad card displays total player count (2–4 players), highest wave & sector reached, and combined squad points, kills, and headshots.',
      'Every squadmate is listed with their independent points, kills, headshots, credits, HOST indicator, and equipped titles.',
      'Added Host & Admin removal controls for Co-op Squad entries, plus reliable self-clear (CLEAR MINE) on your own Solo Leaderboard record.',
    ],
  },
  {
    id: 'coop-saves',
    category: 'CO-OP & SAVES',
    title: 'Full Co-op Squad Saving, Restoration & Squad Revives',
    summary:
      'When a Co-op Host saves a match, the entire squad’s progression and combat loadouts are reliably preserved and restored on resume.',
    changes: [
      'Host mission saves now sanitize and snapshot every connected teammate’s points, credits, kills, headshots, health, armor, weapons, Pack-a-Punch upgrades, perks, ammo mods, abilities, grenades, mines, turrets, and EMP charge.',
      'Hardened cloud, server, and local-device saving for multi-player Co-op squads so saving never fails or times out when teammates are in the match.',
      'Teammates rejoining a resumed Co-op room automatically receive their exact saved points, credits, stats, and full loadout.',
      'Admin Dev Console now revives downed Co-op teammates directly from both the squad heal/revive power and instant REVIVE buttons on downed player cards.',
      'Synced sentry turret target locks, zombie hit reactions, and death animations across all connected co-op squadmates.',
    ],
  },
  {
    id: 'audio-and-hud',
    category: 'AUDIO & HUD',
    title: 'Menu Theme, Dynamic Music & Stamina Alerts',
    summary:
      'Continuous procedural soundtrack transitions and clearer survival warnings during intense waves.',
    changes: [
      'Added a dedicated Menu theme song when browsing menus and lobbies.',
      'Normal combat music plays throughout active waves, pauses cleanly for Boss music, resumes automatically once the Boss is defeated, and stops while the game is paused.',
      'Added Low Stamina and Out of Stamina HUD warnings matching low-health tactical alerts.',
    ],
  },
  {
    id: 'operator-titles',
    category: 'PROGRESSION & SOLO RECORDS',
    title: 'Dual Operator Titles & Single-Game Leaderboards',
    summary:
      'Show off two unlocked Operator Titles side by side and chase single-match personal bests.',
    changes: [
      'Equip up to 2 Operator Titles across your profile, welcome splash, leaderboard row, and 3D co-op nameplate across 37 unlockable ranks.',
      'Solo Leaderboard columns highlight Best Wave, Max Points, and Max Kills achieved in a single run.',
    ],
  },
];

interface UpdateBannerProps {
  onOpenFullNotes: () => void;
  onOpenFullBugFixes: () => void;
  compact?: boolean;
  className?: string;
}

const HIDE_UPDATE_BANNER_STORAGE_KEY = 'dz3d_hide_update_banner';

function readHideUpdateBanner(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(HIDE_UPDATE_BANNER_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  onOpenFullNotes,
  onOpenFullBugFixes,
  compact = false,
  className = '',
}) => {
  const [hidden, setHidden] = useState<boolean>(() => readHideUpdateBanner());

  const toggleHidden = () => {
    setHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(HIDE_UPDATE_BANNER_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  return (
    <section
      aria-label="Latest Update and Bug Fixes"
      className={`rounded-xl border border-slate-800 bg-slate-950/85 text-left ${
        hidden ? 'px-4 py-2.5' : compact ? 'px-4 py-3.5' : 'px-4 py-3'
      } ${className}`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          hidden ? '' : 'border-b border-slate-800/80 pb-2'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Megaphone className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="font-display text-[11px] font-black tracking-[0.18em] text-amber-300 uppercase">
            Latest Update
          </span>
          <span className="text-xs text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="text-[11px] font-medium text-slate-400">What&apos;s New in Dead Zone 3D</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenFullNotes}
            className="inline-flex cursor-pointer items-center gap-1 font-display text-[10px] font-bold tracking-wider text-cyan-300 uppercase transition hover:text-cyan-200"
          >
            <span>Full Update Notes</span>
            <ArrowRight className="h-3 w-3" />
          </button>

          {hidden && (
            <button
              type="button"
              onClick={onOpenFullBugFixes}
              className="inline-flex cursor-pointer items-center gap-1 font-display text-[10px] font-bold tracking-wider text-emerald-300 uppercase transition hover:text-emerald-200"
            >
              <span>Bug Fixes</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleHidden}
            aria-expanded={!hidden}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-display text-[9px] font-black tracking-wider text-slate-300 uppercase transition hover:border-slate-500 hover:text-white"
          >
            {hidden ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            <span>{hidden ? 'Show' : 'Hide'}</span>
          </button>
        </div>
      </div>

      {!hidden && (
        <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-xs font-black tracking-wide text-slate-100 sm:text-sm">
              {LATEST_UPDATE_HEADLINE}
            </h2>

            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
              {LATEST_UPDATE_HIGHLIGHTS.slice(0, 3).map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-amber-400/90" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 rounded-lg border border-emerald-500/25 bg-slate-900/75 px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 pb-1.5">
              <div className="flex items-center gap-1.5">
                <Wrench className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <h3 className="font-display text-[11px] font-black tracking-[0.16em] text-emerald-300 uppercase">
                  Bug Fixes:
                </h3>
              </div>

              <button
                type="button"
                onClick={onOpenFullBugFixes}
                className="inline-flex cursor-pointer items-center gap-1 font-display text-[10px] font-bold tracking-wider text-emerald-300 uppercase transition hover:text-emerald-200"
              >
                <span>Full Bug Fixes</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
              {LATEST_BUG_FIXES.slice(0, 3).map((fix, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-emerald-400/90" aria-hidden="true" />
                  <span>{fix}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
};

interface UpdateNotesModalProps {
  open: boolean;
  onClose: () => void;
  menuScale?: number;
}

export const UpdateNotesModal: React.FC<UpdateNotesModalProps> = ({ open, onClose, menuScale = 1 }) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const modalCardStyle: React.CSSProperties =
    menuScale === 1
      ? {}
      : {
          transform: `scale(${menuScale})`,
          transformOrigin: 'center center',
          maxWidth: `calc(96vw / ${menuScale})`,
          maxHeight: `calc(90vh / ${menuScale})`,
        };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/88 p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-notes-modal-title"
    >
      <div
        style={modalCardStyle}
        onClick={(e) => e.stopPropagation()}
        className="custom-scroll max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 p-5 text-left shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-amber-400" />
              <span className="font-display text-[11px] font-black tracking-[0.2em] text-amber-300 uppercase">
                Dead Zone 3D
              </span>
              <span className="text-xs text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-slate-400">Latest Update Notes</span>
            </div>
            <h2
              id="update-notes-modal-title"
              className="mt-1.5 font-display text-lg font-black tracking-wide text-slate-100 sm:text-xl"
            >
              {LATEST_UPDATE_HEADLINE}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close update notes"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-slate-800/90">
          {GAME_UPDATE_SECTIONS.map((section) => (
            <div key={section.id} className="py-4 first:pt-0 last:pb-0">
              <div className="font-display text-[10px] font-bold tracking-[0.2em] text-cyan-300 uppercase">
                {section.category}
              </div>
              <h3 className="mt-1 font-display text-sm font-black tracking-wide text-slate-100 sm:text-base">
                {section.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400 sm:text-sm">{section.summary}</p>
              <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
                {section.changes.map((change, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
                    <span>{change}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl bg-amber-500 px-5 py-2 font-display text-xs font-black tracking-wider text-slate-950 uppercase transition hover:bg-amber-400"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

interface BugFixesModalProps {
  open: boolean;
  onClose: () => void;
  menuScale?: number;
}

export const BugFixesModal: React.FC<BugFixesModalProps> = ({ open, onClose, menuScale = 1 }) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const modalCardStyle: React.CSSProperties =
    menuScale === 1
      ? {}
      : {
          transform: `scale(${menuScale})`,
          transformOrigin: 'center center',
          maxWidth: `calc(96vw / ${menuScale})`,
          maxHeight: `calc(90vh / ${menuScale})`,
        };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/88 p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bug-fixes-modal-title"
    >
      <div
        style={modalCardStyle}
        onClick={(e) => e.stopPropagation()}
        className="custom-scroll max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-emerald-500/40 bg-slate-900 p-5 text-left shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-emerald-400" />
              <span className="font-display text-[11px] font-black tracking-[0.2em] text-emerald-300 uppercase">
                Dead Zone 3D
              </span>
              <span className="text-xs text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-slate-400">Bug Fixes Notes</span>
            </div>
            <h2
              id="bug-fixes-modal-title"
              className="mt-1.5 font-display text-lg font-black tracking-wide text-slate-100 sm:text-xl"
            >
              {BUG_FIX_HEADLINE}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bug fixes notes"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-slate-800/90">
          {BUG_FIX_SECTIONS.map((section) => (
            <div key={section.id} className="py-4 first:pt-0 last:pb-0">
              <div className="font-display text-[10px] font-bold tracking-[0.2em] text-emerald-300 uppercase">
                {section.category}
              </div>
              <h3 className="mt-1 font-display text-sm font-black tracking-wide text-slate-100 sm:text-base">
                {section.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400 sm:text-sm">{section.summary}</p>
              <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
                {section.changes.map((change, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />
                    <span>{change}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl bg-emerald-500 px-5 py-2 font-display text-xs font-black tracking-wider text-slate-950 uppercase transition hover:bg-emerald-400"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
