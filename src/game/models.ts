import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
  getBrushedSteelBumpTexture,
  getCamoTextures,
  getHorrorGarmentTexture,
  getHumanFaceTexture,
  getHumanHairTexture,
  getHumanSkinTexture,
  getKnurledGripBumpTexture,
  getOperatorPixelMaskTexture,
  getRealisticWoodTexture,
  getSpecterHullTexture,
  getStippledGripTexture,
  getTacticalWeaponHullTexture,
  getWoodGrainBumpTexture,
} from './textures';
import {
  MEME_WEAPONS_VFX,
  OPERATOR_VISUAL_SPECS,
  POOP_GUN_VFX,
  RAILGUN_SIM_VFX,
  SPECTER_VISUAL_SPECS,
  WEAPON_THEME_PROFILES,
} from './tacticalTheme';
import { isMemeWeaponId } from './horrorAtmosphere';

export interface ZombieFlashPair {
  mesh: THREE.Mesh;
  baseMat: THREE.Material;
}

export interface ZombieRig {
  group: THREE.Group;
  torsoGroup?: THREE.Group;
  headMesh: THREE.Mesh;
  jawMesh?: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftForearm?: THREE.Object3D;
  rightForearm?: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftShin?: THREE.Object3D;
  rightShin?: THREE.Object3D;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hitMaterials: THREE.MeshStandardMaterial[];
  hitFlashPairs?: ZombieFlashPair[];
  activeFlashHex?: number;
  typeKey?: ZombieTypeKey;
  poolStageKey?: number;
  baseScale?: number;
  baseTorsoTilt?: number;
  glowSacs: THREE.Object3D[];
  glowSacBasePos?: Array<[number, number, number]>;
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

export interface BarricadeRig {
  group: THREE.Group;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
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
  leftElbow?: THREE.Group;
  rightElbow?: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee?: THREE.Group;
  rightKnee?: THREE.Group;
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
  leftElbow?: THREE.Group;
  rightElbow?: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee?: THREE.Group;
  rightKnee?: THREE.Group;
  vestMesh: THREE.Group;
  weaponAnchor: THREE.Group;
  muzzleFlash: THREE.Mesh;
  flashlightLens?: THREE.Mesh;
  flashlightBeam?: THREE.Mesh;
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

// Realistic Survival-Horror PBR gunsmith materials (CNC-milled blued steel, brushed chrome, knurled polymer, oiled walnut, burnished copper)
const steelBumpTex = getBrushedSteelBumpTexture();
const knurlBumpTex = getKnurledGripBumpTexture();
const woodBumpTex = getWoodGrainBumpTexture();

const gunMetalMat = new THREE.MeshStandardMaterial({
  map: getTacticalWeaponHullTexture(0x1f252b, 0x525c64),
  bumpMap: steelBumpTex,
  bumpScale: 0.0028,
  color: 0xffffff,
  roughness: 0.44,
  metalness: 0.82,
  envMapIntensity: 0.48,
});
const darkMetalMat = new THREE.MeshStandardMaterial({
  bumpMap: steelBumpTex,
  bumpScale: 0.0022,
  color: 0x111519,
  roughness: 0.54,
  metalness: 0.76,
  envMapIntensity: 0.36,
});
const steelBarrelMat = new THREE.MeshStandardMaterial({
  bumpMap: steelBumpTex,
  bumpScale: 0.0018,
  color: 0x353e46,
  roughness: 0.28,
  metalness: 0.92,
  envMapIntensity: 0.62,
});
const bluedBarrelMat = new THREE.MeshStandardMaterial({
  bumpMap: steelBumpTex,
  bumpScale: 0.0016,
  color: 0x1b222a,
  roughness: 0.26,
  metalness: 0.94,
  envMapIntensity: 0.64,
});
const gunOilChromeMat = new THREE.MeshStandardMaterial({
  bumpMap: steelBumpTex,
  bumpScale: 0.001,
  color: 0xaab4bc,
  roughness: 0.18,
  metalness: 0.95,
  envMapIntensity: 0.78,
});
const silverSlideMat = new THREE.MeshStandardMaterial({
  bumpMap: steelBumpTex,
  bumpScale: 0.0022,
  color: 0x9099a1,
  roughness: 0.25,
  metalness: 0.9,
  envMapIntensity: 0.68,
});
const gripMat = new THREE.MeshStandardMaterial({
  map: getStippledGripTexture(),
  bumpMap: knurlBumpTex,
  bumpScale: 0.0045,
  color: 0xffffff,
  roughness: 0.88,
  metalness: 0.08,
  envMapIntensity: 0.16,
});
const rubberPadMat = new THREE.MeshStandardMaterial({
  bumpMap: knurlBumpTex,
  bumpScale: 0.0032,
  color: 0x0d1013,
  roughness: 0.94,
  metalness: 0.04,
  envMapIntensity: 0.1,
});
const boreBlackMat = new THREE.MeshBasicMaterial({
  color: 0x020304,
});
const oliveDrabMat = new THREE.MeshStandardMaterial({
  map: getTacticalWeaponHullTexture(0x273026, 0x4b5749),
  bumpMap: steelBumpTex,
  bumpScale: 0.0024,
  color: 0xffffff,
  roughness: 0.68,
  metalness: 0.34,
  envMapIntensity: 0.28,
});
const tanPolymerMat = new THREE.MeshStandardMaterial({
  bumpMap: knurlBumpTex,
  bumpScale: 0.0022,
  color: 0x443c32,
  roughness: 0.78,
  metalness: 0.14,
  envMapIntensity: 0.2,
});
const woodStockMat = new THREE.MeshStandardMaterial({
  map: getRealisticWoodTexture(),
  bumpMap: woodBumpTex,
  bumpScale: 0.004,
  color: 0xffffff,
  roughness: 0.62,
  metalness: 0.06,
  envMapIntensity: 0.28,
});
const shellRedMat = new THREE.MeshStandardMaterial({
  color: 0x82171b,
  roughness: 0.44,
  metalness: 0.14,
  envMapIntensity: 0.26,
});
const brassMat = new THREE.MeshStandardMaterial({
  bumpMap: steelBumpTex,
  bumpScale: 0.0012,
  color: 0xb6934c,
  roughness: 0.26,
  metalness: 0.92,
  envMapIntensity: 0.65,
});
const copperJacketMat = new THREE.MeshStandardMaterial({
  bumpMap: steelBumpTex,
  bumpScale: 0.0014,
  color: 0xa65c37,
  roughness: 0.28,
  metalness: 0.9,
  envMapIntensity: 0.62,
});
const opticCoatedGlassMat = new THREE.MeshStandardMaterial({
  color: 0x1e3836,
  roughness: 0.08,
  metalness: 0.85,
  transparent: true,
  opacity: 0.55,
  envMapIntensity: 0.9,
});
const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x5c8994, toneMapped: false });
const tritiumGreenMat = new THREE.MeshBasicMaterial({ color: 0x62b878, toneMapped: false });
const laserRedMat = new THREE.MeshBasicMaterial({ color: 0xb82424, toneMapped: false });
const crimsonGlowMat = new THREE.MeshBasicMaterial({ color: 0x9e2222, toneMapped: false });
const chalkGlowMat = new THREE.MeshBasicMaterial({ color: 0xcfc8b2, toneMapped: false });
const goldGlowMat = new THREE.MeshBasicMaterial({ color: 0xb89042, toneMapped: false });

