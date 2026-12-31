import { getMapHalfExtent, type MapStage, type WeaponId, type ZombieTypeKey } from './config';

export interface SpecterVisualSpec {
  codename: string;
  hullHex: number;
  armorHex: number;
  wireHex: number;
  visorPrimaryHex: string;
  visorAccentHex: string;
  visorBgHex: string;
  coreHex: number;
  haloKey: 'red' | 'green' | 'cyan' | 'amber' | 'purple';
  /** 12 rows of 12 chars: '#' = primary visor ink, '+' = accent crimson/glow, '.' = obsidian dark */
  pixelMask: readonly string[];
}

export const SPECTER_VISUAL_SPECS: Record<ZombieTypeKey, SpecterVisualSpec> = {
  shambler: {
    codename: 'CORRIDOR SHAMBLER',
    hullHex: 0x9fa399,
    armorHex: 0x262b2c,
    wireHex: 0x7b2020,
    visorPrimaryHex: '#e4e1d6',
    visorAccentHex: '#9e2222',
    visorBgHex: '#0b0e11',
    coreHex: 0xd9d4bc,
    haloKey: 'amber',
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+.#..#..#+.',
      '.+..##..#.+.',
      '.+.#..#...+.',
      '.+........+.',
      '.+..####..+.',
      '.+.#.##.#.+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
  sprinter: {
    codename: 'HOLLOW RUNNER',
    hullHex: 0x918d82,
    armorHex: 0x3a2422,
    wireHex: 0x8c3a2b,
    visorPrimaryHex: '#e6d6a8',
    visorAccentHex: '#9e2222',
    visorBgHex: '#0c0c0d',
    coreHex: 0xe6d6a8,
    haloKey: 'amber',
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+.#..#...+.',
      '.+..#..#..+.',
      '.+...#..#.+.',
      '.+..#..#..+.',
      '.+.#..#...+.',
      '.+........+.',
      '.+.######.+.',
      '.++++++++++.',
      '............',
    ],
  },
  spitter: {
    codename: 'BILE WRETCH',
    hullHex: 0x7c8a6e,
    armorHex: 0x1d261e,
    wireHex: 0x64784a,
    visorPrimaryHex: '#b8c98a',
    visorAccentHex: '#596e3c',
    visorBgHex: '#090d0a',
    coreHex: 0xaab86c,
    haloKey: 'green',
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+.##..##.+.',
      '.+.##..##.+.',
      '.+........+.',
      '.+.#.##.#.+.',
      '.+..####..+.',
      '.+.#.##.#.+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
  healer: {
    codename: 'WARD NURSE',
    hullHex: 0xb6b8ae,
    armorHex: 0x747a77,
    wireHex: 0x627c6e,
    visorPrimaryHex: '#d5e0d7',
    visorAccentHex: '#9e2222',
    visorBgHex: '#0a0f0d',
    coreHex: 0xc2d6c4,
    haloKey: 'green',
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+..#..#..+.',
      '.+.######.+.',
      '.+..#..#..+.',
      '.+........+.',
      '.+...##...+.',
      '.+..####..+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
  leaper: {
    codename: 'SHADOW STALKER',
    hullHex: 0x181c20,
    armorHex: 0x0a0d10,
    wireHex: 0x4b565e,
    visorPrimaryHex: '#e4e0d0',
    visorAccentHex: '#8d999c',
    visorBgHex: '#050709',
    coreHex: 0xe4e0d0,
    haloKey: 'amber',
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+...##...+.',
      '.+..#++#..+.',
      '.+.#+##+#.+.',
      '.+.##++##.+.',
      '.+.#+##+#.+.',
      '.+..#++#..+.',
      '.+...##...+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
  tank: {
    codename: 'BUTCHER HUSK',
    hullHex: 0x7e7571,
    armorHex: 0x2e1a1a,
    wireHex: 0x8a2c2c,
    visorPrimaryHex: '#dfd9c3',
    visorAccentHex: '#8a2c2c',
    visorBgHex: '#0b0808',
    coreHex: 0xc46b5e,
    haloKey: 'red',
    pixelMask: [
      '............',
      '.++++++++++.',
      '.++++++++++.',
      '.+........+.',
      '.+########+.',
      '.+#++++++#+.',
      '.+########+.',
      '.+........+.',
      '.+.##..##.+.',
      '.++++++++++.',
      '.++++++++++.',
      '............',
    ],
  },
  boss_overlord: {
    codename: 'HALLWAY WARDEN',
    hullHex: 0x87837a,
    armorHex: 0x15181b,
    wireHex: 0x9e2222,
    visorPrimaryHex: '#e4e1d6',
    visorAccentHex: '#9e2222',
    visorBgHex: '#08090b',
    coreHex: 0xd94848,
    haloKey: 'red',
    pixelMask: [
      '.#..####..#.',
      '.##+####+##.',
      '.++++++++++.',
      '.+###++###+.',
      '.+#.#++#.#+.',
      '.+###++###+.',
      '.+...++...+.',
      '.+.#.##.#.+.',
      '.+.##++##.+.',
      '.+.#.##.#.+.',
      '.++++++++++.',
      '............',
    ],
  },
  boss_necromancer: {
    codename: 'PLAGUE SURGEON',
    hullHex: 0x9ca496,
    armorHex: 0x1e2624,
    wireHex: 0x4c7c66,
    visorPrimaryHex: '#d3dfd1',
    visorAccentHex: '#9e2222',
    visorBgHex: '#070b0a',
    coreHex: 0xb5cca3,
    haloKey: 'green',
    pixelMask: [
      '....####....',
      '.++++++++++.',
      '.+...##...+.',
      '.+.##..##.+.',
      '.+.##..##.+.',
      '.+...++...+.',
      '.+..#++#..+.',
      '.+.#.##.#.+.',
      '.+.#....#.+.',
      '.+..####..+.',
      '.++++++++++.',
      '............',
    ],
  },
  boss_executioner: {
    codename: 'IRON EXECUTIONER',
    hullHex: 0x6b6f72,
    armorHex: 0x14171a,
    wireHex: 0x7c858b,
    visorPrimaryHex: '#dfd9c3',
    visorAccentHex: '#9e2222',
    visorBgHex: '#06080a',
    coreHex: 0xdfd9c3,
    haloKey: 'amber',
    pixelMask: [
      '.++++++++++.',
      '.+##+##+##+.',
      '.+........+.',
      '.+########+.',
      '.+###++###+.',
      '.+########+.',
      '.+........+.',
      '.+.######.+.',
      '.+.#+##+#.+.',
      '.+..####..+.',
      '.++++++++++.',
      '............',
    ],
  },
};

export type RampSlopeDir = 'N' | 'S' | 'E' | 'W';

export interface WalkableSurfaceSpec {
  id: string;
  kind: 'deck' | 'ramp';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Deck top height (for kind === 'deck') or ramp bottom height (for kind === 'ramp') */
  yLow: number;
  /** Same as yLow for flat decks; upper elevation for ramps */
  yHigh: number;
  /** Direction walking UP the ramp: 'N' (-Z), 'S' (+Z), 'E' (+X), 'W' (-X) */
  slopeDir?: RampSlopeDir;
  /** Optional label for minimap / debugging */
  label?: string;
}

export function sampleWalkableSurfaceY(s: WalkableSurfaceSpec, x: number, z: number): number | null {
  if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) return null;
  if (s.kind === 'deck' || !s.slopeDir) return s.yHigh;
  let t = 0;
  if (s.slopeDir === 'N') {
    t = (s.maxZ - z) / Math.max(0.01, s.maxZ - s.minZ);
  } else if (s.slopeDir === 'S') {
    t = (z - s.minZ) / Math.max(0.01, s.maxZ - s.minZ);
  } else if (s.slopeDir === 'E') {
    t = (x - s.minX) / Math.max(0.01, s.maxX - s.minX);
  } else {
    t = (s.maxX - x) / Math.max(0.01, s.maxX - s.minX);
  }
  const clamped = Math.max(0, Math.min(1, t));
  return s.yLow + (s.yHigh - s.yLow) * clamped;
}

/**
 * Resolves the highest walkable surface beneath `currentY + stepUp` at world (x, z).
 * Allows actors to walk underneath overhead skybridges/decks at y=0 while smoothly
 * climbing sloped ramps and standing on rooftops/catwalks.
 */
export function getWalkableGroundHeight(
  surfaces: readonly WalkableSurfaceSpec[],
  x: number,
  z: number,
  currentY: number,
  stepUp = 0.95
): number {
  let best = 0;
  const maxReachY = currentY + stepUp;
  for (let i = 0; i < surfaces.length; i++) {
    const sy = sampleWalkableSurfaceY(surfaces[i], x, z);
    if (sy !== null && sy <= maxReachY && sy > best) {
      best = sy;
    }
  }
  return best;
}

export interface RampWaypoint {
  x: number;
  z: number;
  climbing: boolean;
  rampId: string;
}

export interface RampFlowGoal {
  rampId: string;
  entryX: number;
  entryZ: number;
  exitX: number;
  exitZ: number;
  yLow: number;
  yHigh: number;
  /** Heuristic rooftop distance from ramp exit to target, used to weight multi-goal FlowField BFS */
  cost: number;
}

export interface AABB3D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Exact 3D line-segment vs Axis-Aligned Bounding Box intersection (slab method).
 * Properly handles purely vertical rays (e.g., downstairs -> upstairs through a roof slab),
 * thin walls, and swept projectile collision with optional radius padding.
 */
export function segmentIntersectsAABB3D(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  box: AABB3D,
  pad = 0
): boolean {
  const minX = box.minX - pad;
  const maxX = box.maxX + pad;
  const minY = box.minY - pad;
  const maxY = box.maxY + pad;
  const minZ = box.minZ - pad;
  const maxZ = box.maxZ + pad;

  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;

  let tmin = 0;
  let tmax = 1;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ax < minX || ax > maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ax) * inv;
    let t2 = (maxX - ax) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (ay < minY || ay > maxY) return false;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - ay) * inv;
    let t2 = (maxY - ay) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (az < minZ || az > maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - az) * inv;
    let t2 = (maxZ - az) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return tmax >= Math.max(0, tmin) && tmin <= 1;
}

function getRampSurfaceHeightAt(ramp: WalkableSurfaceSpec, x: number, z: number): number {
  const spanX = Math.max(0.01, ramp.maxX - ramp.minX);
  const spanZ = Math.max(0.01, ramp.maxZ - ramp.minZ);
  let t = 0;
  if (ramp.slopeDir === 'E') t = (x - ramp.minX) / spanX;
  else if (ramp.slopeDir === 'W') t = (ramp.maxX - x) / spanX;
  else if (ramp.slopeDir === 'S') t = (z - ramp.minZ) / spanZ;
  else t = (ramp.maxZ - z) / spanZ;
  t = Math.max(0, Math.min(1, t));
  return ramp.yLow + (ramp.yHigh - ramp.yLow) * t;
}

function getRampEndpoints(ramp: WalkableSurfaceSpec): {
  entryX: number;
  entryZ: number;
  exitX: number;
  exitZ: number;
} {
  const cx = (ramp.minX + ramp.maxX) * 0.5;
  const cz = (ramp.minZ + ramp.maxZ) * 0.5;
  // Stage entry 1.35m directly IN FRONT of the open low mouth so ground actors align in front of the ramp before climbing (never cutting through the middle!)
  const entryLead = 1.35;
  // Pull upper exit 1.85m onto the upper deck so actors fully clear the crest & parapet opening
  const exitLead = 1.85;
  if (ramp.slopeDir === 'N') {
    return { entryX: cx, entryZ: ramp.maxZ + entryLead, exitX: cx, exitZ: ramp.minZ - exitLead };
  }
  if (ramp.slopeDir === 'S') {
    return { entryX: cx, entryZ: ramp.minZ - entryLead, exitX: cx, exitZ: ramp.maxZ + exitLead };
  }
  if (ramp.slopeDir === 'E') {
    return { entryX: ramp.minX - entryLead, entryZ: cz, exitX: ramp.maxX + exitLead, exitZ: cz };
  }
  return { entryX: ramp.maxX + entryLead, entryZ: cz, exitX: ramp.minX - exitLead, exitZ: cz };
}

