import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGlobalChatRelayPacket } from './globalChatPeerRelay';
import type { GlobalChatMessage } from './globalChatUtils';

function makeMsg(id: string, text: string, createdAtMs: number): GlobalChatMessage {
  return {
    id,
    uid: 'uid_test_1',
    displayName: 'Viper4940',
    equippedTitle: null,
    equippedTitles: [],
    text,
    createdAtMs,
  };
}

test('applyGlobalChatRelayPacket appends new chat:post and emits forward packet', () => {
  const m1 = makeMsg('m_1', 'hello', 1000);
  const res = applyGlobalChatRelayPacket([], { type: 'chat:post', message: m1 });
  assert.equal(res.changed, true);
  assert.equal(res.next.length, 1);
  assert.equal(res.next[0].text, 'hello');
  assert.equal(res.forward?.type, 'chat:post');

  // Duplicate post is idempotent and does not re-forward
  const dup = applyGlobalChatRelayPacket(res.next, { type: 'chat:post', message: m1 });
  assert.equal(dup.changed, false);
  assert.equal(dup.forward, undefined);
  assert.equal(dup.next.length, 1);
});

test('applyGlobalChatRelayPacket merges chat:sync chronologically without duplicates', () => {
  const m1 = makeMsg('m_1', 'first', 1000);
  const m2 = makeMsg('m_2', 'second', 2000);
  const m3 = makeMsg('m_3', 'third', 3000);

  const res = applyGlobalChatRelayPacket([m2], { type: 'chat:sync', messages: [m3, m1, m2] });
  assert.equal(res.changed, true);
  assert.deepEqual(
    res.next.map((m) => m.id),
    ['m_1', 'm_2', 'm_3']
  );
});

test('applyGlobalChatRelayPacket removes message on chat:delete and forwards once', () => {
  const m1 = makeMsg('m_1', 'keep', 1000);
  const m2 = makeMsg('m_2', 'remove', 2000);

  const res = applyGlobalChatRelayPacket([m1, m2], { type: 'chat:delete', id: 'm_2' });
  assert.equal(res.changed, true);
  assert.deepEqual(
    res.next.map((m) => m.id),
    ['m_1']
  );
  assert.deepEqual(res.forward, { type: 'chat:delete', id: 'm_2' });

  // Deleting an already-gone id does not change state or forward
  const again = applyGlobalChatRelayPacket(res.next, { type: 'chat:delete', id: 'm_2' });
  assert.equal(again.changed, false);
  assert.equal(again.forward, undefined);
});
