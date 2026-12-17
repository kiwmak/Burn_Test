const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { safeImageExt } = require('../lib/imageExt');
const sharp = require('sharp');
const { prepare, transaction, UPLOADS_DIR } = require('../database/database');
const router = express.Router();

const clean = v => v == null ? '' : String(v).trim();
const sampleDir = path.join(UPLOADS_DIR, 'sample-tests');
fs.mkdirSync(sampleDir, { recursive: true });
function safeFolderPart(v, fallback='NA') {
  const x=clean(v).normalize('NFKC').replace(/[<>:"/\\|?*#%]+/g,'_').replace(/[\s]+/g,' ').trim().replace(/[. ]+$/g,'');
  return x.slice(0,100) || fallback;
}
function samplePhotoFolder(test) {
  const po=safeFolderPart(test?.po_number,'PO');
  const spec=safeFolderPart(test?.product_name || test?.size,'Quy_cach');
  const wick=safeFolderPart(test?.wick_spec,'Bac');
  const customer=safeFolderPart(test?.customer_name,'Khach_hang');
  const dir=path.join(sampleDir, customer, po, `${spec}_${wick}`);
  fs.mkdirSync(dir,{recursive:true});
  return dir;
}
// Đổi PO / quy cách / bấc: chuyển ảnh, video cũ sang thư mục mới để không bị tách làm hai nơi
function relocateSampleMedia(id){
  const test=getOne(id);
  if(!test || (!test.photos.length && !test.videos.length)) return;
  const folder=samplePhotoFolder(test);
  for(const [table,items] of [['sample_burn_test_photos',test.photos],['sample_burn_test_videos',test.videos]]){
    for(const item of items){
      const from=sampleDiskPath(item.file_name);
      const name=relativeSampleFile(folder,path.basename(from));
      const to=sampleDiskPath(name);
      if(name===item.file_name || !fs.existsSync(from) || fs.existsSync(to)) continue;
      try{
        fs.renameSync(from,to);
        prepare(`UPDATE ${table} SET file_name=?, file_url=? WHERE id=?`).run(name,`/uploads/sample-tests/${name}`,item.id);
      }catch(e){
        if(fs.existsSync(to) && !fs.existsSync(from)) fs.renameSync(to,from);
        console.warn('Không chuyển được file hàng mẫu:',e.message);
        continue;
      }
      // Xóa thư mục cũ nếu đã rỗng
      for(let dir=path.dirname(from); dir.startsWith(sampleDir+path.sep); dir=path.dirname(dir)){
        try{ fs.rmdirSync(dir); }catch(_e){ break; }
      }
    }
  }
}
function relativeSampleFile(folder, filename) { return path.relative(sampleDir, path.join(folder, filename)).split(path.sep).join('/'); }

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, sampleDir),
  filename: (_req, file, cb) => {
    const ext = safeImageExt(file.mimetype, file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2,8)}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 30 * 1024 * 1024 }, fileFilter: (_req,file,cb)=>{
  cb(null, /^image\/(jpeg|png|webp|jpg)$/i.test(file.mimetype));
}});

const videoFormats = {
  'video/mp4': { mimeType:'video/mp4', extension:'.mp4' },
  'video/x-m4v': { mimeType:'video/mp4', extension:'.mp4' },
  'video/webm': { mimeType:'video/webm', extension:'.webm' },
  'video/quicktime': { mimeType:'video/quicktime', extension:'.mov' }
};
const videoExtensions = {
  '.mp4': videoFormats['video/mp4'],
  '.m4v': videoFormats['video/mp4'],
  '.webm': videoFormats['video/webm'],
  '.mov': videoFormats['video/quicktime']
};
function sampleVideoFormat(file){
  const mimeType = String(file.mimetype || '').split(';', 1)[0].trim().toLowerCase();
  if(videoFormats[mimeType]) return videoFormats[mimeType];
  if(!mimeType || ['application/octet-stream','text/plain'].includes(mimeType)){
    return videoExtensions[path.extname(file.originalname || '').toLowerCase()] || null;
  }
  return null;
}
const videoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize:150 * 1024 * 1024 },
  fileFilter: (_req,file,cb) => sampleVideoFormat(file)
    ? cb(null,true)
    : cb(new Error('Chỉ chấp nhận video MP4, WEBM hoặc MOV'))
});
function handleSampleVideoUpload(req,res,next){
  videoUpload.single('file')(req,res,error => {
    if(!error) return next();
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    res.status(status).json({error:error.code === 'LIMIT_FILE_SIZE' ? 'Video vượt quá giới hạn 150 MB' : error.message});
  });
}

