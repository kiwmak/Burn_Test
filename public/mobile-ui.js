/* Nâng cấp giao diện: thanh dưới, bảng dạng thẻ, màn chụp gọn, lọc nhanh, việc cần làm, menu ⋯
   Breakpoint thống nhất 900px với CSS sidebar (tránh khoảng 769–900 chỉ có top tabs ngang). */
(function(){
  const $ = s => document.querySelector(s);
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  /* Đồng bộ với @media(max-width:900px) của sidebar → bottom nav trên cả tablet/phone */
  const M = '@media(max-width:900px), (pointer:coarse) and (max-height:500px)';
  const cards = '#view-tests table, #view-inspection-schedule table.master-table';
  const sel = s => cards.split(', ').map(c => c + ' ' + s).join(',');

  document.head.appendChild(el(`<style>
#uiNav,#uiSheet,.ui-more{display:none}
.ui-more{display:inline-flex}
.ui-secondary{display:none!important}
.ui-more-open .ui-secondary:not([hidden]){display:inline-flex!important}
body.guest .ui-more-open .ui-secondary[data-require-auth]{display:none!important}
.ui-chips{display:flex;gap:6px;flex-wrap:wrap;padding:10px 20px 0}
.ui-chips button,#uiTodo button{border:1px solid var(--line);background:#fff;border-radius:18px;padding:7px 13px;cursor:pointer;font:600 12px inherit;color:var(--ink);min-height:36px;touch-action:manipulation}
.ui-chips button[data-v=""]{background:#fff}
.ui-chips button[data-v="PENDING"]{background:var(--pending-bg);border-color:var(--pending);color:var(--pending)}
.ui-chips button[data-v="PASS"]{background:var(--pass-bg);border-color:var(--pass);color:var(--pass)}
.ui-chips button[data-v="FAIL"]{background:var(--fail-bg);border-color:var(--fail);color:var(--fail)}
.ui-chips button[data-v="BURNING"]{background:var(--burning-bg);border-color:var(--burning);color:var(--burning)}
.ui-chips button.on[data-v=""]{background:var(--charcoal);border-color:var(--charcoal);color:#fff}
.ui-chips button.on[data-v="PENDING"]{background:var(--pending);border-color:var(--pending);color:#fff}
.ui-chips button.on[data-v="PASS"]{background:var(--pass);border-color:var(--pass);color:#fff}
.ui-chips button.on[data-v="FAIL"]{background:var(--fail);border-color:var(--fail);color:#fff}
.ui-chips button.on[data-v="BURNING"]{background:var(--burning);border-color:var(--burning);color:#fff}
#uiTodo{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px;margin:0 0 14px}
#uiTodo h3{margin:0 0 8px;font-size:14px}
#uiTodo button{display:block;width:100%;text-align:left;border-radius:8px;margin-top:6px;border-left:4px solid var(--burning);min-height:44px;touch-action:manipulation}
#uiTodo button.late{border-left-color:var(--fail)}
#uiTodo button.insp{border-left-color:var(--copper)}
${M}{
  /* Ẩn tab sidebar/horizontal — chỉ dùng bottom nav */
  .view-tabs .view-tab{display:none!important}
  .view-tabs .sidebar-group-title{display:none!important}
  body{padding-bottom:calc(72px + env(safe-area-inset-bottom,0px)) !important;overflow-x:hidden}
  html{overflow-x:hidden}
  main{padding-left:12px !important;padding-right:12px !important;max-width:100%;box-sizing:border-box}
  /* Thanh điều hướng dưới */
  #uiNav{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:90;background:rgba(255,255,255,.96);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom,0px);box-shadow:0 -4px 20px rgba(20,40,70,.08)}
  #uiNav button{flex:1;min-height:56px;border:0;background:none;font:600 10.5px/1.2 inherit;color:var(--ink-soft);touch-action:manipulation;-webkit-tap-highlight-color:transparent;padding:6px 2px}
  #uiNav button span{display:block;font-size:20px;line-height:1.2;margin-bottom:2px}
  #uiNav button.on{color:var(--copper-dark)}
  #uiNav button.on span{transform:scale(1.08)}
  /* Sheet "Thêm" */
  #uiSheet:not([hidden]){display:grid;grid-template-columns:1fr 1fr;gap:8px;position:fixed;left:8px;right:8px;bottom:calc(64px + env(safe-area-inset-bottom,0px));z-index:91;max-height:min(65vh,420px);overflow:auto;-webkit-overflow-scrolling:touch;background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px;box-shadow:0 12px 34px rgba(20,40,70,.3)}
  #uiSheet button{min-height:48px;border:1px solid var(--line);border-radius:9px;background:#fff;text-align:left;padding:8px 12px;font:600 13px inherit;touch-action:manipulation}
  /* Ẩn FAB quick-menu cũ (đã có nút Tạo/Chụp trên bottom nav) */
  #mqFab{display:none!important}
  #mqMenu{left:50%!important;transform:translateX(-50%);bottom:calc(64px + env(safe-area-inset-bottom,0px))!important}
  /* FAB AI / chuông — xếp trên bottom nav, không đè nội dung */
  #aiFab{bottom:calc(70px + env(safe-area-inset-bottom,0px))!important;right:12px!important}
  #inspBell{bottom:calc(128px + env(safe-area-inset-bottom,0px))!important;right:12px!important}
  #aiPanel{bottom:calc(132px + env(safe-area-inset-bottom,0px))!important}
  #inspPanel{bottom:calc(186px + env(safe-area-inset-bottom,0px))!important}
  /* Bảng → thẻ */
  ${sel('thead')}{display:none}
  ${cards}, ${sel('tbody')}, ${sel('tr')}{display:block;width:100%;min-width:0!important}
  ${sel('tr')}{border:1px solid var(--line);border-radius:10px;background:#fff;margin-bottom:10px;padding:6px 0}
  ${sel('tr[data-date]::before')}{content:"📅 " attr(data-date);display:block;padding:4px 12px;font-weight:700}
  ${sel('td')}{display:flex;justify-content:space-between;align-items:center;gap:12px;width:auto!important;border:0;padding:5px 12px;text-align:right}
  ${sel('td[data-label]::before')}{content:attr(data-label);color:var(--ink-soft);font-size:11px;text-align:left;flex:0 0 90px}
  /* Capture buttons */
  #view-photo-capture .module-title p,#view-sample-photo-capture .module-title p{display:none}
  #view-photo-capture .module-title button,#view-sample-photo-capture .module-title button{padding:7px 10px;min-height:40px;font-size:12px}
  #photoCaptureButton:not([hidden]),#samplePendingCaptureButton:not([hidden]):not(:disabled){position:fixed;left:12px;right:74px;width:auto;bottom:calc(64px + env(safe-area-inset-bottom,0px));z-index:80;min-height:50px}
  /* Mini strip / KPI gọn hơn trên phone */
  .mini-strip{grid-template-columns:1fr 1fr !important;gap:8px !important}
  .home-kpis{gap:8px !important}
  /* Nút bấm chạm dễ hơn */
  .btn,.icon-btn,.user-btn{min-height:40px;touch-action:manipulation}
  .icon-btn{min-width:40px}
}
@media print{#uiNav,#uiSheet{display:none!important}}
</style>`));

  // 1. Thanh điều hướng dưới
  const nav = el(`<nav id="uiNav">
    <button data-go="home"><span>🏠</span>Trang chủ</button><button data-go="tests"><span>📋</span>Test đốt</button>
    <button data-go="quick"><span>➕</span>Tạo / Chụp</button><button data-go="inspection-schedule"><span>🗓️</span>Lịch kiểm</button>
    <button data-go="more"><span>☰</span>Thêm</button></nav>`);
  const sheet = el('<div id="uiSheet" hidden></div>');
  document.body.append(nav, sheet);
  nav.addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    e.stopPropagation();
    const go = b.dataset.go;
    if(go !== 'more') sheet.hidden = true;
    if(go === 'quick') return $('#mqFab')?.click();
    if($('#mqMenu.open')) $('#mqFab').click();
    if(go === 'more'){
      sheet.innerHTML = '';
      document.querySelectorAll('.view-tab[id]').forEach(tab => {
        if(tab.hidden || (!Auth.isLoggedIn() && (tab.id === 'tabSettings' || tab.hasAttribute('data-admin-only') || tab.hasAttribute('data-require-auth')))) return;
        const item = el(`<button type="button">${esc(tab.textContent.trim())}</button>`);
        item.onclick = () => { sheet.hidden = true; tab.click(); };
        sheet.appendChild(item);
      });
      sheet.hidden = !sheet.hidden;
      return;
    }
    switchView(go); window.scrollTo(0,0);
  });
  document.addEventListener('click', e => { if(!sheet.contains(e.target)) sheet.hidden = true; });

  // 2. Gắn nhãn cột để hiện bảng dạng thẻ
  document.querySelectorAll(cards).forEach(table => {
    const body = table.tBodies[0]; if(!body) return;
    const label = () => {
      const heads = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
      let date = '';
      [...body.rows].forEach(tr => {
        const offset = heads.length - tr.cells.length;
        if(tr.cells[0]?.colSpan > 1) return;
        if(tr.cells[0]?.rowSpan >= 1 && offset === 0) date = tr.cells[0].textContent.trim();
        if(offset === 1 && table.classList.contains('master-table')) tr.dataset.date = date;
        [...tr.cells].forEach((td, i) => { if(heads[i + offset]) td.dataset.label = heads[i + offset]; });
      });
    };
    new MutationObserver(label).observe(body, {childList:true}); label();
  });

  // 4. Lọc nhanh theo trạng thái
  const select = $('#filterResult');
  if(select){
    const chips = el('<div class="ui-chips"></div>');
    const paint = () => [...chips.children].forEach(c => c.classList.toggle('on', c.dataset.v === select.value));
    [...select.options].forEach(o => {
      const b = el(`<button type="button" data-v="${esc(o.value)}">${esc(o.value || 'Tất cả')}</button>`);
      b.onclick = () => { select.value = o.value; paint(); loadTable(true); };
      chips.appendChild(b);
    });
    select.closest('.filters').before(chips);
    select.addEventListener('change', paint); paint();
  }

  // 5. Việc cần làm trên trang chủ
  const home = $('#view-home');
  if(home){
    const box = el('<section id="uiTodo" hidden></section>');
    home.querySelector('.home-page-title')?.before(box);
    const get = u => fetch(`${API}${u}`).then(r => { if(!r.ok) throw new Error(r.status); return r.json(); });
    const load = async () => {
      try{
        const [burning, pending, insp] = await Promise.all([
          get('/po-details?result=BURNING'), get('/po-details?result=PENDING'), get('/inspection-schedules/reminders')]);
        const late = r => r.end_datetime && new Date(r.end_datetime) < new Date();
        const tests = [...burning, ...pending.filter(late)].sort((a,b) => late(b) - late(a));
        const rows = insp.items.map(i => `<button class="insp" data-insp="1">🗓️ ${i.days_left ? 'Ngày mai' : 'Hôm nay'}: ${esc(i.inspector_name)} kiểm ${esc(i.orders.map(o => o.po_number).join(', '))}</button>`)
          .concat(tests.slice(0,8).map(r => `<button class="${late(r) ? 'late' : ''}" data-test="${Number(r.id)}">${late(r) ? '⏰ Quá giờ, chưa có kết quả' : '🔥 Đang đốt'}: ${esc(r.product_code)} · ${esc(r.po_number)} · ${esc(r.customer_name)}</button>`));
        if(tests.length > 8) rows.push(`<button data-all="1">Xem thêm ${tests.length - 8} test</button>`);
        box.innerHTML = '<h3>✅ Việc cần làm</h3>' + (rows.join('') || '<small>Không có việc đang chờ.</small>');
        box.hidden = false;
      }catch(err){ box.hidden = true; console.warn('Không tải được việc cần làm', err); }
    };
    box.addEventListener('click', async e => {
      const b = e.target.closest('button'); if(!b) return;
      if(b.dataset.insp) return switchView('inspection-schedule');
      switchView('tests');
      if(b.dataset.test && Auth.isLoggedIn()){ await loadClientsAndPos(); editRow(Number(b.dataset.test)); }
    });
    const dashboard = window.loadHomeDashboard;
    if(typeof dashboard === 'function') window.loadHomeDashboard = function(...args){ load(); return dashboard.apply(this, args); };
    load();
  }

  // 6. Gom nút phụ vào ⋯
  [['.test-list-head-actions','#importBtn,#burnLabelsBtn,#burnLabelsBtn ~ button'],
   ['.product-head-actions','#prod_open_import_btn,#prod_refresh_btn'],
   ['.sample-toolbar','#sampleLabelsBtn,#sampleLabelsXlsxBtn']].forEach(([wrap, items]) => {
    const box = $(wrap); if(!box) return;
    box.querySelectorAll(items).forEach(b => b.classList.add('ui-secondary'));
    const more = el('<button type="button" class="btn btn-ghost ui-more sample-toolbar-btn" title="Thêm thao tác">⋯</button>');
    more.onclick = () => box.classList.toggle('ui-more-open');
    box.appendChild(more);
  });
})();

