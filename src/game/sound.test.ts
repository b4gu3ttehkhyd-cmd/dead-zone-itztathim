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

test('Rapid-fire gunshots reuse shared WaveShapers, configure playback latencyHint, coalesce shotgun hits, and recover on interruption', () => {
  let capturedOptions: unknown = null;
  const listenerRef: { fn: (() => void) | null } = { fn: null };
  let resumeCalls = 0;
  let waveShaperCreates = 0;
  let bufferSourceCreates = 0;
  let mockTime = 2.0;

  class MockParam {
    value = 0;
    setValueAtTime(v: number) {
      this.value = v;
      return this;
    }
    linearRampToValueAtTime(v: number) {
      this.value = v;
      return this;
    }
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
      return this;
    }
    setTargetAtTime(v: number) {
      this.value = v;
      return this;
    }
    cancelScheduledValues() {
      return this;
    }
  }
  class MockNode {
    context: unknown;
    connect(d: unknown) {
      return d;
    }
    disconnect() {}
  }
  class BtMockAudioContext {
    sampleRate = 48000;
    state: string = 'running';
    destination = new MockNode();
    get currentTime() {
      return mockTime;
    }
    constructor(opts?: unknown) {
      capturedOptions = opts ?? null;
    }
    addEventListener(type: string, cb: () => void) {
      if (type === 'statechange') listenerRef.fn = cb;
    }
    resume() {
      resumeCalls++;
      this.state = 'running';
      return Promise.resolve();
    }
    close() {
      return Promise.resolve();
    }
    createBuffer(channels: number, length: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { getChannelData: (c: number) => data[c] ?? data[0] };
    }
    createGain() {
      const n = new MockNode() as MockNode & { gain: MockParam };
      n.context = this;
      n.gain = new MockParam();
      return n;
    }
    createBiquadFilter() {
      const n = new MockNode() as MockNode & { type: string; frequency: MockParam; Q: MockParam; gain: MockParam };
      n.context = this;
      n.type = 'lowpass';
      n.frequency = new MockParam();
      n.Q = new MockParam();
      n.gain = new MockParam();
      return n;
    }
    createOscillator() {
      const n = new MockNode() as MockNode & { type: string; frequency: MockParam; start: () => void; stop: () => void };
      n.context = this;
      n.frequency = new MockParam();
      n.start = () => {};
      n.stop = () => {};
      return n;
    }
    createBufferSource() {
      bufferSourceCreates++;
      const n = new MockNode() as MockNode & { buffer: unknown; loop: boolean; start: () => void; stop: () => void };
      n.context = this;
      n.start = () => {};
      n.stop = () => {};
      return n;
    }
    createDynamicsCompressor() {
      const n = new MockNode() as MockNode & {
        threshold: MockParam;
        knee: MockParam;
        ratio: MockParam;
        attack: MockParam;
        release: MockParam;
      };
      n.context = this;
      n.threshold = new MockParam();
      n.knee = new MockParam();
      n.ratio = new MockParam();
      n.attack = new MockParam();
      n.release = new MockParam();
      return n;
    }
    createWaveShaper() {
      waveShaperCreates++;
      const n = new MockNode() as MockNode & { curve: Float32Array | null };
      n.context = this;
      return n;
    }
  }

  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    AudioContext: BtMockAudioContext,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
  };

  try {
    const sfx = new SoundEngine();
    sfx.init();
    assert.deepEqual(capturedOptions, { latencyHint: 'playback' });
    assert.equal(waveShaperCreates, 2, 'only persistent bus WaveShapers should be created');

    // First single shot allocates full layers; zero new WaveShapers per bullet
    const firstBefore = bufferSourceCreates;
    sfx.playShoot('smg');
    const singleShotSources = bufferSourceCreates - firstBefore;
    assert.equal(singleShotSources, 4, 'single gunshot creates crack, body, mech, and tail noise layers');
    assert.equal(waveShaperCreates, 2, 'gunshot must reuse shared weapons WaveShaper');

    // Sub-36ms duplicate shot must be suppressed cleanly (0 new nodes)
    const dupBefore = bufferSourceCreates;
    mockTime += 0.01;
    sfx.playShoot('smg');
    assert.equal(bufferSourceCreates - dupBefore, 0, 'sub-36ms rapid duplicate must not stack nodes');

    // Sustained rapid spray sheds mech/tail layers cleanly
    for (let i = 0; i < 6; i++) {
      mockTime += 0.045;
      sfx.playShoot('smg');
    }
    const rapidBefore = bufferSourceCreates;
    mockTime += 0.045;
    sfx.playShoot('smg');
    const rapidShotSources = bufferSourceCreates - rapidBefore;
    assert.ok(rapidShotSources <= 2, `rapid spray shot should shed reverb tail to <=2 sources (got ${rapidShotSources})`);

    // Multi-pellet shotgun body-hit calls on same frame coalesce into 1 hit impact
    const hitBefore = bufferSourceCreates;
    for (let p = 0; p < 8; p++) {
      sfx.playHit(false);
    }
    assert.equal(bufferSourceCreates - hitBefore, 2, '8 simultaneous shotgun pellet hits coalesce into 1 two-layer thud');

    // Simulate Bluetooth codec switch / audio interruption statechange and confirm auto-resume
    assert.ok(listenerRef.fn !== null, 'statechange listener should be registered');
    const ctxRef = (sfx as unknown as { ctx: { state: string } }).ctx;
    ctxRef.state = 'interrupted';
    listenerRef.fn();
    assert.equal(resumeCalls, 1, 'interrupted AudioContext should auto-resume');

    // Sustained rapid-fire LMG/SMG burst (40 shots at 42ms intervals) must stay clean without leaking voices or extra WaveShapers
    for (let i = 0; i < 40; i++) {
      mockTime += 0.042;
      sfx.playShoot(i % 2 === 0 ? 'lmg' : 'smg');
    }
    assert.equal(waveShaperCreates, 2, 'sustained burst must never allocate per-shot WaveShapers');
    const activeVoices = (sfx as unknown as { activeSfxVoices: number }).activeSfxVoices;
    assert.ok(activeVoices <= 24, `active SFX voices must stay capped at <=24 (got ${activeVoices})`);

    // Master gain applies headroom scaling (< 1) to protect Bluetooth codecs from clipping
    const masterGainNode = (sfx as unknown as { masterGain: { gain: { value: number } } }).masterGain;
    assert.ok(masterGainNode.gain.value <= 0.8 && masterGainNode.gain.value > 0.7, 'master gain should reserve Bluetooth headroom');

    // Stalled AudioContext clock while state reports 'running' triggers recovery resume on ambience tick
    const internal = sfx as unknown as {
      lastObservedCtxTime: number;
      lastObservedWallMs: number;
      lastResumeAttemptMs: number;
    };
    internal.lastObservedCtxTime = mockTime;
    internal.lastObservedWallMs = Date.now() - 600;
    internal.lastResumeAttemptMs = 0;
    sfx.updateHorrorAmbience(0.016, { active: true, hpRatio: 1, nearestEnemyDist: 50 });
    assert.equal(resumeCalls, 2, 'stalled AudioContext clock should trigger auto-resume recovery');

    sfx.dispose();
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
