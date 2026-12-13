window.SheetModules = window.SheetModules || {};

window.SheetModules.importParsers = (() => {
  const row = (tpl, c0, c1 = '') => tpl === 'header'
    ? { id: SheetStore.uid(), tpl, cols: [c0], locked: false }
    : { id: SheetStore.uid(), tpl, cols: [{ text: c0 }, { text: c1 }], locked: false, lockedCols: {} };

  async function parseJson(file) {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.rows)) throw new Error('Неверный JSON');
    return data;
  }

  async function parseHtml(file) {
    const doc = new DOMParser().parseFromString(await file.text(), 'text/html');
    const title = (doc.getElementById('doc-title')?.textContent || file.name.replace(/\.html?$/i, '')).trim();
    const els = doc.querySelectorAll('#grid .row-group');
    if (!els.length) throw new Error('В HTML нет таблицы');

    const rows = Array.from(els).map(el => {
      if (el.classList.contains('header')) return row('header', el.querySelector('.col-full')?.textContent.trim() || '');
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
