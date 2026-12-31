// RETROFLESHED Arsenal 128 v2.1 realistic gun viewmodels (itztathim approved
// download 2026-12-31). Licence: free commercial/personal, embed in game,
// no credit required, do not redistribute raw pack. 17 guns extracted
// (256px textures, LOD0) so Chromebook download stays small; each GLB loads
// lazily on first equip and the procedural gun stays as fallback on failure.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { WeaponId } from './config';

export interface WeaponGlbSpec {
  file: string;
  scale: number;
  position: [number, number, number];
  muzzle: [number, number, number];
  ads: [number, number, number];
}

// Models: Y up, muzzle -Z, real metres, origin near centre (Socket_Grip
// offsets measured from pack). Transforms place grip near rig origin and
// muzzle near the procedural rig's muzzlePoint; ads seeded from models.ts.
export const WEAPON_GLB: Partial<Record<WeaponId, WeaponGlbSpec>> = {
  p17: { // Glock 17
    file: 'pistol-glock17.glb', scale: 1.25,
    position: [0, -0.03, -0.02], muzzle: [0, 0.02, -0.2], ads: [0, -0.05, -0.25],
  },
  carbine: { // M4A1 SOPMOD
    file: 'carbine-m4a1-sopmod.glb', scale: 0.9,
    position: [0, -0.02, -0.12], muzzle: [0, 0.03, -0.5], ads: [0, -0.085, -0.24],
  },
  shotgun: { // Franchi SPAS-12
    file: 'shotgun-spas12.glb', scale: 0.85,
    position: [0, -0.02, -0.16], muzzle: [0, 0.04, -0.55], ads: [0, -0.08, -0.25],
  },
  sniper: { // Barrett M82A1 (origin at bipod-foot level, hence lower offset)
    file: 'sniper-barrett-m82a1.glb', scale: 0.7,
    position: [0, -0.13, -0.32], muzzle: [0, 0, -0.81], ads: [0, -0.09, -0.17],
  },
  deagle: { file: 'pistol-deserteagle.glb', scale: 1.15, position: [0, -0.02, -0.096], muzzle: [0, 0.045, -0.252], ads: [0, -0.06, -0.25] },
  smg: { file: 'smg-vector.glb', scale: 0.95, position: [0, -0.02, -0.007], muzzle: [0, 0.03, -0.301], ads: [0, -0.075, -0.24] },
  rifle: { file: 'rifle-ak47.glb', scale: 0.85, position: [0, -0.01, -0.132], muzzle: [0, 0.04, -0.498], ads: [0, -0.08, -0.24] },
  autoshotgun: { file: 'shotgun-aa12.glb', scale: 0.8, position: [0, -0.02, -0.138], muzzle: [0, 0.035, -0.534], ads: [0, -0.08, -0.25] },
  lmg: { file: 'lmg-m249.glb', scale: 0.75, position: [0, -0.01, -0.138], muzzle: [0, 0.04, -0.528], ads: [0, -0.085, -0.24] },
  rpg: { file: 'launcher-rpg7.glb', scale: 0.65, position: [0, -0.02, 0.067], muzzle: [0, 0.03, -0.127], ads: [0, -0.07, -0.2] },
  revolver: { file: 'revolver-python.glb', scale: 1.15, position: [0, -0.02, 0], muzzle: [0, 0.04, -0.288], ads: [0, -0.06, -0.25] },
  mp5: { file: 'smg-mp5.glb', scale: 0.9, position: [0, -0.02, -0.058], muzzle: [0, 0.035, -0.364], ads: [0, -0.075, -0.24] },
  p90: { file: 'smg-p90.glb', scale: 1.0, position: [0, 0.01, 0.052], muzzle: [0, 0.02, -0.198], ads: [0, -0.09, -0.22] },
  scar: { file: 'rifle-scarl.glb', scale: 0.85, position: [0, -0.01, -0.11], muzzle: [0, 0.04, -0.476], ads: [0, -0.085, -0.24] },
  pump870: { file: 'shotgun-remington870.glb', scale: 0.8, position: [0, -0.03, -0.177], muzzle: [0, 0.03, -0.569], ads: [0, -0.075, -0.25] },
  awm: { file: 'sniper-awm.glb', scale: 0.7, position: [0, -0.09, -0.206], muzzle: [0, 0.02, -0.637], ads: [0, -0.09, -0.2] },
  minigun: { file: 'lmg-minigun.glb', scale: 0.75, position: [-0.036, -0.04, -0.326], muzzle: [-0.029, 0.04, -0.67], ads: [0, -0.08, -0.25] },
};

const cache = new Map<WeaponId, Promise<THREE.Group | null>>();
const loader = new GLTFLoader();

export function loadWeaponGlb(id: WeaponId): Promise<THREE.Group | null> {
  const spec = WEAPON_GLB[id];
  if (!spec) return Promise.resolve(null);
  let p = cache.get(id);
  if (!p) {
    p = loader
      .loadAsync(`${import.meta.env.BASE_URL || '/'}assets/guns/${spec.file}`)
      .then((gltf) => {
        const tpl = gltf.scene;
        tpl.traverse((o) => {
          o.frustumCulled = false;
          if ((o as THREE.Mesh).isMesh) {
            (o as THREE.Mesh).castShadow = false;
            (o as THREE.Mesh).receiveShadow = false;
          }
        });
        return tpl;
      })
      .catch(() => null); // procedural fallback stays visible
    cache.set(id, p);
  }
  return p;
}
