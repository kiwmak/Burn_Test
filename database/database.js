// Lớp database dùng SQLite built-in của Node (node:sqlite) — không cần cài native
// module nào (tránh lỗi thiếu Visual Studio Build Tools khi cài trên Windows).
// Yêu cầu Node >= 22.5.0.
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'burn_test.db');
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA busy_timeout = 5000');   // chờ tối đa 5s khi DB đang bận (backup/ghi đồng thời) thay vì báo lỗi "database is locked"
db.exec('PRAGMA synchronous = NORMAL');  // an toàn với WAL, ghi nhanh hơn đáng kể

db.exec(`
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  po_number TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(customer_id, po_number)
);

CREATE TABLE IF NOT EXISTS burn_tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
  product_code TEXT NOT NULL,
  diameter_mm REAL,
  height_mm REAL,
  fragrance TEXT,
  color TEXT,
  wick TEXT,
  temperature_c REAL,
  test_date TEXT,
  test_time TEXT,
  start_datetime TEXT,
  end_datetime TEXT,
  total_burn_time TEXT,
  tester TEXT,
  approver TEXT,
  result TEXT NOT NULL DEFAULT 'PENDING',
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
 
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS burn_test_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  burn_test_id INTEGER NOT NULL REFERENCES burn_tests(id) ON DELETE CASCADE,
  slot INTEGER NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  original_name TEXT,
  mime_type TEXT,
  file_size INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(burn_test_id, slot)
);

CREATE TABLE IF NOT EXISTS burn_test_videos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  burn_test_id INTEGER NOT NULL REFERENCES burn_tests(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  original_name TEXT,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  duration_seconds REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_check_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
  customer_code TEXT NOT NULL,
  is_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(purchase_order_id, customer_code)
);

CREATE TABLE IF NOT EXISTS customer_check_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id INTEGER NOT NULL REFERENCES customer_check_records(id) ON DELETE CASCADE,
  burn_hours REAL NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  original_name TEXT,
  mime_type TEXT,
  file_size INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_check_customers (
  customer_id INTEGER PRIMARY KEY REFERENCES customers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS customer_check_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id INTEGER NOT NULL REFERENCES customer_check_records(id) ON DELETE CASCADE,
  burn_hours REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(record_id, burn_hours)
);

CREATE TABLE IF NOT EXISTS customer_inspection_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
  inspection_date TEXT NOT NULL,
  inspector_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_inspectors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_inspection_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  inspection_date TEXT NOT NULL,
  inspector_id INTEGER NOT NULL REFERENCES customer_inspectors(id) ON DELETE RESTRICT,
  inspector_name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  legacy_schedule_id INTEGER UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_inspection_booking_orders (
  booking_id INTEGER NOT NULL REFERENCES customer_inspection_bookings(id) ON DELETE CASCADE,
  purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
  PRIMARY KEY (booking_id, purchase_order_id)
);

CREATE TABLE IF NOT EXISTS burn_test_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  burn_test_id INTEGER NOT NULL REFERENCES burn_tests(id) ON DELETE CASCADE,
  time_label TEXT NOT NULL,
  wick_status TEXT NOT NULL,
  flame_status TEXT NOT NULL,
  wick_height_mm REAL NOT NULL,
  vessel_condition TEXT NOT NULL,
  temperature_c REAL NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_code TEXT NOT NULL,
  customer_po_code TEXT,
  customer_code TEXT,
  size TEXT,
  weight REAL,
  wick TEXT,
  color TEXT,
  fragrance TEXT,
  diameter_mm REAL,
  height_mm REAL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_po_customer ON purchase_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_test_po ON burn_tests(purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_photo_test ON burn_test_photos(burn_test_id);
CREATE INDEX IF NOT EXISTS idx_customer_check_record ON customer_check_photos(record_id, burn_hours, id);
CREATE INDEX IF NOT EXISTS idx_customer_check_slot ON customer_check_slots(record_id, burn_hours);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_check_order_code_unique
  ON customer_check_records(purchase_order_id, lower(customer_code));
CREATE INDEX IF NOT EXISTS idx_log_test ON burn_test_logs(burn_test_id);
CREATE INDEX IF NOT EXISTS idx_product_order ON products(order_id);



CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS saved_file_rows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year TEXT NOT NULL DEFAULT 'YN26',
  row_order INTEGER NOT NULL,
  serial TEXT NOT NULL DEFAULT '',
  order_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS saved_file_boxes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  row_order INTEGER NOT NULL,
  box_name TEXT NOT NULL,
  orders_text TEXT NOT NULL DEFAULT '',
  storage_location TEXT NOT NULL DEFAULT '',
  date_time TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS qc_standards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  criterion TEXT NOT NULL,
  min_value TEXT,
  max_value TEXT,
  unit TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

CREATE TABLE IF NOT EXISTS po_attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT,
  file_size INTEGER,
  file_url TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS product_order_details (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  source_file TEXT,
  source_row INTEGER,
  main_category TEXT,
  category TEXT,
  description TEXT,
  container_process TEXT,
  container_color TEXT,
  order_quantity REAL,
  retail_pack_ratio REAL,
  unit_quantity REAL,
  individual_wax_weight_g REAL,
  fragrance_net_ml REAL,
  total_wax_weight_kg REAL,
  wax_material TEXT,
  wax_type TEXT,
  wick_count INTEGER,
  lid_process TEXT,
  fragrance_name TEXT,
  fragrance_code TEXT,
  fragrance_company TEXT,
  fragrance_ratio TEXT,
  quality_requirement TEXT,
  inspection_type TEXT,
  inspection_requirement TEXT,
  test_requirement TEXT,
  sample_requirement TEXT,
  salesperson TEXT,
  tracking_person TEXT,
  packaging_detail TEXT,
  outer_barcode TEXT,
  outer_pack_ratio REAL,
  inner_barcode TEXT,
  retail_barcode TEXT,
  sub_product_code TEXT,
  raw_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(product_id)
);
CREATE INDEX IF NOT EXISTS idx_product_order_details_product ON product_order_details(product_id);
CREATE INDEX IF NOT EXISTS idx_po_attachment_order ON po_attachments(purchase_order_id, id);

CREATE TABLE IF NOT EXISTS sample_burn_tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  purchase_order_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
  product_code TEXT NOT NULL,
  product_name TEXT,
  size TEXT,
  weight REAL,
  wick_spec TEXT,
  test_date TEXT,
  tester TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sample_burn_test_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sample_test_id INTEGER NOT NULL REFERENCES sample_burn_tests(id) ON DELETE CASCADE,
  slot INTEGER NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  original_name TEXT,
  mime_type TEXT,
  file_size INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(sample_test_id, slot)
);
CREATE TABLE IF NOT EXISTS sample_burn_test_videos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sample_test_id INTEGER NOT NULL REFERENCES sample_burn_tests(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  original_name TEXT,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  duration_seconds REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sample_test_date ON sample_burn_tests(test_date);
CREATE INDEX IF NOT EXISTS idx_sample_test_po ON sample_burn_tests(purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_sample_test_photo ON sample_burn_test_photos(sample_test_id);
CREATE INDEX IF NOT EXISTS idx_sample_test_video ON sample_burn_test_videos(sample_test_id);

CREATE TABLE IF NOT EXISTS sample_burn_cycles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sample_test_id INTEGER NOT NULL REFERENCES sample_burn_tests(id) ON DELETE CASCADE,
  cycle_no INTEGER NOT NULL,
  phase TEXT NOT NULL CHECK(phase IN ('BURN','REST')),
  start_at TEXT NOT NULL,
  end_at TEXT,
  duration_seconds INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sample_cycle_test ON sample_burn_cycles(sample_test_id, cycle_no, phase);

CREATE TABLE IF NOT EXISTS qc_units (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);


`);

