import test from 'node:test';
import assert from 'node:assert/strict';
import { zombieFogVisible, zombiePoseDue } from './zombieLod.ts';

test('fog culling hysteresis 62m hide / 54m show, boss exempt', () => {
  assert.equal(zombieFogVisible(true, 3844, false), true);
  assert.equal(zombieFogVisible(true, 3845, false), false);
  assert.equal(zombieFogVisible(false, 3400, false), false, 'stays hidden inside hysteresis band');
  assert.equal(zombieFogVisible(false, 2915, false), true);
  assert.equal(zombieFogVisible(false, 99999, true), true);
});

test('pose LOD tiers and culled skip', () => {
  const base = { id: 0, simTick: 0, camDistSq: 100, isBoss: false, visible: true, attackAnim: 0, flinchTimer: 0, screamTimer: 0 };
  assert.equal(zombiePoseDue(base), true, 'close always');
  assert.equal(zombiePoseDue({ ...base, visible: false, camDistSq: 5000 }), false, 'culled skips pose');
  assert.equal(zombiePoseDue({ ...base, visible: false, camDistSq: 5000, isBoss: true }), true, 'boss exempt');
  // 22-40m: half the ids due per tick
  let due = 0;
  for (let id = 0; id < 56; id++) if (zombiePoseDue({ ...base, id, camDistSq: 900 })) due++;
  assert.equal(due, 28);
  // >40m: quarter due, every id due within 4 ticks
  due = 0;
  for (let id = 0; id < 56; id++) if (zombiePoseDue({ ...base, id, camDistSq: 2500 })) due++;
  assert.equal(due, 14);
  for (let id = 0; id < 56; id++) {
    let any = false;
    for (let t = 0; t < 4; t++) if (zombiePoseDue({ ...base, id, simTick: t, camDistSq: 2500 })) any = true;
    assert.equal(any, true);
  }
  assert.equal(zombiePoseDue({ ...base, id: 1, camDistSq: 2500, attackAnim: 0.5 }), true, 'attack exempt');
});
