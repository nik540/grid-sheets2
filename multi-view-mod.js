window.SheetModules = window.SheetModules || {};

window.SheetModules.multiView = (() => {
  const panes = new Map();
  let activePaneId = null;

  function injectStyles() {
    if (document.getElementById('multi-view-styles')) return;
    const style = document.createElement('style');
    style.id = 'multi-view-styles';
    style.textContent = `
      body {
        overflow: hidden;
      }
      .main {
        display: flex;
        flex-direction: row;
        overflow-x: auto;
        overflow-y: hidden;
        scroll-snap-type: x mandatory;
        scroll-behavior: smooth;
        width: 100%;
        height: calc(100vh - 96px);
        -webkit-overflow-scrolling: touch;
      }
      .main::-webkit-scrollbar { height: 4px; }
      .main::-webkit-scrollbar-thumb { background: rgba(150, 150, 150, 0.4); border-radius: 2px; }

      .sheet-pane {
        flex: 0 0 100%;
        width: 100%;
        max-width: 100%;
        height: 100%;
        overflow-y: auto;
        overflow-x: hidden;
        overscroll-behavior-y: contain;
        -webkit-overflow-scrolling: touch;
        scroll-snap-align: start;
        scroll-snap-stop: always;
        box-sizing: border-box;
        border-right: 1px solid rgba(255, 255, 255, 0.12);
        padding-bottom: 32px;
      }
      @media (min-width: 768px) {
        .sheet-pane { flex: 0 0 420px; width: 420px; }
      }
      .sheet-pane.is-focused {
        box-shadow: inset 0 2px 0 #4AF6BB;
      }
      .pane-header {
        position: sticky;
        top: 0;
        z-index: 15;
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 6px 10px;
        background: #2b2635;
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
    `;
    document.head.appendChild(style);
  }

  function activatePane(docId) {
    if (!panes.has(docId) || activePaneId === docId) return;

    const prevPane = panes.get(activePaneId);
    const titleEl = document.getElementById('doc-title');

    if (prevPane && titleEl) {
      prevPane.title = titleEl.textContent.trim() || prevPane.title;
      const prevHeaderTitle = prevPane.el.querySelector('.pane-title-text');
      if (prevHeaderTitle) prevHeaderTitle.textContent = prevPane.title;
    }

    activePaneId = docId;
    const nextPane = panes.get(docId);

    panes.forEach((p, id) => {
      p.el.classList.toggle('is-focused', id === docId);
    });

    SheetStore.setCurrentDocId(docId);
    const storeState = SheetStore.getState();
    storeState.title = nextPane.title;
    storeState.rows = nextPane.rows;

    if (titleEl) titleEl.textContent = nextPane.title;
    renderPaneGrid(nextPane);
  }

  function renderPaneGrid(pane) {
    const statusEl = document.getElementById('save-status');
    const setStatus = msg => { if (statusEl) statusEl.textContent = msg; };

    if (!window.SheetModules.renderer || !pane.gridEl) return;

    pane.gridEl.dataset.docId = pane.id;

    window.SheetModules.renderer.renderGrid(pane.gridEl, pane.rows, pane.activeIndex, {
      onSelect: (idx, col) => {
        pane.activeIndex = idx;
        pane.activeCol = col;
        if (activePaneId !== pane.id) activatePane(pane.id);
      },
      onBeforeChange: () => {
        if (activePaneId !== pane.id) activatePane(pane.id);
        SheetStore.pushHistory(pane.title, pane.activeIndex, pane.activeCol);
      },
      onChange: () => {
        const titleEl = document.getElementById('doc-title');
        if (activePaneId === pane.id && titleEl) {
          pane.title = titleEl.textContent.trim() || pane.title;
          const hText = pane.el.querySelector('.pane-title-text');
          if (hText) hText.textContent = pane.title;
        }
        SheetStore.save(pane.title, setStatus);
      },
      onNotify: setStatus
    });

    // Сообщаем аккордеону, что сетка обновилась
    window.SheetModules.collapse?.syncAll?.();
  }

  function setupMainContainer() {
    const grid = document.getElementById('grid');
    if (!grid || grid.closest('.main')) return;

    const main = document.createElement('main');
    main.className = 'main';
    main.id = 'sheets-main';

    const primaryId = SheetStore.getCurrentDocId();
    const initialState = SheetStore.getState();

    grid.dataset.docId = primaryId;

    const primaryPaneEl = document.createElement('section');
    primaryPaneEl.className = 'sheet-pane is-focused';
    primaryPaneEl.dataset.docId = primaryId;

    const header = document.createElement('div');
    header.className = 'pane-header';
    header.innerHTML = `<span class="pane-title-text">${initialState.title || primaryId}</span>`;

    grid.parentNode.insertBefore(main, grid);
    primaryPaneEl.appendChild(header);
    primaryPaneEl.appendChild(grid);
    main.appendChild(primaryPaneEl);

    const primaryPane = {
      id: primaryId,
      title: initialState.title,
      rows: initialState.rows,
      el: primaryPaneEl,
      gridEl: grid,
      activeIndex: null,
      activeCol: null
    };

    panes.set(primaryId, primaryPane);
    activePaneId = primaryId;

    primaryPaneEl.addEventListener('pointerdown', () => activatePane(primaryId));

    let scrollTimer = null;
    main.addEventListener('scroll', () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const mainRect = main.getBoundingClientRect();
        let bestId = null;
        let minDiff = Infinity;

        panes.forEach((p, id) => {
          const diff = Math.abs(p.el.getBoundingClientRect().left - mainRect.left);
          if (diff < minDiff) {
            minDiff = diff;
            bestId = id;
          }
        });

        if (bestId && bestId !== activePaneId) {
          activatePane(bestId);
        }
      }, 120);
    }, { passive: true });
  }

  async function openSideBySide(docId) {
    if (panes.has(docId)) {
      const existing = panes.get(docId);
      activatePane(docId);
      existing.el.scrollIntoView({ behavior: 'smooth', inline: 'start' });
      return;
    }

    const main = document.getElementById('sheets-main');
    if (!main) return;

    const paneEl = document.createElement('section');
    paneEl.className = 'sheet-pane';
    paneEl.dataset.docId = docId;
    paneEl.innerHTML = '<div class="pane-header"><span>Загрузка...</span></div>';
    main.appendChild(paneEl);

    try {
      const res = await fetch(`/api/load?doc=${encodeURIComponent(docId)}`, { cache: 'no-store' });
      const data = res.ok
        ? await res.json()
        : JSON.parse(localStorage.getItem('grid_sheet_cache_' + docId) || 'null');

      if (!data || !Array.isArray(data.rows)) {
        paneEl.innerHTML = '<div class="pane-header"><span>Ошибка загрузки</span></div>';
        return;
      }

      data.rows.forEach(r => {
        if (!r.id) r.id = SheetStore.uid();
        if (!r.lockedCols) r.lockedCols = {};
      });

      paneEl.innerHTML = `
        <div class="pane-header">
          <span class="pane-title-text">${data.title || docId}</span>
          <button type="button" class="pane-close" title="Закрыть колонку">✕</button>
        </div>
        <div class="grid-table side-grid" data-doc-id="${docId}"></div>
      `;

      const gridEl = paneEl.querySelector('.side-grid');
      const paneObj = {
        id: docId,
        title: data.title || docId,
        rows: data.rows,
        el: paneEl,
        gridEl,
        activeIndex: null,
        activeCol: null
      };

      panes.set(docId, paneObj);

      paneEl.addEventListener('pointerdown', () => activatePane(docId));
      paneEl.querySelector('.pane-close').onclick = e => {
        e.stopPropagation();
        closeSidePane(docId);
      };

      renderPaneGrid(paneObj);
      activatePane(docId);
      paneEl.scrollIntoView({ behavior: 'smooth', inline: 'start' });
    } catch (e) {
      paneEl.innerHTML = '<div class="pane-header"><span>Ошибка сети</span></div>';
    }
  }

  function closeSidePane(docId) {
    const pane = panes.get(docId);
    if (!pane || panes.size <= 1) return;

    pane.el.remove();
    panes.delete(docId);

    if (activePaneId === docId) {
      const fallbackId = Array.from(panes.keys())[0];
      if (fallbackId) {
        activatePane(fallbackId);
        panes.get(fallbackId).el.scrollIntoView({ behavior: 'smooth', inline: 'start' });
      }
    }
  }

  function hookInitialLoad() {
    const grid = document.getElementById('grid');
    if (!grid) return;

    const observer = new MutationObserver(() => {
      const primaryId = SheetStore.getCurrentDocId();
      const pane = panes.get(primaryId);
      if (pane && activePaneId === primaryId) {
        const state = SheetStore.getState();
        pane.title = state.title;
        pane.rows = state.rows;
        grid.dataset.docId = primaryId;
        const hText = pane.el.querySelector('.pane-title-text');
        if (hText) hText.textContent = state.title;
      }
    });
    observer.observe(grid, { childList: true });
  }

  function hookDocsModal() {
    const docsList = document.getElementById('docs-list');
    if (!docsList) return;

    const observer = new MutationObserver(() => {
      docsList.querySelectorAll('.doc-item').forEach(item => {
        if (item.dataset.sideBtnAdded) return;
        const meta = item.querySelector('.doc-meta')?.textContent || '';
        const match = meta.match(/^([^\s]+)\.json/);
        if (!match) return;

        const docId = match[1];
        if (panes.has(docId)) return;

        item.dataset.sideBtnAdded = '1';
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
function getPaneRows(docId) {
return panes.get(docId)?.rows || null;
}
document.addEventListener('DOMContentLoaded', () => {
injectStyles();
setupMainContainer();
hookInitialLoad();
hookDocsModal();
});
return { openSideBySide, closeSidePane, activatePane, getPaneRows };
})();
