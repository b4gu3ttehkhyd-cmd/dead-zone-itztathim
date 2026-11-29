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
      <div className="dz-dot-grid fixed inset-0 z-50 flex items-center justify-center bg-[#140808]/95 p-4">
        <div className="w-full max-w-sm border border-[rgba(230,46,46,0.3)] bg-[#140808] p-7 text-center shadow-2xl">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[rgba(230,46,46,0.22)] border-t-[#e62e2e]" />
          <h1 className="dz-hero-shadow-sm mt-5 font-display text-2xl tracking-wider text-[#fdeaea]">
            DEAD ZONE 3D
          </h1>
          <p className="mt-2 font-mono text-[11px] tracking-[0.1em] text-[#fdeaea]/60 uppercase">
            Loading Operator Profile System...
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
      <div className="dz-dot-grid fixed inset-0 z-50 flex items-center justify-center bg-[#140808]/94 safe-pad backdrop-blur-xs sm:p-4">
        <div className="custom-scroll max-h-[94dvh] w-full max-w-md overflow-y-auto border border-[rgba(102,187,106,0.45)] bg-[#140808] p-5 shadow-2xl sm:p-6">
          <div className="border-b border-[rgba(230,46,46,0.22)] pb-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[#66bb6a]/50 bg-[#66bb6a]/12 text-[#66bb6a]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="mt-3 font-display text-2xl tracking-wider text-[#fdeaea]">
              CHOOSE OPERATOR NAME
            </h1>
            <p className="mt-1.5 text-xs text-[#fdeaea]/65">
              This callsign appears on the Global Leaderboard and in Co-op SWAT Squads.
            </p>
          </div>

          <form onSubmit={handleCompleteGoogleSetup} className="mt-5 space-y-3.5">
            <div>
              <label
                className="block font-mono text-[11px] font-bold tracking-[0.12em] text-[#fdeaea]/85 uppercase"
                htmlFor="setup-op-name"
              >
                OPERATOR NAME (3–18 CHARACTERS)
              </label>
              <div className="relative mt-1.5">
                <UserRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#e62e2e]/75" />
                <input
                  id="setup-op-name"
                  type="text"
                  maxLength={18}
                  autoFocus
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  placeholder="e.g. GHOST_01"
                  className="min-h-[44px] w-full border border-[rgba(230,46,46,0.3)] bg-[#1b0a0a] py-2.5 pr-3 pl-9 font-mono text-base font-bold text-[#fdeaea] placeholder:text-[#fdeaea]/35 outline-none focus:border-[#66bb6a] sm:text-sm"
                />
              </div>
              <p className="mt-1 font-mono text-[10px] text-[#fdeaea]/45">
                Letters, numbers, spaces, hyphens, and underscores allowed.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 border border-[#e62e2e]/60 bg-[#e62e2e]/15 px-3 py-2 text-xs text-[#fdeaea]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#e62e2e]" />
                <span>{error.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 border-2 border-[#66bb6a] bg-[#66bb6a] py-3 font-display text-base tracking-wider text-[#140808] transition hover:bg-transparent hover:text-[#66bb6a] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{busy ? 'CREATING PROFILE...' : 'SAVE & ENTER MAIN MENU'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleCancelGoogleSetup}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] py-2 font-mono text-xs font-bold tracking-wider text-[#fdeaea]/75 uppercase transition hover:border-[#e62e2e] hover:text-[#fdeaea]"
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
    <div className="dz-dot-grid fixed inset-0 z-50 flex items-center justify-center bg-[#140808]/92 safe-pad backdrop-blur-xs sm:p-4">
      <div className="custom-scroll max-h-[94dvh] w-full max-w-md overflow-y-auto border border-[rgba(230,46,46,0.34)] bg-[#140808] p-4 shadow-[0_24px_70px_rgba(0,0,0,0.85)] sm:p-7">
        <div className="border-b border-[rgba(230,46,46,0.22)] pb-4 text-center sm:pb-5">
          <div className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#e62e2e] uppercase">
            [ OPERATOR PROFILE ACCESS ]
          </div>
          <h1 className="dz-hero-shadow mt-2 font-display text-3xl leading-none tracking-normal text-[#fdeaea] sm:text-4xl">
            DEAD ZONE 3D
          </h1>
          <p className="mt-3 text-xs leading-relaxed text-[#fdeaea]/62">
            Create a profile with your Operator Name &amp; Password to automatically save progress, weapon mastery, camos, and rank on the leaderboard.
          </p>
        </div>

        {/* Mode Switch Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-px border border-[rgba(230,46,46,0.28)] bg-[rgba(230,46,46,0.28)] sm:mt-5">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 py-2.5 font-mono text-xs font-bold tracking-[0.12em] uppercase transition ${
              mode === 'signin'
                ? 'bg-[#e62e2e] text-[#140808]'
                : 'bg-[#140808] text-[#fdeaea]/65 hover:bg-[#1f0b0b] hover:text-[#fdeaea]'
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
            className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 py-2.5 font-mono text-xs font-bold tracking-[0.12em] uppercase transition ${
              mode === 'register'
                ? 'bg-[#66bb6a] text-[#140808]'
                : 'bg-[#140808] text-[#fdeaea]/65 hover:bg-[#1f0b0b] hover:text-[#fdeaea]'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>NEW PROFILE</span>
          </button>
        </div>

        <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-3 sm:mt-5 sm:space-y-3.5">
          <div>
            <label
              className="block font-mono text-[10px] font-bold tracking-[0.14em] text-[#fdeaea]/75 uppercase"
              htmlFor="op-name"
            >
              OPERATOR NAME
            </label>
            <div className="relative mt-1.5">
              <UserRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#e62e2e]/75" />
              <input
                id="op-name"
                type="text"
                autoComplete="username"
                maxLength={18}
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="Enter your callsign (3–18 chars)"
                className="min-h-[44px] w-full border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] py-2.5 pr-3 pl-9 font-mono text-base font-bold text-[#fdeaea] placeholder:text-[#fdeaea]/35 outline-none focus:border-[#e62e2e] sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label
              className="block font-mono text-[10px] font-bold tracking-[0.14em] text-[#fdeaea]/75 uppercase"
              htmlFor="op-password"
            >
              PASSWORD
            </label>
            <div className="relative mt-1.5">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#e62e2e]/75" />
              <input
                id="op-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Choose a password (6+ chars)' : 'Enter your password'}
                className="min-h-[44px] w-full border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] py-2.5 pr-11 pl-9 text-base text-[#fdeaea] placeholder:text-[#fdeaea]/35 outline-none focus:border-[#e62e2e] sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center text-[#fdeaea]/55 hover:text-[#fdeaea]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label
                className="block font-mono text-[10px] font-bold tracking-[0.14em] text-[#fdeaea]/75 uppercase"
                htmlFor="op-confirm-password"
              >
                CONFIRM PASSWORD
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#66bb6a]/80" />
                <input
                  id="op-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="min-h-[44px] w-full border border-[rgba(230,46,46,0.28)] bg-[#1b0a0a] py-2.5 pr-3 pl-9 text-base text-[#fdeaea] placeholder:text-[#fdeaea]/35 outline-none focus:border-[#66bb6a] sm:text-sm"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 border border-[#e62e2e]/65 bg-[#e62e2e]/15 px-3 py-2.5 text-xs text-[#fdeaea]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#e62e2e]" />
              <span>{error.message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className={`flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 border-2 py-3 font-display text-lg tracking-wider transition disabled:cursor-not-allowed disabled:opacity-60 ${
              mode === 'register'
                ? 'border-[#66bb6a] bg-[#66bb6a] text-[#140808] hover:bg-transparent hover:text-[#66bb6a]'
                : 'border-[#e62e2e] bg-[#e62e2e] text-[#140808] hover:bg-transparent hover:text-[#fdeaea]'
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
          <div className="h-px flex-1 bg-[rgba(230,46,46,0.22)]" />
          <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-[#fdeaea]/45">OR</span>
          <div className="h-px flex-1 bg-[rgba(230,46,46,0.22)]" />
        </div>

        <div className="space-y-2.5">
          {!standaloneMode && (
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 border border-[rgba(230,46,46,0.3)] bg-[#1b0a0a] py-2.5 font-mono text-xs font-bold tracking-[0.1em] text-[#fdeaea] uppercase transition hover:border-[#e62e2e] hover:bg-[#260e0e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 text-[#e62e2e]" />
              <span>CONTINUE WITH GOOGLE</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onPlayAsGuest}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 border border-[rgba(253,234,234,0.18)] bg-transparent py-2.5 font-mono text-xs font-bold tracking-[0.1em] text-[#fdeaea]/75 uppercase transition hover:border-[#e62e2e] hover:text-[#fdeaea] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5 text-[#e62e2e]" />
            <span>PLAY AS GUEST</span>
          </button>
        </div>

        <p className="mt-4 text-center font-mono text-[10px] leading-relaxed text-[#fdeaea]/45">
          Guests can jump straight in, while accounts save your waves, camos, mastery, and leaderboard rank.
        </p>
      </div>
    </div>
  );
};
