window.SheetModules = window.SheetModules || {};

// Модуль управления несколькими таблицами и историей резервных копий
window.SheetModules.docs = (() => {
  let modalEl = null;
  let overlayEl = null;
  let appRef = null;
  let titleChangedSinceFocus = false;

  function formatDate(ms) {
    const d = new Date(ms);
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' +
           d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  function closeModal() {
    const titleInput = document.getElementById('modal-doc-title');
    if (titleInput && document.activeElement === titleInput) {
      titleInput.blur();
    }
    if (overlayEl) overlayEl.style.display = 'none';
    if (modalEl) modalEl.style.display = 'none';
  }

  function bindTitleEditor() {
    const titleInput = document.getElementById('modal-doc-title');
    if (!titleInput) return;

    const state = SheetStore.getState();
    titleInput.value = state.title || 'Новая таблица';

    if (titleInput.dataset.bound) return;
    titleInput.dataset.bound = '1';

    titleInput.addEventListener('focus', () => {
      titleChangedSinceFocus = false;
    });

    titleInput.addEventListener('input', () => {
      if (!titleChangedSinceFocus && appRef && appRef.recordHistory) {
        appRef.recordHistory();
        titleChangedSinceFocus = true;
      }
      const newTitle = titleInput.value;
      if (appRef && appRef.setTitle) {
        appRef.setTitle(newTitle, false);
      } else {
        const clean = newTitle.trim() || 'Новая таблица';
        SheetStore.getState().title = clean;
        const topBtn = document.getElementById('btn-top-docs');
        if (topBtn) topBtn.textContent = clean;
        SheetStore.save(clean);
      }

      // Живое обновление названия активной таблицы в списке
      const activeNameEl = document.querySelector('#docs-list .doc-item.active-doc .doc-name');
      if (activeNameEl) {
        activeNameEl.textContent = '● ' + (newTitle.trim() || 'Новая таблица');
      }
    });

    titleInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        titleInput.blur();
      }
    });

    titleInput.addEventListener('blur', () => {
      const clean = titleInput.value.trim() || 'Новая таблица';
      titleInput.value = clean;
      if (appRef && appRef.setTitle) {
        appRef.setTitle(clean, true);
      }
    });
  }

  async function openModal(appApi) {
    appRef = appApi;
    overlayEl = document.getElementById('docs-overlay');
    modalEl = document.getElementById('docs-modal');
    if (!modalEl || !overlayEl) return;

    overlayEl.onclick = closeModal;
    document.getElementById('btn-docs-close').onclick = closeModal;

    bindTitleEditor();

    // Кнопка создания новой таблицы
    document.getElementById('btn-doc-create').onclick = async () => {
      const name = prompt('Название новой таблицы:', 'Новая таблица');
      if (name === null) return;
      const res = await fetch('/api/docs/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: name.trim() || 'Новая таблица' })
      });
      if (res.ok) {
        const data = await res.json();
        SheetStore.setCurrentDocId(data.id);
        appRef.syncFromServer();
        closeModal();
      }
    };

    overlayEl.style.display = 'block';
    modalEl.style.display = 'flex';

    await renderLists();
  }

  async function renderLists() {
    const docsListEl = document.getElementById('docs-list');
    const backupsListEl = document.getElementById('backups-list');
    const currentId = SheetStore.getCurrentDocId();

    docsListEl.innerHTML = '<div class="doc-empty">Загрузка списка...</div>';
    backupsListEl.innerHTML = '<div class="doc-empty">Загрузка копий...</div>';

    // 1. Загрузка списка всех таблиц
    try {
      const res = await fetch('/api/docs', { cache: 'no-store' });
      const data = await res.json();
      const docs = (data && Array.isArray(data.docs)) ? data.docs : new Array();

      docsListEl.innerHTML = '';
      if (!docs.length) {
        docsListEl.innerHTML = '<div class="doc-empty">Нет сохранённых таблиц</div>';
      } else {
        docs.forEach(doc => {
          const isCurrent = doc.id === currentId;
          const row = document.createElement('div');
          row.className = 'doc-item' + (isCurrent ? ' active-doc' : '');
          row.dataset.docId = doc.id;
          row.dataset.docTitle = doc.title;

          const info = document.createElement('div');
          info.className = 'doc-info';
          info.innerHTML = `
            <div class="doc-name">${isCurrent ? '● ' : ''}${doc.title}</div>
            <div class="doc-meta">${doc.id}.json • ${formatDate(doc.updatedAt)}</div>
          `;
          info.onclick = () => {
            if (!isCurrent) {
              SheetStore.setCurrentDocId(doc.id);
              appRef.syncFromServer();
            }
            closeModal();
          };
          row.appendChild(info);

          // Кнопка удаления доступна, если таблиц больше одной
          if (docs.length > 1) {
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'doc-del-btn';
            delBtn.textContent = '🗑';
            delBtn.onclick = async e => {
              e.stopPropagation();
              if (!confirm(`Удалить таблицу «${doc.title}»? (Резервная копия сохранится в backups)`)) return;
              const delRes = await fetch('/api/docs/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: doc.id })
              });
              if (delRes.ok) {
                if (isCurrent) {
                  const nextDoc = docs.find(d => d.id !== doc.id);
                  if (nextDoc) {
                    SheetStore.setCurrentDocId(nextDoc.id);
                    appRef.syncFromServer();
                  }
                }
                await renderLists();
              }
            };
            row.appendChild(delBtn);
          }

          docsListEl.appendChild(row);
        });

        // Синхронизируем кнопки «◫ Рядом» из модуля multiView
        if (window.SheetModules.multiView && window.SheetModules.multiView.renderDocsButtons) {
          window.SheetModules.multiView.renderDocsButtons();
        }
      }
    } catch (e) {
      docsListEl.innerHTML = '<div class="doc-empty">Ошибка загрузки списка</div>';
    }

    // 2. Загрузка сохраненных копий (бэкапов) для текущей таблицы
    try {
      const bRes = await fetch(`/api/backups?doc=${encodeURIComponent(currentId)}`, { cache: 'no-store' });
      const bData = await bRes.json();
      const backups = (bData && Array.isArray(bData.backups)) ? bData.backups : new Array();

      backupsListEl.innerHTML = '';
      if (!backups.length) {
        backupsListEl.innerHTML = '<div class="doc-empty">Для этой таблицы пока нет копий</div>';
      } else {
        backups.forEach(bkp => {
          const item = document.createElement('div');
          item.className = 'doc-item';
          item.innerHTML = `
            <div class="doc-info">
              <div class="doc-name">🕒 Копия от ${formatDate(bkp.time)}</div>
              <div class="doc-meta">${bkp.name} (${Math.max(1, Math.round(bkp.size / 1024))} КБ)</div>
            </div>
            <button type="button" class="doc-restore-btn">Восстановить</button>
          `;

          item.querySelector('.doc-restore-btn').onclick = async () => {
            if (!confirm(`Восстановить таблицу из копии от ${formatDate(bkp.time)}?`)) return;
            const rRes = await fetch('/api/backups/restore', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ docId: currentId, backupName: bkp.name })
            });
            if (rRes.ok) {
              appRef.syncFromServer();
              closeModal();
            }
          };

          backupsListEl.appendChild(item);
        });
      }
    } catch (e) {
      backupsListEl.innerHTML = '<div class="doc-empty">Ошибка загрузки копий</div>';
    }
  }

  return { openModal, closeModal };
})();
