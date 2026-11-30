// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: calendar-check;
// NeverRun Daily v1.2 — 首次请在 Scriptable 内点击运行，选择“配置账号”。
// 快捷指令：Scriptable / Run Script；参数 run；关闭 Run In App。
// run 创建；submit 提交今天已满 40 分钟的记录。账号信息只在本机输入。

const CryptoJS = require('crypto-js');
const createClient = require('./core.cjs');
const protocolKeyHex = '__PROTOCOL_KEY_HEX__';

const env = {
  now: () => Date.now(),
  uuid: () => UUID.string(),
  get: key => Keychain.contains(key) ? Keychain.get(key) : null,
  set: (key, value) => Keychain.set(key, value),
  request: async (url, body, options = {}) => {
    const request = new Request(url);
    request.method = 'POST';
    request.headers = { 'Content-Type': 'application/json', Accept: options.submission ? 'text/event-stream' : 'application/json' };
    request.body = JSON.stringify(body);
    request.timeoutInterval = options.submission ? 20 : 12;
    request.onRedirect = () => null;
    const responseBody = await request.loadString();
    return { status: request.response && request.response.statusCode, body: responseBody };
  },
  archive: (account, output) => {
    const fm = FileManager.local();
    const folder = fm.joinPath(fm.documentsDirectory(), 'NeverRun Records/' + account);
    if (!fm.fileExists(folder)) fm.createDirectory(folder, true);
    fm.writeString(fm.joinPath(folder, output.date + '.json'), JSON.stringify(output, null, 2));
  }
};
const client = createClient(env, CryptoJS, protocolKeyHex);

async function message(title, body) {
  const alert = new Alert();
  alert.title = title;
  alert.message = body;
  alert.addAction('好');
  await alert.presentAlert();
}
async function notify(body, openURL) {
  try {
    const notification = new Notification();
    notification.title = 'NeverRun 定时记录';
    notification.body = body;
    if (openURL) notification.openURL = openURL;
    notification.sound = 'default';
    await notification.schedule();
    return true;
  } catch (_) { return false; }
}
async function showRecord(output) {
  if (!output.payload) { await message('记录状态', output.message); return; }
  if (['pending', 'unknown', 'submitted'].includes(output.submissionStatus)) {
    await message('记录状态', output.message + '\n编号：' + output.record.sport_id + '\n提交状态：' + output.submissionStatus);
    return;
  }
  const alert = new Alert();
  alert.title = output.date + ' 的记录';
  alert.message = '编号：' + output.record.sport_id + '\n时间（北京时间）：' + output.record.timestamp + '\n\n安装随包提供的 Safari 同步扩展脚本后，打开网站可自动加入列表。尚未提交上传。';
  alert.addAction('打开网站（自动导入）');
  alert.addAction('复制 payload');
  alert.addCancelAction('关闭');
  const choice = await alert.presentAlert();
  if (choice === 0) {
    Safari.open(await client.websiteLink(output.date));
  } else if (choice === 1) {
    Pasteboard.copyString(output.payload);
    await message('已复制', '请到原网页选择 Input your payload 并粘贴。');
  }
}
async function configure() {
  const alert = new Alert();
  alert.title = '配置账号';
  alert.message = '与网页 Refetch token 相同：登录信息会发给 doomshriek.5dbwat4.top 验证。账号和密码保存在 Scriptable 钥匙串；脚本文件与记录文件不含密码。本次只测试登录，不创建记录。';
  alert.addTextField('ZJUAM 用户名');
  alert.addSecureTextField('密码');
  alert.addAction('验证并保存');
  alert.addCancelAction('取消');
  if (await alert.presentAlert() < 0) return null;
  return await client.setup(alert.textFieldValue(0), alert.textFieldValue(1));
}
async function interactive() {
  const menu = new Alert();
  menu.title = 'NeverRun 定时记录';
  menu.message = '定时由快捷指令触发：20:00 run 创建，20:45 submit 提交。';
  ['配置或更换账号', '测试登录（不创建）', '立即创建今天的记录', '查看今天／打开网站', '按日期查看记录', '解除今天的待核对状态', '提交今天的记录（至少满40分钟）'].forEach(x => menu.addAction(x));
  menu.addCancelAction('取消');
  const selection = await menu.presentSheet();
  let output;
  if (selection === 0) output = await configure();
  else if (selection === 1) output = await client.check();
  else if (selection === 2) output = await client.run();
  else if (selection === 3) { await showRecord(client.inspect()); return; }
  else if (selection === 4) {
    const date = new Alert();
    date.title = '查看历史记录';
    date.addTextField('YYYY-MM-DD', client.day());
    date.addAction('查看');
    date.addCancelAction('取消');
    if (await date.presentAlert() === 0) await showRecord(client.inspect(date.textFieldValue(0).trim()));
    return;
  } else if (selection === 6) {
    output = await client.submit();
  } else if (selection === 5) {
    const confirm = new Alert();
    confirm.title = '核对后才允许重试';
    confirm.message = '请求超时不代表服务端未创建。只有已核实没有创建记录，才解除限制；原网页的本地列表不能证明服务端没有创建。无法核实时请保留限制。';
    confirm.addDestructiveAction('已核实未创建，允许重试');
    confirm.addCancelAction('保留限制');
    if (await confirm.presentAlert() === 0) output = client.resetUnknown();
  }
  if (output) {
    if (output.record) {
      await attachWebsite(output);
      await notify(output.message, output.websiteURL);
    }
    await message('执行结果', output.message);
  }
}
async function attachWebsite(output) {
  if (!output.record) return;
  if (['pending', 'unknown', 'submitted'].includes(output.submissionStatus)) return;
  try {
    output.websiteURL = await client.websiteLink(output.date);
    output.message += ' 点此通知在 Safari 打开原网站，扩展会自动导入列表。';
  } catch (_) {
    output.message += ' 网站导入链接暂未生成，记录已保存；请在脚本菜单中查看。';
  }
}
async function main() {
  // Explicit parameters also run headlessly when Run In App is accidentally enabled.
  const parameter = args.shortcutParameter;
  const action = parameter === null || parameter === undefined ? '' : String(parameter).trim().toLowerCase();
  if (!action && config.runsInApp) { await interactive(); return; }
  if (!['run', 'submit', 'check', 'status'].includes(action)) {
    throw Object.assign(new Error('参数文件：run 创建；submit 提交；check 测试登录；status 查看今天。'), { code: 'INPUT' });
  }
  const output = action === 'run' ? await client.run() : action === 'submit' ? await client.submit() : action === 'check' ? await client.check() : client.inspect();
  // Keep status offline. Run can refresh legacy account metadata, but never creates twice.
  if (action === 'run') await attachWebsite(output);
  const sent = await notify(output.message, output.websiteURL);
  Script.setShortcutOutput(JSON.stringify({ ...output, notificationScheduled: sent }));
}
try {
  await main();
} catch (error) {
  const safe = error && error.code ? '[' + error.code + '] ' + error.message : '运行失败，请检查 Scriptable 权限和本机存储，打开脚本后重试登录测试。';
  await notify(safe);
  if (config.runsInApp && !args.shortcutParameter) await message('未完成', safe);
  else throw new Error(safe);
}
Script.complete();
