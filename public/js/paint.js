'use strict';
(() => {
  const fileInput = document.querySelector('#room-upload');
  const canvas = document.querySelector('#room-canvas');
  const placeholder = document.querySelector('#canvas-placeholder');
  const colorInput = document.querySelector('#paint-color');
  const colorPreview = document.querySelector('#colour-preview');
  const message = document.querySelector('#paint-message');
  if (!fileInput || !canvas || !colorInput) return;

  const ctx = canvas.getContext('2d');
  const overlay = document.createElement('canvas');
  const brushSize = document.querySelector('#brush-size');
  const brushLabel = document.querySelector('#brush-size-label');
  const eraseButton = document.querySelector('#erase-mode');
  const undoButton = document.querySelector('#undo-paint');
  const resetButton = document.querySelector('#reset-paint');
  const downloadButton = document.querySelector('#download-preview');
  const saveButton = document.querySelector('#save-paint');
  let baseImage = null, drawing = false, erasing = false, undoStack = [], lastPoint = null, currentObjectUrl = null;

  function announce(text) { message.textContent = text; }
  function render() {
    if (!baseImage) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(baseImage, 0, 0, canvas.width, canvas.height);
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.58;
    ctx.drawImage(overlay, 0, 0); ctx.restore();
  }
  function snapshot() {
    undoStack.push(overlay.getContext('2d').getImageData(0, 0, overlay.width, overlay.height));
    if (undoStack.length > 8) undoStack.shift();
  }
  function pointFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * (canvas.width / rect.width), y: (event.clientY - rect.top) * (canvas.height / rect.height) };
  }
  function dab(point) {
    const brush = overlay.getContext('2d');
    const radius = Math.max(2, Number(brushSize.value) * (canvas.width / Math.max(canvas.clientWidth, 1)) / 2);
    brush.save();
    brush.globalCompositeOperation = erasing ? 'destination-out' : 'source-over';
    brush.fillStyle = colorInput.value;
    brush.globalAlpha = erasing ? 1 : 0.72;
    brush.beginPath(); brush.arc(point.x, point.y, radius, 0, Math.PI * 2); brush.fill();
    brush.restore();
  }
  canvas.addEventListener('pointerdown', event => {
    if (!baseImage) return;
    drawing = true; canvas.setPointerCapture(event.pointerId); snapshot();
    lastPoint = pointFromEvent(event); dab(lastPoint); render();
  });
  canvas.addEventListener('pointermove', event => {
    if (!drawing) return;
    const point = pointFromEvent(event);
    const dx = point.x - lastPoint.x, dy = point.y - lastPoint.y;
    const distance = Math.hypot(dx, dy);
    const radius = Math.max(2, Number(brushSize.value) * (canvas.width / Math.max(canvas.clientWidth, 1)) / 2);
    const step = Math.max(1, radius * 0.45);
    const count = Math.max(1, Math.ceil(distance / step));
    for (let index = 1; index <= count; index++) dab({ x: lastPoint.x + dx * index / count, y: lastPoint.y + dy * index / count });
    lastPoint = point; render();
  });
  const stopDrawing = () => { drawing = false; lastPoint = null; };
  canvas.addEventListener('pointerup', stopDrawing); canvas.addEventListener('pointercancel', stopDrawing); canvas.addEventListener('lostpointercapture', stopDrawing);

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0]; if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      announce('Choose a PNG, JPEG or WebP image no larger than 8 MB.'); fileInput.value = ''; return;
    }
    const image = new Image();
    image.onload = () => {
      if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
      currentObjectUrl = image.src;
      const scale = Math.min(1, 1400 / image.width, 1000 / image.height);
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      overlay.width = canvas.width; overlay.height = canvas.height;
      baseImage = image; undoStack = [];
      placeholder.hidden = true; canvas.hidden = false; downloadButton.disabled = false;
      canvas.style.aspectRatio = `${canvas.width} / ${canvas.height}`;
      render(); announce('Photo loaded locally. Brush over a wall area to apply your selected colour.');
    };
    image.onerror = () => announce('That image could not be opened. Try another photo.');
    image.src = URL.createObjectURL(file);
  });
  colorInput.addEventListener('input', () => {
    colorPreview.style.background = colorInput.value;
    colorPreview.querySelector('strong').textContent = colorInput.value.toUpperCase();
  });
  document.querySelectorAll('[data-color]').forEach(button => button.addEventListener('click', () => {
    colorInput.value = button.dataset.color; colorInput.dispatchEvent(new Event('input'));
    erasing = false; eraseButton.setAttribute('aria-pressed', 'false');
  }));
  brushSize.addEventListener('input', () => { brushLabel.textContent = `${brushSize.value} px`; });
  eraseButton.addEventListener('click', () => { erasing = !erasing; eraseButton.setAttribute('aria-pressed', String(erasing)); });
  undoButton.addEventListener('click', () => {
    if (!undoStack.length) return announce('There is no paint stroke to undo.');
    overlay.getContext('2d').putImageData(undoStack.pop(), 0, 0); render();
  });
  resetButton.addEventListener('click', () => {
    if (!baseImage) return;
    overlay.getContext('2d').clearRect(0, 0, overlay.width, overlay.height); undoStack = []; render();
    announce('Colour overlay reset.');
  });
  downloadButton.addEventListener('click', () => {
    if (!baseImage) return;
    const link = document.createElement('a'); link.download = 'colormyhome-room-preview.png';
    link.href = canvas.toDataURL('image/png'); link.click();
  });
  saveButton.addEventListener('click', async () => {
    try {
      const result = await CMH.api('/paint-ideas', { method: 'POST', body: JSON.stringify({ title: 'My room colour idea', colors: [colorInput.value] }) });
      announce(`${result.message} Find it under My Account.`);
    } catch (error) { announce(error.message); }
  });
  colorInput.dispatchEvent(new Event('input'));
})();
