'use strict';
(async () => {
  const grid = document.querySelector('#product-grid');
  if (!grid) return;
  const search = document.querySelector('#product-search');
  const filter = document.querySelector('#category-filter');
  const message = document.createElement('p'); message.className = 'form-message'; message.setAttribute('aria-live', 'polite'); grid.after(message);
  let products = [];
  const escape = CMH.escapeHtml;
  const draw = () => {
    const query = search.value.trim().toLowerCase(), category = filter.value;
    const rows = products.filter(product => (`${product.name} ${product.description}`).toLowerCase().includes(query) && (category === 'all' || product.category === category));
    grid.innerHTML = rows.map(product => `<article class="product-card"><div class="product-art">${escape(product.emoji)}</div><h3>${escape(product.name)}</h3><p>${escape(product.description)}</p><strong>${CMH.money(product.price)}</strong><p class="muted">${product.stockQuantity > 0 ? `${product.stockQuantity} available` : 'Out of stock'}</p><button class="btn btn-primary add-cart" data-id="${escape(product.id)}" ${product.stockQuantity < 1 ? 'disabled' : ''}>Add to cart</button></article>`).join('') || '<p>No products match your search.</p>';
  };
  try { products = (await CMH.api('/products')).products; draw(); }
  catch (error) { grid.textContent = error.message; }
  search?.addEventListener('input', draw); filter?.addEventListener('change', draw);
  grid.addEventListener('click', async event => {
    const button = event.target.closest('[data-id]'); if (!button) return;
    button.disabled = true;
    try {
      await CMH.api('/cart', { method: 'POST', body: JSON.stringify({ productId: button.dataset.id, quantity: 1 }) });
      message.textContent = 'Added to your cart.';
      button.textContent = 'Added ✓';
      const count = document.querySelector('#cart-count'); if (count) count.textContent = String(Number(count.textContent) + 1);
      setTimeout(() => { button.textContent = 'Add to cart'; button.disabled = false; }, 1200);
    } catch (error) {
      message.textContent = error.message;
      if (/sign in/i.test(error.message)) location.href = 'login.html';
      button.disabled = false;
    }
  });
})();
