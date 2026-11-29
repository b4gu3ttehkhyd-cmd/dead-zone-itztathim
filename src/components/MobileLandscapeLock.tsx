import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Maximize2, RotateCw, Smartphone } from 'lucide-react';
import {
  getLastBlobUrl,
  isEmbeddedIframe,
  isGoogleSitesContext,
  isMobileTouchDevice,
  launchFullScreenGame,
  tryLockLandscapeOrientation,
} from '../utils/fullscreenTab';

function readIsPortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const vv = window.visualViewport;
  const width = Math.round(vv?.width || window.innerWidth || 0);
  const height = Math.round(vv?.height || window.innerHeight || 0);
  if (width > 0 && height > 0) {
    return height > width;
  }
  const orientationType = window.screen?.orientation?.type ?? '';
  if (orientationType.startsWith('portrait')) return true;
  if (orientationType.startsWith('landscape')) return false;
  return false;
}

interface MobileLandscapeLockProps {
  /** Called whenever portrait lock activates so active solo play can pause safely */
  onPortraitBlocked?: () => void;
}

/**
 * Forces horizontal (landscape) orientation automatically on mobile devices
 * whenever Dead Zone 3D is opened from Google Sites (either inside the embed
 * iframe or in the full-screen tab launched from Google Sites).
 *
 * Uses the Screen Orientation API + Fullscreen API automatically on load and
 * on first user tap (Android Chrome/Edge/Firefox/WebView), and displays a
 * full-screen rotate-to-landscape lock overlay whenever the viewport is still
 * vertical (e.g., iOS Safari or sandboxed iframes that restrict orientation.lock).
 */
