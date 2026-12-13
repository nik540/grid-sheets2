window.SheetModules = window.SheetModules || {};

window.SheetModules.universalImport = (() => {
  // 1. Разбор JSON
  async function parseJson(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.rows)) {
      throw new Error('Неверная структура JSON');
    }
    return parsed;
  }

  // 2. Разбор экспортированного HTML (работает полностью в браузере)
  async function parseHtml(file) {
    const htmlText = await file.text();
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');
    const title = (doc.getElementById('doc-title')?.textContent || file.name.replace(/\.html?$/i, '')).trim();
    const rowEls = doc.querySelectorAll('#grid .row-group');

    if (!rowEls.length) {
      throw new Error('В HTML не найдена таблица #grid');
    }

    const rows = Array.from(rowEls).map(rowEl => {
      let tpl = 'darkblock';
      if (rowEl.classList.contains('header')) tpl = 'header';
      else if (rowEl.classList.contains('darkblock-flat')) tpl = 'darkblock-flat';

      if (tpl === 'header') {
        const text = (rowEl.querySelector('.col-full')?.textContent || '').trim();
        return { id: SheetStore.uid(), tpl: 'header', cols: [text], locked: false };
      }

      const c0 = (rowEl.querySelector('[data-col="0"] .sub-el, [data-col="0"]')?.textContent || '').trim();
      const c1 = (rowEl.querySelector('[data-col="1"] .sub-el, [data-col="1"]')?.textContent || '').trim();
      return {
        id: SheetStore.uid(),
        tpl,
        cols: [{ text: c0 }, { text: c1 }],
        locked: false,
        lockedCols: {}
      };
    });

    return { title, rows };
  }

  // 3. Разбор CSV (разделитель ; или ,)
  async function parseCsv(file) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
    const title = file.name.replace(/\.csv$/i, '').trim() || 'Импорт CSV';

    const rows = lines.map(line => {
      const sep = line.includes(';') ? ';' : ',';
      const parts = line.split(sep).map(s => s.replace(/^"|"$/g, '').trim());
      if (parts.length === 1 || !parts[1]) {
        return { id: SheetStore.uid(), tpl: 'header', cols: [parts[0]], locked: false };
      }
      return {
        id: SheetStore.uid(),
        tpl: 'darkblock',
        cols: [{ text: parts[0] }, { text: parts[1] }],
        locked: false,
        lockedCols: {}
      };
    });

    return { title, rows };
  }

  // 4. Разбор Excel (.xlsx) через локальный сервер
  async function parseXlsx(file) {
    const res = await fetch('/api/import-xlsx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file
    });
    if (!res.ok) throw new Error('Сервер недоступен или ошибка XLSX');
    return await res.json();
  }

  // Нормализация строк перед вставкой
  function prepareRows(data) {
    data.rows.forEach(r => {
      if (!r.id) r.id = SheetStore.uid();
      if (!r.lockedCols) r.lockedCols = {};
    });
    return data;
  }

  // Перерисовка сетки после применения данных
  function renderCurrentState() {
    const titleEl = document.getElementById('doc-title');
    const statusEl = document.getElementById('save-status');
    const state = SheetStore.getState();

    if (titleEl) titleEl.textContent = state.title;

    const ModRenderer = window.SheetModules.renderer;
    const gridEl = document.getElementById('grid');
    if (ModRenderer && gridEl) {
      ModRenderer.renderGrid(gridEl, state.rows, null, {
        onSelect: () => {},
        onBeforeChange: () => SheetStore.pushHistory(state.title, null, null),
        onChange: () => SheetStore.save(state.title, msg => { if (statusEl) statusEl.textContent = msg; }),
        onNotify: msg => { if (statusEl) statusEl.textContent = msg; }
      });
    }
  }

  // Вариант 1: Перезаписать текущую таблицу
  function overwriteCurrent(data) {
    const titleEl = document.getElementById('doc-title');
    const statusEl = document.getElementById('save-status');
    const state = SheetStore.getState();

    SheetStore.pushHistory(titleEl?.textContent || state.title, null, null);
    prepareRows(data);

    state.title = data.title || state.title;
    state.rows = data.rows;

    renderCurrentState();
    SheetStore.save(state.title, msg => { if (statusEl) statusEl.textContent = msg; });
  }

  // Вариант 2: Создать новую отдельную таблицу из файла
  async function createNewFromImport(data) {
    const statusEl = document.getElementById('save-status');
    prepareRows(data);
    const title = (data.title || 'Импортированная таблица').trim();

    try {
      const res = await fetch('/api/docs/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          initialData: { title, rows: data.rows }
        })
      });

      if (res.ok) {
        const created = await res.json();
        SheetStore.setCurrentDocId(created.id);
        const state = SheetStore.getState();
        state.title = title;
        state.rows = data.rows;
        renderCurrentState();
        if (statusEl) statusEl.textContent = 'Создана новая ✓';
        return;
      }
    } catch (e) {}

    // Офлайн-резерв (если сервер выключен): создаём локальный ID в localStorage
    const offlineId = 'import_' + Date.now().toString(36);
    SheetStore.setCurrentDocId(offlineId);
    const state = SheetStore.getState();
    state.title = title;
    state.rows = data.rows;
    renderCurrentState();
    SheetStore.save(title, msg => { if (statusEl) statusEl.textContent = msg; });
  }

  // Всплывающий диалог выбора действия
  function askImportMode(fileName, docTitle) {
    return new Promise(resolve => {
      const backdrop = document.createElement('div');
      backdrop.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';

      const box = document.createElement('div');
      box.style.cssText = 'background:#222226;color:#fff;border:1px solid #444;border-radius:12px;padding:18px;width:100%;max-width:340px;font-family:sans-serif;box-shadow:0 10px 30px rgba(0,0,0,0.5);';
      box.innerHTML = `
        <div style="font-size:16px;font-weight:600;margin-bottom:6px;">Импорт файла</div>
        <div style="font-size:13px;color:#aaa;margin-bottom:16px;word-break:break-word;">
          Файл: <b>${fileName.replace(/</g, '&lt;')}</b><br>
          Таблица: «${(docTitle || 'Без названия').replace(/</g, '&lt;')}»
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button type="button" data-act="new" style="padding:12px;border:none;border-radius:8px;background:#3a7bd5;color:#fff;font-size:14px;font-weight:600;cursor:pointer;">➕ Создать новую таблицу</button>
          <button type="button" data-act="overwrite" style="padding:12px;border:1px solid #555;border-radius:8px;background:#2e2e34;color:#eee;font-size:14px;cursor:pointer;">🔄 Перезаписать текущую</button>
          <button type="button" data-act="cancel" style="padding:10px;border:none;border-radius:8px;background:transparent;color:#999;font-size:13px;cursor:pointer;">Отмена</button>
        </div>
      `;

      const close = choice => {
        backdrop.remove();
        resolve(choice);
      };

      box.querySelector('[data-act="new"]').onclick = () => close('new');
      box.querySelector('[data-act="overwrite"]').onclick = () => close('overwrite');
      box.querySelector('[data-act="cancel"]').onclick = () => close(null);
      backdrop.onclick = e => { if (e.target === backdrop) close(null); };

      backdrop.appendChild(box);
      document.body.appendChild(backdrop);
    });
  }

  async function handleFile(file) {
    if (!file) return;
    const statusEl = document.getElementById('save-status');
    const ext = file.name.split('.').pop().toLowerCase();
    if (statusEl) statusEl.textContent = 'Чтение файла...';

    try {
      let imported;
      if (ext === 'json') imported = await parseJson(file);
      else if (ext === 'html' || ext === 'htm') imported = await parseHtml(file);
      else if (ext === 'csv') imported = await parseCsv(file);
      else if (ext === 'xlsx') imported = await parseXlsx(file);
      else throw new Error('Формат не поддерживается');

      const choice = await askImportMode(file.name, imported.title);
      if (!choice) {
        if (statusEl) statusEl.textContent = 'Отменено';
        return;
      }

      if (choice === 'new') {
        await createNewFromImport(imported);
      } else {
        overwriteCurrent(imported);
        if (statusEl) statusEl.textContent = `Импорт ${ext.toUpperCase()} ✓`;
      }
    } catch (err) {
      alert('Ошибка импорта: ' + err.message);
      if (statusEl) statusEl.textContent = 'Ошибка импорта';
    }
  }

  // Автоматическое добавление кнопки в меню при загрузке
  document.addEventListener('DOMContentLoaded', () => {
    const fileGrid = document.querySelector('#file-section .option-grid');
    if (!fileGrid) return;

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.html,.htm,.csv,.xlsx';
    input.style.display = 'none';
    input.addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
      input.value = '';
    });
    document.body.appendChild(input);

    const btn = document.createElement('div');
    btn.className = 'option';
    btn.textContent = '📥 Импорт (все)';
    btn.addEventListener('click', () => {
      const overlay = document.getElementById('overlay');
      const menu = document.getElementById('tpl-menu');
      if (overlay) overlay.style.display = 'none';
      if (menu) menu.style.display = 'none';
      input.click();
    });

    fileGrid.appendChild(btn);
  });

  return { handleFile };
})();
