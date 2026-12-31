// Quaternius zombie GLB model (CC0 1.0, quaternius.com / Poly Pizza upload
// by the author). Source: assets-src/quaternius-zombie/zombie-quaternius.glb
// (981,672 B, 32 clips incl. 16 duplicated "CharacterArmature|" clips,
// 2 skins sharing one 50-joint skeleton, 2 meshes Eyelid+Zombie, 1 atlas
// material, 6 KB PNG). Shipped: public/assets/zombies/zombie.glb
// (298,260 B): duplicates + Jump/Jump_Idle/Jump_Land/No/Wave/Yes stripped,
// 10 clips kept (Idle/Walk/Run/Run_Arms/Crawl/Punch/Idle_Attack/
// Run_Attack/HitReact/Death), dedup+prune, meshopt (EXT_meshopt_compression
// + KHR_mesh_quantization, same format as the KayKit player models).
//
// Measured by CPU skinning every vertex (bind + sampled clips):
//   bind/idle bbox  y -0.01..1.25, x -0.68..0.64, z -0.30..0.42 (hunched,
//                   head forward, faces +Z like the procedural rig)
//   walk top 1.38, run top 1.39, feet dip to -0.07 mid-stride
// Procedural zombie head-hit centre is 1.72*cfg.scale, HP bar ~2.1, so
// ZOMBIE_MODEL_SCALE 1.35 puts the walk top at ~1.86 and idle top ~1.69
// inside rig.group (which already carries cfg.scale: shambler 1.0 ..
// boss 2.25). Ground offset +0.03 keeps idle feet planted; the walk dip
// clips ~6 cm at most, hidden by blood pools / ground clutter.
//
// Lazy: nothing loads until preloadZombieModel()/attachZombieModel().
// Only the nearest N zombies get the GLB (cap helper below); the rest keep
// the procedural rig, which stays as instant fallback + HP bar + glow sacs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ZombieRig } from './models';

export const ZOMBIE_MODEL_SCALE = 1.35;
export const ZOMBIE_MODEL_GROUND_Y = 0.03;
/** Measured clip lengths (seconds at speed 1) for engine timing. */
export const ZOMBIE_CLIP_SECONDS = {
  idle: 1.0, walk: 1.333, run: 0.667, attack: 1.667, death: 0.75, hit: 0.583, crawl: 1.667,
} as const;

export type ZombieAnimState = keyof typeof ZOMBIE_CLIP_SECONDS;

// ---------------------------------------------------------------------------
// Pure helpers (unit-tested headless in zombieModels.test.ts, no WebGL)
// ---------------------------------------------------------------------------

/** Clip-name aliases per state, best first. Prefix-tolerant: a clip named
 *  "CharacterArmature|Walk" matches "Walk" (source GLB duplicates). */
export const ZOMBIE_CLIP_ALIASES: Record<ZombieAnimState, string[]> = {
  idle: ['Idle'],
  walk: ['Walk'],
  run: ['Run_Arms', 'Run'], // arms-forward reads zombie; plain Run is fallback
  attack: ['Idle_Attack', 'Punch', 'Run_Attack'],
  death: ['Death'],
  hit: ['HitReact'],
  crawl: ['Crawl'],
};

const clipKey = (n: string) => n.split('|').pop() || n;

/** Resolve a state to an actual clip name present in `clipNames`, or null. */
export function resolveZombieClip(state: ZombieAnimState, clipNames: Iterable<string>): string | null {
  const byKey = new Map<string, string>();
  for (const n of clipNames) if (!byKey.has(clipKey(n))) byKey.set(clipKey(n), n);
  for (const alias of ZOMBIE_CLIP_ALIASES[state]) {
    const hit = byKey.get(alias);
    if (hit) return hit;
  }
  return null;
}

/** How many zombies may wear the GLB at once: Chromebook 12, PC Max 28. */
export function zombieModelCap(pcMaxActive: boolean): number {
  return pcMaxActive ? 28 : 12;
}

export interface ZombieCapCandidate {
  id: number;
  /** Squared distance to camera (engine already computes camDistSq). */
  distSq: number;
  isBoss?: boolean;
}

/**
 * Pick which zombies get the GLB model: bosses first (they always get it,
 * counting toward the cap), then nearest by distSq, ties by lower id.
 * Pure: input is not mutated. Returns the set of winning ids; everyone
 * else keeps / returns to the procedural rig.
 */
export function selectNearestZombieModels(candidates: readonly ZombieCapCandidate[], cap: number): Set<number> {
  const picked = new Set<number>();
  if (cap <= 0) return picked;
  const sorted = [...candidates].sort((a, b) =>
    Number(b.isBoss ?? false) - Number(a.isBoss ?? false) || a.distSq - b.distSq || a.id - b.id);
  for (const c of sorted) {
    if (picked.size >= cap) break;
    picked.add(c.id);
  }
  return picked;
}

// ---------------------------------------------------------------------------
// Template cache (lazy, one fetch shared by every clone)
// ---------------------------------------------------------------------------

interface Template { scene: THREE.Group; clips: THREE.AnimationClip[] }
let templatePromise: Promise<Template | null> | null = null;

function loadTemplate(): Promise<Template | null> {
  if (!templatePromise) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
    templatePromise = loader
      .loadAsync(`${base}assets/zombies/zombie.glb`)
      .then((g) => ({ scene: g.scene as THREE.Group, clips: g.animations }))
      .catch(() => { templatePromise = null; return null; }); // allow retry
  }
  return templatePromise;
}

/** Warm the cache (e.g. on wave start) without attaching anything. */
export function preloadZombieModel(): Promise<boolean> {
  return loadTemplate().then((t) => t !== null);
}

// ---------------------------------------------------------------------------
// Instance adapter
// ---------------------------------------------------------------------------

