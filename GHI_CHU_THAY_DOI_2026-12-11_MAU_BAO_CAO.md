# Thay đổi 2026-12-11 — Quản lý Mẫu báo cáo dạng danh sách

- Trang "Mẫu báo cáo" chuyển sang bảng: STT | Kiểu mẫu | Khách hàng | Mẫu báo cáo | Thao tác (Xem / Sửa / Tải / Xoá), nút "+ Thêm mới".
- Kiểu mẫu: Chung (Khách hàng = Tất cả) hoặc Riêng (bắt buộc chọn khách hàng).
- Bộ lọc kiểu mẫu, khách hàng (lọc theo khách hiện cả mẫu chung), ô tìm tên mẫu.
- Sửa: đổi kiểu mẫu / khách / tên / ghi chú; có thể thay file Excel — GIỮ NGUYÊN tên file (các báo cáo trỏ cứng tới MAU_BURN_TEST_REPORT.xlsx, po-sku.xlsx... vẫn chạy). File thay phải cùng đuôi.
- DB: bảng mới `report_template_meta` (tự tạo khi chạy). File cũ chưa có thông tin mặc định là "Chung".
- API: GET/POST/PUT/DELETE `/api/v1/settings/report-templates[/:name]` (ghi cần đăng nhập).
- Thêm cột **Ghi chú** trong bảng (giữa "Mẫu báo cáo" và "Thao tác"); ô ghi chú trong popup chuyển thành ô nhiều dòng, tối đa 500 ký tự.
