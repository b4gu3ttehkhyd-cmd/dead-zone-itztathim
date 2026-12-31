import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON_ORDER, WEAPONS } from './config';
import { addRecoilImpulse, compensateRecoil, createRecoilState, resetRecoilState, stepRecoil } from './recoil';

test('every weapon defines positive vertical and horizontal recoil', () => {
  assert.equal(WEAPON_ORDER.length, 15);
  for (const id of WEAPON_ORDER) {
    const w = WEAPONS[id];
    assert.ok(w.recoil > 0, `${id} should have positive recoil`);
    assert.ok(w.recoilPitch > 0, `${id} should have positive vertical recoilPitch`);
    assert.ok(w.recoilYaw > 0, `${id} should have positive horizontal recoilYaw`);
  }
});

test('M249 fire rate is slightly lowered from 0.082 while remaining faster than heavy rifle', () => {
  assert.ok(WEAPONS.lmg.fireRate > 0.082, 'M249 interval should be larger (slower fire rate) than 0.082');
  assert.ok(WEAPONS.lmg.fireRate < WEAPONS.rifle.fireRate, 'M249 should still fire faster than VX-90 rifle');
  assert.ok(WEAPONS.lmg.fireRate > WEAPONS.smg.fireRate, 'M249 should remain slower than Vector SMG');
});

test('addRecoilImpulse and stepRecoil produce both vertical climb and bidirectional horizontal recoil', () => {
  const state = createRecoilState();
  const seq = [0.2, 0.8, 0.1, 0.9, 0.3, 0.7, 0.25, 0.85];
  let idx = 0;
  const rng = () => seq[idx++ % seq.length];

  let totalPitch = 0;
  const yawSteps: number[] = [];

  for (let shot = 0; shot < 6; shot++) {
    addRecoilImpulse(state, {
      recoilPitch: WEAPONS.lmg.recoilPitch,
      recoilYaw: WEAPONS.lmg.recoilYaw,
      isAds: false,
      random: rng,
    });
    for (let f = 0; f < 5; f++) {
      const step = stepRecoil(state, 0.016, true);
      totalPitch += step.deltaPitch;
      if (step.deltaYaw !== 0) yawSteps.push(step.deltaYaw);
    }
  }

  assert.ok(totalPitch > 0.05, `Expected noticeable upward pitch climb, got ${totalPitch}`);
  assert.ok(yawSteps.some((y) => y > 0), 'Expected leftward (positive) horizontal kick');
  assert.ok(yawSteps.some((y) => y < 0), 'Expected rightward (negative) horizontal kick');

  // After releasing fire, recovery settles partway back down smoothly
  let postReleasePitch = 0;
  for (let f = 0; f < 45; f++) {
    const step = stepRecoil(state, 0.016, false);
    postReleasePitch += step.deltaPitch;
  }
  assert.ok(postReleasePitch < 0, 'Expected partial downward recovery after releasing fire');
  assert.ok(totalPitch + postReleasePitch > 0, 'Expected sustained spray to retain partial climb');
});

test('ADS tightens vertical and horizontal recoil compared to hipfire', () => {
  const hip = createRecoilState();
  const ads = createRecoilState();

  const hipImp = addRecoilImpulse(hip, {
    recoilPitch: WEAPONS.rifle.recoilPitch,
    recoilYaw: WEAPONS.rifle.recoilYaw,
    isAds: false,
    random: () => 0.5,
  });
  const adsImp = addRecoilImpulse(ads, {
    recoilPitch: WEAPONS.rifle.recoilPitch,
    recoilYaw: WEAPONS.rifle.recoilYaw,
    isAds: true,
    random: () => 0.5,
  });

  assert.ok(adsImp.pitchKick < hipImp.pitchKick);
  assert.ok(Math.abs(adsImp.yawKick) < Math.abs(hipImp.yawKick));
});

test('compensateRecoil prevents recovery from dragging aim below player counter-control', () => {
  const state = createRecoilState();
  addRecoilImpulse(state, {
    recoilPitch: 0.03,
    recoilYaw: 0.015,
    isAds: false,
    random: () => 0.5,
  });

  // Apply full kick
  let appliedPitch = 0;
  for (let i = 0; i < 6; i++) {
    const step = stepRecoil(state, 0.016, true);
    appliedPitch += step.deltaPitch;
  }
  assert.ok(state.recoverPitch > 0);

  // Player manually pulls down by the full applied pitch
  compensateRecoil(state, -appliedPitch, 0);
  assert.equal(state.recoverPitch, 0);

  // Letting go should not pull aim further downward
  const settle = stepRecoil(state, 0.05, false);
  assert.ok(settle.deltaPitch >= -1e-5);

  resetRecoilState(state);
  assert.equal(state.pendingPitch, 0);
  assert.equal(state.pendingYaw, 0);
  assert.equal(state.recoverPitch, 0);
  assert.equal(state.recoverYaw, 0);
  assert.equal(state.sustained, 0);
});
