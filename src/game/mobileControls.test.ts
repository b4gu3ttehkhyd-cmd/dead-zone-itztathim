import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MOBILE_LAYOUT,
  MOBILE_CONTROL_IDS,
  PORTRAIT_MOBILE_LAYOUT,
  resolveGraphicsProfile,
  resolveMobileSlotForOrientation,
} from './config.ts';

test('mobile layout has every required touch control in both orientations', () => {
  for (const id of ['joystick','fire','ads','jump','sprint','interact','reload','melee','barricade','weaponBar'] as const) {
    assert.ok(MOBILE_CONTROL_IDS.includes(id), id);
    assert.ok(DEFAULT_MOBILE_LAYOUT.controls[id], `landscape ${id}`);
    assert.ok(PORTRAIT_MOBILE_LAYOUT.controls[id], `portrait ${id}`);
    const slot = resolveMobileSlotForOrientation(DEFAULT_MOBILE_LAYOUT, id, true);
    assert.ok(slot.x >= 4 && slot.x <= 96 && slot.y >= 5 && slot.y <= 95, `${id} on screen`);
  }
});

test('phone never gets PC-Max rendering, even with realistic theme forced', () => {
  const phone = resolveGraphicsProfile({ isMobile: true, isLowEnd: false, cores: 8, themeMode: 'realistic', graphicsMode: 'pcmax' });
  assert.equal(phone.pcMax, false);
  assert.equal(phone.realistic, true, 'black tactical models still allowed on phone');
  assert.equal(phone.dprCap, 1);
  assert.equal(phone.zombieCap, 40);
  assert.equal(phone.zombieModelCap, 8);
  assert.equal(phone.shadows, false);
});

test('desktop PC Max and Chromebook profiles unchanged', () => {
  const pc = resolveGraphicsProfile({ isMobile: false, isLowEnd: false, cores: 8, themeMode: 'auto', graphicsMode: 'auto' });
  assert.deepEqual([pc.pcMax, pc.realistic, pc.dprCap, pc.zombieCap], [true, true, 2, 84]);
  const chrome = resolveGraphicsProfile({ isMobile: false, isLowEnd: true, cores: 4, themeMode: 'auto', graphicsMode: 'auto' });
  assert.deepEqual([chrome.pcMax, chrome.realistic, chrome.dprCap, chrome.zombieCap], [false, false, 1, 56]);
});
