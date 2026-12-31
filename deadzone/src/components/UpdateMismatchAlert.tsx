import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { GAME_UPDATE_NUMBER, GAME_VERSION_LABEL, VersionMismatchSource } from '../game/config';
import { isStandaloneHtmlBuild } from '../game/versionService';

export interface ActiveUpdateMismatch {
  currentUpdate: number;
  requiredUpdate: number;
  latestVersionLabel: string;
  headline: string;
  source: VersionMismatchSource;
  customMessage?: string;
  downloadUrl?: string | null;
  isPreview?: boolean;
}

interface UpdateMismatchAlertProps {
  mismatch: ActiveUpdateMismatch | null;
  dismissed: boolean;
  checking: boolean;
  onDismiss: () => void;
  onReopen: () => void;
  onReload: () => void;
  onRecheck: () => void;
  onExitPreview?: () => void;
}

export const UpdateMismatchAlert: React.FC<UpdateMismatchAlertProps> = ({
  mismatch,
  dismissed,
  checking,
  onDismiss,
  onReopen,
  onReload,
  onRecheck,
  onExitPreview,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (!mismatch) return null;

  const standalone = isStandaloneHtmlBuild();
  const isBehind = mismatch.requiredUpdate > mismatch.currentUpdate;
  const sourceLabel =
    mismatch.source === 'coop_host'
      ? 'CO-OP SQUAD VERSION CHECK'
      : mismatch.source === 'coop_guest'
        ? 'CO-OP TEAMMATE ON NEWER BUILD'
        : mismatch.source === 'server'
          ? 'LIVE SERVER VERSION CHECK'
          : mismatch.source === 'admin_preview'
            ? 'ADMIN VERSION ALERT PREVIEW'
            : 'CLOUD VERSION REGISTRY';

  const explanation =
    mismatch.customMessage ||
    (standalone
      ? `You are playing on an older standalone HTML file (${GAME_VERSION_LABEL}). Download or open the latest dead-zone-3d-singlefile.html (Update #${mismatch.requiredUpdate}) to get the newest features and join Co-op squads.`
      : isBehind
        ? `Your browser is running Update #${mismatch.currentUpdate} (${GAME_VERSION_LABEL}), but Update #${mismatch.requiredUpdate} (${mismatch.latestVersionLabel}) is live. Reload now to update and stay synced with Co-op squads.`
        : `Your build (Update #${mismatch.currentUpdate}) does not match the active target Update #${mismatch.requiredUpdate} (${mismatch.latestVersionLabel}). Reload to sync with the current release.`);

  const handleCopyUrl = () => {
    if (!mismatch.downloadUrl) return;
    try {
      void navigator.clipboard.writeText(mismatch.downloadUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (dismissed) {
    return (
      <div
        className="pointer-events-none fixed inset-x-0 z-[75] flex justify-center px-3"
        style={{ top: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 border border-[#9e2222]/80 bg-[#0b1013]/96 px-3 py-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.8)]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 animate-pulse text-[#c95656]" />
          <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[#e4e1d6] uppercase sm:text-[11px]">
            WRONG UPDATE: {GAME_VERSION_LABEL} → {mismatch.latestVersionLabel}
          </span>
          <button
            type="button"
            onClick={onReopen}
            className="horror-btn-primary min-h-[34px] cursor-pointer px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.1em] uppercase"
          >
            {standalone ? 'DETAILS' : 'UPDATE NOW'}
          </button>
          {mismatch.isPreview && onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              aria-label="Close preview"
              className="horror-btn-secondary min-h-[34px] cursor-pointer px-2 py-1 font-mono text-[10px]"
            >
              END PREVIEW
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-[#07090b]/92 safe-pad sm:p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="wrong-update-title"
    >
      <div className="horror-panel custom-scroll max-h-[92dvh] w-full max-w-lg overflow-y-auto border-[#9e2222]/75 p-4 text-left sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[rgba(188,198,194,0.18)] pb-3.5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#9e2222]/75 bg-[#9e2222]/18 text-[#c95656]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#c95656] uppercase">
                {sourceLabel}
              </div>
              <h2
                id="wrong-update-title"
                className="mt-0.5 font-display text-lg tracking-[0.08em] text-[#e4e1d6] uppercase sm:text-2xl"
              >
                NOT ON THE RIGHT UPDATE
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={mismatch.isPreview && onExitPreview ? onExitPreview : onDismiss}
            aria-label="Dismiss update warning"
            className="horror-btn-secondary inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="border border-[rgba(188,198,194,0.2)] bg-[#0b1013] p-3">
            <div className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[#8b9694] uppercase">
              YOUR VERSION
            </div>
            <div className="mt-1 font-display text-lg text-[#c95656]">
              {GAME_VERSION_LABEL}
            </div>
            <div className="font-mono text-[10px] text-[#8b9694]">
              Update #{GAME_UPDATE_NUMBER}
            </div>
          </div>

          <div className="border border-[#4c7c66]/65 bg-[#0b1013] p-3">
            <div className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[#b4d1c2] uppercase">
              REQUIRED UPDATE
            </div>
            <div className="mt-1 font-display text-lg text-[#89bba3]">
              {mismatch.latestVersionLabel}
            </div>
            <div className="font-mono text-[10px] text-[#e4e1d6]/70">
              Update #{mismatch.requiredUpdate}
            </div>
          </div>
        </div>

        <div className="mt-3.5 border border-[rgba(188,198,194,0.16)] bg-[#0b1013]/85 p-3">
          <div className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[#8b9694] uppercase">
            LATEST RELEASE
          </div>
          <div className="mt-1 font-mono text-xs font-semibold text-[#dfd9c3]">
            {mismatch.headline}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#e4e1d6]/75">
            {explanation}
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {!standalone ? (
            <button
              type="button"
              onClick={onReload}
              className="horror-btn-primary inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 px-4 py-2.5 font-mono text-xs font-semibold tracking-[0.12em] uppercase"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>RELOAD TO LATEST UPDATE</span>
            </button>
          ) : mismatch.downloadUrl ? (
            <>
              <a
                href={mismatch.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="horror-btn-primary inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 px-4 py-2.5 font-mono text-xs font-semibold tracking-[0.12em] uppercase"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>OPEN LATEST WEB BUILD</span>
              </a>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="horror-btn-secondary inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 px-3 py-2.5 font-mono text-xs font-semibold uppercase"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5 text-[#89bba3]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedUrl ? 'COPIED' : 'COPY LINK'}</span>
              </button>
            </>
          ) : null}

          <button
            type="button"
            disabled={checking}
            onClick={onRecheck}
            className="horror-btn-secondary inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 px-3.5 py-2.5 font-mono text-xs font-semibold tracking-[0.08em] uppercase disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'CHECKING...' : 'RECHECK'}</span>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="font-mono text-[10px] text-[#8b9694]">
            {mismatch.isPreview
              ? 'Preview mode — only visible to you.'
              : 'Co-op lobbies require matching updates.'}
          </span>
          <button
            type="button"
            onClick={mismatch.isPreview && onExitPreview ? onExitPreview : onDismiss}
            className="min-h-[38px] cursor-pointer font-mono text-[11px] font-semibold tracking-[0.08em] text-[#dfd9c3]/70 uppercase underline decoration-[#9e2222]/60 underline-offset-4 transition hover:text-[#e4e1d6]"
          >
            {mismatch.isPreview ? 'End Preview' : 'Dismiss For Now'}
          </button>
        </div>
      </div>
    </div>
  );
};
