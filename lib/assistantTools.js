// lib/assistantTools.js — Công cụ tra cứu số liệu CHỈ-ĐỌC cho Trợ lý AI.
// Chỉ có các câu SELECT cố định, tham số hóa; model không tự viết SQL và không có đường nào ghi/sửa dữ liệu.
const { prepare } = require('../database/database');
const { getUpcomingInspections } = require('./inspectionReminders');

const RESULTS = ['PASS', 'FAIL', 'PENDING', 'BURNING'];
const MAX_ROWS = 20;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const TOOL_DECLARATIONS = [
  {
    name: 'count_tests',
    description: 'Đếm số lần Burn Test theo kết quả (PASS, FAIL, PENDING, BURNING). Dùng cho câu hỏi dạng "bao nhiêu test...". Lọc theo ngày test (test_date), khách hàng, số PO, mã sản phẩm; bỏ trống bộ lọc nào thì không lọc theo mục đó (tức là tính trên toàn bộ dữ liệu).',
    parameters: {
      type: 'OBJECT',
      properties: {
        from_date: { type: 'STRING', description: 'Từ ngày test, định dạng YYYY-MM-DD (bao gồm ngày này).' },
        to_date: { type: 'STRING', description: 'Đến ngày test, định dạng YYYY-MM-DD (bao gồm ngày này).' },
        result: { type: 'STRING', description: 'Chỉ đếm một kết quả: PASS, FAIL, PENDING hoặc BURNING.' },
        customer: { type: 'STRING', description: 'Một phần tên khách hàng.' },
        po: { type: 'STRING', description: 'Một phần số PO.' },
        product_code: { type: 'STRING', description: 'Một phần mã sản phẩm.' }
      }
    }
  },
  {
    name: 'upcoming_inspections',
    description: 'Tra cứu LỊCH KIỂM HÀNG của khách (hôm nay và các ngày sắp tới) kèm khách kiểm và danh sách PO. Dùng cho câu hỏi như "mai có kiểm hàng không", "tuần này khách nào đến kiểm". days_ahead = số ngày tính từ hôm nay (0 = chỉ hôm nay, 1 = hôm nay + ngày mai, mặc định 1, tối đa 14). days_left = 0 là hôm nay, 1 là ngày mai.',
    parameters: {
      type: 'OBJECT',
      properties: {
        days_ahead: { type: 'INTEGER', description: 'Số ngày tới cần xem (0–14), mặc định 1.' }
      }
    }
  },
  {
    name: 'list_tests',
    description: `Liệt kê các lần Burn Test (mới nhất trước), tối đa ${MAX_ROWS} dòng, kèm tổng số dòng khớp. Dùng khi cần biết cụ thể là test nào (mã hàng, PO, khách, thời gian đốt, người test). Cùng bộ lọc với count_tests.`,
    parameters: {
      type: 'OBJECT',
      properties: {
        from_date: { type: 'STRING', description: 'Từ ngày test, YYYY-MM-DD.' },
        to_date: { type: 'STRING', description: 'Đến ngày test, YYYY-MM-DD.' },
        result: { type: 'STRING', description: 'PASS, FAIL, PENDING hoặc BURNING.' },
        customer: { type: 'STRING', description: 'Một phần tên khách hàng.' },
        po: { type: 'STRING', description: 'Một phần số PO.' },
        product_code: { type: 'STRING', description: 'Một phần mã sản phẩm.' },
        limit: { type: 'INTEGER', description: `Số dòng tối đa (mặc định 10, tối đa ${MAX_ROWS}).` }
      }
    }
  }
];

const likeEscape = s => String(s).replace(/[\\%_]/g, m => '\\' + m);
const clean = v => (v == null ? '' : String(v).trim().slice(0, 60));

