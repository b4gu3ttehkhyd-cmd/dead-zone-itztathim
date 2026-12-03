import test from 'node:test';
import assert from 'node:assert/strict';
import { DoorSoundMode, ExplosionSoundKind, MusicTrack, SoundEngine } from './sound';
import { MapStage, WeaponId } from './config';

interface MockAudioParam {
  value: number;
  setValueAtTime: (val: number, time?: number) => MockAudioParam;
  linearRampToValueAtTime: (val: number, time?: number) => MockAudioParam;
  exponentialRampToValueAtTime: (val: number, time?: number) => MockAudioParam;
  setTargetAtTime: (val: number, time?: number, tc?: number) => MockAudioParam;
  cancelScheduledValues: (time?: number) => MockAudioParam;
}

function makeParam(initial = 0): MockAudioParam {
  const param: MockAudioParam = {
    value: initial,
    setValueAtTime(val: number) {
      param.value = val;
      return param;
    },
    linearRampToValueAtTime(val: number) {
      param.value = val;
      return param;
    },
    exponentialRampToValueAtTime(val: number) {
      param.value = val;
      return param;
    },
    setTargetAtTime(val: number) {
      param.value = val;
      return param;
    },
    cancelScheduledValues() {
      return param;
    },
  };
  return param;
}

function createMockAudioContext() {
  const counts = {
    oscillators: 0,
    bufferSources: 0,
    gains: 0,
    filters: 0,
    convolvers: 0,
    waveShapers: 0,
    panners: 0,
    buffers: 0,
  };

  class MockAudioNode {
    context: unknown;
    connect(dest: unknown) {
      return dest;
    }
    disconnect() {}
  }

  class MockBuffer {
    numberOfChannels: number;
    length: number;
    sampleRate: number;
    private channels: Float32Array[];
    constructor(numberOfChannels: number, length: number, sampleRate: number) {
      this.numberOfChannels = numberOfChannels;
      this.length = length;
      this.sampleRate = sampleRate;
      this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
    }
    getChannelData(ch: number) {
      return this.channels[ch] ?? this.channels[0];
    }
  }

  class MockAudioContext {
    currentTime = 1.25;
    sampleRate = 44100;
    state: 'running' | 'suspended' = 'running';
    destination = new MockAudioNode();
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    close() {
      return Promise.resolve();
    }
    createBuffer(channels: number, length: number, sampleRate: number) {
      counts.buffers++;
      return new MockBuffer(channels, length, sampleRate);
    }
    createGain() {
      counts.gains++;
      const node = new MockAudioNode() as MockAudioNode & { gain: MockAudioParam };
      node.context = this;
      node.gain = makeParam(1);
      return node;
    }
    createBiquadFilter() {
      counts.filters++;
      const node = new MockAudioNode() as MockAudioNode & {
        type: BiquadFilterType;
        frequency: MockAudioParam;
        Q: MockAudioParam;
        gain: MockAudioParam;
      };
      node.context = this;
      node.type = 'lowpass';
      node.frequency = makeParam(350);
      node.Q = makeParam(1);
      node.gain = makeParam(0);
      return node;
    }
    createOscillator() {
      counts.oscillators++;
      const node = new MockAudioNode() as MockAudioNode & {
        type: OscillatorType;
        frequency: MockAudioParam;
        detune: MockAudioParam;
        start: () => void;
        stop: () => void;
      };
      node.context = this;
      node.type = 'sine';
      node.frequency = makeParam(440);
      node.detune = makeParam(0);
      node.start = () => {};
      node.stop = () => {};
      return node;
    }
    createBufferSource() {
      counts.bufferSources++;
      const node = new MockAudioNode() as MockAudioNode & {
        buffer: unknown;
        loop: boolean;
        playbackRate: MockAudioParam;
        start: () => void;
        stop: () => void;
      };
      node.context = this;
      node.buffer = null;
      node.loop = false;
      node.playbackRate = makeParam(1);
      node.start = () => {};
      node.stop = () => {};
      return node;
    }
    createDynamicsCompressor() {
      const node = new MockAudioNode() as MockAudioNode & {
        threshold: MockAudioParam;
        knee: MockAudioParam;
        ratio: MockAudioParam;
        attack: MockAudioParam;
        release: MockAudioParam;
      };
      node.context = this;
      node.threshold = makeParam(-24);
      node.knee = makeParam(30);
      node.ratio = makeParam(12);
      node.attack = makeParam(0.003);
      node.release = makeParam(0.25);
      return node;
    }
    createConvolver() {
      counts.convolvers++;
      const node = new MockAudioNode() as MockAudioNode & { buffer: unknown };
      node.context = this;
      node.buffer = null;
      return node;
    }
    createWaveShaper() {
      counts.waveShapers++;
      const node = new MockAudioNode() as MockAudioNode & { curve: Float32Array | null; oversample: string };
      node.context = this;
      node.curve = null;
      node.oversample = 'none';
      return node;
    }
    createStereoPanner() {
      counts.panners++;
      const node = new MockAudioNode() as MockAudioNode & { pan: MockAudioParam };
      node.context = this;
      node.pan = makeParam(0);
      return node;
    }
  }

  return { MockAudioContext, counts };
}

