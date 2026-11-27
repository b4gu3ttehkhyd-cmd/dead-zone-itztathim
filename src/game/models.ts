import * as THREE from 'three';
import {
  ADMIN_DEV_TITLE,
  CamoId,
  CAMOS,
  getPlayerTitleDef,
  isAdminDeveloper,
  isTesterPlayer,
  PlayerTitleId,
  sanitizePlayerTitles,
  TESTER_TITLE,
  WeaponId,
  ZOMBIE_TYPES,
  ZombieTypeKey,
} from './config';
import { BLOOM_TEXTURES, createBloomHalo, getCamoTextures, getZombieClothTexture, getZombieSkinTexture } from './textures';

export interface ZombieRig {
  group: THREE.Group;
  headMesh: THREE.Mesh;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hitMaterials: THREE.MeshStandardMaterial[];
  glowSacs: THREE.Object3D[];
}

export interface WeaponViewRig {
  root: THREE.Group;
  muzzlePoint: THREE.Vector3;
  adsOffset: THREE.Vector3;
  holoSight?: THREE.Group;
  warheadMesh?: THREE.Group;
  railParts?: {
    topRail: THREE.Mesh;
    bottomRail: THREE.Mesh;
    coreBeam: THREE.Mesh;
    coils: THREE.Mesh[];
    muzzleRing: THREE.Mesh;
    muzzleOrb: THREE.Mesh;
  };
  updateCamo?: (elapsed: number, fireImpulse?: number) => void;
  dispose?: () => void;
}

export interface TurretRig {
  group: THREE.Group;
  head: THREE.Group;
  muzzleFlash: THREE.Mesh;
  statusLed: THREE.Mesh;
}

export interface SquadMateRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  vestMesh: THREE.Group;
  weaponAnchor: THREE.Group;
  muzzleFlash: THREE.Mesh;
  beacon: THREE.Mesh;
}

export interface AdminRigFx {
  reactorRing: THREE.Object3D;
  haloGroup: THREE.Object3D;
  holoCrown: THREE.Object3D;
  groundAura: THREE.Object3D;
  glowMat: THREE.MeshStandardMaterial;
  violetGlowMat: THREE.MeshStandardMaterial;
}

export interface SwatPlayerRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  upperBody: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  vestMesh: THREE.Group;
  weaponAnchor: THREE.Group;
  muzzleFlash: THREE.Mesh;
  beacon: THREE.Mesh;
  nameSprite: THREE.Sprite;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  lastTagKey: string;
  isAdminDev: boolean;
  isTester?: boolean;
  isAdminModel: boolean;
  adminFx?: AdminRigFx;
  nameCallsign: string;
  nameDowned: boolean;
  nameCanvas: HTMLCanvasElement | null;
  nameCtx: CanvasRenderingContext2D | null;
  nameTex: THREE.CanvasTexture | null;
  lastNameAnimTime: number;
}

// High-detail PBR gunsmith materials
const gunMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.34, metalness: 0.82 });
const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.78 });
const steelBarrelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.24, metalness: 0.92 });
const silverSlideMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.18, metalness: 0.94 });
const gripMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.12 });
const oliveDrabMat = new THREE.MeshStandardMaterial({ color: 0x3f4f2f, roughness: 0.65, metalness: 0.25 });
const tanPolymerMat = new THREE.MeshStandardMaterial({ color: 0x9c8259, roughness: 0.72, metalness: 0.15 });
const woodStockMat = new THREE.MeshStandardMaterial({ color: 0x5c2d16, roughness: 0.72, metalness: 0.08 });
const shellRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.15 });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.26, metalness: 0.92 });
const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
const tritiumGreenMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
const laserRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

const SHARED_STATIC_MATS = new Set<THREE.Material>([
  gunMetalMat,
  darkMetalMat,
  steelBarrelMat,
  silverSlideMat,
  gripMat,
  oliveDrabMat,
  tanPolymerMat,
  woodStockMat,
  shellRedMat,
  brassMat,
  cyanGlowMat,
  tritiumGreenMat,
  laserRedMat,
]);

// Shared zombie anatomical materials
const boneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.55, metalness: 0.08 });
const darkLeatherMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.15 });
const bloodFleshMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.42, metalness: 0.12 });
const wetGoreMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x2a0404, roughness: 0.25, metalness: 0.2 });
const medicCrossMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });

SHARED_STATIC_MATS.add(boneMat);
SHARED_STATIC_MATS.add(darkLeatherMat);
SHARED_STATIC_MATS.add(bloodFleshMat);
SHARED_STATIC_MATS.add(wetGoreMat);
SHARED_STATIC_MATS.add(medicCrossMat);

const SHARED_GEOS = new Set<THREE.BufferGeometry>();
const geoCache = new Map<string, THREE.BufferGeometry>();
const sharedMatCache = new Map<string, THREE.Material>();

function cacheGeo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  const existing = geoCache.get(key) as T | undefined;
  if (existing) return existing;
  const g = make();
  geoCache.set(key, g);
  SHARED_GEOS.add(g);
  return g;
}

function getSharedMat<T extends THREE.Material>(key: string, make: () => T): T {
  const existing = sharedMatCache.get(key) as T | undefined;
  if (existing) return existing;
  const m = make();
  sharedMatCache.set(key, m);
  SHARED_STATIC_MATS.add(m);
  return m;
}

function geoBox(w: number, h: number, d: number): THREE.BoxGeometry {
  return cacheGeo(`box:${w.toFixed(4)}:${h.toFixed(4)}:${d.toFixed(4)}`, () => new THREE.BoxGeometry(w, h, d));
}

function geoCyl(rTop: number, rBot: number, len: number, seg: number): THREE.CylinderGeometry {
  return cacheGeo(
    `cyl:${rTop.toFixed(4)}:${rBot.toFixed(4)}:${len.toFixed(4)}:${seg}`,
    () => new THREE.CylinderGeometry(rTop, rBot, len, seg)
  );
}

function geoSphere(
  r: number,
  ws: number,
  hs: number,
  phiStart = 0,
  phiLen = Math.PI * 2,
  thetaStart = 0,
  thetaLen = Math.PI
): THREE.SphereGeometry {
  return cacheGeo(
    `sph:${r.toFixed(4)}:${ws}:${hs}:${phiStart.toFixed(3)}:${phiLen.toFixed(3)}:${thetaStart.toFixed(3)}:${thetaLen.toFixed(3)}`,
    () => new THREE.SphereGeometry(r, ws, hs, phiStart, phiLen, thetaStart, thetaLen)
  );
}

function geoCone(r: number, h: number, seg: number): THREE.ConeGeometry {
  return cacheGeo(`cone:${r.toFixed(4)}:${h.toFixed(4)}:${seg}`, () => new THREE.ConeGeometry(r, h, seg));
}

function geoTorus(r: number, tube: number, rs: number, ts: number, arc = Math.PI * 2): THREE.TorusGeometry {
  return cacheGeo(
    `tor:${r.toFixed(4)}:${tube.toFixed(4)}:${rs}:${ts}:${arc.toFixed(3)}`,
    () => new THREE.TorusGeometry(r, tube, rs, ts, arc)
  );
}

function geoRing(ir: number, or: number, seg: number): THREE.RingGeometry {
  return cacheGeo(`ring:${ir.toFixed(4)}:${or.toFixed(4)}:${seg}`, () => new THREE.RingGeometry(ir, or, seg));
}

function geoPlane(w: number, h: number): THREE.PlaneGeometry {
  return cacheGeo(`plane:${w.toFixed(4)}:${h.toFixed(4)}`, () => new THREE.PlaneGeometry(w, h));
}

function geoOcta(r: number, detail = 0): THREE.OctahedronGeometry {
  return cacheGeo(`octa:${r.toFixed(4)}:${detail}`, () => new THREE.OctahedronGeometry(r, detail));
}

export function disposeObjectSafe(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      if (mesh.geometry && !SHARED_GEOS.has(mesh.geometry)) {
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (m && !SHARED_STATIC_MATS.has(m)) {
          m.dispose();
        }
      }
    }
  });
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geoBox(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function cyl(rTop: number, rBot: number, len: number, seg: number, mat: THREE.Material, x = 0, y = 0, z = 0, rotX = Math.PI / 2): THREE.Mesh {
  const m = new THREE.Mesh(geoCyl(rTop, rBot, len, seg), mat);
  m.position.set(x, y, z);
  m.rotation.x = rotX;
  return m;
}

function buildPicatinnyRail(length: number, yPos: number, zCenter: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.028, 0.008, length, darkMetalMat, 0, yPos, zCenter));
  const slots = Math.floor(length / 0.022);
  for (let i = 0; i < slots; i++) {
    g.add(box(0.032, 0.006, 0.011, gunMetalMat, 0, yPos + 0.006, zCenter - length / 2 + 0.012 + i * 0.022));
  }
  return g;
}

function buildTriggerAndGrip(yPos: number, zPos: number, mat: THREE.Material = gripMat): THREE.Group {
  const g = new THREE.Group();
  const grip = box(0.042, 0.145, 0.062, mat, 0, yPos, zPos);
  grip.rotation.x = 0.28;
  g.add(grip);
  for (let f = 0; f < 3; f++) {
    const groove = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.044, 8), mat);
    groove.rotation.z = Math.PI / 2;
    groove.position.set(0, yPos + 0.025 - f * 0.032, zPos - 0.028 - f * 0.008);
    g.add(groove);
  }
  g.add(box(0.016, 0.008, 0.068, darkMetalMat, 0, yPos + 0.042, zPos - 0.058));
  g.add(box(0.016, 0.038, 0.008, darkMetalMat, 0, yPos + 0.058, zPos - 0.088));
  const trigger = box(0.008, 0.028, 0.012, steelBarrelMat, 0, yPos + 0.062, zPos - 0.052);
  trigger.rotation.x = -0.35;
  g.add(trigger);
  return g;
}

type HoloStyle = 'standard' | 'wide' | 'rail';

function buildEotechHoloSight(y = 0.11, z = -0.04, style: HoloStyle = 'standard'): THREE.Group {
  const g = new THREE.Group();
  g.position.set(0, y, z);

  const hoodMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.85,
    roughness: 0.28,
  });
  const glassMat = new THREE.MeshBasicMaterial({
    color: style === 'rail' ? 0x38bdf8 : style === 'wide' ? 0xf59e0b : 0x34d399,
    transparent: true,
    opacity: 0.07,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Base clamp seated on Picatinny rail
  g.add(box(0.05, 0.014, 0.066, darkMetalMat, 0, -0.031, 0));
  // Thin open viewing hood (wide clear window so sight picture is unobstructed)
  g.add(box(0.0045, 0.054, 0.036, hoodMat, -0.042, -0.001, 0));
  g.add(box(0.0045, 0.054, 0.036, hoodMat, 0.042, -0.001, 0));
  g.add(box(0.089, 0.0045, 0.036, hoodMat, 0, 0.026, 0));
  // Subtle anti-reflective glass lens
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.078, 0.048), glassMat);
  glass.position.set(0, 0, 0.002);
  g.add(glass);

  const retColor = style === 'rail' ? 0x38bdf8 : style === 'wide' ? 0xfbbf24 : 0x34d399;
  const dotColor = style === 'rail' ? 0xe0f2fe : style === 'wide' ? 0xfef08a : 0xa7f3d0;
  const retMat = new THREE.MeshBasicMaterial({ color: retColor, side: THREE.DoubleSide, depthWrite: false });
  const dotMat = new THREE.MeshBasicMaterial({ color: dotColor, side: THREE.DoubleSide, depthWrite: false });

  if (style === 'rail') {
    // Cybernetic diamond + horizontal wings + precision center dot
    const diamond = new THREE.Mesh(new THREE.RingGeometry(0.011, 0.013, 4), retMat);
    diamond.position.z = 0.003;
    const leftWing = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 0.0014), retMat);
    leftWing.position.set(-0.018, 0, 0.003);
    const rightWing = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 0.0014), retMat);
    rightWing.position.set(0.018, 0, 0.003);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0018, 12), dotMat);
    dot.position.z = 0.0035;
    g.add(diamond, leftWing, rightWing, dot);
  } else {
    // Crisp EOTech circular ring + 4 cardinal ticks + fine center aimpoint
    const rIn = style === 'wide' ? 0.0145 : 0.0095;
    const rOut = style === 'wide' ? 0.0162 : 0.011;
    const ring = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 32), retMat);
    ring.position.z = 0.003;
    const tickLen = 0.0055;
    const tickThick = 0.0014;
    const tTop = new THREE.Mesh(new THREE.PlaneGeometry(tickThick, tickLen), retMat);
    tTop.position.set(0, rOut + tickLen * 0.45, 0.003);
    const tBot = new THREE.Mesh(new THREE.PlaneGeometry(tickThick, tickLen), retMat);
    tBot.position.set(0, -(rOut + tickLen * 0.45), 0.003);
    const tLeft = new THREE.Mesh(new THREE.PlaneGeometry(tickLen, tickThick), retMat);
    tLeft.position.set(-(rOut + tickLen * 0.45), 0, 0.003);
    const tRight = new THREE.Mesh(new THREE.PlaneGeometry(tickLen, tickThick), retMat);
    tRight.position.set(rOut + tickLen * 0.45, 0, 0.003);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0017, 14), dotMat);
    dot.position.z = 0.0035;
    g.add(ring, tTop, tBot, tLeft, tRight, dot);
  }
  return g;
}

