import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AnimatePresence } from 'motion/react';
import { AdminJoinedMarquee } from './components/AdminJoinedMarquee';
import { DocsCoverOverlay } from './components/DocsCoverOverlay';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FullScreenGate } from './components/FullScreenGate';
import { HudOverlay } from './components/HudOverlay';
import { Modals } from './components/Modals';
import { ProfileAuthGate } from './components/ProfileAuthGate';
import { WelcomeSplash } from './components/WelcomeSplash';
import { auth, testConnection } from './firebase';
import {
  clampUiScaleSettings,
  HudSnapshot,
  isAdminDeveloper,
  LeaderboardEntry,
  loadMobileHudLayout,
  loadUiScaleSettings,
  MobileHudLayout,
  OnlinePlayerEntry,
  OnlinePlayerStatus,
  PersistentStats,
  PlayerCamosData,
  PlayerProfileData,
  SavedRunSnapshot,
  saveMobileHudLayout,
  saveUiScaleSettings,
  UiScaleSettings,
} from './game/config';
import { DeadZoneEngine } from './game/engine';
import {
  deleteSavedRunFromProfile,
  isCustomSessionActive,
  isPasswordAuthInFlight,
  loadUserProfile,
  OnlinePresencePayload,
  removeOnlinePresence,
  removePlayerFromLeaderboardScore,
  signOutProfile,
  subscribeLeaderboard,
  subscribeOnlinePlayers,
  syncProfileAndLeaderboard,
  upsertLeaderboardEntry,
  upsertOnlinePresence,
} from './game/profileService';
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
  const [welcomeBanner, setWelcomeBanner] = useState<{ username: string; isNew: boolean } | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerEntry[]>([]);
  const [adminJoinedBanner, setAdminJoinedBanner] = useState<{ key: number; name: string } | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const guestSessionUid = useMemo(() => `guest_${Math.random().toString(36).slice(2, 10)}`, []);
  const lastPresenceKeyRef = useRef<string>('');
  const latestPresencePayloadRef = useRef<OnlinePresencePayload | null>(null);
  const knownCoopAdminIdsRef = useRef<Set<string>>(new Set());
  const pendingAdminBannerRef = useRef<{ name: string } | null>(null);
  const lastAdminJoinedAtRef = useRef<number>(0);

  const applyLoadedProfile = useCallback((loaded: PlayerProfileData, showWelcome = false, isNewAccount = false) => {
    profileRef.current = loaded;
    setProfile(loaded);
    setIsGuest(false);
    setNeedsProfileSetup(false);
    engineRef.current?.applyCloudProfile(loaded.uid, loaded.displayName, loaded.stats, loaded.camos);
    if (showWelcome) {
      setWelcomeBanner({ username: loaded.displayName, isNew: isNewAccount });
    }
  }, []);

  const flushCloudSync = useCallback(
    async (
      stats: PersistentStats,
      camos: PlayerCamosData,
      savedRunUpdate?: SavedRunSnapshot | null
    ): Promise<boolean> => {
      const current = profileRef.current;
      if (!current) return false;
      setSaveStatus('saving');
      setSaveError(null);
      try {
        const updated = await syncProfileAndLeaderboard(current, stats, camos, savedRunUpdate);
        profileRef.current = updated;
        setProfile(updated);
        engineRef.current?.syncCareerStats(updated.stats);
        setLeaderboard((prev) => upsertLeaderboardEntry(prev, updated));
        setSaveStatus('saved');
        setSaveError(null);
        return true;
      } catch (err) {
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
        setSaveError(msg.slice(0, 260));
        setSaveStatus('error');
        return false;
      }
    },
    []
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
        syncTimerRef.current = window.setTimeout(() => {
          syncTimerRef.current = null;
          const pending = pendingProgressRef.current;
          pendingProgressRef.current = null;
          if (pending) {
            void flushCloudSync(pending.stats, pending.camos);
          }
        }, 1200);
      },
      onAutoSaveRun: (snapshot) => {
        if (!profileRef.current) return;
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        pendingProgressRef.current = null;
        const exported = engine.exportProfileProgress();
        void flushCloudSync(exported.stats, exported.camos, snapshot);
      },
      onRunEnded: (stats, camos) => {
        if (!profileRef.current) return;
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        pendingProgressRef.current = null;
        void flushCloudSync(stats, camos);
      },
    });
    engineRef.current = engine;

    if (profileRef.current) {
      engine.applyCloudProfile(
        profileRef.current.uid,
        profileRef.current.displayName,
        profileRef.current.stats,
        profileRef.current.camos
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
  }, [flushCloudSync]);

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
    return {
      uid: activeOnlineUid,
      displayName: rawName,
      status,
      wave: Math.max(1, Math.floor(hud?.wave ?? 1)),
      mapStage: hud?.mapStage === 2 ? 2 : hud?.mapStage === 3 ? 3 : 1,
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
    const heartbeatId = window.setInterval(() => {
      const payload = latestPresencePayloadRef.current;
      if (payload) {
        void upsertOnlinePresence(payload).catch((err) =>
          console.warn('Online presence heartbeat skipped:', err)
        );
      }
    }, 20_000);

    const handlePageHide = () => {
      void removeOnlinePresence(activeOnlineUid);
    };
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      window.clearInterval(heartbeatId);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      void removeOnlinePresence(activeOnlineUid);
    };
  }, [activeOnlineUid, showFullScreenGate, showAuthGate]);

  useEffect(() => {
    engineRef.current?.setDocsCoverActive(docsCoverVisible);
  }, [docsCoverVisible]);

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
    async (includeSavedRun = true): Promise<boolean> => {
      const eng = engineRef.current;
      if (!eng || !profileRef.current) return false;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      pendingProgressRef.current = null;
      const exported = eng.exportProfileProgress();
      const savedRun = includeSavedRun ? eng.exportSavedRun() : null;
      return flushCloudSync(exported.stats, exported.camos, savedRun ?? undefined);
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

  const handleDeleteSavedRun = useCallback(async (saveId: string): Promise<void> => {
    const current = profileRef.current;
    if (!current) return;
    try {
      const updated = await deleteSavedRunFromProfile(current, saveId);
      profileRef.current = updated;
      setProfile(updated);
    } catch (err) {
      console.error('Failed deleting saved mission:', err);
    }
  }, []);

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
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <div ref={containerRef} className="h-full w-full" />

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
            onlinePlayers={onlinePlayers}
            selfOnlineUid={activeOnlineUid}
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
          />
        </>
      )}

      {/* Welcome Animation played immediately after logging into an account */}
      <AnimatePresence>
        {welcomeBanner && !showFullScreenGate && !showAuthGate && (
          <WelcomeSplash
            key={welcomeBanner.username}
            username={welcomeBanner.username}
            isNewAccount={welcomeBanner.isNew}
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
