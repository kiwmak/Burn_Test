# Ghi chú thay đổi ngày 27/11/2026 — thêm Trợ lý AI (Chat hỏi đáp)

## Tính năng
- Nút 💬 nổi ở góc phải dưới mọi màn hình; bấm để mở khung chat hỏi đáp cách dùng hệ thống và giải thích tiêu chí QC.
- Trả lời theo thời gian thực (stream), theo ngôn ngữ đang chọn (VI / EN / 中文) và theo màn hình người dùng đang mở.
- Gợi ý câu hỏi nhanh, lưu hội thoại trong phiên trình duyệt (sessionStorage), có nút xóa hội thoại.
- Trợ lý trả lời hướng dẫn dựa trên tài liệu trong `lib/assistantKnowledge.js`, và (với Gemini) có thể TRA CỨU SỐ LIỆU BURN TEST thật theo kiểu chỉ-đọc, ví dụ "còn bao nhiêu test Pending?" (xem mục bên dưới). Trợ lý không thể thêm/sửa/xóa dữ liệu.

## File mới / sửa
- MỚI `routes/assistant.js` (Gemini hoặc Claude) — `GET /api/v1/assistant/status`, `POST /api/v1/assistant/chat` (SSE). Bắt buộc đăng nhập, giới hạn 12 câu/phút/người, tối đa 20 tin nhắn × 2000 ký tự mỗi lượt.
- MỚI `lib/assistantTools.js` — 2 công cụ tra cứu chỉ-đọc `count_tests`, `list_tests` (xem mục tra cứu số liệu).
- MỚI `lib/assistantKnowledge.js` — system prompt + tài liệu hướng dẫn hệ thống (viết từ README và giao diện). Sửa file này để trợ lý khớp quy trình thực tế của nhà máy.
- MỚI `public/assistant.js` — khung chat (CSS + JS tự chứa, tự ẩn khi đang chụp ảnh khách kiểm toàn màn hình và khi in).
- SỬA `server.js` — nạp router `/api/v1/assistant`.
- SỬA `public/index.html` — thêm 1 dòng `<script src="/assistant.js">`.
- SỬA `.env.example` — thêm các biến cấu hình trợ lý.
- Không thêm dependency mới (dùng `fetch` có sẵn của Node 22).

## Cách bật (Gemini API gói Free)
1. Đăng nhập Google, vào aistudio.google.com/apikey và tạo API key (không cần thẻ thanh toán).
2. Trong file `.env` thêm: `GEMINI_API_KEY=...`
3. Khởi động lại server (`stop_app.bat` rồi `start_server.bat`). Máy chạy server cần có Internet.
- Không cần chọn model: để trống `GEMINI_MODEL`, server tự hỏi Google xem key dùng được model nào và chọn model Flash ổn định, mới nhất (xem log dòng `Tự chọn model`). Nếu model đó bị Google ngừng, server tự chọn lại. Chỉ đặt `GEMINI_MODEL` khi muốn ép một model cụ thể; nếu tên sai, thông báo lỗi sẽ liệt kê các model dùng được.
- Tự dự phòng: nếu model đang dùng quá tải (503), hết hạn mức (429) hoặc đã bị ngừng (404), server thử tiếp tối đa 2 model dự phòng trong cùng câu hỏi và nhớ model đang nghẽn để bỏ qua 1–2 phút (các model mới nhất thường hay bị nghẽn nhất). Log ghi `lỗi 503, chuyển sang ...`. Hạn mức free tính riêng từng model nên cách này cũng giúp khi hết hạn mức một model. Chỉ khi cả 3 model đều lỗi, người dùng mới thấy thông báo lỗi.
- Xem số câu/phút và số câu/ngày được phép của tài khoản tại trang Rate Limits trong AI Studio.
- Gói Free có hạn mức thấp: khi vượt sẽ báo "Đã hết hạn mức miễn phí", chờ rồi hỏi lại. Có thể giảm `ASSISTANT_RATE_PER_MIN` nếu nhiều người dùng cùng lúc.
- Dùng Claude API thay thế: đặt `ANTHROPIC_API_KEY` (và `ASSISTANT_PROVIDER=anthropic` nếu có cả hai key).
- Chưa cấu hình key: nút chat vẫn hiện nhưng báo "Trợ lý AI chưa được bật"; các chức năng khác không bị ảnh hưởng.

