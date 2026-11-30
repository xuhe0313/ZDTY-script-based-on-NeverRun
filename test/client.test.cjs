const test = require('node:test');
const assert = require('node:assert/strict');
const { pbkdf2Sync, createDecipheriv, randomUUID, webcrypto } = require('node:crypto');
const CryptoJS = require('crypto-js');
const createClient = require('../src/core.cjs');
const key = pbkdf2Sync('neverrun__', 'neverrun', 100000, 32, 'sha256');
const fixtureTime = Date.parse('2026-11-22T12:00:00Z');
function fixture(options = {}) {
  const store = new Map();
  const requests = [];
  let now = fixtureTime;
  const env = {
    now: () => now, uuid: randomUUID,
    get: name => store.has(name) ? store.get(name) : null,
    set: (name, value) => store.set(name, value),
    archive: () => {},
    request: async (url, body) => {
      const endpoint = url.split('/').at(-1);
      requests.push({ endpoint, body, url });
      if (options.request) {
        const override = await options.request(endpoint, body);
        if (override) return override;
      }
      const responses = {
        getToken: { username: 'verified-user', token: 'token-1' },
        verifyToken: { xh: 'canonical-user', token: 'token-2' },
        requestSportId: { sport_id: 'id-123', timestamp: '2026-11-22T12:00:00Z' }
      };
      return { status: 200, body: JSON.stringify(responses[endpoint]) };
    }
  };
  const client = createClient(env, CryptoJS, key.toString('hex'));
  return { client, env, store, requests, advance: ms => { now += ms; } };
}
async function configured(options) {
  const f = fixture(options);
  await f.client.setup('example-user', 'test-only-password');
  f.requests.length = 0;
  return f;
}
test('password envelope interoperates with original WebCrypto PBKDF2/AES-CBC protocol', async () => {
  const f = fixture();
  const material = await webcrypto.subtle.importKey('raw', Buffer.from('neverrun__'), 'PBKDF2', false, ['deriveKey']);
  const cryptoKey = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt: Buffer.from('neverrun'), iterations: 100000, hash: 'SHA-256' }, material, { name: 'AES-CBC', length: 256 }, false, ['decrypt']);
  for (const password of ['ascii-test', '空格 test🔒', 'a'.repeat(64)]) {
    const envelope = Buffer.from(f.client.encodePassword(password), 'base64');
    const plain = await webcrypto.subtle.decrypt({ name: 'AES-CBC', iv: envelope.subarray(0, 16) }, cryptoKey, envelope.subarray(16));
    assert.equal(Buffer.from(plain).toString(), password);
  }
  assert.notEqual(f.client.encodePassword('same'), f.client.encodePassword('same'));
});
test('setup and check only refresh and verify; use verified response credentials for creation', async () => {
  const f = await configured();
  await f.client.check();
  assert.deepEqual(f.requests.map(r => r.endpoint), ['getToken', 'verifyToken']);
  f.requests.length = 0;
  const output = await f.client.run();
  assert.equal(output.status, 'created');
  assert.deepEqual(f.requests.map(r => r.endpoint), ['getToken', 'verifyToken', 'requestSportId']);
  assert.deepEqual(f.requests[2].body, { username: 'canonical-user', token: 'token-2' });
  const decoded = JSON.parse(Buffer.from(output.payload, 'base64').toString());
  assert.deepEqual(decoded, { sport_id: 'id-123', timestamp: '2026-11-22 20:00:00' });
  assert.equal(f.client.inspect().payload, output.payload);
  assert.ok(f.requests.every(r => r.url.startsWith('https://doomshriek.5dbwat4.top/neverrun-saas/api/')));
});
test('same account/date skip persists across script invocations; next China date runs', async () => {
  const f = await configured();
  await f.client.run();
  f.requests.length = 0;
  const nextClient = createClient(f.env, CryptoJS, key.toString('hex'));
  assert.equal((await nextClient.run()).status, 'existing');
  assert.equal(f.requests.length, 0);
  f.advance(4 * 3600000);
  assert.equal(nextClient.day(), '2026-11-23');
  assert.equal((await nextClient.run()).status, 'created');
});
test('pending is durable before mutation; ambiguous timeout blocks any automatic retry', async () => {
  let f;
  f = await configured({ request: async endpoint => {
    if (endpoint === 'requestSportId') {
      assert.equal(f.client.inspect().status, 'pending');
      throw new Error('server may have accepted it, includes secret token');
    }
  } });
  await assert.rejects(f.client.run(), { code: 'UNCERTAIN' });
  assert.equal(f.client.inspect().status, 'unknown');
  const count = f.requests.length;
  await assert.rejects(f.client.run(), { code: 'UNCERTAIN' });
  assert.equal(f.requests.length, count);
  f.client.resetUnknown();
  assert.equal(f.client.inspect().status, 'idle');
});
test('malformed success and HTTP error during creation both require manual resolution', async () => {
  for (const response of [{ status: 200, body: '{}' }, { status: 500, body: 'secret' }, { status: 200, body: '<html>login</html>' }]) {
    const f = await configured({ request: async endpoint => endpoint === 'requestSportId' ? response : null });
    await assert.rejects(f.client.run(), { code: 'UNCERTAIN' });
    assert.equal(f.client.inspect().status, 'unknown');
  }
});
test('authentication failure never creates, does not expose response, permits a later retry', async () => {
  const f = await configured();
  const original = f.env.request;
  f.env.request = async () => ({ status: 401, body: 'sensitive-server-response' });
  await assert.rejects(f.client.run(), error => error.code === 'HTTP' && !error.message.includes('sensitive'));
  assert.equal(f.client.inspect().status, 'idle');
  f.env.request = original;
  assert.equal((await f.client.run()).status, 'created');
});
test('concurrent invocations sharing the store cannot both create in normal overlap', async () => {
  const f = await configured();
  const results = await Promise.allSettled([f.client.run(), f.client.run()]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(f.requests.filter(r => r.endpoint === 'requestSportId').length, 1);
});
test('archive/notification-independent durable journal; no token or password in record output', async () => {
  const f = await configured();
  f.env.archive = () => { throw new Error('disk full'); };
  const result = await f.client.run();
  assert.equal(result.status, 'created');
  assert.ok(!JSON.stringify(result).includes('token-'));
  assert.ok(!JSON.stringify(result).includes('test-only-password'));
  assert.equal((await f.client.run()).status, 'existing');
});
test('state-write failure prevents creation; post-creation save failure keeps pending guard', async () => {
  const f = await configured();
  const write = f.env.set;
  f.env.set = () => { throw new Error('keychain inaccessible'); };
  await assert.rejects(f.client.run());
  assert.equal(f.requests.length, 0);
  f.env.set = (key, value) => {
    if (JSON.parse(value).status === 'success') throw new Error('keychain inaccessible');
    write(key, value);
  };
  await assert.rejects(f.client.run(), { code: 'SAVE_FAILED' });
  assert.equal(f.client.inspect().status, 'pending');
  await assert.rejects(f.client.run(), { code: 'UNCERTAIN' });
});
test('midnight crossing and missing credentials cannot create records', async () => {
  const empty = fixture();
  await assert.rejects(empty.client.run(), { code: 'SETUP_REQUIRED' });
  assert.equal(empty.requests.length, 0);
  const f = await configured();
  const request = f.env.request;
  f.env.request = async (url, body) => {
    if (url.endsWith('getToken')) f.advance(24 * 3600000);
    return request(url, body);
  };
  await assert.rejects(f.client.run(), { code: 'DATE_CHANGED' });
  assert.equal(f.requests.some(r => r.endpoint === 'requestSportId'), false);
});
test('timezone-less server timestamp is treated as China time', async () => {
  const f = await configured({ request: async endpoint => endpoint === 'requestSportId' ? { status: 200, body: JSON.stringify({ sport_id: 'x', timestamp: '2026-11-22 20:00:00' }) } : null });
  assert.equal((await f.client.run()).record.timestamp, '2026-11-22 20:00:00');
});
test('website handoff contains verified account and saved record, never auth secrets', async () => {
  const f = await configured();
  await f.client.run();
  f.requests.length = 0;
  const link = await f.client.websiteLink();
  const url = new URL(link);
  assert.equal(url.origin + url.pathname, 'https://doomshriek.5dbwat4.top/neverrun-saas/');
  assert.equal(url.search, '');
  const encoded = new URLSearchParams(url.hash.slice(url.hash.indexOf('?') + 1)).get('neverrun_import');
  const payload = JSON.parse(Buffer.from(encoded, 'base64').toString());
  assert.deepEqual(payload, { version: 1, username: 'canonical-user', records: [{ sport_id: 'id-123', timestamp: '2026-11-22T20:00:00+08:00' }] });
  assert.equal(f.requests.length, 0);
  assert.ok(!JSON.stringify(payload).includes('token-'));
  assert.ok(!JSON.stringify(payload).includes('test-only-password'));
});
test('v1.0 records gain verified account binding without creating a new record', async () => {
  const f = await configured();
  await f.client.run();
  for (const [key, value] of f.store) {
    const parsed = JSON.parse(value);
    if (parsed.status === 'success') {
      delete parsed.websiteUsername;
      f.store.set(key, JSON.stringify(parsed));
    }
  }
  f.requests.length = 0;
  assert.ok((await f.client.websiteLink()).includes('neverrun_import='));
  assert.deepEqual(f.requests.map(item => item.endpoint), ['getToken', 'verifyToken']);
  f.requests.length = 0;
  await f.client.websiteLink();
  assert.equal(f.requests.length, 0);
});
