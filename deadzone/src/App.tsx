import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AnimatePresence } from 'motion/react';
import { AdminDevMenu } from './components/AdminDevMenu';
import { AdminJoinedMarquee } from './components/AdminJoinedMarquee';
import { DocsCoverOverlay } from './components/DocsCoverOverlay';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FullScreenGate } from './components/FullScreenGate';
import { HorrorAtmosphereOverlay } from './components/HorrorAtmosphereOverlay';
import { HudOverlay } from './components/HudOverlay';
import { Modals } from './components/Modals';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileAuthGate } from './components/ProfileAuthGate';
import { SaveFeedbackToast, SaveToastState } from './components/SaveFeedbackToast';
import { ActiveUpdateMismatch, UpdateMismatchAlert } from './components/UpdateMismatchAlert';
import { WelcomeSplash } from './components/WelcomeSplash';
import { auth, testConnection } from './firebase';
import {
  clampUiScaleSettings,
  CoopLeaderboardEntry,
  GAME_UPDATE_NUMBER,
  GAME_UPDATE_TITLE,
  GAME_VERSION_LABEL,
  GameVersionRecord,
  HudSnapshot,
  isAdminDeveloper,
  isPlayerTitleUnlocked,
  LeaderboardEntry,
  loadMobileHudLayout,
  loadUiScaleSettings,
  MAP_NAMES,
  MobileHudLayout,
  OnlinePlayerEntry,
  OnlinePlayerStatus,
  PersistentStats,
  PLAYER_TITLES,
  PlayerCamosData,
  PlayerProfileData,
  PlayerTitleId,
  sanitizePlayerTitles,
  SavedRunSnapshot,
  saveMobileHudLayout,
  saveUiScaleSettings,
  UiScaleSettings,
} from './game/config';
import {
  BoundedQueueEnqueueOptions,
  createBoundedAsyncQueue,
  raceWithTimeout,
} from './game/coopSaveUtils';
import { DeadZoneEngine } from './game/engine';
import {
  deleteGlobalChatMessage,
  sendGlobalChatMessage,
  subscribeGlobalChat,
} from './game/globalChatService';
import {
  MAX_GLOBAL_CHAT_HISTORY,
  mergeGlobalChatMessages,
  type GlobalChatMessage,
} from './game/globalChatUtils';
import {
  deleteSavedRunFromProfile,
  getLastSaveStorageMode,
  isCustomSessionActive,
  isPasswordAuthInFlight,
  loadUserProfile,
  OnlinePresencePayload,
  removeCoopLeaderboardEntry,
  removeOnlinePresence,
  removePlayerFromLeaderboardScore,
  signOutProfile,
  subscribeCoopLeaderboard,
  subscribeLeaderboard,
  subscribeOnlinePlayers,
  syncCoopLeaderboardEntry,
  syncProfileAndLeaderboard,
  upsertCoopLeaderboardList,
  upsertLeaderboardEntry,
  upsertOnlinePresence,
} from './game/profileService';
import {
  clearVersionMismatchHint,
  fetchServerVersion,
  publishCloudVersion,
  reloadToLatestUpdate,
  subscribeCloudVersion,
  subscribeVersionMismatchHints,
  VersionMismatchHint,
} from './game/versionService';
import { isEmbeddedIframe } from './utils/fullscreenTab';

