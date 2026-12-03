import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkCooldownGate,
  computeMasterHeadroomScale,
  createExplosionAudioBudgetState,
  createShotAudioBudgetState,
  evaluateExplosionAudioPlan,
  evaluateShotAudioPlan,
  resetShotAudioBudgetState,
} from './audioSafety';

test('evaluateShotAudioPlan throttles sub-36ms double-fires and scales gain/duration during sustained spray', () => {
  const budget = createShotAudioBudgetState();

  // First single shot: full fidelity with tail and mechanical action
  const first = evaluateShotAudioPlan(budget, 1.0);
  assert.equal(first.shouldPlay, true);
  assert.equal(first.gainScale, 1.0);
  assert.equal(first.durScale, 1.0);
  assert.equal(first.includeMech, true);
  assert.equal(first.includeTail, true);
  assert.equal(first.tailGainScale, 1.0);

  // Instant same-frame or sub-36ms duplicate fire must be dropped cleanly
  const tooFast = evaluateShotAudioPlan(budget, 1.02);
  assert.equal(tooFast.shouldPlay, false);

  // Rapid SMG fire at 48ms intervals stays audible while smoothly ducking overlapping tails and gain
  const second = evaluateShotAudioPlan(budget, 1.048);
  assert.equal(second.shouldPlay, true);
  assert.ok(second.gainScale < 1.0 && second.gainScale > 0.75);
  assert.equal(second.includeTail, true);
  assert.ok(second.tailGainScale < 0.5);

  const third = evaluateShotAudioPlan(budget, 1.096);
  const fourth = evaluateShotAudioPlan(budget, 1.144);
  const fifth = evaluateShotAudioPlan(budget, 1.192);
  assert.equal(third.shouldPlay, true);
  assert.equal(fourth.shouldPlay, true);
  assert.equal(fifth.shouldPlay, true);
  assert.equal(fifth.includeTail, false, 'overlapping reverb tails should shed during rapid spray');
  assert.ok(fifth.gainScale < third.gainScale, 'gain continues compressing as overlapping voices stack');
  assert.ok(fifth.durScale < 1.0, 'shot duration tightens during rapid fire for clean separation');

  // After a pause past the rolling window, full single-shot punch returns
  const recovery = evaluateShotAudioPlan(budget, 2.0);
  assert.equal(recovery.shouldPlay, true);
  assert.equal(recovery.gainScale, 1.0);
  assert.equal(recovery.includeTail, true);
});

test('evaluateShotAudioPlan enforces hard polyphony cap and handles clock reset safely', () => {
  const budget = createShotAudioBudgetState();
  let played = 0;
  for (let i = 0; i < 10; i++) {
    const res = evaluateShotAudioPlan(budget, 5.0 + i * 0.04, { windowSec: 0.5, maxConcurrent: 6 });
    if (res.shouldPlay) played++;
  }
  assert.equal(played, 6, 'should cap concurrent voices in rolling window to prevent audio thread underrun');

  // AudioContext clock reset recovers automatically
  const afterReset = evaluateShotAudioPlan(budget, 0.1);
  assert.equal(afterReset.shouldPlay, true);
  assert.equal(afterReset.gainScale, 1.0);

  resetShotAudioBudgetState(budget);
  assert.equal(budget.lastShotTime, -Infinity);
  assert.equal(budget.recentTimes.length, 0);
});

test('evaluateExplosionAudioPlan scales gain and sheds debris/tails on chained explosions', () => {
  const budget = createExplosionAudioBudgetState();
  const e1 = evaluateExplosionAudioPlan(budget, 10.0, 5);
  const e2 = evaluateExplosionAudioPlan(budget, 10.02, 5);
  const e3 = evaluateExplosionAudioPlan(budget, 10.04, 5);

  assert.equal(e1.gainScale, 1.0);
  assert.equal(e1.debrisLimit, 5);
  assert.equal(e1.includeTail, true);

  assert.ok(e2.gainScale < 1.0);
  assert.ok(e2.debrisLimit <= 2);

  assert.ok(e3.gainScale < e2.gainScale);
  assert.equal(e3.debrisLimit, 0);
  assert.equal(e3.includeTail, false);
});

test('checkCooldownGate and computeMasterHeadroomScale prevent same-frame spikes', () => {
  assert.equal(checkCooldownGate(-Infinity, 1.0, 0.048), true);
  assert.equal(checkCooldownGate(1.0, 1.0, 0.048), false);
  assert.equal(checkCooldownGate(1.0, 1.03, 0.048), false);
  assert.equal(checkCooldownGate(1.0, 1.05, 0.048), true);
  assert.equal(computeMasterHeadroomScale(1), 1.0);
  assert.ok(computeMasterHeadroomScale(5) < 0.75);
});
