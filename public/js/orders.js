'use strict';
(async () => {
  const root = document.querySelector('#orders-list'); if (!root) return;
  const ideasRoot = document.querySelector('#saved-ideas');
  const escape = CMH.escapeHtml;
  try {
    const data = await CMH.api('/orders');
    root.innerHTML = data.orders.map(order => `<article class="form-card"><h3>Order request #${order.id}</h3><p>${new Date(`${order.created_at.replace(' ', 'T')}Z`).toLocaleString()} · ${escape(order.status.replaceAll('_', ' '))}</p><ul>${order.items.map(item => `<li>${escape(item.product_name)} × ${item.quantity} — ${CMH.money(item.unitPrice * item.quantity)}</li>`).join('')}</ul><strong>Total: ${CMH.money(order.total)}</strong><p class="muted">Payment: ${escape(order.payment_status.replaceAll('_', ' '))}. No payment gateway is connected.</p></article>`).join('') || '<p>No orders yet. <a href="shop.html">Explore the shop</a>.</p>';
  } catch (error) { root.textContent = error.message; }
  if (ideasRoot) {
    try {
      const data = await CMH.api('/paint-ideas');
      ideasRoot.innerHTML = data.ideas.map(idea => `<article class="mini-card"><h3>${escape(idea.title)}</h3><div class="saved-swatches">${idea.colors.map(color => `<span title="${escape(color)}" style="background:${escape(color)}"></span>`).join('')}</div><p class="muted">Saved ${new Date(`${idea.createdAt.replace(' ', 'T')}Z`).toLocaleDateString()}</p><button class="btn btn-light" data-delete-idea="${idea.id}">Delete</button></article>`).join('') || '<p>No saved colour ideas yet. <a href="paint-studio.html">Open Paint Studio</a>.</p>';
      ideasRoot.addEventListener('click', async event => {
        const button = event.target.closest('[data-delete-idea]'); if (!button) return;
        try { await CMH.api(`/paint-ideas/${button.dataset.deleteIdea}`, { method: 'DELETE' }); button.closest('.mini-card').remove(); }
        catch (error) { button.insertAdjacentText('afterend', ` ${error.message}`); }
      });
    } catch (error) { ideasRoot.textContent = error.message; }
  }
})();
