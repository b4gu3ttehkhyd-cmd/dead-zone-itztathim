import { WeaponId } from './config';
import { computeLowHpPanicMetrics, computeProximityStaticIntensity } from './horrorAtmosphere';

export type MusicTrack = 'menu' | 'combat' | 'boss';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicBus: GainNode | null = null;
  private menuMusicStep = 0;
  private normalMusicStep = 0;
  private bossMusicStep = 0;
  private currentTrack: MusicTrack = 'combat';
  private musicActive = false;
  private hatBuffer: AudioBuffer | null = null;
  private staticNoiseNode: AudioBufferSourceNode | null = null;
  private staticGainNode: GainNode | null = null;
  private dreadOscNode: OscillatorNode | null = null;
  private dreadGainNode: GainNode | null = null;
  private heartbeatAccum = 0;
  private breathAccum = 0;
  private creakTimer = 7.5;
  public musicEnabled = true;
  public sfxEnabled = true;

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

  public init(): void {
    const ctx = this.ensureContext();
    if (this.musicActive && this.musicEnabled && this.musicTimer === null && ctx) {
      this.startMusic(this.currentTrack);
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopAmbientMusic(true);
    } else if (this.musicActive) {
      this.startMusic(this.currentTrack);
    }
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (!enabled) {
      this.silenceHorrorAmbience();
    }
  }

  private getHatBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.hatBuffer && this.hatBuffer.sampleRate === this.ctx.sampleRate) return this.hatBuffer;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.04));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    this.hatBuffer = buf;
    return buf;
  }

  public startAmbientMusic(bossMode = false): void {
    this.startMusic(bossMode ? 'boss' : 'combat');
  }

  public startMusic(track: MusicTrack): void {
    this.musicActive = true;
    if (this.musicTimer !== null && this.currentTrack === track && this.musicEnabled) {
      this.ensureContext();
      return;
    }
    this.currentTrack = track;
    if (!this.musicEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Immediately stop & fade out any currently playing track so tracks never overlap
    this.stopAmbientMusic(true);
    if (track === 'boss') {
      this.bossMusicStep = 0;
    }

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1, ctx.currentTime);
    bus.connect(ctx.destination);
    this.musicBus = bus;

    if (track === 'menu') {
      // Eerie survival-horror abandoned corridor soundscape (detuned dark drone, dissonant cold echoes)
      const intervalMs = 640;
      const stepSec = intervalMs / 1000;
      const droneRoots = [55.0, 51.91, 49.0, 58.27]; // A1, Ab1, G1, Bb1 (unsettling chromatic minor drift)
      const eerieNotes = [
        220.0, 233.08, 0, 196.0,
        0, 261.63, 246.94, 0,
        174.61, 0, 164.81, 0,
        207.65, 0, 196.0, 0,
      ];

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

        // 1. Hollow detuned dark corridor drone on every 8-step bar
        if (stepInBar === 0) {
          const rootFreq = droneRoots[barIdx];
          const drone1 = this.ctx.createOscillator();
          const drone2 = this.ctx.createOscillator();
          const pf = this.ctx.createBiquadFilter();
          const pg = this.ctx.createGain();
          drone1.type = 'sawtooth';
          drone2.type = 'triangle';
          drone1.frequency.setValueAtTime(rootFreq, now);
          drone2.frequency.setValueAtTime(rootFreq * 1.498, now); // slightly flat fifth for eerie tension
          pf.type = 'lowpass';
          pf.frequency.setValueAtTime(240, now);
          pf.frequency.exponentialRampToValueAtTime(140, now + stepSec * 7.6);
          pg.gain.setValueAtTime(0.001, now);
          pg.gain.linearRampToValueAtTime(0.048, now + 0.9);
          pg.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 7.9);
          drone1.connect(pf);
          drone2.connect(pf);
          pf.connect(pg).connect(bus);
          drone1.start(now);
          drone2.start(now);
          drone1.stop(now + stepSec * 8.0);
          drone2.stop(now + stepSec * 8.0);
        }

        // 2. Sparse cold haunting piano / iron-bell chime echoing down an empty hallway
        const noteFreq = eerieNotes[step % eerieNotes.length];
        if (noteFreq > 0) {
          const osc = this.ctx.createOscillator();
          const detuneOsc = this.ctx.createOscillator();
          const af = this.ctx.createBiquadFilter();
          const ag = this.ctx.createGain();
          osc.type = 'sine';
          detuneOsc.type = 'triangle';
          osc.frequency.setValueAtTime(noteFreq, now);
          detuneOsc.frequency.setValueAtTime(noteFreq * 1.004, now);
          af.type = 'lowpass';
          af.frequency.setValueAtTime(880, now);
          af.frequency.exponentialRampToValueAtTime(280, now + 1.35);
          ag.gain.setValueAtTime(0.001, now);
          ag.gain.linearRampToValueAtTime(0.032, now + 0.04);
          ag.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
          osc.connect(af);
          detuneOsc.connect(af);
          af.connect(ag).connect(bus);
          osc.start(now);
          detuneOsc.start(now);
          osc.stop(now + 1.5);
          detuneOsc.stop(now + 1.5);
        }

        // 3. Distant muffled hallway thud every half bar
        if (stepInBar === 0 || stepInBar === 4) {
          const pulse = this.ctx.createOscillator();
          const pg = this.ctx.createGain();
          pulse.type = 'sine';
          pulse.frequency.setValueAtTime(stepInBar === 0 ? 64 : 56, now);
          pulse.frequency.exponentialRampToValueAtTime(30, now + 0.24);
          pg.gain.setValueAtTime(stepInBar === 0 ? 0.042 : 0.024, now);
          pg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
          pulse.connect(pg).connect(bus);
          pulse.start(now);
          pulse.stop(now + 0.3);
        }
      };

      playMenuStep();
      this.musicTimer = window.setInterval(playMenuStep, intervalMs);
      return;
    }

    const bossMode = track === 'boss';
    const intervalMs = bossMode ? 260 : 390;
    const stepSec = intervalMs / 1000;
    // Oppressive dark horror bass drone & minor/tritone stalker pulses
    const bassNotes = bossMode
      ? [65.41, 65.41, 69.3, 61.74, 65.41, 77.78, 69.3, 61.74]
      : [55.0, 55.0, 58.27, 51.91, 55.0, 61.74, 58.27, 49.0];
    const dreadNotes = bossMode
      ? [130.81, 138.59, 155.56, 123.47, 138.59, 116.54, 130.81, 123.47]
      : [164.81, 0, 155.56, 0, 146.83, 138.59, 0, 130.81];

    const playStep = () => {
      if (!this.musicEnabled || !this.ctx || this.musicBus !== bus) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
        return;
      }
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const step = bossMode ? this.bossMusicStep++ : this.normalMusicStep++;
      const bassFreq = bassNotes[step % bassNotes.length];

      // 1. Dark bowed/industrial sub-drone pulse
      if (bossMode || step % 2 === 0) {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bassFreq, now);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(bossMode ? 360 : 230, now);
        filt.frequency.exponentialRampToValueAtTime(bossMode ? 140 : 105, now + stepSec * 1.4);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(bossMode ? 0.068 : 0.048, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 1.55);
        osc.connect(filt).connect(gain).connect(bus);
        osc.start(now);
        osc.stop(now + stepSec * 1.6);
      }

      // 2. Eerie dissonant horror string/metallic tension swell
      const note = dreadNotes[(step >> 1) % dreadNotes.length];
      if (note > 0 && (bossMode ? step % 2 === 0 : step % 4 === 0)) {
        const lead = this.ctx.createOscillator();
        const detune = this.ctx.createOscillator();
        const lf = this.ctx.createBiquadFilter();
        const lg = this.ctx.createGain();
        lead.type = bossMode ? 'sawtooth' : 'triangle';
        detune.type = 'sine';
        lead.frequency.setValueAtTime(note, now);
        detune.frequency.setValueAtTime(note * 1.012, now);
        lf.type = 'bandpass';
        lf.frequency.setValueAtTime(bossMode ? 680 : 520, now);
        lf.Q.setValueAtTime(2.4, now);
        lg.gain.setValueAtTime(0.001, now);
        lg.gain.linearRampToValueAtTime(bossMode ? 0.036 : 0.026, now + 0.08);
        lg.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 2.2);
        lead.connect(lf);
        detune.connect(lf);
        lf.connect(lg).connect(bus);
        lead.start(now);
        detune.start(now);
        lead.stop(now + stepSec * 2.3);
        detune.stop(now + stepSec * 2.3);
      }

      // 3. Heavy ominous heartbeat / industrial corridor thump
      if (bossMode ? step % 2 === 0 : step % 4 === 0 || step % 8 === 1) {
        const kick = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(bossMode ? 102 : 76, now);
        kick.frequency.exponentialRampToValueAtTime(30, now + 0.16);
        kg.gain.setValueAtTime(bossMode ? 0.084 : 0.056, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        kick.connect(kg).connect(bus);
        kick.start(now);
        kick.stop(now + 0.2);
      }

      // 4. Subtle metallic scrape / static tick on boss offbeats
      if (bossMode && step % 4 === 3) {
        const buf = this.getHatBuffer();
        if (buf) {
          const src = this.ctx.createBufferSource();
          src.buffer = buf;
          const hf = this.ctx.createBiquadFilter();
          hf.type = 'bandpass';
          hf.frequency.setValueAtTime(2400, now);
          const hg = this.ctx.createGain();
          hg.gain.setValueAtTime(0.018, now);
          hg.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
          src.connect(hf).connect(hg).connect(bus);
          src.start(now);
        }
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
    if (this.musicBus) {
      const oldBus = this.musicBus;
      this.musicBus = null;
      try {
        if (this.ctx && this.ctx.state === 'running') {
          const now = this.ctx.currentTime;
          oldBus.gain.cancelScheduledValues(now);
          oldBus.gain.setValueAtTime(Math.max(0.0001, oldBus.gain.value), now);
          oldBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
          window.setTimeout(() => {
            try {
              oldBus.disconnect();
            } catch {
              // ignore
            }
          }, 60);
        } else {
          oldBus.disconnect();
        }
      } catch {
        // ignore
      }
    }
  }

  private playNoise(duration: number, filterFreq: number, volume: number, type: BiquadFilterType = 'bandpass'): void {
    if (!this.sfxEnabled) return;
    this.init();
    if (!this.ctx) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.38));

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(filterFreq, this.ctx.currentTime);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    src.connect(filt).connect(gain).connect(this.ctx.destination);
    src.start();
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    wave: OscillatorType = 'sawtooth'
  ): void {
    if (!this.sfxEnabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playShoot(weaponId: WeaponId, boosted = false): void {
    if (!this.sfxEnabled) return;
    const boost = boosted ? 1.2 : 1.0;
    switch (weaponId) {
      case 'shotgun':
      case 'autoshotgun':
        // Heavy booming corridor-reverberant 12-gauge blast
        this.playNoise(0.32, 460, 0.27 * boost, 'lowpass');
        this.playTone(124, 30, 0.24, 0.24 * boost, 'triangle');
        break;
      case 'sniper':
        // Deep muffled bolt-action rifle crack & echoing tail
        this.playNoise(0.34, 980, 0.24 * boost, 'lowpass');
        this.playTone(310, 48, 0.28, 0.22 * boost, 'sawtooth');
        break;
      case 'rpg':
        this.playNoise(0.38, 360, 0.28 * boost, 'lowpass');
        this.playTone(105, 28, 0.34, 0.26 * boost, 'sawtooth');
        break;
      case 'railgun':
        // Heavy industrial arc-welder discharge
        this.playTone(640, 95, 0.34, 0.24 * boost, 'sawtooth');
        this.playTone(1120, 220, 0.26, 0.14 * boost, 'sine');
        this.playNoise(0.24, 1450, 0.18 * boost, 'bandpass');
        break;
      case 'deagle':
        // Heavy .50 cal booming indoor report
        this.playNoise(0.24, 620, 0.24 * boost, 'lowpass');
        this.playTone(175, 44, 0.19, 0.22 * boost, 'triangle');
        break;
      case 'smg':
        // Muffled tight indoor submachine burst
        this.playNoise(0.095, 920, 0.13 * boost, 'lowpass');
        this.playTone(215, 72, 0.075, 0.095 * boost, 'triangle');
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
        // Heavy muffled realistic service pistol / carbine report
        this.playNoise(0.16, 760, 0.18 * boost, 'lowpass');
        this.playTone(185, 56, 0.12, 0.15 * boost, 'triangle');
    }
  }

  private playPoopCannonFire(boost = 1.0): void {
    if (!this.sfxEnabled) return;
    this.init();
    if (!this.ctx) return;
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

    osc.connect(filt).connect(gain).connect(this.ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.37);
    lfo.stop(now + 0.37);

    // Hollow rubber plunger "THOOP!" pop at launch
    this.playTone(170, 520, 0.065, 0.18 * boost, 'sine');
    // Wet pressurized sputter noise
    this.playNoise(0.22, 480, 0.18 * boost, 'bandpass');
  }

  public playPoopSplat(scale = 1): void {
    if (!this.sfxEnabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(1.25, Math.max(0.7, scale));
    // Wet squishy splat-squelch noise sweep
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.28));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
    }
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
    src.connect(filt).connect(g).connect(this.ctx.destination);
    src.start(now);

    // Bubbly cartoon squelch bloops
    this.playTone(280, 95, 0.14, 0.22 * vol, 'triangle');
    setTimeout(() => this.playTone(420, 180, 0.08, 0.12 * vol, 'sine'), 55);
  }

  public playToiletFlush(): void {
    if (!this.sfxEnabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Metallic flush handle clack
    this.playTone(720, 460, 0.055, 0.12, 'square');
    // Swirling toilet flush whoosh sweeping downward then refilling
    const dur = 1.05;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(Math.min(1, t * 4.5) * (Math.PI / 2)) * (1 - t * 0.72);
      data[i] = (Math.random() * 2 - 1) * env;
    }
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
    src.connect(filt).connect(g).connect(this.ctx.destination);
    src.start(now + 0.04);
    // Funny final gulping glug!
    setTimeout(() => this.playTone(190, 82, 0.14, 0.14, 'sine'), 640);
  }

  private playChickenFire(boost = 1.0): void {
    if (!this.sfxEnabled) return;
    this.init();
    if (!this.ctx) return;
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

    osc.connect(formant).connect(gain).connect(this.ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.48);
    lfo.stop(now + 0.48);

    // Pneumatic launch thump
    this.playTone(190, 90, 0.08, 0.16 * boost, 'triangle');
  }

  public playChickenImpact(scale = 1): void {
    if (!this.sfxEnabled) return;
    const vol = Math.min(1.25, Math.max(0.7, scale));
    // Comedic rubber-chicken honk + feather burst pop!
    this.playTone(540, 290, 0.14, 0.2 * vol, 'sawtooth');
    setTimeout(() => this.playTone(720, 460, 0.09, 0.14 * vol, 'square'), 45);
    this.playNoise(0.2, 1900, 0.2 * vol, 'bandpass');
  }

  public playChickenReload(): void {
    if (!this.sfxEnabled) return;
    // Double rubber-chicken squeeze squeak!
    this.playTone(420, 760, 0.09, 0.14, 'sawtooth');
    setTimeout(() => this.playTone(740, 380, 0.14, 0.14, 'sawtooth'), 140);
  }

  public playVineBoom(boost = 1.0): void {
    if (!this.sfxEnabled) return;
    this.init();
    if (!this.ctx) return;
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
    sub.connect(subGain).connect(this.ctx.destination);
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
    punch.connect(punchFilt).connect(punchGain).connect(this.ctx.destination);
    punch.start(now);
    punch.stop(now + 0.44);

    // Crisp slap transient + booming lowpass noise tail
    this.playNoise(0.45, 220, 0.28 * boost, 'lowpass');
    this.playTone(880, 140, 0.045, 0.14 * boost, 'square');
  }

  public playVineBoomReload(): void {
    if (!this.sfxEnabled) return;
    // Comedic DJ record-scratch zip!
    this.playTone(260, 1280, 0.08, 0.14, 'sawtooth');
    setTimeout(() => this.playTone(1240, 220, 0.11, 0.15, 'sawtooth'), 95);
    setTimeout(() => this.playTone(160, 62, 0.16, 0.18, 'sine'), 210);
  }

  private playJupiterFire(boost = 1.0): void {
    if (!this.sfxEnabled) return;
    this.init();
    if (!this.ctx) return;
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
    filt.connect(gain).connect(this.ctx.destination);
    horn1.start(now);
    horn2.start(now);
    horn1.stop(now + 0.48);
    horn2.stop(now + 0.48);

    // VHS static ping
    this.playNoise(0.26, 2600, 0.14 * boost, 'bandpass');
    this.playTone(1320, 440, 0.18, 0.1 * boost, 'sine');
  }

  public playJupiterImpact(scale = 1): void {
    if (!this.sfxEnabled) return;
    const vol = Math.min(1.3, Math.max(0.75, scale));
    // Giant gravity-anomaly BWAAAHM + eerie VHS glitch chime
    this.playTone(92, 26, 0.65, 0.34 * vol, 'sawtooth');
    this.playTone(97, 29, 0.62, 0.24 * vol, 'triangle');
    this.playNoise(0.5, 320, 0.3 * vol, 'lowpass');
    setTimeout(() => this.playTone(1480, 620, 0.2, 0.12 * vol, 'square'), 80);
  }

  public playJupiterReload(): void {
    if (!this.sfxEnabled) return;
    // Retro VHS tape rewind whir + lock clunk
    this.playTone(320, 1450, 0.22, 0.12, 'sawtooth');
    setTimeout(() => this.playTone(1450, 480, 0.18, 0.11, 'triangle'), 230);
    setTimeout(() => this.playTone(220, 110, 0.09, 0.14, 'square'), 430);
  }

  public playHit(isHeadshot = false): void {
    if (isHeadshot) {
      this.playTone(1320, 1880, 0.08, 0.14, 'triangle');
    } else {
      this.playTone(620, 380, 0.05, 0.1, 'sine');
    }
  }

  public playReload(): void {
    this.playTone(340, 520, 0.07, 0.1, 'square');
    setTimeout(() => this.playTone(460, 720, 0.08, 0.1, 'triangle'), 160);
  }

  public playDryFire(): void {
    this.playTone(620, 260, 0.045, 0.09, 'square');
  }

  public playExplosion(scale = 1): void {
    this.playNoise(0.45 * Math.min(1.5, scale), 260, 0.32, 'lowpass');
    this.playTone(110, 24, 0.42, 0.28, 'sawtooth');
  }

  public playPowerup(): void {
    this.playTone(520, 880, 0.12, 0.14, 'sine');
    setTimeout(() => this.playTone(780, 1280, 0.16, 0.14, 'triangle'), 100);
  }

  public playMasteryRankUp(): void {
    if (!this.sfxEnabled) return;
    this.playTone(523, 659, 0.12, 0.22, 'sine');
    setTimeout(() => this.playTone(659, 784, 0.12, 0.22, 'sine'), 90);
    setTimeout(() => this.playTone(784, 1046, 0.2, 0.28, 'triangle'), 180);
  }

  public playDoor(): void {
    this.playTone(180, 110, 0.12, 0.12, 'square');
  }

  public playPlayerHurt(): void {
    this.playTone(150, 55, 0.18, 0.2, 'sawtooth');
    this.playNoise(0.14, 340, 0.15, 'lowpass');
  }

  public playZombieGrowl(isBoss = false): void {
    if (!this.sfxEnabled) return;
    const base = isBoss ? 85 : 135 + Math.random() * 45;
    this.playTone(base, base * 0.55, isBoss ? 0.45 : 0.22, isBoss ? 0.16 : 0.07, 'sawtooth');
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.sfxEnabled) return;
    this.playTone(on ? 1580 : 1120, on ? 720 : 520, 0.032, 0.11, 'square');
    this.playNoise(0.025, on ? 3200 : 2100, 0.08, 'highpass');
  }

  public playFlashlightFlicker(): void {
    if (!this.sfxEnabled) return;
    this.playNoise(0.045, 2800 + Math.random() * 1400, 0.045, 'bandpass');
    this.playTone(120, 96, 0.06, 0.03, 'sawtooth');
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

    osc1.connect(formant);
    osc2.connect(osc2Gain);
    osc2Gain.connect(formant);
    formant.connect(env);
    env.connect(ctx.destination);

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
    echoGain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);
    osc1.stop(now + dur + 0.04);
    osc2.stop(now + dur + 0.04);
    lfo.stop(now + dur + 0.04);

    // Layered raspy breathy air-shriek noise
    this.playNoise(dur * 0.85, formantHz * 1.15, gainScale * 0.65, 'bandpass');
  }

  public playMelee(): void {
    this.playNoise(0.14, 900, 0.2, 'bandpass');
    this.playTone(210, 70, 0.12, 0.18, 'triangle');
  }

  public playThunder(): void {
    this.playNoise(0.9, 140, 0.16, 'lowpass');
  }

  public playFootstep(sprinting = false): void {
    this.playNoise(0.045, sprinting ? 480 : 320, sprinting ? 0.065 : 0.04, 'lowpass');
  }

  public playJumpPad(): void {
    if (!this.sfxEnabled) return;
    this.playTone(190, 760, 0.24, 0.22, 'sine');
    this.playTone(320, 1180, 0.2, 0.12, 'triangle');
    this.playNoise(0.18, 1200, 0.14, 'bandpass');
  }

  public playZipLineStart(): void {
    if (!this.sfxEnabled) return;
    this.playTone(620, 980, 0.09, 0.14, 'square');
    this.playNoise(0.24, 2100, 0.12, 'bandpass');
    setTimeout(() => this.playTone(880, 1340, 0.12, 0.09, 'triangle'), 70);
  }

  public playTrapActivate(kind: 'tesla' | 'cryo' | 'flame'): void {
    if (!this.sfxEnabled) return;
    if (kind === 'tesla') {
      this.playTone(240, 1420, 0.22, 0.18, 'sawtooth');
      this.playNoise(0.26, 2600, 0.16, 'bandpass');
    } else if (kind === 'cryo') {
      this.playNoise(0.38, 1800, 0.18, 'highpass');
      this.playTone(920, 340, 0.28, 0.14, 'sine');
    } else {
      this.playNoise(0.36, 420, 0.24, 'lowpass');
      this.playTone(160, 70, 0.3, 0.2, 'sawtooth');
    }
  }

  public playPrepTick(urgent = false): void {
    if (!this.sfxEnabled) return;
    const freq = urgent ? 960 : 680;
    this.playTone(freq, freq * 0.92, 0.08, urgent ? 0.16 : 0.1, 'triangle');
  }

  public playPrepComplete(): void {
    if (!this.sfxEnabled) return;
    this.playTone(580, 880, 0.14, 0.18, 'triangle');
    setTimeout(() => this.playTone(880, 1180, 0.2, 0.2, 'sine'), 110);
  }

  private ensureHorrorAmbienceNodes(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.staticGainNode && this.dreadGainNode) return;

    // Looping analog static noise buffer (2 seconds)
    const sampleRate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const staticSrc = this.ctx.createBufferSource();
    staticSrc.buffer = buf;
    staticSrc.loop = true;
    const staticFilter = this.ctx.createBiquadFilter();
    staticFilter.type = 'bandpass';
    staticFilter.frequency.setValueAtTime(1750, this.ctx.currentTime);
    staticFilter.Q.setValueAtTime(1.1, this.ctx.currentTime);
    const staticGain = this.ctx.createGain();
    staticGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    staticSrc.connect(staticFilter).connect(staticGain).connect(this.ctx.destination);
    staticSrc.start();

    const dreadOsc = this.ctx.createOscillator();
    dreadOsc.type = 'triangle';
    dreadOsc.frequency.setValueAtTime(46, this.ctx.currentTime);
    const dreadFilter = this.ctx.createBiquadFilter();
    dreadFilter.type = 'lowpass';
    dreadFilter.frequency.setValueAtTime(115, this.ctx.currentTime);
    const dreadGain = this.ctx.createGain();
    dreadGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    dreadOsc.connect(dreadFilter).connect(dreadGain).connect(this.ctx.destination);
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
    lub.connect(lg).connect(this.ctx.destination);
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
    dub.connect(dg).connect(this.ctx.destination);
    dub.start(dubAt);
    dub.stop(dubAt + 0.18);
  }

  private playPanickedBreath(intensity: number): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const dur = 0.42;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(t * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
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
    src.connect(filt).connect(g).connect(this.ctx.destination);
    src.start(now);
  }

  private playDistantCreak(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxEnabled) return;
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
    osc.connect(filt).connect(g).connect(this.ctx.destination);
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
    this.hatBuffer = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
