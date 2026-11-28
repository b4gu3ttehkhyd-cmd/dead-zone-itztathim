import React, { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, Maximize2 } from 'lucide-react';
import { UiScaleSettings } from '../game/config';
import { getLastBlobUrl, launchFullScreenGame, preloadStandaloneBundle } from '../utils/fullscreenTab';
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
  return { label: 'Field Update', body: entry };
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
    <div className="dz-dot-grid fixed inset-0 z-50 flex h-full w-full flex-col overflow-hidden bg-[#140808] text-[#fdeaea]">
      <div className="grid h-full w-full grid-cols-1 grid-rows-[auto_1fr_auto] gap-px border-[10px] border-[#140808] bg-[rgba(230,46,46,0.22)] sm:border-[20px] lg:grid-cols-[340px_1fr] lg:grid-rows-[1fr_auto]">
        {/* Left Command Sidebar */}
        <aside className="custom-scroll flex flex-col justify-between overflow-y-auto bg-[#140808] p-6 sm:p-9">
          <div>
            <div className="font-mono text-[11px] tracking-[0.14em] text-[#e62e2e] uppercase">
              [ CONNECTION: ACTIVE ]
            </div>

            <h1 className="dz-hero-shadow mt-5 mb-5 font-display text-5xl leading-none tracking-normal text-[#fdeaea] sm:text-[3.5rem]">
              DEAD ZONE
            </h1>

            <div className="mb-6 bg-[#e62e2e] px-3 py-2 text-center font-mono text-xs font-bold tracking-[0.14em] text-[#140808] uppercase">
              INSTRUCTIONS REQUIRED
            </div>

            <p className="mb-7 text-sm leading-relaxed text-[#fdeaea]/65">
              Opens the game in a separate full-screen browser tab where you can sign in to your operator profile
              with full PC mouse-lock or mobile touch controls. Please read the instructions before deploying.
            </p>

            <button
              type="button"
              onClick={handleOpenFullScreen}
              className="mb-3 flex w-full cursor-pointer items-center justify-center gap-3 border-2 border-[#e62e2e] bg-transparent px-5 py-4 font-display text-2xl tracking-wider text-[#fdeaea] transition-colors duration-150 hover:bg-[#e62e2e] hover:text-[#140808] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e62e2e]"
            >
              <Maximize2 className="h-5 w-5 shrink-0" />
              <span>FULL SCREEN</span>
            </button>

            <button
              type="button"
              onClick={onDismiss}
              className="inline-block cursor-pointer border-none bg-transparent py-1.5 font-mono text-[11px] font-bold tracking-[0.12em] text-[#e62e2e] uppercase underline underline-offset-4 transition-colors hover:text-[#fdeaea]"
            >
              LAUNCH MINI PREVIEW
            </button>

            {launchStatus === 'opened' && (
              <div className="mt-4 border border-[#66bb6a]/50 bg-[#66bb6a]/10 px-3.5 py-2.5 font-mono text-xs text-[#a5d6a7]">
                Opened in a new full-screen tab — switch to the new tab to sign in and play.
              </div>
            )}

            {launchStatus === 'blocked' && (
              <div className="mt-4 space-y-2.5 border border-[#e62e2e]/60 bg-[#e62e2e]/12 px-3.5 py-3">
                <p className="font-mono text-xs text-[#fdeaea]">
                  Pop-up blocked by browser — open the direct full-screen tab below:
                </p>
                {getLastBlobUrl() ? (
                  <a
                    href={getLastBlobUrl()!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 bg-[#e62e2e] px-4 py-2 font-mono text-xs font-bold tracking-wider text-[#140808] uppercase transition hover:bg-[#ff4747]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>OPEN GAME IN NEW TAB</span>
                  </a>
                ) : (
                  <p className="font-mono text-[11px] text-[#fdeaea]/70">
                    Allow pop-ups and click FULL SCREEN again.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="mt-8 hidden font-mono text-[10px] leading-relaxed tracking-[0.14em] text-[#fdeaea]/35 uppercase lg:block">
            DEAD ZONE 3D
            <br />
            Z-CLASS SURVIVAL SIM
          </div>
        </aside>

        {/* Right Intelligence Report & Patch Notes */}
        <main className="custom-scroll overflow-y-auto bg-[#140808] p-6 sm:p-10">
          <div className="mx-auto max-w-[800px]">
            <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[rgba(230,46,46,0.22)] pb-4">
              <div>
                <span className="mb-3 inline-block bg-[rgba(230,46,46,0.2)] px-2.5 py-1 font-mono text-xs tracking-[0.12em] text-[#fdeaea] uppercase">
                  COMMUNICATIONS / v.65
                </span>
                <h2 className="font-display text-3xl tracking-wide text-[#fdeaea] sm:text-[2rem]">
                  INTELLIGENCE REPORT
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[11px] font-bold tracking-[0.12em] text-[#e62e2e] uppercase transition hover:text-[#fdeaea]"
                >
                  <span>Full Update Notes</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setBugFixesModalOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[11px] font-bold tracking-[0.12em] text-[#66bb6a] uppercase transition hover:text-[#fdeaea]"
                >
                  <span>Full Bug Fixes</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </header>

            <section className="mb-9">
              <h3 className="mb-4 font-mono text-base font-bold text-[#e62e2e]">
                {LATEST_UPDATE_HEADLINE}
              </h3>
              <ul className="list-none divide-y divide-[rgba(230,46,46,0.12)]">
                {LATEST_UPDATE_HIGHLIGHTS.map((item, idx) => {
                  const { label, body } = splitHighlight(item);
                  return (
                    <li key={idx} className="py-3.5 text-sm leading-relaxed text-[#fdeaea]/65 first:pt-0">
                      <strong className="mb-1 block font-mono text-xs font-bold tracking-[0.06em] text-[#fdeaea] uppercase">
                        {label}
                      </strong>
                      <span>{body}</span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section>
              <h3 className="mb-4 font-mono text-base font-bold text-[#66bb6a]">
                Field Repairs (Bug Fixes)
              </h3>
              <ul className="list-none divide-y divide-[rgba(102,187,106,0.14)] border-t border-[rgba(102,187,106,0.2)]">
                {LATEST_BUG_FIXES.map((fix, idx) => (
                  <li key={idx} className="py-3 text-sm leading-relaxed text-[#fdeaea]/68">
                    {fix}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </main>

        {/* Bottom Terminal Grid Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(230,46,46,0.22)] bg-[#140808] px-6 py-3.5 sm:px-10 lg:col-span-2">
          <div className="font-mono text-[11px] tracking-[0.12em] text-[#e62e2e] uppercase">
            SYSTEM_ROOT: /DZ3D/TERMINAL
          </div>
          <div className="font-mono text-[11px] tracking-[0.12em] text-[#fdeaea] uppercase">
            UPDATE #65 · FULL-SCREEN LAUNCHER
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
