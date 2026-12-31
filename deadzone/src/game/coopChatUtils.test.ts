import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_COOP_CHAT_LENGTH,
  sanitizeChatText,
  appendChatMessageIdempotent,
  mergeChatHistory,
  shouldOpenChatOnKey,
} from './coopChatUtils';
import type { CoopChatMessage } from './multiplayerTypes';

function makeMsg(id: string, text: string, timestamp: number): CoopChatMessage {
  return {
    id,
    senderId: 'p1',
    senderName: 'SWAT-1',
    badgeColor: 0x38bdf8,
    text,
    timestamp,
  };
}

test('sanitizeChatText trims, collapses whitespace, strips control chars, and caps length', () => {
  assert.equal(sanitizeChatText('   hello   world \n\t '), 'hello world');
  assert.equal(sanitizeChatText('   \x00\x1f  '), '');
  assert.equal(sanitizeChatText(null), '');
  const longText = 'a'.repeat(MAX_COOP_CHAT_LENGTH + 40);
  assert.equal(sanitizeChatText(longText).length, MAX_COOP_CHAT_LENGTH);
});

test('appendChatMessageIdempotent deduplicates by id and caps history', () => {
  const m1 = makeMsg('m1', 'first', 100);
  const m2 = makeMsg('m2', 'second', 200);
  const m3 = makeMsg('m3', 'third', 300);

  let hist = appendChatMessageIdempotent([], m1, 2);
  hist = appendChatMessageIdempotent(hist, m1, 2); // duplicate ignored
  assert.equal(hist.length, 1);

  hist = appendChatMessageIdempotent(hist, m2, 2);
  hist = appendChatMessageIdempotent(hist, m3, 2);
  assert.deepEqual(
    hist.map((m) => m.id),
    ['m2', 'm3']
  );
});

test('mergeChatHistory merges out-of-order history idempotently without duplicates', () => {
  const local = [makeMsg('m2', 'hello', 200), makeMsg('m3', 'watch out', 300)];
  const remote = [makeMsg('m1', 'joined', 100), makeMsg('m2', 'hello', 200)];
  const merged = mergeChatHistory(local, remote, 10);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['m1', 'm2', 'm3']
  );
});

test('shouldOpenChatOnKey matches plain slash outside form controls only', () => {
  assert.equal(shouldOpenChatOnKey({ key: '/', code: 'Slash' }), true);
  assert.equal(shouldOpenChatOnKey({ key: '?', code: 'Slash' }), true);
  assert.equal(shouldOpenChatOnKey({ key: '/', code: 'Slash', ctrlKey: true }), false);
  assert.equal(shouldOpenChatOnKey({ key: '/', code: 'Slash', repeat: true }), false);
  assert.equal(shouldOpenChatOnKey({ key: 'a', code: 'KeyA' }), false);
  assert.equal(
    shouldOpenChatOnKey({ key: '/', code: 'Slash', target: { tagName: 'INPUT' } }),
    false
  );
  assert.equal(
    shouldOpenChatOnKey({ key: '/', code: 'Slash', target: { tagName: 'DIV', isContentEditable: true } }),
    false
  );
  assert.equal(
    shouldOpenChatOnKey({ key: '/', code: 'Slash', target: { tagName: 'CANVAS' } }),
    true
  );
});
