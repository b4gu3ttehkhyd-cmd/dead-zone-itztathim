import * as THREE from 'three';
import type { MapStage } from './config';
import { SECTOR_SIM_THEMES, SectorBunkerSpec } from './tacticalTheme';
import {
  BLOOM_TEXTURES,
  createBloomHalo,
  createSimCrateTexture,
  createSimGridFloorTexture,
  createSimLaneTexture,
  createSimRoofTexture,
  createSimWallTexture,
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
  doors: InteractiveDoor[];
  houseSpots: HouseSpawnSpot[];
  houseZones: HouseZone[];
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
}

export class FlowFieldNav {
  private static readonly MAX_CELLS = 160 * 160;
  private cellSize = 1.0;
  private halfSpan = 56;
  private gridW = 112;
  private blocked = new Uint8Array(FlowFieldNav.MAX_CELLS);
  private dist = new Int16Array(FlowFieldNav.MAX_CELLS);
  private dirX = new Float32Array(FlowFieldNav.MAX_CELLS);
  private dirZ = new Float32Array(FlowFieldNav.MAX_CELLS);
  private queue = new Int32Array(FlowFieldNav.MAX_CELLS);
  private stageHouses: HouseZone[] = [];
  private lastCell = -1;

  private toGrid(v: number): number {
    return Math.max(0, Math.min(this.gridW - 1, Math.floor((v + this.halfSpan) / this.cellSize)));
  }

  private getHouseAt(x: number, z: number): HouseZone | null {
    for (let i = 0; i < this.stageHouses.length; i++) {
      const h = this.stageHouses[i];
      if (x >= h.minX && x <= h.maxX && z >= h.minZ && z <= h.maxZ) return h;
    }
    return null;
  }

  public bake(obstacles: ObstacleBox[], doors: InteractiveDoor[], houseZones: HouseZone[], mapStage: MapStage): void {
    if (mapStage === 7) {
      this.cellSize = 1.5;
      this.halfSpan = 117;
      this.gridW = 156;
    } else {
      this.cellSize = 1.0;
      this.halfSpan = 56;
      this.gridW = 112;
    }
    this.stageHouses = houseZones.filter((h) => h.mapStage === mapStage);
    this.blocked.fill(0);

    const basePad = mapStage === 7 ? 0.25 : 0.34;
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
    this.lastCell = -1;
  }

  public update(px: number, pz: number, force = false): void {
    const targetHouse = this.getHouseAt(px, pz);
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
    if (!force && startIdx === this.lastCell) return;
    this.lastCell = startIdx;

    const total = this.gridW * this.gridW;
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
      const cx = idx % this.gridW;
      const cz = (idx / this.gridW) | 0;
      const nextD = this.dist[idx] + 1;
      for (let i = 0; i < 4; i++) {
        const nx = cx + dirs[i][0];
        const nz = cz + dirs[i][1];
        if (nx < 0 || nz < 0 || nx >= this.gridW || nz >= this.gridW) continue;
        const nIdx = nz * this.gridW + nx;
        if (this.blocked[nIdx] || this.dist[nIdx] <= nextD) continue;
        this.dist[nIdx] = nextD;
        this.queue[tail++] = nIdx;
      }
    }

    for (let i = 0; i < total; i++) {
      if (this.dist[i] >= 9999) {
        this.dirX[i] = 0;
        this.dirZ[i] = 0;
        continue;
      }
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
// VECTOR MERIDIAN SKY DOME TEXTURE (CRIMSON-OBSIDIAN TACTICAL SIMULATION)
// =========================================================================
function createMeridianSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Vertical gradient: deep crimson-obsidian zenith -> rich blood-oxide horizon band -> dark nadir
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#070305');
  grad.addColorStop(0.28, '#120609');
  grad.addColorStop(0.45, '#2b0b0f');
  grad.addColorStop(0.5, '#4b1116');
  grad.addColorStop(0.55, '#1f080a');
  grad.addColorStop(1.0, '#090304');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle vector meridian longitude & latitude lines
  ctx.strokeStyle = 'rgba(230, 46, 46, 0.22)';
  ctx.lineWidth = 1.25;
  for (let x = 0; x < 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 32; y < 480; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Horizon laser datum line
  ctx.fillStyle = 'rgba(230, 46, 46, 0.65)';
  ctx.fillRect(0, 255, 1024, 2);
  ctx.fillStyle = 'rgba(253, 234, 234, 0.25)';
  ctx.fillRect(0, 254, 1024, 1);

  // Crisp terminal telemetry star-pixels in upper dome
  for (let i = 0; i < 240; i++) {
    const sx = (i * 197 + 41) % 1024;
    const sy = 16 + ((i * 89) % 210);
    ctx.fillStyle = i % 5 === 0 ? 'rgba(230, 46, 46, 0.72)' : 'rgba(253, 234, 234, 0.48)';
    const sz = i % 9 === 0 ? 3 : 1.8;
    ctx.fillRect(sx, sy, sz, sz);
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

  // Calibrated tactical simulation lighting rig
  const ambientLight = new THREE.AmbientLight(0xd4b8b8, 0.72);
  const hemiLight = new THREE.HemisphereLight(0xfdeaea, 0x240b0e, 0.8);
  const dirLight = new THREE.DirectionalLight(0xfff1f2, 1.35);
  dirLight.position.set(26, 48, 22);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 4;
  dirLight.shadow.camera.far = 140;
  const sSpan = 58;
  dirLight.shadow.camera.left = -sSpan;
  dirLight.shadow.camera.right = sSpan;
  dirLight.shadow.camera.top = sSpan;
  dirLight.shadow.camera.bottom = -sSpan;
  dirLight.shadow.bias = -0.0005;
  scene.add(ambientLight, hemiLight, dirLight);

  // Fixed 4-slot dynamic PointLight pool (always mounted so shader recompilation never stalls mid-wave)
  const pooledLights: THREE.PointLight[] = [];
  for (let i = 0; i < 4; i++) {
    const pl = new THREE.PointLight(0xffffff, 0, 30, 1.25);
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
    const k = `${hex.toString(16)}_${opacity.toFixed(2)}`;
    let m = lineMatCache.get(k);
    if (!m) {
      m = new THREE.LineBasicMaterial({
        color: hex,
        transparent: opacity < 1,
        opacity,
      });
      lineMatCache.set(k, m);
    }
    return m;
  };

  // Shared tactical obsidian materials
  const obsidianTrimMat = new THREE.MeshStandardMaterial({
    color: 0x160a0c,
    roughness: 0.36,
    metalness: 0.78,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x2a1b1f,
    roughness: 0.34,
    metalness: 0.82,
  });
  const chalkMat = new THREE.MeshStandardMaterial({
    color: 0xfdeaea,
    emissive: 0x451212,
    emissiveIntensity: 0.25,
    roughness: 0.45,
    metalness: 0.15,
  });
  const crimsonEmissiveMat = new THREE.MeshBasicMaterial({ color: 0xe62e2e });
  const simGlassMat = new THREE.MeshStandardMaterial({
    color: 0xe62e2e,
    emissive: 0x6b1111,
    emissiveIntensity: 0.32,
    roughness: 0.14,
    metalness: 0.35,
    transparent: true,
    opacity: 0.26,
  });
  const simCrateMat = new THREE.MeshStandardMaterial({
    map: prepTex(createSimCrateTexture('#190b0d', '#e62e2e')),
    roughness: 0.42,
    metalness: 0.62,
  });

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
    const halo = createBloomHalo(BLOOM_TEXTURES[haloKey], haloSize, 0.58);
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

  // Core architectural primitive: solid obsidian tactical block + optional crisp vector edge outline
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
    edgeHex?: number,
    edgeOpacity = 0.82,
    castShadow = h > 1.5
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(getBoxGeo(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    if (edgeHex !== undefined) {
      const edges = new THREE.LineSegments(getBoxEdges(w, h, d), getEdgeLineMat(edgeHex, edgeOpacity));
      edges.scale.setScalar(1.003);
      mesh.add(edges);
    }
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
      });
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
      // Side optical panes (center stays completely open so bullets shoot cleanly through)
      addSimBlock(stage, wx - winW / 2 + 0.22, sillH + winH / 2, wz, 0.34, winH - 0.1, 0.08, simGlassMat, false, undefined, 0, false);
      addSimBlock(stage, wx + winW / 2 - 0.22, sillH + winH / 2, wz, 0.34, winH - 0.1, 0.08, simGlassMat, false, undefined, 0, false);
    } else {
      addSimBlock(stage, wx, h / 2, wz - winW / 2 - sideW / 2, t, h, sideW, wallMat, true, edgeHex, 0.72);
      addSimBlock(stage, wx, h / 2, wz + winW / 2 + sideW / 2, t, h, sideW, wallMat, true, edgeHex, 0.72);
      addSimBlock(stage, wx, sillH / 2, wz, t, sillH, winW, wallMat, true, edgeHex, 0.68);
      addSimBlock(stage, wx, sillH + winH + topH / 2, wz, t, topH, winW, wallMat, true, edgeHex, 0.68);
      addSimBlock(stage, wx, sillH + 0.04, wz, t + 0.2, 0.12, winW + 0.32, obsidianTrimMat, false, accentHex, 0.9, false);
      addSimBlock(stage, wx, sillH + winH + 0.05, wz, t + 0.22, 0.14, winW + 0.36, obsidianTrimMat, false, accentHex, 0.9, false);
      addSimBlock(stage, wx, sillH + winH / 2, wz - winW / 2 + 0.22, 0.08, winH - 0.1, 0.34, simGlassMat, false, undefined, 0, false);
      addSimBlock(stage, wx, sillH + winH / 2, wz + winW / 2 - 0.22, 0.08, winH - 0.1, 0.34, simGlassMat, false, undefined, 0, false);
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

    // Roof telemetry mast + beacon light
    const mastX = cx + (doorSide === 'E' ? -w * 0.22 : w * 0.22);
    const mastZ = cz + (doorSide === 'S' ? -d * 0.22 : d * 0.22);
    addSimBlock(stage, mastX, h + 2.3, mastZ, 0.18, 3.2, 0.18, gunmetalMat, false, accentHex, 0.7, false);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: accentHex }));
    tip.position.set(mastX, h + 4.05, mastZ);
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

