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
  landingDip?: number;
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
    landingDip = 0,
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

  const breathe = Math.sin(elapsed * 2.5);
  const stride = Math.sin(walkPhase);
  const cosStride = Math.cos(walkPhase);
  const recoil = Math.max(0, Math.min(1, recoilImpulse));
  const strafe = Math.max(-1, Math.min(1, strafeInput));
  const landComp = Math.max(0, Math.min(0.24, landingDip));
  const melee = Math.max(0, Math.min(1, meleeAnim));
  const meleeSin = melee > 0.01 ? Math.sin(melee * Math.PI) : 0;

  // Torso posture: athletic combat stance, counter-twist on stride, strafe banking, landing compression & melee follow-through
  const sprintLean = isMoving && isSprinting && !isAds ? 0.18 : isMoving ? (isAds ? 0.04 : 0.07) : isAds ? 0.03 : 0;
  out.upperPitch = -aimPitch * 0.85 + sprintLean + landComp * 0.55 - recoil * 0.07 + meleeSin * 0.18;
  out.upperYaw =
    (isMoving && !isAirborne ? -stride * (isSprinting ? 0.14 : isAds ? 0.045 : 0.08) : 0) -
    (isAds ? 0.08 : 0.04) +
    meleeSin * 0.42;
  out.upperY =
    1.02 -
    landComp * 0.42 +
    (isAirborne
      ? 0.03
      : isMoving
        ? Math.abs(stride) * (isSprinting ? 0.036 : 0.024)
        : breathe * (isAds ? 0.005 : 0.012));
  out.upperRoll =
    (isMoving && !isAirborne ? stride * (isSprinting ? 0.052 : 0.024) : 0) -
    strafe * (isSprinting ? 0.085 : isAds ? 0.035 : 0.058) -
    meleeSin * 0.14;

  // Expressive head tracking: wary horror perimeter scan when idle, ADS cheek-weld, reload mag glance, recoil snap
  if (isReloading) {
    out.headPitch = 0.24 - aimPitch * 0.12;
    out.headYaw = 0.14;
    out.headRoll = 0.09;
  } else if (meleeSin > 0.05) {
    out.headPitch = 0.06;
    out.headYaw = -meleeSin * 0.24;
    out.headRoll = -meleeSin * 0.1;
  } else if (isAds) {
    out.headPitch = 0.06 - aimPitch * 0.18 - recoil * 0.08;
    out.headYaw = 0.06;
    out.headRoll = 0.12;
  } else if (isMoving && isSprinting) {
    out.headPitch = -0.07 - aimPitch * 0.14;
    out.headYaw = stride * 0.06 + strafe * 0.1;
    out.headRoll = -strafe * 0.06;
  } else {
    const scanYaw =
      isMoving || recoil > 0.05
        ? strafe * 0.08
        : Math.sin(elapsed * 0.85) * 0.11 + Math.sin(elapsed * 0.37) * 0.05;
    out.headPitch = -aimPitch * 0.16 + breathe * 0.018 - recoil * 0.09;
    out.headYaw = scanYaw;
    out.headRoll = -strafe * 0.045 + Math.sin(elapsed * 0.65) * 0.02;
  }

  // Lower body: dynamic airborne tuck, full heel-strike gait with backward knee flexion, and landing knee absorption
  if (isAirborne) {
    out.leftLegPitch = -0.34;
    out.rightLegPitch = 0.24;
    out.leftKneePitch = 0.84;
    out.rightKneePitch = 0.52;
  } else if (isMoving) {
    const legAmp = isSprinting ? 0.82 : isAds ? 0.44 : 0.58;
    out.leftLegPitch = stride * legAmp;
    out.rightLegPitch = -stride * legAmp;
    // Knee bends naturally backward (+X) during swing recovery
    out.leftKneePitch = Math.max(0.07, -cosStride * (isSprinting ? 0.96 : isAds ? 0.5 : 0.68) + landComp * 1.1);
    out.rightKneePitch = Math.max(0.07, cosStride * (isSprinting ? 0.96 : isAds ? 0.5 : 0.68) + landComp * 1.1);
  } else {
    out.leftLegPitch = -0.05 - landComp * 0.55;
    out.rightLegPitch = 0.05 - landComp * 0.45;
    out.leftKneePitch = 0.08 + landComp * 1.45;
    out.rightKneePitch = 0.08 + landComp * 1.45;
  }

  // Upper body combat arms & weapon handling
  if (meleeSin > 0.02) {
    // Aggressive cross-body rifle-butt shove
    out.leftArmPitch = -1.24 - meleeSin * 0.32;
    out.rightArmPitch = -1.2 - meleeSin * 0.42;
    out.leftArmRoll = 0.12 + meleeSin * 0.34;
    out.rightArmRoll = -0.08 + meleeSin * 0.28;
    out.leftElbowPitch = -0.28 - meleeSin * 0.36;
    out.rightElbowPitch = -0.24 - meleeSin * 0.22;
    out.weaponPitch = -meleeSin * 0.18;
    out.weaponYaw = meleeSin * 0.72;
    out.weaponRoll = meleeSin * 0.48;
    out.weaponOffsetZ = meleeSin * 0.22;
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
    // High-port / cross-chest tactical sprint carry
    out.leftArmPitch = -1.06 + stride * 0.16;
    out.rightArmPitch = -1.02 - stride * 0.16;
    out.leftArmRoll = 0.24;
    out.rightArmRoll = -0.16;
    out.leftElbowPitch = -0.44 - Math.abs(stride) * 0.08;
    out.rightElbowPitch = -0.38 - Math.abs(stride) * 0.08;
    out.weaponPitch = 0.18 + Math.abs(stride) * 0.04;
    out.weaponYaw = 0.34;
    out.weaponRoll = 0.22 - strafe * 0.08;
    out.weaponOffsetZ = -0.03;
  } else if (isAds) {
    // Tightly shouldered ADS cheek-weld stance with crisp recoil control
    out.leftArmPitch = -1.34 - recoil * 0.12 + breathe * 0.008;
    out.rightArmPitch = -1.33 - recoil * 0.16 + breathe * 0.006;
    out.leftArmRoll = 0.14;
    out.rightArmRoll = -0.11;
    out.leftElbowPitch = -0.32 - recoil * 0.08;
    out.rightElbowPitch = -0.28 - recoil * 0.11;
    out.weaponPitch = -recoil * 0.16;
    out.weaponYaw = 0.05;
    out.weaponRoll = -strafe * 0.03 + recoil * 0.04;
    out.weaponOffsetZ = -0.04 - recoil * 0.07;
  } else {
    // Ready combat grip with breathing sway, strafe cant, and recoil kickback
    out.leftArmPitch = -1.26 - recoil * 0.18 + breathe * 0.02 + (isAirborne ? 0.1 : 0);
    out.rightArmPitch = -1.25 - recoil * 0.24 + breathe * 0.016 + (isAirborne ? 0.08 : 0);
    out.leftArmRoll = 0.07 - (isAirborne ? 0.08 : 0);
    out.rightArmRoll = -0.06 + (isAirborne ? 0.08 : 0);
    out.leftElbowPitch = -0.22 - recoil * 0.12;
    out.rightElbowPitch = -0.18 - recoil * 0.16;
    out.weaponPitch = -recoil * 0.24;
    out.weaponYaw = -strafe * 0.06;
    out.weaponRoll = -strafe * 0.07 + recoil * 0.06;
    out.weaponOffsetZ = -recoil * 0.1;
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
