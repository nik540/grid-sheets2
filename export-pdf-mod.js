window.SheetModules = window.SheetModules || {};
window.SheetModules.pdfExport = (() => {
  const run = () => { const st = Object.assign(document.createElement('style'), { textContent: '@media print { .bottom-bar,.overlay,.menu,.mode-badge,#save-status{display:none!important} body{-webkit-print-color-adjust:exact;print-color-adjust:exact} }' }); document.head.appendChild(st); window.print(); st.remove(); };
  document.addEventListener('DOMContentLoaded', () => document.querySelector('#file-section .option-grid')?.appendChild(Object.assign(document.createElement('div'), { className: 'option', textContent: '📕 PDF', onclick: run })));
  return { run };
})();