  // Shared Tactical Simulation Ground + Open Laser Boundary Perimeter (no opaque box trap!)
  const buildSimArenaFoundation = (
    stage: MapStage,
    halfExtent: number,
    repeatCount: number
  ): { wallMat: THREE.MeshStandardMaterial; roofMat: THREE.MeshStandardMaterial; laneMat: THREE.MeshStandardMaterial; floorMat: THREE.MeshStandardMaterial } => {
    const theme = SECTOR_SIM_THEMES[stage];
    const g = mapGroups[stage];

    // Extended infinite-feel dark outer simulation horizon grid (fades smoothly into crimson-obsidian fog)
    const outerSpan = stage === 7 ? 440 : 300;
    const outerFloorTex = prepTex(
      createSimGridFloorTexture(theme.floorBaseCss, 'rgba(230, 46, 46, 0.35)', 'rgba(230, 46, 46, 0.09)', theme.accentCss, stage === 7 ? 42 : 28)
    );
    const outerFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(outerSpan, outerSpan),
      new THREE.MeshStandardMaterial({ map: outerFloorTex, roughness: 0.94, metalness: 0.15 })
    );
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.06;
    g.add(outerFloor);

    // Crisp playable simulation arena floor
    const arenaSize = halfExtent * 2 + 4;
    const floorTex = prepTex(
      createSimGridFloorTexture(theme.floorBaseCss, theme.gridMajorCss, theme.gridMinorCss, theme.accentCss, repeatCount)
    );
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.28,
    });
    const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(arenaSize, arenaSize), floorMat);
    mainFloor.rotation.x = -Math.PI / 2;
    mainFloor.receiveShadow = true;
    g.add(mainFloor);

    const wallMat = new THREE.MeshStandardMaterial({
      map: prepTex(createSimWallTexture(theme.wallBaseCss, theme.wallPanelCss, theme.accentCss)),
      roughness: 0.48,
      metalness: 0.56,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: prepTex(createSimRoofTexture(theme.roofBaseCss, theme.accentCss)),
      roughness: 0.42,
      metalness: 0.65,
    });
    const laneMat = new THREE.MeshStandardMaterial({
      map: prepTex(createSimLaneTexture(theme.wallBaseCss, '#e62e2e', theme.accentCss, stage === 7 ? 24 : 12)),
      roughness: 0.52,
      metalness: 0.38,
    });

    // Invisible boundary colliders + glowing red vector perimeter fence rails & monolith pylons
    const bound = halfExtent + 1.0;
    const railSpan = bound * 2;
    const railMat = new THREE.MeshBasicMaterial({ color: 0xe62e2e });
    const railMatSub = new THREE.MeshBasicMaterial({ color: theme.accentHex, transparent: true, opacity: 0.65 });

    // Invisible physics boundary walls so entities stay cleanly inside the arena
    obstacles.push(
      { minX: -bound - 1, maxX: bound + 1, minZ: -bound - 1.2, maxZ: -bound + 0.4, minY: 0, maxY: 6, mapStage: stage },
      { minX: -bound - 1, maxX: bound + 1, minZ: bound - 0.4, maxZ: bound + 1.2, minY: 0, maxY: 6, mapStage: stage },
      { minX: -bound - 1.2, maxX: -bound + 0.4, minZ: -bound - 1, maxZ: bound + 1, minY: 0, maxY: 6, mapStage: stage },
      { minX: bound - 0.4, maxX: bound + 1.2, minZ: -bound - 1, maxZ: bound + 1, minY: 0, maxY: 6, mapStage: stage }
    );

    // Luminous laser perimeter rails at 3 heights
    [0.45, 1.45, 2.55].forEach((ry, idx) => {
      const m = idx === 1 ? railMat : railMatSub;
      const thick = idx === 1 ? 0.12 : 0.06;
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

    // Perimeter tactical monolith pylons along all 4 sides + distant outer skyline towers
    const pylonStep = stage === 7 ? 28 : 18;
    for (let p = -bound; p <= bound + 0.1; p += pylonStep) {
      const isCorner = Math.abs(Math.abs(p) - bound) < 1;
      const ph = isCorner ? 7.2 : 4.2;
      addSimBlock(stage, p, ph / 2, -bound, 0.9, ph, 0.9, obsidianTrimMat, false, 0xe62e2e, 0.95, false);
      addSimBlock(stage, p, ph / 2, bound, 0.9, ph, 0.9, obsidianTrimMat, false, 0xe62e2e, 0.95, false);
      if (!isCorner) {
        addSimBlock(stage, -bound, ph / 2, p, 0.9, ph, 0.9, obsidianTrimMat, false, 0xe62e2e, 0.95, false);
        addSimBlock(stage, bound, ph / 2, p, 0.9, ph, 0.9, obsidianTrimMat, false, 0xe62e2e, 0.95, false);
      }
    }

    // Distant horizon silhouette wireframe towers outside playable boundary for rich spatial depth
    const towerCount = stage === 7 ? 20 : 14;
    const outerDist = halfExtent + (stage === 7 ? 38 : 26);
    for (let i = 0; i < towerCount; i++) {
      const ang = (i / towerCount) * Math.PI * 2 + stage * 0.27;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const maxAbs = Math.max(Math.abs(c), Math.abs(s), 0.001);
      const dOut = (outerDist + (i % 3) * 14) / maxAbs;
      const tx = c * dOut;
      const tz = s * dOut;
      const tw = 3.8 + (i % 4) * 1.4;
      const th = 14 + ((i * 7 + stage * 5) % 24);
      addSimBlock(stage, tx, th / 2, tz, tw, th, tw, obsidianTrimMat, false, i % 2 === 0 ? 0xe62e2e : theme.accentHex, 0.52, false);
    }

    // Build all sector bunkers defined in SECTOR_SIM_THEMES
    for (const b of theme.bunkers) {
      buildSimBunker(stage, b, wallMat, roofMat, floorMat, 0xe62e2e, theme.accentHex, theme.haloKey, theme.doorDefaultHex);
    }

    return { wallMat, roofMat, laneMat, floorMat };
  };

  // =========================================================================
  // MAP 1: MILITARY OUTPOST — TACTICAL COMMAND GRID (Diamond Breaching Layout)
  // =========================================================================
  {
    const stage: MapStage = 1;
    const g1 = mapGroups[1];
    const theme = SECTOR_SIM_THEMES[1];
    const { laneMat } = buildSimArenaFoundation(stage, 52.5, 22);

    // Primary N-S & E-W vector transit lanes + diagonal tactical breaching lanes
    const laneNS = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 104), laneMat);
    laneNS.rotation.x = -Math.PI / 2;
    laneNS.position.y = 0.03;
    laneNS.receiveShadow = true;

    const laneEW = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 104), laneMat);
    laneEW.rotation.x = -Math.PI / 2;
    laneEW.rotation.z = Math.PI / 2;
    laneEW.position.y = 0.04;
    laneEW.receiveShadow = true;
    g1.add(laneNS, laneEW);

    // Central Octagonal Tactical Command Ring + Open-Leg Laser Command Pylon (at 0,0 — spawn is clear at 0,12!)
    const ringFloor = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 6.2, 8),
      new THREE.MeshBasicMaterial({ color: 0xe62e2e, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    ringFloor.rotation.x = -Math.PI / 2;
    ringFloor.position.y = 0.05;
    g1.add(ringFloor);

    // Central Command Pylon plinth & glowing laser spire
    addSimBlock(1, 0, 0.45, 0, 3.6, 0.9, 3.6, obsidianTrimMat, true, 0xe62e2e, 0.95);
    addSimBlock(1, 0, 3.8, 0, 1.35, 6.2, 1.35, gunmetalMat, true, 0xe62e2e, 0.95);
    const spireBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), crimsonEmissiveMat);
    spireBeacon.position.set(0, 7.8, 0);
    const spireCage = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.45, 0)),
      getEdgeLineMat(0xfdeaea, 0.85)
    );
    spireCage.position.set(0, 7.8, 0);
    const spireLaser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.36, 36, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xe62e2e,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    spireLaser.position.set(0, 22, 0);
    g1.add(spireBeacon, spireCage, spireLaser);
    registerFlickerLight(1, 0, 7.8, 0, 0xe62e2e, 26, 1.8, 'red', 4.6, { isBeacon: true });
    trapExclCircles.push({ stage: 1, x: 0, z: 0, r: 6.2 });

    // 4 Overhead Wireframe Gantry Arches framing the cardinal avenues
    addSimGantryArch(1, 0, -24, 9.6, 5.4, true, 0xe62e2e, 0xfdeaea);
    addSimGantryArch(1, 0, 22, 9.6, 5.4, true, 0xe62e2e, 0xfdeaea);
    addSimGantryArch(1, -18, 0, 9.6, 5.4, false, 0xe62e2e, 0xfdeaea);
    addSimGantryArch(1, 18, 0, 9.6, 5.4, false, 0xe62e2e, 0xfdeaea);

    // Tactical Chevron Ballistic Cover Walls around mid-arena (leaves spawn (0,12) wide open!)
    addSimCoverWall(1, -12, -12, 4.6, 0.85, 0xe62e2e, 0xfdeaea);
    addSimCoverWall(1, 12, -12, 4.6, 0.85, 0xe62e2e, 0xfdeaea);
    addSimCoverWall(1, -12, 16, 4.6, 0.85, 0xe62e2e, 0xfdeaea);
    addSimCoverWall(1, 12, 16, 4.6, 0.85, 0xe62e2e, 0xfdeaea);
    addSimCoverWall(1, -14, -4, 0.9, 4.2, 0xe62e2e, theme.accentHex);
    addSimCoverWall(1, 14, 4, 0.9, 4.2, 0xe62e2e, theme.accentHex);

    // Tactical Supply Crate Stacks & Outer Relay Pylons
    [
      [-38, -8],
      [38, 8],
      [-8, -40],
      [8, 42],
    ].forEach(([cx, cz]) => {
      addSimBlock(1, cx, 0.8, cz, 2.2, 1.6, 2.2, simCrateMat, true, 0xe62e2e, 0.9);
      addSimBlock(1, cx + 1.8, 0.55, cz + 0.5, 1.3, 1.1, 1.3, simCrateMat, true, 0xfdeaea, 0.65);
    });
  }

  // =========================================================================
  // MAP 2: TOXIC REACTOR YARD — CONTAINMENT RING SIMULATION
  // =========================================================================
  {
    const stage: MapStage = 2;
    const g2 = mapGroups[2];
    const theme = SECTOR_SIM_THEMES[2];
    const { laneMat } = buildSimArenaFoundation(stage, 52.5, 22);

    // Concentric Ring Highway (inner & outer glowing vector rings + cardinal spokes)
    const ringInner = new THREE.Mesh(
      new THREE.RingGeometry(15.5, 21.5, 32),
      new THREE.MeshStandardMaterial({ color: 0x1a120b, roughness: 0.58, metalness: 0.35 })
    );
    ringInner.rotation.x = -Math.PI / 2;
    ringInner.position.y = 0.03;
    const ringEdge1 = new THREE.Mesh(
      new THREE.RingGeometry(15.2, 15.65, 32),
      new THREE.MeshBasicMaterial({ color: 0xe62e2e, side: THREE.DoubleSide })
    );
    ringEdge1.rotation.x = -Math.PI / 2;
    ringEdge1.position.y = 0.045;
    const ringEdge2 = new THREE.Mesh(
      new THREE.RingGeometry(21.35, 21.8, 32),
      new THREE.MeshBasicMaterial({ color: theme.accentHex, side: THREE.DoubleSide })
    );
    ringEdge2.rotation.x = -Math.PI / 2;
    ringEdge2.position.y = 0.045;
    g2.add(ringInner, ringEdge1, ringEdge2);

    // Cardinal approach lanes
    const laneNS = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 102), laneMat);
    laneNS.rotation.x = -Math.PI / 2;
    laneNS.position.y = 0.025;
    const laneEW = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 102), laneMat);
    laneEW.rotation.x = -Math.PI / 2;
    laneEW.rotation.z = Math.PI / 2;
    laneEW.position.y = 0.032;
    g2.add(laneNS, laneEW);

    // Central Octagonal Reactor Core + Spinning `reactorRingGroup` / `reactorRings`
    addSimBlock(2, 0, 0.5, 0, 5.2, 1.0, 5.2, obsidianTrimMat, true, theme.accentHex, 0.95);
    const coreColumn = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.7, 9.5, 8),
      new THREE.MeshStandardMaterial({
        color: 0xeab308,
        emissive: 0xeab308,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    coreColumn.position.set(0, 5.2, 0);
    const coreWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.CylinderGeometry(2.05, 2.25, 10.2, 8)),
      getEdgeLineMat(0xe62e2e, 0.92)
    );
    coreWire.position.set(0, 5.4, 0);
    g2.add(coreColumn, coreWire);
    obstacles.push({ minX: -2.2, maxX: 2.2, minZ: -2.2, maxZ: 2.2, minY: 0, maxY: 10, mapStage: 2 });

    reactorRingGroup.position.set(0, 5.2, 0);
    const rColors = [0xe62e2e, 0xeab308, 0xfdeaea];
    for (let i = 0; i < 3; i++) {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(3.2 + i * 0.72, 0.11, 8, 24),
        new THREE.MeshBasicMaterial({ color: rColors[i] })
      );
      rMesh.rotation.set(i * 0.7, i * 0.9, 0);
      reactorRingGroup.add(rMesh);
      reactorRings.push(rMesh);
    }
    g2.add(reactorRingGroup);
    registerFlickerLight(2, 0, 6.2, 0, 0xeab308, 28, 1.85, 'amber', 5.2, { isBeacon: true });
    trapExclCircles.push({ stage: 2, x: 0, z: 0, r: 6.4 });

    // Containment Capacitor Cover & Radial Conduit Arches
    addSimGantryArch(2, 0, 26, 9.2, 5.5, true, 0xe62e2e, theme.accentHex);
    addSimGantryArch(2, 0, -26, 9.2, 5.5, true, 0xe62e2e, theme.accentHex);
    [
      [-12, -12, 3.8, 1.1],
      [12, -12, 3.8, 1.1],
      [-12, 12, 3.8, 1.1],
      [12, 12, 3.8, 1.1],
      [-23, -8, 1.1, 4.2],
      [23, 8, 1.1, 4.2],
      [-8, 36, 4.6, 1.0],
      [8, -36, 4.6, 1.0],
    ].forEach(([cx, cz, cw, cd]) => {
      addSimCoverWall(2, cx, cz, cw, cd, 0xe62e2e, theme.accentHex);
    });

    // 4 Corner Containment Silhouette Silos (wireframe cylinders)
    [
      [-44, -44],
      [44, -44],
      [-44, 44],
      [44, 44],
    ].forEach(([sx, sz]) => {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 11, 10), obsidianTrimMat);
      silo.position.set(sx, 5.5, sz);
      const sWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.CylinderGeometry(3.26, 3.86, 11.05, 10)),
        getEdgeLineMat(theme.accentHex, 0.8)
      );
      sWire.position.set(sx, 5.5, sz);
      g2.add(silo, sWire);
      obstacles.push({ minX: sx - 3.8, maxX: sx + 3.8, minZ: sz - 3.8, maxZ: sz + 3.8, minY: 0, maxY: 11, mapStage: 2 });
      trapExclCircles.push({ stage: 2, x: sx, z: sz, r: 5.0 });
    });
  }

  // =========================================================================
  // MAP 3: BIO-RESEARCH CITADEL — HELIX TELEMETRY GRID
  // =========================================================================
  {
    const stage: MapStage = 3;
    const g3 = mapGroups[3];
    const theme = SECTOR_SIM_THEMES[3];
    const { laneMat } = buildSimArenaFoundation(stage, 52.5, 22);

    // Cross-axis Optic Telemetry Corridors
    const laneNS = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 104), laneMat);
    laneNS.rotation.x = -Math.PI / 2;
    laneNS.position.y = 0.03;
    const laneEW = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 104), laneMat);
    laneEW.rotation.x = -Math.PI / 2;
    laneEW.rotation.z = Math.PI / 2;
    laneEW.position.y = 0.04;
    g3.add(laneNS, laneEW);

    // Central Towering Double-Helix Wireframe Spire (`dnaGroup`)
    addSimBlock(3, 0, 0.4, 0, 4.8, 0.8, 4.8, obsidianTrimMat, true, theme.accentHex, 0.95);
    dnaGroup.position.set(0, 1.0, 0);
    const strandAMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const strandBMat = new THREE.MeshBasicMaterial({ color: 0xe62e2e });
    const rungMat = new THREE.MeshBasicMaterial({ color: 0xfdeaea });
    const nodeGeo = new THREE.OctahedronGeometry(0.32, 0);
    for (let i = 0; i < 16; i++) {
      const y = i * 0.65;
      const ang = i * 0.52;
      const rx = Math.cos(ang) * 1.45;
      const rz = Math.sin(ang) * 1.45;
      const nA = new THREE.Mesh(nodeGeo, strandAMat);
      nA.position.set(rx, y, rz);
      const nB = new THREE.Mesh(nodeGeo, strandBMat);
      nB.position.set(-rx, y, -rz);
      const rung = new THREE.Mesh(getBoxGeo(2.8, 0.08, 0.08), rungMat);
      rung.position.set(0, y, 0);
      rung.rotation.y = -ang;
      dnaGroup.add(nA, nB, rung);
    }
    const dnaCage = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.CylinderGeometry(2.15, 2.15, 11.2, 8)),
      getEdgeLineMat(0x38bdf8, 0.62)
    );
    dnaCage.position.set(0, 5.4, 0);
    dnaGroup.add(dnaCage);
    g3.add(dnaGroup);
    obstacles.push({ minX: -2.4, maxX: 2.4, minZ: -2.4, maxZ: 2.4, minY: 0, maxY: 11, mapStage: 3 });
    registerFlickerLight(3, 0, 6.4, 0, 0x38bdf8, 28, 1.85, 'cyan', 5.0, { isBeacon: true });
    trapExclCircles.push({ stage: 3, x: 0, z: 0, r: 6.2 });

    // Clean Optic Gantry Arches along all 4 telemetry arms
    addSimGantryArch(3, 0, -21, 9.6, 5.6, true, 0x38bdf8, 0xe62e2e);
    addSimGantryArch(3, 0, 21, 9.6, 5.6, true, 0x38bdf8, 0xe62e2e);
    addSimGantryArch(3, -18, 0, 9.6, 5.6, false, 0x38bdf8, 0xe62e2e);
    addSimGantryArch(3, 18, 0, 9.6, 5.6, false, 0x38bdf8, 0xe62e2e);

    // Specimen Containment Pods & Telemetry Consoles (mid-ring cover)
    [
      [-13, -13],
      [13, -13],
      [-13, 15],
      [13, 15],
    ].forEach(([px, pz]) => {
      addSimBlock(3, px, 1.35, pz, 2.2, 2.7, 2.2, obsidianTrimMat, true, 0x38bdf8, 0.9);
      const glassCore = new THREE.Mesh(getBoxGeo(1.4, 1.8, 1.4), simGlassMat);
      glassCore.position.set(px, 1.4, pz);
      g3.add(glassCore);
    });
    addSimCoverWall(3, -24, -10, 4.4, 0.85, 0xe62e2e, 0x38bdf8);
    addSimCoverWall(3, 24, 10, 4.4, 0.85, 0xe62e2e, 0x38bdf8);
    addSimCoverWall(3, -11, 32, 4.4, 0.85, 0x38bdf8, 0xe62e2e);
    addSimCoverWall(3, 11, -32, 4.4, 0.85, 0x38bdf8, 0xe62e2e);
  }

  // =========================================================================
  // MAP 4: OBSIDIAN RIFT NEXUS — FRACTURED FAULT-LINE MATRIX
  // =========================================================================
  {
    const stage: MapStage = 4;
    const g4 = mapGroups[4];
    const theme = SECTOR_SIM_THEMES[4];
    const { laneMat } = buildSimArenaFoundation(stage, 52.5, 22);

    // Glowing Crimson-Ember Fault-Line Trenches + Luminous Vector Bridge Causeways
    const faultMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.72 });
    const faultGlowNS = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 102), faultMat);
    faultGlowNS.rotation.x = -Math.PI / 2;
    faultGlowNS.position.set(-16, 0.028, 0);
    const faultGlowNS2 = faultGlowNS.clone();
    faultGlowNS2.position.set(16, 0.028, 0);
    g4.add(faultGlowNS, faultGlowNS2);

    // Wide Luminous Vector Causeways bridging the fault lines cleanly
    const laneNS = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 104), laneMat);
    laneNS.rotation.x = -Math.PI / 2;
    laneNS.position.y = 0.04;
    const laneEW = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 104), laneMat);
    laneEW.rotation.x = -Math.PI / 2;
    laneEW.rotation.z = Math.PI / 2;
    laneEW.position.y = 0.048;
    g4.add(laneNS, laneEW);

    // Central Levitating Spinning Rift Singularity (`riftGroup` / `riftRings`)
    addSimBlock(4, 0, 0.45, 0, 4.6, 0.9, 4.6, obsidianTrimMat, true, 0xf97316, 0.95);
    riftGroup.position.set(0, 5.2, 0);
    const riftCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.55, 0),
      new THREE.MeshStandardMaterial({
        color: 0xe62e2e,
        emissive: 0xf97316,
        emissiveIntensity: 1.05,
        roughness: 0.18,
        metalness: 0.6,
      })
    );
    const riftCage = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.05, 0)),
      getEdgeLineMat(0xfdeaea, 0.9)
    );
    riftGroup.add(riftCore, riftCage);

    const riftRingColors = [0xff3324, 0xf97316, 0xfacc15];
    for (let i = 0; i < 3; i++) {
      const rr = new THREE.Mesh(
        new THREE.TorusGeometry(2.8 + i * 0.72, 0.1, 8, 22),
        new THREE.MeshBasicMaterial({ color: riftRingColors[i] })
      );
      rr.rotation.set(0.6 * i, 1.1 * i, 0.3 * i);
      riftGroup.add(rr);
      riftRings.push(rr);
    }
    g4.add(riftGroup);
    obstacles.push({ minX: -2.3, maxX: 2.3, minZ: -2.3, maxZ: 2.3, minY: 0, maxY: 6, mapStage: 4 });
    registerFlickerLight(4, 0, 5.8, 0, 0xf97316, 30, 1.9, 'red', 5.2, { isFire: true });
    trapExclCircles.push({ stage: 4, x: 0, z: 0, r: 6.2 });

    // Jagged Faceted Obsidian-Wireframe Monolith Shards as tactical cover
    [
      [-11, -11, 2.4, 3.8],
      [11, -11, 2.4, 3.8],
      [-11, 16, 2.2, 3.2],
      [11, 16, 2.2, 3.2],
      [-26, -12, 2.6, 4.4],
      [26, 12, 2.6, 4.4],
      [-10, 34, 4.8, 1.3],
      [10, -34, 4.8, 1.3],
    ].forEach(([sx, sz, sw, sh]) => {
      addSimBlock(4, sx, sh / 2, sz, sw, sh, sw * 0.85, obsidianTrimMat, true, theme.accentHex, 0.92);
    });
    addSimGantryArch(4, -16, 0, 9.4, 5.8, false, 0xe62e2e, 0xf97316);
    addSimGantryArch(4, 16, 0, 9.4, 5.8, false, 0xe62e2e, 0xf97316);
  }

  // =========================================================================
  // MAP 5: CRYO SPIRE OUTPOST — ZERO-KELVIN VECTOR GRID (Cardinal Bastion Layout)
  // =========================================================================
  {
    const stage: MapStage = 5;
    const g5 = mapGroups[5];
    const theme = SECTOR_SIM_THEMES[5];
    const { laneMat } = buildSimArenaFoundation(stage, 52.5, 22);

    // Diagonal & Cardinal Zero-Kelvin Vector Lanes
    const laneNS = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 102), laneMat);
    laneNS.rotation.x = -Math.PI / 2;
    laneNS.position.y = 0.03;
    const laneEW = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 102), laneMat);
    laneEW.rotation.x = -Math.PI / 2;
    laneEW.rotation.z = Math.PI / 2;
    laneEW.position.y = 0.04;
    g5.add(laneNS, laneEW);

    // Central Levitating Cryo Crystalline Spire (`cryoGroup` / `cryoRings`)
    addSimBlock(5, 0, 0.45, 0, 4.4, 0.9, 4.4, obsidianTrimMat, true, 0x7dd3fc, 0.95);
    cryoGroup.position.set(0, 5.4, 0);
    const cryoCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.75, 0),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.9,
        roughness: 0.14,
        metalness: 0.45,
      })
    );
    cryoCore.scale.set(0.85, 1.55, 0.85);
    const cryoWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(2.1, 0)),
      getEdgeLineMat(0xe62e2e, 0.88)
    );
    cryoWire.scale.set(0.85, 1.55, 0.85);
    cryoGroup.add(cryoCore, cryoWire);

    const cryoRingCols = [0x7dd3fc, 0xe62e2e, 0xe0f2fe];
    for (let i = 0; i < 3; i++) {
      const cr = new THREE.Mesh(
        new THREE.TorusGeometry(2.6 + i * 0.78, 0.09, 6, 6),
        new THREE.MeshBasicMaterial({ color: cryoRingCols[i] })
      );
      cr.rotation.set(Math.PI / 2 + i * 0.45, i * 0.7, 0);
      cryoGroup.add(cr);
      cryoRings.push(cr);
    }
    g5.add(cryoGroup);
    obstacles.push({ minX: -2.2, maxX: 2.2, minZ: -2.2, maxZ: 2.2, minY: 0, maxY: 6, mapStage: 5 });
    registerFlickerLight(5, 0, 6.0, 0, 0x7dd3fc, 28, 1.8, 'cyan', 5.0, { isBeacon: true });
    trapExclCircles.push({ stage: 5, x: 0, z: 0, r: 6.2 });

    // Faceted Cryo Barricades & Corner Relay Spires (since Bunkers sit on N/S/E/W cardinals!)
    [
      [-14, -14],
      [14, -14],
      [-14, 14],
      [14, 14],
    ].forEach(([cx, cz]) => {
      addSimCoverWall(5, cx, cz, 4.4, 1.0, 0x7dd3fc, 0xe62e2e);
    });
    [
      [-40, -40],
      [40, -40],
      [-40, 40],
      [40, 40],
    ].forEach(([sx, sz]) => {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9.5, 6), obsidianTrimMat);
      spire.position.set(sx, 4.75, sz);
      const sWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.ConeGeometry(2.66, 9.6, 6)),
        getEdgeLineMat(theme.accentHex, 0.9)
      );
      sWire.position.set(sx, 4.75, sz);
      g5.add(spire, sWire);
      obstacles.push({ minX: sx - 2.6, maxX: sx + 2.6, minZ: sz - 2.6, maxZ: sz + 2.6, minY: 0, maxY: 9.5, mapStage: 5 });
      trapExclCircles.push({ stage: 5, x: sx, z: sz, r: 4.0 });
    });
    addSimGantryArch(5, 0, -20, 9.4, 5.5, true, 0x7dd3fc, 0xe62e2e);
    addSimGantryArch(5, 0, 22, 9.4, 5.5, true, 0x7dd3fc, 0xe62e2e);
  }

  // =========================================================================
  // MAP 6: ASTRAL VOID SANCTUARY — DUAL-BOSS ORBIT MATRIX
  // =========================================================================
  {
    const stage: MapStage = 6;
    const g6 = mapGroups[6];
    const theme = SECTOR_SIM_THEMES[6];
    const { laneMat } = buildSimArenaFoundation(stage, 52.5, 22);

    // Grand Circular Boss Crucible Floor Ring + Radial Vector Aisles
    const crucibleRing = new THREE.Mesh(
      new THREE.RingGeometry(12.5, 24.5, 36),
      new THREE.MeshStandardMaterial({ color: 0x160a22, roughness: 0.55, metalness: 0.42 })
    );
    crucibleRing.rotation.x = -Math.PI / 2;
    crucibleRing.position.y = 0.03;
    const cEdgeA = new THREE.Mesh(
      new THREE.RingGeometry(12.2, 12.6, 36),
      new THREE.MeshBasicMaterial({ color: 0xe62e2e, side: THREE.DoubleSide })
    );
    cEdgeA.rotation.x = -Math.PI / 2;
    cEdgeA.position.y = 0.045;
    const cEdgeB = new THREE.Mesh(
      new THREE.RingGeometry(24.3, 24.75, 36),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    cEdgeB.rotation.x = -Math.PI / 2;
    cEdgeB.position.y = 0.045;
    g6.add(crucibleRing, cEdgeA, cEdgeB);

    const laneNS = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 104), laneMat);
    laneNS.rotation.x = -Math.PI / 2;
    laneNS.position.y = 0.025;
    const laneEW = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 104), laneMat);
    laneEW.rotation.x = -Math.PI / 2;
    laneEW.rotation.z = Math.PI / 2;
    laneEW.position.y = 0.034;
    g6.add(laneNS, laneEW);

    // Central Nested Astrolabe Wireframe Crucible (`voidGroup` / `voidRings`)
    addSimBlock(6, 0, 0.5, 0, 4.8, 1.0, 4.8, obsidianTrimMat, true, 0xfacc15, 0.95);
    voidGroup.position.set(0, 6.2, 0);
    const voidCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.65, 1),
      new THREE.MeshStandardMaterial({
        color: 0x14081c,
        emissive: 0xc084fc,
        emissiveIntensity: 0.95,
        roughness: 0.16,
        metalness: 0.72,
      })
    );
    voidGroup.add(voidCore);
    const voidRingCols = [0xe62e2e, 0xc084fc, 0xfacc15, 0xfdeaea];
    for (let i = 0; i < 4; i++) {
      const vr = new THREE.Mesh(
        new THREE.TorusGeometry(2.65 + i * 0.85, 0.1, 8, 28),
        new THREE.MeshBasicMaterial({ color: voidRingCols[i] })
      );
      vr.rotation.set(i * 0.55, i * 0.85, i * 0.35);
      voidGroup.add(vr);
      voidRings.push(vr);
    }
    g6.add(voidGroup);
    obstacles.push({ minX: -2.4, maxX: 2.4, minZ: -2.4, maxZ: 2.4, minY: 0, maxY: 6.5, mapStage: 6 });
    registerFlickerLight(6, 0, 6.6, 0, 0xc084fc, 32, 1.95, 'purple', 5.6, { isBeacon: true });
    trapExclCircles.push({ stage: 6, x: 0, z: 0, r: 6.4 });

    // Floating Wireframe Astral Obelisks & Wide Boss-Kiting Cover
    [
      [-17, -17],
      [17, -17],
      [-17, 17],
      [17, 17],
    ].forEach(([ox, oz]) => {
      addSimBlock(6, ox, 2.6, oz, 2.0, 5.2, 2.0, obsidianTrimMat, true, 0xc084fc, 0.92);
      const obRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.65, 0.08, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      obRing.rotation.x = Math.PI / 2;
      obRing.position.set(ox, 4.4, oz);
      g6.add(obRing);
    });
    addSimCoverWall(6, -12, 28, 4.8, 0.95, 0xe62e2e, theme.accentHex);
    addSimCoverWall(6, 12, -28, 4.8, 0.95, 0xe62e2e, theme.accentHex);
    addSimGantryArch(6, 0, -24, 9.8, 6.0, true, 0xc084fc, 0xfacc15);
    addSimGantryArch(6, 0, 24, 9.8, 6.0, true, 0xc084fc, 0xfacc15);
  }

  // =========================================================================
  // MAP 7: SHATTERED FRONTIER VALLEY — MACRO-GRID HORIZON EXPANSE (228m x 228m)
  // =========================================================================
  {
    const stage: MapStage = 7;
    const g7 = mapGroups[7];
    const theme = SECTOR_SIM_THEMES[7];
    const { laneMat } = buildSimArenaFoundation(stage, 112.5, 44);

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
      map: prepTex(createSimLaneTexture('#180d0a', '#f59e0b', '#e62e2e', 14)),
      roughness: 0.56,
      metalness: 0.35,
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

    // Central Signal Obelisk Tower at (0, -4) — clear of player spawn at (0, 12)!
    addSimBlock(7, 0, 0.6, -4, 6.2, 1.2, 6.2, obsidianTrimMat, true, 0xe62e2e, 0.95);
    addSimBlock(7, 0, 8.2, -4, 2.8, 14.2, 2.8, gunmetalMat, true, theme.accentHex, 0.95);
    const topRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.14, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xe62e2e })
    );
    topRing.rotation.x = Math.PI / 2;
    topRing.position.set(0, 14.5, -4);
    const topBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    topBeacon.position.set(0, 16.5, -4);
    g7.add(topRing, topBeacon);
    registerFlickerLight(7, 0, 16.5, -4, 0xf59e0b, 42, 2.1, 'amber', 6.4, { isBeacon: true });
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

    // Overhead Macro-Grid Highway Arches & Tactical Canyon Ridge Monoliths
    addSimGantryArch(7, 0, -34, 11.4, 6.8, true, 0xe62e2e, 0xf59e0b);
    addSimGantryArch(7, 0, 34, 11.4, 6.8, true, 0xe62e2e, 0xf59e0b);
    addSimGantryArch(7, -42, 0, 11.4, 6.8, false, 0xe62e2e, 0xf59e0b);
    addSimGantryArch(7, 42, 0, 11.4, 6.8, false, 0xe62e2e, 0xf59e0b);

    [
      [-18, -18, 5.2, 1.1],
      [18, -18, 5.2, 1.1],
      [-18, 22, 5.2, 1.1],
      [18, 22, 5.2, 1.1],
      [-82, -16, 4.2, 8.0],
      [84, 14, 4.2, 8.0],
      [-16, -86, 8.0, 4.2],
      [16, 86, 8.0, 4.2],
      [-92, -88, 6.5, 6.5],
      [92, -88, 6.5, 6.5],
      [-92, 88, 6.5, 6.5],
      [92, 88, 6.5, 6.5],
    ].forEach(([rx, rz, rw, rd], idx) => {
      if (idx < 4) {
        addSimCoverWall(7, rx, rz, rw, rd, 0xe62e2e, theme.accentHex);
      } else {
        const rh = 4.6 + (idx % 3) * 2.2;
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
  const barrelBodyMat = new THREE.MeshStandardMaterial({ color: 0x260c0e, roughness: 0.36, metalness: 0.72 });
  const barrelBandMat = new THREE.MeshStandardMaterial({
    color: 0xe62e2e,
    emissive: 0xe62e2e,
    emissiveIntensity: 0.75,
    roughness: 0.28,
  });

  const jumpPadBaseGeo = new THREE.CylinderGeometry(1.55, 1.85, 0.22, 8);
  const jumpPadCoreGeo = new THREE.CylinderGeometry(1.06, 1.06, 0.26, 8);
  const jumpPadRingGeo = new THREE.TorusGeometry(1.22, 0.08, 8, 22);
  const jumpPadChevronGeo = new THREE.ConeGeometry(0.48, 0.85, 4);
  const jumpPadCoreMat = new THREE.MeshStandardMaterial({
    color: 0xe62e2e,
    emissive: 0xe62e2e,
    emissiveIntensity: 1.05,
    roughness: 0.22,
    metalness: 0.55,
  });
  const jumpPadRingMat = new THREE.MeshBasicMaterial({ color: 0xfdeaea, transparent: true, opacity: 0.86 });
  const jumpPadChevronMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 });

  const zipTowerGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.0, 8);
  const zipBeaconGeo = new THREE.OctahedronGeometry(0.36, 0);
  const zipCableMat = new THREE.MeshBasicMaterial({ color: 0xe62e2e });
  const zipAccentMat = new THREE.MeshBasicMaterial({ color: 0xfdeaea });
  const zipPulleyMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xe62e2e,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.8,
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
    const glowDot = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xff4d2e }));
    glowDot.position.set(0, 1.36, 0);
    mesh.add(body, band, cap, glowDot);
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

    const halo = createBloomHalo(BLOOM_TEXTURES.red, 3.8, 0.56);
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
      const beacon = new THREE.Mesh(zipBeaconGeo, zipCableMat);
      beacon.position.set(tx, cableY + 1.15, tz);
      const halo = createBloomHalo(BLOOM_TEXTURES.red, 3.2, 0.56);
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

  // Mystery Core Crate + Tactical Holographic Sky Beam
  const mysteryBox = new THREE.Group();
  const mCrate = new THREE.Mesh(getBoxGeo(2.2, 0.98, 1.12), simCrateMat);
  mCrate.position.y = 0.49;
  mCrate.castShadow = true;
  const mWire = new THREE.LineSegments(getBoxEdges(2.28, 1.04, 1.2), getEdgeLineMat(0xfacc15, 0.95));
  mWire.position.y = 0.5;
  const mTrim = new THREE.Mesh(getBoxGeo(2.28, 0.14, 1.2), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  mTrim.position.y = 0.98;
  const mGlowLid = new THREE.Mesh(getBoxGeo(1.7, 0.06, 0.6), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  mGlowLid.position.y = 1.04;
  const mHalo = createBloomHalo(BLOOM_TEXTURES.amber, 3.8, 0.72);
  mHalo.position.y = 1.4;
  const mysteryBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.62, 46, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.22,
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

    const accentHex = kind === 'tesla' ? 0x38bdf8 : kind === 'cryo' ? 0x67e8f9 : 0xf97316;
    const bloomTex = kind === 'flame' ? BLOOM_TEXTURES.amber : BLOOM_TEXTURES.cyan;

    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.1, 8), obsidianTrimMat);
    base.position.y = 0.05;
    const hazardRingMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.36 });
    const hazardRing = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.08, 6, 32), hazardRingMat);
    hazardRing.rotation.x = Math.PI / 2;
    hazardRing.position.y = 0.08;

    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 2.5, 8), gunmetalMat);
    pylon.position.y = 1.35;
    pylon.castShadow = true;
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 8, 16), new THREE.MeshBasicMaterial({ color: accentHex }));
    coil1.rotation.x = Math.PI / 2;
    coil1.position.y = 1.65;
    const coil2 = coil1.clone();
    coil2.scale.setScalar(0.76);
    coil2.position.y = 2.25;

    const statusLedMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), statusLedMat);
    beacon.position.y = 2.95;

    const halo = createBloomHalo(bloomTex, 3.4, 0.52);
    halo.position.y = 2.9;

    const fxGroup = new THREE.Group();
    fxGroup.visible = false;
    const ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(4.8, 0.14, 8, 32),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 1.25;
    const domeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.2, 2.4, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    domeMesh.position.y = 1.25;
    fxGroup.add(ringMesh, domeMesh);

    group.add(base, hazardRing, pylon, coil1, coil2, beacon, halo, fxGroup);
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
    fog: false,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(225, 28, 16), skyDomeMat);
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  const skyCelestialGroup = new THREE.Group();
  const sunOrbMat = new THREE.MeshBasicMaterial({ color: 0xe62e2e, fog: false });
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(5.2, 14, 14), sunOrbMat);
  const sunWire = new THREE.Mesh(
    new THREE.TorusGeometry(8.2, 0.22, 6, 24),
    new THREE.MeshBasicMaterial({ color: 0xfdeaea, fog: false, transparent: true, opacity: 0.65 })
  );
  sunWire.rotation.x = 1.1;
  const sunHalo = createBloomHalo(BLOOM_TEXTURES.red, 30, 0.72);
  sunHalo.material.fog = false;
  sunOrb.add(sunWire, sunHalo);

  const moonOrbMat = new THREE.MeshBasicMaterial({ color: 0xfdeaea, fog: false });
  const moonOrb = new THREE.Mesh(new THREE.SphereGeometry(4.0, 14, 14), moonOrbMat);
  const moonWire = new THREE.Mesh(
    new THREE.TorusGeometry(6.6, 0.18, 6, 20),
    new THREE.MeshBasicMaterial({ color: 0xe62e2e, fog: false, transparent: true, opacity: 0.75 })
  );
  moonWire.rotation.x = 0.8;
  const moonHalo = createBloomHalo(BLOOM_TEXTURES.red, 22, 0.55);
  moonHalo.material.fog = false;
  moonOrb.add(moonWire, moonHalo);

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

  // Cohesive Crimson-Obsidian Tactical Simulation palettes across all 7 sectors (bright readable PBR key lights, atmospheric dark-crimson horizon fog)
  const MAP_LIGHTING_PALETTES: Record<MapStage, MapDayNightPalette> = {
    1: {
      dayBg: 0x260c0e,
      duskBg: 0x330d10,
      nightBg: 0x120607,
      dayFog: 0.0052,
      duskFog: 0.0076,
      nightFog: 0.0108,
      dayDir: 0xfff1f2,
      duskDir: 0xfca5a5,
      nightDir: 0xe2c4c4,
      dayAmb: 0xd4b2b5,
      duskAmb: 0xb06c70,
      nightAmb: 0x6b4548,
      dayHemiSky: 0xfdeaea,
      duskHemiSky: 0xf87171,
      nightHemiSky: 0x6e2b2e,
      dayHemiGround: 0x2c1114,
      nightHemiGround: 0x140708,
      daySpore: 0xfdeaea,
      nightSpore: 0xe62e2e,
      sunColor: 0xff3b3b,
      moonColor: 0xfdeaea,
      skyTint: 0xffffff,
    },
    2: {
      dayBg: 0x22120b,
      duskBg: 0x2e140a,
      nightBg: 0x110906,
      dayFog: 0.0058,
      duskFog: 0.0082,
      nightFog: 0.0112,
      dayDir: 0xfef3c7,
      duskDir: 0xfbbf24,
      nightDir: 0xd4c49a,
      dayAmb: 0xc9b48a,
      duskAmb: 0x9c7b4a,
      nightAmb: 0x5c4b32,
      dayHemiSky: 0xfde68a,
      duskHemiSky: 0xeab308,
      nightHemiSky: 0x5c3e14,
      dayHemiGround: 0x26170b,
      nightHemiGround: 0x120a06,
      daySpore: 0xfef08a,
      nightSpore: 0xeab308,
      sunColor: 0xeab308,
      moonColor: 0xfdeaea,
      skyTint: 0xffe8c2,
    },
    3: {
      dayBg: 0x171022,
      duskBg: 0x211126,
      nightBg: 0x0d0914,
      dayFog: 0.005,
      duskFog: 0.0074,
      nightFog: 0.0102,
      dayDir: 0xf0f9ff,
      duskDir: 0xbae6fd,
      nightDir: 0x93c5fd,
      dayAmb: 0xb8c8de,
      duskAmb: 0x828ea8,
      nightAmb: 0x4b5878,
      dayHemiSky: 0xbae6fd,
      duskHemiSky: 0x38bdf8,
      nightHemiSky: 0x25486e,
      dayHemiGround: 0x1a1426,
      nightHemiGround: 0x0d0a14,
      daySpore: 0x7dd3fc,
      nightSpore: 0x38bdf8,
      sunColor: 0x38bdf8,
      moonColor: 0xe0f2fe,
      skyTint: 0xd8d8ff,
    },
    4: {
      dayBg: 0x2e0b0a,
      duskBg: 0x3b0e0a,
      nightBg: 0x140506,
      dayFog: 0.0056,
      duskFog: 0.008,
      nightFog: 0.011,
      dayDir: 0xffedd5,
      duskDir: 0xfb923c,
      nightDir: 0xfca5a5,
      dayAmb: 0xd4a498,
      duskAmb: 0xa66052,
      nightAmb: 0x63332e,
      dayHemiSky: 0xfdba74,
      duskHemiSky: 0xf97316,
      nightHemiSky: 0x7a2614,
      dayHemiGround: 0x2e0e0b,
      nightHemiGround: 0x140606,
      daySpore: 0xfdba74,
      nightSpore: 0xf97316,
      sunColor: 0xf97316,
      moonColor: 0xfca5a5,
      skyTint: 0xffd2be,
    },
    5: {
      dayBg: 0x141726,
      duskBg: 0x1c1426,
      nightBg: 0x0b0e18,
      dayFog: 0.0048,
      duskFog: 0.007,
      nightFog: 0.0098,
      dayDir: 0xf8fafc,
      duskDir: 0xbae6fd,
      nightDir: 0x93c5fd,
      dayAmb: 0xc8d8eb,
      duskAmb: 0x869ab8,
      nightAmb: 0x4b6282,
      dayHemiSky: 0xe0f2fe,
      duskHemiSky: 0x7dd3fc,
      nightHemiSky: 0x284e73,
      dayHemiGround: 0x161c2e,
      nightHemiGround: 0x0b0e18,
      daySpore: 0xe0f2fe,
      nightSpore: 0x7dd3fc,
      sunColor: 0x7dd3fc,
      moonColor: 0xf8fafc,
      skyTint: 0xd6e8ff,
    },
    6: {
      dayBg: 0x220c2c,
      duskBg: 0x2b0c2e,
      nightBg: 0x110618,
      dayFog: 0.0052,
      duskFog: 0.0074,
      nightFog: 0.0102,
      dayDir: 0xfaf5ff,
      duskDir: 0xe9d5ff,
      nightDir: 0xd8b4fe,
      dayAmb: 0xcbb4de,
      duskAmb: 0x946bb5,
      nightAmb: 0x593a75,
      dayHemiSky: 0xe9d5ff,
      duskHemiSky: 0xc084fc,
      nightHemiSky: 0x4a2070,
      dayHemiGround: 0x240e30,
      nightHemiGround: 0x110618,
      daySpore: 0xfacc15,
      nightSpore: 0xc084fc,
      sunColor: 0xc084fc,
      moonColor: 0xfacc15,
      skyTint: 0xf0ccff,
    },
    7: {
      dayBg: 0x280e0c,
      duskBg: 0x36120c,
      nightBg: 0x130707,
      dayFog: 0.0028,
      duskFog: 0.0042,
      nightFog: 0.0058,
      dayDir: 0xfffbeb,
      duskDir: 0xfdba74,
      nightDir: 0xe6c8b5,
      dayAmb: 0xd8beb4,
      duskAmb: 0xa67662,
      nightAmb: 0x61443c,
      dayHemiSky: 0xfdeaea,
      duskHemiSky: 0xf59e0b,
      nightHemiSky: 0x6e3220,
      dayHemiGround: 0x2b130e,
      nightHemiGround: 0x140908,
      daySpore: 0xfde68a,
      nightSpore: 0xf59e0b,
      sunColor: 0xf59e0b,
      moonColor: 0xfdeaea,
      skyTint: 0xffe4cc,
    },
  };

  const scratchBg = new THREE.Color(0x140808);
  const scratchDir = new THREE.Color(0xfff1f2);
  const scratchAmb = new THREE.Color(0xd4b2b5);
  const scratchHemiSky = new THREE.Color(0xfdeaea);
  const scratchHemiGround = new THREE.Color(0x240b0e);
  const scratchSpore = new THREE.Color(0xe62e2e);
  const tmpDayCol = new THREE.Color();
  const tmpDuskCol = new THREE.Color();
  const tmpNightCol = new THREE.Color();

  scene.background = scratchBg;
  const activeFog = new THREE.FogExp2(0x140808, 0.0085);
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

    // Keep sky dome centered around active player/map and softly tinted per sector
    skyDome.position.set(centerX, 0, centerZ);
    skyDomeMat.color.setHex(pal.skyTint).multiplyScalar(0.86 + nDay * 0.24 - nNight * 0.12);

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
    sunHalo.material.opacity = Math.max(0, Math.min(0.82, (sunSin + 0.18) * 1.1));

    moonOrb.position.set(centerX - sunCos * skyDist, -sunSin * skyDist * 0.68 + 14, centerZ - 48);
    moonOrb.visible = -sunSin > -0.18;
    moonOrbMat.color.setHex(pal.moonColor);
    moonHalo.material.opacity = Math.max(0, Math.min(0.68, (-sunSin + 0.18) * 1.05));

    // Strong readable PBR contrast even in dark obsidian simulation sectors
    const dayBoost = 1.08 + nDay * 0.45 - nNight * 0.14;
    const ambBoost = 1.08 + nDay * 0.48 - nNight * 0.16;
    const hemiBoost = 1.05 + nDay * 0.45 - nNight * 0.14;

    const wantsShadows = q > 0.3;
    if (renderer.shadowMap.enabled !== wantsShadows) renderer.shadowMap.enabled = wantsShadows;
    if (dirLight.castShadow !== wantsShadows) dirLight.castShadow = wantsShadows;

    dirLight.color.copy(scratchDir);
    ambientLight.color.copy(scratchAmb);
    hemiLight.color.copy(scratchHemiSky);
    hemiLight.groundColor.copy(scratchHemiGround);

    dirLight.intensity = (0.85 + q * 0.72) * dayBoost;
    ambientLight.intensity = (0.58 + q * 0.34) * ambBoost;
    hemiLight.intensity = (0.58 + q * 0.36) * hemiBoost;
    renderer.toneMappingExposure = 1.08 + nDay * 0.2 + nDusk * 0.08;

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

  ([1, 2, 3, 4, 5, 6, 7] as const).forEach((s) => {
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
    flowField.bake(obstacles, doors, houseZones, stage);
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
    doors,
    houseSpots,
    houseZones,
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
  };
}
