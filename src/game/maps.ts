import * as THREE from 'three';
import {
  BLOOM_TEXTURES,
  createBloomHalo,
  createCitadelCorridorTexture,
  createCitadelFloorTexture,
  createCorrugatedMetalTexture,
  createCrateTexture,
  createGrassTexture,
  createHazardTexture,
  createHouseWallTexture,
  createIndustrialRoadTexture,
  createInteriorFloorTexture,
  createLabTileTexture,
  createReactorGroundTexture,
  createRoadTexture,
  createRoofShingleTexture,
} from './textures';

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  mapStage: 1 | 2 | 3;
  isDoor?: boolean;
  doorRef?: InteractiveDoor;
}

export interface InteractiveDoor {
  id: string;
  name: string;
  mapStage: 1 | 2 | 3;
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
  mapStage: 1 | 2 | 3;
  name: string;
}

export interface HouseZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  mapStage: 1 | 2 | 3;
  name: string;
}

export interface FlickerLight {
  light: THREE.PointLight;
  halo?: THREE.Sprite;
  baseIntensity: number;
  phase: number;
  isFire?: boolean;
  isFaulty?: boolean;
  isBeacon?: boolean;
  mapStage: 1 | 2 | 3;
}

export interface WorldMaps {
  mapGroups: Record<1 | 2 | 3, THREE.Group>;
  obstacles: ObstacleBox[];
  stageObstacles: Record<1 | 2 | 3, ObstacleBox[]>;
  doors: InteractiveDoor[];
  houseSpots: HouseSpawnSpot[];
  houseZones: HouseZone[];
  flickeringLights: FlickerLight[];
  animatedProps: {
    reactorRings: THREE.Mesh[];
    reactorRingGroup: THREE.Group;
    dnaGroup: THREE.Group;
    spores: THREE.Points;
    mysteryBox: THREE.Group;
    mysteryBeam: THREE.Mesh;
    mysteryPos: Record<1 | 2 | 3, THREE.Vector3>;
  };
  ambientLight: THREE.AmbientLight;
  hemiLight: THREE.HemisphereLight;
  dirLight: THREE.DirectionalLight;
  activateMap: (stage: 1 | 2 | 3) => void;
  setLightQuality: (qualityPct: number) => void;
  resetDoors: () => void;
  flowField: FlowFieldNav;
}

export class FlowFieldNav {
  private readonly cellSize = 1.0;
  private readonly halfSpan = 56;
  private readonly gridW = 112;
  private blocked = new Uint8Array(112 * 112);
  private dist = new Int16Array(112 * 112);
  private dirX = new Float32Array(112 * 112);
  private dirZ = new Float32Array(112 * 112);
  private queue = new Int32Array(112 * 112);
  private lastCell = -1;

  private toGrid(v: number): number {
    return Math.max(0, Math.min(this.gridW - 1, Math.floor((v + this.halfSpan) / this.cellSize)));
  }

