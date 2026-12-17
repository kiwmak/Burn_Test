const express = require('express');
const { prepare, transaction } = require('../database/database');
const { getUpcomingInspections } = require('../lib/inspectionReminders');

const router = express.Router();

function clean(value) {
  return value == null ? '' : String(value).trim();
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function getSchedule(id) {
  const schedule = prepare(`SELECT b.id, b.inspection_date, b.inspector_id, b.inspector_name, b.note,
    b.created_at, b.updated_at
    FROM customer_inspection_bookings b
    WHERE b.id = ?`).get(id);
  if (!schedule) return null;
  schedule.orders = prepare(`SELECT po.id AS purchase_order_id, po.po_number, c.name AS customer_name
    FROM customer_inspection_booking_orders bo
    JOIN purchase_orders po ON po.id = bo.purchase_order_id
    JOIN customers c ON c.id = po.customer_id
    WHERE bo.booking_id = ?
    ORDER BY po.po_number`).all(schedule.id);
  return schedule;
}

function validateSchedule(body) {
  const inspectionDate = clean(body.inspection_date);
  const inspectorId = Number(body.inspector_id);
  const note = clean(body.note);
  const orderIds = Array.isArray(body.purchase_order_ids)
    ? [...new Set(body.purchase_order_ids.map(Number))]
    : [];

  if (!isValidDate(inspectionDate)) return { error: 'Ngày kiểm hàng không hợp lệ' };
  if (!Number.isInteger(inspectorId) || inspectorId < 1) return { error: 'Vui lòng chọn khách kiểm hàng' };
  if (!prepare('SELECT id FROM customer_inspectors WHERE id = ?').get(inspectorId)) {
    return { error: 'Khách kiểm hàng không tồn tại trong danh sách' };
  }
  if (!orderIds.length || orderIds.some(id => !Number.isInteger(id) || id < 1)) {
    return { error: 'Vui lòng chọn ít nhất một đơn hàng hợp lệ' };
  }
  const placeholders = orderIds.map(() => '?').join(',');
  const foundOrders = prepare(`SELECT id FROM purchase_orders WHERE id IN (${placeholders})`).all(...orderIds);
  if (foundOrders.length !== orderIds.length) return { error: 'Một hoặc nhiều đơn hàng không tồn tại' };

  return { inspectionDate, inspectorId, note, orderIds };
}

router.get('/inspectors', (_req, res, next) => {
  try {
    res.json(prepare('SELECT id, name FROM customer_inspectors ORDER BY name COLLATE NOCASE').all());
  } catch (error) {
    next(error);
  }
});

router.post('/inspectors', (req, res, next) => {
  try {
    const name = clean(req.body.name);
    if (!name || name.length > 120) {
      return res.status(400).json({ error: 'Tên khách kiểm hàng là bắt buộc và không vượt quá 120 ký tự' });
    }
    const result = prepare('INSERT INTO customer_inspectors(name) VALUES (?)').run(name);
    res.status(201).json(prepare('SELECT id, name FROM customer_inspectors WHERE id = ?').get(result.lastInsertRowid));
  } catch (error) {
    if (String(error.message || '').includes('UNIQUE')) {
      return res.status(409).json({ error: 'Tên khách kiểm hàng này đã có trong danh sách' });
    }
    next(error);
  }
});

router.delete('/inspectors/:id', (req, res, next) => {
  try {
    const result = prepare('DELETE FROM customer_inspectors WHERE id = ?').run(req.params.id);
    if (!result.changes) return res.status(404).json({ error: 'Không tìm thấy khách kiểm hàng' });
    res.status(204).send();
  } catch (error) {
    if (String(error.message || '').includes('FOREIGN KEY')) {
      return res.status(409).json({ error: 'Không thể xóa khách kiểm hàng đã có lịch' });
    }
    next(error);
  }
});

// Nhắc lịch kiểm hàng: lịch của hôm nay và ngày mai (days=1, mặc định). Dùng cho chuông thông báo + Trợ lý AI.
router.get('/reminders', (req, res, next) => {
  try {
    res.json(getUpcomingInspections(req.query.days === undefined ? 1 : req.query.days));
  } catch (error) {
    next(error);
  }
});

router.get('/', (_req, res, next) => {
  try {
    const rows = prepare('SELECT id FROM customer_inspection_bookings ORDER BY inspection_date, id').all();
    res.json(rows.map(row => getSchedule(row.id)));
  } catch (error) {
    next(error);
  }
});

router.post('/', (req, res, next) => {
  try {
    const schedule = validateSchedule(req.body);
    if (schedule.error) return res.status(400).json({ error: schedule.error });
    const inspector = prepare('SELECT name FROM customer_inspectors WHERE id = ?').get(schedule.inspectorId);
    const id = transaction(() => {
      const result = prepare(`INSERT INTO customer_inspection_bookings
        (inspection_date, inspector_id, inspector_name, note) VALUES (?, ?, ?, ?)`)
        .run(schedule.inspectionDate, schedule.inspectorId, inspector.name, schedule.note);
      const bookingId = Number(result.lastInsertRowid);
      for (const orderId of schedule.orderIds) {
        prepare(`INSERT INTO customer_inspection_booking_orders(booking_id, purchase_order_id)
          VALUES (?, ?)`).run(bookingId, orderId);
      }
      return bookingId;
    });
    res.status(201).json(getSchedule(id));
  } catch (error) {
    next(error);
  }
});

router.put('/:id', (req, res, next) => {
  try {
    const current = getSchedule(req.params.id);
    if (!current) return res.status(404).json({ error: 'Không tìm thấy lịch kiểm hàng' });
    const schedule = validateSchedule(req.body);
    if (schedule.error) return res.status(400).json({ error: schedule.error });
    const inspector = prepare('SELECT name FROM customer_inspectors WHERE id = ?').get(schedule.inspectorId);
    transaction(() => {
      prepare(`UPDATE customer_inspection_bookings
        SET inspection_date = ?, inspector_id = ?, inspector_name = ?, note = ?, updated_at = datetime('now')
        WHERE id = ?`).run(schedule.inspectionDate, schedule.inspectorId, inspector.name, schedule.note, current.id);
      prepare('DELETE FROM customer_inspection_booking_orders WHERE booking_id = ?').run(current.id);
      for (const orderId of schedule.orderIds) {
        prepare(`INSERT INTO customer_inspection_booking_orders(booking_id, purchase_order_id)
          VALUES (?, ?)`).run(current.id, orderId);
      }
    });
    res.json(getSchedule(current.id));
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const result = prepare('DELETE FROM customer_inspection_bookings WHERE id = ?').run(req.params.id);
    if (!result.changes) return res.status(404).json({ error: 'Không tìm thấy lịch kiểm hàng' });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

module.exports = router;