{
  const savedFileColumns = new Set(db.prepare('PRAGMA table_info(saved_file_rows)').all().map(column => column.name));
  if (!savedFileColumns.has('year')) {
    db.exec("ALTER TABLE saved_file_rows ADD COLUMN year TEXT NOT NULL DEFAULT 'YN26'");
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_saved_file_rows_year_order ON saved_file_rows(year, row_order, id)');
}

const defaultUnits = [['mm', 'Millimet', 1], ['°C', 'Độ C', 1], ['s', 'Giây', 1], ['g/h', 'Gram/giờ', 1]];
for (const unit of defaultUnits) {
  db.prepare('INSERT OR IGNORE INTO qc_units(code,name,active) VALUES(?,?,?)').run(...unit);
}

// Index bổ sung (an toàn chạy lại nhiều lần). Hai index lower(product_code) giúp truy vấn
// has_test / "Chỉ mã chưa test" ở danh sách sản phẩm không phải quét toàn bảng cho từng dòng.
db.exec(`
CREATE INDEX IF NOT EXISTS idx_burn_tests_po_code ON burn_tests(purchase_order_id, lower(product_code));
CREATE INDEX IF NOT EXISTS idx_sample_tests_po_code ON sample_burn_tests(purchase_order_id, lower(product_code));
CREATE INDEX IF NOT EXISTS idx_burn_tests_date ON burn_tests(test_date);
CREATE INDEX IF NOT EXISTS idx_products_order_code ON products(order_id, product_code);
CREATE INDEX IF NOT EXISTS idx_products_customer_code ON products(customer_code);
CREATE INDEX IF NOT EXISTS idx_customer_inspection_schedules_date ON customer_inspection_schedules(inspection_date);
CREATE INDEX IF NOT EXISTS idx_customer_inspection_bookings_date ON customer_inspection_bookings(inspection_date);
CREATE INDEX IF NOT EXISTS idx_customer_inspection_booking_orders_po ON customer_inspection_booking_orders(purchase_order_id);
`);

{
  const bookingColumns = new Set(db.prepare('PRAGMA table_info(customer_inspection_bookings)').all().map(column => column.name));
  if (!bookingColumns.has('note')) db.exec("ALTER TABLE customer_inspection_bookings ADD COLUMN note TEXT NOT NULL DEFAULT ''");
}

db.exec(`
INSERT OR IGNORE INTO customer_inspectors(name)
SELECT DISTINCT TRIM(inspector_name)
FROM customer_inspection_schedules
WHERE TRIM(inspector_name) <> '';

INSERT OR IGNORE INTO customer_inspection_bookings
  (inspection_date, inspector_id, inspector_name, legacy_schedule_id, created_at, updated_at)
SELECT s.inspection_date, i.id, TRIM(s.inspector_name), s.id, s.created_at, s.updated_at
FROM customer_inspection_schedules s
JOIN customer_inspectors i ON i.name = TRIM(s.inspector_name);

INSERT OR IGNORE INTO customer_inspection_booking_orders(booking_id, purchase_order_id)
SELECT b.id, s.purchase_order_id
FROM customer_inspection_schedules s
JOIN customer_inspection_bookings b ON b.legacy_schedule_id = s.id;
`);
try { db.exec("ALTER TABLE burn_tests ADD COLUMN material_types TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE products ADD COLUMN image_url TEXT"); } catch (_) {}
{
  const columns = new Set(db.prepare('PRAGMA table_info(products)').all().map(column => column.name));
  if (!columns.has('customer_po_code')) db.exec('ALTER TABLE products ADD COLUMN customer_po_code TEXT');
  if (!columns.has('customer_code')) db.exec('ALTER TABLE products ADD COLUMN customer_code TEXT');
}
{
  const columns = new Set(db.prepare('PRAGMA table_info(customer_check_records)').all().map(column => column.name));
  if (!columns.has('is_completed')) db.exec('ALTER TABLE customer_check_records ADD COLUMN is_completed INTEGER NOT NULL DEFAULT 0');
}
{
  const customerColumns = new Set(db.prepare('PRAGMA table_info(customers)').all().map(column => column.name));
  if (!customerColumns.has('code')) db.exec('ALTER TABLE customers ADD COLUMN code TEXT');
  if (!customerColumns.has('contact_name')) db.exec('ALTER TABLE customers ADD COLUMN contact_name TEXT');
  if (!customerColumns.has('email')) db.exec('ALTER TABLE customers ADD COLUMN email TEXT');
  if (!customerColumns.has('phone')) db.exec('ALTER TABLE customers ADD COLUMN phone TEXT');
  if (!customerColumns.has('address')) db.exec('ALTER TABLE customers ADD COLUMN address TEXT');
  if (!customerColumns.has('country')) db.exec('ALTER TABLE customers ADD COLUMN country TEXT');
  if (!customerColumns.has('status')) db.exec("ALTER TABLE customers ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE'");
  if (!customerColumns.has('note')) db.exec('ALTER TABLE customers ADD COLUMN note TEXT');
  db.exec("UPDATE customers SET code = NULLIF(TRIM(code), '') WHERE code IS NOT NULL");
}
{
  const poColumns = new Set(db.prepare('PRAGMA table_info(purchase_orders)').all().map(column => column.name));
  if (!poColumns.has('po_date')) db.exec('ALTER TABLE purchase_orders ADD COLUMN po_date TEXT');
  if (!poColumns.has('due_date')) db.exec('ALTER TABLE purchase_orders ADD COLUMN due_date TEXT');
  if (!poColumns.has('status')) db.exec("ALTER TABLE purchase_orders ADD COLUMN status TEXT NOT NULL DEFAULT 'NEW'");
  if (!poColumns.has('owner')) db.exec('ALTER TABLE purchase_orders ADD COLUMN owner TEXT');
  if (!poColumns.has('note')) db.exec('ALTER TABLE purchase_orders ADD COLUMN note TEXT');
  db.exec("UPDATE purchase_orders SET status = 'NEW' WHERE status IS NULL OR TRIM(status) = ''");
  db.exec('CREATE INDEX IF NOT EXISTS idx_po_status_due ON purchase_orders(status, due_date)');
}

// Cache các câu prepared statement theo SQL text để không phải compile lại mỗi lần gọi.
const stmtCache = new Map();
function prepare(sql) {
  let stmt = stmtCache.get(sql);
  if (!stmt) {
    stmt = db.prepare(sql);
    stmtCache.set(sql, stmt);
  }
  return stmt;
}

// node:sqlite (DatabaseSync) chưa có sẵn helper `transaction` như better-sqlite3,
// tự bọc thủ công bằng BEGIN/COMMIT/ROLLBACK.
function closeDatabase() {
  try { stmtCache.clear(); } catch (_) {}
  try { db.close(); } catch (_) {}
}

function transaction(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (_e) { /* ignore */ }
    throw err;
  }
}

