window.SheetModules = window.SheetModules || {};

window.SheetModules.multiView = (() => {
  const columns = new Map(); // docId -> { id, title, rows, el, mirrorEl, scrollPos, activeIndex }
  let activeId = null;
  let isProgrammaticScroll = false;

  function injectStyles() {
    if (document.getElementById('mv-grid-styles')) return;

    const topH = document.getElementById('top-bar')?.offsetHeight || 44;
    const botH = document.getElementById('bottom-bar')?.offsetHeight || 52;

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
        bottom: ${botH}px;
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
        border-right: 1px dashed rgba(236, 232, 157, 0.35);
        box-sizing: border-box;
        padding-bottom: 24px;
        overscroll-behavior-y: contain;
        contain: layout style;
      }
      .container-bar {
        position: sticky;
        top: 0;
        z-index: 5;
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 4px 10px;
        background: rgba(94, 83, 115, 0.96);
        color: #fff;
        font-size: 12px;
        border-bottom: 1px dashed rgba(236, 232, 157, 0.5);
      }
      .container-close {
        background: none;
        border: none;
        color: #ece89d;
        font-size: 15px;
        cursor: pointer;
        padding: 0 6px;
      }
    `;
    document.head.appendChild(style);
  }

  // Синхронное переключение живого #grid на активную страницу (без сети и миганий)
  function switchColumn(docId) {
    if (!columns.has(docId) || activeId === docId) return;

    const grid = document.getElementById('grid');
    const titleEl = document.getElementById('doc-title');
    const statusEl = document.getElementById('save-status');
    const setStatus = msg => { if (statusEl) statusEl.textContent = msg; };
    if (!grid) return;

    // 1. Сохраняем текущее состояние и зеркало покидаемой страницы
    if (activeId && columns.has(activeId)) {
      const prev = columns.get(activeId);
      prev.scrollPos = prev.el.scrollTop;
      prev.title = titleEl?.textContent.trim() || prev.title;
      const barTitle = prev.el.querySelector('.c-title');
      if (barTitle) barTitle.textContent = prev.title;

      // Запоминаем выделенную строку на старой странице
      const rowsEls = Array.from(grid.querySelectorAll('.row-group'));
      prev.activeIndex = rowsEls.findIndex(r => r.classList.contains('active'));
      if (prev.activeIndex === -1) prev.activeIndex = null;

      // Копируем HTML в зеркало, чтобы страница не пустела при свайпе
      prev.mirrorEl.innerHTML = grid.innerHTML;
      prev.mirrorEl.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
      prev.mirrorEl.style.display = '';
    }

    // 2. Переносим живой #grid в новую активную страницу
    activeId = docId;
    const next = columns.get(docId);
    next.mirrorEl.style.display = 'none';
    next.el.appendChild(grid);

    // 3. Обновляем состояние в SheetStore без потери ссылки на объект state
    SheetStore.setCurrentDocId(docId);
    const storeState = SheetStore.getState();
    storeState.title = next.title;
    storeState.rows = next.rows;

    if (titleEl) titleEl.textContent = next.title;
    const barTitle = next.el.querySelector('.c-title');
    if (barTitle) barTitle.textContent = next.title;

    // 4. Синхронно отрисовываем живую сетку с поддержкой фокуса строки
    if (window.SheetModules.renderer) {
      const selectRow = (idx) => {
        next.activeIndex = idx;
        grid.querySelectorAll('.row-group').forEach((g, i) => {
          g.classList.toggle('active', i === idx);
        });
      };

      window.SheetModules.renderer.renderGrid(grid, next.rows, next.activeIndex, {
        onSelect: (idx) => selectRow(idx),
        onBeforeChange: () => SheetStore.pushHistory(next.title, next.activeIndex, null),
        onChange: () => {
          if (titleEl) {
            next.title = titleEl.textContent.trim() || next.title;
            const hText = next.el.querySelector('.c-title');
            if (hText) hText.textContent = next.title;
          }
          SheetStore.save(next.title, setStatus);
        },
        onNotify: setStatus
      });
    }

    next.el.scrollTop = next.scrollPos || 0;
    window.SheetModules.collapse?.syncGrid?.();
  }

  function createContainerEl(docId, title, closable) {
    const sec = document.createElement('section');
    sec.className = 'container';
    sec.dataset.docId = docId;
    sec.innerHTML = `
      <div class="container-bar">
        <span class="c-title">${title}</span>
        ${closable ? '<button type="button" class="container-close">✕</button>' : ''}
      </div>
      <div class="grid-table mirror-grid"></div>
    `;
    if (closable) {
      sec.querySelector('.container-close').onclick = () => closeColumn(docId);
    }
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
    firstContainer.innerHTML = `
      <div class="container-bar"><span class="c-title">${state.title || firstId}</span></div>
      <div class="grid-table mirror-grid" style="display:none;"></div>
    `;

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

    // Синхронизируем данные первой страницы после стартовой загрузки с сервера
    new MutationObserver(() => {
      if (activeId === firstId) {
        const st = SheetStore.getState();
        firstCol.title = st.title;
        firstCol.rows = st.rows;
        const barTitle = firstContainer.querySelector('.c-title');
        if (barTitle) barTitle.textContent = st.title;
      }
    }).observe(grid, { childList: true });

    let snapTimer = null;
    main.addEventListener('scroll', () => {
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => detectCenteredColumn(main), 140);
    }, { passive: true });
  }

  async function openColumn(docId, title = docId) {
    const main = document.getElementById('main-scroller');
    if (!main) return;

    if (!columns.has(docId)) {
      const el = createContainerEl(docId, title, true);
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

      const finalTitle = data?.title || title;
      el.querySelector('.c-title').textContent = finalTitle;

      columns.set(docId, {
        id: docId,
        title: finalTitle,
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

    const nextId = Array.from(columns.keys()).find(id => id !== docId);
    if (activeId === docId && nextId) {
      switchColumn(nextId);
    }
    col.el.remove();
    columns.delete(docId);
  }

  function hookDocsList() {
    const list = document.getElementById('docs-list');
    if (!list) return;

    new MutationObserver(() => {
      list.querySelectorAll('.doc-item').forEach(item => {
        if (item.dataset.colBtn) return;
        const m = (item.querySelector('.doc-meta')?.textContent || '').match(/^([^\s]+)\.json/);
        if (!m || columns.has(m[1])) return;

item.dataset.colBtn = '1';
const docId = m[1];
const title = item.querySelector('.doc-name')?.textContent.replace(/^●\s*/, '') || docId;
const btn = document.createElement('button');
btn.type = 'button';
btn.className = 'doc-restore-btn';
btn.style.marginRight = '6px';
btn.textContent = '◫ Рядом';
btn.onclick = e => {
  e.stopPropagation();
  document.getElementById('docs-overlay').style.display = 'none';
  document.getElementById('docs-modal').style.display = 'none';
  openColumn(docId, title);
};
const del = item.querySelector('.doc-del-btn');
if (del) item.insertBefore(btn, del);
else item.appendChild(btn);
});
}).observe(list, { childList: true });
}
document.addEventListener('DOMContentLoaded', () => {
  injectStyles();
  initLayout();
  hookDocsList();
});
return { openColumn, closeColumn };
})();