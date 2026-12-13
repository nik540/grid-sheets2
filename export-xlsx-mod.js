window.SheetModules = window.SheetModules || {};
window.SheetModules.xlsxExport = (() => {
  const run = () => { location.href = `/api/export-xlsx?doc=${encodeURIComponent(SheetStore.getCurrentDocId())}`; };
  document.addEventListener('DOMContentLoaded', () => document.querySelector('#file-section .option-grid')?.appendChild(Object.assign(document.createElement('div'), { className: 'option', textContent: '📊 Excel', onclick: run })));
  return { run };
})();
