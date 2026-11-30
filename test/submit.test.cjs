const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, pbkdf2Sync } = require('node:crypto');
const CryptoJS = require('crypto-js');
const createClient = require('../src/core.cjs');
const key = pbkdf2Sync('neverrun__', 'neverrun', 100000, 32, 'sha256').toString('hex');
const start = Date.parse('2026-11-22T12:00:00Z');
const events = [
  { type: 'info', step: 'auth' },
  { type: 'success', step: 'savesports' },
  { type: 'success', step: 'sensor' },
  { type: 'done', sportId: 'test-record' }
];
const sse = (list = events, separator = '\n\n') => list.map(event => 'data: ' + JSON.stringify(event)).join(separator) + separator;
async function fixture({ create = true } = {}) {
  const store = new Map();
  const calls = [];
  let now = start;
  const env = {
    now: () => now, uuid: randomUUID, get: key => store.get(key) ?? null,
    set: (key, value) => store.set(key, value), archive: () => {},
    request: async (url, body, options) => {
      const endpoint = url.split('/').at(-1);
      calls.push({ endpoint, body, options });
      const values = {
        getToken: { username: 'user', token: 'first-token' },
        verifyToken: { xh: 'user', token: 'verified-token' },
        requestSportId: { sport_id: 'test-record', timestamp: '2026-11-22T12:00:00Z' }
      };
      return { status: 200, body: endpoint === 'submitSport' ? sse() : JSON.stringify(values[endpoint]) };
    }
  };
  const client = createClient(env, CryptoJS, key);
  await client.setup('user', 'test-password');
  if (create) await client.run();
  calls.length = 0;
  return { client, env, calls, store, setTime: value => { now = value; } };
}
test('fixed 20:45 submission uses saved ID, refreshed credentials and original start time', async () => {
  const f = await fixture();
  f.setTime(start + 45 * 60000);
  const output = await f.client.submit();
  assert.equal(output.status, 'submitted');
  assert.deepEqual(f.calls.map(call => call.endpoint), ['getToken', 'verifyToken', 'submitSport']);
  assert.deepEqual(f.calls[2].body, { sport_id: 'test-record', username: 'user', token: 'verified-token', timestamp: '2026-11-22 20:00:00' });
  assert.deepEqual(f.calls[2].options, { submission: true });
  assert.equal(f.client.inspect().submissionStatus, 'submitted');
  assert.ok(!JSON.stringify(output).includes('verified-token'));
  await assert.rejects(f.client.websiteLink(), { code: 'SUBMITTED_OR_UNCERTAIN' });
});
test('actual 40 minute threshold, including creation delayed after scheduled time', async () => {
  const f = await fixture();
  f.setTime(start + 40 * 60000 - 1);
  assert.equal((await f.client.submit()).status, 'too_early');
  assert.equal(f.calls.length, 0);
  f.setTime(start + 40 * 60000);
  assert.equal((await f.client.submit()).status, 'submitted');
});
test('missing today or yesterday-only record never submits a backlog', async () => {
  const empty = await fixture({ create: false });
  assert.equal((await empty.client.submit()).status, 'nothing_to_submit');
  assert.equal(empty.calls.length, 0);
  const f = await fixture();
  f.setTime(start + 24 * 3600000);
  assert.equal((await f.client.submit()).status, 'nothing_to_submit');
  assert.equal(f.calls.length, 0);
});
test('submitted marker survives invocation and prevents a second upload', async () => {
  const f = await fixture();
  f.setTime(start + 45 * 60000);
  await f.client.submit();
  f.calls.length = 0;
  const fresh = createClient(f.env, CryptoJS, key);
  assert.equal((await fresh.submit()).status, 'already_submitted');
  assert.equal(f.calls.length, 0);
  assert.equal((await fresh.run()).status, 'existing');
});
test('timeout after request leaves unknown and cannot be automatically retried', async () => {
  const f = await fixture();
  f.setTime(start + 45 * 60000);
  const original = f.env.request;
  f.env.request = async (url, body, options) => {
    if (url.endsWith('submitSport')) {
      assert.equal(f.client.inspect().submissionStatus, 'pending');
      throw new Error('server could have accepted');
    }
    return original(url, body, options);
  };
  await assert.rejects(f.client.submit(), { code: 'SUBMIT_UNCERTAIN' });
  assert.equal(f.client.inspect().submissionStatus, 'unknown');
  f.calls.length = 0;
  await assert.rejects(f.client.submit(), { code: 'SUBMIT_UNCERTAIN' });
  assert.equal(f.calls.length, 0);
});
test('HTTP 200, done alone, partial success, errors, malformed frames and ID mismatch are not success', async () => {
  const failures = [
    { status: 200, body: '{}' },
    { status: 200, body: sse([{ type: 'done' }]) },
    { status: 200, body: sse(events.slice(0, 3)) },
    { status: 200, body: sse([...events, { type: 'error', step: 'sensor', message: 'sensitive' }]) },
    { status: 200, body: sse(events) + 'data: invalid\n\n' },
    { status: 200, body: sse([...events.slice(0, 3), { type: 'done', sportId: 'different-record' }]) },
    { status: 500, body: 'sensitive-body' }
  ];
  for (const failure of failures) {
    const f = await fixture();
    f.setTime(start + 45 * 60000);
    const original = f.env.request;
    f.env.request = (url, body, options) => url.endsWith('submitSport') ? Promise.resolve(failure) : original(url, body, options);
    await assert.rejects(f.client.submit(), error => error.code === 'SUBMIT_UNCERTAIN' && !error.message.includes('sensitive'));
    assert.equal(f.client.inspect().submissionStatus, 'unknown');
  }
});
test('SSE supports CRLF and the frontend line-based event format', async () => {
  for (const separator of ['\r\n\r\n', '\n']) {
    const f = await fixture();
    f.setTime(start + 45 * 60000);
    const original = f.env.request;
    f.env.request = (url, body, options) => url.endsWith('submitSport') ? Promise.resolve({ status: 200, body: sse(events, separator) }) : original(url, body, options);
    assert.equal((await f.client.submit()).status, 'submitted');
  }
});
test('authentication failure sends no submit and allows another attempt', async () => {
  const f = await fixture();
  f.setTime(start + 45 * 60000);
  const original = f.env.request;
  f.env.request = async () => ({ status: 401, body: 'invalid login' });
  await assert.rejects(f.client.submit(), { code: 'HTTP' });
  assert.equal(f.client.inspect().submissionStatus, 'idle');
  f.env.request = original;
  assert.equal((await f.client.submit()).status, 'submitted');
});
test('concurrent submissions sharing state do not both reach the upload endpoint', async () => {
  const f = await fixture();
  f.setTime(start + 45 * 60000);
  const results = await Promise.allSettled([f.client.submit(), f.client.submit()]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(f.calls.filter(call => call.endpoint === 'submitSport').length, 1);
});
test('save failure after a successful server response retains pending and blocks retry', async () => {
  const f = await fixture();
  f.setTime(start + 45 * 60000);
  const original = f.env.set;
  f.env.set = (key, value) => {
    const state = JSON.parse(value);
    if (state.submission && state.submission.status === 'submitted') throw new Error('keychain unavailable');
    original(key, value);
  };
  await assert.rejects(f.client.submit(), { code: 'SUBMIT_SAVE_FAILED' });
  assert.equal(f.client.inspect().submissionStatus, 'pending');
  await assert.rejects(f.client.submit(), { code: 'SUBMIT_UNCERTAIN' });
});
