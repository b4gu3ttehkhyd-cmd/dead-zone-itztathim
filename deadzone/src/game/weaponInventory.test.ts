import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON_ORDER, type WeaponId } from './config.ts';
import {
  MAX_EQUIPPED_WEAPONS,
  buildDefaultHotbarFromOwned,
  equipWeaponToHotbarSlot,
  getHotbarKeyLabel,
  getHotbarSlotIndexFromKeyCode,
  sanitizeEquippedHotbar,
  swapHotbarSlots,
  unequipWeaponFromHotbar,
} from './weaponInventory.ts';

const makeOwned = (...ids: WeaponId[]): Partial<Record<WeaponId, boolean>> => {
  const out: Partial<Record<WeaponId, boolean>> = {};
  for (const id of ids) out[id] = true;
  return out;
};

test('dynamic hotkey mapping assigns 1..9 and 0 for slots 0..9', () => {
  assert.equal(getHotbarKeyLabel(0), '1');
  assert.equal(getHotbarKeyLabel(2), '3');
  assert.equal(getHotbarKeyLabel(8), '9');
  assert.equal(getHotbarKeyLabel(9), '0');
  assert.equal(getHotbarKeyLabel(10), '');
  assert.equal(getHotbarSlotIndexFromKeyCode('Digit1'), 0);
  assert.equal(getHotbarSlotIndexFromKeyCode('Digit4'), 3);
  assert.equal(getHotbarSlotIndexFromKeyCode('Digit0'), 9);
  assert.equal(getHotbarSlotIndexFromKeyCode('Minus'), -1);
});

test('equipping 3 or 4 weapons produces compact 1..3 / 1..4 hotbars and respects 10-weapon cap', () => {
  const owned = makeOwned(...WEAPON_ORDER);
  let bar: WeaponId[] = ['p17', 'smg', 'shotgun'];
  assert.equal(bar.length, 3);

  // Equip 4th weapon into open slot -> 1, 2, 3, 4
  const add4 = equipWeaponToHotbarSlot(bar, owned, 'rifle');
  assert.equal(add4.changed, true);
  assert.deepEqual(add4.hotbar, ['p17', 'smg', 'shotgun', 'rifle']);

  // Dragging unequipped sniper onto slot index 0 inserts at 1 and shifts others to 2..5
  const insertAt1 = equipWeaponToHotbarSlot(add4.hotbar, owned, 'sniper', 0);
  assert.equal(insertAt1.changed, true);
  assert.deepEqual(insertAt1.hotbar, ['sniper', 'p17', 'smg', 'shotgun', 'rifle']);

  // Fill up to max 10 weapons
  bar = buildDefaultHotbarFromOwned(owned);
  assert.equal(bar.length, MAX_EQUIPPED_WEAPONS);

  // Quick-equipping an 11th weapon without target slot does not exceed 10
  const extra = WEAPON_ORDER[10];
  const fullQuick = equipWeaponToHotbarSlot(bar, owned, extra);
  assert.equal(fullQuick.changed, false);
  assert.equal(fullQuick.hotbar.length, 10);

  // Dragging an 11th weapon directly onto slot 2 replaces slot 2 and reports displaced weapon
  const fullReplace = equipWeaponToHotbarSlot(bar, owned, extra, 1);
  assert.equal(fullReplace.changed, true);
  assert.equal(fullReplace.hotbar.length, 10);
  assert.equal(fullReplace.hotbar[1], extra);
  assert.equal(fullReplace.displaced, bar[1]);
});

test('dragging between equipped slots swaps hotkey positions and unequipping compacts cleanly', () => {
  const owned = makeOwned('p17', 'smg', 'shotgun', 'rifle');
  const start: WeaponId[] = ['p17', 'smg', 'shotgun', 'rifle'];

  // Drag shotgun (slot 3 / idx 2) onto slot 1 (idx 0)
  const swapped = equipWeaponToHotbarSlot(start, owned, 'shotgun', 0);
  assert.equal(swapped.changed, true);
  assert.deepEqual(swapped.hotbar, ['shotgun', 'smg', 'p17', 'rifle']);

  const swapped2 = swapHotbarSlots(swapped.hotbar, 1, 3);
  assert.deepEqual(swapped2, ['shotgun', 'rifle', 'p17', 'smg']);

  // Unequip slot 2 ('rifle') -> remaining 3 compact cleanly to slots 1, 2, 3
  const afterUnequip = unequipWeaponFromHotbar(swapped2, 'rifle');
  assert.equal(afterUnequip.removed, true);
  assert.deepEqual(afterUnequip.hotbar, ['shotgun', 'p17', 'smg']);

  // Cannot unequip the final remaining weapon
  const lastTry = unequipWeaponFromHotbar(['shotgun'], 'shotgun');
  assert.equal(lastTry.removed, false);
  assert.equal(lastTry.reason, 'last_weapon');
  assert.deepEqual(lastTry.hotbar, ['shotgun']);
});

test('sanitizeEquippedHotbar filters unowned/duplicates and guarantees at least one owned weapon', () => {
  const owned = makeOwned('p17', 'rifle');
  const clean = sanitizeEquippedHotbar(['rifle', 'shotgun', 'rifle', 'p17'], owned, 'p17');
  assert.deepEqual(clean, ['rifle', 'p17']);

  const fallback = sanitizeEquippedHotbar([], owned, 'rifle');
  assert.deepEqual(fallback, ['rifle']);
});
