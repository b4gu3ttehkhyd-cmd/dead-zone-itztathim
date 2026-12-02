import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSurvivorRigPose,
  computeZombieHorrorPose,
  createEmptySurvivorPose,
  createEmptyZombiePose,
  selectBloodParticleHex,
} from './horrorAnimation';

test('zombie pose solver keeps knees bent backward (+X), elbows curled forward (-X), and jaw hinged open (+X)', () => {
  const pose = createEmptyZombiePose();
  for (const typeKey of ['shambler', 'sprinter', 'healer', 'leaper', 'tank', 'boss_pyramid'] as const) {
    for (let i = 0; i < 8; i++) {
      computeZombieHorrorPose(typeKey, i * 0.9, i === 3 ? 0.65 : 0, i === 5 ? 0.12 : 0, 7, typeKey === 'boss_pyramid', pose);
      assert.ok(pose.leftShinPitch >= 0, `${typeKey} left shin bent forward (${pose.leftShinPitch})`);
      assert.ok(pose.rightShinPitch >= 0, `${typeKey} right shin bent forward (${pose.rightShinPitch})`);
      assert.ok(pose.leftForearmPitch < 0, `${typeKey} left forearm bent wrong way (${pose.leftForearmPitch})`);
      assert.ok(pose.rightForearmPitch < 0, `${typeKey} right forearm bent wrong way (${pose.rightForearmPitch})`);
      assert.ok(pose.jawAngle > 0, `${typeKey} jaw closed/inverted (${pose.jawAngle})`);
    }
  }
});

test('zombie attack swipe increases torso lunge pitch and opens jaw wider than idle walk', () => {
  const idle = createEmptyZombiePose();
  const attack = createEmptyZombiePose();
  computeZombieHorrorPose('shambler', 1.2, 0, 0, 12, false, idle);
  computeZombieHorrorPose('shambler', 1.2, 0.5, 0, 12, false, attack);
  assert.ok(attack.torsoPitch > idle.torsoPitch);
  assert.ok(attack.jawAngle > idle.jawAngle);
});

test('survivor pose solver bends knees naturally when moving and settles when idle or downed', () => {
  const pose = createEmptySurvivorPose();
  computeSurvivorRigPose({
    walkPhase: 0.4,
    isMoving: true,
    isSprinting: true,
    isReloading: false,
    downed: false,
    aimPitch: 0.1,
    elapsed: 4.2,
    recoilImpulse: 0,
    out: pose,
  });
  assert.ok(pose.leftKneePitch >= 0 && pose.rightKneePitch >= 0);
  assert.ok(pose.leftElbowPitch < 0 && pose.rightElbowPitch < 0);
  assert.ok(pose.upperRoll !== 0);

  computeSurvivorRigPose({
    walkPhase: 0,
    isMoving: false,
    isSprinting: false,
    isReloading: true,
    downed: false,
    aimPitch: 0,
    elapsed: 1.0,
    recoilImpulse: 0,
    out: pose,
  });
  assert.equal(pose.weaponPitch, 0.45);
});

test('blood particle palette emits strictly realistic arterial/coagulated crimson tones', () => {
  const allowed = new Set([0x8a0f14, 0xb81d22, 0x520608]);
  for (let i = 0; i < 12; i++) {
    assert.ok(allowed.has(selectBloodParticleHex(i, false)));
    assert.ok(allowed.has(selectBloodParticleHex(i, true)));
  }
});
