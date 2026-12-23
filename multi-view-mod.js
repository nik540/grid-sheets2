const overlay = document.getElementById('docs-overlay');
const modal = document.getElementById('docs-modal');
if (overlay) overlay.style.display = 'none';
if (modal) modal.style.display = 'none';
openColumn(docId, title);
};
if (delBtn) item.insertBefore(openBtn, delBtn);
else item.appendChild(openBtn);
}
});
}
function hookDocsList() {
const list = document.getElementById('docs-list');
if (!list) return;
new MutationObserver(() => renderDocsButtons()).observe(list, { childList: true });
renderDocsButtons();
}
document.addEventListener('DOMContentLoaded', () => {
injectStyles();
initLayout();
hookDocsList();
});
return { openColumn, closeColumn, renderDocsButtons }();