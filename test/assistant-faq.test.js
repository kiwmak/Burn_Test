const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-assistant-faq-'));
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.UPLOADS_DIR = path.join(tmp, 'uploads');
process.env.JWT_SECRET = 'assistant-faq-test-secret';
delete process.env.GEMINI_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ASSISTANT_PROVIDER;

const { prepare, closeDatabase } = require('../database/database');
const { signToken } = require('../lib/auth');
const { answerFaq } = require('../lib/assistantFaq');
const { optionalAuth } = require('../middleware/auth');
const assistantRouter = require('../routes/assistant');

const customerId = prepare("INSERT INTO customers(name) VALUES ('FAQ Customer')").run().lastInsertRowid;
const orderId = prepare("INSERT INTO purchase_orders(customer_id, po_number) VALUES (?, 'FAQ-PO')")
  .run(customerId).lastInsertRowid;
prepare("INSERT INTO burn_tests(purchase_order_id, product_code, test_date, result) VALUES (?, 'FAQ-001', '2026-12-10', 'PENDING')")
  .run(orderId);
prepare("INSERT INTO burn_tests(purchase_order_id, product_code, test_date, result) VALUES (?, 'FAQ-002', '2026-12-10', 'PASS')")
  .run(orderId);
prepare("INSERT INTO burn_tests(purchase_order_id, product_code, test_date, result) VALUES (?, 'FAQ-003', '2026-12-10', 'BURNING')")
  .run(orderId);
const userId = prepare("INSERT INTO users(username, password_hash, role) VALUES ('faq-user', 'unused', 'user')")
  .run().lastInsertRowid;
const token = signToken({ id: userId, username: 'faq-user', role: 'user' });

const app = express();
app.use(express.json());
app.use(optionalAuth);
app.use('/assistant', assistantRouter);
let server;

test.before(async () => {
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
});

test.after(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  closeDatabase();
  fs.rmSync(tmp, { recursive: true, force: true });
});

function request(pathname, { method = 'GET', body } = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path: pathname,
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {})
      }
    }, response => {
      let data = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { data += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, data }));
    });
    request.on('error', reject);
    if (body) request.write(JSON.stringify(body));
    request.end();
  });
}

test('FAQ answers common guidance and reads local test counts', () => {
  assert.match(answerFaq('Cách thêm kết quả test mới?'), /Thêm mới/);
  assert.match(answerFaq('Còn bao nhiêu test Pending?'), /có 1 Burn Test trạng thái PENDING/);
  assert.match(answerFaq('Còn bao nhiêu test đang đốt?'), /có 1 Burn Test trạng thái BURNING/);
  assert.match(answerFaq('Câu hỏi không có trong FAQ'), /FAQ offline/);
});

test('FAQ covers extended offline topics', () => {
  const cases = [
    ['Tạo lịch kiểm hàng thế nào?', /Nghiệp vụ > Lịch kiểm hàng/],
    ['Làm sao xuất báo cáo tuần?', /Tổng hợp tuần/],
    ['Mẫu báo cáo ở đâu?', /\+ Thêm mới/],
    ['Cách quay video bằng chứng', /30 giây/],
    ['Làm sao thêm PO mới?', /Thêm PO/],
    ['Import sản phẩm từ Excel', /Danh mục > Sản phẩm/],
    ['In tem', /Tem Excel/],
    ['Ảnh khách kiểm', /Mở camera để chụp/],
    ['Test hàng mẫu', /Test đốt hàng mẫu/],
    ['iPhone không mở được camera', /testdot-pc-root-ca\.cer/],
    ['Camera không hiện', /Mở camera thiết bị/],
    ['Xóa bộ lọc', /bộ lọc/],
    ['Xoá test', /🗑/],
    ['Sửa kết quả test', /✎/],
    ['Total burn time nhập thế nào', /Thêm ngày/],
    ['Mất mạng à, sao trả lời ngắn vậy?', /GEMINI_API_KEY/],
    ['Class muội 5–1 nghĩa là gì?', /Class 5–3/],
    ['PENDING là gì?', /4 trạng thái/],
    ['Đổi ngôn ngữ', /中文/]
  ];
  for (const [question, expected] of cases) assert.match(answerFaq(question), expected, question);
  // Dữ liệu mẫu có 1 PASS, 0 FAIL: "không đạt" phải đếm FAIL, không được nhầm sang PASS
  assert.doesNotMatch(answerFaq('Bao nhiêu test không đạt?'), /PASS/);
  assert.match(answerFaq('Bao nhiêu test đạt?'), /có 1 Burn Test trạng thái PASS/);
  assert.doesNotMatch(answerFaq('How many tests failed?', 'en'), /PASS/);
  assert.match(answerFaq('如何修改密码？', 'zh'), /修改密码/);
});

test('assistant remains available without an AI provider and returns scripted FAQ', async () => {
  const status = await request('/assistant/status');
  assert.equal(JSON.parse(status.data).enabled, true);
  assert.equal(JSON.parse(status.data).mode, 'faq');

  const response = await request('/assistant/chat', {
    method: 'POST',
    body: { messages: [{ role: 'user', content: 'Cách thêm kết quả test mới?' }], lang: 'vi' }
  });
  assert.equal(response.status, 200);
  assert.match(response.data, /"mode":"faq"/);
  assert.match(response.data, /Thêm mới/);
});

test('assistant falls back to FAQ when the online API is unreachable', async () => {
  const originalFetch = global.fetch;
  const originalProvider = process.env.ASSISTANT_PROVIDER;
  process.env.ASSISTANT_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'test-model';
  global.fetch = async () => { throw new Error('offline'); };

  try {
    const response = await request('/assistant/chat', {
      method: 'POST',
      body: { messages: [{ role: 'user', content: 'How do I add a new test?' }], lang: 'en' }
    });
    assert.equal(response.status, 200);
    assert.match(response.data, /"mode":"faq"/);
    assert.match(response.data, /Add New/);
  } finally {
    global.fetch = originalFetch;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
    if (originalProvider === undefined) delete process.env.ASSISTANT_PROVIDER;
    else process.env.ASSISTANT_PROVIDER = originalProvider;
  }
});
