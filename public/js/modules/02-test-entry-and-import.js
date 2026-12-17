// ==================== EDIT / DELETE ROW ====================
let dailyBurnLogs = [];
let dailyBurnLogQuickEditId = null;
let dailyBurnLogQuickEditDirty = false;
const MAX_DAILY_BURN_LOGS = 10;

function getDailyBurnLogs(){
  return Array.isArray(dailyBurnLogs) ? dailyBurnLogs : [];
}

function setDailyBurnLogs(rawLogs){
  let parsed = rawLogs;
  if(typeof parsed === 'string'){
    try{ parsed = JSON.parse(parsed); }catch(_){ parsed = []; }
  }
  dailyBurnLogs = Array.isArray(parsed)
    ? parsed.map(log => ({ date: String(log.date || ''), hours: Number(log.hours || 0) }))
      .filter(log => /^\d{4}-\d{2}-\d{2}$/.test(log.date) && Number.isFinite(log.hours) && log.hours > 0)
    : [];
  dailyBurnLogs.sort((a, b) => a.date.localeCompare(b.date));
  document.getElementById('daily_burn_logs').value = JSON.stringify(dailyBurnLogs);
  renderDailyBurnLogs();
  if(dailyBurnLogs.length){
    document.getElementById('total_burn_time').value = formatDailyBurnTotal(dailyBurnLogs);
  }
}

