/* inspection-reminder.js — Nhắc lịch kiểm hàng trước 1 ngày.
   - Thông báo nổi (toast) khi còn 1 ngày / đúng ngày kiểm hàng, mỗi lịch chỉ nổi 1 lần cho mỗi mốc.
   - Nút chuông 🔔 (có số lượng) phía trên nút Trợ lý AI, bấm để xem chi tiết.
   - Phát sự kiện 'inspection-reminders-updated' để Trợ lý AI hiện lời nhắc trong khung chat.
   Tự chứa CSS + JS. Nội dung từ dữ liệu luôn dùng textContent (không chèn HTML). */
(function () {
  'use strict';
  if (window.__inspectionReminderLoaded) return;
  window.__inspectionReminderLoaded = true;

  const SEEN_KEY = 'burnqc_insp_remind_seen_v1';
  const POLL_MS = 10 * 60 * 1000;

  const TEXT = {
    vi: { title: 'Nhắc lịch kiểm hàng', today: 'HÔM NAY', tomorrow: 'NGÀY MAI', inspector: 'Khách kiểm', orders: 'PO', open: 'Mở Lịch kiểm hàng', close: 'Đóng', bell: 'Lịch kiểm hàng sắp tới', toastTomorrow: 'Ngày mai có lịch kiểm hàng', toastToday: 'Hôm nay có lịch kiểm hàng', view: 'Xem' },
    en: { title: 'Inspection reminders', today: 'TODAY', tomorrow: 'TOMORROW', inspector: 'Inspector', orders: 'POs', open: 'Open Inspection Schedule', close: 'Close', bell: 'Upcoming inspections', toastTomorrow: 'Inspection scheduled tomorrow', toastToday: 'Inspection scheduled today', view: 'View' },
    zh: { title: '验货提醒', today: '今天', tomorrow: '明天', inspector: '验货客户', orders: 'PO', open: '打开验货日程', close: '关闭', bell: '即将到来的验货', toastTomorrow: '明天有验货安排', toastToday: '今天有验货安排', view: '查看' }
  };
  const lang = () => (window.AppI18n && window.AppI18n.getLanguage && window.AppI18n.getLanguage()) || 'vi';
  const T = k => (TEXT[lang()] || TEXT.vi)[k];

  let items = [];
  let todayStr = '';

  const fmtDate = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s || ''); };
  const when = it => (it.days_left === 0 ? T('today') : T('tomorrow'));
  const poList = it => (it.orders || []).map(o => `${o.po_number}${o.customer_name ? ' (' + o.customer_name + ')' : ''}`).join(', ') || '—';

  function readSeen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch (_) { return {}; } }
  function markSeen(list) {
    try {
      const seen = readSeen();
      list.forEach(it => { seen[`${it.id}|${it.inspection_date}|${it.days_left}`] = todayStr; });
      // dọn các khóa cũ (> 14 ngày) cho gọn
      const cut = Date.now() - 14 * 86400000;
      Object.keys(seen).forEach(k => { const t = Date.parse(seen[k]); if (!Number.isNaN(t) && t < cut) delete seen[k]; });
      localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
    } catch (_) { /* localStorage bị chặn -> chỉ mất tính năng "chỉ nổi 1 lần" */ }
  }

  function el(tag, attrs, text) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  const css = `
#inspBell{position:fixed;right:18px;bottom:82px;z-index:899;width:44px;height:44px;border-radius:50%;border:0;cursor:pointer;font-size:20px;line-height:1;background:#fff;color:#b45309;box-shadow:0 6px 18px rgba(20,60,100,.28);display:none;align-items:center;justify-content:center}
#inspBell.show{display:flex}
#inspBell .ib-n{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:#d92d20;color:#fff;font:700 11px/18px 'Inter',sans-serif;text-align:center}
#inspBell.ring{animation:ibRing 1.6s ease 2}
@keyframes ibRing{0%,100%{transform:rotate(0)}10%,30%,50%{transform:rotate(-14deg)}20%,40%,60%{transform:rotate(14deg)}70%{transform:rotate(0)}}
#inspPanel{position:fixed;right:18px;bottom:134px;z-index:902;width:340px;max-width:calc(100vw - 24px);max-height:min(60vh,460px);display:none;flex-direction:column;background:#fff;border:1px solid #d9e2ea;border-radius:14px;box-shadow:0 18px 50px rgba(15,30,50,.28);overflow:hidden;font-family:'Inter',sans-serif;color:#25303a}
#inspPanel.open{display:flex}
.ip-head{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#fff7e6;border-bottom:1px solid #f3dca8;font-weight:700;font-size:14px;color:#7a4a05}
.ip-head span{flex:1}
.ip-x{border:0;background:transparent;cursor:pointer;font-size:15px;color:#7a4a05}
.ip-list{overflow-y:auto;padding:10px 12px;display:flex;flex-direction:column;gap:10px}
.ip-item{border:1px solid #e1e8ee;border-radius:10px;padding:8px 10px;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.ip-item.t0{border-color:#f3b4ae;background:#fff5f4}.ip-item.t1{border-color:#f3dca8;background:#fffbf0}
.ip-tag{display:inline-block;font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;background:#b45309;color:#fff;margin-right:6px}
.ip-item.t0 .ip-tag{background:#d92d20}
.ip-foot{padding:8px 12px;border-top:1px solid #e1e8ee}
.ip-foot button{width:100%;border:0;background:#1A6FB3;color:#fff;border-radius:9px;height:34px;font-weight:600;cursor:pointer}
#inspToast{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:1200;display:none;align-items:flex-start;gap:10px;max-width:min(520px,calc(100vw - 20px));padding:11px 14px;border-radius:12px;background:#fff7e6;border:1px solid #f0c36d;box-shadow:0 12px 34px rgba(15,30,50,.3);font:13.5px/1.5 'Inter',sans-serif;color:#5b3a05}
#inspToast.show{display:flex}
#inspToast .it-body{flex:1;min-width:0;overflow-wrap:anywhere}
#inspToast b{display:block;margin-bottom:2px}
#inspToast button{border:0;border-radius:8px;cursor:pointer;font-weight:600}
#inspToast .it-view{background:#1A6FB3;color:#fff;padding:6px 10px}
#inspToast .it-x{background:transparent;color:#7a4a05;font-size:16px;padding:2px 6px}
@media(max-width:600px){#inspBell{right:12px;bottom:70px;width:40px;height:40px;font-size:18px}#inspPanel{right:8px;left:8px;width:auto;max-width:none;bottom:118px}}
body.customer-check-capture-mode #inspBell,body.customer-check-capture-mode #inspPanel,body.customer-check-capture-mode #inspToast{display:none!important}
@media print{#inspBell,#inspPanel,#inspToast{display:none!important}}`;
  const style = el('style'); style.textContent = css; document.head.appendChild(style);

  const bell = el('button', { id: 'inspBell', type: 'button', 'data-i18n-ignore': '' }, '🔔');
  const badge = el('span', { class: 'ib-n' }, '0'); bell.appendChild(badge);
  const panel = el('div', { id: 'inspPanel', role: 'dialog', 'data-i18n-ignore': '' });
  const pHead = el('div', { class: 'ip-head' }); const pTitle = el('span'); const pClose = el('button', { class: 'ip-x', type: 'button' }, '✕');
  pHead.append(el('span', { style: 'flex:0' }, '🔔'), pTitle, pClose);
  const pList = el('div', { class: 'ip-list' });
  const pFoot = el('div', { class: 'ip-foot' }); const pOpen = el('button', { type: 'button' });
  pFoot.appendChild(pOpen);
  panel.append(pHead, pList, pFoot);
  const toast = el('div', { id: 'inspToast', role: 'status', 'aria-live': 'polite', 'data-i18n-ignore': '' });
  const tBody = el('div', { class: 'it-body' }); const tView = el('button', { class: 'it-view', type: 'button' }); const tX = el('button', { class: 'it-x', type: 'button' }, '✕');
  toast.append(el('span', null, '🔔'), tBody, tView, tX);
  document.body.append(bell, panel, toast);

  function goToSchedule() {
    panel.classList.remove('open'); hideToast();
    if (typeof window.switchView === 'function') window.switchView('inspection-schedule');
  }
  function hideToast() { toast.classList.remove('show'); }

  function renderLabels() {
    pTitle.textContent = T('title'); pOpen.textContent = T('open');
    bell.title = bell.ariaLabel = T('bell'); pClose.title = T('close'); tView.textContent = T('view'); tX.title = T('close');
  }

  function renderPanel() {
    pList.textContent = '';
    items.forEach(it => {
      const box = el('div', { class: 'ip-item t' + it.days_left });
      const l1 = el('div'); l1.append(el('span', { class: 'ip-tag' }, when(it)), el('b', null, fmtDate(it.inspection_date)));
      box.append(l1, el('div', null, `${T('inspector')}: ${it.inspector_name || '—'}`), el('div', null, `${T('orders')}: ${poList(it)}`));
      pList.appendChild(box);
    });
  }

  function showToast(list) {
    if (!list.length) return;
    const tomorrow = list.filter(i => i.days_left === 1), today = list.filter(i => i.days_left === 0);
    const lines = [];
    if (tomorrow.length) lines.push(`${T('toastTomorrow')}: ` + tomorrow.map(i => `${i.inspector_name || '—'} — ${poList(i)}`).join(' | '));
    if (today.length) lines.push(`${T('toastToday')}: ` + today.map(i => `${i.inspector_name || '—'} — ${poList(i)}`).join(' | '));
    tBody.textContent = '';
    tBody.append(el('b', null, T('title')), ...lines.map(t => el('div', null, t)));
    toast.classList.add('show');
    bell.classList.remove('ring'); void bell.offsetWidth; bell.classList.add('ring');
  }

  function apply(data) {
    todayStr = data.today || todayStr;
    items = (data.items || []).filter(i => i.days_left === 0 || i.days_left === 1);
    renderLabels(); renderPanel();
    badge.textContent = String(items.length);
    bell.classList.toggle('show', items.length > 0);
    if (!items.length) panel.classList.remove('open');
    const seen = readSeen();
    const fresh = items.filter(i => !seen[`${i.id}|${i.inspection_date}|${i.days_left}`]);
    if (fresh.length) { showToast(fresh); markSeen(fresh); }
    window.__inspReminders = { items, today: todayStr, toText };
    document.dispatchEvent(new CustomEvent('inspection-reminders-updated', { detail: { count: items.length } }));
  }

  // Văn bản thuần cho Trợ lý AI hiện trong khung chat
  function toText() {
    if (!items.length) return '';
    const out = [`🔔 ${T('title')}`];
    items.forEach(it => out.push(`• ${when(it)} (${fmtDate(it.inspection_date)}) — ${T('inspector')}: ${it.inspector_name || '—'}\n   ${T('orders')}: ${poList(it)}`));
    return out.join('\n');
  }

  let loading = false;
  async function refresh() {
    if (loading) return; loading = true;
    try {
      const r = await fetch('/api/v1/inspection-schedules/reminders?days=1', { cache: 'no-store' });
      if (r.ok) apply(await r.json());
    } catch (_) { /* mất kết nối: giữ nguyên trạng thái cũ */ }
    finally { loading = false; }
  }
  window.refreshInspectionReminders = refresh;

  bell.addEventListener('click', () => panel.classList.toggle('open'));
  pClose.addEventListener('click', () => panel.classList.remove('open'));
  pOpen.addEventListener('click', goToSchedule);
  tView.addEventListener('click', goToSchedule);
  tX.addEventListener('click', hideToast);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { panel.classList.remove('open'); } });
  document.addEventListener('app-language-changed', () => { renderLabels(); renderPanel(); document.dispatchEvent(new CustomEvent('inspection-reminders-updated', { detail: { count: items.length } })); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(refresh, POLL_MS);
  renderLabels();
  refresh();
})();
