const express = require('express');
const multer = require('multer');
const ExcelJS = require('exceljs');
const { prepare, transaction } = require('../database/database');

const router = express.Router();
const MAX_ROWS = 10000;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/\.xlsx$/i.test(file.originalname)) return cb(new Error('Chỉ chấp nhận file Excel .xlsx'));
    cb(null, true);
  }
});

function normalizeYear(value) {
  const year = clean(value).toUpperCase() || 'YN26';
  if (!/^YN\d{2}$/.test(year)) throw new Error('Năm danh sách không hợp lệ');
  return year;
}

function getRows(year) {
  return prepare(`SELECT id, serial, order_name, status
    FROM saved_file_rows WHERE year = ? ORDER BY row_order, id`).all(year);
}

function getBoxes() {
  return prepare(`SELECT id, box_name, orders_text AS orders, storage_location, date_time, note
    FROM saved_file_boxes ORDER BY row_order, id`).all();
}

function clean(value) {
  return value == null ? '' : String(value).trim();
}

function replaceBoxes(boxes) {
  if (!Array.isArray(boxes)) throw new Error('Dữ liệu danh sách thùng không hợp lệ');
  if (boxes.length > MAX_ROWS) throw new Error(`Danh sách thùng không được vượt quá ${MAX_ROWS} dòng`);

  const normalized = boxes.map((box, index) => {
    const boxName = clean(box?.box_name);
    if (!boxName) throw new Error(`Vui lòng nhập tên thùng ở dòng ${index + 1}`);
    return {
      boxName,
      orders: clean(box?.orders),
      storageLocation: clean(box?.storage_location),
      dateTime: clean(box?.date_time),
      note: clean(box?.note)
    };
  });

  transaction(() => {
    prepare('DELETE FROM saved_file_boxes').run();
    const insert = prepare(`INSERT INTO saved_file_boxes
      (row_order, box_name, orders_text, storage_location, date_time, note)
      VALUES (?, ?, ?, ?, ?, ?)`);
    normalized.forEach((box, index) => insert.run(
      index + 1,
      box.boxName,
      box.orders,
      box.storageLocation,
      box.dateTime,
      box.note
    ));
  });
  return getBoxes();
}

function replaceRows(rows, year) {
  if (!Array.isArray(rows)) throw new Error('Dữ liệu danh sách không hợp lệ');
  if (rows.length > MAX_ROWS) throw new Error(`Danh sách không được vượt quá ${MAX_ROWS} dòng`);

  const normalized = rows.map((row, index) => {
    const serial = clean(row?.serial) || String(index + 1);
    const orderName = clean(row?.order_name);
    const status = clean(row?.status);
    if (!orderName) throw new Error(`Vui lòng nhập tên đơn hàng ở dòng ${index + 1}`);
    return { serial, orderName, status };
  });

  transaction(() => {
    prepare('DELETE FROM saved_file_rows WHERE year = ?').run(year);
    const insert = prepare(`INSERT INTO saved_file_rows (year, row_order, serial, order_name, status)
      VALUES (?, ?, ?, ?, ?)`);
    normalized.forEach((row, index) => insert.run(year, index + 1, row.serial, row.orderName, row.status));
  });
  return getRows(year);
}

function normalizeHeader(value) {
  return clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ').toLowerCase().replace(/đ/g, 'd');
}

function cellText(cell) {
  if (cell.text != null && cell.text !== '') return String(cell.text).trim();
  const value = cell.value;
  if (value == null) return '';
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map(part => part.text || '').join('').trim();
    if (value.result != null) return String(value.result).trim();
    return '';
  }
  return String(value).trim();
}

