import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Cloud, HardDrive, Loader2, RefreshCw, X } from 'lucide-react';

export type SaveToastPhase = 'saving' | 'saved' | 'local' | 'error';

export interface SaveToastState {
  id: number;
  phase: SaveToastPhase;
  title: string;
  subtitle: string;
  compact?: boolean;
  canRetry?: boolean;
  durationMs?: number;
}

interface SaveFeedbackToastProps {
  toast: SaveToastState | null;
  onDismiss: () => void;
  onRetry?: () => void;
}

export const SaveFeedbackToast: React.FC<SaveFeedbackToastProps> = ({
  toast,
  onDismiss,
  onRetry,
}) => {
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 top-3 z-[85] flex justify-center px-3 sm:top-4"
    >
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -22, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.8 }}
            className={`pointer-events-auto relative w-full overflow-hidden rounded-2xl border backdrop-blur-md shadow-[0_14px_40px_rgba(2,6,23,0.78)] ${
              toast.compact ? 'max-w-xs' : 'max-w-sm'
            } ${
              toast.phase === 'saving'
                ? 'border-sky-400/75 bg-slate-950/92 shadow-[0_0_28px_rgba(56,189,248,0.28)]'
                : toast.phase === 'saved'
                  ? 'border-emerald-400/80 bg-slate-950/92 shadow-[0_0_30px_rgba(16,185,129,0.32)]'
                  : toast.phase === 'local'
                    ? 'border-amber-400/75 bg-slate-950/92 shadow-[0_0_26px_rgba(251,191,36,0.24)]'
                    : 'border-rose-400/80 bg-slate-950/95 shadow-[0_0_28px_rgba(244,63,94,0.3)]'
            }`}
          >
            {/* Subtle top accent sheen */}
            <div
              className={`h-0.5 w-full ${
                toast.phase === 'saving'
                  ? 'bg-gradient-to-r from-sky-500/30 via-cyan-300 to-sky-500/30'
                  : toast.phase === 'saved'
                    ? 'bg-gradient-to-r from-emerald-500/30 via-emerald-300 to-teal-400/30'
                    : toast.phase === 'local'
                      ? 'bg-gradient-to-r from-amber-500/30 via-amber-300 to-emerald-400/30'
                      : 'bg-gradient-to-r from-rose-500/30 via-rose-400 to-rose-500/30'
              }`}
            />

            <div className={`flex items-center gap-3 ${toast.compact ? 'px-3.5 py-2.5' : 'px-4 py-3'}`}>
              {/* Animated Status Icon */}
              <div className="relative flex shrink-0 items-center justify-center">
                {toast.phase === 'saving' && (
                  <>
                    <span className="absolute inset-0 rounded-xl bg-sky-400/25 blur-sm animate-pulse" />
                    <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/60 bg-sky-500/15 text-sky-300">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                  </>
                )}

                {toast.phase === 'saved' && (
                  <motion.div
                    initial={{ scale: 0.45, rotate: -20 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 20 }}
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/70 bg-emerald-500/20 text-emerald-300"
                  >
                    <CheckCircle2 className="h-5 w-5" />
                  </motion.div>
                )}

                {toast.phase === 'local' && (
                  <motion.div
                    initial={{ scale: 0.55 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/70 bg-amber-500/20 text-amber-300"
                  >
                    <HardDrive className="h-5 w-5" />
                  </motion.div>
                )}

                {toast.phase === 'error' && (
                  <motion.div
                    initial={{ scale: 0.6 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 22 }}
                    className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-rose-400/70 bg-rose-500/20 text-rose-300"
                  >
                    <AlertTriangle className="h-5 w-5" />
                  </motion.div>
                )}
              </div>

              {/* Copy */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`truncate font-display text-xs font-black tracking-wider ${
                      toast.phase === 'saving'
                        ? 'text-sky-200'
                        : toast.phase === 'saved'
                          ? 'text-emerald-200'
                          : toast.phase === 'local'
                            ? 'text-amber-200'
                            : 'text-rose-200'
                    }`}
                  >
                    {toast.title}
                  </span>
                  {toast.phase === 'saved' && (
                    <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-400/90" />
                  )}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] font-semibold leading-snug text-slate-300">
                  {toast.subtitle}
                </p>
              </div>

              {/* Actions */}
              <div className="flex shrink-0 items-center gap-1">
                {toast.phase === 'error' && toast.canRetry && onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-400/60 bg-rose-500/20 px-2 py-1 font-display text-[10px] font-black text-rose-100 transition hover:bg-rose-500/35"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>RETRY</span>
                  </button>
                )}
                {toast.phase !== 'saving' && (
                  <button
                    type="button"
                    onClick={onDismiss}
                    aria-label="Dismiss save notification"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/80 text-slate-400 transition hover:border-slate-500 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Progress / Auto-dismiss Indicator */}
            <div className="relative h-1 w-full overflow-hidden bg-slate-800/80">
              {toast.phase === 'saving' ? (
                <div className="save-toast-indeterminate h-full w-2/5 rounded-full bg-gradient-to-r from-sky-500/20 via-cyan-300 to-sky-400/20" />
              ) : (
                <motion.div
                  key={`${toast.id}-${toast.phase}`}
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{
                    duration: (toast.durationMs ?? (toast.phase === 'error' ? 5200 : 2800)) / 1000,
                    ease: 'linear',
                  }}
                  style={{ transformOrigin: 'left center' }}
                  className={`h-full w-full ${
                    toast.phase === 'saved'
                      ? 'bg-emerald-400'
                      : toast.phase === 'local'
                        ? 'bg-amber-400'
                        : 'bg-rose-400'
                  }`}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