const SHARED_STATIC_MATS = new Set<THREE.Material>([
  gunMetalMat,
  darkMetalMat,
  steelBarrelMat,
  bluedBarrelMat,
  gunOilChromeMat,
  silverSlideMat,
  gripMat,
  rubberPadMat,
  boreBlackMat,
  oliveDrabMat,
  tanPolymerMat,
  woodStockMat,
  shellRedMat,
  brassMat,
  copperJacketMat,
  opticCoatedGlassMat,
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

function geoCyl(
  rTop: number,
  rBot: number,
  len: number,
  seg: number,
  hSeg = 1,
  openEnded = false,
  thetaStart = 0,
  thetaLength = Math.PI * 2
): THREE.CylinderGeometry {
  return cacheGeo(
    `cyl:${rTop.toFixed(4)}:${rBot.toFixed(4)}:${len.toFixed(4)}:${seg}:${hSeg}:${openEnded ? 1 : 0}:${thetaStart.toFixed(3)}:${thetaLength.toFixed(3)}`,
    () => new THREE.CylinderGeometry(rTop, rBot, len, seg, hSeg, openEnded, thetaStart, thetaLength)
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
  // MIL-STD-1913 beveled dovetail spine + recessed center sight channel
  g.add(box(0.025, 0.007, length, darkMetalMat, 0, yPos, zCenter));
  g.add(box(0.032, 0.0035, length, steelBarrelMat, 0, yPos + 0.0035, zCenter));
  g.add(box(0.008, 0.0025, length + 0.001, boreBlackMat, 0, yPos + 0.0055, zCenter));
  const pitch = 0.0175;
  const slots = Math.max(2, Math.floor(length / pitch));
  const startZ = zCenter - ((slots - 1) * pitch) / 2;
  for (let i = 0; i < slots; i++) {
    const z = startZ + i * pitch;
    // Left & right split Picatinny cross-lugs flanking the center channel
    g.add(box(0.0125, 0.0055, 0.0085, gunMetalMat, -0.011, yPos + 0.0062, z));
    g.add(box(0.0125, 0.0055, 0.0085, gunMetalMat, 0.011, yPos + 0.0062, z));
  }
  return g;
}

function buildTriggerAndGrip(yPos: number, zPos: number, mat: THREE.Material = gripMat): THREE.Group {
  const g = new THREE.Group();
  // Sculpted ergonomic pistol grip core + contoured palm swell side panels + curved backstrap
  const gripCore = box(0.038, 0.146, 0.056, darkMetalMat, 0, yPos, zPos);
  gripCore.rotation.x = 0.29;
  g.add(gripCore);

  const leftPanel = box(0.006, 0.128, 0.044, mat, -0.0195, yPos - 0.003, zPos + 0.001);
  leftPanel.rotation.x = 0.29;
  const rightPanel = box(0.006, 0.128, 0.044, mat, 0.0195, yPos - 0.003, zPos + 0.001);
  rightPanel.rotation.x = 0.29;
  g.add(leftPanel, rightPanel);

  // Ergonomic palm-swell backstrap curve + beaver-tail tang
  const backstrap = cyl(0.0185, 0.0215, 0.132, 10, mat, 0, yPos - 0.004, zPos + 0.017, 0.29);
  const beaverTail = box(0.03, 0.014, 0.032, darkMetalMat, 0, yPos + 0.064, zPos + 0.034);
  beaverTail.rotation.x = -0.22;
  g.add(backstrap, beaverTail);

  // Molded front finger-groove contours
  for (let f = 0; f < 3; f++) {
    const groove = new THREE.Mesh(cacheGeo('grip:groove', () => new THREE.CylinderGeometry(0.0155, 0.0155, 0.04, 10)), mat);
    groove.rotation.z = Math.PI / 2;
    groove.position.set(0, yPos + 0.026 - f * 0.031, zPos - 0.023 - f * 0.009);
    g.add(groove);
  }

  // Flared grip base rim + lanyard loop pin
  const heelBase = box(0.045, 0.012, 0.064, darkMetalMat, 0, yPos - 0.072, zPos + 0.02);
  heelBase.rotation.x = 0.29;
  g.add(heelBase);

  // Undercut tactical trigger guard (winter-glove oversized bow)
  g.add(box(0.015, 0.007, 0.072, darkMetalMat, 0, yPos + 0.034, zPos - 0.056));
  const guardFront = box(0.015, 0.042, 0.008, darkMetalMat, 0, yPos + 0.054, zPos - 0.09);
  guardFront.rotation.x = 0.22;
  g.add(guardFront);

  // Curved steel trigger shoe + inner trigger safety blade + pivot pin
  const triggerUpper = box(0.007, 0.02, 0.009, steelBarrelMat, 0, yPos + 0.065, zPos - 0.052);
  triggerUpper.rotation.x = -0.25;
  const triggerLower = box(0.007, 0.018, 0.008, gunOilChromeMat, 0, yPos + 0.05, zPos - 0.056);
  triggerLower.rotation.x = 0.32;
  const triggerPin = cyl(0.0032, 0.0032, 0.048, 8, gunOilChromeMat, 0, yPos + 0.074, zPos - 0.046, 0);
  triggerPin.rotation.z = Math.PI / 2;
  g.add(triggerUpper, triggerLower, triggerPin);

  // Checkered magazine release button & ambidextrous thumb safety selector levers
  g.add(box(0.048, 0.011, 0.013, steelBarrelMat, 0, yPos + 0.048, zPos - 0.026));
  const safetyL = box(0.006, 0.009, 0.026, steelBarrelMat, -0.025, yPos + 0.072, zPos + 0.002);
  safetyL.rotation.x = -0.24;
  const safetyR = box(0.006, 0.009, 0.022, steelBarrelMat, 0.025, yPos + 0.072, zPos + 0.002);
  safetyR.rotation.x = -0.24;
  g.add(safetyL, safetyR);
  return g;
}

function addBoreMuzzle(parent: THREE.Object3D, x: number, y: number, z: number, outerR: number, boreR: number, crownMat: THREE.Material = bluedBarrelMat): void {
  parent.add(cyl(outerR, outerR, 0.008, 12, crownMat, x, y, z));
  parent.add(cyl(boreR, boreR, 0.012, 10, boreBlackMat, x, y, z - 0.002));
}

function addBackupIronSights(parent: THREE.Object3D, yTop: number, zRear: number, zFront: number): void {
  // Folded low-profile MBUS rear sight & front sight tower with protective wings
  parent.add(box(0.032, 0.011, 0.026, darkMetalMat, 0, yTop + 0.008, zRear));
  parent.add(box(0.006, 0.014, 0.012, steelBarrelMat, -0.011, yTop + 0.014, zRear));
  parent.add(box(0.006, 0.014, 0.012, steelBarrelMat, 0.011, yTop + 0.014, zRear));
  parent.add(box(0.024, 0.012, 0.022, darkMetalMat, 0, yTop + 0.008, zFront));
  parent.add(box(0.004, 0.018, 0.008, darkMetalMat, -0.009, yTop + 0.018, zFront));
  parent.add(box(0.004, 0.018, 0.008, darkMetalMat, 0.009, yTop + 0.018, zFront));
  parent.add(box(0.0025, 0.014, 0.004, tritiumGreenMat, 0, yTop + 0.016, zFront));
}

function addTacticalWeaponLight(parent: THREE.Object3D, x: number, y: number, z: number, sideSign: 1 | -1): void {
  // SureFire Scout M300 weapon light: offset rail mount, knurled body, scalloped bezel, reflector lens & tailcap
  parent.add(box(0.018, 0.014, 0.036, darkMetalMat, x - sideSign * 0.01, y + 0.004, z + 0.008));
  parent.add(cyl(0.0105, 0.0105, 0.088, 12, darkMetalMat, x, y, z));
  parent.add(cyl(0.0128, 0.0112, 0.024, 12, bluedBarrelMat, x, y, z - 0.044));
  // Crenellated strike bezel ring + anti-reflective glass lens + warm reflector core
  parent.add(cyl(0.0132, 0.0132, 0.006, 12, steelBarrelMat, x, y, z - 0.056));
  parent.add(cyl(0.0096, 0.0096, 0.004, 12, opticCoatedGlassMat, x, y, z - 0.0565));
  parent.add(cyl(0.007, 0.007, 0.003, 10, chalkGlowMat, x, y, z - 0.055));
  // Knurled rear clicky tailcap
  parent.add(cyl(0.0115, 0.0115, 0.016, 10, steelBarrelMat, x, y, z + 0.048));
  parent.add(cyl(0.0065, 0.0065, 0.008, 8, rubberPadMat, x, y, z + 0.058));
}

function addSlingMount(parent: THREE.Object3D, x: number, y: number, z: number): void {
  parent.add(cyl(0.0085, 0.0085, 0.01, 10, steelBarrelMat, x, y, z, 0));
  const loop = new THREE.Mesh(geoTorus(0.011, 0.0022, 6, 10), darkMetalMat);
  loop.position.set(x, y - 0.011, z);
  loop.rotation.y = Math.PI / 2;
  parent.add(loop);
}

type HoloStyle = 'standard' | 'wide' | 'rail';

function buildEotechHoloSight(y = 0.11, z = -0.04, style: HoloStyle = 'standard'): THREE.Group {
  const g = new THREE.Group();
  g.position.set(0, y, z);

  const hoodMat = getSharedMat('sight:hood:v2', () =>
    new THREE.MeshStandardMaterial({
      bumpMap: steelBumpTex,
      bumpScale: 0.002,
      color: 0x161b20,
      metalness: 0.78,
      roughness: 0.42,
      envMapIntensity: 0.45,
    })
  );
  const retColor = style === 'rail' ? 0xd9a85b : 0xc42828;
  const dotColor = style === 'rail' ? 0xfff3d1 : 0xf4eee0;
  const glassMat = getSharedMat(`sight:glass:v2:${style}`, () =>
    new THREE.MeshBasicMaterial({
      color: 0x7ea4a8,
      transparent: true,
      opacity: 0.065,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  // Forged Picatinny QD clamp base + side throw lever + recoil crossbolt
  g.add(box(0.052, 0.014, 0.088, darkMetalMat, 0, -0.032, -0.008));
  g.add(box(0.01, 0.012, 0.036, steelBarrelMat, -0.029, -0.032, -0.006));
  g.add(cyl(0.0055, 0.0055, 0.058, 8, gunOilChromeMat, 0, -0.034, -0.012, 0));
  // Front CR123 battery cylinder housing + knurled brass-accent cap
  const batCyl = cyl(0.0145, 0.0145, 0.048, 12, hoodMat, 0, -0.022, -0.042, 0);
  batCyl.rotation.z = Math.PI / 2;
  const batCap = cyl(0.0155, 0.0155, 0.009, 10, steelBarrelMat, 0.026, -0.022, -0.042, 0);
  batCap.rotation.z = Math.PI / 2;
  g.add(batCyl, batCap);

  // Protective outer aluminum EXPS3 roll-cage hood (wide clear window so sight picture stays unobstructed)
  g.add(box(0.0055, 0.056, 0.044, hoodMat, -0.044, -0.001, 0));
  g.add(box(0.0055, 0.056, 0.044, hoodMat, 0.044, -0.001, 0));
  g.add(box(0.094, 0.0055, 0.044, hoodMat, 0, 0.027, 0));
  // Inner recessed optic frame bezel + chamfered shoulder gussets
  g.add(box(0.0035, 0.048, 0.034, steelBarrelMat, -0.039, -0.001, 0));
  g.add(box(0.0035, 0.048, 0.034, steelBarrelMat, 0.039, -0.001, 0));
  g.add(box(0.082, 0.0035, 0.034, steelBarrelMat, 0, 0.0225, 0));
  // Side brightness adjustment rubber buttons & brass windage/elevation dial screws
  g.add(box(0.005, 0.009, 0.01, rubberPadMat, -0.047, -0.016, 0.01));
  g.add(box(0.005, 0.009, 0.01, rubberPadMat, -0.047, -0.016, -0.006));
  const windScrew = cyl(0.0045, 0.0045, 0.006, 8, brassMat, 0.047, -0.014, 0.004, 0);
  windScrew.rotation.z = Math.PI / 2;
  const elevScrew = cyl(0.0045, 0.0045, 0.006, 8, brassMat, 0.047, -0.014, -0.01, 0);
  elevScrew.rotation.z = Math.PI / 2;
  g.add(windScrew, elevScrew);

  // Subtle anti-reflective coated viewing lens
  const glass = new THREE.Mesh(geoPlane(0.075, 0.046), glassMat);
  glass.position.set(0, 0, 0.002);
  g.add(glass);

  const retMat = getSharedMat(`sight:ret:${retColor}`, () =>
    new THREE.MeshBasicMaterial({ color: retColor, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  const dotMat = getSharedMat(`sight:dot:${dotColor}`, () =>
    new THREE.MeshBasicMaterial({ color: dotColor, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );

  if (style === 'rail') {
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

  const scopeTubeMat = getSharedMat('scope:tube:v2', () =>
    new THREE.MeshStandardMaterial({
      bumpMap: steelBumpTex,
      bumpScale: 0.0018,
      color: 0x161a1f,
      metalness: 0.82,
      roughness: 0.36,
      side: THREE.DoubleSide,
      envMapIntensity: 0.55,
    })
  );
  const scopeRingMat = getSharedMat('scope:ring:v2', () =>
    new THREE.MeshStandardMaterial({
      bumpMap: knurlBumpTex,
      bumpScale: 0.0028,
      color: 0x262d34,
      metalness: 0.82,
      roughness: 0.34,
      side: THREE.DoubleSide,
      envMapIntensity: 0.58,
    })
  );

  // Wide hollow 34mm main scope tube (open-ended so ADS camera looks straight down the optic)
  const mainTube = new THREE.Mesh(
    cacheGeo('scope:main:v2', () => new THREE.CylinderGeometry(0.036, 0.036, 0.25, 24, 1, true)),
    scopeTubeMat
  );
  mainTube.rotation.x = Math.PI / 2;
  g.add(mainTube);

  // Flared front objective bell + threaded tactical sunshade extension + machined trim ring
  const objBell = new THREE.Mesh(
    cacheGeo('scope:bell:v2', () => new THREE.CylinderGeometry(0.046, 0.036, 0.095, 24, 1, true)),
    scopeTubeMat
  );
  objBell.rotation.x = Math.PI / 2;
  objBell.position.z = -0.172;
  const sunshade = new THREE.Mesh(
    cacheGeo('scope:shade', () => new THREE.CylinderGeometry(0.046, 0.046, 0.062, 24, 1, true)),
    scopeRingMat
  );
  sunshade.rotation.x = Math.PI / 2;
  sunshade.position.z = -0.25;
  const bellTrim = new THREE.Mesh(geoTorus(0.0465, 0.0022, 6, 20), steelBarrelMat);
  bellTrim.position.z = -0.28;
  g.add(objBell, sunshade, bellTrim);

  // Rear fast-focus eyepiece housing + knurled magnification power ring + throw lever
  const eyeRing = new THREE.Mesh(
    cacheGeo('scope:eye:v2', () => new THREE.CylinderGeometry(0.041, 0.036, 0.056, 24, 1, true)),
    scopeTubeMat
  );
  eyeRing.rotation.x = Math.PI / 2;
  eyeRing.position.z = 0.148;
  const magRing = new THREE.Mesh(geoTorus(0.038, 0.0042, 8, 20), scopeRingMat);
  magRing.position.z = 0.112;
  const throwLever = cyl(0.0038, 0.0032, 0.028, 8, steelBarrelMat, -0.042, 0.022, 0.112, 0);
  throwLever.rotation.z = 1.05;
  const eyeTrim = new THREE.Mesh(geoTorus(0.0415, 0.0022, 6, 20), rubberPadMat);
  eyeTrim.position.z = 0.174;
  g.add(eyeRing, magRing, throwLever, eyeTrim);

  // Heavy one-piece cantilever mount rail + dual bolted scope rings with hex cap screws
  g.add(box(0.028, 0.012, 0.16, darkMetalMat, 0, -0.056, 0));
  for (const rz of [-0.062, 0.058]) {
    g.add(box(0.028, 0.028, 0.028, darkMetalMat, 0, -0.044, rz));
    const clampRing = new THREE.Mesh(geoTorus(0.0385, 0.0045, 8, 20), darkMetalMat);
    clampRing.position.z = rz;
    g.add(clampRing);
    // Side ring-cap split flanges & silver Torx bolts
    g.add(box(0.088, 0.01, 0.024, darkMetalMat, 0, 0, rz));
    g.add(cyl(0.0026, 0.0026, 0.014, 6, gunOilChromeMat, -0.042, 0.002, rz - 0.006, 0));
    g.add(cyl(0.0026, 0.0026, 0.014, 6, gunOilChromeMat, -0.042, 0.002, rz + 0.006, 0));
    g.add(cyl(0.0026, 0.0026, 0.014, 6, gunOilChromeMat, 0.042, 0.002, rz - 0.006, 0));
    g.add(cyl(0.0026, 0.0026, 0.014, 6, gunOilChromeMat, 0.042, 0.002, rz + 0.006, 0));
  }

  // Tall knurled tactical elevation, windage & side-focus parallax turrets with silver index collars
  g.add(cyl(0.011, 0.011, 0.022, 12, scopeRingMat, 0, 0.047, 0, 0));
  g.add(cyl(0.0118, 0.0118, 0.004, 12, gunOilChromeMat, 0, 0.039, 0, 0));
  const windTurret = cyl(0.01, 0.01, 0.02, 12, scopeRingMat, 0.046, 0, 0, 0);
  windTurret.rotation.z = Math.PI / 2;
  const windCollar = cyl(0.0108, 0.0108, 0.004, 12, gunOilChromeMat, 0.039, 0, 0, 0);
  windCollar.rotation.z = Math.PI / 2;
  const parallaxTurret = cyl(0.011, 0.011, 0.022, 12, scopeRingMat, -0.046, 0, 0, 0);
  parallaxTurret.rotation.z = Math.PI / 2;
  g.add(windTurret, windCollar, parallaxTurret);

  // Subtle smoked optical glass lens inside tube
  const lens = new THREE.Mesh(
    cacheGeo('scope:lens', () => new THREE.CircleGeometry(0.0355, 24)),
    getSharedMat('scope:lensMat', () =>
      new THREE.MeshBasicMaterial({ color: 0x8ea0a4, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false })
    )
  );
  lens.position.z = -0.045;
  g.add(lens);

  // Illuminated crimson & bone-ivory FFP Mil-Dot Crosshair Reticle inside hollow scope
  const wireMat = getSharedMat('scope:wire', () =>
    new THREE.MeshBasicMaterial({ color: 0x07090b, side: THREE.DoubleSide, depthWrite: false })
  );
  const glowMat = getSharedMat('scope:glow', () =>
    new THREE.MeshBasicMaterial({ color: 0xb53434, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  const pipMat = getSharedMat('scope:pip', () =>
    new THREE.MeshBasicMaterial({ color: 0xdfd9c3, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  const retZ = -0.04;

  const hLeft = new THREE.Mesh(geoPlane(0.022, 0.0011), wireMat);
  hLeft.position.set(-0.024, 0, retZ);
  const hRight = new THREE.Mesh(geoPlane(0.022, 0.0011), wireMat);
  hRight.position.set(0.024, 0, retZ);
  const vTop = new THREE.Mesh(geoPlane(0.0011, 0.022), wireMat);
  vTop.position.set(0, 0.024, retZ);
  const vBot = new THREE.Mesh(geoPlane(0.0011, 0.022), wireMat);
  vBot.position.set(0, -0.024, retZ);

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
    new THREE.MeshBasicMaterial({ color: 0xb53434, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  const chalkPipMat = getSharedMat('rpg:pip', () =>
    new THREE.MeshBasicMaterial({ color: 0xdfd9c3, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );

  // Rear iron aperture sight on hinged stanchion + locking pin
  g.add(box(0.024, 0.014, 0.024, steelBarrelMat, 0, y - 0.056, -0.06));
  g.add(box(0.0055, 0.048, 0.012, frameMat, -0.015, y - 0.032, -0.06));
  g.add(box(0.0055, 0.048, 0.012, frameMat, 0.015, y - 0.032, -0.06));
  const rearRing = new THREE.Mesh(geoTorus(0.0155, 0.0024, 6, 12), frameMat);
  rearRing.position.set(0, y, -0.06);
  g.add(rearRing);

  // Side-mounted Soviet PGO-7V optical scope dovetail rail & compact offset optic body on left
  g.add(box(0.024, 0.024, 0.072, darkMetalMat, -0.056, 0.026, -0.12));
  g.add(cyl(0.016, 0.018, 0.13, 12, bluedBarrelMat, -0.066, 0.058, -0.14));
  g.add(cyl(0.02, 0.016, 0.036, 12, rubberPadMat, -0.066, 0.058, -0.064));
  g.add(cyl(0.014, 0.014, 0.005, 10, opticCoatedGlassMat, -0.066, 0.058, -0.206));

  // Front flip-up graduated rangefinder ladder sight clearing the rocket warhead
  g.add(box(0.028, 0.014, 0.022, steelBarrelMat, 0, y - 0.06, -0.34));
  g.add(box(0.005, 0.076, 0.01, frameMat, -0.023, y - 0.024, -0.34));
  g.add(box(0.005, 0.076, 0.01, frameMat, 0.023, y - 0.024, -0.34));
  g.add(box(0.051, 0.0045, 0.01, frameMat, 0, y + 0.014, -0.34));
  // Range drop stadia bars (100m / 200m / 300m) + aimpoint pip at exact (0, y, -0.34)
  g.add(box(0.04, 0.0018, 0.004, crimsonRetMat, 0, y, -0.34));
  g.add(box(0.028, 0.0015, 0.004, crimsonRetMat, 0, y - 0.012, -0.34));
  g.add(box(0.018, 0.0015, 0.004, crimsonRetMat, 0, y - 0.024, -0.34));
  g.add(box(0.002, 0.028, 0.004, crimsonRetMat, 0, y - 0.011, -0.34));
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

  const primaryMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    metalness: metalnessByCamo[camoId],
    roughness: roughnessByCamo[camoId],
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
      primaryMat.emissiveIntensity = baseEm + Math.sin(elapsed * 2.4) * 0.28 + pulse * 0.9;
      accentMat.emissiveIntensity = 0.85 + Math.sin(elapsed * 2.8) * 0.3 + pulse * 0.8;
    } else if (camoId === 'prismatic_gold') {
      const ox = (elapsed * 0.055) % 1;
      const oy = (Math.sin(elapsed * 0.85) * 0.045 + 10) % 1;
      map.offset.set(ox, oy);
      if (emMap) emMap.offset.set(ox, oy);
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
  const isMeme = isMemeWeaponId(weaponId);
  const themeProfile = WEAPON_THEME_PROFILES[weaponId];
  const wireHex =
    camoId === 'default'
      ? themeProfile.wireHex
      : new THREE.Color(CAMOS[camoId].accentHex).getHex();
  // Realistic survival-horror firearms use weathered steel accents (no glowing neon strips); meme weapons stay vibrant!
  const accentGlowMat =
    camoId === 'default' ? (isMeme ? crimsonGlowMat : steelBarrelMat) : camo.glowStrip;
  let muzzleZ = -0.7;
  let adsOffset = new THREE.Vector3(0, -0.09, -0.25);
  let warheadMesh: THREE.Group | undefined;
  let railParts: WeaponViewRig['railParts'];
  let holoSight: THREE.Group | undefined;

  switch (weaponId) {
    case 'p17': {
      // Tactical 9mm Service Pistol (CNC-beveled slide with lightening window, fluted match barrel, serrations, extractor, SureFire X300U light, flared magwell, 3-dot tritium sights)
      // Main sculpted steel slide + chamfered upper bevel + top lightening cut revealing match barrel
      g.add(box(0.043, 0.036, 0.25, camo.primary, 0, 0.008, -0.052));
      g.add(box(0.035, 0.011, 0.246, camo.primary, 0, 0.031, -0.052));
      g.add(box(0.045, 0.004, 0.24, steelBarrelMat, 0, 0.024, -0.052));
      // Top lightening port window exposing brushed steel match barrel
      g.add(box(0.022, 0.006, 0.064, boreBlackMat, 0, 0.0345, -0.118));
      g.add(cyl(0.0108, 0.0108, 0.072, 12, gunOilChromeMat, 0, 0.022, -0.118));
      // 7 angled rear cocking serrations & 5 forward press-check serrations
      for (let s = 0; s < 7; s++) {
        const rearSer = box(0.0455, 0.028, 0.0034, darkMetalMat, 0, 0.009, 0.016 + s * 0.0076);
        rearSer.rotation.x = 0.14;
        g.add(rearSer);
      }
      for (let s = 0; s < 5; s++) {
        const fwdSer = box(0.0455, 0.024, 0.0034, darkMetalMat, 0, 0.009, -0.148 + s * 0.0078);
        fwdSer.rotation.x = 0.14;
        g.add(fwdSer);
      }
      // Recessed ejection port, polished chamber hood, brass chamber glint & external extractor claw
      g.add(box(0.0445, 0.019, 0.052, gunOilChromeMat, 0.002, 0.021, -0.024));
      g.add(box(0.004, 0.012, 0.014, brassMat, 0.023, 0.019, -0.034));
      g.add(box(0.005, 0.0055, 0.032, darkMetalMat, 0.0235, 0.015, 0.004));
      // Rear slide backplate with striker indicator recess
      g.add(box(0.034, 0.032, 0.005, darkMetalMat, 0, 0.011, 0.073));
      g.add(cyl(0.004, 0.004, 0.006, 8, steelBarrelMat, 0, 0.012, 0.074));

      // Contoured polymer lower frame + Picatinny dust-cover rail + beaver-tail tang + steel controls & pins
      g.add(box(0.041, 0.026, 0.24, camoId === 'default' ? gripMat : camo.secondary, 0, -0.026, -0.048));
      g.add(box(0.036, 0.013, 0.036, gripMat, 0, -0.017, 0.084));
      // Extended slide stop lever (left), stainless takedown lever & steel frame pins
      g.add(box(0.006, 0.009, 0.036, steelBarrelMat, -0.022, -0.014, 0.012));
      g.add(box(0.047, 0.008, 0.014, gunOilChromeMat, 0, -0.021, -0.052));
      for (const pz of [-0.018, 0.042]) {
        const pin = cyl(0.0028, 0.0028, 0.044, 8, gunOilChromeMat, 0, -0.022, pz, 0);
        pin.rotation.z = Math.PI / 2;
        g.add(pin);
      }

      // Threaded protruding match barrel + knurled thread protector + pitch-black recessed 9mm bore
      g.add(cyl(0.0108, 0.0108, 0.064, 14, bluedBarrelMat, 0, 0.009, -0.19));
      g.add(cyl(0.0132, 0.0132, 0.018, 12, gripMat, 0, 0.009, -0.208));
      addBoreMuzzle(g, 0, 0.009, -0.218, 0.0112, 0.0074, steelBarrelMat);
      // Recoil spring guide rod plug below barrel
      g.add(cyl(0.0065, 0.0065, 0.014, 10, gunOilChromeMat, 0, -0.013, -0.175));

      // SureFire X300U under-barrel weapon light: clamp body, knurled bezel, coated glass lens & dual toggle paddles
      g.add(box(0.035, 0.016, 0.074, darkMetalMat, 0, -0.04, -0.118));
      g.add(cyl(0.0142, 0.0142, 0.094, 14, darkMetalMat, 0, -0.05, -0.132));
      g.add(cyl(0.0158, 0.0148, 0.016, 14, bluedBarrelMat, 0, -0.05, -0.178));
      g.add(cyl(0.0124, 0.0124, 0.005, 12, opticCoatedGlassMat, 0, -0.05, -0.185));
      g.add(cyl(0.0085, 0.0085, 0.004, 10, chalkGlowMat, 0, -0.05, -0.183));
      // Ambidextrous light toggle paddles curving near trigger guard
      g.add(box(0.005, 0.012, 0.022, rubberPadMat, -0.017, -0.047, -0.074));
      g.add(box(0.005, 0.012, 0.022, rubberPadMat, 0.017, -0.047, -0.074));

      // Suppressor-height dovetail 3-dot tritium combat iron sights
      g.add(box(0.0048, 0.014, 0.013, darkMetalMat, 0, 0.044, -0.162));
      g.add(box(0.01, 0.014, 0.015, darkMetalMat, -0.0115, 0.044, 0.062));
      g.add(box(0.01, 0.014, 0.015, darkMetalMat, 0.0115, 0.044, 0.062));
      const dotF = new THREE.Mesh(cacheGeo('circ:0.0024:8', () => new THREE.CircleGeometry(0.0024, 8)), tritiumGreenMat);
      dotF.position.set(0, 0.046, -0.155);
      const dotRL = new THREE.Mesh(cacheGeo('circ:0.0020:8', () => new THREE.CircleGeometry(0.002, 8)), chalkGlowMat);
      dotRL.position.set(-0.0115, 0.046, 0.07);
      const dotRR = new THREE.Mesh(cacheGeo('circ:0.0020:8', () => new THREE.CircleGeometry(0.002, 8)), chalkGlowMat);
      dotRR.position.set(0.0115, 0.046, 0.07);

      // Flared competition magwell + extended +2 baseplate magazine
      g.add(dotF, dotRL, dotRR);
      const magWell = box(0.048, 0.016, 0.068, steelBarrelMat, 0, -0.162, 0.066);
      magWell.rotation.x = 0.29;
      const extPad = box(0.044, 0.022, 0.064, darkMetalMat, 0, -0.18, 0.072);
      extPad.rotation.x = 0.29;
      g.add(magWell, extPad, buildTriggerAndGrip(-0.1, 0.048));
      adsOffset.set(0, -0.046, -0.25);
      muzzleZ = -0.225;
      break;
    }
    case 'deagle': {
      // .50 AE Heavy Magnum Pistol — Desert Eagle Mark XIX (Triangular-profile barrel shroud, integral 4-port brake, rotating chrome bolt lugs, spur hammer, wing safety, wrap-around Hogue grips)
      // Sculpted brushed-stainless lower slide & iconic triangular tapered monolithic barrel shroud
      g.add(box(0.056, 0.054, 0.305, camo.silver, 0, 0.002, -0.065));
      g.add(box(0.044, 0.018, 0.302, camo.silver, 0, 0.034, -0.066));
      g.add(box(0.032, 0.012, 0.298, steelBarrelMat, 0, 0.046, -0.066));
      // Angled side barrel flats & longitudinal gas-block seam
      g.add(box(0.0585, 0.006, 0.22, darkMetalMat, 0, -0.012, -0.105));
      // Deep slanted rear slide serrations
      for (let s = 0; s < 6; s++) {
        const ser = box(0.0585, 0.038, 0.0042, darkMetalMat, 0, 0.004, 0.024 + s * 0.0095);
        ser.rotation.x = 0.18;
        g.add(ser);
      }
      // Integral twin-row 4-port top-angled muzzle compensator vents
      for (let p = 0; p < 4; p++) {
        g.add(box(0.046, 0.011, 0.011, boreBlackMat, 0, 0.038, -0.2 + p * 0.021));
        g.add(box(0.0585, 0.012, 0.01, darkMetalMat, 0, 0.022, -0.2 + p * 0.021));
      }
      // Open recessed breech cut exposing polished rotating chrome bolt head & extractor
      g.add(box(0.0575, 0.03, 0.076, darkMetalMat, 0.002, 0.018, -0.014));
      g.add(cyl(0.014, 0.014, 0.058, 12, gunOilChromeMat, 0.006, 0.018, -0.014));
      g.add(box(0.006, 0.007, 0.028, steelBarrelMat, 0.029, 0.018, 0.012));
      // Ambidextrous winged slide safety levers + red fire-dot indicator
      g.add(box(0.068, 0.011, 0.028, darkMetalMat, 0, 0.024, 0.064));
      g.add(box(0.004, 0.005, 0.005, laserRedMat, -0.03, 0.031, 0.056));
      // Sculpted skeletonized spur hammer & firing pin stop
      const hammer = box(0.013, 0.034, 0.022, steelBarrelMat, 0, 0.028, 0.096);
      hammer.rotation.x = -0.48;
      const hammerSpur = box(0.016, 0.008, 0.018, darkMetalMat, 0, 0.044, 0.106);
      g.add(hammer, hammerSpur);

      // Heavy forged steel lower frame + under-barrel gas piston cylinder & locking lug
      g.add(box(0.05, 0.032, 0.286, camo.secondary, 0, -0.041, -0.058));
      g.add(cyl(0.0095, 0.0095, 0.16, 10, bluedBarrelMat, 0, -0.025, -0.142));
      g.add(cyl(0.011, 0.011, 0.012, 10, steelBarrelMat, 0, -0.025, -0.222));
      // Massive .50 AE muzzle crown & deep pitch-black bore
      addBoreMuzzle(g, 0, 0.011, -0.222, 0.018, 0.0125, bluedBarrelMat);
      // Heavy extended .50 AE magazine floorplate & wrap-around rubber grip medallion bolts
      const magFloor = box(0.048, 0.022, 0.072, darkMetalMat, 0, -0.188, 0.079);
      magFloor.rotation.x = 0.29;
      g.add(magFloor);
      for (const side of [-1, 1]) {
        const bolt = cyl(0.0042, 0.0042, 0.006, 8, brassMat, side * 0.023, -0.105, 0.056, 0);
        bolt.rotation.z = Math.PI / 2;
        g.add(bolt);
      }
      g.add(buildPicatinnyRail(0.19, 0.054, -0.1), buildTriggerAndGrip(-0.11, 0.055));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.098, -0.06, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.098, -0.24);
      muzzleZ = -0.245;
      break;
    }
    case 'carbine': {
      // MK18 Mod 1 / M4A1 Special Forces Tactical Carbine (Forged AR-15 receiver, open dust cover & BCG, brass deflector, forward assist, octagonal M-LOK rail, PEQ-15, Scout light, birdcage hider, windowed PMAG, SOPMOD crane stock)
      // Forged upper & lower receiver with beveled magwell flare & fenced controls
      g.add(box(0.064, 0.066, 0.31, camo.primary, 0, 0.008, -0.002));
      g.add(box(0.056, 0.012, 0.305, camo.primary, 0, 0.041, -0.002));
      g.add(box(0.06, 0.058, 0.255, camo.secondary, 0, -0.048, 0.012));
      // Flared magazine well collar & receiver takedown/pivot cross-pins
      g.add(box(0.066, 0.044, 0.092, camo.secondary, 0, -0.064, -0.088));
      for (const pz of [-0.118, 0.112]) {
        const pin = cyl(0.0045, 0.0045, 0.068, 8, gunOilChromeMat, 0, -0.024, pz, 0);
        pin.rotation.z = Math.PI / 2;
        g.add(pin);
      }
      // Left-side ping-pong bolt catch paddle
      g.add(box(0.006, 0.026, 0.016, steelBarrelMat, -0.033, -0.032, -0.062));

      // Open ejection port revealing machined bolt carrier group (BCG), flipped-down dust cover, triangular brass deflector & forward assist
      g.add(box(0.008, 0.022, 0.078, boreBlackMat, 0.03, 0.013, -0.028));
      g.add(box(0.006, 0.018, 0.072, gunOilChromeMat, 0.0315, 0.013, -0.028));
      // Flapped-open ejection port dust cover hanging below port
      const dustCover = box(0.004, 0.02, 0.078, darkMetalMat, 0.035, -0.006, -0.028);
      dustCover.rotation.z = 0.25;
      // Sculpted brass deflector hump & angled forward assist plunger
      g.add(dustCover, box(0.016, 0.02, 0.02, camo.primary, 0.036, 0.012, 0.022));
      const fwdAssist = cyl(0.0075, 0.0085, 0.034, 10, darkMetalMat, 0.038, 0.004, 0.062);
      fwdAssist.rotation.y = 0.42;
      const fwdCap = cyl(0.0095, 0.0095, 0.006, 10, steelBarrelMat, 0.045, 0.004, 0.076);
      fwdCap.rotation.y = 0.42;
      g.add(fwdAssist, fwdCap);

      // Ambidextrous T-handle charging handle latch
      g.add(box(0.052, 0.011, 0.024, darkMetalMat, 0, 0.036, 0.156));
      g.add(box(0.018, 0.009, 0.01, steelBarrelMat, -0.024, 0.036, 0.166));

      // Octagonal free-float M-LOK handguard with recessed oblong cooling slots & rail panels
      g.add(cyl(0.0365, 0.0365, 0.355, 8, camo.primary, 0, 0.002, -0.33));
      g.add(cyl(0.039, 0.039, 0.026, 8, darkMetalMat, 0, 0.002, -0.162));
      for (let v = 0; v < 6; v++) {
        const vz = -0.2 - v * 0.054;
        g.add(box(0.075, 0.012, 0.032, boreBlackMat, 0, 0.002, vz));
        g.add(box(0.056, 0.009, 0.026, boreBlackMat, 0, 0.024, vz));
      }
      // Top-mounted AN/PEQ-15 IR/laser aimer box with dual lens emitters & pressure pad
      g.add(box(0.044, 0.024, 0.092, camoId === 'default' ? tanPolymerMat : camo.secondary, 0.01, 0.053, -0.42));
      g.add(cyl(0.0065, 0.0065, 0.014, 10, laserRedMat, 0.02, 0.054, -0.468));
      g.add(cyl(0.0075, 0.0075, 0.014, 10, opticCoatedGlassMat, -0.002, 0.054, -0.468));
      g.add(box(0.024, 0.007, 0.058, rubberPadMat, 0, 0.049, -0.32));
      // Right-side SureFire Scout tactical weapon light
      addTacticalWeaponLight(g, 0.044, -0.002, -0.42, 1);

      // Heavy 10.5" blued steel match barrel, low-profile gas block, stainless gas tube & 3-prong Warcomp flash hider
      g.add(cyl(0.0125, 0.0135, 0.34, 14, bluedBarrelMat, 0, 0.002, -0.55));
      g.add(box(0.024, 0.036, 0.036, darkMetalMat, 0, 0.006, -0.52));
      g.add(cyl(0.0038, 0.0038, 0.36, 8, gunOilChromeMat, 0, 0.022, -0.35));
      // Slotted birdcage / 3-prong compensator flash hider + recessed pitch-black bore
      g.add(cyl(0.0165, 0.0145, 0.062, 12, darkMetalMat, 0, 0.002, -0.71));
      for (let p = 0; p < 3; p++) {
        const slot = box(0.035, 0.006, 0.03, boreBlackMat, 0, 0.002, -0.715);
        slot.rotation.z = (p * Math.PI) / 3;
        g.add(slot);
      }
      addBoreMuzzle(g, 0, 0.002, -0.74, 0.0155, 0.0082, steelBarrelMat);

      // Castle nut, buffer tube, SOPMOD crane stock with dual cheek battery tubes, QD mount & ribbed rubber buttpad
      g.add(cyl(0.022, 0.022, 0.018, 12, steelBarrelMat, 0, 0, 0.165));
      g.add(cyl(0.018, 0.018, 0.22, 12, camo.secondary, 0, 0, 0.25));
      g.add(box(0.05, 0.118, 0.185, camoId === 'default' ? gripMat : camo.primary, 0, -0.024, 0.29));
      g.add(cyl(0.0155, 0.0155, 0.17, 10, gripMat, -0.026, -0.005, 0.285));
      g.add(cyl(0.0155, 0.0155, 0.17, 10, gripMat, 0.026, -0.005, 0.285));
      g.add(box(0.056, 0.126, 0.024, rubberPadMat, 0, -0.024, 0.388));
      addSlingMount(g, -0.028, -0.042, 0.31);

      // Curved ribbed Magpul PMAG with brass & copper-tipped 5.56 witness window & ranger baseplate
      const mag = box(0.042, 0.205, 0.068, camoId === 'default' ? gripMat : camo.secondary, 0, -0.152, -0.09);
      mag.rotation.x = -0.22;
      for (let r = 0; r < 4; r++) {
        mag.add(box(0.045, 0.006, 0.071, darkMetalMat, 0, -0.065 + r * 0.038, 0));
      }
      mag.add(box(0.045, 0.072, 0.018, brassMat, 0, -0.005, 0.008));
      mag.add(box(0.046, 0.072, 0.006, copperJacketMat, 0, -0.005, -0.003));
      mag.add(box(0.047, 0.018, 0.074, rubberPadMat, 0, -0.105, 0));
      // Angled tactical foregrip (AFG) with finger shelf
      const afg = box(0.034, 0.046, 0.118, gripMat, 0, -0.044, -0.34);
      afg.rotation.x = 0.24;
      g.add(mag, afg);

      g.add(buildPicatinnyRail(0.6, 0.043, -0.15), buildTriggerAndGrip(-0.11, 0.08));
      addBackupIronSights(g, 0.044, 0.135, -0.49);
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.088, -0.04, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.088, -0.24);
      muzzleZ = -0.745;
      break;
    }
    case 'smg': {
      // HK MP5SD / Tactical Suppressed SMG (Tubular stamped steel upper, forward HK slap-handle, curved 30-rd steel mag, integral baffled suppressor, Scout light, folding skeleton stock)
      // Stamped tubular upper receiver + lower rectangular steel channel
      g.add(cyl(0.025, 0.025, 0.37, 14, camo.primary, 0, 0.02, -0.06));
      g.add(box(0.056, 0.054, 0.37, camo.primary, 0, -0.005, -0.06));
      // Iconic MP5 forward tubular cocking handle housing + left-side HK slap knob locked in notch
      g.add(cyl(0.0145, 0.0145, 0.175, 12, bluedBarrelMat, 0, 0.032, -0.295));
      g.add(box(0.008, 0.008, 0.095, boreBlackMat, -0.015, 0.034, -0.29));
      const slapKnob = cyl(0.0075, 0.0065, 0.044, 10, darkMetalMat, -0.034, 0.042, -0.32, 0);
      slapKnob.rotation.z = 1.15;
      g.add(slapKnob);

      // Right-side recessed ejection port with roller-delayed chrome bolt & brass deflector lip
      g.add(box(0.006, 0.022, 0.06, boreBlackMat, 0.027, 0.008, -0.075));
      g.add(box(0.005, 0.018, 0.052, gunOilChromeMat, 0.0285, 0.008, -0.075));
      // Stamped HK lower trigger pack housing with red/white pictograms + paddle mag release
      g.add(box(0.052, 0.048, 0.175, gripMat, 0, -0.052, 0.01));
      g.add(box(0.012, 0.022, 0.016, steelBarrelMat, 0, -0.072, -0.105));

      // Flared angled magwell + gracefully curved 2-segment 30-round blued steel MP5 magazine
      const housing = box(0.054, 0.115, 0.088, camo.secondary, 0, -0.074, -0.155);
      housing.rotation.x = 0.1;
      const magTop = box(0.032, 0.135, 0.046, camoId === 'default' ? bluedBarrelMat : camo.accent, 0, -0.155, -0.168);
      magTop.rotation.x = 0.14;
      const magBot = box(0.032, 0.145, 0.046, camoId === 'default' ? bluedBarrelMat : camo.accent, 0, -0.268, -0.205);
      magBot.rotation.x = 0.34;
      magBot.add(box(0.038, 0.015, 0.052, rubberPadMat, 0, -0.076, 0));
      g.add(housing, magTop, magBot);

      // Ribbed rubberized MP5SD cylindrical handguard shroud with vent grooves
      g.add(cyl(0.0285, 0.0285, 0.165, 14, gripMat, 0, -0.002, -0.305));
      for (let r = 0; r < 5; r++) {
        const rib = new THREE.Mesh(geoTorus(0.0295, 0.0026, 6, 14), rubberPadMat);
        rib.position.set(0, -0.002, -0.24 - r * 0.032);
        g.add(rib);
      }

      // Heavy integral fluted tactical suppressor with heat-dissipation rings, collar & recessed pitch-black bore
      g.add(cyl(0.023, 0.023, 0.21, 16, darkMetalMat, 0, 0.002, -0.455));
      for (let b = 0; b < 5; b++) {
        g.add(cyl(0.0248, 0.0248, 0.009, 14, steelBarrelMat, 0, 0.002, -0.375 - b * 0.04));
      }
      addBoreMuzzle(g, 0, 0.002, -0.562, 0.0225, 0.01, steelBarrelMat);

      // Side compact tactical weapon light + stubby vertical foregrip
      addTacticalWeaponLight(g, 0.036, -0.006, -0.32, 1);
      g.add(cyl(0.0155, 0.0175, 0.105, 12, gripMat, 0, -0.082, -0.295, 0));
      g.add(cyl(0.018, 0.018, 0.012, 12, darkMetalMat, 0, -0.132, -0.295, 0));

      // Dual-rail folding skeleton stock + steel receiver endcap + ribbed rubber buttpad + sling mount
      g.add(box(0.056, 0.068, 0.026, darkMetalMat, 0, -0.005, 0.132));
      g.add(box(0.012, 0.015, 0.23, steelBarrelMat, -0.02, 0.018, 0.245));
      g.add(box(0.012, 0.015, 0.23, steelBarrelMat, 0.02, -0.026, 0.245));
      g.add(box(0.046, 0.114, 0.028, rubberPadMat, 0, -0.02, 0.362));
      addSlingMount(g, -0.03, 0.004, 0.145);

      g.add(buildPicatinnyRail(0.35, 0.045, -0.06), buildTriggerAndGrip(-0.1, 0.05));
      addBackupIronSights(g, 0.046, 0.1, -0.22);
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.09, -0.05, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.09, -0.24);
      muzzleZ = -0.565;
      break;
    }
    case 'shotgun': {
      // 12-Gauge Combat Trench Pump Shotgun — Remington 870 / Mossberg 590A1 (Contoured steel receiver, chrome bolt & lifter, perforated heat shield, toothed breacher choke, oiled walnut corncob pump & stock, 6 side-saddle 12ga shells)
      // Contoured rounded-top steel receiver + takedown pins
      g.add(box(0.06, 0.086, 0.32, camo.primary, 0, -0.014, 0));
      g.add(cyl(0.0295, 0.0295, 0.318, 12, camo.primary, 0, 0.02, 0));
      for (const pz of [-0.04, 0.06]) {
        const pin = cyl(0.0038, 0.0038, 0.064, 8, gunOilChromeMat, 0, -0.034, pz, 0);
        pin.rotation.z = Math.PI / 2;
        g.add(pin);
      }
      // Recessed ejection port with polished chrome bolt carrier, extractor claw & bottom shell lifter gate
      g.add(box(0.008, 0.032, 0.096, boreBlackMat, 0.028, 0.002, -0.02));
      g.add(box(0.006, 0.028, 0.09, gunOilChromeMat, 0.0305, 0.002, -0.02));
      g.add(box(0.009, 0.01, 0.024, darkMetalMat, 0.033, -0.015, 0.012));
      g.add(box(0.034, 0.008, 0.115, gunOilChromeMat, 0, -0.058, -0.028));

      // Heavy 18.5" blued cylinder-bore barrel + perforated steel heat shield + toothed door-breacher choke + 12ga bore
      g.add(cyl(0.0185, 0.0195, 0.65, 16, bluedBarrelMat, 0, 0.016, -0.465));
      const heatShield = new THREE.Mesh(
        cacheGeo('sg:shield:v2', () => new THREE.CylinderGeometry(0.024, 0.024, 0.43, 14, 1, true, 0, Math.PI)),
        camo.secondary
      );
      heatShield.rotation.set(0, Math.PI / 2, Math.PI / 2);
      heatShield.position.set(0, 0.02, -0.365);
      g.add(heatShield);
      // Perforated cooling slots along steel heat shield + retention band
      for (let h = 0; h < 7; h++) {
        g.add(box(0.049, 0.007, 0.014, boreBlackMat, 0, 0.033, -0.19 - h * 0.056));
      }
      g.add(cyl(0.025, 0.025, 0.016, 12, darkMetalMat, 0, 0.018, -0.56));
      // Aggressive crenellated toothed door-breacher muzzle standoff choke + cavernous 12-gauge bore
      g.add(cyl(0.0235, 0.021, 0.06, 12, darkMetalMat, 0, 0.016, -0.79));
      for (let t = 0; t < 6; t++) {
        const ang = (t / 6) * Math.PI * 2;
        g.add(box(0.006, 0.006, 0.018, steelBarrelMat, Math.cos(ang) * 0.019, 0.016 + Math.sin(ang) * 0.019, -0.822));
      }
      addBoreMuzzle(g, 0, 0.016, -0.82, 0.021, 0.0145, steelBarrelMat);

      // Full-length tubular steel magazine + knurled end cap + twin-bolt barrel clamp + sling mount
      g.add(cyl(0.016, 0.016, 0.59, 14, darkMetalMat, 0, -0.024, -0.435));
      g.add(cyl(0.0185, 0.0175, 0.034, 12, gripMat, 0, -0.024, -0.73));
      g.add(box(0.04, 0.06, 0.028, darkMetalMat, 0, -0.004, -0.665));
      addSlingMount(g, 0, -0.042, -0.72);
      // Twin polished steel action slide bars connecting pump forend into receiver
      g.add(box(0.004, 0.01, 0.24, gunOilChromeMat, -0.024, -0.024, -0.22));
      g.add(box(0.004, 0.01, 0.24, gunOilChromeMat, 0.024, -0.024, -0.22));

      // Oiled dark-walnut ribbed "corncob" pump-action forend
      g.add(cyl(0.0305, 0.0305, 0.235, 16, camo.wood, 0, -0.026, -0.36));
      for (let r = 0; r < 7; r++) {
        const rib = new THREE.Mesh(geoTorus(0.031, 0.0028, 6, 14), darkMetalMat);
        rib.position.set(0, -0.026, -0.265 - r * 0.031);
        g.add(rib);
      }

      // Sculpted oiled dark-walnut Monte Carlo buttstock + curved grip wrist + ventilated rubber recoil pad + trigger guard
      const wrist = box(0.044, 0.072, 0.11, camo.wood, 0, -0.044, 0.175);
      wrist.rotation.x = -0.34;
      const stock = box(0.054, 0.118, 0.29, camo.wood, 0, -0.054, 0.305);
      stock.rotation.x = -0.1;
      const buttPad = box(0.056, 0.124, 0.026, rubberPadMat, 0, -0.07, 0.452);
      buttPad.rotation.x = -0.1;
      // Trigger guard & curved trigger shoe under shotgun receiver
      g.add(box(0.015, 0.007, 0.064, darkMetalMat, 0, -0.088, 0.072));
      g.add(box(0.015, 0.034, 0.008, darkMetalMat, 0, -0.072, 0.042));
      const sgTrig = box(0.007, 0.026, 0.009, steelBarrelMat, 0, -0.07, 0.078);
      sgTrig.rotation.x = -0.28;
      g.add(wrist, stock, buttPad, sgTrig);

      // 6 Side-Saddle 12-gauge Crimson & High-Brass Buckshot Shells on left receiver side (visible in 1st-person & inspect!)
      g.add(box(0.009, 0.056, 0.185, darkMetalMat, -0.033, -0.012, -0.028));
      for (let i = 0; i < 6; i++) {
        const sz = -0.102 + i * 0.029;
        g.add(cyl(0.0092, 0.0092, 0.044, 12, shellRedMat, -0.039, -0.003, sz, 0));
        g.add(cyl(0.0098, 0.0098, 0.016, 12, brassMat, -0.039, -0.03, sz, 0));
      }
      g.add(buildPicatinnyRail(0.24, 0.039, 0));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.084, -0.02, 'wide');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.084, -0.25);
      muzzleZ = -0.825;
      break;
    }
    case 'rifle': {
      // FN SCAR-H 7.62×51mm NATO Battle Rifle (Extruded monolithic upper, slotted charging track, gas regulator, multi-baffle brake, coupled 7.62 mags with exposed brass/copper rounds, folding boot stock)
      // Extruded monolithic upper receiver with chamfered upper deck & Torx screws
      g.add(box(0.068, 0.082, 0.5, camo.olive, 0, 0.006, -0.07));
      g.add(box(0.056, 0.014, 0.495, camo.olive, 0, 0.048, -0.07));
      // Polymer lower receiver + beveled 7.62 magwell
      g.add(box(0.062, 0.06, 0.28, camo.secondary, 0, -0.052, 0.005));
      g.add(box(0.068, 0.042, 0.105, camo.secondary, 0, -0.066, -0.105));
      // Extended monolithic handguard shroud with side Picatinny rail panels & recessed cooling slots
      g.add(box(0.064, 0.072, 0.33, camo.primary, 0, -0.001, -0.43));
      g.add(box(0.073, 0.015, 0.29, darkMetalMat, 0, -0.001, -0.43));
      for (let s = 0; s < 5; s++) {
        g.add(box(0.074, 0.012, 0.034, boreBlackMat, 0, 0.017, -0.29 - s * 0.056));
      }
      // Reciprocating left-side charging handle in slotted track + right ejection port & brass deflector
      g.add(box(0.006, 0.01, 0.15, boreBlackMat, -0.035, 0.022, -0.17));
      g.add(cyl(0.007, 0.006, 0.042, 10, steelBarrelMat, -0.052, 0.022, -0.19, 0));
      g.add(box(0.007, 0.024, 0.078, boreBlackMat, 0.034, 0.014, -0.06));
      g.add(box(0.006, 0.02, 0.07, gunOilChromeMat, 0.035, 0.014, -0.06));
      g.add(box(0.016, 0.022, 0.02, darkMetalMat, 0.039, 0.014, -0.008));

      // Heavy 16" blued 7.62 barrel, adjustable gas block + knurled gas regulator knob & PWS dual-baffle brake + bore
      g.add(cyl(0.015, 0.016, 0.36, 14, bluedBarrelMat, 0, -0.001, -0.66));
      g.add(box(0.028, 0.046, 0.048, darkMetalMat, 0, 0.014, -0.6));
      g.add(cyl(0.009, 0.009, 0.028, 10, steelBarrelMat, 0, 0.026, -0.63));
      // Twin-chamber tactical compensator muzzle brake with recessed gas ports
      g.add(box(0.034, 0.03, 0.074, darkMetalMat, 0, -0.001, -0.83));
      g.add(box(0.037, 0.016, 0.015, boreBlackMat, 0, -0.001, -0.812));
      g.add(box(0.037, 0.016, 0.015, boreBlackMat, 0, -0.001, -0.844));
      addBoreMuzzle(g, 0, -0.001, -0.868, 0.016, 0.01, steelBarrelMat);

      // Right-side weapon light + tactical vertical foregrip
      addTacticalWeaponLight(g, 0.045, 0.001, -0.46, 1);
      g.add(cyl(0.016, 0.0175, 0.115, 12, gripMat, 0, -0.092, -0.39, 0));

      // Coupled twin 20-round 7.62 NATO magazines with bolted coupler clamp & gleaming brass/copper-tipped spare round
      const mag1 = box(0.044, 0.195, 0.08, camo.tan, -0.012, -0.152, -0.11);
      mag1.rotation.x = -0.1;
      mag1.add(box(0.047, 0.014, 0.084, darkMetalMat, 0, -0.098, 0));
      const mag2 = box(0.044, 0.195, 0.08, camo.tan, 0.036, -0.168, -0.11);
      mag2.rotation.x = -0.1;
      mag2.add(box(0.047, 0.014, 0.084, darkMetalMat, 0, -0.098, 0));
      // Gleaming 7.62x51mm brass casing + copper-jacketed spire-point bullet at top of coupled spare mag
      mag2.add(cyl(0.0062, 0.0062, 0.048, 10, brassMat, 0, 0.096, 0.006));
      const bulletTip = new THREE.Mesh(cacheGeo('rifle:762tip', () => new THREE.ConeGeometry(0.0056, 0.022, 8)), copperJacketMat);
      bulletTip.rotation.x = -Math.PI / 2;
      bulletTip.position.set(0, 0.096, -0.026);
      mag2.add(bulletTip);
      g.add(mag1, mag2, box(0.102, 0.036, 0.088, darkMetalMat, 0.012, -0.16, -0.11));

      // Iconic SCAR folding boot stock with side hinge knuckle, elevated cheek riser & thick rubber buttpad
      g.add(cyl(0.014, 0.014, 0.068, 10, darkMetalMat, 0.034, -0.008, 0.165, 0));
      g.add(box(0.056, 0.072, 0.25, camo.olive, 0, -0.004, 0.29));
      const bootToe = box(0.054, 0.062, 0.13, camo.olive, 0, -0.054, 0.35);
      bootToe.rotation.x = 0.22;
      g.add(bootToe, box(0.062, 0.032, 0.16, rubberPadMat, 0, 0.034, 0.27));
      g.add(box(0.06, 0.128, 0.024, rubberPadMat, 0, -0.026, 0.422));
      addSlingMount(g, -0.032, -0.012, 0.22);

      g.add(buildPicatinnyRail(0.7, 0.054, -0.23), buildTriggerAndGrip(-0.11, 0.09));
      addBackupIronSights(g, 0.055, 0.11, -0.58);
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.098, -0.06, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.098, -0.23);
      muzzleZ = -0.87;
      break;
    }
    case 'autoshotgun': {
      // AA-12 / Vepr-12 Drum-Fed Automatic Combat Shotgun (Reinforced split chassis, reciprocating bolt & charging handle, 20-rd rotary drum with witness shells, vented shroud, spiky breacher brake)
      // Bulky reinforced composite & steel split chassis with side reinforcement ribs
      g.add(box(0.082, 0.12, 0.56, camo.primary, 0, -0.01, -0.08));
      g.add(box(0.088, 0.014, 0.54, darkMetalMat, 0, 0.024, -0.08));
      g.add(box(0.088, 0.012, 0.54, darkMetalMat, 0, -0.038, -0.08));
      // Top cooling louvers + recessed ejection port with chrome bolt & oversized knurled charging handle
      g.add(box(0.008, 0.028, 0.098, boreBlackMat, 0.04, 0.006, -0.08));
      g.add(box(0.006, 0.024, 0.09, gunOilChromeMat, 0.042, 0.006, -0.08));
      const chHandle = cyl(0.0085, 0.0085, 0.038, 10, gripMat, 0.056, 0.006, -0.055, 0);
      chHandle.rotation.z = Math.PI / 2;
      g.add(chHandle);

      // Massive 20-round rotary drum magazine with central winding hub, radial flutes & rear witness cutout showing crimson shells
      g.add(cyl(0.122, 0.122, 0.1, 20, camo.secondary, 0, -0.168, -0.14));
      g.add(cyl(0.114, 0.114, 0.105, 20, darkMetalMat, 0, -0.168, -0.14));
      g.add(cyl(0.042, 0.042, 0.116, 14, steelBarrelMat, 0, -0.168, -0.14));
      g.add(box(0.052, 0.014, 0.122, gunOilChromeMat, 0, -0.168, -0.14));
      for (let r = 0; r < 6; r++) {
        const spoke = box(0.23, 0.011, 0.108, darkMetalMat, 0, -0.168, -0.14);
        spoke.rotation.z = (r / 6) * Math.PI;
        g.add(spoke);
      }
      // Visible 12-gauge crimson & brass shells peeking through rear drum feed-window
      for (let k = -1; k <= 1; k++) {
        const ang = -0.35 + k * 0.28;
        g.add(cyl(0.01, 0.01, 0.024, 10, shellRedMat, Math.sin(ang) * 0.08, -0.168 + Math.cos(ang) * 0.08, -0.088));
        g.add(cyl(0.0105, 0.0105, 0.008, 10, brassMat, Math.sin(ang) * 0.08, -0.168 + Math.cos(ang) * 0.08, -0.082));
      }

      // Perforated rectangular barrel shroud + heavy 12ga barrel + spiky toothed breacher brake + bore
      g.add(box(0.072, 0.088, 0.3, camo.secondary, 0, -0.005, -0.45));
      for (let v = 0; v < 5; v++) {
        g.add(box(0.076, 0.018, 0.032, boreBlackMat, 0, 0.004, -0.335 - v * 0.054));
      }
      g.add(cyl(0.022, 0.023, 0.36, 14, bluedBarrelMat, 0, 0.005, -0.53));
      // Ported spiky breacher muzzle brake + dark 12ga bore
      g.add(cyl(0.03, 0.027, 0.068, 12, darkMetalMat, 0, 0.005, -0.695));
      for (let p = 0; p < 4; p++) {
        const ang = (p / 4) * Math.PI * 2 + Math.PI / 4;
        g.add(box(0.007, 0.007, 0.022, steelBarrelMat, Math.cos(ang) * 0.024, 0.005 + Math.sin(ang) * 0.024, -0.732));
      }
      addBoreMuzzle(g, 0, 0.005, -0.73, 0.025, 0.016, steelBarrelMat);

      // Side weapon light, tactical angled handstop & heavy padded buttstock
      addTacticalWeaponLight(g, 0.048, -0.006, -0.44, 1);
      g.add(box(0.036, 0.036, 0.11, gripMat, 0, -0.056, -0.43));
      g.add(box(0.074, 0.032, 0.16, rubberPadMat, 0, 0.044, 0.1));
      g.add(box(0.068, 0.132, 0.028, rubberPadMat, 0, -0.012, 0.21));
      addSlingMount(g, -0.044, -0.03, 0.12);

      g.add(buildPicatinnyRail(0.5, 0.057, -0.12), buildTriggerAndGrip(-0.11, 0.08));
      addBackupIronSights(g, 0.058, 0.12, -0.56);
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.102, -0.05, 'wide');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.102, -0.24);
      muzzleZ = -0.735;
      break;
    }
    case 'sniper': {
      // .50 BMG Anti-Materiel Bolt-Action Precision Rifle — Barrett M98B / AI AX50 (Monolithic CNC chassis, fluted chrome bolt & knurled knob, 29" fluted match barrel, folded spring bipod, arrowhead brake, precision skeleton stock, 10x FFP scope)
      // CNC-machined monolithic aluminum chassis with lightening pockets & steel bedding screws
      g.add(box(0.07, 0.092, 0.55, camo.primary, 0, -0.012, -0.05));
      g.add(box(0.074, 0.016, 0.42, darkMetalMat, 0, -0.04, -0.08));
      // Open bolt-action receiver cutout, gleaming polished bolt body, swept handle & knurled tactical teardrop knob
      g.add(box(0.01, 0.03, 0.12, boreBlackMat, 0.033, 0.006, 0.02));
      g.add(cyl(0.014, 0.014, 0.115, 12, gunOilChromeMat, 0.026, 0.006, 0.02));
      const boltArm = cyl(0.0065, 0.0065, 0.052, 10, steelBarrelMat, 0.052, -0.004, 0.056, 0);
      boltArm.rotation.z = -1.1;
      const boltKnob = new THREE.Mesh(geoSphere(0.0145, 10, 10), gripMat);
      boltKnob.scale.set(1.2, 0.9, 0.9);
      boltKnob.position.set(0.075, -0.019, 0.056);
      g.add(boltArm, boltKnob);

      // Heavy detachable 10-round .50 BMG steel box magazine with reinforcement ribs & rubber basepad
      g.add(box(0.048, 0.132, 0.138, darkMetalMat, 0, -0.108, -0.11));
      g.add(box(0.052, 0.014, 0.144, rubberPadMat, 0, -0.172, -0.11));
      g.add(box(0.051, 0.09, 0.016, steelBarrelMat, 0, -0.108, -0.11));

      // Octagonal vented match handguard & long 29" free-floated fluted match-grade blued steel barrel
      g.add(cyl(0.034, 0.036, 0.45, 8, camo.secondary, 0, 0.006, -0.47));
      for (let c = 0; c < 6; c++) {
        g.add(box(0.068, 0.016, 0.038, boreBlackMat, 0, 0.008, -0.29 - c * 0.072));
      }
      g.add(cyl(0.018, 0.0225, 0.74, 16, bluedBarrelMat, 0, 0.008, -0.63));
      // Longitudinal barrel fluting grooves along exposed match barrel
      for (let fl = 0; fl < 4; fl++) {
        const ang = (fl / 4) * Math.PI * 2;
        g.add(box(0.004, 0.004, 0.42, boreBlackMat, Math.cos(ang) * 0.0185, 0.008 + Math.sin(ang) * 0.0185, -0.72));
      }

      // Realistic folded spring-loaded tactical bipod legs with notched extensions & serrated rubber feet
      g.add(box(0.094, 0.02, 0.032, steelBarrelMat, 0, -0.036, -0.66));
      for (const side of [-1, 1]) {
        g.add(cyl(0.0095, 0.0085, 0.25, 10, darkMetalMat, side * 0.04, -0.036, -0.53));
        g.add(cyl(0.0065, 0.0065, 0.09, 8, gunOilChromeMat, side * 0.04, -0.036, -0.44));
        g.add(cyl(0.013, 0.011, 0.022, 10, rubberPadMat, side * 0.04, -0.036, -0.39));
      }

      // Iconic Barrett dual-baffle arrowhead .50 BMG muzzle brake with recessed angled gas chambers & bore
      g.add(box(0.094, 0.044, 0.092, darkMetalMat, 0, 0.008, -0.97));
      g.add(box(0.098, 0.022, 0.018, boreBlackMat, 0, 0.008, -0.945));
      g.add(box(0.098, 0.022, 0.018, boreBlackMat, 0, 0.008, -0.985));
      g.add(box(0.096, 0.046, 0.008, steelBarrelMat, 0, 0.008, -0.965));
      addBoreMuzzle(g, 0, 0.008, -1.018, 0.0185, 0.013, steelBarrelMat);

      // Precision skeletonized chassis buttstock with adjustable cheekpiece, adjustment wheel, bag-rider strut & thick rubber pad
      g.add(box(0.048, 0.044, 0.31, camo.primary, 0, 0.004, 0.31));
      g.add(box(0.056, 0.03, 0.15, rubberPadMat, 0, 0.036, 0.29));
      g.add(cyl(0.012, 0.012, 0.018, 10, steelBarrelMat, 0, -0.028, 0.36, 0));
      g.add(box(0.03, 0.02, 0.27, darkMetalMat, 0, -0.068, 0.31));
      g.add(cyl(0.008, 0.008, 0.068, 8, steelBarrelMat, 0, -0.032, 0.42, 0));
      g.add(box(0.058, 0.126, 0.028, rubberPadMat, 0, -0.025, 0.468));
      addSlingMount(g, -0.028, -0.008, 0.38);

      if (includeSight) {
        holoSight = buildPrecisionScope(0.098, -0.06);
        g.add(holoSight);
      } else {
        g.add(cyl(0.028, 0.028, 0.3, 12, camo.secondary, 0, 0.098, -0.06));
      }
      g.add(buildPicatinnyRail(0.54, 0.042, -0.1), buildTriggerAndGrip(-0.11, 0.08));
      adsOffset.set(0, -0.098, -0.17);
      muzzleZ = -1.02;
      break;
    }
    case 'lmg': {
      // M249 SAW Belt-Fed Squad Automatic Weapon (Riveted stamped receiver, hinged feed cover, 200-rd olive drum box, 8-round curving brass/copper disintegrating-link belt, perforated heat shield, quick-change barrel, folded steel bipod, carry handle, SAW hydraulic stock)
      // Heavy stamped & riveted steel box receiver + side operating rod track & right charging handle
      g.add(box(0.096, 0.13, 0.56, camo.primary, 0, -0.018, -0.08));
      for (let rv = 0; rv < 5; rv++) {
        const rivet = cyl(0.0038, 0.0038, 0.102, 8, gunOilChromeMat, 0, -0.048, 0.08 - rv * 0.095, 0);
        rivet.rotation.z = Math.PI / 2;
        g.add(rivet);
      }
      g.add(box(0.01, 0.014, 0.24, boreBlackMat, 0.047, -0.008, -0.08));
      g.add(box(0.028, 0.018, 0.028, gripMat, 0.058, -0.008, -0.14));

      // Hinged top feed-tray cover with spring release latches & feed pawl ridge
      g.add(box(0.088, 0.028, 0.29, camo.secondary, 0, 0.056, -0.04));
      g.add(box(0.098, 0.014, 0.036, steelBarrelMat, 0, 0.056, 0.1));
      g.add(box(0.094, 0.01, 0.022, darkMetalMat, 0, 0.054, -0.17));

      // Side-mounted 200-round olive-drab SAW polymer ammo box with structural ribs & top latch
      g.add(box(0.118, 0.168, 0.17, camo.olive, -0.1, -0.106, -0.14));
      g.add(box(0.124, 0.02, 0.176, darkMetalMat, -0.1, -0.026, -0.14));
      for (let rib = -1; rib <= 1; rib++) {
        g.add(box(0.122, 0.135, 0.014, darkMetalMat, -0.1, -0.112, -0.14 + rib * 0.046));
      }
      // Articulated 8-round curving linked belt of gleaming brass & copper-tipped 5.56 cartridges with black steel M27 links!
      for (let b = 0; b < 8; b++) {
        const t = b / 7;
        const bx = -0.078 + t * 0.058;
        const by = -0.032 + Math.sin(t * Math.PI * 0.62) * 0.068;
        g.add(cyl(0.0054, 0.0054, 0.046, 10, brassMat, bx, by, -0.134));
        const tip = new THREE.Mesh(cacheGeo('lmg:556tip', () => new THREE.ConeGeometry(0.0046, 0.018, 8)), copperJacketMat);
        tip.rotation.x = -Math.PI / 2;
        tip.position.set(bx, by, -0.166);
        g.add(tip, box(0.008, 0.012, 0.024, darkMetalMat, bx, by, -0.132));
      }

      // Perforated steel top barrel heat shield + vented lower polymer handguard
      g.add(box(0.082, 0.088, 0.33, camo.secondary, 0, -0.01, -0.445));
      for (let v = 0; v < 6; v++) {
        g.add(box(0.086, 0.016, 0.028, boreBlackMat, 0, 0.006, -0.31 - v * 0.048));
      }
      // Heavy quick-change blued barrel, gas regulator block, hooded front sight tower & birdcage flash hider + bore
      g.add(cyl(0.0185, 0.02, 0.5, 14, bluedBarrelMat, 0, 0.012, -0.61));
      g.add(box(0.028, 0.048, 0.034, darkMetalMat, 0, 0.028, -0.76));
      g.add(box(0.004, 0.02, 0.006, tritiumGreenMat, 0, 0.058, -0.76));
      g.add(cyl(0.0235, 0.02, 0.06, 12, darkMetalMat, 0, 0.012, -0.855));
      addBoreMuzzle(g, 0, 0.012, -0.885, 0.021, 0.0115, steelBarrelMat);
      // Under-barrel stainless gas piston cylinder
      g.add(cyl(0.014, 0.014, 0.44, 12, steelBarrelMat, 0, -0.028, -0.56));

      // Heavy-duty folded steel SAW bipod legs with spiked feet tucked neatly under handguard
      for (const side of [-1, 1]) {
        g.add(cyl(0.0105, 0.0095, 0.3, 10, darkMetalMat, side * 0.046, -0.058, -0.45));
        g.add(box(0.018, 0.022, 0.016, steelBarrelMat, side * 0.046, -0.06, -0.3));
      }

      // Folding barrel-change carry handle with ribbed grip + heavy SAW buttstock with flip-up steel shoulder wire
      g.add(box(0.008, 0.048, 0.01, steelBarrelMat, 0.032, 0.05, -0.22));
      g.add(box(0.008, 0.048, 0.01, steelBarrelMat, 0.032, 0.05, -0.32));
      const carry = cyl(0.0115, 0.0115, 0.11, 10, gripMat, 0.052, 0.072, -0.27);
      g.add(carry);
      g.add(box(0.066, 0.126, 0.285, camoId === 'default' ? gripMat : camo.primary, 0, -0.028, 0.295));
      g.add(box(0.072, 0.012, 0.13, steelBarrelMat, 0, 0.038, 0.37));
      g.add(box(0.07, 0.132, 0.026, rubberPadMat, 0, -0.028, 0.444));
      addSlingMount(g, -0.036, -0.042, 0.34);

      g.add(buildPicatinnyRail(0.32, 0.073, -0.04), buildTriggerAndGrip(-0.11, 0.08));
      if (includeSight) {
        holoSight = buildEotechHoloSight(0.118, -0.04, 'standard');
        g.add(holoSight);
      }
      adsOffset.set(0, -0.118, -0.24);
      muzzleZ = -0.888;
      break;
    }
    case 'rpg': {
      // RPG-7V Anti-Tank Rocket Launcher (Weathered steel launch tube, central combustion bulge, walnut heat-shield panels & bolted steel clamps, flared rear venturi blast nozzle, dual grips, detailed PG-7V warhead)
      // Main 40mm launch tube + central combustion expansion bulge + flared muzzle collar
      g.add(cyl(0.047, 0.047, 0.94, 16, camo.olive, 0, 0, -0.18));
      g.add(cyl(0.055, 0.047, 0.12, 16, camo.olive, 0, 0, 0.06));
      g.add(cyl(0.055, 0.055, 0.16, 16, camo.olive, 0, 0, -0.08));
      g.add(cyl(0.047, 0.055, 0.12, 16, camo.olive, 0, 0, -0.22));
      g.add(cyl(0.054, 0.052, 0.034, 16, bluedBarrelMat, 0, 0, -0.635));
      // Hollow launch tube bore mouth (visible when warhead is fired!)
      addBoreMuzzle(g, 0, 0, -0.652, 0.051, 0.041, steelBarrelMat);

      // Oiled dark-walnut twin-shell wooden heat-shield guard panels + 3 bolted steel hose-clamp bands
      g.add(cyl(0.058, 0.058, 0.34, 16, camo.wood, 0, 0, -0.05));
      [-0.22, -0.5, 0.13].forEach((cz) => {
        g.add(cyl(0.0605, 0.0605, 0.038, 16, darkMetalMat, 0, 0, cz));
        g.add(cyl(0.062, 0.062, 0.01, 16, steelBarrelMat, 0, 0, cz));
        g.add(box(0.022, 0.016, 0.024, steelBarrelMat, 0, -0.064, cz));
      });

      // Flared conical rear venturi exhaust nozzle + heavy steel blast ring & pitch-black exhaust interior
      g.add(cyl(0.078, 0.047, 0.21, 16, darkMetalMat, 0, 0, 0.38));
      g.add(cyl(0.082, 0.08, 0.024, 16, steelBarrelMat, 0, 0, 0.478));
      g.add(cyl(0.068, 0.068, 0.014, 14, boreBlackMat, 0, 0, 0.486));
      addSlingMount(g, -0.058, -0.02, -0.48);
      addSlingMount(g, -0.058, -0.02, 0.14);

      // Firing linkage housing + exposed steel striker hammer above rear grip
      g.add(box(0.032, 0.036, 0.14, darkMetalMat, 0, -0.052, -0.1));
      const rpgHammer = box(0.012, 0.028, 0.018, steelBarrelMat, 0, -0.055, -0.022);
      rpgHammer.rotation.x = -0.35;
      g.add(rpgHammer);

      // Detailed Surplus Military PG-7V Shaped-Charge Rocket Warhead (`warheadMesh` preserved!)
      warheadMesh = new THREE.Group();
      const warheadMat = getSharedMat('rpg:warhead:hull:v2', () =>
        new THREE.MeshStandardMaterial({
          map: getTacticalWeaponHullTexture(0x283427, 0x4b5949),
          bumpMap: steelBumpTex,
          bumpScale: 0.0024,
          color: 0xffffff,
          roughness: 0.56,
          metalness: 0.54,
          envMapIntensity: 0.38,
        })
      );
      const cone = new THREE.Mesh(
        cacheGeo('rpg:cone:16', () => new THREE.ConeGeometry(0.076, 0.255, 16)),
        warheadMat
      );
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(0, 0, -0.785);
      const back = cyl(0.076, 0.034, 0.145, 16, darkMetalMat, 0, 0, -0.605);
      const warheadBand = new THREE.Mesh(geoTorus(0.0765, 0.0075, 8, 16), brassMat);
      warheadBand.position.set(0, 0, -0.665);
      const noseCollar = cyl(0.026, 0.034, 0.036, 14, steelBarrelMat, 0, 0, -0.895);
      const fuseBody = cyl(0.0105, 0.022, 0.088, 12, gunOilChromeMat, 0, 0, -0.942);
      const fuseCap = cyl(0.012, 0.012, 0.012, 12, copperJacketMat, 0, 0, -0.985);
      for (let f = 0; f < 4; f++) {
        const fin = box(0.148, 0.006, 0.068, steelBarrelMat, 0, 0, -0.64);
        fin.rotation.z = (f / 4) * Math.PI + Math.PI / 4;
        warheadMesh.add(fin);
      }
      warheadMesh.add(cone, back, warheadBand, noseCollar, fuseBody, fuseCap);
      g.add(warheadMesh, buildTriggerAndGrip(-0.1, -0.08), buildTriggerAndGrip(-0.1, -0.38));
      if (includeSight) {
        holoSight = buildRpgLadderSight(0.108);
        g.add(holoSight);
      }
      adsOffset.set(0, -0.108, -0.24);
      muzzleZ = -0.99;
      break;
    }
    case 'railgun': {
      // M-90 Salvaged Industrial Electromagnetic Coilgun (Cast-steel bolted breech, pressure gauge, armored capacitor banks, braided copper high-voltage conduits, twin brushed-steel magnetic guide rails, 4 copper-wound accelerator coils — ZERO wireframe cages, all `railParts` preserved!)
      // Heavy bolted cast-steel breech housing + machined heat-sink fins
      g.add(box(0.094, 0.116, 0.37, camo.secondary, 0, -0.015, -0.175));
      g.add(box(0.078, 0.104, 0.25, camo.primary, 0, -0.024, 0.09));
      g.add(box(0.102, 0.018, 0.28, darkMetalMat, 0, 0.032, -0.175));
      // Side heat-sink cooling fins & analog capacitor pressure dial on left flank
      for (let f = 0; f < 5; f++) {
        g.add(box(0.102, 0.008, 0.022, steelBarrelMat, 0, 0.002 - f * 0.014, -0.06));
      }
      const gaugeRim = cyl(0.016, 0.016, 0.012, 12, brassMat, -0.052, 0.012, 0.05, 0);
      gaugeRim.rotation.z = Math.PI / 2;
      const gaugeFace = cyl(0.012, 0.012, 0.014, 12, opticCoatedGlassMat, -0.053, 0.012, 0.05, 0);
      gaugeFace.rotation.z = Math.PI / 2;
      g.add(gaugeRim, gaugeFace);

      // Dual armored cylindrical capacitor banks with bolted steel straps & braided copper HV conduit cables
      for (const side of [-1, 1]) {
        g.add(cyl(0.024, 0.024, 0.25, 14, darkMetalMat, side * 0.06, -0.024, -0.16));
        g.add(cyl(0.026, 0.026, 0.016, 12, steelBarrelMat, side * 0.06, -0.024, -0.08));
        g.add(cyl(0.026, 0.026, 0.016, 12, steelBarrelMat, side * 0.06, -0.024, -0.24));
        g.add(cyl(0.014, 0.014, 0.018, 10, copperJacketMat, side * 0.06, -0.024, -0.292));
        // Heavy braided copper high-voltage feeder conduits running along rails
        g.add(cyl(0.0085, 0.0085, 0.48, 10, copperJacketMat, side * 0.054, 0.022, -0.39));
        g.add(cyl(0.011, 0.011, 0.02, 10, darkMetalMat, side * 0.054, 0.022, -0.24));
        g.add(cyl(0.011, 0.011, 0.02, 10, darkMetalMat, side * 0.054, 0.022, -0.52));
      }
      g.add(box(0.072, 0.118, 0.028, rubberPadMat, 0, -0.024, 0.222));
      g.add(buildTriggerAndGrip(-0.11, -0.06));

      // Industrial Tungsten-Amber Arc Core (mutated dynamically on charge)
      const coreBeam = box(
        0.028,
        0.028,
        0.72,
        new THREE.MeshBasicMaterial({ color: RAILGUN_SIM_VFX.chargeBaseHex, toneMapped: false }),
        0,
        0.005,
        -0.44
      );
      const topRail = box(0.068, 0.022, 0.69, camo.silver, 0, 0.044, -0.455);
      topRail.add(box(0.022, 0.007, 0.65, copperJacketMat, 0, -0.012, 0));
      topRail.add(box(0.074, 0.009, 0.67, darkMetalMat, 0, 0.013, 0));
      for (let b = 0; b < 5; b++) {
        topRail.add(box(0.078, 0.012, 0.014, steelBarrelMat, 0, 0.002, 0.26 - b * 0.13));
      }

      const bottomRail = box(0.068, 0.022, 0.69, camo.silver, 0, -0.034, -0.455);
      bottomRail.add(box(0.022, 0.007, 0.65, copperJacketMat, 0, 0.012, 0));
      bottomRail.add(box(0.074, 0.009, 0.67, darkMetalMat, 0, -0.013, 0));
      for (let b = 0; b < 5; b++) {
        bottomRail.add(box(0.078, 0.012, 0.014, steelBarrelMat, 0, -0.002, 0.26 - b * 0.13));
      }

      // 4 Heavy Copper-Wound Industrial Accelerator Coils with bolted steel clamping yokes
      const coils: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const cm = new THREE.MeshStandardMaterial({
          bumpMap: steelBumpTex,
          bumpScale: 0.002,
          color: 0x22282d,
          emissive: RAILGUN_SIM_VFX.chargeBaseHex,
          emissiveIntensity: 0.35,
          metalness: 0.86,
          roughness: 0.34,
        });
        const coil = box(0.11, 0.1, 0.04, cm, 0, 0.005, -0.26 - i * 0.14);
        coil.add(box(0.116, 0.019, 0.044, copperJacketMat, 0, 0.039, 0));
        coil.add(box(0.116, 0.019, 0.044, copperJacketMat, 0, -0.039, 0));
        coil.add(box(0.016, 0.108, 0.046, darkMetalMat, -0.052, 0, 0));
        coil.add(box(0.016, 0.108, 0.046, darkMetalMat, 0.052, 0, 0));
        coils.push(coil);
        g.add(coil);
      }

      // Machined Hexagonal Emitter Ring + Charge Core Orb
      const muzzleRing = new THREE.Mesh(
        geoTorus(0.078, 0.0095, 6, 6),
        new THREE.MeshBasicMaterial({ color: RAILGUN_SIM_VFX.chargeMidHex, toneMapped: false })
      );
      muzzleRing.position.set(0, 0.005, -0.805);

      const muzzleOrb = new THREE.Mesh(
        geoOcta(0.048, 0),
        new THREE.MeshBasicMaterial({
          color: RAILGUN_SIM_VFX.chargeOverHex,
          transparent: true,
          opacity: 0.96,
          toneMapped: false,
        })
      );
      muzzleOrb.position.set(0, 0.005, -0.835);
      muzzleOrb.scale.setScalar(0.01);
      muzzleOrb.visible = false;
      g.add(coreBeam, topRail, bottomRail, muzzleRing, muzzleOrb);
      if (includeSight) {
        g.add(box(0.034, 0.024, 0.09, darkMetalMat, 0, 0.072, -0.1));
        holoSight = buildEotechHoloSight(0.116, -0.1, 'rail');
        g.add(holoSight);
      }
      railParts = { topRail, bottomRail, coreBeam, coils, muzzleRing, muzzleOrb };
      adsOffset.set(0, -0.116, -0.23);
      muzzleZ = -0.845;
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
    default: {
      // Generic fallback while GLB viewmodel lazy-loads (new Arsenal guns)
      g.add(box(0.045, 0.07, 0.55, camo.primary, 0, 0, -0.18));
      g.add(cyl(0.014, 0.014, 0.3, 10, steelBarrelMat, 0, 0.025, -0.55));
      g.add(box(0.04, 0.13, 0.05, gripMat, 0, -0.09, 0.02));
      muzzleZ = -0.7;
      adsOffset.set(0, -0.08, -0.25);
      break;
    }
  }

  // Strip wireframe cages, add subtle field-worn cloth tape on grips, and bake static gunsmith meshes by material for zero-lag high detail
  if (!isMeme) {
    if (camoId === 'default') {
      const toRemove: THREE.Object3D[] = [];
      g.traverse((obj) => {
        if ((obj as THREE.LineSegments).isLineSegments) {
          toRemove.push(obj);
        }
      });
      for (const lineObj of toRemove) {
        lineObj.parent?.remove(lineObj);
      }
      // Subtle survivor hockey-tape grip wrap & dried blood smudge tucked flush on grip/handguard
      const clothWrapMat = getSharedMat('mat:horror_cloth_wrap:v2', () =>
        new THREE.MeshStandardMaterial({
          bumpMap: knurlBumpTex,
          bumpScale: 0.0025,
          color: 0x5c5548,
          roughness: 0.94,
          metalness: 0.02,
        })
      );
      const driedBloodMat = getSharedMat('mat:horror_weapon_blood:v2', () =>
        new THREE.MeshStandardMaterial({ color: 0x4b1012, roughness: 0.5, metalness: 0.08 })
      );
      const wrapPlacement: Record<string, { y: number; z: number; rx: number; w: number; d: number }> = {
        p17: { y: -0.116, z: 0.049, rx: 0.29, w: 0.045, d: 0.06 },
        deagle: { y: -0.126, z: 0.056, rx: 0.29, w: 0.045, d: 0.06 },
        carbine: { y: -0.126, z: 0.081, rx: 0.29, w: 0.045, d: 0.06 },
        smg: { y: -0.116, z: 0.051, rx: 0.29, w: 0.045, d: 0.06 },
        shotgun: { y: -0.046, z: 0.185, rx: -0.34, w: 0.049, d: 0.036 },
        rifle: { y: -0.126, z: 0.091, rx: 0.29, w: 0.045, d: 0.06 },
        autoshotgun: { y: -0.126, z: 0.081, rx: 0.29, w: 0.045, d: 0.06 },
        sniper: { y: -0.126, z: 0.081, rx: 0.29, w: 0.045, d: 0.06 },
        lmg: { y: -0.126, z: 0.081, rx: 0.29, w: 0.045, d: 0.06 },
        rpg: { y: -0.116, z: -0.079, rx: 0.29, w: 0.045, d: 0.06 },
        railgun: { y: -0.126, z: -0.059, rx: 0.29, w: 0.045, d: 0.06 },
      };
      const wp = wrapPlacement[weaponId];
      if (wp) {
        const wrapBand1 = box(wp.w, 0.018, wp.d, clothWrapMat, 0, wp.y, wp.z);
        wrapBand1.rotation.x = wp.rx;
        const wrapBand2 = box(wp.w + 0.001, 0.011, wp.d + 0.001, driedBloodMat, 0.0005, wp.y - 0.014, wp.z + (wp.rx > 0 ? 0.004 : -0.004));
        wrapBand2.rotation.x = wp.rx;
        g.add(wrapBand1, wrapBand2);
      }
    }

    // Batch all static gunsmith sub-meshes per material so 100+ sculpted firearm parts render in ~6-10 draw calls!
    const weaponSkip = new Set<THREE.Object3D>();
    if (holoSight) weaponSkip.add(holoSight);
    if (warheadMesh) weaponSkip.add(warheadMesh);
    if (railParts) {
      weaponSkip.add(railParts.topRail);
      weaponSkip.add(railParts.bottomRail);
      weaponSkip.add(railParts.coreBeam);
      weaponSkip.add(railParts.muzzleRing);
      weaponSkip.add(railParts.muzzleOrb);
      for (const c of railParts.coils) weaponSkip.add(c);
    }
    const wpnDynSlots = new Map<THREE.Material, string>();
    const wpnDynLookup: Record<string, THREE.Material> = {};
    if (camoId !== 'default') {
      wpnDynSlots.set(camo.primary, 'p');
      wpnDynSlots.set(camo.secondary, 's');
      wpnDynSlots.set(camo.accent, 'a');
      wpnDynSlots.set(camo.glowStrip, 'g');
      wpnDynLookup.p = camo.primary;
      wpnDynLookup.s = camo.secondary;
      wpnDynLookup.a = camo.accent;
      wpnDynLookup.g = camo.glowStrip;
    }
    bakeRigidBoneStaticMeshes(
      g,
      weaponSkip,
      `wpn:v3:${weaponId}:${includeSight ? 1 : 0}:${camoId === 'default' ? 'def' : 'camo'}`,
      wpnDynSlots,
      wpnDynLookup
    );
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
  revolver: { halfW: 0.03, bodyY: 0.004, midZ: -0.07, barrelZ: -0.18, muzzleZ: -0.27, spanZ: 0.2, scale: 0.74 },
  mp5: { halfW: 0.038, bodyY: 0.004, midZ: -0.1, barrelZ: -0.32, muzzleZ: -0.5, spanZ: 0.3, scale: 0.9 },
  p90: { halfW: 0.04, bodyY: 0.0, midZ: -0.08, barrelZ: -0.2, muzzleZ: -0.36, spanZ: 0.26, scale: 0.9 },
  scar: { halfW: 0.044, bodyY: 0.0, midZ: -0.14, barrelZ: -0.44, muzzleZ: -0.8, spanZ: 0.38, scale: 1.04 },
  pump870: { halfW: 0.038, bodyY: -0.004, midZ: -0.14, barrelZ: -0.46, muzzleZ: -0.76, spanZ: 0.36, scale: 0.96 },
  awm: { halfW: 0.046, bodyY: 0.004, midZ: -0.16, barrelZ: -0.56, muzzleZ: -0.94, spanZ: 0.44, scale: 1.08 },
  minigun: { halfW: 0.07, bodyY: -0.01, midZ: -0.14, barrelZ: -0.46, muzzleZ: -0.8, spanZ: 0.4, scale: 1.1 },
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
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.2,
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
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.94,
    roughness: 0.14,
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

const zombieFlashMatCache = new WeakMap<THREE.Material, Map<number, THREE.MeshStandardMaterial>>();

function getZombieFlashVariant(baseMat: THREE.Material, flashHex: number): THREE.Material {
  let byHex = zombieFlashMatCache.get(baseMat);
  if (!byHex) {
    byHex = new Map();
    zombieFlashMatCache.set(baseMat, byHex);
  }
  let variant = byHex.get(flashHex);
  if (!variant) {
    variant = (baseMat as THREE.MeshStandardMaterial).clone();
    variant.emissive.setHex(flashHex);
    SHARED_STATIC_MATS.add(variant);
    byHex.set(flashHex, variant);
  }
  return variant;
}

export function setZombieRigHitFlash(rig: ZombieRig, flashHex: number): void {
  if ((rig.activeFlashHex ?? 0) === flashHex) return;
  rig.activeFlashHex = flashHex;
  const pairs = rig.hitFlashPairs;
  if (pairs && pairs.length > 0) {
    for (let i = 0; i < pairs.length; i++) {
      const p = pairs[i];
      p.mesh.material = flashHex === 0 ? p.baseMat : getZombieFlashVariant(p.baseMat, flashHex);
    }
    return;
  }
  for (let i = 0; i < rig.hitMaterials.length; i++) {
    rig.hitMaterials[i].emissive.setHex(flashHex);
  }
}

export function resetZombieRigForPool(rig: ZombieRig): void {
  setZombieRigHitFlash(rig, 0);
  rig.group.position.set(0, 0, 0);
  rig.group.rotation.set(0, 0, 0);
  rig.group.scale.setScalar(rig.baseScale ?? 1);
  rig.group.visible = true;
  if (rig.torsoGroup) {
    rig.torsoGroup.rotation.set(rig.baseTorsoTilt ?? 0, 0, 0);
  }
  rig.headMesh.rotation.set(0, 0, 0);
  if (rig.jawMesh) rig.jawMesh.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  if (rig.leftForearm) rig.leftForearm.rotation.set(0, 0, 0);
  if (rig.rightForearm) rig.rightForearm.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  if (rig.leftShin) rig.leftShin.rotation.set(0, 0, 0);
  if (rig.rightShin) rig.rightShin.rotation.set(0, 0, 0);
  rig.hpBarBg.visible = false;
  rig.hpBarBg.rotation.set(0, 0, 0);
  rig.hpBarFill.scale.set(1, 1, 1);
  if (rig.glowSacs.length > 0) {
    for (let i = 0; i < rig.glowSacs.length; i++) {
      const gs = rig.glowSacs[i];
      gs.rotation.set(0, 0, 0);
      gs.scale.set(1, 1, 1);
      const bp = rig.glowSacBasePos?.[i];
      if (bp) gs.position.set(bp[0], bp[1], bp[2]);
    }
  }
}

interface ZombieExtraSacSpec {
  kind: 'spitter_sac' | 'healer_cross' | 'healer_aura' | 'overlord_brazier' | 'necro_wisp';
  parent: 'torso' | 'group';
  x: number;
  y: number;
  z: number;
  r: number;
  eyeHex?: number;
  bodyHex?: number;
}

interface ZombieBlueprint {
  scale: number;
  isBoss: boolean;
  torsoTilt: number;
  armX: number;
  torsoH: number;
  armLen: number;
  legX: number;
  legLen: number;
  headR: number;
  headX: number;
  headY: number;
  headZ: number;
  jawY: number;
  jawZ: number;
  hullMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  headGeo: THREE.BufferGeometry;
  bones: {
    torso: BakedBoneMeshEntry[];
    head: BakedBoneMeshEntry[];
    jaw: BakedBoneMeshEntry[];
    lArm: BakedBoneMeshEntry[];
    rArm: BakedBoneMeshEntry[];
    lFore: BakedBoneMeshEntry[];
    rFore: BakedBoneMeshEntry[];
    lLeg: BakedBoneMeshEntry[];
    rLeg: BakedBoneMeshEntry[];
    lShin: BakedBoneMeshEntry[];
    rShin: BakedBoneMeshEntry[];
  };
  extras: ZombieExtraSacSpec[];
  poolStageKey: number;
}

const ZOMBIE_BLUEPRINT_CACHE = new Map<string, ZombieBlueprint>();

function createZombieExtraNode(spec: ZombieExtraSacSpec): { obj: THREE.Object3D; isAnimatedSac: boolean } {
  if (spec.kind === 'spitter_sac') {
    const bileMat = getSharedMat('hor:bileGlow', () =>
      new THREE.MeshStandardMaterial({
        color: 0x6ca826,
        emissive: 0x3b8510,
        emissiveIntensity: 1.05,
        roughness: 0.22,
        metalness: 0.05,
        toneMapped: false,
      })
    );
    const bodyGlowHaloMat = getSharedMat(`hor:bodyHalo:${spec.bodyHex ?? 0x5c9618}`, () =>
      new THREE.MeshBasicMaterial({
        color: spec.bodyHex ?? 0x5c9618,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const sacHolder = new THREE.Group();
    sacHolder.position.set(spec.x, spec.y, spec.z);
    const sac = new THREE.Mesh(geoSphere(spec.r, 8, 6), bileMat);
    sac.scale.set(1.12, 0.88, 0.96);
    const sacHalo = new THREE.Mesh(geoSphere(spec.r * 1.45, 7, 5), bodyGlowHaloMat);
    sacHalo.scale.set(1.12, 0.88, 0.96);
    sacHolder.add(sac, sacHalo);
    return { obj: sacHolder, isAnimatedSac: true };
  }
  if (spec.kind === 'healer_cross') {
    const spectralSageMat = getSharedMat('hor:sageWisp', () =>
      new THREE.MeshBasicMaterial({ color: 0x58bf8a, transparent: true, opacity: 0.68, toneMapped: false })
    );
    const overCross = new THREE.Group();
    overCross.add(box(0.055, 0.22, 0.045, spectralSageMat), box(0.22, 0.055, 0.045, spectralSageMat));
    overCross.position.set(spec.x, spec.y, spec.z);
    return { obj: overCross, isAnimatedSac: true };
  }
  if (spec.kind === 'healer_aura') {
    const auraMat = getSharedMat('hor:nurseAura', () =>
      new THREE.MeshBasicMaterial({
        color: 0x4c7c66,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    const aura = new THREE.Mesh(geoRing(1.08, 1.22, 16), auraMat);
    aura.rotation.x = -Math.PI / 2;
    aura.position.set(spec.x, spec.y, spec.z);
    return { obj: aura, isAnimatedSac: false };
  }
  if (spec.kind === 'overlord_brazier') {
    const rustedIronMat = getSharedMat('hor:rustIron', () =>
      new THREE.MeshStandardMaterial({ color: 0x2a221d, roughness: 0.72, metalness: 0.72 })
    );
    const eyeGlintMat = getSharedMat(`hor:eyeGlow:${spec.eyeHex ?? 0xd41e18}`, () =>
      new THREE.MeshBasicMaterial({ color: spec.eyeHex ?? 0xd41e18, toneMapped: false })
    );
    const bodyGlowHaloMat = getSharedMat(`hor:bodyHalo:${spec.bodyHex ?? 0xa62012}`, () =>
      new THREE.MeshBasicMaterial({
        color: spec.bodyHex ?? 0xa62012,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const brazier = new THREE.Mesh(geoCyl(0.19, 0.12, 0.24, 7), rustedIronMat);
    brazier.position.set(spec.x, spec.y, spec.z);
    const ember = new THREE.Mesh(geoSphere(0.13, 6, 5), eyeGlintMat);
    ember.position.y = 0.14;
    const emberHalo = new THREE.Mesh(geoSphere(0.24, 6, 5), bodyGlowHaloMat);
    emberHalo.position.y = 0.15;
    brazier.add(ember, emberHalo);
    return { obj: brazier, isAnimatedSac: true };
  }
  const spectralSageMat = getSharedMat('hor:sageWisp', () =>
    new THREE.MeshBasicMaterial({ color: 0x58bf8a, transparent: true, opacity: 0.68, toneMapped: false })
  );
  const wisp = new THREE.Group();
  const orbMesh = new THREE.Mesh(geoSphere(0.11, 7, 6), spectralSageMat);
  wisp.add(orbMesh, createBloomHalo(BLOOM_TEXTURES.green, 0.58, 0.38));
  wisp.position.set(spec.x, spec.y, spec.z);
  return { obj: wisp, isAnimatedSac: true };
}

function attachBakedEntriesToBone(
  bone: THREE.Object3D,
  entries: BakedBoneMeshEntry[],
  hullMat: THREE.Material,
  armorMat: THREE.Material,
  hitFlashPairs: ZombieFlashPair[]
): void {
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const mat =
      entry.dynamicSlot === 'hull' ? hullMat : entry.dynamicSlot === 'armor' ? armorMat : entry.sharedMat;
    if (!mat) continue;
    const mergedMesh = new THREE.Mesh(entry.geo, mat);
    mergedMesh.castShadow = entry.castShadow;
    if (entry.isHead) mergedMesh.userData.isHead = true;
    if (entry.dynamicSlot === 'hull' || entry.dynamicSlot === 'armor') {
      hitFlashPairs.push({ mesh: mergedMesh, baseMat: mat });
    }
    bone.add(mergedMesh);
  }
}

function instantiateZombieFromBlueprint(bp: ZombieBlueprint, typeKey: ZombieTypeKey): ZombieRig {
  const group = new THREE.Group();
  const hitFlashPairs: ZombieFlashPair[] = [];
  const glowSacs: THREE.Object3D[] = [];
  const glowSacBasePos: Array<[number, number, number]> = [];

  const torso = new THREE.Group();
  torso.position.set(0, 1.06, 0);
  torso.rotation.x = bp.torsoTilt;
  group.add(torso);
  attachBakedEntriesToBone(torso, bp.bones.torso, bp.hullMat, bp.armorMat, hitFlashPairs);

  const head = new THREE.Mesh(bp.headGeo, bp.hullMat);
  head.scale.set(0.86, 1.14, 0.96);
  head.position.set(bp.headX, bp.headY, bp.headZ);
  head.castShadow = false;
  head.userData.isHead = true;
  hitFlashPairs.push({ mesh: head, baseMat: bp.hullMat });
  torso.add(head);
  attachBakedEntriesToBone(head, bp.bones.head, bp.hullMat, bp.armorMat, hitFlashPairs);

  const jawMesh = new THREE.Group();
  jawMesh.position.set(0, bp.jawY, bp.jawZ);
  jawMesh.userData.isHead = true;
  head.add(jawMesh);
  attachBakedEntriesToBone(jawMesh, bp.bones.jaw, bp.hullMat, bp.armorMat, hitFlashPairs);

  const buildLimbPair = (
    x: number,
    y: number,
    z: number,
    upperEntries: BakedBoneMeshEntry[],
    lowerY: number,
    lowerEntries: BakedBoneMeshEntry[]
  ) => {
    const upper = new THREE.Group();
    upper.position.set(x, y, z);
    attachBakedEntriesToBone(upper, upperEntries, bp.hullMat, bp.armorMat, hitFlashPairs);
    const lower = new THREE.Group();
    lower.position.set(0, lowerY, 0);
    attachBakedEntriesToBone(lower, lowerEntries, bp.hullMat, bp.armorMat, hitFlashPairs);
    upper.add(lower);
    return { upper, lower };
  };

  const leftArmRig = buildLimbPair(-bp.armX, bp.torsoH * 0.46, 0.06, bp.bones.lArm, -bp.armLen * 0.45, bp.bones.lFore);
  const rightArmRig = buildLimbPair(bp.armX, bp.torsoH * 0.46, 0.06, bp.bones.rArm, -bp.armLen * 0.45, bp.bones.rFore);
  torso.add(leftArmRig.upper, rightArmRig.upper);

  const leftLegRig = buildLimbPair(-bp.legX, 0.88, 0, bp.bones.lLeg, -bp.legLen * 0.48, bp.bones.lShin);
  const rightLegRig = buildLimbPair(bp.legX, 0.88, 0, bp.bones.rLeg, -bp.legLen * 0.48, bp.bones.rShin);
  group.add(leftLegRig.upper, rightLegRig.upper);

  for (let i = 0; i < bp.extras.length; i++) {
    const spec = bp.extras[i];
    const { obj, isAnimatedSac } = createZombieExtraNode(spec);
    if (spec.parent === 'torso') torso.add(obj);
    else group.add(obj);
    if (isAnimatedSac) {
      glowSacs.push(obj);
      glowSacBasePos.push([spec.x, spec.y, spec.z]);
    }
  }

  const barW = bp.isBoss ? 1.38 : 0.9;
  const hpBgMat = getSharedMat('hor:hpBg', () => new THREE.MeshBasicMaterial({ color: 0x0a0e10, side: THREE.DoubleSide }));
  const hpFillMat = getSharedMat(
    bp.isBoss ? 'hor:hpFillBoss' : 'hor:hpFillNorm',
    () => new THREE.MeshBasicMaterial({ color: bp.isBoss ? 0xb83030 : 0x9e2222, side: THREE.DoubleSide })
  );
  const hpBarBg = new THREE.Mesh(geoPlane(barW, 0.11), hpBgMat);
  hpBarBg.position.set(0, 2.48, 0);
  hpBarBg.visible = false;
  const hpBarFill = new THREE.Mesh(geoPlane(barW - 0.04, 0.065), hpFillMat);
  hpBarFill.position.set(0, 0, 0.01);
  hpBarBg.add(hpBarFill);
  group.add(hpBarBg);

  group.scale.setScalar(bp.scale);
  return {
    group,
    torsoGroup: torso,
    headMesh: head,
    jawMesh,
    leftArm: leftArmRig.upper,
    rightArm: rightArmRig.upper,
    leftForearm: leftArmRig.lower,
    rightForearm: rightArmRig.lower,
    leftLeg: leftLegRig.upper,
    rightLeg: rightLegRig.upper,
    leftShin: leftLegRig.lower,
    rightShin: rightLegRig.lower,
    hpBarBg,
    hpBarFill,
    hitMaterials: [],
    hitFlashPairs,
    activeFlashHex: 0,
    typeKey,
    poolStageKey: bp.poolStageKey,
    baseScale: bp.scale,
    baseTorsoTilt: bp.torsoTilt,
    glowSacs,
    glowSacBasePos,
  };
}

export function buildZombieMesh(typeKey: ZombieTypeKey, mapStage: MapStage = 1): ZombieRig {
  const frostFlag = mapStage === 5 ? 5 : 0;
  const bpKey = `${typeKey}:${frostFlag}`;
  const cachedBp = ZOMBIE_BLUEPRINT_CACHE.get(bpKey);
  if (cachedBp) {
    return instantiateZombieFromBlueprint(cachedBp, typeKey);
  }

  const cfg = ZOMBIE_TYPES[typeKey];
  const spec = SPECTER_VISUAL_SPECS[typeKey];
  const group = new THREE.Group();
  const isShadowStalker = typeKey === 'leaper';

  // Globally cached decaying cadaverous skin & blood-soaked tattered clothing materials (shared across all instances; flash swaps to cached variant)
  const hullMat = getSharedMat(`hor:hull:${typeKey}`, () =>
    new THREE.MeshStandardMaterial({
      map: getSpecterHullTexture(spec.hullHex, spec.wireHex),
      color: isShadowStalker ? 0x161b1f : 0xf4efe8,
      roughness: isShadowStalker ? 0.96 : 0.84,
      metalness: 0.05,
    })
  );
  const garmentBlood = typeKey === 'tank' || cfg.isBoss ? 0.85 : typeKey === 'healer' ? 0.65 : 0.62;
  const armorMat = getSharedMat(`hor:armor:${typeKey}`, () =>
    new THREE.MeshStandardMaterial({
      map: getHorrorGarmentTexture(spec.armorHex, garmentBlood),
      color: 0xffffff,
      roughness: 0.88,
      metalness: cfg.isBoss || typeKey === 'tank' ? 0.34 : 0.08,
    })
  );

  // Shared organic horror materials (sunken black sockets, coagulated blood, stained teeth, rusted iron, soaked gauze)
  const socketMat = getSharedMat('hor:socket', () =>
    new THREE.MeshBasicMaterial({ color: 0x040506 })
  );
  const darkHairMat = getSharedMat('hor:hair', () =>
    new THREE.MeshStandardMaterial({ color: 0x111210, roughness: 0.96, metalness: 0.02 })
  );
  const rustedIronMat = getSharedMat('hor:rustIron', () =>
    new THREE.MeshStandardMaterial({ color: 0x2a221d, roughness: 0.72, metalness: 0.72 })
  );
  const ironEdgeMat = getSharedMat('hor:ironEdge', () =>
    new THREE.MeshStandardMaterial({ color: 0x5c5752, roughness: 0.42, metalness: 0.82 })
  );
  const darkRagMat = getSharedMat('hor:darkRag', () =>
    new THREE.MeshStandardMaterial({
      map: getHorrorGarmentTexture(0x181c1e, 0.45),
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.04,
    })
  );
  const paleClothMat = getSharedMat('hor:paleCloth', () =>
    new THREE.MeshStandardMaterial({
      map: getHorrorGarmentTexture(0x9a9c90, 0.52),
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const freshBloodMat = getSharedMat('hor:freshBlood', () =>
    new THREE.MeshStandardMaterial({
      color: 0x7c0a0e,
      emissive: 0x220203,
      roughness: 0.16,
      metalness: 0.18,
    })
  );
  const coagulatedMat = getSharedMat('hor:coagBlood', () =>
    new THREE.MeshStandardMaterial({
      color: 0x3b0608,
      roughness: 0.28,
      metalness: 0.14,
    })
  );
  const stainedBoneMat = getSharedMat('hor:stainedBone', () =>
    new THREE.MeshStandardMaterial({ color: 0xc9beaa, roughness: 0.52, metalness: 0.06 })
  );

  // Haunting per-archetype bioluminescent eye & body-part glow palettes (restrained eerie glow in pitch-dark horror maps)
  const ZOMBIE_GLOW_PALETTES: Record<ZombieTypeKey, { eye: number; eyeHalo: number; body: number }> = {
    shambler: { eye: 0xc9221e, eyeHalo: 0x9c1414, body: 0x8c1216 },
    sprinter: { eye: 0xd14218, eyeHalo: 0x9e280e, body: 0x99240e },
    spitter: { eye: 0x7cb824, eyeHalo: 0x4f8a14, body: 0x5c9618 },
    healer: { eye: 0x46b888, eyeHalo: 0x268a60, body: 0x2a8f64 },
    leaper: { eye: 0xd42222, eyeHalo: 0xa11214, body: 0x941216 },
    tank: { eye: 0xc91a20, eyeHalo: 0x991014, body: 0x961218 },
    boss_overlord: { eye: 0xd41e18, eyeHalo: 0xa6120e, body: 0xa62012 },
    boss_necromancer: { eye: 0x52bd7a, eyeHalo: 0x2b8f54, body: 0x2f9458 },
    boss_executioner: { eye: 0xd11c22, eyeHalo: 0xa11016, body: 0x991218 },
  };
  const glowPal = ZOMBIE_GLOW_PALETTES[typeKey];

  const eyeGlintMat = getSharedMat(`hor:eyeGlow:${glowPal.eye}`, () =>
    new THREE.MeshBasicMaterial({ color: glowPal.eye, toneMapped: false })
  );
  const eyeHaloMat = getSharedMat(`hor:eyeHalo:${glowPal.eyeHalo}`, () =>
    new THREE.MeshBasicMaterial({
      color: glowPal.eyeHalo,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  const bodyGlowCoreMat = getSharedMat(`hor:bodyGlow:${glowPal.body}`, () =>
    new THREE.MeshBasicMaterial({ color: glowPal.body, toneMapped: false })
  );
  const bodyGlowHaloMat = getSharedMat(`hor:bodyHalo:${glowPal.body}`, () =>
    new THREE.MeshBasicMaterial({
      color: glowPal.body,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );

  // Vertex-colored batch target materials (collapses ~8 separate anatomical & glow draw calls per bone down to 1-3!)
  const bakedSolidVColMat = getSharedMat('hor:bakedSolidVCol', () =>
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.16,
    })
  );
  const bakedGlowCoreVColMat = getSharedMat('hor:bakedGlowCoreVCol', () =>
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      toneMapped: false,
    })
  );
  const bakedGlowHaloVColMat = getSharedMat('hor:bakedGlowHaloVCol', () =>
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );

  const vertexColorMap = new Map<THREE.Material, VertexColorMergeSpec>([
    [socketMat, { bucketKey: 'vcol:solid', mat: bakedSolidVColMat, colorHex: 0x040506 }],
    [darkHairMat, { bucketKey: 'vcol:solid', mat: bakedSolidVColMat, colorHex: 0x111210 }],
    [rustedIronMat, { bucketKey: 'vcol:solid', mat: bakedSolidVColMat, colorHex: 0x352b24 }],
    [ironEdgeMat, { bucketKey: 'vcol:solid', mat: bakedSolidVColMat, colorHex: 0x6b655f }],
    [freshBloodMat, { bucketKey: 'vcol:solid', mat: bakedSolidVColMat, colorHex: 0x840c10 }],
    [coagulatedMat, { bucketKey: 'vcol:solid', mat: bakedSolidVColMat, colorHex: 0x3e0709 }],
    [stainedBoneMat, { bucketKey: 'vcol:solid', mat: bakedSolidVColMat, colorHex: 0xc9beaa }],
    [darkLeatherMat, { bucketKey: 'vcol:solid', mat: bakedSolidVColMat, colorHex: 0x0f172a }],
    [wetGoreMat, { bucketKey: 'vcol:solid', mat: bakedSolidVColMat, colorHex: 0x991b1b }],
    [eyeGlintMat, { bucketKey: 'vcol:glowCore', mat: bakedGlowCoreVColMat, colorHex: glowPal.eye }],
    [bodyGlowCoreMat, { bucketKey: 'vcol:glowCore', mat: bakedGlowCoreVColMat, colorHex: glowPal.body }],
    [eyeHaloMat, { bucketKey: 'vcol:glowHalo', mat: bakedGlowHaloVColMat, colorHex: glowPal.eyeHalo }],
    [bodyGlowHaloMat, { bucketKey: 'vcol:glowHalo', mat: bakedGlowHaloVColMat, colorHex: glowPal.body }],
  ]);

  // Archetype proportions (unsettling, immediately distinct horror silhouettes)
  let torsoW = 0.48, torsoH = 0.76, torsoD = 0.29, torsoTilt = 0.16;
  let headScale = 1.0, armLen = 0.78, armThick = 0.082, armX = 0.36;
  let legLen = 0.8, legThick = 0.098, legX = 0.155;

  if (typeKey === 'sprinter') {
    // Hollow Runner: hyper-gaunt starved predator hunched steeply forward
    torsoW = 0.37; torsoH = 0.74; torsoD = 0.23; torsoTilt = 0.42;
    headScale = 0.94; armLen = 0.94; armThick = 0.066; armX = 0.29; legLen = 0.86; legThick = 0.084; legX = 0.14;
  } else if (typeKey === 'spitter') {
    // Bile Wretch: swollen asymmetrical diseased torso
    torsoW = 0.74; torsoH = 0.76; torsoD = 0.52; torsoTilt = 0.08;
    headScale = 1.04; armLen = 0.7; armThick = 0.088; armX = 0.48; legLen = 0.74; legThick = 0.122; legX = 0.2;
  } else if (typeKey === 'healer') {
    // Ward Nurse: eerie stiff-backed asylum silhouette
    torsoW = 0.44; torsoH = 0.78; torsoD = 0.27; torsoTilt = 0.04;
    headScale = 0.98; armLen = 0.76; armThick = 0.074; armX = 0.34;
  } else if (typeKey === 'leaper') {
    // Shadow Stalker: desiccated spider-limbed nightmare crouched low
    torsoW = 0.4; torsoH = 0.68; torsoD = 0.26; torsoTilt = 0.48;
    headScale = 0.96; armLen = 1.02; armThick = 0.068; armX = 0.33; legLen = 0.84; legThick = 0.09; legX = 0.165;
  } else if (typeKey === 'tank') {
    // Butcher Husk: towering wide-shouldered abattoir corpse
    torsoW = 0.88; torsoH = 0.94; torsoD = 0.56; torsoTilt = 0.15;
    headScale = 1.04; armLen = 0.92; armThick = 0.155; armX = 0.62; legThick = 0.16; legX = 0.24;
  } else if (cfg.isBoss) {
    torsoW = 0.88; torsoH = 1.0; torsoD = 0.54; torsoTilt = 0.12;
    headScale = 1.18; armLen = 0.98; armThick = 0.15; armX = 0.63; legLen = 0.86; legThick = 0.158; legX = 0.24;
  }

  // 1. Articulated Torso Group
  const torso = new THREE.Group();
  torso.position.set(0, 1.06, 0);
  torso.rotation.x = torsoTilt;
  group.add(torso);

  const pelvis = new THREE.Mesh(geoCyl(torsoW * 0.44, torsoW * 0.46, 0.22, 8), darkRagMat);
  pelvis.scale.set(1, 1, (torsoD * 0.85) / (torsoW * 0.82));
  pelvis.position.y = -0.14;
  torso.add(pelvis);

  const upperBodyMesh = new THREE.Mesh(geoCyl(torsoW * 0.58, torsoW * 0.37, torsoH * 0.72, 9), armorMat);
  upperBodyMesh.scale.set(1, 1, torsoD / (torsoW * 0.82));
  upperBodyMesh.position.y = torsoH * 0.28;
  upperBodyMesh.castShadow = true;
  torso.add(upperBodyMesh);

  for (let t = 0; t < 5; t++) {
    const a = (t / 5) * Math.PI * 2 + 0.3;
    const strip = box(0.11, 0.28 + (t % 2) * 0.08, 0.025, t % 2 === 0 ? armorMat : darkRagMat);
    strip.position.set(Math.sin(a) * torsoW * 0.44, -0.22, Math.cos(a) * torsoD * 0.44);
    strip.rotation.y = a;
    strip.rotation.x = 0.14;
    torso.add(strip);
  }

  const hunch = new THREE.Mesh(geoSphere(torsoW * 0.36, 8, 6), armorMat);
  hunch.scale.set(1.1, 0.72, 0.85);
  hunch.position.set(0, torsoH * 0.56, -torsoD * 0.22);
  torso.add(hunch);

  const neck = new THREE.Mesh(geoCyl(0.082, 0.125, 0.2, 7), hullMat);
  neck.position.set(0, torsoH * 0.68, 0.04);
  neck.rotation.x = 0.18;
  torso.add(neck);
  [-0.042, 0.042].forEach((nx) => {
    const tendon = new THREE.Mesh(geoCyl(0.014, 0.018, 0.18, 5), coagulatedMat);
    tendon.position.set(nx, torsoH * 0.66, 0.085);
    torso.add(tendon);
  });

  if (!isShadowStalker) {
    const cavity = new THREE.Mesh(geoSphere(torsoW * 0.32, 8, 6), coagulatedMat);
    cavity.scale.set(1.0, 1.12, 0.36);
    cavity.position.set(0, torsoH * 0.28, torsoD * 0.39);
    torso.add(cavity);

    const organL = new THREE.Mesh(geoSphere(torsoW * 0.15, 7, 5), freshBloodMat);
    organL.position.set(-torsoW * 0.08, torsoH * 0.29, torsoD * 0.44);
    const organR = new THREE.Mesh(geoSphere(torsoW * 0.12, 6, 5), wetGoreMat);
    organR.position.set(torsoW * 0.1, torsoH * 0.22, torsoD * 0.44);
    torso.add(organL, organR);

    for (let r = 0; r < 4; r++) {
      const ry = torsoH * 0.42 - r * 0.072;
      [-1, 1].forEach((side) => {
        const rib = new THREE.Mesh(geoCyl(0.014, 0.011, torsoW * 0.26, 5), stainedBoneMat);
        rib.rotation.z = Math.PI / 2 - side * 0.24;
        rib.rotation.y = side * 0.32;
        rib.position.set(side * torsoW * 0.15, ry, torsoD * 0.46);
        torso.add(rib);
      });
    }

    const bellyBlood = box(torsoW * 0.36, torsoH * 0.28, 0.025, freshBloodMat, 0, torsoH * 0.02, torsoD * 0.42);
    torso.add(bellyBlood);

    const chestCore = new THREE.Mesh(geoSphere(torsoW * 0.11, 7, 5), bodyGlowCoreMat);
    chestCore.scale.set(1.05, 1.25, 0.55);
    chestCore.position.set(0, torsoH * 0.28, torsoD * 0.48);
    const chestCoreHalo = new THREE.Mesh(geoSphere(torsoW * 0.19, 7, 5), bodyGlowHaloMat);
    chestCoreHalo.scale.set(1.15, 1.32, 0.55);
    chestCoreHalo.position.set(0, torsoH * 0.28, torsoD * 0.49);
    torso.add(chestCore, chestCoreHalo);
    [-1, 1].forEach((side) => {
      const chestVein = box(0.024, torsoH * 0.26, 0.022, bodyGlowCoreMat, side * torsoW * 0.14, torsoH * 0.38, torsoD * 0.47);
      chestVein.rotation.z = -side * 0.52;
      const neckVein = box(0.016, 0.15, 0.018, bodyGlowCoreMat, side * 0.055, torsoH * 0.66, 0.105);
      neckVein.rotation.z = side * 0.12;
      torso.add(chestVein, neckVein);
    });
  } else {
    for (let r = 0; r < 3; r++) {
      const slit = box(torsoW * (0.48 - r * 0.07), 0.026, 0.026, bodyGlowCoreMat, 0, torsoH * (0.42 - r * 0.11), torsoD * 0.44);
      const slitHalo = box(torsoW * (0.56 - r * 0.07), 0.055, 0.036, bodyGlowHaloMat, 0, torsoH * (0.42 - r * 0.11), torsoD * 0.45);
      torso.add(slit, slitHalo);
    }
  }

  for (let s = 0; s < 4; s++) {
    const sy = torsoH * (0.5 - s * 0.13);
    const sz = -torsoD * (0.44 - s * 0.015);
    const nodeR = 0.034 - s * 0.004;
    const spineNode = new THREE.Mesh(geoSphere(nodeR, 6, 5), bodyGlowCoreMat);
    spineNode.position.set(0, sy, sz);
    const spineHalo = new THREE.Mesh(geoSphere(nodeR * 1.9, 6, 5), bodyGlowHaloMat);
    spineHalo.position.set(0, sy, sz - 0.01);
    torso.add(spineNode, spineHalo);
  }

  [-1, 1].forEach((side) => {
    const sh = new THREE.Mesh(geoSphere(torsoW * 0.24, 7, 6), armorMat);
    sh.scale.set(1.15, 0.78, 0.92);
    sh.position.set(side * (torsoW * 0.54), torsoH * 0.52, 0.02);
    torso.add(sh);
    const shNode = new THREE.Mesh(geoSphere(0.032, 6, 5), bodyGlowCoreMat);
    shNode.position.set(side * (torsoW * 0.58), torsoH * 0.57, 0.08);
    const shGlow = new THREE.Mesh(geoSphere(0.062, 6, 5), bodyGlowHaloMat);
    shGlow.position.set(side * (torsoW * 0.58), torsoH * 0.57, 0.08);
    torso.add(shNode, shGlow);
    if (!isShadowStalker) {
      const collarBone = new THREE.Mesh(geoCyl(0.015, 0.012, torsoW * 0.34, 5), stainedBoneMat);
      collarBone.rotation.z = Math.PI / 2 - side * 0.18;
      collarBone.position.set(side * torsoW * 0.26, torsoH * 0.56, torsoD * 0.36);
      torso.add(collarBone);
    }
  });

  // 2. Sculpted Horror Skull/Head + Hinged Articulated Jaw (castShadow = false to halve shadow pass draw calls)
  const headR = 0.19 * headScale;
  const headGeo = geoSphere(headR, 10, 8);
  const headX = 0;
  const headY = torsoH * 0.86 + (typeKey === 'leaper' ? -0.05 : 0.02);
  const headZ = typeKey === 'leaper' ? 0.16 : typeKey === 'sprinter' ? 0.12 : 0.06;
  const head = new THREE.Mesh(headGeo, hullMat);
  head.scale.set(0.86, 1.14, 0.96);
  head.position.set(headX, headY, headZ);
  head.castShadow = false;
  head.userData.isHead = true;
  torso.add(head);

  const browRidge = box(headR * 1.48, headR * 0.24, headR * 0.42, hullMat, 0, headR * 0.28, headR * 0.72);
  browRidge.userData.isHead = true;
  const noseBridge = new THREE.Mesh(geoCone(headR * 0.14, headR * 0.38, 4), hullMat);
  noseBridge.position.set(0, -headR * 0.06, headR * 0.92);
  noseBridge.rotation.x = Math.PI * 0.42;
  noseBridge.userData.isHead = true;
  const noseCavity = box(headR * 0.18, headR * 0.16, headR * 0.1, socketMat, 0, -headR * 0.18, headR * 0.9);
  noseCavity.userData.isHead = true;
  head.add(browRidge, noseBridge, noseCavity);

  [-1, 1].forEach((side) => {
    const cheek = new THREE.Mesh(geoSphere(headR * 0.28, 7, 6), hullMat);
    cheek.scale.set(0.8, 0.65, 0.75);
    cheek.position.set(side * headR * 0.56, -headR * 0.16, headR * 0.52);
    cheek.userData.isHead = true;
    head.add(cheek);

    const bruisedRim = new THREE.Mesh(geoSphere(headR * 0.29, 7, 6), coagulatedMat);
    bruisedRim.scale.set(1.08, 0.85, 0.32);
    bruisedRim.position.set(side * headR * 0.36, headR * 0.08, headR * 0.77);
    bruisedRim.userData.isHead = true;

    const socket = new THREE.Mesh(geoSphere(headR * 0.23, 7, 6), socketMat);
    socket.scale.set(1.02, 0.78, 0.52);
    socket.position.set(side * headR * 0.36, headR * 0.08, headR * 0.83);
    socket.userData.isHead = true;

    const pupilR = headR * (cfg.isBoss ? 0.125 : 0.095);
    const pupil = new THREE.Mesh(geoSphere(pupilR, 7, 6), eyeGlintMat);
    pupil.position.set(side * headR * 0.36, headR * 0.08, headR * 0.93);
    pupil.userData.isHead = true;
    const eyeHalo = new THREE.Mesh(geoSphere(pupilR * 1.55, 7, 6), eyeHaloMat);
    eyeHalo.scale.set(1.1, 0.9, 0.5);
    eyeHalo.position.set(side * headR * 0.36, headR * 0.08, headR * 0.95);
    eyeHalo.userData.isHead = true;
    head.add(bruisedRim, socket, pupil, eyeHalo);

    if (!isShadowStalker) {
      const tear = box(headR * 0.07, headR * 0.42, headR * 0.05, freshBloodMat, side * headR * 0.36, -headR * 0.16, headR * 0.82);
      tear.userData.isHead = true;
      head.add(tear);
    }
  });

  const upperMouth = box(headR * 0.86, headR * 0.42, headR * 0.44, socketMat, 0, -headR * 0.46, headR * 0.58);
  upperMouth.userData.isHead = true;
  head.add(upperMouth);
  for (let f = 0; f < 4; f++) {
    const fx = (-0.32 + f * 0.215) * headR;
    const fang = new THREE.Mesh(geoCone(headR * 0.065, headR * 0.22, 4), isShadowStalker ? socketMat : stainedBoneMat);
    fang.rotation.x = Math.PI;
    fang.position.set(fx, -headR * 0.44, headR * 0.82);
    fang.userData.isHead = true;
    head.add(fang);
  }

  const jawY = -headR * 0.52;
  const jawZ = headR * 0.18;
  const jawMesh = new THREE.Group();
  jawMesh.position.set(0, jawY, jawZ);
  jawMesh.userData.isHead = true;
  const jawBone = box(headR * 0.94, headR * 0.34, headR * 0.84, hullMat, 0, -headR * 0.18, headR * 0.32);
  jawBone.userData.isHead = true;
  jawMesh.add(jawBone);
  if (!isShadowStalker) {
    for (let f = 0; f < 4; f++) {
      const fx = (-0.28 + f * 0.19) * headR;
      const tooth = new THREE.Mesh(geoCone(headR * 0.055, headR * 0.18, 4), stainedBoneMat);
      tooth.position.set(fx, 0.01, headR * 0.64);
      tooth.userData.isHead = true;
      jawMesh.add(tooth);
    }
    const bloodChin = box(headR * 0.72, headR * 0.26, headR * 0.24, freshBloodMat, 0, -headR * 0.28, headR * 0.64);
    bloodChin.userData.isHead = true;
    const goreDripL = new THREE.Mesh(geoCyl(0.01, 0.005, headR * 0.42, 4), freshBloodMat);
    goreDripL.position.set(-headR * 0.18, -headR * 0.46, headR * 0.68);
    const goreDripR = new THREE.Mesh(geoCyl(0.009, 0.004, headR * 0.34, 4), freshBloodMat);
    goreDripR.position.set(headR * 0.22, -headR * 0.42, headR * 0.66);
    jawMesh.add(bloodChin, goreDripL, goreDripR);
  }
  head.add(jawMesh);

  if (!cfg.isBoss && typeKey !== 'healer' && !isShadowStalker) {
    for (let h = 0; h < 4; h++) {
      const tuft = box(headR * 0.36, headR * 0.16, headR * 0.56, darkHairMat);
      tuft.position.set(((h % 2) * 2 - 1) * headR * 0.36, headR * 0.86 - (h > 1 ? headR * 0.22 : 0), -headR * 0.26);
      tuft.rotation.set(-0.22, 0, ((h % 2) * 2 - 1) * 0.32);
      tuft.userData.isHead = true;
      head.add(tuft);
    }
  }

  // 3. Articulated Multi-Jointed Undead Arms
  const buildUndeadArm = (isLeft: boolean) => {
    const side = isLeft ? -1 : 1;
    const arm = new THREE.Group();
    arm.position.set(side * armX, torsoH * 0.46, 0.06);

    const upper = new THREE.Mesh(geoCyl(armThick * 0.94, armThick * 0.72, armLen * 0.46, 7), armorMat);
    upper.position.y = -armLen * 0.22;
    const tornCuff = new THREE.Mesh(geoCyl(armThick * 0.86, armThick * 0.96, 0.08, 6), darkRagMat);
    tornCuff.position.y = -armLen * 0.42;

    const forearm = new THREE.Group();
    forearm.position.set(0, -armLen * 0.45, 0);

    const elbow = new THREE.Mesh(geoSphere(armThick * 0.72, 6, 5), hullMat);
    const lowerArm = new THREE.Mesh(geoCyl(armThick * 0.68, armThick * 0.48, armLen * 0.46, 7), hullMat);
    lowerArm.position.y = -armLen * 0.23;
    const bloodSleeve = new THREE.Mesh(
      geoCyl(armThick * 0.58, armThick * 0.52, armLen * 0.22, 6),
      isShadowStalker ? socketMat : freshBloodMat
    );
    bloodSleeve.position.y = -armLen * 0.36;

    const hand = box(armThick * 1.15, armThick * 1.18, armThick * 0.52, isShadowStalker ? socketMat : freshBloodMat, 0, -armLen * 0.49, 0.02);
    [-0.036, -0.012, 0.012, 0.036].forEach((fx, idx) => {
      const claw = new THREE.Mesh(
        geoCone(0.011, idx === 1 || idx === 2 ? 0.14 : 0.115, 4),
        isShadowStalker ? socketMat : freshBloodMat
      );
      claw.position.set(fx, -armThick * 1.05, 0.018);
      claw.rotation.x = Math.PI + 0.34;
      claw.rotation.z = fx * 2.2;
      hand.add(claw);
    });

    const armVein = box(0.018, armLen * 0.34, 0.018, bodyGlowCoreMat, side * armThick * 0.42, -armLen * 0.24, armThick * 0.34);
    const armVeinHalo = box(0.036, armLen * 0.36, 0.032, bodyGlowHaloMat, side * armThick * 0.44, -armLen * 0.24, armThick * 0.36);
    forearm.add(elbow, lowerArm, bloodSleeve, armVein, armVeinHalo, hand);
    arm.add(upper, tornCuff, forearm);
    return { arm, forearm };
  };
  const leftArmRig = buildUndeadArm(true);
  const rightArmRig = buildUndeadArm(false);
  const leftArm = leftArmRig.arm;
  const rightArm = rightArmRig.arm;
  const leftForearm = leftArmRig.forearm;
  const rightForearm = rightArmRig.forearm;
  torso.add(leftArm, rightArm);

  // 4. Articulated Multi-Jointed Shambling Legs
  const buildUndeadLeg = (isLeft: boolean) => {
    const side = isLeft ? -1 : 1;
    const leg = new THREE.Group();
    leg.position.set(side * legX, 0.88, 0);

    const hip = new THREE.Mesh(geoSphere(legThick * 0.92, 6, 5), darkRagMat);
    const thigh = new THREE.Mesh(geoCyl(legThick * 0.98, legThick * 0.78, legLen * 0.48, 7), darkRagMat);
    thigh.position.y = -legLen * 0.24;

    const shin = new THREE.Group();
    shin.position.set(0, -legLen * 0.48, 0);

    const knee = new THREE.Mesh(geoSphere(legThick * 0.76, 6, 5), isShadowStalker ? socketMat : hullMat);
    const calf = new THREE.Mesh(geoCyl(legThick * 0.74, legThick * 0.56, legLen * 0.46, 7), hullMat);
    calf.position.y = -legLen * 0.23;
    const shinWound = box(legThick * 0.55, legLen * 0.2, legThick * 0.42, freshBloodMat, 0, -legLen * 0.16, legThick * 0.45);
    const boot = box(legThick * 1.38, 0.11, legThick * 2.15, darkLeatherMat, 0, -legLen * 0.46, 0.048);

    shin.add(knee, calf, shinWound, boot);
    leg.add(hip, thigh, shin);
    return { leg, shin };
  };
  const leftLegRig = buildUndeadLeg(true);
  const rightLegRig = buildUndeadLeg(false);
  const leftLeg = leftLegRig.leg;
  const rightLeg = rightLegRig.leg;
  const leftShin = leftLegRig.shin;
  const rightShin = rightLegRig.shin;
  group.add(leftLeg, rightLeg);

  // 5. Archetype-Specific Terrifying Horror Silhouette Details + animated extra specs
  const extras: ZombieExtraSacSpec[] = [];
  if (typeKey === 'shambler') {
    const bandage = box(torsoW * 1.02, 0.11, torsoD * 0.98, paleClothMat, 0, torsoH * 0.36, 0);
    bandage.rotation.z = 0.28;
    torso.add(bandage);
    const cuff = new THREE.Mesh(geoTorus(armThick * 0.78, 0.018, 5, 8), rustedIronMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -armLen * 0.4;
    const chainLink = box(0.024, 0.16, 0.024, rustedIronMat, 0, -armLen * 0.48, -0.05);
    rightForearm.add(cuff, chainLink);
  } else if (typeKey === 'sprinter') {
    for (let v = 0; v < 5; v++) {
      const h = 0.22 - v * 0.02;
      const vertebra = new THREE.Mesh(geoCone(0.032, h, 5), stainedBoneMat);
      vertebra.position.set(0, torsoH * 0.52 - v * 0.13, -torsoD * 0.48);
      vertebra.rotation.x = -0.95;
      const tipGlow = new THREE.Mesh(geoSphere(0.024, 5, 4), bodyGlowCoreMat);
      tipGlow.position.set(0, h * 0.48, 0);
      vertebra.add(tipGlow);
      torso.add(vertebra);
    }
    [leftForearm, rightForearm].forEach((fa) => {
      const bloodTalon = new THREE.Mesh(geoCone(0.022, 0.28, 4), freshBloodMat);
      bloodTalon.position.set(0, -armLen * 0.56, 0.04);
      bloodTalon.rotation.x = Math.PI + 0.3;
      const talonGlow = new THREE.Mesh(geoCone(0.012, 0.11, 4), bodyGlowCoreMat);
      talonGlow.position.set(0, -armLen * 0.66, 0.075);
      talonGlow.rotation.x = Math.PI + 0.3;
      fa.add(bloodTalon, talonGlow);
    });
  } else if (typeKey === 'spitter') {
    [
      [-0.34, torsoH * 0.34, 0.18, 0.16],
      [0.34, torsoH * 0.28, 0.16, 0.15],
      [-0.22, torsoH * 0.2, -0.32, 0.18],
      [0.24, torsoH * 0.16, -0.28, 0.17],
      [0, torsoH * 0.58, 0.24, 0.13],
    ].forEach(([sx, sy, sz, sr]) => {
      extras.push({ kind: 'spitter_sac', parent: 'torso', x: sx, y: sy, z: sz, r: sr, bodyHex: glowPal.body });
    });
  } else if (typeKey === 'healer') {
    const gauzeWrap = new THREE.Mesh(geoSphere(headR * 1.03, 10, 8), paleClothMat);
    gauzeWrap.scale.set(0.89, 1.15, 0.99);
    gauzeWrap.userData.isHead = true;
    const eyeBleed = box(headR * 1.15, headR * 0.22, headR * 0.24, freshBloodMat, 0, headR * 0.08, headR * 0.88);
    eyeBleed.userData.isHead = true;
    const mouthBleed = box(headR * 0.62, headR * 0.28, headR * 0.22, coagulatedMat, 0, -headR * 0.44, headR * 0.86);
    mouthBleed.userData.isHead = true;
    const capBase = box(headR * 1.5, headR * 0.42, headR * 0.36, paleClothMat, 0, headR * 1.2, -headR * 0.16);
    capBase.add(
      box(headR * 0.16, headR * 0.28, headR * 0.06, freshBloodMat, 0, 0, headR * 0.19),
      box(headR * 0.34, headR * 0.12, headR * 0.06, freshBloodMat, 0, 0, headR * 0.19)
    );
    capBase.userData.isHead = true;
    head.add(gauzeWrap, eyeBleed, mouthBleed, capBase);
    [-1, 1].forEach((side) => {
      const nurseEye = new THREE.Mesh(geoSphere(headR * 0.105, 7, 6), eyeGlintMat);
      nurseEye.position.set(side * headR * 0.34, headR * 0.08, headR * 1.02);
      nurseEye.userData.isHead = true;
      const nurseHalo = new THREE.Mesh(geoSphere(headR * 0.21, 7, 6), eyeHaloMat);
      nurseHalo.scale.set(1.1, 0.9, 0.5);
      nurseHalo.position.set(side * headR * 0.34, headR * 0.08, headR * 1.03);
      nurseHalo.userData.isHead = true;
      head.add(nurseEye, nurseHalo);
    });

    const sawHandle = new THREE.Mesh(geoCyl(0.022, 0.022, 0.16, 6), darkLeatherMat);
    sawHandle.position.set(0, -armLen * 0.52, 0.06);
    sawHandle.rotation.x = Math.PI / 2;
    const sawBlade = box(0.018, 0.065, 0.44, ironEdgeMat, 0, -armLen * 0.52, 0.3);
    const sawBlood = box(0.022, 0.032, 0.28, freshBloodMat, 0, -armLen * 0.54, 0.36);
    rightForearm.add(sawHandle, sawBlade, sawBlood);

    extras.push({ kind: 'healer_cross', parent: 'group', x: 0, y: 2.48, z: 0, r: 0.22 });
    extras.push({ kind: 'healer_aura', parent: 'group', x: 0, y: 0.035, z: 0, r: 1.22 });
  } else if (typeKey === 'leaper') {
    for (let f = 0; f < 5; f++) {
      const h = 0.36 - f * 0.03;
      const spine = new THREE.Mesh(geoCone(0.036, h, 4), socketMat);
      spine.position.set(0, torsoH * 0.52 - f * 0.13, -torsoD * 0.52);
      spine.rotation.x = -1.0;
      const spineTip = new THREE.Mesh(geoCone(0.018, h * 0.35, 4), bodyGlowCoreMat);
      spineTip.position.set(0, h * 0.34, 0);
      spine.add(spineTip);
      torso.add(spine);
    }
    [leftForearm, rightForearm].forEach((fa) => {
      const scythe = new THREE.Mesh(geoCone(0.028, 0.48, 4), socketMat);
      scythe.position.set(0, -armLen * 0.62, 0.08);
      scythe.rotation.x = Math.PI + 0.42;
      const tipGlow = new THREE.Mesh(geoCone(0.017, 0.18, 4), bodyGlowCoreMat);
      tipGlow.position.set(0, -armLen * 0.78, 0.14);
      tipGlow.rotation.x = Math.PI + 0.42;
      fa.add(scythe, tipGlow);
    });
  } else if (typeKey === 'tank') {
    const apron = box(torsoW * 0.94, torsoH * 1.12, 0.06, coagulatedMat, 0, torsoH * 0.1, torsoD * 0.5);
    const apronGore = box(torsoW * 0.72, torsoH * 0.72, 0.07, freshBloodMat, 0.04, torsoH * 0.04, torsoD * 0.505);
    const chestCrack = box(torsoW * 0.42, 0.045, 0.035, bodyGlowCoreMat, 0, torsoH * 0.3, torsoD * 0.545);
    chestCrack.rotation.z = 0.24;
    const chestCrack2 = box(torsoW * 0.34, 0.036, 0.035, bodyGlowCoreMat, 0.04, torsoH * 0.14, torsoD * 0.545);
    chestCrack2.rotation.z = -0.32;
    const crackGlow = new THREE.Mesh(geoSphere(0.18, 7, 5), bodyGlowHaloMat);
    crackGlow.scale.set(1.4, 1.1, 0.4);
    crackGlow.position.set(0, torsoH * 0.22, torsoD * 0.55);
    torso.add(apron, apronGore, chestCrack, chestCrack2, crackGlow);
    for (let c = 0; c < 6; c++) {
      const t = c / 5;
      const link = new THREE.Mesh(geoTorus(0.052, 0.015, 5, 6), rustedIronMat);
      link.position.set((-0.42 + t * 0.84) * torsoW, (0.52 - t * 0.56) * torsoH, torsoD * 0.54);
      link.rotation.y = (c % 2) * (Math.PI / 2);
      torso.add(link);
    }
    [-1, 1].forEach((side) => {
      const ironPad = box(0.34, 0.24, 0.4, rustedIronMat, side * (torsoW * 0.58), torsoH * 0.52, 0);
      ironPad.rotation.z = -side * 0.28;
      const hook = new THREE.Mesh(geoTorus(0.085, 0.02, 5, 8, Math.PI * 1.35), ironEdgeMat);
      hook.position.set(side * (torsoW * 0.62), torsoH * 0.68, 0.04);
      hook.rotation.z = side * 0.6;
      torso.add(ironPad, hook);
    });
    [leftForearm, rightForearm].forEach((fa) => {
      const blade = box(0.055, 0.58, 0.2, rustedIronMat, 0, -armLen * 0.48, 0.14);
      const sharpBlood = box(0.062, 0.48, 0.045, freshBloodMat, 0, -armLen * 0.5, 0.235);
      const hotEdge = box(0.028, 0.44, 0.025, bodyGlowCoreMat, 0, -armLen * 0.5, 0.258);
      fa.add(blade, sharpBlood, hotEdge);
    });
  } else if (cfg.isBoss) {
    if (cfg.bossStyle === 'overlord') {
      const cageTop = new THREE.Mesh(geoTorus(headR * 1.32, 0.026, 6, 10), rustedIronMat);
      cageTop.rotation.x = Math.PI / 2;
      cageTop.position.set(0, headR * 0.78, 0);
      const cageBot = new THREE.Mesh(geoTorus(headR * 1.24, 0.024, 6, 10), rustedIronMat);
      cageBot.rotation.x = Math.PI / 2;
      cageBot.position.set(0, -headR * 0.76, 0);
      head.add(cageTop, cageBot);
      for (let b = 0; b < 7; b++) {
        const a = (b / 7) * Math.PI * 2;
        const bar = new THREE.Mesh(geoCyl(0.015, 0.015, headR * 2.15, 5), rustedIronMat);
        bar.position.set(Math.cos(a) * headR * 1.26, 0, Math.sin(a) * headR * 1.26);
        head.add(bar);
      }
      [-1, 1].forEach((side) => {
        const spike = new THREE.Mesh(geoCone(0.058, 0.56, 5), rustedIronMat);
        spike.position.set(side * 0.26 * headScale, headR * 1.28, 0.02);
        spike.rotation.set(0.18, 0, -side * 0.44);
        head.add(spike);
        extras.push({
          kind: 'overlord_brazier',
          parent: 'torso',
          x: side * 0.64,
          y: torsoH * 0.62,
          z: 0,
          r: 0.19,
          eyeHex: glowPal.eye,
          bodyHex: glowPal.body,
        });
      });
    } else if (cfg.bossStyle === 'necromancer') {
      const beak = new THREE.Mesh(geoCone(headR * 0.38, headR * 1.55, 7), paleClothMat);
      beak.rotation.x = Math.PI / 2 + 0.22;
      beak.position.set(0, -headR * 0.14, headR * 1.32);
      beak.userData.isHead = true;
      const beakBlood = new THREE.Mesh(geoCone(headR * 0.2, headR * 0.52, 6), freshBloodMat);
      beakBlood.rotation.x = Math.PI / 2 + 0.22;
      beakBlood.position.set(0, -headR * 0.25, headR * 1.82);
      beakBlood.userData.isHead = true;
      const hood = new THREE.Mesh(geoCone(headR * 1.62, headR * 2.05, 8), darkRagMat);
      hood.position.set(0, headR * 0.56, -headR * 0.18);
      head.add(beak, beakBlood, hood);
      [-1, 1].forEach((side) => {
        const lens = new THREE.Mesh(geoSphere(headR * 0.16, 7, 6), eyeGlintMat);
        lens.scale.set(1.05, 0.9, 0.55);
        lens.position.set(side * headR * 0.38, headR * 0.12, headR * 1.0);
        lens.userData.isHead = true;
        const lensHalo = new THREE.Mesh(geoSphere(headR * 0.29, 7, 6), eyeHaloMat);
        lensHalo.scale.set(1.1, 0.95, 0.5);
        lensHalo.position.set(side * headR * 0.38, headR * 0.12, headR * 1.02);
        lensHalo.userData.isHead = true;
        head.add(lens, lensHalo);
      });
      for (let r = -2; r <= 2; r++) {
        const bone = new THREE.Mesh(geoCone(0.025, 0.22, 5), stainedBoneMat);
        bone.position.set(r * 0.14, torsoH * 0.58, torsoD * 0.42);
        bone.rotation.x = 0.45;
        const runeGem = new THREE.Mesh(geoSphere(0.028, 5, 4), bodyGlowCoreMat);
        runeGem.position.set(r * 0.14, torsoH * 0.54, torsoD * 0.47);
        torso.add(bone, runeGem);
      }
      for (let o = 0; o < 3; o++) {
        const a = (o / 3) * Math.PI * 2;
        extras.push({
          kind: 'necro_wisp',
          parent: 'group',
          x: Math.cos(a) * 0.9,
          y: 1.88,
          z: Math.sin(a) * 0.9,
          r: 0.11,
        });
      }
    } else {
      const pyramidHelm = new THREE.Mesh(geoCone(headR * 2.15, headR * 3.1, 4), rustedIronMat);
      pyramidHelm.rotation.y = Math.PI / 4;
      pyramidHelm.position.set(0, headR * 0.46, headR * 0.14);
      pyramidHelm.userData.isHead = true;
      const helmBlood = box(headR * 0.42, headR * 1.45, headR * 0.08, freshBloodMat, 0, headR * 0.22, headR * 1.12);
      helmBlood.rotation.x = -0.34;
      helmBlood.userData.isHead = true;
      head.add(pyramidHelm, helmBlood);
      [-1, 1].forEach((side) => {
        const slitEye = box(headR * 0.36, headR * 0.1, headR * 0.08, eyeGlintMat, side * headR * 0.36, headR * 0.18, headR * 1.18);
        slitEye.rotation.x = -0.34;
        slitEye.rotation.z = -side * 0.16;
        slitEye.userData.isHead = true;
        const slitHalo = box(headR * 0.54, headR * 0.22, headR * 0.1, eyeHaloMat, side * headR * 0.36, headR * 0.18, headR * 1.2);
        slitHalo.rotation.x = -0.34;
        slitHalo.rotation.z = -side * 0.16;
        slitHalo.userData.isHead = true;
        head.add(slitEye, slitHalo);
      });
      [-1, 1].forEach((side) => {
        const shackle = box(0.26, 0.24, 0.46, rustedIronMat, side * 0.62, torsoH * 0.6, 0.04);
        torso.add(shackle);
      });
      [leftForearm, rightForearm].forEach((fa) => {
        const cleaver = box(0.06, 0.94, 0.24, rustedIronMat, 0, -armLen * 0.52, 0.16);
        const bloodEdge = box(0.066, 0.78, 0.05, freshBloodMat, 0, -armLen * 0.56, 0.27);
        const glowRune = box(0.032, 0.72, 0.025, bodyGlowCoreMat, 0, -armLen * 0.56, 0.295);
        fa.add(cleaver, bloodEdge, glowRune);
      });
    }
  }

  if (frostFlag === 5 && !isShadowStalker) {
    const frost = box(torsoW * 0.82, 0.06, torsoD * 0.82, stainedBoneMat, 0, torsoH * 0.6, 0);
    torso.add(frost);
  }

  const boneSkip = new Set<THREE.Object3D>([
    torso,
    head,
    jawMesh,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
  ]);
  const dynamicMatSlots = new Map<THREE.Material, string>([
    [hullMat, 'hull'],
    [armorMat, 'armor'],
  ]);
  const dynamicMatLookup: Record<string, THREE.Material> = {
    hull: hullMat,
    armor: armorMat,
  };
  const cachePrefix = `zbone:${typeKey}:${frostFlag}`;
  const bones = {
    torso: bakeRigidBoneStaticMeshes(torso, boneSkip, `${cachePrefix}:torso`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    head: bakeRigidBoneStaticMeshes(head, boneSkip, `${cachePrefix}:head`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    jaw: bakeRigidBoneStaticMeshes(jawMesh, boneSkip, `${cachePrefix}:jaw`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    lArm: bakeRigidBoneStaticMeshes(leftArm, boneSkip, `${cachePrefix}:lArm`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    rArm: bakeRigidBoneStaticMeshes(rightArm, boneSkip, `${cachePrefix}:rArm`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    lFore: bakeRigidBoneStaticMeshes(leftForearm, boneSkip, `${cachePrefix}:lFore`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    rFore: bakeRigidBoneStaticMeshes(rightForearm, boneSkip, `${cachePrefix}:rFore`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    lLeg: bakeRigidBoneStaticMeshes(leftLeg, boneSkip, `${cachePrefix}:lLeg`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    rLeg: bakeRigidBoneStaticMeshes(rightLeg, boneSkip, `${cachePrefix}:rLeg`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    lShin: bakeRigidBoneStaticMeshes(leftShin, boneSkip, `${cachePrefix}:lShin`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
    rShin: bakeRigidBoneStaticMeshes(rightShin, boneSkip, `${cachePrefix}:rShin`, dynamicMatSlots, dynamicMatLookup, vertexColorMap),
  };

  const blueprint: ZombieBlueprint = {
    scale: cfg.scale,
    isBoss: !!cfg.isBoss,
    torsoTilt,
    armX,
    torsoH,
    armLen,
    legX,
    legLen,
    headR,
    headX,
    headY,
    headZ,
    jawY,
    jawZ,
    hullMat,
    armorMat,
    headGeo,
    bones,
    extras,
    poolStageKey: frostFlag,
  };
  ZOMBIE_BLUEPRINT_CACHE.set(bpKey, blueprint);
  return instantiateZombieFromBlueprint(blueprint, typeKey);
}

interface BakedBoneMeshEntry {
  geo: THREE.BufferGeometry;
  sharedMat: THREE.Material | null;
  dynamicSlot: string | null;
  castShadow: boolean;
  isHead: boolean;
}

interface VertexColorMergeSpec {
  bucketKey: string;
  mat: THREE.Material;
  colorHex: number;
}

const BAKED_BONE_CACHE = new Map<string, BakedBoneMeshEntry[]>();
const _bakeInvBone = new THREE.Matrix4();
const _bakeRelMat = new THREE.Matrix4();
const _bakeTmpColor = new THREE.Color();

function normalizeGeoForBoneMerge(
  src: THREE.BufferGeometry,
  relMatrix: THREE.Matrix4,
  vertexColorHex?: number
): THREE.BufferGeometry | null {
  const posAttr = src.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      g.deleteAttribute(attrName);
    }
  }
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  }
  if (vertexColorHex !== undefined) {
    const vCount = g.getAttribute('position').count;
    _bakeTmpColor.setHex(vertexColorHex);
    const cols = new Float32Array(vCount * 3);
    const r = _bakeTmpColor.r;
    const gr = _bakeTmpColor.g;
    const b = _bakeTmpColor.b;
    for (let i = 0; i < vCount; i++) {
      const o = i * 3;
      cols[o] = r;
      cols[o + 1] = gr;
      cols[o + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  g.applyMatrix4(relMatrix);
  return g;
}

function bakeRigidBoneStaticMeshes(
  bone: THREE.Object3D,
  skipRoots: Set<THREE.Object3D>,
  cacheKey: string,
  dynamicMatSlots: Map<THREE.Material, string>,
  dynamicMatLookup: Record<string, THREE.Material>,
  vertexColorMap?: Map<THREE.Material, VertexColorMergeSpec>
): BakedBoneMeshEntry[] {
  const staticChildren: THREE.Object3D[] = [];
  for (let i = 0; i < bone.children.length; i++) {
    const ch = bone.children[i];
    if (!skipRoots.has(ch)) {
      staticChildren.push(ch);
    }
  }
  if (staticChildren.length === 0) return [];

  const cached = BAKED_BONE_CACHE.get(cacheKey);
  if (cached) {
    for (let i = 0; i < staticChildren.length; i++) {
      bone.remove(staticChildren[i]);
    }
    for (let i = 0; i < cached.length; i++) {
      const entry = cached[i];
      const mat = entry.dynamicSlot ? dynamicMatLookup[entry.dynamicSlot] : entry.sharedMat;
      if (!mat) continue;
      const mergedMesh = new THREE.Mesh(entry.geo, mat);
      mergedMesh.castShadow = entry.castShadow;
      if (entry.isHead) mergedMesh.userData.isHead = true;
      bone.add(mergedMesh);
    }
    return cached;
  }

  bone.updateMatrixWorld(true);
  _bakeInvBone.copy(bone.matrixWorld).invert();

  const buckets = new Map<
    string,
    {
      geos: THREE.BufferGeometry[];
      sharedMat: THREE.Material | null;
      dynamicSlot: string | null;
      castShadow: boolean;
      isHead: boolean;
    }
  >();

  let hasUnsupported = false;
  const collect = (node: THREE.Object3D): void => {
    if (skipRoots.has(node)) return;
    if ((node as THREE.Sprite).isSprite || (node as THREE.Line).isLine || (node as THREE.LineSegments).isLineSegments) {
      hasUnsupported = true;
      return;
    }
    if ((node as THREE.Mesh).isMesh) {
      const mesh = node as THREE.Mesh;
      if (Array.isArray(mesh.material) || !mesh.geometry) {
        hasUnsupported = true;
        return;
      }
      const mat = mesh.material;
      const dynSlot = dynamicMatSlots.get(mat) ?? null;
      const vcSpec = !dynSlot && vertexColorMap ? vertexColorMap.get(mat) : undefined;
      const key = vcSpec
        ? `${vcSpec.bucketKey}|${mesh.castShadow ? 1 : 0}|${mesh.userData.isHead ? 1 : 0}`
        : `${dynSlot ? `dyn:${dynSlot}` : `mat:${mat.uuid}`}|${mesh.castShadow ? 1 : 0}|${mesh.userData.isHead ? 1 : 0}`;
      _bakeRelMat.multiplyMatrices(_bakeInvBone, mesh.matrixWorld);
      const normGeo = normalizeGeoForBoneMerge(mesh.geometry, _bakeRelMat, vcSpec?.colorHex);
      if (normGeo) {
        let b = buckets.get(key);
        if (!b) {
          b = {
            geos: [],
            sharedMat: dynSlot ? null : vcSpec ? vcSpec.mat : mat,
            dynamicSlot: dynSlot,
            castShadow: mesh.castShadow,
            isHead: Boolean(mesh.userData.isHead),
          };
          buckets.set(key, b);
        }
        b.geos.push(normGeo);
      }
    }
    for (let i = 0; i < node.children.length; i++) {
      collect(node.children[i]);
    }
  };

  for (let i = 0; i < staticChildren.length; i++) {
    collect(staticChildren[i]);
  }
  if (hasUnsupported || buckets.size === 0) {
    for (const b of buckets.values()) {
      for (let i = 0; i < b.geos.length; i++) b.geos[i].dispose();
    }
    return [];
  }

  const entries: BakedBoneMeshEntry[] = [];
  for (const b of buckets.values()) {
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (b.geos.length > 1) {
      for (let i = 0; i < b.geos.length; i++) b.geos[i].dispose();
    }
    if (!merged) continue;
    merged.computeBoundingSphere();
    SHARED_GEOS.add(merged);
    entries.push({
      geo: merged,
      sharedMat: b.sharedMat,
      dynamicSlot: b.dynamicSlot,
      castShadow: b.castShadow,
      isHead: b.isHead,
    });
  }

  if (entries.length === 0) return [];
  BAKED_BONE_CACHE.set(cacheKey, entries);

  for (let i = 0; i < staticChildren.length; i++) {
    bone.remove(staticChildren[i]);
  }
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const mat = entry.dynamicSlot ? dynamicMatLookup[entry.dynamicSlot] : entry.sharedMat;
    if (!mat) continue;
    const mergedMesh = new THREE.Mesh(entry.geo, mat);
    mergedMesh.castShadow = entry.castShadow;
    if (entry.isHead) mergedMesh.userData.isHead = true;
    bone.add(mergedMesh);
  }
  return entries;
}

export function createPickupModel(type: 'medkit' | 'rapid' | 'instakill' | 'double' | 'nuke' | 'ammo' | 'loot'): THREE.Group {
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
    case 'loot':
      // Fallback crate; engine swaps in Kenney cardboardBoxClosed GLB (CC0) when it loads.
      g.add(box(0.72, 0.52, 0.72, getSharedMat('pk:loot', () => new THREE.MeshStandardMaterial({ color: 0x9a7b4f, roughness: 0.9 }))));
      g.add(box(0.74, 0.08, 0.74, darkMetalMat, 0, 0.24, 0));
      g.add(createBloomHalo(BLOOM_TEXTURES.amber, 1.4, 0.5));
      break;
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
    ? new THREE.MeshBasicMaterial({ color: 0x4c7c66, transparent: true, opacity: 0.5 })
    : getSharedMat('mat:mine_iron', () => new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.68, metalness: 0.68 }));
  const armorMat = isGhost
    ? baseMat
    : getSharedMat('mat:mine_rust', () => new THREE.MeshStandardMaterial({ color: 0x35312c, roughness: 0.76, metalness: 0.55 }));
  const coreMat = isGhost
    ? baseMat
    : getSharedMat('mat:mine_core', () => new THREE.MeshBasicMaterial({ color: 0xb53434 }));

  const baseCyl = new THREE.Mesh(geoCyl(0.32, 0.37, 0.13, 10), baseMat);
  baseCyl.position.y = 0.065;
  g.add(baseCyl);
  const coreHousing = new THREE.Mesh(geoCyl(0.19, 0.22, 0.16, 10), armorMat);
  coreHousing.position.y = 0.1;
  g.add(coreHousing);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const lug = box(0.08, 0.06, 0.12, armorMat, Math.sin(a) * 0.27, 0.13, Math.cos(a) * 0.27);
    lug.rotation.y = a;
    g.add(lug);
  }
  const led = new THREE.Mesh(cacheGeo('mine:cap', () => new THREE.CylinderGeometry(0.045, 0.055, 0.03, 10)), coreMat);
  led.position.y = 0.165;
  g.add(led);
  return g;
}

export function createTurretMesh(isGhost = false): TurretRig {
  const group = new THREE.Group();
  const ghostMat = isGhost ? new THREE.MeshBasicMaterial({ color: 0x4c7c66, transparent: true, opacity: 0.5 }) : null;
  const hullMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_hull', () => new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 0.62, metalness: 0.72 }));
  const armorMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_armor', () => new THREE.MeshStandardMaterial({ color: 0x32383c, roughness: 0.58, metalness: 0.68 }));
  const barrelMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_barrel', () => new THREE.MeshStandardMaterial({ color: 0x181c1f, roughness: 0.48, metalness: 0.82 }));
  const amberGlow = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_amber', () => new THREE.MeshBasicMaterial({ color: 0xd9a85b }));
  const crimsonGlow = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_crimson', () => new THREE.MeshBasicMaterial({ color: 0xb53434 }));
  const chalkGlow = isGhost
    ? ghostMat!
    : getSharedMat('mat:turret_chalk', () => new THREE.MeshBasicMaterial({ color: 0xfff3d1 }));

  // Weathered Industrial 3-Leg Tripod
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(geoCyl(0.045, 0.06, 0.94, 8), hullMat);
    leg.position.set(Math.sin(a) * 0.28, 0.38, Math.cos(a) * 0.28);
    leg.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55);
    group.add(leg);
    const foot = box(0.16, 0.06, 0.16, armorMat, Math.sin(a) * 0.49, 0.03, Math.cos(a) * 0.49);
    foot.rotation.y = a;
    group.add(foot);
  }
  const hub = new THREE.Mesh(geoCyl(0.18, 0.23, 0.26, 8), armorMat);
  hub.position.y = 0.72;
  group.add(hub);

  const head = new THREE.Group();
  head.position.set(0, 0.96, 0);
  head.add(box(0.48, 0.32, 0.58, hullMat));
  const ammoPod = box(0.22, 0.26, 0.3, armorMat, -0.34, -0.02, 0.02);
  head.add(ammoPod);

  head.add(cyl(0.046, 0.046, 0.78, 8, barrelMat, -0.095, 0.03, 0.54));
  head.add(cyl(0.046, 0.046, 0.78, 8, barrelMat, 0.095, 0.03, 0.54));
  const shroud = box(0.3, 0.18, 0.16, armorMat, 0, 0.03, 0.76);
  head.add(shroud);

  const opticHousing = box(0.22, 0.11, 0.18, armorMat, 0, 0.21, 0.06);
  head.add(opticHousing);
  const statusLed = box(0.14, 0.055, 0.04, isGhost ? ghostMat! : crimsonGlow, 0, 0.21, 0.155);
  head.add(statusLed);

  const muzzleFlash = new THREE.Mesh(
    cacheGeo('turret:flash_cone', () => new THREE.ConeGeometry(0.14, 0.34, 8)),
    isGhost ? ghostMat! : chalkGlow
  );
  muzzleFlash.rotation.x = Math.PI / 2;
  if (!isGhost) {
    const outerFlash = new THREE.Mesh(
      cacheGeo('turret:flash_glow', () => new THREE.SphereGeometry(0.16, 8, 6)),
      amberGlow
    );
    outerFlash.scale.set(1.0, 1.0, 1.45);
    muzzleFlash.add(outerFlash);
  }
  muzzleFlash.position.set(0, 0.03, 1.02);
  muzzleFlash.visible = false;
  head.add(muzzleFlash);
  group.add(head);

  return { group, head, muzzleFlash, statusLed };
}

export function createBarricadeMesh(isGhost = false): BarricadeRig {
  const group = new THREE.Group();
  const ghostMat = isGhost ? new THREE.MeshBasicMaterial({ color: 0x4c7c66, transparent: true, opacity: 0.5 }) : null;
  const woodMat = isGhost ? ghostMat! : getSharedMat('mat:barricade_wood', () => new THREE.MeshStandardMaterial({ color: 0x7a5a38, roughness: 0.92 }));
  const darkWoodMat = isGhost ? ghostMat! : getSharedMat('mat:barricade_dark', () => new THREE.MeshStandardMaterial({ color: 0x54402a, roughness: 0.95 }));
  const steelMat = isGhost ? ghostMat! : getSharedMat('mat:barricade_steel', () => new THREE.MeshStandardMaterial({ color: 0x3a4147, roughness: 0.55, metalness: 0.7 }));
  // Plank wall 2.4m wide, 1.5m tall (clone of door/turret primitive style; no external model needed)
  for (let i = 0; i < 4; i++) {
    const plank = box(2.4, 0.3, 0.12, i % 2 ? darkWoodMat : woodMat, 0, 0.28 + i * 0.34, 0);
    plank.rotation.z = (i % 2 ? -1 : 1) * 0.02;
    group.add(plank);
  }
  for (const sx of [-1.05, 0, 1.05]) group.add(box(0.16, 1.55, 0.18, steelMat, sx, 0.78, -0.08));
  const braceL = box(0.12, 1.7, 0.1, darkWoodMat, -0.85, 0.7, 0.34);
  braceL.rotation.x = 0.62;
  const braceR = box(0.12, 1.7, 0.1, darkWoodMat, 0.85, 0.7, 0.34);
  braceR.rotation.x = 0.62;
  group.add(braceL, braceR);
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 1.78, 0);
  const hpBg = box(1.24, 0.1, 0.02, steelMat);
  const hpFill = new THREE.Mesh(geoBox(1.16, 0.065, 0.025), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  hpFill.position.set(0, 0, 0.005);
  hpBarGroup.add(hpBg, hpFill);
  group.add(hpBarGroup);
  return { group, hpBarFill: hpFill, hpBarGroup };
}

export function createHealingTurretMesh(isGhost = false): HealingTurretRig {
  const group = new THREE.Group();
  const ghostMat = isGhost ? new THREE.MeshBasicMaterial({ color: 0x4c7c66, transparent: true, opacity: 0.5 }) : null;
  const hullMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:heal_iron', () => new THREE.MeshStandardMaterial({ color: 0x262d2a, roughness: 0.72, metalness: 0.56 }));
  const armorMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:heal_tank', () => new THREE.MeshStandardMaterial({ color: 0x3b443e, roughness: 0.68, metalness: 0.48 }));
  const greenGlowMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:heal_lamp', () => new THREE.MeshBasicMaterial({ color: 0x7cb59a }));
  const crimsonTrimMat = isGhost
    ? ghostMat!
    : getSharedMat('mat:heal_cross', () => new THREE.MeshStandardMaterial({ color: 0x7d2323, roughness: 0.68, metalness: 0.15 }));
  const bubbleMat = getSharedMat('mat:heal_mist', () => new THREE.MeshBasicMaterial({
    color: 0x4c7c66,
    transparent: true,
    opacity: 0.085,
    side: THREE.FrontSide,
    depthWrite: false,
  }));
  const ringMat = getSharedMat('mat:heal_ring_horror', () => new THREE.MeshBasicMaterial({
    color: 0x628f79,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));

  // Weathered Military Field Triage Tripod Base (zero neon wireframes)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(geoCyl(0.042, 0.055, 0.92, 8), hullMat);
    leg.position.set(Math.sin(a) * 0.28, 0.38, Math.cos(a) * 0.28);
    leg.rotation.set(Math.cos(a) * 0.54, 0, -Math.sin(a) * 0.54);
    group.add(leg);

    const foot = box(0.16, 0.06, 0.16, armorMat, Math.sin(a) * 0.49, 0.03, Math.cos(a) * 0.49);
    foot.rotation.y = a;
    group.add(foot);
  }
  const hub = new THREE.Mesh(geoCyl(0.18, 0.22, 0.26, 10), armorMat);
  hub.position.y = 0.72;
  group.add(hub);

  // Pressurized Steel Antiseptic Mist Canister + Rotating Diffuser Nozzle Head
  const head = new THREE.Group();
  head.position.set(0, 0.98, 0);

  const pod = new THREE.Mesh(geoCyl(0.25, 0.27, 0.44, 12), armorMat);
  head.add(pod);
  const band = new THREE.Mesh(geoCyl(0.276, 0.276, 0.06, 12), hullMat);
  band.position.y = -0.1;
  head.add(band);

  // Iron Valve Cap & Exhaust Diffuser Rim
  const dome = new THREE.Mesh(geoCyl(0.16, 0.23, 0.16, 12), hullMat);
  dome.position.y = 0.28;
  head.add(dome);
  const tor = new THREE.Mesh(geoTorus(0.32, 0.022, 6, 16), hullMat);
  tor.rotation.x = Math.PI / 2;
  tor.position.y = 0.22;
  head.add(tor);

  // Weathered Field Medic Cross Plates
  const crossMeshes: THREE.Mesh[] = [];
  const addCross = (rx: number, ry: number, rz: number, px: number, py: number, pz: number) => {
    const cg = new THREE.Group();
    cg.position.set(px, py, pz);
    cg.rotation.set(rx, ry, rz);
    const v = box(0.05, 0.16, 0.02, crimsonTrimMat);
    const h = box(0.16, 0.05, 0.02, crimsonTrimMat);
    cg.add(v, h);
    crossMeshes.push(v, h);
    head.add(cg);
  };
  addCross(0, 0, 0, 0, 0.04, 0.265);
  addCross(0, Math.PI / 2, 0, 0.265, 0.04, 0);
  addCross(0, -Math.PI / 2, 0, -0.265, 0.04, 0);

  // Recessed Cylindrical Bulkhead Indicator Bulb (no floating crystal!)
  const lampGuard = new THREE.Mesh(geoCyl(0.065, 0.075, 0.08, 10), hullMat);
  lampGuard.position.set(0, 0.39, 0);
  const statusLed = new THREE.Mesh(cacheGeo('heal:bulb', () => new THREE.CylinderGeometry(0.045, 0.045, 0.09, 10)), greenGlowMat);
  statusLed.position.set(0, 0.45, 0);
  head.add(lampGuard, statusLed);
  group.add(head);

  // 3D Billboard HP Bar (Weathered Iron Frame)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 1.72, 0);
  const hpBg = box(0.74, 0.09, 0.02, hullMat);
  const hpFill = new THREE.Mesh(geoBox(0.68, 0.06, 0.025), new THREE.MeshBasicMaterial({ color: 0x5d8f76 }));
  hpFill.position.set(0, 0, 0.005);
  hpBarGroup.add(hpBg, hpFill);
  group.add(hpBarGroup);

  // Soft Antiseptic Mist Perimeter & Ground Boundary Ring
  const healingBubble = new THREE.Mesh(geoSphere(5.5, 14, 10), isGhost ? ghostMat! : bubbleMat);
  healingBubble.position.set(0, 1.0, 0);
  group.add(healingBubble);

  const bubbleRing = new THREE.Mesh(geoRing(5.38, 5.5, 36), isGhost ? ghostMat! : ringMat);
  bubbleRing.rotation.x = -Math.PI / 2;
  bubbleRing.position.set(0, 0.03, 0);
  group.add(bubbleRing);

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
  const matSuit = new THREE.MeshStandardMaterial({
    map: getHorrorGarmentTexture(0x232a27, 0.32),
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.12,
  });
  const matCloth = new THREE.MeshStandardMaterial({
    map: getHorrorGarmentTexture(0x181c1d, 0.25),
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.06,
  });
  const matArmorPlate = new THREE.MeshStandardMaterial({
    map: getTacticalWeaponHullTexture(0x2b3230, 0x454e4b),
    color: 0xffffff,
    roughness: 0.64,
    metalness: 0.42,
  });
  const matPlateDark = new THREE.MeshStandardMaterial({
    color: 0x131618,
    roughness: 0.72,
    metalness: 0.34,
  });
  const matDark = new THREE.MeshStandardMaterial({
    color: 0x0c0f10,
    roughness: 0.82,
    metalness: 0.22,
  });
  const matBandage = new THREE.MeshStandardMaterial({
    map: getHorrorGarmentTexture(0x9b998e, 0.58),
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
  });
  const matGoggleLens = new THREE.MeshStandardMaterial({
    color: 0x192824,
    emissive: 0x264437,
    emissiveIntensity: 0.3,
    roughness: 0.16,
    metalness: 0.76,
  });
  const matVanguardGlow = new THREE.MeshBasicMaterial({ color: spec.coreHex, toneMapped: false });

  // Articulated survivor combat legs with knee joints & muddy combat boots
  const buildLeg = (isRight: boolean) => {
    const leg = new THREE.Group();
    const s = isRight ? 1 : -1;
    leg.position.set(s * 0.145, 0.88, 0);
    leg.add(new THREE.Mesh(geoSphere(0.1, 8, 6), matCloth));
    const thigh = new THREE.Mesh(geoCyl(0.104, 0.084, 0.38, 8), matCloth);
    thigh.position.y = -0.2;
    const kneeJoint = new THREE.Group();
    kneeJoint.position.set(0, -0.41, 0);
    const knee = new THREE.Mesh(geoSphere(0.086, 8, 6), matSuit);
    const kneePad = box(0.115, 0.125, 0.055, matPlateDark, 0, 0, 0.075);
    const shin = new THREE.Mesh(geoCyl(0.082, 0.064, 0.34, 8), matSuit);
    shin.position.set(0, -0.19, -0.008);
    const boot = box(0.15, 0.102, 0.26, matDark, 0, -0.425, 0.045);
    kneeJoint.add(knee, kneePad, shin, boot);
    leg.add(thigh, kneeJoint);
    if (isRight) leg.add(box(0.055, 0.16, 0.11, matDark, 0.098, -0.19, 0.01));
    else leg.add(new THREE.Mesh(geoCyl(0.102, 0.096, 0.1, 8), matBandage).translateY(-0.22));
    return { leg, kneeJoint };
  };
  const leftLegRig = buildLeg(false);
  const rightLegRig = buildLeg(true);
  const leftLeg = leftLegRig.leg;
  const rightLeg = rightLegRig.leg;
  bodyGroup.add(leftLeg, rightLeg);

  // Pelvis, leather belt, weathered survival coat & field backpack with bedroll
  const pelvis = new THREE.Mesh(geoCyl(0.2, 0.175, 0.2, 8), matSuit);
  pelvis.scale.set(1.15, 1, 0.8);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(geoCyl(0.215, 0.215, 0.075, 8), matDark);
  belt.scale.set(1.16, 1, 0.84);
  belt.position.y = 0.97;
  const torso = new THREE.Mesh(geoCyl(0.265, 0.2, 0.52, 8), matSuit);
  torso.scale.set(1.14, 1, 0.78);
  torso.position.y = 1.26;
  const scarf = new THREE.Mesh(geoTorus(0.16, 0.048, 6, 10), matCloth);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.54;
  bodyGroup.add(
    pelvis,
    belt,
    torso,
    scarf,
    box(0.07, 0.11, 0.11, matPlateDark, -0.23, 0.96, 0.03),
    box(0.07, 0.11, 0.11, matPlateDark, 0.23, 0.96, 0.03)
  );

  // Survival Pack, Rolled Blanket & Short Radio Whip
  const pack = box(0.28, 0.36, 0.16, matCloth, 0, 1.3, -0.235);
  const roll = new THREE.Mesh(geoCyl(0.055, 0.055, 0.3, 8), matBandage);
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, 1.51, -0.23);
  const antenna = new THREE.Mesh(geoCyl(0.006, 0.009, 0.42, 6), matDark);
  antenna.position.set(-0.14, 1.66, -0.23);
  const antennaTip = new THREE.Mesh(geoSphere(0.015, 6, 5), matVanguardGlow);
  antennaTip.position.set(-0.14, 1.87, -0.23);
  bodyGroup.add(pack, roll, antenna, antennaTip);

  // Dynamic Heavy Kevlar Armor Vest
  const vestMesh = new THREE.Group();
  const chestRig = new THREE.Mesh(geoCyl(0.285, 0.235, 0.36, 8), matPlateDark);
  chestRig.scale.set(1.16, 1, 0.84);
  chestRig.position.set(0, 1.33, 0.01);
  const frontPlate = box(0.3, 0.27, 0.06, matArmorPlate, 0, 1.34, 0.2);
  vestMesh.add(chestRig, frontPlate);
  [-1, 1].forEach((side) => {
    const p = box(0.18, 0.16, 0.2, matArmorPlate, side * 0.345, 1.455, 0.01);
    p.rotation.z = -side * 0.34;
    vestMesh.add(p);
  });
  vestMesh.visible = false;
  bodyGroup.add(vestMesh);

  // Weathered Steel Helmet + Dual-Canister Gas Mask & Smoked Circular Lenses
  const head = new THREE.Mesh(geoSphere(0.155, 10, 8), matPlateDark);
  head.position.set(0, 1.71, 0.01);
  const helmetDome = new THREE.Mesh(geoSphere(0.172, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), matArmorPlate);
  helmetDome.position.set(0, 1.73, 0.005);
  [-0.056, 0.056].forEach((gx) => {
    const lensRim = new THREE.Mesh(geoCyl(0.044, 0.044, 0.036, 8), matDark);
    lensRim.rotation.x = Math.PI / 2;
    lensRim.position.set(gx, 1.72, 0.142);
    const lens = new THREE.Mesh(geoCyl(0.034, 0.034, 0.04, 8), matGoggleLens);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(gx, 1.72, 0.145);
    bodyGroup.add(lensRim, lens);
  });
  const maskSnout = new THREE.Mesh(geoCyl(0.046, 0.038, 0.085, 8), matDark);
  maskSnout.rotation.x = Math.PI / 2;
  maskSnout.position.set(0, 1.635, 0.148);
  [-1, 1].forEach((side) => {
    const filter = new THREE.Mesh(geoCyl(0.036, 0.038, 0.068, 8), matPlateDark);
    filter.rotation.set(Math.PI / 2, 0, side * 0.55);
    filter.position.set(side * 0.088, 1.63, 0.125);
    bodyGroup.add(filter);
  });
  bodyGroup.add(head, helmetDome, maskSnout);

  // Two-handed survivor arms with articulated elbows
  const buildArm = (isRight: boolean) => {
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(isRight ? 0.315 : -0.315, 1.43, 0.02);
    arm.add(new THREE.Mesh(geoSphere(0.09, 8, 6), matSuit));
    const upper = new THREE.Mesh(geoCyl(0.076, 0.064, 0.25, 8), matCloth);
    upper.position.y = -0.13;

    const elbowJoint = new THREE.Group();
    elbowJoint.position.set(0, -0.26, 0);
    const elbowPad = new THREE.Mesh(geoSphere(0.064, 6, 5), matPlateDark);
    const fore = new THREE.Mesh(geoCyl(0.062, 0.052, 0.24, 8), matSuit);
    fore.position.set(0, -0.12, 0.015);
    const hand = new THREE.Mesh(geoSphere(0.054, 6, 6), matDark);
    hand.position.set(0, -0.25, 0.03);
    elbowJoint.add(elbowPad, fore, hand);
    if (!isRight) {
      const wrap = new THREE.Mesh(geoCyl(0.066, 0.062, 0.11, 8), matBandage);
      wrap.position.set(0, -0.1, 0.015);
      elbowJoint.add(wrap);
    }
    arm.add(upper, elbowJoint);
    return { arm, elbowJoint };
  };
  const leftArmRig = buildArm(false);
  const rightArmRig = buildArm(true);
  const leftArm = leftArmRig.arm;
  const rightArm = rightArmRig.arm;
  leftArm.rotation.set(-1.26, 0.78, -0.08);
  rightArm.rotation.set(-1.25, -0.16, 0);
  bodyGroup.add(leftArm, rightArm);

  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.24, 1.24, 0.42);
  weaponAnchor.rotation.y = Math.PI;
  weaponAnchor.scale.setScalar(1.18);
  bodyGroup.add(weaponAnchor);

  const muzzleFlash = new THREE.Mesh(
    geoCone(0.11, 0.32, 6),
    new THREE.MeshBasicMaterial({ color: 0xffe4ad, transparent: true, opacity: 0.9, toneMapped: false })
  );
  muzzleFlash.rotation.x = Math.PI / 2;
  muzzleFlash.position.set(0.24, 1.26, 1.05);
  muzzleFlash.visible = false;
  bodyGroup.add(muzzleFlash);

  const beacon = new THREE.Mesh(
    geoCyl(0.08, 0.28, 7.5, 6),
    new THREE.MeshBasicMaterial({ color: 0x9e2222, transparent: true, opacity: 0.48 })
  );
  beacon.position.y = 3.75;
  beacon.visible = false;
  group.add(beacon);

  return {
    group,
    bodyGroup,
    leftArm,
    rightArm,
    leftElbow: leftArmRig.elbowJoint,
    rightElbow: rightArmRig.elbowJoint,
    leftLeg,
    rightLeg,
    leftKnee: leftLegRig.kneeJoint,
    rightKnee: rightLegRig.kneeJoint,
    vestMesh,
    weaponAnchor,
    muzzleFlash,
    beacon,
  };
}

const swatPatchCache = new Map<string, THREE.CanvasTexture>();

function getSwatPatchTexture(primary: string, secondary: string, isAdmin = false): THREE.CanvasTexture {
  const key = `horror_v2:${primary}|${secondary}|${isAdmin ? 1 : 0}`;
  const cached = swatPatchCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (isAdmin) {
      const bg = ctx.createLinearGradient(0, 0, 256, 128);
      bg.addColorStop(0, '#0f0708');
      bg.addColorStop(0.5, '#1d0b0d');
      bg.addColorStop(1, '#0b0506');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = '#7c1a1d';
      ctx.lineWidth = 5;
      ctx.strokeRect(7, 7, 242, 114);
      ctx.strokeStyle = '#6f5c43';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 14, 228, 100);

      ctx.fillStyle = '#c8beaa';
      ctx.font = '900 40px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(primary, 128, secondary ? 46 : 66);

      if (secondary) {
        ctx.fillStyle = '#a83232';
        ctx.font = '800 21px monospace';
        ctx.fillText(secondary, 128, 92);
      }
    } else {
      const bg = ctx.createLinearGradient(0, 0, 256, 128);
      bg.addColorStop(0, '#0c1011');
      bg.addColorStop(1, '#161b1c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = '#5e6560';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, 240, 112);
      ctx.strokeStyle = 'rgba(130, 22, 24, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 14, 228, 100);

      ctx.fillStyle = '#d6d0be';
      ctx.font = '900 40px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(primary, 128, secondary ? 48 : 66);

      if (secondary) {
        ctx.fillStyle = '#9e2626';
        ctx.font = '800 22px monospace';
        ctx.fillText(secondary, 128, 94);
      }
    }
    // Subtle dried blood splatter across patch corner
    ctx.fillStyle = 'rgba(104, 10, 12, 0.45)';
    ctx.beginPath();
    ctx.arc(218, 28, 14, 0, Math.PI * 2);
    ctx.arc(204, 42, 6, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.fillStyle = downed ? 'rgba(92, 18, 18, 0.92)' : 'rgba(10, 14, 17, 0.92)';
    ctx.strokeStyle = downed ? '#9e2222' : hexStr;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(12, 10, w - 24, h - 20, 4);
    ctx.fill();
    ctx.stroke();

    if (titleDefs.length > 0) {
      const hostPrefix = isHost && !downed ? '★ ' : '';
      const segments: Array<{ text: string; color: string }> = [
        { text: `${hostPrefix}${callsign.slice(0, 14)}`, color: downed ? '#e2a3a3' : '#e4e1d6' },
      ];
      for (const td of titleDefs) {
        segments.push({ text: ' • ', color: downed ? '#e2a3a3' : '#8b9694' });
        segments.push({ text: td.name, color: downed ? '#c95656' : td.accentHex });
      }
      if (downed) {
        segments.push({ text: ' [DOWN]', color: '#e2a3a3' });
      }

      const centerY = h / 2 + 1;
      const maxInnerW = w - 44;
      ctx.save();
      let fontSize = titleDefs.length >= 2 ? 20 : 22;
      ctx.font = `700 ${fontSize}px Cinzel, Georgia, serif`;
      let totalW = segments.reduce((sum, seg) => sum + ctx.measureText(seg.text).width, 0);
      while (totalW > maxInnerW && fontSize > 13) {
        fontSize -= 1;
        ctx.font = `700 ${fontSize}px Cinzel, Georgia, serif`;
        totalW = segments.reduce((sum, seg) => sum + ctx.measureText(seg.text).width, 0);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      let cursorX = Math.max(22, (w - totalW) * 0.5);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(7, 9, 11, 0.94)';

      for (const seg of segments) {
        ctx.strokeText(seg.text, cursorX, centerY);
        ctx.fillStyle = seg.color;
        ctx.fillText(seg.text, cursorX, centerY);
        cursorX += ctx.measureText(seg.text).width;
      }
      ctx.restore();
    } else {
      ctx.fillStyle = downed ? '#e2a3a3' : '#e4e1d6';
      ctx.font = '700 21px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = downed
        ? `${callsign} [DOWN]`
        : isHost
          ? `★ ${callsign} • SURVIVOR`
          : `${callsign} • SURVIVOR`;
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
  const radius = 4;

  // Cold charcoal horror plate + tarnished brass border
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(padX, padY, boxW, boxH, radius);
  ctx.fillStyle = downed ? 'rgba(92, 18, 18, 0.92)' : 'rgba(10, 14, 17, 0.94)';
  ctx.fill();
  ctx.strokeStyle = downed ? '#9e2222' : '#d4aa5a';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();

  const prefixText = `${callsign.slice(0, 14)} • `;
  const adminText = ADMIN_DEV_TITLE;
  const suffixText = downed ? ' [DOWN]' : '';
  const centerY = h / 2 + 1;

  ctx.save();
  ctx.font = '700 22px Cinzel, Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const prefixW = ctx.measureText(prefixText).width;
  const adminW = ctx.measureText(adminText).width;
  const suffixW = suffixText ? ctx.measureText(suffixText).width : 0;
  const totalW = prefixW + adminW + suffixW;
  let cursorX = (w - totalW) * 0.5;

  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(7, 9, 11, 0.94)';
  ctx.strokeText(prefixText, cursorX, centerY);
  ctx.fillStyle = downed ? '#e2a3a3' : '#e4e1d6';
  ctx.fillText(prefixText, cursorX, centerY);
  cursorX += prefixW;

  const textShift = (elapsed * 0.85) % 1;
  const adminGrad = ctx.createLinearGradient(
    cursorX - adminW * 0.6 + adminW * 1.6 * textShift,
    centerY - 10,
    cursorX + adminW * 0.4 + adminW * 1.6 * textShift,
    centerY + 12
  );
  adminGrad.addColorStop(0, '#d4aa5a');
  adminGrad.addColorStop(0.28, '#e4e1d6');
  adminGrad.addColorStop(0.55, '#c95656');
  adminGrad.addColorStop(0.8, '#dfd9c3');
  adminGrad.addColorStop(1, '#d4aa5a');

  ctx.strokeText(adminText, cursorX, centerY);
  ctx.save();
  ctx.shadowColor = 'rgba(212, 170, 90, 0.65)';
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
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4);
    fx.reactorRing.rotation.z = elapsed * 0.9;
    fx.haloGroup.rotation.z = -elapsed * 0.42;
    fx.haloGroup.position.y = 0.58 + Math.sin(elapsed * 1.7) * 0.015;
    fx.holoCrown.rotation.y = elapsed * 0.72;
    fx.holoCrown.position.y = 0.275 + Math.sin(elapsed * 2.3) * 0.014;
    fx.groundAura.visible = !downed;
    if (!downed) {
      fx.groundAura.rotation.y = elapsed * 0.36;
      const auraScale = 0.98 + pulse * 0.04;
      fx.groundAura.scale.set(auraScale, 1, auraScale);
    }
    fx.glowMat.emissiveIntensity = 0.58 + pulse * 0.45;
    fx.violetGlowMat.emissiveIntensity = 0.42 + (1 - pulse) * 0.38;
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

function buildHandsomeHumanHead(
  headGroup: THREE.Group,
  variant: 'survivor' | 'admin'
): void {
  const isAdmin = variant === 'admin';
  const matFace = getSharedMat(`human:face:${variant}`, () =>
    new THREE.MeshStandardMaterial({
      map: getHumanFaceTexture(variant),
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.18,
    })
  );
  const matSkin = getSharedMat(`human:skin:${variant}`, () =>
    new THREE.MeshStandardMaterial({
      map: getHumanSkinTexture(variant),
      color: 0xffffff,
      roughness: 0.64,
      metalness: 0.02,
      envMapIntensity: 0.16,
    })
  );
  const matHair = getSharedMat(`human:hair:${variant}`, () =>
    new THREE.MeshStandardMaterial({
      map: getHumanHairTexture(variant),
      color: 0xffffff,
      roughness: 0.56,
      metalness: 0.08,
      envMapIntensity: 0.28,
    })
  );
  const matHairAccent = getSharedMat(`human:hairAccent:${variant}`, () =>
    new THREE.MeshStandardMaterial({
      map: getHumanHairTexture(variant),
      color: isAdmin ? 0xd2d8e4 : 0xc4a288,
      roughness: 0.48,
      metalness: 0.12,
      envMapIntensity: 0.34,
    })
  );

  // Muscular human neck connecting torso collar cleanly into skull base
  const neck = new THREE.Mesh(geoCyl(0.068, 0.082, 0.155, 10), matSkin);
  neck.position.set(0, -0.118, -0.008);
  headGroup.add(neck);

  // Primary sculpted cranium & UV-aligned handsome human face (+Z faces forward)
  const cranium = new THREE.Mesh(geoSphere(0.142, 18, 14), matFace);
  cranium.scale.set(0.91, 1.09, 0.96);
  cranium.position.set(0, 0.024, 0);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Sculpted masculine jawline & defined chin contour
  const jaw = new THREE.Mesh(geoSphere(0.096, 12, 10), matSkin);
  jaw.scale.set(0.94, 0.66, 0.92);
  jaw.position.set(0, -0.066, 0.034);
  const chin = new THREE.Mesh(geoSphere(0.044, 10, 8), matSkin);
  chin.scale.set(1.05, 0.78, 0.85);
  chin.position.set(0, -0.098, 0.088);
  headGroup.add(jaw, chin);

  // Sculpted 3D nose bridge & refined tip aligned to face texture
  const noseBridge = new THREE.Mesh(geoCone(0.02, 0.056, 6), matSkin);
  noseBridge.rotation.x = Math.PI * 0.44;
  noseBridge.position.set(0, 0.004, 0.138);
  const noseTip = new THREE.Mesh(geoSphere(0.015, 8, 6), matSkin);
  noseTip.scale.set(1.12, 0.86, 0.95);
  noseTip.position.set(0, -0.013, 0.153);
  headGroup.add(noseBridge, noseTip);

  // Subtle sculpted cheekbones & human ears
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(geoSphere(0.032, 8, 6), matSkin);
    ear.scale.set(0.36, 1.15, 0.72);
    ear.position.set(side * 0.128, 0.008, -0.008);
    ear.rotation.y = side * 0.22;
    headGroup.add(ear);
  });

  // Detailed layered handsome hair silhouette (swept-back textured locks + side fade + nape volume)
  const hairCrown = new THREE.Mesh(geoSphere(0.146, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), matHair);
  hairCrown.scale.set(0.96, 1.04, 1.03);
  hairCrown.position.set(0, 0.042, -0.014);
  hairCrown.rotation.x = -0.18;
  headGroup.add(hairCrown);

  // Back & nape layered hair mass
  const hairBack = new THREE.Mesh(geoSphere(0.132, 12, 10), matHair);
  hairBack.scale.set(0.95, 1.06, 0.82);
  hairBack.position.set(0, 0.006, -0.048);
  headGroup.add(hairBack);

  if (isAdmin) {
    // Commanding swept-back hero quiff with sleek silver-streaked temple locks
    const quiffMain = new THREE.Mesh(geoSphere(0.088, 12, 9), matHair);
    quiffMain.scale.set(1.22, 0.68, 1.48);
    quiffMain.position.set(-0.01, 0.158, 0.038);
    quiffMain.rotation.set(-0.28, 0.12, 0.08);

    const quiffCrest = new THREE.Mesh(geoCone(0.048, 0.135, 7), matHairAccent);
    quiffCrest.position.set(0.022, 0.168, 0.088);
    quiffCrest.rotation.set(-1.18, -0.18, -0.22);

    const sweepLeft = new THREE.Mesh(geoSphere(0.068, 10, 8), matHair);
    sweepLeft.scale.set(0.86, 0.62, 1.56);
    sweepLeft.position.set(-0.072, 0.132, 0.015);
    sweepLeft.rotation.set(-0.22, 0.34, 0.26);

    const sweepRight = new THREE.Mesh(geoSphere(0.068, 10, 8), matHair);
    sweepRight.scale.set(0.86, 0.62, 1.56);
    sweepRight.position.set(0.078, 0.132, 0.012);
    sweepRight.rotation.set(-0.24, -0.34, -0.26);

    // Subtle silver-kissed swept temple streaks for distinguished veteran commander appeal
    [-1, 1].forEach((side) => {
      const templeLock = new THREE.Mesh(geoCyl(0.018, 0.011, 0.095, 7), matHairAccent);
      templeLock.position.set(side * 0.118, 0.056, 0.028);
      templeLock.rotation.set(-0.82, side * 0.24, side * 0.14);
      headGroup.add(templeLock);
    });

    // Tapered collar-length windswept nape strands
    for (let i = -2; i <= 2; i++) {
      const napeLock = new THREE.Mesh(geoCone(0.026, 0.105, 6), matHair);
      napeLock.position.set(i * 0.036, -0.068, -0.112 + Math.abs(i) * 0.012);
      napeLock.rotation.set(Math.PI + 0.26, 0, i * 0.09);
      headGroup.add(napeLock);
    }
    headGroup.add(quiffMain, quiffCrest, sweepLeft, sweepRight);
  } else {
    // Ruggedly handsome side-parted swept survivor hair with natural front fringe locks
    const topSweep = new THREE.Mesh(geoSphere(0.092, 12, 9), matHair);
    topSweep.scale.set(1.24, 0.66, 1.38);
    topSweep.position.set(0.014, 0.152, 0.024);
    topSweep.rotation.set(-0.2, -0.16, -0.12);

    const sideWaveL = new THREE.Mesh(geoSphere(0.066, 10, 8), matHair);
    sideWaveL.scale.set(0.85, 0.62, 1.46);
    sideWaveL.position.set(-0.076, 0.126, 0.018);
    sideWaveL.rotation.set(-0.18, 0.26, 0.28);

    const sideWaveR = new THREE.Mesh(geoSphere(0.072, 10, 8), matHairAccent);
    sideWaveR.scale.set(0.92, 0.66, 1.44);
    sideWaveR.position.set(0.074, 0.132, 0.024);
    sideWaveR.rotation.set(-0.14, -0.22, -0.24);

    // Tousled hero fringe locks framing forehead above the brow
    const fringe1 = new THREE.Mesh(geoCone(0.028, 0.092, 6), matHair);
    fringe1.position.set(0.048, 0.124, 0.118);
    fringe1.rotation.set(2.38, -0.26, -0.42);
    const fringe2 = new THREE.Mesh(geoCone(0.022, 0.078, 6), matHairAccent);
    fringe2.position.set(-0.032, 0.132, 0.118);
    fringe2.rotation.set(2.26, 0.22, 0.36);

    // Tapered sideburns & textured nape locks
    [-1, 1].forEach((side) => {
      const sideburn = box(0.022, 0.068, 0.032, matHair, side * 0.118, 0.026, 0.032);
      headGroup.add(sideburn);
    });
    for (let i = -2; i <= 2; i++) {
      const nape = new THREE.Mesh(geoCone(0.024, 0.088, 6), matHair);
      nape.position.set(i * 0.034, -0.058, -0.11 + Math.abs(i) * 0.01);
      nape.rotation.set(Math.PI + 0.22, 0, i * 0.08);
      headGroup.add(nape);
    }
    headGroup.add(topSweep, sideWaveL, sideWaveR, fringe1, fringe2);
  }
}

function createAdminSovereignMesh(callsign: string, badgeHex: number, showTag: boolean): SwatPlayerRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // SOVEREIGN HUMAN SURVIVOR (Admin) — Handsome Veteran Commander in Obsidian Leather Trench Coat, Gunmetal Tactical Vest & Antique Bronze Trim
  const matTrenchLeather = getSharedMat('adm:trenchLeather', () =>
    new THREE.MeshStandardMaterial({
      map: getHorrorGarmentTexture(0x161418, 0.32),
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.16,
      envMapIntensity: 0.26,
    })
  );
  const matCharcoalCloth = getSharedMat('adm:charcoalCloth', () =>
    new THREE.MeshStandardMaterial({
      map: getHorrorGarmentTexture(0x1d2025, 0.2),
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.06,
    })
  );
  const matForgedIron = getSharedMat('adm:forgedIron', () =>
    new THREE.MeshStandardMaterial({
      map: getTacticalWeaponHullTexture(0x1f2226, 0x45494e),
      color: 0xffffff,
      roughness: 0.44,
      metalness: 0.8,
      envMapIntensity: 0.42,
    })
  );
  const matDarkBoot = getSharedMat('adm:darkBoot', () =>
    new THREE.MeshStandardMaterial({
      color: 0x0e0d10,
      roughness: 0.56,
      metalness: 0.26,
    })
  );
  const matAntiqueBronze = getSharedMat('adm:antiqueBronze', () =>
    new THREE.MeshStandardMaterial({
      color: 0x9b7946,
      roughness: 0.36,
      metalness: 0.84,
      envMapIntensity: 0.45,
    })
  );
  const matCrimsonLining = getSharedMat('adm:crimsonLining', () =>
    new THREE.MeshStandardMaterial({
      color: 0x6e1218,
      roughness: 0.72,
      metalness: 0.08,
    })
  );
  const matAdminSkin = getSharedMat('human:skin:admin', () =>
    new THREE.MeshStandardMaterial({
      map: getHumanSkinTexture('admin'),
      color: 0xffffff,
      roughness: 0.64,
      metalness: 0.02,
      envMapIntensity: 0.16,
    })
  );
  // Primary smoldering crimson reliquary channel (per-rig animated via adminFx.glowMat)
  const matBloodEmber = new THREE.MeshStandardMaterial({
    color: 0xa81d22,
    emissive: 0x921418,
    emissiveIntensity: 0.78,
    roughness: 0.28,
    metalness: 0.22,
  });
  // Secondary subtle antique-amber sovereign accent (per-rig animated via adminFx.violetGlowMat)
  const matAshEmber = new THREE.MeshStandardMaterial({
    color: 0xd4aa5a,
    emissive: 0x7d531c,
    emissiveIntensity: 0.55,
    roughness: 0.36,
    metalness: 0.32,
  });

  // 1. Articulated Athletic Combat Trousers, Bronze-Buckled Straps & Reinforced Boots
  const buildLeg = (isRight: boolean) => {
    const leg = new THREE.Group();
    const s = isRight ? 1 : -1;
    leg.position.set(s * 0.14, 0.88, 0);

    leg.add(new THREE.Mesh(geoSphere(0.102, 8, 6), matCharcoalCloth));
    const thigh = new THREE.Mesh(geoCyl(0.104, 0.084, 0.39, 10), matCharcoalCloth);
    thigh.position.y = -0.2;
    const thighStrap = box(0.142, 0.032, 0.152, matTrenchLeather, s * 0.008, -0.21, 0.006);
    const thighBuckle = box(0.036, 0.038, 0.024, matAntiqueBronze, s * 0.072, -0.21, 0.04);

    const kneeJoint = new THREE.Group();
    kneeJoint.position.set(0, -0.41, 0);
    const knee = new THREE.Mesh(geoSphere(0.084, 8, 6), matCharcoalCloth);
    const kneeGuard = box(0.114, 0.125, 0.05, matForgedIron, 0, 0.005, 0.072);
    const kneeTrim = box(0.118, 0.02, 0.054, matAntiqueBronze, 0, 0.055, 0.072);

    const shin = new THREE.Mesh(geoCyl(0.082, 0.066, 0.35, 10), matDarkBoot);
    shin.position.set(0, -0.19, -0.004);
    const boot = box(0.152, 0.11, 0.278, matDarkBoot, 0, -0.425, 0.046);
    const bootToe = box(0.142, 0.062, 0.09, matForgedIron, 0, -0.442, 0.145);
    const bootBuckle = box(0.158, 0.024, 0.055, matAntiqueBronze, 0, -0.386, 0.068);

    kneeJoint.add(knee, kneeGuard, kneeTrim, shin, boot, bootToe, bootBuckle);
    leg.add(thigh, thighStrap, thighBuckle, kneeJoint);

    if (isRight) {
      const holster = box(0.068, 0.18, 0.125, matTrenchLeather, 0.104, -0.18, 0.02);
      const clasp = box(0.072, 0.026, 0.13, matAntiqueBronze, 0.104, -0.12, 0.02);
      leg.add(holster, clasp);
    }
    return { leg, kneeJoint };
  };
  const leftLegRig = buildLeg(false);
  const rightLegRig = buildLeg(true);
  const leftLeg = leftLegRig.leg;
  const rightLeg = rightLegRig.leg;
  bodyGroup.add(leftLeg, rightLeg);

  // 2. Tailored Pelvis, Commander Leather Belt & Crimson-Lined Leather Trench Coat Tails
  const pelvis = new THREE.Mesh(geoCyl(0.206, 0.18, 0.21, 10), matCharcoalCloth);
  pelvis.scale.set(1.16, 1, 0.82);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(geoCyl(0.224, 0.224, 0.086, 10), matDarkBoot);
  belt.scale.set(1.18, 1, 0.86);
  belt.position.y = 0.97;
  const buckleFrame = box(0.104, 0.074, 0.038, matAntiqueBronze, 0, 0.97, 0.194);
  const buckleCore = box(0.044, 0.036, 0.042, matBloodEmber, 0, 0.97, 0.198);
  bodyGroup.add(pelvis, belt, buckleFrame, buckleCore);

  // Flowing tailored obsidian leather trench coat skirts with deep crimson interior lining
  [-1, 1].forEach((side) => {
    const sideTail = box(0.044, 0.46, 0.24, matTrenchLeather, side * 0.238, 0.71, -0.02);
    sideTail.rotation.z = side * 0.09;
    const lining = box(0.016, 0.44, 0.22, matCrimsonLining, side * 0.216, 0.71, -0.02);
    lining.rotation.z = side * 0.09;
    bodyGroup.add(sideTail, lining);
  });
  const backCoatTail = box(0.41, 0.54, 0.044, matTrenchLeather, 0, 0.67, -0.192);
  backCoatTail.rotation.x = 0.13;
  const backLining = box(0.38, 0.5, 0.018, matCrimsonLining, 0, 0.67, -0.172);
  backLining.rotation.x = 0.13;
  bodyGroup.add(backCoatTail, backLining);

  // 3. Upper Body Pivot (athletic tailored trench coat over fitted tactical shirt & sleek chest armor)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.02, 0);
  bodyGroup.add(upperBody);

  // Fitted dark tactical shirt torso core
  const torso = new THREE.Mesh(geoCyl(0.272, 0.204, 0.53, 10), matCharcoalCloth);
  torso.scale.set(1.16, 1, 0.81);
  torso.position.y = 0.24;
  torso.castShadow = true;
  upperBody.add(torso);

  // Open-front tailored obsidian leather trench jacket panels & crimson-edged lapels
  [-1, 1].forEach((side) => {
    const coatFront = box(0.16, 0.5, 0.22, matTrenchLeather, side * 0.185, 0.25, -0.01);
    const lapel = box(0.088, 0.24, 0.048, matTrenchLeather, side * 0.128, 0.39, 0.198);
    lapel.rotation.z = side * 0.24;
    const lapelEdge = box(0.022, 0.22, 0.052, matCrimsonLining, side * 0.092, 0.39, 0.202);
    lapelEdge.rotation.z = side * 0.24;
    upperBody.add(coatFront, lapel, lapelEdge);
  });
  const coatBack = box(0.46, 0.52, 0.14, matTrenchLeather, 0, 0.25, -0.135);
  // Heroic upturned leather trench collar framing his neck & jawline
  const highCollarBack = new THREE.Mesh(geoCyl(0.185, 0.172, 0.125, 10, 1, true, Math.PI * 0.35, Math.PI * 1.3), matTrenchLeather);
  highCollarBack.position.set(0, 0.525, -0.015);
  const collarTrim = new THREE.Mesh(geoTorus(0.178, 0.012, 5, 10, Math.PI * 1.25), matCrimsonLining);
  collarTrim.rotation.set(Math.PI / 2, 0, Math.PI * 0.38);
  collarTrim.position.set(0, 0.582, -0.015);
  upperBody.add(coatBack, highCollarBack, collarTrim);

  // Sleek Gunmetal Tactical Chest Plate & Diagonal Leather Commander Bandolier
  const cuirass = box(0.28, 0.32, 0.06, matForgedIron, 0, 0.275, 0.192);
  const bandolier = box(0.058, 0.56, 0.036, matDarkBoot, 0, 0.28, 0.222);
  bandolier.rotation.z = -0.58;
  const bandolierClasp = box(0.072, 0.044, 0.044, matAntiqueBronze, 0.1, 0.38, 0.228);
  bandolierClasp.rotation.z = -0.58;
  upperBody.add(cuirass, bandolier, bandolierClasp);

  // Commander Patches (Back & Shoulder)
  const backPatchMat = getSharedMat('adm:patchBack', () =>
    new THREE.MeshStandardMaterial({
      map: getSwatPatchTexture('SOVEREIGN', 'ITZTATHIM', true),
      roughness: 0.64,
      metalness: 0.24,
    })
  );
  const backPatch = box(0.28, 0.12, 0.022, backPatchMat, 0, 0.38, -0.214);
  upperBody.add(backPatch);

  // Signature Sovereign Chest Reliquary Emblem (`reactorRing` animated via adminFx)
  const reactorGroup = new THREE.Group();
  reactorGroup.position.set(0, 0.295, 0.238);
  const reactorBezel = new THREE.Mesh(geoTorus(0.062, 0.012, 6, 12), matForgedIron);
  const reactorRing = new THREE.Mesh(geoTorus(0.044, 0.008, 6, 10), matAntiqueBronze);
  const reactorCore = new THREE.Mesh(geoSphere(0.03, 8, 6), matBloodEmber);
  reactorCore.scale.set(1, 1, 0.48);
  reactorGroup.add(reactorBezel, reactorRing, reactorCore);
  upperBody.add(reactorGroup);

  // Sleek Tactical Commander Pack with Dual Antique-Bronze Vents
  const packBody = box(0.27, 0.32, 0.145, matTrenchLeather, 0, 0.23, -0.242);
  const packFrame = box(0.29, 0.036, 0.16, matAntiqueBronze, 0, 0.365, -0.242);
  const packEmblem = box(0.065, 0.18, 0.03, matBloodEmber, 0, 0.23, -0.312);
  upperBody.add(packBody, packFrame, packEmblem);
  [-1, 1].forEach((side) => {
    const clasp = new THREE.Mesh(geoCyl(0.024, 0.03, 0.16, 7), matForgedIron);
    clasp.rotation.x = -0.18;
    clasp.position.set(side * 0.095, 0.39, -0.272);
    const emberCap = new THREE.Mesh(geoSphere(0.02, 6, 5), matAshEmber);
    emberCap.position.set(side * 0.095, 0.47, -0.29);
    upperBody.add(clasp, emberCap);
  });

  // Signature Sovereign Floating Dorsal Halo Ring (`haloGroup` rotates slowly behind shoulders)
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 0.58, -0.25);
  haloGroup.rotation.x = 0.16;
  const outerHalo = new THREE.Mesh(geoTorus(0.27, 0.012, 6, 16), matForgedIron);
  const innerHalo = new THREE.Mesh(geoTorus(0.22, 0.008, 6, 14), matAntiqueBronze);
  haloGroup.add(outerHalo, innerHalo);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const thorn = new THREE.Mesh(geoCone(0.015, 0.082, 4), i % 2 === 0 ? matAntiqueBronze : matBloodEmber);
    thorn.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0);
    thorn.rotation.z = a - Math.PI / 2;
    haloGroup.add(thorn);
  }
  upperBody.add(haloGroup);

  // Heavy Sovereign Armor Upgrade Layer (`vestMesh` toggled when armor Tier 1-7 equipped)
  const vestMesh = new THREE.Group();
  const armorPlateFront = box(0.32, 0.34, 0.078, matForgedIron, 0, 0.28, 0.205);
  vestMesh.add(armorPlateFront);
  [-1, 1].forEach((side) => {
    const pauldron = box(0.21, 0.16, 0.23, matForgedIron, side * 0.355, 0.45, 0.01);
    pauldron.rotation.z = -side * 0.34;
    const bronzeRim = box(0.22, 0.024, 0.24, matAntiqueBronze, 0, -0.068, 0);
    pauldron.add(bronzeRim);
    vestMesh.add(pauldron);
  });
  vestMesh.visible = false;
  upperBody.add(vestMesh);

  // 4. Sculpted Handsome Human Admin Head (unmasked face, expressive amber eyes, styled obsidian hair + subtle floating crown)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.675, 0.01);
  upperBody.add(headGroup);
  buildHandsomeHumanHead(headGroup, 'admin');

  // Floating Sovereign Bronze Laurel Crown (`holoCrown` floats cleanly above hair without covering face!)
  const holoCrown = new THREE.Group();
  holoCrown.position.set(0, 0.295, 0);
  const crownBaseRing = new THREE.Mesh(geoTorus(0.104, 0.009, 6, 14), matAntiqueBronze);
  crownBaseRing.rotation.x = Math.PI / 2;
  holoCrown.add(crownBaseRing);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const spire = new THREE.Mesh(
      cacheGeo('admin:thorn:4', () => new THREE.ConeGeometry(0.013, 0.06, 4)),
      i % 2 === 0 ? matAntiqueBronze : matForgedIron
    );
    spire.position.set(Math.cos(a) * 0.1, 0.028, Math.sin(a) * 0.1);
    spire.rotation.z = -Math.cos(a) * 0.18;
    spire.rotation.x = Math.sin(a) * 0.18;
    holoCrown.add(spire);
  }
  const centerRelic = new THREE.Mesh(geoSphere(0.021, 7, 6), matBloodEmber);
  centerRelic.position.y = 0.034;
  holoCrown.add(centerRelic);
  headGroup.add(holoCrown);

  // 5. Articulated Tailored Leather Arms, Tactical Bracers & Fingerless Combat Gloves showing Human Hands
  const buildArm = (isRight: boolean) => {
    const s = isRight ? 1 : -1;
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(s * 0.315, 0.425, 0.018);
    arm.add(new THREE.Mesh(geoSphere(0.092, 8, 6), matTrenchLeather));
    const upper = new THREE.Mesh(geoCyl(0.076, 0.064, 0.25, 8), matTrenchLeather);
    upper.position.y = -0.13;
    const sleeveBand = box(0.024, 0.072, 0.08, matCrimsonLining, s * 0.068, -0.1, 0);

    const elbowJoint = new THREE.Group();
    elbowJoint.position.set(0, -0.26, 0);
    const elbow = new THREE.Mesh(geoSphere(0.062, 7, 6), matTrenchLeather);
    const fore = new THREE.Mesh(geoCyl(0.064, 0.052, 0.23, 8), matTrenchLeather);
    fore.position.set(0, -0.115, 0.014);
    const bracerStrap = new THREE.Mesh(geoCyl(0.06, 0.056, 0.036, 8), matAntiqueBronze);
    bracerStrap.position.set(0, -0.19, 0.02);
    const glove = new THREE.Mesh(geoSphere(0.048, 7, 6), matDarkBoot);
    glove.scale.set(0.95, 1.08, 0.85);
    glove.position.set(0, -0.242, 0.026);
    const knuckles = box(0.052, 0.028, 0.042, matAdminSkin, 0, -0.268, 0.032);
    elbowJoint.add(elbow, fore, bracerStrap, glove, knuckles);

    arm.add(upper, sleeveBand, elbowJoint);
    return { arm, elbowJoint };
  };
  const leftArmRig = buildArm(false);
  const rightArmRig = buildArm(true);
  const leftArm = leftArmRig.arm;
  const rightArm = rightArmRig.arm;
  leftArm.rotation.set(-1.26, 0.78, -0.08);
  rightArm.rotation.set(-1.25, -0.16, 0);
  upperBody.add(leftArm, rightArm);

  // 6. Live Held Weapon Anchor + Realistic Warm Gunpowder Muzzle Flash
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.24, 0.23, 0.42);
  weaponAnchor.rotation.y = Math.PI;
  weaponAnchor.scale.setScalar(1.18);
  upperBody.add(weaponAnchor);

  const muzzleFlash = new THREE.Mesh(
    geoCone(0.12, 0.34, 6),
    getSharedMat('swat:muzzleFlashAdmin', () =>
      new THREE.MeshBasicMaterial({ color: 0xffd79a, transparent: true, opacity: 0.9, toneMapped: false })
    )
  );
  muzzleFlash.rotation.x = Math.PI / 2;
  muzzleFlash.position.set(0.24, 0.25, 1.05);
  muzzleFlash.visible = false;
  upperBody.add(muzzleFlash);

  // 6b. Shoulder-Mounted Tactical Survival Flashlight (glowing LED lens + soft volumetric fog beam)
  const admFlashBody = new THREE.Mesh(geoCyl(0.024, 0.022, 0.14, 8), matDarkBoot);
  admFlashBody.rotation.x = Math.PI / 2;
  admFlashBody.position.set(-0.21, 0.45, 0.22);
  const admFlashBezel = new THREE.Mesh(geoCyl(0.032, 0.025, 0.036, 8), matForgedIron);
  admFlashBezel.rotation.x = Math.PI / 2;
  admFlashBezel.position.set(-0.21, 0.45, 0.295);
  const admFlashLens = new THREE.Mesh(
    geoCyl(0.027, 0.027, 0.012, 8),
    new THREE.MeshBasicMaterial({ color: 0xedf6ff, transparent: true, opacity: 0.95 })
  );
  admFlashLens.rotation.x = Math.PI / 2;
  admFlashLens.position.set(-0.21, 0.45, 0.312);
  const admFlashBeam = new THREE.Mesh(
    geoCone(0.95, 5.2, 12),
    new THREE.MeshBasicMaterial({
      color: 0xdcebf6,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  admFlashBeam.rotation.x = -Math.PI / 2;
  admFlashBeam.position.set(-0.21, 0.43, 2.92);
  upperBody.add(admFlashBody, admFlashBezel, admFlashLens, admFlashBeam);

  // 7. Signature Admin Ground Aura Ring
  const groundAura = new THREE.Group();
  groundAura.position.y = 0.026;
  const auraInnerMat = getSharedMat('adm:auraInner', () =>
    new THREE.MeshBasicMaterial({
      color: 0x7c1618,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const auraOuterMat = getSharedMat('adm:auraOuter', () =>
    new THREE.MeshBasicMaterial({
      color: 0x785c36,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const auraInner = new THREE.Mesh(geoRing(0.56, 0.61, 20), auraInnerMat);
  auraInner.rotation.x = -Math.PI / 2;
  const auraOuter = new THREE.Mesh(geoRing(0.71, 0.74, 20), auraOuterMat);
  auraOuter.rotation.x = -Math.PI / 2;
  groundAura.add(auraInner, auraOuter);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const tick = new THREE.Mesh(geoPlane(0.036, 0.14), i % 2 === 0 ? auraInnerMat : auraOuterMat);
    tick.rotation.x = -Math.PI / 2;
    tick.rotation.z = -a;
    tick.position.set(Math.sin(a) * 0.66, 0.002, Math.cos(a) * 0.66);
    groundAura.add(tick);
  }
  group.add(groundAura);

  // 8. Downed SOS Beacon & Overhead Callsign + HP Bar
  const beacon = new THREE.Mesh(
    geoCyl(0.09, 0.32, 7.5, 6),
    getSharedMat('swat:beaconAdmin', () =>
      new THREE.MeshBasicMaterial({ color: 0x9e2222, transparent: true, opacity: 0.52 })
    )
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
    getSharedMat('swat:hpBgAdmin', () => new THREE.MeshBasicMaterial({ color: 0x100809, side: THREE.DoubleSide }))
  );
  hpBarBg.position.set(0, 2.16, 0);
  const hpBarFill = new THREE.Mesh(
    geoPlane(0.88, 0.065),
    getSharedMat('swat:hpFill', () => new THREE.MeshBasicMaterial({ color: 0x4c7c66, side: THREE.DoubleSide }))
  );
  hpBarFill.position.set(0, 0, 0.01);
  hpBarBg.add(hpBarFill);
  hpBarBg.visible = showTag;
  group.add(hpBarBg);

  // Batch static rigid sub-meshes on every articulated bone so the detailed human admin rig renders in minimal draw calls
  const admSkip = new Set<THREE.Object3D>([
    upperBody,
    headGroup,
    leftArm,
    rightArm,
    leftArmRig.elbowJoint,
    rightArmRig.elbowJoint,
    leftLeg,
    rightLeg,
    leftLegRig.kneeJoint,
    rightLegRig.kneeJoint,
    vestMesh,
    weaponAnchor,
    muzzleFlash,
    admFlashLens,
    admFlashBeam,
    reactorGroup,
    haloGroup,
    holoCrown,
  ]);
  const admDynSlots = new Map<THREE.Material, string>([
    [matBloodEmber, 'ember'],
    [matAshEmber, 'ash'],
  ]);
  const admDynLookup: Record<string, THREE.Material> = {
    ember: matBloodEmber,
    ash: matAshEmber,
  };
  bakeRigidBoneStaticMeshes(bodyGroup, admSkip, 'adm:human:body', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(upperBody, admSkip, 'adm:human:upper', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(headGroup, admSkip, 'adm:human:head', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(leftArm, admSkip, 'adm:human:lArm', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(rightArm, admSkip, 'adm:human:rArm', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(leftArmRig.elbowJoint, admSkip, 'adm:human:lElb', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(rightArmRig.elbowJoint, admSkip, 'adm:human:rElb', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(leftLeg, admSkip, 'adm:human:lLeg', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(rightLeg, admSkip, 'adm:human:rLeg', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(leftLegRig.kneeJoint, admSkip, 'adm:human:lKnee', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(rightLegRig.kneeJoint, admSkip, 'adm:human:rKnee', admDynSlots, admDynLookup);
  bakeRigidBoneStaticMeshes(groundAura, admSkip, 'adm:human:aura', admDynSlots, admDynLookup);

  const rig: SwatPlayerRig = {
    group,
    bodyGroup,
    upperBody,
    headGroup,
    leftArm,
    rightArm,
    leftElbow: leftArmRig.elbowJoint,
    rightElbow: rightArmRig.elbowJoint,
    leftLeg,
    rightLeg,
    leftKnee: leftLegRig.kneeJoint,
    rightKnee: rightLegRig.kneeJoint,
    vestMesh,
    weaponAnchor,
    muzzleFlash,
    flashlightLens: admFlashLens,
    flashlightBeam: admFlashBeam,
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
      glowMat: matBloodEmber,
      violetGlowMat: matAshEmber,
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

  // DETAILED HANDSOME HUMAN SURVIVOR — Fitted Field Jacket over Charcoal Henley, Rolled Sleeves, Tactical Watch, Leather Harness & Survival Pack
  const matJacket = getSharedMat('surv:jacket', () =>
    new THREE.MeshStandardMaterial({
      map: getHorrorGarmentTexture(0x28302b, 0.24),
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.08,
    })
  );
  const matHenley = getSharedMat('surv:henley', () =>
    new THREE.MeshStandardMaterial({
      map: getHorrorGarmentTexture(0x1f2326, 0.18),
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.04,
    })
  );
  const matTrousers = getSharedMat('surv:trousers', () =>
    new THREE.MeshStandardMaterial({
      map: getHorrorGarmentTexture(0x1a1f24, 0.22),
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const matPlateIron = getSharedMat('surv:plateIron', () =>
    new THREE.MeshStandardMaterial({
      map: getTacticalWeaponHullTexture(0x2a2f32, 0x485054),
      color: 0xffffff,
      roughness: 0.56,
      metalness: 0.54,
      envMapIntensity: 0.34,
    })
  );
  const matLeather = getSharedMat('surv:leather', () =>
    new THREE.MeshStandardMaterial({
      color: 0x261a14,
      roughness: 0.68,
      metalness: 0.18,
    })
  );
  const matLeatherDark = getSharedMat('surv:leatherDark', () =>
    new THREE.MeshStandardMaterial({
      color: 0x131416,
      roughness: 0.72,
      metalness: 0.22,
    })
  );
  const matBandage = getSharedMat('surv:bandage', () =>
    new THREE.MeshStandardMaterial({
      map: getHorrorGarmentTexture(0xb0aa9c, 0.48),
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const matBrass = getSharedMat('surv:brass', () =>
    new THREE.MeshStandardMaterial({
      color: 0x9b7e4c,
      roughness: 0.38,
      metalness: 0.78,
      envMapIntensity: 0.4,
    })
  );
  const matSteelTag = getSharedMat('surv:steelTag', () =>
    new THREE.MeshStandardMaterial({
      color: 0xadb6bc,
      roughness: 0.3,
      metalness: 0.85,
      envMapIntensity: 0.45,
    })
  );
  const matRustedSteel = getSharedMat('surv:rustSteel', () =>
    new THREE.MeshStandardMaterial({
      color: 0x3b2c25,
      roughness: 0.68,
      metalness: 0.68,
    })
  );
  const matSkin = getSharedMat('human:skin:survivor', () =>
    new THREE.MeshStandardMaterial({
      map: getHumanSkinTexture('survivor'),
      color: 0xffffff,
      roughness: 0.64,
      metalness: 0.02,
      envMapIntensity: 0.16,
    })
  );
  const matSquadAccent = getSharedMat(`surv:badge:${badgeHex}`, () =>
    new THREE.MeshBasicMaterial({ color: badgeHex, toneMapped: false })
  );

  // 1. Articulated Rugged Cargo Trousers, Drop-Leg Holster & Laced Combat Boots
  const buildLeg = (isRight: boolean) => {
    const leg = new THREE.Group();
    const s = isRight ? 1 : -1;
    leg.position.set(s * 0.14, 0.88, 0);

    leg.add(new THREE.Mesh(geoSphere(0.102, 8, 6), matTrousers));
    const thigh = new THREE.Mesh(geoCyl(0.105, 0.085, 0.39, 10), matTrousers);
    thigh.position.y = -0.2;
    const cargoPocket = box(0.05, 0.15, 0.118, matJacket, s * 0.092, -0.2, 0.01);

    const kneeJoint = new THREE.Group();
    kneeJoint.position.set(0, -0.41, 0);
    const knee = new THREE.Mesh(geoSphere(0.084, 8, 6), matTrousers);
    const kneePad = box(0.112, 0.12, 0.05, matLeatherDark, 0, 0, 0.074);
    const shin = new THREE.Mesh(geoCyl(0.082, 0.066, 0.34, 10), matTrousers);
    shin.position.set(0, -0.19, -0.006);
    const boot = box(0.15, 0.11, 0.268, matLeather, 0, -0.425, 0.045);
    const bootCuff = new THREE.Mesh(geoCyl(0.074, 0.074, 0.06, 8), matLeather);
    bootCuff.position.set(0, -0.355, 0.008);
    const bootSole = box(0.156, 0.028, 0.274, matLeatherDark, 0, -0.472, 0.045);
    kneeJoint.add(knee, kneePad, shin, boot, bootCuff, bootSole);

    leg.add(thigh, cargoPocket, kneeJoint);
    if (isRight) {
      const holster = box(0.066, 0.175, 0.122, matLeather, 0.104, -0.18, 0.02);
      const holsterStrap = box(0.125, 0.026, 0.14, matLeatherDark, 0.04, -0.13, 0.01);
      leg.add(holster, holsterStrap);
    } else {
      const thighBandage = new THREE.Mesh(geoCyl(0.096, 0.09, 0.082, 8), matBandage);
      thighBandage.position.y = -0.28;
      leg.add(thighBandage);
    }
    return { leg, kneeJoint };
  };
  const leftLegRig = buildLeg(false);
  const rightLegRig = buildLeg(true);
  const leftLeg = leftLegRig.leg;
  const rightLeg = rightLegRig.leg;
  bodyGroup.add(leftLeg, rightLeg);

  // 2. Pelvis, Brown Leather Belt, Brass Buckle, Hip Canteen & Combat Knife Sheath
  const pelvis = new THREE.Mesh(geoCyl(0.204, 0.178, 0.21, 10), matTrousers);
  pelvis.scale.set(1.15, 1, 0.82);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(geoCyl(0.22, 0.22, 0.082, 10), matLeather);
  belt.scale.set(1.16, 1, 0.85);
  belt.position.y = 0.97;
  const buckle = box(0.084, 0.064, 0.036, matBrass, 0, 0.97, 0.19);
  const canteen = new THREE.Mesh(geoCyl(0.052, 0.054, 0.115, 8), matPlateIron);
  canteen.position.set(-0.23, 0.94, -0.02);
  const knifeSheath = box(0.034, 0.21, 0.052, matLeather, 0.23, 0.94, 0.04);
  knifeSheath.rotation.x = 0.28;
  const knifeHilt = new THREE.Mesh(geoCyl(0.017, 0.017, 0.085, 6), matBrass);
  knifeHilt.position.set(0.23, 1.055, 0.068);
  knifeHilt.rotation.x = 0.28;
  bodyGroup.add(pelvis, belt, buckle, canteen, knifeSheath, knifeHilt);

  // 3. Upper Body Pivot (fitted charcoal henley shirt, open-front field jacket, dog-tag chain, leather harness & survival backpack)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.02, 0);
  bodyGroup.add(upperBody);

  // Athletic torso in fitted dark charcoal henley shirt
  const torso = new THREE.Mesh(geoCyl(0.268, 0.202, 0.52, 10), matHenley);
  torso.scale.set(1.15, 1, 0.8);
  torso.position.y = 0.24;
  torso.castShadow = true;
  upperBody.add(torso);

  // Open-collar weathered survival field jacket panels & structured collar
  [-1, 1].forEach((side) => {
    const jacketPanel = box(0.156, 0.49, 0.218, matJacket, side * 0.178, 0.245, -0.01);
    const jacketLapel = box(0.078, 0.18, 0.046, matJacket, side * 0.125, 0.42, 0.192);
    jacketLapel.rotation.z = side * 0.26;
    const chestPocket = box(0.084, 0.095, 0.028, matJacket, side * 0.165, 0.31, 0.2);
    upperBody.add(jacketPanel, jacketLapel, chestPocket);
  });
  const jacketBack = box(0.45, 0.5, 0.14, matJacket, 0, 0.245, -0.13);
  const jacketCollar = new THREE.Mesh(geoCyl(0.172, 0.165, 0.095, 10, 1, true, Math.PI * 0.4, Math.PI * 1.2), matJacket);
  jacketCollar.position.set(0, 0.515, -0.015);
  upperBody.add(jacketBack, jacketCollar);

  // Visible upper chest collarbone skin V-neck + steel dog tags resting on henley chest
  const chestV = new THREE.Mesh(geoSphere(0.082, 8, 6), matSkin);
  chestV.scale.set(1.05, 0.72, 0.52);
  chestV.position.set(0, 0.505, 0.125);
  const dogTag = box(0.032, 0.05, 0.008, matSteelTag, 0.014, 0.415, 0.214);
  dogTag.rotation.z = -0.12;
  const dogTag2 = box(0.032, 0.05, 0.008, matSteelTag, -0.008, 0.405, 0.216);
  dogTag2.rotation.z = 0.14;
  upperBody.add(chestV, dogTag, dogTag2);

  // Cross-chest leather tactical sling strap, shoulder radio mic & hip mag pouches
  const chestStrap = box(0.052, 0.54, 0.034, matLeather, 0, 0.26, 0.215);
  chestStrap.rotation.z = 0.54;
  const strapBuckle = box(0.064, 0.038, 0.04, matBrass, -0.09, 0.35, 0.22);
  strapBuckle.rotation.z = 0.54;
  for (let m = -1; m <= 1; m++) {
    const pouch = box(0.068, 0.125, 0.05, matLeatherDark, m * 0.084, 0.14, 0.218);
    upperBody.add(pouch);
  }
  const shoulderMic = box(0.04, 0.068, 0.032, matLeatherDark, -0.17, 0.435, 0.185);
  // Clipped tactical chest/shoulder flashlight with anodized barrel, glowing lens & volumetric fog beam
  const survFlashBody = new THREE.Mesh(geoCyl(0.023, 0.021, 0.145, 8), matLeatherDark);
  survFlashBody.rotation.x = Math.PI / 2;
  survFlashBody.position.set(-0.205, 0.435, 0.215);
  const survFlashBezel = new THREE.Mesh(geoCyl(0.031, 0.024, 0.036, 8), matSteelTag);
  survFlashBezel.rotation.x = Math.PI / 2;
  survFlashBezel.position.set(-0.205, 0.435, 0.292);
  const survFlashLens = new THREE.Mesh(
    geoCyl(0.026, 0.026, 0.012, 8),
    new THREE.MeshBasicMaterial({ color: 0xedf6ff, transparent: true, opacity: 0.95 })
  );
  survFlashLens.rotation.x = Math.PI / 2;
  survFlashLens.position.set(-0.205, 0.435, 0.31);
  const survFlashBeam = new THREE.Mesh(
    geoCone(0.95, 5.2, 12),
    new THREE.MeshBasicMaterial({
      color: 0xdcebf6,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  survFlashBeam.rotation.x = -Math.PI / 2;
  survFlashBeam.position.set(-0.205, 0.415, 2.91);
  upperBody.add(chestStrap, strapBuckle, shoulderMic, survFlashBody, survFlashBezel, survFlashLens, survFlashBeam);

  // Survival Canvas Backpack: Bedroll, Med-Pouch with Crimson Cross & Strapped Rusted Crowbar
  const pack = box(0.27, 0.31, 0.15, matJacket, 0, 0.22, -0.245);
  const packPatchMat = getSharedMat('surv:patchBack', () =>
    new THREE.MeshStandardMaterial({
      map: getSwatPatchTexture('WARD-04', 'SURVIVOR'),
      roughness: 0.72,
      metalness: 0.14,
    })
  );
  const backPatch = box(0.22, 0.1, 0.02, packPatchMat, 0, 0.28, -0.322);
  const bedroll = new THREE.Mesh(geoCyl(0.052, 0.052, 0.3, 8), matBandage);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.405, -0.245);
  const medPouch = box(0.13, 0.11, 0.046, matBandage, 0, 0.135, -0.326);
  const medCrossV = box(0.022, 0.062, 0.014, bloodFleshMat, 0, 0.135, -0.352);
  const medCrossH = box(0.062, 0.022, 0.014, bloodFleshMat, 0, 0.135, -0.352);
  const crowbar = new THREE.Mesh(geoCyl(0.012, 0.012, 0.54, 6), matRustedSteel);
  crowbar.position.set(0.13, 0.3, -0.305);
  crowbar.rotation.z = -0.22;
  const crowbarHook = new THREE.Mesh(geoTorus(0.036, 0.011, 5, 6, Math.PI), matRustedSteel);
  crowbarHook.position.set(0.18, 0.55, -0.305);
  crowbarHook.rotation.z = -0.4;
  const antenna = new THREE.Mesh(geoCyl(0.005, 0.008, 0.4, 6), matLeatherDark);
  antenna.position.set(-0.135, 0.46, -0.245);
  upperBody.add(pack, backPatch, bedroll, medPouch, medCrossV, medCrossH, crowbar, crowbarHook, antenna);

  // Heavy Ballistic Armor Upgrade Layer (`vestMesh` toggled cleanly over jacket when armor purchased)
  const vestMesh = new THREE.Group();
  const carrier = new THREE.Mesh(geoCyl(0.282, 0.238, 0.38, 8), matPlateIron);
  carrier.scale.set(1.16, 1, 0.86);
  carrier.position.set(0, 0.26, 0.006);
  vestMesh.add(carrier);
  [-1, 1].forEach((side) => {
    const p = box(0.19, 0.155, 0.21, matPlateIron, side * 0.35, 0.445, 0.01);
    p.rotation.z = -side * 0.34;
    p.add(box(0.09, 0.022, 0.13, matSquadAccent, side * 0.032, 0.056, 0));
    vestMesh.add(p);
  });
  vestMesh.visible = false;
  upperBody.add(vestMesh);

  // 4. Sculpted Handsome Human Survivor Head (unmasked face, expressive eyes, sculpted nose/jaw, swept dark chestnut hair!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.675, 0.01);
  upperBody.add(headGroup);
  buildHandsomeHumanHead(headGroup, 'survivor');

  // 5. Articulated Human Survivor Arms — Rolled Field Jacket Sleeves, Exposed Muscular Forearms, Tactical Watch & Fingerless Gloves
  const buildArm = (isRight: boolean) => {
    const s = isRight ? 1 : -1;
    const arm = new THREE.Group();
    arm.rotation.order = 'YXZ';
    arm.position.set(s * 0.312, 0.425, 0.018);
    arm.add(new THREE.Mesh(geoSphere(0.09, 8, 6), matJacket));
    const upper = new THREE.Mesh(geoCyl(0.075, 0.064, 0.245, 8), matJacket);
    upper.position.y = -0.125;
    const sleeveStrip = box(0.022, 0.064, 0.076, matSquadAccent, s * 0.066, -0.095, 0);

    const elbowJoint = new THREE.Group();
    elbowJoint.position.set(0, -0.255, 0);
    // Rolled-up jacket cuff just below elbow
    const rolledCuff = new THREE.Mesh(geoCyl(0.068, 0.064, 0.068, 8), matJacket);
    rolledCuff.position.set(0, -0.025, 0.005);
    // Natural human forearm skin
    const fore = new THREE.Mesh(geoCyl(0.056, 0.045, 0.2, 8), matSkin);
    fore.position.set(0, -0.125, 0.015);
    // Fingerless leather combat glove + human knuckles
    const glove = new THREE.Mesh(geoSphere(0.046, 7, 6), matLeatherDark);
    glove.scale.set(0.95, 1.06, 0.84);
    glove.position.set(0, -0.238, 0.026);
    const knuckles = box(0.048, 0.026, 0.04, matSkin, 0, -0.264, 0.032);
    elbowJoint.add(rolledCuff, fore, glove, knuckles);
    if (!isRight) {
      // Tactical steel field watch on left wrist
      const watchStrap = new THREE.Mesh(geoCyl(0.05, 0.05, 0.026, 8), matLeatherDark);
      watchStrap.position.set(0, -0.195, 0.02);
      const watchFace = box(0.028, 0.03, 0.016, matSteelTag, -0.04, -0.195, 0.024);
      elbowJoint.add(watchStrap, watchFace);
    } else {
      // Subtle survivor gauze wrap on right forearm
      const bandageWrap = new THREE.Mesh(geoCyl(0.055, 0.052, 0.075, 8), matBandage);
      bandageWrap.position.set(0, -0.145, 0.016);
      elbowJoint.add(bandageWrap);
    }

    arm.add(upper, sleeveStrip, elbowJoint);
    return { arm, elbowJoint };
  };
  const leftArmRig = buildArm(false);
  const rightArmRig = buildArm(true);
  const leftArm = leftArmRig.arm;
  const rightArm = rightArmRig.arm;
  leftArm.rotation.set(-1.26, 0.78, -0.08);
  rightArm.rotation.set(-1.25, -0.16, 0);
  upperBody.add(leftArm, rightArm);

  // 6. Live Held Weapon Anchor + Realistic Warm Gunpowder Muzzle Flash
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.24, 0.23, 0.42);
  weaponAnchor.rotation.y = Math.PI;
  weaponAnchor.scale.setScalar(1.18);
  upperBody.add(weaponAnchor);

  const muzzleFlash = new THREE.Mesh(
    geoCone(0.11, 0.32, 6),
    getSharedMat('swat:muzzleFlash', () =>
      new THREE.MeshBasicMaterial({ color: 0xffe4ad, transparent: true, opacity: 0.9, toneMapped: false })
    )
  );
  muzzleFlash.rotation.x = Math.PI / 2;
  muzzleFlash.position.set(0.24, 0.25, 1.05);
  muzzleFlash.visible = false;
  upperBody.add(muzzleFlash);

  // 7. Downed SOS Beacon & Overhead Callsign + HP Bar (attached to upright outer group!)
  const beacon = new THREE.Mesh(
    geoCyl(0.08, 0.3, 7.5, 6),
    getSharedMat('swat:beacon', () =>
      new THREE.MeshBasicMaterial({ color: 0x9e2222, transparent: true, opacity: 0.48 })
    )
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
    getSharedMat('swat:hpBg', () => new THREE.MeshBasicMaterial({ color: 0x0a0e10, side: THREE.DoubleSide }))
  );
  hpBarBg.position.set(0, 2.04, 0);
  const hpBarFill = new THREE.Mesh(
    geoPlane(0.88, 0.065),
    getSharedMat('swat:hpFill', () => new THREE.MeshBasicMaterial({ color: 0x4c7c66, side: THREE.DoubleSide }))
  );
  hpBarFill.position.set(0, 0, 0.01);
  hpBarBg.add(hpBarFill);
  hpBarBg.visible = showTag;
  group.add(hpBarBg);

  // Batch static rigid sub-meshes on every articulated bone so the detailed human survivor renders in minimal draw calls
  const survSkip = new Set<THREE.Object3D>([
    upperBody,
    headGroup,
    leftArm,
    rightArm,
    leftArmRig.elbowJoint,
    rightArmRig.elbowJoint,
    leftLeg,
    rightLeg,
    leftLegRig.kneeJoint,
    rightLegRig.kneeJoint,
    vestMesh,
    weaponAnchor,
    muzzleFlash,
    survFlashLens,
    survFlashBeam,
  ]);
  const survDynSlots = new Map<THREE.Material, string>([[matSquadAccent, 'badge']]);
  const survDynLookup: Record<string, THREE.Material> = { badge: matSquadAccent };
  bakeRigidBoneStaticMeshes(bodyGroup, survSkip, 'surv:human:body', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(upperBody, survSkip, 'surv:human:upper', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(headGroup, survSkip, 'surv:human:head', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(leftArm, survSkip, 'surv:human:lArm', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(rightArm, survSkip, 'surv:human:rArm', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(leftArmRig.elbowJoint, survSkip, 'surv:human:lElb', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(rightArmRig.elbowJoint, survSkip, 'surv:human:rElb', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(leftLeg, survSkip, 'surv:human:lLeg', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(rightLeg, survSkip, 'surv:human:rLeg', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(leftLegRig.kneeJoint, survSkip, 'surv:human:lKnee', survDynSlots, survDynLookup);
  bakeRigidBoneStaticMeshes(rightLegRig.kneeJoint, survSkip, 'surv:human:rKnee', survDynSlots, survDynLookup);

  const rig: SwatPlayerRig = {
    group,
    bodyGroup,
    upperBody,
    headGroup,
    leftArm,
    rightArm,
    leftElbow: leftArmRig.elbowJoint,
    rightElbow: rightArmRig.elbowJoint,
    leftLeg,
    rightLeg,
    leftKnee: leftLegRig.kneeJoint,
    rightKnee: rightLegRig.kneeJoint,
    vestMesh,
    weaponAnchor,
    muzzleFlash,
    flashlightLens: survFlashLens,
    flashlightBeam: survFlashBeam,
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

