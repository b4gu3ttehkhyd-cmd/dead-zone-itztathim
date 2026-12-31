// Co-op player models by theme (itztathim chose KayKit for cartoon):
// Cartoon Light: KayKit Adventurers knight/barbarian/mage/rogue/hooded rogue
// (Kay Lousberg, CC0 1.0), stripped 3.6MB -> ~390KB each (8 anims kept,
// meshopt), lazy-loaded one character per player for Chromebook.
// Realistic: Mint Special Forces Soldier (male, black tactical) + Female
// Soldier in Camouflage recolored black tactical, CC0 1.0, auto-rigged
// 2026-12-31: Quaternius CC0 soldier skeleton + clips (Idle/Walk/Run/
// Shoot/Punch/Defeat/Hit/PickUp/Walk_Carry; Run = time-scaled Walk, pack
// has no run clip) transplanted, joints fitted to Mint proportions,
// segment-distance skin weights + mesh-graph smoothing, meshopt.
// Mesh2Motion (MIT code/CC0 assets) evaluated; Quaternius bind pose
// (arms-down) matched Mint pose, so its clips retarget cleanly.
// Procedural motion remains fallback if a model fails to load.
// Three.js Soldier.glb rejected: Mixamo terms, not MIT/CC0, raw GLB
// redistribution grey area on GitHub Pages.
// Procedural Dead Zone rig stays as instant fallback and keeps nameplate,
// HP bar, badge colour, weapon anchor and muzzle flash.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { SwatPlayerRig } from './models';

export type PlayerModelVariant = 'male' | 'female' | 'knight' | 'barbarian' | 'mage' | 'rogue' | 'rogue-hooded';
const KAYKIT: PlayerModelVariant[] = ['knight', 'barbarian', 'mage', 'rogue', 'rogue-hooded'];

interface Template { scene: THREE.Group; clips: THREE.AnimationClip[] }
const cache = new Map<PlayerModelVariant, Promise<Template | null>>();
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

function loadTemplate(variant: PlayerModelVariant): Promise<Template | null> {
  let p = cache.get(variant);
  if (!p) {
    p = loader
      .loadAsync(`${import.meta.env.BASE_URL || '/'}assets/players/${variant === 'male' || variant === 'female' ? `tactical-${variant}` : `kaykit-${variant}`}.glb`)
      .then((g) => ({ scene: g.scene as THREE.Group, clips: g.animations }))
      .catch(() => null);
    cache.set(variant, p);
  }
  return p;
}

export interface PlayerModelInstance {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  current: string;
  badgeMat: THREE.MeshBasicMaterial;
  katana: THREE.Group | null;
  setTheme(realistic: boolean): void;
  play(name: string, speed?: number): void;
  update(dt: number, opts: { moving: boolean; sprinting: boolean; downed: boolean; melee: boolean; firing: boolean }): void;
  dispose(): void;
}

const clipKey = (n: string) => n.split('|').pop() || n;

// Deterministic variant per player id/name so friends keep their look.
export function variantFor(seed: string, realistic: boolean): PlayerModelVariant {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return realistic ? (h % 2 === 0 ? 'male' : 'female') : KAYKIT[h % KAYKIT.length];
}

