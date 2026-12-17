// lib/assistantFaq.js — FAQ offline cho Trợ lý Burn Test (dùng khi không có mạng / không có API key / API lỗi).
// Thêm câu hỏi mới: thêm 1 phần tử vào GUIDES (re = regex trên câu hỏi đã bỏ dấu, viết thường).
// Thứ tự trong GUIDES quan trọng: mục cụ thể đặt trước mục chung.
const { runTool } = require('./assistantTools');

// ---------- Câu trả lời động (đọc số liệu local) ----------
const TEXT = {
  vi: {
    noInspection: 'Hiện không có lịch kiểm hàng hôm nay hoặc ngày mai.',
    inspection: (items, today, daysAhead) => `Lịch kiểm hàng từ ${today} đến ${daysAhead} ngày tới:\n${items}`,
    noTests: 'Hiện chưa có Burn Test nào trong dữ liệu.',
    count: (total, c) => `Tổng cộng ${total} Burn Test: PASS ${c.PASS}, FAIL ${c.FAIL}, PENDING ${c.PENDING}, BURNING ${c.BURNING}.`,
    countResult: (result, count) => `Hiện có ${count} Burn Test trạng thái ${result}.`,
    listTests: (tests, total, truncated) => `Các Burn Test${total ? ` (${total} kết quả)` : ''}:\n${tests}${truncated ? '\nDanh sách đã giới hạn; hãy lọc thêm để xem cụ thể hơn.' : ''}`,
    noMatchingTests: 'Không tìm thấy Burn Test phù hợp.',
    dataError: error => `Không đọc được dữ liệu hệ thống: ${error}`,
    unknown: 'Mình đang ở chế độ FAQ offline (không có kết nối AI) nên chỉ trả lời được các câu hỏi phổ biến. Bạn có thể hỏi về: thêm/sửa/xóa/import test, Total Burn Time, xuất PDF/Excel, in tem, chụp ảnh/quay video, camera iPhone, tổng hợp tuần, mẫu báo cáo, khách hàng/PO, sản phẩm, hàng mẫu, ảnh khách kiểm, lịch kiểm hàng, tiêu chí muội, đánh giá bấc/ngọn lửa, Burn Rate, backup, đăng nhập/mật khẩu, ngôn ngữ, hoặc số lượng test PASS/FAIL/PENDING/BURNING.'
  },
  en: {
    noInspection: 'There are no inspections scheduled for today or tomorrow.',
    inspection: (items, today, daysAhead) => `Inspection schedule from ${today} through the next ${daysAhead} days:\n${items}`,
    noTests: 'There are no Burn Tests in the data yet.',
    count: (total, c) => `Total: ${total} Burn Tests — PASS ${c.PASS}, FAIL ${c.FAIL}, PENDING ${c.PENDING}, BURNING ${c.BURNING}.`,
    countResult: (result, count) => `There are ${count} Burn Tests with status ${result}.`,
    listTests: (tests, total, truncated) => `Burn Tests${total ? ` (${total} results)` : ''}:\n${tests}${truncated ? '\nThe list is limited; add filters to narrow it down.' : ''}`,
    noMatchingTests: 'No matching Burn Tests were found.',
    dataError: error => `Could not read system data: ${error}`,
    unknown: 'I am in offline FAQ mode (no AI connection), so I can only answer common questions. Try asking about: adding/editing/deleting/importing tests, Total Burn Time, PDF/Excel export, labels, photos/videos, iPhone camera, weekly summary, report templates, customers/POs, products, sample tests, customer inspection photos, inspection schedule, soot criteria, wick/flame evaluation, Burn Rate, backup, login/password, language, or PASS/FAIL/PENDING/BURNING counts.'
  },
  zh: {
    noInspection: '今天或明天没有验货安排。',
    inspection: (items, today, daysAhead) => `从 ${today} 起未来 ${daysAhead} 天的验货安排：\n${items}`,
    noTests: '目前没有 Burn Test 数据。',
    count: (total, c) => `共 ${total} 条 Burn Test：PASS ${c.PASS}，FAIL ${c.FAIL}，PENDING ${c.PENDING}，BURNING ${c.BURNING}。`,
    countResult: (result, count) => `状态为 ${result} 的 Burn Test 共 ${count} 条。`,
    listTests: (tests, total, truncated) => `Burn Test${total ? `（${total} 条）` : ''}：\n${tests}${truncated ? '\n列表已限制数量；请添加筛选条件。' : ''}`,
    noMatchingTests: '没有找到符合条件的 Burn Test。',
    dataError: error => `无法读取系统数据：${error}`,
    unknown: '当前为离线 FAQ 模式（未连接 AI），仅能回答常见问题。可询问：新增/修改/删除/导入测试、总燃烧时间、导出 PDF/Excel、打印标签、拍照/录像、iPhone 摄像头、每周汇总、报告模板、客户/PO、产品、样品测试、客户检验照片、验货日程、烟炱标准、灯芯/火焰评估、Burn Rate、备份、登录/密码、语言，或 PASS/FAIL/PENDING/BURNING 数量。'
  }
};