const { hashPassword } = require('../lib/auth');
const cnt = prepare('SELECT COUNT(*) AS n FROM users').get();
if(!cnt || Number(cnt.n) === 0){
  const adminUser = (process.env.ADMIN_USER || 'admin').trim() || 'admin';
  const adminPass = process.env.ADMIN_PASSWORD || 'admin123';
  prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)')
    .run(adminUser, hashPassword(adminPass), 'admin');
  if(process.env.ADMIN_PASSWORD) console.log(`🔐 Đã tạo tài khoản admin ban đầu: ${adminUser} (mật khẩu theo ADMIN_PASSWORD)`);
  else console.log(`🔐 Đã tạo tài khoản admin mặc định:  ${adminUser} / admin123   (hãy đổi mật khẩu ngay sau khi đăng nhập)`);
}


function ensureSampleBurnColumns(){
  const cols = [
    ['start_at','TEXT'],
    ['end_at','TEXT'],
    ['burn_total_seconds','INTEGER'],
    ['overall_result','TEXT NOT NULL DEFAULT "PENDING"'],
    ['is_running','INTEGER NOT NULL DEFAULT 0'],
    ['current_phase','TEXT NOT NULL DEFAULT "BURN"'],
    ['phase_started_at','TEXT'],
    ['phase_elapsed_seconds','INTEGER NOT NULL DEFAULT 0'],
    ['last_saved_at','TEXT'],
    // Các cột mà routes/sampleTests.js dùng nhưng trước đây chỉ có khi chạy tay migrate_sample_v2.js
    // -> cài mới/DB trống bị lỗi "no column named start_datetime".
    ['start_datetime','TEXT'],
    ['end_datetime','TEXT'],
    ['total_burn_time','TEXT'],
    ['test_result',"TEXT DEFAULT 'PENDING'"],
    ['approved','TEXT']
  ];
  const existing = new Set(db.prepare("PRAGMA table_info(sample_burn_tests)").all().map(x=>x.name));
  for(const [name,type] of cols){ if(!existing.has(name)) db.exec(`ALTER TABLE sample_burn_tests ADD COLUMN ${name} ${type}`); }
}
ensureSampleBurnColumns();

