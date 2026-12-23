window.SheetModules = window.SheetModules || {};

window.SheetModules.htmlExport = (() => {
  // Список селекторов интерфейса, которые НЕ нужны в экспортируемом файле
  const UNUSED_SELECTORS = [
    '.bottom-bar', '.btn', '.del-btn', '.add-btn',
    '.overlay', '.menu', '.menu-section', '.menu-title',
    '.option', '.option-grid', '.history-row', '.undo-option',
    '.docs-modal', '.docs-header', '.docs-rename-bar', '.docs-actions-bar', '.docs-scroll-box',
    '.doc-item', '.doc-info', '.doc-name', '.doc-meta', '.doc-empty',
    '.doc-del-btn', '.doc-restore-btn', '.docs-close-btn',
    '.mode-badge', '.status-group', '#save-status',
    '.row-group.active', '.cell.locked', '.cell.is-locked', '.locked'
  ];

  function isRuleNeeded(rule) {
    // Оставляем @media и @keyframes
    if (!rule.selectorText) return true;

    const sel = rule.selectorText;
    // Если селектор содержит любой из классов интерфейса — отбрасываем правило
    return !UNUSED_SELECTORS.some(unused => sel.includes(unused));
  }

  function collectCleanCss() {
    let cssText = '';
    for (const sheet of document.styleSheets) {
      try {
        for (const rule of sheet.cssRules) {
          if (isRuleNeeded(rule)) {
            cssText += rule.cssText + '\n';
          }
        }
      } catch (e) {}
    }
    return cssText;
  }

  function runExport() {
    const gridEl = document.getElementById('grid');
    if (!gridEl) return;

    // 1. Собираем только нужные стили
    const cleanCss = collectCleanCss();

    // 2. Клонируем таблицу и очищаем атрибуты редактора
    const gridClone = gridEl.cloneNode(true);
    gridClone.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
    gridClone.querySelectorAll('[spellcheck]').forEach(el => el.removeAttribute('spellcheck'));
    gridClone.querySelectorAll('.active').forEach(el => el.classList.remove('active'));
    gridClone.querySelectorAll('.is-locked').forEach(el => el.classList.remove('is-locked'));

    // Гарантируем, что пустые половины ячеек cell__0 / cell__00 остаются пустыми
    gridClone.querySelectorAll('.cell-placeholder').forEach(el => {
      el.innerHTML = '';
    });

    // 3. Собираем чистый HTML (берём актуальное название таблицы из SheetStore)
    const rawTitle = (SheetStore.getState()?.title || document.getElementById('btn-top-docs')?.textContent || 'Таблица').trim();
    const safeTitle = rawTitle.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const theme = document.documentElement.getAttribute('data-theme');
    const themeAttr = theme ? ` data-theme="${theme}"` : '';

    const html = `<!DOCTYPE html>
<html lang="ru"${themeAttr}>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
${cleanCss}
body { padding-bottom: 24px; }
  </style>
</head>
<body>
  <div class="top-bar">
    <div id="doc-title">${safeTitle}</div>
  </div>
  ${gridClone.outerHTML}
</body>
</html>`;

    // 4. Скачиваем через Blob
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rawTitle || 'table'}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const fileGrid = document.querySelector('#docs-file-bar .option-grid');

    if (!fileGrid) return;

    const btn = document.createElement('div');
    btn.className = 'option';
    btn.textContent = '📄 HTML (офлайн)';
    btn.addEventListener('click', () => {
      runExport();
      const overlay = document.getElementById('overlay');
      const menu = document.getElementById('tpl-menu');
      if (overlay) overlay.style.display = 'none';
      if (menu) menu.style.display = 'none';
    });

    fileGrid.appendChild(btn);
  });

  return { runExport };
})();
