const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const bookmark = fs.readFileSync(path.join(__dirname, '../dist/Safari-import-bookmark.txt'), 'utf8').trim().slice('javascript:'.length);
function run({ origin = 'https://doomshriek.5dbwat4.top', input, initial = [], confirm = true } = {}) {
  const data = new Map([['neverrun-username', 'plain-user'], ['neverrun-sport-ids', JSON.stringify(initial)]]);
  let reloads = 0;
  let prompts = 0;
  const messages = [];
  const payload = input === undefined ? Buffer.from(JSON.stringify({ sport_id: 'test-id', timestamp: '2026-11-22 20:00:00' })).toString('base64') : input;
  vm.runInNewContext(bookmark, {
    location: { origin, pathname: '/neverrun-saas/', reload: () => reloads++ },
    localStorage: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) },
    prompt: () => { prompts++; return payload; }, confirm: () => confirm, alert: x => messages.push(x),
    atob: x => Buffer.from(x, 'base64').toString('binary'), escape, decodeURIComponent
  });
  return { records: JSON.parse(data.get('neverrun-sport-ids')), reloads, prompts, messages };
}
test('bookmark imports existing payload to VueUse storage, preserving all existing records', () => {
  const existing = { sport_id: 'old', timestamp: 'old-time', used: true };
  const r = run({ initial: [existing] });
  assert.deepEqual(r.records, [existing, { sport_id: 'test-id', timestamp: '2026-11-22T20:00:00+08:00', used: false }]);
  assert.equal(r.reloads, 1);
});
test('bookmark rejects wrong origin and invalid payload, honors cancellation and duplicates', () => {
  assert.equal(run({ origin: 'https://elsewhere.example' }).prompts, 0);
  assert.equal(run({ input: 'not a valid payload' }).reloads, 0);
  assert.deepEqual(run({ confirm: false }).records, []);
  const existing = { sport_id: 'test-id', timestamp: '2026-11-22T20:00:00+08:00', used: true };
  const duplicate = run({ initial: [existing] });
  assert.equal(duplicate.reloads, 0);
  assert.deepEqual(duplicate.records, [existing]);
});
