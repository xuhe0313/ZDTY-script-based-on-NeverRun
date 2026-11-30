const fs = require('node:fs');
const path = require('node:path');
const { pbkdf2Sync, createHash } = require('node:crypto');
const { minify } = require('terser');
const root = path.join(__dirname, '..');
(async () => {
  const key = pbkdf2Sync('neverrun__', 'neverrun', 100000, 32, 'sha256').toString('hex');
  const vendor = fs.readFileSync(require.resolve('crypto-js/crypto-js.js'), 'utf8');
  const core = fs.readFileSync(path.join(root, 'src/core.cjs'), 'utf8');
  const wrap = async source => '(function(){const module={exports:{}};let exports=module.exports;' +
    (await minify(source, { ecma: 2017, format: { comments: false } })).code + ';return module.exports;})()';
  const script = fs.readFileSync(path.join(root, 'src/scriptable.js'), 'utf8')
    .replace("require('crypto-js')", await wrap(vendor))
    .replace("require('./core.cjs')", await wrap(core))
    .replace('__PROTOCOL_KEY_HEX__', key);
  const dist = path.join(root, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  for (const action of ['check', 'run', 'submit', 'status']) {
    fs.writeFileSync(path.join(dist, action + '.txt'), action + '\n', 'utf8');
  }
  const license = fs.readFileSync(path.join(root, 'node_modules/crypto-js/LICENSE'), 'utf8').replace(/[ \t]+$/gm, '');
  const complete = script + '\n/* Bundled CryptoJS 4.2.0 — MIT License\n' + license + '\n*/\n';
  fs.writeFileSync(path.join(dist, 'NeverRun Daily.js'), complete);
  fs.writeFileSync(path.join(dist, 'NeverRun Daily.txt'), complete);
  fs.writeFileSync(path.join(dist, 'SHA256.txt'), createHash('sha256').update(complete).digest('hex') + '  NeverRun Daily.js\n');
  const importer = fs.readFileSync(path.join(root, 'src/import-bookmark.js'), 'utf8');
  fs.writeFileSync(path.join(dist, 'Safari-import-bookmark.txt'), 'javascript:' + (await minify(importer)).code + '\n');
  fs.copyFileSync(path.join(root, 'src/safari-sync.user.js'), path.join(dist, 'NeverRun List Sync.user.js'));
  if (fs.existsSync(path.join(root, 'SAFARI-SYNC.md'))) {
    fs.copyFileSync(path.join(root, 'SAFARI-SYNC.md'), path.join(dist, 'Safari自动显示说明.txt'));
  }
  if (fs.existsSync(path.join(root, 'AUTO-SUBMIT.md'))) {
    fs.copyFileSync(path.join(root, 'AUTO-SUBMIT.md'), path.join(dist, '自动提交设置.txt'));
  }
  if (fs.existsSync(path.join(root, 'INSTALL.md'))) {
    fs.copyFileSync(path.join(root, 'INSTALL.md'), path.join(dist, '安装说明.txt'));
  }
  console.log('Built single-file Scriptable script: ' + Buffer.byteLength(complete) + ' bytes');
})().catch(error => { console.error(error); process.exitCode = 1; });
