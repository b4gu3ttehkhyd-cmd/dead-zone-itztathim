// Weather system glue for Dead Zone 3D (zombie Tokyo).
//
// Precipitation + weather simulation reuse AllWeatherJS (MIT License,
// Copyright (c) 2026 Max Liebscher and AllWeatherJS contributors,
// https://github.com/maxliebscher/AllWeatherJS), pinned in package.json
// as a git dependency (the package is not published to npm). Only the
// `allweatherjs/weather` and `allweatherjs/precipitation` sub-entries are
// imported — the sky/atmosphere module is deliberately skipped so the
// game's own day/night lighting stays in charge.
//
// What the library provides: seeded weather state (rain/snow/fog/storm
// channels, wind, ground wetness with wet/dry response times, seeded
// lightning strikes with a charge/flash pulse) and a camera-relative
// instanced rain/snow field with ground splash jets, puddle ripple rings
// and roof interception (no rain under a shelter roof).
//
// What this file adds: the game's 5 weather kinds, low (Chromebook) /
// high (PC Max) quality rebuilds, floor puddles (a few planar Reflector
// discs on PC Max, cheap dark glossy decals on Chromebook), a pooled
// lightning light, thunder callbacks delayed by speed of sound, fog
// density composition with the map day/night cycle, and a wet-ground
// material roughness hook.

import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createWeather, type LightningEvent, type WeatherControls, type WeatherSim } from 'allweatherjs/weather';
import { createPrecipitation, type Precipitation } from 'allweatherjs/precipitation';

export type WeatherKind = 'clear' | 'fog' | 'rain' | 'storm' | 'snow';
/** low = Chromebook budgets + decal puddles; high = PC Max + reflective puddles. */
export type WeatherQuality = 'low' | 'high';

export interface WeatherWind {
  /** Wind speed in m/s (direction the wind travels TOWARDS). */
  speed: number;
  /** Bearing the wind travels towards, degrees clockwise from -Z (north). */
  directionDeg: number;
}

/** Serializable host-authoritative state for multiplayer sync. */
export interface WeatherSyncState {
  kind: WeatherKind;
  /** 0..1 */
  intensity: number;
  windSpeed: number;
  windDirDeg: number;
  seed: number;
}

export interface ThunderEvent {
  /** Strike id (seeded, same on every peer given the same seed + update path). */
  id: number;
  distanceMeters: number;
  /** Seconds between the flash and this callback (distance / 343 m/s). */
  delaySeconds: number;
  strength: number;
}

export interface PuddleSpot {
  x: number;
  z: number;
  radius: number;
}

export interface WeatherOptions {
  quality?: WeatherQuality;
  seed?: number;
  /** World ground height at (x, z). Defaults to flat 0. Sampled thousands of times/frame — keep it cheap. */
  groundAt?: (x: number, z: number) => number;
  /** Shelter roof height at (x, z), or null for open sky. Rain/snow are intercepted above the roof. */
  roofAt?: (x: number, z: number) => number | null;
  /** Fired after the speed-of-sound delay — play thunder audio here. */
  onThunder?: (event: ThunderEvent) => void;
  /** Fired immediately at the flash (before thunder). */
  onStrike?: (event: ThunderEvent) => void;
  /** Ground materials to wetten automatically as wetness changes. */
  wetGroundMaterials?: THREE.MeshStandardMaterial[] | (() => THREE.MeshStandardMaterial[]);
  /** Called when ground wetness (0..1) changes by more than 0.01. */
  onWetness?: (wetness: number) => void;
  /** Compose with scene.fog (FogExp2) after the map day/night pass. Default true. */
  applyFog?: boolean;
  /** Explicit puddle locations. Omit to auto-scatter (seeded) around puddleCenter. */
  puddleSpots?: PuddleSpot[];
  puddleCenter?: { x: number; z: number };
  /** Auto-scatter radius in metres. Default 55. */
  puddleAreaRadius?: number;
  /** Weather transition time constant in seconds. Default 3. */
  transitionSeconds?: number;
}

