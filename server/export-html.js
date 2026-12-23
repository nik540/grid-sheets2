const fs = require('fs');
const path = require('path');

function buildStaticHtml(rootDir, dataFile, themeId) {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const styleCss = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
  const templatesCssPath = path.join(rootDir, 'templates.css');
  const rawData = fs.existsSync(dataFile)
    ? JSON.parse(fs.readFileSync(dataFile, 'utf8'))
    : { title: 'Таблица', rows: [] };

  let tplStyles = '';
  if (fs.existsSync(templatesCssPath)) {
    tplStyles = fs.readFileSync(templatesCssPath, 'utf8');
  } else {
    const tplStyleMatch = indexHtml.match(/<style id="template-styles">([\s\S]*?)<\/style>/i);
    tplStyles = tplStyleMatch ? tplStyleMatch[1] : '';
  }

  const templates = {};
  const tplRegex = /<template[^>]*data-tpl="([^"]+)"[^>]*>([\s\S]*?)<\/template>/gi;
  let match;
  while ((match = tplRegex.exec(indexHtml)) !== null) {
    templates[match[1]] = match[2].trim();
  }
  const defaultTplKey = Object.keys(templates)[0];

  const renderedRows = (rawData.rows || []).map(row => {
    let rowHtml = templates[row.tpl] || templates[defaultTplKey] || '';

    // Для подстрочных шаблонов cell__0 и cell__00 определяем единственную целевую колонку
    const isSingleTargetCell = row.tpl === 'cell-0' || row.tpl === 'cell-00';
    const targetCol = isSingleTargetCell
      ? (row.targetCol !== undefined ? Number(row.targetCol) : (row.cols?.[1]?.text ? 1 : 0))
      : null;

    rowHtml = rowHtml.replace(
      /(<div[^>]*class="([^"]*\bcell\b[^"]*)"[^>]*data-col="(\d+)"[^>]*>)([\s\S]*?)(<\/div>\s*(?=<div[^>]*data-col=|$))/gi,
      (full, openTag, classList, colStr, innerHtml, closeTag) => {
        const colIdx = Number(colStr);

        // Пустая невыбранная половина строки остаётся пустым заполнителем .cell-placeholder
        if (isSingleTargetCell && colIdx !== targetCol) {
          const placeholderOpenTag = openTag.replace(
            `class="${classList}"`,
            `class="${classList} cell-placeholder"`
          );
          return `${placeholderOpenTag}${closeTag}`;
        }

        const colData = row.cols ? row.cols[colIdx] : undefined;

        if (/data-field="/i.test(innerHtml)) {
          const updatedInner = innerHtml.replace(
            /(<[^>]*data-field="([^"]+)"[^>]*>)([\s\S]*?)(<\/[^>]+>)/gi,
            (fFull, fOpen, fieldName, fDefault, fClose) => {
              const val = (colData && typeof colData === 'object' && colData[fieldName] !== undefined)
                ? colData[fieldName]
                : fDefault;
              return `${fOpen}${val}${fClose}`;
            }
          );
          return `${openTag}${updatedInner}${closeTag}`;
        }

        let val = innerHtml;
        if (colData !== undefined) {
          val = (typeof colData === 'object' && colData !== null)
            ? Object.values(colData).filter(Boolean).join(' ')
            : colData;
        }
        return `${openTag}${val}${closeTag}`;
      }
    );

    return rowHtml
      .replace(/\s*contenteditable="[^"]*"/gi, '')
      .replace(/\s*spellcheck="[^"]*"/gi, '');
  }).join('\n');

  const safeTitle = String(rawData.title || 'Таблица').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const themeAttr = themeId === 'dark' ? ' data-theme="dark"' : '';

  return `<!DOCTYPE html>
<html lang="ru"${themeAttr}>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
${styleCss}
${tplStyles}
body { padding-bottom: 24px; }
.bottom-bar, .overlay, .menu, .mode-badge { display: none !important; }
  </style>
</head>
<body>
  <div class="top-bar">
    <div id="doc-title">${rawData.title || 'Таблица'}</div>
  </div>
  <div class="grid-table">
${renderedRows}
  </div>
</body>
</html>`;
}

module.exports = { buildStaticHtml };
