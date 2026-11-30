const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../dist/NeverRun List Sync.user.js'), 'utf8');
const record = { sport_id: 'generated-id', timestamp: '2026-11-22T20:00:00+08:00' };
function browser({ records = [record], username = '123', target = '123', existing = [], hash, origin, frame = false } = {}) {
  const storage = new Map([['neverrun-username', username], ['neverrun-sport-ids', JSON.stringify(existing)]]);
  const encoded = Buffer.from(JSON.stringify({ version: 1, username: target, records })).toString('base64');
  let reloads = 0;
  const handlers = {};
  const nodes = new Map();
  const location = { origin: origin || 'https://doomshriek.5dbwat4.top', pathname: '/neverrun-saas/', search: '',
    hash: hash === undefined ? '#/?tab=submit&neverrun_import=' + encodeURIComponent(encoded) : hash,
    reload: () => reloads++ };
  const window = { addEventListener: (name, fn) => { handlers[name] = fn; } };
  window.self = window; window.top = frame ? {} : window;
  vm.runInNewContext(source, {
    window, location, URLSearchParams, Set,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    history: { state: { preserve: true }, replaceState: (_state, _title, url) => { location.hash = url.slice(url.indexOf('#')); } },
    atob: text => Buffer.from(text, 'base64').toString('binary'),
    document: { getElementById: id => nodes.get(id), createElement: () => ({ style: {} }),
      body: { appendChild: item => nodes.set(item.id, item) } }
  });
  return { storage, location, nodes, handlers, reloads: () => reloads,
    records: () => JSON.parse(storage.get('neverrun-sport-ids')) };
}
test('opening a handoff link adds the record before reload; preserves old items and route', () => {
  const old = { sport_id: 'old-id', timestamp: 'old-time', used: true };
  const b = browser({ existing: [old] });
  assert.deepEqual(b.records(), [old, { ...record, used: false }]);
  assert.equal(b.reloads(), 1);
  assert.equal(b.location.hash, '#/?tab=submit');
  b.handlers.pageshow();
  assert.equal(b.reloads(), 1);
});
test('reopening a notification does not duplicate or reset a submitted record', () => {
  const old = { ...record, used: true };
  const b = browser({ existing: [old] });
  assert.deepEqual(b.records(), [old]);
  assert.equal(b.reloads(), 0);
  assert.ok(!b.location.hash.includes('neverrun_import'));
});
test('different or missing account cannot receive records; no credentials/network required', () => {
  for (const username of ['', 'another-account']) {
    const b = browser({ username });
    assert.deepEqual(b.records(), []);
    assert.equal(b.reloads(), 0);
    assert.ok(b.location.hash.includes('neverrun_import'));
    assert.ok(b.nodes.get('neverrun-list-sync-notice').textContent.includes('账号'));
  }
});
test('wrong origin, subframes, malformed records and damaged local storage cannot mutate list', () => {
  for (const options of [{ origin: 'https://wrong.example' }, { frame: true }, { records: [{ sport_id: '', timestamp: 'bad' }] }, { existing: [null] }]) {
    const b = browser(options);
    assert.deepEqual(b.records(), options.existing || []);
    assert.equal(b.reloads(), 0);
  }
});
test('a new notification fragment imports into an already open tab', () => {
  const b = browser({ hash: '#/' });
  assert.equal(b.reloads(), 0);
  b.location.hash = '#/?neverrun_import=' + encodeURIComponent(Buffer.from(JSON.stringify({ version: 1, username: '123', records: [record] })).toString('base64'));
  b.handlers.hashchange();
  assert.deepEqual(b.records(), [{ ...record, used: false }]);
  assert.equal(b.reloads(), 1);
});
