/* Danh sách quản lý ảnh khách kiểm (màn hình mặc định của tab "Ảnh khách kiểm") */
(() => {
  const $ = id => document.getElementById(id);
  const view = $('view-customer-check');
  const body = $('ccListBody');
  if (!view || !body) return;
  let rows = [];
  let current = null;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // SQLite lưu giờ UTC
  const toDate = v => new Date(`${String(v || '').replace(' ', 'T')}Z`);
  const fmt = (v, withTime) => {
    const d = toDate(v);
    return Number.isNaN(d.getTime()) ? '' : d[withTime ? 'toLocaleString' : 'toLocaleDateString']('vi-VN');
  };
  const message = text => { body.innerHTML = `<tr><td colspan="8">${esc(text)}</td></tr>`; };

  async function load() {
    message('Đang tải…');
    try {
      const res = await fetch('/api/v1/customer-checks/codes');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      rows = data.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      if (!rows.length) return message('Chưa có mã nào. Bấm “Thêm mới” để tạo mã.');
      body.innerHTML = rows.map((r, i) => `<tr class="cc-row" data-i="${i}">
        <td><span class="cc-mobile-label">Ngày</span><span class="cc-cell-value">${esc(fmt(r.created_at))}</span></td>
        <td><span class="cc-mobile-label">Đơn hàng</span><span class="cc-cell-value">${esc(r.po_number)}</span></td>
        <td><span class="cc-mobile-label">Hình ảnh mã hàng</span><span class="cc-cell-value">${r.product_image_url ? `<img src="${esc(r.product_image_url)}" alt="" loading="lazy">` : '—'}</span></td>
        <td><span class="cc-mobile-label">Mã hàng</span><span class="cc-cell-value">${esc(r.product_code || '—')}</span></td>
        <td><span class="cc-mobile-label">Mã PO khách</span><span class="cc-cell-value">${esc(r.customer_po_code || '—')}</span></td>
        <td><span class="cc-mobile-label">Mã khách hàng</span><span class="cc-cell-value"><button type="button" class="cc-code-link" data-i="${i}">${esc(r.customer_code)}</button> (${r.photos.length} ảnh)</span></td>
        <td><span class="cc-mobile-label">Trạng thái</span><span class="cc-cell-value"><span class="cc-status${Number(r.is_completed) ? ' done' : ''}">${Number(r.is_completed) ? 'Đã chụp xong' : 'Đang chụp'}</span></span></td>
        <td class="cc-actions">
          <span class="cc-mobile-label">Thao tác</span>
          <span class="cc-cell-value">
            <button type="button" class="btn btn-ghost" data-act="toggle" data-i="${i}">${Number(r.is_completed) ? '↻ Tiếp tục chụp' : '✓ Đã chụp xong'}</button>
            <button type="button" class="btn" data-act="excel" data-i="${i}">⇩ Xuất Excel</button>
          </span>
        </td>
      </tr>`).join('');
    } catch (err) {
      message(`Không tải được danh sách: ${err.message}`);
    }
  }

  function showDetail(row) {
    current = row;
    $('ccDetailTitle').textContent = `${row.customer_code} · ${row.po_number}`;
    const photos = [...row.photos].sort((a, b) => a.burn_hours - b.burn_hours || a.id - b.id);
    $('ccDetailBody').innerHTML = photos.length
      ? photos.map(p => `<figure><img src="${esc(p.file_url)}" alt="Ảnh khách kiểm"><figcaption>${p.burn_hours ? `${esc(p.burn_hours)} giờ` : 'Start'} · ${esc(fmt(p.created_at, true))}</figcaption></figure>`).join('')
      : '<p>Mã này chưa có ảnh.</p>';
    $('ccDetail').showModal();
  }

  // Chọn một hoặc nhiều khách hàng áp dụng
  const picker = document.createElement('dialog');
  picker.className = 'cc-detail cc-new';
  picker.innerHTML = `<div class="cc-detail-head"><h3>Khách hàng áp dụng</h3></div>
    <p>Không chọn khách nào thì hiện tất cả.</p><div class="cc-customers"></div>
    <div class="cc-detail-head"><button type="button" class="btn" data-save>Lưu</button>
    <button type="button" class="btn btn-ghost" data-close>Hủy</button></div>`;
  view.appendChild(picker);
  let customers = [];
  async function loadCustomers() {
    const res = await fetch('/api/v1/customer-checks/customers');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không tải được danh sách khách hàng');
    customers = data;
    window.ccAllowedCustomers = new Set(data.filter(c => c.selected).map(c => c.name));
  }
  $('ccListCustomers').addEventListener('click', async () => {
    try {
      await loadCustomers();
      picker.querySelector('.cc-customers').innerHTML = customers.map(c =>
        `<label><input type="checkbox" value="${c.id}"${c.selected ? ' checked' : ''}> ${esc(c.name)}</label>`).join('') || 'Chưa có khách hàng.';
      picker.showModal();
    } catch (err) { alert(err.message); }
  });
  picker.querySelector('[data-close]').addEventListener('click', () => picker.close());
  picker.querySelector('[data-save]').addEventListener('click', async () => {
    try {
      const ids = [...picker.querySelectorAll('input:checked')].map(i => Number(i.value));
      const res = await fetch('/api/v1/customer-checks/customers', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_ids: ids })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không lưu được');
      await loadCustomers();
      picker.close();
      load();
    } catch (err) { alert(err.message); }
  });

  // Mở trang chụp và nạp lại mã để khớp trạng thái vừa đổi ở danh sách
  async function openCapturePage() {
    view.classList.remove('cc-list-mode');
    await loadCustomerCheckOrders();
    await loadCustomerCheckCodes();
  }

  // Bấm vào dòng để sửa hoặc xóa mã
  const editor = document.createElement('dialog');
  editor.className = 'cc-detail cc-new';
  editor.innerHTML = `<div class="cc-detail-head"><h3>Cập nhật mã khách kiểm</h3></div>
    <p data-info></p><img data-image alt="" class="cc-edit-image">
    <div class="field"><label for="ccEditCode">Mã khách hàng</label><input id="ccEditCode" type="text" maxlength="100"></div>
    <div class="field"><label for="ccEditStatus">Trạng thái</label><select id="ccEditStatus"><option value="0">Đang chụp</option><option value="1">Đã chụp xong</option></select></div>
    <div class="cc-detail-head"><button type="button" class="btn" data-save>Lưu</button>
    <button type="button" class="btn btn-ghost cc-danger" data-delete>Xóa mã</button>
    <button type="button" class="btn btn-ghost" data-close>Hủy</button></div>`;
  view.appendChild(editor);
  let editing = null;

  async function send(url, method, payload) {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Không thực hiện được');
  }
  function openEditor(row) {
    editing = row;
    editor.querySelector('[data-info]').textContent = `Đơn hàng: ${row.po_number} · Mã hàng: ${row.product_code || '—'}`;
    const image = editor.querySelector('[data-image]');
    image.hidden = !row.product_image_url;
    image.src = row.product_image_url || '';
    $('ccEditCode').value = row.customer_code;
    $('ccEditStatus').value = Number(row.is_completed) ? '1' : '0';
    editor.showModal();
  }
  body.addEventListener('click', e => {
    const tr = e.target.closest('tr.cc-row');
    if (tr && !e.target.closest('button')) openEditor(rows[tr.dataset.i]);
  });
  editor.querySelector('[data-close]').addEventListener('click', () => editor.close());
  editor.querySelector('[data-save]').addEventListener('click', async () => {
    const code = $('ccEditCode').value.trim();
    if (!code) return alert('Mã khách hàng không được để trống.');
    const base = `/api/v1/customer-checks/${editing.id}`;
    const done = $('ccEditStatus').value === '1';
    try {
      if (code !== editing.customer_code) await send(base, 'PATCH', { customer_code: code });
      if (done !== Boolean(Number(editing.is_completed))) await send(`${base}/completion`, 'PATCH', { is_completed: done });
      editor.close();
    } catch (err) { alert(err.message); }
    load();
  });
  editor.querySelector('[data-delete]').addEventListener('click', async () => {
    const count = editing.photos.length;
    if (!confirm(`Xóa mã "${editing.customer_code}" và ${count} ảnh của mã này? Không khôi phục lại được.`)) return;
    try {
      await send(`/api/v1/customer-checks/${editing.id}`, 'DELETE');
      editor.close();
      load();
    } catch (err) { alert(err.message); }
  });

  async function rowAction(row, act) {
    const base = `/api/v1/customer-checks/${row.id}`;
    const res = act === 'excel'
      ? await fetch(`${base}/report.xlsx`)
      : await fetch(`${base}/completion`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_completed: !Number(row.is_completed) })
      });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || (act === 'excel' ? 'Không xuất được Excel' : 'Không cập nhật được trạng thái'));
    }
    if (act !== 'excel') return load();
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `anh-khach-kiem-${row.customer_code}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  body.addEventListener('click', e => {
    const button = e.target.closest('[data-act]');
    if (!button) return;
    button.disabled = true;
    rowAction(rows[button.dataset.i], button.dataset.act)
      .catch(err => alert(err.message))
      .finally(() => { button.disabled = false; });
  });


  body.addEventListener('click', e => {
    const button = e.target.closest('.cc-code-link');
    if (button) showDetail(rows[button.dataset.i]);
  });
  $('ccDetailBody').addEventListener('click', e => e.target.closest('figure')?.classList.toggle('big'));
  $('ccListCapture').addEventListener('click', () => openCapturePage().catch(err => alert(err.message)));
  // Form "Thêm mới" riêng: chuyển khung tạo mã từ trang chụp vào hộp thoại
  const panel = $('customerCheckCreatePanel');
  const form = document.createElement('dialog');
  form.className = 'cc-detail cc-new';
  form.innerHTML = '<div class="cc-detail-head"><h3>Thêm mã khách kiểm</h3></div>';
  form.appendChild(panel);
  view.appendChild(form);

  // Hình các mã hàng của đơn đang chọn, bấm vào hình để chọn mã
  form.classList.add('cc-new-product');
  const gallery = document.createElement('div');
  gallery.className = 'cc-products';
  form.appendChild(gallery);
  const orderSelect = $('customerCheckCreateOrderSelect');
  const codeInput = $('customerCheckCreateCodeInput');
  let productRequest = 0;
  const highlight = () => {
    const code = codeInput.value.trim().toLowerCase();
    gallery.querySelectorAll('button').forEach(b =>
      b.classList.toggle('selected', b.dataset.code.toLowerCase() === code));
  };
  async function loadProducts() {
    const requestId = ++productRequest;
    const orderId = orderSelect.value;
    gallery.textContent = orderId ? 'Đang tải hình mã hàng…' : '';
    if (!orderId) return;
    try {
      const res = await fetch(`/api/v1/products?order_id=${encodeURIComponent(orderId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (requestId !== productRequest) return;
      gallery.innerHTML = data.map(p => `<button type="button" data-code="${esc(String(p.customer_code || p.product_code || '').trim())}">
        ${p.image_url ? `<img src="${esc(p.image_url)}" alt="" loading="lazy">` : '<span>Chưa có hình</span>'}
        <b>${esc(p.product_code)}</b>
        <small>Mã khách: ${esc(p.customer_code || '—')}<br>PO khách: ${esc(p.customer_po_code || '—')}</small>
      </button>`).join('') || 'Đơn hàng này chưa có mã hàng.';
      highlight();
    } catch (err) {
      if (requestId === productRequest) gallery.textContent = `Không tải được hình mã hàng: ${err.message}`;
    }
  }
  orderSelect.addEventListener('change', () => { codeInput.value = ''; loadProducts(); });
  codeInput.addEventListener('input', highlight);
  gallery.addEventListener('click', e => {
    const card = e.target.closest('button');
    if (card) { codeInput.value = card.dataset.code; highlight(); }
  });
  $('ccListAdd').addEventListener('click', () => {
    // Lấy lại lựa chọn mới nhất trước khi nạp danh sách đơn hàng
    loadCustomers().catch(err => alert(err.message)).finally(() => {
      form.showModal();
      toggleCustomerCheckCreateForm(true);
      codeInput.value = '';
      loadProducts();
    });
  });
  // Tạo xong hoặc bấm Hủy thì khung bị ẩn -> đóng hộp thoại và tải lại danh sách
  new MutationObserver(() => {
    if (form.open && panel.style.display === 'none') { form.close(); load(); }
  }).observe(panel, { attributes: true, attributeFilter: ['style'] });
  $('ccDetailCapture').addEventListener('click', () => {
    $('ccDetail').close();
    openCapturePage()
      .then(() => selectCustomerCheckCode(current.customer_code, current.purchase_order_id))
      .catch(err => alert(err.message));
  });
  $('ccListBack').addEventListener('click', () => { view.classList.add('cc-list-mode'); load(); });

  // Mỗi lần mở lại tab thì quay về danh sách
  let wasHidden = view.classList.contains('hidden');
  new MutationObserver(() => {
    const hidden = view.classList.contains('hidden');
    if (wasHidden && !hidden) { view.classList.add('cc-list-mode'); load(); }
    wasHidden = hidden;
  }).observe(view, { attributes: true, attributeFilter: ['class'] });
  if (!wasHidden) load();
})();