function buildPrecisionScope(y = 0.098, z = -0.06): THREE.Group {
  const g = new THREE.Group();
  g.position.set(0, y, z);

  const scopeTubeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.85,
    roughness: 0.3,
    side: THREE.DoubleSide,
  });
  const scopeRingMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.88,
    roughness: 0.25,
    side: THREE.DoubleSide,
  });

  // Wide hollow main scope tube (open-ended so camera looks right down the optic)
  const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 32, 1, true), scopeTubeMat);
  mainTube.rotation.x = Math.PI / 2;
  g.add(mainTube);

  // Hollow flared front objective bell
  const objBell = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.08, 32, 1, true), scopeRingMat);
  objBell.rotation.x = Math.PI / 2;
  objBell.position.z = -0.16;
  g.add(objBell);

  // Hollow rear eyepiece collar
  const eyeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.045, 32, 1, true), scopeTubeMat);
  eyeRing.rotation.x = Math.PI / 2;
  eyeRing.position.z = 0.14;
  g.add(eyeRing);

  // Scope mount clamps connecting tube to rail below + elevation/windage turrets
  g.add(box(0.024, 0.026, 0.026, darkMetalMat, 0, -0.046, -0.055));
  g.add(box(0.024, 0.026, 0.026, darkMetalMat, 0, -0.046, 0.055));
  g.add(cyl(0.008, 0.008, 0.016, 12, scopeRingMat, 0, 0.042, 0, 0));
  const windTurret = cyl(0.007, 0.007, 0.015, 12, scopeRingMat, 0.041, 0, 0, 0);
  windTurret.rotation.z = Math.PI / 2;
  g.add(windTurret);

  // Subtle tinted optical glass lens inside tube
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.0355, 32),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false })
  );
  lens.position.z = -0.045;
  g.add(lens);

  // Illuminated 3D Mil-Dot Crosshair Reticle inside the hollow scope at local (0, 0)
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x020617, side: THREE.DoubleSide, depthWrite: false });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, depthWrite: false });
  const retZ = -0.04;

  // Outer fine black stadia posts meeting the tube walls
  const hLeft = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.0011), wireMat);
  hLeft.position.set(-0.024, 0, retZ);
  const hRight = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.0011), wireMat);
  hRight.position.set(0.024, 0, retZ);
  const vTop = new THREE.Mesh(new THREE.PlaneGeometry(0.0011, 0.022), wireMat);
  vTop.position.set(0, 0.024, retZ);
  const vBot = new THREE.Mesh(new THREE.PlaneGeometry(0.0011, 0.022), wireMat);
  vBot.position.set(0, -0.024, retZ);

  // Inner fine glowing cyan crosshair hairlines & mil-dot ticks
  const innerH = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.00065), glowMat);
  innerH.position.set(0, 0, retZ + 0.0005);
  const innerV = new THREE.Mesh(new THREE.PlaneGeometry(0.00065, 0.032), glowMat);
  innerV.position.set(0, 0, retZ + 0.0005);
  const centerPip = new THREE.Mesh(
    new THREE.CircleGeometry(0.0013, 12),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide, depthWrite: false })
  );
  centerPip.position.set(0, 0, retZ + 0.001);
  g.add(hLeft, hRight, vTop, vBot, innerH, innerV, centerPip);

  for (const offset of [-0.012, -0.006, 0.006, 0.012]) {
    const ht = new THREE.Mesh(new THREE.PlaneGeometry(0.00055, 0.0026), glowMat);
    ht.position.set(offset, 0, retZ + 0.0006);
    const vt = new THREE.Mesh(new THREE.PlaneGeometry(0.0026, 0.00055), glowMat);
    vt.position.set(0, offset, retZ + 0.0006);
    g.add(ht, vt);
  }

  return g;
}

function buildRpgLadderSight(y = 0.108): THREE.Group {
  const g = new THREE.Group();
  const frameMat = darkMetalMat;
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, depthWrite: false });

  // Rear aperture sight mounted on stanchion above launch tube
  g.add(box(0.006, 0.044, 0.014, frameMat, -0.014, y - 0.032, -0.06));
  g.add(box(0.006, 0.044, 0.014, frameMat, 0.014, y - 0.032, -0.06));
  const rearRing = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0022, 8, 20), frameMat);
  rearRing.position.set(0, y, -0.06);
  g.add(rearRing);

  // Front flip-up rangefinder ladder sight clearing the rocket warhead
  g.add(box(0.005, 0.072, 0.01, frameMat, -0.022, y - 0.024, -0.34));
  g.add(box(0.005, 0.072, 0.01, frameMat, 0.022, y - 0.024, -0.34));
  g.add(box(0.049, 0.004, 0.01, frameMat, 0, y + 0.012, -0.34));
  // Range drop stadia bars + bright illuminated aimpoint at exact (0, y, -0.34)
  g.add(box(0.038, 0.0018, 0.004, amberMat, 0, y, -0.34));
  g.add(box(0.026, 0.0015, 0.004, amberMat, 0, y - 0.012, -0.34));
  g.add(box(0.016, 0.0015, 0.004, amberMat, 0, y - 0.024, -0.34));
  g.add(box(0.002, 0.026, 0.004, amberMat, 0, y - 0.011, -0.34));
  const pip = new THREE.Mesh(
    new THREE.CircleGeometry(0.0026, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, depthWrite: false })
  );
  pip.position.set(0, y, -0.337);
  g.add(pip);

  return g;
}

interface WeaponCamoPalette {
  primary: THREE.Material;
  secondary: THREE.Material;
  accent: THREE.Material;
  olive: THREE.Material;
  tan: THREE.Material;
  wood: THREE.Material;
  silver: THREE.Material;
  glowStrip: THREE.Material;
  updateCamo?: (elapsed: number, fireImpulse?: number) => void;
  disposeMatsAndTex: () => void;
}

function createWeaponCamoPalette(camoId: CamoId): WeaponCamoPalette {
  if (camoId === 'default') {
    return {
      primary: gunMetalMat,
      secondary: darkMetalMat,
      accent: steelBarrelMat,
      olive: oliveDrabMat,
      tan: tanPolymerMat,
      wood: woodStockMat,
      silver: silverSlideMat,
      glowStrip: cyanGlowMat,
      disposeMatsAndTex: () => undefined,
    };
  }

  const def = CAMOS[camoId];
  const texSet = getCamoTextures(camoId);
  const map = texSet.map.clone();
  map.needsUpdate = true;
  map.repeat.set(1.65, 1.65);

  const emMap = texSet.emissiveMap ? texSet.emissiveMap.clone() : undefined;
  if (emMap) {
    emMap.needsUpdate = true;
    emMap.repeat.set(1.65, 1.65);
  }

  const metalnessByCamo: Record<Exclude<CamoId, 'default'>, number> = {
    urban_hex: 0.68,
    desert_viper: 0.25,
    crimson_carbon: 0.45,
    arctic_cryo: 0.65,
    bio_reactor: 0.58,
    neon_cyber: 0.55,
    molten_obsidian: 0.35,
    void_nebula: 0.72,
    prismatic_gold: 0.94,
  };
  const roughnessByCamo: Record<Exclude<CamoId, 'default'>, number> = {
    urban_hex: 0.36,
    desert_viper: 0.58,
    crimson_carbon: 0.26,
    arctic_cryo: 0.18,
    bio_reactor: 0.3,
    neon_cyber: 0.24,
    molten_obsidian: 0.44,
    void_nebula: 0.2,
    prismatic_gold: 0.15,
  };
  const baseEmissiveIntensity: Record<Exclude<CamoId, 'default'>, number> = {
    urban_hex: 0,
    desert_viper: 0,
    crimson_carbon: 0.34,
    arctic_cryo: 0.42,
    bio_reactor: 1.05,
    neon_cyber: 1.2,
    molten_obsidian: 1.25,
    void_nebula: 1.05,
    prismatic_gold: 0.55,
  };

  const isGlossy = def.rarity === 'spec_ops' || def.rarity === 'animated' || def.rarity === 'mastery';
  const iridescenceAmt =
    camoId === 'void_nebula'
      ? 0.95
      : camoId === 'prismatic_gold'
        ? 0.72
        : camoId === 'arctic_cryo'
          ? 0.58
          : camoId === 'neon_cyber'
            ? 0.42
            : 0;

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map,
    metalness: metalnessByCamo[camoId],
    roughness: roughnessByCamo[camoId],
    clearcoat: isGlossy ? 0.88 : 0.15,
    clearcoatRoughness: isGlossy ? 0.12 : 0.4,
    iridescence: iridescenceAmt,
    iridescenceIOR: 1.42,
    emissive: emMap ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
    emissiveMap: emMap,
    emissiveIntensity: baseEmissiveIntensity[camoId],
  });

  const secondaryColor = new THREE.Color(def.secondaryHex).lerp(new THREE.Color(0x0f172a), 0.35);
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: secondaryColor,
    metalness: camoId === 'desert_viper' ? 0.32 : 0.74,
    roughness: camoId === 'desert_viper' ? 0.62 : 0.34,
    emissive: def.animated ? new THREE.Color(def.secondaryHex) : new THREE.Color(0x000000),
    emissiveIntensity: def.animated ? 0.18 : 0,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(def.accentHex),
    metalness: 0.82,
    roughness: 0.22,
    emissive: new THREE.Color(def.accentHex),
    emissiveIntensity: def.animated ? 0.95 : def.rarity === 'spec_ops' ? 0.32 : 0.1,
  });

  const glowStripMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(def.accentHex),
  });

  const baseEm = baseEmissiveIntensity[camoId];
  const updateCamo = (elapsed: number, fireImpulse = 0): void => {
    const pulse = Math.max(0, Math.min(1.5, fireImpulse));
    if (camoId === 'crimson_carbon' || camoId === 'arctic_cryo') {
      primaryMat.emissiveIntensity = baseEm + Math.sin(elapsed * 2.1) * 0.12 + pulse * 0.5;
      accentMat.emissiveIntensity = 0.3 + Math.sin(elapsed * 2.1) * 0.1 + pulse * 0.45;
      return;
    }
    if (camoId === 'bio_reactor') {
      const ox = (elapsed * 0.03) % 1;
      const oy = (elapsed * 0.05) % 1;
      map.offset.set(ox, oy);
      if (emMap) emMap.offset.set(ox, oy);
      primaryMat.emissiveIntensity = baseEm + Math.sin(elapsed * 3.3) * 0.38 + pulse * 0.85;
      accentMat.emissiveIntensity = 0.85 + Math.sin(elapsed * 3.3) * 0.35 + pulse * 0.75;
    } else if (camoId === 'neon_cyber') {
      const ox = (elapsed * 0.14) % 1;
      const oy = (-elapsed * 0.08 + 100) % 1;
      map.offset.set(ox, oy);
      if (emMap) emMap.offset.set(ox, oy);
      primaryMat.emissiveIntensity = baseEm + Math.sin(elapsed * 4.4) * 0.28 + pulse * 1.15;
      accentMat.emissiveIntensity = 0.95 + Math.sin(elapsed * 5.2) * 0.35 + pulse * 0.95;
    } else if (camoId === 'molten_obsidian') {
      const ox = (elapsed * 0.025) % 1;
      const oy = (elapsed * 0.045) % 1;
      map.offset.set(ox, oy);
      if (emMap) emMap.offset.set(ox, oy);
      primaryMat.emissiveIntensity = baseEm + Math.sin(elapsed * 2.8) * 0.36 + pulse * 1.1;
      accentMat.emissiveIntensity = 0.95 + Math.sin(elapsed * 3.6) * 0.4 + pulse * 0.95;
    } else if (camoId === 'void_nebula') {
      const ox = (elapsed * 0.038 + Math.sin(elapsed * 0.4) * 0.08 + 10) % 1;
      const oy = (elapsed * 0.028 + Math.cos(elapsed * 0.32) * 0.06 + 10) % 1;
      map.offset.set(ox, oy);
      if (emMap) emMap.offset.set(ox, oy);
      primaryMat.iridescenceIOR = 1.35 + Math.sin(elapsed * 1.9) * 0.22;
      primaryMat.emissiveIntensity = baseEm + Math.sin(elapsed * 2.4) * 0.28 + pulse * 0.9;
      accentMat.emissiveIntensity = 0.85 + Math.sin(elapsed * 2.8) * 0.3 + pulse * 0.8;
    } else if (camoId === 'prismatic_gold') {
      const ox = (elapsed * 0.055) % 1;
      const oy = (Math.sin(elapsed * 0.85) * 0.045 + 10) % 1;
      map.offset.set(ox, oy);
      if (emMap) emMap.offset.set(ox, oy);
      primaryMat.iridescenceIOR = 1.4 + Math.sin(elapsed * 1.7) * 0.25;
      primaryMat.emissiveIntensity = baseEm + Math.sin(elapsed * 3.1) * 0.25 + pulse * 0.85;
      accentMat.emissiveIntensity = 0.65 + Math.sin(elapsed * 3.1) * 0.22 + pulse * 0.7;
    }
  };

  return {
    primary: primaryMat,
    secondary: secondaryMat,
    accent: accentMat,
    olive: primaryMat,
    tan: secondaryMat,
    wood: primaryMat,
    silver: primaryMat,
    glowStrip: glowStripMat,
    updateCamo,
    disposeMatsAndTex: () => {
      map.dispose();
      emMap?.dispose();
      primaryMat.dispose();
      secondaryMat.dispose();
      accentMat.dispose();
      glowStripMat.dispose();
    },
  };
}

