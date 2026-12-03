export interface RecoilState {
  pendingPitch: number;
  pendingYaw: number;
  recoverPitch: number;
  recoverYaw: number;
  sustained: number;
  recoverDelay: number;
  lastYawSign: -1 | 1;
  sameDirStreak: number;
  viewModelYaw: number;
}

export interface ShotRecoilParams {
  recoilPitch: number;
  recoilYaw: number;
  isAds: boolean;
  power?: number;
  random?: () => number;
}

export interface RecoilImpulseResult {
  pitchImpulse: number;
  yawImpulse: number;
}

export interface RecoilStepResult {
  pitchDelta: number;
  yawDelta: number;
}

export function createEmptyRecoilState(): RecoilState {
  return {
    pendingPitch: 0,
    pendingYaw: 0,
    recoverPitch: 0,
    recoverYaw: 0,
    sustained: 0,
    recoverDelay: 0,
    lastYawSign: 1,
    sameDirStreak: 0,
    viewModelYaw: 0,
  };
}

export function resetRecoilState(state: RecoilState): void {
  state.pendingPitch = 0;
  state.pendingYaw = 0;
  state.recoverPitch = 0;
  state.recoverYaw = 0;
  state.sustained = 0;
  state.recoverDelay = 0;
  state.sameDirStreak = 0;
  state.viewModelYaw = 0;
}

/**
 * Computes per-shot vertical (pitch) and horizontal (yaw) recoil impulses.
 * Positive pitchImpulse kicks aim upward; yawImpulse kicks aim left (+) or right (-).
 */
export function applyShotRecoilImpulse(state: RecoilState, params: ShotRecoilParams): RecoilImpulseResult {
  const rand = params.random ?? Math.random;
  const power = params.power ?? 1.0;

  state.sustained = Math.min(1, state.sustained + 0.14);

  const adsVertMult = params.isAds ? 0.72 : 1.0;
  const adsHorizMult = params.isAds ? 0.68 : 1.0;
  const sustainedVertMult = 1 + state.sustained * 0.62;
  const sustainedHorizMult = 1 + state.sustained * 0.75;

  const vertJitter = 0.92 + rand() * 0.16;
  const pitchImpulse = Math.max(0, params.recoilPitch) * power * adsVertMult * sustainedVertMult * vertJitter;

  // Bias horizontal recoil toward alternating after consecutive pulls in the same direction
  const flipChance = state.sameDirStreak >= 2 ? 0.85 : 0.62;
  const nextSign: -1 | 1 = rand() < flipChance ? (state.lastYawSign === 1 ? -1 : 1) : state.lastYawSign;
  if (nextSign === state.lastYawSign) {
    state.sameDirStreak += 1;
  } else {
    state.lastYawSign = nextSign;
    state.sameDirStreak = 1;
  }

  const horizJitter = 0.55 + rand() * 0.7;
  const yawImpulse = nextSign * Math.max(0, params.recoilYaw) * power * adsHorizMult * sustainedHorizMult * horizJitter;

  state.pendingPitch += pitchImpulse;
  state.pendingYaw += yawImpulse;
  state.recoverPitch += pitchImpulse * 0.45;
  state.recoverYaw += yawImpulse * 0.4;
  state.recoverDelay = 0.085;
  state.viewModelYaw = Math.max(-0.18, Math.min(0.18, state.viewModelYaw + yawImpulse * 2.8));

  return { pitchImpulse, yawImpulse };
}

/**
 * Cancels pending spring-back recovery when the player manually pulls down or counter-steers
 * so manual recoil control never causes over-compensation dip.
 */
export function notifyManualRecoilCompensation(
  state: RecoilState,
  playerPitchDelta: number,
  playerYawDelta: number
): void {
  if (playerPitchDelta < 0 && state.recoverPitch > 0) {
    state.recoverPitch = Math.max(0, state.recoverPitch + playerPitchDelta);
  }
  if (state.recoverYaw > 0 && playerYawDelta < 0) {
    state.recoverYaw = Math.max(0, state.recoverYaw + playerYawDelta);
  } else if (state.recoverYaw < 0 && playerYawDelta > 0) {
    state.recoverYaw = Math.min(0, state.recoverYaw + playerYawDelta);
  }
}

/**
 * Advances recoil kick application, spring recovery, sustained spray decay, and viewmodel horizontal sway.
 */
export function stepRecoilState(state: RecoilState, dt: number, isFiring: boolean): RecoilStepResult {
  if (dt <= 0) {
    return { pitchDelta: 0, yawDelta: 0 };
  }

  const kickAlpha = 1 - Math.exp(-34 * dt);
  const applyPitch = Math.abs(state.pendingPitch) < 1e-6 ? state.pendingPitch : state.pendingPitch * kickAlpha;
  const applyYaw = Math.abs(state.pendingYaw) < 1e-6 ? state.pendingYaw : state.pendingYaw * kickAlpha;
  state.pendingPitch -= applyPitch;
  state.pendingYaw -= applyYaw;

  if (state.recoverDelay > 0) {
    state.recoverDelay = Math.max(0, state.recoverDelay - dt);
  }

  let recPitchStep = 0;
  let recYawStep = 0;
  if (state.recoverDelay <= 0) {
    const recRate = isFiring ? 3.5 : 9.5;
    const recAlpha = 1 - Math.exp(-recRate * dt);
    recPitchStep = Math.abs(state.recoverPitch) < 1e-6 ? state.recoverPitch : state.recoverPitch * recAlpha;
    recYawStep = Math.abs(state.recoverYaw) < 1e-6 ? state.recoverYaw : state.recoverYaw * recAlpha;
    state.recoverPitch -= recPitchStep;
    state.recoverYaw -= recYawStep;
  }

  if (!isFiring) {
    state.sustained = Math.max(0, state.sustained - dt * 2.4);
  }

  state.viewModelYaw *= Math.exp(-14 * dt);
  if (Math.abs(state.viewModelYaw) < 1e-5) {
    state.viewModelYaw = 0;
  }

  return {
    pitchDelta: applyPitch - recPitchStep,
    yawDelta: applyYaw - recYawStep,
  };
}