/* Logo iSun trên thanh trên cùng (điện thoại), cạnh nút chọn ngôn ngữ */
(function(){
  const bar = document.querySelector('.sidebar-footer');
  if(!bar) return;
  const style = document.createElement('style');
  style.textContent = '#uiLogo{display:none}@media(max-width:900px), (pointer:coarse) and (max-height:500px){.view-tabs .sidebar-footer{margin-left:0!important;border-left:0!important;width:100%!important;box-sizing:border-box;padding-left:10px!important}#uiLogo{display:block;height:30px;width:auto;margin:0 auto 0 0;flex:0 1 auto;min-width:0;object-fit:contain;cursor:pointer}}@media(max-width:380px){#uiLogo{height:21px}}';
  document.head.appendChild(style);
  const logo = document.createElement('img');
  logo.id = 'uiLogo'; logo.src = '/isun-logo.png'; logo.alt = 'iSun';
  logo.onclick = () => switchView('home');
  bar.prepend(logo);
})();

/* Nút ngôn ngữ nằm giữa, cách đều logo và menu đăng nhập */
document.head.appendChild(Object.assign(document.createElement('style'), {textContent:
  '@media(max-width:900px), (pointer:coarse) and (max-height:500px){' +
  '.view-tabs .sidebar-footer{justify-content:space-between!important;gap:0!important;padding-right:10px!important}' +
  '.view-tabs .sidebar-footer>#uiLogo,.view-tabs .sidebar-footer>.app-language-picker,.view-tabs .sidebar-footer>.user-menu{margin:0!important;flex:0 0 auto!important}}'
}));

