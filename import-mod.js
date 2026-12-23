window.SheetModules = window.SheetModules || {};

window.SheetModules.universalImport = (() => {
  function applyState(title, rows, pushHist) {
    const state = SheetStore.getState();
    const topDocsBtn = document.getElementById('btn-top-docs');
    const modalTitleInput = document.getElementById('modal-doc-title');
    const statusEl = document.getElementById('save-status');
    const setStatus = msg => { if (statusEl) statusEl.textContent = msg; };
    
    if (pushHist) SheetStore.pushHistory(state.title, null, null);
    rows.forEach(r => { if (!r.id) r.id = SheetStore.uid(); if (!r.lockedCols) r.lockedCols = {}; });
    
    state.title = title;
    state.rows = rows;
    if (topDocsBtn) {
      topDocsBtn.textContent = title;
      topDocsBtn.title = title;
    }
    if (modalTitleInput) {
      modalTitleInput.value = title;
    }
    document.title = title;
    
    const grid = document.getElementById('grid');
    if (window.SheetModules.renderer && grid) {
      window.SheetModules.renderer.renderGrid(grid, state.rows, null, {
        onSelect: () => {},
        onBeforeChange: () => SheetStore.pushHistory(state.title, null, null),
        onChange: () => SheetStore.save(state.title, setStatus),
        onNotify: setStatus
      });
    }
    SheetStore.save(state.title, setStatus);
  }
  
  async function handleFile(file) {
    const P = window.SheetModules.importParsers;
    const ext = file.name.split('.').pop().toLowerCase();
    try {
      let data;
      if (ext === 'json') data = await P.parseJson(file);
      else if (ext === 'html' || ext === 'htm') data = await P.parseHtml(file);
      else if (ext === 'csv') data = await P.parseCsv(file);
      else if (ext === 'txt') data = await P.parseTxt(file);
      else if (ext === 'xlsx') data = await P.parseXlsx(file);
      else throw new Error('Неизвестный формат');
      
      const title = (data.title || 'Импорт').trim();
      const createNew = confirm(`Файл: ${file.name}\n\nОК — Создать НОВУЮ таблицу\nОтмена — Перезаписать текущую`);
      
      if (createNew) {
        const res = await fetch('/api/docs/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, initialData: { title, rows: data.rows } })
        }).catch(() => null);
        
        const newId = (res && res.ok) ? (await res.json()).id : 'imp_' + Date.now().toString(36);
        SheetStore.setCurrentDocId(newId);
        applyState(title, data.rows, false);
      } else {
        applyState(title, data.rows, true);
      }
    } catch (e) {
      alert('Ошибка: ' + e.message);
    }
  }
  
  document.addEventListener('DOMContentLoaded', () => {
    const grid = document.querySelector('#docs-file-bar .option-grid');
    if (!grid) return;
    
    const input = Object.assign(document.createElement('input'), {
      type: 'file',
      accept: '.json,.html,.htm,.csv,.txt,.xlsx',
      style: 'display:none'
    });
    input.onchange = e => {
      const file = e.target.files && e.target.files[0];
      if (file) handleFile(file);
      input.value = '';
    };
    document.body.appendChild(input);
    
    const btn = Object.assign(document.createElement('div'), {
      className: 'option',
      textContent: '📥 Импорт (все)'
    });
    btn.onclick = () => {
      const overlay = document.getElementById('overlay');
      const tplMenu = document.getElementById('tpl-menu');
      const docsOverlay = document.getElementById('docs-overlay');
      const docsModal = document.getElementById('docs-modal');
      if (overlay) overlay.style.display = 'none';
      if (tplMenu) tplMenu.style.display = 'none';
      if (docsOverlay) docsOverlay.style.display = 'none';
      if (docsModal) docsModal.style.display = 'none';
      input.click();
    };
    grid.appendChild(btn);
  });
  
  return { handleFile };
})();