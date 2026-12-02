'use strict';
(() => {
  const input = document.querySelector('#craft-upload');
  const name = document.querySelector('#craft-file-name');
  const button = document.querySelector('#craft-submit');
  const message = document.querySelector('#craft-message');
  const preview = document.querySelector('#craft-preview');
  let objectUrl;
  input?.addEventListener('change', () => {
    const file = input.files?.[0];
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    preview?.replaceChildren();
    if (!file) { name.textContent = 'No file selected.'; return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      name.textContent = 'Choose a PNG, JPEG or WebP image smaller than 5 MB.'; input.value = ''; return;
    }
    objectUrl = URL.createObjectURL(file);
    name.textContent = `${file.name} (${(file.size / 1024).toFixed(0)} KB)`;
    if (preview) { const image = document.createElement('img'); image.src = objectUrl; image.alt = 'Local craft photo preview'; image.style.maxWidth = '100%'; image.style.maxHeight = '320px'; preview.append(image); }
    message.textContent = 'Photo previewed locally. It has not been uploaded or published.';
  });
  button?.addEventListener('click', () => {
    if (!input?.files?.length) message.textContent = 'Choose an image first.';
    else if (!objectUrl) message.textContent = 'Choose a supported image smaller than 5 MB.';
    else message.textContent = 'Your local preview is ready. Community publishing is not enabled yet.';
  });
})();
