import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_DEV_USERNAME_KEY,
  ARMOR_ORDER,
  type ArmorId,
  type SavedCoopPlayerSnapshot,
  WEAPON_ORDER,
  type WeaponId,
  WEAPONS,
  type WeaponUpgradeState,
} from './config.ts';
import {
  computeSafeCoopPlayerCount,
  createBoundedAsyncQueue,
  raceWithTimeout,
  sanitizeDeployableKind,
  selectCoopTeammatesForSave,
  shouldAcceptCoopLoadoutWhileAwaitingRestore,
} from './coopSaveUtils.ts';

function makeSnapshot(name: string, overrides?: Partial<SavedCoopPlayerSnapshot>): SavedCoopPlayerSnapshot {
  const key = name.trim().toLowerCase().replace(/\s+/g, '_');
  const ownedArmors = {} as Record<ArmorId, boolean>;
  for (const aid of ARMOR_ORDER) {
    ownedArmors[aid] = aid === 'tier0' || aid === 'tier1' || aid === 'tier2';
  }
  const ownedWeapons = {} as Record<WeaponId, boolean>;
  const weaponAmmo = {} as Record<WeaponId, number>;
  const weaponReserve = {} as Record<WeaponId, number>;
  const weaponUpgrades = {} as Record<WeaponId, WeaponUpgradeState>;
  for (const wid of WEAPON_ORDER) {
    ownedWeapons[wid] = wid === 'p17';
    weaponAmmo[wid] = WEAPONS[wid].magSize;
    weaponReserve[wid] = WEAPONS[wid].maxReserve;
    weaponUpgrades[wid] = { damage: 0, fireRate: 0, magSize: 0, reloadTime: 0, recoil: 0, range: 0 };
  }
  return {
    name,
    usernameKey: key,
    credits: 1200,
    score: 5000,
    kills: 42,
    headshots: 18,
    hp: 150,
    maxHp: 150,
    armorId: 'tier2',
    ownedArmors,
    currentWeapon: 'p17',
    ownedWeapons,
    weaponAmmo,
    weaponReserve,
    weaponUpgrades,
    bioPerks: { agility: 1, stamina: 1, regen: 1, scavenger: 0 },
    ammoMod: 'none',
    ownedAmmoMods: { none: true, cryo: false, fire: false, lightning: false },
    equippedAbility: null,
    ownedAbilities: {},
    abilityUpgrades: { freeze: 0, heal: 0, speed: 0, overdrive: 0, flight: 0 },
    grenades: 2,
    maxGrenades: 6,
    minesOwned: 1,
    turretsOwned: 1,
    healingTurretsOwned: 1,
    empCharge: 40,
    ...overrides,
  };
}

test('sanitizeDeployableKind preserves healingTurret, turret, mine, and barricade', () => {
  assert.equal(sanitizeDeployableKind('healingTurret'), 'healingTurret');
  assert.equal(sanitizeDeployableKind('turret'), 'turret');
  assert.equal(sanitizeDeployableKind('mine'), 'mine');
  assert.equal(sanitizeDeployableKind('barricade'), 'barricade');
  assert.equal(sanitizeDeployableKind('unknown'), 'mine');
  assert.equal(sanitizeDeployableKind(null), 'mine');
});

test('computeSafeCoopPlayerCount clamps Co-op count to 1..4 (never 5) and Solo to 1', () => {
  assert.equal(computeSafeCoopPlayerCount('solo', 4, 3), 1);
  assert.equal(computeSafeCoopPlayerCount('coop', 1, 0), 1);
  assert.equal(computeSafeCoopPlayerCount('coop', 2, 2), 3);
  assert.equal(computeSafeCoopPlayerCount('coop', 4, 3), 4);
  // Regression: 4 cached teammates + 1 host previously produced 5 and broke Firestore rules
  assert.equal(computeSafeCoopPlayerCount('coop', 5, 4), 4);
});

test('shouldAcceptCoopLoadoutWhileAwaitingRestore blocks default Wave-1 overwrite when pending score & kills are 0', () => {
  assert.equal(
    shouldAcceptCoopLoadoutWhileAwaitingRestore({
      restored: false,
      incoming: { score: 0, kills: 0 },
      pending: { score: 0, kills: 0 },
    }),
    false
  );
  assert.equal(
    shouldAcceptCoopLoadoutWhileAwaitingRestore({
      restored: true,
      incoming: { score: 0, kills: 0 },
      pending: { score: 0, kills: 0 },
    }),
    true
  );
  assert.equal(
    shouldAcceptCoopLoadoutWhileAwaitingRestore({
      restored: false,
      incoming: { score: 150, kills: 2 },
      pending: { score: 5000, kills: 40 },
    }),
    false
  );
  assert.equal(
    shouldAcceptCoopLoadoutWhileAwaitingRestore({
      restored: false,
      incoming: { score: 5200, kills: 40 },
      pending: { score: 5000, kills: 40 },
    }),
    true
  );
  assert.equal(
    shouldAcceptCoopLoadoutWhileAwaitingRestore({
      restored: false,
      incoming: { score: 0, kills: 0 },
      pending: undefined,
    }),
    true
  );
});

