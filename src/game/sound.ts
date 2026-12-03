import {
  AudioCategory,
  AudioVolumeSettings,
  DEFAULT_AUDIO_VOLUMES,
  MapStage,
  sanitizeAudioVolumes,
  WeaponId,
} from './config';
import { computeLowHpPanicMetrics, computeProximityStaticIntensity } from './horrorAtmosphere';

export type MusicTrack = 'menu' | 'combat' | 'deterrent' | 'boss';
type SubAudioCategory = Exclude<AudioCategory, 'master'>;

const AUDIO_VOLUMES_STORAGE_KEY = 'dz_audio_volumes_v1';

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
}

const SECTOR_SCORE_PROFILES: Record<MapStage, SectorScoreProfile> = {
  // Ward 04 — Haunted concrete corridor (D Locrian)
  1: {
    rootHz: 36.71,
    combatIntervalMs: 315,
    bassRatios: [1, 1, 1.0595, 0.9439, 1, 1.4142, 1.0595, 0.8909],
    celloRatios: [2, 0, 2.1189, 0, 2.8284, 2, 0, 1.8877],
    brassIntervalRatio: 1.0595,
    waterphoneRate: 16,
    drumHeaviness: 1.0,
  },
  // Quarantine Depot — Heavy bunker dread (C# Phrygian)
  2: {
    rootHz: 34.65,
    combatIntervalMs: 295,
    bassRatios: [1, 1.0595, 1, 0.8909, 1.1892, 1, 1.4142, 0.9439],
    celloRatios: [2, 2.1189, 0, 1.7818, 0, 2.3784, 2.1189, 0],
    brassIntervalRatio: 1.4142,
    waterphoneRate: 14,
    drumHeaviness: 1.15,
  },
  // Foundry / Boiler — Industrial subterranean furnace (C Locrian)
  3: {
    rootHz: 32.7,
    combatIntervalMs: 280,
    bassRatios: [1, 1, 1.1892, 1.0595, 1, 1.4142, 1.3348, 0.9439],
    celloRatios: [2.3784, 0, 2.1189, 2, 0, 2.8284, 0, 1.8877],
    brassIntervalRatio: 1.4142,
    waterphoneRate: 12,
    drumHeaviness: 1.25,
  },
  // Bio-Morgue — Cold unsettling surgical strings (Eb Locrian)
  4: {
    rootHz: 38.89,
    combatIntervalMs: 325,
    bassRatios: [1, 0.9439, 1, 1.0595, 1.4142, 1.0595, 0.8909, 1],
    celloRatios: [2, 0, 2.8284, 0, 2.1189, 1.8877, 0, 2.3784],
    brassIntervalRatio: 1.0595,
    waterphoneRate: 10,
    drumHeaviness: 0.95,
  },
  // Cryo Hull — Hollow steel ship hull groans (B0 / B1)
  5: {
    rootHz: 30.87,
    combatIntervalMs: 335,
    bassRatios: [1, 1, 1.3348, 1.0595, 1, 1.4142, 0.9439, 1.0595],
    celloRatios: [2.6697, 0, 2.1189, 0, 2, 2.8284, 0, 1.8877],
    brassIntervalRatio: 1.3348,
    waterphoneRate: 10,
    drumHeaviness: 1.08,
  },
  // Catacomb Spire — Subterranean requiem drums & dark cello (E Phrygian)
  6: {
    rootHz: 41.2,
    combatIntervalMs: 300,
    bassRatios: [1, 1.0595, 1.1892, 1.0595, 1, 0.8909, 1.4142, 1.0595],
    celloRatios: [2, 2.3784, 0, 2.1189, 2, 0, 2.8284, 1.7818],
    brassIntervalRatio: 1.4142,
    waterphoneRate: 14,
    drumHeaviness: 1.18,
  },
  // Dead Zone Megastructure — Massive cinematic dread scale (Eb Dread)
  7: {
    rootHz: 38.89,
    combatIntervalMs: 285,
    bassRatios: [1, 1, 1.0595, 1.4142, 1, 1.1892, 1.0595, 0.8909],
    celloRatios: [2, 0, 2.1189, 2.8284, 0, 2.3784, 2.1189, 1.7818],
    brassIntervalRatio: 1.4142,
    waterphoneRate: 12,
    drumHeaviness: 1.28,
  },
};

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
    const setSmooth = (node: GainNode | null, pct: number) => {
      if (!node) return;
      const linear = Math.max(0, Math.min(1, pct / 100));
      node.gain.setTargetAtTime(linear, now, 0.015);
    };
    setSmooth(this.masterGain, this.volumes.master);
    setSmooth(this.categoryGains.music, this.volumes.music);
    setSmooth(this.categoryGains.weapons, this.volumes.weapons);
    setSmooth(this.categoryGains.monsters, this.volumes.monsters);
    setSmooth(this.categoryGains.explosions, this.volumes.explosions);
    setSmooth(this.categoryGains.ambience, this.volumes.ambience);
    setSmooth(this.categoryGains.ui, this.volumes.ui);
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureMixerGraph(): AudioContext | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (this.masterGain && this.masterGain.context === ctx) return ctx;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(this.volumes.master / 100, now);
    master.connect(ctx.destination);
    this.masterGain = master;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-10, now);
    comp.knee.setValueAtTime(12, now);
    comp.ratio.setValueAtTime(8, now);
    comp.attack.setValueAtTime(0.002, now);
    comp.release.setValueAtTime(0.14, now);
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

    this.cachedConvolver = null;
    this.cachedWetLp = null;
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
    wetDarkLp.frequency.setValueAtTime(860, ctx.currentTime);
    convolver.connect(wetDarkLp).connect(this.musicMasterComp);
    this.cachedConvolver = convolver;
    this.cachedWetLp = wetDarkLp;
    return convolver;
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
        curve[i] = Math.tanh(x * 3.4);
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

  /** Generate a realistic 1.15s stereo dark concrete catacomb / hall impulse response for Convolution Reverb */
  private getDarkHallImpulse(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.reverbImpulseBuffer && this.reverbImpulseBuffer.sampleRate === this.ctx.sampleRate) {
      return this.reverbImpulseBuffer;
    }
    const sr = this.ctx.sampleRate;
    const dur = 1.15;
    const len = Math.floor(sr * dur);
    const buf = this.ctx.createBuffer(2, len, sr);
    const earlyTaps = [0.017, 0.031, 0.053, 0.082, 0.118, 0.164];
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      const alpha = 0.14; // dark warm concrete absorption rolloff
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        // Exponential decay with slightly slower low-end bloom
        const env = Math.pow(1 - i / len, 2.4) * Math.exp(-t * 1.45);
        const white = Math.random() * 2 - 1;
        lp += alpha * (white - lp);
        data[i] = lp * env * 0.72;
      }
      // Distinct early concrete wall reflections (slightly decorrelated L/R)
      for (let k = 0; k < earlyTaps.length; k++) {
        const tapSec = earlyTaps[k] + (ch === 1 ? 0.0045 * (k + 1) : 0);
        const idx = Math.floor(tapSec * sr);
        if (idx >= 0 && idx < len - 16) {
          const amp = (0.42 / (k + 1)) * (k % 2 === 0 ? 1 : -1);
          for (let j = 0; j < 12; j++) {
            data[idx + j] += amp * Math.exp(-j * 0.35);
          }
        }
      }
    }
    this.reverbImpulseBuffer = buf;
    return buf;
  }

  /** Realistic 3-voice bowed contrabass / cello ensemble with wood-body formants, bow-rosin friction & organic vibrato */
  private playRealisticBowedString(
    dryOut: AudioNode,
    wetOut: AudioNode,
    now: number,
    freq: number,
    dur: number,
    vol: number,
    bowBite = 0.35,
    bendRatio = 0.965
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const voiceSum = ctx.createGain();
    voiceSum.gain.setValueAtTime(1, now);

    // 3-player ensemble slight micro-detune (-7c, 0c, +8c) for genuine orchestral string realism
    const detunes = [-0.0042, 0, 0.0048];
    const oscs: OscillatorNode[] = [];

    // Delayed organic hand vibrato (begins gently after bow settles)
    const vibLfo = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vibLfo.type = 'sine';
    vibLfo.frequency.setValueAtTime(4.3 + Math.random() * 0.7, now);
    vibGain.gain.setValueAtTime(0.01, now);
    vibGain.gain.linearRampToValueAtTime(freq * 0.011, now + Math.min(0.6, dur * 0.45));
    vibLfo.connect(vibGain);

    for (let i = 0; i < detunes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const f0 = freq * (1 + detunes[i]);
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f0 * bendRatio), now + dur);
      vibGain.connect(osc.frequency);
      const og = ctx.createGain();
      og.gain.setValueAtTime(i === 1 ? 0.44 : 0.32, now);
      osc.connect(og).connect(voiceSum);
      oscs.push(osc);
    }

    // Wooden cello/contrabass body resonance (warm lowpass + dual wooden body formant peaks at 122Hz & 258Hz)
    const warmLp = ctx.createBiquadFilter();
    warmLp.type = 'lowpass';
    warmLp.frequency.setValueAtTime(Math.min(440, freq * (2.6 + bowBite * 1.4)), now);
    warmLp.frequency.exponentialRampToValueAtTime(Math.max(95, freq * 1.65), now + dur);
    warmLp.Q.setValueAtTime(1.1, now);

    const body1 = ctx.createBiquadFilter();
    body1.type = 'peaking';
    body1.frequency.setValueAtTime(122, now);
    body1.Q.setValueAtTime(2.2, now);
    body1.gain.setValueAtTime(5.5, now);

    const body2 = ctx.createBiquadFilter();
    body2.type = 'peaking';
    body2.frequency.setValueAtTime(258, now);
    body2.Q.setValueAtTime(2.6, now);
    body2.gain.setValueAtTime(3.2, now);

    const env = ctx.createGain();
    const atk = Math.min(0.45, Math.max(0.08, dur * 0.28));
    env.gain.setValueAtTime(0.0008, now);
    env.gain.linearRampToValueAtTime(vol, now + atk);
    env.gain.setValueAtTime(vol * 0.88, now + dur * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    voiceSum.connect(warmLp).connect(body1).connect(body2).connect(env);
    env.connect(dryOut);
    env.connect(wetOut);

    // Subtle realistic horsehair bow-rosin scrape friction on bow attack
    const nBuf = this.getGunNoiseBuffer();
    if (nBuf && bowBite > 0.05) {
      const bowSrc = ctx.createBufferSource();
      bowSrc.buffer = nBuf;
      const bowFilt = ctx.createBiquadFilter();
      bowFilt.type = 'bandpass';
      bowFilt.frequency.setValueAtTime(Math.min(580, Math.max(220, freq * 3.1)), now);
      bowFilt.Q.setValueAtTime(3.4, now);
      const bowGain = ctx.createGain();
      bowGain.gain.setValueAtTime(0.0005, now);
      bowGain.gain.linearRampToValueAtTime(vol * 0.16 * bowBite, now + atk * 0.7);
      bowGain.gain.exponentialRampToValueAtTime(0.0005, now + Math.min(dur, atk * 2.4));
      bowSrc.connect(bowFilt).connect(bowGain).connect(wetOut);
      bowSrc.start(now, Math.random() * 0.5, Math.min(1.4, dur));
    }

    vibLfo.start(now);
    for (const o of oscs) o.start(now);
    vibLfo.stop(now + dur + 0.04);
    for (const o of oscs) o.stop(now + dur + 0.04);
  }

  /** Realistic dark orchestral contrabass horn / tuba brass swell with dynamic brass-bell filter opening */
  private playRealisticLowBrass(
    dryOut: AudioNode,
    wetOut: AudioNode,
    now: number,
    freq: number,
    dur: number,
    vol: number,
    intensity = 1.0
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

    f1.frequency.setValueAtTime(freq, now);
    f1.frequency.linearRampToValueAtTime(freq * 0.985, now + dur);
    f2.frequency.setValueAtTime(freq * 1.0055, now);
    f2.frequency.linearRampToValueAtTime(freq * 0.991, now + dur);
    sub.frequency.setValueAtTime(freq * 0.5, now);

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    const gs = ctx.createGain();
    g1.gain.value = 0.45;
    g2.gain.value = 0.42;
    gs.gain.value = 0.35;

    f1.connect(g1).connect(sum);
    f2.connect(g2).connect(sum);
    sub.connect(gs).connect(sum);

    // Gentle brass tube warmth saturation + dynamic bell brightness swell
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.getSaturationCurve();

    const bell = ctx.createBiquadFilter();
    bell.type = 'lowpass';
    const peakCut = Math.min(540, 210 + intensity * 240);
    bell.frequency.setValueAtTime(115, now);
    bell.frequency.exponentialRampToValueAtTime(peakCut, now + dur * 0.38);
    bell.frequency.exponentialRampToValueAtTime(125, now + dur);
    bell.Q.setValueAtTime(2.4, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0008, now);
    env.gain.linearRampToValueAtTime(vol, now + Math.min(0.42, dur * 0.32));
    env.gain.setValueAtTime(vol * 0.85, now + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    sum.connect(shaper).connect(bell).connect(env);
    env.connect(dryOut);
    env.connect(wetOut);

    f1.start(now);
    f2.start(now);
    sub.start(now);
    f1.stop(now + dur + 0.04);
    f2.stop(now + dur + 0.04);
    sub.stop(now + dur + 0.04);
  }

  /** Realistic cinematic taiko / orchestral war-drum hit (taut skin mallet + circular membrane modes + cavern reverb) */
  private playRealisticWarDrum(
    dryOut: AudioNode,
    wetOut: AudioNode,
    now: number,
    pitchHz: number,
    vol: number,
    heavy = true
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    // 1. Stretched drumhead fundamental pitch drop
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(pitchHz * 1.65, now);
    body.frequency.exponentialRampToValueAtTime(pitchHz, now + 0.045);
    body.frequency.exponentialRampToValueAtTime(Math.max(24, pitchHz * 0.48), now + (heavy ? 0.38 : 0.24));
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(vol, now + 0.008);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + (heavy ? 0.44 : 0.28));
    body.connect(bodyGain);
    bodyGain.connect(dryOut);
    bodyGain.connect(wetOut);
    body.start(now);
    body.stop(now + (heavy ? 0.46 : 0.3));

    // 2. Real circular-membrane 1.59x acoustic overtone (gives authentic large-drum shell resonance)
    const mode = ctx.createOscillator();
    const modeGain = ctx.createGain();
    mode.type = 'triangle';
    mode.frequency.setValueAtTime(pitchHz * 1.59, now);
    mode.frequency.exponentialRampToValueAtTime(pitchHz * 1.12, now + 0.16);
    modeGain.gain.setValueAtTime(vol * 0.26, now);
    modeGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
    mode.connect(modeGain).connect(wetOut);
    mode.start(now);
    mode.stop(now + 0.2);

    // 3. Taut drum-skin felt mallet strike transient
    const nBuf = this.getGunNoiseBuffer();
    if (nBuf) {
      const slap = ctx.createBufferSource();
      slap.buffer = nBuf;
      const sf = ctx.createBiquadFilter();
      sf.type = 'bandpass';
      sf.frequency.setValueAtTime(heavy ? 310 : 440, now);
      sf.Q.setValueAtTime(1.5, now);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(vol * (heavy ? 0.58 : 0.44), now);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);
      slap.connect(sf).connect(sg);
      sg.connect(dryOut);
      sg.connect(wetOut);
      slap.start(now, Math.random() * 0.4, 0.075);
    }
  }

  /** Realistic dark horror bowed-iron / waterphone moan (low-mid inharmonic metallic partials strictly <= 520 Hz) */
  private playRealisticWaterphone(
    wetOut: AudioNode,
    now: number,
    baseHz: number,
    dur: number,
    vol: number
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    // Keep strictly below 520 Hz so it sounds eerie, realistic & cavernous — NEVER shrill!
    const safeBase = Math.min(220, Math.max(92, baseHz));
    const modes = [1.0, 1.49, 2.13];
    const modeAmps = [0.55, 0.34, 0.2];
    const sum = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(220, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, now);
    env.gain.linearRampToValueAtTime(vol, now + dur * 0.38);
    env.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    for (let i = 0; i < modes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      const f = safeBase * modes[i];
      osc.frequency.setValueAtTime(f, now);
      // Organic slow pitch sag like water shifting inside a real waterphone bowl
      osc.frequency.exponentialRampToValueAtTime(f * (0.88 - i * 0.02), now + dur);
      const mg = ctx.createGain();
      mg.gain.value = modeAmps[i];
      osc.connect(mg).connect(sum);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    }

    sum.connect(lp).connect(env).connect(wetOut);
  }

  /** Distant echoing heavy steel bulkhead slam / iron chain clang (strictly dark low-mid, zero bright hi-hats) */
  private playRealisticIronImpact(
    dryOut: AudioNode,
    wetOut: AudioNode,
    now: number,
    vol: number,
    pitchScale = 1.0
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const nBuf = this.getGunNoiseBuffer();
    if (nBuf) {
      const src = ctx.createBufferSource();
      src.buffer = nBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.min(480, 340 * pitchScale), now);
      bp.Q.setValueAtTime(3.2, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
      src.connect(bp).connect(g);
      g.connect(dryOut);
      g.connect(wetOut);
      src.start(now, Math.random() * 0.5, 0.18);
    }
    // Metallic pipe/door body ring
    const ring = ctx.createOscillator();
    const rg = ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(Math.min(320, 215 * pitchScale), now);
    ring.frequency.exponentialRampToValueAtTime(98 * pitchScale, now + 0.22);
    rg.gain.setValueAtTime(vol * 0.45, now);
    rg.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    ring.connect(rg).connect(wetOut);
    ring.start(now);
    ring.stop(now + 0.26);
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
    bp.frequency.setValueAtTime(96, now);
    bp.Q.setValueAtTime(1.8, now);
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

    // 2. Barely-audible continuous bowed contrabass pedal foundation (eliminates any sterile digital silence)
    const pedal = ctx.createOscillator();
    pedal.type = 'triangle';
    pedal.frequency.setValueAtTime(rootHz, now);
    const pedalLp = ctx.createBiquadFilter();
    pedalLp.type = 'lowpass';
    pedalLp.frequency.setValueAtTime(110, now);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0005, now);
    pg.gain.linearRampToValueAtTime(bedVol * 0.65, now + 1.1);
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
    dryBus.gain.setValueAtTime(0.76, nowInit);
    dryBus.connect(bus);

    const wetSend = ctx.createGain();
    wetSend.gain.setValueAtTime(track === 'menu' ? 0.68 : 0.54, nowInit);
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
    // 1. MENU SOUNDTRACK: Haunted Subterranean Facility (Realistic Acoustic Dread)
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
      this.startMusicRoomBed(dryBus, wetSend, 36.71, 0.045);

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

        // Slow bowed contrabass ensemble swell + minor-second shadow voice
        if (stepInBar === 0) {
          this.playRealisticBowedString(dryBus, wetSend, now, rootHz, stepSec * 7.8, 0.135, 0.45, 0.975);
          this.playRealisticBowedString(dryBus, wetSend, now + 0.18, rootHz * 1.0595, stepSec * 7.2, 0.068, 0.35, 0.96);
        }

        // Mournful dark cello solo descending in low register (65–104 Hz)
        const celloHz = celloPhrase[step % celloPhrase.length];
        if (celloHz > 0) {
          this.playRealisticBowedString(dryBus, wetSend, now, celloHz, stepSec * 3.9, 0.088, 0.52, 0.935);
        }

        // Deep echoing distant war-drum heartbeat in concrete corridor
        if (stepInBar === 0 || stepInBar === 1 || stepInBar === 5) {
          const heavy = stepInBar === 0;
          this.playRealisticWarDrum(dryBus, wetSend, now, heavy ? 56 : 48, heavy ? 0.145 : 0.082, heavy);
        }

        // Ominous bowed-iron waterphone groan & distant vault slam
        if (step % 16 === 6) {
          this.playRealisticWaterphone(wetSend, now, 118 + (barIdx % 2) * 26, 2.3, 0.068);
        }
        if (step % 16 === 13) {
          this.playRealisticIronImpact(dryBus, wetSend, now, 0.062, 0.85);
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
      this.startMusicRoomBed(dryBus, wetSend, root, 0.052);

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

        // 1. Urgent bowed contrabass / cello tremolando ostinato
        if (step % 2 === 0 || stepInBar === 7) {
          this.playRealisticBowedString(dryBus, wetSend, now, bassHz, stepSec * 1.9, 0.125, 0.72, 0.985);
        }

        // 2. Tense sawing low-cello dissonance (semitone rub)
        const tremHz = root * tremolos[(step >> 1) % tremolos.length];
        if (step % 2 === 0) {
          this.playRealisticBowedString(dryBus, wetSend, now, tremHz, stepSec * 1.85, 0.078, 0.82, 0.96);
        }

        // 3. Menacing orchestral contrabass-horn deterrence blasts every bar
        if (step % 8 === 0) {
          const hornHz = root * 2 * (step % 16 === 0 ? 1.0 : 1.0595);
          this.playRealisticLowBrass(dryBus, wetSend, now, hornHz, stepSec * 5.2, 0.115, 1.15);
          this.playRealisticLowBrass(dryBus, wetSend, now + 0.05, hornHz * 1.4142, stepSec * 4.8, 0.058, 0.9);
        }

        // 4. Driving double-strike cinema war-drums (heart-pounding threat deterrent)
        if (stepInBar === 0 || stepInBar === 1 || stepInBar === 4 || stepInBar === 6) {
          const heavy = stepInBar === 0 || stepInBar === 4;
          this.playRealisticWarDrum(
            dryBus,
            wetSend,
            now,
            heavy ? 66 : 54,
            (heavy ? 0.18 : 0.11) * profile.drumHeaviness,
            heavy
          );
        }

        // 5. Metallic bulkhead slam on off-beats + eerie waterphone bend
        if (stepInBar === 2 || stepInBar === 7) {
          this.playRealisticIronImpact(dryBus, wetSend, now, stepInBar === 2 ? 0.075 : 0.052, 0.95);
        }
        if (step % 16 === 10) {
          this.playRealisticWaterphone(wetSend, now, 132 + (resolvedStage % 3) * 18, 1.85, 0.072);
        }
      };

      playDeterrentStep();
      this.musicTimer = window.setInterval(playDeterrentStep, intervalMs);
      return;
    }

    // =========================================================================
    // 3. COMBAT (PER-MAP SCORE) & 4. BOSS NIGHTMARE ORCHESTRAL ONSLAUGHT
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
    this.startMusicRoomBed(dryBus, wetSend, root, bossMode ? 0.055 : 0.042);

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

      // 1. Realistic bowed contrabass ostinato (driving, gritty bow pressure)
      if (bossMode || step % 2 === 0 || stepInBar === 7) {
        this.playRealisticBowedString(
          dryBus,
          wetSend,
          now,
          bassHz,
          stepSec * (bossMode ? 1.55 : 2.15),
          bossMode ? 0.135 : 0.115,
          bossMode ? 0.85 : 0.58,
          0.98
        );
      }

      // 2. Dark orchestral low-brass dread swells (French horn & contrabass tuba)
      if (bossMode ? step % 8 === 0 || step % 16 === 12 : step % 16 === 0 || step % 16 === 8) {
        const hornBase = root * 2 * (step % 16 === 8 ? profile.brassIntervalRatio : 1.0);
        this.playRealisticLowBrass(
          dryBus,
          wetSend,
          now,
          hornBase,
          stepSec * (bossMode ? 4.4 : 6.2),
          bossMode ? 0.13 : 0.095,
          bossMode ? 1.3 : 0.95
        );
        if (bossMode || step % 16 === 8) {
          this.playRealisticLowBrass(
            dryBus,
            wetSend,
            now + 0.04,
            hornBase * (bossMode ? 1.4142 : 1.0595),
            stepSec * (bossMode ? 4.2 : 5.6),
            bossMode ? 0.072 : 0.048,
            bossMode ? 1.1 : 0.8
          );
        }
      }

      // 3. Expressive dark cello melody / dissonant horror stabs (strictly low-mid 65–160 Hz)
      const celloRatio = celloRatios[(step >> 1) % celloRatios.length];
      if (celloRatio > 0 && (bossMode ? step % 2 === 0 : step % 4 === 0)) {
        const celloHz = root * celloRatio;
        this.playRealisticBowedString(
          dryBus,
          wetSend,
          now,
          celloHz,
          stepSec * (bossMode ? 2.2 : 3.2),
          bossMode ? 0.092 : 0.076,
          bossMode ? 0.8 : 0.62,
          0.945
        );
      }

      // 4. Thunderous realistic cinematic war drums / taiko percussion
      const isDrum = bossMode
        ? step % 2 === 0 || stepInBar === 7
        : stepInBar === 0 || stepInBar === 1 || stepInBar === 5 || stepInBar === 6;
      if (isDrum) {
        const heavy = stepInBar === 0 || (bossMode && stepInBar === 4);
        this.playRealisticWarDrum(
          dryBus,
          wetSend,
          now,
          bossMode ? (heavy ? 76 : 58) : heavy ? 62 : 50,
          (bossMode ? (heavy ? 0.21 : 0.135) : heavy ? 0.165 : 0.098) * profile.drumHeaviness,
          heavy
        );
      }

      // 5. Echoing industrial iron bulkhead impact + periodic eerie waterphone groan
      if (bossMode ? stepInBar === 2 || stepInBar === 6 : stepInBar === 4) {
        this.playRealisticIronImpact(
          dryBus,
          wetSend,
          now,
          bossMode ? 0.092 : 0.062,
          bossMode ? 1.12 : 0.88 + (resolvedStage % 3) * 0.08
        );
      }
      if (!bossMode && step % profile.waterphoneRate === Math.floor(profile.waterphoneRate * 0.65)) {
        this.playRealisticWaterphone(wetSend, now, 112 + resolvedStage * 11, 2.1, 0.064);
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

    const now = ctx.currentTime;
    const dur = Math.max(0.015, duration);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (dur > 1.2) src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(filterFreq, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, volume), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt).connect(gain).connect(out);
    src.start(now, dur > 1.2 ? 0 : Math.random() * 0.45, dur + 0.02);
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
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Multi-layered physically inspired ballistic gunshot synthesizer:
   * 1) Supersonic muzzle crack transient through soft-clipper
   * 2) Pressurized chamber bark noise burst (frequency sweeps downward as gas expands)
   * 3) Chest-thumping sub-bass powder concussion
   * 4) Crisp mechanical steel bolt/slide/pump cycle clack
   * 5) Dark concrete corridor slapback echo tail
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
    const boost = spec.boost ?? 1.0;
    const jitter = 0.95 + Math.random() * 0.1;
    const noiseOffset = Math.random() * 0.65;

    // Master per-shot saturation stage for realistic high-SPL firearm punch
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.getSaturationCurve();
    shaper.connect(out);

    // 1. Instantaneous supersonic muzzle CRACK transient (0–25ms)
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = noiseBuf;
    const crackFilt = ctx.createBiquadFilter();
    crackFilt.type = 'bandpass';
    crackFilt.frequency.setValueAtTime(spec.crackHz * jitter, now);
    crackFilt.Q.setValueAtTime(0.85, now);
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.001, now);
    crackGain.gain.linearRampToValueAtTime(spec.crackGain * boost, now + 0.002);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + spec.crackDur);
    crackSrc.connect(crackFilt).connect(crackGain).connect(shaper);
    crackSrc.start(now, noiseOffset, spec.crackDur + 0.02);

    // 2. Dense chamber powder-gas bark (expanding pressure wave sweeping down)
    const bodySrc = ctx.createBufferSource();
    bodySrc.buffer = noiseBuf;
    const bodyFilt = ctx.createBiquadFilter();
    bodyFilt.type = 'lowpass';
    bodyFilt.frequency.setValueAtTime(spec.bodyStartHz * jitter, now);
    bodyFilt.frequency.exponentialRampToValueAtTime(Math.max(120, spec.bodyEndHz), now + spec.bodyDur);
    bodyFilt.Q.setValueAtTime(1.1, now);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(spec.bodyGain * boost, now + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + spec.bodyDur);
    bodySrc.connect(bodyFilt).connect(bodyGain).connect(shaper);
    bodySrc.start(now, (noiseOffset + 0.25) % 0.75, spec.bodyDur + 0.02);

    // 3. Chest-thumping sub-bass muzzle blast concussion
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(spec.thumpStartHz * jitter, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(Math.max(22, spec.thumpEndHz), now + spec.thumpDur);
    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(spec.thumpGain * boost, now + 0.004);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + spec.thumpDur);
    thumpOsc.connect(thumpGain).connect(shaper);
    thumpOsc.start(now);
    thumpOsc.stop(now + spec.thumpDur + 0.02);

    // 4. Mechanical steel slide / bolt carrier cycle clack
    if (spec.mechGain > 0.005) {
      const mTime = now + spec.mechDelay;
      const mechSrc = ctx.createBufferSource();
      mechSrc.buffer = noiseBuf;
      const mechFilt = ctx.createBiquadFilter();
      mechFilt.type = 'bandpass';
      mechFilt.frequency.setValueAtTime(spec.mechHz * jitter, mTime);
      mechFilt.Q.setValueAtTime(4.2, mTime);
      const mechGain = ctx.createGain();
      mechGain.gain.setValueAtTime(0.001, mTime);
      mechGain.gain.linearRampToValueAtTime(spec.mechGain * boost, mTime + 0.003);
      mechGain.gain.exponentialRampToValueAtTime(0.001, mTime + 0.032);
      mechSrc.connect(mechFilt).connect(mechGain).connect(out);
      mechSrc.start(mTime, (noiseOffset + 0.5) % 0.85, 0.04);
    }

    // 5. Dark concrete hallway reverberant reflection tail
    const tailTime = now + 0.024;
    const tailSrc = ctx.createBufferSource();
    tailSrc.buffer = noiseBuf;
    const tailFilt = ctx.createBiquadFilter();
    tailFilt.type = 'lowpass';
    tailFilt.frequency.setValueAtTime(spec.tailHz, tailTime);
    tailFilt.frequency.exponentialRampToValueAtTime(145, tailTime + spec.tailDur);
    const tailGain = ctx.createGain();
    tailGain.gain.setValueAtTime(0.001, tailTime);
    tailGain.gain.linearRampToValueAtTime(spec.tailGain * boost, tailTime + 0.018);
    tailGain.gain.exponentialRampToValueAtTime(0.001, tailTime + spec.tailDur);
    tailSrc.connect(tailFilt).connect(tailGain).connect(out);
    tailSrc.start(tailTime, (noiseOffset + 0.12) % 0.7, spec.tailDur + 0.03);
  }

  public playShoot(weaponId: WeaponId, boosted = false): void {
    if (!this.sfxEnabled) return;
    const boost = boosted ? 1.18 : 1.0;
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
        this.playTone(220, 44, 0.32, 0.28 * boost, 'sawtooth', 'weapons');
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
    // Hilarious fluttering raspberry / fart oscillator + rubber plunger "THOOP!" pop
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const startPitch = 148 + Math.random() * 28;
    osc.frequency.setValueAtTime(startPitch, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.34);

    // Classic comical flutter modulation (26-34 Hz raspberry wobble)
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(28 + Math.random() * 7, now);
    lfoGain.gain.setValueAtTime(34, now);
    lfo.connect(lfoGain).connect(osc.frequency);

    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(340, now);
    filt.frequency.exponentialRampToValueAtTime(160, now + 0.32);
    filt.Q.setValueAtTime(2.6, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * boost, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(filt).connect(gain).connect(out);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.37);
    lfo.stop(now + 0.37);

    // Hollow rubber plunger "THOOP!" pop at launch
    this.playTone(170, 520, 0.065, 0.18 * boost, 'sine', 'weapons');
    // Wet pressurized sputter noise
    this.playNoise(0.22, 480, 0.18 * boost, 'bandpass', 'weapons');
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
    // Unmistakable screaming rubber chicken "BWWAAAA-AAAUUUGHHH!" nasal formant sweep
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const formant = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const peakPitch = 640 + Math.random() * 140;
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(peakPitch, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(490, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.44);

    // Frantic rubber-reed vibrato
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(22 + Math.random() * 6, now);
    lfoGain.gain.setValueAtTime(26, now);
    lfo.connect(lfoGain).connect(osc.frequency);

    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1450, now);
    formant.frequency.exponentialRampToValueAtTime(920, now + 0.42);
    formant.Q.setValueAtTime(4.2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26 * boost, now + 0.025);
    gain.gain.setValueAtTime(0.24 * boost, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    osc.connect(formant).connect(gain).connect(out);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.48);
    lfo.stop(now + 0.48);

    // Pneumatic launch thump
    this.playTone(190, 90, 0.08, 0.16 * boost, 'triangle', 'weapons');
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
    // Iconic ear-rattling VINE BOOM sub-bass drop + metallic slap transient!
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(148, now);
    sub.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.72);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.38 * boost, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    sub.connect(subGain).connect(out);
    sub.start(now);
    sub.stop(now + 0.8);

    // Overdriven bass punch layer
    const punch = this.ctx.createOscillator();
    const punchFilt = this.ctx.createBiquadFilter();
    const punchGain = this.ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(210, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + 0.35);
    punchFilt.type = 'lowpass';
    punchFilt.frequency.setValueAtTime(520, now);
    punchFilt.frequency.exponentialRampToValueAtTime(110, now + 0.38);
    punchGain.gain.setValueAtTime(0.3 * boost, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    punch.connect(punchFilt).connect(punchGain).connect(out);
    punch.start(now);
    punch.stop(now + 0.44);

    // Crisp slap transient + booming lowpass noise tail
    this.playNoise(0.45, 220, 0.28 * boost, 'lowpass', 'weapons');
    this.playTone(880, 140, 0.045, 0.14 * boost, 'square', 'weapons');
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
    // Eerie analog-horror "2011 Jupiter Incident" cosmic horn + VHS warble!
    const horn1 = this.ctx.createOscillator();
    const horn2 = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    horn1.type = 'sawtooth';
    horn2.type = 'sawtooth';
    horn1.frequency.setValueAtTime(110, now);
    horn1.frequency.exponentialRampToValueAtTime(68, now + 0.42);
    horn2.frequency.setValueAtTime(115.5, now); // dissonant detune for eerie cosmic vibe
    horn2.frequency.exponentialRampToValueAtTime(71.5, now + 0.42);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1100, now);
    filt.frequency.exponentialRampToValueAtTime(240, now + 0.44);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24 * boost, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    horn1.connect(filt);
    horn2.connect(filt);
    filt.connect(gain).connect(out);
    horn1.start(now);
    horn2.start(now);
    horn1.stop(now + 0.48);
    horn2.stop(now + 0.48);

    // VHS static ping
    this.playNoise(0.26, 2600, 0.14 * boost, 'bandpass', 'weapons');
    this.playTone(1320, 440, 0.18, 0.1 * boost, 'sine', 'weapons');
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

  public playHit(isHeadshot = false): void {
    // Headshot chime removed per user request; body hits use a subtle low fleshy impact thud
    if (isHeadshot || !this.sfxEnabled) return;
    this.playTone(138, 52, 0.055, 0.075, 'sine', 'explosions');
    this.playNoise(0.038, 340, 0.055, 'lowpass', 'explosions');
  }

  public playReload(): void {
    if (!this.sfxEnabled) return;
    // Realistic mechanical steel magazine latch + heavy bolt rack (zero arcade beeps)
    this.playNoise(0.042, 1650, 0.15, 'bandpass', 'weapons');
    this.playTone(150, 78, 0.055, 0.11, 'triangle', 'weapons');
    setTimeout(() => {
      this.playNoise(0.055, 1950, 0.18, 'bandpass', 'weapons');
      this.playTone(190, 92, 0.06, 0.13, 'triangle', 'weapons');
    }, 175);
  }

  public playDryFire(): void {
    if (!this.sfxEnabled) return;
    // Crisp metallic hammer/firing-pin click
    this.playNoise(0.022, 2350, 0.14, 'bandpass', 'weapons');
    this.playTone(210, 88, 0.025, 0.08, 'triangle', 'weapons');
  }

  public playExplosion(scale = 1): void {
    this.playNoise(0.55 * Math.min(1.5, scale), 240, 0.45, 'lowpass', 'explosions');
    this.playTone(105, 22, 0.48, 0.38, 'sawtooth', 'explosions');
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
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.getSaturationCurve();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(f1, now);
    osc1.frequency.exponentialRampToValueAtTime(Math.max(24, f1 * endMult), now + dur);
    osc2.frequency.setValueAtTime(f2, now);
    osc2.frequency.exponentialRampToValueAtTime(Math.max(24, f2 * endMult), now + dur);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoffHz, now);
    filt.frequency.exponentialRampToValueAtTime(Math.max(70, cutoffHz * 0.38), now + dur);
    filt.Q.setValueAtTime(3.0, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.028);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc1.connect(shaper);
    osc2.connect(shaper);
    shaper.connect(filt).connect(gain).connect(out);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.03);
    osc2.stop(now + dur + 0.03);
  }

  public playPowerup(): void {
    if (!this.sfxEnabled) return;
    // Heavy ominous upgrade/purchase cue: iron vault lock slam + low dissonant horror dread swell (NOT high-pitched)
    this.playTone(96, 34, 0.24, 0.28, 'sine', 'ui');
    this.playDarkHorrorStinger(73.42, 77.78, 0.86, 0.36, 0.22, 290, 'ui');
    this.playNoise(0.065, 580, 0.16, 'bandpass', 'ui');
  }

  public playMasteryRankUp(): void {
    if (!this.sfxEnabled) return;
    // Terrifying dark cathedral iron-bell toll + seismic sub drop + low tritone brass roar
    this.playTone(86, 26, 0.58, 0.36, 'sine', 'ui');
    this.playDarkHorrorStinger(73.42, 103.83, 0.88, 0.72, 0.28, 340, 'ui');
    setTimeout(() => {
      this.playDarkHorrorStinger(65.41, 69.3, 0.82, 0.65, 0.24, 260, 'ui');
      this.playNoise(0.28, 220, 0.2, 'lowpass', 'ui');
    }, 180);
  }

  public playDoor(): void {
    if (!this.sfxEnabled) return;
    // Heavy rusted iron door slam + low metallic scrape
    this.playTone(118, 38, 0.16, 0.18, 'triangle', 'ui');
    this.playNoise(0.14, 420, 0.13, 'lowpass', 'ui');
  }

  public playPlayerHurt(): void {
    this.playTone(135, 44, 0.2, 0.26, 'sawtooth', 'explosions');
    this.playNoise(0.16, 300, 0.18, 'lowpass', 'explosions');
  }

  public playZombieGrowl(isBoss = false): void {
    if (!this.sfxEnabled) return;
    const base = isBoss ? 85 : 135 + Math.random() * 45;
    this.playTone(base, base * 0.55, isBoss ? 0.45 : 0.22, isBoss ? 0.16 : 0.07, 'sawtooth', 'monsters');
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.sfxEnabled) return;
    this.playTone(on ? 1580 : 1120, on ? 720 : 520, 0.032, 0.11, 'square', 'ambience');
    this.playNoise(0.025, on ? 3200 : 2100, 0.08, 'highpass', 'ambience');
  }

  public playFlashlightFlicker(): void {
    if (!this.sfxEnabled) return;
    this.playNoise(0.045, 2800 + Math.random() * 1400, 0.045, 'bandpass', 'ambience');
    this.playTone(120, 96, 0.06, 0.03, 'sawtooth', 'ambience');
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
    const gainScale = (1 - dist * 0.72) * 0.24;
    if (gainScale <= 0.015) return;

    const now = ctx.currentTime;
    const dur = variant === 'roar' ? 1.18 : variant === 'banshee' ? 1.08 : 0.92;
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
    formant.frequency.setValueAtTime(formantHz * (1 - dist * 0.28), now);
    formant.frequency.exponentialRampToValueAtTime(Math.max(240, formantHz * 0.65), now + dur);
    formant.Q.value = variant === 'banshee' ? 4.2 : 2.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gainScale, now + 0.075);
    env.gain.setValueAtTime(gainScale * 0.92, now + dur * 0.42);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    // Primary vocal-cord oscillator + eerie dissonant tritone overtone
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(startHz, now);
    osc1.frequency.exponentialRampToValueAtTime(peakHz, now + dur * 0.26);
    osc1.frequency.exponentialRampToValueAtTime(Math.max(60, endHz), now + dur);

    const osc2 = ctx.createOscillator();
    osc2.type = variant === 'roar' ? 'sawtooth' : 'square';
    osc2.frequency.setValueAtTime(startHz * 1.414, now);
    osc2.frequency.exponentialRampToValueAtTime(peakHz * 1.38, now + dur * 0.28);
    osc2.frequency.exponentialRampToValueAtTime(Math.max(60, endHz * 1.33), now + dur);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.42;

    // Chaotic throat-rattle FM vibrato LFO
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(vibHz, now);
    lfo.frequency.linearRampToValueAtTime(vibHz * 0.65, now + dur);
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

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);
    osc1.stop(now + dur + 0.04);
    osc2.stop(now + dur + 0.04);
    lfo.stop(now + dur + 0.04);

    // Layered raspy breathy air-shriek noise
    this.playNoise(dur * 0.85, formantHz * 1.15, gainScale * 0.65, 'bandpass', 'monsters');
  }

  public playMelee(): void {
    this.playNoise(0.14, 900, 0.2, 'bandpass', 'explosions');
    this.playTone(210, 70, 0.12, 0.18, 'triangle', 'explosions');
  }

  public playThunder(): void {
    this.playNoise(0.9, 140, 0.16, 'lowpass', 'ambience');
  }

  public playFootstep(sprinting = false): void {
    this.playNoise(0.045, sprinting ? 480 : 320, sprinting ? 0.065 : 0.04, 'lowpass', 'explosions');
  }

  public playJumpPad(): void {
    if (!this.sfxEnabled) return;
    // Heavy industrial pneumatic launch burst (low & punchy, not high-pitched)
    this.playTone(95, 220, 0.22, 0.24, 'triangle', 'ui');
    this.playNoise(0.22, 480, 0.2, 'lowpass', 'ui');
  }

  public playZipLineStart(): void {
    if (!this.sfxEnabled) return;
    // Heavy rusted steel cable latch + gritty wire grind
    this.playTone(165, 110, 0.09, 0.16, 'triangle', 'ui');
    this.playNoise(0.26, 780, 0.15, 'bandpass', 'ui');
  }

  public playTrapActivate(kind: 'tesla' | 'cryo' | 'flame'): void {
    if (!this.sfxEnabled) return;
    if (kind === 'tesla') {
      this.playDarkHorrorStinger(110, 155.56, 0.78, 0.28, 0.22, 480, 'explosions');
      this.playNoise(0.24, 980, 0.18, 'bandpass', 'explosions');
    } else if (kind === 'cryo') {
      this.playNoise(0.38, 680, 0.2, 'bandpass', 'explosions');
      this.playTone(210, 72, 0.3, 0.18, 'sine', 'explosions');
    } else {
      this.playNoise(0.38, 360, 0.28, 'lowpass', 'explosions');
      this.playTone(130, 48, 0.32, 0.24, 'sawtooth', 'explosions');
    }
  }

  public playPrepTick(urgent = false): void {
    if (!this.sfxEnabled) return;
    // Ominous low iron clock-tower thud (never high-pitched beeping)
    const freq = urgent ? 118 : 88;
    this.playTone(freq, freq * 0.52, 0.11, urgent ? 0.2 : 0.13, 'sine', 'ui');
    this.playNoise(0.032, urgent ? 460 : 320, urgent ? 0.09 : 0.05, 'bandpass', 'ui');
  }

  public playPrepComplete(): void {
    if (!this.sfxEnabled) return;
    // Spine-chilling low containment breach war-horn + booming dread impact
    this.playTone(88, 28, 0.55, 0.34, 'sine', 'ui');
    this.playDarkHorrorStinger(92.5, 98.0, 0.76, 0.85, 0.28, 330, 'ui');
    this.playNoise(0.42, 240, 0.18, 'lowpass', 'ui');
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
    this.stopAmbientMusic();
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
    this.musicMasterComp = null;
    this.cachedConvolver = null;
    this.cachedWetLp = null;
    this.gunNoiseBuffer = null;
    this.reverbImpulseBuffer = null;
    this.hatBuffer = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
