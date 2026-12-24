window.SheetModules = window.SheetModules || {};

// Модуль переключения режимов доступа:
// — короткое нажатие переключает между «✏ Редакт.» и «📋 Вставка»
// — длительное нажатие (450 мс) включает/выключает режим «👁 Чтение»
window.SheetModules.modes = (() => {
  const MODE_LABELS = {
    read: '👁 Чтение',
    edit: '✏ Редакт.',
    paste: '📋 Вставка'
  };

  let cur = localStorage.getItem('app_view_mode') || 'read';
  if (!MODE_LABELS[cur]) cur = 'read';

  let api = null;
  let boundBtn = null;

  function setMode(nextMode) {
    if (!MODE_LABELS[nextMode] || cur === nextMode) return;
    cur = nextMode;
    try {
      localStorage.setItem('app_view_mode', cur);
    } catch (e) {}
    sync();
    if (api && api.refresh) api.refresh();
  }

  function bindModeButton(btn) {
    if (!btn || boundBtn === btn) return;
    boundBtn = btn;

    let holdTimer = null;
    let longPressed = false;
    let pointerActive = false;

    const clearTimer = () => {
      clearTimeout(holdTimer);
      holdTimer = null;
    };

    btn.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      pointerActive = true;
      longPressed = false;
      clearTimer();

      holdTimer = setTimeout(() => {
        longPressed = true;
        pointerActive = false;
        if (navigator.vibrate) navigator.vibrate(35);
        // Длительное нажатие: вход в «Чтение» или выход из него в «Редакт.»
        setMode(cur === 'read' ? 'edit' : 'read');
      }, 450);
    });

    btn.addEventListener('pointerup', () => {
      clearTimer();
      if (!pointerActive) return;
      pointerActive = false;

      if (!longPressed) {
        // Короткое нажатие: переключение между «Редакт.» и «Вставка»
        if (cur === 'edit') {
          setMode('paste');
        } else {
          setMode('edit');
        }
      }
    });

    btn.addEventListener('pointercancel', () => {
      pointerActive = false;
      clearTimer();
    });

    btn.addEventListener('pointerleave', () => {
      pointerActive = false;
      clearTimer();
    });

    btn.addEventListener('contextmenu', e => e.preventDefault());
  }

  function sync() {
    if (document.body) {
      document.body.dataset.viewMode = cur;
    }
    const btn = document.getElementById('btn-top-mode');
    if (btn) {
      btn.textContent = MODE_LABELS[cur] || MODE_LABELS.read;
      bindModeButton(btn);
    }
  }

  document.addEventListener('DOMContentLoaded', sync);

  return {
    bindApp(c) {
      api = c;
      sync();
    },
    getMode: () => cur,
    getBadge: () => '',
    isCellLocked: (rows, r, c) => Boolean(rows[r]?.locked || rows[r]?.lockedCols?.[c]),
    canEditCell: (rows, r, c) => cur === 'edit' && !(rows[r]?.locked || rows[r]?.lockedCols?.[c]),
    canPasteCell: (rows, r, c) => cur === 'paste' && !(rows[r]?.locked || rows[r]?.lockedCols?.[c]),
    canEditTitle: () => cur === 'edit',
    canModifyStructure: () => cur !== 'read',
    renderMenu: () => {}
  };
})();