function parseWorkbook(buffer) {
  return (async () => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const worksheet = workbook.worksheets.find(sheet => sheet.rowCount > 0);
    if (!worksheet) throw new Error('File Excel không có sheet dữ liệu');

    let columns = null;
    let headerRow = 0;
    const maxHeaderRow = Math.min(worksheet.rowCount, 30);
    for (let rowNumber = 1; rowNumber <= maxHeaderRow; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const found = {};
      row.eachCell({ includeEmpty: false }, (cell, column) => {
        const header = normalizeHeader(cellText(cell));
        if (header === 'stt' || header === 'index') found.serial = column;
        if (header.includes('ten don hang') || header === 'order name' || header === 'order') found.orderName = column;
        if (header === 'trang thai' || header === 'status') found.status = column;
      });
      if (found.orderName) {
        columns = found;
        headerRow = rowNumber;
        break;
      }
    }
    if (!columns?.orderName) throw new Error('Không tìm thấy cột “TÊN ĐƠN HÀNG” trong file Excel');

    const rows = [];
    const lastRow = Math.min(worksheet.rowCount, headerRow + MAX_ROWS + 1);
    for (let rowNumber = headerRow + 1; rowNumber <= lastRow; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const orderName = cellText(row.getCell(columns.orderName));
      if (!orderName) continue;
      rows.push({
        serial: columns.serial ? cellText(row.getCell(columns.serial)) : String(rows.length + 1),
        order_name: orderName,
        status: columns.status ? cellText(row.getCell(columns.status)) : ''
      });
    }
    if (!rows.length) throw new Error('Không tìm thấy dòng tên đơn hàng để nhập');
    if (rows.length > MAX_ROWS) throw new Error(`File Excel không được vượt quá ${MAX_ROWS} dòng dữ liệu`);
    return rows;
  })();
}

router.get('/export.xlsx', async (req, res, next) => {
  try {
    const year = normalizeYear(req.query.year);
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(year);
    const rows = getRows(year);
    worksheet.views = [{ state: 'frozen', ySplit: 1 }];
    worksheet.columns = [
      { header: 'STT', key: 'serial', width: 10 },
      { header: 'TÊN ĐƠN HÀNG', key: 'order_name', width: 34 },
      { header: 'Trạng thái', key: 'status', width: 30 }
    ];
    worksheet.autoFilter = { from: 'A1', to: `C${Math.max(1, rows.length + 1)}` };
    const header = worksheet.getRow(1);
    header.font = { bold: true };
    header.alignment = { vertical: 'middle', horizontal: 'center' };
    rows.forEach(row => worksheet.addRow({
      serial: row.serial,
      order_name: row.order_name,
      status: row.status
    }));
    worksheet.getColumn(1).numFmt = '@';
    worksheet.getColumn(2).numFmt = '@';
    worksheet.getColumn(3).numFmt = '@';

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="luu-file-${year}.xlsx"`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    if (error instanceof Error && error.message === 'Năm danh sách không hợp lệ') return res.status(400).json({ error: error.message });
    next(error);
  }
});

router.get('/', (_req, res, next) => {
  try {
    const year = normalizeYear(_req.query.year);
    res.json({ year, rows: getRows(year) });
  } catch (error) {
    if (error instanceof Error && error.message === 'Năm danh sách không hợp lệ') return res.status(400).json({ error: error.message });
    next(error);
  }
});

router.get('/boxes', (_req, res, next) => {
  try {
    res.json({ boxes: getBoxes() });
  } catch (error) {
    next(error);
  }
});

router.put('/boxes', (req, res, next) => {
  try {
    res.json({ boxes: replaceBoxes(req.body?.boxes) });
  } catch (error) {
    if (/danh sách thùng|tên thùng/i.test(error.message)) return res.status(400).json({ error: error.message });
    next(error);
  }
});

router.put('/', (req, res, next) => {
  try {
    const year = normalizeYear(req.body?.year);
    res.json({ year, rows: replaceRows(req.body?.rows, year) });
  } catch (error) {
    if (/danh sách|nhập tên đơn hàng|năm danh sách/i.test(error.message)) return res.status(400).json({ error: error.message });
    next(error);
  }
});

router.post('/import', (req, res, next) => {
  upload.single('file')(req, res, async error => {
    if (error) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'File Excel vượt quá giới hạn 10 MB' : error.message });
    }
    if (!req.file) return res.status(400).json({ error: 'Vui lòng chọn file Excel .xlsx để nhập' });
    try {
      const year = normalizeYear(req.body?.year);
      const importedRows = await parseWorkbook(req.file.buffer);
      res.json({ year, rows: replaceRows(importedRows, year), imported: importedRows.length });
    } catch (importError) {
      if (importError instanceof Error && importError.message === 'Năm danh sách không hợp lệ') return res.status(400).json({ error: importError.message });
      if (importError instanceof Error && !importError.code) return res.status(400).json({ error: importError.message });
      next(importError);
    }
  });
});

module.exports = router;