// ---------- Câu trả lời hướng dẫn (tĩnh) ----------
const GUIDES = [
  {
    id: 'help',
    re: /^(xin chao|chao|hello|hi|hey|help|tro giup|giup (minh|toi|em)|ban (lam|giup) duoc gi|what can you do|你好|帮助)\b|^(你好|帮助)/,
    vi: 'Xin chào! Hiện mình trả lời bằng FAQ offline. Bạn có thể hỏi cách thêm/import test, xuất PDF/Excel, chụp ảnh, lịch kiểm hàng, tiêu chí muội, hoặc "còn bao nhiêu test Pending?".',
    en: 'Hello! I am answering from the offline FAQ. Ask how to add/import tests, export PDF/Excel, take photos, inspection schedule, soot criteria, or "how many tests are Pending?".',
    zh: '您好！当前使用离线 FAQ 回答。可询问新增/导入测试、导出 PDF/Excel、拍照、验货日程、烟炱标准，或“还有多少测试 Pending？”。'
  },
  {
    id: 'offline',
    re: /offline|mat mang|khong co mang|mat ket noi|khong ket noi|rot mang|che do faq|faq|gemini|api key|tra loi (ngan|it|sai)|\bai (khong|bi loi|loi)\b|离线|断网|没有网络/,
    vi: 'Trợ lý đang ở chế độ FAQ offline vì máy chủ không kết nối được dịch vụ AI (mất Internet, chưa cấu hình GEMINI_API_KEY trong .env, hoặc hết hạn mức miễn phí). Các chức năng khác của hệ thống vẫn dùng bình thường trong mạng nội bộ. Khi có mạng trở lại, trợ lý tự chuyển về chế độ AI; nếu vẫn không được, báo quản trị viên kiểm tra .env và khởi động lại ứng dụng.',
    en: 'The assistant is in offline FAQ mode because the server cannot reach the AI service (no Internet, GEMINI_API_KEY not set in .env, or the free quota is used up). The rest of the system keeps working on the local network. The assistant switches back to AI mode automatically when the connection returns; if not, ask an administrator to check .env and restart the app.',
    zh: '助手处于离线 FAQ 模式，因为服务器无法连接 AI 服务（无网络、.env 未配置 GEMINI_API_KEY，或免费额度已用完）。系统其他功能在局域网内仍可正常使用。网络恢复后助手会自动切回 AI 模式；如仍不行，请管理员检查 .env 并重启应用。'
  },
  {
    id: 'customerCheck',
    re: /anh khach kiem|chup anh khach|anh chieu sang|moc gio|customer (check|inspection) photo|客户检验照片|客验照片/,
    vi: 'Vào Nghiệp vụ > Ảnh khách kiểm, chọn đơn hàng và mã khách hàng, bấm "Mở camera để chụp". Ảnh lưu đúng hồ sơ và mốc tổng giờ đốt (mặc định có mốc Start). Thêm mã mới hoặc mốc giờ trong "Quản lý mã hàng và mốc giờ".',
    en: 'Open Operations > Customer Inspection Photos, choose the order and customer code, then "Open camera to capture". Photos are saved to the right record and total-burn-hour milestone (Start by default). Add codes or milestones under "Manage codes and milestones".',
    zh: '打开“业务”>“客户检验照片”，选择订单和客户编码，点击“打开相机拍照”。照片按记录和总燃烧时长节点保存（默认只有 Start）。在“管理编码和时间节点”中添加新编码或节点。'
  },
  {
    id: 'scheduleHowTo',
    re: /(tao|them|dat|lap|sua|xoa|cach|lam sao|lam the nao|huong dan|how (do|to|can)|create|add|edit|如何|怎么|新增).*(lich kiem|kiem hang|inspection|验货)/,
    vi: 'Mở Nghiệp vụ > Lịch kiểm hàng, chọn ngày kiểm, khách kiểm hàng và các PO sẽ kiểm rồi lưu. Một khách kiểm có thể kiểm nhiều PO trong cùng một lịch.',
    en: 'Open Operations > Inspection Schedule, choose the inspection date, inspector and the POs to inspect, then save. One inspector can cover several POs in one schedule.',
    zh: '打开“业务”>“验货日程”，选择验货日期、验货客户和要验的 PO 后保存。同一验货客户可在一个日程中验多个 PO。'
  },
  {
    id: 'reminder',
    re: /nhac lich|chuong|thong bao noi|reminder|bell|notification|提醒|铃铛/,
    vi: 'Khi còn 1 ngày hoặc đúng ngày kiểm hàng, hệ thống hiện thông báo nổi ở trên cùng và nút chuông 🔔 (kèm số lượng) phía trên nút trợ lý. Bấm chuông để xem chi tiết, bấm "Mở Lịch kiểm hàng" để vào màn hình lịch.',
    en: 'One day before and on the inspection day, a banner appears at the top and a 🔔 bell (with a count) appears above the assistant button. Click the bell for details, then "Open Inspection Schedule".',
    zh: '验货前一天及当天，页面顶部会显示提醒，助手按钮上方出现 🔔 铃铛（带数量）。点击铃铛查看详情，再点“打开验货日程”。'
  }
];