function isActorInRampClimbZone(ramp: WalkableSurfaceSpec, x: number, z: number, fromY: number): boolean {
  const cx = (ramp.minX + ramp.maxX) * 0.5;
  const cz = (ramp.minZ + ramp.maxZ) * 0.5;
  const isNS = ramp.slopeDir === 'N' || ramp.slopeDir === 'S';
  const halfW = (isNS ? ramp.maxX - ramp.minX : ramp.maxZ - ramp.minZ) * 0.5;
  const run = isNS ? ramp.maxZ - ramp.minZ : ramp.maxX - ramp.minX;
  const lat = isNS ? Math.abs(x - cx) : Math.abs(z - cz);

  // Must be strictly aligned laterally with the ramp corridor (never approaching from the side!)
  if (lat > Math.max(0.55, halfW - 0.25)) return false;

  // Distance along the ramp from its low mouth (0 = low mouth, run = high crest, negative = in front of low mouth)
  let alongFromLow = 0;
  if (ramp.slopeDir === 'N') alongFromLow = ramp.maxZ - z;
  else if (ramp.slopeDir === 'S') alongFromLow = z - ramp.minZ;
  else if (ramp.slopeDir === 'E') alongFromLow = x - ramp.minX;
  else alongFromLow = ramp.maxX - x;

  // 1) Front staging apron (from 1.65m in front of the ramp mouth up to 1.25m onto the low foot)
  if (alongFromLow >= -1.65 && alongFromLow <= 1.25 && Math.abs(fromY - ramp.yLow) <= 1.15) {
    return true;
  }

  // 2) Already climbing ON TOP of the ramp deck (must match ramp surface height — NEVER trigger underneath the middle of a ramp!)
  if (alongFromLow >= 0 && alongFromLow <= run + 0.5) {
    const surfY = getRampSurfaceHeightAt(ramp, x, z);
    if (Math.abs(fromY - surfY) <= 1.15) return true;
  }

  return false;
}

function surfacesConnect3D(a: WalkableSurfaceSpec, b: WalkableSurfaceSpec): boolean {
  const pad = 0.65;
  const overlapX = a.minX - pad <= b.maxX && a.maxX + pad >= b.minX;
  const overlapZ = a.minZ - pad <= b.maxZ && a.maxZ + pad >= b.minZ;
  if (!overlapX || !overlapZ) return false;
  // Elevation compatibility: either their high decks match, or one's yLow touches the other's yHigh
  if (Math.abs(a.yHigh - b.yHigh) <= 1.2) return true;
  if (a.kind === 'ramp' && Math.abs(a.yLow - b.yHigh) <= 1.2) return true;
  if (b.kind === 'ramp' && Math.abs(b.yLow - a.yHigh) <= 1.2) return true;
  return false;
}

const connectedRampGoalsCache = new WeakMap<
  readonly WalkableSurfaceSpec[],
  { len: number; entries: Map<string, RampFlowGoal[]> }
>();

/**
 * Flood-fills the elevated walkable deck/ramp graph starting from the surface under
 * `(targetX, targetZ, targetY)` and returns all ramps that actually lead up to the
 * target's rooftop/catwalk network (sorted by proximity).
 */
export function getConnectedRampGoals(
  surfaces: readonly WalkableSurfaceSpec[],
  targetX: number,
  targetZ: number,
  targetY: number
): RampFlowGoal[] {
  if (targetY <= 1.15 || surfaces.length === 0) return [];

  const qx = Math.round(targetX * 2);
  const qy = Math.round(targetY * 2);
  const qz = Math.round(targetZ * 2);
  const cacheKey = `${qx},${qy},${qz}`;
  let table = connectedRampGoalsCache.get(surfaces);
  if (!table || table.len !== surfaces.length) {
    table = { len: surfaces.length, entries: new Map() };
    connectedRampGoalsCache.set(surfaces, table);
  } else {
    const cached = table.entries.get(cacheKey);
    if (cached) return cached;
  }

  // 1) Find seed surface(s) containing or closest to the elevated target
  const visited = new Uint8Array(surfaces.length);
  const queue: number[] = [];

  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i];
    if (s.yHigh < 1.15) continue;
    const pad = 0.85;
    if (
      targetX >= s.minX - pad &&
      targetX <= s.maxX + pad &&
      targetZ >= s.minZ - pad &&
      targetZ <= s.maxZ + pad &&
      Math.abs(targetY - s.yHigh) <= 2.4
    ) {
      visited[i] = 1;
      queue.push(i);
    }
  }

  // If player is hovering/jumping near a rooftop (not directly touching), seed with nearest elevated surface
  if (queue.length === 0) {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i];
      if (s.yHigh < 1.15) continue;
      const cx = Math.max(s.minX, Math.min(s.maxX, targetX));
      const cz = Math.max(s.minZ, Math.min(s.maxZ, targetZ));
      const d = Math.hypot(targetX - cx, targetZ - cz) + Math.abs(targetY - s.yHigh) * 0.45;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      visited[bestIdx] = 1;
      queue.push(bestIdx);
    }
  }

  // 2) Flood-fill connected elevated decks, skybridges, and multi-tier ramps
  let head = 0;
  while (head < queue.length) {
    const cur = surfaces[queue[head++]];
    for (let j = 0; j < surfaces.length; j++) {
      if (visited[j]) continue;
      const cand = surfaces[j];
      if (surfacesConnect3D(cur, cand)) {
        visited[j] = 1;
        queue.push(j);
      }
    }
  }

  // 3) Extract all ramps in the connected elevated network
  const goals: RampFlowGoal[] = [];
  for (let i = 0; i < surfaces.length; i++) {
    if (!visited[i]) continue;
    const s = surfaces[i];
    if (s.kind !== 'ramp' || !s.slopeDir) continue;
    const { entryX, entryZ, exitX, exitZ } = getRampEndpoints(s);
    const upperDist = Math.hypot(targetX - exitX, targetZ - exitZ);
    goals.push({
      rampId: s.id,
      entryX,
      entryZ,
      exitX,
      exitZ,
      yLow: s.yLow,
      yHigh: s.yHigh,
      cost: Math.round(upperDist),
    });
  }

  // Fallback if no ramp connects directly (e.g. disconnected hover): return all ground ramps sorted by exit distance
  if (goals.length === 0) {
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i];
      if (s.kind !== 'ramp' || !s.slopeDir) continue;
      const { entryX, entryZ, exitX, exitZ } = getRampEndpoints(s);
      const upperDist = Math.hypot(targetX - exitX, targetZ - exitZ);
      goals.push({
        rampId: s.id,
        entryX,
        entryZ,
        exitX,
        exitZ,
        yLow: s.yLow,
        yHigh: s.yHigh,
        cost: Math.round(upperDist),
      });
    }
  }

  goals.sort((a, b) => a.cost - b.cost);
  if (table.entries.size >= 24) {
    table.entries.clear();
  }
  table.entries.set(cacheKey, goals);
  return goals;
}

function isActorInRampDescendZone(ramp: WalkableSurfaceSpec, x: number, z: number, fromY: number): boolean {
  const cx = (ramp.minX + ramp.maxX) * 0.5;
  const cz = (ramp.minZ + ramp.maxZ) * 0.5;
  const isNS = ramp.slopeDir === 'N' || ramp.slopeDir === 'S';
  const halfW = (isNS ? ramp.maxX - ramp.minX : ramp.maxZ - ramp.minZ) * 0.5;
  const run = isNS ? ramp.maxZ - ramp.minZ : ramp.maxX - ramp.minX;
  const lat = isNS ? Math.abs(x - cx) : Math.abs(z - cz);
  if (lat > Math.max(0.55, halfW - 0.2)) return false;

  // Distance from high crest toward low mouth (negative = just behind high crest on the roof, run = low mouth)
  let alongFromHigh = 0;
  if (ramp.slopeDir === 'N') alongFromHigh = z - ramp.minZ;
  else if (ramp.slopeDir === 'S') alongFromHigh = ramp.maxZ - z;
  else if (ramp.slopeDir === 'E') alongFromHigh = ramp.maxX - x;
  else alongFromHigh = x - ramp.minX;

  if (alongFromHigh < -1.55 || alongFromHigh > run + 0.65) return false;
  const surfY = alongFromHigh < 0 ? ramp.yHigh : getRampSurfaceHeightAt(ramp, x, z);
  return Math.abs(fromY - surfY) <= 1.25;
}

function getRampBottomExit(ramp: WalkableSurfaceSpec): { x: number; z: number } {
  const cx = (ramp.minX + ramp.maxX) * 0.5;
  const cz = (ramp.minZ + ramp.maxZ) * 0.5;
  const outLead = 1.85;
  if (ramp.slopeDir === 'N') return { x: cx, z: ramp.maxZ + outLead };
  if (ramp.slopeDir === 'S') return { x: cx, z: ramp.minZ - outLead };
  if (ramp.slopeDir === 'E') return { x: ramp.minX - outLead, z: cz };
  return { x: ramp.maxX + outLead, z: cz };
}

function getRampTopMouth(ramp: WalkableSurfaceSpec): { x: number; z: number } {
  const cx = (ramp.minX + ramp.maxX) * 0.5;
  const cz = (ramp.minZ + ramp.maxZ) * 0.5;
  const topLead = 0.65;
  if (ramp.slopeDir === 'N') return { x: cx, z: ramp.minZ - topLead };
  if (ramp.slopeDir === 'S') return { x: cx, z: ramp.maxZ + topLead };
  if (ramp.slopeDir === 'E') return { x: ramp.maxX + topLead, z: cz };
  return { x: ramp.minX - topLead, z: cz };
}

interface SurfacePortal {
  px: number;
  pz: number;
  dirX: number;
  dirZ: number;
  isNS: boolean;
  halfW: number;
}

