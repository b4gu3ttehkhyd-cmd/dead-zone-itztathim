import type { ZombieTypeKey } from './config';

export interface ZombiePoseOut {
  rootPitch: number;
  rootRoll: number;
  torsoPitch: number;
  torsoYaw: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  jawAngle: number;
  leftArmPitch: number;
  rightArmPitch: number;
  leftArmRoll: number;
  rightArmRoll: number;
  leftForearmPitch: number;
  rightForearmPitch: number;
  leftLegPitch: number;
  rightLegPitch: number;
  leftShinPitch: number;
  rightShinPitch: number;
}

export function createEmptyZombiePose(): ZombiePoseOut {
  return {
    rootPitch: 0,
    rootRoll: 0,
    torsoPitch: 0,
    torsoYaw: 0,
    headPitch: 0,
    headYaw: 0,
    headRoll: 0,
    jawAngle: 0,
    leftArmPitch: 0,
    rightArmPitch: 0,
    leftArmRoll: 0,
    rightArmRoll: 0,
    leftForearmPitch: 0,
    rightForearmPitch: 0,
    leftLegPitch: 0,
    rightLegPitch: 0,
    leftShinPitch: 0,
    rightShinPitch: 0,
  };
}

/**
 * Pure zero-allocation articulated horror gait, twitch, jaw-snap, and claw-slash
 * pose solver for all 9 undead archetypes.
 * Conventions (local +Z = facing forward, downward limbs along -Y):
 * - Negative arm/forearm X pitch raises/bends forward (+Z).
 * - Positive shin X pitch bends knee backward (-Z).
 * - Positive jaw X rotation opens lower jaw downward (-Y).
 */