export function buildWeaponViewmodel(weaponId: WeaponId, includeSight = true, camoId: CamoId = 'default'): WeaponViewRig {
  const g = new THREE.Group();
  const camo = createWeaponCamoPalette(camoId);
  let muzzleZ = -0.7;
  let adsOffset = new THREE.Vector3(0, -0.09, -0.25);
  let warheadMesh: THREE.Group | undefined;
  let railParts: WeaponViewRig['railParts'];
  let holoSight: THREE.Group | undefined;

  switch (weaponId) {
    case 'p17': {
      g.add(box(0.044, 0.048, 0.245, camo.primary, 0, 0.008, -0.05));
      g.add(box(0.038, 0.008, 0.242, camo.primary, 0, 0.034, -0.05));
      for (let s = 0; s < 6; s++) {
        g.add(box(0.046, 0.034, 0.004, camo.secondary, 0, 0.008, 0.025 + s * 0.008));
        g.add(box(0.046, 0.034, 0.004, camo.secondary, 0, 0.008, -0.145 + s * 0.008));
      }
      g.add(box(0.045, 0.022, 0.058, camo.accent, 0.002, 0.02, -0.025));
      g.add(box(0.042, 0.028, 0.235, camoId === 'default' ? gripMat : camo.secondary, 0, -0.028, -0.045));
      g.add(cyl(0.01, 0.01, 0.055, 14, camo.accent, 0, 0.008, -0.185));
      g.add(cyl(0.007, 0.007, 0.01, 10, gripMat, 0, 0.008, -0.211));
      // SureFire X300 Tac Light + Red Laser
      g.add(cyl(0.016, 0.016, 0.085, 12, camo.secondary, 0, -0.048, -0.125));
      g.add(cyl(0.013, 0.013, 0.006, 12, cyanGlowMat, 0, -0.048, -0.168));
      const laserDot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), laserRedMat);
      laserDot.position.set(0, -0.062, -0.165);
      g.add(laserDot);
      // Precision Tritium 3-Dot Night Iron Sights (aligned at y = 0.046)
      g.add(box(0.0045, 0.013, 0.011, darkMetalMat, 0, 0.044, -0.16));
      g.add(box(0.009, 0.013, 0.013, darkMetalMat, -0.0115, 0.044, 0.062));
      g.add(box(0.009, 0.013, 0.013, darkMetalMat, 0.0115, 0.044, 0.062));
      const dotF = new THREE.Mesh(new THREE.CircleGeometry(0.0023, 12), tritiumGreenMat);
      dotF.position.set(0, 0.046, -0.154);
      const dotRL = new THREE.Mesh(new THREE.CircleGeometry(0.002, 12), tritiumGreenMat);
      dotRL.position.set(-0.0115, 0.046, 0.069);
      const dotRR = new THREE.Mesh(new THREE.CircleGeometry(0.002, 12), tritiumGreenMat);
      dotRR.position.set(0.0115, 0.046, 0.069);
      g.add(dotF, dotRL, dotRR, box(0.046, 0.022, 0.068, camo.accent, 0, -0.172, 0.068));
      g.add(buildTriggerAndGrip(-0.1, 0.048));
      adsOffset.set(0, -0.046, -0.25);
      muzzleZ = -0.22;
      break;
    }
    case 'deagle': {
      g.add(box(0.056, 0.068, 0.305, camo.silver, 0, 0.005, -0.065));
      g.add(box(0.036, 0.016, 0.295, camo.silver, 0, 0.045, -0.065));
      for (let p = 0; p < 4; p++) g.add(box(0.058, 0.014, 0.012, camo.secondary, 0, 0.024, -0.195 + p * 0.022));
      g.add(box(0.058, 0.03, 0.075, camo.accent, 0.002, 0.018, -0.015));
      const hammer = box(0.014, 0.028, 0.024, camo.accent, 0, 0.028, 0.095);
      hammer.rotation.x = -0.45;
      g.add(hammer, box(0.05, 0.032, 0.28, camo.secondary, 0, -0.042, -0.055));
      g.add(cyl(0.014, 0.014, 0.02, 12, gripMat, 0, 0.01, -0.212));
      g.add(buildPicatinnyRail(0.18, 0.054, -0.1), buildTriggerAndGrip(-0.11, 0.055));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.098, -0.06, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.098, -0.24);
      muzzleZ = -0.24;
      break;
    }
    case 'carbine': {
      g.add(box(0.068, 0.072, 0.32, camo.primary, 0, 0.005, 0));
      g.add(box(0.064, 0.058, 0.26, camo.secondary, 0, -0.048, 0.01));
      g.add(cyl(0.038, 0.038, 0.34, 8, camo.primary, 0, 0.002, -0.32));
      for (let v = 0; v < 5; v++) g.add(box(0.08, 0.016, 0.036, camoId === 'default' ? gripMat : camo.secondary, 0, 0.002, -0.19 - v * 0.058));
      g.add(cyl(0.013, 0.013, 0.28, 14, camo.accent, 0, 0.002, -0.56));
      g.add(cyl(0.018, 0.016, 0.055, 12, camo.secondary, 0, 0.002, -0.7));
      g.add(cyl(0.018, 0.018, 0.22, 12, camo.secondary, 0, 0, 0.24));
      g.add(box(0.052, 0.115, 0.18, camoId === 'default' ? gripMat : camo.primary, 0, -0.025, 0.28));
      g.add(box(0.056, 0.125, 0.022, camo.secondary, 0, -0.025, 0.375));
      const mag = box(0.042, 0.2, 0.068, camoId === 'default' ? gripMat : camo.secondary, 0, -0.15, -0.09);
      mag.rotation.x = -0.2;
      mag.add(box(0.044, 0.09, 0.016, camo.glowStrip));
      const afg = box(0.032, 0.045, 0.11, gripMat, 0, -0.042, -0.34);
      afg.rotation.x = 0.25;
      g.add(mag, afg, box(0.072, 0.008, 0.32, camo.glowStrip, 0, 0.016, -0.31));
      g.add(buildPicatinnyRail(0.58, 0.042, -0.14), buildTriggerAndGrip(-0.11, 0.08));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.088, -0.04, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.088, -0.24);
      muzzleZ = -0.73;
      break;
    }
    case 'smg': {
      g.add(box(0.064, 0.068, 0.38, camo.primary, 0, 0.008, -0.06));
      const housing = box(0.06, 0.165, 0.11, camo.secondary, 0, -0.085, -0.165);
      housing.rotation.x = 0.14;
      const extMag = box(0.036, 0.27, 0.048, camoId === 'default' ? gripMat : camo.accent, 0, -0.21, -0.19);
      extMag.rotation.x = 0.22;
      g.add(housing, extMag, box(0.044, 0.058, 0.26, camo.primary, 0, 0, -0.38));
      for (let b = 0; b < 4; b++) g.add(box(0.048, 0.062, 0.012, camo.secondary, 0, 0, -0.28 - b * 0.055));
      g.add(box(0.028, 0.024, 0.22, camo.secondary, 0, 0.01, 0.23));
      g.add(box(0.044, 0.11, 0.025, gripMat, 0, -0.02, 0.34));
      g.add(cyl(0.016, 0.018, 0.11, 10, gripMat, 0, -0.085, -0.24, 0));
      g.add(buildPicatinnyRail(0.36, 0.045, -0.06), buildTriggerAndGrip(-0.1, 0.05));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.09, -0.05, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.09, -0.24);
      muzzleZ = -0.53;
      break;
    }
    case 'shotgun': {
      g.add(box(0.062, 0.092, 0.32, camo.primary, 0, -0.012, 0));
      g.add(box(0.064, 0.032, 0.095, camo.accent, 0.002, 0, -0.02));
      g.add(cyl(0.018, 0.018, 0.64, 14, camo.secondary, 0, 0.016, -0.46));
      const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.42, 12, 1, true, 0, Math.PI), camo.primary);
      heatShield.rotation.set(0, Math.PI / 2, Math.PI / 2);
      heatShield.position.set(0, 0.02, -0.36);
      g.add(heatShield);
      g.add(cyl(0.022, 0.02, 0.05, 10, camo.secondary, 0, 0.016, -0.78));
      g.add(cyl(0.016, 0.016, 0.58, 12, camo.secondary, 0, -0.024, -0.43));
      g.add(box(0.038, 0.058, 0.024, camo.secondary, 0, -0.004, -0.66));
      g.add(cyl(0.03, 0.03, 0.23, 14, camo.wood, 0, -0.026, -0.35));
      for (let r = 0; r < 6; r++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.003, 6, 14), camo.secondary);
        rib.position.set(0, -0.026, -0.26 - r * 0.034);
        g.add(rib);
      }
      const stock = box(0.054, 0.115, 0.3, camo.wood, 0, -0.048, 0.27);
      stock.rotation.x = -0.12;
      g.add(stock);
      // 5 Side-Saddle 12-gauge Red/Brass Shells
      for (let i = 0; i < 5; i++) {
        g.add(cyl(0.009, 0.009, 0.042, 10, shellRedMat, 0.035, -0.005, -0.09 + i * 0.028, 0));
        g.add(cyl(0.0095, 0.0095, 0.014, 10, brassMat, 0.035, -0.028, -0.09 + i * 0.028, 0));
      }
      g.add(buildPicatinnyRail(0.24, 0.038, 0));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.084, -0.02, 'wide');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.084, -0.25);
      muzzleZ = -0.8;
      break;
    }
    case 'rifle': {
      g.add(box(0.072, 0.088, 0.48, camo.olive, 0, 0.005, -0.06));
      g.add(box(0.068, 0.062, 0.28, camo.secondary, 0, -0.052, 0));
      g.add(box(0.066, 0.076, 0.32, camo.primary, 0, -0.002, -0.42));
      for (let s = 0; s < 5; s++) g.add(box(0.074, 0.014, 0.036, camoId === 'default' ? gripMat : camo.secondary, 0, 0.005, -0.28 - s * 0.055));
      g.add(box(0.065, 0.012, 0.016, camo.accent, -0.04, 0.025, -0.18));
      g.add(cyl(0.015, 0.015, 0.32, 14, camo.accent, 0, -0.002, -0.66));
      g.add(box(0.028, 0.042, 0.045, camo.secondary, 0, 0.012, -0.6));
      g.add(box(0.032, 0.032, 0.065, camo.secondary, 0, -0.002, -0.82));
      // Coupled jungle-taped magazines
      const mag1 = box(0.044, 0.19, 0.078, camo.tan, -0.012, -0.15, -0.11);
      mag1.rotation.x = -0.12;
      const mag2 = box(0.044, 0.19, 0.078, camo.tan, 0.032, -0.165, -0.11);
      mag2.rotation.x = -0.12;
      g.add(mag1, mag2, box(0.095, 0.035, 0.084, camo.accent, 0.01, -0.16, -0.11));
      g.add(box(0.058, 0.115, 0.26, camo.olive, 0, -0.022, 0.28));
      g.add(box(0.062, 0.035, 0.16, gripMat, 0, 0.032, 0.26));
      g.add(buildPicatinnyRail(0.68, 0.052, -0.22), buildTriggerAndGrip(-0.11, 0.09));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.098, -0.06, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.098, -0.23);
      muzzleZ = -0.86;
      break;
    }
    case 'autoshotgun': {
      g.add(box(0.084, 0.125, 0.56, camo.primary, 0, -0.01, -0.08));
      g.add(cyl(0.118, 0.118, 0.098, 24, camo.secondary, 0, -0.165, -0.14));
      g.add(cyl(0.038, 0.038, 0.105, 16, camo.accent, 0, -0.165, -0.14));
      for (let r = 0; r < 6; r++) {
        const spoke = box(0.22, 0.014, 0.102, camo.primary, 0, -0.165, -0.14);
        spoke.rotation.z = (r / 6) * Math.PI;
        g.add(spoke);
      }
      g.add(box(0.072, 0.088, 0.28, camo.secondary, 0, -0.005, -0.44));
      g.add(cyl(0.022, 0.022, 0.34, 14, camo.accent, 0, 0.005, -0.52));
      g.add(cyl(0.028, 0.025, 0.06, 12, camo.secondary, 0, 0.005, -0.68));
      g.add(buildPicatinnyRail(0.48, 0.056, -0.12), buildTriggerAndGrip(-0.11, 0.08));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.102, -0.05, 'wide');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.102, -0.24);
      muzzleZ = -0.71;
      break;
    }
    case 'sniper': {
      g.add(box(0.074, 0.095, 0.54, camo.primary, 0, -0.012, -0.05));
      g.add(box(0.018, 0.034, 0.72, camo.secondary, -0.028, 0.008, -0.6));
      g.add(box(0.018, 0.034, 0.72, camo.secondary, 0.028, 0.008, -0.6));
      g.add(box(0.022, 0.02, 0.68, camo.glowStrip, 0, 0.008, -0.58));
      for (let c = 0; c < 6; c++) {
        g.add(box(0.082, 0.048, 0.022, camo.accent, 0, 0.008, -0.32 - c * 0.105));
        g.add(box(0.084, 0.016, 0.01, camo.glowStrip, 0, 0.008, -0.32 - c * 0.105));
      }
      g.add(box(0.088, 0.044, 0.075, camo.secondary, 0, 0.008, -0.96));
      g.add(box(0.052, 0.115, 0.3, camo.primary, 0, -0.022, 0.32));
      // Hollow Precision 3D Sniper Optic Scope with internal Mil-Dot reticle
      if (includeSight) {
        holoSight = buildPrecisionScope(0.098, -0.06);
        g.add(holoSight);
      } else {
        g.add(cyl(0.028, 0.028, 0.3, 14, camo.secondary, 0, 0.098, -0.06));
      }
      g.add(buildPicatinnyRail(0.45, 0.042, -0.06), buildTriggerAndGrip(-0.11, 0.08));
      adsOffset.set(0, -0.098, -0.17);
      muzzleZ = -0.99;
      break;
    }
    case 'lmg': {
      g.add(box(0.096, 0.132, 0.56, camo.primary, 0, -0.018, -0.08));
      g.add(box(0.088, 0.026, 0.28, camo.secondary, 0, 0.055, -0.04));
      g.add(box(0.115, 0.165, 0.165, camo.olive, -0.098, -0.105, -0.14));
      for (let b = 0; b < 6; b++) {
        g.add(cyl(0.006, 0.006, 0.055, 8, brassMat, -0.065 + b * 0.008, -0.025 + b * 0.011, -0.14));
      }
      g.add(box(0.082, 0.092, 0.32, camo.secondary, 0, -0.01, -0.44));
      g.add(cyl(0.018, 0.018, 0.48, 14, camo.accent, 0, 0.012, -0.6));
      g.add(cyl(0.014, 0.014, 0.42, 12, camo.secondary, 0, -0.028, -0.56));
      const carry = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 10), gripMat);
      carry.rotation.z = Math.PI / 2;
      carry.position.set(0.055, 0.065, -0.26);
      g.add(carry, box(0.066, 0.125, 0.28, camoId === 'default' ? gripMat : camo.primary, 0, -0.028, 0.29));
      g.add(buildPicatinnyRail(0.32, 0.072, -0.04), buildTriggerAndGrip(-0.11, 0.08));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.118, -0.04, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.118, -0.24);
      muzzleZ = -0.86;
      break;
    }
    case 'rpg': {
      g.add(cyl(0.048, 0.048, 0.94, 18, camo.olive, 0, 0, -0.18));
      g.add(cyl(0.053, 0.053, 0.34, 16, camo.wood, 0, 0, -0.04));
      g.add(cyl(0.074, 0.046, 0.18, 18, camo.secondary, 0, 0, 0.36));
      [-0.24, -0.52, 0.16].forEach((cz) => g.add(cyl(0.056, 0.056, 0.045, 16, camo.accent, 0, 0, cz)));
      warheadMesh = new THREE.Group();
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.072, 0.24, 16),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.32, metalness: 0.58 })
      );
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(0, 0, -0.78);
      const back = cyl(0.072, 0.032, 0.14, 16, new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.4, metalness: 0.5 }), 0, 0, -0.6);
      const fuse = cyl(0.01, 0.022, 0.09, 12, silverSlideMat, 0, 0, -0.92);
      for (let f = 0; f < 4; f++) {
        const fin = box(0.14, 0.006, 0.06, steelBarrelMat, 0, 0, -0.64);
        fin.rotation.z = (f / 4) * Math.PI;
        warheadMesh.add(fin);
      }
      warheadMesh.add(cone, back, fuse);
      g.add(warheadMesh, buildTriggerAndGrip(-0.1, -0.08), buildTriggerAndGrip(-0.1, -0.38));
      if (includeSight) {
        holoSight = buildRpgLadderSight(0.108);
        g.add(holoSight);
      }
      adsOffset.set(0, -0.108, -0.24);
      muzzleZ = -0.94;
      break;
    }
    case 'railgun': {
      g.add(box(0.09, 0.11, 0.36, camo.secondary, 0, -0.015, -0.18));
      g.add(box(0.075, 0.1, 0.22, camo.primary, 0, -0.025, 0.08));
      g.add(buildTriggerAndGrip(-0.11, -0.06));
      const coreBeam = box(0.026, 0.026, 0.72, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), 0, 0.005, -0.44);
      const topRail = box(0.065, 0.02, 0.68, camo.silver, 0, 0.042, -0.45);
      const bottomRail = box(0.065, 0.02, 0.68, camo.silver, 0, -0.032, -0.45);
      const coils: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const cm = new THREE.MeshStandardMaterial({
          color: 0x0284c7,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.35,
          metalness: 0.6,
          roughness: 0.3,
        });
        const coil = box(0.105, 0.095, 0.035, cm, 0, 0.005, -0.26 - i * 0.14);
        coils.push(coil);
        g.add(coil);
      }
      const muzzleRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.075, 0.008, 10, 28),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      muzzleRing.position.set(0, 0.005, -0.8);
      const muzzleOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.95 })
      );
      muzzleOrb.position.set(0, 0.005, -0.83);
      muzzleOrb.scale.setScalar(0.01);
      muzzleOrb.visible = false;
      g.add(coreBeam, topRail, bottomRail, muzzleRing, muzzleOrb);
      if (includeSight) {
        // Raised rail riser so the cybernetic optic clears expanding rails & muzzle ring
        g.add(box(0.032, 0.024, 0.085, darkMetalMat, 0, 0.072, -0.1));
        holoSight = buildEotechHoloSight(0.116, -0.1, 'rail');
        g.add(holoSight);
      }
      railParts = { topRail, bottomRail, coreBeam, coils, muzzleRing, muzzleOrb };
      adsOffset.set(0, -0.116, -0.23);
      muzzleZ = -0.84;
      break;
    }
  }

  const dispose = (): void => {
    g.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry && !SHARED_GEOS.has(mesh.geometry)) {
          mesh.geometry.dispose();
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && !SHARED_STATIC_MATS.has(m)) {
            m.dispose();
          }
        }
      }
    });
    camo.disposeMatsAndTex();
  };

  return {
    root: g,
    muzzlePoint: new THREE.Vector3(0, 0.015, muzzleZ),
    adsOffset,
    holoSight,
    warheadMesh,
    railParts,
    updateCamo: camo.updateCamo,
    dispose,
  };
}

