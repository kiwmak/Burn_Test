/* assistant.js — Khung Trợ lý AI hỏi đáp (nút nổi góc phải dưới).
   Tự chứa CSS + JS, không phụ thuộc Chart.js. Dùng chung token đăng nhập của ứng dụng (Auth). */
(function () {
  'use strict';
  if (window.__assistantLoaded) return;
  window.__assistantLoaded = true;

  const STORE_KEY = 'burnqc_assistant_chat_v1';
  const MAX_KEEP = 30;

  const TEXT = {
    vi: { title: 'Trợ lý Burn Test', sub: 'Hỏi cách dùng hệ thống & QC', placeholder: 'Nhập câu hỏi…', send: 'Gửi', open: 'Mở trợ lý AI', close: 'Đóng', clear: 'Xóa cuộc trò chuyện', thinking: 'Đang trả lời…', welcome: 'Xin chào! Mình có thể hướng dẫn thao tác trong hệ thống (thêm test, import, xuất báo cáo, chụp ảnh…) và giải thích tiêu chí đánh giá. Bạn cần hỏi gì?', login: 'Vui lòng đăng nhập để dùng Trợ lý AI.', notReady: 'Không kết nối được máy chủ trợ lý. Vui lòng thử lại.', faqMode: 'Đang trả lời bằng FAQ offline', failed: 'Không gửi được câu hỏi. Vui lòng thử lại.', confirmClear: 'Xóa toàn bộ cuộc trò chuyện?', disclaimer: 'Trợ lý có thể sai. Kết quả PASS/FAIL do QC quyết định.', s1: 'Cách thêm kết quả test mới?', s2: 'Xuất PDF báo cáo như thế nào?', s3: 'Class muội 5–1 nghĩa là gì?', s4: 'Còn bao nhiêu test Pending?', s5: 'Lịch kiểm hàng sắp tới?', lookup: 'Đang tra cứu số liệu…' },
    en: { title: 'Burn Test Assistant', sub: 'Ask about the system & QC', placeholder: 'Type your question…', send: 'Send', open: 'Open AI assistant', close: 'Close', clear: 'Clear conversation', thinking: 'Answering…', welcome: 'Hello! I can guide you through the system (adding tests, importing, exporting reports, taking photos…) and explain the evaluation criteria. What would you like to know?', login: 'Please sign in to use the AI assistant.', notReady: 'Could not connect to the assistant server. Please try again.', faqMode: 'Answering with offline FAQ', failed: 'Could not send your question. Please try again.', confirmClear: 'Clear the whole conversation?', disclaimer: 'The assistant can be wrong. PASS/FAIL is decided by QC.', s1: 'How do I add a new test result?', s2: 'How do I export the PDF report?', s3: 'What do soot classes 5–1 mean?', s4: 'How many tests are still Pending?', s5: 'Upcoming inspections?', lookup: 'Looking up data…' },
    zh: { title: '燃烧测试助手', sub: '咨询系统使用与QC问题', placeholder: '请输入问题…', send: '发送', open: '打开AI助手', close: '关闭', clear: '清除对话', thinking: '正在回答…', welcome: '您好！我可以指导您使用系统（新增测试、导入、导出报告、拍照等），并解释评估标准。请问有什么需要？', login: '请先登录后使用AI助手。', notReady: '无法连接助手服务器，请重试。', faqMode: '正在使用离线 FAQ 回答', failed: '问题发送失败，请重试。', confirmClear: '清除全部对话？', disclaimer: '助手可能出错。PASS/FAIL 由QC决定。', s1: '如何新增测试结果？', s2: '如何导出PDF报告？', s3: '烟炱等级5–1是什么意思？', s4: '还有多少测试是待定(Pending)？', s5: '近期有哪些验货安排？', lookup: '正在查询数据…' }
  };

  const lang = () => (window.AppI18n && window.AppI18n.getLanguage && window.AppI18n.getLanguage()) || 'vi';
  const T = k => (TEXT[lang()] || TEXT.vi)[k];
  const token = () => { try { return localStorage.getItem('burnqc_token_v1') || ''; } catch (_) { return ''; } };
  const currentView = () => {
    const el = document.querySelector('main[id^="view-"]:not(.hidden)');
    return el ? el.id.replace(/^view-/, '') : '';
  };

  const css = `
#aiFab{position:fixed;right:18px;bottom:18px;z-index:900;width:54px;height:54px;border-radius:50%;border:0;cursor:pointer;color:#fff;font-size:24px;line-height:1;background:linear-gradient(135deg,#2E9CE8,#1A6FB3);box-shadow:0 8px 22px rgba(20,60,100,.35);display:flex;align-items:center;justify-content:center;transition:transform .2s}
#aiFab:hover{transform:scale(1.07)}
#aiFab .ai-dot{position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:#d92d20;color:#fff;font:700 11px/18px 'Inter',sans-serif;text-align:center;display:none}
#aiFab.has-remind .ai-dot{display:block}
#aiFab{position:fixed}
#aiPanel{position:fixed;right:18px;bottom:82px;z-index:901;width:380px;max-width:calc(100vw - 24px);height:min(560px,calc(100vh - 110px));height:min(560px,calc(100dvh - 110px));display:none;flex-direction:column;background:#fff;border:1px solid #d9e2ea;border-radius:16px;box-shadow:0 18px 50px rgba(15,30,50,.28);overflow:hidden;font-family:'Inter',sans-serif;color:#25303a}
#aiPanel.open{display:flex}
.ai-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:linear-gradient(180deg,#1B3142,#12222f);color:#fff}
.ai-head b{display:block;font-size:14px}.ai-head small{display:block;font-size:11px;color:#9FC4E3;margin-top:1px}
.ai-head .ai-grow{flex:1;min-width:0}
.ai-icon-btn{background:rgba(255,255,255,.12);border:0;color:#fff;width:30px;height:30px;border-radius:8px;cursor:pointer;font-size:14px}
.ai-icon-btn:hover{background:rgba(255,255,255,.22)}
.ai-body{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:#f4f7fa}
.ai-msg{max-width:88%;padding:9px 12px;border-radius:12px;font-size:13.5px;line-height:1.5;white-space:pre-wrap;word-wrap:break-word;overflow-wrap:anywhere}
.ai-msg.bot{align-self:flex-start;background:#fff;border:1px solid #e1e8ee;border-bottom-left-radius:4px}
.ai-msg.user{align-self:flex-end;background:#1A6FB3;color:#fff;border-bottom-right-radius:4px}
.ai-msg.err{align-self:flex-start;background:#fdecea;border:1px solid #f3c4bf;color:#8a2a20}
.ai-msg.typing{color:#6b7b88;font-style:italic}
.ai-msg.mode{max-width:100%;padding:0 2px;background:transparent;border:0;color:#6b7b88;font-size:11px}
.ai-sugg{display:flex;flex-wrap:wrap;gap:6px}
.ai-sugg button{border:1px solid #bcd3e6;background:#fff;color:#1A6FB3;border-radius:999px;padding:6px 11px;font-size:12px;cursor:pointer}
.ai-sugg button:hover{background:#eaf3fb}
.ai-foot{border-top:1px solid #e1e8ee;background:#fff;padding:8px 10px 6px}
.ai-form{display:flex;gap:8px;align-items:flex-end}
.ai-form textarea{flex:1;resize:none;border:1px solid #cdd8e1;border-radius:10px;padding:8px 10px;font:inherit;font-size:13.5px;max-height:96px;min-height:38px;outline:none}
.ai-form textarea:focus{border-color:#2E9CE8;box-shadow:0 0 0 3px rgba(46,156,232,.18)}
.ai-form button{border:0;background:#1A6FB3;color:#fff;border-radius:10px;padding:0 14px;height:38px;font-weight:600;cursor:pointer}
.ai-form button:disabled{opacity:.5;cursor:default}
.ai-note{font-size:10.5px;color:#7a8a97;text-align:center;margin-top:5px}
@media(max-width:600px){#aiPanel{right:8px;left:8px;width:auto;max-width:none;bottom:76px}#aiFab{right:12px;bottom:12px;width:46px;height:46px;font-size:20px;opacity:.92}body{padding-bottom:70px}}
body.customer-check-capture-mode #aiFab,body.customer-check-capture-mode #aiPanel{display:none!important}
@media print{#aiFab,#aiPanel{display:none!important}}`;

  let history = [];
  try { history = JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]').filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'); } catch (_) {}
  let busy = false;
  let controller = null;
  let enabledCache = null;
  let dataTools = false;

  const save = () => { try { sessionStorage.setItem(STORE_KEY, JSON.stringify(history.slice(-MAX_KEEP))); } catch (_) {} };

  function el(tag, attrs, text) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text; // luôn dùng textContent: nội dung AI không bao giờ được chèn dạng HTML
    return n;
  }

  const style = el('style'); style.textContent = css; document.head.appendChild(style);
  const fab = el('button', { id: 'aiFab', type: 'button', 'data-i18n-ignore': '' }, '💬');
  const fabDot = el('span', { class: 'ai-dot' }, '!'); fab.appendChild(fabDot);
  const panel = el('div', { id: 'aiPanel', role: 'dialog', 'data-i18n-ignore': '' });
  const head = el('div', { class: 'ai-head' });
  const titleBox = el('div', { class: 'ai-grow' });
  const titleEl = el('b'); const subEl = el('small');
  titleBox.append(titleEl, subEl);
  const clearBtn = el('button', { class: 'ai-icon-btn', type: 'button' }, '🗑');
  const closeBtn = el('button', { class: 'ai-icon-btn', type: 'button' }, '✕');
  head.append(el('span', null, '🔥'), titleBox, clearBtn, closeBtn);
  const body = el('div', { class: 'ai-body', 'aria-live': 'polite' });
  const foot = el('div', { class: 'ai-foot' });
  const form = el('form', { class: 'ai-form' });
  const input = el('textarea', { rows: '1', maxlength: '2000' });
  const sendBtn = el('button', { type: 'submit' });
  form.append(input, sendBtn);
  const note = el('div', { class: 'ai-note' });
  foot.append(form, note);
  panel.append(head, body, foot);
  document.body.append(fab, panel);

  function applyLang() {
    titleEl.textContent = T('title'); subEl.textContent = T('sub');
    input.placeholder = T('placeholder'); sendBtn.textContent = T('send');
    note.textContent = T('disclaimer');
    fab.title = fab.ariaLabel = T('open');
    clearBtn.title = T('clear'); closeBtn.title = closeBtn.ariaLabel = T('close');
    panel.setAttribute('aria-label', T('title'));
    if (!history.length) renderAll();
  }

  function scrollDown() { body.scrollTop = body.scrollHeight; }
  function addBubble(cls, text) { const b = el('div', { class: 'ai-msg ' + cls }, text); body.appendChild(b); scrollDown(); return b; }

  function renderAll() {
    body.textContent = '';
    // Nhắc lịch kiểm hàng (ngày mai / hôm nay) hiện đầu khung chat; không lưu vào lịch sử hội thoại gửi lên AI
    const remind = window.__inspReminders && window.__inspReminders.toText ? window.__inspReminders.toText() : '';
    if (remind) addBubble('bot', remind);
    addBubble('bot', T('welcome'));
    if (!history.length) {
      const box = el('div', { class: 'ai-sugg' });
      ['s1', 's2', 's3'].concat(dataTools ? ['s4', 's5'] : []).forEach(k => {
        const b = el('button', { type: 'button' }, T(k));
        b.addEventListener('click', () => ask(b.textContent));
        box.appendChild(b);
      });
      body.appendChild(box);
    }
    history.forEach(m => {
      if (m.role === 'assistant' && m.mode === 'faq') addBubble('bot mode', T('faqMode'));
      addBubble(m.role === 'user' ? 'user' : 'bot', m.content);
    });
  }

  async function checkEnabled() {
    if (enabledCache !== null) return enabledCache;
    try { const r = await fetch('/api/v1/assistant/status'); if (r.ok) { const j = await r.json(); enabledCache = !!j.enabled; dataTools = !!j.data_tools; } else enabledCache = false; }
    catch (_) { enabledCache = false; }
    return enabledCache;
  }

  async function ask(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    if (!token()) { addBubble('err', T('login')); if (typeof window.openLogin === 'function') window.openLogin(); return; }
    if (!(await checkEnabled())) { addBubble('err', T('notReady')); return; }

    document.querySelectorAll('.ai-sugg').forEach(n => n.remove());
    history.push({ role: 'user', content: text });
    addBubble('user', text);
    input.value = ''; autoGrow();
    const bubble = addBubble('bot typing', T('thinking'));
    busy = true; sendBtn.disabled = true; save();
    controller = new AbortController();

    let answer = '';
    let responseMode = 'online';
    let modeBubble = null;
    try {
      const res = await fetch('/api/v1/assistant/chat', {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, // Authorization được fetch wrapper của app tự thêm
        body: JSON.stringify({ messages: history.slice(-20), view: currentView(), lang: lang() })
      });
      if (!res.ok) {
        let msg = T('failed');
        try { msg = (await res.json()).error || msg; } catch (_) {}
        throw new Error(msg);
      }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) !== -1) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 2);
          if (!line.startsWith('data:')) continue;
          let ev; try { ev = JSON.parse(line.slice(5)); } catch (_) { continue; }
          if (ev.mode === 'faq' && !modeBubble) {
            responseMode = 'faq';
            modeBubble = addBubble('bot mode', T('faqMode'));
            body.insertBefore(modeBubble, bubble);
          }
          if (ev.status === 'lookup' && !answer) bubble.textContent = T('lookup');
          if (ev.t) { answer += ev.t; bubble.classList.remove('typing'); bubble.textContent = answer; scrollDown(); }
          if (ev.error) throw new Error(ev.error);
        }
      }
      if (!answer) throw new Error(T('failed'));
      history.push({ role: 'assistant', content: answer, ...(responseMode === 'faq' ? { mode: 'faq' } : {}) });
    } catch (err) {
      if (err.name === 'AbortError') { bubble.remove(); }
      else {
        if (answer) { history.push({ role: 'assistant', content: answer, ...(responseMode === 'faq' ? { mode: 'faq' } : {}) }); }
        else { bubble.remove(); if (modeBubble) modeBubble.remove(); history.pop(); } // bỏ câu hỏi lỗi để lần sau không bị lặp user/user
        addBubble('err', err.message || T('failed'));
        if (!answer) { input.value = text; autoGrow(); }
      }
    } finally {
      busy = false; sendBtn.disabled = false; controller = null; save(); input.focus();
    }
  }

  function autoGrow() { input.style.height = 'auto'; input.style.height = Math.min(96, input.scrollHeight) + 'px'; }
  function open() {
    panel.classList.add('open'); input.focus(); scrollDown();
    if (enabledCache === null) checkEnabled().then(() => { if (dataTools && !history.length && !busy) renderAll(); });
  }
  function close() { panel.classList.remove('open'); }

  fab.addEventListener('click', () => panel.classList.contains('open') ? close() : open());
  closeBtn.addEventListener('click', close);
  clearBtn.addEventListener('click', () => {
    if (!confirm(T('confirmClear'))) return;
    if (controller) controller.abort();
    history = []; save(); renderAll();
  });
  form.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  input.addEventListener('input', autoGrow);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('open')) close(); });
  document.addEventListener('app-language-changed', () => { applyLang(); if (history.length) { /* giữ nguyên hội thoại */ } else renderAll(); });

  document.addEventListener('inspection-reminders-updated', e => {
    const n = (e.detail && e.detail.count) || 0;
    fabDot.textContent = String(n);
    fab.classList.toggle('has-remind', n > 0 && !panel.classList.contains('open'));
    if (!busy) renderAll();
  });
  fab.addEventListener('click', () => fab.classList.remove('has-remind'));

  applyLang();
  if (history.length) renderAll();
})();
