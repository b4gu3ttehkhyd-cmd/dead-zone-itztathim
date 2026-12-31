import React from 'react';
import { Crown } from 'lucide-react';

interface AdminJoinedMarqueeProps {
  noticeKey: number;
  adminName: string;
}

export const AdminJoinedMarquee: React.FC<AdminJoinedMarqueeProps> = ({ noticeKey, adminName }) => {
  return (
    <div
      key={noticeKey}
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-14 z-50 overflow-hidden sm:top-16"
    >
      <div className="admin-joined-rail border-y border-[#d4aa5a]/65 bg-[#090d10]/95 py-2 shadow-[0_0_24px_rgba(0,0,0,0.75)]">
        <div className="admin-joined-sweep inline-flex w-max items-center gap-3 whitespace-nowrap px-4">
          <Crown className="h-4 w-4 shrink-0 text-[#dfd9c3] drop-shadow-[0_0_8px_rgba(212,170,90,0.7)] sm:h-5 sm:w-5" />
          <span className="font-display text-sm font-bold tracking-[0.22em] text-[#dfd9c3] sm:text-lg">
            [<span className="admin-dev-text">ADMIN</span> ENTERED]
          </span>
          <span className="text-[#8b9694]">·</span>
          <span className="font-mono text-xs font-semibold tracking-wider text-[#e4e1d6] sm:text-sm">
            {adminName}
          </span>
        </div>
      </div>
    </div>
  );
};
