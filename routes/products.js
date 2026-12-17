const express = require('express');
const multer = require('multer');
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const { prepare, transaction, UPLOADS_DIR } = require('../database/database');
const customerFolder = require('../lib/customerFolder');
const { generateProductLabelsPdf, generateProductLabelsPdfForIds, generateProductLabelsPdfForPoIds } = require('../lib/labelReport');
const { generateProductOrderReportXlsx } = require('../lib/productReport');
const { generateProductLabelsXlsx, generateProductLabelsXlsxForIds, generateProductLabelsXlsxForPoIds } = require('../lib/labelReportXlsx'); 
const { generateCustomerProductCodesXlsxForIds, generateCustomerProductCodesXlsxForPoIds } = require('../lib/customerProductCodesXlsx');
const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const okExt = /\.(xlsx|xls)$/i.test(file.originalname);
    if (!okExt) return cb(new Error('Chỉ chấp nhận file .xlsx hoặc .xls'));
    cb(null, true);
  }
});
const productImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.mimetype)) return cb(new Error('Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc GIF'));
    cb(null, true);
  }
});

// Cột Excel cố định cần đọc (theo chữ cái cột) -> tên field trong bảng products.
// order_id KHÔNG lấy từ Excel — luôn gán theo PO người dùng chọn lúc import.
// diameter_mm/height_mm KHÔNG đọc trực tiếp từ cột nào — tự tách từ chuỗi "size"
// (xem hàm parseSizeToDimensions bên dưới).
const COLUMN_MAP = [
  ['G', 'product_code'],
  ['M', 'size'],
  ['S', 'weight'],
  ['X', 'wick'],
  ['Y', 'color'],
  ['AB', 'fragrance']
];
const NUMERIC_FIELDS = new Set(['weight']);

function colLetterToIndex(letter) {
  let n = 0;
  for (const ch of letter) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}
const COLUMN_INDEXES = COLUMN_MAP.map(([letter, field]) => [colLetterToIndex(letter), field]);

// Tách đường kính + chiều cao từ chuỗi size, hỗ trợ 2 định dạng:
//   - "1000x90xH10mm"  -> đường kính = số đầu tiên (1000), chiều cao = số sau chữ H (10), đơn vị mm (không đổi).
//   - "D8x10cm"        -> đường kính = số sau chữ D/Ø (8), chiều cao = số sau dấu x khi không có H (10),
//                          đơn vị cm -> tự nhân 10 để đổi ra mm: diameter_mm=80, height_mm=100.
// Số ở giữa không thuộc 2 vị trí trên (nếu có) không map vào field nào cả.
function parseSizeToDimensions(size) {
  if (!size) return { diameter_mm: null, height_mm: null };
  const str = String(size).trim();

  // Đơn vị: có hậu tố "cm" (và không phải "mm") ở cuối chuỗi -> nhân 10 để ra mm.
  // Không ghi đơn vị hoặc hậu tố "mm" -> coi như đã là mm, giữ nguyên.
  const isCm = /cm\s*$/i.test(str) && !/mm\s*$/i.test(str);
  const factor = isCm ? 10 : 1;

  // Đường kính: ưu tiên số ngay sau chữ D hoặc Ø ở ĐẦU chuỗi (VD "D8x10cm" -> 8);
  // nếu không có tiền tố này thì lấy số đầu tiên trong chuỗi (VD "1000x90xH10mm" -> 1000).
  const dPrefixMatch = str.match(/^\s*[DØ]\s*(\d+(?:[.,]\d+)?)/i);
  const leadMatch = str.match(/^\s*(\d+(?:[.,]\d+)?)/);
  const diameterRaw = dPrefixMatch ? dPrefixMatch[1] : (leadMatch ? leadMatch[1] : null);

  // Chiều cao: ưu tiên số ngay sau chữ H (VD "H10mm" -> 10);
  // nếu không có chữ H thì lấy số ngay sau dấu x đầu tiên (VD "D8x10cm" -> 10).
  const hPrefixMatch = str.match(/H\s*(\d+(?:[.,]\d+)?)/i);
  const xMatch = str.match(/[xX×]\s*(\d+(?:[.,]\d+)?)/);
  const heightRaw = hPrefixMatch ? hPrefixMatch[1] : (xMatch ? xMatch[1] : null);

  return {
    diameter_mm: diameterRaw !== null ? Number(diameterRaw.replace(',', '.')) * factor : null,
    height_mm: heightRaw !== null ? Number(heightRaw.replace(',', '.')) * factor : null
  };
}

