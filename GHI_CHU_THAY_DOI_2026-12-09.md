# Ghi chú thay đổi ngày 09/12/2026 — kiểm tra & sửa lỗi

## Đã sửa
- `server.js` (error handler): các route báo cáo set sẵn `Content-Type: pdf/xlsx` + `Content-Disposition: attachment` trước khi sinh file. Khi lỗi xảy ra sớm (thiếu font, thiếu mẫu xlsx), trình duyệt tải về một "file PDF/XLSX" thực chất chứa JSON lỗi. Nay lỗi luôn trả JSON đúng chuẩn (bỏ header attachment). Đọc thêm `err.status` để mã lỗi của thư viện (vd. 413, 400) không bị biến thành 500.
- `lib/pdfReport.js` (báo cáo PDF từng test): kiểm tra font TRƯỚC khi pipe vào response. Trước đây thiếu font -> server ngắt kết nối giữa chừng. Font chữ Hán (`NotoSansSC-*`) giờ là tùy chọn: thiếu thì dùng tạm DejaVu thay vì làm hỏng cả báo cáo.
- `routes/burnTests.js`: `test_date` trước đây nhận bất kỳ chuỗi nào ("bad", "2026-02-30") rồi dùng làm tên thư mục ảnh và lọc báo cáo. Nay bắt buộc ngày thật `YYYY-MM-DD` (chấp nhận dạng ISO `...T10:00:00` và tự cắt về ngày).
- `middleware/auth.js`: token (hạn 30 ngày) nay được đối chiếu với DB ở mỗi request. Tài khoản đã bị xóa -> token vô hiệu ngay; quyền admin/user lấy theo DB hiện tại (hạ quyền có hiệu lực ngay, không đợi token hết hạn).
- `lib/auth.js`: `jwt.verify` chỉ chấp nhận thuật toán HS256.

## Đã kiểm tra, không có lỗi
- Cú pháp toàn bộ file JS. 5/6 unit test đạt (test còn lại cần `assets/MAU_BURN_TEST_REPORT_2.xlsx`, file này không có trong zip).
- Chạy server thật: đăng nhập, khách hàng -> PO -> test đốt -> log, sửa log, đánh giá QC, summary, báo cáo tuần PDF/XLSX, báo cáo PDF từng test, export.xlsx, products, sample-tests, inspection-schedules, saved-files, settings, người dùng.
- Các API ghi / backup / assistant / upload mẫu báo cáo đều trả 401 khi chưa đăng nhập. Không đọc được `.env`, file DB hay đường dẫn `../` qua web.

## Cần bạn tự xử lý
- Zip này KHÔNG có thư mục `assets/` (font, `time.ttf`, `MAU_BURN_TEST_REPORT*.xlsx`). Giữ nguyên `assets/` trên máy chạy thật.
- Các API đọc (GET) hiện không cần đăng nhập (ai trong mạng LAN cũng xem được dữ liệu và ảnh `/uploads`). Nếu cần giới hạn, báo mình để thêm `requireAuth` cho GET.
- Dọn khi không cần: `lib/data/burn_test.db*` (DB cũ nằm nhầm chỗ), `tmp_parse_check.js` (187 KB), `tmp_products_check.json`, `.tmp_exec.js`, `tmp_zip_check/`.
- Đổi mật khẩu admin nếu vẫn là mặc định `admin123`.
