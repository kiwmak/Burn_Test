// routes/assistant.js — Trợ lý AI hỏi đáp. Hỗ trợ 2 nhà cung cấp, stream về trình duyệt qua SSE:
//   gemini    (GEMINI_API_KEY)    — có gói miễn phí của Google
//   anthropic (ANTHROPIC_API_KEY) — Claude API (trả phí)
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { buildSystemPrompt } = require('../lib/assistantKnowledge');
const { TOOL_DECLARATIONS, runTool } = require('../lib/assistantTools');
const { answerFaq } = require('../lib/assistantFaq');
const { getUpcomingInspections } = require('../lib/inspectionReminders');

const router = express.Router();

const MAX_MESSAGES = 20;          // số lượt hội thoại gần nhất gửi lên model
const MAX_CHARS = 2000;           // độ dài tối đa mỗi tin nhắn
const RATE_LIMIT = Number(process.env.ASSISTANT_RATE_PER_MIN) || 12; // số câu hỏi / phút / người dùng
const MAX_TOKENS = Math.min(4000, Math.max(200, Number(process.env.ASSISTANT_MAX_TOKENS) || 900));
const KNOWN_LANGS = new Set(['vi', 'en', 'zh']);
// Tra cứu số liệu thật (chỉ-đọc) qua function calling. Mỗi vòng tra cứu tốn thêm 1 request tới API (tính vào hạn mức free).
const TOOLS_ENABLED = process.env.ASSISTANT_DATA_TOOLS !== '0';
const MAX_TOOL_ROUNDS = Math.min(5, Math.max(1, Number(process.env.ASSISTANT_MAX_TOOL_ROUNDS) || 3));

function todayLocal() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ---------- Nhà cung cấp ----------
function pickProvider() {
  const want = String(process.env.ASSISTANT_PROVIDER || '').toLowerCase();
  if (want === 'gemini' || want === 'anthropic') return want;
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  return '';
}

