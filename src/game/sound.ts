import { WeaponId } from './config';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private isBossMusic = false;
  public musicEnabled = true;
  public sfxEnabled = true;

  public init(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) this.stopAmbientMusic();
    else this.startAmbientMusic(this.isBossMusic);
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public startAmbientMusic(bossMode = false): void {
    this.isBossMusic = bossMode;
    if (!this.musicEnabled) return;
    this.init();
    if (!this.ctx) return;
    this.stopAmbientMusic();
    const intervalMs = bossMode ? 240 : 420;
    const bassNotes = bossMode ? [55, 55, 65.4, 49, 55, 73.4, 65.4, 49] : [49, 49, 55, 43.65, 49, 58.27, 55, 43.65];
    const leadNotes = bossMode ? [220, 261.6, 293.6, 329.6, 261.6, 220, 196, 246.9] : [146.8, 174.6, 164.8, 130.8];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.musicStep++;
      const freq = bassNotes[step % bassNotes.length];

      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = bossMode ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(bossMode ? 360 : 210, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(bossMode ? 0.055 : 0.04, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + intervalMs / 1000);
      osc.connect(filt).connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + intervalMs / 1000 + 0.02);

      if (step % 2 === 0) {
        const lead = this.ctx.createOscillator();
        const lg = this.ctx.createGain();
        lead.type = bossMode ? 'square' : 'sine';
        lead.frequency.setValueAtTime(leadNotes[(step >> 1) % leadNotes.length], now);
        lg.gain.setValueAtTime(0.001, now);
        lg.gain.linearRampToValueAtTime(bossMode ? 0.02 : 0.014, now + 0.04);
        lg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        lead.connect(lg).connect(this.ctx.destination);
        lead.start(now);
        lead.stop(now + 0.38);
      }
    }, intervalMs);
  }

  public stopAmbientMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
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
      default:
        this.playNoise(0.11, 1150, 0.16 * boost, 'bandpass');
        this.playTone(240, 75, 0.09, 0.13 * boost, 'triangle');
    }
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

  public dispose(): void {
    this.stopAmbientMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
