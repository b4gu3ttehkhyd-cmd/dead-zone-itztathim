// Far-LOD helpers (Chromebook): pure functions so they can be unit-tested headless.
// Fog culling hysteresis: hide past 62m, show again under 54m.
export function zombieFogVisible(currentVisible: boolean, camDistSq: number, isBoss: boolean, hideDist = 62): boolean {
  if (isBoss) return true;
  const showDist = hideDist - 8;
  if (currentVisible && camDistSq > hideDist * hideDist) return false;
  if (!currentVisible && camDistSq < showDist * showDist) return true;
  return currentVisible;
}

// Pose update tier: full <=22m, 1/2 frames 22-40m, 1/4 frames >40m.
// Culled (invisible) zombies skip pose entirely; walkPhase still advances in engine.
export function zombiePoseDue(params: {
  id: number;
  simTick: number;
  camDistSq: number;
  isBoss: boolean;
  visible: boolean;
  attackAnim: number;
  flinchTimer: number;
  screamTimer: number;
}): boolean {
  if (!params.visible && !params.isBoss) return false;
  if (params.camDistSq <= 484 || params.isBoss || params.attackAnim > 0 || params.flinchTimer > 0 || params.screamTimer > 0) return true;
  return params.camDistSq <= 1600
    ? ((params.id + params.simTick) & 1) === 0
    : ((params.id + params.simTick) & 3) === 0;
}
