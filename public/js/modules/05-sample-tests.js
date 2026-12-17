// ==================== SAMPLE ====================
let sampleCustomers = [], samplePOs = [], sampleTests = [];
function sampleEsc(v){ return homeEscape(v == null ? '' : v); }
async function loadSampleRefs(){
  const c = document.getElementById('sampleCustomer');
  const po = document.getElementById('samplePO');
  if(c) c.innerHTML = '<option value="">Đang tải khách hàng...</option>';
  if(po) po.innerHTML = '<option value="">Đang tải đơn hàng...</option>';
  try{
    const r = await fetch(`${API}/sample-tests/refs`, { cache:'no-store' });
    const d = await r.json();
    if(!r.ok) throw new Error(d.error || 'Không tải được dữ liệu');
    sampleCustomers = Array.isArray(d.customers) ? d.customers : [];
    samplePOs = Array.isArray(d.purchase_orders) ? d.purchase_orders : [];
    if(c){ c.innerHTML = '<option value="">-- Chọn khách hàng --</option>' + sampleCustomers.map(x => `<option value="${x.id}">${sampleEsc(x.name)}</option>`).join('') || '<option value="">Chưa có khách hàng</option>'; c.onchange = filterSamplePOs; }
    filterSamplePOs();
  }catch(e){ if(c) c.innerHTML = '<option value="">Không tải được khách hàng</option>'; if(po) po.innerHTML = '<option value="">Không tải được đơn hàng</option>'; }
}
function filterSamplePOs(){
  const cid = document.getElementById('sampleCustomer')?.value;
  const sel = document.getElementById('samplePO'); if(!sel) return;
  const rows = cid ? samplePOs.filter(x => String(x.customer_id) === String(cid)) : samplePOs;
  sel.innerHTML = '<option value="">-- Chọn PO / Đơn hàng --</option>' + rows.map(x => `<option value="${x.id}">${sampleEsc(x.po_number||'')} — ${sampleEsc(x.customer_name||'')}</option>`).join('') || '<option value="">Chưa có PO</option>';
}
async function openSampleModal(row=null){
  if(!Auth.isLoggedIn()){ alert('Vui lòng đăng nhập để thêm / sửa test hàng mẫu.'); return; }
  await loadSampleRefs();
  if(row?.id && !Array.isArray(row.cycles)){
    try{
      const detail = await fetch(`${API}/sample-tests/${row.id}`, { cache:'no-store' }).then(r => r.json());
      if(!detail?.id) throw new Error(detail?.error || 'Không tải được hồ sơ');
      row = detail;
    }catch(e){ alert('✕ ' + e.message); return; }
  }
  document.getElementById('sampleModal').classList.add('show');
  const cycleLog = document.getElementById('sampleCycleLog');
  if(cycleLog) cycleLog.hidden = true;
  document.getElementById('sampleMsg').textContent = ''; document.getElementById('sampleMsg').className = 'msg';
  document.getElementById('sampleId').value = row?.id || '';
  document.getElementById('sampleProductCode').value = row?.product_code || '';
  document.getElementById('sampleProductName').value = row?.product_name || row?.size || '';
  document.getElementById('sampleWick').value = row?.wick_spec || '';
  const customerEl = document.getElementById('sampleCustomer');
  customerEl.value = row?.customer_id || samplePOs.find(po => Number(po.id) === Number(row?.purchase_order_id))?.customer_id || '';
  filterSamplePOs();
  document.getElementById('samplePO').value = row?.purchase_order_id || '';

  // Các field mới
  const now = new Date();
  const localNow = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,16);
  document.getElementById('sampleStart').value = row?.id ? sampleDateTimeLocal(row.start_datetime) : localNow;
  document.getElementById('sampleEnd').value = sampleDateTimeLocal(row?.end_datetime);
  document.getElementById('sampleBurnTime').value = row?.total_burn_time || '';
  sampleBurnTimeEditing = false;
  document.getElementById('sampleTester').value = row?.tester || Auth.user?.username || '';
  document.getElementById('sampleApproved').value = row?.approved || '';
  document.getElementById('sampleNotes').value = row?.note || '';
  document.getElementById('sampleResult').value = (row?.test_result || 'PENDING').toUpperCase();

  const persistedRunning = false;
  const persistedStartedAt = row?.phase_started_at || null;
  const persistedTotalSeconds = Number(row?.burn_total_seconds || parseSampleBurnTime(row?.total_burn_time || ''));
  const nowMs = Date.now();
  const restoreCheckpoint = new Date(nowMs).toISOString();
  const startedMs = persistedStartedAt ? new Date(persistedStartedAt).getTime() : nowMs;
  const elapsedSinceLastCheckpoint = Number.isFinite(startedMs) ? Math.max(0, (nowMs - startedMs) / 1000) : 0;
  const baseTotalSeconds = Number.isFinite(persistedTotalSeconds) ? persistedTotalSeconds : parseSampleBurnTime(row?.total_burn_time || '');

  sampleCycleState = {
    totalBurnSeconds: persistedRunning ? baseTotalSeconds + elapsedSinceLastCheckpoint : baseTotalSeconds,
    phase: 'BURN',
    phaseElapsed: persistedRunning ? baseTotalSeconds + elapsedSinceLastCheckpoint : baseTotalSeconds,
    cycleNo: 0,
    running: persistedRunning,
    lastTick: null,
    segments: Array.isArray(row?.cycles) ? row.cycles : [],
    currentPhaseStartedAt: persistedRunning ? (persistedStartedAt || restoreCheckpoint) : null,
    timerCheckpointAt: persistedStartedAt || restoreCheckpoint
  };
  sampleDailyLogs = sampleCycleState.segments.map(seg => ({
    date: String(seg.start_at || '').slice(0, 10),
    hours: Math.max(0, Number(seg.duration_seconds || 0) / 3600)
  })).filter(log => log.date && log.hours > 0);
  renderSampleDailyLogs();
  sampleCycleState.cycleNo = sampleCycleState.segments.reduce((max, seg) => Math.max(max, Number(seg.cycle_no || 0)), 0);
  sampleCycleState.finished = Boolean(row?.end_datetime && !persistedRunning);

  if(sampleCycleTimerHandle){ clearInterval(sampleCycleTimerHandle); sampleCycleTimerHandle = null; }
  sampleCycleReminderFired = false;
  hideSampleCycleReminder();

  document.getElementById('sampleModalTitle').textContent = row?.id ? 'Sửa test hàng mẫu gửi khách' : 'Tạo test đốt hàng mẫu gửi khách';
  syncSampleCycleUI();
  renderSampleCycleLog();
}
function closeSampleModal(){
  if(sampleTestSaving) return;
  if(sampleCycleTimerHandle){ clearInterval(sampleCycleTimerHandle); sampleCycleTimerHandle = null; }
  sampleCycleState = { totalBurnSeconds: 0, phase: 'BURN', phaseElapsed: 0, cycleNo: 0, running: false, lastTick: null };
  document.getElementById('sampleModal').classList.remove('show');
  closeSampleDailyBurnModal();
  syncSampleCycleUI();
}
let sampleTestSaving = false;
async function uploadSamplePhotoFile(id, file, slot=null, origin=null){
  if(!id || !file) return;
  const fd = new FormData();
  const optimized = await compressImageForUpload(file);
  fd.append('photo', optimized, optimized.name || 'sample.jpg');
  if(slot) fd.append('slot', String(slot));
  const r = await fetch(`${API}/sample-tests/${id}/photos`, { method:'POST', body:fd });
  const d = await r.json();
  if(!r.ok) throw new Error(d.error || 'Tải ảnh thất bại');
  if(origin === 'sample-capture' && Number(samplePendingCaptureSelectedId) === Number(id)){
    samplePendingCaptureSelectedTest = d;
    const row = samplePendingCaptureRows.find(item => Number(item.id) === Number(id));
    if(row){
      row.photo_count = (d.photos || []).length;
      row.last_photo_url = d.photos?.[d.photos.length - 1]?.file_url || '';
      renderSamplePendingCaptureTests();
    }
    renderSamplePendingCapturePhotos(d);
  }
  await loadSampleTests();
  return d;
}
function openSampleCamera(id, origin){
  if(!id){ alert('Vui lòng lưu hồ sơ test trước.'); return; }
  openCamera(Number(id), getNextSamplePhotoSlot(Number(id), origin), 'sample', origin);
}
function captureSampleViewerPhoto(){
  if(!samplePhotoViewerId){ alert('Không xác định được hồ sơ test.'); return; }
  openSampleCamera(samplePhotoViewerId, 'viewer');
}
function chooseSampleViewerVideo(){
  if(!samplePhotoViewerId){ alert('Không xác định được hồ sơ test.'); return; }
  videoTargetType = 'sample';
  videoTargetId = Number(samplePhotoViewerId);
  const input = document.getElementById('sampleViewerVideoFileInput');
  input.value = '';
  input.click();
}
function getNextSamplePhotoSlot(id, origin){
  if(origin === 'sample-capture' && Number(samplePendingCaptureSelectedId) === Number(id)){
    const slots = (samplePendingCaptureSelectedTest?.photos || []).map(photo => Number(photo.slot));
    return Math.max(0, ...slots.filter(Number.isFinite)) + 1;
  }
  const slots = origin === 'viewer' && samplePhotoViewerId === id
    ? (window._sampleViewerPhotoSlots || [])
    : [];
  return Math.max(0, ...slots.map(Number).filter(Number.isFinite)) + 1;
}
document.getElementById('sampleCyclePrimaryBtn')?.addEventListener('click', () => handleSampleCyclePrimaryAction());
document.getElementById('sampleCycleFinishBtn')?.addEventListener('click', () => finishSampleTest());
document.getElementById('sampleCycleCounter')?.addEventListener('click', toggleSampleCycleLog);
document.getElementById('sampleBurnTime')?.addEventListener('click', openSampleDailyBurnModal);
document.getElementById('sampleDailyLogAddBtn')?.addEventListener('click', addSampleDailyLog);
document.getElementById('closeSampleDailyBurnBtn')?.addEventListener('click', closeSampleDailyBurnModal);
document.getElementById('applySampleDailyBurnBtn')?.addEventListener('click', applySampleDailyBurnLogs);
document.getElementById('sampleDailyBurnModal')?.addEventListener('click', (event) => {
  if(event.target.id === 'sampleDailyBurnModal') closeSampleDailyBurnModal();
});
document.getElementById('sampleCycleReminderTestBtn')?.addEventListener('click', async () => {
  if('Notification' in window && Notification.permission === 'default'){
    try{ await Notification.requestPermission(); }catch(_e){ /* ignore */ }
  }
  playSampleReminderSound();
  showSampleCycleReminder(SAMPLE_REMINDER_BEFORE_SECONDS);
  setTimeout(() => { if(!sampleCycleReminderFired) hideSampleCycleReminder(); }, 4000);
});
const SAMPLE_BURN_CYCLE_SECONDS = 4 * 60 * 60;
const SAMPLE_REST_SECONDS = 1 * 60 * 60;
const SAMPLE_REMINDER_BEFORE_SECONDS = 10 * 60; // nhắc trước 10 phút khi sắp hết chu kỳ
let sampleCycleTimerHandle = null;
let sampleCycleReminderFired = false;
let sampleCycleReminderAudioCtx = null;
let sampleCycleState = {
  totalBurnSeconds: 0,
  phase: 'BURN',
  phaseElapsed: 0,
  cycleNo: 0,
  running: false,
  lastTick: null,
  segments: [],
  currentPhaseStartedAt: null
};
let sampleBurnTimeEditing = false;
let sampleDailyLogs = [];
let sampleDailyBurnTargetId = 0;

