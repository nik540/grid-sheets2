window.SheetModules = window.SheetModules || {};
window.SheetModules.modes = (() => {
  const modes = [{ id: 'read', t: '👁 Чтение' }, { id: 'edit', t: '✏ Редакт.' }, { id: 'paste', t: '📋 Вставка' }];
  let cur = localStorage.getItem('app_view_mode') || 'read', api = null;
  const sync = () => { if (document.body) document.body.dataset.viewMode = cur; const b = document.getElementById('btn-top-mode'); if (b) { b.textContent = (modes.find(x => x.id === cur) || modes[0]).t; b.onclick = () => { cur = modes[(modes.findIndex(x => x.id === cur) + 1) % modes.length].id; localStorage.setItem('app_view_mode', cur); sync(); api?.refresh(); }; } };
  document.addEventListener('DOMContentLoaded', sync);
  return { bindApp(c) { api = c; sync(); }, getMode: () => cur, getBadge: () => '', isCellLocked: (rows, r, c) => Boolean(rows[r]?.locked || rows[r]?.lockedCols?.[c]), canEditCell: (rows, r, c) => cur === 'edit' && !(rows[r]?.locked || rows[r]?.lockedCols?.[c]), canPasteCell: (rows, r, c) => cur === 'paste' && !(rows[r]?.locked || rows[r]?.lockedCols?.[c]), canEditTitle: () => cur === 'edit', canModifyStructure: () => cur !== 'read', renderMenu: () => {} };
})();
