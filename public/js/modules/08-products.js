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

