import * as THREE from 'three';
import {
  ADMIN_DEV_TITLE,
  CamoId,
  CAMOS,
  getPlayerTitleDef,
  isAdminDeveloper,
  isTesterPlayer,
  MapStage,
  PlayerTitleId,
  sanitizePlayerTitles,
  TESTER_TITLE,
  WeaponId,
  ZOMBIE_TYPES,
  ZombieTypeKey,
} from './config';
import {
  BLOOM_TEXTURES,
  createBloomHalo,
  getCamoTextures,
  getOperatorPixelMaskTexture,
  getSpecterHullTexture,
  getSpecterPixelMaskTexture,
  getTacticalWeaponHullTexture,
} from './textures';
import {
  MEME_WEAPONS_VFX,
  OPERATOR_VISUAL_SPECS,
  POOP_GUN_VFX,
  RAILGUN_SIM_VFX,
  SECTOR_SIM_THEMES,
  SPECTER_VISUAL_SPECS,
  WEAPON_THEME_PROFILES,
} from './tacticalTheme';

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

export interface HealingTurretRig {
  group: THREE.Group;
  head: THREE.Group;
  healingBubble: THREE.Mesh;
  bubbleRing: THREE.Mesh;
  statusLed: THREE.Mesh;
  crossMeshes: THREE.Mesh[];
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
  light?: THREE.PointLight;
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

// Tactical Crimson-Obsidian Simulation PBR gunsmith materials
const gunMetalMat = new THREE.MeshStandardMaterial({
  map: getTacticalWeaponHullTexture(0x160a0d, 0xe62e2e),
  color: 0xffffff,
  roughness: 0.54,
  metalness: 0.42,
  envMapIntensity: 0.34,
});
const darkMetalMat = new THREE.MeshStandardMaterial({
  color: 0x0d0507,
  roughness: 0.62,
  metalness: 0.38,
  envMapIntensity: 0.28,
});
const steelBarrelMat = new THREE.MeshStandardMaterial({
  color: 0x261418,
  roughness: 0.38,
  metalness: 0.62,
  envMapIntensity: 0.42,
});
const silverSlideMat = new THREE.MeshStandardMaterial({
  color: 0xc9b4b8,
  roughness: 0.28,
  metalness: 0.72,
  envMapIntensity: 0.65,
});
const gripMat = new THREE.MeshStandardMaterial({
  color: 0x090405,
  roughness: 0.88,
  metalness: 0.14,
  envMapIntensity: 0.22,
});
const oliveDrabMat = new THREE.MeshStandardMaterial({
  map: getTacticalWeaponHullTexture(0x1e0b0f, 0xff2438),
  color: 0xffffff,
  roughness: 0.58,
  metalness: 0.32,
  envMapIntensity: 0.3,
});
const tanPolymerMat = new THREE.MeshStandardMaterial({
  color: 0x2e1216,
  roughness: 0.66,
  metalness: 0.24,
  envMapIntensity: 0.28,
});
const woodStockMat = new THREE.MeshStandardMaterial({
  map: getTacticalWeaponHullTexture(0x18090c, 0xfdeaea),
  color: 0xffffff,
  roughness: 0.62,
  metalness: 0.24,
  envMapIntensity: 0.28,
});
const shellRedMat = new THREE.MeshStandardMaterial({
  color: 0xe62e2e,
  emissive: 0x5c0a0a,
  emissiveIntensity: 0.42,
  roughness: 0.35,
  metalness: 0.25,
});
const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.24, metalness: 0.92 });
const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
const tritiumGreenMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, toneMapped: false });
const laserRedMat = new THREE.MeshBasicMaterial({ color: 0xff2438, toneMapped: false });
const crimsonGlowMat = new THREE.MeshBasicMaterial({ color: 0xff2438, toneMapped: false });
const chalkGlowMat = new THREE.MeshBasicMaterial({ color: 0xfdeaea, toneMapped: false });
const goldGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, toneMapped: false });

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
  crimsonGlowMat,
  chalkGlowMat,
  goldGlowMat,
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
    const drawable = obj as THREE.Mesh | THREE.LineSegments;
    if ((drawable as THREE.Mesh).isMesh || (drawable as THREE.LineSegments).isLineSegments) {
      if (drawable.geometry && !SHARED_GEOS.has(drawable.geometry)) {
        drawable.geometry.dispose();
      }
      const mats = Array.isArray(drawable.material) ? drawable.material : [drawable.material];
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

function wireBox(
  w: number,
  h: number,
  d: number,
  hex: number,
  x = 0,
  y = 0,
  z = 0,
  opacity = 0.88
): THREE.LineSegments {
  const ls = new THREE.LineSegments(geoEdgesBox(w, h, d), getWireLineMat(hex, opacity));
  ls.position.set(x, y, z);
  return ls;
}

function wireCyl(
  rTop: number,
  rBot: number,
  len: number,
  seg: number,
  hex: number,
  x = 0,
  y = 0,
  z = 0,
  rotX = Math.PI / 2,
  opacity = 0.85
): THREE.LineSegments {
  const ls = new THREE.LineSegments(geoEdgesCyl(rTop, rBot, len, seg), getWireLineMat(hex, opacity));
  ls.position.set(x, y, z);
  ls.rotation.x = rotX;
  return ls;
}

function wireOcta(r: number, hex: number, x = 0, y = 0, z = 0, opacity = 0.9): THREE.LineSegments {
  const ls = new THREE.LineSegments(geoEdgesOcta(r, 0), getWireLineMat(hex, opacity));
  ls.position.set(x, y, z);
  return ls;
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

  const hoodMat = getSharedMat('sight:hood', () =>
    new THREE.MeshStandardMaterial({
      color: 0x130709,
      metalness: 0.82,
      roughness: 0.28,
    })
  );
  const retColor = style === 'rail' ? 0xff2438 : style === 'wide' ? 0xff4d2e : 0xff2438;
  const dotColor = style === 'rail' ? 0xfef08a : 0xfdeaea;
  const glassMat = getSharedMat(`sight:glass:${style}`, () =>
    new THREE.MeshBasicMaterial({
      color: retColor,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  // Base clamp seated on Picatinny rail + crisp crimson wireframe trim
  g.add(box(0.052, 0.014, 0.068, darkMetalMat, 0, -0.031, 0));
  g.add(wireBox(0.054, 0.016, 0.07, retColor, 0, -0.031, 0, 0.72));
  // Thin open viewing hood (wide clear window so sight picture is unobstructed)
  g.add(box(0.0045, 0.054, 0.036, hoodMat, -0.042, -0.001, 0));
  g.add(box(0.0045, 0.054, 0.036, hoodMat, 0.042, -0.001, 0));
  g.add(box(0.089, 0.0045, 0.036, hoodMat, 0, 0.026, 0));
  g.add(wireBox(0.091, 0.006, 0.038, retColor, 0, 0.026, 0, 0.85));
  // Subtle crimson anti-reflective glass lens
  const glass = new THREE.Mesh(geoPlane(0.078, 0.048), glassMat);
  glass.position.set(0, 0, 0.002);
  g.add(glass);

  const retMat = getSharedMat(`sight:ret:${retColor}`, () =>
    new THREE.MeshBasicMaterial({ color: retColor, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  const dotMat = getSharedMat(`sight:dot:${dotColor}`, () =>
    new THREE.MeshBasicMaterial({ color: dotColor, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );

  if (style === 'rail') {
    // Double-diamond tactical vector reticle + horizontal wings + gold-chalk center pip
    const diamond = new THREE.Mesh(geoRing(0.012, 0.0142, 4), retMat);
    diamond.position.z = 0.003;
    const innerDiamond = new THREE.Mesh(geoRing(0.0062, 0.0076, 4), dotMat);
    innerDiamond.position.z = 0.0032;
    const leftWing = new THREE.Mesh(geoPlane(0.009, 0.0015), retMat);
    leftWing.position.set(-0.019, 0, 0.003);
    const rightWing = new THREE.Mesh(geoPlane(0.009, 0.0015), retMat);
    rightWing.position.set(0.019, 0, 0.003);
    const dot = new THREE.Mesh(cacheGeo('circ:0.0019:12', () => new THREE.CircleGeometry(0.0019, 12)), dotMat);
    dot.position.z = 0.0036;
    g.add(diamond, innerDiamond, leftWing, rightWing, dot);
  } else {
    // Crisp Tactical Simulation ring + 4 cardinal ticks + chalk center aimpoint
    const rIn = style === 'wide' ? 0.0145 : 0.0095;
    const rOut = style === 'wide' ? 0.0162 : 0.011;
    const ring = new THREE.Mesh(geoRing(rIn, rOut, style === 'wide' ? 8 : 32), retMat);
    ring.position.z = 0.003;
    const tickLen = 0.0055;
    const tickThick = 0.0014;
    const tTop = new THREE.Mesh(geoPlane(tickThick, tickLen), retMat);
    tTop.position.set(0, rOut + tickLen * 0.45, 0.003);
    const tBot = new THREE.Mesh(geoPlane(tickThick, tickLen), retMat);
    tBot.position.set(0, -(rOut + tickLen * 0.45), 0.003);
    const tLeft = new THREE.Mesh(geoPlane(tickLen, tickThick), retMat);
    tLeft.position.set(-(rOut + tickLen * 0.45), 0, 0.003);
    const tRight = new THREE.Mesh(geoPlane(tickLen, tickThick), retMat);
    tRight.position.set(rOut + tickLen * 0.45, 0, 0.003);
    const dot = new THREE.Mesh(cacheGeo('circ:0.0017:14', () => new THREE.CircleGeometry(0.0017, 14)), dotMat);
    dot.position.z = 0.0035;
    g.add(ring, tTop, tBot, tLeft, tRight, dot);
  }
  return g;
}

function buildPrecisionScope(y = 0.098, z = -0.06): THREE.Group {
  const g = new THREE.Group();
  g.position.set(0, y, z);

  const scopeTubeMat = getSharedMat('scope:tube', () =>
    new THREE.MeshStandardMaterial({
      color: 0x130709,
      metalness: 0.84,
      roughness: 0.28,
      side: THREE.DoubleSide,
    })
  );
  const scopeRingMat = getSharedMat('scope:ring', () =>
    new THREE.MeshStandardMaterial({
      color: 0x2b1216,
      metalness: 0.88,
      roughness: 0.24,
      side: THREE.DoubleSide,
    })
  );

  // Wide hollow main scope tube (open-ended so camera looks right down the optic)
  const mainTube = new THREE.Mesh(
    cacheGeo('scope:main', () => new THREE.CylinderGeometry(0.036, 0.036, 0.24, 24, 1, true)),
    scopeTubeMat
  );
  mainTube.rotation.x = Math.PI / 2;
  g.add(mainTube);

  // Hollow flared front objective bell + glowing crimson accent ring
  const objBell = new THREE.Mesh(
    cacheGeo('scope:bell', () => new THREE.CylinderGeometry(0.044, 0.036, 0.08, 24, 1, true)),
    scopeRingMat
  );
  objBell.rotation.x = Math.PI / 2;
  objBell.position.z = -0.16;
  const bellTrim = new THREE.Mesh(geoTorus(0.0445, 0.0018, 6, 16), crimsonGlowMat);
  bellTrim.position.z = -0.198;
  g.add(objBell, bellTrim);

  // Hollow rear eyepiece collar + crimson ring
  const eyeRing = new THREE.Mesh(
    cacheGeo('scope:eye', () => new THREE.CylinderGeometry(0.04, 0.036, 0.045, 24, 1, true)),
    scopeTubeMat
  );
  eyeRing.rotation.x = Math.PI / 2;
  eyeRing.position.z = 0.14;
  const eyeTrim = new THREE.Mesh(geoTorus(0.0405, 0.0016, 6, 16), crimsonGlowMat);
  eyeTrim.position.z = 0.16;
  g.add(eyeRing, eyeTrim);

  // Scope mount clamps connecting tube to rail below + elevation/windage turrets
  g.add(box(0.024, 0.026, 0.026, darkMetalMat, 0, -0.046, -0.055));
  g.add(box(0.024, 0.026, 0.026, darkMetalMat, 0, -0.046, 0.055));
  g.add(cyl(0.008, 0.008, 0.016, 8, scopeRingMat, 0, 0.042, 0, 0));
  const windTurret = cyl(0.007, 0.007, 0.015, 8, scopeRingMat, 0.041, 0, 0, 0);
  windTurret.rotation.z = Math.PI / 2;
  g.add(windTurret);

  // Subtle crimson-tinted optical glass lens inside tube
  const lens = new THREE.Mesh(
    cacheGeo('scope:lens', () => new THREE.CircleGeometry(0.0355, 24)),
    getSharedMat('scope:lensMat', () =>
      new THREE.MeshBasicMaterial({ color: 0xe62e2e, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false })
    )
  );
  lens.position.z = -0.045;
  g.add(lens);

  // Illuminated 3D Crimson-Chalk Mil-Dot Crosshair Reticle inside the hollow scope at local (0, 0)
  const wireMat = getSharedMat('scope:wire', () =>
    new THREE.MeshBasicMaterial({ color: 0x0b0304, side: THREE.DoubleSide, depthWrite: false })
  );
  const glowMat = getSharedMat('scope:glow', () =>
    new THREE.MeshBasicMaterial({ color: 0xff2438, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  const pipMat = getSharedMat('scope:pip', () =>
    new THREE.MeshBasicMaterial({ color: 0xfdeaea, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  const retZ = -0.04;

  // Outer fine obsidian stadia posts meeting the tube walls
  const hLeft = new THREE.Mesh(geoPlane(0.022, 0.0011), wireMat);
  hLeft.position.set(-0.024, 0, retZ);
  const hRight = new THREE.Mesh(geoPlane(0.022, 0.0011), wireMat);
  hRight.position.set(0.024, 0, retZ);
  const vTop = new THREE.Mesh(geoPlane(0.0011, 0.022), wireMat);
  vTop.position.set(0, 0.024, retZ);
  const vBot = new THREE.Mesh(geoPlane(0.0011, 0.022), wireMat);
  vBot.position.set(0, -0.024, retZ);

  // Inner fine glowing crimson crosshair hairlines & mil-dot ticks
  const innerH = new THREE.Mesh(geoPlane(0.032, 0.00065), glowMat);
  innerH.position.set(0, 0, retZ + 0.0005);
  const innerV = new THREE.Mesh(geoPlane(0.00065, 0.032), glowMat);
  innerV.position.set(0, 0, retZ + 0.0005);
  const centerPip = new THREE.Mesh(cacheGeo('circ:0.0013:12', () => new THREE.CircleGeometry(0.0013, 12)), pipMat);
  centerPip.position.set(0, 0, retZ + 0.001);
  g.add(hLeft, hRight, vTop, vBot, innerH, innerV, centerPip);

  for (const offset of [-0.012, -0.006, 0.006, 0.012]) {
    const ht = new THREE.Mesh(geoPlane(0.00055, 0.0026), glowMat);
    ht.position.set(offset, 0, retZ + 0.0006);
    const vt = new THREE.Mesh(geoPlane(0.0026, 0.00055), glowMat);
    vt.position.set(0, offset, retZ + 0.0006);
    g.add(ht, vt);
  }

  return g;
}

function buildRpgLadderSight(y = 0.108): THREE.Group {
  const g = new THREE.Group();
  const frameMat = darkMetalMat;
  const crimsonRetMat = getSharedMat('rpg:ret', () =>
    new THREE.MeshBasicMaterial({ color: 0xff2438, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  const chalkPipMat = getSharedMat('rpg:pip', () =>
    new THREE.MeshBasicMaterial({ color: 0xfdeaea, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );

  // Rear hexagonal aperture sight mounted on stanchion above launch tube
  g.add(box(0.006, 0.044, 0.014, frameMat, -0.014, y - 0.032, -0.06));
  g.add(box(0.006, 0.044, 0.014, frameMat, 0.014, y - 0.032, -0.06));
  const rearRing = new THREE.Mesh(geoTorus(0.015, 0.0022, 6, 6), frameMat);
  rearRing.position.set(0, y, -0.06);
  g.add(rearRing);

  // Front flip-up rangefinder ladder sight clearing the rocket warhead
  g.add(box(0.005, 0.072, 0.01, frameMat, -0.022, y - 0.024, -0.34));
  g.add(box(0.005, 0.072, 0.01, frameMat, 0.022, y - 0.024, -0.34));
  g.add(box(0.049, 0.004, 0.01, frameMat, 0, y + 0.012, -0.34));
  g.add(wireBox(0.052, 0.074, 0.012, 0xff2438, 0, y - 0.023, -0.34, 0.72));
  // Range drop stadia bars + blazing chalk aimpoint at exact (0, y, -0.34)
  g.add(box(0.038, 0.0018, 0.004, crimsonRetMat, 0, y, -0.34));
  g.add(box(0.026, 0.0015, 0.004, crimsonRetMat, 0, y - 0.012, -0.34));
  g.add(box(0.016, 0.0015, 0.004, crimsonRetMat, 0, y - 0.024, -0.34));
  g.add(box(0.002, 0.026, 0.004, crimsonRetMat, 0, y - 0.011, -0.34));
  const pip = new THREE.Mesh(cacheGeo('circ:0.0026:12', () => new THREE.CircleGeometry(0.0026, 12)), chalkPipMat);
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
      glowStrip: crimsonGlowMat,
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
    if (camoId === 'urban_hex' || camoId === 'desert_viper') {
      accentMat.emissiveIntensity = (camoId === 'desert_viper' ? 0.28 : 0.22) + Math.sin(elapsed * 2.6) * 0.1 + pulse * 0.65;
      return;
    }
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
  const themeProfile = WEAPON_THEME_PROFILES[weaponId];
  const wireHex =
    camoId === 'default'
      ? themeProfile.wireHex
      : new THREE.Color(CAMOS[camoId].accentHex).getHex();
  const accentGlowMat = camoId === 'default' ? crimsonGlowMat : camo.glowStrip;
  let muzzleZ = -0.7;
  let adsOffset = new THREE.Vector3(0, -0.09, -0.25);
  let warheadMesh: THREE.Group | undefined;
  let railParts: WeaponViewRig['railParts'];
  let holoSight: THREE.Group | undefined;

  switch (weaponId) {
    case 'p17': {
      g.add(box(0.044, 0.048, 0.245, camo.primary, 0, 0.008, -0.05));
      g.add(wireBox(0.047, 0.051, 0.248, wireHex, 0, 0.008, -0.05, 0.72));
      g.add(box(0.038, 0.008, 0.242, camo.primary, 0, 0.034, -0.05));
      g.add(box(0.046, 0.005, 0.165, accentGlowMat, 0, 0.022, -0.075));
      for (let s = 0; s < 6; s++) {
        g.add(box(0.046, 0.034, 0.004, camo.secondary, 0, 0.008, 0.025 + s * 0.008));
        g.add(box(0.046, 0.034, 0.004, camo.secondary, 0, 0.008, -0.145 + s * 0.008));
      }
      g.add(box(0.045, 0.022, 0.058, camo.accent, 0.002, 0.02, -0.025));
      g.add(box(0.042, 0.028, 0.235, camoId === 'default' ? gripMat : camo.secondary, 0, -0.028, -0.045));
      g.add(cyl(0.01, 0.01, 0.055, 8, camo.accent, 0, 0.008, -0.185));
      g.add(wireCyl(0.012, 0.012, 0.056, 6, wireHex, 0, 0.008, -0.185, Math.PI / 2, 0.65));
      g.add(cyl(0.007, 0.007, 0.01, 8, gripMat, 0, 0.008, -0.211));
      // Tactical Crimson Sim-Ops Module + Chalk Laser Dot
      g.add(cyl(0.016, 0.016, 0.085, 8, camo.secondary, 0, -0.048, -0.125));
      g.add(cyl(0.013, 0.013, 0.006, 8, accentGlowMat, 0, -0.048, -0.168));
      const laserDot = new THREE.Mesh(geoOcta(0.0045, 0), chalkGlowMat);
      laserDot.position.set(0, -0.062, -0.165);
      g.add(laserDot);
      // Precision Crimson-Chalk 3-Dot Vector Sights (aligned at y = 0.046)
      g.add(box(0.0045, 0.013, 0.011, darkMetalMat, 0, 0.044, -0.16));
      g.add(box(0.009, 0.013, 0.013, darkMetalMat, -0.0115, 0.044, 0.062));
      g.add(box(0.009, 0.013, 0.013, darkMetalMat, 0.0115, 0.044, 0.062));
      const dotF = new THREE.Mesh(cacheGeo('circ:0.0024:8', () => new THREE.CircleGeometry(0.0024, 8)), crimsonGlowMat);
      dotF.position.set(0, 0.046, -0.154);
      const dotRL = new THREE.Mesh(cacheGeo('circ:0.0020:8', () => new THREE.CircleGeometry(0.002, 8)), chalkGlowMat);
      dotRL.position.set(-0.0115, 0.046, 0.069);
      const dotRR = new THREE.Mesh(cacheGeo('circ:0.0020:8', () => new THREE.CircleGeometry(0.002, 8)), chalkGlowMat);
      dotRR.position.set(0.0115, 0.046, 0.069);
      g.add(dotF, dotRL, dotRR, box(0.046, 0.022, 0.068, camo.accent, 0, -0.172, 0.068));
      g.add(wireBox(0.048, 0.024, 0.07, wireHex, 0, -0.172, 0.068, 0.65));
      g.add(buildTriggerAndGrip(-0.1, 0.048));
      adsOffset.set(0, -0.046, -0.25);
      muzzleZ = -0.22;
      break;
    }
    case 'deagle': {
      g.add(box(0.056, 0.068, 0.305, camo.silver, 0, 0.005, -0.065));
      g.add(wireBox(0.059, 0.071, 0.308, wireHex, 0, 0.005, -0.065, 0.8));
      g.add(box(0.036, 0.016, 0.295, camo.silver, 0, 0.045, -0.065));
      g.add(box(0.058, 0.006, 0.22, accentGlowMat, 0, -0.014, -0.08));
      for (let p = 0; p < 4; p++) {
        g.add(box(0.058, 0.014, 0.012, camo.secondary, 0, 0.024, -0.195 + p * 0.022));
        g.add(box(0.06, 0.007, 0.006, accentGlowMat, 0, 0.024, -0.195 + p * 0.022));
      }
      g.add(box(0.058, 0.03, 0.075, camo.accent, 0.002, 0.018, -0.015));
      const hammer = box(0.014, 0.028, 0.024, camo.accent, 0, 0.028, 0.095);
      hammer.rotation.x = -0.45;
      g.add(hammer, box(0.05, 0.032, 0.28, camo.secondary, 0, -0.042, -0.055));
      g.add(wireBox(0.053, 0.034, 0.283, wireHex, 0, -0.042, -0.055, 0.55));
      g.add(cyl(0.014, 0.014, 0.02, 8, gripMat, 0, 0.01, -0.212));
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
      g.add(wireBox(0.071, 0.075, 0.323, wireHex, 0, 0.005, 0, 0.72));
      g.add(box(0.064, 0.058, 0.26, camo.secondary, 0, -0.048, 0.01));
      g.add(cyl(0.038, 0.038, 0.34, 8, camo.primary, 0, 0.002, -0.32));
      g.add(wireCyl(0.041, 0.041, 0.342, 8, wireHex, 0, 0.002, -0.32, Math.PI / 2, 0.78));
      for (let v = 0; v < 5; v++) g.add(box(0.08, 0.016, 0.036, camoId === 'default' ? gripMat : camo.secondary, 0, 0.002, -0.19 - v * 0.058));
      g.add(cyl(0.013, 0.013, 0.28, 10, camo.accent, 0, 0.002, -0.56));
      g.add(cyl(0.018, 0.016, 0.055, 8, camo.secondary, 0, 0.002, -0.7));
      g.add(wireCyl(0.02, 0.018, 0.057, 6, wireHex, 0, 0.002, -0.7, Math.PI / 2, 0.72));
      g.add(cyl(0.018, 0.018, 0.22, 8, camo.secondary, 0, 0, 0.24));
      g.add(box(0.052, 0.115, 0.18, camoId === 'default' ? gripMat : camo.primary, 0, -0.025, 0.28));
      g.add(box(0.056, 0.125, 0.022, camo.secondary, 0, -0.025, 0.375));
      const mag = box(0.042, 0.2, 0.068, camoId === 'default' ? gripMat : camo.secondary, 0, -0.15, -0.09);
      mag.rotation.x = -0.2;
      mag.add(box(0.044, 0.09, 0.016, accentGlowMat));
      mag.add(wireBox(0.045, 0.203, 0.071, wireHex, 0, 0, 0, 0.55));
      const afg = box(0.032, 0.045, 0.11, gripMat, 0, -0.042, -0.34);
      afg.rotation.x = 0.25;
      g.add(mag, afg, box(0.072, 0.008, 0.32, accentGlowMat, 0, 0.016, -0.31));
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
      g.add(wireBox(0.067, 0.071, 0.383, wireHex, 0, 0.008, -0.06, 0.78));
      g.add(box(0.067, 0.007, 0.32, accentGlowMat, 0, 0.02, -0.07));
      const housing = box(0.06, 0.165, 0.11, camo.secondary, 0, -0.085, -0.165);
      housing.rotation.x = 0.14;
      housing.add(wireBox(0.063, 0.168, 0.113, wireHex, 0, 0, 0, 0.65));
      const extMag = box(0.036, 0.27, 0.048, camoId === 'default' ? gripMat : camo.accent, 0, -0.21, -0.19);
      extMag.rotation.x = 0.22;
      extMag.add(box(0.039, 0.14, 0.012, accentGlowMat));
      g.add(housing, extMag, box(0.044, 0.058, 0.26, camo.primary, 0, 0, -0.38));
      g.add(wireBox(0.047, 0.061, 0.263, wireHex, 0, 0, -0.38, 0.8));
      for (let b = 0; b < 4; b++) g.add(box(0.048, 0.062, 0.012, camo.secondary, 0, 0, -0.28 - b * 0.055));
      g.add(box(0.028, 0.024, 0.22, camo.secondary, 0, 0.01, 0.23));
      g.add(box(0.044, 0.11, 0.025, gripMat, 0, -0.02, 0.34));
      g.add(cyl(0.016, 0.018, 0.11, 8, gripMat, 0, -0.085, -0.24, 0));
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
      g.add(wireBox(0.065, 0.095, 0.323, wireHex, 0, -0.012, 0, 0.74));
      g.add(box(0.064, 0.032, 0.095, camo.accent, 0.002, 0, -0.02));
      g.add(cyl(0.018, 0.018, 0.64, 10, camo.secondary, 0, 0.016, -0.46));
      const heatShield = new THREE.Mesh(
        cacheGeo('sg:shield', () => new THREE.CylinderGeometry(0.023, 0.023, 0.42, 10, 1, true, 0, Math.PI)),
        camo.primary
      );
      heatShield.rotation.set(0, Math.PI / 2, Math.PI / 2);
      heatShield.position.set(0, 0.02, -0.36);
      g.add(heatShield);
      g.add(wireCyl(0.025, 0.025, 0.422, 6, wireHex, 0, 0.018, -0.36, Math.PI / 2, 0.62));
      g.add(cyl(0.022, 0.02, 0.05, 8, camo.secondary, 0, 0.016, -0.78));
      g.add(cyl(0.016, 0.016, 0.58, 10, camo.secondary, 0, -0.024, -0.43));
      g.add(box(0.038, 0.058, 0.024, camo.secondary, 0, -0.004, -0.66));
      g.add(cyl(0.03, 0.03, 0.23, 8, camo.wood, 0, -0.026, -0.35));
      g.add(wireCyl(0.032, 0.032, 0.232, 8, wireHex, 0, -0.026, -0.35, Math.PI / 2, 0.55));
      for (let r = 0; r < 6; r++) {
        const rib = new THREE.Mesh(geoTorus(0.031, 0.003, 6, 8), r % 2 === 0 ? accentGlowMat : camo.secondary);
        rib.position.set(0, -0.026, -0.26 - r * 0.034);
        g.add(rib);
      }
      const stock = box(0.054, 0.115, 0.3, camo.wood, 0, -0.048, 0.27);
      stock.rotation.x = -0.12;
      g.add(stock);
      // 5 Side-Saddle 12-gauge Tactical Crimson Vector Shells
      for (let i = 0; i < 5; i++) {
        g.add(cyl(0.009, 0.009, 0.042, 8, shellRedMat, 0.035, -0.005, -0.09 + i * 0.028, 0));
        g.add(cyl(0.0095, 0.0095, 0.014, 8, brassMat, 0.035, -0.028, -0.09 + i * 0.028, 0));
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
      g.add(wireBox(0.075, 0.091, 0.483, wireHex, 0, 0.005, -0.06, 0.74));
      g.add(box(0.068, 0.062, 0.28, camo.secondary, 0, -0.052, 0));
      g.add(box(0.066, 0.076, 0.32, camo.primary, 0, -0.002, -0.42));
      g.add(wireBox(0.069, 0.079, 0.323, wireHex, 0, -0.002, -0.42, 0.78));
      g.add(box(0.07, 0.007, 0.31, accentGlowMat, 0, 0.022, -0.42));
      for (let s = 0; s < 5; s++) g.add(box(0.074, 0.014, 0.036, camoId === 'default' ? gripMat : camo.secondary, 0, 0.005, -0.28 - s * 0.055));
      g.add(box(0.065, 0.012, 0.016, camo.accent, -0.04, 0.025, -0.18));
      g.add(cyl(0.015, 0.015, 0.32, 10, camo.accent, 0, -0.002, -0.66));
      g.add(box(0.028, 0.042, 0.045, camo.secondary, 0, 0.012, -0.6));
      g.add(box(0.032, 0.032, 0.065, camo.secondary, 0, -0.002, -0.82));
      g.add(wireBox(0.035, 0.035, 0.068, wireHex, 0, -0.002, -0.82, 0.72));
      // Coupled tactical vector magazines
      const mag1 = box(0.044, 0.19, 0.078, camo.tan, -0.012, -0.15, -0.11);
      mag1.rotation.x = -0.12;
      mag1.add(box(0.046, 0.08, 0.014, accentGlowMat));
      const mag2 = box(0.044, 0.19, 0.078, camo.tan, 0.032, -0.165, -0.11);
      mag2.rotation.x = -0.12;
      mag2.add(wireBox(0.047, 0.193, 0.081, wireHex, 0, 0, 0, 0.55));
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
      g.add(wireBox(0.087, 0.128, 0.563, wireHex, 0, -0.01, -0.08, 0.78));
      g.add(box(0.088, 0.008, 0.44, accentGlowMat, 0, 0.025, -0.12));
      g.add(cyl(0.118, 0.118, 0.098, 12, camo.secondary, 0, -0.165, -0.14));
      g.add(wireCyl(0.122, 0.122, 0.102, 12, wireHex, 0, -0.165, -0.14, Math.PI / 2, 0.8));
      g.add(cyl(0.038, 0.038, 0.105, 8, accentGlowMat, 0, -0.165, -0.14));
      for (let r = 0; r < 6; r++) {
        const spoke = box(0.22, 0.014, 0.102, camo.primary, 0, -0.165, -0.14);
        spoke.rotation.z = (r / 6) * Math.PI;
        g.add(spoke);
      }
      g.add(box(0.072, 0.088, 0.28, camo.secondary, 0, -0.005, -0.44));
      g.add(wireBox(0.075, 0.091, 0.283, wireHex, 0, -0.005, -0.44, 0.72));
      g.add(cyl(0.022, 0.022, 0.34, 10, camo.accent, 0, 0.005, -0.52));
      g.add(cyl(0.028, 0.025, 0.06, 8, camo.secondary, 0, 0.005, -0.68));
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
      g.add(wireBox(0.077, 0.098, 0.543, wireHex, 0, -0.012, -0.05, 0.76));
      g.add(box(0.018, 0.034, 0.72, camo.secondary, -0.028, 0.008, -0.6));
      g.add(wireBox(0.021, 0.037, 0.723, wireHex, -0.028, 0.008, -0.6, 0.8));
      g.add(box(0.018, 0.034, 0.72, camo.secondary, 0.028, 0.008, -0.6));
      g.add(wireBox(0.021, 0.037, 0.723, wireHex, 0.028, 0.008, -0.6, 0.8));
      g.add(box(0.022, 0.02, 0.68, camo.glowStrip, 0, 0.008, -0.58));
      for (let c = 0; c < 6; c++) {
        g.add(box(0.082, 0.048, 0.022, camo.accent, 0, 0.008, -0.32 - c * 0.105));
        g.add(box(0.085, 0.016, 0.01, c % 2 === 0 ? accentGlowMat : chalkGlowMat, 0, 0.008, -0.32 - c * 0.105));
      }
      g.add(box(0.088, 0.044, 0.075, camo.secondary, 0, 0.008, -0.96));
      g.add(wireBox(0.092, 0.048, 0.078, wireHex, 0, 0.008, -0.96, 0.88));
      g.add(box(0.052, 0.115, 0.3, camo.primary, 0, -0.022, 0.32));
      // Hollow Precision 3D Sniper Optic Scope with crimson Mil-Dot reticle
      if (includeSight) {
        holoSight = buildPrecisionScope(0.098, -0.06);
        g.add(holoSight);
      } else {
        g.add(cyl(0.028, 0.028, 0.3, 10, camo.secondary, 0, 0.098, -0.06));
      }
      g.add(buildPicatinnyRail(0.45, 0.042, -0.06), buildTriggerAndGrip(-0.11, 0.08));
      adsOffset.set(0, -0.098, -0.17);
      muzzleZ = -0.99;
      break;
    }
    case 'lmg': {
      g.add(box(0.096, 0.132, 0.56, camo.primary, 0, -0.018, -0.08));
      g.add(wireBox(0.099, 0.135, 0.563, wireHex, 0, -0.018, -0.08, 0.74));
      g.add(box(0.088, 0.026, 0.28, camo.secondary, 0, 0.055, -0.04));
      g.add(wireBox(0.091, 0.029, 0.283, wireHex, 0, 0.055, -0.04, 0.7));
      g.add(box(0.115, 0.165, 0.165, camo.olive, -0.098, -0.105, -0.14));
      g.add(wireBox(0.118, 0.168, 0.168, wireHex, -0.098, -0.105, -0.14, 0.72));
      g.add(box(0.008, 0.09, 0.12, accentGlowMat, -0.158, -0.105, -0.14));
      for (let b = 0; b < 6; b++) {
        g.add(cyl(0.006, 0.006, 0.055, 6, b % 2 === 0 ? brassMat : accentGlowMat, -0.065 + b * 0.008, -0.025 + b * 0.011, -0.14));
      }
      g.add(box(0.082, 0.092, 0.32, camo.secondary, 0, -0.01, -0.44));
      g.add(wireBox(0.085, 0.095, 0.323, wireHex, 0, -0.01, -0.44, 0.76));
      g.add(cyl(0.018, 0.018, 0.48, 10, camo.accent, 0, 0.012, -0.6));
      g.add(cyl(0.014, 0.014, 0.42, 8, camo.secondary, 0, -0.028, -0.56));
      const carry = new THREE.Mesh(geoCyl(0.01, 0.01, 0.09, 8), gripMat);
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
      g.add(cyl(0.048, 0.048, 0.94, 8, camo.olive, 0, 0, -0.18));
      g.add(wireCyl(0.051, 0.051, 0.942, 6, wireHex, 0, 0, -0.18, Math.PI / 2, 0.62));
      g.add(cyl(0.053, 0.053, 0.34, 8, camo.wood, 0, 0, -0.04));
      g.add(cyl(0.074, 0.046, 0.18, 8, camo.secondary, 0, 0, 0.36));
      g.add(wireCyl(0.077, 0.049, 0.182, 6, wireHex, 0, 0, 0.36, Math.PI / 2, 0.78));
      [-0.24, -0.52, 0.16].forEach((cz) => {
        g.add(cyl(0.056, 0.056, 0.045, 8, camo.accent, 0, 0, cz));
        g.add(wireCyl(0.059, 0.059, 0.047, 6, wireHex, 0, 0, cz, Math.PI / 2, 0.85));
      });
      // Faceted Crimson-Obsidian Vector Warhead
      warheadMesh = new THREE.Group();
      const warheadMat = getSharedMat('rpg:warhead:hull', () =>
        new THREE.MeshStandardMaterial({
          color: 0x2a090e,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.45,
          roughness: 0.3,
          metalness: 0.72,
        })
      );
      const cone = new THREE.Mesh(
        cacheGeo('rpg:cone:6', () => new THREE.ConeGeometry(0.074, 0.25, 6)),
        warheadMat
      );
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(0, 0, -0.78);
      const coneWire = wireCyl(0.002, 0.077, 0.254, 6, wireHex, 0, 0, -0.78, -Math.PI / 2, 0.92);
      const back = cyl(0.074, 0.032, 0.14, 6, darkMetalMat, 0, 0, -0.6);
      const warheadRing = new THREE.Mesh(geoTorus(0.075, 0.007, 6, 6), accentGlowMat);
      warheadRing.position.set(0, 0, -0.66);
      const fuse = cyl(0.009, 0.022, 0.095, 6, chalkGlowMat, 0, 0, -0.92);
      for (let f = 0; f < 4; f++) {
        const fin = box(0.145, 0.007, 0.064, darkMetalMat, 0, 0, -0.64);
        fin.rotation.z = (f / 4) * Math.PI;
        fin.add(wireBox(0.148, 0.009, 0.067, wireHex, 0, 0, 0, 0.85));
        warheadMesh.add(fin);
      }
      warheadMesh.add(cone, coneWire, back, warheadRing, fuse);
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
      // ARC-9 Vector Railgun (Tactical Crimson-Obsidian Singularity Ray Gun)
      g.add(box(0.092, 0.112, 0.36, camo.secondary, 0, -0.015, -0.18));
      g.add(wireBox(0.096, 0.116, 0.364, wireHex, 0, -0.015, -0.18, 0.86));
      g.add(box(0.076, 0.1, 0.22, camo.primary, 0, -0.025, 0.08));
      g.add(wireBox(0.08, 0.104, 0.224, wireHex, 0, -0.025, 0.08, 0.74));
      g.add(box(0.096, 0.012, 0.24, accentGlowMat, 0, 0.028, -0.18));
      g.add(buildTriggerAndGrip(-0.11, -0.06));

      // Blazing Crimson-Chalk Singularity Energy Core Beam (mutated dynamically on charge)
      const coreBeam = box(
        0.028,
        0.028,
        0.72,
        new THREE.MeshBasicMaterial({ color: RAILGUN_SIM_VFX.chargeBaseHex, toneMapped: false }),
        0,
        0.005,
        -0.44
      );
      const topRail = box(0.066, 0.022, 0.68, camo.silver, 0, 0.042, -0.45);
      topRail.add(wireBox(0.07, 0.025, 0.684, wireHex, 0, 0, 0, 0.92));
      topRail.add(box(0.018, 0.005, 0.64, chalkGlowMat, 0, -0.012, 0));

      const bottomRail = box(0.066, 0.022, 0.68, camo.silver, 0, -0.032, -0.45);
      bottomRail.add(wireBox(0.07, 0.025, 0.684, wireHex, 0, 0, 0, 0.92));
      bottomRail.add(box(0.018, 0.005, 0.64, chalkGlowMat, 0, 0.012, 0));

      // 4 Faceted Crimson Vector Accelerator Coils with Wireframe Cages
      const coils: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const cm = new THREE.MeshStandardMaterial({
          color: 0x3b0b12,
          emissive: RAILGUN_SIM_VFX.chargeBaseHex,
          emissiveIntensity: 0.55,
          metalness: 0.74,
          roughness: 0.26,
        });
        const coil = box(0.106, 0.096, 0.036, cm, 0, 0.005, -0.26 - i * 0.14);
        coil.add(wireBox(0.112, 0.102, 0.04, wireHex, 0, 0, 0, 0.92));
        coils.push(coil);
        g.add(coil);
      }

      // Hexagonal Crimson-Chalk Emitter Ring + Outer Wireframe Prism Cage
      const muzzleRing = new THREE.Mesh(
        geoTorus(0.078, 0.009, 6, 6),
        new THREE.MeshBasicMaterial({ color: RAILGUN_SIM_VFX.chargeMidHex, toneMapped: false })
      );
      muzzleRing.position.set(0, 0.005, -0.8);
      muzzleRing.add(wireCyl(0.092, 0.092, 0.022, 6, 0xfdeaea, 0, 0, 0, Math.PI / 2, 0.85));

      // Faceted Octahedron Singularity Orb + Spinning Wireframe Octahedron Cage
      const muzzleOrb = new THREE.Mesh(
        geoOcta(0.048, 0),
        new THREE.MeshBasicMaterial({
          color: RAILGUN_SIM_VFX.chargeOverHex,
          transparent: true,
          opacity: 0.96,
          toneMapped: false,
        })
      );
      muzzleOrb.position.set(0, 0.005, -0.83);
      muzzleOrb.add(wireOcta(0.062, wireHex, 0, 0, 0, 0.95));
      muzzleOrb.scale.setScalar(0.01);
      muzzleOrb.visible = false;
      g.add(coreBeam, topRail, bottomRail, muzzleRing, muzzleOrb);
      if (includeSight) {
        // Raised obsidian riser so the cybernetic optic clears expanding rails & hexagonal muzzle ring
        g.add(box(0.032, 0.024, 0.085, darkMetalMat, 0, 0.072, -0.1));
        g.add(wireBox(0.035, 0.026, 0.088, wireHex, 0, 0.072, -0.1, 0.72));
        holoSight = buildEotechHoloSight(0.116, -0.1, 'rail');
        g.add(holoSight);
      }
      railParts = { topRail, bottomRail, coreBeam, coils, muzzleRing, muzzleOrb };
      adsOffset.set(0, -0.116, -0.23);
      muzzleZ = -0.84;
      break;
    }
    case 'poopgun': {
      // Plunger-9000 Tactical Poop Cannon: Porcelain Cistern + Chrome Flush Lever + Clear Poop Hopper + Rubber Plunger Bell + Hanging TP Roll Foregrip!
      const porcelainMat =
        camoId === 'default'
          ? getSharedMat('poopgun:porcelain', () =>
              new THREE.MeshStandardMaterial({
                color: POOP_GUN_VFX.porcelainHex,
                roughness: 0.16,
                metalness: 0.08,
              })
            )
          : camo.primary;
      const plungerMat = getSharedMat('poopgun:plunger', () =>
        new THREE.MeshStandardMaterial({
          color: POOP_GUN_VFX.plungerRedHex,
          roughness: 0.42,
          metalness: 0.12,
        })
      );
      const pipeMat =
        camoId === 'default'
          ? getSharedMat('poopgun:pipe', () =>
              new THREE.MeshStandardMaterial({
                color: 0xb45309,
                roughness: 0.36,
                metalness: 0.72,
              })
            )
          : camo.secondary;
      const poopMat = getSharedMat('poopgun:nugget', () =>
        new THREE.MeshStandardMaterial({
          color: POOP_GUN_VFX.swirlBaseHex,
          roughness: 0.34,
          metalness: 0.05,
        })
      );
      const stinkGlowMat = getSharedMat('poopgun:stinkGlow', () =>
        new THREE.MeshBasicMaterial({
          color: POOP_GUN_VFX.stinkGreenHex,
          toneMapped: false,
        })
      );
      const glassMat = getSharedMat('poopgun:hopperGlass', () =>
        new THREE.MeshStandardMaterial({
          color: 0xd9f99d,
          transparent: true,
          opacity: 0.32,
          roughness: 0.1,
          metalness: 0.1,
        })
      );
      const tpWhiteMat = getSharedMat('poopgun:tpWhite', () =>
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.85,
          metalness: 0.0,
        })
      );
      const cardboardMat = getSharedMat('poopgun:cardboard', () =>
        new THREE.MeshStandardMaterial({
          color: 0x92400e,
          roughness: 0.9,
          metalness: 0.0,
        })
      );

      // Porcelain Toilet Cistern Main Receiver & Lid
      g.add(box(0.098, 0.118, 0.34, porcelainMat, 0, -0.004, -0.04));
      g.add(wireBox(0.102, 0.122, 0.344, wireHex, 0, -0.004, -0.04, 0.72));
      g.add(box(0.108, 0.018, 0.356, porcelainMat, 0, 0.06, -0.04));
      g.add(wireBox(0.112, 0.02, 0.36, wireHex, 0, 0.06, -0.04, 0.78));
      // Porcelain Buttstock
      g.add(box(0.062, 0.112, 0.22, porcelainMat, 0, -0.022, 0.24));
      g.add(box(0.066, 0.118, 0.024, plungerMat, 0, -0.022, 0.355));

      // Chrome Toilet Flush Lever on the left side of the tank!
      const flushMount = box(0.016, 0.024, 0.024, camo.silver, -0.056, 0.032, 0.05);
      const flushArm = box(0.056, 0.011, 0.012, camo.silver, -0.082, 0.032, 0.05);
      flushArm.rotation.z = 0.22;
      const flushHandle = box(0.014, 0.018, 0.052, camo.silver, -0.104, 0.04, 0.028);
      g.add(flushMount, flushArm, flushHandle);

      // Clear Glass Stink-Pressurized Poop Ammo Hopper on top with 3 little swirled nuggets inside!
      const hopper = new THREE.Mesh(
        cacheGeo('poopgun:hopper', () => new THREE.CylinderGeometry(0.046, 0.042, 0.115, 10)),
        glassMat
      );
      hopper.position.set(0, 0.122, -0.11);
      g.add(hopper);
      g.add(wireCyl(0.048, 0.044, 0.118, 8, wireHex, 0, 0.122, -0.11, 0, 0.65));
      // Brass hopper cap
      g.add(cyl(0.05, 0.05, 0.016, 10, pipeMat, 0, 0.184, -0.11, 0));
      // Visible swirled poop nuggets inside the hopper
      for (let n = 0; n < 3; n++) {
        const ny = 0.088 + n * 0.028;
        const nug = new THREE.Mesh(geoSphere(0.022 - n * 0.003, 7, 6), poopMat);
        nug.scale.set(1.2, 0.68, 1.2);
        nug.position.set((n % 2 === 0 ? -0.008 : 0.009), ny, -0.11 + (n - 1) * 0.008);
        g.add(nug);
      }

      // Heavy Brass Sewer Pipe Barrel + Twin Glowing Stink-Green Pressure Tubes
      g.add(cyl(0.034, 0.036, 0.42, 10, pipeMat, 0, 0.008, -0.41));
      g.add(wireCyl(0.038, 0.04, 0.422, 8, wireHex, 0, 0.008, -0.41, Math.PI / 2, 0.72));
      [-1, 1].forEach((side) => {
        g.add(cyl(0.009, 0.009, 0.36, 6, stinkGlowMat, side * 0.046, 0.008, -0.37));
      });
      // Brass pipe collar clamps
      [-0.28, -0.46].forEach((cz) => {
        g.add(cyl(0.044, 0.044, 0.026, 10, camo.silver, 0, 0.008, cz));
      });

      // Iconic Flared Crimson Rubber Plunger Muzzle Bell!
      const plungerBell = new THREE.Mesh(
        cacheGeo('poopgun:bell', () => new THREE.CylinderGeometry(0.095, 0.036, 0.14, 12)),
        plungerMat
      );
      plungerBell.rotation.x = Math.PI / 2;
      plungerBell.position.set(0, 0.008, -0.68);
      g.add(plungerBell);
      const plungerRim = new THREE.Mesh(geoTorus(0.094, 0.011, 6, 12), plungerMat);
      plungerRim.position.set(0, 0.008, -0.75);
      const stinkRing = new THREE.Mesh(geoTorus(0.098, 0.005, 6, 12), stinkGlowMat);
      stinkRing.position.set(0, 0.008, -0.748);
      g.add(plungerRim, stinkRing);

      // Hanging Toilet Paper Roll Foregrip underneath the sewer barrel!
      g.add(box(0.012, 0.042, 0.014, camo.silver, -0.044, -0.048, -0.4));
      g.add(box(0.012, 0.042, 0.014, camo.silver, 0.044, -0.048, -0.4));
      const tpAxle = new THREE.Mesh(geoCyl(0.006, 0.006, 0.096, 8), camo.silver);
      tpAxle.rotation.z = Math.PI / 2;
      tpAxle.position.set(0, -0.068, -0.4);
      const tpRoll = new THREE.Mesh(geoCyl(0.034, 0.034, 0.076, 10), tpWhiteMat);
      tpRoll.rotation.z = Math.PI / 2;
      tpRoll.position.set(0, -0.068, -0.4);
      const tpCore = new THREE.Mesh(geoCyl(0.013, 0.013, 0.08, 8), cardboardMat);
      tpCore.rotation.z = Math.PI / 2;
      tpCore.position.set(0, -0.068, -0.4);
      // Dangling toilet paper square hanging down off the roll
      const tpSheet = box(0.072, 0.068, 0.004, tpWhiteMat, 0, -0.102, -0.432);
      tpSheet.rotation.x = 0.16;
      g.add(tpAxle, tpRoll, tpCore, tpSheet);

      // Funny Mini Swirled Poop Iron Sight on top of the barrel!
      if (includeSight) {
        const sightRing = new THREE.Mesh(geoTorus(0.022, 0.004, 6, 10), stinkGlowMat);
        sightRing.position.set(0, 0.094, -0.34);
        const sightPost = box(0.008, 0.03, 0.01, camo.silver, 0, 0.066, -0.34);
        const tinyPoopDot = new THREE.Mesh(geoCone(0.007, 0.014, 6), poopMat);
        tinyPoopDot.position.set(0, 0.092, -0.34);
        g.add(sightRing, sightPost, tinyPoopDot);
      }

      g.add(buildTriggerAndGrip(-0.11, 0.04));
      adsOffset.set(0, -0.094, -0.22);
      muzzleZ = -0.77;
      break;
    }
    case 'chickengun': {
      // Cluck-O-Matic Rubber Chicken Cannon: Neon-Yellow Tube + Screaming Chicken Head poking out the muzzle + Egg Basket Mag!
      const chickYellowMat =
        camoId === 'default'
          ? getSharedMat('chicken:yellow', () =>
              new THREE.MeshStandardMaterial({
                color: MEME_WEAPONS_VFX.chickenYellowHex,
                roughness: 0.34,
                metalness: 0.08,
              })
            )
          : camo.primary;
      const beakMat = getSharedMat('chicken:beak', () =>
        new THREE.MeshStandardMaterial({
          color: MEME_WEAPONS_VFX.chickenBeakHex,
          roughness: 0.32,
          metalness: 0.1,
        })
      );
      const combMat = getSharedMat('chicken:comb', () =>
        new THREE.MeshStandardMaterial({
          color: MEME_WEAPONS_VFX.chickenCombHex,
          roughness: 0.35,
          metalness: 0.1,
        })
      );
      const whiteEggMat = getSharedMat('chicken:egg', () =>
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.25,
          metalness: 0.05,
        })
      );
      const pupilMat = getSharedMat('chicken:pupil', () =>
        new THREE.MeshBasicMaterial({ color: 0x09090b })
      );

      // Tactical Yellow Poultry Receiver & Buttstock
      g.add(box(0.088, 0.106, 0.36, chickYellowMat, 0, -0.005, -0.05));
      g.add(wireBox(0.092, 0.11, 0.364, wireHex, 0, -0.005, -0.05, 0.78));
      g.add(box(0.056, 0.102, 0.24, camo.secondary, 0, -0.022, 0.24));
      g.add(box(0.06, 0.108, 0.024, combMat, 0, -0.022, 0.36));

      // Red rubber comb ridges along top of receiver!
      for (let c = 0; c < 4; c++) {
        const crest = new THREE.Mesh(geoSphere(0.019 - c * 0.002, 7, 6), combMat);
        crest.scale.set(0.65, 1.35, 1.15);
        crest.position.set(0, 0.064, -0.16 + c * 0.052);
        g.add(crest);
      }

      // Wire-mesh Egg Basket Mag underneath filled with 3 eggs
      g.add(box(0.082, 0.11, 0.12, camo.secondary, 0, -0.112, -0.11));
      g.add(wireBox(0.088, 0.116, 0.126, wireHex, 0, -0.112, -0.11, 0.85));
      for (let e = -1; e <= 1; e++) {
        const egg = new THREE.Mesh(geoSphere(0.02, 7, 6), whiteEggMat);
        egg.scale.set(0.85, 1.25, 0.85);
        egg.position.set(e * 0.024, -0.066, -0.11);
        g.add(egg);
      }

      // Launch Barrel Tube
      g.add(cyl(0.044, 0.048, 0.42, 10, camo.secondary, 0, 0.004, -0.4));
      g.add(wireCyl(0.048, 0.052, 0.422, 8, wireHex, 0, 0.004, -0.4, Math.PI / 2, 0.72));

      // Screaming Rubber Chicken Head sticking right out the front muzzle!
      const chickHead = new THREE.Mesh(geoSphere(0.054, 10, 8), chickYellowMat);
      chickHead.scale.set(0.95, 1.15, 1.12);
      chickHead.position.set(0, 0.018, -0.66);
      g.add(chickHead);
      // Giant panicked googly eyes
      [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(geoSphere(0.02, 8, 7), whiteEggMat);
        eye.position.set(side * 0.032, 0.042, -0.69);
        const pup = new THREE.Mesh(geoSphere(0.009, 6, 6), pupilMat);
        pup.position.set(side * 0.036, 0.044 + side * 0.003, -0.708);
        g.add(eye, pup);
      });
      // Wide-open screaming orange beak (top & bottom jaw)
      const upperBeak = new THREE.Mesh(geoCone(0.024, 0.078, 6), beakMat);
      upperBeak.rotation.x = -Math.PI / 2 - 0.35;
      upperBeak.position.set(0, 0.036, -0.74);
      const lowerBeak = new THREE.Mesh(geoCone(0.02, 0.068, 6), beakMat);
      lowerBeak.rotation.x = -Math.PI / 2 + 0.45;
      lowerBeak.position.set(0, -0.006, -0.735);
      // Little red comb on the muzzle chicken head
      const headComb = new THREE.Mesh(geoSphere(0.02, 7, 6), combMat);
      headComb.scale.set(0.55, 1.4, 1.3);
      headComb.position.set(0, 0.082, -0.65);
      g.add(upperBeak, lowerBeak, headComb);

      // Cute little yellow chicken wings flared on the sides of the barrel
      [-1, 1].forEach((side) => {
        const wing = box(0.012, 0.052, 0.14, chickYellowMat, side * 0.062, 0.0, -0.34);
        wing.rotation.z = side * -0.45;
        wing.rotation.y = side * 0.18;
        g.add(wing);
      });

      if (includeSight) {
        holoSight = buildEotechHoloSight(0.098, -0.26, 'wide');
        g.add(holoSight);
      }
      g.add(buildTriggerAndGrip(-0.11, 0.05));
      adsOffset.set(0, -0.098, -0.24);
      muzzleZ = -0.79;
      break;
    }
    case 'vineboom': {
      // 1000dB Vine-Boom Bass Cannon: Giant Dual-Subwoofer Megaphone + Glowing Equalizer Bars + Raised-Eyebrow Reticle!
      const chassisMat =
        camoId === 'default'
          ? getSharedMat('vine:chassis', () =>
              new THREE.MeshStandardMaterial({
                color: MEME_WEAPONS_VFX.vineDarkHex,
                roughness: 0.32,
                metalness: 0.65,
              })
            )
          : camo.primary;
      const neonMagMat = getSharedMat('vine:magenta', () =>
        new THREE.MeshBasicMaterial({
          color: MEME_WEAPONS_VFX.vinePrimaryHex,
          toneMapped: false,
        })
      );
      const neonGoldMat = getSharedMat('vine:gold', () =>
        new THREE.MeshBasicMaterial({
          color: MEME_WEAPONS_VFX.vineAccentHex,
          toneMapped: false,
        })
      );

      // Heavy Boombox Chassis
      g.add(box(0.112, 0.128, 0.44, chassisMat, 0, -0.004, -0.06));
      g.add(wireBox(0.116, 0.132, 0.444, wireHex, 0, -0.004, -0.06, 0.85));
      g.add(box(0.068, 0.112, 0.22, camo.secondary, 0, -0.018, 0.26));

      // Glowing 5-Bar Equalizer Strip along both sides!
      for (let b = 0; b < 5; b++) {
        const bh = 0.024 + ((b * 17) % 5) * 0.012;
        const bMat = b % 2 === 0 ? neonMagMat : neonGoldMat;
        g.add(box(0.122, bh, 0.018, bMat, 0, -0.01 + bh * 0.3, -0.22 + b * 0.055));
      }

      // Twin Side-Mounted Thumping Bass Subwoofers!
      [-1, 1].forEach((side) => {
        const spk = new THREE.Mesh(geoCyl(0.052, 0.052, 0.026, 12), camo.secondary);
        spk.rotation.z = Math.PI / 2;
        spk.position.set(side * 0.068, -0.004, -0.14);
        const ring = new THREE.Mesh(geoTorus(0.048, 0.007, 6, 12), neonMagMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(side * 0.082, -0.004, -0.14);
        const cone = new THREE.Mesh(geoSphere(0.022, 8, 6), neonGoldMat);
        cone.position.set(side * 0.082, -0.004, -0.14);
        g.add(spk, ring, cone);
      });

      // Massive Flared 1000dB Megaphone Horn Barrel!
      const horn = new THREE.Mesh(
        cacheGeo('vine:horn', () => new THREE.CylinderGeometry(0.118, 0.048, 0.44, 12)),
        chassisMat
      );
      horn.rotation.x = Math.PI / 2;
      horn.position.set(0, 0.006, -0.49);
      g.add(horn);
      g.add(wireCyl(0.122, 0.052, 0.444, 8, wireHex, 0, 0.006, -0.49, Math.PI / 2, 0.88));
      // Glowing Bass Ring + Center Woofer Dome inside the megaphone mouth
      const bassRing1 = new THREE.Mesh(geoTorus(0.116, 0.01, 6, 12), neonMagMat);
      bassRing1.position.set(0, 0.006, -0.71);
      const bassRing2 = new THREE.Mesh(geoTorus(0.075, 0.006, 6, 12), neonGoldMat);
      bassRing2.position.set(0, 0.006, -0.66);
      const centerDome = new THREE.Mesh(geoSphere(0.036, 8, 7), neonMagMat);
      centerDome.position.set(0, 0.006, -0.58);
      g.add(bassRing1, bassRing2, centerDome);

      // Comedic Raised-Eyebrow Meme Holo-Sight on top!
      if (includeSight) {
        const sightFrame = wireBox(0.068, 0.044, 0.03, wireHex, 0, 0.098, -0.14, 0.92);
        // Left flat eyebrow, right arched skeptical eyebrow!
        const leftBrow = box(0.02, 0.005, 0.005, neonGoldMat, -0.016, 0.104, -0.14);
        const rightBrow = box(0.02, 0.005, 0.005, neonGoldMat, 0.016, 0.112, -0.14);
        rightBrow.rotation.z = -0.28;
        const centerDot = new THREE.Mesh(geoSphere(0.004, 6, 6), neonMagMat);
        centerDot.position.set(0, 0.094, -0.14);
        g.add(sightFrame, leftBrow, rightBrow, centerDot);
      }

      g.add(buildTriggerAndGrip(-0.115, 0.04), buildTriggerAndGrip(-0.105, -0.3));
      adsOffset.set(0, -0.098, -0.22);
      muzzleZ = -0.74;
      break;
    }
    case 'jupiter2011': {
      // Jupiter 2011 Incident Anomaly Cannon: Retro VHS-NASA Chassis + Levitating Gas-Giant Jupiter Orb + Great Red Spot + Classified Dish!
      const retroWhiteMat =
        camoId === 'default'
          ? getSharedMat('jup:chassis', () =>
              new THREE.MeshStandardMaterial({
                color: 0xe5e7eb,
                roughness: 0.38,
                metalness: 0.25,
              })
            )
          : camo.primary;
      const jupBandMat = getSharedMat('jup:band', () =>
        new THREE.MeshStandardMaterial({
          color: MEME_WEAPONS_VFX.jupiterBandAHex,
          emissive: 0x7c2d12,
          emissiveIntensity: 0.45,
          roughness: 0.32,
          metalness: 0.15,
        })
      );
      const jupCreamMat = getSharedMat('jup:cream', () =>
        new THREE.MeshStandardMaterial({
          color: MEME_WEAPONS_VFX.jupiterBandBHex,
          emissive: 0x78350f,
          emissiveIntensity: 0.3,
          roughness: 0.35,
          metalness: 0.1,
        })
      );
      const redSpotMat = getSharedMat('jup:redspot', () =>
        new THREE.MeshBasicMaterial({
          color: MEME_WEAPONS_VFX.jupiterRedSpotHex,
          toneMapped: false,
        })
      );
      const amberGlowMat = getSharedMat('jup:amber', () =>
        new THREE.MeshBasicMaterial({
          color: MEME_WEAPONS_VFX.jupiterRingHex,
          toneMapped: false,
        })
      );

      // Retro-Space VHS Telescope Receiver
      g.add(box(0.098, 0.112, 0.42, retroWhiteMat, 0, -0.008, -0.08));
      g.add(wireBox(0.102, 0.116, 0.424, wireHex, 0, -0.008, -0.08, 0.85));
      // Retro VHS Tape Cassette Slot sticking out the right side with blinking red REC LED!
      g.add(box(0.022, 0.064, 0.16, darkMetalMat, 0.056, -0.004, -0.06));
      g.add(box(0.026, 0.012, 0.12, amberGlowMat, 0.056, 0.018, -0.06));
      const recLed = new THREE.Mesh(geoSphere(0.008, 6, 6), redSpotMat);
      recLed.position.set(-0.054, 0.036, 0.06);
      g.add(recLed);

      // Stock & Telemetry Grip
      g.add(box(0.062, 0.108, 0.24, camo.secondary, 0, -0.022, 0.25));
      g.add(box(0.066, 0.014, 0.24, amberGlowMat, 0, 0.018, 0.25));

      // Twin Containment Rails cradling the miniature Jupiter Anomaly!
      [-1, 1].forEach((side) => {
        g.add(box(0.022, 0.026, 0.56, camo.secondary, side * 0.068, 0.008, -0.52));
        g.add(wireBox(0.026, 0.03, 0.564, wireHex, side * 0.068, 0.008, -0.52, 0.9));
        g.add(box(0.008, 0.008, 0.52, amberGlowMat, side * 0.052, 0.008, -0.52));
      });

      // Levitating Striped Miniature Jupiter Planetoid suspended between the muzzle rails!
      const jupCore = new THREE.Mesh(geoSphere(0.066, 12, 10), jupBandMat);
      jupCore.position.set(0, 0.01, -0.68);
      // Cream Equatorial Cloud Band
      const eqBand = new THREE.Mesh(geoCyl(0.068, 0.068, 0.024, 12), jupCreamMat);
      eqBand.position.set(0, 0.016, -0.68);
      // Iconic Blazing Great Red Spot!
      const greatRedSpot = new THREE.Mesh(geoSphere(0.022, 8, 6), redSpotMat);
      greatRedSpot.scale.set(1.35, 0.85, 0.45);
      greatRedSpot.position.set(-0.022, -0.01, -0.742);
      // Tilted Glowing Anomaly Containment Ring + Tiny Orbiting Moon!
      const jupRing = new THREE.Mesh(geoTorus(0.105, 0.006, 6, 16), amberGlowMat);
      jupRing.rotation.set(Math.PI / 2 - 0.32, 0.2, 0);
      jupRing.position.set(0, 0.01, -0.68);
      const miniMoon = new THREE.Mesh(geoSphere(0.014, 7, 6), jupCreamMat);
      miniMoon.position.set(0.095, 0.038, -0.64);
      g.add(jupCore, eqBand, greatRedSpot, jupRing, miniMoon);

      // Top "2011 DEEP-SPACE DISH" Optic Sight
      if (includeSight) {
        g.add(box(0.026, 0.026, 0.09, camo.secondary, 0, 0.064, -0.14));
        const dishRing = new THREE.Mesh(geoTorus(0.032, 0.005, 6, 12), amberGlowMat);
        dishRing.position.set(0, 0.108, -0.14);
        const crossH = box(0.056, 0.003, 0.003, redSpotMat, 0, 0.108, -0.14);
        const crossV = box(0.003, 0.056, 0.003, redSpotMat, 0, 0.108, -0.14);
        g.add(dishRing, crossH, crossV);
      }

      g.add(buildTriggerAndGrip(-0.11, 0.03));
      adsOffset.set(0, -0.108, -0.22);
      muzzleZ = -0.82;
      break;
    }
  }

  const skinKit = attachWeaponSkinKit(g, weaponId, camoId, camo);

  const combinedUpdateCamo =
    camo.updateCamo || skinKit
      ? (elapsed: number, fireImpulse = 0): void => {
          camo.updateCamo?.(elapsed, fireImpulse);
          skinKit?.update(elapsed, fireImpulse);
        }
      : undefined;

  const dispose = (): void => {
    g.traverse((obj) => {
      const drawable = obj as THREE.Mesh | THREE.LineSegments;
      if ((drawable as THREE.Mesh).isMesh || (drawable as THREE.LineSegments).isLineSegments) {
        if (drawable.geometry && !SHARED_GEOS.has(drawable.geometry)) {
          drawable.geometry.dispose();
        }
        const mats = Array.isArray(drawable.material) ? drawable.material : [drawable.material];
        for (const m of mats) {
          if (m && !SHARED_STATIC_MATS.has(m)) {
            m.dispose();
          }
        }
      }
    });
    skinKit?.dispose();
    camo.disposeMatsAndTex();
  };

  return {
    root: g,
    muzzlePoint: new THREE.Vector3(0, 0.015, muzzleZ),
    adsOffset,
    holoSight,
    warheadMesh,
    railParts,
    updateCamo: combinedUpdateCamo,
    dispose,
  };
}

interface WeaponSkinAnchor {
  halfW: number;
  bodyY: number;
  midZ: number;
  barrelZ: number;
  muzzleZ: number;
  spanZ: number;
  scale: number;
}

const WEAPON_SKIN_ANCHORS: Record<WeaponId, WeaponSkinAnchor> = {
  p17: { halfW: 0.028, bodyY: 0.002, midZ: -0.055, barrelZ: -0.135, muzzleZ: -0.205, spanZ: 0.16, scale: 0.62 },
  deagle: { halfW: 0.034, bodyY: 0.004, midZ: -0.065, barrelZ: -0.165, muzzleZ: -0.245, spanZ: 0.2, scale: 0.74 },
  carbine: { halfW: 0.042, bodyY: 0.002, midZ: -0.12, barrelZ: -0.38, muzzleZ: -0.68, spanZ: 0.34, scale: 1.0 },
  smg: { halfW: 0.038, bodyY: 0.004, midZ: -0.1, barrelZ: -0.32, muzzleZ: -0.49, spanZ: 0.28, scale: 0.88 },
  shotgun: { halfW: 0.038, bodyY: -0.004, midZ: -0.14, barrelZ: -0.46, muzzleZ: -0.76, spanZ: 0.36, scale: 0.96 },
  rifle: { halfW: 0.044, bodyY: 0.0, midZ: -0.14, barrelZ: -0.44, muzzleZ: -0.8, spanZ: 0.38, scale: 1.04 },
  autoshotgun: { halfW: 0.049, bodyY: -0.006, midZ: -0.14, barrelZ: -0.42, muzzleZ: -0.67, spanZ: 0.34, scale: 1.02 },
  sniper: { halfW: 0.046, bodyY: 0.004, midZ: -0.16, barrelZ: -0.56, muzzleZ: -0.94, spanZ: 0.44, scale: 1.08 },
  lmg: { halfW: 0.055, bodyY: -0.008, midZ: -0.14, barrelZ: -0.46, muzzleZ: -0.8, spanZ: 0.38, scale: 1.1 },
  rpg: { halfW: 0.056, bodyY: 0.0, midZ: -0.14, barrelZ: -0.42, muzzleZ: -0.66, spanZ: 0.38, scale: 1.05 },
  railgun: { halfW: 0.054, bodyY: 0.004, midZ: -0.16, barrelZ: -0.48, muzzleZ: -0.8, spanZ: 0.42, scale: 1.08 },
  poopgun: { halfW: 0.056, bodyY: 0.004, midZ: -0.12, barrelZ: -0.42, muzzleZ: -0.72, spanZ: 0.36, scale: 1.02 },
  chickengun: { halfW: 0.052, bodyY: 0.004, midZ: -0.12, barrelZ: -0.4, muzzleZ: -0.74, spanZ: 0.36, scale: 1.0 },
  vineboom: { halfW: 0.062, bodyY: 0.004, midZ: -0.14, barrelZ: -0.48, muzzleZ: -0.72, spanZ: 0.4, scale: 1.06 },
  jupiter2011: { halfW: 0.064, bodyY: 0.008, midZ: -0.14, barrelZ: -0.5, muzzleZ: -0.78, spanZ: 0.42, scale: 1.08 },
};

function createSkinEnergyShader(
  colorA: number,
  colorB: number,
  mode: 'holo' | 'magma' | 'void' | 'prismatic'
): { mat: THREE.ShaderMaterial; uniforms: { uTime: { value: number }; uPulse: { value: number } } } {
  const modeId = mode === 'holo' ? 0.0 : mode === 'magma' ? 1.0 : mode === 'void' ? 2.0 : 3.0;
  const uniforms = {
    uTime: { value: 0 },
    uPulse: { value: 0 },
    uColorA: { value: new THREE.Color(colorA) },
    uColorB: { value: new THREE.Color(colorB) },
    uMode: { value: modeId },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: mode === 'holo' || mode === 'void',
    depthWrite: mode !== 'holo',
    blending: mode === 'holo' || mode === 'void' ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        vUv = uv;
        vPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPulse;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uMode;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;

      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.0);
        if (uMode < 0.5) {
          // Cyber Holo Scanlines & Data Surges
          float scan = 0.55 + 0.45 * sin(vUv.y * 42.0 - uTime * 9.5 + vUv.x * 10.0);
          float surge = smoothstep(0.65, 1.0, sin(vUv.x * 16.0 - uTime * 6.5));
          vec3 col = mix(uColorA, uColorB, fresnel * 0.65 + surge * 0.55);
          float alpha = clamp(0.32 + fresnel * 0.55 + scan * 0.25 + uPulse * 0.35, 0.0, 0.96);
          gl_FragColor = vec4(col * (1.2 + uPulse * 1.1 + surge * 0.6), alpha);
        } else if (uMode < 1.5) {
          // Boiling Molten Magma Core
          float wave1 = sin(vUv.x * 18.0 + uTime * 3.4) * cos(vUv.y * 14.0 - uTime * 2.6);
          float wave2 = sin((vUv.x + vUv.y) * 26.0 - uTime * 5.2);
          float heat = clamp(0.45 + 0.35 * wave1 + 0.25 * wave2 + uPulse * 0.55, 0.0, 1.0);
          vec3 col = mix(uColorA, uColorB, heat);
          col += vec3(1.0, 0.92, 0.72) * pow(heat, 3.0) * (0.65 + uPulse * 0.9);
          gl_FragColor = vec4(col * (1.15 + uPulse * 0.85), 1.0);
        } else if (uMode < 2.5) {
          // Cosmic Void Singularity Plasma Ring
          float swirl = 0.5 + 0.5 * sin(vUv.x * 30.0 - uTime * 7.0 + sin(vUv.y * 12.0 + uTime * 3.0));
          vec3 col = mix(uColorA, uColorB, swirl * 0.75 + fresnel * 0.45);
          col += vec3(1.0, 0.85, 1.0) * pow(swirl, 4.0) * (0.6 + uPulse * 0.8);
          float alpha = clamp(0.55 + fresnel * 0.4 + swirl * 0.25 + uPulse * 0.25, 0.0, 0.98);
          gl_FragColor = vec4(col * (1.25 + uPulse * 0.95), alpha);
        } else {
          // 24K Prismatic Damascus Sheen
          float band = 0.5 + 0.5 * sin(vUv.x * 22.0 + vUv.y * 14.0 - uTime * 3.8 + fresnel * 5.0);
          vec3 rainbow = 0.5 + 0.5 * cos(uTime * 1.9 + vUv.x * 6.28 + vec3(0.0, 2.1, 4.2));
          vec3 col = mix(uColorA, uColorB, band);
          col = mix(col, rainbow, fresnel * (0.42 + uPulse * 0.3));
          gl_FragColor = vec4(col * (1.1 + uPulse * 0.75), 1.0);
        }
      }
    `,
  });
  return { mat, uniforms };
}

function attachWeaponSkinKit(
  root: THREE.Group,
  weaponId: WeaponId,
  camoId: CamoId,
  camo: WeaponCamoPalette
): { update: (elapsed: number, fireImpulse: number) => void; dispose: () => void } | null {
  if (camoId === 'default') return null;
  const a = WEAPON_SKIN_ANCHORS[weaponId];
  const kit = new THREE.Group();
  root.add(kit);
  const ownedMats: THREE.Material[] = [];
  const s = a.scale;

  if (camoId === 'urban_hex') {
    // Angular titanium hex side-shrouds, vented muzzle compensator & pulsing tactical laser module
    const leftShroud = new THREE.Group();
    const rightShroud = new THREE.Group();
    [-1, 1].forEach((side) => {
      const grp = side < 0 ? leftShroud : rightShroud;
      const plate = box(0.011 * s, 0.04 * s, a.spanZ * 0.78, camo.primary, side * (a.halfW + 0.008 * s), a.bodyY - 0.002, a.midZ - a.spanZ * 0.28);
      plate.rotation.z = side * 0.24;
      const bevel = box(0.007 * s, 0.014 * s, a.spanZ * 0.62, camo.accent, side * (a.halfW + 0.014 * s), a.bodyY + 0.01 * s, a.midZ - a.spanZ * 0.26);
      bevel.rotation.z = side * 0.24;
      grp.add(plate, bevel);
      kit.add(grp);
      // Vented muzzle compensator cheek fins
      const fin = box(0.008 * s, 0.026 * s, 0.068 * s, camo.secondary, side * (a.halfW * 0.72), a.bodyY, a.muzzleZ + 0.01 * s);
      fin.rotation.y = side * 0.14;
      kit.add(fin);
    });
    // Side-mounted tactical laser module with pulsing reticle emitter
    const laserMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    ownedMats.push(laserMat);
    const mod = box(0.018 * s, 0.018 * s, 0.062 * s, camo.secondary, a.halfW + 0.012 * s, a.bodyY - 0.012 * s, a.barrelZ + 0.02 * s);
    const emitter = new THREE.Mesh(geoSphere(0.007 * s, 8, 8), laserMat);
    emitter.position.set(a.halfW + 0.012 * s, a.bodyY - 0.012 * s, a.barrelZ - 0.014 * s);
    const beamStub = cyl(0.0018 * s, 0.0018 * s, 0.09 * s, 6, laserMat, a.halfW + 0.012 * s, a.bodyY - 0.012 * s, a.barrelZ - 0.06 * s);
    kit.add(mod, emitter, beamStub);

    return {
      update: (elapsed, fireImpulse) => {
        const p = Math.max(0, Math.min(1.5, fireImpulse));
        const shift = Math.sin(elapsed * 2.5) * 0.0015 + p * 0.008 * s;
        leftShroud.position.x = -shift;
        rightShroud.position.x = shift;
        const sc = 0.85 + Math.sin(elapsed * 6.0) * 0.2 + p * 0.75;
        emitter.scale.setScalar(sc);
        beamStub.scale.set(1, 0.8 + p * 0.9, 1);
      },
      dispose: () => ownedMats.forEach((m) => m.dispose()),
    };
  }

  if (camoId === 'desert_viper') {
    // Serrated brass heat-shield gills, swept fang stabilizer fins & desert-mirage thermal glow
    const thermalMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    ownedMats.push(thermalMat);
    const gills: Array<{ mesh: THREE.Object3D; side: number; baseRotY: number }> = [];
    const gillCount = 4;
    for (let i = 0; i < gillCount; i++) {
      const gz = a.midZ - 0.04 * s - i * (a.spanZ * 0.2);
      [-1, 1].forEach((side) => {
        const gill = box(0.008 * s, 0.032 * s, 0.034 * s, camo.accent, side * (a.halfW + 0.009 * s), a.bodyY - 0.002, gz);
        const baseRotY = side * -0.34;
        gill.rotation.y = baseRotY;
        kit.add(gill);
        gills.push({ mesh: gill, side, baseRotY });
      });
    }
    const fangs: Array<{ mesh: THREE.Object3D; side: number }> = [];
    [-1, 1].forEach((side) => {
      const strip = box(0.004 * s, 0.01 * s, a.spanZ * 0.72, thermalMat, side * (a.halfW + 0.004 * s), a.bodyY - 0.002, a.midZ - a.spanZ * 0.35);
      const fang = new THREE.Mesh(geoCone(0.011 * s, 0.095 * s, 4), camo.accent);
      fang.rotation.x = -Math.PI / 2;
      fang.rotation.z = side * 0.25;
      fang.position.set(side * (a.halfW * 0.76), a.bodyY - 0.008 * s, a.muzzleZ - 0.028 * s);
      kit.add(strip, fang);
      fangs.push({ mesh: fang, side });
    });

    return {
      update: (elapsed, fireImpulse) => {
        const p = Math.max(0, Math.min(1.5, fireImpulse));
        for (let i = 0; i < gills.length; i++) {
          const gItem = gills[i];
          const wave = Math.sin(elapsed * 3.8 - i * 0.5) * 0.06;
          gItem.mesh.rotation.y = gItem.baseRotY - gItem.side * (wave + p * 0.32);
        }
        for (let i = 0; i < fangs.length; i++) {
          fangs[i].mesh.position.z = a.muzzleZ - 0.028 * s - p * 0.015 * s;
        }
        thermalMat.color.setHSL(0.09 + Math.sin(elapsed * 4.5) * 0.025, 0.96, 0.54 + p * 0.18);
      },
      dispose: () => ownedMats.forEach((m) => m.dispose()),
    };
  }

  if (camoId === 'crimson_carbon') {
    // Swept 3K carbon-fiber aero winglets, crimson muzzle fangs & fire-reactive overdrive vents
    const ventGlowMat = new THREE.MeshBasicMaterial({ color: 0xff2a3c });
    ownedMats.push(ventGlowMat);
    const winglets: Array<{ grp: THREE.Group; side: number; baseX: number }> = [];
    [-1, 1].forEach((side) => {
      const grp = new THREE.Group();
      const baseX = side * (a.halfW + 0.01 * s);
      grp.position.set(baseX, a.bodyY - 0.004, a.midZ - a.spanZ * 0.16);
      const wing = box(0.026 * s, 0.01 * s, a.spanZ * 0.58, camo.primary, side * 0.008 * s, 0, 0);
      wing.rotation.z = side * -0.42;
      wing.rotation.y = side * -0.14;
      const edge = box(0.005 * s, 0.012 * s, a.spanZ * 0.56, ventGlowMat, side * 0.02 * s, -0.006 * s, 0);
      edge.rotation.z = side * -0.42;
      edge.rotation.y = side * -0.14;
      grp.add(wing, edge);
      kit.add(grp);
      winglets.push({ grp, side, baseX });

      // Wicked twin crimson muzzle fangs
      const fang = new THREE.Mesh(geoCone(0.012 * s, 0.11 * s, 4), camo.accent);
      fang.rotation.x = -Math.PI / 2;
      fang.position.set(side * (a.halfW * 0.72), a.bodyY - 0.012 * s, a.muzzleZ - 0.036 * s);
      kit.add(fang);
    });
    // Under-barrel overdrive exhaust vent strips
    const ventL = box(0.006 * s, 0.012 * s, a.spanZ * 0.44, ventGlowMat, -(a.halfW + 0.005 * s), a.bodyY - 0.015 * s, a.barrelZ + 0.04 * s);
    const ventR = box(0.006 * s, 0.012 * s, a.spanZ * 0.44, ventGlowMat, a.halfW + 0.005 * s, a.bodyY - 0.015 * s, a.barrelZ + 0.04 * s);
    kit.add(ventL, ventR);

    return {
      update: (elapsed, fireImpulse) => {
        const p = Math.max(0, Math.min(1.5, fireImpulse));
        for (let i = 0; i < winglets.length; i++) {
          const w = winglets[i];
          const flare = Math.sin(elapsed * 3.0) * 0.002 + p * 0.014 * s;
          w.grp.position.x = w.baseX + w.side * flare;
          w.grp.rotation.y = -w.side * p * 0.18;
        }
        const bright = 0.5 + Math.sin(elapsed * 5.0) * 0.08 + p * 0.22;
        ventGlowMat.color.setHSL(0.985, 0.95, Math.min(0.88, bright));
      },
      dispose: () => ownedMats.forEach((m) => m.dispose()),
    };
  }

  if (camoId === 'arctic_cryo') {
    // Glacial barrel blades, cryo-coolant manifolds & 4 levitating orbiting frost shards
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.1,
      metalness: 0.18,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    });
    const cryoGlowMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    ownedMats.push(iceMat, cryoGlowMat);
    [-1, 1].forEach((side) => {
      // Swept glacial barrel blade
      const blade = new THREE.Mesh(geoCone(0.016 * s, a.spanZ * 0.72, 4), iceMat);
      blade.rotation.x = -Math.PI / 2;
      blade.scale.set(0.45, 1.0, 1.35);
      blade.position.set(side * (a.halfW + 0.01 * s), a.bodyY - 0.008 * s, a.barrelZ - 0.02 * s);
      // Cryo coolant manifold pipe
      const pipe = cyl(0.007 * s, 0.007 * s, a.spanZ * 0.65, 8, cryoGlowMat, side * (a.halfW + 0.005 * s), a.bodyY - 0.022 * s, a.midZ - a.spanZ * 0.25);
      kit.add(blade, pipe);
    });
    const shards: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const sh = new THREE.Mesh(geoOcta(0.014 * s, 0), iceMat);
      sh.scale.set(0.65, 1.55, 0.65);
      kit.add(sh);
      shards.push(sh);
    }

    return {
      update: (elapsed, fireImpulse) => {
        const p = Math.max(0, Math.min(1.5, fireImpulse));
        const orbitR = a.halfW + 0.032 * s + p * 0.014 * s;
        for (let i = 0; i < shards.length; i++) {
          const ang = elapsed * (2.1 + p * 2.2) + (i / shards.length) * Math.PI * 2;
          // Keep orbit slightly depressed vertically so top ADS sightline stays crystal clear
          shards[i].position.set(
            Math.cos(ang) * orbitR,
            a.bodyY - 0.018 * s + Math.sin(ang) * (0.024 * s),
            a.barrelZ + Math.sin(elapsed * 2.5 + i * 1.4) * (a.spanZ * 0.26)
          );
          shards[i].rotation.set(elapsed * 2.4 + i, elapsed * 3.1, i * 0.8);
        }
        iceMat.emissiveIntensity = 0.6 + Math.sin(elapsed * 3.2) * 0.25 + p * 0.9;
      },
      dispose: () => ownedMats.forEach((m) => m.dispose()),
    };
  }

  if (camoId === 'bio_reactor') {
    // Twin pressurized mutagen canisters, hazard collars & surging plasma coils
    const bioGlowMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.3 });
    ownedMats.push(bioGlowMat, hazardMat);
    const canisters: THREE.Mesh[] = [];
    [-1, 1].forEach((side) => {
      const can = cyl(0.015 * s, 0.015 * s, a.spanZ * 0.46, 10, bioGlowMat, side * (a.halfW + 0.015 * s), a.bodyY - 0.008 * s, a.midZ - a.spanZ * 0.14);
      const capF = cyl(0.018 * s, 0.018 * s, 0.016 * s, 10, hazardMat, side * (a.halfW + 0.015 * s), a.bodyY - 0.008 * s, a.midZ - a.spanZ * 0.37);
      const capB = cyl(0.018 * s, 0.018 * s, 0.016 * s, 10, hazardMat, side * (a.halfW + 0.015 * s), a.bodyY - 0.008 * s, a.midZ + a.spanZ * 0.09);
      kit.add(can, capF, capB);
      canisters.push(can);
    });
    const coils: THREE.Mesh[] = [];
    for (let c = 0; c < 3; c++) {
      const ring = new THREE.Mesh(geoTorus(a.halfW + 0.014 * s, 0.0045 * s, 6, 18), bioGlowMat);
      ring.position.set(0, a.bodyY - 0.004 * s, a.barrelZ + 0.08 * s - c * (0.08 * s));
      kit.add(ring);
      coils.push(ring);
    }

    return {
      update: (elapsed, fireImpulse) => {
        const p = Math.max(0, Math.min(1.5, fireImpulse));
        const throb = 1.0 + Math.sin(elapsed * 4.5) * 0.1 + p * 0.25;
        for (let i = 0; i < canisters.length; i++) {
          canisters[i].scale.set(throb, 1, throb);
        }
        for (let c = 0; c < coils.length; c++) {
          const wave = 1.0 + Math.sin(elapsed * 6.5 - c * 1.15) * 0.1 + p * 0.16;
          coils[c].scale.setScalar(wave);
        }
        bioGlowMat.color.setHSL(0.41 + Math.sin(elapsed * 3.8) * 0.04, 0.92, Math.min(0.84, 0.54 + p * 0.2));
      },
      dispose: () => ownedMats.forEach((m) => m.dispose()),
    };
  }

  if (camoId === 'neon_cyber') {
    // Levitating GLSL holo-rails, counter-rotating neon barrel gyro rings & plasma data surges
    const holoShader = createSkinEnergyShader(0x06b6d4, 0xa855f7, 'holo');
    const gyroMatA = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const gyroMatB = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
    ownedMats.push(holoShader.mat, gyroMatA, gyroMatB);

    const holoRails: Array<{ mesh: THREE.Mesh; side: number; baseX: number }> = [];
    [-1, 1].forEach((side) => {
      const baseX = side * (a.halfW + 0.022 * s);
      const rail = box(0.006 * s, 0.022 * s, a.spanZ * 0.92, holoShader.mat, baseX, a.bodyY - 0.004 * s, a.barrelZ + 0.04 * s);
      kit.add(rail);
      holoRails.push({ mesh: rail, side, baseX });
    });

    // Wide counter-rotating gyro rings around the forward barrel (open center preserves ADS sightline)
    const gyroR = a.halfW + 0.028 * s;
    const gyroOuter = new THREE.Mesh(geoTorus(gyroR, 0.0045 * s, 6, 22), gyroMatA);
    gyroOuter.position.set(0, a.bodyY - 0.002 * s, a.barrelZ - 0.06 * s);
    const gyroInner = new THREE.Mesh(geoTorus(gyroR * 0.84, 0.0038 * s, 6, 18), gyroMatB);
    gyroInner.position.set(0, a.bodyY - 0.002 * s, a.barrelZ - 0.06 * s);
    // Add cardinal gyro nodes so rotation is super visible!
    for (let n = 0; n < 4; n++) {
      const ang = (n / 4) * Math.PI * 2;
      gyroOuter.add(box(0.011 * s, 0.011 * s, 0.014 * s, gyroMatA, Math.cos(ang) * gyroR, Math.sin(ang) * gyroR, 0));
    }
    kit.add(gyroOuter, gyroInner);
    let spinAccum = 0;
    let lastT = 0;

    return {
      update: (elapsed, fireImpulse) => {
        const dt = lastT > 0 ? Math.min(0.05, Math.max(0, elapsed - lastT)) : 0.016;
        lastT = elapsed;
        const p = Math.max(0, Math.min(1.5, fireImpulse));
        spinAccum += dt * (2.6 + p * 10.5);
        holoShader.uniforms.uTime.value = elapsed;
        holoShader.uniforms.uPulse.value = p;
        gyroOuter.rotation.z = spinAccum;
        gyroInner.rotation.z = -spinAccum * 1.45;
        gyroInner.rotation.y = Math.sin(elapsed * 2.2) * 0.25;
        for (let i = 0; i < holoRails.length; i++) {
          const hr = holoRails[i];
          hr.mesh.position.x = hr.baseX + hr.side * (Math.sin(elapsed * 4.2 + i * Math.PI) * 0.0035 * s + p * 0.012 * s);
        }
      },
      dispose: () => ownedMats.forEach((m) => m.dispose()),
    };
  }

  if (camoId === 'molten_obsidian') {
    // Breathing volcanic obsidian armor plates, GLSL molten fissure core, magma fangs & orbiting embers
    const magmaShader = createSkinEnergyShader(0xb91c1c, 0xf97316, 'magma');
    const obsMat = new THREE.MeshStandardMaterial({ color: 0x18131a, roughness: 0.22, metalness: 0.68 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
    ownedMats.push(magmaShader.mat, obsMat, emberMat);

    const plates: Array<{ grp: THREE.Group; side: number; baseX: number }> = [];
    [-1, 1].forEach((side) => {
      // Glowing molten fissure strip tucked right inside the armor shell
      const core = box(0.008 * s, 0.028 * s, a.spanZ * 0.8, magmaShader.mat, side * (a.halfW + 0.004 * s), a.bodyY - 0.003 * s, a.midZ - a.spanZ * 0.3);
      kit.add(core);
      // Split jagged breathing obsidian armor shell
      const grp = new THREE.Group();
      const baseX = side * (a.halfW + 0.012 * s);
      grp.position.set(baseX, a.bodyY - 0.003 * s, a.midZ - a.spanZ * 0.28);
      const topPlate = box(0.01 * s, 0.02 * s, a.spanZ * 0.72, obsMat, 0, 0.012 * s, 0);
      topPlate.rotation.z = side * 0.28;
      const botPlate = box(0.01 * s, 0.02 * s, a.spanZ * 0.68, obsMat, 0, -0.014 * s, -0.01 * s);
      botPlate.rotation.z = -side * 0.28;
      const spike = new THREE.Mesh(geoCone(0.013 * s, 0.062 * s, 5), obsMat);
      spike.rotation.z = -side * 1.15;
      spike.position.set(side * 0.012 * s, 0.006 * s, -a.spanZ * 0.22);
      grp.add(topPlate, botPlate, spike);
      kit.add(grp);
      plates.push({ grp, side, baseX });

      // Jagged molten muzzle fangs
      const fang = new THREE.Mesh(geoCone(0.013 * s, 0.115 * s, 5), magmaShader.mat);
      fang.rotation.x = -Math.PI / 2;
      fang.position.set(side * (a.halfW * 0.78), a.bodyY - 0.01 * s, a.muzzleZ - 0.038 * s);
      kit.add(fang);
    });
    const embers: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const em = new THREE.Mesh(geoOcta(0.0085 * s, 0), emberMat);
      kit.add(em);
      embers.push(em);
    }

    return {
      update: (elapsed, fireImpulse) => {
        const p = Math.max(0, Math.min(1.5, fireImpulse));
        magmaShader.uniforms.uTime.value = elapsed;
        magmaShader.uniforms.uPulse.value = p;
        const breathe = (0.5 + 0.5 * Math.sin(elapsed * 2.8)) * 0.006 * s + p * 0.016 * s;
        for (let i = 0; i < plates.length; i++) {
          const pl = plates[i];
          pl.grp.position.x = pl.baseX + pl.side * breathe;
          pl.grp.rotation.z = pl.side * (breathe * 6.5);
        }
        const orbitR = a.halfW + 0.036 * s + p * 0.016 * s;
        for (let i = 0; i < embers.length; i++) {
          const ang = elapsed * (2.6 + p * 2.5) + (i / embers.length) * Math.PI * 2;
          embers[i].position.set(
            Math.cos(ang) * orbitR,
            a.bodyY - 0.014 * s + Math.sin(ang * 1.5) * 0.025 * s,
            a.barrelZ + Math.cos(elapsed * 1.9 + i * 1.3) * (a.spanZ * 0.36)
          );
          embers[i].rotation.set(elapsed * 4, elapsed * 3, i);
          embers[i].scale.setScalar(0.8 + Math.sin(elapsed * 8 + i) * 0.3 + p * 0.5);
        }
      },
      dispose: () => ownedMats.forEach((m) => m.dispose()),
    };
  }

  if (camoId === 'void_nebula') {
    // Dark-matter containment prongs, orbiting GLSL plasma singularity ring & levitating void prisms
    const voidShader = createSkinEnergyShader(0x7e22ce, 0xe879f9, 'void');
    const darkMatterMat = new THREE.MeshStandardMaterial({ color: 0x160a2e, roughness: 0.18, metalness: 0.88 });
    ownedMats.push(voidShader.mat, darkMatterMat);

    const prongs: Array<{ mesh: THREE.Object3D; side: number; baseX: number }> = [];
    [-1, 1].forEach((side) => {
      const baseX = side * (a.halfW + 0.014 * s);
      const prong = new THREE.Mesh(geoCone(0.014 * s, a.spanZ * 0.72, 4), darkMatterMat);
      prong.rotation.x = -Math.PI / 2;
      prong.position.set(baseX, a.bodyY - 0.008 * s, a.barrelZ - 0.04 * s);
      kit.add(prong);
      prongs.push({ mesh: prong, side, baseX });
    });

    // Orbiting custom GLSL cosmic plasma singularity ring
    const ringPivot = new THREE.Group();
    ringPivot.position.set(0, a.bodyY - 0.004 * s, a.barrelZ - 0.04 * s);
    const singRing = new THREE.Mesh(geoTorus(a.halfW + 0.036 * s, 0.0075 * s, 8, 28), voidShader.mat);
    ringPivot.add(singRing);
    kit.add(ringPivot);

    const prisms: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const pr = new THREE.Mesh(geoOcta(0.013 * s, 0), voidShader.mat);
      pr.scale.set(0.65, 1.5, 0.65);
      kit.add(pr);
      prisms.push(pr);
    }

    return {
      update: (elapsed, fireImpulse) => {
        const p = Math.max(0, Math.min(1.5, fireImpulse));
        voidShader.uniforms.uTime.value = elapsed;
        voidShader.uniforms.uPulse.value = p;
        ringPivot.rotation.z = elapsed * (2.4 + p * 3.5);
        ringPivot.rotation.x = 0.28 + Math.sin(elapsed * 1.8) * 0.14;
        ringPivot.rotation.y = Math.cos(elapsed * 1.5) * 0.18;
        for (let i = 0; i < prongs.length; i++) {
          const prg = prongs[i];
          prg.mesh.position.x = prg.baseX + prg.side * (Math.sin(elapsed * 3.2) * 0.003 * s + p * 0.014 * s);
        }
        const orbitR = a.halfW + 0.04 * s + p * 0.016 * s;
        for (let i = 0; i < prisms.length; i++) {
          const ang = -elapsed * (1.8 + p * 2.0) + (i / prisms.length) * Math.PI * 2;
          prisms[i].position.set(
            Math.cos(ang) * orbitR,
            a.bodyY - 0.016 * s + Math.sin(ang) * 0.022 * s,
            a.midZ - a.spanZ * 0.28 + Math.sin(elapsed * 2.4 + i) * 0.07 * s
          );
          prisms[i].rotation.set(elapsed * 2.5, elapsed * 3.2 + i, 0);
        }
      },
      dispose: () => ownedMats.forEach((m) => m.dispose()),
    };
  }

  // prismatic_gold: Mastery 24K royal filigree shroud, gilded crown fins & orbiting prismatic diamond satellites
  const prismShader = createSkinEnergyShader(0xf59e0b, 0xfef08a, 'prismatic');
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    metalness: 0.96,
    roughness: 0.12,
    clearcoat: 1.0,
    iridescence: 0.75,
    iridescenceIOR: 1.45,
  });
  ownedMats.push(prismShader.mat, goldMat);

  const crownFins: Array<{ mesh: THREE.Object3D; side: number; baseX: number }> = [];
  [-1, 1].forEach((side) => {
    const baseX = side * (a.halfW + 0.011 * s);
    // Royal gilded filigree side-shroud
    const shroud = box(0.01 * s, 0.036 * s, a.spanZ * 0.78, goldMat, baseX, a.bodyY - 0.002 * s, a.midZ - a.spanZ * 0.26);
    shroud.rotation.z = side * 0.18;
    const trim = box(0.005 * s, 0.012 * s, a.spanZ * 0.74, prismShader.mat, side * (a.halfW + 0.016 * s), a.bodyY - 0.002 * s, a.midZ - a.spanZ * 0.26);
    // Swept gilded crown-wing fins flanking the barrel
    const fin = new THREE.Mesh(geoCone(0.015 * s, 0.125 * s, 4), goldMat);
    fin.rotation.x = -Math.PI / 2;
    fin.rotation.z = side * 0.35;
    fin.position.set(baseX + side * 0.006 * s, a.bodyY - 0.006 * s, a.muzzleZ - 0.025 * s);
    kit.add(shroud, trim, fin);
    crownFins.push({ mesh: fin, side, baseX: baseX + side * 0.006 * s });
  });
  const diamonds: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const dm = new THREE.Mesh(geoOcta(0.013 * s, 0), prismShader.mat);
    kit.add(dm);
    diamonds.push(dm);
  }

  return {
    update: (elapsed, fireImpulse) => {
      const p = Math.max(0, Math.min(1.5, fireImpulse));
      prismShader.uniforms.uTime.value = elapsed;
      prismShader.uniforms.uPulse.value = p;
      goldMat.iridescenceIOR = 1.4 + Math.sin(elapsed * 2.2) * 0.25;
      for (let i = 0; i < crownFins.length; i++) {
        const cf = crownFins[i];
        cf.mesh.position.x = cf.baseX + cf.side * (Math.sin(elapsed * 2.5) * 0.002 * s + p * 0.012 * s);
      }
      const orbitR = a.halfW + 0.036 * s + p * 0.014 * s;
      for (let i = 0; i < diamonds.length; i++) {
        const ang = elapsed * (2.2 + p * 2.4) + (i / diamonds.length) * Math.PI * 2;
        diamonds[i].position.set(
          Math.cos(ang) * orbitR,
          a.bodyY - 0.016 * s + Math.sin(ang) * 0.024 * s,
          a.barrelZ + Math.cos(elapsed * 2.0 + i * 1.5) * (a.spanZ * 0.24)
        );
        diamonds[i].rotation.set(elapsed * 3.0 + i, elapsed * 3.8, i * 0.7);
      }
    },
    dispose: () => ownedMats.forEach((m) => m.dispose()),
  };
}

// =========================================================================
// DYNAMIC MAP-THEMED ZOMBIE EYE GLOWING EMISSION SHADERS
// =========================================================================
const ZOMBIE_EYE_TIME_UNIFORM = { value: 0 };
const ZOMBIE_EYE_TENSION_UNIFORM = { value: 0.25 };

export function updateZombieEyeShaders(elapsed: number, tension: number): void {
  ZOMBIE_EYE_TIME_UNIFORM.value = elapsed;
  ZOMBIE_EYE_TENSION_UNIFORM.value = THREE.MathUtils.clamp(tension, 0, 1);
}

interface ZombieEyeThemeDef {
  colorA: number;
  colorB: number;
  haloKey: keyof typeof BLOOM_TEXTURES;
}

const ZOMBIE_MAP_EYE_THEMES: Record<MapStage, ZombieEyeThemeDef> = {
  // 1: Military Outpost — Crimson Predator ↔ Tactical Amber Flare
  1: { colorA: 0xff2424, colorB: 0xff9f1c, haloKey: 'red' },
  // 2: Toxic Reactor Yard — Acid Lime ↔ Radioactive Emerald
  2: { colorA: 0xa3e635, colorB: 0x22c55e, haloKey: 'green' },
  // 3: Bio-Research Citadel — Electric Bio-Cyan ↔ Plasma Indigo
  3: { colorA: 0x38bdf8, colorB: 0x818cf8, haloKey: 'cyan' },
  // 4: Obsidian Rift Nexus — Molten Magma Orange ↔ Solar Incandescent Gold
  4: { colorA: 0xff5a1f, colorB: 0xfde047, haloKey: 'amber' },
  // 5: Cryo Spire Outpost — Glacial Ice Cyan ↔ Blizzard White-Blue
  5: { colorA: 0x67e8f9, colorB: 0xe0f2fe, haloKey: 'cyan' },
  // 6: Astral Void Sanctuary — Eldritch Void Violet ↔ Star-Gold Eclipse
  6: { colorA: 0xd946ef, colorB: 0xfacc15, haloKey: 'purple' },
  // 7: Shattered Frontier Valley — Dust-Storm Lantern Amber ↔ Blood-Moon Crimson
  7: { colorA: 0xf59e0b, colorB: 0xef4444, haloKey: 'amber' },
};

function getZombieEyeShaderMaterial(mapStage: MapStage, classEyeHex: number, isBoss: boolean): THREE.ShaderMaterial {
  const key = `z:eyeShader:${mapStage}:${classEyeHex}:${isBoss ? 1 : 0}`;
  return getSharedMat(key, () => {
    const eyeTheme = ZOMBIE_MAP_EYE_THEMES[mapStage] ?? ZOMBIE_MAP_EYE_THEMES[1];
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: ZOMBIE_EYE_TIME_UNIFORM,
        uTension: ZOMBIE_EYE_TENSION_UNIFORM,
        uColorA: { value: new THREE.Color(eyeTheme.colorA) },
        uColorB: { value: new THREE.Color(eyeTheme.colorB) },
        uClassColor: { value: new THREE.Color(classEyeHex) },
        uClassWeight: { value: isBoss ? 0.34 : 0.22 },
        uIntensity: { value: isBoss ? 2.15 : 1.65 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = normalize(position);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uTension;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uClassColor;
        uniform float uClassWeight;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;

        void main() {
          float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
          float fresnel = pow(1.0 - ndv, 1.85);
          float core = pow(ndv, 2.4);

          // Atmospheric dynamic hue shift driven by time + combat tension
          float shiftSpeed = 1.6 + uTension * 3.8;
          float shiftWave = 0.5 + 0.5 * sin(uTime * shiftSpeed + vLocalPos.y * 2.5);
          float pulse = 0.86 + 0.14 * sin(uTime * (3.2 + uTension * 5.2));
          float tensionFlicker = 1.0 + uTension * 0.22 * sin(uTime * 15.0 + vLocalPos.x * 4.0);

          vec3 mapShiftCol = mix(uColorA, uColorB, shiftWave * (0.45 + uTension * 0.55));
          vec3 baseCol = mix(mapShiftCol, uClassColor, uClassWeight);

          // Blazing white-hot iris core + intense Fresnel corona glow
          vec3 finalCol = baseCol * (uIntensity * (1.0 + uTension * 0.45)) * pulse * tensionFlicker;
          finalCol += vec3(1.0, 0.97, 0.92) * core * (0.65 + uTension * 0.45);
          finalCol += mapShiftCol * fresnel * (0.9 + uTension * 0.6);

          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
      toneMapped: false,
    });
  }) as THREE.ShaderMaterial;
}

const edgeGeoCache = new Map<string, THREE.EdgesGeometry>();
function geoEdgesBox(w: number, h: number, d: number): THREE.EdgesGeometry {
  const k = `eb:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`;
  let g = edgeGeoCache.get(k);
  if (!g) {
    g = new THREE.EdgesGeometry(geoBox(w, h, d));
    edgeGeoCache.set(k, g);
    SHARED_GEOS.add(g);
  }
  return g;
}

function geoEdgesOcta(r: number, detail = 0): THREE.EdgesGeometry {
  const k = `eo:${r.toFixed(3)}:${detail}`;
  let g = edgeGeoCache.get(k);
  if (!g) {
    g = new THREE.EdgesGeometry(geoOcta(r, detail));
    edgeGeoCache.set(k, g);
    SHARED_GEOS.add(g);
  }
  return g;
}

function geoEdgesCyl(rt: number, rb: number, h: number, seg = 6): THREE.EdgesGeometry {
  const k = `ec:${rt.toFixed(3)}:${rb.toFixed(3)}:${h.toFixed(3)}:${seg}`;
  let g = edgeGeoCache.get(k);
  if (!g) {
    g = new THREE.EdgesGeometry(geoCyl(rt, rb, h, seg));
    edgeGeoCache.set(k, g);
    SHARED_GEOS.add(g);
  }
  return g;
}

function getWireLineMat(hex: number, opacity = 0.92): THREE.LineBasicMaterial {
  return getSharedMat(`sp:wire:${hex}:${opacity.toFixed(2)}`, () =>
    new THREE.LineBasicMaterial({
      color: hex,
      transparent: opacity < 0.99,
      opacity,
    })
  ) as THREE.LineBasicMaterial;
}

export function buildZombieMesh(typeKey: ZombieTypeKey, mapStage: MapStage = 1): ZombieRig {
  const cfg = ZOMBIE_TYPES[typeKey];
  const spec = SPECTER_VISUAL_SPECS[typeKey];
  const sector = SECTOR_SIM_THEMES[mapStage] ?? SECTOR_SIM_THEMES[1];
  const group = new THREE.Group();
  const glowSacs: THREE.Object3D[] = [];

  // Per-specter materials (isolated so hit flashes never tint neighboring specters)
  const hullMat = new THREE.MeshStandardMaterial({
    map: getSpecterHullTexture(spec.hullHex, spec.wireHex),
    color: 0xffffff,
    roughness: 0.74,
    metalness: 0.28,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: spec.armorHex,
    roughness: 0.34,
    metalness: 0.78,
  });
  const hitMaterials: THREE.MeshStandardMaterial[] = [hullMat, armorMat];

  // Shared wireframe, emissive core, and pixel-mask materials
  const wireMat = getWireLineMat(spec.wireHex, 0.95);
  const wireGhostMat = getWireLineMat(spec.wireHex, 0.55);
  const sectorWireMat = getWireLineMat(sector.accentHex, 0.85);
  const chalkWireMat = getWireLineMat(0xfdeaea, 0.78);
  const darkChromeMat = getSharedMat('sp:chrome', () =>
    new THREE.MeshStandardMaterial({ color: 0x1a1012, roughness: 0.22, metalness: 0.9 })
  );
  const coreShaderMat = getZombieEyeShaderMaterial(mapStage, spec.coreHex, !!cfg.isBoss);
  const coreBasicMat = getSharedMat(`sp:core:${spec.coreHex}`, () =>
    new THREE.MeshBasicMaterial({ color: spec.coreHex, toneMapped: false })
  );
  const sectorGlowMat = getSharedMat(`sp:secGlow:${sector.accentHex}`, () =>
    new THREE.MeshBasicMaterial({ color: sector.accentHex, toneMapped: false })
  );
  const maskTex = getSpecterPixelMaskTexture(typeKey, mapStage);
  const pixelMaskMat = getSharedMat(`sp:mask:${typeKey}:${mapStage}`, () =>
    new THREE.MeshBasicMaterial({ map: maskTex, toneMapped: false })
  );

  // Archetype proportions (distinct silhouettes across all 9 classes)
  let torsoW = 0.54, torsoH = 0.74, torsoD = 0.34, torsoTilt = 0.08;
  let headScale = 1.04, armLen = 0.7, armThick = 0.105, armX = 0.42;
  let legLen = 0.76, legThick = 0.12, legX = 0.17;

  if (typeKey === 'sprinter') {
    torsoW = 0.44; torsoH = 0.72; torsoD = 0.28; torsoTilt = 0.34;
    headScale = 0.96; armLen = 0.84; armThick = 0.088; armX = 0.34; legLen = 0.82; legThick = 0.105; legX = 0.15;
  } else if (typeKey === 'spitter') {
    torsoW = 0.76; torsoH = 0.76; torsoD = 0.52; torsoTilt = -0.05;
    headScale = 1.08; armLen = 0.66; armThick = 0.1; armX = 0.5; legLen = 0.7; legThick = 0.135; legX = 0.21;
  } else if (typeKey === 'healer') {
    torsoW = 0.56; torsoH = 0.78; torsoD = 0.36; torsoTilt = 0.03;
    headScale = 1.1; armThick = 0.11; armX = 0.44;
  } else if (typeKey === 'leaper') {
    torsoW = 0.48; torsoH = 0.66; torsoD = 0.36; torsoTilt = 0.44;
    headScale = 0.98; armLen = 0.9; armThick = 0.092; armX = 0.38; legLen = 0.78; legThick = 0.115; legX = 0.18;
  } else if (typeKey === 'tank') {
    torsoW = 0.96; torsoH = 0.9; torsoD = 0.62; torsoTilt = 0.12;
    headScale = 1.02; armLen = 0.88; armThick = 0.19; armX = 0.68; legThick = 0.185; legX = 0.26;
  } else if (cfg.isBoss) {
    torsoW = 0.92; torsoH = 0.96; torsoD = 0.58; torsoTilt = 0.1;
    headScale = 1.18; armLen = 0.92; armThick = 0.175; armX = 0.66; legLen = 0.8; legThick = 0.175; legX = 0.25;
  }

  // 1. Faceted Obsidian Core Torso + Outer Wireframe Glitch Shell + Glowing Data Core
  const torso = new THREE.Group();
  torso.position.set(0, 1.22, 0);
  torso.rotation.x = torsoTilt;
  group.add(torso);

  const upperCore = new THREE.Mesh(geoCyl(torsoW * 0.62, torsoW * 0.42, torsoH * 0.68, 6), hullMat);
  upperCore.scale.set(1, 1, torsoD / (torsoW * 0.95));
  upperCore.position.y = torsoH * 0.08;
  upperCore.castShadow = true;
  torso.add(upperCore);

  // Outer hovering wireframe torso cage (slightly larger & subtly skewed for glitch-specter aesthetic)
  const torsoWire = new THREE.LineSegments(
    geoEdgesBox(torsoW * 1.12, torsoH * 0.78, torsoD * 1.18),
    wireMat
  );
  torsoWire.position.set(0, torsoH * 0.06, 0);
  torsoWire.rotation.z = typeKey === 'shambler' ? 0.06 : 0;
  torso.add(torsoWire);

  // Secondary offset glitch echo wireframe frame
  const torsoEchoWire = new THREE.LineSegments(
    geoEdgesBox(torsoW * 1.24, torsoH * 0.62, torsoD * 1.26),
    wireGhostMat
  );
  torsoEchoWire.position.set(0.03, torsoH * 0.1, -0.02);
  torso.add(torsoEchoWire);

  // Angular armored chest plates + dark chrome spine column
  const chestPlate = box(torsoW * 0.86, torsoH * 0.38, torsoD * 0.96, armorMat, 0, torsoH * 0.14, 0.02);
  torso.add(chestPlate);
  const spineCore = new THREE.Mesh(geoCyl(0.08, 0.065, torsoH * 0.72, 6), darkChromeMat);
  spineCore.position.set(0, -torsoH * 0.18, -0.02);
  torso.add(spineCore);

  // Pelvis vector anchor block
  const pelvis = box(torsoW * 0.68, 0.18, torsoD * 0.78, armorMat, 0, -torsoH * 0.48, 0);
  const pelvisWire = new THREE.LineSegments(geoEdgesBox(torsoW * 0.74, 0.21, torsoD * 0.84), wireMat);
  pelvis.add(pelvisWire);
  torso.add(pelvis);

  // Exposed pulsing octahedron chest core
  const chestCoreHolder = new THREE.Group();
  chestCoreHolder.position.set(0, torsoH * 0.12, torsoD * 0.56);
  const chestCore = new THREE.Mesh(geoOcta(cfg.isBoss ? 0.19 : 0.11, 0), coreShaderMat);
  chestCore.add(new THREE.LineSegments(geoEdgesOcta(cfg.isBoss ? 0.24 : 0.145, 0), chalkWireMat));
  chestCoreHolder.add(chestCore);
  if (cfg.isBoss || typeKey === 'tank') {
    chestCoreHolder.add(createBloomHalo(BLOOM_TEXTURES[spec.haloKey], cfg.isBoss ? 1.55 : 0.85, 0.65));
  }
  torso.add(chestCoreHolder);
  if (typeKey !== 'boss_necromancer' && typeKey !== 'healer') {
    glowSacs.push(chestCoreHolder);
  }

  // Hovering angular shoulder pylons with wireframe rims
  [-1, 1].forEach((side) => {
    const sh = box(torsoW * 0.28, 0.16, torsoD * 0.86, armorMat, side * (torsoW * 0.56), torsoH * 0.32, 0);
    sh.rotation.z = -side * 0.26;
    sh.add(new THREE.LineSegments(geoEdgesBox(torsoW * 0.31, 0.19, torsoD * 0.92), wireMat));
    torso.add(sh);
  });

  // 2. Tactical Glitch Head Assembly with Crisp Pixel-Art Visor Mask (headMesh.userData.isHead = true)
  const headW = 0.37 * headScale;
  const headH = 0.37 * headScale;
  const headD = 0.35 * headScale;
  const head = new THREE.Mesh(geoBox(headW, headH, headD), hullMat);
  head.position.set(
    0,
    typeKey === 'leaper' ? 1.72 : typeKey === 'tank' ? 1.82 : 1.86,
    typeKey === 'leaper' ? 0.22 : typeKey === 'sprinter' ? 0.14 : 0.04
  );
  head.castShadow = true;
  head.userData.isHead = true;
  group.add(head);

  // Floating neck data conduit connecting torso to head
  const neckPrism = new THREE.Mesh(geoOcta(0.075 * headScale, 0), coreBasicMat);
  neckPrism.position.set(0, -headH * 0.62, 0);
  head.add(neckPrism);

  // Outer wireframe head shell (slightly expanded for holographic containment look)
  const headCage = new THREE.LineSegments(
    geoEdgesBox(headW * 1.18, headH * 1.18, headD * 1.18),
    wireMat
  );
  head.add(headCage);

  // Second glitch-shifted thin wireframe box around head
  const headGlitchFrame = new THREE.LineSegments(
    geoEdgesBox(headW * 1.28, headH * 0.72, headD * 1.24),
    wireGhostMat
  );
  headGlitchFrame.position.set(0.02 * headScale, 0.03 * headScale, 0);
  head.add(headGlitchFrame);

  // Angular armored brow & side ear-fins
  const headCrest = box(headW * 0.92, 0.065 * headScale, headD * 1.06, armorMat, 0, headH * 0.52, 0.01);
  head.add(headCrest);
  [-1, 1].forEach((side) => {
    const ear = box(0.04 * headScale, 0.18 * headScale, 0.16 * headScale, armorMat, side * (headW * 0.54), 0.02 * headScale, -0.02);
    ear.add(new THREE.LineSegments(geoEdgesBox(0.048 * headScale, 0.2 * headScale, 0.18 * headScale), wireMat));
    head.add(ear);
  });

  // Luminous Pixel-Art Visor Mask Plate mounted cleanly on the front face
  const maskPlane = new THREE.Mesh(geoPlane(headW * 0.88, headH * 0.88), pixelMaskMat);
  maskPlane.position.set(0, 0, headD * 0.5 + 0.008);
  maskPlane.userData.isHead = true;
  head.add(maskPlane);

  // Subtle visor bloom aura
  const visorHalo = createBloomHalo(BLOOM_TEXTURES[spec.haloKey], cfg.isBoss ? 0.74 : 0.36, cfg.isBoss ? 0.62 : 0.45);
  visorHalo.position.set(0, 0.01 * headScale, headD * 0.5 + 0.06);
  head.add(visorHalo);

  // 3. Floating Segmented Glitch Arms with Glowing Energy Joints & Wireframe Sleeves
  const buildGlitchArm = (isLeft: boolean) => {
    const side = isLeft ? -1 : 1;
    const arm = new THREE.Group();
    arm.position.set(side * armX, 1.28, 0.2);
    arm.rotation.x = -Math.PI / 2.25;

    const jointTop = new THREE.Mesh(geoOcta(armThick * 0.75, 0), coreBasicMat);
    jointTop.position.y = armLen * 0.24;

    const upper = box(armThick * 1.5, armLen * 0.44, armThick * 1.5, hullMat, 0, 0.02, 0);
    upper.add(new THREE.LineSegments(geoEdgesBox(armThick * 1.72, armLen * 0.48, armThick * 1.72), wireMat));

    const elbowNode = new THREE.Mesh(geoOcta(armThick * 0.62, 0), coreBasicMat);
    elbowNode.position.set(0, -armLen * 0.24, 0.02);

    const forearm = box(armThick * 1.25, armLen * 0.46, armThick * 1.25, armorMat, 0, -armLen * 0.48, 0.04);
    forearm.rotation.x = 0.16;
    forearm.add(new THREE.LineSegments(geoEdgesBox(armThick * 1.48, armLen * 0.5, armThick * 1.48), wireMat));

    // Twin jagged wireframe claw prongs
    [-0.036, 0.036].forEach((cx) => {
      const prong = new THREE.Mesh(geoCone(0.018, 0.13, 4), coreBasicMat);
      prong.position.set(cx, -armLen * 0.28, 0.03);
      prong.rotation.x = Math.PI + 0.32;
      forearm.add(prong);
    });

    arm.add(jointTop, upper, elbowNode, forearm);
    return arm;
  };
  const leftArm = buildGlitchArm(true);
  const rightArm = buildGlitchArm(false);
  group.add(leftArm, rightArm);

  // 4. Floating Segmented Glitch Legs & Grounded Angular Boots
  const buildGlitchLeg = (isLeft: boolean) => {
    const side = isLeft ? -1 : 1;
    const leg = new THREE.Group();
    leg.position.set(side * legX, 0.42, 0);

    const thigh = box(legThick * 1.45, legLen * 0.44, legThick * 1.45, hullMat, 0, legLen * 0.12, 0);
    thigh.add(new THREE.LineSegments(geoEdgesBox(legThick * 1.65, legLen * 0.48, legThick * 1.65), wireMat));

    const kneeNode = new THREE.Mesh(geoOcta(legThick * 0.55, 0), coreBasicMat);
    kneeNode.position.set(0, -legLen * 0.14, 0.02);

    const shin = box(legThick * 1.2, legLen * 0.44, legThick * 1.25, armorMat, 0, -legLen * 0.33, -0.01);
    shin.add(new THREE.LineSegments(geoEdgesBox(legThick * 1.4, legLen * 0.46, legThick * 1.45), wireGhostMat));

    const boot = box(legThick * 1.5, 0.13, legThick * 2.1, darkChromeMat, 0, -0.355, 0.05);
    boot.add(new THREE.LineSegments(geoEdgesBox(legThick * 1.56, 0.14, legThick * 2.16), wireMat));

    leg.add(thigh, kneeNode, shin, boot);
    return leg;
  };
  const leftLeg = buildGlitchLeg(true);
  const rightLeg = buildGlitchLeg(false);
  group.add(leftLeg, rightLeg);

  // 5. Archetype-Specific Wireframe & Glitch Silhouette Geometry (All 9 Classes)
  if (typeKey === 'shambler') {
    // Glitch Stalker: tilted floating wireframe rib-ring & asymmetric data-spike
    const glitchRing = new THREE.LineSegments(geoEdgesCyl(torsoW * 0.72, torsoW * 0.72, 0.12, 6), wireMat);
    glitchRing.position.set(0, torsoH * 0.1, 0);
    glitchRing.rotation.z = 0.22;
    torso.add(glitchRing);
    const backShard = new THREE.Mesh(geoCone(0.05, 0.44, 4), armorMat);
    backShard.position.set(-0.12, torsoH * 0.34, -torsoD * 0.55);
    backShard.rotation.set(-0.6, 0, 0.35);
    torso.add(backShard);
  } else if (typeKey === 'sprinter') {
    // Vector Dasher: swept aerodynamic dorsal fins & twin vector arm blades
    for (let c = 0; c < 4; c++) {
      const fin = new THREE.Mesh(geoCone(0.042, 0.28 - c * 0.03, 4), coreBasicMat);
      fin.position.set(0, torsoH * 0.34 - c * 0.14, -torsoD * 0.56 - c * 0.02);
      fin.rotation.x = -0.82;
      torso.add(fin);
    }
    [leftArm, rightArm].forEach((arm) => {
      const blade = box(0.03, 0.54, 0.11, coreBasicMat, 0, -armLen * 0.58, 0.12);
      blade.rotation.x = 0.48;
      blade.add(new THREE.LineSegments(geoEdgesBox(0.045, 0.58, 0.14), chalkWireMat));
      arm.add(blade);
    });
  } else if (typeKey === 'spitter') {
    // Corrosive Node: 4 pulsing caustic-lime wireframe containment pods
    [
      [-0.36, 0.18, 0.14, 0.17],
      [0.36, 0.18, 0.14, 0.17],
      [-0.24, 0.06, -0.34, 0.2],
      [0.24, 0.06, -0.34, 0.2],
    ].forEach(([sx, sy, sz, sr], idx) => {
      const podHolder = new THREE.Group();
      podHolder.position.set(sx, sy, sz);
      const pod = new THREE.Mesh(geoOcta(sr, 0), coreBasicMat);
      pod.add(new THREE.LineSegments(geoEdgesOcta(sr * 1.24, 0), chalkWireMat));
      if (idx < 2) podHolder.add(createBloomHalo(BLOOM_TEXTURES.green, sr * 2.6, 0.55));
      podHolder.add(pod);
      torso.add(podHolder);
      glowSacs.push(podHolder);
    });
  } else if (typeKey === 'healer') {
    // Triage Daemon: rotating overhead wireframe med-cross (glowSacs[0] rotates!) + floor triage rings
    const overCross = new THREE.Group();
    overCross.add(
      box(0.085, 0.3, 0.085, coreBasicMat),
      box(0.3, 0.085, 0.085, coreBasicMat),
      new THREE.LineSegments(geoEdgesBox(0.36, 0.36, 0.14), chalkWireMat)
    );
    overCross.position.set(0, 2.52, 0);
    group.add(overCross);
    glowSacs.push(overCross); // glowSacs[0] rotated by engine.ts!

    // Twin emerald wireframe battery cylinders on back
    [-0.17, 0.17].forEach((tx) => {
      const pack = new THREE.Mesh(geoCyl(0.09, 0.09, 0.48, 6), coreBasicMat);
      pack.position.set(tx, 0.06, -torsoD * 0.68);
      pack.add(new THREE.LineSegments(geoEdgesCyl(0.11, 0.11, 0.52, 6), chalkWireMat));
      torso.add(pack);
    });
    const auraMat = getSharedMat('sp:healerAura', () =>
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    const aura = new THREE.Mesh(geoRing(1.18, 1.34, 6), auraMat);
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.05;
    group.add(aura);
  } else if (typeKey === 'leaper') {
    // Phase Hunter: serrated cyan dorsal wireframe fins + twin phase-scythes
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(geoCone(0.055, 0.36 - f * 0.04, 4), coreBasicMat);
      fin.position.set(0, torsoH * 0.3 - f * 0.14, -torsoD * 0.62);
      fin.rotation.x = -0.9;
      torso.add(fin);
    }
    [leftArm, rightArm].forEach((arm) => {
      const scythe = box(0.032, 0.62, 0.14, coreBasicMat, 0, -armLen * 0.56, 0.14);
      scythe.rotation.x = 0.52;
      scythe.add(new THREE.LineSegments(geoEdgesBox(0.048, 0.66, 0.17), wireMat));
      arm.add(scythe);
    });
  } else if (typeKey === 'tank') {
    // Siege Monolith: massive double wireframe bastion cage + armored gauntlet shields
    const bastionCage = new THREE.LineSegments(
      geoEdgesBox(torsoW * 1.32, torsoH * 1.05, torsoD * 1.32),
      wireMat
    );
    bastionCage.position.y = torsoH * 0.08;
    torso.add(bastionCage);

    [-1, 1].forEach((side) => {
      const pauldron = box(0.36, 0.32, 0.44, armorMat, side * (torsoW * 0.64), torsoH * 0.34, 0);
      pauldron.rotation.z = -side * 0.25;
      pauldron.add(new THREE.LineSegments(geoEdgesBox(0.4, 0.36, 0.48), wireMat));
      torso.add(pauldron);
    });
    [leftArm, rightArm].forEach((arm) => {
      const shield = box(0.36, 0.42, 0.36, armorMat, 0, -armLen * 0.52, 0.04);
      shield.add(
        new THREE.LineSegments(geoEdgesBox(0.4, 0.46, 0.4), wireMat),
        box(0.38, 0.08, 0.08, coreBasicMat, 0, -0.14, 0.17)
      );
      arm.add(shield);
    });
  } else if (cfg.isBoss) {
    // Towering Boss Simulation Anomaly: dual wireframe chassis + point light aura
    const bossCage = new THREE.LineSegments(
      geoEdgesBox(torsoW * 1.36, torsoH * 1.12, torsoD * 1.36),
      wireMat
    );
    bossCage.position.y = torsoH * 0.08;
    torso.add(bossCage);

    // Dynamic boss aura illumination is routed through engine.ts's zero-recompile pooledLights pool

    if (cfg.bossStyle === 'overlord') {
      // OVERLORD-01: twin angular wireframe horns + dual hovering crimson shoulder rings
      [-1, 1].forEach((side) => {
        const horn = new THREE.Mesh(geoCone(0.075, 0.56, 4), armorMat);
        horn.position.set(side * 0.24 * headScale, headH * 0.65, 0.02);
        horn.rotation.set(0.24, 0, -side * 0.48);
        horn.add(new THREE.LineSegments(geoEdgesCyl(0.01, 0.09, 0.6, 4), wireMat));
        head.add(horn);

        const sRing = new THREE.Mesh(geoTorus(0.32, 0.025, 6, 8), coreBasicMat);
        sRing.position.set(side * 0.68, torsoH * 0.36, 0);
        sRing.rotation.y = side * 0.4;
        torso.add(sRing);
      });
    } else if (cfg.bossStyle === 'necromancer') {
      // DAEMON ARCHITECT: 6-spire wireframe crown + 3 orbiting data-prism orbs in glowSacs
      const crown = new THREE.Group();
      crown.position.set(0, headH * 0.62, 0);
      crown.add(new THREE.LineSegments(geoEdgesCyl(0.26, 0.22, 0.16, 6), wireMat));
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const spire = new THREE.Mesh(geoCone(0.032, 0.28, 4), coreBasicMat);
        spire.position.set(Math.cos(a) * 0.24, 0.18, Math.sin(a) * 0.24);
        crown.add(spire);
      }
      head.add(crown);

      for (let o = 0; o < 3; o++) {
        const orb = new THREE.Group();
        const prism = new THREE.Mesh(geoOcta(0.16, 0), coreBasicMat);
        prism.add(new THREE.LineSegments(geoEdgesOcta(0.22, 0), chalkWireMat));
        orb.add(prism, createBloomHalo(BLOOM_TEXTURES.green, 0.85, 0.65));
        const a = (o / 3) * Math.PI * 2;
        orb.position.set(Math.cos(a) * 0.92, 1.88, Math.sin(a) * 0.92);
        group.add(orb);
        glowSacs.push(orb);
      }
    } else {
      // TITAN SENTINEL: twin shoulder rail-pylons + holographic forearm cleavers
      [-1, 1].forEach((side) => {
        const rail = box(0.2, 0.2, 0.72, armorMat, side * 0.62, torsoH * 0.42, 0.14);
        rail.add(
          new THREE.LineSegments(geoEdgesBox(0.24, 0.24, 0.76), wireMat),
          box(0.07, 0.07, 0.74, coreBasicMat)
        );
        torso.add(rail);
      });
      [leftArm, rightArm].forEach((arm) => {
        const cleaver = box(0.06, 0.78, 0.2, coreBasicMat, 0, -armLen * 0.62, 0.14);
        cleaver.add(new THREE.LineSegments(geoEdgesBox(0.08, 0.82, 0.24), chalkWireMat));
        arm.add(cleaver);
      });
    }
  }

  // 6. Subtle Sector-Specific Wireframe Geometry Accents (Maps 1–7)
  if (mapStage === 1) {
    // Sector 1: Tactical telemetry antenna + corner reticle bracket
    const ant = new THREE.Mesh(geoCyl(0.012, 0.018, 0.56, 4), darkChromeMat);
    ant.position.set(-torsoW * 0.42, torsoH * 0.56, -torsoD * 0.42);
    const tip = new THREE.Mesh(geoOcta(0.04, 0), sectorGlowMat);
    tip.position.y = 0.3;
    ant.add(tip);
    torso.add(ant);
  } else if (mapStage === 2) {
    // Sector 2: Containment collar ring (acid-amber wireframe)
    const ring = new THREE.LineSegments(geoEdgesCyl(torsoW * 0.44, torsoW * 0.44, 0.08, 8), sectorWireMat);
    ring.position.set(0, torsoH * 0.38, 0);
    torso.add(ring);
  } else if (mapStage === 3) {
    // Sector 3: Dual optic telemetry headband + back vial node
    const band = new THREE.LineSegments(geoEdgesBox(headW * 1.24, 0.08 * headScale, headD * 1.24), sectorWireMat);
    band.position.y = headH * 0.28;
    head.add(band);
  } else if (mapStage === 4) {
    // Sector 4: Jagged obsidian-ember shoulder wireframe shards
    [-1, 1].forEach((side) => {
      const shard = new THREE.Mesh(geoCone(0.07, 0.38, 4), sectorGlowMat);
      shard.position.set(side * torsoW * 0.58, torsoH * 0.42, -0.06);
      shard.rotation.z = -side * 0.55;
      torso.add(shard);
    });
  } else if (mapStage === 5) {
    // Sector 5: Faceted cryo-vector dorsal prism
    const prism = new THREE.Mesh(geoOcta(0.14, 0), sectorGlowMat);
    prism.scale.set(0.7, 1.8, 0.7);
    prism.position.set(0, torsoH * 0.38, -torsoD * 0.62);
    prism.add(new THREE.LineSegments(geoEdgesOcta(0.18, 0), chalkWireMat));
    torso.add(prism);
  } else if (mapStage === 6) {
    // Sector 6: Floating gilded-violet wireframe astrolabe halo behind head
    const halo = new THREE.Mesh(geoTorus(0.34 * headScale, 0.016 * headScale, 4, 8), sectorGlowMat);
    halo.position.set(0, 0.06 * headScale, -0.24 * headScale);
    head.add(halo);
  } else if (mapStage === 7) {
    // Sector 7: Angular horizon visor brim wireframe
    const brim = new THREE.LineSegments(geoEdgesCyl(0.36 * headScale, 0.38 * headScale, 0.04 * headScale, 6), sectorWireMat);
    brim.position.set(0, headH * 0.54, 0);
    head.add(brim);
  }

  // World-space Crimson-Obsidian HP Bar
  const barW = cfg.isBoss ? 1.36 : 0.9;
  const hpBgMat = getSharedMat('sp:hpBg', () => new THREE.MeshBasicMaterial({ color: 0x140808, side: THREE.DoubleSide }));
  const hpFillMat = getSharedMat(
    cfg.isBoss ? 'sp:hpFillBoss' : 'sp:hpFillNorm',
    () => new THREE.MeshBasicMaterial({ color: cfg.isBoss ? 0xff2438 : 0xe62e2e, side: THREE.DoubleSide })
  );
  const hpBarBg = new THREE.Mesh(geoPlane(barW, 0.11), hpBgMat);
  hpBarBg.position.set(0, 2.42, 0);
  const hpBarFill = new THREE.Mesh(geoPlane(barW - 0.04, 0.065), hpFillMat);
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
    : getSharedMat('mat:mine_obsidian', () => new THREE.MeshStandardMaterial({ color: 0x16090b, roughness: 0.34, metalness: 0.72 }));
  const armorMat = isGhost
    ? baseMat
    : getSharedMat('mat:mine_armor', () => new THREE.MeshStandardMaterial({ color: 0x261013, roughness: 0.32, metalness: 0.76 }));
  const coreMat = isGhost
    ? baseMat
    : getSharedMat('mat:mine_core', () => new THREE.MeshBasicMaterial({ color: 0xff2438 }));
  const chalkMat = isGhost
    ? baseMat
    : getSharedMat('mat:mine_chalk', () => new THREE.MeshBasicMaterial({ color: 0xfdeaea }));

  // Hexagonal obsidian tactical casing + crimson vector wireframe
  const baseCyl = new THREE.Mesh(geoCyl(0.32, 0.37, 0.13, 6), baseMat);
  baseCyl.position.y = 0.065;
  g.add(baseCyl);
  if (!isGhost) {
    g.add(wireCyl(0.33, 0.38, 0.136, 6, 0xe62e2e, 0, 0.065, 0, 0, 0.92));
  }
  const coreHousing = new THREE.Mesh(geoCyl(0.19, 0.22, 0.16, 6), armorMat);
  coreHousing.position.y = 0.1;
  g.add(coreHousing);
  if (!isGhost) {
    g.add(wireCyl(0.2, 0.23, 0.166, 6, 0xff2438, 0, 0.1, 0, 0, 0.85));
  }

  // 3 Laser trip lugs + glowing crimson-chalk proximity prism
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const lug = box(0.08, 0.06, 0.12, armorMat, Math.sin(a) * 0.27, 0.13, Math.cos(a) * 0.27);
    lug.rotation.y = a;
    g.add(lug);
  }
  const ring = new THREE.Mesh(geoTorus(0.24, 0.016, 6, 6), coreMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.14;
  const led = new THREE.Mesh(cacheGeo('mine:octa', () => new THREE.OctahedronGeometry(0.075, 0)), chalkMat);
  led.position.y = 0.21;
  g.add(ring, led);
  return g;
}

export function createTurretMesh(isGhost = false): TurretRig {
  const group = new THREE.Group();
  const ghostMat = isGhost ? new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.5 }) : null;
  const hullMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_hull', () => new THREE.MeshStandardMaterial({ color: 0x16090b, roughness: 0.34, metalness: 0.72 }));
  const armorMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_armor', () => new THREE.MeshStandardMaterial({ color: 0x261013, roughness: 0.32, metalness: 0.76 }));
  const barrelMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_barrel', () => new THREE.MeshStandardMaterial({ color: 0x110709, roughness: 0.28, metalness: 0.82 }));
  const crimsonGlow = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_crimson', () => new THREE.MeshBasicMaterial({ color: 0xff2438 }));
  const chalkGlow = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_chalk', () => new THREE.MeshBasicMaterial({ color: 0xfdeaea }));

  // Angular Obsidian 3-Leg Tactical Tripod + Crimson Foot Clamps
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(geoCyl(0.045, 0.06, 0.94, 6), hullMat);
    leg.position.set(Math.sin(a) * 0.28, 0.38, Math.cos(a) * 0.28);
    leg.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55);
    group.add(leg);
    const foot = box(0.16, 0.06, 0.16, armorMat, Math.sin(a) * 0.49, 0.03, Math.cos(a) * 0.49);
    foot.rotation.y = a;
    if (!isGhost) foot.add(wireBox(0.17, 0.066, 0.17, 0xe62e2e, 0, 0, 0, 0.85));
    group.add(foot);
  }
  const hub = new THREE.Mesh(geoCyl(0.18, 0.23, 0.26, 6), armorMat);
  hub.position.y = 0.72;
  group.add(hub);
  if (!isGhost) {
    group.add(wireCyl(0.19, 0.24, 0.27, 6, 0xe62e2e, 0, 0.72, 0, 0, 0.88));
    const hubRing = new THREE.Mesh(geoTorus(0.24, 0.018, 6, 6), crimsonGlow);
    hubRing.rotation.x = Math.PI / 2;
    hubRing.position.y = 0.76;
    group.add(hubRing);
  }

  // Armored Stealth Rotating Turret Head + Crimson Vector Wireframe + Twin Energy Rail Barrels
  const head = new THREE.Group();
  head.position.set(0, 0.96, 0);
  head.add(box(0.48, 0.32, 0.58, hullMat));
  if (!isGhost) {
    head.add(wireBox(0.495, 0.335, 0.595, 0xe62e2e, 0, 0, 0, 0.9));
    // Side crimson power conduit rails
    head.add(box(0.51, 0.03, 0.48, crimsonGlow, 0, 0.04, 0.02));
  }
  // Angular side ammo capacitor pod
  const ammoPod = box(0.22, 0.26, 0.3, armorMat, -0.34, -0.02, 0.02);
  if (!isGhost) {
    ammoPod.add(wireBox(0.23, 0.27, 0.31, 0xff2438, 0, 0, 0, 0.82));
    ammoPod.add(box(0.02, 0.14, 0.2, crimsonGlow, -0.115, 0, 0));
  }
  head.add(ammoPod);

  // Twin obsidian-vector rail barrels + glowing crimson inner conduits
  head.add(cyl(0.046, 0.046, 0.78, 6, barrelMat, -0.095, 0.03, 0.54));
  head.add(cyl(0.046, 0.046, 0.78, 6, barrelMat, 0.095, 0.03, 0.54));
  if (!isGhost) {
    head.add(wireCyl(0.052, 0.052, 0.79, 6, 0xe62e2e, -0.095, 0.03, 0.54, Math.PI / 2, 0.85));
    head.add(wireCyl(0.052, 0.052, 0.79, 6, 0xe62e2e, 0.095, 0.03, 0.54, Math.PI / 2, 0.85));
    head.add(box(0.022, 0.022, 0.66, crimsonGlow, 0, 0.03, 0.52));
  }
  const shroud = box(0.3, 0.18, 0.16, armorMat, 0, 0.03, 0.76);
  if (!isGhost) shroud.add(wireBox(0.31, 0.19, 0.17, 0xff2438, 0, 0, 0, 0.92));
  head.add(shroud);

  // Top Tactical Target-Lock Optic Visor (`statusLed`)
  const opticHousing = box(0.22, 0.11, 0.18, armorMat, 0, 0.21, 0.06);
  if (!isGhost) opticHousing.add(wireBox(0.23, 0.12, 0.19, 0xe62e2e, 0, 0, 0, 0.88));
  head.add(opticHousing);
  const statusLed = box(0.16, 0.065, 0.04, isGhost ? ghostMat! : crimsonGlow, 0, 0.21, 0.155);
  head.add(statusLed);

  // Crimson-chalk faceted vector muzzle flash
  const muzzleFlash = new THREE.Mesh(
    cacheGeo('turret:flash', () => new THREE.OctahedronGeometry(0.2, 0)),
    isGhost ? ghostMat! : chalkGlow
  );
  if (!isGhost) {
    const outerFlash = new THREE.Mesh(
      cacheGeo('turret:flash_outer', () => new THREE.OctahedronGeometry(0.3, 0)),
      crimsonGlow
    );
    outerFlash.scale.set(0.9, 0.9, 1.5);
    muzzleFlash.add(outerFlash);
  }
  muzzleFlash.position.set(0, 0.03, 0.98);
  muzzleFlash.visible = false;
  head.add(muzzleFlash);
  group.add(head);

  return { group, head, muzzleFlash, statusLed };
}

export function createHealingTurretMesh(isGhost = false): HealingTurretRig {
  const group = new THREE.Group();
  const ghostMat = isGhost ? new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.55 }) : null;
  const hullMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:heal_obsidian', () => new THREE.MeshStandardMaterial({ color: 0x130b0d, roughness: 0.34, metalness: 0.72 }));
  const armorMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:heal_armor', () => new THREE.MeshStandardMaterial({ color: 0x1f1417, roughness: 0.36, metalness: 0.7 }));
  const emeraldMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:heal_emerald', () => new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.52 }));
  const greenGlowMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:heal_glow', () => new THREE.MeshBasicMaterial({ color: 0x34d399 }));
  const crimsonTrimMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:heal_crimson', () => new THREE.MeshBasicMaterial({ color: 0xe62e2e }));
  const bubbleMat = getSharedMat('mat:heal_bubble', () => new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.14,
    roughness: 0.1,
    metalness: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const ringMat = getSharedMat('mat:heal_ring', () => new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));

  // Obsidian 3-Leg Tactical Tripod Base with Emerald & Crimson Vector Accents
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(geoCyl(0.045, 0.06, 0.94, 6), hullMat);
    leg.position.set(Math.sin(a) * 0.28, 0.38, Math.cos(a) * 0.28);
    leg.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55);
    group.add(leg);

    const foot = box(0.16, 0.06, 0.16, armorMat, Math.sin(a) * 0.49, 0.03, Math.cos(a) * 0.49);
    foot.rotation.y = a;
    if (!isGhost) foot.add(wireBox(0.17, 0.066, 0.17, 0x34d399, 0, 0, 0, 0.85));
    group.add(foot);
  }
  const hub = new THREE.Mesh(geoCyl(0.19, 0.23, 0.26, 6), armorMat);
  hub.position.y = 0.72;
  group.add(hub);
  if (!isGhost) {
    group.add(wireCyl(0.2, 0.24, 0.27, 6, 0xe62e2e, 0, 0.72, 0, 0, 0.78));
  }

  // Faceted Obsidian-Triage Swivel Head + Emerald/Crimson Wireframe Cage
  const head = new THREE.Group();
  head.position.set(0, 0.98, 0);

  const pod = new THREE.Mesh(geoCyl(0.26, 0.3, 0.4, 6), hullMat);
  head.add(pod);
  if (!isGhost) {
    head.add(wireCyl(0.27, 0.31, 0.41, 6, 0x34d399, 0, 0, 0, 0, 0.9));
  }
  const band = new THREE.Mesh(geoCyl(0.305, 0.305, 0.07, 6), crimsonTrimMat);
  band.position.y = -0.1;
  head.add(band);

  // Faceted Nanite Emitter Crystal Dome + Wireframe Lattice
  const dome = new THREE.Mesh(geoCyl(0.14, 0.24, 0.22, 6), armorMat);
  dome.position.y = 0.3;
  head.add(dome);
  if (!isGhost) {
    head.add(wireCyl(0.15, 0.25, 0.23, 6, 0x34d399, 0, 0.3, 0, 0, 0.92));
  }

  // Orbiting Hexagonal Holographic Triage Halo Rings
  const tor = new THREE.Mesh(geoTorus(0.4, 0.022, 6, 6), greenGlowMat);
  tor.rotation.x = Math.PI / 2;
  head.add(tor);
  if (!isGhost) {
    const tor2 = new THREE.Mesh(geoTorus(0.46, 0.014, 6, 6), crimsonTrimMat);
    tor2.rotation.set(Math.PI / 2 + 0.35, 0, 0.25);
    head.add(tor2);
  }

  // Glowing Tactical Triage Cross Insignia (front, left, right, back)
  const crossMeshes: THREE.Mesh[] = [];
  const addCross = (rx: number, ry: number, rz: number, px: number, py: number, pz: number) => {
    const cg = new THREE.Group();
    cg.position.set(px, py, pz);
    cg.rotation.set(rx, ry, rz);
    const v = box(0.05, 0.16, 0.02, greenGlowMat);
    const h = box(0.16, 0.05, 0.02, greenGlowMat);
    cg.add(v, h);
    crossMeshes.push(v, h);
    head.add(cg);
  };
  addCross(0, 0, 0, 0, 0.03, 0.28);
  addCross(0, Math.PI / 2, 0, 0.28, 0.03, 0);
  addCross(0, -Math.PI / 2, 0, -0.28, 0.03, 0);

  // Floating Octahedral Triage Beacon Crystal
  const statusLed = new THREE.Mesh(cacheGeo('heal:crystal', () => new THREE.OctahedronGeometry(0.095, 0)), greenGlowMat);
  statusLed.position.set(0, 0.54, 0);
  head.add(statusLed);
  group.add(head);

  // 3D Billboard HP Bar (Obsidian-Crimson Tactical Frame)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 1.72, 0);
  const hpBg = box(0.74, 0.09, 0.02, hullMat);
  if (!isGhost) hpBg.add(wireBox(0.76, 0.1, 0.026, 0xe62e2e, 0, 0, 0, 0.85));
  const hpFill = new THREE.Mesh(geoBox(0.68, 0.06, 0.025), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
  hpFill.position.set(0, 0, 0.005);
  hpBarGroup.add(hpBg, hpFill);
  group.add(hpBarGroup);

  // 3D Green Healing Bubble (5.5m radius) & Ground Boundary Ring
  const healingBubble = new THREE.Mesh(geoSphere(5.5, 24, 18), isGhost ? ghostMat! : bubbleMat);
  healingBubble.position.set(0, 1.0, 0);
  group.add(healingBubble);

  const bubbleRing = new THREE.Mesh(geoRing(5.35, 5.5, 48), isGhost ? ghostMat! : ringMat);
  bubbleRing.rotation.x = -Math.PI / 2;
  bubbleRing.position.set(0, 0.03, 0);
  group.add(bubbleRing);

  // Emerald dynamic illumination is routed through engine.ts's zero-recompile pooledLights pool
  const light: THREE.PointLight | undefined = undefined;

  return {
    group,
    head,
    healingBubble,
    bubbleRing,
    statusLed,
    crossMeshes,
    hpBarFill: hpFill,
    hpBarGroup,
    light,
  };
}

export function createSquadMateMesh(): SquadMateRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  const spec = OPERATOR_VISUAL_SPECS.squadmate;
  const hullTex = getSpecterHullTexture(spec.hullHex, spec.wireHex);
  const matSuit = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hullTex,
    roughness: 0.72,
    metalness: 0.28,
    envMapIntensity: 0.28,
  });
  const matCloth = new THREE.MeshStandardMaterial({
    color: spec.hullHex,
    roughness: 0.8,
    metalness: 0.2,
    envMapIntensity: 0.24,
  });
  const matArmorPlate = new THREE.MeshStandardMaterial({
    color: spec.armorHex,
    roughness: 0.52,
    metalness: 0.46,
    envMapIntensity: 0.34,
    emissive: spec.wireHex,
    emissiveIntensity: 0.16,
  });
  const matPlateDark = new THREE.MeshStandardMaterial({
    color: spec.plateHex,
    roughness: 0.62,
    metalness: 0.36,
    envMapIntensity: 0.28,
  });
  const matDark = new THREE.MeshStandardMaterial({
    color: 0x090506,
    roughness: 0.72,
    metalness: 0.28,
    envMapIntensity: 0.24,
  });
  const matVanguardGlow = new THREE.MeshBasicMaterial({ color: spec.coreHex, toneMapped: false });
  const visorMaskMat = new THREE.MeshBasicMaterial({
    map: getOperatorPixelMaskTexture('squadmate'),
    toneMapped: false,
  });

  // Articulated cyber-tactical legs with wireframe greaves & boots
  const buildLeg = (isRight: boolean) => {
    const leg = new THREE.Group();
    const s = isRight ? 1 : -1;
    leg.position.set(s * 0.145, 0.88, 0);
    leg.add(new THREE.Mesh(geoSphere(0.1, 8, 6), matCloth));
    const thigh = new THREE.Mesh(geoCyl(0.104, 0.084, 0.38, 8), matCloth);
    thigh.position.y = -0.2;
    const thighWire = wireBox(0.15, 0.28, 0.15, spec.wireHex, 0, -0.2, 0, 0.6);
    const knee = new THREE.Mesh(geoSphere(0.086, 8, 6), matSuit);
    knee.position.set(0, -0.41, 0.005);
    const kneePad = box(0.11, 0.12, 0.05, matPlateDark, 0, -0.41, 0.075);
    kneePad.add(wireBox(0.114, 0.124, 0.054, spec.secondaryWireHex, 0, 0, 0, 0.75));
    const shin = new THREE.Mesh(geoCyl(0.082, 0.064, 0.34, 8), matSuit);
    shin.position.set(0, -0.6, -0.008);
    const boot = box(0.148, 0.098, 0.255, matDark, 0, -0.835, 0.045);
    boot.add(wireBox(0.152, 0.102, 0.258, spec.wireHex, 0, 0, 0, 0.65));
    leg.add(thigh, thighWire, knee, kneePad, shin, boot);
    if (isRight) leg.add(box(0.055, 0.16, 0.11, matDark, 0.098, -0.19, 0.01));
    return leg;
  };
  const leftLeg = buildLeg(false);
  const rightLeg = buildLeg(true);
  bodyGroup.add(leftLeg, rightLeg);

  // Pelvis, belt, pouches, faceted V-tapered torso & comms backpack
  const pelvis = new THREE.Mesh(geoCyl(0.2, 0.175, 0.2, 8), matSuit);
  pelvis.scale.set(1.15, 1, 0.8);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(geoCyl(0.215, 0.215, 0.075, 8), matDark);
  belt.scale.set(1.16, 1, 0.84);
  belt.position.y = 0.97;
  const torso = new THREE.Mesh(geoCyl(0.265, 0.2, 0.52, 8), matSuit);
  torso.scale.set(1.14, 1, 0.78);
  torso.position.y = 1.26;
  bodyGroup.add(
    pelvis,
    belt,
    torso,
    wireBox(0.49, 0.44, 0.34, spec.wireHex, 0, 1.28, 0, 0.55),
    box(0.07, 0.11, 0.11, matPlateDark, -0.23, 0.96, 0.03),
    box(0.07, 0.11, 0.11, matPlateDark, 0.23, 0.96, 0.03)
  );

  // Comms Backpack + Vector Antenna
  const pack = box(0.28, 0.38, 0.16, matPlateDark, 0, 1.31, -0.235);
  pack.add(wireBox(0.286, 0.386, 0.166, spec.wireHex, 0, 0, 0, 0.75));
  const antenna = new THREE.Mesh(geoCyl(0.007, 0.011, 0.44, 6), matDark);
  antenna.position.set(-0.14, 1.66, -0.23);
  const antennaTip = new THREE.Mesh(geoOcta(0.028, 0), matVanguardGlow);
  antennaTip.position.set(-0.14, 1.88, -0.23);
  bodyGroup.add(pack, box(0.045, 0.18, 0.03, matVanguardGlow, 0, 1.31, -0.325), antenna, antennaTip);

  // Dynamic Heavy Armor Vest + Wireframe Pauldrons
  const vestMesh = new THREE.Group();
  const chestRig = new THREE.Mesh(geoCyl(0.285, 0.235, 0.36, 8), matPlateDark);
  chestRig.scale.set(1.16, 1, 0.84);
  chestRig.position.set(0, 1.33, 0.01);
  const frontPlate = box(0.3, 0.27, 0.06, matArmorPlate, 0, 1.34, 0.2);
  frontPlate.add(wireBox(0.306, 0.276, 0.064, spec.wireHex, 0, 0, 0, 0.88));
  vestMesh.add(chestRig, frontPlate, box(0.14, 0.036, 0.03, matVanguardGlow, 0, 1.4, 0.24));
  [-1, 1].forEach((side) => {
    const p = box(0.18, 0.16, 0.2, matArmorPlate, side * 0.345, 1.455, 0.01);
    p.rotation.z = -side * 0.34;
    p.add(wireBox(0.186, 0.166, 0.206, spec.secondaryWireHex, 0, 0, 0, 0.8));
    vestMesh.add(p);
  });
  vestMesh.visible = false;
  bodyGroup.add(vestMesh);

  // Angular Cyber-Helmet + 12x12 Pixel-Art Vanguard Visor Faceplate
  const head = box(0.26, 0.27, 0.26, matPlateDark, 0, 1.71, 0.01);
  head.add(wireBox(0.274, 0.284, 0.274, spec.wireHex, 0, 0, 0, 0.88));
  const facePlate = new THREE.Mesh(geoPlane(0.22, 0.22), visorMaskMat);
  facePlate.position.set(0, 1.71, 0.144);
  const browBar = box(0.28, 0.036, 0.06, matDark, 0, 1.835, 0.125);
  browBar.add(wireBox(0.284, 0.04, 0.064, spec.secondaryWireHex, 0, 0, 0, 0.82));
  bodyGroup.add(head, facePlate, browBar);
  [-1, 1].forEach((s) => {
    const cup = new THREE.Mesh(geoCyl(0.052, 0.052, 0.038, 6), matDark);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * 0.152, 1.7, -0.01);
    bodyGroup.add(cup);
  });

  // Two-handed tactical arms + emerald holo wrist screen
  const buildArm = (isRight: boolean) => {
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(isRight ? 0.315 : -0.315, 1.43, 0.02);
    arm.add(new THREE.Mesh(geoSphere(0.09, 8, 6), matSuit));
    const upper = new THREE.Mesh(geoCyl(0.076, 0.064, 0.25, 8), matCloth);
    upper.position.y = -0.13;
    const fore = new THREE.Mesh(geoCyl(0.062, 0.052, 0.24, 8), matSuit);
    fore.position.set(0, -0.38, 0.015);
    const hand = new THREE.Mesh(geoSphere(0.054, 6, 6), matDark);
    hand.position.set(0, -0.51, 0.03);
    arm.add(upper, fore, hand);
    if (!isRight) arm.add(box(0.045, 0.065, 0.018, matVanguardGlow, 0.045, -0.43, 0.035));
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

  const muzzleFlash = new THREE.Mesh(geoOcta(0.18, 0), new THREE.MeshBasicMaterial({ color: 0xd1fae5, toneMapped: false }));
  muzzleFlash.add(wireOcta(0.24, spec.wireHex, 0, 0, 0, 0.92));
  muzzleFlash.position.set(0.24, 1.26, 1.05);
  muzzleFlash.visible = false;
  bodyGroup.add(muzzleFlash);

  const beacon = new THREE.Mesh(
    geoCyl(0.1, 0.32, 7.5, 6),
    new THREE.MeshBasicMaterial({ color: 0xff2438, transparent: true, opacity: 0.58 })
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
      bg.addColorStop(0, '#140608');
      bg.addColorStop(0.5, '#260c11');
      bg.addColorStop(1, '#120508');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 5;
      ctx.strokeRect(7, 7, 242, 114);
      ctx.strokeStyle = '#ff2438';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(14, 14, 228, 100);

      ctx.fillStyle = '#fde047';
      ctx.font = '900 44px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(primary, 128, secondary ? 46 : 66);

      if (secondary) {
        ctx.fillStyle = '#fdeaea';
        ctx.font = '900 22px monospace';
        ctx.fillText(secondary, 128, 92);
      }
    } else {
      const bg = ctx.createLinearGradient(0, 0, 256, 128);
      bg.addColorStop(0, '#140808');
      bg.addColorStop(1, '#240c10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = '#e62e2e';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, 240, 112);
      ctx.strokeStyle = 'rgba(253, 234, 234, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(14, 14, 228, 100);

      ctx.fillStyle = '#fdeaea';
      ctx.font = '900 44px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(primary, 128, secondary ? 48 : 66);

      if (secondary) {
        ctx.fillStyle = '#ff2438';
        ctx.font = '800 22px monospace';
        ctx.fillText(secondary, 128, 94);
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
    ctx.fillStyle = downed ? 'rgba(127, 29, 29, 0.92)' : 'rgba(20, 8, 8, 0.90)';
    ctx.strokeStyle = downed ? '#ff2438' : hexStr;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(12, 10, w - 24, h - 20, 6);
    ctx.fill();
    ctx.stroke();

    if (titleDefs.length > 0) {
      const hostPrefix = isHost && !downed ? '★ ' : '';
      const segments: Array<{ text: string; color: string }> = [
        { text: `${hostPrefix}${callsign.slice(0, 14)}`, color: downed ? '#fecdd3' : '#fdeaea' },
      ];
      for (const td of titleDefs) {
        segments.push({ text: ' • ', color: downed ? '#fecdd3' : '#f87171' });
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
      ctx.strokeStyle = 'rgba(14, 4, 5, 0.92)';

      for (const seg of segments) {
        ctx.strokeText(seg.text, cursorX, centerY);
        ctx.fillStyle = seg.color;
        ctx.fillText(seg.text, cursorX, centerY);
        cursorX += ctx.measureText(seg.text).width;
      }
      ctx.restore();
    } else {
      ctx.fillStyle = downed ? '#fecdd3' : '#fdeaea';
      ctx.font = '900 22px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = downed
        ? `${callsign} [DOWN]`
        : isHost
          ? `★ ${callsign} • SIM-OPS`
          : `${callsign} • SIM-OPS`;
      ctx.fillText(label.slice(0, 24), w / 2, 39);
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
  const radius = 6;

  // Obsidian-crimson tactical terminal plate + 24K Sovereign Gold border
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(padX, padY, boxW, boxH, radius);
  ctx.fillStyle = downed ? 'rgba(127, 29, 29, 0.92)' : 'rgba(20, 6, 8, 0.94)';
  ctx.fill();
  ctx.strokeStyle = downed ? '#ff2438' : '#fbbf24';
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
  ctx.strokeStyle = 'rgba(14, 4, 5, 0.94)';
  ctx.strokeText(prefixText, cursorX, centerY);
  ctx.fillStyle = downed ? '#fecdd3' : '#fdeaea';
  ctx.fillText(prefixText, cursorX, centerY);
  cursorX += prefixW;

  // Animated Sovereign Gold -> Chalk -> Crimson shimmer ONLY on "Admin"
  const textShift = (elapsed * 0.85) % 1;
  const adminGrad = ctx.createLinearGradient(
    cursorX - adminW * 0.6 + adminW * 1.6 * textShift,
    centerY - 10,
    cursorX + adminW * 0.4 + adminW * 1.6 * textShift,
    centerY + 12
  );
  adminGrad.addColorStop(0, '#fbbf24');
  adminGrad.addColorStop(0.28, '#fdeaea');
  adminGrad.addColorStop(0.55, '#ff2438');
  adminGrad.addColorStop(0.8, '#fde047');
  adminGrad.addColorStop(1, '#fbbf24');

  ctx.strokeText(adminText, cursorX, centerY);
  ctx.save();
  ctx.shadowColor = 'rgba(255, 36, 56, 0.78)';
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
  if (elapsed >= rig.lastNameAnimTime && elapsed - rig.lastNameAnimTime < 0.10) return;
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

  const spec = OPERATOR_VISUAL_SPECS.admin;
  const adminHullTex = getSpecterHullTexture(spec.hullHex, spec.wireHex);
  const adminPlateTex = getSpecterHullTexture(spec.armorHex, spec.secondaryWireHex);

  // Bespoke Obsidian-Crimson Simulation Armor, 24K Sovereign Gold & Blazing Crimson/Gold Vector Energy
  const matObsidianSuit = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: adminHullTex,
    roughness: 0.68,
    metalness: 0.32,
    envMapIntensity: 0.26,
  });
  const matTitaniumPlate = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: adminPlateTex,
    roughness: 0.44,
    metalness: 0.52,
    envMapIntensity: 0.38,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
  });
  const matDarkCarbon = new THREE.MeshStandardMaterial({
    color: spec.plateHex,
    roughness: 0.7,
    metalness: 0.3,
    envMapIntensity: 0.24,
  });
  const matRoyalGold = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    roughness: 0.16,
    metalness: 0.94,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    iridescence: 0.45,
    iridescenceIOR: 1.4,
    emissive: 0x78350f,
    emissiveIntensity: 0.28,
  });
  // Primary energy channel (animated via adminFx.glowMat) -> Blazing Tactical Crimson
  const matCrimsonEnergy = new THREE.MeshStandardMaterial({
    color: 0xff4d5a,
    emissive: spec.wireHex,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.3,
  });
  // Secondary energy channel (animated via adminFx.violetGlowMat) -> Sovereign Gold-Chalk
  const matSovereignEnergy = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: spec.secondaryWireHex,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.3,
  });
  const visorMaskMat = new THREE.MeshBasicMaterial({
    map: getOperatorPixelMaskTexture('admin'),
    toneMapped: false,
  });

  // 1. Articulated Sovereign Exo-Legs, Wireframe Greaves & Crimson-Gold Calf Thrusters
  const buildLeg = (isRight: boolean) => {
    const leg = new THREE.Group();
    const s = isRight ? 1 : -1;
    leg.position.set(s * 0.145, 0.88, 0);

    leg.add(new THREE.Mesh(geoSphere(0.11, 8, 6), matDarkCarbon));
    const thigh = new THREE.Mesh(geoCyl(0.112, 0.09, 0.38, 8), matObsidianSuit);
    thigh.position.y = -0.2;
    const thighArmor = box(0.142, 0.28, 0.16, matTitaniumPlate, s * 0.015, -0.19, 0.01);
    thighArmor.add(wireBox(0.148, 0.286, 0.166, spec.wireHex, 0, 0, 0, 0.86));
    const thighGoldTrim = box(0.025, 0.24, 0.05, matRoyalGold, s * 0.084, -0.19, 0.035);
    const thighEnergyStrip = box(0.014, 0.21, 0.024, matCrimsonEnergy, s * 0.09, -0.19, -0.015);

    const knee = new THREE.Mesh(geoSphere(0.092, 8, 6), matDarkCarbon);
    knee.position.set(0, -0.41, 0.008);
    const kneeCap = new THREE.Mesh(geoCyl(0.068, 0.054, 0.11, 6), matTitaniumPlate);
    kneeCap.scale.set(1.15, 1, 0.6);
    kneeCap.position.set(0, -0.405, 0.078);
    const kneeGoldTip = box(0.052, 0.036, 0.036, matRoyalGold, 0, -0.375, 0.1);

    const shin = new THREE.Mesh(geoCyl(0.092, 0.072, 0.35, 8), matTitaniumPlate);
    shin.position.set(0, -0.6, -0.005);
    const shinFront = box(0.098, 0.28, 0.064, matObsidianSuit, 0, -0.6, 0.068);
    shinFront.add(wireBox(0.104, 0.286, 0.068, spec.secondaryWireHex, 0, 0, 0, 0.78));
    const shinGlow = box(0.022, 0.23, 0.02, matCrimsonEnergy, 0, -0.6, 0.098);
    // Rear calf stabilizer fin + crimson vector thruster
    const calfFin = box(0.036, 0.19, 0.09, matRoyalGold, 0, -0.56, -0.085);
    calfFin.rotation.x = 0.25;
    const calfVent = new THREE.Mesh(cacheGeo('admin:vent:6', () => new THREE.ConeGeometry(0.028, 0.075, 6)), matCrimsonEnergy);
    calfVent.rotation.x = Math.PI * 0.85;
    calfVent.position.set(0, -0.68, -0.105);

    const boot = box(0.16, 0.11, 0.278, matDarkCarbon, 0, -0.835, 0.048);
    boot.add(wireBox(0.166, 0.116, 0.284, spec.wireHex, 0, 0, 0, 0.82));
    const bootToeCap = box(0.144, 0.06, 0.09, matRoyalGold, 0, -0.852, 0.145);
    const bootSoleGlow = box(0.164, 0.018, 0.262, matCrimsonEnergy, 0, -0.885, 0.046);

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
      leg.add(box(0.072, 0.18, 0.125, matDarkCarbon, 0.112, -0.18, 0.02));
      leg.add(wireBox(0.076, 0.184, 0.129, spec.secondaryWireHex, 0.112, -0.18, 0.02, 0.72));
      leg.add(box(0.078, 0.03, 0.132, matRoyalGold, 0.112, -0.11, 0.02));
    }
    return leg;
  };
  const leftLeg = buildLeg(false);
  const rightLeg = buildLeg(true);
  bodyGroup.add(leftLeg, rightLeg);

  // 2. Pelvis, Armored Wireframe Hip Tassets & Sovereign Belt
  const pelvis = new THREE.Mesh(geoCyl(0.215, 0.185, 0.22, 8), matObsidianSuit);
  pelvis.scale.set(1.18, 1, 0.84);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(geoCyl(0.23, 0.23, 0.088, 8), matDarkCarbon);
  belt.scale.set(1.18, 1, 0.88);
  belt.position.y = 0.97;

  const buckleFrame = box(0.11, 0.08, 0.04, matRoyalGold, 0, 0.97, 0.198);
  const buckleCore = new THREE.Mesh(geoOcta(0.028, 0), matCrimsonEnergy);
  buckleCore.position.set(0, 0.97, 0.22);

  bodyGroup.add(pelvis, belt, buckleFrame, buckleCore);
  [-1, 1].forEach((side) => {
    const tasset = box(0.056, 0.21, 0.195, matTitaniumPlate, side * 0.255, 0.88, 0.01);
    tasset.rotation.z = side * 0.16;
    tasset.add(wireBox(0.06, 0.216, 0.2, spec.wireHex, 0, 0, 0, 0.85));
    const tassetGold = box(0.022, 0.18, 0.2, matRoyalGold, side * 0.278, 0.88, 0.01);
    tassetGold.rotation.z = side * 0.16;
    bodyGroup.add(tasset, tassetGold);
  });

  // 3. Upper Body Pivot (pitches with aim)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.02, 0);
  bodyGroup.add(upperBody);

  const torso = new THREE.Mesh(geoCyl(0.278, 0.21, 0.53, 8), matObsidianSuit);
  torso.scale.set(1.16, 1, 0.82);
  torso.position.y = 0.24;
  torso.castShadow = true;
  upperBody.add(torso);

  // Sculpted Obsidian-Crimson Cuirass + Wireframe Exoskeleton Cage
  const cuirass = new THREE.Mesh(geoCyl(0.296, 0.246, 0.42, 8), matTitaniumPlate);
  cuirass.scale.set(1.18, 1, 0.88);
  cuirass.position.set(0, 0.275, 0.008);
  upperBody.add(cuirass);
  upperBody.add(wireBox(0.56, 0.43, 0.42, spec.wireHex, 0, 0.275, 0.008, 0.78));

  // Ribbed glowing crimson vector vents on lower abdomen
  for (let r = 0; r < 3; r++) {
    upperBody.add(box(0.16 - r * 0.018, 0.018, 0.04, matCrimsonEnergy, 0, 0.16 - r * 0.042, 0.232));
  }

  // Front & Back Sovereign Crest Patches
  const frontPatchMat = new THREE.MeshStandardMaterial({
    map: getSwatPatchTexture('ADMIN', 'ITZTATHIM', true),
    roughness: 0.35,
    metalness: 0.45,
  });
  const frontPatch = box(0.21, 0.095, 0.022, frontPatchMat, 0, 0.43, 0.242);
  const backPatchMat = new THREE.MeshStandardMaterial({
    map: getSwatPatchTexture('ADMIN', 'ITZTATHIM', true),
    roughness: 0.35,
    metalness: 0.45,
  });
  const backPatch = box(0.28, 0.125, 0.024, backPatchMat, 0, 0.41, -0.232);
  upperBody.add(frontPatch, backPatch);

  // Animated Chest Hexagonal Crimson-Gold Arc Reactor Core
  const reactorGroup = new THREE.Group();
  reactorGroup.position.set(0, 0.305, 0.252);
  const reactorBezel = new THREE.Mesh(geoTorus(0.07, 0.014, 6, 6), matRoyalGold);
  const reactorRing = new THREE.Mesh(geoTorus(0.048, 0.009, 6, 6), matCrimsonEnergy);
  const reactorCore = new THREE.Mesh(geoOcta(0.032, 0), matSovereignEnergy);
  reactorCore.scale.set(1, 1, 0.5);
  reactorGroup.add(reactorBezel, reactorRing, reactorCore);
  upperBody.add(reactorGroup);

  // 24K Gold shoulder-to-chest collar chevrons
  [-1, 1].forEach((side) => {
    const chevron = box(0.055, 0.16, 0.04, matRoyalGold, side * 0.145, 0.41, 0.222);
    chevron.rotation.z = side * 0.32;
    upperBody.add(chevron);
  });

  // Cyber-Sovereign Obsidian-Crimson Plasma Thruster Pack
  const packBody = box(0.3, 0.34, 0.17, matDarkCarbon, 0, 0.25, -0.245);
  packBody.add(wireBox(0.306, 0.346, 0.176, spec.secondaryWireHex, 0, 0, 0, 0.8));
  const packSpine = box(0.056, 0.28, 0.05, matRoyalGold, 0, 0.26, -0.32);
  const packCore = box(0.032, 0.22, 0.036, matCrimsonEnergy, 0, 0.26, -0.34);
  upperBody.add(packBody, packSpine, packCore);

  // Twin Back Plasma Thruster Nozzles
  [-1, 1].forEach((side) => {
    const nozzle = new THREE.Mesh(geoCyl(0.035, 0.05, 0.09, 6), matTitaniumPlate);
    nozzle.rotation.x = 0.35;
    nozzle.position.set(side * 0.095, 0.14, -0.29);
    const plume = new THREE.Mesh(cacheGeo('admin:plume:6', () => new THREE.ConeGeometry(0.034, 0.14, 6)), matCrimsonEnergy);
    plume.rotation.x = Math.PI + 0.35;
    plume.position.set(side * 0.095, 0.055, -0.325);
    upperBody.add(nozzle, plume);
  });

  // Orbital Sovereign Hexagonal Wireframe Halo Ring behind shoulders
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 0.58, -0.25);
  haloGroup.rotation.x = 0.2;
  const outerHalo = new THREE.Mesh(geoTorus(0.285, 0.013, 6, 6), matRoyalGold);
  const innerHalo = new THREE.Mesh(geoTorus(0.232, 0.009, 6, 6), matCrimsonEnergy);
  const haloWire = wireCyl(0.305, 0.305, 0.02, 6, spec.wireHex, 0, 0, 0, Math.PI / 2, 0.78);
  haloGroup.add(outerHalo, innerHalo, haloWire);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const node = new THREE.Mesh(geoOcta(0.025, 0), i % 2 === 0 ? matRoyalGold : matCrimsonEnergy);
    node.position.set(Math.cos(a) * 0.285, Math.sin(a) * 0.285, 0);
    haloGroup.add(node);
  }
  upperBody.add(haloGroup);

  // Heavy Armor Upgrade Layer (`vestMesh` shown when armor Tier 1-7 equipped)
  const vestMesh = new THREE.Group();
  const collar = new THREE.Mesh(geoTorus(0.195, 0.048, 6, 6), matRoyalGold);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.525, 0);
  vestMesh.add(collar);
  [-1, 1].forEach((side) => {
    const pauldron = box(0.22, 0.19, 0.24, matTitaniumPlate, side * 0.365, 0.455, 0.01);
    pauldron.rotation.z = -side * 0.36;
    pauldron.add(wireBox(0.228, 0.198, 0.248, spec.wireHex, 0, 0, 0, 0.92));
    const goldRim = box(0.23, 0.03, 0.25, matRoyalGold, 0, -0.075, 0);
    const vent = box(0.095, 0.028, 0.145, matCrimsonEnergy, side * 0.04, 0.065, 0);
    const fin = box(0.025, 0.115, 0.11, matRoyalGold, side * 0.085, 0.12, -0.02);
    fin.rotation.z = -side * 0.32;
    pauldron.add(goldRim, vent, fin);
    vestMesh.add(pauldron);
  });
  vestMesh.visible = false;
  upperBody.add(vestMesh);

  // 4. Sovereign Crowned Angular Cyber-Helmet + 12x12 Pixel-Art Crown Visor + Floating Holo-Crown
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.01);
  upperBody.add(headGroup);

  const headShell = box(0.295, 0.305, 0.3, matTitaniumPlate, 0, 0.02, -0.005);
  headShell.add(wireBox(0.308, 0.318, 0.312, spec.wireHex, 0, 0, 0, 0.92));
  const innerHeadCage = wireBox(0.324, 0.334, 0.328, spec.secondaryWireHex, 0, 0.02, -0.005, 0.62);

  // 12x12 Pixel-Art Sovereign Crown Visor Mask on Front Faceplate
  const facePlate = new THREE.Mesh(geoPlane(0.255, 0.255), visorMaskMat);
  facePlate.position.set(0, 0.02, 0.151);

  // Gold sagittal crest & brow diadem
  const crestRidge = box(0.038, 0.044, 0.31, matRoyalGold, 0, 0.19, -0.01);
  const browCrown = box(0.26, 0.032, 0.048, matRoyalGold, 0, 0.155, 0.152);
  const browGem = new THREE.Mesh(geoOcta(0.024, 0), matCrimsonEnergy);
  browGem.position.set(0, 0.158, 0.184);

  // Swept 24K Gold Valkyrie Crown Fins on sides of helmet
  const crownFinGeo = createAdminCrownFinGeometry();
  const finL = new THREE.Mesh(crownFinGeo, matRoyalGold);
  finL.position.set(-0.155, 0.05, 0.02);
  finL.rotation.set(0.2, -Math.PI * 0.56, 0.12);
  const finR = new THREE.Mesh(crownFinGeo, matRoyalGold);
  finR.scale.x = -1;
  finR.position.set(0.155, 0.05, 0.02);
  finR.rotation.set(0.2, Math.PI * 0.56, -0.12);

  // Ear pods with glowing crimson accents
  [-1, 1].forEach((s) => {
    const cup = new THREE.Mesh(geoCyl(0.056, 0.056, 0.044, 6), matTitaniumPlate);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * 0.172, 0.01, -0.01);
    const cupGlow = new THREE.Mesh(geoCyl(0.032, 0.032, 0.048, 6), matCrimsonEnergy);
    cupGlow.rotation.z = Math.PI / 2;
    cupGlow.position.set(s * 0.172, 0.01, -0.01);
    headGroup.add(cup, cupGlow);
  });

  // Floating spinning Sovereign Wireframe Holo-Crown above helmet
  const holoCrown = new THREE.Group();
  holoCrown.position.set(0, 0.285, 0);
  const crownBaseRing = new THREE.Mesh(geoTorus(0.098, 0.011, 6, 6), matRoyalGold);
  crownBaseRing.rotation.x = Math.PI / 2;
  holoCrown.add(crownBaseRing, wireCyl(0.108, 0.108, 0.018, 6, spec.wireHex, 0, 0, 0, 0, 0.85));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const spike = new THREE.Mesh(
      cacheGeo('admin:spike:4', () => new THREE.ConeGeometry(0.017, 0.056, 4)),
      i % 2 === 0 ? matRoyalGold : matCrimsonEnergy
    );
    spike.position.set(Math.cos(a) * 0.094, 0.03, Math.sin(a) * 0.094);
    holoCrown.add(spike);
  }
  const centerJewel = new THREE.Mesh(geoOcta(0.028, 0), matCrimsonEnergy);
  centerJewel.add(wireOcta(0.04, spec.secondaryWireHex, 0, 0, 0, 0.92));
  centerJewel.position.y = 0.038;
  holoCrown.add(centerJewel);

  headGroup.add(headShell, innerHeadCage, facePlate, crestRidge, browCrown, browGem, finL, finR, holoCrown);

  // 5. Gauntleted Exo-Arms with 24K Gold Cuffs, Wireframe Bracers & Crimson Strips
  const buildArm = (isRight: boolean) => {
    const s = isRight ? 1 : -1;
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(s * 0.325, 0.42, 0.02);
    arm.add(new THREE.Mesh(geoSphere(0.098, 8, 6), matTitaniumPlate));
    arm.add(new THREE.Mesh(geoTorus(0.088, 0.012, 6, 6), matRoyalGold));
    const upper = new THREE.Mesh(geoCyl(0.08, 0.068, 0.25, 8), matObsidianSuit);
    upper.position.y = -0.13;
    const sleeveGold = box(0.028, 0.09, 0.086, matRoyalGold, s * 0.072, -0.1, 0);
    const fore = box(0.12, 0.24, 0.12, matTitaniumPlate, 0, -0.38, 0.015);
    fore.add(wireBox(0.126, 0.246, 0.126, spec.wireHex, 0, 0, 0, 0.85));
    const gauntletGlow = box(0.02, 0.17, 0.026, matCrimsonEnergy, s * 0.064, -0.38, 0.018);
    const wristCuff = new THREE.Mesh(geoCyl(0.064, 0.064, 0.036, 6), matRoyalGold);
    wristCuff.position.set(0, -0.47, 0.022);
    const hand = new THREE.Mesh(geoSphere(0.058, 6, 6), matDarkCarbon);
    hand.position.set(0, -0.51, 0.03);
    arm.add(upper, sleeveGold, fore, gauntletGlow, wristCuff, hand);
    if (!isRight) {
      arm.add(box(0.048, 0.072, 0.018, matCrimsonEnergy, 0.055, -0.43, 0.038));
    }
    return arm;
  };
  const leftArm = buildArm(false);
  leftArm.rotation.set(-1.26, 0.78, -0.08);
  const rightArm = buildArm(true);
  rightArm.rotation.set(-1.25, -0.16, 0);
  upperBody.add(leftArm, rightArm);

  // 6. Live Held Weapon Anchor + Faceted Crimson-Gold Muzzle Flash
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.24, 0.23, 0.42);
  weaponAnchor.rotation.y = Math.PI;
  weaponAnchor.scale.setScalar(1.18);
  upperBody.add(weaponAnchor);

  const muzzleFlash = new THREE.Mesh(
    geoOcta(0.19, 0),
    new THREE.MeshBasicMaterial({ color: 0xfde68a, toneMapped: false })
  );
  muzzleFlash.add(wireOcta(0.26, spec.wireHex, 0, 0, 0, 0.95));
  muzzleFlash.position.set(0.24, 0.25, 1.05);
  muzzleFlash.visible = false;
  upperBody.add(muzzleFlash);

  // 7. Sovereign Hexagonal Ground Simulation Sigil Ring
  const groundAura = new THREE.Group();
  groundAura.position.y = 0.028;
  const auraInner = new THREE.Mesh(
    geoRing(0.56, 0.62, 6),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    })
  );
  auraInner.rotation.x = -Math.PI / 2;
  const auraOuter = new THREE.Mesh(
    geoRing(0.7, 0.74, 6),
    new THREE.MeshBasicMaterial({
      color: 0xff2438,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    })
  );
  auraOuter.rotation.x = -Math.PI / 2;
  groundAura.add(auraInner, auraOuter);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const tick = new THREE.Mesh(
      geoPlane(0.06, 0.15),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfbbf24 : 0xff2438,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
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
    geoCyl(0.1, 0.34, 7.5, 6),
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
    geoPlane(0.92, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x140608, side: THREE.DoubleSide })
  );
  hpBarBg.position.set(0, 2.16, 0);
  const hpBarFill = new THREE.Mesh(
    geoPlane(0.88, 0.065),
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
      glowMat: matCrimsonEnergy,
      violetGlowMat: matSovereignEnergy,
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

  const spec = OPERATOR_VISUAL_SPECS.player;
  const hullTex = getSpecterHullTexture(spec.hullHex, spec.wireHex);
  const plateTex = getSpecterHullTexture(spec.armorHex, spec.wireHex);

  const matSimSuit = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hullTex,
    roughness: 0.74,
    metalness: 0.26,
    envMapIntensity: 0.26,
  });
  const matSimCloth = new THREE.MeshStandardMaterial({
    color: spec.hullHex,
    roughness: 0.82,
    metalness: 0.18,
    envMapIntensity: 0.22,
  });
  const matPlateObsidian = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plateTex,
    roughness: 0.54,
    metalness: 0.42,
    envMapIntensity: 0.32,
  });
  const matArmorCharcoal = new THREE.MeshStandardMaterial({
    color: spec.plateHex,
    roughness: 0.62,
    metalness: 0.36,
    envMapIntensity: 0.26,
  });
  const matSquadAccent = new THREE.MeshBasicMaterial({ color: badgeHex, toneMapped: false });
  const matCrimsonTrim = new THREE.MeshBasicMaterial({ color: spec.coreHex, toneMapped: false });
  const visorMaskMat = new THREE.MeshBasicMaterial({
    map: getOperatorPixelMaskTexture('player', badgeHex),
    toneMapped: false,
  });

  // 1. Tactical Sim-Ops BDU Legs, Wireframe Knee Pads, Drop-Leg Holster & Combat Boots
  const buildLeg = (isRight: boolean) => {
    const leg = new THREE.Group();
    const s = isRight ? 1 : -1;
    leg.position.set(s * 0.145, 0.88, 0);
    leg.add(new THREE.Mesh(geoSphere(0.105, 8, 6), matSimCloth));
    const thigh = new THREE.Mesh(geoCyl(0.108, 0.088, 0.38, 8), matSimCloth);
    thigh.position.y = -0.2;
    const cargoPocket = box(0.056, 0.16, 0.125, matPlateObsidian, s * 0.095, -0.2, 0.01);
    cargoPocket.add(wireBox(0.06, 0.164, 0.129, spec.wireHex, 0, 0, 0, 0.68));
    const knee = new THREE.Mesh(geoSphere(0.088, 8, 6), matSimSuit);
    knee.position.set(0, -0.41, 0.006);
    const kneePad = box(0.115, 0.125, 0.055, matArmorCharcoal, 0, -0.41, 0.078);
    kneePad.add(wireBox(0.12, 0.13, 0.058, spec.wireHex, 0, 0, 0, 0.84));
    const shin = new THREE.Mesh(geoCyl(0.085, 0.068, 0.34, 8), matSimSuit);
    shin.position.set(0, -0.6, -0.008);
    const boot = box(0.152, 0.108, 0.264, matArmorCharcoal, 0, -0.835, 0.045);
    boot.add(wireBox(0.156, 0.112, 0.268, spec.wireHex, 0, 0, 0, 0.72));
    leg.add(thigh, cargoPocket, knee, kneePad, shin, boot);
    if (isRight) {
      const holster = box(0.066, 0.18, 0.122, matArmorCharcoal, 0.108, -0.18, 0.02);
      holster.add(wireBox(0.07, 0.184, 0.126, spec.wireHex, 0, 0, 0, 0.72));
      leg.add(holster, box(0.072, 0.028, 0.19, matPlateObsidian, 0.09, -0.12, 0.01));
    }
    return leg;
  };
  const leftLeg = buildLeg(false);
  const rightLeg = buildLeg(true);
  bodyGroup.add(leftLeg, rightLeg);

  // 2. Pelvis & Sim-Ops Utility Belt
  const pelvis = new THREE.Mesh(geoCyl(0.205, 0.18, 0.21, 8), matSimSuit);
  pelvis.scale.set(1.15, 1, 0.82);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(geoCyl(0.22, 0.22, 0.085, 8), matArmorCharcoal);
  belt.scale.set(1.16, 1, 0.85);
  belt.position.y = 0.97;
  const bucklePip = new THREE.Mesh(geoOcta(0.026, 0), matCrimsonTrim);
  bucklePip.position.set(0, 0.97, 0.21);
  bodyGroup.add(
    pelvis,
    belt,
    box(0.075, 0.12, 0.11, matPlateObsidian, -0.235, 0.96, 0.03),
    box(0.075, 0.12, 0.11, matPlateObsidian, 0.235, 0.96, 0.03),
    box(0.085, 0.068, 0.034, matArmorCharcoal, 0, 0.97, 0.19),
    bucklePip
  );

  // 3. Upper Body Pivot (pitches with aim)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.02, 0);
  bodyGroup.add(upperBody);

  const torso = new THREE.Mesh(geoCyl(0.27, 0.205, 0.52, 8), matSimSuit);
  torso.scale.set(1.15, 1, 0.8);
  torso.position.y = 0.24;
  torso.castShadow = true;
  upperBody.add(torso);

  // Ballistic Obsidian-Crimson Plate Carrier Vest + Wireframe Harness
  const carrier = new THREE.Mesh(geoCyl(0.288, 0.242, 0.42, 8), matPlateObsidian);
  carrier.scale.set(1.17, 1, 0.86);
  carrier.position.set(0, 0.27, 0.005);
  upperBody.add(carrier);
  upperBody.add(wireBox(0.54, 0.42, 0.4, spec.wireHex, 0, 0.27, 0.005, 0.72));

  // Front & Back SIM-OPS // VECTOR Tactical Patches + Mag Pouches
  const frontPatchMat = new THREE.MeshStandardMaterial({
    map: getSwatPatchTexture('SIM-OPS', 'VECTOR'),
    roughness: 0.45,
    metalness: 0.35,
  });
  const frontPatch = box(0.23, 0.115, 0.025, frontPatchMat, 0, 0.36, 0.235);
  const backPatchMat = new THREE.MeshStandardMaterial({
    map: getSwatPatchTexture('SIM-OPS', 'VECTOR'),
    roughness: 0.45,
    metalness: 0.35,
  });
  const backPatch = box(0.3, 0.145, 0.025, backPatchMat, 0, 0.38, -0.228);
  for (let m = -1; m <= 1; m++) {
    const pouch = box(0.072, 0.14, 0.056, matArmorCharcoal, m * 0.086, 0.17, 0.228);
    pouch.add(wireBox(0.076, 0.144, 0.06, spec.wireHex, 0, 0, 0, 0.65));
    upperBody.add(pouch);
  }
  const chestCore = new THREE.Mesh(geoOcta(0.024, 0), matCrimsonTrim);
  chestCore.position.set(-0.155, 0.41, 0.225);
  upperBody.add(frontPatch, backPatch, chestCore);

  // Compact Tactical Vector Comms Pack & Antenna on Lower Back
  const pack = box(0.24, 0.22, 0.13, matArmorCharcoal, 0, 0.16, -0.24);
  pack.add(wireBox(0.246, 0.226, 0.136, spec.wireHex, 0, 0, 0, 0.74));
  const antenna = new THREE.Mesh(geoCyl(0.007, 0.011, 0.48, 6), matArmorCharcoal);
  antenna.position.set(-0.14, 0.46, -0.245);
  const antennaTip = new THREE.Mesh(geoOcta(0.026, 0), matSquadAccent);
  antennaTip.position.set(-0.14, 0.7, -0.245);
  upperBody.add(pack, antenna, antennaTip);

  // Heavy Armor Upgrade Layer (Collar Guard & Wireframe Juggernaut Pauldrons)
  const vestMesh = new THREE.Group();
  const collar = new THREE.Mesh(geoTorus(0.185, 0.05, 6, 6), matPlateObsidian);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.52, 0);
  vestMesh.add(collar);
  [-1, 1].forEach((side) => {
    const p = box(0.2, 0.175, 0.22, matPlateObsidian, side * 0.36, 0.455, 0.01);
    p.rotation.z = -side * 0.35;
    p.add(wireBox(0.208, 0.182, 0.228, spec.wireHex, 0, 0, 0, 0.88));
    p.add(box(0.095, 0.028, 0.15, matSquadAccent, side * 0.035, 0.06, 0));
    vestMesh.add(p);
  });
  vestMesh.visible = false;
  upperBody.add(vestMesh);

  // 4. Angular Sim-Ops Helmet, Crimson Wireframe Crown & 12x12 Pixel-Art Tactical Visor
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.01);
  upperBody.add(headGroup);

  const headShell = box(0.275, 0.285, 0.28, matPlateObsidian, 0, 0.015, -0.005);
  headShell.add(wireBox(0.288, 0.298, 0.292, spec.wireHex, 0, 0, 0, 0.9));

  // Recessed 12x12 Pixel-Art Tactical Operator Visor Mask
  const facePlate = new THREE.Mesh(geoPlane(0.238, 0.238), visorMaskMat);
  facePlate.position.set(0, 0.015, 0.141);

  const nvgMount = box(0.072, 0.044, 0.056, matArmorCharcoal, 0, 0.148, 0.145);
  nvgMount.add(wireBox(0.076, 0.048, 0.06, spec.wireHex, 0, 0, 0, 0.82));
  const topStrobe = box(0.046, 0.024, 0.065, matSquadAccent, 0, 0.178, -0.02);
  const helmFlash = cyl(0.02, 0.02, 0.08, 6, matArmorCharcoal, 0.16, 0.04, 0.045);
  const helmLens = new THREE.Mesh(cacheGeo('helm:lens:8', () => new THREE.CircleGeometry(0.018, 8)), chalkGlowMat);
  helmLens.position.set(0.16, 0.04, 0.088);
  headGroup.add(headShell, facePlate, nvgMount, topStrobe, helmFlash, helmLens);
  [-1, 1].forEach((s) => {
    const cup = new THREE.Mesh(geoCyl(0.052, 0.052, 0.04, 6), matArmorCharcoal);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * 0.162, 0.01, -0.01);
    headGroup.add(cup);
  });

  // 5. Two-Handed Sim-Ops Arms with Wireframe Forearms & Squad Sleeve Strips
  const buildArm = (isRight: boolean) => {
    const s = isRight ? 1 : -1;
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(s * 0.325, 0.42, 0.02);
    arm.add(new THREE.Mesh(geoSphere(0.094, 8, 6), matSimSuit));
    const upper = new THREE.Mesh(geoCyl(0.078, 0.066, 0.25, 8), matSimCloth);
    upper.position.y = -0.13;
    const sleeveStrip = box(0.026, 0.082, 0.082, matSquadAccent, s * 0.068, -0.1, 0);
    const fore = box(0.114, 0.24, 0.114, matPlateObsidian, 0, -0.38, 0.015);
    fore.add(wireBox(0.12, 0.246, 0.12, spec.wireHex, 0, 0, 0, 0.72));
    const hand = new THREE.Mesh(geoSphere(0.056, 6, 6), matArmorCharcoal);
    hand.position.set(0, -0.51, 0.03);
    arm.add(upper, sleeveStrip, fore, hand);
    return arm;
  };
  const leftArm = buildArm(false);
  leftArm.rotation.set(-1.26, 0.78, -0.08);
  const rightArm = buildArm(true);
  rightArm.rotation.set(-1.25, -0.16, 0);
  upperBody.add(leftArm, rightArm);

  // 6. Live Held Weapon Anchor + Faceted Crimson-Chalk Muzzle Flash
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.24, 0.23, 0.42);
  weaponAnchor.rotation.y = Math.PI;
  weaponAnchor.scale.setScalar(1.18);
  upperBody.add(weaponAnchor);

  const muzzleFlash = new THREE.Mesh(
    geoOcta(0.19, 0),
    new THREE.MeshBasicMaterial({ color: 0xfdeaea, toneMapped: false })
  );
  muzzleFlash.add(wireOcta(0.25, spec.wireHex, 0, 0, 0, 0.95));
  muzzleFlash.position.set(0.24, 0.25, 1.05);
  muzzleFlash.visible = false;
  upperBody.add(muzzleFlash);

  // 7. Downed SOS Beacon & Overhead Callsign + HP Bar (attached to upright outer group!)
  const beacon = new THREE.Mesh(
    geoCyl(0.1, 0.34, 7.5, 6),
    new THREE.MeshBasicMaterial({ color: 0xff2438, transparent: true, opacity: 0.58 })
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
    geoPlane(0.92, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x140808, side: THREE.DoubleSide })
  );
  hpBarBg.position.set(0, 2.04, 0);
  const hpBarFill = new THREE.Mesh(
    geoPlane(0.88, 0.065),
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

