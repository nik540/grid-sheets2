window.SheetModules = window.SheetModules || {};

window.SheetModules.pdfExport = (() => {
  const run = () => {
    const st = Object.assign(document.createElement('style'), {
      textContent: '@media print { .bottom-bar,.overlay,.menu,.mode-badge,#save-status,.top-mode-btn{display:none!important} body{-webkit-print-color-adjust:exact;print-color-adjust:exact} }'
    });
    document.head.appendChild(st);
    window.print();
    st.remove();
  };

  document.addEventListener('DOMContentLoaded', () => {
    const fileGrid = document.querySelector('#docs-file-bar .option-grid');
    if (!fileGrid) return;

    const btn = document.createElement('div');
    btn.className = 'option';
    btn.textContent = '📕 PDF';
    btn.addEventListener('click', () => {
      const docsOverlay = document.getElementById('docs-overlay');
      const docsModal = document.getElementById('docs-modal');
      if (docsOverlay) docsOverlay.style.display = 'none';
      if (docsModal) docsModal.style.display = 'none';
      run();
    });

    fileGrid.appendChild(btn);
  });

  return { run };
})();