function computePortalBetweenSurfaces(a: WalkableSurfaceSpec, b: WalkableSurfaceSpec): SurfacePortal {
  // Special case: stepping from a deck onto a ramp's low mouth (multi-tier climb) or high mouth (descent)
  if (b.kind === 'ramp' && b.slopeDir) {
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    const isNS = b.slopeDir === 'N' || b.slopeDir === 'S';
    const halfW = (isNS ? b.maxX - b.minX : b.maxZ - b.minZ) * 0.5;
    if (Math.abs(b.yHigh - a.yHigh) <= 1.2) {
      // Entering ramp from its TOP crest to go DOWN
      if (b.slopeDir === 'N') return { px: cx, pz: b.minZ, dirX: 0, dirZ: 1, isNS: true, halfW };
      if (b.slopeDir === 'S') return { px: cx, pz: b.maxZ, dirX: 0, dirZ: -1, isNS: true, halfW };
      if (b.slopeDir === 'E') return { px: b.maxX, pz: cz, dirX: -1, dirZ: 0, isNS: false, halfW };
      return { px: b.minX, pz: cz, dirX: 1, dirZ: 0, isNS: false, halfW };
    }
    // Entering multi-tier ramp from its LOW mouth to climb UP
    if (b.slopeDir === 'N') return { px: cx, pz: b.maxZ, dirX: 0, dirZ: -1, isNS: true, halfW };
    if (b.slopeDir === 'S') return { px: cx, pz: b.minZ, dirX: 0, dirZ: 1, isNS: true, halfW };
    if (b.slopeDir === 'E') return { px: b.minX, pz: cz, dirX: 1, dirZ: 0, isNS: false, halfW };
    return { px: b.maxX, pz: cz, dirX: -1, dirZ: 0, isNS: false, halfW };
  }

  const ox0 = Math.max(a.minX, b.minX);
  const ox1 = Math.min(a.maxX, b.maxX);
  const oz0 = Math.max(a.minZ, b.minZ);
  const oz1 = Math.min(a.maxZ, b.maxZ);
  const spanX = ox1 - ox0;
  const spanZ = oz1 - oz0;

  if (spanX >= spanZ) {
    // Shared North/South threshold (e.g., Viaduct <-> Citadel Arch Skybridge <-> Observatory)
    const px = spanX > 0 ? (ox0 + ox1) * 0.5 : (Math.max(a.minX, b.minX) + Math.min(a.maxX, b.maxX)) * 0.5;
    const pz =
      spanZ >= 0
        ? (oz0 + oz1) * 0.5
        : a.maxZ < b.minZ
          ? (a.maxZ + b.minZ) * 0.5
          : (b.maxZ + a.minZ) * 0.5;
    const aMidZ = (a.minZ + a.maxZ) * 0.5;
    const bMidZ = (b.minZ + b.maxZ) * 0.5;
    return {
      px,
      pz,
      dirX: 0,
      dirZ: bMidZ >= aMidZ ? 1 : -1,
      isNS: true,
      halfW: Math.max(0.9, spanX * 0.5),
    };
  }

  // Shared East/West threshold (e.g., Command HQ <-> Skybridge <-> Watchtower)
  const px =
    spanX >= 0
      ? (ox0 + ox1) * 0.5
      : a.maxX < b.minX
        ? (a.maxX + b.minX) * 0.5
        : (b.maxX + a.minX) * 0.5;
  const pz = spanZ > 0 ? (oz0 + oz1) * 0.5 : (Math.max(a.minZ, b.minZ) + Math.min(a.maxZ, b.maxZ)) * 0.5;
  const aMidX = (a.minX + a.maxX) * 0.5;
  const bMidX = (b.minX + b.maxX) * 0.5;
  return {
    px,
    pz,
    dirX: bMidX >= aMidX ? 1 : -1,
    dirZ: 0,
    isNS: false,
    halfW: Math.max(0.9, spanZ * 0.5),
  };
}

function clampIntoSurface(s: WalkableSurfaceSpec, x: number, z: number, margin = 0.55): { x: number; z: number } {
  const mX = Math.min(margin, (s.maxX - s.minX) * 0.35);
  const mZ = Math.min(margin, (s.maxZ - s.minZ) * 0.35);
  return {
    x: Math.max(s.minX + mX, Math.min(s.maxX - mX, x)),
    z: Math.max(s.minZ + mZ, Math.min(s.maxZ - mZ, z)),
  };
}

function steerThroughSurfacePortal(
  fromSurf: WalkableSurfaceSpec,
  nextSurf: WalkableSurfaceSpec,
  fromX: number,
  fromZ: number
): { x: number; z: number } {
  const portal = computePortalBetweenSurfaces(fromSurf, nextSurf);
  const lat = portal.isNS ? Math.abs(fromX - portal.px) : Math.abs(fromZ - portal.pz);
  const along = (fromX - portal.px) * portal.dirX + (fromZ - portal.pz) * portal.dirZ;

  // Stage squarely in front of the railing gap/catwalk mouth on `fromSurf` before crossing so actors NEVER snag on parapet corners!
  if (along < -0.3 && lat > Math.max(0.55, portal.halfW - 0.65)) {
    return clampIntoSurface(fromSurf, portal.px - portal.dirX * 1.45, portal.pz - portal.dirZ * 1.45, 0.55);
  }
  return clampIntoSurface(nextSurf, portal.px + portal.dirX * 1.65, portal.pz + portal.dirZ * 1.65, 0.45);
}

/**
 * Shortest-path multi-surface router across elevated rooftops, catwalks, skybridges, and multi-tier ramps.
 * Returns the next portal waypoint from `from` toward any target surface in `goalSet`, or `null` if already on a goal surface or unreachable.
 */
function findElevatedGraphNextWaypoint(
  surfaces: readonly WalkableSurfaceSpec[],
  fromX: number,
  fromZ: number,
  fromY: number,
  goalIndices: ReadonlySet<number>,
  goalPointX: number,
  goalPointZ: number
): { wp: { x: number; z: number }; nextSurfaceId: string; reachable: boolean } | null {
  // Ignore tiny `ramp_lip_*` helper slabs so graph hops strictly follow real roofs, catwalks, and ramps
  const isNavNode = (s: WalkableSurfaceSpec): boolean => s.yHigh >= 1.15 && !s.id.startsWith('ramp_lip_');

  const startSet: number[] = [];
  for (let i = 0; i < surfaces.length; i++) {
    const s = surfaces[i];
    if (!isNavNode(s)) continue;
    const pad = 0.45;
    if (fromX >= s.minX - pad && fromX <= s.maxX + pad && fromZ >= s.minZ - pad && fromZ <= s.maxZ + pad) {
      const surfY = s.kind === 'ramp' && s.slopeDir ? getRampSurfaceHeightAt(s, fromX, fromZ) : s.yHigh;
      if (Math.abs(fromY - surfY) <= 1.4) {
        startSet.push(i);
      }
    }
  }
  if (startSet.length === 0) {
    // Fallback to nearest elevated surface
    let bestI = -1;
    let bestD = Infinity;
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i];
      if (!isNavNode(s)) continue;
      const cx = Math.max(s.minX, Math.min(s.maxX, fromX));
      const cz = Math.max(s.minZ, Math.min(s.maxZ, fromZ));
      const d = Math.hypot(fromX - cx, fromZ - cz) + Math.abs(fromY - s.yHigh) * 0.5;
      if (d < bestD) {
        bestD = d;
        bestI = i;
      }
    }
    if (bestI >= 0) startSet.push(bestI);
  }
  if (startSet.length === 0) return null;

  // Already standing on one of the goal surfaces -> direct movement!
  for (const si of startSet) {
    if (goalIndices.has(si)) return { wp: { x: goalPointX, z: goalPointZ }, nextSurfaceId: surfaces[si].id, reachable: true };
  }

  // Dijkstra across elevated surfaces weighted by real portal-to-portal distance
  const n = surfaces.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const nodeX = new Float64Array(n);
  const nodeZ = new Float64Array(n);

  for (const si of startSet) {
    dist[si] = 0;
    nodeX[si] = fromX;
    nodeZ[si] = fromZ;
  }

  let reachedGoal = -1;
  let reachedGoalScore = Infinity;

  for (let iter = 0; iter < n; iter++) {
    let u = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      if (!done[i] && dist[i] < bestD) {
        bestD = dist[i];
        u = i;
      }
    }
    if (u === -1) break;
    done[u] = 1;

    if (goalIndices.has(u)) {
      const total = dist[u] + Math.hypot(goalPointX - nodeX[u], goalPointZ - nodeZ[u]);
      if (total < reachedGoalScore) {
        reachedGoalScore = total;
        reachedGoal = u;
      }
      continue;
    }

    const su = surfaces[u];
    for (let v = 0; v < n; v++) {
      if (done[v] || v === u) continue;
      const sv = surfaces[v];
      if (!isNavNode(sv) || !surfacesConnect3D(su, sv)) continue;
      const portal = computePortalBetweenSurfaces(su, sv);
      const stepD = Math.hypot(portal.px - nodeX[u], portal.pz - nodeZ[u]);
      const nd = dist[u] + stepD;
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
        nodeX[v] = portal.px;
        nodeZ[v] = portal.pz;
      }
    }
  }

  if (reachedGoal === -1) {
    return { wp: { x: goalPointX, z: goalPointZ }, nextSurfaceId: '', reachable: false };
  }

  // Reconstruct first hop: startNode -> firstHop
  let cur = reachedGoal;
  while (prev[cur] !== -1 && prev[prev[cur]] !== -1) {
    cur = prev[cur];
  }
  const fromIdx = prev[cur];
  if (fromIdx === -1) return null;

  const wp = steerThroughSurfacePortal(surfaces[fromIdx], surfaces[cur], fromX, fromZ);
  return { wp, nextSurfaceId: surfaces[cur].id, reachable: true };
}

/**
 * Pure 3D ramp + elevated catwalk/skybridge navigation helper for Specters and AI Squad Mate.
 * - Climbing UP (`targetY > fromY + 1.15`): stages ground actors 1.35m directly IN FRONT of a connected ramp's
 *   low mouth (never cutting through the middle/side of a ramp!) and marches straight up the ramp center.
 * - Coming DOWN (`fromY > targetY + 1.15`): routes elevated actors across any intermediate catwalks/skybridges
 *   straight to the top mouth of the optimal connected descending ramp, then straight back down to the ground.
 * - Elevated-to-Elevated (`fromY >= 1.15 && targetY >= 1.15`): routes across connecting catwalks/skybridges
 *   (e.g. Viaduct <-> Arch Skybridge <-> Observatory) so actors never get stuck on roof parapet corners,
 *   and descends a ramp automatically if the target is on a disconnected rooftop!
 */
