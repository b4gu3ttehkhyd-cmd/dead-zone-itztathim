import { WeaponId } from './config';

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
      // Moody, cinematic dark-tactical Main Menu theme (D minor -> Bb -> F -> A progression)
      const intervalMs = 380;
      const stepSec = intervalMs / 1000;
      const chordRoots = [146.83, 116.54, 174.61, 164.81]; // D3, Bb2, F3, E3
      const chordFifths = [220.0, 174.61, 261.63, 220.0]; // A3, F3, C4, A3
      const bassRoots = [73.42, 116.54, 87.31, 110.0]; // D2, Bb2, F2, A2
      // Haunting melodic arpeggio motif (D minor tactical lobby feel)
      const arpNotes = [
        293.66, 349.23, 440.0, 329.63, // D4, F4, A4, E4
        233.08, 293.66, 349.23, 293.66, // Bb3, D4, F4, D4
        261.63, 349.23, 440.0, 523.25, // C4, F4, A4, C5
        220.0, 329.63, 440.0, 329.63, // A3, E4, A4, E4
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
        const barIdx = (step >> 3) % chordRoots.length;
        const stepInBar = step % 8;

        // 1. Lush warm dark synth pad on each 8-step bar
        if (stepInBar === 0) {
          const rootFreq = chordRoots[barIdx];
          const fifthFreq = chordFifths[barIdx];

          const pad1 = this.ctx.createOscillator();
          const pad2 = this.ctx.createOscillator();
          const pf = this.ctx.createBiquadFilter();
          const pg = this.ctx.createGain();
          pad1.type = 'sawtooth';
          pad2.type = 'triangle';
          pad1.frequency.setValueAtTime(rootFreq, now);
          pad2.frequency.setValueAtTime(fifthFreq, now);
          pf.type = 'lowpass';
          pf.frequency.setValueAtTime(760, now);
          pf.frequency.exponentialRampToValueAtTime(420, now + stepSec * 7.2);
          pg.gain.setValueAtTime(0.001, now);
          pg.gain.linearRampToValueAtTime(0.038, now + 0.28);
          pg.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 7.6);
          pad1.connect(pf);
          pad2.connect(pf);
          pf.connect(pg).connect(bus);
          pad1.start(now);
          pad2.start(now);
          pad1.stop(now + stepSec * 7.8);
          pad2.stop(now + stepSec * 7.8);
        }

        // 2. Calm pulsing lobby bass (audible on all speakers)
        if (stepInBar === 0 || stepInBar === 4 || stepInBar === 6) {
          const bassFreq = bassRoots[barIdx];
          const bass = this.ctx.createOscillator();
          const bf = this.ctx.createBiquadFilter();
          const bg = this.ctx.createGain();
          bass.type = 'sawtooth';
          bass.frequency.setValueAtTime(bassFreq * (bassFreq < 90 ? 2 : 1), now);
          bf.type = 'lowpass';
          bf.frequency.setValueAtTime(360, now);
          bg.gain.setValueAtTime(0.001, now);
          bg.gain.linearRampToValueAtTime(stepInBar === 0 ? 0.055 : 0.038, now + 0.03);
          bg.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 1.7);
          bass.connect(bf).connect(bg).connect(bus);
          bass.start(now);
          bass.stop(now + stepSec * 1.75);
        }

        // 3. Haunting tactical piano/bell arpeggio melody
        if (step % 2 === 0 && step % 16 !== 14) {
          const noteFreq = arpNotes[(step >> 1) % arpNotes.length];
          const arp = this.ctx.createOscillator();
          const harmonic = this.ctx.createOscillator();
          const af = this.ctx.createBiquadFilter();
          const ag = this.ctx.createGain();
          arp.type = 'triangle';
          harmonic.type = 'sine';
          arp.frequency.setValueAtTime(noteFreq, now);
          harmonic.frequency.setValueAtTime(noteFreq * 2, now);
          af.type = 'lowpass';
          af.frequency.setValueAtTime(1600, now);
          af.frequency.exponentialRampToValueAtTime(620, now + 0.52);
          ag.gain.setValueAtTime(0.001, now);
          ag.gain.linearRampToValueAtTime(0.044, now + 0.025);
          ag.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
          const hg = this.ctx.createGain();
          hg.gain.setValueAtTime(0.18, now);
          arp.connect(af);
          harmonic.connect(hg).connect(af);
          af.connect(ag).connect(bus);
          arp.start(now);
          harmonic.start(now);
          arp.stop(now + 0.58);
          harmonic.stop(now + 0.58);
        }

        // 4. Subtle distant heartbeat thump on downbeats
        if (stepInBar === 0 || stepInBar === 1) {
          const pulse = this.ctx.createOscillator();
          const pg = this.ctx.createGain();
          pulse.type = 'sine';
          pulse.frequency.setValueAtTime(stepInBar === 0 ? 92 : 78, now);
          pulse.frequency.exponentialRampToValueAtTime(42, now + 0.14);
          pg.gain.setValueAtTime(stepInBar === 0 ? 0.048 : 0.028, now);
          pg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          pulse.connect(pg).connect(bus);
          pulse.start(now);
          pulse.stop(now + 0.17);
        }
      };

      playMenuStep();
      this.musicTimer = window.setInterval(playMenuStep, intervalMs);
      return;
    }

    const bossMode = track === 'boss';
    const intervalMs = bossMode ? 210 : 280;
    const stepSec = intervalMs / 1000;
    // Audible midrange-rich bass octaves (G2–D3 for regular combat, A2–D3 for boss) so laptop/mobile speakers reproduce them clearly
    const bassNotes = bossMode
      ? [110, 110, 130.81, 98, 110, 146.83, 130.81, 98]
      : [98, 98, 110, 87.31, 98, 116.54, 110, 87.31];
    // Dark tactical minor lead riff for regular combat vs urgent high-intensity boss motif
    const leadNotes = bossMode
      ? [220, 261.63, 293.66, 329.63, 261.63, 220, 196, 246.94]
      : [196, 233.08, 293.66, 261.63, 233.08, 293.66, 349.23, 293.66];
    const padNotes = bossMode ? [220, 196, 174.61, 164.81] : [196, 174.61, 155.56, 146.83];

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

      // 1. Driving filtered synth bassline (clearly audible on headphones & laptop speakers)
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassFreq, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(bossMode ? 760 : 580, now);
      filt.frequency.exponentialRampToValueAtTime(bossMode ? 300 : 240, now + stepSec * 0.92);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(bossMode ? 0.085 : 0.072, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 0.96);
      osc.connect(filt).connect(gain).connect(bus);
      osc.start(now);
      osc.stop(now + stepSec + 0.02);

      // 2. Subtle sub-bass layer on downbeats for headphone depth
      if (step % 2 === 0) {
        const sub = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        sub.type = 'triangle';
        sub.frequency.setValueAtTime(bassFreq * 0.5, now);
        sg.gain.setValueAtTime(0.001, now);
        sg.gain.linearRampToValueAtTime(bossMode ? 0.05 : 0.038, now + 0.02);
        sg.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 1.4);
        sub.connect(sg).connect(bus);
        sub.start(now);
        sub.stop(now + stepSec * 1.45);
      }

      // 3. Rhythmic combat lead synth (plays throughout normal waves & boss waves)
      const playLead = bossMode ? step % 2 === 0 || step % 8 === 7 : step % 2 === 0 || step % 8 === 5;
      if (playLead) {
        const lead = this.ctx.createOscillator();
        const lf = this.ctx.createBiquadFilter();
        const lg = this.ctx.createGain();
        lead.type = bossMode ? 'square' : 'triangle';
        const leadIdx = (step >> 1) % leadNotes.length;
        const leadFreq = leadNotes[leadIdx] * (!bossMode && step % 8 === 5 ? 1.5 : 1);
        lead.frequency.setValueAtTime(leadFreq, now);
        lf.type = 'lowpass';
        lf.frequency.setValueAtTime(bossMode ? 1750 : 1450, now);
        lg.gain.setValueAtTime(0.001, now);
        lg.gain.linearRampToValueAtTime(bossMode ? 0.034 : 0.048, now + 0.022);
        lg.gain.exponentialRampToValueAtTime(0.001, now + (bossMode ? 0.3 : 0.38));
        lead.connect(lf).connect(lg).connect(bus);
        lead.start(now);
        lead.stop(now + (bossMode ? 0.32 : 0.4));
      }

      // 4. Atmospheric dark chord pad on bar starts
      if (step % 8 === 0) {
        const padFreq = padNotes[(step >> 3) % padNotes.length];
        const pad = this.ctx.createOscillator();
        const pf = this.ctx.createBiquadFilter();
        const pg = this.ctx.createGain();
        pad.type = 'sawtooth';
        pad.frequency.setValueAtTime(padFreq, now);
        pf.type = 'lowpass';
        pf.frequency.setValueAtTime(bossMode ? 900 : 720, now);
        pg.gain.setValueAtTime(0.001, now);
        pg.gain.linearRampToValueAtTime(bossMode ? 0.022 : 0.024, now + 0.14);
        pg.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 4.5);
        pad.connect(pf).connect(pg).connect(bus);
        pad.start(now);
        pad.stop(now + stepSec * 4.6);
      }

      // 5. Punchy tactical kick pulse
      if (bossMode ? step % 2 === 0 : step % 4 === 0) {
        const kick = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(bossMode ? 135 : 115, now);
        kick.frequency.exponentialRampToValueAtTime(40, now + 0.11);
        kg.gain.setValueAtTime(bossMode ? 0.088 : 0.068, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        kick.connect(kg).connect(bus);
        kick.start(now);
        kick.stop(now + 0.14);
      }

      // 6. Subtle offbeat hi-hat pulse
      if (step % 2 === 1) {
        const buf = this.getHatBuffer();
        if (buf) {
          const src = this.ctx.createBufferSource();
          src.buffer = buf;
          const hf = this.ctx.createBiquadFilter();
          hf.type = 'highpass';
          hf.frequency.setValueAtTime(6500, now);
          const hg = this.ctx.createGain();
          hg.gain.setValueAtTime(bossMode ? 0.022 : 0.014, now);
          hg.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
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
        this.playNoise(0.22, 650, 0.24 * boost, 'lowpass');
        this.playTone(150, 38, 0.18, 0.22 * boost, 'triangle');
        break;
      case 'sniper':
        this.playNoise(0.25, 1600, 0.22 * boost, 'bandpass');
        this.playTone(420, 65, 0.24, 0.2 * boost, 'sawtooth');
        break;
      case 'rpg':
        this.playNoise(0.32, 420, 0.28 * boost, 'lowpass');
        this.playTone(120, 35, 0.3, 0.25 * boost, 'sawtooth');
        break;
      case 'railgun':
        this.playTone(980, 140, 0.32, 0.24 * boost, 'sawtooth');
        this.playTone(1550, 310, 0.26, 0.16 * boost, 'sine');
        this.playNoise(0.2, 2200, 0.18 * boost, 'highpass');
        break;
      case 'deagle':
        this.playNoise(0.16, 900, 0.22 * boost, 'lowpass');
        this.playTone(220, 58, 0.14, 0.2 * boost, 'triangle');
        break;
      case 'smg':
        this.playNoise(0.07, 1500, 0.12 * boost, 'bandpass');
        this.playTone(290, 95, 0.06, 0.09 * boost, 'square');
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
        this.playNoise(0.11, 1150, 0.16 * boost, 'bandpass');
        this.playTone(240, 75, 0.09, 0.13 * boost, 'triangle');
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

  public dispose(): void {
    this.stopAmbientMusic();
    this.hatBuffer = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
