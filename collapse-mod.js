window.SheetModules = window.SheetModules || {};

window.SheetModules.collapse = (() => {
  const collapsedKeys = new Set(); // Хранит ключи вида "docId::rowId"
  const HOLD_MS = 450;
  const MOVE_LIMIT = 12;
  
  function syncGridEl(grid) {
    if (!grid) return;
    
    const docId = grid.dataset.docId || window.SheetStore?.getCurrentDocId?.() || 'default';
    const paneRows = window.SheetModules.multiView?.getPaneRows?.(docId);
    const rowsData = paneRows || window.SheetStore?.getState()?.rows || [];
    
    const domRows = Array.from(grid.querySelectorAll('.row-group'));
    let isHidden = false;
    
    domRows.forEach((rowEl, idx) => {
      const isHeader = rowEl.classList.contains('header');
      const rowId = rowsData[idx]?.id || `idx_${idx}`;
      const key = `${docId}::${rowId}`;
      
      if (isHeader) {
        isHidden = collapsedKeys.has(key);
        rowEl.style.display = '';
        rowEl.dataset.collapseKey = key;
        rowEl.classList.toggle('is-collapsed', isHidden);
        rowEl.style.borderBottom = isHidden ? '1px dashed #ece89d' : '';
        bindLongPress(rowEl);
      } else {
        rowEl.style.display = isHidden ? 'none' : '';
      }
    });
  }
  
  function syncAll() {
    document.querySelectorAll('.grid-table').forEach(grid => syncGridEl(grid));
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
    
    const onStart = (x, y, e) => {
      const mode = window.SheetModules.modes?.getMode?.() || 'read';
      if (mode !== 'read' && mode !== 'edit') return;
      
      triggered = false;
      wasMoved = false;
      suppressedEdit = false;
      startX = x;
      startY = y;
      
      const cell = headerEl.querySelector('.col-full');
      if (cell) {
        cell.style.userSelect = 'none';
        if (mode === 'edit' && document.activeElement !== cell && cell.isContentEditable) {
          if (e.cancelable) e.preventDefault();
          cell.contentEditable = 'false';
          suppressedEdit = true;
        }
      }
      
      clear();
      timer = setTimeout(() => {
        triggered = true;
        if (navigator.vibrate) navigator.vibrate(35);
        window.getSelection()?.removeAllRanges();
        if (cell && document.activeElement === cell) cell.blur();
        toggleSection(headerEl.dataset.collapseKey);
      }, HOLD_MS);
    };
    
    const onMove = (x, y) => {
      if (!timer) return;
      if (Math.hypot(x - startX, y - startY) > MOVE_LIMIT) {
        wasMoved = true;
        clear();
      }
    };
    
    const onEnd = isCancel => {
      clear();
      const cell = headerEl.querySelector('.col-full');
      if (!cell) return;
      
      cell.style.userSelect = '';
      
      if (suppressedEdit) {
        cell.contentEditable = 'true';
        if (!triggered && !wasMoved && !isCancel) {
          cell.focus();
        }
        suppressedEdit = false;
      }
    };
    
    headerEl.addEventListener('touchstart', e => {
      if (e.touches.length === 1) {
        onStart(e.touches[0].clientX, e.touches[0].clientY, e);
      }
    }, { passive: false, capture: true });
    
    headerEl.addEventListener('touchmove', e => {
      if (e.touches.length === 1) {
        onMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true, capture: true });
    
    headerEl.addEventListener('touchend', () => onEnd(false), true);
    headerEl.addEventListener('touchcancel', () => onEnd(true), true);
    
    headerEl.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') return;
      onStart(e.clientX, e.clientY, e);
    }, true);
    headerEl.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      onMove(e.clientX, e.clientY);
    }, true);
    headerEl.addEventListener('pointerup', e => {
      if (e.pointerType !== 'touch') onEnd(false);
    }, true);
    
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
  
  function toggleSection(key) {
    if (!key) return;
    if (collapsedKeys.has(key)) {
      collapsedKeys.delete(key);
    } else {
      collapsedKeys.add(key);
    }
    syncAll();
  }
  
  document.addEventListener('DOMContentLoaded', () => {
    const root = document.getElementById('sheets-main') || document.getElementById('grid');
    if (!root) return;
    
    const observer = new MutationObserver(() => syncAll());
    observer.observe(root, { childList: true, subtree: true });
    syncAll();
  });
  
  return { syncAll, syncGrid: syncAll, toggleSection };
})();