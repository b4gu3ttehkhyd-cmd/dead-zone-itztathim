import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-3 z-[85] flex items-center gap-2 border border-[#d4aa5a]/60 bg-[#0b1013]/95 px-3 py-1.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-[#dfd9c3] uppercase shadow-lg"
      style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#d4aa5a] animate-pulse" />
      <span>SIGNAL LOST · LOCAL CACHE ACTIVE</span>
    </div>
  );
};
