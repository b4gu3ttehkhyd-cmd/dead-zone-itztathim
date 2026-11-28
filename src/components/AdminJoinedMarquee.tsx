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
      <div className="admin-joined-rail border-y border-amber-400/75 bg-[#140808]/95 py-2 shadow-[0_0_24px_rgba(245,158,11,0.28)]">
        <div className="admin-joined-sweep inline-flex w-max items-center gap-3 whitespace-nowrap px-4">
          <Crown className="h-4 w-4 shrink-0 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.85)] sm:h-5 sm:w-5" />
          <span className="font-display text-sm font-black tracking-[0.22em] text-amber-200 sm:text-lg">
            [<span className="admin-dev-text">ADMIN</span> JOINED]
          </span>
          <span className="text-[#fdeaea]/40">·</span>
          <span className="font-mono text-xs font-bold tracking-wider text-[#fdeaea] sm:text-sm">
            {adminName}
          </span>
        </div>
      </div>
    </div>
  );
};