export function computeZombieHorrorPose(
  typeKey: ZombieTypeKey,
  walkPhase: number,
  attackAnim: number,
  flinchTimer: number,
  entityId: number,
  isBoss: boolean,
  out: ZombiePoseOut
): ZombiePoseOut {
  const isSprinter = typeKey === 'sprinter';
  const isLeaper = typeKey === 'leaper';
  const isTank = typeKey === 'tank';
  const isNurse = typeKey === 'healer';
  const isSpitter = typeKey === 'spitter';

  const stride = Math.sin(walkPhase);
  const cosStride = Math.cos(walkPhase);
  const swipe = Math.sin(Math.max(0, Math.min(1, attackAnim)) * Math.PI);
  const flinch = Math.sin((Math.max(0, Math.min(0.24, flinchTimer)) / 0.24) * Math.PI);

  // Shamblers, nurses, spitters drag one damaged leg asymmetrically
  const hasLimp = !isSprinter && !isLeaper;
  const limpAsym = hasLimp ? 0.14 : 0;

  // Leg swing + natural backward knee flexion (+X)
  const legAmp = isSprinter || isLeaper ? 0.92 : isTank || isBoss ? 0.56 : 0.68;
  out.leftLegPitch = stride * legAmp;
  out.rightLegPitch = -stride * legAmp * (hasLimp ? 0.78 : 1.0) - limpAsym;

  const kneeFlexBase = isSprinter || isLeaper ? 0.92 : isTank || isBoss ? 0.45 : 0.62;
  out.leftShinPitch = Math.max(0.08, -cosStride * kneeFlexBase + (isLeaper ? 0.28 : 0.08));
  out.rightShinPitch = Math.max(0.08, cosStride * kneeFlexBase * (hasLimp ? 0.55 : 1.0) + (hasLimp ? 0.22 : 0.08));

  // Torso hunch + shoulder twist + visceral attack lunge
  const baseTorsoTilt = isLeaper ? 0.46 : isSprinter ? 0.4 : isTank ? 0.16 : isNurse ? 0.05 : isBoss ? 0.14 : 0.18;
  out.torsoPitch = baseTorsoTilt + Math.sin(walkPhase * 2) * 0.04 + swipe * 0.34 - flinch * 0.32;
  out.torsoYaw = stride * (isSprinter || isLeaper ? 0.2 : 0.13) + swipe * 0.18;

  // Root lean & heavy roll
  const forwardLean = isSprinter ? 0.12 : isLeaper ? 0.14 : 0.04;
  out.rootPitch = forwardLean + swipe * 0.16 - flinch * 0.22;
  out.rootRoll =
    Math.sin(walkPhase) * (isTank || isBoss ? 0.085 : hasLimp ? 0.065 : 0.035) + (hasLimp ? 0.045 : 0);

  // Erratic broken-neck head cock & sudden horror twitches
  const seed = entityId * 1.73;
  const glitchWave = Math.sin(walkPhase * 4.3 + seed) * Math.cos(walkPhase * 2.1 - seed * 0.5);
  const glitchSnap = glitchWave > 0.72 ? (glitchWave - 0.72) * 2.8 : 0;
  const cockSign = entityId % 2 === 0 ? 1 : -1;
  out.headPitch = -flinch * 0.52 + Math.sin(walkPhase * 0.7 + seed) * 0.11 - swipe * 0.22;
  out.headYaw = Math.sin(walkPhase * 0.45 + seed) * 0.16 + glitchSnap * 0.55 * cockSign;
  out.headRoll =
    cockSign * (isNurse ? 0.34 : isLeaper ? 0.24 : 0.16) +
    Math.sin(walkPhase * 0.8 + seed) * 0.1 +
    glitchSnap * 0.85 * cockSign;

  // Hinged jaw snapping / trembling & wide bite on melee slash or acid spit
  const jawTremor = Math.abs(Math.sin(walkPhase * 2.2 + seed)) * 0.2;
  out.jawAngle = 0.12 + jawTremor + swipe * 0.58 + flinch * 0.32 + (isSpitter ? 0.18 : 0);

  // Articulated arms & crooked clawed forearms
  const baseArmPitch = isSprinter ? -1.42 : isLeaper ? -1.48 : isTank || isBoss ? -1.06 : -1.24;
  const armSwing = Math.sin(walkPhase * 0.9) * (isSprinter || isLeaper ? 0.36 : 0.22);
  if (isNurse) {
    // Ward Nurse holds bloodied surgical bonesaw cocked higher in right hand
    out.leftArmPitch = -1.12 + armSwing * 0.8 - swipe * 0.9;
    out.rightArmPitch = -1.48 - armSwing * 0.4 - swipe * 1.25;
  } else {
    out.leftArmPitch = baseArmPitch + armSwing - swipe * 0.98 + flinch * 0.28;
    out.rightArmPitch = baseArmPitch - armSwing - swipe * 1.18 + flinch * 0.28;
  }
  out.leftArmRoll = -0.14 - Math.sin(walkPhase * 0.6) * 0.06 - swipe * 0.18;
  out.rightArmRoll = 0.14 + Math.sin(walkPhase * 0.6) * 0.06 + swipe * 0.18;

  // Elbow curl inward/upward (-X bends forearm forward/up toward +Z)
  const baseForearmCurl = isSprinter || isLeaper ? -0.78 : isTank || isBoss ? -0.62 : -0.52;
  out.leftForearmPitch = baseForearmCurl - Math.abs(stride) * 0.14 - swipe * 0.45;
  out.rightForearmPitch = baseForearmCurl - Math.abs(cosStride) * 0.14 - swipe * 0.55;

  return out;
}

export interface SurvivorPoseOut {
  upperPitch: number;
  upperYaw: number;
  upperY: number;
  upperRoll: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  leftLegPitch: number;
  rightLegPitch: number;
  leftKneePitch: number;
  rightKneePitch: number;
  leftArmPitch: number;
  rightArmPitch: number;
  leftArmRoll: number;
  rightArmRoll: number;
  leftElbowPitch: number;
  rightElbowPitch: number;
  weaponPitch: number;
  weaponYaw: number;
  weaponRoll: number;
  weaponOffsetZ: number;
}

export function createEmptySurvivorPose(): SurvivorPoseOut {
  return {
    upperPitch: 0,
    upperYaw: 0,
    upperY: 1.02,
    upperRoll: 0,
    headPitch: 0,
    headYaw: 0,
    headRoll: 0,
    leftLegPitch: 0,
    rightLegPitch: 0,
    leftKneePitch: 0,
    rightKneePitch: 0,
    leftArmPitch: -1.26,
    rightArmPitch: -1.25,
    leftArmRoll: 0,
    rightArmRoll: 0,
    leftElbowPitch: -0.25,
    rightElbowPitch: -0.2,
    weaponPitch: 0,
    weaponYaw: 0,
    weaponRoll: 0,
    weaponOffsetZ: 0,
  };
}

