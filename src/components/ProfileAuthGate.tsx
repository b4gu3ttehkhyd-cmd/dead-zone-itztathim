import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  Play,
  ShieldCheck,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { PlayerProfileData } from '../game/config';
import {
  AuthActionError,
  completeGoogleProfileSetup,
  mapAuthError,
  signInWithGoogle,
  signInWithUsernamePassword,
  signOutProfile,
  signUpWithUsernamePassword,
  validateOperatorName,
} from '../game/profileService';
import { isStandalonePopout } from '../utils/fullscreenTab';

interface ProfileAuthGateProps {
  authReady: boolean;
  authUser: User | null;
  needsProfileSetup: boolean;
  onProfileReady: (profile: PlayerProfileData, isNewAccount: boolean) => void;
  onPlayAsGuest: () => void;
}

export const ProfileAuthGate: React.FC<ProfileAuthGateProps> = ({
  authReady,
  authUser,
  needsProfileSetup,
  onProfileReady,
  onPlayAsGuest,
}) => {
  const [mode, setMode] = useState<'signin' | 'register'>('register');
  const [operatorName, setOperatorName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthActionError | null>(null);
  const standaloneMode = isStandalonePopout();

  if (!authReady) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-700/80 bg-slate-900 p-6 text-center shadow-2xl">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-slate-700 border-t-rose-500" />
          <h1 className="mt-4 font-display text-xl font-black tracking-wider text-rose-500">DEAD ZONE 3D</h1>
          <p className="mt-1 text-xs text-slate-400">Loading Operator Profile System...</p>
        </div>
      </div>
    );
  }

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateOperatorName(operatorName);
    if (!check.valid) {
      setError({ code: 'invalid-name', message: check.error || 'Invalid Operator Name.' });
      return;
    }

    if (mode === 'register') {
      if (password.length < 6) {
        setError({ code: 'weak-password', message: 'Password must be at least 6 characters.' });
        return;
      }
      if (password !== confirmPassword) {
        setError({ code: 'password-mismatch', message: 'Passwords do not match.' });
        return;
      }
    } else if (!password) {
      setError({ code: 'empty-password', message: 'Enter your profile password.' });
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        const created = await signUpWithUsernamePassword(check.displayName, password);
        onProfileReady(created, true);
      } else {
        const loaded = await signInWithUsernamePassword(check.displayName, password);
        onProfileReady(loaded, false);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteGoogleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    setError(null);
    const check = validateOperatorName(operatorName);
    if (!check.valid) {
      setError({ code: 'invalid-name', message: check.error || 'Invalid Operator Name.' });
      return;
    }

    setBusy(true);
    try {
      const created = await completeGoogleProfileSetup(authUser, check.displayName);
      onProfileReady(created, true);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelGoogleSetup = async () => {
    setError(null);
    setBusy(true);
    try {
      await signOutProfile();
    } finally {
      setBusy(false);
    }
  };

  // First-time Google login -> pick unique Operator Name
  if (authUser && needsProfileSetup) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-4 backdrop-blur-xs">
        <div className="w-full max-w-md rounded-2xl border border-emerald-500/50 bg-slate-900 p-6 shadow-2xl">
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-500/15 text-emerald-300">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="mt-3 font-display text-2xl font-black tracking-wider text-white">
              CHOOSE OPERATOR NAME
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              This callsign appears on the Global Leaderboard and in Co-op SWAT Squads.
            </p>
          </div>

          <form onSubmit={handleCompleteGoogleSetup} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold tracking-wider text-slate-300" htmlFor="setup-op-name">
                OPERATOR NAME (3–18 CHARACTERS)
              </label>
              <div className="relative mt-1.5">
                <UserRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="setup-op-name"
                  type="text"
                  maxLength={18}
                  autoFocus
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  placeholder="e.g. GHOST_01"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pr-3 pl-9 font-display text-sm font-bold text-white outline-none focus:border-emerald-400"
                />
              </div>
              <p className="mt-1 text-[10px] text-slate-500">
                Letters, numbers, spaces, hyphens, and underscores allowed.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{error.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 font-display text-sm font-black tracking-wider text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{busy ? 'CREATING PROFILE...' : 'SAVE & ENTER MAIN MENU'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleCancelGoogleSetup}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 py-2 font-display text-xs font-bold text-slate-300 transition hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>USE A DIFFERENT ACCOUNT</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-4 backdrop-blur-xs">
      <div className="custom-scroll max-h-[94vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-700/90 bg-slate-900 p-5 shadow-2xl sm:p-6">
        <div className="border-b border-slate-800 pb-4 text-center">
          <div className="font-display text-[11px] font-black tracking-[0.25em] text-amber-400">
            OPERATOR PROFILE ACCESS
          </div>
          <h1 className="mt-1 font-display text-3xl font-black tracking-wider text-rose-500">DEAD ZONE 3D</h1>
          <p className="mt-1 text-xs text-slate-400">
            Create a profile with your Operator Name &amp; Password to automatically save progress, weapon mastery, camos, and rank on the leaderboard.
          </p>
        </div>

        {/* Mode Switch Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 font-display text-xs font-black tracking-wider transition ${
              mode === 'signin'
                ? 'bg-rose-600 text-white shadow'
                : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>SIGN IN</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 font-display text-xs font-black tracking-wider transition ${
              mode === 'register'
                ? 'bg-emerald-500 text-slate-950 shadow'
                : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>NEW PROFILE</span>
          </button>
        </div>

        <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-[11px] font-bold tracking-wider text-slate-300" htmlFor="op-name">
              OPERATOR NAME
            </label>
            <div className="relative mt-1">
              <UserRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="op-name"
                type="text"
                autoComplete="username"
                maxLength={18}
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="Enter your callsign (3–18 chars)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pr-3 pl-9 font-display text-sm font-bold text-white outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold tracking-wider text-slate-300" htmlFor="op-password">
              PASSWORD
            </label>
            <div className="relative mt-1">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="op-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Choose a password (6+ chars)' : 'Enter your password'}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pr-10 pl-9 text-sm text-white outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label
                className="block text-[11px] font-bold tracking-wider text-slate-300"
                htmlFor="op-confirm-password"
              >
                CONFIRM PASSWORD
              </label>
              <div className="relative mt-1">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="op-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pr-3 pl-9 text-sm text-white outline-none focus:border-emerald-400"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-2.5 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error.message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3 font-display text-sm font-black tracking-wider shadow-lg transition disabled:cursor-not-allowed disabled:opacity-60 ${
              mode === 'register'
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-rose-600 text-white hover:bg-rose-500'
            }`}
          >
            {mode === 'register' ? <UserPlus className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
            <span>
              {busy
                ? mode === 'register'
                  ? 'CREATING PROFILE...'
                  : 'SIGNING IN...'
                : mode === 'register'
                  ? 'CREATE PROFILE & PLAY'
                  : 'LOG IN TO PROFILE'}
            </span>
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-800" />
          <span className="font-display text-[10px] font-bold tracking-widest text-slate-500">OR</span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        <div className="space-y-2.5">
          {!standaloneMode && (
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-slate-700 bg-slate-950 py-2.5 font-display text-xs font-black tracking-wider text-slate-100 transition hover:border-sky-400/70 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              <span>CONTINUE WITH GOOGLE</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onPlayAsGuest}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-800/70 py-2.5 font-display text-xs font-black tracking-wider text-slate-200 transition hover:border-amber-400/70 hover:bg-slate-800 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5 text-amber-300" />
            <span>PLAY AS GUEST</span>
          </button>
        </div>

        <p className="mt-3 text-center text-[10px] text-slate-500">
          Guests can jump straight in, while accounts save your waves, camos, mastery, and leaderboard rank.
        </p>
      </div>
    </div>
  );
};
