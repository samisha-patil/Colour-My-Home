'use strict';
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const readCookie = name => document.cookie.split('; ').find(row => row.startsWith(`${name}=`))?.split('=').slice(1).join('=') || '';
  let csrfPromise;
  async function csrfToken() {
    const current = readCookie('cmh_csrf');
    if (current) return decodeURIComponent(current);
    if (!csrfPromise) csrfPromise = fetch('/api/csrf', { credentials: 'same-origin' }).then(async response => {
      if (!response.ok) throw new Error('Could not establish a secure session. Refresh the page.');
      const data = await response.json();
      return data.csrfToken;
    }).finally(() => { csrfPromise = undefined; });
    return csrfPromise;
  }

  window.CMH = {
    api: async (url, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      const headers = { ...(options.headers || {}) };
      if (options.body !== undefined && !(options.body instanceof FormData) && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers['X-CSRF-Token'] = await csrfToken();
      const response = await fetch(`/api${url}`, { ...options, method, headers, credentials: 'same-origin' });
      if (response.status === 204) return null;
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Request failed. Please try again.');
      return data;
    },
    money: amount => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(amount) || 0),
    escapeHtml: value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
  };

  const menu = $('.menu-toggle');
  menu?.addEventListener('click', () => {
    const nav = $('.main-nav');
    const open = nav?.classList.toggle('open') || false;
    menu.setAttribute('aria-expanded', String(open));
  });

  const header = $('.site-header');
  if (header && !$('#account-link')) {
    const link = document.createElement('a');
    link.id = 'account-link'; link.className = 'account-link'; link.href = 'login.html'; link.textContent = 'Sign in';
    header.append(link);
  }
  async function syncHeader() {
    const cartCount = $('#cart-count');
    const accountLink = $('#account-link');
    try {
      const { user } = await CMH.api('/auth/me');
      if (accountLink) { accountLink.href = user.role === 'admin' ? 'admin.html' : 'my-orders.html'; accountLink.textContent = `Hi, ${user.name.split(' ')[0]}`; }
      if (cartCount) {
        const cart = await CMH.api('/cart');
        cartCount.textContent = cart.items.reduce((sum, item) => sum + item.quantity, 0);
      }
      if (header && !$('#logout-button')) {
        const logout = document.createElement('button');
        logout.id = 'logout-button'; logout.className = 'account-button'; logout.type = 'button'; logout.textContent = 'Sign out';
        logout.addEventListener('click', async () => {
          try { await CMH.api('/auth/logout', { method: 'POST', body: '{}' }); location.href = 'index.html'; }
          catch (error) { window.alert(error.message); }
        });
        header.append(logout);
      }
    } catch {
      if (accountLink) { accountLink.href = 'login.html'; accountLink.textContent = 'Sign in'; }
      if (cartCount) cartCount.textContent = '0';
      $('#logout-button')?.remove();
    }
  }
  syncHeader();

  const contact = $('#contact-form');
  contact?.addEventListener('submit', async event => {
    event.preventDefault();
    const message = $('.form-message', contact);
    const button = $('button[type="submit"]', contact);
    button.disabled = true;
    try {
      const fields = Object.fromEntries(new FormData(contact));
      const result = await CMH.api('/contact', { method: 'POST', body: JSON.stringify(fields) });
      message.textContent = result.message; contact.reset();
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
  });

  const login = $('#login-form');
  login?.addEventListener('submit', async event => {
    event.preventDefault();
    const message = $('#login-message');
    const button = $('button[type="submit"]', login); button.disabled = true;
    try {
      const fields = Object.fromEntries(new FormData(login));
      const result = await CMH.api('/auth/login', { method: 'POST', body: JSON.stringify(fields) });
      location.href = result.user?.role === 'admin' ? 'admin.html' : 'my-orders.html';
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
  });
})();
