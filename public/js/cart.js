'use strict';
(async () => {
  const list = document.querySelector('#cart-list'); if (!list) return;
  const total = document.querySelector('#cart-total');
  const message = document.querySelector('#cart-message');
  const checkout = document.querySelector('#checkout-form');
  const escape = CMH.escapeHtml;
  let signedIn = true;
  async function render() {
    try {
      const data = await CMH.api('/cart');
      list.innerHTML = data.items.map(item => `<article class="cart-item"><div><strong>${escape(item.emoji)} ${escape(item.name)}</strong><p>${CMH.money(item.price)} each ${item.available ? '' : '· Unavailable or insufficient stock'}</p></div><div class="cart-actions"><button type="button" class="btn btn-light" data-change="${escape(item.product_id)}" data-delta="-1" aria-label="Decrease quantity">−</button><span class="quantity-value">${item.quantity}</span><button type="button" class="btn btn-light" data-change="${escape(item.product_id)}" data-delta="1" aria-label="Increase quantity">+</button><button type="button" class="btn btn-light" data-remove="${escape(item.product_id)}">Remove</button></div><strong>${CMH.money(item.subtotal)}</strong></article>`).join('') || '<p>Your cart is empty. <a href="shop.html">Explore the shop</a>.</p>';
      total.textContent = CMH.money(data.total);
      const cartCount = document.querySelector('#cart-count');
      if (cartCount) cartCount.textContent = String(data.items.reduce((sum, item) => sum + item.quantity, 0));
      checkout.hidden = data.items.length === 0;
    } catch (error) {
      signedIn = false;
      list.textContent = error.message;
      total.textContent = CMH.money(0);
      checkout.hidden = true;
      if (/sign in/i.test(error.message)) list.innerHTML = 'Please <a href="login.html">sign in</a> to view your saved cart.';
    }
  }
  list.addEventListener('click', async event => {
    const remove = event.target.closest('[data-remove]');
    const change = event.target.closest('[data-change]');
    if (!remove && !change) return;
    try {
      if (remove) await CMH.api(`/cart/${encodeURIComponent(remove.dataset.remove)}`, { method: 'DELETE' });
      if (change) {
        const item = (await CMH.api('/cart')).items.find(row => row.product_id === change.dataset.change);
        if (item) {
          const quantity = item.quantity + Number(change.dataset.delta);
          if (quantity < 1) await CMH.api(`/cart/${encodeURIComponent(item.product_id)}`, { method: 'DELETE' });
          else await CMH.api(`/cart/${encodeURIComponent(item.product_id)}`, { method: 'PATCH', body: JSON.stringify({ quantity }) });
        }
      }
      await render();
    } catch (error) { message.textContent = error.message; }
  });
  checkout?.addEventListener('submit', async event => {
    event.preventDefault();
    if (!signedIn) return;
    const button = checkout.querySelector('button[type="submit"]'); button.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(checkout));
      const result = await CMH.api('/orders', { method: 'POST', body: JSON.stringify({ shipping: data }) });
      message.textContent = `Order request #${result.order.id} created for ${CMH.money(result.order.total)}. Payment has not been collected; this is not a confirmed paid order.`;
      checkout.reset(); await render();
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
  });
  await render();
})();