  public bake(obstacles: ObstacleBox[], doors: InteractiveDoor[], mapStage: 1 | 2 | 3): void {
    this.blocked.fill(0);
    const pad = 0.36;
    for (let z = 0; z < this.gridW; z++) {
      for (let x = 0; x < this.gridW; x++) {
        const wx = -this.halfSpan + (x + 0.5) * this.cellSize;
        const wz = -this.halfSpan + (z + 0.5) * this.cellSize;
        for (const ob of obstacles) {
          if (ob.mapStage !== mapStage || ob.isDoor || ob.minY > 1.8) continue;
          if (wx >= ob.minX - pad && wx <= ob.maxX + pad && wz >= ob.minZ - pad && wz <= ob.maxZ + pad) {
            this.blocked[z * this.gridW + x] = 1;
            break;
          }
        }
      }
    }

    // Explicitly carve walkable corridors through every doorway so houses connect cleanly in & out
    for (const d of doors) {
      if (d.mapStage !== mapStage) continue;
      const halfOpen = Math.max(0.9, d.doorW * 0.5 - 0.35);
      const halfDepth = 1.45;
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
    let gx = this.toGrid(px);
    let gz = this.toGrid(pz);

    // If player hugs a wall/crate edge, snap BFS seed to nearest walkable neighbor
    if (this.blocked[gz * this.gridW + gx]) {
      let found = false;
      for (let r = 1; r <= 3 && !found; r++) {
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
    let dx = this.dirX[idx];
    let dz = this.dirZ[idx];
    if (dx === 0 && dz === 0) {
      // Fallback: check immediate walkable neighbor if zombie is slightly pushed into a wall edge cell
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oz === 0) continue;
          const nx = gx + ox;
          const nz = gz + oz;
          if (nx < 0 || nz < 0 || nx >= this.gridW || nz >= this.gridW) continue;
          const ni = nz * this.gridW + nx;
          if (this.dirX[ni] !== 0 || this.dirZ[ni] !== 0) {
            dx = this.dirX[ni];
            dz = this.dirZ[ni];
            break;
          }
        }
        if (dx !== 0 || dz !== 0) break;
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

  const mapGroups: Record<1 | 2 | 3, THREE.Group> = {
    1: new THREE.Group(),
    2: new THREE.Group(),
    3: new THREE.Group(),
  };
  scene.add(mapGroups[1], mapGroups[2], mapGroups[3]);

  // Shared materials
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.72 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.78 });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x5c2b1a, roughness: 0.85, metalness: 0.35 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, metalness: 0.1 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, metalness: 0.1 });
  const woodTrimMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });
  const crateMat = new THREE.MeshStandardMaterial({ map: createCrateTexture(), roughness: 0.82 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: createHazardTexture(), roughness: 0.55, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.12,
    metalness: 0.4,
    transparent: true,
    opacity: 0.36,
  });

  const addBlock = (
    stage: 1 | 2 | 3,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true,
    castShadow = h > 0.9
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
    stage: 1 | 2 | 3,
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
    stage: 1 | 2 | 3,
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
    stage: 1 | 2 | 3,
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

    // Grass terrain & intersecting asphalt roads
    const grassFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(122, 122),
      new THREE.MeshStandardMaterial({ map: createGrassTexture(), roughness: 0.96 })
    );
    grassFloor.rotation.x = -Math.PI / 2;
    grassFloor.receiveShadow = true;
    g1.add(grassFloor);

    const roadMatNS = new THREE.MeshStandardMaterial({ map: createRoadTexture(), roughness: 0.85 });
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

      // Eaves trim + pitched shingle roof + brick chimney
      addBlock(1, cx, h + 0.08, cz, w + 0.9, 0.22, d + 0.9, darkMetalMat, false, true);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.1, 4), roofShingle);
      roof.position.set(cx, h + 1.65, cz);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      roof.receiveShadow = true;
      g1.add(roof);

      addBlock(1, cx + w * 0.24, h + 2.1, cz - d * 0.18, 1.15, 2.4, 1.15, brickRed, false, true);
      addBlock(1, cx + w * 0.24, h + 3.38, cz - d * 0.18, 1.38, 0.22, 1.38, stoneMat, false, false);

      // Interior ceiling lamp fixture + bright warm house lighting
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), darkMetalMat);
      rod.position.set(cx, h - 0.21, cz);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.24, 10, 1, true), darkMetalMat);
      shade.position.set(cx, h - 0.44, cz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
      bulb.position.set(cx, h - 0.52, cz);
      const bulbHalo = createBloomHalo(BLOOM_TEXTURES.amber, 3.4, 0.72);
      bulbHalo.position.set(cx, h - 0.55, cz);
      const intLight = new THREE.PointLight(0xfde68a, 32, 26, 1.25);
      intLight.position.set(cx, h - 0.85, cz);
      g1.add(rod, shade, bulb, bulbHalo, intLight);
      flickeringLights.push({ light: intLight, halo: bulbHalo, baseIntensity: 32, phase: cx * 0.7 + cz, mapStage: 1 });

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
      const fireLight = new THREE.PointLight(0xf97316, 24, 22, 1.35);
      fireLight.position.set(bx, 1.7, bz);
      g1.add(barrel, coals, flameHalo, fireLight);
      flickeringLights.push({ light: fireLight, halo: flameHalo, baseIntensity: 24, phase: i * 1.9, isFire: true, mapStage: 1 });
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
        const pl = new THREE.PointLight(0xfef08a, 34, 28, 1.3);
        pl.position.set(lx + armDx * 1.6, 6.4, lz + armDz * 1.6);
        g1.add(pl);
        flickeringLights.push({ light: pl, halo, baseIntensity: 34, phase: i * 2.3, isFaulty: i === 2, mapStage: 1 });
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
    const towerLight = new THREE.PointLight(0xef4444, 20, 26, 1.35);
    towerLight.position.copy(towerBeacon.position);
    g1.add(mast, dish, towerBeacon, towerHalo, towerLight);
    flickeringLights.push({ light: towerLight, halo: towerHalo, baseIntensity: 20, phase: 0, isBeacon: true, mapStage: 1 });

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

    const reactorFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(122, 122),
      new THREE.MeshStandardMaterial({ map: createReactorGroundTexture(), roughness: 0.78 })
    );
    reactorFloor.rotation.x = -Math.PI / 2;
    reactorFloor.receiveShadow = true;
    g2.add(reactorFloor);

    // Hazard-curbed industrial steel walkways
    const indRoadMat = new THREE.MeshStandardMaterial({ map: createIndustrialRoadTexture(), roughness: 0.62, metalness: 0.35 });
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
    const coreLight = new THREE.PointLight(0x84cc16, 55, 42, 1.2);
    coreLight.position.set(0, 6.5, 0);
    g2.add(coreBase, coreHazard, corePillar, coreCap, coreHalo, coreLight);
    flickeringLights.push({ light: coreLight, halo: coreHalo, baseIntensity: 55, phase: 0.5, mapStage: 2 });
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
      const intLight = new THREE.PointLight(0xd9f99d, 30, 26, 1.25);
      intLight.position.set(cx, h - 0.8, cz);
      g2.add(housing, tube, lh, intLight);
      flickeringLights.push({ light: intLight, halo: lh, baseIntensity: 30, phase: cx * 0.5 + cz, mapStage: 2 });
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
        const pl = new THREE.PointLight(0x84cc16, 20, 20, 1.35);
        pl.position.set(vx, 2.6, vz);
        g2.add(pl);
        flickeringLights.push({ light: pl, halo: vatHalo, baseIntensity: 20, phase: i * 1.4, mapStage: 2 });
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

    // Hazard Perimeter Wall + Corner Beacons
    const addIndWall = (x: number, z: number, w: number, d: number) => {
      addBlock(2, x, 2.2, z, w, 4.4, d, concreteMat, true, false);
      addBlock(2, x, 0.75, z, w + 0.08, 0.55, d + 0.08, hazardMat, false, false);
    };
    addIndWall(0, -54, 108, 1.1);
    addIndWall(0, 54, 108, 1.1);
    addIndWall(-54, 0, 1.1, 108);
    addIndWall(54, 0, 1.1, 108);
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

    // Illuminated Cyan Cleanroom Corridors
    const corrMat = new THREE.MeshStandardMaterial({ map: createCitadelCorridorTexture(), roughness: 0.35, metalness: 0.3 });
    const corrNS = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 106), corrMat);
    corrNS.rotation.x = -Math.PI / 2;
    corrNS.position.y = 0.03;
    const corrEW = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 106), corrMat);
    corrEW.rotation.x = -Math.PI / 2;
    corrEW.rotation.z = Math.PI / 2;
    corrEW.position.y = 0.04;
    g3.add(corrNS, corrEW);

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

    // Outer Cleanroom Containment Walls + Vertical Neon Pillars
    const labWallTexMat = new THREE.MeshStandardMaterial({ map: createLabTileTexture(), roughness: 0.35, metalness: 0.22 });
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
    const dnaLight = new THREE.PointLight(0x38bdf8, 50, 42, 1.2);
    dnaLight.position.set(0, 6.5, 0);
    g3.add(platBase, platGlow, topEmitter, dnaHalo, dnaLight);
    flickeringLights.push({ light: dnaLight, halo: dnaHalo, baseIntensity: 50, phase: 1.2, mapStage: 3 });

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
      const labLight = new THREE.PointLight(0xe0f2fe, 32, 26, 1.25);
      labLight.position.set(cx, h - 0.8, cz);
      g3.add(ledFrame, ledPanel, labHalo, labLight);
      flickeringLights.push({ light: labLight, halo: labHalo, baseIntensity: 32, phase: cx * 0.4 + cz, mapStage: 3 });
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
      obstacles.push({ minX: px - 1.45, maxX: px + 1.45, minZ: pz - 1.45, maxZ: pz + 1.45, minY: 0, maxY: 4.5, mapStage: 3 });
    });

    // 6 Neon-Trimmed Server Rack Cover Barricades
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
      addBlock(3, bx, 2.35, bz, isX ? 4.45 : 1.25, 0.1, isX ? 1.25 : 4.45, neonCyan, false, false);
    });
  }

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

  const mysteryPos: Record<1 | 2 | 3, THREE.Vector3> = {
    1: new THREE.Vector3(0, 0, -14),
    2: new THREE.Vector3(0, 0, -15),
    3: new THREE.Vector3(0, 0, -15),
  };

  let lightQualityScale = 0.75;
  let activeStage: 1 | 2 | 3 = 1;
  const setLightQuality = (qualityPct: number) => {
    const q = Math.max(0, Math.min(100, qualityPct)) / 100;
    lightQualityScale = q;
    renderer.shadowMap.enabled = q > 0.3;
    dirLight.castShadow = q > 0.3;
    dirLight.intensity = 0.7 + q * 0.7;
    ambientLight.intensity = 0.45 + q * 0.3;
    hemiLight.intensity = 0.45 + q * 0.35;
    for (const fl of flickeringLights) {
      fl.light.visible = fl.mapStage === activeStage && q > 0.1;
      fl.light.intensity = fl.baseIntensity * (0.4 + q * 0.8);
    }
  };

  const activateMap = (stage: 1 | 2 | 3) => {
    activeStage = stage;
    mapGroups[1].visible = stage === 1;
    mapGroups[2].visible = stage === 2;
    mapGroups[3].visible = stage === 3;
    mysteryBox.position.copy(mysteryPos[stage]);

    for (const fl of flickeringLights) {
      fl.light.visible = fl.mapStage === stage && lightQualityScale > 0.1;
    }

    if (stage === 1) {
      scene.background = new THREE.Color(0x0b1120);
      scene.fog = new THREE.FogExp2(0x0b1120, 0.0135);
      dirLight.color.setHex(0xe2e8f0);
      (spores.material as THREE.PointsMaterial).color.setHex(0xfef08a);
    } else if (stage === 2) {
      scene.background = new THREE.Color(0x0d1b12);
      scene.fog = new THREE.FogExp2(0x0d1b12, 0.0145);
      dirLight.color.setHex(0xd9f99d);
      (spores.material as THREE.PointsMaterial).color.setHex(0x84cc16);
    } else {
      scene.background = new THREE.Color(0x0b162c);
      scene.fog = new THREE.FogExp2(0x0b162c, 0.0118);
      dirLight.color.setHex(0xe0f2fe);
      (spores.material as THREE.PointsMaterial).color.setHex(0x38bdf8);
    }
    flowField.bake(obstacles, doors, stage);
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
      d.panelMat.color.setHex(d.mapStage === 1 ? 0x78350f : 0x334155);
    }
  };

  activateMap(1);

  const stageObstacles: Record<1 | 2 | 3, ObstacleBox[]> = {
    1: obstacles.filter((o) => o.mapStage === 1),
    2: obstacles.filter((o) => o.mapStage === 2),
    3: obstacles.filter((o) => o.mapStage === 3),
  };

  return {
    mapGroups,
    obstacles,
    stageObstacles,
    doors,
    houseSpots,
    houseZones,
    flickeringLights,
    animatedProps: { reactorRings, reactorRingGroup, dnaGroup, spores, mysteryBox, mysteryBeam, mysteryPos },
    ambientLight,
    hemiLight,
    dirLight,
    activateMap,
    setLightQuality,
    resetDoors,
    flowField,
  };
}
