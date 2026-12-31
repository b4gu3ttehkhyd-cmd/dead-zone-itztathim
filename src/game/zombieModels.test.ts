import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveZombieClip, selectNearestZombieModels, zombieModelCap } from './zombieModels.ts';

// Clips actually shipped in public/assets/zombies/zombie.glb (verified).
const SHIPPED = ['Crawl', 'Death', 'HitReact', 'Idle', 'Idle_Attack', 'Punch', 'Run', 'Run_Arms', 'Walk', 'Run_Attack'];

test('clip aliases resolve against shipped zombie.glb clips', () => {
  assert.equal(resolveZombieClip('idle', SHIPPED), 'Idle');
  assert.equal(resolveZombieClip('walk', SHIPPED), 'Walk');
  assert.equal(resolveZombieClip('run', SHIPPED), 'Run_Arms', 'arms-forward preferred');
  assert.equal(resolveZombieClip('attack', SHIPPED), 'Idle_Attack');
  assert.equal(resolveZombieClip('death', SHIPPED), 'Death');
  assert.equal(resolveZombieClip('hit', SHIPPED), 'HitReact');
  assert.equal(resolveZombieClip('crawl', SHIPPED), 'Crawl');
});

test('clip aliases fall back and tolerate CharacterArmature| duplicates', () => {
  assert.equal(resolveZombieClip('run', ['Run']), 'Run');
  assert.equal(resolveZombieClip('attack', ['Punch']), 'Punch');
  assert.equal(resolveZombieClip('attack', ['Run_Attack', 'Punch']), 'Punch', 'alias order wins over list order');
  assert.equal(resolveZombieClip('walk', ['CharacterArmature|Walk']), 'CharacterArmature|Walk');
  assert.equal(resolveZombieClip('death', ['Idle', 'Walk']), null);
  assert.equal(resolveZombieClip('idle', []), null);
});

test('model cap: Chromebook 12, PC Max 28', () => {
  assert.equal(zombieModelCap(false), 12);
  assert.equal(zombieModelCap(true), 28);
});

test('nearest-N selection: cap, boss priority, tie-break, no mutation', () => {
  const horde = Array.from({ length: 56 }, (_, id) => ({ id, distSq: (56 - id) * 10 }));
  const before = horde.map((z) => z.id);
  const chrome = selectNearestZombieModels(horde, zombieModelCap(false));
  assert.equal(chrome.size, 12);
  assert.equal(chrome.has(55), true, 'nearest picked');
  assert.equal(chrome.has(44), true, '12th nearest picked');
  assert.equal(chrome.has(43), false, '13th nearest stays procedural');
  assert.deepEqual(horde.map((z) => z.id), before, 'input order untouched');

  const pc = selectNearestZombieModels(horde, zombieModelCap(true));
  assert.equal(pc.size, 28);
  assert.equal(pc.has(28), true);
  assert.equal(pc.has(27), false);

  // Far boss still gets the model, counting toward the cap.
  const withBoss = [...horde.slice(0, 20), { id: 99, distSq: 99999, isBoss: true }];
  const picked = selectNearestZombieModels(withBoss, 12);
  assert.equal(picked.size, 12);
  assert.equal(picked.has(99), true, 'boss exempt from distance');
  assert.equal(picked.has(8), false, 'boss displaced the 12th nearest');

  // Ties break by lower id; under-cap and zero-cap edge cases.
  const tied = [{ id: 5, distSq: 100 }, { id: 2, distSq: 100 }, { id: 9, distSq: 100 }];
  assert.deepEqual([...selectNearestZombieModels(tied, 2)].sort(), [2, 5]);
  assert.equal(selectNearestZombieModels(tied, 28).size, 3, 'fewer zombies than cap');
  assert.equal(selectNearestZombieModels(tied, 0).size, 0);
  assert.equal(selectNearestZombieModels([], 12).size, 0);
});
