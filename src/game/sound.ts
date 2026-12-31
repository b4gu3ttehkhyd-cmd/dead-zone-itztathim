import {
  AudioCategory,
  AudioVolumeSettings,
  DEFAULT_AUDIO_VOLUMES,
  MapStage,
  sanitizeAudioVolumes,
  WeaponId,
} from './config';
import { computeLowHpPanicMetrics, computeProximityStaticIntensity } from './horrorAtmosphere';
import {
  AudioVoicePriority,
  ExplosionAudioBudgetState,
  ShotAudioBudgetState,
  canScheduleSfxVoice,
  checkCooldownGate,
  clampSafeAudioParam,
  computeBluetoothSafeRampEnd,
  computeLookaheadTime,
  createExplosionAudioBudgetState,
  createShotAudioBudgetState,
  evaluateExplosionAudioPlan,
  evaluateShotAudioPlan,
  resetShotAudioBudgetState,
} from './audioSafety';

export type MusicTrack = 'menu' | 'combat' | 'deterrent' | 'boss';
type SubAudioCategory = Exclude<AudioCategory, 'master'>;

const AUDIO_VOLUMES_STORAGE_KEY = 'dz_audio_volumes_v1';
const MASTER_HEADROOM_SCALE = 0.78;
const MAX_ACTIVE_SFX_VOICES = 24;
const SHOT_LOOKAHEAD_SEC = 0.008;

interface SectorScoreProfile {
  /** Base contrabass root frequency in Hz (strictly dark low register 30-44 Hz) */
  rootHz: number;
  /** Combat step interval in ms */
  combatIntervalMs: number;
  /** Scale ratios (Locrian / Phrygian / Harmonic minor dark intervals) */
  bassRatios: readonly number[];
  celloRatios: readonly number[];
  brassIntervalRatio: number;
  waterphoneRate: number;
  drumHeaviness: number;
  /** Signature acoustic color for this map's realistic score */
  accentMode: 'brass' | 'anvil' | 'sulPont' | 'piano';
}

const SECTOR_SCORE_PROFILES: Record<MapStage, SectorScoreProfile> = {
  // Ward 04 — Haunted concrete corridor (D Locrian, cavernous brass & water drips)
  1: {
    rootHz: 36.71,
    combatIntervalMs: 318,
    bassRatios: [1, 1, 1.0595, 0.9439, 1, 1.4142, 1.0595, 0.8909],
    celloRatios: [2, 0, 2.1189, 0, 2.8284, 2, 0, 1.8877],
    brassIntervalRatio: 1.0595,
    waterphoneRate: 16,
    drumHeaviness: 1.02,
    accentMode: 'brass',
  },
  // Quarantine Depot — Heavy bunker dread (C# Phrygian, iron slams & taiko)
  2: {
    rootHz: 34.65,
    combatIntervalMs: 296,
    bassRatios: [1, 1.0595, 1, 0.8909, 1.1892, 1, 1.4142, 0.9439],
    celloRatios: [2, 2.1189, 0, 1.7818, 0, 2.3784, 2.1189, 0],
    brassIntervalRatio: 1.4142,
    waterphoneRate: 14,
    drumHeaviness: 1.16,
    accentMode: 'anvil',
  },
  // Foundry / Boiler — Industrial subterranean furnace (C Locrian, heavy foundry anvils)
  3: {
    rootHz: 32.7,
    combatIntervalMs: 282,
    bassRatios: [1, 1, 1.1892, 1.0595, 1, 1.4142, 1.3348, 0.9439],
    celloRatios: [2.3784, 0, 2.1189, 2, 0, 2.8284, 0, 1.8877],
    brassIntervalRatio: 1.4142,
    waterphoneRate: 12,
    drumHeaviness: 1.26,
    accentMode: 'anvil',
  },
  // Bio-Morgue — Cold unsettling surgical strings (Eb Locrian, sul-ponticello bow scrape)
  4: {
    rootHz: 38.89,
    combatIntervalMs: 326,
    bassRatios: [1, 0.9439, 1, 1.0595, 1.4142, 1.0595, 0.8909, 1],
    celloRatios: [2, 0, 2.8284, 0, 2.1189, 1.8877, 0, 2.3784],
    brassIntervalRatio: 1.0595,
    waterphoneRate: 10,
    drumHeaviness: 0.96,
    accentMode: 'sulPont',
  },
  // Cryo Hull — Hollow steel ship hull groans (B0 / B1, dark felt piano & hull creaks)
  5: {
    rootHz: 30.87,
    combatIntervalMs: 336,
    bassRatios: [1, 1, 1.3348, 1.0595, 1, 1.4142, 0.9439, 1.0595],
    celloRatios: [2.6697, 0, 2.1189, 0, 2, 2.8284, 0, 1.8877],
    brassIntervalRatio: 1.3348,
    waterphoneRate: 10,
    drumHeaviness: 1.08,
    accentMode: 'piano',
  },
  // Catacomb Spire — Subterranean requiem drums & dark cello (E Phrygian, cathedral piano & brass)
  6: {
    rootHz: 41.2,
    combatIntervalMs: 302,
    bassRatios: [1, 1.0595, 1.1892, 1.0595, 1, 0.8909, 1.4142, 1.0595],
    celloRatios: [2, 2.3784, 0, 2.1189, 2, 0, 2.8284, 1.7818],
    brassIntervalRatio: 1.4142,
    waterphoneRate: 14,
    drumHeaviness: 1.2,
    accentMode: 'piano',
  },
  // Dead Zone Megastructure — Massive cinematic dread scale (Eb Dread, massive brass & anvil)
  7: {
    rootHz: 38.89,
    combatIntervalMs: 286,
    bassRatios: [1, 1, 1.0595, 1.4142, 1, 1.1892, 1.0595, 0.8909],
    celloRatios: [2, 0, 2.1189, 2.8284, 0, 2.3784, 2.1189, 1.7818],
    brassIntervalRatio: 1.4142,
    waterphoneRate: 12,
    drumHeaviness: 1.3,
    accentMode: 'brass',
  },
};

