    if (!btn || typeof SheetStore === 'undefined') return;
    
    const state = SheetStore.getState();
    const rows = state?.rows || [];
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
    
    function toggleActiveRowLock() {
      if (typeof SheetStore === 'undefined') return;
      const state = SheetStore.getState();
      const selectedIdx = getActiveRowIndex();
      if (selectedIdx < 0 || !state?.rows?.[selectedIdx]) return;
      
      const titleEl = document.getElementById('doc-title');
      const statusEl = document.getElementById('save-status');
      const title = titleEl?.textContent || state.title;
      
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
      
      window.SheetModules.collapse?.syncGrid?.();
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
      
      // Обновляем состояние кнопки при любом клике по странице
      document.addEventListener('pointerup', () => setTimeout(syncButtonUI, 0), true);
      syncButtonUI();
    });
    
    return { toggleActiveRowLock, syncButtonUI }();
    