export function buildZombieMesh(typeKey: ZombieTypeKey): ZombieRig {
  const cfg = ZOMBIE_TYPES[typeKey];
  const group = new THREE.Group();
  const glowSacs: THREE.Object3D[] = [];

  // Only skinMat and shirtMat are per-zombie (so individual hit flashes do not tint neighbors)
  const skinMat = new THREE.MeshStandardMaterial({ map: getZombieSkinTexture(cfg.skinColor), roughness: 0.62, metalness: 0.08 });
  const shirtMat = new THREE.MeshStandardMaterial({ map: getZombieClothTexture(cfg.shirtColor), roughness: 0.86, metalness: 0.06 });
  const pantsMat = getSharedMat('z:pants', () => new THREE.MeshStandardMaterial({ map: getZombieClothTexture(0x182232), roughness: 0.88 }));
  const eyeMat = getSharedMat(`z:eye:${cfg.eyeColor}`, () => new THREE.MeshBasicMaterial({ color: cfg.eyeColor }));
  const darkMetal = getSharedMat('z:darkMetal', () => new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.84, roughness: 0.26 }));
  const rustMetal = getSharedMat('z:rustMetal', () => new THREE.MeshStandardMaterial({ color: 0x451a03, metalness: 0.68, roughness: 0.52 }));
  const rottenMat = getSharedMat('z:rotten', () => new THREE.MeshStandardMaterial({ color: 0x4c0519, roughness: 0.45 }));
  const hitMaterials = [skinMat, shirtMat];

  // Anatomical class proportions
  let torsoW = 0.54, torsoH = 0.72, torsoD = 0.32, torsoTilt = 0.1;
  let headScale = 1.0, armLen = 0.68, armThick = 0.11, armX = 0.39;
  let legLen = 0.74, legThick = 0.13, legX = 0.16;

  if (typeKey === 'sprinter') {
    torsoW = 0.44; torsoH = 0.7; torsoD = 0.25; torsoTilt = 0.36;
    headScale = 0.94; armLen = 0.82; armThick = 0.09; armX = 0.32; legLen = 0.8; legThick = 0.11; legX = 0.14;
  } else if (typeKey === 'spitter') {
    torsoW = 0.74; torsoH = 0.78; torsoD = 0.54; torsoTilt = -0.08;
    headScale = 1.08; armLen = 0.64; armThick = 0.105; armX = 0.46; legLen = 0.68; legThick = 0.145; legX = 0.2;
  } else if (typeKey === 'healer') {
    torsoW = 0.58; torsoH = 0.76; torsoD = 0.36; torsoTilt = 0.05;
    headScale = 1.12; armThick = 0.125; armX = 0.42;
  } else if (typeKey === 'leaper') {
    torsoW = 0.48; torsoH = 0.66; torsoD = 0.38; torsoTilt = 0.46;
    headScale = 0.96; armLen = 0.88; armThick = 0.098; armX = 0.36; legLen = 0.76; legThick = 0.12; legX = 0.18;
  } else if (typeKey === 'tank') {
    torsoW = 0.94; torsoH = 0.88; torsoD = 0.6; torsoTilt = 0.16;
    headScale = 0.98; armLen = 0.86; armThick = 0.21; armX = 0.65; legThick = 0.195; legX = 0.25;
  } else if (cfg.isBoss) {
    torsoW = 0.9; torsoH = 0.94; torsoD = 0.56; torsoTilt = 0.12;
    headScale = 1.16; armLen = 0.88; armThick = 0.19; armX = 0.62; legLen = 0.78; legThick = 0.185; legX = 0.24;
  }

  // 1. Sculpted Torso, Pectorals, Spine & Belt
  const torso = new THREE.Mesh(geoCyl(torsoW * 0.54, torsoW * 0.42, torsoH * 0.62, 10), shirtMat);
  torso.scale.set(1, 1, torsoD / (torsoW * 0.95));
  torso.position.y = 1.18;
  torso.rotation.x = torsoTilt;
  torso.castShadow = true;
  group.add(torso);

  [-1, 1].forEach((side) => {
    const pec = new THREE.Mesh(geoSphere(torsoW * 0.26, 8, 6), shirtMat);
    pec.scale.set(1.15, 0.78, 0.65);
    pec.position.set(side * torsoW * 0.21, torsoH * 0.12, torsoW * 0.32);
    torso.add(pec);
  });

  const abdomen = new THREE.Mesh(geoCyl(torsoW * 0.41, torsoW * 0.36, torsoH * 0.46, 10), rottenMat);
  abdomen.position.set(0, -torsoH * 0.38, 0);
  const pelvis = new THREE.Mesh(geoCyl(torsoW * 0.4, torsoW * 0.44, 0.22, 10), pantsMat);
  pelvis.position.set(0, -torsoH * 0.54, 0);
  const belt = new THREE.Mesh(geoCyl(torsoW * 0.43, torsoW * 0.43, 0.09, 10), darkLeatherMat);
  belt.position.set(0, -torsoH * 0.48, 0);
  torso.add(abdomen, pelvis, belt);

  for (let s = 0; s < 5; s++) {
    const vert = new THREE.Mesh(geoCone(0.04, 0.1, 5), boneMat);
    vert.rotation.x = -Math.PI / 2 - 0.2;
    vert.position.set(0, torsoH * 0.24 - s * 0.12, -torsoW * 0.46);
    torso.add(vert);
  }

  // 2. Sculpted Skull, Brow, Sunken Orbits, Hinged Jaw & Fangs
  const neck = new THREE.Mesh(geoCyl(0.105, 0.135, 0.2, 8), skinMat);
  neck.position.set(0, torsoH * 0.38, 0.04);
  torso.add(neck);

  const head = new THREE.Mesh(geoSphere(0.205 * headScale, 12, 10), skinMat);
  head.scale.set(0.92, 1.05, 1.08);
  head.position.set(0, typeKey === 'leaper' ? 1.7 : typeKey === 'tank' ? 1.76 : 1.82, typeKey === 'leaper' ? 0.22 : typeKey === 'sprinter' ? 0.14 : 0.05);
  head.userData.isHead = true;
  group.add(head);

  const brow = box(0.32 * headScale, 0.06 * headScale, 0.12 * headScale, skinMat, 0, 0.075 * headScale, 0.155 * headScale);
  brow.rotation.x = 0.24;
  head.add(brow);

  const socketMat = getSharedMat('z:socket', () => new THREE.MeshBasicMaterial({ color: 0x050204 }));
  [-0.078, 0.078].forEach((ex) => {
    const sock = new THREE.Mesh(geoSphere(0.05 * headScale, 8, 8), socketMat);
    sock.position.set(ex * headScale, 0.025 * headScale, 0.155 * headScale);
    const pupil = new THREE.Mesh(geoSphere(0.032 * headScale, 8, 8), eyeMat);
    pupil.position.set(ex * headScale, 0.025 * headScale, 0.185 * headScale);
    head.add(sock, pupil);
  });

  const eyeBloomTex = cfg.isBoss ? BLOOM_TEXTURES.purple : typeKey === 'healer' || typeKey === 'spitter' ? BLOOM_TEXTURES.green : typeKey === 'leaper' ? BLOOM_TEXTURES.cyan : BLOOM_TEXTURES.red;
  const eyeGlow = createBloomHalo(eyeBloomTex, cfg.isBoss ? 0.52 : 0.26, 0.48);
  eyeGlow.position.set(0, head.position.y + 0.02, head.position.z + 0.22 * headScale);
  group.add(eyeGlow);

  const spitterJawMat = getSharedMat('z:spitJaw', () => new THREE.MeshBasicMaterial({ color: 0x84cc16 }));
  const jaw = box(0.22 * headScale, 0.095 * headScale, 0.24 * headScale, typeKey === 'spitter' ? spitterJawMat : skinMat, 0, -0.165 * headScale, 0.03 * headScale);
  jaw.rotation.x = 0.26;
  const tongue = box(0.075 * headScale, 0.028 * headScale, 0.16 * headScale, wetGoreMat, 0, 0.045 * headScale, 0.08 * headScale);
  jaw.add(tongue);
  for (let t = -2; t <= 2; t++) {
    const fTop = new THREE.Mesh(geoCone(0.015 * headScale, 0.048 * headScale, 5), boneMat);
    fTop.rotation.x = Math.PI;
    fTop.position.set(t * 0.036 * headScale, -0.13 * headScale, 0.16 * headScale);
    head.add(fTop);
    const fBot = new THREE.Mesh(geoCone(0.014 * headScale, 0.044 * headScale, 5), boneMat);
    fBot.position.set(t * 0.034 * headScale, 0.06 * headScale, 0.11 * headScale);
    jaw.add(fBot);
  }
  head.add(jaw);

  // 3. Muscular Arms with Clawed Hands
  const buildArm = (isLeft: boolean) => {
    const side = isLeft ? -1 : 1;
    const arm = new THREE.Mesh(geoCyl(armThick * 0.98, armThick * 0.78, armLen * 0.52, 8), shirtMat);
    arm.position.set(side * armX, 1.25, 0.22);
    arm.rotation.x = -Math.PI / 2.25;
    const shoulder = new THREE.Mesh(geoSphere(armThick * 1.2, 8, 6), shirtMat);
    shoulder.position.y = armLen * 0.24;
    const forearm = new THREE.Mesh(geoCyl(armThick * 0.82, armThick * 0.62, armLen * 0.52, 8), skinMat);
    forearm.position.set(0, -armLen * 0.48, 0.03);
    forearm.rotation.x = 0.18;
    const palm = box(armThick * 1.15, 0.11, armThick * 1.25, skinMat, 0, -armLen * 0.28, 0.01);
    [-0.038, 0, 0.038].forEach((fx) => {
      const claw = new THREE.Mesh(geoCone(0.014, 0.095, 5), boneMat);
      claw.position.set(fx, -0.09, 0.025);
      claw.rotation.x = 0.45;
      palm.add(claw);
    });
    forearm.add(palm);
    arm.add(shoulder, forearm);
    return arm;
  };
  const leftArm = buildArm(true);
  const rightArm = buildArm(false);
  group.add(leftArm, rightArm);

  // 4. Articulated Legs, Knee Pads & Combat Boots
  const buildLeg = (isLeft: boolean) => {
    const side = isLeft ? -1 : 1;
    const leg = new THREE.Mesh(geoCyl(legThick * 1.08, legThick * 0.84, legLen * 0.54, 8), pantsMat);
    leg.position.set(side * legX, 0.42, 0);
    const knee = new THREE.Mesh(geoSphere(legThick * 0.88, 8, 6), isLeft ? skinMat : darkLeatherMat);
    knee.position.set(0, -legLen * 0.14, 0.03);
    const calf = new THREE.Mesh(geoCyl(legThick * 0.84, legThick * 0.64, legLen * 0.48, 8), pantsMat);
    calf.position.set(0, -legLen * 0.3, -0.01);
    const boot = box(legThick * 1.42, 0.15, legThick * 2.15, darkLeatherMat, 0, -legLen * 0.49, 0.05);
    leg.add(knee, calf, boot);
    return leg;
  };
  const leftLeg = buildLeg(true);
  const rightLeg = buildLeg(false);
  group.add(leftLeg, rightLeg);

  // 5. Class-Specific Armor, Gore & Mutations
  if (typeKey === 'shambler') {
    const helmet = new THREE.Mesh(geoSphere(0.22 * headScale, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), darkMetal);
    helmet.position.set(0, 0.05, -0.01);
    helmet.rotation.z = 0.14;
    helmet.add(box(0.06, 0.06, 0.05, rustMetal, 0, 0.12, 0.19));
    head.add(helmet);
    torso.add(box(0.28, 0.3, 0.06, wetGoreMat, 0.02, 0.02, torsoW * 0.42));
    const heartMat = getSharedMat('z:heart', () => new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
    const heart = new THREE.Mesh(geoSphere(0.065, 8, 8), heartMat);
    heart.position.set(0.05, 0.04, torsoW * 0.44);
    torso.add(heart);
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(geoTorus(0.13, 0.016, 6, 10, Math.PI * 0.75), boneMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(0.02, 0.11 - r * 0.08, torsoW * 0.38);
      torso.add(rib);
    }
    const rebar = new THREE.Mesh(geoCyl(0.02, 0.02, 0.78, 6), rustMetal);
    rebar.rotation.set(0.85, 0.25, -0.35);
    rebar.position.set(-0.08, 0.08, 0.06);
    torso.add(rebar);
  } else if (typeKey === 'sprinter') {
    const spikeMat = getSharedMat('z:spike', () => new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    for (let c = 0; c < 5; c++) {
      const sp = new THREE.Mesh(geoCone(0.048, 0.26 - c * 0.02, 5), spikeMat);
      sp.position.set(0, 0.24 - c * 0.1, -0.1 - c * 0.03);
      sp.rotation.x = -0.68;
      (c < 2 ? head : torso).add(sp);
    }
    [leftArm, rightArm].forEach((arm) => {
      const scythe = new THREE.Mesh(geoCone(0.045, 0.52, 6), boneMat);
      scythe.position.set(0, -armLen * 0.56, 0.13);
      scythe.rotation.x = Math.PI * 0.58;
      arm.add(scythe);
    });
  } else if (typeKey === 'spitter') {
    const sacMat = spitterJawMat;
    [
      [0, -0.04, 0.26, 0.25],
      [-0.32, 0.16, 0.12, 0.18],
      [0.32, 0.16, 0.12, 0.18],
      [0, 0.08, -0.26, 0.22],
    ].forEach(([sx, sy, sz, sr], idx) => {
      const sac = new THREE.Mesh(geoSphere(sr, 10, 8), sacMat);
      sac.position.set(sx, sy, sz);
      if (idx < 2) sac.add(createBloomHalo(BLOOM_TEXTURES.green, sr * 2.5));
      torso.add(sac);
      glowSacs.push(sac);
    });
    const gullet = new THREE.Mesh(geoSphere(0.17, 10, 8), sacMat);
    gullet.position.set(0, -0.2, 0.12);
    head.add(gullet);
    glowSacs.push(gullet);
  } else if (typeKey === 'healer') {
    const visorMat = getSharedMat('z:healerVisor', () =>
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.8, transparent: true, opacity: 0.72 })
    );
    const visor = new THREE.Mesh(geoSphere(0.22 * headScale, 12, 10), visorMat);
    visor.position.set(0, 0.02, 0.03);
    head.add(visor);
    const tankMat = medicCrossMat;
    [-0.16, 0.16].forEach((tx) => {
      const tank = new THREE.Mesh(geoCyl(0.105, 0.105, 0.56, 10), tankMat);
      tank.position.set(tx, 0.05, -torsoW * 0.52);
      tank.add(createBloomHalo(BLOOM_TEXTURES.green, 0.65));
      torso.add(tank);
      glowSacs.push(tank);
    });
    torso.add(box(0.09, 0.28, 0.04, medicCrossMat, 0, 0.04, torsoW * 0.48));
    torso.add(box(0.28, 0.09, 0.04, medicCrossMat, 0, 0.04, torsoW * 0.48));
    const overCross = new THREE.Group();
    overCross.add(box(0.09, 0.28, 0.09, medicCrossMat), box(0.28, 0.09, 0.09, medicCrossMat));
    overCross.position.set(0, 2.55, 0);
    group.add(overCross);
    glowSacs.push(overCross);
    const auraMat = getSharedMat('z:healerAura', () =>
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
    );
    const aura = new THREE.Mesh(geoRing(1.15, 1.38, 24), auraMat);
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.06;
    group.add(aura);
  } else if (typeKey === 'leaper') {
    const cyanFin = getSharedMat('z:cyanFin', () => new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(geoCone(0.065, 0.38 - f * 0.05, 5), cyanFin);
      fin.position.set(0, 0.26 - f * 0.15, -torsoW * 0.52);
      fin.rotation.x = -0.85;
      torso.add(fin);
    }
    [leftArm, rightArm].forEach((arm) => {
      const mantis = box(0.038, 0.58, 0.16, cyanFin, 0, -armLen * 0.55, 0.13);
      mantis.rotation.x = 0.55;
      arm.add(mantis);
    });
  } else if (typeKey === 'tank') {
    const ironMat = getSharedMat('z:iron', () => new THREE.MeshStandardMaterial({ color: 0x1e1b4b, metalness: 0.85, roughness: 0.25 }));
    const purpleGlow = getSharedMat('z:purpleGlow', () => new THREE.MeshBasicMaterial({ color: 0xd946ef }));
    torso.add(new THREE.Mesh(geoCyl(torsoW * 0.58, torsoW * 0.5, 0.54, 10), ironMat));
    head.add(box(0.42, 0.18, 0.42, ironMat, 0, -0.11, 0.05));
    const core = cyl(0.16, 0.16, 0.08, 12, purpleGlow, 0, 0.1, torsoW * 0.54);
    core.add(createBloomHalo(BLOOM_TEXTURES.purple, 0.95));
    torso.add(core);
    [-1, 1].forEach((side) => {
      const p = new THREE.Mesh(geoSphere(0.3, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), ironMat);
      p.position.set(side * torsoW * 0.58, 0.26, 0);
      p.rotation.z = -side * 0.35;
      for (let s = -1; s <= 1; s++) {
        const sp = new THREE.Mesh(geoCone(0.065, 0.34, 6), boneMat);
        sp.position.set(0, 0.28, s * 0.12);
        p.add(sp);
      }
      torso.add(p);
    });
    [leftArm, rightArm].forEach((arm) => {
      const gnt = box(0.38, 0.42, 0.38, ironMat, 0, -armLen * 0.52, 0.02);
      gnt.add(box(0.42, 0.12, 0.12, purpleGlow, 0, -0.14, 0.16));
      arm.add(gnt);
    });
  } else if (cfg.isBoss) {
    const bossGlow = eyeMat;
    const bossArmor = getSharedMat('z:bossArmor', () => new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.88, roughness: 0.22 }));
    torso.add(new THREE.Mesh(geoCyl(torsoW * 0.6, torsoW * 0.5, 0.58, 12), bossArmor));
    const core = new THREE.Mesh(geoOcta(0.26, 1), bossGlow);
    core.position.set(0, 1.24, torsoD * 0.68);
    core.add(createBloomHalo(cfg.bossStyle === 'overlord' ? BLOOM_TEXTURES.red : cfg.bossStyle === 'necromancer' ? BLOOM_TEXTURES.green : BLOOM_TEXTURES.cyan, 1.85));
    const auraLight = new THREE.PointLight(cfg.eyeColor, 2.0, 16);
    auraLight.position.set(0, 1.5, 0.4);
    group.add(core, auraLight);
    glowSacs.push(core);

    if (cfg.bossStyle === 'overlord') {
      [-1, 1].forEach((side) => {
        const horn = new THREE.Mesh(geoCyl(0.065, 0.095, 0.28, 8), boneMat);
        horn.position.set(side * 0.18, 0.2, 0.02);
        horn.rotation.z = -side * 0.55;
        const tip = new THREE.Mesh(geoCone(0.065, 0.38, 8), bossGlow);
        tip.position.set(0, 0.28, 0.06);
        tip.rotation.x = 0.45;
        horn.add(tip);
        head.add(horn);
        const vent = new THREE.Mesh(geoCyl(0.16, 0.22, 0.34, 10), bossArmor);
        vent.position.set(side * 0.54, 0.3, -0.05);
        const cap = new THREE.Mesh(geoSphere(0.14, 8, 8), bossGlow);
        cap.position.y = 0.16;
        vent.add(cap);
        torso.add(vent);
      });
    } else if (cfg.bossStyle === 'necromancer') {
      const crown = new THREE.Mesh(geoCyl(0.24, 0.2, 0.22, 8), bossArmor);
      crown.position.set(0, 0.24, 0);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const spire = new THREE.Mesh(geoCone(0.035, 0.24, 5), bossGlow);
        spire.position.set(Math.cos(a) * 0.2, 0.18, Math.sin(a) * 0.2);
        crown.add(spire);
      }
      head.add(crown);
      for (let o = 0; o < 3; o++) {
        const orb = new THREE.Mesh(geoOcta(0.16, 1), bossGlow);
        const a = (o / 3) * Math.PI * 2;
        orb.position.set(Math.cos(a) * 0.88, 1.88, Math.sin(a) * 0.88);
        orb.add(createBloomHalo(BLOOM_TEXTURES.green, 0.8));
        group.add(orb);
        glowSacs.push(orb);
      }
    } else {
      head.add(box(0.42, 0.1, 0.14, bossGlow, 0, 0.04, 0.18));
      [-1, 1].forEach((side) => {
        const cannon = cyl(0.12, 0.14, 0.65, 10, bossArmor, side * 0.56, 0.34, 0.12);
        cannon.add(box(0.08, 0.08, 0.66, bossGlow));
        torso.add(cannon);
      });
      [leftArm, rightArm].forEach((arm) => {
        arm.add(box(0.08, 0.72, 0.2, bossGlow, 0, -armLen * 0.6, 0.12));
      });
    }
  }

  // World-space HP Bar
  const barW = cfg.isBoss ? 1.3 : 0.88;
  const hpBgMat = getSharedMat('z:hpBg', () => new THREE.MeshBasicMaterial({ color: 0x020617, side: THREE.DoubleSide }));
  const hpFillMat = getSharedMat(
    cfg.isBoss ? 'z:hpFillBoss' : 'z:hpFillNorm',
    () => new THREE.MeshBasicMaterial({ color: cfg.isBoss ? 0xf43f5e : 0x22c55e, side: THREE.DoubleSide })
  );
  const hpBarBg = new THREE.Mesh(geoPlane(barW, 0.11), hpBgMat);
  hpBarBg.position.set(0, 2.38, 0);
  const hpBarFill = new THREE.Mesh(geoPlane(barW - 0.04, 0.07), hpFillMat);
  hpBarFill.position.set(0, 0, 0.01);
  hpBarBg.add(hpBarFill);
  group.add(hpBarBg);

  group.scale.setScalar(cfg.scale);
  return { group, headMesh: head, leftArm, rightArm, leftLeg, rightLeg, hpBarBg, hpBarFill, hitMaterials, glowSacs };
}

