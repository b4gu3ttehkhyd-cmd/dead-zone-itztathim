import type { WeaponId } from './config';

export const HORROR_PALETTE = {
  bgVoid: '#07090b',
  bgSurface: '#0e1316',
  bgElevated: '#161d21',
  borderSubtle: 'rgba(188, 198, 194, 0.17)',
  borderStrong: 'rgba(188, 198, 194, 0.32)',
  inkPrimary: '#e4e1d6',
  inkMuted: '#8b9694',
  sconceIvory: '#dfd9c3',
  bloodPrimary: '#9e2222',
  bloodBright: '#b83232',
  bloodDark: '#521111',
  mossSafe: '#4c7c66',
} as const;

export const HORROR_CORRIDOR_IMAGE_URL = '/assets/aistudio/image_ea64e031.png';

const MEME_WEAPON_SET: ReadonlySet<WeaponId> = new Set<WeaponId>([
  'poopgun',
  'chickengun',
  'vineboom',
  'jupiter2011',
]);

/**
 * Returns true strictly for the 4 intentional comedy/meme weapons that stay
 * playful while all 11 realistic firearms adopt gritty horror finishes.
 */
export function isMemeWeaponId(id: WeaponId): boolean {
  return MEME_WEAPON_SET.has(id);
}

/**
 * Computes normalized analog static distortion intensity [0..1] based on distance
 * in meters to the closest living undead or boss.
 * - >= 13.5m: 0 (clear)
 * - <= 2.4m: 1.0 (heavy static interference)
 */
export function computeProximityStaticIntensity(nearestEnemyDist: number): number {
  if (!Number.isFinite(nearestEnemyDist) || nearestEnemyDist <= 0) {
    return nearestEnemyDist <= 0 ? 1 : 0;
  }
  const farDist = 13.5;
  const nearDist = 2.4;
  if (nearestEnemyDist >= farDist) return 0;
  if (nearestEnemyDist <= nearDist) return 1;
  const linear = (farDist - nearestEnemyDist) / (farDist - nearDist);
  // Smooth ease-in curve so static creeps in subtly then spikes up close
  return Math.max(0, Math.min(1, linear * linear * (1.25 - 0.25 * linear)));
}

export interface LowHpPanicMetrics {
  active: boolean;
  intensity: number;
  heartbeatBpm: number;
  breathVolume: number;
  vignetteOpacity: number;
}

/**
 * Computes low-HP panic metrics for heartbeat audio, panicked breathing,
 * and creeping blood-vein peripheral vignette.
 * Activates below 38% health and escalates sharply toward <= 10% health.
 */
export function computeLowHpPanicMetrics(hp: number, maxHp: number): LowHpPanicMetrics {
  const safeMax = Math.max(1, Number.isFinite(maxHp) ? maxHp : 100);
  const clampedHp = Math.max(0, Math.min(safeMax, Number.isFinite(hp) ? hp : 0));
  const ratio = clampedHp / safeMax;
  const threshold = 0.38;
  if (ratio >= threshold || clampedHp <= 0) {
    return {
      active: false,
      intensity: 0,
      heartbeatBpm: 62,
      breathVolume: 0,
      vignetteOpacity: 0,
    };
  }
  const raw = (threshold - ratio) / (threshold - 0.08);
  const intensity = Math.max(0, Math.min(1, raw));
  const curved = intensity * (0.65 + 0.35 * intensity);
  return {
    active: true,
    intensity: curved,
    heartbeatBpm: Math.round(74 + curved * 76), // 74 -> 150 BPM
    breathVolume: Number((0.06 + curved * 0.22).toFixed(3)),
    vignetteOpacity: Number((0.22 + curved * 0.62).toFixed(3)),
  };
}

/**
 * Realistic, irregular failing tungsten wall-sconce flicker multiplier [0.18..1.08].
 * Produces eerie organic voltage sags and occasional sputtering dips rather than
 * uniform sine-wave pulsing or harsh strobe flashing.
 */
export function computeSconceFlicker(elapsedSec: number, phase: number, isFaulty = false): number {
  const t = elapsedSec + phase * 3.17;
  const hum = Math.sin(t * 2.4) * 0.04 + Math.sin(t * 7.3 + phase) * 0.035;
  const microSag = Math.sin(t * 19.1 + phase * 2.3) * Math.sin(t * 5.7);
  if (isFaulty) {
    // Periodic eerie sputtering dip windows (~12% of the time)
    const gate = Math.sin(t * 0.83 + phase * 1.7) * Math.sin(t * 2.13 - phase);
    if (gate > 0.72) {
      const sputter = 0.22 + 0.42 * (0.5 + 0.5 * Math.sin(t * 37.0 + phase));
      return Math.max(0.18, Math.min(1.08, sputter));
    }
    return Math.max(0.42, Math.min(1.06, 0.88 + hum + microSag * 0.14));
  }
  return Math.max(0.68, Math.min(1.08, 0.94 + hum + microSag * 0.06));
}

/**
 * Computes subtle flashlight intensity multiplier when an enemy is close
 * or the player's health is critical, giving organic survival-horror tension
 * without blinding or turning off the beam completely.
 */
export function computeFlashlightHorrorFlicker(
  elapsedSec: number,
  nearestEnemyDist: number,
  hpRatio: number
): number {
  const prox = computeProximityStaticIntensity(nearestEnemyDist);
  const lowHp = hpRatio < 0.3 ? (0.3 - hpRatio) / 0.3 : 0;
  const stress = Math.max(prox * 0.75, lowHp * 0.65);
  if (stress <= 0.08) return 1.0;
  const wave = Math.sin(elapsedSec * 27.3) * Math.sin(elapsedSec * 11.7);
  if (wave > 0.78 - stress * 0.28) {
    return Math.max(0.52, 1.0 - stress * 0.42);
  }
  return 1.0 - stress * 0.06 * (0.5 + 0.5 * Math.sin(elapsedSec * 9.5));
}

/**
 * Evaluates a dramatic survival-horror flashlight sputter/blackout burst [0.04..1.0].
 * Used for periodic electrical filament failures and monster-scream interference.
 */
export function evaluateFlashlightSputterBurst(
  remainingSec: number,
  totalDurationSec: number,
  seed: number
): number {
  if (remainingSec <= 0 || totalDurationSec <= 0) return 1.0;
  const progress = Math.max(0, Math.min(1, 1 - remainingSec / totalDurationSec));
  const envelope = Math.sin(progress * Math.PI);
  const stutter =
    Math.sin(progress * 34.0 + seed * 7.1) * Math.cos(progress * 19.0 - seed * 3.7);
  // Crisp near-blackout drops mixed with brief filament flares
  if (stutter > 0.35) {
    return Math.max(0.04, 0.14 - envelope * 0.08);
  }
  if (stutter < -0.25) {
    return Math.max(0.08, 0.32 - envelope * 0.16);
  }
  return Math.max(0.18, Math.min(1.0, 0.86 - envelope * 0.32 + stutter * 0.25));
}