function playSampleReminderSound(){
  try{
    if(!sampleCycleReminderAudioCtx){
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if(!Ctx) return;
      sampleCycleReminderAudioCtx = new Ctx();
    }
    const ctx = sampleCycleReminderAudioCtx;
    if(ctx.state === 'suspended') ctx.resume().catch(() => {});
    const beep = (startAt, freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.25, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.3);
    };
    const now = ctx.currentTime;
    beep(now, 880);
    beep(now + 0.35, 988);
    beep(now + 0.7, 1175);
  }catch(_e){ /* audio is best-effort */ }
}

function showSampleCycleReminder(remainingSeconds){
  const box = document.getElementById('sampleCycleReminder');
  const text = document.getElementById('sampleCycleReminderText');
  if(box) box.hidden = false;
  const label = formatSampleDuration(remainingSeconds);
  if(text) text.textContent = `Sắp hết chu kỳ đốt! Còn lại ${label}`;
}

function hideSampleCycleReminder(){
  const box = document.getElementById('sampleCycleReminder');
  if(box) box.hidden = true;
}

function notifySampleCycleReminder(remainingSeconds){
  const toggle = document.getElementById('sampleCycleReminderToggle');
  if(toggle && !toggle.checked) return;
  if(sampleCycleReminderFired) return;
  sampleCycleReminderFired = true;
  showSampleCycleReminder(remainingSeconds);
  playSampleReminderSound();
  if('Notification' in window && Notification.permission === 'granted'){
    try{
      new Notification('⏱️ Sắp hết chu kỳ đốt', { body: `Chu kỳ đốt còn lại ${formatSampleDuration(remainingSeconds)}` });
    }catch(_e){ /* notification is best-effort */ }
  }
}

function checkSampleCycleReminder(remaining){
  const toggle = document.getElementById('sampleCycleReminderToggle');
  const enabled = !toggle || toggle.checked;
  if(sampleCycleState.phase === 'BURN' && enabled && remaining <= SAMPLE_REMINDER_BEFORE_SECONDS && remaining > 0){
    notifySampleCycleReminder(remaining);
  } else if(sampleCycleState.phase !== 'BURN' || remaining > SAMPLE_REMINDER_BEFORE_SECONDS){
    if(sampleCycleReminderFired) hideSampleCycleReminder();
    sampleCycleReminderFired = false;
  }
}

function buildSampleCycleSegmentsList(){
  if(!Array.isArray(sampleCycleState.segments) || !sampleCycleState.segments.length) return [];
  return sampleCycleState.segments
    .filter(seg => String(seg.phase || 'BURN').toUpperCase() === 'BURN')
    .map((seg, idx) => ({
      cycle_no: Number(seg.cycle_no ?? seg.cycleNo ?? idx + 1),
      phase: 'BURN',
      start_at: seg.start_at || seg.startAt || new Date().toISOString(),
      end_at: seg.end_at || seg.endAt || seg.start_at || seg.startAt || new Date().toISOString(),
      duration_seconds: Math.max(0, Math.round(Number(seg.duration_seconds ?? seg.durationSeconds ?? 0)))
    }));
}

