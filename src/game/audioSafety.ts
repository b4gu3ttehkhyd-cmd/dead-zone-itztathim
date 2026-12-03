export interface ShotAudioBudgetState {
  lastShotTime: number;
  recentTimes: number[];
  shotCounter: number;
}

export interface ShotAudioPlan {
  shouldPlay: boolean;
  gainScale: number;
  durScale: number;
  includeCrack: boolean;
  includeMech: boolean;
  includeTail: boolean;
  tailGainScale: number;
  tailDurScale: number;
  activeCount: number;
}

export interface ExplosionAudioBudgetState {
  recentTimes: number[];
}

export interface ExplosionAudioPlan {
  gainScale: number;
  debrisLimit: number;
  includeTail: boolean;
  durScale: number;
  activeCount: number;
}

export function createShotAudioBudgetState(): ShotAudioBudgetState {
  return {
    lastShotTime: -Infinity,
    recentTimes: [],
    shotCounter: 0,
  };
}

export function resetShotAudioBudgetState(state: ShotAudioBudgetState): void {
  state.lastShotTime = -Infinity;
  state.recentTimes.length = 0;
  state.shotCounter = 0;
}

/**
 * Computes polyphony-safe gain/duration scaling and rapid-fire layer shedding
 * so high-RPM weapons stay crisp without clipping or overloading Bluetooth codecs.
 */
export function evaluateShotAudioPlan(
  state: ShotAudioBudgetState,
  nowSec: number,
  options?: { minIntervalSec?: number; windowSec?: number; maxConcurrent?: number }
): ShotAudioPlan {
  const minInterval = options?.minIntervalSec ?? 0.036;
  const windowSec = options?.windowSec ?? 0.3;
  const maxConcurrent = options?.maxConcurrent ?? 8;

  if (!Number.isFinite(nowSec) || nowSec < 0) {
    return {
      shouldPlay: false,
      gainScale: 0,
      durScale: 1,
      includeCrack: false,
      includeMech: false,
      includeTail: false,
      tailGainScale: 0,
      tailDurScale: 0,
      activeCount: state.recentTimes.length,
    };
  }

  // Handle AudioContext recreation / clock reset cleanly
  if (nowSec < state.lastShotTime - 0.05) {
    resetShotAudioBudgetState(state);
  }

  if (state.lastShotTime >= 0 && nowSec - state.lastShotTime < minInterval) {
    return {
      shouldPlay: false,
      gainScale: 0,
      durScale: 1,
      includeCrack: false,
      includeMech: false,
      includeTail: false,
      tailGainScale: 0,
      tailDurScale: 0,
      activeCount: state.recentTimes.length,
    };
  }

  // Prune expired voices from rolling polyphony window
  let writeIdx = 0;
  for (let i = 0; i < state.recentTimes.length; i++) {
    if (nowSec - state.recentTimes[i] <= windowSec) {
      state.recentTimes[writeIdx++] = state.recentTimes[i];
    }
  }
  state.recentTimes.length = writeIdx;

  const activeCount = state.recentTimes.length;
  if (activeCount >= maxConcurrent) {
    return {
      shouldPlay: false,
      gainScale: 0,
      durScale: 1,
      includeCrack: false,
      includeMech: false,
      includeTail: false,
      tailGainScale: 0,
      tailDurScale: 0,
      activeCount,
    };
  }

  state.lastShotTime = nowSec;
  state.recentTimes.push(nowSec);
  const idx = state.shotCounter++;

  const gainScale = Math.max(
    0.28,
    Math.min(1.0, 1 / Math.sqrt(1 + activeCount * 0.45 + Math.max(0, activeCount - 1) * 0.35))
  );
  const durScale = Math.max(0.42, 1 - activeCount * 0.11);
  const includeCrack = activeCount <= 1;
  const includeMech = activeCount <= 1 || (activeCount <= 3 && idx % 2 === 0);
  const includeTail = activeCount <= 1;
  const tailGainScale = activeCount === 0 ? 1.0 : 0.42;
  const tailDurScale = activeCount === 0 ? 1.0 : 0.55;

  return {
    shouldPlay: true,
    gainScale,
    durScale,
    includeCrack,
    includeMech,
    includeTail,
    tailGainScale,
    tailDurScale,
    activeCount,
  };
}

export function createExplosionAudioBudgetState(): ExplosionAudioBudgetState {
  return { recentTimes: [] };
}

export function evaluateExplosionAudioPlan(
  state: ExplosionAudioBudgetState,
  nowSec: number,
  desiredDebrisCount: number
): ExplosionAudioPlan {
  const windowSec = 0.45;
  if (state.recentTimes.length > 0 && nowSec < state.recentTimes[state.recentTimes.length - 1] - 0.05) {
    state.recentTimes.length = 0;
  }

  let writeIdx = 0;
  for (let i = 0; i < state.recentTimes.length; i++) {
    if (nowSec - state.recentTimes[i] <= windowSec) {
      state.recentTimes[writeIdx++] = state.recentTimes[i];
    }
  }
  state.recentTimes.length = writeIdx;

  const activeCount = state.recentTimes.length;
  state.recentTimes.push(nowSec);

  const gainScale = Math.max(0.36, Math.min(1.0, 1 / Math.sqrt(1 + activeCount * 0.65)));
  const durScale = Math.max(0.55, 1 - activeCount * 0.1);
  const debrisLimit = activeCount === 0 ? desiredDebrisCount : activeCount === 1 ? Math.min(2, desiredDebrisCount) : 0;
  const includeTail = activeCount <= 1;

  return {
    gainScale,
    debrisLimit,
    includeTail,
    durScale,
    activeCount,
  };
}

export function checkCooldownGate(lastTimeSec: number, nowSec: number, minIntervalSec: number): boolean {
  if (!Number.isFinite(nowSec) || nowSec < 0) return false;
  if (lastTimeSec < 0 || nowSec < lastTimeSec - 0.05) return true;
  return nowSec - lastTimeSec >= minIntervalSec;
}

export function computeMasterHeadroomScale(totalVoices: number): number {
  return Math.max(0.45, Math.min(1.0, 1 / Math.sqrt(1 + Math.max(0, totalVoices - 1) * 0.25)));
}

/**
 * Schedules audio slightly ahead of the active Web Audio render quantum (~8ms) so attack
 * ramps never get truncated into step-function clicks/jitter on Bluetooth latency budgets.
 */
export function computeLookaheadTime(currentTimeSec: number, leadSec = 0.008): number {
  const safeNow = Number.isFinite(currentTimeSec) && currentTimeSec >= 0 ? currentTimeSec : 0;
  const safeLead = Number.isFinite(leadSec) && leadSec > 0 ? leadSec : 0;
  return safeNow + safeLead;
}

export function computeBluetoothSafeRampEnd(
  startTimeSec: number,
  durationSec: number,
  minDurationSec = 0.014
): number {
  const safeDur = Number.isFinite(durationSec) ? Math.max(minDurationSec, durationSec) : minDurationSec;
  return startTimeSec + safeDur;
}

export function clampSafeAudioParam(val: number, fallback: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export type AudioVoicePriority = 'critical' | 'normal' | 'ambient';

export function canScheduleSfxVoice(
  activeVoices: number,
  maxVoices = 24,
  priority: AudioVoicePriority = 'normal'
): boolean {
  if (!Number.isFinite(activeVoices) || activeVoices < 0) return true;
  if (priority === 'critical') return activeVoices < maxVoices;
  if (priority === 'normal') return activeVoices < Math.max(1, Math.floor(maxVoices * 0.8));
  return activeVoices < Math.max(1, Math.floor(maxVoices * 0.6));
}
