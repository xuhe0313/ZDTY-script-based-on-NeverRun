const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { randomUUID, pbkdf2Sync, createDecipheriv } = require('node:crypto');
const code = fs.readFileSync(require('node:path').join(__dirname, '../dist/NeverRun Daily.js'), 'utf8');
test('built single file runs without Node, browser, WebView or downloaded dependencies', async () => {
  const credentialsKey = 'neverrun.iphone.v1.credentials';
  const storage = new Map([[credentialsKey, JSON.stringify({ username: 'demo', password: 'mock-password' })]]);
  const calls = [];
  const outputs = [];
  const notificationURLs = [];
  let complete = 0;
  let clock = Date.parse('2026-11-22T12:00:00Z');
  const context = vm.createContext({
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [clock])); }
      static now() { return clock; }
    },
    args: { shortcutParameter: 'run' }, config: { runsInApp: false },
    UUID: { string: randomUUID },
    Keychain: { contains: k => storage.has(k), get: k => storage.get(k), set: (k, v) => storage.set(k, v) },
    FileManager: { local: () => ({ documentsDirectory: () => '/local', joinPath: (a, b) => a + '/' + b,
      fileExists: () => false, createDirectory: () => {}, writeString: () => {} }) },
    Request: class {
      constructor(url) { this.url = url; }
      async loadString() {
        assert.equal(this.method, 'POST');
        assert.equal(this.onRedirect({ url: 'https://elsewhere.example' }), null);
        const body = JSON.parse(this.body);
        const name = this.url.split('/').at(-1);
        calls.push(name);
        if (name === 'getToken') {
          const encrypted = Buffer.from(body.password, 'base64');
          const key = pbkdf2Sync('neverrun__', 'neverrun', 100000, 32, 'sha256');
          const decipher = createDecipheriv('aes-256-cbc', key, encrypted.subarray(0, 16));
          assert.equal(Buffer.concat([decipher.update(encrypted.subarray(16)), decipher.final()]).toString(), 'mock-password');
        }
        this.response = { statusCode: 200 };
        if (name === 'submitSport') {
          assert.equal(this.headers.Accept, 'text/event-stream');
          assert.equal(this.timeoutInterval, 20);
          assert.deepEqual(body, { sport_id: 'mock-id', username: 'demo', token: 'verified', timestamp: '2026-11-22 20:00:00' });
          return [
            { type: 'success', step: 'savesports' },
            { type: 'success', step: 'sensor' },
            { type: 'done', sportId: 'mock-id' }
          ].map(event => 'data: ' + JSON.stringify(event) + '\n\n').join('');
        }
        return JSON.stringify({ getToken: { username: 'demo', token: 'token' },
          verifyToken: { xh: 'demo', token: 'verified' },
          requestSportId: { sport_id: 'mock-id', timestamp: '2026-11-22T12:00:00Z' } }[name]);
      }
    },
    Notification: class { async schedule() { notificationURLs.push(this.openURL); throw new Error('notifications denied'); } },
    Script: { setShortcutOutput: value => outputs.push(JSON.parse(value)), complete: () => complete++ }
  });
  await vm.runInContext('(async function(){' + code + '\n})()', context);
  assert.equal(complete, 1);
  assert.deepEqual(calls, ['getToken', 'verifyToken', 'requestSportId']);
  assert.equal(outputs[0].status, 'created');
  assert.equal(outputs[0].notificationScheduled, false);
  assert.equal(notificationURLs[0], outputs[0].websiteURL);
  assert.ok(notificationURLs[0].startsWith('https://doomshriek.5dbwat4.top/neverrun-saas/#/?neverrun_import='));
  await vm.runInContext('(async function(){' + code + '\n})()', context);
  assert.equal(outputs[1].status, 'existing');
  assert.equal(notificationURLs[1], outputs[1].websiteURL);
  assert.equal(calls.length, 3);
  clock += 45 * 60000;
  context.args.shortcutParameter = 'submit';
  await vm.runInContext('(async function(){' + code + '\n})()', context);
  assert.equal(outputs[2].status, 'submitted');
  assert.equal(notificationURLs[2], undefined);
  assert.deepEqual(calls.slice(3), ['getToken', 'verifyToken', 'submitSport']);
  await vm.runInContext('(async function(){' + code + '\n})()', context);
  assert.equal(outputs[3].status, 'already_submitted');
  assert.equal(calls.length, 6);
});