export async function attachPlayerModel(
  rig: SwatPlayerRig,
  seed: string,
  badgeColor: number,
  realistic: boolean,
  gender?: 'male' | 'female',
): Promise<PlayerModelInstance | null> {
  if (rig.isAdminModel) return null; // admin sovereign model untouched
  const chosen = realistic && gender ? gender : variantFor(seed, realistic);
  const tpl = await loadTemplate(chosen);
  if (!tpl) return null;
  const model = cloneSkinned(tpl.scene) as THREE.Group;
  // Measured skinned heights (bind-pose bbox is wrong for skinned meshes):
  // KayKit ~1.66m grounded at 0; Quaternius soldier authored ~3.24m.
  const variant = chosen;
  const s = variant === 'male' || variant === 'female' ? 0.94 : 1.07; // Mint rigged 1.91/1.90m grounded -> ~1.8m
  model.scale.setScalar(s);
  model.position.y = 0;

  const mats: THREE.MeshStandardMaterial[] = [];
  model.traverse((o) => {
    if (/sword|shield|crossbow|staff|wand|spellbook|axe|dagger|bow|arrow/i.test(o.name)) o.visible = false;
    o.frustumCulled = false;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mesh.material = Array.isArray(mesh.material)
        ? list.map((m) => (m as THREE.MeshStandardMaterial).clone())
        : (list[0] as THREE.MeshStandardMaterial).clone();
      const cloned = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of cloned) mats.push(m as THREE.MeshStandardMaterial);
    }
  });

  if (variant === 'female') for (const m of mats) m.color.setRGB(0.16, 0.17, 0.18); // camo -> black tactical
  // Badge-colour chest stripe + shoulder pad so players tell each other apart.
  const badgeMat = new THREE.MeshBasicMaterial({ color: badgeColor, toneMapped: false });
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.03), badgeMat);
  stripe.position.set(0, 1.32, 0.21);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.2), badgeMat);
  pad.position.set(-0.27, 1.52, 0);
  rig.bodyGroup.add(stripe, pad); // unscaled rig space

  // Katana on back, swung visible during melee (CC0 antique katana, already shipped).
  const katana = new THREE.Group();
  katana.visible = false;
  katana.position.set(0.3, 1.25, 0.35);
  katana.rotation.set(0.4, 0, -1.9);
  rig.bodyGroup.add(katana);
  new GLTFLoader()
    .loadAsync(`${import.meta.env.BASE_URL || '/'}assets/tokyo/antique-katana.glb`)
    .then((g) => {
      const blade = g.scene;
      blade.scale.setScalar(0.8);
      blade.traverse((o) => { o.frustumCulled = false; });
      katana.add(blade);
    })
    .catch(() => { /* punch anim still shows melee */ });

  // Hide procedural body meshes, keep weapon anchor/muzzle/flashlight/name/HP.
  const keep = new Set<THREE.Object3D>();
  const markKeep = (root?: THREE.Object3D | null) => root?.traverse((o) => keep.add(o));
  markKeep(rig.weaponAnchor);
  markKeep(rig.muzzleFlash);
  markKeep(rig.flashlightLens);
  markKeep(rig.flashlightBeam);
  rig.bodyGroup.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !keep.has(o)) o.visible = false;
  });
  rig.vestMesh.visible = false;
  rig.bodyGroup.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const clip of tpl.clips) actions.set(clipKey(clip.name), mixer.clipAction(clip));

  const inst: PlayerModelInstance = {
    group: model,
    mixer,
    actions,
    current: '',
    badgeMat,
    katana,
    setTheme(real: boolean) {
      for (const m of mats) {
        m.roughness = real ? 0.62 : 0.9;
        m.metalness = real ? 0.08 : 0.0;
        m.envMapIntensity = real ? 0.55 : 0.15;
        m.needsUpdate = true;
      }
      model.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = real; });
    },
    play(name: string, speed = 1) {
      const aliases: Record<string, string[]> = {
        Idle: ['Idle', 'Idle_A'], Walk: ['Walk', 'Walking_A'], Run: ['Run', 'Running_A', 'Walk'],
        Defeat: ['Defeat', 'Death_A'], Punch: ['Punch', '1H_Melee_Attack_Slice_Diagonal'],
        Shoot: ['Shoot', 'Shoot_OneHanded', '1H_Ranged_Shooting'], Carry: ['Walk_Carry', 'Walking_A'],
      };
      name = (aliases[name] || [name]).find((n) => actions.has(n)) || name;
      const next = actions.get(name);
      if (!next) return;
      if (inst.current !== name) {
        const prev = actions.get(inst.current);
        next.reset().fadeIn(0.15).play();
        prev?.fadeOut(0.15);
        inst.current = name;
      }
      next.timeScale = speed;
    },
    update(dt, opts) {
      if (actions.size === 0) {
        // Static Mint model: procedural motion only (honest fallback, no rig).
        const t = performance.now() / 1000;
        const bob = opts.moving && !opts.downed ? Math.abs(Math.sin(t * (opts.sprinting ? 11 : 8))) * 0.055 : Math.sin(t * 1.6) * 0.008;
        model.position.y = opts.downed ? 0.18 : bob;
        model.rotation.x = opts.downed ? -Math.PI / 2.15 : opts.moving ? (opts.sprinting ? 0.16 : 0.08) : 0;
        model.rotation.z = opts.melee && !opts.downed ? Math.sin(t * 18) * 0.28 : opts.moving && !opts.downed ? Math.sin(t * (opts.sprinting ? 11 : 8)) * 0.045 : 0;
        model.rotation.y = opts.firing && !opts.downed ? Math.sin(t * 30) * 0.02 : 0;
        if (katana) katana.visible = opts.melee && !opts.downed;
        return;
      }
      if (opts.downed) inst.play('Defeat', 1);
      else if (opts.melee) inst.play('Punch', 1.6);
      else if (opts.moving && opts.sprinting && !opts.firing) inst.play('Run', 1.15);
      else if (opts.moving) inst.play(opts.firing ? 'Carry' : 'Walk', opts.sprinting ? 1.9 : 1.15);
      else if (opts.firing) inst.play('Shoot', 1.4);
      else inst.play('Idle', 1);
      if (katana) katana.visible = opts.melee && !opts.downed;
      mixer.update(dt);
    },
    dispose() {
      mixer.stopAllAction();
      model.removeFromParent();
      stripe.removeFromParent(); pad.removeFromParent(); katana.removeFromParent();
      for (const m of mats) m.dispose();
      badgeMat.dispose();
    },
  };
  inst.setTheme(realistic);
  inst.play('Idle');
  return inst;
}
