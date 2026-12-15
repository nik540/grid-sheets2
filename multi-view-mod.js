window.SheetModules = window.SheetModules || {};

window.SheetModules.multiView = (() => {
  const openIds = []; // Список ID открытых соседних таблиц

  function injectStyles() {
    if (document.getElementById('multi-view-styles')) return;
    const style = document.createElement('style');
    style.id = 'multi-view-styles';
    style.textContent = `
      .main {
        display: flex;
        flex-direction: row;
        overflow-x: auto;
        overflow-y: hidden;
        scroll-snap-type: x mandatory;
        scroll-behavior: smooth;
        width: 100%;
        -webkit-overflow-scrolling: touch;
      }
      .main::-webkit-scrollbar { height: 4px; }
      .main::-webkit-scrollbar-thumb { background: rgba(150, 150, 150, 0.4); border-radius: 2px; }

      .sheet-pane {
        flex: 0 0 100%;
        width: 100%;
        max-width: 100%;
        scroll-snap-align: start;
        scroll-snap-stop: always;
        box-sizing: border-box;
        border-right: 1px solid rgba(255, 255, 255, 0.12);
        min-height: calc(100vh - 96px);
      }
      @media (min-width: 768px) {
        .sheet-pane { flex: 0 0 420px; width: 420px; }
      }
      .pane-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 6px 10px;
        background: rgba(94, 83, 115, 0.35);
        font-size: 13px;
        font-weight: 600;
        border-bottom: 1px dashed rgba(236, 232, 157, 0.4);
      }
      .pane-close {
        background: transparent;
        border: none;
        color: inherit;
        font-size: 15px;
        cursor: pointer;
        padding: 2px 6px;
        opacity: 0.8;
      }
      .pane-readonly .cell { opacity: 0.92; }
    `;
    document.head.appendChild(style);
  }

  // Оборачиваем основной #grid в <main class="main">
  function setupMainContainer() {
    const grid = document.getElementById('grid');
    if (!grid || grid.closest('.main')) return;

    const main = document.createElement('main');
    main.className = 'main';
    main.id = 'sheets-main';

    const primaryPane = document.createElement('section');
    primaryPane.className = 'sheet-pane active-pane';
    primaryPane.id = 'primary-pane';

    grid.parentNode.insertBefore(main, grid);
    primaryPane.appendChild(grid);
    main.appendChild(primaryPane);
  }

  // Отрисовка соседней таблицы-колонки (только чтение / быстрый просмотр)
  async function renderSidePane(docId) {
    const main = document.getElementById('sheets-main');
    if (!main) return;

    const paneId = `side-pane-${docId}`;
    let pane = document.getElementById(paneId);
    if (!pane) {
      pane = document.createElement('section');
      pane.className = 'sheet-pane pane-readonly';
      pane.id = paneId;
      main.appendChild(pane);
    }

    pane.innerHTML = '<div class="pane-header"><span>Загрузка...</span></div>';

    try {
      const res = await fetch(`/api/load?doc=${encodeURIComponent(docId)}`, { cache: 'no-store' });
      const data = res.ok
        ? await res.json()
        : JSON.parse(localStorage.getItem('grid_sheet_cache_' + docId) || 'null');

      if (!data || !Array.isArray(data.rows)) {
        pane.innerHTML = '<div class="pane-header"><span>Не удалось загрузить</span></div>';
        return;
      }

      pane.innerHTML = `
        <div class="pane-header">
          <span>📄 ${data.title || docId}</span>
          <div>
            <button type="button" class="pane-close" data-act="focus" title="Сделать активной">✏</button>
            <button type="button" class="pane-close" data-act="close" title="Закрыть колонку">✕</button>
          </div>
        </div>
        <div class="grid-table side-grid"></div>
      `;

      const sideGrid = pane.querySelector('.side-grid');
      if (window.SheetModules.renderer) {
        window.SheetModules.renderer.renderGrid(sideGrid, data.rows, null, {
          onSelect: () => {},
          onBeforeChange: () => {},
          onChange: () => {},
          onNotify: () => {}
        });
        // Делаем соседнюю колонку безопасной (без случайного редактирования)
        sideGrid.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
      }

      // Кнопка «Сделать активной для редактирования»
      pane.querySelector('[data-act="focus"]').onclick = () => {
        const prevId = SheetStore.getCurrentDocId();
        closeSidePane(docId, false);
        SheetStore.setCurrentDocId(docId);
        // Перезагружаем основную активную таблицу и добавляем прошлую рядом
        location.reload();
      };

      // Кнопка закрытия колонки
      pane.querySelector('[data-act="close"]').onclick = () => closeSidePane(docId, true);

      // Плавно прокручиваем .main к открытой таблице
      pane.scrollIntoView({ behavior: 'smooth', inline: 'start' });
    } catch (e) {
      pane.innerHTML = '<div class="pane-header"><span>Ошибка загрузки</span></div>';
    }
  }

  function openSideBySide(docId) {
    if (docId === SheetStore.getCurrentDocId()) {
      document.getElementById('primary-pane')?.scrollIntoView({ behavior: 'smooth', inline: 'start' });
      return;
    }
    if (!openIds.includes(docId)) openIds.push(docId);
    renderSidePane(docId);
  }

  function closeSidePane(docId, removeFromList) {
    document.getElementById(`side-pane-${docId}`)?.remove();
    if (removeFromList) {
      const idx = openIds.indexOf(docId);
      if (idx !== -1) openIds.splice(idx, 1);
    }
  }

  // Добавляем кнопку «➕ Рядом» в список таблиц в окне docs-modal
  function hookDocsModal() {
    const docsList = document.getElementById('docs-list');
    if (!docsList) return;

    const observer = new MutationObserver(() => {
      docsList.querySelectorAll('.doc-item').forEach(item => {
        if (item.dataset.sideBtnAdded || item.classList.contains('active-doc')) return;
        const meta = item.querySelector('.doc-meta')?.textContent || '';
        const match = meta.match(/^([^\s]+)\.json/);
        if (!match) return;

        item.dataset.sideBtnAdded = '1';
        const docId = match[1];

        const sideBtn = document.createElement('button');
        sideBtn.type = 'button';
        sideBtn.className = 'doc-restore-btn';
        sideBtn.style.marginRight = '6px';
        sideBtn.textContent = '◫ Рядом';
        sideBtn.onclick = e => {
          e.stopPropagation();
          document.getElementById('docs-overlay').style.display = 'none';
          document.getElementById('docs-modal').style.display = 'none';
          openSideBySide(docId);
        };

        const delBtn = item.querySelector('.doc-del-btn');
        if (delBtn) item.insertBefore(sideBtn, delBtn);
        else item.appendChild(sideBtn);
      });
    });

    observer.observe(docsList, { childList: true });
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectStyles();
    setupMainContainer();
    hookDocsModal();
  });

  return { openSideBySide, closeSidePane };
})();
