# Ghi chú thay đổi ngày 07/12/2026 — kiểm tra & sửa lỗi (V7_12_2026)

## Đã sửa
- `server.js`: `POST /api/v1/backup` trước đây KHÔNG cần đăng nhập (ai trong mạng LAN cũng tạo backup được) -> nay bắt buộc đăng nhập (giao diện đã tự gắn token nên nút "Backup ngay" vẫn chạy).
- `server.js`: error handler không còn cố trả JSON khi đã gửi header (đang stream PDF) -> tránh lỗi `ERR_HTTP_HEADERS_SENT` và file PDF hỏng mà vẫn báo 200.
- `routes/burnTests.js`: tiêu chí QC "Melt pool" / "Burn rate" không có cột dữ liệu tương ứng nên luôn PENDING và chặn test không bao giờ PASS -> nay hiển thị UNSUPPORTED và không ảnh hưởng kết quả. Sửa luôn key gõ nhầm `burn_rate_g h` (có dấu cách) thành `burn_rate_g_h`.
- `lib/labelReport.js`, `lib/sampleLabelReport.js`, `lib/burnTestLabelReport.js`: kiểm tra font `assets/time.ttf` TRƯỚC khi stream; thiếu font thì báo lỗi JSON rõ ràng thay vì trả PDF hỏng.
- `package.json`: thêm `npm test` (lệnh `node --test test/` không chạy được trên Node 22).

## Đã kiểm tra, không có lỗi
- Cú pháp toàn bộ file JS (server, routes, lib, public/js).
- 5/5 unit test (AQL, import sản phẩm). Đăng nhập, tạo khách hàng/PO/test đốt, đánh giá QC, báo cáo tuần PDF/XLSX, backup.

## Cần bạn tự xử lý
- File `.env` trong zip chứa GEMINI_API_KEY thật -> nên tạo key mới trên aistudio.google.com/apikey và đừng gửi `.env` kèm zip.
- Zip này KHÔNG có thư mục `assets/` (font DejaVu/Noto, `time.ttf`, `MAU_BURN_TEST_REPORT.xlsx`). Giữ nguyên `assets/` của máy chạy thật, nếu không PDF/XLSX báo cáo sẽ lỗi.
- `lib/data/burn_test.db*` là DB cũ nằm nhầm chỗ, có thể xoá sau khi xác nhận không cần.

## Giao diện (kiểm tra bằng trình duyệt headless, máy tính + điện thoại 390px)
- Đã duyệt 12 màn hình: không có lỗi JavaScript, không có phần tử tràn màn hình; form thêm test hiển thị đúng.
- `public/i18n-catalog.js`: bổ sung bản dịch EN/中文 cho các chuỗi còn sót (Khách hàng/PO, Test hàng mẫu, Tổng hợp tuần: "Chưa đặt hạn", "Tiến độ", "Nhân bản", "Top mã hàng có nhiều FAIL"...).
- `public/js/modules/03-reports-and-dashboard.js`: bọc từ "test"/"chưa test" trong bảng PO bằng thẻ <span> để dịch được.
- `public/assistant.js`: trên điện thoại nút chat 💬 nhỏ hơn và thêm khoảng đệm cuối trang để không che nút bấm.
- `public/index.html`: Google Fonts tải không chặn (media=print + onload) -> máy không có Internet vẫn mở trang nhanh, chữ tự dùng font dự phòng.
- Lưu ý: trang đăng nhập đang hiển thị gợi ý "admin / admin123" cho mọi người; nên bỏ dòng này sau khi đã đổi mật khẩu admin.
