window.SheetModules = window.SheetModules || {};
window.SheetModules.modes = (() => {
  const ITEMS = [{ id: 'read', label: '👁 Чтение' }, { id: 'edit', label: '✏ Редакт.' }, { id: 'paste', label: '📋 Вставка' }];
  let active = localStorage.getItem('grid_sheet_mode_v2') || 'read';
  let controller = null;

  function updateBtn() {
    const el = document.getElementById('btn-top-mode');
    if (!el) return;
    el.textContent = (ITEMS.find(x => x.id === active) || ITEMS[0]).label;
    el.onclick = () => {
      active = ITEMS[(ITEMS.findIndex(x => x.id === active) + 1) % ITEMS.length].id;
      localStorage.setItem('grid_sheet_mode_v2', active);
      updateBtn();
      if (controller) controller.refresh();
    };
  }

  function locked(rows, r, c) {
    const row = rows[r];
    if (!row || row.locked || (row.lockedCols && row.lockedCols[c])) return true;
    for (let i = r; i >= 0; i--) if (rows[i].tpl === 'header') return Boolean(rows[i].locked);
    return false;
  }

  document.addEventListener('DOMContentLoaded', updateBtn);

  return {
    bindApp(api) { controller = api; updateBtn(); },
    getMode: () => active,
    getBadge: () => '',
    isCellLocked: locked,
    canEditCell: (rows, r, c) => active === 'edit' && !locked(rows, r, c),
    canPasteCell: (rows, r, c) => active === 'paste' && !locked(rows, r, c),
    canEditTitle: () => active === 'edit',
    canModifyStructure: () => active === 'edit' || active === 'paste',
    renderMenu: () => {}
  };
})();
