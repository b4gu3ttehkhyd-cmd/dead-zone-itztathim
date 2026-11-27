import React from 'react';
import { FlaskConical } from 'lucide-react';
import { TESTER_TITLE } from '../game/config';

interface TesterBadgeProps {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const TesterBadge: React.FC<TesterBadgeProps> = ({ size = 'sm', className = '' }) => {
  const sizeClasses =
    size === 'xs'
      ? 'gap-1 rounded px-1.5 py-0.5 text-[8px] tracking-[0.1em]'
      : size === 'md'
        ? 'gap-1 rounded-md px-2.5 py-0.5 text-[11px] tracking-[0.14em]'
        : 'gap-1 rounded px-1.5 py-0.5 text-[9px] tracking-[0.12em]';

  const iconClasses = size === 'xs' ? 'h-2.5 w-2.5' : size === 'md' ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5';

  return (
    <span
      title={TESTER_TITLE}
      className={`tester-badge inline-flex shrink-0 items-center overflow-hidden font-display font-black uppercase leading-none ${sizeClasses} ${className}`}
    >
      <FlaskConical className={`${iconClasses} shrink-0 text-purple-300 drop-shadow-[0_0_5px_rgba(192,132,252,0.8)]`} />
      <span className="tester-text whitespace-nowrap">{TESTER_TITLE}</span>
    </span>
  );
};