export function computeElevationRampWaypoint(
  surfaces: readonly WalkableSurfaceSpec[],
  fromX: number,
  fromZ: number,
  fromY: number,
  targetX: number,
  targetZ: number,
  targetY: number
): RampWaypoint | null {
  const isNavNode = (s: WalkableSurfaceSpec): boolean => s.yHigh >= 1.15 && !s.id.startsWith('ramp_lip_');

  const routeDownNearestConnectedRamp = (): RampWaypoint | null => {
    const connectedFromActor = getConnectedRampGoals(surfaces, fromX, fromZ, fromY);
    const connectedIds = new Set(connectedFromActor.map((g) => g.rampId));

    // 1) Already aligned at the top mouth or partway down a connected ramp -> march straight down center to the ground exit
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i];
      if (s.kind !== 'ramp' || !s.slopeDir) continue;
      if (s.yHigh < fromY - 1.35 || s.yLow >= fromY - 0.35) continue;
      if (connectedIds.size > 0 && !connectedIds.has(s.id)) continue;
      if (isActorInRampDescendZone(s, fromX, fromZ, fromY)) {
        const bottom = getRampBottomExit(s);
        return { x: bottom.x, z: bottom.z, climbing: true, rampId: s.id };
      }
    }

    // 2) Pick the best connected descending ramp and route across any catwalks/skybridges straight to its top mouth
    let bestRampIdx = -1;
    let bestScore = Infinity;
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i];
      if (s.kind !== 'ramp' || !s.slopeDir) continue;
      if (s.yHigh < fromY - 1.35 || s.yLow >= fromY - 0.45) continue;
      if (connectedIds.size > 0 && !connectedIds.has(s.id)) continue;
      const topMouth = getRampTopMouth(s);
      const bottom = getRampBottomExit(s);
      const dToTop = Math.hypot(topMouth.x - fromX, topMouth.z - fromZ);
      const dBottomToTarget = Math.hypot(targetX - bottom.x, targetZ - bottom.z);
      const score = dToTop + 1.15 * dBottomToTarget;
      if (score < bestScore) {
        bestScore = score;
        bestRampIdx = i;
      }
    }
    if (bestRampIdx < 0) return null;

    const bestRamp = surfaces[bestRampIdx];
    const topMouth = getRampTopMouth(bestRamp);
    const graphStep = findElevatedGraphNextWaypoint(
      surfaces,
      fromX,
      fromZ,
      fromY,
      new Set([bestRampIdx]),
      topMouth.x,
      topMouth.z
    );
    if (graphStep && graphStep.reachable) {
      return { x: graphStep.wp.x, z: graphStep.wp.z, climbing: false, rampId: bestRamp.id };
    }
    return { x: topMouth.x, z: topMouth.z, climbing: false, rampId: bestRamp.id };
  };

  // === CASE A: CLIMBING UP ===
  if (targetY > fromY + 1.15) {
    const connectedGoals = getConnectedRampGoals(surfaces, targetX, targetZ, targetY);
    const connectedIds = new Set(connectedGoals.map((g) => g.rampId));

    // 1) Already aligned 1.35m in front of the low mouth or climbing ON TOP of a valid connected ramp -> march straight up center!
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i];
      if (s.kind !== 'ramp' || !s.slopeDir) continue;
      if (s.yLow > fromY + 0.9 || s.yHigh <= fromY + 0.35) continue;
      if (connectedIds.size > 0 && !connectedIds.has(s.id)) continue;
      if (isActorInRampClimbZone(s, fromX, fromZ, fromY)) {
        const { exitX, exitZ } = getRampEndpoints(s);
        return { x: exitX, z: exitZ, climbing: true, rampId: s.id };
      }
    }

    // 2) Pick the best reachable connected ramp from current elevation toward the elevated target
    let bestRampIdx = -1;
    let bestGoal: RampFlowGoal | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < connectedGoals.length; i++) {
      const g = connectedGoals[i];
      if (g.yLow > fromY + 0.9 || g.yHigh <= fromY + 0.55) continue;
      const dToEntry = Math.hypot(g.entryX - fromX, g.entryZ - fromZ);
      const elevationPenalty = g.yHigh >= targetY - 1.4 ? 0 : 8;
      const score = dToEntry + 1.25 * g.cost + elevationPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestGoal = g;
        bestRampIdx = surfaces.findIndex((s) => s.id === g.rampId);
      }
    }

    // If actor is already elevated (e.g. Tier 1 deck climbing to Tier 2), route across elevated catwalks to that ramp's mouth!
    if (bestGoal && fromY >= 1.15 && bestRampIdx >= 0) {
      const graphStep = findElevatedGraphNextWaypoint(
        surfaces,
        fromX,
        fromZ,
        fromY,
        new Set([bestRampIdx]),
        bestGoal.entryX,
        bestGoal.entryZ
      );
      if (graphStep && graphStep.reachable) {
        return { x: graphStep.wp.x, z: graphStep.wp.z, climbing: false, rampId: bestGoal.rampId };
      }
      // Target's upper tier is on a disconnected building -> descend our current building first!
      if (graphStep && !graphStep.reachable) {
        return routeDownNearestConnectedRamp();
      }
    }

    if (bestGoal) {
      return { x: bestGoal.entryX, z: bestGoal.entryZ, climbing: false, rampId: bestGoal.rampId };
    }
    return null;
  }

  // === CASE B: COMING BACK DOWN ===
  if (fromY > targetY + 1.15) {
    return routeDownNearestConnectedRamp();
  }

  // === CASE C: BOTH ELEVATED (e.g. Viaduct <-> Skybridge <-> Observatory) ===
  if (fromY >= 1.15 && targetY >= 1.15) {
    const goalIndices = new Set<number>();
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i];
      if (!isNavNode(s)) continue;
      const pad = 0.55;
      if (
        targetX >= s.minX - pad &&
        targetX <= s.maxX + pad &&
        targetZ >= s.minZ - pad &&
        targetZ <= s.maxZ + pad &&
        Math.abs(targetY - s.yHigh) <= 1.6
      ) {
        goalIndices.add(i);
      }
    }
    if (goalIndices.size === 0) return null;

    const graphStep = findElevatedGraphNextWaypoint(
      surfaces,
      fromX,
      fromZ,
      fromY,
      goalIndices,
      targetX,
      targetZ
    );
    if (!graphStep) return null;
    if (!graphStep.reachable) {
      // Target is on a separate disconnected rooftop (e.g. flew across arena) -> walk down our ramp first!
      return routeDownNearestConnectedRamp();
    }
    // Same roof (direct chase) -> return null so standard combat movement applies
    if (goalIndices.has(surfaces.findIndex((s) => s.id === graphStep.nextSurfaceId)) && graphStep.wp.x === targetX && graphStep.wp.z === targetZ) {
      return null;
    }
    return { x: graphStep.wp.x, z: graphStep.wp.z, climbing: false, rampId: graphStep.nextSurfaceId };
  }

  return null;
}

export interface PerimeterDoorSpec {
  cx: number;
  cz: number;
  isNS: boolean;
  doorW: number;
}

export interface HouseRect2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Pure door-only room entry/exit waypoint solver.
 * - Exiting (`exiting = true`): aligns inside doorway then exits cleanly outside the door.
 * - Entering (`exiting = false`): if the actor is on the back or window side of the building,
 *   routes around the nearest exterior corner toward the door side so zombies NEVER press into windows.
 */
export function computePerimeterDoorWaypoint(
  house: HouseRect2D,
  door: PerimeterDoorSpec,
  fromX: number,
  fromZ: number,
  exiting: boolean
): { x: number; z: number } {
  const hcx = (house.minX + house.maxX) * 0.5;
  const hcz = (house.minZ + house.maxZ) * 0.5;
  const outX = door.isNS ? 0 : door.cx >= hcx ? 1 : -1;
  const outZ = door.isNS ? (door.cz >= hcz ? 1 : -1) : 0;

  const inX = door.cx - outX * 1.5;
  const inZ = door.cz - outZ * 1.5;
  const extX = door.cx + outX * 2.1;
  const extZ = door.cz + outZ * 2.1;

  const latOffset = door.isNS ? Math.abs(fromX - door.cx) : Math.abs(fromZ - door.cz);
  const alongOut = (fromX - door.cx) * outX + (fromZ - door.cz) * outZ;

  if (exiting) {
    if (latOffset > door.doorW * 0.34 && alongOut < -0.45) {
      return { x: inX, z: inZ };
    }
    return { x: extX, z: extZ };
  }

  // Entering from outside: check whether actor is already on the open front side of the door
  if (alongOut >= 0.45) {
    if (latOffset > door.doorW * 0.34) {
      return { x: extX, z: extZ };
    }
    return { x: inX, z: inZ };
  }

  // Actor is on the back or side (window!) wall of the building -> route cleanly around the nearest exterior corner toward the door side!
  const pad = 1.95;
  const corners = door.isNS
    ? [
        { x: house.minX - pad, z: outZ > 0 ? house.maxZ + pad : house.minZ - pad },
        { x: house.maxX + pad, z: outZ > 0 ? house.maxZ + pad : house.minZ - pad },
      ]
    : [
        { x: outX > 0 ? house.maxX + pad : house.minX - pad, z: house.minZ - pad },
        { x: outX > 0 ? house.maxX + pad : house.minX - pad, z: house.maxZ + pad },
      ];

  // If actor is directly behind the opposite wall, first step around the nearest back corner if needed
  const directBox: AABB3D = {
    minX: house.minX - 0.35,
    maxX: house.maxX + 0.35,
    minY: -1,
    maxY: 1,
    minZ: house.minZ - 0.35,
    maxZ: house.maxZ + 0.35,
  };
  let bestCorner = corners[0];
  let bestDist = Infinity;
  for (const c of corners) {
    const blockedToCorner = segmentIntersectsAABB3D(fromX, 0, fromZ, c.x, 0, c.z, directBox, 0);
    const d = Math.hypot(c.x - fromX, c.z - fromZ) + Math.hypot(extX - c.x, extZ - c.z) + (blockedToCorner ? 14 : 0);
    if (d < bestDist) {
      bestDist = d;
      bestCorner = c;
    }
  }

  // If both front corners are blocked (actor is directly behind the opposite back wall), steer to the nearer back-side corner first
  if (segmentIntersectsAABB3D(fromX, 0, fromZ, bestCorner.x, 0, bestCorner.z, directBox, 0)) {
    const backCorners = door.isNS
      ? [
          { x: house.minX - pad, z: outZ > 0 ? house.minZ - pad : house.maxZ + pad },
          { x: house.maxX + pad, z: outZ > 0 ? house.minZ - pad : house.maxZ + pad },
        ]
      : [
          { x: outX > 0 ? house.minX - pad : house.maxX + pad, z: house.minZ - pad },
          { x: outX > 0 ? house.minX - pad : house.maxX + pad, z: house.maxZ + pad },
        ];
    let nearestBack = backCorners[0];
    let minBackD = Infinity;
    for (const bc of backCorners) {
      const d = Math.hypot(bc.x - fromX, bc.z - fromZ);
      if (d < minBackD) {
        minBackD = d;
        nearestBack = bc;
      }
    }
    return nearestBack;
  }

  return bestCorner;
}

export interface SectorBunkerSpec {
  name: string;
  cx: number;
  cz: number;
  w: number;
  d: number;
  h: number;
  doorSide: 'N' | 'S' | 'E' | 'W';
  /** Architectural building archetype for real-world variety across Maps 1-6 */
  archetype?:
    | 'tokyo_konbini'
    | 'tokyo_ramen'
    | 'tokyo_arcade'
    | 'tokyo_shrine'
    | 'tokyo_karaoke'
    | 'tokyo_capsule_hotel'
    | 'tokyo_pachinko'
    | 'tokyo_izakaya'
    | 'tokyo_pharmacy'
    | 'tokyo_electronics'
    | 'tokyo_clinic'
    | 'tokyo_game_shop'
    | 'tokyo_family_restaurant'
    | 'tokyo_manga_bookstore'
    | 'tokyo_sushi'
    | 'tokyo_sento'
    | 'fob_hq'
    | 'fob_watchtower'
    | 'fob_hangar'
    | 'fob_guardhouse'
    | 'refinery_turbine'
    | 'refinery_overpass'
    | 'refinery_silo_hub'
    | 'refinery_loading_dock'
    | 'lab_biodome'
    | 'lab_cleanroom'
    | 'lab_cryo_vault'
    | 'quarry_crusher'
    | 'quarry_drill_rig'
    | 'quarry_blast_bunker'
    | 'quarry_shack'
    | 'arctic_radome'
    | 'arctic_icebreaker'
    | 'arctic_barracks'
    | 'arctic_relay'
    | 'citadel_colonnade'
    | 'citadel_viaduct'
    | 'citadel_ziggurat'
    | 'citadel_observatory'
    | 'frontier_relay_citadel'
    | 'frontier_freight_depot'
    | 'frontier_rail_yard'
    | 'frontier_command_ridge'
    | 'frontier_outpost_hub'
    | 'frontier_overpass_tower'
    | 'frontier_watch_vault'
    | 'frontier_fuel_depot';
}

export interface SectorSimTheme {
  stage: MapStage;
  simTitle: string;
  floorBaseCss: string;
  gridMajorCss: string;
  gridMinorCss: string;
  accentCss: string;
  accentHex: number;
  secondaryHex: number;
  wallBaseCss: string;
  wallPanelCss: string;
  roofBaseCss: string;
  doorDefaultHex: number;
  haloKey: 'red' | 'green' | 'cyan' | 'amber' | 'purple';
  minimapFill: string;
  minimapGrid: string;
  bunkers: SectorBunkerSpec[];
  mysteryBox: [number, number];
  traps: Array<{ id: string; name: string; kind: 'tesla' | 'cryo' | 'flame'; x: number; z: number }>;
  jumpPads: Array<{ id: string; x: number; z: number; vx: number; vy: number; vz: number }>;
  zipLines: Array<{ id: string; label: string; sx: number; sz: number; ex: number; ez: number; y: number; speed: number }>;
  barrels: Array<[number, number]>;
}