export function createPickupModel(type: 'medkit' | 'rapid' | 'instakill' | 'double' | 'nuke' | 'ammo'): THREE.Group {
  const g = new THREE.Group();
  switch (type) {
    case 'medkit':
      g.add(box(0.62, 0.42, 0.44, getSharedMat('pk:med', () => new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }))));
      g.add(box(0.24, 0.09, 0.12, darkMetalMat, 0, 0.25, 0));
      g.add(box(0.3, 0.09, 0.46, laserRedMat), box(0.09, 0.3, 0.46, laserRedMat));
      g.add(createBloomHalo(BLOOM_TEXTURES.green, 1.35, 0.55));
      break;
    case 'rapid': {
      const boltMat = getSharedMat('pk:rapid', () => new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      const b1 = box(0.16, 0.4, 0.12, boltMat, -0.05, 0.12, 0);
      b1.rotation.z = -0.35;
      const b2 = box(0.16, 0.4, 0.12, boltMat, 0.06, -0.12, 0);
      b2.rotation.z = -0.35;
      g.add(b1, b2, createBloomHalo(BLOOM_TEXTURES.cyan, 1.5, 0.65));
      break;
    }
    case 'instakill':
      g.add(new THREE.Mesh(geoOcta(0.32, 0), getSharedMat('pk:insta', () => new THREE.MeshBasicMaterial({ color: 0xf43f5e }))));
      g.add(createBloomHalo(BLOOM_TEXTURES.red, 1.6, 0.7));
      break;
    case 'double': {
      const coin = cyl(0.36, 0.36, 0.09, 22, brassMat);
      const rim = new THREE.Mesh(geoTorus(0.36, 0.045, 8, 22), getSharedMat('pk:dbl', () => new THREE.MeshBasicMaterial({ color: 0xfef08a })));
      g.add(coin, rim, createBloomHalo(BLOOM_TEXTURES.amber, 1.5, 0.65));
      break;
    }
    case 'nuke': {
      const body = cyl(
        0.18,
        0.22,
        0.68,
        14,
        getSharedMat('pk:nuke', () => new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xa16207, emissiveIntensity: 0.45, metalness: 0.55 }))
      );
      body.rotation.set(0, 0, Math.PI / 4);
      const nose = new THREE.Mesh(geoCone(0.18, 0.24, 14), darkMetalMat);
      nose.position.set(-0.32, 0.32, 0);
      nose.rotation.z = Math.PI / 4;
      g.add(body, nose, createBloomHalo(BLOOM_TEXTURES.amber, 1.7, 0.65));
      break;
    }
    case 'ammo':
      g.add(box(0.76, 0.44, 0.48, oliveDrabMat));
      g.add(box(0.78, 0.09, 0.5, brassMat, 0, 0.18, 0));
      g.add(box(0.12, 0.46, 0.5, darkMetalMat, -0.22, 0, 0), box(0.12, 0.46, 0.5, darkMetalMat, 0.22, 0, 0));
      g.add(createBloomHalo(BLOOM_TEXTURES.amber, 1.5, 0.55));
      break;
  }
  return g;
}

export function createMineMesh(isGhost = false): THREE.Group {
  const g = new THREE.Group();
  const baseMat = isGhost
    ? new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.5 })
    : new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.13, 14), baseMat));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.16, 12), isGhost ? baseMat : darkMetalMat));
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), isGhost ? baseMat : laserRedMat);
  led.position.y = 0.11;
  g.add(led);
  return g;
}

export function createTurretMesh(isGhost = false): TurretRig {
  const group = new THREE.Group();
  const bodyMat = isGhost ? new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.5 }) : gunMetalMat;
  const darkM = isGhost ? bodyMat : darkMetalMat;
  const barrelM = isGhost ? bodyMat : steelBarrelMat;

  // Heavy 3-leg splayed tripod
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.92, 8), darkM);
    leg.position.set(Math.sin(a) * 0.28, 0.38, Math.cos(a) * 0.28);
    leg.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55);
    group.add(leg);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.24, 10), darkM);
  hub.position.y = 0.72;
  group.add(hub);

  const head = new THREE.Group();
  head.position.set(0, 0.94, 0);
  head.add(box(0.46, 0.32, 0.54, bodyMat));
  head.add(box(0.22, 0.26, 0.28, isGhost ? bodyMat : oliveDrabMat, -0.32, -0.02, 0.02)); // ammo box
  head.add(cyl(0.048, 0.048, 0.72, 10, barrelM, -0.095, 0.03, 0.52));
  head.add(cyl(0.048, 0.048, 0.72, 10, barrelM, 0.095, 0.03, 0.52));
  head.add(box(0.28, 0.16, 0.14, darkM, 0, 0.03, 0.74)); // barrel shroud
  const statusLed = box(0.14, 0.08, 0.08, isGhost ? bodyMat : cyanGlowMat, 0, 0.2, 0.08);
  head.add(statusLed);

  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  muzzleFlash.position.set(0, 0.03, 0.96);
  muzzleFlash.visible = false;
  head.add(muzzleFlash);
  group.add(head);

  return { group, head, muzzleFlash, statusLed };
}

