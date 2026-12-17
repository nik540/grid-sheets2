document.addEventListener('DOMContentLoaded', () => {
  const dom = {
    grid: document.getElementById('grid'),
    titleEl: document.getElementById('doc-title'),
    statusEl: document.getElementById('save-status'),
    modeBadge: document.getElementById('mode-badge'),
    btnDel: document.getElementById('btn-del')
  };

  const ModTemplates = window.SheetModules.templates;
  const ModActions = window.SheetModules.actions;
  const ModMenu = window.SheetModules.menu;
  const ModClipboard = window.SheetModules.clipboard;

  ModTemplates.init();

  const appApi = ModActions.createController(dom);
  window.SheetModules.modes?.bindApp?.(appApi);
  const btnTopDocs = document.getElementById('btn-top-docs');
  if (btnTopDocs) {
    if (window.SheetModules.docs) {
      btnTopDocs.addEventListener('click', () => window.SheetModules.docs.openModal(appApi));
    } else {
      btnTopDocs.style.display = 'none';
    }
  }

  ModMenu.init(appApi);

  dom.btnDel.addEventListener('click', () => appApi.deleteRow());

  let titleChangedSinceFocus = false;
  dom.titleEl.addEventListener('paste', ModClipboard.handlePlainPaste);
  dom.titleEl.addEventListener('focus', () => { titleChangedSinceFocus = false; });
  dom.titleEl.addEventListener('input', () => {
    if (!titleChangedSinceFocus) {
      appApi.recordHistory();
      titleChangedSinceFocus = true;
    }
    appApi.save();
  });

  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.grid-table') && !e.target.closest('.bottom-bar') && !e.target.closest('.menu')) {
      appApi.setActive(null, null);
    }
  });

  appApi.refresh();
  appApi.syncFromServer();
});
