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

