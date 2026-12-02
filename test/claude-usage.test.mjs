import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeUsage,parseResetsAt,readUsage,usageFailureCode,usageReader} from '../claude-usage.js';

const payload = {
  five_hour: {utilization: 35, resets_at: '2026-02-06T22:00:00+00:00'},
  seven_day: {utilization: 13, resets_at: '2026-02-08T00:00:00.288792+00:00'},
  seven_day_opus: {utilization: 4, resets_at: null},
  extra_usage: {is_enabled: false},
};

test('maps windows to remaining percentages and reset seconds', () => {
  const result = normalizeUsage(payload);
  assert.equal(result.status, 'ready');
  const windows = result.buckets[0].windows;
  assert.deepEqual(windows.map((w) => [w.id, w.label, w.durationMinutes, w.remainingPercent]), [
    ['five_hour', '5-hour', 300, 65],
    ['seven_day', 'Weekly', 10080, 87],
    ['seven_day_opus', 'Opus', 10080, 96],
  ]);
  assert.equal(windows[0].resetsAt, 1770415200);
  assert.equal(windows[2].resetsAt, null);
});

test('clamps out-of-range utilization and skips unusable buckets', () => {
  const windows = normalizeUsage({
    five_hour: {utilization: 120},
    seven_day: {utilization: -5},
    seven_day_sonnet: {utilization: null},
    seven_day_oauth_apps: {utilization: 50},
  }).buckets[0].windows;
  assert.deepEqual(windows.map((w) => w.remainingPercent), [0, 100]);
});

test('reports no windows for an empty payload', () => {
  assert.deepEqual(normalizeUsage({}).buckets, []);
  assert.equal(parseResetsAt('not a date'), null);
  assert.equal(parseResetsAt(undefined), null);
});

test('classifies unauthorised responses as an expired sign-in', () => {
  assert.equal(usageFailureCode(401, ''), 'expired');
  assert.equal(usageFailureCode(403, '{"error":"authentication_error"}'), 'expired');
  assert.equal(usageFailureCode(500, 'boom'), 'unavailable');
  assert.equal(usageFailureCode(429, 'rate limited'), 'unavailable');
});

test('does not request usage without an OAuth grant', async () => {
  assert.equal((await readUsage(null)).status, 'signed-out');
  assert.equal((await readUsage({type: 'api_key', key: 'sk'})).status, 'signed-out');
  assert.equal((await readUsage({type: 'oauth'})).status, 'signed-out');
});

test('reads the endpoint and surfaces an expired grant as its own error', async () => {
  const ok = async () => new Response(JSON.stringify(payload), {status: 200});
  const result = await readUsage({type: 'oauth', access: 'token'}, {fetchImpl: ok});
  assert.equal(result.buckets[0].windows.length, 3);

  await assert.rejects(
    readUsage({type: 'oauth', access: 'token'}, {fetchImpl: async () => new Response('{}', {status: 401})}),
    (error) => error.name === 'UsageError' && error.code === 'expired',
  );
  await assert.rejects(
    readUsage({type: 'oauth', access: 'token'}, {fetchImpl: async () => new Response('', {status: 500})}),
    (error) => error.code === 'unavailable',
  );
});

test('caches a successful read and retries failures', async () => {
  let calls = 0;
  const credentials = {readRecord: async () => ({kind: 'grant', payload: {type: 'oauth', access: 'token'}})};
  const fetchImpl = async () => {
    calls += 1;
    return new Response(JSON.stringify(payload), {status: 200});
  };
  const read = usageReader(credentials, {fetchImpl});
  await read();
  await read();
  assert.equal(calls, 1);
  await read(true);
  assert.equal(calls, 2);

  const signedOut = usageReader({readRecord: async () => undefined}, {fetchImpl});
  assert.equal((await signedOut()).status, 'signed-out');
});
