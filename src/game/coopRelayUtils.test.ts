import test from 'node:test';
import assert from 'node:assert/strict';
import {
  httpBaseToWsUrl,
  isRelayMessage,
  resolveCoopWsUrl,
  resolveExpressApiBase,
  sanitizeRelayPeerId,
  sanitizeRelayRoomCode,
} from './coopRelayUtils';

test('httpBaseToWsUrl converts http and https origins cleanly', () => {
  assert.equal(httpBaseToWsUrl('http://localhost:3000'), 'ws://localhost:3000/ws');
  assert.equal(
    httpBaseToWsUrl('https://ais-dev-demo.europe-west2.run.app/'),
    'wss://ais-dev-demo.europe-west2.run.app/ws'
  );
  assert.equal(httpBaseToWsUrl('https://sites.google.com/view/test'), null);
  assert.equal(httpBaseToWsUrl('blob:https://example.com/123'), null);
});

test('resolveCoopWsUrl handles same-origin, FULL SCREEN blob popout, and Google Sites', () => {
  // Normal localhost tab
  assert.equal(
    resolveCoopWsUrl({
      protocol: 'http:',
      host: 'localhost:3000',
      hostname: 'localhost',
      origin: 'http://localhost:3000',
    }),
    'ws://localhost:3000/ws'
  );

  // Normal Cloud Run HTTPS tab
  assert.equal(
    resolveCoopWsUrl({
      protocol: 'https:',
      host: 'ais-pre-abc.europe-west2.run.app',
      hostname: 'ais-pre-abc.europe-west2.run.app',
      origin: 'https://ais-pre-abc.europe-west2.run.app',
    }),
    'wss://ais-pre-abc.europe-west2.run.app/ws'
  );

  // FULL SCREEN blob: popout with injected __DZ_API_BASE__
  assert.equal(
    resolveCoopWsUrl({
      protocol: 'blob:',
      host: '',
      hostname: '',
      origin: 'null',
      apiBase: 'https://ais-pre-abc.europe-west2.run.app',
    }),
    'wss://ais-pre-abc.europe-west2.run.app/ws'
  );

  // Standalone HTML file without API base
  assert.equal(
    resolveCoopWsUrl({
      protocol: 'file:',
      host: '',
      hostname: '',
      origin: 'null',
      apiBase: '',
    }),
    null
  );

  // Google Sites sandbox without API base -> null (uses pure PeerJS)
  assert.equal(
    resolveCoopWsUrl({
      protocol: 'https:',
      host: '1234-atari-embeds.googleusercontent.com',
      hostname: '1234-atari-embeds.googleusercontent.com',
      origin: 'https://1234-atari-embeds.googleusercontent.com',
      apiBase: '',
    }),
    null
  );

  // GitHub Pages static site without API base -> null (uses pure PeerJS)
  assert.equal(
    resolveCoopWsUrl({
      protocol: 'https:',
      host: 'myuser.github.io',
      hostname: 'myuser.github.io',
      origin: 'https://myuser.github.io',
      apiBase: '',
    }),
    null
  );
});

test('resolveExpressApiBase returns empty string on same-origin and origin on blob popout', () => {
  assert.equal(
    resolveExpressApiBase({
      protocol: 'http:',
      host: 'localhost:3000',
      hostname: 'localhost',
      origin: 'http://localhost:3000',
    }),
    ''
  );
  assert.equal(
    resolveExpressApiBase({
      protocol: 'blob:',
      host: '',
      hostname: '',
      origin: 'null',
      apiBase: 'https://ais-dev-demo.run.app/',
    }),
    'https://ais-dev-demo.run.app'
  );
  assert.equal(
    resolveExpressApiBase({
      protocol: 'https:',
      host: 'abc.googleusercontent.com',
      hostname: 'abc.googleusercontent.com',
      origin: 'https://abc.googleusercontent.com',
    }),
    null
  );
  assert.equal(
    resolveExpressApiBase({
      protocol: 'https:',
      host: 'myuser.github.io',
      hostname: 'myuser.github.io',
      origin: 'https://myuser.github.io',
    }),
    null
  );
});

test('sanitizeRelayRoomCode, sanitizeRelayPeerId, and isRelayMessage validate inputs', () => {
  assert.equal(sanitizeRelayRoomCode('ab-39!k'), 'AB39K');
  assert.equal(sanitizeRelayRoomCode(null), '');
  assert.equal(sanitizeRelayPeerId('guest_123-abc!@#'), 'guest_123-abc');
  assert.equal(isRelayMessage({ type: 'relay:join', code: 'ABCDE' }), true);
  assert.equal(isRelayMessage({ type: 'room:join', code: 'ABCDE' }), false);
  assert.equal(isRelayMessage(null), false);
});