function cellToValue(cell, isNumeric) {
  if (cell === null || cell === undefined) return null;
  let v = cell;
  if (typeof v === 'object') {
    if (v instanceof Date) return isNumeric ? null : v.toLocaleDateString('vi-VN');
    // exceljs có thể trả về nhiều dạng khác nhau tùy cách ô được định dạng trong Excel:
    // - { text }, { result }  : công thức
    // - { richText: [...] }   : text có nhiều định dạng (rich text) trong cùng 1 ô — rất hay gặp
    //   khi dữ liệu được copy/paste từ nguồn khác vào, và đây chính là lý do các cột text
    //   (VD: color) có thể bị đọc ra rỗng nếu không xử lý riêng trường hợp này.
    if (Array.isArray(v.richText)) {
      v = v.richText.map(rt => rt.text ?? '').join('');
    } else {
      v = v.text ?? v.result ?? v.hyperlink ?? '';
    }
  }
  const str = String(v).trim();
  if (str === '') return null;
  if (isNumeric) {
    const n = Number(str.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return str;
}

function withLegacy(row) {
  if (!row) return row;
  return {
    ...row,
    Id: row.id,
    Order_Id: row.order_id,
    Product_Code: row.product_code,
    Customer_PO_Code: row.customer_po_code,
    Customer_Code: row.customer_code,
    Size: row.size,
    Weight: row.weight,
    Wick: row.wick,
    Color: row.color,
    Fragrance: row.fragrance,
    Diameter: row.diameter_mm,
    Height: row.height_mm,
    Notes: row.notes
  };
}

function getProduct(id) {
  const row = prepare(`
    SELECT p.*, po.po_number AS po_number, po.po_date AS po_date,
      po.due_date AS due_date, po.owner AS po_owner, po.note AS po_note,
      c.name AS customer_name,
      pod.source_file, pod.source_row, pod.main_category, pod.category, pod.description,
      pod.container_process, pod.container_color, pod.order_quantity, pod.retail_pack_ratio,
      pod.unit_quantity, pod.individual_wax_weight_g, pod.fragrance_net_ml,
      pod.total_wax_weight_kg, pod.wax_material, pod.wax_type, pod.wick_count,
      pod.lid_process, pod.fragrance_name, pod.fragrance_code, pod.fragrance_company,
      pod.fragrance_ratio, pod.quality_requirement, pod.inspection_type,
      pod.inspection_requirement, pod.test_requirement, pod.sample_requirement,
      pod.salesperson, pod.tracking_person, pod.packaging_detail, pod.outer_barcode,
      pod.outer_pack_ratio, pod.inner_barcode, pod.retail_barcode, pod.sub_product_code
    FROM products p
    JOIN purchase_orders po ON po.id = p.order_id
    JOIN customers c ON c.id = po.customer_id
    LEFT JOIN product_order_details pod ON pod.product_id = p.id
    WHERE p.id = ?
  `).get(id);
  return withLegacy(row);
}

router.get('/', (req, res, next) => {
  try {
    let sql = `
      SELECT p.*, po.po_number AS po_number, c.name AS customer_name,
        pod.order_quantity, pod.unit_quantity, pod.individual_wax_weight_g,
        pod.wick_count, pod.fragrance_name, pod.fragrance_code,
        pod.quality_requirement, pod.inspection_type, pod.test_requirement,
        pod.sample_requirement, pod.salesperson, pod.tracking_person,
        pod.packaging_detail,
        CASE WHEN EXISTS (
          SELECT 1 FROM burn_tests bt
          WHERE bt.purchase_order_id = p.order_id
            AND lower(bt.product_code) = lower(p.product_code)
        ) OR EXISTS (
          SELECT 1 FROM sample_burn_tests st
          WHERE st.purchase_order_id = p.order_id
            AND lower(st.product_code) = lower(p.product_code)
        ) THEN 1 ELSE 0 END AS has_test,
        CASE WHEN EXISTS (
          SELECT 1 FROM burn_tests bt
          WHERE bt.purchase_order_id = p.order_id
            AND lower(bt.product_code) = lower(p.product_code)
        ) THEN 1 ELSE 0 END AS has_burn_test
      FROM products p
      JOIN purchase_orders po ON po.id = p.order_id
      JOIN customers c ON c.id = po.customer_id
      LEFT JOIN product_order_details pod ON pod.product_id = p.id
      WHERE 1=1
    `;
    const params = [];
    if (req.query.order_id) { sql += ' AND p.order_id = ?'; params.push(req.query.order_id); }
    if (req.query.product_code) { sql += ' AND p.product_code LIKE ?'; params.push(`%${req.query.product_code}%`); }
    sql += ' ORDER BY p.id DESC';
    const rows = prepare(sql).all(...params);
    res.json(rows.map(withLegacy));
  } catch (err) { next(err); }
});

router.get('/report/:orderId.xlsx', async (req, res, next) => {
  try { await generateProductOrderReportXlsx(res, req.params.orderId); }
  catch (err) { if (!res.headersSent) res.status(400).json({ error: err.message }); else next(err); }
});

router.get('/labels/selected.pdf', async (req, res, next) => {
  try {
    const ids = String(req.query.ids || '').split(',').map(v => Number(v)).filter(v => Number.isInteger(v) && v > 0);
    if (!ids.length) throw new Error('Chưa chọn sản phẩm để in tem');
    await generateProductLabelsPdfForIds(res, ids);
  } catch (err) { if (!res.headersSent) res.status(400).json({ error: err.message }); else next(err); }
});
router.get('/labels/selected.xlsx', async (req, res, next) => {
  try {
    const ids = String(req.query.ids || '').split(',').map(v => Number(v)).filter(v => Number.isInteger(v) && v > 0);
    if (!ids.length) throw new Error('Chưa chọn sản phẩm để in tem');
    await generateProductLabelsXlsxForIds(res, ids);
  } catch (err) { if (!res.headersSent) res.status(400).json({ error: err.message }); else next(err); }
});
router.get('/labels/customer-codes/selected.xlsx', async (req, res, next) => {
  try {
    const ids = String(req.query.ids || '').split(',').map(value => Number(value)).filter(id => Number.isInteger(id) && id > 0);
    await generateCustomerProductCodesXlsxForIds(res, ids);
  } catch (err) { if (!res.headersSent) res.status(400).json({ error: err.message }); else next(err); }
});
router.get('/labels/po.pdf', async (req, res, next) => {
  try {
    const poIds = String(req.query.po_ids || '').split(',').map(v => Number(v.trim())).filter(v => Number.isInteger(v) && v > 0);
    if (!poIds.length) throw new Error('Chưa chọn PO để in tem');
    await generateProductLabelsPdfForPoIds(res, poIds);
  } catch (err) { if (!res.headersSent) res.status(400).json({ error: err.message }); else next(err); }
});
router.get('/labels/po.xlsx', async (req, res, next) => {
  try {
    const poIds = String(req.query.po_ids || '').split(',').map(v => Number(v.trim())).filter(v => Number.isInteger(v) && v > 0);
    if (!poIds.length) throw new Error('Chưa chọn PO để in tem');
    await generateProductLabelsXlsxForPoIds(res, poIds);
  } catch (err) { if (!res.headersSent) res.status(400).json({ error: err.message }); else next(err); }
});
router.get('/labels/customer-codes/po.xlsx', async (req, res, next) => {
  try {
    const poIds = String(req.query.po_ids || '').split(',').map(value => Number(value.trim())).filter(id => Number.isInteger(id) && id > 0);
    await generateCustomerProductCodesXlsxForPoIds(res, poIds);
  } catch (err) { if (!res.headersSent) res.status(400).json({ error: err.message }); else next(err); }
});
router.get('/labels/:orderId.pdf', async (req, res, next) => {
  try { await generateProductLabelsPdf(res, req.params.orderId); }
  catch (err) { if (!res.headersSent) res.status(400).json({ error: err.message }); else next(err); }
});
router.get('/labels/:orderId.xlsx', async (req, res, next) => {
  try { await generateProductLabelsXlsx(res, req.params.orderId); }
  catch (err) { if (!res.headersSent) res.status(400).json({ error: err.message }); else next(err); }
});
router.get('/:id', (req, res, next) => {
  try {
    const row = getProduct(req.params.id);
    if (!row) return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });
    res.json(row);
  } catch (err) { next(err); }
});