export interface ZombieModelInstance {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  readonly current: ZombieAnimState | '';
  /** Crossfade to a state. One-shots (attack/death/hit) clamp at the end.
   *  Returns the clip length in seconds at the given speed (0 if missing),
   *  so the engine can time death/attack windows. Same-state calls are
   *  no-ops unless opts.restart (re-trigger hit/attack). */
  play(state: ZombieAnimState, opts?: { speed?: number; fade?: number; restart?: boolean }): number;
  /** Advance the mixer. Pass a state to switch-then-advance in one call.
   *  Honour zombiePoseDue(): call only when due, with accumulated dt. */
  update(dt: number, state?: ZombieAnimState, speed?: number): void;
  /** Persistent emissive flash (engine hitFlash timer drives on/off). */
  setHitFlash(hex: number): void;
  /** Timed flash that decays inside update(). Default matches engine red. */
  flash(hex?: number, seconds?: number): void;
  /** Cap selection: active = GLB visible + procedural hidden, and vice versa. */
  setActive(active: boolean): void;
  readonly active: boolean;
  /** Pool reuse: clear flash, back to idle, active. Call before re-attach
   *  to a recycled rig (resetZombieRigForPool does not restore visibility). */
  reset(): void;
  /** Remove model, restore procedural meshes, free cloned materials. */
  dispose(): void;
}

const ONE_SHOT: ReadonlySet<ZombieAnimState> = new Set(['attack', 'death', 'hit']);

export async function attachZombieModel(
  rig: ZombieRig,
  opts?: { tint?: number; castShadow?: boolean },
): Promise<ZombieModelInstance | null> {
  const tpl = await loadTemplate();
  if (!tpl) return null;

  const model = cloneSkinned(tpl.scene) as THREE.Group;
  model.scale.setScalar(ZOMBIE_MODEL_SCALE);
  model.position.y = ZOMBIE_MODEL_GROUND_Y;

  // One cloned material shared by both meshes (Eyelid + Zombie) so hit
  // flash / tint is a single write and clones never touch the template.
  let sharedMat: THREE.MeshStandardMaterial | null = null;
  model.traverse((o) => {
    o.frustumCulled = false; // skinned bounds move with bones
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = opts?.castShadow ?? true;
    mesh.receiveShadow = true;
    if (!sharedMat) {
      sharedMat = (mesh.material as THREE.MeshStandardMaterial).clone();
      sharedMat.metalness = 0; // source atlas material is metallic 0.4
      sharedMat.roughness = 0.92;
      if (opts?.tint !== undefined) sharedMat.color.setHex(opts.tint);
    }
    mesh.material = sharedMat;
  });
  if (!sharedMat) return null; // no mesh in template (should not happen)
  const mat: THREE.MeshStandardMaterial = sharedMat;
  const baseEmissive = mat.emissive.getHex();

  // Hide procedural body, keep HP bar + glow sacs (type markers).
  const keep = new Set<THREE.Object3D>();
  const markKeep = (root?: THREE.Object3D | null) => root?.traverse((o) => keep.add(o));
  markKeep(rig.hpBarBg);
  markKeep(rig.hpBarFill);
  for (const sac of rig.glowSacs) markKeep(sac);
  const hidden: THREE.Object3D[] = [];
  rig.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !keep.has(o) && o.visible) {
      o.visible = false;
      hidden.push(o);
    }
  });
  rig.group.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const clipNames = tpl.clips.map((c) => c.name);
  const actions = new Map<ZombieAnimState, THREE.AnimationAction>();
  for (const state of Object.keys(ZOMBIE_CLIP_ALIASES) as ZombieAnimState[]) {
    const name = resolveZombieClip(state, clipNames);
    const clip = name ? tpl.clips.find((c) => c.name === name) : undefined;
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (ONE_SHOT.has(state)) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    actions.set(state, action);
  }

  let current: ZombieAnimState | '' = '';
  let active = true;
  let flashTimer = 0;

  const inst: ZombieModelInstance = {
    group: model,
    mixer,
    get current() { return current; },
    get active() { return active; },
    play(state, playOpts) {
      const next = actions.get(state);
      if (!next) return 0;
      const speed = playOpts?.speed ?? 1;
      if (current !== state || playOpts?.restart) {
        const fade = playOpts?.fade ?? 0.15;
        const prev = current ? actions.get(current) : undefined;
        next.reset().setEffectiveWeight(1).fadeIn(fade).play();
        if (prev && prev !== next) prev.fadeOut(fade);
        current = state;
      }
      next.timeScale = speed;
      return next.getClip().duration / Math.max(0.01, speed);
    },
    update(dt, state, speed) {
      if (!active) return;
      if (state) inst.play(state, { speed });
      if (flashTimer > 0) {
        flashTimer -= dt;
        if (flashTimer <= 0) mat.emissive.setHex(baseEmissive);
      }
      mixer.update(dt);
    },
    setHitFlash(hex) {
      flashTimer = 0;
      mat.emissive.setHex(hex === 0 ? baseEmissive : hex);
    },
    flash(hex = 0x991b1b, seconds = 0.12) {
      mat.emissive.setHex(hex);
      flashTimer = seconds;
    },
    setActive(nextActive) {
      if (active === nextActive) return;
      active = nextActive;
      model.visible = nextActive;
      for (const o of hidden) o.visible = !nextActive;
    },
    reset() {
      inst.setHitFlash(0);
      mixer.stopAllAction();
      current = '';
      if (!active) inst.setActive(true);
      inst.play('idle', { fade: 0 });
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      model.removeFromParent();
      for (const o of hidden) o.visible = true;
      mat.dispose(); // geometry/texture belong to the shared template
    },
  };
  inst.play('idle', { fade: 0 });
  return inst;
}
