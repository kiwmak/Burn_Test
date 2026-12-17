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

