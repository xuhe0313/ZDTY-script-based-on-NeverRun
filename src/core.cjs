// Protocol-compatible client. iOS automations trigger creation and submission separately.
module.exports = function createClient(env, CryptoJS, protocolKeyHex) {
  const BASE = 'https://doomshriek.5dbwat4.top/neverrun-saas/api/';
  const PREFIX = 'neverrun.iphone.v1.';
  const credentialKey = PREFIX + 'credentials';
  const fail = (code, message) => Object.assign(new Error(message), { code });
  const day = (ms = env.now()) => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
  const accountId = username => CryptoJS.SHA256(username).toString().slice(0, 24);
  const stateKey = (username, date = day()) => PREFIX + accountId(username) + '.' + date;
  const text = value => (typeof value === 'string' || typeof value === 'number') && String(value).trim() !== '';

  function read(key) {
    const raw = env.get(key);
    if (raw === null) return null;
    try { return JSON.parse(raw); }
    catch (_) { throw fail('LOCAL_DATA', '本机保存的数据无法读取，请勿直接重试创建。'); }
  }
  function write(key, value) { env.set(key, JSON.stringify(value)); }
  function credentials() {
    const value = read(credentialKey);
    if (!value || typeof value.username !== 'string' || typeof value.password !== 'string' || !value.username || !value.password) {
      throw fail('SETUP_REQUIRED', '请先打开 Scriptable，运行脚本并选择“配置账号”。');
    }
    return value;
  }
  function encodePassword(password) {
    // The site's AES key is public and fixed: this is its wire format, not a secret key.
    // Two native UUIDs supply uniqueness; no CryptoJS Math.random/native-crypto fallback.
    const iv = CryptoJS.SHA256(env.uuid() + env.uuid());
    iv.sigBytes = 16;
    iv.clamp();
    const key = CryptoJS.enc.Hex.parse(protocolKeyHex);
    const ciphertext = CryptoJS.AES.encrypt(password, key, {
      iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7
    }).ciphertext;
    return iv.clone().concat(ciphertext).toString(CryptoJS.enc.Base64);
  }
  async function post(endpoint, body) {
    // Endpoints are internal constants, never taken from server responses or shortcut input.
    let response;
    try { response = await env.request(BASE + endpoint, body); }
    catch (_) { throw fail('NETWORK', '网络请求未完成，请检查网络、网站状态和登录信息。'); }
    if (!response || !Number.isInteger(response.status) || response.status < 200 || response.status >= 300) {
      const status = response && Number.isInteger(response.status) ? response.status : '未知';
      throw fail('HTTP', '接口 ' + endpoint + ' 返回 HTTP ' + status + '。');
    }
    try {
      const data = JSON.parse(response.body);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
      return data;
    } catch (_) { throw fail('RESPONSE', '接口返回内容不符合预期，可能是网站版本发生变化。'); }
  }
  async function authenticate(value) {
    const issued = await post('getToken', { username: value.username, password: encodePassword(value.password) });
    if (!text(issued.username) || !text(issued.token)) throw fail('AUTH_RESPONSE', '登录接口没有返回有效凭证。');
    const verified = await post('verifyToken', { username: issued.username, token: issued.token });
    if (!text(verified.xh) || !text(verified.token)) throw fail('AUTH_RESPONSE', '验证接口没有返回有效账号和凭证。');
    return { username: String(verified.xh), token: String(verified.token) };
  }
  async function setup(username, password) {
    if (!String(username).trim() || !password) throw fail('INPUT', '账号和密码不能为空。');
    const value = { username: String(username).trim(), password: String(password) };
    await authenticate(value);
    write(credentialKey, value);
    return { status: 'configured', message: '登录验证成功，账号信息已保存到钥匙串。尚未创建记录。' };
  }
  async function check() {
    await authenticate(credentials());
    return { status: 'checked', message: '刷新和验证登录成功。此次没有创建记录。' };
  }
  function getState(value, date = day()) {
    const result = read(stateKey(value.username, date));
    if (result && (result.version !== 1 || !['refreshing', 'pending', 'unknown', 'success', 'idle'].includes(result.status))) {
      throw fail('LOCAL_DATA', '本机记录状态无法识别，已停止创建。');
    }
    if (result && result.status === 'success' && (!result.record || !text(result.record.sport_id) || !text(result.record.timestamp))) {
      throw fail('LOCAL_DATA', '成功记录的数据不完整，已停止重复创建。');
    }
    return result;
  }
  function payload(record) {
    return CryptoJS.enc.Utf8.parse(JSON.stringify({ sport_id: record.sport_id, timestamp: record.timestamp }))
      .toString(CryptoJS.enc.Base64);
  }
  function localTimestamp(value) {
    // The original UI formats an ISO date into local time before copying a payload.
    // Always use China time, including when the phone is in another timezone.
    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(value)) {
      const normalized = value.replace(' ', 'T') + '+08:00';
      if (!Number.isFinite(Date.parse(normalized))) throw fail('RECORD_RESPONSE', '返回的记录时间无效。');
      return value.replace('T', ' ').slice(0, 19);
    }
    if (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) || !Number.isFinite(Date.parse(value))) {
      throw fail('RECORD_RESPONSE', '返回的记录时间格式无法识别。');
    }
    return new Date(Date.parse(value) + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
  }
  function result(state, status) {
    const submissionStatus = state.submission ? state.submission.status : 'not_submitted';
    return { status, date: state.date, record: state.record, payload: payload(state.record), submissionStatus,
      message: submissionStatus === 'submitted' ? '今天的记录已收到完整提交成功回执。' :
        submissionStatus === 'pending' || submissionStatus === 'unknown' ? '今天的提交结果待核对，请勿重复提交。' :
        status === 'existing' ? '今天已有本脚本创建的记录，已跳过。' : '记录已创建并保存在本机，尚未提交上传。' };
  }
  async function run() {
    const value = credentials();
    const date = day();
    const key = stateKey(value.username, date);
    const old = getState(value, date);
    if (old && old.status === 'success') return result(old, 'existing');
    if (old && ['pending', 'unknown'].includes(old.status)) {
      throw fail('UNCERTAIN', '今天上一次创建结果不明确，已停止自动重试。请打开脚本查看状态并人工核对。');
    }
    if (old && old.status === 'refreshing' && env.now() - old.startedAt < 120000) {
      throw fail('BUSY', '已有任务正在运行，请稍后查看结果。');
    }
    const owner = env.uuid();
    const state = { version: 1, date, owner, startedAt: env.now(), status: 'refreshing' };
    write(key, state);
    let auth;
    try { auth = await authenticate(value); }
    catch (error) {
      const current = read(key);
      if (current && current.owner === owner) write(key, { ...state, status: 'idle', error: error.code || 'AUTH' });
      throw error;
    }
    const current = read(key);
    if (!current || current.owner !== owner) throw fail('BUSY', '任务状态已变化，本次不再创建。');
    if (day() !== date) {
      write(key, { ...state, status: 'idle' });
      throw fail('DATE_CHANGED', '执行期间已跨过北京时间午夜，请重新运行。');
    }
    // Persist BEFORE sending. An OS kill, timeout, or lost response must never trigger a blind retry.
    write(key, { ...state, status: 'pending' });
    let record;
    try {
      const created = await post('requestSportId', auth);
      if (!text(created.sport_id) || typeof created.timestamp !== 'string') {
        throw fail('RECORD_RESPONSE', '创建接口未返回完整记录。');
      }
      record = { sport_id: String(created.sport_id), timestamp: localTimestamp(created.timestamp), serverTimestamp: created.timestamp };
    } catch (error) {
      write(key, { ...state, status: 'unknown', error: error.code || 'UNKNOWN' });
      throw fail('UNCERTAIN', '创建请求已发出，但未确认结果。为避免重复创建，今天不会自动重试。');
    }
    const completed = { ...state, status: 'success', record, websiteUsername: auth.username, finishedAt: env.now() };
    // Keychain is the primary journal. If saving fails, the pending marker remains.
    try { write(key, completed); }
    catch (_) { throw fail('SAVE_FAILED', '服务端已返回记录，但本机保存失败。请勿再次创建，先检查本机状态。'); }
    const output = result(completed, 'created');
    try { env.archive(accountId(value.username), output); }
    catch (_) { output.message += ' 文件副本写入失败，记录仍保存在钥匙串，可从脚本查看。'; }
    return output;
  }
  function inspect(date = day()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw fail('INPUT', '日期格式应为 YYYY-MM-DD。');
    const state = getState(credentials(), date);
    if (!state) return { status: 'empty', date, message: '该日期没有本脚本的执行记录。' };
    return state.status === 'success' ? result(state, 'existing') : {
      status: state.status, date, message: '该日期状态：' + state.status + (state.error ? '（' + state.error + '）' : '')
    };
  }
  function resetUnknown() {
    const value = credentials();
    const state = getState(value);
    if (!state || !['pending', 'unknown'].includes(state.status)) throw fail('NOT_UNKNOWN', '今天没有需要解除的待核对状态。');
    write(stateKey(value.username), { ...state, status: 'idle', resetAt: env.now() });
    return { status: 'reset', message: '已允许今天再次创建。此操作没有发送创建请求。' };
  }
  function submissionReceipt(body) {
    if (typeof body !== 'string' || body.length > 2000000) throw fail('SUBMIT_RESPONSE', '提交返回格式异常。');
    const events = [];
    // SSE data fields may span lines. Parse complete events, including the final block at EOF.
    for (const block of body.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n\n')) {
      const fields = block.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, ''));
      if (!fields.length) continue;
      try {
        let parsed;
        try { parsed = [JSON.parse(fields.join('\n'))]; }
        catch (_) { parsed = fields.map(field => JSON.parse(field)); }
        for (const event of parsed) {
          if (!event || typeof event.type !== 'string') throw new Error();
          events.push(event);
        }
      } catch (_) { throw fail('SUBMIT_RESPONSE', '提交进度数据无法解析。'); }
    }
    const errors = events.some(event => event.type === 'error');
    const savesports = events.some(event => event.type === 'success' && event.step === 'savesports');
    const sensor = events.some(event => event.type === 'success' && event.step === 'sensor');
    const done = events.some(event => event.type === 'done');
    // A 200 status or a Finish button alone is not proof of complete submission.
    if (errors || !savesports || !sensor || !done) throw fail('SUBMIT_RESPONSE', '未收到完整提交成功回执。');
    return events;
  }
  async function submit() {
    const value = credentials();
    const date = day();
    const key = stateKey(value.username, date);
    let state = getState(value, date);
    if (!state || state.status !== 'success') {
      return { status: 'nothing_to_submit', message: '今天没有已确认创建成功的记录，已跳过提交。' };
    }
    if (state.submission) {
      if (state.submission.status === 'submitted') return { status: 'already_submitted', date, message: '今天的记录已提交，已跳过重复提交。' };
      if (['pending', 'unknown'].includes(state.submission.status)) throw fail('SUBMIT_UNCERTAIN', '今天上一次提交结果不明确，已停止重复提交。请人工核对。');
      if (state.submission.status === 'refreshing' && env.now() - state.submission.startedAt < 120000) throw fail('BUSY', '已有提交任务正在准备，请稍后查看结果。');
      if (!['idle', 'refreshing'].includes(state.submission.status)) throw fail('LOCAL_DATA', '本机提交状态无法识别，已停止提交。');
    }
    const started = Date.parse(state.record.timestamp.replace(' ', 'T') + '+08:00');
    if (!Number.isFinite(started)) throw fail('LOCAL_DATA', '记录开始时间无法解析，已停止提交。');
    const elapsed = env.now() - started;
    if (elapsed < 40 * 60000) return { status: 'too_early', date,
      message: '距实际创建时间尚不足 40 分钟，已跳过提交。至少还需 ' + Math.ceil((40 * 60000 - elapsed) / 60000) + ' 分钟。' };
    const owner = env.uuid();
    const submission = { status: 'refreshing', owner, startedAt: env.now() };
    write(key, { ...state, submission });
    let auth;
    try { auth = await authenticate(value); }
    catch (error) {
      const latest = getState(value, date);
      if (latest && latest.submission && latest.submission.owner === owner) write(key, { ...latest, submission: { ...submission, status: 'idle', error: error.code || 'AUTH' } });
      throw error;
    }
    state = getState(value, date);
    if (!state || state.status !== 'success' || !state.submission || state.submission.owner !== owner) throw fail('BUSY', '记录或提交任务状态已变化，本次已停止。');
    if ((state.websiteUsername && state.websiteUsername !== auth.username) || day() !== date) {
      write(key, { ...state, submission: { ...submission, status: 'idle' } });
      throw fail('ACCOUNT_OR_DATE', '账号或北京时间日期已变化，本次未提交。');
    }
    const pending = { ...state, websiteUsername: auth.username, submission: { ...submission, status: 'pending' } };
    write(key, pending);
    try {
      const response = await env.request(BASE + 'submitSport', {
        sport_id: state.record.sport_id, username: auth.username, token: auth.token, timestamp: state.record.timestamp
      }, { submission: true });
      if (!response || !Number.isInteger(response.status) || response.status < 200 || response.status >= 300) throw new Error('http');
      const events = submissionReceipt(response.body);
      if (events.some(event => event.sportId !== undefined && String(event.sportId) !== state.record.sport_id)) throw new Error('record mismatch');
    } catch (_) {
      write(key, { ...pending, submission: { ...submission, status: 'unknown' } });
      throw fail('SUBMIT_UNCERTAIN', '提交请求已发出，但没有确认完整成功。可能已部分或全部提交，已禁止自动重试。');
    }
    const completed = { ...pending, submission: { ...submission, status: 'submitted', finishedAt: env.now() } };
    try { write(key, completed); }
    catch (_) { throw fail('SUBMIT_SAVE_FAILED', '已收到完整提交成功回执，但本机保存失败。请勿重复提交。'); }
    const output = { status: 'submitted', date, sportId: state.record.sport_id,
      message: '已收到记录提交和传感器上传的成功回执。是否计入有效跑步，请以官方系统结果为准。' };
    try { env.archive(accountId(value.username), result(completed, 'existing')); } catch (_) {}
    return output;
  }
  async function websiteLink(date = day()) {
    const value = credentials();
    let state = getState(value, date);
    if (!state || state.status !== 'success') throw fail('NO_RECORD', '该日期没有已保存的成功记录。');
    if (state.submission && ['pending', 'unknown', 'submitted'].includes(state.submission.status)) throw fail('SUBMITTED_OR_UNCERTAIN', '这条记录已提交或提交结果待核对，不再生成待提交列表链接。');
    // Backfill account binding for records made by v1.0 without creating another sportId.
    if (!text(state.websiteUsername)) {
      const verified = await authenticate(value);
      const latest = getState(value, date);
      if (!latest || latest.status !== 'success' || latest.record.sport_id !== state.record.sport_id) {
        throw fail('LOCAL_DATA', '本机记录已变化，请重新查看。');
      }
      state = { ...latest, websiteUsername: verified.username };
      write(stateKey(value.username, date), state);
    }
    const envelope = {
      version: 1, username: String(state.websiteUsername),
      records: [{ sport_id: state.record.sport_id, timestamp: state.record.timestamp.replace(' ', 'T') + '+08:00' }]
    };
    const encoded = CryptoJS.enc.Utf8.parse(JSON.stringify(envelope)).toString(CryptoJS.enc.Base64);
    return 'https://doomshriek.5dbwat4.top/neverrun-saas/#/?neverrun_import=' + encodeURIComponent(encoded);
  }
  return { setup, check, run, submit, inspect, resetUnknown, day, encodePassword, websiteLink };
};