const GUIDES_AFTER_DATA = [
  {
    id: 'iphone',
    re: /iphone|ipad|chung chi|certificate|\bcer\b|https|3443|证书/,
    vi: 'Camera trực tiếp cần HTTPS. Trên iPhone:\n1. Mở https://testdot-pc:3443/\n2. Tải và cài chứng chỉ testdot-pc-root-ca.cer\n3. Vào Settings > General > About > Certificate Trust Settings, bật tin cậy cho chứng chỉ đó\n4. Mở lại trang và cho phép quyền camera.',
    en: 'Live camera needs HTTPS. On iPhone:\n1. Open https://testdot-pc:3443/\n2. Download and install testdot-pc-root-ca.cer\n3. Go to Settings > General > About > Certificate Trust Settings and enable trust for it\n4. Reload the page and allow camera access.',
    zh: '实时摄像头需要 HTTPS。iPhone 上：\n1. 打开 https://testdot-pc:3443/\n2. 下载并安装证书 testdot-pc-root-ca.cer\n3. 进入 设置 > 通用 > 关于本机 > 证书信任设置，启用该证书\n4. 重新打开页面并允许摄像头权限。'
  },
  {
    id: 'cameraTrouble',
    re: /camera.*(khong|ko|loi|den|khong hien)|(khong|ko) (mo|bat|hien|dung) (duoc )?camera|camera (not|does not|doesn't|won't)|camera error|摄像头.*(打不开|无法|黑)/,
    vi: 'Nếu camera không mở:\n1. Kiểm tra đang truy cập bằng https:// (http không dùng được camera trực tiếp)\n2. Cho phép quyền camera trên trình duyệt\n3. Chọn đúng camera trong danh sách thiết bị\n4. Vẫn không được thì bấm "Mở camera thiết bị" để chụp bằng ứng dụng camera của máy.',
    en: 'If the camera will not open:\n1. Make sure you are on https:// (live camera does not work on http)\n2. Allow camera permission in the browser\n3. Pick the right camera in the device list\n4. Otherwise use "Open device camera" to capture with the phone camera app.',
    zh: '如果摄像头打不开：\n1. 确认使用 https:// 访问（http 无法使用实时摄像头）\n2. 在浏览器中允许摄像头权限\n3. 在设备列表中选择正确的摄像头\n4. 仍不行时点击“打开设备相机”用手机相机拍照。'
  },
  {
    id: 'video',
    re: /video|\bquay\b|clip|视频|录像/,
    vi: 'Trong chi tiết Burn Test chọn "Quay video" (xoay ngang máy trước khi quay); trên máy tính có thể "Tải video từ máy tính". Nhận MP4, WEBM, MOV, tối đa 30 giây và 150 MB.',
    en: 'In the Burn Test detail choose "Record video" (rotate the phone to landscape first); on a computer use "Upload video from computer". MP4, WEBM and MOV are accepted, up to 30 seconds and 150 MB.',
    zh: '在 Burn Test 详情中选择“录制视频”（先将手机横置）；电脑上可“从电脑上传视频”。支持 MP4、WEBM、MOV，最长 30 秒、最大 150 MB。'
  },
  {
    id: 'excelPage2',
    re: /page ?2|trang ?2|log 53|khong (kem|co) anh bang chung|第2页|第二页/,
    vi: 'Trong chi tiết Burn Test, bấm "Excel page 2" để xuất báo cáo không kèm ảnh bằng chứng theo mẫu MAU_BURN_TEST_REPORT_2.xlsx (các mốc log 53–104).',
    en: 'In the Burn Test detail, choose "Excel page 2" to export the report without evidence photos using MAU_BURN_TEST_REPORT_2.xlsx (log points 53–104).',
    zh: '在 Burn Test 详情中点击“Excel page 2”，按 MAU_BURN_TEST_REPORT_2.xlsx 模板导出不含证据照片的报告（记录点 53–104）。'
  },
  {
    id: 'stamp',
    re: /con dau|dong dau|stamp|watermark|copy anh|sao chep anh|chuot phai|印章|水印|复制图片/,
    vi: 'Khi xem ảnh/video, "con dấu" (mã hàng, PO, màu/bấc, kích thước, khối lượng) chỉ phủ lên khung hiển thị, file gốc không bị chèn dấu. Chuột phải vào ảnh để copy ảnh gốc hoặc ảnh kèm con dấu.',
    en: 'When viewing photos/videos, the stamp (product code, PO, color/wick, size, weight) is only overlaid on screen; the original file is untouched. Right-click a photo to copy the original or the stamped image.',
    zh: '查看照片/视频时，“印章”（货号、PO、颜色/灯芯、尺寸、重量）仅叠加在显示框上，原文件不受影响。右键点击照片可复制原图或带印章的图片。'
  },
  {
    id: 'photoFolder',
    re: /thu muc|luu (anh|video) o dau|anh (duoc )?luu (o )?dau|uploads|folder|文件夹|保存在哪/,
    vi: 'Ảnh/video lưu theo thư mục uploads/{PO}/{mã hàng}/{ngày test}/. Khi đổi PO, mã hàng hoặc ngày test, ảnh/video tự chuyển sang thư mục mới.',
    en: 'Photos/videos are stored under uploads/{PO}/{product code}/{test date}/. Changing the PO, product code or test date moves them automatically.',
    zh: '照片/视频保存在 uploads/{PO}/{货号}/{测试日期}/。修改 PO、货号或测试日期时会自动移动到新文件夹。'
  },
  {
    id: 'totalBurnTime',
    re: /total burn|tong (gio|thoi gian) dot|log thoi gian|so gio dot|gio dot tung ngay|总燃烧/,
    vi: 'Trong form test, nhấp vào ô Total Burn Time để mở bảng "Log thời gian đốt từng ngày": nhập ngày và số giờ đốt, bấm "＋ Thêm ngày". Ô tổng tự cộng các dòng; bấm "Xác nhận" để điền vào form.',
    en: 'In the test form, click the Total Burn Time box to open the daily burn-time log: enter the date and hours, choose "+ Add day". The total sums the rows automatically; choose "Confirm" to fill the form.',
    zh: '在测试表单中点击“Total Burn Time”框，打开“每日燃烧时间记录”：输入日期和燃烧小时数，点击“＋添加日期”。合计自动相加，点击“确认”填入表单。'
  },
  {
    id: 'statuses',
    re: /trang thai|la gi.*(pending|burning)|(pending|burning).*la gi|what (does|is) (pending|burning)|status(es)? mean|状态/,
    vi: 'Burn Test có 4 trạng thái: PENDING (chờ test), BURNING (đang đốt), PASS (đạt), FAIL (không đạt). Chụp ảnh test chỉ hiện các lần test đang PENDING. Quyết định PASS/FAIL cuối cùng thuộc về QC.',
    en: 'A Burn Test has 4 statuses: PENDING (waiting), BURNING (in progress), PASS, FAIL. The photo capture screen lists PENDING tests. QC makes the final PASS/FAIL decision.',
    zh: 'Burn Test 有 4 种状态：PENDING（待测）、BURNING（燃烧中）、PASS（通过）、FAIL（不通过）。拍照页面只列出 PENDING 的测试。最终 PASS/FAIL 由 QC 决定。'
  },
  {
    id: 'sample',
    re: /hang mau|\bsample|样品/,
    vi: 'Vào Nghiệp vụ > Test đốt hàng mẫu để tạo hồ sơ test hàng mẫu gửi khách, nhập log từng mẫu ("＋ Thêm dòng"), chụp ảnh ("📷 Chụp ảnh") và xuất báo cáo ảnh theo mẫu khách hàng.',
    en: 'Open Operations > Sample Burn Tests to create a sample test record, add logs per sample ("+ Add row"), take photos ("📷 Capture") and export the photo report in the customer template.',
    zh: '打开“业务”>“样品燃烧测试”，创建样品测试记录，按样品添加记录（“＋添加行”）、拍照（“📷 拍照”），并按客户模板导出照片报告。'
  },
  {
    id: 'savedFiles',
    re: /luu file|thung luu|saved file|存档/,
    vi: 'Vào Nghiệp vụ > Lưu file để quản lý danh sách đơn hàng theo năm và thùng lưu: "＋ Thêm dòng", "Import Excel" (.xlsx) hoặc "Export Excel".',
    en: 'Open Operations > Saved Files to manage orders by year and storage boxes: "+ Add row", "Import Excel" (.xlsx) or "Export Excel".',
    zh: '打开“业务”>“存档文件”，按年份和存档箱管理订单：“＋添加行”、“导入 Excel”（.xlsx）或“导出 Excel”。'
  },
  {
    id: 'weekly',
    re: /tong hop tuan|bao cao tuan|theo tuan|hang tuan|weekly|每周|周报/,
    vi: 'Mở Điều hướng > Tổng hợp tuần, chọn Từ ngày, Đến ngày, Khách hàng, Kết quả rồi bấm "Tìm". Biểu đồ cột nhóm theo ngày (PASS/FAIL/Pending); có thể xuất PDF hoặc Excel với cùng biểu đồ.',
    en: 'Open Weekly Summary, set From, To, Customer and Result, then "Search". The grouped bar chart shows PASS/FAIL/Pending per day; export to PDF or Excel with the same chart.',
    zh: '打开“每周汇总”，选择开始日期、结束日期、客户和结果，点击“查找”。分组柱状图按天显示 PASS/FAIL/Pending，可导出带同样图表的 PDF 或 Excel。'
  },
  {
    id: 'reportTemplates',
    re: /mau bao cao|mau excel|file mau|template|upload mau|模板/,
    vi: 'Mở Nghiệp vụ > Mẫu báo cáo. Danh sách gồm Kiểu mẫu (Chung/Riêng), Khách hàng, Mẫu báo cáo, Ghi chú; cột Thao tác có Xem/Sửa/Tải/Xoá. Bấm "+ Thêm mới" để upload mẫu (.xlsx/.xls, tối đa 20 MB; xem trước chỉ hỗ trợ .xlsx).',
    en: 'Open Operations > Report Templates. The list shows Type (General/Customer), Customer, Template and Note, with View/Edit/Download/Delete actions. Choose "+ Add new" to upload a template (.xlsx/.xls, up to 20 MB; preview supports .xlsx only).',
    zh: '打开“业务”>“报告模板”。列表包含模板类型（通用/专用）、客户、模板、备注，操作有查看/修改/下载/删除。点击“+ 新增”上传模板（.xlsx/.xls，最大 20 MB；预览仅支持 .xlsx）。'
  },
  {
    id: 'label',
    re: /in tem|tem excel|\btem\b|label|标签/,
    vi: 'Trong Nhật ký test đốt, chọn các dòng cần in rồi bấm "In tem" (in trực tiếp) hoặc "Tem Excel" (xuất file Excel tem).',
    en: 'In Burn Test Log, select the rows and choose "Print labels" or "Label Excel" to export labels to Excel.',
    zh: '在“燃烧测试记录”中选择需要的行，点击“打印标签”或“标签 Excel”导出 Excel 标签文件。'
  },
  {
    id: 'products',
    re: /(import|them|tao|nhap) (moi )?(danh sach )?(san pham|ma hang|ma sp)|(san pham|ma hang|ma sp) moi|(san pham|ma hang).*(import|excel)|(import|add|new) products?|产品/,
    vi: 'Vào Danh mục > Sản phẩm: bấm "＋ Thêm" để thêm từng mã, hoặc "⇩ Import" để nhập từ Excel (.xlsx/.xls). Khi import, khách hàng và PO chưa có sẽ được tạo tự động; kích thước như 1000x90xH10mm hoặc D8x10cm được tự tách thành đường kính/chiều cao.',
    en: 'Open Catalog > Products: "+ Add" for a single code, or "⇩ Import" from Excel (.xlsx/.xls). Missing customers and POs are created automatically; sizes like 1000x90xH10mm or D8x10cm are parsed into diameter/height.',
    zh: '打开“目录”>“产品”：点击“＋新增”添加单个货号，或“⇩ 导入”从 Excel（.xlsx/.xls）导入。不存在的客户和 PO 会自动创建；1000x90xH10mm 或 D8x10cm 等尺寸会自动拆分为直径/高度。'
  },
  {
    id: 'master',
    re: /khach hang moi|them khach|tao khach|them po|tao po|po moi|quan ly (khach|po)|new (customer|po)|add (a )?(customer|po)|客户|新增 ?po/,
    vi: 'Vào Danh mục > Khách hàng / PO: bấm "＋ Thêm" để tạo khách hàng, chọn khách rồi bấm "＋ Thêm PO" để tạo đơn hàng. Nên tạo khách hàng/PO trước khi nhập test đốt.',
    en: 'Open Catalog > Customers / POs: "+ Add" to create a customer, select it, then "+ Add PO". Create customers/POs before entering burn tests.',
    zh: '打开“目录”>“客户 / PO”：点击“＋新增”创建客户，选择客户后点击“＋新增 PO”。请在录入燃烧测试前先建好客户/PO。'
  },
  {
    id: 'soot',
    re: /class\s*[1-5]|muoi|soot|烟炱|煤烟/,
    vi: 'Theo hướng dẫn đánh giá Burn Test, muội Class 5–3 là chấp nhận được; Class 2–1 không chấp nhận. Xem hình minh họa ở Nghiệp vụ > Hướng dẫn đánh giá > "Đánh giá mức độ muội". Quyết định PASS/FAIL cuối cùng thuộc về QC.',
    en: 'According to the Burn Test evaluation guide, soot Classes 5–3 are acceptable; Classes 2–1 are not. See Operations > Evaluation Guide > soot tab for pictures. QC makes the final PASS/FAIL decision.',
    zh: '根据 Burn Test 评估指南，烟炱 Class 5–3 可接受；Class 2–1 不可接受。图示见“业务”>“评估指南”烟炱页。最终 PASS/FAIL 由 QC 决定。'
  },
  {
    id: 'candle',
    re: /danh gia|wick|tim nen|\bbac\b|ngon lua|bat dot|be sap|evaluation guide|flame|wax ?pool|评估指南|灯芯|火焰/,
    vi: 'Mở Nghiệp vụ > Hướng dẫn đánh giá (hoặc từ chi tiết Burn Test), tab "Tình trạng nến": phân loại bấc A–G, ngọn lửa A–E, bát đốt A–D kèm hình minh họa. Quyết định PASS/FAIL cuối cùng thuộc về QC.',
    en: 'Open Operations > Evaluation Guide (or from a Burn Test detail), "Candle condition" tab: wick classes A–G, flame A–E, wax pool A–D with pictures. QC makes the final PASS/FAIL decision.',
    zh: '打开“业务”>“评估指南”（或从 Burn Test 详情打开），“蜡烛状态”页：灯芯 A–G、火焰 A–E、蜡池 A–D 分类及图示。最终 PASS/FAIL 由 QC 决定。'
  },
  {
    id: 'calculator',
    re: /burn rate|toc do (dot|chay)|tinh thoi gian dot|thoi gian dot uoc tinh|sap tieu hao|burn time calculator|燃烧时间|燃烧速度/,
    vi: 'Mở Nghiệp vụ > Tính thời gian đốt. Burn Rate = lượng tiêu hao (chiều cao hoặc khối lượng) ÷ thời gian cháy; thời gian đốt ước tính = giá trị ban đầu ÷ Burn Rate.',
    en: 'Open Operations > Burn Time Calculator. Burn Rate = amount consumed (height or weight) ÷ burn time; estimated burn time = initial value ÷ Burn Rate.',
    zh: '打开“业务”>“燃烧时间计算器”。Burn Rate = 消耗量（高度或重量）÷ 燃烧时间；预计燃烧时间 = 初始值 ÷ Burn Rate。'
  },
  {
    id: 'backup',
    re: /backup|sao luu|khoi phuc|restore|mat du lieu|备份|恢复/,
    vi: 'Quản trị viên mở Cài đặt > Backup để sao lưu thủ công, xem danh sách bản backup, kiểm tra (verify) hoặc khôi phục. Hệ thống cũng tự backup khi khởi động và định kỳ.',
    en: 'An administrator opens Settings > Backup to back up manually, list backups, verify or restore. The system also backs up automatically on startup and periodically.',
    zh: '管理员打开“设置”>“备份”可手动备份、查看备份列表、校验或恢复。系统启动时及定期也会自动备份。'
  },
  {
    id: 'password',
    re: /mat khau|password|\bpass(word)? moi|密码/,
    vi: 'Quản trị viên dùng mục Quản trị > Đổi mật khẩu. Người dùng thường quên mật khẩu thì nhờ quản trị viên đặt lại trong Cài đặt > Người dùng.',
    en: 'Administrators use Administration > Change Password. Regular users who forget their password should ask an administrator to reset it in Settings > Users.',
    zh: '管理员使用“管理”>“修改密码”。普通用户忘记密码请联系管理员在“设置”>“用户”中重置。'
  },
  {
    id: 'login',
    re: /dang nhap|dang xuat|quyen|tai khoan|nguoi dung|login|log in|sign in|permission|role|登录|权限|账号/,
    vi: 'Chưa đăng nhập chỉ xem được; muốn thêm/sửa/xóa/upload/import phải đăng nhập. Có 2 vai trò: admin và user. Khôi phục backup, quản lý người dùng và đổi mật khẩu chỉ dành cho admin. Đăng xuất ở cuối menu bên trái.',
    en: 'Without signing in you can only view; adding/editing/deleting/uploading/importing requires login. Roles: admin and user. Restoring backups, managing users and changing passwords are admin-only. Sign out at the bottom of the left menu.',
    zh: '未登录只能查看；新增/修改/删除/上传/导入需要登录。角色分为 admin 和 user。恢复备份、管理用户和修改密码仅限管理员。左侧菜单底部可退出登录。'
  },
  {
    id: 'language',
    re: /ngon ngu|tieng anh|tieng trung|tieng viet|language|english|chinese|语言|中文|英文/,
    vi: 'Chọn VI / EN / 中文 ở cuối menu bên trái. Lưu ý: file báo cáo PDF/Excel xuất ra hiện vẫn dùng tiếng Việt.',
    en: 'Choose VI / EN / 中文 at the bottom of the left menu. Note: exported PDF/Excel reports are still in Vietnamese.',
    zh: '在左侧菜单底部选择 VI / EN / 中文。注意：导出的 PDF/Excel 报告目前仍为越南语。'
  },
  {
    id: 'dashboard',
    re: /trang chu|dashboard|kpi|bieu do|7 ngay|首页|仪表/,
    vi: 'Trang chủ hiển thị KPI 7 ngày gần nhất (tổng test, PASS, FAIL, Pending) và biểu đồ. Muốn xem theo khoảng ngày khác, dùng Tổng hợp tuần.',
    en: 'Home shows KPIs for the last 7 days (total, PASS, FAIL, Pending) and a chart. For other date ranges use Weekly Summary.',
    zh: '首页显示最近 7 天的 KPI（总数、PASS、FAIL、Pending）和图表。其他日期范围请使用“每周汇总”。'
  },
  {
    id: 'settings',
    re: /cai dat|tieu chuan|thong so mac dinh|audit|nhat ky thay doi|settings|standard|设置|标准/,
    vi: 'Quản trị > Cài đặt (admin) có các tab: Nhà máy, Burn Test, Tiêu chuẩn, Ảnh, Báo cáo, Backup, Người dùng, Audit Log (ghi lại thay đổi cấu hình, backup, restore...).',
    en: 'Administration > Settings (admin) has tabs: Factory, Burn Test, Standards, Photos, Reports, Backup, Users, Audit Log (records config changes, backup, restore...).',
    zh: '“管理”>“设置”（管理员）包含：工厂、Burn Test、标准、照片、报告、备份、用户、审计日志（记录配置修改、备份、恢复等）。'
  },
  {
    id: 'filter',
    re: /\bloc\b|bo loc|tim kiem|tim (ma|po|test)|filter|search|筛选|搜索|查找/,
    vi: 'Trong Nhật ký test đốt, dùng bộ lọc Khách hàng, PO, Kết quả và ô tìm kiếm (mã hàng/PO). Bấm "Xóa bộ lọc" để xem lại toàn bộ.',
    en: 'In Burn Test Log, use the Customer, PO and Result filters and the search box (product code/PO). Choose "Clear filters" to see everything again.',
    zh: '在“燃烧测试记录”中使用客户、PO、结果筛选和搜索框（货号/PO）。点击“清除筛选”查看全部。'
  },
  {
    id: 'editTest',
    re: /\bsua\b|chinh sua|cap nhat ket qua|doi ket qua|\bedit\b|update (a )?(test|result)|修改|编辑/,
    vi: 'Trong Nhật ký test đốt, ở cột Thao tác bấm biểu tượng ✎ (Sửa) của dòng cần sửa, chỉnh thông tin/kết quả rồi lưu. Cần đăng nhập.',
    en: 'In Burn Test Log, click ✎ (Edit) in the Actions column of the row, change the details/result and save. Login required.',
    zh: '在“燃烧测试记录”的操作列点击该行的 ✎（修改），修改信息/结果后保存。需要登录。'
  },
  {
    id: 'deleteTest',
    re: /\bxoa\b|\bdelete\b|\bremove\b|删除/,
    vi: 'Trong Nhật ký test đốt, ở cột Thao tác bấm 🗑 (Xóa) của dòng cần xóa và xác nhận. Ảnh/video lẻ xóa bằng nút "🗑 Xóa" trong chi tiết Burn Test. Cần đăng nhập; nên backup trước khi xóa nhiều.',
    en: 'In Burn Test Log, click 🗑 (Delete) in the Actions column and confirm. Individual photos/videos are deleted with "🗑 Delete" in the Burn Test detail. Login required; back up before large deletions.',
    zh: '在“燃烧测试记录”的操作列点击 🗑（删除）并确认。单张照片/视频在 Burn Test 详情中用“🗑 删除”。需要登录；大量删除前建议先备份。'
  },
  {
    id: 'excel',
    re: /excel|xlsx/,
    vi: 'Trong Nhật ký test đốt: "Xuất Excel" (danh sách), "Excel không ảnh" (báo cáo không kèm ảnh). Để xuất báo cáo theo mẫu, mở chi tiết Burn Test và dùng nút Excel tương ứng (có "Excel page 2").',
    en: 'In Burn Test Log: "Export Excel" (list) or "Excel without photos". For template reports, open the Burn Test detail and use its Excel buttons (including "Excel page 2").',
    zh: '在“燃烧测试记录”中：“导出 Excel”（列表）或“无照片 Excel”。按模板导出报告，请打开 Burn Test 详情使用对应的 Excel 按钮（含“Excel page 2”）。'
  },
  {
    id: 'pdf',
    re: /pdf|bao cao|report|报告/,
    vi: 'Trong Nhật ký test đốt, tích chọn các mã hàng cần xuất rồi bấm "PDF báo cáo" để tải một file PDF theo mẫu MAU_BURN_TEST_REPORT.xlsx. Máy chạy ứng dụng cần cài Microsoft Excel để xuất đúng bố cục.',
    en: 'In Burn Test Log, tick the products you need and choose "PDF Report" to download one PDF based on MAU_BURN_TEST_REPORT.xlsx. The server PC needs Microsoft Excel installed for the correct layout.',
    zh: '在“燃烧测试记录”中勾选需要的货号，点击“PDF报告”下载基于 MAU_BURN_TEST_REPORT.xlsx 的 PDF。运行应用的电脑需安装 Microsoft Excel 才能正确排版。'
  },
  {
    id: 'import',
    re: /import|nhap du lieu|nhap nhanh|paste|dan du lieu|导入|粘贴/,
    vi: 'Vào Nhật ký test đốt > Import dữ liệu. Copy dữ liệu trực tiếp từ Excel, dán vào ô trong hộp thoại rồi bấm "Import dữ liệu". (Import danh sách sản phẩm thì dùng Danh mục > Sản phẩm > Import.)',
    en: 'Open Burn Test Log > Import Data. Copy rows from Excel, paste them into the dialog, then choose "Import Data". (To import products, use Catalog > Products > Import.)',
    zh: '打开“燃烧测试记录”>“导入数据”。从 Excel 复制数据粘贴到对话框，点击“导入数据”。（导入产品请用“目录”>“产品”>“导入”。）'
  },
  {
    id: 'addTest',
    re: /them moi|tao moi|them.*test|nhap (ket qua|test)|ket qua test moi|add (a )?new|new test|add (a )?test|新增测试|新增/,
    vi: 'Vào Nhật ký test đốt > "＋ Thêm mới":\n1. Tìm đơn hàng theo mã PO hoặc tên khách\n2. Chọn mã sản phẩm (có thể tích "Chỉ mã chưa test")\n3. Nhập nhiệt độ, Start, End, Total Burn Time, người test, người duyệt\n4. Chọn kết quả rồi bấm "Lưu kết quả test".',
    en: 'Open Burn Test Log > "+ Add New":\n1. Find the order by PO number or customer name\n2. Choose the product (optionally "Untested codes only")\n3. Enter temperature, Start, End, Total Burn Time, tester, approver\n4. Choose the result, then "Save Test Result".',
    zh: '打开“燃烧测试记录”>“＋新增”：\n1. 按 PO 号或客户名查找订单\n2. 选择货号（可勾选“仅未测货号”）\n3. 填写温度、开始、结束、总燃烧时间、测试人、审核人\n4. 选择结果后点击“保存测试结果”。'
  },
  {
    id: 'photo',
    re: /chup anh|anh test|xem anh|camera|photo|picture|拍照|照片/,
    vi: 'Mở Điều hướng > Chụp ảnh test, tìm PO/mã hàng, chọn lần Burn Test đang PENDING rồi bấm nút "Chụp ảnh" nổi (ảnh tỷ lệ 4:3). Xem/tra cứu ảnh đã chụp ở Điều hướng > Ảnh test. Camera trực tiếp cần HTTPS và quyền camera.',
    en: 'Open Capture Test Photo, search the PO/product, select a PENDING Burn Test and use the floating "Capture" button (4:3 photos). Browse saved photos in Test Photos. Live camera needs HTTPS and camera permission.',
    zh: '打开“拍摄测试照片”，搜索 PO/货号，选择 PENDING 的 Burn Test，点击悬浮“拍照”按钮（4:3 比例）。已拍照片在“测试照片”中查看。实时摄像头需要 HTTPS 和摄像头权限。'
  }
];