{
  const columns = new Set(db.prepare('PRAGMA table_info(burn_tests)').all().map(column => column.name));
  if (!columns.has('daily_burn_logs')) {
    db.exec('ALTER TABLE burn_tests ADD COLUMN daily_burn_logs TEXT');
  }
}

{
  const columns = new Set(db.prepare('PRAGMA table_info(burn_test_logs)').all().map(column => column.name));
  if (!columns.has('sample_no')) {
    db.exec('ALTER TABLE burn_test_logs ADD COLUMN sample_no INTEGER NOT NULL DEFAULT 1');
  }
}

function ensureQcStandardColumns(){
  const cols = [
    ['customer_id','INTEGER REFERENCES customers(id)']
  ];
  const existing = new Set(db.prepare("PRAGMA table_info(qc_standards)").all().map(x=>x.name));
  for(const [name,type] of cols){ if(!existing.has(name)) db.exec(`ALTER TABLE qc_standards ADD COLUMN ${name} ${type}`); }
  try { db.exec('CREATE INDEX IF NOT EXISTS idx_qc_standards_customer ON qc_standards(customer_id)'); } catch(_){}
}
ensureQcStandardColumns();

// Thông tin quản lý mẫu báo cáo (file Excel nằm trong assets/, bảng này lưu kiểu mẫu + khách hàng áp dụng)
db.exec(`
CREATE TABLE IF NOT EXISTS report_template_meta (
  file_name TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'chung' CHECK (kind IN ('chung','rieng')),
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  title TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_report_template_meta_customer ON report_template_meta(customer_id);
`);

module.exports = { db, prepare, transaction, closeDatabase, DB_PATH, UPLOADS_DIR };
