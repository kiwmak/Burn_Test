


/* Chart.js helpers — value labels on top of bars (Excel-style) */
let homeChartInstance = null;
// Chart.js draws labels on a canvas, so they are translated here instead of by the DOM observer.
const tl = text => (window.AppI18n && window.AppI18n.tr) ? window.AppI18n.tr(text) : text;
let weeklyChartInstance = null;
let homeDonutInstance = null;
let homeTrendInstance = null;
let weeklyTrendInstance = null;

/** Hủy Chart.js gắn trên canvas — tránh lỗi "Canvas is already in use" */
function destroyChartOn(canvasOrId, instanceRef){
  try{
    const canvas = typeof canvasOrId === 'string' ? document.getElementById(canvasOrId) : canvasOrId;
    if(canvas && typeof Chart !== 'undefined' && Chart.getChart){
      const existing = Chart.getChart(canvas);
      if(existing) existing.destroy();
    }
  }catch(_){}
  try{
    if(instanceRef && instanceRef.current){
      instanceRef.current.destroy();
      instanceRef.current = null;
    }
  }catch(_){}
}
function safeDestroy(instance){
  try{ if(instance) instance.destroy(); }catch(_){}
  return null;
}

const chartValueLabelsPlugin = {
  id: 'datalabelsTop',
  afterDatasetsDraw(chart) {
    if (!chart.options.plugins || !chart.options.plugins.datalabelsTop) return;
    const { ctx } = chart;
    ctx.save();
    chart.data.datasets.forEach((dataset, di) => {
      const meta = chart.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((el, i) => {
        const val = dataset.data[i];
        if (val == null || Number(val) <= 0) return;
        const { x, y } = el.getProps(['x', 'y'], true);
        ctx.font = "700 10px 'IBM Plex Mono', monospace";
        ctx.fillStyle = '#1C252D';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        // white chip background
        const text = String(val);
        const tw = ctx.measureText(text).width;
        const padX = 4, padY = 2, h = 12;
        const bx = x - tw / 2 - padX;
        const by = y - h - 4;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#E3E9EF';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const r = 3;
        ctx.moveTo(bx + r, by);
        ctx.lineTo(bx + tw + padX * 2 - r, by);
        ctx.quadraticCurveTo(bx + tw + padX * 2, by, bx + tw + padX * 2, by + r);
        ctx.lineTo(bx + tw + padX * 2, by + h - r);
        ctx.quadraticCurveTo(bx + tw + padX * 2, by + h, bx + tw + padX * 2 - r, by + h);
        ctx.lineTo(bx + r, by + h);
        ctx.quadraticCurveTo(bx, by + h, bx, by + h - r);
        ctx.lineTo(bx, by + r);
        ctx.quadraticCurveTo(bx, by, bx + r, by);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1C252D';
        ctx.fillText(text, x, y - 6);
      });
    });
    ctx.restore();
  }
};

const API = '/api/v1';

function previewReportTemplate(url){
  if(!url) return;
  const previewUrl = url.includes('/preview') ? url : url.replace(/\/report-templates\//, '/report-templates/').replace(/(\.xlsx?)$/i, '/preview');
  window.open(previewUrl, '_blank', 'noopener');
}

let rtTemplates = [];
let rtCustomers = [];

function rtSetStatus(msg, isError){
  const el = document.getElementById('reportTemplateUploadStatus');
  if(!el) return;
  el.textContent = msg || '';
  el.classList.toggle('error', !!isError);
}

async function loadReportTemplateCustomers(){
  try{
    const res = await fetch(`${API}/clients`);
    const rows = await res.json();
    rtCustomers = Array.isArray(rows) ? rows : [];
  }catch(_){ rtCustomers = []; }
  const opts = rtCustomers.map(c => `<option value="${c.id}">${homeEscape(c.name)}</option>`).join('');
  const filter = document.getElementById('rtFilterCustomer');
  if(filter){ const v = filter.value; filter.innerHTML = '<option value="">Tất cả khách hàng</option>' + opts; filter.value = v; }
  const modalSel = document.getElementById('rtCustomer');
  if(modalSel) modalSel.innerHTML = '<option value="">Tất cả</option>' + opts;
}

async function loadReportTemplates(){
  const body = document.getElementById('reportTemplateList');
  if(!body) return;
  body.innerHTML = '<tr><td colspan="6" class="module-empty">Đang tải danh sách mẫu báo cáo...</td></tr>';
  try{
    const [res] = await Promise.all([fetch(`${API}/settings/report-templates`), rtCustomers.length ? null : loadReportTemplateCustomers()]);
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Không tải được mẫu báo cáo');
    rtTemplates = Array.isArray(data.templates) ? data.templates : [];
    renderReportTemplates();
  }catch(e){
    body.innerHTML = `<tr><td colspan="6" class="module-empty">Lỗi: ${homeEscape(e.message)}</td></tr>`;
  }
}

function renderReportTemplates(){
  const body = document.getElementById('reportTemplateList');
  if(!body) return;
  const kind = (document.getElementById('rtFilterKind') || {}).value || '';
  const cust = Number((document.getElementById('rtFilterCustomer') || {}).value || 0);
  const q = ((document.getElementById('rtSearch') || {}).value || '').trim().toLowerCase();
  const rows = rtTemplates.filter(t => {
    if(kind && t.kind !== kind) return false;
    if(cust && !(t.kind === 'chung' || t.customer_id === cust)) return false;
    if(q && !(`${t.title} ${t.name}`.toLowerCase().includes(q))) return false;
    return true;
  });
  if(!rows.length){
    body.innerHTML = `<tr><td colspan="6" class="module-empty">${rtTemplates.length ? 'Không có mẫu phù hợp bộ lọc.' : 'Chưa có mẫu báo cáo nào. Bấm “+ Thêm mới”.'}</td></tr>`;
    return;
  }
  body.innerHTML = rows.map((t, i) => {
    const n = homeEscape(t.name);
    return `<tr class="rt-row">
      <td class="rt-num" data-label="STT">${i + 1}</td>
      <td data-label="Kiểu mẫu"><span class="rt-badge ${t.kind === 'rieng' ? 'rieng' : 'chung'}">${t.kind === 'rieng' ? 'Riêng' : 'Chung'}</span></td>
      <td data-label="Khách hàng">${t.kind === 'rieng' ? homeEscape(t.customer_name || '(khách đã xóa)') : 'Tất cả'}</td>
      <td data-label="Mẫu báo cáo"><div class="rt-title">📊 ${homeEscape(t.title || t.name)}</div>${t.title && t.title !== t.name ? `<div class="rt-file">${n}</div>` : ''}</td>
      <td class="rt-note" data-label="Ghi chú">${t.note ? homeEscape(t.note) : '<span class="rt-empty">—</span>'}</td>
      <td class="rt-actions" data-label="Thao tác">
        <div class="rt-action-links">
          <button type="button" data-url="${homeEscape(t.previewUrl || t.url)}" onclick="previewReportTemplate(this.dataset.url)">Xem</button>
          <button type="button" data-name="${n}" onclick="openReportTemplateModal(this.dataset.name)">Sửa</button>
          <a href="${homeEscape(t.url || '#')}" download>Tải</a>
          <button type="button" class="danger" data-name="${n}" onclick="deleteReportTemplate(this.dataset.name)">Xoá</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

function rtSyncKind(){
  const kind = (document.querySelector('input[name="rtKind"]:checked') || {}).value || 'chung';
  const sel = document.getElementById('rtCustomer');
  if(!sel) return;
  sel.disabled = kind !== 'rieng';
  if(kind !== 'rieng') sel.value = '';
}

async function openReportTemplateModal(name){
  if(!rtCustomers.length) await loadReportTemplateCustomers();
  const t = name ? rtTemplates.find(x => x.name === name) : null;
  document.getElementById('rtEditName').value = t ? t.name : '';
  document.getElementById('rtModalTitle').textContent = t ? 'Sửa mẫu báo cáo' : 'Thêm mẫu báo cáo';
  const kind = t ? t.kind : 'chung';
  document.querySelectorAll('input[name="rtKind"]').forEach(r => { r.checked = r.value === kind; });
  rtSyncKind();
  document.getElementById('rtCustomer').value = t && t.customer_id ? String(t.customer_id) : '';
  document.getElementById('rtTitle').value = t ? (t.title || '') : '';
  document.getElementById('rtNote').value = t ? (t.note || '') : '';
  document.getElementById('rtFile').value = '';
  document.getElementById('rtFileLabel').textContent = t ? 'Thay file Excel (không bắt buộc)' : 'File Excel (.xlsx / .xls) *';
  document.getElementById('rtFileHint').textContent = t ? `File hiện tại: ${t.name} — file thay thế sẽ giữ nguyên tên này.` : '';
  document.getElementById('rtModal').classList.add('show');
}

function closeReportTemplateModal(){
  const m = document.getElementById('rtModal');
  if(m) m.classList.remove('show');
}

async function saveReportTemplate(){
  const editName = document.getElementById('rtEditName').value;
  const kind = (document.querySelector('input[name="rtKind"]:checked') || {}).value || 'chung';
  const customerId = document.getElementById('rtCustomer').value;
  const fileInput = document.getElementById('rtFile');
  const file = fileInput.files && fileInput.files[0];
  if(kind === 'rieng' && !customerId){ alert('Mẫu riêng: vui lòng chọn khách hàng.'); return; }
  if(!editName && !file){ alert('Vui lòng chọn file Excel.'); return; }
  if(file && !/\.(xlsx?|xls)$/i.test(file.name)){ alert('Chỉ chấp nhận file .xlsx hoặc .xls.'); return; }
  const fd = new FormData();
  fd.append('kind', kind);
  if(kind === 'rieng') fd.append('customer_id', customerId);
  fd.append('title', document.getElementById('rtTitle').value.trim());
  fd.append('note', document.getElementById('rtNote').value.trim());
  if(file) fd.append('template', file);
  const btn = document.getElementById('rtSaveBtn');
  btn.disabled = true;
  try{
    const url = editName ? `${API}/settings/report-templates/${encodeURIComponent(editName)}` : `${API}/settings/report-templates`;
    const res = await fetch(url, { method: editName ? 'PUT' : 'POST', body: fd });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Lưu thất bại');
    closeReportTemplateModal();
    rtSetStatus(data.message || 'Đã lưu.');
    await loadReportTemplates();
  }catch(e){
    alert('✕ ' + e.message);
  }finally{ btn.disabled = false; }
}

async function deleteReportTemplate(name){
  if(!name) return;
  const t = rtTemplates.find(x => x.name === name);
  if(!confirm(`Xoá mẫu "${t ? t.title : name}" khỏi hệ thống?`)) return;
  try{
    const res = await fetch(`${API}/settings/report-templates/${encodeURIComponent(name)}`, { method: 'DELETE' });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Không xóa được mẫu báo cáo');
    rtSetStatus(data.message || 'Đã xóa mẫu báo cáo.');
    await loadReportTemplates();
  }catch(e){
    alert('✕ ' + e.message);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const addBtn = document.getElementById('rtAddBtn');
  if(addBtn) addBtn.addEventListener('click', () => openReportTemplateModal(''));
  ['rtFilterKind','rtFilterCustomer'].forEach(id => { const el = document.getElementById(id); if(el) el.addEventListener('change', renderReportTemplates); });
  const search = document.getElementById('rtSearch');
  if(search) search.addEventListener('input', renderReportTemplates);
  document.querySelectorAll('input[name="rtKind"]').forEach(r => r.addEventListener('change', rtSyncKind));
  const modal = document.getElementById('rtModal');
  if(modal) modal.addEventListener('click', e => { if(e.target === modal) closeReportTemplateModal(); });
});

// ==================== AUTH ====================
const AUTH_KEY  = 'burnqc_token_v1';
const AUTH_USER = 'burnqc_user_v1';

const Auth = {
  get token(){ return localStorage.getItem(AUTH_KEY) || ''; },
  get user(){ try { return JSON.parse(localStorage.getItem(AUTH_USER) || 'null'); } catch { return null; } },
  set(token, user){ localStorage.setItem(AUTH_KEY, token); localStorage.setItem(AUTH_USER, JSON.stringify(user)); },
  clear(){ localStorage.removeItem(AUTH_KEY); localStorage.removeItem(AUTH_USER); },
  isLoggedIn(){ return !!this.token; }
};

(function(){
  const _origFetch = window.fetch;
  window.fetch = function(url, opts){
    opts = opts || {};
    const isApi = typeof url === 'string' && url.includes('/api/v1');
    if(isApi && Auth.token){
      opts.headers = Object.assign({}, opts.headers || {});
      opts.headers['Authorization'] = 'Bearer ' + Auth.token;
    }
    return _origFetch(url, opts).then(res => {
      if(res.status === 401 && isApi && !url.includes('/auth/login') && !url.includes('/auth/me') && Auth.isLoggedIn()){
        Auth.clear(); applyAuthUI();
      }
      return res;
    });
  };
})();

function markAuthElements(){
  if(!document.body) return;
  document.querySelectorAll('td[data-require-auth],th[data-require-auth],tr[data-require-auth]').forEach(el => el.removeAttribute('data-require-auth'));
  const FIXED = ['#addTestBtn','#importBtn','#submitBtn','#cancelEditBtn','#prod_open_add_btn','#prod_open_import_btn','#prod_add_btn','#masterClientNewBtn','#masterPoNewBtn','#masterClientSaveBtn','#masterPoSaveBtn','#masterClientCancelBtn','#masterPoCancelBtn','#btnLogout','.settings-actions .btn','.log-section-head .btn','.log-form-actions .btn','.pic-upload-btn','.sample-photo-delete','.standard-form .btn'];
  FIXED.forEach(sel => document.querySelectorAll(sel).forEach(el => el.setAttribute('data-require-auth','1')));
  const REGEX = /(delete|duplicate|openProductAdd|openProductEdit|openSampleModal|save|upload|remove|backup|restore|change|import|openCamera|capture|chooseSample|addStandardRow|editStandard|editCurrentModalTest)/i;
  document.querySelectorAll('button[onclick],a[onclick],input[onclick],select[onclick],textarea[onclick],[role="button"][onclick],[data-action][onclick]').forEach(el => {
    const code = el.getAttribute('onclick') || '';
    if(/openImageModal|openLightbox|openSamplePhotoViewer|loadPhotos|switchView|loadWeeklyReport|loadPhotoGallery|loadSampleTests|clearPhotoCaptureSearch/i.test(code)) return;
    if(REGEX.test(code)) el.setAttribute('data-require-auth','1');
  });
  document.querySelectorAll('.icon-btn').forEach(el => {
    const t = (el.getAttribute('title') || '').toLowerCase();
    if(/sửa|xóa|edit|delete/.test(t)) el.setAttribute('data-require-auth','1');
  });
}

function applyAuthUI(){
  const logged = Auth.isLoggedIn();
  document.body.classList.toggle('guest', !logged);
  const bLogin  = document.getElementById('btnLogin');
  const bLogout = document.getElementById('btnLogout');
  const nameEl  = document.getElementById('userName');
  if(bLogin)  bLogin.hidden  = logged;
  if(bLogout) bLogout.hidden = !logged;
  if(nameEl)  nameEl.textContent = logged ? ((Auth.user && Auth.user.username) || '—') : (window.AppI18n?.t('auth.guest') || 'Khách');
  markAuthElements();
}
document.addEventListener('app-language-changed', applyAuthUI);

(function(){
  if(!window.MutationObserver) return;
  const obs = new MutationObserver(() => {
    clearTimeout(window._mkAuthT);
    window._mkAuthT = setTimeout(markAuthElements, 60);
  });
  document.addEventListener('DOMContentLoaded', () => obs.observe(document.body, { childList: true, subtree: true }));
})();

function openLogin(){ const ov = document.getElementById('loginOverlay'); if(ov) ov.classList.add('show'); setTimeout(() => { const inp = document.getElementById('loginUsername'); if(inp) inp.focus(); }, 90); }
function closeLogin(){ const ov = document.getElementById('loginOverlay'); if(ov) ov.classList.remove('show'); const msg = document.getElementById('loginMsg'); if(msg){ msg.textContent = ''; msg.className = 'login-msg'; } }

document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('loginSubmitBtn');
  const msg = document.getElementById('loginMsg');
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  msg.className = 'login-msg'; msg.textContent = '';
  btn.disabled = true; btn.textContent = 'Đang đăng nhập...';
  try{
    const r = await fetch(`${API}/auth/login`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ username, password }) });
    const d = await r.json();
    if(!r.ok) throw new Error(d.error || 'Đăng nhập thất bại');
    Auth.set(d.token, d.user);
    closeLogin(); applyAuthUI(); switchView('home');
  }catch(err){ msg.textContent = '✕ ' + err.message; msg.className = 'login-msg show'; }
  finally{ btn.disabled = false; btn.textContent = 'Đăng nhập'; }
});

document.getElementById('loginSkipBtn')?.addEventListener('click', () => { closeLogin(); applyAuthUI(); });
document.getElementById('btnLogin')?.addEventListener('click', openLogin);
document.getElementById('btnLogout')?.addEventListener('click', () => {
  if(!confirm('Đăng xuất khỏi hệ thống?')) return;
  Auth.clear(); applyAuthUI(); switchView('home');
});
async function openChangePassword(){
  if(!Auth.isLoggedIn()){
    openLogin();
    return;
  }
  const oldPw = prompt('Nhập mật khẩu hiện tại:'); if(!oldPw) return;
  const newPw = prompt('Nhập mật khẩu mới (tối thiểu 6 ký tự):'); if(!newPw) return;
  if(newPw.length < 6){ alert('Mật khẩu mới quá ngắn'); return; }
  try{
    const r = await fetch(`${API}/auth/change-password`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ old_password: oldPw, new_password: newPw }) });
    const d = await r.json();
    if(!r.ok) throw new Error(d.error || 'Đổi mật khẩu thất bại');
    alert('✓ Đã đổi mật khẩu. Vui lòng đăng nhập lại.');
    Auth.clear(); applyAuthUI(); openLogin();
  }catch(err){ alert('✕ ' + err.message); }
}

async function bootstrapAuth(){
  markAuthElements();
  if(Auth.isLoggedIn()){
    try{ const r = await fetch(`${API}/auth/me`); if(r.ok){ const d = await r.json(); Auth.set(Auth.token, d.user); } else { Auth.clear(); } }catch(_){}
  }
  applyAuthUI();
}

// ==================== GLOBAL STATE ====================
let clientsCache = [];
let posCache = [];
let currentEditId = null;
let rowsCache = {};
let currentModalRow = null;

// ==================== HELPERS ====================
function showMsg(el, text, isErr){ el.textContent = text; el.className = 'msg show ' + (isErr ? 'err' : 'ok'); setTimeout(() => el.classList.remove('show'), 3500); }
function formatDateTime(value){ if(!value) return '—'; return String(value).replace('T',' '); }
function stampHtml(result){
  const status = String(result || 'PENDING').toUpperCase();
  if(status === 'PASS') return '<span class="stamp pass">PASS</span>';
  if(status === 'FAIL') return '<span class="stamp fail">FAIL</span>';
  if(status === 'BURNING') return `<span class="stamp burning">${tl('🔥 BURNING')}</span>`;
  return '<span class="stamp pending">PENDING</span>';
}
function todayISO(){ return new Date().toISOString().slice(0,10); }
function localDateTimeValue(){ const d = new Date(); const pad = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function dateTimeInputValue(value){ return value ? String(value).trim().replace(' ', 'T').slice(0,16) : ''; }
function escapeHtml(str){ return String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function homeEscape(v){ return String(v ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
function formatVNDate(s){ const d = new Date(`${s}T00:00:00`); return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString(window.AppI18n?.getLocale() || 'vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'}); }

function niceStep(max, targetTicks){
  targetTicks = targetTicks || 5;
  if(max <= 0) return 1;
  const rough = max / targetTicks;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / pow;
  let nice;
  if(norm <= 1) nice = 1; else if(norm <= 2) nice = 2; else if(norm <= 5) nice = 5; else nice = 10;
  return nice * pow;
}

function syncTestDateFromStart(){ const start = document.getElementById('start_datetime').value; document.getElementById('test_date').value = start ? start.slice(0,10) : todayISO(); }
document.getElementById('start_datetime').value = localDateTimeValue();
syncTestDateFromStart();
document.getElementById('start_datetime').addEventListener('change', syncTestDateFromStart);

// ==================== LOAD CLIENTS + POs ====================
async function loadClientsAndPos(){
  const [clients, pos] = await Promise.all([
    fetch(`${API}/clients`).then(r => r.json()),
    fetch(`${API}/pos`).then(r => r.json())
  ]);
  clientsCache = clients; posCache = pos;
  const poInput = document.getElementById('po_id');
  const selectedPoInput = document.getElementById('po_id_value');
  const filterCustomer = document.getElementById('filterCustomer');
  const filterPo = document.getElementById('filterPo');
  if(poInput && selectedPoInput){
    const previousPoId = selectedPoInput.value;
    if(!pos.some(po => String(po.PO_Id) === previousPoId)) selectedPoInput.value = '';
    syncPOInputFromSelection();
  }
  if(filterCustomer) filterCustomer.innerHTML = '<option value="">Tất cả khách hàng</option>' + clients.map(c => `<option value="${c.Cus_id}">${c.Cus_Name}</option>`).join('');
  if(filterPo) filterPo.innerHTML = '<option value="">Tất cả PO</option>' + pos.map(p => `<option value="${p.PO_Id}">${p.PO_Name}</option>`).join('');
  // Weekly customer filter
  const wCus = document.getElementById('weeklyFilterCustomer');
  if(wCus){
    const cur = wCus.value;
    wCus.innerHTML = '<option value="">Tất cả</option>' + clients.map(c => `<option value="${c.Cus_id}">${c.Cus_Name}</option>`).join('');
    if(cur) wCus.value = cur;
  }
  const wPo = document.getElementById('weeklyFilterPo');
  if(wPo){
    const cur = wPo.value;
    wPo.innerHTML = '<option value="">Tất cả PO</option>' + pos.map(p => `<option value="${p.PO_Id}">${p.PO_Name} — ${p.Cus_Name || ''}</option>`).join('');
    if(cur) wPo.value = cur;
  }
}

// ==================== PRODUCT CODE AUTO-FILL ====================
let productCodeCache = {};
let productCodeLoadToken = 0;
let poProductChoices = [];
let showOnlyUntestedPOProducts = false;
async function loadProductCodesForPO(poId){
  const datalist = document.getElementById('product_code_options');
  const browser = document.getElementById('poProductBrowser');
  const choices = document.getElementById('poProductChoices');
  const count = document.getElementById('poProductBrowserCount');
  const title = document.getElementById('poProductBrowserTitle');
  const untestedToggle = document.getElementById('poUntestedToggle');
  const status = document.getElementById('poSearchStatus');
  const requestToken = ++productCodeLoadToken;
  productCodeCache = {};
  poProductChoices = [];
  showOnlyUntestedPOProducts = false;
  datalist.replaceChildren();
  choices.replaceChildren();
  count.textContent = '';
  untestedToggle.disabled = true;
  untestedToggle.setAttribute('aria-pressed', 'false');
  untestedToggle.textContent = 'Chỉ mã chưa test';
  if(!poId){
    browser.hidden = true;
    return;
  }
  const po = posCache.find(item => String(item.PO_Id) === String(poId));
  title.textContent = po ? `Mã sản phẩm thuộc ${formatPOOption(po)}` : 'Mã sản phẩm trong đơn hàng';
  browser.hidden = false;
  count.textContent = 'Đang tải…';
  status.textContent = 'Đã chọn đơn hàng. Đang tải danh sách mã sản phẩm…';
  try{
    const response = await fetch(`${API}/products?order_id=${encodeURIComponent(poId)}`);
    const products = await response.json();
    if(!response.ok) throw new Error(products.error || 'Không thể tải mã sản phẩm');
    if(!Array.isArray(products)) throw new Error('Dữ liệu mã sản phẩm không hợp lệ');
    if(requestToken !== productCodeLoadToken || String(document.getElementById('po_id_value').value) !== String(poId)) return;
    poProductChoices = products;
    for(const product of products){
      const code = String(product.Product_Code || product.product_code || '').trim();
      if(!code) continue;
      const option = document.createElement('option');
      option.value = code;
      datalist.appendChild(option);
      productCodeCache[code.toUpperCase()] = product;
    }
    renderPOProductChoices(products);
    const imageCount = products.filter(product => product.image_url || product.Image_Url).length;
    const untestedCount = products.filter(product => !Number(product.has_burn_test)).length;
    count.textContent = `${products.length} mã · ${untestedCount} chưa test · ${imageCount} ảnh`;
    status.textContent = `Đã chọn ${formatPOOption(po || { PO_Name: `PO #${poId}` })}. Chọn mã bên dưới hoặc nhập mã thủ công.`;
  } catch(err){
    if(requestToken !== productCodeLoadToken) return;
    count.textContent = 'Không tải được';
    const error = document.createElement('div');
    error.className = 'po-product-empty';
    error.textContent = `Không tải được danh sách sản phẩm: ${err.message}`;
    choices.appendChild(error);
    status.textContent = `Lỗi tải mã sản phẩm: ${err.message}`;
  }
}

function formatPOOption(po){
  const poName = po.PO_Name || po.po_number || `PO #${po.PO_Id || ''}`;
  const customerName = po.Cus_Name || po.customer_name || '?';
  return `${poName} — ${customerName}`;
}

function syncPOInputFromSelection(){
  const poIdInput = document.getElementById('po_id_value');
  const poInput = document.getElementById('po_id');
  const status = document.getElementById('poSearchStatus');
  if(!poIdInput || !poInput) return;
  const po = posCache.find(item => String(item.PO_Id) === String(poIdInput.value));
  poInput.value = po ? formatPOOption(po) : '';
  if(status && !poIdInput.value) status.textContent = 'Nhập mã PO hoặc tên khách để tìm đơn hàng.';
}

function clearPOProductFields(){
  ['product_code', 'diameter', 'height', 'color', 'frag', 'wick'].forEach(id => {
    const input = document.getElementById(id);
    if(input) input.value = '';
  });
  const hint = document.getElementById('product_code_hint');
  if(hint) hint.style.display = 'none';
}

function renderPOSearchResults(query){
  const results = document.getElementById('poSearchResults');
  const normalizedQuery = normalizeSearch(query.trim());
  if(!normalizedQuery){
    results.replaceChildren();
    results.hidden = true;
    return;
  }
  const matches = posCache.filter(po => {
    const searchText = normalizeSearch(`${formatPOOption(po)} ${po.PO_Id}`);
    return !normalizedQuery || searchText.includes(normalizedQuery);
  }).slice(0, 40);
  results.replaceChildren();
  if(!matches.length){
    const empty = document.createElement('div');
    empty.className = 'po-search-empty';
    empty.textContent = 'Không tìm thấy đơn hàng phù hợp.';
    results.appendChild(empty);
    results.hidden = false;
    return;
  }
  for(const po of matches){
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'po-search-option';
    option.setAttribute('role', 'option');
    option.dataset.poId = String(po.PO_Id);
    const label = document.createElement('span');
    label.textContent = formatPOOption(po);
    const meta = document.createElement('small');
    meta.textContent = `${Number(po.product_count) || 0} mã sản phẩm`;
    option.append(label, meta);
    option.addEventListener('click', () => { setPOSelection(po.PO_Id); });
    results.appendChild(option);
  }
  results.hidden = false;
}

function setPOSelection(poId){
  const poInput = document.getElementById('po_id');
  const selectedPoInput = document.getElementById('po_id_value');
  const results = document.getElementById('poSearchResults');
  const status = document.getElementById('poSearchStatus');
  const id = String(poId || '');
  const previousId = selectedPoInput.value;
  const po = posCache.find(item => String(item.PO_Id) === id);
  selectedPoInput.value = id;
  poInput.value = po ? formatPOOption(po) : (id ? `PO #${id}` : '');
  results.hidden = true;
  if(previousId !== id) clearPOProductFields();
  if(!id){
    status.textContent = 'Nhập mã PO hoặc tên khách để tìm đơn hàng.';
    return loadProductCodesForPO('');
  }
  return loadProductCodesForPO(id);
}

function resetPOSelection(){
  document.getElementById('po_id_value').value = '';
  document.getElementById('po_id').value = '';
  document.getElementById('poSearchResults').hidden = true;
  document.getElementById('poSearchStatus').textContent = 'Nhập mã PO hoặc tên khách để tìm đơn hàng.';
  clearPOProductFields();
  return loadProductCodesForPO('');
}

function renderPOProductChoices(products){
  const choices = document.getElementById('poProductChoices');
  choices.replaceChildren();
  const selectableProducts = products.filter(product => String(product.Product_Code || product.product_code || '').trim());
  const untestedToggle = document.getElementById('poUntestedToggle');
  const visibleProducts = showOnlyUntestedPOProducts
    ? selectableProducts.filter(product => !Number(product.has_burn_test))
    : selectableProducts;
  untestedToggle.disabled = selectableProducts.length === 0;
  untestedToggle.setAttribute('aria-pressed', String(showOnlyUntestedPOProducts));
  untestedToggle.textContent = showOnlyUntestedPOProducts ? '✓ Chỉ mã chưa test' : 'Chỉ mã chưa test';
  if(!visibleProducts.length){
    const empty = document.createElement('div');
    empty.className = 'po-product-empty';
    empty.textContent = selectableProducts.length
      ? 'Tất cả mã sản phẩm trong PO này đã có Burn Test.'
      : 'Đơn hàng này chưa có mã sản phẩm. Bạn vẫn có thể nhập mã thủ công.';
    choices.appendChild(empty);
    return;
  }
  for(const product of visibleProducts){
    const code = String(product.Product_Code || product.product_code).trim();
    const imageUrl = product.image_url || product.Image_Url || '';
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'po-product-choice';
    card.dataset.productCode = code;
    card.setAttribute('aria-pressed', 'false');
    card.title = `Chọn mã ${code}`;
    const thumbnail = document.createElement('span');
    thumbnail.className = 'po-product-choice-thumb';
    if(imageUrl){
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = `Ảnh sản phẩm ${code}`;
      image.loading = 'lazy';
      image.onerror = () => {
        thumbnail.replaceChildren();
        thumbnail.textContent = 'Không có ảnh';
      };
      thumbnail.appendChild(image);
    }else{
      thumbnail.textContent = 'Chưa có ảnh';
    }
    const meta = document.createElement('span');
    meta.className = 'po-product-choice-meta';
    const codeLabel = document.createElement('b');
    codeLabel.textContent = code;
    const productDetails = [
      product.Size,
      product.Color,
      product.Fragrance,
      product.Wick
    ].filter(value => value != null && String(value).trim());
    const dimensions = [
      product.Diameter != null ? `${product.Diameter} mm` : '',
      product.Height != null ? `${product.Height} mm` : ''
    ].filter(Boolean).join(' × ');
    if(dimensions) productDetails.unshift(dimensions);
    const details = document.createElement('small');
    details.textContent = productDetails.join(' · ') || 'Chưa có thông tin chi tiết';
    meta.append(codeLabel, details);
    card.append(thumbnail, meta);
    card.addEventListener('click', () => {
      document.getElementById('product_code').value = code;
      tryAutofillFromProductCode();
      document.getElementById('product_code').focus();
    });
    choices.appendChild(card);
  }
  syncPOProductChoiceSelection();
}

document.getElementById('poUntestedToggle').addEventListener('click', () => {
  showOnlyUntestedPOProducts = !showOnlyUntestedPOProducts;
  renderPOProductChoices(poProductChoices);
});

function syncPOProductChoiceSelection(){
  const selectedCode = document.getElementById('product_code').value.trim().toUpperCase();
  document.querySelectorAll('#poProductChoices .po-product-choice').forEach(card => {
    const selected = card.dataset.productCode.trim().toUpperCase() === selectedCode;
    card.classList.toggle('selected', selected);
    card.setAttribute('aria-pressed', String(selected));
  });
}

function tryAutofillFromProductCode(){
  const code = document.getElementById('product_code').value.trim().toUpperCase();
  const hint = document.getElementById('product_code_hint');
  if(!code || !productCodeCache[code]){
    hint.style.display = 'none';
    syncPOProductChoiceSelection();
    return;
  }
  const p = productCodeCache[code];
  if(p.Diameter != null) document.getElementById('diameter').value = p.Diameter;
  if(p.Height != null) document.getElementById('height').value = p.Height;
  if(p.Color) document.getElementById('color').value = p.Color;
  if(p.Fragrance) document.getElementById('frag').value = p.Fragrance;
  if(p.Wick) document.getElementById('wick').value = p.Wick;
  hint.textContent = `✓ Đã tự điền từ dữ liệu sản phẩm (PO: ${p.po_number})`;
  hint.style.display = 'block';
  syncPOProductChoiceSelection();
}

document.getElementById('po_id').addEventListener('input', e => {
  const value = e.target.value.trim();
  const normalizedValue = normalizeSearch(value);
  const exactPO = posCache.find(po => normalizeSearch(formatPOOption(po)) === normalizedValue);
  const selectedPoInput = document.getElementById('po_id_value');
  if(exactPO){
    if(String(selectedPoInput.value) !== String(exactPO.PO_Id)) setPOSelection(exactPO.PO_Id);
    else document.getElementById('poSearchResults').hidden = true;
    return;
  }
  if(selectedPoInput.value){
    selectedPoInput.value = '';
    clearPOProductFields();
    loadProductCodesForPO('');
  }
  document.getElementById('poSearchStatus').textContent = value ? 'Chọn một đơn hàng trong danh sách gợi ý.' : 'Nhập mã PO hoặc tên khách để tìm đơn hàng.';
  renderPOSearchResults(value);
});
document.getElementById('po_id').addEventListener('focus', e => {
  if(e.target.value.trim()) renderPOSearchResults(e.target.value);
});
document.getElementById('po_id').addEventListener('blur', () => {
  setTimeout(() => { document.getElementById('poSearchResults').hidden = true; }, 120);
});
document.getElementById('po_id').addEventListener('keydown', e => {
  const results = document.getElementById('poSearchResults');
  if(e.key === 'Escape'){ results.hidden = true; return; }
  if(e.key === 'ArrowDown' && !results.hidden){
    const firstOption = results.querySelector('.po-search-option');
    if(firstOption){ e.preventDefault(); firstOption.focus(); }
  }else if(e.key === 'Enter' && !results.hidden){
    const firstOption = results.querySelector('.po-search-option');
    if(firstOption){ e.preventDefault(); firstOption.click(); }
  }
});
document.getElementById('poSearchResults').addEventListener('mousedown', e => e.preventDefault());
document.getElementById('product_code').addEventListener('input', tryAutofillFromProductCode);

// ==================== TEST TABLE ====================
const PAGE_SIZE = 20;
const PAGINATION_STORAGE_PREFIX = 'burnqc.pagination.v1.';
function readSavedPage(name){
  const page = Number(sessionStorage.getItem(`${PAGINATION_STORAGE_PREFIX}${name}`));
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}
function savePage(name, page){
  if(Number.isSafeInteger(page) && page > 0){
    sessionStorage.setItem(`${PAGINATION_STORAGE_PREFIX}${name}`, String(page));
  }
}

let currentPage = readSavedPage('burn-tests');
let lastLoadedRows = [];

function matchesBurnTestSearch(row, keyword, poMap, custNameMap, poCustMap){
  const query = normalizeSearch(keyword);
  if(!query) return true;
  const values = [];
  const collect = value => {
    if(value == null) return;
    if(Array.isArray(value)){ value.forEach(collect); return; }
    if(typeof value === 'object'){ Object.values(value).forEach(collect); return; }
    values.push(String(value));
  };
  Object.entries(row).forEach(([key, value]) => {
    if(key === 'photos' || key === 'product_image_url' || /^PIC[_-]?\d+$/i.test(key)) return;
    collect(value);
  });
  const poId = row.PO_Id ?? row.purchase_order_id;
  values.push(poMap[poId], custNameMap[poCustMap[poId]]);
  return normalizeSearch(values.join(' ')).includes(query);
}

async function loadTable(resetPage = true){
  const cus_id = document.getElementById('filterCustomer').value;
  const po_id = document.getElementById('filterPo').value;
  const test_result = document.getElementById('filterResult').value;
  const search = document.getElementById('filterProduct').value.trim();
  const from_date = document.getElementById('filterFromDate').value;
  const to_date = document.getElementById('filterToDate').value;
  const params = new URLSearchParams();
  if(po_id) params.set('po_id', po_id);
  if(test_result) params.set('test_result', test_result);
  if(from_date) params.set('from_date', from_date);
  if(to_date) params.set('to_date', to_date);
  let rows = await fetch(`${API}/po-details?${params}`).then(r => r.json());
  const poMap = Object.fromEntries(posCache.map(p => [p.PO_Id, p.PO_Name]));
  const custNameMap = Object.fromEntries(clientsCache.map(c => [c.Cus_id, c.Cus_Name]));
  const poCustMap = Object.fromEntries(posCache.map(p => [p.PO_Id, p.Cus_id]));
  if(cus_id){
    rows = rows.filter(r => String(poCustMap[r.PO_Id]) === String(cus_id));
  }
  if(search) rows = rows.filter(r => matchesBurnTestSearch(r, search, poMap, custNameMap, poCustMap));
  const resultPriority = { BURNING: 0, PENDING: 1, PASS: 2, FAIL: 2 };
  rows = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const resultA = String(a.row.Test_result || 'PENDING').toUpperCase();
      const resultB = String(b.row.Test_result || 'PENDING').toUpperCase();
      return (resultPriority[resultA] ?? 2) - (resultPriority[resultB] ?? 2) || a.index - b.index;
    })
    .map(({ row }) => row);
  lastLoadedRows = rows;
  rowsCache = Object.fromEntries(rows.map(r => [r.Id, r]));
  if(resetPage) currentPage = 1;
  renderPage();
  const summary = await fetch(`${API}/po-details/summary`).then(r => r.json());
  document.getElementById('statTotal').textContent = summary.total ?? 0;
  document.getElementById('statPending').textContent = summary.pending_count ?? 0;
  document.getElementById('statPass').textContent = summary.pass_count ?? 0;
  document.getElementById('statFail').textContent = summary.fail_count ?? 0;
}

function renderPage(){
  const rows = lastLoadedRows;
  const searchKeyword = document.getElementById('filterProduct').value.trim();
  const renderMatchedText = value => highlightProductMatch(value, searchKeyword);
  const poMap = Object.fromEntries(posCache.map(p => [p.PO_Id, p.PO_Name]));
  const custNameMap = Object.fromEntries(clientsCache.map(c => [c.Cus_id, c.Cus_Name]));
  const poCustMap = Object.fromEntries(posCache.map(p => [p.PO_Id, p.Cus_id]));
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  if(currentPage > totalPages) currentPage = totalPages;
  if(currentPage < 1) currentPage = 1;
  savePage('burn-tests', currentPage);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageRows = rows.slice(start, start + PAGE_SIZE);
  const tbody = document.getElementById('tableBody');
  if(!rows.length){
    tbody.innerHTML = '<tr><td colspan="13" class="empty-state">Chưa có bản ghi test nào</td></tr>';
  } else {
    const todayStr = todayISO();
    tbody.innerHTML = pageRows.map(r => {
      const lastPhoto = getLastPhotoFromBurnRecord(r);
      // Product master image (not burn-test evidence)
      let productImg = r.product_image_url || r.image_url || '';
      if (!productImg && r.Product_Code && typeof productCodeCache === 'object') {
        const cached = productCodeCache[String(r.Product_Code).trim().toUpperCase()];
        if (cached && (cached.image_url || cached.Image_Url)) productImg = cached.image_url || cached.Image_Url;
      }
      const checked = burnSelectedIds.has(Number(r.Id)) ? 'checked' : '';
      const rowDate = String(r.Start || r.test_date || '').slice(0,10);
      const isToday = rowDate === todayStr;
      const rowClasses = [Number(currentEditId) === r.Id ? 'editing-row' : '', isToday ? 'row-today' : '', searchKeyword ? 'search-match-row' : ''].filter(Boolean).join(' ');
      const productImgCell = productImg
        ? `<td class="product-image-cell"><button type="button" class="product-image-thumb burn-product-img-btn" title="Xem ảnh sản phẩm" data-image="${escapeHtml(productImg)}" data-code="${escapeHtml(r.Product_Code || '')}"><img src="${escapeHtml(productImg)}" alt="${escapeHtml(r.Product_Code || '')}" loading="lazy" onerror="this.closest('td').innerHTML='<span class=\'product-image-empty\'>—</span>'"></button></td>`
        : `<td class="product-image-cell"><span class="product-image-empty">—</span></td>`;
      return `
      <tr id="row-${r.Id}" class="${rowClasses}">
        <td style="text-align:center"><input type="checkbox" class="burn-row-check" data-id="${r.Id}" ${checked} onchange="toggleBurnRow(this)"></td>
        ${productImgCell}
        <td class="mono test-product-cell">
          <div class="burn-photo-wrap">
            <a href="#" class="product-link" title="Chọn thao tác cho mã hàng: ${escapeHtml(r.Product_Code || '—')}" onclick="openBurnTestProductMenu(${Number(r.Id)}); return false;">${renderMatchedText(r.Product_Code)}</a>
            <div class="burn-photo-thumb" style="${lastPhoto || productImg ? '' : 'display:none'}">
              <img src="${escapeHtml(lastPhoto || productImg || '')}" data-burn-img="${r.Id}" alt="Ảnh test" onerror="this.parentElement.style.display='none'">
              ${lastPhoto ? buildBurnMediaStampHtml(r) : ''}
            </div>
          </div>
          <small>${renderMatchedText(r.Color || '—')} · ${renderMatchedText(r.Wick || '—')}</small>
        </td>
        <td><span class="test-po">${renderMatchedText(poMap[r.PO_Id] || r.PO_Id)}</span></td>
        <td><span class="test-customer">${renderMatchedText(custNameMap[poCustMap[r.PO_Id]] ?? '—')}</span></td>
        <td class="mono">${renderMatchedText(r.Diameter ?? '—')} / ${renderMatchedText(r.Height ?? '—')}</td>
        <td class="mono">${renderMatchedText(`${r.Temperature ?? '—'}°C`)}</td>
        <td class="test-info-cell"><div class="test-info-primary">${renderMatchedText(formatDateTime(r.Start) || '—')}</div><div class="test-info-secondary">${renderMatchedText(formatDateTime(r.End) || 'Chưa kết thúc')}</div></td>
        <td class="mono test-burn-time" data-id="${r.Id}" role="button" tabindex="0" title="Bấm để xem hoặc cập nhật log thời gian đốt theo ngày">${renderMatchedText(r.Total_Burn_Time ?? '—')}</td>
        <td>${renderMatchedText(r.Tester ?? '—')}</td>
        <td class="quick-result-cell" data-id="${r.Id}" data-result="${r.Test_result||'PENDING'}" title="Bấm để đổi kết quả">${searchKeyword && normalizeSearch(r.Test_result || 'PENDING').includes(normalizeSearch(searchKeyword)) ? `<mark class="prod-match-highlight">${stampHtml(r.Test_result)}</mark>` : stampHtml(r.Test_result)}</td>
        <td>${renderPics(r)}</td>
        <td><div class="row-actions test-row-actions"><button type="button" class="icon-btn" title="Sửa" onclick="editRow(${r.Id})">✎</button><button type="button" class="icon-btn danger" title="Xóa" onclick="deleteRow(${r.Id})">🗑</button></div></td>
      </tr>`;
    }).join('');
  }
  document.getElementById('countLabel').textContent = `${rows.length} bản ghi`;
  document.getElementById('lastUpdated').textContent = new Date().toLocaleTimeString(window.AppI18n?.getLocale() || 'vi-VN');
  document.getElementById('paginationControls').innerHTML = buildNumberedPaginationHtml(currentPage, totalPages);
  const totalCount = rows.length;
  const passCount = rows.filter(r => String(r.Test_result || '').toUpperCase() === 'PASS').length;
  const failCount = rows.filter(r => String(r.Test_result || '').toUpperCase() === 'FAIL').length;
  const pendingCount = rows.filter(r => String(r.Test_result || '').toUpperCase() === 'PENDING' || !r.Test_result).length;
  const burningCount = rows.filter(r => String(r.Test_result || '').toUpperCase() === 'BURNING').length;
  const statMap = { testListTotal: totalCount, testListPass: passCount, testListFail: failCount, testListPending: pendingCount, testListBurning: burningCount };
  Object.entries(statMap).forEach(([id,val]) => { const el = document.getElementById(id); if(el) el.textContent = val; });
  syncBurnSelectAll();
  updateBurnLabelsButton();
}

// ==================== BURN TEST LOG: MULTI-SELECT LABELS ====================
let burnSelectedIds = new Set();
let burnReportExportInProgress = false;
let burnReportPdfInProgress = false;

function getBurnPageRows(){
  const start = (currentPage - 1) * PAGE_SIZE;
  return lastLoadedRows.slice(start, start + PAGE_SIZE);
}

function toggleBurnRow(cb){
  const id = Number(cb?.dataset?.id ?? cb?.getAttribute('data-id'));
  if(!Number.isFinite(id)) return;
  if(cb.checked) burnSelectedIds.add(id); else burnSelectedIds.delete(id);
  syncBurnSelectAll();
  updateBurnLabelsButton();
}

function toggleBurnSelectAll(checked){
  getBurnPageRows().forEach(r => {
    const id = Number(r.Id);
    if(checked) burnSelectedIds.add(id); else burnSelectedIds.delete(id);
  });
  renderPage();
}

function syncBurnSelectAll(){
  const box = document.getElementById('burnSelectAll');
  if(!box) return;
  const pageRows = getBurnPageRows();
  if(!pageRows.length){ box.checked = false; box.indeterminate = false; box.disabled = true; return; }
  box.disabled = false;
  const selectedOnPage = pageRows.filter(r => burnSelectedIds.has(Number(r.Id))).length;
  box.checked = selectedOnPage === pageRows.length;
  box.indeterminate = selectedOnPage > 0 && selectedOnPage < pageRows.length;
}

function updateBurnLabelsButton(){
  const n = burnSelectedIds.size;
  ['burnLabelsBtn','burnLabelsXlsxBtn','burnReportsNoPhotosBtn','printSelectedBurnReportsBtn'].forEach(id => {
    const btn = document.getElementById(id);
    if(btn) btn.disabled = n === 0 ||
      (id === 'burnReportsNoPhotosBtn' && burnReportExportInProgress) ||
      (id === 'printSelectedBurnReportsBtn' && burnReportPdfInProgress);
  });
  const pdfBtn = document.getElementById('burnLabelsBtn');
  if(pdfBtn) pdfBtn.textContent = n ? `🏷️ In tem (${n})` : '🏷️ In tem';
  const reportBtn = document.getElementById('burnReportsNoPhotosBtn');
  if(reportBtn) reportBtn.textContent = n ? `📋 Excel không ảnh (${n})` : '📋 Excel không ảnh';
  const pdfReportBtn = document.getElementById('printSelectedBurnReportsBtn');
  if(pdfReportBtn) pdfReportBtn.textContent = burnReportPdfInProgress
    ? 'Đang tạo PDF...'
    : (n ? `📄 PDF báo cáo (${n})` : '📄 PDF báo cáo');
}

async function downloadSelectedBurnTestReports(){
  const ids = [...burnSelectedIds];
  if(!ids.length){ alert('Vui lòng chọn ít nhất 1 mã hàng để xuất báo cáo.'); return; }
  const btn = document.getElementById('burnReportsNoPhotosBtn');
  burnReportExportInProgress = true;
  updateBurnLabelsButton();
  btn.textContent = 'Đang tạo báo cáo...';
  try{
    const response = await fetch(`${API}/burn-tests/selected-reports/no-images.zip`, {
      method:'POST',
      headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({ ids })
    });
    if(!response.ok){
      let message = 'Không xuất được báo cáo Excel';
      try { const data = await response.json(); message = data.error || message; } catch (_) {}
      throw new Error(message);
    }
    const blob = await response.blob();
    const contentDisposition = response.headers.get('content-disposition') || '';
    const filenameMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = filenameMatch
      ? decodeURIComponent(filenameMatch[1])
      : `bao-cao-test-dot-khong-anh-${new Date().toISOString().slice(0,10)}.zip`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }catch(err){
    alert('Lỗi xuất báo cáo: ' + err.message);
  }finally{
    burnReportExportInProgress = false;
    updateBurnLabelsButton();
  }
}

async function downloadSelectedBurnTestReportsPdf(){
  const ids = [...burnSelectedIds];
  if(!ids.length){ alert('Vui lòng chọn ít nhất 1 mã hàng để xuất PDF.'); return; }
  const btn = document.getElementById('printSelectedBurnReportsBtn');
  burnReportPdfInProgress = true;
  updateBurnLabelsButton();
  btn.textContent = 'Đang tạo PDF...';
  try{
    const response = await fetch(`${API}/burn-tests/selected-reports/no-images/print`, {
      method:'POST',
      headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({ ids })
    });
    if(!response.ok){
      let message = 'Không tạo được file PDF báo cáo';
      try { const data = await response.json(); message = data.error || message; } catch (_) {}
      throw new Error(message);
    }
    const pdf = await response.blob();
    if(!pdf.size || pdf.type !== 'application/pdf') throw new Error('Dữ liệu PDF không hợp lệ hoặc file bị trống.');
    const url = URL.createObjectURL(pdf);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bao-cao-test-dot-${new Date().toISOString().slice(0,10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }catch(err){
    alert('Lỗi xuất PDF báo cáo: ' + err.message);
  }finally{
    burnReportPdfInProgress = false;
    updateBurnLabelsButton();
  }
}

async function downloadBurnTestLabels(format){
  const ids = [...burnSelectedIds];
  if(!ids.length){ alert('Vui lòng chọn ít nhất 1 mã hàng để in tem.'); return; }
  try{
    const res = await fetch(`${API}/po-details/labels.${format}`, {
      method:'POST',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ ids })
    });
    if(!res.ok){ alert('Lỗi xuất tem'); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tem-test-dot-${new Date().toISOString().slice(0,10)}.${format}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }catch(err){ alert('Lỗi xuất tem: ' + err.message); }
}


// Click thumbnail Hình SP trong nhật ký test đốt
document.getElementById('tableBody')?.addEventListener('click', (event) => {
  const btn = event.target.closest('.burn-product-img-btn');
  if(!btn) return;
  event.preventDefault();
  event.stopPropagation();
  const url = btn.getAttribute('data-image');
  const code = btn.getAttribute('data-code') || '';
  if(url && typeof openProductImage === 'function') openProductImage(url, code);
  else if(url && typeof openLightbox === 'function') openLightbox(url);
});

document.getElementById('tableBody')?.addEventListener('click', event => {
  if(event.target.closest('a, button, input, label, select, textarea, .quick-result-cell, .test-burn-time')) return;
  const row = event.target.closest('tr[id^="row-"]');
  const id = Number(row?.id.slice(4));
  if(Number.isInteger(id) && id > 0) editRow(id);
});

document.getElementById('tableBody')?.addEventListener('click', event => {
  const cell = event.target.closest('.test-burn-time');
  if(cell) openDailyBurnLogForTest(Number(cell.dataset.id));
});

document.getElementById('tableBody')?.addEventListener('keydown', event => {
  const cell = event.target.closest('.test-burn-time');
  if(cell && (event.key === 'Enter' || event.key === ' ')){
    event.preventDefault();
    openDailyBurnLogForTest(Number(cell.dataset.id));
  }
});

function goToBurnTestPage(page){
  const totalPages = Math.max(1, Math.ceil(lastLoadedRows.length / PAGE_SIZE));
  if(!Number.isInteger(page) || page < 1 || page > totalPages || page === currentPage) return;
  currentPage = page;
  savePage('burn-tests', currentPage);
  renderPage();
}

document.getElementById('paginationControls').addEventListener('click', event => {
  const button = event.target.closest('button[data-page]');
  if(button && !button.disabled) goToBurnTestPage(Number(button.dataset.page));
});

function renderPics(r){
  const filled = getPhotoSlots(r).filter(slot => r[slot]).length;
  const firstPhoto = getPhotoSlots(r).map(slot => r[slot]).find(Boolean) || '';
  const thumbDisplay = firstPhoto ? '' : 'display:none';
  return `
    <div class="burn-photo-wrap">
      <label style="cursor:pointer; color:var(--copper-dark); font-size:12px; text-decoration:underline;">${filled} ảnh<input type="file" accept="image/*" style="display:none" onchange="uploadImage(${r.Id}, this)"></label>
      <div class="burn-photo-thumb" style="${thumbDisplay}">
        <img src="${escapeHtml(firstPhoto || '')}" data-burn-img="${r.Id}" alt="Ảnh test" onerror="this.parentElement.style.display='none'">
        ${firstPhoto ? buildBurnMediaStampHtml(r) : ''}
      </div>
    </div>
  `;
}

// ==================== IMAGE COMPRESS ====================
const MAX_UPLOAD_WIDTH = 1280;
const MAX_UPLOAD_HEIGHT = 960;

async function compressImageForUpload(file){
  if(!file || /^image\/gif$/i.test(file.type)) return file;
  if(!/^image\//i.test(file.type)) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const srcW = img.naturalWidth, srcH = img.naturalHeight;
        const scale = Math.min(1, MAX_UPLOAD_WIDTH / srcW, MAX_UPLOAD_HEIGHT / srcH);
        const outW = Math.max(1, Math.round(srcW * scale));
        const outH = Math.max(1, Math.round(srcH * scale));
        if(scale >= 1 && file.size < 1024 * 1024){ URL.revokeObjectURL(url); resolve(file); return; }
        const canvas = document.createElement('canvas');
        canvas.width = outW; canvas.height = outH;
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.drawImage(img, 0, 0, outW, outH);
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url);
          if(!blob || blob.size >= file.size){ resolve(file); return; }
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type:'image/jpeg', lastModified:file.lastModified }));
        }, 'image/jpeg', 0.85);
      } catch (_) { URL.revokeObjectURL(url); resolve(file); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

async function uploadImage(id, input){
  const file = input.files[0]; if(!file) return;
  const slotInput = prompt('Nhập vị trí ảnh (PIC_1 → PIC_5):', 'PIC_1'); if(!slotInput) return;
  const match = String(slotInput).trim().toUpperCase().match(/^PIC[_-]?(\d+)$/);
  if(!match || Number(match[1]) < 1 || Number(match[1]) > 99){ alert('Vị trí ảnh không hợp lệ (PIC_1 → PIC_99)'); return; }
  const fd = new FormData();
  fd.append('pic_slot', match[1]);
  const optimizedFile = await compressImageForUpload(file);
  fd.append('file', optimizedFile);
  const res = await fetch(`${API}/po-details/${id}/images`, { method:'POST', body: fd });
  if(res.ok){ loadTable(false); } else { alert('Lỗi upload ảnh'); }
}

// ==================== IMAGE MODAL ====================
function getPhotoSlots(r){
  const nums = [];
  Object.keys(r || {}).forEach(k => {
    const m = String(k).toUpperCase().match(/^PIC[_-]?(\d+)$/);
    if(m && Number(m[1]) > 0) nums.push(Number(m[1]));
  });
  const photos = Array.isArray(r?.photos) ? r.photos : [];
  photos.forEach(p => { const n=Number(p.slot); if(Number.isInteger(n) && n>0) nums.push(n); });
  return [...new Set(nums)].sort((a,b)=>a-b).map(n=>'PIC_'+n);
}

function getNextPhotoSlot(row){
  const used=new Set(getPhotoSlots(row).map(s=>Number(String(s).match(/\d+$/)?.[0]||0)));
  for(let slot=1;slot<=99;slot++){
    if(!used.has(slot)) return 'PIC_' + slot;
  }
  throw new Error('Đã đạt giới hạn 99 ảnh cho lần test này.');
}

function openBurnTestGuide(){
  switchBurnTestGuideTab('soot');
  document.getElementById('burnTestGuideModal').classList.add('show');
}

function closeBurnTestGuide(){
  document.getElementById('burnTestGuideModal').classList.remove('show');
}

function switchBurnTestGuideTab(tab){
  const tabs = [
    ['soot', 'burnGuideSootTab', 'burnGuideSootPanel'],
    ['candle', 'burnGuideCandleTab', 'burnGuideCandlePanel'],
    ['aql', 'burnGuideAqlTab', 'burnGuideAqlPanel']
  ];
  tabs.forEach(([name, tabId, panelId]) => {
    const active = name === tab;
    const tabElement = document.getElementById(tabId);
    tabElement.classList.toggle('active', active);
    tabElement.setAttribute('aria-selected', String(active));
    tabElement.tabIndex = active ? 0 : -1;
    document.getElementById(panelId).hidden = !active;
  });
}

function buildBurnMediaStampHtml(row){
  if(!row) return '';
  const poName = (posCache.find(item => item.PO_Id === row.PO_Id) || {}).PO_Name || row.po_number || row.PO_Name || row.PO_Id || '—';
  const size = (row.Diameter != null || row.Height != null)
    ? `${row.Diameter ?? '?'} × ${row.Height ?? '?'} mm`
    : null;
  const weight = row.Weight != null && row.Weight !== '' ? `${row.Weight} g` : null;
  const colorWick = [row.Color, row.Wick].filter(Boolean).join(' · ') || null;
  const title = String(row.Product_Code ?? row.product_code ?? '—');
  const items = [['PO', String(poName)], ['COLOR', colorWick], ['SIZE', size], ['WEIGHT', weight]]
    .filter(([, value]) => value)
    .map(([label, value]) => `<div class="burn-media-stamp-row"><span class="burn-media-stamp-label">${escapeHtml(label)}</span><span class="burn-media-stamp-value">${escapeHtml(String(value))}</span></div>`)
    .join('');
  return `<div class="burn-media-stamp" aria-hidden="true"><div class="burn-media-stamp-title">${escapeHtml(title)}</div><div class="burn-media-stamp-divider"></div>${items}</div>`;
}

function syncBurnVideoFullscreenButton(frame){
  if(!frame) return;
  const button = frame.querySelector('.burn-video-fullscreen-btn');
  if(!button) return;
  const isFullscreen = document.fullscreenElement === frame || frame.classList.contains('is-fullscreen');
  button.textContent = isFullscreen ? '⤢' : '⛶';
  button.setAttribute('aria-label', isFullscreen ? 'Thoát toàn màn hình' : 'Phóng to video');
  button.title = isFullscreen ? 'Thoát toàn màn hình' : 'Phóng to video';
}

async function toggleBurnVideoFullscreen(button){
  const frame = button?.closest('.burn-video-frame');
  if(!frame) return;
  const isFullscreen = document.fullscreenElement === frame || frame.classList.contains('is-fullscreen');
  if(isFullscreen){
    if(document.fullscreenElement === frame && document.exitFullscreen){
      try{ await document.exitFullscreen(); }catch(_err){ frame.classList.remove('is-fullscreen'); }
    }else{
      frame.classList.remove('is-fullscreen');
    }
    syncBurnVideoFullscreenButton(frame);
    return;
  }
  if(frame.requestFullscreen){
    try{
      await frame.requestFullscreen();
      syncBurnVideoFullscreenButton(frame);
      return;
    }catch(_err){}
  }
  frame.classList.add('is-fullscreen');
  syncBurnVideoFullscreenButton(frame);
}

function renderBurnTestVideos(videos){
  const grid = document.getElementById('burnTestVideos');
  if(!Array.isArray(videos) || !videos.length){
    grid.innerHTML = '<div class="log-empty">Chưa có video bằng chứng.</div>';
    return;
  }
  grid.innerHTML = videos.map(video => `<article class="burn-video-card">
    <div class="burn-video-frame"><video controls controlslist="nofullscreen" playsinline webkit-playsinline preload="metadata" src="${escapeHtml(video.file_url)}"></video>${buildBurnMediaStampHtml(currentModalRow)}<button type="button" class="burn-video-fullscreen-btn" aria-label="Phóng to video" title="Phóng to video" onclick="toggleBurnVideoFullscreen(this)">⛶</button></div>
    <div class="burn-video-meta"><span>${Number(video.duration_seconds).toFixed(1)} giây</span><button type="button" class="pic-upload-btn" style="color:#d64b4b" data-require-auth="1" onclick="deleteBurnTestVideo(${Number(video.id)})">🗑 Xóa</button></div>
  </article>`).join('');
}

async function deleteBurnTestVideo(videoId){
  if(!currentModalRow || !confirm('Xóa video này khỏi hồ sơ Burn Test?')) return;
  try{
    const res = await fetch(`${API}/burn-tests/${currentModalRow.Id}/videos/${videoId}`, { method:'DELETE' });
    if(!res.ok){
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Xóa video thất bại');
    }
    currentModalRow.videos = currentModalRow.videos.filter(video => Number(video.id) !== Number(videoId));
    renderBurnTestVideos(currentModalRow.videos);
  }catch(err){ alert('✕ ' + err.message); }
}

function addExtraPhoto(){
  if(!currentModalRow) return;
  openCamera(currentModalRow.Id, getNextPhotoSlot(currentModalRow));
}

function closeBurnTestProductMenu(){
  const menu = document.getElementById('burnTestProductMenu');
  if(menu) menu.remove();
  if(!document.querySelector('.modal-overlay.show')) document.body.classList.remove('modal-open');
}

function openBurnTestProductMenu(id){
  closeBurnTestProductMenu();
  const test = rowsCache[id] || lastLoadedRows.find(row => Number(row.Id) === Number(id));
  if(!test){
    alert('Không tìm thấy mã hàng trong danh sách hiện tại.');
    return;
  }

  const productCode = String(test.Product_Code || '').trim();
  const menu = document.createElement('div');
  menu.id = 'burnTestProductMenu';
  menu.className = 'product-test-menu-overlay';
  menu.innerHTML = `
    <div class="product-test-menu-card" role="dialog" aria-modal="true" aria-labelledby="burnTestProductMenuTitle">
      <div class="product-test-menu-head">
        <div>
          <span class="eyebrow">MÃ HÀNG</span>
          <h3 id="burnTestProductMenuTitle">${escapeHtml(productCode || '—')}</h3>
          <small>Chọn thao tác cho mã hàng trong nhật ký test đốt</small>
        </div>
        <button type="button" class="icon-btn" data-action="close" title="Đóng">✕</button>
      </div>
      <div class="product-test-menu-options">
        <button type="button" class="product-test-option" data-action="details">
          <span class="product-test-option-icon">🖼️</span>
          <span><b>Ảnh chi tiết</b><small>Xem ảnh và thông tin của mã hàng trong lần test này.</small></span>
          <span class="product-test-option-arrow">›</span>
        </button>
        <button type="button" class="product-test-option" data-action="capture" data-require-auth="1">
          <span class="product-test-option-icon">📷</span>
          <span><b>Chụp ảnh</b><small>Chuyển sang form chụp ảnh của mã hàng và PO này.</small></span>
          <span class="product-test-option-arrow">›</span>
        </button>
      </div>
      <div class="product-test-menu-foot"><button type="button" class="btn btn-ghost" data-action="close">Đóng</button></div>
    </div>`;
  document.body.appendChild(menu);
  document.body.classList.add('modal-open');

  menu.querySelectorAll('[data-action="close"]').forEach(button => {
    button.addEventListener('click', closeBurnTestProductMenu);
  });
  menu.querySelector('[data-action="details"]').addEventListener('click', () => {
    closeBurnTestProductMenu();
    openImageModal(Number(test.Id || id)).catch(err => alert('Không mở được ảnh chi tiết: ' + err.message));
  });
  menu.querySelector('[data-action="capture"]').addEventListener('click', () => {
    closeBurnTestProductMenu();
    openProductPhotoCapture(test.PO_Id || test.purchase_order_id, productCode)
      .catch(err => alert('Không mở được form chụp ảnh: ' + err.message));
  });
  menu.addEventListener('click', event => {
    if(event.target === menu) closeBurnTestProductMenu();
  });
  menu.addEventListener('keydown', event => {
    if(event.key === 'Escape') closeBurnTestProductMenu();
  });
}

async function openImageModal(id){
  let r = rowsCache[id];
  if(!r || !Array.isArray(r.videos)){ r = await fetch(`${API}/po-details/${id}`).then(res => res.json()); }
  if(r.error){ alert('Không tải được dữ liệu bản ghi'); return; }
  // Bổ sung Weight/Size/Frag từ products nếu thiếu
  if((r.Weight == null || r.Weight === '') && r.Product_Code && r.PO_Id){
    try{
      const prods = await fetch(`${API}/products?order_id=${r.PO_Id}`).then(x => x.json());
      if(Array.isArray(prods)){
        const code = String(r.Product_Code).trim().toUpperCase();
        const match = prods.find(p => String(p.Product_Code || '').trim().toUpperCase() === code);
        if(match){
          if(match.Weight != null && match.Weight !== '') r.Weight = match.Weight;
          if(!r.Size && match.Size) r.Size = match.Size;
          if(!r.Frag && match.Fragrance) r.Frag = match.Fragrance;
        }
      }
    }catch(_e){}
  }
  currentModalRow = r;
  currentModalRow.videos = Array.isArray(r.videos) ? r.videos : [];
  renderBurnTestVideos(currentModalRow.videos);
  document.getElementById('modalProductCode').textContent = r.Product_Code;
  document.getElementById('modalPo').textContent = (posCache.find(p => p.PO_Id === r.PO_Id) || {}).PO_Name || r.PO_Id;
  document.getElementById('modalStart').textContent = formatDateTime(r.Start);
  document.getElementById('modalEnd').textContent = formatDateTime(r.End);
  document.getElementById('modalBurnTime').textContent = r.Total_Burn_Time || '—';
  document.getElementById('modalTemp').textContent = r.Temperature != null ? r.Temperature + '°C' : '—';
  document.getElementById('modalResult').innerHTML = stampHtml(r.Test_result);
  const photoSlots = getPhotoSlots(r);
  document.getElementById('picGrid').innerHTML = photoSlots.map((slot, i) => {
    const url = r[slot]; const num = Number(String(slot).match(/\d+$/)?.[0] || (i + 1));
    return `<div class="pic-slot"><div class="pic-frame" data-slot="${slot}" data-id="${r.Id}">
      ${url ? `<img src="${escapeHtml(url)}" alt="Ảnh ${num}" onclick="openLightbox('${escapeHtml(url)}')">${buildBurnMediaStampHtml(r)}` : `<div class="pic-empty"><span>🖼</span>Kéo ảnh vào đây<br>hoặc bấm để chọn</div>`}
      <div class="drop-hint">Thả ảnh vào đây</div><div class="spinner"></div>
    </div><div class="pic-label"><span>Ảnh ${num}</span><div class="pic-actions">
      <button type="button" class="pic-upload-btn" onclick="openCamera(${r.Id}, '${slot}')">📷 Chụp</button>
      <label class="pic-upload-btn">${url ? 'Thay ảnh' : 'Tải lên'}<input type="file" accept="image/*" style="display:none" onchange="uploadImageToSlot(${r.Id}, '${slot}', this.files[0])"></label>
      ${url ? `<button type="button" class="pic-upload-btn" style="color:#d64b4b" onclick="deleteBurnPhoto(${r.Id}, '${slot}')">🗑 Xóa</button>` : ''}
    </div></div></div>`;
  }).join('');
  wireDragAndDrop();
  document.getElementById('imageModal').classList.add('show');
  const logCustomerId = (posCache.find(p => Number(p.PO_Id) === Number(r.PO_Id)) || {}).Cus_id || '';
  await loadLogs(r.Id, logCustomerId);
}

function closeImageModal(){
  document.getElementById('imageModal').classList.remove('show');
  currentModalRow = null; closeCamera(); closeLogForm();
  document.getElementById('logTableWrap').innerHTML = '';
}

function editCurrentModalTest(){
  const id = currentModalRow?.Id;
  if(!id) return;
  closeImageModal();
  editRow(id);
}

function exportBurnTestPdf(){
  if(!currentModalRow) return;
  const btn = document.getElementById('exportPdfBtn'); const original = btn.textContent;
  btn.disabled = true; btn.textContent = 'Đang xuất...';
  window.location.href = `${API}/burn-tests/${currentModalRow.Id}/report.pdf`;
  setTimeout(() => { btn.disabled = false; btn.textContent = original; }, 1500);
}
function exportBurnTestXlsx(includePhotos = true){
  if(!currentModalRow) return;
  const btn = document.getElementById(includePhotos ? 'exportXlsxBtn' : 'exportXlsxNoPhotosBtn'); const original = btn.textContent;
  btn.disabled = true; btn.textContent = 'Đang xuất...';
  const query = includePhotos ? '' : '?include_images=0';
  window.location.href = `${API}/burn-tests/${currentModalRow.Id}/report.xlsx${query}`;
  setTimeout(() => { btn.disabled = false; btn.textContent = original; }, 1500);
}
function exportBurnTestXlsxPage2(){
  if(!currentModalRow) return;
  const btn = document.getElementById('exportXlsxPage2Btn'); const original = btn.textContent;
  btn.disabled = true; btn.textContent = 'Đang xuất...';
  window.location.href = `${API}/burn-tests/${currentModalRow.Id}/report-page-2.xlsx`;
  setTimeout(() => { btn.disabled = false; btn.textContent = original; }, 1500);
}

// ==================== LOGS ====================
async function loadLogs(testId, customerId = ''){
  const wrap = document.getElementById('logTableWrap');
  const standardsBox = document.getElementById('logSurfaceStandards');
  wrap.innerHTML = '<div class="log-empty">Đang tải...</div>';
  if(standardsBox){ standardsBox.style.display = 'block'; standardsBox.innerHTML = '<div class="log-empty">Đang tải tiêu chuẩn...</div>'; }
  try{
    const [logs, evaluation] = await Promise.all([
      fetch(`${API}/burn-tests/${testId}/logs`).then(res => res.json()),
      fetch(`${API}/burn-tests/${testId}/evaluation`).then(res => res.ok ? res.json() : null).catch(() => null)
    ]);
    renderLogSurfaceStandards(evaluation, customerId, currentModalRow?.Material_Types || []);
    if(!Array.isArray(logs) || logs.length === 0){ wrap.innerHTML = '<div class="log-empty">Chưa có log kiểm tra nào.</div>'; return; }
    const usedSamplesByTime = new Map();
    const displayLogs = logs.map(log => {
      const key = String(log.time_label || '').trim().toUpperCase();
      const used = usedSamplesByTime.get(key) || new Set();
      const requested = Number(log.sample_no);
      const sampleNo = Number.isInteger(requested) && requested >= 1 && requested <= 3 && !used.has(requested)
        ? requested
        : [1,2,3].find(value => !used.has(value)) || 1;
      used.add(sampleNo);
      usedSamplesByTime.set(key, used);
      return { ...log, display_sample_no: sampleNo };
    });
    wrap.innerHTML = `<div class="log-table-wrap"><table class="log-table">
      <thead><tr><th>Thời gian</th><th>Mẫu</th><th>Trạng thái bấc</th><th>Trạng thái ngọn lửa</th><th>Chiều cao ngọn lửa</th><th>Tình trạng bể đốt</th><th>Nhiệt độ</th><th>Ghi chú</th><th></th></tr></thead>
      <tbody>${displayLogs.map(l => `<tr>
        <td class="mono">${escapeHtml(l.time_label)}</td>
        <td>Mẫu ${l.display_sample_no}</td>
        <td>${escapeHtml(l.wick_status)}</td>
        <td>${escapeHtml(l.flame_status)}</td>
        <td class="mono">${l.wick_height_mm != null ? l.wick_height_mm + ' mm' : '—'}</td>
        <td>${escapeHtml(l.vessel_condition)}</td>
        <td class="mono">${l.temperature_c != null ? l.temperature_c + '°C' : '—'}</td>
        <td>${l.note ? escapeHtml(l.note) : '—'}</td>
        <td><div class="row-actions"><button type="button" class="icon-btn" title="Sửa mẫu ${l.display_sample_no}" onclick='editLog(${JSON.stringify({ ...l, sample_no: l.display_sample_no })})'>✎</button><button type="button" class="icon-btn danger" title="Xóa mẫu ${l.display_sample_no}" onclick="deleteLog(${l.id})">🗑</button></div></td>
      </tr>`).join('')}</tbody></table></div>`;
  } catch(_e){ wrap.innerHTML = '<div class="log-empty">Không tải được log.</div>'; }
}

function logCustomerOptions(selectedCustomerId){
  const clients = Array.isArray(clientsCache) ? clientsCache : [];
  return '<option value="">— Chọn khách hàng —</option>' + clients.map(c => `<option value="${c.Cus_id}"${String(c.Cus_id) === String(selectedCustomerId) ? ' selected' : ''}>${escapeHtml(c.Cus_Name)}</option>`).join('');
}

function materialCriterionMatches(material, criterion){
  const c = String(criterion || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if(material === 'glass_ceramic') return /thuy tinh|gom/.test(c);
  if(material === 'tin_iron') return /thiec|sat|kim loai/.test(c);
  if(material === 'plastic') return /nhua|plastic/.test(c);
  return false;
}
function materialLabel(material){
  return material === 'glass_ceramic' ? 'Thủy tinh / gốm' : material === 'tin_iron' ? 'Lon thiếc / sắt' : 'Nhựa / plastic';
}
function renderLogSurfaceStandards(evaluation, selectedCustomerId = '', selectedMaterials = []){
  const box = document.getElementById('logSurfaceStandards');
  if(!box) return;
  const materials = Array.isArray(selectedMaterials) ? selectedMaterials : [];
  const rows = (evaluation?.results || []).filter(x => /nhiệt độ bề mặt|nhiet do be mat/i.test(String(x.criterion || '')) && (!materials.length || materials.some(m => materialCriterionMatches(m, x.criterion))));
  if(!rows.length){ box.style.display = 'none'; return; }
  const html = rows.map(x => {
    const state = x.status === 'PASS' ? 'qc-eval-ok' : x.status === 'FAIL' ? 'qc-eval-bad' : 'qc-eval-pending';
    const min = x.min ?? x.min_value;
    const max = x.max ?? x.max_value;
    const unit = x.unit || '°C';
    const limit = (min != null ? '≥ ' + min : '') + (min != null && max != null ? ' ; ' : '') + (max != null ? '≤ ' + max : '');
    const value = x.values?.length ? x.values.join(', ') + ' ' + unit : '—';
    return `<div class="qc-eval-row"><div><b>${escapeHtml(x.criterion || 'Nhiệt độ bề mặt')}</b></div><div>${escapeHtml(value)}</div><div>${escapeHtml(limit || '—')}${limit ? ' ' + escapeHtml(unit) : ''}</div><div class="${state}"><b>${escapeHtml(x.status || 'PENDING')}</b> — ${escapeHtml(x.message || '')}</div></div>`;
  }).join('');
  box.style.display = 'block';
  const checks = ['glass_ceramic', 'tin_iron', 'plastic'].map(material => `<label style="display:inline-flex;align-items:center;gap:4px;margin-right:10px;font-weight:600"><input type="checkbox" value="${material}"${materials.includes(material) ? ' checked' : ''} onchange="saveLogMaterials(${evaluation?.test_id || 0})">${materialLabel(material)}</label>`).join('');
  box.innerHTML = `<div class="qc-eval-head" style="align-items:flex-start;flex-wrap:wrap"><span class="qc-eval-title">🌡️ Tiêu chuẩn nhiệt độ bề mặt</span><label style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:600;color:#53636e">Khách hàng <select id="logStandardCustomer" style="min-width:170px;padding:5px 7px;border:1px solid #d7dfe4;border-radius:4px;font-size:11px" onchange="loadLogStandardsForCustomer(${evaluation?.test_id || 0}, this.value)">${logCustomerOptions(selectedCustomerId)}</select></label></div><div style="margin-top:8px;line-height:1.8"><b style="margin-right:8px">Nguyên liệu áp dụng:</b>${checks}</div>${html}`;
}

async function loadLogStandardsForCustomer(testId, customerId){
  if(!customerId){
    try { const ev = await fetch(`${API}/burn-tests/${testId}/evaluation`).then(r => r.json()); renderLogSurfaceStandards(ev, ''); } catch(_e){}
    return;
  }
  try{
    const standards = await fetch(`${API}/settings/standards?customer_id=${encodeURIComponent(customerId)}`).then(r => r.json());
    const results = (Array.isArray(standards) ? standards : []).map(s => ({name:s.name, criterion:s.criterion, min:s.min_value, max:s.max_value, unit:s.unit || '°C', status:'PENDING', message:'Tiêu chuẩn theo khách hàng đã chọn'}));
    renderLogSurfaceStandards({test_id:Number(testId), results}, customerId, currentModalRow?.Material_Types || []);
  }catch(_e){}
}

async function saveLogMaterials(testId){
  const materials = [...document.querySelectorAll('#logSurfaceStandards input[type="checkbox"]:checked')].map(x => x.value);
  try{
    const res = await fetch(`${API}/burn-tests/${testId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({material_types:materials}) });
    if(!res.ok) throw new Error('Không lưu được nguyên liệu áp dụng');
    const updated = await res.json();
    currentModalRow = { ...currentModalRow, ...updated };
    const customerId = (posCache.find(p => Number(p.PO_Id) === Number(currentModalRow.PO_Id)) || {}).Cus_id || '';
    await loadLogs(testId, customerId);
  }catch(err){ alert(err.message); }
}

function toggleLogForm(){ const form = document.getElementById('logForm'); if(form.classList.contains('show')) closeLogForm(); else openLogForm(); }
function logSampleFieldIds(sampleNo){
  return ['WickStatus','FlameStatus','WickHeight','VesselCondition','Temperature','Note']
    .map(field => `log${sampleNo}${field}`);
}
function clearLogSampleFields(){
  [1,2,3].forEach(sampleNo => logSampleFieldIds(sampleNo).forEach(id => {
    const field = document.getElementById(id);
    if(field) field.value = '';
  }));
}
function setLogFormEditMode(sampleNo=null){
  [1,2,3].forEach(number => {
    const card = document.getElementById(`logSampleCard${number}`);
    if(card) card.hidden = sampleNo !== null && number !== Number(sampleNo);
  });
  const saveButton = document.getElementById('saveLogBtn');
  if(saveButton) saveButton.textContent = sampleNo === null ? 'Lưu log cho 3 mẫu' : `Lưu log mẫu ${sampleNo}`;
}
function openLogForm(){
  document.getElementById('logForm').classList.add('show');
  document.getElementById('toggleLogFormBtn').textContent = '− Đóng form';
  document.getElementById('logEditingId').value = '';
  document.getElementById('logEditingSampleNo').value = '';
  clearLogSampleFields();
  setLogFormEditMode();
}
function closeLogForm(){
  document.getElementById('logForm').classList.remove('show');
  document.getElementById('toggleLogFormBtn').textContent = '+ Thêm log';
  ['logEditingId','logEditingSampleNo','logTimeLabel'].forEach(id => { const el = document.getElementById(id); if(el) el.value = ''; });
  clearLogSampleFields();
  setLogFormEditMode();
  const m = document.getElementById('logFormMsg'); if(m){ m.textContent = ''; m.className = 'msg'; }
}
function editLog(log){
  openLogForm();
  document.getElementById('logEditingId').value = log.id;
  const sampleNo = Number(log.sample_no) || 1;
  document.getElementById('logEditingSampleNo').value = sampleNo;
  setLogFormEditMode(sampleNo);
  document.getElementById('logTimeLabel').value = log.time_label || '';
  const values = {
    WickStatus: log.wick_status || '',
    FlameStatus: log.flame_status || '',
    WickHeight: log.wick_height_mm ?? '',
    VesselCondition: log.vessel_condition || '',
    Temperature: log.temperature_c ?? '',
    Note: log.note || ''
  };
  Object.entries(values).forEach(([field, value]) => {
    const input = document.getElementById(`log${sampleNo}${field}`);
    if(input) input.value = value;
  });
}
async function submitLog(){
  if(!currentModalRow) return;
  const msg = document.getElementById('logFormMsg');
  msg.textContent = ''; msg.className = 'msg';
  const editingId = document.getElementById('logEditingId').value;
  const timeLabel = document.getElementById('logTimeLabel').value.trim();
  const samples = [1,2,3].map(sampleNo => ({
    wick_status: document.getElementById(`log${sampleNo}WickStatus`).value.trim(),
    flame_status: document.getElementById(`log${sampleNo}FlameStatus`).value.trim(),
    wick_height_mm: document.getElementById(`log${sampleNo}WickHeight`).value,
    vessel_condition: document.getElementById(`log${sampleNo}VesselCondition`).value.trim(),
    temperature_c: document.getElementById(`log${sampleNo}Temperature`).value,
    note: document.getElementById(`log${sampleNo}Note`).value.trim()
  }));
  const testId = currentModalRow.Id;
  const sampleNo = Number(document.getElementById('logEditingSampleNo').value);
  const url = editingId
    ? `${API}/burn-tests/${testId}/logs/${editingId}`
    : `${API}/burn-tests/${testId}/logs/batch`;
  const method = editingId ? 'PUT' : 'POST';
  const payload = editingId
    ? { time_label: timeLabel, sample_no: sampleNo, ...samples[sampleNo - 1] }
    : { time_label: timeLabel, samples };
  try{
    const res = await fetch(url, { method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Lưu log thất bại');
    closeLogForm(); await loadLogs(testId);
  } catch(err){ msg.textContent = err.message; msg.className = 'msg err show'; }
}
async function deleteLog(logId){
  if(!currentModalRow) return;
  if(!confirm('Xóa log kiểm tra này?')) return;
  const testId = currentModalRow.Id;
  try{
    const res = await fetch(`${API}/burn-tests/${testId}/logs/${logId}`, { method:'DELETE' });
    if(!res.ok && res.status !== 204){ const data = await res.json().catch(() => ({})); throw new Error(data.error || 'Xóa log thất bại'); }
    await loadLogs(testId);
  } catch(err){ alert(err.message); }
}

// ==================== DRAG & DROP ====================
function wireDragAndDrop(){
  const grid = document.getElementById('picGrid');
  if(!grid) return;

  const nextExtraSlots = () => {
    const used = new Set(getPhotoSlots(currentModalRow || {}).map(slot => {
      const m = String(slot).match(/\d+$/); return m ? Number(m[0]) : 0;
    }).filter(Boolean));
    let n = 1;
    return () => {
      while(used.has(n)) n++;
      const slot = n++;
      used.add(slot);
      return slot;
    };
  };

  const uploadDroppedFiles = async (files, preferredSlot) => {
    const list = Array.from(files || []).filter(f => f && f.type && f.type.startsWith('image/'));
    if(!list.length){ alert('Chỉ chấp nhận file ảnh'); return; }
    const id = currentModalRow && currentModalRow.Id;
    if(!id) return;

    let next = nextExtraSlots();
    for(let i = 0; i < list.length; i++){
      let slot = preferredSlot && i === 0 ? preferredSlot : `PIC_${next()}`;
      try {
        await uploadImageToSlot(id, slot, list[i]);
      }
      catch(err){ alert('✕ ' + err.message); }
    }
  };

  grid.querySelectorAll('.pic-frame').forEach(frame => {
    const id = frame.dataset.id, slot = frame.dataset.slot;
    frame.addEventListener('click', (e) => {
      if(frame.classList.contains('uploading')) return;
      if(e.target.tagName === 'IMG') return;
      const input = frame.parentElement.querySelector('input[type=file]');
      if(input) input.click();
    });
    ['dragenter','dragover'].forEach(evt => frame.addEventListener(evt, (e) => {
      e.preventDefault(); e.stopPropagation(); frame.classList.add('drag-over');
    }));
    ['dragleave','dragend'].forEach(evt => frame.addEventListener(evt, (e) => {
      e.preventDefault(); e.stopPropagation(); frame.classList.remove('drag-over');
    }));
    frame.addEventListener('drop', async (e) => {
      e.preventDefault(); e.stopPropagation();
      frame.classList.remove('drag-over');
      await uploadDroppedFiles(e.dataTransfer.files, slot);
    });
  });

  const extra = document.querySelector('#imageModal .extra-photo-dropzone');
  if(extra){
    ['dragenter','dragover'].forEach(evt => extra.addEventListener(evt, e => {
      e.preventDefault(); e.stopPropagation(); extra.classList.add('drag-over');
    }));
    ['dragleave','dragend'].forEach(evt => extra.addEventListener(evt, e => {
      e.preventDefault(); e.stopPropagation(); extra.classList.remove('drag-over');
    }));
    extra.addEventListener('drop', async e => {
      e.preventDefault(); e.stopPropagation();
      extra.classList.remove('drag-over');
      await uploadDroppedFiles(e.dataTransfer.files);
    });
    extra.addEventListener('click', e => {
      if(e.target.closest('button')) return;
      addExtraPhoto();
    });
    extra.addEventListener('keydown', e => {
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); addExtraPhoto(); }
    });
  }
}
async function uploadImageToSlot(id, slot, file, frameEl, openModalAfterUpload = true){
  if(!file) return false;
  const frame = frameEl || document.querySelector(`.pic-frame[data-slot="${slot}"][data-id="${id}"]`);
  if(frame) frame.classList.add('uploading');
  const fd = new FormData();
  const slotNumber = String(slot).match(/(?:PIC[_-]?)?(\d+)$/)?.[1];
  if(!slotNumber || Number(slotNumber) < 1 || Number(slotNumber) > 99){ if(frame) frame.classList.remove('uploading'); alert('Vị trí ảnh không hợp lệ'); return false; }
  try{
    fd.append('pic_slot', slotNumber);
    const optimizedFile = await compressImageForUpload(file);
    fd.append('file', optimizedFile);
    const res = await fetch(`${API}/po-details/${id}/images`, { method:'POST', body: fd });
    if(!res.ok){ const data = await res.json().catch(() => ({})); throw new Error(data.error || 'Lỗi upload ảnh'); }
    await loadTable(false);
    if(openModalAfterUpload) await openImageModal(id);
    return true;
  } catch(err){ alert('✕ ' + err.message); if(frame) frame.classList.remove('uploading'); return false; }
}

async function deleteBurnPhoto(id, slot){
  if(!id || !slot) return;
  if(!confirm(`Xóa ảnh ${slot} khỏi test này?`)) return;
  try{
    const slotNumber = String(slot).match(/(?:PIC[_-]?)?(\d+)$/)?.[1];
    if(!slotNumber) throw new Error('Vị trí ảnh không hợp lệ');
    const res = await fetch(`${API}/po-details/${id}/photos/${slotNumber}`, { method:'DELETE' });
    if(!res.ok){
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Xóa ảnh thất bại');
    }
    await loadTable(false);
    await openImageModal(id);
  }catch(err){
    alert('✕ ' + err.message);
  }
}

// ==================== LIGHTBOX ====================
// ==================== LIGHTBOX ====================
let lightboxPhotos = [];   // danh sách URL ảnh đang xem
let lightboxIndex  = 0;    // vị trí hiện tại
let lightboxContext = null;

// Hàm tiện: chụp lại photo list từ currentModalRow (burn test)
function buildBurnPhotoList(){
  if(!currentModalRow) return [];
  return getPhotoSlots(currentModalRow)
    .map(slot => currentModalRow[slot])
    .filter(Boolean);
}

function openLightbox(url, context, photosOverride){
  const lightbox = document.getElementById('lightbox');
  lightbox?.classList.toggle('customer-check-lightbox', context === 'customer-check');
  lightbox?.classList.toggle('product-detail-lightbox', context === 'product-detail');
  // 1) Xây danh sách ảnh theo context
  let photos = [];
  if(Array.isArray(photosOverride)){
    photos = photosOverride.slice();
  } else if(context === 'sample'){
    photos = Array.isArray(window._sampleViewerPhotos) ? window._sampleViewerPhotos.slice() : [];
  } else if(context === 'customer-check'){
    photos = Array.isArray(window._customerCheckViewerPhotos) ? window._customerCheckViewerPhotos.slice() : [];
  } else if(context === 'photo-capture'){
    photos = Array.isArray(window._photoCaptureViewerPhotos) ? window._photoCaptureViewerPhotos.slice() : [];
  } else {
    photos = buildBurnPhotoList();
  }

  // 2) Fallback: chỉ 1 ảnh, không cho navigate
  if(!photos.length) photos = [url];

  // 3) Xác định index của url đang click
  let idx = photos.indexOf(url);
  if(idx < 0){
    // URL có thể bị append ?t=... → so khớp theo phần path
    const base = String(url).split('?')[0];
    idx = photos.findIndex(p => String(p).split('?')[0] === base);
  }
  if(idx < 0){ idx = 0; photos = [url]; }

  lightboxPhotos  = photos;
  lightboxIndex   = idx;
  lightboxContext = context || 'burn';

  renderLightbox();
  document.getElementById('lightbox').classList.add('show');
}

function renderLightbox(){
  const img     = document.getElementById('lightboxImg');
  const counter = document.getElementById('lightboxCounter');
  const prev    = document.querySelector('.lightbox-prev');
  const next    = document.querySelector('.lightbox-next');
  const info    = document.getElementById('lightboxInfo');
  document.getElementById('lightboxContextMenu')?.classList.remove('show');

  const url = lightboxPhotos[lightboxIndex] || '';
  // fade đổi ảnh cho mượt
  img.style.opacity = '0';
  img.onload  = () => { img.style.opacity = '1'; };
  img.onerror = () => { img.style.opacity = '1'; };
  img.src = url;
  const stamp = document.getElementById('lightboxStamp');
  const stampRow = getLightboxStampRow();
  const burnStamp = stampRow ? buildBurnMediaStampHtml(stampRow) : '';
  stamp.innerHTML = burnStamp;
  stamp.style.display = burnStamp ? 'block' : 'none';
  const copyOriginalButton = document.getElementById('copyLightboxCopyBtn');
  if(copyOriginalButton) copyOriginalButton.hidden = false;
  document.getElementById('copyLightboxStampedBtn').hidden = !stampRow;
  document.getElementById('copyAllLightboxStampedBtn').hidden = !stampRow || lightboxPhotos.length < 2;
  document.getElementById('lightboxCopyBtn').textContent = '📋 Copy ảnh';

  // Counter + nav buttons
  const total = lightboxPhotos.length;
  if(total > 1){
    counter.style.display = 'inline-block';
    counter.textContent = `${lightboxIndex + 1} / ${total}`;
    prev.style.display = 'flex';
    next.style.display = 'flex';
    prev.disabled = lightboxIndex <= 0;
    next.disabled = lightboxIndex >= total - 1;
  } else {
    counter.style.display = 'none';
    prev.style.display    = 'none';
    next.style.display    = 'none';
  }

  info.innerHTML = '';
  info.style.display = 'none';
}

function getLightboxStampRow(){
  if(lightboxContext === 'burn') return currentModalRow;
  if(lightboxContext === 'photo-capture'){
    return photoCaptureRows.find(row => Number(row.Id || row.id) === Number(photoCaptureSelectedId)) || null;
  }
  return null;
}

function lightboxPrev(){
  if(lightboxIndex > 0){ lightboxIndex--; renderLightbox(); }
}
function lightboxNext(){
  if(lightboxIndex < lightboxPhotos.length - 1){ lightboxIndex++; renderLightbox(); }
}
async function copyLightboxImage(withStamp = false){
  const button = document.getElementById('lightboxCopyBtn');
  document.getElementById('lightboxContextMenu')?.classList.remove('show');
  const url = lightboxPhotos[lightboxIndex];
  if(!url) return;
  const stampRow = getLightboxStampRow();
  if(withStamp && !stampRow) throw new Error('Không tìm thấy thông tin Burn Test để đóng dấu ảnh.');
  if(!navigator.clipboard?.write || typeof ClipboardItem === 'undefined'){
    button.textContent = 'Không hỗ trợ copy';
    return;
  }
  button.disabled = true;
  button.textContent = 'Đang copy…';
  try{
    const imageBlobPromise = (async () => {
      const response = await fetch(url, { credentials:'same-origin' });
      if(!response.ok) throw new Error('Không tải được ảnh');
      const sourceBlob = await response.blob();
      if(sourceBlob.type === 'image/png' && !withStamp) return sourceBlob;
      const bitmap = await createImageBitmap(sourceBlob);
      try{
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width; canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        if(!context) throw new Error('Không thể xử lý ảnh để copy.');
        context.drawImage(bitmap, 0, 0);
        if(withStamp) stampInfoOnCanvas(context, canvas.width, canvas.height, stampRow);
        return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Không chuyển được ảnh PNG')), 'image/png'));
      }finally{
        bitmap.close();
      }
    })();
    const htmlBlobPromise = imageBlobPromise.then(blob => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Blob([`<html><body><!--StartFragment--><img src="${reader.result}" alt="Ảnh"></body></html>`], { type:'text/html' }));
      reader.onerror = () => reject(new Error('Không tạo được dữ liệu HTML cho Excel'));
      reader.readAsDataURL(blob);
    }));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png':imageBlobPromise, 'text/html':htmlBlobPromise })]);
    button.textContent = withStamp ? '✓ Đã copy ảnh kèm dấu' : '✓ Đã copy ảnh';
  }catch(err){
    button.textContent = 'Copy thất bại';
    console.error('Copy lightbox image:', err);
  }finally{
    button.disabled = false;
    setTimeout(() => {
      if(button.isConnected) button.textContent = lightboxContext === 'photo-capture'
        ? '📋 Copy ảnh kèm dấu'
        : '📋 Copy ảnh';
    }, 1800);
  }
}

async function copyAllLightboxImages(){
  const button = document.getElementById('lightboxCopyBtn');
  document.getElementById('lightboxContextMenu')?.classList.remove('show');
  const stampRow = getLightboxStampRow();
  if(!stampRow) throw new Error('Không tìm thấy thông tin Burn Test để đóng dấu ảnh.');
  if(!lightboxPhotos.length) return;
  if(!navigator.clipboard?.write || typeof ClipboardItem === 'undefined'){
    button.textContent = 'Không hỗ trợ copy';
    return;
  }

  button.disabled = true;
  button.textContent = 'Đang copy tất cả…';
  try{
    const imageBlobs = [];
    const htmlParts = [];

    for(let i = 0; i < lightboxPhotos.length; i++){
      const response = await fetch(lightboxPhotos[i], { credentials:'same-origin' });
      if(!response.ok) throw new Error(`Không tải được ảnh ${i + 1}`);
      const sourceBlob = await response.blob();
      const bitmap = await createImageBitmap(sourceBlob);
      try{
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        if(!context) throw new Error('Không thể xử lý ảnh để copy.');
        context.drawImage(bitmap, 0, 0);
        stampInfoOnCanvas(context, canvas.width, canvas.height, stampRow);
        const blob = await new Promise((resolve, reject) => {
          canvas.toBlob(result => result ? resolve(result) : reject(new Error('Không chuyển được ảnh PNG')), 'image/png');
        });
        imageBlobs.push(blob);
        htmlParts.push(`<div style="margin:0 0 12px 0;page-break-inside:avoid"><img src="${await blobToDataUrl(blob)}" alt="Ảnh ${i + 1}" style="display:block;max-width:100%;height:auto"></div>`);
      }finally{
        bitmap.close();
      }
    }

    const htmlBlob = new Blob([
      `<html><body><!--StartFragment--><div>${htmlParts.join('')}</div><!--EndFragment--></body></html>`
    ], { type:'text/html' });
    const textBlob = new Blob(
      [`Đã copy ${imageBlobs.length} ảnh kèm con dấu`],
      { type:'text/plain' }
    );
    await navigator.clipboard.write([
      new ClipboardItem({
        'image/png': Promise.resolve(imageBlobs[0]),
        'text/html': Promise.resolve(htmlBlob),
        'text/plain': Promise.resolve(textBlob)
      })
    ]);
    button.textContent = `✓ Đã copy ${imageBlobs.length} ảnh kèm dấu`;
  }catch(err){
    button.textContent = 'Copy thất bại';
    console.error('Copy all lightbox images:', err);
  }finally{
    button.disabled = false;
    setTimeout(() => {
      if(button.isConnected) button.textContent = '📋 Copy ảnh';
    }, 1800);
  }
}

function blobToDataUrl(blob){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Không tạo được dữ liệu ảnh'));
    reader.readAsDataURL(blob);
  });
}
function closeLightbox(){
  document.getElementById('lightbox').classList.remove('show', 'customer-check-lightbox', 'product-detail-lightbox');
  document.getElementById('lightboxContextMenu')?.classList.remove('show');
  lightboxPhotos = [];
  lightboxIndex  = 0;
  lightboxContext = null;
}

function openCustomerCheckLightbox(url){
  const record = ensureCustomerCheckRecord();
  window._customerCheckViewerPhotos = record.slots
    .slice()
    .sort((a, b) => Number(a.hours) - Number(b.hours))
    .flatMap(slot => slot.images.map(image => image.url));
  openLightbox(url, 'customer-check');
}

// Swipe gesture trên lightbox
(function(){
  let touchStartX = 0, touchStartY = 0, touching = false;
  const lb = document.getElementById('lightbox');
  if(!lb) return;
  lb.addEventListener('touchstart', (e) => {
    if(e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touching = true;
  }, { passive:true });
  lb.addEventListener('touchend', (e) => {
    if(!touching) return;
    touching = false;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    // Vuốt ngang > 50px và không nghiêng dọc > 80px
    if(Math.abs(dx) < 50 || Math.abs(dy) > 80) return;
    if(dx < 0) lightboxNext();   // vuốt sang trái → ảnh kế
    else       lightboxPrev();   // vuốt sang phải → ảnh trước
  }, { passive:true });
})();

// ==================== CAMERA + STAMP ====================
let cameraTargetId = null, cameraTargetSlot = null, cameraTargetType = 'burn', cameraTargetOrigin = null, lastCapturedPhotoBlob = null;

function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function stampInfoOnCanvas(ctx, w, h, row = currentModalRow){
  const r = row;
  if(!r) return;

  const poName = (posCache.find(p => p.PO_Id === r.PO_Id) || {}).PO_Name || r.po_number || r.PO_Name || r.PO_Id || '—';
  const size = (r.Diameter != null || r.Height != null)
    ? `${r.Diameter ?? '?'} × ${r.Height ?? '?'} mm`
    : null;
  const weight = (r.Weight != null && r.Weight !== '') ? `${r.Weight} g` : null;
  const colorWick = [r.Color, r.Wick].filter(Boolean).join(' · ') || null;

  const title = String(r.Product_Code ?? r.product_code ?? '—');
  const items = [
    ['PO',     String(poName)],
    ['COLOR',  colorWick],
    ['SIZE',   size],
    ['WEIGHT', weight]
  ].filter(([_, v]) => v);

  if(!items.length && !title) return;

  // ---- Font ----
  const FONT      = "'Inter','Segoe UI',Arial,sans-serif";
  const FONT_CJK  = "'Inter','Microsoft YaHei','PingFang SC','Noto Sans CJK SC','Segoe UI',Arial,sans-serif";
  const pickFont  = (txt) => /[\u4e00-\u9fff]/.test(txt) ? FONT_CJK : FONT;

  // ---- Kích thước ----
  const fontSize    = Math.max(16, Math.round(w * 0.020));
  const titleSize   = Math.round(fontSize * 1.45);
  const labelSize   = Math.round(fontSize * 0.72);
  const valueSize   = Math.round(fontSize * 0.98);
  const rowH        = Math.round(fontSize * 1.55);
  const gapAfterTitle = Math.round(fontSize * 0.75);
  const padX        = Math.round(fontSize * 1.0);
  const padY        = Math.round(fontSize * 0.85);
  const accentW     = Math.max(4, Math.round(fontSize * 0.24));
  const colLabelW   = Math.round(fontSize * 3.6);   // cột label cố định
  const radius      = 14;

  // ---- Đo chiều rộng ----
  ctx.font = `700 ${titleSize}px ${FONT}`;
  let maxWidth = ctx.measureText(title).width;

  items.forEach(([label, value]) => {
    ctx.font = `700 ${labelSize}px ${FONT}`;
    // label không cần đo vì có colLabelW cố định, chỉ cần value
    ctx.font = `600 ${valueSize}px ${pickFont(value)}`;
    const vw = ctx.measureText(value).width;
    maxWidth = Math.max(maxWidth, colLabelW + vw + Math.round(fontSize * 0.8));
  });

  const boxW = maxWidth + padX * 2 + accentW;
  const boxH = padY * 2 + titleSize + gapAfterTitle + items.length * rowH;

  const margin = Math.round(fontSize * 1.0);
  const boxX = margin;
  const boxY = h - boxH - margin;

 ctx.save();
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'top';

  // ---- Shadow mềm ----
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = Math.round(fontSize * 1.0);
  ctx.shadowOffsetY = Math.round(fontSize * 0.3);

  // ---- Nền tối bo góc ----
  roundRect(ctx, boxX, boxY, boxW, boxH, radius);
  ctx.fillStyle = 'rgba(20,24,30,0.82)';
  ctx.fill();

  // Reset shadow
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // ---- Viền sáng mảnh ----
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1;
  roundRect(ctx, boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1, radius);
  ctx.stroke();

  // ---- Accent bar gradient bên trái ----
  ctx.save();
  roundRect(ctx, boxX, boxY, boxW, boxH, radius);
  ctx.clip();
  const grad = ctx.createLinearGradient(boxX, boxY, boxX, boxY + boxH);
  grad.addColorStop(0,   '#F0A66A');
  grad.addColorStop(0.5, '#E89B68');
  grad.addColorStop(1,   '#C56A2E');
  ctx.fillStyle = grad;
  ctx.fillRect(boxX, boxY, accentW, boxH);
  ctx.restore();

  // ---- Vị trí bắt đầu text ----
  const textX = boxX + accentW + padX;
  let cursorY = boxY + padY;

  // ============ TITLE căn trái ============
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${titleSize}px ${pickFont(title)}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(title, textX, cursorY + Math.round(fontSize * 0.05));
  cursorY += titleSize + gapAfterTitle;

  // ---- Divider gradient copper → transparent ----
  const divGrad = ctx.createLinearGradient(textX, cursorY, textX + (boxW - padX * 2 - accentW), cursorY);
  divGrad.addColorStop(0,    'rgba(232,155,104,0.7)');
  divGrad.addColorStop(0.55, 'rgba(232,155,104,0.2)');
  divGrad.addColorStop(1,    'rgba(232,155,104,0)');
  ctx.fillStyle = divGrad;
  ctx.fillRect(textX, cursorY, boxW - padX * 2 - accentW, 1);
  cursorY += Math.round(fontSize * 0.55);

  // ============ CÁC DÒNG DỮ LIỆU ============
  items.forEach(([label, value]) => {
    const rowCenterY = cursorY + rowH / 2;

    // Label xám nhạt — căn trái
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${labelSize}px ${FONT}`;
    ctx.fillStyle = 'rgba(232,155,104,0.85)';
    ctx.fillText(label, textX, rowCenterY);

    // Value trắng — căn trái, sau cột label
    ctx.font = `600 ${valueSize}px ${pickFont(value)}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(value, textX + colLabelW, rowCenterY);

    cursorY += rowH;
  });

  ctx.restore();
}
let cameraStream = null, cameraRequestToken = 0;
let cameraPhysicalLandscape = null, cameraOrientationListener = false;

function shouldUseNativeCamera(){
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

async function openCamera(id, slot, type='burn', origin=null){
  const requestToken = ++cameraRequestToken;
  stopCameraStream();
  cameraTargetId = id; cameraTargetSlot = slot; cameraTargetType = type; cameraTargetOrigin = origin; lastCapturedPhotoBlob = null;
  document.getElementById('cameraOverlay').classList.add('show');
  document.getElementById('cameraSlotLabel').textContent = `Đang mở camera ${slot}…`;
  document.getElementById('cameraError').style.display = 'none';
  document.getElementById('capturePreviewImg').style.display = 'none';
  document.getElementById('liveCamera').style.display = 'none';
  document.getElementById('cameraLoading').style.display = 'block';
  const captureButton = document.getElementById('capturePhotoBtn');
  captureButton.disabled = true; captureButton.style.display = 'inline-flex';
  captureButton.textContent = 'Đang mở camera…';
  document.getElementById('deviceCameraBtn').style.display = 'none';
  if(shouldUseNativeCamera()){
    captureButton.style.display = 'none';
    document.getElementById('cameraSlotLabel').textContent = `Mở camera điện thoại · ${slot}`;
    openDeviceCamera();
    return;
  }
  try{
    if(!navigator.mediaDevices?.getUserMedia) throw new Error('Trình duyệt cần HTTPS hoặc localhost để mở camera trực tiếp.');
    await enableCameraOrientationSensor();
    const stream = await navigator.mediaDevices.getUserMedia({ audio:false, video:{ facingMode:{ ideal:'environment' }, aspectRatio:{ ideal:4/3 } } });
    if(requestToken !== cameraRequestToken){ stream.getTracks().forEach(track => track.stop()); return; }
    cameraStream = stream;
    const video = document.getElementById('liveCamera');
    video.srcObject = stream;
    video.onloadedmetadata = updateCameraOrientation;
    await video.play();
    if(requestToken !== cameraRequestToken) return;
    updateCameraOrientation();
    video.style.display = 'block';
    document.getElementById('cameraLoading').style.display = 'none';
    document.getElementById('cameraSlotLabel').textContent = `Camera đang mở · ${slot}`;
    captureButton.disabled = false; captureButton.textContent = `Chụp & lưu ${slot}`;
  }catch(err){
    if(requestToken !== cameraRequestToken) return;
    stopCameraStream();
    showCameraError('Không mở được camera trực tiếp: ' + err.message);
    document.getElementById('deviceCameraBtn').style.display = 'inline-flex';
    captureButton.style.display = 'none';
  }
}

function stopCameraStream(){
  if(cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = null;
  if(cameraOrientationListener) window.removeEventListener('deviceorientation', handleCameraDeviceOrientation);
  cameraOrientationListener = false;
  cameraPhysicalLandscape = null;
  const video = document.getElementById('liveCamera');
  if(video){ video.srcObject = null; video.style.transform = ''; }
}

async function enableCameraOrientationSensor(){
  const OrientationEvent = window.DeviceOrientationEvent;
  if(!OrientationEvent) return;
  if(typeof OrientationEvent.requestPermission === 'function'){
    try{
      if(await OrientationEvent.requestPermission() !== 'granted') return;
    }catch(_err){ return; }
  }
  window.addEventListener('deviceorientation', handleCameraDeviceOrientation);
  cameraOrientationListener = true;
}

function handleCameraDeviceOrientation(event){
  if(event.beta == null || event.gamma == null) return;
  const beta = Math.abs(event.beta), gamma = Math.abs(event.gamma);
  if(Math.max(beta, gamma) < 20){ cameraPhysicalLandscape = null; return; }
  if(Math.abs(beta - gamma) < 15) return;
  cameraPhysicalLandscape = gamma > beta;
  updateCameraOrientation();
}

function isCameraLandscape(){
  if(cameraPhysicalLandscape !== null) return cameraPhysicalLandscape;
  if(window.matchMedia) return window.matchMedia('(orientation: landscape)').matches;
  const orientationType = screen.orientation?.type;
  if(orientationType) return orientationType.startsWith('landscape');
  const viewport = document.getElementById('cameraViewport');
  return viewport.clientWidth > viewport.clientHeight;
}

function getCameraRotation(video){
  if(!video?.videoWidth || !video?.videoHeight) return 0;
  const sourceIsLandscape = video.videoWidth > video.videoHeight;
  const phoneIsLandscape = isCameraLandscape();
  if(sourceIsLandscape === phoneIsLandscape) return 0;
  const angle = Number(screen.orientation?.angle ?? window.orientation ?? 0);
  return angle === 180 || angle === 270 ? -90 : 90;
}

function updateCameraOrientation(){
  const video = document.getElementById('liveCamera');
  const viewport = document.getElementById('cameraViewport');
  if(!cameraStream || !video?.videoWidth || !viewport?.clientWidth || !viewport?.clientHeight) return;
  const rotation = getCameraRotation(video);
  const rotated = rotation !== 0;
  const phoneIsLandscape = isCameraLandscape();
  const aspectWidth = phoneIsLandscape ? 4 : 3;
  const aspectHeight = phoneIsLandscape ? 3 : 4;
  const frameWidth = Math.min(viewport.clientWidth, viewport.clientHeight * aspectWidth / aspectHeight);
  const frameHeight = frameWidth * aspectHeight / aspectWidth;
  video.style.width = `${rotated ? frameHeight : frameWidth}px`;
  video.style.height = `${rotated ? frameWidth : frameHeight}px`;
  video.style.maxWidth = 'none';
  video.style.maxHeight = 'none';
  video.style.objectFit = 'cover';
  video.style.transform = rotated ? `rotate(${rotation}deg)` : '';
}

function getCameraCaptureGeometry(video){
  const rotation = getCameraRotation(video);
  const rotated = rotation !== 0;
  const phoneIsLandscape = isCameraLandscape();
  const aspectWidth = phoneIsLandscape ? 4 : 3;
  const aspectHeight = phoneIsLandscape ? 3 : 4;
  const sourceWidth = rotated ? video.videoHeight : video.videoWidth;
  const sourceHeight = rotated ? video.videoWidth : video.videoHeight;
  let cropWidth = sourceWidth, cropHeight = sourceHeight;
  if(sourceWidth / sourceHeight > aspectWidth / aspectHeight) cropWidth = sourceHeight * aspectWidth / aspectHeight;
  else cropHeight = sourceWidth * aspectHeight / aspectWidth;
  const cropX = (sourceWidth - cropWidth) / 2;
  const cropY = (sourceHeight - cropHeight) / 2;
  return {
    rotation,
    outputWidth: Math.round(cropWidth),
    outputHeight: Math.round(cropHeight),
    sourceX: rotated ? cropY : cropX,
    sourceY: rotated ? video.videoHeight - cropX - cropWidth : cropY,
    sourceCropWidth: rotated ? cropHeight : cropWidth,
    sourceCropHeight: rotated ? cropWidth : cropHeight
  };
}

function openDeviceCamera(){
  if(cameraTargetSlot) document.getElementById('cameraSlotLabel').textContent = `Chụp ảnh ${cameraTargetSlot} bằng camera điện thoại`;
  const input = document.getElementById('cameraFileInput');
  input.value = ''; input.click();
}

document.getElementById('deviceCameraBtn').addEventListener('click', openDeviceCamera);
document.getElementById('cameraFileInput').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if(file) await processCapturedPhoto(file);
  else closeCamera();
  e.target.value = '';
});
document.getElementById('cameraFileInput').addEventListener('cancel', closeCamera);

function getImageCaptureGeometry(img){
  const sourceWidth = img.naturalWidth, sourceHeight = img.naturalHeight;
  const landscape = sourceWidth >= sourceHeight;
  const aspectWidth = landscape ? 4 : 3;
  const aspectHeight = landscape ? 3 : 4;
  let cropWidth = sourceWidth, cropHeight = sourceHeight;
  if(sourceWidth / sourceHeight > aspectWidth / aspectHeight) cropWidth = sourceHeight * aspectWidth / aspectHeight;
  else cropHeight = sourceWidth * aspectHeight / aspectWidth;
  return {
    x:(sourceWidth - cropWidth) / 2,
    y:(sourceHeight - cropHeight) / 2,
    width:cropWidth,
    height:cropHeight
  };
}

async function processCapturedPhoto(file){
  document.getElementById('cameraSlotLabel').textContent = `Đang xử lý ${cameraTargetSlot}…`;
  document.getElementById('cameraLoading').style.display = 'block';
  document.getElementById('cameraError').style.display = 'none';
  document.getElementById('capturePreviewImg').style.display = 'none';
  try{
    const img = await loadImageFromFile(file);
    const canvas = document.getElementById('captureCanvas');
    const geometry = getImageCaptureGeometry(img);
    canvas.width = Math.round(geometry.width); canvas.height = Math.round(geometry.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, geometry.x, geometry.y, geometry.width, geometry.height, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if(!blob){ showCameraError('Không tạo được ảnh. Vui lòng chụp lại.'); return; }
      lastCapturedPhotoBlob = blob; showCapturePreview(canvas); saveCapturedPhoto();
    }, 'image/jpeg', 0.92);
  }catch(err){ showCameraError('Không đọc được ảnh: ' + err.message); }
}

function captureLivePhoto(){
  const video = document.getElementById('liveCamera');
  if(!cameraStream || !video.videoWidth || lastCapturedPhotoBlob) return;
  const button = document.getElementById('capturePhotoBtn');
  button.disabled = true;
  document.getElementById('cameraSlotLabel').textContent = `Đang xử lý ${cameraTargetSlot}…`;
  const canvas = document.getElementById('captureCanvas');
  const geometry = getCameraCaptureGeometry(video);
  canvas.width = geometry.outputWidth;
  canvas.height = geometry.outputHeight;
  const ctx = canvas.getContext('2d');
  if(geometry.rotation){
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(geometry.rotation * Math.PI / 180);
    ctx.drawImage(video, geometry.sourceX, geometry.sourceY, geometry.sourceCropWidth, geometry.sourceCropHeight, -canvas.height / 2, -canvas.width / 2, canvas.height, canvas.width);
  }else{
    ctx.drawImage(video, geometry.sourceX, geometry.sourceY, geometry.sourceCropWidth, geometry.sourceCropHeight, 0, 0, canvas.width, canvas.height);
  }
  canvas.toBlob((blob) => {
    if(!blob){
      button.disabled = false;
      document.getElementById('cameraSlotLabel').textContent = 'Không tạo được ảnh, vui lòng thử lại';
      return;
    }
    lastCapturedPhotoBlob = blob; saveCapturedPhoto();
  }, 'image/jpeg', 0.92);
}
window.addEventListener('resize', updateCameraOrientation);
window.addEventListener('orientationchange', updateCameraOrientation);
screen.orientation?.addEventListener?.('change', updateCameraOrientation);
const cameraOrientationQuery = window.matchMedia?.('(orientation: landscape)');
if(cameraOrientationQuery?.addEventListener) cameraOrientationQuery.addEventListener('change', updateCameraOrientation);
else cameraOrientationQuery?.addListener?.(updateCameraOrientation);

async function saveCapturedPhoto(){
  if(!lastCapturedPhotoBlob || !cameraTargetId || !cameraTargetSlot) return;
  const id = cameraTargetId, slot = cameraTargetSlot;
  const button = document.getElementById('capturePhotoBtn');
  button.disabled = true;
  document.getElementById('deviceCameraBtn').disabled = true;
  document.getElementById('cameraSlotLabel').textContent = `Đang lưu ảnh ${slot}…`;
  const file = new File([lastCapturedPhotoBlob], `test-${Date.now()}.jpg`, { type:'image/jpeg' });
  let saved = false;
  if(cameraTargetType === 'sample'){
    try{
      const result = await uploadSamplePhotoFile(id, file, Number(slot), cameraTargetOrigin);
      if(cameraTargetOrigin === 'viewer' && samplePhotoViewerId === id) renderSamplePhotoViewer(result);
      saved = !!result;
    }catch(err){ alert('✕ ' + err.message); }
  }else if(cameraTargetType === 'customer-check'){
    try{
      saved = await uploadCustomerCheckPhoto(id, slot, file);
    }catch(err){ alert('✕ ' + err.message); }
  }else{
    saved = await uploadImageToSlot(id, slot, file, null, cameraTargetOrigin !== 'photo-capture');
  }
  if(cameraTargetId !== id || cameraTargetSlot !== slot) return;
  if(saved && cameraTargetType === 'burn' && cameraTargetOrigin === 'photo-capture'){
    try{ await loadPhotoCaptureTests(id); }
    catch(err){ alert(`Ảnh đã lưu nhưng không tải lại được danh sách: ${err.message}`); }
  }
  document.getElementById('deviceCameraBtn').disabled = false;
  if(saved){
    lastCapturedPhotoBlob = null;
    if(cameraTargetType === 'sample'){
      cameraTargetSlot = getNextSamplePhotoSlot(id, cameraTargetOrigin);
    }else if(cameraTargetType === 'customer-check'){
      cameraTargetSlot = getNextCustomerCheckCaptureSlot();
    }else if(cameraTargetOrigin === 'photo-capture'){
      const selectedCaptureRow = photoCaptureRows.find(row => Number(row.Id || row.id) === Number(id));
      const [nextSlot] = selectedCaptureRow ? getAvailablePhotoCaptureSlots(selectedCaptureRow, 1) : [];
      cameraTargetSlot = nextSlot ? `PIC_${nextSlot}` : null;
    }else{
      cameraTargetSlot = getNextPhotoSlot(currentModalRow);
    }
    if(cameraTargetType === 'customer-check' && cameraTargetSlot){
      const currentSlot = ensureCustomerCheckRecord().slots.find(item => Number(item.id) === Number(slot));
      const nextSlot = ensureCustomerCheckRecord().slots.find(item => Number(item.id) === Number(cameraTargetSlot));
      const nextLabel = Number(cameraTargetSlot) === Number(slot)
        ? `còn ${3 - (currentSlot?.images.length || 0)} ảnh ở mốc này`
        : `tiếp theo mốc ${formatCustomerCheckHours(nextSlot?.hours ?? cameraTargetSlot)}`;
      document.getElementById('cameraSlotLabel').textContent = `Đã lưu ${slot} · ${nextLabel}`;
      if(cameraStream){
        button.textContent = `Chụp & lưu ${formatCustomerCheckHours(nextSlot?.hours ?? cameraTargetSlot)}`;
        button.disabled = false;
      }else{
        button.style.display = 'none';
        const deviceButton = document.getElementById('deviceCameraBtn');
        deviceButton.textContent = `Chụp tiếp ${formatCustomerCheckHours(nextSlot?.hours ?? cameraTargetSlot)}`;
        deviceButton.style.display = 'inline-flex';
        deviceButton.disabled = false;
      }
    } else if(cameraTargetType === 'customer-check'){
      document.getElementById('cameraSlotLabel').textContent = `Đã lưu ${slot} · đủ 3 ảnh cho mốc này`;
      button.textContent = 'Đã chụp đủ 3';
      button.disabled = true;
      if(!cameraStream){
        button.style.display = 'none';
        const deviceButton = document.getElementById('deviceCameraBtn');
        deviceButton.textContent = 'Đã chụp đủ 3';
        deviceButton.style.display = 'inline-flex';
        deviceButton.disabled = true;
      }
    } else if(cameraTargetSlot){
      document.getElementById('cameraSlotLabel').textContent = `Đã lưu ${slot} · tiếp theo ${cameraTargetSlot}`;
      if(cameraStream){
        button.textContent = `Chụp & lưu ${cameraTargetSlot}`;
        button.disabled = false;
      }else{
        button.style.display = 'none';
        const deviceButton = document.getElementById('deviceCameraBtn');
        deviceButton.textContent = `Chụp tiếp ${cameraTargetSlot}`;
        deviceButton.style.display = 'inline-flex';
        deviceButton.disabled = false;
      }
    }else{
      document.getElementById('cameraSlotLabel').textContent = `Đã lưu ${slot} · đã đạt giới hạn ảnh`;
      button.textContent = 'Đã chụp xong';
      button.disabled = true;
      if(!cameraStream){
        button.style.display = 'none';
        const deviceButton = document.getElementById('deviceCameraBtn');
        deviceButton.textContent = 'Đã chụp xong';
        deviceButton.style.display = 'inline-flex';
        deviceButton.disabled = true;
      }
    }
  }else{
    button.textContent = `Thử lưu lại ${slot}`;
    button.disabled = false;
    if(!cameraStream) button.style.display = 'inline-flex';
  }
}
function loadImageFromFile(file){
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('File ảnh không hợp lệ')); };
    img.src = url;
  });
}
function showCapturePreview(canvas){ const p = document.getElementById('capturePreviewImg'); p.src = canvas.toDataURL('image/jpeg', 0.92); document.getElementById('cameraLoading').style.display = 'none'; p.style.display = 'block'; }
function showCameraError(message){
  document.getElementById('cameraLoading').style.display = 'none';
  const error = document.getElementById('cameraError'); error.textContent = message; error.style.display = 'block';
}
function closeCamera(){
  cameraRequestToken++;
  stopCameraStream();
  document.getElementById('cameraOverlay').classList.remove('show');
  lastCapturedPhotoBlob = null; cameraTargetId = null; cameraTargetSlot = null; cameraTargetType = 'burn'; cameraTargetOrigin = null;
  document.getElementById('cameraLoading').style.display = 'none';
  document.getElementById('cameraError').style.display = 'none';
  document.getElementById('capturePreviewImg').style.display = 'none';
  document.getElementById('liveCamera').style.display = 'none';
}

const MAX_BURN_VIDEO_SECONDS = 30;
let videoRecordStream = null, videoRecordingStream = null, videoRecorder = null, videoRecordingTimer = null;
let videoFrameCanvas = null, videoFrameContext = null, videoFrameRequest = 0;
let videoRecordingStartedAt = 0, videoTargetId = null, videoTargetType = 'burn', pendingBurnVideo = null;
let pendingBurnVideoDuration = 0, pendingBurnVideoName = '', videoRecordingDiscard = false, videoUploadInProgress = false;
let videoRecordingMimeType = '';

function selectBurnTestVideoFile(){
  if(!currentModalRow) return;
  videoTargetType = 'burn';
  videoTargetId = Number(currentModalRow.Id);
  const input = document.getElementById('burnTestVideoFileInput');
  input.value = '';
  input.click();
}

async function uploadSelectedBurnTestVideo(file){
  if(!file || !videoTargetId) return;
  if(file.size > 150 * 1024 * 1024){
    alert('Video vượt quá giới hạn 150 MB.');
    return;
  }
  const acceptedTypes = ['video/mp4','video/x-m4v','video/webm','video/quicktime'];
  const acceptedExtensions = ['.mp4','.m4v','.webm','.mov'];
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if(!acceptedTypes.includes(file.type.toLowerCase()) && !acceptedExtensions.includes(extension)){
    alert('Chỉ chấp nhận video MP4, WEBM hoặc MOV.');
    return;
  }
  const metadataVideo = document.createElement('video');
  metadataVideo.preload = 'metadata';
  const objectUrl = URL.createObjectURL(file);
  try{
    const duration = await new Promise((resolve, reject) => {
      metadataVideo.onloadedmetadata = () => resolve(metadataVideo.duration);
      metadataVideo.onerror = () => reject(new Error('Không đọc được thời lượng video.'));
      metadataVideo.src = objectUrl;
    });
    if(!Number.isFinite(duration) || duration <= 0 || duration > MAX_BURN_VIDEO_SECONDS){
      alert('Video phải dài hơn 0 và không quá 30 giây.');
      return;
    }
    pendingBurnVideo = file;
    pendingBurnVideoDuration = duration;
    pendingBurnVideoName = file.name;
    const overlay = document.getElementById('videoRecorderOverlay');
    document.getElementById('videoRecorderTitle').textContent = videoTargetType === 'sample'
      ? 'Tải video test hàng mẫu'
      : 'Tải video Burn Test';
    document.getElementById('videoRecorderPreview').style.display = 'none';
    document.getElementById('videoRecorderLoading').style.display = 'none';
    document.getElementById('startVideoRecordingBtn').style.display = 'none';
    document.getElementById('stopVideoRecordingBtn').style.display = 'none';
    document.getElementById('retryVideoUploadBtn').style.display = 'none';
    document.getElementById('videoRecorderStatus').style.color = '';
    document.getElementById('videoRecorderStatus').textContent = `Đang tải ${file.name}…`;
    document.getElementById('closeVideoRecorderBtn').disabled = false;
    overlay.classList.add('show');
    uploadPendingBurnTestVideo();
  }catch(err){
    alert(err.message);
  }finally{
    URL.revokeObjectURL(objectUrl);
    metadataVideo.removeAttribute('src');
    metadataVideo.load();
  }
}

async function openBurnTestVideoRecorder(){
  if(!currentModalRow) return;
  await openVideoRecorderForTarget('burn', currentModalRow.Id);
}

async function openSampleViewerVideoRecorder(){
  if(!samplePhotoViewerId){ alert('Không xác định được hồ sơ test.'); return; }
  await openVideoRecorderForTarget('sample', samplePhotoViewerId);
}

async function openVideoRecorderForTarget(targetType, targetId){
  videoTargetType = targetType;
  videoTargetId = Number(targetId);
  document.getElementById('videoRecorderTitle').textContent = targetType === 'sample'
    ? 'Quay video test hàng mẫu'
    : 'Quay video Burn Test';
  if(shouldUseNativeCamera()){
    const input = document.getElementById('burnTestVideoCameraInput');
    input.value = '';
    input.click();
    return;
  }
  if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder){
    alert('Trình duyệt này chưa hỗ trợ quay video trực tiếp. Hãy thử Chrome/Edge mới nhất qua HTTPS.');
    return;
  }
  pendingBurnVideo = null;
  videoRecordingDiscard = false;
  const overlay = document.getElementById('videoRecorderOverlay');
  const preview = document.getElementById('videoRecorderPreview');
  preview.style.display = '';
  const loading = document.getElementById('videoRecorderLoading');
  const status = document.getElementById('videoRecorderStatus');
  status.style.color = '';
  document.getElementById('startVideoRecordingBtn').disabled = true;
  document.getElementById('startVideoRecordingBtn').style.display = 'inline-flex';
  document.getElementById('stopVideoRecordingBtn').style.display = 'none';
  document.getElementById('retryVideoUploadBtn').style.display = 'none';
  document.getElementById('closeVideoRecorderBtn').disabled = false;
  loading.style.display = 'block';
  status.textContent = 'Đang mở camera…';
  overlay.classList.add('show');
  try{
    await enableCameraOrientationSensor();
    videoRecordStream = await navigator.mediaDevices.getUserMedia({
      audio:true,
      video:{
        facingMode:{ ideal:'environment' },
        width:{ ideal:1280 },
        height:{ ideal:960 },
        aspectRatio:{ ideal:4/3 }
      }
    });
    if(!overlay.classList.contains('show')){
      videoRecordStream.getTracks().forEach(track => track.stop());
      videoRecordStream = null;
      return;
    }
    preview.srcObject = videoRecordStream;
    await preview.play();
    initializeLandscapeBurnVideoCanvas();
    preview.style.display = 'none';
    videoFrameCanvas.style.display = 'block';
    drawLandscapeBurnVideoFrame();
    loading.style.display = 'none';
    status.textContent = 'Xoay ngang điện thoại · video sẽ lưu ngang 4:3 · tối đa 30 giây';
    document.getElementById('startVideoRecordingBtn').disabled = false;
  }catch(err){
    stopBurnVideoStreams();
    preview.srcObject = null;
    loading.style.display = 'none';
    status.textContent = 'Không mở được camera/micro: ' + err.message;
    status.style.color = '#ffb3a8';
  }
}

function drawLandscapeBurnVideoFrame(){
  if(!videoFrameCanvas || !videoFrameContext) return;
  const video = document.getElementById('videoRecorderPreview');
  if(video?.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth && video.videoHeight){
    const rotated = video.videoHeight > video.videoWidth;
    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    const orientedWidth = rotated ? sourceHeight : sourceWidth;
    const orientedHeight = rotated ? sourceWidth : sourceHeight;
    const scale = Math.max(videoFrameCanvas.width / orientedWidth, videoFrameCanvas.height / orientedHeight);
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    const context = videoFrameContext;
    context.fillStyle = '#000';
    context.fillRect(0, 0, videoFrameCanvas.width, videoFrameCanvas.height);
    context.save();
    context.translate(videoFrameCanvas.width / 2, videoFrameCanvas.height / 2);
    if(rotated) context.rotate(Math.PI / 2);
    context.drawImage(video, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    context.restore();
  }
  videoFrameRequest = requestAnimationFrame(drawLandscapeBurnVideoFrame);
}

function initializeLandscapeBurnVideoCanvas(){
  videoFrameCanvas = document.getElementById('videoRecorderLandscapePreview');
  videoFrameCanvas.width = 1280;
  videoFrameCanvas.height = 960;
  videoFrameContext = videoFrameCanvas.getContext('2d');
  if(!videoFrameContext) throw new Error('Không khởi tạo được khung hình video.');
}

function createLandscapeBurnVideoStream(){
  const preview = document.getElementById('videoRecorderPreview');
  if(!preview.videoWidth || !preview.videoHeight) throw new Error('Camera chưa sẵn sàng để quay video.');
  if(typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
    throw new Error('Trình duyệt không hỗ trợ lưu video ngang. Hãy thử Chrome hoặc Safari phiên bản mới.');
  }
  if(!videoFrameCanvas || !videoFrameContext) initializeLandscapeBurnVideoCanvas();
  const canvasStream = videoFrameCanvas.captureStream(30);
  const recordingStream = new MediaStream(canvasStream.getVideoTracks());
  videoRecordStream.getAudioTracks().forEach(track => recordingStream.addTrack(track));
  videoRecordingStream = recordingStream;
  return recordingStream;
}

function stopBurnVideoStreams(){
  if(videoFrameRequest) cancelAnimationFrame(videoFrameRequest);
  videoFrameRequest = 0;
  videoRecordingStream?.getTracks().forEach(track => track.stop());
  videoRecordingStream = null;
  if(videoFrameCanvas) videoFrameCanvas.style.display = 'none';
  videoFrameCanvas = null;
  videoFrameContext = null;
  videoRecordStream?.getTracks().forEach(track => track.stop());
  videoRecordStream = null;
  if(cameraOrientationListener) window.removeEventListener('deviceorientation', handleCameraDeviceOrientation);
  cameraOrientationListener = false;
  cameraPhysicalLandscape = null;
}

function startBurnTestVideoRecording(){
  if(!videoRecordStream || videoRecorder) return;
  try{
    const mimeTypes = ['video/mp4;codecs=h264,aac', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type));
    if(!mimeType) throw new Error('Trình duyệt không hỗ trợ định dạng MP4 hoặc WEBM để lưu video.');
    videoRecorder = new MediaRecorder(createLandscapeBurnVideoStream(), { mimeType });
    const recorder = videoRecorder;
    videoRecordingMimeType = (recorder.mimeType || mimeType).split(';', 1)[0].trim().toLowerCase();
    const chunks = [];
    recorder.ondataavailable = event => { if(event.data?.size) chunks.push(event.data); };
    recorder.onerror = event => {
      document.getElementById('videoRecorderStatus').textContent = event.error?.message || 'Lỗi khi quay video';
    };
    recorder.onstop = () => {
      clearInterval(videoRecordingTimer);
      videoRecordingTimer = null;
      const duration = Math.min(MAX_BURN_VIDEO_SECONDS, (Date.now() - videoRecordingStartedAt) / 1000);
      stopBurnVideoStreams();
      document.getElementById('videoRecorderPreview').srcObject = null;
      videoRecorder = null;
      if(videoRecordingDiscard){
        videoRecordingDiscard = false;
        document.getElementById('videoRecorderOverlay').classList.remove('show');
        return;
      }
      const recordedType = String(recorder.mimeType || videoRecordingMimeType || chunks[0]?.type || '')
        .split(';', 1)[0].trim().toLowerCase();
      if(!['video/mp4','video/webm'].includes(recordedType)){
        document.getElementById('videoRecorderStatus').textContent = 'Định dạng video quay được không hợp lệ. Hãy thử quay lại hoặc tải video MP4/WEBM.';
        videoRecordingMimeType = '';
        return;
      }
      pendingBurnVideo = new Blob(chunks, { type:recordedType });
      pendingBurnVideoDuration = duration;
      const extension = recordedType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
      const prefix = videoTargetType === 'sample' ? 'sample-test' : 'burn-test';
      pendingBurnVideoName = `${prefix}-${videoTargetId}.${extension}`;
      videoRecordingMimeType = '';
      if(!pendingBurnVideo.size){
        document.getElementById('videoRecorderStatus').textContent = 'Không thu được dữ liệu video. Hãy thử quay lại.';
        document.getElementById('startVideoRecordingBtn').style.display = 'none';
        return;
      }
      uploadPendingBurnTestVideo();
    };
    videoRecordingStartedAt = Date.now();
    recorder.start(500);
    document.getElementById('startVideoRecordingBtn').style.display = 'none';
    document.getElementById('stopVideoRecordingBtn').style.display = 'inline-flex';
    document.getElementById('videoRecorderStatus').textContent = 'Đang quay · còn 30 giây';
    videoRecordingTimer = setInterval(() => {
      const remaining = Math.max(0, MAX_BURN_VIDEO_SECONDS - (Date.now() - videoRecordingStartedAt) / 1000);
      document.getElementById('videoRecorderStatus').textContent = `Đang quay · còn ${Math.ceil(remaining)} giây`;
      if(remaining <= 0) stopBurnTestVideoRecording();
    }, 200);
  }catch(err){
    stopBurnVideoStreams();
    videoRecorder = null;
    videoRecordingMimeType = '';
    document.getElementById('videoRecorderStatus').textContent = 'Không bắt đầu được quay video: ' + err.message;
  }
}

function stopBurnTestVideoRecording(){
  if(videoRecorder && videoRecorder.state !== 'inactive'){
    document.getElementById('stopVideoRecordingBtn').disabled = true;
    document.getElementById('videoRecorderStatus').textContent = 'Đang hoàn tất video…';
    videoRecorder.stop();
  }
}

async function uploadPendingBurnTestVideo(){
  if(!pendingBurnVideo || !videoTargetId || videoUploadInProgress) return;
  if(pendingBurnVideoDuration <= 0 || pendingBurnVideoDuration > MAX_BURN_VIDEO_SECONDS){
    document.getElementById('videoRecorderStatus').textContent = 'Video phải dài hơn 0 và không quá 30 giây.';
    document.getElementById('retryVideoUploadBtn').style.display = 'inline-flex';
    return;
  }
  videoUploadInProgress = true;
  document.getElementById('closeVideoRecorderBtn').disabled = true;
  document.getElementById('retryVideoUploadBtn').style.display = 'none';
  document.getElementById('videoRecorderStatus').textContent = 'Đang lưu video…';
  try{
    const form = new FormData();
    form.append('duration_seconds', String(pendingBurnVideoDuration));
    form.append('file', pendingBurnVideo, pendingBurnVideoName || `burn-test-${videoTargetId}.webm`);
    const endpoint = videoTargetType === 'sample'
      ? `${API}/sample-tests/${videoTargetId}/videos`
      : `${API}/burn-tests/${videoTargetId}/videos`;
    const res = await fetch(endpoint, { method:'POST', body:form });
    const result = await res.json().catch(() => ({}));
    if(!res.ok) throw new Error(result.error || 'Lưu video thất bại');
    if(videoTargetType === 'sample'){
      if(samplePhotoViewerId && Number(samplePhotoViewerId) === Number(videoTargetId)) renderSamplePhotoViewer(result);
    }else if(currentModalRow && Number(currentModalRow.Id) === Number(videoTargetId)){
      currentModalRow.videos = result;
      renderBurnTestVideos(result);
    }
    pendingBurnVideo = null;
    pendingBurnVideoName = '';
    document.getElementById('videoRecorderOverlay').classList.remove('show');
    videoTargetId = null;
    videoTargetType = 'burn';
  }catch(err){
    document.getElementById('videoRecorderStatus').textContent = 'Lưu video thất bại: ' + err.message;
    document.getElementById('retryVideoUploadBtn').style.display = 'inline-flex';
  }finally{
    videoUploadInProgress = false;
    document.getElementById('closeVideoRecorderBtn').disabled = false;
    document.getElementById('stopVideoRecordingBtn').disabled = false;
  }
}

function closeVideoRecorder(){
  if(videoUploadInProgress) return;
  if(videoRecorder && videoRecorder.state !== 'inactive'){
    if(!confirm('Dừng và bỏ video đang quay?')) return;
    videoRecordingDiscard = true;
    clearInterval(videoRecordingTimer);
    videoRecordingTimer = null;
    videoRecorder.stop();
  }else{
    stopBurnVideoStreams();
    videoRecorder = null;
    document.getElementById('videoRecorderPreview').srcObject = null;
  }
  document.getElementById('videoRecorderOverlay').classList.remove('show');
  pendingBurnVideo = null;
  pendingBurnVideoName = '';
  videoTargetId = null;
  videoTargetType = 'burn';
  document.getElementById('videoRecorderPreview').style.display = '';
  document.getElementById('videoRecorderLandscapePreview').style.display = 'none';
}

document.getElementById('burnTestVideoFileInput').addEventListener('change', event => {
  const file = event.target.files?.[0];
  if(file) uploadSelectedBurnTestVideo(file);
});
document.getElementById('burnTestVideoCameraInput').addEventListener('change', event => {
  const file = event.target.files?.[0];
  if(file) uploadSelectedBurnTestVideo(file);
});
const burnTestVideoDropzone = document.getElementById('burnTestVideoDropzone');
['dragenter','dragover'].forEach(eventName => burnTestVideoDropzone.addEventListener(eventName, event => {
  event.preventDefault();
  event.stopPropagation();
  burnTestVideoDropzone.classList.add('is-over');
}));
['dragleave','dragend'].forEach(eventName => burnTestVideoDropzone.addEventListener(eventName, event => {
  event.preventDefault();
  burnTestVideoDropzone.classList.remove('is-over');
}));
burnTestVideoDropzone.addEventListener('drop', event => {
  event.preventDefault();
  event.stopPropagation();
  burnTestVideoDropzone.classList.remove('is-over');
  const files = event.dataTransfer?.files;
  if(!files?.length) return;
  if(files.length > 1){
    alert('Vui lòng kéo thả từng video một.');
    return;
  }
  uploadSelectedBurnTestVideo(files[0]);
});

document.getElementById('capturePhotoBtn').addEventListener('click', () => {
  if(lastCapturedPhotoBlob) saveCapturedPhoto();
  else captureLivePhoto();
});
document.getElementById('imageModal').addEventListener('click', (e) => { if(e.target.id === 'imageModal') closeImageModal(); });
document.getElementById('burnTestGuideModal').addEventListener('click', e => {
  if(e.target.id === 'burnTestGuideModal') closeBurnTestGuide();
});
document.addEventListener('fullscreenchange', () => {
  document.querySelectorAll('.burn-video-frame').forEach(syncBurnVideoFullscreenButton);
});
document.addEventListener('keydown', (e) => {
  // Điều hướng ảnh khi lightbox đang mở
  const lb = document.getElementById('lightbox');
  if(lb && lb.classList.contains('show')){
    if(e.key === 'ArrowLeft'  || e.key === 'a' || e.key === 'A'){ e.preventDefault(); lightboxPrev(); return; }
    if(e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D'){ e.preventDefault(); lightboxNext(); return; }
  }
  if(e.key === 'Escape'){
    const fallbackVideoFullscreen = document.querySelector('.burn-video-frame.is-fullscreen');
    if(fallbackVideoFullscreen){
      fallbackVideoFullscreen.classList.remove('is-fullscreen');
      syncBurnVideoFullscreenButton(fallbackVideoFullscreen);
      return;
    }
    const burnGuide = document.getElementById('burnTestGuideModal');
    if(burnGuide?.classList.contains('show')){
      closeBurnTestGuide();
      return;
    }
    const videoOverlay = document.getElementById('videoRecorderOverlay');
    if(videoOverlay?.classList.contains('show')){
      closeVideoRecorder();
      if(videoOverlay.classList.contains('show')) return;
    }
    const dailyLogModal = document.getElementById('dailyBurnLogModal');
    if(dailyLogModal?.classList.contains('show')){
      closeDailyBurnLogModal();
      return;
    }
    closeCamera(); closeLightbox(); closeImageModal();
    if(typeof closeSamplePhotoViewer === 'function') closeSamplePhotoViewer();
    if(typeof closeSampleModal === 'function') closeSampleModal();
    const tm = document.getElementById('testEntryModal');
    if(tm && tm.classList.contains('show')){ if(currentEditId) exitEditMode(); else closeTestEntryModal(); }
  }
});
['dragover','drop'].forEach(evt => {
  document.addEventListener(evt, (e) => { if(e.target.closest && e.target.closest('.pic-frame, .extra-photo-dropzone')) return; e.preventDefault(); });
});

// ==================== EDIT / DELETE ROW ====================
let dailyBurnLogs = [];
let dailyBurnLogQuickEditId = null;
let dailyBurnLogQuickEditDirty = false;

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

// ==================== WEEKLY REPORT ====================
let weeklyReportCache = null;
function getWeekRangeDefault(){
  const end = new Date(); const start = new Date(end); start.setDate(end.getDate() - 6);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  return { from:iso(start), to:iso(end) };
}

async function loadWeeklyReport(){
  const from = document.getElementById('weeklyFrom');
  const to = document.getElementById('weeklyTo');
  if(!from.value || !to.value){ const r = getWeekRangeDefault(); from.value = r.from; to.value = r.to; }

  const cusId = document.getElementById('weeklyFilterCustomer')?.value || '';
  const resFlt = document.getElementById('weeklyFilterResult')?.value || '';
  const poId = document.getElementById('weeklyFilterPo')?.value || '';
  const productCode = (document.getElementById('weeklyFilterProduct')?.value || '').trim().toLowerCase();
  const tester = (document.getElementById('weeklyFilterTester')?.value || '').trim().toLowerCase();

  try{
    if(!posCache || !posCache.length){ await loadClientsAndPos(); }

    const allTests = await fetchAllTestsNormalized();

    // Lọc theo ngày
    let filtered = allTests.filter(t => {
      const d = t.test_date;
      return d >= from.value && d <= to.value;
    });

    // Lọc theo khách hàng
    if(cusId){
      const poCustMap = {};
      posCache.forEach(p => { poCustMap[String(p.PO_Id)] = String(p.Cus_id); });
      filtered = filtered.filter(t => {
        // Ưu tiên customer_id có sẵn, fallback tra qua PO
        if(t.customer_id) return String(t.customer_id) === String(cusId);
        return poCustMap[String(t.po_id)] === String(cusId);
      });
    }

    if(poId) filtered = filtered.filter(t => String(t.po_id) === String(poId));
    if(productCode) filtered = filtered.filter(t => String(t.product_code || '').toLowerCase().includes(productCode));
    if(tester) filtered = filtered.filter(t => String(t.tester || '').toLowerCase().includes(tester));

    // Lọc theo kết quả
    if(resFlt){
      filtered = filtered.filter(t => t.test_result === resFlt);
    }

    // Summary
    const total = filtered.length;
    const pass_count = filtered.filter(t => t.test_result === 'PASS').length;
    const fail_count = filtered.filter(t => t.test_result === 'FAIL').length;
    const pending_count = filtered.filter(t => t.test_result === 'PENDING').length;
    const burning_count = filtered.filter(t => t.test_result === 'BURNING').length;
    const pass_rate = total > 0 ? (pass_count / total) * 100 : 0;

    // Daily
    const dayMap = {};
    const dFrom = new Date(`${from.value}T00:00:00`);
    const dTo = new Date(`${to.value}T00:00:00`);
    for(let d = new Date(dFrom); d <= dTo; d.setDate(d.getDate() + 1)){
      const isoD = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      dayMap[isoD] = { date: isoD, total: 0, pass: 0, fail: 0, pending: 0, burning: 0 };
    }
    filtered.forEach(t => {
      const date = t.test_date;
      if(!date) return;
      if(!dayMap[date]) dayMap[date] = { date, total: 0, pass: 0, fail: 0, pending: 0, burning: 0 };
      const x = dayMap[date]; x.total++;
      if(t.test_result === 'PASS') x.pass++;
      else if(t.test_result === 'FAIL') x.fail++;
      else if(t.test_result === 'BURNING') x.burning++;
      else x.pending++;
    });
    const daily = Object.values(dayMap).sort((a,b) => a.date.localeCompare(b.date));

    const data = {
      from_date: from.value, to_date: to.value, total, pass_count, fail_count, pending_count, burning_count, pass_rate, daily,
      filters: { customer_id: cusId, po_id: poId, product_code: productCode, tester, result: resFlt }
    };
    weeklyReportCache = data;

    // Render KPI — không hiển thị "0" khi toàn bộ kỳ không có dữ liệu.
    const hasWeeklyData = data.total > 0;
    document.getElementById('weeklyTotal').textContent = hasWeeklyData ? data.total : '—';
    document.getElementById('weeklyPass').textContent = hasWeeklyData ? data.pass_count : '—';
    document.getElementById('weeklyFail').textContent = hasWeeklyData ? data.fail_count : '—';
    document.getElementById('weeklyPending').textContent = hasWeeklyData ? data.pending_count : '—';
    document.getElementById('weeklyBurning').textContent = hasWeeklyData ? data.burning_count : '—';
    document.querySelectorAll('.weekly-metric').forEach(card => {
      card.classList.toggle('is-empty', !hasWeeklyData);
      const sub = card.querySelector('.metric-sub');
      if(!sub) return;
      if(!hasWeeklyData) sub.textContent = 'Chưa có dữ liệu trong kỳ';
      else if(card.classList.contains('pass')) sub.innerHTML = `Tỷ lệ: <span id="weeklyPassRate">${Number(data.pass_rate).toFixed(1)}%</span>`;
      else if(card.classList.contains('fail')) sub.textContent = 'Cần kiểm tra / xử lý';
      else if(card.classList.contains('pending')) sub.textContent = 'Đang chờ kết quả';
      else if(card.classList.contains('burning')) sub.textContent = 'Đang thực hiện Burn Test';
      else sub.textContent = '100% dữ liệu trong kỳ';
    });
    document.getElementById('weeklyRangeLabel').textContent = `${formatVNDate(data.from_date)} — ${formatVNDate(data.to_date)}`;

    const setBar = (sel, val, total) => {
      const card = document.querySelector(sel); if(!card) return;
      card.querySelector('.metric-progress')?.remove();
      const pct = total > 0 ? Math.min(100, (val / total) * 100) : 0;
      const bar = document.createElement('div');
      bar.className = 'metric-progress';
      bar.innerHTML = `<div class="metric-progress-fill" style="width:${pct}%"></div>`;
      card.appendChild(bar);
    };
    setBar('.weekly-metric.pass', data.pass_count, data.total);
    setBar('.weekly-metric.fail', data.fail_count, data.total);
    setBar('.weekly-metric.pending', data.pending_count, data.total);
    setBar('.weekly-metric.burning', data.burning_count, data.total);
    setBar('.weekly-metric.total', data.total, data.total);

    renderWeeklyChart(data.daily);
    renderWeeklyTrend(data.daily);
    const wtl = document.getElementById('weeklyTrendLabel');
    if(wtl) wtl.textContent = `${formatVNDate(data.from_date)} — ${formatVNDate(data.to_date)}`;
    renderWeeklyInsights(data.daily);

    document.getElementById('weeklyTableBody').innerHTML = !hasWeeklyData
      ? '<tr><td colspan="7" class="module-empty">Chưa có dữ liệu trong kỳ đã chọn.</td></tr>'
      : data.daily.map(x => {
      const total = Number(x.total) || 0;
      const pct = total > 0 ? (Number(x.pass) / total) * 100 : 0;
      const cls = pct === 0 ? 'zero' : pct >= 80 ? 'high' : pct >= 50 ? 'mid' : 'low';
      const d = new Date(`${x.date}T00:00:00`);
      const wd = !isNaN(d.getTime()) ? ['CN','T2','T3','T4','T5','T6','T7'][d.getDay()] : '';
      return `<tr>
        <td><div class="date-cell"><span class="d-weekday">${wd}</span><span class="d-date">${formatVNDate(x.date)}</span></div></td>
        <td><b>${total}</b></td>
        <td style="color:#329b58;font-weight:600">${x.pass}</td>
        <td style="color:#e33f3c;font-weight:600">${x.fail}</td>
        <td style="color:#d99b00;font-weight:600">${x.pending}</td>
        <td style="color:#D96800;font-weight:600">${x.burning}</td>
        <td><div class="rate-cell"><div class="rate-bar"><div class="rate-bar-fill ${cls}" style="width:${pct}%"></div></div><span class="rate-num ${cls}">${pct.toFixed(1)}%</span></div></td>
      </tr>`;
    }).join('') + (() => {
      const tAll = data.daily.reduce((s,x) => s + Number(x.total||0), 0);
      const pAll = data.daily.reduce((s,x) => s + Number(x.pass||0), 0);
      const fAll = data.daily.reduce((s,x) => s + Number(x.fail||0), 0);
      const pdAll = data.daily.reduce((s,x) => s + Number(x.pending||0), 0);
      const bAll = data.daily.reduce((s,x) => s + Number(x.burning||0), 0);
      const pctAll = tAll > 0 ? (pAll/tAll)*100 : 0;
      const cls = pctAll === 0 ? 'zero' : pctAll >= 80 ? 'high' : pctAll >= 50 ? 'mid' : 'low';
      return `<tr style="background:linear-gradient(180deg,#EAF5FB,#E1EFFB);border-top:2px solid #B8D9F0">
        <td><b>TỔNG CỘNG</b></td><td><b>${tAll}</b></td>
        <td style="color:#329b58"><b>${pAll}</b></td>
        <td style="color:#e33f3c"><b>${fAll}</b></td>
        <td style="color:#d99b00"><b>${pdAll}</b></td>
        <td style="color:#D96800"><b>${bAll}</b></td>
        <td><div class="rate-cell"><div class="rate-bar"><div class="rate-bar-fill ${cls}" style="width:${pctAll}%"></div></div><span class="rate-num ${cls}"><b>${pctAll.toFixed(2)}%</b></span></div></td>
      </tr>`;
    })();

    await renderWeeklyCompare(data, allTests);
    await renderWeeklyTopPo(data, allTests);
    renderWeeklyFailAnalysis(filtered);
  }catch(err){ alert(err.message); }
}

function renderWeeklyChart(daily){
  const wrap = document.querySelector('.weekly-chart-wrap');
  const canvas = document.getElementById('weeklyChartCanvas');
  if(!wrap || !canvas) return;

  const hasData = (daily || []).some(x => Number(x.total) > 0);
  if(!hasData){
    wrap.classList.add('is-empty');
    let empty = wrap.querySelector('.weekly-empty-state');
    if(!empty){
      empty = document.createElement('div');
      empty.className = 'weekly-empty-state';
      wrap.appendChild(empty);
    }
    empty.innerHTML = '<div class="we-icon">📊</div><div class="we-title">Chưa có dữ liệu trong kỳ</div><div class="we-desc">Thử thay đổi khoảng thời gian hoặc bộ lọc để xem kết quả.</div>';
    weeklyChartInstance = safeDestroy(weeklyChartInstance);
    destroyChartOn(canvas);
    return;
  }
  wrap.classList.remove('is-empty');
  wrap.querySelector('.weekly-empty-state')?.remove();

  const wd = ['CN','T2','T3','T4','T5','T6','T7'];
  const labels = daily.map(x => {
    const d = new Date(`${x.date}T00:00:00`);
    const day = !isNaN(d.getTime()) ? wd[d.getDay()] : '';
    const short = formatVNDate(x.date).slice(0,5);
    return day ? `${short} · ${day}` : short;
  });
  const passData = daily.map(x => Number(x.pass) || 0);
  const failData = daily.map(x => Number(x.fail) || 0);
  const pendingData = daily.map(x => Number(x.pending) || 0);
  const burningData = daily.map(x => Number(x.burning) || 0);
  const maxBarValue = daily.reduce((max, day) => Math.max(
    max,
    Number(day.pass) || 0,
    Number(day.fail) || 0,
    Number(day.pending) || 0,
    Number(day.burning) || 0
  ), 0);
  const axisMax = maxBarValue + (maxBarValue % 2 === 0 ? 2 : 1);

  weeklyChartInstance = safeDestroy(weeklyChartInstance);
  destroyChartOn(canvas);

  const ctx = canvas.getContext('2d');
  window.weeklyChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: tl('Đạt (PASS)'), data: passData, backgroundColor: '#2F9A55', hoverBackgroundColor: '#268548', borderRadius: 3, borderSkipped: false, maxBarThickness: 28 },
        { label: tl('Không đạt (FAIL)'), data: failData, backgroundColor: '#D93A34', hoverBackgroundColor: '#C02E29', borderRadius: 3, borderSkipped: false, maxBarThickness: 28 },
        { label: 'Pending', data: pendingData, backgroundColor: '#E0A20F', hoverBackgroundColor: '#C48E0C', borderRadius: 3, borderSkipped: false, maxBarThickness: 28 },
        { label: tl('🔥 BURNING'), data: burningData, backgroundColor: '#E8751A', hoverBackgroundColor: '#C95D00', borderRadius: 3, borderSkipped: false, maxBarThickness: 28 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 550, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 12, boxHeight: 12, borderRadius: 2, useBorderRadius: true, padding: 16, font: { size: 12, family: 'Inter, sans-serif', weight: '550' }, color: '#3C454D' }
        },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          titleFont: { size: 12, family: 'Inter, sans-serif' },
          bodyFont: { size: 12, family: 'IBM Plex Mono, monospace' },
          padding: 10,
          cornerRadius: 6
        },
        datalabelsTop: true
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 10.5, family: 'Inter, sans-serif', weight: '600' }, color: '#4A5763', maxRotation: 0, autoSkip: true },
          border: { color: '#B8C4CE', width: 1.5 }
        },
        y: {
          beginAtZero: true,
          max: axisMax,
          ticks: { precision: 0, font: { size: 10, family: 'IBM Plex Mono, monospace', weight: '600' }, color: '#5B6772', padding: 6 },
          grid: { color: '#E6ECF1', lineWidth: 1 },
          border: { display: false }
        }
      }
    },
    plugins: [chartValueLabelsPlugin]
  });
}


function renderWeeklyFailAnalysis(rows){
  const failRows = (rows || []).filter(t => t.test_result === 'FAIL');
  const reasonBody = document.getElementById('weeklyFailReasonBody');
  const productBody = document.getElementById('weeklyFailProductBody');
  if(reasonBody){
    const reasons = {};
    failRows.forEach(t => {
      const notes = [String(t.note || '').trim(), String(t.log_notes || '').trim()].filter(Boolean);
      if(!notes.length){
        reasons['Không ghi rõ nguyên nhân'] = (reasons['Không ghi rõ nguyên nhân'] || 0) + 1;
      }else{
        notes.forEach(note => {
          String(note).split(/\s*\|\s*/).filter(Boolean).forEach(reason => {
            reasons[reason] = (reasons[reason] || 0) + 1;
          });
        });
      }
    });
    const reasonItems = Object.entries(reasons).sort((a,b) => b[1]-a[1]).slice(0,10);
    reasonBody.innerHTML = reasonItems.length ? reasonItems.map(([reason,count]) =>
      `<tr><td>${homeEscape(reason)}</td><td><b>${count}</b></td></tr>`
    ).join('') : '<tr><td colspan="2" class="module-empty">Không có test FAIL trong bộ lọc.</td></tr>';
  }
  if(productBody){
    const productMap = {};
    (rows || []).forEach(t => {
      const code = String(t.product_code || '').trim() || 'Không rõ mã';
      if(!productMap[code]) productMap[code] = { code, total:0, fail:0 };
      productMap[code].total++;
      if(t.test_result === 'FAIL') productMap[code].fail++;
    });
    const items = Object.values(productMap).filter(x => x.fail > 0).sort((a,b) => b.fail-a.fail || b.fail/b.total-(a.fail/a.total)).slice(0,10);
    productBody.innerHTML = items.length ? items.map(x => {
      const pct = x.total ? x.fail/x.total*100 : 0;
      return `<tr><td><b>${homeEscape(x.code)}</b></td><td style="color:#d93a34"><b>${x.fail}</b></td><td>${x.total}</td><td>${pct.toFixed(1)}%</td></tr>`;
    }).join('') : '<tr><td colspan="4" class="module-empty">Không có mã hàng FAIL trong bộ lọc.</td></tr>';
  }
}

function renderWeeklyInsights(daily){
  const box = document.getElementById('weeklyInsights'); if(!box) return;
  if(!daily.some(x => Number(x.total) > 0)){
    box.innerHTML = '<div class="insight-card" style="grid-column:1 / -1"><div class="insight-icon">ℹ</div><div class="insight-body"><small>Tổng quan</small><b>Chưa có kết quả test trong kỳ đã chọn.</b></div></div>';
    return;
  }
  const daySorted = [...daily].sort((a,b) => b.total - a.total);
  const mostPass  = [...daily].sort((a,b) => b.pass - a.pass)[0];
  const mostFail  = [...daily].sort((a,b) => b.fail - a.fail)[0];
  const bestDay = daySorted[0];
  box.innerHTML = `
    <div class="insight-card"><div class="insight-icon">📅</div><div class="insight-body"><small>Ngày đông nhất</small><b>${bestDay && bestDay.total > 0 ? `${formatVNDate(bestDay.date)} · ${bestDay.total} test` : '—'}</b></div></div>
    <div class="insight-card green"><div class="insight-icon">✓</div><div class="insight-body"><small>Ngày nhiều PASS nhất</small><b>${mostPass && mostPass.pass > 0 ? `${formatVNDate(mostPass.date)} · ${mostPass.pass} PASS` : '—'}</b></div></div>
    <div class="insight-card red"><div class="insight-icon">✕</div><div class="insight-body"><small>Ngày cần chú ý</small><b>${mostFail && mostFail.fail > 0 ? `${formatVNDate(mostFail.date)} · ${mostFail.fail} FAIL` : '✓ Không có FAIL'}</b></div></div>`;
}

async function renderWeeklyCompare(data, allTests){
  const box = document.getElementById('weeklyCompare'); if(!box) return;
  try{
    const dFrom = new Date(`${data.from_date}T00:00:00`);
    const dTo   = new Date(`${data.to_date}T00:00:00`);
    const days  = Math.round((dTo - dFrom) / 86400000) + 1;
    const prevTo = new Date(dFrom); prevTo.setDate(dFrom.getDate() - 1);
    const prevFrom = new Date(prevTo); prevFrom.setDate(prevTo.getDate() - days + 1);
    const isoD = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const prevFromISO = isoD(prevFrom);
    const prevToISO = isoD(prevTo);

    const list = allTests || [];
    const prevFiltered = list.filter(t => t.test_date >= prevFromISO && t.test_date <= prevToISO);
    const prevTotal = prevFiltered.length;
    const prevPass = prevFiltered.filter(t => t.test_result === 'PASS').length;
    const prevRate = prevTotal > 0 ? (prevPass / prevTotal) * 100 : 0;
    const passDrop = prevRate - Number(data.pass_rate || 0);
    const warning = document.getElementById('weeklyWarning');
    if(warning){
      if(passDrop >= 5){
        warning.className = 'weekly-warning';
        warning.textContent = `⚠ Cảnh báo: tỷ lệ PASS giảm ${passDrop.toFixed(1)}% so với kỳ trước (${prevRate.toFixed(1)}% → ${Number(data.pass_rate||0).toFixed(1)}%).`;
      }else if(Number(data.fail_count||0) > 0){
        warning.className = 'weekly-warning warning-ok';
        warning.textContent = `✓ Tỷ lệ PASS ổn định. Hiện có ${Number(data.fail_count||0)} test FAIL cần kiểm tra nguyên nhân.`;
      }else{
        warning.className = 'weekly-warning warning-ok';
        warning.textContent = '✓ Không ghi nhận test FAIL trong bộ lọc hiện tại.';
      }
    }

    const diff = Number(data.total||0) - prevTotal;
    const pct = prevTotal > 0 ? (diff / prevTotal) * 100 : 0;
    const cls = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
    const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '●';
    box.innerHTML = `
      <span class="compare-item ${cls}"><span class="compare-arrow">${arrow}</span><b>${diff >= 0 ? '+' : ''}${diff}</b> test <small>(${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% so với kỳ trước)</small></span>
      <span class="compare-item">Kỳ trước: <b>${prevTotal}</b> test · <b>${prevRate.toFixed(1)}%</b> PASS</span>
      <span class="compare-item">Kỳ này: <b>${data.total}</b> test · <b>${Number(data.pass_rate||0).toFixed(1)}%</b> PASS</span>`;
  }catch(_){ box.innerHTML = ''; }
}

async function renderWeeklyTopPo(data, allTests){
  const body = document.getElementById('weeklyPoBody'); if(!body) return;
  body.innerHTML = '<tr><td colspan="6" class="module-empty">Đang tải...</td></tr>';
  try{
    if(!posCache || !posCache.length) await loadClientsAndPos();
    const cusId = document.getElementById('weeklyFilterCustomer')?.value || '';
    const resFlt = document.getElementById('weeklyFilterResult')?.value || '';

    const poCustMap = {};
    posCache.forEach(p => { poCustMap[String(p.PO_Id)] = String(p.Cus_id); });

    const inRange = (allTests || []).filter(t => {
      if(!(t.test_date >= data.from_date && t.test_date <= data.to_date)) return false;
      if(cusId){
        if(t.customer_id){
          if(String(t.customer_id) !== String(cusId)) return false;
        } else {
          if(poCustMap[String(t.po_id)] !== String(cusId)) return false;
        }
      }
      if(resFlt && t.test_result !== resFlt) return false;
      return true;
    });

    const poMap = {};
    inRange.forEach(t => {
      const key = t.po_number || `#${t.po_id}`;
      if(!poMap[key]) poMap[key] = { po: key, cus: t.customer_name || '—', total: 0, pass: 0, fail: 0 };
      const x = poMap[key]; x.total++;
      if(t.test_result === 'PASS') x.pass++;
      else if(t.test_result === 'FAIL') x.fail++;
    });
    const topPo = Object.values(poMap).sort((a, b) => b.total - a.total).slice(0, 5);
    body.innerHTML = topPo.length ? topPo.map(x => {
      const pct = x.total ? (x.pass / x.total) * 100 : 0;
      const cls = pct === 0 ? 'zero' : pct >= 80 ? 'high' : pct >= 50 ? 'mid' : 'low';
      return `<tr>
        <td><b>${homeEscape(x.po)}</b></td>
        <td>${homeEscape(x.cus)}</td>
        <td><b>${x.total}</b></td>
        <td style="color:#329b58">${x.pass}</td>
        <td style="color:#e33f3c">${x.fail}</td>
        <td><div class="rate-cell"><div class="rate-bar"><div class="rate-bar-fill ${cls}" style="width:${pct}%"></div></div><span class="rate-num ${cls}">${pct.toFixed(1)}%</span></div></td>
      </tr>`;
    }).join('') : '<tr><td colspan="6" class="module-empty">Không có dữ liệu trong kỳ.</td></tr>';
  } catch(e){ body.innerHTML = `<tr><td colspan="6" class="module-empty">Lỗi: ${homeEscape(e.message)}</td></tr>`; }
}
function weeklyReportUrl(type){
  if(!weeklyReportCache) return null;
  const q = new URLSearchParams({ from_date:weeklyReportCache.from_date, to_date:weeklyReportCache.to_date });
  const filters = weeklyReportCache.filters || {};
  if(filters.customer_id) q.set('customer_id', filters.customer_id);
  if(filters.po_id) q.set('po_id', filters.po_id);
  if(filters.product_code) q.set('product_code', filters.product_code);
  if(filters.tester) q.set('tester', filters.tester);
  if(filters.result) q.set('result', filters.result);
  return `${API}/burn-tests/weekly-report.${type}?${q}`;
}
document.getElementById('weeklyLoadBtn').addEventListener('click', loadWeeklyReport);
document.getElementById('weeklyFrom').addEventListener('change', () => { if(document.getElementById('weeklyFrom').value > document.getElementById('weeklyTo').value) document.getElementById('weeklyTo').value = document.getElementById('weeklyFrom').value; });
document.getElementById('weeklyFilterCustomer')?.addEventListener('change', loadWeeklyReport);
document.getElementById('weeklyFilterPo')?.addEventListener('change', loadWeeklyReport);
document.getElementById('weeklyFilterProduct')?.addEventListener('change', loadWeeklyReport);
document.getElementById('weeklyFilterTester')?.addEventListener('change', loadWeeklyReport);
document.getElementById('weeklyFilterResult')?.addEventListener('change', loadWeeklyReport);

async function downloadWeeklyReport(type){
  const u = weeklyReportUrl(type); if(!u) return alert('Hãy bấm Tìm trước.');
  const btn = type === 'pdf' ? document.getElementById('weeklyPdfBtn') : document.getElementById('weeklyXlsxBtn');
  const oldText = btn ? btn.textContent : '';
  try{
    if(btn){ btn.disabled = true; btn.textContent = '⏳ Đang tạo...'; }
    const r = await fetch(u);
    if(!r.ok){ const text = await r.text(); let msg = 'Không tạo được báo cáo'; try{ msg = JSON.parse(text).error||msg; }catch{} throw new Error(msg + ` (HTTP ${r.status})`); }
    const blob = await r.blob();
    const cd = r.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename=\"?([^\";]+)\"?/i);
    const filename = m ? m[1] : `bao-cao-tuan.${type==='pdf'?'pdf':'xlsx'}`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }catch(err){ alert('Lỗi xuất báo cáo: ' + err.message); }
  finally{ if(btn){ btn.disabled = false; btn.textContent = oldText; } }
}
document.getElementById('weeklyPdfBtn').addEventListener('click', () => downloadWeeklyReport('pdf'));
document.getElementById('weeklyXlsxBtn').addEventListener('click', () => downloadWeeklyReport('xlsx'));

// ==================== MASTER ====================
let masterEditingClientId = null, masterEditingPoId = null, masterClients = [], masterPos = [];
let masterActivePoId = null;
const MASTER_PAGE_SIZE = 10;
let masterClientPage = readSavedPage('master-clients');
let masterPoPage = readSavedPage('master-pos');

async function apiJsonMaster(url, options){
  const r = await fetch(url, options);
  const text = await r.text();
  let data; try { data = text ? JSON.parse(text) : null; } catch { throw new Error(`Server trả về dữ liệu không hợp lệ (${r.status})`); }
  if(!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
  return data;
}
function escMaster(v){ return String(v ?? '').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
function masterPoStatusLabel(status){
  return ({NEW:'Mới',TESTING:'Đang test',WAITING_APPROVAL:'Chờ duyệt',PASS:'PASS',FAIL:'FAIL',DELIVERED:'Đã giao',CANCELLED:'Đã hủy'})[String(status||'NEW')] || String(status||'Mới');
}
function masterDueBadge(po){
  if(!po.due_date) return '<span class="master-badge">Chưa đặt hạn</span>';
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  if(po.due_date < todayKey && !['DELIVERED','PASS','CANCELLED'].includes(String(po.status||''))) return `<span class="master-badge overdue">⚠ ${escMaster(po.due_date)}</span>`;
  const due = new Date(`${po.due_date}T00:00:00`);
  const diff = Math.ceil((due - new Date(`${todayKey}T00:00:00`))/86400000);
  if(diff >= 0 && diff <= 7) return `<span class="master-badge due-soon">${escMaster(po.due_date)} · ${diff} ngày</span>`;
  return `<span class="master-badge">${escMaster(po.due_date)}</span>`;
}
function closeMasterPoDetail(){
  document.getElementById('masterPoDetailModal').style.display = 'none';
  masterActivePoId = null;
}
async function loadMasterPoDetails(){
  if(!masterActivePoId) return;
  const list = document.getElementById('masterPoAttachmentList');
  const productList = document.getElementById('masterPoProductList');
  list.innerHTML = '<div class="master-detail-row"><span>Đang tải file...</span></div>';
  productList.innerHTML = '<div class="master-detail-row"><span>Đang tải mã hàng...</span></div>';
  try{
    const [attachments, history, products] = await Promise.all([
      apiJsonMaster(`${API}/pos/${masterActivePoId}/attachments`),
      apiJsonMaster(`${API}/pos/${masterActivePoId}/history`),
      apiJsonMaster(`${API}/products?order_id=${encodeURIComponent(masterActivePoId)}`)
    ]);
    list.innerHTML = attachments.length ? attachments.map(a => `
      <div class="master-attachment-row">
        <a class="master-attachment-name" href="${escMaster(a.file_url)}" target="_blank" rel="noopener" title="${escMaster(a.original_name)}">📄 ${escMaster(a.original_name)}</a>
        <button type="button" class="icon-btn danger" title="Xóa file" onclick="deleteMasterPoAttachment(${a.id})">×</button>
      </div>`).join('') : '<div class="master-detail-row"><span>Chưa có file đính kèm.</span></div>';
    document.getElementById('masterPoHistoryList').innerHTML = history.length ? history.map(h => `
      <div class="master-detail-row">
        <div><b>${escMaster(h.action)}</b><br><small>${escMaster(h.detail || '')}</small></div>
        <small>${escMaster(h.created_at)}</small>
      </div>`).join('') : '<div class="master-detail-row"><span>Chưa có lịch sử thao tác.</span></div>';
    productList.innerHTML = products.length ? `
      <table class="master-product-table">
        <thead><tr><th>Mã nội bộ</th><th>Mã PO khách</th><th>Mã SKU khách</th><th>Quy cách</th><th>Trạng thái test</th></tr></thead>
        <tbody>${products.map(p => {
          const code = p.Product_Code || p.product_code || '';
          const customerPoCode = p.customer_po_code || '';
          const customerCode = p.customer_code || '';
          const spec = [p.size, p.weight ? `${p.weight}g` : '', p.wick ? `Bấc ${p.wick}` : ''].filter(Boolean).join(' · ');
          const tested = Number(p.has_test || p.has_burn_test || 0) === 1;
          return `<tr><td><b>${escMaster(code)}</b></td><td>${escMaster(customerPoCode || '—')}</td><td>${escMaster(customerCode || '—')}</td><td>${escMaster(spec || '—')}</td><td><span class="master-badge${tested?'':' untested'}">${tested?'Đã test':'Chưa test'}</span></td></tr>`;
        }).join('')}</tbody>
      </table>` : '<div class="master-detail-row"><span>PO chưa có mã hàng.</span></div>';
  }catch(err){
    list.innerHTML = `<div class="master-detail-row"><span>⚠ ${escMaster(err.message)}</span></div>`;
    productList.innerHTML = `<div class="master-detail-row"><span>⚠ ${escMaster(err.message)}</span></div>`;
  }
}
async function uploadMasterPoAttachment(){
  if(!masterActivePoId) return;
  const input = document.getElementById('masterPoAttachmentFile');
  const msg = document.getElementById('masterPoAttachmentMsg');
  if(!input.files?.length){ msg.textContent = '⚠ Vui lòng chọn file'; return; }
  const form = new FormData();
  form.append('file', input.files[0]);
  msg.textContent = 'Đang tải lên...';
  try{
    await apiJsonMaster(`${API}/pos/${masterActivePoId}/attachments`, {method:'POST', body:form});
    input.value = '';
    msg.textContent = '✓ Đã tải lên';
    await loadMasterPoDetails();
  }catch(err){ msg.textContent = `⚠ ${err.message}`; }
}
async function deleteMasterPoAttachment(attachmentId){
  if(!masterActivePoId) return;
  if(!confirm('Xóa file đính kèm này?')) return;
  try{
    await apiJsonMaster(`${API}/pos/${masterActivePoId}/attachments/${attachmentId}`, {method:'DELETE'});
    await loadMasterPoDetails();
  }catch(err){ alert(err.message); }
}
function openMasterPoDetails(id){
  const po = masterPos.find(x => Number(x.PO_Id) === Number(id));
  if(!po) return;
  masterActivePoId = id;
  document.getElementById('masterPoDetailTitle').textContent = `PO ${po.PO_Name || id}`;
  document.getElementById('masterPoDetailMeta').textContent = `${po.Cus_Name || ''}${po.owner ? ` · Phụ trách: ${po.owner}` : ''}`;
  document.getElementById('masterPoDetailModal').style.display = 'flex';
  document.getElementById('masterPoAttachmentMsg').textContent = '';
  loadMasterPoDetails();
}
async function loadMasterData(){
  try{
    const [clients,pos] = await Promise.all([apiJsonMaster(`${API}/clients`), apiJsonMaster(`${API}/pos`)]);
    masterClients = Array.isArray(clients) ? clients : [];
    masterPos = Array.isArray(pos) ? pos : [];
    renderMaster();
  }catch(err){
    document.getElementById('masterClientBody').innerHTML = `<tr><td colspan="3" class="master-empty">⚠ ${escMaster(err.message)}</td></tr>`;
    document.getElementById('masterPoBody').innerHTML = `<tr><td colspan="4" class="master-empty">Không tải được dữ liệu.</td></tr>`;
  }
}
function renderMaster(){
  document.getElementById('masterClientCount').textContent = masterClients.length;
  document.getElementById('masterPoCount').textContent = masterPos.length;
  document.getElementById('masterTestCount').textContent = masterPos.reduce((s,p) => s + Number(p.test_count||0), 0);
  const q = (document.getElementById('masterClientSearch').value||'').toLowerCase().trim();
  const cq = Number(document.getElementById('masterPoFilter').value||0);
  const counts = {}; masterPos.forEach(p => counts[p.Cus_id] = (counts[p.Cus_id]||0) + 1);
  const filteredClients = masterClients.filter(c => !q || String(c.Cus_Name).toLowerCase().includes(q));
  const ps = (document.getElementById('masterPoStatusFilter')?.value || '').trim();
  const pq = (document.getElementById('masterPoSearch')?.value || '').toLowerCase().trim();
  const filteredPos = masterPos.filter(p =>
    (!cq || Number(p.Cus_id) === cq) &&
    (!ps || String(p.status || 'NEW') === ps) &&
    (!pq || `${p.PO_Name||''} ${p.Cus_Name||''} ${p.owner||''}`.toLowerCase().includes(pq))
  );
  masterClientPage = Math.min(masterClientPage, Math.max(1, Math.ceil(filteredClients.length / MASTER_PAGE_SIZE)));
  masterPoPage = Math.min(masterPoPage, Math.max(1, Math.ceil(filteredPos.length / MASTER_PAGE_SIZE)));
  savePage('master-clients', masterClientPage);
  savePage('master-pos', masterPoPage);
  const clientStart = (masterClientPage-1) * MASTER_PAGE_SIZE;
  const poStart = (masterPoPage-1) * MASTER_PAGE_SIZE;
  const clientRows = filteredClients.slice(clientStart, clientStart + MASTER_PAGE_SIZE);
  const poRows = filteredPos.slice(poStart, poStart + MASTER_PAGE_SIZE);
  document.getElementById('masterClientBody').innerHTML = clientRows.map(c =>
    `<tr><td><b>${escMaster(c.Cus_Name)}</b>${c.contact_name ? `<br><small>${escMaster(c.contact_name)}${c.phone ? ` · ${escMaster(c.phone)}` : ''}</small>` : ''}</td><td><span class="master-badge">${counts[c.Cus_id]||0} PO</span></td><td><div class="master-actions"><button class="icon-btn" title="Sửa" onclick="editMasterClient(${c.Cus_id})">✎</button><button class="icon-btn danger" title="Xóa" onclick="deleteMasterClient(${c.Cus_id})">×</button></div></td></tr>`
  ).join('') || '<tr><td colspan="3" class="master-empty">Chưa có khách hàng.</td></tr>';
  document.getElementById('masterPoBody').innerHTML = poRows.map(p => {
    const progress = Number(p.progress||0);
    return `<tr>
      <td><b>${escMaster(p.PO_Name)}</b><br><small>${escMaster(p.owner ? `Phụ trách: ${p.owner}` : '')}</small></td>
      <td>${escMaster(p.Cus_Name)}</td>
      <td><span class="master-progress"><span style="width:${progress}%"></span></span><b>${progress}%</b><br><small>${Number(p.test_count||0)} <span>test</span> · ${Number(p.untested_count||0)} <span>chưa test</span></small></td>
      <td><span class="master-badge">✓ ${Number(p.pass_count||0)}</span> <span class="master-badge${Number(p.fail_count||0)>0?' untested':''}">✕ ${Number(p.fail_count||0)}</span></td>
      <td>${masterDueBadge(p)}</td>
      <td><span class="master-badge">${escMaster(masterPoStatusLabel(p.status))}</span></td>
      <td><div class="master-actions"><button class="icon-btn" title="Xem mã hàng trong PO" onclick="openMasterPoDetails(${p.PO_Id})">›</button><button class="icon-btn" title="Sửa" onclick="editMasterPo(${p.PO_Id})">✎</button><button class="icon-btn danger" title="Xóa" onclick="deleteMasterPo(${p.PO_Id})">×</button></div></td>
    </tr>`;
  }).join('') || '<tr><td colspan="7" class="master-empty">Chưa có PO.</td></tr>';
  const clientPages = Math.max(1, Math.ceil(filteredClients.length / MASTER_PAGE_SIZE));
  const poPages = Math.max(1, Math.ceil(filteredPos.length / MASTER_PAGE_SIZE));
  document.getElementById('masterClientPageInfo').textContent = `${filteredClients.length} khách hàng`;
  document.getElementById('masterClientPageLabel').textContent = `${masterClientPage} / ${clientPages}`;
  document.getElementById('masterClientPrev').disabled = masterClientPage <= 1;
  document.getElementById('masterClientNext').disabled = masterClientPage >= clientPages;
  document.getElementById('masterPoPageInfo').textContent = `${filteredPos.length} PO`;
  document.getElementById('masterPoPageLabel').textContent = `${masterPoPage} / ${poPages}`;
  document.getElementById('masterPoPrev').disabled = masterPoPage <= 1;
  document.getElementById('masterPoNext').disabled = masterPoPage >= poPages;
  const customerSelect = document.getElementById('masterPoCustomer');
  const currentCustomer = customerSelect.value;
  const opts = masterClients.map(c => `<option value="${c.Cus_id}">${escMaster(c.Cus_Name)}</option>`).join('');
  customerSelect.innerHTML = opts || '<option value="">Chưa có khách hàng</option>';
  if(currentCustomer && masterClients.some(c => String(c.Cus_id) === String(currentCustomer))){
    customerSelect.value = currentCustomer;
  }
  const currentFilter = document.getElementById('masterPoFilter').value;
  document.getElementById('masterPoFilter').innerHTML = '<option value="">Tất cả khách hàng</option>' + opts;
  if(currentFilter && masterClients.some(c => String(c.Cus_id) === String(currentFilter))) document.getElementById('masterPoFilter').value = currentFilter;
}
function openMasterClientForm(edit=false){ document.getElementById('masterClientForm').style.display = 'block'; document.getElementById('masterClientName').focus(); document.getElementById('masterClientSaveBtn').textContent = edit ? 'Cập nhật' : 'Lưu'; }
function resetMasterClientForm(){ masterEditingClientId = null; document.getElementById('masterClientForm').style.display = 'none'; ['masterClientName','masterClientCode','masterClientContact','masterClientEmail','masterClientPhone','masterClientAddress','masterClientCountry','masterClientNote'].forEach(id => document.getElementById(id).value = ''); document.getElementById('masterClientStatus').value = 'ACTIVE'; document.getElementById('masterClientMsg').textContent = ''; }
async function saveMasterClient(){
  const name = document.getElementById('masterClientName').value.trim();
  if(!name){ document.getElementById('masterClientMsg').textContent = '⚠ Vui lòng nhập tên khách hàng'; return; }
  const payload = {
    name,
    code: document.getElementById('masterClientCode').value.trim(),
    contact_name: document.getElementById('masterClientContact').value.trim(),
    email: document.getElementById('masterClientEmail').value.trim(),
    phone: document.getElementById('masterClientPhone').value.trim(),
    address: document.getElementById('masterClientAddress').value.trim(),
    country: document.getElementById('masterClientCountry').value.trim(),
    status: document.getElementById('masterClientStatus').value,
    note: document.getElementById('masterClientNote').value.trim()
  };
  try{ await apiJsonMaster(masterEditingClientId ? `${API}/clients/${masterEditingClientId}` : `${API}/clients`, { method: masterEditingClientId?'PUT':'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }); resetMasterClientForm(); await loadMasterData(); await loadClientsAndPos(); }
  catch(e){ document.getElementById('masterClientMsg').textContent = '⚠ ' + e.message; }
}
function editMasterClient(id){ const c = masterClients.find(x => Number(x.Cus_id) === Number(id)); if(!c) return; masterEditingClientId = id; document.getElementById('masterClientName').value = c.Cus_Name || ''; document.getElementById('masterClientCode').value = c.code || ''; document.getElementById('masterClientContact').value = c.contact_name || ''; document.getElementById('masterClientEmail').value = c.email || ''; document.getElementById('masterClientPhone').value = c.phone || ''; document.getElementById('masterClientAddress').value = c.address || ''; document.getElementById('masterClientCountry').value = c.country || ''; document.getElementById('masterClientStatus').value = c.status || 'ACTIVE'; document.getElementById('masterClientNote').value = c.note || ''; openMasterClientForm(true); }
async function deleteMasterClient(id){ const c = masterClients.find(x => Number(x.Cus_id) === Number(id)); if(!c) return; if(!confirm(`Xóa khách hàng "${c.Cus_Name}"?`)) return; try{ await apiJsonMaster(`${API}/clients/${id}`, { method:'DELETE' }); await loadMasterData(); await loadClientsAndPos(); }catch(e){ alert(e.message); } }
function openMasterPoForm(edit=false){ document.getElementById('masterPoForm').style.display = 'block'; document.getElementById('masterPoSaveBtn').textContent = edit ? 'Cập nhật' : 'Lưu'; document.getElementById('masterPoName').focus(); }
function resetMasterPoForm(){ masterEditingPoId = null; document.getElementById('masterPoForm').style.display = 'none'; ['masterPoName','masterPoDate','masterPoDue','masterPoOwner','masterPoNote'].forEach(id => document.getElementById(id).value = ''); document.getElementById('masterPoStatus').value = 'NEW'; document.getElementById('masterPoMsg').textContent = ''; }
async function saveMasterPo(){
  const customer_id = Number(document.getElementById('masterPoCustomer').value);
  const po_number = document.getElementById('masterPoName').value.trim();
  if(!customer_id || !po_number){ document.getElementById('masterPoMsg').textContent = '⚠ Vui lòng chọn khách hàng và nhập PO'; return; }
  const payload = {
    customer_id,
    po_number,
    po_date: document.getElementById('masterPoDate').value,
    due_date: document.getElementById('masterPoDue').value,
    status: document.getElementById('masterPoStatus').value,
    owner: document.getElementById('masterPoOwner').value.trim(),
    note: document.getElementById('masterPoNote').value.trim()
  };
  try{ await apiJsonMaster(masterEditingPoId ? `${API}/pos/${masterEditingPoId}` : `${API}/pos`, { method: masterEditingPoId?'PUT':'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }); resetMasterPoForm(); await loadMasterData(); await loadClientsAndPos(); }
  catch(e){ document.getElementById('masterPoMsg').textContent = '⚠ ' + e.message; }
}
function editMasterPo(id){ const p = masterPos.find(x => Number(x.PO_Id) === Number(id)); if(!p) return; masterEditingPoId = id; openMasterPoForm(true); document.getElementById('masterPoCustomer').value = p.Cus_id; document.getElementById('masterPoName').value = p.PO_Name || ''; document.getElementById('masterPoDate').value = p.po_date || ''; document.getElementById('masterPoDue').value = p.due_date || ''; document.getElementById('masterPoStatus').value = p.status || 'NEW'; document.getElementById('masterPoOwner').value = p.owner || ''; document.getElementById('masterPoNote').value = p.note || ''; }
async function deleteMasterPo(id){ const p = masterPos.find(x => Number(x.PO_Id) === Number(id)); if(!p) return; if(!confirm(`Xóa PO "${p.PO_Name}"?`)) return; try{ await apiJsonMaster(`${API}/pos/${id}`, { method:'DELETE' }); await loadMasterData(); await loadClientsAndPos(); }catch(e){ alert(e.message); } }
document.getElementById('masterClientNewBtn').addEventListener('click', () => openMasterClientForm(false));
document.getElementById('masterClientCancelBtn').addEventListener('click', resetMasterClientForm);
document.getElementById('masterClientSaveBtn').addEventListener('click', saveMasterClient);
document.getElementById('masterClientSearch').addEventListener('input', () => { masterClientPage = 1; renderMaster(); });
document.getElementById('masterPoNewBtn').addEventListener('click', () => openMasterPoForm(false));
document.getElementById('masterPoCancelBtn').addEventListener('click', resetMasterPoForm);
document.getElementById('masterPoSaveBtn').addEventListener('click', saveMasterPo);
document.getElementById('masterPoFilter').addEventListener('change', () => { masterPoPage = 1; renderMaster(); });
document.getElementById('masterPoStatusFilter').addEventListener('change', () => { masterPoPage = 1; renderMaster(); });
document.getElementById('masterPoSearch').addEventListener('input', () => { masterPoPage = 1; renderMaster(); });
document.getElementById('masterPoAttachmentUploadBtn').addEventListener('click', uploadMasterPoAttachment);
document.getElementById('masterPoOpenProductsBtn').addEventListener('click', () => {
  if(!masterActivePoId) return;
  const poId = Number(masterActivePoId);
  const po = masterPos.find(x => Number(x.PO_Id) === poId);
  closeMasterPoDetail();
  switchView('products');
  setTimeout(() => {
    const search = document.getElementById('prod_filter_po_search');
    if(search){
      search.value = po ? getProductPoLabel(po) : '';
      search.dataset.poId = String(poId);
      if(typeof loadProducts === 'function') loadProducts(false, true);
    }
  }, 100);
});
document.getElementById('masterClientPrev').addEventListener('click', () => { if(masterClientPage > 1){ masterClientPage--; renderMaster(); } });
document.getElementById('masterClientNext').addEventListener('click', () => { const n = Math.max(1, Math.ceil(masterClients.filter(c => { const q = (document.getElementById('masterClientSearch').value||'').toLowerCase().trim(); return !q || String(c.Cus_Name).toLowerCase().includes(q); }).length / MASTER_PAGE_SIZE)); if(masterClientPage < n){ masterClientPage++; renderMaster(); } });
document.getElementById('masterPoPrev').addEventListener('click', () => { if(masterPoPage > 1){ masterPoPage--; renderMaster(); } });
document.getElementById('masterPoNext').addEventListener('click', () => {
  const cq = Number(document.getElementById('masterPoFilter').value||0);
  const ps = document.getElementById('masterPoStatusFilter').value;
  const pq = (document.getElementById('masterPoSearch').value||'').toLowerCase().trim();
  const n = Math.max(1, Math.ceil(masterPos.filter(p =>
    (!cq || Number(p.Cus_id) === cq) &&
    (!ps || String(p.status||'NEW') === ps) &&
    (!pq || `${p.PO_Name||''} ${p.Cus_Name||''} ${p.owner||''}`.toLowerCase().includes(pq))
  ).length / MASTER_PAGE_SIZE));
  if(masterPoPage < n){ masterPoPage++; renderMaster(); }
});

// ==================== CLOCK ====================
function updateHeaderClock(){
  const el = document.getElementById('dashboardDateTime'); if(!el) return;
  const d = new Date(); const pad = n => String(n).padStart(2,'0');
  el.textContent = `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
updateHeaderClock(); setInterval(updateHeaderClock, 1000);

// ==================== HOME DASHBOARD ====================
let homeDashboardLoading = false;
function homePct(v,total){ return total ? `${(Number(v||0)/total*100).toFixed(1)}%` : '0.0%'; }
function homeStatus(v){
  const r = String(v||'PENDING').toUpperCase();
  return r==='PASS'?'<span class="home-status pass">✓ PASS</span>':r==='FAIL'?'<span class="home-status fail">✕ FAIL</span>':r==='BURNING'?`<span class="home-status burning">${tl('🔥 BURNING')}</span>`:'<span class="home-status pending">◷ Pending</span>';
}

function renderHomeChart(daily){
  const canvas = document.getElementById('homeChartCanvas');
  if(!canvas || typeof Chart === 'undefined') return;

  const wd = ['CN','T2','T3','T4','T5','T6','T7'];
  const labels = (daily || []).map(x => {
    const d = new Date(`${x.date}T00:00:00`);
    const day = !isNaN(d.getTime()) ? wd[d.getDay()] : '';
    const short = formatVNDate(x.date).slice(0,5);
    return day ? `${short}` : short;
  });
  const passData = (daily || []).map(x => Number(x.pass) || 0);
  const failData = (daily || []).map(x => Number(x.fail) || 0);
  const pendingData = (daily || []).map(x => Number(x.pending) || 0);
  const burningData = (daily || []).map(x => Number(x.burning) || 0);
  const maxBarValue = (daily || []).reduce((max, day) => Math.max(
    max,
    Number(day.pass) || 0,
    Number(day.fail) || 0,
    Number(day.pending) || 0,
    Number(day.burning) || 0
  ), 0);
  const axisMax = maxBarValue + (maxBarValue % 2 === 0 ? 2 : 1);

  homeChartInstance = safeDestroy(homeChartInstance);
  destroyChartOn(canvas);

  const ctx = canvas.getContext('2d');
  window.homeChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: tl('Đạt'), data: passData, backgroundColor: '#2F9A55', hoverBackgroundColor: '#268548', borderRadius: 3, borderSkipped: false, maxBarThickness: 22 },
        { label: tl('Không đạt'), data: failData, backgroundColor: '#D93A34', hoverBackgroundColor: '#C02E29', borderRadius: 3, borderSkipped: false, maxBarThickness: 22 },
        { label: 'Pending', data: pendingData, backgroundColor: '#E0A20F', hoverBackgroundColor: '#C48E0C', borderRadius: 3, borderSkipped: false, maxBarThickness: 22 },
        { label: tl('🔥 BURNING'), data: burningData, backgroundColor: '#E8751A', hoverBackgroundColor: '#C95D00', borderRadius: 3, borderSkipped: false, maxBarThickness: 22 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 500, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 11, boxHeight: 11, borderRadius: 2, useBorderRadius: true, padding: 14, font: { size: 11, family: 'Inter, sans-serif', weight: '550' }, color: '#3C454D' }
        },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          titleFont: { size: 11, family: 'Inter, sans-serif' },
          bodyFont: { size: 11, family: 'IBM Plex Mono, monospace' },
          padding: 9,
          cornerRadius: 6
        },
        datalabelsTop: true
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 9.5, family: 'Inter, sans-serif', weight: '600' }, color: '#4A5763', maxRotation: 0 },
          border: { color: '#B8C4CE', width: 1.5 }
        },
        y: {
          beginAtZero: true,
          max: axisMax,
          ticks: { precision: 0, font: { size: 10, family: 'IBM Plex Mono, monospace', weight: '600' }, color: '#5B6772', padding: 4 },
          grid: { color: '#E6ECF1' },
          border: { display: false }
        }
      }
    },
    plugins: [chartValueLabelsPlugin]
  });
}


function renderKpiProgress(total, pass, fail, pending, burning){
  const map = [{ sel:'.home-kpi.pass', val:pass, total:total },{ sel:'.home-kpi.fail', val:fail, total:total },{ sel:'.home-kpi.pending', val:pending, total:total },{ sel:'.home-kpi.burning', val:burning, total:total },{ sel:'.home-kpi.total', val:total, total:total }];
  map.forEach(({ sel, val, total }) => {
    const card = document.querySelector(sel); if(!card) return;
    card.querySelector('.kpi-progress')?.remove();
    const rateSpan = card.querySelector('.kpi-rate, [id$="Rate"]');
    const pct = total > 0 ? Math.min(100, (Number(val) / Number(total)) * 100) : 0;
    const bar = document.createElement('div');
    bar.className = 'kpi-progress';
    bar.innerHTML = `<div class="kpi-progress-fill" style="width:${pct}%"></div>`;
    card.appendChild(bar);
    if(rateSpan && !rateSpan.classList.contains('kpi-rate')) rateSpan.classList.add('kpi-rate');
  });
}

function renderHomeDonut(total, pass, fail, pending, burning){
  const box = document.getElementById('homeDonutBox'); if(!box) return;
  // Luôn hủy instance cũ TRƯỚC khi thay innerHTML (tránh canvas orphan)
  homeDonutInstance = safeDestroy(homeDonutInstance);
  destroyChartOn('homeDonutCanvas');

  if(total === 0){
    box.innerHTML = `<div class="chart-empty-state" style="min-height:220px"><div class="ce-icon">🥧</div><div class="ce-title">Chưa có dữ liệu</div><div class="ce-desc">Biểu đồ phân bố sẽ hiển thị khi có kết quả test</div></div>`;
    return;
  }
  box.innerHTML = `<div class="home-donut-wrap"><div class="home-donut-canvas-wrap"><canvas id="homeDonutCanvas" aria-label="Phân bố kết quả"></canvas><div class="home-donut-center"><b id="homeDonutTotal">${total}</b><small>tổng</small></div></div><div class="home-donut-legend" id="homeDonutLegend"></div></div>`;
  document.getElementById('homeDonutLegend').innerHTML = [
    {label:'PASS', val:pass, color:'#2F9A55'},
    {label:'FAIL', val:fail, color:'#D93A34'},
    {label:'Pending', val:pending, color:'#E0A20F'},
    {label:tl('🔥 BURNING'), val:burning, color:'#E8751A'}
  ].map(s => `<div class="donut-item"><span class="di-dot" style="background:${s.color}"></span><span class="di-label">${s.label}</span><span class="di-value">${s.val}</span></div>`).join('');

  const canvas = document.getElementById('homeDonutCanvas');
  if(!canvas || typeof Chart === 'undefined') return;
  destroyChartOn(canvas);
  window.homeDonutInstance = new Chart(canvas.getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: ['PASS', 'FAIL', 'Pending', tl('🔥 BURNING')],
      datasets: [{
        data: [pass, fail, pending, burning],
        backgroundColor: ['#2F9A55', '#D93A34', '#E0A20F', '#E8751A'],
        hoverBackgroundColor: ['#268548', '#C02E29', '#C48E0C', '#C95D00'],
        borderWidth: 0,
        borderRadius: 3,
        spacing: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      animation: { animateRotate: true, duration: 700 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          padding: 9,
          cornerRadius: 6,
          callbacks: {
            label: (ctx) => {
              const v = ctx.raw || 0;
              const pct = total ? ((v / total) * 100).toFixed(1) : '0.0';
              return ` ${ctx.label}: ${v} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}


// ==================== GỘP 2 NGUỒN TEST ====================
// Trả về mảng thống nhất từ cả Nhật ký test đốt và Test hàng mẫu
async function fetchAllTestsNormalized(){
  try{
    const [burnRows, sampleRows] = await Promise.all([
      fetch(`${API}/burn-tests`).then(r => r.json()).catch(() => []),
      fetch(`${API}/sample-tests`).then(r => r.json()).catch(() => [])
    ]);

    const burnList = (Array.isArray(burnRows) ? burnRows : []).map(r => ({
      source: 'burn',
      id: Number(r.Id || r.id || 0),
      po_id: Number(r.PO_Id || r.purchase_order_id || 0),
      po_number: r.po_number || r.PO_Name || '',
      customer_id: Number(r.Cus_Id || r.customer_id || 0),
      customer_name: r.customer_name || r.Cus_Name || '',
      product_code: r.Product_Code || r.product_code || '',
      test_result: String(r.Test_result || r.result || 'PENDING').toUpperCase(),
      test_date: String(r.Test_date || r.test_date || '').slice(0,10),
      start_datetime: r.Start || r.start_datetime || '',
      end_datetime: r.End || r.end_datetime || '',
      total_burn_time: r.Total_Burn_Time || r.total_burn_time || '',
      tester: r.Tester || r.tester || '',
      approver: r.Approved || r.approver || '',
      note: r.Note || r.note || '',
      log_notes: Array.isArray(r.logs) ? r.logs.map(l => l.note).filter(Boolean).join(' | ') : (r.log_notes || '')
    }));

    const sampleList = (Array.isArray(sampleRows) ? sampleRows : []).map(r => ({
      source: 'sample',
      id: Number(r.id || 0),
      po_id: Number(r.purchase_order_id || 0),
      po_number: r.po_number || '',
      customer_id: Number(r.customer_id || 0),
      customer_name: r.customer_name || '',
      product_code: r.product_name || r.size || 'Mẫu',
      test_result: String(r.test_result || 'PENDING').toUpperCase(),
      test_date: String(r.start_datetime || r.test_date || '').slice(0,10),
      start_datetime: r.start_datetime || '',
      end_datetime: r.end_datetime || '',
      total_burn_time: r.total_burn_time || '',
      tester: r.tester || '',
      approver: r.approver || '',
      note: r.note || ''
    }));

    return [...burnList, ...sampleList];
  } catch(_){
    return [];
  }
}



function buildTrendLabels(daily){
  const wd = ['CN','T2','T3','T4','T5','T6','T7'];
  return (daily || []).map(x => {
    const d = new Date(`${x.date}T00:00:00`);
    const day = !isNaN(d.getTime()) ? wd[d.getDay()] : '';
    const short = formatVNDate(x.date).slice(0,5);
    return day ? `${short} · ${day}` : short;
  });
}

function dailyPassRates(daily){
  return (daily || []).map(x => {
    const t = Number(x.total) || ((Number(x.pass)||0)+(Number(x.fail)||0)+(Number(x.pending)||0)+(Number(x.burning)||0));
    const p = Number(x.pass) || 0;
    return t > 0 ? Math.round((p / t) * 1000) / 10 : null;
  });
}

function renderHomeTrend(daily){
  const wrap = document.getElementById('homeTrendWrap');
  const canvas = document.getElementById('homeTrendCanvas');
  if(!wrap || !canvas || typeof Chart === 'undefined') return;

  const hasData = (daily || []).some(x => {
    const t = Number(x.total) || ((Number(x.pass)||0)+(Number(x.fail)||0)+(Number(x.pending)||0)+(Number(x.burning)||0));
    return t > 0;
  });

  if(!hasData){
    wrap.classList.add('has-empty');
    let emptyEl = wrap.querySelector('.chart-empty-state');
    if(!emptyEl){ emptyEl = document.createElement('div'); emptyEl.className = 'chart-empty-state'; wrap.appendChild(emptyEl); }
    emptyEl.innerHTML = `<div class="ce-icon">📈</div><div class="ce-title">Chưa có dữ liệu xu hướng</div><div class="ce-desc">Biểu đồ đường sẽ hiển thị khi có test trong 7 ngày gần nhất</div>`;
    homeTrendInstance = safeDestroy(homeTrendInstance);
    destroyChartOn(canvas);
    return;
  }
  wrap.classList.remove('has-empty');
  wrap.querySelector('.chart-empty-state')?.remove();

  const labels = buildTrendLabels(daily);
  const totals = (daily || []).map(x => Number(x.total) || ((Number(x.pass)||0)+(Number(x.fail)||0)+(Number(x.pending)||0)+(Number(x.burning)||0)));
  const rates = dailyPassRates(daily);
  const passCounts = (daily || []).map(x => Number(x.pass) || 0);

  homeTrendInstance = safeDestroy(homeTrendInstance);
  destroyChartOn(canvas);

  const ctx = canvas.getContext('2d');
  // gradient under PASS rate line
  const grad = ctx.createLinearGradient(0, 0, 0, 240);
  grad.addColorStop(0, 'rgba(47,154,85,0.22)');
  grad.addColorStop(1, 'rgba(47,154,85,0.02)');

  window.homeTrendInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: tl('Tỷ lệ PASS (%)'),
          data: rates,
          yAxisID: 'yRate',
          borderColor: '#2F9A55',
          backgroundColor: grad,
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#fff',
          pointBorderColor: '#2F9A55',
          pointBorderWidth: 2,
          borderWidth: 2.5,
          spanGaps: true,
          order: 1
        },
        {
          label: tl('Tổng test'),
          data: totals,
          yAxisID: 'yCount',
          borderColor: '#2178D4',
          backgroundColor: 'rgba(33,120,212,0.08)',
          fill: false,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#2178D4',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          borderWidth: 2,
          borderDash: [5, 4],
          order: 2
        },
        {
          label: 'PASS',
          data: passCounts,
          yAxisID: 'yCount',
          borderColor: '#5CCB7E',
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#5CCB7E',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          borderWidth: 1.75,
          order: 3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 12, boxHeight: 3, borderRadius: 2, useBorderRadius: true, padding: 14, font: { size: 11, family: 'Inter, sans-serif', weight: '550' }, color: '#3C454D' }
        },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          titleFont: { size: 12, family: 'Inter, sans-serif' },
          bodyFont: { size: 12, family: 'IBM Plex Mono, monospace' },
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            label(ctx){
              const v = ctx.parsed.y;
              if(v == null) return ` ${ctx.dataset.label}: —`;
              if(ctx.dataset.yAxisID === 'yRate') return ` ${ctx.dataset.label}: ${v}%`;
              return ` ${ctx.dataset.label}: ${v}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 10, family: 'Inter, sans-serif', weight: '600' }, color: '#4A5763', maxRotation: 0 },
          border: { color: '#B8C4CE', width: 1.5 }
        },
        yRate: {
          type: 'linear',
          position: 'left',
          min: 0,
          max: 100,
          title: { display: true, text: tl('Tỷ lệ PASS %'), font: { size: 10, weight: '600' }, color: '#2F9A55' },
          ticks: { callback: v => v + '%', font: { size: 10, family: 'IBM Plex Mono, monospace' }, color: '#2F9A55', padding: 4 },
          grid: { color: '#E6ECF1' },
          border: { display: false }
        },
        yCount: {
          type: 'linear',
          position: 'right',
          beginAtZero: true,
          title: { display: true, text: 'Số test', font: { size: 10, weight: '600' }, color: '#2178D4' },
          ticks: { precision: 0, font: { size: 10, family: 'IBM Plex Mono, monospace' }, color: '#2178D4', padding: 4 },
          grid: { drawOnChartArea: false },
          border: { display: false }
        }
      }
    }
  });
}

function renderWeeklyTrend(daily){
  const wrap = document.getElementById('weeklyTrendWrap');
  const canvas = document.getElementById('weeklyTrendCanvas');
  if(!wrap || !canvas || typeof Chart === 'undefined') return;

  const hasData = (daily || []).some(x => Number(x.total) > 0);
  if(!hasData){
    wrap.classList.add('is-empty');
    let empty = wrap.querySelector('.weekly-empty-state');
    if(!empty){ empty = document.createElement('div'); empty.className = 'weekly-empty-state'; wrap.appendChild(empty); }
    empty.innerHTML = '<div class="we-icon">📈</div><div class="we-title">Chưa có dữ liệu xu hướng</div><div class="we-desc">Chọn khoảng thời gian có kết quả test để xem đường xu hướng.</div>';
    weeklyTrendInstance = safeDestroy(weeklyTrendInstance);
    destroyChartOn(canvas);
    return;
  }
  wrap.classList.remove('is-empty');
  wrap.querySelector('.weekly-empty-state')?.remove();

  const labels = buildTrendLabels(daily);
  const totals = (daily || []).map(x => Number(x.total) || 0);
  const rates = dailyPassRates(daily);
  const failCounts = (daily || []).map(x => Number(x.fail) || 0);

  weeklyTrendInstance = safeDestroy(weeklyTrendInstance);
  destroyChartOn(canvas);

  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 260);
  grad.addColorStop(0, 'rgba(47,154,85,0.20)');
  grad.addColorStop(1, 'rgba(47,154,85,0.02)');

  window.weeklyTrendInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: tl('Tỷ lệ PASS (%)'),
          data: rates,
          yAxisID: 'yRate',
          borderColor: '#2F9A55',
          backgroundColor: grad,
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#fff',
          pointBorderColor: '#2F9A55',
          pointBorderWidth: 2,
          borderWidth: 2.5,
          spanGaps: true
        },
        {
          label: tl('Tổng test'),
          data: totals,
          yAxisID: 'yCount',
          borderColor: '#2178D4',
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#2178D4',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          borderWidth: 2,
          borderDash: [5, 4]
        },
        {
          label: 'FAIL',
          data: failCounts,
          yAxisID: 'yCount',
          borderColor: '#D93A34',
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#D93A34',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          borderWidth: 1.75
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 12, boxHeight: 3, borderRadius: 2, useBorderRadius: true, padding: 16, font: { size: 12, family: 'Inter, sans-serif', weight: '550' }, color: '#3C454D' }
        },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          titleFont: { size: 12, family: 'Inter, sans-serif' },
          bodyFont: { size: 12, family: 'IBM Plex Mono, monospace' },
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            label(ctx){
              const v = ctx.parsed.y;
              if(v == null) return ` ${ctx.dataset.label}: —`;
              if(ctx.dataset.yAxisID === 'yRate') return ` ${ctx.dataset.label}: ${v}%`;
              return ` ${ctx.dataset.label}: ${v}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 10.5, family: 'Inter, sans-serif', weight: '600' }, color: '#4A5763', maxRotation: 0, autoSkip: true },
          border: { color: '#B8C4CE', width: 1.5 }
        },
        yRate: {
          type: 'linear',
          position: 'left',
          min: 0,
          max: 100,
          title: { display: true, text: tl('Tỷ lệ PASS %'), font: { size: 11, weight: '600' }, color: '#2F9A55' },
          ticks: { callback: v => v + '%', font: { size: 10, family: 'IBM Plex Mono, monospace' }, color: '#2F9A55' },
          grid: { color: '#E6ECF1' },
          border: { display: false }
        },
        yCount: {
          type: 'linear',
          position: 'right',
          beginAtZero: true,
          title: { display: true, text: tl('Số lượng'), font: { size: 11, weight: '600' }, color: '#2178D4' },
          ticks: { precision: 0, font: { size: 10, family: 'IBM Plex Mono, monospace' }, color: '#2178D4' },
          grid: { drawOnChartArea: false },
          border: { display: false }
        }
      }
    }
  });
}

async function loadHomeDashboard(){
  if(homeDashboardLoading) return; homeDashboardLoading = true;
  try{
    const end = new Date(), start = new Date(end); start.setDate(end.getDate() - 6);
    const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const from = iso(start), to = iso(end);

    const [allTests, pos, prodRes] = await Promise.all([
      fetchAllTestsNormalized(),
      fetch(`${API}/pos`).then(r => r.json()).catch(() => []),
      fetch(`${API}/products`).then(r => r.json()).catch(() => [])
    ]);

    // Tính KPI trên toàn bộ
    const total = allTests.length;
    const pass = allTests.filter(t => t.test_result === 'PASS').length;
    const fail = allTests.filter(t => t.test_result === 'FAIL').length;
    const pending = allTests.filter(t => t.test_result === 'PENDING').length;
    const burning = allTests.filter(t => t.test_result === 'BURNING').length;

    // Chỉ hiển thị trạng thái rỗng khi chưa có test nào. Giá trị FAIL/PASS/Pending = 0
    // vẫn là số liệu hợp lệ và cần hiển thị 0 thay vì biểu tượng trạng thái rỗng.
    const setKpi = (id, val) => { const el = document.getElementById(id); if(!el) return; el.textContent = val; const card = el.closest('.home-kpi'); if(card) card.classList.toggle('is-empty', total === 0); };
    setKpi('homeTotal', total); setKpi('homePass', pass); setKpi('homeFail', fail); setKpi('homePending', pending); setKpi('homeBurning', burning);
    document.getElementById('homePassRate').textContent = `Tỷ lệ: ${homePct(pass, total)}`;
    document.getElementById('homeFailRate').textContent = `Tỷ lệ: ${homePct(fail, total)}`;
    document.getElementById('homePendingRate').textContent = `Tỷ lệ: ${homePct(pending, total)}`;
    document.getElementById('homeBurningRate').textContent = `Tỷ lệ: ${homePct(burning, total)}`;
    document.getElementById('homeTotalSub').textContent = `${pos.length || 0} PO đang quản lý`;
    document.getElementById('homeDateLabel').textContent = `Tình hình hệ thống · ${formatVNDate(from)} — ${formatVNDate(to)}`;
    document.getElementById('homeChartRange').textContent = `${formatVNDate(from)} — ${formatVNDate(to)}`;
    renderKpiProgress(total, pass, fail, pending, burning);

    const syncEl = document.getElementById('homeLastSync');
    if(syncEl){ const now = new Date(); const pad = n => String(n).padStart(2,'0'); syncEl.textContent = `Cập nhật lúc ${pad(now.getHours())}:${pad(now.getMinutes())} · ${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()}`; }

    // Lọc 7 ngày + tính daily
    const fromT = `${from}T00:00:00`;
    const toT = `${to}T23:59:59`;
    const recent7d = allTests.filter(t => {
      const d = String(t.test_date || '').slice(0,10);
      return d >= from && d <= to;
    });

    // Tính daily
    const dayMap = {};
    for(let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)){
      const isoD = iso(d);
      dayMap[isoD] = { date: isoD, total: 0, pass: 0, fail: 0, pending: 0, burning: 0 };
    }
    recent7d.forEach(t => {
      const d = t.test_date;
      if(!d) return;
      if(!dayMap[d]) dayMap[d] = { date: d, total: 0, pass: 0, fail: 0, pending: 0, burning: 0 };
      const x = dayMap[d];
      x.total++;
      if(t.test_result === 'PASS') x.pass++;
      else if(t.test_result === 'FAIL') x.fail++;
      else if(t.test_result === 'BURNING') x.burning++;
      else x.pending++;
    });
    const daily = Object.values(dayMap).sort((a,b) => a.date.localeCompare(b.date));

    // Mini strip
    document.getElementById('mini7dTotal').textContent = recent7d.length;
    document.getElementById('miniPoCount').textContent = pos.length || 0;
    document.getElementById('miniProdCount').textContent = Array.isArray(prodRes) ? prodRes.length : 0;
    document.getElementById('miniPassRate').textContent = total ? `${((pass/total)*100).toFixed(0)}%` : '0%';

    // Chart
    const chartWrap = document.getElementById('homeChartWrap');
    if(total === 0){
      chartWrap.classList.add('has-empty');
      let emptyEl = chartWrap.querySelector('.chart-empty-state');
      if(!emptyEl){ emptyEl = document.createElement('div'); emptyEl.className = 'chart-empty-state'; chartWrap.appendChild(emptyEl); }
      emptyEl.innerHTML = `<div class="ce-icon">📊</div><div class="ce-title">Chưa có dữ liệu test</div><div class="ce-desc">Hãy nhập hoặc import dữ liệu để xem biểu đồ</div><a class="ce-cta" href="#" onclick="switchView('tests');return false">＋ Nhập test đầu tiên</a>`;
      homeChartInstance = safeDestroy(homeChartInstance);
      destroyChartOn('homeChartCanvas');
    } else {
      chartWrap.classList.remove('has-empty');
      const emptyEl = chartWrap.querySelector('.chart-empty-state'); if(emptyEl) emptyEl.remove();
      renderHomeChart(daily);
    }
    renderHomeDonut(total, pass, fail, pending, burning);
    renderHomeTrend(daily);
    const trendRangeEl = document.getElementById('homeTrendRange');
    if(trendRangeEl){
      const has7 = daily.some(x => (Number(x.total)||0) > 0 || (Number(x.pass)||0)+(Number(x.fail)||0)+(Number(x.pending)||0)+(Number(x.burning)||0) > 0);
      trendRangeEl.textContent = has7 ? 'Tỷ lệ PASS & số lượng test theo ngày' : 'Chưa có dữ liệu 7 ngày gần nhất';
    }

    // Test gần đây (8 mới nhất)
    const recentBody = document.getElementById('homeRecentBody');
    const sorted = [...allTests].sort((a,b) => {
      const da = a.start_datetime || a.test_date || '';
      const db = b.start_datetime || b.test_date || '';
      return String(db).localeCompare(String(da));
    });
    if(sorted.length === 0){
      recentBody.innerHTML = `<tr><td colspan="7"><div class="table-empty-state"><div class="te-icon">📋</div><div class="te-title">Chưa có bản ghi test nào</div><div class="te-desc">Bắt đầu bằng cách nhập kết quả test</div></div></td></tr>`;
    } else {
      const recent = sorted.slice(0, 8);
      recentBody.innerHTML = recent.map(r => {
        const badge = r.source === 'sample'
          ? '<span class="src-badge sample">🕯️ Mẫu</span>'
          : '<span class="src-badge burn">🔥 Đốt</span>';
        const link = r.source === 'sample'
          ? `onclick="openSamplePhotoViewer(${r.id});return false"`
          : `onclick="editRow(${r.id});return false"`;
        return `<tr>
          <td>${homeEscape(formatVNDate(r.test_date))}</td>
          <td>${homeEscape(r.po_number || '—')}</td>
          <td class="left">
            <span class="home-link-wrap">
              <a class="home-link home-recent-link" href="#" data-id="${r.id}" data-source="${r.source || 'burn'}" ${link}>${homeEscape(r.product_code || '—')}</a>
              <span class="home-link-thumb"><img src="" data-home-preview="${r.id}" alt="Preview ${homeEscape(r.product_code || 'mã hàng')}" onerror="this.parentElement.style.display='none'"></span>
            </span>
          </td>
          <td class="left">${homeEscape(r.customer_name || '—')}</td>
          <td class="mono">${homeEscape(r.total_burn_time || '—')}</td>
          <td>${badge}</td>
          <td>${homeStatus(r.test_result)}</td>
        </tr>`;
      }).join('');
    }

    // Tổng quan theo PO
    const poMap = {};
    allTests.forEach(r => {
      const id = r.po_id || 0;
      const name = r.po_number || `PO #${id}`;
      if(!poMap[id]) poMap[id] = { name, total:0, pass:0, fail:0, pending:0, burning:0, last:'' };
      const x = poMap[id]; x.total++;
      if(r.test_result === 'PASS') x.pass++; else if(r.test_result === 'FAIL') x.fail++; else if(r.test_result === 'BURNING') x.burning++; else x.pending++;
      if(String(r.test_date) > String(x.last)) x.last = r.test_date;
    });
    const poRows = Object.values(poMap).sort((a,b) => String(b.last).localeCompare(String(a.last))).slice(0, 10);
    document.getElementById('homePoBody').innerHTML = poRows.length
      ? poRows.map(x => `<tr><td class="left"><b>${homeEscape(x.name)}</b></td><td>${x.total}</td><td style="color:#329b58;font-weight:600">${x.pass}</td><td style="color:#e33f3c;font-weight:600">${x.fail}</td><td>${homePct(x.pass,x.total)}</td></tr>`).join('')
      : `<tr><td colspan="5"><div class="table-empty-state" style="padding:22px"><div class="te-icon" style="font-size:28px">📦</div><div class="te-desc">Chưa có PO nào có test</div></div></td></tr>`;

    // Alerts
    const alerts = [];
    if(pending) alerts.push(`<div class="home-alert warn"><div class="aicon">◷</div><div><b>${pending} test đang Pending</b><span>Cần hoàn thành và cập nhật kết quả.</span></div></div>`);
    if(fail) alerts.push(`<div class="home-alert fail"><div class="aicon">✕</div><div><b>${fail} test Không đạt</b><span>Kiểm tra nguyên nhân và xử lý CAPA nếu cần.</span></div></div>`);
    if(!pending && !fail && total > 0) alerts.push(`<div class="home-alert info"><div class="aicon">✓</div><div><b>Không có cảnh báo tồn đọng</b><span>Tất cả kết quả hiện tại đang được kiểm soát.</span></div></div>`);
    if(total === 0) alerts.push(`<div class="home-alert info"><div class="aicon">i</div><div><b>Chưa có dữ liệu test</b><span>Hãy nhập hoặc import dữ liệu để bắt đầu.</span></div></div>`);
    const alertBox = document.getElementById('homeAlerts');
    if(alertBox) alertBox.innerHTML = alerts.join('');
  }catch(err){
    console.error('Home dashboard:', err);
    const errBox = document.getElementById('homeAlerts');
    if(errBox) errBox.innerHTML = `<div class="home-alert fail"><div class="aicon">!</div><div><b>Không tải được Dashboard</b><span>${homeEscape(err.message)}</span></div></div>`;
    const syncEl = document.getElementById('homeLastSync');
    if(syncEl) syncEl.textContent = 'Không tải được Dashboard: ' + (err && err.message ? err.message : 'lỗi không xác định');
  } finally { homeDashboardLoading = false; }
} 	

// ==================== PHOTOS ====================
function syncPhotoSearchClear(){
  const input = document.getElementById('photoSearchInput');
  const clearBtn = document.getElementById('photoSearchClear');
  if(!input || !clearBtn) return;
  const hasValue = (input.value || '').trim().length > 0;
  clearBtn.disabled = !hasValue;
}

const PHOTO_GALLERY_PAGE_SIZE = 20;
let photoGalleryRows = [];
let photoGalleryPage = readSavedPage('photo-gallery');

function clearPhotoSearch(){
  const input = document.getElementById('photoSearchInput');
  if(!input) return;
  input.value = '';
  syncPhotoSearchClear();
  loadPhotoGallery(true);
  input.focus();
}

function renderPhotoGallery(){
  const box = document.getElementById('photoGallery');
  const pageInfo = document.getElementById('photoGalleryPageInfo');
  const pagination = document.getElementById('photoGalleryPagination');
  const data = photoGalleryRows;
  const totalPages = Math.max(1, Math.ceil(data.length / PHOTO_GALLERY_PAGE_SIZE));
  photoGalleryPage = Math.min(Math.max(1, photoGalleryPage), totalPages);
  savePage('photo-gallery', photoGalleryPage);
  const start = (photoGalleryPage - 1) * PHOTO_GALLERY_PAGE_SIZE;
  const pageRows = data.slice(start, start + PHOTO_GALLERY_PAGE_SIZE);

  if(!data.length){
    box.innerHTML = '<div class="module-empty">Không tìm thấy test có ảnh phù hợp.</div>';
  }else{
    box.innerHTML = pageRows.map(r => {
      const pics = getPhotoSlots(r).filter(slot => r[slot]);
      const latest = r[pics[pics.length - 1]];
      const code = homeEscape(r.Product_Code || r.product_code || '—');
      const result = String(r.Test_result || r.test_result || 'PENDING').toUpperCase();
      const cls = result === 'PASS' ? 'pass' : result === 'FAIL' ? 'fail' : result === 'BURNING' ? 'burning' : 'pending';
      const label = cls === 'burning' ? tl('🔥 BURNING') : cls === 'pending' ? 'PENDING' : cls.toUpperCase();

      return `<div class="photo-card" onclick="openImageModal(${Number(r.Id||r.id)})">
        <div class="photo-thumb">
          <img src="${homeEscape(latest)}" loading="lazy" alt="${code}"
               onerror="this.style.display='none';this.parentElement.innerHTML='<div class=photo-placeholder>▧</div>'">
        </div>
        <div class="photo-meta">
          <div class="photo-meta-info">
            <b>${code}</b>
            <span>PO: ${homeEscape(r.po_number||r.PO_Name||'—')}</span>
            <span>${homeEscape(r.customer_name||r.Cus_Name||'—')} · <span class="photo-count">${pics.length} ảnh</span></span>
          </div>
          <span class="photo-status-badge ${cls}">${label}</span>
        </div>
      </div>`;
    }).join('');
  }

  pageInfo.textContent = data.length
    ? `Hiển thị ${start + 1}–${Math.min(start + PHOTO_GALLERY_PAGE_SIZE, data.length)} / ${data.length} test`
    : '0 test';

  const button = (label, page, title, disabled = false, className = 'icon-btn') =>
    `<button type="button" class="${className}" data-page="${page}" title="${title}" aria-label="${title}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  let pageButtons = '';
  const addPage = page => {
    pageButtons += button(page, page, `Trang ${page}`, false, `icon-btn photo-page-number${page === photoGalleryPage ? ' active' : ''}`);
  };
  const addGap = () => { pageButtons += '<span class="photo-page-gap" aria-hidden="true">…</span>'; };

  if(totalPages <= 5){
    for(let page = 1; page <= totalPages; page++) addPage(page);
  }else if(photoGalleryPage <= 3){
    for(let page = 1; page <= 4; page++) addPage(page);
    addGap();
    addPage(totalPages);
  }else if(photoGalleryPage >= totalPages - 2){
    addPage(1);
    addGap();
    for(let page = totalPages - 3; page <= totalPages; page++) addPage(page);
  }else{
    addPage(1);
    addGap();
    for(let page = photoGalleryPage - 1; page <= photoGalleryPage + 1; page++) addPage(page);
    addGap();
    addPage(totalPages);
  }

  pagination.innerHTML =
    button('|&lt;', 1, 'Trang đầu', photoGalleryPage <= 1) +
    button('&lt;', photoGalleryPage - 1, 'Trang trước', photoGalleryPage <= 1) +
    pageButtons +
    button('&gt;', photoGalleryPage + 1, 'Trang sau', photoGalleryPage >= totalPages) +
    button('&gt;|', totalPages, 'Trang cuối', photoGalleryPage >= totalPages);
}

function goToPhotoGalleryPage(page){
  if(!Number.isInteger(page)) return;
  const totalPages = Math.max(1, Math.ceil(photoGalleryRows.length / PHOTO_GALLERY_PAGE_SIZE));
  if(page < 1 || page > totalPages || page === photoGalleryPage) return;
  photoGalleryPage = page;
  savePage('photo-gallery', photoGalleryPage);
  renderPhotoGallery();
}

document.getElementById('photoGalleryPagination')?.addEventListener('click', event => {
  const button = event.target.closest('button[data-page]');
  if(button && !button.disabled) goToPhotoGalleryPage(Number(button.dataset.page));
});

async function loadPhotoGallery(resetPage = false){
  const box = document.getElementById('photoGallery'); box.innerHTML = '<div class="module-empty">Đang tải...</div>';
  try{
    const rows = await fetch(`${API}/burn-tests`).then(r => r.json());
    const searchText = (document.getElementById('photoSearchInput')?.value || '').trim().toLowerCase();

    const data = (Array.isArray(rows) ? rows : []).filter(r => {
      const photos = getPhotoSlots(r).filter(slot => r[slot]);
      if(!photos.length) return false;
      const haystack = [
        r.po_number || r.PO_Name || '',
        r.product_code || r.Product_Code || '',
        r.customer_name || r.Cus_Name || '',
        r.Test_result || r.test_result || '',
        r.Total_Burn_Time || '',
        r.Temperature || ''
      ].join(' ').toLowerCase();
      return !searchText || haystack.includes(searchText);
    });

    photoGalleryRows = data;
    if(resetPage) photoGalleryPage = 1;
    document.getElementById('photoGalleryCount').textContent = `${data.length} test có ảnh`;
    renderPhotoGallery();
  }catch(e){
    box.innerHTML = `<div class="module-empty">Không tải được gallery: ${homeEscape(e.message)}</div>`;
    photoGalleryRows = [];
    document.getElementById('photoGalleryPageInfo').textContent = '0 test';
    document.getElementById('photoGalleryPagination').innerHTML = '';
  }
}

let photoCaptureRows = [];
let photoCaptureSelectedId = null;
let photoCaptureBusy = false;
const photoCaptureProductsByPo = new Map();

async function loadPhotoCaptureTests(selectedId = photoCaptureSelectedId){
  const list = document.getElementById('photoCaptureTestCards');
  if(list && !list.querySelector('[data-photo-capture-id]') && !photoCaptureRows.length){
    list.innerHTML = '<div class="module-empty">Đang tải danh sách test…</div>';
  }
  try{
    const [pendingResponse, burningResponse] = await Promise.all([
      fetch(`${API}/burn-tests?result=PENDING`, { cache: 'no-store' }),
      fetch(`${API}/burn-tests?result=BURNING`, { cache: 'no-store' })
    ]);
    const [pendingRows, burningRows] = await Promise.all([pendingResponse.json(), burningResponse.json()]);
    if(!pendingResponse.ok) throw new Error(pendingRows.error || 'Không tải được danh sách Burn Test Pending');
    if(!burningResponse.ok) throw new Error(burningRows.error || 'Không tải được danh sách Burn Test đang đốt');
    photoCaptureRows = [...(Array.isArray(pendingRows) ? pendingRows : []), ...(Array.isArray(burningRows) ? burningRows : [])]
      .sort((a, b) => String(b.Test_date || b.test_date || '').localeCompare(String(a.Test_date || a.test_date || ''))
        || Number(b.Id || b.id || 0) - Number(a.Id || a.id || 0));
    const stillExists = photoCaptureRows.some(row => Number(row.Id || row.id) === Number(selectedId));
    photoCaptureSelectedId = stillExists ? Number(selectedId) : null;
    renderPhotoCaptureTests();
    updatePhotoCaptureTestImage(
      photoCaptureRows.find(row => Number(row.Id || row.id) === Number(photoCaptureSelectedId))
    );
  }catch(err){
    if(list && !list.querySelector('[data-photo-capture-id]')){
      list.innerHTML = `<div class="module-empty">Không tải được danh sách test: ${homeEscape(err.message)}</div>`;
    }
    throw err;
  }
}

function getPhotoCaptureRows(){
  const search = (document.getElementById('photoCaptureSearch')?.value || '').trim().toLowerCase();
  return photoCaptureRows.filter(row => {
    const haystack = [
      row.po_number || row.PO_Name || '',
      row.product_code || row.Product_Code || '',
      row.customer_name || row.Cus_Name || '',
      row.test_date || row.Test_date || '',
      row.result || row.Test_result || ''
    ].join(' ').toLowerCase();
    return !search || haystack.includes(search);
  });
}

function syncPhotoCaptureSearchClear(){
  const input = document.getElementById('photoCaptureSearch');
  const clearButton = document.getElementById('photoCaptureSearchClear');
  if(input && clearButton) clearButton.disabled = !(input.value || '').trim();
}

function clearPhotoCaptureSearch(){
  const input = document.getElementById('photoCaptureSearch');
  if(!input) return;
  input.value = '';
  syncPhotoCaptureSearchClear();
  renderPhotoCaptureTests();
  input.focus();
}

function renderPhotoCaptureTests(){
  const wrap = document.getElementById('photoCaptureTestCards');
  if(!wrap) return;
  const scrollTop = wrap.scrollTop;
  const rows = getPhotoCaptureRows();
  const count = document.getElementById('photoCaptureCount');
  const listCount = document.getElementById('photoCaptureListCount');
  if(count) count.textContent = `${rows.length} lần test`;
  if(listCount) listCount.textContent = `${rows.length} test`;
  if(!rows.length){
    wrap.innerHTML = '<div class="module-empty">Không tìm thấy lần test phù hợp.</div>';
    wrap.scrollTop = scrollTop;
    updatePhotoCaptureControls();
    return;
  }
  wrap.innerHTML = rows.map(row => {
    const id = Number(row.Id || row.id);
    const photos = Array.isArray(row.photos) ? row.photos : [];
    const latest = photos[photos.length - 1];
    const thumbUrl = latest?.file_url || row['PIC_5'] || row['PIC_4'] || row['PIC_3'] || row['PIC_2'] || row['PIC_1']
      || row.product_image_url || row.image_url;
    const thumb = thumbUrl
      ? `<img src="${homeEscape(thumbUrl)}" alt="Ảnh ${homeEscape(row.Product_Code || row.product_code || '')}" loading="lazy">`
      : 'Chưa có ảnh';
    const code = row.Product_Code || row.product_code || '—';
    const po = row.po_number || row.PO_Name || '—';
    const date = row.Test_date || row.test_date || '—';
    const status = String(row.Test_result || row.test_result || row.result || 'PENDING').toUpperCase();
    const result = status === 'BURNING' ? tl('🔥 BURNING') : status;
    const totalPhotos = Number(row.photo_count || photos.length || 0);
    return `<div class="customer-check-code-card${id === photoCaptureSelectedId ? ' selected' : ''}" data-photo-capture-id="${id}" tabindex="0" role="button" aria-pressed="${id === photoCaptureSelectedId}">
      <div class="customer-check-code-thumb">${thumb}</div>
      <div class="customer-check-code-meta">
        <div class="photo-capture-card-meta-head"><b class="photo-capture-card-code">${homeEscape(code)}</b><button type="button" class="btn btn-ghost photo-capture-card-camera" data-photo-capture-camera="${id}" aria-label="Chụp ảnh ${homeEscape(code)}" title="Chụp ảnh liên tiếp">📷 Chụp</button></div>
        <small>PO: ${homeEscape(po)}<br>${homeEscape(date)} · ${totalPhotos} ảnh · ${homeEscape(result)}</small>
      </div>
    </div>`;
  }).join('');
  wrap.querySelectorAll('[data-photo-capture-id]').forEach(card => {
    const select = () => selectPhotoCaptureTest(Number(card.dataset.photoCaptureId));
    card.addEventListener('click', select);
    card.addEventListener('keydown', event => {
      if(event.key === 'Enter' || event.key === ' '){ event.preventDefault(); select(); }
    });
  });
  wrap.querySelectorAll('[data-photo-capture-camera]').forEach(button => {
    button.addEventListener('click', event => {
      event.stopPropagation();
      try{
        openPhotoCaptureCamera(Number(button.dataset.photoCaptureCamera));
      }catch(err){
        alert(err.message);
      }
    });
  });
  wrap.scrollTop = scrollTop;
  updatePhotoCaptureControls();
}

function selectPhotoCaptureTest(id){
  if(photoCaptureBusy) return;
  const row = photoCaptureRows.find(item => Number(item.Id || item.id) === Number(id));
  if(!row) return;
  photoCaptureSelectedId = Number(id);
  document.getElementById('photoCaptureUploadStatus').textContent = 'Sẵn sàng chụp hoặc chọn ảnh';
  updatePhotoCaptureTestImage(row);
  renderPhotoCaptureTests();
}

function updatePhotoCaptureTestImage(row){
  const selectedLabel = document.getElementById('photoCaptureSelectedLabel');
  if(selectedLabel){
    const code = row?.Product_Code || row?.product_code || '—';
    const po = row?.po_number || row?.PO_Name || '—';
    selectedLabel.textContent = row ? `${code} · ${po}` : 'Chọn lần test ở danh sách bên trên';
  }
  const gallery = document.getElementById('photoCaptureTestGallery');
  if(!gallery) return;
  const photos = Array.isArray(row?.photos)
    ? row.photos
      .map(photo => ({ slot: Number(photo.slot), url: photo.file_url || photo.url || photo.image_url || '' }))
      .filter(photo => photo.url)
      .sort((a, b) => a.slot - b.slot)
    : [];
  if(!photos.length){
    photos.push(...Object.keys(row || {})
      .map(key => {
        const match = key.toUpperCase().match(/^PIC[_-]?(\d+)$/);
        return match ? { slot: Number(match[1]), url: row[key] } : null;
      })
      .filter(photo => photo?.url)
      .sort((a, b) => a.slot - b.slot));
  }
  window._photoCaptureViewerPhotos = photos.map(photo => photo.url);
  gallery.replaceChildren();
  gallery.hidden = photos.length === 0;
  photos.forEach(photo => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'photo-capture-test-thumb';
    button.title = `Xem ảnh PIC_${photo.slot}`;
    const image = document.createElement('img');
    image.src = photo.url;
    image.alt = `Ảnh test đốt PIC_${photo.slot}`;
    image.loading = 'lazy';
    image.onerror = () => { button.remove(); };
    const label = document.createElement('span');
    label.textContent = `Ảnh ${photo.slot}`;
    button.append(image, label);
    button.addEventListener('click', event => {
      event.stopPropagation();
      loadPhotoCaptureStampDetails(row)
        .then(() => openLightbox(photo.url, 'photo-capture'))
        .catch(err => alert(`Không tải được thông tin đóng dấu: ${err.message}`));
    });
    gallery.appendChild(button);
  });
}

function updatePhotoCaptureControls(){
  const button = document.getElementById('photoCaptureButton');
  if(button) button.disabled = !photoCaptureSelectedId || photoCaptureBusy;
  const updateResultButton = document.getElementById('photoCaptureUpdateResultBtn');
  if(updateResultButton){
    updateResultButton.hidden = !photoCaptureSelectedId;
    updateResultButton.disabled = !photoCaptureSelectedId || photoCaptureBusy;
  }
}

document.getElementById('photoCaptureUpdateResultBtn').addEventListener('click', event => {
  event.stopPropagation();
  const row = photoCaptureRows.find(item => Number(item.Id || item.id) === Number(photoCaptureSelectedId));
  if(!row || photoCaptureBusy) return;
  const currentResult = String(row.Test_result || row.test_result || row.result || 'PENDING').toUpperCase();
  openQuickResult(Number(row.Id || row.id), currentResult, event.currentTarget, 'test');
});

async function loadPhotoCaptureStampDetails(row){
  if(!row || (row.Weight != null && row.Weight !== '')) return;
  const poId = row.PO_Id || row.purchase_order_id;
  const productCode = String(row.Product_Code || row.product_code || '').trim().toUpperCase();
  if(!poId || !productCode) return;
  let productsPromise = photoCaptureProductsByPo.get(String(poId));
  if(!productsPromise){
    productsPromise = fetch(`${API}/products?order_id=${encodeURIComponent(poId)}`, { cache:'no-store' })
      .then(async response => {
        const products = await response.json();
        if(!response.ok) throw new Error(products.error || 'Không tải được thông tin sản phẩm');
        if(!Array.isArray(products)) throw new Error('Dữ liệu sản phẩm không hợp lệ');
        return products;
      })
      .catch(err => {
        photoCaptureProductsByPo.delete(String(poId));
        throw err;
      });
    photoCaptureProductsByPo.set(String(poId), productsPromise);
  }
  const products = await productsPromise;
  const product = products.find(item =>
    String(item.Product_Code || item.product_code || '').trim().toUpperCase() === productCode
  );
  if(!product) return;
  row.Weight = product.Weight ?? product.weight ?? row.Weight;
  row.Diameter = product.Diameter ?? product.diameter_mm ?? row.Diameter;
  row.Height = product.Height ?? product.height_mm ?? row.Height;
  row.Color = row.Color || product.Color || product.color;
  row.Wick = row.Wick || product.Wick || product.wick;
  row.Frag = row.Frag || product.Fragrance || product.fragrance;
}

const photoCaptureDropzone = document.querySelector('.photo-capture-upload-card');
if(photoCaptureDropzone){
  let dragDepth = 0;
  photoCaptureDropzone.addEventListener('dragenter', event => {
    event.preventDefault();
    dragDepth++;
    photoCaptureDropzone.classList.add('drag-over');
  });
  photoCaptureDropzone.addEventListener('dragover', event => {
    event.preventDefault();
    if(event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });
  photoCaptureDropzone.addEventListener('dragleave', event => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if(!dragDepth) photoCaptureDropzone.classList.remove('drag-over');
  });
  photoCaptureDropzone.addEventListener('drop', event => {
    event.preventDefault();
    dragDepth = 0;
    photoCaptureDropzone.classList.remove('drag-over');
    const files = Array.from(event.dataTransfer?.files || []);
    const images = files.filter(file => file.type.startsWith('image/'));
    if(!images.length){
      document.getElementById('photoCaptureUploadStatus').textContent = 'Vui lòng thả file ảnh.';
      return;
    }
    uploadSelectedBurnTestPhoto(images).catch(err => alert(err.message));
  });
}

function getAvailablePhotoCaptureSlots(row, count){
  const occupiedSlots = new Set(
    getPhotoSlots(row)
      .filter(slot => row[slot])
      .map(slot => Number(String(slot).match(/\d+$/)?.[0]))
  );
  const availableSlots = [];
  for(let slot = 1; slot <= 99 && availableSlots.length < count; slot++){
    if(occupiedSlots.has(slot)) continue;
    availableSlots.push(slot);
    occupiedSlots.add(slot);
  }
  return availableSlots;
}

function openPhotoCaptureCamera(id){
  if(photoCaptureBusy) return;
  const row = photoCaptureRows.find(item => Number(item.Id || item.id) === Number(id));
  if(!row) throw new Error('Không tìm thấy lần test cần chụp ảnh.');
  const [slotNumber] = getAvailablePhotoCaptureSlots(row, 1);
  if(!slotNumber) throw new Error('Đã đạt giới hạn 99 ảnh cho lần test này.');
  selectPhotoCaptureTest(id);
  openCamera(Number(row.Id || row.id), `PIC_${slotNumber}`, 'burn', 'photo-capture');
}

async function uploadSelectedBurnTestPhoto(files){
  const images = Array.from(files || []).filter(file => file.type.startsWith('image/'));
  if(!images.length) return;
  const row = photoCaptureRows.find(item => Number(item.Id || item.id) === Number(photoCaptureSelectedId));
  if(!row) throw new Error('Vui lòng chọn lần test trước khi chụp ảnh.');
  if(photoCaptureBusy) return;
  const slotNumbers = getAvailablePhotoCaptureSlots(row, images.length);
  if(slotNumbers.length < images.length) throw new Error('Đã đạt giới hạn 99 ảnh cho lần test này.');
  photoCaptureBusy = true;
  const button = document.getElementById('photoCaptureButton');
  const status = document.getElementById('photoCaptureUploadStatus');
  if(button) button.disabled = true;
  renderPhotoCaptureTests();
  let savedCount = 0;
  try{
    for(let index = 0; index < images.length; index++){
      const slot = `PIC_${slotNumbers[index]}`;
      status.textContent = `Đang lưu ảnh ${index + 1}/${images.length} (${slot}) cho ${row.Product_Code || row.product_code}…`;
      const saved = await uploadImageToSlot(Number(row.Id || row.id), slot, images[index], null, false);
      if(!saved){
        await loadPhotoCaptureTests(Number(row.Id || row.id));
        status.textContent = `Đã lưu ${savedCount}/${images.length} ảnh. Không lưu được ${slot}.`;
        return;
      }
      savedCount++;
    }
    await loadPhotoCaptureTests(Number(row.Id || row.id));
    const savedRow = photoCaptureRows.find(item => Number(item.Id || item.id) === Number(photoCaptureSelectedId));
    status.textContent = `Đã lưu ${savedCount} ảnh cho ${savedRow?.Product_Code || row.Product_Code || row.product_code}`;
  }catch(err){
    status.textContent = `Đã lưu ${savedCount}/${images.length} ảnh. Lưu ảnh thất bại: ${err.message}`;
    throw err;
  }finally{
    photoCaptureBusy = false;
    updatePhotoCaptureControls();
    renderPhotoCaptureTests();
  }
}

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

// ==================== SETTINGS ====================
let settingsCache = {}, standardsCache = [], unitsCache = [];
const settingIds = ['company','factory','address','email','phone','qc_manager','burn_duration','log_interval','weight_unit','temp_unit','flame_unit','photo_max','upload_dir','photo_width','photo_quality','photo_compress','report_photos','report_title','report_footer','report_prepared','report_approved','report_chart','report_signature'];
function fmtBytes(n){ n = Number(n)||0; if(n<1024) return n+' B'; if(n<1048576) return (n/1024).toFixed(1)+' KB'; if(n<1073741824) return (n/1048576).toFixed(1)+' MB'; return (n/1073741824).toFixed(2)+' GB'; }
function switchSettingsSection(section){
  document.querySelectorAll('#settingsNav button').forEach(btn => btn.classList.toggle('active', btn.dataset.section === section));
  document.querySelectorAll('#view-settings .settings-panel').forEach(panel => panel.classList.toggle('active', panel.dataset.settingsSection === section));
  if(section === 'users') loadUsers();
  window.scrollTo({ top:0, behavior:'smooth' });
}
async function loadSettings(){
  try{
    const d = await fetch(`${API}/settings`).then(r => r.json());
    settingsCache = d.settings || {};
    showReportLogo(settingsCache.report_logo_path ? '/uploads/system/report-logo.' + (String(settingsCache.report_logo_path).split('.').pop()) : '');
    settingIds.forEach(k => { const el = document.getElementById('set_'+k); if(el) el.value = settingsCache[k] ?? el.value ?? ''; });
    document.getElementById('dbPathLabel').textContent = d.database?.path || '—';
    document.getElementById('dbSizeLabel').textContent = fmtBytes(d.database?.size);
    document.getElementById('uploadSizeLabel').textContent = fmtBytes(d.database?.uploadSize);
    document.getElementById('backupCountLabel').textContent = d.backup?.count ?? '—';
    document.getElementById('backupKeepLabel').textContent = d.backup?.keep ?? '—';
    await loadUnits(); await loadStandards(); await loadAuditLogs(); await loadBackupList(); await checkDatabase(true);
  }catch(e){ console.error(e); }
}
function collectSettings(){ const out = {}; settingIds.forEach(k => { const el = document.getElementById('set_'+k); if(el) out[k] = el.value; }); return out; }
async function saveAppSettings(){ try{ const r = await fetch(`${API}/settings`, { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ settings: collectSettings() }) }); const d = await r.json(); if(!r.ok) throw new Error(d.error || 'Lưu thất bại'); alert('✓ Đã lưu cấu hình hệ thống.'); }catch(e){ alert('✕ ' + e.message); } }
async function uploadReportLogo(){ const input = document.getElementById('set_report_logo'); if(!input.files.length) return alert('Vui lòng chọn file logo.'); const fd = new FormData(); fd.append('logo', input.files[0]); try{ const r = await fetch(`${API}/settings/logo`, { method:'POST', body: fd }); const d = await r.json(); if(!r.ok) throw new Error(d.error || 'Tải logo thất bại'); showReportLogo(d.file_url); input.value = ''; alert('✓ Đã cập nhật logo.'); }catch(e){ alert('✕ ' + e.message); } }
function showReportLogo(url){ const img = document.getElementById('reportLogoPreview'); const st = document.getElementById('reportLogoStatus'); if(!url){ img.style.display = 'none'; img.removeAttribute('src'); st.textContent = 'Chưa có logo'; return; } img.src = url + '?t=' + Date.now(); img.style.display = 'block'; st.textContent = '✓ Đã có logo'; }
async function removeReportLogo(){ if(!confirm('Xóa logo khỏi báo cáo?')) return; try{ const r = await fetch(`${API}/settings/logo`, { method:'DELETE' }); const d = await r.json(); if(!r.ok) throw new Error(d.error || 'Xóa logo thất bại'); showReportLogo(''); alert('✓ Đã xóa logo.'); }catch(e){ alert('✕ ' + e.message); } }
function fillStandardCustomerOptions(){
  const clients = Array.isArray(clientsCache) ? clientsCache : [];
  const opts = clients.map(c => `<option value="${c.Cus_id}">${homeEscape(c.Cus_Name)}</option>`).join('');
  const formSel = document.getElementById('std_customer');
  if(formSel) formSel.innerHTML = '<option value="">— Áp dụng chung (mọi khách) —</option>' + opts;
  const filterSel = document.getElementById('stdFilterCustomer');
  if(filterSel){
    const cur = filterSel.value;
    filterSel.innerHTML = '<option value="">Tất cả khách hàng</option>' + opts;
    filterSel.value = cur;
  }
}
async function loadStandards(){
  if(!clientsCache || !clientsCache.length){ try{ await loadClientsAndPos(); }catch(_){} }
  fillStandardCustomerOptions();
  const filterSel = document.getElementById('stdFilterCustomer');
  const cid = filterSel ? filterSel.value : '';
  const url = cid ? `${API}/settings/standards?customer_id=${encodeURIComponent(cid)}` : `${API}/settings/standards`;
  const r = await fetch(url); standardsCache = await r.json();
  const b = document.getElementById('standardsBody');
  b.innerHTML = standardsCache.length ? standardsCache.map(x => `<tr><td>${homeEscape(x.customer_name || '— Chung —')}</td><td>${homeEscape(x.name)}</td><td>${homeEscape(x.criterion)}</td><td>${homeEscape(x.min_value||'—')}</td><td>${homeEscape(x.max_value||'—')}</td><td>${homeEscape(x.unit||'—')}</td><td class="${x.active?'badge-active':'badge-off'}">${x.active?'Đang dùng':'Tắt'}</td><td>${homeEscape(x.note||'—')}</td><td style="white-space:nowrap;"><button class="icon-btn" title="Sửa" onclick="editStandard(${x.id})">✏️</button> <button class="icon-btn danger" onclick="deleteStandard(${x.id})">🗑</button></td></tr>`).join('') : '<tr><td colspan="9" class="module-empty">Chưa có tiêu chuẩn.</td></tr>';
}
async function loadUnits(){
  const r = await fetch(`${API}/settings/units`); unitsCache = await r.json();
  const select = document.getElementById('std_unit');
  if(select){ const current = select.value; select.innerHTML = '<option value="">— Chọn đơn vị —</option>' + unitsCache.filter(x => x.active).map(x => `<option value="${homeEscape(x.code)}">${homeEscape(x.code)} — ${homeEscape(x.name)}</option>`).join(''); select.value = current; }
  const body = document.getElementById('unitsBody');
  if(body) body.innerHTML = unitsCache.length ? unitsCache.map(x => `<tr><td>${homeEscape(x.code)}</td><td>${homeEscape(x.name)}</td><td class="${x.active?'badge-active':'badge-off'}">${x.active?'Đang dùng':'Tắt'}</td><td><button class="icon-btn" title="Sửa" onclick="editUnit(${x.id})">✏️</button> <button class="icon-btn danger" onclick="deleteUnit(${x.id})">🗑</button></td></tr>`).join('') : '<tr><td colspan="4" class="module-empty">Chưa có đơn vị.</td></tr>';
}
let editingUnitId = null;
function addUnitRow(){ editingUnitId = null; document.getElementById('unit_code').value=''; document.getElementById('unit_name').value=''; document.getElementById('unitFormBox').style.display='grid'; document.getElementById('unit_code').focus(); }
function editUnit(id){ const u = unitsCache.find(x => Number(x.id) === Number(id)); if(!u) return; editingUnitId=u.id; document.getElementById('unit_code').value=u.code; document.getElementById('unit_name').value=u.name; document.getElementById('unitFormBox').style.display='grid'; document.getElementById('unit_code').focus(); }
async function saveUnit(){ const p={code:document.getElementById('unit_code').value.trim(),name:document.getElementById('unit_name').value.trim()}; const url=editingUnitId?`${API}/settings/units/${editingUnitId}`:`${API}/settings/units`; try{const r=await fetch(url,{method:editingUnitId?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)});const d=await r.json();if(!r.ok)throw new Error(d.error||'Lưu đơn vị thất bại');editingUnitId=null;document.getElementById('unitFormBox').style.display='none';await loadUnits();}catch(e){alert('✕ '+e.message);}}
async function deleteUnit(id){ if(!confirm('Xóa đơn vị này?')) return; const r=await fetch(`${API}/settings/units/${id}`,{method:'DELETE'}); if(!r.ok) alert('Xóa đơn vị thất bại'); else loadUnits(); }
let editingStandardId = null;
function addStandardRow(){ editingStandardId = null; fillStandardCustomerOptions(); loadUnits(); document.querySelectorAll('#standardFormBox input').forEach(x => x.value = ''); document.getElementById('std_customer').value = ''; document.getElementById('std_unit').value = ''; const box = document.getElementById('standardFormBox'); const btn = box.querySelector('button.btn'); if(btn) btn.textContent = 'Lưu'; box.style.display = 'grid'; document.getElementById('std_name').focus(); }
async function editStandard(id){
  const s = (standardsCache || []).find(x => Number(x.id) === Number(id));
  if(!s){ alert('Không tìm thấy tiêu chuẩn.'); return; }
  editingStandardId = s.id;
  fillStandardCustomerOptions();
  document.getElementById('std_customer').value = s.customer_id != null ? String(s.customer_id) : '';
  document.getElementById('std_name').value = s.name || '';
  document.getElementById('std_criterion').value = s.criterion || '';
  document.getElementById('std_min').value = s.min_value != null ? s.min_value : '';
  document.getElementById('std_max').value = s.max_value != null ? s.max_value : '';
  await loadUnits();
  document.getElementById('std_unit').value = s.unit || '';
  const box = document.getElementById('standardFormBox');
  const btn = box.querySelector('button.btn');
  if(btn) btn.textContent = 'Cập nhật';
  box.style.display = 'grid';
  box.scrollIntoView({ behavior:'smooth', block:'center' });
  document.getElementById('std_name').focus();
}
async function saveStandard(){
  const custVal = document.getElementById('std_customer').value;
  const p = { name: document.getElementById('std_name').value, criterion: document.getElementById('std_criterion').value, min_value: document.getElementById('std_min').value, max_value: document.getElementById('std_max').value, unit: document.getElementById('std_unit').value, customer_id: custVal || null };
  const isEdit = editingStandardId != null;
  const url = isEdit ? `${API}/settings/standards/${editingStandardId}` : `${API}/settings/standards`;
  try{
    const r = await fetch(url, { method: isEdit ? 'PUT' : 'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(p) });
    const d = await r.json();
    if(!r.ok) throw new Error(d.error || 'Lưu thất bại');
    editingStandardId = null;
    const box = document.getElementById('standardFormBox');
    const btn = box.querySelector('button.btn');
    if(btn) btn.textContent = 'Lưu';
    document.querySelectorAll('#standardFormBox input').forEach(x => x.value = '');
    document.getElementById('std_customer').value = '';
    box.style.display = 'none';
    await loadStandards();
  }catch(e){ alert('✕ ' + e.message); }
}
async function deleteStandard(id){ if(!confirm('Xóa tiêu chuẩn này?')) return; const r = await fetch(`${API}/settings/standards/${id}`, { method:'DELETE' }); if(!r.ok) alert('Xóa thất bại'); else loadStandards(); }
async function settingsBackup(){ try{ const r = await fetch(`${API}/settings/backup`, { method:'POST' }); const d = await r.json(); if(!r.ok) throw new Error(d.error || 'Backup thất bại'); alert('✓ Backup thành công.'); loadSettings(); }catch(e){ alert('✕ ' + e.message); } }
function backupNameSafe(v){ return String(v||'').replace(/[^A-Za-z0-9_-]/g,''); }
async function loadBackupList(){
  const b = document.getElementById('backupBody'); if(!b) return;
  b.innerHTML = '<tr><td colspan="5" class="module-empty">Đang tải...</td></tr>';
  try{
    const r = await fetch(`${API}/settings/backups`); const rows = await r.json();
    if(!r.ok) throw new Error(rows.error || 'Không tải được danh sách backup');
    b.innerHTML = rows.length ? rows.map(x => `<tr><td><b>${homeEscape(x.name)}</b></td><td>${x.hasDb?'✓ '+fmtBytes(x.dbSize):'✕ Thiếu DB'}</td><td>${x.hasUploads?'✓ '+fmtBytes(x.uploadSize):'— Không có'}</td><td id="backup-status-${backupNameSafe(x.name)}">Chưa kiểm tra</td><td><button class="btn btn-ghost" onclick="verifyBackup('${backupNameSafe(x.name)}')">🔍 Verify</button> <button class="btn" onclick="restoreBackup('${backupNameSafe(x.name)}')" ${x.hasDb?'':'disabled'}>♻️ Restore</button></td></tr>`).join('') : '<tr><td colspan="5" class="module-empty">Chưa có bản backup.</td></tr>';
  }catch(e){ b.innerHTML = `<tr><td colspan="5" class="module-empty">Lỗi: ${homeEscape(e.message)}</td></tr>`; }
}
async function verifyBackup(name){ const el = document.getElementById('backup-status-'+backupNameSafe(name)); if(el) el.textContent = '⏳ Đang kiểm tra...'; try{ const r = await fetch(`${API}/settings/backups/${encodeURIComponent(name)}/verify`); const d = await r.json(); if(!r.ok || !d.ok) throw new Error(d.error || 'Backup không đạt'); if(el) el.textContent = '🟢 Integrity OK'; return true; }catch(e){ if(el) el.textContent = '🔴 ' + e.message; alert('✕ ' + e.message); return false; } }
async function restoreBackup(name){ if(!name) return; if(!confirm(`KHÔI PHỤC BACKUP\n\n${name}\n\nHệ thống sẽ tự backup dữ liệu hiện tại trước khi restore. Server sẽ dừng sau khi restore.\n\nTiếp tục?`)) return; const ok = await verifyBackup(name); if(!ok) return; if(!confirm(`Xác nhận lần cuối: RESTORE bản ${name}?`)) return; try{ const r = await fetch(`${API}/settings/backups/${encodeURIComponent(name)}/restore`, { method:'POST' }); const d = await r.json(); if(!r.ok || !d.ok) throw new Error(d.error || 'Restore thất bại'); alert(`✓ Restore thành công: ${name}\n\nServer sẽ dừng. Chạy lại start_server.bat.`); }catch(e){ alert('✕ ' + e.message); } }
async function checkDatabase(silent=false){ const el = document.getElementById('dbHealthLabel'); try{ const d = await fetch(`${API}/settings/health`).then(r => r.json()); el.textContent = d.ok ? '🟢 Healthy' : '🔴 Corrupt'; el.className = d.ok ? 'health-ok' : 'health-bad'; if(!silent) alert(d.ok ? '✓ Database OK.' : '✕ Database có vấn đề: ' + (d.error||'kiểm tra thất bại')); }catch(e){ el.textContent = '🔴 Error'; el.className = 'health-bad'; if(!silent) alert('✕ ' + e.message); } }
async function loadAuditLogs(){ try{ const rows = await fetch(`${API}/settings/audit?limit=100`).then(r => r.json()); const b = document.getElementById('auditBody'); b.innerHTML = rows.length ? rows.map(x => `<tr><td>${homeEscape(x.created_at)}</td><td><b>${homeEscape(x.action)}</b></td><td class="audit-detail">${homeEscape(x.detail||'')}</td></tr>`).join('') : '<tr><td colspan="3" class="module-empty">Chưa có audit log.</td></tr>'; }catch(e){} }

// ==================== QUẢN LÝ NGƯỜI DÙNG ====================
async function loadUsers(){
  const b = document.getElementById('usersBody');
  if(!b) return;
  b.innerHTML = '<tr><td colspan="5" class="module-empty">Đang tải...</td></tr>';
  try{
    const r = await fetch(`${API}/auth/users`);
    const rows = await r.json();
    if(!r.ok) throw new Error(rows.error || 'Không tải được danh sách người dùng');
    const meId = (Auth.user && Auth.user.id) || null;
    b.innerHTML = rows.length ? rows.map(u => {
      const isMe = Number(u.id) === Number(meId);
      const roleBadge = u.role === 'admin' ? '<span class="badge-active">Quản trị viên</span>' : '<span class="badge-off">Người dùng</span>';
      return `<tr><td>${u.id}</td><td><b>${homeEscape(u.username)}</b>${isMe?' <small style="color:var(--copper-dark)">(bạn)</small>':''}</td><td>${roleBadge}</td><td>${homeEscape(u.created_at||'—')}</td><td><button class="icon-btn" title="Sửa" onclick="openUserForm(${u.id}, '${homeEscape(u.username)}', '${u.role}')">✎</button><button class="icon-btn danger" title="Xóa" onclick="deleteUser(${u.id}, '${homeEscape(u.username)}')" ${isMe?'disabled style="opacity:.4;cursor:not-allowed"':''}>🗑</button></td></tr>`;
    }).join('') : '<tr><td colspan="5" class="module-empty">Chưa có tài khoản nào.</td></tr>';
  }catch(e){
    b.innerHTML = `<tr><td colspan="5" class="module-empty">Lỗi: ${homeEscape(e.message)}</td></tr>`;
  }
}

function openUserForm(id, username, role){
  const box = document.getElementById('userFormBox');
  if(!box) return;
  document.getElementById('user_edit_id').value = id || '';
  document.getElementById('user_username').value = username || '';
  document.getElementById('user_username').disabled = !!id;
  document.getElementById('user_password').value = '';
  document.getElementById('user_password').placeholder = id ? '(để trống nếu không đổi)' : '••••••';
  document.getElementById('user_pw_hint').textContent = id ? '(để trống nếu không đổi)' : '(tối thiểu 6 ký tự)';
  document.getElementById('user_role').value = role || 'user';
  box.style.display = 'grid';
  document.getElementById('user_username').focus();
}

function closeUserForm(){
  const box = document.getElementById('userFormBox');
  if(!box) return;
  box.style.display = 'none';
  document.getElementById('user_edit_id').value = '';
  document.getElementById('user_username').value = '';
  document.getElementById('user_username').disabled = false;
  document.getElementById('user_password').value = '';
  document.getElementById('user_role').value = 'user';
}

async function saveUser(){
  const id = document.getElementById('user_edit_id').value;
  const username = document.getElementById('user_username').value.trim();
  const password = document.getElementById('user_password').value;
  const role = document.getElementById('user_role').value;
  if(!username){ alert('Vui lòng nhập tên tài khoản.'); return; }
  try{
    let r;
    if(id){
      r = await fetch(`${API}/auth/users/${id}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ password, role }) });
    } else {
      r = await fetch(`${API}/auth/users`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ username, password, role }) });
    }
    const d = await r.json();
    if(!r.ok) throw new Error(d.error || 'Lưu tài khoản thất bại');
    alert(id ? '✓ Đã cập nhật tài khoản.' : '✓ Đã tạo tài khoản mới.');
    closeUserForm();
    await loadUsers();
  }catch(e){ alert('✕ ' + e.message); }
}

async function deleteUser(id, username){
  if(!confirm(`Xóa tài khoản "${username}"?\n\nHành động này không thể hoàn tác.`)) return;
  try{
    const r = await fetch(`${API}/auth/users/${id}`, { method:'DELETE' });
    if(r.status === 204){ alert('✓ Đã xóa tài khoản.'); await loadUsers(); return; }
    const d = await r.json();
    throw new Error(d.error || 'Xóa tài khoản thất bại');
  }catch(e){ alert('✕ ' + e.message); }
}

// ==================== QUICK EDIT RESULT ====================
let quickResultPopup = null;

function openQuickResult(id, current, cell, context='test'){
  closeQuickResult();
  const popup = document.createElement('div');
  popup.className = 'quick-result-popup';
  popup.innerHTML = `
    <div class="qr-title">Đổi kết quả</div>
    <button data-v="PENDING" class="${current === 'PENDING' ? 'active' : ''}">
      <span class="qr-icon">⏳</span> PENDING
    </button>
    <button data-v="PASS" class="${current === 'PASS' ? 'active' : ''}">
      <span class="qr-icon">✓</span> PASS
    </button>
    <button data-v="FAIL" class="${current === 'FAIL' ? 'active' : ''}">
      <span class="qr-icon">✕</span> FAIL
    </button>
    <button data-v="BURNING" class="${current === 'BURNING' ? 'active' : ''}">
      <span class="qr-icon">🔥</span> BURNING
    </button>
    <div class="qr-split"></div>
    <button class="qr-more" data-v="__edit__">
      <span class="qr-icon">✎</span> ${context === 'sample' ? 'Sửa thông tin' : 'Mở chi tiết'}
    </button>
  `;
  document.body.appendChild(popup);

  const rect = cell.getBoundingClientRect();
  const w = popup.offsetWidth || 160;
  const h = popup.offsetHeight || 180;
  let left = rect.left;
  let top = rect.bottom + 4;
  if(left + w > window.innerWidth - 10) left = window.innerWidth - w - 10;
  if(left < 10) left = 10;
  if(top + h > window.innerHeight - 10) top = rect.top - h - 4;
  if(top < 10) top = 10;
  popup.style.left = left + 'px';
  popup.style.top = top + 'px';

  popup.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const val = btn.dataset.v;
      closeQuickResult();

      if(val === '__edit__'){
        if(context === 'sample'){
          openSampleModal({id});
        } else {
          editRow(id);
        }
        return;
      }
      if(val === current) return;

      if(context === 'sample'){
        await quickUpdateSampleResult(id, val);
      } else {
        await quickUpdateResult(id, val);
      }
    });
  });

  quickResultPopup = popup;
}

function closeQuickResult(){
  if(quickResultPopup){ quickResultPopup.remove(); quickResultPopup = null; }
}

async function quickUpdateResult(id, newResult){
  try{
    const photoCaptureView = document.getElementById('view-photo-capture');
    const refreshPhotoCapture = photoCaptureView && !photoCaptureView.classList.contains('hidden')
      && Number(photoCaptureSelectedId) === Number(id);
    // Fetch full record trước để không mất dữ liệu khác
    const full = await fetch(`${API}/po-details/${id}`).then(r => r.json());
    if(full.error) throw new Error(full.error);

    const payload = {
      po_id: full.PO_Id,
      product_code: full.Product_Code,
      diameter: full.Diameter ?? null,
      height: full.Height ?? null,
      frag: full.Frag ?? null,
      color: full.Color ?? null,
      wick: full.Wick ?? null,
      temperature: full.Temperature ?? null,
      start_datetime: full.Start ?? null,
      end_datetime: full.End ?? null,
      total_burn_time: full.Total_Burn_Time ?? null,
      test_date: full.Test_date || (full.Start ? full.Start.slice(0,10) : todayISO()),
      time: full.Start ? full.Start.slice(11,16) : null,
      tester: full.Tester ?? null,
      approved: full.Approved ?? null,
      test_result: newResult
    };

    const res = await fetch(`${API}/po-details/${id}`, {
      method: 'PUT',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Cập nhật thất bại');

    // Refresh bảng + dashboard
    await loadTable(false);
    if(refreshPhotoCapture) await loadPhotoCaptureTests();
    if(typeof loadHomeDashboard === 'function') loadHomeDashboard().catch(()=>{});
  }catch(err){
    alert('✕ ' + err.message);
  }
}

////
async function quickUpdateSampleResult(id, newResult){
  try{
    const full = await fetch(`${API}/sample-tests/${id}`).then(r => r.json());
    if(full.error) throw new Error(full.error);

    const payload = {
      customer_id: full.customer_id || null,
      purchase_order_id: full.purchase_order_id || null,
      product_code: full.product_code,
      product_name: full.product_name || full.size || '',
      wick_spec: full.wick_spec || '',
      start_datetime: full.start_datetime || null,
      end_datetime: full.end_datetime || null,
      total_burn_time: full.total_burn_time || null,
      tester: full.tester || null,
      approved: full.approved || null,
      note: full.note || null,
      cycle_segments: Array.isArray(full.cycles) ? full.cycles : [],
      test_result: newResult
    };

    const r = await fetch(`${API}/sample-tests/${id}`, {
      method: 'PUT',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(payload)
    });
    const data = await r.json();
    if(!r.ok) throw new Error(data.error || 'Cập nhật thất bại');

    await loadSampleTests();
  }catch(err){
    alert('✕ ' + err.message);
  }
}

// Event delegation cho cell click
document.addEventListener('click', function(e){
  const cell = e.target.closest('.quick-result-cell');
  if(cell){
    e.stopPropagation();
    const isSample = cell.classList.contains('sample-result-cell');
    openQuickResult(
      Number(cell.dataset.id),
      cell.dataset.result || 'PENDING',
      cell,
      isSample ? 'sample' : 'test'
    );
    return;
  }
  if(!e.target.closest('.quick-result-popup')){
    closeQuickResult();
  }
});
document.addEventListener('keydown', (e) => {
  if(e.key === 'Escape') closeQuickResult();
});

const customerCheckSlots = [
  { id: 1, hours: 0, images: [] }
];

const customerCheckRecords = {};
let customerCheckLoadedKey = '';
let customerCheckCodeCards = [];
let customerCheckCaptureBusy = false;

function getCustomerCheckKey(){
  const select = document.getElementById('customerCheckOrderSelect');
  const codeInput = document.getElementById('customerCheckCustomerCode');
  const order = select ? String(select.value || '').trim() : '';
  const code = codeInput ? String(codeInput.value || '').trim() : '';
  return `${order || 'NO_ORDER'}::${code || 'NO_CODE'}`;
}

function ensureCustomerCheckRecord(){
  const key = getCustomerCheckKey();
  if(!customerCheckRecords[key]){
    customerCheckRecords[key] = {
      key,
      orderId: document.getElementById('customerCheckOrderSelect') ? document.getElementById('customerCheckOrderSelect').value : '',
      customerCode: document.getElementById('customerCheckCustomerCode') ? document.getElementById('customerCheckCustomerCode').value.trim() : '',
      slots: customerCheckSlots.map(slot => ({ ...slot, images: [] }))
    };
  }
  return customerCheckRecords[key];
}

function customerCheckRecordFromApi(data){
  const record = {
    key: getCustomerCheckKey(),
    id: data.id,
    orderId: String(data.purchase_order_id || ''),
    customerCode: data.customer_code || '',
    isCompleted: Boolean(Number(data.is_completed)),
    slots: customerCheckSlots.map(slot => ({ ...slot, images: [] }))
  };
  (data.slots || []).forEach(apiSlot => {
    const slot = record.slots.find(item => Number(item.hours) === Number(apiSlot.burn_hours));
    if(!slot){
      record.slots.push({ id: apiSlot.id, hours: Number(apiSlot.burn_hours), images: [] });
    } else {
      slot.id = apiSlot.id;
    }
  });
  record.slots.sort((a, b) => {
    const aHasImages = Number(a.images?.length || 0) > 0 ? 1 : 0;
    const bHasImages = Number(b.images?.length || 0) > 0 ? 1 : 0;
    if (aHasImages !== bHasImages) return bHasImages - aHasImages;
    return Number(a.hours) - Number(b.hours);
  });
  (data.photos || []).forEach(photo => {
    let slot = record.slots.find(item => Number(item.hours) === Number(photo.burn_hours));
    if(!slot){
      slot = { id: `api-${photo.burn_hours}`, hours: Number(photo.burn_hours), images: [] };
      record.slots.push(slot);
    }
    slot.images.push({
      id: photo.id,
      url: photo.file_url,
      createdAt: photo.created_at,
      time: formatCustomerCheckPhotoTime(photo.created_at)
    });
  });
  record.slots.sort((a, b) => {
    const aHasImages = Number(a.images?.length || 0) > 0 ? 1 : 0;
    const bHasImages = Number(b.images?.length || 0) > 0 ? 1 : 0;
    if (aHasImages !== bHasImages) return bHasImages - aHasImages;
    return Number(a.hours) - Number(b.hours);
  });
  return record;
}

function formatCustomerCheckPhotoTime(value){
  if(!value) return '';
  const raw = String(value).trim();
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const utcValue = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`;
  const date = new Date(utcValue);
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleString(window.AppI18n?.getLocale() || 'vi-VN');
}

async function loadCustomerCheckRecord(){
  const orderId = document.getElementById('customerCheckOrderSelect')?.value || '';
  const customerCode = document.getElementById('customerCheckCustomerCode')?.value.trim() || '';
  if(!orderId || !customerCode) return null;
  const key = `${orderId}::${customerCode}`;
  const response = await fetch(`${API}/customer-checks?purchase_order_id=${encodeURIComponent(orderId)}&customer_code=${encodeURIComponent(customerCode)}`);
  const data = await response.json();
  if(!response.ok) throw new Error(data.error || 'Không tải được ảnh khách kiểm');
  customerCheckRecords[key] = customerCheckRecordFromApi(data);
  customerCheckLoadedKey = key;
  return customerCheckRecords[key];
}

async function loadCustomerCheckCodes(selectRecord = true){
  const orderSelect = document.getElementById('customerCheckOrderSelect');
  const select = document.getElementById('customerCheckSavedCodeSelect');
  if(!select) return [];
  const response = await fetch(`${API}/customer-checks/codes`);
  const data = await response.json();
  if(!response.ok) throw new Error(data.error || 'Không tải được danh sách mã');
  customerCheckCodeCards = data;
  const codeInput = document.getElementById('customerCheckCustomerCode');
  const label = document.getElementById('customerCheckSelectedLabel');
  if(!data.length){
    select.innerHTML = '<option value="">— Chưa có mã đã lưu —</option>';
    codeInput.value = '';
    customerCheckLoadedKey = '';
    if(label) label.textContent = 'Chọn mã ở danh sách bên phải';
    renderCustomerCheckCodeCards();
    renderCustomerCheckSchedule();
    renderCustomerCheckGrid();
    setCustomerCheckPhotoControls(false);
    return data;
  }
  if(selectRecord){
    const orderId = String(orderSelect?.value || '');
    const preferredCode = codeInput?.value.trim() || '';
    const selected = data.find(item =>
      String(item.purchase_order_id) === orderId && item.customer_code === preferredCode
    ) || data.find(item => String(item.purchase_order_id) === orderId && !item.is_completed) ||
      data.find(item => String(item.purchase_order_id) === orderId) || data[0];
    if(orderSelect) orderSelect.value = String(selected.purchase_order_id);
    codeInput.value = selected.customer_code;
    renderCustomerCheckSavedCodes(selected.purchase_order_id, selected.customer_code);
    await loadCustomerCheckRecord();
    const selectedRecord = customerCheckRecords[`${selected.purchase_order_id}::${selected.customer_code}`];
    updateCustomerCheckCompletionButton(selectedRecord);
    updateCustomerCheckCaptureButton(selectedRecord);
    if(label) label.textContent = `Mã đang chọn: ${selected.customer_code} · ${selected.po_number}`;
    document.getElementById('customerCheckCameraStatus').textContent = 'Sẵn sàng chụp hoặc chọn ảnh';
    renderCustomerCheckSchedule();
    renderCustomerCheckGrid();
  }else{
    codeInput.value = '';
    customerCheckLoadedKey = '';
    renderCustomerCheckSavedCodes(orderSelect?.value || '');
    if(label) label.textContent = 'Chọn mã ở danh sách bên phải';
    renderCustomerCheckSchedule();
    renderCustomerCheckGrid();
    setCustomerCheckPhotoControls(false);
  }
  renderCustomerCheckCodeCards();
  return data;
}

function renderCustomerCheckSavedCodes(orderId, selectedCode = ''){
  const select = document.getElementById('customerCheckSavedCodeSelect');
  if(!select) return;
  const codes = customerCheckCodeCards.filter(item => String(item.purchase_order_id) === String(orderId));
  select.innerHTML = '<option value="">— Chọn mã đã lưu —</option>' +
    codes.map(item => `<option value="${escapeHtml(item.customer_code)}">${escapeHtml(item.customer_code)}${item.is_completed ? ' — Đã chụp xong' : ''}</option>`).join('');
  select.value = selectedCode;
}

function setCustomerCheckPhotoControls(enabled){
  const record = ensureCustomerCheckRecord();
  const canCapture = enabled && !record.isCompleted && !customerCheckCaptureBusy;
  document.querySelectorAll('#customerCheckSchedule button, #customerCheckFileInput, #customerCheckChooseBtn, #customerCheckCaptureButton, #customerCheckAddSlotBtn').forEach(el => {
    el.disabled = !canCapture;
  });
  const exportButton = document.getElementById('customerCheckExportBtn');
  if(exportButton) exportButton.disabled = !enabled;
  const completeButton = document.getElementById('customerCheckCompleteBtn');
  if(completeButton) completeButton.disabled = !enabled;
}

function updateCustomerCheckCompletionButton(record){
  const button = document.getElementById('customerCheckCompleteBtn');
  if(!button) return;
  button.textContent = record?.isCompleted ? '↻ Tiếp tục chụp' : '✓ Đã chụp xong';
  button.setAttribute('aria-pressed', String(Boolean(record?.isCompleted)));
}

function updateCustomerCheckCaptureButton(record){
  const button = document.getElementById('customerCheckCaptureButton');
  if(button) button.textContent = record?.slots.some(slot => slot.images.length) ? '📷 Chụp tiếp' : '📷 Chụp / chọn ảnh';
}

async function toggleCustomerCheckCompletion(){
  const record = ensureCustomerCheckRecord();
  if(!record.id || customerCheckLoadedKey !== record.key){
    alert('Vui lòng chọn mã đã lưu.');
    return;
  }
  const isCompleted = !record.isCompleted;
  const response = await fetch(`${API}/customer-checks/${record.id}/completion`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_completed: isCompleted })
  });
  const data = await response.json();
  if(!response.ok) throw new Error(data.error || 'Không cập nhật được trạng thái mã');
  customerCheckRecords[record.key] = customerCheckRecordFromApi(data);
  await loadCustomerCheckCodes(false);
}

async function exportCustomerCheckReport(){
  const record = ensureCustomerCheckRecord();
  if(!record.id){ alert('Vui lòng lưu và mở mã trước khi xuất báo cáo.'); return; }
  const response = await fetch(`${API}/customer-checks/${record.id}/report.xlsx`);
  if(!response.ok){
    let message = 'Không xuất được báo cáo Excel';
    try { const data = await response.json(); message = data.error || message; } catch (_) {}
    throw new Error(message);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `anh-khach-kiem-${record.customerCode || record.id}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function saveCustomerCheckCode(){
  const orderId = document.getElementById('customerCheckOrderSelect')?.value || '';
  const codeInput = document.getElementById('customerCheckCustomerCode');
  const customerCode = codeInput?.value.trim() || '';
  if(!orderId){ alert('Vui lòng chọn đơn hàng trước.'); return; }
  if(!customerCode){ alert('Vui lòng nhập mã hàng của khách hàng.'); codeInput?.focus(); return; }
  const response = await fetch(`${API}/customer-checks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ purchase_order_id: orderId, customer_code: customerCode })
  });
  const data = await response.json();
  if(!response.ok){ alert(data.error || 'Không lưu được mã'); return; }
  customerCheckRecords[`${orderId}::${customerCode}`] = customerCheckRecordFromApi(data);
  customerCheckLoadedKey = `${orderId}::${customerCode}`;
  await loadCustomerCheckCodes();
  const savedSelect = document.getElementById('customerCheckSavedCodeSelect');
  if(savedSelect) savedSelect.value = customerCode;
  renderCustomerCheckSchedule();
  renderCustomerCheckGrid();
  alert('Đã lưu mã. Bạn có thể chụp ảnh theo từng mốc giờ.');
}

async function openSavedCustomerCheckCode(){
  const code = document.getElementById('customerCheckSavedCodeSelect')?.value || '';
  const input = document.getElementById('customerCheckCustomerCode');
  if(!code){ alert('Vui lòng chọn mã đã lưu.'); return; }
  if(input) input.value = code;
  try{
    await loadCustomerCheckRecord();
    const orderId = document.getElementById('customerCheckOrderSelect')?.value || '';
    updateCustomerCheckCompletionButton(customerCheckRecords[`${orderId}::${code}`]);
    renderCustomerCheckSchedule();
    renderCustomerCheckGrid();
  }catch(err){ alert(err.message); }
}

async function editSavedCustomerCheckCode(){
  const code = document.getElementById('customerCheckSavedCodeSelect')?.value || '';
  const orderId = document.getElementById('customerCheckOrderSelect')?.value || '';
  if(!code || !orderId){ alert('Vui lòng chọn mã đã lưu.'); return; }
  const record = await loadCustomerCheckRecord();
  if(!record?.id) return;
  const nextCode = window.prompt('Nhập mã hàng mới:', code);
  if(nextCode == null) return;
  const customerCode = nextCode.trim();
  if(!customerCode){ alert('Mã hàng không được để trống.'); return; }
  const response = await fetch(`${API}/customer-checks/${record.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customer_code: customerCode })
  });
  const data = await response.json();
  if(!response.ok){ alert(data.error || 'Không sửa được mã'); return; }
  if(document.getElementById('customerCheckCustomerCode')) document.getElementById('customerCheckCustomerCode').value = customerCode;
  customerCheckRecords[`${orderId}::${customerCode}`] = customerCheckRecordFromApi(data);
  customerCheckLoadedKey = `${orderId}::${customerCode}`;
  await loadCustomerCheckCodes();
  document.getElementById('customerCheckSavedCodeSelect').value = customerCode;
  renderCustomerCheckSchedule();
  renderCustomerCheckGrid();
}

async function deleteSavedCustomerCheckCode(){
  const code = document.getElementById('customerCheckSavedCodeSelect')?.value || '';
  const record = code ? await loadCustomerCheckRecord() : null;
  if(!record?.id) { alert('Vui lòng chọn mã đã lưu.'); return; }
  if(!window.confirm(`Xóa mã "${code}" và toàn bộ ảnh đã lưu của mã này?`)) return;
  const response = await fetch(`${API}/customer-checks/${record.id}`, { method: 'DELETE' });
  if(!response.ok){ const data = await response.json(); alert(data.error || 'Không xóa được mã'); return; }
  delete customerCheckRecords[record.key];
  customerCheckLoadedKey = '';
  document.getElementById('customerCheckCustomerCode').value = '';
  await loadCustomerCheckOrders();
  await loadCustomerCheckCodes();
  renderCustomerCheckSchedule();
  renderCustomerCheckGrid();
}

function getCustomerCheckSchedule(){
  const record = ensureCustomerCheckRecord();
  const slots = [...record.slots];
  return slots.sort((a, b) => Number(b.hours) - Number(a.hours));
}

function canDisplayCustomerCheckImages(record = ensureCustomerCheckRecord()){
  return Boolean(record.id && customerCheckLoadedKey === record.key && !record.isCompleted);
}

function formatCustomerCheckHours(hours){
  return Number(hours) === 0 ? 'Start' : `${Number(hours)} giờ`;
}

async function loadCustomerCheckOrders(){
  const response = await fetch(`${API}/customer-checks/orders`);
  const data = await response.json();
  if(!response.ok) throw new Error(data.error || 'Không tải được danh sách đơn có mã khách hàng');
  populateCustomerCheckOrderSelect(data);
}

function populateCustomerCheckCreateOrderSelect(){
  const select = document.getElementById('customerCheckCreateOrderSelect');
  if(!select) return;
  const current = String(select.value || document.getElementById('customerCheckOrderSelect')?.value || '');
  const allowed = window.ccAllowedCustomers;
  const orders = (Array.isArray(posCache) ? posCache : [])
    .filter(order => !allowed?.size || allowed.has(order.Cus_Name));
  select.innerHTML = '<option value="">— Chọn đơn hàng —</option>' + orders.map(order =>
    `<option value="${escapeHtml(order.PO_Id)}">${escapeHtml(order.PO_Name || order.PO_Id)} — ${escapeHtml(order.Cus_Name || '')}</option>`
  ).join('');
  select.value = orders.some(order => String(order.PO_Id) === current)
    ? current
    : String(orders[0]?.PO_Id || '');
  select.disabled = orders.length === 0;
  const submitButton = document.getElementById('customerCheckCreateSubmitBtn');
  if(submitButton) submitButton.disabled = orders.length === 0;
}

let customerCheckCreateCodeLoadId = 0;
async function loadCustomerCheckCreateCodes(){
  const orderId = document.getElementById('customerCheckCreateOrderSelect')?.value || '';
  const options = document.getElementById('customerCheckCreateCodeOptions');
  const hint = document.getElementById('customerCheckCreateCodeHint');
  if(!options || !hint) return;
  const loadId = ++customerCheckCreateCodeLoadId;
  options.innerHTML = '';
  if(!orderId){
    hint.textContent = 'Chọn đơn hàng để tải mã khách hàng.';
    return;
  }
  hint.textContent = 'Đang tải mã khách hàng của đơn hàng…';
  const response = await fetch(`${API}/products?order_id=${encodeURIComponent(orderId)}`);
  const products = await response.json();
  if(!response.ok) throw new Error(products.error || 'Không tải được mã sản phẩm của đơn hàng');
  if(loadId !== customerCheckCreateCodeLoadId) return;
  const codes = [...new Set(products
    .map(product => String(product.Customer_Code || product.customer_code || '').trim())
    .filter(Boolean))];
  options.innerHTML = codes.map(code => `<option value="${escapeHtml(code)}"></option>`).join('');
  hint.textContent = codes.length
    ? `Đã tải ${codes.length} mã khách hàng. Có thể chọn gợi ý hoặc nhập mã khác.`
    : 'Đơn hàng chưa có mã khách hàng; bạn có thể nhập mã mới.';
}

function toggleCustomerCheckCreateForm(show){
  const panel = document.getElementById('customerCheckCreatePanel');
  const button = document.getElementById('customerCheckCreateNewBtn');
  if(!panel) return;
  const shouldShow = show == null ? panel.style.display === 'none' : Boolean(show);
  if(shouldShow){
    populateCustomerCheckCreateOrderSelect();
    loadCustomerCheckCreateCodes().catch(err => alert(err.message));
  }
  panel.style.display = shouldShow ? 'flex' : 'none';
  if(button) button.setAttribute('aria-expanded', String(shouldShow));
  if(shouldShow) document.getElementById('customerCheckCreateCodeInput')?.focus();
}

document.getElementById('customerCheckCreateOrderSelect')?.addEventListener('change', () => {
  loadCustomerCheckCreateCodes().catch(err => alert(err.message));
});

async function createCustomerCheckCode(){
  const orderId = document.getElementById('customerCheckCreateOrderSelect')?.value || '';
  const codeInput = document.getElementById('customerCheckCreateCodeInput');
  const customerCode = codeInput?.value.trim() || '';
  if(!orderId){ alert('Vui lòng chọn đơn hàng.'); return; }
  if(!customerCode){ alert('Vui lòng nhập mã khách hàng.'); codeInput?.focus(); return; }
  const submitButton = document.getElementById('customerCheckCreateSubmitBtn');
  if(submitButton) submitButton.disabled = true;
  try{
    const response = await fetch(`${API}/customer-checks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ purchase_order_id: orderId, customer_code: customerCode })
    });
    const data = await response.json();
    if(!response.ok) throw new Error(data.error || 'Không tạo được mã khách hàng');
    await loadCustomerCheckOrders();
    const orderSelect = document.getElementById('customerCheckOrderSelect');
    if(orderSelect) orderSelect.value = orderId;
    document.getElementById('customerCheckCustomerCode').value = customerCode;
    document.getElementById('customerCheckCreateCodeInput').value = '';
    toggleCustomerCheckCreateForm(false);
    await loadCustomerCheckCodes();
    alert('Đã tạo mã khách hàng mới. Mã đã được thêm vào danh sách đang chụp.');
  }finally{
    if(submitButton) submitButton.disabled = false;
  }
}

function populateCustomerCheckOrderSelect(items){
  const select = document.getElementById('customerCheckOrderSelect');
  if(!select) return;
  const previous = String(select.value || '');
  const orders = Array.isArray(items) ? items : [];
  const options = orders.map(po => `<option value="${po.PO_Id || ''}">${escapeHtml(po.PO_Name || po.PO_Id || 'Đơn hàng')} — ${escapeHtml(po.Cus_Name || '')}</option>`).join('');
  select.innerHTML = '<option value="">— Chọn đơn hàng —</option>' + options;
  const current = orders.some(po => String(po.PO_Id || '') === previous)
    ? previous
    : (orders[0]?.PO_Id || '');
  if(current) select.value = current;
}

async function addCustomerCheckSlot(){
  const record = ensureCustomerCheckRecord();
  const latestHours = record.slots.reduce((latest, slot) => Math.max(latest, Number(slot.hours) || 0), 0);
  const raw = window.prompt('Nhập tổng số giờ đốt mới (mỗi mốc cách nhau 4 giờ).', String(latestHours + 4));
  if(raw == null) return;
  const value = Number(String(raw).trim());
  if(!Number.isFinite(value) || value < 0){
    alert('Số giờ không hợp lệ.');
    return;
  }
  if(record.slots.some(slot => Number(slot.hours) === value)){
    alert('Mốc giờ này đã tồn tại.');
    return;
  }
  const response = await fetch(`${API}/customer-checks/${record.id}/slots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ burn_hours: value })
  });
  const data = await response.json();
  if(!response.ok){ alert(data.error || 'Không lưu được mốc giờ'); return; }
  customerCheckRecords[record.key] = customerCheckRecordFromApi(data);
  const current = customerCheckRecords[record.key].slots.find(item => Number(item.hours) === value);
  if(current){
    customerCheckRecords[record.key].slots = [current, ...customerCheckRecords[record.key].slots.filter(item => Number(item.hours) !== value)];
  }
  renderCustomerCheckSchedule();
}

async function removeCustomerCheckSlot(slotId){
  const record = ensureCustomerCheckRecord();
  const slot = record.slots.find(item => String(item.id) === String(slotId));
  if(!record.id || !slot || Number(slot.hours) === 0) return;
  if(slot.images.length){
    alert('Chỉ có thể xóa mốc giờ chưa có ảnh.');
    return;
  }
  if(!window.confirm(`Xóa mốc ${formatCustomerCheckHours(slot.hours)}?`)) return;
  const response = await fetch(`${API}/customer-checks/${record.id}/slots/${encodeURIComponent(slot.id)}`, { method: 'DELETE' });
  const data = await response.json();
  if(!response.ok){ alert(data.error || 'Không xóa được mốc giờ'); return; }
  customerCheckRecords[record.key] = customerCheckRecordFromApi(data);
  renderCustomerCheckSchedule();
}

async function stampCustomerCheckHourOnImage(file, hours){
  const img = await loadImageFromFile(file);
  const canvas = document.createElement('canvas');
  const w = img.naturalWidth || img.width || 1200;
  const h = img.naturalHeight || img.height || 1600;
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const label = Number(hours) === 0 ? 'Start' : `${Number(hours)}H`;
  const fontSize = Math.max(36, Math.round(Math.min(w, h) * 0.065));
  const paddingX = Math.round(fontSize * 0.8);
  const paddingY = Math.round(fontSize * 0.8);
  const boxW = Math.round(fontSize * (label.length + 1.4));
  const boxH = Math.round(fontSize * 1.6);

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  roundRect(ctx, paddingX * 0.5, h - boxH - paddingY, boxW + paddingX, boxH + paddingY * 0.5, 12);
  ctx.fill();

  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 12;
  ctx.font = `700 ${fontSize}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFF9C4';
  ctx.fillText(label, paddingX * 0.5 + boxW / 2 + paddingX * 0.5, h - boxH * 0.5 - paddingY * 0.4);
  ctx.restore();

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if(!blob){ reject(new Error('Không tạo được ảnh đã đóng dấu')); return; }
      resolve(blob);
    }, 'image/jpeg', 0.92);
  });
}

async function addCustomerCheckImagesToSlot(slotId, files){
  const record = ensureCustomerCheckRecord();
  const slot = record.slots.find(s => s.id === slotId);
  if(!slot) return;
  const list = Array.from(files || []).filter(file => file && file.type && file.type.startsWith('image/'));
  if(!list.length) return;
  const remaining = 3 - slot.images.length;
  if(remaining <= 0){
    alert('Mỗi mốc giờ chỉ cho phép tối đa 3 ảnh.');
    return;
  }
  const allowed = list.slice(0, remaining);
  for (const file of allowed) {
    const stampedBlob = await stampCustomerCheckHourOnImage(file, slot.hours);
    const form = new FormData();
    form.append('file', stampedBlob, `${Number(slot.hours)}H-${Date.now()}.jpg`);
    form.append('burn_hours', String(slot.hours));
    const response = await fetch(`${API}/customer-checks/${record.id}/photos`, { method: 'POST', body: form });
    const data = await response.json();
    if(!response.ok) throw new Error(data.error || 'Không lưu được ảnh khách kiểm');
    customerCheckRecords[record.key] = customerCheckRecordFromApi(data);
  }
  renderCustomerCheckSchedule();
  renderCustomerCheckGrid();
  updateCustomerCheckCodeCard(customerCheckRecords[record.key]);
}

async function removeCustomerCheckImageFromSlot(slotId, imageId){
  const record = ensureCustomerCheckRecord();
  const slot = record.slots.find(s => s.id === slotId);
  if(!slot) return;
  if(!window.confirm(`Bạn có chắc muốn xóa ảnh ở mốc ${Number(slot.hours) === 0 ? 'Start' : `${Number(slot.hours)}H`} không?`)) return;
  const response = await fetch(`${API}/customer-checks/${record.id}/photos/${encodeURIComponent(imageId)}`, { method: 'DELETE' });
  if(!response.ok){ const data = await response.json(); alert(data.error || 'Không xóa được ảnh'); return; }
  slot.images = slot.images.filter(img => String(img.id) !== String(imageId));
  renderCustomerCheckSchedule();
  renderCustomerCheckGrid();
  updateCustomerCheckCodeCard(record);
}

function bindCustomerCheckDropZones(){
  document.querySelectorAll('[data-customer-check-slot]').forEach(zone => {
    zone.addEventListener('dragover', event => {
      event.preventDefault();
      if(!zone.querySelector('button')?.disabled) zone.style.borderColor = '#2e8bba';
    });
    zone.addEventListener('dragleave', () => { zone.style.borderColor = '#dfe8ee'; });
    zone.addEventListener('drop', event => {
      event.preventDefault();
      zone.style.borderColor = '#dfe8ee';
      if(zone.querySelector('button')?.disabled) return;
      addCustomerCheckImagesToSlot(Number(zone.dataset.customerCheckSlot), Array.from(event.dataTransfer?.files || []))
        .catch(err => alert(err.message));
    });
  });
}

function renderCustomerCheckSchedule(){
  const wrap = document.getElementById('customerCheckSchedule');
  if(!wrap) return;
  const canDisplayImages = canDisplayCustomerCheckImages();
  const management = wrap.closest('.customer-check-management');
  if(management) management.style.display = canDisplayImages ? '' : 'none';
  if(!canDisplayImages){
    wrap.replaceChildren();
    setCustomerCheckPhotoControls(false);
    return;
  }
  const schedule = getCustomerCheckSchedule();
  wrap.innerHTML = schedule.map(slot => {
    const count = slot.images.length;
    const status = count === 0 ? 'Chưa chụp' : count >= 1 && count <= 3 ? `${count}/3 ảnh` : 'Đã đủ';
    return `
      <div data-customer-check-slot="${slot.id}" style="padding:12px;border:1px solid #dfe8ee;border-radius:10px;background:#fff;box-shadow:0 1px 4px rgba(21,35,48,.03);transition:border-color .15s ease">
        <div style="display:flex;justify-content:space-between;align-items:start;gap:8px;margin-bottom:8px">
          <div>
            <div style="font-size:10.5px;color:#6d7b88;text-transform:uppercase;letter-spacing:.7px;margin-bottom:6px">Tổng giờ</div>
            <div style="font-weight:700;font-size:15px;color:#173a56">${formatCustomerCheckHours(slot.hours)}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
            <button type="button" class="btn btn-ghost" style="width:auto;margin:0;padding:6px 10px;font-size:11px" onclick="event.stopPropagation(); document.getElementById('customerCheckFileInput_${slot.id}').click()">📷 Chụp</button>
            ${Number(slot.hours) !== 0 ? `<button type="button" class="btn btn-ghost" style="width:auto;margin:0;padding:6px 10px;font-size:11px;color:#b23838" onclick="event.stopPropagation(); removeCustomerCheckSlot(${slot.id})">× Xóa mốc</button>` : ''}
          </div>
        </div>
        <input id="customerCheckFileInput_${slot.id}" type="file" accept="image/*" multiple capture="environment" style="display:none" onchange="addCustomerCheckImagesToSlot(${slot.id}, this.files); this.value=''">
        <div style="font-size:12px;color:#536774;margin-bottom:10px">Mỗi mốc: 1–3 ảnh · Có thể kéo thả ảnh vào khung này</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;min-height:50px;align-items:center">
          ${slot.images.length ? slot.images.map(img => `
            <div style="position:relative;width:60px;height:60px;border:1px solid #dfe8ee;border-radius:8px;overflow:hidden;background:#f4f7fb;cursor:pointer" title="${img.time}">
              <img src="${img.url}" alt="Ảnh khách kiểm" style="display:block;width:100%;height:100%;object-fit:cover" onclick="event.stopPropagation(); openCustomerCheckLightbox('${img.url}')">
              <button type="button" style="position:absolute;top:2px;right:2px;border:none;background:rgba(182,56,56,.9);color:#fff;width:18px;height:18px;border-radius:50%;font-size:11px;cursor:pointer;display:grid;place-items:center" onclick="event.stopPropagation(); removeCustomerCheckImageFromSlot(${slot.id}, ${img.id})">×</button>
            </div>
          `).join('') : '<div style="font-size:11px;color:#758293">Chưa có ảnh</div>'}
        </div>
        <div style="margin-top:10px;padding:6px 8px;border-radius:999px;background:${count ? '#eef8f1' : '#f4f8fb'};color:${count ? '#2f7b5b' : '#36617d'};font-size:11px;display:inline-block;border:1px solid ${count ? '#cfe8d7' : '#dfe9f0'}">${status}</div>
      </div>
    `;
  }).join('');
  bindCustomerCheckDropZones();
  const addBtn = document.getElementById('customerCheckAddSlotBtn');
  if(addBtn) addBtn.onclick = addCustomerCheckSlot;
  const saveBtn = document.getElementById('customerCheckSaveCodeBtn');
  if(saveBtn) saveBtn.onclick = () => saveCustomerCheckCode().catch(err => alert(err.message));
  const savedCodeSelect = document.getElementById('customerCheckSavedCodeSelect');
  if(savedCodeSelect) savedCodeSelect.onchange = () => {
    const code = savedCodeSelect.value;
    if(code) selectCustomerCheckCode(code).catch(err => alert(err.message));
  };
  const editBtn = document.getElementById('customerCheckEditCodeBtn');
  if(editBtn) editBtn.onclick = () => editSavedCustomerCheckCode().catch(err => alert(err.message));
  const deleteBtn = document.getElementById('customerCheckDeleteCodeBtn');
  if(deleteBtn) deleteBtn.onclick = () => deleteSavedCustomerCheckCode().catch(err => alert(err.message));
  const completeBtn = document.getElementById('customerCheckCompleteBtn');
  if(completeBtn) completeBtn.onclick = () => toggleCustomerCheckCompletion().catch(err => alert(err.message));
  const exportBtn = document.getElementById('customerCheckExportBtn');
  if(exportBtn) exportBtn.onclick = () => exportCustomerCheckReport().catch(err => alert(err.message));
  updateCustomerCheckCompletionButton(ensureCustomerCheckRecord());
  const orderSelect = document.getElementById('customerCheckOrderSelect');
  if(orderSelect) orderSelect.onchange = () => {
    toggleCustomerCheckAlbum(false);
    customerCheckLoadedKey = '';
    document.getElementById('customerCheckCustomerCode').value = '';
    setCustomerCheckPhotoControls(false);
    loadCustomerCheckCodes(false).catch(err => alert(err.message));
  };
  setCustomerCheckPhotoControls(Boolean(ensureCustomerCheckRecord().id && customerCheckLoadedKey === ensureCustomerCheckRecord().key));
}

function toggleCustomerCheckAlbum(forceOpen){
  const album = document.getElementById('customerCheckAlbum');
  const button = document.getElementById('customerCheckAlbumToggle');
  if(!album || !button) return;
  const isOpen = typeof forceOpen === 'boolean' ? forceOpen : album.hidden;
  album.hidden = !isOpen;
  button.setAttribute('aria-expanded', String(isOpen));
  button.textContent = `${isOpen ? 'Ẩn' : 'Xem'} ảnh (${button.dataset.photoCount || 0})`;
}

function renderCustomerCheckGrid(){
  const wrap = document.getElementById('customerCheckGrid');
  const count = document.getElementById('customerCheckCount');
  if(!wrap) return;
  const captureCard = document.getElementById('customerCheckCaptureDropzone');
  const albumToggle = document.getElementById('customerCheckAlbumToggle');
  const record = ensureCustomerCheckRecord();
  const canDisplayImages = canDisplayCustomerCheckImages(record);
  if(!canDisplayImages){
    captureCard?.classList.remove('has-customer-check-photos');
    toggleCustomerCheckAlbum(false);
    if(albumToggle) albumToggle.hidden = true;
    if(count) count.textContent = '';
    wrap.replaceChildren();
    return;
  }
  if(albumToggle) albumToggle.hidden = false;
  const flatImages = record.slots.flatMap(slot => slot.images.map(img => ({ ...img, slotLabel: formatCustomerCheckHours(slot.hours) })));
  flatImages.sort((a, b) => {
    const timestamp = value => {
      if(!value) return null;
      const raw = String(value).trim();
      const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
      const utcValue = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`;
      const parsed = Date.parse(utcValue);
      return Number.isNaN(parsed) ? null : parsed;
    };
    const aTime = timestamp(a.createdAt);
    const bTime = timestamp(b.createdAt);
    if(aTime !== null || bTime !== null){
      if(aTime === null) return 1;
      if(bTime === null) return -1;
      if(aTime !== bTime) return bTime - aTime;
    }
    return Number(b.id || 0) - Number(a.id || 0);
  });
  captureCard?.classList.toggle('has-customer-check-photos', flatImages.length > 0);
  if(count) count.textContent = `${flatImages.length} ảnh`;
  if(albumToggle){
    albumToggle.dataset.photoCount = String(flatImages.length);
    albumToggle.disabled = false;
    albumToggle.textContent = `${document.getElementById('customerCheckAlbum')?.hidden === false ? 'Ẩn' : 'Xem'} ảnh (${flatImages.length})`;
  }
  if(!flatImages.length){
    wrap.innerHTML = '<div class="customer-check-album-empty">Chưa có ảnh khách kiểm nào cho đơn và mã đã chọn.</div>';
    return;
  }
  wrap.innerHTML = flatImages.map((img, idx) => `
    <div class="customer-check-photo-card">
      <img src="${img.url}" alt="Ảnh khách kiểm ${idx + 1}" onclick="openCustomerCheckLightbox('${img.url}')">
      <div class="customer-check-photo-meta">
        <span>${img.slotLabel}</span>
        <span>${img.time}</span>
      </div>
    </div>
  `).join('');
}

function getCustomerCheckPhotoTimestamp(photo){
  const raw = String(photo?.created_at || photo?.createdAt || '').trim();
  if(!raw) return 0;
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const utcValue = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`;
  const timestamp = Date.parse(utcValue);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function sortCustomerCheckPhotosLatestFirst(photos){
  return (photos || []).slice().sort((a, b) => {
    const timeDiff = getCustomerCheckPhotoTimestamp(b) - getCustomerCheckPhotoTimestamp(a);
    if(timeDiff) return timeDiff;
    return Number(b.id || 0) - Number(a.id || 0);
  });
}

function getCustomerCheckCardPhotoUrl(item, latestPhoto){
  const url = latestPhoto?.file_url || item?.latest_photo_url || '';
  if(!url) return '';
  const cacheKey = latestPhoto?.created_at || latestPhoto?.createdAt || latestPhoto?.id || item?.updated_at || '';
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}v=${encodeURIComponent(String(cacheKey).replace(/[^0-9A-Za-z]+/g, '-'))}`;
}

function renderCustomerCheckCodeCards(){
  const wrap = document.getElementById('customerCheckCodeCards');
  const count = document.getElementById('customerCheckCodeCount');
  if(!wrap) return;
  const activeCodes = customerCheckCodeCards.filter(item => !Boolean(Number(item.is_completed)));
  if(count) count.textContent = `${activeCodes.length} mã đang chụp`;
  if(!activeCodes.length){
    const hasCompleted = customerCheckCodeCards.length > 0;
    wrap.innerHTML = `<div class="module-empty">${hasCompleted ? 'Tất cả mã đã chụp xong. Vào danh sách và bấm “Tiếp tục chụp” ở mã cần chụp.' : 'Chưa có mã ở các đơn hàng. Chọn đơn hàng để thêm mã mới.'}</div>`;
    return;
  }
  const selectedCode = document.getElementById('customerCheckCustomerCode')?.value.trim() || '';
  const selectedOrderId = document.getElementById('customerCheckOrderSelect')?.value || '';
  wrap.innerHTML = activeCodes.map(item => {
    const photos = sortCustomerCheckPhotosLatestFirst(item.photos || []);
    const latestPhoto = photos[0];
    const latestUrl = getCustomerCheckCardPhotoUrl(item, latestPhoto);
    const thumb = latestPhoto
      ? `<img src="${escapeHtml(latestUrl)}" alt="Ảnh khách kiểm ${escapeHtml(item.customer_code)}" loading="eager">`
      : item.product_image_url
        ? `<img src="${escapeHtml(item.product_image_url)}" alt="Ảnh sản phẩm ${escapeHtml(item.customer_code)}" loading="lazy">`
        : 'Chưa có ảnh';
    const latestLabel = latestPhoto
      ? `Ảnh gần nhất · ${formatCustomerCheckHours(latestPhoto.burn_hours)}`
      : item.product_image_url ? 'Ảnh sản phẩm · Chưa chụp ảnh' : 'Chưa chụp ảnh';
    const isSelected = String(item.purchase_order_id) === String(selectedOrderId) && item.customer_code === selectedCode;
    const captureLabel = photos.length ? '📷 Chụp tiếp' : '📷 Chụp';
    return `<div class="customer-check-code-card${isSelected ? ' selected' : ''}" data-customer-check-order="${item.purchase_order_id}" data-customer-check-code="${escapeHtml(item.customer_code)}" tabindex="0" role="button" aria-pressed="${isSelected}">
      <div class="customer-check-code-thumb">${thumb}</div>
      <div class="customer-check-code-meta">
        <div class="customer-check-code-meta-head"><b>${escapeHtml(item.customer_code)}</b><button type="button" class="btn btn-ghost customer-check-card-camera" data-customer-check-capture="${escapeHtml(item.customer_code)}" data-customer-check-order="${item.purchase_order_id}" aria-label="Chụp ảnh ${escapeHtml(item.customer_code)}" title="Chụp ảnh cho mã này">${captureLabel}</button></div>
        <small>${escapeHtml(item.po_number)} · ${escapeHtml(item.customer_name)}<br>${photos.length} ảnh · ${latestLabel}</small>
      </div>
    </div>`;
  }).join('');
  wrap.querySelectorAll('[data-customer-check-code]').forEach(card => {
    const selectCode = () => selectCustomerCheckCode(card.dataset.customerCheckCode, card.dataset.customerCheckOrder).catch(err => alert(err.message));
    card.addEventListener('click', selectCode);
    card.addEventListener('keydown', event => {
      if(event.key === 'Enter' || event.key === ' '){ event.preventDefault(); selectCode(); }
    });
  });
  wrap.querySelectorAll('[data-customer-check-capture]').forEach(button => {
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      startCustomerCheckCaptureForCode(button.dataset.customerCheckCapture, button.dataset.customerCheckOrder)
        .catch(err => alert(err.message));
    });
  });
}

async function selectCustomerCheckCode(customerCode, purchaseOrderId = null){
  if(customerCheckCaptureBusy) return;
  const code = String(customerCode || '').trim();
  if(!code) return;
  toggleCustomerCheckAlbum(false);
  const selectedOrderId = String(purchaseOrderId || document.getElementById('customerCheckOrderSelect')?.value || '');
  const item = customerCheckCodeCards.find(record =>
    record.customer_code === code && String(record.purchase_order_id) === selectedOrderId
  );
  if(!item) throw new Error('Không tìm thấy mã khách hàng trong danh sách.');
  const orderSelect = document.getElementById('customerCheckOrderSelect');
  if(orderSelect) orderSelect.value = selectedOrderId;
  const codeInput = document.getElementById('customerCheckCustomerCode');
  const savedSelect = document.getElementById('customerCheckSavedCodeSelect');
  codeInput.value = code;
  renderCustomerCheckSavedCodes(selectedOrderId, code);
  if(savedSelect) savedSelect.value = code;
  await loadCustomerCheckRecord();
  const selectedRecord = customerCheckRecords[`${selectedOrderId}::${code}`];
  updateCustomerCheckCompletionButton(selectedRecord);
  updateCustomerCheckCaptureButton(selectedRecord);
  renderCustomerCheckSchedule();
  renderCustomerCheckGrid();
  renderCustomerCheckCodeCards();
  const label = document.getElementById('customerCheckSelectedLabel');
  if(label) label.textContent = `Mã đang chọn: ${code} · ${item.po_number}`;
  document.getElementById('customerCheckCameraStatus').textContent = 'Sẵn sàng chụp hoặc chọn ảnh';
}

function startCustomerCheckCapture(){
  const record = ensureCustomerCheckRecord();
  if(!record.id || customerCheckLoadedKey !== record.key || record.isCompleted){
    alert('Vui lòng chọn mã đang chụp trước khi chụp ảnh.');
    return;
  }
  const slotId = getNextCustomerCheckCaptureSlot();
  if(!slotId){
    alert('Mã này đã chụp đủ 3 ảnh ở tất cả mốc giờ.');
    return;
  }
  openCamera(record.id, slotId, 'customer-check', 'customer-check-capture');
}

async function startCustomerCheckCaptureForCode(customerCode, purchaseOrderId){
  if(customerCheckCaptureBusy) return;
  const item = customerCheckCodeCards.find(record =>
    record.customer_code === customerCode && String(record.purchase_order_id) === String(purchaseOrderId)
  );
  if(!item || Boolean(Number(item.is_completed))){
    alert('Mã khách kiểm này không khả dụng để chụp ảnh.');
    return;
  }
  await selectCustomerCheckCode(customerCode, purchaseOrderId);
  startCustomerCheckCapture();
}

function updateCustomerCheckCodeCard(record){
  const item = customerCheckCodeCards.find(code =>
    code.customer_code === record.customerCode && String(code.purchase_order_id) === String(record.orderId)
  );
  if(!item) return;
  item.photos = sortCustomerCheckPhotosLatestFirst(record.slots.flatMap(slot => slot.images.map(image => ({
    id: image.id,
    burn_hours: slot.hours,
    file_url: image.url,
    created_at: image.createdAt
  }))));
  item.latest_photo_url = item.photos[0]?.file_url || item.latest_photo_url || null;
  renderCustomerCheckCodeCards();
}

function getNextCustomerCheckCaptureSlot(){
  const record = ensureCustomerCheckRecord();
  if(!record.id) return null;
  const slots = getCustomerCheckSchedule();
  const next = slots.find(slot => slot.images.length < 3);
  return next ? next.id : null;
}

async function uploadCustomerCheckCaptureFiles(files){
  const images = Array.from(files || []).filter(file => file && file.type && file.type.startsWith('image/'));
  if(!images.length) return;
  const record = ensureCustomerCheckRecord();
  if(!record.id || customerCheckLoadedKey !== record.key || record.isCompleted){
    throw new Error('Vui lòng chọn mã khách kiểm đang chụp trước khi tải ảnh.');
  }
  if(customerCheckCaptureBusy) return;
  const slotId = getNextCustomerCheckCaptureSlot();
  if(!slotId) throw new Error('Mã này đã chụp đủ 3 ảnh ở tất cả mốc giờ.');
  const slot = record.slots.find(item => Number(item.id) === Number(slotId));
  if(!slot) throw new Error('Không tìm thấy mốc giờ để lưu ảnh.');
  const uploadCount = Math.min(images.length, 3 - slot.images.length);
  const status = document.getElementById('customerCheckCameraStatus');
  const selectionControls = ['customerCheckOrderSelect', 'customerCheckSavedCodeSelect', 'customerCheckCustomerCode']
    .map(id => document.getElementById(id))
    .filter(Boolean)
    .map(control => ({ control, disabled: control.disabled }));
  customerCheckCaptureBusy = true;
  selectionControls.forEach(({ control }) => { control.disabled = true; });
  setCustomerCheckPhotoControls(true);
  status.textContent = `Đang lưu ${uploadCount} ảnh vào mốc ${formatCustomerCheckHours(slot.hours)}…`;
  try{
    await addCustomerCheckImagesToSlot(slotId, images.slice(0, uploadCount));
    const updatedRecord = ensureCustomerCheckRecord();
    const updatedSlot = updatedRecord.slots.find(item => Number(item.id) === Number(slotId));
    const skippedCount = images.length - uploadCount;
    const skippedMessage = skippedCount ? ` · Bỏ qua ${skippedCount} ảnh do giới hạn 3 ảnh/mốc` : '';
    status.textContent = `Đã lưu ${uploadCount} ảnh vào mốc ${formatCustomerCheckHours(slot.hours)} · ${updatedSlot?.images.length || 0}/3 ảnh${skippedMessage} · Nhấn “Chụp tiếp” để chụp tiếp`;
    document.getElementById('customerCheckCaptureButton').textContent = '📷 Chụp tiếp';
  }catch(err){
    status.textContent = `Lưu ảnh thất bại: ${err.message}`;
    throw err;
  }finally{
    customerCheckCaptureBusy = false;
    selectionControls.forEach(({ control, disabled }) => { control.disabled = disabled; });
    renderCustomerCheckSchedule();
    renderCustomerCheckGrid();
    setCustomerCheckPhotoControls(Boolean(ensureCustomerCheckRecord().id && customerCheckLoadedKey === ensureCustomerCheckRecord().key));
  }
}

const customerCheckCaptureDropzone = document.getElementById('customerCheckCaptureDropzone');
if(customerCheckCaptureDropzone){
  let dragDepth = 0;
  customerCheckCaptureDropzone.addEventListener('dragenter', event => {
    event.preventDefault();
    dragDepth++;
    customerCheckCaptureDropzone.classList.add('drag-over');
  });
  customerCheckCaptureDropzone.addEventListener('dragover', event => {
    event.preventDefault();
    if(event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });
  customerCheckCaptureDropzone.addEventListener('dragleave', event => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if(!dragDepth) customerCheckCaptureDropzone.classList.remove('drag-over');
  });
  customerCheckCaptureDropzone.addEventListener('drop', event => {
    event.preventDefault();
    dragDepth = 0;
    customerCheckCaptureDropzone.classList.remove('drag-over');
    const files = Array.from(event.dataTransfer?.files || []);
    const images = files.filter(file => file.type.startsWith('image/'));
    if(!images.length){
      document.getElementById('customerCheckCameraStatus').textContent = 'Vui lòng thả file ảnh.';
      return;
    }
    uploadCustomerCheckCaptureFiles(images).catch(err => alert(err.message));
  });
}

async function uploadCustomerCheckPhoto(recordId, slotId, file){
  const record = ensureCustomerCheckRecord();
  if(!recordId || !record.id || Number(record.id) !== Number(recordId)) {
    throw new Error('Hồ sơ ảnh khách kiểm chưa được mở.');
  }
  const slot = record.slots.find(item => Number(item.id) === Number(slotId));
  if(!slot) {
    throw new Error('Mốc giờ không hợp lệ.');
  }
  const stampedFile = await stampCustomerCheckHourOnImage(file, slot.hours);
  const form = new FormData();
  form.append('file', stampedFile, `${Number(slot.hours)}H-${Date.now()}.jpg`);
  form.append('burn_hours', String(slot.hours));
  const response = await fetch(`${API}/customer-checks/${recordId}/photos`, { method: 'POST', body: form });
  const data = await response.json();
  if(!response.ok) throw new Error(data.error || 'Không lưu được ảnh khách kiểm');
  customerCheckRecords[record.key] = customerCheckRecordFromApi(data);
  updateCustomerCheckCodeCard(customerCheckRecords[record.key]);
  renderCustomerCheckSchedule();
  renderCustomerCheckGrid();
  return true;
}

function handleCustomerCheckFiles(files){
  const list = Array.from(files || []).filter(file => file && file.type && file.type.startsWith('image/'));
  if(!list.length) return;
  const record = ensureCustomerCheckRecord();
  const target = record.slots[record.slots.length - 1] || record.slots[0];
  addCustomerCheckImagesToSlot(target.id, list);
  document.getElementById('customerCheckFileInput').value = '';
}

// ==================== AUTO REFRESH ====================
let autoRefreshTimer = null;
const AUTO_REFRESH_MS = 30000;

function getActiveViewName(){
  const ids = ['view-home','view-tests','view-products','view-weekly','view-master','view-photos','view-photo-capture','view-customer-check','view-inspection-schedule','view-sample-photo-capture','view-sample','view-report-templates','view-settings'];
  for(const id of ids){
    const el = document.getElementById(id);
    if(el && !el.classList.contains('hidden')) return id.replace(/^view-/, '');
  }
  return null;
}

function stopAutoRefresh(){
  if(autoRefreshTimer){ clearInterval(autoRefreshTimer); autoRefreshTimer = null; }
}

function refreshActiveView(){
  const view = getActiveViewName();
  if(!view) return;

  const modalOpen = !!document.querySelector('.modal-overlay.show, .lightbox.show, .camera-overlay.show');
  if(modalOpen) return;

  if(view === 'home') loadHomeDashboard();
  else if(view === 'tests') loadTable(false);
  else if(view === 'products') loadProducts(false, true);
  else if(view === 'weekly') loadWeeklyReport();
  else if(view === 'master') loadMasterData();
  else if(view === 'photos') loadPhotoGallery();
  else if(view === 'photo-capture' && !photoCaptureBusy) loadPhotoCaptureTests();
  else if(view === 'customer-check') { renderCustomerCheckSchedule(); renderCustomerCheckGrid(); }
  else if(view === 'inspection-schedule') loadInspectionSchedules().catch(err => showInspectionScheduleMessage(err.message, true));
  else if(view === 'sample-photo-capture' && !cameraStream) loadSamplePendingCaptureTests().catch(err => console.error('Sample photo capture refresh failed:', err));
  else if(view === 'sample') loadSampleTests();
  else if(view === 'settings') loadSettings();
}

function startAutoRefresh(){
  stopAutoRefresh();
  autoRefreshTimer = setInterval(() => {
    refreshActiveView();
  }, AUTO_REFRESH_MS);
}

// ==================== SWITCH VIEW ====================
function savedFileYearCode(year){
  return `YN${String(year).slice(-2)}`;
}

let savedFileRows = [];
let savedFileDraft = { serial:'', order_name:'', status:'' };
let savedFileOrderFilter = '';
const SAVED_FILE_PAGE_SIZE = 50;
const savedFileSerialCollator = new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
let savedFileCurrentPage = 1;
let savedFileYear = savedFileYearCode(Math.max(2026,new Date().getFullYear()));
let savedFileBoxes = [];
let savedFileSaveTimer = null;
let savedFileSaving = false;
let savedFileSavePromise = null;
let savedFileSaveQueued = false;
let savedFileBoxSaveTimer = null;
let savedFileBoxesSaving = false;
let savedFileBoxesSavePromise = null;
let savedFileBoxesSaveQueued = false;
let savedFileBoxesRevision = 0;
let savedFileYearSwitching = false;
let savedFileImporting = false;
let savedFileRevision = 0;

function populateSavedFileYears(){
  const select = document.getElementById('savedFileYearSelect');
  if(!select) return;
  const latestYear = Math.max(2027,new Date().getFullYear() + 2);
  for(let year=2026; year<=latestYear; year+=1){
    const code = savedFileYearCode(year);
    if(!Array.from(select.options).some(option => option.value === code)){
      select.add(new Option(code,code));
    }
  }
  select.value = savedFileYear;
  document.getElementById('savedFileYearTitle').textContent = `Danh sách đơn hàng · ${savedFileYear}`;
}

function getFilteredSavedFileRows(){
  const search = savedFileOrderFilter.trim().toLocaleLowerCase();
  return savedFileRows
    .map((row,index) => ({row,index}))
    .filter(({row}) => !search || String(row.order_name || '').toLocaleLowerCase().includes(search))
    .sort((a,b) => {
      const aSerial = a.row.serial == null ? '' : String(a.row.serial).trim();
      const bSerial = b.row.serial == null ? '' : String(b.row.serial).trim();
      if(!aSerial && bSerial) return 1;
      if(aSerial && !bSerial) return -1;
      const aNumber = Number(aSerial);
      const bNumber = Number(bSerial);
      const aIsNumber = aSerial !== '' && Number.isFinite(aNumber);
      const bIsNumber = bSerial !== '' && Number.isFinite(bNumber);
      if(aIsNumber && bIsNumber && aNumber !== bNumber) return bNumber - aNumber;
      if(aIsNumber !== bIsNumber) return aIsNumber ? -1 : 1;
      return savedFileSerialCollator.compare(bSerial,aSerial) || b.index - a.index;
    });
}

function renderSavedFileRows(){
  const body = document.getElementById('savedFileListBody');
  if(!body) return;
  const canEdit = Auth.isLoggedIn();
  const search = savedFileOrderFilter.trim().toLocaleLowerCase();
  const filteredRows = getFilteredSavedFileRows();
  const totalPages = Math.max(1,Math.ceil(filteredRows.length / SAVED_FILE_PAGE_SIZE));
  savedFileCurrentPage = Math.min(Math.max(1,savedFileCurrentPage),totalPages);
  const pageStart = (savedFileCurrentPage - 1) * SAVED_FILE_PAGE_SIZE;
  const pageRows = filteredRows.slice(pageStart,pageStart + SAVED_FILE_PAGE_SIZE);
  const pagination = document.getElementById('savedFilePagination');
  if(pagination) pagination.hidden = totalPages <= 1;
  const pageInfo = document.getElementById('savedFilePageInfo');
  if(pageInfo) pageInfo.textContent = `Trang ${savedFileCurrentPage} / ${totalPages}`;
  const previousButton = document.getElementById('savedFilePreviousPage');
  if(previousButton) previousButton.disabled = savedFileCurrentPage <= 1;
  const nextButton = document.getElementById('savedFileNextPage');
  if(nextButton) nextButton.disabled = savedFileCurrentPage >= totalPages;
  document.getElementById('savedFileCount').textContent = search
    ? `${filteredRows.length} / ${savedFileRows.length} dòng`
    : `${savedFileRows.length} dòng`;
  const emptyState = !savedFileRows.length
    ? canEdit ? '' : '<tr><td colspan="4" class="saved-file-empty">Chưa có dữ liệu.</td></tr>'
    : !filteredRows.length
      ? '<tr><td colspan="4" class="saved-file-empty">Không tìm thấy đơn hàng phù hợp.</td></tr>'
    : '';
  const rowsHtml = pageRows.map(({row,index}) => `<tr data-saved-file-row="${index}">
    <td>${escapeHtml(String(row.serial || index + 1))}</td>
    <td>${canEdit
      ? `<input aria-label="Tên đơn hàng dòng ${index+1}" data-saved-file-field="order_name" value="${escapeHtml(row.order_name)}" oninput="updateSavedFileField(${index},'order_name',this.value)">`
      : escapeHtml(row.order_name)}</td>
    <td>${canEdit
      ? `<input aria-label="Trạng thái dòng ${index+1}" data-saved-file-field="status" value="${escapeHtml(row.status)}" oninput="updateSavedFileField(${index},'status',this.value)">`
      : escapeHtml(row.status)}</td>
    <td>${canEdit ? `<button type="button" class="icon-btn danger" title="Xóa dòng" aria-label="Xóa dòng ${index+1}" onclick="removeSavedFileRow(${index})">🗑</button>` : ''}</td>
  </tr>`).join('');
  const draftHtml = canEdit && savedFileCurrentPage === 1 ? `<tr class="saved-file-draft-row" data-saved-file-row="${savedFileRows.length}" data-saved-file-draft="1">
    <td>＋</td>
    <td><input aria-label="Tên đơn hàng dòng mới" data-saved-file-field="order_name" value="${escapeHtml(savedFileDraft.order_name)}" placeholder="Nhập tên đơn hàng" oninput="updateSavedFileDraft('order_name',this.value)"></td>
    <td><input aria-label="Trạng thái dòng mới" data-saved-file-field="status" value="${escapeHtml(savedFileDraft.status)}" placeholder="Nhập trạng thái" oninput="updateSavedFileDraft('status',this.value)"></td>
    <td></td>
  </tr>` : '';
  body.innerHTML = emptyState + draftHtml + rowsHtml;
}

function changeSavedFilePage(delta){
  const totalPages = Math.max(1,Math.ceil(getFilteredSavedFileRows().length / SAVED_FILE_PAGE_SIZE));
  savedFileCurrentPage = Math.min(Math.max(1,savedFileCurrentPage + delta),totalPages);
  renderSavedFileRows();
}

function renderSavedFileBoxes(){
  const body = document.getElementById('savedFileBoxListBody');
  if(!body) return;
  const canEdit = Auth.isLoggedIn();
  const count = document.getElementById('savedFileBoxCount');
  if(count) count.textContent = `${savedFileBoxes.length} thùng`;
  if(!savedFileBoxes.length){
    body.innerHTML = '<tr><td colspan="7" class="saved-file-empty">Chưa có thùng lưu. Nhấn “Thêm thùng” để tạo mới.</td></tr>';
    return;
  }
  const fields = [
    ['box_name','Tên thùng'],
    ['orders','Đơn'],
    ['storage_location','Vị trí lưu'],
    ['date_time','Ngày giờ'],
    ['note','Ghi chú']
  ];
  body.innerHTML = savedFileBoxes.map((box,index) => `<tr data-saved-file-box-row="${index}">
    <td>${index + 1}</td>
    ${fields.map(([field,label]) => `<td>${canEdit
      ? field === 'orders'
        ? `<textarea aria-label="${label} thùng ${index+1}" data-saved-file-box-field="${field}" oninput="updateSavedFileBoxField(${index},'${field}',this.value)">${escapeHtml(box[field] || '')}</textarea>`
        : `<input ${field === 'date_time' ? 'type="datetime-local"' : 'type="text"'} aria-label="${label} thùng ${index+1}" data-saved-file-box-field="${field}" value="${escapeHtml(field === 'date_time' ? toSavedFileBoxDateTimeInput(box[field]) : box[field] || '')}" oninput="updateSavedFileBoxField(${index},'${field}',this.value)">`
      : `<div class="saved-file-box-static">${escapeHtml(field === 'date_time' ? formatSavedFileBoxDateTimeDisplay(box[field]) : box[field] || '')}</div>`}</td>`).join('')}
    <td><div class="saved-file-box-actions">
      <button type="button" class="btn btn-ghost" title="In thông tin thùng" aria-label="In thùng ${index+1}" onclick="printSavedFileBox(${index})">IN</button>
      ${canEdit ? `<button type="button" class="btn btn-ghost" title="Xóa thùng" aria-label="Xóa thùng ${index+1}" onclick="removeSavedFileBox(${index})">XÓA</button>` : ''}
    </div></td>
  </tr>`).join('');
}

async function loadSavedFileBoxes(){
  const message = document.getElementById('savedFileBoxMessage');
  if(message) message.textContent = 'Đang tải…';
  const response = await fetch(`${API}/saved-files/boxes`);
  const data = await response.json();
  if(!response.ok) throw new Error(data.error || 'Không tải được danh sách thùng lưu');
  savedFileBoxes = Array.isArray(data.boxes) ? data.boxes.map(box => ({...box})) : [];
  savedFileBoxesRevision += 1;
  renderSavedFileBoxes();
  if(message) message.textContent = '';
}

function addSavedFileBoxRow(){
  if(!Auth.isLoggedIn()){ openLogin(); return; }
  savedFileBoxes.push({
    box_name:'',
    orders:'',
    storage_location:'',
    date_time:formatSavedFileBoxDateTime(new Date()),
    note:''
  });
  renderSavedFileBoxes();
  const index = savedFileBoxes.length - 1;
  document.querySelector(`#savedFileBoxListBody tr[data-saved-file-box-row="${index}"] [data-saved-file-box-field="box_name"]`)?.focus();
}

function formatSavedFileBoxDateTime(date){
  const pad = value => String(value).padStart(2,'0');
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toSavedFileBoxDateTimeInput(value){
  const text = String(value || '').trim();
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if(isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T${isoMatch[4]}:${isoMatch[5]}`;
  const legacyMatch = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if(!legacyMatch) return '';
  const pad = part => String(part).padStart(2,'0');
  return `${legacyMatch[3]}-${pad(legacyMatch[2])}-${pad(legacyMatch[1])}T${pad(legacyMatch[4] || 0)}:${legacyMatch[5] || '00'}`;
}

function formatSavedFileBoxDateTimeDisplay(value){
  const inputValue = toSavedFileBoxDateTimeInput(value);
  const match = inputValue.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if(!match) return String(value || '');
  return `${Number(match[3])}.${Number(match[2])}.${match[1]} ${match[4]}:${match[5]}`;
}

function updateSavedFileBoxField(index,field,value){
  if(!Auth.isLoggedIn() || !savedFileBoxes[index] || !['box_name','orders','storage_location','date_time','note'].includes(field)) return;
  savedFileBoxes[index][field] = value;
  savedFileBoxesRevision += 1;
  scheduleSavedFileBoxesAutoSave();
}

function removeSavedFileBox(index){
  if(!Auth.isLoggedIn() || !savedFileBoxes[index]) return;
  if(!confirm(`Xóa thùng “${savedFileBoxes[index].box_name || 'chưa đặt tên'}”?`)) return;
  savedFileBoxes.splice(index,1);
  savedFileBoxesRevision += 1;
  renderSavedFileBoxes();
  scheduleSavedFileBoxesAutoSave();
}

function scheduleSavedFileBoxesAutoSave(){
  if(!Auth.isLoggedIn()) return;
  clearTimeout(savedFileBoxSaveTimer);
  savedFileBoxSaveTimer = null;
  if(savedFileBoxes.some(box => !String(box.box_name || '').trim())){
    const message = document.getElementById('savedFileBoxMessage');
    if(message) message.textContent = 'Nhập tên thùng để lưu; hoặc xóa dòng chưa hoàn tất.';
    return;
  }
  const message = document.getElementById('savedFileBoxMessage');
  if(message) message.textContent = 'Có thay đổi — đang chờ tự lưu…';
  savedFileBoxSaveTimer = setTimeout(() => {
    savedFileBoxSaveTimer = null;
    saveSavedFileBoxes();
  },500);
}

async function saveSavedFileBoxes(){
  if(!Auth.isLoggedIn()){ openLogin(); return false; }
  if(savedFileBoxes.some(box => !String(box.box_name || '').trim())) return false;
  if(savedFileBoxesSaving){
    savedFileBoxesSaveQueued = true;
    return savedFileBoxesSavePromise;
  }
  savedFileBoxesSaving = true;
  savedFileBoxesSavePromise = (async() => {
    let allSaved = true;
    do{
      savedFileBoxesSaveQueued = false;
      const saveBoxes = savedFileBoxes.map(box => ({...box}));
      const saveRevision = savedFileBoxesRevision;
      const message = document.getElementById('savedFileBoxMessage');
      if(message) message.textContent = 'Đang lưu…';
      try{
        const response = await fetch(`${API}/saved-files/boxes`, {
          method:'PUT',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({boxes:saveBoxes})
        });
        const data = await response.json();
        if(!response.ok) throw new Error(data.error || 'Không lưu được danh sách thùng');
        if(savedFileBoxesRevision === saveRevision && message){
          message.textContent = `Đã tự lưu ${saveBoxes.length} thùng.`;
        }
      }catch(error){
        allSaved = false;
        if(message) message.textContent = `Không thể tự lưu: ${error.message}`;
      }
    }while(savedFileBoxesSaveQueued);
    return allSaved;
  })();
  try{
    return await savedFileBoxesSavePromise;
  }finally{
    savedFileBoxesSaving = false;
    savedFileBoxesSavePromise = null;
    savedFileBoxesSaveQueued = false;
  }
}

function printSavedFileBox(index){
  const box = savedFileBoxes[index];
  if(!box) return;
  const printWindow = window.open('', '_blank', 'width=800,height=600');
  if(!printWindow){
    alert('Trình duyệt đã chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.');
    return;
  }
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(box.box_name)}</title>
    <style>
      @page{size:A5 landscape;margin:9mm}
      *{box-sizing:border-box}
      body{margin:0;color:#000;font-family:"Times New Roman",serif}
      .box-label{display:grid;width:100%;height:130mm;grid-template-rows:38mm 14mm 27mm 20mm 1fr;border:1px solid #222}
      .box-title{display:flex;align-items:center;justify-content:center;border-bottom:1px solid #222;font-size:28mm;line-height:1;font-weight:700;white-space:nowrap}
      .box-row{display:grid;grid-template-columns:32mm minmax(0,1fr);border-bottom:1px solid #222}
      .box-caption{display:flex;align-items:center;justify-content:center;border-right:1px solid #222;padding:2mm;text-align:center;font-size:3.5mm;font-weight:700}
      .box-value{display:flex;align-items:center;padding:1.5mm;font-size:6mm;font-weight:700;white-space:pre-wrap;overflow-wrap:anywhere}
      .box-orders .box-value{font-size:6.5mm}
      .box-note .box-caption{font-style:italic}
      .box-note .box-value{align-items:flex-start;font-weight:400;background:repeating-linear-gradient(to bottom,#fff 0,#fff 5.4mm,#ddd 5.5mm,#fff 5.7mm)}
    </style>
    </head><body><main class="box-label">
      <header class="box-title">${escapeHtml(box.box_name || '')}</header>
      <section class="box-row"><div class="box-caption">NGÀY LƯU</div><div class="box-value">${escapeHtml(formatSavedFileBoxDateTimeDisplay(box.date_time))}</div></section>
      <section class="box-row box-orders"><div class="box-caption">TÊN ĐƠN</div><div class="box-value">${escapeHtml(box.orders || '')}</div></section>
      <section class="box-row"><div class="box-caption">VỊ TRÍ LƯU GIỮ</div><div class="box-value">${escapeHtml(box.storage_location || '')}</div></section>
      <section class="box-row box-note"><div class="box-caption">GHI CHÚ :</div><div class="box-value">${escapeHtml(box.note || '')}</div></section>
    </main></body></html>`);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(),250);
}

function filterSavedFileRows(value){
  savedFileOrderFilter = value;
  savedFileCurrentPage = 1;
  renderSavedFileRows();
  const input = document.getElementById('savedFileOrderFilter');
  if(input) input.value = value;
}

function updateSavedFileField(index,field,value){
  if(savedFileYearSwitching || !Auth.isLoggedIn() || !savedFileRows[index] || !['serial','order_name','status'].includes(field)) return;
  savedFileRows[index][field] = value;
  savedFileRevision += 1;
  scheduleSavedFileAutoSave();
}

function updateSavedFileDraft(field,value){
  if(savedFileYearSwitching || !Auth.isLoggedIn() || !['serial','order_name','status'].includes(field)) return;
  savedFileDraft[field] = value;
  if(!savedFileDraft.serial.trim() && !savedFileDraft.order_name.trim()) return;

  const nextIndex = savedFileRows.length;
  const activeInput = document.activeElement;
  const cursorStart = activeInput?.selectionStart ?? value.length;
  const cursorEnd = activeInput?.selectionEnd ?? value.length;
  savedFileRows.push({
    serial:getNextSavedFileSerial(),
    order_name:savedFileDraft.order_name,
    status:savedFileDraft.status
  });
  savedFileDraft = { serial:'', order_name:'', status:'' };
  savedFileCurrentPage = 1;
  savedFileRevision += 1;
  renderSavedFileRows();
  const restoredInput = document.querySelector(`#savedFileListBody tr[data-saved-file-row="${nextIndex}"] [data-saved-file-field="${field}"]`);
  restoredInput?.focus();
  if(restoredInput && typeof restoredInput.setSelectionRange === 'function'){
    restoredInput.setSelectionRange(cursorStart,cursorEnd);
  }
  scheduleSavedFileAutoSave();
}

function getNextSavedFileSerial(){
  let hasNumericSerial = false;
  const maximum = savedFileRows.reduce((currentMaximum,row) => {
    const serial = Number(String(row.serial || '').trim());
    if(!Number.isFinite(serial)) return currentMaximum;
    hasNumericSerial = true;
    return Math.max(currentMaximum,serial);
  },0);
  return String(Math.floor(hasNumericSerial ? maximum : savedFileRows.length) + 1);
}

async function loadSavedFileRows(){
  populateSavedFileYears();
  const requestedYear = savedFileYear;
  const message = document.getElementById('savedFileMessage');
  if(message) message.textContent = 'Đang tải…';
  const response = await fetch(`${API}/saved-files?year=${encodeURIComponent(requestedYear)}`);
  const data = await response.json();
  if(!response.ok) throw new Error(data.error || 'Không tải được danh sách lưu file');
  if(requestedYear !== savedFileYear) return;
  savedFileRows = Array.isArray(data.rows) ? data.rows : [];
  savedFileRows = savedFileRows.map(row => ({...row}));
  savedFileDraft = { serial:'', order_name:'', status:'' };
  savedFileRevision += 1;
  renderSavedFileRows();
  if(message) message.textContent = '';
}

async function changeSavedFileYear(year){
  if(savedFileYearSwitching || savedFileImporting || year === savedFileYear) return;
  if(!/^YN\d{2}$/.test(year)){
    document.getElementById('savedFileYearSelect').value = savedFileYear;
    return;
  }
  if(savedFileDraft.serial.trim() || savedFileDraft.order_name.trim() || savedFileDraft.status.trim()){
    document.getElementById('savedFileYearSelect').value = savedFileYear;
    document.getElementById('savedFileMessage').textContent = 'Hoàn tất hoặc xóa dòng mới đang nhập trước khi đổi năm.';
    return;
  }
  const previousYear = savedFileYear;
  const previousRows = savedFileRows;
  const previousDraft = savedFileDraft;
  const previousPage = savedFileCurrentPage;
  const select = document.getElementById('savedFileYearSelect');
  const message = document.getElementById('savedFileMessage');
  savedFileYearSwitching = true;
  select.disabled = true;
  const hadPendingSave = savedFileSaveTimer !== null;
  clearTimeout(savedFileSaveTimer);
  savedFileSaveTimer = null;
  try{
    if(Auth.isLoggedIn() && (hadPendingSave || savedFileSaving)){
      const saved = await saveSavedFileRows();
      if(!saved) throw new Error('Không lưu được thay đổi hiện tại; vẫn giữ nguyên năm đang chọn.');
    }
    savedFileYear = year;
    savedFileOrderFilter = '';
    savedFileCurrentPage = 1;
    document.getElementById('savedFileOrderFilter').value = '';
    savedFileRows = [];
    savedFileDraft = { serial:'', order_name:'', status:'' };
    populateSavedFileYears();
    renderSavedFileRows();
    await loadSavedFileRows();
  }catch(error){
    savedFileYear = previousYear;
    savedFileRows = previousRows;
    savedFileDraft = previousDraft;
    savedFileCurrentPage = previousPage;
    populateSavedFileYears();
    renderSavedFileRows();
    if(message) message.textContent = `Không chuyển được danh sách: ${error.message}`;
  }finally{
    savedFileYearSwitching = false;
    select.disabled = false;
  }
}

function addSavedFileRow(){
  if(savedFileYearSwitching) return;
  if(!Auth.isLoggedIn()){ openLogin(); return; }
  savedFileCurrentPage = 1;
  renderSavedFileRows();
  document.querySelector('#savedFileListBody tr[data-saved-file-draft="1"] input[aria-label="Tên đơn hàng dòng mới"]')?.focus();
}

function removeSavedFileRow(index){
  if(savedFileYearSwitching || !Auth.isLoggedIn()) return;
  savedFileRows.splice(index,1);
  savedFileDraft = { serial:'', order_name:'', status:'' };
  savedFileRevision += 1;
  renderSavedFileRows();
  scheduleSavedFileAutoSave();
}

function scheduleSavedFileAutoSave(){
  if(savedFileYearSwitching || !Auth.isLoggedIn()) return;
  if(savedFileRows.some(row => !String(row.order_name || '').trim())){
    const message = document.getElementById('savedFileMessage');
    if(message) message.textContent = 'Tên đơn hàng không được để trống; nhập lại hoặc xóa dòng.';
    return;
  }
  clearTimeout(savedFileSaveTimer);
  const message = document.getElementById('savedFileMessage');
  if(message) message.textContent = 'Có thay đổi — đang chờ tự lưu…';
  savedFileSaveTimer = setTimeout(() => {
    savedFileSaveTimer = null;
    saveSavedFileRows();
  },500);
}

async function saveSavedFileRows(){
  if(!Auth.isLoggedIn()){ openLogin(); return false; }
  if(savedFileRows.some(row => !String(row.order_name || '').trim())) return false;
  if(savedFileSaving){
    savedFileSaveQueued = true;
    return savedFileSavePromise;
  }
  savedFileSaving = true;
  savedFileSavePromise = (async() => {
    let allSaved = true;
    do{
      savedFileSaveQueued = false;
      const saveYear = savedFileYear;
      const saveRows = savedFileRows.map(row => ({...row}));
      const saveRevision = savedFileRevision;
      const message = document.getElementById('savedFileMessage');
      if(message) message.textContent = 'Đang lưu…';
      try{
        const response = await fetch(`${API}/saved-files`, {
          method:'PUT',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({year:saveYear,rows:saveRows})
        });
        const data = await response.json();
        if(!response.ok) throw new Error(data.error || 'Không lưu được danh sách');
        if(savedFileYear === saveYear && savedFileRevision === saveRevision && message){
          message.textContent = `Đã tự lưu ${saveRows.length} dòng.`;
        }
      }catch(error){
        allSaved = false;
        if(savedFileYear === saveYear && message) message.textContent = `Không thể tự lưu: ${error.message}`;
      }
    }while(savedFileSaveQueued);
    return allSaved;
  })();
  try{
    return await savedFileSavePromise;
  }finally{
    savedFileSaving = false;
    savedFileSavePromise = null;
    savedFileSaveQueued = false;
  }
}

function openSavedFileImport(){
  if(savedFileYearSwitching) return;
  if(!Auth.isLoggedIn()){ openLogin(); return; }
  document.getElementById('savedFileImportInput')?.click();
}

function exportSavedFileWorkbook(){
  window.location.href = `${API}/saved-files/export.xlsx?year=${encodeURIComponent(savedFileYear)}`;
}

function printSavedFileA5(){
  if(!savedFileRows.length){
    alert('Chưa có dữ liệu để in A5.');
    return;
  }
  window.location.href = `${API}/saved-files/print-a5.pdf?year=${encodeURIComponent(savedFileYear)}`;
}

async function importSavedFileWorkbook(file){
  if(!file) return;
  if(savedFileYearSwitching) return;
  if(!Auth.isLoggedIn()){ openLogin(); return; }
  if(savedFileRows.length && !confirm(`Import Excel sẽ thay thế toàn bộ danh sách ${savedFileYear} hiện tại. Tiếp tục?`)) return;
  const message = document.getElementById('savedFileMessage');
  if(message) message.textContent = `Đang nhập file Excel cho ${savedFileYear}…`;
  clearTimeout(savedFileSaveTimer);
  savedFileSaveTimer = null;
  savedFileImporting = true;
  document.getElementById('savedFileYearSelect').disabled = true;
  try{
    const formData = new FormData();
    formData.append('file',file);
    formData.append('year',savedFileYear);
    const response = await fetch(`${API}/saved-files/import`,{method:'POST',body:formData});
    const data = await response.json();
    if(!response.ok) throw new Error(data.error || 'Không nhập được file Excel');
    savedFileRows = (data.rows || []).map(row => ({...row}));
    savedFileDraft = { serial:'', order_name:'', status:'' };
    savedFileCurrentPage = 1;
    savedFileRevision += 1;
    renderSavedFileRows();
    if(message) message.textContent = `Đã nhập ${data.imported} dòng vào ${savedFileYear} từ file Excel.`;
  }catch(error){
    if(message) message.textContent = `Lỗi: ${error.message}`;
    alert(`Không nhập được file Excel: ${error.message}`);
  }finally{
    savedFileImporting = false;
    document.getElementById('savedFileYearSelect').disabled = false;
  }
}

function formatBurnCalculatorValue(value){
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
}

function calculateBurnTime(){
  const readValue = id => {
    const input = document.getElementById(id);
    if(!input.value.trim()) return null;
    const value = input.valueAsNumber;
    return Number.isFinite(value) ? value : null;
  };
  const initialHeight = readValue('burnCalcInitialHeight');
  const initialWeight = readValue('burnCalcInitialWeight');
  const remainingHeight = readValue('burnCalcRemainingHeight');
  const remainingWeight = readValue('burnCalcRemainingWeight');
  const hours = readValue('burnCalcHours');
  const errors = [];
  const calculateMetric = (initial, remaining, unit, consumedId, rateId) => {
    const consumedEl = document.getElementById(consumedId);
    const rateEl = document.getElementById(rateId);
    consumedEl.textContent = '—';
    rateEl.textContent = '—';
    if(initial === null || remaining === null) return null;
    if(initial < 0 || remaining < 0){
      errors.push(`Thông số ${unit} không được nhỏ hơn 0.`);
      return null;
    }
    if(remaining > initial){
      errors.push(`Giá trị còn lại (${unit}) không thể lớn hơn giá trị ban đầu.`);
      return null;
    }
    const consumed = initial - remaining;
    consumedEl.textContent = `${formatBurnCalculatorValue(consumed)} ${unit}`;
    if(hours !== null && hours > 0){
      const rate = consumed / hours;
      rateEl.textContent = `${formatBurnCalculatorValue(rate)} ${unit}/h`;
      return rate;
    }
    return null;
  };

  const heightRate = calculateMetric(initialHeight, remainingHeight, 'mm', 'burnCalcConsumedHeight', 'burnCalcHeightRate');
  const weightRate = calculateMetric(initialWeight, remainingWeight, 'g', 'burnCalcConsumedWeight', 'burnCalcWeightRate');
  if(hours !== null && hours < 0) errors.push('Thời gian cháy không được nhỏ hơn 0.');
  else if(hours === 0) errors.push('Thời gian cháy phải lớn hơn 0 để tính Burn Rate.');

  const estimatedTime = document.getElementById('burnCalcEstimatedTime');
  estimatedTime.textContent = initialHeight !== null && heightRate > 0
    ? `~${formatBurnCalculatorValue(Math.round(initialHeight / heightRate))} h`
    : '—';
  const estimatedWeightTime = document.getElementById('burnCalcEstimatedWeightTime');
  estimatedWeightTime.textContent = initialWeight !== null && weightRate > 0
    ? `~${formatBurnCalculatorValue(Math.round(initialWeight / weightRate))} h`
    : '—';
  document.getElementById('burnCalcError').textContent = [...new Set(errors)].join(' ');
}

function resetBurnTimeCalculator(){
  ['burnCalcInitialHeight', 'burnCalcInitialWeight', 'burnCalcRemainingHeight', 'burnCalcRemainingWeight', 'burnCalcHours']
    .forEach(id => { document.getElementById(id).value = ''; });
  calculateBurnTime();
}

function switchView(view){
  const isHome = view === 'home';
  const isTests = view === 'tests';
  const isProducts = view === 'products';
  const isWeekly = view === 'weekly';
  const isMaster = view === 'master';
  const isPhotos = view === 'photos';
  const isPhotoCapture = view === 'photo-capture';
  const isCustomerCheck = view === 'customer-check';
  const isInspectionSchedule = view === 'inspection-schedule';
  const isSample = view === 'sample';
  const isSamplePhotoCapture = view === 'sample-photo-capture';
  const isBurnCalculator = view === 'burn-calculator';
  const isReportTemplates = view === 'report-templates';
  const isSavedFiles = view === 'saved-files';
  const isSettings = view === 'settings';
  document.getElementById('view-home').classList.toggle('hidden', !isHome);
  document.getElementById('view-tests').classList.toggle('hidden', !isTests);
  document.getElementById('view-products').classList.toggle('hidden', !isProducts);
  document.getElementById('view-weekly').classList.toggle('hidden', !isWeekly);
  document.getElementById('view-master').classList.toggle('hidden', !isMaster);
  document.getElementById('view-photos').classList.toggle('hidden', !isPhotos);
  const photoCaptureView = document.getElementById('view-photo-capture'); if(photoCaptureView) photoCaptureView.classList.toggle('hidden', !isPhotoCapture);
  const customerCheckView = document.getElementById('view-customer-check'); if(customerCheckView) customerCheckView.classList.toggle('hidden', !isCustomerCheck);
  const inspectionScheduleView = document.getElementById('view-inspection-schedule'); if(inspectionScheduleView) inspectionScheduleView.classList.toggle('hidden', !isInspectionSchedule);
  const sampleView = document.getElementById('view-sample'); if(sampleView) sampleView.classList.toggle('hidden', !isSample);
  const samplePhotoCaptureView = document.getElementById('view-sample-photo-capture'); if(samplePhotoCaptureView) samplePhotoCaptureView.classList.toggle('hidden', !isSamplePhotoCapture);
  const burnCalculatorView = document.getElementById('view-burn-calculator'); if(burnCalculatorView) burnCalculatorView.classList.toggle('hidden', !isBurnCalculator);
  const reportTemplatesView = document.getElementById('view-report-templates'); if(reportTemplatesView) reportTemplatesView.classList.toggle('hidden', !isReportTemplates);
  const savedFilesView = document.getElementById('view-saved-files'); if(savedFilesView) savedFilesView.classList.toggle('hidden', !isSavedFiles);
  document.getElementById('view-settings').classList.toggle('hidden', !isSettings);
  document.getElementById('tabHome').classList.toggle('active', isHome);
  document.getElementById('tabTests').classList.toggle('active', isTests);
  document.getElementById('tabProducts').classList.toggle('active', isProducts);
  document.getElementById('tabWeekly').classList.toggle('active', isWeekly);
  document.getElementById('tabMaster').classList.toggle('active', isMaster);
  document.getElementById('tabPhotos').classList.toggle('active', isPhotos);
  const tabCustomerCheck = document.getElementById('tabCustomerCheck'); if(tabCustomerCheck) tabCustomerCheck.classList.toggle('active', isCustomerCheck);
  const tabInspectionSchedule = document.getElementById('tabInspectionSchedule'); if(tabInspectionSchedule) tabInspectionSchedule.classList.toggle('active', isInspectionSchedule);
  const tabSample = document.getElementById('tabSample'); if(tabSample) tabSample.classList.toggle('active', isSample || isSamplePhotoCapture);
  const tabBurnCalculator = document.getElementById('tabBurnCalculator'); if(tabBurnCalculator) tabBurnCalculator.classList.toggle('active', isBurnCalculator);
  const tabReportTemplates = document.getElementById('tabReportTemplates'); if(tabReportTemplates) tabReportTemplates.classList.toggle('active', isReportTemplates);
  const tabSavedFiles = document.getElementById('tabSavedFiles'); if(tabSavedFiles) tabSavedFiles.classList.toggle('active', isSavedFiles);
  document.getElementById('tabSettings').classList.toggle('active', isSettings);
  if(isHome) loadHomeDashboard();
  if(isTests){ loadClientsAndPos().then(() => loadTable(false)).catch(console.error); }
 if(isProducts){ loadClientsAndPos().then(() => loadProducts(false, true)).catch(console.error); }
  if(isWeekly) loadWeeklyReport();
  if(isMaster){ loadMasterData(); loadClientsAndPos().catch(console.error); }
  if(isPhotos) loadPhotoGallery();
  if(isPhotoCapture){
    loadPhotoCaptureTests().catch(err => alert('Không tải được danh sách ảnh test: ' + err.message));
  }
  if(isCustomerCheck){
    loadClientsAndPos().then(async () => {
      await loadCustomerCheckOrders();
      await loadCustomerCheckCodes();
      renderCustomerCheckSchedule();
      renderCustomerCheckGrid();
    }).catch(err => alert('Không tải được danh sách đơn hàng: ' + err.message));
  }
  if(isInspectionSchedule){
    loadInspectionSchedules().catch(err => showInspectionScheduleMessage(err.message, true));
  }
  if(isSample){ loadSampleRefs(); loadSampleTests(); }
  if(isSamplePhotoCapture){
    loadSamplePendingCaptureTests().catch(err => alert('Không tải được danh sách test Pending: ' + err.message));
  }
  if(isReportTemplates) loadReportTemplates();
  if(isSavedFiles){
    loadSavedFileRows().catch(error => {
      const message = document.getElementById('savedFileMessage');
      if(message) message.textContent = `Không tải được danh sách: ${error.message}`;
    });
    loadSavedFileBoxes().catch(error => {
      const message = document.getElementById('savedFileBoxMessage');
      if(message) message.textContent = `Không tải được danh sách thùng: ${error.message}`;
    });
  }
  if(isSettings) loadSettings();
  startAutoRefresh();
}

// ==================== PRODUCTS ====================
function populateProductPoSelects(){
  const opts = (posCache || []).map(p => `<option value="${p.PO_Id}">${p.PO_Name} — ${p.Cus_Name || ''}</option>`).join('') || '<option value="">Chưa có PO nào</option>';
  const importPo = document.getElementById('prod_import_po'); if(importPo) importPo.innerHTML = opts;
  const addPo = document.getElementById('prod_add_po'); if(addPo) addPo.innerHTML = opts;
  const filterSearch = document.getElementById('prod_filter_po_search');
  const filterOptions = document.getElementById('prod_filter_po_options');
  if(filterSearch && filterOptions){
    const selectedId = filterSearch.dataset.poId || '';
    filterOptions.innerHTML = (posCache || []).map(p => `<option value="${escapeHtmlProd(getProductPoLabel(p))}"></option>`).join('');
    filterSearch.dataset.poId = (posCache || []).some(p => String(p.PO_Id) === selectedId) ? selectedId : '';
    updateProductPoFilterSummary();
  }
}
function getProductPoLabel(po){
  return `${po.PO_Name || po.po_number || ''} — ${po.Cus_Name || po.customer_name || ''}`.trim();
}
function escapeHtmlProd(str){ return String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function getSelectedProductPoIds(){
  const search = document.getElementById('prod_filter_po_search');
  if(!search) return [];
  const value = String(search.dataset.poId || '').trim();
  return value ? [value] : [];
}
function updateProductPoFilterSummary(){
  const search = document.getElementById('prod_filter_po_search');
  if(!search) return;
  const selected = getSelectedProductPoIds();
  const po = selected.length ? (posCache || []).find(p => String(p.PO_Id) === selected[0]) : null;
  const label = po ? `Đã chọn ${getProductPoLabel(po)}` : 'Tất cả đơn hàng';
  search.title = label;
  search.setAttribute('aria-description', label);
  if(document.activeElement !== search){
    search.value = po ? getProductPoLabel(po) : '';
  }
}

// Chuẩn hoá text để tìm không phân biệt dấu / hoa thường
function normalizeSearch(s){
  return String(s ?? '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/đ/g, 'd');
}

function highlightProductMatch(value, keyword){
  const raw = value == null ? '' : String(value);
  const text = raw.trim() === '' ? '—' : raw;
  if(!keyword) return escapeHtmlProd(text);
  const q = normalizeSearch(keyword);
  if(!q) return escapeHtmlProd(text);
  const match = normalizeSearch(text).includes(q);
  return match ? `<mark class="prod-match-highlight">${escapeHtmlProd(text)}</mark>` : escapeHtmlProd(text);
}

const PROD_PAGE_SIZE = 10;
let prodCurrentPage = readSavedPage('products');
let prodLastLoadedRows = [];
let prodCacheAll = [];
let prodCachePO = null;
let prodSelectedIds = new Set();

function invalidateProductCache(){ prodCacheAll = []; prodCachePO = null; }

function updateProductSelectionButtons(){
  const selectedCount = prodSelectedIds.size;
  const pdfBtn = document.getElementById('prod_labels_btn');
  const xlsxBtn = document.getElementById('prod_labels_xlsx_btn');
  const copyBtn = document.getElementById('prod_copy_selected_btn');
  if(pdfBtn){ pdfBtn.textContent = selectedCount ? `🗂️ Tem PDF (${selectedCount})` : '🗂️ Tem PDF'; }
  if(xlsxBtn){ xlsxBtn.textContent = selectedCount ? `📄 Tem Excel (${selectedCount})` : '📄 Tem Excel'; }
  if(copyBtn){ copyBtn.textContent = selectedCount ? `📋 Copy sang PO (${selectedCount})` : '📋 Copy sang PO'; }
}

function syncProductSelectionUI(){
  const selectAll = document.getElementById('prod_select_all');
  if(selectAll){
    const ids = prodLastLoadedRows.map(r => Number(r.Id));
    const hasRows = ids.length > 0;
    selectAll.checked = hasRows && ids.every(id => prodSelectedIds.has(id));
    selectAll.indeterminate = hasRows && ids.some(id => prodSelectedIds.has(id)) && !ids.every(id => prodSelectedIds.has(id));
  }
  updateProductSelectionButtons();
}

async function loadProducts(resetPage = true, forceRefresh = false){
  const tbody = document.getElementById('prod_table_body');
  const po_ids = getSelectedProductPoIds();
  const keyword = document.getElementById('prod_filter_code').value.trim();

  const needFetch = forceRefresh || !prodCacheAll.length;

  // Chỉ hiện loading khi thực sự phải fetch từ server
  if(needFetch) tbody.innerHTML = '<tr><td colspan="16" class="empty-state">Đang tải dữ liệu…</td></tr>';

  try{
    if(needFetch){
      prodCacheAll = await fetch(`${API}/products`).then(r => r.json());
    }

    // ---- Lọc CLIENT-SIDE trên TẤT CẢ các trường ----
    let rows = prodCacheAll;
    if(po_ids.length){
      const selectedPoIds = new Set(po_ids);
      rows = rows.filter(r => selectedPoIds.has(String(r.Order_Id || r.order_id || r.PO_Id || r.po_id)));
    }
    if(document.getElementById('prod_filter_untested').checked){
      rows = rows.filter(r => !Number(r.has_test));
    }
    if(keyword){
      const k = normalizeSearch(keyword);
      rows = rows.filter(r =>
        [
          r.Product_Code,
          r.po_number,
          r.Customer_PO_Code,
          r.Customer_Code,
          r.Size,
          r.Weight,
          r.Wick,
          r.Color,
          r.Fragrance,
          r.Diameter,
          r.Height,
          r.Notes,
          r.customer_name,
          getProductCustomerName(r)
        ].some(v => normalizeSearch(v).includes(k))
      );
    }

    prodLastLoadedRows = rows;
    if(resetPage) prodCurrentPage = 1;
    renderProductsPage();
    updateProductSearchHint(keyword, rows.length, prodCacheAll.length);
  } catch(_e){
    tbody.innerHTML = '<tr><td colspan="16" class="empty-state">Không tải được dữ liệu.</td></tr>';
  }
}

function getProductCustomerName(row){
  if(row.customer_name || row.Cus_Name || row.Customer_Name) return row.customer_name || row.Cus_Name || row.Customer_Name;
  const poId = row.Order_Id ?? row.order_id ?? row.PO_Id ?? row.po_id ?? row.OrderId;
  const poName = row.po_number || row.PO_Name || row.po_name;
  const match = (posCache || []).find(p => {
    const samePoId = poId != null && String(p.PO_Id) === String(poId);
    const samePoName = poName && String(p.PO_Name || p.po_number || '').trim() && String(p.PO_Name || p.po_number || '').trim() === String(poName).trim();
    return samePoId || samePoName;
  });
  return match ? (match.Cus_Name || match.customer_name || match.customerName || '') : '';
}

function updateProductSearchHint(keyword, found, total){
  const el = document.getElementById('prod_search_hint');
  if(!el) return;
  if(!keyword){ el.style.display = 'none'; el.textContent = ''; return; }
  el.style.display = 'inline-block';
  el.innerHTML = `<b>${found}</b>/${total} khớp &nbsp;<a href="#" onclick="event.preventDefault();clearProductSearch()" style="color:#187DCC;text-decoration:underline">Xoá</a>`;
}

function clearProductSearch(){
  document.getElementById('prod_filter_code').value = '';
  loadProducts(true);
}

function renderProductsPage(){
  const rows = prodLastLoadedRows;
  const tbody = document.getElementById('prod_table_body');
  const keyword = document.getElementById('prod_filter_code').value.trim();
  document.getElementById('prod_count_label').textContent = `${rows.length}`;
  document.getElementById('prod_count_footer').textContent = `${rows.length} sản phẩm`;
  document.getElementById('prod_po_count_label').textContent = new Set(rows.map(r => r.Order_Id || r.PO_Id || r.po_id || r.po_number).filter(Boolean)).size;
  const totalPages = Math.max(1, Math.ceil(rows.length / PROD_PAGE_SIZE));
  if(prodCurrentPage > totalPages) prodCurrentPage = totalPages;
  if(prodCurrentPage < 1) prodCurrentPage = 1;
  savePage('products', prodCurrentPage);
  if(!rows.length){
    tbody.innerHTML = '<tr><td colspan="16" class="empty-state">Chưa có sản phẩm nào.</td></tr>';
  } else {
    const start = (prodCurrentPage - 1) * PROD_PAGE_SIZE;
    const pageRows = rows.slice(start, start + PROD_PAGE_SIZE);
    tbody.innerHTML = pageRows.map(r => `<tr data-product-id="${Number(r.Id)}">
      <td data-label="Chọn"><input type="checkbox" class="prod-row-select" value="${r.Id}" ${prodSelectedIds.has(Number(r.Id)) ? 'checked' : ''} aria-label="Chọn ${escapeHtmlProd(r.Product_Code)}"></td>
      <td class="mono product-code-cell" data-label="Mã SP"><button type="button" class="product-code-btn" title="Tạo test hàng mẫu" onclick="event.preventDefault();createSampleTestFromProduct(${r.Id},${r.Order_Id || r.PO_Id || r.po_id},'${escapeHtmlProd(r.Product_Code)}','${escapeHtmlProd(r.Size || '')}','${escapeHtmlProd(r.Wick || '')}',${r.Diameter ?? 'null'},${r.Height ?? 'null'},'${escapeHtmlProd(r.Color || '')}','${escapeHtmlProd(r.Fragrance || '')}')">${highlightProductMatch(r.Product_Code, keyword)}</button></td>
      <td class="product-image-cell" data-label="Ảnh">${r.image_url ? `<button type="button" class="product-image-thumb" data-image="${escapeHtmlProd(r.image_url)}" data-code="${escapeHtmlProd(r.Product_Code)}" aria-label="Xem ảnh ${escapeHtmlProd(r.Product_Code)}"><img src="${escapeHtmlProd(r.image_url)}" alt="${escapeHtmlProd(r.Product_Code)}" loading="lazy"></button>` : '<span class="product-image-empty">—</span>'}</td>
      <td data-label="PO">${highlightProductMatch(r.po_number, keyword)}</td>
      <td data-label="Mã PO khách">${highlightProductMatch(r.Customer_PO_Code, keyword) || '—'}</td>
      <td data-label="Khách hàng">${highlightProductMatch(getProductCustomerName(r), keyword) || '—'}</td>
      <td data-label="Mã khách hàng">${highlightProductMatch(r.Customer_Code, keyword) || '—'}</td>
      <td data-label="Size">${highlightProductMatch(r.Size, keyword) || '—'}</td>
      <td class="mono" data-label="Weight">${highlightProductMatch(r.Weight, keyword)}</td>
      <td data-label="Wick">${highlightProductMatch(r.Wick, keyword) || '—'}</td>
      <td data-label="Color">${highlightProductMatch(r.Color, keyword) || '—'}</td>
      <td data-label="Fragrance">${highlightProductMatch(r.Fragrance, keyword) || '—'}</td>
      <td class="mono" data-label="Ø (mm)">${highlightProductMatch(r.Diameter, keyword) || '—'}</td>
      <td class="mono" data-label="H (mm)">${highlightProductMatch(r.Height, keyword) || '—'}</td>
      <td data-label="Ghi chú">${highlightProductMatch(r.Notes, keyword) || '—'}</td>
      <td data-label="Thao tác"><div class="row-actions" style="justify-content:center"><button type="button" class="icon-btn" title="Xem toàn bộ thông tin nhập từ đơn hàng" aria-label="Xem thông tin ${escapeHtmlProd(r.Product_Code)}" onclick="openProductDetails(${Number(r.Id)})">ⓘ</button><button type="button" class="icon-btn" title="Sửa" onclick="openProductEditModal(${r.Id})">✎</button><button type="button" class="icon-btn danger" title="Xóa" onclick="deleteProduct(${r.Id})">🗑</button></div></td></tr>`).join('');
  }
  document.getElementById('prod_page_label_top').textContent = `${prodCurrentPage} / ${totalPages}`;
  renderProductPagination(totalPages);
  syncProductSelectionUI();
}

const PRODUCT_DETAIL_GROUPS = [
  {
    title: 'Sản phẩm & đơn hàng',
    fields: [
      ['Mã sản phẩm', 'Product_Code'], ['Khách hàng', 'customer_name'], ['PO', 'po_number'],
      ['Ngày đặt hàng', 'po_date'], ['Ngày giao hàng', 'due_date'], ['Mã PO khách', 'Customer_PO_Code'],
      ['Mã khách hàng', 'Customer_Code'], ['Mã hàng phụ', 'sub_product_code'],
      ['Danh mục chính', 'main_category'], ['Danh mục', 'category'], ['Mô tả', 'description'],
      ['Size', 'Size'], ['Khối lượng (g)', 'Weight'], ['Số lượng đặt', 'order_quantity'],
      ['Tỷ lệ đóng gói bán lẻ', 'retail_pack_ratio'], ['Số lượng mỗi đơn vị', 'unit_quantity'],
      ['Quy trình thân cốc', 'container_process'], ['Màu thân cốc', 'container_color'],
      ['Mã quy trình nắp', 'lid_process'], ['Đường kính (mm)', 'Diameter'], ['Chiều cao (mm)', 'Height']
    ]
  },
  {
    title: 'Sáp, bấc & hương liệu',
    fields: [
      ['Màu sáp', 'Color'], ['Loại sáp', 'wax_material'], ['Phân loại sáp', 'wax_type'],
      ['Số lượng bấc', 'wick_count'], ['Bấc', 'Wick'], ['Khối lượng sáp mỗi sản phẩm (g)', 'individual_wax_weight_g'],
      ['Tổng khối lượng sáp (kg)', 'total_wax_weight_kg'], ['Hương liệu', 'fragrance_name'],
      ['Mã hương liệu', 'fragrance_code'], ['Nhà cung cấp hương liệu', 'fragrance_company'],
      ['Tỷ lệ hương liệu', 'fragrance_ratio'], ['Lượng hương liệu (ml)', 'fragrance_net_ml']
    ]
  },
  {
    title: 'Yêu cầu chất lượng & kiểm tra',
    fields: [
      ['Yêu cầu chất lượng', 'quality_requirement'], ['Loại hình kiểm hàng', 'inspection_type'],
      ['Yêu cầu kiểm hàng', 'inspection_requirement'], ['Yêu cầu test', 'test_requirement'],
      ['Yêu cầu lưu mẫu', 'sample_requirement']
    ]
  },
  {
    title: 'Đóng gói & phụ trách',
    fields: [
      ['Chi tiết đóng gói', 'packaging_detail'], ['Mã vạch thùng ngoài', 'outer_barcode'],
      ['Tỷ lệ đóng gói thùng ngoài', 'outer_pack_ratio'], ['Mã vạch hộp trong', 'inner_barcode'],
      ['Mã vạch bán lẻ', 'retail_barcode'], ['Nhân viên kinh doanh', 'salesperson'],
      ['Người theo dõi đơn', 'tracking_person'], ['Ghi chú đơn hàng', 'po_note'],
      ['Ghi chú sản phẩm', 'Notes'], ['File nguồn', 'source_file'], ['Dòng trong file', 'source_row']
    ]
  }
];

let productDetailsRequestId = 0;
function getProductDetailImageUrl(value){
  if(!value) return '';
  try{
    const url = new URL(String(value), window.location.origin);
    if(url.origin !== window.location.origin || !/^https?:$/.test(url.protocol) || !url.pathname.startsWith('/uploads/')) return '';
    return `${url.pathname}${url.search}${url.hash}`;
  }catch(_error){
    return '';
  }
}

function renderProductDetailMedia(data, tests){
  const productImage = getProductDetailImageUrl(data.image_url || data.Image_Url);
  const productCode = String(data.product_code || data.Product_Code || '');
  const matchingTests = (Array.isArray(tests) ? tests : []).filter(test =>
    Number(test.purchase_order_id ?? test.PO_Id) === Number(data.order_id ?? data.Order_Id) &&
    String(test.product_code || test.Product_Code || '').trim().toLowerCase() === productCode.trim().toLowerCase()
  );
  const testPhotoGroups = matchingTests.map(test => ({
    test,
    photos: (Array.isArray(test.photos) ? test.photos : [])
      .map(photo => ({ ...photo, safeUrl: getProductDetailImageUrl(photo.file_url) }))
      .filter(photo => photo.safeUrl)
  }));
  window._productDetailBurnPhotos = testPhotoGroups.flatMap(group => group.photos.map(photo => photo.safeUrl));
  let photoIndex = 0;
  const burnTestContent = matchingTests.length
    ? testPhotoGroups.map(({ test, photos }) => {
      const testId = test.id ?? test.Id;
      const title = [`Test #${testId}`, test.test_date || test.Test_date, test.result || test.Test_result].filter(Boolean).join(' · ');
      const photoContent = photos.length
        ? `<div class="product-detail-burn-photos">${photos.map((photo, index) => {
          const currentPhotoIndex = photoIndex++;
          return `<button type="button" class="product-detail-burn-image" aria-label="Mở ảnh đốt ${index + 1}" onclick="openProductDetailBurnImage(${currentPhotoIndex})"><img src="${escapeHtmlProd(photo.safeUrl)}" alt="Ảnh đốt ${index + 1}" loading="lazy"><span>Xem ảnh đốt ${index + 1}</span></button>`;
        }).join('')}</div>`
        : '<div class="empty-state">Test này chưa có ảnh đốt.</div>';
      return `<div class="product-detail-burn-test"><div class="product-detail-burn-test-title">${escapeHtmlProd(title)}</div>${photoContent}</div>`;
    }).join('')
    : '<div class="empty-state">Chưa có test đốt cho sản phẩm này.</div>';

  return `<div class="product-detail-media">
    <section class="product-detail-media-card"><h3>Ảnh sản phẩm</h3>${productImage
      ? `<a class="product-detail-image-link" href="${escapeHtmlProd(productImage)}" target="_blank" rel="noopener noreferrer"><img class="product-detail-product-image" src="${escapeHtmlProd(productImage)}" alt="Ảnh sản phẩm ${escapeHtmlProd(productCode)}" loading="lazy"><span>Mở ảnh sản phẩm</span></a>`
      : '<div class="empty-state">Chưa có ảnh sản phẩm.</div>'}</section>
    <section class="product-detail-media-card"><h3>Ảnh đốt</h3>${burnTestContent}</section>
  </div>`;
}

function openProductDetailBurnImage(index){
  const photos = Array.isArray(window._productDetailBurnPhotos) ? window._productDetailBurnPhotos : [];
  const url = photos[index];
  if(url) openLightbox(url, 'product-detail', photos);
}

function renderProductDetails(data){
  return PRODUCT_DETAIL_GROUPS.map(group => {
    const items = group.fields.map(([label, key]) => {
      const value = data[key];
      if(value === null || value === undefined || value === '') return '';
      return `<div class="product-detail-item"><span>${escapeHtmlProd(label)}</span><strong>${escapeHtmlProd(value)}</strong></div>`;
    }).filter(Boolean).join('');
    return items ? `<section class="product-detail-group"><h3>${escapeHtmlProd(group.title)}</h3><div class="product-detail-items">${items}</div></section>` : '';
  }).filter(Boolean).join('') || '<div class="empty-state">Sản phẩm này chưa có thông tin mở rộng.</div>';
}

async function openProductDetails(id){
  const requestId = ++productDetailsRequestId;
  const modal = document.getElementById('productDetailsModal');
  const content = document.getElementById('productDetailsContent');
  document.getElementById('productDetailsSubtitle').textContent = `Đang tải thông tin sản phẩm #${id}…`;
  content.innerHTML = '<div class="empty-state">Đang tải thông tin…</div>';
  modal.classList.add('show');
  document.body.classList.add('modal-open');
  try{
    const response = await fetch(`${API}/products/${encodeURIComponent(id)}`);
    const data = await response.json();
    if(!response.ok) throw new Error(data.error || `Lỗi HTTP ${response.status}`);
    if(requestId !== productDetailsRequestId) return;
    const productCode = data.product_code || data.Product_Code || '';
    const testsResponse = await fetch(`${API}/burn-tests?purchase_order_id=${encodeURIComponent(data.order_id)}&product_code=${encodeURIComponent(productCode)}`);
    const tests = await testsResponse.json();
    if(!testsResponse.ok) throw new Error(tests.error || `Không tải được ảnh đốt (HTTP ${testsResponse.status})`);
    if(!Array.isArray(tests)) throw new Error('Dữ liệu test đốt không hợp lệ');
    if(requestId !== productDetailsRequestId) return;
    document.getElementById('productDetailsTitle').textContent = `ℹ ${data.Product_Code || data.product_code || 'Thông tin sản phẩm'}`;
    document.getElementById('productDetailsSubtitle').textContent = `${data.po_number || 'Chưa có PO'} · ${data.customer_name || 'Chưa có khách hàng'}`;
    content.innerHTML = `${renderProductDetailMedia(data, tests)}<div class="product-detail-groups">${renderProductDetails(data)}</div>`;
  }catch(error){
    if(requestId !== productDetailsRequestId) return;
    document.getElementById('productDetailsSubtitle').textContent = `Không tải được thông tin sản phẩm #${id}`;
    content.innerHTML = `<div class="msg err show">${escapeHtmlProd(error.message || 'Lỗi không xác định')}</div>`;
  }
}

function closeProductDetailsModal(){
  productDetailsRequestId++;
  document.getElementById('productDetailsModal').classList.remove('show');
  window._productDetailBurnPhotos = [];
  if(!document.querySelector('.modal-overlay.show')) document.body.classList.remove('modal-open');
}

function renderProductPagination(totalPages){
  const pagination = document.getElementById('prod_pagination');
  if(!pagination) return;
  pagination.innerHTML = buildNumberedPaginationHtml(prodCurrentPage, totalPages);
}

function buildNumberedPaginationHtml(currentPage, totalPages){
  const button = (label, page, title, disabled = false, className = 'icon-btn') =>
    `<button type="button" class="${className}" data-page="${page}" title="${title}" aria-label="${title}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  let pageButtons = '';
  const addPage = page => {
    pageButtons += button(page, page, `Trang ${page}`, false, `icon-btn page-number${page === currentPage ? ' active' : ''}`);
  };
  const addGap = () => { pageButtons += '<span class="page-gap" aria-hidden="true">…</span>'; };

  if(totalPages <= 5){
    for(let page = 1; page <= totalPages; page++) addPage(page);
  }else if(currentPage <= 3){
    for(let page = 1; page <= 4; page++) addPage(page);
    addGap();
    addPage(totalPages);
  }else if(currentPage >= totalPages - 2){
    addPage(1);
    addGap();
    for(let page = totalPages - 3; page <= totalPages; page++) addPage(page);
  }else{
    addPage(1);
    addGap();
    for(let page = currentPage - 1; page <= currentPage + 1; page++) addPage(page);
    addGap();
    addPage(totalPages);
  }

  return button('|‹', 1, 'Trang đầu', currentPage <= 1) +
    button('‹', currentPage - 1, 'Trang trước', currentPage <= 1) +
    pageButtons +
    button('›', currentPage + 1, 'Trang sau', currentPage >= totalPages) +
    button('›|', totalPages, 'Trang cuối', currentPage >= totalPages);
}

function goToProductPage(page){
  const totalPages = Math.max(1, Math.ceil(prodLastLoadedRows.length / PROD_PAGE_SIZE));
  if(!Number.isInteger(page) || page < 1 || page > totalPages || page === prodCurrentPage) return;
  prodCurrentPage = page;
  savePage('products', prodCurrentPage);
  renderProductsPage();
}

document.getElementById('prod_pagination').addEventListener('click', event => {
  const button = event.target.closest('button[data-page]');
  if(button && !button.disabled) goToProductPage(Number(button.dataset.page));
});

function setProductSelectionForCurrentRows(checked){
  const currentIds = prodLastLoadedRows.map(r => Number(r.Id));
  currentIds.forEach(id => {
    if(checked) prodSelectedIds.add(id); else prodSelectedIds.delete(id);
  });
  renderProductsPage();
}

document.getElementById('prod_table_body').addEventListener('change', (event) => {
  const checkbox = event.target.closest('.prod-row-select');
  if(!checkbox) return;
  const id = Number(checkbox.value);
  if(checkbox.checked) prodSelectedIds.add(id); else prodSelectedIds.delete(id);
  syncProductSelectionUI();
});
document.getElementById('prod_table_body').addEventListener('click', (event) => {
  const button = event.target.closest('.product-image-thumb');
  if(button){
    openProductImage(button.dataset.image, button.dataset.code);
    return;
  }
  if(event.target.closest('button, a, input, select, textarea, label')) return;
  const row = event.target.closest('tr[data-product-id]');
  if(row) openProductEditModal(Number(row.dataset.productId));
});

document.getElementById('prod_select_all').addEventListener('change', (event) => {
  setProductSelectionForCurrentRows(event.target.checked);
});

document.getElementById('prod_select_all_btn').addEventListener('click', () => {
  setProductSelectionForCurrentRows(true);
});

document.getElementById('prod_clear_selection_btn').addEventListener('click', () => {
  setProductSelectionForCurrentRows(false);
});

function openProductCopyModal(){
  if(!prodSelectedIds.size){
    alert('Vui lòng chọn ít nhất một mã hàng.');
    return;
  }
  const selected = prodCacheAll.filter(p => prodSelectedIds.has(Number(p.Id)));
  document.getElementById('productCopySubtitle').textContent = `Sẽ copy ${selected.length} mã hàng; mã trùng trong PO đích sẽ được bỏ qua`;
  document.getElementById('productCopyPreview').innerHTML = `
    <table style="width:100%;border-collapse:collapse;font-size:12px">
      <thead><tr><th style="text-align:left;padding:8px;border-bottom:1px solid var(--line)">Mã SP</th><th style="text-align:left;padding:8px;border-bottom:1px solid var(--line)">PO nguồn</th><th style="text-align:left;padding:8px;border-bottom:1px solid var(--line)">Quy cách</th><th style="text-align:left;padding:8px;border-bottom:1px solid var(--line)">Mã khách</th></tr></thead>
      <tbody>${selected.map(p => `<tr><td style="padding:8px;border-bottom:1px solid var(--line)"><b>${escapeHtmlProd(p.Product_Code)}</b></td><td style="padding:8px;border-bottom:1px solid var(--line)">${escapeHtmlProd(p.po_number || '')}</td><td style="padding:8px;border-bottom:1px solid var(--line)">${escapeHtmlProd(p.Size || '—')}</td><td style="padding:8px;border-bottom:1px solid var(--line)">${escapeHtmlProd(p.Customer_Code || '—')}</td></tr>`).join('')}</tbody>
    </table>`;

  const poSelect = document.getElementById('productCopyTargetPo');
  const currentFilter = getSelectedProductPoIds()[0] || '';
  poSelect.innerHTML = '<option value="">-- Chọn PO đích --</option>' + (posCache || []).map(p =>
    `<option value="${p.PO_Id}"${String(p.PO_Id) === String(currentFilter) ? ' selected' : ''}>${escapeHtmlProd(getProductPoLabel(p))}</option>`
  ).join('');
  document.getElementById('productCopyCustomer').innerHTML = '<option value="">-- Chọn khách hàng --</option>' +
    (clientsCache || []).map(c => `<option value="${c.Cus_id}">${escapeHtmlProd(c.Cus_Name)}</option>`).join('');
  document.getElementById('productCopyPoNumber').value = '';
  document.getElementById('productCopyNewPoFields').style.display = 'none';
  document.getElementById('productCopyTargetPo').disabled = false;
  document.getElementById('productCopyMsg').textContent = '';
  document.getElementById('productCopyModal').classList.add('show');
  document.body.classList.add('modal-open');
}

function closeProductCopyModal(){
  document.getElementById('productCopyModal').classList.remove('show');
  if(!document.querySelector('.modal-overlay.show')) document.body.classList.remove('modal-open');
}

async function submitProductCopy(){
  const targetPoId = Number(document.getElementById('productCopyTargetPo').value || 0);
  const customerId = Number(document.getElementById('productCopyCustomer').value || 0);
  const poNumber = document.getElementById('productCopyPoNumber').value.trim();
  const newFieldsVisible = document.getElementById('productCopyNewPoFields').style.display !== 'none';
  const msg = document.getElementById('productCopyMsg');
  if(!targetPoId && (!newFieldsVisible || !customerId || !poNumber)){
    msg.textContent = '⚠ Chọn PO đích hoặc nhập đầy đủ khách hàng và số PO mới';
    return;
  }
  msg.textContent = 'Đang copy mã hàng...';
  try{
    const response = await fetch(`${API}/products/copy`, {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({
        product_ids: [...prodSelectedIds],
        target_po_id: newFieldsVisible ? 0 : targetPoId,
        customer_id: newFieldsVisible ? customerId : 0,
        po_number: newFieldsVisible ? poNumber : ''
      })
    });
    const data = await response.json();
    if(!response.ok) throw new Error(data.error || 'Không copy được mã hàng');
    let detail = `✓ Đã copy ${data.copied} mã vào PO ${data.target_po?.po_number || ''}.`;
    if(data.skipped?.length) detail += ` Bỏ qua ${data.skipped.length} mã trùng.`;
    if(data.image_errors?.length) detail += ` ${data.image_errors.length} mã không copy được ảnh.`;
    msg.textContent = detail;
    invalidateProductCache();
    await loadProducts(false, true);
    setTimeout(closeProductCopyModal, 900);
  }catch(err){
    msg.textContent = `⚠ ${err.message}`;
  }
}

document.getElementById('prod_copy_selected_btn').addEventListener('click', openProductCopyModal);
document.getElementById('productCopyClose').addEventListener('click', closeProductCopyModal);
document.getElementById('productCopyCancel').addEventListener('click', closeProductCopyModal);
document.getElementById('productCopySubmit').addEventListener('click', submitProductCopy);
document.getElementById('productCopyToggleNew').addEventListener('click', () => {
  const fields = document.getElementById('productCopyNewPoFields');
  const show = fields.style.display === 'none';
  fields.style.display = show ? 'grid' : 'none';
  document.getElementById('productCopyTargetPo').disabled = show;
  document.getElementById('productCopyToggleNew').textContent = show ? '← Chọn PO có sẵn' : '＋ Tạo PO mới';
});
document.getElementById('productCopyModal').addEventListener('click', event => {
  if(event.target.id === 'productCopyModal') closeProductCopyModal();
});

async function deleteProduct(id){
  if(!confirm('Xóa sản phẩm này?')) return;
  try{ const res = await fetch(`${API}/products/${id}`, { method:'DELETE' }); if(!res.ok && res.status !== 204) throw new Error('Xóa thất bại');
  invalidateProductCache
 await loadProducts(false, true);
 }catch(err){ alert(err.message); }
}

function closeProductTestMenu(){
  const m = document.getElementById('productTestMenu');
  if(m) m.remove();
  document.body.classList.remove('modal-open');
}

function openProductTestMenu(product){
  closeProductTestMenu();
  const p = product || {};
  const code = String(p.productCode || '').trim();
  const menu = document.createElement('div');
  menu.id = 'productTestMenu';
  menu.className = 'product-test-menu-overlay';
  menu.innerHTML = `
    <div class="product-test-menu-card" role="dialog" aria-modal="true" aria-labelledby="productTestMenuTitle">
      <div class="product-test-menu-head">
        <div>
          <span class="eyebrow">MÃ HÀNG</span>
          <h3 id="productTestMenuTitle">${escapeHtml(code)}</h3>
          <small>Chọn biểu mẫu Burn Test cần lập</small>
        </div>
        <button type="button" class="icon-btn" onclick="closeProductTestMenu()" title="Đóng">✕</button>
      </div>
      <div class="product-test-menu-options">
        <button type="button" class="product-test-option" onclick="openBurnTestFromProduct()">
          <span class="product-test-option-icon">🔥</span>
          <span><b>Burn Test — Nhật ký test</b><small>Mở form nhật ký Burn Test và tự điền thông tin mã hàng.</small></span>
          <span class="product-test-option-arrow">›</span>
        </button>
        <button type="button" class="product-test-option" onclick="openSampleTestFromProduct()">
          <span class="product-test-option-icon">🧪</span>
          <span><b>Burn Test Sample — Test mẫu</b><small>Tạo dòng test mẫu trong danh sách và tự điền mã hàng.</small></span>
          <span class="product-test-option-arrow">›</span>
        </button>
        <button type="button" class="product-test-option" onclick="openProductPhotoCaptureFromProduct().catch(err => alert('Không mở được chức năng chụp ảnh test: ' + err.message))">
          <span class="product-test-option-icon">📷</span>
          <span><b>Chụp ảnh test</b><small>Mở danh sách Burn Test đang chờ và chọn đúng mã hàng, PO này.</small></span>
          <span class="product-test-option-arrow">›</span>
        </button>
      </div>
      <div class="product-test-menu-foot"><button type="button" class="btn btn-ghost" onclick="closeProductTestMenu()">Đóng</button></div>
    </div>`;
  document.body.appendChild(menu);
  window._productTestOpts = p;
  menu.addEventListener('click', e => { if(e.target === menu) closeProductTestMenu(); });
}

async function openBurnTestFromProduct(){
  const p = window._productTestOpts || {};
  closeProductTestMenu();
  try{
    const poId = Number(p.poId || p.orderId || p.Order_Id || p.PO_Id || p.po_id);
    if(!poId) throw new Error('Sản phẩm chưa có PO hợp lệ.');

    prepareNewTest();
    await setPOSelection(poId);

    document.getElementById('product_code').value = p.productCode || '';
    document.getElementById('diameter').value = p.diameter ?? '';
    document.getElementById('height').value = p.height ?? '';
    document.getElementById('color').value = p.color || '';
    document.getElementById('frag').value = p.fragrance || '';
    document.getElementById('wick').value = p.wick || '';
    tryAutofillFromProductCode();
    document.getElementById('product_code').focus();
  }catch(err){
    alert('Không mở được form Burn Test: ' + err.message);
  }
}

async function openSampleTestFromProduct(){
  const p = window._productTestOpts || {};
  closeProductTestMenu();
  try{
    if(typeof loadSampleRefs === 'function') await loadSampleRefs();
    await addSampleTestRow({
      product_code: p.productCode || '',
      product_name: p.size || p.productCode || '',
      size: p.size || '',
      wick_spec: p.wick || '',
      purchase_order_id: p.poId || p.orderId || p.Order_Id || p.PO_Id || p.po_id || null
    });
  }catch(err){
    alert('Không mở được form Burn Test Sample: ' + err.message);
  }
}

async function createSampleTestFromProduct(productId, poId, productCode, size, wick, diameter, height, color, fragrance){
  openProductTestMenu({
    productId,
    poId,
    productCode,
    size,
    wick,
    diameter,
    height,
    color,
    fragrance
  });
}

async function openProductPhotoCapture(purchaseOrderId, productCode){
  const code = String(productCode || '').trim();
  const orderId = String(purchaseOrderId || '').trim();
  if(!code || !orderId) throw new Error('Không xác định được mã hàng hoặc PO của sản phẩm.');

  await loadPhotoCaptureTests();
  const matchingTests = photoCaptureRows.filter(row =>
    String(row.Product_Code || row.product_code || '').trim().toLowerCase() === code.toLowerCase() &&
    String(row.purchase_order_id || row.PO_Id || row.po_id || '').trim() === orderId
  );
  if(!matchingTests.length){
    alert(`Chưa có Burn Test đang chờ chụp ảnh cho mã ${code} trong PO này. Vui lòng tạo Burn Test trước.`);
    return;
  }

  const selectedId = Number(matchingTests[0].Id || matchingTests[0].id);
  const search = document.getElementById('photoCaptureSearch');
  if(search){
    search.value = code;
    syncPhotoCaptureSearchClear();
  }
  photoCaptureSelectedId = selectedId;
  switchView('photo-capture');
  selectPhotoCaptureTest(selectedId);
  document.querySelector(`[data-photo-capture-id="${selectedId}"]`)?.scrollIntoView({ block: 'nearest' });
}

async function openProductPhotoCaptureFromProduct(){
  const p = window._productTestOpts || {};
  closeProductTestMenu();
  await openProductPhotoCapture(
    p.poId || p.orderId || p.Order_Id || p.PO_Id || p.po_id,
    p.productCode
  );
}

document.getElementById('prod_import_btn').addEventListener('click', async () => {
  const msg = document.getElementById('prod_import_msg');
  msg.className = 'import-result-box'; msg.textContent = '';
  const fileInput = document.getElementById('prod_import_file');
  const file = fileInput.files[0];
  if(!file){ msg.textContent = 'Vui lòng chọn file Excel.'; msg.className = 'import-result-box err'; return; }
  const btn = document.getElementById('prod_import_btn'); const original = btn.textContent;
  const isPreview = btn.dataset.confirmed !== '1';
  btn.disabled = true; btn.textContent = isPreview ? 'Đang xem trước...' : 'Đang import...';
  try{
    const fd = new FormData(); fd.append('file', file);
    const res = await fetch(`${API}/products/import${isPreview ? '?preview=1' : ''}`, { method:'POST', body: fd });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Import thất bại');
    if(isPreview){
      const previewLines = (data.rows || []).slice(0, 10).map(row =>
        `${row.row}: ${row.po_number} / ${row.product_code} / ${row.action === 'CREATE' ? 'Tạo mới' : 'Sẽ cập nhật'} / ${row.will_update_po ? 'Cập nhật PO' : row.will_create_po ? 'Tạo PO' : 'PO hiện có'}`
      );
      msg.innerHTML = `✓ Preview: <b>${data.row_count}</b> dòng • Tạo mới: <b>${data.create_count}</b> • Sẽ cập nhật: <b>${data.update_count}</b>` +
        ` • Tạo khách: <b>${data.create_customer_count}</b> • Tạo PO: <b>${data.create_po_count}</b> • Cập nhật PO: <b>${data.update_po_count || 0}</b>` +
        '<br><small>PO đã có sẽ cập nhật các trường có dữ liệu trong file; ô trống giữ nguyên giá trị hiện tại.</small>' +
        (previewLines.length ? `<br><small>${previewLines.join('<br>')}</small>` : '') +
        (data.row_count > 10 ? '<br><small>Chỉ hiển thị 10 dòng đầu.</small>' : '');
      msg.className = 'import-result-box ok';
      btn.dataset.confirmed = '1';
      btn.textContent = '✓ Xác nhận import';
      return;
    }
    msg.innerHTML = `✓ Import xong: tạo mới <b>${data.imported}</b>, cập nhật <b>${data.updated || 0}</b> mã hàng • Ảnh: ${data.imported_images || 0} • Khách mới: ${data.created_customers} • PO mới: ${data.created_pos} • PO cập nhật: ${data.updated_pos || 0}` + (data.skipped_rows?.length ? ` • ${data.skipped_rows.length} dòng bỏ qua` : '') + (data.image_errors?.length ? ` • Lỗi ${data.image_errors.length} ảnh ở dòng: ${data.image_errors.join(', ')}` : '');
    msg.className = 'import-result-box ok';
    fileInput.value = ''; document.getElementById('prod_import_file_name').textContent = 'Đã import xong';
    btn.dataset.confirmed = '0';
    await loadClientsAndPos(); await loadMasterData(); 
   invalidateProductCache();
  await loadProducts(false, true);
    setTimeout(() => closeProductImportModal(), 500);
  } catch(err){ msg.textContent = err.message; msg.className = 'import-result-box err'; btn.dataset.confirmed = '0'; }
  finally{ btn.disabled = false; if(btn.dataset.confirmed !== '1') btn.textContent = '⇩ Preview & Import'; }
});
function parseSizeToDimensionsPreview(size){
  if(!size) return { diameter_mm: null, height_mm: null };
  const str = String(size).trim();
  const isCm = /cm\s*$/i.test(str) && !/mm\s*$/i.test(str);
  const factor = isCm ? 10 : 1;
  const dPrefixMatch = str.match(/^\s*[DØ]\s*(\d+(?:[.,]\d+)?)/i);
  const leadMatch = str.match(/^\s*(\d+(?:[.,]\d+)?)/);
  const diameterRaw = dPrefixMatch ? dPrefixMatch[1] : (leadMatch ? leadMatch[1] : null);
  const hPrefixMatch = str.match(/H\s*(\d+(?:[.,]\d+)?)/i);
  const xMatch = str.match(/[xX×]\s*(\d+(?:[.,]\d+)?)/);
  const heightRaw = hPrefixMatch ? hPrefixMatch[1] : (xMatch ? xMatch[1] : null);
  return { diameter_mm: diameterRaw !== null ? Number(diameterRaw.replace(',','.')) * factor : null, height_mm: heightRaw !== null ? Number(heightRaw.replace(',','.')) * factor : null };
}
document.getElementById('prod_add_size').addEventListener('input', (e) => {
  const dims = parseSizeToDimensionsPreview(e.target.value);
  document.getElementById('prod_add_diameter').value = dims.diameter_mm ?? '';
  document.getElementById('prod_add_height').value = dims.height_mm ?? '';
});
let productImageFile = null;
let productImageExistingUrl = '';
let productImageRemoveRequested = false;
let productImageObjectUrl = '';
function setProductImagePreview(url = '', file = null){
  if(productImageObjectUrl) URL.revokeObjectURL(productImageObjectUrl);
  productImageObjectUrl = file ? URL.createObjectURL(file) : '';
  const preview = document.getElementById('prod_image_preview');
  const dropzone = document.getElementById('prod_image_dropzone');
  const imageUrl = productImageObjectUrl || url;
  preview.src = imageUrl;
  dropzone.classList.toggle('has-image', !!imageUrl);
}
function chooseProductImage(file){
  if(!file) return;
  if(!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)){ alert('Vui lòng chọn ảnh JPG, PNG, WEBP hoặc GIF.'); return; }
  productImageFile = file;
  productImageRemoveRequested = false;
  setProductImagePreview('', file);
}
function resetProductImage(){
  productImageFile = null;
  productImageExistingUrl = '';
  productImageRemoveRequested = false;
  document.getElementById('prod_image_file').value = '';
  setProductImagePreview();
}
const productImageDropzone = document.getElementById('prod_image_dropzone');
const productImageInput = document.getElementById('prod_image_file');
productImageDropzone.addEventListener('click', (event) => {
  if(!event.target.closest('#prod_image_remove_btn')) productImageInput.click();
});
productImageDropzone.addEventListener('keydown', (event) => {
  if(event.key === 'Enter' || event.key === ' '){ event.preventDefault(); productImageInput.click(); }
});
productImageInput.addEventListener('change', () => chooseProductImage(productImageInput.files[0]));
productImageDropzone.addEventListener('dragover', (event) => { event.preventDefault(); productImageDropzone.classList.add('is-over'); });
productImageDropzone.addEventListener('dragleave', (event) => {
  if(!productImageDropzone.contains(event.relatedTarget)) productImageDropzone.classList.remove('is-over');
});
productImageDropzone.addEventListener('drop', (event) => {
  event.preventDefault();
  productImageDropzone.classList.remove('is-over');
  chooseProductImage(event.dataTransfer.files[0]);
});
document.getElementById('prod_image_remove_btn').addEventListener('click', (event) => {
  event.stopPropagation();
  productImageRemoveRequested = !!productImageExistingUrl;
  productImageFile = null;
  productImageInput.value = '';
  setProductImagePreview();
});
function openProductImage(url, code){
  const lightbox = document.getElementById('productImageLightbox');
  document.getElementById('productLightboxImage').src = url;
  document.getElementById('productLightboxImage').alt = code || 'Ảnh sản phẩm';
  lightbox.classList.add('show');
  document.body.classList.add('modal-open');
}
function closeProductImage(){
  document.getElementById('productImageLightbox').classList.remove('show');
  document.getElementById('productLightboxImage').removeAttribute('src');
  if(!document.querySelector('.modal-overlay.show')) document.body.classList.remove('modal-open');
}
document.getElementById('productLightboxClose').addEventListener('click', closeProductImage);
document.getElementById('productImageLightbox').addEventListener('click', (event) => {
  if(event.target.id === 'productImageLightbox') closeProductImage();
});
document.addEventListener('keydown', (event) => { if(event.key === 'Escape') closeProductImage(); });
document.getElementById('prod_add_btn').addEventListener('click', async () => {
  const msg = document.getElementById('prod_add_msg');
  msg.className = 'msg'; msg.textContent = '';
  const editId = document.getElementById('prod_edit_id').value;
  const isEdit = !!editId;
  const payload = { order_id: document.getElementById('prod_add_po').value, product_code: document.getElementById('prod_add_code').value.trim(), customer_po_code: document.getElementById('prod_add_customer_po_code').value.trim(), customer_code: document.getElementById('prod_add_customer_code').value.trim(), size: document.getElementById('prod_add_size').value.trim(), weight: document.getElementById('prod_add_weight').value, wick: document.getElementById('prod_add_wick').value.trim(), color: document.getElementById('prod_add_color').value.trim(), fragrance: document.getElementById('prod_add_frag').value.trim(), notes: document.getElementById('prod_add_notes').value.trim() };
  if(!payload.order_id || !payload.product_code){ msg.textContent = 'Vui lòng chọn PO và nhập mã sản phẩm.'; msg.className = 'msg err show'; return; }
  const btn = document.getElementById('prod_add_btn'); const original = btn.textContent;
  btn.disabled = true; btn.textContent = isEdit ? 'Đang cập nhật...' : 'Đang thêm...';
  try{
    const url = isEdit ? `${API}/products/${editId}` : `${API}/products`;
    const method = isEdit ? 'PUT' : 'POST';
    const formData = new FormData();
    Object.entries(payload).forEach(([key, value]) => formData.append(key, value ?? ''));
    if(productImageFile) formData.append('image', productImageFile);
    if(isEdit && productImageRemoveRequested && !productImageFile) formData.append('remove_image', '1');
    const res = await fetch(url, { method, body: formData });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || (isEdit ? 'Cập nhật thất bại' : 'Thêm thất bại'));
    msg.textContent = isEdit ? '✓ Đã cập nhật sản phẩm.' : '✓ Đã thêm sản phẩm.';
    msg.className = 'msg ok show';
    ['prod_add_code','prod_add_customer_po_code','prod_add_customer_code','prod_add_size','prod_add_weight','prod_add_wick','prod_add_color','prod_add_frag','prod_add_diameter','prod_add_height','prod_add_notes'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('prod_edit_id').value = '';
    resetProductImage();
    invalidateProductCache();
    await loadProducts(false, true);
    setTimeout(() => closeProductAddModal(), 350);
  } catch(err){ msg.textContent = err.message; msg.className = 'msg err show'; }
  finally{ btn.disabled = false; btn.textContent = original; }
});
document.getElementById('prod_refresh_btn').addEventListener('click', () => {
  invalidateProductCache();
  loadProducts(false, true);
});
document.getElementById('prod_report_btn').addEventListener('click', async () => {
  const poIds = getSelectedProductPoIds();
  if(!poIds.length){ alert('Vui lòng chọn Đơn hàng / PO trước khi xuất báo cáo.'); return; }
  const poId = poIds[0];
  const btn = document.getElementById('prod_report_btn'); const old = btn.textContent;
  btn.disabled = true; btn.textContent = 'Đang xuất...';
  try{
    const res = await fetch(`${API}/products/report/${encodeURIComponent(poId)}.xlsx`);
    if(!res.ok){ const d = await res.json().catch(() => ({})); throw new Error(d.error || 'Xuất báo cáo thất bại'); }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = m ? decodeURIComponent(m[1]) : 'BaoCaoSanPham.xlsx';
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch(err){ alert(err.message); }
  finally{ btn.disabled = false; btn.textContent = old; }
});
async function downloadProductLabels(format){
  const selectedIds = [...prodSelectedIds];
  const poIds = getSelectedProductPoIds();
  const btn = format === 'pdf' ? document.getElementById('prod_labels_btn') : document.getElementById('prod_labels_xlsx_btn');
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = 'Đang tạo tem...';
  try{
    let url = '';
    if(selectedIds.length){
      const ids = selectedIds.join(',');
      url = `${API}/products/labels/selected.${format}?ids=${encodeURIComponent(ids)}`;
    } else {
      if(!poIds.length){ alert('Vui lòng chọn Đơn hàng / PO hoặc đánh dấu sản phẩm cần in tem.'); return; }
      const poId = poIds[0];
      url = `${API}/products/labels/${encodeURIComponent(poId)}.${format}`;
    }
    const res = await fetch(url);
    if(!res.ok){ const d = await res.json().catch(() => ({})); throw new Error(d.error || 'Tạo tem thất bại'); }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = m ? decodeURIComponent(m[1]) : `InTem_A5.${format}`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch(err){ alert(err.message); }
  finally{ btn.disabled = false; btn.textContent = old; }
}
async function downloadCustomerProductCodes(){
  const selectedIds = [...prodSelectedIds];
  const poIds = getSelectedProductPoIds();
  const btn = document.getElementById('prod_customer_codes_xlsx_btn');
  const old = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Đang tạo file...';
  try{
    let url = '';
    if(selectedIds.length){
      url = `${API}/products/labels/customer-codes/selected.xlsx?ids=${encodeURIComponent(selectedIds.join(','))}`;
    }else{
      if(!poIds.length){ alert('Vui lòng chọn Đơn hàng / PO hoặc đánh dấu sản phẩm cần in.'); return; }
      url = `${API}/products/labels/customer-codes/po.xlsx?po_ids=${encodeURIComponent(poIds.join(','))}`;
    }
    const res = await fetch(url);
    if(!res.ok){ const data = await res.json().catch(() => ({})); throw new Error(data.error || 'Tạo file mã PO khách / SKU thất bại'); }
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const match = cd.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = match ? decodeURIComponent(match[1]) : 'Ma_PO_Khach_SKU_A5.xlsx';
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }catch(err){ alert(err.message); }
  finally{ btn.disabled = false; btn.textContent = old; }
}
document.getElementById('prod_labels_btn').addEventListener('click', () => downloadProductLabels('pdf'));
document.getElementById('prod_labels_xlsx_btn').addEventListener('click', () => downloadProductLabels('xlsx'));
document.getElementById('prod_customer_codes_xlsx_btn').addEventListener('click', downloadCustomerProductCodes);
const prodFilterPoSearch = document.getElementById('prod_filter_po_search');
if(prodFilterPoSearch){
  prodFilterPoSearch.addEventListener('input', () => {
    const typedLabel = prodFilterPoSearch.value.trim();
    const match = (posCache || []).find(p => getProductPoLabel(p).toLocaleLowerCase() === typedLabel.toLocaleLowerCase());
    prodFilterPoSearch.dataset.poId = match ? String(match.PO_Id) : '';
    updateProductPoFilterSummary();
  });
  prodFilterPoSearch.addEventListener('change', () => {
    const typedLabel = prodFilterPoSearch.value.trim();
    const match = (posCache || []).find(p => getProductPoLabel(p).toLocaleLowerCase() === typedLabel.toLocaleLowerCase());
    prodFilterPoSearch.dataset.poId = match ? String(match.PO_Id) : '';
    updateProductPoFilterSummary();
    loadProducts();
  });
}
document.getElementById('prod_filter_untested').addEventListener('change', () => loadProducts());
document.getElementById('prod_filter_code').addEventListener('input', () => { clearTimeout(window._pft); window._pft = setTimeout(() => loadProducts(), 350); });

let prodEditMode = false;
function openProductAddModal(){
  prodEditMode = false;
  document.getElementById('prod_edit_id').value = '';
  document.getElementById('productAddTitle').textContent = '＋ Thêm sản phẩm';
  const sub = document.getElementById('productAddSubtitle'); if(sub) sub.textContent = 'Nhập thông tin sản phẩm mới vào Product Master';
  document.getElementById('prod_add_btn').textContent = '✓ Thêm sản phẩm';
  resetProductImage();
  document.getElementById('productAddModal').classList.add('show');
  document.body.classList.add('modal-open');
  populateProductPoSelects();
  setTimeout(() => document.getElementById('prod_add_code').focus(), 60);
}
function openProductEditModal(id){
  const p = (prodLastLoadedRows || []).find(x => Number(x.Id) === Number(id));
  if(!p){ alert('Không tìm thấy sản phẩm #' + id); return; }
  prodEditMode = true;
  document.getElementById('prod_edit_id').value = p.Id;
  document.getElementById('productAddTitle').textContent = '✎ Sửa sản phẩm #' + p.Id;
  const sub = document.getElementById('productAddSubtitle'); if(sub) sub.textContent = 'Cập nhật thông tin sản phẩm trong Product Master';
  document.getElementById('prod_add_btn').textContent = '✓ Cập nhật';
  document.getElementById('productAddModal').classList.add('show');
  document.body.classList.add('modal-open');
  populateProductPoSelects();
  const poId = p.Order_Id || p.order_id || p.PO_Id || p.po_id || '';
  const poSelect = document.getElementById('prod_add_po');
  if(poId && !Array.from(poSelect.options).some(o => String(o.value) === String(poId))){
    const opt = document.createElement('option'); opt.value = poId; opt.textContent = p.po_number || ('PO #' + poId); poSelect.appendChild(opt);
  }
  poSelect.value = poId;
  document.getElementById('prod_add_code').value = p.Product_Code || '';
  document.getElementById('prod_add_customer_po_code').value = p.Customer_PO_Code || '';
  document.getElementById('prod_add_customer_code').value = p.Customer_Code || '';
  document.getElementById('prod_add_size').value = p.Size || '';
  document.getElementById('prod_add_weight').value = p.Weight ?? '';
  document.getElementById('prod_add_wick').value = p.Wick || '';
  document.getElementById('prod_add_color').value = p.Color || '';
  document.getElementById('prod_add_frag').value = p.Fragrance || '';
  document.getElementById('prod_add_diameter').value = p.Diameter ?? '';
  document.getElementById('prod_add_height').value = p.Height ?? '';
  document.getElementById('prod_add_notes').value = p.Notes || '';
  productImageExistingUrl = p.image_url || '';
  productImageFile = null;
  productImageRemoveRequested = false;
  document.getElementById('prod_image_file').value = '';
  setProductImagePreview(productImageExistingUrl);
  const msg = document.getElementById('prod_add_msg'); msg.className = 'msg'; msg.textContent = '';
  setTimeout(() => document.getElementById('prod_add_code').focus(), 60);
}
function closeProductAddModal(){
  document.getElementById('productAddModal').classList.remove('show');
  if(!document.querySelector('.modal-overlay.show')) document.body.classList.remove('modal-open');
  const msg = document.getElementById('prod_add_msg'); msg.className = 'msg'; msg.textContent = '';
  prodEditMode = false;
  document.getElementById('prod_edit_id').value = '';
  resetProductImage();
}
function resetProductAddForm(){
  ['prod_add_code','prod_add_customer_po_code','prod_add_customer_code','prod_add_size','prod_add_weight','prod_add_wick','prod_add_color','prod_add_frag','prod_add_diameter','prod_add_height','prod_add_notes'].forEach(id => { const el = document.getElementById(id); if(el) el.value = ''; });
  const msg = document.getElementById('prod_add_msg'); msg.className = 'msg'; msg.textContent = '';
  document.getElementById('prod_edit_id').value = '';
  prodEditMode = false;
  resetProductImage();
}
function openProductImportModal(){
  document.getElementById('productImportModal').classList.add('show');
  document.body.classList.add('modal-open');
  document.getElementById('prod_import_file_name').textContent = 'Chưa chọn file';
  setTimeout(() => document.getElementById('prod_choose_file_btn').focus(), 60);
}
function closeProductImportModal(){
  document.getElementById('productImportModal').classList.remove('show');
  if(!document.querySelector('.modal-overlay.show')) document.body.classList.remove('modal-open');
}
document.getElementById('prod_open_add_btn').addEventListener('click', () => { resetProductAddForm(); openProductAddModal(); });
document.getElementById('prod_open_import_btn').addEventListener('click', openProductImportModal);
document.getElementById('productAddClose').addEventListener('click', closeProductAddModal);
document.getElementById('productAddCancel').addEventListener('click', closeProductAddModal);
document.getElementById('productImportClose').addEventListener('click', closeProductImportModal);
document.getElementById('productImportCancel').addEventListener('click', closeProductImportModal);
document.getElementById('prod_choose_file_btn').addEventListener('click', () => document.getElementById('prod_import_file').click());
document.getElementById('prod_import_file').addEventListener('change', e => {
  const f = e.target.files[0];
  document.getElementById('prod_import_file_name').textContent = f ? `📄 ${f.name} • ${(f.size/1024/1024).toFixed(2)} MB` : 'Chưa chọn file';
  productImportPreviewReady = false;
  const importButton = document.getElementById('prod_import_btn');
  if(importButton){ importButton.dataset.confirmed = '0'; importButton.textContent = '⇩ Preview & Import'; }
});
['productAddModal','productImportModal'].forEach(id => document.getElementById(id).addEventListener('click', e => {
  if(e.target.id === id){ id === 'productAddModal' ? closeProductAddModal() : closeProductImportModal(); }
}));
document.addEventListener('keydown', e => {
  if(e.key === 'Escape'){
    if(document.getElementById('productAddModal').classList.contains('show')) closeProductAddModal();
    if(document.getElementById('productImportModal').classList.contains('show')) closeProductImportModal();
  }
});

// ==================== OUTSIDE-CLICK ====================
document.getElementById('samplePhotoViewerModal')?.addEventListener('click', function(e){ if(e.target === this) closeSamplePhotoViewer(); });
document.addEventListener('click', function(e){
  const m = document.getElementById('sampleModal');
  if(!m || !m.classList.contains('show')) return;
  if(e.target === m && typeof closeSampleModal === 'function') closeSampleModal();
});
document.getElementById('lightboxImg')?.addEventListener('click', function(e){ e.stopPropagation(); });
document.getElementById('lightboxImg')?.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  const menu = document.getElementById('lightboxContextMenu');
menu.classList.add('show');
menu.style.left = `${Math.max(8, Math.min(event.clientX, window.innerWidth - menu.offsetWidth - 8))}px`;
menu.style.top = `${Math.max(8, Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 8))}px`;
});

switchView('home');
let inspectionSchedules = [];
let inspectionInspectors = [];
let inspectionOrders = [];
let inspectionSelectedOrderIds = new Set();
let inspectionScheduleEditingId = null;
let inspectionScheduleExpandedPoKey = '';
const inspectionScheduleProductCache = new Map();

function escapeInspectionSchedule(value){
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[character]);
}

function showInspectionScheduleMessage(message, isError = false){
  const element = document.getElementById('inspectionScheduleMessage');
  if(!element) return;
  element.textContent = message;
  element.classList.toggle('is-error', isError);
}

async function inspectionScheduleRequest(url, options){
  const response = await fetch(url, options);
  const text = await response.text();
  let data = null;
  if(text){
    try { data = JSON.parse(text); }
    catch { throw new Error(`Server trả về dữ liệu không hợp lệ (${response.status})`); }
  }
  if(!response.ok) throw new Error(data?.error || `HTTP ${response.status}`);
  return data;
}

async function loadInspectionSchedules(){
  const inspectorSelect = document.getElementById('inspectionScheduleInspector');
  const selectedInspectorId = inspectorSelect?.value || '';
  const [schedules, inspectors, orders] = await Promise.all([
    inspectionScheduleRequest(`${API}/inspection-schedules`),
    inspectionScheduleRequest(`${API}/inspection-schedules/inspectors`),
    inspectionScheduleRequest(`${API}/pos`)
  ]);
  inspectionSchedules = Array.isArray(schedules) ? schedules : [];
  inspectionInspectors = Array.isArray(inspectors) ? inspectors : [];
  inspectionOrders = Array.isArray(orders) ? orders : [];

  if(inspectorSelect){
    const editingSchedule = inspectionSchedules.find(item => Number(item.id) === Number(inspectionScheduleEditingId));
    inspectorSelect.innerHTML = '<option value="">-- Chọn khách kiểm hàng --</option>' +
      inspectionInspectors.map(inspector =>
        `<option value="${Number(inspector.id)}">${escapeInspectionSchedule(inspector.name)}</option>`
      ).join('');
    const inspectorIdToSelect = editingSchedule?.inspector_id || selectedInspectorId;
    if(inspectorIdToSelect && inspectorSelect.querySelector(`option[value="${Number(inspectorIdToSelect)}"]`)){
      inspectorSelect.value = String(inspectorIdToSelect);
    }
  }

  const availableIds = new Set(inspectionOrders.map(order => Number(order.PO_Id || order.id)));
  inspectionSelectedOrderIds = new Set([...inspectionSelectedOrderIds].filter(id => availableIds.has(id)));
  renderInspectionOrderOptions(document.getElementById('inspectionScheduleOrderSearch')?.value || '');
  renderInspectionInspectors();
  renderInspectionSchedules();
}

function filterInspectionScheduleOrders(query){
  renderInspectionOrderOptions(query);
}

function renderInspectionOrderOptions(query = ''){
  const list = document.getElementById('inspectionScheduleOrders');
  if(!list) return;
  const search = String(query || '').trim().toLocaleLowerCase();
  const orders = inspectionOrders.filter(order => {
    const name = order.PO_Name || order.po_number || `PO #${order.PO_Id || order.id}`;
    const customer = order.Cus_Name || order.customer_name || '';
    return !search || `${name} ${customer}`.toLocaleLowerCase().includes(search);
  }).sort((a, b) =>
    Number(inspectionSelectedOrderIds.has(Number(b.PO_Id || b.id))) -
    Number(inspectionSelectedOrderIds.has(Number(a.PO_Id || a.id)))
  );
  if(!orders.length){
    list.innerHTML = `<div class="inspection-order-picker-empty">${inspectionOrders.length ? 'Không tìm thấy đơn hàng phù hợp.' : 'Chưa có đơn hàng.'}</div>`;
  }else{
    list.innerHTML = orders.map(order => {
      const id = Number(order.PO_Id || order.id);
      const name = order.PO_Name || order.po_number || `PO #${id}`;
      const customer = order.Cus_Name || order.customer_name || '';
      return `<label class="inspection-order-picker-item" for="inspection-order-${id}">
        <input type="checkbox" id="inspection-order-${id}" value="${id}"${inspectionSelectedOrderIds.has(id) ? ' checked' : ''}>
        <span><b>${escapeInspectionSchedule(name)}</b>${customer ? `<small>${escapeInspectionSchedule(customer)}</small>` : ''}</span>
      </label>`;
    }).join('');
  }
  renderInspectionOrderSelection();
}

function renderInspectionOrderSelection(){
  const summary = document.getElementById('inspectionScheduleOrderSelection');
  if(!summary) return;
  const count = inspectionSelectedOrderIds.size;
  summary.textContent = count ? `Đã chọn ${count} đơn hàng` : 'Chưa chọn đơn hàng';
}

function renderInspectionInspectors(){
  const list = document.getElementById('inspectionInspectorList');
  if(!list) return;
  if(!inspectionInspectors.length){
    list.innerHTML = '<span class="inspection-inspector-empty">Chưa có tên khách kiểm. Hãy thêm tên để có thể chọn khi đặt lịch.</span>';
    return;
  }
  list.innerHTML = inspectionInspectors.map(inspector =>
    `<span class="inspection-inspector-chip">${escapeInspectionSchedule(inspector.name)}
      <button type="button" title="Xóa khách kiểm hàng" aria-label="Xóa ${escapeInspectionSchedule(inspector.name)}" onclick="deleteInspectionInspector(${Number(inspector.id)})">×</button>
    </span>`
  ).join('');
}

function getInspectionScheduleDateStatus(value){
  const [year, month, day] = String(value || '').split('-').map(Number);
  if(!year || !month || !day) return 'future';
  const scheduledDay = Date.UTC(year, month - 1, day);
  const today = new Date();
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const dayDifference = Math.round((scheduledDay - todayDay) / 86400000);
  if(dayDifference < 0) return 'past';
  if(dayDifference === 0) return 'today';
  if(dayDifference === 1) return 'tomorrow';
  return 'future';
}

function renderInspectionSchedules(){
  const body = document.getElementById('inspectionScheduleBody');
  if(!body) return;
  const search = (document.getElementById('inspectionScheduleSearch')?.value || '').trim().toLowerCase();
  const filtered = inspectionSchedules.filter(schedule => {
    const orders = schedule.orders.map(order => `${order.po_number || ''} ${order.customer_name || ''}`).join(' ');
    return !search || `${orders} ${schedule.inspector_name || ''} ${schedule.note || ''}`.toLowerCase().includes(search);
  }).sort((a, b) =>
    String(b.inspection_date || '').localeCompare(String(a.inspection_date || '')) ||
    Number(b.id) - Number(a.id)
  );
  if(!filtered.length){
    body.innerHTML = `<tr><td colspan="5" class="master-empty">${inspectionSchedules.length ? 'Không tìm thấy lịch phù hợp.' : 'Chưa có lịch kiểm hàng.'}</td></tr>`;
    return;
  }
  const dateRowCounts = new Map();
  for(const schedule of filtered){
    const date = String(schedule.inspection_date || '');
    dateRowCounts.set(date, (dateRowCounts.get(date) || 0) + 1);
  }
  const renderedDates = new Set();
  body.innerHTML = filtered.map(schedule => {
    const date = String(schedule.inspection_date || '');
    const isDateGroupStart = !renderedDates.has(date);
    renderedDates.add(date);
    const dateParts = date.split('-');
    const formattedDate = dateParts.length === 3 ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}` : schedule.inspection_date;
    const dateStatus = getInspectionScheduleDateStatus(schedule.inspection_date);
    const orders = schedule.orders.map(order => {
      const orderId = Number(order.purchase_order_id);
      const key = `${schedule.id}:${orderId}`;
      const isExpanded = inspectionScheduleExpandedPoKey === key;
      return `<div class="inspection-schedule-order-item">
        <div class="inspection-schedule-order-heading">
          <button type="button" class="inspection-schedule-po-link" aria-expanded="${isExpanded}" onclick="toggleInspectionScheduleProducts(${Number(schedule.id)}, ${orderId})">${escapeInspectionSchedule(order.po_number)}</button>
          <small>${escapeInspectionSchedule(order.customer_name)}</small>
        </div>
        ${isExpanded ? renderInspectionScheduleProductDetails(orderId) : ''}
      </div>`;
    }).join('');
    return `<tr class="inspection-schedule-row inspection-schedule-row-${dateStatus}${isDateGroupStart ? ' inspection-schedule-row-group-start' : ''}">
      ${isDateGroupStart ? `<td rowspan="${dateRowCounts.get(date)}"><b>${escapeInspectionSchedule(formattedDate)}</b></td>` : ''}
      <td><div class="inspection-schedule-order-list">${orders}</div></td>
      <td>${escapeInspectionSchedule(schedule.inspector_name)}</td>
      <td class="inspection-schedule-note">${escapeInspectionSchedule(schedule.note || '—')}</td>
      <td><div class="inspection-schedule-actions">
        <button type="button" class="icon-btn" title="Sửa lịch" onclick="editInspectionSchedule(${Number(schedule.id)})">✎</button>
        <button type="button" class="icon-btn danger" title="Xóa lịch" onclick="deleteInspectionSchedule(${Number(schedule.id)})">×</button>
      </div></td>
    </tr>`;
  }).join('');
}

function renderInspectionScheduleProductDetails(orderId){
  const cached = inspectionScheduleProductCache.get(Number(orderId));
  if(!cached || cached.loading) return '<div class="inspection-schedule-products-state">Đang tải mã hàng...</div>';
  if(cached.error) return `<div class="inspection-schedule-products-state is-error">Không tải được mã hàng: ${escapeInspectionSchedule(cached.error)}</div>`;
  if(!cached.products.length) return '<div class="inspection-schedule-products-state">Đơn hàng này chưa có mã hàng.</div>';
  return `<div class="inspection-schedule-products-wrap">
    <table class="inspection-schedule-products">
      <thead><tr><th>Ảnh</th><th>Mã hàng</th><th>Mã PO khách</th><th>Mã khách</th><th>Thông tin</th><th>Test</th></tr></thead>
      <tbody>${cached.products.map(product => {
        const code = product.Product_Code || product.product_code || '';
        const imageUrl = product.image_url || '';
        const customerPoCode = product.customer_po_code || '';
        const customerCode = product.customer_code || '';
        const details = [
          product.size,
          product.weight != null && product.weight !== '' ? `${product.weight}g` : '',
          product.wick ? `Bấc ${product.wick}` : '',
          product.color,
          product.fragrance
        ].filter(Boolean).join(' · ');
        const hasTest = Number(product.has_test || product.has_burn_test || 0) === 1;
        return `<tr>
          <td>${imageUrl
            ? `<button type="button" class="inspection-schedule-product-image" data-image="${escapeInspectionSchedule(imageUrl)}" aria-label="Xem ảnh ${escapeInspectionSchedule(code)}"><img src="${escapeInspectionSchedule(imageUrl)}" alt="${escapeInspectionSchedule(code)}" loading="lazy"></button>`
            : '<span class="inspection-schedule-no-image">Chưa có ảnh</span>'}</td>
          <td><b>${escapeInspectionSchedule(code)}</b></td>
          <td>${escapeInspectionSchedule(customerPoCode || '—')}</td>
          <td>${escapeInspectionSchedule(customerCode || '—')}</td>
          <td>${escapeInspectionSchedule(details || '—')}</td>
          <td>${hasTest ? 'Đã test' : 'Chưa test'}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>
  </div>`;
}

document.getElementById('inspectionScheduleBody')?.addEventListener('click', event => {
  const imageButton = event.target.closest('.inspection-schedule-product-image');
  if(imageButton && typeof openLightbox === 'function'){
    openLightbox(imageButton.dataset.image, 'product-detail');
  }
});

async function toggleInspectionScheduleProducts(scheduleId, orderId){
  const key = `${Number(scheduleId)}:${Number(orderId)}`;
  if(inspectionScheduleExpandedPoKey === key){
    inspectionScheduleExpandedPoKey = '';
    renderInspectionSchedules();
    return;
  }
  inspectionScheduleExpandedPoKey = key;
  const cached = inspectionScheduleProductCache.get(Number(orderId));
  renderInspectionSchedules();
  if(cached) return;

  inspectionScheduleProductCache.set(Number(orderId), { loading:true });
  renderInspectionSchedules();
  try{
    const response = await fetch(`${API}/products?order_id=${encodeURIComponent(orderId)}`);
    const products = await response.json();
    if(!response.ok) throw new Error(products?.error || `HTTP ${response.status}`);
    if(!Array.isArray(products)) throw new Error('Dữ liệu mã hàng không hợp lệ');
    inspectionScheduleProductCache.set(Number(orderId), { products });
  }catch(error){
    inspectionScheduleProductCache.set(Number(orderId), { error:error.message });
  }
  if(inspectionScheduleExpandedPoKey === key) renderInspectionSchedules();
}

function resetInspectionScheduleForm(){
  const form = document.getElementById('inspectionScheduleForm');
  if(!form) return;
  form.reset();
  const now = new Date();
  document.getElementById('inspectionScheduleDate').value =
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  inspectionSelectedOrderIds.clear();
  renderInspectionOrderOptions(document.getElementById('inspectionScheduleOrderSearch')?.value || '');
  inspectionScheduleEditingId = null;
  document.getElementById('inspectionScheduleSave').textContent = '＋ Đặt lịch';
  document.getElementById('inspectionScheduleCancel').hidden = true;
  showInspectionScheduleMessage('');
}

function openInspectionScheduleForm(){
  resetInspectionScheduleForm();
  const dialog = document.getElementById('inspectionScheduleDialog');
  if(dialog && !dialog.open) dialog.showModal();
  document.getElementById('inspectionScheduleDate').focus();
}

function closeInspectionScheduleForm(){
  const dialog = document.getElementById('inspectionScheduleDialog');
  if(dialog?.open) dialog.close();
  else resetInspectionScheduleForm();
}

function openInspectionInspectorsForm(){
  const dialog = document.getElementById('inspectionInspectorsDialog');
  if(dialog && !dialog.open) dialog.showModal();
}

function closeInspectionInspectorsForm(){
  const dialog = document.getElementById('inspectionInspectorsDialog');
  if(dialog?.open) dialog.close();
}

document.getElementById('inspectionScheduleDialog')?.addEventListener('close', resetInspectionScheduleForm);
document.getElementById('inspectionInspectorsDialog')?.addEventListener('click', event => {
  if(event.target === event.currentTarget) closeInspectionInspectorsForm();
});
document.getElementById('inspectionScheduleDialog')?.addEventListener('click', event => {
  if(event.target === event.currentTarget) closeInspectionScheduleForm();
});

function editInspectionSchedule(id){
  const schedule = inspectionSchedules.find(item => Number(item.id) === Number(id));
  if(!schedule) return;
  inspectionScheduleEditingId = schedule.id;
  document.getElementById('inspectionScheduleDate').value = schedule.inspection_date;
  document.getElementById('inspectionScheduleInspector').value = String(schedule.inspector_id);
  document.getElementById('inspectionScheduleNote').value = schedule.note || '';
  inspectionSelectedOrderIds = new Set(schedule.orders.map(order => Number(order.purchase_order_id)));
  document.getElementById('inspectionScheduleOrderSearch').value = '';
  renderInspectionOrderOptions('');
  document.getElementById('inspectionScheduleOrders').scrollTop = 0;
  document.getElementById('inspectionScheduleSave').textContent = 'Lưu thay đổi';
  document.getElementById('inspectionScheduleCancel').hidden = false;
  showInspectionScheduleMessage(`Đang sửa lịch ${schedule.inspector_name} ngày ${schedule.inspection_date}.`);
  const dialog = document.getElementById('inspectionScheduleDialog');
  if(dialog && !dialog.open) dialog.showModal();
  document.getElementById('inspectionScheduleDate').focus();
}

async function deleteInspectionSchedule(id){
  const schedule = inspectionSchedules.find(item => Number(item.id) === Number(id));
  if(!schedule || !confirm(`Xóa lịch kiểm hàng của ${schedule.inspector_name} ngày ${schedule.inspection_date}?`)) return;
  try{
    await inspectionScheduleRequest(`${API}/inspection-schedules/${Number(id)}`, { method:'DELETE' });
    if(typeof window.refreshInspectionReminders === 'function') window.refreshInspectionReminders();
    if(Number(inspectionScheduleEditingId) === Number(id)) resetInspectionScheduleForm();
    showInspectionScheduleMessage('Đã xóa lịch kiểm hàng.');
    await loadInspectionSchedules();
  }catch(error){
    showInspectionScheduleMessage(error.message, true);
  }
}

async function deleteInspectionInspector(id){
  const inspector = inspectionInspectors.find(item => Number(item.id) === Number(id));
  if(!inspector || !confirm(`Xóa "${inspector.name}" khỏi danh sách khách kiểm?`)) return;
  try{
    await inspectionScheduleRequest(`${API}/inspection-schedules/inspectors/${Number(id)}`, { method:'DELETE' });
    showInspectionScheduleMessage(`Đã xóa ${inspector.name} khỏi danh sách.`);
    await loadInspectionSchedules();
  }catch(error){
    showInspectionScheduleMessage(error.message, true);
  }
}

document.getElementById('inspectionInspectorForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const input = document.getElementById('inspectionInspectorName');
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  showInspectionScheduleMessage('');
  try{
    const inspector = await inspectionScheduleRequest(`${API}/inspection-schedules/inspectors`, {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ name:input.value.trim() })
    });
    await loadInspectionSchedules();
    document.getElementById('inspectionScheduleInspector').value = String(inspector.id);
    input.value = '';
    showInspectionScheduleMessage(`Đã thêm ${inspector.name} vào danh sách khách kiểm.`);
  }catch(error){
    showInspectionScheduleMessage(error.message, true);
  }finally{
    button.disabled = false;
  }
});

document.getElementById('inspectionScheduleOrders')?.addEventListener('change', event => {
  const checkbox = event.target.closest('input[type="checkbox"]');
  if(!checkbox) return;
  const orderId = Number(checkbox.value);
  if(checkbox.checked) inspectionSelectedOrderIds.add(orderId);
  else inspectionSelectedOrderIds.delete(orderId);
  renderInspectionOrderSelection();
});

document.getElementById('inspectionScheduleForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  const saveButton = document.getElementById('inspectionScheduleSave');
  const payload = {
    inspection_date: document.getElementById('inspectionScheduleDate').value,
    inspector_id: Number(document.getElementById('inspectionScheduleInspector').value),
    note: document.getElementById('inspectionScheduleNote').value.trim(),
    purchase_order_ids: [...inspectionSelectedOrderIds]
  };
  const isEditing = inspectionScheduleEditingId != null;
  if(!payload.purchase_order_ids.length){
    showInspectionScheduleMessage('Vui lòng chọn ít nhất một đơn hàng cần kiểm.', true);
    return;
  }
  saveButton.disabled = true;
  showInspectionScheduleMessage('');
  try{
    await inspectionScheduleRequest(
      `${API}/inspection-schedules${isEditing ? `/${Number(inspectionScheduleEditingId)}` : ''}`,
      { method:isEditing ? 'PUT' : 'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }
    );
    // Tải lại mã hàng mới nhất của các đơn khi mở xem
    inspectionScheduleProductCache.clear();
    inspectionScheduleExpandedPoKey = '';
    if(isEditing){
      // Chờ sự kiện close (nó reset form) xong rồi mới hiện thông báo
      const dialog = document.getElementById('inspectionScheduleDialog');
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once:true }));
      if(dialog.open){ dialog.close(); await closed; }
    }
    resetInspectionScheduleForm();
    await loadInspectionSchedules();
    showInspectionScheduleMessage(isEditing ? 'Đã cập nhật lịch kiểm hàng.' : 'Đã đặt lịch kiểm hàng.');
    if(typeof window.refreshInspectionReminders === 'function') window.refreshInspectionReminders();
  }catch(error){
    showInspectionScheduleMessage(error.message, true);
  }finally{
    saveButton.disabled = false;
  }
});

resetInspectionScheduleForm();
