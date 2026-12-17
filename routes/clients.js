const express = require('express');
const { prepare } = require('../database/database');
const router = express.Router();

function legacy(row) {
  if (!row) return row;
  return { ...row, Cus_id: row.id, Cus_Name: row.name };
}

router.get('/', (_req, res, next) => {
  try {
    const rows = prepare('SELECT * FROM customers ORDER BY name').all();
    res.json(rows.map(legacy));
  } catch (err) { next(err); }
});

router.get('/:id', (req, res, next) => {
  try {
    const row = prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Không tìm thấy khách hàng' });
    res.json(legacy(row));
  } catch (err) { next(err); }
});

router.post('/', (req, res, next) => {
  const name = String(req.body.name ?? req.body.cus_name ?? '').trim();
  if (!name) return res.status(400).json({ error: 'Tên khách hàng là bắt buộc' });
  try {
    const existing = prepare('SELECT id FROM customers WHERE name = ?').get(name);
    if (existing) return res.status(409).json({ error: 'Khách hàng đã tồn tại' });

    const r = prepare(`INSERT INTO customers
      (name, code, contact_name, email, phone, address, country, status, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        name,
        String(req.body.code ?? '').trim() || null,
        String(req.body.contact_name ?? '').trim() || null,
        String(req.body.email ?? '').trim() || null,
        String(req.body.phone ?? '').trim() || null,
        String(req.body.address ?? '').trim() || null,
        String(req.body.country ?? '').trim() || null,
        String(req.body.status ?? 'ACTIVE').trim() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        String(req.body.note ?? '').trim() || null
      );
    prepare('INSERT INTO audit_logs(action,detail) VALUES(?,?)').run('CUSTOMER_CREATE', `${name} | id=${r.lastInsertRowid}`);
    const row = prepare('SELECT * FROM customers WHERE id = ?').get(r.lastInsertRowid);
    res.status(201).json(legacy(row));
  } catch (err) { next(err); }
});

router.put('/:id', (req, res, next) => {
  try {
    const existing = prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy khách hàng' });

    const name = String(req.body.name ?? req.body.cus_name ?? existing.name).trim();
    if (!name) return res.status(400).json({ error: 'Tên khách hàng không được để trống' });

    const dup = prepare('SELECT id FROM customers WHERE name = ? AND id != ?').get(name, req.params.id);
    if (dup) return res.status(409).json({ error: 'Khách hàng đã tồn tại' });

    prepare(`UPDATE customers SET
      name=?, code=?, contact_name=?, email=?, phone=?, address=?, country=?, status=?, note=?
      WHERE id=?`).run(
        name,
        String(req.body.code ?? existing.code ?? '').trim() || null,
        String(req.body.contact_name ?? existing.contact_name ?? '').trim() || null,
        String(req.body.email ?? existing.email ?? '').trim() || null,
        String(req.body.phone ?? existing.phone ?? '').trim() || null,
        String(req.body.address ?? existing.address ?? '').trim() || null,
        String(req.body.country ?? existing.country ?? '').trim() || null,
        String(req.body.status ?? existing.status ?? 'ACTIVE').trim() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        String(req.body.note ?? existing.note ?? '').trim() || null,
        req.params.id
      );
    prepare('INSERT INTO audit_logs(action,detail) VALUES(?,?)').run('CUSTOMER_UPDATE', `${name} | id=${req.params.id}`);
    const row = prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    res.json(legacy(row));
  } catch (err) { next(err); }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = prepare('SELECT name FROM customers WHERE id=?').get(req.params.id);
    prepare('DELETE FROM customers WHERE id = ?').run(req.params.id);
    if (existing) prepare('INSERT INTO audit_logs(action,detail) VALUES(?,?)').run('CUSTOMER_DELETE', `${existing.name} | id=${req.params.id}`);
    res.status(204).send();
  } catch (err) {
    if (String(err.message || '').includes('FOREIGN KEY')) {
      return res.status(409).json({ error: 'Không thể xóa khách hàng đang có PO/test' });
    }
    next(err);
  }
});

module.exports = router;