// FAIL đặt trước PASS vì "khong dat" chứa "dat", "不合格" chứa "合格".
const RESULT_PATTERNS = [
  ['PENDING', /pending|cho xu ly|dang cho|chua test|待处理|待测/],
  ['BURNING', /burning|dang dot|dang chay|正在燃烧|燃烧中/],
  ['FAIL', /\bfail(ed)?\b|khong dat|\brot\b|that bai|失败|不合格|不通过/],
  ['PASS', /\bpass(ed)?\b|\bdat\b|通过|合格/]
];

function normalize(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
}

function getResult(question) {
  return RESULT_PATTERNS.find(([, pattern]) => pattern.test(question));
}

function formatRows(tests) {
  return tests.map(item => `${item.test_date || '—'} | ${item.product_code} | PO ${item.po} | ${item.result}`).join('\n');
}

function answerDataQuestion(question, text) {
  const result = getResult(question);
  const wantsList = /test nao|ma nao|liet ke|danh sach|which tests?|what tests?|list tests?|show .*tests?|哪些/.test(question);
  const wantsCount = /bao nhieu|so luong|may test|how many|count|total|多少|还有/.test(question);
  const mentionsTest = /test|kiem tra|测试/.test(question);

  if (result && wantsCount) {
    const data = runTool('count_tests', { result: result[0] });
    if (data.error) return text.dataError(data.error);
    if (!data.total) return text.noMatchingTests;
    return text.countResult(result[0], data.by_result[result[0]]);
  }
  if (wantsCount && mentionsTest) {
    const data = runTool('count_tests', {});
    if (data.error) return text.dataError(data.error);
    if (!data.total) return text.noTests;
    return text.count(data.total, data.by_result);
  }
  if (wantsList && (result || mentionsTest)) {
    const data = runTool('list_tests', result ? { result: result[0], limit: 5 } : { limit: 5 });
    if (data.error) return text.dataError(data.error);
    if (!data.returned) return text.noMatchingTests;
    return text.listTests(formatRows(data.tests), data.total_matching, data.truncated);
  }
  return null;
}

