window.SheetModules = window.SheetModules || {};

window.SheetModules.multiView = (() => {
  const columns = new Map();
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
        z-index: 1;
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
      .grid-snapshot {
        opacity: 0.85;
        pointer-events: none;
      }
    `;
    document.head.appendChild(style);
  }

  async function focusColumn(docId) {
    if (!columns.has(docId) || activeId === docId) return;

    const grid = document.getElementById('grid');
    const titleEl = document.getElementById('doc-title');
    if (!grid) return;

    // 1. Сохраняем слепок и скролл старой колонки
    if (activeId && columns.has(activeId)) {
      const prev = columns.get(activeId);
      prev.scrollPos = prev.el.scrollTop;
      prev.title = titleEl?.textContent.trim() || prev.title;
      const barTitle = prev.el.querySelector('.c-title');
      if (barTitle) barTitle.textContent = prev.title;

      prev.el.querySelector('.grid-snapshot')?.remove();
      const snapshot = grid.cloneNode(true);
      snapshot.removeAttribute('id');
      snapshot.classList.add('grid-snapshot');
      snapshot.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
      prev.el.appendChild(snapshot);
    }

    // 2. Переносим живой #grid в центральную колонку
    activeId = docId;
    const next = columns.get(docId);
    next.el.querySelector('.grid-snapshot')?.remove();
    next.el.appendChild(grid);

    // 3. Подгружаем данные таблицы
    SheetStore.setCurrentDocId(docId);
    const loaded = await SheetStore.loadFromServer();
    const state = loaded || SheetStore.load();

    if (titleEl) titleEl.textContent = state.title;
    const barTitle = next.el.querySelector('.c-title');
    if (barTitle) barTitle.textContent = state.title;

    if (window.SheetModules.renderer) {
      window.SheetModules.renderer.renderGrid(grid, state.rows, null, {
        onSelect: () => {},
        onBeforeChange: () => SheetStore.pushHistory(state.title, null, null),
        onChange: () => SheetStore.save(titleEl?.textContent || state.title, msg => {
          const st = document.getElementById('save-status');
          if (st) st.textContent = msg;
        }),
        onNotify: msg => {
          const st = document.getElementById('save-status');
          if (st) st.textContent = msg;
        }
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
      focusColumn(targetId);
    }
  }

  function initLayout() {
    const grid = document.getElementById('grid');
    if (!grid || grid.closest('.main')) return;

    const main = document.createElement('main');
    main.className = 'main';
    main.id = 'main-scroller';

    const firstId = SheetStore.getCurrentDocId();
    const firstTitle = SheetStore.getState().title || firstId;
    const firstContainer = createContainerEl(firstId, firstTitle, false);

    grid.parentNode.insertBefore(main, grid);
    firstContainer.appendChild(grid);
    main.appendChild(firstContainer);

    columns.set(firstId, { id: firstId, title: firstTitle, el: firstContainer, scrollPos: 0 });
    activeId = firstId;

    // Срабатывает строго ПОСЛЕ полной остановки скролла
    let snapTimer = null;
    main.addEventListener('scroll', () => {
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => detectCenteredColumn(main), 280);
    }, { passive: true });

    if ('onscrollend' in window) {
      main.addEventListener('scrollend', () => {
        clearTimeout(snapTimer);
        detectCenteredColumn(main);
      });
    }
  }

  async function openColumn(docId, title = docId) {
    const main = document.getElementById('main-scroller');
    if (!main) return;

    if (!columns.has(docId)) {
      const el = createContainerEl(docId, title, true);
      main.appendChild(el);
      columns.set(docId, { id: docId, title, el, scrollPos: 0 });
    }

    const col = columns.get(docId);
    isProgrammaticScroll = true;
    await focusColumn(docId);
    main.scrollTo({ left: col.el.offsetLeft, behavior: 'smooth' });
    setTimeout(() => { isProgrammaticScroll = false; }, 400);
  }

  function closeColumn(docId) {
    const col = columns.get(docId);
    if (!col || columns.size <= 1) return;

    const remainingIds = Array.from(columns.keys()).filter(id => id !== docId);
    const nextId = remainingIds[0];

    if (activeId === docId && nextId) {
      focusColumn(nextId);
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
