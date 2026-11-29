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
  isAutoSave?: boolean;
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
  if (!toast) return null;

  // Small, sleek auto-save icon pill placed in top-right away from the top-center wave panel
  if (toast.isAutoSave || toast.compact) {
    return (
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed left-1/2 -translate-x-1/2 sm:right-56 sm:left-auto sm:translate-x-0 z-[85] select-none"
        style={{ top: 'max(3.25rem, calc(env(safe-area-inset-top) + 3rem))' }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`${toast.id}-${toast.phase}`}
            initial={{ opacity: 0, scale: 0.8, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: -4 }}
            transition={{ type: 'spring', stiffness: 500, damping: 28 }}
            className={`pointer-events-auto flex items-center gap-1.5 border px-2.5 py-1 shadow-lg transition-all ${
              toast.phase === 'saving'
                ? 'border-sky-400/70 bg-[#140808]/95 text-sky-200 shadow-[0_0_16px_rgba(56,189,248,0.28)]'
                : toast.phase === 'saved'
                  ? 'border-[#66bb6a]/80 bg-[#140808]/95 text-[#a5d6a7] shadow-[0_0_18px_rgba(102,187,106,0.28)]'
                  : toast.phase === 'local'
                    ? 'border-amber-400/80 bg-[#140808]/95 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.28)]'
                    : 'border-[#e62e2e]/85 bg-[#140808]/95 text-[#fdeaea] shadow-[0_0_16px_rgba(230,46,46,0.3)]'
            }`}
          >
            {toast.phase === 'saving' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400 shrink-0" />
                <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-sky-200">
                  {toast.title || 'Saving...'}
                </span>
              </>
            )}

            {toast.phase === 'saved' && (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-[#66bb6a] shrink-0" />
                <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-[#a5d6a7]">
                  {toast.title || 'Saved'}
                </span>
                <Cloud className="h-3 w-3 text-[#66bb6a]/80 shrink-0" />
              </>
            )}

            {toast.phase === 'local' && (
              <>
                <HardDrive className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-amber-200">
                  Saved Local
                </span>
              </>
            )}

            {toast.phase === 'error' && (
              <>
                <AlertTriangle className="h-3.5 w-3.5 text-[#e62e2e] shrink-0" />
                <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-[#fdeaea]">
                  Save Error
                </span>
                {toast.canRetry && onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="ml-1 cursor-pointer bg-[#e62e2e]/25 px-1.5 text-[9px] font-bold text-[#fdeaea] hover:bg-[#e62e2e]/45"
                  >
                    Retry
                  </button>
                )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    );
  }

  // Full manual save toast, positioned safely below the wave panel (top-14)
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 z-[85] flex justify-center px-3"
      style={{ top: 'max(3.25rem, calc(env(safe-area-inset-top) + 3rem))' }}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: -16, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.8 }}
          className={`pointer-events-auto relative w-full max-w-sm overflow-hidden border shadow-[0_14px_40px_rgba(0,0,0,0.82)] ${
            toast.phase === 'saving'
              ? 'border-sky-400/75 bg-[#140808]/95 shadow-[0_0_28px_rgba(56,189,248,0.24)]'
              : toast.phase === 'saved'
                ? 'border-[#66bb6a]/80 bg-[#140808]/95 shadow-[0_0_30px_rgba(102,187,106,0.28)]'
                : toast.phase === 'local'
                  ? 'border-amber-400/75 bg-[#140808]/95 shadow-[0_0_26px_rgba(251,191,36,0.22)]'
                  : 'border-[#e62e2e]/85 bg-[#140808]/95 shadow-[0_0_28px_rgba(230,46,46,0.3)]'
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

          <div className="flex items-center gap-3 px-4 py-3">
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
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/80 text-slate-400 transition hover:border-slate-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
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
      </AnimatePresence>
    </div>
  );
};