const KIND_GOALS: Record<WeatherKind, Required<WeatherControls>> = {
  clear: { clouds: 0.06, speed: 2.1, rain: 0, fog: 0, snow: 0, storm: 0 },
  fog: { clouds: 0.6, speed: 1.3, rain: 0, fog: 0.89, snow: 0, storm: 0 },
  rain: { clouds: 0.92, speed: 7.3, rain: 0.79, fog: 0.15, snow: 0, storm: 0 },
  storm: { clouds: 0.98, speed: 13.2, rain: 1, fog: 0.1, snow: 0, storm: 1 },
  snow: { clouds: 0.86, speed: 2.6, rain: 0, fog: 0.21, snow: 0.9, storm: 0 },
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Small deterministic RNG for puddle scatter (mulberry32). */
function seededRng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Wet ground material hook
// ---------------------------------------------------------------------------

interface WetBase {
  roughness: number;
  color: THREE.Color;
  envMapIntensity: number;
}
const wetBases = new WeakMap<THREE.MeshStandardMaterial, WetBase>();
const scratchColor = new THREE.Color();

/**
 * Darken + gloss ground materials as they get wet. Base values are captured
 * on first call per material; wetness 0 restores them exactly. Safe to call
 * every frame — it only writes uniforms, no shader recompile.
 */
export function applyWetGround(materials: Iterable<THREE.MeshStandardMaterial>, wetness: number): void {
  const w = clamp01(wetness);
  for (const mat of materials) {
    let base = wetBases.get(mat);
    if (!base) {
      base = { roughness: mat.roughness, color: mat.color.clone(), envMapIntensity: mat.envMapIntensity };
      wetBases.set(mat, base);
    }
    mat.roughness = THREE.MathUtils.lerp(base.roughness, Math.min(base.roughness, 0.16), w);
    mat.envMapIntensity = THREE.MathUtils.lerp(base.envMapIntensity, Math.max(base.envMapIntensity, 1.1), w);
    scratchColor.copy(base.color).multiplyScalar(1 - 0.45 * w);
    mat.color.copy(scratchColor);
  }
}

// ---------------------------------------------------------------------------
// Puddles
// ---------------------------------------------------------------------------

interface Puddle {
  spot: PuddleSpot;
  mesh: THREE.Mesh;
  reflective: boolean;
  ellipse: number; // z/x scale
  rotation: number;
}

const MAX_REFLECTIVE_PUDDLES = 4; // each Reflector is an extra scene render — keep few

// ---------------------------------------------------------------------------
// WeatherSystem
// ---------------------------------------------------------------------------

export class WeatherSystem {
  readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly opts: WeatherOptions;
  private quality: WeatherQuality;
  private sim: WeatherSim;
  private precip: Precipitation | null = null;
  private puddles: Puddle[] = [];
  private puddleGroup = new THREE.Group();
  private decalMaterial: THREE.MeshStandardMaterial | null = null;
  private decalGeometries: THREE.BufferGeometry[] = [];
  /** One pooled directional light for lightning; always mounted (intensity 0 when idle) to avoid shader recompiles. */
  private readonly lightningLight: THREE.DirectionalLight;
  private kind: WeatherKind = 'clear';
  private intensity = 1;
  private wind: WeatherWind = { speed: KIND_GOALS.clear.speed, directionDeg: 249 };
  private seed: number;
  private readonly precipWeather: Record<string, unknown> = {};
  private readonly dummyCamera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 280);
  private lastCameraPos = new THREE.Vector3();
  private pendingThunder: { event: ThunderEvent; countdown: number }[] = [];
  private lastWetnessApplied = -1;
  private fogBaseDensity: number | null = null;
  private lastFogWritten: number | null = null;
  private disposed = false;

  constructor(scene: THREE.Scene, opts: WeatherOptions = {}) {
    this.scene = scene;
    this.opts = opts;
    this.quality = opts.quality ?? 'low';
    this.seed = (opts.seed ?? 1) | 0;
    this.group.name = 'WeatherSystem';
    this.puddleGroup.name = 'WeatherPuddles';
    this.group.add(this.puddleGroup);
    scene.add(this.group);

    this.lightningLight = new THREE.DirectionalLight(0xcfe0ff, 0);
    this.lightningLight.position.set(0, 80, 0);
    this.group.add(this.lightningLight);
    this.group.add(this.lightningLight.target);

    this.sim = this.createSim();
    this.rebuildPrecipitation();
    this.rebuildPuddles();
  }

  // -- state ---------------------------------------------------------------

  /**
   * Set the weather. `wind` is m/s or {speed, directionDeg}; omit to use the
   * kind's default speed. Passing a different `seed` reseeds the simulation
   * (lightning schedule + particle field) so peers stay in sync.
   */
  setState(kind: WeatherKind, intensity = 1, wind?: number | WeatherWind, seed?: number): void {
    this.kind = kind;
    this.intensity = clamp01(intensity);
    const goal = KIND_GOALS[kind];
    if (typeof wind === 'number') this.wind = { speed: wind, directionDeg: this.wind.directionDeg };
    else if (wind) this.wind = { ...wind };
    else this.wind = { speed: goal.speed, directionDeg: this.wind.directionDeg };

    if (seed !== undefined && (seed | 0) !== this.seed) {
      this.seed = seed | 0;
      this.sim = this.createSim();
      this.rebuildPrecipitation();
      this.rebuildPuddles();
    }
    this.sim.setDirection(this.wind.directionDeg);
    const i = this.intensity;
    this.sim.set({
      clouds: goal.clouds,
      speed: this.wind.speed,
      rain: clamp01(goal.rain * (kind === 'rain' || kind === 'storm' ? 0.35 + 0.65 * i : 1)),
      fog: clamp01(goal.fog * (kind === 'fog' ? 0.25 + 0.75 * i : 1)),
      snow: clamp01(goal.snow * (kind === 'snow' ? 0.3 + 0.7 * i : 1)),
      storm: clamp01(goal.storm * i),
    });
  }

  getSyncState(): WeatherSyncState {
    return {
      kind: this.kind,
      intensity: this.intensity,
      windSpeed: this.wind.speed,
      windDirDeg: this.wind.directionDeg,
      seed: this.seed,
    };
  }

  applySyncState(state: WeatherSyncState): void {
    this.setState(state.kind, state.intensity, { speed: state.windSpeed, directionDeg: state.windDirDeg }, state.seed);
  }

  /** Rebuild particle pools + puddles for the new quality tier. State is kept. */
  setQuality(quality: WeatherQuality): void {
    if (quality === this.quality || this.disposed) return;
    this.quality = quality;
    this.rebuildPrecipitation();
    this.rebuildPuddles();
  }

  get currentKind(): WeatherKind { return this.kind; }
  get currentQuality(): WeatherQuality { return this.quality; }
  /** Ground wetness 0..1 (rises in rain, dries slowly after). */
  get wetness(): number { return this.sim.state.wetness; }
  /** Fog channel 0..1. */
  get fogAmount(): number { return this.sim.state.fog; }
  /** Lightning light pulse 0..1 this frame. */
  get charge(): number { return this.sim.state.charge; }
  /** Multiplier to apply to the map's fog density if applyFog is off. */
  get fogDensityMultiplier(): number { return 1 + 2.4 * this.sim.state.fog; }
  get stats() { return this.precip?.stats; }

  // -- per-frame -------------------------------------------------------------

  /**
   * Advance weather. Call after moving the camera and after the map
   * day/night fog pass, before render. Pass the real camera when possible;
   * a bare position uses an internal dummy camera (frustum culling of
   * particles becomes approximate).
   */
  update(dt: number, cameraOrPos: THREE.Camera | THREE.Vector3): void {
    if (this.disposed) return;
    const step = Math.min(Math.max(dt, 0), 0.25);
    const camera = (cameraOrPos as THREE.Camera).isCamera
      ? (cameraOrPos as THREE.Camera)
      : this.poseDummyCamera(cameraOrPos as THREE.Vector3);
    camera.getWorldPosition(this.lastCameraPos);

    const state = this.sim.update(step, this.lastCameraPos);
    // Winter powder behaviour only while it actually snows.
    Object.assign(this.precipWeather, state, { season: this.kind === 'snow' ? 3 : 2 });
    this.precip?.update(camera, this.precipWeather, step);

    // Lightning: pooled light driven by the seeded charge pulse, aimed
    // from the strike direction.
    const charge = state.charge;
    this.lightningLight.intensity = charge * (this.quality === 'high' ? 1.6 : 1.2);
    if (charge > 0.001) {
      const f = state.flash;
      const dx = f.x - this.lastCameraPos.x;
      const dz = f.z - this.lastCameraPos.z;
      const d = Math.hypot(dx, dz) || 1;
      this.lightningLight.position.set(
        this.lastCameraPos.x + (dx / d) * 120, 90, this.lastCameraPos.z + (dz / d) * 120,
      );
      this.lightningLight.target.position.copy(this.lastCameraPos);
    }

    // Thunder arrives at the speed of sound.
    for (let i = this.pendingThunder.length - 1; i >= 0; i--) {
      const pending = this.pendingThunder[i];
      pending.countdown -= step;
      if (pending.countdown <= 0) {
        this.pendingThunder.splice(i, 1);
        this.opts.onThunder?.(pending.event);
      }
    }

    this.applyFogDensity(state.fog);
    this.applyWetness(state.wetness);
    this.updatePuddleVisibility(state.wetness);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.precip?.dispose();
    this.precip = null;
    this.disposePuddles();
    this.group.removeFromParent();
    this.pendingThunder.length = 0;
    if (this.lastFogWritten !== null && this.scene.fog instanceof THREE.FogExp2
      && this.scene.fog.density === this.lastFogWritten && this.fogBaseDensity !== null) {
      this.scene.fog.density = this.fogBaseDensity;
    }
  }

  // -- internals -------------------------------------------------------------

  private createSim(): WeatherSim {
    return createWeather({
      preset: 'clear',
      seed: this.seed,
      direction: this.wind.directionDeg,
      transition: this.opts.transitionSeconds ?? 3,
      onLightning: (event: LightningEvent) => this.handleStrike(event),
    });
  }

  private handleStrike(event: LightningEvent): void {
    const distance = Math.hypot(event.x - this.lastCameraPos.x, event.z - this.lastCameraPos.z);
    const thunder: ThunderEvent = {
      id: event.id,
      distanceMeters: distance,
      delaySeconds: distance / 343,
      strength: event.strength,
    };
    this.opts.onStrike?.(thunder);
    if (this.opts.onThunder) this.pendingThunder.push({ event: thunder, countdown: thunder.delaySeconds });
  }

  private rebuildPrecipitation(): void {
    this.precip?.dispose();
    this.precip = createPrecipitation({
      scene: this.group,
      quality: this.quality,
      seed: this.seed,
      groundAt: this.opts.groundAt ?? (() => 0),
      roofAt: this.opts.roofAt,
      // Ripple rings only where a puddle actually is; splash jets land everywhere.
      ringAt: (x, z, radius) => this.insidePuddle(x, z, radius),
    });
  }

  private insidePuddle(x: number, z: number, radius: number): boolean {
    const grow = this.puddleGrow(this.sim.state.wetness);
    if (grow <= 0) return false;
    for (const p of this.puddles) {
      const dx = x - p.spot.x;
      const dz = z - p.spot.z;
      const r = p.spot.radius * grow - radius;
      if (r > 0 && dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  /** Puddles form as the ground wets and shrink as it dries. */
  private puddleGrow(wetness: number): number {
    return clamp01((wetness - 0.08) / 0.55);
  }

  private puddleSpots(): PuddleSpot[] {
    if (this.opts.puddleSpots) return this.opts.puddleSpots;
    const center = this.opts.puddleCenter ?? { x: 0, z: 0 };
    const area = this.opts.puddleAreaRadius ?? 55;
    const count = this.quality === 'high' ? 18 : 14;
    const rng = seededRng(this.seed ^ 0x9e3779b9);
    const groundAt = this.opts.groundAt ?? (() => 0);
    const centerY = groundAt(center.x, center.z);
    const spots: PuddleSpot[] = [];
    for (let attempt = 0; attempt < count * 6 && spots.length < count; attempt++) {
      const angle = rng() * Math.PI * 2;
      const dist = 4 + Math.sqrt(rng()) * (area - 4);
      const x = center.x + Math.cos(angle) * dist;
      const z = center.z + Math.sin(angle) * dist;
      if (this.opts.roofAt && this.opts.roofAt(x, z) !== null) continue; // no puddles indoors
      if (Math.abs(groundAt(x, z) - centerY) > 1.5) continue; // skip ramps/roofs/platforms
      spots.push({ x, z, radius: 0.9 + rng() * 1.9 });
    }
    return spots;
  }

  private rebuildPuddles(): void {
    this.disposePuddles();
    const groundAt = this.opts.groundAt ?? (() => 0);
    const rng = seededRng(this.seed ^ 0x51ab3);
    // Shared cheap decal material + a few jittered disc shapes (Chromebook path,
    // and the non-reflective overflow puddles on PC Max).
    this.decalMaterial = new THREE.MeshStandardMaterial({
      color: 0x0a0f16,
      roughness: 0.05,
      metalness: 0.05,
      envMapIntensity: 1.4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.decalGeometries = [0, 1, 2].map(() => {
      const geo = new THREE.CircleGeometry(1, 22);
      const pos = geo.attributes.position;
      for (let i = 1; i < pos.count; i++) {
        const jitter = 0.78 + rng() * 0.34;
        pos.setXY(i, pos.getX(i) * jitter, pos.getY(i) * jitter);
      }
      geo.rotateX(-Math.PI / 2);
      return geo;
    });

    const spots = this.puddleSpots()
      .slice()
      .sort((a, b) => b.radius - a.radius); // biggest puddles get the reflectors
    spots.forEach((spot, index) => {
      const reflective = this.quality === 'high' && index < MAX_REFLECTIVE_PUDDLES;
      const ellipse = 0.62 + rng() * 0.38;
      const rotation = rng() * Math.PI * 2;
      let mesh: THREE.Mesh;
      if (reflective) {
        try {
          mesh = new Reflector(new THREE.CircleGeometry(1, 28), {
            clipBias: 0.003,
            textureWidth: 256,
            textureHeight: 256,
            color: 0x4a565f,
          });
          mesh.rotation.x = -Math.PI / 2;
        } catch {
          mesh = this.makeDecal(index);
        }
      } else {
        mesh = this.makeDecal(index);
      }
      mesh.position.set(spot.x, groundAt(spot.x, spot.z) + 0.02, spot.z);
      // Reflector disc is built in XY and flattened by rotation.x, so spin
      // it with rotation.z (applied first); decal geometry is pre-flattened.
      if (mesh instanceof Reflector) mesh.rotation.set(-Math.PI / 2, 0, rotation);
      else mesh.rotation.y = rotation;
      mesh.renderOrder = 1;
      mesh.visible = false;
      this.puddleGroup.add(mesh);
      this.puddles.push({ spot, mesh, reflective: mesh instanceof Reflector, ellipse, rotation });
    });
    this.updatePuddleVisibility(this.sim.state.wetness);
  }

  private makeDecal(index: number): THREE.Mesh {
    return new THREE.Mesh(this.decalGeometries[index % this.decalGeometries.length], this.decalMaterial!);
  }

  private updatePuddleVisibility(wetness: number): void {
    const grow = this.puddleGrow(wetness);
    if (this.decalMaterial) this.decalMaterial.opacity = 0.88 * grow;
    for (const p of this.puddles) {
      p.mesh.visible = grow > 0.02;
      if (!p.mesh.visible) continue;
      const r = p.spot.radius * (0.35 + 0.65 * grow);
      // Scale is local: the Reflector's local Y maps to world Z after flattening.
      if (p.reflective) p.mesh.scale.set(r, r * p.ellipse, 1);
      else p.mesh.scale.set(r, 1, r * p.ellipse);
    }
  }

  private disposePuddles(): void {
    for (const p of this.puddles) {
      p.mesh.removeFromParent();
      if (p.reflective) {
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
      }
    }
    this.puddles = [];
    for (const geo of this.decalGeometries) geo.dispose();
    this.decalGeometries = [];
    this.decalMaterial?.dispose();
    this.decalMaterial = null;
  }

  private applyFogDensity(fogAmount: number): void {
    if (this.opts.applyFog === false) return;
    const fog = this.scene.fog;
    if (!(fog instanceof THREE.FogExp2)) return;
    // The map day/night pass rewrites density every other frame (and the
    // engine scales it for PC Max). If the value changed since we last
    // wrote it, treat the new value as the base and compose on top —
    // this never compounds across frames.
    if (this.lastFogWritten === null || fog.density !== this.lastFogWritten) {
      this.fogBaseDensity = fog.density;
    }
    const base = this.fogBaseDensity ?? fog.density;
    const target = base * (1 + 2.4 * fogAmount) + 0.02 * fogAmount;
    fog.density = target;
    this.lastFogWritten = target;
  }

  private applyWetness(wetness: number): void {
    if (Math.abs(wetness - this.lastWetnessApplied) < 0.01 && this.lastWetnessApplied >= 0) return;
    this.lastWetnessApplied = wetness;
    const materials = typeof this.opts.wetGroundMaterials === 'function'
      ? this.opts.wetGroundMaterials()
      : this.opts.wetGroundMaterials;
    if (materials?.length) applyWetGround(materials, wetness);
    this.opts.onWetness?.(wetness);
  }

  private poseDummyCamera(pos: THREE.Vector3): THREE.Camera {
    this.dummyCamera.position.copy(pos);
    this.dummyCamera.lookAt(pos.x, pos.y, pos.z - 1);
    this.dummyCamera.updateMatrixWorld();
    return this.dummyCamera;
  }
}
