process.removeAllListeners('warning'); // ẩn cảnh báo "SQLite is experimental" của node:sqlite cho gọn log
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const https = require('https');
const os = require('os');
const path = require('path');
const multer = require('multer');
const ExcelJS = require('exceljs');
require('dotenv').config();
const { UPLOADS_DIR, db, prepare: dbPrepare, closeDatabase } = require('./database/database'); // require để đảm bảo DB/schema được khởi tạo ngay khi start
const { backupNow, BACKUP_DIR, BACKUP_KEEP } = require('./lib/backup');

const clientsRouter = require('./routes/clients');
const posRouter = require('./routes/pos');
const burnTestsRouter = require('./routes/burnTests');
const productsRouter = require('./routes/products');
const settingsRouter = require('./routes/settings');
const sampleTestsRouter = require('./routes/sampleTests');
const customerChecksRouter = require('./routes/customerChecks');
const inspectionSchedulesRouter = require('./routes/inspectionSchedules');
const savedFilesRouter = require('./routes/savedFiles');
const { optionalAuth, requireAuth } = require('./middleware/auth');
const authRouter = require('./routes/auth');
const assistantRouter = require('./routes/assistant');

const app = express();
const PORT = process.env.PORT || 3001;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 3443;
const HTTPS_CERT_DIR = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
  'BurnTestQC', 'https'
);
const HTTPS_PFX_PATH = process.env.HTTPS_PFX_PATH || path.join(HTTPS_CERT_DIR, 'testdot-pc.pfx');
const HTTPS_PFX_PASSPHRASE_PATH = process.env.HTTPS_PFX_PASSPHRASE_PATH || path.join(HTTPS_CERT_DIR, 'testdot-pc.pass');
const BACKUP_INTERVAL_HOURS = Number(process.env.BACKUP_INTERVAL_HOURS) || 6;

app.disable('x-powered-by');
// CORS_ORIGIN (xem .env.example): để trống = cho mọi origin (app nội bộ); đặt host để khóa lại.
// Có thể liệt kê nhiều origin, ngăn cách bằng dấu phẩy.
const corsOrigins = String(process.env.CORS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors(corsOrigins.length ? { origin: corsOrigins } : undefined));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});
app.use(express.json({ limit: '1mb' }));
// Đọc token ở mọi request (gán req.user nếu có)
app.use(optionalAuth);

// Auth API
app.use('/api/v1/auth', authRouter);

// Helper: chỉ chặn các method ghi
const readOnlyReportPosts = new Set([
  '/labels.pdf',
  '/labels.xlsx',
  '/selected-reports/no-images/print',
  '/selected-reports/no-images.zip'
]);
const protectWrites = (req, res, next) => {
  const m = req.method.toUpperCase();
  if(m === 'POST' && readOnlyReportPosts.has(req.path)) return next();
  if(['POST','PUT','PATCH','DELETE'].includes(m)) return requireAuth(req, res, next);
  next();
};

// Áp cho tất cả route nghiệp vụ
['/api/v1/po-details',
 '/api/v1/products',
 '/api/v1/clients',
 '/api/v1/pos',
 '/api/v1/settings',
 '/api/v1/sample-tests',
 '/api/v1/burn-tests'
 ,'/api/v1/customer-checks',
 '/api/v1/inspection-schedules',
 '/api/v1/saved-files'
]
.forEach(path => app.use(path, protectWrites));
// File tải lên chỉ được hiển thị, không bao giờ được thực thi như trang web.
app.use('/uploads', express.static(UPLOADS_DIR, {
  dotfiles: 'deny',
  setHeaders: (res, filePath) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (/\.(html?|svg|xml|js)$/i.test(filePath)) res.setHeader('Content-Disposition', 'attachment');
  }
}));

