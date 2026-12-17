const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const ExcelJS = require('exceljs');
const express = require('express');
const { randomBytes } = require('node:crypto');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'burn-products-import-test-'));
process.env.DB_PATH = path.join(tempDir, 'test.sqlite');
process.env.UPLOADS_DIR = path.join(tempDir, 'uploads');
process.env.ADMIN_USER = 'import-test-admin';
process.env.ADMIN_PASSWORD = randomBytes(32).toString('hex');

const { closeDatabase, prepare } = require('../database/database');
const productsRouter = require('../routes/products');
const app = express();
app.use('/products', productsRouter);
app.use((error, _req, res, _next) => res.status(500).json({ error: error.message }));

let server;

before(async () => {
  server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  closeDatabase();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('re-importing an existing order updates Excel date cells and order/product details', async () => {
  const customerId = Number(prepare('INSERT INTO customers (name) VALUES (?)')
    .run('Import Regression Customer').lastInsertRowid);
  const orderId = Number(prepare(`INSERT INTO purchase_orders (customer_id, po_number, po_date, due_date, owner, note)
    VALUES (?, ?, ?, ?, ?, ?)`)
    .run(customerId, 'IMPORT-REIMPORT-001', '2020-01-01', '2020-01-02', 'Old owner', 'Old note').lastInsertRowid);
  prepare('INSERT INTO products (order_id, product_code, size) VALUES (?, ?, ?)')
    .run(orderId, 'IMPORT-SKU-001', 'Old size');

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Order');
  sheet.addRow(['customer_name', 'po_number', 'po_date', 'due_date', 'product_code', 'note', 'salesperson', 'size']);
  sheet.addRow([
    'Import Regression Customer',
    'IMPORT-REIMPORT-001',
    new Date('2026-06-11T00:00:00.000Z'),
    new Date('2026-07-12T00:00:00.000Z'),
    'IMPORT-SKU-001',
    'Updated note',
    'Updated owner',
    'New size'
  ]);
  sheet.getCell('C2').numFmt = 'yyyy-mm-dd';
  sheet.getCell('D2').numFmt = 'yyyy-mm-dd';
  const fileBuffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function importWorkbook(suffix) {
    const form = new FormData();
    form.append('file', new Blob([fileBuffer]), 'reimport.xlsx');
    const response = await fetch(`${baseUrl}/products/import${suffix}`, { method: 'POST', body: form });
    const body = await response.json();
    assert.equal(response.ok, true, body.error || `HTTP ${response.status}`);
    return body;
  }

  const preview = await importWorkbook('?preview=1');
  assert.equal(preview.update_po_count, 1);
  assert.equal(preview.rows[0].will_update_po, true);
  assert.equal(preview.rows[0].po_date, '2026-06-11');
  assert.equal(preview.rows[0].due_date, '2026-07-12');

  const result = await importWorkbook('');
  const savedOrder = prepare('SELECT po_date, due_date, owner, note FROM purchase_orders WHERE id = ?').get(orderId);
  const savedProduct = prepare('SELECT size FROM products WHERE order_id = ? AND product_code = ?')
    .get(orderId, 'IMPORT-SKU-001');
  const productCount = prepare('SELECT COUNT(*) AS count FROM products WHERE order_id = ? AND product_code = ?')
    .get(orderId, 'IMPORT-SKU-001').count;

  assert.equal(result.updated_pos, 1);
  assert.equal(result.updated, 1);
  assert.equal(savedOrder.po_date, '2026-06-11');
  assert.equal(savedOrder.due_date, '2026-07-12');
  assert.equal(savedOrder.owner, 'Updated owner');
  assert.equal(savedOrder.note, 'Updated note');
  assert.equal(savedProduct.size, 'New size');
  assert.equal(productCount, 1);
});
