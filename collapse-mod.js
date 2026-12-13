window.SheetModules = window.SheetModules || {};

window.SheetModules.collapse = (() => {
  const collapsedIds = new Set();
  const HOLD_MS = 450;
  const MOVE_LIMIT = 12;

  function syncGrid() {
    const grid = document.getElementById('grid');
    if (!grid) return;

    const rowsData = window.SheetStore?.getState()?.rows || [];
    const domRows = Array.from(grid.querySelectorAll('.row-group'));
    let isHidden = false;

    domRows.forEach((rowEl, idx) => {
      const isHeader = rowEl.classList.contains('header');
      const rowId = rowsData[idx]?.id || `idx_${idx}`;

      if (isHeader) {
        isHidden = collapsedIds.has(rowId);
        rowEl.style.display = '';
        rowEl.dataset.collapseRowId = rowId;
        rowEl.classList.toggle('is-collapsed', isHidden);
        rowEl.style.borderBottom = isHidden ? '1px dashed #ece89d' : '';
        bindLongPress(rowEl);
      } else {
        rowEl.style.display = isHidden ? 'none' : '';
      }
    });
  }

  function bindLongPress(headerEl) {
    if (headerEl.dataset.collapseBound) return;
    headerEl.dataset.collapseBound = '1';

    let timer = null;
    let startX = 0;
    let startY = 0;
    let triggered = false;
    let wasMoved = false;
    let suppressedEdit = false;

    const clear = () => {
      clearTimeout(timer);
      timer = null;
    };

    headerEl.addEventListener('pointerdown', e => {
      const mode = window.SheetModules.modes?.getMode?.() || 'read';
      if (mode !== 'read' && mode !== 'edit') return;

      triggered = false;
      wasMoved = false;
      suppressedEdit = false;
      startX = e.clientX;
      startY = e.clientY;

      const cell = headerEl.querySelector('.col-full');
      if (cell) {
        cell.style.userSelect = 'none';
        // Если в режиме редактирования ячейка ещё не в фокусе — откладываем фокус до отпускания пальца
        if (mode === 'edit' && document.activeElement !== cell && cell.isContentEditable) {
          e.preventDefault();
          cell.contentEditable = 'false';
          suppressedEdit = true;
        }
      }

      timer = setTimeout(() => {
        triggered = true;
        if (navigator.vibrate) navigator.vibrate(35);
        window.getSelection()?.removeAllRanges();
        if (cell && document.activeElement === cell) cell.blur();
        toggleSection(headerEl.dataset.collapseRowId);
      }, HOLD_MS);
    });

    headerEl.addEventListener('pointermove', e => {
      if (!timer) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > MOVE_LIMIT) {
        wasMoved = true;
        clear();
      }
    });

    const handleRelease = isCancel => {
      clear();
      const cell = headerEl.querySelector('.col-full');
      if (!cell) return;

      cell.style.userSelect = '';

      if (suppressedEdit) {
        cell.contentEditable = 'true';
        // Если это был короткий тап без удержания и прокрутки — открываем клавиатуру как обычно
        if (!triggered && !wasMoved && !isCancel) {
          cell.focus();
        }
        suppressedEdit = false;
      }
    };

    headerEl.addEventListener('pointerup', () => handleRelease(false));
    headerEl.addEventListener('pointercancel', () => handleRelease(true));

    headerEl.addEventListener('click', e => {
      if (triggered) {
        e.preventDefault();
        e.stopPropagation();
        triggered = false;
      }
    }, true);

    headerEl.addEventListener('contextmenu', e => {
      const mode = window.SheetModules.modes?.getMode?.() || 'read';
      if (mode === 'read' || mode === 'edit') e.preventDefault();
    });
  }

  function toggleSection(rowId) {
    if (!rowId) return;
    if (collapsedIds.has(rowId)) {
      collapsedIds.delete(rowId);
    } else {
      collapsedIds.add(rowId);
    }
    syncGrid();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const grid = document.getElementById('grid');
    if (!grid) return;

    const observer = new MutationObserver(() => syncGrid());
    observer.observe(grid, { childList: true });
    syncGrid();
  });

  return { syncGrid, toggleSection };
})();