const PROVIDERS = {
  gemini: {
    keyEnv: 'GEMINI_API_KEY',
    supportsTools: true,
    _auto: { model: '', ranked: [], at: 0 },
    _cool: new Map(), // tên model -> thời điểm được thử lại (model đang quá tải / hết hạn mức)
    explicitModel: () => !!process.env.GEMINI_MODEL,
    model() { return process.env.GEMINI_MODEL || this._auto.model || 'gemini-2.5-flash'; },
    baseUrl: () => (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, ''),
    // Hỏi Google xem key này gọi được những model nào (hỗ trợ generateContent)
    async listModels() {
      const names = [];
      let token = '';
      for (let page = 0; page < 5; page++) {
        const r = await fetch(`${this.baseUrl()}/v1beta/models?pageSize=200${token ? '&pageToken=' + encodeURIComponent(token) : ''}`, {
          headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY }, signal: AbortSignal.timeout(2000)
        });
        if (!r.ok) throw new Error('list models ' + r.status);
        const j = await r.json();
        for (const m of j.models || []) {
          const methods = m.supportedGenerationMethods || [];
          if (methods.includes('streamGenerateContent') || methods.includes('generateContent')) names.push(String(m.name || '').replace(/^models\//, ''));
        }
        token = j.nextPageToken || '';
        if (!token) break;
      }
      return names;
    },
    // Chọn model Flash dùng được, ưu tiên bản ổn định (không preview/exp), bản mới hơn, và bản không "lite"
    rankModels(names) {
      const bad = /image|tts|live|audio|embed|robotics|computer|native|dictation|aqa|imagen|veo|gemma|learnlm|thinking-exp|customtools/i;
      const cands = names.filter(n => /^gemini-/.test(n) && /flash/.test(n) && !bad.test(n));
      const score = n => {
        const ver = (n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1];
        return [/preview|exp/.test(n) ? 0 : 1, /latest/.test(n) ? 0 : 1, /lite/.test(n) ? 0 : 1, parseFloat(ver) || 0];
      };
      // gemini-2.5-flash-lite có hạn mức free cao hơn nhưng yếu hơn; chỉ dùng khi không có flash thường
      cands.sort((a, b) => { const x = score(a), y = score(b); for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return y[i] - x[i]; return a.length - b.length; });
      return cands;
    },
    async resolveModel(force) {
      if (this.explicitModel()) return;
      const fresh = this._auto.model && Date.now() - this._auto.at < 3600000;
      if (fresh && !force) return;
      try {
        const names = await this.listModels();
        const ranked = this.rankModels(names);
        const pick = ranked[0];
        if (pick) { if (pick !== this._auto.model) console.log('[assistant/gemini] Tự chọn model:', pick, ranked.length > 1 ? `(dự phòng: ${ranked.slice(1, 4).join(', ')})` : ''); this._auto = { model: pick, ranked, at: Date.now() }; }
        else console.error('[assistant/gemini] Không tìm thấy model Flash phù hợp. Model khả dụng:', names.join(', '));
      } catch (e) { console.error('[assistant/gemini] Không lấy được danh sách model:', e.message); }
    },
    // Đánh dấu model đang lỗi để các câu hỏi sau bỏ qua một lúc: 503 quá tải, 429 hết hạn mức (tính riêng từng model), 404 đã bị ngừng
    markBad(model, status) {
      const ms = status === 404 ? 3600000 : status === 429 ? 60000 : 120000;
      this._cool.set(model, Date.now() + ms);
      if (status === 404) this._auto.at = 0; // lần sau lấy lại danh sách model
    },
    // Danh sách model sẽ thử lần lượt cho một câu hỏi (tối đa 3). [null] = dùng model cố định trong .env
    candidates() {
      if (this.explicitModel()) return [null];
      const now = Date.now();
      const ok = this._auto.ranked.filter(n => (this._cool.get(n) || 0) <= now);
      const list = (ok.length ? ok : this._auto.ranked).slice(0, 3);
      return list.length ? list : [null];
    },
    async notFoundHelp() {
      try {
        const names = (await this.listModels()).filter(n => /^gemini-/.test(n)).slice(0, 8);
        return names.length ? ` Model khả dụng với key của bạn: ${names.join(', ')}.` : '';
      } catch (_) { return ''; }
    },
    buildRequest({ system, messages, model: override, extraContents, tools }) {
      const base = this.baseUrl();
      const model = encodeURIComponent(override || this.model());
      return {
        url: `${base}/v1beta/models/${model}:streamGenerateContent?alt=sse`,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: {
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })).concat(extraContents || []),
          ...(tools ? { tools: [{ functionDeclarations: tools }] } : {}),
          // Model Gemini mới tính cả "token suy nghĩ" vào giới hạn này, nên để rộng hơn để câu trả lời không bị cắt
          generationConfig: { maxOutputTokens: Math.max(MAX_TOKENS, 2048), temperature: 0.3 }
        }
      };
    },
    // Trả về { text } | { error } | null cho mỗi sự kiện SSE
    parseEvent(ev) {
      if (ev.error) return { error: 'Dịch vụ AI bị gián đoạn giữa chừng. Vui lòng thử lại.' };
      const cand = ev.candidates && ev.candidates[0];
      const parts = (cand && cand.content && cand.content.parts) || [];
      const text = parts.filter(p => p && typeof p.text === 'string' && !p.thought).map(p => p.text).join('');
      const calls = parts.filter(p => p && p.functionCall && p.functionCall.name).map(p => ({ name: p.functionCall.name, args: p.functionCall.args || {} }));
      // rawParts giữ nguyên (gồm cả thoughtSignature) để gửi lại cho model ở vòng tra cứu kế tiếp — Gemini 3 bắt buộc
      if (text || calls.length || parts.length) return { text, calls, rawParts: parts };
      const blocked = (ev.promptFeedback && ev.promptFeedback.blockReason) || (cand && /SAFETY|BLOCKLIST|PROHIBITED|RECITATION/.test(cand.finishReason || '') ? cand.finishReason : '');
      if (blocked) return { error: 'Trợ lý không thể trả lời câu hỏi này. Hãy thử diễn đạt khác.' };
      return null;
    },
    httpError(status, detail) {
      if (status === 400 && /API key/i.test(detail)) return 'API key Gemini không hợp lệ. Kiểm tra lại GEMINI_API_KEY.';
      if (status === 401 || status === 403) return 'API key Gemini không có quyền dùng model này hoặc đã bị thu hồi.';
      if (status === 404) return 'Không tìm thấy model Gemini' + (process.env.GEMINI_MODEL ? ` "${process.env.GEMINI_MODEL}"` : '') + '. Đặt hoặc xóa GEMINI_MODEL trong .env rồi khởi động lại.';
      if (status === 429) return 'Đã hết hạn mức miễn phí của Gemini (theo phút hoặc theo ngày). Vui lòng thử lại sau.';
      if (status === 503 || status === 500) return 'Dịch vụ Gemini đang quá tải. Vui lòng thử lại sau ít phút.';
      return 'Dịch vụ AI đang gặp sự cố. Vui lòng thử lại sau.';
    }
  },
  anthropic: {
    keyEnv: 'ANTHROPIC_API_KEY',
    model: () => process.env.ASSISTANT_MODEL || 'claude-haiku-5-5',
    buildRequest({ system, messages }) {
      const base = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
      return {
        url: base + '/v1/messages',
        headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: { model: this.model(), max_tokens: MAX_TOKENS, system, messages, stream: true }
      };
    },
    parseEvent(ev) {
      if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta' && ev.delta.text) return { text: ev.delta.text };
      if (ev.type === 'error') return { error: 'Dịch vụ AI bị gián đoạn giữa chừng. Vui lòng thử lại.' };
      return null;
    },
    httpError(status) {
      const map = { 401: 'API key không hợp lệ hoặc đã bị thu hồi.', 403: 'API key không có quyền dùng model này.', 404: 'Không tìm thấy model đã cấu hình (ASSISTANT_MODEL).', 429: 'Dịch vụ AI đang quá tải hoặc hết hạn mức. Vui lòng thử lại sau.' };
      return map[status] || 'Dịch vụ AI đang gặp sự cố. Vui lòng thử lại sau.';
    }
  }
};

