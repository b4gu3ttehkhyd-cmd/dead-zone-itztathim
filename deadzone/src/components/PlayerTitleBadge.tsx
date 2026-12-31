import React from 'react';
import {
  Award,
  Crosshair,
  Crown,
  Flame,
  Shield,
  Skull,
  Sparkles,
  Star,
  Swords,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { getPlayerTitleDef, PlayerTitleId, PlayerTitleIconKind, sanitizePlayerTitles } from '../game/config';

interface PlayerTitleBadgeProps {
  titleId?: PlayerTitleId | string | null;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

interface PlayerTitleBadgesProps {
  titleIds?: Array<PlayerTitleId | string> | null;
  legacyTitleId?: PlayerTitleId | string | null;
  size?: 'xs' | 'sm' | 'md';
  dotClassName?: string;
  onClick?: () => void;
  buttonTitle?: string;
}

function renderTitleIcon(kind: PlayerTitleIconKind, className: string) {
  switch (kind) {
    case 'shield':
      return <Shield className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'swords':
      return <Swords className={className} />;
    case 'crosshair':
      return <Crosshair className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'skull':
      return <Skull className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    default:
      return <Shield className={className} />;
  }
}

export const PlayerTitleBadge: React.FC<PlayerTitleBadgeProps> = ({
  titleId,
  size = 'sm',
  className = '',
}) => {
  const def = getPlayerTitleDef(titleId);
  if (!def) return null;

  const sizeClasses =
    size === 'xs'
      ? 'gap-1 rounded px-1.5 py-0.5 text-[8px] tracking-[0.1em]'
      : size === 'md'
        ? 'gap-1.5 rounded-md px-2.5 py-1 text-[11px] tracking-[0.14em]'
        : 'gap-1 rounded px-1.5 py-0.5 text-[9px] tracking-[0.12em]';

  const iconClasses = size === 'xs' ? 'h-2.5 w-2.5' : size === 'md' ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5';

  return (
    <span
      title={`${def.name} — ${def.unlockLabel}`}
      className={`inline-flex shrink-0 items-center overflow-hidden border font-display font-black uppercase leading-none ${def.badgeClass} ${sizeClasses} ${className}`}
    >
      {renderTitleIcon(def.iconKind, `${iconClasses} shrink-0 ${def.iconClass}`)}
      <span className={`whitespace-nowrap ${def.textClass}`}>{def.name}</span>
    </span>
  );
};

export const PlayerTitleBadges: React.FC<PlayerTitleBadgesProps> = ({
  titleIds,
  legacyTitleId,
  size = 'xs',
  dotClassName = 'shrink-0 text-slate-400',
  onClick,
  buttonTitle,
}) => {
  const resolved = sanitizePlayerTitles(titleIds, legacyTitleId);
  if (resolved.length === 0) return null;

  return (
    <>
      {resolved.map((id) => (
        <React.Fragment key={id}>
          <span className={dotClassName}>•</span>
          {onClick ? (
            <button
              type="button"
              onClick={onClick}
              title={buttonTitle}
              className="cursor-pointer transition hover:brightness-115"
            >
              <PlayerTitleBadge titleId={id} size={size} />
            </button>
          ) : (
            <PlayerTitleBadge titleId={id} size={size} />
          )}
        </React.Fragment>
      ))}
    </>
  );
};
