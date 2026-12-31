import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MapStage } from './config';
import {
  AABB3D,
  getWalkableGroundHeight,
  RampSlopeDir,
  SECTOR_SIM_THEMES,
  SectorBunkerSpec,
  WalkableSurfaceSpec,
} from './tacticalTheme';
import {
  BLOOM_TEXTURES,
  createBloomHalo,
  createSimCrateTexture,
  createSimGridFloorTexture,
  createSimLaneTexture,
  createSimRoofTexture,
  createSimWallTexture,
  getHorrorBloodDecalTexture,
} from './textures';

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  mapStage: MapStage;
  isDoor?: boolean;
  doorRef?: InteractiveDoor;
  isDeckSlab?: boolean;
}

export interface InteractiveDoor {
  id: string;
  name: string;
  mapStage: MapStage;
  cx: number;
  cz: number;
  isNS: boolean;
  doorW: number;
  doorH: number;
  pivot: THREE.Group;
  panel: THREE.Mesh;
  panelMat: THREE.MeshStandardMaterial;
  hp: number;
  maxHp: number;
  level: number;
  isOpen: boolean;
  isBroken: boolean;
  brokenSwingDir: number;
  swingVel: number;
  damageShake: number;
  collider: ObstacleBox;
}

export interface HouseSpawnSpot {
  x: number;
  z: number;
  mapStage: MapStage;
  name: string;
}

export interface HouseZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  mapStage: MapStage;
  name: string;
}

export interface FlickerLight {
  x: number;
  y: number;
  z: number;
  colorHex: number;
  distance: number;
  decay: number;
  halo?: THREE.Sprite;
  baseIntensity: number;
  phase: number;
  isFire?: boolean;
  isFaulty?: boolean;
  isBeacon?: boolean;
  mapStage: MapStage;
}

export type WorldTrapKind = 'tesla' | 'cryo' | 'flame';

export interface WorldTrap {
  id: string;
  name: string;
  kind: WorldTrapKind;
  accentHex: number;
  mapStage: MapStage;
  x: number;
  z: number;
  radius: number;
  cost: number;
  activeTimer: number;
  cooldownTimer: number;
  tickAccum: number;
  group: THREE.Group;
  fxGroup: THREE.Group;
  ringMesh: THREE.Mesh;
  hazardRingMat: THREE.MeshBasicMaterial;
  statusLedMat: THREE.MeshBasicMaterial;
  halo: THREE.Sprite;
}

export interface ExplosiveBarrel {
  id: string;
  mapStage: MapStage;
  x: number;
  z: number;
  intact: boolean;
  respawnTimer: number;
  chainDelay: number;
  mesh: THREE.Group;
}

export interface JumpPad {
  id: string;
  mapStage: MapStage;
  x: number;
  z: number;
  boostVx: number;
  boostVy: number;
  boostVz: number;
  group: THREE.Group;
  pulseRing: THREE.Mesh;
  chevronMesh: THREE.Mesh;
}

export interface ZipLine {
  id: string;
  label: string;
  mapStage: MapStage;
  start: THREE.Vector3;
  end: THREE.Vector3;
  cableY: number;
  speed: number;
  group: THREE.Group;
  pulleyMesh: THREE.Mesh;
}

export interface WorldMaps {
  mapGroups: Record<MapStage, THREE.Group>;
  obstacles: ObstacleBox[];
  stageObstacles: Record<MapStage, ObstacleBox[]>;
  stageObstacleGrids: Record<MapStage, SpatialBoxGrid<ObstacleBox>>;
  stageWindowOccluders: Record<MapStage, AABB3D[]>;
  stageWindowGrids: Record<MapStage, SpatialBoxGrid<AABB3D>>;
  doors: InteractiveDoor[];
  stageDoors: Record<MapStage, InteractiveDoor[]>;
  houseSpots: HouseSpawnSpot[];
  houseZones: HouseZone[];
  stageHouseZones: Record<MapStage, HouseZone[]>;
  flickeringLights: FlickerLight[];
  stageLights: Record<MapStage, FlickerLight[]>;
  pooledLights: THREE.PointLight[];
  traps: WorldTrap[];
  barrels: ExplosiveBarrel[];
  jumpPads: JumpPad[];
  zipLines: ZipLine[];
  animatedProps: {
    reactorRings: THREE.Mesh[];
    reactorRingGroup: THREE.Group;
    dnaGroup: THREE.Group;
    riftGroup: THREE.Group;
    riftRings: THREE.Mesh[];
    cryoGroup: THREE.Group;
    cryoRings: THREE.Mesh[];
    voidGroup: THREE.Group;
    voidRings: THREE.Mesh[];
    frontierWindmills: THREE.Group[];
    spores: THREE.Points;
    mysteryBox: THREE.Group;
    mysteryBeam: THREE.Mesh;
    mysteryPos: Record<MapStage, THREE.Vector3>;
  };
  ambientLight: THREE.AmbientLight;
  hemiLight: THREE.HemisphereLight;
  dirLight: THREE.DirectionalLight;
  activateMap: (stage: MapStage) => void;
  setLightQuality: (qualityPct: number) => void;
  updateDayNight: (dayPhase: number, centerX?: number, centerZ?: number) => number;
  resetDoors: () => void;
  resetWorldInteractables: (onlyBarrels?: boolean) => void;
  flowField: FlowFieldNav;
  walkableSurfaces: Record<MapStage, WalkableSurfaceSpec[]>;
  getGroundHeight: (stage: MapStage, x: number, z: number, currentY: number, stepUp?: number) => number;
}

export class SpatialBoxGrid<T extends { minX: number; maxX: number; minZ: number; maxZ: number }> {
  private readonly cellSize: number;
  private readonly invCell: number;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: Array<number[] | undefined>;
  private readonly items: readonly T[];
  private readonly stamps: Uint32Array;
  private currentStamp = 0;

  constructor(items: readonly T[], halfSpan: number, cellSize = 8) {
    this.items = items;
    this.cellSize = cellSize;
    this.invCell = 1 / cellSize;
    this.minX = -halfSpan;
    this.minZ = -halfSpan;
    this.cols = Math.max(1, Math.ceil((halfSpan * 2) / cellSize));
    this.rows = this.cols;
    this.cells = new Array(this.cols * this.rows);
    this.stamps = new Uint32Array(items.length);

    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      const gx0 = this.clampCol(Math.floor((b.minX - this.minX) * this.invCell));
      const gx1 = this.clampCol(Math.floor((b.maxX - this.minX) * this.invCell));
      const gz0 = this.clampRow(Math.floor((b.minZ - this.minZ) * this.invCell));
      const gz1 = this.clampRow(Math.floor((b.maxZ - this.minZ) * this.invCell));
      for (let gz = gz0; gz <= gz1; gz++) {
        const rowOff = gz * this.cols;
        for (let gx = gx0; gx <= gx1; gx++) {
          const idx = rowOff + gx;
          let bucket = this.cells[idx];
          if (!bucket) {
            bucket = [];
            this.cells[idx] = bucket;
          }
          bucket.push(i);
        }
      }
    }
  }

  private clampCol(gx: number): number {
    return gx < 0 ? 0 : gx >= this.cols ? this.cols - 1 : gx;
  }

  private clampRow(gz: number): number {
    return gz < 0 ? 0 : gz >= this.rows ? this.rows - 1 : gz;
  }

  private nextStamp(): number {
    this.currentStamp = (this.currentStamp + 1) >>> 0;
    if (this.currentStamp === 0) {
      this.stamps.fill(0);
      this.currentStamp = 1;
    }
    return this.currentStamp;
  }

  /** Iterates every unique box whose cell footprint overlaps [minX..maxX] x [minZ..maxZ]. Return true from cb to stop early. */
  public queryAABB(minX: number, maxX: number, minZ: number, maxZ: number, cb: (item: T) => boolean | void): boolean {
    if (this.items.length === 0) return false;
    const gx0 = this.clampCol(Math.floor((minX - this.minX) * this.invCell));
    const gx1 = this.clampCol(Math.floor((maxX - this.minX) * this.invCell));
    const gz0 = this.clampRow(Math.floor((minZ - this.minZ) * this.invCell));
    const gz1 = this.clampRow(Math.floor((maxZ - this.minZ) * this.invCell));
    const stamp = this.nextStamp();
    for (let gz = gz0; gz <= gz1; gz++) {
      const rowOff = gz * this.cols;
      for (let gx = gx0; gx <= gx1; gx++) {
        const bucket = this.cells[rowOff + gx];
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const idx = bucket[k];
          if (this.stamps[idx] === stamp) continue;
          this.stamps[idx] = stamp;
          if (cb(this.items[idx]) === true) return true;
        }
      }
    }
    return false;
  }

  /** Traverses only grid cells along the 2D segment (ax,az)->(bx,bz) inflated by pad using fast DDA stepping. */
  public querySegment(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    pad: number,
    cb: (item: T) => boolean
  ): boolean {
    if (this.items.length === 0) return false;
    const minX = (ax < bx ? ax : bx) - pad;
    const maxX = (ax > bx ? ax : bx) + pad;
    const minZ = (az < bz ? az : bz) - pad;
    const maxZ = (az > bz ? az : bz) + pad;
    const gxMin = this.clampCol(Math.floor((minX - this.minX) * this.invCell));
    const gxMax = this.clampCol(Math.floor((maxX - this.minX) * this.invCell));
    const gzMin = this.clampRow(Math.floor((minZ - this.minZ) * this.invCell));
    const gzMax = this.clampRow(Math.floor((maxZ - this.minZ) * this.invCell));

    // Short segments (<= 2x2 cell bounding box): direct cell loop is faster than DDA setup
    if (gxMax - gxMin <= 2 && gzMax - gzMin <= 2) {
      return this.queryAABB(minX, maxX, minZ, maxZ, cb);
    }

    const stamp = this.nextStamp();
    const visitCell = (gx: number, gz: number): boolean => {
      if (gx < 0 || gx >= this.cols || gz < 0 || gz >= this.rows) return false;
      const bucket = this.cells[gz * this.cols + gx];
      if (!bucket) return false;
      for (let k = 0; k < bucket.length; k++) {
        const idx = bucket[k];
        if (this.stamps[idx] === stamp) continue;
        this.stamps[idx] = stamp;
        if (cb(this.items[idx])) return true;
      }
      return false;
    };

    // Fast supercover 2D DDA with optional 1-cell padding halo when pad > 0
    const padCells = pad > 0 ? 1 : 0;
    const fx0 = (ax - this.minX) * this.invCell;
    const fz0 = (az - this.minZ) * this.invCell;
    const fx1 = (bx - this.minX) * this.invCell;
    const fz1 = (bz - this.minZ) * this.invCell;
    let cx = this.clampCol(Math.floor(fx0));
    let cz = this.clampRow(Math.floor(fz0));
    const endX = this.clampCol(Math.floor(fx1));
    const endZ = this.clampRow(Math.floor(fz1));

    const dx = fx1 - fx0;
    const dz = fz1 - fz0;
    const stepX = dx >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : 1e9;
    const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : 1e9;
    let tMaxX = dx !== 0 ? ((dx > 0 ? Math.floor(fx0) + 1 - fx0 : fx0 - Math.floor(fx0)) * tDeltaX) : 1e9;
    let tMaxZ = dz !== 0 ? ((dz > 0 ? Math.floor(fz0) + 1 - fz0 : fz0 - Math.floor(fz0)) * tDeltaZ) : 1e9;

    const maxSteps = (gxMax - gxMin) + (gzMax - gzMin) + 4;
    for (let s = 0; s <= maxSteps; s++) {
      if (padCells === 0) {
        if (visitCell(cx, cz)) return true;
      } else {
        for (let oz = -1; oz <= 1; oz++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (visitCell(cx + ox, cz + oz)) return true;
          }
        }
      }
      if (cx === endX && cz === endZ) break;
      if (tMaxX < tMaxZ) {
        cx += stepX;
        tMaxX += tDeltaX;
      } else if (tMaxZ < tMaxX) {
        cz += stepZ;
        tMaxZ += tDeltaZ;
      } else {
        // Exact corner crossing: visit both adjacent cells
        if (visitCell(cx + stepX, cz)) return true;
        if (visitCell(cx, cz + stepZ)) return true;
        cx += stepX;
        cz += stepZ;
        tMaxX += tDeltaX;
        tMaxZ += tDeltaZ;
      }
      if (cx < gxMin - 1 || cx > gxMax + 1 || cz < gzMin - 1 || cz > gzMax + 1) break;
    }
    return false;
  }
}

export class FlowFieldNav {
  private static readonly MAX_CELLS = 160 * 160;
  private cellSize = 1.0;
  private halfSpan = 56;
  private gridW = 112;
  private blocked: Uint8Array;
  private cellHouseIdx: Int16Array;
  private dist = new Int16Array(FlowFieldNav.MAX_CELLS);
  private dirX = new Float32Array(FlowFieldNav.MAX_CELLS);
  private dirZ = new Float32Array(FlowFieldNav.MAX_CELLS);
  private queue = new Int32Array(FlowFieldNav.MAX_CELLS);
  private stageHouses: HouseZone[] = [];
  private lastCell = -1;
  private lastGoalHouseIdx = -1;
  private lastMultiSig = '';
  private bakeGen = 0;

  constructor(sharedSource?: FlowFieldNav) {
    if (sharedSource) {
      this.blocked = sharedSource.blocked;
      this.cellHouseIdx = sharedSource.cellHouseIdx;
      this.syncStaticGridFrom(sharedSource);
    } else {
      this.blocked = new Uint8Array(FlowFieldNav.MAX_CELLS);
      this.cellHouseIdx = new Int16Array(FlowFieldNav.MAX_CELLS);
    }
  }

  public getBakeGen(): number {
    return this.bakeGen;
  }

  /** Shares the already-baked static walkability & house-membership grid from the primary FlowFieldNav with zero re-bake cost. */
  public syncStaticGridFrom(source: FlowFieldNav): void {
    this.cellSize = source.cellSize;
    this.halfSpan = source.halfSpan;
    this.gridW = source.gridW;
    this.blocked = source.blocked;
    this.cellHouseIdx = source.cellHouseIdx;
    this.stageHouses = source.stageHouses;
    this.bakeGen = source.bakeGen;
    this.lastCell = -1;
    this.lastGoalHouseIdx = -1;
    this.lastMultiSig = '';
  }

  private toGrid(v: number): number {
    return Math.max(0, Math.min(this.gridW - 1, Math.floor((v + this.halfSpan) / this.cellSize)));
  }

  private getHouseIndexAt(x: number, z: number): number {
    for (let i = 0; i < this.stageHouses.length; i++) {
      const h = this.stageHouses[i];
      if (x >= h.minX && x <= h.maxX && z >= h.minZ && z <= h.maxZ) return i;
    }
    return -1;
  }

  private getHouseAt(x: number, z: number): HouseZone | null {
    const idx = this.getHouseIndexAt(x, z);
    return idx >= 0 ? this.stageHouses[idx] : null;
  }

  public bake(
    obstacles: ObstacleBox[],
    doors: InteractiveDoor[],
    houseZones: HouseZone[],
    mapStage: MapStage,
    walkableSurfaces?: readonly WalkableSurfaceSpec[]
  ): void {
    if (mapStage === 7) {
      this.cellSize = 1.5;
      this.halfSpan = 117;
      this.gridW = 156;
    } else if (mapStage === 1) {
      // Shibuya Fog 175m district: 1.25m cells keep door carving crisp (144x144 < MAX_CELLS)
      this.cellSize = 1.25;
      this.halfSpan = 90;
      this.gridW = 144;
    } else {
      this.cellSize = 1.0;
      this.halfSpan = 56;
      this.gridW = 112;
    }
    this.stageHouses = houseZones.filter((h) => h.mapStage === mapStage);
    this.blocked.fill(0);

    const basePad = mapStage === 7 ? 0.25 : mapStage === 1 ? 0.3 : 0.34;
    const minSpan = this.cellSize + 0.16;
    for (let oi = 0; oi < obstacles.length; oi++) {
      const ob = obstacles[oi];
      if (ob.mapStage !== mapStage || ob.isDoor || ob.minY > 1.8 || ob.maxY < 0.35) continue;
      const obW = ob.maxX - ob.minX;
      const obD = ob.maxZ - ob.minZ;
      const padX = Math.max(basePad, (minSpan - obW) * 0.5);
      const padZ = Math.max(basePad, (minSpan - obD) * 0.5);
      const minX = ob.minX - padX;
      const maxX = ob.maxX + padX;
      const minZ = ob.minZ - padZ;
      const maxZ = ob.maxZ + padZ;
      const gx0 = this.toGrid(minX);
      const gx1 = this.toGrid(maxX);
      const gz0 = this.toGrid(minZ);
      const gz1 = this.toGrid(maxZ);
      for (let gz = gz0; gz <= gz1; gz++) {
        const wz = -this.halfSpan + (gz + 0.5) * this.cellSize;
        if (wz < minZ || wz > maxZ) continue;
        const row = gz * this.gridW;
        for (let gx = gx0; gx <= gx1; gx++) {
          const wx = -this.halfSpan + (gx + 0.5) * this.cellSize;
          if (wx >= minX && wx <= maxX) {
            this.blocked[row + gx] = 1;
          }
        }
      }
    }

    // Explicitly carve walkable corridors through every doorway so bunkers connect cleanly in & out
    for (const d of doors) {
      if (d.mapStage !== mapStage) continue;
      const halfOpen = Math.min(d.doorW * 0.5 - 0.22, Math.max(this.cellSize * 0.55, d.doorW * 0.42));
      const halfDepth = Math.max(1.85, this.cellSize * 1.45);
      const minX = d.cx - (d.isNS ? halfOpen : halfDepth);
      const maxX = d.cx + (d.isNS ? halfOpen : halfDepth);
      const minZ = d.cz - (d.isNS ? halfDepth : halfOpen);
      const maxZ = d.cz + (d.isNS ? halfDepth : halfOpen);
      const gx0 = this.toGrid(minX);
      const gx1 = this.toGrid(maxX);
      const gz0 = this.toGrid(minZ);
      const gz1 = this.toGrid(maxZ);
      for (let gz = gz0; gz <= gz1; gz++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          this.blocked[gz * this.gridW + gx] = 0;
        }
      }
    }

    // Block ONLY the low-clearance wedge of each ramp (0.95m..1.92m deck height) in FlowField so ground
    // actors cannot clip sideways into the low wedge, while leaving the elevated upper undercroft (>=1.92m)
    // completely open to walk underneath and carving the open front entry apron!
    if (walkableSurfaces) {
      for (const s of walkableSurfaces) {
        if (s.kind !== 'ramp' || !s.slopeDir || s.yLow > 0.75) continue;
        const rise = s.yHigh - s.yLow;
        if (rise > 1.05) {
          const spanX = s.maxX - s.minX;
          const spanZ = s.maxZ - s.minZ;
          const tStart = Math.min(0.85, Math.max(0.18, 0.96 / rise));
          const tEnd = Math.min(0.95, Math.max(tStart, 1.92 / rise));
          if (tEnd > tStart + 0.04) {
            let blkMinX = s.minX - 0.25;
            let blkMaxX = s.maxX + 0.25;
            let blkMinZ = s.minZ - 0.25;
            let blkMaxZ = s.maxZ + 0.25;
            if (s.slopeDir === 'E') {
              blkMinX = s.minX + spanX * tStart;
              blkMaxX = s.minX + spanX * tEnd;
            } else if (s.slopeDir === 'W') {
              blkMinX = s.maxX - spanX * tEnd;
              blkMaxX = s.maxX - spanX * tStart;
            } else if (s.slopeDir === 'S') {
              blkMinZ = s.minZ + spanZ * tStart;
              blkMaxZ = s.minZ + spanZ * tEnd;
            } else {
              blkMinZ = s.maxZ - spanZ * tEnd;
              blkMaxZ = s.maxZ - spanZ * tStart;
            }
            if (blkMinX < blkMaxX && blkMinZ < blkMaxZ) {
              const bgx0 = this.toGrid(blkMinX);
              const bgx1 = this.toGrid(blkMaxX);
              const bgz0 = this.toGrid(blkMinZ);
              const bgz1 = this.toGrid(blkMaxZ);
              for (let gz = bgz0; gz <= bgz1; gz++) {
                for (let gx = bgx0; gx <= bgx1; gx++) {
                  this.blocked[gz * this.gridW + gx] = 1;
                }
              }
            }
          }
        }

        // 2) Explicitly carve ONLY the front entry apron (2.6m in front of low mouth up to 0.9m onto the ramp foot)
        const apronOut = 2.6;
        const apronIn = 0.85;
        const apMinX = s.slopeDir === 'E' ? s.minX - apronOut : s.slopeDir === 'W' ? s.maxX - apronIn : s.minX - 0.25;
        const apMaxX = s.slopeDir === 'W' ? s.maxX + apronOut : s.slopeDir === 'E' ? s.minX + apronIn : s.maxX + 0.25;
        const apMinZ = s.slopeDir === 'S' ? s.minZ - apronOut : s.slopeDir === 'N' ? s.maxZ - apronIn : s.minZ - 0.25;
        const apMaxZ = s.slopeDir === 'N' ? s.maxZ + apronOut : s.slopeDir === 'S' ? s.minZ + apronIn : s.maxZ + 0.25;
        const gx0 = this.toGrid(apMinX);
        const gx1 = this.toGrid(apMaxX);
        const gz0 = this.toGrid(apMinZ);
        const gz1 = this.toGrid(apMaxZ);
        for (let gz = gz0; gz <= gz1; gz++) {
          const wz = -this.halfSpan + (gz + 0.5) * this.cellSize;
          for (let gx = gx0; gx <= gx1; gx++) {
            const wx = -this.halfSpan + (gx + 0.5) * this.cellSize;
            let touchesHouseWall = false;
            for (let hi = 0; hi < this.stageHouses.length; hi++) {
              const h = this.stageHouses[hi];
              if (wx >= h.minX - 0.58 && wx <= h.maxX + 0.58 && wz >= h.minZ - 0.58 && wz <= h.maxZ + 0.58) {
                touchesHouseWall = true;
                break;
              }
            }
            if (touchesHouseWall) continue;
            this.blocked[gz * this.gridW + gx] = 0;
          }
        }
      }
    }

    // Precompute house membership per grid cell to enforce 100% door-only one-way room transitions
    for (let gz = 0; gz < this.gridW; gz++) {
      const wz = -this.halfSpan + (gz + 0.5) * this.cellSize;
      const row = gz * this.gridW;
      for (let gx = 0; gx < this.gridW; gx++) {
        const wx = -this.halfSpan + (gx + 0.5) * this.cellSize;
        this.cellHouseIdx[row + gx] = this.getHouseIndexAt(wx, wz);
      }
    }

    this.lastCell = -1;
    this.lastGoalHouseIdx = -1;
    this.lastMultiSig = '';
    this.bakeGen++;
  }

  public update(px: number, pz: number, force = false, goalIsElevated = false): void {
    const goalHouseIdx = goalIsElevated ? -1 : this.getHouseIndexAt(px, pz);
    const targetHouse = goalHouseIdx >= 0 ? this.stageHouses[goalHouseIdx] : null;
    let gx = this.toGrid(px);
    let gz = this.toGrid(pz);

    const cellMatchesHouse = (cx: number, cz: number): boolean => {
      const wx = -this.halfSpan + (cx + 0.5) * this.cellSize;
      const wz = -this.halfSpan + (cz + 0.5) * this.cellSize;
      return this.getHouseAt(wx, wz) === targetHouse;
    };

    if (this.blocked[gz * this.gridW + gx] || !cellMatchesHouse(gx, gz)) {
      let bestDistSq = Infinity;
      let bestX = gx;
      let bestZ = gz;
      let found = false;
      for (let r = 1; r <= 4 && !found; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const nx = gx + dx;
            const nz = gz + dz;
            if (nx < 0 || nz < 0 || nx >= this.gridW || nz >= this.gridW) continue;
            if (this.blocked[nz * this.gridW + nx]) continue;
            if (!cellMatchesHouse(nx, nz)) continue;
            const wx = -this.halfSpan + (nx + 0.5) * this.cellSize;
            const wz = -this.halfSpan + (nz + 0.5) * this.cellSize;
            const dSq = (wx - px) * (wx - px) + (wz - pz) * (wz - pz);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestX = nx;
              bestZ = nz;
              found = true;
            }
          }
        }
      }
      if (found) {
        gx = bestX;
        gz = bestZ;
      } else if (this.blocked[gz * this.gridW + gx]) {
        for (let r = 1; r <= 4 && !found; r++) {
          for (let dz = -r; dz <= r && !found; dz++) {
            for (let dx = -r; dx <= r && !found; dx++) {
              const nx = gx + dx;
              const nz = gz + dz;
              if (nx < 0 || nz < 0 || nx >= this.gridW || nz >= this.gridW) continue;
              if (!this.blocked[nz * this.gridW + nx]) {
                gx = nx;
                gz = nz;
                found = true;
              }
            }
          }
        }
      }
    }

    const startIdx = gz * this.gridW + gx;
    if (!force && this.lastMultiSig === '' && startIdx === this.lastCell && goalHouseIdx === this.lastGoalHouseIdx) return;
    this.lastCell = startIdx;
    this.lastGoalHouseIdx = goalHouseIdx;
    this.lastMultiSig = '';

    this.dist.fill(9999);
    let head = 0;
    let tail = 0;
    this.dist[startIdx] = 0;
    this.queue[tail++] = startIdx;

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    while (head < tail) {
      const idx = this.queue[head++];
      const curH = this.cellHouseIdx[idx];
      const cx = idx % this.gridW;
      const cz = (idx / this.gridW) | 0;
      const nextD = this.dist[idx] + 1;
      for (let i = 0; i < 4; i++) {
        const nx = cx + dirs[i][0];
        const nz = cz + dirs[i][1];
        if (nx < 0 || nz < 0 || nx >= this.gridW || nz >= this.gridW) continue;
        const nIdx = nz * this.gridW + nx;
        if (this.blocked[nIdx] || this.dist[nIdx] <= nextD) continue;
        // One-way house gate: outside paths NEVER cut through rooms; trapped indoor zombies ALWAYS exit out their door
        const nextH = this.cellHouseIdx[nIdx];
        if (goalHouseIdx === -1) {
          if (curH !== -1 && nextH === -1) continue;
        } else if (curH !== -1 && curH !== goalHouseIdx && nextH === -1) {
          continue;
        }
        this.dist[nIdx] = nextD;
        this.queue[tail++] = nIdx;
      }
    }

    this.computeDirectionsFromDist();
  }

  /**
   * Multi-source weighted BFS used when the player is upstairs on a rooftop/catwalk.
   * Seeds all connected ground ramp entries simultaneously so every ground zombie on the map
   * routes cleanly around buildings, cover walls, and out of doorways straight to the optimal ramp mouth.
   */
  public updateMultiGoal(goals: Array<{ x: number; z: number; cost?: number }>, force = false): void {
    if (goals.length === 0) return;

    const resolved: Array<{ idx: number; cost: number }> = [];
    let sig = '';
    for (let i = 0; i < goals.length; i++) {
      const g = goals[i];
      let gx = this.toGrid(g.x);
      let gz = this.toGrid(g.z);
      if (this.blocked[gz * this.gridW + gx]) {
        let found = false;
        for (let r = 1; r <= 4 && !found; r++) {
          for (let dz = -r; dz <= r && !found; dz++) {
            for (let dx = -r; dx <= r && !found; dx++) {
              const nx = gx + dx;
              const nz = gz + dz;
              if (nx < 0 || nz < 0 || nx >= this.gridW || nz >= this.gridW) continue;
              if (!this.blocked[nz * this.gridW + nx]) {
                gx = nx;
                gz = nz;
                found = true;
              }
            }
          }
        }
      }
      const idx = gz * this.gridW + gx;
      const cost = Math.max(0, Math.round(g.cost ?? 0));
      resolved.push({ idx, cost });
      sig += `${idx}:${cost},`;
    }

    if (!force && sig === this.lastMultiSig && this.lastGoalHouseIdx === -1) return;
    this.lastMultiSig = sig;
    this.lastCell = -1;
    this.lastGoalHouseIdx = -1;

    resolved.sort((a, b) => a.cost - b.cost);
    const minCost = resolved[0].cost;
    const seeds = resolved.map((r) => ({ idx: r.idx, relCost: Math.min(80, r.cost - minCost) }));

    this.dist.fill(9999);
    let head = 0;
    let tail = 0;
    let si = 0;
    const pushDueSeeds = (maxCost: number) => {
      while (si < seeds.length && seeds[si].relCost <= maxCost) {
        const s = seeds[si++];
        if (this.dist[s.idx] > s.relCost) {
          this.dist[s.idx] = s.relCost;
          this.queue[tail++] = s.idx;
        }
      }
    };
    pushDueSeeds(0);

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    while (head < tail || si < seeds.length) {
      if (head === tail) {
        pushDueSeeds(seeds[si].relCost);
        if (head === tail) break;
      }
      const idx = this.queue[head++];
      const curD = this.dist[idx];
      const curH = this.cellHouseIdx[idx];
      pushDueSeeds(curD);
      const cx = idx % this.gridW;
      const cz = (idx / this.gridW) | 0;
      const nextD = curD + 1;
      for (let i = 0; i < 4; i++) {
        const nx = cx + dirs[i][0];
        const nz = cz + dirs[i][1];
        if (nx < 0 || nz < 0 || nx >= this.gridW || nz >= this.gridW) continue;
        const nIdx = nz * this.gridW + nx;
        if (this.blocked[nIdx] || this.dist[nIdx] <= nextD) continue;
        const nextH = this.cellHouseIdx[nIdx];
        if (curH !== -1 && nextH === -1) continue;
        this.dist[nIdx] = nextD;
        this.queue[tail++] = nIdx;
      }
    }

    this.computeDirectionsFromDist();
  }

  private computeDirectionsFromDist(): void {
    const total = this.gridW * this.gridW;
    for (let i = 0; i < total; i++) {
      if (this.dist[i] >= 9999) {
        this.dirX[i] = 0;
        this.dirZ[i] = 0;
        continue;
      }
      const myH = this.cellHouseIdx[i];
      const cx = i % this.gridW;
      const cz = (i / this.gridW) | 0;
      let bestScore = this.dist[i] * 10;
      let bx = 0;
      let bz = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= this.gridW || nz >= this.gridW) continue;
          const nIdx = nz * this.gridW + nx;
          if (this.blocked[nIdx]) continue;
          // Outdoor cells NEVER point into any house room unless the target is specifically inside that house
          const nH = this.cellHouseIdx[nIdx];
          if (myH === -1 && nH !== -1 && nH !== this.lastGoalHouseIdx) continue;
          if (dx !== 0 && dz !== 0) {
            if (this.blocked[cz * this.gridW + nx] || this.blocked[nz * this.gridW + cx]) continue;
          }
          const nd = this.dist[nIdx];
          if (nd >= 9999) continue;
          const stepCost = dx !== 0 && dz !== 0 ? 14 : 10;
          const score = nd * 10 + (stepCost - 10);
          if (score < bestScore) {
            bestScore = score;
            bx = dx;
            bz = dz;
          }
        }
      }
      const len = Math.hypot(bx, bz) || 1;
      this.dirX[i] = bx / len;
      this.dirZ[i] = bz / len;
    }
  }

  public sample(x: number, z: number, out: { x: number; z: number }): boolean {
    const gx = this.toGrid(x);
    const gz = this.toGrid(z);
    const idx = gz * this.gridW + gx;
    const zHouse = this.getHouseAt(x, z);
    const cx = -this.halfSpan + (gx + 0.5) * this.cellSize;
    const cz = -this.halfSpan + (gz + 0.5) * this.cellSize;
    const sameSide = this.getHouseAt(cx, cz) === zHouse;

    let dx = sameSide ? this.dirX[idx] : 0;
    let dz = sameSide ? this.dirZ[idx] : 0;
    if (dx === 0 && dz === 0) {
      let bestDistSq = Infinity;
      for (let r = 1; r <= 2; r++) {
        for (let oz = -r; oz <= r; oz++) {
          for (let ox = -r; ox <= r; ox++) {
            if (Math.abs(ox) !== r && Math.abs(oz) !== r) continue;
            const nx = gx + ox;
            const nz = gz + oz;
            if (nx < 0 || nz < 0 || nx >= this.gridW || nz >= this.gridW) continue;
            const ni = nz * this.gridW + nx;
            if (this.blocked[ni] || (this.dirX[ni] === 0 && this.dirZ[ni] === 0)) continue;
            const ncx = -this.halfSpan + (nx + 0.5) * this.cellSize;
            const ncz = -this.halfSpan + (nz + 0.5) * this.cellSize;
            if (this.getHouseAt(ncx, ncz) !== zHouse) continue;
            const dSq = (ncx - x) * (ncx - x) + (ncz - z) * (ncz - z);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              const toX = ncx - x;
              const toZ = ncz - z;
              const toLen = Math.hypot(toX, toZ) || 1;
              const bx = this.dirX[ni] * 0.72 + (toX / toLen) * 0.28;
              const bz = this.dirZ[ni] * 0.72 + (toZ / toLen) * 0.28;
              const bLen = Math.hypot(bx, bz) || 1;
              dx = bx / bLen;
              dz = bz / bLen;
            }
          }
        }
        if (bestDistSq < Infinity) break;
      }
    }
    if (dx === 0 && dz === 0) return false;
    out.x = dx;
    out.z = dz;
    return true;
  }
}

