const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { prepare, UPLOADS_DIR } = require('../database/database');
const router = express.Router();

const poAttachmentDir = path.join(UPLOADS_DIR, 'po-attachments');
fs.mkdirSync(poAttachmentDir, { recursive: true });
const poAttachmentUpload = multer({
  storage: multer.diskStorage({
    destination: poAttachmentDir,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `po-${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`);
    }
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const blocked = /\.(exe|bat|cmd|com|msi|scr|vbs|js)$/i.test(file.originalname || '');
    if (blocked) {
      const err = new Error('Không cho phép đính kèm file thực thi');
      err.statusCode = 400;
      return cb(err, false);
    }
    cb(null, true);
  }
});

function getPO(id) {
  const row = prepare(`
    SELECT po.id, po.customer_id, po.po_number, po.po_date, po.due_date, po.status, po.owner, po.note,
      po.created_at, c.name AS customer_name,
      (SELECT COUNT(*) FROM products p WHERE p.order_id = po.id) AS product_count,
      (SELECT COUNT(DISTINCT bt.product_code) FROM burn_tests bt WHERE bt.purchase_order_id = po.id) AS tested_count,
      (SELECT COUNT(*) FROM burn_tests bt WHERE bt.purchase_order_id = po.id AND upper(COALESCE(bt.result,''))='PASS') AS pass_count,
      (SELECT COUNT(*) FROM burn_tests bt WHERE bt.purchase_order_id = po.id AND upper(COALESCE(bt.result,''))='FAIL') AS fail_count,
      (SELECT COUNT(*) FROM burn_tests bt WHERE bt.purchase_order_id = po.id AND upper(COALESCE(bt.result,'')) IN ('PENDING','BURNING')) AS pending_count
    FROM purchase_orders po
    JOIN customers c ON c.id = po.customer_id
    WHERE po.id = ?
  `).get(id);
  if (!row) return null;
  const testedCount = Number(row.tested_count || 0);
  const productCount = Number(row.product_count || 0);
  const untestedCount = Math.max(0, productCount - testedCount);
  const progress = productCount > 0 ? Math.round((testedCount / productCount) * 100) : 0;
  return {
    ...row,
    PO_Id: row.id,
    Cus_id: row.customer_id,
    PO_Name: row.po_number,
    Cus_Name: row.customer_name,
    test_count: testedCount,
    untested_count: untestedCount,
    product_count: productCount,
    pass_count: Number(row.pass_count || 0),
    fail_count: Number(row.fail_count || 0),
    pending_count: Number(row.pending_count || 0),
    progress
  };
}

function listPOs(filters = {}) {
  const customerId = filters.customer_id || filters.cus_id;
  const status = String(filters.status || '').trim();
  let sql = `
    SELECT po.id, po.customer_id, po.po_number, po.po_date, po.due_date, po.status, po.owner, po.note,
      po.created_at, c.name AS customer_name,
      (SELECT COUNT(*) FROM products p WHERE p.order_id = po.id) AS product_count,
      (SELECT COUNT(DISTINCT bt.product_code) FROM burn_tests bt WHERE bt.purchase_order_id = po.id) AS tested_count,
      (SELECT COUNT(*) FROM burn_tests bt WHERE bt.purchase_order_id = po.id AND upper(COALESCE(bt.result,''))='PASS') AS pass_count,
      (SELECT COUNT(*) FROM burn_tests bt WHERE bt.purchase_order_id = po.id AND upper(COALESCE(bt.result,''))='FAIL') AS fail_count,
      (SELECT COUNT(*) FROM burn_tests bt WHERE bt.purchase_order_id = po.id AND upper(COALESCE(bt.result,'')) IN ('PENDING','BURNING')) AS pending_count
    FROM purchase_orders po
    JOIN customers c ON c.id = po.customer_id
  `;
  const params = [];
  if (customerId) { sql += ' WHERE po.customer_id = ?'; params.push(customerId); }
  if (status) {
    sql += customerId ? ' AND upper(po.status) = upper(?)' : ' WHERE upper(po.status) = upper(?)';
    params.push(status);
  }
  sql += ' ORDER BY po.po_number';

  const rows = prepare(sql).all(...params);
  if (!rows.length) return [];

  return rows.map(x => {
    const testedCount = Number(x.tested_count || 0);
    const productCount = Number(x.product_count || 0);
    const untestedCount = Math.max(0, productCount - testedCount);
    const progress = productCount > 0 ? Math.round((testedCount / productCount) * 100) : 0;
    return {
      ...x,
      PO_Id: x.id,
      Cus_id: x.customer_id,
      PO_Name: x.po_number,
      Cus_Name: x.customer_name,
      test_count: testedCount,
      untested_count: untestedCount,
      product_count: productCount,
      pass_count: Number(x.pass_count || 0),
      fail_count: Number(x.fail_count || 0),
      pending_count: Number(x.pending_count || 0),
      progress
    };
  });
}