/* Thẻ nhật ký test đốt: cột trái mã + ảnh + màu, cột phải thông tin */
(function(){
  const row = '#view-tests table tbody tr[id^="row-"]';
  const td = `${row}>td`;
  document.head.appendChild(Object.assign(document.createElement('style'), {textContent:
    '@media(max-width:900px), (pointer:coarse) and (max-height:500px){' +
    `${row}{display:grid!important;grid-template-columns:96px minmax(0,1fr);grid-template-rows:repeat(10,auto) 1fr;column-gap:8px;padding:8px 10px!important;height:auto!important}` +
    `${td}{grid-column:2;display:grid!important;grid-template-columns:82px minmax(0,1fr);align-items:center;gap:6px;padding:2px 0!important;min-height:24px;height:auto!important;min-width:0;align-content:center;text-align:left!important;white-space:normal!important;position:static!important;background:transparent!important}` +
    `${td}::before{flex:none!important}` +
    `${td}>*{grid-column:2;justify-self:start;min-width:0;margin:0}` +
    `${td}[data-label]::before{grid-column:1;grid-row:1;font-family:system-ui,sans-serif;font-weight:400}` +
    `${td}:nth-child(1){grid-column:1 / -1;grid-row:1;display:block!important;min-height:0}` +
    `${td}:nth-child(2){grid-column:1;grid-row:4 / span 6;display:flex!important;justify-content:center;align-items:flex-start;width:auto!important}` +
    `${td}:nth-child(2)::before{display:none}` +
    `${td}:nth-child(2) .product-image-thumb{width:80px;height:80px;border-radius:8px}` +
    `${td}:nth-child(3){grid-column:1;grid-row:2 / span 2;display:flex!important;flex-direction:column;align-items:center;justify-content:flex-start;gap:6px;text-align:center!important}` +
    `${td}:nth-child(3)::before{display:none}` +
    `${td}:nth-child(3) .burn-photo-wrap{display:flex;flex-direction:column;align-items:center;gap:6px}` +
    `${td}:nth-child(3) .burn-photo-thumb img{width:76px;height:76px;object-fit:cover;border-radius:8px}` +
    '}'
  }));
})();

document.head.appendChild(Object.assign(document.createElement("style"), {textContent:
  "@media(max-width:900px), (pointer:coarse) and (max-height:500px){#view-tests table tbody tr[id^=row-]>td.test-info-cell[data-label]::before{grid-row:1 / span 2}}"}));