function formatDailyBurnHours(hours){
  const safeHours = Math.max(0, Number(hours) || 0);
  const totalMinutes = Math.round(safeHours * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function formatDailyBurnTotal(logs){
  const total = logs.reduce((sum, log) => sum + Number(log.hours || 0), 0);
  return formatDailyBurnHours(total);
}

function renderDailyBurnLogs(){
  const body = document.getElementById('dailyBurnLogBody');
  const totalEl = document.getElementById('dailyBurnLogTotal');
  if(!body || !totalEl) return;
  body.innerHTML = dailyBurnLogs.length
    ? dailyBurnLogs.map((log, index) => `<tr><td style="padding:8px;border-bottom:1px solid #eef2f4">${homeEscape(log.date)}</td><td style="padding:8px;text-align:right;border-bottom:1px solid #eef2f4">${formatDailyBurnHours(log.hours)}</td><td style="padding:8px;text-align:center;border-bottom:1px solid #eef2f4"><button type="button" class="icon-btn" style="width:30px;height:30px" onclick="removeDailyBurnLog(${index})" aria-label="Xóa dòng">✕</button></td></tr>`).join('')
    : '<tr><td colspan="3" style="padding:12px;text-align:center;color:#7a858e">Chưa có log theo ngày.</td></tr>';
  totalEl.textContent = formatDailyBurnTotal(dailyBurnLogs);
  const date = document.getElementById('dailyBurnLogDate')?.value || '';
  const addButton = document.getElementById('dailyBurnLogAddBtn');
  if(addButton) addButton.disabled = dailyBurnLogs.length >= MAX_DAILY_BURN_LOGS && !dailyBurnLogs.some(log => log.date === date);
}

function openDailyBurnLogModal(){
  dailyBurnLogQuickEditId = null;
  dailyBurnLogQuickEditDirty = false;
  document.getElementById('dailyBurnLogTitle').textContent = 'Log thời gian đốt từng ngày';
  document.querySelector('#dailyBurnLogModal .modal-head small').textContent = 'Nhập ngày và số giờ đốt';
  document.getElementById('applyDailyBurnLogBtn').textContent = 'Xác nhận';
  renderDailyBurnLogs();
  const dateInput = document.getElementById('dailyBurnLogDate');
  if(dateInput && !dateInput.value) dateInput.value = todayISO();
  const modal = document.getElementById('dailyBurnLogModal');
  if(modal) modal.classList.add('show');
  document.body.classList.add('modal-open');
  setTimeout(() => document.getElementById('dailyBurnLogDate')?.focus(), 80);
}

function openDailyBurnLogForTest(id){
  const row = rowsCache[id];
  if(!row) return;
  setDailyBurnLogs(row.Daily_Burn_Logs ?? row.daily_burn_logs);
  dailyBurnLogQuickEditId = id;
  dailyBurnLogQuickEditDirty = false;
  document.getElementById('applyDailyBurnLogBtn').textContent = 'Lưu cập nhật';
  renderDailyBurnLogs();
  const dateInput = document.getElementById('dailyBurnLogDate');
  if(dateInput && !dateInput.value) dateInput.value = todayISO();
  document.getElementById('dailyBurnLogModal').classList.add('show');
  document.body.classList.add('modal-open');
  setTimeout(() => document.getElementById('dailyBurnLogDate')?.focus(), 80);
}

function closeDailyBurnLogModal(){
  const modal = document.getElementById('dailyBurnLogModal');
  if(modal) modal.classList.remove('show');
  dailyBurnLogQuickEditId = null;
  dailyBurnLogQuickEditDirty = false;
  document.getElementById('dailyBurnLogTitle').textContent = 'Log thời gian đốt từng ngày';
  document.querySelector('#dailyBurnLogModal .modal-head small').textContent = 'Nhập ngày và số giờ đốt';
  document.getElementById('applyDailyBurnLogBtn').textContent = 'Xác nhận';
  if(!document.querySelector('.modal-overlay.show')) document.body.classList.remove('modal-open');
}

function addDailyBurnLog(){
  const date = document.getElementById('dailyBurnLogDate')?.value || '';
  const hours = Number(document.getElementById('dailyBurnLogHours')?.value || 0);
  if(!date || !Number.isFinite(hours) || hours <= 0){
    alert('Vui lòng nhập ngày và số giờ đốt hợp lệ.');
    return;
  }
  const existing = dailyBurnLogs.find(log => log.date === date);
  if(!existing && dailyBurnLogs.length >= MAX_DAILY_BURN_LOGS){
    alert('Nhật ký chỉ được thêm tối đa 10 dòng.');
    return;
  }
  if(existing) existing.hours = hours;
  else dailyBurnLogs.push({ date, hours });
  if(dailyBurnLogQuickEditId !== null) dailyBurnLogQuickEditDirty = true;
  dailyBurnLogs.sort((a, b) => a.date.localeCompare(b.date));
  document.getElementById('daily_burn_logs').value = JSON.stringify(dailyBurnLogs);
  document.getElementById('dailyBurnLogHours').value = '';
  renderDailyBurnLogs();
}

function removeDailyBurnLog(index){
  dailyBurnLogs.splice(index, 1);
  if(dailyBurnLogQuickEditId !== null) dailyBurnLogQuickEditDirty = true;
  document.getElementById('daily_burn_logs').value = JSON.stringify(dailyBurnLogs);
  renderDailyBurnLogs();
}

async function applyDailyBurnLogs(){
  if(dailyBurnLogQuickEditId !== null){
    if(!dailyBurnLogQuickEditDirty){
      closeDailyBurnLogModal();
      return;
    }
    const id = dailyBurnLogQuickEditId;
    const button = document.getElementById('applyDailyBurnLogBtn');
    const logs = dailyBurnLogs.map(log => ({ date: log.date, hours: log.hours }));
    const total = logs.length ? formatDailyBurnTotal(logs) : '';
    button.disabled = true;
    button.textContent = 'Đang lưu…';
    try{
      const response = await fetch(`${API}/po-details/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ total_burn_time: total, daily_burn_logs: logs })
      });
      const data = await response.json();
      if(!response.ok) throw new Error(data.error || 'Không thể cập nhật bản ghi.');
      const row = rowsCache[id];
      if(row){
        row.Total_Burn_Time = total || null;
        row.total_burn_time = total || null;
        row.Daily_Burn_Logs = logs;
        row.daily_burn_logs = logs;
      }
      renderPage();
      closeDailyBurnLogModal();
    }catch(error){
      alert(`Lỗi cập nhật thời gian đốt: ${error.message}`);
    }finally{
      button.disabled = false;
      if(dailyBurnLogQuickEditId === id) button.textContent = 'Lưu cập nhật';
    }
    return;
  }
  document.getElementById('total_burn_time').value = dailyBurnLogs.length ? formatDailyBurnTotal(dailyBurnLogs) : '';
  document.getElementById('daily_burn_logs').value = JSON.stringify(dailyBurnLogs);
  closeDailyBurnLogModal();
}

document.getElementById('total_burn_time')?.addEventListener('click', openDailyBurnLogModal);
document.getElementById('dailyBurnLogAddBtn')?.addEventListener('click', addDailyBurnLog);
document.getElementById('dailyBurnLogDate')?.addEventListener('change', renderDailyBurnLogs);
document.getElementById('closeDailyBurnLogBtn')?.addEventListener('click', closeDailyBurnLogModal);
document.getElementById('applyDailyBurnLogBtn')?.addEventListener('click', applyDailyBurnLogs);
document.getElementById('dailyBurnLogModal')?.addEventListener('click', (event) => {
  if(event.target.id === 'dailyBurnLogModal') closeDailyBurnLogModal();
});

async function editRow(id){
  switchView('tests');
  const msg = document.getElementById('formMsg');
  try{
    await loadClientsAndPos();
    const r = await fetch(`${API}/po-details/${id}`).then(res => res.json());
    if(r.error) throw new Error(r.error);
    document.getElementById('edit_id').value = r.Id;
    await setPOSelection(r.PO_Id);
    document.getElementById('product_code').value = r.Product_Code ?? '';
    document.getElementById('diameter').value = r.Diameter ?? '';
    document.getElementById('height').value = r.Height ?? '';
    document.getElementById('color').value = r.Color ?? '';
    document.getElementById('frag').value = r.Frag ?? '';
    document.getElementById('wick').value = r.Wick ?? '';
    syncPOProductChoiceSelection();
    document.getElementById('temperature').value = r.Temperature ?? '';
    document.getElementById('start_datetime').value = dateTimeInputValue(r.Start);
    document.getElementById('end_datetime').value = dateTimeInputValue(r.End);
    document.getElementById('total_burn_time').value = r.Total_Burn_Time ?? '';
    setDailyBurnLogs(r.Daily_Burn_Logs ?? r.daily_burn_logs);
    document.getElementById('test_date').value = r.Test_date ?? (r.Start ? r.Start.slice(0,10) : todayISO());
    document.getElementById('tester').value = r.Tester ?? '';
    document.getElementById('approved').value = r.Approved ?? '';
    document.getElementById('res_pass').checked = r.Test_result === 'PASS';
    document.getElementById('res_fail').checked = r.Test_result === 'FAIL';
    document.getElementById('res_burning').checked = r.Test_result === 'BURNING';
    document.getElementById('res_pending').checked = (r.Test_result === 'PENDING') || !r.Test_result;
    enterEditMode(r.Id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }catch(err){ showMsg(msg, '✕ Không tải được bản ghi: ' + err.message, true); }
}

function openTestEntryModal(isEdit=false){
  const modal = document.getElementById('testEntryModal'); if(!modal) return;
  modal.classList.add('show'); document.body.classList.add('modal-open');
  setTimeout(() => { const first = document.getElementById('po_id'); if(first && !isEdit) first.focus(); }, 80);
}
function closeTestEntryModal(){ const modal = document.getElementById('testEntryModal'); if(modal) modal.classList.remove('show'); document.body.classList.remove('modal-open'); }
function prepareNewTest(){
  currentEditId = null;
  document.getElementById('edit_id').value = '';
  document.getElementById('formTitle').textContent = 'Thêm kết quả test';
  document.getElementById('formEyebrow').textContent = 'MỚI';
  document.getElementById('formEyebrow').classList.remove('editing');
  document.getElementById('submitBtn').textContent = 'Lưu kết quả test';
  document.getElementById('cancelEditBtn').style.display = 'inline-flex';
  document.getElementById('entryForm').reset();
  resetPOSelection();
  document.getElementById('start_datetime').value = localDateTimeValue();
  document.getElementById('end_datetime').value = '';
  document.getElementById('total_burn_time').value = '';
  setDailyBurnLogs([]);
  document.getElementById('tester').value = Auth.user?.username || '';
  syncTestDateFromStart(); openTestEntryModal(false);
}
function enterEditMode(id){
  currentEditId = id;
  document.getElementById('formTitle').textContent = `Sửa kết quả test #${id}`;
  document.getElementById('formEyebrow').textContent = 'ĐANG SỬA';
  document.getElementById('formEyebrow').classList.add('editing');
  document.getElementById('submitBtn').textContent = 'Cập nhật kết quả';
  document.getElementById('cancelEditBtn').style.display = 'inline-flex';
  openTestEntryModal(true); loadTable(false);
}
function exitEditMode(){
  currentEditId = null;
  document.getElementById('edit_id').value = '';
  document.getElementById('formTitle').textContent = 'Thêm kết quả test';
  document.getElementById('formEyebrow').textContent = 'MỚI';
  document.getElementById('formEyebrow').classList.remove('editing');
  document.getElementById('submitBtn').textContent = 'Lưu kết quả test';
  document.getElementById('cancelEditBtn').style.display = 'inline-flex';
  document.getElementById('entryForm').reset();
  resetPOSelection();
  document.getElementById('start_datetime').value = localDateTimeValue();
  document.getElementById('end_datetime').value = '';
  document.getElementById('total_burn_time').value = '';
  setDailyBurnLogs([]);
  syncTestDateFromStart(); closeTestEntryModal(); loadTable(false);
}
document.getElementById('cancelEditBtn').addEventListener('click', () => { if(currentEditId) exitEditMode(); else closeTestEntryModal(); });
async function deleteRow(id){
  if(!confirm(`Xóa bản ghi test #${id}? Hành động này không thể hoàn tác.`)) return;
  const res = await fetch(`${API}/po-details/${id}`, { method: 'DELETE' });
  if(res.ok || res.status === 204){ if(currentEditId === id) exitEditMode(); loadTable(false); }
  else { alert('Lỗi khi xóa bản ghi'); }
}
document.getElementById('addTestBtn').addEventListener('click', prepareNewTest);
document.getElementById('closeTestEntryBtn').addEventListener('click', () => { if(currentEditId) exitEditMode(); else closeTestEntryModal(); });
document.getElementById('testEntryModal').addEventListener('click', (e) => { if(e.target.id === 'testEntryModal'){ if(currentEditId) exitEditMode(); else closeTestEntryModal(); } });

// ==================== QC EVAL ====================
function qcEvalStatusHtml(status){
  const s = String(status||'PENDING').toUpperCase();
  return s==='PASS' ? '<span class="qc-eval-status pass">✓ PASS</span>' : s==='FAIL' ? '<span class="qc-eval-status fail">✕ FAIL</span>' : '<span class="qc-eval-status pending">⏳ PENDING</span>';
}
function renderQcEvaluation(ev){
  const box = document.getElementById('qcEvaluationBox'); if(!box) return;
  if(!ev || !ev.standards_count){ box.style.display = 'none'; return; }
  const rows = (ev.results||[]).map(x => {
    const st = x.status==='PASS'?'qc-eval-ok':x.status==='FAIL'?'qc-eval-bad':'qc-eval-pending';
    const value = x.values?x.values.join(', '):'—';
    const lim = (x.min!=null?'≥ '+x.min:'')+(x.min!=null&&x.max!=null?' ; ':'')+(x.max!=null?'≤ '+x.max:'');
    return `<div class="qc-eval-row"><div><b>${homeEscape(x.name||'')}</b><br>${homeEscape(x.criterion||'')}</div><div>${homeEscape(value)} ${homeEscape(x.unit||'')}</div><div>${homeEscape(lim||'—')}</div><div class="${st}"><b>${homeEscape(x.status||'')}</b> — ${homeEscape(x.message||'')}</div></div>`;
  }).join('');
  box.style.display = 'block';
  box.innerHTML = `<div class="qc-eval-head"><span class="qc-eval-title">📏 Đánh giá theo QC Standards</span>${qcEvalStatusHtml(ev.status)}</div>${rows}`;
}
async function previewQcEvaluation(){ if(!currentEditId){ document.getElementById('qcEvaluationBox').style.display = 'none'; return; } try{const r = await fetch(`${API}/burn-tests/${currentEditId}/evaluation`); if(r.ok) renderQcEvaluation(await r.json()); }catch(e){} }

// ==================== SUBMIT FORM ====================
document.getElementById('entryForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('submitBtn');
  const msg = document.getElementById('formMsg');
  const resultEl = document.querySelector('input[name="test_result"]:checked');
  const payload = {
    po_id: Number(document.getElementById('po_id_value').value),
    product_code: document.getElementById('product_code').value.trim(),
    diameter: document.getElementById('diameter').value || null,
    height: document.getElementById('height').value || null,
    frag: document.getElementById('frag').value || null,
    color: document.getElementById('color').value || null,
    wick: document.getElementById('wick').value || null,
    temperature: document.getElementById('temperature').value || null,
    start_datetime: document.getElementById('start_datetime').value || null,
    end_datetime: document.getElementById('end_datetime').value || null,
    total_burn_time: document.getElementById('total_burn_time').value.trim() || null,
    daily_burn_logs: getDailyBurnLogs(),
    test_date: (document.getElementById('start_datetime').value || '').slice(0,10) || document.getElementById('test_date').value || todayISO(),
    time: (document.getElementById('start_datetime').value || '').slice(11,16) || null,
    tester: document.getElementById('tester').value || null,
    approved: document.getElementById('approved').value || null,
    test_result: resultEl ? resultEl.value : 'PENDING'
  };
  if(!payload.po_id){ showMsg(msg, 'Vui lòng chọn PO trước khi lưu', true); return; }
  const isEdit = !!currentEditId;
  btn.disabled = true; btn.textContent = isEdit ? 'Đang cập nhật…' : 'Đang lưu…';
  try{
    const url = isEdit ? `${API}/po-details/${currentEditId}` : `${API}/po-details`;
    const method = isEdit ? 'PUT' : 'POST';
    const res = await fetch(url, { method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Lỗi không xác định');
    if(data.evaluation) renderQcEvaluation(data.evaluation); else if(isEdit) previewQcEvaluation();
    if(isEdit){ showMsg(msg, `✓ Đã cập nhật mã ${data.Product_Code} (ID #${data.Id})`, false); exitEditMode(); }
    else {
      showMsg(msg, `✓ Đã lưu mã ${data.Product_Code} (ID #${data.Id})`, false);
      closeTestEntryModal();
      document.getElementById('qcEvaluationBox').style.display = 'none';
      e.target.reset();
      document.getElementById('start_datetime').value = localDateTimeValue();
      document.getElementById('end_datetime').value = '';
      document.getElementById('total_burn_time').value = '';
      setDailyBurnLogs([]);
      syncTestDateFromStart(); loadTable(false);
    }
  }catch(err){ showMsg(msg, '✕ ' + err.message, true); }
  finally{ btn.disabled = false; btn.textContent = isEdit ? 'Cập nhật kết quả' : 'Lưu kết quả test'; }
});

// ==================== IMPORT ====================
function openImportModal(){ document.getElementById('importModal').classList.add('show'); document.getElementById('importText').focus(); }
function closeImportModal(){ document.getElementById('importModal').classList.remove('show'); document.getElementById('importMsg').className = 'msg'; document.getElementById('importPreview').textContent = ''; }
function normalizeImportHeader(s){ return String(s || '').trim().toLowerCase().replace(/\s+/g, '_').replace(/đ/g,'d').replace(/[^a-z0-9_]/g,''); }
function parseImportData(text){
  const lines = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(line => line.trim() !== '');
  if(!lines.length) return { rows:[], hasHeader:false };
  const aliases = { cus_name:['cus_name','customer','customer_name','khach_hang','ten_khach_hang'], po_name:['po_name','po','purchase_order','order'], product_code:['product_code','product','code','ma_sp','ma_hang'], diameter:['diameter','dia','duong_kinh'], height:['height','cao','chieu_cao'], frag:['frag','fragrance','huong','mui'], color:['color','mau'], wick:['wick','tim','wick_type'] };
  const first = lines[0].split('\t').map(normalizeImportHeader);
  const headerKeys = Object.keys(aliases);
  const headerLooksValid = first.some(x => headerKeys.some(k => aliases[k].includes(x)));
  let start = 0;
  let indexes = { cus_name:0, po_name:1, product_code:2, diameter:3, height:4, frag:5, color:6, wick:7 };
  if(headerLooksValid){
    start = 1;
    for(const key of headerKeys){ const idx = first.findIndex(h => aliases[key].includes(h)); if(idx >= 0) indexes[key] = idx; }
  }
  const rows = [];
  for(let i=start;i<lines.length;i++){
    const cols = lines[i].split('\t');
    if(cols.every(c => !String(c).trim())) continue;
    const row = {};
    for(const key of headerKeys) row[key] = String(cols[indexes[key]] ?? '').trim();
    rows.push(row);
  }
  return { rows, hasHeader:headerLooksValid };
}
document.getElementById('importBtn').addEventListener('click', openImportModal);
document.getElementById('importText').addEventListener('input', () => {
  const parsed = parseImportData(document.getElementById('importText').value);
  const preview = document.getElementById('importPreview');
  preview.textContent = parsed.rows.length ? `Đã nhận ${parsed.rows.length} dòng${parsed.hasHeader ? ' (đã nhận diện tiêu đề)' : ''}.` : 'Chưa có dữ liệu.';
});
async function getOrCreateCustomer(name){
  const wanted = String(name || '').trim();
  if(!wanted) throw new Error('Thiếu Cus_Name');
  let found = clientsCache.find(c => String(c.Cus_Name || c.name || '').trim().toLowerCase() === wanted.toLowerCase());
  if(found) return Number(found.Cus_id ?? found.id);
  const res = await fetch(`${API}/clients`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ cus_name:wanted }) });
  const data = await res.json();
  if(!res.ok) throw new Error(data.error || `Không tạo được khách hàng: ${wanted}`);
  await loadClientsAndPos();
  return Number(data.Cus_id ?? data.id);
}
async function getOrCreatePO(customerId, poName){
  const wanted = String(poName || '').trim();
  if(!wanted) throw new Error('Thiếu PO_Name');
  let found = posCache.find(p => Number(p.Cus_id ?? p.customer_id) === Number(customerId) && String(p.PO_Name ?? p.po_number ?? '').trim().toLowerCase() === wanted.toLowerCase());
  if(found) return Number(found.PO_Id ?? found.id);
  const res = await fetch(`${API}/pos`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ cus_id:Number(customerId), po_name:wanted }) });
  const data = await res.json();
  if(!res.ok) throw new Error(data.error || `Không tạo được PO: ${wanted}`);
  await loadClientsAndPos();
  return Number(data.PO_Id ?? data.id);
}
async function importOneRow(row){
  if(!row.cus_name) throw new Error('Thiếu Cus_Name');
  if(!row.po_name) throw new Error('Thiếu PO_Name');
  if(!row.product_code) throw new Error('Thiếu Product_Code');
  const customerId = await getOrCreateCustomer(row.cus_name);
  const poId = await getOrCreatePO(customerId, row.po_name);
  const payload = { purchase_order_id: poId, po_id: poId, product_code: row.product_code, diameter: row.diameter || null, height: row.height || null, frag: row.frag || null, color: row.color || null, wick: row.wick || null, temperature: null, start_datetime: null, end_datetime: null, total_burn_time: null, test_date: todayISO(), time: null, tester: null, approved: null, test_result: 'PENDING' };
  const res = await fetch(`${API}/po-details`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
  const data = await res.json();
  if(!res.ok) throw new Error(data.error || `Không import được ${row.product_code}`);
  return data;
}
document.getElementById('doImportBtn').addEventListener('click', async () => {
  const btn = document.getElementById('doImportBtn');
  const msg = document.getElementById('importMsg');
  const parsed = parseImportData(document.getElementById('importText').value);
  if(!parsed.rows.length){ showMsg(msg, 'Không có dữ liệu để import.', true); return; }
  btn.disabled = true; btn.textContent = 'Đang import…';
  let success = 0; const errors = [];
  try{
    for(let i=0;i<parsed.rows.length;i++){
      try{ await importOneRow(parsed.rows[i]); success++; }
      catch(err){ errors.push(`Dòng ${i + (parsed.hasHeader ? 2 : 1)}: ${err.message}`); }
    }
    await loadClientsAndPos(); await loadTable();
    if(errors.length) showMsg(msg, `✓ Import ${success}/${parsed.rows.length} dòng. ${errors.length} lỗi: ${errors.slice(0,3).join(' | ')}`, success === 0);
    else { showMsg(msg, `✓ Đã import thành công ${success} dòng.`, false); document.getElementById('importText').value = ''; document.getElementById('importPreview').textContent = ''; }
  }catch(err){ showMsg(msg, '✕ ' + err.message, true); }
  finally{ btn.disabled = false; btn.textContent = 'Import dữ liệu'; }
});

// ==================== FILTERS ====================
document.getElementById('refreshBtn').addEventListener('click', () => loadTable(false));

document.getElementById('clearTestFiltersBtn').addEventListener('click', () => {
  document.getElementById('filterCustomer').value = '';
  document.getElementById('filterPo').innerHTML = '<option value="">Tất cả PO</option>' + posCache.map(p => `<option value="${p.PO_Id}">${p.PO_Name}</option>`).join('');
  document.getElementById('filterResult').value = '';
  document.getElementById('filterProduct').value = '';
  document.getElementById('filterFromDate').value = '';
  document.getElementById('filterToDate').value = '';
  syncTestSearchClear();
  loadTable();
});

async function exportFilteredBurnTests(){
  const params = new URLSearchParams();
  const cus_id = document.getElementById('filterCustomer').value; if(cus_id) params.set('customer_id', cus_id);
  const po_id = document.getElementById('filterPo').value; if(po_id) params.set('po_id', po_id);
  const test_result = document.getElementById('filterResult').value; if(test_result) params.set('test_result', test_result);
  const search = document.getElementById('filterProduct').value.trim(); if(search) params.set('search', search);
  const from_date = document.getElementById('filterFromDate').value; if(from_date) params.set('from_date', from_date);
  const to_date = document.getElementById('filterToDate').value; if(to_date) params.set('to_date', to_date);
  const btn = document.getElementById('exportListXlsxBtn'); const old = btn.textContent;
  btn.disabled = true; btn.textContent = 'Đang xuất...';
  try { window.location.href = `${API}/burn-tests/export.xlsx?${params.toString()}`; }
  finally { setTimeout(() => { btn.disabled = false; btn.textContent = old; }, 1200); }
}
document.getElementById('exportListXlsxBtn').addEventListener('click', exportFilteredBurnTests);
document.getElementById('filterCustomer').addEventListener('change', () => {
  const cus_id = document.getElementById('filterCustomer').value;
  const filterPo = document.getElementById('filterPo');
  const filteredPos = cus_id ? posCache.filter(p => String(p.Cus_id) === String(cus_id)) : posCache;
  filterPo.innerHTML = '<option value="">Tất cả PO</option>' + filteredPos.map(p => `<option value="${p.PO_Id}">${p.PO_Name}</option>`).join('');
  loadTable();
});
document.getElementById('filterPo').addEventListener('change', () => loadTable());
document.getElementById('filterResult').addEventListener('change', () => loadTable());
document.getElementById('filterFromDate').addEventListener('change', () => loadTable());
document.getElementById('filterToDate').addEventListener('change', () => loadTable());

function syncTestSearchClear(){
  const input = document.getElementById('filterProduct');
  const clearBtn = document.getElementById('testSearchClear');
  if(!input || !clearBtn) return;
  clearBtn.disabled = !(input.value || '').trim();
}

function clearTestSearch(){
  const input = document.getElementById('filterProduct');
  if(!input) return;
  input.value = '';
  syncTestSearchClear();
  clearTimeout(window._ft);
  window._ft = setTimeout(() => loadTable(), 150);
  input.focus();
}

document.getElementById('filterProduct').addEventListener('input', () => {
  syncTestSearchClear();
  clearTimeout(window._ft);
  window._ft = setTimeout(() => loadTable(), 350);
});
document.getElementById('testSearchClear').addEventListener('click', clearTestSearch);

// ==================== BACKUP ====================
async function backupNow(){
  const btn = document.getElementById('backupNowBtn');
  const status = document.getElementById('backupStatus');
  const original = btn.textContent;
  btn.disabled = true; btn.textContent = '⏳ Đang backup...';
  status.textContent = ''; status.style.color = '';
  try{
    const res = await fetch(`${API}/backup`, { method: 'POST' });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Backup thất bại');
    status.textContent = `✓ Đã backup lúc ${new Date().toLocaleTimeString(window.AppI18n?.getLocale() || 'vi-VN')}`;
    status.style.color = 'var(--pass)';
  }catch(err){ status.textContent = `✗ ${err.message}`; status.style.color = 'var(--fail)'; }
  finally{ btn.disabled = false; btn.textContent = original; }
}

// ==================== INIT ====================
(async function init(){
  await bootstrapAuth();
  await loadClientsAndPos();
  populateProductPoSelects();
  await loadProductCodesForPO(document.getElementById('po_id_value').value);
  await loadTable();
  switchView('home');
})();