function formatSampleLogDate(value){
  if(!value) return '—';
  if(/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return new Date(`${value}T00:00:00`).toLocaleDateString(window.AppI18n?.getLocale() || 'vi-VN');
  const date = new Date(value);
  if(Number.isNaN(date.getTime())) return sampleEsc(value);
  return date.toLocaleString(window.AppI18n?.getLocale() || 'vi-VN', { dateStyle:'short', timeStyle:'short' });
}

function renderSampleCycleLog(){
  const box = document.getElementById('sampleCycleLog');
  const body = document.getElementById('sampleCycleLogBody');
  const summary = document.getElementById('sampleCycleLogSummary');
  if(!box || !body || !summary) return;
  const cycles = buildSampleCycleSegmentsList();
  summary.textContent = `${cycles.length} chu kỳ đã ghi`;
  body.innerHTML = cycles.length ? cycles.map((cycle, index) => `<tr><td style="padding:6px;border-bottom:1px solid #eef2f4">${Number(cycle.cycle_no || index + 1)}</td><td style="padding:6px;border-bottom:1px solid #eef2f4">${formatSampleLogDate(cycle.start_at)}</td><td style="padding:6px;border-bottom:1px solid #eef2f4">${formatSampleLogDate(cycle.end_at)}</td><td style="padding:6px;text-align:right;border-bottom:1px solid #eef2f4">${formatSampleDuration(cycle.duration_seconds)}</td></tr>`).join('') : '<tr><td colspan="4" style="padding:10px;text-align:center;color:#7a858e">Chưa có log chu kỳ đốt.</td></tr>';
}

function toggleSampleCycleLog(){
  const box = document.getElementById('sampleCycleLog');
  if(!box) return;
  box.hidden = !box.hidden;
  if(!box.hidden) renderSampleCycleLog();
}

function formatSampleDuration(totalSeconds){
  const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function parseSampleBurnTime(rawValue){
  const value = String(rawValue ?? '').trim();
  if(!value) return 0;
  const normalized = value.replace(/,/g, '.').replace(/\s*giờ\s*/gi, 'h').replace(/\s*phút\s*/gi, 'm').replace(/\s*giây\s*/gi, 's');
  if(/^\d+\s*:\s*\d{1,2}(?::\s*\d{1,2})?$/.test(normalized)){
    const parts = normalized.split(':').map(part => Number(part));
    if(parts.length === 2) return (parts[0] * 3600) + (parts[1] * 60);
    return (parts[0] * 3600) + (parts[1] * 60) + parts[2];
  }
  const hMatch = normalized.match(/(\d+(?:\.\d+)?)\s*h/i);
  if(hMatch) return Number(hMatch[1]) * 3600;
  const mMatch = normalized.match(/(\d+(?:\.\d+)?)\s*m/i);
  if(mMatch) return Number(mMatch[1]) * 60;
  const sMatch = normalized.match(/(\d+(?:\.\d+)?)\s*s/i);
  if(sMatch) return Number(sMatch[1]);
  const plain = Number(normalized.replace(/[^\d.]/g, ''));
  if(!Number.isNaN(plain)) return plain * 3600;
  return 0;
}

function renderSampleDailyLogs(){
  const body = document.getElementById('sampleDailyLogBody');
  const totalEl = document.getElementById('sampleDailyLogTotal');
  if(!body || !totalEl) return;
  const totalHours = sampleDailyLogs.reduce((sum, log) => sum + Number(log.hours || 0), 0);
  body.innerHTML = sampleDailyLogs.length ? sampleDailyLogs.map((log, index) => `<tr><td style="padding:6px;border-bottom:1px solid #eef2f4">${sampleEsc(log.date)}</td><td style="padding:6px;text-align:right;border-bottom:1px solid #eef2f4">${Number(log.hours).toFixed(2).replace(/\.00$/, '')}</td><td style="padding:6px;text-align:center;border-bottom:1px solid #eef2f4"><button type="button" class="btn btn-ghost" style="padding:2px 6px" onclick="removeSampleDailyLog(${index})">✕</button></td></tr>`).join('') : '<tr><td colspan="3" style="padding:8px;text-align:center;color:#7a858e">Chưa có log theo ngày.</td></tr>';
  totalEl.textContent = `${totalHours.toFixed(2).replace(/\.00$/, '')} giờ`;
  if(totalHours > 0 && !sampleBurnTimeEditing){
    const input = document.getElementById('sampleBurnTime');
    if(input) input.value = `${totalHours.toFixed(2).replace(/\.00$/, '')} giờ`;
  }
  sampleCycleState.totalBurnSeconds = Math.round(totalHours * 3600);
  sampleCycleState.phaseElapsed = sampleCycleState.totalBurnSeconds;
  sampleCycleState.segments = sampleDailyLogs.map((log, index) => {
    return { cycle_no: index + 1, phase: 'BURN', start_at: log.date, end_at: log.date, duration_seconds: Math.round(Number(log.hours || 0) * 3600) };
  });
}

function addSampleDailyLog(){
  const dateInput = document.getElementById('sampleDailyLogDate');
  const hoursInput = document.getElementById('sampleDailyLogHours');
  const date = dateInput?.value || '';
  const hours = Number(hoursInput?.value || 0);
  if(!date || !Number.isFinite(hours) || hours <= 0){ alert('Vui lòng nhập ngày và số giờ đốt hợp lệ.'); return; }
  const existing = sampleDailyLogs.find(log => log.date === date);
  if(existing) existing.hours = hours;
  else sampleDailyLogs.push({ date, hours });
  sampleDailyLogs.sort((a, b) => a.date.localeCompare(b.date));
  if(hoursInput) hoursInput.value = '';
  renderSampleDailyLogs();
  syncSampleCycleUI();
}

function removeSampleDailyLog(index){
  sampleDailyLogs.splice(index, 1);
  renderSampleDailyLogs();
  syncSampleCycleUI();
}

function openSampleDailyBurnModal(){
  renderSampleDailyLogs();
  const dateInput = document.getElementById('sampleDailyLogDate');
  if(dateInput && !dateInput.value) dateInput.value = todayISO();
  const modal = document.getElementById('sampleDailyBurnModal');
  if(modal) modal.classList.add('show');
  document.body.classList.add('modal-open');
  setTimeout(() => document.getElementById('sampleDailyLogDate')?.focus(), 80);
}

function closeSampleDailyBurnModal(){
  const modal = document.getElementById('sampleDailyBurnModal');
  if(modal) modal.classList.remove('show');
  sampleDailyBurnTargetId = 0;
  if(!document.querySelector('.modal-overlay.show')) document.body.classList.remove('modal-open');
}

function sampleBurnLogDate(value){
  const text=String(value||'');
  if(/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const local=sampleDateTimeLocal(text);
  return local ? local.slice(0,10) : text.slice(0,10);
}

async function openSampleDailyBurnModalForTest(id){
  if(!Auth.isLoggedIn()){ alert('Vui lòng đăng nhập để cập nhật log giờ đốt.'); return; }
  try{
    const [testResponse,cycleResponse]=await Promise.all([
      fetch(`${API}/sample-tests/${id}`,{cache:'no-store'}),
      fetch(`${API}/sample-tests/${id}/cycles`,{cache:'no-store'})
    ]);
    const test=await testResponse.json().catch(()=>({}));
    const cycles=await cycleResponse.json().catch(()=>[]);
    if(!testResponse.ok) throw new Error(test.error||'Không tải được thông tin test');
    if(!cycleResponse.ok) throw new Error(cycles.error||'Không tải được log giờ đốt');
    const hoursByDate=new Map();
    for(const cycle of Array.isArray(cycles)?cycles:[]){
      const date=sampleBurnLogDate(cycle.start_at);
      if(!date) continue;
      hoursByDate.set(date,(hoursByDate.get(date)||0)+Math.max(0,Number(cycle.duration_seconds||0))/3600);
    }
    if(!hoursByDate.size){
      const seconds=Math.max(0,Number(test.burn_total_seconds||parseSampleBurnTime(test.total_burn_time||'')));
      const date=sampleBurnLogDate(test.start_datetime||test.test_date)||todayISO();
      if(seconds>0) hoursByDate.set(date,seconds/3600);
    }
    sampleDailyLogs=[...hoursByDate.entries()]
      .sort(([dateA],[dateB])=>dateA.localeCompare(dateB))
      .map(([date,hours])=>({date,hours}));
    sampleDailyBurnTargetId=Number(id);
    openSampleDailyBurnModal();
  }catch(error){ alert('✕ '+error.message); }
}

async function applySampleDailyBurnLogs(){
  const targetId=sampleDailyBurnTargetId;
  if(targetId){
    const button=document.getElementById('applySampleDailyBurnBtn');
    if(button) button.disabled=true;
    try{
      const cycles=sampleDailyLogs.map((log,index)=>({
        cycle_no:index+1,
        phase:'BURN',
        start_at:`${log.date}T00:00`,
        end_at:`${log.date}T00:00`,
        duration_seconds:Math.round(Number(log.hours||0)*3600)
      }));
      const updated=await patchSampleInline(targetId,{cycle_segments:cycles});
      sampleCycleRowsById.set(targetId,updated.cycles||[]);
      sampleDailyBurnTargetId=0;
      closeSampleDailyBurnModal();
      await loadSampleTests();
    }catch(error){
      alert('✕ '+error.message);
    }finally{
      if(button) button.disabled=false;
    }
    return;
  }
  const totalHours = sampleDailyLogs.reduce((sum, log) => sum + Number(log.hours || 0), 0);
  sampleCycleState.segments = sampleDailyLogs.map((log,index)=>({
    cycle_no:index+1, phase:'BURN', start_at:`${log.date}T00:00`, end_at:`${log.date}T00:00`,
    duration_seconds:Math.round(Number(log.hours||0)*3600)
  }));
  sampleCycleState.cycleNo = sampleCycleState.segments.length;
  sampleCycleState.totalBurnSeconds = Math.round(totalHours*3600);
  sampleCycleState.phaseElapsed = sampleCycleState.totalBurnSeconds;
  sampleBurnTimeEditing = false;
  syncSampleCycleUI();
  renderSampleCycleLog();
  closeSampleDailyBurnModal();
}

function syncManualSampleBurnTime(){
  const input = document.getElementById('sampleBurnTime');
  if(!input) return;
  const seconds = parseSampleBurnTime(input.value);
  if(seconds <= 0) return;
  if(sampleCycleTimerHandle){
    clearInterval(sampleCycleTimerHandle);
    sampleCycleTimerHandle = null;
  }
  sampleCycleState.running = false;
  sampleCycleState.phase = 'BURN';
  sampleCycleState.lastTick = null;
  sampleCycleState.currentPhaseStartedAt = null;
  sampleCycleState.timerCheckpointAt = new Date().toISOString();
  sampleCycleState.totalBurnSeconds = seconds;
  sampleCycleState.phaseElapsed = seconds;
  sampleBurnTimeEditing = false;
  syncSampleCycleUI();
  persistSampleTimerState();
}

function syncSampleCycleUI(){
  const phaseText = document.getElementById('sampleCyclePhaseText');
  const phaseCounter = document.getElementById('sampleCycleCounter');
  const totalEl = document.getElementById('sampleCycleTotal');
  const currentEl = document.getElementById('sampleCycleCurrent');
  const remainingEl = document.getElementById('sampleCycleRemaining');
  const primaryBtn = document.getElementById('sampleCyclePrimaryBtn');
  const finishBtn = document.getElementById('sampleCycleFinishBtn');
  if(!phaseText || !phaseCounter || !totalEl || !currentEl || !remainingEl) return;

  const totalBurn = sampleCycleState.totalBurnSeconds;
  const isRest = sampleCycleState.phase === 'REST';
  phaseText.textContent = sampleCycleState.finished ? 'Đã kết thúc' : (isRest ? 'Đang nghỉ' : (sampleCycleState.running ? 'Đang đốt' : 'Chờ bắt đầu'));
  phaseCounter.textContent = `${sampleCycleState.cycleNo} chu kỳ`;
  totalEl.textContent = formatSampleDuration(totalBurn);
  currentEl.textContent = sampleCycleState.finished ? 'Đã kết thúc' : (isRest ? 'Nghỉ' : (sampleCycleState.running ? 'Đốt' : 'Dừng'));
  remainingEl.textContent = isRest ? '—' : formatSampleDuration(Math.max(0, sampleCycleState.phaseElapsed || 0));
  const burnInput = document.getElementById('sampleBurnTime');
  if(burnInput && !sampleBurnTimeEditing && document.activeElement !== burnInput){
    burnInput.value = formatSampleDuration(totalBurn);
  }

  if(primaryBtn){
    primaryBtn.disabled = sampleCycleState.finished;
    primaryBtn.textContent = sampleCycleState.running ? '⏸ Bắt đầu nghỉ' : (isRest ? '▶ Tiếp tục đốt' : '🔥 Bắt đầu đốt');
  }
  if(finishBtn){
    finishBtn.hidden = false;
    finishBtn.disabled = sampleCycleState.finished || totalBurn <= 0;
  }
}

function handleSampleCyclePrimaryAction(){
  if(sampleCycleState.finished) return;
  if(sampleCycleState.running){ pauseSampleCycleForRest(); return; }
  if(sampleCycleState.phase === 'REST'){ resumeSampleCycleFromRest(); return; }
  startSampleCycleTimer();
}


async function persistSampleTimerState(){
  const sampleId = Number(document.getElementById('sampleId').value || 0);
  if(!sampleId) return;
  const payload = {
    is_running: sampleCycleState.running ? 1 : 0,
    current_phase: sampleCycleState.phase,
    phase_started_at: sampleCycleState.running ? (sampleCycleState.timerCheckpointAt || sampleCycleState.currentPhaseStartedAt || new Date().toISOString()) : null,
    phase_elapsed_seconds: Math.max(0, Math.round(sampleCycleState.phaseElapsed || 0)),
    total_burn_seconds: Math.max(0, Math.round(sampleCycleState.totalBurnSeconds || 0)),
    total_burn_time: formatSampleDuration(sampleCycleState.totalBurnSeconds || 0)
  };
  try {
    await fetch(`${API}/sample-tests/${sampleId}/timer`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (_e) {
    // silent fail: timer state is best-effort and should not block UI
  }
  sampleCycleState.timerCheckpointAt = sampleCycleState.running ? (sampleCycleState.timerCheckpointAt || new Date().toISOString()) : new Date().toISOString();
}

async function pauseSampleCycleForRest(){
  if(!sampleCycleState.running) return;
  if(sampleCycleTimerHandle){ clearInterval(sampleCycleTimerHandle); sampleCycleTimerHandle = null; }

  const now = new Date();
  const startedAt = sampleCycleState.currentPhaseStartedAt || sampleCycleState.timerCheckpointAt || now.toISOString();
  const durationSeconds = Math.max(0, Math.round((now.getTime() - new Date(startedAt).getTime()) / 1000));
  sampleCycleState.running = false;
  sampleCycleState.lastTick = null;
  sampleCycleState.phase = 'REST';
  sampleCycleState.phaseElapsed = Math.max(0, Number(sampleCycleState.phaseElapsed || 0) + durationSeconds);

  const sampleId = Number(document.getElementById('sampleId').value || 0);
  if(sampleId){
    const payload = {
      cycle_no: (sampleCycleState.cycleNo || 0) + 1,
      phase: 'BURN',
      start_at: new Date(startedAt).toISOString(),
      end_at: now.toISOString(),
      duration_seconds: durationSeconds,
      total_burn_seconds: Math.round(sampleCycleState.totalBurnSeconds || 0),
      phase_elapsed_seconds: 0,
      end_datetime: null
    };
    try {
      await fetch(`${API}/sample-tests/${sampleId}/cycles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (_e) {}
  }

  sampleCycleState.cycleNo += 1;
  sampleCycleState.currentPhaseStartedAt = null;
  sampleCycleState.timerCheckpointAt = now.toISOString();
  sampleCycleState.totalBurnSeconds = Math.max(0, Math.round(sampleCycleState.totalBurnSeconds || 0) + durationSeconds);
  applySampleCycleToInput();
  await persistSampleTimerState();
  syncSampleCycleUI();
  renderSampleCycleLog();
}

function resumeSampleCycleFromRest(){
  if(sampleCycleState.running) return;
  if(sampleCycleState.phase !== 'REST' && sampleCycleState.totalBurnSeconds > 0){
    sampleCycleState.phase = 'BURN';
  }
  sampleCycleState.running = true;
  sampleCycleState.phase = 'BURN';
  sampleCycleState.lastTick = Date.now();
  sampleCycleState.currentPhaseStartedAt = new Date().toISOString();
  sampleCycleState.timerCheckpointAt = sampleCycleState.currentPhaseStartedAt;
  persistSampleTimerState();
  syncSampleCycleUI();
  if(!sampleCycleTimerHandle) sampleCycleTimerHandle = setInterval(() => {
    tickSampleCycleTimer();
    persistSampleTimerState();
  }, 1000);
}

async function finishSampleTest(){
  if(sampleCycleState.finished) return;
  if(sampleCycleState.running){
    await pauseSampleCycleForRest();
  }
  const endInput = document.getElementById('sampleEnd');
  if(endInput && !endInput.value){
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const local = new Date(now.getTime() - offset * 60000);
    endInput.value = local.toISOString().slice(0, 16);
  }
  sampleCycleState.running = false;
  sampleCycleState.phase = 'REST';
  sampleCycleState.finished = true;
  sampleCycleState.timerCheckpointAt = new Date().toISOString();
  sampleCycleState.currentPhaseStartedAt = null;
  applySampleCycleToInput();
  const resultInput = document.getElementById('sampleResult');
  if(resultInput && !resultInput.value) resultInput.value = 'PENDING';
  await persistSampleTimerState();
  syncSampleCycleUI();
  await saveSampleTest();
}

function recordSampleCycleSegment(phase, startAt, endAt, durationSeconds){
  if(!phase || !startAt || !endAt) return;
  const normalizedPhase = String(phase).toUpperCase();
  if(normalizedPhase !== 'BURN') return;
  const secs = Math.max(0, Math.round(Number(durationSeconds) || 0));
  if(!secs) return;
  const record = {
    cycle_no: sampleCycleState.cycleNo || 1,
    phase: 'BURN',
    start_at: new Date(startAt).toISOString(),
    end_at: new Date(endAt).toISOString(),
    duration_seconds: secs
  };
  sampleCycleState.segments.push(record);
}

function finalizeCurrentSampleCycleSegment(){
  if(!sampleCycleState.currentPhaseStartedAt) return;
  const now = new Date();
  const durationSeconds = Math.max(0, Math.round((now.getTime() - new Date(sampleCycleState.currentPhaseStartedAt).getTime()) / 1000));
  if(durationSeconds > 0){
    recordSampleCycleSegment(sampleCycleState.phase, sampleCycleState.currentPhaseStartedAt, now, durationSeconds);
  }
  sampleCycleState.currentPhaseStartedAt = null;
}

function tickSampleCycleTimer(){
  if(!sampleCycleState.running) return;
  const now = Date.now();
  if(!sampleCycleState.lastTick) sampleCycleState.lastTick = now;
  const elapsed = Math.max(0, (now - sampleCycleState.lastTick) / 1000);
  sampleCycleState.lastTick = now;

  if(!sampleCycleState.currentPhaseStartedAt) {
    sampleCycleState.currentPhaseStartedAt = new Date(now).toISOString();
  }

  sampleCycleState.phaseElapsed = (sampleCycleState.phaseElapsed || 0) + elapsed;
  sampleCycleState.totalBurnSeconds = (sampleCycleState.totalBurnSeconds || 0) + elapsed;
  syncSampleCycleUI();
}

// Dừng timer khi hết chu kỳ và lưu thông tin chu kỳ vào database
async function finalizeSampleCycleOnComplete(endAt){
  const startAt = sampleCycleState.currentPhaseStartedAt;
  const durationSeconds = SAMPLE_BURN_CYCLE_SECONDS;
  recordSampleCycleSegment('BURN', startAt, endAt, durationSeconds);
  sampleCycleState.cycleNo += 1;
  sampleCycleState.phase = 'REST';
  sampleCycleState.phaseElapsed = 0;
  sampleCycleState.currentPhaseStartedAt = endAt;

  // Dừng đồng hồ
  if(sampleCycleTimerHandle){ clearInterval(sampleCycleTimerHandle); sampleCycleTimerHandle = null; }
  sampleCycleState.running = false;
  sampleCycleState.lastTick = null;
  hideSampleCycleReminder();
  sampleCycleReminderFired = false;

  const endInput = document.getElementById('sampleEnd');
  if(endInput && !endInput.value) {
    const d = new Date(endAt);
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - offset * 60000);
    endInput.value = local.toISOString().slice(0, 16);
  }
  applySampleCycleToInput();
  syncSampleCycleUI();
  renderSampleCycleLog();
  document.getElementById('sampleStart')?.dispatchEvent(new Event('change'));

  // Lưu chu kỳ vào database
  const sampleId = Number(document.getElementById('sampleId').value || 0);
  const msg = document.getElementById('sampleMsg');
  if(!sampleId){
    if(msg){ msg.className = 'msg ok show'; msg.textContent = '✓ Đã kết thúc chu kỳ. Lưu hồ sơ để ghi log vào hệ thống.'; }
    return;
  }
  try{
    const payload = {
      cycle_no: sampleCycleState.cycleNo,
      phase: 'BURN',
      start_at: startAt,
      end_at: endAt,
      duration_seconds: durationSeconds,
      total_burn_seconds: Math.round(sampleCycleState.totalBurnSeconds),
      phase_elapsed_seconds: 0,
      end_datetime: document.getElementById('sampleEnd')?.value || null
    };
    const r = await fetch(`${API}/sample-tests/${sampleId}/cycles`, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)
    });
    const d = await r.json();
    if(!r.ok) throw new Error(d.error || 'Lưu chu kỳ thất bại');
    if(Array.isArray(d.cycles)) sampleCycleState.segments = d.cycles;
    renderSampleCycleLog();
    if(msg){ msg.className = 'msg ok show'; msg.textContent = `✓ Đã kết thúc chu kỳ ${sampleCycleState.cycleNo} và lưu vào database.`; }
    await loadSampleTests();
  }catch(e){
    if(msg){ msg.className = 'msg err show'; msg.textContent = '✕ ' + e.message; }
  }
}

function startSampleCycleTimer(){
  if(sampleCycleState.running || sampleCycleState.finished) return;
  sampleCycleState.running = true;
  sampleCycleState.lastTick = Date.now();
  sampleCycleState.currentPhaseStartedAt = sampleCycleState.currentPhaseStartedAt || new Date().toISOString();
  sampleCycleState.timerCheckpointAt = sampleCycleState.currentPhaseStartedAt;
  const startInput = document.getElementById('sampleStart');
  if(startInput && !startInput.value){
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const local = new Date(now.getTime() - offset * 60000);
    startInput.value = local.toISOString().slice(0, 16);
  }
  const endInput = document.getElementById('sampleEnd');
  if(endInput) endInput.value = '';
  if(!sampleCycleTimerHandle) sampleCycleTimerHandle = setInterval(() => {
    tickSampleCycleTimer();
    persistSampleTimerState();
  }, 1000);
  persistSampleTimerState();
  syncSampleCycleUI();
}

function resetSampleCycleTimer(){
  if(sampleCycleTimerHandle){ clearInterval(sampleCycleTimerHandle); sampleCycleTimerHandle = null; }
  sampleCycleState = {
    totalBurnSeconds: 0,
    phase: 'BURN',
    phaseElapsed: 0,
    cycleNo: 0,
    running: false,
    lastTick: null,
    segments: [],
    currentPhaseStartedAt: null
  };
  document.getElementById('sampleBurnTime').value = '';
  sampleDailyLogs = [];
  renderSampleDailyLogs();
  syncSampleCycleUI();
}

function applySampleCycleToInput(){
  const value = formatSampleDuration(sampleCycleState.totalBurnSeconds);
  document.getElementById('sampleBurnTime').value = value;
}

async function saveSampleTest(){
  if(sampleTestSaving) return;
  const msg = document.getElementById('sampleMsg');
  msg.textContent = ''; msg.className = 'msg';
  if(sampleCycleState.running && sampleCycleState.currentPhaseStartedAt){
    const now = new Date();
    const finalSeconds = Math.max(0, Math.round((now.getTime() - new Date(sampleCycleState.currentPhaseStartedAt).getTime()) / 1000));
    if(finalSeconds > 0){
      recordSampleCycleSegment(sampleCycleState.phase, sampleCycleState.currentPhaseStartedAt, now, finalSeconds);
    }
    sampleCycleState.currentPhaseStartedAt = null;
    sampleCycleState.running = false;
    if(sampleCycleTimerHandle){ clearInterval(sampleCycleTimerHandle); sampleCycleTimerHandle = null; }
  }
  const dailyTotalHours = sampleDailyLogs.reduce((sum, log) => sum + Number(log.hours || 0), 0);
  const manualSeconds = dailyTotalHours > 0 ? Math.round(dailyTotalHours * 3600) : parseSampleBurnTime(document.getElementById('sampleBurnTime').value);
  if(manualSeconds > 0){
    sampleCycleState.totalBurnSeconds = manualSeconds;
    sampleCycleState.phaseElapsed = manualSeconds;
    sampleCycleState.running = false;
    sampleCycleState.currentPhaseStartedAt = null;
  }
  applySampleCycleToInput();
  const totalBurnValue = document.getElementById('sampleBurnTime').value.trim();
  const payload = {
    customer_id: document.getElementById('sampleCustomer').value || null,
    purchase_order_id: document.getElementById('samplePO').value || null,
    product_code: document.getElementById('sampleProductCode').value.trim() || document.getElementById('sampleProductName').value.trim(),
    product_name: document.getElementById('sampleProductName').value.trim(),
    wick_spec: document.getElementById('sampleWick').value.trim(),
    start_datetime: document.getElementById('sampleStart').value || null,
    end_datetime: document.getElementById('sampleEnd').value || null,
    total_burn_time: totalBurnValue || formatSampleDuration(sampleCycleState.totalBurnSeconds) || null,
    tester: document.getElementById('sampleTester').value.trim() || null,
    approved: document.getElementById('sampleApproved').value.trim() || null,
    note: document.getElementById('sampleNotes').value.trim() || null,
    test_result: document.getElementById('sampleResult').value || 'PENDING',
    cycle_segments: buildSampleCycleSegmentsList()
  };
  if(!payload.purchase_order_id){ msg.className = 'msg err show'; msg.textContent = 'PO / Đơn hàng là bắt buộc.'; return; }
  if(!payload.product_name){ msg.className = 'msg err show'; msg.textContent = 'Quy cách là bắt buộc.'; return; }
  if(!payload.wick_spec){ msg.className = 'msg err show'; msg.textContent = 'Bấc là bắt buộc.'; return; }
  sampleTestSaving = true;
  document.getElementById('sampleTestSaveBtn').disabled = true;
  try{
    const id = document.getElementById('sampleId').value;
    const r = await fetch(`${API}/sample-tests${id ? '/' + id : ''}`, { method: id ? 'PUT' : 'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
    const d = await r.json();
    if(!r.ok) throw new Error(d.error || 'Lưu thất bại');
    document.getElementById('sampleId').value = d.id;
    await loadSampleTests();
    sampleTestSaving = false;
    closeSampleModal();
  }catch(e){ msg.className = 'msg err show'; msg.textContent = '✕ ' + e.message; }
  finally{
    sampleTestSaving = false;
    document.getElementById('sampleTestSaveBtn').disabled = false;
  }
}// ==================== SAMPLE — PAGINATION ====================
let sampleLastLoadedRows = [];
let sampleCurrentPage = readSavedPage('sample-tests');
const SAMPLE_PAGE_SIZE = 10;
let sampleExpandedCycleId = 0;
const sampleCycleRowsById = new Map();
const sampleTimerBaseSeconds = new Map();

function syncSampleSearchClear(){
  const input = document.getElementById('sampleSearch');
  const clearBtn = document.getElementById('sampleSearchClear');
  if(!input || !clearBtn) return;
  clearBtn.disabled = !(input.value || '').trim();
}

function clearSampleSearch(){
  const input = document.getElementById('sampleSearch');
  if(!input) return;
  input.value = '';
  syncSampleSearchClear();
  clearTimeout(window._sampleSearchDebounce);
  window._sampleSearchDebounce = setTimeout(() => loadSampleTests(true), 150);
  input.focus();
}

async function loadSampleTests(resetPage = false){
  try{
    const q = document.getElementById('sampleSearch')?.value.trim() || '';
    const response = await fetch(`${API}/sample-tests${q ? '?q=' + encodeURIComponent(q) : ''}`);
    const rows = await response.json();
    if(!response.ok) throw new Error(rows.error || 'Không tải được danh sách test hàng mẫu');
    const resultPriority = { BURNING: 0, PENDING: 1, PASS: 2, FAIL: 2 };
    sampleLastLoadedRows = (Array.isArray(rows) ? rows : [])
      .map((row, index) => ({ row, index }))
      .sort((a, b) => {
        const resultA = String(a.row.test_result || 'PENDING').toUpperCase();
        const resultB = String(b.row.test_result || 'PENDING').toUpperCase();
        return (resultPriority[resultA] ?? 2) - (resultPriority[resultB] ?? 2) || a.index - b.index;
      })
      .map(({ row }) => row);
    sampleTests = sampleLastLoadedRows;
    if(resetPage) sampleCurrentPage = 1;
    renderSamplePage();
    syncSampleSelectAll();
    updateSampleLabelsButton();
    syncSampleSearchClear();
  }catch(e){
    document.getElementById('sampleListBody').innerHTML =
      `<tr><td colspan="15" class="module-empty">Lỗi tải dữ liệu: ${sampleEsc(e.message)}</td></tr>`;
  }
}

function renderSamplePage(){
  const rows = sampleLastLoadedRows;
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / SAMPLE_PAGE_SIZE));

  if(sampleCurrentPage > totalPages) sampleCurrentPage = totalPages;
  if(sampleCurrentPage < 1) sampleCurrentPage = 1;
  savePage('sample-tests', sampleCurrentPage);

  const start = (sampleCurrentPage - 1) * SAMPLE_PAGE_SIZE;
  const pageRows = rows.slice(start, start + SAMPLE_PAGE_SIZE);

  document.getElementById('sampleSummary').textContent = `${total} hồ sơ`;
  document.getElementById('sampleCountLabel').textContent = `${total} hồ sơ`;
  const passCount = rows.filter(row => String(row.test_result || '').toUpperCase() === 'PASS').length;
  const failCount = rows.filter(row => String(row.test_result || '').toUpperCase() === 'FAIL').length;
  const pendingCount = rows.filter(row => !row.test_result || String(row.test_result).toUpperCase() === 'PENDING').length;
  const burningCount = rows.filter(row => String(row.test_result || '').toUpperCase() === 'BURNING').length;
  const sampleStats = {
    sampleTestListTotal: total,
    sampleTestListPass: passCount,
    sampleTestListFail: failCount,
    sampleTestListPending: pendingCount,
    sampleTestListBurning: burningCount
  };
  Object.entries(sampleStats).forEach(([id, value]) => { document.getElementById(id).textContent = value; });
  document.getElementById('samplePageLabel').textContent = `${sampleCurrentPage} / ${totalPages}`;
  document.getElementById('samplePrevBtn').disabled = sampleCurrentPage <= 1;
  document.getElementById('sampleNextBtn').disabled = sampleCurrentPage >= totalPages;

  const b = document.getElementById('sampleListBody');
const displayDate = (x) => {
  const s = String(x.start_datetime || '').trim();
  if(s) return s.slice(0,10);
  return x.test_date || '—';
};
  const stamp = (v) => {
    const r = String(v||'PENDING').toUpperCase();
    if(r === 'PASS') return '<span class="stamp pass">PASS</span>';
    if(r === 'FAIL') return '<span class="stamp fail">FAIL</span>';
    if(r === 'BURNING') return `<span class="stamp burning">${tl('🔥 BURNING')}</span>`;
    return '<span class="stamp pending">PENDING</span>';
  };
  const fmtDT = (v) => {
    if(!v) return '—';
    return String(v).replace('T',' ').slice(0,16);
  };

  const todayStr = todayISO();
  b.innerHTML = pageRows.length ? pageRows.map(x => {
    const sampleThumb = x.last_photo_url || '';
    const checked = sampleSelectedIds.has(Number(x.id)) ? 'checked' : '';
    const rowDate = displayDate(x);
    const isToday = rowDate === todayStr;
    const startTime = fmtDT(x.start_datetime);
    const endTime = fmtDT(x.end_datetime);
    const poCell = `<div class="sample-po-wrap"><button type="button" class="sample-po-link" data-sample-id="${x.id}" title="Bấm để sửa" onclick="event.stopPropagation();openSampleModal({id:${x.id}})">${sampleEsc(x.po_number||'—')}</button><div class="sample-po-thumb" style="${sampleThumb ? '' : 'display:none'}"><img src="${sampleEsc(sampleThumb)}" alt="${sampleEsc(x.po_number||'PO')}" onerror="this.parentElement.style.display='none'"></div></div>`;
    const cell=(display,extraClass='',label='') => `<td class="sample-editable-cell ${extraClass}" data-label="${label}"><span>${display || '—'}</span></td>`;
    return `
    <tr data-sample-row="${x.id}" class="${isToday ? 'row-today' : ''}" title="Bấm để sửa" onclick="if(!event.target.closest('button,input,a,img,.sample-total-burn-cell'))openSampleModal({id:${x.id}})">
      <td data-label="Chọn" style="text-align:center">
        <input type="checkbox" class="sample-row-check" data-id="${x.id}" ${checked} onchange="toggleSampleRow(this)">
        <div class="sample-mobile-heading">
          <span class="sample-mobile-kicker">TEST HÀNG MẪU</span>
          <button type="button" class="sample-mobile-title" title="Bấm để sửa" onclick="event.stopPropagation();openSampleModal({id:${x.id}})">${sampleEsc(x.product_name||x.size||'Test hàng mẫu')}</button>
          <small>${sampleEsc(displayDate(x))}</small>
        </div>
      </td>
      <td data-label="Ngày">${sampleEsc(displayDate(x))}</td>
      <td data-label="Khách hàng" class="left sample-relation-cell sample-editable-cell">${sampleEsc(x.customer_name||'—')}</td>
      <td data-label="PO" class="sample-relation-cell sample-editable-cell">${poCell}</td>
      <td data-label="Ảnh đốt">
        ${sampleThumb
          ? `<button type="button" class="sample-last-photo" title="Xem ảnh đốt cuối" aria-label="Xem ảnh đốt cuối cho ${sampleEsc(x.po_number||'test hàng mẫu')}" onclick="event.stopPropagation();openSamplePhotoViewer(${x.id})"><img src="${sampleEsc(sampleThumb)}" alt="Ảnh đốt cuối" loading="lazy" onerror="this.parentElement.replaceWith(document.createTextNode('—'))"></button>`
          : '<span class="sample-last-photo-empty">—</span>'}
      </td>
      ${cell(sampleEsc(x.product_name||x.size||'—'),'left','Quy cách')}
      ${cell(sampleEsc(x.wick_spec||'—'),'','Bấc')}
      <td class="sample-editable-cell sample-dt-range" data-label="Bắt đầu - Kết thúc"><div class="test-info-primary">${sampleEsc(startTime)}</div><div class="test-info-secondary">${sampleEsc(endTime)}</div></td>
      <td data-label="Tổng đốt" class="sample-total-burn-cell" title="Bấm để nhập log giờ đốt theo ngày" onclick="event.stopPropagation();openSampleDailyBurnModalForTest(${x.id})"><b>${sampleEsc(x.total_burn_time||'00:00:00')}</b><small>📅 Log theo ngày</small></td>
      ${cell(sampleEsc(x.tester||'—'),'','Người test')}
      <td data-label="Kết quả" class="sample-result-cell">${stamp(x.test_result)}</td>
      ${cell(sampleEsc(x.approved||'—'),'','Người duyệt')}
      ${cell(sampleEsc(x.note||'—'),'sample-inline-note left','Ghi chú')}
      <td data-label="Số ảnh">${x.photo_count||0} ảnh</td>
      <td data-label="Thao tác">
        <span class="sample-row-actions">
        <button class="icon-btn" title="Sửa" data-require-auth="1"
                onclick="openSampleModal({id:${x.id}})">✏️</button>
        <button class="icon-btn" title="Nhân bản dòng"
                data-require-auth="1"
                onclick="duplicateSampleTest(${x.id})">⧉</button>
        <button class="icon-btn" title="Xuất báo cáo Excel"
                onclick="downloadSampleReport(${x.id})" style="color:#2eaa5b">💾</button>
        <button class="icon-btn danger" title="Xóa"
                onclick="deleteSampleTest(${x.id})">🗑</button>
        </span>
      </td>
    </tr>`;
  }).join('') : '<tr><td colspan="15" class="module-empty">Chưa có test hàng mẫu.</td></tr>';

  syncSampleSelectAll();
}

function sampleDateTimeLocal(value){
  const raw=String(value||'');
  if(/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T00:00`;
  if(/[zZ]|[+-]\d{2}:\d{2}$/.test(raw)){
    const date=new Date(raw);
    if(Number.isNaN(date.getTime())) return '';
    return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
  const text=raw.replace(' ','T');
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text) ? text.slice(0,16) : '';
}

async function patchSampleInline(id,payload){
  if(!Auth.isLoggedIn()) throw new Error('Vui lòng đăng nhập để chỉnh sửa.');
  const response=await fetch(`${API}/sample-tests/${id}/inline`,{
    method:'PATCH',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload)
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error||'Không lưu được thay đổi');
  return data;
}

// Thêm mới / sửa đều dùng chung một form (không sửa trực tiếp trên dòng)
async function addSampleTestRow(initial={}){
  await openSampleModal({ ...initial, id:undefined, purchase_order_id: initial.purchase_order_id || initial.poId || '' });
}

async function toggleSampleCycleDetails(id){
  if(Number(sampleExpandedCycleId)===Number(id)){
    sampleExpandedCycleId=0;
    renderSamplePage();
    return;
  }
  try{
    const response=await fetch(`${API}/sample-tests/${id}/cycles`,{cache:'no-store'});
    const cycles=await response.json();
    if(!response.ok) throw new Error(cycles.error||'Không tải được log chu kỳ');
    sampleCycleRowsById.set(Number(id),Array.isArray(cycles)?cycles:[]);
    sampleExpandedCycleId=Number(id);
    renderSamplePage();
  }catch(error){ alert('✕ '+error.message); }
}

function renderSampleCycleDetailRow(test,cycles){
  const id=Number(test.id);
  const cycleRows=cycles.length ? cycles.map((cycle,index)=>`<tr class="sample-cycle-row" data-cycle-index="${index}">
    <td>${index+1}</td>
    <td><input type="datetime-local" data-cycle-field="start_at" value="${sampleEsc(sampleDateTimeLocal(cycle.start_at))}" onchange="saveInlineSampleCycles(${id})"></td>
    <td><input type="datetime-local" data-cycle-field="end_at" value="${sampleEsc(sampleDateTimeLocal(cycle.end_at))}" onchange="saveInlineSampleCycles(${id})"></td>
    <td><input type="number" min="0" step="1" data-cycle-field="duration_seconds" value="${Math.max(0,Number(cycle.duration_seconds||0))}" onchange="saveInlineSampleCycles(${id})"></td>
    <td><button type="button" class="icon-btn danger" title="Xóa chu kỳ" onclick="removeInlineSampleCycle(${id},${index})">×</button></td>
  </tr>`).join('') : '<tr><td colspan="5" class="module-empty">Chưa có log chu kỳ.</td></tr>';
  const running=Number(test.is_running)===1;
  const timerButton=running
    ? `<button type="button" class="btn btn-ghost" onclick="pauseInlineSampleCycle(${id})">⏸ Bắt đầu nghỉ</button>`
    : `<button type="button" class="btn" onclick="startInlineSampleCycle(${id})">${String(test.current_phase||'BURN').toUpperCase()==='REST' ? '▶ Tiếp tục đốt' : '🔥 Bắt đầu đốt'}</button>`;
  const finishButton=test.end_datetime ? '' : `<button type="button" class="btn btn-ghost" onclick="finishInlineSampleTest(${id})">⏹ Kết thúc test</button>`;
  const timerStatus=running ? 'Đang đốt' : (String(test.current_phase||'').toUpperCase()==='REST' && Number(test.burn_total_seconds||0)>0 ? 'Đang nghỉ' : 'Đã dừng');
  return `<tr data-sample-cycle-detail="${id}"><td class="sample-cycle-detail-cell" colspan="15">
    <div class="sample-cycle-detail-actions"><b>Log chu kỳ · ${timerStatus} · Tổng đốt ${sampleEsc(test.total_burn_time||'00:00:00')}</b>${timerButton}${finishButton}<button type="button" class="btn btn-ghost" onclick="addInlineSampleCycle(${id})">＋ Thêm chu kỳ</button></div>
    <table class="sample-cycle-detail-table"><thead><tr><th>Lần</th><th>Bắt đầu</th><th>Kết thúc</th><th>Thời lượng (giây)</th><th></th></tr></thead><tbody>${cycleRows}</tbody></table>
  </td></tr>`;
}

async function persistInlineSampleCycles(id,cycles){
  try{
    const updated=await patchSampleInline(id,{cycle_segments:cycles});
    sampleCycleRowsById.set(Number(id),updated.cycles||[]);
    await loadSampleTests();
  }catch(error){ alert('✕ '+error.message); }
}

function readInlineSampleCycles(id){
  return [...document.querySelectorAll(`#sampleListBody tr[data-sample-cycle-detail="${id}"] .sample-cycle-row`)].map((row,index)=>{
    const value=field=>row.querySelector(`[data-cycle-field="${field}"]`)?.value || '';
    const start=value('start_at');
    return {
      cycle_no:index+1,
      phase:'BURN',
      start_at:start || new Date().toISOString(),
      end_at:value('end_at') || start || new Date().toISOString(),
      duration_seconds:Math.max(0,Math.round(Number(value('duration_seconds')||0)))
    };
  });
}

function saveInlineSampleCycles(id){
  persistInlineSampleCycles(id,readInlineSampleCycles(id));
}

function addInlineSampleCycle(id){
  const cycles=sampleCycleRowsById.get(Number(id))||[];
  const now=new Date().toISOString();
  persistInlineSampleCycles(id,[...cycles,{cycle_no:cycles.length+1,phase:'BURN',start_at:now,end_at:now,duration_seconds:0}]);
}

function removeInlineSampleCycle(id,index){
  const cycles=(sampleCycleRowsById.get(Number(id))||[]).filter((_cycle,i)=>i!==index);
  persistInlineSampleCycles(id,cycles);
}

async function startInlineSampleCycle(id){
  if(!Auth.isLoggedIn()){ alert('Vui lòng đăng nhập để cập nhật chu kỳ đốt.'); return; }
  const row=sampleLastLoadedRows.find(item=>Number(item.id)===Number(id));
  if(!row) return;
  const now=new Date();
  const startAt=now.toISOString();
  const totalSeconds=Math.max(0,Number(row.burn_total_seconds||parseSampleBurnTime(row.total_burn_time||'')));
  try{
    if(!row.start_datetime) await patchSampleInline(id,{start_datetime:new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16)});
    if(row.end_datetime) await patchSampleInline(id,{end_datetime:null});
    if(String(row.test_result||'').toUpperCase()!=='BURNING') await patchSampleInline(id,{test_result:'BURNING'});
    const response=await fetch(`${API}/sample-tests/${id}/timer`,{
      method:'PATCH',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({is_running:1,current_phase:'BURN',phase_started_at:startAt,phase_elapsed_seconds:0,total_burn_seconds:totalSeconds,total_burn_time:formatSampleDuration(totalSeconds)})
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(result.error||'Không khởi động được đồng hồ đốt');
    sampleTimerBaseSeconds.set(Number(id),totalSeconds);
    await loadSampleTests();
  }catch(error){ alert('✕ '+error.message); }
}

async function pauseInlineSampleCycle(id){
  if(!Auth.isLoggedIn()){ alert('Vui lòng đăng nhập để cập nhật chu kỳ đốt.'); return; }
  const row=sampleLastLoadedRows.find(item=>Number(item.id)===Number(id));
  if(!row) return false;
  const now=new Date();
  const startAt=row.phase_started_at || now.toISOString();
  const duration=Math.max(0,Math.round((now.getTime()-new Date(startAt).getTime())/1000));
  const base=sampleTimerBaseSeconds.has(Number(id))
    ? sampleTimerBaseSeconds.get(Number(id))
    : Math.max(0,Number(row.burn_total_seconds||0)-Number(row.phase_elapsed_seconds||0));
  const total=base+duration;
  const cycles=sampleCycleRowsById.get(Number(id))||[];
  try{
    const response=await fetch(`${API}/sample-tests/${id}/cycles`,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({cycle_no:cycles.length+1,start_at:startAt,end_at:now.toISOString(),duration_seconds:duration,total_burn_seconds:total,phase_elapsed_seconds:0})
    });
    const updated=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(updated.error||'Không lưu được chu kỳ đốt');
    sampleCycleRowsById.set(Number(id),updated.cycles||[]);
    sampleTimerBaseSeconds.set(Number(id),total);
    await loadSampleTests();
    return true;
  }catch(error){ alert('✕ '+error.message); return false; }
}

async function finishInlineSampleTest(id){
  if(!Auth.isLoggedIn()){ alert('Vui lòng đăng nhập để kết thúc test.'); return; }
  const row=sampleLastLoadedRows.find(item=>Number(item.id)===Number(id));
  if(!row) return;
  if(Number(row.is_running)===1 && !await pauseInlineSampleCycle(id)) return;
  const now=new Date();
  const localNow=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16);
  try{
    await patchSampleInline(id,{end_datetime:localNow});
    const response=await fetch(`${API}/sample-tests/${id}/timer`,{
      method:'PATCH',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({is_running:0,current_phase:'REST',phase_elapsed_seconds:0})
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.error||'Không thể kết thúc test');
    await loadSampleTests();
  }catch(error){ alert('✕ '+error.message); }
}

// ==================== SAMPLE — CHỌN NHIỀU ĐỂ IN TEM ====================
let sampleSelectedIds = new Set();

function toggleSampleRow(cb){
  const id = Number(cb?.dataset?.id || 0);
  if(!id) return;
  if(cb.checked) sampleSelectedIds.add(id); else sampleSelectedIds.delete(id);
  syncSampleSelectAll();
  updateSampleLabelsButton();
}

function toggleSampleSelectAll(checked){
  const pageRows = getSamplePageRows();
  pageRows.forEach(x => {
    const id = Number(x.id);
    if(checked) sampleSelectedIds.add(id); else sampleSelectedIds.delete(id);
  });
  document.querySelectorAll('#sampleListBody .sample-row-check').forEach(cb => {
    cb.checked = checked;
  });
  updateSampleLabelsButton();
}

function getSamplePageRows(){
  const total = sampleLastLoadedRows.length;
  const totalPages = Math.max(1, Math.ceil(total / SAMPLE_PAGE_SIZE));
  const page = Math.min(Math.max(1, sampleCurrentPage), totalPages);
  const start = (page - 1) * SAMPLE_PAGE_SIZE;
  return sampleLastLoadedRows.slice(start, start + SAMPLE_PAGE_SIZE);
}

function syncSampleSelectAll(){
  const all = document.getElementById('sampleSelectAll');
  if(!all) return;
  const pageRows = getSamplePageRows();
  const selectedOnPage = pageRows.filter(x => sampleSelectedIds.has(Number(x.id))).length;
  all.checked = pageRows.length > 0 && selectedOnPage === pageRows.length;
  all.indeterminate = selectedOnPage > 0 && selectedOnPage < pageRows.length;
}

function updateSampleLabelsButton(){
  const count = sampleSelectedIds.size;
  const pdfBtn = document.getElementById('sampleLabelsBtn');
  const xlsxBtn = document.getElementById('sampleLabelsXlsxBtn');
  const duplicateBtn = document.getElementById('sampleDuplicateBtn');
  if(pdfBtn) pdfBtn.textContent = count ? `🏷️ In tem (${count})` : '🏷️ In tem';
  if(xlsxBtn) xlsxBtn.textContent = count ? `📊 Tem Excel (${count})` : '📊 Tem Excel';
  if(pdfBtn) pdfBtn.disabled = count === 0;
  if(xlsxBtn) xlsxBtn.disabled = count === 0;
  if(duplicateBtn){
    duplicateBtn.disabled = count === 0;
    duplicateBtn.textContent = count ? `⧉ Nhân bản (${count})` : '⧉ Nhân bản';
  }
}

async function duplicateSampleTest(id){
  if(!id) return;
  const row=sampleLastLoadedRows.find(x=>Number(x.id)===Number(id));
  const label=row?.po_number ? `PO ${row.po_number}` : `test #${id}`;
  if(!confirm(`Nhân bản dòng ${label}?`)) return;
  try{
    const res=await fetch(`${API}/sample-tests/${id}/duplicate`,{method:'POST'});
    const data=await res.json().catch(()=>({}));
    if(!res.ok) throw new Error(data.error||'Nhân bản thất bại');
    await loadSampleTests(true);
  }catch(e){
    alert('✕ '+e.message);
  }
}

async function duplicateSelectedSampleTests(){
  const ids=[...sampleSelectedIds];
  if(!ids.length){ alert('Vui lòng chọn ít nhất 1 dòng để nhân bản.'); return; }
  if(!confirm(`Nhân bản ${ids.length} dòng đang tích?`)) return;
  const btn=document.getElementById('sampleDuplicateBtn');
  if(btn) btn.disabled=true;
  let duplicated=0;
  const errors=[];
  try{
    for(const id of ids){
      try{
        const res=await fetch(`${API}/sample-tests/${id}/duplicate`,{method:'POST'});
        const data=await res.json().catch(()=>({}));
        if(!res.ok) throw new Error(data.error||`Không nhân bản được test #${id}`);
        duplicated++;
      }catch(e){ errors.push(e.message); }
    }
    sampleSelectedIds.clear();
    await loadSampleTests(true);
    if(errors.length) alert(`Đã nhân bản ${duplicated}/${ids.length} dòng.\n${errors.join('\n')}`);
  }finally{
    updateSampleLabelsButton();
  }
}

async function downloadSampleLabels(format){
  const ids = [...sampleSelectedIds];
  if(!ids.length){ alert('Vui lòng chọn ít nhất 1 mã hàng để in tem.'); return; }
  const btn = format === 'pdf' ? document.getElementById('sampleLabelsBtn') : document.getElementById('sampleLabelsXlsxBtn');
  const old = btn ? btn.textContent : '';
  if(btn){ btn.disabled = true; btn.textContent = 'Đang tạo tem...'; }
  try{
    const res = await fetch(`${API}/sample-tests/labels.${format}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids })
    });
    if(!res.ok){ const d = await res.json().catch(() => ({})); throw new Error(d.error || 'Tạo tem thất bại'); }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = m ? decodeURIComponent(m[1]) : `InTem_TestDot.${format}`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }catch(err){ alert(err.message); }
  finally{ if(btn){ btn.disabled = false; btn.textContent = old; } updateSampleLabelsButton(); }
}

// Dùng chung cho tooltip ảnh ở Dashboard và các danh sách test.
// Hàm phải ở phạm vi toàn cục vì listener hover Dashboard được đăng ký bên ngoài renderSamplePage().
function getLastPhotoFromBurnRecord(r){
  if(!r) return '';
  const photoSlots = getPhotoSlots(r);
  let lastUrl = '';
  let lastSlot = -1;
  for(const slot of photoSlots){
    const url = r[slot];
    if(url){
      const num = Number(String(slot).match(/\d+$/)?.[0] || 0);
      if(num > lastSlot){ lastSlot = num; lastUrl = url; }
    }
  }
  if(!lastUrl && Array.isArray(r.photos)){
    const photos = [...r.photos].sort((a,b) => Number(b.slot || 0) - Number(a.slot || 0));
    const first = photos.find(p => p && (p.file_url || p.url || p.image_url)) || null;
    lastUrl = first ? (first.file_url || first.url || first.image_url) : '';
  }
  return lastUrl;
}

document.addEventListener('mouseover', async (event) => {
  const homeLink = event.target.closest('.home-recent-link');
  if(!homeLink) return;
  const homeWrap = homeLink.closest('.home-link-wrap');
  if(!homeWrap) return;
  const homeThumb = homeWrap.querySelector('.home-link-thumb');
  const homeImg = homeWrap.querySelector('img[data-home-preview]');
  if(!homeThumb || !homeImg) return;
  const source = homeLink.dataset.source || 'burn';
  const recentId = Number(homeLink.dataset.id || 0);
  if(!recentId || homeImg.dataset.loaded === '1') return;
  try{
    const url = source === 'sample' ? `${API}/sample-tests/${recentId}` : `${API}/po-details/${recentId}`;
    const res = await fetch(url, { cache: 'no-store' });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Không tải được ảnh');
    let imgSrc = '';
    if(source === 'sample'){
      const photos = Array.isArray(data.photos) ? data.photos : [];
      const last = [...photos].sort((a,b) => Number(b.slot || 0) - Number(a.slot || 0)).find(p => p && (p.file_url || p.url || p.image_url)) || null;
      imgSrc = last ? (last.file_url || last.url || last.image_url) : '';
    } else {
      imgSrc = getLastPhotoFromBurnRecord(data);
    }
    if(!imgSrc){ homeThumb.style.display = 'none'; homeImg.dataset.loaded = '1'; return; }
    homeImg.src = imgSrc;
    homeThumb.style.display = 'block';
    homeImg.dataset.loaded = '1';
  }catch(_){
    homeThumb.style.display = 'none';
    homeImg.dataset.loaded = '1';
  }
});

document.getElementById('samplePrevBtn')?.addEventListener('click', () => {
  if(sampleCurrentPage > 1){ sampleCurrentPage--; savePage('sample-tests', sampleCurrentPage); renderSamplePage(); }
});
document.getElementById('sampleNextBtn')?.addEventListener('click', () => {
  const totalPages = Math.max(1, Math.ceil(sampleLastLoadedRows.length / SAMPLE_PAGE_SIZE));
  if(sampleCurrentPage < totalPages){ sampleCurrentPage++; savePage('sample-tests', sampleCurrentPage); renderSamplePage(); }
});
let samplePhotoViewerId = null;
let samplePendingCaptureRows = [];
let samplePendingCaptureSelectedId = null;
let samplePendingCaptureSelectedTest = null;
let samplePendingCaptureLoadToken = 0;

async function loadSamplePendingCaptureTests(selectedId=samplePendingCaptureSelectedId){
  const list = document.getElementById('samplePendingCaptureTestCards');
  if(list && !samplePendingCaptureRows.length) list.innerHTML = '<div class="module-empty">Đang tải danh sách test…</div>';
  try{
    const response = await fetch(`${API}/sample-tests?result=PENDING,BURNING`, { cache:'no-store' });
    const rows = await response.json();
    if(!response.ok) throw new Error(rows.error || 'Không tải được danh sách test đang chờ hoặc đang đốt');
    samplePendingCaptureRows = Array.isArray(rows) ? rows : [];
    const selectedExists = samplePendingCaptureRows.some(row => Number(row.id) === Number(selectedId));
    samplePendingCaptureSelectedId = selectedExists ? Number(selectedId) : null;
    renderSamplePendingCaptureTests();
    if(samplePendingCaptureSelectedId) await selectSamplePendingCaptureTest(samplePendingCaptureSelectedId);
    else{
      samplePendingCaptureSelectedTest = null;
      renderSamplePendingCapturePhotos(null);
    }
  }catch(error){
    if(list) list.innerHTML = `<div class="module-empty">Không tải được danh sách: ${sampleEsc(error.message)}</div>`;
    throw error;
  }
}

function getSamplePendingCaptureRows(){
  const search = (document.getElementById('samplePendingCaptureSearch')?.value || '').trim().toLowerCase();
  return samplePendingCaptureRows.filter(row => [
    row.po_number || '',
    row.product_code || '',
    row.product_name || '',
    row.customer_name || '',
    row.wick_spec || ''
  ].join(' ').toLowerCase().includes(search));
}

function renderSamplePendingCaptureTests(){
  const list = document.getElementById('samplePendingCaptureTestCards');
  if(!list) return;
  const rows = getSamplePendingCaptureRows();
  document.getElementById('samplePendingCaptureCount').textContent = `${rows.length} mã Pending/đang đốt`;
  document.getElementById('samplePendingCaptureListCount').textContent = `${rows.length} mã`;
  list.innerHTML = rows.length ? rows.map(row => {
    const id = Number(row.id);
    const image = row.last_photo_url
      ? `<img src="${sampleEsc(row.last_photo_url)}" alt="" loading="lazy">`
      : 'Chưa có ảnh';
    return `<button type="button" class="customer-check-code-card${id === samplePendingCaptureSelectedId ? ' selected' : ''}" data-sample-pending-id="${id}" aria-pressed="${id === samplePendingCaptureSelectedId}">
      <div class="customer-check-code-meta">
        <b>${sampleEsc(row.product_code || row.po_number || '—')}</b>
        <small>PO: ${sampleEsc(row.po_number || '—')}<br>${sampleEsc(row.customer_name || '—')} · ${Number(row.photo_count || 0)} ảnh · ${String(row.test_result || 'PENDING').toUpperCase() === 'BURNING' ? tl('🔥 BURNING') : 'PENDING'}</small>
      </div>
    </button>`;
  }).join('') : '<div class="module-empty">Không có mã Pending hoặc đang đốt phù hợp.</div>';
  list.querySelectorAll('[data-sample-pending-id]').forEach(button => {
    button.addEventListener('click', () => {
      selectSamplePendingCaptureTest(Number(button.dataset.samplePendingId))
        .catch(error => console.error('Sample pending photo selection failed:', error));
    });
  });
}

async function selectSamplePendingCaptureTest(id){
  const row = samplePendingCaptureRows.find(item => Number(item.id) === Number(id));
  if(!row) return;
  samplePendingCaptureSelectedId = Number(id);
  const requestToken = ++samplePendingCaptureLoadToken;
  renderSamplePendingCaptureTests();
  document.getElementById('samplePendingCaptureSelectedLabel').textContent = `${row.product_code || '—'} · ${row.po_number || '—'} · ${row.product_name || '—'} · Bấc: ${row.wick_spec || '—'}`;
  document.getElementById('samplePendingCaptureStatus').textContent = 'Đang tải ảnh…';
  document.getElementById('samplePendingCaptureButton').disabled = true;
  try{
    const response = await fetch(`${API}/sample-tests/${id}`, { cache:'no-store' });
    const test = await response.json();
    if(!response.ok) throw new Error(test.error || 'Không tải được ảnh của mã hàng');
    if(requestToken !== samplePendingCaptureLoadToken) return;
    if(!['PENDING', 'BURNING'].includes(String(test.test_result || 'PENDING').toUpperCase())){
      samplePendingCaptureSelectedTest = null;
      await loadSamplePendingCaptureTests(null);
      return;
    }
    samplePendingCaptureSelectedTest = test;
    renderSamplePendingCapturePhotos(test);
  }catch(error){
    if(requestToken === samplePendingCaptureLoadToken){
      document.getElementById('samplePendingCaptureGallery').innerHTML = `<div class="sample-pending-capture-empty">Không tải được ảnh: ${sampleEsc(error.message)}</div>`;
      document.getElementById('samplePendingCaptureStatus').textContent = 'Tải ảnh thất bại';
      throw error;
    }
  }
}

function renderSamplePendingCapturePhotos(test){
  const gallery = document.getElementById('samplePendingCaptureGallery');
  const button = document.getElementById('samplePendingCaptureButton');
  const status = document.getElementById('samplePendingCaptureStatus');
  if(!gallery || !button || !status) return;
  const photos = [...(test?.photos || [])].sort((a,b) => Number(a.slot) - Number(b.slot));
  window._sampleViewerPhotos = photos.map(photo =>
    `${sampleEsc(photo.file_url)}${String(photo.file_url || '').includes('?') ? '&' : '?'}t=${Date.now()}`
  );
  gallery.innerHTML = photos.length ? photos.map(photo => {
    const url = window._sampleViewerPhotos[photos.indexOf(photo)];
    return `<button type="button" class="sample-pending-capture-photo" title="Xem ảnh ${Number(photo.slot)}" onclick="openLightbox('${url}','sample')">
      <img src="${url}" alt="Ảnh ${Number(photo.slot)}" loading="lazy"><small>Ảnh ${Number(photo.slot)}</small>
    </button>`;
  }).join('') : '<div class="sample-pending-capture-empty">Mã này chưa có ảnh. Bấm “Chụp ảnh” để bắt đầu.</div>';
  button.disabled = !test || !['PENDING', 'BURNING'].includes(String(test.test_result || 'PENDING').toUpperCase());
  status.textContent = test ? `${photos.length} ảnh · Sẵn sàng chụp hoặc xem ảnh` : 'Chọn mã test ở danh sách bên trái';
}

function syncSamplePendingCaptureSearchClear(){
  const input = document.getElementById('samplePendingCaptureSearch');
  const button = document.getElementById('samplePendingCaptureSearchClear');
  if(input && button) button.disabled = !(input.value || '').trim();
}

function clearSamplePendingCaptureSearch(){
  const input = document.getElementById('samplePendingCaptureSearch');
  if(!input) return;
  input.value = '';
  syncSamplePendingCaptureSearchClear();
  renderSamplePendingCaptureTests();
  input.focus();
}

async function captureSelectedPendingSample(){
  const test = samplePendingCaptureSelectedTest;
  if(!test || !['PENDING', 'BURNING'].includes(String(test.test_result || 'PENDING').toUpperCase())){
    alert('Vui lòng chọn mã Pending hoặc đang đốt.');
    return;
  }
  openCamera(Number(test.id), getNextSamplePhotoSlot(Number(test.id), 'sample-capture'), 'sample', 'sample-capture');
}

async function openSamplePhotoViewer(id){
  const modal = document.getElementById('samplePhotoViewerModal');
  const grid = document.getElementById('sampleViewerGrid');
  if(!modal || !grid) return;
  initSamplePhotoViewerDropZone();
  samplePhotoViewerId = Number(id) || null;
  grid.innerHTML = '<div class="module-empty">Đang tải ảnh...</div>';
  modal.classList.add('show'); document.body.classList.add('modal-open');
  try{
    const r = await fetch(`${API}/sample-tests/${id}`, { cache:'no-store' });
    const d = await r.json();
    if(!r.ok) throw new Error(d.error || 'Không tải được test');
    renderSamplePhotoViewer(d);
    return d;
  }catch(e){ grid.innerHTML = `<div class="module-empty">Lỗi tải ảnh: ${sampleEsc(e.message)}</div>`; return null; }
}
function renderSamplePhotoViewer(test){
  const grid = document.getElementById('sampleViewerGrid');
  if(!grid) return;
  const photos = [...(test.photos || [])].sort((a,b) => Number(a.slot) - Number(b.slot));
  const videos = Array.isArray(test.videos) ? test.videos : [];
  document.getElementById('sampleViewerTitle').textContent = `Ảnh PO ${test.po_number||'—'}`;
  document.getElementById('sampleViewerMeta').textContent = `${test.customer_name||'—'} · ${test.product_name||'—'} · Bấc: ${test.wick_spec||'—'} · ${photos.length} ảnh · ${videos.length} video`;
  document.getElementById('sampleViewerCaptureBtn').textContent = photos.length ? '📷 Chụp tiếp' : '📷 Chụp ảnh';
  window._sampleViewerPhotoSlots = photos.map(photo => Number(photo.slot)).filter(Number.isFinite);
  const bust = Date.now();
  window._sampleViewerPhotos = photos.map(ph => sampleEsc(ph.file_url) + '?t=' + bust);
  grid.innerHTML = photos.length
    ? photos.map((ph, i) => `<div class="sample-viewer-item">
        <img src="${window._sampleViewerPhotos[i]}" loading="lazy" alt="Ảnh ${ph.slot}"
             onclick="event.stopPropagation();openLightbox('${window._sampleViewerPhotos[i]}','sample')">
        <div class="sample-viewer-actions">
          <button type="button" data-require-auth="1" title="Thay ảnh ${Number(ph.slot)}" aria-label="Thay ảnh ${Number(ph.slot)}" onclick="replaceSampleViewerPhoto(${Number(ph.slot)})">✎ Sửa</button>
          <button type="button" data-require-auth="1" title="Xóa ảnh ${Number(ph.slot)}" aria-label="Xóa ảnh ${Number(ph.slot)}" onclick="deleteSampleViewerPhoto(${Number(ph.slot)})">🗑 Xóa</button>
        </div>
        <small>Ảnh ${ph.slot}</small>
      </div>`).join('')
    : '<div class="module-empty">PO này chưa có ảnh đã chụp.</div>';
  renderSampleViewerVideos(videos);
}
function renderSampleViewerVideos(videos){
  const section = document.getElementById('sampleViewerVideosSection');
  const grid = document.getElementById('sampleViewerVideoGrid');
  if(!section || !grid) return;
  const list = Array.isArray(videos) ? videos : [];
  section.hidden = !list.length;
  grid.innerHTML = list.map(video => `<article class="burn-video-card">
    <div class="burn-video-frame"><video controls playsinline webkit-playsinline preload="metadata" src="${sampleEsc(video.file_url)}"></video><button type="button" class="burn-video-fullscreen-btn" aria-label="Phóng to video" title="Phóng to video" onclick="toggleBurnVideoFullscreen(this)">⛶</button></div>
    <div class="burn-video-meta"><span>${Number(video.duration_seconds).toFixed(1)} giây</span><button type="button" class="pic-upload-btn" style="color:#d64b4b" data-require-auth="1" onclick="deleteSampleViewerVideo(${Number(video.id)})">🗑 Xóa</button></div>
  </article>`).join('');
}
async function deleteSampleViewerVideo(videoId){
  const id = samplePhotoViewerId;
  if(!id){ alert('Không xác định được hồ sơ test.'); return; }
  if(!confirm('Xóa video này khỏi hồ sơ test hàng mẫu?')) return;
  try{
    const response = await fetch(`${API}/sample-tests/${id}/videos/${videoId}`, { method:'DELETE' });
    if(!response.ok){
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'Xóa video thất bại');
    }
    const refreshed = await fetch(`${API}/sample-tests/${id}`, { cache:'no-store' });
    const test = await refreshed.json();
    if(!refreshed.ok) throw new Error(test.error || 'Không tải được test');
    renderSamplePhotoViewer(test);
  }catch(error){ alert('✕ ' + error.message); }
}
function replaceSampleViewerPhoto(slot){
  const id = samplePhotoViewerId;
  if(!id){ alert('Không xác định được hồ sơ test.'); return; }
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp,image/jpg';
  input.onchange = async () => {
    const file = input.files?.[0];
    if(!file) return;
    try{
      const updated = await uploadSamplePhotoFile(id, file, slot);
      if(updated) renderSamplePhotoViewer(updated);
    }catch(e){ alert('✕ ' + e.message); }
  };
  input.click();
}
async function deleteSampleViewerPhoto(slot){
  const id = samplePhotoViewerId;
  if(!id){ alert('Không xác định được hồ sơ test.'); return; }
  if(!confirm(`Xóa ảnh ${slot}?`)) return;
  try{
    const r = await fetch(`${API}/sample-tests/${id}/photos/${slot}`, { method:'DELETE' });
    if(!r.ok){
      const d = await r.json().catch(() => ({}));
      throw new Error(d.error || 'Xóa ảnh thất bại');
    }
    const response = await fetch(`${API}/sample-tests/${id}`, { cache:'no-store' });
    const d = await response.json();
    if(!response.ok) throw new Error(d.error || 'Không tải được test');
    renderSamplePhotoViewer(d);
    await loadSampleTests();
  }catch(e){ alert('✕ ' + e.message); }
}
function chooseSampleViewerPhotos(){
  if(!samplePhotoViewerId){ alert('Không xác định được hồ sơ test.'); return; }
  const input = document.getElementById('sampleViewerFileInput');
  input.value = '';
  input.click();
}
function initSamplePhotoViewerDropZone(){
  const drop = document.getElementById('sampleViewerDropZone');
  if(!drop || drop.dataset.ready === '1') return;
  drop.dataset.ready = '1';
  const stop = e => { e.preventDefault(); e.stopPropagation(); };
  ['dragenter','dragover','dragleave','drop'].forEach(eventName => drop.addEventListener(eventName, stop));
  ['dragenter','dragover'].forEach(eventName => drop.addEventListener(eventName, () => drop.classList.add('is-dragover')));
  ['dragleave','drop'].forEach(eventName => drop.addEventListener(eventName, () => drop.classList.remove('is-dragover')));
  drop.addEventListener('drop', e => uploadSampleViewerPhotos(e.dataTransfer.files));
  drop.addEventListener('click', chooseSampleViewerPhotos);
  drop.addEventListener('keydown', e => {
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); chooseSampleViewerPhotos(); }
  });
}
async function uploadSampleViewerPhotos(files){
  const id = samplePhotoViewerId;
  if(!id) return;
  const list = [...(files || [])].filter(file => /^image\/(jpeg|png|webp|jpg)$/i.test(file.type));
  if(!list.length){ alert('Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP.'); return; }
  const btn = document.getElementById('sampleViewerAddPhotosBtn');
  const drop = document.getElementById('sampleViewerDropZone');
  const originalText = btn.textContent;
  btn.disabled = true;
  drop?.classList.add('is-uploading');
  let uploaded = 0;
  let error = null;
  let latestTest = null;
  try{
    for(const file of list){
      btn.textContent = `Đang tải ${uploaded + 1}/${list.length}...`;
      try{
        latestTest = await uploadSamplePhotoFile(id, file, null);
        uploaded++;
      }catch(err){ error = err; break; }
    }
    if(latestTest) renderSamplePhotoViewer(latestTest);
    if(error) alert(`${uploaded ? `Đã thêm ${uploaded} ảnh. ` : ''}✕ ${error.message}`);
  }finally{
    btn.disabled = false;
    btn.textContent = originalText;
    drop?.classList.remove('is-uploading');
  }
}
function closeSamplePhotoViewer(){
  const modal = document.getElementById('samplePhotoViewerModal');
  if(modal) modal.classList.remove('show');
  if(!document.querySelector('.modal-overlay.show')) document.body.classList.remove('modal-open');
  window._sampleViewerPhotos = null;
  window._sampleViewerPhotoSlots = null;
  samplePhotoViewerId = null;
}
async function deleteSampleTest(id){ if(!confirm('Xóa hồ sơ test hàng mẫu này và toàn bộ ảnh?')) return; const r = await fetch(`${API}/sample-tests/${id}`, { method:'DELETE' }); if(!r.ok){ const d = await r.json().catch(() => ({})); return alert(d.error || 'Xóa thất bại'); } loadSampleTests(); }
function downloadSampleReport(id){ window.open(`${API}/sample-tests/${id}/report.xlsx`, '_blank'); }

