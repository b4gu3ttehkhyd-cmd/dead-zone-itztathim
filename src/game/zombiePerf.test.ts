import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getConnectedRampGoals, type WalkableSurfaceSpec } from './tacticalTheme';

function ensureHeadlessCanvasDom(): void {
  const g = globalThis as unknown as { document?: unknown };
  if (g.document) return;
  const noop = () => {};
  const grad = { addColorStop: noop };
  const fakeCtx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    fillText: noop,
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: noop,
  };
  g.document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 64,
          height: 64,
          getContext: () => fakeCtx,
        };
      }
      return {};
    },
  };
}

test('getConnectedRampGoals caches repeated elevated queries and invalidates on array mutation', () => {
  const surfaces: WalkableSurfaceSpec[] = [
    { id: 'deck_a', kind: 'deck', minX: -10, maxX: 10, minZ: -10, maxZ: 10, yLow: 4.4, yHigh: 4.4 },
    { id: 'ramp_a', kind: 'ramp', minX: -2, maxX: 2, minZ: 10, maxZ: 20, yLow: 0, yHigh: 4.4, slopeDir: 'N' },
  ];
  const first = getConnectedRampGoals(surfaces, 0.1, 0.1, 4.4);
  const second = getConnectedRampGoals(surfaces, 0.2, 0.2, 4.4);
  assert.strictEqual(first, second, 'Quantized repeated query should return memoized array');
  assert.equal(first.length, 1);
  assert.equal(first[0].rampId, 'ramp_a');

  // Adding a second connected ramp invalidates cached entry cleanly
  surfaces.push({ id: 'ramp_b', kind: 'ramp', minX: 10, maxX: 20, minZ: -2, maxZ: 2, yLow: 0, yHigh: 4.4, slopeDir: 'W' });
  const third = getConnectedRampGoals(surfaces, 0.1, 0.1, 4.4);
  assert.notStrictEqual(third, first);
  assert.deepEqual(
    third.map((r) => r.rampId).sort(),
    ['ramp_a', 'ramp_b']
  );
});

test('zombie rig blueprint consolidation, shared materials, hit-flash swap, and pool reset work cleanly', async () => {
  ensureHeadlessCanvasDom();
  const { buildZombieMesh, setZombieRigHitFlash, resetZombieRigForPool } = await import('./models');

  const rigA = buildZombieMesh('shambler', 1);
  const rigB = buildZombieMesh('shambler', 1);

  assert.equal(rigA.headMesh.castShadow, false, 'Head shadow casting should be disabled to halve shadow draw calls');
  assert.equal(rigA.hitMaterials.length, 0, 'Consolidated rigs must not allocate per-zombie mutable hitMaterials');
  assert.ok((rigA.hitFlashPairs?.length ?? 0) > 0, 'Rig should expose hitFlashPairs for cached variant swapping');
  assert.equal(rigA.typeKey, 'shambler');
  assert.equal(rigA.poolStageKey, 0);

  let meshCount = 0;
  let shadowMeshCount = 0;
  rigB.group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshCount++;
      if ((obj as THREE.Mesh).castShadow) shadowMeshCount++;
    }
  });
  assert.ok(meshCount <= 38, `Expected batched zombie mesh count <= 38, got ${meshCount}`);
  assert.ok(shadowMeshCount <= 2, `Expected shadow-casting mesh count <= 2, got ${shadowMeshCount}`);

  // Verify shared base material is preserved when flashing one instance
  const basePair = rigA.hitFlashPairs![0];
  const baseMat = basePair.baseMat as THREE.MeshStandardMaterial;
  const origEmissiveHex = baseMat.emissive.getHex();

  setZombieRigHitFlash(rigA, 0x991b1b);
  assert.equal(rigA.activeFlashHex, 0x991b1b);
  assert.notStrictEqual(basePair.mesh.material, baseMat, 'Hit flash should swap to cached variant material');
  assert.equal((basePair.mesh.material as THREE.MeshStandardMaterial).emissive.getHex(), 0x991b1b);
  assert.equal(baseMat.emissive.getHex(), origEmissiveHex, 'Shared base material emissive must never be mutated');
  assert.strictEqual(rigB.hitFlashPairs![0].mesh.material, baseMat, 'Other zombie instance must remain un-flashed');

  // Verify pool reset clears flash, transforms, and HP bar state
  rigA.group.position.set(12, 3, -7);
  rigA.group.rotation.set(0.4, 1.2, 0.3);
  rigA.hpBarBg.visible = true;
  rigA.hpBarFill.scale.set(0.25, 1, 1);
  resetZombieRigForPool(rigA);

  assert.equal(rigA.activeFlashHex, 0);
  assert.strictEqual(basePair.mesh.material, baseMat);
  assert.deepEqual(rigA.group.position.toArray(), [0, 0, 0]);
  assert.equal(rigA.hpBarBg.visible, false);
  assert.equal(rigA.hpBarFill.scale.x, 1);
});
