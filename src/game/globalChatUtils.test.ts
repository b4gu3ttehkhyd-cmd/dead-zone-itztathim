import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkGlobalChatCooldown,
  createGlobalChatMessageId,
  formatGlobalChatTime,
  GLOBAL_CHAT_COOLDOWN_MS,
  MAX_GLOBAL_CHAT_LENGTH,
  mergeGlobalChatMessages,
  normalizeGlobalChatMessage,
  resolveGlobalChatSender,
  sanitizeGlobalChatText,
  type GlobalChatMessage,
} from './globalChatUtils.ts';

test('sanitizeGlobalChatText strips control chars, collapses spaces, and caps length', () => {
  assert.equal(sanitizeGlobalChatText('  hello\n\t\r  world  '), 'hello world');
  assert.equal(sanitizeGlobalChatText('   \u0000\u0007  '), '');
  const longText = 'A'.repeat(MAX_GLOBAL_CHAT_LENGTH + 45);
  assert.equal(sanitizeGlobalChatText(longText).length, MAX_GLOBAL_CHAT_LENGTH);
  assert.equal(sanitizeGlobalChatText(null), '');
});

test('resolveGlobalChatSender strictly uses account displayName and rejects guests/invalid names', () => {
  assert.equal(resolveGlobalChatSender(null), null);
  assert.equal(resolveGlobalChatSender(undefined), null);
  assert.equal(
    resolveGlobalChatSender({
      uid: 'user_123',
      displayName: 'ab', // too short (< 3)
      equippedTitle: null,
      equippedTitles: [],
    }),
    null
  );

  const valid = resolveGlobalChatSender({
    uid: 'uid_abc123',
    displayName: '  ItzTaThim  ',
    equippedTitle: 'rookie',
    equippedTitles: ['rookie'],
  });
  assert.ok(valid);
  assert.equal(valid.uid, 'uid_abc123');
  assert.equal(valid.displayName, 'ItzTaThim');
});

test('createGlobalChatMessageId produces Firestore-safe document IDs', () => {
  const id = createGlobalChatMessageId(1700000000000, 'abc123');
  assert.match(id, /^[a-zA-Z0-9_-]{1,128}$/);
  assert.ok(id.startsWith('gc_'));
});

test('mergeGlobalChatMessages deduplicates by id, sorts chronologically, and caps history', () => {
  const m1: GlobalChatMessage = {
    id: 'gc_1',
    uid: 'u1',
    displayName: 'AlphaOne',
    text: 'first',
    createdAtMs: 1000,
  };
  const m2: GlobalChatMessage = {
    id: 'gc_2',
    uid: 'u2',
    displayName: 'BravoTwo',
    text: 'second',
    createdAtMs: 2000,
  };
  const m2Dup: GlobalChatMessage = {
    id: 'gc_2',
    uid: 'u2',
    displayName: 'BravoTwo',
    text: 'second',
    createdAtMs: 2050,
  };
  const m3: GlobalChatMessage = {
    id: 'gc_3',
    uid: 'u1',
    displayName: 'AlphaOne',
    text: 'third',
    createdAtMs: 3000,
  };

  const merged = mergeGlobalChatMessages([[m3, m1], [m2Dup, m2]], 2);
  assert.equal(merged.length, 2);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['gc_2', 'gc_3']
  );
  assert.equal(merged[0].createdAtMs, 2000);
});

test('normalizeGlobalChatMessage rejects malformed payloads and sanitizes valid ones', () => {
  assert.equal(normalizeGlobalChatMessage(null), null);
  assert.equal(normalizeGlobalChatMessage({ id: 'gc_1', uid: 'u1', displayName: 'ab', text: 'hi' }), null);
  assert.equal(normalizeGlobalChatMessage({ id: 'gc_1', uid: 'u1', displayName: 'AlphaOne', text: '   ' }), null);

  const clean = normalizeGlobalChatMessage({
    id: 'gc_99',
    uid: 'uid_99',
    displayName: 'Sniper_99',
    text: '  ready for wave 61? \n',
    createdAtMs: 1700000000000,
  });
  assert.ok(clean);
  assert.equal(clean.displayName, 'Sniper_99');
  assert.equal(clean.text, 'ready for wave 61?');
});

test('checkGlobalChatCooldown enforces spam cooldown accurately', () => {
  assert.deepEqual(checkGlobalChatCooldown(0, 5000), { allowed: true, remainingMs: 0 });
  assert.deepEqual(checkGlobalChatCooldown(4500, 5000, GLOBAL_CHAT_COOLDOWN_MS), {
    allowed: false,
    remainingMs: GLOBAL_CHAT_COOLDOWN_MS - 500,
  });
  assert.deepEqual(checkGlobalChatCooldown(3000, 5000, GLOBAL_CHAT_COOLDOWN_MS), {
    allowed: true,
    remainingMs: 0,
  });
});

test('formatGlobalChatTime formats valid timestamps as HH:MM and guards invalid dates', () => {
  assert.equal(formatGlobalChatTime(Number.NaN), '--:--');
  const formatted = formatGlobalChatTime(new Date(2026, 0, 1, 9, 5).getTime());
  assert.equal(formatted, '09:05');
});
