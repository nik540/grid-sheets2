window.SheetModules = window.SheetModules || {};

// Модуль блокировки и разблокировки выбранной строки таблицы
window.SheetModules.rowLock = (() => {
  // Поиск индекса активной (выделенной) строки в DOM
  function getActiveRowIndex() {
    const grid = document.getElementById('grid');
    if (!grid) return -1;
    const rows = Array.from(grid.querySelectorAll('.row-group'));
    return rows.findIndex(r => r.classList.contains('active'));
  }

  // Синхронизация состояния и подписи кнопки «🔒 Блок» / «🔓 Разбл.»
  function syncButtonUI() {
    const btn = document.getElementById('btn-lock');
    if (!btn || typeof SheetStore === 'undefined') return;

    const state = SheetStore.getState();
    const rows = (state && Array.isArray(state.rows)) ? state.rows : [];
    const selectedIdx = getActiveRowIndex();

    if (selectedIdx < 0 || !rows[selectedIdx]) {
      btn.classList.add('disabled');
      btn.classList.remove('is-locked-state');
      btn.textContent = '🔒 Блок';
      return;
    }

    btn.classList.remove('disabled');
    if (rows[selectedIdx].locked) {
      btn.classList.add('is-locked-state');
      btn.textContent = '🔓 Разбл.';
    } else {
      btn.classList.remove('is-locked-state');
      btn.textContent = '🔒 Блок';
    }
  }

  // Переключение флага блокировки для активной строки
  function toggleActiveRowLock() {
    if (typeof SheetStore === 'undefined') return;
    const state = SheetStore.getState();
    const selectedIdx = getActiveRowIndex();
    if (selectedIdx < 0 || !state || !state.rows || !state.rows[selectedIdx]) return;

    const statusEl = document.getElementById('save-status');
    const title = state.title || 'Новая таблица';

    SheetStore.pushHistory(title, selectedIdx, null);
    state.rows[selectedIdx].locked = !state.rows[selectedIdx].locked;

    const grid = document.getElementById('grid');
    if (window.SheetModules.renderer && grid) {
      window.SheetModules.renderer.renderGrid(grid, state.rows, selectedIdx, {
        onSelect: idx => {
          grid.querySelectorAll('.row-group').forEach((g, i) => g.classList.toggle('active', i === idx));
          syncButtonUI();
        },
        onBeforeChange: () => SheetStore.pushHistory(title, selectedIdx, null),
        onChange: () => SheetStore.save(title, msg => { if (statusEl) statusEl.textContent = msg; }),
        onNotify: msg => { if (statusEl) statusEl.textContent = msg; }
      });
    }

    if (window.SheetModules.collapse && window.SheetModules.collapse.syncGrid) {
      window.SheetModules.collapse.syncGrid();
    }
    SheetStore.save(title, msg => { if (statusEl) statusEl.textContent = msg; });
    syncButtonUI();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-lock');
    if (!btn) return;

    btn.classList.add('is-ready');

    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      toggleActiveRowLock();
    });

    // Обновляем состояние кнопки при любом клике/тапе по странице
    document.addEventListener('pointerup', () => setTimeout(syncButtonUI, 0), true);
    syncButtonUI();
  });

  return { toggleActiveRowLock, syncButtonUI };
})();
