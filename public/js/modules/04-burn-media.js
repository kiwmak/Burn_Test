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

