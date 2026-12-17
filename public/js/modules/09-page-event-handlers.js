// ==================== OUTSIDE-CLICK ====================
document.getElementById('samplePhotoViewerModal')?.addEventListener('click', function(e){ if(e.target === this) closeSamplePhotoViewer(); });
document.addEventListener('click', function(e){
  const m = document.getElementById('sampleModal');
  if(!m || !m.classList.contains('show')) return;
  if(e.target === m && typeof closeSampleModal === 'function') closeSampleModal();
});
document.getElementById('lightboxImg')?.addEventListener('click', function(e){ e.stopPropagation(); });
document.getElementById('lightboxImg')?.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  const menu = document.getElementById('lightboxContextMenu');
menu.classList.add('show');
menu.style.left = `${Math.max(8, Math.min(event.clientX, window.innerWidth - menu.offsetWidth - 8))}px`;
menu.style.top = `${Math.max(8, Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 8))}px`;
});

switchView('home');
