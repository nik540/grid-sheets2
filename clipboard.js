window.SheetModules = window.SheetModules || {};

window.SheetModules.clipboard = (() => {
  function handlePlainPaste(e) {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text/plain');
    if (!text) return;
    
    const selection = window.getSelection();
    if (!selection.rangeCount) return;
    
    selection.deleteFromDocument();
    const range = selection.getRangeAt(0);
    const textNode = document.createTextNode(text);
    range.insertNode(textNode);
    
    range.setStartAfter(textNode);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    
    e.currentTarget.dispatchEvent(new Event('input', { bubbles: true }));
  }
  
  async function copyToClipboard(text, onNotify) {
    const cleanText = (text || '').trim();
    if (!cleanText) {
      if (onNotify) onNotify('Пусто');
      return;
    }
    
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(cleanText);
        if (onNotify) onNotify('Скопировано ✓');
        return;
      }
    } catch (e) {}
    
    const ta = document.createElement('textarea');
    ta.value = cleanText;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
      if (onNotify) onNotify('Скопировано ✓');
    } catch (e) {
      if (onNotify) onNotify('Ошибка копирования');
    }
    document.body.removeChild(ta);
  }
  
  function bindPasteModeGestures(cellEl, targetEl, rIdx, cIdx, canPaste, callbacks, onUpdate) {
    let tapCount = 0;
    let lastTapTime = 0;
    let holdTimer = null;
    let startX = 0;
    let startY = 0;
    let wasMoved = false;
    let holdTriggered = false;
    
    cellEl.addEventListener('pointerdown', e => {
      callbacks.onSelect(rIdx, cIdx);
      startX = e.clientX;
      startY = e.clientY;
      wasMoved = false;
      holdTriggered = false;
      
      holdTimer = setTimeout(() => {
        holdTriggered = true;
        tapCount = 0;
        if (navigator.vibrate) navigator.vibrate(35);
        copyToClipboard(targetEl.textContent, callbacks.onNotify);
      }, 450);
    });
    
    cellEl.addEventListener('pointermove', e => {
      if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
        wasMoved = true;
        tapCount = 0;
        clearTimeout(holdTimer);
      }
    });
    
    cellEl.addEventListener('pointerup', () => clearTimeout(holdTimer));
    cellEl.addEventListener('pointercancel', () => {
      tapCount = 0;
      clearTimeout(holdTimer);
    });
    cellEl.addEventListener('contextmenu', e => e.preventDefault());
    
    const performPaste = async () => {
      if (!canPaste) {
        if (callbacks.onNotify) callbacks.onNotify('Ячейка защищена 🔒');
        return;
      }
      try {
        const text = await navigator.clipboard.readText();
        if (!text) return;
        callbacks.onBeforeChange();
        targetEl.textContent = text;
        onUpdate(targetEl.innerHTML);
        callbacks.onChange();
        if (navigator.vibrate) navigator.vibrate(20);
      } catch (e) {
        if (callbacks.onNotify) callbacks.onNotify('Нет доступа к буферу');
      }
    };
    
    // Тройной клик мышью
    cellEl.addEventListener('click', e => {
      if (e.detail === 3) {
        e.preventDefault();
        tapCount = 0;
        performPaste();
      }
    });
    
    // Тройной тап на сенсорном экране (3 нажатия с интервалом не более 380 мс)
    cellEl.addEventListener('touchend', e => {
      if (wasMoved || holdTriggered) {
        tapCount = 0;
        return;
      }
      const now = Date.now();
      if (now - lastTapTime <= 380) {
        tapCount++;
      } else {
        tapCount = 1;
      }
      lastTapTime = now;
      
      if (tapCount === 3) {
        e.preventDefault();
        tapCount = 0;
        lastTapTime = 0;
        performPaste();
      }
    });
  }
  
  return {
    handlePlainPaste,
    copyToClipboard,
    bindPasteModeGestures
  };
})();