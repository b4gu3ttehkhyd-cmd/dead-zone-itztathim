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
      <div className="dz-horror-corridor fixed inset-0 z-50 flex items-center justify-center bg-[#05070f] p-4">
        <div className="horror-panel w-full max-w-sm p-7 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[rgba(103,232,249,0.2)] border-t-[#ff2e88]" />
          <h1 className="dz-hero-shadow-sm mt-5 font-display text-2xl tracking-[0.08em] text-[#eef2ff]">
            SHIBUYA <span className="neon-pink">FOG</span> <span className="neon-cyan">渋谷霧</span>
          </h1>
          <p className="mt-2 font-mono text-[11px] tracking-[0.12em] text-[#8fa3c8] uppercase">
            Entering the fog over Shibuya…
          </p>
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
      <div className="dz-horror-corridor fixed inset-0 z-50 flex items-center justify-center bg-[#05070f] safe-pad sm:p-4">
        <div className="horror-panel custom-scroll max-h-[94dvh] w-full max-w-md overflow-y-auto p-5 sm:p-6">
          <div className="border-b border-[rgba(103,232,249,0.18)] pb-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[#0e7490]/60 bg-[#0e7490]/14 text-[#67e8f9]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="mt-3 font-display text-2xl tracking-[0.1em] text-[#eef2ff]">
              CHOOSE YOUR CALLSIGN 渋谷
            </h1>
            <p className="mt-1.5 text-xs text-[#eef2ff]/65">
              This name appears on the Shibuya Fog leaderboard and in co-op squads.
            </p>
          </div>

          <form onSubmit={handleCompleteGoogleSetup} className="mt-5 space-y-3.5">
            <div>
              <label
                className="block font-mono text-[11px] font-semibold tracking-[0.12em] text-[#a5f3fc]/85 uppercase"
                htmlFor="setup-op-name"
              >
                CALLSIGN (3–18 CHARACTERS)
              </label>
              <div className="relative mt-1.5">
                <UserRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8fa3c8]" />
                <input
                  id="setup-op-name"
                  type="text"
                  maxLength={18}
                  autoFocus
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  placeholder="e.g. NEON_01"
                  className="min-h-[44px] w-full border border-[rgba(103,232,249,0.24)] bg-[#0a1122] py-2.5 pr-3 pl-9 font-mono text-base font-semibold text-[#eef2ff] placeholder:text-[#8fa3c8]/50 outline-none focus:border-[#a5f3fc]/70 sm:text-sm"
                />
              </div>
              <p className="mt-1 font-mono text-[10px] text-[#8fa3c8]">
                Letters, numbers, spaces, hyphens, and underscores allowed.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 border border-[#ff2e88]/75 bg-[#ff2e88]/18 px-3 py-2 text-xs text-[#eef2ff]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5da2]" />
                <span>{error.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 border border-[#22d3ee] bg-[#155e75] py-3 font-display text-base tracking-[0.12em] text-[#ffffff] transition hover:bg-[#0e7490] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{busy ? 'RECORDING PROFILE...' : 'SAVE & ENTER SHIBUYA'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleCancelGoogleSetup}
              className="horror-btn-secondary flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 py-2 font-mono text-xs font-semibold tracking-wider uppercase"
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
    <div className="dz-horror-corridor fixed inset-0 z-50 flex items-center justify-center bg-[#05070f] safe-pad sm:p-4">
      <div className="horror-panel custom-scroll max-h-[94dvh] w-full max-w-md overflow-y-auto p-4 sm:p-7">
        <div className="border-b border-[rgba(103,232,249,0.18)] pb-4 text-center sm:pb-5">
          <div className="font-mono text-[10px] font-semibold tracking-[0.2em] text-[#a5f3fc]/70 uppercase">
            [ 渋谷 SHIBUYA · FOG LINE · 東京 ]
          </div>
          <h1 className="dz-hero-shadow mt-2 font-display text-3xl leading-none tracking-[0.06em] text-[#eef2ff] sm:text-4xl">
            SHIBUYA <span className="neon-pink">FOG</span>
          </h1>
          <div aria-hidden="true" className="mt-3 flex items-center justify-center gap-3 font-mono text-[10px] font-semibold tracking-[0.3em] uppercase">
            <span className="neon-pink">渋谷</span>
            <span className="h-px w-10 bg-[rgba(103,232,249,0.5)]" />
            <span className="text-[#8fa3c8]">Tokyo · Night · Rain</span>
            <span className="h-px w-10 bg-[rgba(255,93,162,0.5)]" />
            <span className="neon-cyan">東京</span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#eef2ff]/62">
            Sign in or create a profile to keep your waves, weapon mastery, camos, and ranking through the fog.
          </p>
        </div>

        {/* Mode Switch Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-px border border-[rgba(103,232,249,0.22)] bg-[rgba(103,232,249,0.2)] sm:mt-5">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 py-2.5 font-mono text-xs font-semibold tracking-[0.14em] uppercase transition ${
              mode === 'signin'
                ? 'bg-[#db2777] text-[#ffffff]'
                : 'bg-[#0b1224] text-[#eef2ff]/65 hover:bg-[#16213c] hover:text-[#eef2ff]'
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
            className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 py-2.5 font-mono text-xs font-semibold tracking-[0.14em] uppercase transition ${
              mode === 'register'
                ? 'bg-[#155e75] text-[#ffffff]'
                : 'bg-[#0b1224] text-[#eef2ff]/65 hover:bg-[#16213c] hover:text-[#eef2ff]'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>NEW PROFILE</span>
          </button>
        </div>

        <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-3 sm:mt-5 sm:space-y-3.5">
          <div>
            <label
              className="block font-mono text-[10px] font-semibold tracking-[0.16em] text-[#a5f3fc]/80 uppercase"
              htmlFor="op-name"
            >
              CALLSIGN
            </label>
            <div className="relative mt-1.5">
              <UserRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8fa3c8]" />
              <input
                id="op-name"
                type="text"
                autoComplete="username"
                maxLength={18}
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="Enter your callsign (3–18 chars)"
                className="min-h-[44px] w-full border border-[rgba(103,232,249,0.22)] bg-[#0a1122] py-2.5 pr-3 pl-9 font-mono text-base font-semibold text-[#eef2ff] placeholder:text-[#8fa3c8]/50 outline-none focus:border-[#a5f3fc]/65 sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label
              className="block font-mono text-[10px] font-semibold tracking-[0.16em] text-[#a5f3fc]/80 uppercase"
              htmlFor="op-password"
            >
              PASSWORD
            </label>
            <div className="relative mt-1.5">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8fa3c8]" />
              <input
                id="op-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Choose a password (6+ chars)' : 'Enter your password'}
                className="min-h-[44px] w-full border border-[rgba(103,232,249,0.22)] bg-[#0a1122] py-2.5 pr-11 pl-9 text-base text-[#eef2ff] placeholder:text-[#8fa3c8]/50 outline-none focus:border-[#a5f3fc]/65 sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center text-[#8fa3c8] hover:text-[#eef2ff]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label
                className="block font-mono text-[10px] font-semibold tracking-[0.16em] text-[#a5f3fc]/80 uppercase"
                htmlFor="op-confirm-password"
              >
                CONFIRM PASSWORD
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#67e8f9]" />
                <input
                  id="op-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="min-h-[44px] w-full border border-[rgba(103,232,249,0.22)] bg-[#0a1122] py-2.5 pr-3 pl-9 text-base text-[#eef2ff] placeholder:text-[#8fa3c8]/50 outline-none focus:border-[#67e8f9] sm:text-sm"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 border border-[#ff2e88]/75 bg-[#ff2e88]/18 px-3 py-2.5 text-xs text-[#eef2ff]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff5da2]" />
              <span>{error.message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className={`flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 py-3 font-display text-lg tracking-[0.1em] transition disabled:cursor-not-allowed disabled:opacity-60 ${
              mode === 'register'
                ? 'border border-[#22d3ee] bg-[#155e75] text-[#ffffff] shadow-[0_6px_20px_rgba(0,0,0,0.65)] hover:bg-[#0e7490]'
                : 'horror-btn-primary'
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

        <div className="my-4 flex items-center gap-3 sm:my-5">
          <div className="h-px flex-1 bg-[rgba(103,232,249,0.18)]" />
          <span className="font-mono text-[10px] font-semibold tracking-[0.22em] text-[#8fa3c8]">OR</span>
          <div className="h-px flex-1 bg-[rgba(103,232,249,0.18)]" />
        </div>

        <div className="space-y-2.5">
          {!standaloneMode && (
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="horror-btn-secondary flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 py-2.5 font-mono text-xs font-semibold tracking-[0.12em] uppercase disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 text-[#a5f3fc]" />
              <span>CONTINUE WITH GOOGLE</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onPlayAsGuest}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 border border-[rgba(103,232,249,0.18)] bg-transparent py-2.5 font-mono text-xs font-semibold tracking-[0.12em] text-[#eef2ff]/72 uppercase transition hover:border-[#a5f3fc]/50 hover:text-[#eef2ff] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5 text-[#ff5da2]" />
            <span>PLAY AS GUEST</span>
          </button>
        </div>

        <p className="mt-4 text-center font-mono text-[10px] leading-relaxed text-[#8fa3c8]">
          Guests can enter immediately, while accounts preserve waves, camos, mastery, and leaderboard rank.
        </p>
      </div>
    </div>
  );
};
