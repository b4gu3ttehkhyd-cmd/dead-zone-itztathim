export interface RecoilState {
  pendingPitch: number;
  pendingYaw: number;
  recoverPitch: number;
  recoverYaw: number;
  sustained: number;
  yawBias: number;
  recoverHoldTimer: number;
  viewYawKick: number;
}

export interface RecoilImpulseOptions {
  recoilPitch: number;
  recoilYaw: number;
  isAds: boolean;
  power?: number;
  random?: () => number;
}

export interface RecoilImpulseResult {
  pitchKick: number;
  yawKick: number;
}

export interface RecoilStepResult {
  deltaPitch: number;
  deltaYaw: number;
}

export function createRecoilState(): RecoilState {
  return {
    pendingPitch: 0,
    pendingYaw: 0,
    recoverPitch: 0,
    recoverYaw: 0,
    sustained: 0,
    yawBias: 1,
    recoverHoldTimer: 0,
    viewYawKick: 0,
  };
}

export function resetRecoilState(state: RecoilState): void {
  state.pendingPitch = 0;
  state.pendingYaw = 0;
  state.recoverPitch = 0;
  state.recoverYaw = 0;
  state.sustained = 0;
  state.yawBias = 1;
  state.recoverHoldTimer = 0;
  state.viewYawKick = 0;
}

export function addRecoilImpulse(state: RecoilState, opts: RecoilImpulseOptions): RecoilImpulseResult {
  const rand = opts.random ?? Math.random;
  const power = Math.max(0, opts.power ?? 1);
  const safePitch = Math.max(0, opts.recoilPitch);
  const safeYaw = Math.max(0, opts.recoilYaw);

  state.sustained = Math.min(1, state.sustained + 0.14);

  const adsPitchMult = opts.isAds ? 0.74 : 1.0;
  const adsYawMult = opts.isAds ? 0.68 : 1.0;

  const pitchJitter = 0.9 + rand() * 0.2;
  const pitchKick = safePitch * power * adsPitchMult * (1 + state.sustained * 0.45) * pitchJitter;

  if (state.yawBias === 0) {
    state.yawBias = rand() < 0.5 ? -1 : 1;
  } else if (rand() < 0.65) {
    state.yawBias = -state.yawBias;
  }

  const yawScale = 0.65 + rand() * 0.7;
  const yawKick = state.yawBias * safeYaw * power * adsYawMult * (1 + state.sustained * 0.55) * yawScale;

  state.pendingPitch += pitchKick;
  state.pendingYaw += yawKick;
  state.recoverHoldTimer = 0.135;
  state.viewYawKick = Math.max(-0.14, Math.min(0.14, state.viewYawKick + yawKick * 1.15));

  return { pitchKick, yawKick };
}

export function compensateRecoil(state: RecoilState, manualDeltaPitch: number, manualDeltaYaw: number): void {
  if (manualDeltaPitch < 0 && state.recoverPitch > 0) {
    state.recoverPitch = Math.max(0, state.recoverPitch + manualDeltaPitch);
  }
  if (state.recoverYaw > 0 && manualDeltaYaw < 0) {
    state.recoverYaw = Math.max(0, state.recoverYaw + manualDeltaYaw);
  } else if (state.recoverYaw < 0 && manualDeltaYaw > 0) {
    state.recoverYaw = Math.min(0, state.recoverYaw + manualDeltaYaw);
  }
}

export function stepRecoil(state: RecoilState, dt: number, isFiring: boolean): RecoilStepResult {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  if (safeDt === 0) {
    return { deltaPitch: 0, deltaYaw: 0 };
  }

  const kickFrac = 1 - Math.exp(-38 * safeDt);
  const applyPitch = state.pendingPitch * kickFrac;
  const applyYaw = state.pendingYaw * kickFrac;

  state.pendingPitch -= applyPitch;
  state.pendingYaw -= applyYaw;
  if (Math.abs(state.pendingPitch) < 1e-6) state.pendingPitch = 0;
  if (Math.abs(state.pendingYaw) < 1e-6) state.pendingYaw = 0;

  state.recoverPitch += applyPitch * 0.62;
  state.recoverYaw += applyYaw * 0.7;

  state.recoverHoldTimer = Math.max(0, state.recoverHoldTimer - safeDt);
  state.viewYawKick *= Math.exp(-16 * safeDt);
  if (Math.abs(state.viewYawKick) < 1e-5) state.viewYawKick = 0;

  if (!isFiring && state.recoverHoldTimer <= 0) {
    state.sustained = Math.max(0, state.sustained - safeDt * 2.4);
  }

  let recPitch = 0;
  let recYaw = 0;
  if (state.recoverHoldTimer <= 0) {
    const recFrac = 1 - Math.exp(-8.5 * safeDt);
    recPitch = state.recoverPitch * recFrac;
    recYaw = state.recoverYaw * recFrac;
    state.recoverPitch -= recPitch;
    state.recoverYaw -= recYaw;
    if (Math.abs(state.recoverPitch) < 1e-6) state.recoverPitch = 0;
    if (Math.abs(state.recoverYaw) < 1e-6) state.recoverYaw = 0;
  }

  return {
    deltaPitch: applyPitch - recPitch,
    deltaYaw: applyYaw - recYaw,
  };
}
