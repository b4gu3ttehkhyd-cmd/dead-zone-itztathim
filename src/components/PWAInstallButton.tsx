import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { isStandalonePopout } from '../utils/fullscreenTab';

interface PWAInstallButtonProps {
  variant?: 'header' | 'full' | 'compact';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Suppress when already running as an installed PWA or inside an offline blob:/file: popout
  if (isInstalled || isStandalonePopout()) {
    return null;
  }

  const baseClass =
    variant === 'full'
      ? 'flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 border border-[#66bb6a] bg-[#66bb6a]/15 px-4 py-2.5 font-mono text-xs font-bold tracking-[0.12em] text-[#a5d6a7] uppercase transition hover:bg-[#66bb6a] hover:text-[#140808]'
      : variant === 'compact'
        ? 'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 border border-[#66bb6a]/70 bg-[#66bb6a]/15 px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] text-[#a5d6a7] uppercase transition hover:bg-[#66bb6a] hover:text-[#140808] sm:min-h-0'
        : 'inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 border border-[#66bb6a]/70 bg-[#66bb6a]/15 px-3 py-1.5 font-mono text-[11px] font-bold text-[#a5d6a7] uppercase whitespace-nowrap transition hover:bg-[#66bb6a] hover:text-[#140808] sm:min-h-0';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`${baseClass} ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>INSTALL APP</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${baseClass} ${className}`}
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span>INSTALL ON IOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="safe-pad fixed inset-0 z-[90] flex items-center justify-center bg-[#140808]/92 backdrop-blur-sm sm:p-4"
            onClick={() => setShowIOSGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="custom-scroll max-h-[90dvh] w-full max-w-sm overflow-y-auto border-2 border-[#66bb6a]/75 bg-[#140808] p-5 text-left shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[rgba(230,46,46,0.24)] pb-3">
                <div>
                  <div className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#66bb6a] uppercase">
                    [ IOS HOME SCREEN APP ]
                  </div>
                  <h3
                    id="ios-install-title"
                    className="mt-1 font-display text-xl tracking-wider text-[#fdeaea]"
                  >
                    INSTALL ON IPHONE / IPAD
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close iOS install instructions"
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center border border-[rgba(230,46,46,0.35)] bg-[#1b0a0a] text-[#fdeaea]/75 transition hover:border-[#e62e2e] hover:text-[#fdeaea]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#fdeaea]/80">
                <li className="flex items-start gap-2.5 border border-[rgba(230,46,46,0.22)] bg-[#1b0a0a] p-2.5">
                  <span className="font-mono text-xs font-bold text-[#66bb6a]">1.</span>
                  <span>
                    Tap the <strong className="inline-flex items-center gap-1 text-[#fdeaea]"><Share className="inline h-3.5 w-3.5 text-[#66bb6a]" /> Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 border border-[rgba(230,46,46,0.22)] bg-[#1b0a0a] p-2.5">
                  <span className="font-mono text-xs font-bold text-[#66bb6a]">2.</span>
                  <span>
                    Scroll down and tap <strong className="text-[#fdeaea]">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 border border-[rgba(230,46,46,0.22)] bg-[#1b0a0a] p-2.5">
                  <span className="font-mono text-xs font-bold text-[#66bb6a]">3.</span>
                  <span>
                    Launch <strong className="text-[#fdeaea]">Dead Zone</strong> from your home screen for full-screen app mode.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 min-h-[44px] w-full cursor-pointer border-2 border-[#66bb6a] bg-[#66bb6a] py-2 font-mono text-xs font-bold tracking-[0.12em] text-[#140808] uppercase transition hover:bg-transparent hover:text-[#66bb6a]"
              >
                GOT IT
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