## Tra cứu số liệu thật (chỉ-đọc)
- Chỉ hoạt động khi dùng Gemini. Chạy Claude API thì trợ lý vẫn chỉ trả lời hướng dẫn.
- Hai công cụ cố định, mỗi công cụ là một câu SELECT tham số hóa trong `lib/assistantTools.js`: `count_tests` (đếm PASS/FAIL/PENDING/BURNING) và `list_tests` (liệt kê tối đa 20 test, mới nhất trước). Bộ lọc: ngày test (từ/đến), khách hàng, PO, mã sản phẩm, kết quả. Model không tự viết SQL, không có công cụ nào ghi/sửa/xóa.
- Ví dụ hỏi: "Còn bao nhiêu test Pending?", "Hôm nay có test nào FAIL?", "PO-A1 đã test những mã nào?", "Liệt kê test đang đốt của khách ACME".
- Phạm vi: chỉ bảng Burn Test (nhật ký test đốt). Ảnh, hàng mẫu, giờ chấm công... chưa tra cứu được.
- Dữ liệu gửi tới Google khi trợ lý tra cứu: ngày test, tên khách hàng, số PO, mã sản phẩm, kết quả, giờ bắt đầu/kết thúc, tổng giờ đốt, tên người test (không gồm ghi chú, ảnh, tài khoản). Nếu không muốn gửi, đặt `ASSISTANT_DATA_TOOLS=0` trong `.env` (trợ lý quay về chỉ trả lời hướng dẫn).
- Hạn mức: mỗi lần tra cứu tốn thêm 1 request tới Gemini (câu hỏi số liệu thường 2 request). Tối đa `ASSISTANT_MAX_TOOL_ROUNDS` vòng tra cứu mỗi câu hỏi (mặc định 3).
- "Hôm nay" tính theo ngày test (`test_date`) và theo giờ của máy chủ. Câu hỏi "còn bao nhiêu test Pending" không nêu ngày sẽ đếm trên toàn bộ dữ liệu.
- Log server ghi mỗi lần tra cứu: `[assistant] tra cứu count_tests {...}` (chỉ tên công cụ và bộ lọc).

## Lưu ý vận hành
- Chỉ người đã đăng nhập mới dùng được để tránh bị lạm dụng hạn mức.
- Nội dung câu hỏi được gửi tới nhà cung cấp AI đang dùng (Google hoặc Anthropic). Nên đọc điều khoản dữ liệu của gói Free trước khi dùng cho nhân viên; ngoài tên người dùng, vai trò và tên màn hình đang mở, dữ liệu Burn Test chỉ được gửi khi trợ lý tra cứu để trả lời câu hỏi số liệu (chi tiết ở mục tra cứu).
- Nếu cần cho cả khách chưa đăng nhập: bỏ `requireAuth` ở `routes/assistant.js` (khi đó nên dùng giới hạn theo IP).

## Đã kiểm tra
- Tra cứu số liệu: chạy với DB tạm có dữ liệu mẫu và server Gemini giả lập kiểm tra chặt `thoughtSignature` như Gemini 3: đếm/liệt kê đúng, nhiều vòng nối tiếp, hai lệnh song song, giới hạn vòng, tham số sai, chống SQL injection, công cụ lạ bị từ chối, tắt được bằng `ASSISTANT_DATA_TOOLS=0`.
- Chạy server thật với DB tạm + server giả lập Gemini và Claude API: 401 khi chưa đăng nhập, 400 khi dữ liệu sai, stream đúng, gộp tin nhắn liên tiếp, 429 khi vượt giới hạn, file `assistant.js` được phục vụ.
- jsdom: khách chưa đăng nhập, chưa bật API, stream OK, lỗi API, lỗi giữa chừng; nội dung AI hiển thị dạng text (không chèn HTML).
- CHƯA kiểm tra: gọi Gemini/Claude API thật (cần key của bạn) và giao diện trên trình duyệt thật — nên mở thử trên máy tính và iPhone, ở cả 3 ngôn ngữ.