export function createSquadMateMesh(): SquadMateRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  const matSuit = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.2 });
  const matCloth = new THREE.MeshStandardMaterial({ color: 0x263447, roughness: 0.82 });
  const matArmorPlate = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.65 });
  const matPlateDark = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.55 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.35 });
  const matBalaclava = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.85 });

  // Articulated tactical legs with knee pads, shin guards, holster & boots
  const buildLeg = (isRight: boolean) => {
    const leg = new THREE.Group();
    leg.position.set(isRight ? 0.145 : -0.145, 0.88, 0);
    leg.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), matCloth));
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.084, 0.38, 10), matCloth);
    thigh.position.y = -0.2;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.086, 10, 8), matSuit);
    knee.position.set(0, -0.41, 0.005);
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), matDark);
    kneePad.scale.set(1.05, 1.2, 0.55);
    kneePad.position.set(0, -0.41, 0.075);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.064, 0.34, 10), matSuit);
    shin.position.set(0, -0.6, -0.008);
    const boot = box(0.145, 0.095, 0.25, matDark, 0, -0.835, 0.045);
    leg.add(thigh, knee, kneePad, shin, boot);
    if (isRight) leg.add(box(0.055, 0.16, 0.11, matDark, 0.098, -0.19, 0.01));
    return leg;
  };
  const leftLeg = buildLeg(false);
  const rightLeg = buildLeg(true);
  bodyGroup.add(leftLeg, rightLeg);

  // Pelvis, belt, pouches, V-tapered torso & comms backpack
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.175, 0.2, 12), matSuit);
  pelvis.scale.set(1.15, 1, 0.8);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.075, 12), matDark);
  belt.scale.set(1.16, 1, 0.84);
  belt.position.y = 0.97;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.2, 0.52, 12), matSuit);
  torso.scale.set(1.14, 1, 0.78);
  torso.position.y = 1.26;
  bodyGroup.add(pelvis, belt, torso, box(0.07, 0.11, 0.11, matPlateDark, -0.23, 0.96, 0.03), box(0.07, 0.11, 0.11, matPlateDark, 0.23, 0.96, 0.03));

  // Comms Backpack + Antenna
  const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.165, 0.42, 10), matPlateDark);
  pack.scale.set(1.25, 1, 0.65);
  pack.position.set(0, 1.31, -0.225);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.011, 0.44, 6), matDark);
  antenna.position.set(-0.14, 1.66, -0.23);
  const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), tritiumGreenMat);
  antennaTip.position.set(-0.14, 1.88, -0.23);
  bodyGroup.add(pack, box(0.045, 0.18, 0.03, cyanGlowMat, 0, 1.31, -0.335), antenna, antennaTip);

  // Dynamic Heavy Armor Vest + Pauldrons (shown when armor > 0)
  const vestMesh = new THREE.Group();
  const chestRig = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.235, 0.36, 10), matPlateDark);
  chestRig.scale.set(1.16, 1, 0.84);
  chestRig.position.set(0, 1.33, 0.01);
  const frontPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.145, 0.28, 6), matArmorPlate);
  frontPlate.scale.set(1.1, 1, 0.42);
  frontPlate.position.set(0, 1.34, 0.195);
  vestMesh.add(chestRig, frontPlate, box(0.13, 0.042, 0.03, cyanGlowMat, 0, 1.4, 0.258));
  [-1, 1].forEach((side) => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.132, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), matArmorPlate);
    p.position.set(side * 0.345, 1.465, 0.01);
    p.rotation.z = -side * 0.44;
    vestMesh.add(p);
  });
  vestMesh.visible = false;
  bodyGroup.add(vestMesh);

  // Spec-Ops Head, Respirator Mask, Ops-Core Helmet, Curved Visor & Ear Cups
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.152, 12, 10), matBalaclava);
  head.position.set(0, 1.69, 0.01);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.184, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), matPlateDark);
  helmet.position.set(0, 1.71, 0);
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.166, 0.16, 0.082, 14, 1, false, -Math.PI * 0.34, Math.PI * 0.68), cyanGlowMat);
  visor.position.set(0, 1.7, 0.018);
  bodyGroup.add(head, helmet, visor, box(0.06, 0.045, 0.055, matDark, 0, 1.8, 0.165));
  [-1, 1].forEach((s) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.038, 10), matDark);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * 0.182, 1.69, -0.01);
    bodyGroup.add(cup);
  });

  // Two-handed tactical arms + wrist holo screen
  const buildArm = (isRight: boolean) => {
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(isRight ? 0.315 : -0.315, 1.43, 0.02);
    arm.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), matSuit));
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.064, 0.25, 8), matCloth);
    upper.position.y = -0.13;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.24, 8), matSuit);
    fore.position.set(0, -0.38, 0.015);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 8), matDark);
    hand.position.set(0, -0.51, 0.03);
    arm.add(upper, fore, hand);
    if (!isRight) arm.add(box(0.045, 0.065, 0.018, cyanGlowMat, 0.045, -0.43, 0.035));
    return arm;
  };
  const leftArm = buildArm(false);
  leftArm.rotation.set(-1.26, 0.78, -0.08);
  const rightArm = buildArm(true);
  rightArm.rotation.set(-1.25, -0.16, 0);
  bodyGroup.add(leftArm, rightArm);

  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.24, 1.24, 0.42);
  weaponAnchor.rotation.y = Math.PI;
  weaponAnchor.scale.setScalar(1.18);
  bodyGroup.add(weaponAnchor);

  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  muzzleFlash.position.set(0.24, 1.26, 1.05);
  muzzleFlash.visible = false;
  bodyGroup.add(muzzleFlash);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.32, 7.5, 10),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.58 })
  );
  beacon.position.y = 3.75;
  beacon.visible = false;
  group.add(beacon);

  return { group, bodyGroup, leftArm, rightArm, leftLeg, rightLeg, vestMesh, weaponAnchor, muzzleFlash, beacon };
}

const swatPatchCache = new Map<string, THREE.CanvasTexture>();

function getSwatPatchTexture(primary: string, secondary: string, isAdmin = false): THREE.CanvasTexture {
  const key = `${primary}|${secondary}|${isAdmin ? 1 : 0}`;
  const cached = swatPatchCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (isAdmin) {
      const bg = ctx.createLinearGradient(0, 0, 256, 128);
      bg.addColorStop(0, '#140c03');
      bg.addColorStop(0.5, '#091526');
      bg.addColorStop(1, '#240b36');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 5;
      ctx.strokeRect(7, 7, 242, 114);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 14, 228, 100);

      ctx.fillStyle = '#fde047';
      ctx.font = '900 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(primary, 128, secondary ? 46 : 66);

      if (secondary) {
        ctx.fillStyle = '#67e8f9';
        ctx.font = '900 23px sans-serif';
        ctx.fillText(secondary, 128, 92);
      }
    } else {
      ctx.fillStyle = '#0b1322';
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, 240, 112);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(primary, 128, secondary ? 48 : 66);

      if (secondary) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 24px sans-serif';
        ctx.fillText(secondary, 128, 96);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  swatPatchCache.set(key, tex);
  return tex;
}

function renderNameSpriteTexture(
  callsign: string,
  badgeHex: number,
  isHost: boolean,
  downed: boolean,
  titleIds?: PlayerTitleId[]
): THREE.CanvasTexture {
  const titleDefs = sanitizePlayerTitles(titleIds)
    .map((id) => getPlayerTitleDef(id))
    .filter((d): d is NonNullable<typeof d> => d !== null);
  const canvas = document.createElement('canvas');
  canvas.width = titleDefs.length >= 2 ? 560 : titleDefs.length === 1 ? 420 : 320;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const primaryDef = titleDefs[0] ?? null;
    const hexStr = primaryDef ? primaryDef.accentHex : `#${badgeHex.toString(16).padStart(6, '0')}`;
    ctx.fillStyle = downed ? 'rgba(127, 29, 29, 0.88)' : 'rgba(2, 6, 23, 0.88)';
    ctx.strokeStyle = downed ? '#f43f5e' : hexStr;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(12, 10, w - 24, h - 20, 14);
    ctx.fill();
    ctx.stroke();

    if (titleDefs.length > 0) {
      const hostPrefix = isHost && !downed ? '★ ' : '';
      const segments: Array<{ text: string; color: string }> = [
        { text: `${hostPrefix}${callsign.slice(0, 14)}`, color: downed ? '#fecdd3' : '#f8fafc' },
      ];
      for (const td of titleDefs) {
        segments.push({ text: ' • ', color: downed ? '#fecdd3' : '#94a3b8' });
        segments.push({ text: td.name, color: downed ? '#fda4af' : td.accentHex });
      }
      if (downed) {
        segments.push({ text: ' [DOWN]', color: '#fda4af' });
      }

      const centerY = h / 2 + 1;
      const maxInnerW = w - 44;
      ctx.save();
      let fontSize = titleDefs.length >= 2 ? 20 : 22;
      ctx.font = `900 ${fontSize}px Orbitron, "Segoe UI", sans-serif`;
      let totalW = segments.reduce((sum, seg) => sum + ctx.measureText(seg.text).width, 0);
      while (totalW > maxInnerW && fontSize > 13) {
        fontSize -= 1;
        ctx.font = `900 ${fontSize}px Orbitron, "Segoe UI", sans-serif`;
        totalW = segments.reduce((sum, seg) => sum + ctx.measureText(seg.text).width, 0);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      let cursorX = Math.max(22, (w - totalW) * 0.5);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';

      for (const seg of segments) {
        ctx.strokeText(seg.text, cursorX, centerY);
        ctx.fillStyle = seg.color;
        ctx.fillText(seg.text, cursorX, centerY);
        cursorX += ctx.measureText(seg.text).width;
      }
      ctx.restore();
    } else {
      ctx.fillStyle = downed ? '#fecdd3' : '#f8fafc';
      ctx.font = '900 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = downed
        ? `${callsign} [DOWN]`
        : isHost
          ? `★ ${callsign} • SWAT`
          : `${callsign} • SWAT`;
      ctx.fillText(label.slice(0, 22), w / 2, 39);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function renderAdminNameplateFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  callsign: string,
  downed: boolean,
  elapsed: number
): void {
  ctx.clearRect(0, 0, w, h);

  const padX = 12;
  const padY = 10;
  const boxW = w - padX * 2;
  const boxH = h - padY * 2;
  const radius = 14;

  // Static dark tactical pill plate + static thin border (no animation on box/border)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(padX, padY, boxW, boxH, radius);
  ctx.fillStyle = downed ? 'rgba(127, 29, 29, 0.90)' : 'rgba(9, 13, 24, 0.90)';
  ctx.fill();
  ctx.strokeStyle = downed ? '#f43f5e' : '#fbbf24';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();

  // Single-line compact label: "[Callsign] • Admin" (only "Admin" animates)
  const prefixText = `${callsign.slice(0, 14)} • `;
  const adminText = ADMIN_DEV_TITLE;
  const suffixText = downed ? ' [DOWN]' : '';
  const centerY = h / 2 + 1;

  ctx.save();
  ctx.font = '900 22px Orbitron, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const prefixW = ctx.measureText(prefixText).width;
  const adminW = ctx.measureText(adminText).width;
  const suffixW = suffixText ? ctx.measureText(suffixText).width : 0;
  const totalW = prefixW + adminW + suffixW;
  let cursorX = (w - totalW) * 0.5;

  // Static callsign + dot prefix
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.strokeText(prefixText, cursorX, centerY);
  ctx.fillStyle = downed ? '#fecdd3' : '#f8fafc';
  ctx.fillText(prefixText, cursorX, centerY);
  cursorX += prefixW;

  // Animated prismatic shimmer ONLY on the word "Admin"
  const textShift = (elapsed * 0.85) % 1;
  const adminGrad = ctx.createLinearGradient(
    cursorX - adminW * 0.6 + adminW * 1.6 * textShift,
    centerY - 10,
    cursorX + adminW * 0.4 + adminW * 1.6 * textShift,
    centerY + 12
  );
  adminGrad.addColorStop(0, '#fde047');
  adminGrad.addColorStop(0.28, '#ffffff');
  adminGrad.addColorStop(0.52, '#38bdf8');
  adminGrad.addColorStop(0.76, '#e879f9');
  adminGrad.addColorStop(1, '#fde047');

  ctx.strokeText(adminText, cursorX, centerY);
  ctx.save();
  ctx.shadowColor = 'rgba(250, 204, 21, 0.72)';
  ctx.shadowBlur = 7 + 3 * Math.sin(elapsed * 4.2);
  ctx.fillStyle = adminGrad;
  ctx.fillText(adminText, cursorX, centerY);
  ctx.restore();
  cursorX += adminW;

  // Static downed suffix if applicable
  if (suffixText) {
    ctx.strokeText(suffixText, cursorX, centerY);
    ctx.fillStyle = '#fda4af';
    ctx.fillText(suffixText, cursorX, centerY);
  }
  ctx.restore();
}

function renderTesterNameplateFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  callsign: string,
  downed: boolean,
  elapsed: number
): void {
  ctx.clearRect(0, 0, w, h);

  const padX = 12;
  const padY = 10;
  const boxW = w - padX * 2;
  const boxH = h - padY * 2;
  const radius = 14;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(padX, padY, boxW, boxH, radius);
  ctx.fillStyle = downed ? 'rgba(127, 29, 29, 0.90)' : 'rgba(19, 10, 38, 0.92)';
  ctx.fill();
  ctx.strokeStyle = downed ? '#f43f5e' : '#c084fc';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();

  const prefixText = `${callsign.slice(0, 14)} • `;
  const titleText = TESTER_TITLE;
  const suffixText = downed ? ' [DOWN]' : '';
  const centerY = h / 2 + 1;

  ctx.save();
  ctx.font = '900 22px Orbitron, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const prefixW = ctx.measureText(prefixText).width;
  const titleW = ctx.measureText(titleText).width;
  const suffixW = suffixText ? ctx.measureText(suffixText).width : 0;
  const totalW = prefixW + titleW + suffixW;
  let cursorX = (w - totalW) * 0.5;

  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.strokeText(prefixText, cursorX, centerY);
  ctx.fillStyle = downed ? '#fecdd3' : '#f3e8ff';
  ctx.fillText(prefixText, cursorX, centerY);
  cursorX += prefixW;

  const textShift = (elapsed * 0.85) % 1;
  const testerGrad = ctx.createLinearGradient(
    cursorX - titleW * 0.6 + titleW * 1.6 * textShift,
    centerY - 10,
    cursorX + titleW * 0.4 + titleW * 1.6 * textShift,
    centerY + 12
  );
  testerGrad.addColorStop(0, '#c084fc');
  testerGrad.addColorStop(0.28, '#ffffff');
  testerGrad.addColorStop(0.52, '#e879f9');
  testerGrad.addColorStop(0.76, '#a855f7');
  testerGrad.addColorStop(1, '#c084fc');

  ctx.strokeText(titleText, cursorX, centerY);
  ctx.save();
  ctx.shadowColor = 'rgba(192, 132, 252, 0.8)';
  ctx.shadowBlur = 7 + 3 * Math.sin(elapsed * 4.2);
  ctx.fillStyle = testerGrad;
  ctx.fillText(titleText, cursorX, centerY);
  ctx.restore();
  cursorX += titleW;

  if (suffixText) {
    ctx.strokeText(suffixText, cursorX, centerY);
    ctx.fillStyle = '#fda4af';
    ctx.fillText(suffixText, cursorX, centerY);
  }
  ctx.restore();
}

export function updateSwatNameplate(
  rig: SwatPlayerRig,
  callsign: string,
  badgeHex: number,
  isHost: boolean,
  downed: boolean,
  titleIds?: PlayerTitleId[] | PlayerTitleId | null
): void {
  const isAdmin = isAdminDeveloper(callsign);
  const isTester = !isAdmin && isTesterPlayer(callsign);
  const cleanTitleIds = Array.isArray(titleIds)
    ? sanitizePlayerTitles(titleIds)
    : sanitizePlayerTitles(undefined, titleIds);
  const nextKey = `${callsign}|${badgeHex}|${isHost ? 1 : 0}|${downed ? 1 : 0}|${isAdmin ? 1 : 0}|${isTester ? 1 : 0}|${cleanTitleIds.join(',')}`;
  if (rig.lastTagKey === nextKey) return;
  rig.lastTagKey = nextKey;
  rig.isAdminDev = isAdmin;
  rig.isTester = isTester;
  rig.nameCallsign = callsign;
  rig.nameDowned = downed;

  const mat = rig.nameSprite.material as THREE.SpriteMaterial;
  if (isAdmin || isTester) {
    if (!rig.nameCanvas || !rig.nameCtx || !rig.nameTex) {
      if (mat.map) mat.map.dispose();
      const canvas = document.createElement('canvas');
      canvas.width = 384;
      canvas.height = 68;
      const ctx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      rig.nameCanvas = canvas;
      rig.nameCtx = ctx;
      rig.nameTex = tex;
      mat.map = tex;
    }
    if (rig.nameCtx && rig.nameCanvas && rig.nameTex) {
      if (isAdmin) {
        renderAdminNameplateFrame(rig.nameCtx, rig.nameCanvas.width, rig.nameCanvas.height, callsign, downed, 0);
      } else {
        renderTesterNameplateFrame(rig.nameCtx, rig.nameCanvas.width, rig.nameCanvas.height, callsign, downed, 0);
      }
      rig.nameTex.needsUpdate = true;
    }
    rig.nameSprite.scale.set(1.48, 0.27, 1);
    mat.needsUpdate = true;
  } else {
    rig.nameCanvas = null;
    rig.nameCtx = null;
    rig.nameTex = null;
    if (mat.map) mat.map.dispose();
    mat.map = renderNameSpriteTexture(callsign, badgeHex, isHost, downed, cleanTitleIds);
    const scaleX = cleanTitleIds.length >= 2 ? 2.15 : cleanTitleIds.length === 1 ? 1.76 : 1.55;
    const scaleY = cleanTitleIds.length >= 2 ? 0.31 : cleanTitleIds.length === 1 ? 0.33 : 0.37;
    rig.nameSprite.scale.set(scaleX, scaleY, 1);
    mat.needsUpdate = true;
  }
}

export function animateSwatNameplate(rig: SwatPlayerRig, elapsed: number, downed = false): void {
  if (rig.adminFx) {
    const fx = rig.adminFx;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.8);
    fx.reactorRing.rotation.z = elapsed * 2.4;
    fx.haloGroup.rotation.z = elapsed * 0.85;
    fx.haloGroup.position.y = 0.58 + Math.sin(elapsed * 2.2) * 0.018;
    fx.holoCrown.rotation.y = elapsed * 1.9;
    fx.holoCrown.position.y = 0.285 + Math.sin(elapsed * 3.2) * 0.018;
    fx.groundAura.visible = !downed;
    if (!downed) {
      fx.groundAura.rotation.y = elapsed * 0.9;
      const auraScale = 0.97 + pulse * 0.06;
      fx.groundAura.scale.set(auraScale, 1, auraScale);
    }
    fx.glowMat.emissiveIntensity = 1.4 + pulse * 1.1;
    fx.violetGlowMat.emissiveIntensity = 1.2 + (1 - pulse) * 0.95;
  }

  if ((!rig.isAdminDev && !rig.isTester) || !rig.nameSprite.visible || !rig.nameCtx || !rig.nameCanvas || !rig.nameTex) return;
  if (elapsed >= rig.lastNameAnimTime && elapsed - rig.lastNameAnimTime < 0.042) return;
  rig.lastNameAnimTime = elapsed;
  if (rig.isAdminDev) {
    renderAdminNameplateFrame(
      rig.nameCtx,
      rig.nameCanvas.width,
      rig.nameCanvas.height,
      rig.nameCallsign || 'Itztathim',
      rig.nameDowned,
      elapsed
    );
  } else {
    renderTesterNameplateFrame(
      rig.nameCtx,
      rig.nameCanvas.width,
      rig.nameCanvas.height,
      rig.nameCallsign || 'GUgugaga',
      rig.nameDowned,
      elapsed
    );
  }
  rig.nameTex.needsUpdate = true;
}

function createAdminCrownFinGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.06, 0.02);
  shape.lineTo(0.135, 0.13);
  shape.lineTo(0.085, 0.115);
  shape.lineTo(0.015, 0.06);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.007);
  return geo;
}

function createAdminSovereignMesh(callsign: string, badgeHex: number, showTag: boolean): SwatPlayerRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // Bespoke Obsidian-Titanium, 24K Sovereign Gold & Prismatic Cyber-Energy PBR Palette
  const matObsidianSuit = new THREE.MeshStandardMaterial({ color: 0x0a0f1c, roughness: 0.48, metalness: 0.52 });
  const matTitaniumPlate = new THREE.MeshPhysicalMaterial({
    color: 0x162033,
    roughness: 0.26,
    metalness: 0.84,
    clearcoat: 0.75,
    clearcoatRoughness: 0.16,
  });
  const matDarkCarbon = new THREE.MeshStandardMaterial({ color: 0x050811, roughness: 0.62, metalness: 0.42 });
  const matRoyalGold = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    roughness: 0.16,
    metalness: 0.94,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    iridescence: 0.45,
    iridescenceIOR: 1.4,
    emissive: 0x78350f,
    emissiveIntensity: 0.24,
  });
  const matCyanEnergy = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.3,
  });
  const matVioletEnergy = new THREE.MeshStandardMaterial({
    color: 0xe879f9,
    emissive: 0xa855f7,
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.3,
  });
  const matVisor = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.25,
    roughness: 0.08,
    metalness: 0.9,
    clearcoat: 1.0,
    iridescence: 0.8,
  });

  // 1. Articulated Sovereign Exo-Legs, Cyber-Greaves & Calf Stabilizer Thrusters
  const buildLeg = (isRight: boolean) => {
    const leg = new THREE.Group();
    const s = isRight ? 1 : -1;
    leg.position.set(s * 0.145, 0.88, 0);

    leg.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), matDarkCarbon));
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.09, 0.38, 12), matObsidianSuit);
    thigh.position.y = -0.2;
    const thighArmor = box(0.135, 0.28, 0.155, matTitaniumPlate, s * 0.015, -0.19, 0.01);
    const thighGoldTrim = box(0.025, 0.24, 0.05, matRoyalGold, s * 0.082, -0.19, 0.035);
    const thighEnergyStrip = box(0.014, 0.21, 0.024, matCyanEnergy, s * 0.088, -0.19, -0.015);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), matDarkCarbon);
    knee.position.set(0, -0.41, 0.008);
    const kneeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.054, 0.11, 6), matTitaniumPlate);
    kneeCap.scale.set(1.15, 1, 0.6);
    kneeCap.position.set(0, -0.405, 0.078);
    const kneeGoldTip = box(0.05, 0.035, 0.035, matRoyalGold, 0, -0.375, 0.1);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.072, 0.35, 12), matTitaniumPlate);
    shin.position.set(0, -0.6, -0.005);
    const shinFront = box(0.095, 0.28, 0.06, matObsidianSuit, 0, -0.6, 0.068);
    const shinGlow = box(0.022, 0.23, 0.02, matCyanEnergy, 0, -0.6, 0.095);
    // Rear calf stabilizer fin + plasma thruster
    const calfFin = box(0.036, 0.19, 0.09, matRoyalGold, 0, -0.56, -0.085);
    calfFin.rotation.x = 0.25;
    const calfVent = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.07, 8), matCyanEnergy);
    calfVent.rotation.x = Math.PI * 0.85;
    calfVent.position.set(0, -0.68, -0.105);

    const boot = box(0.158, 0.11, 0.275, matDarkCarbon, 0, -0.835, 0.048);
    const bootToeCap = box(0.142, 0.06, 0.09, matRoyalGold, 0, -0.852, 0.145);
    const bootSoleGlow = box(0.162, 0.018, 0.26, matCyanEnergy, 0, -0.885, 0.046);

    leg.add(
      thigh,
      thighArmor,
      thighGoldTrim,
      thighEnergyStrip,
      knee,
      kneeCap,
      kneeGoldTip,
      shin,
      shinFront,
      shinGlow,
      calfFin,
      calfVent,
      boot,
      bootToeCap,
      bootSoleGlow
    );

    if (isRight) {
      // Gold-trimmed cyber drop-leg holster
      leg.add(box(0.072, 0.18, 0.125, matDarkCarbon, 0.112, -0.18, 0.02));
      leg.add(box(0.078, 0.03, 0.132, matRoyalGold, 0.112, -0.11, 0.02));
    }
    return leg;
  };
  const leftLeg = buildLeg(false);
  const rightLeg = buildLeg(true);
  bodyGroup.add(leftLeg, rightLeg);

  // 2. Pelvis, Armored Hip Tassets & Sovereign Belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.185, 0.22, 12), matObsidianSuit);
  pelvis.scale.set(1.18, 1, 0.84);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.088, 12), matDarkCarbon);
  belt.scale.set(1.18, 1, 0.88);
  belt.position.y = 0.97;

  const buckleFrame = box(0.11, 0.08, 0.04, matRoyalGold, 0, 0.97, 0.198);
  const buckleCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), matCyanEnergy);
  buckleCore.position.set(0, 0.97, 0.218);

  bodyGroup.add(pelvis, belt, buckleFrame, buckleCore);
  [-1, 1].forEach((side) => {
    const tasset = box(0.055, 0.2, 0.19, matTitaniumPlate, side * 0.255, 0.88, 0.01);
    tasset.rotation.z = side * 0.16;
    const tassetGold = box(0.022, 0.18, 0.198, matRoyalGold, side * 0.275, 0.88, 0.01);
    tassetGold.rotation.z = side * 0.16;
    bodyGroup.add(tasset, tassetGold);
  });

  // 3. Upper Body Pivot (pitches with aim)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.02, 0);
  bodyGroup.add(upperBody);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.278, 0.21, 0.53, 12), matObsidianSuit);
  torso.scale.set(1.16, 1, 0.82);
  torso.position.y = 0.24;
  torso.castShadow = true;
  upperBody.add(torso);

  // Sculpted Titanium Cuirass Carrier + Gold Trim Rails
  const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.296, 0.246, 0.42, 8), matTitaniumPlate);
  cuirass.scale.set(1.18, 1, 0.88);
  cuirass.position.set(0, 0.275, 0.008);
  upperBody.add(cuirass);

  // Ribbed glowing energy vents on lower abdomen
  for (let r = 0; r < 3; r++) {
    upperBody.add(box(0.16 - r * 0.018, 0.018, 0.04, matCyanEnergy, 0, 0.16 - r * 0.042, 0.228));
  }

  // Front & Back Sovereign Crest Patches
  const frontPatchMat = new THREE.MeshStandardMaterial({
    map: getSwatPatchTexture('ADMIN', 'ITZTATHIM', true),
    roughness: 0.35,
    metalness: 0.45,
  });
  const frontPatch = box(0.21, 0.095, 0.022, frontPatchMat, 0, 0.43, 0.238);
  const backPatchMat = new THREE.MeshStandardMaterial({
    map: getSwatPatchTexture('ADMIN', 'ITZTATHIM', true),
    roughness: 0.35,
    metalness: 0.45,
  });
  const backPatch = box(0.28, 0.125, 0.024, backPatchMat, 0, 0.41, -0.23);
  upperBody.add(frontPatch, backPatch);

  // Animated Chest Arc Reactor Core
  const reactorGroup = new THREE.Group();
  reactorGroup.position.set(0, 0.305, 0.248);
  const reactorBezel = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 10, 24), matRoyalGold);
  const reactorRing = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.008, 8, 6), matCyanEnergy);
  const reactorCore = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), matCyanEnergy);
  reactorCore.scale.set(1, 1, 0.45);
  reactorGroup.add(reactorBezel, reactorRing, reactorCore);
  upperBody.add(reactorGroup);

  // Gold shoulder-to-chest collar chevrons
  [-1, 1].forEach((side) => {
    const chevron = box(0.055, 0.16, 0.04, matRoyalGold, side * 0.145, 0.41, 0.22);
    chevron.rotation.z = side * 0.32;
    upperBody.add(chevron);
  });

  // Cyber-Sovereign Plasma Thruster Pack (replaces boxy SWAT radio)
  const packBody = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.32, 8), matDarkCarbon);
  packBody.scale.set(1.25, 1, 0.65);
  packBody.position.set(0, 0.25, -0.24);
  const packSpine = box(0.055, 0.28, 0.05, matRoyalGold, 0, 0.26, -0.31);
  const packCore = box(0.03, 0.22, 0.035, matVioletEnergy, 0, 0.26, -0.33);
  upperBody.add(packBody, packSpine, packCore);

  // Twin Back Plasma Thruster Nozzles
  [-1, 1].forEach((side) => {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.09, 10), matTitaniumPlate);
    nozzle.rotation.x = 0.35;
    nozzle.position.set(side * 0.095, 0.14, -0.29);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 10), matCyanEnergy);
    plume.rotation.x = Math.PI + 0.35;
    plume.position.set(side * 0.095, 0.055, -0.325);
    upperBody.add(nozzle, plume);
  });

  // Orbital Sovereign Halo Ring behind shoulders
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 0.58, -0.25);
  haloGroup.rotation.x = 0.2;
  const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 8, 32), matRoyalGold);
  const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.008, 8, 28), matCyanEnergy);
  haloGroup.add(outerHalo, innerHalo);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), i % 2 === 0 ? matRoyalGold : matVioletEnergy);
    node.position.set(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0);
    haloGroup.add(node);
  }
  upperBody.add(haloGroup);

  // Heavy Armor Upgrade Layer (`vestMesh` shown when armor Tier 1-7 equipped)
  const vestMesh = new THREE.Group();
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.052, 8, 16), matRoyalGold);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.525, 0);
  vestMesh.add(collar);
  [-1, 1].forEach((side) => {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.158, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      matTitaniumPlate
    );
    pauldron.position.set(side * 0.36, 0.465, 0.01);
    pauldron.rotation.z = -side * 0.45;
    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.016, 8, 18), matRoyalGold);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.015;
    const vent = box(0.095, 0.028, 0.145, matCyanEnergy, side * 0.04, 0.065, 0);
    const fin = box(0.025, 0.11, 0.11, matRoyalGold, side * 0.09, 0.12, -0.02);
    fin.rotation.z = -side * 0.35;
    pauldron.add(goldRim, vent, fin);
    vestMesh.add(pauldron);
  });
  vestMesh.visible = false;
  upperBody.add(vestMesh);

  // 4. Sovereign Crowned Cyber-Helmet + Floating Holographic Crown
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.01);
  upperBody.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.156, 14, 12), matDarkCarbon);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.194, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    matTitaniumPlate
  );
  helmet.position.set(0, 0.022, -0.005);

  // Gold sagittal crest & brow diadem
  const crestRidge = box(0.036, 0.042, 0.28, matRoyalGold, 0, 0.19, -0.015);
  const browCrown = box(0.17, 0.032, 0.048, matRoyalGold, 0, 0.125, 0.165);
  const browGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), matCyanEnergy);
  browGem.position.set(0, 0.132, 0.19);

  // Luminous prismatic wrap-around visor + gold nose bridge + armored jaw mask
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.176, 0.17, 0.088, 18, 1, false, -Math.PI * 0.4, Math.PI * 0.8),
    matVisor
  );
  visor.position.set(0, 0.02, 0.02);
  const noseBridge = box(0.024, 0.095, 0.03, matRoyalGold, 0, 0.02, 0.186);
  const jawMask = new THREE.Mesh(
    new THREE.CylinderGeometry(0.158, 0.135, 0.095, 12, 1, false, -Math.PI * 0.35, Math.PI * 0.7),
    matDarkCarbon
  );
  jawMask.position.set(0, -0.068, 0.024);

  // Swept 24K Gold Valkyrie Crown Fins on sides of helmet
  const crownFinGeo = createAdminCrownFinGeometry();
  const finL = new THREE.Mesh(crownFinGeo, matRoyalGold);
  finL.position.set(-0.165, 0.05, 0.03);
  finL.rotation.set(0.2, -Math.PI * 0.56, 0.12);
  const finR = new THREE.Mesh(crownFinGeo, matRoyalGold);
  finR.scale.x = -1;
  finR.position.set(0.165, 0.05, 0.03);
  finR.rotation.set(0.2, Math.PI * 0.56, -0.12);

  // Ear pods with glowing cyan accents
  [-1, 1].forEach((s) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.044, 12), matTitaniumPlate);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * 0.188, 0, -0.01);
    const cupGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.048, 10), matCyanEnergy);
    cupGlow.rotation.z = Math.PI / 2;
    cupGlow.position.set(s * 0.188, 0, -0.01);
    headGroup.add(cup, cupGlow);
  });

  // Floating spinning Sovereign Holo-Crown above helmet
  const holoCrown = new THREE.Group();
  holoCrown.position.set(0, 0.285, 0);
  const crownBaseRing = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.011, 8, 24), matRoyalGold);
  crownBaseRing.rotation.x = Math.PI / 2;
  holoCrown.add(crownBaseRing);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.052, 4), i % 2 === 0 ? matRoyalGold : matCyanEnergy);
    spike.position.set(Math.cos(a) * 0.09, 0.028, Math.sin(a) * 0.09);
    holoCrown.add(spike);
  }
  const centerJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.025, 0), matVioletEnergy);
  centerJewel.position.y = 0.035;
  holoCrown.add(centerJewel);

  headGroup.add(head, helmet, crestRidge, browCrown, browGem, visor, noseBridge, jawMask, finL, finR, holoCrown);

  // 5. Gauntleted Exo-Arms with Gold Cuffs & Cyan Energy Strips
  const buildArm = (isRight: boolean) => {
    const s = isRight ? 1 : -1;
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(s * 0.325, 0.42, 0.02);
    arm.add(new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), matTitaniumPlate));
    arm.add(new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 8, 16), matRoyalGold));
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.068, 0.25, 10), matObsidianSuit);
    upper.position.y = -0.13;
    const sleeveGold = box(0.028, 0.09, 0.086, matRoyalGold, s * 0.072, -0.1, 0);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.24, 10), matTitaniumPlate);
    fore.position.set(0, -0.38, 0.015);
    const gauntletGlow = box(0.02, 0.17, 0.026, matCyanEnergy, s * 0.06, -0.38, 0.018);
    const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.063, 0.036, 10), matRoyalGold);
    wristCuff.position.set(0, -0.47, 0.022);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), matDarkCarbon);
    hand.position.set(0, -0.51, 0.03);
    arm.add(upper, sleeveGold, fore, gauntletGlow, wristCuff, hand);
    if (!isRight) {
      // Holographic Sovereign Command Wrist Display
      arm.add(box(0.048, 0.072, 0.018, matCyanEnergy, 0.05, -0.43, 0.038));
    }
    return arm;
  };
  const leftArm = buildArm(false);
  leftArm.rotation.set(-1.26, 0.78, -0.08);
  const rightArm = buildArm(true);
  rightArm.rotation.set(-1.25, -0.16, 0);
  upperBody.add(leftArm, rightArm);

  // 6. Live Held Weapon Anchor + Muzzle Flash
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.24, 0.23, 0.42);
  weaponAnchor.rotation.y = Math.PI;
  weaponAnchor.scale.setScalar(1.18);
  upperBody.add(weaponAnchor);

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  muzzleFlash.position.set(0.24, 0.25, 1.05);
  muzzleFlash.visible = false;
  upperBody.add(muzzleFlash);

  // 7. Sovereign Ground Aura Sigil Ring (subtle rotating emblem around feet)
  const groundAura = new THREE.Group();
  groundAura.position.y = 0.028;
  const auraInner = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.62, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraInner.rotation.x = -Math.PI / 2;
  const auraOuter = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.735, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraOuter.rotation.x = -Math.PI / 2;
  groundAura.add(auraInner, auraOuter);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const tick = new THREE.Mesh(
      new THREE.PlaneGeometry(0.07, 0.16),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    tick.rotation.x = -Math.PI / 2;
    tick.rotation.z = -a;
    tick.position.set(Math.sin(a) * 0.66, 0.002, Math.cos(a) * 0.66);
    groundAura.add(tick);
  }
  group.add(groundAura);

  // 8. Downed SOS Beacon & Overhead Callsign + HP Bar
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.34, 7.5, 10),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.58 })
  );
  beacon.position.y = 3.75;
  beacon.visible = false;
  group.add(beacon);

  const nameTex = renderNameSpriteTexture(callsign, badgeHex, false, false);
  const nameSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: nameTex, transparent: true, depthWrite: false })
  );
  nameSprite.scale.set(1.48, 0.27, 1);
  nameSprite.position.set(0, 2.38, 0);
  nameSprite.visible = showTag;
  group.add(nameSprite);

  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x020617, side: THREE.DoubleSide })
  );
  hpBarBg.position.set(0, 2.16, 0);
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.065),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 0, 0.01);
  hpBarBg.add(hpBarFill);
  hpBarBg.visible = showTag;
  group.add(hpBarBg);

  const rig: SwatPlayerRig = {
    group,
    bodyGroup,
    upperBody,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    vestMesh,
    weaponAnchor,
    muzzleFlash,
    beacon,
    nameSprite,
    hpBarBg,
    hpBarFill,
    lastTagKey: '',
    isAdminDev: true,
    isAdminModel: true,
    adminFx: {
      reactorRing,
      haloGroup,
      holoCrown,
      groundAura,
      glowMat: matCyanEnergy,
      violetGlowMat: matVioletEnergy,
    },
    nameCallsign: callsign,
    nameDowned: false,
    nameCanvas: null,
    nameCtx: null,
    nameTex: null,
    lastNameAnimTime: -1,
  };
  updateSwatNameplate(rig, callsign, badgeHex, false, false);
  return rig;
}

