// Optional Safari bookmark: imports an existing payload into the original page's LOCAL list.
// Does not call an API, create a server record, or submit a run.
(() => {
  if (location.origin !== 'https://doomshriek.5dbwat4.top' || !location.pathname.startsWith('/neverrun-saas/')) {
    alert('请先打开 NeverRun 原网页，再点这个书签。');
    return;
  }
  const encoded = prompt('粘贴 Scriptable 中复制的 payload：');
  if (!encoded) return;
  try {
    const record = JSON.parse(decodeURIComponent(escape(atob(encoded.trim()))));
    if (typeof record.sport_id !== 'string' || !record.sport_id || typeof record.timestamp !== 'string' ||
        !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(record.timestamp)) throw new Error();
    const username = localStorage.getItem('neverrun-username') || '';
    if (!username) { alert('请先在网页完成账号配置，再导入记录。'); return; }
    const records = JSON.parse(localStorage.getItem('neverrun-sport-ids') || '[]');
    if (!Array.isArray(records)) throw new Error();
    if (records.some(item => item.sport_id === record.sport_id)) { alert('该编号已在网页列表中。'); return; }
    if (!confirm('导入到当前网页账号 ' + username + ' 的本地列表？\n请确认记录属于该账号。\n时间：' + record.timestamp + '\n此操作不提交上传。')) return;
    records.push({ sport_id: record.sport_id, timestamp: record.timestamp.replace(' ', 'T') + '+08:00', used: false });
    localStorage.setItem('neverrun-sport-ids', JSON.stringify(records));
    location.reload();
  } catch (_) { alert('无法导入：请检查 payload 是否完整，或浏览器本地存储是否可用。'); }
})();
