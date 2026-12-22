document.addEventListener('DOMContentLoaded', () => {
  const dom = {
    grid: document.getElementById('grid'),
    btnTopDocs: document.getElementById('btn-top-docs'),
    modalTitleInput: document.getElementById('modal-doc-title'),
    statusEl: document.getElementById('save-status'),
    modeBadge: document.getElementById('mode-badge'),
    btnDel: document.getElementById('btn-del'),
    btnUndo: document.getElementById('btn-undo'),
    btnRedo: document.getElementById('btn-redo')
  };
  
  const ModTemplates = window.SheetModules.templates;
  const ModActions = window.SheetModules.actions;
  const ModMenu = window.SheetModules.menu;
  
  ModTemplates.init();
  
  const appApi = ModActions.createController(dom);
  window.SheetModules.modes?.bindApp?.(appApi);
  
  if (dom.btnTopDocs) {
    if (window.SheetModules.docs) {
      dom.btnTopDocs.addEventListener('click', () => window.SheetModules.docs.openModal(appApi));
    } else {
      dom.btnTopDocs.style.display = 'none';
    }
  }
  
  ModMenu.init(appApi);
  
  dom.btnDel.addEventListener('click', () => appApi.deleteRow());
  
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.grid-table') && !e.target.closest('.bottom-bar') && !e.target.closest('.menu')) {
      appApi.setActive(null, null);
    }
  });
  
  appApi.refresh();
  appApi.syncFromServer();
});