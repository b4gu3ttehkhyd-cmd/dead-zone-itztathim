import * as THREE from 'three';
import type { MapStage } from './config';
import {
  BLOOM_TEXTURES,
  createBloomHalo,
  createCitadelCorridorTexture,
  createCitadelFloorTexture,
  createCorrugatedMetalTexture,
  createCrateTexture,
  createCryoFloorTexture,
  createCryoRoadTexture,
  createCryoWallTexture,
  createFrontierDirtRoadTexture,
  createFrontierMeadowTexture,
  createGrassTexture,
  createGrateTexture,
  createHazardTexture,
  createHouseWallTexture,
  createIndustrialRoadTexture,
  createInteriorFloorTexture,
  createLabTileTexture,
  createNexusRoadTexture,
  createObsidianFloorTexture,
  createObsidianWallTexture,
  createReactorGroundTexture,
  createRoadTexture,
  createRoofShingleTexture,
  createSidewalkTexture,
  createStuccoWallTexture,
  createTechPanelTexture,
  createTimberPlankTexture,
  createVoidFloorTexture,
  createVoidRoadTexture,
  createVoidWallTexture,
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

    // Per-axis minimum padding ensures thin walls (e.g. 0.46m house walls) NEVER slip between grid cell centers
    // while keeping doorways and interior furniture aisles wide and navigable!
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

    // Explicitly carve walkable corridors through every doorway so houses connect cleanly in & out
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

    // If player hugs an exterior wall or crate edge, snap BFS seed ONLY to the nearest walkable cell
    // on the SAME side of any house boundary so zombies never route INTO a house when player is outside!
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
          // Disallow diagonal corner-cutting across blocked walls/doorframes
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
      // Fallback: pick nearest reachable neighbor on the SAME side of any house wall so zombies
      // pressed against an interior wall peel smoothly away from the wall toward the doorway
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

export function buildWorldMaps(scene: THREE.Scene, renderer: THREE.WebGLRenderer): WorldMaps {
  const obstacles: ObstacleBox[] = [];
  const doors: InteractiveDoor[] = [];
  const houseSpots: HouseSpawnSpot[] = [];
  const houseZones: HouseZone[] = [];
  const flickeringLights: FlickerLight[] = [];
  const reactorRings: THREE.Mesh[] = [];
  const reactorRingGroup = new THREE.Group();
  const flowField = new FlowFieldNav();

  const ambientLight = new THREE.AmbientLight(0x94a3b8, 0.55);
  const hemiLight = new THREE.HemisphereLight(0x64748b, 0x0f172a, 0.65);
  const dirLight = new THREE.DirectionalLight(0xe2e8f0, 1.15);
  dirLight.position.set(24, 46, 20);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 4;
  dirLight.shadow.camera.far = 130;
  const sSpan = 58;
  dirLight.shadow.camera.left = -sSpan;
  dirLight.shadow.camera.right = sSpan;
  dirLight.shadow.camera.top = sSpan;
  dirLight.shadow.camera.bottom = -sSpan;
  dirLight.shadow.bias = -0.0005;
  scene.add(ambientLight, hemiLight, dirLight);

  // Fixed 4-slot dynamic PointLight pool (always visible so GLSL NUM_POINT_LIGHTS never recompiles mid-game!)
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

  // Projects an angle onto a square perimeter of half-extent (squareHalf + extraOut),
  // ensuring outer rocks, cliffs, monoliths, glaciers, and trees stay strictly outside the playable arena.
  const placeOutsideSquare = (ang: number, squareHalf: number, extraOut: number): [number, number] => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const maxAbs = Math.max(Math.abs(c), Math.abs(s), 0.0001);
    const dist = (squareHalf + extraOut) / maxAbs;
    return [c * dist, s * dist];
  };

  // Shared materials
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.78 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.38, metalness: 0.82 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.86 });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x5c2b1a, roughness: 0.85, metalness: 0.35 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, metalness: 0.1 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, metalness: 0.1 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: prepTex(createSidewalkTexture()), roughness: 0.88, metalness: 0.08 });
  const grateMat = new THREE.MeshStandardMaterial({ map: prepTex(createGrateTexture()), roughness: 0.48, metalness: 0.76 });
  const techPanelCyanMat = new THREE.MeshStandardMaterial({ map: prepTex(createTechPanelTexture('#38bdf8')), roughness: 0.4, metalness: 0.5 });
  const techPanelAmberMat = new THREE.MeshStandardMaterial({ map: prepTex(createTechPanelTexture('#f59e0b')), roughness: 0.4, metalness: 0.5 });
  const cautionOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.12 });
  const woodTrimMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });
  const crateMat = new THREE.MeshStandardMaterial({ map: prepTex(createCrateTexture()), roughness: 0.82 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: prepTex(createHazardTexture()), roughness: 0.55, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.12,
    metalness: 0.4,
    transparent: true,
    opacity: 0.36,
  });

  const addBlock = (
    stage: MapStage,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    castShadow = h > 1.65
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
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
      });
    }
    return mesh;
  };

  const addDoor = (
    stage: MapStage,
    cx: number,
    cz: number,
    doorW: number,
    doorH: number,
    isNS: boolean,
    name: string,
    accentHex: number,
    defaultColor = 0x78350f
  ) => {
    const pivot = new THREE.Group();
    const hingeX = isNS ? cx - doorW / 2 : cx;
    const hingeZ = isNS ? cz : cz - doorW / 2;
    pivot.position.set(hingeX, 0, hingeZ);

    const panelMat = new THREE.MeshStandardMaterial({
      color: defaultColor,
      roughness: stage === 3 ? 0.3 : 0.6,
      metalness: stage === 1 ? 0.3 : 0.72,
    });
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(isNS ? doorW : 0.22, doorH, isNS ? 0.22 : doorW),
      panelMat
    );
    panel.position.set(isNS ? doorW / 2 : 0, doorH / 2, isNS ? 0 : doorW / 2);
    panel.castShadow = true;
    panel.receiveShadow = true;
    pivot.add(panel);

    // Reinforced cross-bars & handle
    const bar1 = new THREE.Mesh(
      new THREE.BoxGeometry(isNS ? doorW * 0.88 : 0.28, 0.14, isNS ? 0.28 : doorW * 0.88),
      darkMetalMat
    );
    bar1.position.set(isNS ? doorW / 2 : 0, doorH * 0.34, isNS ? 0 : doorW / 2);
    const bar2 = bar1.clone();
    bar2.position.y = doorH * 0.68;

    const accentStrip = new THREE.Mesh(
      new THREE.BoxGeometry(isNS ? doorW * 0.76 : 0.29, 0.08, isNS ? 0.29 : doorW * 0.76),
      new THREE.MeshBasicMaterial({ color: accentHex })
    );
    accentStrip.position.set(isNS ? doorW / 2 : 0, doorH * 0.52, isNS ? 0 : doorW / 2);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(isNS ? 0.18 : 0.36, 0.1, isNS ? 0.36 : 0.18),
      steelMat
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

  // Helper: build wall with a genuine shoot-through framed window opening in the middle
  const buildWindowWall = (
    stage: MapStage,
    wx: number,
    wz: number,
    span: number,
    h: number,
    t: number,
    isNS: boolean,
    wallMat: THREE.Material,
    trimMat: THREE.Material,
    winGlassMat: THREE.Material
  ) => {
    const winW = Math.min(3.0, span * 0.32);
    const sillH = 1.32;
    const winH = 1.28;
    const topH = h - (sillH + winH);
    const sideW = (span - winW) / 2;

    if (isNS) {
      addBlock(stage, wx - winW / 2 - sideW / 2, h / 2, wz, sideW, h, t, wallMat, true);
      addBlock(stage, wx + winW / 2 + sideW / 2, h / 2, wz, sideW, h, t, wallMat, true);
      addBlock(stage, wx, sillH / 2, wz, winW, sillH, t, wallMat, true);
      addBlock(stage, wx, sillH + winH + topH / 2, wz, winW, topH, t, wallMat, true);
      // Stone sill + lintel
      addBlock(stage, wx, sillH + 0.04, wz, winW + 0.36, 0.14, t + 0.22, trimMat, false, false);
      addBlock(stage, wx, sillH + winH + 0.06, wz, winW + 0.42, 0.18, t + 0.24, trimMat, false, false);
      // Side shutters & edge glass panes (center remains open so bullets pass cleanly)
      addBlock(stage, wx - winW / 2 + 0.22, sillH + winH / 2, wz, 0.38, winH - 0.1, 0.08, winGlassMat, false, false);
      addBlock(stage, wx + winW / 2 - 0.22, sillH + winH / 2, wz, 0.38, winH - 0.1, 0.08, winGlassMat, false, false);
      addBlock(stage, wx - winW / 2 - 0.25, sillH + winH / 2, wz, 0.42, winH, t + 0.14, trimMat, false, false);
      addBlock(stage, wx + winW / 2 + 0.25, sillH + winH / 2, wz, 0.42, winH, t + 0.14, trimMat, false, false);
    } else {
      addBlock(stage, wx, h / 2, wz - winW / 2 - sideW / 2, t, h, sideW, wallMat, true);
      addBlock(stage, wx, h / 2, wz + winW / 2 + sideW / 2, t, h, sideW, wallMat, true);
      addBlock(stage, wx, sillH / 2, wz, t, sillH, winW, wallMat, true);
      addBlock(stage, wx, sillH + winH + topH / 2, wz, t, topH, winW, wallMat, true);
      addBlock(stage, wx, sillH + 0.04, wz, t + 0.22, 0.14, winW + 0.36, trimMat, false, false);
      addBlock(stage, wx, sillH + winH + 0.06, wz, t + 0.24, 0.18, winW + 0.42, trimMat, false, false);
      addBlock(stage, wx, sillH + winH / 2, wz - winW / 2 + 0.22, 0.08, winH - 0.1, 0.38, winGlassMat, false, false);
      addBlock(stage, wx, sillH + winH / 2, wz + winW / 2 - 0.22, 0.08, winH - 0.1, 0.38, winGlassMat, false, false);
      addBlock(stage, wx, sillH + winH / 2, wz - winW / 2 - 0.25, t + 0.14, winH, 0.42, trimMat, false, false);
      addBlock(stage, wx, sillH + winH / 2, wz + winW / 2 + 0.25, t + 0.14, winH, 0.42, trimMat, false, false);
    }
  };

  // Helper: build a doorway wall + porch canopy + steps + lantern
  const buildDoorWall = (
    stage: MapStage,
    name: string,
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    t: number,
    side: 'N' | 'S' | 'E' | 'W',
    wallMat: THREE.Material,
    awningMat: THREE.Material,
    accentHex: number,
    haloTex: THREE.Texture,
    defaultDoorColor: number
  ) => {
    const isNS = side === 'N' || side === 'S';
    const span = isNS ? w : d;
    const doorW = 2.85;
    const doorH = 3.15;
    const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
    const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;
    const outX = side === 'E' ? 1 : side === 'W' ? -1 : 0;
    const outZ = side === 'S' ? 1 : side === 'N' ? -1 : 0;
    const seg = (span - doorW) / 2;

    if (isNS) {
      addBlock(stage, cx - doorW / 2 - seg / 2, h / 2, wz, seg, h, t, wallMat, true);
      addBlock(stage, cx + doorW / 2 + seg / 2, h / 2, wz, seg, h, t, wallMat, true);
      addBlock(stage, cx, doorH + (h - doorH) / 2, wz, doorW, h - doorH, t, wallMat, false);
      // Frame posts + awning + entry step
      addBlock(stage, cx - doorW / 2 - 0.08, doorH / 2, wz, 0.16, doorH, t + 0.16, darkMetalMat, false, false);
      addBlock(stage, cx + doorW / 2 + 0.08, doorH / 2, wz, 0.16, doorH, t + 0.16, darkMetalMat, false, false);
      addBlock(stage, cx, doorH + 0.3, wz + outZ * 0.95, doorW + 1.2, 0.16, 1.8, awningMat, false, true);
      addBlock(stage, cx, 0.09, wz + outZ * 0.85, doorW + 0.6, 0.18, 1.4, concreteMat, false, false);
    } else {
      addBlock(stage, wx, h / 2, cz - doorW / 2 - seg / 2, t, h, seg, wallMat, true);
      addBlock(stage, wx, h / 2, cz + doorW / 2 + seg / 2, t, h, seg, wallMat, true);
      addBlock(stage, wx, doorH + (h - doorH) / 2, cz, t, h - doorH, doorW, wallMat, false);
      addBlock(stage, wx, doorH / 2, cz - doorW / 2 - 0.08, t + 0.16, doorH, 0.16, darkMetalMat, false, false);
      addBlock(stage, wx, doorH / 2, cz + doorW / 2 + 0.08, t + 0.16, doorH, 0.16, darkMetalMat, false, false);
      addBlock(stage, wx + outX * 0.95, doorH + 0.3, cz, 1.8, 0.16, doorW + 1.2, awningMat, false, true);
      addBlock(stage, wx + outX * 0.85, 0.09, cz, 1.4, 0.18, doorW + 0.6, concreteMat, false, false);
    }

    // Illuminated beacon strip + porch lantern halo
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(isNS ? doorW + 0.3 : 0.22, 0.12, isNS ? 0.22 : doorW + 0.3),
      new THREE.MeshBasicMaterial({ color: accentHex })
    );
    strip.position.set(wx + outX * 0.25, doorH + 0.15, wz + outZ * 0.25);
    mapGroups[stage].add(strip);

    const lanternHalo = createBloomHalo(haloTex, 2.2, 0.65);
    lanternHalo.position.set(wx + outX * 0.55, doorH + 0.1, wz + outZ * 0.55);
    mapGroups[stage].add(lanternHalo);

    addDoor(stage, wx, wz, doorW, doorH, isNS, name, accentHex, defaultDoorColor);
  };

  // =========================================================================
  // MAP 1: MILITARY OUTPOST (Waves 1–10)
  // =========================================================================
  {
    const g1 = mapGroups[1];

    // Extended outer forest floor & playable grass terrain + intersecting asphalt roads
    const outerGrassTex = prepTex(createGrassTexture());
    const outerTerrain = new THREE.Mesh(
      new THREE.PlaneGeometry(290, 290),
      new THREE.MeshStandardMaterial({ color: 0x0e1810, roughness: 0.98 })
    );
    outerTerrain.rotation.x = -Math.PI / 2;
    outerTerrain.position.y = -0.05;
    g1.add(outerTerrain);

    const grassFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(124, 124),
      new THREE.MeshStandardMaterial({ map: outerGrassTex, roughness: 0.96 })
    );
    grassFloor.rotation.x = -Math.PI / 2;
    grassFloor.receiveShadow = true;
    g1.add(grassFloor);

    const roadMatNS = new THREE.MeshStandardMaterial({ map: prepTex(createRoadTexture()), roughness: 0.85 });
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 108), roadMatNS);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.y = 0.03;
    roadNS.receiveShadow = true;

    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 108), roadMatNS);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.rotation.z = Math.PI / 2;
    roadEW.position.y = 0.04;
    roadEW.receiveShadow = true;
    g1.add(roadNS, roadEW);

    // Concrete Sidewalk Curbs + Zebra Crosswalks + Storm Drain Grates
    [
      [5.35, -30, 1.5, 44],
      [-5.35, -30, 1.5, 44],
      [5.35, 30, 1.5, 44],
      [-5.35, 30, 1.5, 44],
      [-30, 5.35, 44, 1.5],
      [-30, -5.35, 44, 1.5],
      [30, 5.35, 44, 1.5],
      [30, -5.35, 44, 1.5],
    ].forEach(([sx, sz, sw, sd]) => {
      addBlock(1, sx, 0.055, sz, sw, 0.11, sd, sidewalkMat, false, false);
    });

    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
    [-6.3, 6.3].forEach((offset) => {
      for (let k = -3; k <= 3; k++) {
        addBlock(1, k * 1.12, 0.048, offset, 0.56, 0.015, 1.85, stripeMat, false, false);
        addBlock(1, offset, 0.048, k * 1.12, 1.85, 0.015, 0.56, stripeMat, false, false);
      }
    });

    [
      [-3.8, -10.5],
      [3.8, 10.5],
      [-10.5, 3.8],
      [10.5, -3.8],
      [-3.8, -32],
      [3.8, 32],
    ].forEach(([gx, gz]) => {
      const grate = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), grateMat);
      grate.rotation.x = -Math.PI / 2;
      grate.position.set(gx, 0.052, gz);
      g1.add(grate);
    });

    // Sky Starfield + Crimson Blood Moon with Bloom Halo
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = 0.18 + Math.random() * 1.1;
      const r = 115;
      starPos[i * 3] = Math.cos(th) * Math.cos(ph) * r;
      starPos[i * 3 + 1] = Math.sin(ph) * r + 15;
      starPos[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    g1.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.55, transparent: true, opacity: 0.8 })));

    const moon = new THREE.Mesh(new THREE.SphereGeometry(7.2, 20, 20), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
    moon.position.set(-48, 56, -72);
    const moonHalo = createBloomHalo(BLOOM_TEXTURES.red, 34, 0.72);
    moonHalo.position.copy(moon.position);
    g1.add(moon, moonHalo);

    // Detailed Enterable Houses
    const woodFloor = new THREE.MeshStandardMaterial({ map: createInteriorFloorTexture('#3b2818', '#2a1c10'), roughness: 0.82 });
    const clinicFloor = new THREE.MeshStandardMaterial({ map: createInteriorFloorTexture('#475569', '#334155'), roughness: 0.7 });
    const roofShingle = new THREE.MeshStandardMaterial({ map: createRoofShingleTexture('#1e293b'), roughness: 0.86 });
    const brickSlate = new THREE.MeshStandardMaterial({ map: createHouseWallTexture('#475569', '#1e293b'), roughness: 0.85 });
    const brickWarm = new THREE.MeshStandardMaterial({ map: createHouseWallTexture('#6b4f3a', '#291d15'), roughness: 0.85 });
    const brickOlive = new THREE.MeshStandardMaterial({ map: createHouseWallTexture('#4b5842', '#1f261b'), roughness: 0.85 });
    const brickRed = new THREE.MeshStandardMaterial({ map: createHouseWallTexture('#7c3f38', '#2e1512'), roughness: 0.85 });

    const buildOutpostHouse = (
      name: string,
      cx: number,
      cz: number,
      w: number,
      d: number,
      h: number,
      doorSides: Array<'N' | 'S' | 'E' | 'W'>,
      wallMat: THREE.Material,
      floorMat: THREE.Material,
      accentHex: number,
      theme: 'clinic' | 'armory' | 'warehouse' | 'safehouse'
    ) => {
      const t = 0.45;
      houseSpots.push({ x: cx, z: cz, mapStage: 1, name });
      houseZones.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, mapStage: 1, name });
      addBlock(1, cx, 0.06, cz, w - 0.25, 0.12, d - 0.25, floorMat, false, false);

      // Corner stone quoins
      [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [-w / 2, d / 2],
        [w / 2, d / 2],
      ].forEach(([qx, qz]) => {
        addBlock(1, cx + qx, h / 2, cz + qz, 0.62, h + 0.1, 0.62, stoneMat, false, true);
      });

      const sides: Array<'N' | 'S' | 'E' | 'W'> = ['N', 'S', 'E', 'W'];
      for (const side of sides) {
        const isNS = side === 'N' || side === 'S';
        const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
        const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;
        if (doorSides.includes(side)) {
          buildDoorWall(1, name, cx, cz, w, d, h, t, side, wallMat, roofShingle, accentHex, BLOOM_TEXTURES.amber, 0x78350f);
        } else {
          buildWindowWall(1, wx, wz, isNS ? w : d, h, t, isNS, wallMat, woodTrimMat, glassMat);
        }
      }

      // Eaves trim + roof fascia + pitched shingle roof + brick chimney + rooftop comms mast
      addBlock(1, cx, h + 0.08, cz, w + 0.9, 0.22, d + 0.9, darkMetalMat, false, true);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.1, 4), roofShingle);
      roof.position.set(cx, h + 1.65, cz);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      roof.receiveShadow = true;
      g1.add(roof);

      addBlock(1, cx + w * 0.24, h + 2.1, cz - d * 0.18, 1.15, 2.4, 1.15, brickRed, false, true);
      addBlock(1, cx + w * 0.24, h + 3.38, cz - d * 0.18, 1.38, 0.22, 1.38, stoneMat, false, false);
      const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 2.6, 6), steelMat);
      antMast.position.set(cx - w * 0.22, h + 2.7, cz + d * 0.16);
      const antCross = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.05), steelMat);
      antCross.position.set(cx - w * 0.22, h + 3.65, cz + d * 0.16);
      g1.add(antMast, antCross);

      // Exterior roof HVAC unit + downspout corner pipes
      addBlock(1, cx - w * 0.28, h + 1.35, cz - d * 0.22, 1.2, 0.72, 1.0, steelMat, false, false);
      [-w / 2 - 0.16, w / 2 + 0.16].forEach((pxOff) => {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, h, 6), darkMetalMat);
        pipe.position.set(cx + pxOff, h / 2, cz + d / 2 - 0.35);
        g1.add(pipe);
      });

      // Interior ceiling lamp fixture + bright warm house lighting
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), darkMetalMat);
      rod.position.set(cx, h - 0.21, cz);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.24, 10, 1, true), darkMetalMat);
      shade.position.set(cx, h - 0.44, cz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
      bulb.position.set(cx, h - 0.52, cz);
      const bulbHalo = createBloomHalo(BLOOM_TEXTURES.amber, 3.4, 0.72);
      bulbHalo.position.set(cx, h - 0.55, cz);
      g1.add(rod, shade, bulb, bulbHalo);
      flickeringLights.push({
        x: cx,
        y: h - 0.85,
        z: cz,
        colorHex: 0xfde68a,
        distance: 26,
        decay: 1.25,
        halo: bulbHalo,
        baseIntensity: 32,
        phase: cx * 0.7 + cz,
        mapStage: 1,
      });

      // Interior tactical cover crate
      addBlock(1, cx - w * 0.26, 0.65, cz - d * 0.18, 1.3, 1.2, 1.3, crateMat, true, false);

      // Themed interior props
      if (theme === 'clinic') {
        // Hospital bed + white mattress + med cabinet
        addBlock(1, cx + 2.8, 0.45, cz - 2.2, 2.4, 0.5, 1.2, steelMat, true, false);
        addBlock(1, cx + 2.8, 0.78, cz - 2.2, 2.2, 0.2, 1.05, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 }), false, false);
        addBlock(1, cx + 4.4, 1.2, cz + 1.8, 0.8, 2.2, 1.8, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4 }), true, false);
        addBlock(1, cx + 3.96, 1.55, cz + 1.8, 0.06, 0.55, 0.16, new THREE.MeshBasicMaterial({ color: 0xef4444 }), false, false);
        addBlock(1, cx + 3.96, 1.55, cz + 1.8, 0.06, 0.16, 0.55, new THREE.MeshBasicMaterial({ color: 0xef4444 }), false, false);
      } else if (theme === 'armory') {
        // Steel gun lockers + command desk + glowing cyan monitor
        addBlock(1, cx + 3.9, 1.3, cz - 2.2, 0.9, 2.5, 3.0, darkMetalMat, true, false);
        addBlock(1, cx + 1.8, 0.5, cz + 2.3, 2.6, 0.9, 1.1, steelMat, true, false);
        addBlock(1, cx + 1.8, 1.25, cz + 2.3, 1.0, 0.55, 0.12, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), false, false);
      } else if (theme === 'warehouse') {
        // Heavy shelving rack + stacked wooden crates
        addBlock(1, cx - 3.6, 1.5, cz + 2.2, 1.2, 2.9, 3.6, steelMat, true, false);
        addBlock(1, cx + 2.8, 0.65, cz - 1.5, 1.4, 1.3, 1.4, crateMat, true, false);
        addBlock(1, cx + 2.8, 1.85, cz - 1.5, 1.1, 1.1, 1.1, crateMat, false, false);
      } else {
        // Safehouse rug + couch
        addBlock(1, cx, 0.13, cz, 4.2, 0.03, 3.0, new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.95 }), false, false);
        addBlock(1, cx + 3.4, 0.5, cz + 1.8, 1.1, 0.85, 2.8, new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 }), true, false);
      }
    };

    buildOutpostHouse('Med Clinic', -23, -22, 12.5, 10.5, 4.5, ['S', 'E'], brickSlate, clinicFloor, 0x10b981, 'clinic');
    buildOutpostHouse('Armory', 23, -21, 12.5, 10.5, 4.5, ['S', 'W'], brickOlive, woodFloor, 0xf59e0b, 'armory');
    buildOutpostHouse('Warehouse', -23, 22, 13.5, 11.5, 4.8, ['N', 'E'], brickWarm, woodFloor, 0x38bdf8, 'warehouse');
    buildOutpostHouse('Safehouse', 23, 22, 12.5, 10.5, 4.5, ['N'], brickRed, woodFloor, 0xf43f5e, 'safehouse');

    // Connected Quarantine Perimeter Fence (concrete base + rails + posts + corner pillars)
    const buildFenceWall = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const isX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
      addBlock(1, mx, 0.55, mz, isX ? len : 0.75, 1.1, isX ? 0.75 : len, concreteMat, true, true);
      addBlock(1, mx, 2.4, mz, isX ? len : 0.18, 0.16, isX ? 0.18 : len, steelMat, false, false);
      addBlock(1, mx, 3.85, mz, isX ? len : 0.22, 0.18, isX ? 0.22 : len, steelMat, false, false);
      // Collision upper wall
      obstacles.push({
        minX: mx - (isX ? len / 2 : 0.4),
        maxX: mx + (isX ? len / 2 : 0.4),
        minZ: mz - (isX ? 0.4 : len / 2),
        maxZ: mz + (isX ? 0.4 : len / 2),
        minY: 0,
        maxY: 4.2,
        mapStage: 1,
      });
      const steps = Math.floor(len / 8);
      for (let i = 1; i < steps; i++) {
        const px = THREE.MathUtils.lerp(x1, x2, i / steps);
        const pz = THREE.MathUtils.lerp(z1, z2, i / steps);
        addBlock(1, px, 2.0, pz, 0.34, 4.0, 0.34, darkMetalMat, false, false);
      }
    };
    buildFenceWall(-54, -54, 54, -54);
    buildFenceWall(-54, 54, 54, 54);
    buildFenceWall(-54, -54, -54, 54);
    buildFenceWall(54, -54, 54, 54);

    // 4 Corner Guard Pillars with Red Beacons
    [
      [-54, -54],
      [54, -54],
      [-54, 54],
      [54, 54],
    ].forEach(([cx, cz]) => {
      addBlock(1, cx, 2.5, cz, 1.6, 5.0, 1.6, concreteMat, false, true);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      beacon.position.set(cx, 5.2, cz);
      const bh = createBloomHalo(BLOOM_TEXTURES.red, 3.0, 0.72);
      bh.position.copy(beacon.position);
      g1.add(beacon, bh);
    });

    // 6 Stacked Sandbag Bunkers
    const sandMat = new THREE.MeshStandardMaterial({ color: 0x857b6c, roughness: 0.96 });
    [
      [-9, -9, 0],
      [9, -9, 0],
      [-9, 9, 0],
      [9, 9, 0],
      [0, -24, 0],
      [0, 26, 0],
    ].forEach(([sx, sz]) => {
      addBlock(1, sx, 0.38, sz, 3.8, 0.76, 1.15, sandMat, true);
      addBlock(1, sx, 0.96, sz, 3.2, 0.48, 0.85, sandMat, false);
    });

    // 14 Multi-Tier Pine Trees with Root Boulders
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b1f0d, roughness: 0.94 });
    const pineMat1 = new THREE.MeshStandardMaterial({ color: 0x13381f, roughness: 0.88 });
    const pineMat2 = new THREE.MeshStandardMaterial({ color: 0x194a28, roughness: 0.86 });
    [
      [-43, -40],
      [-45, -12],
      [-43, 14],
      [-41, 40],
      [43, -40],
      [45, -10],
      [44, 12],
      [41, 40],
      [-12, -43],
      [14, -44],
      [-14, 43],
      [14, 43],
      [-37, -2],
      [37, 2],
    ].forEach(([tx, tz], idx) => {
      const sc = 0.88 + (idx % 4) * 0.14;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * sc, 0.52 * sc, 3.2 * sc, 7), trunkMat);
      trunk.position.set(tx, 1.6 * sc, tz);
      trunk.castShadow = true;
      const tier1 = new THREE.Mesh(new THREE.ConeGeometry(2.6 * sc, 3.8 * sc, 8), pineMat1);
      tier1.position.set(tx, 3.6 * sc, tz);
      tier1.castShadow = true;
      const tier2 = new THREE.Mesh(new THREE.ConeGeometry(2.0 * sc, 3.2 * sc, 8), pineMat2);
      tier2.position.set(tx, 5.5 * sc, tz);
      tier2.castShadow = true;
      const tier3 = new THREE.Mesh(new THREE.ConeGeometry(1.25 * sc, 2.6 * sc, 8), pineMat1);
      tier3.position.set(tx, 7.1 * sc, tz);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 * sc, 0), stoneMat);
      rock.position.set(tx + 0.7 * sc, 0.35 * sc, tz + 0.4 * sc);
      g1.add(trunk, tier1, tier2, tier3, rock);
      obstacles.push({
        minX: tx - 0.65,
        maxX: tx + 0.65,
        minZ: tz - 0.65,
        maxZ: tz + 0.65,
        minY: 0,
        maxY: 4.5,
        mapStage: 1,
      });
    });

    // 4 Burning Oil Barrels with Fire Glow & Flickering Lights
    [
      [-7, -14],
      [7, 14],
      [-14, 7],
      [14, -7],
    ].forEach(([bx, bz], i) => {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 1.2, 12), rustMat);
      barrel.position.set(bx, 0.6, bz);
      barrel.castShadow = true;
      const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 10), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      coals.position.set(bx, 1.18, bz);
      const flameHalo = createBloomHalo(BLOOM_TEXTURES.amber, 2.8, 0.88);
      flameHalo.position.set(bx, 1.55, bz);
      g1.add(barrel, coals, flameHalo);
      flickeringLights.push({
        x: bx,
        y: 1.7,
        z: bz,
        colorHex: 0xf97316,
        distance: 22,
        decay: 1.35,
        halo: flameHalo,
        baseIntensity: 24,
        phase: i * 1.9,
        isFire: true,
        mapStage: 1,
      });
      obstacles.push({ minX: bx - 0.55, maxX: bx + 0.55, minZ: bz - 0.55, maxZ: bz + 0.55, minY: 0, maxY: 1.3, mapStage: 1 });
    });

    // 6 Roadside Streetlamps with Faulty Flicker & Halo
    [
      [-5.5, -32, 1],
      [5.5, -16, -1],
      [-5.5, 16, 1],
      [5.5, 32, -1],
      [-32, -5.5, 0],
      [32, 5.5, 0],
    ].forEach(([lx, lz, dirX], i) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 7.2, 8), darkMetalMat);
      pole.position.set(lx, 3.6, lz);
      pole.castShadow = true;
      const armDx = dirX !== 0 ? dirX * 1.1 : 0;
      const armDz = dirX === 0 ? (lz < 0 ? 1.1 : -1.1) : 0;
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(armDx !== 0 ? 2.2 : 0.14, 0.14, armDz !== 0 ? 2.2 : 0.14),
        darkMetalMat
      );
      arm.position.set(lx + armDx, 7.1, lz + armDz);
      const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.45), steelMat);
      lampHead.position.set(lx + armDx * 1.6, 6.95, lz + armDz * 1.6);
      const halo = createBloomHalo(BLOOM_TEXTURES.amber, 3.6, 0.62);
      halo.position.set(lx + armDx * 1.6, 6.65, lz + armDz * 1.6);
      g1.add(pole, arm, lampHead, halo);
      if (i % 2 === 0) {
        flickeringLights.push({
          x: lx + armDx * 1.6,
          y: 6.4,
          z: lz + armDz * 1.6,
          colorHex: 0xfef08a,
          distance: 28,
          decay: 1.3,
          halo,
          baseIntensity: 34,
          phase: i * 2.3,
          isFaulty: i === 2,
          mapStage: 1,
        });
      }
      obstacles.push({ minX: lx - 0.25, maxX: lx + 0.25, minZ: lz - 0.25, maxZ: lz + 0.25, minY: 0, maxY: 7, mapStage: 1 });
    });

    // 2 Detailed Military Cargo Trucks
    const truckOlive = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.72, metalness: 0.22 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 });
    const buildMilTruck = (tx: number, tz: number, rotY: number) => {
      const grp = new THREE.Group();
      grp.position.set(tx, 0, tz);
      grp.rotation.y = rotY;
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 7.4), darkMetalMat);
      chassis.position.y = 0.85;
      chassis.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 2.3), truckOlive);
      cab.position.set(0, 2.0, 2.2);
      cab.castShadow = true;
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.78, 0.12), glassMat);
      windshield.position.set(0, 2.25, 3.36);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.0, 1.3), truckOlive);
      hood.position.set(0, 1.5, 3.8);
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.35, 4.7), new THREE.MeshStandardMaterial({ color: 0x3f4f2f, roughness: 0.85 }));
      cargo.position.set(0, 2.25, -1.35);
      cargo.castShadow = true;
      grp.add(chassis, cab, windshield, hood, cargo);

      // Headlights + 4 tires
      [-0.85, 0.85].forEach((hx) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.08), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        hl.position.set(hx, 1.35, 4.46);
        grp.add(hl);
      });
      [
        [-1.35, 2.8],
        [1.35, 2.8],
        [-1.35, -2.0],
        [1.35, -2.0],
      ].forEach(([wx, wz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.42, 12), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.62, wz);
        grp.add(wheel);
      });
      g1.add(grp);
      const halfX = Math.abs(Math.sin(rotY)) > 0.5 ? 4.3 : 1.6;
      const halfZ = Math.abs(Math.sin(rotY)) > 0.5 ? 1.6 : 4.3;
      obstacles.push({ minX: tx - halfX, maxX: tx + halfX, minZ: tz - halfZ, maxZ: tz + halfZ, minY: 0, maxY: 3.4, mapStage: 1 });
    };
    buildMilTruck(-13, -36, 0.12);
    buildMilTruck(36, 2, -Math.PI / 2);

    // 2 Abandoned Sedans
    const buildSedan = (sx: number, sz: number, colorHex: number, rotY: number) => {
      const grp = new THREE.Group();
      grp.position.set(sx, 0, sz);
      grp.rotation.y = rotY;
      const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, metalness: 0.45 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.82, 4.6), bodyMat);
      body.position.y = 0.78;
      body.castShadow = true;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.72, 2.2), bodyMat);
      cabin.position.set(0, 1.48, -0.2);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.54, 1.9), glassMat);
      glass.position.set(0, 1.48, -0.2);
      grp.add(body, cabin, glass);
      [
        [-1.05, 1.4],
        [1.05, 1.4],
        [-1.05, -1.4],
        [1.05, -1.4],
      ].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 10), tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.38, wz);
        grp.add(w);
      });
      g1.add(grp);
      const halfX = Math.abs(Math.sin(rotY)) > 0.5 ? 2.4 : 1.2;
      const halfZ = Math.abs(Math.sin(rotY)) > 0.5 ? 1.2 : 2.4;
      obstacles.push({ minX: sx - halfX, maxX: sx + halfX, minZ: sz - halfZ, maxZ: sz + halfZ, minY: 0, maxY: 1.9, mapStage: 1 });
    };
    buildSedan(13, 35, 0x7f1d1d, 0.2);
    buildSedan(-35, -11, 0x1e3a5f, Math.PI / 2 - 0.15);

    // Tall NE Comms Radio Tower with Blinking Red Beacon
    const towerX = 42;
    const towerZ = -42;
    addBlock(1, towerX, 0.6, towerZ, 3.6, 1.2, 3.6, concreteMat, true);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.85, 24, 6), steelMat);
    mast.position.set(towerX, 12.6, towerZ);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.7, 12), stoneMat);
    dish.position.set(towerX - 0.8, 17, towerZ + 0.6);
    dish.rotation.z = Math.PI / 3;
    const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    towerBeacon.position.set(towerX, 24.8, towerZ);
    const towerHalo = createBloomHalo(BLOOM_TEXTURES.red, 5.5, 0.9);
    towerHalo.position.copy(towerBeacon.position);
    g1.add(mast, dish, towerBeacon, towerHalo);
    flickeringLights.push({
      x: towerX,
      y: 24.8,
      z: towerZ,
      colorHex: 0xef4444,
      distance: 26,
      decay: 1.35,
      halo: towerHalo,
      baseIntensity: 20,
      phase: 0,
      isBeacon: true,
      mapStage: 1,
    });

    // 6 Glowing Biohazard Waste Drums
    const drumMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.55, metalness: 0.45 });
    const glowGreen = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    [
      [-15, -15],
      [15, -15],
      [-15, 15],
      [15, 15],
      [-6, 28],
      [6, -28],
    ].forEach(([dx, dz]) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12), drumMat);
      drum.position.set(dx, 0.58, dz);
      drum.castShadow = true;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 10), glowGreen);
      top.position.set(dx, 1.16, dz);
      const h = createBloomHalo(BLOOM_TEXTURES.green, 1.9, 0.62);
      h.position.set(dx, 1.32, dz);
      g1.add(drum, top, h);
      obstacles.push({ minX: dx - 0.5, maxX: dx + 0.5, minZ: dz - 0.5, maxZ: dz + 0.5, minY: 0, maxY: 1.25, mapStage: 1 });
    });

    // Concrete Road Jersey Barriers & Ammo Supply Pallets
    const jerseyMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
    [
      [-4.2, -21],
      [4.2, 21],
      [-21, 4.2],
      [21, -4.2],
    ].forEach(([jx, jz]) => {
      const alongZ = Math.abs(jx) < 10;
      addBlock(1, jx, 0.46, jz, alongZ ? 0.72 : 2.9, 0.92, alongZ ? 2.9 : 0.72, jerseyMat, true, true);
      addBlock(1, jx, 0.86, jz, alongZ ? 0.76 : 2.95, 0.14, alongZ ? 2.95 : 0.76, hazardMat, false, false);
    });

    // Checkpoint Guard Booth (North Road Perimeter) + Supply Pallet + Generator
    addBlock(1, -5.8, 1.45, -45, 2.6, 2.9, 2.6, concreteMat, true, true);
    addBlock(1, -5.8, 3.02, -45, 3.2, 0.24, 3.2, hazardMat, false, false);
    addBlock(1, -4.45, 1.7, -45, 0.12, 1.1, 1.6, glassMat, false, false);
    addBlock(1, -4.2, 0.95, -43.2, 1.4, 0.12, 4.4, cautionOrangeMat, false, false);

    [
      [-11.5, 22.5],
      [11.5, -22.5],
    ].forEach(([px, pz]) => {
      addBlock(1, px, 0.12, pz, 2.2, 0.18, 2.2, woodTrimMat, true, false);
      addBlock(1, px - 0.42, 0.62, pz - 0.35, 0.85, 0.85, 0.85, crateMat, false, true);
      addBlock(1, px + 0.45, 0.56, pz + 0.35, 0.92, 0.72, 0.78, darkMetalMat, false, false);
      addBlock(1, px + 0.45, 0.72, pz + 0.76, 0.56, 0.32, 0.05, techPanelAmberMat, false, false);
      addBlock(1, px - 0.42, 1.28, pz - 0.35, 0.58, 0.46, 0.52, brassMat, false, false);
    });

    // Instanced Orange Traffic Cones + Grass Tufts + Small Rocks (zero shadow overhead)
    const conePositions: Array<[number, number]> = [
      [-4.1, -18.5],
      [-4.1, -23.5],
      [4.1, 18.5],
      [4.1, 23.5],
      [-18.5, 4.1],
      [18.5, -4.1],
      [-4.4, -40],
      [4.4, -40],
    ];
    const coneGeo = new THREE.ConeGeometry(0.24, 0.66, 8);
    const coneMesh = new THREE.InstancedMesh(coneGeo, cautionOrangeMat, conePositions.length);
    const dummy = new THREE.Object3D();
    conePositions.forEach(([cx, cz], idx) => {
      dummy.position.set(cx, 0.34, cz);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      coneMesh.setMatrixAt(idx, dummy.matrix);
    });
    coneMesh.instanceMatrix.needsUpdate = true;
    coneMesh.geometry.computeBoundingSphere();
    g1.add(coneMesh);

    const tuftGeo = new THREE.ConeGeometry(0.26, 0.62, 5);
    const tuftMat = new THREE.MeshStandardMaterial({ color: 0x1d4023, roughness: 0.92 });
    const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, 110);
    let tPlaced = 0;
    for (let i = 0; i < 240 && tPlaced < 110; i++) {
      const gx = ((Math.sin(i * 19.7) + 1) * 0.5 - 0.5) * 98;
      const gz = ((Math.cos(i * 31.3) + 1) * 0.5 - 0.5) * 98;
      if (Math.abs(gx) < 6.4 || Math.abs(gz) < 6.4) continue;
      if (Math.abs(gx) > 15 && Math.abs(gx) < 32 && Math.abs(gz) > 14 && Math.abs(gz) < 31) continue;
      dummy.position.set(gx, 0.25, gz);
      dummy.rotation.set((Math.sin(i) * 0.14), i * 1.1, Math.cos(i) * 0.14);
      const sc = 0.75 + (i % 5) * 0.18;
      dummy.scale.set(sc, sc * 1.1, sc);
      dummy.updateMatrix();
      tuftInst.setMatrixAt(tPlaced++, dummy.matrix);
    }
    tuftInst.count = tPlaced;
    tuftInst.instanceMatrix.needsUpdate = true;
    tuftInst.geometry.computeBoundingSphere();
    g1.add(tuftInst);

    // Outer Forest Horizon Ring (outside ±56 perimeter fence so there is zero empty void)
    const outerTrunkGeo = new THREE.CylinderGeometry(0.45, 0.68, 4.4, 6);
    const outerCrownGeo = new THREE.ConeGeometry(3.3, 6.2, 7);
    const outerRockGeo = new THREE.DodecahedronGeometry(1.75, 0);
    const outerTrunkInst = new THREE.InstancedMesh(outerTrunkGeo, trunkMat, 48);
    const outerCrownInst = new THREE.InstancedMesh(outerCrownGeo, pineMat1, 48);
    const outerRockInst = new THREE.InstancedMesh(outerRockGeo, stoneMat, 28);
    for (let i = 0; i < 48; i++) {
      const ang = (i / 48) * Math.PI * 2 + (i % 3) * 0.04;
      const [fx, fz] = placeOutsideSquare(ang, 54, 10 + (i % 5) * 11);
      const sc = 1.0 + (i % 4) * 0.28;
      dummy.position.set(fx, 2.2 * sc, fz);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      outerTrunkInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(fx, 5.8 * sc, fz);
      dummy.updateMatrix();
      outerCrownInst.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + 0.18;
      const sc = 0.75 + (i % 3) * 0.45;
      const [rx, rz] = placeOutsideSquare(ang, 54, 9 + (i % 4) * 12);
      dummy.position.set(rx, 0.65 * sc, rz);
      dummy.rotation.set(i * 0.4, i * 0.9, i * 0.2);
      dummy.scale.set(sc * 1.2, sc * 0.85, sc);
      dummy.updateMatrix();
      outerRockInst.setMatrixAt(i, dummy.matrix);
    }
    outerTrunkInst.instanceMatrix.needsUpdate = true;
    outerCrownInst.instanceMatrix.needsUpdate = true;
    outerRockInst.instanceMatrix.needsUpdate = true;
    outerTrunkInst.geometry.computeBoundingSphere();
    outerCrownInst.geometry.computeBoundingSphere();
    outerRockInst.geometry.computeBoundingSphere();
    g1.add(outerTrunkInst, outerCrownInst, outerRockInst);

    // 4 Distant Guard Watchtower Silhouettes outside perimeter
    [
      [-64, -64],
      [64, -64],
      [-64, 64],
      [64, 64],
    ].forEach(([wx, wz]) => {
      addBlock(1, wx, 5.5, wz, 2.8, 11, 2.8, darkMetalMat, false, false);
      addBlock(1, wx, 12.1, wz, 4.4, 2.4, 4.4, concreteMat, false, false);
      addBlock(1, wx, 13.7, wz, 5.0, 0.45, 5.0, darkMetalMat, false, false);
    });

    // === EXTRA MAP 1 DETAILS: HELIPAD, ARMORED HUMVEES, FIELD TENTS, MG EMPLACEMENTS, FLOODLIGHTS & HEDGEHOGS ===
    const canvasOliveMat = new THREE.MeshStandardMaterial({ color: 0x3b4a2b, roughness: 0.92, metalness: 0.04 });
    const yellowPaintMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55, metalness: 0.15 });
    const redHydrantMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.35 });
    const ammoGreenMat = new THREE.MeshStandardMaterial({ color: 0x2f4321, roughness: 0.72, metalness: 0.28 });
    const lensWhiteMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const strobeGreenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const strobeAmberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    // 1. Tactical Evac Helipad & Windsock (East Yard, clear of Armory & trees)
    {
      const hx = 41;
      const hz = -24;
      const padGroup = new THREE.Group();
      padGroup.position.set(hx, 0, hz);
      const padSlab = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.5, 0.14, 8), concreteMat);
      padSlab.position.y = 0.07;
      padSlab.receiveShadow = true;
      const padRing = new THREE.Mesh(new THREE.RingGeometry(3.8, 4.35, 24), yellowPaintMat);
      padRing.rotation.x = -Math.PI / 2;
      padRing.position.y = 0.155;
      // Crisp "H" marking
      const hLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 3.6), yellowPaintMat);
      hLeft.position.set(-1.15, 0.155, 0);
      const hRight = hLeft.clone();
      hRight.position.x = 1.15;
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.02, 0.45), yellowPaintMat);
      hBar.position.set(0, 0.155, 0);
      padGroup.add(padSlab, padRing, hLeft, hRight, hBar);

      // 4 Corner landing strobe pods
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const lx = Math.cos(ang) * 4.7;
        const lz = Math.sin(ang) * 4.7;
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.28, 8), darkMetalMat);
        pod.position.set(lx, 0.18, lz);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), i % 2 === 0 ? strobeGreenMat : strobeAmberMat);
        dome.position.set(lx, 0.34, lz);
        padGroup.add(pod, dome);
      }

      // Windsock mast beside pad
      const wsPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.6, 8), steelMat);
      wsPole.position.set(5.6, 2.3, -3.4);
      const wsSock = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.55, 8, 1, true), cautionOrangeMat);
      wsSock.position.set(6.4, 4.35, -3.4);
      wsSock.rotation.z = -Math.PI / 2 + 0.18;
      const wsStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.34, 8, 1, true), stripeMat);
      wsStripe.position.set(6.28, 4.38, -3.4);
      wsStripe.rotation.z = -Math.PI / 2 + 0.18;
      padGroup.add(wsPole, wsSock, wsStripe);
      g1.add(padGroup);
    }

    // 2. Two Armored Military Humvees with Roof .50-Cal Turrets
    const buildHumvee = (vx: number, vz: number, rotY: number) => {
      const grp = new THREE.Group();
      grp.position.set(vx, 0, vz);
      grp.rotation.y = rotY;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.72, 4.9), truckOlive);
      hull.position.set(0, 0.88, 0);
      hull.castShadow = true;
      const hood = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 1.55), truckOlive);
      hood.position.set(0, 1.38, 1.55);
      hood.rotation.x = 0.08;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.92, 2.45), truckOlive);
      cab.position.set(0, 1.65, -0.35);
      cab.castShadow = true;
      const glassF = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.56, 0.1), glassMat);
      glassF.position.set(0, 1.72, 0.88);
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.36, 0.32), darkMetalMat);
      bumper.position.set(0, 0.75, 2.55);
      // Roof turret ring + heavy machine gun + ammo box
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.08, 8, 16), darkMetalMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 2.16, -0.3);
      const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.75), darkMetalMat);
      gunBody.position.set(0, 2.42, -0.15);
      const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.15, 8), steelMat);
      gunBarrel.rotation.x = Math.PI / 2;
      gunBarrel.position.set(0, 2.44, 0.72);
      const gunAmmo = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.32), ammoGreenMat);
      gunAmmo.position.set(0.24, 2.38, -0.15);
      // Rear spare tire + comms whip antenna
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.26, 10), tireMat);
      spare.rotation.x = Math.PI / 2;
      spare.position.set(0, 1.12, -2.56);
      const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 2.2, 6), steelMat);
      whip.position.set(-0.95, 2.6, -2.1);
      grp.add(hull, hood, cab, glassF, bumper, ring, gunBody, gunBarrel, gunAmmo, spare, whip);

      [-0.78, 0.78].forEach((hx) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), lensWhiteMat);
        hl.position.set(hx, 1.12, 2.48);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), strobeAmberMat);
        tl.position.set(hx, 1.1, -2.48);
        grp.add(hl, tl);
      });
      [
        [-1.22, 1.65],
        [1.22, 1.65],
        [-1.22, -1.65],
        [1.22, -1.65],
      ].forEach(([wx, wz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 12), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.5, wz);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 8), steelMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(wx, 0.5, wz);
        grp.add(wheel, hub);
      });
      g1.add(grp);
      const halfX = Math.abs(Math.sin(rotY)) > 0.5 ? 2.65 : 1.45;
      const halfZ = Math.abs(Math.sin(rotY)) > 0.5 ? 1.45 : 2.65;
      obstacles.push({ minX: vx - halfX, maxX: vx + halfX, minZ: vz - halfZ, maxZ: vz + halfZ, minY: 0, maxY: 2.6, mapStage: 1 });
    };
    buildHumvee(-39, -22, 0.25);
    buildHumvee(38, 22, -Math.PI * 0.78);

    // 3. Two Field Command Tents with Radio Consoles & Stacked Ammo Cases
    const buildFieldTent = (tx: number, tz: number, rotY: number) => {
      const grp = new THREE.Group();
      grp.position.set(tx, 0, tz);
      grp.rotation.y = rotY;
      const poleGeo = new THREE.CylinderGeometry(0.055, 0.065, 2.7, 6);
      [
        [-2.7, -2.1],
        [2.7, -2.1],
        [-2.7, 2.1],
        [2.7, 2.1],
        [-2.7, 0],
        [2.7, 0],
      ].forEach(([px, pz]) => {
        const pole = new THREE.Mesh(poleGeo, steelMat);
        pole.position.set(px, 1.35, pz);
        grp.add(pole);
      });
      // Pitched canvas roof (2 sloped panels + end gables)
      const slopeL = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.08, 4.6), canvasOliveMat);
      slopeL.position.set(-1.42, 3.12, 0);
      slopeL.rotation.z = 0.34;
      slopeL.castShadow = true;
      const slopeR = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.08, 4.6), canvasOliveMat);
      slopeR.position.set(1.42, 3.12, 0);
      slopeR.rotation.z = -0.34;
      slopeR.castShadow = true;
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.7, 6), darkMetalMat);
      ridge.rotation.x = Math.PI / 2;
      ridge.position.set(0, 3.62, 0);
      // Interior folding command table + glowing radar monitor + ammo crates
      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 1.05), woodTrimMat);
      tableTop.position.set(0, 0.92, -0.3);
      const tableBase = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.88, 0.85), darkMetalMat);
      tableBase.position.set(0, 0.44, -0.3);
      const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.46, 0.42), darkMetalMat);
      radioBox.position.set(-0.45, 1.2, -0.35);
      const radarScreen = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.06), techPanelCyanMat);
      radarScreen.position.set(-0.45, 1.22, -0.12);
      const ammoStack1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.36), ammoGreenMat);
      ammoStack1.position.set(0.65, 1.13, -0.3);
      const ammoStack2 = ammoStack1.clone();
      ammoStack2.position.set(0.68, 1.45, -0.32);
      ammoStack2.rotation.y = 0.18;
      grp.add(slopeL, slopeR, ridge, tableTop, tableBase, radioBox, radarScreen, ammoStack1, ammoStack2);
      g1.add(grp);
      // Collide only with the central command table so players can take cover inside the tent
      obstacles.push({ minX: tx - 1.35, maxX: tx + 1.35, minZ: tz - 0.85, maxZ: tz + 0.85, minY: 0, maxY: 1.5, mapStage: 1 });
    };
    buildFieldTent(-39, 25, Math.PI / 2);
    buildFieldTent(23, -38, 0);

    // 4. Mounted Heavy MG Tripods & Ammo Boxes behind the 4 Inner Sandbag Bunkers
    [
      [-9, -9, Math.PI * 0.25],
      [9, -9, -Math.PI * 0.25],
      [-9, 9, Math.PI * 0.75],
      [9, 9, -Math.PI * 0.75],
    ].forEach(([mx, mz, ry]) => {
      const mg = new THREE.Group();
      mg.position.set(mx, 0, mz);
      mg.rotation.y = ry;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.32, 8), darkMetalMat);
      post.position.set(0, 0.66, 0);
      const recv = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.76), darkMetalMat);
      recv.position.set(0, 1.38, 0.1);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.92, 8), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 1.4, 0.85);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.24), ammoGreenMat);
      box.position.set(0.32, 1.3, 0.05);
      const brassBelt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.14), brassMat);
      brassBelt.position.set(0.18, 1.38, 0.08);
      mg.add(post, recv, barrel, box, brassBelt);
      g1.add(mg);
    });

    // 5. Portable Dual-Head Tactical Floodlight Tripods
    [
      [-8.5, -24, 0.6],
      [8.5, 26, -2.5],
      [-24, -8.5, 1.9],
      [24, 8.5, -1.2],
    ].forEach(([fx, fz, ry]) => {
      const fl = new THREE.Group();
      fl.position.set(fx, 0, fz);
      fl.rotation.y = ry;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.75, 6), yellowPaintMat);
      pole.position.y = 1.42;
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.05, 6), darkMetalMat);
        leg.position.set(Math.cos(a) * 0.34, 0.42, Math.sin(a) * 0.34);
        leg.rotation.z = -Math.cos(a) * 0.55;
        leg.rotation.x = Math.sin(a) * 0.55;
        fl.add(leg);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.08), darkMetalMat);
      bar.position.y = 2.78;
      [-0.28, 0.28].forEach((ox) => {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.18), yellowPaintMat);
        housing.position.set(ox, 2.9, 0.02);
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.04), lensWhiteMat);
        lens.position.set(ox, 2.9, 0.12);
        fl.add(housing, lens);
      });
      const halo = createBloomHalo(BLOOM_TEXTURES.amber, 2.4, 0.52);
      halo.position.set(0, 2.9, 0.18);
      fl.add(pole, bar, halo);
      g1.add(fl);
    });

    // 6. Anti-Tank Czech Hedgehogs along Perimeter Defense Line + Roadside Fire Hydrants
    [
      [-48, -26],
      [-48, 26],
      [48, -32],
      [48, 32],
      [-26, -48],
      [26, -48],
      [-26, 48],
      [26, 48],
    ].forEach(([cx, cz], idx) => {
      const hh = new THREE.Group();
      hh.position.set(cx, 0, cz);
      hh.rotation.y = idx * 0.65;
      const beamGeo = new THREE.BoxGeometry(0.16, 1.85, 0.16);
      const b1 = new THREE.Mesh(beamGeo, rustMat);
      b1.position.y = 0.72;
      b1.rotation.set(0.62, 0, 0.62);
      const b2 = new THREE.Mesh(beamGeo, rustMat);
      b2.position.y = 0.72;
      b2.rotation.set(-0.62, 0.5, 0.62);
      const b3 = new THREE.Mesh(beamGeo, rustMat);
      b3.position.y = 0.72;
      b3.rotation.set(0.62, -0.5, -0.62);
      hh.add(b1, b2, b3);
      g1.add(hh);
      obstacles.push({ minX: cx - 0.8, maxX: cx + 0.8, minZ: cz - 0.8, maxZ: cz + 0.8, minY: 0, maxY: 1.4, mapStage: 1 });
    });

    [
      [6.4, -12],
      [-6.4, 12],
      [12, 6.4],
      [-12, -6.4],
    ].forEach(([hx, hz]) => {
      const hyd = new THREE.Group();
      hyd.position.set(hx, 0, hz);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.76, 8), redHydrantMat);
      body.position.y = 0.38;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), redHydrantMat);
      cap.position.y = 0.76;
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 6), steelMat);
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.y = 0.54;
      hyd.add(body, cap, nozzle);
      g1.add(hyd);
    });
  }

  // Drifting atmospheric spores shared across world
  const sporeGeo = new THREE.BufferGeometry();
  const sporePts = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) {
    sporePts[i * 3] = (Math.random() - 0.5) * 96;
    sporePts[i * 3 + 1] = 0.7 + Math.random() * 14;
    sporePts[i * 3 + 2] = (Math.random() - 0.5) * 96;
  }
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePts, 3));
  const spores = new THREE.Points(
    sporeGeo,
    new THREE.PointsMaterial({ color: 0xfef08a, size: 0.16, transparent: true, opacity: 0.62 })
  );
  scene.add(spores);

  // =========================================================================
  // MAP 2: TOXIC REACTOR YARD (Waves 11–20)
  // =========================================================================
  {
    const g2 = mapGroups[2];

    // Outer Ash/Slag Wasteland Floor + Playable Industrial Slab
    const outerSlag = new THREE.Mesh(
      new THREE.PlaneGeometry(290, 290),
      new THREE.MeshStandardMaterial({ color: 0x090e0b, roughness: 0.96 })
    );
    outerSlag.rotation.x = -Math.PI / 2;
    outerSlag.position.y = -0.05;
    g2.add(outerSlag);

    const reactorFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(124, 124),
      new THREE.MeshStandardMaterial({ map: prepTex(createReactorGroundTexture()), roughness: 0.78 })
    );
    reactorFloor.rotation.x = -Math.PI / 2;
    reactorFloor.receiveShadow = true;
    g2.add(reactorFloor);

    // Hazard-curbed industrial steel walkways + walkway floor grates
    const indRoadMat = new THREE.MeshStandardMaterial({ map: prepTex(createIndustrialRoadTexture()), roughness: 0.62, metalness: 0.35 });
    const indRoadNS = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 108), indRoadMat);
    indRoadNS.rotation.x = -Math.PI / 2;
    indRoadNS.position.y = 0.03;
    indRoadNS.receiveShadow = true;
    const indRoadEW = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 108), indRoadMat);
    indRoadEW.rotation.x = -Math.PI / 2;
    indRoadEW.rotation.z = Math.PI / 2;
    indRoadEW.position.y = 0.04;
    indRoadEW.receiveShadow = true;
    g2.add(indRoadNS, indRoadEW);

    [
      [0, -10.5],
      [0, 10.5],
      [-10.5, 0],
      [10.5, 0],
      [0, -30],
      [0, 30],
    ].forEach(([gx, gz]) => {
      const gr = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4), grateMat);
      gr.rotation.x = -Math.PI / 2;
      if (Math.abs(gx) > 5) gr.rotation.z = Math.PI / 2;
      gr.position.set(gx, 0.052, gz);
      g2.add(gr);
    });

    // Centerpiece Multi-Tier Nuclear Containment Core
    const coreBase = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 0.9, 16), concreteMat);
    coreBase.position.set(0, 0.45, 0);
    coreBase.receiveShadow = true;
    const coreHazard = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.6, 0.4, 16), hazardMat);
    coreHazard.position.set(0, 1.05, 0);
    const corePillar = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.7, 10.5, 16),
      new THREE.MeshStandardMaterial({ color: 0x365314, emissive: 0x84cc16, emissiveIntensity: 1.05, roughness: 0.25 })
    );
    corePillar.position.set(0, 5.6, 0);
    const coreCap = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.2, 1.4, 12), darkMetalMat);
    coreCap.position.set(0, 11.2, 0);
    const coreHalo = createBloomHalo(BLOOM_TEXTURES.green, 17, 0.78);
    coreHalo.position.set(0, 6.2, 0);
    g2.add(coreBase, coreHazard, corePillar, coreCap, coreHalo);
    flickeringLights.push({
      x: 0,
      y: 6.5,
      z: 0,
      colorHex: 0x84cc16,
      distance: 42,
      decay: 1.2,
      halo: coreHalo,
      baseIntensity: 55,
      phase: 0.5,
      mapStage: 2,
    });
    obstacles.push({ minX: -4.4, maxX: 4.4, minZ: -4.4, maxZ: 4.4, minY: 0, maxY: 12, mapStage: 2 });

    // 8 steel buttress ribs + 4 overhead pipe gantries
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9.6, 1.2), steelMat);
      rib.position.set(Math.cos(ang) * 3.1, 5.6, Math.sin(ang) * 3.1);
      rib.rotation.y = -ang;
      g2.add(rib);
    }
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 18, 10), rustMat);
      pipe.position.set(Math.cos(ang) * 11, 9.8, Math.sin(ang) * 11);
      pipe.rotation.z = Math.PI / 2;
      pipe.rotation.y = -ang;
      g2.add(pipe);
    }

    // 3 Spinning Containment Rings
    reactorRingGroup.position.set(0, 6.0, 0);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.4 + i * 0.72, 0.17, 10, 32),
        new THREE.MeshBasicMaterial({ color: i === 1 ? 0x22d3ee : 0x84cc16 })
      );
      ring.position.y = (i - 1) * 1.9;
      reactorRings.push(ring);
      reactorRingGroup.add(ring);
    }
    g2.add(reactorRingGroup);

    // 4 Enterable Industrial Buildings
    const indWallBlue = new THREE.MeshStandardMaterial({ map: createCorrugatedMetalTexture('#1e3a5f'), roughness: 0.6, metalness: 0.45 });
    const indWallOlive = new THREE.MeshStandardMaterial({ map: createCorrugatedMetalTexture('#365314'), roughness: 0.62, metalness: 0.4 });
    const indWallRust = new THREE.MeshStandardMaterial({ map: createCorrugatedMetalTexture('#5c2b1a'), roughness: 0.65, metalness: 0.42 });
    const indWallSteel = new THREE.MeshStandardMaterial({ map: createCorrugatedMetalTexture('#334155'), roughness: 0.58, metalness: 0.5 });
    const indRoofMat = new THREE.MeshStandardMaterial({ map: createCorrugatedMetalTexture('#1e293b'), roughness: 0.65, metalness: 0.5 });
    const indFloorMat = new THREE.MeshStandardMaterial({ map: createInteriorFloorTexture('#1e293b', '#0f172a'), roughness: 0.7, metalness: 0.35 });

    const buildReactorBuilding = (
      name: string,
      cx: number,
      cz: number,
      doorSide: 'N' | 'S' | 'E' | 'W',
      wallMat: THREE.Material,
      accentHex: number
    ) => {
      const w = 13;
      const d = 11;
      const h = 4.9;
      const t = 0.45;
      houseSpots.push({ x: cx, z: cz, mapStage: 2, name });
      houseZones.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, mapStage: 2, name });
      addBlock(2, cx, 0.06, cz, w - 0.2, 0.12, d - 0.2, indFloorMat, false, false);

      // Corner steel I-beams
      [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [-w / 2, d / 2],
        [w / 2, d / 2],
      ].forEach(([qx, qz]) => {
        addBlock(2, cx + qx, h / 2, cz + qz, 0.65, h + 0.15, 0.65, darkMetalMat, false, true);
      });

      (['N', 'S', 'E', 'W'] as const).forEach((side) => {
        const isNS = side === 'N' || side === 'S';
        const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
        const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;
        if (side === doorSide) {
          buildDoorWall(2, name, cx, cz, w, d, h, t, side, wallMat, hazardMat, accentHex, BLOOM_TEXTURES.green, 0x334155);
        } else {
          buildWindowWall(2, wx, wz, isNS ? w : d, h, t, isNS, wallMat, darkMetalMat, glassMat);
        }
      });

      // Corrugated roof + hazard trim + twin exhaust stacks
      addBlock(2, cx, h + 0.2, cz, w + 0.8, 0.4, d + 0.8, indRoofMat, false, true);
      addBlock(2, cx, h + 0.44, cz, w + 0.88, 0.16, d + 0.88, hazardMat, false, false);
      [-2.2, 2.2].forEach((ox) => {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 2.6, 10), steelMat);
        stack.position.set(cx + ox, h + 1.6, cz);
        g2.add(stack);
      });

      // Interior control console + crate + overhead industrial fluorescent worklight
      addBlock(2, cx + 3.2, 0.65, cz, 1.4, 1.25, 2.4, darkMetalMat, true, false);
      addBlock(2, cx + 2.48, 1.15, cz, 0.08, 0.55, 1.8, new THREE.MeshBasicMaterial({ color: accentHex }), false, false);
      addBlock(2, cx - 3.2, 0.65, cz, 1.3, 1.2, 1.3, crateMat, true, false);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.65), darkMetalMat);
      housing.position.set(cx, h - 0.16, cz);
      const tube = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 0.42), new THREE.MeshBasicMaterial({ color: 0xeaffd0 }));
      tube.position.set(cx, h - 0.25, cz);
      const lh = createBloomHalo(BLOOM_TEXTURES.green, 3.2, 0.65);
      lh.position.set(cx, h - 0.4, cz);
      g2.add(housing, tube, lh);
      flickeringLights.push({
        x: cx,
        y: h - 0.8,
        z: cz,
        colorHex: 0xd9f99d,
        distance: 26,
        decay: 1.25,
        halo: lh,
        baseIntensity: 30,
        phase: cx * 0.5 + cz,
        mapStage: 2,
      });
    };

    buildReactorBuilding('NW Pump Station', -26, -24, 'S', indWallBlue, 0x84cc16);
    buildReactorBuilding('NE Control House', 26, -24, 'S', indWallSteel, 0x22c55e);
    buildReactorBuilding('SW Hazmat Bunker', -26, 24, 'N', indWallOlive, 0xeab308);
    buildReactorBuilding('SE Turbine Hall', 26, 24, 'N', indWallRust, 0x38bdf8);

    // 4 Bubbling Toxic Acid Vats with Overhanging Pouring Drain Pipes
    const acidMat = new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.88 });
    [
      [-14, -13],
      [14, -13],
      [-14, 13],
      [14, 13],
    ].forEach(([vx, vz], i) => {
      const vatOuter = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, 1.65, 16), hazardMat);
      vatOuter.position.set(vx, 0.82, vz);
      vatOuter.castShadow = true;
      const acidPool = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.14, 16), acidMat);
      acidPool.position.set(vx, 1.62, vz);
      const vatHalo = createBloomHalo(BLOOM_TEXTURES.green, 5.5, 0.62);
      vatHalo.position.set(vx, 2.1, vz);
      // Overhanging rusted drain pipe + pouring stream
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.5, 8), rustMat);
      post.position.set(vx + (vx > 0 ? 2.6 : -2.6), 2.25, vz);
      const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.6, 8), rustMat);
      elbow.rotation.z = Math.PI / 2;
      elbow.position.set(vx + (vx > 0 ? 1.3 : -1.3), 4.4, vz);
      const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.8, 8), acidMat);
      stream.position.set(vx, 3.0, vz);
      g2.add(vatOuter, acidPool, vatHalo, post, elbow, stream);
      if (i % 2 === 0) {
        flickeringLights.push({
          x: vx,
          y: 2.6,
          z: vz,
          colorHex: 0x84cc16,
          distance: 20,
          decay: 1.35,
          halo: vatHalo,
          baseIntensity: 20,
          phase: i * 1.4,
          mapStage: 2,
        });
      }
      obstacles.push({ minX: vx - 2.7, maxX: vx + 2.7, minZ: vz - 2.7, maxZ: vz + 2.7, minY: 0, maxY: 1.8, mapStage: 2 });
    });

    // 4 Multi-Stage Hyperbolic Nuclear Cooling Towers
    [
      [-44, -44],
      [44, -44],
      [-44, 44],
      [44, 44],
    ].forEach(([cx, cz]) => {
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.2, 8.5, 18), concreteMat);
      lower.position.set(cx, 4.25, cz);
      lower.castShadow = true;
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 4.2, 8.0, 18), concreteMat);
      upper.position.set(cx, 12.5, cz);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(4.45, 4.65, 1.3, 18), hazardMat);
      band.position.set(cx, 8.5, cz);
      const steamHalo = createBloomHalo(BLOOM_TEXTURES.green, 14, 0.5);
      steamHalo.position.set(cx, 17.8, cz);
      g2.add(lower, upper, band, steamHalo);
      obstacles.push({ minX: cx - 5.8, maxX: cx + 5.8, minZ: cz - 5.8, maxZ: cz + 5.8, minY: 0, maxY: 16, mapStage: 2 });
    });

    // 6 Multi-Color Corrugated Shipping Containers
    const contMats = [
      new THREE.MeshStandardMaterial({ map: createCorrugatedMetalTexture('#7f1d1d'), roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ map: createCorrugatedMetalTexture('#1e3a8a'), roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ map: createCorrugatedMetalTexture('#14532d'), roughness: 0.65 }),
    ];
    [
      [-38, -2, 0],
      [38, 2, 0],
      [-10, -40, 1],
      [12, 40, 1],
      [-38, 12, 2],
      [38, -12, 2],
    ].forEach(([cx, cz, mIdx]) => {
      const isEW = Math.abs(cz) > 30;
      addBlock(2, cx, 1.5, cz, isEW ? 6.8 : 2.8, 3.0, isEW ? 2.8 : 6.8, contMats[mIdx], true, true);
    });

    // 2 Hazmat Tanker Trucks
    [
      [-12, 34, 0],
      [12, -34, Math.PI],
    ].forEach(([tx, tz, rotY]) => {
      const grp = new THREE.Group();
      grp.position.set(tx, 0, tz);
      grp.rotation.y = rotY;
      const ch = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 7.6), darkMetalMat);
      ch.position.y = 0.85;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.85, 2.2), hazardMat);
      cab.position.set(0, 1.95, 2.5);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 5.2, 14), rustMat);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(0, 2.1, -1.2);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.55, 14), acidMat);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.set(0, 2.1, -1.2);
      grp.add(ch, cab, tank, stripe);
      g2.add(grp);
      obstacles.push({ minX: tx - 1.6, maxX: tx + 1.6, minZ: tz - 4.0, maxZ: tz + 4.0, minY: 0, maxY: 3.3, mapStage: 2 });
    });

    // Hazard Perimeter Wall + Corner Beacons + Top Floodlight Posts
    const addIndWall = (x: number, z: number, w: number, d: number) => {
      addBlock(2, x, 2.2, z, w, 4.4, d, concreteMat, true, false);
      addBlock(2, x, 0.75, z, w + 0.08, 0.55, d + 0.08, hazardMat, false, false);
      addBlock(2, x, 4.45, z, w + 0.2, 0.22, d + 0.2, darkMetalMat, false, false);
    };
    addIndWall(0, -54, 108, 1.1);
    addIndWall(0, 54, 108, 1.1);
    addIndWall(-54, 0, 1.1, 108);
    addIndWall(54, 0, 1.1, 108);

    // Reactor Core Rim Safety Bollards (InstancedMesh) & Acid-Vat Guard Rails
    const bollardCount = 16;
    const bollardGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.95, 8);
    const bollardCapGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.16, 8);
    const bollardInst = new THREE.InstancedMesh(bollardGeo, hazardMat, bollardCount);
    const bollardCapInst = new THREE.InstancedMesh(bollardCapGeo, cautionOrangeMat, bollardCount);
    const dum2 = new THREE.Object3D();
    for (let i = 0; i < bollardCount; i++) {
      const ang = (i / bollardCount) * Math.PI * 2;
      const bx = Math.cos(ang) * 5.2;
      const bz = Math.sin(ang) * 5.2;
      dum2.position.set(bx, 0.48, bz);
      dum2.rotation.set(0, ang, 0);
      dum2.scale.setScalar(1);
      dum2.updateMatrix();
      bollardInst.setMatrixAt(i, dum2.matrix);
      dum2.position.set(bx, 0.98, bz);
      dum2.updateMatrix();
      bollardCapInst.setMatrixAt(i, dum2.matrix);
    }
    bollardInst.instanceMatrix.needsUpdate = true;
    bollardCapInst.instanceMatrix.needsUpdate = true;
    bollardInst.geometry.computeBoundingSphere();
    bollardCapInst.geometry.computeBoundingSphere();
    g2.add(bollardInst, bollardCapInst);

    // Overhead Industrial Pipe Bridges & Cable Reels
    [
      [-26, 0, 18, true],
      [26, 0, 18, true],
      [0, -24, 18, false],
      [0, 24, 18, false],
    ].forEach(([px, pz, span, isZ]) => {
      const pNumX = px as number;
      const pNumZ = pz as number;
      const sp = span as number;
      addBlock(2, pNumX, 6.2, pNumZ, isZ ? 0.9 : sp, 0.55, isZ ? sp : 0.9, steelMat, false, false);
      const pipeRun = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, sp, 10), rustMat);
      pipeRun.position.set(pNumX, 6.75, pNumZ);
      if (isZ) pipeRun.rotation.x = Math.PI / 2;
      else pipeRun.rotation.z = Math.PI / 2;
      g2.add(pipeRun);
    });

    // Cable Reels & Control Terminal Units near Shipping Containers
    [
      [-34, -2],
      [34, 2],
      [-10, -35.5],
      [12, 35.5],
    ].forEach(([rx, rz]) => {
      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.72, 12), woodTrimMat);
      reel.rotation.z = Math.PI / 2;
      reel.position.set(rx, 0.68, rz);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.52, 10), darkMetalMat);
      cable.rotation.z = Math.PI / 2;
      cable.position.set(rx, 0.68, rz);
      g2.add(reel, cable);
      obstacles.push({ minX: rx - 0.75, maxX: rx + 0.75, minZ: rz - 0.75, maxZ: rz + 0.75, minY: 0, maxY: 1.4, mapStage: 2 });
    });

    // Distant Perimeter Cooling Towers & Slag Boulders outside Sector 2 Wall
    [
      [-76, -68],
      [76, -68],
      [-76, 68],
      [76, 68],
      [0, -80],
      [0, 80],
    ].forEach(([tx, tz]) => {
      const sil = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 8.2, 22, 14), concreteMat);
      sil.position.set(tx, 11, tz);
      const silRim = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 5.5, 4, 14), darkMetalMat);
      silRim.position.set(tx, 23, tz);
      g2.add(sil, silRim);
    });
    const slagGeo = new THREE.DodecahedronGeometry(2.1, 0);
    const slagInst = new THREE.InstancedMesh(slagGeo, concreteMat, 24);
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const [sx, sz] = placeOutsideSquare(ang, 54, 10 + (i % 4) * 9);
      dum2.position.set(sx, 0.8, sz);
      dum2.rotation.set(i * 0.5, i * 1.1, 0);
      const sc = 0.7 + (i % 3) * 0.45;
      dum2.scale.set(sc * 1.3, sc * 0.85, sc);
      dum2.updateMatrix();
      slagInst.setMatrixAt(i, dum2.matrix);
    }
    slagInst.instanceMatrix.needsUpdate = true;
    slagInst.geometry.computeBoundingSphere();
    g2.add(slagInst);

    // === EXTRA MAP 2 DETAILS: OVERHEAD GANTRY CRANES, DECON BOOTHS, PUMP SKIDS, FORKLIFTS & TRANSFORMERS ===
    const craneYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.46, metalness: 0.42 });
    const valveRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.45 });
    const tireMat2 = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 });
    const beaconAmberMat2 = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const deconCurtainMat = new THREE.MeshStandardMaterial({
      color: 0x86efac,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
    });

    // 1. Two Heavy Yellow Overhead Gantry Cranes spanning the N/S Corridor
    [-34, 34].forEach((gz) => {
      const crane = new THREE.Group();
      crane.position.set(0, 0, gz);
      [-7.4, 7.4].forEach((lx) => {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 3.2), concreteMat);
        foot.position.set(lx, 0.32, 0);
        const legF = new THREE.Mesh(new THREE.BoxGeometry(0.48, 8.3, 0.48), craneYellowMat);
        legF.position.set(lx, 4.45, 0.85);
        legF.rotation.x = -0.14;
        legF.castShadow = true;
        const legB = new THREE.Mesh(new THREE.BoxGeometry(0.48, 8.3, 0.48), craneYellowMat);
        legB.position.set(lx, 4.45, -0.85);
        legB.rotation.x = 0.14;
        legB.castShadow = true;
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 2.2), darkMetalMat);
        cross.position.set(lx, 4.2, 0);
        crane.add(foot, legF, legB, cross);
        obstacles.push({ minX: lx - 0.8, maxX: lx + 0.8, minZ: gz - 1.65, maxZ: gz + 1.65, minY: 0, maxY: 8.6, mapStage: 2 });
      });
      // Main overhead yellow box girder + trolley + hoist cables + suspended hook
      const girder = new THREE.Mesh(new THREE.BoxGeometry(16.6, 1.05, 1.15), craneYellowMat);
      girder.position.set(0, 8.55, 0);
      girder.castShadow = true;
      const stripeG = new THREE.Mesh(new THREE.BoxGeometry(16.7, 0.34, 1.2), hazardMat);
      stripeG.position.set(0, 8.18, 0);
      const trolley = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.62, 1.55), darkMetalMat);
      trolley.position.set(gz < 0 ? -1.8 : 1.8, 7.85, 0);
      const hookX = gz < 0 ? -1.8 : 1.8;
      [-0.22, 0.22].forEach((cx) => {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), steelMat);
        cable.position.set(hookX + cx, 6.6, 0);
        crane.add(cable);
      });
      const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.52), hazardMat);
      hookBlock.position.set(hookX, 5.45, 0);
      const craneBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), beaconAmberMat2);
      craneBeacon.position.set(0, 9.25, 0);
      const cHalo = createBloomHalo(BLOOM_TEXTURES.amber, 2.8, 0.65);
      cHalo.position.set(0, 9.25, 0);
      crane.add(girder, stripeG, trolley, hookBlock, craneBeacon, cHalo);
      g2.add(crane);
    });

    // 2. Two Hazmat Decontamination Walk-Through Booths
    [
      [-15, -6.8],
      [15, 6.8],
    ].forEach(([dx, dz]) => {
      const booth = new THREE.Group();
      booth.position.set(dx, 0, dz);
      const floorGrate = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 2.4), grateMat);
      floorGrate.position.y = 0.06;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 2.6), hazardMat);
      roof.position.y = 3.1;
      [
        [-1.35, -1.15],
        [1.35, -1.15],
        [-1.35, 1.15],
        [1.35, 1.15],
      ].forEach(([px, pz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.05, 8), steelMat);
        post.position.set(px, 1.52, pz);
        booth.add(post);
      });
      // Translucent side decon curtains + pressurized chemical tank + green light bar
      const curtL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 2.1), deconCurtainMat);
      curtL.position.set(-1.32, 1.65, 0);
      const curtR = curtL.clone();
      curtR.position.x = 1.32;
      const chemTank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.7, 10), craneYellowMat);
      chemTank.position.set(1.75, 0.9, 0);
      const stripG = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.14), acidMat);
      stripG.position.set(0, 2.95, 1.25);
      booth.add(floorGrate, roof, curtL, curtR, chemTank, stripG);
      g2.add(booth);
    });

    // 3. Four Industrial Cooling Pump Skids with Pressure Vessels & Red Valve Wheels
    [
      [-38, -24, 0],
      [38, -24, Math.PI],
      [-38, 24, 0],
      [38, 24, Math.PI],
    ].forEach(([px, pz, ry]) => {
      const skid = new THREE.Group();
      skid.position.set(px, 0, pz);
      skid.rotation.y = ry;
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 2.2), darkMetalMat);
      base.position.y = 0.14;
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.6, 12), steelMat);
      motor.rotation.z = Math.PI / 2;
      motor.position.set(-0.6, 0.85, 0);
      motor.castShadow = true;
      const vessel = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 2.35, 12), rustMat);
      vessel.position.set(0.95, 1.45, 0);
      vessel.castShadow = true;
      const vesselBand = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.34, 12), hazardMat);
      vesselBand.position.set(0.95, 1.65, 0);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.55, 8), steelMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0.18, 1.45, 0);
      const valve = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 14), valveRedMat);
      valve.position.set(0.18, 1.45, 0.24);
      const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.08), techPanelAmberMat);
      gauge.position.set(-0.6, 1.55, 0.45);
      skid.add(base, motor, vessel, vesselBand, pipe, valve, gauge);
      g2.add(skid);
      obstacles.push({ minX: px - 1.8, maxX: px + 1.8, minZ: pz - 1.2, maxZ: pz + 1.2, minY: 0, maxY: 2.7, mapStage: 2 });
    });

    // 4. Two Industrial Forklifts Lifting Biohazard Drum Pallets
    [
      [-21, -38, 0.45],
      [21, 38, -2.65],
    ].forEach(([fx, fz, ry]) => {
      const fl = new THREE.Group();
      fl.position.set(fx, 0, fz);
      fl.rotation.y = ry;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 2.4), craneYellowMat);
      body.position.set(0, 0.72, -0.2);
      body.castShadow = true;
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.85, 0.65), darkMetalMat);
      counter.position.set(0, 0.72, -1.35);
      // Roll-cage overhead guard
      [
        [-0.65, 0.45],
        [0.65, 0.45],
        [-0.65, -0.95],
        [0.65, -0.95],
      ].forEach(([cx, cz]) => {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), darkMetalMat);
        bar.position.set(cx, 1.75, cz);
        fl.add(bar);
      });
      const cageRoof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.55), darkMetalMat);
      cageRoof.position.set(0, 2.4, -0.25);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), beaconAmberMat2);
      beacon.position.set(0, 2.54, -0.7);
      // Mast rails + forks + pallet + 2 glowing waste barrels
      [-0.45, 0.45].forEach((mx) => {
        const mast = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.16), darkMetalMat);
        mast.position.set(mx, 1.45, 1.05);
        const fork = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 1.35), steelMat);
        fork.position.set(mx, 0.36, 1.75);
        fl.add(mast, fork);
      });
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 1.3), woodTrimMat);
      pallet.position.set(0, 0.46, 1.78);
      [-0.36, 0.36].forEach((bx) => {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 10), new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.55, metalness: 0.45 }));
        barrel.position.set(bx, 0.98, 1.78);
        const glowTop = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 8), acidMat);
        glowTop.position.set(bx, 1.46, 1.78);
        fl.add(barrel, glowTop);
      });
      [
        [-0.82, 0.65],
        [0.82, 0.65],
        [-0.82, -1.0],
        [0.82, -1.0],
      ].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10), tireMat2);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.32, wz);
        fl.add(w);
      });
      fl.add(body, counter, cageRoof, beacon, pallet);
      g2.add(fl);
      obstacles.push({ minX: fx - 1.5, maxX: fx + 1.5, minZ: fz - 1.9, maxZ: fz + 1.9, minY: 0, maxY: 2.6, mapStage: 2 });
    });

    // 5. High-Voltage Perimeter Transformer Banks & Toxic Acid Spill Puddles
    [
      [-49, -12],
      [-49, 12],
      [49, -12],
      [49, 12],
    ].forEach(([tx, tz]) => {
      const tf = new THREE.Group();
      tf.position.set(tx, 0, tz);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.26, 3.6), concreteMat);
      pad.position.y = 0.13;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.35, 2.8), steelMat);
      body.position.y = 1.42;
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.28, 2.86), hazardMat);
      band.position.y = 0.56;
      tf.add(pad, body, band);
      [-0.85, 0, 0.85].forEach((iz) => {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.95, 8), stoneMat);
        ins.position.set(0, 3.05, iz);
        tf.add(ins);
      });
      g2.add(tf);
      obstacles.push({ minX: tx - 1.35, maxX: tx + 1.35, minZ: tz - 1.85, maxZ: tz + 1.85, minY: 0, maxY: 3.5, mapStage: 2 });
    });

    [
      [-10.8, -11.5, 1.45],
      [10.8, 11.5, 1.35],
      [-11.2, 15.8, 1.2],
      [11.2, -15.8, 1.3],
    ].forEach(([sx, sz, rad]) => {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(rad, 14), acidMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(sx, 0.045, sz);
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), acidMat);
      bubble.position.set(sx + 0.28, 0.08, sz - 0.18);
      g2.add(puddle, bubble);
    });
  }

  // =========================================================================
  // MAP 3: BIO-RESEARCH CITADEL (Waves 21+)
  // =========================================================================
  const dnaGroup = new THREE.Group();
  {
    const g3 = mapGroups[3];

    const citadelFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.MeshStandardMaterial({ map: createCitadelFloorTexture(), roughness: 0.42, metalness: 0.28 })
    );
    citadelFloor.rotation.x = -Math.PI / 2;
    citadelFloor.receiveShadow = true;
    g3.add(citadelFloor);

    // Illuminated Cyan Cleanroom Corridors + Sub-floor Conduit Channels + Grates
    const corrMat = new THREE.MeshStandardMaterial({ map: prepTex(createCitadelCorridorTexture()), roughness: 0.35, metalness: 0.3 });
    const corrNS = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 106), corrMat);
    corrNS.rotation.x = -Math.PI / 2;
    corrNS.position.y = 0.03;
    const corrEW = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 106), corrMat);
    corrEW.rotation.x = -Math.PI / 2;
    corrEW.rotation.z = Math.PI / 2;
    corrEW.position.y = 0.04;
    g3.add(corrNS, corrEW);

    // Floor grates & glowing conduit rails linking Cryo-Pods & Center Core
    [
      [-12, 0],
      [12, 0],
      [0, -12],
      [0, 12],
      [0, -28],
      [0, 28],
    ].forEach(([gx, gz]) => {
      const gr = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), grateMat);
      gr.rotation.x = -Math.PI / 2;
      if (Math.abs(gx) > 5) gr.rotation.z = Math.PI / 2;
      gr.position.set(gx, 0.052, gz);
      g3.add(gr);
    });

    // Full Vaulted Citadel Ceiling + Structural Titanium Trusses + Neon Light Strips
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(114, 114),
      new THREE.MeshStandardMaterial({ color: 0x0a1020, roughness: 0.85, side: THREE.DoubleSide })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 14.8;
    g3.add(ceiling);

    const neonCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const neonPurple = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    for (let pos = -36; pos <= 36; pos += 18) {
      addBlock(3, pos, 14.3, 0, 0.7, 0.9, 108, darkMetalMat, false, false);
      addBlock(3, 0, 14.3, pos, 108, 0.9, 0.7, darkMetalMat, false, false);
      addBlock(3, pos, 13.8, 0, 0.16, 0.12, 104, neonCyan, false, false);
    }

    // 4 Cleanroom Quarantine Corridor Scanner Archways
    [
      [0, -22, true],
      [0, 22, true],
      [-22, 0, false],
      [22, 0, false],
    ].forEach(([ax, az, isNS]) => {
      const numX = ax as number;
      const numZ = az as number;
      const ns = isNS as boolean;
      addBlock(3, ns ? numX - 4.4 : numX, 2.75, ns ? numZ : numZ - 4.4, 0.55, 5.5, 0.55, darkMetalMat, false, false);
      addBlock(3, ns ? numX + 4.4 : numX, 2.75, ns ? numZ : numZ + 4.4, 0.55, 5.5, 0.55, darkMetalMat, false, false);
      addBlock(3, numX, 5.35, numZ, ns ? 9.4 : 0.75, 0.65, ns ? 0.75 : 9.4, steelMat, false, false);
      addBlock(3, numX, 4.98, numZ, ns ? 8.6 : 0.22, 0.12, ns ? 0.22 : 8.6, neonCyan, false, false);
    });

    // Upper Mezzanine Observation Balconies with Glass Balustrades along Citadel Walls
    [
      [0, -51.4, 96, 4.2, true],
      [0, 51.4, 96, 4.2, true],
      [-51.4, 0, 4.2, 96, false],
      [51.4, 0, 4.2, 96, false],
    ].forEach(([bx, bz, bw, bd, isNS]) => {
      const mx = bx as number;
      const mz = bz as number;
      const w = bw as number;
      const d = bd as number;
      const ns = isNS as boolean;
      addBlock(3, mx, 6.4, mz, w, 0.35, d, darkMetalMat, false, false);
      const railOff = ns ? (mz < 0 ? 1.9 : -1.9) : (mx < 0 ? 1.9 : -1.9);
      addBlock(3, ns ? mx : mx + railOff, 7.15, ns ? mz + railOff : mz, ns ? w : 0.12, 1.1, ns ? 0.12 : d, glassMat, false, false);
      addBlock(3, ns ? mx : mx + railOff, 7.72, ns ? mz + railOff : mz, ns ? w : 0.18, 0.1, ns ? 0.18 : d, neonCyan, false, false);
    });

    // Outer Cleanroom Containment Walls + Vertical Neon Pillars + Tech Telemetry Consoles
    const labWallTexMat = new THREE.MeshStandardMaterial({ map: prepTex(createLabTileTexture()), roughness: 0.35, metalness: 0.22 });
    addBlock(3, 0, 7.4, -54, 108, 14.8, 1.2, labWallTexMat, true, false);
    addBlock(3, 0, 7.4, 54, 108, 14.8, 1.2, labWallTexMat, true, false);
    addBlock(3, -54, 7.4, 0, 1.2, 14.8, 108, labWallTexMat, true, false);
    addBlock(3, 54, 7.4, 0, 1.2, 14.8, 108, labWallTexMat, true, false);

    for (let p = -40; p <= 40; p += 20) {
      [
        [p, -53.2],
        [p, 53.2],
        [-53.2, p],
        [53.2, p],
      ].forEach(([px, pz]) => {
        addBlock(3, px, 7.4, pz, 0.85, 14.6, 0.85, darkMetalMat, false, false);
        addBlock(3, px, 7.4, pz, 0.2, 13.8, 0.2, neonCyan, false, false);
      });
    }
    [
      [-10, -52.8],
      [10, -52.8],
      [-10, 52.8],
      [10, 52.8],
    ].forEach(([tx, tz]) => {
      addBlock(3, tx, 2.8, tz, 3.6, 2.2, 0.25, techPanelCyanMat, false, false);
    });

    // Central Bio-Core Platform + Upper Emitter + 24-Rung Rotating DNA Double Helix
    const platBase = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 0.55, 16), darkMetalMat);
    platBase.position.set(0, 0.28, 0);
    const platGlow = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.1, 8, 32), neonCyan);
    platGlow.rotation.x = Math.PI / 2;
    platGlow.position.set(0, 0.58, 0);
    const topEmitter = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 1.4, 12), darkMetalMat);
    topEmitter.position.set(0, 13.9, 0);
    const dnaHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 14, 0.65);
    dnaHalo.position.set(0, 6.5, 0);
    g3.add(platBase, platGlow, topEmitter, dnaHalo);
    flickeringLights.push({
      x: 0,
      y: 6.5,
      z: 0,
      colorHex: 0x38bdf8,
      distance: 42,
      decay: 1.2,
      halo: dnaHalo,
      baseIntensity: 50,
      phase: 1.2,
      mapStage: 3,
    });

    dnaGroup.position.set(0, 0, 0);
    const rungMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.45 });
    for (let i = 0; i < 24; i++) {
      const ang = i * 0.42;
      const y = 1.0 + i * 0.52;
      const r = 1.8;
      const x1 = Math.cos(ang) * r;
      const z1 = Math.sin(ang) * r;
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), neonCyan);
      s1.position.set(x1, y, z1);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), neonPurple);
      s2.position.set(-x1, y, -z1);
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, r * 2, 6), rungMat);
      rung.position.set(0, y, 0);
      rung.rotation.z = Math.PI / 2;
      rung.rotation.y = -ang;
      dnaGroup.add(s1, s2, rung);
    }
    g3.add(dnaGroup);
    obstacles.push({ minX: -2.4, maxX: 2.4, minZ: -2.4, maxZ: 2.4, minY: 0, maxY: 14, mapStage: 3 });

    // 4 High-Tech Enterable Research Labs
    const labFloorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.4 });
    const labRoofMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
    const cryoGlass = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.45,
    });

    const buildCitadelLab = (
      name: string,
      cx: number,
      cz: number,
      doorSide: 'N' | 'S' | 'E' | 'W',
      accentHex: number,
      theme: 'cryo' | 'genetics' | 'weapons' | 'surgery'
    ) => {
      const w = 14;
      const d = 12;
      const h = 5.0;
      const t = 0.45;
      houseSpots.push({ x: cx, z: cz, mapStage: 3, name });
      houseZones.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, mapStage: 3, name });
      addBlock(3, cx, 0.06, cz, w - 0.2, 0.12, d - 0.2, labFloorMat, false, false);

      // Armored titanium corner columns
      [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [-w / 2, d / 2],
        [w / 2, d / 2],
      ].forEach(([qx, qz]) => {
        addBlock(3, cx + qx, h / 2, cz + qz, 0.7, h + 0.15, 0.7, darkMetalMat, false, true);
      });

      (['N', 'S', 'E', 'W'] as const).forEach((side) => {
        const isNS = side === 'N' || side === 'S';
        const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
        const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;
        if (side === doorSide) {
          buildDoorWall(3, name, cx, cz, w, d, h, t, side, labWallTexMat, labRoofMat, accentHex, BLOOM_TEXTURES.cyan, 0x334155);
        } else {
          buildWindowWall(3, wx, wz, isNS ? w : d, h, t, isNS, labWallTexMat, darkMetalMat, cryoGlass);
        }
      });

      // Multi-tier lab roof + neon perimeter strip + HVAC scrubber
      addBlock(3, cx, h + 0.22, cz, w + 0.6, 0.44, d + 0.6, labRoofMat, false, true);
      addBlock(3, cx, h + 0.48, cz, w + 0.72, 0.12, d + 0.72, new THREE.MeshBasicMaterial({ color: accentHex }), false, false);
      addBlock(3, cx, h + 1.15, cz, 4.2, 1.1, 3.2, steelMat, false, false);

      // Interior lab furniture
      addBlock(3, cx - 3.6, 0.65, cz, 1.3, 1.2, 1.3, darkMetalMat, true, false);
      if (theme === 'cryo') {
        addBlock(3, cx + 2.8, 0.55, cz, 2.8, 0.9, 1.4, darkMetalMat, true, false);
        const dewar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.2, 12), cryoGlass);
        dewar.position.set(cx + 4.4, 1.1, cz - 2.6);
        g3.add(dewar);
      } else if (theme === 'genetics') {
        addBlock(3, cx + 2.8, 0.5, cz, 1.4, 0.9, 3.8, steelMat, true, false);
        [-1.1, 0, 1.1].forEach((tz) => {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 10), neonPurple);
          tube.position.set(cx + 2.8, 1.75, cz + tz);
          g3.add(tube);
        });
      } else if (theme === 'weapons') {
        addBlock(3, cx + 3.6, 1.3, cz, 1.0, 2.5, 4.2, darkMetalMat, true, false);
        addBlock(3, cx + 3.05, 1.3, cz, 0.08, 0.14, 3.6, new THREE.MeshBasicMaterial({ color: 0xf59e0b }), false, false);
      } else {
        addBlock(3, cx + 2.6, 0.52, cz, 2.8, 0.85, 1.25, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 }), true, false);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 0.25, 12), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
        lamp.position.set(cx + 2.6, h - 0.8, cz);
        g3.add(lamp);
      }

      // Interior cleanroom ceiling LED panel + bright lab lighting
      const ledFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.6), darkMetalMat);
      ledFrame.position.set(cx, h - 0.14, cz);
      const ledPanel = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.07, 1.3), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
      ledPanel.position.set(cx, h - 0.21, cz);
      const labHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 3.6, 0.6);
      labHalo.position.set(cx, h - 0.4, cz);
      g3.add(ledFrame, ledPanel, labHalo);
      flickeringLights.push({
        x: cx,
        y: h - 0.8,
        z: cz,
        colorHex: 0xe0f2fe,
        distance: 26,
        decay: 1.25,
        halo: labHalo,
        baseIntensity: 32,
        phase: cx * 0.4 + cz,
        mapStage: 3,
      });
    };

    buildCitadelLab('Cryo Lab', -26, -24, 'S', 0x38bdf8, 'cryo');
    buildCitadelLab('Genetics Lab', 26, -24, 'S', 0xc084fc, 'genetics');
    buildCitadelLab('Weapons Lab', -26, 24, 'N', 0xf59e0b, 'weapons');
    buildCitadelLab('Surgery Bay', 26, 24, 'N', 0x10b981, 'surgery');

    // 4 Upgraded Mutant Cryo-Pods with Silhouettes Inside
    const mutantMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    [
      [-12, -12],
      [12, -12],
      [-12, 12],
      [12, 12],
    ].forEach(([px, pz]) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.55, 12), darkMetalMat);
      base.position.set(px, 0.28, pz);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.35, 0.55, 12), darkMetalMat);
      cap.position.set(px, 4.2, pz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.07, 8, 24), neonCyan);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(px, 0.58, pz);
      const glassCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 3.5, 14), cryoGlass);
      glassCyl.position.set(px, 2.3, pz);
      const mutant = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 1.1, 6, 8), mutantMat);
      mutant.position.set(px, 2.25, pz);
      const podHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 4.0, 0.52);
      podHalo.position.set(px, 2.3, pz);
      g3.add(base, cap, ring, glassCyl, mutant, podHalo);
      // Overhead cryogenic coolant conduit connecting pod top to upper ceiling ring
      const pipeUp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 9.6, 8), steelMat);
      pipeUp.position.set(px, 9.2, pz);
      g3.add(pipeUp);
      obstacles.push({ minX: px - 1.45, maxX: px + 1.45, minZ: pz - 1.45, maxZ: pz + 1.45, minY: 0, maxY: 4.5, mapStage: 3 });
    });

    // 6 Neon-Trimmed Server Rack Cover Barricades with Tech Screen Panels
    [
      [-38, 0],
      [38, 0],
      [0, -34],
      [0, 34],
      [-12, 36],
      [12, -36],
    ].forEach(([bx, bz]) => {
      const isX = Math.abs(bz) > 20;
      addBlock(3, bx, 1.15, bz, isX ? 4.4 : 1.2, 2.3, isX ? 1.2 : 4.4, darkMetalMat, true, true);
      addBlock(3, bx, 1.25, bz, isX ? 4.1 : 1.28, 1.5, isX ? 1.28 : 4.1, techPanelCyanMat, false, false);
      addBlock(3, bx, 2.35, bz, isX ? 4.45 : 1.25, 0.1, isX ? 1.25 : 4.45, neonCyan, false, false);
    });

    // === EXTRA MAP 3 DETAILS: HOLOGRAPHIC COMMAND TABLES, ROBOTIC ARMS, SPECIMEN CLUSTERS, CRYO TANKS & LAB CARTS ===
    const holoMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, wireframe: true });
    const holoCoreMat = new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.72 });
    const frostSilverMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });
    const vialEmeraldMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });

    // 1. Two Holographic Tactical Command Tables (North & South Main Atrium)
    [
      [0, -43],
      [0, 43],
    ].forEach(([hx, hz]) => {
      const tbl = new THREE.Group();
      tbl.position.set(hx, 0, hz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.1, 0.48, 8), darkMetalMat);
      base.position.y = 0.24;
      const baseRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.06, 8, 24), neonCyan);
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.5;
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 1.85, 0.45, 8), steelMat);
      deck.position.y = 0.92;
      const glassTop = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.95, 0.06, 8), cryoGlass);
      glassTop.position.y = 1.18;
      // Floating wireframe holographic globe + twin orbital rings
      const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.82, 1), holoMat);
      globe.position.y = 2.28;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), holoCoreMat);
      core.position.y = 2.28;
      const orb1 = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.035, 8, 24), neonCyan);
      orb1.position.y = 2.28;
      orb1.rotation.set(0.65, 0.3, 0);
      const orb2 = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.03, 8, 24), neonPurple);
      orb2.position.y = 2.28;
      orb2.rotation.set(-0.55, 0.8, 0.3);
      const halo = createBloomHalo(BLOOM_TEXTURES.cyan, 4.4, 0.55);
      halo.position.y = 2.28;
      tbl.add(base, baseRing, deck, glassTop, globe, core, orb1, orb2, halo);
      g3.add(tbl);
      obstacles.push({ minX: hx - 2.15, maxX: hx + 2.15, minZ: hz - 2.15, maxZ: hz + 2.15, minY: 0, maxY: 1.5, mapStage: 3 });
    });

    // 2. Four Articulated Robotic Bio-Surgical / Fabrication Arms on Pedestals
    [
      [-14, -24, Math.PI * 0.25],
      [14, -24, -Math.PI * 0.25],
      [-14, 24, Math.PI * 0.75],
      [14, 24, -Math.PI * 0.75],
    ].forEach(([rx, rz, ry]) => {
      const arm = new THREE.Group();
      arm.position.set(rx, 0, rz);
      arm.rotation.y = ry;
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.65, 12), darkMetalMat);
      ped.position.y = 0.32;
      const servoRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.055, 8, 16), neonCyan);
      servoRing.rotation.x = Math.PI / 2;
      servoRing.position.y = 0.68;
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 0.6, 10), steelMat);
      turret.position.y = 0.96;
      const lowerBoom = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.9, 0.32), frostSilverMat);
      lowerBoom.position.set(0, 1.95, 0.28);
      lowerBoom.rotation.x = 0.32;
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), neonPurple);
      elbow.position.set(0, 2.82, 0.62);
      const upperBoom = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.5, 0.24), darkMetalMat);
      upperBoom.position.set(0, 2.75, 1.28);
      upperBoom.rotation.x = 1.48;
      const emitter = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 8), neonCyan);
      emitter.position.set(0, 2.66, 2.08);
      emitter.rotation.x = Math.PI / 2;
      arm.add(ped, servoRing, turret, lowerBoom, elbow, upperBoom, emitter);
      g3.add(arm);
      obstacles.push({ minX: rx - 1.05, maxX: rx + 1.05, minZ: rz - 1.05, maxZ: rz + 1.05, minY: 0, maxY: 3.0, mapStage: 3 });
    });

    // 3. Four Specimen Bio-Containment Clusters (Triple Micro-Pods + Telemetry Console)
    [
      [-38, -14, Math.PI / 2],
      [38, -14, -Math.PI / 2],
      [-38, 14, Math.PI / 2],
      [38, 14, -Math.PI / 2],
    ].forEach(([sx, sz, ry]) => {
      const cl = new THREE.Group();
      cl.position.set(sx, 0, sz);
      cl.rotation.y = ry;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.42, 1.6), darkMetalMat);
      plat.position.y = 0.21;
      const capBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 1.5), steelMat);
      capBar.position.y = 2.92;
      cl.add(plat, capBar);
      [-1.15, 0, 1.15].forEach((ox, idx) => {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2.35, 12), cryoGlass);
        cyl.position.set(ox, 1.6, 0);
        const core = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.16, 0.55, 6, 8),
          idx === 1 ? neonPurple : vialEmeraldMat
        );
        core.position.set(ox, 1.62, 0);
        cl.add(cyl, core);
      });
      const monitor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.08), techPanelCyanMat);
      monitor.position.set(0, 3.38, 0.72);
      cl.add(monitor);
      g3.add(cl);
      const halfX = Math.abs(Math.sin(ry)) > 0.5 ? 0.95 : 1.95;
      const halfZ = Math.abs(Math.sin(ry)) > 0.5 ? 1.95 : 0.95;
      obstacles.push({ minX: sx - halfX, maxX: sx + halfX, minZ: sz - halfZ, maxZ: sz + halfZ, minY: 0, maxY: 3.4, mapStage: 3 });
    });

    // 4. Four Horizontal Cryogenic Liquid-Nitrogen Tank Banks (Corner Service Bays)
    [
      [-45, -36],
      [45, -36],
      [-45, 36],
      [45, 36],
    ].forEach(([cx, cz]) => {
      const bank = new THREE.Group();
      bank.position.set(cx, 0, cz);
      [-1.05, 1.05].forEach((oz) => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 4.4, 14), frostSilverMat);
        tank.rotation.z = Math.PI / 2;
        tank.position.set(0, 1.25, oz);
        tank.castShadow = true;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.79, 0.28, 14), neonCyan);
        band.rotation.z = Math.PI / 2;
        band.position.set(0, 1.25, oz);
        const saddleL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.85, 1.3), darkMetalMat);
        saddleL.position.set(-1.35, 0.42, oz);
        const saddleR = saddleL.clone();
        saddleR.position.x = 1.35;
        bank.add(tank, band, saddleL, saddleR);
      });
      const header = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.3, 8), steelMat);
      header.rotation.x = Math.PI / 2;
      header.position.set(0, 2.15, 0);
      bank.add(header);
      g3.add(bank);
      obstacles.push({ minX: cx - 2.35, maxX: cx + 2.35, minZ: cz - 1.9, maxZ: cz + 1.9, minY: 0, maxY: 2.3, mapStage: 3 });
    });

    // 5. Mobile Cleanroom Research Carts & Suspended Overhead Corridor Light-Bar Trusses
    [
      [-18.2, -17.5],
      [18.2, -17.5],
      [-18.2, 17.5],
      [18.2, 17.5],
    ].forEach(([lx, lz]) => {
      const cart = new THREE.Group();
      cart.position.set(lx, 0, lz);
      const shelf1 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.8), frostSilverMat);
      shelf1.position.y = 0.34;
      const shelf2 = shelf1.clone();
      shelf2.position.y = 0.96;
      [
        [-0.6, -0.34],
        [0.6, -0.34],
        [-0.6, 0.34],
        [0.6, 0.34],
      ].forEach(([px, pz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 6), steelMat);
        leg.position.set(px, 0.56, pz);
        cart.add(leg);
      });
      [-0.36, -0.12, 0.12, 0.36].forEach((vx, idx) => {
        const vial = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 0.28, 8),
          idx % 2 === 0 ? neonCyan : vialEmeraldMat
        );
        vial.position.set(vx, 1.14, 0);
        cart.add(vial);
      });
      cart.add(shelf1, shelf2);
      g3.add(cart);
      obstacles.push({
        minX: lx - 0.85,
        maxX: lx + 0.85,
        minZ: lz - 0.55,
        maxZ: lz + 0.55,
        minY: 0,
        maxY: 1.3,
        mapStage: 3,
      });
    });

    [
      [0, -10, true],
      [0, 10, true],
      [-10, 0, false],
      [10, 0, false],
    ].forEach(([ox, oz, isNS]) => {
      const nx = ox as number;
      const nz = oz as number;
      const ns = isNS as boolean;
      addBlock(3, nx, 9.2, nz, ns ? 6.8 : 0.45, 0.32, ns ? 0.45 : 6.8, darkMetalMat, false, false);
      addBlock(3, nx, 9.0, nz, ns ? 6.2 : 0.18, 0.09, ns ? 0.18 : 6.2, neonCyan, false, false);
      [-2.8, 2.8].forEach((off) => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 5.4, 6), steelMat);
        rod.position.set(ns ? nx + off : nx, 12.0, ns ? nz : nz + off);
        g3.add(rod);
      });
    });
  }

  // =========================================================================
  // MAP 4: OBSIDIAN RIFT NEXUS (Waves 31+)
  // =========================================================================
  const riftGroup = new THREE.Group();
  const riftRings: THREE.Mesh[] = [];
  {
    const g4 = mapGroups[4];

    // Volcanic slag outer floor + armored obsidian combat deck
    const outerVolcanic = new THREE.Mesh(
      new THREE.PlaneGeometry(290, 290),
      new THREE.MeshStandardMaterial({ color: 0x16090c, roughness: 0.96, metalness: 0.1 })
    );
    outerVolcanic.rotation.x = -Math.PI / 2;
    outerVolcanic.position.y = -0.06;
    g4.add(outerVolcanic);

    const obsidianFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(124, 124),
      new THREE.MeshStandardMaterial({ map: prepTex(createObsidianFloorTexture()), roughness: 0.5, metalness: 0.32 })
    );
    obsidianFloor.rotation.x = -Math.PI / 2;
    obsidianFloor.receiveShadow = true;
    g4.add(obsidianFloor);

    // Intersecting Obsidian Tactical Causeways + Storm Drains
    const nexusRoadMat = new THREE.MeshStandardMaterial({ map: prepTex(createNexusRoadTexture()), roughness: 0.44, metalness: 0.35 });
    const nexusRoadNS = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 108), nexusRoadMat);
    nexusRoadNS.rotation.x = -Math.PI / 2;
    nexusRoadNS.position.y = 0.03;
    nexusRoadNS.receiveShadow = true;
    const nexusRoadEW = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 108), nexusRoadMat);
    nexusRoadEW.rotation.x = -Math.PI / 2;
    nexusRoadEW.rotation.z = Math.PI / 2;
    nexusRoadEW.position.y = 0.04;
    nexusRoadEW.receiveShadow = true;
    g4.add(nexusRoadNS, nexusRoadEW);

    [
      [-11, 0],
      [11, 0],
      [0, -11],
      [0, 11],
      [0, -28],
      [0, 28],
    ].forEach(([gx, gz]) => {
      const gr = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), grateMat);
      gr.rotation.x = -Math.PI / 2;
      if (Math.abs(gx) > 5) gr.rotation.z = Math.PI / 2;
      gr.position.set(gx, 0.052, gz);
      g4.add(gr);
    });

    // Shared Map 4 materials
    const obsidianWallMat = new THREE.MeshStandardMaterial({ map: prepTex(createObsidianWallTexture()), roughness: 0.42, metalness: 0.48 });
    const obsidianArmorMat = new THREE.MeshStandardMaterial({ color: 0x18131c, roughness: 0.42, metalness: 0.72 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const crimsonNeonMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const riftVioletMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    const magmaGlassMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xea580c,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.5,
    });
    const moltenLavaMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

    // Outer Caldera Basalt Spires & Glowing Magma Horizon Rim (strictly outside ±54m square walls)
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      const spireRad = 3.2 + (i % 3) * 1.1;
      const [sx, sz] = placeOutsideSquare(ang, 54, spireRad + 9 + (i % 3) * 9);
      const spireH = 14 + (i % 5) * 4.5;
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(spireRad, spireH, 6),
        obsidianArmorMat
      );
      spire.position.set(sx, spireH / 2 - 0.5, sz);
      spire.rotation.y = i * 0.5;
      g4.add(spire);
      if (i % 4 === 0) {
        const glowVein = new THREE.Mesh(new THREE.BoxGeometry(0.45, spireH * 0.6, 0.45), emberMat);
        glowVein.position.set(sx * 0.96, spireH * 0.35, sz * 0.96);
        g4.add(glowVein);
      }
    }

    // Perimeter Obsidian Citadel Battlements (54m radius) + Glowing Ember Braziers + Corner Bastion Watchtowers
    addBlock(4, 0, 2.75, -54, 108, 5.5, 1.4, obsidianWallMat, true, true);
    addBlock(4, 0, 2.75, 54, 108, 5.5, 1.4, obsidianWallMat, true, true);
    addBlock(4, -54, 2.75, 0, 1.4, 5.5, 108, obsidianWallMat, true, true);
    addBlock(4, 54, 2.75, 0, 1.4, 5.5, 108, obsidianWallMat, true, true);

    for (let p = -44; p <= 44; p += 22) {
      [
        [p, -53.0],
        [p, 53.0],
        [-53.0, p],
        [53.0, p],
      ].forEach(([bx, bz]) => {
        addBlock(4, bx, 3.0, bz, 0.95, 6.0, 0.95, obsidianArmorMat, true, false);
        addBlock(4, bx, 6.18, bz, 1.25, 0.35, 1.25, darkMetalMat, false, false);
        const fire = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), emberMat);
        fire.position.set(bx, 6.65, bz);
        const bHalo = createBloomHalo(BLOOM_TEXTURES.amber, 3.8, 0.52);
        bHalo.position.set(bx, 6.75, bz);
        g4.add(fire, bHalo);
      });
    }

    [
      [-53.2, -53.2],
      [53.2, -53.2],
      [-53.2, 53.2],
      [53.2, 53.2],
    ].forEach(([tx, tz]) => {
      addBlock(4, tx, 5.5, tz, 4.4, 11.0, 4.4, obsidianArmorMat, true, true);
      addBlock(4, tx, 11.3, tz, 5.1, 0.6, 5.1, steelMat, false, false);
      addBlock(4, tx, 9.5, tz, 4.6, 0.2, 4.6, crimsonNeonMat, false, false);
      const tHalo = createBloomHalo(BLOOM_TEXTURES.red, 6.5, 0.55);
      tHalo.position.set(tx, 12.2, tz);
      g4.add(tHalo);
    });

    // Centerpiece Hero Monument (0, 0): Obsidian Singularity Rift Core + Gyroscopic Containment Rings
    const riftPlinth1 = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.9, 0.55, 8), obsidianArmorMat);
    riftPlinth1.position.set(0, 0.28, 0);
    riftPlinth1.receiveShadow = true;
    const riftPlinth2 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.7, 0.45, 8), darkMetalMat);
    riftPlinth2.position.set(0, 0.78, 0);
    const riftRingBase = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.11, 8, 32), emberMat);
    riftRingBase.rotation.x = Math.PI / 2;
    riftRingBase.position.set(0, 1.02, 0);
    g4.add(riftPlinth1, riftPlinth2, riftRingBase);

    [
      [-2.8, -2.8],
      [2.8, -2.8],
      [-2.8, 2.8],
      [2.8, 2.8],
    ].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 5.8, 0.75), obsidianWallMat);
      col.position.set(px, 3.2, pz);
      col.lookAt(0, 5.2, 0);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 4), emberMat);
      tip.position.set(px * 0.85, 6.2, pz * 0.85);
      g4.add(col, tip);
    });

    riftGroup.position.set(0, 4.3, 0);
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.18, 0),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.9,
        roughness: 0.15,
        metalness: 0.3,
      })
    );
    crystal.scale.set(0.85, 1.55, 0.85);
    const crystalInner = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), emberMat);
    crystalInner.scale.set(0.85, 1.55, 0.85);
    riftGroup.add(crystal, crystalInner);
    g4.add(riftGroup);

    const ringMats = [emberMat, crimsonNeonMat, riftVioletMat];
    [2.15, 2.68, 3.2].forEach((r, idx) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.085, 10, 36), ringMats[idx]);
      ring.position.set(0, 4.3, 0);
      ring.rotation.set(idx * 0.55, idx * 0.85, 0);
      g4.add(ring);
      riftRings.push(ring);
    });

    const riftHalo = createBloomHalo(BLOOM_TEXTURES.red, 12.5, 0.68);
    riftHalo.position.set(0, 4.3, 0);
    g4.add(riftHalo);
    flickeringLights.push({
      x: 0,
      y: 4.8,
      z: 0,
      colorHex: 0xf97316,
      distance: 44,
      decay: 1.25,
      halo: riftHalo,
      baseIntensity: 48,
      phase: 0.8,
      isFire: true,
      mapStage: 4,
    });
    obstacles.push({ minX: -4.2, maxX: 4.2, minZ: -4.2, maxZ: 4.2, minY: 0, maxY: 8.5, mapStage: 4 });

    // 4 Enterable Obsidian Bastion Bunkers
    const bunkerFloorMat = new THREE.MeshStandardMaterial({ color: 0x1c151b, roughness: 0.45, metalness: 0.35 });
    const bunkerRoofMat = new THREE.MeshStandardMaterial({ color: 0x110d14, roughness: 0.4, metalness: 0.72 });

    const buildObsidianBunker = (
      name: string,
      cx: number,
      cz: number,
      doorSide: 'N' | 'S' | 'E' | 'W',
      accentHex: number,
      theme: 'forge' | 'observatory' | 'armory' | 'vault'
    ) => {
      const w = 14;
      const d = 12;
      const h = 5.0;
      const t = 0.45;
      houseSpots.push({ x: cx, z: cz, mapStage: 4, name });
      houseZones.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, mapStage: 4, name });
      addBlock(4, cx, 0.06, cz, w - 0.2, 0.12, d - 0.2, bunkerFloorMat, false, false);

      [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [-w / 2, d / 2],
        [w / 2, d / 2],
      ].forEach(([qx, qz]) => {
        addBlock(4, cx + qx, h / 2, cz + qz, 0.78, h + 0.2, 0.78, obsidianArmorMat, false, true);
      });

      (['N', 'S', 'E', 'W'] as const).forEach((side) => {
        const isNS = side === 'N' || side === 'S';
        const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
        const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;
        if (side === doorSide) {
          buildDoorWall(4, name, cx, cz, w, d, h, t, side, obsidianWallMat, bunkerRoofMat, accentHex, BLOOM_TEXTURES.amber, 0x3f1d28);
        } else {
          buildWindowWall(4, wx, wz, isNS ? w : d, h, t, isNS, obsidianWallMat, obsidianArmorMat, magmaGlassMat);
        }
      });

      // Reinforced Slanted Battlement Roof + Glowing Trim + Cooling Vent
      addBlock(4, cx, h + 0.24, cz, w + 0.7, 0.48, d + 0.7, bunkerRoofMat, false, true);
      addBlock(4, cx, h + 0.52, cz, w + 0.82, 0.12, d + 0.82, new THREE.MeshBasicMaterial({ color: accentHex }), false, false);
      addBlock(4, cx, h + 1.15, cz, 4.4, 1.0, 3.2, obsidianArmorMat, false, false);

      // Interior tactical props (kept offset so center spawn spot remains clear)
      addBlock(4, cx - 4.0, 0.6, cz, 1.3, 1.2, 1.3, crateMat, true, false);
      if (theme === 'forge') {
        addBlock(4, cx + 3.6, 0.9, cz, 1.8, 1.8, 3.2, obsidianArmorMat, true, false);
        const furnaceGlow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 1.8), emberMat);
        furnaceGlow.position.set(cx + 2.65, 0.95, cz);
        g4.add(furnaceGlow);
      } else if (theme === 'observatory') {
        addBlock(4, cx + 3.6, 0.55, cz, 1.6, 1.1, 3.6, darkMetalMat, true, false);
        addBlock(4, cx + 3.55, 1.45, cz, 0.12, 0.85, 2.8, techPanelAmberMat, false, false);
      } else if (theme === 'armory') {
        addBlock(4, cx + 3.8, 1.25, cz, 1.0, 2.5, 4.0, darkMetalMat, true, false);
        addBlock(4, cx + 3.25, 1.3, cz, 0.08, 0.16, 3.4, emberMat, false, false);
      } else {
        addBlock(4, cx + 3.6, 1.15, cz, 1.6, 2.3, 3.4, steelMat, true, false);
        const coreCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.8, 10), riftVioletMat);
        coreCylinder.position.set(cx + 2.5, 0.95, cz - 2.2);
        g4.add(coreCylinder);
      }

      const bHalo = createBloomHalo(BLOOM_TEXTURES.amber, 3.4, 0.55);
      bHalo.position.set(cx, h - 0.4, cz);
      g4.add(bHalo);
      flickeringLights.push({
        x: cx,
        y: h - 0.75,
        z: cz,
        colorHex: accentHex,
        distance: 25,
        decay: 1.3,
        halo: bHalo,
        baseIntensity: 28,
        phase: cx * 0.4 + cz,
        mapStage: 4,
      });
    };

    buildObsidianBunker('NW Magma Forge', -25, -24, 'S', 0xf97316, 'forge');
    buildObsidianBunker('NE Rift Observatory', 25, -24, 'S', 0xf43f5e, 'observatory');
    buildObsidianBunker('SW Obsidian Armory', -25, 24, 'N', 0xfbbf24, 'armory');
    buildObsidianBunker('SE Extraction Vault', 25, 24, 'N', 0xc084fc, 'vault');

    // 4 Magma Cooling Pylon Towers surrounding Center Rift
    [
      [-13.5, -13.5],
      [13.5, -13.5],
      [-13.5, 13.5],
      [13.5, 13.5],
    ].forEach(([px, pz], idx) => {
      const pylon = new THREE.Group();
      pylon.position.set(px, 0, pz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, 0.7, 8), obsidianArmorMat);
      base.position.y = 0.35;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 4.4, 8), emberMat);
      core.position.y = 2.7;
      const cage = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 4.2, 6, 1, true), darkMetalMat);
      cage.position.y = 2.7;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 0.85, 8), steelMat);
      cap.position.y = 5.2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 8, 20), crimsonNeonMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 3.6;
      const pHalo = createBloomHalo(BLOOM_TEXTURES.amber, 4.5, 0.58);
      pHalo.position.y = 3.2;
      pylon.add(base, core, cage, cap, ring, pHalo);
      g4.add(pylon);
      if (idx % 2 === 0) {
        flickeringLights.push({
          x: px,
          y: 3.4,
          z: pz,
          colorHex: 0xf97316,
          distance: 22,
          decay: 1.35,
          halo: pHalo,
          baseIntensity: 18,
          phase: idx * 1.1,
          isFire: true,
          mapStage: 4,
        });
      }
      obstacles.push({ minX: px - 1.45, maxX: px + 1.45, minZ: pz - 1.45, maxZ: pz + 1.45, minY: 0, maxY: 5.6, mapStage: 4 });
    });

    // 4 Heavy Obsidian Laser-Gate Archways across Crossroads
    [
      [0, -20, true],
      [0, 20, true],
      [-20, 0, false],
      [20, 0, false],
    ].forEach(([ax, az, isNS]) => {
      const nx = ax as number;
      const nz = az as number;
      const ns = isNS as boolean;
      addBlock(4, ns ? nx - 4.6 : nx, 2.8, ns ? nz : nz - 4.6, 0.75, 5.6, 0.75, obsidianArmorMat, true, true);
      addBlock(4, ns ? nx + 4.6 : nx, 2.8, ns ? nz : nz + 4.6, 0.75, 5.6, 0.75, obsidianArmorMat, true, true);
      addBlock(4, nx, 5.55, nz, ns ? 10.1 : 0.85, 0.75, ns ? 0.85 : 10.1, steelMat, false, true);
      addBlock(4, nx, 5.1, nz, ns ? 8.8 : 0.2, 0.14, ns ? 0.2 : 8.8, emberMat, false, false);
    });

    // 4 Automated Heavy Mining Drill Rigs in Outer Corners
    [
      [-43, -43],
      [43, -43],
      [-43, 43],
      [43, 43],
    ].forEach(([dx, dz]) => {
      const rig = new THREE.Group();
      rig.position.set(dx, 0, dz);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.65, 8), obsidianArmorMat);
      pad.position.y = 0.32;
      const gantry = new THREE.Mesh(new THREE.BoxGeometry(2.4, 8.2, 2.4), steelMat);
      gantry.position.y = 4.4;
      gantry.castShadow = true;
      const drill = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.2, 8), brassMat);
      drill.rotation.x = Math.PI;
      drill.position.y = 1.9;
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), crimsonNeonMat);
      beacon.position.y = 8.9;
      const dHalo = createBloomHalo(BLOOM_TEXTURES.red, 5.2, 0.55);
      dHalo.position.y = 8.9;
      rig.add(pad, gantry, drill, beacon, dHalo);
      g4.add(rig);
      obstacles.push({ minX: dx - 2.9, maxX: dx + 2.9, minZ: dz - 2.9, maxZ: dz + 2.9, minY: 0, maxY: 8.5, mapStage: 4 });
    });

    // 2 Armored Magma Siege Crawlers / APCs on East & West Approaches
    [
      [-37, 0, Math.PI / 2],
      [37, 0, -Math.PI / 2],
    ].forEach(([tx, tz, ry]) => {
      const apc = new THREE.Group();
      apc.position.set(tx, 0, tz);
      apc.rotation.y = ry;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.5, 6.4), obsidianArmorMat);
      hull.position.y = 1.15;
      hull.castShadow = true;
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.75, 8), darkMetalMat);
      turret.position.set(0, 2.25, -0.4);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.4, 8), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 2.28, 1.1);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.25, 0.12), emberMat);
      visor.position.set(0, 1.55, 3.22);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.18, 5.4), hazardMat);
      trim.position.y = 0.65;
      apc.add(hull, turret, barrel, visor, trim);
      g4.add(apc);
      obstacles.push({ minX: tx - 3.3, maxX: tx + 3.3, minZ: tz - 1.65, maxZ: tz + 1.65, minY: 0, maxY: 2.6, mapStage: 4 });
    });

    // 4 Glowing Magma Fissure Containment Pools + Tactical Cover Barricades
    [
      [-38, -14],
      [38, -14],
      [-38, 14],
      [38, 14],
    ].forEach(([fx, fz]) => {
      const curb = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.8, 0.7, 8), obsidianArmorMat);
      curb.position.set(fx, 0.35, fz);
      const lava = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.15, 12), moltenLavaMat);
      lava.position.set(fx, 0.66, fz);
      const lHalo = createBloomHalo(BLOOM_TEXTURES.amber, 5.2, 0.56);
      lHalo.position.set(fx, 1.1, fz);
      g4.add(curb, lava, lHalo);
      obstacles.push({ minX: fx - 2.65, maxX: fx + 2.65, minZ: fz - 2.65, maxZ: fz + 2.65, minY: 0, maxY: 1.4, mapStage: 4 });
    });

    // Tactical Bastion Cover Barricades (near center approaches & North/South lanes)
    [
      [-11, 0, false],
      [11, 0, false],
      [0, -34, true],
      [0, 34, true],
      [-12, 36, true],
      [12, -36, true],
    ].forEach(([bx, bz, isEW]) => {
      const nx = bx as number;
      const nz = bz as number;
      const ew = isEW as boolean;
      addBlock(4, nx, 0.72, nz, ew ? 4.4 : 1.15, 1.44, ew ? 1.15 : 4.4, obsidianArmorMat, true, true);
      addBlock(4, nx, 1.48, nz, ew ? 4.48 : 1.2, 0.12, ew ? 1.2 : 4.48, emberMat, false, false);
      addBlock(4, nx, 0.85, nz, ew ? 3.8 : 1.24, 0.65, ew ? 1.24 : 3.8, techPanelAmberMat, false, false);
    });
  }

  // =========================================================================
  // MAP 5: CRYO SPIRE OUTPOST (Waves 41–50)
  // =========================================================================
  const cryoGroup = new THREE.Group();
  const cryoRings: THREE.Mesh[] = [];
  {
    const g5 = mapGroups[5];

    // Outer glacial snowfield & permafrost deck
    const outerGlacier = new THREE.Mesh(
      new THREE.PlaneGeometry(290, 290),
      new THREE.MeshStandardMaterial({ color: 0x0a1c2e, roughness: 0.94, metalness: 0.08 })
    );
    outerGlacier.rotation.x = -Math.PI / 2;
    outerGlacier.position.y = -0.06;
    g5.add(outerGlacier);

    const cryoFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(124, 124),
      new THREE.MeshStandardMaterial({ map: prepTex(createCryoFloorTexture()), roughness: 0.42, metalness: 0.25 })
    );
    cryoFloor.rotation.x = -Math.PI / 2;
    cryoFloor.receiveShadow = true;
    g5.add(cryoFloor);

    // Heated Arctic Causeways + Snow-Melt Grates
    const cryoRoadMat = new THREE.MeshStandardMaterial({ map: prepTex(createCryoRoadTexture()), roughness: 0.48, metalness: 0.3 });
    const cryoRoadNS = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 108), cryoRoadMat);
    cryoRoadNS.rotation.x = -Math.PI / 2;
    cryoRoadNS.position.y = 0.03;
    cryoRoadNS.receiveShadow = true;
    const cryoRoadEW = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 108), cryoRoadMat);
    cryoRoadEW.rotation.x = -Math.PI / 2;
    cryoRoadEW.rotation.z = Math.PI / 2;
    cryoRoadEW.position.y = 0.04;
    cryoRoadEW.receiveShadow = true;
    g5.add(cryoRoadNS, cryoRoadEW);

    [
      [-11, 0],
      [11, 0],
      [0, -11],
      [0, 11],
      [0, -28],
      [0, 28],
    ].forEach(([gx, gz]) => {
      const gr = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), grateMat);
      gr.rotation.x = -Math.PI / 2;
      if (Math.abs(gx) > 5) gr.rotation.z = Math.PI / 2;
      gr.position.set(gx, 0.052, gz);
      g5.add(gr);
    });

    const cryoWallMat = new THREE.MeshStandardMaterial({ map: prepTex(createCryoWallTexture()), roughness: 0.45, metalness: 0.4 });
    const frostArmorMat = new THREE.MeshStandardMaterial({ color: 0x172b42, roughness: 0.36, metalness: 0.72 });
    const glacierIceMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.78,
    });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.92, metalness: 0.05 });
    const frostGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const iceCyanMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const cryoWindowMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.48,
    });

    // Outer Glacier Peaks & Jagged Icebergs strictly outside ±54m perimeter walls
    for (let i = 0; i < 30; i++) {
      const ang = (i / 30) * Math.PI * 2;
      const peakRad = 4.2 + (i % 3) * 1.4;
      const [sx, sz] = placeOutsideSquare(ang, 54, peakRad + 9 + (i % 3) * 10);
      const peakH = 15 + (i % 5) * 4.5;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(peakRad, peakH, 5), i % 2 === 0 ? snowMat : glacierIceMat);
      peak.position.set(sx, peakH / 2 - 0.5, sz);
      peak.rotation.y = i * 0.6;
      g5.add(peak);
    }

    // Perimeter Arctic Fortress Walls (54m radius) + Floodlight Pylons + Polar Corner Watchtowers
    addBlock(5, 0, 2.75, -54, 108, 5.5, 1.4, cryoWallMat, true, true);
    addBlock(5, 0, 2.75, 54, 108, 5.5, 1.4, cryoWallMat, true, true);
    addBlock(5, -54, 2.75, 0, 1.4, 5.5, 108, cryoWallMat, true, true);
    addBlock(5, 54, 2.75, 0, 1.4, 5.5, 108, cryoWallMat, true, true);

    for (let p = -44; p <= 44; p += 22) {
      [
        [p, -53.0],
        [p, 53.0],
        [-53.0, p],
        [53.0, p],
      ].forEach(([bx, bz]) => {
        addBlock(5, bx, 3.0, bz, 0.9, 6.0, 0.9, frostArmorMat, true, false);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 1.1), iceCyanMat);
        lamp.position.set(bx, 6.25, bz);
        const bHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 4.0, 0.5);
        bHalo.position.set(bx, 6.45, bz);
        g5.add(lamp, bHalo);
      });
    }

    [
      [-53.2, -53.2],
      [53.2, -53.2],
      [-53.2, 53.2],
      [53.2, 53.2],
    ].forEach(([tx, tz]) => {
      addBlock(5, tx, 5.6, tz, 4.4, 11.2, 4.4, frostArmorMat, true, true);
      addBlock(5, tx, 11.4, tz, 5.2, 0.55, 5.2, snowMat, false, false);
      addBlock(5, tx, 9.6, tz, 4.6, 0.22, 4.6, frostGlowMat, false, false);
      const tHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 6.4, 0.52);
      tHalo.position.set(tx, 12.2, tz);
      g5.add(tHalo);
    });

    // Centerpiece Hero Monument (0, 0): Cryo-Spire Thermal Stabilizer Core + Counter-Rotating Frost Turbines
    const cryoPlinth = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.9, 0.55, 8), frostArmorMat);
    cryoPlinth.position.set(0, 0.28, 0);
    const cryoTier = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.6, 0.5, 8), steelMat);
    cryoTier.position.set(0, 0.8, 0);
    const cryoGlowRing = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.11, 8, 32), frostGlowMat);
    cryoGlowRing.rotation.x = Math.PI / 2;
    cryoGlowRing.position.set(0, 1.05, 0);
    g5.add(cryoPlinth, cryoTier, cryoGlowRing);

    [
      [-2.8, -2.8],
      [2.8, -2.8],
      [-2.8, 2.8],
      [2.8, 2.8],
    ].forEach(([px, pz]) => {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 6.2, 0.68), frostArmorMat);
      fin.position.set(px, 3.3, pz);
      fin.lookAt(0, 5.8, 0);
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.4, 5), glacierIceMat);
      shard.position.set(px * 0.86, 6.6, pz * 0.86);
      g5.add(fin, shard);
    });

    cryoGroup.position.set(0, 4.5, 0);
    const spireCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), glacierIceMat);
    spireCrystal.scale.set(0.75, 2.0, 0.75);
    const spireCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), iceCyanMat);
    spireCore.scale.set(0.75, 1.8, 0.75);
    cryoGroup.add(spireCrystal, spireCore);
    g5.add(cryoGroup);

    [2.25, 2.95].forEach((r, idx) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 10, 36), idx === 0 ? iceCyanMat : frostGlowMat);
      ring.position.set(0, 4.5, 0);
      ring.rotation.set(Math.PI / 3 * (idx === 0 ? 1 : -1), idx * 0.7, 0);
      g5.add(ring);
      cryoRings.push(ring);
    });

    const cryoHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 13.0, 0.65);
    cryoHalo.position.set(0, 4.5, 0);
    g5.add(cryoHalo);
    flickeringLights.push({
      x: 0,
      y: 5.0,
      z: 0,
      colorHex: 0x38bdf8,
      distance: 44,
      decay: 1.25,
      halo: cryoHalo,
      baseIntensity: 48,
      phase: 0.5,
      mapStage: 5,
    });
    obstacles.push({ minX: -4.2, maxX: 4.2, minZ: -4.2, maxZ: 4.2, minY: 0, maxY: 8.5, mapStage: 5 });

    // 4 Enterable Polar Research Bunkers
    const polarFloorMat = new THREE.MeshStandardMaterial({ color: 0x162638, roughness: 0.4, metalness: 0.35 });
    const polarRoofMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.88, metalness: 0.08 });

    const buildPolarBunker = (
      name: string,
      cx: number,
      cz: number,
      doorSide: 'N' | 'S' | 'E' | 'W',
      accentHex: number,
      theme: 'generator' | 'radar' | 'armory' | 'stasis'
    ) => {
      const w = 14;
      const d = 12;
      const h = 5.0;
      const t = 0.45;
      houseSpots.push({ x: cx, z: cz, mapStage: 5, name });
      houseZones.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, mapStage: 5, name });
      addBlock(5, cx, 0.06, cz, w - 0.2, 0.12, d - 0.2, polarFloorMat, false, false);

      [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [-w / 2, d / 2],
        [w / 2, d / 2],
      ].forEach(([qx, qz]) => {
        addBlock(5, cx + qx, h / 2, cz + qz, 0.78, h + 0.2, 0.78, frostArmorMat, false, true);
      });

      (['N', 'S', 'E', 'W'] as const).forEach((side) => {
        const isNS = side === 'N' || side === 'S';
        const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
        const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;
        if (side === doorSide) {
          buildDoorWall(5, name, cx, cz, w, d, h, t, side, cryoWallMat, frostArmorMat, accentHex, BLOOM_TEXTURES.cyan, 0x1e3a5f);
        } else {
          buildWindowWall(5, wx, wz, isNS ? w : d, h, t, isNS, cryoWallMat, frostArmorMat, cryoWindowMat);
        }
      });

      // Snow-Capped Polar Roof + Cyan Trim + Thermal Exhaust Dome
      addBlock(5, cx, h + 0.24, cz, w + 0.7, 0.46, d + 0.7, frostArmorMat, false, true);
      addBlock(5, cx, h + 0.56, cz, w + 0.55, 0.24, d + 0.55, polarRoofMat, false, false);
      addBlock(5, cx, h + 0.44, cz, w + 0.82, 0.1, d + 0.82, new THREE.MeshBasicMaterial({ color: accentHex }), false, false);
      addBlock(5, cx, h + 1.2, cz, 3.8, 1.0, 2.8, steelMat, false, false);

      addBlock(5, cx - 4.0, 0.6, cz, 1.3, 1.2, 1.3, crateMat, true, false);
      if (theme === 'generator') {
        const turb = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 2.2, 12), frostArmorMat);
        turb.position.set(cx + 3.6, 1.1, cz);
        const coil = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.08, 8, 20), iceCyanMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.set(cx + 3.6, 1.4, cz);
        g5.add(turb, coil);
        obstacles.push({ minX: cx + 2.5, maxX: cx + 4.7, minZ: cz - 1.1, maxZ: cz + 1.1, minY: 0, maxY: 2.3, mapStage: 5 });
      } else if (theme === 'radar') {
        addBlock(5, cx + 3.6, 0.55, cz, 1.6, 1.1, 3.6, darkMetalMat, true, false);
        addBlock(5, cx + 3.55, 1.45, cz, 0.12, 0.85, 2.8, techPanelCyanMat, false, false);
      } else if (theme === 'armory') {
        addBlock(5, cx + 3.8, 1.25, cz, 1.0, 2.5, 4.0, darkMetalMat, true, false);
        addBlock(5, cx + 3.25, 1.3, cz, 0.08, 0.16, 3.4, frostGlowMat, false, false);
      } else {
        addBlock(5, cx + 3.6, 1.15, cz, 1.5, 2.3, 3.4, steelMat, true, false);
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.9, 10), glacierIceMat);
        pod.position.set(cx + 2.4, 0.95, cz - 2.1);
        g5.add(pod);
      }

      const bHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 3.4, 0.55);
      bHalo.position.set(cx, h - 0.4, cz);
      g5.add(bHalo);
      flickeringLights.push({
        x: cx,
        y: h - 0.75,
        z: cz,
        colorHex: accentHex,
        distance: 26,
        decay: 1.25,
        halo: bHalo,
        baseIntensity: 30,
        phase: cx * 0.4 + cz,
        mapStage: 5,
      });
    };

    buildPolarBunker('NW Cryo Generator', -25, -24, 'S', 0x38bdf8, 'generator');
    buildPolarBunker('NE Glacier Radar', 25, -24, 'S', 0x22d3ee, 'radar');
    buildPolarBunker('SW Frost Armory', -25, 24, 'N', 0x60a5fa, 'armory');
    buildPolarBunker('SE Stasis Vault', 25, 24, 'N', 0xa5f3fc, 'stasis');

    // 4 Thermal Heat-Exchanger Towers surrounding Cryo Core
    [
      [-13.5, -13.5],
      [13.5, -13.5],
      [-13.5, 13.5],
      [13.5, 13.5],
    ].forEach(([px, pz], idx) => {
      const tower = new THREE.Group();
      tower.position.set(px, 0, pz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, 0.7, 8), frostArmorMat);
      base.position.y = 0.35;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 4.4, 10), glacierIceMat);
      core.position.y = 2.7;
      const fins = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 4.1, 6, 1, true), steelMat);
      fins.position.y = 2.7;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 0.85, 8), snowMat);
      cap.position.y = 5.2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.075, 8, 20), iceCyanMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 3.6;
      const pHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 4.4, 0.56);
      pHalo.position.y = 3.2;
      tower.add(base, core, fins, cap, ring, pHalo);
      g5.add(tower);
      if (idx % 2 === 0) {
        flickeringLights.push({
          x: px,
          y: 3.4,
          z: pz,
          colorHex: 0x38bdf8,
          distance: 22,
          decay: 1.35,
          halo: pHalo,
          baseIntensity: 18,
          phase: idx * 1.2,
          mapStage: 5,
        });
      }
      obstacles.push({ minX: px - 1.45, maxX: px + 1.45, minZ: pz - 1.45, maxZ: pz + 1.45, minY: 0, maxY: 5.6, mapStage: 5 });
    });

    // 4 De-Icing Laser Archway Gates across Crossroads
    [
      [0, -20, true],
      [0, 20, true],
      [-20, 0, false],
      [20, 0, false],
    ].forEach(([ax, az, isNS]) => {
      const nx = ax as number;
      const nz = az as number;
      const ns = isNS as boolean;
      addBlock(5, ns ? nx - 4.6 : nx, 2.8, ns ? nz : nz - 4.6, 0.75, 5.6, 0.75, frostArmorMat, true, true);
      addBlock(5, ns ? nx + 4.6 : nx, 2.8, ns ? nz : nz + 4.6, 0.75, 5.6, 0.75, frostArmorMat, true, true);
      addBlock(5, nx, 5.55, nz, ns ? 10.1 : 0.85, 0.75, ns ? 0.85 : 10.1, steelMat, false, true);
      addBlock(5, nx, 5.1, nz, ns ? 8.8 : 0.2, 0.14, ns ? 0.2 : 8.8, iceCyanMat, false, false);
    });

    // 4 Polar Weather Radar Dishes in Outer Corners
    [
      [-43, -43, Math.PI * 0.25],
      [43, -43, -Math.PI * 0.25],
      [-43, 43, Math.PI * 0.75],
      [43, 43, -Math.PI * 0.75],
    ].forEach(([dx, dz, ry]) => {
      const dish = new THREE.Group();
      dish.position.set(dx, 0, dz);
      dish.rotation.y = ry;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.3, 0.8, 8), frostArmorMat);
      base.position.y = 0.4;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 5.4, 10), steelMat);
      mast.position.y = 3.4;
      const bowl = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.3, 14, 1, true), snowMat);
      bowl.position.set(0, 6.4, 0.4);
      bowl.rotation.x = Math.PI * 0.35;
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), iceCyanMat);
      beacon.position.set(0, 7.1, 1.2);
      const dHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 4.8, 0.54);
      dHalo.position.set(0, 7.1, 1.2);
      dish.add(base, mast, bowl, beacon, dHalo);
      g5.add(dish);
      obstacles.push({ minX: dx - 2.7, maxX: dx + 2.7, minZ: dz - 2.7, maxZ: dz + 2.7, minY: 0, maxY: 7.5, mapStage: 5 });
    });

    // 2 Arctic Tracked Snowcats on East & West Lanes
    [
      [-37, 0, Math.PI / 2],
      [37, 0, -Math.PI / 2],
    ].forEach(([tx, tz, ry]) => {
      const cat = new THREE.Group();
      cat.position.set(tx, 0, tz);
      cat.rotation.y = ry;
      const treads = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.8, 6.2), darkMetalMat);
      treads.position.y = 0.4;
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.55, 5.6), cautionOrangeMat);
      body.position.y = 1.55;
      body.castShadow = true;
      const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 0.2), cryoWindowMat);
      cabGlass.position.set(0, 1.75, 2.82);
      const plow = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 0.55), steelMat);
      plow.position.set(0, 0.55, 3.35);
      const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 0.24), iceCyanMat);
      roofBar.position.set(0, 2.42, 1.8);
      cat.add(treads, body, cabGlass, plow, roofBar);
      g5.add(cat);
      obstacles.push({ minX: tx - 3.4, maxX: tx + 3.4, minZ: tz - 1.65, maxZ: tz + 1.65, minY: 0, maxY: 2.5, mapStage: 5 });
    });

    // 4 Shattered Glacial Crystal Clusters + Armored Polar Cover Barricades
    [
      [-38, -14],
      [38, -14],
      [-38, 14],
      [38, 14],
    ].forEach(([fx, fz]) => {
      const grp = new THREE.Group();
      grp.position.set(fx, 0, fz);
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.75, 0.6, 8), snowMat);
      mound.position.y = 0.3;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.6, 5), glacierIceMat);
      c1.position.set(0, 2.0, 0);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.5, 5), glacierIceMat);
      c2.position.set(1.0, 1.35, 0.6);
      c2.rotation.z = -0.25;
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.2, 5), glacierIceMat);
      c3.position.set(-0.9, 1.2, -0.5);
      c3.rotation.z = 0.28;
      grp.add(mound, c1, c2, c3);
      g5.add(grp);
      obstacles.push({ minX: fx - 2.5, maxX: fx + 2.5, minZ: fz - 2.5, maxZ: fz + 2.5, minY: 0, maxY: 3.6, mapStage: 5 });
    });

    [
      [-11, 0, false],
      [11, 0, false],
      [0, -34, true],
      [0, 34, true],
      [-12, 36, true],
      [12, -36, true],
    ].forEach(([bx, bz, isEW]) => {
      const nx = bx as number;
      const nz = bz as number;
      const ew = isEW as boolean;
      addBlock(5, nx, 0.72, nz, ew ? 4.4 : 1.15, 1.44, ew ? 1.15 : 4.4, frostArmorMat, true, true);
      addBlock(5, nx, 1.48, nz, ew ? 4.48 : 1.2, 0.12, ew ? 1.2 : 4.48, frostGlowMat, false, false);
      addBlock(5, nx, 0.85, nz, ew ? 3.8 : 1.24, 0.65, ew ? 1.24 : 3.8, techPanelCyanMat, false, false);
    });
  }

  // =========================================================================
  // MAP 6: ASTRAL VOID SANCTUARY (Waves 51+ — Dual Boss Endgame Arena)
  // =========================================================================
  const voidGroup = new THREE.Group();
  const voidRings: THREE.Mesh[] = [];
  {
    const g6 = mapGroups[6];

    // Deep cosmic astral expanse + runic sanctuary combat floor
    const outerAstral = new THREE.Mesh(
      new THREE.PlaneGeometry(290, 290),
      new THREE.MeshStandardMaterial({ color: 0x090414, roughness: 0.96, metalness: 0.14 })
    );
    outerAstral.rotation.x = -Math.PI / 2;
    outerAstral.position.y = -0.06;
    g6.add(outerAstral);

    const voidFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(124, 124),
      new THREE.MeshStandardMaterial({ map: prepTex(createVoidFloorTexture()), roughness: 0.44, metalness: 0.36 })
    );
    voidFloor.rotation.x = -Math.PI / 2;
    voidFloor.receiveShadow = true;
    g6.add(voidFloor);

    // Gilded Celestial Causeways + Grates
    const voidRoadMat = new THREE.MeshStandardMaterial({ map: prepTex(createVoidRoadTexture()), roughness: 0.4, metalness: 0.42 });
    const voidRoadNS = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 108), voidRoadMat);
    voidRoadNS.rotation.x = -Math.PI / 2;
    voidRoadNS.position.y = 0.03;
    voidRoadNS.receiveShadow = true;
    const voidRoadEW = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 108), voidRoadMat);
    voidRoadEW.rotation.x = -Math.PI / 2;
    voidRoadEW.rotation.z = Math.PI / 2;
    voidRoadEW.position.y = 0.04;
    voidRoadEW.receiveShadow = true;
    g6.add(voidRoadNS, voidRoadEW);

    [
      [-11, 0],
      [11, 0],
      [0, -11],
      [0, 11],
      [0, -28],
      [0, 28],
    ].forEach(([gx, gz]) => {
      const gr = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), grateMat);
      gr.rotation.x = -Math.PI / 2;
      if (Math.abs(gx) > 5) gr.rotation.z = Math.PI / 2;
      gr.position.set(gx, 0.052, gz);
      g6.add(gr);
    });

    const voidWallMat = new THREE.MeshStandardMaterial({ map: prepTex(createVoidWallTexture()), roughness: 0.38, metalness: 0.5 });
    const astralStoneMat = new THREE.MeshStandardMaterial({ color: 0x1b1033, roughness: 0.4, metalness: 0.68 });
    const astralGoldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.88 });
    const voidVioletMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    const starGoldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const astralRoseMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
    const voidGlassMat = new THREE.MeshStandardMaterial({
      color: 0xd8b4fe,
      emissive: 0x9333ea,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.5,
    });

    // Outer Floating Astral Monolith Obelisks & Starlight Beacons (strictly outside ±54m square walls)
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2;
      const [sx, sz] = placeOutsideSquare(ang, 54, 13 + (i % 3) * 9);
      const obH = 16 + (i % 5) * 4.5;
      const ob = new THREE.Mesh(new THREE.BoxGeometry(2.8, obH, 2.8), astralStoneMat);
      ob.position.set(sx, obH / 2 + (i % 2 === 0 ? 1.5 : -0.5), sz);
      ob.rotation.y = ang;
      g6.add(ob);
      if (i % 3 === 0) {
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), i % 2 === 0 ? starGoldMat : voidVioletMat);
        gem.position.set(sx, obH + 3.0, sz);
        g6.add(gem);
      }
    }

    // Perimeter Astral Sanctuary Battlements (54m radius) + Gilded Obelisks + Grand Corner Spires
    addBlock(6, 0, 2.75, -54, 108, 5.5, 1.4, voidWallMat, true, true);
    addBlock(6, 0, 2.75, 54, 108, 5.5, 1.4, voidWallMat, true, true);
    addBlock(6, -54, 2.75, 0, 1.4, 5.5, 108, voidWallMat, true, true);
    addBlock(6, 54, 2.75, 0, 1.4, 5.5, 108, voidWallMat, true, true);

    for (let p = -44; p <= 44; p += 22) {
      [
        [p, -53.0],
        [p, 53.0],
        [-53.0, p],
        [53.0, p],
      ].forEach(([bx, bz]) => {
        addBlock(6, bx, 3.1, bz, 0.95, 6.2, 0.95, astralStoneMat, true, false);
        addBlock(6, bx, 6.3, bz, 1.25, 0.3, 1.25, astralGoldMat, false, false);
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), voidVioletMat);
        orb.position.set(bx, 6.95, bz);
        const bHalo = createBloomHalo(BLOOM_TEXTURES.purple, 4.0, 0.56);
        bHalo.position.set(bx, 6.95, bz);
        g6.add(orb, bHalo);
      });
    }

    [
      [-53.2, -53.2],
      [53.2, -53.2],
      [-53.2, 53.2],
      [53.2, 53.2],
    ].forEach(([tx, tz]) => {
      addBlock(6, tx, 5.8, tz, 4.4, 11.6, 4.4, astralStoneMat, true, true);
      addBlock(6, tx, 11.8, tz, 5.0, 0.55, 5.0, astralGoldMat, false, false);
      addBlock(6, tx, 9.6, tz, 4.65, 0.22, 4.65, voidVioletMat, false, false);
      const tHalo = createBloomHalo(BLOOM_TEXTURES.purple, 6.8, 0.58);
      tHalo.position.set(tx, 12.6, tz);
      g6.add(tHalo);
    });

    // Centerpiece Hero Monument (0, 0): Astral Singularity Orrery + 3 Orbiting Celestial Rings
    const voidPlinth1 = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.9, 0.55, 8), astralStoneMat);
    voidPlinth1.position.set(0, 0.28, 0);
    const voidPlinth2 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.7, 0.45, 8), astralGoldMat);
    voidPlinth2.position.set(0, 0.78, 0);
    const voidBaseRing = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.11, 8, 32), voidVioletMat);
    voidBaseRing.rotation.x = Math.PI / 2;
    voidBaseRing.position.set(0, 1.04, 0);
    g6.add(voidPlinth1, voidPlinth2, voidBaseRing);

    [
      [-2.8, -2.8],
      [2.8, -2.8],
      [-2.8, 2.8],
      [2.8, 2.8],
    ].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.72, 6.0, 0.72), astralStoneMat);
      col.position.set(px, 3.3, pz);
      col.lookAt(0, 5.5, 0);
      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), starGoldMat);
      crown.position.set(px * 0.85, 6.45, pz * 0.85);
      g6.add(col, crown);
    });

    voidGroup.position.set(0, 4.5, 0);
    const voidSphere = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.15, 1),
      new THREE.MeshStandardMaterial({
        color: 0x3b0764,
        emissive: 0x7e22ce,
        emissiveIntensity: 0.95,
        roughness: 0.12,
        metalness: 0.65,
      })
    );
    const goldHaloMesh = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.08, 10, 32), starGoldMat);
    goldHaloMesh.rotation.x = Math.PI / 2.2;
    voidGroup.add(voidSphere, goldHaloMesh);
    g6.add(voidGroup);

    const vRingMats = [starGoldMat, voidVioletMat, astralRoseMat];
    [2.2, 2.8, 3.4].forEach((r, idx) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.085, 10, 36), vRingMats[idx]);
      ring.position.set(0, 4.5, 0);
      ring.rotation.set(idx * 0.6, idx * 0.9, 0.2);
      g6.add(ring);
      voidRings.push(ring);
    });

    const voidHalo = createBloomHalo(BLOOM_TEXTURES.purple, 13.5, 0.7);
    voidHalo.position.set(0, 4.5, 0);
    g6.add(voidHalo);
    flickeringLights.push({
      x: 0,
      y: 5.0,
      z: 0,
      colorHex: 0xc084fc,
      distance: 46,
      decay: 1.22,
      halo: voidHalo,
      baseIntensity: 52,
      phase: 1.5,
      mapStage: 6,
    });
    obstacles.push({ minX: -4.2, maxX: 4.2, minZ: -4.2, maxZ: 4.2, minY: 0, maxY: 8.5, mapStage: 6 });

    // 4 Enterable Astral Sanctum Bastions
    const sanctumFloorMat = new THREE.MeshStandardMaterial({ color: 0x160c2b, roughness: 0.4, metalness: 0.38 });
    const sanctumRoofMat = new THREE.MeshStandardMaterial({ color: 0x100721, roughness: 0.35, metalness: 0.72 });

    const buildAstralSanctum = (
      name: string,
      cx: number,
      cz: number,
      doorSide: 'N' | 'S' | 'E' | 'W',
      accentHex: number,
      theme: 'starforge' | 'reliquary' | 'armory' | 'observatory'
    ) => {
      const w = 14;
      const d = 12;
      const h = 5.0;
      const t = 0.45;
      houseSpots.push({ x: cx, z: cz, mapStage: 6, name });
      houseZones.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, mapStage: 6, name });
      addBlock(6, cx, 0.06, cz, w - 0.2, 0.12, d - 0.2, sanctumFloorMat, false, false);

      [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [-w / 2, d / 2],
        [w / 2, d / 2],
      ].forEach(([qx, qz]) => {
        addBlock(6, cx + qx, h / 2, cz + qz, 0.8, h + 0.2, 0.8, astralStoneMat, false, true);
      });

      (['N', 'S', 'E', 'W'] as const).forEach((side) => {
        const isNS = side === 'N' || side === 'S';
        const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
        const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;
        if (side === doorSide) {
          buildDoorWall(6, name, cx, cz, w, d, h, t, side, voidWallMat, sanctumRoofMat, accentHex, BLOOM_TEXTURES.purple, 0x3b1764);
        } else {
          buildWindowWall(6, wx, wz, isNS ? w : d, h, t, isNS, voidWallMat, astralStoneMat, voidGlassMat);
        }
      });

      // Gilded Sanctum Roof + Astral Trim + Relic Spire
      addBlock(6, cx, h + 0.24, cz, w + 0.7, 0.48, d + 0.7, sanctumRoofMat, false, true);
      addBlock(6, cx, h + 0.52, cz, w + 0.82, 0.12, d + 0.82, new THREE.MeshBasicMaterial({ color: accentHex }), false, false);
      addBlock(6, cx, h + 1.15, cz, 4.2, 1.0, 3.0, astralGoldMat, false, false);

      addBlock(6, cx - 4.0, 0.6, cz, 1.3, 1.2, 1.3, crateMat, true, false);
      if (theme === 'starforge') {
        addBlock(6, cx + 3.6, 0.9, cz, 1.8, 1.8, 3.2, astralStoneMat, true, false);
        const anvil = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), starGoldMat);
        anvil.position.set(cx + 2.5, 1.2, cz);
        g6.add(anvil);
      } else if (theme === 'reliquary') {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 1.3, 8), astralGoldMat);
        ped.position.set(cx + 3.6, 0.65, cz);
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), voidVioletMat);
        orb.position.set(cx + 3.6, 1.95, cz);
        g6.add(ped, orb);
        obstacles.push({ minX: cx + 2.6, maxX: cx + 4.6, minZ: cz - 1.0, maxZ: cz + 1.0, minY: 0, maxY: 2.4, mapStage: 6 });
      } else if (theme === 'armory') {
        addBlock(6, cx + 3.8, 1.25, cz, 1.0, 2.5, 4.0, astralStoneMat, true, false);
        addBlock(6, cx + 3.25, 1.3, cz, 0.08, 0.16, 3.4, astralRoseMat, false, false);
      } else {
        addBlock(6, cx + 3.6, 0.55, cz, 1.6, 1.1, 3.6, astralStoneMat, true, false);
        addBlock(6, cx + 3.55, 1.45, cz, 0.12, 0.85, 2.8, techPanelCyanMat, false, false);
      }

      const bHalo = createBloomHalo(BLOOM_TEXTURES.purple, 3.6, 0.55);
      bHalo.position.set(cx, h - 0.4, cz);
      g6.add(bHalo);
      flickeringLights.push({
        x: cx,
        y: h - 0.75,
        z: cz,
        colorHex: accentHex,
        distance: 26,
        decay: 1.25,
        halo: bHalo,
        baseIntensity: 30,
        phase: cx * 0.4 + cz,
        mapStage: 6,
      });
    };

    buildAstralSanctum('NW Starforge Sanctum', -25, -24, 'S', 0xfacc15, 'starforge');
    buildAstralSanctum('NE Void Reliquary', 25, -24, 'S', 0xc084fc, 'reliquary');
    buildAstralSanctum('SW Zenith Armory', -25, 24, 'N', 0xf472b6, 'armory');
    buildAstralSanctum('SE Astral Observatory', 25, 24, 'N', 0x38bdf8, 'observatory');

    // 4 Astral Relay Obelisks surrounding Center Orrery
    [
      [-13.5, -13.5],
      [13.5, -13.5],
      [-13.5, 13.5],
      [13.5, 13.5],
    ].forEach(([px, pz], idx) => {
      const ob = new THREE.Group();
      ob.position.set(px, 0, pz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, 0.7, 8), astralStoneMat);
      base.position.y = 0.35;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), astralStoneMat);
      shaft.position.y = 2.75;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.18, 3.8, 0.24), idx % 2 === 0 ? starGoldMat : voidVioletMat);
      strip.position.y = 2.75;
      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), starGoldMat);
      crown.position.y = 5.6;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.075, 8, 20), voidVioletMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 4.5;
      const pHalo = createBloomHalo(BLOOM_TEXTURES.purple, 4.6, 0.58);
      pHalo.position.y = 5.4;
      ob.add(base, shaft, strip, crown, ring, pHalo);
      g6.add(ob);
      if (idx % 2 === 0) {
        flickeringLights.push({
          x: px,
          y: 4.2,
          z: pz,
          colorHex: 0xc084fc,
          distance: 22,
          decay: 1.3,
          halo: pHalo,
          baseIntensity: 19,
          phase: idx * 1.3,
          mapStage: 6,
        });
      }
      obstacles.push({ minX: px - 1.45, maxX: px + 1.45, minZ: pz - 1.45, maxZ: pz + 1.45, minY: 0, maxY: 6.0, mapStage: 6 });
    });

    // 4 Grand Gilded Portal Archways across Crossroads
    [
      [0, -20, true],
      [0, 20, true],
      [-20, 0, false],
      [20, 0, false],
    ].forEach(([ax, az, isNS]) => {
      const nx = ax as number;
      const nz = az as number;
      const ns = isNS as boolean;
      addBlock(6, ns ? nx - 4.6 : nx, 2.8, ns ? nz : nz - 4.6, 0.78, 5.6, 0.78, astralStoneMat, true, true);
      addBlock(6, ns ? nx + 4.6 : nx, 2.8, ns ? nz : nz + 4.6, 0.78, 5.6, 0.78, astralStoneMat, true, true);
      addBlock(6, nx, 5.55, nz, ns ? 10.2 : 0.9, 0.78, ns ? 0.9 : 10.2, astralGoldMat, false, true);
      addBlock(6, nx, 5.1, nz, ns ? 8.8 : 0.22, 0.14, ns ? 0.22 : 8.8, voidVioletMat, false, false);
    });

    // 4 Void Conduit Monolith Reactors in Outer Corners
    [
      [-43, -43],
      [43, -43],
      [-43, 43],
      [43, 43],
    ].forEach(([dx, dz]) => {
      const reactor = new THREE.Group();
      reactor.position.set(dx, 0, dz);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.6, 0.7, 8), astralStoneMat);
      pad.position.y = 0.35;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 7.6, 8), astralStoneMat);
      col.position.y = 4.4;
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.14, 8, 24), astralGoldMat);
      r1.rotation.x = Math.PI / 2;
      r1.position.y = 3.2;
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.12, 8, 24), voidVioletMat);
      r2.rotation.x = Math.PI / 2;
      r2.position.y = 6.2;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), starGoldMat);
      orb.position.y = 9.0;
      const dHalo = createBloomHalo(BLOOM_TEXTURES.amber, 5.6, 0.56);
      dHalo.position.y = 9.0;
      reactor.add(pad, col, r1, r2, orb, dHalo);
      g6.add(reactor);
      obstacles.push({ minX: dx - 2.9, maxX: dx + 2.9, minZ: dz - 2.9, maxZ: dz + 2.9, minY: 0, maxY: 9.0, mapStage: 6 });
    });

    // 2 Anchored Astral Dreadnought Skiffs on East & West Lanes
    [
      [-37, 0, Math.PI / 2],
      [37, 0, -Math.PI / 2],
    ].forEach(([tx, tz, ry]) => {
      const skiff = new THREE.Group();
      skiff.position.set(tx, 0, tz);
      skiff.rotation.y = ry;
      const cradle = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 5.4), astralStoneMat);
      cradle.position.y = 0.28;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.25, 6.4), astralStoneMat);
      hull.position.y = 1.25;
      hull.castShadow = true;
      const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.2, 6.2), astralGoldMat);
      goldTrim.position.y = 1.1;
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 2.2), voidGlassMat);
      canopy.position.set(0, 2.1, 0.6);
      const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.3, 10), voidVioletMat);
      thruster.rotation.x = Math.PI / 2;
      thruster.position.set(0, 1.25, -3.25);
      skiff.add(cradle, hull, goldTrim, canopy, thruster);
      g6.add(skiff);
      obstacles.push({ minX: tx - 3.3, maxX: tx + 3.3, minZ: tz - 1.65, maxZ: tz + 1.65, minY: 0, maxY: 2.5, mapStage: 6 });
    });

    // 4 Floating Astral Crystal Shrines + Gilded Cover Barricades
    [
      [-38, -14],
      [38, -14],
      [-38, 14],
      [38, 14],
    ].forEach(([fx, fz]) => {
      const shrine = new THREE.Group();
      shrine.position.set(fx, 0, fz);
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.75, 0.6, 8), astralStoneMat);
      dais.position.y = 0.3;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.08, 8, 24), astralGoldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.64;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), voidGlassMat);
      crystal.scale.set(0.8, 1.75, 0.8);
      crystal.position.y = 2.4;
      const halo = createBloomHalo(BLOOM_TEXTURES.purple, 5.0, 0.56);
      halo.position.y = 2.4;
      shrine.add(dais, ring, crystal, halo);
      g6.add(shrine);
      obstacles.push({ minX: fx - 2.55, maxX: fx + 2.55, minZ: fz - 2.55, maxZ: fz + 2.55, minY: 0, maxY: 3.6, mapStage: 6 });
    });

    [
      [-11, 0, false],
      [11, 0, false],
      [0, -34, true],
      [0, 34, true],
      [-12, 36, true],
      [12, -36, true],
    ].forEach(([bx, bz, isEW]) => {
      const nx = bx as number;
      const nz = bz as number;
      const ew = isEW as boolean;
      addBlock(6, nx, 0.72, nz, ew ? 4.4 : 1.15, 1.44, ew ? 1.15 : 4.4, astralStoneMat, true, true);
      addBlock(6, nx, 1.48, nz, ew ? 4.48 : 1.2, 0.12, ew ? 1.2 : 4.48, starGoldMat, false, false);
      addBlock(6, nx, 0.85, nz, ew ? 3.8 : 1.24, 0.65, ew ? 1.24 : 3.8, voidGlassMat, false, false);
    });
  }

  // =========================================================================
  // MAP 7: SHATTERED FRONTIER VALLEY (Waves 61+ — MASSIVE 228m x 228m OPEN VALLEY)
  // 12 completely different enterable houses scattered in unique asymmetric locations
  // =========================================================================
  const frontierWindmills: THREE.Group[] = [];
  {
    const g7 = mapGroups[7];

    // Extended wilderness horizon plane + massive playable valley meadow
    const valleyOuter = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 520),
      new THREE.MeshStandardMaterial({ color: 0x161f14, roughness: 0.98 })
    );
    valleyOuter.rotation.x = -Math.PI / 2;
    valleyOuter.position.y = -0.06;
    g7.add(valleyOuter);

    const meadowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ map: prepTex(createFrontierMeadowTexture()), roughness: 0.94 })
    );
    meadowFloor.rotation.x = -Math.PI / 2;
    meadowFloor.receiveShadow = true;
    g7.add(meadowFloor);

    // Asphalt Valley Highway + Asymmetric Dirt Spur Roads connecting scattered districts
    const highwayMat = new THREE.MeshStandardMaterial({ map: prepTex(createRoadTexture()), roughness: 0.86 });
    const dirtRoadMat = new THREE.MeshStandardMaterial({ map: prepTex(createFrontierDirtRoadTexture()), roughness: 0.94 });

    const hwNS = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 224), highwayMat);
    hwNS.rotation.x = -Math.PI / 2;
    hwNS.position.set(-2, 0.03, 0);
    hwNS.receiveShadow = true;

    const hwEW = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 224), highwayMat);
    hwEW.rotation.x = -Math.PI / 2;
    hwEW.rotation.z = Math.PI / 2;
    hwEW.position.set(0, 0.04, 2);
    hwEW.receiveShadow = true;
    g7.add(hwNS, hwEW);

    // Asymmetric gravel/dirt connector spurs leading out to the scattered rural houses
    const addDirtSpur = (x: number, z: number, width: number, length: number, rotY: number) => {
      const spur = new THREE.Mesh(new THREE.PlaneGeometry(width, length), dirtRoadMat);
      spur.rotation.x = -Math.PI / 2;
      spur.rotation.z = rotY;
      spur.position.set(x, 0.025, z);
      spur.receiveShadow = true;
      g7.add(spur);
    };
    addDirtSpur(-48, -50, 6.2, 86, 0.62); // NW spur to Farmhouse & Canyon Depot
    addDirtSpur(44, -62, 6.0, 92, -0.52); // NE spur to Auto Garage & Old Chapel
    addDirtSpur(-62, 46, 5.8, 90, -0.58); // SW spur to Motel & Lakeside Cabin
    addDirtSpur(58, 48, 6.2, 92, 0.56); // SE spur to Watchman Manor & Sawmill
    addDirtSpur(8, 38, 5.4, 56, 0.12); // South branch to Blacksmith Foundry

    // Twilight Starfield + Warm Golden Harvest Moon
    const fStarGeo = new THREE.BufferGeometry();
    const fStarPos = new Float32Array(520 * 3);
    for (let i = 0; i < 520; i++) {
      const th = (i * 2.39996) % (Math.PI * 2);
      const ph = 0.14 + ((i * 37) % 100) * 0.011;
      const r = 215;
      fStarPos[i * 3] = Math.cos(th) * Math.cos(ph) * r;
      fStarPos[i * 3 + 1] = Math.sin(ph) * r + 24;
      fStarPos[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * r;
    }
    fStarGeo.setAttribute('position', new THREE.BufferAttribute(fStarPos, 3));
    g7.add(new THREE.Points(fStarGeo, new THREE.PointsMaterial({ color: 0xfef3c7, size: 0.9, transparent: true, opacity: 0.78 })));

    const harvestMoon = new THREE.Mesh(new THREE.SphereGeometry(12.5, 22, 22), new THREE.MeshBasicMaterial({ color: 0xfdba74 }));
    harvestMoon.position.set(110, 96, -155);
    const harvestHalo = createBloomHalo(BLOOM_TEXTURES.amber, 62, 0.78);
    harvestHalo.position.copy(harvestMoon.position);
    g7.add(harvestMoon, harvestHalo);

    // Distinct architectural materials for the 12 scattered houses
    const barnWoodMat = new THREE.MeshStandardMaterial({ map: prepTex(createTimberPlankTexture('#7f2d24', '#3b110d')), roughness: 0.86 });
    const cedarLogMat = new THREE.MeshStandardMaterial({ map: prepTex(createTimberPlankTexture('#784c28', '#3c2411')), roughness: 0.88 });
    const weatheredWoodMat = new THREE.MeshStandardMaterial({ map: prepTex(createTimberPlankTexture('#544639', '#2b221a')), roughness: 0.9 });
    const oliveCabinMat = new THREE.MeshStandardMaterial({ map: prepTex(createTimberPlankTexture('#47553c', '#21291b')), roughness: 0.88 });
    const limestoneMat = new THREE.MeshStandardMaterial({ map: prepTex(createStuccoWallTexture('#b5aa99', '#57534e')), roughness: 0.88 });
    const sandstoneMat = new THREE.MeshStandardMaterial({ map: prepTex(createStuccoWallTexture('#b89166', '#61472c')), roughness: 0.86 });
    const dinerTealMat = new THREE.MeshStandardMaterial({ map: prepTex(createStuccoWallTexture('#2b6b73', '#16383d')), roughness: 0.52, metalness: 0.25 });
    const garageMetalMat = new THREE.MeshStandardMaterial({ map: prepTex(createCorrugatedMetalTexture('#3b4c5e')), roughness: 0.5, metalness: 0.62 });
    const manorBrickMat = new THREE.MeshStandardMaterial({ map: prepTex(createHouseWallTexture('#3c4252', '#171b24')), roughness: 0.86 });
    const foundryBrickMat = new THREE.MeshStandardMaterial({ map: prepTex(createHouseWallTexture('#6d2b24', '#260d0b')), roughness: 0.86 });
    const bunkerConcreteMat = new THREE.MeshStandardMaterial({ map: prepTex(createHouseWallTexture('#4b5563', '#1f2937')), roughness: 0.9 });

    const roofDarkSlate = new THREE.MeshStandardMaterial({ map: prepTex(createRoofShingleTexture('#1e293b')), roughness: 0.86 });
    const roofRustTin = new THREE.MeshStandardMaterial({ map: prepTex(createCorrugatedMetalTexture('#5c3424')), roughness: 0.65, metalness: 0.45 });
    const roofForestShingle = new THREE.MeshStandardMaterial({ map: prepTex(createRoofShingleTexture('#1e3a2f')), roughness: 0.86 });
    const roofTerracotta = new THREE.MeshStandardMaterial({ map: prepTex(createRoofShingleTexture('#7c3423')), roughness: 0.82 });
    const conservatoryGlass = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      roughness: 0.15,
      metalness: 0.35,
      transparent: true,
      opacity: 0.34,
    });

    const floorPlankWarm = new THREE.MeshStandardMaterial({ map: prepTex(createInteriorFloorTexture('#4a311c', '#332011')), roughness: 0.84 });
    const floorTileLight = new THREE.MeshStandardMaterial({ map: prepTex(createInteriorFloorTexture('#64748b', '#475569')), roughness: 0.72 });
    const floorConcreteDark = new THREE.MeshStandardMaterial({ map: prepTex(createInteriorFloorTexture('#334155', '#1e293b')), roughness: 0.85 });

    type FrontierHouseStyle =
      | 'farmhouse'
      | 'garage'
      | 'cabin'
      | 'chapel'
      | 'diner'
      | 'sawmill'
      | 'motel'
      | 'manor'
      | 'conservatory'
      | 'lodge'
      | 'foundry'
      | 'depot';

    const buildFrontierHouse = (cfg: {
      name: string;
      cx: number;
      cz: number;
      w: number;
      d: number;
      h: number;
      doorSides: Array<'N' | 'S' | 'E' | 'W'>;
      wallMat: THREE.Material;
      floorMat: THREE.Material;
      roofMat: THREE.Material;
      accentHex: number;
      style: FrontierHouseStyle;
      haloTex?: THREE.Texture;
    }) => {
      const { name, cx, cz, w, d, h, doorSides, wallMat, floorMat, roofMat, accentHex, style } = cfg;
      const haloTex = cfg.haloTex ?? BLOOM_TEXTURES.amber;
      const t = 0.46;
      houseSpots.push({ x: cx, z: cz, mapStage: 7, name });
      houseZones.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, mapStage: 7, name });

      // Interior floor slab
      addBlock(7, cx, 0.06, cz, w - 0.24, 0.12, d - 0.24, floorMat, false, false);

      // Corner structural pilasters
      [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [-w / 2, d / 2],
        [w / 2, d / 2],
      ].forEach(([qx, qz]) => {
        addBlock(7, cx + qx, h / 2, cz + qz, 0.62, h + 0.14, 0.62, style === 'garage' || style === 'depot' ? darkMetalMat : stoneMat, false, true);
      });

      // Walls with doors & shoot-through windows
      const sides: Array<'N' | 'S' | 'E' | 'W'> = ['N', 'S', 'E', 'W'];
      for (const side of sides) {
        const isNS = side === 'N' || side === 'S';
        const wx = side === 'W' ? cx - w / 2 : side === 'E' ? cx + w / 2 : cx;
        const wz = side === 'N' ? cz - d / 2 : side === 'S' ? cz + d / 2 : cz;
        if (doorSides.includes(side)) {
          buildDoorWall(7, name, cx, cz, w, d, h, t, side, wallMat, roofMat, accentHex, haloTex, 0x6b3a1e);
        } else {
          buildWindowWall(
            7,
            wx,
            wz,
            isNS ? w : d,
            h,
            t,
            isNS,
            wallMat,
            style === 'diner' || style === 'garage' ? steelMat : woodTrimMat,
            style === 'conservatory' ? conservatoryGlass : glassMat
          );
        }
      }

      // Unique roof architecture per house type
      addBlock(7, cx, h + 0.1, cz, w + 0.85, 0.22, d + 0.85, darkMetalMat, false, true);
      if (style === 'farmhouse') {
        const hip = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 3.6, 4), roofMat);
        hip.position.set(cx, h + 1.9, cz);
        hip.rotation.y = Math.PI / 4;
        hip.castShadow = true;
        g7.add(hip);
        // Adjacent tall steel grain silo
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.75, 11.5, 14), steelMat);
        silo.position.set(cx - w / 2 - 3.6, 5.75, cz - 1.5);
        silo.castShadow = true;
        const siloDome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), roofRustTin);
        siloDome.position.set(cx - w / 2 - 3.6, 11.5, cz - 1.5);
        g7.add(silo, siloDome);
        obstacles.push({
          minX: cx - w / 2 - 6.3,
          maxX: cx - w / 2 - 0.9,
          minZ: cz - 4.2,
          maxZ: cz + 1.2,
          minY: 0,
          maxY: 12,
          mapStage: 7,
        });
      } else if (style === 'garage') {
        // Flat parapet roof + glowing cyan neon service sign + twin exhaust vents
        addBlock(7, cx, h + 0.65, cz - d / 2 + 0.25, w + 0.4, 0.95, 0.45, steelMat, false, true);
        addBlock(7, cx, h + 0.65, cz + d / 2 - 0.25, w + 0.4, 0.95, 0.45, steelMat, false, true);
        addBlock(7, cx, h + 1.45, cz + d / 2 + 0.1, 7.6, 0.85, 0.28, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), false, false);
        [-4.5, 4.5].forEach((vx) => {
          const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.2, 8), darkMetalMat);
          vent.position.set(cx + vx, h + 1.2, cz - 1.5);
          g7.add(vent);
        });
      } else if (style === 'cabin') {
        // Steep chalet A-frame roof + stone chimney + front timber porch posts
        const chalet = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 4.8, 4), roofMat);
        chalet.position.set(cx, h + 2.5, cz);
        chalet.rotation.y = Math.PI / 4;
        chalet.castShadow = true;
        g7.add(chalet);
        addBlock(7, cx - w * 0.26, h + 2.8, cz - d * 0.2, 1.3, 4.4, 1.3, stoneMat, false, true);
      } else if (style === 'chapel') {
        // Steep nave roof + soaring bell-tower steeple with glowing lantern
        const nave = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.68, 4.2, 4), roofMat);
        nave.position.set(cx, h + 2.2, cz);
        nave.rotation.y = Math.PI / 4;
        nave.castShadow = true;
        g7.add(nave);
        addBlock(7, cx, h + 4.8, cz - d * 0.28, 3.6, 6.2, 3.6, wallMat, false, true);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6.4, 4), roofMat);
        spire.position.set(cx, h + 11.0, cz - d * 0.28);
        spire.rotation.y = Math.PI / 4;
        spire.castShadow = true;
        const bellGlow = createBloomHalo(BLOOM_TEXTURES.amber, 5.2, 0.78);
        bellGlow.position.set(cx, h + 6.4, cz - d * 0.28);
        g7.add(spire, bellGlow);
      } else if (style === 'diner') {
        // Retro flat chrome parapet + glowing magenta-amber neon trim band + rooftop pylon
        addBlock(7, cx, h + 0.55, cz, w + 0.5, 0.75, d + 0.5, steelMat, false, true);
        addBlock(7, cx, h + 0.72, cz + d / 2 + 0.3, w + 0.7, 0.16, 0.12, new THREE.MeshBasicMaterial({ color: 0xf43f5e }), false, false);
        addBlock(7, cx, h + 0.72, cz - d / 2 - 0.3, w + 0.7, 0.16, 0.12, new THREE.MeshBasicMaterial({ color: 0xf43f5e }), false, false);
        addBlock(7, cx + w * 0.25, h + 2.2, cz, 4.2, 2.2, 0.45, new THREE.MeshBasicMaterial({ color: 0xfbbf24 }), false, false);
      } else if (style === 'sawmill') {
        // Stepped industrial clerestory roof + exterior timber stack
        addBlock(7, cx, h + 0.65, cz, w + 1.0, 0.9, d + 0.8, roofMat, false, true);
        addBlock(7, cx, h + 1.7, cz, w * 0.62, 1.3, d * 0.42, wallMat, false, true);
        addBlock(7, cx, h + 2.45, cz, w * 0.68, 0.25, d * 0.48, roofMat, false, false);
        // Stacked log pile outside south edge
        for (let k = 0; k < 3; k++) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 6.2, 8), cedarLogMat);
          log.rotation.z = Math.PI / 2;
          log.position.set(cx, 0.44 + (k === 2 ? 0.65 : 0), cz + d / 2 + 2.2 + (k === 0 ? -0.45 : k === 1 ? 0.45 : 0));
          g7.add(log);
        }
        obstacles.push({ minX: cx - 3.2, maxX: cx + 3.2, minZ: cz + d / 2 + 1.2, maxZ: cz + d / 2 + 3.2, minY: 0, maxY: 1.5, mapStage: 7 });
      } else if (style === 'motel') {
        // Long cantilevered overhang awning + tall glowing motel sign pylon
        addBlock(7, cx, h + 0.35, cz - 1.2, w + 1.2, 0.45, d + 2.8, roofMat, false, true);
        addBlock(7, cx + w / 2 + 2.4, 4.2, cz - d / 2 - 1.2, 0.55, 8.4, 0.55, steelMat, true, true);
        addBlock(7, cx + w / 2 + 2.4, 7.2, cz - d / 2 - 1.2, 4.4, 1.8, 0.4, new THREE.MeshBasicMaterial({ color: 0xf59e0b }), false, false);
      } else if (style === 'manor') {
        // Grand hip roof + twin stone chimneys + central illuminated watch cupola
        const manorRoof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 4.6, 4), roofMat);
        manorRoof.position.set(cx, h + 2.4, cz);
        manorRoof.rotation.y = Math.PI / 4;
        manorRoof.castShadow = true;
        g7.add(manorRoof);
        [-w * 0.28, w * 0.28].forEach((ox) => {
          addBlock(7, cx + ox, h + 3.1, cz - d * 0.2, 1.35, 3.8, 1.35, manorBrickMat, false, true);
        });
        addBlock(7, cx, h + 4.9, cz, 3.2, 2.2, 3.2, glassMat, false, false);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.0, 4), roofMat);
        cap.position.set(cx, h + 7.0, cz);
        cap.rotation.y = Math.PI / 4;
        g7.add(cap);
      } else if (style === 'conservatory') {
        // Translucent vaulted botanical skylight dome + emerald grow-beacon
        const dome = new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.52, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), conservatoryGlass);
        dome.position.set(cx, h + 0.1, cz);
        const rib1 = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.52, 0.14, 6, 20, Math.PI), darkMetalMat);
        rib1.position.set(cx, h + 0.1, cz);
        const rib2 = rib1.clone();
        rib2.rotation.y = Math.PI / 2;
        g7.add(dome, rib1, rib2);
      } else if (style === 'lodge') {
        // Elevated rooftop observation deck + railings + tall radio antenna
        addBlock(7, cx, h + 0.35, cz, w + 1.4, 0.35, d + 1.4, cedarLogMat, false, true);
        addBlock(7, cx, h + 1.35, cz - d / 2 - 0.55, w + 1.4, 0.16, 0.16, woodTrimMat, false, false);
        addBlock(7, cx, h + 1.35, cz + d / 2 + 0.55, w + 1.4, 0.16, 0.16, woodTrimMat, false, false);
        const deckRoof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.56, 2.6, 4), roofMat);
        deckRoof.position.set(cx, h + 3.6, cz);
        deckRoof.rotation.y = Math.PI / 4;
        const radioPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 6.5, 6), steelMat);
        radioPole.position.set(cx + 2.2, h + 5.8, cz - 1.8);
        g7.add(deckRoof, radioPole);
      } else if (style === 'foundry') {
        // Heavy industrial pitched roof + tall smoking forge chimney with ember glow
        addBlock(7, cx, h + 0.9, cz, w * 0.92, 1.5, d * 0.88, roofMat, false, true);
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 8.2, 10), foundryBrickMat);
        stack.position.set(cx + w * 0.28, h + 4.2, cz + d * 0.22);
        stack.castShadow = true;
        const emberHalo = createBloomHalo(BLOOM_TEXTURES.amber, 5.0, 0.82);
        emberHalo.position.set(cx + w * 0.28, h + 8.6, cz + d * 0.22);
        g7.add(stack, emberHalo);
      } else {
        // Canyon Supply Depot: reinforced bunker roof + angled solar array + comms dish
        addBlock(7, cx, h + 0.45, cz, w + 0.5, 0.7, d + 0.5, concreteMat, false, true);
        addBlock(7, cx, h + 0.85, cz + d / 2 + 0.15, w + 0.55, 0.24, 0.2, hazardMat, false, false);
        [-2.8, 2.8].forEach((sx) => {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.4), techPanelCyanMat);
          panel.position.set(cx + sx, h + 1.4, cz - 1.8);
          panel.rotation.x = 0.35;
          g7.add(panel);
        });
      }

      // Interior ceiling lamp & subtle warm light
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshBasicMaterial({ color: accentHex }));
      bulb.position.set(cx, h - 0.52, cz);
      const bHalo = createBloomHalo(haloTex, 3.8, 0.7);
      bHalo.position.set(cx, h - 0.58, cz);
      g7.add(bulb, bHalo);
      flickeringLights.push({
        x: cx,
        y: h - 0.85,
        z: cz,
        colorHex: accentHex,
        distance: 28,
        decay: 1.25,
        halo: bHalo,
        baseIntensity: 28,
        phase: cx * 0.3 + cz * 0.5,
        mapStage: 7,
      });

      // Interior tactical cover & themed furniture (never blocking doorways)
      addBlock(7, cx - w * 0.24, 0.65, cz - d * 0.2, 1.5, 1.3, 1.5, crateMat, true, false);
      if (style === 'chapel') {
        [-2.4, 0, 2.4].forEach((pz) => {
          addBlock(7, cx - 2.6, 0.48, cz + pz, 3.2, 0.85, 0.75, woodTrimMat, true, false);
          addBlock(7, cx + 2.6, 0.48, cz + pz, 3.2, 0.85, 0.75, woodTrimMat, true, false);
        });
      } else if (style === 'diner') {
        addBlock(7, cx - 1.5, 0.55, cz + 1.8, 7.2, 1.05, 1.1, steelMat, true, false);
        addBlock(7, cx + 4.4, 1.0, cz - 1.8, 1.4, 1.9, 1.4, new THREE.MeshBasicMaterial({ color: 0xf43f5e }), true, false);
      } else if (style === 'garage') {
        addBlock(7, cx + 3.2, 0.95, cz - 2.2, 3.8, 1.8, 1.6, rustMat, true, false);
        addBlock(7, cx - 4.4, 1.1, cz + 1.8, 1.4, 2.1, 3.2, techPanelAmberMat, true, false);
      } else if (style === 'conservatory') {
        addBlock(7, cx + 2.2, 0.55, cz - 1.8, 3.4, 0.95, 1.8, new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 }), true, false);
        addBlock(7, cx - 2.2, 0.55, cz + 1.8, 3.4, 0.95, 1.8, new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 }), true, false);
      } else {
        addBlock(7, cx + w * 0.22, 0.6, cz + d * 0.18, 2.2, 1.15, 1.35, style === 'depot' || style === 'foundry' ? steelMat : woodTrimMat, true, false);
      }
    };

    // 12 completely different houses scattered in unique, non-symmetric places across the massive valley!
    buildFrontierHouse({
      name: 'Hillcrest Farmhouse',
      cx: -72,
      cz: -68,
      w: 16,
      d: 12,
      h: 5.2,
      doorSides: ['S', 'E'],
      wallMat: barnWoodMat,
      floorMat: floorPlankWarm,
      roofMat: roofDarkSlate,
      accentHex: 0xfbbf24,
      style: 'farmhouse',
    });
    buildFrontierHouse({
      name: 'Rusty Auto Garage',
      cx: 18,
      cz: -82,
      w: 19,
      d: 12,
      h: 5.4,
      doorSides: ['S', 'W'],
      wallMat: garageMetalMat,
      floorMat: floorConcreteDark,
      roofMat: roofRustTin,
      accentHex: 0x38bdf8,
      style: 'garage',
      haloTex: BLOOM_TEXTURES.cyan,
    });
    buildFrontierHouse({
      name: 'Lakeside Timber Cabin',
      cx: -88,
      cz: 12,
      w: 11,
      d: 10,
      h: 4.4,
      doorSides: ['E'],
      wallMat: cedarLogMat,
      floorMat: floorPlankWarm,
      roofMat: roofForestShingle,
      accentHex: 0xfdba74,
      style: 'cabin',
    });
    buildFrontierHouse({
      name: 'Old Frontier Chapel',
      cx: 76,
      cz: -54,
      w: 13,
      d: 18,
      h: 6.0,
      doorSides: ['W', 'S'],
      wallMat: limestoneMat,
      floorMat: floorTileLight,
      roofMat: roofDarkSlate,
      accentHex: 0xfef08a,
      style: 'chapel',
    });
    buildFrontierHouse({
      name: 'Crossroads Diner',
      cx: -14,
      cz: -34,
      w: 17,
      d: 11,
      h: 4.6,
      doorSides: ['N', 'E'],
      wallMat: dinerTealMat,
      floorMat: floorTileLight,
      roofMat: steelMat,
      accentHex: 0xf472b6,
      style: 'diner',
      haloTex: BLOOM_TEXTURES.red,
    });
    buildFrontierHouse({
      name: 'Timber Sawmill',
      cx: 86,
      cz: 22,
      w: 18,
      d: 13,
      h: 5.6,
      doorSides: ['W', 'N'],
      wallMat: weatheredWoodMat,
      floorMat: floorPlankWarm,
      roofMat: roofRustTin,
      accentHex: 0xf59e0b,
      style: 'sawmill',
    });
    buildFrontierHouse({
      name: 'Roadside Motel',
      cx: -52,
      cz: 74,
      w: 22,
      d: 10.5,
      h: 4.8,
      doorSides: ['N', 'E'],
      wallMat: sandstoneMat,
      floorMat: floorTileLight,
      roofMat: roofTerracotta,
      accentHex: 0xfb923c,
      style: 'motel',
    });
    buildFrontierHouse({
      name: 'Watchman Manor',
      cx: 58,
      cz: 78,
      w: 17,
      d: 16,
      h: 6.4,
      doorSides: ['N', 'W'],
      wallMat: manorBrickMat,
      floorMat: floorPlankWarm,
      roofMat: roofDarkSlate,
      accentHex: 0x38bdf8,
      style: 'manor',
      haloTex: BLOOM_TEXTURES.cyan,
    });
    buildFrontierHouse({
      name: 'Botanical Conservatory',
      cx: -34,
      cz: 16,
      w: 13,
      d: 12,
      h: 5.0,
      doorSides: ['E', 'S'],
      wallMat: limestoneMat,
      floorMat: floorTileLight,
      roofMat: conservatoryGlass,
      accentHex: 0x34d399,
      style: 'conservatory',
      haloTex: BLOOM_TEXTURES.green,
    });
    buildFrontierHouse({
      name: 'Ranger Lookout Lodge',
      cx: 36,
      cz: -12,
      w: 11.5,
      d: 12.5,
      h: 5.4,
      doorSides: ['W', 'S'],
      wallMat: oliveCabinMat,
      floorMat: floorPlankWarm,
      roofMat: roofForestShingle,
      accentHex: 0xfbbf24,
      style: 'lodge',
    });
    buildFrontierHouse({
      name: 'Blacksmith Foundry',
      cx: 8,
      cz: 66,
      w: 15,
      d: 13,
      h: 5.4,
      doorSides: ['N', 'W'],
      wallMat: foundryBrickMat,
      floorMat: floorConcreteDark,
      roofMat: roofRustTin,
      accentHex: 0xf97316,
      style: 'foundry',
      haloTex: BLOOM_TEXTURES.red,
    });
    buildFrontierHouse({
      name: 'Canyon Supply Depot',
      cx: -82,
      cz: -26,
      w: 14,
      d: 15,
      h: 5.0,
      doorSides: ['E', 'S'],
      wallMat: bunkerConcreteMat,
      floorMat: floorConcreteDark,
      roofMat: concreteMat,
      accentHex: 0x22d3ee,
      style: 'depot',
      haloTex: BLOOM_TEXTURES.cyan,
    });

    // Central Landmark: Ruined Frontier Clocktower at (-2, -4)
    {
      const cx = -2;
      const cz = -4;
      addBlock(7, cx, 0.25, cz, 8.8, 0.5, 8.8, stoneMat, false, false);
      addBlock(7, cx, 6.2, cz, 4.4, 12.4, 4.4, limestoneMat, true, true);
      addBlock(7, cx, 13.6, cz, 5.0, 2.8, 5.0, manorBrickMat, false, true);
      const clockFaceMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      [
        [0, 13.6, 2.55, 1.8, 1.8, 0.1],
        [0, 13.6, -2.55, 1.8, 1.8, 0.1],
        [2.55, 13.6, 0, 0.1, 1.8, 1.8],
        [-2.55, 13.6, 0, 0.1, 1.8, 1.8],
      ].forEach(([ox, oy, oz, sw, sh, sd]) => {
        addBlock(7, cx + ox, oy, cz + oz, sw, sh, sd, clockFaceMat, false, false);
      });
      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 6.2, 4), roofDarkSlate);
      spire.position.set(cx, 18.1, cz);
      spire.rotation.y = Math.PI / 4;
      spire.castShadow = true;
      const beaconHalo = createBloomHalo(BLOOM_TEXTURES.amber, 7.5, 0.85);
      beaconHalo.position.set(cx, 21.5, cz);
      g7.add(spire, beaconHalo);
    }

    // 2 Animated Tall Frontier Windmills at (-42, -78) and (62, 16)
    [
      [-42, -78, 0.4],
      [62, 16, -0.7],
    ].forEach(([wx, wz, rotY]) => {
      const base = new THREE.Group();
      base.position.set(wx, 0, wz);
      base.rotation.y = rotY;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 2.3, 14.5, 8), weatheredWoodMat);
      tower.position.y = 7.25;
      tower.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2.4, 8), roofRustTin);
      cap.position.y = 15.6;
      const hub = new THREE.Group();
      hub.position.set(0, 13.6, 1.45);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.9, 10), darkMetalMat);
      axle.rotation.x = Math.PI / 2;
      hub.add(axle);
      for (let b = 0; b < 4; b++) {
        const bladeHolder = new THREE.Group();
        bladeHolder.rotation.z = (b * Math.PI) / 2;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.4, 0.14), woodTrimMat);
        spar.position.y = 2.7;
        const sail = new THREE.Mesh(new THREE.BoxGeometry(1.05, 4.2, 0.06), limestoneMat);
        sail.position.set(0.42, 3.1, 0.04);
        bladeHolder.add(spar, sail);
        hub.add(bladeHolder);
      }
      base.add(tower, cap, hub);
      g7.add(base);
      frontierWindmills.push(hub);
      obstacles.push({ minX: wx - 2.4, maxX: wx + 2.4, minZ: wz - 2.4, maxZ: wz + 2.4, minY: 0, maxY: 15, mapStage: 7 });
    });

    // Elevated Frontier Water Tower at (46, -42)
    {
      const tx = 46;
      const tz = -42;
      [
        [-1.8, -1.8],
        [1.8, -1.8],
        [-1.8, 1.8],
        [1.8, 1.8],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 10.5, 6), steelMat);
        leg.position.set(tx + lx, 5.25, tz + lz);
        g7.add(leg);
      });
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 5.2, 14), cedarLogMat);
      tank.position.set(tx, 13.0, tz);
      tank.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.4, 14), roofRustTin);
      roof.position.set(tx, 16.8, tz);
      g7.add(tank, roof);
      obstacles.push({ minX: tx - 2.4, maxX: tx + 2.4, minZ: tz - 2.4, maxZ: tz + 2.4, minY: 0, maxY: 11, mapStage: 7 });
    }

    // Instanced Valley Pine Forest (78 trees) & Natural Perimeter Mountain Cliffs (52 crags)
    {
      const pineCoords: Array<[number, number, number]> = [
        // Outer perimeter ring strictly outside ±114m square valley fence
        ...Array.from({ length: 48 }, (_, i) => {
          const ang = (i / 48) * Math.PI * 2;
          const [px, pz] = placeOutsideSquare(ang, 114, 10 + (i % 4) * 7);
          return [px, pz, 1.15 + (i % 5) * 0.16] as [number, number, number];
        }),
        // Scattered inner valley pine groves (carefully clear of all 12 houses & roads)
        [-102, -88, 1.2], [-96, -54, 1.05], [-52, -92, 1.15], [-26, -78, 0.95],
        [46, -94, 1.2], [96, -86, 1.1], [102, -32, 1.05], [56, -24, 0.92],
        [-58, -14, 1.0], [-56, 38, 1.12], [-98, 48, 1.22], [-92, 86, 1.18],
        [-22, 92, 1.08], [32, 96, 1.15], [96, 62, 1.2], [98, 92, 1.14],
        [24, 28, 0.95], [-22, 46, 1.0], [64, -8, 1.02], [-66, 44, 0.96],
        [32, -52, 1.04], [-38, -56, 0.98], [44, 44, 1.06], [-18, -88, 1.1],
        [84, -14, 1.08], [-98, -6, 1.14], [-14, 78, 0.95], [82, 84, 1.18],
        [16, -42, 0.9], [-64, -92, 1.12],
      ];

      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.56, 3.6, 6);
      const foliageGeo1 = new THREE.ConeGeometry(2.7, 4.4, 7);
      const foliageGeo2 = new THREE.ConeGeometry(2.0, 3.8, 7);
      const pTrunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2110, roughness: 0.94 });
      const pLeafMat1 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
      const pLeafMat2 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

      const instTrunks = new THREE.InstancedMesh(trunkGeo, pTrunkMat, pineCoords.length);
      const instTier1 = new THREE.InstancedMesh(foliageGeo1, pLeafMat1, pineCoords.length);
      const instTier2 = new THREE.InstancedMesh(foliageGeo2, pLeafMat2, pineCoords.length);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();

      pineCoords.forEach(([tx, tz, sc], idx) => {
        dummy.position.set(tx, 1.8 * sc, tz);
        dummy.scale.set(sc, sc, sc);
        dummy.rotation.set(0, idx * 1.1, 0);
        dummy.updateMatrix();
        instTrunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(tx, 4.2 * sc, tz);
        dummy.updateMatrix();
        instTier1.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(tx, 6.6 * sc, tz);
        dummy.updateMatrix();
        instTier2.setMatrixAt(idx, dummy.matrix);

        tint.setHex(idx % 3 === 0 ? 0x1b4328 : idx % 3 === 1 ? 0x26522e : 0x344e25);
        instTier1.setColorAt(idx, tint);
        tint.offsetHSL(0.01, 0.04, 0.05);
        instTier2.setColorAt(idx, tint);

        if (Math.abs(tx) < 110 && Math.abs(tz) < 110) {
          obstacles.push({ minX: tx - 0.65, maxX: tx + 0.65, minZ: tz - 0.65, maxZ: tz + 0.65, minY: 0, maxY: 5, mapStage: 7 });
        }
      });
      instTrunks.instanceMatrix.needsUpdate = true;
      instTier1.instanceMatrix.needsUpdate = true;
      instTier2.instanceMatrix.needsUpdate = true;
      if (instTier1.instanceColor) instTier1.instanceColor.needsUpdate = true;
      if (instTier2.instanceColor) instTier2.instanceColor.needsUpdate = true;
      instTrunks.computeBoundingSphere();
      instTier1.computeBoundingSphere();
      instTier2.computeBoundingSphere();
      g7.add(instTrunks, instTier1, instTier2);

      // Natural Perimeter Canyon Cliffs & Mountain Ridges strictly outside ±114m fence (never poking into corners)
      const cliffGeo = new THREE.DodecahedronGeometry(1, 0);
      const cliffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.06 });
      const cliffCount = 56;
      const instCliffs = new THREE.InstancedMesh(cliffGeo, cliffMat, cliffCount);
      for (let i = 0; i < cliffCount; i++) {
        const ang = (i / cliffCount) * Math.PI * 2;
        const sx = 12 + (i % 5) * 3.5;
        const sy = 14 + (i % 4) * 7.5;
        const sz = 11 + ((i * 3) % 5) * 3.0;
        const rockRadius = Math.max(sx, sz);
        const [cx, cz] = placeOutsideSquare(ang, 114, rockRadius + 10 + (i % 3) * 14);
        dummy.position.set(cx, sy * 0.42, cz);
        dummy.rotation.set((i % 3) * 0.12, ang, (i % 2) * 0.08);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        instCliffs.setMatrixAt(i, dummy.matrix);
        tint.setHex(i % 3 === 0 ? 0x3b3332 : i % 3 === 1 ? 0x4b423c : 0x2e2a33);
        instCliffs.setColorAt(i, tint);
      }
      instCliffs.instanceMatrix.needsUpdate = true;
      if (instCliffs.instanceColor) instCliffs.instanceColor.needsUpdate = true;
      instCliffs.computeBoundingSphere();
      g7.add(instCliffs);
    }

    // Frontier Perimeter Timber & Stone Boundary Fence at ±114m
    const buildValleyFence = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const isX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
      addBlock(7, mx, 0.55, mz, isX ? len : 0.9, 1.1, isX ? 0.9 : len, stoneMat, true, false);
      addBlock(7, mx, 2.2, mz, isX ? len : 0.24, 0.24, isX ? 0.24 : len, woodTrimMat, false, false);
      addBlock(7, mx, 3.3, mz, isX ? len : 0.24, 0.24, isX ? 0.24 : len, woodTrimMat, false, false);
      obstacles.push({
        minX: mx - (isX ? len / 2 : 0.55),
        maxX: mx + (isX ? len / 2 : 0.55),
        minZ: mz - (isX ? 0.55 : len / 2),
        maxZ: mz + (isX ? 0.55 : len / 2),
        minY: 0,
        maxY: 4.0,
        mapStage: 7,
      });
    };
    buildValleyFence(-114, -114, 114, -114);
    buildValleyFence(-114, 114, 114, 114);
    buildValleyFence(-114, -114, -114, 114);
    buildValleyFence(114, -114, 114, 114);

    // 4 Abandoned Frontier Pickup / Cargo Trucks along roads & dirt spurs
    const fTireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 });
    [
      [-10, 32, 0x7c2d12, 0.14],
      [26, 8, 0x1e3a5f, -Math.PI / 2 + 0.12],
      [-54, -36, 0x365314, 0.72],
      [48, -68, 0x713f12, -0.58],
    ].forEach(([vx, vz, colHex, rotY]) => {
      const grp = new THREE.Group();
      grp.position.set(vx, 0, vz);
      grp.rotation.y = rotY;
      const bodyMat = new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.65, metalness: 0.35 });
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 5.8), darkMetalMat);
      chassis.position.y = 0.72;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.55, 2.1), bodyMat);
      cab.position.set(0, 1.72, 1.25);
      cab.castShadow = true;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 3.0), bodyMat);
      bed.position.set(0, 1.35, -1.35);
      const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.1), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      hl1.position.set(-0.7, 1.15, 2.92);
      const hl2 = hl1.clone();
      hl2.position.x = 0.7;
      grp.add(chassis, cab, bed, hl1, hl2);
      [
        [-1.18, 1.85],
        [1.18, 1.85],
        [-1.18, -1.65],
        [1.18, -1.65],
      ].forEach(([wx, wz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 10), fTireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.5, wz);
        grp.add(wheel);
      });
      g7.add(grp);
      const halfX = Math.abs(Math.sin(rotY)) > 0.5 ? 3.2 : 1.5;
      const halfZ = Math.abs(Math.sin(rotY)) > 0.5 ? 1.5 : 3.2;
      obstacles.push({ minX: vx - halfX, maxX: vx + halfX, minZ: vz - halfZ, maxZ: vz + halfZ, minY: 0, maxY: 2.6, mapStage: 7 });
    });

    // 8 Roadside Streetlamps + 6 Glowing Campfire Barrels + 10 Tactical Cover Walls / Hay Bales
    [
      [-7.5, -56], [4.5, -22], [-7.5, 24], [4.5, 58],
      [-52, -4], [52, 8], [-82, 34], [74, -22],
    ].forEach(([lx, lz], i) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 7.6, 8), darkMetalMat);
      pole.position.set(lx, 3.8, lz);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.5), steelMat);
      lamp.position.set(lx, 7.55, lz);
      const halo = createBloomHalo(BLOOM_TEXTURES.amber, 4.4, 0.68);
      halo.position.set(lx, 7.25, lz);
      g7.add(pole, lamp, halo);
      if (i % 2 === 0) {
        flickeringLights.push({
          x: lx,
          y: 7.0,
          z: lz,
          colorHex: 0xfde68a,
          distance: 34,
          decay: 1.25,
          halo,
          baseIntensity: 34,
          phase: i * 1.7,
          mapStage: 7,
        });
      }
      obstacles.push({ minX: lx - 0.25, maxX: lx + 0.25, minZ: lz - 0.25, maxZ: lz + 0.25, minY: 0, maxY: 7.6, mapStage: 7 });
    });

    const hayMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.96 });
    [
      [-48, -56], [52, -32], [-64, 52], [32, 54], [-18, -56], [18, 34],
      [-76, -4], [72, 46], [-28, -8], [26, -34],
    ].forEach(([cx, cz], idx) => {
      if (idx % 2 === 0) {
        addBlock(7, cx, 0.65, cz, 3.8, 1.3, 1.25, stoneMat, true, true);
      } else {
        addBlock(7, cx, 0.72, cz, 2.4, 1.44, 1.8, hayMat, true, true);
      }
    });
  }

  // =========================================================================
  // INTERACTIVE WORLD TRAPS, EXPLOSIVE BARRELS, JUMP PADS & ZIP-LINES (ALL 7 MAPS)
  // =========================================================================
  const traps: WorldTrap[] = [];
  const barrels: ExplosiveBarrel[] = [];
  const jumpPads: JumpPad[] = [];
  const zipLines: ZipLine[] = [];

  const nudgeClearOfHouses = (stage: MapStage, x: number, z: number, pad = 2.4): [number, number] => {
    let rx = x;
    let rz = z;
    for (let attempt = 0; attempt < 4; attempt++) {
      let shifted = false;
      for (let i = 0; i < houseZones.length; i++) {
        const hz = houseZones[i];
        if (hz.mapStage !== stage) continue;
        if (rx > hz.minX - pad && rx < hz.maxX + pad && rz > hz.minZ - pad && rz < hz.maxZ + pad) {
          const dLeft = Math.abs(rx - (hz.minX - pad));
          const dRight = Math.abs(hz.maxX + pad - rx);
          const dTop = Math.abs(rz - (hz.minZ - pad));
          const dBot = Math.abs(hz.maxZ + pad - rz);
          const minD = Math.min(dLeft, dRight, dTop, dBot);
          if (minD === dLeft) rx = hz.minX - pad - 0.6;
          else if (minD === dRight) rx = hz.maxX + pad + 0.6;
          else if (minD === dTop) rz = hz.minZ - pad - 0.6;
          else rz = hz.maxZ + pad + 0.6;
          shifted = true;
        }
      }
      if (!shifted) break;
    }
    return [rx, rz];
  };

  const nudgeClearOfWorld = (stage: MapStage, x: number, z: number, pad = 2.4): [number, number] => {
    let [rx, rz] = nudgeClearOfHouses(stage, x, z, pad);
    const bound = stage === 7 ? 106 : 47;
    for (let attempt = 0; attempt < 6; attempt++) {
      let shifted = false;
      // Keep clear of doorways so traps never obstruct house entries/exits
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        if (d.mapStage !== stage) continue;
        const ddx = rx - d.cx;
        const ddz = rz - d.cz;
        const dist = Math.hypot(ddx, ddz);
        if (dist < 4.2) {
          const push = 4.5 - dist;
          const nx = dist > 0.01 ? ddx / dist : 1;
          const nz = dist > 0.01 ? ddz / dist : 0;
          rx += nx * push;
          rz += nz * push;
          shifted = true;
        }
      }
      // Keep clear of existing solid props (vehicles, crates, pillars, monoliths)
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        if (ob.mapStage !== stage || ob.isDoor || ob.minY > 1.8 || ob.maxY < 0.35) continue;
        const oPad = 1.65;
        if (rx > ob.minX - oPad && rx < ob.maxX + oPad && rz > ob.minZ - oPad && rz < ob.maxZ + oPad) {
          const dLeft = Math.abs(rx - (ob.minX - oPad));
          const dRight = Math.abs(ob.maxX + oPad - rx);
          const dTop = Math.abs(rz - (ob.minZ - oPad));
          const dBot = Math.abs(ob.maxZ + oPad - rz);
          const minD = Math.min(dLeft, dRight, dTop, dBot);
          if (minD === dLeft) rx = ob.minX - oPad - 0.5;
          else if (minD === dRight) rx = ob.maxX + oPad + 0.5;
          else if (minD === dTop) rz = ob.minZ - oPad - 0.5;
          else rz = ob.maxZ + oPad + 0.5;
          shifted = true;
        }
      }
      if (shifted) {
        [rx, rz] = nudgeClearOfHouses(stage, rx, rz, pad);
        rx = Math.max(-bound, Math.min(bound, rx));
        rz = Math.max(-bound, Math.min(bound, rz));
      } else {
        break;
      }
    }
    return [rx, rz];
  };

  // Shared geometries & materials for traps, barrels, jump pads & zip-lines
  const barrelBodyGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.24, 12);
  const barrelBandGeo = new THREE.CylinderGeometry(0.445, 0.445, 0.2, 12);
  const barrelCapGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 8);
  const barrelRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.44, metalness: 0.48 });
  const barrelBandMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });
  const jumpPadBaseGeo = new THREE.CylinderGeometry(1.55, 1.85, 0.24, 8);
  const jumpPadCoreGeo = new THREE.CylinderGeometry(1.08, 1.08, 0.27, 8);
  const jumpPadRingGeo = new THREE.TorusGeometry(1.22, 0.08, 8, 24);
  const jumpPadChevronGeo = new THREE.ConeGeometry(0.48, 0.85, 4);
  const jumpPadCoreMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.5,
  });
  const jumpPadRingMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.85,
  });
  const jumpPadChevronMat = new THREE.MeshBasicMaterial({
    color: 0xa3e635,
    transparent: true,
    opacity: 0.9,
  });
  const zipTowerGeo = new THREE.CylinderGeometry(0.24, 0.36, 1.0, 8);
  const zipBeaconGeo = new THREE.OctahedronGeometry(0.36, 0);
  const zipCableMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const zipAccentMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const zipPulleyMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.7,
    roughness: 0.25,
    metalness: 0.8,
  });

  // Visual-only ground props & enlarged cylindrical/polygonal footprints so trap hazard rings (r=5.58m) touch NOTHING.
  const trapExclCircles: Array<{ stage: MapStage; x: number; z: number; r: number }> = [
    // Map 1: Helipad, windsock, field command tents, inner pine canopies, cones, MG tripods, floodlights & hydrants
    { stage: 1, x: 41, z: -24, r: 5.6 },
    { stage: 1, x: 46.6, z: -27.4, r: 1.0 },
    { stage: 1, x: -39, z: 25, r: 3.5 },
    { stage: 1, x: 23, z: -38, r: 3.5 },
    ...[
      [-43, -40], [-45, -12], [-43, 14], [-41, 40], [43, -40], [45, -10], [44, 12], [41, 40],
      [-12, -43], [14, -44], [-14, 43], [14, 43], [-37, -2], [37, 2],
    ].map(([x, z]) => ({ stage: 1 as MapStage, x, z, r: 3.4 })),
    ...[
      [-4.1, -18.5], [-4.1, -23.5], [4.1, 18.5], [4.1, 23.5],
      [-18.5, 4.1], [18.5, -4.1], [-4.4, -40], [4.4, -40],
    ].map(([x, z]) => ({ stage: 1 as MapStage, x, z, r: 0.45 })),
    ...[[-9, -9], [9, -9], [-9, 9], [9, 9]].map(([x, z]) => ({ stage: 1 as MapStage, x, z, r: 1.0 })),
    ...[[-8.5, -24], [8.5, 26], [-24, -8.5], [24, 8.5]].map(([x, z]) => ({ stage: 1 as MapStage, x, z, r: 0.7 })),
    ...[[6.4, -12], [-6.4, 12], [12, 6.4], [-12, -6.4]].map(([x, z]) => ({ stage: 1 as MapStage, x, z, r: 0.5 })),

    // Map 2: Central reactor core/bollards, cooling towers, acid vats, decon booths & acid puddles
    { stage: 2, x: 0, z: 0, r: 5.5 },
    ...[[-44, -44], [44, -44], [-44, 44], [44, 44]].map(([x, z]) => ({ stage: 2 as MapStage, x, z, r: 6.3 })),
    ...[[-14, -13], [14, -13], [-14, 13], [14, 13]].map(([x, z]) => ({ stage: 2 as MapStage, x, z, r: 3.0 })),
    { stage: 2, x: -15, z: -6.8, r: 2.3 },
    { stage: 2, x: 15, z: 6.8, r: 2.3 },
    { stage: 2, x: -10.8, z: -11.5, r: 1.55 },
    { stage: 2, x: 10.8, z: 11.5, r: 1.45 },
    { stage: 2, x: -11.2, z: 15.8, r: 1.3 },
    { stage: 2, x: 11.2, z: -15.8, r: 1.4 },

    // Map 3: Bio-Core platform, corridor gate arch pillars, cryo pods & robotic arms
    { stage: 3, x: 0, z: 0, r: 5.4 },
    ...[
      [-4.4, -20], [4.4, -20], [-4.4, 20], [4.4, 20],
      [-20, -4.4], [-20, 4.4], [20, -4.4], [20, 4.4],
    ].map(([x, z]) => ({ stage: 3 as MapStage, x, z, r: 0.55 })),
    ...[[-12, -12], [12, -12], [-12, 12], [12, 12]].map(([x, z]) => ({ stage: 3 as MapStage, x, z, r: 1.55 })),
    ...[[-14, -24], [14, -24], [-14, 24], [14, 24]].map(([x, z]) => ({ stage: 3 as MapStage, x, z, r: 2.2 })),

    // Map 4, 5, 6: Central hero plinths & corner drill/radar/reactor pads
    { stage: 4, x: 0, z: 0, r: 5.0 },
    ...[[-43, -43], [43, -43], [-43, 43], [43, 43]].map(([x, z]) => ({ stage: 4 as MapStage, x, z, r: 3.7 })),
    { stage: 5, x: 0, z: 0, r: 5.0 },
    ...[[-43, -43], [43, -43], [-43, 43], [43, 43]].map(([x, z]) => ({ stage: 5 as MapStage, x, z, r: 3.7 })),
    { stage: 6, x: 0, z: 0, r: 5.0 },
    ...[[-43, -43], [43, -43], [-43, 43], [43, 43]].map(([x, z]) => ({ stage: 6 as MapStage, x, z, r: 3.7 })),

    // Map 7: Inner valley pine foliage canopies
    ...[
      [-102, -88, 1.2], [-96, -54, 1.05], [-52, -92, 1.15], [-26, -78, 0.95],
      [46, -94, 1.2], [96, -86, 1.1], [102, -32, 1.05], [56, -24, 0.92],
      [-58, -14, 1.0], [-56, 38, 1.12], [-98, 48, 1.22], [-92, 86, 1.18],
      [-22, 92, 1.08], [32, 96, 1.15], [96, 62, 1.2], [98, 92, 1.14],
      [24, 28, 0.95], [-22, 46, 1.0], [64, -8, 1.02], [-66, 44, 0.96],
      [32, -52, 1.04], [-38, -56, 0.98], [44, 44, 1.06], [-18, -88, 1.1],
      [84, -14, 1.08], [-98, -6, 1.14], [-14, 78, 0.95], [82, 84, 1.18],
      [16, -42, 0.9], [-64, -92, 1.12],
    ].map(([x, z, sc]) => ({ stage: 7 as MapStage, x, z, r: +(2.8 * sc).toFixed(2) })),
  ];
  const trapExclBoxes: Array<{ stage: MapStage; minX: number; maxX: number; minZ: number; maxZ: number }> = [
    // Map 7: Clocktower stepped stone plinth (8.8 x 8.8 around (-2, -4))
    { stage: 7, minX: -6.5, maxX: 2.5, minZ: -8.5, maxZ: 0.5 },
  ];

  const distPointToBoxSq = (px: number, pz: number, minX: number, maxX: number, minZ: number, maxZ: number): number => {
    const qx = px < minX ? minX : px > maxX ? maxX : px;
    const qz = pz < minZ ? minZ : pz > maxZ ? maxZ : pz;
    const dx = px - qx;
    const dz = pz - qz;
    return dx * dx + dz * dz;
  };

  const addWorldTrap = (
    stage: MapStage,
    id: string,
    name: string,
    kind: WorldTrapKind,
    rawX: number,
    rawZ: number
  ) => {
    // Visual hazard ring has outer radius 5.58m; enforce >= 6.45m clearance from every obstacle, prop & wall so it touches NOTHING.
    const objClear = 6.45;
    const objClearSq = objClear * objClear;
    const houseClear = 7.1; // accounts for roof eaves / porch awnings
    const houseClearSq = houseClear * houseClear;

    const isTrapSpotEmpty = (cx: number, cz: number): boolean => {
      const bound = stage === 7 ? 105 : 46.5;
      if (Math.abs(cx) > bound || Math.abs(cz) > bound) return false;
      // Keep clear of player spawn & central Mystery Box
      if (Math.hypot(cx, cz) < 8.5) return false;
      if (stage === 7 && Math.hypot(cx, cz - 8) < 8.5) return false;
      const mPos = mysteryPos[stage];
      if (mPos && Math.hypot(cx - mPos.x, cz - mPos.z) < 8.2) return false;

      // Keep well outside all houses (exact Euclidean distance to house AABB)
      for (let i = 0; i < houseZones.length; i++) {
        const hz = houseZones[i];
        if (hz.mapStage !== stage) continue;
        if (distPointToBoxSq(cx, cz, hz.minX, hz.maxX, hz.minZ, hz.maxZ) < houseClearSq) {
          return false;
        }
      }

      // Keep clear of doorways/porches
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        if (d.mapStage !== stage) continue;
        if (Math.hypot(cx - d.cx, cz - d.cz) < 7.8) return false;
      }

      // Keep clear of ALL solid obstacles (exact Euclidean distance to obstacle AABB)
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        if (ob.mapStage !== stage || ob.isDoor || ob.minY > 3.5 || ob.maxY < 0.05) continue;
        if (distPointToBoxSq(cx, cz, ob.minX, ob.maxX, ob.minZ, ob.maxZ) < objClearSq) {
          return false;
        }
      }

      // Keep clear of non-colliding visual props & circular/oversized footprints
      for (let i = 0; i < trapExclCircles.length; i++) {
        const c = trapExclCircles[i];
        if (c.stage !== stage) continue;
        const need = objClear + c.r;
        if ((cx - c.x) * (cx - c.x) + (cz - c.z) * (cz - c.z) < need * need) return false;
      }
      for (let i = 0; i < trapExclBoxes.length; i++) {
        const b = trapExclBoxes[i];
        if (b.stage === stage && distPointToBoxSq(cx, cz, b.minX, b.maxX, b.minZ, b.maxZ) < objClearSq) {
          return false;
        }
      }

      // Keep clear of barrels, jump pads, zip-line anchor towers, and other traps
      for (let i = 0; i < barrels.length; i++) {
        const b = barrels[i];
        if (b.mapStage === stage && Math.hypot(cx - b.x, cz - b.z) < 7.2) return false;
      }
      for (let i = 0; i < jumpPads.length; i++) {
        const jp = jumpPads[i];
        if (jp.mapStage === stage && Math.hypot(cx - jp.x, cz - jp.z) < 8.4) return false;
      }
      for (let i = 0; i < zipLines.length; i++) {
        const zl = zipLines[i];
        if (zl.mapStage !== stage) continue;
        if (Math.hypot(cx - zl.start.x, cz - zl.start.z) < 8.0) return false;
        if (Math.hypot(cx - zl.end.x, cz - zl.end.z) < 8.0) return false;
      }
      const minTrapGap = stage === 7 ? 32 : 18;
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
      const step = 1.5;
      for (let r = 1; r <= 30; r++) {
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const cx = +(rawX + dx * step).toFixed(2);
            const cz = +(rawZ + dz * step).toFixed(2);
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
      if (bestDistSq === Infinity) {
        const fullBound = stage === 7 ? 104 : 46;
        for (let gz = -fullBound; gz <= fullBound; gz += 2) {
          for (let gx = -fullBound; gx <= fullBound; gx += 2) {
            if (!isTrapSpotEmpty(gx, gz)) continue;
            const dSq = (gx - rawX) * (gx - rawX) + (gz - rawZ) * (gz - rawZ);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestX = gx;
              bestZ = gz;
            }
          }
        }
      }
      if (bestDistSq < Infinity) {
        x = bestX;
        z = bestZ;
      } else {
        [x, z] = nudgeClearOfWorld(stage, rawX, rawZ, 6.6);
      }
    }
    const accentHex = kind === 'tesla' ? 0x38bdf8 : kind === 'cryo' ? 0x67e8f9 : 0xf97316;
    const bloomTex =
      kind === 'tesla' ? BLOOM_TEXTURES.cyan : kind === 'cryo' ? BLOOM_TEXTURES.cyan : BLOOM_TEXTURES.amber;

    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Flush armored trap emitter pad + outer hazard ring (walkable hazard zone, solid central spire)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.08, 8), darkMetalMat);
    base.position.y = 0.04;
    const hazardRingMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.32 });
    const hazardRing = new THREE.Mesh(
      new THREE.TorusGeometry(5.5, 0.08, 6, 32),
      hazardRingMat
    );
    hazardRing.rotation.x = Math.PI / 2;
    hazardRing.position.y = 0.08;

    // Central emitter spire / coils
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 2.5, 8), steelMat);
    pylon.position.y = 1.35;
    pylon.castShadow = true;
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 8, 16), new THREE.MeshBasicMaterial({ color: accentHex }));
    coil1.rotation.x = Math.PI / 2;
    coil1.position.y = 1.65;
    const coil2 = coil1.clone();
    coil2.scale.setScalar(0.76);
    coil2.position.y = 2.25;

    // Status beacon LED (emerald = ready, bright accent = active, amber/red = cooldown)
    const statusLedMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), statusLedMat);
    beacon.position.y = 2.95;

    const halo = createBloomHalo(bloomTex, 3.4, 0.52);
    halo.position.y = 2.9;

    // Active-only swirling energy dome / arc rings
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

  const addExplosiveBarrel = (stage: MapStage, id: string, rawX: number, rawZ: number) => {
    const [x, z] = nudgeClearOfHouses(stage, rawX, rawZ, 2.0);
    const mesh = new THREE.Group();
    mesh.position.set(x, 0, z);
    const body = new THREE.Mesh(barrelBodyGeo, barrelRedMat);
    body.position.y = 0.62;
    body.castShadow = false;
    const band = new THREE.Mesh(barrelBandGeo, barrelBandMat);
    band.position.y = 0.68;
    const cap = new THREE.Mesh(barrelCapGeo, darkMetalMat);
    cap.position.set(0.16, 1.26, 0);
    const glowDot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    glowDot.position.set(0, 1.32, 0);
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
    const [x, z] = nudgeClearOfHouses(stage, rawX, rawZ, 2.6);
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const base = new THREE.Mesh(jumpPadBaseGeo, darkMetalMat);
    base.position.y = 0.12;
    const core = new THREE.Mesh(jumpPadCoreGeo, jumpPadCoreMat);
    core.position.y = 0.14;
    const pulseRing = new THREE.Mesh(jumpPadRingGeo, jumpPadRingMat);
    pulseRing.rotation.x = Math.PI / 2;
    pulseRing.position.y = 0.34;

    const chevronMesh = new THREE.Mesh(jumpPadChevronGeo, jumpPadChevronMat);
    chevronMesh.position.y = 0.95;
    // Tilt chevron subtly toward horizontal launch direction so players can read the trajectory!
    const hLen = Math.hypot(boostVx, boostVz);
    if (hLen > 0.5) {
      const yaw = Math.atan2(boostVx, boostVz);
      chevronMesh.rotation.order = 'YXZ';
      chevronMesh.rotation.y = yaw;
      chevronMesh.rotation.x = 0.45;
    }

    const halo = createBloomHalo(BLOOM_TEXTURES.cyan, 4.2, 0.62);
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
    const [ax, az] = nudgeClearOfHouses(stage, x1, z1, 2.6);
    const [bx, bz] = nudgeClearOfHouses(stage, x2, z2, 2.6);
    const start = new THREE.Vector3(ax, 0, az);
    const end = new THREE.Vector3(bx, 0, bz);
    const group = new THREE.Group();

    const buildTower = (tx: number, tz: number) => {
      const pole = new THREE.Mesh(zipTowerGeo, steelMat);
      pole.scale.set(1, cableY + 0.8, 1);
      pole.position.set(tx, (cableY + 0.8) * 0.5, tz);
      pole.castShadow = false;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.22, 8), darkMetalMat);
      pad.position.set(tx, 0.11, tz);
      const padRing = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 6, 18), zipAccentMat);
      padRing.rotation.x = Math.PI / 2;
      padRing.position.set(tx, 0.24, tz);
      const beacon = new THREE.Mesh(zipBeaconGeo, zipCableMat);
      beacon.position.set(tx, cableY + 1.15, tz);
      const halo = createBloomHalo(BLOOM_TEXTURES.amber, 3.6, 0.62);
      halo.position.set(tx, cableY + 1.15, tz);
      group.add(pole, pad, padRing, beacon, halo);
      obstacles.push({ minX: tx - 0.42, maxX: tx + 0.42, minZ: tz - 0.42, maxZ: tz + 0.42, minY: 0, maxY: cableY, mapStage: stage });
    };

    buildTower(ax, az);
    buildTower(bx, bz);

    // Taut glowing aerial steel zip cable spanning between anchor towers
    const pA = new THREE.Vector3(ax, cableY, az);
    const pB = new THREE.Vector3(bx, cableY, bz);
    const dist = pA.distanceTo(pB);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, dist, 6), zipCableMat);
    cable.position.copy(pA).add(pB).multiplyScalar(0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pB.clone().sub(pA).normalize());
    group.add(cable);

    // Animated idle trolley pulley sliding softly along the cable
    const pulleyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.62), zipPulleyMat);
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

  // Populate Maps 1–6 with Barrels, Jump Pads & Aerial Zip-Lines first
  ([1, 2, 3, 4, 5, 6] as const).forEach((stage) => {
    // 5 Shootable Explosive Barrels on open avenues & ambush corners
    [
      [-8.5, -18],
      [8.5, -18],
      [-18, 9.5],
      [18, 9.5],
      [0, 27.5],
    ].forEach(([bx, bz], idx) => {
      addExplosiveBarrel(stage, `s${stage}_barrel_${idx}`, bx, bz);
    });

    // 4 Directional Jump Pads for high-flying tactical escapes
    addJumpPad(stage, `s${stage}_pad_n`, -14, -38, 10, 17.5, 13);
    addJumpPad(stage, `s${stage}_pad_s`, 14, 38, -10, 17.5, -13);
    addJumpPad(stage, `s${stage}_pad_w`, -42, 7.5, 16, 17.5, -2.5);
    addJumpPad(stage, `s${stage}_pad_e`, 42, -7.5, -16, 17.5, 2.5);

    // 2 Elevated Two-Way Zip-Lines across North & South districts
    addZipLine(stage, `s${stage}_zip_n`, 'North Skyway', -36, -38, 36, -38, 7.4, 26);
    addZipLine(stage, `s${stage}_zip_s`, 'South Skyway', -36, 38, 36, 38, 7.4, 26);
  });

  // Populate Map 7 (Massive 228m × 228m Wave 61 Frontier Valley) with 10 Barrels, 8 Jump Pads & 4 Zip-Lines!
  [
    [-10, -20],
    [8, -26],
    [-14, 18],
    [12, 24],
    [-46, -12],
    [48, -16],
    [-52, 26],
    [52, 28],
    [-2, -66],
    [-2, 68],
  ].forEach(([bx, bz], idx) => {
    addExplosiveBarrel(7, `s7_barrel_${idx}`, bx, bz);
  });

  addJumpPad(7, 's7_pad_cn', -9, -16, 0, 19.5, -21);
  addJumpPad(7, 's7_pad_cs', 9, 18, 0, 19.5, 21);
  addJumpPad(7, 's7_pad_cw', -24, 7, -21, 19.5, 0);
  addJumpPad(7, 's7_pad_ce', 24, -5, 21, 19.5, 0);
  addJumpPad(7, 's7_pad_nw', -68, -64, 17, 20.5, 17);
  addJumpPad(7, 's7_pad_ne', 68, -64, -17, 20.5, 17);
  addJumpPad(7, 's7_pad_sw', -68, 66, 17, 20.5, -17);
  addJumpPad(7, 's7_pad_se', 68, 66, -17, 20.5, -17);

  addZipLine(7, 's7_zip_n', 'North Ridge Express', -84, -52, 82, -52, 9.6, 34);
  addZipLine(7, 's7_zip_s', 'South Valley Express', -84, 54, 82, 54, 9.6, 34);
  addZipLine(7, 's7_zip_w', 'West Canyon Line', -72, -82, -72, 78, 9.6, 34);
  addZipLine(7, 's7_zip_e', 'East Canyon Line', 74, -82, 74, 78, 9.6, 34);

  // =========================================================================
  // UPGRADED MYSTERY BOX + GOLDEN SKY BEAM
  // =========================================================================
  const mysteryBox = new THREE.Group();
  const mCrate = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.98, 1.12), crateMat);
  mCrate.position.y = 0.49;
  mCrate.castShadow = true;
  const mTrim = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.14, 1.2), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  mTrim.position.y = 0.98;
  const mGlowLid = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.6), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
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
  mysteryBox.add(mCrate, mTrim, mGlowLid, mHalo, mysteryBeam);
  scene.add(mysteryBox);

  const mysteryPos: Record<MapStage, THREE.Vector3> = {
    1: new THREE.Vector3(0, 0, -14),
    2: new THREE.Vector3(0, 0, -15),
    3: new THREE.Vector3(0, 0, -15),
    4: new THREE.Vector3(0, 0, -15),
    5: new THREE.Vector3(0, 0, -15),
    6: new THREE.Vector3(0, 0, -15),
    7: new THREE.Vector3(10, 0, -12),
  };

  // Place UNIQUE per-map Hazard Traps AFTER all props, barrels, jump pads, zip-lines & Mystery Box
  // so every single trap is guaranteed to sit in a wide-open empty clearing ($2,000 each)!
  const stageTrapLayouts: Record<
    1 | 2 | 3 | 4 | 5 | 6,
    Array<{ id: string; name: string; kind: WorldTrapKind; x: number; z: number }>
  > = {
    1: [
      { id: 's1_trap_south_ave', name: 'South Checkpoint Coil', kind: 'tesla', x: -1, z: 39 },
      { id: 's1_trap_east_courtyard', name: 'East Courtyard Fuel Jet', kind: 'flame', x: 24, z: -2 },
      { id: 's1_trap_west_lane', name: 'West Avenue Arc Pylon', kind: 'tesla', x: -26, z: 0 },
    ],
    2: [
      { id: 's2_trap_north_spill', name: 'North Spillway Cryo Vent', kind: 'cryo', x: -25, z: -40 },
      { id: 's2_trap_east_cool', name: 'East Cooling Arc Pylon', kind: 'tesla', x: 26, z: 2 },
      { id: 's2_trap_west_yard', name: 'Hazmat Flame Burner', kind: 'flame', x: -26, z: -2 },
    ],
    3: [
      { id: 's3_trap_east_prom', name: 'East Promenade Shock Spire', kind: 'tesla', x: 27, z: 0 },
      { id: 's3_trap_west_atrium', name: 'West Bio-Freeze Chamber', kind: 'cryo', x: -27, z: 0 },
      { id: 's3_trap_ne_plaza', name: 'Quarantine Incinerator', kind: 'flame', x: 26, z: -40 },
    ],
    4: [
      { id: 's4_trap_nw_caldera', name: 'NW Caldera Geyser', kind: 'flame', x: -26, z: -40 },
      { id: 's4_trap_se_trench', name: 'SE Obsidian Inferno', kind: 'flame', x: 26, z: 40 },
      { id: 's4_trap_east_ridge', name: 'East Rift Surge Coil', kind: 'tesla', x: 27, z: 0 },
    ],
    5: [
      { id: 's5_trap_ne_glacier', name: 'NE Glacier Freeze Core', kind: 'cryo', x: 26, z: -40 },
      { id: 's5_trap_sw_trench', name: 'SW Polar Surge Coil', kind: 'tesla', x: -26, z: 40 },
      { id: 's5_trap_west_ridge', name: 'Thermal De-Icer Jet', kind: 'flame', x: -27, z: 0 },
    ],
    6: [
      { id: 's6_trap_east_conduit', name: 'East Astral Storm Pylon', kind: 'tesla', x: 27, z: 0 },
      { id: 's6_trap_south_void', name: 'South Void Stasis Emitter', kind: 'cryo', x: -26, z: 40 },
      { id: 's6_trap_west_sanctum', name: 'West Solar Flare Conduit', kind: 'flame', x: -26, z: -40 },
    ],
  };

  ([1, 2, 3, 4, 5, 6] as const).forEach((stage) => {
    const mapTraps = stageTrapLayouts[stage];
    for (let ti = 0; ti < mapTraps.length; ti++) {
      const t = mapTraps[ti];
      addWorldTrap(stage, t.id, t.name, t.kind, t.x, t.z);
    }
  });

  addWorldTrap(7, 's7_trap_farmhouse', 'Farmhouse Storm Coil', 'tesla', -48, -56);
  addWorldTrap(7, 's7_trap_chapel', 'Chapel Ridge Inferno', 'flame', 52, -32);
  addWorldTrap(7, 's7_trap_sawmill', 'Sawmill Cryo Vent', 'cryo', 64, 38);
  addWorldTrap(7, 's7_trap_motel', 'Motel Road Surge Pylon', 'tesla', -26, 58);
  addWorldTrap(7, 's7_trap_canyon', 'Canyon Outpost Burner', 'flame', -62, -6);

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
  }

  const MAP_LIGHTING_PALETTES: Record<MapStage, MapDayNightPalette> = {
    // 1: Military Outpost — dusty tactical daylight -> burnt-amber sunset -> slate-navy blackout night
    1: {
      dayBg: 0x5d7ea6,
      duskBg: 0x6b3f36,
      nightBg: 0x091020,
      dayFog: 0.005,
      duskFog: 0.0092,
      nightFog: 0.0145,
      dayDir: 0xfff5e1,
      duskDir: 0xfb923c,
      nightDir: 0x94a3b8,
      dayAmb: 0xcbd5e1,
      duskAmb: 0xa16254,
      nightAmb: 0x475569,
      dayHemiSky: 0x93c5fd,
      duskHemiSky: 0xfdba74,
      nightHemiSky: 0x334155,
      dayHemiGround: 0x334155,
      nightHemiGround: 0x0b1120,
      daySpore: 0xfef3c7,
      nightSpore: 0xfef08a,
      sunColor: 0xfef08a,
      moonColor: 0xcbd5e1,
    },
    // 2: Toxic Reactor — hazy chartreuse daylight -> irradiated acid-amber dusk -> biohazard emerald night
    2: {
      dayBg: 0x4d6f49,
      duskBg: 0x4b5c26,
      nightBg: 0x09170f,
      dayFog: 0.0068,
      duskFog: 0.0108,
      nightFog: 0.0155,
      dayDir: 0xecfccb,
      duskDir: 0xbef264,
      nightDir: 0x86efac,
      dayAmb: 0xb7d9a8,
      duskAmb: 0x84a94c,
      nightAmb: 0x36593f,
      dayHemiSky: 0xa3e635,
      duskHemiSky: 0xd9f99d,
      nightHemiSky: 0x166534,
      dayHemiGround: 0x1e3a24,
      nightHemiGround: 0x07120c,
      daySpore: 0xd9f99d,
      nightSpore: 0x84cc16,
      sunColor: 0xd9f99d,
      moonColor: 0x4ade80,
    },
    // 3: Bio Citadel — high-altitude steel-blue daylight -> cyber-indigo twilight -> deep sapphire night
    3: {
      dayBg: 0x527ea8,
      duskBg: 0x2c3b6e,
      nightBg: 0x081326,
      dayFog: 0.0052,
      duskFog: 0.0088,
      nightFog: 0.0126,
      dayDir: 0xf0f9ff,
      duskDir: 0x7dd3fc,
      nightDir: 0x60a5fa,
      dayAmb: 0xbae6fd,
      duskAmb: 0x64748b,
      nightAmb: 0x334e70,
      dayHemiSky: 0x7dd3fc,
      duskHemiSky: 0x818cf8,
      nightHemiSky: 0x1e3a8a,
      dayHemiGround: 0x1e293b,
      nightHemiGround: 0x081021,
      daySpore: 0xbae6fd,
      nightSpore: 0x38bdf8,
      sunColor: 0xe0f2fe,
      moonColor: 0x38bdf8,
    },
    // 4: Obsidian Rift — smoky volcanic bronze daylight -> magma crimson sunset -> obsidian ember night
    4: {
      dayBg: 0x6e4234,
      duskBg: 0x5c1f1c,
      nightBg: 0x12070c,
      dayFog: 0.0062,
      duskFog: 0.0096,
      nightFog: 0.0128,
      dayDir: 0xffedd5,
      duskDir: 0xf97316,
      nightDir: 0xfb923c,
      dayAmb: 0xd6a692,
      duskAmb: 0x9a4638,
      nightAmb: 0x59262e,
      dayHemiSky: 0xfdba74,
      duskHemiSky: 0xef4444,
      nightHemiSky: 0x7c2d12,
      dayHemiGround: 0x2c1317,
      nightHemiGround: 0x12060a,
      daySpore: 0xfdba74,
      nightSpore: 0xf97316,
      sunColor: 0xfb923c,
      moonColor: 0xf87171,
    },
    // 5: Cryo Spire — crisp glacial winter daylight -> polar aurora dusk -> midnight frost night
    5: {
      dayBg: 0x7bb0d4,
      duskBg: 0x384978,
      nightBg: 0x061424,
      dayFog: 0.0048,
      duskFog: 0.0085,
      nightFog: 0.012,
      dayDir: 0xf8fafc,
      duskDir: 0xc4b5fd,
      nightDir: 0x7dd3fc,
      dayAmb: 0xdbeafe,
      duskAmb: 0x818cf8,
      nightAmb: 0x33557a,
      dayHemiSky: 0xbae6fd,
      duskHemiSky: 0xa78bfa,
      nightHemiSky: 0x0c4a6e,
      dayHemiGround: 0x334155,
      nightHemiGround: 0x061322,
      daySpore: 0xf8fafc,
      nightSpore: 0xe0f2fe,
      sunColor: 0xe0f2fe,
      moonColor: 0x7dd3fc,
    },
    // 6: Astral Void — luminous nebula lavender day -> prism-violet eclipse -> cosmic abyss night
    6: {
      dayBg: 0x5a448c,
      duskBg: 0x421f66,
      nightBg: 0x0a051a,
      dayFog: 0.0054,
      duskFog: 0.0086,
      nightFog: 0.0118,
      dayDir: 0xf3e8ff,
      duskDir: 0xe879f9,
      nightDir: 0xc084fc,
      dayAmb: 0xd8b4fe,
      duskAmb: 0x86198f,
      nightAmb: 0x4c1d95,
      dayHemiSky: 0xe9d5ff,
      duskHemiSky: 0xd946ef,
      nightHemiSky: 0x3b0764,
      dayHemiGround: 0x2e1065,
      nightHemiGround: 0x0a0417,
      daySpore: 0xf5d0fe,
      nightSpore: 0xd8b4fe,
      sunColor: 0xf5d0fe,
      moonColor: 0xa855f7,
    },
    // 7: Frontier Valley — bright western blue sky -> golden-hour frontier sunset -> starlit midnight valley
    7: {
      dayBg: 0x6296c8,
      duskBg: 0x8a4b38,
      nightBg: 0x101122,
      dayFog: 0.0024,
      duskFog: 0.004,
      nightFog: 0.006,
      dayDir: 0xfffbeb,
      duskDir: 0xfdba74,
      nightDir: 0xd8c8a8,
      dayAmb: 0xe2e8f0,
      duskAmb: 0xc27a5b,
      nightAmb: 0x4b516d,
      dayHemiSky: 0x93c5fd,
      duskHemiSky: 0xfb923c,
      nightHemiSky: 0x312e81,
      dayHemiGround: 0x574233,
      nightHemiGround: 0x0f1020,
      daySpore: 0xfef3c7,
      nightSpore: 0xfde68a,
      sunColor: 0xfef08a,
      moonColor: 0xfde68a,
    },
  };

  // Celestial Sun & Moon orbs arcing across the sky so the player visibly sees day turn to night
  const skyCelestialGroup = new THREE.Group();
  const sunOrbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false });
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(5.5, 14, 14), sunOrbMat);
  const sunHalo = createBloomHalo(BLOOM_TEXTURES.amber, 26, 0.72);
  sunHalo.material.fog = false;
  sunOrb.add(sunHalo);

  const moonOrbMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, fog: false });
  const moonOrb = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 14), moonOrbMat);
  const moonHalo = createBloomHalo(BLOOM_TEXTURES.cyan, 20, 0.55);
  moonHalo.material.fog = false;
  moonOrb.add(moonHalo);
  skyCelestialGroup.add(sunOrb, moonOrb);
  scene.add(skyCelestialGroup);

  // Pre-allocated scratch colors & fog so updateDayNight runs at 60 FPS with zero allocations
  const scratchBg = new THREE.Color(0x0b1120);
  const scratchDir = new THREE.Color(0xe2e8f0);
  const scratchAmb = new THREE.Color(0x94a3b8);
  const scratchHemiSky = new THREE.Color(0x64748b);
  const scratchHemiGround = new THREE.Color(0x0f172a);
  const scratchSpore = new THREE.Color(0xfef08a);
  const tmpDayCol = new THREE.Color();
  const tmpDuskCol = new THREE.Color();
  const tmpNightCol = new THREE.Color();

  scene.background = scratchBg;
  const activeFog = new THREE.FogExp2(0x0b1120, 0.0135);
  scene.fog = activeFog;

  let lightQualityScale = 0.75;
  let activeStage: MapStage = 1;
  let currentDayPhase = 0.16; // 0 = dawn, 0.25 = noon (bright day), 0.5 = dusk, 0.75 = midnight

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

    // sunSin: +1 at noon (phase 0.25), 0 at dawn/dusk (0.0 / 0.5), -1 at midnight (0.75)
    const sunAngle = currentDayPhase * Math.PI * 2;
    const sunSin = Math.sin(sunAngle);
    const sunCos = Math.cos(sunAngle);

    // Smooth day / twilight / night blend weights summing to 1.0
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

    // Directional light smoothly arcs from sun (day) to moon (night)
    const isDayArc = sunSin >= 0;
    const lightRadius = activeStage === 7 ? 78 : 48;
    const arcElev = Math.max(0.22, Math.abs(sunSin));
    const arcX = (isDayArc ? sunCos : -sunCos) * lightRadius;
    const arcY = 14 + arcElev * (activeStage === 7 ? 64 : 42);
    const arcZ = 18 + Math.sin(sunAngle * 0.5) * 14;
    dirLight.position.set(centerX + arcX, arcY, centerZ + arcZ);

    // Position visible Sun & Moon in the distant sky centered on the player/map
    const skyDist = activeStage === 7 ? 185 : 125;
    sunOrb.position.set(centerX + sunCos * skyDist, sunSin * skyDist * 0.72 + 12, centerZ - 48);
    sunOrb.visible = sunSin > -0.18;
    sunOrbMat.color.setHex(pal.sunColor);
    sunHalo.material.opacity = Math.max(0, Math.min(0.82, (sunSin + 0.18) * 1.1));

    moonOrb.position.set(centerX - sunCos * skyDist, -sunSin * skyDist * 0.72 + 12, centerZ - 48);
    moonOrb.visible = -sunSin > -0.18;
    moonOrbMat.color.setHex(pal.moonColor);
    moonHalo.material.opacity = Math.max(0, Math.min(0.68, (-sunSin + 0.18) * 1.05));

    // Intensities: bright crisp daylight, moody golden twilight, dramatic atmospheric night
    const dayBoost = 1.0 + nDay * 0.55 - nNight * 0.25;
    const ambBoost = 1.0 + nDay * 0.62 - nNight * 0.26;
    const hemiBoost = 1.0 + nDay * 0.55 - nNight * 0.22;

    const wantsShadows = q > 0.3;
    if (renderer.shadowMap.enabled !== wantsShadows) {
      renderer.shadowMap.enabled = wantsShadows;
    }
    if (dirLight.castShadow !== wantsShadows) {
      dirLight.castShadow = wantsShadows;
    }
    dirLight.color.copy(scratchDir);
    ambientLight.color.copy(scratchAmb);
    hemiLight.color.copy(scratchHemiSky);
    hemiLight.groundColor.copy(scratchHemiGround);

    dirLight.intensity = (0.7 + q * 0.7) * dayBoost;
    ambientLight.intensity = (0.45 + q * 0.3) * ambBoost;
    hemiLight.intensity = (0.45 + q * 0.35) * hemiBoost;
    renderer.toneMappingExposure = 1.02 + nDay * 0.22 + nDusk * 0.08;

    (spores.material as THREE.PointsMaterial).color.copy(scratchSpore);

    return nNight;
  };

  const setLightQuality = (qualityPct: number) => {
    lightQualityScale = Math.max(0, Math.min(100, qualityPct)) / 100;
    applyDayNightLighting(currentDayPhase);
    if (lightQualityScale <= 0.1) {
      for (let i = 0; i < pooledLights.length; i++) {
        pooledLights[i].intensity = 0;
      }
    }
  };

  const updateDayNight = (dayPhase: number, centerX = 0, centerZ = 0): number => {
    return applyDayNightLighting(dayPhase, centerX, centerZ);
  };

  // Freeze static geometry matrices across all 7 maps (keeps animated objects dynamic) for huge CPU FPS gains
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
      if (dynamicRoots.has(ch)) {
        hasDynamicDescendant = true;
      }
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
      d.panelMat.color.setHex(
        d.mapStage === 1
          ? 0x78350f
          : d.mapStage === 4
            ? 0x3f1d28
            : d.mapStage === 5
              ? 0x1e3a5f
              : d.mapStage === 6
                ? 0x3b1764
                : d.mapStage === 7
                  ? 0x6b3a1e
                  : 0x334155
      );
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