function normalizeTemplateKey(value = '') {
  return String(value)
    .trim()
    .replace(/\.[^./\\]+$/i, '')
    .toLowerCase()
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function scanReportTemplates(baseDir) {
  const map = {};

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!/\.(xlsx?|xls)$/i.test(entry.name)) continue;

      const baseName = path.basename(entry.name, path.extname(entry.name));
      const aliases = new Set([
        entry.name,
        baseName,
        baseName.toLowerCase(),
        normalizeTemplateKey(entry.name),
        normalizeTemplateKey(baseName),
        baseName.replace(/[_\s]+/g, '-'),
        baseName.toLowerCase().replace(/[_\s]+/g, '-')
      ]);

      for (const alias of aliases) {
        const key = normalizeTemplateKey(alias);
        if (!key) continue;
        map[key] = { sourcePath: fullPath, downloadName: entry.name };
      }
    }
  }

  walk(baseDir);
  return map;
}

const REPORT_TEMPLATE_DIR = path.join(__dirname, 'assets');
fs.mkdirSync(REPORT_TEMPLATE_DIR, { recursive: true });

const reportTemplateStorage = multer.diskStorage({
  destination: REPORT_TEMPLATE_DIR,
  filename: (_req, file, cb) => {
    const baseName = path.basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'report-template';
    const ext = path.extname(file.originalname).toLowerCase();
    const suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    cb(null, `${baseName}-${suffix}${ext}`);
  }
});

const reportTemplateUpload = multer({
  storage: reportTemplateStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isExcel = /\.(xlsx?|xls)$/i.test(file.originalname);
    if (!isExcel) return cb(new Error('Chỉ hỗ trợ file Excel .xlsx / .xls'));
    cb(null, true);
  }
});