export const SECTOR_SIM_THEMES: Record<MapStage, SectorSimTheme> = {
  // 1: Shibuya Fog — 175m x 175m Tokyo street district. Street grid: central avenue
  // x=-4, scramble-crossing avenue z=0, ring streets x/z=+/-46. Enterable shops and
  // houses sit in the blocks between streets; doors face streets/alleys for barricades.
  1: {
    stage: 1,
    simTitle: 'SHIBUYA FOG — TOKYO BASE DEFENSE',
    floorBaseCss: '#11161b',
    gridMajorCss: 'rgba(150, 162, 170, 0.09)',
    gridMinorCss: 'rgba(90, 102, 110, 0.05)',
    accentCss: '#ff5da2',
    accentHex: 0xff5da2,
    secondaryHex: 0x22d3ee,
    wallBaseCss: '#39414a',
    wallPanelCss: '#232a31',
    roofBaseCss: '#171d24',
    doorDefaultHex: 0x20262c,
    haloKey: 'red',
    minimapFill: 'rgba(10, 14, 18, 0.88)',
    minimapGrid: 'rgba(255, 93, 162, 0.13)',
    bunkers: [
      // Inner blocks (base-defense plaza core)
      { name: 'Convenience Store Base', cx: -25, cz: -26, w: 15, d: 10.5, h: 4.2, doorSide: 'S', archetype: 'tokyo_konbini' },
      { name: 'Ramen Shop', cx: 26, cz: -26, w: 10, d: 10, h: 4.2, doorSide: 'S', archetype: 'tokyo_ramen' },
      { name: 'Arcade Hall', cx: 24, cz: 22, w: 18, d: 14, h: 5.4, doorSide: 'W', archetype: 'tokyo_arcade' },
      { name: 'Shrine House', cx: -29, cz: 26, w: 10, d: 9, h: 3.8, doorSide: 'E', archetype: 'tokyo_shrine' },
      // North row (doors south onto the north ring street / alleys)
      { name: 'Karaoke Tower', cx: -68, cz: -68, w: 20, d: 16, h: 8.0, doorSide: 'S', archetype: 'tokyo_karaoke' },
      { name: 'Capsule Hotel', cx: -25, cz: -68, w: 18, d: 14, h: 7.5, doorSide: 'S', archetype: 'tokyo_capsule_hotel' },
      { name: 'Pachinko Hall', cx: 24, cz: -68, w: 18, d: 14, h: 7.0, doorSide: 'S', archetype: 'tokyo_pachinko' },
      { name: 'Izakaya House', cx: 68, cz: -68, w: 20, d: 16, h: 4.5, doorSide: 'S', archetype: 'tokyo_izakaya' },
      // West / east mid blocks (doors onto the ring streets)
      { name: 'Pharmacy', cx: -68, cz: -22, w: 16, d: 14, h: 4.2, doorSide: 'E', archetype: 'tokyo_pharmacy' },
      { name: 'Electronics Store', cx: 68, cz: -22, w: 16, d: 14, h: 6.5, doorSide: 'W', archetype: 'tokyo_electronics' },
      { name: 'Clinic', cx: -68, cz: 22, w: 16, d: 14, h: 4.2, doorSide: 'E', archetype: 'tokyo_clinic' },
      { name: 'Retro Game Shop', cx: 68, cz: 22, w: 16, d: 14, h: 4.5, doorSide: 'W', archetype: 'tokyo_game_shop' },
      // South row (doors north onto the south ring street / alleys)
      { name: 'Family Restaurant', cx: -68, cz: 68, w: 20, d: 16, h: 4.5, doorSide: 'N', archetype: 'tokyo_family_restaurant' },
      { name: 'Manga Bookstore', cx: -25, cz: 68, w: 18, d: 14, h: 4.5, doorSide: 'N', archetype: 'tokyo_manga_bookstore' },
      { name: 'Sushi-ya', cx: 24, cz: 68, w: 18, d: 14, h: 4.2, doorSide: 'N', archetype: 'tokyo_sushi' },
      { name: 'Sento Bathhouse', cx: 68, cz: 68, w: 20, d: 16, h: 6.0, doorSide: 'N', archetype: 'tokyo_sento' },
    ],
    mysteryBox: [0, -14],
    traps: [
      { id: 's1_trap_south_ave', name: 'South Avenue Coil', kind: 'tesla', x: -4, z: 36 },
      { id: 's1_trap_east_courtyard', name: 'Arcade Street Burner', kind: 'flame', x: 26, z: -4 },
      { id: 's1_trap_west_lane', name: 'West Crossing Pylon', kind: 'tesla', x: -28, z: 4 },
      { id: 's1_trap_north_gate', name: 'North Gate Coil', kind: 'tesla', x: -4, z: -62 },
      { id: 's1_trap_se_crossing', name: 'South-East Crossing Burner', kind: 'flame', x: 46, z: 46 },
    ],
    jumpPads: [
      { id: 's1_pad_nw', x: -12, z: -38, vx: 11, vy: 11.8, vz: 6 },
      { id: 's1_pad_se', x: 10, z: 36, vx: 8, vy: 12.2, vz: -9 },
      { id: 's1_pad_north', x: -46, z: -58, vx: 10, vy: 12.4, vz: 8 },
      { id: 's1_pad_south', x: 46, z: 58, vx: -10, vy: 12.4, vz: -8 },
    ],
    zipLines: [
      { id: 's1_zip_n', label: 'Konbini-to-Ramen Overpass Line', sx: -22, sz: -35, ex: 36, ez: 10, y: 8.2, speed: 25 },
      { id: 's1_zip_s', label: 'Shrine-to-Arcade Span', sx: -36, sz: 24, ex: 36, ez: -35, y: 8.6, speed: 25 },
      { id: 's1_zip_west', label: 'West Street Zip', sx: -46, sz: -72, ex: -46, ez: 72, y: 9.2, speed: 30 },
      { id: 's1_zip_east', label: 'East Street Zip', sx: 46, sz: 72, ex: 46, ez: -72, y: 9.2, speed: 30 },
    ],
    barrels: [
      [-12, -10], [12, -10], [-14, 14], [12, 18], [-2, 26], [-38, -6], [38, -2], [2, -34],
      [-46, -34], [46, 34], [-58, 46], [58, -46], [-4, -72], [-4, 72], [-72, 0], [72, 0],
    ],
  },
  // 2: Industrial Cooling Refinery — Twin Cylindrical Silos, Pipe Catwalk, Sawtooth Turbine Hall & Loading Dock
  2: {
    stage: 2,
    simTitle: 'BLACKOUT CONTAINMENT WING',
    floorBaseCss: '#0a0c0e',
    gridMajorCss: 'rgba(128, 134, 140, 0.1)',
    gridMinorCss: 'rgba(70, 74, 80, 0.06)',
    accentCss: '#8f989e',
    accentHex: 0x8f989e,
    secondaryHex: 0x99161b,
    wallBaseCss: '#1f2326',
    wallPanelCss: '#14171a',
    roofBaseCss: '#0c0e10',
    doorDefaultHex: 0x181a1d,
    haloKey: 'red',
    minimapFill: 'rgba(10, 12, 14, 0.88)',
    minimapGrid: 'rgba(155, 28, 34, 0.15)',
    bunkers: [
      { name: 'Sawtooth Turbine Hall', cx: 30, cz: 2, w: 14, d: 28, h: 4.4, doorSide: 'W', archetype: 'refinery_turbine' },
      { name: 'Control Overpass', cx: -5, cz: -34, w: 15, d: 9.5, h: 4.0, doorSide: 'S', archetype: 'refinery_overpass' },
      { name: 'Silo Pump Station', cx: -32, cz: -6, w: 11, d: 11, h: 4.0, doorSide: 'E', archetype: 'refinery_silo_hub' },
      { name: 'Freight Loading Dock', cx: -16, cz: 34, w: 16, d: 10, h: 3.8, doorSide: 'N', archetype: 'refinery_loading_dock' },
    ],
    mysteryBox: [12, -16],
    traps: [
      { id: 's2_trap_north_spill', name: 'North Spillway Cryo', kind: 'cryo', x: 14, z: -32 },
      { id: 's2_trap_east_cool', name: 'Turbine Forecourt Arc', kind: 'tesla', x: 12, z: 22 },
      { id: 's2_trap_west_yard', name: 'Silo Manifold Burner', kind: 'flame', x: -16, z: -12 },
    ],
    jumpPads: [
      { id: 's2_pad_ne', x: 14, z: -6, vx: 11, vy: 12.2, vz: 2 },
      { id: 's2_pad_sw', x: -20, z: 16, vx: -8, vy: 12.0, vz: -10 },
    ],
    zipLines: [
      { id: 's2_zip_w', label: 'West Silo Pipe Zip', sx: -41, sz: -30, ex: -41, ez: 28, y: 8.2, speed: 24 },
      { id: 's2_zip_e', label: 'Refinery Gantry Span', sx: 41, sz: 28, ex: 10, ez: -38, y: 8.6, speed: 25 },
    ],
    barrels: [
      [-12, 2], [14, 4], [2, 26], [-18, -20], [16, 14], [-34, 24], [16, -24], [4, -22],
    ],
  },
  // 3: Terraced Bio-Research Campus — Stepped Glass Bio-Dome, Cantilevered Cleanroom, Helipad & Cryo Vault
  3: {
    stage: 3,
    simTitle: 'ST. JUDE QUARANTINE MORGUE',
    floorBaseCss: '#090e10',
    gridMajorCss: 'rgba(112, 136, 134, 0.1)',
    gridMinorCss: 'rgba(66, 84, 84, 0.06)',
    accentCss: '#889e9a',
    accentHex: 0x889e9a,
    secondaryHex: 0x8f1418,
    wallBaseCss: '#1d2527',
    wallPanelCss: '#13191b',
    roofBaseCss: '#0b1012',
    doorDefaultHex: 0x151c1e,
    haloKey: 'red',
    minimapFill: 'rgba(9, 13, 15, 0.88)',
    minimapGrid: 'rgba(142, 32, 36, 0.14)',
    bunkers: [
      { name: 'Glass Bio-Dome', cx: 0, cz: -33, w: 20, d: 11.5, h: 4.2, doorSide: 'S', archetype: 'lab_biodome' },
      { name: 'Cantilever Cleanroom', cx: 31, cz: 8, w: 13, d: 24, h: 4.2, doorSide: 'W', archetype: 'lab_cleanroom' },
      { name: 'Cryo-Specimen Vault', cx: -28, cz: 22, w: 15, d: 13, h: 3.8, doorSide: 'E', archetype: 'lab_cryo_vault' },
    ],
    mysteryBox: [-14, -15],
    traps: [
      { id: 's3_trap_east_prom', name: 'Cleanroom Arcade Coil', kind: 'tesla', x: 14, z: 18 },
      { id: 's3_trap_west_atrium', name: 'West Atrium Stasis', kind: 'cryo', x: -28, z: -8 },
      { id: 's3_trap_ne_plaza', name: 'Helipad Approach Burner', kind: 'flame', x: 16, z: -18 },
    ],
    jumpPads: [
      { id: 's3_pad_n', x: -24, z: -22, vx: 12, vy: 12.2, vz: -6 },
      { id: 's3_pad_s', x: 4, z: 34, vx: 11, vy: 12.4, vz: -10 },
    ],
    zipLines: [
      { id: 's3_zip_diag1', label: 'Bio-Dome-to-Vault Zip', sx: -16, sz: -38, ex: -36, ez: 12, y: 8.2, speed: 25 },
      { id: 's3_zip_diag2', label: 'Helipad-to-Plaza Express', sx: 36, sz: -20, ex: -12, ez: 38, y: 8.6, speed: 25 },
    ],
    barrels: [
      [-11, -9], [11, -9], [-11, 16], [13, 10], [-36, 4], [16, 32], [0, 26], [34, -26],
    ],
  },
  // 4: Geothermal Quarry & Mining Stronghold — Magma Fissure Trench, Basalt Terraces, Drill Derrick & Ore Conveyor
  4: {
    stage: 4,
    simTitle: 'ASHFALL BOILER BASEMENT',
    floorBaseCss: '#0d090a',
    gridMajorCss: 'rgba(136, 54, 58, 0.13)',
    gridMinorCss: 'rgba(78, 36, 38, 0.07)',
    accentCss: '#9e2a2f',
    accentHex: 0x9e2a2f,
    secondaryHex: 0x99161b,
    wallBaseCss: '#221a1b',
    wallPanelCss: '#161011',
    roofBaseCss: '#0e0a0b',
    doorDefaultHex: 0x1c1213,
    haloKey: 'red',
    minimapFill: 'rgba(14, 9, 10, 0.88)',
    minimapGrid: 'rgba(166, 32, 38, 0.16)',
    bunkers: [
      { name: 'Ore Crusher Ridge', cx: -32, cz: -8, w: 14, d: 20, h: 4.2, doorSide: 'E', archetype: 'quarry_crusher' },
      { name: 'Drill-Rig Fortress', cx: 26, cz: -26, w: 15, d: 13, h: 4.2, doorSide: 'S', archetype: 'quarry_drill_rig' },
      { name: 'Blast-Shelter Bunker', cx: 26, cz: 26, w: 16, d: 12, h: 3.8, doorSide: 'W', archetype: 'quarry_blast_bunker' },
      { name: 'Quarry Powder Shack', cx: -32, cz: 30, w: 11, d: 10, h: 3.8, doorSide: 'N', archetype: 'quarry_shack' },
    ],
    mysteryBox: [12, 16],
    traps: [
      { id: 's4_trap_nw_caldera', name: 'North Bridge Geyser', kind: 'flame', x: -2, z: -34 },
      { id: 's4_trap_se_trench', name: 'South Fissure Inferno', kind: 'flame', x: 0, z: 34 },
      { id: 's4_trap_east_ridge', name: 'East Quarry Arc Coil', kind: 'tesla', x: 28, z: 2 },
    ],
    jumpPads: [
      { id: 's4_pad_w', x: -18, z: 8, vx: 13, vy: 12.6, vz: -2 },
      { id: 's4_pad_e', x: 14, z: -8, vx: -13, vy: 12.6, vz: -4 },
    ],
    zipLines: [
      { id: 's4_zip_n', label: 'Crusher-to-Derrick Cable', sx: -36, sz: -24, ex: 36, ez: -36, y: 8.6, speed: 26 },
      { id: 's4_zip_s', label: 'South Quarry Haul Line', sx: 36, sz: 14, ex: -36, ez: 18, y: 8.4, speed: 26 },
    ],
    barrels: [
      [-6, -16], [12, -14], [-6, 22], [12, 28], [-22, 14], [36, 4], [2, -24], [-22, -32],
    ],
  },
  // 5: Arctic Radar Fortress & Icebreaker Dock — Elevated Geodesic Radome, Angled Icebreaker Hull & Polar Barracks
  5: {
    stage: 5,
    simTitle: 'SUB-ZERO COLD STORAGE',
    floorBaseCss: '#0a0e13',
    gridMajorCss: 'rgba(110, 134, 150, 0.11)',
    gridMinorCss: 'rgba(64, 82, 96, 0.07)',
    accentCss: '#7f98a8',
    accentHex: 0x7f98a8,
    secondaryHex: 0x94161c,
    wallBaseCss: '#1b222a',
    wallPanelCss: '#12171e',
    roofBaseCss: '#0c1015',
    doorDefaultHex: 0x161d24,
    haloKey: 'red',
    minimapFill: 'rgba(9, 13, 18, 0.88)',
    minimapGrid: 'rgba(148, 32, 38, 0.14)',
    bunkers: [
      { name: 'Radome Observatory', cx: -26, cz: -26, w: 17, d: 15, h: 4.0, doorSide: 'S', archetype: 'arctic_radome' },
      { name: 'Icebreaker Hull', cx: -22, cz: 27, w: 22, d: 11, h: 2.8, doorSide: 'N', archetype: 'arctic_icebreaker' },
      { name: 'Polar Barracks', cx: 32, cz: 4, w: 13, d: 24, h: 4.0, doorSide: 'W', archetype: 'arctic_barracks' },
      { name: 'Weather Relay Post', cx: 24, cz: -32, w: 11, d: 9.5, h: 3.8, doorSide: 'S', archetype: 'arctic_relay' },
    ],
    mysteryBox: [0, -16],
    traps: [
      { id: 's5_trap_ne_glacier', name: 'NE Relay Zero-K Core', kind: 'cryo', x: 14, z: -18 },
      { id: 's5_trap_sw_trench', name: 'Drydock Pier Surge', kind: 'tesla', x: -2, z: 32 },
      { id: 's5_trap_west_ridge', name: 'West Icefield Burner', kind: 'flame', x: -28, z: 2 },
    ],
    jumpPads: [
      { id: 's5_pad_se', x: 16, z: 28, vx: 8, vy: 12.6, vz: -10 },
      { id: 's5_pad_nw', x: -12, z: -8, vx: -10, vy: 12.4, vz: -10 },
    ],
    zipLines: [
      { id: 's5_zip_1', label: 'Radome-to-Relay Span', sx: -36, sz: -38, ex: 36, ez: -38, y: 8.6, speed: 26 },
      { id: 's5_zip_2', label: 'Icebreaker-to-Barracks Zip', sx: -34, sz: 36, ex: 36, ez: 24, y: 8.6, speed: 26 },
    ],
    barrels: [
      [-14, -10], [14, -8], [-12, 16], [14, 18], [-38, 12], [18, 2], [2, 24], [34, -20],
    ],
  },
  // 6: Brutalist Observatory Citadel — Split-Tier Arched Colonnade, Twin Viaduct, Climbable Ziggurat & Slit-Dome
  6: {
    stage: 6,
    simTitle: 'SUNKEN CATACOMB VAULT',
    floorBaseCss: '#0b0b0e',
    gridMajorCss: 'rgba(128, 124, 132, 0.1)',
    gridMinorCss: 'rgba(72, 70, 78, 0.06)',
    accentCss: '#8a8892',
    accentHex: 0x8a8892,
    secondaryHex: 0x96151b,
    wallBaseCss: '#1f1e23',
    wallPanelCss: '#141317',
    roofBaseCss: '#0d0c10',
    doorDefaultHex: 0x19171c,
    haloKey: 'red',
    minimapFill: 'rgba(11, 11, 14, 0.88)',
    minimapGrid: 'rgba(156, 28, 34, 0.15)',
    bunkers: [
      { name: 'Arched Colonnade', cx: -22, cz: -29, w: 22, d: 11.5, h: 4.4, doorSide: 'S', archetype: 'citadel_colonnade' },
      { name: 'Twin-Bridge Viaduct', cx: 31, cz: -4, w: 12, d: 26, h: 4.4, doorSide: 'W', archetype: 'citadel_viaduct' },
      { name: 'Stepped Ziggurat', cx: -26, cz: 26, w: 17, d: 15, h: 4.2, doorSide: 'E', archetype: 'citadel_ziggurat' },
      { name: 'Slit-Dome Observatory', cx: 26, cz: 28, w: 14, d: 14, h: 4.2, doorSide: 'W', archetype: 'citadel_observatory' },
    ],
    mysteryBox: [0, -15],
    traps: [
      { id: 's6_trap_east_conduit', name: 'Viaduct Approach Storm', kind: 'tesla', x: 14, z: -22 },
      { id: 's6_trap_south_void', name: 'Observatory Stasis Ring', kind: 'cryo', x: 0, z: 34 },
      { id: 's6_trap_west_sanctum', name: 'Ziggurat Solar Burner', kind: 'flame', x: -30, z: 0 },
    ],
    jumpPads: [
      { id: 's6_pad_n', x: 6, z: -32, vx: -12, vy: 12.6, vz: 6 },
      { id: 's6_pad_e', x: 14, z: 6, vx: 11, vy: 12.6, vz: -4 },
    ],
    zipLines: [
      { id: 's6_zip_w', label: 'Colonnade-to-Ziggurat Rail', sx: -38, sz: -24, ex: -38, ez: 24, y: 8.8, speed: 27 },
      { id: 's6_zip_e', label: 'Viaduct-to-Dome Orbit Line', sx: 38, sz: -26, ex: 38, ez: 26, y: 8.8, speed: 27 },
    ],
    barrels: [
      [-12, -12], [14, -10], [-12, 16], [14, 18], [-22, 4], [18, 0], [0, 24], [8, -24],
    ],
  },
  // 7: Shattered Frontier Valley — Macro-Grid Horizon Expanse (228m x 228m)
  7: {
    stage: 7,
    simTitle: 'THE ENDLESS DEAD HALL',
    floorBaseCss: '#090c0e',
    gridMajorCss: 'rgba(128, 134, 136, 0.1)',
    gridMinorCss: 'rgba(70, 76, 78, 0.06)',
    accentCss: '#8f989a',
    accentHex: 0x8f989a,
    secondaryHex: 0x99161b,
    wallBaseCss: '#1e2224',
    wallPanelCss: '#131618',
    roofBaseCss: '#0b0e10',
    doorDefaultHex: 0x171a1c,
    haloKey: 'red',
    minimapFill: 'rgba(8, 11, 13, 0.9)',
    minimapGrid: 'rgba(156, 28, 34, 0.15)',
    bunkers: [
      { name: 'North Relay Citadel', cx: -54, cz: -58, w: 20, d: 14, h: 4.4, doorSide: 'S', archetype: 'frontier_relay_citadel' },
      { name: 'East Supply Bastion', cx: 62, cz: -56, w: 18, d: 15, h: 4.2, doorSide: 'W', archetype: 'frontier_freight_depot' },
      { name: 'West Rail-Grid Yard', cx: -64, cz: 52, w: 20, d: 14, h: 4.2, doorSide: 'E', archetype: 'frontier_rail_yard' },
      { name: 'South Command Ridge', cx: 58, cz: 58, w: 18, d: 16, h: 4.4, doorSide: 'N', archetype: 'frontier_command_ridge' },
      { name: 'Central Outpost Hub', cx: -28, cz: -14, w: 14, d: 12, h: 4.2, doorSide: 'E', archetype: 'frontier_outpost_hub' },
      { name: 'East Overpass Tower', cx: 34, cz: -14, w: 14, d: 12, h: 4.2, doorSide: 'E', archetype: 'frontier_overpass_tower' },
      { name: 'Eastern Watch Vault', cx: 34, cz: 22, w: 15, d: 13, h: 4.2, doorSide: 'W', archetype: 'frontier_watch_vault' },
      { name: 'Canyon Fuel Refinery', cx: -32, cz: 34, w: 16, d: 13, h: 4.2, doorSide: 'N', archetype: 'frontier_fuel_depot' },
    ],
    mysteryBox: [12, -14],
    traps: [
      { id: 's7_trap_farmhouse', name: 'North Relay Coil', kind: 'tesla', x: -30, z: -76 },
      { id: 's7_trap_chapel', name: 'East Ridge Inferno', kind: 'flame', x: 52, z: -18 },
      { id: 's7_trap_sawmill', name: 'SE Valley Cryo Vent', kind: 'cryo', x: 76, z: 32 },
      { id: 's7_trap_motel', name: 'South Grid Surge Pylon', kind: 'tesla', x: -18, z: 62 },
      { id: 's7_trap_canyon', name: 'West Corridor Burner', kind: 'flame', x: -68, z: -4 },
      { id: 's7_trap_nw_cryo', name: 'NW Highway Stasis Ring', kind: 'cryo', x: -16, z: -44 },
    ],
    jumpPads: [
      { id: 's7_pad_nw', x: -34, z: -36, vx: 14, vy: 13.5, vz: 10 },
      { id: 's7_pad_ne', x: 34, z: -36, vx: -12, vy: 13.5, vz: 12 },
      { id: 's7_pad_sw', x: -48, z: 24, vx: 13, vy: 13.5, vz: -11 },
      { id: 's7_pad_se', x: 48, z: 34, vx: -13, vy: 13.5, vz: -11 },
      { id: 's7_pad_north', x: 0, z: -56, vx: 0, vy: 14.0, vz: 14 },
      { id: 's7_pad_south', x: 0, z: 56, vx: 0, vy: 14.0, vz: -14 },
    ],
    zipLines: [
      { id: 's7_zip_n', label: 'North Grid Express', sx: -86, sz: -42, ex: 86, ez: -42, y: 9.6, speed: 34 },
      { id: 's7_zip_s', label: 'South Grid Express', sx: 86, sz: 44, ex: -86, ez: 44, y: 9.6, speed: 34 },
      { id: 's7_zip_w', label: 'West Frontier Vector', sx: -84, sz: -78, ex: -84, ez: 78, y: 9.6, speed: 34 },
      { id: 's7_zip_e', label: 'East Frontier Vector', sx: 84, sz: 78, ex: 84, ez: -78, y: 9.6, speed: 34 },
      { id: 's7_zip_diag_nw', label: 'NW-SE Horizon Line', sx: -76, sz: -72, ex: -12, ez: -22, y: 9.4, speed: 32 },
      { id: 's7_zip_diag_se', label: 'SE-SW Canyon Line', sx: 76, sz: 74, ex: 14, ez: 26, y: 9.4, speed: 32 },
    ],
    barrels: [
      [-16, -24], [18, -26], [-20, 22], [18, 28], [-46, 10], [46, -10],
      [-74, -24], [74, 16], [0, 48], [0, -48], [-48, 72], [48, -72],
      [-14, -68], [14, 68], [-54, -36], [54, 38], [-12, 46], [14, -46],
    ],
  },
};