export interface RunningCameraShakeOut {
  offsetX: number;
  offsetY: number;
  pitchKick: number;
  rollRock: number;
  fovPulse: number;
}

export function createEmptyRunningCameraShake(): RunningCameraShakeOut {
  return {
    offsetX: 0,
    offsetY: 0,
    pitchKick: 0,
    rollRock: 0,
    fovPulse: 0,
  };
}

/**
 * Computes physical survival-horror running & walking camera shake synced to the player's
 * stride phase: heavy boot-strike downward thuds, lateral weight shift, pitch nod, shoulder roll,
 * handheld sprint grit tremor, and wounded breathing sway.
 */
export function computeRunningCameraShake(params: {
  walkPhase: number;
  isMoving: boolean;
  isSprinting: boolean;
  onGround: boolean;
  isAds: boolean;
  downed: boolean;
  strafeInput: number;
  velY: number;
  hpRatio: number;
  hitFlinch: number;
  elapsed: number;
  out: RunningCameraShakeOut;
}): RunningCameraShakeOut {
  const {
    walkPhase,
    isMoving,
    isSprinting,
    onGround,
    isAds,
    downed,
    strafeInput,
    velY,
    hpRatio,
    hitFlinch,
    elapsed,
    out,
  } = params;

  const strafe = Math.max(-1, Math.min(1, strafeInput));
  const flinch = Math.max(0, Math.min(1, hitFlinch));
  const injured = hpRatio < 0.4 ? Math.min(1, (0.4 - hpRatio) / 0.4) : 0;

  let offsetX = 0;
  let offsetY = 0;
  let pitchKick = 0;
  let rollRock = 0;
  let fovPulse = 0;

  if (isMoving && onGround && !downed) {
    const s = Math.sin(walkPhase);
    const c = Math.cos(walkPhase);
    const smoothBob = -Math.cos(walkPhase * 2);

    if (isSprinting && !isAds) {
      // Smooth, lighter sinusoidal sprint sway with zero high-frequency jitter
      offsetX = c * 0.026;
      offsetY = smoothBob * 0.036;
      pitchKick = smoothBob * 0.011;
      rollRock = s * 0.016 - strafe * 0.02;
      fovPulse = 1.4;
    } else {
      const adsScale = isAds ? 0.2 : 1.0;
      offsetX = c * 0.011 * adsScale;
      offsetY = smoothBob * 0.014 * adsScale;
      pitchKick = smoothBob * 0.004 * adsScale;
      rollRock = s * 0.006 * adsScale - strafe * (isAds ? 0.007 : 0.015);
    }
  } else if (!downed) {
    // Idle breathing + airborne tilt + strafe banking
    const breathFreq = 2.1 + injured * 2.0;
    const breathAmp = (isAds ? 0.0025 : 0.008) * (1 + injured * 1.25);
    offsetY = Math.sin(elapsed * breathFreq) * breathAmp;
    offsetX = Math.cos(elapsed * breathFreq * 0.5) * breathAmp * 0.55;
    rollRock = -strafe * (isAds ? 0.007 : 0.016) + injured * Math.sin(elapsed * 1.5) * 0.01;
    if (!onGround) {
      pitchKick = Math.max(-0.028, Math.min(0.028, velY * 0.0022));
    }
  }

  // Smooth damage hit-flinch reaction
  if (flinch > 0.01) {
    pitchKick += flinch * 0.036;
    rollRock += Math.sin(elapsed * 18) * flinch * 0.035;
    offsetY -= flinch * 0.022;
  }

  out.offsetX = offsetX;
  out.offsetY = offsetY;
  out.pitchKick = pitchKick;
  out.rollRock = rollRock;
  out.fovPulse = fovPulse;
  return out;
}

/**
 * Pure zero-allocation humanoid pose solver for Player (3rd person), Admin Inquisitor,
 * Remote Squadmates, and AI Squadmate NPC.
 */
