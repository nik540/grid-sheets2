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