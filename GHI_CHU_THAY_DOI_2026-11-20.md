# Ghi chú thay đổi ngày 20/11/2026 (kiểm tra & bổ sung song ngữ VI / EN / 中文)

## Lỗi song ngữ đã sửa (public/i18n.js)
- Thuộc tính `title`, `placeholder`, `aria-label`, `alt` không có `data-i18n-*` trước đây **không bao giờ được dịch** → nay dịch tự động (kể cả khi JS đổi giá trị sau này).
- `alert()`, `confirm()`, `prompt()` (hơn 150 chỗ) và thông báo lỗi từ server trước đây luôn tiếng Việt → nay được dịch theo ngôn ngữ đang chọn.
- Câu ghép có số/biến (vd. "Đã lưu 2/3 ảnh…", "5 mã · 2 chưa test") nay dịch được nhờ mẫu `{n}` / `{s}` trong catalog, tách đoạn theo `·` `•` `|`, và ghép từ các cụm đã biết.
- Ký hiệu/emoji đầu dòng và dấu câu cuối (`✓ Đã lưu.`, `Đang tải…`) tự được tách ra; tiếng Trung dùng dấu câu `：。？`.
- Ô trống trong bảng (`.empty-state`, "Chưa kết thúc"…) được dịch nhưng dữ liệu người dùng (ghi chú, tên…) không bị đổi.
- Chuẩn hóa khoảng trắng/`&nbsp;` khi tra cứu; đổi ngôn ngữ rồi quay lại tiếng Việt khôi phục đúng 100% nội dung gốc (đã kiểm tra).

## Catalog (public/i18n-catalog.js)
- Từ 285 → ~1.200 mục (EN + 中文): toàn bộ giao diện tĩnh, thông báo JS, hướng dẫn đánh giá, thông báo lỗi API.

## index.html
- Nhãn biểu đồ Chart.js (Đạt/Không đạt, Tỷ lệ PASS, Số lượng, Tổng test) dịch theo ngôn ngữ và vẽ lại khi đổi ngôn ngữ.

## Chưa thuộc phạm vi
- File báo cáo PDF/Excel xuất ra (tiêu đề cột, "BÁO CÁO DANH SÁCH TEST ĐỐT"…) và log console của server vẫn tiếng Việt.
- Trang xem trước mẫu Excel do server dựng (`server.js`) vẫn tiếng Việt.

## Kiểm tra
- jsdom: 0 chuỗi tiếng Việt sót trong HTML tĩnh ở EN/中文 (trừ tên ngôn ngữ "Tiếng Việt" và tên ví dụ HIẾU/QUYẾT cố ý giữ).
- ~50 câu động thực tế (confirm/alert/status/import/lỗi API) dịch đúng ở EN và 中文; JS của index.html parse OK.
- Chưa chạy trên trình duyệt thật: nên bấm thử VI/EN/中文 ở Trang chủ, Test đốt hàng mẫu, Ảnh khách kiểm, Cài đặt.
