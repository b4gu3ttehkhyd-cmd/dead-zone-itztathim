import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { Crown, ShieldCheck } from 'lucide-react';
import { isAdminDeveloper } from '../game/config';
import { AdminDevBadge } from './AdminDevBadge';

interface WelcomeSplashProps {
  username: string;
  isNewAccount?: boolean;
  onComplete: () => void;
}

export const WelcomeSplash: React.FC<WelcomeSplashProps> = ({
  username,
  isNewAccount = false,
  onComplete,
}) => {
  const isAdmin = isAdminDeveloper(username);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onComplete();
    }, 2350);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      onClick={onComplete}
      className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-slate-950/94 p-6 backdrop-blur-md"
    >
      {/* Expanding Tactical Reticle Rings */}
      <motion.div
        initial={{ scale: 0.45, opacity: 0 }}
        animate={{ scale: 1.55, opacity: [0, 0.35, 0] }}
        transition={{ duration: 1.8, ease: 'easeOut' }}
        className={`pointer-events-none absolute h-72 w-72 rounded-full border-2 ${
          isAdmin ? 'border-amber-300/70' : 'border-emerald-400/60'
        }`}
      />
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1.9, opacity: [0, 0.25, 0] }}
        transition={{ duration: 2.0, delay: 0.15, ease: 'easeOut' }}
        className={`pointer-events-none absolute h-72 w-72 rounded-full border ${
          isAdmin ? 'border-cyan-300/60' : 'border-amber-400/50'
        }`}
      />

      {/* Horizontal Light Sweep */}
      <motion.div
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: [0, 0.8, 0.25] }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
        className={`pointer-events-none absolute h-px w-full max-w-2xl bg-gradient-to-r from-transparent to-transparent ${
          isAdmin ? 'via-amber-300' : 'via-emerald-400'
        }`}
      />

      {/* Main Welcome Card */}
      <motion.div
        initial={{ scale: 0.84, y: 24, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className={`relative flex w-full max-w-lg flex-col items-center rounded-2xl border bg-slate-900/90 px-8 py-9 text-center ${
          isAdmin
            ? 'border-amber-300/70 shadow-[0_0_70px_rgba(250,204,21,0.32)]'
            : 'border-emerald-400/50 shadow-[0_0_60px_rgba(16,185,129,0.22)]'
        }`}
      >
        <motion.div
          initial={{ scale: 0, rotate: -25 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 18, delay: 0.1 }}
          className={`flex h-16 w-16 items-center justify-center rounded-2xl border-2 ${
            isAdmin
              ? 'border-amber-300/80 bg-amber-500/20 text-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.5)]'
              : 'border-emerald-400/70 bg-emerald-500/15 text-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.35)]'
          }`}
        >
          {isAdmin ? <Crown className="h-9 w-9" /> : <ShieldCheck className="h-9 w-9" />}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.35 }}
          className={`mt-4 font-display text-[11px] font-black tracking-[0.32em] uppercase ${
            isAdmin ? 'text-amber-300' : 'text-emerald-400'
          }`}
        >
          {isAdmin
            ? 'ADMIN CLEARANCE • FULL ACCESS'
            : isNewAccount
              ? 'PROFILE REGISTERED • ACCESS GRANTED'
              : 'OPERATOR VERIFIED • ACCESS GRANTED'}
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.32, duration: 0.4 }}
          className="mt-2 font-display text-3xl font-black tracking-wider text-white sm:text-4xl"
        >
          {isNewAccount ? 'WELCOME, ' : 'WELCOME BACK, '}
          <span
            className={
              isAdmin
                ? 'text-amber-200'
                : 'bg-gradient-to-r from-amber-300 via-emerald-300 to-cyan-300 bg-clip-text text-transparent'
            }
          >
            {username}
          </span>
        </motion.h1>

        {isAdmin && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.35 }}
            className="mt-3 inline-flex items-center gap-1.5 font-display text-xs font-bold text-amber-200"
          >
            <span>{username}</span>
            <span className="text-slate-400">•</span>
            <AdminDevBadge size="sm" />
          </motion.div>
        )}

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5, duration: 0.35 }}
          className="mt-2 text-xs text-slate-400"
        >
          Loading your loadout, weapon mastery, and global rankings...
        </motion.p>

        {/* Smooth Progress Bar */}
        <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: 2.05, ease: 'easeInOut' }}
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-cyan-400"
          />
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.7 }}
          transition={{ delay: 0.7 }}
          className="mt-3 text-[10px] font-semibold tracking-wider text-slate-500 uppercase"
        >
          Click anywhere to continue
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
