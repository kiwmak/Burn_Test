const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-remind-'));
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.UPLOADS_DIR = path.join(tmp, 'uploads');
process.env.ADMIN_PASSWORD = 'Test1234';

const { prepare } = require('../database/database');
const { getUpcomingInspections, localDate } = require('../lib/inspectionReminders');
const { runTool } = require('../lib/assistantTools');

test('nhắc lịch kiểm hàng: chỉ lấy hôm nay và ngày mai, bỏ hôm qua / 2 ngày sau', () => {
  const cus = prepare("INSERT INTO customers(name) VALUES ('KH Nhac')").run().lastInsertRowid;
  const po = prepare("INSERT INTO purchase_orders(customer_id, po_number) VALUES (?, 'PO-N1')").run(cus).lastInsertRowid;
  const ins = prepare("INSERT INTO customer_inspectors(name) VALUES ('SGS')").run().lastInsertRowid;
  for (const offset of [-1, 0, 1, 2]) {
    const id = prepare('INSERT INTO customer_inspection_bookings(inspection_date, inspector_id, inspector_name) VALUES (?, ?, ?)')
      .run(localDate(offset), ins, 'SGS').lastInsertRowid;
    prepare('INSERT INTO customer_inspection_booking_orders(booking_id, purchase_order_id) VALUES (?, ?)').run(id, po);
  }
  const r = getUpcomingInspections(1);
  assert.deepEqual(r.items.map(i => i.days_left), [0, 1]);
  assert.equal(r.items[1].inspection_date, localDate(1));
  assert.equal(r.items[1].orders[0].po_number, 'PO-N1');
  assert.equal(getUpcomingInspections(0).items.length, 1);
  assert.equal(getUpcomingInspections(2).items.length, 3);
  assert.equal(getUpcomingInspections(999).days_ahead, 14);
});

test('công cụ AI upcoming_inspections trả đúng dữ liệu', () => {
  const r = runTool('upcoming_inspections', {});
  assert.equal(r.total, 2);
  assert.equal(r.inspections[0].orders[0].customer, 'KH Nhac');
  assert.equal(runTool('upcoming_inspections', { days_ahead: 0 }).total, 1);
});

test('lịch kiểm hàng lưu và cập nhật ghi chú', async () => {
  const customerId = prepare("INSERT INTO customers(name) VALUES ('KH Note Schedule')").run().lastInsertRowid;
  const orderId = prepare("INSERT INTO purchase_orders(customer_id, po_number) VALUES (?, 'PO-NOTE')")
    .run(customerId).lastInsertRowid;
  const inspectorId = prepare("INSERT INTO customer_inspectors(name) VALUES ('Note QA')").run().lastInsertRowid;
  const app = express();
  app.use(express.json());
  app.use('/inspection-schedules', require('../routes/inspectionSchedules'));
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));

  try {
    const url = `http://127.0.0.1:${server.address().port}/inspection-schedules`;
    const createResponse = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inspection_date: '2099-12-30',
        inspector_id: Number(inspectorId),
        purchase_order_ids: [Number(orderId)],
        note: '  Chuẩn bị mẫu trước  '
      })
    });
    assert.equal(createResponse.status, 201);
    const created = await createResponse.json();
    assert.equal(created.note, 'Chuẩn bị mẫu trước');

    const updateResponse = await fetch(`${url}/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inspection_date: '2099-12-30',
        inspector_id: Number(inspectorId),
        purchase_order_ids: [Number(orderId)],
        note: 'Đã xác nhận giờ đến'
      })
    });
    assert.equal(updateResponse.status, 200);
    assert.equal((await updateResponse.json()).note, 'Đã xác nhận giờ đến');
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
