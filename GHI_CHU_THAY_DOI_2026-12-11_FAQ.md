# Ghi chú thay đổi 2026-12-11 — Bổ sung FAQ offline cho Trợ lý

File sửa: `lib/assistantFaq.js`, `test/assistant-faq.test.js`

## Sửa lỗi
- "Bao nhiêu test **không đạt**?" trước đây trả về số PASS (vì "khong dat" chứa "dat"). Đã đặt FAIL trước PASS.
- "**Tạo** lịch kiểm hàng thế nào?" trước đây trả về số liệu lịch thay vì hướng dẫn. Đã tách câu hỏi hướng dẫn và câu hỏi tra lịch.
- "Lịch kiểm hàng **sắp tới**" nay tra 7 ngày (trước chỉ hôm nay/ngày mai); "mai có lịch không" cũng nhận ra.
- "Import sản phẩm từ Excel" trước trả lời phần Xuất Excel; "Báo cáo tuần", "Mẫu báo cáo" trước trả lời phần PDF; "Quay video" trước trả lời phần chụp ảnh.
- Tên menu tiếng Trung thống nhất với giao diện (燃烧测试记录).

## Câu hỏi FAQ mới (VI / EN / 中文)
Chào hỏi/trợ giúp, vì sao đang ở chế độ offline, ảnh khách kiểm, tạo lịch kiểm hàng, chuông nhắc lịch,
chứng chỉ HTTPS iPhone, camera không mở, quay video, Excel page 2, con dấu ảnh/copy ảnh, thư mục lưu ảnh,
Total Burn Time, ý nghĩa trạng thái, test hàng mẫu, Lưu file, tổng hợp tuần, mẫu báo cáo, in tem,
thêm/import sản phẩm, khách hàng/PO, Burn Rate, mật khẩu, đăng nhập/quyền, ngôn ngữ, trang chủ, cài đặt,
bộ lọc/tìm kiếm, sửa test, xóa test. Câu trả lời "không hiểu" nay liệt kê đầy đủ chủ đề.

## Thêm câu hỏi mới
Thêm 1 phần tử `{ id, re, vi, en, zh }` vào `GUIDES_AFTER_DATA` trong `lib/assistantFaq.js`.
`re` so khớp trên câu hỏi đã bỏ dấu, viết thường (vd. "Xóa test" → "xoa test"). Mục cụ thể đặt trước mục chung.