function getOne(id){
  const r=prepare(`SELECT s.*, c.name customer_name, po.po_number FROM sample_burn_tests s
    LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN purchase_orders po ON po.id=s.purchase_order_id WHERE s.id=?`).get(id);
  if(r){
    r.photos=prepare('SELECT * FROM sample_burn_test_photos WHERE sample_test_id=? ORDER BY slot').all(id);
    r.videos=prepare('SELECT * FROM sample_burn_test_videos WHERE sample_test_id=? ORDER BY created_at, id').all(id);
    r.cycles=prepare('SELECT * FROM sample_burn_cycles WHERE sample_test_id=? ORDER BY cycle_no, id').all(id);
  }
  return r;
}
function sampleDiskPath(fileName){
  return path.join(sampleDir, ...String(fileName).split('/'));
}

function parseDurationToSeconds(value){
  if(value == null || value === '') return 0;
  if(typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.round(value));
  const text = String(value).trim();
  if(!text) return 0;
  const normalized = text.replace(/,/g, '.').replace(/\s*giờ\s*/gi, ':').replace(/\s*phút\s*/gi, ':').replace(/\s*giây\s*/gi, '');
  const parts = normalized.split(':').map(p => Number(p));
  if(parts.length === 3 && parts.every(n => Number.isFinite(n))) {
    return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  if(parts.length === 2 && parts.every(n => Number.isFinite(n))) {
    return Math.max(0, parts[0] * 3600 + parts[1] * 60);
  }
  const asNumber = Number(normalized.replace(/[^\d.]/g, ''));
  if(Number.isFinite(asNumber)) return Math.max(0, Math.round(asNumber));
  return 0;
}

function normalizeSampleCycles(raw){
  const list=Array.isArray(raw) ? raw : [];
  return list.map((item,index)=>{
    const phase=String(item?.phase || item?.type || 'BURN').toUpperCase();
    if(phase !== 'BURN') return null;
    const cycleNo = Number(item?.cycle_no ?? item?.cycleNo ?? item?.cycle ?? (index + 1));
    const startAt = clean(item?.start_at ?? item?.startAt ?? item?.started_at ?? new Date().toISOString());
    const endAt = clean(item?.end_at ?? item?.endAt ?? item?.ended_at ?? startAt);
    const durationSeconds = Number(item?.duration_seconds ?? item?.durationSeconds ?? 0);
    return {
      cycle_no: Number.isFinite(cycleNo) ? cycleNo : index + 1,
      phase: 'BURN',
      start_at: startAt || new Date().toISOString(),
      end_at: endAt || startAt || new Date().toISOString(),
      duration_seconds: Number.isFinite(durationSeconds) ? Math.max(0, Math.round(durationSeconds)) : 0
    };
  }).filter(Boolean);
}

function saveSampleCycles(sampleTestId, rawCycles){
  const cycles = normalizeSampleCycles(rawCycles);
  prepare('DELETE FROM sample_burn_cycles WHERE sample_test_id=?').run(sampleTestId);
  if(!cycles.length){
    const start = clean(rawCycles?.[0]?.start_at ?? rawCycles?.[0]?.startAt ?? null);
    const end = clean(rawCycles?.[0]?.end_at ?? rawCycles?.[0]?.endAt ?? null);
    const duration = Number(rawCycles?.[0]?.duration_seconds ?? rawCycles?.[0]?.durationSeconds ?? 0);
    if(start || end || duration){
      const fallback = [{ cycle_no: 1, phase: 'BURN', start_at: start || new Date().toISOString(), end_at: end || start || new Date().toISOString(), duration_seconds: Math.max(0, Math.round(duration || 0)) }];
      fallback.forEach(c => prepare(`INSERT INTO sample_burn_cycles(sample_test_id, cycle_no, phase, start_at, end_at, duration_seconds) VALUES(?,?,?,?,?,?)`).run(sampleTestId, c.cycle_no, c.phase, c.start_at, c.end_at, c.duration_seconds));
    }
    return;
  }
  cycles.forEach(c => prepare(`INSERT INTO sample_burn_cycles(sample_test_id, cycle_no, phase, start_at, end_at, duration_seconds) VALUES(?,?,?,?,?,?)`).run(sampleTestId, c.cycle_no, c.phase, c.start_at, c.end_at, c.duration_seconds));
}
function applySampleTimerState(id, data){
  const sampleId = Number(id);
  if(!sampleId) return;
  const current = getOne(sampleId);
  if(!current) return;
  const isRunning = Number(data?.is_running ?? data?.running ?? current.is_running ?? 0) === 1;
  const currentPhase = String(data?.current_phase || data?.phase || current.current_phase || 'BURN').toUpperCase();
  const phaseStartedAt = isRunning
    ? clean(data?.phase_started_at || data?.phaseStartedAt || current.phase_started_at || new Date().toISOString())
    : null;
  const phaseElapsedSeconds = Number.isFinite(Number(data?.phase_elapsed_seconds ?? data?.phaseElapsedSeconds))
    ? Math.max(0, Number(data.phase_elapsed_seconds ?? data.phaseElapsedSeconds))
    : Math.max(0, Number(current.phase_elapsed_seconds || 0));
  const totalBurnSeconds = Number.isFinite(Number(data?.total_burn_seconds ?? data?.totalBurnSeconds))
    ? Number(data.total_burn_seconds ?? data.totalBurnSeconds)
    : parseDurationToSeconds(data?.total_burn_time ?? current.total_burn_time ?? current.burn_total_seconds ?? 0);
  prepare(`UPDATE sample_burn_tests SET
    is_running=?, current_phase=?, phase_started_at=?, phase_elapsed_seconds=?, burn_total_seconds=?, total_burn_time=?, last_saved_at=datetime('now')
    WHERE id=?`).run(
      isRunning ? 1 : 0,
      ['BURN','REST'].includes(currentPhase) ? currentPhase : 'BURN',
      phaseStartedAt || null,
      Math.round(phaseElapsedSeconds),
      Number.isFinite(totalBurnSeconds) ? Math.max(0, totalBurnSeconds) : 0,
      clean(data?.total_burn_time ?? current.total_burn_time ?? (Number.isFinite(totalBurnSeconds) ? (() => {
        const h = Math.floor(totalBurnSeconds / 3600);
        const m = Math.floor((totalBurnSeconds % 3600) / 60);
        const s = totalBurnSeconds % 60;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      })() : null)) || null,
      sampleId
    );
}
router.get('/refs',(req,res,next)=>{try{
  const customers=prepare('SELECT id, name FROM customers ORDER BY name').all();
  const purchase_orders=prepare(`SELECT po.id, po.customer_id, po.po_number, c.name AS customer_name
    FROM purchase_orders po JOIN customers c ON c.id=po.customer_id ORDER BY po.po_number`).all();
  res.json({customers, purchase_orders});
}catch(e){next(e)}});
router.get('/',(req,res,next)=>{try{
  let sql=`SELECT s.*, c.name customer_name, po.po_number,
    (SELECT COUNT(*) FROM sample_burn_test_photos p WHERE p.sample_test_id=s.id) photo_count,
    (SELECT p.file_url FROM sample_burn_test_photos p WHERE p.sample_test_id=s.id ORDER BY p.slot DESC, p.id DESC LIMIT 1) last_photo_url,
    (SELECT COUNT(*) FROM sample_burn_cycles cy WHERE cy.sample_test_id=s.id) cycle_count
    FROM sample_burn_tests s LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN purchase_orders po ON po.id=s.purchase_order_id WHERE 1=1`;
  const p=[];
  const results=String(req.query.result || '').split(',').map(value=>value.trim().toUpperCase()).filter(Boolean);
  if(results.length){
    sql+=` AND upper(coalesce(nullif(trim(s.test_result), ''), 'PENDING')) IN (${results.map(()=>'?').join(',')})`;
    p.push(...results);
  }
  if(req.query.q){sql+=' AND (s.product_code LIKE ? OR s.product_name LIKE ? OR c.name LIKE ? OR po.po_number LIKE ?)'; const q='%'+req.query.q+'%'; p.push(q,q,q,q)}
  sql+=' ORDER BY s.test_date DESC, s.id DESC';
  const rows=prepare(sql).all(...p); res.json(rows);
}catch(e){next(e)}});

// ============================================================
// XUẤT BÁO CÁO EXCEL (.xlsx)
// ============================================================
router.get('/:id/report.xlsx', async (req, res, next) => {
  try {
    const { buildSampleReportXlsx } = require('../lib/sampleReportXlsx');
    const buf = await buildSampleReportXlsx(Number(req.params.id));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`test-hang-mau-${req.params.id}.xlsx`)}`);
    res.send(Buffer.from(buf));
  } catch (e) { next(e); }
});

router.get('/:id/cycles',(req,res,next)=>{try{const id=Number(req.params.id); if(!getOne(id)) return res.status(404).json({error:'Không tìm thấy test hàng mẫu'}); const cycles=prepare('SELECT * FROM sample_burn_cycles WHERE sample_test_id=? ORDER BY cycle_no, id').all(id); res.json(cycles);}catch(e){next(e)}});

// ============================================================
// IN TEM cho nhiều mã hàng test đốt (PDF / XLSX)
// ============================================================
router.post('/labels.pdf', async (req, res, next) => {
  try {
    const { generateSampleLabelsPdf } = require('../lib/sampleLabelReport');
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if(!ids.length) return res.status(400).json({ error: 'Chưa chọn mã hàng để in tem' });
    const hint = ids.length === 1 ? `InTem_TestDot_${ids[0]}` : `InTem_TestDot_${ids.length}ma`;
    await generateSampleLabelsPdf(res, ids, hint);
  } catch (e) { next(e); }
});
router.post('/labels.xlsx', async (req, res, next) => {
  try {
    const { generateSampleLabelsXlsx } = require('../lib/sampleLabelReportXlsx');
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if(!ids.length) return res.status(400).json({ error: 'Chưa chọn mã hàng để in tem' });
    const hint = ids.length === 1 ? `Tem_TestDot_${ids[0]}` : `Tem_TestDot_${ids.length}ma`;
    await generateSampleLabelsXlsx(res, ids, hint);
  } catch (e) { next(e); }
});
router.patch('/:id/timer',(req,res,next)=>{try{
  const id=Number(req.params.id);
  if(!getOne(id)) return res.status(404).json({error:'Không tìm thấy test hàng mẫu'});
  applySampleTimerState(id, req.body || {});
  res.json(getOne(id));
}catch(e){next(e)}});
router.patch('/:id/customer-po',(req,res,next)=>{try{
  const id=Number(req.params.id);
  if(!Number.isInteger(id) || id<=0) return res.status(400).json({error:'Mã test không hợp lệ'});
  if(!getOne(id)) return res.status(404).json({error:'Không tìm thấy test hàng mẫu'});

  const customerId=Number(req.body?.customer_id);
  const purchaseOrderId=req.body?.purchase_order_id == null || req.body.purchase_order_id === '' ? null : Number(req.body.purchase_order_id);
  if(!Number.isInteger(customerId) || customerId<=0 || (purchaseOrderId !== null && (!Number.isInteger(purchaseOrderId) || purchaseOrderId<=0))){
    return res.status(400).json({error:'Vui lòng chọn khách hàng và đơn hàng hợp lệ'});
  }
  if(!prepare('SELECT id FROM customers WHERE id=?').get(customerId)){
    return res.status(400).json({error:'Không tìm thấy khách hàng'});
  }
  if(purchaseOrderId !== null && !prepare('SELECT id FROM purchase_orders WHERE id=? AND customer_id=?').get(purchaseOrderId,customerId)){
    return res.status(400).json({error:'Đơn hàng không thuộc khách hàng đã chọn'});
  }

  prepare(`UPDATE sample_burn_tests SET customer_id=?,purchase_order_id=?,updated_at=datetime('now') WHERE id=?`)
    .run(customerId,purchaseOrderId,id);
  relocateSampleMedia(id);
  res.json(getOne(id));
}catch(e){next(e)}});
router.patch('/:id/inline',(req,res,next)=>{try{
  const id=Number(req.params.id);
  if(!Number.isInteger(id) || id<=0) return res.status(400).json({error:'Mã test không hợp lệ'});
  const existing=getOne(id);
  if(!existing) return res.status(404).json({error:'Không tìm thấy test hàng mẫu'});

  const fields={
    product_name: value => clean(value) || null,
    wick_spec: value => clean(value) || null,
    start_datetime: value => clean(value) || null,
    end_datetime: value => clean(value) || null,
    total_burn_time: value => clean(value) || null,
    tester: value => clean(value) || null,
    approved: value => clean(value) || null,
    note: value => clean(value) || null
  };
  const updates=[];
  const values=[];
  let cyclesToSave=null;
  for(const [field, normalize] of Object.entries(fields)){
    if(!Object.prototype.hasOwnProperty.call(req.body || {},field)) continue;
    updates.push(`${field}=?`);
    values.push(normalize(req.body[field]));
    if(field === 'start_datetime'){
      updates.push('test_date=?');
      values.push(normalize(req.body[field])?.slice(0,10) || null);
    }
  }
  if(Object.prototype.hasOwnProperty.call(req.body || {},'test_result')){
    const result=clean(req.body.test_result).toUpperCase();
    if(!['PENDING','PASS','FAIL','BURNING'].includes(result)) return res.status(400).json({error:'Kết quả test không hợp lệ'});
    updates.push('test_result=?');
    values.push(result);
  }
  if(Object.prototype.hasOwnProperty.call(req.body || {},'burn_total_seconds')){
    const seconds=Number(req.body.burn_total_seconds);
    if(!Number.isFinite(seconds) || seconds<0) return res.status(400).json({error:'Tổng thời gian đốt không hợp lệ'});
    updates.push('burn_total_seconds=?');
    values.push(Math.round(seconds));
  }
  if(Array.isArray(req.body?.cycle_segments) || Array.isArray(req.body?.cycles)){
    const cycles=req.body.cycle_segments || req.body.cycles;
    cyclesToSave=cycles;
    const totalSeconds=normalizeSampleCycles(cycles).reduce((sum,cycle)=>sum+cycle.duration_seconds,0);
    const hours=Math.floor(totalSeconds/3600), minutes=Math.floor((totalSeconds%3600)/60), seconds=totalSeconds%60;
    updates.push('burn_total_seconds=?','total_burn_time=?');
    values.push(totalSeconds,`${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`);
  }
  if(updates.length) updates.push("updated_at=datetime('now')");
  if(updates.length || cyclesToSave){
    transaction(()=>{
      if(cyclesToSave) saveSampleCycles(id,cyclesToSave);
      if(updates.length) prepare(`UPDATE sample_burn_tests SET ${updates.join(',')} WHERE id=?`).run(...values,id);
    });
    relocateSampleMedia(id);
  }
  res.json(getOne(id));
}catch(e){next(e)}});

// Ghi nhận 1 chu kỳ đốt đã hoàn tất, dừng timer và lưu vào database
router.post('/:id/cycles',(req,res,next)=>{try{
  const id=Number(req.params.id);
  if(!getOne(id)) return res.status(404).json({error:'Không tìm thấy test hàng mẫu'});
  const body = req.body || {};
  const cycles = normalizeSampleCycles([{ phase:'BURN', start_at: body.start_at, end_at: body.end_at, duration_seconds: body.duration_seconds }]);
  if(!cycles.length) return res.status(400).json({error:'Dữ liệu chu kỳ không hợp lệ'});
  const cycle = cycles[0];
  const existing = prepare('SELECT COUNT(*) AS c FROM sample_burn_cycles WHERE sample_test_id=?').get(id)?.c || 0;
  const cycleNo = Number.isFinite(Number(body.cycle_no)) ? Number(body.cycle_no) : existing + 1;
  const totalBurnSeconds = Number(body.total_burn_seconds);
  const phaseElapsed = Number(body.phase_elapsed_seconds);
  transaction(()=>{
    prepare(`INSERT INTO sample_burn_cycles(sample_test_id, cycle_no, phase, start_at, end_at, duration_seconds) VALUES(?,?,?,?,?,?)`)
      .run(id, cycleNo, cycle.phase, cycle.start_at, cycle.end_at, cycle.duration_seconds);
    prepare(`UPDATE sample_burn_tests SET
      is_running=0, current_phase='REST', phase_elapsed_seconds=?, burn_total_seconds=?, total_burn_time=?, end_datetime=?, last_saved_at=datetime('now')
      WHERE id=?`).run(
        Number.isFinite(phaseElapsed) ? Math.max(0, Math.round(phaseElapsed)) : 0,
        Number.isFinite(totalBurnSeconds) ? Math.max(0, Math.round(totalBurnSeconds)) : cycle.duration_seconds,
        (() => { const t = Number.isFinite(totalBurnSeconds) ? Math.max(0, Math.round(totalBurnSeconds)) : cycle.duration_seconds; const h=Math.floor(t/3600), m=Math.floor((t%3600)/60), s=t%60; return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`; })(),
        body.end_datetime ?? null,
        id
      );
  });
  res.status(201).json(getOne(id));
}catch(e){next(e)}});
router.post('/:id/duplicate',(req,res,next)=>{try{
  const sourceId=Number(req.params.id);
  const source=getOne(sourceId);
  if(!source) return res.status(404).json({error:'Không tìm thấy test hàng mẫu'});

  const duplicatedId=transaction(()=>{
    const r=prepare(`INSERT INTO sample_burn_tests(
      customer_id, purchase_order_id, product_code, product_name, size, weight,
      wick_spec, test_date, tester, note,
      start_datetime, end_datetime, total_burn_time, test_result, approved,
      burn_total_seconds, is_running, current_phase, phase_started_at,
      phase_elapsed_seconds, last_saved_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      source.customer_id ?? null,
      source.purchase_order_id ?? null,
      source.product_code || 'SAMPLE',
      source.product_name ?? null,
      source.size ?? null,
      source.weight ?? null,
      source.wick_spec ?? null,
      source.test_date ?? null,
      source.tester ?? null,
      source.note ?? null,
      source.start_datetime ?? null,
      source.end_datetime ?? null,
      source.total_burn_time ?? null,
      source.test_result || 'PENDING',
      source.approved ?? null,
      Number(source.burn_total_seconds || 0),
      0,
      'BURN',
      null,
      Number(source.phase_elapsed_seconds || 0),
      source.last_saved_at ?? null
    );
    const newId=Number(r.lastInsertRowid);
    for(const cycle of source.cycles||[]){
      prepare(`INSERT INTO sample_burn_cycles(sample_test_id,cycle_no,phase,start_at,end_at,duration_seconds)
        VALUES(?,?,?,?,?,?)`).run(
          newId,
          Number(cycle.cycle_no || 1),
          cycle.phase === 'REST' ? 'REST' : 'BURN',
          cycle.start_at,
          cycle.end_at ?? null,
          Number(cycle.duration_seconds || 0)
        );
    }
    return newId;
  });

  const duplicated=getOne(duplicatedId);
  const folder=samplePhotoFolder(duplicated);

  for(const photo of source.photos||[]){
    const sourcePath=sampleDiskPath(photo.file_name);
    if(!fs.existsSync(sourcePath)) continue;
    const ext=path.extname(photo.file_name) || '.jpg';
    const filename=`sample-test-${duplicatedId}-photo-${photo.slot}-${Date.now()}${ext}`;
    const targetName=relativeSampleFile(folder,filename);
    const targetPath=sampleDiskPath(targetName);
    fs.copyFileSync(sourcePath,targetPath);
    const stat=fs.statSync(targetPath);
    prepare(`INSERT INTO sample_burn_test_photos
      (sample_test_id,slot,file_name,file_url,original_name,mime_type,file_size)
      VALUES(?,?,?,?,?,?,?)`).run(
        duplicatedId,
        Number(photo.slot || 1),
        targetName,
        `/uploads/sample-tests/${targetName}`,
        photo.original_name ?? null,
        photo.mime_type ?? null,
        stat.size
      );
  }
  for(const video of source.videos||[]){
    const sourcePath=sampleDiskPath(video.file_name);
    if(!fs.existsSync(sourcePath)) continue;
    const ext=path.extname(video.file_name) || '.mp4';
    const filename=`sample-test-${duplicatedId}-video-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    const targetName=relativeSampleFile(folder,filename);
    const targetPath=sampleDiskPath(targetName);
    fs.copyFileSync(sourcePath,targetPath);
    const stat=fs.statSync(targetPath);
    prepare(`INSERT INTO sample_burn_test_videos
      (sample_test_id,file_name,file_url,original_name,mime_type,file_size,duration_seconds)
      VALUES(?,?,?,?,?,?,?)`).run(
        duplicatedId,
        targetName,
        `/uploads/sample-tests/${targetName}`,
        video.original_name ?? null,
        video.mime_type || 'video/mp4',
        stat.size,
        Number(video.duration_seconds || 0)
      );
  }
  res.status(201).json(getOne(duplicatedId));
}catch(e){next(e)}});
router.get('/:id',(req,res,next)=>{try{const r=getOne(req.params.id); if(!r)return res.status(404).json({error:'Không tìm thấy test hàng mẫu'});res.json(r)}catch(e){next(e)}});
router.post('/',(req,res,next)=>{try{
  const product_code=clean(req.body.product_code)||'SAMPLE';
  const startDT = clean(req.body.start_datetime) || null;
  const id=transaction(()=>{
    const r=prepare(`INSERT INTO sample_burn_tests(
      customer_id, purchase_order_id, product_code, product_name, size, weight,
      wick_spec, test_date, tester, note,
      start_datetime, end_datetime, total_burn_time, test_result, approved
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(
        req.body.customer_id?Number(req.body.customer_id):null,
        req.body.purchase_order_id?Number(req.body.purchase_order_id):null,
        product_code,
        clean(req.body.product_name)||null,
        null, null,
        clean(req.body.wick_spec)||null,
        (startDT || new Date().toISOString()).slice(0,10),
        clean(req.body.tester)||null,
        clean(req.body.note)||null,
        startDT,
        clean(req.body.end_datetime)||null,
        clean(req.body.total_burn_time)||null,
        (clean(req.body.test_result)||'PENDING').toUpperCase(),
        clean(req.body.approved)||null
      );
    const sampleTestId = Number(r.lastInsertRowid);
    saveSampleCycles(sampleTestId, req.body.cycle_segments || req.body.cycles || []);
    return sampleTestId;
  });
  res.status(201).json(getOne(id));
}catch(e){res.status(400).json({error:e.message})}});

router.put('/:id',(req,res,next)=>{try{
  const id=Number(req.params.id);
  const existing = getOne(id);
  if(!existing) return res.status(404).json({error:'Không tìm thấy test hàng mẫu'});
  const product_code=clean(req.body.product_code)||'SAMPLE';
  const startDT = Object.prototype.hasOwnProperty.call(req.body,'start_datetime')
    ? (clean(req.body.start_datetime) || null) : (existing.start_datetime || null);
  prepare(`UPDATE sample_burn_tests SET
    customer_id=?, purchase_order_id=?, product_code=?, product_name=?,
    wick_spec=?, test_date=?, tester=?, note=?,
    start_datetime=?, end_datetime=?, total_burn_time=?, test_result=?, approved=?, burn_total_seconds=?,
    updated_at=datetime('now')
    WHERE id=?`).run(
      req.body.customer_id?Number(req.body.customer_id):null,
      req.body.purchase_order_id?Number(req.body.purchase_order_id):null,
      product_code,
      clean(req.body.product_name)||null,
      clean(req.body.wick_spec)||null,
      (startDT || existing.test_date || new Date().toISOString()).slice(0,10),
      clean(req.body.tester)||null,
      clean(req.body.note)||null,
      startDT,
      clean(req.body.end_datetime)||null,
      clean(req.body.total_burn_time)||null,
      (clean(req.body.test_result)||existing.test_result||'PENDING').toUpperCase(),
      clean(req.body.approved)||null,
      parseDurationToSeconds(req.body.total_burn_time),
      id
    );
  if (Object.prototype.hasOwnProperty.call(req.body, 'cycle_segments') || Object.prototype.hasOwnProperty.call(req.body, 'cycles')) {
    saveSampleCycles(id, req.body.cycle_segments || req.body.cycles || []);
  }
  relocateSampleMedia(id);
  res.json(getOne(id));
}catch(e){res.status(400).json({error:e.message})}});
router.post('/:id/photos',upload.single('photo'),async (req,res,next)=>{
  let uploadedPath=null, compressedPath=null;
  try{
    const id=Number(req.params.id);
    if(!getOne(id)) throw new Error('Không tìm thấy test hàng mẫu');
    if(!req.file) throw new Error('Chưa chọn ảnh');
    uploadedPath=req.file.path;

    const base=path.basename(req.file.filename,path.extname(req.file.filename));
    const test=getOne(id);
    const photoFolder=samplePhotoFolder(test);
    compressedPath=path.join(photoFolder,`${base}-compressed.jpg`);
    await sharp(uploadedPath,{failOn:'none'})
      .rotate()
      .resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true})
      .jpeg({quality:78,mozjpeg:true})
      .toFile(compressedPath);

    const stat=fs.statSync(compressedPath);
    const requestedSlot=Number(req.body.slot);
    let slot=Number.isInteger(requestedSlot)&&requestedSlot>0?requestedSlot:0;
    if(!slot){
      const used=prepare('SELECT slot FROM sample_burn_test_photos WHERE sample_test_id=? ORDER BY slot').all(id).map(x=>Number(x.slot)).filter(Number.isFinite);
      slot=1;
      const set=new Set(used);
      while(set.has(slot)) slot++;
    }
    const old=prepare('SELECT * FROM sample_burn_test_photos WHERE sample_test_id=? AND slot=?').get(id,slot);
    if(old){
      try{fs.unlinkSync(path.join(sampleDir,old.file_name))}catch(_e){}
      prepare('DELETE FROM sample_burn_test_photos WHERE sample_test_id=? AND slot=?').run(id,slot);
    }
    const storedName=relativeSampleFile(photoFolder,`${base}-compressed.jpg`);
    const fileUrl=`/uploads/sample-tests/${storedName}`;
    prepare(`INSERT INTO sample_burn_test_photos(sample_test_id,slot,file_name,file_url,original_name,mime_type,file_size) VALUES(?,?,?,?,?,?,?)`).run(id,slot,storedName, fileUrl,req.file.originalname,'image/jpeg',stat.size);
    try{if(uploadedPath!==compressedPath)fs.unlinkSync(uploadedPath)}catch(_e){}
    res.status(201).json(getOne(id));
  }catch(e){
    try{if(uploadedPath&&fs.existsSync(uploadedPath))fs.unlinkSync(uploadedPath)}catch(_e){}
    try{if(compressedPath&&fs.existsSync(compressedPath))fs.unlinkSync(compressedPath)}catch(_e){}
    res.status(400).json({error:e.message});
  }
});
router.delete('/:id/photos/:slot',(req,res,next)=>{try{const ph=prepare('SELECT * FROM sample_burn_test_photos WHERE sample_test_id=? AND slot=?').get(req.params.id,req.params.slot);if(!ph)return res.status(404).json({error:'Không tìm thấy ảnh'});prepare('DELETE FROM sample_burn_test_photos WHERE id=?').run(ph.id);try{fs.unlinkSync(path.join(sampleDir,ph.file_name))}catch(_e){}res.status(204).send()}catch(e){next(e)}});
router.post('/:id/videos',handleSampleVideoUpload,(req,res,next)=>{
  let filePath;
  try{
    const id=Number(req.params.id);
    const test=getOne(id);
    if(!test) return res.status(404).json({error:'Không tìm thấy test hàng mẫu'});
    if(!req.file) return res.status(400).json({error:'Thiếu file video'});
    const duration=Number(req.body.duration_seconds);
    if(!Number.isFinite(duration)||duration<=0||duration>30){
      return res.status(400).json({error:'Video phải dài hơn 0 và không quá 30 giây'});
    }
    if(!req.file.size) return res.status(400).json({error:'File video không có dữ liệu'});
    const format=sampleVideoFormat(req.file);
    if(!format) return res.status(400).json({error:'Không xác định được định dạng video. Chỉ chấp nhận MP4, WEBM hoặc MOV'});
    const folder=samplePhotoFolder(test);
    const filename=`sample-test-${id}-video-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${format.extension}`;
    const fileName=relativeSampleFile(folder,filename);
    filePath=sampleDiskPath(fileName);
    fs.writeFileSync(filePath,req.file.buffer);
    prepare(`INSERT INTO sample_burn_test_videos
      (sample_test_id,file_name,file_url,original_name,mime_type,file_size,duration_seconds)
      VALUES(?,?,?,?,?,?,?)`).run(id,fileName,`/uploads/sample-tests/${fileName}`,req.file.originalname,format.mimeType,req.file.size,duration);
    res.status(201).json(getOne(id));
  }catch(e){
    if(filePath){
      try{if(fs.existsSync(filePath)) fs.unlinkSync(filePath)}catch(cleanupError){console.warn('Không xóa được video hàng mẫu tạm:',cleanupError.message)}
    }
    next(e);
  }
});
router.delete('/:id/videos/:videoId',(req,res,next)=>{
  try{
    const video=prepare('SELECT id,file_name FROM sample_burn_test_videos WHERE id=? AND sample_test_id=?').get(req.params.videoId,req.params.id);
    if(!video) return res.status(404).json({error:'Không tìm thấy video'});
    prepare('DELETE FROM sample_burn_test_videos WHERE id=?').run(video.id);
    try{fs.unlinkSync(sampleDiskPath(video.file_name))}catch(error){
      if(error.code!=='ENOENT') console.warn('Không xóa được video hàng mẫu:',error.message);
    }
    res.status(204).send();
  }catch(e){next(e)}
});
router.delete('/:id',(req,res,next)=>{try{
  const test=getOne(req.params.id);
  if(!test) return res.status(404).json({error:'Không tìm thấy test hàng mẫu'});
  prepare('DELETE FROM sample_burn_tests WHERE id=?').run(test.id);
  for(const photo of test.photos||[]){
    try{fs.unlinkSync(path.join(sampleDir,photo.file_name))}catch(_e){}
  }
  for(const video of test.videos||[]){
    try{fs.unlinkSync(sampleDiskPath(video.file_name))}catch(error){
      if(error.code!=='ENOENT') console.warn('Không xóa được video hàng mẫu:',error.message);
    }
  }
  res.status(204).send();
}catch(e){next(e)}});
// Khi khởi động: đưa ảnh/video cũ về đúng thư mục Khách hàng / PO / Quy cách_Bấc
try{
  for(const row of prepare(`SELECT sample_test_id id FROM sample_burn_test_photos
    UNION SELECT sample_test_id FROM sample_burn_test_videos`).all()) relocateSampleMedia(row.id);
}catch(e){ console.warn('Không sắp xếp lại được ảnh hàng mẫu:',e.message); }
module.exports=router;