// =========================================================================
// OVERCAST NOCTURNAL HORROR SKY DOME (COLD SLATE MIST & BROODING CLOUDS)
// =========================================================================
function createMeridianSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#040608');
  grad.addColorStop(0.32, '#080d10');
  grad.addColorStop(0.48, '#10181b');
  grad.addColorStop(0.56, '#0a1013');
  grad.addColorStop(1.0, '#040608');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Brooding nocturnal mist & low overcast cloud strata
  for (let i = 0; i < 42; i++) {
    const cx = (i * 173 + 61) % 1024;
    const cy = 60 + ((i * 59) % 210);
    const rx = 70 + (i % 5) * 44;
    const ry = 18 + (i % 3) * 14;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(32, 46, 50, 0.24)' : 'rgba(18, 26, 30, 0.32)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function buildWorldMaps(scene: THREE.Scene, renderer: THREE.WebGLRenderer): WorldMaps {
  const obstacles: ObstacleBox[] = [];
  const doors: InteractiveDoor[] = [];
  const houseSpots: HouseSpawnSpot[] = [];
  const houseZones: HouseZone[] = [];
  const flickeringLights: FlickerLight[] = [];
  const traps: WorldTrap[] = [];
  const barrels: ExplosiveBarrel[] = [];
  const jumpPads: JumpPad[] = [];
  const zipLines: ZipLine[] = [];
  const walkableSurfaces: Record<MapStage, WalkableSurfaceSpec[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: [],
  };
  const stageWindowOccluders: Record<MapStage, AABB3D[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: [],
  };
  const registerWalkableSurface = (stage: MapStage, spec: WalkableSurfaceSpec): void => {
    walkableSurfaces[stage].push(spec);
  };
  const getGroundHeight = (stage: MapStage, x: number, z: number, currentY: number, stepUp = 0.95): number => {
    return getWalkableGroundHeight(walkableSurfaces[stage], x, z, currentY, stepUp);
  };

  const reactorRings: THREE.Mesh[] = [];
  const reactorRingGroup = new THREE.Group();
  const dnaGroup = new THREE.Group();
  const riftGroup = new THREE.Group();
  const riftRings: THREE.Mesh[] = [];
  const cryoGroup = new THREE.Group();
  const cryoRings: THREE.Mesh[] = [];
  const voidGroup = new THREE.Group();
  const voidRings: THREE.Mesh[] = [];
  const frontierWindmills: THREE.Group[] = [];

  const flowField = new FlowFieldNav();

  // Pitch-dark survival-horror lighting rig (minimal ambient so the weapon-mounted flashlight leads visibility)
  const ambientLight = new THREE.AmbientLight(0x141b20, 0.024);
  const hemiLight = new THREE.HemisphereLight(0x222c34, 0x030406, 0.036);
  const dirLight = new THREE.DirectionalLight(0x5a6b75, 0.08);
  dirLight.position.set(26, 48, 22);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(512, 512);
  dirLight.shadow.camera.near = 6;
  dirLight.shadow.camera.far = 130;
  const sSpan = 52;
  dirLight.shadow.camera.left = -sSpan;
  dirLight.shadow.camera.right = sSpan;
  dirLight.shadow.camera.top = sSpan;
  dirLight.shadow.camera.bottom = -sSpan;
  dirLight.shadow.bias = -0.0008;
  scene.add(ambientLight, hemiLight, dirLight);

  // Fixed 2-slot dynamic PointLight pool (always mounted so shader recompilation never stalls mid-wave, while keeping PBR fragment light cost low)
  const pooledLights: THREE.PointLight[] = [];
  for (let i = 0; i < 2; i++) {
    const pl = new THREE.PointLight(0xe8dfc4, 0, 26, 1.55);
    pl.position.set(0, -100, 0);
    scene.add(pl);
    pooledLights.push(pl);
  }

  const mapGroups: Record<MapStage, THREE.Group> = {
    1: new THREE.Group(),
    2: new THREE.Group(),
    3: new THREE.Group(),
    4: new THREE.Group(),
    5: new THREE.Group(),
    6: new THREE.Group(),
    7: new THREE.Group(),
  };
  let mountedStage: MapStage | null = null;

  const maxAniso = Math.min(8, Math.max(1, renderer.capabilities.getMaxAnisotropy?.() || 1));
  const prepTex = <T extends THREE.Texture>(tex: T): T => {
    tex.anisotropy = maxAniso;
    return tex;
  };

  // Pooled edge geometry + line material caches for crisp crimson/sector vector outlines
  const boxGeoCache = new Map<string, THREE.BoxGeometry>();
  const boxEdgesCache = new Map<string, THREE.EdgesGeometry>();
  const lineMatCache = new Map<string, THREE.LineBasicMaterial>();

  const getBoxGeo = (w: number, h: number, d: number): THREE.BoxGeometry => {
    const k = `${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}`;
    let g = boxGeoCache.get(k);
    if (!g) {
      g = new THREE.BoxGeometry(w, h, d);
      boxGeoCache.set(k, g);
    }
    return g;
  };

  const getBoxEdges = (w: number, h: number, d: number): THREE.EdgesGeometry => {
    const k = `${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}`;
    let e = boxEdgesCache.get(k);
    if (!e) {
      e = new THREE.EdgesGeometry(getBoxGeo(w, h, d));
      boxEdgesCache.set(k, e);
    }
    return e;
  };

  const getEdgeLineMat = (hex: number, opacity = 0.85): THREE.LineBasicMaterial => {
    // Convert legacy bright neon edge outlines into subtle weathered dark iron architectural seams
    const isNeonLegacy =
      hex === 0xe62e2e || hex === 0xff2438 || hex === 0x38bdf8 || hex === 0xc084fc || hex === 0x7dd3fc || hex === 0xf97316;
    const horrorHex = isNeonLegacy ? 0x262e31 : hex;
    const horrorOp = Math.min(0.24, opacity * 0.28);
    const k = `${horrorHex.toString(16)}_${horrorOp.toFixed(2)}`;
    let m = lineMatCache.get(k);
    if (!m) {
      m = new THREE.LineBasicMaterial({
        color: horrorHex,
        transparent: true,
        opacity: horrorOp,
      });
      lineMatCache.set(k, m);
    }
    return m;
  };

  // Shared weathered derelict corridor & rusted iron materials
  const obsidianTrimMat = new THREE.MeshStandardMaterial({
    color: 0x161c1f,
    roughness: 0.76,
    metalness: 0.35,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x23292c,
    roughness: 0.66,
    metalness: 0.48,
  });
  const chalkMat = new THREE.MeshStandardMaterial({
    color: 0x7a8082,
    emissive: 0x101315,
    emissiveIntensity: 0.1,
    roughness: 0.82,
    metalness: 0.12,
  });
  const crimsonEmissiveMat = new THREE.MeshBasicMaterial({ color: 0x99161b });
  const sconceBracketMat = new THREE.MeshStandardMaterial({
    color: 0x131618,
    roughness: 0.62,
    metalness: 0.72,
  });
  const sconceBulbMat = new THREE.MeshBasicMaterial({ color: 0x9ab0b2 });
  const simGlassMat = new THREE.MeshStandardMaterial({
    color: 0x20292c,
    emissive: 0x070c0e,
    emissiveIntensity: 0.1,
    roughness: 0.45,
    metalness: 0.14,
    transparent: true,
    opacity: 0.38,
  });
  const simCrateMat = new THREE.MeshStandardMaterial({
    map: prepTex(createSimCrateTexture('#1b1613', '#2a1816')),
    roughness: 0.88,
    metalness: 0.18,
    envMapIntensity: 0.16,
  });

  // Derelict damp plaster, wainscoting & aged concrete PBR materials (deep dark horror palette)
  const concreteMat = new THREE.MeshStandardMaterial({
    map: prepTex(createSimWallTexture('#202628', '#121618', '#0a0d0f')),
    roughness: 0.93,
    metalness: 0.06,
    envMapIntensity: 0.1,
  });
  const darkConcreteMat = new THREE.MeshStandardMaterial({
    map: prepTex(createSimRoofTexture('#0e1214', '#161b1e')),
    roughness: 0.92,
    metalness: 0.1,
    envMapIntensity: 0.1,
  });
  const corrugatedSteelMat = new THREE.MeshStandardMaterial({ color: 0x161b1d, roughness: 0.82, metalness: 0.34, envMapIntensity: 0.14 });
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: prepTex(createSimLaneTexture('#070a0c', '#0f1316', '#161b1e', 10)),
    roughness: 0.9,
    metalness: 0.08,
    envMapIntensity: 0.06,
  });
  const sandbagMat = new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: 0.95, metalness: 0.03, envMapIntensity: 0.1 });
  const refinerySteelMat = new THREE.MeshStandardMaterial({ color: 0x1b1f25, roughness: 0.58, metalness: 0.52, envMapIntensity: 0.22 });
  const hazardAmberMat = new THREE.MeshStandardMaterial({ color: 0x2e1215, roughness: 0.56, metalness: 0.42, envMapIntensity: 0.24 });
  const gratingDeckMat = new THREE.MeshStandardMaterial({ color: 0x15191e, roughness: 0.62, metalness: 0.48, envMapIntensity: 0.2 });
  const labConcreteMat = new THREE.MeshStandardMaterial({ color: 0x232a31, roughness: 0.78, metalness: 0.16, envMapIntensity: 0.22 });
  const labGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1f2f34,
    emissive: 0x071216,
    emissiveIntensity: 0.22,
    roughness: 0.22,
    metalness: 0.24,
    transparent: true,
    opacity: 0.38,
  });
  const basaltRockMat = new THREE.MeshStandardMaterial({ color: 0x191314, roughness: 0.9, metalness: 0.12, envMapIntensity: 0.18 });
  const rustGirderMat = new THREE.MeshStandardMaterial({ color: 0x331817, roughness: 0.72, metalness: 0.46, envMapIntensity: 0.24 });
  const magmaGlowMat = new THREE.MeshBasicMaterial({ color: 0x6b0b10, transparent: true, opacity: 0.88 });
  const arcticSnowSlateMat = new THREE.MeshStandardMaterial({ color: 0x242e38, roughness: 0.8, metalness: 0.16, envMapIntensity: 0.22 });
  const radomeWhiteMat = new THREE.MeshStandardMaterial({ color: 0x2b333b, roughness: 0.68, metalness: 0.2, envMapIntensity: 0.24 });
  const shipHullNavyMat = new THREE.MeshStandardMaterial({ color: 0x121b24, roughness: 0.58, metalness: 0.48, envMapIntensity: 0.24 });
  const arcticOrangeMat = new THREE.MeshStandardMaterial({ color: 0x3a1216, roughness: 0.56, metalness: 0.36, envMapIntensity: 0.24 });
  const brutalistStoneMat = new THREE.MeshStandardMaterial({ color: 0x1c1a22, roughness: 0.84, metalness: 0.18, envMapIntensity: 0.2 });
  const observatoryBrassMat = new THREE.MeshStandardMaterial({ color: 0x2c2424, roughness: 0.48, metalness: 0.66, envMapIntensity: 0.32 });

  // Track non-colliding footprints so trap hazard rings (5.58m radius) touch NOTHING
  const trapExclCircles: Array<{ stage: MapStage; x: number; z: number; r: number }> = [];
  const trapExclBoxes: Array<{ stage: MapStage; minX: number; maxX: number; minZ: number; maxZ: number }> = [];

  const registerFlickerLight = (
    stage: MapStage,
    x: number,
    y: number,
    z: number,
    colorHex: number,
    distance: number,
    baseIntensity: number,
    haloKey: 'red' | 'green' | 'cyan' | 'amber' | 'purple',
    haloSize = 2.8,
    opts?: { isBeacon?: boolean; isFaulty?: boolean; isFire?: boolean }
  ) => {
    const resolvedHaloKey = haloKey === 'cyan' || haloKey === 'purple' ? 'amber' : haloKey;
    const halo = createBloomHalo(BLOOM_TEXTURES[resolvedHaloKey], haloSize, 0.48);
    halo.position.set(x, y, z);
    mapGroups[stage].add(halo);
    flickeringLights.push({
      x,
      y,
      z,
      colorHex,
      distance,
      decay: 1.35,
      halo,
      baseIntensity,
      phase: (x * 0.37 + z * 0.23) % (Math.PI * 2),
      isBeacon: opts?.isBeacon,
      isFaulty: opts?.isFaulty,
      isFire: opts?.isFire,
      mapStage: stage,
    });
  };

  // Classic wrought-iron & pale-tungsten hallway wall sconce (mirrors reference derelict corridor sconces)
  const mountWallSconce = (
    stage: MapStage,
    x: number,
    y: number,
    z: number,
    outX: number,
    outZ: number,
    withLight = true
  ) => {
    const sconce = new THREE.Group();
    sconce.position.set(x + outX * 0.28, y, z + outZ * 0.28);
    const backplate = new THREE.Mesh(getBoxGeo(outX !== 0 ? 0.08 : 0.22, 0.36, outZ !== 0 ? 0.08 : 0.22), sconceBracketMat);
    const arm = new THREE.Mesh(getBoxGeo(outX !== 0 ? 0.28 : 0.06, 0.06, outZ !== 0 ? 0.28 : 0.06), sconceBracketMat);
    arm.position.set(outX * 0.14, -0.04, outZ * 0.14);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.22, 8), sconceBulbMat);
    shade.position.set(outX * 0.26, 0.08, outZ * 0.26);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 8), sconceBracketMat);
    cap.position.set(outX * 0.26, 0.2, outZ * 0.26);
    sconce.add(backplate, arm, shade, cap);
    mapGroups[stage].add(sconce);
    if (withLight) {
      const isBloodEmergency = Math.abs(Math.round(x + z)) % 3 === 0;
      registerFlickerLight(
        stage,
        x + outX * 0.72,
        y + 0.14,
        z + outZ * 0.72,
        isBloodEmergency ? 0x99161b : 0x8ea4a8,
        25,
        isBloodEmergency ? 3.2 : 2.9,
        'red',
        2.5,
        {
          isFaulty: true,
        }
      );
    }
  };

  interface SolidWallPanel {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
  }
  const solidWallPanels: Record<MapStage, SolidWallPanel[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: [],
  };
  const perimeterPosts: Record<MapStage, Array<{ x: number; z: number; h: number; inX: number; inZ: number }>> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: [],
  };

  // Core architectural primitive: solid weathered structure block (wireframe edge lines removed for realism & 2x FPS)
  const addSimBlock = (
    stage: MapStage,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    _edgeHex?: number,
    _edgeOpacity = 0.82,
    castShadow = h > 1.5,
    isDeckSlab = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(getBoxGeo(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mapGroups[stage].add(mesh);
    if (collide) {
      obstacles.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        mapStage: stage,
        isDeckSlab: isDeckSlab || undefined,
      });
      // Record real ground-level solid wall segments so blood decals sit flush on actual walls (never over windows/doors/air!)
      const bottomY = y - h / 2;
      if (!isDeckSlab && bottomY <= 0.35 && h >= 2.2 && Math.max(w, d) >= 1.65 && Math.min(w, d) <= 1.25) {
        solidWallPanels[stage].push({ x, y, z, w, h, d });
      }
    }
    return mesh;
  };

  // Breachable Tactical Blast Door with vector frame & emissive status stripe
  const addDoor = (
    stage: MapStage,
    cx: number,
    cz: number,
    doorW: number,
    doorH: number,
    isNS: boolean,
    name: string,
    accentHex: number,
    defaultColor: number
  ) => {
    const pivot = new THREE.Group();
    const hingeX = isNS ? cx - doorW / 2 : cx;
    const hingeZ = isNS ? cz : cz - doorW / 2;
    pivot.position.set(hingeX, 0, hingeZ);

    const panelMat = new THREE.MeshStandardMaterial({
      color: defaultColor,
      roughness: 0.38,
      metalness: 0.72,
    });
    const pw = isNS ? doorW : 0.22;
    const pd = isNS ? 0.22 : doorW;
    const panel = new THREE.Mesh(getBoxGeo(pw, doorH, pd), panelMat);
    panel.position.set(isNS ? doorW / 2 : 0, doorH / 2, isNS ? 0 : doorW / 2);
    panel.castShadow = true;
    panel.receiveShadow = true;
    const panelEdge = new THREE.LineSegments(getBoxEdges(pw, doorH, pd), getEdgeLineMat(accentHex, 0.92));
    panelEdge.scale.setScalar(1.006);
    panel.add(panelEdge);
    pivot.add(panel);

    const bar1 = new THREE.Mesh(
      getBoxGeo(isNS ? doorW * 0.88 : 0.28, 0.14, isNS ? 0.28 : doorW * 0.88),
      obsidianTrimMat
    );
    bar1.position.set(isNS ? doorW / 2 : 0, doorH * 0.34, isNS ? 0 : doorW / 2);
    const bar2 = bar1.clone();
    bar2.position.y = doorH * 0.68;

    const accentStrip = new THREE.Mesh(
      getBoxGeo(isNS ? doorW * 0.78 : 0.29, 0.08, isNS ? 0.29 : doorW * 0.78),
      new THREE.MeshBasicMaterial({ color: accentHex })
    );
    accentStrip.position.set(isNS ? doorW / 2 : 0, doorH * 0.52, isNS ? 0 : doorW / 2);

    const handle = new THREE.Mesh(
      getBoxGeo(isNS ? 0.2 : 0.36, 0.1, isNS ? 0.36 : 0.2),
      chalkMat
    );
    handle.position.set(isNS ? doorW * 0.84 : 0, doorH * 0.44, isNS ? 0 : doorW * 0.84);
    pivot.add(bar1, bar2, accentStrip, handle);

    mapGroups[stage].add(pivot);

    const collider: ObstacleBox = {
      minX: cx - (isNS ? doorW / 2 : 0.26),
      maxX: cx + (isNS ? doorW / 2 : 0.26),
      minZ: cz - (isNS ? 0.26 : doorW / 2),
      maxZ: cz + (isNS ? 0.26 : doorW / 2),
      minY: 0,
      maxY: doorH,
      mapStage: stage,
      isDoor: true,
    };
    const doorObj: InteractiveDoor = {
      id: `door_${stage}_${doors.length}`,
      name,
      mapStage: stage,
      cx,
      cz,
      isNS,
      doorW,
      doorH,
      pivot,
      panel,
      panelMat,
      hp: 450,
      maxHp: 450,
      level: 1,
      isOpen: false,
      isBroken: false,
      brokenSwingDir: 1,
      swingVel: 0,
      damageShake: 0,
      collider,
    };
    collider.doorRef = doorObj;
    obstacles.push(collider);
    doors.push(doorObj);
  };

  // Shoot-through optical window wall with crimson wireframe framing
  const buildSimWindowWall = (
    stage: MapStage,
    wx: number,
    wz: number,
    span: number,
    h: number,
    t: number,
    isNS: boolean,
    wallMat: THREE.Material,
    edgeHex: number,
    accentHex: number
  ) => {
    const winW = Math.min(3.2, span * 0.34);
    const sillH = 1.28;
    const winH = 1.35;
    const topH = Math.max(0.6, h - (sillH + winH));
    const sideW = (span - winW) / 2;

    if (isNS) {
      addSimBlock(stage, wx - winW / 2 - sideW / 2, h / 2, wz, sideW, h, t, wallMat, true, edgeHex, 0.72);
      addSimBlock(stage, wx + winW / 2 + sideW / 2, h / 2, wz, sideW, h, t, wallMat, true, edgeHex, 0.72);
      addSimBlock(stage, wx, sillH / 2, wz, winW, sillH, t, wallMat, true, edgeHex, 0.68);
      addSimBlock(stage, wx, sillH + winH + topH / 2, wz, winW, topH, t, wallMat, true, edgeHex, 0.68);
      addSimBlock(stage, wx, sillH + 0.04, wz, winW + 0.32, 0.12, t + 0.2, obsidianTrimMat, false, accentHex, 0.9, false);
      addSimBlock(stage, wx, sillH + winH + 0.05, wz, winW + 0.36, 0.14, t + 0.22, obsidianTrimMat, false, accentHex, 0.9, false);
      // Side optical panes (center stays completely open so player bullets shoot cleanly through)
      addSimBlock(stage, wx - winW / 2 + 0.22, sillH + winH / 2, wz, 0.34, winH - 0.1, 0.08, simGlassMat, false, undefined, 0, false);
      addSimBlock(stage, wx + winW / 2 - 0.22, sillH + winH / 2, wz, 0.34, winH - 0.1, 0.08, simGlassMat, false, undefined, 0, false);
      stageWindowOccluders[stage].push({
        minX: wx - winW / 2 - 0.08,
        maxX: wx + winW / 2 + 0.08,
        minY: sillH - 0.08,
        maxY: sillH + winH + 0.08,
        minZ: wz - t / 2 - 0.06,
        maxZ: wz + t / 2 + 0.06,
      });
    } else {
      addSimBlock(stage, wx, h / 2, wz - winW / 2 - sideW / 2, t, h, sideW, wallMat, true, edgeHex, 0.72);
      addSimBlock(stage, wx, h / 2, wz + winW / 2 + sideW / 2, t, h, sideW, wallMat, true, edgeHex, 0.72);
      addSimBlock(stage, wx, sillH / 2, wz, t, sillH, winW, wallMat, true, edgeHex, 0.68);
      addSimBlock(stage, wx, sillH + winH + topH / 2, wz, t, topH, winW, wallMat, true, edgeHex, 0.68);
      addSimBlock(stage, wx, sillH + 0.04, wz, t + 0.2, 0.12, winW + 0.32, obsidianTrimMat, false, accentHex, 0.9, false);
      addSimBlock(stage, wx, sillH + winH + 0.05, wz, t + 0.22, 0.14, winW + 0.36, obsidianTrimMat, false, accentHex, 0.9, false);
      addSimBlock(stage, wx, sillH + winH / 2, wz - winW / 2 + 0.22, 0.08, winH - 0.1, 0.34, simGlassMat, false, undefined, 0, false);
      addSimBlock(stage, wx, sillH + winH / 2, wz + winW / 2 - 0.22, 0.08, winH - 0.1, 0.34, simGlassMat, false, undefined, 0, false);
      stageWindowOccluders[stage].push({
        minX: wx - t / 2 - 0.06,
        maxX: wx + t / 2 + 0.06,
        minY: sillH - 0.08,
        maxY: sillH + winH + 0.08,
        minZ: wz - winW / 2 - 0.08,
        maxZ: wz + winW / 2 + 0.08,
      });
    }
  };

  // Enterable Tactical Simulation Bunker (breachable door, shoot-through windows, wireframe parapet, telemetry floor)
  const buildSimBunker = (
    stage: MapStage,
    spec: SectorBunkerSpec,
    wallMat: THREE.Material,
    roofMat: THREE.Material,
    floorMat: THREE.Material,
    edgeHex: number,
    accentHex: number,
    haloKey: 'red' | 'green' | 'cyan' | 'amber' | 'purple',
    doorDefaultHex: number
  ) => {
    const { name, cx, cz, w, d, h, doorSide } = spec;
    const t = 0.52;
    const doorW = 2.9;
    const doorH = 3.15;

    houseZones.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      mapStage: stage,
      name,
    });
    houseSpots.push({ x: cx, z: cz, mapStage: stage, name });

    // Raised interior telemetry slab
    addSimBlock(stage, cx, 0.05, cz, w - 0.2, 0.1, d - 0.2, floorMat, false, undefined, 0, false);

    // Build 4 perimeter walls: 1 breachable doorway wall + 3 shoot-through optical window walls
    const sides: Array<'N' | 'S' | 'E' | 'W'> = ['N', 'S', 'E', 'W'];
    for (const side of sides) {
      const isNS = side === 'N' || side === 'S';
      const span = isNS ? w : d;
      const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
      const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;

      if (side === doorSide) {
        const outX = side === 'E' ? 1 : side === 'W' ? -1 : 0;
        const outZ = side === 'S' ? 1 : side === 'N' ? -1 : 0;
        const seg = (span - doorW) / 2;
        if (isNS) {
          addSimBlock(stage, cx - doorW / 2 - seg / 2, h / 2, wz, seg, h, t, wallMat, true, edgeHex, 0.8);
          addSimBlock(stage, cx + doorW / 2 + seg / 2, h / 2, wz, seg, h, t, wallMat, true, edgeHex, 0.8);
          addSimBlock(stage, cx, doorH + (h - doorH) / 2, wz, doorW, h - doorH, t, wallMat, false, edgeHex, 0.8);
          // Vector canopy awning & threshold slab
          addSimBlock(stage, cx, doorH + 0.34, wz + outZ * 0.95, doorW + 1.4, 0.18, 1.8, obsidianTrimMat, false, accentHex, 0.95, true);
          addSimBlock(stage, cx, 0.07, wz + outZ * 0.85, doorW + 0.8, 0.14, 1.4, gunmetalMat, false, edgeHex, 0.5, false);
        } else {
          addSimBlock(stage, wx, h / 2, cz - doorW / 2 - seg / 2, t, h, seg, wallMat, true, edgeHex, 0.8);
          addSimBlock(stage, wx, h / 2, cz + doorW / 2 + seg / 2, t, h, seg, wallMat, true, edgeHex, 0.8);
          addSimBlock(stage, wx, doorH + (h - doorH) / 2, cz, t, h - doorH, doorW, wallMat, false, edgeHex, 0.8);
          addSimBlock(stage, wx + outX * 0.95, doorH + 0.34, cz, 1.8, 0.18, doorW + 1.4, obsidianTrimMat, false, accentHex, 0.95, true);
          addSimBlock(stage, wx + outX * 0.85, 0.07, cz, 1.4, 0.14, doorW + 0.8, gunmetalMat, false, edgeHex, 0.5, false);
        }
        // Luminous doorway beacon bar + warm tactical light halo
        const strip = new THREE.Mesh(
          getBoxGeo(isNS ? doorW + 0.4 : 0.2, 0.12, isNS ? 0.2 : doorW + 0.4),
          new THREE.MeshBasicMaterial({ color: accentHex })
        );
        strip.position.set(wx + outX * 0.32, doorH + 0.16, wz + outZ * 0.32);
        mapGroups[stage].add(strip);

        registerFlickerLight(stage, wx + outX * 1.1, doorH + 0.2, wz + outZ * 1.1, accentHex, 18, 1.35, haloKey, 2.4);
        addDoor(stage, wx, wz, doorW, doorH, isNS, name, accentHex, doorDefaultHex);
      } else {
        buildSimWindowWall(stage, wx, wz, span, h, t, isNS, wallMat, edgeHex, accentHex);
      }
    }

    // Flat tactical obsidian roof + stepped wireframe sensor parapet & beacon antenna
    addSimBlock(stage, cx, h + 0.16, cz, w + 0.8, 0.32, d + 0.8, roofMat, false, edgeHex, 0.92, true);
    addSimBlock(stage, cx, h + 0.62, cz, w * 0.62, 0.58, d * 0.62, obsidianTrimMat, false, accentHex, 0.85, false);

    // Corner armored buttress pillars
    const pxOff = w / 2 + 0.08;
    const pzOff = d / 2 + 0.08;
    [
      [-pxOff, -pzOff],
      [pxOff, -pzOff],
      [-pxOff, pzOff],
      [pxOff, pzOff],
    ].forEach(([ox, oz]) => {
      addSimBlock(stage, cx + ox, h / 2 + 0.1, cz + oz, 0.72, h + 0.3, 0.72, obsidianTrimMat, false, edgeHex, 0.95, false);
    });

    // Roof radio mast + industrial bulkhead aviation warning bulb (no floating crystal)
    const mastX = cx + (doorSide === 'E' ? -w * 0.22 : w * 0.22);
    const mastZ = cz + (doorSide === 'S' ? -d * 0.22 : d * 0.22);
    addSimBlock(stage, mastX, h + 2.3, mastZ, 0.16, 3.2, 0.16, gunmetalMat, false, undefined, 0.7, false);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 8), crimsonEmissiveMat);
    tip.position.set(mastX, h + 4.0, mastZ);
    mapGroups[stage].add(tip);

    // Interior holographic ceiling light strip & tactical supply console (kept away from door aisle)
    const consoleOffX = doorSide === 'E' ? -w * 0.28 : doorSide === 'W' ? w * 0.28 : 0;
    const consoleOffZ = doorSide === 'S' ? -d * 0.28 : doorSide === 'N' ? d * 0.28 : 0;
    addSimBlock(stage, cx + consoleOffX, 0.55, cz + consoleOffZ, 2.0, 1.0, 1.1, simCrateMat, true, accentHex, 0.85, false);
    const ceilBar = new THREE.Mesh(getBoxGeo(w * 0.45, 0.08, 0.22), new THREE.MeshBasicMaterial({ color: 0xfdeaea }));
    ceilBar.position.set(cx, h - 0.12, cz);
    mapGroups[stage].add(ceilBar);
  };

  // Overhead tactical wireframe gantry arch spanning lanes (clear walkable middle)
  const addSimGantryArch = (
    stage: MapStage,
    x: number,
    z: number,
    spanW: number,
    archH: number,
    isNS: boolean,
    edgeHex: number,
    accentHex: number
  ) => {
    const half = spanW / 2;
    if (isNS) {
      addSimBlock(stage, x - half, archH / 2, z, 0.65, archH, 0.65, obsidianTrimMat, true, edgeHex, 0.9);
      addSimBlock(stage, x + half, archH / 2, z, 0.65, archH, 0.65, obsidianTrimMat, true, edgeHex, 0.9);
      addSimBlock(stage, x, archH + 0.28, z, spanW + 1.2, 0.55, 0.75, obsidianTrimMat, false, accentHex, 0.95, false);
      const beam = new THREE.Mesh(getBoxGeo(spanW - 0.8, 0.12, 0.16), new THREE.MeshBasicMaterial({ color: accentHex }));
      beam.position.set(x, archH - 0.04, z);
      mapGroups[stage].add(beam);
    } else {
      addSimBlock(stage, x, archH / 2, z - half, 0.65, archH, 0.65, obsidianTrimMat, true, edgeHex, 0.9);
      addSimBlock(stage, x, archH / 2, z + half, 0.65, archH, 0.65, obsidianTrimMat, true, edgeHex, 0.9);
      addSimBlock(stage, x, archH + 0.28, z, 0.75, 0.55, spanW + 1.2, obsidianTrimMat, false, accentHex, 0.95, false);
      const beam = new THREE.Mesh(getBoxGeo(0.16, 0.12, spanW - 0.8), new THREE.MeshBasicMaterial({ color: accentHex }));
      beam.position.set(x, archH - 0.04, z);
      mapGroups[stage].add(beam);
    }
  };

  // Stepped low ballistic cover barricade with glowing crimson/accent top datum edge
  const addSimCoverWall = (
    stage: MapStage,
    x: number,
    z: number,
    w: number,
    d: number,
    edgeHex: number,
    accentHex: number
  ) => {
    addSimBlock(stage, x, 0.62, z, w, 1.24, d, gunmetalMat, true, edgeHex, 0.9, true);
    const cap = new THREE.Mesh(
      getBoxGeo(w > d ? w * 0.84 : w + 0.06, 0.07, d > w ? d * 0.84 : d + 0.06),
      new THREE.MeshBasicMaterial({ color: accentHex })
    );
    cap.position.set(x, 1.27, z);
    mapGroups[stage].add(cap);
  };

  // Elevated walkable rooftop deck / skybridge / catwalk slab with optional waist-high tactical railings
  const addWalkableDeck = (
    stage: MapStage,
    cx: number,
    topY: number,
    cz: number,
    w: number,
    d: number,
    thick: number,
    mat: THREE.Material,
    edgeHex: number,
    opts?: {
      label?: string;
      railings?: Array<{ side: 'N' | 'S' | 'E' | 'W'; gapCenter?: number; gapWidth?: number; height?: number }>;
      railMat?: THREE.Material;
      pillars?: Array<[number, number]>;
      pillarMat?: THREE.Material;
    }
  ) => {
    const slabCenterY = topY - thick / 2;
    addSimBlock(stage, cx, slabCenterY, cz, w, thick, d, mat, true, edgeHex, 0.52, true, true);
    registerWalkableSurface(stage, {
      id: `deck_${stage}_${walkableSurfaces[stage].length}`,
      kind: 'deck',
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      yLow: topY,
      yHigh: topY,
      label: opts?.label,
    });

    if (opts?.pillars) {
      const pMat = opts.pillarMat ?? darkConcreteMat;
      const pH = Math.max(0.4, topY - thick);
      for (const [px, pz] of opts.pillars) {
        addSimBlock(stage, px, pH / 2, pz, 0.72, pH, 0.72, pMat, true, edgeHex, 0.42, true);
      }
    }

    if (opts?.railings) {
      const rMat = opts.railMat ?? darkConcreteMat;
      const rT = 0.24;
      for (const rail of opts.railings) {
        const rH = rail.height ?? 1.02;
        const isNS = rail.side === 'N' || rail.side === 'S';
        const span = isNS ? w : d;
        const rx = rail.side === 'W' ? cx - w / 2 + rT / 2 : rail.side === 'E' ? cx + w / 2 - rT / 2 : cx;
        const rz = rail.side === 'N' ? cz - d / 2 + rT / 2 : rail.side === 'S' ? cz + d / 2 - rT / 2 : cz;
        const gapW = rail.gapWidth ?? 0;
        if (gapW >= span - 0.6) {
          // Entire side is an open ramp/catwalk threshold — do not wall it off
          continue;
        } else if (gapW > 0.4) {
          const gapCenter = rail.gapCenter ?? (isNS ? cx : cz);
          const start = (isNS ? cx : cz) - span / 2;
          const end = (isNS ? cx : cz) + span / 2;
          const seg1Len = Math.max(0, gapCenter - gapW / 2 - start);
          const seg2Len = Math.max(0, end - (gapCenter + gapW / 2));
          if (seg1Len > 0.35) {
            const seg1Mid = start + seg1Len / 2;
            addSimBlock(
              stage,
              isNS ? seg1Mid : rx,
              topY + rH / 2,
              isNS ? rz : seg1Mid,
              isNS ? seg1Len : rT,
              rH,
              isNS ? rT : seg1Len,
              rMat,
              true,
              edgeHex,
              0.55,
              false
            );
          }
          if (seg2Len > 0.35) {
            const seg2Mid = end - seg2Len / 2;
            addSimBlock(
              stage,
              isNS ? seg2Mid : rx,
              topY + rH / 2,
              isNS ? rz : seg2Mid,
              isNS ? seg2Len : rT,
              rH,
              isNS ? rT : seg2Len,
              rMat,
              true,
              edgeHex,
              0.55,
              false
            );
          }
        } else {
          addSimBlock(
            stage,
            rx,
            topY + rH / 2,
            rz,
            isNS ? span : rT,
            rH,
            isNS ? rT : span,
            rMat,
            true,
            edgeHex,
            0.55,
            false
          );
        }
      }
    }
  };

  // Smooth walkable sloped ramp with structural side stringers and illuminated wayfinding chevrons
  const addWalkableRamp = (
    stage: MapStage,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    yLow: number,
    yHigh: number,
    slopeDir: RampSlopeDir,
    mat: THREE.Material,
    edgeHex: number,
    accentHex: number,
    label?: string
  ) => {
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const isNS = slopeDir === 'N' || slopeDir === 'S';
    const run = isNS ? spanZ : spanX;
    const width = isNS ? spanX : spanZ;
    const rise = yHigh - yLow;
    const slopeLen = Math.hypot(run, rise);
    const pitch = Math.atan2(rise, run);
    const midY = (yLow + yHigh) / 2;

    const rampGroup = new THREE.Group();
    rampGroup.position.set(cx, midY - 0.14, cz);
    if (slopeDir === 'N') rampGroup.rotation.x = pitch;
    else if (slopeDir === 'S') rampGroup.rotation.x = -pitch;
    else if (slopeDir === 'E') rampGroup.rotation.z = pitch;
    else rampGroup.rotation.z = -pitch;

    const deckW = isNS ? width : slopeLen;
    const deckD = isNS ? slopeLen : width;
    const deck = new THREE.Mesh(getBoxGeo(deckW, 0.28, deckD), mat);
    deck.castShadow = true;
    deck.receiveShadow = true;
    const deckEdge = new THREE.LineSegments(getBoxEdges(deckW, 0.28, deckD), getEdgeLineMat(edgeHex, 0.58));
    deckEdge.scale.setScalar(1.004);
    deck.add(deckEdge);
    rampGroup.add(deck);

    // Side structural curbs/rails (visual guard rails)
    const railMat = darkConcreteMat;
    const curbOff = width / 2 - 0.12;
    [-curbOff, curbOff].forEach((off) => {
      const curb = new THREE.Mesh(
        getBoxGeo(isNS ? 0.18 : slopeLen, 0.52, isNS ? slopeLen : 0.18),
        railMat
      );
      curb.position.set(isNS ? off : 0, 0.38, isNS ? 0 : off);
      rampGroup.add(curb);
    });

    // Weathered steel traction tread bars on ramps
    const treadMat = new THREE.MeshStandardMaterial({ color: 0x5c6360, roughness: 0.85, metalness: 0.38 });
    const treadCount = Math.max(3, Math.floor(slopeLen / 2.2));
    for (let i = 0; i < treadCount; i++) {
      const frac = (i + 0.5) / treadCount - 0.5;
      const bar = new THREE.Mesh(
        getBoxGeo(isNS ? width * 0.58 : 0.14, 0.04, isNS ? 0.14 : width * 0.58),
        treadMat
      );
      bar.position.set(isNS ? 0 : frac * slopeLen, 0.16, isNS ? frac * slopeLen : 0);
      rampGroup.add(bar);
    }

    mapGroups[stage].add(rampGroup);

    // Support strut under the high end of the ramp (non-blocking thin steel legs)
    if (yHigh > 1.8) {
      const hiX = slopeDir === 'E' ? maxX - 0.6 : slopeDir === 'W' ? minX + 0.6 : cx;
      const hiZ = slopeDir === 'S' ? maxZ - 0.6 : slopeDir === 'N' ? minZ + 0.6 : cz;
      const legH = Math.max(0.6, yHigh - 0.35);
      [-width / 2 + 0.22, width / 2 - 0.22].forEach((off) => {
        addSimBlock(
          stage,
          isNS ? hiX + off : hiX,
          legH / 2,
          isNS ? hiZ : hiZ + off,
          0.26,
          legH,
          0.26,
          darkConcreteMat,
          false,
          edgeHex,
          0.4,
          false
        );
      });
    }

    // Walkable under-ramp colliders:
    // - Low mouth (deck <= yLow + 0.94): open so players step up onto the ramp smoothly.
    // - Low-clearance wedge (deck between 0.94m and 2.02m): thin angled wedge stop so ground actors don't clip
    //   their head sideways through the low concrete slab, while actors ON TOP clear it effortlessly.
    // - Elevated undercroft (underside >= yLow + 1.74m): COMPLETELY OPEN below head height so players and
    //   zombies can freely walk underneath the ramp, with only a thin sloped overhead slab collider (`isDeckSlab`)!
    if (rise > 1.0) {
      const startFrac = Math.min(0.65, Math.max(0.18, 0.94 / rise));
      const slices = 7;
      for (let k = 0; k < slices; k++) {
        const t0 = startFrac + ((1 - startFrac) * k) / slices;
        const t1 = startFrac + ((1 - startFrac) * (k + 1)) / slices;
        const tMid = (t0 + t1) * 0.5;
        const sliceTopY = yLow + rise * t0 - 0.1;
        const sliceBottomY = yLow + rise * tMid - 0.30;
        if (sliceTopY <= yLow + 0.82) continue;

        let sMinX = minX + 0.04;
        let sMaxX = maxX - 0.04;
        let sMinZ = minZ + 0.04;
        let sMaxZ = maxZ - 0.04;
        if (slopeDir === 'E') {
          sMinX = minX + spanX * t0;
          sMaxX = minX + spanX * t1;
        } else if (slopeDir === 'W') {
          sMinX = maxX - spanX * t1;
          sMaxX = maxX - spanX * t0;
        } else if (slopeDir === 'S') {
          sMinZ = minZ + spanZ * t0;
          sMaxZ = minZ + spanZ * t1;
        } else {
          sMinZ = maxZ - spanZ * t1;
          sMaxZ = maxZ - spanZ * t0;
        }

        if (sliceBottomY >= yLow + 1.74) {
          // Elevated overhead ramp slab only — leaves ground clearance >= 1.74m completely walkable underneath!
          obstacles.push({
            minX: sMinX,
            maxX: sMaxX,
            minZ: sMinZ,
            maxZ: sMaxZ,
            minY: sliceBottomY,
            maxY: Math.max(sliceBottomY + 0.24, sliceTopY),
            mapStage: stage,
            isDeckSlab: true,
          });
        } else {
          // Low-clearance middle wedge (too tall to step up from side, too low to fit upright beneath)
          obstacles.push({
            minX: sMinX,
            maxX: sMaxX,
            minZ: sMinZ,
            maxZ: sMaxZ,
            minY: Math.max(yLow, sliceBottomY - 0.32),
            maxY: sliceTopY,
            mapStage: stage,
          });
        }
      }
    }

    registerWalkableSurface(stage, {
      id: `ramp_${stage}_${walkableSurfaces[stage].length}`,
      kind: 'ramp',
      minX,
      maxX,
      minZ,
      maxZ,
      yLow,
      yHigh,
      slopeDir,
      label,
    });

    // Seamless upper threshold bridge lip so walking off the top of any ramp onto a deck/roof never snags or requires jumping
    const lipBack = 0.55;
    const lipFwd = 0.95;
    const lipMinX = slopeDir === 'E' ? maxX - lipBack : slopeDir === 'W' ? minX - lipFwd : minX;
    const lipMaxX = slopeDir === 'E' ? maxX + lipFwd : slopeDir === 'W' ? minX + lipBack : maxX;
    const lipMinZ = slopeDir === 'S' ? maxZ - lipBack : slopeDir === 'N' ? minZ - lipFwd : minZ;
    const lipMaxZ = slopeDir === 'S' ? maxZ + lipFwd : slopeDir === 'N' ? minZ + lipBack : maxZ;
    registerWalkableSurface(stage, {
      id: `ramp_lip_${stage}_${walkableSurfaces[stage].length}`,
      kind: 'deck',
      minX: lipMinX,
      maxX: lipMaxX,
      minZ: lipMinZ,
      maxZ: lipMaxZ,
      yLow: yHigh,
      yHigh: yHigh,
    });
  };

  // Flexible enterable real-world building ground shell (supports breachable door, windows, open drive-thru bays, and walkable roof deck)
  const addEnterableRoomShell = (
    stage: MapStage,
    spec: SectorBunkerSpec,
    wallMat: THREE.Material,
    roofMat: THREE.Material,
    floorMat: THREE.Material,
    edgeHex: number,
    accentHex: number,
    haloKey: 'red' | 'green' | 'cyan' | 'amber' | 'purple',
    doorDefaultHex: number,
    opts?: {
      openSides?: Array<'N' | 'S' | 'E' | 'W'>;
      solidSides?: Array<'N' | 'S' | 'E' | 'W'>;
      skipDoor?: boolean;
      skipRoof?: boolean;
      walkableRoof?: boolean;
      roofRailings?: Array<{ side: 'N' | 'S' | 'E' | 'W'; gapCenter?: number; gapWidth?: number; height?: number }>;
      doorW?: number;
      doorH?: number;
      wallThickness?: number;
      edgeOpacity?: number;
      registerZone?: boolean;
    }
  ) => {
    const { name, cx, cz, w, d, h, doorSide } = spec;
    const t = opts?.wallThickness ?? 0.5;
    const doorW = opts?.doorW ?? 2.9;
    const doorH = Math.min(opts?.doorH ?? 3.15, h - 0.55);
    const eOp = opts?.edgeOpacity ?? 0.45;
    const openSet = new Set(opts?.openSides ?? []);
    const solidSet = new Set(opts?.solidSides ?? []);

    if (opts?.registerZone !== false) {
      houseZones.push({
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        mapStage: stage,
        name,
      });
      houseSpots.push({ x: cx, z: cz, mapStage: stage, name });
    }

    // Interior concrete floor slab
    addSimBlock(stage, cx, 0.05, cz, w - 0.16, 0.1, d - 0.16, floorMat, false, undefined, 0, false);

    const sides: Array<'N' | 'S' | 'E' | 'W'> = ['N', 'S', 'E', 'W'];
    for (const side of sides) {
      if (openSet.has(side)) continue;
      const isNS = side === 'N' || side === 'S';
      const span = isNS ? w : d;
      const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
      const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;

      if (!opts?.skipDoor && side === doorSide) {
        const outX = side === 'E' ? 1 : side === 'W' ? -1 : 0;
        const outZ = side === 'S' ? 1 : side === 'N' ? -1 : 0;
        const seg = Math.max(0.8, (span - doorW) / 2);
        if (isNS) {
          addSimBlock(stage, cx - doorW / 2 - seg / 2, h / 2, wz, seg, h, t, wallMat, true, edgeHex, eOp);
          addSimBlock(stage, cx + doorW / 2 + seg / 2, h / 2, wz, seg, h, t, wallMat, true, edgeHex, eOp);
          if (h - doorH > 0.2) {
            addSimBlock(stage, cx, doorH + (h - doorH) / 2, wz, doorW, h - doorH, t, wallMat, false, edgeHex, eOp);
          }
          addSimBlock(stage, cx, doorH + 0.24, wz + outZ * 0.85, doorW + 1.2, 0.16, 1.5, darkConcreteMat, false, accentHex, 0.65, true);
        } else {
          addSimBlock(stage, wx, h / 2, cz - doorW / 2 - seg / 2, t, h, seg, wallMat, true, edgeHex, eOp);
          addSimBlock(stage, wx, h / 2, cz + doorW / 2 + seg / 2, t, h, seg, wallMat, true, edgeHex, eOp);
          if (h - doorH > 0.2) {
            addSimBlock(stage, wx, doorH + (h - doorH) / 2, cz, t, h - doorH, doorW, wallMat, false, edgeHex, eOp);
          }
          addSimBlock(stage, wx + outX * 0.85, doorH + 0.24, cz, 1.5, 0.16, doorW + 1.2, darkConcreteMat, false, accentHex, 0.65, true);
        }
        // Classic flickering wrought-iron corridor wall sconces flanking each doorway
        if (isNS) {
          mountWallSconce(stage, cx - doorW * 0.62, doorH - 0.35, wz, 0, outZ, true);
          mountWallSconce(stage, cx + doorW * 0.62, doorH - 0.35, wz, 0, outZ, false);
        } else {
          mountWallSconce(stage, wx, doorH - 0.35, cz - doorW * 0.62, outX, 0, true);
          mountWallSconce(stage, wx, doorH - 0.35, cz + doorW * 0.62, outX, 0, false);
        }
        addDoor(stage, wx, wz, doorW, doorH, isNS, name, accentHex, doorDefaultHex);
      } else if (solidSet.has(side)) {
        addSimBlock(
          stage,
          wx,
          h / 2,
          wz,
          isNS ? span : t,
          h,
          isNS ? t : span,
          wallMat,
          true,
          edgeHex,
          eOp
        );
      } else {
        buildSimWindowWall(stage, wx, wz, span, h, t, isNS, wallMat, edgeHex, accentHex);
      }
    }

    // Dim sickly fluorescent ceiling tube inside derelict rooms
    const ceilBar = new THREE.Mesh(getBoxGeo(Math.min(w * 0.45, 5.5), 0.08, 0.22), new THREE.MeshBasicMaterial({ color: 0xcfc8b0 }));
    ceilBar.position.set(cx, h - 0.14, cz);
    mapGroups[stage].add(ceilBar);

    if (!opts?.skipRoof) {
      if (opts?.walkableRoof !== false) {
        addWalkableDeck(stage, cx, h + 0.24, cz, w + 0.6, d + 0.6, 0.28, roofMat, edgeHex, {
          label: `${name} Roof`,
          railings: opts?.roofRailings,
          railMat: darkConcreteMat,
        });
      } else {
        addSimBlock(stage, cx, h + 0.14, cz, w + 0.6, 0.28, d + 0.6, roofMat, false, edgeHex, eOp, true);
      }
    }
  };

  // Shared Tactical Simulation Ground + Open Laser Boundary Perimeter (no opaque box trap!)
  const buildSimArenaFoundation = (
    stage: MapStage,
    halfExtent: number,
    repeatCount: number
  ): { wallMat: THREE.MeshStandardMaterial; roofMat: THREE.MeshStandardMaterial; laneMat: THREE.MeshStandardMaterial; floorMat: THREE.MeshStandardMaterial } => {
    const theme = SECTOR_SIM_THEMES[stage];
    const g = mapGroups[stage];

    // Extended dark outer fog floor
    const outerSpan = stage === 7 ? 440 : stage === 1 ? 400 : 300;
    const outerFloorTex = prepTex(
      createSimGridFloorTexture(theme.floorBaseCss, 'rgba(36, 44, 46, 0.2)', 'rgba(24, 30, 32, 0.1)', theme.accentCss, stage === 7 ? 42 : stage === 1 ? 40 : 28)
    );
    const outerFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(outerSpan, outerSpan),
      new THREE.MeshStandardMaterial({ map: outerFloorTex, roughness: 0.96, metalness: 0.06 })
    );
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.06;
    g.add(outerFloor);

    // Damp derelict arena floor
    const arenaSize = halfExtent * 2 + 4;
    const floorTex = prepTex(
      createSimGridFloorTexture(theme.floorBaseCss, theme.gridMajorCss, theme.gridMinorCss, theme.accentCss, repeatCount)
    );
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.88,
      metalness: 0.1,
    });
    const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(arenaSize, arenaSize), floorMat);
    mainFloor.rotation.x = -Math.PI / 2;
    mainFloor.receiveShadow = true;
    g.add(mainFloor);

    const wallMat = new THREE.MeshStandardMaterial({
      map: prepTex(createSimWallTexture(theme.wallBaseCss, theme.wallPanelCss, theme.accentCss)),
      roughness: 0.88,
      metalness: 0.1,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: prepTex(createSimRoofTexture(theme.roofBaseCss, theme.accentCss)),
      roughness: 0.86,
      metalness: 0.18,
    });
    const laneMat = new THREE.MeshStandardMaterial({
      map: prepTex(createSimLaneTexture(theme.floorBaseCss, '#2b3235', theme.accentCss, stage === 7 ? 24 : stage === 1 ? 20 : 12)),
      roughness: 0.9,
      metalness: 0.08,
    });

    // Invisible boundary colliders + rusted iron containment fence rails & weathered concrete posts
    const bound = halfExtent + 1.0;
    const railSpan = bound * 2;
    const railMat = new THREE.MeshStandardMaterial({ color: 0x262a2c, roughness: 0.78, metalness: 0.56 });
    const railMatSub = new THREE.MeshStandardMaterial({ color: 0x322926, roughness: 0.82, metalness: 0.45 });

    // Invisible physics boundary walls so entities stay cleanly inside the arena
    obstacles.push(
      { minX: -bound - 1, maxX: bound + 1, minZ: -bound - 1.2, maxZ: -bound + 0.4, minY: 0, maxY: 6, mapStage: stage },
      { minX: -bound - 1, maxX: bound + 1, minZ: bound - 0.4, maxZ: bound + 1.2, minY: 0, maxY: 6, mapStage: stage },
      { minX: -bound - 1.2, maxX: -bound + 0.4, minZ: -bound - 1, maxZ: bound + 1, minY: 0, maxY: 6, mapStage: stage },
      { minX: bound - 0.4, maxX: bound + 1.2, minZ: -bound - 1, maxZ: bound + 1, minY: 0, maxY: 6, mapStage: stage }
    );

    // Rusted iron containment rails at 3 heights
    [0.5, 1.45, 2.45].forEach((ry, idx) => {
      const m = idx === 1 ? railMat : railMatSub;
      const thick = idx === 1 ? 0.12 : 0.07;
      const nRail = new THREE.Mesh(getBoxGeo(railSpan, thick, thick), m);
      nRail.position.set(0, ry, -bound);
      const sRail = new THREE.Mesh(getBoxGeo(railSpan, thick, thick), m);
      sRail.position.set(0, ry, bound);
      const wRail = new THREE.Mesh(getBoxGeo(thick, thick, railSpan), m);
      wRail.position.set(-bound, ry, 0);
      const eRail = new THREE.Mesh(getBoxGeo(thick, thick, railSpan), m);
      eRail.position.set(bound, ry, 0);
      g.add(nRail, sRail, wRail, eRail);
    });

    // Weathered concrete perimeter posts + periodic eerie tungsten sconces
    const pylonStep = stage === 7 ? 28 : stage === 1 ? 25 : 18;
    let postIdx = 0;
    for (let p = -bound; p <= bound + 0.1; p += pylonStep) {
      const isCorner = Math.abs(Math.abs(p) - bound) < 1;
      const ph = isCorner ? 6.2 : 3.9;
      addSimBlock(stage, p, ph / 2, -bound, 0.9, ph, 0.9, obsidianTrimMat, false, undefined, 0, false);
      addSimBlock(stage, p, ph / 2, bound, 0.9, ph, 0.9, obsidianTrimMat, false, undefined, 0, false);
      if (!isCorner) {
        perimeterPosts[stage].push({ x: p, z: -bound, h: ph, inX: 0, inZ: 1 });
        perimeterPosts[stage].push({ x: p, z: bound, h: ph, inX: 0, inZ: -1 });
      }
      if (postIdx % 2 === 1 && !isCorner) {
        mountWallSconce(stage, p, 3.1, -bound, 0, 1, true);
        mountWallSconce(stage, p, 3.1, bound, 0, -1, false);
      }
      if (!isCorner) {
        addSimBlock(stage, -bound, ph / 2, p, 0.9, ph, 0.9, obsidianTrimMat, false, undefined, 0, false);
        addSimBlock(stage, bound, ph / 2, p, 0.9, ph, 0.9, obsidianTrimMat, false, undefined, 0, false);
        perimeterPosts[stage].push({ x: -bound, z: p, h: ph, inX: 1, inZ: 0 });
        perimeterPosts[stage].push({ x: bound, z: p, h: ph, inX: -1, inZ: 0 });
      }
      postIdx++;
    }

    // Distant fog-shrouded silhouette structures beyond containment perimeter
    // (stage 1: taller Tokyo towers with a few lit neon sign faces, emissive only)
    const towerCount = stage === 7 ? 20 : stage === 1 ? 24 : 14;
    const outerDist = halfExtent + (stage === 7 ? 38 : stage === 1 ? 34 : 26);
    const towerSignMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: true });
    for (let i = 0; i < towerCount; i++) {
      const ang = (i / towerCount) * Math.PI * 2 + stage * 0.27;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const maxAbs = Math.max(Math.abs(c), Math.abs(s), 0.001);
      const dOut = (outerDist + (i % 3) * 14) / maxAbs;
      const tx = c * dOut;
      const tz = s * dOut;
      const tw = stage === 1 ? 7 + (i % 4) * 2.4 : 3.8 + (i % 4) * 1.4;
      const th = stage === 1 ? 26 + ((i * 11) % 34) : 14 + ((i * 7 + stage * 5) % 24);
      addSimBlock(stage, tx, th / 2, tz, tw, th, tw, obsidianTrimMat, false, undefined, 0, false);
      if (stage === 1 && i % 3 === 0) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(tw * 0.55, th * 0.34), towerSignMat);
        const inv = 1 / Math.max(0.001, Math.hypot(tx, tz));
        sign.position.set(tx - tx * inv * (tw / 2 + 0.15), th * 0.62, tz - tz * inv * (tw / 2 + 0.15));
        sign.lookAt(0, th * 0.62, 0);
        g.add(sign);
      }
    }

    return { wallMat, roofMat, laneMat, floorMat };
  };

  // =========================================================================
  // MAP 1: SHIBUYA FOG — TOKYO STREET DISTRICT (175m x 175m)
  // Street grid: central avenue x=-4 (14m wide), scramble avenue z=0 (12m),
  // ring streets x/z=+/-46 (10m). 16 enterable Tokyo shops/houses in the
  // blocks between streets, doors facing streets/alleys (barricade-friendly),
  // base-defense plaza at the scramble crossing (0,0), spawn (0,12).
  // =========================================================================
  {
    const stage: MapStage = 1;
    const g1 = mapGroups[1];
    const theme = SECTOR_SIM_THEMES[1];
    const { roofMat, floorMat } = buildSimArenaFoundation(stage, 87.5, 36);
    const [konbiniSpec, ramenSpec, arcadeSpec, shrineSpec] = theme.bunkers;

    // --- Shared Tokyo materials (one material per surface type, reused everywhere) ---
    const tokyoWallMats = [
      new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.85, metalness: 0.05 }), // pale concrete
      new THREE.MeshStandardMaterial({ color: 0x6e4a3a, roughness: 0.9, metalness: 0.04 }), // brick
      new THREE.MeshStandardMaterial({ color: 0x2e3438, roughness: 0.7, metalness: 0.18 }), // dark tile
      new THREE.MeshStandardMaterial({ color: 0x9a8a72, roughness: 0.92, metalness: 0.03 }), // warm stucco
      new THREE.MeshStandardMaterial({ color: 0x5a4230, roughness: 0.9, metalness: 0.03 }), // wood
      new THREE.MeshStandardMaterial({ color: 0x33555a, roughness: 0.65, metalness: 0.15 }), // teal tile
    ];
    const tokyoRoofMat = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.88, metalness: 0.12 });
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x3d4348, roughness: 0.95, metalness: 0.04 });
    const planterMat = new THREE.MeshStandardMaterial({ color: 0x4a5054, roughness: 0.92, metalness: 0.06 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x1e3a24, roughness: 0.98, metalness: 0.0 });
    const vermilionMat = new THREE.MeshStandardMaterial({ color: 0x8f2a1e, roughness: 0.72, metalness: 0.08 });
    const truckWhiteMat = new THREE.MeshStandardMaterial({ color: 0xb8bcbe, roughness: 0.55, metalness: 0.2 });
    const truckGreenMat = new THREE.MeshStandardMaterial({ color: 0x1d6b46, roughness: 0.6, metalness: 0.15 });
    const neonPalette = [0xff5da2, 0x22d3ee, 0xfacc15, 0x4ade80, 0xa78bfa, 0xfb7185, 0x38bdf8, 0xf97316];
    const neonMats = neonPalette.map(
      (hex) => new THREE.MeshBasicMaterial({ color: hex, fog: true })
    );
    const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: true });

    // Neon fog-boundary strips over the perimeter fence (emissive only)
    {
      const bound = 88.5;
      const strips: Array<[number, number, number, number, number]> = [
        [0, -bound, bound * 2, 0.14, 0],
        [0, bound, bound * 2, 0.14, 1],
        [-bound, 0, 0.14, bound * 2, 1],
        [bound, 0, 0.14, bound * 2, 0],
      ];
      for (const [sx, sz, sw, sd, ci] of strips) {
        const strip = new THREE.Mesh(getBoxGeo(sw, 0.14, sd), neonMats[ci]);
        strip.position.set(sx, 2.62, sz);
        g1.add(strip);
      }
    }

    // --- Streets: sidewalk slab + asphalt per street (12 planes total) ---
    // [cx, cz, width(X), depth(Z)]
    const streets: Array<[number, number, number, number]> = [
      [-4, 0, 14, 175], // central avenue N-S
      [0, 0, 175, 12], // scramble avenue E-W
      [-46, 0, 10, 175], // west ring street
      [46, 0, 10, 175], // east ring street
      [0, -46, 175, 10], // north ring street
      [0, 46, 175, 10], // south ring street
    ];
    for (const [sx, sz, sw, sd] of streets) {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(sw + 3.2, sd + 3.2), sidewalkMat);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(sx, 0.018, sz);
      walk.receiveShadow = true;
      const road = new THREE.Mesh(new THREE.PlaneGeometry(sw, sd), asphaltMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(sx, 0.026, sz);
      road.receiveShadow = true;
      g1.add(walk, road);
    }

    // --- Instanced road paint: centre dashes + scramble/ring crosswalks (1 draw call) ---
    {
      const paint: Array<[number, number, number, number]> = []; // x,z,rotY,scaleX
      for (const [sx, sz, sw, sd] of streets) {
        const alongZ = sd > sw;
        for (let t = -84; t <= 84; t += 6) {
          if (Math.abs(t) < 9) continue; // keep intersections clear
          paint.push(alongZ ? [sx, t, 0, 1] : [t, sz, Math.PI / 2, 1]);
        }
      }
      // Crosswalk zebra stripes at the 7 main intersections
      const crossings: Array<[number, number]> = [
        [-4, 0], [-46, -46], [46, -46], [-46, 46], [46, 46], [-4, -46], [-4, 46],
      ];
      for (const [ix, iz] of crossings) {
        for (let k = -2; k <= 2; k++) {
          paint.push([ix + k * 2.2, iz - 8.2, 0, 2.6]); // north arm
          paint.push([ix + k * 2.2, iz + 8.2, 0, 2.6]); // south arm
          paint.push([ix - 8.2, iz + k * 2.2, Math.PI / 2, 2.6]); // west arm
          paint.push([ix + 8.2, iz + k * 2.2, Math.PI / 2, 2.6]); // east arm
        }
      }
      const paintMesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.24, 0.02, 2.6),
        new THREE.MeshStandardMaterial({ color: 0x9aa0a2, roughness: 0.92, transparent: true, opacity: 0.5 }),
        paint.length
      );
      const dummy = new THREE.Object3D();
      paint.forEach(([px, pz, ry, sxScale], i) => {
        dummy.position.set(px, 0.04, pz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.set(sxScale, 1, 1);
        dummy.updateMatrix();
        paintMesh.setMatrixAt(i, dummy.matrix);
      });
      paintMesh.instanceMatrix.needsUpdate = true;
      g1.add(paintMesh);
    }

    // --- Rain puddles on the streets (instanced glossy discs, no reflector cost) ---
    {
      const puddleMesh = new THREE.InstancedMesh(
        new THREE.CircleGeometry(1, 18),
        new THREE.MeshStandardMaterial({
          color: 0x2c3a46,
          roughness: 0.05,
          metalness: 0.65,
          transparent: true,
          opacity: 0.55,
          envMapIntensity: 1.3,
        }),
        40
      );
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 40; i++) {
        const [sx, sz, sw, sd] = streets[i % streets.length];
        const alongZ = sd > sw;
        const t = -78 + ((i * 37) % 156);
        const off = (((i * 53) % 100) / 100 - 0.5) * (Math.min(sw, sd) - 3);
        dummy.position.set(alongZ ? sx + off : t, 0.045, alongZ ? t : sz + off);
        dummy.rotation.set(-Math.PI / 2, 0, (i * 0.7) % Math.PI);
        dummy.scale.set(1.4 + (i % 4) * 0.7, 0.9 + (i % 3) * 0.5, 1);
        dummy.updateMatrix();
        puddleMesh.setMatrixAt(i, dummy.matrix);
      }
      puddleMesh.instanceMatrix.needsUpdate = true;
      g1.add(puddleMesh);
    }

    // --- Tokyo GLB props: each file loaded ONCE, instances are clones sharing
    // geometry/materials (Chromebook-safe). No shadows, no collision: collision
    // stays with the enterable shells, planters and street furniture blocks.
    // Credits in public/assets/tokyo/CREDITS.md (Polyfork CC BY 4.0, KayKit CC0).
    {
      const loader = new GLTFLoader();
      const base = `${import.meta.env.BASE_URL || '/'}assets/tokyo/`;
      // file -> [x, z, rotY] placements
      const placements: Record<string, Array<[number, number, number]>> = {
        'kabukicho-ichibangai-neon-gate-0d3289.glb': [
          [-4, -80, 0],
          [-4, 80, Math.PI],
        ],
        'illuminated-sign-column-e01dcf.glb': [
          [4.5, -62, 0.3], [-12.5, -18, -0.3], [4.5, 18, 0.4], [-12.5, 62, -0.2],
          [52.5, -22, 0.2], [-52.5, 22, -0.4], [52.5, 62, 0.1], [-52.5, -62, -0.1],
        ],
        'japanese-suburban-house-0d0479.glb': [
          [-68, -35, 0.5], [-68, 35, -0.4], [68, 35, 0.4], [-29, 36, 0.2],
        ],
        'narrow-three-storey-tokyo-a03d11.glb': [
          [-25, -36, -0.3], [26, -36, 0.3], [24, 36, -0.2], [68, -35, 0.5],
        ],
        'avenue-street-light-b7000e.glb': [
          [-12, -70, 0], [4, -46, Math.PI], [-12, -22, 0], [4, 22, Math.PI],
          [-12, 46, 0], [4, 70, Math.PI], [-70, -7, Math.PI / 2], [-46, 7, -Math.PI / 2],
          [46, -7, Math.PI / 2], [70, 7, -Math.PI / 2],
        ],
        'vehicle-traffic-signal-7c30fc.glb': [
          [-12, -7, 0], [4, 7, Math.PI], [-40, 52, Math.PI / 2], [52, -40, -Math.PI / 2],
        ],
        'subway-entrance-46d10e.glb': [
          [18, 10, 0.2], [-54, 54, 0.6], [54, -54, -0.4],
        ],
        // Furniture inside enterable houses (loot rooms feel lived-in)
        'couch.glb': [
          [-28, -28, 0.3], [-20, -66, 0.2], [72, 66, -0.3], [-62, 66, 0.4],
        ],
        'table_medium.glb': [
          [24, -28, 0], [28, 66, 0.3], [72, -66, -0.2],
        ],
        'shelf_B_large.glb': [
          [20, 20, 1.2], [-20, 72, 0.1], [28, -72, -0.2],
          [-70, -17, 0.9], [70, -17, -0.9], [70, 27, 0.7],
        ],
      };
      for (const [file, spots] of Object.entries(placements)) {
        try {
          loader.load(
          base + file,
          (gltf) => {
            for (const [px, pz, ry] of spots) {
              const obj = gltf.scene.clone(true);
              obj.position.set(px, 0, pz);
              obj.rotation.y = ry;
              obj.traverse((o) => {
                o.castShadow = false;
                o.receiveShadow = false;
              });
              g1.add(obj);
            }
          },
          undefined,
            () => {
              /* optional prop: game runs without it */
            }
          );
        } catch {
          /* optional prop: game runs without it */
        }
      }
    }

    // --- Storefront dressing for any enterable building: neon sign band over the
    // door facade, awning, glowing shop windows flanking the door. Emissive only.
    const addStorefront = (spec: SectorBunkerSpec, accentIdx: number) => {
      const { cx, cz, w, d, h, doorSide } = spec;
      const isNS = doorSide === 'N' || doorSide === 'S';
      const outX = doorSide === 'E' ? 1 : doorSide === 'W' ? -1 : 0;
      const outZ = doorSide === 'S' ? 1 : doorSide === 'N' ? -1 : 0;
      const fx = cx + outX * (w / 2);
      const fz = cz + outZ * (d / 2);
      const span = isNS ? w : d;
      const signMat = neonMats[accentIdx % neonMats.length];
      // Sign band
      const band = new THREE.Mesh(
        getBoxGeo(isNS ? span * 0.88 : 0.22, 0.9, isNS ? 0.22 : span * 0.88),
        signMat
      );
      band.position.set(fx + outX * 0.4, h - 0.55, fz + outZ * 0.4);
      g1.add(band);
      // Awning over the doorway
      const awning = new THREE.Mesh(
        getBoxGeo(isNS ? 5.2 : 1.7, 0.14, isNS ? 1.7 : 5.2),
        tokyoWallMats[(accentIdx + 2) % tokyoWallMats.length]
      );
      awning.position.set(fx + outX * 0.95, 3.45, fz + outZ * 0.95);
      awning.rotation[isNS ? 'x' : 'z'] = (isNS ? outZ : -outX) * 0.28;
      g1.add(awning);
      // Glowing shop windows flanking the door
      for (const sideSign of [-1, 1]) {
        const off = sideSign * Math.min(span * 0.32, 4.6);
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.min(3.4, span * 0.3), 1.7),
          windowGlowMat
        );
        win.position.set(
          isNS ? cx + off : fx + outX * 0.3,
          1.55,
          isNS ? fz + outZ * 0.3 : cz + off
        );
        win.rotation.y = isNS ? (outZ > 0 ? 0 : Math.PI) : outX > 0 ? Math.PI / 2 : -Math.PI / 2;
        g1.add(win);
      }
    };

    // --- Simplified enterable Tokyo shop/house shell for the outer district:
    // solid walls, one breachable barricade door, walkable roof, loot interior.
    // ~14 meshes per building (vs ~40 for the core shells) for Chromebook perf.
    const addTokyoShop = (spec: SectorBunkerSpec, idx: number) => {
      const { name, cx, cz, w, d, h, doorSide } = spec;
      const wallMat = tokyoWallMats[idx % tokyoWallMats.length];
      const t = 0.5;
      const doorW = 2.9;
      const doorH = 3.15;
      houseZones.push({
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        mapStage: stage,
        name,
      });
      houseSpots.push({ x: cx, z: cz, mapStage: stage, name });
      addSimBlock(stage, cx, 0.05, cz, w - 0.16, 0.1, d - 0.16, floorMat, false, undefined, 0, false);
      const sides: Array<'N' | 'S' | 'E' | 'W'> = ['N', 'S', 'E', 'W'];
      for (const side of sides) {
        const isNS = side === 'N' || side === 'S';
        const span = isNS ? w : d;
        const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
        const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;
        if (side === doorSide) {
          const seg = Math.max(0.8, (span - doorW) / 2);
          if (isNS) {
            addSimBlock(stage, cx - doorW / 2 - seg / 2, h / 2, wz, seg, h, t, wallMat, true);
            addSimBlock(stage, cx + doorW / 2 + seg / 2, h / 2, wz, seg, h, t, wallMat, true);
            addSimBlock(stage, cx, doorH + (h - doorH) / 2, wz, doorW, h - doorH, t, wallMat, false);
          } else {
            addSimBlock(stage, wx, h / 2, cz - doorW / 2 - seg / 2, t, h, seg, wallMat, true);
            addSimBlock(stage, wx, h / 2, cz + doorW / 2 + seg / 2, t, h, seg, wallMat, true);
            addSimBlock(stage, wx, doorH + (h - doorH) / 2, cz, t, h - doorH, doorW, wallMat, false);
          }
          addDoor(stage, wx, wz, doorW, doorH, isNS, name, neonPalette[idx % neonPalette.length], theme.doorDefaultHex);
        } else {
          addSimBlock(stage, wx, h / 2, wz, isNS ? span : t, h, isNS ? t : span, wallMat, true);
          // Lit upper windows on solid facades (fake glow, no extra lights)
          const win = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6, span * 0.55), 1.1), windowGlowMat);
          win.position.set(
            side === 'W' ? wx - 0.28 : side === 'E' ? wx + 0.28 : cx,
            h - 1.3,
            side === 'N' ? wz - 0.28 : side === 'S' ? wz + 0.28 : cz
          );
          win.rotation.y = side === 'S' ? 0 : side === 'N' ? Math.PI : side === 'E' ? Math.PI / 2 : -Math.PI / 2;
          g1.add(win);
        }
      }
      // Walkable roof + rooftop AC unit + interior shelf (clear of the door aisle)
      addWalkableDeck(stage, cx, h + 0.24, cz, w + 0.6, d + 0.6, 0.28, tokyoRoofMat, theme.accentHex, {
        label: `${name} Roof`,
      });
      addSimBlock(stage, cx + w * 0.24, h + 0.75, cz - d * 0.2, 1.8, 1.0, 1.4, planterMat, false, undefined, 0, false);
      const shelfOffX = doorSide === 'E' ? -w * 0.3 : doorSide === 'W' ? w * 0.3 : -w * 0.26;
      const shelfOffZ = doorSide === 'S' ? -d * 0.3 : doorSide === 'N' ? d * 0.3 : -d * 0.26;
      addSimBlock(stage, cx + shelfOffX, 0.8, cz + shelfOffZ, 3.0, 1.6, 0.9, simCrateMat, true, undefined, 0, false);
      const ceilBar = new THREE.Mesh(getBoxGeo(Math.min(w * 0.45, 5.5), 0.08, 0.22), windowGlowMat);
      ceilBar.position.set(cx, h - 0.14, cz);
      g1.add(ceilBar);
      addStorefront(spec, idx);
    };

    // Vertical neon blade signs on every enterable building (1 instanced draw call)
    {
      const signMesh = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.95, 3.4),
        new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true, side: THREE.DoubleSide }),
        theme.bunkers.length
      );
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      theme.bunkers.forEach((spec, i) => {
        const isNS = spec.doorSide === 'N' || spec.doorSide === 'S';
        const outX = spec.doorSide === 'E' ? 1 : spec.doorSide === 'W' ? -1 : 0;
        const outZ = spec.doorSide === 'S' ? 1 : spec.doorSide === 'N' ? -1 : 0;
        dummy.position.set(
          spec.cx + outX * (spec.w / 2 + 0.75) + (isNS ? spec.w / 2 - 0.6 : 0),
          Math.min(spec.h - 0.4, 4.6),
          spec.cz + outZ * (spec.d / 2 + 0.75) + (isNS ? 0 : spec.d / 2 - 0.6)
        );
        dummy.rotation.set(0, isNS ? Math.PI / 2 : 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        signMesh.setMatrixAt(i, dummy.matrix);
        signMesh.setColorAt(i, color.setHex(neonPalette[i % neonPalette.length]));
      });
      signMesh.instanceMatrix.needsUpdate = true;
      if (signMesh.instanceColor) signMesh.instanceColor.needsUpdate = true;
      g1.add(signMesh);
    }

    // 1) CONVENIENCE STORE BASE (NW inner) — enterable, roof deck + ramp, rooftop sign
    addEnterableRoomShell(stage, konbiniSpec, tokyoWallMats[0], tokyoRoofMat, floorMat, 0x4ade80, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.05 },
        { side: 'W', gapCenter: -24.5, gapWidth: 7.4, height: 1.05 },
        { side: 'S', gapCenter: -30.2, gapWidth: 4.4, height: 1.05 },
        { side: 'E', gapCenter: -26, gapWidth: 4.4, height: 1.05 },
      ],
    });
    addStorefront(konbiniSpec, 3);
    // West annex (storage wing) + connected walkable roof deck at y = 4.44
    addSimBlock(stage, -35.5, 2.1, -19.5, 6.0, 4.2, 13.0, tokyoWallMats[0], true);
    addWalkableDeck(stage, -35.5, 4.44, -19.5, 6.4, 13.4, 0.28, tokyoRoofMat, 0x4ade80, {
      label: 'Konbini Annex Deck',
      railings: [
        { side: 'N', height: 1.05 },
        { side: 'W', height: 1.05 },
        { side: 'S', height: 1.05 },
      ],
      railMat: tokyoWallMats[0],
    });
    // Rooftop sign tower + AC units instead of the old radar dish
    addSimBlock(stage, -30.5, 5.2, -29.2, 1.4, 1.5, 1.4, planterMat, true);
    addSimBlock(stage, -30.5, 7.0, -29.2, 0.22, 2.4, 0.22, planterMat, false, undefined, 0, false);
    const konbiniSign = new THREE.Mesh(getBoxGeo(3.6, 1.1, 0.24), neonMats[3]);
    konbiniSign.position.set(-30.5, 8.3, -29.2);
    g1.add(konbiniSign);
    // South ramp climbing north onto the konbini roof (y = 0 -> 4.44)
    addWalkableRamp(stage, -32.0, -28.4, -21.2, -11.4, 0, 4.44, 'N', tokyoWallMats[0], 0x4ade80, 0xfdeaea, 'Konbini Ramp');

    // 2) RAMEN SHOP (NE inner) — enterable, rooftop terrace + ramp
    addEnterableRoomShell(stage, ramenSpec, tokyoWallMats[4], tokyoRoofMat, floorMat, 0xfb7185, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.05 },
        { side: 'E', height: 1.05 },
        { side: 'S', gapCenter: 28.4, gapWidth: 4.0, height: 1.05 },
        { side: 'W', gapCenter: -26, gapWidth: 4.2, height: 1.05 },
      ],
    });
    addStorefront(ramenSpec, 5);
    // Rooftop terrace canopy (wood posts + vermilion roof) on the NE corner
    [
      [26.8, -29.6],
      [30.2, -29.6],
      [26.8, -26.2],
      [30.2, -26.2],
    ].forEach(([px, pz]) => {
      addSimBlock(stage, px, 6.5, pz, 0.34, 4.1, 0.34, tokyoWallMats[4], true);
    });
    addSimBlock(stage, 28.5, 8.75, -27.9, 4.4, 0.32, 4.4, vermilionMat, false);
    registerFlickerLight(1, 28.5, 9.2, -27.9, 0xff8a5c, 20, 1.5, 'amber', 3.0, { isBeacon: true });
    addWalkableRamp(stage, 26.6, 30.2, -21.4, -11.8, 0, 4.44, 'N', tokyoWallMats[1], 0xfb7185, 0xfdeaea, 'Ramen Ramp');

    // PEDESTRIAN OVERPASS linking konbini roof <-> ramen roof at y = 4.44,
    // with neon edge strips (Shibuya station walkway look)
    addWalkableDeck(stage, 1.75, 4.44, -26, 39.2, 3.8, 0.34, sidewalkMat, 0x22d3ee, {
      label: 'Station Overpass',
      railings: [
        { side: 'N', height: 1.02 },
        { side: 'S', height: 1.02 },
      ],
      railMat: planterMat,
      pillars: [
        [-11.5, -26],
        [9.5, -26],
      ],
      pillarMat: planterMat,
    });
    [-27.95, -24.05].forEach((nz, i) => {
      const strip = new THREE.Mesh(getBoxGeo(38.6, 0.1, 0.1), neonMats[i === 0 ? 0 : 1]);
      strip.position.set(1.75, 5.52, nz);
      g1.add(strip);
    });

    // 3) ARCADE HALL (SE inner) — open east bay, arched roof, delivery truck inside
    addEnterableRoomShell(stage, arcadeSpec, tokyoWallMats[2], roofMat, asphaltMat, 0xa78bfa, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      openSides: ['E'],
      solidSides: ['N', 'S'],
      skipRoof: true,
    });
    addStorefront(arcadeSpec, 4);
    const archSteps = 7;
    for (let i = 0; i < archSteps; i++) {
      const a0 = -Math.PI * 0.44 + (i / archSteps) * Math.PI * 0.88;
      const a1 = -Math.PI * 0.44 + ((i + 1) / archSteps) * Math.PI * 0.88;
      const midA = (a0 + a1) * 0.5;
      const rad = 7.4;
      const segLen = 2 * rad * Math.sin((a1 - a0) * 0.5) + 0.14;
      const panel = new THREE.Mesh(getBoxGeo(18.6, 0.28, segLen), tokyoWallMats[2]);
      panel.position.set(arcadeSpec.cx, 4.95 + Math.cos(midA) * 3.1, arcadeSpec.cz + Math.sin(midA) * rad);
      panel.rotation.x = midA * 0.44;
      panel.castShadow = true;
      g1.add(panel);
    }
    // Parked konbini delivery truck inside the arcade south bay (north lane clear)
    addSimBlock(stage, 25.5, 1.35, 25.2, 6.2, 2.1, 2.8, truckWhiteMat, true);
    addSimBlock(stage, 25.5, 1.9, 25.2, 6.24, 0.5, 2.84, truckGreenMat, false, undefined, 0, false);
    addSimBlock(stage, 21.6, 0.95, 25.2, 1.6, 1.3, 2.4, tokyoWallMats[2], true);
    [-1.9, 1.9].forEach((wx) => {
      const wL = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.36, 10), asphaltMat);
      wL.rotation.x = Math.PI / 2;
      wL.position.set(25.5 + wx, 0.55, 26.65);
      const wR = wL.clone();
      wR.position.z = 23.75;
      g1.add(wL, wR);
    });
    // Arcade west catwalk balcony + north access ramp
    addWalkableDeck(stage, 12.8, 4.0, 22, 3.8, 14.8, 0.3, sidewalkMat, 0xa78bfa, {
      label: 'Arcade Balcony',
      railings: [
        { side: 'W', height: 1.0 },
        { side: 'S', height: 1.0 },
        { side: 'N', gapCenter: 12.8, gapWidth: 3.6, height: 1.0 },
      ],
      pillars: [
        [11.4, 15.5],
        [11.4, 22.0],
        [11.4, 28.5],
      ],
    });
    addWalkableRamp(stage, 11.0, 14.6, 6.4, 15.0, 0, 4.0, 'S', sidewalkMat, 0xa78bfa, 0xfdeaea, 'Arcade Balcony Ramp');

    // 4) SHRINE HOUSE (SW inner) — enterable, roof + ramp, vermilion torii at the door
    addEnterableRoomShell(stage, shrineSpec, tokyoWallMats[4], tokyoRoofMat, floorMat, 0xf97316, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'W', height: 1.0 },
        { side: 'S', height: 1.0 },
        { side: 'E', height: 1.0 },
        { side: 'N', gapCenter: -30.4, gapWidth: 4.4, height: 1.0 },
      ],
    });
    addStorefront(shrineSpec, 7);
    addWalkableRamp(stage, -32.2, -28.6, 13.0, 21.8, 0, 4.04, 'S', tokyoWallMats[3], 0xf97316, 0xfdeaea, 'Shrine Ramp');
    // Torii gate in front of the east door (posts collide: barricade-friendly choke)
    addSimBlock(stage, -21.5, 2.1, 23.8, 0.42, 4.2, 0.42, vermilionMat, true);
    addSimBlock(stage, -21.5, 2.1, 28.2, 0.42, 4.2, 0.42, vermilionMat, true);
    addSimBlock(stage, -21.5, 4.45, 26, 0.5, 0.42, 6.4, vermilionMat, false);
    addSimBlock(stage, -21.5, 3.65, 26, 0.36, 0.3, 5.2, vermilionMat, false);

    // 5-16) OUTER DISTRICT enterable shops/houses (north/south rows + mid blocks)
    theme.bunkers.slice(4).forEach((spec, i) => addTokyoShop(spec, i + 4));

    // --- Base-defense plaza at the scramble crossing: signal tower centrepiece ---
    const plazaRing = new THREE.Mesh(
      new THREE.RingGeometry(5.6, 8.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.9, metalness: 0.14, side: THREE.DoubleSide })
    );
    plazaRing.rotation.x = -Math.PI / 2;
    plazaRing.position.y = 0.04;
    g1.add(plazaRing);
    addSimBlock(1, 0, 0.45, 0, 3.4, 0.9, 3.4, planterMat, true);
    addSimBlock(1, 0, 3.7, 0, 1.15, 5.8, 1.15, tokyoWallMats[2], true);
    const signalArm = new THREE.Mesh(getBoxGeo(4.6, 0.2, 0.24), planterMat);
    signalArm.position.set(0, 6.55, 0);
    g1.add(signalArm);
    // Traffic-light heads + neon ring on the tower (emissive only, no new lights)
    const signalColors = [0xef4444, 0xfacc15, 0x4ade80];
    [-1.8, 1.8].forEach((hx) => {
      const head = new THREE.Mesh(getBoxGeo(0.42, 1.15, 0.3), tokyoWallMats[2]);
      head.position.set(hx, 5.85, 0);
      g1.add(head);
      signalColors.forEach((hex, ci) => {
        const lamp = new THREE.Mesh(
          new THREE.CircleGeometry(0.11, 10),
          new THREE.MeshBasicMaterial({ color: hex, fog: true })
        );
        lamp.position.set(hx, 6.18 - ci * 0.34, 0.17);
        g1.add(lamp);
      });
    });
    // Vertical neon sign panels on the tower (spawn faces this, not a blank pillar)
    [0.62, -0.62].forEach((sz, si) => {
      const panel = new THREE.Mesh(getBoxGeo(0.86, 3.6, 0.08), neonMats[si % neonMats.length]);
      panel.position.set(0, 3.9, sz);
      g1.add(panel);
      const panelInner = new THREE.Mesh(
        getBoxGeo(0.58, 3.25, 0.09),
        new THREE.MeshBasicMaterial({ color: si === 0 ? 0x67e8f9 : 0xff5da2, fog: true })
      );
      panelInner.position.set(0, 3.9, sz * 1.02);
      g1.add(panelInner);
    });
    const neonRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.7, 0.07, 8, 28),
      neonMats[0]
    );
    neonRing.rotation.x = Math.PI / 2;
    neonRing.position.set(0, 4.9, 0);
    g1.add(neonRing);
    registerFlickerLight(1, 0, 7.2, 0, 0xff5da2, 26, 2.2, 'red', 3.0, { isBeacon: true });
    trapExclCircles.push({ stage: 1, x: 0, z: 0, r: 6.2 });

    // --- Planter cover blocks (barricade-friendly street cover, plaza + ring streets) ---
    [
      [-14.5, -8.5, 4.4, 1.0],
      [11.5, -10.5, 4.4, 1.0],
      [-15.5, 16.0, 4.2, 1.0],
      [6.5, 22.0, 1.0, 4.4],
      [-13.5, 32.0, 4.6, 1.0],
      [34.0, -8.0, 4.4, 1.0],
      [-38, -38, 4.4, 1.0],
      [38, 38, 4.4, 1.0],
      [-38, 38, 4.4, 1.0],
      [38, -38, 4.4, 1.0],
      [-46, -20, 1.0, 4.4],
      [46, 20, 1.0, 4.4],
      [-20, 46, 4.4, 1.0],
      [20, -46, 4.4, 1.0],
    ].forEach(([sx, sz, sw, sd]) => {
      addSimBlock(stage, sx, 0.55, sz, sw, 1.1, sd, planterMat, true);
      addSimBlock(stage, sx, 1.22, sz, sw > sd ? sw * 0.92 : sw + 0.1, 0.26, sd > sw ? sd * 0.92 : sd + 0.1, hedgeMat, false, undefined, 0, false);
    });

    // --- Vending machines at street corners (glowing fronts, emissive only) ---
    [
      [-12.8, -32, Math.PI / 2],
      [5.2, -32, -Math.PI / 2],
      [-12.8, 32, Math.PI / 2],
      [36, 12, Math.PI],
      [-36, -12, 0],
      [52.8, -46, -Math.PI / 2],
      [-52.8, 46, Math.PI / 2],
      [12, 52.8, Math.PI],
    ].forEach(([vx, vz, ry], i) => {
      const machine = new THREE.Group();
      machine.position.set(vx, 0, vz);
      machine.rotation.y = ry;
      const body = new THREE.Mesh(getBoxGeo(1.25, 2.0, 0.85), tokyoWallMats[2]);
      body.position.y = 1.0;
      const front = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.55), neonMats[i % neonMats.length]);
      front.position.set(0, 1.05, 0.44);
      machine.add(body, front);
      g1.add(machine);
      obstacles.push({
        minX: vx - 0.65,
        maxX: vx + 0.65,
        minZ: vz - 0.65,
        maxZ: vz + 0.65,
        minY: 0,
        maxY: 2.0,
        mapStage: stage,
      });
    });
  }

  // =========================================================================
  // MAP 2: INDUSTRIAL COOLING REFINERY — SILOS, SAWTOOTH HALL & PIPE CATWALKS
  // =========================================================================
  {
    const stage: MapStage = 2;
    const g2 = mapGroups[2];
    const theme = SECTOR_SIM_THEMES[2];
    const { floorMat } = buildSimArenaFoundation(stage, 52.5, 22);
    const [turbineSpec, overpassSpec, siloHubSpec, dockSpec] = theme.bunkers;

    // Industrial Refinery Apron + Hazard-Striped Containment Ring around Reactor Core
    const ringInner = new THREE.Mesh(
      new THREE.RingGeometry(11.5, 16.5, 32),
      new THREE.MeshStandardMaterial({ color: 0x1d1a16, roughness: 0.72, metalness: 0.32, envMapIntensity: 0.3 })
    );
    ringInner.rotation.x = -Math.PI / 2;
    ringInner.position.y = 0.025;
    const ringEdge1 = new THREE.Mesh(
      new THREE.RingGeometry(11.3, 11.7, 32),
      new THREE.MeshStandardMaterial({ color: 0x5c5338, roughness: 0.88, side: THREE.DoubleSide })
    );
    ringEdge1.rotation.x = -Math.PI / 2;
    ringEdge1.position.y = 0.04;
    const ringEdge2 = new THREE.Mesh(
      new THREE.RingGeometry(16.3, 16.7, 32),
      new THREE.MeshStandardMaterial({ color: 0x4f2422, roughness: 0.88, side: THREE.DoubleSide })
    );
    ringEdge2.rotation.x = -Math.PI / 2;
    ringEdge2.position.y = 0.04;
    g2.add(ringInner, ringEdge1, ringEdge2);

    // 1) SAWTOOTH TURBINE HALL (East) — 28m Refinery Hall + Sawtooth Skylight Ridges + Rooftop Walkway + Twin Ramps
    addEnterableRoomShell(stage, turbineSpec, refinerySteelMat, gratingDeckMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      skipRoof: true,
    });
    // Western walkable rooftop sniper deck (y = 4.64) along full 28m facade
    addWalkableDeck(stage, 26.6, 4.64, turbineSpec.cz, 7.6, 28.4, 0.3, gratingDeckMat, theme.accentHex, {
      label: 'Turbine Hall Catwalk',
      railings: [
        { side: 'W', height: 1.02 },
        { side: 'N', gapCenter: 25.2, gapWidth: 3.8, height: 1.02 },
        { side: 'S', gapCenter: 25.2, gapWidth: 3.8, height: 1.02 },
      ],
      railMat: refinerySteelMat,
    });
    // Eastern half capped with 4 iconic Industrial Sawtooth Skylight Ridges
    for (let i = 0; i < 4; i++) {
      const sz = -8.5 + i * 7.0;
      const slope = new THREE.Mesh(getBoxGeo(7.0, 0.24, 6.4), refinerySteelMat);
      slope.position.set(33.7, 5.7, sz);
      slope.rotation.x = 0.38;
      const sEdge = new THREE.LineSegments(getBoxEdges(7.0, 0.24, 6.4), getEdgeLineMat(theme.accentHex, 0.45));
      slope.add(sEdge);
      const skylight = new THREE.Mesh(getBoxGeo(6.6, 2.2, 0.14), simGlassMat);
      skylight.position.set(33.7, 5.55, sz - 2.9);
      g2.add(slope, skylight);
    }
    // 3 Tall Refinery Smokestacks behind East Wall
    [-8, 2, 12].forEach((sz) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 14.5, 12), refinerySteelMat);
      stack.position.set(40.5, 7.25, sz);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 0.65, 12), hazardAmberMat);
      band.position.set(40.5, 12.6, sz);
      g2.add(stack, band);
      obstacles.push({ minX: 39.1, maxX: 41.9, minZ: sz - 1.4, maxZ: sz + 1.4, minY: 0, maxY: 14.5, mapStage: 2 });
    });
    // North & South Ramps up to Turbine Hall Roof Walkway
    addWalkableRamp(stage, 23.4, 27.0, 15.6, 25.2, 0, 4.64, 'N', gratingDeckMat, theme.accentHex, 0x8f141a, 'South Turbine Ramp');
    addWalkableRamp(stage, 23.4, 27.0, -21.2, -11.6, 0, 4.64, 'S', gratingDeckMat, theme.accentHex, 0x8f141a, 'North Turbine Ramp');

    // 2) CONTROL OVERPASS (North) — Control Room + Walkable Deck + Elevated East Pipe-Rack Catwalk
    addEnterableRoomShell(stage, overpassSpec, refinerySteelMat, gratingDeckMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.0 },
        { side: 'S', height: 1.0 },
        { side: 'W', gapCenter: -34, gapWidth: 3.8, height: 1.0 },
        { side: 'E', gapCenter: -34, gapWidth: 3.8, height: 1.0 },
      ],
    });
    // Elevated Glass Control Turret Booth on North edge of Overpass Roof
    addSimBlock(stage, -5, 5.7, -37.2, 6.2, 2.6, 2.4, refinerySteelMat, true, theme.accentHex, 0.55);
    const ctrlGlass = new THREE.Mesh(getBoxGeo(5.6, 1.2, 0.16), labGlassMat);
    ctrlGlass.position.set(-5, 6.1, -35.95);
    g2.add(ctrlGlass);
    // West Ramp up to Control Overpass
    addWalkableRamp(stage, -21.6, -12.1, -35.8, -32.2, 0, 4.24, 'E', gratingDeckMat, theme.accentHex, 0x8f141a, 'Overpass West Ramp');
    // Elevated Pipe-Rack Catwalk spanning East from Control Overpass toward North Turbine Approach
    addWalkableDeck(stage, 12.6, 4.24, -34.0, 20.8, 3.6, 0.3, gratingDeckMat, theme.accentHex, {
      label: 'North Pipe Catwalk',
      railings: [
        { side: 'N', height: 1.0 },
        { side: 'S', height: 1.0 },
      ],
      pillars: [
        [6.5, -34.0],
        [18.5, -34.0],
      ],
      pillarMat: refinerySteelMat,
    });
    // East descent ramp from Pipe-Rack Catwalk down to NE Yard
    addWalkableRamp(stage, 22.6, 31.2, -35.8, -32.2, 0, 4.24, 'W', gratingDeckMat, theme.accentHex, 0x8f141a, 'Pipe Catwalk East Ramp');

    // 3) SILO PUMP STATION & TWIN COOLING SILOS (West) — Cylindrical Silos + Elevated Silo Catwalk + Overhead Pipes
    addEnterableRoomShell(stage, siloHubSpec, refinerySteelMat, gratingDeckMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'W', height: 1.0 },
        { side: 'N', height: 1.0 },
        { side: 'S', height: 1.0 },
        { side: 'E', gapCenter: -6, gapWidth: 4.0, height: 1.0 },
      ],
    });
    // Twin Giant Cylindrical Cooling Silos flanking the Pump Station
    [
      [-36.5, -22.0],
      [-36.5, 10.5],
    ].forEach(([sx, sz]) => {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.9, 11.8, 16), refinerySteelMat);
      silo.position.set(sx, 5.9, sz);
      silo.castShadow = true;
      const band1 = new THREE.Mesh(new THREE.CylinderGeometry(4.68, 4.68, 0.55, 16), hazardAmberMat);
      band1.position.set(sx, 3.6, sz);
      const band2 = new THREE.Mesh(new THREE.CylinderGeometry(4.62, 4.62, 0.55, 16), hazardAmberMat);
      band2.position.set(sx, 8.8, sz);
      const sWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.CylinderGeometry(4.64, 5.02, 11.85, 12)),
        getEdgeLineMat(theme.accentHex, 0.36)
      );
      sWire.position.set(sx, 5.9, sz);
      g2.add(silo, band1, band2, sWire);
      obstacles.push({ minX: sx - 4.7, maxX: sx + 4.7, minZ: sz - 4.7, maxZ: sz + 4.7, minY: 0, maxY: 11.8, mapStage: 2 });
      trapExclCircles.push({ stage: 2, x: sx, z: sz, r: 5.8 });
    });
    // Overhead Cooling Pipelines bridging from the Twin Silos toward the Central Reactor
    [-22.0, 10.5].forEach((pz) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 22, 10), refinerySteelMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(-22, 7.6, pz);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 1.2, 10), hazardAmberMat);
      stripe.rotation.z = Math.PI / 2;
      stripe.position.set(-18, 7.6, pz);
      g2.add(pipe, stripe);
    });
    // Elevated Silo Catwalk wrapping East face of Pump Station + South Access Ramp
    addWalkableDeck(stage, -24.8, 4.24, -6.0, 3.6, 26.0, 0.3, gratingDeckMat, theme.accentHex, {
      label: 'West Silo Catwalk',
      railings: [
        { side: 'E', height: 1.0 },
        { side: 'N', height: 1.0 },
        { side: 'S', gapCenter: -24.8, gapWidth: 3.4, height: 1.0 },
      ],
      pillars: [
        [-24.8, -17.5],
        [-24.8, 5.5],
      ],
      pillarMat: refinerySteelMat,
    });
    addWalkableRamp(stage, -26.6, -23.0, 6.6, 16.0, 0, 4.24, 'N', gratingDeckMat, theme.accentHex, 0xeab308, 'Silo Catwalk Ramp');

    // 4) FREIGHT LOADING DOCK (South) — Warehouse + Walkable Roof + Overhead Gantry Crane + East Ramp
    addEnterableRoomShell(stage, dockSpec, concreteMat, gratingDeckMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'S', height: 1.0 },
        { side: 'W', height: 1.0 },
        { side: 'N', height: 1.0 },
        { side: 'E', gapCenter: 34.0, gapWidth: 3.8, height: 1.0 },
      ],
    });
    addWalkableRamp(stage, -8.4, 0.8, 32.2, 35.8, 0, 4.04, 'W', gratingDeckMat, theme.accentHex, 0x8f141a, 'Loading Dock Ramp');
    // Blood-rusted Overhead Portal Gantry Crane straddling the Loading Dock Forecourt
    [-24.5, -7.5].forEach((gx) => {
      addSimBlock(stage, gx, 4.4, 24.5, 0.85, 8.8, 0.85, hazardAmberMat, true, 0x99161b, 0.55);
    });
    addSimBlock(stage, -16.0, 8.9, 24.5, 18.6, 1.05, 1.1, hazardAmberMat, false, 0x99161b, 0.65);

    // Central Octagonal Containment Core + Spinning Iron/Crimson Rings (`reactorRingGroup` / `reactorRings` preserved!)
    addSimBlock(2, 0, 0.5, 0, 5.2, 1.0, 5.2, refinerySteelMat, true, theme.accentHex, 0.85);
    const coreColumn = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.7, 9.5, 8),
      new THREE.MeshStandardMaterial({
        color: 0x1c1517,
        emissive: 0x6b0c12,
        emissiveIntensity: 0.72,
        roughness: 0.45,
        metalness: 0.62,
      })
    );
    coreColumn.position.set(0, 5.2, 0);
    const coreWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.CylinderGeometry(2.05, 2.25, 10.2, 8)),
      getEdgeLineMat(0x8f141a, 0.65)
    );
    coreWire.position.set(0, 5.4, 0);
    g2.add(coreColumn, coreWire);
    obstacles.push({ minX: -2.2, maxX: 2.2, minZ: -2.2, maxZ: 2.2, minY: 0, maxY: 10, mapStage: 2 });

    reactorRingGroup.position.set(0, 5.2, 0);
    const rColors = [0x8f141a, 0x24282e, 0x540a0e];
    for (let i = 0; i < 3; i++) {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(3.2 + i * 0.72, 0.11, 8, 24),
        new THREE.MeshStandardMaterial({ color: rColors[i], emissive: i === 0 ? 0x4a080c : 0x000000, roughness: 0.52, metalness: 0.6 })
      );
      rMesh.rotation.set(i * 0.7, i * 0.9, 0);
      reactorRingGroup.add(rMesh);
      reactorRings.push(rMesh);
    }
    g2.add(reactorRingGroup);
    registerFlickerLight(2, 0, 6.2, 0, 0xa8161d, 28, 1.95, 'red', 4.6, { isBeacon: true });
    trapExclCircles.push({ stage: 2, x: 0, z: 0, r: 6.4 });

    // Industrial Shipping Containers & Cooling Valve Manifolds as Asymmetric Ground Cover
    addSimBlock(stage, -13.5, 1.15, 14.5, 5.2, 2.3, 2.4, hazardAmberMat, true, 0xe62e2e, 0.45);
    addSimBlock(stage, 12.5, 1.15, -10.0, 2.4, 2.3, 5.2, refinerySteelMat, true, theme.accentHex, 0.45);
    addSimBlock(stage, 7.5, 0.9, 26.0, 4.4, 1.8, 1.4, concreteMat, true, theme.accentHex, 0.45);
    addSimBlock(stage, -14.0, 0.9, -22.5, 4.4, 1.8, 1.4, concreteMat, true, theme.accentHex, 0.45);
  }

  // =========================================================================
  // MAP 3: TERRACED BIO-RESEARCH CAMPUS — BIO-DOME, CLEANROOM & HELIPAD
  // =========================================================================
  {
    const stage: MapStage = 3;
    const g3 = mapGroups[3];
    const theme = SECTOR_SIM_THEMES[3];
    const { floorMat } = buildSimArenaFoundation(stage, 52.5, 22);
    const [domeSpec, cleanroomSpec, vaultSpec] = theme.bunkers;

    // Clean Modernist Circular DNA Atrium Plaza + Radial Campus Walkways
    const atriumRing = new THREE.Mesh(
      new THREE.RingGeometry(6.0, 10.8, 36),
      new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.65, metalness: 0.25, envMapIntensity: 0.35 })
    );
    atriumRing.rotation.x = -Math.PI / 2;
    atriumRing.position.y = 0.024;
    const atriumTrim = new THREE.Mesh(
      new THREE.RingGeometry(10.65, 10.95, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    atriumTrim.rotation.x = -Math.PI / 2;
    atriumTrim.position.y = 0.036;
    g3.add(atriumRing, atriumTrim);

    // 1) GLASS BIO-DOME (North) — Architectural Lab Base + Translucent Geodesic Glass Dome + Panoramic Terrace + Twin Ramps
    addEnterableRoomShell(stage, domeSpec, labConcreteMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      skipRoof: true,
    });
    // Wide Front Panoramic Walkable Rooftop Terrace (y = 4.44)
    addWalkableDeck(stage, 0, 4.44, -29.6, 20.8, 5.4, 0.3, labConcreteMat, theme.accentHex, {
      label: 'Bio-Dome Terrace',
      railings: [
        { side: 'S', height: 0.98 },
        { side: 'W', gapCenter: -29.6, gapWidth: 3.8, height: 0.98 },
        { side: 'E', gapCenter: -29.6, gapWidth: 3.8, height: 0.98 },
      ],
      railMat: labGlassMat,
    });
    // Rear Geodesic Translucent Glass Dome Shell capping the rear half of the Bio-Dome
    addSimBlock(stage, 0, 4.3, -35.6, 20.6, 0.3, 6.8, darkConcreteMat, false, theme.accentHex, 0.4);
    const bioDomeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(5.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      labGlassMat
    );
    bioDomeMesh.position.set(0, 4.42, -35.4);
    bioDomeMesh.scale.set(1.65, 0.95, 0.62);
    const bioDomeWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.SphereGeometry(5.66, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      getEdgeLineMat(0x38bdf8, 0.65)
    );
    bioDomeWire.position.copy(bioDomeMesh.position);
    bioDomeWire.scale.copy(bioDomeMesh.scale);
    g3.add(bioDomeMesh, bioDomeWire);
    // Twin Flanking Architectural Ramps climbing East and West onto Bio-Dome Terrace
    addWalkableRamp(stage, -19.2, -10.0, -31.4, -27.8, 0, 4.44, 'E', labConcreteMat, theme.accentHex, 0x38bdf8, 'Bio-Dome West Ramp');
    addWalkableRamp(stage, 10.0, 19.2, -31.4, -27.8, 0, 4.44, 'W', labConcreteMat, theme.accentHex, 0x38bdf8, 'Bio-Dome East Ramp');

    // 2) CANTILEVER CLEANROOM WING (East) — Ribbon-Window Lab + 4.5m Cantilevered Upper Roof Deck + Columned Arcade
    addEnterableRoomShell(stage, cleanroomSpec, labConcreteMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      skipRoof: true,
    });
    // Cantilevered Upper Roof Deck overhanging 4.5m west over a shaded modernist columned arcade
    addWalkableDeck(stage, 29.0, 4.44, cleanroomSpec.cz, 17.6, 24.4, 0.34, labConcreteMat, theme.accentHex, {
      label: 'Cleanroom Overhang Deck',
      railings: [
        { side: 'E', height: 1.0 },
        { side: 'W', height: 1.0 },
        { side: 'N', gapCenter: 29.0, gapWidth: 4.8, height: 1.0 },
        { side: 'S', gapCenter: 24.0, gapWidth: 4.0, height: 1.0 },
      ],
      railMat: labGlassMat,
      pillars: [
        [21.0, -2.5],
        [21.0, 8.0],
        [21.0, 18.5],
      ],
      pillarMat: labConcreteMat,
    });
    // Rooftop cleanroom chiller units providing elevated tactical cover on the deck
    addSimBlock(stage, 33.2, 5.25, 2.0, 2.6, 1.5, 4.2, darkConcreteMat, true, theme.accentHex, 0.55);
    addSimBlock(stage, 33.2, 5.25, 13.5, 2.6, 1.5, 4.2, darkConcreteMat, true, theme.accentHex, 0.55);
    // South Access Ramp climbing North onto Cleanroom Overhang Deck
    addWalkableRamp(stage, 22.2, 25.8, 19.8, 29.2, 0, 4.44, 'N', labConcreteMat, theme.accentHex, 0x38bdf8, 'Cleanroom South Ramp');

    // 3) OPEN ELEVATED HELIPAD TERRACE (NE Landmark) + Skywalk to Cleanroom + SW Approach Ramp
    addWalkableDeck(stage, 29.0, 4.44, -24.0, 15.2, 14.2, 0.42, darkConcreteMat, theme.accentHex, {
      label: 'Campus Helipad Deck',
      railings: [
        { side: 'N', height: 0.92 },
        { side: 'E', height: 0.92 },
        { side: 'W', gapCenter: -24.5, gapWidth: 4.0, height: 0.92 },
        { side: 'S', gapCenter: 29.0, gapWidth: 4.8, height: 0.92 },
      ],
      railMat: labGlassMat,
      pillars: [
        [22.4, -30.0],
        [35.6, -30.0],
        [22.4, -18.0],
        [35.6, -18.0],
      ],
      pillarMat: labConcreteMat,
    });
    // Glowing Cyan Helipad Circle + Bold "H" Marking on top of the Helipad Deck
    const hRing = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.65, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    hRing.rotation.x = -Math.PI / 2;
    hRing.position.set(29.0, 4.47, -24.0);
    const hMat = new THREE.MeshBasicMaterial({ color: 0xfdeaea });
    const hL = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 4.4), hMat);
    hL.rotation.x = -Math.PI / 2;
    hL.position.set(27.5, 4.47, -24.0);
    const hR = hL.clone();
    hR.position.x = 30.5;
    const hBar = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.65), hMat);
    hBar.rotation.x = -Math.PI / 2;
    hBar.position.set(29.0, 4.47, -24.0);
    g3.add(hRing, hL, hR, hBar);
    registerFlickerLight(3, 29.0, 5.4, -24.0, 0x99161b, 22, 1.6, 'red', 3.2, { isBeacon: true });
    // Skywalk connecting Helipad Terrace South edge (-16.9) <-> Cleanroom North edge (-4.2)
    addWalkableDeck(stage, 29.0, 4.44, -10.55, 4.6, 13.4, 0.3, labConcreteMat, theme.accentHex, {
      label: 'Helipad Skywalk',
      railings: [
        { side: 'W', height: 0.96 },
        { side: 'E', height: 0.96 },
      ],
      railMat: labGlassMat,
    });
    // West Approach Ramp climbing East up to Helipad Terrace
    addWalkableRamp(stage, 12.6, 21.8, -26.3, -22.7, 0, 4.44, 'E', labConcreteMat, theme.accentHex, 0x8f141a, 'Helipad Approach Ramp');

    // 4) CRYO-SPECIMEN VAULT (SW) — Cold-Storage Research Vault + Glass Specimen Columns + Walkable Roof + North Ramp
    addEnterableRoomShell(stage, vaultSpec, labConcreteMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'S', height: 1.0 },
        { side: 'W', height: 1.0 },
        { side: 'E', height: 1.0 },
        { side: 'N', gapCenter: -30.4, gapWidth: 4.0, height: 1.0 },
      ],
    });
    addWalkableRamp(stage, -32.2, -28.6, 6.4, 15.9, 0, 4.04, 'S', labConcreteMat, theme.accentHex, 0x8f141a, 'Cryo Vault Ramp');

    // Central Quarantine Morgue Specimen Centrifuge Column (`dnaGroup` preserved, zero crystals!)
    addSimBlock(3, 0, 0.4, 0, 4.8, 0.8, 4.8, darkConcreteMat, true);
    dnaGroup.position.set(0, 1.0, 0);
    const jarGlassMat = new THREE.MeshStandardMaterial({
      color: 0x361b1e,
      emissive: 0x1e080a,
      emissiveIntensity: 0.32,
      roughness: 0.32,
      transparent: true,
      opacity: 0.48,
    });
    const specimenCore = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 9.6, 12), jarGlassMat);
    specimenCore.position.y = 4.9;
    const innerSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 9.8, 8), rustGirderMat);
    innerSpine.position.y = 4.9;
    dnaGroup.add(specimenCore, innerSpine);
    for (let i = 0; i < 5; i++) {
      const y = 0.6 + i * 2.15;
      const flange = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.12, 6, 14), gunmetalMat);
      flange.rotation.x = Math.PI / 2;
      flange.position.y = y;
      dnaGroup.add(flange);
    }
    const topCap3 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.55, 12), obsidianTrimMat);
    topCap3.position.y = 9.95;
    dnaGroup.add(topCap3);
    g3.add(dnaGroup);
    obstacles.push({ minX: -2.4, maxX: 2.4, minZ: -2.4, maxZ: 2.4, minY: 0, maxY: 11, mapStage: 3 });
    registerFlickerLight(3, 0, 6.4, 0, 0x8f1a20, 26, 2.0, 'red', 3.4, { isFaulty: true });
    trapExclCircles.push({ stage: 3, x: 0, z: 0, r: 6.2 });

    // Modernist Glass Specimen Pods & Stepped Architectural Planter Cover in West/South Courtyards
    [
      [-15.5, -1.5],
      [11.5, -9.5],
      [-12.5, 22.0],
      [10.5, 24.5],
    ].forEach(([px, pz]) => {
      addSimBlock(3, px, 1.35, pz, 2.0, 2.7, 2.0, darkConcreteMat, true, 0x38bdf8, 0.65);
      const glassCore = new THREE.Mesh(getBoxGeo(1.3, 1.8, 1.3), labGlassMat);
      glassCore.position.set(px, 1.4, pz);
      g3.add(glassCore);
    });
    addSimBlock(3, -36.5, 0.65, -16.0, 4.6, 1.3, 1.4, labConcreteMat, true, 0x38bdf8, 0.45);
    addSimBlock(3, -8.5, 0.65, 36.0, 5.2, 1.3, 1.2, labConcreteMat, true, 0x38bdf8, 0.45);
  }

  // =========================================================================
  // MAP 4: GEOTHERMAL QUARRY STRONGHOLD — MAGMA TRENCH, CRUSHER & DRILL RIG
  // =========================================================================
  {
    const stage: MapStage = 4;
    const g4 = mapGroups[4];
    const theme = SECTOR_SIM_THEMES[4];
    const { floorMat } = buildSimArenaFoundation(stage, 52.5, 22);
    const [crusherSpec, drillSpec, blastSpec, shackSpec] = theme.bunkers;

    // Dramatic North-South Blood-Ember Drain Trench at x = -11.5 crossed by 3 Wide Steel Grating Bridges
    const trenchBed = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 102), magmaGlowMat);
    trenchBed.rotation.x = -Math.PI / 2;
    trenchBed.position.set(-11.5, 0.024, 0);
    const trenchCore = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 102),
      new THREE.MeshBasicMaterial({ color: 0x8f1116, transparent: true, opacity: 0.72 })
    );
    trenchCore.rotation.x = -Math.PI / 2;
    trenchCore.position.set(-11.5, 0.03, 0);
    g4.add(trenchBed, trenchCore);

    // 3 Heavy Rust-Steel Grating Bridge Crossings over the Trench (flush walkable roadbed)
    [-26, 10, 30].forEach((bz) => {
      const bridgeDeck = new THREE.Mesh(getBoxGeo(8.2, 0.14, 7.2), gratingDeckMat);
      bridgeDeck.position.set(-11.5, 0.07, bz);
      const bEdge = new THREE.LineSegments(getBoxEdges(8.2, 0.14, 7.2), getEdgeLineMat(0x7c1418, 0.55));
      bridgeDeck.add(bEdge);
      g4.add(bridgeDeck);
      // Low steel side trusses framing each crossing
      [-3.5, 3.5].forEach((offZ) => {
        addSimBlock(stage, -11.5, 0.55, bz + offZ, 7.8, 0.9, 0.35, rustGirderMat, true, 0x7c1418, 0.45);
      });
    });

    // 1) ORE CRUSHER RIDGE (West) — Terraced Basalt & Rust-Steel Crusher Plant + Twin Ramps + Ore Hopper
    addEnterableRoomShell(stage, crusherSpec, basaltRockMat, gratingDeckMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'W', height: 1.05 },
        { side: 'E', gapCenter: -17.0, gapWidth: 4.0, height: 1.05 },
        { side: 'N', gapCenter: -29.9, gapWidth: 4.0, height: 1.05 },
        { side: 'S', gapCenter: -29.9, gapWidth: 4.0, height: 1.05 },
      ],
    });
    // Stepped basalt rock buttresses flanking the West ridge of the Ore Crusher
    addSimBlock(stage, -41.0, 2.2, -12.0, 4.4, 4.4, 12.0, basaltRockMat, true, theme.accentHex, 0.32);
    addSimBlock(stage, -40.2, 1.3, -2.0, 3.4, 2.6, 8.0, basaltRockMat, true, theme.accentHex, 0.32);
    // Steel Rotary Crusher Hopper on West Roof Edge
    addSimBlock(stage, -36.5, 5.8, -8.0, 3.8, 2.8, 5.2, rustGirderMat, true, 0x8f141a, 0.5);
    // North & South Quarry Ramps climbing onto Ore Crusher Ridge Roof (y = 4.44)
    addWalkableRamp(stage, -31.8, -28.0, 1.6, 11.2, 0, 4.44, 'N', rustGirderMat, theme.accentHex, 0x8f141a, 'Crusher South Ramp');
    addWalkableRamp(stage, -31.8, -28.0, -27.2, -17.6, 0, 4.44, 'S', rustGirderMat, theme.accentHex, 0x8f141a, 'Crusher North Ramp');

    // 2) DRILL-RIG FORTRESS (NE) — Operations Bunker + Towering 16m Open-Lattice Steel Drill Derrick + West Ramp
    addEnterableRoomShell(stage, drillSpec, basaltRockMat, gratingDeckMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.05 },
        { side: 'E', height: 1.05 },
        { side: 'S', height: 1.05 },
        { side: 'W', gapCenter: -23.6, gapWidth: 9.4, height: 1.05 },
      ],
    });
    // 16m Open-Lattice Geothermal Drill Derrick rising from NE corner of Drill-Rig Roof
    const dxC = 29.8;
    const dzC = -29.2;
    [
      [-1.9, -1.9],
      [1.9, -1.9],
      [-1.9, 1.9],
      [1.9, 1.9],
    ].forEach(([ox, oz]) => {
      const leg = new THREE.Mesh(getBoxGeo(0.36, 12.0, 0.36), rustGirderMat);
      leg.position.set(dxC + ox * 0.72, 10.4, dzC + oz * 0.72);
      leg.rotation.z = ox > 0 ? 0.1 : -0.1;
      leg.rotation.x = oz > 0 ? -0.1 : 0.1;
      g4.add(leg);
    });
    // Derrick cross-bracing rings & central rotary drill column
    [6.8, 10.2, 13.6, 16.0].forEach((ry, idx) => {
      const rw = 4.0 - idx * 0.65;
      addSimBlock(stage, dxC, ry, dzC, rw, 0.28, rw, rustGirderMat, false, 0x8f141a, 0.55);
    });
    const drillShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 12.2, 8), refinerySteelMat);
    drillShaft.position.set(dxC, 10.4, dzC);
    g4.add(drillShaft);
    registerFlickerLight(4, dxC, 16.6, dzC, 0x99161b, 24, 1.8, 'red', 3.4, { isBeacon: true });
    // West Ground Ramp climbing East onto Drill-Rig Fortress Roof
    addWalkableRamp(stage, 9.2, 18.9, -27.8, -24.2, 0, 4.44, 'E', rustGirderMat, theme.accentHex, 0x8f141a, 'Drill-Rig Ramp');

    // OVERHEAD WALKABLE ORE-CONVEYOR CATWALK spanning across the Magma Trench (Ore Crusher <-> Drill-Rig)
    // Short corner landing joining Crusher NE edge to Conveyor Bridge
    addWalkableDeck(stage, -24.5, 4.44, -18.5, 5.2, 5.0, 0.3, gratingDeckMat, theme.accentHex, {
      label: 'Conveyor Transfer Deck',
      railings: [{ side: 'N', height: 1.0 }],
      railMat: rustGirderMat,
    });
    addWalkableDeck(stage, -1.8, 4.44, -21.0, 41.2, 3.4, 0.32, gratingDeckMat, theme.accentHex, {
      label: 'Overhead Ore Conveyor',
      railings: [
        { side: 'N', height: 1.0 },
        { side: 'S', height: 1.0 },
      ],
      railMat: rustGirderMat,
      pillars: [
        [-16.5, -21.0],
        [-6.5, -21.0],
        [6.5, -21.0],
      ],
      pillarMat: rustGirderMat,
    });

    // 3) BLAST-SHELTER BUNKER (SE) — Reinforced Concrete & Basalt Bunker + Sloped Buttresses + North Ramp
    addEnterableRoomShell(stage, blastSpec, basaltRockMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'S', height: 1.0 },
        { side: 'E', height: 1.0 },
        { side: 'W', height: 1.0 },
        { side: 'N', gapCenter: 28.0, gapWidth: 3.8, height: 1.0 },
      ],
    });
    addWalkableRamp(stage, 26.2, 29.8, 10.8, 20.4, 0, 4.04, 'S', rustGirderMat, theme.accentHex, 0x8f141a, 'Blast-Shelter Ramp');

    // 4) QUARRY POWDER SHACK (SW) — Mining Depot + East Ramp
    addEnterableRoomShell(stage, shackSpec, rustGirderMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.0 },
        { side: 'S', height: 1.0 },
        { side: 'W', height: 1.0 },
        { side: 'E', gapCenter: 30.0, gapWidth: 3.6, height: 1.0 },
      ],
    });
    addWalkableRamp(stage, -26.8, -18.2, 28.2, 31.8, 0, 4.04, 'W', rustGirderMat, theme.accentHex, 0x8f141a, 'Powder Shack Ramp');

    // Central Charred Cast-Iron Boiler Furnace Core (`riftGroup` / `riftRings` preserved, zero crystals!)
    addSimBlock(4, 0, 0.45, 0, 4.6, 0.9, 4.6, basaltRockMat, true);
    riftGroup.position.set(0, 4.6, 0);
    const furnaceCore = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.55, 3.2, 10),
      new THREE.MeshStandardMaterial({
        color: 0x1a0e10,
        emissive: 0x6b0b12,
        emissiveIntensity: 0.78,
        roughness: 0.78,
        metalness: 0.48,
      })
    );
    const furnaceCap = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.45, 0.42, 10), rustGirderMat);
    furnaceCap.position.y = 1.75;
    riftGroup.add(furnaceCore, furnaceCap);

    for (let i = 0; i < 3; i++) {
      const rr = new THREE.Mesh(
        new THREE.TorusGeometry(2.35 + i * 0.55, 0.12, 6, 18),
        i === 1 ? gunmetalMat : rustGirderMat
      );
      rr.rotation.set(0.45 * i, 1.1 * i, 0.25 * i);
      riftGroup.add(rr);
      riftRings.push(rr);
    }
    g4.add(riftGroup);
    obstacles.push({ minX: -2.3, maxX: 2.3, minZ: -2.3, maxZ: 2.3, minY: 0, maxY: 6, mapStage: 4 });
    registerFlickerLight(4, 0, 5.4, 0, 0x9e161b, 28, 2.3, 'red', 4.0, { isFire: true });
    trapExclCircles.push({ stage: 4, x: 0, z: 0, r: 6.2 });

    // Jagged Stepped Basalt Quarry Rock Outcrops as Natural Mining Cover
    [
      [11.5, -9.5, 3.2, 2.8, 2.6],
      [14.0, 4.5, 2.8, 2.4, 4.2],
      [-21.0, 18.0, 3.4, 2.6, 2.6],
      [6.5, 24.5, 4.2, 1.6, 1.8],
      [-20.5, -34.0, 3.8, 3.2, 3.2],
    ].forEach(([rx, rz, rw, rh, rd]) => {
      addSimBlock(4, rx, rh / 2, rz, rw, rh, rd, basaltRockMat, true, theme.accentHex, 0.38);
    });
  }

  // =========================================================================
  // MAP 5: ARCTIC RADAR & ICEBREAKER DOCK — RADOME, SHIP HULL & POLAR BARRACKS
  // =========================================================================
  {
    const stage: MapStage = 5;
    const g5 = mapGroups[5];
    const theme = SECTOR_SIM_THEMES[5];
    const { floorMat } = buildSimArenaFoundation(stage, 52.5, 22);
    const [radomeSpec, shipSpec, barracksSpec, relaySpec] = theme.bunkers;

    // Frozen Polar Drydock Ice Sheet under the Icebreaker Hull (SW)
    const drydockIce = new THREE.Mesh(
      new THREE.PlaneGeometry(38, 22),
      new THREE.MeshStandardMaterial({ color: 0x111a24, roughness: 0.36, metalness: 0.26, envMapIntensity: 0.28 })
    );
    drydockIce.rotation.x = -Math.PI / 2;
    drydockIce.position.set(-20, 0.025, 27);
    const dockEdge = new THREE.Mesh(
      new THREE.PlaneGeometry(38.4, 0.25),
      new THREE.MeshBasicMaterial({ color: 0x4b5c69 })
    );
    dockEdge.rotation.x = -Math.PI / 2;
    dockEdge.position.set(-20, 0.036, 16.0);
    g5.add(drydockIce, dockEdge);

    // 1) RADOME OBSERVATORY (NW) — Polar Fortress Base + Darkened Geodesic Radome Sphere + Twin Ramps
    addEnterableRoomShell(stage, radomeSpec, arcticSnowSlateMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.0 },
        { side: 'W', height: 1.0 },
        { side: 'S', gapCenter: -30.4, gapWidth: 4.0, height: 1.0 },
        { side: 'E', gapCenter: -24.0, gapWidth: 4.0, height: 1.0 },
      ],
    });
    // Giant Geodesic Radome perched on NW quadrant of Observatory Roof
    const radomePed = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.0, 1.3, 14), darkConcreteMat);
    radomePed.position.set(-29.0, 4.9, -28.6);
    const radomeSphere = new THREE.Mesh(new THREE.SphereGeometry(4.35, 14, 10), radomeWhiteMat);
    radomeSphere.position.set(-29.0, 8.8, -28.6);
    radomeSphere.castShadow = true;
    g5.add(radomePed, radomeSphere);
    obstacles.push({ minX: -32.8, maxX: -25.2, minZ: -32.4, maxZ: -24.8, minY: 4.24, maxY: 13.0, mapStage: 5 });
    registerFlickerLight(5, -29.0, 13.4, -28.6, 0x99161b, 22, 1.6, 'red', 3.0, { isBeacon: true });
    // Twin Ramps up to Radome Observatory Deck (y = 4.24)
    addWalkableRamp(stage, -17.8, -8.4, -25.8, -22.2, 0, 4.24, 'W', arcticSnowSlateMat, theme.accentHex, 0x8f141a, 'Radome East Ramp');
    addWalkableRamp(stage, -32.2, -28.6, -18.8, -9.4, 0, 4.24, 'N', arcticSnowSlateMat, theme.accentHex, 0x8f141a, 'Radome South Ramp');

    // 2) ICEBREAKER VESSEL HULL (SW) — Naval Hull + Pointed Bow + Walkable Main Deck + Elevated Captain's Bridge + Gangplank
    addEnterableRoomShell(stage, shipSpec, shipHullNavyMat, gratingDeckMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      solidSides: ['S', 'W'],
      roofRailings: [
        { side: 'S', height: 0.96 },
        { side: 'W', height: 0.96 },
        { side: 'E', height: 0.96 },
        { side: 'N', gapCenter: -15.0, gapWidth: 4.0, height: 0.96 },
      ],
    });
    // Dark Oxidized Hull Stripe along North & South Hull Flanks
    const hullStripeN = new THREE.Mesh(getBoxGeo(22.2, 0.52, 0.14), arcticOrangeMat);
    hullStripeN.position.set(-22, 1.9, 21.44);
    const hullStripeS = hullStripeN.clone();
    hullStripeS.position.z = 32.56;
    g5.add(hullStripeN, hullStripeS);
    // Pointed Tapered Icebreaker Bow projecting East (x = -11 to -5.5)
    addSimBlock(stage, -9.4, 1.55, 27.0, 3.2, 3.1, 7.8, shipHullNavyMat, true, theme.accentHex, 0.48);
    addSimBlock(stage, -6.9, 1.65, 27.0, 2.4, 3.3, 4.2, arcticOrangeMat, true, theme.accentHex, 0.55);
    addWalkableDeck(stage, -8.5, 3.04, 27.0, 4.8, 7.6, 0.28, gratingDeckMat, theme.accentHex, {
      label: 'Icebreaker Forecastle',
      railings: [
        { side: 'N', height: 0.92 },
        { side: 'S', height: 0.92 },
        { side: 'E', height: 0.92 },
      ],
      railMat: arcticOrangeMat,
    });
    // Elevated Aft Captain's Bridge Deck (y = 5.44) on West Stern + Companionway Ramp from Main Deck (3.04 -> 5.44)
    addSimBlock(stage, -29.4, 4.2, 27.0, 6.4, 2.3, 8.8, radomeWhiteMat, true, theme.accentHex, 0.45);
    addWalkableDeck(stage, -29.4, 5.44, 27.0, 6.8, 9.2, 0.28, darkConcreteMat, theme.accentHex, {
      label: 'Icebreaker Bridge',
      railings: [
        { side: 'W', height: 0.96 },
        { side: 'N', height: 0.96 },
        { side: 'S', height: 0.96 },
        { side: 'E', gapCenter: 24.4, gapWidth: 3.2, height: 0.96 },
      ],
      railMat: arcticOrangeMat,
    });
    // Bridge Radar Mast & Funnel Smokestack
    addSimBlock(stage, -31.2, 7.2, 29.4, 1.5, 3.4, 1.8, arcticOrangeMat, true, theme.accentHex, 0.55);
    // Boarding Gangplank Ramp (y = 0 -> 3.04) & Bridge Companionway Ramp (y = 3.04 -> 5.44)
    addWalkableRamp(stage, -16.8, -13.2, 14.4, 21.9, 0, 3.04, 'S', arcticOrangeMat, theme.accentHex, 0x8f141a, 'Ship Gangplank');
    addWalkableRamp(stage, -26.4, -20.6, 22.8, 26.0, 3.04, 5.44, 'W', gratingDeckMat, theme.accentHex, 0x8f141a, 'Bridge Companionway');

    // 3) POLAR BARRACKS (East) — Aerodynamic Snow-Shed Roof + 24m Walkable West Balcony + Heated Pipeline Catwalk
    addEnterableRoomShell(stage, barracksSpec, arcticSnowSlateMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      skipRoof: true,
    });
    // Walkable West Balcony Deck (y = 4.24)
    addWalkableDeck(stage, 28.6, 4.24, barracksSpec.cz, 7.4, 24.4, 0.3, gratingDeckMat, theme.accentHex, {
      label: 'Polar Barracks Deck',
      railings: [
        { side: 'W', height: 1.0 },
        { side: 'N', gapCenter: 26.8, gapWidth: 3.8, height: 1.0 },
        { side: 'S', gapCenter: 27.0, gapWidth: 3.8, height: 1.0 },
      ],
      railMat: arcticSnowSlateMat,
    });
    // Angled Snow-Shed Arctic Roof Wedge capping the East half of the Barracks
    const snowRoof = new THREE.Mesh(getBoxGeo(7.0, 0.34, 24.4), arcticSnowSlateMat);
    snowRoof.position.set(35.4, 5.4, barracksSpec.cz);
    snowRoof.rotation.z = -0.34;
    const srEdge = new THREE.LineSegments(getBoxEdges(7.0, 0.34, 24.4), getEdgeLineMat(0x4b5c69, 0.35));
    snowRoof.add(srEdge);
    g5.add(snowRoof);
    // Dark Crimson-Iron Accent Strips along Barracks West Wall
    [-6, 4, 14].forEach((bz) => {
      const strip = new THREE.Mesh(getBoxGeo(0.16, 3.8, 0.9), arcticOrangeMat);
      strip.position.set(25.44, 2.0, bz);
      g5.add(strip);
    });
    // South Ramp climbing North onto Polar Barracks Deck
    addWalkableRamp(stage, 25.2, 28.8, 15.8, 25.0, 0, 4.24, 'N', gratingDeckMat, theme.accentHex, 0x8f141a, 'Barracks South Ramp');

    // 4) WEATHER RELAY POST (NE) + Heated Pipeline Catwalk linking Barracks <-> Relay + West Ramp
    addEnterableRoomShell(stage, relaySpec, arcticSnowSlateMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.0 },
        { side: 'E', height: 1.0 },
        { side: 'W', gapCenter: -32.0, gapWidth: 3.8, height: 1.0 },
        { side: 'S', gapCenter: 26.8, gapWidth: 3.8, height: 1.0 },
      ],
    });
    // Weather Station Anemometer & Comms Mast on NE roof corner
    addSimBlock(stage, 27.4, 6.8, -34.6, 0.45, 5.4, 0.45, arcticOrangeMat, true, theme.accentHex, 0.65);
    addWalkableRamp(stage, 10.0, 19.0, -33.8, -30.2, 0, 4.04, 'E', arcticSnowSlateMat, theme.accentHex, 0x8f141a, 'Weather Relay Ramp');
    // Heated Utility Pipeline Catwalk connecting Polar Barracks (-8) <-> Weather Relay Post (-27.25)
    addWalkableDeck(stage, 26.8, 4.14, -17.6, 3.4, 19.8, 0.3, gratingDeckMat, theme.accentHex, {
      label: 'Heated Pipeline Catwalk',
      railings: [
        { side: 'W', height: 0.98 },
        { side: 'E', height: 0.98 },
      ],
      pillars: [
        [26.8, -14.0],
        [26.8, -22.0],
      ],
      pillarMat: arcticSnowSlateMat,
    });
    // Insulated Dark-Rusted Heating Pipe running along the East flank of the Catwalk
    const heatPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 20.4, 10), arcticOrangeMat);
    heatPipe.rotation.x = Math.PI / 2;
    heatPipe.position.set(29.0, 3.9, -17.6);
    g5.add(heatPipe);

    // Central Frosted Cold-Storage Condenser Tower (`cryoGroup` / `cryoRings` preserved, zero crystals!)
    addSimBlock(5, 0, 0.45, 0, 4.4, 0.9, 4.4, arcticSnowSlateMat, true);
    cryoGroup.position.set(0, 4.5, 0);
    const condenserCore = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.45, 4.6, 12),
      new THREE.MeshStandardMaterial({ color: 0x202932, roughness: 0.65, metalness: 0.48 })
    );
    const condenserBulb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.52, 10),
      new THREE.MeshStandardMaterial({ color: 0x7c151a, emissive: 0x6b0c12, emissiveIntensity: 0.72, roughness: 0.3 })
    );
    condenserBulb.position.y = 2.65;
    cryoGroup.add(condenserCore, condenserBulb);

    for (let i = 0; i < 3; i++) {
      const cr = new THREE.Mesh(
        new THREE.TorusGeometry(2.1 + i * 0.52, 0.11, 6, 14),
        i === 1 ? gunmetalMat : arcticSnowSlateMat
      );
      cr.rotation.set(Math.PI / 2 + i * 0.25, i * 0.7, 0);
      cryoGroup.add(cr);
      cryoRings.push(cr);
    }
    g5.add(cryoGroup);
    obstacles.push({ minX: -2.2, maxX: 2.2, minZ: -2.2, maxZ: 2.2, minY: 0, maxY: 6, mapStage: 5 });
    registerFlickerLight(5, 0, 6.2, 0, 0x8f1a20, 28, 2.0, 'red', 3.4, { isFaulty: true });
    trapExclCircles.push({ stage: 5, x: 0, z: 0, r: 6.2 });

    // Polar Dark Shipping Containers & Glacial Ice-Ridge Barricades as Ground Cover
    addSimBlock(5, 13.5, 1.15, 10.5, 2.4, 2.3, 5.2, arcticOrangeMat, true, 0x526470, 0.45);
    addSimBlock(5, -14.5, 1.15, -4.0, 4.6, 1.5, 1.6, arcticSnowSlateMat, true, 0x526470, 0.45);
    addSimBlock(5, 8.5, 0.9, -22.5, 4.4, 1.8, 1.4, arcticSnowSlateMat, true, 0x526470, 0.45);
    addSimBlock(5, 8.0, 0.9, 34.0, 4.8, 1.8, 1.5, shipHullNavyMat, true, 0x526470, 0.45);
  }

  // =========================================================================
  // MAP 6: BRUTALIST OBSERVATORY CITADEL — COLONNADE, VIADUCT, ZIGGURAT & DOME
  // =========================================================================
  {
    const stage: MapStage = 6;
    const g6 = mapGroups[6];
    const theme = SECTOR_SIM_THEMES[6];
    const { floorMat } = buildSimArenaFoundation(stage, 52.5, 22);
    const [colonnadeSpec, viaductSpec, zigguratSpec, obsSpec] = theme.bunkers;

    // Monumental Astronomical Meridian Floor Dial (centered at 0,0)
    const crucibleRing = new THREE.Mesh(
      new THREE.RingGeometry(11.5, 21.5, 32),
      new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.86, metalness: 0.18 })
    );
    crucibleRing.rotation.x = -Math.PI / 2;
    crucibleRing.position.y = 0.025;
    const cEdgeA = new THREE.Mesh(
      new THREE.RingGeometry(11.3, 11.65, 32),
      new THREE.MeshStandardMaterial({ color: 0x3b3630, roughness: 0.78, side: THREE.DoubleSide })
    );
    cEdgeA.rotation.x = -Math.PI / 2;
    cEdgeA.position.y = 0.038;
    const cEdgeB = new THREE.Mesh(
      new THREE.RingGeometry(21.3, 21.7, 32),
      new THREE.MeshStandardMaterial({ color: 0x4f4536, roughness: 0.78, side: THREE.DoubleSide })
    );
    cEdgeB.rotation.x = -Math.PI / 2;
    cEdgeB.position.y = 0.038;
    g6.add(crucibleRing, cEdgeA, cEdgeB);

    // 1) ARCHED COLONNADE (NW) — Monumental 22m Brutalist Sanctuary + 6-Pillar Brass Colonnade + Twin Grand Ramps
    addEnterableRoomShell(stage, colonnadeSpec, brutalistStoneMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.08 },
        { side: 'E', gapCenter: -29.0, gapWidth: 4.4, height: 1.08 },
        { side: 'W', gapCenter: -29.0, gapWidth: 4.4, height: 1.08 },
      ],
    });
    // Monumental 6-Pillar Colonnade Arcade projecting along South face
    [-31, -27.4, -23.8, -20.2, -16.6, -13.0].forEach((px) => {
      addSimBlock(stage, px, 2.2, -21.8, 0.85, 4.4, 0.85, brutalistStoneMat, true, theme.accentHex, 0.42);
      const cap = new THREE.Mesh(getBoxGeo(1.05, 0.24, 1.05), observatoryBrassMat);
      cap.position.set(px, 4.2, -21.8);
      g6.add(cap);
    });
    // Overhanging Colonnade Arcade Promenade Slab
    addWalkableDeck(stage, -22.0, 4.64, -22.2, 22.6, 2.4, 0.34, brutalistStoneMat, theme.accentHex, {
      label: 'Colonnade Promenade',
      railings: [{ side: 'S', height: 0.98 }],
      railMat: brutalistStoneMat,
    });
    // East & West Grand Brutalist Ramps climbing flush onto Arched Colonnade (y = 4.64)
    addWalkableRamp(stage, -11.4, -2.0, -30.8, -27.2, 0, 4.64, 'W', brutalistStoneMat, theme.accentHex, 0x8f141a, 'Colonnade East Ramp');
    addWalkableRamp(stage, -42.4, -32.6, -30.8, -27.2, 0, 4.64, 'E', brutalistStoneMat, theme.accentHex, 0x8f141a, 'Colonnade West Ramp');

    // 2) TWIN-BRIDGE VIADUCT (East) — Vaulted Brutalist Viaduct Hall + 26m Elevated Deck + South Arch Skybridge to Observatory
    addEnterableRoomShell(stage, viaductSpec, brutalistStoneMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'E', height: 1.06 },
        { side: 'W', height: 1.06 },
        { side: 'N', gapCenter: 30.6, gapWidth: 4.0, height: 1.06 },
        { side: 'S', gapCenter: 28.5, gapWidth: 4.6, height: 1.06 },
      ],
    });
    // Brutalist Exterior Buttress Ribs with Blackened Iron Caps along West Viaduct Facade
    [-14, -8, 0, 6].forEach((vz) => {
      addSimBlock(stage, 24.4, 2.2, vz, 0.9, 4.4, 0.9, brutalistStoneMat, true, theme.accentHex, 0.45);
      const ribCap = new THREE.Mesh(getBoxGeo(1.05, 0.24, 1.05), observatoryBrassMat);
      ribCap.position.set(24.4, 4.3, vz);
      g6.add(ribCap);
    });
    // North Viaduct Access Ramp
    addWalkableRamp(stage, 28.8, 32.4, -26.5, -16.6, 0, 4.64, 'S', brutalistStoneMat, theme.accentHex, 0x8f141a, 'Viaduct North Ramp');
    // Elevated Arch Skybridge linking Viaduct South edge (z = 9) <-> Slit-Dome Observatory North edge (z = 21)
    addWalkableDeck(stage, 28.5, 4.64, 15.0, 4.4, 12.8, 0.36, brutalistStoneMat, theme.accentHex, {
      label: 'Citadel Arch Skybridge',
      railings: [
        { side: 'W', height: 1.02 },
        { side: 'E', height: 1.02 },
      ],
      pillars: [
        [26.8, 15.0],
        [30.2, 15.0],
      ],
      pillarMat: brutalistStoneMat,
    });

    // 3) STEPPED ZIGGURAT (SW) — 3-Tier Climbable Brutalist Pyramid (Ground -> Tier 1 at 4.44 -> Tier 2 at 6.84!)
    addEnterableRoomShell(stage, zigguratSpec, brutalistStoneMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'S', height: 1.0 },
        { side: 'W', height: 1.0 },
        { side: 'E', height: 1.0 },
        { side: 'N', gapCenter: -26.0, gapWidth: 4.0, height: 1.0 },
      ],
    });
    // Lower Ziggurat Ramp (Ground -> Tier 1 at y = 4.44)
    addWalkableRamp(stage, -27.8, -24.2, 9.2, 18.8, 0, 4.44, 'S', brutalistStoneMat, theme.accentHex, 0x8f141a, 'Ziggurat Tier-1 Ramp');
    // Tier 2 Monumental Pyramid Block + Upper Firing Terrace at y = 6.84
    addSimBlock(stage, -27.5, 5.5, 27.5, 9.2, 2.2, 8.2, brutalistStoneMat, true, theme.accentHex, 0.55);
    addWalkableDeck(stage, -27.5, 6.84, 27.5, 9.6, 8.6, 0.28, darkConcreteMat, 0x8f141a, {
      label: 'Ziggurat Summit Deck',
      railings: [
        { side: 'N', height: 0.96 },
        { side: 'S', height: 0.96 },
        { side: 'W', height: 0.96 },
        { side: 'E', gapCenter: 27.1, gapWidth: 3.6, height: 0.96 },
      ],
      railMat: brutalistStoneMat,
    });
    // Upper Ziggurat Ramp (Tier 1 at 4.44 -> Tier 2 Summit at 6.84!)
    addWalkableRamp(stage, -23.2, -18.0, 25.4, 28.8, 4.44, 6.84, 'W', brutalistStoneMat, 0x8f141a, 0x5c1419, 'Ziggurat Summit Ramp');
    // Iron Obelisk crowning the SW corner of Ziggurat Summit
    addSimBlock(stage, -30.6, 8.5, 30.2, 1.2, 3.2, 1.2, observatoryBrassMat, true, 0x8f141a, 0.6);

    // 4) SLIT-DOME OBSERVATORY (SE) — Brutalist Stone Drum + Slit Observatory Dome + Dark Iron Telescope
    addEnterableRoomShell(stage, obsSpec, brutalistStoneMat, darkConcreteMat, floorMat, theme.accentHex, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'S', height: 1.0 },
        { side: 'E', height: 1.0 },
        { side: 'N', gapCenter: 28.5, gapWidth: 4.6, height: 1.0 },
        { side: 'W', gapCenter: 30.7, gapWidth: 3.8, height: 1.0 },
      ],
    });
    // Slit Observatory Dome & Angled Iron Telescope perched on center-SE of Observatory Roof
    const obsDomeL = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 14, 10, 0.25, Math.PI * 0.85, 0, Math.PI * 0.5),
      brutalistStoneMat
    );
    obsDomeL.position.set(27.0, 4.44, 29.0);
    const obsDomeR = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 14, 10, Math.PI + 0.25, Math.PI * 0.85, 0, Math.PI * 0.5),
      brutalistStoneMat
    );
    obsDomeR.position.set(27.0, 4.44, 29.0);
    const obsRingBrass = new THREE.Mesh(new THREE.TorusGeometry(4.22, 0.16, 8, 24), observatoryBrassMat);
    obsRingBrass.rotation.x = Math.PI / 2;
    obsRingBrass.position.set(27.0, 4.55, 29.0);
    const telescope = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 6.2, 12), observatoryBrassMat);
    telescope.position.set(26.2, 7.6, 28.0);
    telescope.rotation.z = 0.45;
    telescope.rotation.x = -0.52;
    g6.add(obsDomeL, obsDomeR, obsRingBrass, telescope);
    obstacles.push({ minX: 23.4, maxX: 30.6, minZ: 25.4, maxZ: 32.6, minY: 4.44, maxY: 8.8, mapStage: 6 });
    // West Observatory Access Ramp
    addWalkableRamp(stage, 10.0, 19.4, 29.0, 32.4, 0, 4.44, 'E', brutalistStoneMat, theme.accentHex, 0x8f141a, 'Observatory West Ramp');

    // Central Blackened-Iron Catacomb Reliquary Bell & Blood-Iron Orrery (`voidGroup` / `voidRings` preserved)
    addSimBlock(6, 0, 0.5, 0, 4.8, 1.0, 4.8, brutalistStoneMat, true);
    voidGroup.position.set(0, 5.2, 0);
    const bellCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.55, 2.4, 12),
      new THREE.MeshStandardMaterial({ color: 0x1b1719, roughness: 0.68, metalness: 0.62 })
    );
    const tarnishedBronzeMat = new THREE.MeshStandardMaterial({ color: 0x3b171b, roughness: 0.56, metalness: 0.68 });
    voidGroup.add(bellCore);
    for (let i = 0; i < 3; i++) {
      const vr = new THREE.Mesh(
        new THREE.TorusGeometry(2.35 + i * 0.72, 0.1, 6, 20),
        i % 2 === 0 ? tarnishedBronzeMat : gunmetalMat
      );
      vr.rotation.set(i * 0.55, i * 0.85, i * 0.35);
      voidGroup.add(vr);
      voidRings.push(vr);
    }
    g6.add(voidGroup);
    obstacles.push({ minX: -2.4, maxX: 2.4, minZ: -2.4, maxZ: 2.4, minY: 0, maxY: 6.5, mapStage: 6 });
    registerFlickerLight(6, 0, 6.2, 0, 0x99161b, 28, 2.2, 'red', 4.0, { isFaulty: true });
    trapExclCircles.push({ stage: 6, x: 0, z: 0, r: 6.4 });

    // Asymmetric Iron-Ringed Catacomb Monoliths & Stone Cover Walls
    [
      [-16.5, -9.5],
      [15.5, -13.5],
      [-12.5, 19.5],
      [15.5, 16.5],
    ].forEach(([ox, oz]) => {
      addSimBlock(6, ox, 2.4, oz, 1.8, 4.8, 1.8, brutalistStoneMat, true, 0x8f141a, 0.55);
      const obRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.45, 0.08, 6, 16),
        observatoryBrassMat
      );
      obRing.rotation.x = Math.PI / 2;
      obRing.position.set(ox, 4.2, oz);
      g6.add(obRing);
    });
    addSimBlock(6, -12.0, 0.75, 29.0, 4.6, 1.5, 1.1, brutalistStoneMat, true, 0x8f141a, 0.45);
    addSimBlock(6, 12.0, 0.75, -28.0, 4.6, 1.5, 1.1, brutalistStoneMat, true, 0x8f141a, 0.45);
  }

  // =========================================================================
  // MAP 7: SHATTERED FRONTIER VALLEY — MACRO-GRID HORIZON EXPANSE (228m x 228m)
  // =========================================================================
  {
    const stage: MapStage = 7;
    const g7 = mapGroups[7];
    const theme = SECTOR_SIM_THEMES[7];
    const { laneMat, floorMat, roofMat } = buildSimArenaFoundation(stage, 112.5, 44);
    const [
      relayCitadelSpec,
      freightDepotSpec,
      railYardSpec,
      commandRidgeSpec,
      outpostHubSpec,
      overpassTowerSpec,
      watchVaultSpec,
      fuelRefinerySpec,
    ] = theme.bunkers;

    // Main Valley Macro-Grid Highways (N-S & E-W) + 4 Diagonal Tactical Vector Spurs
    const hwyNS = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 224), laneMat);
    hwyNS.rotation.x = -Math.PI / 2;
    hwyNS.position.set(0, 0.03, 0);
    const hwyEW = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 224), laneMat);
    hwyEW.rotation.x = -Math.PI / 2;
    hwyEW.rotation.z = Math.PI / 2;
    hwyEW.position.set(0, 0.04, 0);
    g7.add(hwyNS, hwyEW);

    const spurMat = new THREE.MeshStandardMaterial({
      map: prepTex(createSimLaneTexture('#13171a', '#7c6d4c', '#5e2222', 14)),
      roughness: 0.78,
      metalness: 0.14,
    });
    [
      [-46, -46, 6.4, 96, 0.78],
      [46, -46, 6.4, 96, -0.78],
      [-46, 46, 6.4, 96, -0.78],
      [46, 46, 6.4, 96, 0.78],
    ].forEach(([sx, sz, sw, sl, rot]) => {
      const spur = new THREE.Mesh(new THREE.PlaneGeometry(sw, sl), spurMat);
      spur.rotation.x = -Math.PI / 2;
      spur.rotation.z = rot;
      spur.position.set(sx, 0.024, sz);
      g7.add(spur);
    });

    // 1) NORTH RELAY CITADEL (NW) — Frontier Radar Fortress + Giant Tilted Parabolic Dish + Twin Ramps
    addEnterableRoomShell(stage, relayCitadelSpec, concreteMat, darkConcreteMat, floorMat, 0xe62e2e, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.04 },
        { side: 'S', height: 1.04 },
        { side: 'W', gapCenter: -58.0, gapWidth: 4.2, height: 1.04 },
        { side: 'E', gapCenter: -58.0, gapWidth: 4.2, height: 1.04 },
      ],
    });
    // Giant Frontier Parabolic Radar Dish perched on NW roof quadrant (leaves broad firing deck open!)
    const dishPed = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.0, 2.8, 10), obsidianTrimMat);
    dishPed.position.set(-59.5, 6.0, -61.5);
    const dishBowl = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
      rustGirderMat
    );
    dishBowl.position.set(-59.5, 8.2, -61.5);
    dishBowl.rotation.x = 0.78;
    dishBowl.rotation.z = -0.35;
    const dishRim = new THREE.Mesh(new THREE.TorusGeometry(3.32, 0.14, 8, 20), new THREE.MeshBasicMaterial({ color: theme.accentHex }));
    dishRim.position.set(-59.2, 8.5, -60.6);
    dishRim.rotation.x = Math.PI / 2 + 0.78;
    dishRim.rotation.y = -0.35;
    const dishFeed = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.2, 8), gunmetalMat);
    dishFeed.position.set(-58.8, 9.2, -59.9);
    dishFeed.rotation.x = 0.78;
    g7.add(dishPed, dishBowl, dishRim, dishFeed);
    obstacles.push({ minX: -62.2, maxX: -56.8, minZ: -64.2, maxZ: -58.8, minY: 4.64, maxY: 10.6, mapStage: 7 });
    registerFlickerLight(7, -58.8, 10.8, -59.9, 0x99161b, 26, 1.7, 'red', 3.4, { isBeacon: true });
    addWalkableRamp(stage, -74.0, -63.6, -59.8, -56.2, 0, 4.64, 'E', concreteMat, 0xe62e2e, theme.accentHex, 'Relay Citadel West Ramp');
    addWalkableRamp(stage, -44.4, -34.0, -59.8, -56.2, 0, 4.64, 'W', concreteMat, 0xe62e2e, theme.accentHex, 'Relay Citadel East Ramp');

    // 2) EAST SUPPLY BASTION & FREIGHT DEPOT (NE) — Armored Terminal + 21m Freight Sky-Catwalk + Stacked Containers
    addEnterableRoomShell(stage, freightDepotSpec, corrugatedSteelMat, gratingDeckMat, floorMat, 0xe62e2e, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.02 },
        { side: 'E', height: 1.02 },
        { side: 'W', gapCenter: -56.0, gapWidth: 4.2, height: 1.02 },
        { side: 'S', gapCenter: 62.0, gapWidth: 4.6, height: 1.02 },
      ],
    });
    // Stacked Freight Containers flanking East side of depot
    addSimBlock(stage, 75.5, 1.35, -59.5, 3.2, 2.7, 7.6, rustGirderMat, true, theme.accentHex, 0.52);
    addSimBlock(stage, 75.5, 1.35, -50.8, 3.2, 2.7, 7.6, corrugatedSteelMat, true, 0xe62e2e, 0.52);
    addSimBlock(stage, 75.5, 4.05, -55.2, 3.2, 2.7, 7.6, arcticOrangeMat, true, theme.accentHex, 0.58);
    // West Ground Ramp + South 21m Walkable Freight Sky-Catwalk + South Overlook Ramp
    addWalkableRamp(stage, 43.2, 53.4, -57.8, -54.2, 0, 4.44, 'E', gratingDeckMat, 0xe62e2e, theme.accentHex, 'Freight Depot West Ramp');
    addWalkableDeck(stage, 62.0, 4.44, -38.4, 4.4, 21.2, 0.32, gratingDeckMat, theme.accentHex, {
      label: 'Freight Sky-Catwalk',
      railings: [
        { side: 'W', height: 0.98 },
        { side: 'E', height: 0.98 },
      ],
      pillars: [
        [60.2, -39.0],
        [63.8, -39.0],
        [60.2, -29.5],
        [63.8, -29.5],
      ],
      pillarMat: rustGirderMat,
    });
    addWalkableRamp(stage, 60.2, 63.8, -28.2, -18.4, 0, 4.44, 'N', gratingDeckMat, 0xe62e2e, theme.accentHex, 'Freight Catwalk South Ramp');

    // 3) WEST RAIL-GRID YARD & GANTRY CRANE (SW) — Locomotive Hall + Rail Siding + Overhead Steel Gantry Crane + Twin Ramps
    addEnterableRoomShell(stage, railYardSpec, refinerySteelMat, gratingDeckMat, floorMat, 0xe62e2e, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'S', height: 1.02 },
        { side: 'W', height: 1.02 },
        { side: 'N', gapCenter: -64.0, gapWidth: 4.2, height: 1.02 },
        { side: 'E', gapCenter: 52.0, gapWidth: 4.2, height: 1.02 },
      ],
    });
    // Parallel Steel Rail Tracks + 2 Armored Flatbed Cargo Railcars + Towering Amber Gantry Crane south of hall (z = 66)
    [-64, -64].forEach((_, idx) => {
      const rail = new THREE.Mesh(getBoxGeo(34, 0.14, 0.22), gunmetalMat);
      rail.position.set(-64, 0.08, idx === 0 ? 64.6 : 67.4);
      g7.add(rail);
    });
    addSimBlock(stage, -71.5, 1.35, 66.0, 10.5, 2.5, 3.2, rustGirderMat, true, theme.accentHex, 0.52);
    addSimBlock(stage, -56.5, 1.55, 66.0, 10.5, 2.9, 3.2, refinerySteelMat, true, 0xe62e2e, 0.52);
    // Overhead Steel Gantry Crane Arch framing the railcars
    addSimBlock(stage, -74.5, 5.2, 62.6, 1.1, 10.4, 1.1, arcticOrangeMat, true, theme.accentHex, 0.58);
    addSimBlock(stage, -74.5, 5.2, 69.4, 1.1, 10.4, 1.1, arcticOrangeMat, true, theme.accentHex, 0.58);
    addSimBlock(stage, -53.5, 5.2, 62.6, 1.1, 10.4, 1.1, arcticOrangeMat, true, theme.accentHex, 0.58);
    addSimBlock(stage, -53.5, 5.2, 69.4, 1.1, 10.4, 1.1, arcticOrangeMat, true, theme.accentHex, 0.58);
    addSimBlock(stage, -64.0, 10.5, 66.0, 23.0, 1.1, 7.6, rustGirderMat, false, theme.accentHex, 0.72, false);
    addWalkableRamp(stage, -65.8, -62.2, 35.2, 45.4, 0, 4.44, 'S', gratingDeckMat, 0xe62e2e, theme.accentHex, 'Rail Yard North Ramp');
    addWalkableRamp(stage, -54.4, -44.6, 50.2, 53.8, 0, 4.44, 'W', gratingDeckMat, 0xe62e2e, theme.accentHex, 'Rail Yard East Ramp');

    // 4) SOUTH COMMAND RIDGE (SE) — 2-Tier Sovereign Watch Fortress (Ground -> Tier 1 at 4.64 -> Tier 2 Sniper Deck at 7.04!)
    addEnterableRoomShell(stage, commandRidgeSpec, concreteMat, darkConcreteMat, floorMat, 0xe62e2e, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'S', height: 1.04 },
        { side: 'E', height: 1.04 },
        { side: 'N', gapCenter: 54.0, gapWidth: 4.2, height: 1.04 },
        { side: 'W', gapCenter: 54.0, gapWidth: 4.2, height: 1.04 },
      ],
    });
    // Tier-2 Elevated Sovereign Command Deck at y = 7.04 + Upper Ramp
    addSimBlock(stage, 61.0, 5.8, 61.0, 9.8, 2.3, 8.2, darkConcreteMat, true, theme.accentHex, 0.55);
    addWalkableDeck(stage, 61.0, 7.04, 61.0, 10.2, 8.6, 0.28, roofMat, 0xe62e2e, {
      label: 'Command Ridge Summit',
      railings: [
        { side: 'N', height: 0.98 },
        { side: 'S', height: 0.98 },
        { side: 'E', height: 0.98 },
        { side: 'W', gapCenter: 60.6, gapWidth: 3.6, height: 0.98 },
      ],
      railMat: darkConcreteMat,
    });
    // Rooftop Comms Spire on SE corner of Tier-2 Summit
    addSimBlock(stage, 64.4, 9.6, 63.8, 0.7, 5.2, 0.7, obsidianTrimMat, true, theme.accentHex, 0.85);
    registerFlickerLight(7, 64.4, 12.6, 63.8, 0xe62e2e, 24, 1.5, 'red', 3.2, { isBeacon: true });
    addWalkableRamp(stage, 52.2, 55.8, 40.4, 50.4, 0, 4.64, 'S', concreteMat, 0xe62e2e, theme.accentHex, 'Command Ridge North Ramp');
    addWalkableRamp(stage, 39.2, 49.4, 52.2, 55.8, 0, 4.64, 'E', concreteMat, 0xe62e2e, theme.accentHex, 'Command Ridge West Ramp');
    addWalkableRamp(stage, 50.8, 56.4, 59.0, 62.2, 4.64, 7.04, 'E', gratingDeckMat, theme.accentHex, 0xfdeaea, 'Command Ridge Tier-2 Ramp');

    // 5) CENTRAL OUTPOST HUB (Inner NW) + 6) EAST OVERPASS TOWER (Inner NE) + 7) EASTERN WATCH VAULT (Inner SE)
    // Interconnected via a GRAND L-SHAPED ELEVATED HIGHWAY OVERPASS & SKYWALK NETWORK spanning both main highways!
    addEnterableRoomShell(stage, outpostHubSpec, concreteMat, gratingDeckMat, floorMat, 0xe62e2e, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'W', height: 1.02 },
        { side: 'S', height: 1.02 },
        { side: 'N', gapCenter: -30.0, gapWidth: 4.2, height: 1.02 },
        { side: 'E', gapCenter: -14.0, gapWidth: 4.8, height: 1.02 },
      ],
    });
    addWalkableRamp(stage, -31.8, -28.2, -29.6, -19.6, 0, 4.44, 'S', gratingDeckMat, 0xe62e2e, theme.accentHex, 'Outpost Hub North Ramp');

    addEnterableRoomShell(stage, overpassTowerSpec, concreteMat, gratingDeckMat, floorMat, 0xe62e2e, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'E', height: 1.02 },
        { side: 'W', gapCenter: -14.0, gapWidth: 4.8, height: 1.02 },
        { side: 'S', gapCenter: 34.0, gapWidth: 4.8, height: 1.02 },
        { side: 'N', gapCenter: 34.0, gapWidth: 4.2, height: 1.02 },
      ],
    });
    // Cantilevered Air-Traffic Radar Mast on NE roof corner of Overpass Tower
    addSimBlock(stage, 39.2, 7.2, -18.2, 0.75, 5.4, 0.75, obsidianTrimMat, true, theme.accentHex, 0.8);
    addWalkableRamp(stage, 32.2, 35.8, -29.6, -19.6, 0, 4.44, 'S', gratingDeckMat, 0xe62e2e, theme.accentHex, 'Overpass Tower North Ramp');

    // Grand 49m North Highway Overpass Skybridge linking Outpost Hub (-28,-14) <-> East Overpass Tower (34,-14) right over the N-S Highway!
    addWalkableDeck(stage, 3.0, 4.44, -14.0, 49.0, 4.4, 0.34, gratingDeckMat, 0xe62e2e, {
      label: 'North Highway Overpass',
      railings: [
        { side: 'N', height: 0.98 },
        { side: 'S', height: 0.98 },
      ],
      pillars: [
        [-11.0, -14.0],
        [17.0, -14.0],
      ],
      pillarMat: darkConcreteMat,
    });

    // Eastern Watch Vault (Inner SE) — Armored Bunker with Illuminated Rooftop Helipad + East & South Ramps
    addEnterableRoomShell(stage, watchVaultSpec, concreteMat, darkConcreteMat, floorMat, 0xe62e2e, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'W', height: 1.02 },
        { side: 'N', gapCenter: 34.0, gapWidth: 4.8, height: 1.02 },
        { side: 'E', gapCenter: 22.0, gapWidth: 4.2, height: 1.02 },
        { side: 'S', gapCenter: 34.0, gapWidth: 4.2, height: 1.02 },
      ],
    });
    // Helipad Ring & Tactical 'H' Marking on Watch Vault Roof (y = 4.48)
    const heliRing7 = new THREE.Mesh(new THREE.RingGeometry(4.4, 4.75, 28), new THREE.MeshBasicMaterial({ color: theme.accentHex, side: THREE.DoubleSide }));
    heliRing7.rotation.x = -Math.PI / 2;
    heliRing7.position.set(34.0, 4.48, 22.0);
    const hMat7 = new THREE.MeshBasicMaterial({ color: 0xfdeaea });
    const hL = new THREE.Mesh(getBoxGeo(0.45, 0.05, 3.8), hMat7);
    hL.position.set(32.5, 4.47, 22.0);
    const hR = new THREE.Mesh(getBoxGeo(0.45, 0.05, 3.8), hMat7);
    hR.position.set(35.5, 4.47, 22.0);
    const hMid = new THREE.Mesh(getBoxGeo(3.2, 0.05, 0.45), hMat7);
    hMid.position.set(34.0, 4.47, 22.0);
    g7.add(heliRing7, hL, hR, hMid);
    addWalkableRamp(stage, 41.1, 50.8, 20.2, 23.8, 0, 4.44, 'W', gratingDeckMat, 0xe62e2e, theme.accentHex, 'Watch Vault East Ramp');
    addWalkableRamp(stage, 32.2, 35.8, 28.1, 37.8, 0, 4.44, 'N', gratingDeckMat, 0xe62e2e, theme.accentHex, 'Watch Vault South Ramp');

    // East Highway Skywalk linking East Overpass Tower (34,-14) <-> Eastern Watch Vault (34,22) straight over the E-W Highway!
    addWalkableDeck(stage, 34.0, 4.44, 4.0, 4.4, 24.4, 0.34, gratingDeckMat, theme.accentHex, {
      label: 'East Highway Skywalk',
      railings: [
        { side: 'W', height: 0.98 },
        { side: 'E', height: 0.98 },
      ],
      pillars: [
        [34.0, -5.6],
        [34.0, 5.6],
      ],
      pillarMat: darkConcreteMat,
    });

    // 8) CANYON FUEL REFINERY (Inner SW) — Fuel Station Bunker + Twin Vertical Fuel Silos + Twin Ramps
    addEnterableRoomShell(stage, fuelRefinerySpec, refinerySteelMat, gratingDeckMat, floorMat, 0xe62e2e, theme.accentHex, theme.haloKey, theme.doorDefaultHex, {
      roofRailings: [
        { side: 'N', height: 1.02 },
        { side: 'W', height: 1.02 },
        { side: 'E', gapCenter: 34.0, gapWidth: 4.2, height: 1.02 },
        { side: 'S', gapCenter: -32.0, gapWidth: 4.2, height: 1.02 },
      ],
    });
    // Twin Amber-Banded Cylindrical Fuel Storage Silos flanking West wall of Fuel Refinery
    [30.5, 37.5].forEach((sz) => {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 7.6, 14), refinerySteelMat);
      silo.position.set(-43.2, 3.8, sz);
      silo.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.36, 2.36, 0.55, 14), arcticOrangeMat);
      band.position.set(-43.2, 5.8, sz);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 0.65, 14), darkConcreteMat);
      cap.position.set(-43.2, 7.9, sz);
      g7.add(silo, band, cap);
      obstacles.push({ minX: -45.6, maxX: -40.8, minZ: sz - 2.4, maxZ: sz + 2.4, minY: 0, maxY: 8.2, mapStage: 7 });
    });
    addWalkableRamp(stage, -24.4, -14.6, 32.2, 35.8, 0, 4.44, 'W', rustGirderMat, 0xe62e2e, theme.accentHex, 'Fuel Refinery East Ramp');
    addWalkableRamp(stage, -33.8, -30.2, 40.1, 49.8, 0, 4.44, 'N', rustGirderMat, 0xe62e2e, theme.accentHex, 'Fuel Refinery South Ramp');

    // NORTH & SOUTH CANYON HIGHWAY OVERLOOK BRIDGES — Walkable Elevated Checkpoints straddling both ends of the N-S Highway!
    [-74, 74].forEach((oz, idx) => {
      const label = idx === 0 ? 'North Highway Overlook' : 'South Highway Overlook';
      addWalkableDeck(stage, 0, 4.24, oz, 18.0, 6.2, 0.34, darkConcreteMat, theme.accentHex, {
        label,
        railings: [
          { side: 'N', height: 0.98 },
          { side: 'S', height: 0.98 },
        ],
        pillars: [
          [-6.4, oz - 2.0],
          [-6.4, oz + 2.0],
          [6.4, oz - 2.0],
          [6.4, oz + 2.0],
        ],
        pillarMat: concreteMat,
      });
      addWalkableRamp(stage, -18.2, -8.6, oz - 1.8, oz + 1.8, 0, 4.24, 'E', gratingDeckMat, 0xe62e2e, theme.accentHex, `${label} West Ramp`);
      addWalkableRamp(stage, 8.6, 18.2, oz - 1.8, oz + 1.8, 0, 4.24, 'W', gratingDeckMat, 0xe62e2e, theme.accentHex, `${label} East Ramp`);
    });

    // Central Derelict Radio Relay Tower at (0, -4) — zero floating crystals!
    addSimBlock(7, 0, 0.6, -4, 6.2, 1.2, 6.2, obsidianTrimMat, true);
    addSimBlock(7, 0, 8.2, -4, 2.6, 14.2, 2.6, gunmetalMat, true);
    const topGallery = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.32, 12), rustGirderMat);
    topGallery.position.set(0, 14.8, -4);
    const radioSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.32, 3.4, 8), gunmetalMat);
    radioSpire.position.set(0, 16.5, -4);
    const topBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.44, 10), crimsonEmissiveMat);
    topBeacon.position.set(0, 18.2, -4);
    g7.add(topGallery, radioSpire, topBeacon);
    registerFlickerLight(7, 0, 18.0, -4, 0xb8342a, 42, 2.4, 'red', 4.6, { isBeacon: true });
    trapExclBoxes.push({ stage: 7, minX: -5, maxX: 5, minZ: -9, maxZ: 1 });

    // 4 Kinetic Wireframe Vector Wind-Turbines (`frontierWindmills` rotated by engine.ts)
    [
      [-42, -78, 0.3],
      [62, 16, -0.8],
      [46, -42, 1.1],
      [-64, 18, -1.6],
    ].forEach(([wx, wz, yaw]) => {
      addSimBlock(7, wx, 6.2, wz, 1.2, 12.4, 1.2, obsidianTrimMat, true, 0xe62e2e, 0.9);
      const hub = new THREE.Group();
      hub.position.set(wx, 12.2, wz);
      hub.rotation.y = yaw;
      const rotor = new THREE.Group();
      rotor.position.set(0, 0, 0.75);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(getBoxGeo(0.42, 5.2, 0.12), gunmetalMat);
        const bEdge = new THREE.LineSegments(getBoxEdges(0.42, 5.2, 0.12), getEdgeLineMat(theme.accentHex, 0.92));
        blade.add(bEdge);
        const arm = new THREE.Group();
        arm.rotation.z = (b / 3) * Math.PI * 2;
        blade.position.y = 2.6;
        arm.add(blade);
        rotor.add(arm);
      }
      hub.add(rotor);
      g7.add(hub);
      frontierWindmills.push(rotor);
      trapExclCircles.push({ stage: 7, x: wx, z: wz, r: 3.6 });
    });

    // Overhead Macro-Grid Highway Gantry Arches (darkened iron & crimson)
    addSimGantryArch(7, 0, -34, 11.4, 6.8, true, 0x99161b, 0x4b1216);
    addSimGantryArch(7, 0, 34, 11.4, 6.8, true, 0x99161b, 0x4b1216);
    addSimGantryArch(7, -54, 0, 11.4, 6.8, false, 0x99161b, 0x4b1216);
    addSimGantryArch(7, 54, 0, 11.4, 6.8, false, 0x99161b, 0x4b1216);

    // Armored Highway Convoy Containers, Tactical Ballistic Cover & Outer Canyon Ridge Monoliths
    [
      [-14, 14, 5.2, 1.2],
      [14, 14, 5.2, 1.2],
      [-14, -26, 5.2, 1.2],
      [14, -26, 5.2, 1.2],
      [-52, -26, 6.8, 2.8],
      [76, -12, 2.8, 6.8],
      [-76, -14, 2.8, 6.8],
      [-14, 54, 6.8, 2.8],
      [16, 54, 6.8, 2.8],
      [-86, -16, 4.2, 8.0],
      [88, 14, 4.2, 8.0],
      [-20, -90, 8.0, 4.2],
      [20, 90, 8.0, 4.2],
      [-92, -88, 6.5, 6.5],
      [92, -88, 6.5, 6.5],
      [-92, 88, 6.5, 6.5],
      [92, 88, 6.5, 6.5],
    ].forEach(([rx, rz, rw, rd], idx) => {
      if (idx < 4) {
        addSimCoverWall(7, rx, rz, rw, rd, 0xe62e2e, theme.accentHex);
      } else if (idx < 9) {
        // Armored frontier supply containers along highways & spurs
        addSimBlock(7, rx, 1.35, rz, rw, 2.7, rd, idx % 2 === 0 ? rustGirderMat : corrugatedSteelMat, true, theme.accentHex, 0.52);
      } else {
        const rh = 4.8 + (idx % 3) * 2.2;
        addSimBlock(7, rx, rh / 2, rz, rw, rh, rd, obsidianTrimMat, true, idx % 2 === 0 ? 0xe62e2e : theme.accentHex, 0.85);
      }
    });
  }

  // =========================================================================
  // AMBIENT SIMULATION DATA PARTICLES (spores)
  // =========================================================================
  const sporeCount = 260;
  const sporePositions = new Float32Array(sporeCount * 3);
  for (let i = 0; i < sporeCount; i++) {
    sporePositions[i * 3] = (Math.random() - 0.5) * 116;
    sporePositions[i * 3 + 1] = 0.6 + Math.random() * 11.5;
    sporePositions[i * 3 + 2] = (Math.random() - 0.5) * 116;
  }
  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePositions, 3));
  const spores = new THREE.Points(
    sporeGeo,
    new THREE.PointsMaterial({ color: 0xe62e2e, size: 0.16, transparent: true, opacity: 0.68 })
  );
  scene.add(spores);

  // =========================================================================
  // INTERACTABLES: BARRELS, JUMP PADS, ZIP-LINES, MYSTERY CORE & TRAPS
  // =========================================================================
  const distPointToBoxSq = (px: number, pz: number, minX: number, maxX: number, minZ: number, maxZ: number): number => {
    const qx = px < minX ? minX : px > maxX ? maxX : px;
    const qz = pz < minZ ? minZ : pz > maxZ ? maxZ : pz;
    const dx = px - qx;
    const dz = pz - qz;
    return dx * dx + dz * dz;
  };

  const nudgeClearOfObstacles = (stage: MapStage, rawX: number, rawZ: number, clearR: number): [number, number] => {
    const bound = stage === 7 ? 104 : 46;
    const clearSq = clearR * clearR;
    const isClear = (cx: number, cz: number): boolean => {
      if (Math.abs(cx) > bound || Math.abs(cz) > bound) return false;
      if (Math.hypot(cx, cz - 12) < 4.5) return false; // protect player spawn
      for (let i = 0; i < houseZones.length; i++) {
        const hz = houseZones[i];
        if (hz.mapStage !== stage) continue;
        if (distPointToBoxSq(cx, cz, hz.minX, hz.maxX, hz.minZ, hz.maxZ) < (clearR + 1.4) * (clearR + 1.4)) return false;
      }
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        if (ob.mapStage !== stage || ob.isDoor || ob.minY > 3.2 || ob.maxY < 0.05) continue;
        if (distPointToBoxSq(cx, cz, ob.minX, ob.maxX, ob.minZ, ob.maxZ) < clearSq) return false;
      }
      return true;
    };
    if (isClear(rawX, rawZ)) return [rawX, rawZ];
    for (let r = 1; r <= 18; r++) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const cx = +(rawX + Math.cos(ang) * r * 1.4).toFixed(2);
        const cz = +(rawZ + Math.sin(ang) * r * 1.4).toFixed(2);
        if (isClear(cx, cz)) return [cx, cz];
      }
    }
    return [rawX, rawZ];
  };

  // Shared crimson-obsidian interactable geometries & materials
  const barrelBodyGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.24, 10);
  const barrelBandGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.22, 10);
  const barrelCapGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.09, 8);
  const barrelBodyMat = new THREE.MeshStandardMaterial({ color: 0x261414, roughness: 0.62, metalness: 0.56 });
  const barrelBandMat = new THREE.MeshStandardMaterial({
    color: 0x7d1c1c,
    emissive: 0x3b0b0b,
    emissiveIntensity: 0.35,
    roughness: 0.58,
  });

  const jumpPadBaseGeo = new THREE.CylinderGeometry(1.55, 1.85, 0.22, 8);
  const jumpPadCoreGeo = new THREE.CylinderGeometry(1.06, 1.06, 0.26, 8);
  const jumpPadRingGeo = new THREE.TorusGeometry(1.22, 0.08, 8, 22);
  const jumpPadChevronGeo = new THREE.ConeGeometry(0.48, 0.85, 4);
  const jumpPadCoreMat = new THREE.MeshStandardMaterial({
    color: 0x354242,
    emissive: 0x453b28,
    emissiveIntensity: 0.45,
    roughness: 0.55,
    metalness: 0.6,
  });
  const jumpPadRingMat = new THREE.MeshStandardMaterial({
    color: 0x9ca49c,
    emissive: 0x3b382c,
    emissiveIntensity: 0.35,
    roughness: 0.62,
    transparent: true,
    opacity: 0.78,
  });
  const jumpPadChevronMat = new THREE.MeshStandardMaterial({
    color: 0xdfd9c3,
    emissive: 0x6b644e,
    emissiveIntensity: 0.42,
    roughness: 0.55,
    transparent: true,
    opacity: 0.76,
  });

  const zipTowerGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.0, 8);
  const zipBeaconGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.26, 8);
  const zipCableMat = new THREE.MeshStandardMaterial({ color: 0x3b4246, roughness: 0.78, metalness: 0.65 });
  const zipAccentMat = new THREE.MeshStandardMaterial({ color: 0x5c625e, roughness: 0.78, metalness: 0.42 });
  const zipBeaconMat = new THREE.MeshBasicMaterial({ color: 0xd8d1ba });
  const zipPulleyMat = new THREE.MeshStandardMaterial({
    color: 0x4f473d,
    emissive: 0x1e160f,
    emissiveIntensity: 0.2,
    roughness: 0.72,
    metalness: 0.72,
  });

  const addExplosiveBarrel = (stage: MapStage, id: string, rawX: number, rawZ: number) => {
    const [x, z] = nudgeClearOfObstacles(stage, rawX, rawZ, 1.6);
    const mesh = new THREE.Group();
    mesh.position.set(x, 0, z);
    const body = new THREE.Mesh(barrelBodyGeo, barrelBodyMat);
    body.position.y = 0.62;
    const band = new THREE.Mesh(barrelBandGeo, barrelBandMat);
    band.position.y = 0.68;
    const cap = new THREE.Mesh(barrelCapGeo, gunmetalMat);
    cap.position.set(0.14, 1.26, 0);
    mesh.add(body, band, cap);
    mapGroups[stage].add(mesh);

    barrels.push({
      id,
      mapStage: stage,
      x,
      z,
      intact: true,
      respawnTimer: 0,
      chainDelay: 0,
      mesh,
    });
  };

  const addJumpPad = (
    stage: MapStage,
    id: string,
    rawX: number,
    rawZ: number,
    boostVx: number,
    boostVy: number,
    boostVz: number
  ) => {
    const [x, z] = nudgeClearOfObstacles(stage, rawX, rawZ, 2.2);
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const base = new THREE.Mesh(jumpPadBaseGeo, obsidianTrimMat);
    base.position.y = 0.11;
    const core = new THREE.Mesh(jumpPadCoreGeo, jumpPadCoreMat);
    core.position.y = 0.14;
    const pulseRing = new THREE.Mesh(jumpPadRingGeo, jumpPadRingMat);
    pulseRing.rotation.x = Math.PI / 2;
    pulseRing.position.y = 0.34;

    const chevronMesh = new THREE.Mesh(jumpPadChevronGeo, jumpPadChevronMat);
    chevronMesh.position.y = 0.95;
    const hLen = Math.hypot(boostVx, boostVz);
    if (hLen > 0.5) {
      chevronMesh.rotation.order = 'YXZ';
      chevronMesh.rotation.y = Math.atan2(boostVx, boostVz);
      chevronMesh.rotation.x = 0.45;
    }

    const halo = createBloomHalo(BLOOM_TEXTURES.amber, 2.6, 0.24);
    halo.position.y = 0.45;
    group.add(base, core, pulseRing, chevronMesh, halo);
    mapGroups[stage].add(group);

    jumpPads.push({
      id,
      mapStage: stage,
      x,
      z,
      boostVx,
      boostVy,
      boostVz,
      group,
      pulseRing,
      chevronMesh,
    });
  };

  const addZipLine = (
    stage: MapStage,
    id: string,
    label: string,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    cableY: number,
    speed: number
  ) => {
    const [ax, az] = nudgeClearOfObstacles(stage, x1, z1, 2.2);
    const [bx, bz] = nudgeClearOfObstacles(stage, x2, z2, 2.2);
    const start = new THREE.Vector3(ax, 0, az);
    const end = new THREE.Vector3(bx, 0, bz);
    const group = new THREE.Group();

    const buildTower = (tx: number, tz: number) => {
      const pole = new THREE.Mesh(zipTowerGeo, gunmetalMat);
      pole.scale.set(1, cableY + 0.8, 1);
      pole.position.set(tx, (cableY + 0.8) * 0.5, tz);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.32, 0.22, 8), obsidianTrimMat);
      pad.position.set(tx, 0.11, tz);
      const padRing = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.07, 6, 16), zipAccentMat);
      padRing.rotation.x = Math.PI / 2;
      padRing.position.set(tx, 0.24, tz);
      const beacon = new THREE.Mesh(zipBeaconGeo, zipBeaconMat);
      beacon.position.set(tx, cableY + 1.15, tz);
      const halo = createBloomHalo(BLOOM_TEXTURES.amber, 2.0, 0.24);
      halo.position.set(tx, cableY + 1.15, tz);
      group.add(pole, pad, padRing, beacon, halo);
      obstacles.push({ minX: tx - 0.42, maxX: tx + 0.42, minZ: tz - 0.42, maxZ: tz + 0.42, minY: 0, maxY: cableY, mapStage: stage });
    };

    buildTower(ax, az);
    buildTower(bx, bz);

    const pA = new THREE.Vector3(ax, cableY, az);
    const pB = new THREE.Vector3(bx, cableY, bz);
    const dist = pA.distanceTo(pB);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, dist, 6), zipCableMat);
    cable.position.copy(pA).add(pB).multiplyScalar(0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pB.clone().sub(pA).normalize());
    group.add(cable);

    const pulleyMesh = new THREE.Mesh(getBoxGeo(0.44, 0.34, 0.62), zipPulleyMat);
    pulleyMesh.position.copy(pA);
    group.add(pulleyMesh);

    mapGroups[stage].add(group);
    zipLines.push({
      id,
      label,
      mapStage: stage,
      start,
      end,
      cableY,
      speed,
      group,
      pulleyMesh,
    });
  };

  // Cursed Blood-Iron Mystery Supply Crate + Eerie Crimson Mist Sky Beam (zero yellow!)
  const mysteryBox = new THREE.Group();
  const mCrate = new THREE.Mesh(getBoxGeo(2.2, 0.98, 1.12), simCrateMat);
  mCrate.position.y = 0.49;
  mCrate.castShadow = true;
  const mWire = new THREE.LineSegments(getBoxEdges(2.28, 1.04, 1.2), getEdgeLineMat(0x99161b, 0.88));
  mWire.position.y = 0.5;
  const mTrim = new THREE.Mesh(
    getBoxGeo(2.28, 0.14, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x241013, roughness: 0.5, metalness: 0.65 })
  );
  mTrim.position.y = 0.98;
  const mGlowLid = new THREE.Mesh(getBoxGeo(1.7, 0.06, 0.6), new THREE.MeshBasicMaterial({ color: 0xb91c1c }));
  mGlowLid.position.y = 1.04;
  const mHalo = createBloomHalo(BLOOM_TEXTURES.red, 3.8, 0.66);
  mHalo.position.y = 1.4;
  const mysteryBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.58, 46, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x991b1b,
      transparent: true,
      opacity: 0.19,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  mysteryBeam.position.y = 23.5;
  mysteryBox.add(mCrate, mWire, mTrim, mGlowLid, mHalo, mysteryBeam);
  scene.add(mysteryBox);

  const mysteryPos: Record<MapStage, THREE.Vector3> = {
    1: new THREE.Vector3(SECTOR_SIM_THEMES[1].mysteryBox[0], 0, SECTOR_SIM_THEMES[1].mysteryBox[1]),
    2: new THREE.Vector3(SECTOR_SIM_THEMES[2].mysteryBox[0], 0, SECTOR_SIM_THEMES[2].mysteryBox[1]),
    3: new THREE.Vector3(SECTOR_SIM_THEMES[3].mysteryBox[0], 0, SECTOR_SIM_THEMES[3].mysteryBox[1]),
    4: new THREE.Vector3(SECTOR_SIM_THEMES[4].mysteryBox[0], 0, SECTOR_SIM_THEMES[4].mysteryBox[1]),
    5: new THREE.Vector3(SECTOR_SIM_THEMES[5].mysteryBox[0], 0, SECTOR_SIM_THEMES[5].mysteryBox[1]),
    6: new THREE.Vector3(SECTOR_SIM_THEMES[6].mysteryBox[0], 0, SECTOR_SIM_THEMES[6].mysteryBox[1]),
    7: new THREE.Vector3(SECTOR_SIM_THEMES[7].mysteryBox[0], 0, SECTOR_SIM_THEMES[7].mysteryBox[1]),
  };

  // Populate barrels, jump pads & zip-lines from SECTOR_SIM_THEMES first
  ([1, 2, 3, 4, 5, 6, 7] as const).forEach((stage) => {
    const theme = SECTOR_SIM_THEMES[stage];
    theme.barrels.forEach(([bx, bz], idx) => {
      addExplosiveBarrel(stage, `s${stage}_barrel_${idx}`, bx, bz);
    });
    theme.jumpPads.forEach((jp) => {
      addJumpPad(stage, jp.id, jp.x, jp.z, jp.vx, jp.vy, jp.vz);
    });
    theme.zipLines.forEach((zl) => {
      addZipLine(stage, zl.id, zl.label, zl.sx, zl.sz, zl.ex, zl.ez, zl.y, zl.speed);
    });
  });

  // Place Hazard Traps AFTER all props/barrels/pads so every trap sits cleanly in an open clearing
  const addWorldTrap = (
    stage: MapStage,
    id: string,
    name: string,
    kind: WorldTrapKind,
    rawX: number,
    rawZ: number
  ) => {
    const objClear = 6.2;
    const objClearSq = objClear * objClear;
    const houseClearSq = 6.9 * 6.9;

    const isTrapSpotEmpty = (cx: number, cz: number): boolean => {
      const bound = stage === 7 ? 104 : 46;
      if (Math.abs(cx) > bound || Math.abs(cz) > bound) return false;
      if (Math.hypot(cx, cz) < 8.0) return false;
      if (Math.hypot(cx, cz - 12) < 7.5) return false;
      const mPos = mysteryPos[stage];
      if (mPos && Math.hypot(cx - mPos.x, cz - mPos.z) < 7.6) return false;

      for (let i = 0; i < houseZones.length; i++) {
        const hz = houseZones[i];
        if (hz.mapStage !== stage) continue;
        if (distPointToBoxSq(cx, cz, hz.minX, hz.maxX, hz.minZ, hz.maxZ) < houseClearSq) return false;
      }
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        if (d.mapStage === stage && Math.hypot(cx - d.cx, cz - d.cz) < 7.5) return false;
      }
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        if (ob.mapStage !== stage || ob.isDoor || ob.minY > 3.5 || ob.maxY < 0.05) continue;
        if (distPointToBoxSq(cx, cz, ob.minX, ob.maxX, ob.minZ, ob.maxZ) < objClearSq) return false;
      }
      for (let i = 0; i < trapExclCircles.length; i++) {
        const c = trapExclCircles[i];
        if (c.stage === stage) {
          const need = objClear + c.r;
          if ((cx - c.x) * (cx - c.x) + (cz - c.z) * (cz - c.z) < need * need) return false;
        }
      }
      for (let i = 0; i < trapExclBoxes.length; i++) {
        const b = trapExclBoxes[i];
        if (b.stage === stage && distPointToBoxSq(cx, cz, b.minX, b.maxX, b.minZ, b.maxZ) < objClearSq) return false;
      }
      for (let i = 0; i < barrels.length; i++) {
        const b = barrels[i];
        if (b.mapStage === stage && Math.hypot(cx - b.x, cz - b.z) < 6.8) return false;
      }
      for (let i = 0; i < jumpPads.length; i++) {
        const jp = jumpPads[i];
        if (jp.mapStage === stage && Math.hypot(cx - jp.x, cz - jp.z) < 7.8) return false;
      }
      const minTrapGap = stage === 7 ? 28 : 16;
      for (let i = 0; i < traps.length; i++) {
        const tr = traps[i];
        if (tr.mapStage === stage && Math.hypot(cx - tr.x, cz - tr.z) < minTrapGap) return false;
      }
      return true;
    };

    let x = rawX;
    let z = rawZ;
    if (!isTrapSpotEmpty(x, z)) {
      let bestX = rawX;
      let bestZ = rawZ;
      let bestDistSq = Infinity;
      for (let r = 1; r <= 28; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const cx = +(rawX + dx * 1.6).toFixed(2);
            const cz = +(rawZ + dz * 1.6).toFixed(2);
            if (!isTrapSpotEmpty(cx, cz)) continue;
            const dSq = (cx - rawX) * (cx - rawX) + (cz - rawZ) * (cz - rawZ);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestX = cx;
              bestZ = cz;
            }
          }
        }
        if (bestDistSq < Infinity) break;
      }
      if (bestDistSq < Infinity) {
        x = bestX;
        z = bestZ;
      } else {
        [x, z] = nudgeClearOfObstacles(stage, rawX, rawZ, 4.0);
      }
    }

    // Gritty Survival-Horror Industrial Quarantine Traps (dark iron + arterial crimson perimeter rings!)
    const accentHex = kind === 'tesla' ? 0x991b1b : kind === 'cryo' ? 0x4b6a7a : 0x8f141a;
    const bloomTex = BLOOM_TEXTURES.red;
    const rustedIronMat = kind === 'flame' ? rustGirderMat : kind === 'cryo' ? arcticSnowSlateMat : gunmetalMat;

    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Cracked Concrete Plinth + Bolted Cast-Iron Generator Base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.36, 0.22, 10), darkConcreteMat);
    base.position.y = 0.11;
    base.receiveShadow = true;

    const collar = new THREE.Mesh(getBoxGeo(1.18, 0.24, 1.18), obsidianTrimMat);
    collar.position.y = 0.34;
    collar.castShadow = true;

    // Sinister blood-stained danger perimeter ring on the floor
    const hazardRingMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const hazardRing = new THREE.Mesh(new THREE.RingGeometry(5.22, 5.5, 32), hazardRingMat);
    hazardRing.rotation.x = -Math.PI / 2;
    hazardRing.position.y = 0.04;

    // Heavy Mechanical Core Assembly tailored to each trap type
    const coreGroup = new THREE.Group();
    if (kind === 'tesla') {
      // High-Voltage Quarantine Transformer Box + Dual Ceramic Insulator Stacks + Copper Winding Coils
      const cabinet = new THREE.Mesh(getBoxGeo(0.92, 1.38, 0.84), rustedIronMat);
      cabinet.position.y = 1.12;
      cabinet.castShadow = true;
      const copperMat = new THREE.MeshStandardMaterial({ color: 0x6e432b, roughness: 0.58, metalness: 0.66 });
      const ceramicMat = new THREE.MeshStandardMaterial({ color: 0x8f8a7d, roughness: 0.52, metalness: 0.14 });
      for (const sx of [-0.26, 0.26]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.82, 8), ceramicMat);
        post.position.set(sx, 2.18, 0);
        coreGroup.add(post);
        for (let r = 0; r < 3; r++) {
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 10), ceramicMat);
          disc.position.set(sx, 1.94 + r * 0.22, 0);
          coreGroup.add(disc);
        }
      }
      const coilBand = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.24, 10), copperMat);
      coilBand.position.y = 1.48;
      coreGroup.add(cabinet, coilBand);
    } else if (kind === 'cryo') {
      // Pressurized Liquid-Nitrogen Coolant Tank + Frosted Steel Manifold & Shutoff Valve
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 1.85, 12), rustedIronMat);
      tank.position.y = 1.35;
      tank.castShadow = true;
      const strapMat = gunmetalMat;
      for (const sy of [0.85, 1.45, 1.95]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.04, 6, 14), strapMat);
        strap.rotation.x = Math.PI / 2;
        strap.position.y = sy;
        coreGroup.add(strap);
      }
      const valvePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 8), gunmetalMat);
      valvePipe.position.set(0.48, 1.65, 0);
      valvePipe.rotation.z = Math.PI / 2;
      const valveWheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.035, 6, 10),
        new THREE.MeshStandardMaterial({ color: 0x7d2323, roughness: 0.72, metalness: 0.35 })
      );
      valveWheel.rotation.y = Math.PI / 2;
      valveWheel.position.set(0.74, 1.65, 0);
      coreGroup.add(tank, valvePipe, valveWheel);
    } else {
      // Heavy Rusted Incinerator Fuel Drum Furnace + Iron Grate & Smokestack Flue
      const furnace = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.6, 1.62, 10), rustedIronMat);
      furnace.position.y = 1.24;
      furnace.castShadow = true;
      const grateMat = new THREE.MeshStandardMaterial({
        color: 0x2a1410,
        emissive: 0x6b200d,
        emissiveIntensity: 0.5,
        roughness: 0.8,
      });
      const emberWindow = new THREE.Mesh(getBoxGeo(0.42, 0.48, 1.12), grateMat);
      emberWindow.position.y = 1.15;
      const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.9, 8), obsidianTrimMat);
      flue.position.y = 2.38;
      coreGroup.add(furnace, emberWindow, flue);
    }

    // Grounded Industrial Bulkhead Cage Warning Lamp (replaces floating glowing crystal!)
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.18, 10), sconceBracketMat);
    lampBase.position.y = 2.66;
    const statusLedMat = new THREE.MeshBasicMaterial({ color: 0x6ba87c });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.26, 10), statusLedMat);
    beacon.position.y = 2.86;
    const lampCap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.07, 10), sconceBracketMat);
    lampCap.position.y = 3.01;

    const halo = createBloomHalo(bloomTex, 2.2, 0.34);
    halo.position.y = 2.86;

    // Active Atmospheric Hazard Field FX (ground mist/spark/ember ring + translucent containment veil, zero wireframes!)
    const fxGroup = new THREE.Group();
    fxGroup.visible = false;
    const ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(4.85, 0.11, 6, 20),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.85;

    const domeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(5.15, 5.15, 2.15, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    domeMesh.position.y = 1.08;
    fxGroup.add(ringMesh, domeMesh);

    group.add(base, collar, hazardRing, coreGroup, lampBase, beacon, lampCap, halo, fxGroup);
    mapGroups[stage].add(group);
    obstacles.push({ minX: x - 0.72, maxX: x + 0.72, minZ: z - 0.72, maxZ: z + 0.72, minY: 0, maxY: 2.8, mapStage: stage });

    traps.push({
      id,
      name,
      kind,
      accentHex,
      mapStage: stage,
      x,
      z,
      radius: 5.8,
      cost: 2000,
      activeTimer: 0,
      cooldownTimer: 0,
      tickAccum: 0,
      group,
      fxGroup,
      ringMesh,
      hazardRingMat,
      statusLedMat,
      halo,
    });
  };

  ([1, 2, 3, 4, 5, 6, 7] as const).forEach((stage) => {
    for (const t of SECTOR_SIM_THEMES[stage].traps) {
      addWorldTrap(stage, t.id, t.name, t.kind, t.x, t.z);
    }
  });

  const resetWorldInteractables = (onlyBarrels = false) => {
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      b.intact = true;
      b.respawnTimer = 0;
      b.chainDelay = 0;
      b.mesh.visible = true;
    }
    if (onlyBarrels) return;
    for (let i = 0; i < traps.length; i++) {
      const t = traps[i];
      t.activeTimer = 0;
      t.cooldownTimer = 0;
      t.tickAccum = 0;
      t.fxGroup.visible = false;
      t.statusLedMat.color.setHex(0x34d399);
    }
  };

  // =========================================================================
  // VECTOR MERIDIAN SKY DOME + SIMULATION DAY/DUSK/NIGHT PALETTES
  // =========================================================================
  const skyDomeMat = new THREE.MeshBasicMaterial({
    map: createMeridianSkyTexture(),
    side: THREE.BackSide,
    fog: true,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 14), skyDomeMat);
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  const skyCelestialGroup = new THREE.Group();
  const sunOrbMat = new THREE.MeshBasicMaterial({ color: 0x8f2428, fog: false });
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 14), sunOrbMat);
  const sunHalo = createBloomHalo(BLOOM_TEXTURES.red, 26, 0.36);
  sunHalo.material.fog = false;
  sunOrb.add(sunHalo);

  const moonOrbMat = new THREE.MeshBasicMaterial({ color: 0xb8c4c8, fog: false });
  const moonOrb = new THREE.Mesh(new THREE.SphereGeometry(3.8, 14, 14), moonOrbMat);
  const moonHalo = createBloomHalo(BLOOM_TEXTURES.chalk, 24, 0.34);
  moonHalo.material.fog = false;
  moonOrb.add(moonHalo);

  skyCelestialGroup.add(sunOrb, moonOrb);
  scene.add(skyCelestialGroup);

  interface MapDayNightPalette {
    dayBg: number;
    duskBg: number;
    nightBg: number;
    dayFog: number;
    duskFog: number;
    nightFog: number;
    dayDir: number;
    duskDir: number;
    nightDir: number;
    dayAmb: number;
    duskAmb: number;
    nightAmb: number;
    dayHemiSky: number;
    duskHemiSky: number;
    nightHemiSky: number;
    dayHemiGround: number;
    nightHemiGround: number;
    daySpore: number;
    nightSpore: number;
    sunColor: number;
    moonColor: number;
    skyTint: number;
  }

  // Pitch-dark survival-horror atmospheres across all 7 maps: oppressive blackness & creeping fog where the flashlight is essential
  const MAP_LIGHTING_PALETTES: Record<MapStage, MapDayNightPalette> = {
    1: {
      // Shibuya Fog: neon Tokyo night — indigo sky, pink/cyan city glow, readable streets
      dayBg: 0x0a1020,
      duskBg: 0x0d0a1e,
      nightBg: 0x05070f,
      dayFog: 0.03,
      duskFog: 0.033,
      nightFog: 0.037,
      dayDir: 0x9fd8ff,
      duskDir: 0xff9ec7,
      nightDir: 0x7fb4e8,
      dayAmb: 0x46598a,
      duskAmb: 0x5a4470,
      nightAmb: 0x33406e,
      dayHemiSky: 0x5f7fb8,
      duskHemiSky: 0x7a5a8f,
      nightHemiSky: 0x3d548c,
      dayHemiGround: 0x141126,
      nightHemiGround: 0x0a0d1e,
      daySpore: 0xa8c4e8,
      nightSpore: 0x8fb0d8,
      sunColor: 0xff5da2,
      moonColor: 0xcfe6ff,
      skyTint: 0x2a3a6e,
    },
    2: {
      dayBg: 0x030305,
      duskBg: 0x020203,
      nightBg: 0x010102,
      dayFog: 0.037,
      duskFog: 0.042,
      nightFog: 0.047,
      dayDir: 0x4a4e56,
      duskDir: 0x373a40,
      nightDir: 0x26282e,
      dayAmb: 0x24262b,
      duskAmb: 0x1a1c20,
      nightAmb: 0x121317,
      dayHemiSky: 0x30333a,
      duskHemiSky: 0x212329,
      nightHemiSky: 0x15161b,
      dayHemiGround: 0x040406,
      nightHemiGround: 0x020203,
      daySpore: 0x666a72,
      nightSpore: 0x4a4d54,
      sunColor: 0x6a1419,
      moonColor: 0x787e88,
      skyTint: 0x25282e,
    },
    3: {
      dayBg: 0x020506,
      duskBg: 0x010304,
      nightBg: 0x010202,
      dayFog: 0.037,
      duskFog: 0.042,
      nightFog: 0.046,
      dayDir: 0x445452,
      duskDir: 0x313e3d,
      nightDir: 0x222c2b,
      dayAmb: 0x202b2a,
      duskAmb: 0x171f1f,
      nightAmb: 0x101616,
      dayHemiSky: 0x2b3836,
      duskHemiSky: 0x1d2726,
      nightHemiSky: 0x121a19,
      dayHemiGround: 0x030607,
      nightHemiGround: 0x020304,
      daySpore: 0x627370,
      nightSpore: 0x465452,
      sunColor: 0x681419,
      moonColor: 0x748582,
      skyTint: 0x202b2a,
    },
    4: {
      dayBg: 0x050203,
      duskBg: 0x030102,
      nightBg: 0x020101,
      dayFog: 0.037,
      duskFog: 0.042,
      nightFog: 0.047,
      dayDir: 0x573b3e,
      duskDir: 0x422a2d,
      nightDir: 0x2e1c1f,
      dayAmb: 0x2a1c1e,
      duskAmb: 0x1f1416,
      nightAmb: 0x150d0f,
      dayHemiSky: 0x382427,
      duskHemiSky: 0x27181a,
      nightHemiSky: 0x1a0f11,
      dayHemiGround: 0x060304,
      nightHemiGround: 0x030102,
      daySpore: 0x735256,
      nightSpore: 0x54363a,
      sunColor: 0x731015,
      moonColor: 0x856d70,
      skyTint: 0x2e1c1f,
    },
    5: {
      dayBg: 0x020407,
      duskBg: 0x010305,
      nightBg: 0x010203,
      dayFog: 0.035,
      duskFog: 0.04,
      nightFog: 0.045,
      dayDir: 0x445460,
      duskDir: 0x323f49,
      nightDir: 0x222c34,
      dayAmb: 0x202a32,
      duskAmb: 0x171f25,
      nightAmb: 0x10161b,
      dayHemiSky: 0x2c3842,
      duskHemiSky: 0x1e272f,
      nightHemiSky: 0x131a20,
      dayHemiGround: 0x030508,
      nightHemiGround: 0x010305,
      daySpore: 0x657480,
      nightSpore: 0x485662,
      sunColor: 0x6a1419,
      moonColor: 0x798a96,
      skyTint: 0x212c34,
    },
    6: {
      dayBg: 0x040305,
      duskBg: 0x020204,
      nightBg: 0x010102,
      dayFog: 0.037,
      duskFog: 0.042,
      nightFog: 0.047,
      dayDir: 0x4c4952,
      duskDir: 0x38353d,
      nightDir: 0x26242a,
      dayAmb: 0x252328,
      duskAmb: 0x1b1a1e,
      nightAmb: 0x121115,
      dayHemiSky: 0x312f36,
      duskHemiSky: 0x222026,
      nightHemiSky: 0x16141a,
      dayHemiGround: 0x050406,
      nightHemiGround: 0x020203,
      daySpore: 0x68656e,
      nightSpore: 0x4c4952,
      sunColor: 0x6b1218,
      moonColor: 0x7d7a86,
      skyTint: 0x26242c,
    },
    7: {
      dayBg: 0x020305,
      duskBg: 0x010203,
      nightBg: 0x010102,
      dayFog: 0.025,
      duskFog: 0.029,
      nightFog: 0.034,
      dayDir: 0x495257,
      duskDir: 0x363d41,
      nightDir: 0x252b2e,
      dayAmb: 0x23292c,
      duskAmb: 0x191e21,
      nightAmb: 0x111517,
      dayHemiSky: 0x2e363a,
      duskHemiSky: 0x20262a,
      nightHemiSky: 0x14181b,
      dayHemiGround: 0x040507,
      nightHemiGround: 0x020304,
      daySpore: 0x687075,
      nightSpore: 0x4c5357,
      sunColor: 0x6d1116,
      moonColor: 0x7c868c,
      skyTint: 0x242a2e,
    },
  };

  const scratchBg = new THREE.Color(0x020304);
  const scratchDir = new THREE.Color(0x4b585e);
  const scratchAmb = new THREE.Color(0x252c2f);
  const scratchHemiSky = new THREE.Color(0x313b3f);
  const scratchHemiGround = new THREE.Color(0x040507);
  const scratchSpore = new THREE.Color(0x6c7578);
  const tmpDayCol = new THREE.Color();
  const tmpDuskCol = new THREE.Color();
  const tmpNightCol = new THREE.Color();

  scene.background = scratchBg;
  const activeFog = new THREE.FogExp2(0x020304, 0.041);
  scene.fog = activeFog;

  let lightQualityScale = 0.75;
  let activeStage: MapStage = 1;
  let currentDayPhase = 0.22;

  const blendTriColor = (
    out: THREE.Color,
    dayHex: number,
    duskHex: number,
    nightHex: number,
    dayW: number,
    duskW: number,
    nightW: number
  ) => {
    tmpDayCol.setHex(dayHex);
    tmpDuskCol.setHex(duskHex);
    tmpNightCol.setHex(nightHex);
    out.setRGB(
      tmpDayCol.r * dayW + tmpDuskCol.r * duskW + tmpNightCol.r * nightW,
      tmpDayCol.g * dayW + tmpDuskCol.g * duskW + tmpNightCol.g * nightW,
      tmpDayCol.b * dayW + tmpDuskCol.b * duskW + tmpNightCol.b * nightW
    );
  };

  const applyDayNightLighting = (dayPhase: number, centerX = 0, centerZ = 0): number => {
    currentDayPhase = ((dayPhase % 1) + 1) % 1;
    const pal = MAP_LIGHTING_PALETTES[activeStage];
    const q = lightQualityScale;

    const sunAngle = currentDayPhase * Math.PI * 2;
    const sunSin = Math.sin(sunAngle);
    const sunCos = Math.cos(sunAngle);

    const dayRaw = Math.max(0, Math.min(1, (sunSin + 0.08) / 0.78));
    const dayW = dayRaw * dayRaw * (3 - 2 * dayRaw);
    const nightRaw = Math.max(0, Math.min(1, (-sunSin + 0.08) / 0.78));
    const nightW = nightRaw * nightRaw * (3 - 2 * nightRaw);
    const duskW = Math.max(0, 1 - dayW - nightW);
    const totalW = dayW + duskW + nightW || 1;
    const nDay = dayW / totalW;
    const nDusk = duskW / totalW;
    const nNight = nightW / totalW;

    blendTriColor(scratchBg, pal.dayBg, pal.duskBg, pal.nightBg, nDay, nDusk, nNight);
    blendTriColor(scratchDir, pal.dayDir, pal.duskDir, pal.nightDir, nDay, nDusk, nNight);
    blendTriColor(scratchAmb, pal.dayAmb, pal.duskAmb, pal.nightAmb, nDay, nDusk, nNight);
    blendTriColor(scratchHemiSky, pal.dayHemiSky, pal.duskHemiSky, pal.nightHemiSky, nDay, nDusk, nNight);

    tmpDayCol.setHex(pal.dayHemiGround);
    tmpNightCol.setHex(pal.nightHemiGround);
    scratchHemiGround.copy(tmpDayCol).lerp(tmpNightCol, nNight + nDusk * 0.55);

    tmpDayCol.setHex(pal.daySpore);
    tmpNightCol.setHex(pal.nightSpore);
    scratchSpore.copy(tmpDayCol).lerp(tmpNightCol, nNight);

    activeFog.color.copy(scratchBg);
    activeFog.density = pal.dayFog * nDay + pal.duskFog * nDusk + pal.nightFog * nNight;

    skyDome.position.set(centerX, 0, centerZ);
    skyDomeMat.color.setHex(pal.skyTint).multiplyScalar(0.24 + nDay * 0.08 - nNight * 0.08);

    const isDayArc = sunSin >= 0;
    const lightRadius = activeStage === 7 ? 78 : 48;
    const arcElev = Math.max(0.28, Math.abs(sunSin));
    const arcX = (isDayArc ? sunCos : -sunCos) * lightRadius;
    const arcY = 16 + arcElev * (activeStage === 7 ? 64 : 42);
    const arcZ = 18 + Math.sin(sunAngle * 0.5) * 14;
    dirLight.position.set(centerX + arcX, arcY, centerZ + arcZ);

    const skyDist = activeStage === 7 ? 175 : 122;
    sunOrb.position.set(centerX + sunCos * skyDist, sunSin * skyDist * 0.68 + 14, centerZ - 48);
    sunOrb.visible = sunSin > -0.18;
    sunOrbMat.color.setHex(pal.sunColor);
    sunHalo.material.opacity = Math.max(0, Math.min(0.24, (sunSin + 0.18) * 0.3));

    moonOrb.position.set(centerX - sunCos * skyDist, -sunSin * skyDist * 0.68 + 14, centerZ - 48);
    moonOrb.visible = -sunSin > -0.18;
    moonOrbMat.color.setHex(pal.moonColor);
    moonHalo.material.opacity = Math.max(0, Math.min(0.28, (-sunSin + 0.18) * 0.34));

    // Pitch-dark survival-horror lighting: minimal ambient/moonlight so the weapon flashlight is essential to see clearly
    const dayBoost = 0.84 + nDay * 0.18 - nNight * 0.18;
    const ambBoost = 0.8 + nDay * 0.16 - nNight * 0.18;
    const hemiBoost = 0.82 + nDay * 0.16 - nNight * 0.16;

    dirLight.color.copy(scratchDir);
    ambientLight.color.copy(scratchAmb);
    hemiLight.color.copy(scratchHemiSky);
    hemiLight.groundColor.copy(scratchHemiGround);

    // Shibuya Fog (stage 1) is a neon-lit city night, not pitch-dark horror:
    // city glow keeps streets/buildings readable while fog hides the district edge.
    const neonBoost = activeStage === 1 ? 1 : 0;
    dirLight.intensity = (0.045 + q * 0.055) * dayBoost * (1 + neonBoost * 1.6);
    ambientLight.intensity = (0.018 + q * 0.018) * ambBoost * (1 + neonBoost * 2.6);
    hemiLight.intensity = (0.026 + q * 0.026) * hemiBoost * (1 + neonBoost * 2.6);
    renderer.toneMappingExposure = 0.86 + nDay * 0.03 + neonBoost * 0.16;

    // Skip expensive full-scene shadow map passes during pitch-dark horror lighting where directional shadows are virtually invisible
    const wantsShadows = q > 0.72 && dirLight.intensity >= 0.14;
    if (renderer.shadowMap.enabled !== wantsShadows) renderer.shadowMap.enabled = wantsShadows;
    if (dirLight.castShadow !== wantsShadows) dirLight.castShadow = wantsShadows;

    (spores.material as THREE.PointsMaterial).color.copy(scratchSpore);
    return nNight;
  };

  const setLightQuality = (qualityPct: number) => {
    lightQualityScale = Math.max(0, Math.min(100, qualityPct)) / 100;
    applyDayNightLighting(currentDayPhase);
    if (lightQualityScale <= 0.1) {
      for (let i = 0; i < pooledLights.length; i++) pooledLights[i].intensity = 0;
    }
  };

  const updateDayNight = (dayPhase: number, centerX = 0, centerZ = 0): number => {
    return applyDayNightLighting(dayPhase, centerX, centerZ);
  };

  // Freeze static geometry matrices across all 7 maps for peak CPU performance
  const dynamicRoots = new Set<THREE.Object3D>([
    reactorRingGroup,
    ...reactorRings,
    dnaGroup,
    riftGroup,
    ...riftRings,
    cryoGroup,
    ...cryoRings,
    voidGroup,
    ...voidRings,
    ...frontierWindmills,
    spores,
    mysteryBox,
    mysteryBeam,
    sunOrb,
    moonOrb,
    skyDome,
  ]);
  for (let i = 0; i < doors.length; i++) {
    dynamicRoots.add(doors[i].pivot);
    dynamicRoots.add(doors[i].panel);
  }
  for (let i = 0; i < traps.length; i++) {
    dynamicRoots.add(traps[i].fxGroup);
    dynamicRoots.add(traps[i].ringMesh);
    dynamicRoots.add(traps[i].halo);
  }
  for (let i = 0; i < jumpPads.length; i++) {
    dynamicRoots.add(jumpPads[i].pulseRing);
    dynamicRoots.add(jumpPads[i].chevronMesh);
  }
  for (let i = 0; i < zipLines.length; i++) {
    dynamicRoots.add(zipLines[i].pulleyMesh);
  }
  for (let i = 0; i < barrels.length; i++) {
    dynamicRoots.add(barrels[i].mesh);
  }

  // Batch static map meshes & edge line segments per material/shadow bucket to slash draw calls without changing visuals
  const batchSkipRoots = new Set<THREE.Object3D>(dynamicRoots);
  for (let i = 0; i < traps.length; i++) {
    batchSkipRoots.add(traps[i].group);
  }
  for (let i = 0; i < flickeringLights.length; i++) {
    const halo = flickeringLights[i].halo;
    if (halo) batchSkipRoots.add(halo);
  }

  const normalizeGeoForMapBatch = (
    srcGeo: THREE.BufferGeometry,
    worldMatrix: THREE.Matrix4,
    keepColor: boolean
  ): THREE.BufferGeometry | null => {
    const posSrc = srcGeo.getAttribute('position');
    if (!posSrc || posSrc.count === 0) return null;
    const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    g.applyMatrix4(worldMatrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const vCount = g.getAttribute('position').count;
    if (!g.getAttribute('uv')) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
    }
    for (const attrName of Object.keys(g.attributes)) {
      if (attrName === 'position' || attrName === 'normal' || attrName === 'uv') continue;
      if (keepColor && attrName === 'color') continue;
      g.deleteAttribute(attrName);
    }
    g.clearGroups();
    return g;
  };

  const batchStaticMapStage = (stageGroup: THREE.Group) => {
    stageGroup.updateMatrixWorld(true);
    type MeshBucket = {
      material: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      renderOrder: number;
      hasColor: boolean;
      meshes: THREE.Mesh[];
    };
    type LineBucket = {
      material: THREE.Material;
      renderOrder: number;
      lines: THREE.LineSegments[];
    };

    const meshBuckets = new Map<string, MeshBucket>();
    const lineBuckets = new Map<string, LineBucket>();

    const collect = (obj: THREE.Object3D) => {
      if (!obj.visible || batchSkipRoots.has(obj)) return;
      if (
        obj instanceof THREE.Mesh &&
        !(obj instanceof THREE.InstancedMesh) &&
        !(obj instanceof THREE.SkinnedMesh) &&
        obj.children.length === 0 &&
        !Array.isArray(obj.material) &&
        obj.geometry &&
        obj.matrixWorld.determinant() > 0
      ) {
        const mat = obj.material as THREE.Material;
        const hasColor = Boolean(obj.geometry.getAttribute('color'));
        const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${obj.renderOrder}|${hasColor ? 1 : 0}`;
        let bucket = meshBuckets.get(key);
        if (!bucket) {
          bucket = {
            material: mat,
            castShadow: obj.castShadow,
            receiveShadow: obj.receiveShadow,
            renderOrder: obj.renderOrder,
            hasColor,
            meshes: [],
          };
          meshBuckets.set(key, bucket);
        }
        bucket.meshes.push(obj);
        return;
      }
      if (
        obj instanceof THREE.LineSegments &&
        obj.children.length === 0 &&
        !Array.isArray(obj.material) &&
        obj.geometry &&
        obj.geometry.getAttribute('position')
      ) {
        const mat = obj.material as THREE.Material;
        const key = `${mat.uuid}|${obj.renderOrder}`;
        let bucket = lineBuckets.get(key);
        if (!bucket) {
          bucket = { material: mat, renderOrder: obj.renderOrder, lines: [] };
          lineBuckets.set(key, bucket);
        }
        bucket.lines.push(obj);
        return;
      }
      const ch = obj.children;
      for (let i = 0; i < ch.length; i++) {
        collect(ch[i]);
      }
    };

    for (let i = 0; i < stageGroup.children.length; i++) {
      collect(stageGroup.children[i]);
    }

    meshBuckets.forEach((bucket) => {
      if (bucket.meshes.length < 2) return;
      const geos: THREE.BufferGeometry[] = [];
      const mergedSrc: THREE.Mesh[] = [];
      for (let i = 0; i < bucket.meshes.length; i++) {
        const m = bucket.meshes[i];
        const norm = normalizeGeoForMapBatch(m.geometry, m.matrixWorld, bucket.hasColor);
        if (norm) {
          geos.push(norm);
          mergedSrc.push(m);
        }
      }
      if (geos.length < 2) {
        for (let i = 0; i < geos.length; i++) geos[i].dispose();
        return;
      }
      const merged = mergeGeometries(geos, false);
      for (let i = 0; i < geos.length; i++) geos[i].dispose();
      if (!merged) return;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();

      const mergedMesh = new THREE.Mesh(merged, bucket.material);
      mergedMesh.castShadow = bucket.castShadow;
      mergedMesh.receiveShadow = bucket.receiveShadow;
      mergedMesh.renderOrder = bucket.renderOrder;
      mergedMesh.matrixAutoUpdate = false;
      mergedMesh.updateMatrix();
      stageGroup.add(mergedMesh);

      for (let i = 0; i < mergedSrc.length; i++) {
        mergedSrc[i].parent?.remove(mergedSrc[i]);
      }
    });

    lineBuckets.forEach((bucket) => {
      if (bucket.lines.length < 2) return;
      const geos: THREE.BufferGeometry[] = [];
      const mergedSrc: THREE.LineSegments[] = [];
      for (let i = 0; i < bucket.lines.length; i++) {
        const l = bucket.lines[i];
        const posSrc = l.geometry.getAttribute('position');
        if (!posSrc || posSrc.count === 0) continue;
        const g = l.geometry.index ? l.geometry.toNonIndexed() : l.geometry.clone();
        g.applyMatrix4(l.matrixWorld);
        for (const attrName of Object.keys(g.attributes)) {
          if (attrName !== 'position') g.deleteAttribute(attrName);
        }
        g.clearGroups();
        geos.push(g);
        mergedSrc.push(l);
      }
      if (geos.length < 2) {
        for (let i = 0; i < geos.length; i++) geos[i].dispose();
        return;
      }
      const merged = mergeGeometries(geos, false);
      for (let i = 0; i < geos.length; i++) geos[i].dispose();
      if (!merged) return;
      merged.computeBoundingSphere();

      const mergedLines = new THREE.LineSegments(merged, bucket.material);
      mergedLines.renderOrder = bucket.renderOrder;
      mergedLines.matrixAutoUpdate = false;
      mergedLines.updateMatrix();
      stageGroup.add(mergedLines);

      for (let i = 0; i < mergedSrc.length; i++) {
        mergedSrc[i].parent?.remove(mergedSrc[i]);
      }
    });
  };

  const freezeStaticSubtree = (obj: THREE.Object3D) => {
    obj.updateMatrix();
    if (dynamicRoots.has(obj)) return;
    let hasDynamicDescendant = false;
    for (let i = 0; i < obj.children.length; i++) {
      const ch = obj.children[i];
      if (dynamicRoots.has(ch)) hasDynamicDescendant = true;
      freezeStaticSubtree(ch);
    }
    if (!hasDynamicDescendant) {
      obj.matrixAutoUpdate = false;
    }
  };

  // =========================================================================
  // HORROR BLOOD STAINS & SCARY DERELICT PROPS (AUTOMATICALLY BATCHED PER MAP)
  // =========================================================================
  const makeBloodDecalMat = (variant: 'pool' | 'splatter' | 'drag' | 'handprint') =>
    new THREE.MeshStandardMaterial({
      map: getHorrorBloodDecalTexture(variant),
      roughness: variant === 'pool' ? 0.14 : 0.28,
      metalness: 0.14,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
  const bloodPoolDecalMat = makeBloodDecalMat('pool');
  const bloodSplatterDecalMat = makeBloodDecalMat('splatter');
  const bloodDragDecalMat = makeBloodDecalMat('drag');
  const bloodHandprintDecalMat = makeBloodDecalMat('handprint');
  const bloodDecalMats = [bloodPoolDecalMat, bloodSplatterDecalMat, bloodDragDecalMat];
  const bloodPlaneGeo = new THREE.PlaneGeometry(1, 1);

  const scatterHorrorBloodAndProps = (stage: MapStage) => {
    const grp = mapGroups[stage];
    const theme = SECTOR_SIM_THEMES[stage];
    const halfExt = stage === 7 ? 102 : stage === 1 ? 80 : 46;

    // Deterministic per-stage PRNG so blood patterns are curated & consistent across sessions
    let seed = stage * 7919 + 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    const addFloorBlood = (
      x: number,
      y: number,
      z: number,
      sx: number,
      sz: number,
      rotY: number,
      mat: THREE.Material
    ) => {
      const m = new THREE.Mesh(bloodPlaneGeo, mat);
      m.rotation.set(-Math.PI / 2, rotY, 0, 'YXZ');
      m.scale.set(sx, sz, 1);
      m.position.set(x, y + 0.032, z);
      m.renderOrder = 1;
      grp.add(m);
    };

    const addWallBlood = (
      x: number,
      y: number,
      z: number,
      rotY: number,
      w: number,
      h: number,
      mat: THREE.Material
    ) => {
      const m = new THREE.Mesh(bloodPlaneGeo, mat);
      m.rotation.y = rotY;
      m.scale.set(w, h, 1);
      m.position.set(x, y, z);
      m.renderOrder = 1;
      grp.add(m);
    };

    // 1) Heavy blood pools, arterial bursts & dragged-body trails across arena lanes and open courtyards
    const groundCount = stage === 7 ? 118 : stage === 1 ? 26 : 66; // Shibuya: wet streets, not a blood arena
    for (let i = 0; i < groundCount; i++) {
      const x = (rand() * 2 - 1) * halfExt;
      const z = (rand() * 2 - 1) * halfExt;
      if (Math.hypot(x, z) < 3.4) continue;
      const pick = i % 3;
      const mat = bloodDecalMats[pick];
      const baseScale = pick === 2 ? 2.2 + rand() * 3.4 : 1.6 + rand() * 3.1;
      const aspect = pick === 2 ? 0.55 + rand() * 0.25 : 0.8 + rand() * 0.45;
      addFloorBlood(x, 0, z, baseScale * aspect, baseScale, rand() * Math.PI * 2, mat);
    }

    // 2) Concentrated massacre blood smears around the central arena landmark & spawn approach
    for (let i = 0; i < (stage === 1 ? 3 : 10); i++) {
      const a = (i / 10) * Math.PI * 2 + rand() * 0.35;
      const r = 4.2 + rand() * 4.8;
      addFloorBlood(
        Math.cos(a) * r,
        0,
        Math.sin(a) * r,
        2.1 + rand() * 2.2,
        2.1 + rand() * 2.6,
        a + Math.PI * 0.5,
        i % 2 === 0 ? bloodPoolDecalMat : bloodDragDecalMat
      );
    }
    // Bloody drag trail right near player spawn (0, 12) for immediate horror atmosphere!
    if (stage !== 1) {
      addFloorBlood(-1.8, 0, 8.6, 1.9, 3.8, 0.24, bloodDragDecalMat);
      addFloorBlood(2.4, 0, 10.2, 2.5, 2.3, 1.1, bloodPoolDecalMat);
      addFloorBlood(-0.6, 0, 15.1, 2.2, 2.0, -0.6, bloodSplatterDecalMat);
    }

    // 3) Every bunker: bloody threshold drag marks, interior floor pools, exterior & interior wall handprints/splatters, rooftop blood, hanging doorway chains & eerie red bulkhead strobes
    for (let bIdx = 0; bIdx < theme.bunkers.length; bIdx++) {
      const b = theme.bunkers[bIdx];
      const hw = b.w * 0.5;
      const hd = b.d * 0.5;

      // Interior floor pools & splatters
      for (let k = 0; k < 4; k++) {
        const ix = b.cx + (rand() * 2 - 1) * (hw - 1.4);
        const iz = b.cz + (rand() * 2 - 1) * (hd - 1.4);
        addFloorBlood(ix, 0, iz, 1.7 + rand() * 2.1, 1.7 + rand() * 2.2, rand() * Math.PI * 2, bloodDecalMats[k % 3]);
      }

      // Rooftop blood splatters on climbable roofs
      for (let k = 0; k < 3; k++) {
        const rx = b.cx + (rand() * 2 - 1) * (hw - 1.6);
        const rz = b.cz + (rand() * 2 - 1) * (hd - 1.6);
        addFloorBlood(rx, b.h + 0.22, rz, 1.8 + rand() * 2.1, 1.8 + rand() * 2.3, rand() * Math.PI * 2, bloodDecalMats[(k + 1) % 3]);
      }

      // Toppled rusted iron drum leaking a dark blood pool near a bunker corner
      const cxCorner = b.cx + (bIdx % 2 === 0 ? hw + 1.15 : -hw - 1.15);
      const czCorner = b.cz + (bIdx % 2 === 0 ? hd - 1.2 : -hd + 1.2);
      const fallenDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 8), rustGirderMat);
      fallenDrum.rotation.set(Math.PI / 2, 0.55 + bIdx, 0);
      fallenDrum.position.set(cxCorner, 0.42, czCorner);
      grp.add(fallenDrum);
      addFloorBlood(cxCorner, 0, czCorner, 2.6, 2.4, bIdx * 1.1, bloodPoolDecalMat);
    }

    // 3B) Interactive Doors: attach bloody handprints & arterial splatters DIRECTLY to each dynamic door.panel
    // so every blood stain & handprint swings and opens WITH the door (never left floating in mid-air!)
    const stageDoorList = doors.filter((d) => d.mapStage === stage);
    for (let di = 0; di < stageDoorList.length; di++) {
      const d = stageDoorList[di];
      const doorHalfThick = 0.11; // panel thickness is 0.22
      const faceEps = doorHalfThick + 0.014;
      const decalW = Math.min(1.18, d.doorW * 0.46);
      const decalH = Math.min(1.28, d.doorH * 0.44);

      // Front & back face bloody handprints / splatters parented directly to d.panel
      for (const sideSign of [1, -1]) {
        const decalMat =
          (di + (sideSign > 0 ? 0 : 1)) % 2 === 0 ? bloodHandprintDecalMat : bloodSplatterDecalMat;
        const doorDecal = new THREE.Mesh(bloodPlaneGeo, decalMat);
        const alongOff = (rand() - 0.5) * Math.max(0.2, d.doorW - decalW - 0.55);
        const vertOff = -d.doorH * 0.06 + (rand() - 0.5) * 0.34;
        if (d.isNS) {
          doorDecal.position.set(alongOff, vertOff, sideSign * faceEps);
          doorDecal.rotation.y = sideSign > 0 ? 0 : Math.PI;
        } else {
          doorDecal.position.set(sideSign * faceEps, vertOff, alongOff);
          doorDecal.rotation.y = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
        doorDecal.scale.set(decalW, decalH, 1);
        doorDecal.renderOrder = 1;
        d.panel.add(doorDecal);

        // Secondary smaller bloody smear near door handle edge
        const smear = new THREE.Mesh(bloodPlaneGeo, bloodSplatterDecalMat);
        const handleAlong = d.doorW * 0.24 * (sideSign > 0 ? 1 : -0.65);
        const smearW = Math.min(0.72, d.doorW * 0.26);
        const smearH = Math.min(0.78, d.doorH * 0.26);
        if (d.isNS) {
          smear.position.set(handleAlong, -0.18, sideSign * (faceEps + 0.002));
          smear.rotation.y = sideSign > 0 ? 0 : Math.PI;
        } else {
          smear.position.set(sideSign * (faceEps + 0.002), -0.18, handleAlong);
          smear.rotation.y = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
        smear.scale.set(smearW, smearH, 1);
        smear.renderOrder = 1;
        d.panel.add(smear);
      }

      // Grounded threshold blood drag trails right on the floor in front of & behind every real door
      const dRot = d.isNS ? 0 : Math.PI / 2;
      addFloorBlood(
        d.cx + (d.isNS ? 0 : 1.45),
        0,
        d.cz + (d.isNS ? 1.45 : 0),
        1.65,
        3.1,
        dRot,
        bloodDragDecalMat
      );
      addFloorBlood(
        d.cx - (d.isNS ? 0 : 1.35),
        0,
        d.cz - (d.isNS ? 1.35 : 0),
        1.95,
        2.05,
        rand() * Math.PI,
        bloodPoolDecalMat
      );
    }

    // 3C) Verified Solid Wall Blood Decals: placed ONLY flush (0.018m proud) on real recorded solid wall faces,
    // strictly clamped inside each solid wall's bounds so ZERO blood ever floats over windows, doorways, or open air!
    const walls = solidWallPanels[stage];
    for (let wi = 0; wi < walls.length; wi++) {
      const wp = walls[wi];
      // Place blood on ~65% of solid wall panels so maps feel blood-drenched without clutter
      if (rand() > 0.68) continue;
      const isNS = wp.w >= wp.d;
      const span = isNS ? wp.w : wp.d;
      const thick = isNS ? wp.d : wp.w;
      const safeSpan = span - 0.45;
      const safeHeight = wp.h - 0.65;
      if (safeSpan < 0.85 || safeHeight < 0.85) continue;

      const decalW = Math.min(1.55, safeSpan * (0.55 + rand() * 0.25));
      const decalH = Math.min(1.62, safeHeight * (0.48 + rand() * 0.22));
      const maxAlong = Math.max(0, (safeSpan - decalW) * 0.5);
      const along = (rand() * 2 - 1) * maxAlong;
      const wallBottom = wp.y - wp.h * 0.5;
      const minY = wallBottom + decalH * 0.5 + 0.22;
      const maxY = Math.min(wallBottom + wp.h - decalH * 0.5 - 0.22, 2.15);
      const decalY = minY >= maxY ? wallBottom + wp.h * 0.46 : minY + rand() * (maxY - minY);
      const faceOff = thick * 0.5 + 0.018;

      // Apply to one or both exposed faces of this verified solid concrete wall
      const faceCount = rand() < 0.52 ? 2 : 1;
      const startSign = rand() < 0.5 ? 1 : -1;
      for (let f = 0; f < faceCount; f++) {
        const sgn = f === 0 ? startSign : -startSign;
        const mat = (wi + f) % 2 === 0 ? bloodSplatterDecalMat : bloodHandprintDecalMat;
        if (isNS) {
          addWallBlood(
            wp.x + along,
            decalY,
            wp.z + sgn * faceOff,
            sgn > 0 ? 0 : Math.PI,
            decalW,
            decalH,
            mat
          );
        } else {
          addWallBlood(
            wp.x + sgn * faceOff,
            decalY,
            wp.z + along,
            sgn > 0 ? Math.PI / 2 : -Math.PI / 2,
            decalW,
            decalH,
            mat
          );
        }
      }
    }

    // 4) Blood pools beneath explosive barrels & around world traps
    for (let i = 0; i < theme.barrels.length; i++) {
      const [bx, bz] = theme.barrels[i];
      if (i % 2 === 0) {
        addFloorBlood(bx + 0.45, 0, bz - 0.35, 1.9, 1.8, rand() * Math.PI * 2, bloodSplatterDecalMat);
      }
    }
    for (let i = 0; i < theme.traps.length; i++) {
      const tr = theme.traps[i];
      addFloorBlood(tr.x + 2.3, 0, tr.z + 1.4, 2.5, 2.2, rand() * Math.PI * 2, bloodPoolDecalMat);
      addFloorBlood(tr.x - 2.1, 0, tr.z - 1.9, 1.8, 3.2, rand() * Math.PI * 2, bloodDragDecalMat);
    }

    // 5) Grounded outer perimeter blood: flush narrow smears strictly on the real 0.9m concrete perimeter posts
    // + blood pools on the ground along the fence (ZERO floating decals on invisible boundary walls!)
    const posts = perimeterPosts[stage];
    for (let pi = 0; pi < posts.length; pi++) {
      if (pi % 2 !== 0) continue;
      const post = posts[pi];
      const postFaceOff = 0.45 + 0.018; // post is 0.9m wide -> half-width 0.45m
      const rotY =
        post.inZ > 0 ? 0 : post.inZ < 0 ? Math.PI : post.inX > 0 ? Math.PI / 2 : -Math.PI / 2;
      addWallBlood(
        post.x + post.inX * postFaceOff,
        1.35 + (pi % 3) * 0.25,
        post.z + post.inZ * postFaceOff,
        rotY,
        0.72,
        1.15,
        pi % 4 === 0 ? bloodHandprintDecalMat : bloodSplatterDecalMat
      );
      addFloorBlood(
        post.x + post.inX * 1.45,
        0,
        post.z + post.inZ * 1.45,
        1.8 + rand() * 1.4,
        1.7 + rand() * 1.5,
        rand() * Math.PI * 2,
        pi % 4 === 0 ? bloodPoolDecalMat : bloodDragDecalMat
      );
    }
  };

  ([1, 2, 3, 4, 5, 6, 7] as const).forEach((s) => {
    scatterHorrorBloodAndProps(s);
    batchStaticMapStage(mapGroups[s]);
    mapGroups[s].updateMatrixWorld(true);
    for (let i = 0; i < mapGroups[s].children.length; i++) {
      freezeStaticSubtree(mapGroups[s].children[i]);
    }
  });

  const activateMap = (stage: MapStage) => {
    activeStage = stage;
    if (mountedStage !== null && mountedStage !== stage) {
      scene.remove(mapGroups[mountedStage]);
    }
    if (mountedStage !== stage) {
      scene.add(mapGroups[stage]);
      mountedStage = stage;
    }
    mapGroups[stage].visible = true;
    mysteryBox.position.copy(mysteryPos[stage]);

    const shadowSpan = stage === 7 ? 92 : 52;
    dirLight.shadow.camera.left = -shadowSpan;
    dirLight.shadow.camera.right = shadowSpan;
    dirLight.shadow.camera.top = shadowSpan;
    dirLight.shadow.camera.bottom = -shadowSpan;
    dirLight.shadow.camera.far = stage === 7 ? 220 : 120;
    dirLight.shadow.camera.updateProjectionMatrix();

    for (let i = 0; i < pooledLights.length; i++) {
      pooledLights[i].intensity = 0;
    }

    applyDayNightLighting(currentDayPhase);
    flowField.bake(obstacles, doors, houseZones, stage, walkableSurfaces[stage]);
  };

  const resetDoors = () => {
    for (const d of doors) {
      d.level = 1;
      d.maxHp = 450;
      d.hp = 450;
      d.isOpen = false;
      d.isBroken = false;
      d.brokenSwingDir = 1;
      d.swingVel = 0;
      d.damageShake = 0;
      d.pivot.rotation.set(0, 0, 0);
      d.panel.visible = true;
      d.panelMat.color.setHex(SECTOR_SIM_THEMES[d.mapStage].doorDefaultHex);
    }
  };

  activateMap(1);

  const stageObstacles: Record<MapStage, ObstacleBox[]> = {
    1: obstacles.filter((o) => o.mapStage === 1),
    2: obstacles.filter((o) => o.mapStage === 2),
    3: obstacles.filter((o) => o.mapStage === 3),
    4: obstacles.filter((o) => o.mapStage === 4),
    5: obstacles.filter((o) => o.mapStage === 5),
    6: obstacles.filter((o) => o.mapStage === 6),
    7: obstacles.filter((o) => o.mapStage === 7),
  };

  const stageObstacleGrids: Record<MapStage, SpatialBoxGrid<ObstacleBox>> = {
    1: new SpatialBoxGrid(stageObstacles[1], 96, 8),
    2: new SpatialBoxGrid(stageObstacles[2], 64, 8),
    3: new SpatialBoxGrid(stageObstacles[3], 64, 8),
    4: new SpatialBoxGrid(stageObstacles[4], 64, 8),
    5: new SpatialBoxGrid(stageObstacles[5], 64, 8),
    6: new SpatialBoxGrid(stageObstacles[6], 64, 8),
    7: new SpatialBoxGrid(stageObstacles[7], 128, 10),
  };

  const stageWindowGrids: Record<MapStage, SpatialBoxGrid<AABB3D>> = {
    1: new SpatialBoxGrid(stageWindowOccluders[1], 96, 8),
    2: new SpatialBoxGrid(stageWindowOccluders[2], 64, 8),
    3: new SpatialBoxGrid(stageWindowOccluders[3], 64, 8),
    4: new SpatialBoxGrid(stageWindowOccluders[4], 64, 8),
    5: new SpatialBoxGrid(stageWindowOccluders[5], 64, 8),
    6: new SpatialBoxGrid(stageWindowOccluders[6], 64, 8),
    7: new SpatialBoxGrid(stageWindowOccluders[7], 128, 10),
  };

  const stageDoors: Record<MapStage, InteractiveDoor[]> = {
    1: doors.filter((d) => d.mapStage === 1),
    2: doors.filter((d) => d.mapStage === 2),
    3: doors.filter((d) => d.mapStage === 3),
    4: doors.filter((d) => d.mapStage === 4),
    5: doors.filter((d) => d.mapStage === 5),
    6: doors.filter((d) => d.mapStage === 6),
    7: doors.filter((d) => d.mapStage === 7),
  };

  const stageHouseZones: Record<MapStage, HouseZone[]> = {
    1: houseZones.filter((h) => h.mapStage === 1),
    2: houseZones.filter((h) => h.mapStage === 2),
    3: houseZones.filter((h) => h.mapStage === 3),
    4: houseZones.filter((h) => h.mapStage === 4),
    5: houseZones.filter((h) => h.mapStage === 5),
    6: houseZones.filter((h) => h.mapStage === 6),
    7: houseZones.filter((h) => h.mapStage === 7),
  };

  const stageLights: Record<MapStage, FlickerLight[]> = {
    1: flickeringLights.filter((l) => l.mapStage === 1),
    2: flickeringLights.filter((l) => l.mapStage === 2),
    3: flickeringLights.filter((l) => l.mapStage === 3),
    4: flickeringLights.filter((l) => l.mapStage === 4),
    5: flickeringLights.filter((l) => l.mapStage === 5),
    6: flickeringLights.filter((l) => l.mapStage === 6),
    7: flickeringLights.filter((l) => l.mapStage === 7),
  };

  return {
    mapGroups,
    obstacles,
    stageObstacles,
    stageObstacleGrids,
    stageWindowOccluders,
    stageWindowGrids,
    doors,
    stageDoors,
    houseSpots,
    houseZones,
    stageHouseZones,
    flickeringLights,
    stageLights,
    pooledLights,
    traps,
    barrels,
    jumpPads,
    zipLines,
    animatedProps: {
      reactorRings,
      reactorRingGroup,
      dnaGroup,
      riftGroup,
      riftRings,
      cryoGroup,
      cryoRings,
      voidGroup,
      voidRings,
      frontierWindmills,
      spores,
      mysteryBox,
      mysteryBeam,
      mysteryPos,
    },
    ambientLight,
    hemiLight,
    dirLight,
    activateMap,
    setLightQuality,
    updateDayNight,
    resetDoors,
    resetWorldInteractables,
    flowField,
    walkableSurfaces,
    getGroundHeight,
  };
}