export function createSwatPlayerMesh(callsign: string, badgeHex: number, showTag = true): SwatPlayerRig {
  if (isAdminDeveloper(callsign)) {
    return createAdminSovereignMesh(callsign, badgeHex, showTag);
  }

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const matSwatNavy = new THREE.MeshStandardMaterial({ color: 0x0f1a2e, roughness: 0.72, metalness: 0.18 });
  const matSwatCloth = new THREE.MeshStandardMaterial({ color: 0x16243d, roughness: 0.84, metalness: 0.1 });
  const matPlateBlack = new THREE.MeshStandardMaterial({ color: 0x0b101b, roughness: 0.5, metalness: 0.52 });
  const matArmorSteel = new THREE.MeshStandardMaterial({ color: 0x243247, roughness: 0.36, metalness: 0.7 });
  const matSquadAccent = new THREE.MeshBasicMaterial({ color: badgeHex });
  const matGoldBadge = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.9 });
  const matBalaclava = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 });
  const matVisor = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.28,
    roughness: 0.1,
    metalness: 0.85,
    transparent: true,
    opacity: 0.56,
  });

  // 1. Tactical SWAT BDU Legs, Knee Pads, Drop-Leg Holster & Combat Boots
  const buildLeg = (isRight: boolean) => {
    const leg = new THREE.Group();
    leg.position.set(isRight ? 0.145 : -0.145, 0.88, 0);
    leg.add(new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), matSwatCloth));
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.088, 0.38, 10), matSwatCloth);
    thigh.position.y = -0.2;
    const cargoPocket = box(0.055, 0.16, 0.12, matSwatNavy, isRight ? 0.095 : -0.095, -0.2, 0.01);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), matSwatNavy);
    knee.position.set(0, -0.41, 0.006);
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), matPlateBlack);
    kneePad.scale.set(1.08, 1.24, 0.58);
    kneePad.position.set(0, -0.41, 0.078);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.34, 10), matSwatNavy);
    shin.position.set(0, -0.6, -0.008);
    const boot = box(0.15, 0.105, 0.26, matPlateBlack, 0, -0.835, 0.045);
    leg.add(thigh, cargoPocket, knee, kneePad, shin, boot);
    if (isRight) {
      // Tactical drop-leg pistol holster
      leg.add(box(0.065, 0.18, 0.12, matPlateBlack, 0.108, -0.18, 0.02));
      leg.add(box(0.072, 0.028, 0.19, matArmorSteel, 0.09, -0.12, 0.01));
    }
    return leg;
  };
  const leftLeg = buildLeg(false);
  const rightLeg = buildLeg(true);
  bodyGroup.add(leftLeg, rightLeg);

  // 2. Pelvis & SWAT Utility Belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.18, 0.21, 12), matSwatNavy);
  pelvis.scale.set(1.15, 1, 0.82);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.085, 12), matPlateBlack);
  belt.scale.set(1.16, 1, 0.85);
  belt.position.y = 0.97;
  bodyGroup.add(
    pelvis,
    belt,
    box(0.075, 0.12, 0.11, matArmorSteel, -0.235, 0.96, 0.03),
    box(0.075, 0.12, 0.11, matArmorSteel, 0.235, 0.96, 0.03),
    box(0.08, 0.07, 0.03, matGoldBadge, 0, 0.97, 0.19)
  );

  // 3. Upper Body Pivot (pitches with aim)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.02, 0);
  bodyGroup.add(upperBody);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.205, 0.52, 12), matSwatNavy);
  torso.scale.set(1.15, 1, 0.8);
  torso.position.y = 0.24;
  torso.castShadow = true;
  upperBody.add(torso);

  // Ballistic SWAT Plate Carrier Vest (always worn!)
  const carrier = new THREE.Mesh(new THREE.CylinderGeometry(0.288, 0.242, 0.42, 12), matPlateBlack);
  carrier.scale.set(1.17, 1, 0.86);
  carrier.position.set(0, 0.27, 0.005);
  upperBody.add(carrier);

  // Front SWAT / POLICE Chest Patch + Gold Police Shield + Mag Pouches
  const frontPatchMat = new THREE.MeshStandardMaterial({
    map: getSwatPatchTexture('SWAT', 'POLICE'),
    roughness: 0.55,
    metalness: 0.2,
  });
  const frontPatch = box(0.23, 0.115, 0.025, frontPatchMat, 0, 0.36, 0.23);
  const backPatchMat = new THREE.MeshStandardMaterial({
    map: getSwatPatchTexture('SWAT', 'POLICE'),
    roughness: 0.55,
    metalness: 0.2,
  });
  const backPatch = box(0.3, 0.145, 0.025, backPatchMat, 0, 0.38, -0.225);
  // 3 front rifle mag pouches on plate carrier belly
  for (let m = -1; m <= 1; m++) {
    upperBody.add(box(0.072, 0.14, 0.055, matArmorSteel, m * 0.085, 0.17, 0.225));
  }
  // Gold Police Badge on upper-left chest + squad radio shoulder mic
  upperBody.add(
    frontPatch,
    backPatch,
    new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.015, 6), matGoldBadge)
  );
  const chestBadge = upperBody.children[upperBody.children.length - 1];
  chestBadge.rotation.x = Math.PI / 2;
  chestBadge.position.set(-0.155, 0.41, 0.215);

  // Compact SWAT Tactical Radio Pack & Antenna on Lower Back (below SWAT POLICE patch)
  const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.2, 10), matArmorSteel);
  pack.scale.set(1.18, 1, 0.56);
  pack.position.set(0, 0.16, -0.235);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.011, 0.48, 6), matPlateBlack);
  antenna.position.set(-0.14, 0.46, -0.245);
  const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), matSquadAccent);
  antennaTip.position.set(-0.14, 0.7, -0.245);
  upperBody.add(pack, antenna, antennaTip);

  // Heavy Armor Upgrade Layer (Collar Guard & Juggernaut Pauldrons when armor Tier 1–4 equipped)
  const vestMesh = new THREE.Group();
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 8, 16), matArmorSteel);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.52, 0);
  vestMesh.add(collar);
  [-1, 1].forEach((side) => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), matArmorSteel);
    p.position.set(side * 0.355, 0.46, 0.01);
    p.rotation.z = -side * 0.45;
    p.add(box(0.09, 0.03, 0.14, matSquadAccent, side * 0.04, 0.06, 0));
    vestMesh.add(p);
  });
  vestMesh.visible = false;
  upperBody.add(vestMesh);

  // 4. SWAT Helmet, Riot Visor, Balaclava & Squad Strobe
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.01);
  upperBody.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.154, 12, 10), matBalaclava);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.188, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), matPlateBlack);
  helmet.position.set(0, 0.02, -0.005);
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.172, 0.166, 0.092, 16, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
    matVisor
  );
  visor.position.set(0, 0.015, 0.02);
  // SWAT helmet top strobe & NVG mount
  const nvgMount = box(0.065, 0.05, 0.06, matArmorSteel, 0, 0.12, 0.165);
  const topStrobe = box(0.045, 0.026, 0.065, matSquadAccent, 0, 0.21, -0.02);
  const helmFlash = cyl(0.022, 0.022, 0.08, 10, matArmorSteel, 0.175, 0.04, 0.05);
  const helmLens = new THREE.Mesh(new THREE.CircleGeometry(0.019, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  helmLens.position.set(0.175, 0.04, 0.092);
  headGroup.add(head, helmet, visor, nvgMount, topStrobe, helmFlash, helmLens);
  [-1, 1].forEach((s) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.04, 10), matArmorSteel);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * 0.185, 0, -0.01);
    headGroup.add(cup);
  });

  // 5. Two-Handed SWAT Arms with Squad Sleeve Patches
  const buildArm = (isRight: boolean) => {
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(isRight ? 0.325 : -0.325, 0.42, 0.02);
    arm.add(new THREE.Mesh(new THREE.SphereGeometry(0.094, 10, 8), matSwatNavy));
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.066, 0.25, 8), matSwatCloth);
    upper.position.y = -0.13;
    const sleeveStrip = box(0.025, 0.08, 0.08, matSquadAccent, isRight ? 0.068 : -0.068, -0.1, 0);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.054, 0.24, 8), matSwatNavy);
    fore.position.set(0, -0.38, 0.015);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), matPlateBlack);
    hand.position.set(0, -0.51, 0.03);
    arm.add(upper, sleeveStrip, fore, hand);
    return arm;
  };
  const leftArm = buildArm(false);
  leftArm.rotation.set(-1.26, 0.78, -0.08);
  const rightArm = buildArm(true);
  rightArm.rotation.set(-1.25, -0.16, 0);
  upperBody.add(leftArm, rightArm);

  // 6. Live Held Weapon Anchor + Muzzle Flash
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.24, 0.23, 0.42);
  weaponAnchor.rotation.y = Math.PI;
  weaponAnchor.scale.setScalar(1.18);
  upperBody.add(weaponAnchor);

  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  muzzleFlash.position.set(0.24, 0.25, 1.05);
  muzzleFlash.visible = false;
  upperBody.add(muzzleFlash);

  // 7. Downed SOS Beacon & Overhead Callsign + HP Bar (attached to upright outer group!)
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.34, 7.5, 10),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.58 })
  );
  beacon.position.y = 3.75;
  beacon.visible = false;
  group.add(beacon);

  const nameTex = renderNameSpriteTexture(callsign, badgeHex, false, false);
  const nameSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: nameTex, transparent: true, depthWrite: false })
  );
  nameSprite.scale.set(1.55, 0.37, 1);
  nameSprite.position.set(0, 2.28, 0);
  nameSprite.visible = showTag;
  group.add(nameSprite);

  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x020617, side: THREE.DoubleSide })
  );
  hpBarBg.position.set(0, 2.04, 0);
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.065),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 0, 0.01);
  hpBarBg.add(hpBarFill);
  hpBarBg.visible = showTag;
  group.add(hpBarBg);

  const rig: SwatPlayerRig = {
    group,
    bodyGroup,
    upperBody,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    vestMesh,
    weaponAnchor,
    muzzleFlash,
    beacon,
    nameSprite,
    hpBarBg,
    hpBarFill,
    lastTagKey: '',
    isAdminDev: false,
    isAdminModel: false,
    nameCallsign: callsign,
    nameDowned: false,
    nameCanvas: null,
    nameCtx: null,
    nameTex: null,
    lastNameAnimTime: -1,
  };
  updateSwatNameplate(rig, callsign, badgeHex, false, false);
  return rig;
}

