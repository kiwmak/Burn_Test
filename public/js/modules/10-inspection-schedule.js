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
