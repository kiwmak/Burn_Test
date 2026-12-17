/* Menu nổi trên điện thoại: Chụp ảnh test, Chụp ảnh mẫu, Thêm mới test
   Breakpoint 900px đồng bộ với mobile-ui / sidebar CSS.
   FAB bị ẩn khi mobile-ui active (bottom nav đã có nút Tạo/Chụp). */
(function(){
  const style = document.createElement('style');
  style.textContent = `
#mqMenu{display:none}
@media(max-width:900px), (pointer:coarse) and (max-height:500px){
  /* z-index thấp hơn .modal-overlay (100) để không che hộp thoại đang mở */
  #mqMenu{display:flex;position:fixed;left:12px;bottom:calc(72px + env(safe-area-inset-bottom,0px));z-index:90;flex-direction:column;align-items:flex-start;gap:10px}
  #mqList{display:flex;flex-direction:column;gap:8px}
  #mqList[hidden]{display:none}
  #mqList button{min-height:48px;padding:0 18px;border:1px solid #d9e2ea;border-radius:23px;background:#fff;color:#17324a;font:600 14px/1.2 inherit;font-family:inherit;text-align:left;white-space:nowrap;box-shadow:0 6px 18px rgba(20,60,100,.25);cursor:pointer;touch-action:manipulation}
  #mqFab{width:52px;height:52px;border:0;border-radius:50%;background:#b8622f;color:#fff;font-size:28px;line-height:1;box-shadow:0 8px 22px rgba(20,60,100,.35);cursor:pointer;transition:transform .15s;touch-action:manipulation}
  #mqMenu.open #mqFab{transform:rotate(45deg)}
  /* padding-bottom do mobile-ui quản lý — không cộng thêm ở đây */
}
@media print{#mqMenu{display:none!important}}`;
  document.head.appendChild(style);

  const box = document.createElement('div');
  box.id = 'mqMenu';
  box.innerHTML = `
    <div id="mqList" hidden>
      <button type="button" data-mq="test-photo">📷 Chụp ảnh test</button>
      <button type="button" data-mq="sample-photo">🧪 Chụp ảnh mẫu</button>
      <button type="button" data-mq="new-test" data-require-auth="1">＋ Thêm mới test</button>
    </div>
    <button type="button" id="mqFab" aria-label="Thao tác nhanh" aria-expanded="false" aria-controls="mqList">＋</button>`;
  document.body.appendChild(box);

  const list = box.querySelector('#mqList');
  const fab = box.querySelector('#mqFab');
  function setOpen(open){
    list.hidden = !open;
    box.classList.toggle('open', open);
    fab.setAttribute('aria-expanded', String(open));
  }

  const actions = {
    'test-photo': () => switchView('photo-capture'),
    'sample-photo': () => switchView('sample-photo-capture'),
    'new-test': () => {
      if(!Auth.isLoggedIn()) return openLogin();
      switchView('tests');
      prepareNewTest();
    }
  };

  box.addEventListener('click', event => {
    if(event.target.closest('#mqFab')) return setOpen(list.hidden);
    const item = event.target.closest('[data-mq]');
    if(!item) return;
    setOpen(false);
    window.scrollTo(0, 0);
    actions[item.dataset.mq]();
  });
  document.addEventListener('click', event => { if(!box.contains(event.target)) setOpen(false); });
  document.addEventListener('keydown', event => { if(event.key === 'Escape') setOpen(false); });
})();