test('selectCoopTeammatesForSave never lets Admin joining mid-match evict original/active non-admin teammates', () => {
  const adminKey = ADMIN_DEV_USERNAME_KEY;
  const f1 = makeSnapshot('Alpha');
  const f2 = makeSnapshot('Bravo');
  const f3 = makeSnapshot('Charlie');
  const adminSnap = makeSnapshot(ADMIN_DEV_USERNAME_KEY, { credits: 999999, score: 0, kills: 0 });

  // Scenario A: 2 live non-admin friends + 1 pending restored friend + Admin joining mid-match
  const selectedA = selectCoopTeammatesForSave({
    hostKey: 'hostguy',
    livePlayers: [
      { key: adminKey, name: ADMIN_DEV_USERNAME_KEY, isAdmin: true, snapshot: adminSnap },
      { key: 'alpha', name: 'Alpha', isAdmin: false, snapshot: f1 },
      { key: 'bravo', name: 'Bravo', isAdmin: false, snapshot: f2 },
    ],
    pendingRestored: new Map([['charlie', f3]]),
    cachedLoadouts: new Map([
      [adminKey, adminSnap],
      ['alpha', f1],
      ['bravo', f2],
      ['charlie', f3],
    ]),
    maxTeammates: 3,
  });
  assert.deepEqual(
    selectedA.map((s) => s.usernameKey),
    ['alpha', 'bravo', 'charlie']
  );

  // Scenario B: 2 non-admin friends + Admin joining mid-match -> Admin IS saved in the 3rd slot
  const selectedB = selectCoopTeammatesForSave({
    hostKey: 'hostguy',
    livePlayers: [
      { key: 'alpha', name: 'Alpha', isAdmin: false, snapshot: f1 },
      { key: 'bravo', name: 'Bravo', isAdmin: false, snapshot: f2 },
      { key: adminKey, name: ADMIN_DEV_USERNAME_KEY, isAdmin: true, snapshot: adminSnap },
    ],
    pendingRestored: new Map(),
    cachedLoadouts: new Map(),
    maxTeammates: 3,
  });
  assert.deepEqual(
    selectedB.map((s) => s.usernameKey),
    ['alpha', 'bravo', adminKey]
  );

  // Scenario C: Host key is always excluded even if present in cached/pending maps
  const hostSnap = makeSnapshot('HostGuy');
  const selectedC = selectCoopTeammatesForSave({
    hostKey: 'hostguy',
    livePlayers: [{ key: 'alpha', name: 'Alpha', isAdmin: false, snapshot: f1 }],
    pendingRestored: new Map([['hostguy', hostSnap]]),
    cachedLoadouts: new Map([['hostguy', hostSnap]]),
    maxTeammates: 3,
  });
  assert.deepEqual(
    selectedC.map((s) => s.usernameKey),
    ['alpha']
  );
});

test('raceWithTimeout resolves fast promises and returns fallback on timeout', async () => {
  const fast = await raceWithTimeout(Promise.resolve('ok'), 200, 'fallback');
  assert.equal(fast, 'ok');

  const slow = await raceWithTimeout(new Promise<string>(() => {}), 40, 'fallback');
  assert.equal(slow, 'fallback');
});

test('createBoundedAsyncQueue preserves FIFO ordering for normal operations', async () => {
  const queue = createBoundedAsyncQueue(500);
  const order: string[] = [];

  const p1 = queue.enqueue(async () => {
    order.push('start-1');
    await new Promise((r) => setTimeout(r, 35));
    order.push('end-1');
    return 1;
  });
  const p2 = queue.enqueue(async () => {
    order.push('start-2');
    order.push('end-2');
    return 2;
  });

  const results = await Promise.all([p1, p2]);
  assert.deepEqual(results, [1, 2]);
  assert.deepEqual(order, ['start-1', 'end-1', 'start-2', 'end-2']);
});

test('createBoundedAsyncQueue prevents a hung background op from deadlocking manual save or Save & Leave', async () => {
  const queue = createBoundedAsyncQueue(1000);
  const started: string[] = [];

  // Simulate an unbounded Firestore deleteDoc/updateDoc that never settles
  void queue.enqueue(
    () =>
      new Promise<void>(() => {
        started.push('hung-op');
      }),
    { opTimeoutMs: 5000 }
  );

  // Urgent manual save enqueued behind the hung op with a short maxQueueWaitMs must not hang
  const t0 = Date.now();
  const manualResult = await queue.enqueue(
    async () => {
      started.push('manual-save');
      return 'saved';
    },
    { maxQueueWaitMs: 60, opTimeoutMs: 500 }
  );
  const elapsedMs = Date.now() - t0;

  assert.equal(manualResult, 'saved');
  assert.deepEqual(started, ['hung-op', 'manual-save']);
  assert.ok(elapsedMs < 400, `Expected manual save to bypass hung op quickly, took ${elapsedMs}ms`);
});

test('createBoundedAsyncQueue continues running subsequent ops after a rejected op', async () => {
  const queue = createBoundedAsyncQueue(500);

  await assert.rejects(
    queue.enqueue(async () => {
      throw new Error('simulated failure');
    }),
    /simulated failure/
  );

  const nextVal = await queue.enqueue(async () => 'recovered');
  assert.equal(nextVal, 'recovered');
});

