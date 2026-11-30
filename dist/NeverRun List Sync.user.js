// ==UserScript==
// @name         NeverRun List Sync
// @description  将 NeverRun Daily 通知中的记录自动加入原网站列表，不提交上传。
// @version      1.0.0
// @match        https://doomshriek.5dbwat4.top/neverrun-saas/*
// @run-at       document-start
// @inject-into  content
// @grant        none
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  const ORIGIN = 'https://doomshriek.5dbwat4.top';
  const KEY = 'neverrun-sport-ids';
  if (window.top !== window.self || location.origin !== ORIGIN || !location.pathname.startsWith('/neverrun-saas/')) return;

  function show(message) {
    const render = () => {
      let notice = document.getElementById('neverrun-list-sync-notice');
      if (!notice) {
        notice = document.createElement('div');
        notice.id = 'neverrun-list-sync-notice';
        notice.style.cssText = 'position:fixed;bottom:18px;left:12px;right:12px;z-index:2147483647;background:#183340;color:white;padding:14px;border-radius:12px;font:14px/1.5 system-ui;box-shadow:0 3px 18px #0005';
        document.body.appendChild(notice);
      }
      notice.textContent = message;
    };
    if (document.body) render();
    else document.addEventListener('DOMContentLoaded', render, { once: true });
  }
  let busy = false;
  function sync() {
    if (busy) return;
    const hash = location.hash;
    const separator = hash.indexOf('?');
    if (separator === -1) return;
    const params = new URLSearchParams(hash.slice(separator + 1));
    const encoded = params.get('neverrun_import');
    if (!encoded) return;
    try {
      if (encoded.length > 16000) throw new Error('size');
      const raw = atob(encoded);
      const json = decodeURIComponent(Array.from(raw, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
      const incoming = JSON.parse(json);
      if (incoming.version !== 1 || typeof incoming.username !== 'string' || !incoming.username ||
          !Array.isArray(incoming.records) || incoming.records.length < 1 || incoming.records.length > 31) throw new Error('schema');
      const normalized = incoming.records.map(record => {
        if (!record || typeof record.sport_id !== 'string' || !record.sport_id || record.sport_id.length > 512 ||
            typeof record.timestamp !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/.test(record.timestamp) ||
            !Number.isFinite(Date.parse(record.timestamp))) throw new Error('record');
        return { sport_id: record.sport_id, timestamp: record.timestamp, used: false };
      });
      const username = localStorage.getItem('neverrun-username') || '';
      if (!username || username !== incoming.username) {
        show(username ? '当前网站账号与记录不一致，未导入。请切换到创建记录的账号后，再点原来的成功通知。' : '请先在原网站配置同一个账号，然后再点原来的成功通知，记录会自动导入。');
        return;
      }
      const existing = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (!Array.isArray(existing) || existing.some(item => !item || typeof item.sport_id !== 'string')) throw new Error('storage');
      const known = new Set(existing.map(item => item.sport_id));
      const additions = normalized.filter(item => {
        if (known.has(item.sport_id)) return false;
        known.add(item.sport_id);
        return true;
      });
      busy = true;
      if (additions.length) localStorage.setItem(KEY, JSON.stringify(existing.concat(additions)));
      // Remove the handoff data before a reload; no repeated imports, no changed used flags.
      params.delete('neverrun_import');
      const remaining = params.toString();
      const cleanHash = hash.slice(0, separator) + (remaining ? '?' + remaining : '');
      history.replaceState(history.state, '', location.pathname + location.search + cleanHash);
      if (additions.length) location.reload();
      else { busy = false; show('这条记录已在网站列表中，未重复添加。'); }
    } catch (_) {
      busy = false;
      show('记录未导入：链接或网站本地数据格式不符合预期。请从 Scriptable 重新打开该记录。');
    }
  }
  window.addEventListener('hashchange', sync);
  window.addEventListener('pageshow', sync);
  sync();
})();