function DeadZoneAppInner() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DeadZoneEngine | null>(null);
  const resumeAfterCustomRef = useRef(false);
  const profileRef = useRef<PlayerProfileData | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const pendingProgressRef = useRef<{ stats: PersistentStats; camos: PlayerCamosData } | null>(null);

  const embedded = useMemo(() => isEmbeddedIframe(), []);
  const [fullScreenGateDismissed, setFullScreenGateDismissed] = useState(false);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [docsCoverVisible, setDocsCoverVisible] = useState(false);
  const [mobileLayout, setMobileLayout] = useState<MobileHudLayout>(() => loadMobileHudLayout());
  const [uiScale, setUiScale] = useState<UiScaleSettings>(() => loadUiScaleSettings());
  const [customizingMobileHud, setCustomizingMobileHud] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PlayerProfileData | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);
  const [welcomeBanner, setWelcomeBanner] = useState<{
    username: string;
    isNew: boolean;
    equippedTitle?: PlayerTitleId | null;
    equippedTitles?: PlayerTitleId[];
  } | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [coopLeaderboard, setCoopLeaderboard] = useState<CoopLeaderboardEntry[]>([]);
  const [coopLeaderboardLoading, setCoopLeaderboardLoading] = useState(false);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerEntry[]>([]);
  const [globalChatMessages, setGlobalChatMessages] = useState<GlobalChatMessage[]>([]);
  const [adminJoinedBanner, setAdminJoinedBanner] = useState<{ key: number; name: string } | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveToast, setSaveToast] = useState<SaveToastState | null>(null);
  const saveToastTimerRef = useRef<number | null>(null);
  const saveSeqRef = useRef<number>(0);
  const lastManualSaveRef = useRef<{ includeSavedRun: boolean; contextLabel?: string } | null>(null);
  const deletedOnLossIdsRef = useRef<Set<string>>(new Set());
  const cloudQueueRef = useRef(createBoundedAsyncQueue(9500));
  const cloudSyncInFlightRef = useRef<boolean>(false);
  const fullSaveGenRef = useRef<number>(0);
  const guestSessionUid = useMemo(() => `guest_${Math.random().toString(36).slice(2, 10)}`, []);
  const lastPresenceKeyRef = useRef<string>('');
  const latestPresencePayloadRef = useRef<OnlinePresencePayload | null>(null);
  const knownCoopAdminIdsRef = useRef<Set<string>>(new Set());
  const pendingAdminBannerRef = useRef<{ name: string } | null>(null);
  const lastAdminJoinedAtRef = useRef<number>(0);

  // Wrong-Update Version Guard state (live server + Firestore cloud + Co-op handshake)
  const [serverVersion, setServerVersion] = useState<GameVersionRecord | null>(null);
  const [cloudVersion, setCloudVersion] = useState<GameVersionRecord | null>(null);
  const [cloudVersionLoaded, setCloudVersionLoaded] = useState(false);
  const [versionHint, setVersionHint] = useState<VersionMismatchHint | null>(null);
  const [previewWrongUpdate, setPreviewWrongUpdate] = useState(false);
  const [updateAlertDismissed, setUpdateAlertDismissed] = useState(false);
  const [checkingVersion, setCheckingVersion] = useState(false);
  const autoPublishedVersionRef = useRef(false);

  const clearSaveToastTimer = useCallback(() => {
    if (saveToastTimerRef.current !== null) {
      window.clearTimeout(saveToastTimerRef.current);
      saveToastTimerRef.current = null;
    }
  }, []);

  const scheduleSaveToastDismiss = useCallback(
    (toastId: number, durationMs: number) => {
      clearSaveToastTimer();
      saveToastTimerRef.current = window.setTimeout(() => {
        saveToastTimerRef.current = null;
        setSaveToast((curr) => (curr && curr.id === toastId ? null : curr));
      }, durationMs);
    },
    [clearSaveToastTimer]
  );

  const handleDismissSaveToast = useCallback(() => {
    clearSaveToastTimer();
    setSaveToast(null);
  }, [clearSaveToastTimer]);

  useEffect(() => {
    return () => {
      clearSaveToastTimer();
    };
  }, [clearSaveToastTimer]);

  const applyLoadedProfile = useCallback((loaded: PlayerProfileData, showWelcome = false, isNewAccount = false) => {
    const cleanTitles = sanitizePlayerTitles(loaded.equippedTitles, loaded.equippedTitle);
    const primaryTitle = cleanTitles[0] ?? null;
    const normalized: PlayerProfileData = {
      ...loaded,
      equippedTitle: primaryTitle,
      equippedTitles: cleanTitles,
    };
    profileRef.current = normalized;
    setProfile(normalized);
    setIsGuest(false);
    setNeedsProfileSetup(false);
    engineRef.current?.applyCloudProfile(
      normalized.uid,
      normalized.displayName,
      normalized.stats,
      normalized.camos,
      primaryTitle,
      cleanTitles
    );
    if (showWelcome) {
      setWelcomeBanner({
        username: normalized.displayName,
        isNew: isNewAccount,
        equippedTitle: primaryTitle,
        equippedTitles: cleanTitles,
      });
    }
  }, []);

  const enqueueCloudOp = useCallback(
    <T,>(op: () => Promise<T>, options?: BoundedQueueEnqueueOptions): Promise<T> =>
      cloudQueueRef.current.enqueue(op, options),
    []
  );

  const performCloudSync = useCallback(
    async (
      stats: PersistentStats,
      camos: PlayerCamosData,
      savedRunUpdate?: SavedRunSnapshot | null,
      toastMeta?: {
        showToast?: boolean;
        savingTitle?: string;
        savedTitle?: string;
        subtitle?: string;
        compact?: boolean;
        isAutoSave?: boolean;
        canRetry?: boolean;
      },
      syncOptions?: {
        equippedTitle?: PlayerTitleId | null;
        equippedTitles?: PlayerTitleId[];
        skipLeaderboardSync?: boolean;
      }
    ): Promise<boolean> => {
      const current = profileRef.current;
      if (!current) return false;
      const guardedSavedRun =
        savedRunUpdate && deletedOnLossIdsRef.current.has(savedRunUpdate.id) ? undefined : savedRunUpdate;
      const seq = ++saveSeqRef.current;
      const startedAt = Date.now();
      const skipLeaderboard = Boolean(syncOptions?.skipLeaderboardSync || guardedSavedRun?.mode === 'coop');
      setSaveStatus('saving');
      setSaveError(null);

      const isAutoSave = Boolean(toastMeta?.isAutoSave || toastMeta?.compact);

      if (toastMeta?.showToast) {
        clearSaveToastTimer();
        setSaveToast({
          id: seq,
          phase: 'saving',
          title: toastMeta.savingTitle || (isAutoSave ? 'Saving...' : 'SAVING MISSION...'),
          subtitle: toastMeta.subtitle || 'Syncing progress to Cloud & Local Vault...',
          compact: toastMeta.compact,
          isAutoSave,
        });
        // Watchdog: never allow a "saving" toast spinner to remain stuck on screen indefinitely
        saveToastTimerRef.current = window.setTimeout(() => {
          saveToastTimerRef.current = null;
          setSaveToast((curr) => (curr && curr.id === seq && curr.phase === 'saving' ? null : curr));
        }, 11_000);
      }

      cloudSyncInFlightRef.current = true;
      let outerTimeoutId: number | null = null;
      try {
        const updated = await Promise.race<PlayerProfileData>([
          syncProfileAndLeaderboard(current, stats, camos, guardedSavedRun, {
            ...syncOptions,
            skipLeaderboardSync: skipLeaderboard,
          }),
          new Promise<never>((_, reject) => {
            outerTimeoutId = window.setTimeout(() => {
              reject(new Error('Save request timed out. Please try again.'));
            }, 8000);
          }),
        ]);
        if (outerTimeoutId !== null) {
          window.clearTimeout(outerTimeoutId);
          outerTimeoutId = null;
        }

        profileRef.current = updated;
        setProfile(updated);
        engineRef.current?.syncCareerStats(updated.stats);
        if (!skipLeaderboard) {
          setLeaderboard((prev) => upsertLeaderboardEntry(prev, updated));
        }

        // Ensure manual saves show at least a brief visual transition so the player sees the confirmation animation
        if (toastMeta?.showToast && !toastMeta.compact && !isAutoSave) {
          const elapsed = Date.now() - startedAt;
          if (elapsed < 50) {
            await new Promise((r) => window.setTimeout(r, 50 - elapsed));
          }
        }

        if (seq === saveSeqRef.current) {
          setSaveStatus('saved');
          setSaveError(null);
          if (toastMeta?.showToast) {
            const storageMode = getLastSaveStorageMode();
            const isLocalFallback = storageMode === 'local-fallback';
            const durationMs = isLocalFallback ? 3500 : isAutoSave ? 2000 : 2800;
            const targetHint =
              storageMode === 'local-vault'
                ? 'Saved to Local Profile Vault'
                : isLocalFallback
                  ? 'Cloud unreachable — safely stored on this device'
                  : 'Synced to Cloud & Local Vault';
            const detailPrefix = toastMeta.subtitle ? `${toastMeta.subtitle} • ` : '';
            setSaveToast({
              id: seq,
              phase: isLocalFallback ? 'local' : 'saved',
              title: isLocalFallback
                ? (isAutoSave ? 'Saved Local' : 'SAVED LOCALLY')
                : toastMeta.savedTitle || (isAutoSave ? 'Saved' : 'MISSION SAVED'),
              subtitle: isLocalFallback ? targetHint : `${detailPrefix}${targetHint}`,
              compact: toastMeta.compact,
              isAutoSave,
              durationMs,
            });
            scheduleSaveToastDismiss(seq, durationMs);
          }
        } else if (toastMeta?.showToast) {
          setSaveToast((curr) => (curr && curr.id === seq && curr.phase === 'saving' ? null : curr));
        }
        return true;
      } catch (err) {
        if (outerTimeoutId !== null) {
          window.clearTimeout(outerTimeoutId);
          outerTimeoutId = null;
        }
        console.error('Failed to sync profile progress:', err);
        let msg = 'Could not reach cloud save service.';
        if (err instanceof Error && err.message) {
          try {
            const parsed = JSON.parse(err.message) as { error?: string; path?: string };
            if (parsed.error) {
              msg = parsed.path ? `${parsed.error} (${parsed.path})` : parsed.error;
            }
          } catch {
            msg = err.message;
          }
        }
        const trimmedMsg = msg.slice(0, 260);
        if (seq === saveSeqRef.current) {
          setSaveError(trimmedMsg);
          setSaveStatus('error');
          if (toastMeta?.showToast) {
            const isAutoSave = Boolean(toastMeta.isAutoSave || toastMeta.compact);
            const durationMs = isAutoSave ? 3200 : 5200;
            setSaveToast({
              id: seq,
              phase: 'error',
              title: isAutoSave ? 'Save Error' : 'SAVE FAILED',
              subtitle: trimmedMsg,
              compact: toastMeta.compact,
              isAutoSave,
              canRetry: toastMeta.canRetry,
              durationMs,
            });
            scheduleSaveToastDismiss(seq, durationMs);
          }
        } else if (toastMeta?.showToast) {
          setSaveToast((curr) => (curr && curr.id === seq && curr.phase === 'saving' ? null : curr));
        }
        return false;
      } finally {
        cloudSyncInFlightRef.current = false;
      }
    },
    [clearSaveToastTimer, scheduleSaveToastDismiss]
  );

  const flushCloudSync = useCallback(
    (
      stats: PersistentStats,
      camos: PlayerCamosData,
      savedRunUpdate?: SavedRunSnapshot | null,
      toastMeta?: {
        showToast?: boolean;
        savingTitle?: string;
        savedTitle?: string;
        subtitle?: string;
        compact?: boolean;
        isAutoSave?: boolean;
        canRetry?: boolean;
      },
      syncOptions?: {
        equippedTitle?: PlayerTitleId | null;
        equippedTitles?: PlayerTitleId[];
        skipLeaderboardSync?: boolean;
      },
      queueOptions?: BoundedQueueEnqueueOptions
    ): Promise<boolean> =>
      enqueueCloudOp(
        () => performCloudSync(stats, camos, savedRunUpdate, toastMeta, syncOptions),
        queueOptions
      ),
    [enqueueCloudOp, performCloudSync]
  );

  // Startup Firebase connectivity check
  useEffect(() => {
    void testConnection();
  }, []);

  // Initialize 3D engine
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const engine = new DeadZoneEngine(el, (snap) => setHud(snap));
    engine.setMobileSensitivity(loadMobileHudLayout().sensitivity);
    engine.setCloudCallbacks({
      onProfileChanged: (stats, camos) => {
        if (!profileRef.current) return;
        pendingProgressRef.current = { stats, camos };
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
        }
        const scheduleBgSync = (delayMs: number) => {
          syncTimerRef.current = window.setTimeout(() => {
            syncTimerRef.current = null;
            if (!profileRef.current) {
              pendingProgressRef.current = null;
              return;
            }
            if (cloudSyncInFlightRef.current) {
              if (pendingProgressRef.current) {
                scheduleBgSync(1000);
              }
              return;
            }
            const pending = pendingProgressRef.current;
            pendingProgressRef.current = null;
            if (pending) {
              const targetGen = fullSaveGenRef.current;
              const isCoopActive = engine.isCoopModeActive();
              void enqueueCloudOp(async () => {
                if (targetGen !== fullSaveGenRef.current) return true;
                return performCloudSync(pending.stats, pending.camos, undefined, undefined, {
                  skipLeaderboardSync: isCoopActive,
                });
              });
            }
          }, delayMs);
        };
        scheduleBgSync(1200);
      },
      onAutoSaveRun: (snapshot) => {
        if (!profileRef.current) return;
        if (deletedOnLossIdsRef.current.has(snapshot.id)) return;
        const targetGen = ++fullSaveGenRef.current;
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        pendingProgressRef.current = null;
        const exported = engine.exportProfileProgress();
        const sectorLabel = MAP_NAMES[snapshot.mapStage] ?? `Sector ${snapshot.mapStage}`;
        const isCoopSave = snapshot.mode === 'coop' || engine.isCoopModeActive();
        void enqueueCloudOp(async () => {
          // Skip stale auto-save if a newer auto-save, manual save, or run-end already superseded it
          if (targetGen !== fullSaveGenRef.current) return true;
          return performCloudSync(
            exported.stats,
            exported.camos,
            snapshot,
            {
              showToast: true,
              compact: true,
              isAutoSave: true,
              savingTitle: 'Saving...',
              savedTitle: snapshot.mode === 'coop' ? `Co-op W${snapshot.wave}` : `Wave ${snapshot.wave}`,
              subtitle: `${sectorLabel}`,
            },
            { skipLeaderboardSync: isCoopSave }
          );
        });
      },
      onRunEnded: (stats, camos, wasSolo, failedSaveId, hadSavedRun) => {
        const current = profileRef.current;
        if (!current) return;
        ++fullSaveGenRef.current;
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        pendingProgressRef.current = null;
        lastManualSaveRef.current = null;

        if (failedSaveId) {
          deletedOnLossIdsRef.current.add(failedSaveId);
        }

        const shouldDeleteSave =
          Boolean(failedSaveId) &&
          (Boolean(hadSavedRun) ||
            current.savedRuns.some((r) => r.id === failedSaveId) ||
            current.savedRun?.id === failedSaveId);

        if (shouldDeleteSave && failedSaveId) {
          const nextRuns = current.savedRuns.filter((r) => r.id !== failedSaveId);
          const optimistic: PlayerProfileData = {
            ...current,
            savedRuns: nextRuns,
            savedRun: nextRuns[0] ?? null,
          };
          profileRef.current = optimistic;
          setProfile(optimistic);
        }

        void enqueueCloudOp(async () => {
          if (shouldDeleteSave && failedSaveId && profileRef.current) {
            try {
              const afterDelete = await deleteSavedRunFromProfile(profileRef.current, failedSaveId);
              profileRef.current = afterDelete;
              setProfile(afterDelete);
            } catch (err) {
              console.warn('Failed deleting lost mission save:', err);
            }
          }
          await performCloudSync(stats, camos, undefined, undefined, {
            skipLeaderboardSync: !wasSolo,
          });
        });
      },
      onCoopLeaderboardSync: (entry) => {
        const currentProfile = profileRef.current;
        if (!currentProfile && !isCustomSessionActive() && !auth.currentUser) return;
        void syncCoopLeaderboardEntry(entry, currentProfile)
          .then((savedEntry) => {
            if (savedEntry) {
              setCoopLeaderboard((prev) => upsertCoopLeaderboardList(prev, savedEntry));
            }
          })
          .catch((err) => console.warn('Co-op leaderboard sync skipped:', err));
      },
    });
    engineRef.current = engine;

    if (profileRef.current) {
      const cleanTitles = sanitizePlayerTitles(profileRef.current.equippedTitles, profileRef.current.equippedTitle);
      engine.applyCloudProfile(
        profileRef.current.uid,
        profileRef.current.displayName,
        profileRef.current.stats,
        profileRef.current.camos,
        cleanTitles[0] ?? null,
        cleanTitles
      );
    }

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, [enqueueCloudOp, flushCloudSync, performCloudSync]);

  // Listen to Firebase Auth state (used for Google Sign-In & Firebase Email/Password)
  useEffect(() => {
    let active = true;
    const readyTimer = window.setTimeout(() => {
      if (active) setAuthReady(true);
    }, 1500);
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      window.clearTimeout(readyTimer);
      setAuthUser(user);
      if (!user) {
        if (!isCustomSessionActive()) {
          profileRef.current = null;
          setProfile(null);
          setNeedsProfileSetup(false);
          setSaveStatus('idle');
          engineRef.current?.resetProfileSession();
        }
        setAuthReady(true);
        return;
      }

      if (isPasswordAuthInFlight() || (profileRef.current && profileRef.current.uid === user.uid)) {
        setAuthReady(true);
        return;
      }

      try {
        const loaded = await loadUserProfile(user.uid);
        if (!active || isPasswordAuthInFlight() || (profileRef.current && profileRef.current.uid === user.uid)) return;
        if (loaded) {
          applyLoadedProfile(loaded, true, false);
        } else {
          profileRef.current = null;
          setProfile(null);
          setNeedsProfileSetup(true);
        }
      } catch (err) {
        console.error('Error loading user profile:', err);
        if (active && !isPasswordAuthInFlight() && !(profileRef.current && profileRef.current.uid === user.uid)) {
          profileRef.current = null;
          setProfile(null);
          setNeedsProfileSetup(true);
        }
      } finally {
        if (active) setAuthReady(true);
      }
    });

    return () => {
      active = false;
      window.clearTimeout(readyTimer);
      unsub();
    };
  }, [applyLoadedProfile]);

  const showFullScreenGate = embedded && !fullScreenGateDismissed;
  const showAuthGate = !showFullScreenGate && (!authReady || (!profile && !isGuest));

  // Live Global Leaderboard subscription (active once past Full-Screen & Login gates)
  useEffect(() => {
    if (showFullScreenGate || showAuthGate) {
      setLeaderboard([]);
      setLeaderboardLoading(false);
      return;
    }
    const preferNonFirestore = isGuest || isCustomSessionActive();
    if (!preferNonFirestore && !authUser && !auth.currentUser) {
      setLeaderboard([]);
      setLeaderboardLoading(false);
      return;
    }
    setLeaderboardLoading(true);
    const unsub = subscribeLeaderboard(
      (entries) => {
        const currentProfile = profileRef.current;
        setLeaderboard(currentProfile ? upsertLeaderboardEntry(entries, currentProfile) : entries);
        setLeaderboardLoading(false);
      },
      (err) => {
        console.error('Leaderboard listener error:', err);
        setLeaderboardLoading(false);
      },
      preferNonFirestore
    );
    return () => unsub();
  }, [showFullScreenGate, showAuthGate, authUser, profile?.uid, isGuest]);

  // Live Co-op Squad Leaderboard subscription
  useEffect(() => {
    if (showFullScreenGate || showAuthGate) {
      setCoopLeaderboard([]);
      setCoopLeaderboardLoading(false);
      return;
    }
    const preferNonFirestore = isGuest || isCustomSessionActive();
    if (!preferNonFirestore && !authUser && !auth.currentUser) {
      setCoopLeaderboard([]);
      setCoopLeaderboardLoading(false);
      return;
    }
    setCoopLeaderboardLoading(true);
    const unsub = subscribeCoopLeaderboard(
      (entries) => {
        setCoopLeaderboard(entries);
        setCoopLeaderboardLoading(false);
      },
      (err) => {
        console.error('Co-op leaderboard listener error:', err);
        setCoopLeaderboardLoading(false);
      },
      preferNonFirestore
    );
    return () => unsub();
  }, [showFullScreenGate, showAuthGate, authUser, profile?.uid, isGuest]);

  const activeOnlineUid = profile?.uid ?? (isGuest ? guestSessionUid : null);

  // Live Online Players & Co-op Squad Directory subscription
  useEffect(() => {
    if (showFullScreenGate || showAuthGate) {
      setOnlinePlayers([]);
      return;
    }
    const preferNonFirestore = isGuest || isCustomSessionActive();
    if (!preferNonFirestore && !authUser && !auth.currentUser) {
      setOnlinePlayers([]);
      return;
    }
    const unsub = subscribeOnlinePlayers(
      (players) => setOnlinePlayers(players),
      (err) => console.warn('Online roster listener error:', err),
      preferNonFirestore
    );
    return () => unsub();
  }, [showFullScreenGate, showAuthGate, authUser, profile?.uid, isGuest]);

  // Live Global Menu Chat subscription (active when past gates and viewing the Main Menu)
  const isMenuScreen = hud?.screen === 'menu';
  useEffect(() => {
    if (showFullScreenGate || showAuthGate || !isMenuScreen) {
      return;
    }
    const preferNonFirestore = isGuest || isCustomSessionActive();
    const unsub = subscribeGlobalChat(
      (messages) => setGlobalChatMessages(messages),
      (err) => console.warn('Global chat listener warning:', err.message),
      preferNonFirestore
    );
    return () => unsub();
  }, [showFullScreenGate, showAuthGate, isMenuScreen, authUser, profile?.uid, isGuest]);

  const handleSendGlobalChat = useCallback(async (text: string) => {
    const activeProfile = profileRef.current;
    if (!activeProfile) {
      throw new Error('Sign in with an Operator Account to chat.');
    }
    const created = await sendGlobalChatMessage(activeProfile, text);
    setGlobalChatMessages((prev) => mergeGlobalChatMessages([prev, [created]], MAX_GLOBAL_CHAT_HISTORY));
  }, []);

  const handleDeleteGlobalChat = useCallback(async (messageId: string) => {
    const actorUid = profileRef.current?.uid ?? '';
    setGlobalChatMessages((prev) => prev.filter((m) => m.id !== messageId));
    await deleteGlobalChatMessage(messageId, actorUid);
  }, []);

  // 1. Live Server Version check (startup, window focus, and every 60s)
  const runServerVersionCheck = useCallback(async () => {
    setCheckingVersion(true);
    try {
      const rec = await fetchServerVersion();
      if (rec) {
        setServerVersion(rec);
        if (rec.latestUpdate > GAME_UPDATE_NUMBER) {
          setUpdateAlertDismissed(false);
        }
      }
    } finally {
      setCheckingVersion(false);
    }
  }, []);

  useEffect(() => {
    void runServerVersionCheck();
    const intervalId = window.setInterval(() => {
      void runServerVersionCheck();
    }, 60_000);
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        void runServerVersionCheck();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [runServerVersionCheck]);

  // 2. Real-time Firestore Cloud Version Registry (/appMeta/version) — works on standalone HTML builds too
  useEffect(() => {
    if (!authUser && !auth.currentUser) {
      setCloudVersion(null);
      setCloudVersionLoaded(false);
      return;
    }
    const unsub = subscribeCloudVersion((rec) => {
      setCloudVersion(rec);
      setCloudVersionLoaded(true);
      if (rec && rec.latestUpdate > GAME_UPDATE_NUMBER) {
        setUpdateAlertDismissed(false);
      }
    });
    return () => unsub();
  }, [authUser, profile?.uid]);

  // 3. Auto-publish latest version when a verified Admin signs in on a newer build
  useEffect(() => {
    if (autoPublishedVersionRef.current) return;
    if (!cloudVersionLoaded) return;
    if (!authUser && !auth.currentUser) return;
    const isAdminAccount = Boolean(
      profile && isAdminDeveloper(profile.usernameKey || profile.displayName)
    );
    if (!isAdminAccount) return;
    if (cloudVersion && cloudVersion.latestUpdate >= GAME_UPDATE_NUMBER) {
      autoPublishedVersionRef.current = true;
      return;
    }
    autoPublishedVersionRef.current = true;
    void publishCloudVersion({
      latestUpdate: GAME_UPDATE_NUMBER,
      minSupportedUpdate: GAME_UPDATE_NUMBER,
      versionLabel: GAME_VERSION_LABEL,
      headline: GAME_UPDATE_TITLE,
      updatedBy: profile?.displayName ?? 'Admin',
    })
      .then((published) => setCloudVersion(published))
      .catch((err) => {
        autoPublishedVersionRef.current = false;
        console.warn('Auto-publish cloud version skipped:', err);
      });
  }, [cloudVersionLoaded, cloudVersion, authUser, profile]);

  // 4. Co-op P2P / WS version mismatch hints
  useEffect(() => {
    return subscribeVersionMismatchHints((hint) => {
      setVersionHint(hint);
      if (hint.requiredUpdate > GAME_UPDATE_NUMBER) {
        setUpdateAlertDismissed(false);
      }
    });
  }, []);

  const activeUpdateMismatch = useMemo<ActiveUpdateMismatch | null>(() => {
    if (previewWrongUpdate) {
      return {
        currentUpdate: GAME_UPDATE_NUMBER,
        requiredUpdate: GAME_UPDATE_NUMBER + 1,
        latestVersionLabel: `v.${GAME_UPDATE_NUMBER + 1}`,
        headline: `Update #${GAME_UPDATE_NUMBER + 1}: Preview Alert (Admin Test)`,
        source: 'admin_preview',
        downloadUrl: cloudVersion?.downloadUrl ?? null,
        isPreview: true,
      };
    }

    const candidates: ActiveUpdateMismatch[] = [];
    if (serverVersion && serverVersion.latestUpdate > GAME_UPDATE_NUMBER) {
      candidates.push({
        currentUpdate: GAME_UPDATE_NUMBER,
        requiredUpdate: serverVersion.latestUpdate,
        latestVersionLabel: serverVersion.versionLabel,
        headline: serverVersion.headline,
        source: 'server',
        downloadUrl: cloudVersion?.downloadUrl ?? serverVersion.downloadUrl ?? null,
      });
    }
    if (cloudVersion && cloudVersion.latestUpdate > GAME_UPDATE_NUMBER) {
      candidates.push({
        currentUpdate: GAME_UPDATE_NUMBER,
        requiredUpdate: cloudVersion.latestUpdate,
        latestVersionLabel: cloudVersion.versionLabel,
        headline: cloudVersion.headline,
        source: 'cloud',
        downloadUrl: cloudVersion.downloadUrl ?? null,
      });
    }
    if (versionHint && versionHint.requiredUpdate > GAME_UPDATE_NUMBER) {
      candidates.push({
        currentUpdate: GAME_UPDATE_NUMBER,
        requiredUpdate: versionHint.requiredUpdate,
        latestVersionLabel: versionHint.versionLabel,
        headline: versionHint.headline,
        source: versionHint.source,
        customMessage: versionHint.customMessage,
        downloadUrl: versionHint.downloadUrl ?? cloudVersion?.downloadUrl ?? null,
      });
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      if (b.requiredUpdate !== a.requiredUpdate) return b.requiredUpdate - a.requiredUpdate;
      return (b.customMessage ? 1 : 0) - (a.customMessage ? 1 : 0);
    });
    return candidates[0];
  }, [previewWrongUpdate, serverVersion, cloudVersion, versionHint]);

  const handlePublishCloudVersion = useCallback(
    async (targetUpdate: number, headline?: string): Promise<GameVersionRecord> => {
      const safeUpdate = Math.max(1, Math.min(100000, Math.floor(targetUpdate || GAME_UPDATE_NUMBER)));
      const published = await publishCloudVersion({
        latestUpdate: safeUpdate,
        minSupportedUpdate: safeUpdate,
        versionLabel: `v.${safeUpdate}`,
        headline: headline?.trim() || (safeUpdate === GAME_UPDATE_NUMBER ? GAME_UPDATE_TITLE : `Update #${safeUpdate}`),
        updatedBy: profileRef.current?.displayName ?? 'Admin',
      });
      setCloudVersion(published);
      if (safeUpdate <= GAME_UPDATE_NUMBER) {
        clearVersionMismatchHint();
        setVersionHint(null);
      }
      return published;
    },
    []
  );

  const handlePreviewWrongUpdate = useCallback(() => {
    setPreviewWrongUpdate(true);
    setUpdateAlertDismissed(false);
  }, []);

  const triggerAdminJoinedBanner = useCallback(
    (adminName: string) => {
      if (docsCoverVisible) return;
      // Never trigger or announce in the menu!
      if (hud?.screen === 'menu') return;
      if (welcomeBanner) {
        pendingAdminBannerRef.current = { name: adminName };
        return;
      }
      const now = Date.now();
      if (now - lastAdminJoinedAtRef.current < 3500) return;
      lastAdminJoinedAtRef.current = now;
      setAdminJoinedBanner({ key: now, name: adminName });
    },
    [docsCoverVisible, welcomeBanner, hud?.screen]
  );

  // Flush queued [ADMIN JOINED] banner once WelcomeSplash finishes (only if in co-op game, not menu)
  useEffect(() => {
    if (!welcomeBanner && !docsCoverVisible && pendingAdminBannerRef.current) {
      const pending = pendingAdminBannerRef.current;
      pendingAdminBannerRef.current = null;
      if (hud?.screen !== 'menu') {
        triggerAdminJoinedBanner(pending.name);
      }
    }
  }, [welcomeBanner, docsCoverVisible, hud?.screen, triggerAdminJoinedBanner]);

  // Auto-dismiss [ADMIN JOINED] marquee after its sweep completes
  useEffect(() => {
    if (!adminJoinedBanner) return;
    const timer = window.setTimeout(() => {
      setAdminJoinedBanner(null);
    }, 5600);
    return () => window.clearTimeout(timer);
  }, [adminJoinedBanner]);

  // Immediately dismiss marquee if player transitions back to the main menu
  useEffect(() => {
    if (hud?.screen === 'menu' && adminJoinedBanner) {
      setAdminJoinedBanner(null);
    }
  }, [hud?.screen, adminJoinedBanner]);

  // Detect admin joining a player's Co-op game (in active gameplay/match only, NEVER in the menu)
  const coopPlayers = hud?.coop.players;
  const coopRoomCode = hud?.coop.roomCode;
  const inCoopGame = Boolean(coopRoomCode && coopPlayers && hud?.screen !== 'menu');

  useEffect(() => {
    if (showFullScreenGate || showAuthGate || !inCoopGame || !coopRoomCode || !coopPlayers) {
      knownCoopAdminIdsRef.current.clear();
      return;
    }
    const activeCoopAdminKeys = new Set<string>();
    for (const p of coopPlayers) {
      if (!isAdminDeveloper(p.name)) continue;

      // Don't announce to admin if they are the host starting their own game
      if (p.id === hud?.coop.selfId && hud?.coop.isHost) {
        activeCoopAdminKeys.add(`${coopRoomCode}:${p.id}`);
        knownCoopAdminIdsRef.current.add(`${coopRoomCode}:${p.id}`);
        continue;
      }

      const key = `${coopRoomCode}:${p.id}`;
      activeCoopAdminKeys.add(key);
      if (!knownCoopAdminIdsRef.current.has(key)) {
        knownCoopAdminIdsRef.current.add(key);
        triggerAdminJoinedBanner(p.name);
      }
    }
    for (const key of knownCoopAdminIdsRef.current) {
      if (!activeCoopAdminKeys.has(key)) {
        knownCoopAdminIdsRef.current.delete(key);
      }
    }
  }, [
    inCoopGame,
    coopRoomCode,
    coopPlayers,
    hud?.coop.selfId,
    hud?.coop.isHost,
    showFullScreenGate,
    showAuthGate,
    triggerAdminJoinedBanner,
  ]);

  // Compute current operator's presence payload & publish on change + 20s heartbeat
  const presencePayload: OnlinePresencePayload | null = useMemo(() => {
    if (showFullScreenGate || showAuthGate || !activeOnlineUid) return null;
    const roomCode = hud?.coop.roomCode ? hud.coop.roomCode.trim().toUpperCase() : null;
    const inCoopGame = Boolean(roomCode && hud?.coop.inGame && hud.screen !== 'gameover');
    let status: OnlinePlayerStatus = 'menu';
    if (roomCode) {
      status = inCoopGame ? 'coop_playing' : 'coop_lobby';
    } else if (hud && hud.screen !== 'menu') {
      status = 'solo';
    }
    const rawName = profile?.displayName || hud?.coop.selfName || (isGuest ? 'GUEST' : 'OPERATOR');
    const cleanTitles = sanitizePlayerTitles(profile?.equippedTitles, profile?.equippedTitle);
    return {
      uid: activeOnlineUid,
      displayName: rawName,
      equippedTitle: cleanTitles[0] ?? null,
      equippedTitles: cleanTitles,
      status,
      wave: Math.max(1, Math.floor(hud?.wave ?? 1)),
      mapStage:
        hud?.mapStage === 7
          ? 7
          : hud?.mapStage === 6
            ? 6
            : hud?.mapStage === 5
              ? 5
              : hud?.mapStage === 4
                ? 4
                : hud?.mapStage === 3
                  ? 3
                  : hud?.mapStage === 2
                    ? 2
                    : 1,
      coopRoomCode: roomCode,
      coopPlayers: roomCode ? Math.max(1, Math.min(4, hud?.coop.players.length || 1)) : 0,
      coopMaxPlayers: 4,
      coopIsHost: roomCode ? Boolean(hud?.coop.isHost) : false,
    };
  }, [
    showFullScreenGate,
    showAuthGate,
    activeOnlineUid,
    profile?.displayName,
    profile?.equippedTitle,
    profile?.equippedTitles,
    isGuest,
    hud?.screen,
    hud?.wave,
    hud?.mapStage,
    hud?.coop.roomCode,
    hud?.coop.inGame,
    hud?.coop.players.length,
    hud?.coop.isHost,
    hud?.coop.selfName,
  ]);

  useEffect(() => {
    latestPresencePayloadRef.current = presencePayload;
    if (!presencePayload) {
      lastPresenceKeyRef.current = '';
      return;
    }
    const key = [
      presencePayload.uid,
      presencePayload.displayName,
      (presencePayload.equippedTitles ?? []).join(','),
      presencePayload.status,
      presencePayload.wave,
      presencePayload.mapStage,
      presencePayload.coopRoomCode ?? '',
      presencePayload.coopPlayers,
      presencePayload.coopIsHost ? '1' : '0',
    ].join('|');
    if (key !== lastPresenceKeyRef.current) {
      lastPresenceKeyRef.current = key;
      void upsertOnlinePresence(presencePayload).catch((err) =>
        console.warn('Online presence update skipped:', err)
      );
    }
  }, [presencePayload]);

  useEffect(() => {
    if (!activeOnlineUid || showFullScreenGate || showAuthGate) return;
    const sendHeartbeat = () => {
      const payload = latestPresencePayloadRef.current;
      if (payload) {
        void upsertOnlinePresence(payload).catch((err) =>
          console.warn('Online presence heartbeat skipped:', err)
        );
      }
    };
    const heartbeatId = window.setInterval(sendHeartbeat, 60_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };
    const handleOnline = () => {
      sendHeartbeat();
    };
    const handleOffline = () => {
      void removeOnlinePresence(activeOnlineUid, { unloading: true });
    };
    const handlePageHide = () => {
      void removeOnlinePresence(activeOnlineUid, { unloading: true });
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      window.clearInterval(heartbeatId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      void removeOnlinePresence(activeOnlineUid);
    };
  }, [activeOnlineUid, showFullScreenGate, showAuthGate]);

  useEffect(() => {
    engineRef.current?.setDocsCoverActive(docsCoverVisible);
  }, [docsCoverVisible]);

  useEffect(() => {
    engineRef.current?.setExternalGateActive(showFullScreenGate || showAuthGate);
  }, [showFullScreenGate, showAuthGate]);

  useEffect(() => {
    const state = docsCoverVisible
      ? 'docs'
      : showFullScreenGate
        ? 'gate'
        : showAuthGate
          ? 'auth'
          : (hud?.screen ?? 'loading');
    document.body.dataset.state = state;
  }, [docsCoverVisible, showFullScreenGate, showAuthGate, hud?.screen]);

  useEffect(() => {
    const rootPx = docsCoverVisible ? 16 : Number((16 * uiScale.overallScale).toFixed(2));
    document.documentElement.style.fontSize = `${rootPx}px`;
    return () => {
      document.documentElement.style.fontSize = '';
    };
  }, [uiScale.overallScale, docsCoverVisible]);

  useEffect(() => {
    engineRef.current?.setMobileSensitivity(mobileLayout.sensitivity);
  }, [mobileLayout.sensitivity]);

  useEffect(() => {
    engineRef.current?.setMobileCustomizerOpen(customizingMobileHud);
  }, [customizingMobileHud]);

  useEffect(() => {
    let lastOPress = 0;
    const handleDoubleO = (e: KeyboardEvent) => {
      if (showFullScreenGate || showAuthGate) return;
      if (e.code !== 'KeyO' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastOPress <= 450) {
        e.preventDefault();
        lastOPress = 0;
        setDocsCoverVisible((prev) => !prev);
      } else {
        lastOPress = now;
      }
    };
    window.addEventListener('keydown', handleDoubleO, true);
    return () => window.removeEventListener('keydown', handleDoubleO, true);
  }, [showFullScreenGate, showAuthGate]);

  const handleBindRadar = useCallback((canvas: HTMLCanvasElement | null) => {
    engineRef.current?.setRadarCanvas(canvas);
  }, []);

  const handleBindDmgLayer = useCallback((el: HTMLDivElement | null) => {
    engineRef.current?.setDamageLayer(el);
  }, []);

  const handleUpdateMobileLayout = useCallback((next: MobileHudLayout) => {
    setMobileLayout(next);
    saveMobileHudLayout(next);
  }, []);

  const handleUpdateUiScale = useCallback((next: UiScaleSettings) => {
    const clamped = clampUiScaleSettings(next);
    setUiScale(clamped);
    saveUiScaleSettings(clamped);
  }, []);

  const handleOpenCustomizer = useCallback(() => {
    const eng = engineRef.current;
    if (hud?.screen === 'playing' && eng) {
      resumeAfterCustomRef.current = true;
      eng.togglePause();
    } else {
      resumeAfterCustomRef.current = false;
    }
    setCustomizingMobileHud(true);
  }, [hud?.screen]);

  const handleCloseCustomizer = useCallback(() => {
    saveMobileHudLayout(mobileLayout);
    setCustomizingMobileHud(false);
    if (resumeAfterCustomRef.current) {
      resumeAfterCustomRef.current = false;
      engineRef.current?.resumeGame();
    }
  }, [mobileLayout]);

  const handleToggleDocsCover = useCallback(() => {
    setDocsCoverVisible((prev) => !prev);
  }, []);

  const handleSaveProgressNow = useCallback(
    async (includeSavedRun = true, contextLabel?: string): Promise<boolean> => {
      const eng = engineRef.current;
      if (!eng || !profileRef.current) return false;
      lastManualSaveRef.current = { includeSavedRun, contextLabel };
      ++fullSaveGenRef.current;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      pendingProgressRef.current = null;
      const exported = eng.exportProfileProgress();
      const savedRun = includeSavedRun ? eng.exportSavedRun() : null;
      if (includeSavedRun && !savedRun) {
        const errMsg = 'Only the match Host can save an active Co-op mission.';
        const seq = ++saveSeqRef.current;
        setSaveError(errMsg);
        setSaveStatus('error');
        setSaveToast({
          id: seq,
          phase: 'error',
          title: 'HOST REQUIRED TO SAVE',
          subtitle: errMsg,
          durationMs: 4200,
        });
        scheduleSaveToastDismiss(seq, 4200);
        return false;
      }
      const isCoopRun = savedRun?.mode === 'coop';
      const sectorName = savedRun ? MAP_NAMES[savedRun.mapStage] ?? `Sector ${savedRun.mapStage}` : null;
      const mateCount = isCoopRun ? savedRun?.coopPlayers?.length ?? 0 : 0;
      const subtitle = savedRun
        ? `Wave ${savedRun.wave}${sectorName ? ` • ${sectorName}` : ''}${
            mateCount > 0 ? ` • +${mateCount} squad mate${mateCount === 1 ? '' : 's'} saved` : ''
          }`
        : 'Operator career stats & camos';
      const savingTitle = contextLabel
        ? `${contextLabel}...`
        : isCoopRun
          ? 'SAVING CO-OP MISSION...'
          : includeSavedRun
            ? 'SAVING MISSION...'
            : 'SAVING PROFILE...';
      const savedTitle = isCoopRun
        ? 'CO-OP MISSION SAVED'
        : includeSavedRun
          ? 'MISSION SAVED'
          : 'PROFILE SAVED';
      const savePromise = flushCloudSync(
        exported.stats,
        exported.camos,
        savedRun ?? undefined,
        {
          showToast: true,
          savingTitle,
          savedTitle,
          subtitle,
          canRetry: true,
        },
        { skipLeaderboardSync: isCoopRun || eng.isCoopModeActive() },
        // Manual Save / Save & Leave gets priority: never sit behind a stalled background op
        { maxQueueWaitMs: 1800, opTimeoutMs: 8500 }
      );
      const sentinel = Symbol('save-timeout');
      const result = await raceWithTimeout<boolean | typeof sentinel>(savePromise, 9500, sentinel);
      if (result === sentinel) {
        const timeoutMsg = 'Save timed out while waiting on cloud sync. Local backup preserved — you can retry anytime.';
        const seq = ++saveSeqRef.current;
        setSaveError(timeoutMsg);
        setSaveStatus('error');
        setSaveToast({
          id: seq,
          phase: 'error',
          title: 'SAVE TIMED OUT',
          subtitle: timeoutMsg,
          canRetry: true,
          durationMs: 4200,
        });
        scheduleSaveToastDismiss(seq, 4200);
        return false;
      }
      return result;
    },
    [flushCloudSync, scheduleSaveToastDismiss]
  );

  const handleRetryLastSave = useCallback(() => {
    const last = lastManualSaveRef.current;
    if (!last) return;
    void handleSaveProgressNow(last.includeSavedRun, last.contextLabel);
  }, [handleSaveProgressNow]);

  const handleEquipTitles = useCallback(
    async (nextTitles: PlayerTitleId[]): Promise<boolean> => {
      const current = profileRef.current;
      if (!current) return false;
      const cleanTitles = sanitizePlayerTitles(nextTitles);
      const exported = engineRef.current?.exportProfileProgress();
      const effectiveStats: PersistentStats = exported
        ? {
            bestScore: Math.max(current.stats.bestScore, exported.stats.bestScore),
            bestWave: Math.max(current.stats.bestWave, exported.stats.bestWave),
            bestKills: Math.max(current.stats.bestKills, exported.stats.bestKills),
            totalKills: Math.max(current.stats.totalKills, exported.stats.totalKills),
            gamesPlayed: Math.max(current.stats.gamesPlayed, exported.stats.gamesPlayed),
            weaponKills: { ...current.stats.weaponKills, ...exported.stats.weaponKills },
            weaponHeadshots: { ...current.stats.weaponHeadshots, ...exported.stats.weaponHeadshots },
          }
        : current.stats;
      const effectiveCamos: PlayerCamosData = exported?.camos ?? current.camos;

      for (const id of cleanTitles) {
        if (!isPlayerTitleUnlocked(id, effectiveStats, effectiveCamos)) {
          return false;
        }
      }

      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      pendingProgressRef.current = null;

      const primaryTitle = cleanTitles[0] ?? null;
      const optimistic: PlayerProfileData = {
        ...current,
        stats: effectiveStats,
        camos: effectiveCamos,
        equippedTitle: primaryTitle,
        equippedTitles: cleanTitles,
      };
      profileRef.current = optimistic;
      setProfile(optimistic);
      engineRef.current?.setEquippedTitles(cleanTitles);
      setLeaderboard((prev) => upsertLeaderboardEntry(prev, optimistic));

      const equippedNames = cleanTitles.map((id) => PLAYER_TITLES[id].name);
      const joinedNames = equippedNames.join(' • ');
      return flushCloudSync(
        effectiveStats,
        effectiveCamos,
        undefined,
        {
          showToast: true,
          compact: true,
          savingTitle: cleanTitles.length > 0 ? 'UPDATING TITLES...' : 'CLEARING TITLES...',
          savedTitle:
            cleanTitles.length === 2
              ? `2 TITLES EQUIPPED`
              : cleanTitles.length === 1
                ? `TITLE EQUIPPED: ${equippedNames[0].toUpperCase()}`
                : 'TITLES CLEARED',
          subtitle:
            cleanTitles.length > 0
              ? `${current.displayName} • ${joinedNames}`
              : `No custom titles on ${current.displayName}`,
        },
        { equippedTitle: primaryTitle, equippedTitles: cleanTitles }
      );
    },
    [flushCloudSync]
  );

  const handleContinueSavedRun = useCallback((saved: SavedRunSnapshot) => {
    const eng = engineRef.current;
    if (!eng || !saved) return;
    if (saved.mode === 'coop') {
      const hostName = profileRef.current?.displayName || 'SWAT-1';
      eng.continueSavedCoopRun(saved, hostName);
    } else {
      eng.continueSavedRun(saved);
    }
  }, []);

  const handleDeleteSavedRun = useCallback(
    async (saveId: string): Promise<void> => {
      await enqueueCloudOp(async () => {
        const current = profileRef.current;
        if (!current) return;
        try {
          const updated = await deleteSavedRunFromProfile(current, saveId);
          profileRef.current = updated;
          setProfile(updated);
        } catch (err) {
          console.error('Failed deleting saved mission:', err);
        }
      });
    },
    [enqueueCloudOp]
  );

  const handleRemoveLeaderboardScore = useCallback(async (targetUid: string): Promise<void> => {
    const current = profileRef.current;
    const isSelf = Boolean(current && current.uid === targetUid);
    if (isSelf) {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      pendingProgressRef.current = null;
      engineRef.current?.resetLeaderboardBestStats();
    }
    const res = await removePlayerFromLeaderboardScore(targetUid, current);
    if (res.updatedSelfProfile) {
      profileRef.current = res.updatedSelfProfile;
      setProfile(res.updatedSelfProfile);
    } else if (isSelf && current) {
      const cleared: PlayerProfileData = {
        ...current,
        stats: {
          ...current.stats,
          bestScore: 0,
          bestWave: 1,
          bestKills: 0,
        },
      };
      profileRef.current = cleared;
      setProfile(cleared);
    }
    if (res.entries) {
      setLeaderboard(res.entries);
    } else {
      setLeaderboard((prev) => prev.filter((e) => e.uid !== targetUid));
    }
  }, []);

  const handleRemoveCoopLeaderboardEntry = useCallback(async (runId: string): Promise<void> => {
    const entries = await removeCoopLeaderboardEntry(runId, profileRef.current);
    if (entries) {
      setCoopLeaderboard(entries);
    } else {
      setCoopLeaderboard((prev) => prev.filter((e) => e.id !== runId));
    }
  }, []);

  const handleStartFreshSoloRun = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.startNewGame(false);
  }, []);

  const handleProfileReadyFromGate = useCallback(
    (loaded: PlayerProfileData, isNewAccount: boolean) => {
      applyLoadedProfile(loaded, true, isNewAccount);
    },
    [applyLoadedProfile]
  );

  const handlePlayAsGuest = useCallback(() => {
    profileRef.current = null;
    setProfile(null);
    setNeedsProfileSetup(false);
    setIsGuest(true);
    engineRef.current?.resetProfileSession();
    engineRef.current?.setCallsign('GUEST');
  }, []);

  const handleOpenAuthGateFromGuest = useCallback(() => {
    setIsGuest(false);
  }, []);

  const handleSignOut = useCallback(async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const eng = engineRef.current;
    if (eng && profileRef.current) {
      const exported = eng.exportProfileProgress();
      const savedRun = eng.exportSavedRun();
      await flushCloudSync(exported.stats, exported.camos, savedRun ?? undefined);
    }
    if (activeOnlineUid) {
      await removeOnlinePresence(activeOnlineUid);
    }
    await signOutProfile();
    profileRef.current = null;
    setProfile(null);
    setIsGuest(false);
    setNeedsProfileSetup(false);
    setWelcomeBanner(null);
    setLeaderboard([]);
    setCoopLeaderboard([]);
    setOnlinePlayers([]);
    setAdminJoinedBanner(null);
    knownCoopAdminIdsRef.current.clear();
    pendingAdminBannerRef.current = null;
    lastAdminJoinedAtRef.current = 0;
    setSaveStatus('idle');
    engineRef.current?.resetProfileSession();
  }, [flushCloudSync, activeOnlineUid]);

  const handleWelcomeDone = useCallback(() => {
    setWelcomeBanner(null);
  }, []);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#07090b]">
      <div ref={containerRef} className="h-full w-full" />

      {!docsCoverVisible && (
        <HorrorAtmosphereOverlay
          screen={showFullScreenGate ? 'gate' : showAuthGate ? 'auth' : (hud?.screen ?? 'menu')}
          hp={hud?.hp ?? 100}
          maxHp={hud?.maxHp ?? 100}
          nearestEnemyDist={hud?.nearestEnemyDist ?? Infinity}
          horrorFlicker={hud?.horrorFlicker ?? 1}
          localDowned={Boolean(hud?.localDowned)}
        />
      )}

      {/* STEP 1: Full-Screen Gate FIRST when embedded in an iframe */}
      {showFullScreenGate && (
        <FullScreenGate uiScale={uiScale} onDismiss={() => setFullScreenGateDismissed(true)} />
      )}

      {/* STEP 2: Login / Create Profile / Play as Guest Gate */}
      {showAuthGate && (
        <ProfileAuthGate
          authReady={authReady}
          authUser={authUser}
          needsProfileSetup={needsProfileSetup}
          onProfileReady={handleProfileReadyFromGate}
          onPlayAsGuest={handlePlayAsGuest}
        />
      )}

      {/* STEP 3: Main Game & HUD */}
      {hud && !showFullScreenGate && !showAuthGate && (
        <>
          <HudOverlay
            hud={hud}
            engine={engineRef.current}
            mobileLayout={mobileLayout}
            uiScale={uiScale}
            customizingMobileHud={customizingMobileHud}
            onUpdateMobileLayout={handleUpdateMobileLayout}
            onUpdateUiScale={handleUpdateUiScale}
            onOpenCustomizer={handleOpenCustomizer}
            onCloseCustomizer={handleCloseCustomizer}
            onBindRadar={handleBindRadar}
            onBindDmgLayer={handleBindDmgLayer}
            onEquipWeapon={(id) => engineRef.current?.equipWeapon(id)}
            onRushWave={() => engineRef.current?.triggerBatchRush()}
            onOpenShop={() => engineRef.current?.openShop()}
            onOpenInventory={() => engineRef.current?.openInventory()}
            onOpenNpc={() => engineRef.current?.openNpcMenu()}
            onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
            onToggleDocsCover={handleToggleDocsCover}
          />
          <Modals
            hud={hud}
            engine={engineRef.current}
            uiScale={uiScale}
            customizingMobileHud={customizingMobileHud}
            profile={profile}
            isGuest={isGuest}
            leaderboard={leaderboard}
            leaderboardLoading={leaderboardLoading}
            coopLeaderboard={coopLeaderboard}
            coopLeaderboardLoading={coopLeaderboardLoading}
            onlinePlayers={onlinePlayers}
            selfOnlineUid={activeOnlineUid}
            globalChatMessages={globalChatMessages}
            onSendGlobalChat={handleSendGlobalChat}
            onDeleteGlobalChat={handleDeleteGlobalChat}
            saveStatus={saveStatus}
            saveError={saveError}
            onUpdateUiScale={handleUpdateUiScale}
            onOpenCustomizer={handleOpenCustomizer}
            onToggleDocsCover={handleToggleDocsCover}
            onSaveProgressNow={handleSaveProgressNow}
            onContinueSavedRun={handleContinueSavedRun}
            onDeleteSavedRun={handleDeleteSavedRun}
            onStartFreshSoloRun={handleStartFreshSoloRun}
            onSignOut={handleSignOut}
            onOpenAuthGate={handleOpenAuthGateFromGuest}
            onRemoveLeaderboardScore={handleRemoveLeaderboardScore}
            onRemoveCoopLeaderboardEntry={handleRemoveCoopLeaderboardEntry}
            onEquipTitles={handleEquipTitles}
            cloudVersion={cloudVersion}
            onPublishCloudVersion={handlePublishCloudVersion}
            onPreviewWrongUpdate={handlePreviewWrongUpdate}
          />
          {engineRef.current && !customizingMobileHud && (
            <AdminDevMenu
              hud={hud}
              engine={engineRef.current}
              profileName={profile?.usernameKey || profile?.displayName}
              profileUid={profile?.uid ?? null}
              leaderboard={leaderboard}
              onRemoveLeaderboardScore={handleRemoveLeaderboardScore}
              cloudVersion={cloudVersion}
              onPublishCloudVersion={handlePublishCloudVersion}
              onPreviewWrongUpdate={handlePreviewWrongUpdate}
              menuScale={uiScale.menuScale}
            />
          )}
        </>
      )}

      {/* Welcome Animation played immediately after logging into an account */}
      <AnimatePresence>
        {welcomeBanner && !showFullScreenGate && !showAuthGate && (
          <WelcomeSplash
            key={welcomeBanner.username}
            username={welcomeBanner.username}
            isNewAccount={welcomeBanner.isNew}
            equippedTitle={welcomeBanner.equippedTitle}
            equippedTitles={welcomeBanner.equippedTitles}
            onComplete={handleWelcomeDone}
          />
        )}
      </AnimatePresence>

      {adminJoinedBanner &&
        !showFullScreenGate &&
        !showAuthGate &&
        !docsCoverVisible &&
        !welcomeBanner &&
        hud?.screen !== 'menu' && (
          <AdminJoinedMarquee
            noticeKey={adminJoinedBanner.key}
            adminName={adminJoinedBanner.name}
          />
        )}

      {!docsCoverVisible && (
        <UpdateMismatchAlert
          mismatch={activeUpdateMismatch}
          dismissed={updateAlertDismissed}
          checking={checkingVersion}
          onDismiss={() => setUpdateAlertDismissed(true)}
          onReopen={() => setUpdateAlertDismissed(false)}
          onReload={reloadToLatestUpdate}
          onRecheck={() => void runServerVersionCheck()}
          onExitPreview={() => {
            setPreviewWrongUpdate(false);
            setUpdateAlertDismissed(false);
          }}
        />
      )}

      {!docsCoverVisible && !showFullScreenGate && (
        <SaveFeedbackToast
          toast={saveToast}
          onDismiss={handleDismissSaveToast}
          onRetry={handleRetryLastSave}
        />
      )}

      {!docsCoverVisible && <OfflineIndicator />}

      <DocsCoverOverlay visible={docsCoverVisible} onClose={() => setDocsCoverVisible(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DeadZoneAppInner />
    </ErrorBoundary>
  );
}
