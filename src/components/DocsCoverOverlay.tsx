import React, { useEffect, useRef } from 'react';
import { CloudFog } from 'lucide-react';

interface DocsCoverOverlayProps {
  visible: boolean;
  onClose?: () => void;
}

/**
 * Shibuya Fog cover: a full-screen foggy neon Tokyo night screen that hides
 * the game (pause/privacy cover). Return by double-tapping the 渋谷 sign,
 * pressing the return button, or double-pressing O (handled in App).
 * Internal name kept from the reused co-op shell.
 */
export const DocsCoverOverlay: React.FC<DocsCoverOverlayProps> = ({ visible, onClose }) => {
  const prevTitleRef = useRef<string>('');
  const lastSignTapRef = useRef<number>(0);

  const handleSignTap = () => {
    const now = Date.now();
    if (now - lastSignTapRef.current <= 500) {
      lastSignTapRef.current = 0;
      onClose?.();
    } else {
      lastSignTapRef.current = now;
    }
  };

  useEffect(() => {
    if (visible) {
      if (!prevTitleRef.current) {
        prevTitleRef.current = document.title || 'Shibuya Fog 渋谷霧';
      }
      document.title = 'Shibuya Fog 渋谷霧 — fog cover';
    } else if (prevTitleRef.current) {
      document.title = prevTitleRef.current;
      prevTitleRef.current = '';
    }
  }, [visible]);

  useEffect(() => {
    return () => {
      if (prevTitleRef.current) {
        document.title = prevTitleRef.current;
      }
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className="dz-horror-corridor fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden bg-[#05070f] text-[#eef2ff] select-none safe-pad"
      role="dialog"
      aria-modal="true"
      aria-label="Shibuya Fog cover"
    >
      {/* Vertical neon street sign — double-tap to return */}
      <button
        type="button"
        onClick={handleSignTap}
        aria-label="Shibuya sign — double-tap to return to the game"
        title="Double-tap to return"
        className="absolute top-6 right-5 cursor-pointer border border-[rgba(255,93,162,0.55)] bg-[rgba(10,15,30,0.72)] px-2.5 py-4 shadow-[0_0_28px_rgba(255,46,136,0.35)] sm:top-10 sm:right-10"
      >
        <span className="jp-sign neon-pink text-2xl sm:text-3xl">渋谷霧</span>
      </button>
      <div
        aria-hidden="true"
        className="absolute top-6 left-5 border border-[rgba(103,232,249,0.45)] bg-[rgba(10,15,30,0.72)] px-2.5 py-4 shadow-[0_0_28px_rgba(34,211,238,0.3)] sm:top-10 sm:left-10"
      >
        <span className="jp-sign neon-cyan text-2xl sm:text-3xl">東京</span>
      </div>

      <div className="horror-panel mx-4 flex w-full max-w-md flex-col items-center px-6 py-9 text-center sm:px-10">
        <CloudFog className="h-10 w-10 text-[#67e8f9]" aria-hidden="true" />
        <div className="mt-4 font-mono text-[10px] font-semibold tracking-[0.24em] text-[#67e8f9] uppercase">
          [ 渋谷 SHIBUYA · FOG COVER ]
        </div>
        <h1 className="dz-hero-shadow mt-2 font-display text-4xl leading-none tracking-[0.06em] text-[#eef2ff] sm:text-5xl">
          SHIBUYA <span className="neon-pink">FOG</span>
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#eef2ff]/68">
          The crossing is hidden in the fog. Your run is paused behind the neon —
          come back when the street clears.
        </p>
        <button
          type="button"
          onClick={() => onClose?.()}
          className="horror-btn-primary mt-6 flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 px-5 py-3 font-display text-lg tracking-[0.08em] uppercase"
        >
          <span>Return to Shibuya</span>
        </button>
        <p className="mt-3.5 font-mono text-[10px] tracking-[0.14em] text-[#8fa3c8] uppercase">
          or double-tap the 渋谷霧 sign · [2×O]
        </p>
      </div>
    </div>
  );
};