function activeProvider() {
  const name = pickProvider();
  const p = name && PROVIDERS[name];
  return p && process.env[p.keyEnv] ? { name, impl: p } : null;
}

// ---------- Giới hạn tốc độ ----------
const hits = new Map(); // userId -> mảng timestamp
function rateLimited(userId) {
  const now = Date.now();
  const list = (hits.get(userId) || []).filter(t => now - t < 60000);
  if (list.length >= RATE_LIMIT) { hits.set(userId, list); return true; }
  list.push(now);
  hits.set(userId, list);
  return false;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) { if (!v.some(t => now - t < 60000)) hits.delete(k); }
}, 5 * 60 * 1000).unref();

function sanitizeMessages(input) {
  if (!Array.isArray(input)) return null;
  const out = [];
  for (const m of input.slice(-MAX_MESSAGES)) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) continue;
    const content = String(m.content ?? '').trim().slice(0, MAX_CHARS);
    if (!content) continue;
    // Các API yêu cầu xen kẽ user/assistant: gộp các tin liên tiếp cùng vai trò
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role) prev.content += '\n' + content;
    else out.push({ role: m.role, content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  if (!out.length || out[out.length - 1].role !== 'user') return null;
  return out;
}

// ---------- Routes ----------
router.get('/status', (_req, res) => {
  const p = activeProvider();
  res.json({ enabled: true, data_tools: true, mode: p ? 'online' : 'faq', provider: p ? p.name : null, model: p ? (p.impl.explicitModel ? (p.impl.explicitModel() ? p.impl.model() : p.impl._auto.model || null) : p.impl.model()) : null });
});

router.post('/chat', requireAuth, async (req, res) => {
  const messages = sanitizeMessages(req.body && req.body.messages);
  if (!messages) return res.status(400).json({ error: 'Nội dung câu hỏi không hợp lệ.' });
  if (rateLimited(req.user.id)) return res.status(429).json({ error: 'Bạn hỏi hơi nhanh. Vui lòng đợi một chút rồi thử lại.' });

  const lang = KNOWN_LANGS.has(req.body && req.body.lang) ? req.body.lang : 'vi';
  const provider = activeProvider();
  const streamHeaders = () => {
    res.status(200).set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.flushHeaders();
  };
  const send = obj => { if (!res.destroyed) res.write('data: ' + JSON.stringify(obj) + '\n\n'); };
  const sendFaq = () => {
    send({ mode: 'faq' });
    send({ t: answerFaq(messages[messages.length - 1].content, lang) });
    send({ done: true });
  };
  if (!provider) {
    streamHeaders();
    sendFaq();
    return res.end();
  }

  const view = String((req.body && req.body.view) || '').slice(0, 40);
  const toolsOn = TOOLS_ENABLED && !!provider.impl.supportsTools;
  // Lịch kiểm hàng hôm nay + ngày mai đưa thẳng vào ngữ cảnh để trợ lý nhắc được cả khi không bật công cụ tra cứu.
  let reminders = '';
  try {
    reminders = getUpcomingInspections(1).items.map(i =>
      `- ${i.days_left === 0 ? 'HÔM NAY' : 'NGÀY MAI'} (${i.inspection_date}): khách kiểm ${i.inspector_name}; PO: ${i.orders.map(o => `${o.po_number} (${o.customer_name})`).join(', ') || '—'}`
    ).join('\n');
  } catch (_) { /* không có lịch / lỗi đọc -> bỏ qua */ }
  const system = buildSystemPrompt({ view, lang, user: req.user, dataTools: toolsOn, today: todayLocal(), reminders });
  if (provider.impl.resolveModel) await provider.impl.resolveModel(false);

  const controller = new AbortController();
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });
  const timeout = setTimeout(() => controller.abort(), 90000);
  const connectionTimeout = setTimeout(() => controller.abort(), 8000);

  const callUpstream = (model, extra) => {
    const spec = provider.impl.buildRequest({ system, messages, model, extraContents: extra, tools: toolsOn ? TOOL_DECLARATIONS : undefined });
    return fetch(spec.url, { method: 'POST', signal: controller.signal, headers: spec.headers, body: JSON.stringify(spec.body) });
  };
  let upstream;
  let usedModel = null;
  const seen = []; // mã lỗi của các lần thử
  try {
    // Thử lần lượt các model: nếu model bị quá tải (503), hết hạn mức (429) hoặc đã ngừng (404) thì chuyển sang model dự phòng
    const list = provider.impl.candidates ? provider.impl.candidates() : [null];
    for (let i = 0; i < list.length; i++) {
      usedModel = list[i];
      upstream = await callUpstream(list[i], []);
      if (!upstream.ok) seen.push(upstream.status);
      if (upstream.ok || !list[i] || ![404, 429, 500, 503].includes(upstream.status) || i === list.length - 1) break;
      console.error(`[assistant/${provider.name}] ${list[i]} lỗi ${upstream.status}, chuyển sang ${list[i + 1]}`);
      provider.impl.markBad(list[i], upstream.status);
      try { await upstream.body.cancel(); } catch (_) {}
    }
    if (!upstream.ok && provider.impl.markBad && upstream.status !== 400) {
      if (usedModel && [404, 429, 500, 503].includes(upstream.status)) provider.impl.markBad(usedModel, upstream.status);
    }
  } catch (err) {
    clearTimeout(timeout);
    clearTimeout(connectionTimeout);
    if (res.headersSent || res.destroyed) return;
    console.warn(`[assistant/${provider.name}] Không kết nối được API; chuyển sang FAQ: ${err.message}`);
    streamHeaders();
    sendFaq();
    return res.end();
  }
  clearTimeout(connectionTimeout);

  if (!upstream.ok) {
    clearTimeout(timeout);
    let detail = '';
    try { detail = (await upstream.text()).slice(0, 300); } catch (_) {}
    console.error(`[assistant/${provider.name}] API lỗi`, upstream.status, detail);
    streamHeaders();
    sendFaq();
    return res.end();
  }

  streamHeaders();
  let aiTextSent = false;

  // Đọc một luồng SSE từ nhà cung cấp: gửi chữ về trình duyệt ngay, gom các lệnh tra cứu (nếu có)
  async function consume(up) {
    const decoder = new TextDecoder();
    let buf = '';
    const r = { gotText: false, failed: false, calls: [], modelParts: [] };
    const handleBlock = block => {
      const dataLine = block.split('\n').find(l => l.startsWith('data:'));
      if (!dataLine) return;
      let ev;
      try { ev = JSON.parse(dataLine.slice(5).trim()); } catch (_) { return; }
      const out = provider.impl.parseEvent(ev);
      if (!out) return;
      if (out.rawParts) r.modelParts.push(...out.rawParts);
      if (out.calls && out.calls.length) r.calls.push(...out.calls);
      if (out.text) { r.gotText = true; aiTextSent = true; send({ t: out.text }); }
      else if (out.error) { r.failed = true; console.error(`[assistant/${provider.name}] stream lỗi`, JSON.stringify(ev).slice(0, 300)); }
    };
    for await (const chunk of up.body) {
      buf += decoder.decode(chunk, { stream: true }).replace(/\r\n/g, '\n');
      let idx;
      while ((idx = buf.indexOf('\n\n')) !== -1) {
        const block = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        handleBlock(block);
      }
    }
    if (buf.trim()) handleBlock(buf); // sự kiện cuối không có dòng trống kết thúc
    return r;
  }

  try {
    const extra = []; // lượt model gọi hàm + kết quả hàm, gửi kèm ở vòng kế tiếp
    let round = 0;
    for (;;) {
      const r = await consume(upstream);
      if (r.failed) {
        if (!aiTextSent) sendFaq();
        else send({ error: 'Dịch vụ AI bị gián đoạn giữa chừng. Vui lòng thử lại.' });
        break;
      }
      if (r.calls.length && toolsOn) {
        if (round >= MAX_TOOL_ROUNDS) { send({ error: 'Câu hỏi cần tra cứu quá nhiều lần. Hãy hỏi cụ thể hơn (ví dụ thêm khoảng ngày hoặc khách hàng).' }); break; }
        round++;
        const responses = r.calls.map(c => {
          console.log(`[assistant] tra cứu ${c.name} ${JSON.stringify(c.args).slice(0, 200)}`);
          return { functionResponse: { name: c.name, response: runTool(c.name, c.args) } };
        });
        extra.push({ role: 'model', parts: r.modelParts }, { role: 'user', parts: responses });
        if (r.gotText) send({ t: '\n\n' });
        send({ status: 'lookup' });
        const next = await callUpstream(usedModel, extra);
        if (!next.ok) {
          let detail = '';
          try { detail = (await next.text()).slice(0, 300); } catch (_) {}
          console.error(`[assistant/${provider.name}] API lỗi ở vòng tra cứu ${round}`, next.status, detail);
          if (provider.impl.markBad && usedModel && [404, 429, 500, 503].includes(next.status)) provider.impl.markBad(usedModel, next.status);
          if (!aiTextSent) sendFaq();
          else send({ error: provider.impl.httpError(next.status, detail) });
          break;
        }
        upstream = next;
        continue;
      }
      if (!r.gotText) sendFaq();
      else send({ done: true });
      break;
    }
  } catch (err) {
    if (!res.destroyed) {
      try {
        if (!aiTextSent) sendFaq();
        else send({ error: 'Kết nối tới dịch vụ AI bị ngắt. Vui lòng thử lại.' });
      } catch (_) {}
    }
  } finally {
    clearTimeout(timeout);
    res.end();
  }
});

module.exports = router;