function validatePayload(body, partial = false) {
  const p = {
    order_id: body.order_id !== undefined ? Number(body.order_id) : undefined,
    product_code: body.product_code !== undefined ? String(body.product_code ?? '').trim() : undefined,
    customer_po_code: body.customer_po_code !== undefined ? (String(body.customer_po_code ?? '').trim() || null) : undefined,
    customer_code: body.customer_code !== undefined ? (String(body.customer_code ?? '').trim() || null) : undefined,
    size: body.size !== undefined ? (body.size === '' ? null : String(body.size)) : undefined,
    weight: body.weight !== undefined ? body.weight : undefined,
    wick: body.wick !== undefined ? (body.wick === '' ? null : String(body.wick)) : undefined,
    color: body.color !== undefined ? (body.color === '' ? null : String(body.color)) : undefined,
    fragrance: body.fragrance !== undefined ? (body.fragrance === '' ? null : String(body.fragrance)) : undefined,
    // diameter_mm/height_mm KHÔNG nhận trực tiếp từ client nữa — luôn tự tách từ "size"
    // (xem parseSizeToDimensions), gán ngay sau khi validatePayload trả về ở POST/PUT bên dưới.
    notes: body.notes !== undefined ? (body.notes === '' ? null : String(body.notes)) : undefined
  };
  if (!partial) {
    if (!p.order_id || !p.product_code) throw new Error('order_id và product_code là bắt buộc');
  }
  if (p.weight !== undefined && p.weight !== null && p.weight !== '' && !Number.isFinite(Number(p.weight))) {
    throw new Error('weight phải là số');
  }
  if (p.weight !== undefined) p.weight = (p.weight === '' || p.weight === null) ? null : Number(p.weight);

  Object.keys(p).forEach(k => { if (p[k] === undefined) delete p[k]; });
  return p;
}

router.post('/', productImageUpload.single('image'), async (req, res, next) => {
  try {
    const p = validatePayload(req.body);
    const po = prepare('SELECT id FROM purchase_orders WHERE id = ?').get(p.order_id);
    if (!po) return res.status(400).json({ error: 'PO không tồn tại' });

    const dims = parseSizeToDimensions(p.size);

    const r = prepare(`INSERT INTO products
      (order_id, product_code, customer_po_code, customer_code, size, weight, wick, color, fragrance, diameter_mm, height_mm, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      p.order_id, p.product_code, p.customer_po_code ?? null, p.customer_code ?? null, p.size ?? null, p.weight ?? null, p.wick ?? null,
      p.color ?? null, p.fragrance ?? null, dims.diameter_mm, dims.height_mm, p.notes ?? null
    );
    if (req.file) await saveProductImage(Number(r.lastInsertRowid), req.file);
    res.status(201).json(getProduct(r.lastInsertRowid));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

async function saveProductImage(productId, file) {
  const buffer = await sharp(file.buffer)
    .rotate()
    .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
  const location = getProductImageLocation(productId);
  fs.mkdirSync(path.dirname(location.diskPath), { recursive: true });
  fs.writeFileSync(location.diskPath, buffer);
  prepare('UPDATE products SET image_url = ? WHERE id = ?').run(location.imageUrl, productId);
  if (location.previousUrl !== location.imageUrl) deleteProductImage(location.previousUrl);
}

function productImagePathParts(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;
  const relative = imageUrl.slice('/uploads/'.length);
  if (relative.includes('\\')) return;
  const parts = relative.split('/');
  if (parts.some(part => part === '.' || part === '..' || !/^[a-zA-Z0-9._-]+$/.test(part))) return;
  const isLegacyPath = parts.length === 2 && parts[0] === 'product-images';
  const isOrderProductPath = parts.length === 3 && parts[2] === 'product-image.jpg';
  const isCustomerProductPath = parts.length === 5 && parts[0] === 'burn_test' && parts[4] === 'product-image.jpg';
  return isLegacyPath || isOrderProductPath || isCustomerProductPath ? parts : undefined;
}

function deleteProductImage(imageUrl) {
  const parts = productImagePathParts(imageUrl);
  if (!parts) return;
  // Ảnh còn được mã hàng khác dùng thì giữ lại.
  if (prepare('SELECT id FROM products WHERE image_url = ? LIMIT 1').get(imageUrl)) return;
  try {
    fs.unlinkSync(path.join(UPLOADS_DIR, ...parts));
    for (let dir = path.dirname(path.join(UPLOADS_DIR, ...parts)); dir.startsWith(path.resolve(UPLOADS_DIR) + path.sep); dir = path.dirname(dir)) {
      try { fs.rmdirSync(dir); } catch (_) { break; }
    }
  }
  catch (err) { if (err.code !== 'ENOENT') console.warn('Không xóa được ảnh sản phẩm:', err.message); }
}

function sanitizeProductImagePart(value) {
  const safe = String(value ?? '').trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!safe || safe === '.' || safe === '..') throw new Error('Tên đơn hàng hoặc mã sản phẩm không hợp lệ để lưu ảnh');
  return safe;
}

function getProductImageLocation(productId) {
  const product = prepare(`SELECT p.product_code, p.image_url, po.po_number, c.name AS customer_name
    FROM products p JOIN purchase_orders po ON po.id = p.order_id
    LEFT JOIN customers c ON c.id = po.customer_id WHERE p.id = ?`).get(productId);
  if (!product) throw new Error('Không tìm thấy sản phẩm để lưu ảnh');
  const orderFolder = sanitizeProductImagePart(product.po_number);
  const productFolder = sanitizeProductImagePart(product.product_code);
  const relativePath = `burn_test/${customerFolder(product.customer_name)}/${orderFolder}/${productFolder}/product-image.jpg`;
  return {
    previousUrl: product.image_url,
    imageUrl: `/uploads/${relativePath}`,
    diskPath: path.join(UPLOADS_DIR, ...relativePath.split('/'))
  };
}

function moveProductImageToCurrentFolder(productId, imageUrl) {
  if (!imageUrl) return;
  const location = getProductImageLocation(productId);
  if (imageUrl === location.imageUrl) return;
  const parts = productImagePathParts(imageUrl);
  if (!parts) return;
  const oldDiskPath = path.join(UPLOADS_DIR, ...parts);
  if (!fs.existsSync(oldDiskPath)) return;
  fs.mkdirSync(path.dirname(location.diskPath), { recursive: true });
  fs.copyFileSync(oldDiskPath, location.diskPath);
  prepare('UPDATE products SET image_url = ? WHERE id = ?').run(location.imageUrl, productId);
  deleteProductImage(imageUrl);
}

function migrateLegacyProductImages() {
  const products = prepare(`SELECT id, image_url FROM products
    WHERE image_url IS NOT NULL`).all();
  for (const product of products) {
    try { moveProductImageToCurrentFolder(Number(product.id), product.image_url); }
    catch (err) { console.warn(`Không chuyển được ảnh sản phẩm #${product.id}:`, err.message); }
  }
}
migrateLegacyProductImages();

router.put('/:id', productImageUpload.single('image'), async (req, res, next) => {
  try {
    const existing = prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });

    const p = validatePayload(req.body, true);
    const merged = { ...existing, ...p };
    // size đổi (hoặc giữ nguyên) -> luôn tính lại diameter_mm/height_mm theo size mới nhất.
    const dims = parseSizeToDimensions(merged.size);
    merged.diameter_mm = dims.diameter_mm;
    merged.height_mm = dims.height_mm;

    if (p.order_id) {
      const po = prepare('SELECT id FROM purchase_orders WHERE id = ?').get(p.order_id);
      if (!po) return res.status(400).json({ error: 'PO không tồn tại' });
    }

    prepare(`UPDATE products SET order_id=?, product_code=?, customer_po_code=?, customer_code=?, size=?, weight=?, wick=?, color=?,
      fragrance=?, diameter_mm=?, height_mm=?, notes=? WHERE id=?`).run(
      merged.order_id, merged.product_code, merged.customer_po_code, merged.customer_code, merged.size, merged.weight, merged.wick, merged.color,
      merged.fragrance, merged.diameter_mm, merged.height_mm, merged.notes, req.params.id
    );
    if (req.file) await saveProductImage(Number(req.params.id), req.file);
    else if (req.body.remove_image === '1' && existing.image_url) {
      prepare('UPDATE products SET image_url = NULL WHERE id = ?').run(req.params.id);
      deleteProductImage(existing.image_url);
    } else moveProductImageToCurrentFolder(Number(req.params.id), existing.image_url);
    res.json(getProduct(req.params.id));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = prepare('SELECT image_url FROM products WHERE id = ?').get(req.params.id);
    const r = prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });
    deleteProductImage(existing?.image_url);
    res.status(204).send();
  } catch (err) { next(err); }
});

