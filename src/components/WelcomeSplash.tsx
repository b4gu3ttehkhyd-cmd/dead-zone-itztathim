import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { Crown, FlaskConical, ShieldCheck, Sparkles } from 'lucide-react';
import {
  getPlayerTitleDef,
  isAdminDeveloper,
  isTesterPlayer,
  PlayerTitleDef,
  PlayerTitleId,
  PlayerTitleRarity,
  sanitizePlayerTitles,
} from '../game/config';
import { AdminDevBadge } from './AdminDevBadge';
import { PlayerTitleBadges } from './PlayerTitleBadge';
import { TesterBadge } from './TesterBadge';

const RARITY_RANK: Record<PlayerTitleRarity, number> = {
  starter: 1,
  tactical: 2,
  veteran: 3,
  elite: 4,
  legendary: 5,
  mythic: 6,
};

interface WelcomeSplashProps {
  username: string;
  equippedTitle?: PlayerTitleId | null;
  equippedTitles?: PlayerTitleId[];
  isNewAccount?: boolean;
  onComplete: () => void;
}

export const WelcomeSplash: React.FC<WelcomeSplashProps> = ({
  username,
  equippedTitle = null,
  equippedTitles,
  isNewAccount = false,
  onComplete,
}) => {
  const isAdmin = isAdminDeveloper(username);
  const isTester = !isAdmin && isTesterPlayer(username);
  const titleIds = sanitizePlayerTitles(equippedTitles, equippedTitle);
  const titleDefs = titleIds
    .map((id) => getPlayerTitleDef(id))
    .filter((d): d is PlayerTitleDef => d !== null);
  const highestTitleDef = titleDefs.reduce<PlayerTitleDef | null>((best, curr) => {
    if (!best) return curr;
    return RARITY_RANK[curr.rarity] > RARITY_RANK[best.rarity] ? curr : best;
  }, null);
  const isMythicTitle = !isAdmin && !isTester && highestTitleDef?.rarity === 'mythic';
  const isLegendaryTitle = !isAdmin && !isTester && highestTitleDef?.rarity === 'legendary';
  const isEliteTitle = !isAdmin && !isTester && highestTitleDef?.rarity === 'elite';

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onComplete();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      onClick={onComplete}
      className="dz-dot-grid fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-[#140808]/95 safe-pad backdrop-blur-md sm:p-6"
    >
      {/* Expanding Tactical Reticle Rings */}
      <motion.div
        initial={{ scale: 0.45, opacity: 0 }}
        animate={{ scale: 1.55, opacity: [0, 0.35, 0] }}
        transition={{ duration: 1.8, ease: 'easeOut' }}
        className={`pointer-events-none absolute h-72 w-72 rounded-full border-2 ${
          isAdmin || isLegendaryTitle
            ? 'border-amber-300/70'
            : isTester || isMythicTitle
              ? 'border-fuchsia-400/75'
              : isEliteTitle
                ? 'border-cyan-400/70'
                : 'border-[#e62e2e]/65'
        }`}
      />
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1.9, opacity: [0, 0.25, 0] }}
        transition={{ duration: 2.0, delay: 0.15, ease: 'easeOut' }}
        className={`pointer-events-none absolute h-72 w-72 rounded-full border ${
          isAdmin || isEliteTitle
            ? 'border-cyan-300/60'
            : isTester || isMythicTitle
              ? 'border-purple-400/60'
              : 'border-[#66bb6a]/50'
        }`}
      />

      {/* Horizontal Light Sweep */}
      <motion.div
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: [0, 0.8, 0.25] }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
        className={`pointer-events-none absolute h-px w-full max-w-2xl bg-gradient-to-r from-transparent to-transparent ${
          isAdmin || isLegendaryTitle
            ? 'via-amber-300'
            : isTester || isMythicTitle
              ? 'via-fuchsia-400'
              : isEliteTitle
                ? 'via-cyan-400'
                : 'via-[#e62e2e]'
        }`}
      />

      {/* Main Welcome Card */}
      <motion.div
        initial={{ scale: 0.84, y: 24, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className={`relative flex max-h-[90dvh] w-full max-w-lg flex-col items-center overflow-y-auto border bg-[#140808]/95 px-5 py-6 text-center sm:px-8 sm:py-9 ${
          isAdmin || isLegendaryTitle
            ? 'border-amber-300/70 shadow-[0_0_70px_rgba(250,204,21,0.32)]'
            : isTester || isMythicTitle
              ? 'border-fuchsia-400/75 shadow-[0_0_70px_rgba(192,132,252,0.34)]'
              : isEliteTitle
                ? 'border-cyan-400/70 shadow-[0_0_65px_rgba(34,211,238,0.28)]'
                : 'border-[#e62e2e]/55 shadow-[0_0_60px_rgba(230,46,46,0.2)]'
        }`}
      >
        <motion.div
          initial={{ scale: 0, rotate: -25 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 18, delay: 0.1 }}
          className={`flex h-16 w-16 items-center justify-center border-2 ${
            isAdmin || isLegendaryTitle
              ? 'border-amber-300/80 bg-amber-500/20 text-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.5)]'
              : isTester || isMythicTitle
                ? 'border-fuchsia-400/80 bg-fuchsia-500/20 text-fuchsia-300 shadow-[0_0_30px_rgba(192,132,252,0.52)]'
                : isEliteTitle
                  ? 'border-cyan-400/75 bg-cyan-500/15 text-cyan-300 shadow-[0_0_26px_rgba(34,211,238,0.42)]'
                  : 'border-[#e62e2e]/75 bg-[#e62e2e]/15 text-[#e62e2e] shadow-[0_0_24px_rgba(230,46,46,0.35)]'
          }`}
        >
          {isAdmin || isLegendaryTitle ? (
            <Crown className="h-9 w-9" />
          ) : isTester ? (
            <FlaskConical className="h-9 w-9" />
          ) : isMythicTitle ? (
            <Sparkles className="h-9 w-9" />
          ) : (
            <ShieldCheck className="h-9 w-9" />
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.35 }}
          className={`mt-4 font-display text-[11px] font-black tracking-[0.28em] uppercase ${
            isAdmin || isLegendaryTitle
              ? 'text-amber-300'
              : isTester || isMythicTitle
                ? 'text-fuchsia-300'
                : isEliteTitle
                  ? 'text-cyan-300'
                  : 'text-emerald-400'
          }`}
        >
          {isAdmin
            ? 'ADMIN CLEARANCE • FULL ACCESS'
            : isTester
              ? 'OFFICIAL TESTER • ACCESS GRANTED'
              : titleDefs.length > 0
                ? `${titleDefs.map((d) => d.name.toUpperCase()).join(' & ')} • ACCESS GRANTED`
                : isNewAccount
                  ? 'PROFILE REGISTERED • ACCESS GRANTED'
                  : 'OPERATOR VERIFIED • ACCESS GRANTED'}
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.32, duration: 0.4 }}
          className="mt-2 break-words font-display text-xl font-black tracking-wider text-white sm:text-3xl"
        >
          {isNewAccount ? 'WELCOME, ' : 'WELCOME BACK, '}
          {titleDefs.length > 0 && (
            <span className="mr-1.5 inline-flex flex-wrap items-center justify-center gap-1.5 align-baseline">
              {titleDefs.map((def, idx) => (
                <React.Fragment key={def.id}>
                  {idx > 0 && <span className="text-slate-500">•</span>}
                  <span className={def.textClass}>{def.name}</span>
                </React.Fragment>
              ))}
            </span>
          )}
          <span
            className={
              isAdmin
                ? 'text-amber-200'
                : isTester
                  ? 'tester-text'
                  : titleDefs.length > 0
                    ? 'text-white'
                    : 'bg-gradient-to-r from-amber-300 via-emerald-300 to-cyan-300 bg-clip-text text-transparent'
            }
          >
            {username}
          </span>
        </motion.h1>

        {(isAdmin || isTester || titleIds.length > 0) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.35 }}
            className="mt-3 inline-flex flex-wrap items-center justify-center gap-1.5 font-display text-xs font-bold text-slate-200"
          >
            <span
              className={
                isAdmin ? 'text-amber-200' : isTester ? 'text-purple-200' : 'text-white'
              }
            >
              {username}
            </span>
            {isAdmin && (
              <>
                <span className="text-slate-400">•</span>
                <AdminDevBadge size="sm" />
              </>
            )}
            {isTester && (
              <>
                <span className="text-slate-400">•</span>
                <TesterBadge size="sm" />
              </>
            )}
            <PlayerTitleBadges titleIds={titleIds} size="sm" />
          </motion.div>
        )}

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.35 }}
          className="mt-2 text-xs text-slate-400"
        >
          Loading your loadout, operator titles, weapon mastery, and global rankings...
        </motion.p>

        {/* Smooth Progress Bar */}
        <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: 2.2, ease: 'easeInOut' }}
            className={`h-full rounded-full ${
              isTester || isMythicTitle
                ? 'bg-gradient-to-r from-purple-500 via-fuchsia-400 to-violet-300 shadow-[0_0_12px_rgba(192,132,252,0.75)]'
                : 'bg-gradient-to-r from-emerald-400 via-amber-300 to-cyan-400'
            }`}
          />
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.7 }}
          transition={{ delay: 0.7 }}
          className="mt-3 text-[10px] font-semibold tracking-wider text-slate-500 uppercase"
        >
          Tap anywhere to continue
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