function getReportTemplates() {
  return scanReportTemplates(REPORT_TEMPLATE_DIR);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

app.get('/report-templates/:template/preview', async (req, res, next) => {
  const templates = getReportTemplates();
  const lookupKey = normalizeTemplateKey(req.params.template);
  const template = templates[lookupKey] || null;
  if (!template) return res.status(404).send('Không tìm thấy mẫu báo cáo');
  if (!/\.xlsx$/i.test(template.downloadName)) {
    return res.status(415).send('Xem trước chỉ hỗ trợ file .xlsx. Vui lòng tải file .xls để mở bằng Excel.');
  }

  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(template.sourcePath);
    const columnLetter = (number) => {
      let value = '';
      for (let n = number; n > 0; n = Math.floor((n - 1) / 26)) {
        value = String.fromCharCode(65 + ((n - 1) % 26)) + value;
      }
      return value;
    };
    const worksheets = workbook.worksheets.map((worksheet, sheetIndex) => {
      const columnCount = Math.max(worksheet.columnCount || 1, 1);
      const rowCount = Math.max(worksheet.rowCount || 1, 1);
      let colgroup = '<colgroup><col class="row-header-col">';
      for (let columnNumber = 1; columnNumber <= columnCount; columnNumber += 1) {
        const width = Number(worksheet.getColumn(columnNumber)?.width || 10);
        colgroup += `<col style="width:${Math.max(52, Math.round(width * 7))}px">`;
      }
      colgroup += '</colgroup>';

      let rows = `<thead><tr class="column-headers"><th class="corner-cell"></th>`;
      for (let columnNumber = 1; columnNumber <= columnCount; columnNumber += 1) {
        rows += `<th>${columnLetter(columnNumber)}</th>`;
      }
      rows += '</tr></thead><tbody>';
      for (let rowNumber = 1; rowNumber <= rowCount; rowNumber += 1) {
        const excelRow = worksheet.getRow(rowNumber);
        rows += `<tr${excelRow.height ? ` style="height:${Math.max(22, Math.round(excelRow.height * 1.33))}px"` : ''}><th class="row-header">${rowNumber}</th>`;
        for (let columnNumber = 1; columnNumber <= columnCount; columnNumber += 1) {
          const cell = excelRow.getCell(columnNumber);
          const isMergedContinuation = cell.isMerged && cell.master.address !== cell.address;
          if (isMergedContinuation) {
            rows += '<td class="merged-cell"></td>';
            continue;
          }
          let style = '';
          if (cell.font?.bold) style += 'font-weight:700;';
          if (cell.font?.italic) style += 'font-style:italic;';
          if (cell.font?.size) style += `font-size:${cell.font.size}px;`;
          if (cell.font?.color?.argb) style += `color:#${cell.font.color.argb.slice(-6)};`;
          if (cell.alignment?.horizontal) style += `text-align:${cell.alignment.horizontal};`;
          if (cell.alignment?.vertical) style += `vertical-align:${cell.alignment.vertical};`;
          if (cell.fill?.type === 'pattern' && cell.fill.fgColor?.argb) style += `background:#${cell.fill.fgColor.argb.slice(-6)};`;
          const content = escapeHtml(cell.text);
          rows += `<td${style ? ` style="${style}"` : ''}>${content || '&nbsp;'}</td>`;
        }
        rows += '</tr>';
      }
      rows += '</tbody>';
      return `<section class="sheet" data-sheet="${sheetIndex}"${sheetIndex === 0 ? ' style="display:block"' : ' style="display:none"'}>
        <div class="formula-bar"><span class="name-box">A1</span><span class="formula-fx">fx</span><span class="formula-value"></span></div>
        <div class="table-wrap"><table>${colgroup}${rows}</table></div>
      </section>`;
    }).join('');
    const sheetTabs = workbook.worksheets.map((worksheet, index) =>
      `<button type="button" class="sheet-tab${index === 0 ? ' active' : ''}" data-sheet-target="${index}">${escapeHtml(worksheet.name)}</button>`
    ).join('');
    const downloadUrl = `/report-templates/${encodeURIComponent(template.downloadName)}`;
    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Xem trước: ${escapeHtml(template.downloadName)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, sans-serif; margin: 0; background: #eef1f4; color: #202124; }
  .wrap { max-width: none; margin: 0; padding: 12px; }
  .head, .sheet { background: white; border: 1px solid #dadce0; border-radius: 8px; box-shadow: 0 2px 8px rgba(60,64,67,.12); }
  .head { padding: 12px 16px; margin-bottom: 8px; }
  h1 { margin: 0; font-size: 21px; }
  .meta { color: #4b5563; margin-top: 5px; font-size: 13px; }
  .actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
  .btn { display: inline-block; padding: 9px 14px; border-radius: 7px; text-decoration: none; font-weight: 600; }
  .primary { background: #187dcc; color: white; }
  .note { color: #667085; font-size: 12px; margin: 14px 2px; }
  .sheet { margin-bottom: 8px; overflow: hidden; }
  .formula-bar { height: 38px; display: grid; grid-template-columns: 72px 38px minmax(0,1fr); align-items: stretch; border-bottom: 1px solid #dadce0; background: #fff; }
  .name-box { display:flex; align-items:center; padding: 0 10px; border-right:1px solid #dadce0; color:#5f6368; font-size:12px; }
  .formula-fx { display:flex; align-items:center; justify-content:center; border-right:1px solid #dadce0; color:#188038; font-family:Georgia,serif; font-style:italic; }
  .formula-value { min-width:0; }
  .table-wrap { overflow: auto; max-height: calc(100vh - 190px); }
  table { border-collapse: separate; border-spacing: 0; min-width: 100%; table-layout: fixed; font-size: 12px; background: #fff; }
  th, td { border-right: 1px solid #dfe1e5; border-bottom: 1px solid #dfe1e5; padding: 6px 8px; text-align: left; vertical-align: middle; white-space: pre-wrap; min-height: 22px; }
  td { height:22px; background:#fff; }
  td:hover { box-shadow: inset 0 0 0 2px #1a73e8; }
  .column-headers th { position: sticky; top: 0; z-index: 3; height:26px; padding:3px 6px; text-align:center; background:#f8f9fa; color:#70757a; font-weight:500; border-top:0; }
  .corner-cell { left:0; z-index:5 !important; min-width:46px; }
  .row-header-col { width:46px; }
  .row-header { position:sticky; left:0; z-index:2; width:46px; min-width:46px; max-width:46px; padding:3px 6px; text-align:center; background:#f8f9fa; color:#70757a; font-weight:500; }
  .column-headers .corner-cell { left:0; z-index:6; background:#f1f3f4; }
  .merged-cell { background:#fff; }
  .sheet-tabs { display:flex; align-items:center; gap:4px; padding:6px 8px 0; overflow-x:auto; background:#fff; border-top:1px solid #dadce0; }
  .sheet-tab { border:0; border-bottom:3px solid transparent; border-radius:4px 4px 0 0; background:transparent; color:#5f6368; padding:7px 14px; cursor:pointer; font-size:12px; white-space:nowrap; }
  .sheet-tab.active { border-bottom-color:#188038; background:#f1f8f4; color:#188038; font-weight:700; }
  @media (max-width: 640px) { .wrap { padding: 6px; } .head { padding: 10px; } .table-wrap { max-height: calc(100vh - 180px); } }
</style>
</head>
<body>
  <main class="wrap">
    <header class="head">
      <h1>Xem trước mẫu báo cáo</h1>
      <div class="meta">File: ${escapeHtml(template.downloadName)}</div>
      <div class="actions"><a class="btn primary" href="${downloadUrl}" download>⇩ Tải xuống file Excel</a></div>
    </header>
    <p class="note">Đây là bản xem nội dung các ô trong file. Bố cục, định dạng và biểu đồ có thể khác khi mở bằng Excel.</p>
    ${worksheets || '<section class="sheet"><p class="note">File không có sheet để hiển thị.</p></section>'}
    <nav class="sheet-tabs" aria-label="Các sheet trong file">${sheetTabs}</nav>
  </main>
<script>
document.querySelectorAll('.sheet-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.sheet-tab').forEach(item => item.classList.remove('active'));
    tab.classList.add('active');
    document.querySelectorAll('.sheet').forEach(sheet => sheet.style.display = 'none');
    const target = document.querySelector('.sheet[data-sheet="' + tab.dataset.sheetTarget + '"]');
    if(target) target.style.display = 'block';
  });
});
</script>
</body>
</html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    next(err);
  }
});

app.get('/report-templates/:template', (req, res, next) => {
  const templates = getReportTemplates();
  const lookupKey = normalizeTemplateKey(req.params.template);
  const template = templates[lookupKey] || null;
  if (!template) return res.status(404).send('Không tìm thấy mẫu báo cáo');
  res.setHeader('Content-Disposition', 'inline; filename="' + template.downloadName + '"');
  res.sendFile(template.sourcePath, err => {
    if (err) next(err);
  });
});

// ===== Quản lý mẫu báo cáo (danh sách: STT / Kiểu mẫu / Khách hàng / Mẫu báo cáo / Thao tác) =====
function resolveTemplateFile(rawName) {
  let name = '';
  try { name = decodeURIComponent(rawName || ''); } catch (_) { return null; }
  // Chỉ nhận tên file đơn thuần nằm trực tiếp trong assets/ (chặn ../ và đường dẫn con).
  const target = path.resolve(REPORT_TEMPLATE_DIR, name);
  const inside = path.dirname(target) === path.resolve(REPORT_TEMPLATE_DIR) && path.basename(name) === name;
  if (!name || !inside || !/\.(xlsx?|xls)$/i.test(name) || !fs.existsSync(target)) return null;
  return { name, target };
}

function parseTemplateMeta(body = {}) {
  const kind = String(body.kind || 'chung').trim().toLowerCase() === 'rieng' ? 'rieng' : 'chung';
  const title = String(body.title || '').trim().slice(0, 200) || null;
  const note = String(body.note || '').trim().slice(0, 500) || null;
  let customerId = null;
  if (kind === 'rieng') {
    customerId = Number(body.customer_id);
    if (!Number.isInteger(customerId) || customerId <= 0) return { error: 'Mẫu riêng phải chọn khách hàng.' };
    const customer = dbPrepare('SELECT id FROM customers WHERE id = ?').get(customerId);
    if (!customer) return { error: 'Khách hàng không tồn tại.' };
  }
  return { kind, customerId, title, note };
}

function removeUploadedTemp(file) {
  if (file && file.path) { try { fs.unlinkSync(file.path); } catch (_) {} }
}

function templateRowView(fileName, meta, customerName) {
  return {
    name: fileName,
    title: (meta && meta.title) || fileName,
    kind: (meta && meta.kind) || 'chung',
    customer_id: (meta && meta.customer_id) || null,
    customer_name: (meta && meta.kind === 'rieng' && customerName) || null,
    note: (meta && meta.note) || '',
    updated_at: (meta && meta.updated_at) || null,
    url: `/report-templates/${encodeURIComponent(fileName)}`,
    previewUrl: `/report-templates/${encodeURIComponent(fileName)}/preview`
  };
}

app.get('/api/v1/settings/report-templates', (req, res, next) => {
  try {
    // Chỉ liệt kê file trực tiếp trong assets/ (file thư mục con vẫn dùng được qua URL như trước).
    const files = fs.readdirSync(REPORT_TEMPLATE_DIR, { withFileTypes: true })
      .filter(e => e.isFile() && /\.(xlsx?|xls)$/i.test(e.name) && !e.name.startsWith('~$'))
      .map(e => e.name);
    const metaRows = dbPrepare(`SELECT m.*, c.name AS customer_name FROM report_template_meta m
      LEFT JOIN customers c ON c.id = m.customer_id`).all();
    const metaMap = new Map(metaRows.map(r => [r.file_name, r]));
    let templates = files.map(f => { const m = metaMap.get(f); return templateRowView(f, m, m && m.customer_name); });
    const kind = String(req.query.kind || '').toLowerCase();
    if (kind === 'chung' || kind === 'rieng') templates = templates.filter(t => t.kind === kind);
    const customerId = Number(req.query.customer_id);
    // Lọc theo khách: mẫu riêng của khách đó + toàn bộ mẫu chung (áp dụng cho Tất cả)
    if (Number.isInteger(customerId) && customerId > 0) templates = templates.filter(t => t.kind === 'chung' || t.customer_id === customerId);
    templates.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'chung' ? -1 : 1)
      || String(a.customer_name || '').localeCompare(String(b.customer_name || ''), 'vi')
      || a.title.localeCompare(b.title, 'vi'));
    res.json({ ok: true, templates });
  } catch (err) { next(err); }
});

app.post('/api/v1/settings/report-templates', (req, res, next) => {
  reportTemplateUpload.single('template')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'File quá lớn. Tối đa 20MB.' });
      return res.status(400).json({ error: err.message || 'Không thể tải lên mẫu báo cáo.' });
    }
    if (!req.file) return res.status(400).json({ error: 'Vui lòng chọn file Excel (.xlsx / .xls).' });
    const meta = parseTemplateMeta(req.body);
    if (meta.error) { removeUploadedTemp(req.file); return res.status(400).json({ error: meta.error }); }
    try {
      const title = meta.title || path.basename(req.file.originalname, path.extname(req.file.originalname));
      dbPrepare(`INSERT OR REPLACE INTO report_template_meta (file_name, kind, customer_id, title, note, updated_at)
        VALUES (?, ?, ?, ?, ?, datetime('now'))`).run(req.file.filename, meta.kind, meta.customerId, title, meta.note);
      const row = dbPrepare('SELECT m.*, c.name AS customer_name FROM report_template_meta m LEFT JOIN customers c ON c.id = m.customer_id WHERE file_name = ?').get(req.file.filename);
      res.json({ ok: true, message: 'Đã thêm mẫu báo cáo.', template: templateRowView(req.file.filename, row, row && row.customer_name) });
    } catch (e) { removeUploadedTemp(req.file); next(e); }
  });
});

// Sửa: cập nhật kiểu mẫu / khách hàng / tên; nếu kèm file thì thay nội dung nhưng GIỮ NGUYÊN tên file
// (các báo cáo đang trỏ cố định tới tên file như MAU_BURN_TEST_REPORT.xlsx vẫn chạy đúng).
app.put('/api/v1/settings/report-templates/:name', (req, res, next) => {
  reportTemplateUpload.single('template')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'File quá lớn. Tối đa 20MB.' });
      return res.status(400).json({ error: err.message || 'Không thể cập nhật mẫu báo cáo.' });
    }
    const found = resolveTemplateFile(req.params.name);
    if (!found) { removeUploadedTemp(req.file); return res.status(404).json({ error: 'Không tìm thấy mẫu báo cáo.' }); }
    const meta = parseTemplateMeta(req.body);
    if (meta.error) { removeUploadedTemp(req.file); return res.status(400).json({ error: meta.error }); }
    try {
      if (req.file) {
        const oldExt = path.extname(found.name).toLowerCase();
        const newExt = path.extname(req.file.originalname).toLowerCase();
        if (oldExt !== newExt) {
          removeUploadedTemp(req.file);
          return res.status(400).json({ error: `File thay thế phải cùng định dạng ${oldExt}.` });
        }
        fs.copyFileSync(req.file.path, found.target);
        removeUploadedTemp(req.file);
      }
      const existing = dbPrepare('SELECT title FROM report_template_meta WHERE file_name = ?').get(found.name);
      const title = meta.title || (existing && existing.title) || found.name;
      dbPrepare(`INSERT INTO report_template_meta (file_name, kind, customer_id, title, note, updated_at)
        VALUES (?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(file_name) DO UPDATE SET kind = excluded.kind, customer_id = excluded.customer_id,
          title = excluded.title, note = excluded.note, updated_at = datetime('now')`)
        .run(found.name, meta.kind, meta.customerId, title, meta.note);
      const row = dbPrepare('SELECT m.*, c.name AS customer_name FROM report_template_meta m LEFT JOIN customers c ON c.id = m.customer_id WHERE file_name = ?').get(found.name);
      res.json({ ok: true, message: req.file ? 'Đã cập nhật thông tin và thay file mẫu.' : 'Đã cập nhật mẫu báo cáo.', template: templateRowView(found.name, row, row && row.customer_name) });
    } catch (e) { removeUploadedTemp(req.file); next(e); }
  });
});

app.delete('/api/v1/settings/report-templates/:name', (req, res, next) => {
  const found = resolveTemplateFile(req.params.name);
  if (!found) return res.status(404).json({ error: 'Không tìm thấy mẫu báo cáo để xóa.' });
  try {
    fs.unlinkSync(found.target);
    dbPrepare('DELETE FROM report_template_meta WHERE file_name = ?').run(found.name);
    res.json({ ok: true, message: 'Đã xóa mẫu báo cáo.' });
  } catch (e) { next(e); }
});
const uiJsModuleFiles = [
  '00-core-and-customers.js',
  '01-burn-tests-and-media.js',
  '02-test-entry-and-import.js',
  '03-reports-and-dashboard.js',
  '04-burn-media.js',
  '05-sample-tests.js',
  '06-settings-and-users.js',
  '07-quick-edit-and-navigation.js',
  '08-products.js',
  '09-page-event-handlers.js',
  '10-inspection-schedule.js'
];
const uiJsBundle = uiJsModuleFiles
  .map(file => fs.readFileSync(path.join(__dirname, 'public', 'js', 'modules', file), 'utf8'))
  .join('');
app.get('/js/app.js', (_req, res) => {
  res.type('application/javascript').send(uiJsBundle);
});
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (path.basename(filePath) === 'index.html') {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));

app.get('/api', (_req, res) => res.json({
  message: 'Burn Test QC API - SQLite (local)',
  database: 'SQLite (node:sqlite)',
  storage: 'Local disk (/uploads)',
  endpoints: {
    customers: '/api/v1/clients',
    purchase_orders: '/api/v1/pos',
    burn_tests: '/api/v1/burn-tests',
    summary: '/api/v1/burn-tests/summary',
    weekly_summary: '/api/v1/burn-tests/weekly-summary?from_date=YYYY-MM-DD&to_date=YYYY-MM-DD',
    weekly_report_pdf: '/api/v1/burn-tests/weekly-report.pdf?from_date=YYYY-MM-DD&to_date=YYYY-MM-DD',
    weekly_report_xlsx: '/api/v1/burn-tests/weekly-report.xlsx?from_date=YYYY-MM-DD&to_date=YYYY-MM-DD',
    photos: 'POST /api/v1/burn-tests/:id/photos',
    products: '/api/v1/products',
    backup: 'POST /api/v1/backup'
  }
}));

app.use('/api/v1/clients', clientsRouter);
app.use('/api/v1/pos', posRouter);
app.use('/api/v1/burn-tests', burnTestsRouter);
app.use('/api/v1/po-details', burnTestsRouter);
app.use('/api/v1/products', productsRouter);
app.use('/api/v1/settings', settingsRouter);
app.use('/api/v1/sample-tests', sampleTestsRouter);
app.use('/api/v1/customer-checks', customerChecksRouter);
app.use('/api/v1/inspection-schedules', inspectionSchedulesRouter);
app.use('/api/v1/saved-files', savedFilesRouter);
app.use('/api/v1/assistant', assistantRouter);

// Backup thủ công (nút "💾 Backup ngay" trên giao diện gọi endpoint này).
app.post('/api/v1/backup', requireAuth, (_req, res) => {
  try {
    const folder = backupNow();
    res.json({ ok: true, folder });
  } catch (err) {
    res.status(500).json({ error: `Backup thất bại: ${err.message}` });
  }
});

// Mọi request /api/* không khớp route nào ở trên -> trả JSON 404 thay vì để Express
// trả về trang HTML mặc định (nguyên nhân phổ biến gây lỗi "Unexpected token '<'...
// is not valid JSON" ở phía frontend khi gọi nhầm endpoint hoặc server chưa restart).
app.use('/api', (req, res) => {
  res.status(404).json({ error: `Không tìm thấy endpoint: ${req.method} ${req.originalUrl}` });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  // Đã gửi header (vd. đang stream PDF) -> không thể trả JSON nữa; ngắt kết nối để trình duyệt báo tải lỗi thay vì nhận file hỏng.
  if (res.headersSent) return res.destroy();
  // Route báo cáo đã set sẵn Content-Type PDF/XLSX + Content-Disposition: attachment trước khi sinh file.
  // Nếu lỗi xảy ra sớm, phải bỏ các header đó, nếu không trình duyệt sẽ tải về một "file PDF/XLSX" chứa JSON lỗi.
  res.removeHeader('Content-Disposition');
  res.removeHeader('Content-Length');
  res.type('application/json');
  const status = err.statusCode || err.status || 500;
  res.status(status).json({ error: err.message || 'Lỗi máy chủ' });
});

if (require.main === module) {
  const httpServer = app.listen(PORT, () => {
    console.log(`✔ Burn Test QC (SQLite local) đang chạy tại http://localhost:${PORT}`);

    // Backup ngay lúc khởi động (đảm bảo luôn có ít nhất 1 bản backup mới mỗi lần mở app),
    // rồi lặp lại định kỳ theo giờ trong lúc server vẫn đang chạy.
    try {
      const folder = backupNow();
      console.log(`  ↳ Đã backup: ${folder} (giữ tối đa ${BACKUP_KEEP} bản, thư mục ${BACKUP_DIR})`);
    } catch (err) {
      console.warn('  ⚠ Backup lúc khởi động thất bại:', err.message);
    }
    setInterval(() => {
      try {
        const folder = backupNow();
        console.log(`  ↳ Đã backup định kỳ: ${folder}`);
      } catch (err) {
        console.warn('  ⚠ Backup định kỳ thất bại:', err.message);
      }
    }, BACKUP_INTERVAL_HOURS * 60 * 60 * 1000);
  });

  // Dừng êm (Ctrl+C / kill / stop_app.bat): ghi nốt WAL vào file .db rồi mới thoát.
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n${signal} — đang dừng server...`);
    try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch (_) {}
    try { closeDatabase(); } catch (_) {}
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  if (fs.existsSync(HTTPS_PFX_PATH)) {
    try {
      const tlsOptions = { pfx: fs.readFileSync(HTTPS_PFX_PATH) };
      if (process.env.HTTPS_PFX_PASSPHRASE) tlsOptions.passphrase = process.env.HTTPS_PFX_PASSPHRASE;
      else if (fs.existsSync(HTTPS_PFX_PASSPHRASE_PATH)) tlsOptions.passphrase = fs.readFileSync(HTTPS_PFX_PASSPHRASE_PATH, 'utf8').trim();
      https.createServer(tlsOptions, app)
        .listen(HTTPS_PORT, () => console.log(`✔ HTTPS camera access: https://testdot-pc:${HTTPS_PORT}`))
        .on('error', err => console.error('HTTPS listener error:', err.message));
    } catch (err) {
      console.error('HTTPS listener could not start:', err.message);
    }
  }
}
module.exports = app;