export interface LayoutValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateSectorSimLayout(stage: MapStage): LayoutValidationResult {
  const theme = SECTOR_SIM_THEMES[stage];
  const errors: string[] = [];
  const halfExtent = getMapHalfExtent(stage);
  const spawnX = 0;
  const spawnZ = 12;

  if (!theme) {
    return { valid: false, errors: [`Missing theme for stage ${stage}`] };
  }

  for (const b of theme.bunkers) {
    const minX = b.cx - b.w / 2;
    const maxX = b.cx + b.w / 2;
    const minZ = b.cz - b.d / 2;
    const maxZ = b.cz + b.d / 2;
    if (minX < -halfExtent + 4 || maxX > halfExtent - 4 || minZ < -halfExtent + 4 || maxZ > halfExtent - 4) {
      errors.push(`Stage ${stage} bunker ${b.name} exceeds safe inner bounds`);
    }
    // Spawn clearance (player spawns at (0, 12))
    const pad = 4.0;
    if (spawnX > minX - pad && spawnX < maxX + pad && spawnZ > minZ - pad && spawnZ < maxZ + pad) {
      errors.push(`Stage ${stage} bunker ${b.name} encroaches on player spawn (0, 12)`);
    }
    // Center centerpiece clearance (0, 0)
    const centerPad = 5.5;
    if (0 > minX - centerPad && 0 < maxX + centerPad && 0 > minZ - centerPad && 0 < maxZ + centerPad) {
      errors.push(`Stage ${stage} bunker ${b.name} encroaches on centerpiece (0, 0)`);
    }
  }

