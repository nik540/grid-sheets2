window.SheetModules = window.SheetModules || {};

window.SheetModules.actions = (() => {
  function createController(dom) {
    const ModModes = window.SheetModules.modes || null;
    const ModTemplates = window.SheetModules.templates;
    const ModRenderer = window.SheetModules.renderer;
    const ModExporter = window.SheetModules.exporter;

    // Инициализируем начальные данные из хранилища
    SheetStore.load();
    let activeIndex = null;
    let activeCol = null;

    // Всегда обращаемся к актуальному состоянию в SheetStore (единый источник правды)
    const getState = () => SheetStore.getState();

    // Единая синхронизация отображаемого имени таблицы (кнопка в top-bar, вкладка браузера, поле в модальном окне)
    function syncTitleUI(titleText) {
      const cleanTitle = (titleText || getState().title || 'Новая таблица').trim() || 'Новая таблица';
      if (dom.btnTopDocs) {
        dom.btnTopDocs.textContent = cleanTitle;
        dom.btnTopDocs.title = cleanTitle;
      }
      if (dom.modalTitleInput && document.activeElement !== dom.modalTitleInput) {
        dom.modalTitleInput.value = cleanTitle;
      }
      document.title = cleanTitle;
    }

    // Обновление доступности кнопок Undo / Redo в верхней панели
    function syncHistoryUI() {
      if (dom.btnUndo) {
        const canUndo = SheetStore.canUndo();
        dom.btnUndo.disabled = !canUndo;
        dom.btnUndo.classList.toggle('disabled', !canUndo);
      }
      if (dom.btnRedo) {
        const canRedo = SheetStore.canRedo();
        dom.btnRedo.disabled = !canRedo;
        dom.btnRedo.classList.toggle('disabled', !canRedo);
      }
    }

    syncTitleUI(getState().title);

    const setStatus = msg => { dom.statusEl.textContent = msg; };
    const triggerSave = () => {
      syncHistoryUI();
      SheetStore.save(getState().title, setStatus);
    };
    const triggerSaveNow = () => {
      syncHistoryUI();
      SheetStore.saveNow(getState().title, setStatus);
    };
    const recordHistory = () => {
      SheetStore.pushHistory(getState().title, activeIndex, activeCol);
      syncHistoryUI();
    };

    function setActive(index, col = null) {
      activeIndex = index;
      activeCol = col;
      dom.grid.querySelectorAll('.row-group').forEach((g, i) => {
        g.classList.toggle('active', i === index);
      });
      window.SheetModules.rowLock?.syncButtonUI?.();
    }

    function syncPermissionsUI() {
      const canStruct = ModModes ? ModModes.canModifyStructure() : true;
      dom.btnDel.classList.toggle('disabled', !canStruct);
      if (dom.modeBadge && ModModes) dom.modeBadge.textContent = ModModes.getBadge();
      syncHistoryUI();
    }

    function refresh() {
      if (document.activeElement && document.activeElement !== dom.modalTitleInput) {
        document.activeElement.blur();
      }
      const state = getState();
      if (activeIndex !== null && !state.rows[activeIndex]) {
        activeIndex = null;
        activeCol = null;
      }
      syncTitleUI(state.title);
      syncPermissionsUI();
      ModRenderer.renderGrid(dom.grid, state.rows, activeIndex, {
        onSelect: setActive,
        onBeforeChange: recordHistory,
        onChange: triggerSave,
        onNotify: setStatus
      });
      window.SheetModules.collapse?.syncGrid?.();
      window.SheetModules.rowLock?.syncButtonUI?.();
    }

    // Синхронизация при переключении вкладки свайпом в multi-view-mod.js или Undo/Redo
    SheetStore.subscribe((newState, reason) => {
      if (reason === 'switch') {
        activeIndex = null;
        activeCol = null;
        syncTitleUI(newState.title);
        syncPermissionsUI();
        window.SheetModules.rowLock?.syncButtonUI?.();
      } else if (reason === 'load' || reason === 'undo' || reason === 'redo') {
        syncTitleUI(newState.title);
        syncHistoryUI();
      }
    });

    function applyImportedData(newData) {
      const state = getState();
      recordHistory();
      newData.rows.forEach(r => {
        if (!r.id) r.id = SheetStore.uid();
        if (!r.lockedCols) r.lockedCols = {};
      });
      state.title = newData.title || state.title;
      state.rows = newData.rows;
      activeIndex = null;
      activeCol = null;
      syncTitleUI(state.title);
      refresh();
      triggerSave();
    }

    return {
      getContext: () => ({ rows: getState().rows, activeIndex, activeCol }),
      setActive,
      setTitle(newTitle, saveImmediately = false) {
        const state = getState();
        const clean = (newTitle || '').trim() || 'Новая таблица';
        state.title = clean;
        syncTitleUI(clean);
        if (saveImmediately) triggerSaveNow();
        else triggerSave();
      },
      refresh,
      save: triggerSave,
      saveNow: triggerSaveNow,
      recordHistory,

      addRow(position = 'below') {
        if (ModModes && !ModModes.canModifyStructure()) return;
        if (document.activeElement) document.activeElement.blur();
        const state = getState();
        recordHistory();
        const res = ModTemplates.addRow(state.rows, activeIndex, position, activeCol);
        activeIndex = res.activeIndex;
        if (res.activeCol !== undefined) activeCol = res.activeCol;
        if (res.scrolled) {
          const scroller = dom.grid.closest('.container');
          if (scroller) scroller.scrollTop = scroller.scrollHeight;
          else window.scrollTo(0, document.body.scrollHeight);
        }
        refresh();
        triggerSave();
      },

      deleteRow() {
        if (ModModes && !ModModes.canModifyStructure()) return;
        const state = getState();
        if (!state.rows.length) return;
        if (document.activeElement) document.activeElement.blur();
        recordHistory();
        activeIndex = ModTemplates.deleteRow(state.rows, activeIndex);
        refresh();
        triggerSave();
      },

      convertActiveRow(newTplId) {
        const state = getState();
        if (activeIndex === null || !state.rows[activeIndex]) return;
        if (state.rows[activeIndex].tpl === newTplId) return;
        recordHistory();
        if (ModTemplates.convertRow(state.rows, activeIndex, newTplId, activeCol)) {
          refresh();
          triggerSave();
        }
      },

      undo() {
        const res = SheetStore.undo(getState().title, activeIndex, activeCol);
        if (!res) return;
        activeIndex = res.activeIndex;
        activeCol = res.activeCol;
        syncTitleUI(getState().title);
        refresh();
        triggerSave();
      },

      redo() {
        const res = SheetStore.redo(getState().title, activeIndex, activeCol);
        if (!res) return;
        activeIndex = res.activeIndex;
        activeCol = res.activeCol;
        syncTitleUI(getState
().title);
refresh();
triggerSave();
},
syncFromServer() {
ModExporter.syncFromServer(serverState => {
syncTitleUI(serverState.title);
refresh();
}, setStatus);
},
importFile(file) {
ModExporter.importFile(file, applyImportedData, setStatus);
},
exportJson() {
ModExporter.exportJson(getState(), getState().title);
},
exportStaticHtml() {
ModExporter.exportStaticHtml();
},
exportXlsx() {
ModExporter.exportXlsx();
}
};
}
return { createController };
})();