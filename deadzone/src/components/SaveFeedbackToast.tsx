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

  // Compact auto-save badge positioned top-right away from the top-center wave panel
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
            initial={{ opacity: 0, scale: 0.88, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -4 }}
            transition={{ type: 'spring', stiffness: 460, damping: 28 }}
            className={`pointer-events-auto flex items-center gap-1.5 border px-2.5 py-1 shadow-lg transition-all ${
              toast.phase === 'saving'
                ? 'border-[#8fa3b0]/55 bg-[#0b1013]/95 text-[#c7d3db]'
                : toast.phase === 'saved'
                  ? 'border-[#4c7c66]/75 bg-[#0b1013]/95 text-[#b4d1c2]'
                  : toast.phase === 'local'
                    ? 'border-[#d4aa5a]/70 bg-[#0b1013]/95 text-[#dfd9c3]'
                    : 'border-[#9e2222]/85 bg-[#0b1013]/95 text-[#e4e1d6]'
            }`}
          >
            {toast.phase === 'saving' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#dfd9c3] shrink-0" />
                <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#dfd9c3]">
                  {toast.title || 'Saving...'}
                </span>
              </>
            )}

            {toast.phase === 'saved' && (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-[#78ab93] shrink-0" />
                <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#b4d1c2]">
                  {toast.title || 'Saved'}
                </span>
                <Cloud className="h-3 w-3 text-[#78ab93]/80 shrink-0" />
              </>
            )}

            {toast.phase === 'local' && (
              <>
                <HardDrive className="h-3.5 w-3.5 text-[#d4aa5a] shrink-0" />
                <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#dfd9c3]">
                  Saved Local
                </span>
              </>
            )}

            {toast.phase === 'error' && (
              <>
                <AlertTriangle className="h-3.5 w-3.5 text-[#c95656] shrink-0" />
                <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#e4e1d6]">
                  Save Error
                </span>
                {toast.canRetry && onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="ml-1 cursor-pointer border border-[#9e2222]/60 bg-[#9e2222]/25 px-1.5 text-[9px] font-semibold text-[#e4e1d6] hover:bg-[#9e2222]/45"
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

  // Full manual save toast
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
          className={`pointer-events-auto relative w-full max-w-sm overflow-hidden border bg-[#0b1013]/96 shadow-[0_14px_40px_rgba(0,0,0,0.86)] ${
            toast.phase === 'saving'
              ? 'border-[#8fa3b0]/60'
              : toast.phase === 'saved'
                ? 'border-[#4c7c66]/75'
                : toast.phase === 'local'
                  ? 'border-[#d4aa5a]/70'
                  : 'border-[#9e2222]/85'
          }`}
        >
          {/* Top hairline */}
          <div
            className={`h-0.5 w-full ${
              toast.phase === 'saving'
                ? 'bg-gradient-to-r from-transparent via-[#dfd9c3] to-transparent'
                : toast.phase === 'saved'
                  ? 'bg-gradient-to-r from-transparent via-[#78ab93] to-transparent'
                  : toast.phase === 'local'
                    ? 'bg-gradient-to-r from-transparent via-[#d4aa5a] to-transparent'
                    : 'bg-gradient-to-r from-transparent via-[#c95656] to-transparent'
            }`}
          />

          <div className="flex items-center gap-3 px-4 py-3">
            <div className="relative flex shrink-0 items-center justify-center">
              {toast.phase === 'saving' && (
                <div className="relative flex h-9 w-9 items-center justify-center border border-[rgba(223,217,195,0.3)] bg-[#161d21] text-[#dfd9c3]">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              )}

              {toast.phase === 'saved' && (
                <motion.div
                  initial={{ scale: 0.55 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 480, damping: 22 }}
                  className="relative flex h-9 w-9 items-center justify-center border border-[#4c7c66]/70 bg-[#4c7c66]/18 text-[#89bba3]"
                >
                  <CheckCircle2 className="h-5 w-5" />
                </motion.div>
              )}

              {toast.phase === 'local' && (
                <motion.div
                  initial={{ scale: 0.6 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                  className="relative flex h-9 w-9 items-center justify-center border border-[#d4aa5a]/65 bg-[#d4aa5a]/14 text-[#dfd9c3]"
                >
                  <HardDrive className="h-5 w-5" />
                </motion.div>
              )}

              {toast.phase === 'error' && (
                <motion.div
                  initial={{ scale: 0.6 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 480, damping: 22 }}
                  className="relative flex h-9 w-9 items-center justify-center border border-[#9e2222]/75 bg-[#9e2222]/20 text-[#c95656]"
                >
                  <AlertTriangle className="h-5 w-5" />
                </motion.div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`truncate font-display text-xs font-bold tracking-[0.1em] ${
                    toast.phase === 'saving'
                      ? 'text-[#dfd9c3]'
                      : toast.phase === 'saved'
                        ? 'text-[#b4d1c2]'
                        : toast.phase === 'local'
                          ? 'text-[#dfd9c3]'
                          : 'text-[#e2a3a3]'
                  }`}
                >
                  {toast.title}
                </span>
                {toast.phase === 'saved' && (
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-[#78ab93]" />
                )}
              </div>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#8b9694]">
                {toast.subtitle}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {toast.phase === 'error' && toast.canRetry && onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="horror-btn-primary inline-flex cursor-pointer items-center gap-1 px-2 py-1 font-mono text-[10px] font-semibold uppercase"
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
                  className="horror-btn-secondary flex h-9 w-9 cursor-pointer items-center justify-center"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="relative h-1 w-full overflow-hidden bg-[#161d21]">
            {toast.phase === 'saving' ? (
              <div className="save-toast-indeterminate h-full w-2/5 bg-gradient-to-r from-transparent via-[#dfd9c3] to-transparent" />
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
                    ? 'bg-[#4c7c66]'
                    : toast.phase === 'local'
                      ? 'bg-[#d4aa5a]'
                      : 'bg-[#9e2222]'
                }`}
              />
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
