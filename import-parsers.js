window.SheetModules = window.SheetModules || {};

window.SheetModules.importParsers = (() => {
  // Вспомогательная сборка объекта строки с поддержкой одноколоночных и двухколоночных шаблонов
  const row = (tpl, c0, c1 = '', targetCol = undefined) => {
    const isSingleCol = tpl === 'header' || tpl === 'field' || tpl === 'field-0' || tpl === 'field-00' || tpl === 'code';
    if (isSingleCol) {
      return { id: SheetStore.uid(), tpl, cols: [c0], locked: false, lockedCols: {} };
    }

    const item = {
      id: SheetStore.uid(),
      tpl,
      cols: [{ text: c0 }, { text: c1 }],
      locked: false,
      lockedCols: {}
    };

    if (targetCol !== undefined) {
      item.targetCol = targetCol;
    }

    return item;
  };

  async function parseJson(file) {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.rows)) throw new Error('Неверный JSON');
    return data;
  }

  async function parseHtml(file) {
    const doc = new DOMParser().parseFromString(await file.text(), 'text/html');
    const title = (doc.getElementById('doc-title')?.textContent || file.name.replace(/\.html?$/i, '')).trim();
    const els = doc.querySelectorAll('#grid .row-group, .grid-table .row-group');
    if (!els.length) throw new Error('В HTML нет таблицы');

    const rows = Array.from(els).map(el => {
      // 1. Одноколоночные шаблоны (TITLE, FIELD, FIELD__0, FIELD__00, CODE)
      if (el.classList.contains('header')) {
        return row('header', el.querySelector('.col-full')?.textContent.trim() || '');
      }
      if (el.classList.contains('field-row')) {
        return row('field', el.querySelector('.col-full')?.textContent.trim() || '');
      }
      if (el.classList.contains('field-0-row')) {
        return row('field-0', el.querySelector('.col-full')?.textContent.trim() || '');
      }
      if (el.classList.contains('field-00-row')) {
        return row('field-00', el.querySelector('.col-full')?.textContent.trim() || '');
      }
      if (el.classList.contains('code-row')) {
        return row('code', el.querySelector('.col-full')?.textContent.trim() || '');
      }

      // 2. Подстрочные ячейки cell__0 и cell__00 с определением активной колонки по .cell-placeholder
      if (el.classList.contains('cell-0-row') || el.classList.contains('cell-00-row')) {
        const tpl = el.classList.contains('cell-00-row') ? 'cell-00' : 'cell-0';
        const col0El = el.querySelector('[data-col="0"]');
        const col1El = el.querySelector('[data-col="1"]');

        const isCol0Placeholder = !col0El || col0El.classList.contains('cell-placeholder');
        const isCol1Placeholder = !col1El || col1El.classList.contains('cell-placeholder');

        const c0 = isCol0Placeholder ? '' : (col0El.textContent.trim() || '');
        const c1 = isCol1Placeholder ? '' : (col1El.textContent.trim() || '');

        // Если левая колонка помечена как заглушка, активной была правая колонка (1), иначе левая (0)
        const targetCol = (isCol0Placeholder && !isCol1Placeholder) ? 1 : 0;

        return row(tpl, c0, c1, targetCol);
      }

      // 3. Стандартные двухколоночные блоки (BLOCK, block)
      const tpl = el.classList.contains('darkblock-flat') ? 'darkblock-flat' : 'darkblock';
      const c0 = el.querySelector('[data-col="0"]')?.textContent.trim() || '';
      const c1 = el.querySelector('[data-col="1"]')?.textContent.trim() || '';
      return row(tpl, c0, c1);
    });

    return { title, rows };
  }

  async function parseCsv(file) {
    const lines = (await file.text()).split(/\r?\n/).filter(l => l.trim());
    const rows = lines.map(line => {
      const p = line.split(line.includes(';') ? ';' : ',').map(s => s.replace(/^"|"$/g, '').trim());
      return (!p[1]) ? row('header', p[0]) : row('darkblock', p[0], p[1]);
    });
    return { title: file.name.replace(/\.csv$/i, ''), rows };
  }

  async function parseTxt(file) {
    const lines = (await file.text()).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) throw new Error('Файл пуст');
    const rows = lines.map(line => {
      if (line.startsWith('#')) return row('header', line.replace(/^#+\s*/, ''));
      const m = line.match(/^(.+?)(?:\t|\s*\|\s*|\s+[—–-]\s+)(.+)$/);
      return m ? row('darkblock', m[1].trim(), m[2].trim()) : row('darkblock', line, '');
    });
    return { title: file.name.replace(/\.txt$/i, ''), rows };
  }

  async function parseXlsx(file) {
    const res = await fetch('/api/import-xlsx', { method: 'POST', body: file });
    if (!res.ok) throw new Error('Ошибка сервера XLSX');
    return await res.json();
  }

  return { parseJson, parseHtml, parseCsv, parseTxt, parseXlsx };
})();
