import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON_ORDER, WEAPONS } from './config.ts';
import {
  applyShotRecoilImpulse,
  createEmptyRecoilState,
  notifyManualRecoilCompensation,
  resetRecoilState,
  stepRecoilState,
} from './recoil.ts';

test('all 15 weapons configure positive vertical and horizontal recoil and M249 fire rate is lowered', () => {
  for (const id of WEAPON_ORDER) {
    const w = WEAPONS[id];
    assert.ok(w.recoil > 0, `${id} should have positive viewmodel recoil`);
    assert.ok(w.recoilPitch > 0, `${id} should have positive vertical recoil (recoilPitch)`);
    assert.ok(w.recoilYaw > 0, `${id} should have positive horizontal recoil (recoilYaw)`);
  }

  // M249 LMG fireRate cooldown was increased from 0.082s (~12.2/s) to 0.10s (10.0/s)
  assert.ok(WEAPONS.lmg.fireRate > 0.082, 'M249 fireRate cooldown should be slower than previous 0.082s');
  assert.equal(WEAPONS.lmg.fireRate, 0.1);
  assert.ok(WEAPONS.lmg.fireRate > WEAPONS.smg.fireRate, 'M249 should still fire slower than Vector SMG');
  assert.ok(WEAPONS.lmg.fireRate < WEAPONS.rifle.fireRate, 'M249 should remain slightly faster than VX-90 Rifle');
});

test('applyShotRecoilImpulse produces upward vertical kick and alternating horizontal kick, reduced by ADS', () => {
  const hipState = createEmptyRecoilState();
  const adsState = createEmptyRecoilState();
  const fixedRand = () => 0.5;

  const hipShot = applyShotRecoilImpulse(hipState, {
    recoilPitch: WEAPONS.lmg.recoilPitch,
    recoilYaw: WEAPONS.lmg.recoilYaw,
    isAds: false,
    random: fixedRand,
  });
  const adsShot = applyShotRecoilImpulse(adsState, {
    recoilPitch: WEAPONS.lmg.recoilPitch,
    recoilYaw: WEAPONS.lmg.recoilYaw,
    isAds: true,
    random: fixedRand,
  });

  assert.ok(hipShot.pitchImpulse > 0);
  assert.ok(Math.abs(hipShot.yawImpulse) > 0);
  assert.ok(adsShot.pitchImpulse < hipShot.pitchImpulse);
  assert.ok(Math.abs(adsShot.yawImpulse) < Math.abs(hipShot.yawImpulse));
  assert.notEqual(hipState.viewModelYaw, 0);

  // Sustained spray builds higher recoil on subsequent shots and alternates horizontal direction when flipping
  const sprayState = createEmptyRecoilState();
  const yaws: number[] = [];
  for (let i = 0; i < 6; i++) {
    const res = applyShotRecoilImpulse(sprayState, {
      recoilPitch: WEAPONS.rifle.recoilPitch,
      recoilYaw: WEAPONS.rifle.recoilYaw,
      isAds: false,
      random: () => 0.2,
    });
    yaws.push(res.yawImpulse);
  }
  assert.ok(yaws.some((y) => y > 0) && yaws.some((y) => y < 0), 'Horizontal recoil should kick both left and right');
});

test('stepRecoilState applies camera kick smoothly, partially recovers, and respects manual compensation', () => {
  const state = createEmptyRecoilState();
  const { pitchImpulse, yawImpulse } = applyShotRecoilImpulse(state, {
    recoilPitch: WEAPONS.shotgun.recoilPitch,
    recoilYaw: WEAPONS.shotgun.recoilYaw,
    isAds: false,
    random: () => 0.5,
  });

  // Initial ticks apply the upward & horizontal kick
  let totalPitch = 0;
  let totalYaw = 0;
  for (let i = 0; i < 5; i++) {
    const step = stepRecoilState(state, 0.016, true);
    totalPitch += step.pitchDelta;
    totalYaw += step.yawDelta;
  }
  assert.ok(totalPitch > pitchImpulse * 0.7);
  assert.ok(Math.abs(totalYaw) > Math.abs(yawImpulse) * 0.7);

  // After releasing fire, partial recovery brings aim slightly back without erasing all recoil
  for (let i = 0; i < 30; i++) {
    const step = stepRecoilState(state, 0.016, false);
    totalPitch += step.pitchDelta;
    totalYaw += step.yawDelta;
  }
  assert.ok(totalPitch > pitchImpulse * 0.45 && totalPitch < pitchImpulse * 0.75);
  assert.ok(Math.abs(totalYaw) > Math.abs(yawImpulse) * 0.45 && Math.abs(totalYaw) < Math.abs(yawImpulse) * 0.75);

  // Manual downward pull cancels pending recovery so camera doesn't dip below player aim
  const compState = createEmptyRecoilState();
  applyShotRecoilImpulse(compState, {
    recoilPitch: 0.05,
    recoilYaw: 0.02,
    isAds: false,
    random: () => 0.5,
  });
  notifyManualRecoilCompensation(compState, -0.05, -0.02);
  assert.equal(compState.recoverPitch, 0);

  resetRecoilState(compState);
  assert.equal(compState.pendingPitch, 0);
  assert.equal(compState.pendingYaw, 0);
  assert.equal(compState.sustained, 0);
});
