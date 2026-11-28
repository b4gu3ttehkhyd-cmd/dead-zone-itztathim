import React, { useEffect, useState } from 'react';
import { ExternalLink, Maximize2 } from 'lucide-react';
import { UiScaleSettings } from '../game/config';
import { getLastBlobUrl, launchFullScreenGame, preloadStandaloneBundle } from '../utils/fullscreenTab';
import { BugFixesModal, UpdateBanner, UpdateNotesModal } from './UpdateNotes';

interface FullScreenGateProps {
  uiScale: UiScaleSettings;
  onDismiss: () => void;
}

export const FullScreenGate: React.FC<FullScreenGateProps> = ({ uiScale, onDismiss }) => {
  const [launchStatus, setLaunchStatus] = useState<'idle' | 'opened' | 'blocked'>('idle');
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [bugFixesModalOpen, setBugFixesModalOpen] = useState(false);

  useEffect(() => {
    void preloadStandaloneBundle();
  }, []);

  const menuCardStyle: React.CSSProperties =
    uiScale.menuScale === 1
      ? {}
      : {
          transform: `scale(${uiScale.menuScale})`,
          transformOrigin: 'center center',
          maxWidth: `calc(96vw / ${uiScale.menuScale})`,
          maxHeight: `calc(92vh / ${uiScale.menuScale})`,
        };

  const handleOpenFullScreen = () => {
    const result = launchFullScreenGame(true);
    if (result === 'tab-opened') {
      setLaunchStatus('opened');
    } else if (result === 'blocked') {
      setLaunchStatus('blocked');
    }
  };

  return (
    <div className="custom-scroll fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-slate-950 p-6 text-center">
      <div style={menuCardStyle} className="my-auto w-full max-w-3xl space-y-5">
        <div className="font-display text-xs font-bold tracking-[0.25em] text-amber-400/90 uppercase">
          DEAD ZONE 3D
        </div>
        <h1 className="font-display text-3xl font-black tracking-widest text-slate-100 uppercase sm:text-5xl">
          PRESS FULL SCREEN
        </h1>
        <p className="font-display text-lg font-black tracking-wide text-rose-400 sm:text-2xl">
          PLEASE Read the instructions before playing.
        </p>
        <p className="mx-auto max-w-xl text-sm text-slate-400">
          Opens the game in a separate full-screen browser tab where you can sign in to your profile (or play as a guest) with full PC mouse-lock or mobile touch controls.
        </p>

        <div className="pt-2">
          <button
            type="button"
            onClick={handleOpenFullScreen}
            className="inline-flex cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-amber-200 bg-amber-500 px-10 py-4 font-display text-lg font-black tracking-widest text-slate-950 shadow-[0_0_32px_rgba(245,158,11,0.45)] transition hover:scale-105 hover:bg-amber-400 sm:text-xl"
          >
            <Maximize2 className="h-6 w-6" />
            <span>FULL SCREEN</span>
          </button>
        </div>

        {launchStatus === 'opened' && (
          <div className="mx-auto max-w-md rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-300">
            Opened in a new full-screen tab — switch to the new tab to sign in and play.
          </div>
        )}

        {launchStatus === 'blocked' && (
          <div className="mx-auto max-w-md space-y-3 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-3 text-center">
            <p className="text-xs font-semibold text-rose-200">
              Pop-up blocked by browser — click the direct link below to open full screen:
            </p>
            {getLastBlobUrl() ? (
              <a
                href={getLastBlobUrl()!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 font-display text-sm font-black text-slate-950 shadow hover:bg-amber-400"
              >
                <ExternalLink className="h-4 w-4" />
                <span>OPEN GAME IN NEW TAB</span>
              </a>
            ) : (
              <p className="text-xs text-slate-300">Allow pop-ups and click FULL SCREEN again.</p>
            )}
          </div>
        )}

        <div className="pt-1">
          <button
            type="button"
            onClick={onDismiss}
            className="cursor-pointer text-xs font-semibold text-slate-500 underline underline-offset-4 transition hover:text-slate-300"
          >
            Continue inside embedded preview
          </button>
        </div>

        <UpdateBanner
          compact
          onOpenFullNotes={() => setUpdateModalOpen(true)}
          onOpenFullBugFixes={() => setBugFixesModalOpen(true)}
          className="mx-auto max-w-3xl"
        />
      </div>

      <UpdateNotesModal
        open={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        menuScale={uiScale.menuScale}
      />

      <BugFixesModal
        open={bugFixesModalOpen}
        onClose={() => setBugFixesModalOpen(false)}
        menuScale={uiScale.menuScale}
      />
    </div>
  );
};
