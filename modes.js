window.SheetModules = window.SheetModules || {};
window.SheetModules.modes = (() => {
  const list = [{ id: 'read', t: '👁 Чтение' }, { id: 'edit', t: '✏ Редакт.' }, { id: 'paste', t: '📋 Вставка' }];
  let cur = localStorage.getItem('grid_mode') || 'read';
  const sync = () => { const b = document.getElementById('btn-top-mode'); if (b) { b.textContent = list.find(x => x.id === cur)?.t || ''; b.onclick = () => { cur = list[(list.findIndex(x => x.id === cur) + 1) % list.length].id; localStorage.setItem('grid_mode', cur); sync(); document.getElementById('grid')?.click(); }; } };
  document.addEventListener('DOMContentLoaded', sync);
  return { getMode: () => cur, getBadge: () => '', isCellLocked: () => false, canEditCell: () => cur === 'edit', canPasteCell: () => cur === 'paste', canEditTitle: () => cur === 'edit', canModifyStructure: () => cur !== 'read', renderMenu: () => {} };
})();
