window.SheetModules = window.SheetModules || {};

window.SheetModules.multiView = (() => {
  const columns = new Map(); // docId -> { id, title, el, scrollPos }
  let activeId = null;

  function injectStyles() {
    if (document.getElementById('mv-grid-styles')) return;
    const style = document.createElement('style');
    style.id = 'mv-grid-styles';
    style.textContent = `
      body {
        display: grid;
        grid-template-rows: auto 1fr auto;
        min-height: 92vh;
        overflow: hidden;
      }
      .main {
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: minmax(100vmin, 100vh);
        overflow-x: auto;
        overflow-y: hidden;
        scroll-snap-type: x mandatory;
        scroll-behavior: smooth;
      }
      .container {
        scroll-snap-align: center;
        scroll-snap-stop: always;
        overflow-y: auto;
        height: 92vh;
        border: 1px dashed #ece89d;
        box-sizing: border-box;
        padding-bottom: 48px;
      }
      .container-bar {
        position: sticky;
        top: 0;
        z-index: 10;
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 4px 8px;
        background: rgba(94, 83, 115, 0.95);
        color: #fff;
        font-size: 12px;
        border-bottom: 1px dashed #ece89d;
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

  // Перенос живого #grid в центральную колонку при свайпе
  async function focusColumn(docId) {
    if (!columns.has(docId) || activeId === docId) return;

    const grid = document.getElementById('grid');
    const titleEl = document.getElementById('doc-title');
    if (!grid) return;

    // 1. Сохраняем слепок и позицию прокрутки покидаемой колонки
    if (activeId && columns.has(activeId)) {
      const prev = columns.get(activeId);
      prev.scrollPos = prev.el.scrollTop;
      prev.title = titleEl?.textContent.trim() || prev.title;
      const barTitle = prev.el.querySelector('.c-title');
      if (barTitle) barTitle.textContent = prev.title;

      // Оставляем визуальный слепок в старой колонке
      const snapshot = grid.cloneNode(true);
      snapshot.removeAttribute('id');
      snapshot.classList.add('grid-snapshot');
      snapshot.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
      prev.el.appendChild(snapshot);
    }

    // 2. Переносим живой #grid в новую активную колонку
    activeId = docId;
    const next = columns.get(docId);
    next.el.querySelector('.grid-snapshot')?.remove();
    next.el.appendChild(grid);

    // 3. Загружаем данные новой таблицы через штатный SheetStore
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

    // Восстанавливаем вертикальный скролл и аккордеон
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

    // Отслеживаем остановку горизонтального scroll-snap
    let snapTimer = null;
    main.addEventListener('scroll', () => {
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => {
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
      }, 150);
    }, { passive: true });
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
    col.el.scrollIntoView({ behavior: 'smooth', inline: 'center' });
    await focusColumn(docId);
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

  // Добавляем кнопку «◫ В колонку» в окно списка таблиц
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
