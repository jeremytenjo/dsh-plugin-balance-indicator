import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allowed,apply,usageStatusFor} from '../claude.js';

const ctx = {webServer: {getOrigin: () => 'http://127.0.0.1:3080'}};

test('rejects external and cross-origin requests', () => {
  const req = {socket: {remoteAddress: '127.0.0.1'}, headers: {'x-dsh-claude': '1'}};
  assert.equal(allowed(ctx, req), true);
  assert.equal(allowed(ctx, {...req, headers: {}}), false);
  assert.equal(allowed(ctx, {...req, headers: {...req.headers, origin: 'https://evil.example'}}), false);
  assert.equal(allowed(ctx, {...req, socket: {remoteAddress: '10.0.0.1'}}), false);
  assert.equal(allowed(ctx, {...req, headers: {...req.headers, 'sec-fetch-site': 'cross-site'}}), false);
});

test('maps an expired usage read to its own status', () => {
  assert.equal(usageStatusFor({code: 'expired'}), 'expired');
  assert.equal(usageStatusFor({code: 'unavailable'}), 'unavailable');
  assert.equal(usageStatusFor(new Error('boom')), 'unavailable');
});

test('serves signed-out usage without leaking credentials', async () => {
  let handler;
  const host = {
    ...ctx,
    webServer: {...ctx.webServer, register: (route) => { handler = route.handler; return () => {}; }},
    effect: (fn) => fn(),
    credentials: {readRecord: async () => undefined, listRecords: async () => []},
    authorization: {describe: () => ({})},
  };
  apply(host);
  let body;
  const req = {method: 'GET', url: '/__dsh/claude?usage=1', socket: {remoteAddress: '127.0.0.1'}, headers: {'x-dsh-claude': '1'}, async *[Symbol.asyncIterator]() {}};
  await handler(req, {writeHead() {}, end(payload) { body = JSON.parse(payload); }});
  assert.deepEqual(body, {status: 'signed-out', buckets: []});
});
