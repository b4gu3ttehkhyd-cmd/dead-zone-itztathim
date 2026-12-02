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
      ? 'flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 border border-[#4c7c66]/70 bg-[#4c7c66]/14 px-4 py-2.5 font-mono text-xs font-semibold tracking-[0.12em] text-[#b4d1c2] uppercase transition hover:bg-[#365b4a] hover:text-[#f2efe4]'
      : variant === 'compact'
        ? 'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 border border-[#4c7c66]/65 bg-[#4c7c66]/14 px-3 py-1.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-[#b4d1c2] uppercase transition hover:bg-[#365b4a] hover:text-[#f2efe4] sm:min-h-0'
        : 'inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 border border-[#4c7c66]/65 bg-[#4c7c66]/14 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#b4d1c2] uppercase whitespace-nowrap transition hover:bg-[#365b4a] hover:text-[#f2efe4] sm:min-h-0';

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
            className="safe-pad fixed inset-0 z-[90] flex items-center justify-center bg-[#07090b]/92 sm:p-4"
            onClick={() => setShowIOSGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="horror-panel custom-scroll max-h-[90dvh] w-full max-w-sm overflow-y-auto border-[#4c7c66]/55 p-5 text-left"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[rgba(188,198,194,0.18)] pb-3">
                <div>
                  <div className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#89bba3] uppercase">
                    [ IOS HOME SCREEN APP ]
                  </div>
                  <h3
                    id="ios-install-title"
                    className="mt-1 font-display text-xl tracking-[0.08em] text-[#e4e1d6]"
                  >
                    INSTALL ON IPHONE / IPAD
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close iOS install instructions"
                  className="horror-btn-secondary flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#e4e1d6]/78">
                <li className="flex items-start gap-2.5 border border-[rgba(188,198,194,0.16)] bg-[#0e1316] p-2.5">
                  <span className="font-mono text-xs font-semibold text-[#89bba3]">1.</span>
                  <span>
                    Tap the <strong className="inline-flex items-center gap-1 text-[#e4e1d6]"><Share className="inline h-3.5 w-3.5 text-[#89bba3]" /> Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 border border-[rgba(188,198,194,0.16)] bg-[#0e1316] p-2.5">
                  <span className="font-mono text-xs font-semibold text-[#89bba3]">2.</span>
                  <span>
                    Scroll down and tap <strong className="text-[#e4e1d6]">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 border border-[rgba(188,198,194,0.16)] bg-[#0e1316] p-2.5">
                  <span className="font-mono text-xs font-semibold text-[#89bba3]">3.</span>
                  <span>
                    Launch <strong className="text-[#e4e1d6]">Dead Zone</strong> from your home screen for full-screen app mode.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 min-h-[44px] w-full cursor-pointer border border-[#5f967c] bg-[#365b4a] py-2 font-mono text-xs font-semibold tracking-[0.12em] text-[#f2efe4] uppercase transition hover:bg-[#43705b]"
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
