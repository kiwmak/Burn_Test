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