function withMockBrowserAudio(run: (counts: ReturnType<typeof createMockAudioContext>['counts']) => void): void {
  const { MockAudioContext, counts } = createMockAudioContext();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    AudioContext: MockAudioContext,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
  };
  try {
    run(counts);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
}

test('SoundEngine executes safely in headless environments without window', () => {
  const sfx = new SoundEngine();
  sfx.playExplosion(1.2, 'rpg');
  sfx.playDoor('open');
  sfx.playDoor('close');
  sfx.playDoor('lock');
  sfx.playDoor('breach');
  sfx.playDoor('click');
  sfx.playReload('shotgun', 2.0);
  sfx.cancelReload();
  sfx.playWeaponDraw('sniper');
  sfx.playHit(true);
  sfx.playHit(false);
  sfx.startMusic('combat', 4);
  sfx.stopAmbientMusic();
  sfx.dispose();
  assert.ok(true);
});

test('playHit keeps headshot sound silent while emitting realistic body-hit thud', () => {
  withMockBrowserAudio((counts) => {
    const sfx = new SoundEngine();
    sfx.init();
    const oscBefore = counts.oscillators;
    const srcBefore = counts.bufferSources;
    sfx.playHit(true);
    assert.equal(counts.oscillators, oscBefore, 'headshot must stay silent');
    assert.equal(counts.bufferSources, srcBefore, 'headshot must stay silent');

    sfx.playHit(false);
    assert.ok(counts.bufferSources > srcBefore, 'body hit emits physical impact noise layer');
    sfx.dispose();
  });
});

test('playExplosion and playDoor exercise every physical mode cleanly', () => {
  withMockBrowserAudio((counts) => {
    const sfx = new SoundEngine();
    const kinds: ExplosionSoundKind[] = ['frag', 'rpg', 'barrel', 'emp', 'breach', 'c4'];
    for (const kind of kinds) {
      const before = counts.oscillators + counts.bufferSources;
      sfx.playExplosion(1.1, kind);
      const after = counts.oscillators + counts.bufferSources;
      assert.ok(after > before, `explosion kind "${kind}" should schedule physical audio layers`);
    }

    const modes: DoorSoundMode[] = ['open', 'close', 'lock', 'breach', 'click'];
    for (const mode of modes) {
      const before = counts.oscillators + counts.bufferSources;
      sfx.playDoor(mode);
      const after = counts.oscillators + counts.bufferSources;
      assert.ok(after > before, `door mode "${mode}" should schedule foley layers`);
    }
    sfx.dispose();
  });
});

test('playReload schedules stages across all weapon classes and cancelReload aborts pending stages', () => {
  withMockBrowserAudio((counts) => {
    const sfx = new SoundEngine();
    const weapons: WeaponId[] = [
      'p17',
      'deagle',
      'shotgun',
      'autoshotgun',
      'sniper',
      'lmg',
      'rpg',
      'railgun',
      'carbine',
      'smg',
      'rifle',
    ];
    for (const weapon of weapons) {
      sfx.playWeaponDraw(weapon);
      sfx.playReload(weapon, 1.5);
      sfx.cancelReload();
    }
    assert.ok(counts.bufferSources > 0);
    assert.ok(counts.oscillators > 0);
    sfx.dispose();
  });
});

test('All 4 soundtracks and all 7 sector score profiles initialize and stop cleanly', () => {
  withMockBrowserAudio((counts) => {
    const sfx = new SoundEngine();
    const tracks: MusicTrack[] = ['menu', 'deterrent', 'boss', 'combat'];
    for (const track of tracks) {
      sfx.startMusic(track, 1);
    }
    const stages: MapStage[] = [1, 2, 3, 4, 5, 6, 7];
    for (const stage of stages) {
      sfx.startMusic('combat', stage);
    }
    assert.ok(counts.convolvers >= 1, 'dark catacomb hall convolver should be initialized');
    assert.ok(counts.panners > 0, 'realistic stereo orchestral panning should be used');
    sfx.stopAmbientMusic();

    // Verify remaining realistic combat & environment SFX
    sfx.playDryFire();
    sfx.playPowerup();
    sfx.playMasteryRankUp();
    sfx.playPlayerHurt();
    sfx.playZombieGrowl(false);
    sfx.playZombieGrowl(true);
    sfx.playFlashlightClick(true);
    sfx.playFlashlightFlicker();
    sfx.playMelee();
    sfx.playThunder();
    sfx.playFootstep(false);
    sfx.playFootstep(true);
    sfx.playJumpPad();
    sfx.playZipLineStart();
    sfx.playTrapActivate('tesla');
    sfx.playTrapActivate('cryo');
    sfx.playTrapActivate('flame');
    sfx.playPrepTick(false);
    sfx.playPrepTick(true);
    sfx.playPrepComplete();
    sfx.dispose();
  });
});
