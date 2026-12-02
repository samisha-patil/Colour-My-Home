'use strict';
(async () => {
  const statsRoot = document.querySelector('#admin-stats'); if (!statsRoot) return;
  const productsRoot = document.querySelector('#admin-products');
  const ordersRoot = document.querySelector('#admin-orders');
  const messagesRoot = document.querySelector('#admin-messages');
  const form = document.querySelector('#admin-product-form');
  const formMessage = document.querySelector('#admin-product-message');
  const globalMessage = document.querySelector('#admin-message');
  const escape = CMH.escapeHtml;
  const statusOptions = ['awaiting_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];
  async function load() {
    const [overview, products, orders, messages] = await Promise.all([
      CMH.api('/admin/overview'), CMH.api('/admin/products'), CMH.api('/admin/orders'), CMH.api('/admin/messages')
    ]);
    statsRoot.innerHTML = [['Customers', overview.users], ['Products', overview.products], ['Order requests', overview.orders], ['Open messages', overview.openMessages], ['Manually verified revenue', CMH.money(overview.recognizedRevenue)]].map(([label, value]) => `<article class="mini-card"><span class="eyebrow">${escape(label)}</span><h2>${escape(value)}</h2></article>`).join('');
    productsRoot.innerHTML = products.products.map(product => `<article class="cart-item"><div><strong>${escape(product.emoji)} ${escape(product.name)}</strong><p>${escape(product.category)} · ${CMH.money(product.price)} · Stock ${product.stockQuantity}</p></div><label>Price <input type="number" min="0" step="0.01" value="${product.price}" data-product-price="${escape(product.id)}"></label><label>Stock <input type="number" min="0" step="1" value="${product.stockQuantity}" data-product-stock="${escape(product.id)}"></label><button class="btn btn-light" data-save-product="${escape(product.id)}">Save</button><button class="btn btn-light" data-toggle-product="${escape(product.id)}" data-active="${product.active === 0 ? '0' : '1'}">${product.active === 0 ? 'Activate' : 'Deactivate'}</button></article>`).join('') || '<p>No products found.</p>';
    ordersRoot.innerHTML = orders.orders.map(order => `<article class="cart-item"><div><strong>Order request #${order.id} · ${escape(order.customer_name)} (${escape(order.customer_email)})</strong><p>${CMH.money(order.total)} · ${new Date(`${order.created_at.replace(' ', 'T')}Z`).toLocaleString()} · ${escape(order.address_line)}, ${escape(order.city)}</p><small>Payment state: ${escape(order.payment_status)}</small></div><select data-order-status="${order.id}">${statusOptions.map(status => `<option value="${status}" ${status === order.status ? 'selected' : ''}>${status.replaceAll('_', ' ')}</option>`).join('')}</select><button class="btn btn-light" data-save-order="${order.id}">Update</button></article>`).join('') || '<p>No order requests yet.</p>';
    messagesRoot.innerHTML = messages.messages.map(item => `<article class="form-card"><h3>${escape(item.subject)}</h3><p>${escape(item.name)} · ${escape(item.email)} · ${escape(item.status)}</p><p>${escape(item.message)}</p><select data-message-status="${item.id}"><option value="new" ${item.status === 'new' ? 'selected' : ''}>New</option><option value="read" ${item.status === 'read' ? 'selected' : ''}>Read</option><option value="resolved" ${item.status === 'resolved' ? 'selected' : ''}>Resolved</option></select> <button class="btn btn-light" data-save-message="${item.id}">Update</button></article>`).join('') || '<p>No customer messages yet.</p>';
  }
  try { await load(); } catch (error) { statsRoot.textContent = error.message; if (/administrator/i.test(error.message)) globalMessage.textContent = 'Sign in with an administrator account. See the README for the secure promotion command.'; return; }
  form?.addEventListener('submit', async event => {
    event.preventDefault();
    try { await CMH.api('/admin/products', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) }); form.reset(); formMessage.textContent = 'Product added.'; await load(); }
    catch (error) { formMessage.textContent = error.message; }
  });
  document.addEventListener('click', async event => {
    const saveProduct = event.target.closest('[data-save-product]');
    const toggleProduct = event.target.closest('[data-toggle-product]');
    const saveOrder = event.target.closest('[data-save-order]');
    const saveMessage = event.target.closest('[data-save-message]');
    try {
      if (saveProduct) {
        const id = saveProduct.dataset.saveProduct;
        const price = document.querySelector(`[data-product-price="${CSS.escape(id)}"]`).value;
        const stockQuantity = document.querySelector(`[data-product-stock="${CSS.escape(id)}"]`).value;
        await CMH.api(`/admin/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ price, stockQuantity }) });
      } else if (toggleProduct) {
        await CMH.api(`/admin/products/${encodeURIComponent(toggleProduct.dataset.toggleProduct)}`, { method: 'PATCH', body: JSON.stringify({ active: toggleProduct.dataset.active !== '1' }) });
      } else if (saveOrder) {
        const status = document.querySelector(`[data-order-status="${saveOrder.dataset.saveOrder}"]`).value;
        const result = await CMH.api(`/admin/orders/${saveOrder.dataset.saveOrder}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
        globalMessage.textContent = result.note;
      } else if (saveMessage) {
        const status = document.querySelector(`[data-message-status="${saveMessage.dataset.saveMessage}"]`).value;
        await CMH.api(`/admin/messages/${saveMessage.dataset.saveMessage}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      } else return;
      if (saveProduct || toggleProduct) globalMessage.textContent = 'Product updated.';
      await load();
    } catch (error) { globalMessage.textContent = error.message; }
  });
})();
