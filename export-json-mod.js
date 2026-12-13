window.SheetModules = window.SheetModules || {};
window.SheetModules.jsonExport = (() => {
  const run = () => { const s = SheetStore.getState(); s.title = document.getElementById('doc-title')?.textContent.trim() || s.title; const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' })), download: `${s.title}.json` }); a.click(); };
  document.addEventListener('DOMContentLoaded', () => document.querySelector('#file-section .option-grid')?.appendChild(Object.assign(document.createElement('div'), { className: 'option', textContent: '⬇ JSON', onclick: run })));
  return { run };
})();