  // Pairwise non-overlap check between structures in the same sector
  for (let i = 0; i < theme.bunkers.length; i++) {
    const a = theme.bunkers[i];
    for (let j = i + 1; j < theme.bunkers.length; j++) {
      const b = theme.bunkers[j];
      const overlapX = a.cx - a.w / 2 < b.cx + b.w / 2 + 1.5 && a.cx + a.w / 2 + 1.5 > b.cx - b.w / 2;
      const overlapZ = a.cz - a.d / 2 < b.cz + b.d / 2 + 1.5 && a.cz + a.d / 2 + 1.5 > b.cz - b.d / 2;
      if (overlapX && overlapZ) {
        errors.push(`Stage ${stage} buildings ${a.name} and ${b.name} overlap`);
      }
    }
  }

  // Mystery box must be within bounds and clear of bunkers
  const [mx, mz] = theme.mysteryBox;
  if (Math.abs(mx) > halfExtent - 6 || Math.abs(mz) > halfExtent - 6) {
    errors.push(`Stage ${stage} mystery box out of bounds`);
  }
  for (const b of theme.bunkers) {
    if (
      mx > b.cx - b.w / 2 - 2 &&
      mx < b.cx + b.w / 2 + 2 &&
      mz > b.cz - b.d / 2 - 2 &&
      mz < b.cz + b.d / 2 + 2
    ) {
      errors.push(`Stage ${stage} mystery box overlaps bunker ${b.name}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateSpecterPixelMask(typeKey: ZombieTypeKey): LayoutValidationResult {
  const spec = SPECTER_VISUAL_SPECS[typeKey];
  const errors: string[] = [];
  if (!spec) return { valid: false, errors: [`Missing spec for ${typeKey}`] };
  if (spec.pixelMask.length !== 12) {
    errors.push(`${typeKey} pixelMask must have 12 rows`);
  }
  let litPixels = 0;
  for (let r = 0; r < spec.pixelMask.length; r++) {
    const row = spec.pixelMask[r];
    if (row.length !== 12) {
      errors.push(`${typeKey} row ${r} must be 12 chars`);
    }
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '#' || ch === '+') litPixels++;
      else if (ch !== '.') errors.push(`${typeKey} invalid pixel char '${ch}' at (${r},${c})`);
    }
  }
  if (litPixels < 12) {
    errors.push(`${typeKey} pixel mask has too few lit pixels (${litPixels})`);
  }
  return { valid: errors.length === 0, errors };
}

export type OperatorRole = 'player' | 'admin' | 'squadmate';

export interface OperatorVisualSpec {
  role: OperatorRole;
  codename: string;
  hullHex: number;
  armorHex: number;
  plateHex: number;
  wireHex: number;
  secondaryWireHex: number;
  coreHex: number;
  visorPrimaryHex: string;
  visorAccentHex: string;
  visorBgHex: string;
  /** 12 rows of 12 chars: '#' = primary visor ink, '+' = accent glow, '.' = obsidian dark */
  pixelMask: readonly string[];
}

export const OPERATOR_VISUAL_SPECS: Record<OperatorRole, OperatorVisualSpec> = {
  player: {
    role: 'player',
    codename: 'WARD SURVIVOR',
    hullHex: 0x1d2327,
    armorHex: 0x2a3135,
    plateHex: 0x13181b,
    wireHex: 0x9e2222,
    secondaryWireHex: 0xdfd9c3,
    coreHex: 0xdfd9c3,
    visorPrimaryHex: '#e4e1d6',
    visorAccentHex: '#9e2222',
    visorBgHex: '#0a0e10',
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+########+.',
      '.+#..++..#+.',
      '.+########+.',
      '.+........+.',
      '.+..#++#..+.',
      '.+...##...+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
  admin: {
    role: 'admin',
    codename: 'WARD ARCHITECT',
    hullHex: 0x181c1f,
    armorHex: 0x2a2520,
    plateHex: 0x111417,
    wireHex: 0x9e2222,
    secondaryWireHex: 0xfbbf24,
    coreHex: 0xd4a45a,
    visorPrimaryHex: '#e4e1d6',
    visorAccentHex: '#d4a45a',
    visorBgHex: '#090b0d',
    pixelMask: [
      '.+..++++..+.',
      '.+++#++#+++.',
      '.++++++++++.',
      '.+###++###+.',
      '.+#+####+#+.',
      '.+###++###+.',
      '.+...++...+.',
      '.+..####..+.',
      '.+.#++++#.+.',
      '.+..####..+.',
      '.++++++++++.',
      '............',
    ],
  },
  squadmate: {
    role: 'squadmate',
    codename: 'FIELD MEDIC',
    hullHex: 0x1a2220,
    armorHex: 0x26322f,
    plateHex: 0x121817,
    wireHex: 0x4c7c66,
    secondaryWireHex: 0xdfd9c3,
    coreHex: 0x62997e,
    visorPrimaryHex: '#dce6df',
    visorAccentHex: '#4c7c66',
    visorBgHex: '#080c0b',
    pixelMask: [
      '............',
      '.++++++++++.',
      '.+........+.',
      '.+.#....#.+.',
      '.+..#++#..+.',
      '.+...##...+.',
      '.+..#++#..+.',
      '.+.#....#.+.',
      '.+..####..+.',
      '.+........+.',
      '.++++++++++.',
      '............',
    ],
  },
};

export interface WeaponThemeProfile {
  id: WeaponId;
  wireHex: number;
  accentGlowHex: number;
  tracerOuterHex: number;
  tracerCoreHex: number;
  tracerRadius: number;
  tracerLife: number;
  muzzleScale: number;
  muzzlePrimaryHex: number;
  muzzleCoreHex: number;
  shellStyle: 'vector_prism' | 'crimson_hull' | 'none';
  impactRingScale: number;
}

export const WEAPON_THEME_PROFILES: Record<WeaponId, WeaponThemeProfile> = {
  p17: {
    id: 'p17',
    wireHex: 0x565c61,
    accentGlowHex: 0xc2b89b,
    tracerOuterHex: 0xd9a85b,
    tracerCoreHex: 0xf5eedb,
    tracerRadius: 0.013,
    tracerLife: 0.055,
    muzzleScale: 0.9,
    muzzlePrimaryHex: 0xffb347,
    muzzleCoreHex: 0xfff3d1,
    shellStyle: 'vector_prism',
    impactRingScale: 0.2,
  },
  deagle: {
    id: 'deagle',
    wireHex: 0x676d72,
    accentGlowHex: 0xd6c79c,
    tracerOuterHex: 0xe3a84f,
    tracerCoreHex: 0xfff5d6,
    tracerRadius: 0.022,
    tracerLife: 0.08,
    muzzleScale: 1.3,
    muzzlePrimaryHex: 0xffaa3b,
    muzzleCoreHex: 0xfff5d6,
    shellStyle: 'vector_prism',
    impactRingScale: 0.3,
  },
  carbine: {
    id: 'carbine',
    wireHex: 0x52585d,
    accentGlowHex: 0xbda982,
    tracerOuterHex: 0xd8a355,
    tracerCoreHex: 0xf5eedb,
    tracerRadius: 0.016,
    tracerLife: 0.065,
    muzzleScale: 1.05,
    muzzlePrimaryHex: 0xffb347,
    muzzleCoreHex: 0xfff3d1,
    shellStyle: 'vector_prism',
    impactRingScale: 0.24,
  },
  smg: {
    id: 'smg',
    wireHex: 0x4b5156,
    accentGlowHex: 0xb0a894,
    tracerOuterHex: 0xcfa05a,
    tracerCoreHex: 0xf2ebd6,
    tracerRadius: 0.013,
    tracerLife: 0.05,
    muzzleScale: 0.82,
    muzzlePrimaryHex: 0xf2ae4e,
    muzzleCoreHex: 0xf7efd8,
    shellStyle: 'vector_prism',
    impactRingScale: 0.2,
  },
  shotgun: {
    id: 'shotgun',
    wireHex: 0x5c4637,
    accentGlowHex: 0xb88b5a,
    tracerOuterHex: 0xe0963e,
    tracerCoreHex: 0xfff0c7,
    tracerRadius: 0.014,
    tracerLife: 0.068,
    muzzleScale: 1.45,
    muzzlePrimaryHex: 0xff9f33,
    muzzleCoreHex: 0xfff2cc,
    shellStyle: 'crimson_hull',
    impactRingScale: 0.26,
  },
  rifle: {
    id: 'rifle',
    wireHex: 0x555b5f,
    accentGlowHex: 0xc2b291,
    tracerOuterHex: 0xdda14d,
    tracerCoreHex: 0xf7efd8,
    tracerRadius: 0.019,
    tracerLife: 0.075,
    muzzleScale: 1.15,
    muzzlePrimaryHex: 0xffad3d,
    muzzleCoreHex: 0xfff2d1,
    shellStyle: 'vector_prism',
    impactRingScale: 0.28,
  },
  autoshotgun: {
    id: 'autoshotgun',
    wireHex: 0x4d5257,
    accentGlowHex: 0xb59b78,
    tracerOuterHex: 0xde943c,
    tracerCoreHex: 0xf5e9c9,
    tracerRadius: 0.015,
    tracerLife: 0.065,
    muzzleScale: 1.35,
    muzzlePrimaryHex: 0xffa033,
    muzzleCoreHex: 0xfff0c7,
    shellStyle: 'crimson_hull',
    impactRingScale: 0.25,
  },
  sniper: {
    id: 'sniper',
    wireHex: 0x5e6469,
    accentGlowHex: 0xd6cdb4,
    tracerOuterHex: 0xe8bc6b,
    tracerCoreHex: 0xfff8e1,
    tracerRadius: 0.03,
    tracerLife: 0.16,
    muzzleScale: 1.5,
    muzzlePrimaryHex: 0xffb84d,
    muzzleCoreHex: 0xfff8e1,
    shellStyle: 'vector_prism',
    impactRingScale: 0.48,
  },
  lmg: {
    id: 'lmg',
    wireHex: 0x505559,
    accentGlowHex: 0xc4a472,
    tracerOuterHex: 0xe09d44,
    tracerCoreHex: 0xf7eed4,
    tracerRadius: 0.019,
    tracerLife: 0.075,
    muzzleScale: 1.25,
    muzzlePrimaryHex: 0xffa638,
    muzzleCoreHex: 0xfff2cc,
    shellStyle: 'vector_prism',
    impactRingScale: 0.26,
  },
  rpg: {
    id: 'rpg',
    wireHex: 0x4a4f46,
    accentGlowHex: 0xd48e48,
    tracerOuterHex: 0xe87f2c,
    tracerCoreHex: 0xffe8b0,
    tracerRadius: 0.028,
    tracerLife: 0.14,
    muzzleScale: 1.65,
    muzzlePrimaryHex: 0xff8c2b,
    muzzleCoreHex: 0xffefc2,
    shellStyle: 'none',
    impactRingScale: 0.62,
  },
  railgun: {
    id: 'railgun',
    wireHex: 0x626b70,
    accentGlowHex: 0xdfd9c3,
    tracerOuterHex: 0xd99b43,
    tracerCoreHex: 0xf5f0df,
    tracerRadius: 0.085,
    tracerLife: 0.34,
    muzzleScale: 1.75,
    muzzlePrimaryHex: 0xe8a848,
    muzzleCoreHex: 0xf7f2e1,
    shellStyle: 'none',
    impactRingScale: 0.85,
  },
  poopgun: {
    id: 'poopgun',
    wireHex: 0x84cc16,
    accentGlowHex: 0xa3e635,
    tracerOuterHex: 0x84cc16,
    tracerCoreHex: 0x713f12,
    tracerRadius: 0.04,
    tracerLife: 0.16,
    muzzleScale: 1.28,
    muzzlePrimaryHex: 0x84cc16,
    muzzleCoreHex: 0x92400e,
    shellStyle: 'none',
    impactRingScale: 0.62,
  },
  chickengun: {
    id: 'chickengun',
    wireHex: 0xfacc15,
    accentGlowHex: 0xfef08a,
    tracerOuterHex: 0xfacc15,
    tracerCoreHex: 0xf97316,
    tracerRadius: 0.036,
    tracerLife: 0.14,
    muzzleScale: 1.24,
    muzzlePrimaryHex: 0xfacc15,
    muzzleCoreHex: 0xffffff,
    shellStyle: 'none',
    impactRingScale: 0.58,
  },
  vineboom: {
    id: 'vineboom',
    wireHex: 0xe879f9,
    accentGlowHex: 0xfbbf24,
    tracerOuterHex: 0xd946ef,
    tracerCoreHex: 0xfef08a,
    tracerRadius: 0.095,
    tracerLife: 0.28,
    muzzleScale: 1.65,
    muzzlePrimaryHex: 0xd946ef,
    muzzleCoreHex: 0xfef08a,
    shellStyle: 'none',
    impactRingScale: 0.88,
  },
  jupiter2011: {
    id: 'jupiter2011',
    wireHex: 0xf97316,
    accentGlowHex: 0xfde68a,
    tracerOuterHex: 0xea580c,
    tracerCoreHex: 0xfef3c7,
    tracerRadius: 0.075,
    tracerLife: 0.26,
    muzzleScale: 1.72,
    muzzlePrimaryHex: 0xf97316,
    muzzleCoreHex: 0xfef3c7,
    shellStyle: 'none',
    impactRingScale: 0.96,
  },
  revolver: {
    id: 'revolver', wireHex: 0x555b5f, accentGlowHex: 0xc2b291,
    tracerOuterHex: 0xdda14d, tracerCoreHex: 0xf7efd8, tracerRadius: 0.02,
    tracerLife: 0.08, muzzleScale: 1.25, muzzlePrimaryHex: 0xffad3d,
    muzzleCoreHex: 0xfff2d1, shellStyle: 'vector_prism', impactRingScale: 0.3,
  },
  mp5: {
    id: 'mp5', wireHex: 0x555b5f, accentGlowHex: 0xc2b291,
    tracerOuterHex: 0xdda14d, tracerCoreHex: 0xf7efd8, tracerRadius: 0.013,
    tracerLife: 0.05, muzzleScale: 0.85, muzzlePrimaryHex: 0xffad3d,
    muzzleCoreHex: 0xfff2d1, shellStyle: 'vector_prism', impactRingScale: 0.2,
  },
  p90: {
    id: 'p90', wireHex: 0x555b5f, accentGlowHex: 0xc2b291,
    tracerOuterHex: 0xdda14d, tracerCoreHex: 0xf7efd8, tracerRadius: 0.013,
    tracerLife: 0.05, muzzleScale: 0.85, muzzlePrimaryHex: 0xffad3d,
    muzzleCoreHex: 0xfff2d1, shellStyle: 'vector_prism', impactRingScale: 0.2,
  },
  scar: {
    id: 'scar', wireHex: 0x555b5f, accentGlowHex: 0xc2b291,
    tracerOuterHex: 0xdda14d, tracerCoreHex: 0xf7efd8, tracerRadius: 0.018,
    tracerLife: 0.07, muzzleScale: 1.1, muzzlePrimaryHex: 0xffad3d,
    muzzleCoreHex: 0xfff2d1, shellStyle: 'vector_prism', impactRingScale: 0.27,
  },
  pump870: {
    id: 'pump870', wireHex: 0x555b5f, accentGlowHex: 0xc2b291,
    tracerOuterHex: 0xdda14d, tracerCoreHex: 0xf7efd8, tracerRadius: 0.014,
    tracerLife: 0.068, muzzleScale: 1.45, muzzlePrimaryHex: 0xffad3d,
    muzzleCoreHex: 0xfff2d1, shellStyle: 'crimson_hull', impactRingScale: 0.26,
  },
  awm: {
    id: 'awm', wireHex: 0x555b5f, accentGlowHex: 0xc2b291,
    tracerOuterHex: 0xdda14d, tracerCoreHex: 0xf7efd8, tracerRadius: 0.028,
    tracerLife: 0.15, muzzleScale: 1.5, muzzlePrimaryHex: 0xffad3d,
    muzzleCoreHex: 0xfff2d1, shellStyle: 'vector_prism', impactRingScale: 0.46,
  },
  minigun: {
    id: 'minigun', wireHex: 0x555b5f, accentGlowHex: 0xc2b291,
    tracerOuterHex: 0xdda14d, tracerCoreHex: 0xf7efd8, tracerRadius: 0.016,
    tracerLife: 0.06, muzzleScale: 1.2, muzzlePrimaryHex: 0xffad3d,
    muzzleCoreHex: 0xfff2d1, shellStyle: 'vector_prism', impactRingScale: 0.24,
  },
};

export const POOP_GUN_VFX = {
  swirlBaseHex: 0x6b3e1b,
  swirlDarkHex: 0x4a250b,
  swirlLightHex: 0x8b5a2b,
  stinkGreenHex: 0x84cc16,
  stinkFogHex: 0x65a30d,
  puddleHex: 0x5c3317,
  porcelainHex: 0xf1f5f9,
  plungerRedHex: 0xdc2626,
  flyHex: 0x111827,
} as const;

export const MEME_WEAPONS_VFX = {
  chickenYellowHex: 0xfacc15,
  chickenBeakHex: 0xf97316,
  chickenCombHex: 0xef4444,
  chickenFeatherHex: 0xfef9c3,
  vinePrimaryHex: 0xd946ef,
  vineAccentHex: 0xfbbf24,
  vineDarkHex: 0x1e1b4b,
  jupiterBandAHex: 0xd97706,
  jupiterBandBHex: 0xfde68a,
  jupiterRedSpotHex: 0xdc2626,
  jupiterRingHex: 0xfbbf24,
  jupiterVortexHex: 0xea580c,
} as const;

export const RAILGUN_SIM_VFX = {
  chargeBaseHex: 0x9e2222,
  chargeMidHex: 0xd99b43,
  chargeOverHex: 0xf5f0df,
  overchargeGoldHex: 0xe0b462,
  beamAuraHex: 0x5c2419,
  beamPrimaryHex: 0xd99b43,
  beamOverPrimaryHex: 0xe8a848,
  beamCoreHex: 0xf5f0df,
  beamOverCoreHex: 0xfff6d6,
  blastHex: 0xc97b32,
  blastOverHex: 0xe8b964,
  ventHex: 0xd9c7a8,
} as const;

export const PROJECTILE_SIM_VFX = {
  rocketHullHex: 0x262926,
  rocketWarheadHex: 0x9e2222,
  rocketWireHex: 0x6b4738,
  rocketCoreHex: 0xf2ebd6,
  rocketBlastHex: 0xd9762e,
  grenadeHullHex: 0x272d27,
  grenadeWireHex: 0x5c635c,
  grenadeCoreHex: 0xdfd9c3,
  grenadeBlastHex: 0xc96c2a,
  turretBeamHex: 0xd9a24e,
  turretCoreHex: 0xf5f0df,
  npcBeamHex: 0x7cb093,
  npcCoreHex: 0xedf2ed,
  empBeamHex: 0xc2b99b,
  empCoreHex: 0xf5f0df,
  empRingHex: 0xd9a85b,
  shoveArcHex: 0xc7bfb0,
  shoveCoreHex: 0xf2ebd6,
} as const;

export function validateOperatorPixelMask(role: OperatorRole): LayoutValidationResult {
  const spec = OPERATOR_VISUAL_SPECS[role];
  const errors: string[] = [];
  if (!spec) return { valid: false, errors: [`Missing operator spec for ${role}`] };
  if (spec.pixelMask.length !== 12) {
    errors.push(`${role} pixelMask must have 12 rows`);
  }
  let litPixels = 0;
  for (let r = 0; r < spec.pixelMask.length; r++) {
    const row = spec.pixelMask[r];
    if (row.length !== 12) {
      errors.push(`${role} row ${r} must be 12 chars`);
    }
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '#' || ch === '+') litPixels++;
      else if (ch !== '.') errors.push(`${role} invalid pixel char '${ch}' at (${r},${c})`);
    }
  }
  if (litPixels < 16) {
    errors.push(`${role} pixel mask has too few lit pixels (${litPixels})`);
  }
  return { valid: errors.length === 0, errors };
}

export function validateWeaponThemeProfiles(weaponIds: readonly WeaponId[]): LayoutValidationResult {
  const errors: string[] = [];
  for (const id of weaponIds) {
    const p = WEAPON_THEME_PROFILES[id];
    if (!p) {
      errors.push(`Missing weapon theme profile for ${id}`);
      continue;
    }
    if (p.tracerRadius <= 0 || p.tracerLife <= 0) {
      errors.push(`Invalid tracer geometry/timing for ${id}`);
    }
    if (p.muzzleScale <= 0) {
      errors.push(`Invalid muzzle scale for ${id}`);
    }
  }
  return { valid: errors.length === 0, errors };
}

