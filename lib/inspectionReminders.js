// lib/inspectionReminders.js — Nhắc lịch kiểm hàng: lấy các lịch kiểm hàng của hôm nay và những ngày sắp tới.
// Dùng chung cho API /api/v1/inspection-schedules/reminders (chuông thông báo trên giao diện)
// và công cụ tra cứu của Trợ lý AI. Chỉ đọc dữ liệu, ngày tính theo giờ của máy chủ.
const { prepare } = require('../database/database');

const pad = n => String(n).padStart(2, '0');

function localDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayDiff(fromDate, toDate) {
  const a = Date.UTC(...fromDate.split('-').map((v, i) => Number(v) - (i === 1 ? 1 : 0)));
  const b = Date.UTC(...toDate.split('-').map((v, i) => Number(v) - (i === 1 ? 1 : 0)));
  return Math.round((b - a) / 86400000);
}

// daysAhead = 1: lịch của hôm nay (days_left = 0) và ngày mai (days_left = 1).
function getUpcomingInspections(daysAhead = 1) {
  const ahead = Math.min(14, Math.max(0, Number.isFinite(Number(daysAhead)) ? Math.floor(Number(daysAhead)) : 1));
  const today = localDate(0);
  const to = localDate(ahead);
  const rows = prepare(`SELECT id, inspection_date, inspector_name
    FROM customer_inspection_bookings
    WHERE inspection_date >= ? AND inspection_date <= ?
    ORDER BY inspection_date, id`).all(today, to);
  const ordersStmt = prepare(`SELECT po.po_number, c.name AS customer_name
    FROM customer_inspection_booking_orders bo
    JOIN purchase_orders po ON po.id = bo.purchase_order_id
    JOIN customers c ON c.id = po.customer_id
    WHERE bo.booking_id = ?
    ORDER BY po.po_number`);
  const items = rows.map(row => ({
    id: row.id,
    inspection_date: row.inspection_date,
    days_left: dayDiff(today, row.inspection_date),
    inspector_name: row.inspector_name,
    orders: ordersStmt.all(row.id)
  }));
  return { today, days_ahead: ahead, items };
}

module.exports = { getUpcomingInspections, localDate };
