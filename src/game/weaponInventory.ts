import { WEAPON_ORDER, WEAPONS, type WeaponId } from './config';

export const MAX_EQUIPPED_WEAPONS = 10;

export const HOTBAR_KEY_CODES: readonly string[] = [
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
  'Digit0',
];

/** Display hotkey label for slot index 0..9 ('1'..'9', '0' for 10th slot) */
export function getHotbarKeyLabel(slotIndex: number): string {
  if (slotIndex < 0 || slotIndex >= MAX_EQUIPPED_WEAPONS) return '';
  return slotIndex === 9 ? '0' : String(slotIndex + 1);
}

/** Map a KeyboardEvent.code ('Digit1'..'Digit9', 'Digit0') to a 0-based hotbar slot index, or -1 */
export function getHotbarSlotIndexFromKeyCode(code: string): number {
  return HOTBAR_KEY_CODES.indexOf(code);
}

/**
 * Sanitize an equipped hotbar list:
 * - Only valid, owned, unique WeaponIds
 * - Capped to MAX_EQUIPPED_WEAPONS (10)
 * - Always keeps at least 1 owned weapon (falls back to preferredCurrent or first owned weapon)
 */
export function sanitizeEquippedHotbar(
  hotbar: readonly WeaponId[] | undefined | null,
  ownedWeapons: Partial<Record<WeaponId, boolean>>,
  preferredCurrent?: WeaponId
): WeaponId[] {
  const seen = new Set<WeaponId>();
  const out: WeaponId[] = [];

  if (Array.isArray(hotbar)) {
    for (const rawId of hotbar) {
      if (out.length >= MAX_EQUIPPED_WEAPONS) break;
      const id = rawId as WeaponId;
      if (Object.prototype.hasOwnProperty.call(WEAPONS, id) && ownedWeapons[id] && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }

  if (out.length === 0) {
    if (preferredCurrent && preferredCurrent in WEAPONS && ownedWeapons[preferredCurrent]) {
      out.push(preferredCurrent);
    } else {
      for (const id of WEAPON_ORDER) {
        if (ownedWeapons[id]) {
          out.push(id);
          break;
        }
      }
    }
  }

  if (out.length === 0) {
    out.push('p17');
  }

  return out;
}

/**
 * Build a default hotbar from owned weapons (used when loading legacy saves without equippedHotbar)
 */
export function buildDefaultHotbarFromOwned(
  ownedWeapons: Partial<Record<WeaponId, boolean>>,
  preferredCurrent?: WeaponId
): WeaponId[] {
  const owned = WEAPON_ORDER.filter((id) => Boolean(ownedWeapons[id]));
  const sliced = owned.slice(0, MAX_EQUIPPED_WEAPONS);
  if (
    preferredCurrent &&
    ownedWeapons[preferredCurrent] &&
    !sliced.includes(preferredCurrent)
  ) {
    if (sliced.length >= MAX_EQUIPPED_WEAPONS) {
      sliced[MAX_EQUIPPED_WEAPONS - 1] = preferredCurrent;
    } else {
      sliced.push(preferredCurrent);
    }
  }
  return sanitizeEquippedHotbar(sliced, ownedWeapons, preferredCurrent);
}

export interface EquipSlotResult {
  hotbar: WeaponId[];
  displaced?: WeaponId;
  changed: boolean;
}

/**
 * Equip or reposition an owned weapon into the player's hotbar:
 * - If already in the hotbar and dropped on another occupied slot, swaps the two slots.
 * - If already in the hotbar and dropped past the end, moves it to the end.
 * - If unequipped and dropped on an occupied slot:
 *     - When hotbar has room (< 10), inserts at targetSlotIndex so existing guns shift cleanly.
 *     - When hotbar is full (10), replaces targetSlotIndex and returns `displaced`.
 * - If unequipped and dropped on an open slot (or no target specified):
 *     - Appends to the end if room (< 10), otherwise returns unchanged (unless explicit target < 10).
 */
export function equipWeaponToHotbarSlot(
  currentHotbar: readonly WeaponId[],
  ownedWeapons: Partial<Record<WeaponId, boolean>>,
  weaponId: WeaponId,
  targetSlotIndex?: number
): EquipSlotResult {
  if (!(weaponId in WEAPONS) || !ownedWeapons[weaponId]) {
    return { hotbar: [...currentHotbar], changed: false };
  }

  const next = sanitizeEquippedHotbar(currentHotbar, ownedWeapons);
  const existingIdx = next.indexOf(weaponId);

  if (existingIdx !== -1) {
    if (targetSlotIndex === undefined) {
      return { hotbar: next, changed: false };
    }
    const clampedTarget = Math.max(0, Math.min(next.length - 1, targetSlotIndex));
    if (clampedTarget === existingIdx) {
      return { hotbar: next, changed: false };
    }
    // Swap the two occupied slots so dragging slot A onto slot B behaves intuitively
    const tmp = next[clampedTarget];
    next[clampedTarget] = next[existingIdx];
    next[existingIdx] = tmp;
    return { hotbar: next, changed: true };
  }

  // Weapon is currently unequipped
  if (targetSlotIndex !== undefined && targetSlotIndex >= 0 && targetSlotIndex < next.length) {
    if (next.length < MAX_EQUIPPED_WEAPONS) {
      next.splice(targetSlotIndex, 0, weaponId);
      return { hotbar: next, changed: true };
    }
    const displaced = next[targetSlotIndex];
    next[targetSlotIndex] = weaponId;
    return { hotbar: next, displaced, changed: true };
  }

  // Dropped onto an empty slot past current length (or quick-equip)
  if (next.length < MAX_EQUIPPED_WEAPONS) {
    next.push(weaponId);
    return { hotbar: next, changed: true };
  }

  // Full 10/10 and no specific occupied slot chosen
  return { hotbar: next, changed: false };
}

/**
 * Unequip a weapon from the hotbar while preserving order of remaining weapons (auto-compacts 1..N).
 * Prevents removing the final equipped weapon so the player always has at least 1 weapon ready.
 */
export function unequipWeaponFromHotbar(
  currentHotbar: readonly WeaponId[],
  weaponId: WeaponId
): { hotbar: WeaponId[]; removed: boolean; reason?: 'last_weapon' | 'not_equipped' } {
  const idx = currentHotbar.indexOf(weaponId);
  if (idx === -1) {
    return { hotbar: [...currentHotbar], removed: false, reason: 'not_equipped' };
  }
  if (currentHotbar.length <= 1) {
    return { hotbar: [...currentHotbar], removed: false, reason: 'last_weapon' };
  }
  const next = currentHotbar.filter((id) => id !== weaponId);
  return { hotbar: next, removed: true };
}

/** Swap two occupied hotbar slot indices cleanly */
export function swapHotbarSlots(
  currentHotbar: readonly WeaponId[],
  fromIndex: number,
  toIndex: number
): WeaponId[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= currentHotbar.length ||
    toIndex >= currentHotbar.length
  ) {
    return [...currentHotbar];
  }
  const next = [...currentHotbar];
  const tmp = next[fromIndex];
  next[fromIndex] = next[toIndex];
  next[toIndex] = tmp;
  return next;
}
