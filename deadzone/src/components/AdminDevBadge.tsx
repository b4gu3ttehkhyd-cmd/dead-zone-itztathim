import React from 'react';
import { Crown } from 'lucide-react';
import { ADMIN_DEV_TITLE } from '../game/config';

interface AdminDevBadgeProps {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const AdminDevBadge: React.FC<AdminDevBadgeProps> = ({ size = 'sm', className = '' }) => {
  const sizeClasses =
    size === 'xs'
      ? 'gap-1 rounded px-1.5 py-0.5 text-[8px] tracking-[0.1em]'
      : size === 'md'
        ? 'gap-1 rounded-md px-2.5 py-0.5 text-[11px] tracking-[0.14em]'
        : 'gap-1 rounded px-1.5 py-0.5 text-[9px] tracking-[0.12em]';

  const iconClasses = size === 'xs' ? 'h-2.5 w-2.5' : size === 'md' ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5';

  return (
    <span
      title={ADMIN_DEV_TITLE}
      className={`admin-dev-badge inline-flex shrink-0 items-center font-display font-black uppercase leading-none ${sizeClasses} ${className}`}
    >
      <Crown className={`${iconClasses} shrink-0 text-amber-300`} />
      <span className="admin-dev-text whitespace-nowrap">{ADMIN_DEV_TITLE}</span>
    </span>
  );
};