export const MobileLandscapeLock: React.FC<MobileLandscapeLockProps> = ({ onPortraitBlocked }) => {
  const [shouldEnforce] = useState<boolean>(() => isGoogleSitesContext() && isMobileTouchDevice());
  const [isPortrait, setIsPortrait] = useState<boolean>(() => readIsPortraitViewport());
  const [embedded] = useState<boolean>(() => isEmbeddedIframe());
  const [lockAttemptState, setLockAttemptState] = useState<'idle' | 'locking' | 'manual' | 'opened' | 'blocked'>(
    'idle'
  );

  const syncOrientationState = useCallback(() => {
    const nextPortrait = readIsPortraitViewport();
    setIsPortrait(nextPortrait);
    if (!nextPortrait) {
      setLockAttemptState('idle');
      window.dispatchEvent(new Event('resize'));
    }
  }, []);

  // Attempt native orientation lock immediately on mount (works in WebViews / installed PWAs)
  // and again automatically on the first tap gesture (works in Android Chrome / Firefox).
  useEffect(() => {
    if (!shouldEnforce) return;

    void tryLockLandscapeOrientation(false).then((result) => {
      if (result === 'locked') {
        window.setTimeout(syncOrientationState, 80);
      }
    });

    const onFirstGesture = () => {
      void tryLockLandscapeOrientation(true).then((result) => {
        if (result === 'locked') {
          window.setTimeout(syncOrientationState, 80);
        }
      });
    };

    window.addEventListener('pointerdown', onFirstGesture, { once: true, capture: true });
    window.addEventListener('resize', syncOrientationState);
    window.addEventListener('orientationchange', syncOrientationState);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncOrientationState);

    const screenOrientation = window.screen?.orientation;
    screenOrientation?.addEventListener?.('change', syncOrientationState);

    return () => {
      window.removeEventListener('pointerdown', onFirstGesture, { capture: true });
      window.removeEventListener('resize', syncOrientationState);
      window.removeEventListener('orientationchange', syncOrientationState);
      vv?.removeEventListener('resize', syncOrientationState);
      screenOrientation?.removeEventListener?.('change', syncOrientationState);
    };
  }, [shouldEnforce, syncOrientationState]);

  useEffect(() => {
    if (shouldEnforce && isPortrait) {
      onPortraitBlocked?.();
    }
  }, [shouldEnforce, isPortrait, onPortraitBlocked]);

  const handleForceLandscape = async () => {
    setLockAttemptState('locking');
    const result = await tryLockLandscapeOrientation(true);
    window.setTimeout(() => {
      const stillPortrait = readIsPortraitViewport();
      setIsPortrait(stillPortrait);
      if (!stillPortrait) {
        setLockAttemptState('idle');
        window.dispatchEvent(new Event('resize'));
      } else if (result !== 'locked') {
        setLockAttemptState('manual');
      } else {
        setLockAttemptState('idle');
      }
    }, 180);
  };

  const handleOpenFullScreenTab = () => {
    void tryLockLandscapeOrientation(true);
    const result = launchFullScreenGame(true);
    if (result === 'tab-opened') {
      setLockAttemptState('opened');
    } else if (result === 'blocked') {
      setLockAttemptState('blocked');
    }
  };

  if (!shouldEnforce || !isPortrait) {
    return null;
  }

  return (
    <div
      className="dz-dot-grid safe-pad fixed inset-0 z-[95] flex items-center justify-center bg-[#140808]/98 text-[#fdeaea]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="landscape-lock-title"
    >
      <div className="custom-scroll max-h-[92dvh] w-full max-w-sm overflow-y-auto border-2 border-[#e62e2e]/75 bg-[#140808] p-6 text-center shadow-[0_24px_80px_rgba(0,0,0,0.92)]">
        <div className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#e62e2e] uppercase">
          Horizontal Mode Required
        </div>

        {/* Animated Phone Rotation Visual */}
        <div className="mx-auto my-5 flex h-24 w-24 items-center justify-center border border-[rgba(230,46,46,0.38)] bg-[#1b0a0a]">
          <div className="relative flex items-center justify-center">
            <Smartphone className="h-12 w-12 -rotate-90 text-[#fdeaea] transition-transform duration-300" />
            <RotateCw className="absolute -top-2 -right-3 h-5 w-5 animate-spin text-[#e62e2e] [animation-duration:3.2s]" />
          </div>
        </div>

        <h2
          id="landscape-lock-title"
          className="dz-hero-shadow-sm font-display text-2xl tracking-wider text-[#fdeaea]"
        >
          ROTATE TO LANDSCAPE
        </h2>

        <p className="mt-2.5 text-sm leading-relaxed text-[#fdeaea]/72">
          Turn your phone sideways to play Dead Zone 3D in horizontal mode, or tap below to lock landscape automatically.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => void handleForceLandscape()}
            disabled={lockAttemptState === 'locking'}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 border-2 border-[#e62e2e] bg-[#e62e2e] px-4 py-3 font-display text-base tracking-wider text-[#140808] transition hover:bg-[#ff4242] disabled:opacity-70"
          >
            <RotateCw className={`h-4 w-4 shrink-0 ${lockAttemptState === 'locking' ? 'animate-spin' : ''}`} />
            <span>{lockAttemptState === 'locking' ? 'LOCKING HORIZONTAL...' : 'LOCK HORIZONTAL'}</span>
          </button>

          {embedded && (
            <button
              type="button"
              onClick={handleOpenFullScreenTab}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 border border-[rgba(230,46,46,0.45)] bg-[#1b0a0a] px-4 py-2.5 font-mono text-xs font-bold tracking-[0.12em] text-[#fdeaea] uppercase transition hover:border-[#e62e2e] hover:bg-[#240e0e]"
            >
              <Maximize2 className="h-3.5 w-3.5 shrink-0 text-[#e62e2e]" />
              <span>OPEN FULL-SCREEN TAB</span>
            </button>
          )}
        </div>

        {lockAttemptState === 'manual' && (
          <div className="mt-4 border border-[rgba(230,46,46,0.42)] bg-[#1b0a0a] px-3.5 py-2.5 text-left font-mono text-[11px] leading-relaxed text-[#fdeaea]/80">
            Your mobile browser blocked automatic rotation lock. Turn off Portrait Orientation Lock in your device quick settings and rotate your phone sideways—the game will start immediately.
          </div>
        )}

        {lockAttemptState === 'opened' && (
          <div className="mt-4 border border-[#66bb6a]/55 bg-[#66bb6a]/12 px-3.5 py-2.5 font-mono text-xs text-[#a5d6a7]">
            Opened in a full-screen tab—switch to the new tab for horizontal play.
          </div>
        )}

        {lockAttemptState === 'blocked' && (
          <div className="mt-4 space-y-2 border border-[#e62e2e]/60 bg-[#e62e2e]/12 px-3.5 py-2.5">
            <p className="font-mono text-[11px] text-[#fdeaea]">
              Pop-up blocked—open the full-screen tab directly:
            </p>
            {getLastBlobUrl() && (
              <a
                href={getLastBlobUrl()!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#e62e2e] px-4 py-2 font-mono text-xs font-bold tracking-wider text-[#140808] uppercase"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>OPEN GAME IN NEW TAB</span>
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
