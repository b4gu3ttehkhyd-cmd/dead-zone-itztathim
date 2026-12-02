import React, { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, Maximize2 } from 'lucide-react';
import { GAME_UPDATE_NUMBER, GAME_VERSION_LABEL, UiScaleSettings } from '../game/config';
import { getLastBlobUrl, launchFullScreenGame, preloadStandaloneBundle } from '../utils/fullscreenTab';
import { PWAInstallButton } from './PWAInstallButton';
import {
  BugFixesModal,
  LATEST_BUG_FIXES,
  LATEST_UPDATE_HEADLINE,
  LATEST_UPDATE_HIGHLIGHTS,
  UpdateNotesModal,
} from './UpdateNotes';

interface FullScreenGateProps {
  uiScale: UiScaleSettings;
  onDismiss: () => void;
}

function splitHighlight(entry: string): { label: string; body: string } {
  const colonIdx = entry.indexOf(':');
  if (colonIdx > 0 && colonIdx < 72) {
    return {
      label: entry.slice(0, colonIdx).trim(),
      body: entry.slice(colonIdx + 1).trim(),
    };
  }
  return { label: 'Field Notice', body: entry };
}

export const FullScreenGate: React.FC<FullScreenGateProps> = ({ uiScale, onDismiss }) => {
  const [launchStatus, setLaunchStatus] = useState<'idle' | 'opened' | 'blocked'>('idle');
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [bugFixesModalOpen, setBugFixesModalOpen] = useState(false);

  useEffect(() => {
    void preloadStandaloneBundle();
  }, []);

  const handleOpenFullScreen = () => {
    const result = launchFullScreenGame(true);
    if (result === 'tab-opened') {
      setLaunchStatus('opened');
    } else if (result === 'blocked') {
      setLaunchStatus('blocked');
    }
  };

  return (
    <div className="dz-horror-corridor fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#07090b] text-[#e4e1d6] safe-pad sm:p-5">
      <div className="custom-scroll flex h-full w-full flex-col gap-px overflow-y-auto border border-[rgba(188,198,194,0.2)] bg-[rgba(188,198,194,0.14)] shadow-[0_28px_80px_rgba(0,0,0,0.88)] lg:grid lg:grid-cols-[350px_1fr] lg:grid-rows-[1fr_auto] lg:overflow-hidden">
        {/* Left Entry Sidebar */}
        <aside className="flex shrink-0 flex-col justify-between bg-[#0a0e11]/92 p-5 sm:p-8 lg:custom-scroll lg:overflow-y-auto lg:p-9">
          <div>
            <div className="font-mono text-[11px] tracking-[0.18em] text-[#dfd9c3]/70 uppercase">
              [ QUARANTINE FEED · SIGNAL ACTIVE ]
            </div>

            <h1 className="dz-hero-shadow mt-4 mb-4 font-display text-4xl leading-none tracking-[0.1em] text-[#e4e1d6] sm:mt-5 sm:mb-5 sm:text-[3.35rem]">
              DEAD ZONE
            </h1>

            <div className="mb-5 border border-[#9e2222]/55 bg-[#9e2222]/22 px-3 py-2 text-center font-mono text-xs font-semibold tracking-[0.16em] text-[#e4e1d6] uppercase sm:mb-6">
              READ BRIEFING BEFORE ENTRY
            </div>

            <p className="mb-6 text-sm leading-relaxed text-[#e4e1d6]/68 sm:mb-7">
              Opens the corridor in a full-screen browser tab where you can sign in to your survivor profile with full
              mouse-lock or touch controls. Read the field log before stepping into the dark.
            </p>

            <button
              type="button"
              onClick={handleOpenFullScreen}
              className="horror-btn-primary mb-3 flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-3 px-5 py-3.5 font-display text-xl tracking-[0.12em] uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#dfd9c3] sm:py-4 sm:text-2xl"
            >
              <Maximize2 className="h-5 w-5 shrink-0" />
              <span>FULL SCREEN</span>
            </button>

            <PWAInstallButton variant="full" className="mb-3" />

            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex min-h-[44px] cursor-pointer items-center border-none bg-transparent py-2 font-mono text-xs font-semibold tracking-[0.14em] text-[#dfd9c3]/80 uppercase underline underline-offset-4 transition-colors hover:text-[#e4e1d6]"
            >
              LAUNCH MINI PREVIEW
            </button>

            {launchStatus === 'opened' && (
              <div className="mt-4 border border-[#4c7c66]/60 bg-[#4c7c66]/14 px-3.5 py-2.5 font-mono text-xs text-[#b8d4c6]">
                Opened in a new full-screen tab — switch to the new tab to sign in and enter.
              </div>
            )}

            {launchStatus === 'blocked' && (
              <div className="mt-4 space-y-2.5 border border-[#9e2222]/65 bg-[#9e2222]/16 px-3.5 py-3">
                <p className="font-mono text-xs text-[#e4e1d6]">
                  Pop-up blocked by browser — open the direct full-screen tab below:
                </p>
                {getLastBlobUrl() ? (
                  <a
                    href={getLastBlobUrl()!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="horror-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-2 font-mono text-xs font-semibold tracking-wider uppercase"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>OPEN GAME IN NEW TAB</span>
                  </a>
                ) : (
                  <p className="font-mono text-[11px] text-[#e4e1d6]/70">
                    Allow pop-ups and click FULL SCREEN again.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="mt-8 hidden font-mono text-[10px] leading-relaxed tracking-[0.16em] text-[#8b9694]/65 uppercase lg:block">
            DEAD ZONE 3D
            <br />
            CONTAINMENT ARCHIVE
          </div>
        </aside>

        {/* Right Intelligence Report & Patch Notes */}
        <main className="bg-[#0d1215]/88 p-5 sm:p-8 lg:custom-scroll lg:overflow-y-auto lg:p-10">
          <div className="mx-auto max-w-[800px]">
            <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-[rgba(188,198,194,0.18)] pb-4 sm:mb-8 sm:gap-4">
              <div>
                <span className="mb-2.5 inline-block border border-[rgba(223,217,195,0.2)] bg-[#161d21]/90 px-2.5 py-1 font-mono text-xs tracking-[0.14em] text-[#dfd9c3] uppercase sm:mb-3">
                  INCIDENT LOG / {GAME_VERSION_LABEL}
                </span>
                <h2 className="font-display text-2xl tracking-[0.1em] text-[#e4e1d6] sm:text-[2rem]">
                  QUARANTINE DOSSIER
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(true)}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-[#dfd9c3] uppercase transition hover:text-[#f6f3e8]"
                >
                  <span>Full Update Notes</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setBugFixesModalOpen(true)}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-[#78ab93] uppercase transition hover:text-[#e4e1d6]"
                >
                  <span>Full Bug Fixes</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </header>

            <section className="mb-8 sm:mb-9">
              <h3 className="mb-3.5 font-mono text-sm font-semibold text-[#c95656] sm:mb-4 sm:text-base">
                {LATEST_UPDATE_HEADLINE}
              </h3>
              <ul className="list-none divide-y divide-[rgba(188,198,194,0.12)]">
                {LATEST_UPDATE_HIGHLIGHTS.map((item, idx) => {
                  const { label, body } = splitHighlight(item);
                  return (
                    <li key={idx} className="py-3.5 text-sm leading-relaxed text-[#e4e1d6]/70 first:pt-0">
                      <strong className="mb-1 block font-mono text-xs font-semibold tracking-[0.08em] text-[#dfd9c3] uppercase">
                        {label}
                      </strong>
                      <span>{body}</span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section>
              <h3 className="mb-3.5 font-mono text-sm font-semibold text-[#78ab93] sm:mb-4 sm:text-base">
                Field Repairs (Bug Fixes)
              </h3>
              <ul className="list-none divide-y divide-[rgba(76,124,102,0.18)] border-t border-[rgba(76,124,102,0.28)]">
                {LATEST_BUG_FIXES.map((fix, idx) => (
                  <li key={idx} className="py-3 text-sm leading-relaxed text-[#e4e1d6]/70">
                    {fix}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </main>

        {/* Bottom Footer */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[rgba(188,198,194,0.18)] bg-[#090d10]/96 px-5 py-3.5 sm:px-10 lg:col-span-2">
          <div className="font-mono text-[10px] tracking-[0.14em] text-[#8b9694] uppercase sm:text-[11px]">
            CORRIDOR_WARD: /DZ3D/BLACKOUT
          </div>
          <div className="font-mono text-[10px] tracking-[0.14em] text-[#dfd9c3]/80 uppercase sm:text-[11px]">
            UPDATE #{GAME_UPDATE_NUMBER} · FULL-SCREEN LAUNCHER
          </div>
        </footer>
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
