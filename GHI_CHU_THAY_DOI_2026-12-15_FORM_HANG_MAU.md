# Test đốt hàng mẫu: thêm / sửa bằng form

- Nút "＋ Thêm mới" và thao tác sửa (bấm dòng hoặc ✏️) đều mở form; bỏ sửa trực tiếp trên dòng.
- Đổi PO / quy cách / bấc: ảnh, video cũ được chuyển sang thư mục mới.
- Sửa lỗi: sửa tổng giờ / log theo ngày trong form không được lưu; không xóa được ngày giờ bắt đầu;
  đổi kết quả nhanh làm mất mã hàng.
- Sửa lỗi ảnh không tải khi quy cách / bấc có dấu # hoặc % (ảnh đã lỗi được tự khôi phục khi khởi động).
- Ảnh/video hàng mẫu được tách theo Khách hàng / PO / Quy cách_Bấc (ảnh cũ tự chuyển khi khởi động server).
- Ảnh/video test đốt nằm trong uploads/burn_test/, tách theo Khách hàng / PO / Mã hàng / Ngày test (ảnh cũ tự chuyển khi khởi động server).
- Ảnh sản phẩm cũng chuyển vào uploads/burn_test/Khách hàng/PO/Mã hàng/ (tự chuyển khi khởi động server).
