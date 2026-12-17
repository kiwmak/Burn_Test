# Ghi chú ngày 09/12/2026 — Nhắc lịch kiểm hàng

## Chức năng mới
- Khi còn **1 ngày** (ngày mai) hoặc **đúng ngày kiểm hàng**, hệ thống nhắc ở 3 chỗ:
  1. **Thông báo nổi** ở đầu trang: mỗi lịch chỉ nổi 1 lần cho mỗi mốc (ngày mai / hôm nay), có nút "Xem" mở thẳng Lịch kiểm hàng.
  2. **Chuông 🔔** (có số lượng) phía trên nút Trợ lý AI; bấm để xem khách kiểm + danh sách PO. Chuông tự ẩn khi không có lịch.
  3. **Trợ lý AI**: nút 💬 có chấm đỏ; mở khung chat thì lời nhắc nằm ở đầu. AI cũng trả lời được "mai có kiểm hàng không / tuần này khách nào đến kiểm" (công cụ `upcoming_inspections`, chỉ-đọc, tối đa 14 ngày). Có thêm câu gợi ý "Lịch kiểm hàng sắp tới?".
- Tự cập nhật: lúc mở trang, mỗi 10 phút, khi quay lại tab, và ngay sau khi thêm/sửa/xóa lịch. Hỗ trợ VI / EN / 中文.

## File
- Mới: `lib/inspectionReminders.js`, `public/inspection-reminder.js`, `test/inspection-reminders.test.js`
- Sửa: `routes/inspectionSchedules.js` (API `GET /api/v1/inspection-schedules/reminders?days=1`), `lib/assistantTools.js`, `lib/assistantKnowledge.js`, `routes/assistant.js`, `public/assistant.js`, `public/index.html`, `public/js/modules/10-inspection-schedule.js`, `package.json` (npm test)

## Lưu ý
- Ngày tính theo giờ của máy chủ (máy chạy app).
- Thông báo nổi "đã xem" được nhớ theo trình duyệt (localStorage); đổi máy/trình duyệt sẽ nổi lại 1 lần.
