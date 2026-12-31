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
      className="dz-horror-corridor fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-[#05070f] safe-pad sm:p-6"
    >
      {/* Atmospheric Pulse Rings */}
      <motion.div
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1.55, opacity: [0, 0.25, 0] }}
        transition={{ duration: 1.8, ease: 'easeOut' }}
        className={`pointer-events-none absolute h-72 w-72 rounded-full border ${
          isAdmin || isLegendaryTitle
            ? 'border-[#d4aa5a]/65'
            : isTester || isMythicTitle
              ? 'border-[#a995c4]/65'
              : isEliteTitle
                ? 'border-[#8fa3b0]/65'
                : 'border-[#ff2e88]/65'
        }`}
      />

      {/* Horizontal Light Sweep */}
      <motion.div
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: [0, 0.7, 0.22] }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
        className={`pointer-events-none absolute h-px w-full max-w-2xl bg-gradient-to-r from-transparent to-transparent ${
          isAdmin || isLegendaryTitle
            ? 'via-[#d4aa5a]'
            : isTester || isMythicTitle
              ? 'via-[#a995c4]'
              : 'via-[#a5f3fc]/75'
        }`}
      />

      {/* Main Welcome Card */}
      <motion.div
        initial={{ scale: 0.88, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        className={`horror-panel relative flex max-h-[90dvh] w-full max-w-lg flex-col items-center overflow-y-auto px-5 py-6 text-center sm:px-8 sm:py-9 ${
          isAdmin || isLegendaryTitle
            ? 'border-[#d4aa5a]/65'
            : isTester || isMythicTitle
              ? 'border-[#a995c4]/65'
              : 'border-[rgba(255,93,162,0.28)]'
        }`}
      >
        <motion.div
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.1 }}
          className={`flex h-16 w-16 items-center justify-center border ${
            isAdmin || isLegendaryTitle
              ? 'border-[#d4aa5a]/70 bg-[#d4aa5a]/14 text-[#a5f3fc]'
              : isTester || isMythicTitle
                ? 'border-[#a995c4]/70 bg-[#a995c4]/14 text-[#d6c8e8]'
                : isEliteTitle
                  ? 'border-[#8fa3b0]/70 bg-[#8fa3b0]/14 text-[#c7d3db]'
                  : 'border-[#ff2e88]/70 bg-[#ff2e88]/16 text-[#ff5da2]'
          }`}
        >
          {isAdmin || isLegendaryTitle ? (
            <Crown className="h-8 w-8" />
          ) : isTester ? (
            <FlaskConical className="h-8 w-8" />
          ) : isMythicTitle ? (
            <Sparkles className="h-8 w-8" />
          ) : (
            <ShieldCheck className="h-8 w-8" />
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.35 }}
          className={`mt-4 font-mono text-[11px] font-semibold tracking-[0.24em] uppercase ${
            isAdmin || isLegendaryTitle
              ? 'text-[#d4aa5a]'
              : isTester || isMythicTitle
                ? 'text-[#c8badc]'
                : 'text-[#67e8f9]'
          }`}
        >
          {isAdmin
            ? 'ADMIN CLEARANCE · 渋谷 ARCHIVE OPEN'
            : isTester
              ? 'OFFICIAL TESTER · ACCESS GRANTED'
              : titleDefs.length > 0
                ? `${titleDefs.map((d) => d.name.toUpperCase()).join(' & ')} · ACCESS GRANTED`
                : isNewAccount
                  ? 'PROFILE REGISTERED · WELCOME TO SHIBUYA'
                  : 'PROFILE VERIFIED · WELCOME TO SHIBUYA'}
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.32, duration: 0.4 }}
          className="dz-hero-shadow-sm mt-2 break-words font-display text-xl tracking-[0.08em] text-[#eef2ff] sm:text-3xl"
        >
          {isNewAccount ? 'WELCOME, ' : 'WELCOME BACK, '}
          {titleDefs.length > 0 && (
            <span className="mr-1.5 inline-flex flex-wrap items-center justify-center gap-1.5 align-baseline">
              {titleDefs.map((def, idx) => (
                <React.Fragment key={def.id}>
                  {idx > 0 && <span className="text-[#8fa3c8]">•</span>}
                  <span className={def.textClass}>{def.name}</span>
                </React.Fragment>
              ))}
            </span>
          )}
          <span
            className={
              isAdmin
                ? 'text-[#a5f3fc]'
                : isTester
                  ? 'tester-text'
                  : 'text-[#ffffff]'
            }
          >
            {username}
          </span>
        </motion.h1>

        {(isAdmin || isTester || titleIds.length > 0) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.35 }}
            className="mt-3 inline-flex flex-wrap items-center justify-center gap-1.5 font-mono text-xs font-semibold text-[#eef2ff]"
          >
            <span className={isAdmin ? 'text-[#a5f3fc]' : isTester ? 'text-[#d6c8e8]' : 'text-[#eef2ff]'}>
              {username}
            </span>
            {isAdmin && (
              <>
                <span className="text-[#8fa3c8]">•</span>
                <AdminDevBadge size="sm" />
              </>
            )}
            {isTester && (
              <>
                <span className="text-[#8fa3c8]">•</span>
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
          className="mt-2 text-xs text-[#8fa3c8]"
        >
          Loading your arsenal, titles, weapon mastery, and rankings from the fog…
        </motion.p>

        {/* Smooth Progress Bar */}
        <div className="mt-6 h-1.5 w-full overflow-hidden bg-[#16213c]">
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: 2.2, ease: 'easeInOut' }}
            className={`h-full ${
              isTester || isMythicTitle
                ? 'bg-gradient-to-r from-[#6c5b82] via-[#b7a5cf] to-[#a5f3fc]'
                : 'bg-gradient-to-r from-[#831843] via-[#ff2e88] to-[#a5f3fc]'
            }`}
          />
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.72 }}
          transition={{ delay: 0.7 }}
          className="mt-3 font-mono text-[10px] font-semibold tracking-[0.14em] text-[#8fa3c8] uppercase"
        >
          Tap anywhere to continue
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