export function computeSurvivorRigPose(params: {
  walkPhase: number;
  isMoving: boolean;
  isSprinting: boolean;
  isReloading: boolean;
  downed: boolean;
  aimPitch: number;
  elapsed: number;
  recoilImpulse: number;
  reloadProgress?: number;
  isAds?: boolean;
  isAirborne?: boolean;
  meleeAnim?: number;
  strafeInput?: number;
  forwardInput?: number;
  velY?: number;
  landingDip?: number;
  hitFlinch?: number;
  hpRatio?: number;
  throwAnim?: number;
  equipAnim?: number;
  out: SurvivorPoseOut;
}): SurvivorPoseOut {
  const {
    walkPhase,
    isMoving,
    isSprinting,
    isReloading,
    downed,
    aimPitch,
    elapsed,
    recoilImpulse,
    reloadProgress,
    isAds = false,
    isAirborne = false,
    meleeAnim = 0,
    strafeInput = 0,
    forwardInput = 1,
    velY = 0,
    landingDip = 0,
    hitFlinch = 0,
    hpRatio = 1,
    throwAnim = 0,
    equipAnim = 0,
    out,
  } = params;

  if (downed) {
    const gasp = Math.sin(elapsed * 2.6);
    out.upperPitch = 0.04 + gasp * 0.025;
    out.upperYaw = 0;
    out.upperY = 1.02;
    out.upperRoll = 0.04;
    out.headPitch = 0.24 + gasp * 0.05;
    out.headYaw = Math.sin(elapsed * 0.9) * 0.12;
    out.headRoll = 0.16;
    out.leftLegPitch = 0.12;
    out.rightLegPitch = -0.08;
    out.leftKneePitch = 0.34;
    out.rightKneePitch = 0.22;
    out.leftArmPitch = -0.58 + gasp * 0.05;
    out.rightArmPitch = -0.46 - gasp * 0.04;
    out.leftArmRoll = 0.16;
    out.rightArmRoll = -0.14;
    out.leftElbowPitch = -0.44;
    out.rightElbowPitch = -0.38;
    out.weaponPitch = 0;
    out.weaponYaw = 0;
    out.weaponRoll = 0;
    out.weaponOffsetZ = 0;
    return out;
  }

  const injured = hpRatio < 0.4 ? Math.min(1, (0.4 - hpRatio) / 0.4) : 0;
  const breathe = Math.sin(elapsed * (2.5 + injured * 2.2));
  const stride = Math.sin(walkPhase);
  const cosStride = Math.cos(walkPhase);
  const stepImpact = Math.pow(Math.max(0, 1 - Math.abs(stride)), 3);
  const recoil = Math.max(0, Math.min(1, recoilImpulse));
  const strafe = Math.max(-1, Math.min(1, strafeInput));
  const backpedal = isMoving && forwardInput < -0.25 && !isSprinting;
  const landComp = Math.max(0, Math.min(0.28, landingDip));
  const melee = Math.max(0, Math.min(1, meleeAnim));
  const meleeSin = melee > 0.01 ? Math.sin(melee * Math.PI) : 0;
  const flinch = Math.max(0, Math.min(1, hitFlinch));
  const throwSin = throwAnim > 0.01 ? Math.sin(Math.min(1, throwAnim) * Math.PI) : 0;
  const eqSmooth = Math.max(0, Math.min(1, equipAnim));
  const eqCurve = eqSmooth * eqSmooth;

  // Torso posture: aggressive athletic sprint drive, backpedal brace, counter-twist, strafe bank, wounded hunch & hit flinch
  const sprintLean =
    isMoving && isSprinting && !isAds
      ? 0.28 + stepImpact * 0.06
      : backpedal
        ? -0.06
        : isMoving
          ? isAds
            ? 0.05
            : 0.1
          : isAds
            ? 0.04
            : 0;
  out.upperPitch =
    -aimPitch * 0.85 +
    sprintLean +
    injured * 0.12 +
    landComp * 0.65 -
    recoil * 0.085 -
    flinch * 0.26 +
    meleeSin * 0.22 -
    throwSin * 0.14;
  out.upperYaw =
    (isMoving && !isAirborne ? -stride * (isSprinting ? 0.24 : isAds ? 0.055 : 0.11) : 0) -
    (isAds ? 0.09 : 0.04) +
    meleeSin * 0.46 -
    throwSin * 0.34 +
    flinch * 0.18;
  out.upperY =
    1.02 -
    landComp * 0.48 -
    injured * 0.03 +
    (isAirborne
      ? Math.max(-0.04, Math.min(0.06, velY * 0.008))
      : isMoving
        ? Math.abs(stride) * (isSprinting ? 0.056 : 0.03) - (isSprinting ? stepImpact * 0.028 : 0)
        : breathe * (isAds ? 0.005 : 0.014 + injured * 0.012));
  out.upperRoll =
    (isMoving && !isAirborne ? stride * (isSprinting ? 0.095 : 0.038) : 0) -
    strafe * (isSprinting ? 0.115 : isAds ? 0.04 : 0.072) -
    meleeSin * 0.16 +
    injured * 0.055 +
    flinch * 0.14;

  // Expressive head tracking: exertion bob during sprint, wary perimeter scan, ADS cheek-weld, reload glance & hit flinch
  if (flinch > 0.18) {
    out.headPitch = -flinch * 0.36;
    out.headYaw = flinch * 0.26;
    out.headRoll = -flinch * 0.22;
  } else if (isReloading) {
    out.headPitch = 0.26 - aimPitch * 0.12;
    out.headYaw = 0.16;
    out.headRoll = 0.1;
  } else if (meleeSin > 0.05) {
    out.headPitch = 0.08;
    out.headYaw = -meleeSin * 0.28;
    out.headRoll = -meleeSin * 0.12;
  } else if (isAds) {
    out.headPitch = 0.06 - aimPitch * 0.18 - recoil * 0.09;
    out.headYaw = 0.06;
    out.headRoll = 0.13;
  } else if (isMoving && isSprinting) {
    out.headPitch = -0.12 - aimPitch * 0.14 + stepImpact * 0.11;
    out.headYaw = stride * 0.1 + strafe * 0.14;
    out.headRoll = -stride * 0.05 - strafe * 0.08;
  } else {
    const scanYaw =
      isMoving || recoil > 0.05
        ? strafe * 0.1
        : Math.sin(elapsed * 0.85) * 0.13 + Math.sin(elapsed * 0.37) * 0.06;
    out.headPitch = -aimPitch * 0.16 + breathe * (0.022 + injured * 0.025) - recoil * 0.11;
    out.headYaw = scanYaw;
    out.headRoll = -strafe * 0.055 + Math.sin(elapsed * 0.65) * 0.025 + injured * 0.06;
  }

  // Lower body: velocity-aware jump launch / fall brace, high-drive sprint knees, backpedal stride & landing squat
  if (isAirborne) {
    if (velY > 1.8) {
      // Explosive upward jump push-off
      out.leftLegPitch = -0.44;
      out.rightLegPitch = 0.36;
      out.leftKneePitch = 0.68;
      out.rightKneePitch = 0.22;
    } else {
      // Mid-air tuck & falling impact brace
      out.leftLegPitch = -0.32;
      out.rightLegPitch = 0.22;
      out.leftKneePitch = 0.94;
      out.rightKneePitch = 0.66;
    }
  } else if (isMoving) {
    const legAmp = isSprinting ? 0.98 : backpedal ? 0.48 : isAds ? 0.46 : 0.64;
    out.leftLegPitch = stride * legAmp;
    out.rightLegPitch = -stride * legAmp;
    // Knee bends naturally backward (+X) during swing recovery
    const kneeFlex = isSprinting ? 1.18 : backpedal ? 0.56 : isAds ? 0.52 : 0.76;
    out.leftKneePitch = Math.max(0.08, -cosStride * kneeFlex + landComp * 1.25);
    out.rightKneePitch = Math.max(0.08, cosStride * kneeFlex + landComp * 1.25);
  } else {
    out.leftLegPitch = -0.06 - landComp * 0.65;
    out.rightLegPitch = 0.06 - landComp * 0.52;
    out.leftKneePitch = 0.09 + landComp * 1.65 + injured * 0.1;
    out.rightKneePitch = 0.09 + landComp * 1.65 + injured * 0.1;
  }

  // Upper body combat arms & weapon handling
  if (meleeSin > 0.02) {
    // Aggressive cross-body rifle-butt shove
    out.leftArmPitch = -1.24 - meleeSin * 0.36;
    out.rightArmPitch = -1.2 - meleeSin * 0.46;
    out.leftArmRoll = 0.12 + meleeSin * 0.38;
    out.rightArmRoll = -0.08 + meleeSin * 0.32;
    out.leftElbowPitch = -0.28 - meleeSin * 0.4;
    out.rightElbowPitch = -0.24 - meleeSin * 0.26;
    out.weaponPitch = -meleeSin * 0.2;
    out.weaponYaw = meleeSin * 0.78;
    out.weaponRoll = meleeSin * 0.52;
    out.weaponOffsetZ = meleeSin * 0.24;
  } else if (throwSin > 0.02) {
    // Overhand grenade wind-up and whip-throw with off-hand while right hand controls rifle
    const throwPhase = Math.max(0, Math.min(1, throwAnim));
    const windup = throwPhase > 0.48 ? (throwPhase - 0.48) / 0.52 : 0;
    const follow = throwPhase <= 0.48 ? 1 - throwPhase / 0.48 : 0;
    out.leftArmPitch = -1.2 - windup * 1.35 + follow * 0.85;
    out.rightArmPitch = -1.02;
    out.leftArmRoll = -0.35 * throwSin;
    out.rightArmRoll = -0.12;
    out.leftElbowPitch = -0.35 - windup * 0.75 + follow * 0.2;
    out.rightElbowPitch = -0.4;
    out.weaponPitch = 0.32 * throwSin;
    out.weaponYaw = -0.18 * throwSin;
    out.weaponRoll = -0.22 * throwSin;
    out.weaponOffsetZ = -0.06 * throwSin;
  } else if (isReloading) {
    if (reloadProgress === undefined) {
      // Preserve deterministic fallback reload pose when progress isn't tracked
      out.leftArmPitch = -0.95 + Math.sin(elapsed * 9) * 0.14;
      out.rightArmPitch = -1.05;
      out.leftArmRoll = 0.16;
      out.rightArmRoll = -0.08;
      out.leftElbowPitch = -0.68;
      out.rightElbowPitch = -0.45;
      out.weaponPitch = 0.45;
      out.weaponYaw = 0.18;
      out.weaponRoll = 0.34;
      out.weaponOffsetZ = -0.04;
    } else {
      // Full 3-stage tactical reload: cant & drop mag -> draw from chest rig & seat -> rack bolt
      const p = Math.max(0, Math.min(1, reloadProgress));
      if (p < 0.28) {
        const k = p / 0.28;
        out.leftArmPitch = -1.22 + 0.52 * k;
        out.rightArmPitch = -1.22 + 0.16 * k;
        out.leftArmRoll = 0.22 * k;
        out.rightArmRoll = -0.1 * k;
        out.leftElbowPitch = -0.24 - 0.56 * k;
        out.rightElbowPitch = -0.2 - 0.28 * k;
        out.weaponPitch = 0.42 * k;
        out.weaponYaw = 0.24 * k;
        out.weaponRoll = 0.44 * k;
        out.weaponOffsetZ = -0.05 * k;
      } else if (p < 0.74) {
        const stageT = (p - 0.28) / 0.46;
        const magDip = Math.sin(stageT * Math.PI);
        const seatPulse = Math.sin(stageT * Math.PI * 2) * 0.05;
        out.leftArmPitch = -0.7 + magDip * 0.34;
        out.rightArmPitch = -1.06;
        out.leftArmRoll = 0.26 - magDip * 0.14;
        out.rightArmRoll = -0.1;
        out.leftElbowPitch = -0.82 - magDip * 0.28;
        out.rightElbowPitch = -0.48 + seatPulse;
        out.weaponPitch = 0.42 + seatPulse * 1.4;
        out.weaponYaw = 0.24;
        out.weaponRoll = 0.46;
        out.weaponOffsetZ = -0.05 + seatPulse * 0.3;
      } else {
        const k = 1 - (p - 0.74) / 0.26;
        const rackWave = Math.sin(((p - 0.74) / 0.26) * Math.PI);
        out.leftArmPitch = -1.22 + 0.18 * k - rackWave * 0.16;
        out.rightArmPitch = -1.22 + 0.14 * k;
        out.leftArmRoll = 0.18 * k + rackWave * 0.18;
        out.rightArmRoll = -0.08 * k;
        out.leftElbowPitch = -0.24 - 0.42 * k - rackWave * 0.24;
        out.rightElbowPitch = -0.2 - 0.22 * k;
        out.weaponPitch = 0.42 * k - rackWave * 0.1;
        out.weaponYaw = 0.24 * k;
        out.weaponRoll = 0.42 * k;
        out.weaponOffsetZ = -0.05 * k - rackWave * 0.06;
      }
    }
  } else if (isMoving && isSprinting && !isAds) {
    // High-energy cross-chest tactical sprint pump synced to running strides
    out.leftArmPitch = -0.98 + stride * 0.3;
    out.rightArmPitch = -0.94 - stride * 0.3;
    out.leftArmRoll = 0.28 + cosStride * 0.06;
    out.rightArmRoll = -0.2 - cosStride * 0.06;
    out.leftElbowPitch = -0.54 - Math.abs(stride) * 0.16;
    out.rightElbowPitch = -0.46 - Math.abs(stride) * 0.16;
    out.weaponPitch = 0.24 + Math.abs(stride) * 0.08 - stepImpact * 0.06;
    out.weaponYaw = 0.44 + stride * 0.12;
    out.weaponRoll = 0.28 + cosStride * 0.09 - strafe * 0.1;
    out.weaponOffsetZ = -0.05 + Math.abs(stride) * 0.03;
  } else if (isAds) {
    // Tightly shouldered ADS cheek-weld stance with crisp recoil control
    out.leftArmPitch = -1.34 - recoil * 0.14 + breathe * 0.008;
    out.rightArmPitch = -1.33 - recoil * 0.18 + breathe * 0.006;
    out.leftArmRoll = 0.14;
    out.rightArmRoll = -0.11;
    out.leftElbowPitch = -0.32 - recoil * 0.09;
    out.rightElbowPitch = -0.28 - recoil * 0.12;
    out.weaponPitch = -recoil * 0.18 - eqCurve * 0.42;
    out.weaponYaw = 0.05;
    out.weaponRoll = -strafe * 0.03 + recoil * 0.045;
    out.weaponOffsetZ = -0.04 - recoil * 0.08;
  } else {
    // Ready combat grip with breathing sway, equip raise, strafe cant, airborne balance & hit flinch
    out.leftArmPitch = -1.26 - recoil * 0.2 + breathe * (0.022 + injured * 0.025) + (isAirborne ? 0.16 : 0) + eqCurve * 0.32 + flinch * 0.18;
    out.rightArmPitch = -1.25 - recoil * 0.26 + breathe * (0.018 + injured * 0.022) + (isAirborne ? 0.14 : 0) + eqCurve * 0.34 + flinch * 0.2;
    out.leftArmRoll = 0.08 - (isAirborne ? 0.14 : 0) + flinch * 0.12;
    out.rightArmRoll = -0.07 + (isAirborne ? 0.14 : 0) - flinch * 0.12;
    out.leftElbowPitch = -0.22 - recoil * 0.14 - eqCurve * 0.25;
    out.rightElbowPitch = -0.18 - recoil * 0.18 - eqCurve * 0.25;
    out.weaponPitch = -recoil * 0.26 + eqCurve * 0.48 - flinch * 0.2;
    out.weaponYaw = -strafe * 0.07 + (isMoving ? -stride * 0.04 : 0);
    out.weaponRoll = -strafe * 0.08 + recoil * 0.07 + eqCurve * 0.24 + flinch * 0.18;
    out.weaponOffsetZ = -recoil * 0.11 - eqCurve * 0.08;
  }

  return out;
}

const BLOOD_PALETTE = [0x8a0f14, 0xb81d22, 0x520608] as const;

/**
 * Selects realistic arterial crimson and coagulated dark blood particle colors.
 */
export function selectBloodParticleHex(sampleIndex: number, isHeadshot = false): number {
  if (isHeadshot && sampleIndex % 3 === 0) return BLOOD_PALETTE[1];
  return BLOOD_PALETTE[Math.abs(sampleIndex) % BLOOD_PALETTE.length];
}