function answerUpcomingInspections(question, text) {
  const daysAhead = /tuan nay|tuan toi|sap toi|this week|next week|upcoming|本周|下周|近期/.test(question) ? 7 : 1;
  const data = runTool('upcoming_inspections', { days_ahead: daysAhead });
  if (data.error) return text.dataError(data.error);
  if (!data.total) return text.noInspection;
  const items = data.inspections.map(item => {
    const orders = item.orders.map(order => `${order.po} (${order.customer})`).join(', ') || '—';
    return `- ${item.inspection_date}: ${item.inspector}; PO: ${orders}`;
  }).join('\n');
  return text.inspection(items, data.today, data.days_ahead);
}

function pick(list, question, lang) {
  const hit = list.find(entry => entry.re.test(question));
  return hit ? (hit[lang] || hit.vi) : null;
}

function answerFaq(message, lang = 'vi') {
  const question = normalize(message);
  const key = TEXT[lang] ? lang : 'vi';
  const text = TEXT[key];

  const early = pick(GUIDES, question, key);
  if (early) return early;

  if (/lich kiem|kiem hang|inspection|验货|检查日程|(mai|hom nay|tuan nay|tuan toi).*\blich\b|\blich\b.*(mai|hom nay|tuan nay|tuan toi)/.test(question)) {
    return answerUpcomingInspections(question, text);
  }

  const dataAnswer = answerDataQuestion(question, text);
  if (dataAnswer) return dataAnswer;

  return pick(GUIDES_AFTER_DATA, question, key) || text.unknown;
}

module.exports = { answerFaq, normalize, GUIDES, GUIDES_AFTER_DATA };