router.post('/copy', async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body.product_ids)
      ? [...new Set(req.body.product_ids.map(Number).filter(Number.isInteger))]
      : [];
    if (!ids.length) return res.status(400).json({ error: 'Chưa chọn mã hàng để sao chép' });

    let targetPoId = Number(req.body.target_po_id || 0);
    let targetCustomerId = Number(req.body.customer_id || req.body.cus_id || 0);
    const targetPoNumber = String(req.body.po_number || '').trim();

    if (!targetPoId) {
      if (!targetCustomerId || !targetPoNumber) {
        return res.status(400).json({ error: 'Chọn PO đích hoặc nhập khách hàng và PO mới' });
      }
      const customer = prepare('SELECT id FROM customers WHERE id=?').get(targetCustomerId);
      if (!customer) return res.status(400).json({ error: 'Khách hàng đích không tồn tại' });
      const existingPo = prepare('SELECT id FROM purchase_orders WHERE customer_id=? AND po_number=?')
        .get(targetCustomerId, targetPoNumber);
      if (existingPo) targetPoId = Number(existingPo.id);
      else {
        const createdPo = prepare('INSERT INTO purchase_orders (customer_id, po_number) VALUES (?, ?)')
          .run(targetCustomerId, targetPoNumber);
        targetPoId = Number(createdPo.lastInsertRowid);
      }
    }

    const targetPo = prepare(`SELECT po.id, po.po_number, c.name AS customer_name
      FROM purchase_orders po JOIN customers c ON c.id=po.customer_id WHERE po.id=?`).get(targetPoId);
    if (!targetPo) return res.status(400).json({ error: 'PO đích không tồn tại' });

    const placeholders = ids.map(() => '?').join(',');
    const sources = prepare(`SELECT p.*, po.po_number AS source_po_number
      FROM products p JOIN purchase_orders po ON po.id=p.order_id
      WHERE p.id IN (${placeholders}) ORDER BY p.id`).all(...ids);
    if (!sources.length) return res.status(400).json({ error: 'Không tìm thấy mã hàng nguồn' });

    const insertedIds = [];
    const skipped = [];
    const imageJobs = [];
    transaction(() => {
      const exists = prepare('SELECT id FROM products WHERE order_id=? AND lower(product_code)=lower(?)');
      const insert = prepare(`INSERT INTO products
        (order_id, product_code, customer_po_code, customer_code, size, weight, wick, color, fragrance,
         diameter_mm, height_mm, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const source of sources) {
        const code = String(source.product_code || '').trim();
        if (!code) continue;
        if (exists.get(targetPoId, code)) {
          skipped.push({ id: Number(source.id), product_code: code, reason: 'Mã hàng đã tồn tại trong PO đích' });
          continue;
        }
        const dims = parseSizeToDimensions(source.size);
        const r = insert.run(
          targetPoId, code, source.customer_po_code, source.customer_code, source.size,
          source.weight, source.wick, source.color, source.fragrance,
          dims.diameter_mm, dims.height_mm, source.notes
        );
        const newId = Number(r.lastInsertRowid);
        insertedIds.push(newId);
        if (source.image_url) imageJobs.push({ sourceUrl: source.image_url, productId: newId });
      }
      prepare('INSERT INTO audit_logs(action,detail) VALUES(?,?)').run(
        'PRODUCT_COPY',
        `${sources.length} mã từ PO nguồn tới ${targetPo.po_number} | target_po_id=${targetPoId}`
      );
    });

    const imageErrors = [];
    for (const job of imageJobs) {
      try {
        const parts = productImagePathParts(job.sourceUrl);
        if (!parts) continue;
        const sourcePath = path.join(UPLOADS_DIR, ...parts);
        if (!fs.existsSync(sourcePath)) continue;
        const buffer = fs.readFileSync(sourcePath);
        await saveProductImage(job.productId, { buffer });
      } catch (err) {
        imageErrors.push(job.productId);
      }
    }

    res.status(201).json({
      ok: true,
      target_po_id: targetPoId,
      target_po: targetPo,
      copied: insertedIds.length,
      copied_ids: insertedIds,
      skipped,
      image_errors: imageErrors
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------- Import từ file Excel ----------
// Import tự động từ Excel theo cột cố định:
// A = Tên khách hàng, B = Tên đơn hàng/PO, E = mã PO khách, H = mã khách hàng,
// I ưu tiên mã hàng, G dùng dự phòng,
// M = Size, S = Weight, X = Wick, Y = Color, AB = Fragrance.
// Nếu khách hàng hoặc PO chưa tồn tại -> tự tạo; PO có sẵn sẽ được cập nhật từ các trường import.
// Mã hàng đã tồn tại trong PO sẽ được cập nhật thay vì tạo bản ghi trùng.
const AUTO_IMPORT_COLUMN_MAP = [
  ['A', 'customer_name'],
  ['B', 'po_number'],
  ['C', 'po_date_excel'],
  ['D', 'due_date_excel'],
  ['E', 'customer_po_code'],
  ['H', 'customer_code'],
  ['I', 'sub_product_code'],
  ['J', 'main_category'],
  ['K', 'category'],
  ['L', 'description'],
  ['M', 'size'],
  ['N', 'container_process'],
  ['O', 'container_color'],
  ['P', 'order_quantity'],
  ['Q', 'retail_pack_ratio'],
  ['R', 'unit_quantity'],
  ['S', 'weight'],
  ['T', 'fragrance_net_ml'],
  ['U', 'total_wax_weight_kg'],
  ['V', 'wax_material'],
  ['W', 'wax_type'],
  ['X', 'wick_count'],
  ['Y', 'color'],
  ['Z', 'lid_process'],
  ['AA', 'fragrance_name'],
  ['AB', 'fragrance_code'],
  ['AC', 'fragrance_company'],
  ['AD', 'fragrance_ratio'],
  ['AE', 'quality_requirement'],
  ['AF', 'inspection_type'],
  ['AG', 'inspection_requirement'],
  ['AH', 'test_requirement'],
  ['AI', 'sample_requirement'],
  ['AJ', 'salesperson'],
  ['AK', 'note'],
  ['AL', 'packaging_detail'],
  ['AM', 'tracking_person'],
  ['AN', 'outer_barcode'],
  ['AO', 'outer_pack_ratio'],
  ['AP', 'inner_barcode'],
  ['AQ', 'retail_barcode']
];
const AUTO_IMPORT_INDEXES = AUTO_IMPORT_COLUMN_MAP.map(([letter, field]) => [colLetterToIndex(letter), field]);

const AUTO_IMPORT_HEADER_ALIASES = {
  customer_name: ['customer', 'customer_name', 'ten_khach_hang', 'khach_hang', 'buyer', '客户名称'],
  po_number: ['po', 'po_number', 'ten_don_hang', 'don_hang', 'order', 'order_number', '订单号码'],
  po_date_excel: ['po_date', 'ngay_dat', '下单日期'],
  due_date_excel: ['due_date', 'ngay_giao', '交货日期'],
  customer_po_code: ['customer_po_code', 'ma_po_khach', 'po_khach', 'customer_po', '客户订单号码'],
  customer_code: ['customer_code', 'ma_khach_hang', 'ma_code_khach', 'customer_sku', '客号'],
  product_code: ['product_code', 'ma_hang', 'ma_sp', 'item_code', 'style', 'style_code', 'sku', '货号'],
  sub_product_code: ['sub_product_code', '子货号'],
  main_category: ['main_category', 'zhukaoibie', '主类别'],
  category: ['category', '分类别'],
  description: ['description', '描述'],
  size: ['size', 'kich_thuoc', 'quy_cach', '容器尺寸(CM)', '容器尺寸'],
  container_process: ['container_process', '容器工艺'],
  container_color: ['container_color', '容器颜色及色卡号'],
  order_quantity: ['order_quantity', '订单数量'],
  retail_pack_ratio: ['retail_pack_ratio', '零售包装率'],
  unit_quantity: ['unit_quantity', '单个数量'],
  weight: ['weight', 'trong_luong', 'gram', 'g', '单个蜡重g'],
  fragrance_net_ml: ['fragrance_net_ml', '香薰净含量ml'],
  total_wax_weight_kg: ['total_wax_weight_kg', '订单蜡总重量（kg）'],
  wax_material: ['wax_material', '蜡材'],
  wax_type: ['wax_type', '实/泡蜡'],
  wick_count: ['wick_count', '灯芯数量'],
  wick: ['wick', 'bac', 'bấc'],
  color: ['color', 'mau', 'mau_sac', '蜡颜色'],
  lid_process: ['lid_process', '盖子工艺'],
  fragrance_name: ['fragrance_name', '香精名称'],
  fragrance_code: ['fragrance_code', '香精编号'],
  fragrance_company: ['fragrance_company', '香精公司'],
  fragrance_ratio: ['fragrance_ratio', '香精比例'],
  quality_requirement: ['quality_requirement', '质量要求'],
  inspection_type: ['inspection_type', '验货类型'],
  inspection_requirement: ['inspection_requirement', '验货要求'],
  test_requirement: ['test_requirement', '测试要求'],
  sample_requirement: ['sample_requirement', '留样要求'],
  salesperson: ['salesperson', '业务员'],
  note: ['note', '备注'],
  packaging_detail: ['packaging_detail', '包装详细说明'],
  tracking_person: ['tracking_person', '跟单'],
  outer_barcode: ['outer_barcode', '外箱条形码'],
  outer_pack_ratio: ['outer_pack_ratio', '外箱包装率'],
  inner_barcode: ['inner_barcode', '内盒条形码'],
  retail_barcode: ['retail_barcode', '零售条形码'],
  fragrance: ['fragrance', 'huong', 'huong_thom', 'scent', 'aroma', '香精名称']
};

function normalizeImportHeader(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function findAutoImportColumns(sheet) {
  const firstRow = sheet.getRow(1);
  const headerText = new Set();
  firstRow.eachCell({ includeEmpty: false }, cell => {
    headerText.add(String(cellToValue(cell.value) || '').replace(/\s+/g, ' ').trim());
  });
  if ([...headerText].some(header => /客户名称|订单号码|货号|容器尺寸/.test(header))) {
    const indexes = Object.fromEntries(
      AUTO_IMPORT_COLUMN_MAP.map(([letter, field]) => [field, colLetterToIndex(letter)])
    );
    indexes.product_code = colLetterToIndex('G');
    return {
      rowNumber: 1,
      indexes
    };
  }
  for (let rowNumber = 1; rowNumber <= Math.min(20, sheet.rowCount); rowNumber++) {
    const row = sheet.getRow(rowNumber);
    const headers = new Map();
    const rawHeaders = new Map();
    row.eachCell({ includeEmpty: false }, (cell, colIndex) => {
      headers.set(normalizeImportHeader(cellToValue(cell.value)), colIndex);
      rawHeaders.set(String(cellToValue(cell.value) || '').trim(), colIndex);
    });

    const result = {};
    for (const [field, aliases] of Object.entries(AUTO_IMPORT_HEADER_ALIASES)) {
      for (const alias of aliases) {
        const normalizedAlias = normalizeImportHeader(alias);
        if (headers.has(normalizedAlias)) {
          result[field] = headers.get(normalizedAlias);
          break;
        }
        if (rawHeaders.has(alias)) {
          result[field] = rawHeaders.get(alias);
          break;
        }
      }
    }

    if (result.customer_name || result.po_number || result.product_code) {
      for (const [letter, field] of AUTO_IMPORT_COLUMN_MAP) {
        if (!result[field]) result[field] = colLetterToIndex(letter);
      }
      if (!result.product_code) {
        const iIndex = colLetterToIndex('I');
        if (headers.has(normalizeImportHeader('I')) || headers.has(normalizeImportHeader('Mã hàng'))) result.product_code = iIndex;
      }
      return { rowNumber, indexes: result };
    }
  }

  const result = Object.fromEntries(AUTO_IMPORT_COLUMN_MAP.map(([letter, field]) => [field, colLetterToIndex(letter)]));
  result.product_code = null;
  return { rowNumber: 1, indexes: result };
}

function excelSerialToDate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  }
  if (value && typeof value === 'object') {
    return excelSerialToDate(value.result ?? value.text ?? null);
  }
  const text = String(value ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
  }
  const serial = Number(text);
  if (!Number.isFinite(serial) || serial < 20000 || serial > 80000) return null;
  const date = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function positiveNumber(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const n = Number(raw.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function sqliteParam(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'object') {
    if (typeof value.text === 'string') return value.text;
    if (typeof value.result === 'string') return value.result;
    if (typeof value.result === 'number') return value.result;
  }
  return String(value);
}

router.post('/import', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Thiếu file Excel' });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(req.file.buffer);
    const sheet = wb.worksheets[0];
    if (!sheet) return res.status(400).json({ error: 'File Excel không có sheet nào' });

    const imagesByRow = new Map();
    for (const image of sheet.getImages()) {
      const anchor = image.range?.tl;
      const column = Math.floor(anchor?.nativeCol ?? -1);
      const rowNumber = Math.floor(anchor?.nativeRow ?? -1) + 1;
      if (column !== 5 || rowNumber < 1) continue;
      const media = wb.model.media[image.imageId];
      if (media?.buffer) imagesByRow.set(rowNumber, media);
    }

    const importLayout = findAutoImportColumns(sheet);
    const rows = [];
    const skipped = [];
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber <= importLayout.rowNumber) return; // dòng tiêu đề hoặc dòng trống phía trên tiêu đề
      const rec = {};
      for (const [field, colIndex] of Object.entries(importLayout.indexes)) {
        if (field !== 'product_code') {
          const isNumeric = ['weight','order_quantity','retail_pack_ratio','unit_quantity','fragrance_net_ml','total_wax_weight_kg','wick_count','outer_pack_ratio'].includes(field);
          const value = row.getCell(colIndex).value;
          rec[field] = field === 'po_date_excel' || field === 'due_date_excel'
            ? value
            : cellToValue(value, isNumeric);
        }
      }
      // For supplier order files, G (货号) is the item code and I (子货号) may be "/".
      // Keep I as a sub-code only; fall back to G if no mapped header is available.
      const gIndex = colLetterToIndex('G');
      const iIndex = colLetterToIndex('I');
      rec.product_code =
        cellToValue(row.getCell(importLayout.indexes.product_code || gIndex).value)
        ?? cellToValue(row.getCell(gIndex).value)
        ?? (String(cellToValue(row.getCell(iIndex).value) || '').trim() === '/'
          ? null
          : cellToValue(row.getCell(iIndex).value));
      rec.po_date = excelSerialToDate(rec.po_date_excel);
      rec.due_date = excelSerialToDate(rec.due_date_excel);
      if (!rec.customer_name || !rec.po_number || !rec.product_code) {
        skipped.push({ row: rowNumber, reason: 'Thiếu tên khách hàng, tên đơn hàng/PO hoặc mã hàng' });
        return;
      }
      const dims = parseSizeToDimensions(rec.size);
      rec.diameter_mm = dims.diameter_mm;
      rec.height_mm = dims.height_mm;
      rows.push({ ...rec, rowNumber, image: imagesByRow.get(rowNumber) || null });
    });

    if (!rows.length) {
      return res.status(400).json({ error: 'Không tìm thấy dòng dữ liệu hợp lệ. Cần có A=khách hàng, B=đơn hàng/PO và mã hàng ở cột I hoặc G.' });
    }

    if (req.query.preview === '1') {
      const previewRows = rows.map(rec => {
        const customer = prepare('SELECT id FROM customers WHERE name = ?').get(rec.customer_name.trim());
        const po = customer
          ? prepare('SELECT id FROM purchase_orders WHERE customer_id = ? AND po_number = ?').get(customer.id, rec.po_number.trim())
          : null;
        const product = po
          ? prepare('SELECT id FROM products WHERE order_id = ? AND lower(product_code) = lower(?)').get(po.id, rec.product_code.trim())
          : null;
        return {
          row: rec.rowNumber,
          customer_name: rec.customer_name,
          po_number: rec.po_number,
          po_date: rec.po_date,
          due_date: rec.due_date,
          product_code: rec.product_code,
          sub_product_code: rec.sub_product_code,
          customer_po_code: rec.customer_po_code,
          customer_code: rec.customer_code,
          size: rec.size,
          weight: rec.weight,
          color: rec.color,
          fragrance: rec.fragrance_name || rec.fragrance,
          action: product ? 'UPDATE_EXISTING' : 'CREATE',
          will_create_customer: !customer,
          will_create_po: !po,
          will_update_po: Boolean(po)
        };
      });
      const updatePoCount = new Set(
        previewRows.filter(row => row.will_update_po)
          .map(row => `${row.customer_name.trim()}\u0000${row.po_number.trim()}`)
      ).size;
      return res.json({
        preview: true,
        row_count: previewRows.length,
        create_count: previewRows.filter(row => row.action === 'CREATE').length,
        update_count: previewRows.filter(row => row.action === 'UPDATE_EXISTING').length,
        create_customer_count: previewRows.filter(row => row.will_create_customer).length,
        create_po_count: previewRows.filter(row => row.will_create_po).length,
        update_po_count: updatePoCount,
        rows: previewRows,
        skipped_rows: skipped
      });
    }

    let createdCustomers = 0;
    let createdPOs = 0;
    let imported = 0;
    let existing = 0;
    let updated = 0;
    const updatedPoIds = new Set();
    const productImageJobs = [];

    transaction(() => {
      const getCustomer = prepare('SELECT id FROM customers WHERE name = ?');
      const insertCustomer = prepare('INSERT INTO customers (name) VALUES (?)');
      const getPO = prepare('SELECT id FROM purchase_orders WHERE customer_id = ? AND po_number = ?');
      const insertPO = prepare(`INSERT INTO purchase_orders
        (customer_id, po_number, po_date, due_date, owner, note)
        VALUES (?, ?, ?, ?, ?, ?)`);
      const updatePO = prepare(`UPDATE purchase_orders SET
        po_date = COALESCE(?, po_date),
        due_date = COALESCE(?, due_date),
        owner = COALESCE(?, owner),
        note = COALESCE(?, note)
        WHERE id = ?`);
      const getProduct = prepare('SELECT id FROM products WHERE order_id = ? AND lower(product_code) = lower(?)');
      const insertProduct = prepare(`INSERT INTO products
        (order_id, product_code, customer_po_code, customer_code, size, weight, wick, color, fragrance, diameter_mm, height_mm)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      const updateImportedProduct = prepare(`UPDATE products
        SET customer_po_code = COALESCE(?, customer_po_code),
            customer_code = COALESCE(?, customer_code),
            size = COALESCE(?, size),
            weight = COALESCE(?, weight),
            wick = COALESCE(?, wick),
            color = COALESCE(?, color),
            fragrance = COALESCE(?, fragrance),
            diameter_mm = COALESCE(?, diameter_mm),
            height_mm = COALESCE(?, height_mm)
        WHERE id = ?`);
      const upsertDetail = prepare(`INSERT INTO product_order_details (
        product_id, source_file, source_row, main_category, category, description,
        container_process, container_color, order_quantity, retail_pack_ratio,
        unit_quantity, individual_wax_weight_g, fragrance_net_ml, total_wax_weight_kg,
        wax_material, wax_type, wick_count, lid_process, fragrance_name,
        fragrance_code, fragrance_company, fragrance_ratio, quality_requirement,
        inspection_type, inspection_requirement, test_requirement, sample_requirement,
        salesperson, tracking_person, packaging_detail, outer_barcode,
        outer_pack_ratio, inner_barcode, retail_barcode, sub_product_code, raw_json,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(product_id) DO UPDATE SET
        source_file=excluded.source_file, source_row=excluded.source_row,
        main_category=COALESCE(excluded.main_category, product_order_details.main_category),
        category=COALESCE(excluded.category, product_order_details.category),
        description=COALESCE(excluded.description, product_order_details.description),
        container_process=COALESCE(excluded.container_process, product_order_details.container_process),
        container_color=COALESCE(excluded.container_color, product_order_details.container_color),
        order_quantity=COALESCE(excluded.order_quantity, product_order_details.order_quantity),
        retail_pack_ratio=COALESCE(excluded.retail_pack_ratio, product_order_details.retail_pack_ratio),
        unit_quantity=COALESCE(excluded.unit_quantity, product_order_details.unit_quantity),
        individual_wax_weight_g=COALESCE(excluded.individual_wax_weight_g, product_order_details.individual_wax_weight_g),
        fragrance_net_ml=COALESCE(excluded.fragrance_net_ml, product_order_details.fragrance_net_ml),
        total_wax_weight_kg=COALESCE(excluded.total_wax_weight_kg, product_order_details.total_wax_weight_kg),
        wax_material=COALESCE(excluded.wax_material, product_order_details.wax_material),
        wax_type=COALESCE(excluded.wax_type, product_order_details.wax_type),
        wick_count=COALESCE(excluded.wick_count, product_order_details.wick_count),
        lid_process=COALESCE(excluded.lid_process, product_order_details.lid_process),
        fragrance_name=COALESCE(excluded.fragrance_name, product_order_details.fragrance_name),
        fragrance_code=COALESCE(excluded.fragrance_code, product_order_details.fragrance_code),
        fragrance_company=COALESCE(excluded.fragrance_company, product_order_details.fragrance_company),
        fragrance_ratio=COALESCE(excluded.fragrance_ratio, product_order_details.fragrance_ratio),
        quality_requirement=COALESCE(excluded.quality_requirement, product_order_details.quality_requirement),
        inspection_type=COALESCE(excluded.inspection_type, product_order_details.inspection_type),
        inspection_requirement=COALESCE(excluded.inspection_requirement, product_order_details.inspection_requirement),
        test_requirement=COALESCE(excluded.test_requirement, product_order_details.test_requirement),
        sample_requirement=COALESCE(excluded.sample_requirement, product_order_details.sample_requirement),
        salesperson=COALESCE(excluded.salesperson, product_order_details.salesperson),
        tracking_person=COALESCE(excluded.tracking_person, product_order_details.tracking_person),
        packaging_detail=COALESCE(excluded.packaging_detail, product_order_details.packaging_detail),
        outer_barcode=COALESCE(excluded.outer_barcode, product_order_details.outer_barcode),
        outer_pack_ratio=COALESCE(excluded.outer_pack_ratio, product_order_details.outer_pack_ratio),
        inner_barcode=COALESCE(excluded.inner_barcode, product_order_details.inner_barcode),
        retail_barcode=COALESCE(excluded.retail_barcode, product_order_details.retail_barcode),
        sub_product_code=COALESCE(excluded.sub_product_code, product_order_details.sub_product_code),
        raw_json=excluded.raw_json, updated_at=datetime('now')`);

      const customerIds = new Map();
      const poIds = new Map();
      const saveDetail = (productId, rec) => upsertDetail.run(...[
        productId,
        req.file.originalname,
        rec.rowNumber,
        rec.main_category,
        rec.category,
        rec.description,
        rec.container_process,
        rec.container_color,
        positiveNumber(rec.order_quantity),
        positiveNumber(rec.retail_pack_ratio),
        positiveNumber(rec.unit_quantity),
        positiveNumber(rec.weight),
        positiveNumber(rec.fragrance_net_ml),
        positiveNumber(rec.total_wax_weight_kg),
        rec.wax_material,
        rec.wax_type,
        rec.wick_count !== null && rec.wick_count !== undefined && String(rec.wick_count).trim() !== '' && Number.isInteger(Number(rec.wick_count))
          ? Number(rec.wick_count)
          : null,
        rec.lid_process,
        rec.fragrance_name,
        rec.fragrance_code || rec.fragrance,
        rec.fragrance_company,
        rec.fragrance_ratio,
        rec.quality_requirement,
        rec.inspection_type,
        rec.inspection_requirement,
        rec.test_requirement,
        rec.sample_requirement,
        rec.salesperson,
        rec.tracking_person,
        rec.packaging_detail,
        rec.outer_barcode,
        positiveNumber(rec.outer_pack_ratio),
        rec.inner_barcode,
        rec.retail_barcode,
        rec.sub_product_code,
        JSON.stringify(rec)
      ].map(sqliteParam));

      for (const rec of rows) {
        const customerKey = rec.customer_name.trim();
        const poKey = `${customerKey}\u0000${rec.po_number.trim()}`;

        let customerId = customerIds.get(customerKey);
        if (!customerId) {
          let customer = getCustomer.get(customerKey);
          if (!customer) {
            const r = insertCustomer.run(customerKey);
            customerId = Number(r.lastInsertRowid);
            createdCustomers++;
          } else {
            customerId = Number(customer.id);
          }
          customerIds.set(customerKey, customerId);
        }

        let orderId = poIds.get(poKey);
        if (!orderId) {
          let po = getPO.get(customerId, rec.po_number.trim());
          if (!po) {
            const r = insertPO.run(
              customerId,
              rec.po_number.trim(),
              rec.po_date,
              rec.due_date,
              rec.salesperson,
              rec.note
            );
            orderId = Number(r.lastInsertRowid);
            createdPOs++;
          } else {
            orderId = Number(po.id);
            updatedPoIds.add(orderId);
          }
          poIds.set(poKey, orderId);
        }

        updatePO.run(
          sqliteParam(rec.po_date),
          sqliteParam(rec.due_date),
          sqliteParam(rec.salesperson),
          sqliteParam(rec.note),
          orderId
        );

        const found = getProduct.get(orderId, rec.product_code.trim());
        if (found) {
          existing++;
          updated++;
          updateImportedProduct.run(
            sqliteParam(rec.customer_po_code),
            sqliteParam(rec.customer_code),
            sqliteParam(rec.size),
            sqliteParam(rec.weight),
            sqliteParam(rec.wick),
            sqliteParam(rec.color),
            sqliteParam(rec.fragrance_name || rec.fragrance),
            sqliteParam(rec.diameter_mm),
            sqliteParam(rec.height_mm),
            found.id
          );
          saveDetail(found.id, rec);
          if (rec.image) productImageJobs.push({ productId: Number(found.id), media: rec.image, rowNumber: rec.rowNumber });
          continue;
        }

        const inserted = insertProduct.run(
          orderId,
          rec.product_code.trim(),
          sqliteParam(rec.customer_po_code),
          sqliteParam(rec.customer_code),
          sqliteParam(rec.size),
          sqliteParam(rec.weight),
          sqliteParam(rec.wick),
          sqliteParam(rec.color),
          sqliteParam(rec.fragrance_name || rec.fragrance),
          sqliteParam(rec.diameter_mm),
          sqliteParam(rec.height_mm)
        );
        saveDetail(Number(inserted.lastInsertRowid), rec);
        if (rec.image) productImageJobs.push({ productId: Number(inserted.lastInsertRowid), media: rec.image, rowNumber: rec.rowNumber });
        imported++;
      }
    });

    let importedImages = 0;
    const imageErrors = [];
    for (const job of productImageJobs) {
      try {
        await saveProductImage(job.productId, { buffer: job.media.buffer });
        importedImages++;
      } catch (err) {
        console.warn(`Không import được ảnh sản phẩm ở dòng ${job.rowNumber}:`, err.message);
        imageErrors.push(job.rowNumber);
      }
    }

    res.status(201).json({
      imported,
      imported_images: importedImages,
      image_errors: imageErrors,
      existing,
      updated,
      updated_pos: updatedPoIds.size,
      created_customers: createdCustomers,
      created_pos: createdPOs,
      skipped_rows: skipped
    });
  } catch (err) { next(err); }
});

module.exports = router;
