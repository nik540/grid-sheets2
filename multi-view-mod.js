window.SheetModules = window.SheetModules || {};

window.SheetModules.multiView = (() => {
  const columns = new Map(); // docId -> { id, title, rows, el, mirrorEl, scrollPos, activeIndex }
  let activeId = null;
  let isProgrammaticScroll = false;

  function injectStyles() {
    if (document.getElementById('mv-grid-styles')) return;

    const topH = document.getElementById('top-bar')?.offsetHeight || 44;

    const style = document.createElement('style');
    style.id = 'mv-grid-styles';
    style.textContent = `
      html, body {
        overflow: hidden !important;
        height: 100%;
      }
      .main {
        position: fixed;
        top: ${topH}px;
        left: 0;
        right: 0;
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: 100%;
        overflow-x: auto;
        overflow-y: hidden;
        scroll-snap-type: x mandatory;
        overscroll-behavior-x: contain;
        -webkit-overflow-scrolling: touch;
      }
      @media (min-width: 768px) {
        .main { grid-auto-columns: minmax(420px, 50vw); }
      }
      .container {
        scroll-snap-align: center;
        scroll-snap-stop: always;
        overflow-y: auto;
        overflow-x: hidden;
        height: 100%;
        border-right: 1px dashed rgba(236, 232, 157, 0.25);
        box-sizing: border-box;
        padding-bottom: 24px;
        overscroll-behavior-y: contain;
        contain: layout style;
      }
      .mv-tab-btn {
        margin-right: 6px;
        padding: 4px 8px;
        font-size: 13px;
        border-radius: 6px;
        cursor: pointer;
      }
      .mv-close-btn {
        background: rgba(255, 80, 80, 0.18);
        color: #ff8a8a;
        border: 1px solid rgba(255, 80, 80, 0.4);
      }
    `;
    document.head.appendChild(style);
  }

  function switchColumn(docId) {
    if (!columns.has(docId) || activeId === docId) return;

    const grid = document.getElementById('grid');
    const titleEl = document.getElementById('doc-title');
    const statusEl = document.getElementById('save-status');
    const setStatus = msg => { if (statusEl) statusEl.textContent = msg; };
    if (!grid) return;

    // 1. Сохраняем состояние и зеркало покидаемой таблицы
    if (activeId && columns.has(activeId)) {
      const prev = columns.get(activeId);
      prev.scrollPos = prev.el.scrollTop;
      prev.title = titleEl?.textContent.trim() || prev.title;
      prev.rows = SheetStore.getState().rows;

      const rowsEls = Array.from(grid.querySelectorAll('.row-group'));
      prev.activeIndex = rowsEls.findIndex(r => r.classList.contains('active'));
      if (prev.activeIndex === -1) prev.activeIndex = null;

      prev.mirrorEl.innerHTML = grid.innerHTML;
      prev.mirrorEl.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
      prev.mirrorEl.style.display = '';
    }

    // 2. Переносим живой #grid в центральную страницу
    activeId = docId;
    const next = columns.get(docId);
    next.mirrorEl.style.display = 'none';
    next.el.appendChild(grid);

    // 3. Обновляем SheetStore и уведомляем остальные модули (actions.js, lock-mod.js)
    SheetStore.setCurrentDocId(docId);
    SheetStore.setState({ title: next.title, rows: next.rows });

    if (titleEl) titleEl.textContent = next.title;

    // 4. Синхронный рендер живой сетки с сохранением фокуса строки
    if (window.SheetModules.renderer) {
      const selectRow = idx => {
        next.activeIndex = idx;
        grid.querySelectorAll('.row-group').forEach((g, i) => {
          g.classList.toggle('active', i === idx);
        });
        window.SheetModules.rowLock?.syncButtonUI?.();
      };

      window.SheetModules.renderer.renderGrid(grid, next.rows, next.activeIndex, {
        onSelect: idx => selectRow(idx),
        onBeforeChange: () => SheetStore.pushHistory(next.title, next.activeIndex, null),
        onChange: () => {
          if (titleEl) next.title = titleEl.textContent.trim() || next.title;
          SheetStore.save(next.title, setStatus);
        },
        onNotify: setStatus
      });
    }

    next.el.scrollTop = next.scrollPos || 0;
    window.SheetModules.collapse?.syncGrid?.();
    window.SheetModules.rowLock?.syncButtonUI?.();
  }

  function createContainerEl(docId) {
    const sec = document.createElement('section');
    sec.className = 'container';
    sec.dataset.docId = docId;
    sec.innerHTML = `<div class="grid-table mirror-grid"></div>`;
    return sec;
  }

  function detectCenteredColumn(main) {
    if (isProgrammaticScroll) return;
    const center = main.scrollLeft + main.clientWidth / 2;
    let targetId = null;
    let bestDist = Infinity;

    columns.forEach((col, id) => {
      const colCenter = col.el.offsetLeft + col.el.offsetWidth / 2;
      const dist = Math.abs(center - colCenter);
      if (dist < bestDist) {
        bestDist = dist;
        targetId = id;
      }
    });

    if (targetId && targetId !== activeId) {
      switchColumn(targetId);
    }
  }

  function initLayout() {
    const grid = document.getElementById('grid');
    if (!grid || grid.closest('.main')) return;

    const main = document.createElement('main');
    main.className = 'main';
    main.id = 'main-scroller';

    const firstId = SheetStore.getCurrentDocId();
    const state = SheetStore.getState();

    const firstContainer = document.createElement('section');
    firstContainer.className = 'container';
    firstContainer.dataset.docId = firstId;
    firstContainer.innerHTML = `<div class="grid-table mirror-grid" style="display:none;"></div>`;

    const mirrorEl = firstContainer.querySelector('.mirror-grid');
    grid.parentNode.insertBefore(main, grid);
    firstContainer.appendChild(grid);
    main.appendChild(firstContainer);

    const firstCol = {
      id: firstId,
      title: state.title || firstId,
      rows: state.rows,
      el: firstContainer,
      mirrorEl,
      scrollPos: 0,
      activeIndex: null
    };
    columns.set(firstId, firstCol);
    activeId = firstId;

    // Синхронизируем актуальную колонку при загрузке данных с сервера или Undo/Redo
    SheetStore.subscribe((newState, reason) => {
      if (reason === 'load' || reason === 'undo' || reason === 'redo') {
        const currentCol = columns.get(activeId);
        if (currentCol) {
          currentCol.title = newState.title;
          currentCol.rows = newState.rows;
        }
      }
    });

    let snapTimer = null;
    main.addEventListener('scroll', () => {
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => detectCenteredColumn(main), 140);
    }, { passive: true });

    const syncHeight = () => {
      const vv = window.visualViewport;
      const isKb = Boolean(vv && vv.height < window.screen.height * 0.72);
      document.body.classList.toggle('kb-open', isKb);
      const bot = (isKb || document.body.dataset.viewMode !== 'edit')
        ? 0
        : (document.getElementById('bottom-bar')?.offsetHeight || 52);
      main.style.height = `${Math.max(120, (vv ? vv.height : window.innerHeight) - (document.getElementById('top-bar')?.offsetHeight || 44) - bot)}px`;
    };

    window.visualViewport?.addEventListener('resize', syncHeight);
    window.addEventListener('resize', syncHeight);

    // Пересчитываем высоту области таблиц при переключении режима доступа (Чтение/Редакт./Вставка)
    new MutationObserver(syncHeight).observe(document.body, {
      attributes: true,
      attributeFilter: ['data-view-mode']
    });

    syncHeight();
  }

  async function openColumn(docId, title = docId) {
    const main = document.getElementById('main-scroller');
    if (!main) return;

    if (!columns.has(docId)) {
      const el = createContainerEl(docId);
      const mirrorEl = el.querySelector('.mirror-grid');
      main.appendChild(el);

      const res = await fetch(`/api/load?doc=${encodeURIComponent(docId)}`, { cache: 'no-store' }).catch(() => null);
      const data = res?.ok
        ? await res.json()
        : JSON.parse(localStorage.getItem('grid_sheet_cache_' + docId) || 'null');

      const rows = Array.isArray(data?.rows) ? data.rows : [];
      rows.forEach(r => {
        if (!r.id) r.id = SheetStore.uid();
        if (!r.lockedCols) r.lockedCols = {};
      });

      columns.set(docId, {
        id: docId,
        title: data?.title || title,
        rows,
        el,
        mirrorEl,
        scrollPos: 0,
        activeIndex: null
      });
    }

    const col = columns.get(docId);
    isProgrammaticScroll = true;
    switchColumn(docId);
    main.scrollTo({ left: col.el.offsetLeft, behavior: 'smooth' });
    setTimeout(() => { isProgrammaticScroll = false; }, 350);
  }

  function closeColumn(docId) {
    const col = columns.get(docId);
    if (!col || columns.size <= 1) return;

    const remainingIds = Array.from(columns.keys()).filter(id => id !== docId);
    const nextId = remainingIds[0];

    if (activeId === docId && nextId) {
      switchColumn(nextId);
      const nextCol = columns.get(nextId);
      const main = document.getElementById('main-scroller');
      if (main && nextCol) {
        isProgrammaticScroll = true;
        main.scrollTo({ left: nextCol.el.offsetLeft, behavior: 'smooth' });
        setTimeout(() => { isProgrammaticScroll = false; }, 350);
      }
    }

    col.el.remove();
    columns.delete(docId);
    renderDocsButtons();
  }

  // Отрисовка кнопок «◫ Рядом» и «✕» (слева от корзины) в окне списка таблиц
  function renderDocsButtons() {
    const list = document.getElementById('docs-list');
    if (!list) return;

    list.querySelectorAll('.doc-item').forEach(item => {
      item.querySelectorAll('.mv-tab-btn').forEach(b => b.remove());

      const m = (item.querySelector('.doc-meta')?.textContent || '').match(/^([^\s]+)\.json/);
      if (!m) return;

      const docId = m[1];
      const title = item.querySelector('.doc-name')?.textContent.replace(/^●\s*/, '') || docId;
const isOpened = columns.has(docId);
const delBtn = item.querySelector('.doc-del-btn');
if (isOpened && columns.size > 1) {
const closeBtn = document.createElement('button');
closeBtn.type = 'button';
closeBtn.className = 'doc-restore-btn mv-tab-btn mv-close-btn';
closeBtn.title = 'Закрыть вкладку';
closeBtn.textContent = '✕';
closeBtn.onclick = e => {
e.stopPropagation();
closeColumn(docId);
};
if (delBtn) item.insertBefore(closeBtn, delBtn);
else item.appendChild(closeBtn);
} else if (!isOpened) {
const openBtn = document.createElement('button');
openBtn.type = 'button';
openBtn.className = 'doc-restore-btn mv-tab-btn';
openBtn.textContent = '◫ Рядом';
openBtn.onclick = e => {
e.stopPropagation();
document.getElementById('docs-overlay').style.display = 'none';
document.getElementById('docs-modal').style.display = 'none';
openColumn(docId, title);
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
}
document.addEventListener('DOMContentLoaded', () => {
injectStyles();
initLayout();
hookDocsList();
});
return { openColumn, closeColumn };
})();