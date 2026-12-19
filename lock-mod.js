window.SheetModules = window.SheetModules || {};

window.SheetModules.rowLock = (() => {
  let selectedIdx = -1;

  function trackRowSelection(e) {
    if (e.target.closest('.bottom-bar') || e.target.closest('.menu')) return;

    const rowEl = e.target.closest('.row-group');
    const grid = document.getElementById('grid');

    if (rowEl && grid && grid.contains(rowEl)) {
      const allRows = Array.from(grid.querySelectorAll('.row-group'));
      selectedIdx = allRows.indexOf(rowEl);
    } else {
      selectedIdx = -1;
    }

    syncButtonUI();
  }

  function syncButtonUI() {
    const btn = document.getElementById('btn-lock');
    if (!btn || typeof SheetStore === 'undefined') return;

    const state = SheetStore.getState();
    const rows = state?.rows || [];

    if (selectedIdx < 0 || !rows[selectedIdx]) {
      selectedIdx = -1;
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

  function toggleActiveRowLock() {
    if (typeof SheetStore === 'undefined') return;
    const state = SheetStore.getState();
    if (selectedIdx < 0 || !state?.rows?.[selectedIdx]) return;

    const titleEl = document.getElementById('doc-title');
    const statusEl = document.getElementById('save-status');
    const title = titleEl?.textContent || state.title;

    SheetStore.pushHistory(title, selectedIdx, null);
    state.rows[selectedIdx].locked = !state.rows[selectedIdx].locked;

    const grid = document.getElementById('grid');
    if (window.SheetModules.renderer && grid) {
      const keepIdx = selectedIdx;
      window.SheetModules.renderer.renderGrid(grid, state.rows, keepIdx, {
        onSelect: idx => {
          selectedIdx = idx;
          grid.querySelectorAll('.row-group').forEach((g, i) => g.classList.toggle('active', i === idx));
          syncButtonUI();
        },
        onBeforeChange: () => SheetStore.pushHistory(title, keepIdx, null),
        onChange: () => SheetStore.save(title, msg => { if (statusEl) statusEl.textContent = msg; }),
        onNotify: msg => { if (statusEl) statusEl.textContent = msg; }
      });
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

    document.addEventListener('pointerdown', trackRowSelection, true);
    syncButtonUI();
  });

  return { toggleActiveRowLock, syncButtonUI };
})();
