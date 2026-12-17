// Kiểm tra vì sao còn file test đốt nằm ngoài uploads/burn_test. CHỈ ĐỌC, không di chuyển/xóa file.
// Chạy tại thư mục dự án:  node scripts/check-uploads.js
const fs = require('fs');
const path = require('path');
const { prepare, UPLOADS_DIR } = require('../database/database');

const onDisk = rel => fs.existsSync(path.join(UPLOADS_DIR, ...rel.split('/')));
const known = new Set();
const report = { 'Test đốt: DB còn trỏ đường dẫn cũ': [], 'Test đốt: DB có nhưng không tìm thấy file': [],
  'Ảnh sản phẩm (không phải ảnh test)': [], 'File không còn gắn với hồ sơ nào': [] };

for (const table of ['burn_test_photos', 'burn_test_videos']) {
  for (const r of prepare(`SELECT m.file_name, m.burn_test_id, bt.product_code, po.po_number FROM ${table} m
    JOIN burn_tests bt ON bt.id = m.burn_test_id LEFT JOIN purchase_orders po ON po.id = bt.purchase_order_id`).all()) {
    known.add(r.file_name);
    const info = `${r.file_name}  (test #${r.burn_test_id}, PO ${r.po_number || '?'}, mã ${r.product_code})`;
    if (!onDisk(r.file_name)) report['Test đốt: DB có nhưng không tìm thấy file'].push(info);
    else if (!r.file_name.startsWith('burn_test/')) report['Test đốt: DB còn trỏ đường dẫn cũ'].push(info);
  }
}

const productImages = new Set(prepare("SELECT image_url FROM products WHERE image_url IS NOT NULL").all()
  .map(r => String(r.image_url).replace(/^\/uploads\//, '')));
const skip = ['burn_test', 'sample-tests', 'customer-checks', 'po-attachments'];
(function walk(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { if (rel || !skip.includes(e.name)) walk(path.join(dir, e.name), name); }
    else if (productImages.has(name)) report['Ảnh sản phẩm (không phải ảnh test)'].push(name);
    else if (!known.has(name)) report['File không còn gắn với hồ sơ nào'].push(name);
  }
})(UPLOADS_DIR, '');

const text = Object.entries(report).map(([k, v]) => `== ${k}: ${v.length}\n${v.join('\n')}`).join('\n\n');
fs.writeFileSync('kiem-tra-uploads.txt', text, 'utf8');
console.log(Object.entries(report).map(([k, v]) => `${k}: ${v.length}`).join('\n'));
console.log('Chi tiết: kiem-tra-uploads.txt');