export type DoorSoundMode = 'open' | 'close' | 'lock' | 'breach' | 'click';
export type ExplosionSoundKind = 'frag' | 'rpg' | 'barrel' | 'emp' | 'breach' | 'c4';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private categoryGains: Record<SubAudioCategory, GainNode | null> = {
    music: null,
    weapons: null,
    monsters: null,
    explosions: null,
    ambience: null,
    ui: null,
  };
  private sfxLimiter: DynamicsCompressorNode | null = null;
  private weaponsComp: DynamicsCompressorNode | null = null;
  private weaponsShaper: WaveShaperNode | null = null;
  private weaponsInputNode: GainNode | null = null;
  private explosionsShaper: WaveShaperNode | null = null;
  private explosionsInputNode: GainNode | null = null;
  private outputSafetyFilter: BiquadFilterNode | null = null;
  private outputSafetyLimiter: DynamicsCompressorNode | null = null;
  private musicMasterComp: DynamicsCompressorNode | null = null;
  private cachedConvolver: ConvolverNode | null = null;
  private cachedWetLp: BiquadFilterNode | null = null;
  private gunNoiseBuffer: AudioBuffer | null = null;
  private satCurve: Float32Array<ArrayBuffer> | null = null;
  private reverbImpulseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicBus: GainNode | null = null;
  private musicBedNodes: AudioScheduledSourceNode[] = [];
  private menuMusicStep = 0;
  private normalMusicStep = 0;
  private deterrentMusicStep = 0;
  private bossMusicStep = 0;
  private currentTrack: MusicTrack = 'combat';
  private currentMapStage: MapStage = 1;
  private musicActive = false;
  private hatBuffer: AudioBuffer | null = null;
  private staticNoiseNode: AudioBufferSourceNode | null = null;
  private staticGainNode: GainNode | null = null;
  private dreadOscNode: OscillatorNode | null = null;
  private dreadGainNode: GainNode | null = null;
  private heartbeatAccum = 0;
  private breathAccum = 0;
  private creakTimer = 7.5;
  private footstepLeft = true;
  private reloadToken = 0;
  private reloadTimers: number[] = [];
  private readonly shotAudioBudget: ShotAudioBudgetState = createShotAudioBudgetState();
  // RETROFLESHED real gun audio (CC0): lazy OGG samples, synth fallback.
  private readonly gunSamples = new Map<WeaponId, AudioBuffer>();
  private readonly gunSampleLoading = new Set<WeaponId>();
  private readonly explosionAudioBudget: ExplosionAudioBudgetState = createExplosionAudioBudgetState();
  private lastHitAudioTime = -Infinity;
  private lastFootstepAudioTime = -Infinity;
  private lastGrowlAudioTime = -Infinity;
  private lastScreamAudioTime = -Infinity;
  private lastResumeAttemptMs = 0;
  private lastObservedCtxTime = -1;
  private lastObservedWallMs = 0;
  private activeSfxVoices = 0;
  private activeSfxEndTimes: number[] = [];
  private lifecycleBound = false;
  private readonly handleLifecycleEvent = () => {
    if (this.ctx) {
      this.tryResumeContext(this.ctx, true);
    }
  };
  private volumes: AudioVolumeSettings = { ...DEFAULT_AUDIO_VOLUMES };
  public musicEnabled = true;
  public sfxEnabled = true;

  constructor() {
    this.loadSavedVolumes();
  }

  private loadSavedVolumes(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(AUDIO_VOLUMES_STORAGE_KEY);
      if (!raw) return;
      this.volumes = sanitizeAudioVolumes(JSON.parse(raw));
    } catch {
      this.volumes = { ...DEFAULT_AUDIO_VOLUMES };
    }
  }

  private saveVolumes(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(AUDIO_VOLUMES_STORAGE_KEY, JSON.stringify(this.volumes));
    } catch {
      // ignore storage quota errors
    }
  }

  public getAudioVolumes(): AudioVolumeSettings {
    return { ...this.volumes };
  }

  public setAudioVolume(category: AudioCategory, pct: number): AudioVolumeSettings {
    const clamped = Number.isFinite(pct) ? Math.max(0, Math.min(100, Math.round(pct))) : 100;
    this.volumes = { ...this.volumes, [category]: clamped };
    this.applyMixerGains();
    this.saveVolumes();
    return this.getAudioVolumes();
  }

  public setAudioVolumes(next: Partial<AudioVolumeSettings>): AudioVolumeSettings {
    this.volumes = sanitizeAudioVolumes({ ...this.volumes, ...next });
    this.applyMixerGains();
    this.saveVolumes();
    return this.getAudioVolumes();
  }

  public resetAudioVolumes(): AudioVolumeSettings {
    this.volumes = { ...DEFAULT_AUDIO_VOLUMES };
    this.applyMixerGains();
    this.saveVolumes();
    return this.getAudioVolumes();
  }

  private applyMixerGains(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.masterGain.context !== ctx) return;
    const now = ctx.currentTime;
    const setSmooth = (node: GainNode | null, pct: number, scale = 1) => {
      if (!node) return;
      const linear = Math.max(0, Math.min(1, pct / 100)) * scale;
      node.gain.setTargetAtTime(linear, now, 0.015);
    };
    setSmooth(this.masterGain, this.volumes.master, MASTER_HEADROOM_SCALE);
    setSmooth(this.categoryGains.music, this.volumes.music);
    setSmooth(this.categoryGains.weapons, this.volumes.weapons);
    setSmooth(this.categoryGains.monsters, this.volumes.monsters);
    setSmooth(this.categoryGains.explosions, this.volumes.explosions);
    setSmooth(this.categoryGains.ambience, this.volumes.ambience);
    setSmooth(this.categoryGains.ui, this.volumes.ui);
  }

  private tryResumeContext(ctx: AudioContext, force = false): void {
    const stateStr = ctx.state as string;
    const nowMs = Date.now();
    let clockStalled = false;
    const curTime = ctx.currentTime;
    if (stateStr === 'running' && Number.isFinite(curTime)) {
      if (this.lastObservedWallMs > 0 && curTime === this.lastObservedCtxTime && nowMs - this.lastObservedWallMs >= 450) {
        clockStalled = true;
      }
      if (curTime !== this.lastObservedCtxTime || this.lastObservedWallMs === 0) {
        this.lastObservedCtxTime = curTime;
        this.lastObservedWallMs = nowMs;
      }
    }
    if (!clockStalled && stateStr !== 'suspended' && stateStr !== 'interrupted') return;
    const minIntervalMs = force ? 80 : 250;
    if (nowMs - this.lastResumeAttemptMs < minIntervalMs) return;
    this.lastResumeAttemptMs = nowMs;
    if (clockStalled) {
      this.lastObservedWallMs = nowMs;
    }
    ctx.resume().catch(() => {});
  }

  private pruneExpiredSfxVoices(): void {
    if (this.activeSfxEndTimes.length === 0) {
      this.activeSfxVoices = 0;
      return;
    }
    const now = this.ctx?.currentTime;
    if (typeof now !== 'number' || !Number.isFinite(now)) return;
    let writeIdx = 0;
    for (let i = 0; i < this.activeSfxEndTimes.length; i++) {
      const end = this.activeSfxEndTimes[i];
      if (end > now && end - now <= 6) {
        this.activeSfxEndTimes[writeIdx++] = end;
      }
    }
    this.activeSfxEndTimes.length = writeIdx;
    this.activeSfxVoices = writeIdx;
  }

  private canAddSfxVoice(priority: AudioVoicePriority = 'normal'): boolean {
    this.pruneExpiredSfxVoices();
    return canScheduleSfxVoice(this.activeSfxVoices, MAX_ACTIVE_SFX_VOICES, priority);
  }

  private bindLifecycleListeners(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;
    try {
      window.addEventListener?.('focus', this.handleLifecycleEvent);
      if (typeof document !== 'undefined') {
        document.addEventListener?.('visibilitychange', this.handleLifecycleEvent);
      }
      if (typeof navigator !== 'undefined') {
        navigator.mediaDevices?.addEventListener?.('devicechange', this.handleLifecycleEvent);
      }
    } catch {
      // ignore in restricted environments
    }
  }

  private unbindLifecycleListeners(): void {
    if (!this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = false;
    try {
      window.removeEventListener?.('focus', this.handleLifecycleEvent);
      if (typeof document !== 'undefined') {
        document.removeEventListener?.('visibilitychange', this.handleLifecycleEvent);
      }
      if (typeof navigator !== 'undefined') {
        navigator.mediaDevices?.removeEventListener?.('devicechange', this.handleLifecycleEvent);
      }
    } catch {
      // ignore
    }
  }

  private attachVoiceCleanup(
    src: AudioScheduledSourceNode,
    nodes: AudioNode[],
    countVoice = true,
    endTimeSec?: number
  ): void {
    const trackedEnd =
      countVoice
        ? (typeof endTimeSec === 'number' && Number.isFinite(endTimeSec)
            ? endTimeSec
            : (this.ctx ? this.ctx.currentTime + 0.25 : 0.25))
        : -1;
    if (countVoice) {
      this.activeSfxEndTimes.push(trackedEnd);
      this.activeSfxVoices = this.activeSfxEndTimes.length;
    }
    let cleaned = false;
    (src as AudioScheduledSourceNode & { onended?: (() => void) | null }).onended = () => {
      if (cleaned) return;
      cleaned = true;
      if (countVoice) {
        const idx = this.activeSfxEndTimes.indexOf(trackedEnd);
        if (idx >= 0) {
          this.activeSfxEndTimes.splice(idx, 1);
        }
        this.activeSfxVoices = this.activeSfxEndTimes.length;
      }
      for (let i = 0; i < nodes.length; i++) {
        try {
          nodes[i].disconnect();
        } catch {
          // ignore already-disconnected nodes
        }
      }
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        try {
          // Use 'playback' buffer sizing so Bluetooth A2DP/headsets do not starve on tiny render quanta
          this.ctx = new AC({ latencyHint: 'playback' });
        } catch {
          this.ctx = new AC();
        }
        const created = this.ctx as AudioContext & {
          addEventListener?: (type: string, listener: () => void) => void;
        };
        if (created && typeof created.addEventListener === 'function') {
          created.addEventListener('statechange', () => {
            if (this.ctx === created) {
              this.tryResumeContext(created, true);
            }
          });
        }
      }
      this.bindLifecycleListeners();
    }
    if (this.ctx) {
      this.tryResumeContext(this.ctx);
    }
    return this.ctx;
  }

  private ensureMixerGraph(): AudioContext | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (this.masterGain && this.masterGain.context === ctx) return ctx;

    const now = ctx.currentTime;

    // Bluetooth-safe master protection chain: SBC/AAC/HFP safe ceiling (<11.8kHz) + -5.5dB peak limiter
    const safetyLp = ctx.createBiquadFilter();
    safetyLp.type = 'lowpass';
    safetyLp.frequency.setValueAtTime(11800, now);
    safetyLp.Q.setValueAtTime(0.707, now);

    const safetyLimiter = ctx.createDynamicsCompressor();
    safetyLimiter.threshold.setValueAtTime(-5.5, now);
    safetyLimiter.knee.setValueAtTime(6, now);
    safetyLimiter.ratio.setValueAtTime(18, now);
    safetyLimiter.attack.setValueAtTime(0.0015, now);
    safetyLimiter.release.setValueAtTime(0.12, now);

    safetyLp.connect(safetyLimiter);
    safetyLimiter.connect(ctx.destination);
    this.outputSafetyFilter = safetyLp;
    this.outputSafetyLimiter = safetyLimiter;

    const master = ctx.createGain();
    master.gain.setValueAtTime((this.volumes.master / 100) * MASTER_HEADROOM_SCALE, now);
    master.connect(safetyLp);
    this.masterGain = master;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-14, now);
    comp.knee.setValueAtTime(12, now);
    comp.ratio.setValueAtTime(10, now);
    comp.attack.setValueAtTime(0.002, now);
    comp.release.setValueAtTime(0.12, now);
    comp.connect(master);
    this.sfxLimiter = comp;

    const musicBusGain = ctx.createGain();
    musicBusGain.gain.setValueAtTime(this.volumes.music / 100, now);
    musicBusGain.connect(master);
    this.categoryGains.music = musicBusGain;

    const musicComp = ctx.createDynamicsCompressor();
    musicComp.threshold.setValueAtTime(-16, now);
    musicComp.knee.setValueAtTime(14, now);
    musicComp.ratio.setValueAtTime(4.5, now);
    musicComp.attack.setValueAtTime(0.012, now);
    musicComp.release.setValueAtTime(0.22, now);
    musicComp.connect(musicBusGain);
    this.musicMasterComp = musicComp;

    const sfxCats: Exclude<SubAudioCategory, 'music'>[] = ['weapons', 'monsters', 'explosions', 'ambience', 'ui'];
    for (let i = 0; i < sfxCats.length; i++) {
      const cat = sfxCats[i];
      const g = ctx.createGain();
      g.gain.setValueAtTime(this.volumes[cat] / 100, now);
      g.connect(comp);
      this.categoryGains[cat] = g;
    }

    // Persistent pre-shaper compressor & headroom staging prevents rapid-fire intermodulation & square-wave clipping
    const weaponsShaper = ctx.createWaveShaper();
    weaponsShaper.curve = this.getSaturationCurve();
    try {
      weaponsShaper.oversample = '2x';
    } catch {
      // ignore if mock/runtime disallows oversample setter
    }
    const weaponsComp = ctx.createDynamicsCompressor();
    weaponsComp.threshold.setValueAtTime(-14, now);
    weaponsComp.knee.setValueAtTime(10, now);
    weaponsComp.ratio.setValueAtTime(6, now);
    weaponsComp.attack.setValueAtTime(0.002, now);
    weaponsComp.release.setValueAtTime(0.075, now);

    const weaponsPreGain = ctx.createGain();
    weaponsPreGain.gain.setValueAtTime(0.48, now);
    weaponsPreGain.connect(weaponsComp).connect(weaponsShaper);
    if (this.categoryGains.weapons) weaponsShaper.connect(this.categoryGains.weapons);
    this.weaponsComp = weaponsComp;
    this.weaponsShaper = weaponsShaper;
    this.weaponsInputNode = weaponsPreGain;

    const explosionsShaper = ctx.createWaveShaper();
    explosionsShaper.curve = this.getSaturationCurve();
    try {
      explosionsShaper.oversample = '2x';
    } catch {
      // ignore
    }
    const explosionsPreGain = ctx.createGain();
    explosionsPreGain.gain.setValueAtTime(0.54, now);
    explosionsPreGain.connect(explosionsShaper);
    if (this.categoryGains.explosions) explosionsShaper.connect(this.categoryGains.explosions);
    this.explosionsShaper = explosionsShaper;
    this.explosionsInputNode = explosionsPreGain;

    this.cachedConvolver = null;
    this.cachedWetLp = null;
    this.activeSfxVoices = 0;
    this.lastObservedCtxTime = now;
    this.lastObservedWallMs = Date.now();
    resetShotAudioBudgetState(this.shotAudioBudget);
    return ctx;
  }

  private getCategoryOutput(category: SubAudioCategory): AudioNode | null {
    const ctx = this.ensureMixerGraph();
    if (!ctx) return null;
    return this.categoryGains[category] ?? this.masterGain;
  }

  private getCachedMusicConvolver(): ConvolverNode | null {
    const ctx = this.ensureMixerGraph();
    if (!ctx || !this.musicMasterComp) return null;
    if (this.cachedConvolver && this.cachedConvolver.context === ctx) {
      return this.cachedConvolver;
    }
    const impulse = this.getDarkHallImpulse();
    if (!impulse) return null;
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    const wetDarkLp = ctx.createBiquadFilter();
    wetDarkLp.type = 'lowpass';
    wetDarkLp.frequency.setValueAtTime(920, ctx.currentTime);
    convolver.connect(wetDarkLp).connect(this.musicMasterComp);
    this.cachedConvolver = convolver;
    this.cachedWetLp = wetDarkLp;
    return convolver;
  }

  /** Route a voice through a stereo panner (falls back cleanly to pass-through if unsupported) */
  private connectStereo(
    src: AudioNode,
    dryOut: AudioNode,
    wetOut: AudioNode | null,
    pan: number,
    now: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const clampedPan = Math.max(-0.85, Math.min(0.85, pan));
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(clampedPan) > 0.01) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clampedPan, now);
      src.connect(panner);
      panner.connect(dryOut);
      if (wetOut) panner.connect(wetOut);
    } else {
      src.connect(dryOut);
      if (wetOut) src.connect(wetOut);
    }
  }

  public init(): void {
    const ctx = this.ensureMixerGraph();
    if (this.musicActive && this.musicEnabled && this.musicTimer === null && ctx) {
      this.startMusic(this.currentTrack, this.currentMapStage);
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopAmbientMusic(true);
    } else if (this.musicActive) {
      this.startMusic(this.currentTrack, this.currentMapStage);
    }
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (!enabled) {
      this.cancelReload();
      this.silenceHorrorAmbience();
    }
  }

  private getSfxOutput(category: Exclude<SubAudioCategory, 'music'> = 'weapons'): AudioNode | null {
    return this.getCategoryOutput(category);
  }

  private getGunNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.gunNoiseBuffer && this.gunNoiseBuffer.sampleRate === this.ctx.sampleRate) {
      return this.gunNoiseBuffer;
    }
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * 1.5));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.gunNoiseBuffer = buf;
    return buf;
  }

  private getSaturationCurve(): Float32Array<ArrayBuffer> {
    if (!this.satCurve) {
      const n = 1024;
      const curve = new Float32Array(new ArrayBuffer(n * 4));
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        // Soft saturation without hard square-wave rails prevents rapid-fire Bluetooth aliasing/jitter
        curve[i] = Math.tanh(x * 1.25) * 0.88;
      }
      this.satCurve = curve;
    }
    return this.satCurve;
  }

  private getHatBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.hatBuffer && this.hatBuffer.sampleRate === this.ctx.sampleRate) return this.hatBuffer;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.065));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.34));
    }
    this.hatBuffer = buf;
    return buf;
  }

  /** Generate a realistic 1.35s stereo dark concrete catacomb / subterranean hall impulse response */
  private getDarkHallImpulse(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.reverbImpulseBuffer && this.reverbImpulseBuffer.sampleRate === this.ctx.sampleRate) {
      return this.reverbImpulseBuffer;
    }
    const sr = this.ctx.sampleRate;
    const dur = 1.35;
    const len = Math.floor(sr * dur);
    const buf = this.ctx.createBuffer(2, len, sr);
    const earlyTaps = [0.015, 0.029, 0.047, 0.073, 0.109, 0.158, 0.214];
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      let lp2 = 0;
      const alpha = 0.15; // concrete high-frequency absorption
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.pow(1 - i / len, 2.3) * Math.exp(-t * 1.38);
        const white = Math.random() * 2 - 1;
        lp += alpha * (white - lp);
        lp2 += 0.28 * (lp - lp2);
        data[i] = lp2 * env * 0.78;
      }
      // Decorrelated early concrete corridor reflections
      for (let k = 0; k < earlyTaps.length; k++) {
        const tapSec = earlyTaps[k] + (ch === 1 ? 0.0052 * (k + 1) : 0);
        const idx = Math.floor(tapSec * sr);
        if (idx >= 0 && idx < len - 18) {
          const amp = (0.44 / (k + 1)) * (k % 2 === 0 ? 1 : -1);
          for (let j = 0; j < 14; j++) {
            data[idx + j] += amp * Math.exp(-j * 0.32);
          }
        }
      }
    }
    this.reverbImpulseBuffer = buf;
    return buf;
  }

  /**
   * Realistic 3-player bowed contrabass / cello section with wooden soundbox formants,
   * horsehair bow-rosin friction, optional eerie sul-ponticello bridge-bowing, and stereo seating.
   */
  private playRealisticBowedString(
    dryOut: AudioNode,
    wetOut: AudioNode,
    now: number,
    freq: number,
    dur: number,
    vol: number,
    bowBite = 0.38,
    bendRatio = 0.968,
    pan = 0,
    sulPonticello = false
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const voiceSum = ctx.createGain();
    voiceSum.gain.setValueAtTime(1, now);

    // 3-player acoustic section micro-detune (-8c, 0c, +9c) for genuine bowed ensemble richness
    const detunes = [-0.0046, 0, 0.0052];
    const oscs: OscillatorNode[] = [];

    // Organic delayed left-hand vibrato
    const vibLfo = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vibLfo.type = 'sine';
    vibLfo.frequency.setValueAtTime(4.2 + Math.random() * 0.85, now);
    vibGain.gain.setValueAtTime(0.01, now);
    vibGain.gain.linearRampToValueAtTime(freq * (sulPonticello ? 0.016 : 0.011), now + Math.min(0.55, dur * 0.42));
    vibLfo.connect(vibGain);

    for (let i = 0; i < detunes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const f0 = freq * (1 + detunes[i]);
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f0 * bendRatio), now + dur);
      vibGain.connect(osc.frequency);
      const og = ctx.createGain();
      og.gain.setValueAtTime(i === 1 ? 0.44 : 0.31, now);
      osc.connect(og).connect(voiceSum);
      oscs.push(osc);
    }

    // Wooden cello/contrabass body resonance (air-cavity peak ~118Hz + top-plate peak ~248Hz)
    const warmLp = ctx.createBiquadFilter();
    warmLp.type = 'lowpass';
    const cutStart = sulPonticello ? Math.min(680, freq * 4.8) : Math.min(460, freq * (2.6 + bowBite * 1.45));
    warmLp.frequency.setValueAtTime(cutStart, now);
    warmLp.frequency.exponentialRampToValueAtTime(Math.max(95, freq * (sulPonticello ? 2.4 : 1.65)), now + dur);
    warmLp.Q.setValueAtTime(sulPonticello ? 2.6 : 1.15, now);

    const body1 = ctx.createBiquadFilter();
    body1.type = 'peaking';
    body1.frequency.setValueAtTime(118, now);
    body1.Q.setValueAtTime(2.3, now);
    body1.gain.setValueAtTime(5.8, now);

    const body2 = ctx.createBiquadFilter();
    body2.type = 'peaking';
    body2.frequency.setValueAtTime(sulPonticello ? 420 : 248, now);
    body2.Q.setValueAtTime(sulPonticello ? 3.8 : 2.5, now);
    body2.gain.setValueAtTime(sulPonticello ? 5.0 : 3.4, now);

    const env = ctx.createGain();
    const atk = Math.min(0.42, Math.max(0.065, dur * 0.25));
    env.gain.setValueAtTime(0.0008, now);
    env.gain.linearRampToValueAtTime(vol, now + atk);
    env.gain.setValueAtTime(vol * 0.88, now + dur * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    voiceSum.connect(warmLp).connect(body1).connect(body2).connect(env);
    this.connectStereo(env, dryOut, wetOut, pan, now);

    // Realistic horsehair bow-rosin bite & scraping texture
    const nBuf = this.getGunNoiseBuffer();
    if (nBuf && bowBite > 0.05) {
      const bowSrc = ctx.createBufferSource();
      bowSrc.buffer = nBuf;
      const bowFilt = ctx.createBiquadFilter();
      bowFilt.type = 'bandpass';
      bowFilt.frequency.setValueAtTime(
        Math.min(sulPonticello ? 740 : 560, Math.max(210, freq * (sulPonticello ? 4.4 : 3.1))),
        now
      );
      bowFilt.Q.setValueAtTime(sulPonticello ? 4.8 : 3.4, now);
      const bowGain = ctx.createGain();
      bowGain.gain.setValueAtTime(0.0005, now);
      bowGain.gain.linearRampToValueAtTime(vol * (sulPonticello ? 0.24 : 0.16) * bowBite, now + atk * 0.65);
      bowGain.gain.exponentialRampToValueAtTime(0.0005, now + Math.min(dur, atk * 2.5));
      bowSrc.connect(bowFilt).connect(bowGain);
      this.connectStereo(bowGain, wetOut, null, pan, now);
      this.attachVoiceCleanup(bowSrc, [bowFilt, bowGain], false);
      bowSrc.start(now, Math.random() * 0.5, Math.min(1.4, dur));
    }

    this.attachVoiceCleanup(vibLfo, [vibGain, voiceSum, warmLp, body1, body2, env], false);
    vibLfo.start(now);
    for (let i = 0; i < oscs.length; i++) {
      this.attachVoiceCleanup(oscs[i], [], false);
      oscs[i].start(now);
      oscs[i].stop(now + dur + 0.04);
    }
    vibLfo.stop(now + dur + 0.04);
  }

  /**
   * Realistic dark orchestral contrabass trombone / French horn section with embouchure breath transient,
   * dynamic bell bloom, and stereo seating.
   */
  private playRealisticLowBrass(
    dryOut: AudioNode,
    wetOut: AudioNode,
    now: number,
    freq: number,
    dur: number,
    vol: number,
    intensity = 1.0,
    pan = 0
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const sum = ctx.createGain();
    sum.gain.setValueAtTime(1, now);

    const f1 = ctx.createOscillator();
    const f2 = ctx.createOscillator();
    const sub = ctx.createOscillator();
    f1.type = 'sawtooth';
    f2.type = 'sawtooth';
    sub.type = 'triangle';

    // Subtle human lip-settle pitch scoop on brass entry (+1.5% down into pitch, then menacing sag)
    f1.frequency.setValueAtTime(freq * 0.988, now);
    f1.frequency.linearRampToValueAtTime(freq, now + 0.065);
    f1.frequency.linearRampToValueAtTime(freq * 0.986, now + dur);
    f2.frequency.setValueAtTime(freq * 1.006, now);
    f2.frequency.linearRampToValueAtTime(freq * 0.992, now + dur);
    sub.frequency.setValueAtTime(freq * 0.5, now);

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    const gs = ctx.createGain();
    g1.gain.value = 0.44;
    g2.gain.value = 0.42;
    gs.gain.value = 0.36;

    f1.connect(g1).connect(sum);
    f2.connect(g2).connect(sum);
    sub.connect(gs).connect(sum);

    // Brass mouthpiece breath-puff transient on initial tongued attack
    const nBuf = this.getGunNoiseBuffer();
    if (nBuf) {
      const air = ctx.createBufferSource();
      air.buffer = nBuf;
      const af = ctx.createBiquadFilter();
      af.type = 'bandpass';
      af.frequency.setValueAtTime(Math.min(480, Math.max(180, freq * 2.4)), now);
      af.Q.setValueAtTime(2.2, now);
      const ag = ctx.createGain();
      ag.gain.setValueAtTime(0.0005, now);
      ag.gain.linearRampToValueAtTime(vol * 0.22 * intensity, now + 0.025);
      ag.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
      air.connect(af).connect(ag).connect(sum);
      this.attachVoiceCleanup(air, [af, ag], false);
      air.start(now, Math.random() * 0.5, 0.18);
    }

    // Dynamic horn-bell bloom into musicMasterComp
    const bell = ctx.createBiquadFilter();
    bell.type = 'lowpass';
    const peakCut = Math.min(560, 215 + intensity * 245);
    bell.frequency.setValueAtTime(118, now);
    bell.frequency.exponentialRampToValueAtTime(peakCut, now + Math.min(0.45, dur * 0.36));
    bell.frequency.exponentialRampToValueAtTime(125, now + dur);
    bell.Q.setValueAtTime(2.3, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0008, now);
    env.gain.linearRampToValueAtTime(vol, now + Math.min(0.36, dur * 0.28));
    env.gain.setValueAtTime(vol * 0.86, now + dur * 0.66);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    sum.connect(bell).connect(env);
    this.connectStereo(env, dryOut, wetOut, pan, now);

    this.attachVoiceCleanup(f1, [g1, g2, gs, sum, bell, env], false);
    this.attachVoiceCleanup(f2, [], false);
    this.attachVoiceCleanup(sub, [], false);
    f1.start(now);
    f2.start(now);
    sub.start(now);
    f1.stop(now + dur + 0.04);
    f2.stop(now + dur + 0.04);
    sub.stop(now + dur + 0.04);
  }

  /**
   * Realistic haunted felt-hammer dark grand piano (low register 46–165 Hz):
   * soft felt hammer wood knock + inharmonic steel bass-string partials decaying into concrete hall reverb.
   */
  private playRealisticDarkPiano(
    dryOut: AudioNode,
    wetOut: AudioNode,
    now: number,
    freq: number,
    dur: number,
    vol: number,
    pan = 0
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const safeHz = Math.min(185, Math.max(41, freq));
    const sum = ctx.createGain();
    sum.gain.setValueAtTime(1, now);
    const warmLp = ctx.createBiquadFilter();
    warmLp.type = 'lowpass';
    warmLp.frequency.setValueAtTime(420, now);
    warmLp.frequency.exponentialRampToValueAtTime(160, now + dur);
    sum.connect(warmLp);
    this.connectStereo(warmLp, dryOut, wetOut, pan, now);

    // Real bass piano string inharmonicity (1.0, 2.004, 3.015)
    const partials = [
      { mult: 1.0, amp: 0.62, decay: dur },
      { mult: 2.004, amp: 0.3, decay: dur * 0.64 },
      { mult: 3.015, amp: 0.14, decay: dur * 0.36 },
    ];
    for (let i = 0; i < partials.length; i++) {
      const p = partials[i];
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(safeHz * p.mult, now);
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.0005, now);
      pg.gain.linearRampToValueAtTime(vol * p.amp, now + 0.007);
      pg.gain.exponentialRampToValueAtTime(0.0005, now + p.decay);
      osc.connect(pg).connect(sum);
      this.attachVoiceCleanup(osc, i === 0 ? [pg, sum, warmLp] : [pg], false);
      osc.start(now);
      osc.stop(now + p.decay + 0.03);
    }

    // Soft felt-hammer thump on the string
    const nBuf = this.getGunNoiseBuffer();
    if (nBuf) {
      const ham = ctx.createBufferSource();
      ham.buffer = nBuf;
      const hf = ctx.createBiquadFilter();
      hf.type = 'lowpass';
      hf.frequency.setValueAtTime(360, now);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(vol * 0.42, now);
      hg.gain.exponentialRampToValueAtTime(0.0006, now + 0.045);
      ham.connect(hf).connect(hg).connect(sum);
      this.attachVoiceCleanup(ham, [hf, hg], false);
      ham.start(now, Math.random() * 0.4, 0.055);
    }
  }

  /**
   * Realistic cinematic taiko / orchestral timpani / bass drum hit with circular-membrane overtones,
   * taut skin felt mallet strike, wooden shell resonance, and natural human micro-timing/dynamics.
   */
  private playRealisticWarDrum(
    dryOut: AudioNode,
    wetOut: AudioNode,
    now: number,
    pitchHz: number,
    vol: number,
    heavy = true,
    pan = 0
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    // Subtle live percussionist humanization (±6ms timing, ±6% velocity, ±2% strike pitch)
    const t0 = now + Math.random() * 0.008;
    const dyn = vol * (0.94 + Math.random() * 0.12);
    const pHz = pitchHz * (0.985 + Math.random() * 0.03);

    // 1. Stretched drumhead fundamental pitch drop
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(pHz * 1.72, t0);
    body.frequency.exponentialRampToValueAtTime(pHz, t0 + 0.042);
    body.frequency.exponentialRampToValueAtTime(Math.max(24, pHz * 0.48), t0 + (heavy ? 0.42 : 0.25));
    bodyGain.gain.setValueAtTime(0.001, t0);
    bodyGain.gain.linearRampToValueAtTime(dyn, t0 + 0.007);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, t0 + (heavy ? 0.48 : 0.3));
    body.connect(bodyGain);
    this.connectStereo(bodyGain, dryOut, wetOut, pan, t0);
    this.attachVoiceCleanup(body, [bodyGain], false);
    body.start(t0);
    body.stop(t0 + (heavy ? 0.5 : 0.32));

    // 2. Circular-membrane 1.59x acoustic mode (authentic large-drum shell resonance)
    const mode = ctx.createOscillator();
    const modeGain = ctx.createGain();
    mode.type = 'triangle';
    mode.frequency.setValueAtTime(pHz * 1.59, t0);
    mode.frequency.exponentialRampToValueAtTime(pHz * 1.12, t0 + 0.17);
    modeGain.gain.setValueAtTime(dyn * 0.28, t0);
    modeGain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.19);
    mode.connect(modeGain);
    this.connectStereo(modeGain, wetOut, null, pan, t0);
    this.attachVoiceCleanup(mode, [modeGain], false);
    mode.start(t0);
    mode.stop(t0 + 0.21);

    // 3. Taut drum-skin felt/wood beater strike transient
    const nBuf = this.getGunNoiseBuffer();
    if (nBuf) {
      const slap = ctx.createBufferSource();
      slap.buffer = nBuf;
      const sf = ctx.createBiquadFilter();
      sf.type = 'bandpass';
      sf.frequency.setValueAtTime(heavy ? 295 : 420, t0);
      sf.Q.setValueAtTime(1.45, t0);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(dyn * (heavy ? 0.62 : 0.46), t0);
      sg.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.068);
      slap.connect(sf).connect(sg);
      this.connectStereo(sg, dryOut, wetOut, pan, t0);
      this.attachVoiceCleanup(slap, [sf, sg], false);
      slap.start(t0, Math.random() * 0.4, 0.078);
    }
  }

  /** Realistic dark horror bowed-iron / waterphone moan (low-mid inharmonic metallic partials strictly <= 520 Hz) */
  private playRealisticWaterphone(
    wetOut: AudioNode,
    now: number,
    baseHz: number,
    dur: number,
    vol: number,
    pan = 0
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    // Strictly <= 520 Hz so it sounds eerie, realistic & cavernous — NEVER shrill
    const safeBase = Math.min(215, Math.max(88, baseHz));
    const modes = [1.0, 1.49, 2.13];
    const modeAmps = [0.55, 0.34, 0.2];
    const sum = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(210, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, now);
    env.gain.linearRampToValueAtTime(vol, now + dur * 0.36);
    env.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    sum.connect(lp).connect(env);
    this.connectStereo(env, wetOut, null, pan, now);

    for (let i = 0; i < modes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      const f = safeBase * modes[i];
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * (0.87 - i * 0.02), now + dur);
      const mg = ctx.createGain();
      mg.gain.value = modeAmps[i];
      osc.connect(mg).connect(sum);
      this.attachVoiceCleanup(osc, i === 0 ? [mg, sum, lp, env] : [mg], false);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    }
  }

  /** Distant echoing heavy steel bulkhead slam / foundry anvil strike (strictly dark low-mid) */
  private playRealisticIronImpact(
    dryOut: AudioNode,
    wetOut: AudioNode,
    now: number,
    vol: number,
    pitchScale = 1.0,
    pan = 0,
    anvilRing = false
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = now + Math.random() * 0.006;
    const nBuf = this.getGunNoiseBuffer();
    if (nBuf) {
      const src = ctx.createBufferSource();
      src.buffer = nBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.min(540, (anvilRing ? 440 : 340) * pitchScale), t0);
      bp.Q.setValueAtTime(anvilRing ? 4.4 : 3.1, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + (anvilRing ? 0.22 : 0.16));
      src.connect(bp).connect(g);
      this.connectStereo(g, dryOut, wetOut, pan, t0);
      this.attachVoiceCleanup(src, [bp, g], false);
      src.start(t0, Math.random() * 0.5, 0.24);
    }
    // Metallic pipe/anvil inharmonic ring
    const ringModes = anvilRing ? [1.0, 1.47, 2.09] : [1.0];
    for (let i = 0; i < ringModes.length; i++) {
      const ring = ctx.createOscillator();
      const rg = ctx.createGain();
      ring.type = i === 0 ? 'triangle' : 'sine';
      const baseF = Math.min(310, (anvilRing ? 195 : 215) * pitchScale) * ringModes[i];
      ring.frequency.setValueAtTime(Math.min(540, baseF), t0);
      ring.frequency.exponentialRampToValueAtTime(Math.max(68, baseF * (anvilRing ? 0.92 : 0.48)), t0 + (anvilRing ? 0.42 : 0.22));
      rg.gain.setValueAtTime(vol * (i === 0 ? 0.44 : 0.2 / i), t0);
      rg.gain.exponentialRampToValueAtTime(0.0008, t0 + (anvilRing ? 0.44 : 0.24));
      ring.connect(rg);
      this.connectStereo(rg, wetOut, null, pan, t0);
      this.attachVoiceCleanup(ring, [rg], false);
      ring.start(t0);
      ring.stop(t0 + (anvilRing ? 0.46 : 0.26));
    }
  }

  /** Realistic subterranean concrete corridor water drip echoing in the dark */
  private playRealisticCorridorDrip(wetOut: AudioNode, now: number, vol: number, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const base = 340 + Math.random() * 140;
    osc.type = 'sine';
    // Natural surface-tension bubble upward chirp
    osc.frequency.setValueAtTime(base * 0.72, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.042);
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.062);
    osc.connect(g);
    this.connectStereo(g, wetOut, null, pan, now);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /** Continuous subterranean concrete-tunnel air draft + breathing sub-room tone bed */
  private startMusicRoomBed(dryOut: AudioNode, wetOut: AudioNode, rootHz: number, bedVol: number): void {
    const ctx = this.ctx;
    const nBuf = this.getGunNoiseBuffer();
    if (!ctx || !nBuf) return;
    const now = ctx.currentTime;

    // 1. Subterranean air draft moving through dark concrete corridors
    const wind = ctx.createBufferSource();
    wind.buffer = nBuf;
    wind.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(165, now);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(92, now);
    bp.Q.setValueAtTime(1.85, now);
    const windLfo = ctx.createOscillator();
    const windLfoGain = ctx.createGain();
    windLfo.type = 'sine';
    windLfo.frequency.setValueAtTime(0.11, now);
    windLfoGain.gain.setValueAtTime(34, now);
    windLfo.connect(windLfoGain).connect(bp.frequency);

    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.0005, now);
    wg.gain.linearRampToValueAtTime(bedVol, now + 0.9);
    wind.connect(lp).connect(bp).connect(wg);
    wg.connect(dryOut);
    wg.connect(wetOut);
    wind.start(now);
    windLfo.start(now);

    // 2. Barely-audible continuous bowed contrabass pedal foundation (zero sterile digital silence)
    const pedal = ctx.createOscillator();
    pedal.type = 'triangle';
    pedal.frequency.setValueAtTime(rootHz, now);
    const pedalLp = ctx.createBiquadFilter();
    pedalLp.type = 'lowpass';
    pedalLp.frequency.setValueAtTime(108, now);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0005, now);
    pg.gain.linearRampToValueAtTime(bedVol * 0.68, now + 1.1);
    pedal.connect(pedalLp).connect(pg).connect(dryOut);
    pedal.start(now);

    this.musicBedNodes.push(wind, windLfo, pedal);
  }

  public startAmbientMusic(bossMode = false): void {
    this.startMusic(bossMode ? 'boss' : 'combat', this.currentMapStage);
  }

  public startMusic(track: MusicTrack, mapStage?: MapStage): void {
    const resolvedStage: MapStage = mapStage ?? this.currentMapStage;
    const trackChanged = this.currentTrack !== track;
    const stageChanged = (track === 'combat' || track === 'deterrent') && this.currentMapStage !== resolvedStage;
    this.musicActive = true;
    if (this.musicTimer !== null && !trackChanged && !stageChanged && this.musicEnabled) {
      this.ensureContext();
      return;
    }
    this.currentTrack = track;
    this.currentMapStage = resolvedStage;
    if (!this.musicEnabled) return;
    const ctx = this.ensureMixerGraph();
    if (!ctx || !this.musicMasterComp) return;

    // Immediately stop & fade out any currently playing track so tracks never overlap
    this.stopAmbientMusic(true);
    if (track === 'boss') {
      this.bossMusicStep = 0;
    } else if (track === 'deterrent') {
      this.deterrentMusicStep = 0;
    }

    const nowInit = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.001, nowInit);
    bus.gain.linearRampToValueAtTime(1.0, nowInit + 0.35);
    bus.connect(this.musicMasterComp);

    const dryBus = ctx.createGain();
    dryBus.gain.setValueAtTime(0.74, nowInit);
    dryBus.connect(bus);

    const wetSend = ctx.createGain();
    wetSend.gain.setValueAtTime(track === 'menu' ? 0.72 : 0.58, nowInit);
    const wetTrackGate = ctx.createGain();
    wetTrackGate.gain.setValueAtTime(1.0, nowInit);
    const convolver = this.getCachedMusicConvolver();
    if (convolver) {
      wetSend.connect(wetTrackGate).connect(convolver);
    } else {
      wetSend.connect(bus);
    }

    this.musicBus = bus;
    const profile = SECTOR_SCORE_PROFILES[resolvedStage] || SECTOR_SCORE_PROFILES[1];

    // =========================================================================
    // 1. MENU SOUNDTRACK: Haunted Subterranean Facility (Realistic Chamber Dread)
    // =========================================================================
    if (track === 'menu') {
      const intervalMs = 460;
      const stepSec = intervalMs / 1000;
      const droneRoots = [36.71, 38.89, 34.65, 32.7]; // D1, Eb1, C#1, C1
      const celloPhrase = [
        73.42, 0, 0, 77.78,
        0, 0, 69.3, 0,
        103.83, 0, 0, 98.0,
        0, 65.41, 0, 0,
      ];
      const darkPianoNotes = [
        0, 0, 110.0, 0,
        0, 103.83, 0, 0,
        0, 0, 0, 116.54,
        0, 0, 98.0, 0,
      ];
      this.startMusicRoomBed(dryBus, wetSend, 36.71, 0.048);

      const playMenuStep = () => {
        if (!this.musicEnabled || !this.ctx || this.musicBus !== bus) return;
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
          return;
        }
        if (this.ctx.state !== 'running') return;

        const now = this.ctx.currentTime;
        const step = this.menuMusicStep++;
        const barIdx = (step >> 3) % droneRoots.length;
        const stepInBar = step % 8;
        const rootHz = droneRoots[barIdx];

        // Wide stereo bowed contrabass ensemble swell + minor-second shadow voice
        if (stepInBar === 0) {
          this.playRealisticBowedString(dryBus, wetSend, now, rootHz, stepSec * 7.8, 0.135, 0.45, 0.975, -0.35);
          this.playRealisticBowedString(dryBus, wetSend, now + 0.16, rootHz * 1.0595, stepSec * 7.2, 0.068, 0.38, 0.96, 0.38);
        }

        // Mournful dark cello solo descending in low register (65–104 Hz)
        const celloHz = celloPhrase[step % celloPhrase.length];
        if (celloHz > 0) {
          this.playRealisticBowedString(dryBus, wetSend, now, celloHz, stepSec * 4.0, 0.09, 0.54, 0.938, -0.22);
        }

        // Sparse haunted felt-hammer dark grand piano toll echoing in concrete corridor
        const pianoHz = darkPianoNotes[step % darkPianoNotes.length];
        if (pianoHz > 0) {
          this.playRealisticDarkPiano(dryBus, wetSend, now + 0.015, pianoHz, stepSec * 4.6, 0.088, 0.28);
        }

        // Deep echoing distant war-drum heartbeat in concrete hall
        if (stepInBar === 0 || stepInBar === 1 || stepInBar === 5) {
          const heavy = stepInBar === 0;
          this.playRealisticWarDrum(dryBus, wetSend, now, heavy ? 55 : 47, heavy ? 0.145 : 0.082, heavy, heavy ? -0.1 : 0.15);
        }

        // Ominous bowed-iron waterphone groan, distant vault slam & subterranean water drips
        if (step % 16 === 6) {
          this.playRealisticWaterphone(wetSend, now, 116 + (barIdx % 2) * 24, 2.35, 0.068, 0.45);
        }
        if (step % 16 === 13) {
          this.playRealisticIronImpact(dryBus, wetSend, now, 0.062, 0.84, -0.42, false);
        }
        if (step % 12 === 4 || step % 12 === 10) {
          this.playRealisticCorridorDrip(wetSend, now + Math.random() * 0.12, 0.038, (Math.random() - 0.5) * 1.2);
        }
      };

      playMenuStep();
      this.musicTimer = window.setInterval(playMenuStep, intervalMs);
      return;
    }

    // =========================================================================
    // 2. DETERRENT SOUNDTRACK: Psychological-Horror Containment Breach & Panic
    // =========================================================================
    if (track === 'deterrent') {
      const intervalMs = 240;
      const stepSec = intervalMs / 1000;
      const root = profile.rootHz;
      // Relentless claustrophobic semitone/tritone deterrence ostinato
      const bassPat = [1, 1.0595, 1, 1, 1.4142, 1.0595, 1, 0.9439];
      const tremolos = [2, 2.1189, 2, 2.8284, 2.1189, 2, 1.8877, 2.1189];
      this.startMusicRoomBed(dryBus, wetSend, root, 0.055);

      const playDeterrentStep = () => {
        if (!this.musicEnabled || !this.ctx || this.musicBus !== bus) return;
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
          return;
        }
        if (this.ctx.state !== 'running') return;

        const now = this.ctx.currentTime;
        const step = this.deterrentMusicStep++;
        const stepInBar = step % 8;
        const bassHz = root * bassPat[stepInBar];

        // 1. Urgent bowed contrabass ostinato (panned left)
        if (step % 2 === 0 || stepInBar === 7) {
          this.playRealisticBowedString(dryBus, wetSend, now, bassHz, stepSec * 1.9, 0.128, 0.74, 0.985, -0.32, false);
        }

        // 2. Unsettling sul-ponticello scraping low-cello semitone dissonance (panned right)
        const tremHz = root * tremolos[(step >> 1) % tremolos.length];
        if (step % 2 === 0) {
          this.playRealisticBowedString(dryBus, wetSend, now, tremHz, stepSec * 1.85, 0.082, 0.85, 0.958, 0.36, true);
        }

        // 3. Menacing orchestral contrabass-horn deterrence blasts every bar
        if (step % 8 === 0) {
          const hornHz = root * 2 * (step % 16 === 0 ? 1.0 : 1.0595);
          this.playRealisticLowBrass(dryBus, wetSend, now, hornHz, stepSec * 5.2, 0.118, 1.18, -0.2);
          this.playRealisticLowBrass(dryBus, wetSend, now + 0.045, hornHz * 1.4142, stepSec * 4.8, 0.062, 0.95, 0.24);
        }

        // 4. Driving double-strike cinema war-drums (heart-pounding threat deterrent)
        if (stepInBar === 0 || stepInBar === 1 || stepInBar === 4 || stepInBar === 6) {
          const heavy = stepInBar === 0 || stepInBar === 4;
          this.playRealisticWarDrum(
            dryBus,
            wetSend,
            now,
            heavy ? 65 : 53,
            (heavy ? 0.185 : 0.115) * profile.drumHeaviness,
            heavy,
            stepInBar % 2 === 0 ? -0.14 : 0.18
          );
        }

        // 5. Metallic bulkhead slam / foundry anvil strike on off-beats + eerie waterphone bend
        if (stepInBar === 2 || stepInBar === 7) {
          this.playRealisticIronImpact(
            dryBus,
            wetSend,
            now,
            stepInBar === 2 ? 0.082 : 0.056,
            0.94,
            stepInBar === 2 ? 0.4 : -0.38,
            stepInBar === 2
          );
        }
        if (step % 16 === 10) {
          this.playRealisticWaterphone(wetSend, now, 130 + (resolvedStage % 3) * 18, 1.9, 0.074, -0.45);
        }
      };

      playDeterrentStep();
      this.musicTimer = window.setInterval(playDeterrentStep, intervalMs);
      return;
    }

    // =========================================================================
    // 3. COMBAT (7 REALISTIC SECTOR SCORES) & 4. BOSS NIGHTMARE ORCHESTRAL CLIMAX
    // =========================================================================
    const bossMode = track === 'boss';
    const intervalMs = bossMode ? 215 : profile.combatIntervalMs;
    const stepSec = intervalMs / 1000;
    const root = bossMode ? 41.2 : profile.rootHz;
    const bassRatios = bossMode
      ? [1, 1, 1.0595, 0.9439, 1, 1.4142, 1.0595, 0.8909]
      : profile.bassRatios;
    const celloRatios = bossMode
      ? [2, 2.1189, 2.8284, 1.8877, 2.1189, 1.7818, 2.5198, 1.8877]
      : profile.celloRatios;
    this.startMusicRoomBed(dryBus, wetSend, root, bossMode ? 0.058 : 0.045);

    const playStep = () => {
      if (!this.musicEnabled || !this.ctx || this.musicBus !== bus) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
        return;
      }
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const step = bossMode ? this.bossMusicStep++ : this.normalMusicStep++;
      const stepInBar = step % 8;
      const bassHz = root * bassRatios[stepInBar];

      // 1. Realistic bowed contrabass ostinato (stereo-left orchestral string bass)
      if (bossMode || step % 2 === 0 || stepInBar === 7) {
        this.playRealisticBowedString(
          dryBus,
          wetSend,
          now,
          bassHz,
          stepSec * (bossMode ? 1.58 : 2.18),
          bossMode ? 0.138 : 0.118,
          bossMode ? 0.86 : 0.6,
          0.98,
          -0.34,
          bossMode && stepInBar === 7
        );
      }

      // 2. Dark orchestral low-brass dread choir (French horns + contrabass trombones)
      if (bossMode ? step % 8 === 0 || step % 16 === 12 : step % 16 === 0 || step % 16 === 8) {
        const hornBase = root * 2 * (step % 16 === 8 ? profile.brassIntervalRatio : 1.0);
        const brassBoost = !bossMode && profile.accentMode === 'brass' ? 1.15 : 1.0;
        this.playRealisticLowBrass(
          dryBus,
          wetSend,
          now,
          hornBase,
          stepSec * (bossMode ? 4.5 : 6.2),
          (bossMode ? 0.132 : 0.098) * brassBoost,
          bossMode ? 1.32 : 0.98,
          -0.22
        );
        if (bossMode || step % 16 === 8) {
          this.playRealisticLowBrass(
            dryBus,
            wetSend,
            now + 0.04,
            hornBase * (bossMode ? 1.4142 : 1.0595),
            stepSec * (bossMode ? 4.2 : 5.6),
            (bossMode ? 0.076 : 0.052) * brassBoost,
            bossMode ? 1.12 : 0.84,
            0.26
          );
        }
      }

      // 3. Expressive dark cello melody / eerie sul-ponticello stabs (strictly low-mid 65–165 Hz)
      const celloRatio = celloRatios[(step >> 1) % celloRatios.length];
      if (celloRatio > 0 && (bossMode ? step % 2 === 0 : step % 4 === 0)) {
        const celloHz = root * celloRatio;
        const useSulPont = bossMode || profile.accentMode === 'sulPont';
        this.playRealisticBowedString(
          dryBus,
          wetSend,
          now,
          celloHz,
          stepSec * (bossMode ? 2.25 : 3.25),
          bossMode ? 0.095 : 0.078,
          bossMode ? 0.84 : 0.64,
          0.945,
          0.32,
          useSulPont
        );
      }

      // 3b. Sector-specific realistic dark felt piano accents (Cryo Hull / Catacomb Spire / sparse Ward dread)
      if (!bossMode && (profile.accentMode === 'piano' ? step % 8 === 3 || step % 16 === 14 : step % 24 === 19)) {
        const pianoHz = root * (step % 16 === 14 ? 2.8284 : 2.1189);
        this.playRealisticDarkPiano(dryBus, wetSend, now + 0.01, pianoHz, stepSec * 4.4, 0.075, -0.25);
      }

      // 4. Thunderous realistic cinematic taiko / timpani war drums
      const isDrum = bossMode
        ? step % 2 === 0 || stepInBar === 7
        : stepInBar === 0 || stepInBar === 1 || stepInBar === 5 || stepInBar === 6;
      if (isDrum) {
        const heavy = stepInBar === 0 || (bossMode && stepInBar === 4);
        this.playRealisticWarDrum(
          dryBus,
          wetSend,
          now,
          bossMode ? (heavy ? 74 : 56) : heavy ? 61 : 49,
          (bossMode ? (heavy ? 0.215 : 0.138) : heavy ? 0.168 : 0.102) * profile.drumHeaviness,
          heavy,
          heavy ? -0.08 : stepInBar === 1 ? -0.24 : 0.24
        );
      }

      // 5. Echoing industrial steel bulkhead / foundry anvil impacts & eerie waterphone groans
      const useAnvil = bossMode || profile.accentMode === 'anvil';
      if (bossMode ? stepInBar === 2 || stepInBar === 6 : stepInBar === 4 || (useAnvil && stepInBar === 7)) {
        this.playRealisticIronImpact(
          dryBus,
          wetSend,
          now,
          bossMode ? 0.094 : useAnvil ? 0.076 : 0.062,
          bossMode ? 1.1 : 0.88 + (resolvedStage % 3) * 0.08,
          stepInBar % 4 === 0 ? 0.38 : -0.36,
          useAnvil
        );
      }
      if (!bossMode && step % profile.waterphoneRate === Math.floor(profile.waterphoneRate * 0.65)) {
        this.playRealisticWaterphone(wetSend, now, 110 + resolvedStage * 11, 2.15, 0.066, (step % 2 === 0 ? 1 : -1) * 0.45);
      }
      if (!bossMode && step % 20 === 11) {
        this.playRealisticCorridorDrip(wetSend, now + 0.05, 0.028, (Math.random() - 0.5) * 1.1);
      }
    };

    playStep();
    this.musicTimer = window.setInterval(playStep, intervalMs);
  }

  public stopAmbientMusic(preserveActive = false): void {
    if (!preserveActive) {
      this.musicActive = false;
    }
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicBedNodes.length > 0) {
      const oldBeds = this.musicBedNodes;
      this.musicBedNodes = [];
      for (let i = 0; i < oldBeds.length; i++) {
        try {
          oldBeds[i].stop();
          oldBeds[i].disconnect();
        } catch {
          // ignore
        }
      }
    }
    if (this.musicBus) {
      const oldBus = this.musicBus;
      this.musicBus = null;
      try {
        if (this.ctx && this.ctx.state === 'running') {
          const now = this.ctx.currentTime;
          oldBus.gain.cancelScheduledValues(now);
          oldBus.gain.setValueAtTime(Math.max(0.0001, oldBus.gain.value), now);
          oldBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
          window.setTimeout(() => {
            try {
              oldBus.disconnect();
            } catch {
              // ignore
            }
          }, 110);
        } else {
          oldBus.disconnect();
        }
      } catch {
        // ignore
      }
    }
  }

  private playNoise(
    duration: number,
    filterFreq: number,
    volume: number,
    type: BiquadFilterType = 'bandpass',
    category: Exclude<SubAudioCategory, 'music'> = 'explosions'
  ): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getCategoryOutput(category);
    const buf = this.getGunNoiseBuffer();
    if (!ctx || !out || !buf) return;
    if (!this.canAddSfxVoice(category === 'ambience' ? 'ambient' : 'normal')) return;

    const t0 = computeLookaheadTime(ctx.currentTime, SHOT_LOOKAHEAD_SEC);
    const dur = Math.max(0.018, Number.isFinite(duration) ? duration : 0.05);
    const tEnd = computeBluetoothSafeRampEnd(t0, dur, 0.018);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (dur > 1.2) src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(clampSafeAudioParam(filterFreq, 800, 40, 12000), t0);
    const gain = ctx.createGain();
    const peak = clampSafeAudioParam(volume, 0.05, 0.001, 0.9);
    gain.gain.setValueAtTime(0.0005, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.006, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0005, tEnd);
    src.connect(filt).connect(gain).connect(out);
    this.attachVoiceCleanup(src, [filt, gain], true, tEnd + 0.02);
    src.start(t0, dur > 1.2 ? 0 : Math.random() * 0.45, dur + 0.02);
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    wave: OscillatorType = 'sawtooth',
    category: Exclude<SubAudioCategory, 'music'> = 'explosions'
  ): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getCategoryOutput(category);
    if (!ctx || !out) return;
    if (!this.canAddSfxVoice(category === 'ambience' ? 'ambient' : 'normal')) return;

    const t0 = computeLookaheadTime(ctx.currentTime, SHOT_LOOKAHEAD_SEC);
    const dur = Math.max(0.018, Number.isFinite(duration) ? duration : 0.05);
    const tEnd = computeBluetoothSafeRampEnd(t0, dur, 0.018);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(clampSafeAudioParam(startFreq, 220, 20, 12000), t0);
    osc.frequency.exponentialRampToValueAtTime(clampSafeAudioParam(endFreq, 80, 20, 12000), tEnd);
    gain.gain.setValueAtTime(0.0005, t0);
    gain.gain.linearRampToValueAtTime(clampSafeAudioParam(volume, 0.05, 0.001, 0.9), t0 + Math.min(0.006, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0005, tEnd);
    osc.connect(gain).connect(out);
    this.attachVoiceCleanup(osc, [gain], true, tEnd + 0.02);
    osc.start(t0);
    osc.stop(tEnd + 0.02);
  }

  /**
   * Multi-layered physically inspired ballistic gunshot synthesizer:
   * 1) Supersonic muzzle crack transient through pre-compressed soft-clipper
   * 2) Pressurized chamber bark noise burst (frequency sweeps downward as gas expands)
   * 3) Chest-thumping sub-bass powder concussion
   * 4) Crisp mechanical steel bolt/slide/pump cycle clack (budgeted during rapid fire)
   * 5) Dark concrete corridor slapback echo tail (budgeted during rapid fire)
   */
  private playRealisticGunshot(spec: {
    crackHz: number;
    crackGain: number;
    crackDur: number;
    bodyStartHz: number;
    bodyEndHz: number;
    bodyGain: number;
    bodyDur: number;
    thumpStartHz: number;
    thumpEndHz: number;
    thumpGain: number;
    thumpDur: number;
    mechDelay: number;
    mechHz: number;
    mechGain: number;
    tailHz: number;
    tailGain: number;
    tailDur: number;
    boost?: number;
  }): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('weapons');
    const noiseBuf = this.getGunNoiseBuffer();
    if (!ctx || !out || !noiseBuf) return;

    const now = ctx.currentTime;
    const plan = evaluateShotAudioPlan(this.shotAudioBudget, now, {
      minIntervalSec: 0.038,
      windowSec: 0.24,
      maxConcurrent: 6,
    });
    if (!plan.shouldPlay || !this.canAddSfxVoice('critical')) return;

    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    const boost = clampSafeAudioParam((spec.boost ?? 1.0) * plan.gainScale, 0.5, 0.1, 1.5);
    const dScale = plan.durScale;
    const jitter = 0.95 + Math.random() * 0.1;
    const noiseOffset = Math.random() * 0.65;
    const shaperOut = this.weaponsInputNode ?? this.weaponsShaper ?? out;
    const rapidMode = !plan.includeCrack;

    // 1. Instantaneous supersonic muzzle CRACK transient (merged into body sweep during dense auto fire)
    if (plan.includeCrack) {
      const crackDur = Math.max(0.016, spec.crackDur * Math.max(0.75, dScale));
      const crackEnd = computeBluetoothSafeRampEnd(t0, crackDur, 0.016);
      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = noiseBuf;
      const crackFilt = ctx.createBiquadFilter();
      crackFilt.type = 'bandpass';
      crackFilt.frequency.setValueAtTime(clampSafeAudioParam(spec.crackHz * jitter, 2200, 120, 9500), t0);
      crackFilt.Q.setValueAtTime(0.85, t0);
      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.0005, t0);
      crackGain.gain.linearRampToValueAtTime(clampSafeAudioParam(spec.crackGain * boost, 0.4, 0.002, 1.4), t0 + 0.0055);
      crackGain.gain.exponentialRampToValueAtTime(0.0008, crackEnd);
      crackSrc.connect(crackFilt).connect(crackGain).connect(shaperOut);
      this.attachVoiceCleanup(crackSrc, [crackFilt, crackGain], false);
      crackSrc.start(t0, noiseOffset, crackDur + 0.02);
    }

    // 2. Dense chamber powder-gas bark (captures crack snap smoothly when includeCrack is shed)
    const bodyDur = Math.max(0.032, spec.bodyDur * dScale * (rapidMode ? 0.68 : 1.0));
    const bodyEnd = computeBluetoothSafeRampEnd(t0, bodyDur, 0.025);
    const bodyStartHz = rapidMode
      ? Math.max(spec.bodyStartHz, spec.crackHz * 0.85)
      : spec.bodyStartHz;
    const bodySrc = ctx.createBufferSource();
    bodySrc.buffer = noiseBuf;
    const bodyFilt = ctx.createBiquadFilter();
    bodyFilt.type = 'lowpass';
    bodyFilt.frequency.setValueAtTime(clampSafeAudioParam(bodyStartHz * jitter, 1500, 150, 9500), t0);
    bodyFilt.frequency.exponentialRampToValueAtTime(clampSafeAudioParam(spec.bodyEndHz, 220, 110, 4500), bodyEnd);
    bodyFilt.Q.setValueAtTime(1.05, t0);
    const bodyGain = ctx.createGain();
    const bodyPeak = rapidMode ? (spec.bodyGain + spec.crackGain * 0.35) * boost : spec.bodyGain * boost;
    bodyGain.gain.setValueAtTime(0.0005, t0);
    bodyGain.gain.linearRampToValueAtTime(clampSafeAudioParam(bodyPeak, 0.4, 0.002, 1.4), t0 + 0.0055);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, bodyEnd);
    bodySrc.connect(bodyFilt).connect(bodyGain).connect(shaperOut);
    this.attachVoiceCleanup(bodySrc, [bodyFilt, bodyGain], true, bodyEnd + 0.02);
    bodySrc.start(t0, (noiseOffset + 0.25) % 0.75, bodyDur + 0.02);

    // 3. Chest-thumping sub-bass muzzle blast concussion
    const thumpDur = Math.max(0.028, spec.thumpDur * dScale * (rapidMode ? 0.68 : 1.0));
    const thumpEnd = computeBluetoothSafeRampEnd(t0, thumpDur, 0.024);
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(clampSafeAudioParam(spec.thumpStartHz * jitter, 150, 35, 600), t0);
    thumpOsc.frequency.exponentialRampToValueAtTime(clampSafeAudioParam(spec.thumpEndHz, 40, 22, 300), thumpEnd);
    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0005, t0);
    thumpGain.gain.linearRampToValueAtTime(clampSafeAudioParam(spec.thumpGain * boost, 0.4, 0.002, 1.4), t0 + 0.006);
    thumpGain.gain.exponentialRampToValueAtTime(0.0008, thumpEnd);
    thumpOsc.connect(thumpGain).connect(shaperOut);
    this.attachVoiceCleanup(thumpOsc, [thumpGain], false);
    thumpOsc.start(t0);
    thumpOsc.stop(thumpEnd + 0.02);

    // 4. Mechanical steel slide / bolt carrier cycle clack (shed cleanly under dense auto fire)
    if (plan.includeMech && spec.mechGain > 0.005 && this.canAddSfxVoice('normal')) {
      const mTime = t0 + spec.mechDelay;
      const mEnd = computeBluetoothSafeRampEnd(mTime, 0.032, 0.02);
      const mechSrc = ctx.createBufferSource();
      mechSrc.buffer = noiseBuf;
      const mechFilt = ctx.createBiquadFilter();
      mechFilt.type = 'bandpass';
      mechFilt.frequency.setValueAtTime(clampSafeAudioParam(spec.mechHz * jitter, 1900, 180, 9000), mTime);
      mechFilt.Q.setValueAtTime(4.0, mTime);
      const mechGain = ctx.createGain();
      mechGain.gain.setValueAtTime(0.0005, mTime);
      mechGain.gain.linearRampToValueAtTime(clampSafeAudioParam(spec.mechGain * boost, 0.12, 0.001, 0.6), mTime + 0.005);
      mechGain.gain.exponentialRampToValueAtTime(0.0008, mEnd);
      mechSrc.connect(mechFilt).connect(mechGain).connect(out);
      this.attachVoiceCleanup(mechSrc, [mechFilt, mechGain], false);
      mechSrc.start(mTime, (noiseOffset + 0.5) % 0.85, 0.04);
    }

    // 5. Dark concrete hallway reverberant reflection tail (shed under dense rapid fire)
    if (plan.includeTail && this.canAddSfxVoice('normal')) {
      const tailTime = t0 + 0.024;
      const tailDur = Math.max(0.08, spec.tailDur * plan.tailDurScale);
      const tailEnd = computeBluetoothSafeRampEnd(tailTime, tailDur, 0.04);
      const tailSrc = ctx.createBufferSource();
      tailSrc.buffer = noiseBuf;
      const tailFilt = ctx.createBiquadFilter();
      tailFilt.type = 'lowpass';
      tailFilt.frequency.setValueAtTime(clampSafeAudioParam(spec.tailHz, 640, 120, 4500), tailTime);
      tailFilt.frequency.exponentialRampToValueAtTime(145, tailEnd);
      const tailGain = ctx.createGain();
      tailGain.gain.setValueAtTime(0.0005, tailTime);
      tailGain.gain.linearRampToValueAtTime(
        clampSafeAudioParam(spec.tailGain * boost * plan.tailGainScale, 0.18, 0.001, 0.7),
        tailTime + 0.018
      );
      tailGain.gain.exponentialRampToValueAtTime(0.0008, tailEnd);
      tailSrc.connect(tailFilt).connect(tailGain).connect(out);
      this.attachVoiceCleanup(tailSrc, [tailFilt, tailGain], false);
      tailSrc.start(tailTime, (noiseOffset + 0.12) % 0.7, tailDur + 0.03);
    }
  }

  private playGunSample(weaponId: WeaponId, boost: number): boolean {
    const files: Partial<Record<WeaponId, string>> = {
      p17: 'pistol-shot.ogg', carbine: 'carbine-shot.ogg',
      shotgun: 'shotgun-shot.ogg', sniper: 'sniper-shot.ogg',
      deagle: 'deagle-shot.ogg', smg: 'smg-shot.ogg', rifle: 'ak-shot.ogg',
      autoshotgun: 'shotgun-shot.ogg', lmg: 'carbine-shot.ogg',
      revolver: 'revolver-shot.ogg', mp5: 'smg-shot.ogg', p90: 'smg-shot.ogg',
      scar: 'carbine-shot.ogg', pump870: 'shotgun-shot.ogg', awm: 'bolt-shot.ogg',
      minigun: 'smg-shot.ogg',
    };
    const file = files[weaponId];
    if (!file) return false;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('weapons');
    if (!ctx || !out) return false;
    const buf = this.gunSamples.get(weaponId);
    if (!buf) {
      if (!this.gunSampleLoading.has(weaponId)) {
        this.gunSampleLoading.add(weaponId);
        void fetch(`${import.meta.env.BASE_URL || '/'}assets/guns/${file}`)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('404'))))
          .then((ab) => ctx.decodeAudioData(ab))
          .then((decoded) => { this.gunSamples.set(weaponId, decoded); })
          .catch(() => { /* synth fallback */ });
      }
      return false;
    }
    const now = ctx.currentTime;
    const plan = evaluateShotAudioPlan(this.shotAudioBudget, now, {
      minIntervalSec: 0.038, windowSec: 0.24, maxConcurrent: 6,
    });
    if (!plan.shouldPlay || !this.canAddSfxVoice('critical')) return true;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.97 + Math.random() * 0.06;
    const gain = ctx.createGain();
    gain.gain.value = 0.85 * boost * plan.gainScale;
    src.connect(gain).connect(this.weaponsInputNode ?? out);
    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    this.attachVoiceCleanup(src, [gain], true, t0 + buf.duration);
    src.start(t0);
    return true;
  }

  public playShoot(weaponId: WeaponId, boosted = false): void {
    if (!this.sfxEnabled) return;
    const boost = boosted ? 1.18 : 1.0;
    if (this.playGunSample(weaponId, boost)) return;
    switch (weaponId) {
      case 'p17':
        // Loud realistic 9mm service pistol crack + crisp steel slide snap
        this.playRealisticGunshot({
          crackHz: 2400, crackGain: 0.72, crackDur: 0.026,
          bodyStartHz: 1550, bodyEndHz: 280, bodyGain: 0.62, bodyDur: 0.12,
          thumpStartHz: 165, thumpEndHz: 44, thumpGain: 0.52, thumpDur: 0.085,
          mechDelay: 0.028, mechHz: 2100, mechGain: 0.16,
          tailHz: 680, tailGain: 0.24, tailDur: 0.28, boost,
        });
        break;
      case 'deagle':
        // Thunderous .50 AE magnum hand-cannon blast + massive chest punch + heavy steel slide
        this.playRealisticGunshot({
          crackHz: 2050, crackGain: 0.92, crackDur: 0.038,
          bodyStartHz: 1350, bodyEndHz: 190, bodyGain: 0.88, bodyDur: 0.22,
          thumpStartHz: 148, thumpEndHz: 32, thumpGain: 0.82, thumpDur: 0.18,
          mechDelay: 0.042, mechHz: 1750, mechGain: 0.2,
          tailHz: 580, tailGain: 0.36, tailDur: 0.42, boost,
        });
        break;
      case 'smg':
        // Fast, sharp, loud tactical submachine bark + crisp bolt cycle
        this.playRealisticGunshot({
          crackHz: 2650, crackGain: 0.64, crackDur: 0.02,
          bodyStartHz: 1750, bodyEndHz: 340, bodyGain: 0.54, bodyDur: 0.085,
          thumpStartHz: 185, thumpEndHz: 56, thumpGain: 0.42, thumpDur: 0.06,
          mechDelay: 0.02, mechHz: 2450, mechGain: 0.15,
          tailHz: 760, tailGain: 0.18, tailDur: 0.18, boost,
        });
        break;
      case 'carbine':
        // Ferocious 5.56mm tactical carbine supersonic crack + sharp gas-piston snap
        this.playRealisticGunshot({
          crackHz: 2750, crackGain: 0.82, crackDur: 0.028,
          bodyStartHz: 1850, bodyEndHz: 260, bodyGain: 0.72, bodyDur: 0.135,
          thumpStartHz: 162, thumpEndHz: 42, thumpGain: 0.6, thumpDur: 0.1,
          mechDelay: 0.03, mechHz: 2200, mechGain: 0.18,
          tailHz: 740, tailGain: 0.28, tailDur: 0.32, boost,
        });
        break;
      case 'rifle':
        // Heavy 7.62mm battle-rifle thunderous crack + heavy bolt slam + dark corridor tail
        this.playRealisticGunshot({
          crackHz: 2350, crackGain: 0.9, crackDur: 0.034,
          bodyStartHz: 1620, bodyEndHz: 210, bodyGain: 0.82, bodyDur: 0.17,
          thumpStartHz: 145, thumpEndHz: 36, thumpGain: 0.74, thumpDur: 0.135,
          mechDelay: 0.036, mechHz: 1880, mechGain: 0.2,
          tailHz: 660, tailGain: 0.34, tailDur: 0.38, boost,
        });
        break;
      case 'lmg':
        // Heavy-barrel sustained machine-gun bark + rumbling concussion + rattling feed mechanism
        this.playRealisticGunshot({
          crackHz: 2150, crackGain: 0.86, crackDur: 0.032,
          bodyStartHz: 1480, bodyEndHz: 220, bodyGain: 0.78, bodyDur: 0.155,
          thumpStartHz: 138, thumpEndHz: 34, thumpGain: 0.72, thumpDur: 0.125,
          mechDelay: 0.028, mechHz: 1620, mechGain: 0.22,
          tailHz: 620, tailGain: 0.3, tailDur: 0.3, boost,
        });
        break;
      case 'shotgun':
        // Earth-shaking 12-gauge booming cannon blast + heavy pump-action rack clack
        this.playRealisticGunshot({
          crackHz: 1850, crackGain: 0.96, crackDur: 0.044,
          bodyStartHz: 1250, bodyEndHz: 155, bodyGain: 0.98, bodyDur: 0.26,
          thumpStartHz: 128, thumpEndHz: 26, thumpGain: 0.94, thumpDur: 0.23,
          mechDelay: 0.12, mechHz: 1450, mechGain: 0.24,
          tailHz: 520, tailGain: 0.42, tailDur: 0.48, boost,
        });
        break;
      case 'autoshotgun':
        // Heavy booming 12-gauge combat shotgun blast + crisp semi-auto bolt slam
        this.playRealisticGunshot({
          crackHz: 1950, crackGain: 0.92, crackDur: 0.038,
          bodyStartHz: 1320, bodyEndHz: 170, bodyGain: 0.92, bodyDur: 0.22,
          thumpStartHz: 132, thumpEndHz: 28, thumpGain: 0.88, thumpDur: 0.19,
          mechDelay: 0.045, mechHz: 1650, mechGain: 0.22,
          tailHz: 560, tailGain: 0.38, tailDur: 0.4, boost,
        });
        break;
      case 'sniper':
        // Deafening high-caliber .338/.50 supersonic whip-crack + cavernous concrete echo
        this.playRealisticGunshot({
          crackHz: 2950, crackGain: 1.0, crackDur: 0.046,
          bodyStartHz: 1950, bodyEndHz: 160, bodyGain: 0.95, bodyDur: 0.28,
          thumpStartHz: 152, thumpEndHz: 28, thumpGain: 0.92, thumpDur: 0.24,
          mechDelay: 0.06, mechHz: 1580, mechGain: 0.2,
          tailHz: 680, tailGain: 0.46, tailDur: 0.58, boost,
        });
        break;
      case 'rpg':
        // Heavy rocket launcher backblast concussion + roaring ignition tube whoosh
        this.playRealisticGunshot({
          crackHz: 1200, crackGain: 0.72, crackDur: 0.06,
          bodyStartHz: 880, bodyEndHz: 130, bodyGain: 0.96, bodyDur: 0.42,
          thumpStartHz: 112, thumpEndHz: 24, thumpGain: 0.95, thumpDur: 0.34,
          mechDelay: 0.04, mechHz: 920, mechGain: 0.14,
          tailHz: 420, tailGain: 0.45, tailDur: 0.56, boost,
        });
        break;
      case 'railgun':
        // Violent low-register industrial electromagnetic thunderclap + sub-bass shockwave (dark & heavy)
        this.playRealisticGunshot({
          crackHz: 2150, crackGain: 0.95, crackDur: 0.05,
          bodyStartHz: 1450, bodyEndHz: 140, bodyGain: 0.94, bodyDur: 0.32,
          thumpStartHz: 136, thumpEndHz: 24, thumpGain: 0.96, thumpDur: 0.32,
          mechDelay: 0.05, mechHz: 1180, mechGain: 0.22,
          tailHz: 520, tailGain: 0.42, tailDur: 0.54, boost,
        });
        if (this.shotAudioBudget.recentTimes.length <= 2 && this.canAddSfxVoice('normal')) {
          this.playTone(220, 44, 0.32, 0.24 * boost, 'sawtooth', 'weapons');
        }
        break;
      case 'poopgun':
        this.playPoopCannonFire(boost);
        break;
      case 'chickengun':
        this.playChickenFire(boost);
        break;
      case 'vineboom':
        this.playVineBoom(boost);
        break;
      case 'jupiter2011':
        this.playJupiterFire(boost);
        break;
      default:
        this.playRealisticGunshot({
          crackHz: 2400, crackGain: 0.76, crackDur: 0.028,
          bodyStartHz: 1620, bodyEndHz: 260, bodyGain: 0.68, bodyDur: 0.13,
          thumpStartHz: 160, thumpEndHz: 42, thumpGain: 0.58, thumpDur: 0.095,
          mechDelay: 0.03, mechHz: 2050, mechGain: 0.16,
          tailHz: 680, tailGain: 0.26, tailDur: 0.3, boost,
        });
    }
  }

  private playPoopCannonFire(boost = 1.0): void {
    if (!this.sfxEnabled) return;
    this.init();
    const out = this.getCategoryOutput('weapons');
    if (!this.ctx || !out) return;
    const now = this.ctx.currentTime;
    const plan = evaluateShotAudioPlan(this.shotAudioBudget, now, { minIntervalSec: 0.065 });
    if (!plan.shouldPlay || !this.canAddSfxVoice('critical')) return;
    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    const gainMult = clampSafeAudioParam(boost * plan.gainScale, 0.5, 0.1, 1.4);
    const dur = Math.max(0.08, 0.35 * plan.durScale);
    const tEnd = computeBluetoothSafeRampEnd(t0, dur, 0.05);
    // Hilarious fluttering raspberry / fart oscillator + rubber plunger "THOOP!" pop
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const startPitch = 148 + Math.random() * 28;
    osc.frequency.setValueAtTime(startPitch, t0);
    osc.frequency.exponentialRampToValueAtTime(64, t0 + dur * 0.52);
    osc.frequency.exponentialRampToValueAtTime(42, tEnd);

    // Classic comical flutter modulation (26-34 Hz raspberry wobble)
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(28 + Math.random() * 7, t0);
    lfoGain.gain.setValueAtTime(34, t0);
    lfo.connect(lfoGain).connect(osc.frequency);

    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(340, t0);
    filt.frequency.exponentialRampToValueAtTime(160, t0 + dur * 0.92);
    filt.Q.setValueAtTime(2.6, t0);

    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.26 * gainMult, t0 + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, tEnd);

    osc.connect(filt).connect(gain).connect(out);
    this.attachVoiceCleanup(osc, [lfoGain, filt, gain]);
    this.attachVoiceCleanup(lfo, [], false);
    osc.start(t0);
    lfo.start(t0);
    osc.stop(tEnd + 0.02);
    lfo.stop(tEnd + 0.02);

    // Hollow rubber plunger "THOOP!" pop at launch
    if (plan.activeCount <= 2) {
      this.playTone(170, 520, 0.065, 0.16 * gainMult, 'sine', 'weapons');
    }
    // Wet pressurized sputter noise
    if (plan.includeMech) {
      this.playNoise(0.22 * plan.durScale, 480, 0.16 * gainMult, 'bandpass', 'weapons');
    }
  }

  public playPoopSplat(scale = 1): void {
    if (!this.sfxEnabled) return;
    this.init();
    const out = this.getCategoryOutput('explosions');
    const buf = this.getGunNoiseBuffer();
    if (!this.ctx || !out || !buf) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(1.25, Math.max(0.7, scale));
    // Wet squishy splat-squelch noise sweep (pooled buffer)
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(980, now);
    filt.frequency.exponentialRampToValueAtTime(190, now + 0.25);
    filt.Q.setValueAtTime(3.2, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    src.connect(filt).connect(g).connect(out);
    src.start(now, Math.random() * 0.4, 0.28);

    // Bubbly cartoon squelch bloops
    this.playTone(280, 95, 0.14, 0.22 * vol, 'triangle', 'explosions');
    setTimeout(() => this.playTone(420, 180, 0.08, 0.12 * vol, 'sine', 'explosions'), 55);
  }

  public playToiletFlush(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const out = this.getCategoryOutput('explosions');
    const buf = this.getGunNoiseBuffer();
    if (!this.ctx || !out || !buf) return;
    const now = this.ctx.currentTime;
    // Metallic flush handle clack
    this.playTone(720, 460, 0.055, 0.12, 'square', 'explosions');
    // Swirling toilet flush whoosh sweeping downward then refilling
    const dur = 1.05;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1250, now + 0.04);
    filt.frequency.exponentialRampToValueAtTime(260, now + 0.75);
    filt.frequency.linearRampToValueAtTime(620, now + dur);
    filt.Q.setValueAtTime(2.2, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt).connect(g).connect(out);
    src.start(now + 0.04, 0, dur);
    // Funny final gulping glug!
    setTimeout(() => this.playTone(190, 82, 0.14, 0.14, 'sine', 'explosions'), 640);
  }

  private playChickenFire(boost = 1.0): void {
    if (!this.sfxEnabled) return;
    this.init();
    const out = this.getCategoryOutput('weapons');
    if (!this.ctx || !out) return;
    const now = this.ctx.currentTime;
    const plan = evaluateShotAudioPlan(this.shotAudioBudget, now, { minIntervalSec: 0.065 });
    if (!plan.shouldPlay || !this.canAddSfxVoice('critical')) return;
    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    const gainMult = clampSafeAudioParam(boost * plan.gainScale, 0.5, 0.1, 1.4);
    const dur = Math.max(0.09, 0.46 * plan.durScale);
    const tEnd = computeBluetoothSafeRampEnd(t0, dur, 0.06);
    // Unmistakable screaming rubber chicken "BWWAAAA-AAAUUUGHHH!" nasal formant sweep
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const formant = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const peakPitch = 640 + Math.random() * 140;
    osc.frequency.setValueAtTime(340, t0);
    osc.frequency.exponentialRampToValueAtTime(peakPitch, t0 + dur * 0.15);
    osc.frequency.exponentialRampToValueAtTime(490, t0 + dur * 0.52);
    osc.frequency.exponentialRampToValueAtTime(210, tEnd);

    // Frantic rubber-reed vibrato
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(22 + Math.random() * 6, t0);
    lfoGain.gain.setValueAtTime(26, t0);
    lfo.connect(lfoGain).connect(osc.frequency);

    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1450, t0);
    formant.frequency.exponentialRampToValueAtTime(920, t0 + dur * 0.92);
    formant.Q.setValueAtTime(4.2, t0);

    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.24 * gainMult, t0 + 0.025);
    gain.gain.setValueAtTime(0.22 * gainMult, t0 + dur * 0.48);
    gain.gain.exponentialRampToValueAtTime(0.001, tEnd);

    osc.connect(formant).connect(gain).connect(out);
    this.attachVoiceCleanup(osc, [lfoGain, formant, gain]);
    this.attachVoiceCleanup(lfo, [], false);
    osc.start(t0);
    lfo.start(t0);
    osc.stop(tEnd + 0.02);
    lfo.stop(tEnd + 0.02);

    // Pneumatic launch thump
    if (plan.activeCount <= 2) {
      this.playTone(190, 90, 0.08, 0.15 * gainMult, 'triangle', 'weapons');
    }
  }

  public playChickenImpact(scale = 1): void {
    if (!this.sfxEnabled) return;
    const vol = Math.min(1.25, Math.max(0.7, scale));
    // Comedic rubber-chicken honk + feather burst pop!
    this.playTone(540, 290, 0.14, 0.2 * vol, 'sawtooth', 'explosions');
    setTimeout(() => this.playTone(720, 460, 0.09, 0.14 * vol, 'square', 'explosions'), 45);
    this.playNoise(0.2, 1900, 0.2 * vol, 'bandpass', 'explosions');
  }

  public playChickenReload(): void {
    if (!this.sfxEnabled) return;
    // Double rubber-chicken squeeze squeak!
    this.playTone(420, 760, 0.09, 0.14, 'sawtooth', 'weapons');
    setTimeout(() => this.playTone(740, 380, 0.14, 0.14, 'sawtooth', 'weapons'), 140);
  }

  public playVineBoom(boost = 1.0): void {
    if (!this.sfxEnabled) return;
    this.init();
    const out = this.getCategoryOutput('weapons');
    if (!this.ctx || !out) return;
    const now = this.ctx.currentTime;
    const plan = evaluateShotAudioPlan(this.shotAudioBudget, now, { minIntervalSec: 0.085 });
    if (!plan.shouldPlay || !this.canAddSfxVoice('critical')) return;
    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    const gainMult = clampSafeAudioParam(boost * plan.gainScale, 0.5, 0.1, 1.4);
    const subDur = Math.max(0.12, 0.78 * plan.durScale);
    const subEnd = computeBluetoothSafeRampEnd(t0, subDur, 0.08);
    // Iconic ear-rattling VINE BOOM sub-bass drop + metallic slap transient!
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(148, t0);
    sub.frequency.exponentialRampToValueAtTime(52, t0 + Math.min(0.14, subDur * 0.2));
    sub.frequency.exponentialRampToValueAtTime(28, subEnd);
    subGain.gain.setValueAtTime(0.001, t0);
    subGain.gain.linearRampToValueAtTime(0.32 * gainMult, t0 + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.001, subEnd);
    sub.connect(subGain).connect(out);
    this.attachVoiceCleanup(sub, [subGain]);
    sub.start(t0);
    sub.stop(subEnd + 0.02);

    // Overdriven bass punch layer
    const punchDur = Math.max(0.08, 0.42 * plan.durScale);
    const punchEnd = computeBluetoothSafeRampEnd(t0, punchDur, 0.05);
    const punch = this.ctx.createOscillator();
    const punchFilt = this.ctx.createBiquadFilter();
    const punchGain = this.ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(210, t0);
    punch.frequency.exponentialRampToValueAtTime(42, punchEnd);
    punchFilt.type = 'lowpass';
    punchFilt.frequency.setValueAtTime(520, t0);
    punchFilt.frequency.exponentialRampToValueAtTime(110, punchEnd);
    punchGain.gain.setValueAtTime(0.001, t0);
    punchGain.gain.linearRampToValueAtTime(0.24 * gainMult, t0 + 0.006);
    punchGain.gain.exponentialRampToValueAtTime(0.001, punchEnd);
    punch.connect(punchFilt).connect(punchGain).connect(out);
    this.attachVoiceCleanup(punch, [punchFilt, punchGain]);
    punch.start(t0);
    punch.stop(punchEnd + 0.02);

    // Crisp slap transient + booming lowpass noise tail
    if (plan.includeTail) {
      this.playNoise(0.42 * plan.tailDurScale, 220, 0.22 * gainMult * plan.tailGainScale, 'lowpass', 'weapons');
    }
    if (plan.activeCount <= 2) {
      this.playTone(880, 140, 0.045, 0.13 * gainMult, 'square', 'weapons');
    }
  }

  public playVineBoomReload(): void {
    if (!this.sfxEnabled) return;
    // Comedic DJ record-scratch zip!
    this.playTone(260, 1280, 0.08, 0.14, 'sawtooth', 'weapons');
    setTimeout(() => this.playTone(1240, 220, 0.11, 0.15, 'sawtooth', 'weapons'), 95);
    setTimeout(() => this.playTone(160, 62, 0.16, 0.18, 'sine', 'weapons'), 210);
  }

  private playJupiterFire(boost = 1.0): void {
    if (!this.sfxEnabled) return;
    this.init();
    const out = this.getCategoryOutput('weapons');
    if (!this.ctx || !out) return;
    const now = this.ctx.currentTime;
    const plan = evaluateShotAudioPlan(this.shotAudioBudget, now, { minIntervalSec: 0.075 });
    if (!plan.shouldPlay || !this.canAddSfxVoice('critical')) return;
    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    const gainMult = clampSafeAudioParam(boost * plan.gainScale, 0.5, 0.1, 1.4);
    const dur = Math.max(0.1, 0.46 * plan.durScale);
    const tEnd = computeBluetoothSafeRampEnd(t0, dur, 0.06);
    // Eerie analog-horror "2011 Jupiter Incident" cosmic horn + VHS warble!
    const horn1 = this.ctx.createOscillator();
    const horn2 = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    horn1.type = 'sawtooth';
    horn2.type = 'sawtooth';
    horn1.frequency.setValueAtTime(110, t0);
    horn1.frequency.exponentialRampToValueAtTime(68, tEnd);
    horn2.frequency.setValueAtTime(115.5, t0); // dissonant detune for eerie cosmic vibe
    horn2.frequency.exponentialRampToValueAtTime(71.5, tEnd);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1100, t0);
    filt.frequency.exponentialRampToValueAtTime(240, tEnd);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.22 * gainMult, t0 + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, tEnd);
    horn1.connect(filt);
    horn2.connect(filt);
    filt.connect(gain).connect(out);
    this.attachVoiceCleanup(horn1, [filt, gain]);
    this.attachVoiceCleanup(horn2, [], false);
    horn1.start(t0);
    horn2.start(t0);
    horn1.stop(tEnd + 0.02);
    horn2.stop(tEnd + 0.02);

    // VHS static ping
    if (plan.includeMech) {
      this.playNoise(0.24 * plan.durScale, 2600, 0.13 * gainMult, 'bandpass', 'weapons');
    }
    if (plan.activeCount <= 2) {
      this.playTone(1320, 440, 0.18 * plan.durScale, 0.09 * gainMult, 'sine', 'weapons');
    }
  }

  public playJupiterImpact(scale = 1): void {
    if (!this.sfxEnabled) return;
    const vol = Math.min(1.3, Math.max(0.75, scale));
    // Giant gravity-anomaly BWAAAHM + eerie VHS glitch chime
    this.playTone(92, 26, 0.65, 0.34 * vol, 'sawtooth', 'explosions');
    this.playTone(97, 29, 0.62, 0.24 * vol, 'triangle', 'explosions');
    this.playNoise(0.5, 320, 0.3 * vol, 'lowpass', 'explosions');
    setTimeout(() => this.playTone(1480, 620, 0.2, 0.12 * vol, 'square', 'explosions'), 80);
  }

  public playJupiterReload(): void {
    if (!this.sfxEnabled) return;
    // Retro VHS tape rewind whir + lock clunk
    this.playTone(320, 1450, 0.22, 0.12, 'sawtooth', 'weapons');
    setTimeout(() => this.playTone(1450, 480, 0.18, 0.11, 'triangle', 'weapons'), 230);
    setTimeout(() => this.playTone(220, 110, 0.09, 0.14, 'square', 'weapons'), 430);
  }

  /** Helper: schedule a short metallic click/clack or mechanical impact at an exact AudioContext timestamp */
  private scheduleMechHit(
    out: AudioNode,
    t: number,
    noiseHz: number,
    noiseQ: number,
    noiseGain: number,
    noiseDur: number,
    bodyStartHz = 0,
    bodyEndHz = 0,
    bodyGain = 0,
    bodyDur = 0.04,
    filterType: BiquadFilterType = 'bandpass',
    countVoice = true
  ): void {
    const ctx = this.ctx;
    const buf = this.getGunNoiseBuffer();
    if (!ctx || !buf || (countVoice && !this.canAddSfxVoice('normal'))) return;
    const t0 = Math.max(computeLookaheadTime(ctx.currentTime, SHOT_LOOKAHEAD_SEC), t);
    const nDur = Math.max(0.016, noiseDur);
    const nEnd = computeBluetoothSafeRampEnd(t0, nDur, 0.016);
    const jitter = 0.96 + Math.random() * 0.08;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(clampSafeAudioParam(noiseHz * jitter, 1000, 40, 10000), t0);
    if (filterType === 'bandpass') filt.Q.setValueAtTime(clampSafeAudioParam(noiseQ, 1.5, 0.3, 12), t0);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0005, t0);
    ng.gain.linearRampToValueAtTime(
      clampSafeAudioParam(noiseGain, 0.08, 0.001, 0.7),
      t0 + Math.min(0.005, nDur * 0.25)
    );
    ng.gain.exponentialRampToValueAtTime(0.0005, nEnd);
    src.connect(filt).connect(ng).connect(out);
    this.attachVoiceCleanup(src, [filt, ng], countVoice, nEnd + 0.02);
    src.start(t0, Math.random() * 0.65, nDur + 0.02);

    if (bodyGain > 0.001 && bodyStartHz > 20) {
      const bDur = Math.max(0.018, bodyDur);
      const bEnd = computeBluetoothSafeRampEnd(t0, bDur, 0.018);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(clampSafeAudioParam(bodyStartHz * jitter, 120, 24, 2400), t0);
      osc.frequency.exponentialRampToValueAtTime(clampSafeAudioParam(bodyEndHz, 40, 24, 1200), bEnd);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0005, t0);
      bg.gain.linearRampToValueAtTime(clampSafeAudioParam(bodyGain, 0.08, 0.001, 0.7), t0 + 0.005);
      bg.gain.exponentialRampToValueAtTime(0.0005, bEnd);
      osc.connect(bg).connect(out);
      this.attachVoiceCleanup(osc, [bg], false);
      osc.start(t0);
      osc.stop(bEnd + 0.02);
    }
  }

  /** Helper: schedule a friction/slide/scrape sweep (e.g., magazine sliding in well, bolt rail, hinge drag) */
  private scheduleMechScrape(
    out: AudioNode,
    t: number,
    startHz: number,
    endHz: number,
    q: number,
    gain: number,
    dur: number,
    countVoice = true
  ): void {
    const ctx = this.ctx;
    const buf = this.getGunNoiseBuffer();
    if (!ctx || !buf || (countVoice && !this.canAddSfxVoice('normal'))) return;
    const t0 = Math.max(computeLookaheadTime(ctx.currentTime, SHOT_LOOKAHEAD_SEC), t);
    const sDur = Math.max(0.025, dur);
    const sEnd = computeBluetoothSafeRampEnd(t0, sDur, 0.025);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(clampSafeAudioParam(startHz, 800, 50, 9000), t0);
    filt.frequency.exponentialRampToValueAtTime(clampSafeAudioParam(endHz, 300, 60, 9000), sEnd);
    filt.Q.setValueAtTime(clampSafeAudioParam(q, 2.0, 0.3, 12), t0);
    const g = ctx.createGain();
    const safeGain = clampSafeAudioParam(gain, 0.1, 0.001, 0.7);
    g.gain.setValueAtTime(0.0005, t0);
    g.gain.linearRampToValueAtTime(safeGain, t0 + sDur * 0.22);
    g.gain.setValueAtTime(safeGain * 0.85, t0 + sDur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0005, sEnd);
    src.connect(filt).connect(g).connect(out);
    this.attachVoiceCleanup(src, [filt, g], countVoice, sEnd + 0.02);
    src.start(t0, Math.random() * 0.55, sDur + 0.02);
  }

  /** Helper: schedule a cancelable reload stage using reloadToken so weapon switches cancel remaining stages cleanly */
  private scheduleReloadStage(token: number, delayMs: number, fn: () => void): void {
    if (typeof window === 'undefined') return;
    if (delayMs <= 0) {
      if (this.reloadToken === token && this.sfxEnabled) fn();
      return;
    }
    const id = window.setTimeout(() => {
      if (this.reloadToken !== token || !this.sfxEnabled) return;
      fn();
    }, Math.max(0, Math.round(delayMs)));
    this.reloadTimers.push(id);
  }

  public cancelReload(): void {
    this.reloadToken++;
    if (this.reloadTimers.length > 0) {
      for (let i = 0; i < this.reloadTimers.length; i++) {
        clearTimeout(this.reloadTimers[i]);
      }
      this.reloadTimers.length = 0;
    }
  }

  public playHit(isHeadshot = false): void {
    // Headshot chime stays removed per user request; body hits use a realistic ballistic flesh/cloth impact thud
    if (isHeadshot || !this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('explosions');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Coalesce multi-pellet shotgun / rapid burst hits within 62ms so they never stack amplitude spikes during auto fire
    if (!checkCooldownGate(this.lastHitAudioTime, now, 0.062)) return;
    if (!this.canAddSfxVoice('normal')) return;
    this.lastHitAudioTime = now;
    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    // Wet soft-tissue slap + dull chest impact thud
    this.scheduleMechHit(out, t0, 620, 1.3, 0.085, 0.038, 128, 44, 0.08, 0.062, 'bandpass', true);
    this.scheduleMechHit(out, t0 + 0.006, 1850, 2.1, 0.035, 0.022, 0, 0, 0, 0.02, 'bandpass', false);
  }

  /** Realistic tactical weapon draw / holster sling handling + steel receiver click */
  public playWeaponDraw(weaponId?: WeaponId): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('weapons');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const heavy =
      weaponId === 'lmg' ||
      weaponId === 'rpg' ||
      weaponId === 'sniper' ||
      weaponId === 'railgun' ||
      weaponId === 'shotgun' ||
      weaponId === 'autoshotgun';
    const light = weaponId === 'p17' || weaponId === 'smg';
    // 1. Tactical nylon sling / leather holster fabric rustle
    this.scheduleMechScrape(out, now, heavy ? 540 : 880, heavy ? 320 : 520, 1.1, heavy ? 0.13 : 0.09, heavy ? 0.13 : 0.085);
    // 2. Crisp steel safety/receiver handling settle clack
    this.scheduleMechHit(
      out,
      now + (heavy ? 0.09 : 0.055),
      light ? 2450 : heavy ? 1450 : 1950,
      3.8,
      heavy ? 0.16 : 0.12,
      0.032,
      heavy ? 145 : 210,
      heavy ? 62 : 95,
      heavy ? 0.12 : 0.075,
      0.045
    );
  }

  /**
   * Hyper-realistic weapon-class-specific multi-stage reload foley synchronized to actual reload duration:
   * - Pistols (p17, deagle): mag release -> hollow mag drop -> mag insert & palm seat -> crisp slide release snap
   * - Rifles / Carbine / SMG: paddle release -> rock-out mag -> magwell slide & slap -> charging handle rack & bolt slam
   * - Pump Shotgun: brass 12-gauge shells thumbing into loading gate -> heavy twin-bar pump rack-back & rack-forward
   * - Auto Shotgun: heavy drum release -> heavy drum lock-in -> heavy bolt handle rack
   * - Bolt-Action Sniper: box-mag drop -> steel mag lock -> 4-stage precision steel bolt lift/pull/push/lock
   * - LMG: feed-tray top cover lift -> ammo box swap -> brass belt links clinking -> top cover slam & charge
   * - RPG: safety pin & back-tube check -> warhead slide deep into tube -> mechanical detent lock clunk
   * - Railgun: thermal vent hiss -> depleted capacitor cell eject -> heavy cell magnetic lock -> low coil prime hum
   */
  public playReload(weaponId?: WeaponId, reloadDurationSec?: number): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('weapons');
    if (!ctx || !out) return;

    this.cancelReload();
    const token = this.reloadToken;
    const totalMs = Math.max(650, Math.min(4200, Math.round((reloadDurationSec ?? 1.45) * 1000)));
    const id: WeaponId = weaponId ?? 'carbine';

    const withOut = (fn: (c: AudioContext, dest: AudioNode, now: number) => void) => {
      const c = this.ctx;
      const dest = this.getSfxOutput('weapons');
      if (!c || !dest) return;
      fn(c, dest, c.currentTime);
    };

    if (id === 'p17' || id === 'deagle') {
      const heavyMag = id === 'deagle';
      // Stage 1: Mag catch click + mag sliding free from grip
      this.scheduleReloadStage(token, totalMs * 0.04, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechHit(dest, now, heavyMag ? 2050 : 2550, 4.5, 0.16, 0.022, 240, 110, 0.08, 0.03);
          this.scheduleMechScrape(dest, now + 0.025, 1350, 720, 2.2, 0.1, 0.1);
        })
      );
      // Stage 2: Fresh steel mag sliding up grip + firm palm heel seat
      this.scheduleReloadStage(token, totalMs * 0.46, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechScrape(dest, now, 780, 1480, 2.4, 0.11, 0.095);
          this.scheduleMechHit(
            dest,
            now + 0.085,
            heavyMag ? 1580 : 1920,
            3.2,
            heavyMag ? 0.24 : 0.2,
            0.038,
            heavyMag ? 155 : 185,
            heavyMag ? 62 : 78,
            heavyMag ? 0.18 : 0.14,
            0.055
          );
        })
      );
      // Stage 3: Crisp steel slide-stop snap slamming slide forward into battery
      this.scheduleReloadStage(token, totalMs * 0.78, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechScrape(dest, now, 1850, 2550, 3.6, 0.13, 0.048);
          this.scheduleMechHit(
            dest,
            now + 0.042,
            heavyMag ? 2150 : 2650,
            4.2,
            heavyMag ? 0.28 : 0.24,
            0.035,
            heavyMag ? 220 : 280,
            heavyMag ? 84 : 115,
            heavyMag ? 0.2 : 0.16,
            0.052
          );
        })
      );
      return;
    }

    if (id === 'shotgun') {
      // Stage 1..3: Rhythmic 12-gauge shells thumbing past steel shell-latch into tubular magazine
      const shellCount = totalMs > 1800 ? 4 : 3;
      for (let i = 0; i < shellCount; i++) {
        const at = totalMs * (0.1 + i * (0.52 / shellCount));
        this.scheduleReloadStage(token, at, () =>
          withOut((_c, dest, now) => {
            this.scheduleMechScrape(dest, now, 1050, 1680, 2.8, 0.11, 0.065);
            this.scheduleMechHit(dest, now + 0.055, 2250, 4.6, 0.2, 0.028, 210, 92, 0.11, 0.04);
          })
        );
      }
      // Final Stage: Iconic heavy twin-bar pump-action CHICK-CHACK!
      this.scheduleReloadStage(token, totalMs * 0.76, () =>
        withOut((_c, dest, now) => {
          // Pump pull back
          this.scheduleMechScrape(dest, now, 1280, 1980, 2.8, 0.18, 0.075);
          this.scheduleMechHit(dest, now + 0.06, 1780, 3.5, 0.26, 0.036, 168, 72, 0.18, 0.055);
          // Pump slam forward
          this.scheduleMechScrape(dest, now + 0.14, 1850, 1250, 2.6, 0.17, 0.07);
          this.scheduleMechHit(dest, now + 0.195, 2150, 3.9, 0.3, 0.042, 195, 76, 0.22, 0.062);
        })
      );
      return;
    }

    if (id === 'sniper') {
      // Stage 1: Heavy steel box magazine latch + drop
      this.scheduleReloadStage(token, totalMs * 0.06, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechHit(dest, now, 1820, 4.0, 0.18, 0.03, 185, 78, 0.12, 0.045);
          this.scheduleMechScrape(dest, now + 0.03, 1180, 640, 2.4, 0.12, 0.12);
        })
      );
      // Stage 2: Precision steel mag insert & lock
      this.scheduleReloadStage(token, totalMs * 0.44, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechScrape(dest, now, 680, 1380, 2.6, 0.12, 0.1);
          this.scheduleMechHit(dest, now + 0.095, 1620, 3.4, 0.26, 0.045, 148, 56, 0.2, 0.068);
        })
      );
      // Stage 3: Precision steel bolt-action cycle (lift -> pull back -> push forward -> lock down)
      this.scheduleReloadStage(token, totalMs * 0.72, () =>
        withOut((_c, dest, now) => {
          // Lift & pull back
          this.scheduleMechHit(dest, now, 2450, 4.8, 0.2, 0.024, 240, 120, 0.1, 0.032);
          this.scheduleMechScrape(dest, now + 0.035, 1650, 2350, 3.6, 0.15, 0.09);
          // Push forward & lock down
          this.scheduleMechScrape(dest, now + 0.16, 2200, 1520, 3.4, 0.15, 0.09);
          this.scheduleMechHit(dest, now + 0.245, 1980, 4.2, 0.28, 0.04, 185, 74, 0.2, 0.058);
        })
      );
      return;
    }

    if (id === 'lmg') {
      // Stage 1: Heavy feed-tray top cover latch & lift
      this.scheduleReloadStage(token, totalMs * 0.05, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechHit(dest, now, 1680, 3.6, 0.22, 0.036, 165, 68, 0.16, 0.055);
          this.scheduleMechScrape(dest, now + 0.04, 920, 1520, 2.8, 0.14, 0.11);
        })
      );
      // Stage 2: Heavy 100-round ammo box unlatch & fresh box slam-lock
      this.scheduleReloadStage(token, totalMs * 0.34, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechHit(dest, now, 980, 2.2, 0.22, 0.052, 128, 48, 0.2, 0.075);
          this.scheduleMechHit(dest, now + 0.22, 1280, 2.6, 0.28, 0.055, 145, 52, 0.24, 0.08);
        })
      );
      // Stage 3: Brass cartridge belt links clinking onto steel feed tray
      this.scheduleReloadStage(token, totalMs * 0.6, () =>
        withOut((_c, dest, now) => {
          for (let k = 0; k < 4; k++) {
            this.scheduleMechHit(dest, now + k * 0.042, 2400 + k * 140, 5.2, 0.13, 0.022, 320, 190, 0.06, 0.025);
          }
        })
      );
      // Stage 4: Heavy steel top-cover slam shut + heavy bolt rack
      this.scheduleReloadStage(token, totalMs * 0.8, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechHit(dest, now, 1380, 2.8, 0.3, 0.048, 152, 54, 0.24, 0.075);
          this.scheduleMechScrape(dest, now + 0.11, 1420, 2120, 3.2, 0.16, 0.08);
          this.scheduleMechHit(dest, now + 0.185, 1920, 3.8, 0.28, 0.042, 178, 68, 0.2, 0.062);
        })
      );
      return;
    }

    if (id === 'rpg') {
      // Stage 1: Heavy steel tube handling & safety check
      this.scheduleReloadStage(token, totalMs * 0.08, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechHit(dest, now, 1420, 3.2, 0.18, 0.036, 140, 62, 0.14, 0.055);
        })
      );
      // Stage 2: Rocket warhead sliding smoothly deep inside hollow steel launch tube
      this.scheduleReloadStage(token, totalMs * 0.42, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechScrape(dest, now, 620, 340, 3.8, 0.2, 0.26);
          this.scheduleMechHit(dest, now + 0.25, 920, 2.4, 0.26, 0.055, 118, 42, 0.24, 0.09);
        })
      );
      // Stage 3: Mechanical warhead detent twist-lock + hammer cock click
      this.scheduleReloadStage(token, totalMs * 0.8, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechHit(dest, now, 1780, 4.2, 0.22, 0.032, 185, 78, 0.16, 0.048);
          this.scheduleMechHit(dest, now + 0.08, 2280, 4.6, 0.18, 0.025, 220, 105, 0.12, 0.038);
        })
      );
      return;
    }

    if (id === 'railgun') {
      // Stage 1: Thermal steam vent hiss + depleted capacitor cartridge eject
      this.scheduleReloadStage(token, totalMs * 0.06, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechScrape(dest, now, 1850, 680, 1.4, 0.18, 0.2);
          this.scheduleMechHit(dest, now + 0.05, 1380, 3.0, 0.22, 0.042, 135, 52, 0.18, 0.065);
        })
      );
      // Stage 2: Fresh heavy magnetic cell slam-lock into rail housing
      this.scheduleReloadStage(token, totalMs * 0.48, () =>
        withOut((_c, dest, now) => {
          this.scheduleMechScrape(dest, now, 580, 1120, 2.6, 0.15, 0.12);
          this.scheduleMechHit(dest, now + 0.11, 1480, 3.2, 0.28, 0.048, 128, 46, 0.24, 0.085);
        })
      );
      // Stage 3: Dark low-register electromagnetic coil prime hum (strictly low industrial bass, never high-pitched)
      this.scheduleReloadStage(token, totalMs * 0.74, () =>
        withOut((c, dest, now) => {
          const hum = c.createOscillator();
          const filt = c.createBiquadFilter();
          const g = c.createGain();
          hum.type = 'sawtooth';
          hum.frequency.setValueAtTime(52, now);
          hum.frequency.exponentialRampToValueAtTime(118, now + 0.28);
          filt.type = 'lowpass';
          filt.frequency.setValueAtTime(240, now);
          filt.Q.setValueAtTime(2.6, now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.16, now + 0.18);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
          hum.connect(filt).connect(g).connect(dest);
          hum.start(now);
          hum.stop(now + 0.36);
          this.scheduleMechHit(dest, now + 0.24, 1950, 4.0, 0.2, 0.032, 175, 76, 0.14, 0.05);
        })
      );
      return;
    }

    // Default Rifles / Carbine / SMG / Auto-Shotgun: full 3-stage tactical firearm reload
    const heavy = id === 'rifle' || id === 'autoshotgun';
    // Stage 1: Mag release button clack + empty mag sliding/rocking out
    this.scheduleReloadStage(token, totalMs * 0.06, () =>
      withOut((_c, dest, now) => {
        this.scheduleMechHit(dest, now, heavy ? 1720 : 2150, 4.0, 0.18, 0.026, heavy ? 168 : 205, 78, 0.11, 0.04);
        this.scheduleMechScrape(dest, now + 0.025, 1220, 620, 2.2, 0.12, 0.11);
      })
    );
    // Stage 2: Fresh magazine scraping into magwell + firm tactical slap seat
    this.scheduleReloadStage(token, totalMs * 0.48, () =>
      withOut((_c, dest, now) => {
        this.scheduleMechScrape(dest, now, 740, 1460, 2.4, 0.13, 0.095);
        this.scheduleMechHit(
          dest,
          now + 0.088,
          heavy ? 1420 : 1780,
          3.2,
          heavy ? 0.26 : 0.22,
          0.042,
          heavy ? 148 : 176,
          heavy ? 54 : 68,
          heavy ? 0.22 : 0.17,
          0.065
        );
      })
    );
    // Stage 3: Charging-handle pull back + heavy steel bolt-carrier slamming into battery
    this.scheduleReloadStage(token, totalMs * 0.78, () =>
      withOut((_c, dest, now) => {
        this.scheduleMechScrape(dest, now, 1520, 2240, 3.2, 0.15, 0.068);
        this.scheduleMechHit(dest, now + 0.055, heavy ? 1850 : 2250, 3.8, 0.22, 0.03, 170, 82, 0.14, 0.045);
        this.scheduleMechHit(
          dest,
          now + 0.125,
          heavy ? 1980 : 2420,
          4.1,
          heavy ? 0.3 : 0.26,
          0.04,
          heavy ? 210 : 245,
          heavy ? 76 : 95,
          heavy ? 0.22 : 0.18,
          0.058
        );
      })
    );
  }

  public playDryFire(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('weapons');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Crisp hardened-steel firing-pin hammer snap + empty breech resonance
    this.scheduleMechHit(out, now, 2850, 5.2, 0.2, 0.018, 320, 125, 0.1, 0.024);
    this.scheduleMechHit(out, now + 0.012, 1680, 3.6, 0.09, 0.022, 165, 74, 0.06, 0.03);
  }

  /**
   * 5-layer physically modeled explosive detonation:
   * 1) Instantaneous supersonic shockwave CRACK through soft-clipper
   * 2) Expanding incandescent fireball roar sweeping dramatically down in frequency
   * 3) Chest-crushing sub-bass pressure concussion
   * 4) Staggered concrete/metal shrapnel & rubble debris clatters
   * 5) Dark subterranean corridor rolling reverberation tail
   */
  public playExplosion(scale = 1, kind: ExplosionSoundKind = 'frag'): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('explosions');
    const noiseBuf = this.getGunNoiseBuffer();
    if (!ctx || !out || !noiseBuf || !this.canAddSfxVoice('critical')) return;

    const now = ctx.currentTime;
    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    const s = Math.max(0.45, Math.min(1.65, scale));
    const heavyScale = kind === 'rpg' || kind === 'c4' ? 1.18 : kind === 'breach' ? 0.88 : 1.0;
    const baseDebris = kind === 'breach' ? 6 : Math.min(6, Math.max(3, Math.round(3 + s * 2)));
    const expPlan = evaluateExplosionAudioPlan(this.explosionAudioBudget, now, baseDebris);
    const intensity = clampSafeAudioParam(Math.min(1.55, s * heavyScale) * expPlan.gainScale, 0.7, 0.15, 1.55);
    const noiseOff = Math.random() * 0.45;
    const shaperOut = this.explosionsInputNode ?? this.explosionsShaper ?? out;

    // 1. Instantaneous supersonic blast-wave CRACK (0–45ms)
    const crackDur = 0.055 * Math.min(1.3, s * heavyScale);
    const crackEnd = computeBluetoothSafeRampEnd(t0, crackDur, 0.025);
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = noiseBuf;
    const crackFilt = ctx.createBiquadFilter();
    crackFilt.type = 'bandpass';
    crackFilt.frequency.setValueAtTime(kind === 'breach' ? 1450 : 2150, t0);
    crackFilt.Q.setValueAtTime(0.75, t0);
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.0005, t0);
    crackGain.gain.linearRampToValueAtTime(0.66 * intensity, t0 + 0.0055);
    crackGain.gain.exponentialRampToValueAtTime(0.0008, crackEnd);
    crackSrc.connect(crackFilt).connect(crackGain).connect(shaperOut);
    this.attachVoiceCleanup(crackSrc, [crackFilt, crackGain], false);
    crackSrc.start(t0, noiseOff, Math.max(0.06, crackDur + 0.02));

    // 2. Expanding dense fireball pressure roar (sweeping 1180Hz -> 82Hz)
    const roarDur = (kind === 'rpg' || kind === 'c4' ? 0.92 : kind === 'breach' ? 0.48 : 0.72) * Math.min(1.35, 0.75 + s * 0.35) * expPlan.durScale;
    const roarEnd = computeBluetoothSafeRampEnd(t0, roarDur, 0.08);
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = noiseBuf;
    roarSrc.loop = roarDur > 1.1;
    const roarFilt = ctx.createBiquadFilter();
    roarFilt.type = 'lowpass';
    roarFilt.frequency.setValueAtTime(kind === 'emp' ? 1650 : 1180, t0);
    roarFilt.frequency.exponentialRampToValueAtTime(kind === 'breach' ? 125 : 82, roarEnd);
    roarFilt.Q.setValueAtTime(1.4, t0);
    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.0005, t0);
    roarGain.gain.linearRampToValueAtTime(0.62 * intensity, t0 + 0.012);
    roarGain.gain.setValueAtTime(0.42 * intensity, t0 + roarDur * 0.22);
    roarGain.gain.exponentialRampToValueAtTime(0.0008, roarEnd);
    roarSrc.connect(roarFilt).connect(roarGain).connect(shaperOut);
    this.attachVoiceCleanup(roarSrc, [roarFilt, roarGain], true, roarEnd + 0.04);
    roarSrc.start(t0, (noiseOff + 0.28) % 0.7, roarDur + 0.04);

    // 3. Chest-crushing sub-bass shockwave concussion (110Hz -> 21Hz)
    const subDur = (kind === 'breach' ? 0.38 : 0.68) * Math.min(1.35, 0.78 + s * 0.3) * expPlan.durScale;
    const subEnd = computeBluetoothSafeRampEnd(t0, subDur, 0.08);
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(kind === 'rpg' || kind === 'c4' ? 102 : 118, t0);
    subOsc.frequency.exponentialRampToValueAtTime(38, t0 + 0.095);
    subOsc.frequency.exponentialRampToValueAtTime(21, subEnd);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0005, t0);
    subGain.gain.linearRampToValueAtTime(0.7 * intensity, t0 + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0008, subEnd);
    subOsc.connect(subGain).connect(shaperOut);
    this.attachVoiceCleanup(subOsc, [subGain], false);
    subOsc.start(t0);
    subOsc.stop(subEnd + 0.03);

    // Harmonic rumble warmth underneath sub wave
    if (expPlan.activeCount < 2) {
      const rumbleOsc = ctx.createOscillator();
      rumbleOsc.type = 'triangle';
      rumbleOsc.frequency.setValueAtTime(76, t0);
      rumbleOsc.frequency.exponentialRampToValueAtTime(24, t0 + subDur * 0.9);
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.0005, t0);
      rumbleGain.gain.linearRampToValueAtTime(0.28 * intensity, t0 + 0.008);
      rumbleGain.gain.exponentialRampToValueAtTime(0.0008, t0 + subDur * 0.92);
      rumbleOsc.connect(rumbleGain).connect(shaperOut);
      this.attachVoiceCleanup(rumbleOsc, [rumbleGain], false);
      rumbleOsc.start(t0);
      rumbleOsc.stop(subEnd + 0.02);
    }

    // 3b. Kind-specific signature acoustic physical layer
    if (kind === 'barrel') {
      // Violent ruptured steel oil-drum metallic tear clang
      this.scheduleMechHit(out, t0 + 0.015, 780, 4.2, 0.3 * intensity, 0.18, 290, 118, 0.22 * intensity, 0.24, 'bandpass', false);
    } else if (kind === 'emp') {
      // Heavy transformer capacitor collapse & high-voltage arc discharge (strictly dark low-mid)
      const arc = ctx.createOscillator();
      arc.type = 'sawtooth';
      arc.frequency.setValueAtTime(195, t0);
      arc.frequency.exponentialRampToValueAtTime(34, t0 + 0.45);
      const af = ctx.createBiquadFilter();
      af.type = 'lowpass';
      af.frequency.setValueAtTime(640, t0);
      af.frequency.exponentialRampToValueAtTime(95, t0 + 0.45);
      const ag = ctx.createGain();
      ag.gain.setValueAtTime(0.0005, t0);
      ag.gain.linearRampToValueAtTime(0.32 * intensity, t0 + 0.006);
      ag.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.48);
      arc.connect(af).connect(ag).connect(shaperOut);
      this.attachVoiceCleanup(arc, [af, ag], false);
      arc.start(t0);
      arc.stop(t0 + 0.5);
    }

    // 4. Staggered flying shrapnel / concrete rubble / wood-steel debris clatters
    const debrisCount = expPlan.debrisLimit;
    for (let i = 0; i < debrisCount; i++) {
      const dtAt = t0 + 0.075 + i * 0.068 + Math.random() * 0.045;
      const dHz = kind === 'breach' ? 880 + Math.random() * 920 : 1250 + Math.random() * 1650;
      const dGain = (0.14 - i * 0.014) * Math.min(1.2, intensity);
      this.scheduleMechHit(out, dtAt, dHz, 2.8 + Math.random() * 2.2, Math.max(0.03, dGain), 0.028 + Math.random() * 0.025, 0, 0, 0, 0.04, 'bandpass', false);
    }

    // 5. Rolling dark concrete corridor blast echo tail
    if (expPlan.includeTail) {
      const tailAt = t0 + 0.055;
      const tailDur = Math.min(1.35, 0.65 + intensity * 0.42) * expPlan.durScale;
      const tailEnd = computeBluetoothSafeRampEnd(tailAt, tailDur, 0.08);
      const tailSrc = ctx.createBufferSource();
      tailSrc.buffer = noiseBuf;
      const tailFilt = ctx.createBiquadFilter();
      tailFilt.type = 'lowpass';
      tailFilt.frequency.setValueAtTime(360, tailAt);
      tailFilt.frequency.exponentialRampToValueAtTime(75, tailEnd);
      const tailGain = ctx.createGain();
      tailGain.gain.setValueAtTime(0.0005, tailAt);
      tailGain.gain.linearRampToValueAtTime(0.32 * intensity, tailAt + 0.06);
      tailGain.gain.exponentialRampToValueAtTime(0.0008, tailEnd);
      tailSrc.connect(tailFilt).connect(tailGain).connect(out);
      this.attachVoiceCleanup(tailSrc, [tailFilt, tailGain], false);
      tailSrc.start(tailAt, (noiseOff + 0.14) % 0.6, tailDur + 0.04);
    }
  }

  /** Helper for ominous low-register detuned horror brass/metal stingers (zero high-pitched chimes!) */
  private playDarkHorrorStinger(
    f1: number,
    f2: number,
    endMult: number,
    dur: number,
    vol: number,
    cutoffHz = 320,
    category: Exclude<SubAudioCategory, 'music'> = 'ui'
  ): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput(category);
    if (!ctx || !out || !this.canAddSfxVoice('normal')) return;
    const t0 = computeLookaheadTime(ctx.currentTime, SHOT_LOOKAHEAD_SEC);
    const sDur = Math.max(0.08, dur);
    const tEnd = computeBluetoothSafeRampEnd(t0, sDur, 0.08);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(f1, t0);
    osc1.frequency.exponentialRampToValueAtTime(Math.max(24, f1 * endMult), tEnd);
    osc2.frequency.setValueAtTime(f2, t0);
    osc2.frequency.exponentialRampToValueAtTime(Math.max(24, f2 * endMult), tEnd);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoffHz, t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(70, cutoffHz * 0.38), tEnd);
    filt.Q.setValueAtTime(2.6, t0);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(clampSafeAudioParam(vol, 0.16, 0.001, 0.6), t0 + 0.028);
    gain.gain.exponentialRampToValueAtTime(0.001, tEnd);
    osc1.connect(filt);
    osc2.connect(filt);
    filt.connect(gain).connect(out);
    this.attachVoiceCleanup(osc1, [filt, gain]);
    this.attachVoiceCleanup(osc2, [], false);
    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(tEnd + 0.03);
    osc2.stop(tEnd + 0.03);
  }

  public playPowerup(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('ui');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Physical heavy armory steel vault latch + deep dark orchestral brass dread chord (never high-pitched)
    this.scheduleMechHit(out, now, 1180, 3.4, 0.22, 0.042, 132, 48, 0.24, 0.09);
    this.scheduleMechHit(out, now + 0.075, 1650, 4.2, 0.16, 0.032, 96, 36, 0.2, 0.14);
    this.playDarkHorrorStinger(73.42, 77.78, 0.86, 0.38, 0.22, 285, 'ui');
  }

  public playMasteryRankUp(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('ui');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Massive cast-iron cathedral bell toll + deep seismic sub impact + ominous dark brass roar
    this.scheduleMechHit(out, now, 420, 2.2, 0.24, 0.12, 86, 28, 0.36, 0.56);
    this.playDarkHorrorStinger(73.42, 103.83, 0.88, 0.74, 0.28, 330, 'ui');
    // Cast-iron bell inharmonic dark partials (130Hz, 198Hz, 268Hz)
    const bellModes = [130.81, 196.0, 277.18];
    for (let i = 0; i < bellModes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(bellModes[i], now + 0.02);
      osc.frequency.exponentialRampToValueAtTime(bellModes[i] * 0.96, now + 0.95);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + 0.02);
      g.gain.linearRampToValueAtTime(0.14 / (i + 1), now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);
      osc.connect(g).connect(out);
      osc.start(now + 0.02);
      osc.stop(now + 1.0);
    }
    this.playDarkHorrorStinger(65.41, 69.3, 0.82, 0.65, 0.22, 250, 'ui');
  }

  /**
   * Physical rusted-steel / heavy bulkhead door foley:
   * - 'open': steel deadbolt handle clack -> stick-slip rusted iron hinge creak -> heavy air swing -> bumper thud
   * - 'close': air displacement swing -> brief hinge groan -> heavy iron doorframe slam + corridor thud -> deadbolt latch
   * - 'lock': steel locking bar slide -> twin heavy deadbolt engages -> solid reinforcement thud
   * - 'breach': explosive splintering wood/tearing steel -> violent hinge crash -> flying debris clatter
   * - 'click': crisp physical tactical equipment / metal latch click (non-door mechanical clicks)
   */
  public playDoor(mode: DoorSoundMode = 'open'): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput(mode === 'breach' ? 'explosions' : 'ui');
    const buf = this.getGunNoiseBuffer();
    if (!ctx || !out || !buf) return;
    const now = ctx.currentTime;

    if (mode === 'click') {
      this.scheduleMechHit(out, now, 2150, 4.0, 0.14, 0.026, 190, 86, 0.09, 0.036);
      return;
    }

    if (mode === 'breach') {
      // Violent splintering crash + tearing steel latch + broken hinge rattle
      this.playExplosion(0.58, 'breach');
      this.scheduleMechHit(out, now + 0.02, 680, 2.4, 0.34, 0.16, 165, 58, 0.28, 0.22, 'bandpass', false);
      this.scheduleMechScrape(out, now + 0.08, 920, 310, 4.5, 0.2, 0.26, false);
      return;
    }

    if (mode === 'lock') {
      // Heavy steel reinforcement bar sliding + twin deadbolt clanks
      this.scheduleMechScrape(out, now, 980, 1480, 3.2, 0.16, 0.12, true);
      this.scheduleMechHit(out, now + 0.11, 1650, 3.8, 0.24, 0.042, 165, 62, 0.22, 0.075, 'bandpass', false);
      this.scheduleMechHit(out, now + 0.2, 1380, 3.2, 0.26, 0.055, 118, 42, 0.26, 0.11, 'bandpass', false);
      return;
    }

    // Helper: realistic stick-slip rusted iron hinge creak (wobbled sawtooth through dual resonant iron formants)
    const playHingeCreak = (t: number, dur: number, startHz: number, endHz: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(startHz, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(45, endHz), t + dur);

      // Irregular stick-slip friction wobble
      const wobble = ctx.createOscillator();
      wobble.type = 'sine';
      wobble.frequency.setValueAtTime(16 + Math.random() * 9, t);
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(startHz * 0.18, t);
      wobble.connect(wg).connect(osc.frequency);

      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(340 + Math.random() * 90, t);
      f1.Q.setValueAtTime(5.2, t);

      const f2 = ctx.createBiquadFilter();
      f2.type = 'peaking';
      f2.frequency.setValueAtTime(660, t);
      f2.Q.setValueAtTime(3.6, t);
      f2.gain.setValueAtTime(4.5, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0006, t);
      env.gain.linearRampToValueAtTime(gainPeak, t + dur * 0.28);
      env.gain.setValueAtTime(gainPeak * 0.72, t + dur * 0.68);
      env.gain.exponentialRampToValueAtTime(0.0006, t + dur);

      osc.connect(f1).connect(f2).connect(env).connect(out);
      osc.start(t);
      wobble.start(t);
      osc.stop(t + dur + 0.03);
      wobble.stop(t + dur + 0.03);
    };

    if (mode === 'open') {
      // 1. Crisp metallic lever handle turn + deadbolt release clack
      this.scheduleMechHit(out, now, 2050, 4.2, 0.2, 0.028, 210, 92, 0.12, 0.038, 'bandpass', true);
      this.scheduleMechHit(out, now + 0.038, 1520, 3.6, 0.16, 0.032, 155, 68, 0.11, 0.044, 'bandpass', false);
      // 2. Heavy rusted iron hinge creak & drag as slab swings open
      playHingeCreak(now + 0.055, 0.28, 128 + Math.random() * 28, 76 + Math.random() * 14, 0.14);
      // 3. Heavy slab air-whoosh displacement
      this.scheduleMechScrape(out, now + 0.07, 360, 175, 1.1, 0.15, 0.26, false);
      // 4. Dull wall-stop thud at end of swing
      this.scheduleMechHit(out, now + 0.31, 460, 1.6, 0.13, 0.06, 98, 38, 0.15, 0.11, 'lowpass', false);
      return;
    }

    // mode === 'close': heavy swing -> brief hinge groan -> massive iron frame slam -> deadbolt engage
    this.scheduleMechScrape(out, now, 220, 420, 1.0, 0.16, 0.15, true);
    playHingeCreak(now + 0.02, 0.13, 108, 142, 0.09);
    // Heavy steel door slab slamming into concrete/iron frame
    const slamAt = now + 0.145;
    this.scheduleMechHit(out, slamAt, 520, 1.2, 0.34, 0.12, 118, 32, 0.34, 0.19, 'lowpass', false);
    this.scheduleMechHit(out, slamAt + 0.008, 1180, 3.2, 0.2, 0.055, 225, 88, 0.14, 0.08, 'bandpass', false);
    // Corridor slam reverb bloom
    this.scheduleMechScrape(out, slamAt + 0.025, 340, 110, 0.9, 0.14, 0.22);
    // Solid steel latch settling home
    this.scheduleMechHit(out, slamAt + 0.07, 2150, 4.4, 0.14, 0.024, 210, 95, 0.08, 0.032);
  }

  public playPlayerHurt(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('explosions');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Visceral blunt impact on tactical vest/ribs + fabric tear + low chest concussion thump
    this.scheduleMechHit(out, now, 420, 1.2, 0.28, 0.11, 132, 36, 0.34, 0.18, 'lowpass');
    this.scheduleMechHit(out, now + 0.012, 1380, 2.2, 0.14, 0.055, 0, 0, 0, 0.03, 'bandpass');
    this.scheduleMechScrape(out, now + 0.04, 620, 280, 1.8, 0.1, 0.14);
  }

  /** Realistic guttural vocal-tract undead growl (glottal pulse + chaotic rattle + dual throat formants + wet rasp) */
  public playZombieGrowl(isBoss = false): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('monsters');
    const buf = this.getGunNoiseBuffer();
    if (!ctx || !out || !buf) return;
    const now = ctx.currentTime;
    if (!isBoss && (!checkCooldownGate(this.lastGrowlAudioTime, now, 0.14) || !this.canAddSfxVoice('ambient'))) return;
    this.lastGrowlAudioTime = now;
    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    const dur = isBoss ? 0.62 : 0.3 + Math.random() * 0.14;
    const tEnd = computeBluetoothSafeRampEnd(t0, dur, 0.08);
    const base = isBoss ? 68 + Math.random() * 14 : 98 + Math.random() * 38;
    const vol = isBoss ? 0.18 : 0.088;

    // 1. Guttural vocal-cord glottal oscillator with erratic phlegm rattle LFO
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base, t0);
    osc.frequency.exponentialRampToValueAtTime(base * 1.14, t0 + dur * 0.28);
    osc.frequency.exponentialRampToValueAtTime(Math.max(36, base * 0.58), tEnd);

    const rattle = ctx.createOscillator();
    rattle.type = 'sine';
    rattle.frequency.setValueAtTime(isBoss ? 24 : 34 + Math.random() * 12, t0);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(isBoss ? 14 : 20, t0);
    rattle.connect(rg).connect(osc.frequency);

    // Dual human-throat vocal formants (F1 ~380Hz, F2 ~920Hz)
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(isBoss ? 290 : 410, t0);
    f1.frequency.exponentialRampToValueAtTime(isBoss ? 185 : 260, tEnd);
    f1.Q.setValueAtTime(2.8, t0);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'peaking';
    f2.frequency.setValueAtTime(isBoss ? 640 : 940, t0);
    f2.Q.setValueAtTime(3.2, t0);
    f2.gain.setValueAtTime(5.5, t0);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0006, t0);
    env.gain.linearRampToValueAtTime(vol, t0 + 0.045);
    env.gain.setValueAtTime(vol * 0.85, t0 + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0006, tEnd);

    osc.connect(f1).connect(f2).connect(env).connect(out);
    this.attachVoiceCleanup(osc, [rg, f1, f2, env]);
    this.attachVoiceCleanup(rattle, [], false);
    osc.start(t0);
    rattle.start(t0);
    osc.stop(tEnd + 0.03);
    rattle.stop(tEnd + 0.03);

    // 2. Wet raspy breath exhalation layer
    const breath = ctx.createBufferSource();
    breath.buffer = buf;
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.setValueAtTime(isBoss ? 520 : 780, t0);
    bf.Q.setValueAtTime(2.4, t0);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0006, t0);
    bg.gain.linearRampToValueAtTime(vol * 0.5, t0 + 0.06);
    bg.gain.exponentialRampToValueAtTime(0.0006, tEnd);
    breath.connect(bf).connect(bg).connect(out);
    this.attachVoiceCleanup(breath, [bf, bg], false);
    breath.start(t0, Math.random() * 0.5, dur + 0.02);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('ambience');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Physical tactical rubber-booted tail-cap spring detent switch (press + micro-snap)
    this.scheduleMechHit(out, now, on ? 2650 : 2100, 4.8, 0.14, 0.015, on ? 320 : 250, 140, 0.06, 0.018);
    this.scheduleMechHit(out, now + 0.022, on ? 3200 : 2450, 5.4, 0.16, 0.016, on ? 420 : 300, 165, 0.07, 0.02);
  }

  public playFlashlightFlicker(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('ambience');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Realistic loose battery-contact / failing filament micro-arc sputter
    this.scheduleMechHit(out, now, 3100 + Math.random() * 900, 4.2, 0.065, 0.026);
    this.scheduleMechHit(out, now + 0.028, 2200 + Math.random() * 600, 3.8, 0.04, 0.022, 118, 92, 0.028, 0.045);
  }

  /**
   * Spine-chilling multi-layered procedural horror monster scream (banshee shriek,
   * guttural boss roar, stalker shriek, or raspy corpse wail) with throat FM vibrato,
   * resonant vocal formant filtering, raspy breath hiss, and ghostly distance echo.
   */
  public playMonsterScream(
    variant: 'shriek' | 'roar' | 'banshee' | 'rasp' = 'shriek',
    distanceRatio = 0.25
  ): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const dist = Math.max(0, Math.min(1, distanceRatio));
    const gainScale = (1 - dist * 0.72) * 0.22;
    if (gainScale <= 0.015) return;

    const now = ctx.currentTime;
    if (!checkCooldownGate(this.lastScreamAudioTime, now, 0.18) || !this.canAddSfxVoice('normal')) return;
    this.lastScreamAudioTime = now;
    const t0 = computeLookaheadTime(now, SHOT_LOOKAHEAD_SEC);
    const dur = variant === 'roar' ? 1.18 : variant === 'banshee' ? 1.08 : 0.92;
    const tEnd = computeBluetoothSafeRampEnd(t0, dur, 0.2);
    const pitchJitter = 0.92 + Math.random() * 0.16;

    // Frequency contour per horror archetype
    let startHz = 620;
    let peakHz = 1280;
    let endHz = 390;
    let formantHz = 1450;
    let vibHz = 42;
    let vibDepth = 48;
    if (variant === 'banshee') {
      startHz = 860;
      peakHz = 1760;
      endHz = 560;
      formantHz = 1950;
      vibHz = 52;
      vibDepth = 65;
    } else if (variant === 'roar') {
      startHz = 210;
      peakHz = 440;
      endHz = 95;
      formantHz = 680;
      vibHz = 31;
      vibDepth = 34;
    } else if (variant === 'rasp') {
      startHz = 430;
      peakHz = 840;
      endHz = 255;
      formantHz = 1120;
      vibHz = 46;
      vibDepth = 55;
    }
    startHz *= pitchJitter;
    peakHz *= pitchJitter;
    endHz *= pitchJitter;

    // Resonant throat formant filter (distant screams sound darker and more cavernous)
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(formantHz * (1 - dist * 0.28), t0);
    formant.frequency.exponentialRampToValueAtTime(Math.max(240, formantHz * 0.65), tEnd);
    formant.Q.value = variant === 'banshee' ? 4.2 : 2.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gainScale, t0 + 0.075);
    env.gain.setValueAtTime(gainScale * 0.92, t0 + dur * 0.42);
    env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    // Primary vocal-cord oscillator + eerie dissonant tritone overtone
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(startHz, t0);
    osc1.frequency.exponentialRampToValueAtTime(peakHz, t0 + dur * 0.26);
    osc1.frequency.exponentialRampToValueAtTime(Math.max(60, endHz), tEnd);

    const osc2 = ctx.createOscillator();
    osc2.type = variant === 'roar' ? 'sawtooth' : 'square';
    osc2.frequency.setValueAtTime(startHz * 1.414, t0);
    osc2.frequency.exponentialRampToValueAtTime(peakHz * 1.38, t0 + dur * 0.28);
    osc2.frequency.exponentialRampToValueAtTime(Math.max(60, endHz * 1.33), tEnd);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.42;

    // Chaotic throat-rattle FM vibrato LFO
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(vibHz, t0);
    lfo.frequency.linearRampToValueAtTime(vibHz * 0.65, tEnd);
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = vibDepth;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    const monsterOut = this.getCategoryOutput('monsters');
    if (!monsterOut) return;
    osc1.connect(formant);
    osc2.connect(osc2Gain);
    osc2Gain.connect(formant);
    formant.connect(env);
    env.connect(monsterOut);

    // Ghostly corridor echo tap for dread atmosphere
    const echoDelay = ctx.createDelay(0.6);
    echoDelay.delayTime.value = 0.19 + dist * 0.12;
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 1150;
    const echoGain = ctx.createGain();
    echoGain.gain.value = 0.28 + dist * 0.22;
    env.connect(echoDelay);
    echoDelay.connect(echoFilter);
    echoFilter.connect(echoGain);
    echoGain.connect(monsterOut);

    this.attachVoiceCleanup(osc1, [osc2Gain, lfoGain, formant, env, echoDelay, echoFilter, echoGain]);
    this.attachVoiceCleanup(osc2, [], false);
    this.attachVoiceCleanup(lfo, [], false);
    osc1.start(t0);
    osc2.start(t0);
    lfo.start(t0);
    osc1.stop(tEnd + 0.04);
    osc2.stop(tEnd + 0.04);
    lfo.stop(tEnd + 0.04);

    // Layered raspy breathy air-shriek noise
    this.playNoise(dur * 0.85, formantHz * 1.15, gainScale * 0.62, 'bandpass', 'monsters');
  }

  public playMelee(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('explosions');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Heavy rifle-butt / tactical boot air-cutting whoosh + blunt impact thud
    this.scheduleMechScrape(out, now, 780, 220, 1.1, 0.22, 0.13);
    this.scheduleMechHit(out, now + 0.055, 420, 1.4, 0.24, 0.065, 165, 46, 0.22, 0.11, 'lowpass');
  }

  /** Realistic rolling atmospheric thunder: distant high-altitude crackle + multi-peak cavernous rumble */
  public playThunder(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('ambience');
    const buf = this.getGunNoiseBuffer();
    if (!ctx || !out || !buf) return;
    const now = ctx.currentTime;

    // 1. Distant atmospheric lightning tear crackle
    this.scheduleMechHit(out, now, 1180, 1.1, 0.16, 0.14, 0, 0, 0, 0.04, 'bandpass');

    // 2. Multi-peaked rolling low-frequency thunder cloud reverb (1.9s)
    const dur = 1.95;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(210, now);
    lp.frequency.exponentialRampToValueAtTime(115, now + 0.45);
    lp.frequency.linearRampToValueAtTime(165, now + 0.85);
    lp.frequency.exponentialRampToValueAtTime(58, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.09);
    g.gain.linearRampToValueAtTime(0.14, now + 0.42);
    g.gain.linearRampToValueAtTime(0.21, now + 0.78);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp).connect(g).connect(out);
    src.start(now, Math.random() * 0.4, dur + 0.05);
  }

  /** Realistic alternating left/right tactical combat boot heel-to-toe concrete grit step */
  public playFootstep(sprinting = false): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('explosions');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    if (!checkCooldownGate(this.lastFootstepAudioTime, now, 0.11)) return;
    this.lastFootstepAudioTime = now;
    const left = this.footstepLeft;
    this.footstepLeft = !this.footstepLeft;
    const sideMult = left ? 0.96 : 1.05;
    const vol = sprinting ? 0.095 : 0.055;
    // 1. Heavy rubber boot-heel thud on concrete floor
    this.scheduleMechHit(
      out,
      now,
      (sprinting ? 340 : 250) * sideMult,
      1.1,
      vol,
      0.042,
      (sprinting ? 92 : 76) * sideMult,
      34,
      vol * 0.95,
      0.052,
      'lowpass'
    );
    // 2. Concrete dust / fine gravel grit crunch under boot tread (14ms toe roll)
    this.scheduleMechHit(
      out,
      now + 0.014,
      (sprinting ? 2100 : 1550) * sideMult,
      1.8,
      vol * (sprinting ? 0.62 : 0.42),
      0.032,
      0,
      0,
      0,
      0.02,
      'bandpass'
    );
  }

  public playJumpPad(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('ui');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Heavy industrial hydraulic piston unlatch + pressurized compressed-air launch blast
    this.scheduleMechHit(out, now, 1280, 3.0, 0.2, 0.036, 110, 42, 0.24, 0.09);
    this.scheduleMechScrape(out, now + 0.02, 420, 1180, 1.3, 0.26, 0.24);
  }

  public playZipLineStart(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('ui');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Heavy steel carabiner jaw snapping onto braided cable + gritty high-tension wire slide
    this.scheduleMechHit(out, now, 2250, 4.4, 0.22, 0.032, 230, 105, 0.15, 0.052);
    this.scheduleMechScrape(out, now + 0.035, 920, 1650, 3.6, 0.18, 0.28);
  }

  public playTrapActivate(kind: 'tesla' | 'cryo' | 'flame'): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('explosions');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    if (kind === 'tesla') {
      // Heavy relay clunk + high-voltage transformer 60/120Hz arc crackle
      this.scheduleMechHit(out, now, 1850, 3.6, 0.2, 0.032, 160, 72, 0.16, 0.048);
      this.playDarkHorrorStinger(110, 155.56, 0.78, 0.3, 0.22, 480, 'explosions');
      for (let i = 0; i < 4; i++) {
        this.scheduleMechHit(out, now + 0.03 + i * 0.055, 2200 + i * 320, 4.5, 0.16, 0.024);
      }
    } else if (kind === 'cryo') {
      // Pressurized liquid-nitrogen valve burst + brittle ice crystallization crackle
      this.scheduleMechHit(out, now, 1650, 3.4, 0.18, 0.03, 190, 74, 0.16, 0.055);
      this.scheduleMechScrape(out, now + 0.02, 1450, 520, 1.3, 0.26, 0.42);
      for (let i = 0; i < 3; i++) {
        this.scheduleMechHit(out, now + 0.09 + i * 0.08, 2900 + i * 250, 5.2, 0.12, 0.022);
      }
    } else {
      // Piezo/pilot fuel igniter click + pressurized roaring kerosene fireball ignition
      this.scheduleMechHit(out, now, 2450, 4.8, 0.18, 0.022, 220, 95, 0.1, 0.028);
      this.scheduleMechScrape(out, now + 0.025, 220, 620, 0.9, 0.34, 0.44);
      this.scheduleMechHit(out, now + 0.04, 340, 1.1, 0.28, 0.26, 118, 38, 0.26, 0.28, 'lowpass');
    }
  }

  public playPrepTick(urgent = false): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('ui');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Heavy cast-iron clockwork bulkhead strike (never arcade beeps)
    const freq = urgent ? 116 : 86;
    this.scheduleMechHit(out, now, urgent ? 620 : 420, 2.8, urgent ? 0.14 : 0.08, 0.045, freq, freq * 0.5, urgent ? 0.22 : 0.14, 0.12);
  }

  public playPrepComplete(): void {
    if (!this.sfxEnabled) return;
    this.init();
    const ctx = this.ctx;
    const out = this.getSfxOutput('ui');
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Spine-chilling heavy iron containment bulkhead drop + deep acoustic war-horn dread roar
    this.scheduleMechHit(out, now, 380, 1.4, 0.3, 0.22, 88, 26, 0.36, 0.56, 'lowpass');
    this.playDarkHorrorStinger(92.5, 98.0, 0.76, 0.88, 0.28, 325, 'ui');
    this.scheduleMechScrape(out, now + 0.06, 260, 110, 1.2, 0.18, 0.42);
  }

  private ensureHorrorAmbienceNodes(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.staticGainNode && this.dreadGainNode) return;
    const ambOut = this.getCategoryOutput('ambience');
    const buf = this.getGunNoiseBuffer();
    if (!ambOut || !buf) return;

    const staticSrc = this.ctx.createBufferSource();
    staticSrc.buffer = buf;
    staticSrc.loop = true;
    const staticFilter = this.ctx.createBiquadFilter();
    staticFilter.type = 'bandpass';
    staticFilter.frequency.setValueAtTime(1750, this.ctx.currentTime);
    staticFilter.Q.setValueAtTime(1.1, this.ctx.currentTime);
    const staticGain = this.ctx.createGain();
    staticGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    staticSrc.connect(staticFilter).connect(staticGain).connect(ambOut);
    staticSrc.start();

    const dreadOsc = this.ctx.createOscillator();
    dreadOsc.type = 'triangle';
    dreadOsc.frequency.setValueAtTime(46, this.ctx.currentTime);
    const dreadFilter = this.ctx.createBiquadFilter();
    dreadFilter.type = 'lowpass';
    dreadFilter.frequency.setValueAtTime(115, this.ctx.currentTime);
    const dreadGain = this.ctx.createGain();
    dreadGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    dreadOsc.connect(dreadFilter).connect(dreadGain).connect(ambOut);
    dreadOsc.start();

    this.staticNoiseNode = staticSrc;
    this.staticGainNode = staticGain;
    this.dreadOscNode = dreadOsc;
    this.dreadGainNode = dreadGain;
  }

  public silenceHorrorAmbience(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.staticGainNode) {
      this.staticGainNode.gain.setTargetAtTime(0.0001, now, 0.08);
    }
    if (this.dreadGainNode) {
      this.dreadGainNode.gain.setTargetAtTime(0.0001, now, 0.08);
    }
  }

  private playHeartbeatPulse(intensity: number): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxEnabled) return;
    const ambOut = this.getCategoryOutput('ambience');
    if (!ambOut) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.22, 0.055 + intensity * 0.14);

    // Lub
    const lub = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    lub.type = 'sine';
    lub.frequency.setValueAtTime(72, now);
    lub.frequency.exponentialRampToValueAtTime(34, now + 0.12);
    lg.gain.setValueAtTime(0.001, now);
    lg.gain.linearRampToValueAtTime(vol, now + 0.015);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    lub.connect(lg).connect(ambOut);
    lub.start(now);
    lub.stop(now + 0.17);

    // Dub (185ms later)
    const dubAt = now + 0.185;
    const dub = this.ctx.createOscillator();
    const dg = this.ctx.createGain();
    dub.type = 'sine';
    dub.frequency.setValueAtTime(60, dubAt);
    dub.frequency.exponentialRampToValueAtTime(29, dubAt + 0.13);
    dg.gain.setValueAtTime(0.001, dubAt);
    dg.gain.linearRampToValueAtTime(vol * 0.72, dubAt + 0.015);
    dg.gain.exponentialRampToValueAtTime(0.001, dubAt + 0.16);
    dub.connect(dg).connect(ambOut);
    dub.start(dubAt);
    dub.stop(dubAt + 0.18);
  }

  private playPanickedBreath(intensity: number): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxEnabled) return;
    const ambOut = this.getCategoryOutput('ambience');
    const buf = this.getGunNoiseBuffer();
    if (!ambOut || !buf) return;
    const now = this.ctx.currentTime;
    const dur = 0.42;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(620, now);
    filt.frequency.exponentialRampToValueAtTime(980, now + dur * 0.45);
    filt.frequency.exponentialRampToValueAtTime(480, now + dur);
    filt.Q.setValueAtTime(2.6, now);
    const g = this.ctx.createGain();
    const peak = Math.min(0.085, 0.02 + intensity * 0.06);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt).connect(g).connect(ambOut);
    src.start(now, Math.random() * 0.4, dur + 0.02);
  }

  private playDistantCreak(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxEnabled) return;
    const ambOut = this.getCategoryOutput('ambience');
    if (!ambOut) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    const startHz = 95 + Math.random() * 65;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.58, now + 0.55);
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(340, now);
    filt.Q.setValueAtTime(5.5, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.028, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(filt).connect(g).connect(ambOut);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  public updateHorrorAmbience(
    dt: number,
    state: { active: boolean; hpRatio: number; nearestEnemyDist: number }
  ): void {
    if (state.active && this.sfxEnabled && this.ctx) {
      this.tryResumeContext(this.ctx);
    }
    if (!state.active || !this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') {
      this.silenceHorrorAmbience();
      return;
    }

    this.ensureHorrorAmbienceNodes();
    const now = this.ctx.currentTime;

    // 1. Proximity static hiss + sub-bass dread hum when undead/stalkers close in
    const prox = computeProximityStaticIntensity(state.nearestEnemyDist);
    if (this.staticGainNode) {
      const targetStatic = prox > 0.01 ? 0.0005 + prox * 0.052 : 0.0001;
      this.staticGainNode.gain.setTargetAtTime(targetStatic, now, 0.1);
    }
    if (this.dreadGainNode) {
      const targetDread = prox > 0.01 ? 0.0005 + prox * 0.075 : 0.0001;
      this.dreadGainNode.gain.setTargetAtTime(targetDread, now, 0.12);
    }

    // 2. Low-HP heartbeat & ragged panicked breathing
    const panic = computeLowHpPanicMetrics(state.hpRatio * 100, 100);
    if (panic.active && panic.intensity > 0.02) {
      const beatPeriod = 60 / Math.max(55, panic.heartbeatBpm);
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= beatPeriod) {
        this.heartbeatAccum = 0;
        this.playHeartbeatPulse(panic.intensity);
      }
      if (panic.breathVolume > 0.04) {
        this.breathAccum += dt;
        if (this.breathAccum >= Math.max(1.05, beatPeriod * 1.9)) {
          this.breathAccum = 0;
          this.playPanickedBreath(Math.min(1, panic.breathVolume * 3.2));
        }
      }
    } else {
      this.heartbeatAccum = 0;
      this.breathAccum = 0;
    }

    // 3. Occasional eerie corridor floorboard/pipe creak
    this.creakTimer -= dt;
    if (this.creakTimer <= 0) {
      this.creakTimer = 9 + Math.random() * 9;
      this.playDistantCreak();
    }
  }

  public dispose(): void {
    this.cancelReload();
    this.stopAmbientMusic();
    this.unbindLifecycleListeners();
    try {
      this.staticNoiseNode?.stop();
      this.staticNoiseNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.dreadOscNode?.stop();
      this.dreadOscNode?.disconnect();
    } catch {
      // ignore
    }
    this.staticNoiseNode = null;
    this.staticGainNode = null;
    this.dreadOscNode = null;
    this.dreadGainNode = null;
    this.masterGain = null;
    this.categoryGains = { music: null, weapons: null, monsters: null, explosions: null, ambience: null, ui: null };
    this.sfxLimiter = null;
    this.weaponsComp = null;
    this.weaponsShaper = null;
    this.weaponsInputNode = null;
    this.explosionsShaper = null;
    this.explosionsInputNode = null;
    this.outputSafetyFilter = null;
    this.outputSafetyLimiter = null;
    this.musicMasterComp = null;
    this.cachedConvolver = null;
    this.cachedWetLp = null;
    this.gunNoiseBuffer = null;
    this.reverbImpulseBuffer = null;
    this.hatBuffer = null;
    this.activeSfxVoices = 0;
    this.activeSfxEndTimes.length = 0;
    this.lastObservedCtxTime = -1;
    this.lastObservedWallMs = 0;
    resetShotAudioBudgetState(this.shotAudioBudget);
    this.explosionAudioBudget.recentTimes.length = 0;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