function buildFilter(args = {}) {
  const where = [];
  const params = [];
  const applied = {};
  const from = clean(args.from_date), to = clean(args.to_date);
  if (from) { if (!DATE_RE.test(from)) throw new Error('from_date phải có dạng YYYY-MM-DD'); where.push('substr(bt.test_date,1,10) >= ?'); params.push(from); applied.from_date = from; }
  if (to) { if (!DATE_RE.test(to)) throw new Error('to_date phải có dạng YYYY-MM-DD'); where.push('substr(bt.test_date,1,10) <= ?'); params.push(to); applied.to_date = to; }
  const result = clean(args.result).toUpperCase();
  if (result) { if (!RESULTS.includes(result)) throw new Error('result chỉ nhận PASS, FAIL, PENDING hoặc BURNING'); where.push('bt.result = ?'); params.push(result); applied.result = result; }
  const customer = clean(args.customer);
  if (customer) { where.push("c.name LIKE ? ESCAPE '\\'"); params.push('%' + likeEscape(customer) + '%'); applied.customer = customer; }
  const po = clean(args.po);
  if (po) { where.push("po.po_number LIKE ? ESCAPE '\\'"); params.push('%' + likeEscape(po) + '%'); applied.po = po; }
  const code = clean(args.product_code);
  if (code) { where.push("bt.product_code LIKE ? ESCAPE '\\'"); params.push('%' + likeEscape(code) + '%'); applied.product_code = code; }
  return { clause: where.length ? ' AND ' + where.join(' AND ') : '', params, applied };
}

const FROM = `FROM burn_tests bt
  JOIN purchase_orders po ON po.id = bt.purchase_order_id
  JOIN customers c ON c.id = po.customer_id
  WHERE 1=1`;

function countTests(args) {
  const f = buildFilter(args);
  const rows = prepare(`SELECT bt.result AS result, COUNT(*) AS n ${FROM}${f.clause} GROUP BY bt.result`).all(...f.params);
  const out = { PASS: 0, FAIL: 0, PENDING: 0, BURNING: 0 };
  let total = 0;
  for (const r of rows) { total += r.n; if (r.result in out) out[r.result] = r.n; }
  return { filters_applied: f.applied, total, by_result: out };
}

function listTests(args) {
  const f = buildFilter(args);
  const limit = Math.min(MAX_ROWS, Math.max(1, parseInt(args && args.limit, 10) || 10));
  const total = prepare(`SELECT COUNT(*) AS n ${FROM}${f.clause}`).get(...f.params).n;
  const rows = prepare(`SELECT substr(bt.test_date,1,10) AS test_date, c.name AS customer, po.po_number AS po,
      bt.product_code, bt.result, bt.start_datetime, bt.end_datetime, bt.total_burn_time, bt.tester
    ${FROM}${f.clause} ORDER BY bt.test_date DESC, bt.id DESC LIMIT ?`).all(...f.params, limit);
  return { filters_applied: f.applied, total_matching: total, returned: rows.length, truncated: total > rows.length, tests: rows };
}

function upcomingInspections(args) {
  const raw = args && args.days_ahead;
  const r = getUpcomingInspections(raw === undefined || raw === null || raw === '' ? 1 : raw);
  return {
    today: r.today,
    days_ahead: r.days_ahead,
    total: r.items.length,
    inspections: r.items.map(i => ({
      inspection_date: i.inspection_date,
      days_left: i.days_left,
      inspector: i.inspector_name,
      orders: i.orders.map(o => ({ po: o.po_number, customer: o.customer_name }))
    }))
  };
}

const HANDLERS = { count_tests: countTests, list_tests: listTests, upcoming_inspections: upcomingInspections };

// Luôn trả về object (Gemini yêu cầu functionResponse.response là object); lỗi cũng trả về dạng { error }.
function runTool(name, args) {
  const fn = HANDLERS[name];
  if (!fn) return { error: 'Công cụ không tồn tại: ' + name };
  try { return fn(args && typeof args === 'object' ? args : {}); }
  catch (e) { return { error: String(e && e.message || e).slice(0, 200) }; }
}

module.exports = { TOOL_DECLARATIONS, runTool };
