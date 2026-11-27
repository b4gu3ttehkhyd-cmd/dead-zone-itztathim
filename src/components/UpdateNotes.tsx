import React, { useEffect } from 'react';
import { ArrowRight, Megaphone, X } from 'lucide-react';

export interface GameUpdateSection {
  id: string;
  category: string;
  title: string;
  summary: string;
  changes: string[];
}

export const LATEST_UPDATE_HEADLINE = 'Co-op Squads Leaderboard, Full Squad Save Sync & Combat Audio Polish';

export const LATEST_UPDATE_HIGHLIGHTS: string[] = [
  'New Co-op Squads Leaderboard tracks squad size (2–4 players), wave reached, combined score/kills, and each teammate’s independent stats.',
  'Co-op Host mission saving now saves and auto-restores every teammate’s points, credits, kills, weapons, upgrades, perks, and gear on rejoin.',
  'Added dynamic Menu, Combat, and Boss music transitions, pause-aware music muting, low/empty stamina HUD alerts, and Solo/Co-op leaderboard stat removal.',
];

export const GAME_UPDATE_SECTIONS: GameUpdateSection[] = [
  {
    id: 'coop-squad-leaderboard',
    category: 'CO-OP COMPETITIVE',
    title: 'Dedicated Co-op Squads Leaderboard',
    summary:
      'Compete together in multiplayer with a dedicated Co-op Squads ranking board alongside the Solo Operator Leaderboard.',
    changes: [
      'Added a CO-OP SQUADS tab in the Global Leaderboard alongside SOLO, sortable by Combined Points, Wave Reached, or Combined Kills.',
      'Each squad card displays total player count (2–4 players), highest wave & sector reached, and combined squad points, kills, and headshots.',
      'Every squadmate is listed with their independent points, kills, headshots, credits, HOST indicator, and equipped titles.',
      'Added Host & Admin removal controls for Co-op Squad entries, plus reliable self-clear (CLEAR MINE) on your own Solo Leaderboard record.',
    ],
  },
  {
    id: 'coop-saves',
    category: 'CO-OP & SAVES',
    title: 'Full Co-op Squad Saving & Teammate Restoration',
    summary:
      'When a Co-op Host saves a match, the entire squad’s progression and combat loadouts are preserved and restored on resume.',
    changes: [
      'Host mission saves now snapshot every connected teammate’s points, credits, kills, headshots, health, armor, weapons, Pack-a-Punch upgrades, perks, ammo mods, abilities, grenades, mines, turrets, and EMP charge.',
      'Teammates rejoining a resumed Co-op room automatically receive their exact saved points, credits, stats, and full loadout.',
      'Saved Co-op mission cards display squad player count and saved teammate summaries before launching.',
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
  compact?: boolean;
  className?: string;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  onOpenFullNotes,
  compact = false,
  className = '',
}) => {
  return (
    <section
      aria-label="Latest Update"
      className={`rounded-xl border border-slate-800 bg-slate-950/85 text-left ${
        compact ? 'px-4 py-3.5' : 'px-4 py-3'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
        <div className="flex items-center gap-2">
          <Megaphone className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="font-display text-[11px] font-black tracking-[0.18em] text-amber-300 uppercase">
            Latest Update
          </span>
          <span className="text-xs text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="text-[11px] font-medium text-slate-400">What&apos;s New in Dead Zone 3D</span>
        </div>

        <button
          type="button"
          onClick={onOpenFullNotes}
          className="inline-flex cursor-pointer items-center gap-1 font-display text-[10px] font-bold tracking-wider text-cyan-300 uppercase transition hover:text-cyan-200"
        >
          <span>Full Update Notes</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      <h2 className="mt-2 font-display text-xs font-black tracking-wide text-slate-100 sm:text-sm">
        {LATEST_UPDATE_HEADLINE}
      </h2>

      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
        {LATEST_UPDATE_HIGHLIGHTS.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-amber-400/90" aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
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
