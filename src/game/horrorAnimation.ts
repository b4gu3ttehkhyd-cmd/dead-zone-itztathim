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
  upperY: number;
  upperRoll: number;
  leftLegPitch: number;
  rightLegPitch: number;
  leftKneePitch: number;
  rightKneePitch: number;
  leftArmPitch: number;
  rightArmPitch: number;
  leftElbowPitch: number;
  rightElbowPitch: number;
  weaponPitch: number;
}

export function createEmptySurvivorPose(): SurvivorPoseOut {
  return {
    upperPitch: 0,
    upperY: 1.02,
    upperRoll: 0,
    leftLegPitch: 0,
    rightLegPitch: 0,
    leftKneePitch: 0,
    rightKneePitch: 0,
    leftArmPitch: -1.26,
    rightArmPitch: -1.25,
    leftElbowPitch: -0.25,
    rightElbowPitch: -0.2,
    weaponPitch: 0,
  };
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
  out: SurvivorPoseOut;
}): SurvivorPoseOut {
  const { walkPhase, isMoving, isSprinting, isReloading, downed, aimPitch, elapsed, recoilImpulse, out } = params;

  if (downed) {
    out.upperPitch = 0;
    out.upperY = 1.02;
    out.upperRoll = 0;
    out.leftLegPitch = 0;
    out.rightLegPitch = 0;
    out.leftKneePitch = 0.25;
    out.rightKneePitch = 0.18;
    out.leftArmPitch = -0.55;
    out.rightArmPitch = -0.45;
    out.leftElbowPitch = -0.4;
    out.rightElbowPitch = -0.35;
    out.weaponPitch = 0;
    return out;
  }

  const breathe = Math.sin(elapsed * 2.5);
  const sprintLean = isMoving && isSprinting ? 0.16 : isMoving ? 0.06 : 0;
  out.upperPitch = -aimPitch * 0.85 + sprintLean;
  out.upperY = 1.02 + (isMoving ? Math.abs(Math.sin(walkPhase)) * 0.028 : breathe * 0.011);
  out.upperRoll = isMoving ? Math.sin(walkPhase) * (isSprinting ? 0.045 : 0.022) : 0;

  if (isMoving) {
    const legAmp = isSprinting ? 0.78 : 0.56;
    const stride = Math.sin(walkPhase);
    const cosStride = Math.cos(walkPhase);
    out.leftLegPitch = stride * legAmp;
    out.rightLegPitch = -stride * legAmp;
    // Knee bends naturally backward (+X) during swing recovery
    out.leftKneePitch = Math.max(0.06, -cosStride * (isSprinting ? 0.92 : 0.65));
    out.rightKneePitch = Math.max(0.06, cosStride * (isSprinting ? 0.92 : 0.65));
  } else {
    out.leftLegPitch = 0;
    out.rightLegPitch = 0;
    out.leftKneePitch = 0.06;
    out.rightKneePitch = 0.06;
  }

  const recoil = Math.max(0, Math.min(1, recoilImpulse));
  if (isReloading) {
    out.leftArmPitch = -0.95 + Math.sin(elapsed * 9) * 0.14;
    out.rightArmPitch = -1.05;
    out.leftElbowPitch = -0.68;
    out.rightElbowPitch = -0.45;
    out.weaponPitch = 0.45;
  } else if (isMoving && isSprinting) {
    out.leftArmPitch = -1.08 + Math.sin(walkPhase) * 0.14;
    out.rightArmPitch = -1.05 - Math.sin(walkPhase) * 0.14;
    out.leftElbowPitch = -0.38;
    out.rightElbowPitch = -0.34;
    out.weaponPitch = 0.18;
  } else {
    out.leftArmPitch = -1.26 - recoil * 0.16 + breathe * 0.018;
    out.rightArmPitch = -1.25 - recoil * 0.22 + breathe * 0.015;
    out.leftElbowPitch = -0.22 - recoil * 0.1;
    out.rightElbowPitch = -0.18 - recoil * 0.14;
    out.weaponPitch = -recoil * 0.22;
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
