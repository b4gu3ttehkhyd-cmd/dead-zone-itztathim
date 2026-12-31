import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HORROR_CORRIDOR_IMAGE_URL,
  HORROR_PALETTE,
  computeFlashlightHorrorFlicker,
  computeLowHpPanicMetrics,
  computeProximityStaticIntensity,
  computeSconceFlicker,
  evaluateFlashlightSputterBurst,
  isMemeWeaponId,
} from './horrorAtmosphere';
import { WEAPON_ORDER } from './config';

test('proximity static intensity stays 0 far away and rises monotonically as enemies close in', () => {
  assert.equal(computeProximityStaticIntensity(999), 0);
  assert.equal(computeProximityStaticIntensity(14), 0);
  assert.equal(computeProximityStaticIntensity(13.5), 0);
  const at10 = computeProximityStaticIntensity(10);
  const at6 = computeProximityStaticIntensity(6);
  const at3 = computeProximityStaticIntensity(3);
  const at1 = computeProximityStaticIntensity(1);
  assert.ok(at10 > 0 && at10 < at6, `expected 0 < ${at10} < ${at6}`);
  assert.ok(at6 < at3, `expected ${at6} < ${at3}`);
  assert.ok(at3 <= at1 && at1 === 1, `expected ${at3} <= ${at1} === 1`);
  assert.equal(computeProximityStaticIntensity(Number.POSITIVE_INFINITY), 0);
});

test('low-HP panic metrics activate below 38% HP and escalate heartbeat BPM and vignette', () => {
  const healthy = computeLowHpPanicMetrics(80, 100);
  assert.equal(healthy.active, false);
  assert.equal(healthy.intensity, 0);
  assert.equal(healthy.vignetteOpacity, 0);

  const dead = computeLowHpPanicMetrics(0, 100);
  assert.equal(dead.active, false);

  const wounded = computeLowHpPanicMetrics(30, 100);
  const critical = computeLowHpPanicMetrics(10, 100);
  assert.equal(wounded.active, true);
  assert.equal(critical.active, true);
  assert.ok(critical.intensity > wounded.intensity);
  assert.ok(critical.heartbeatBpm > wounded.heartbeatBpm);
  assert.ok(critical.heartbeatBpm >= 135 && critical.heartbeatBpm <= 160);
  assert.ok(critical.breathVolume > wounded.breathVolume);
  assert.ok(critical.vignetteOpacity > wounded.vignetteOpacity);
});

test('sconce flicker and flashlight horror flicker remain bounded and never go pitch black', () => {
  for (let i = 0; i < 60; i++) {
    const t = i * 0.23;
    const steady = computeSconceFlicker(t, 1.4, false);
    const faulty = computeSconceFlicker(t, 2.7, true);
    const beam = computeFlashlightHorrorFlicker(t, 2.0, 0.15);
    assert.ok(steady >= 0.65 && steady <= 1.1, `steady sconce out of range: ${steady}`);
    assert.ok(faulty >= 0.18 && faulty <= 1.1, `faulty sconce out of range: ${faulty}`);
    assert.ok(beam >= 0.5 && beam <= 1.0, `flashlight flicker out of range: ${beam}`);
  }
  assert.equal(computeFlashlightHorrorFlicker(5.0, 25.0, 1.0), 1.0);
});

test('flashlight sputter burst drops dramatically during failure windows and recovers to 1.0 when finished', () => {
  assert.equal(evaluateFlashlightSputterBurst(0, 0.9, 1.2), 1.0);
  let minVal = 1.0;
  let maxVal = 0.0;
  for (let i = 1; i < 40; i++) {
    const val = evaluateFlashlightSputterBurst((i / 40) * 0.9, 0.9, 2.3);
    assert.ok(val >= 0.04 && val <= 1.0, `sputter out of bounds: ${val}`);
    if (val < minVal) minVal = val;
    if (val > maxVal) maxVal = val;
  }
  assert.ok(minVal < 0.2, `expected dramatic dark flicker dip, got min=${minVal}`);
  assert.ok(maxVal > 0.5, `expected filament recovery flare, got max=${maxVal}`);
});

test('meme weapon filter isolates strictly the 4 silly weapons while keeping 11 firearms gritty horror', () => {
  const memeWeapons = WEAPON_ORDER.filter((id) => isMemeWeaponId(id));
  const horrorFirearms = WEAPON_ORDER.filter((id) => !isMemeWeaponId(id));
  assert.deepEqual(memeWeapons.sort(), ['chickengun', 'jupiter2011', 'poopgun', 'vineboom']);
  assert.equal(horrorFirearms.length, 11);
  assert.equal(HORROR_CORRIDOR_IMAGE_URL, '/assets/aistudio/image_ea64e031.png');
  assert.equal(HORROR_PALETTE.bgVoid, '#07090b');
});
