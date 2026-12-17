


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

