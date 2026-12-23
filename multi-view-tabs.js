window.SheetModules = window.SheetModules || {};

// UI-модуль кнопок «◫ Рядом» и «✕» в окне управления таблицами
window.SheetModules.multiViewTabs = (() => {
  // Создание кнопки «◫ Рядом» из шаблона #tpl-doc-side-btn в index.html
  function createSideOpenButton() {
    const tpl = document.getElementById('tpl-doc-side-btn');
    if (tpl && tpl.content && tpl.content.firstElementChild) {
      return tpl.content.firstElementChild.cloneNode(true);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'doc-restore-btn mv-tab-btn';
    btn.textContent = '◫ Рядом';
    return btn;
  }

  // Отрисовка кнопок управления вкладками рядом с названиями таблиц в #docs-list
  function renderDocsButtons() {
    const list = document.getElementById('docs-list');
    const mv = window.SheetModules.multiView;
    if (!list || !mv) return;

    const items = list.querySelectorAll('.doc-item');
    items.forEach(item => {
      item.querySelectorAll('.mv-tab-btn').forEach(b => b.remove());

      let docId = item.dataset.docId || '';
      if (!docId) {
        const metaEl = item.querySelector('.doc-meta');
        const metaText = metaEl ? metaEl.textContent : '';
        const dotIdx = metaText.indexOf('.json');
        if (dotIdx > 0) docId = metaText.slice(0, dotIdx).trim();
      }
      if (!docId) return;

      const nameEl = item.querySelector('.doc-name');
      const rawName = item.dataset.docTitle || (nameEl ? nameEl.textContent : docId);
      const title = rawName.replace(/^●\s*/, '').trim() || docId;
      const isOpened = mv.hasColumn(docId);
      const delBtn = item.querySelector('.doc-del-btn');

      if (isOpened && mv.getColumnCount() > 1) {
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'doc-restore-btn mv-tab-btn mv-close-btn';
        closeBtn.title = 'Закрыть вкладку';
        closeBtn.textContent = '✕';
        closeBtn.onclick = e => {
          e.stopPropagation();
          mv.closeColumn(docId);
        };
        if (delBtn) item.insertBefore(closeBtn, delBtn);
        else item.appendChild(closeBtn);
      } else if (!isOpened) {
        const openBtn = createSideOpenButton();
        openBtn.onclick = e => {
          e.stopPropagation();
          const overlay = document.getElementById('docs-overlay');
          const modal = document.getElementById('docs-modal');
          if (overlay) overlay.style.display = 'none';
          if (modal) modal.style.display = 'none';
          mv.openColumn(docId, title);
        };
        if (delBtn) item.insertBefore(openBtn, delBtn);
        else item.appendChild(openBtn);
      }
    });
  }

  function hookDocsList() {
    const list = document.getElementById('docs-list');
    if (!list) return;
    new MutationObserver(() => renderDocsButtons()).observe(list, { childList: true });
    renderDocsButtons();
  }

  document.addEventListener('DOMContentLoaded', hookDocsList);

  return { renderDocsButtons };
})();
