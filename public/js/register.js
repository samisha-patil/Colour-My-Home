'use strict';
(() => {
  const form = document.querySelector('#register-form');
  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const message = document.querySelector('#register-message');
    const button = form.querySelector('button[type="submit"]'); button.disabled = true;
    try {
      const fields = Object.fromEntries(new FormData(form));
      await CMH.api('/auth/register', { method: 'POST', body: JSON.stringify(fields) });
      location.href = 'my-orders.html';
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
  });
})();