router.get('/', (req, res, next) => {
  try { res.json(listPOs(req.query)); } catch (err) { next(err); }
});

router.get('/:id', (req, res, next) => {
  try {
    const row = getPO(req.params.id);
    if (!row) return res.status(404).json({ error: 'Không tìm thấy PO' });
    res.json(row);
  } catch (err) { next(err); }
});

router.post('/', (req, res, next) => {
  const customerId = Number(req.body.customer_id ?? req.body.cus_id);
  const poNumber = String(req.body.po_number ?? req.body.po_name ?? '').trim();
  if (!customerId || !poNumber) return res.status(400).json({ error: 'customer_id và po_number là bắt buộc' });
  try {
    const customer = prepare('SELECT id FROM customers WHERE id = ?').get(customerId);
    if (!customer) return res.status(400).json({ error: 'Khách hàng không tồn tại' });

    const dup = prepare('SELECT id FROM purchase_orders WHERE customer_id = ? AND po_number = ?').get(customerId, poNumber);
    if (dup) return res.status(409).json({ error: 'PO này đã tồn tại với khách hàng đã chọn' });

    const poDate = String(req.body.po_date ?? '').trim() || null;
    const dueDate = String(req.body.due_date ?? '').trim() || null;
    const status = String(req.body.status ?? 'NEW').trim().toUpperCase();
    const owner = String(req.body.owner ?? '').trim() || null;
    const note = String(req.body.note ?? '').trim() || null;
    const allowedStatus = ['NEW','TESTING','WAITING_APPROVAL','PASS','FAIL','DELIVERED','CANCELLED'];
    if (!allowedStatus.includes(status)) return res.status(400).json({ error: 'Trạng thái PO không hợp lệ' });
    if (poDate && !/^\d{4}-\d{2}-\d{2}$/.test(poDate)) return res.status(400).json({ error: 'Ngày PO không hợp lệ' });
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return res.status(400).json({ error: 'Ngày hết hạn không hợp lệ' });
    const r = prepare(`INSERT INTO purchase_orders
      (customer_id, po_number, po_date, due_date, status, owner, note)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(customerId, poNumber, poDate, dueDate, status, owner, note);
    prepare('INSERT INTO audit_logs(action,detail) VALUES(?,?)').run('PO_CREATE', `${poNumber} | customer_id=${customerId} | id=${r.lastInsertRowid}`);
    res.status(201).json(getPO(r.lastInsertRowid));
  } catch (err) { next(err); }
});

router.put('/:id', (req, res, next) => {
  try {
    const existing = prepare('SELECT * FROM purchase_orders WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy PO' });

    const customerId = Number(req.body.customer_id ?? req.body.cus_id ?? existing.customer_id);
    const poNumber = String(req.body.po_number ?? req.body.po_name ?? existing.po_number).trim();

    const customer = prepare('SELECT id FROM customers WHERE id = ?').get(customerId);
    if (!customer) return res.status(400).json({ error: 'Khách hàng không tồn tại' });

    const dup = prepare('SELECT id FROM purchase_orders WHERE customer_id = ? AND po_number = ? AND id != ?').get(customerId, poNumber, req.params.id);
    if (dup) return res.status(409).json({ error: 'PO này đã tồn tại với khách hàng đã chọn' });

    const poDate = String(req.body.po_date ?? existing.po_date ?? '').trim() || null;
    const dueDate = String(req.body.due_date ?? existing.due_date ?? '').trim() || null;
    const status = String(req.body.status ?? existing.status ?? 'NEW').trim().toUpperCase();
    const owner = String(req.body.owner ?? existing.owner ?? '').trim() || null;
    const note = String(req.body.note ?? existing.note ?? '').trim() || null;
    const allowedStatus = ['NEW','TESTING','WAITING_APPROVAL','PASS','FAIL','DELIVERED','CANCELLED'];
    if (!allowedStatus.includes(status)) return res.status(400).json({ error: 'Trạng thái PO không hợp lệ' });
    if (poDate && !/^\d{4}-\d{2}-\d{2}$/.test(poDate)) return res.status(400).json({ error: 'Ngày PO không hợp lệ' });
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return res.status(400).json({ error: 'Ngày hết hạn không hợp lệ' });
    prepare(`UPDATE purchase_orders SET
      customer_id=?, po_number=?, po_date=?, due_date=?, status=?, owner=?, note=?
      WHERE id=?`).run(customerId, poNumber, poDate, dueDate, status, owner, note, req.params.id);
    prepare('INSERT INTO audit_logs(action,detail) VALUES(?,?)').run('PO_UPDATE', `${poNumber} | status=${status} | id=${req.params.id}`);
    res.json(getPO(req.params.id));
  } catch (err) { next(err); }
});

router.get('/:id/history', (req, res, next) => {
  try {
    const poId = Number(req.params.id);
    if (!poId) return res.status(400).json({ error: 'PO không hợp lệ' });
    const rows = prepare(`
      SELECT id, action, detail, created_at
      FROM audit_logs
      WHERE detail LIKE ?
      ORDER BY id DESC
      LIMIT 100
    `).all(`%| id=${poId}%`);
    res.json(rows);
  } catch (err) { next(err); }
});

router.get('/:id/attachments', (req, res, next) => {
  try {
    const poId = Number(req.params.id);
    res.json(prepare(`
      SELECT id, purchase_order_id, file_name, original_name, mime_type, file_size, file_url, created_at
      FROM po_attachments
      WHERE purchase_order_id = ?
      ORDER BY id DESC
    `).all(poId));
  } catch (err) { next(err); }
});

router.post('/:id/attachments', poAttachmentUpload.single('file'), (req, res, next) => {
  try {
    const poId = Number(req.params.id);
    const po = prepare('SELECT po_number FROM purchase_orders WHERE id=?').get(poId);
    if (!po) return res.status(404).json({ error: 'Không tìm thấy PO' });
    if (!req.file) return res.status(400).json({ error: 'Vui lòng chọn file đính kèm' });
    const relativeName = `po-attachments/${req.file.filename}`;
    const r = prepare(`
      INSERT INTO po_attachments
        (purchase_order_id, file_name, original_name, mime_type, file_size, file_url)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(poId, req.file.filename, req.file.originalname, req.file.mimetype, req.file.size, `/uploads/${relativeName}`);
    prepare('INSERT INTO audit_logs(action,detail) VALUES(?,?)').run(
      'PO_ATTACHMENT_ADD',
      `${po.po_number} | id=${poId} | file=${req.file.originalname}`
    );
    res.status(201).json(prepare('SELECT * FROM po_attachments WHERE id=?').get(r.lastInsertRowid));
  } catch (err) { next(err); }
});

router.delete('/:id/attachments/:attachmentId', (req, res, next) => {
  try {
    const poId = Number(req.params.id);
    const attachmentId = Number(req.params.attachmentId);
    const row = prepare('SELECT * FROM po_attachments WHERE id=? AND purchase_order_id=?').get(attachmentId, poId);
    if (!row) return res.status(404).json({ error: 'Không tìm thấy file đính kèm' });
    const diskPath = path.join(UPLOADS_DIR, 'po-attachments', row.file_name);
    prepare('DELETE FROM po_attachments WHERE id=?').run(attachmentId);
    if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    const po = prepare('SELECT po_number FROM purchase_orders WHERE id=?').get(poId);
    prepare('INSERT INTO audit_logs(action,detail) VALUES(?,?)').run(
      'PO_ATTACHMENT_DELETE',
      `${po?.po_number || `PO #${poId}`} | id=${poId} | file=${row.original_name}`
    );
    res.status(204).send();
  } catch (err) { next(err); }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = prepare('SELECT po_number FROM purchase_orders WHERE id=?').get(req.params.id);
    prepare('DELETE FROM purchase_orders WHERE id = ?').run(req.params.id);
    if (existing) prepare('INSERT INTO audit_logs(action,detail) VALUES(?,?)').run('PO_DELETE', `${existing.po_number} | id=${req.params.id}`);
    res.status(204).send();
  } catch (err) {
    if (String(err.message || '').includes('FOREIGN KEY')) {
      return res.status(409).json({ error: 'Không thể xóa PO đang có dữ liệu test' });
    }
    next(err);
  }
});

module.exports = router;
