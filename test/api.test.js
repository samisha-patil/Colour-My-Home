'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server');

const secret = 'test-secret-this-is-long-enough-for-json-web-token-signing';

test('ColorMyHome API: customer flow, CSRF, admin permissions and static file isolation', async t => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmh-test-'));
  const { app, db } = createApp({ dbFile: path.join(tempDir, 'test.sqlite'), jwtSecret: secret, secureCookies: false });
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookies = new Map();
  let csrf = '';

  async function request(route, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (cookies.size) headers.cookie = [...cookies].map(([key, value]) => `${key}=${value}`).join('; ');
    if (options.body !== undefined) headers['content-type'] ||= 'application/json';
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(options.method || 'GET').toUpperCase()) && csrf) headers['x-csrf-token'] ||= csrf;
    const response = await fetch(`${base}${route}`, { ...options, headers });
    for (const value of response.headers.getSetCookie?.() || []) {
      const pair = value.split(';', 1)[0];
      const index = pair.indexOf('=');
      if (index > 0) cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    return { response, body };
  }

  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  let result = await request('/api/health');
  assert.equal(result.response.status, 200);
  assert.equal(result.body.status, 'ok');
  assert.match(result.response.headers.get('content-security-policy') || '', /default-src 'self'/);

  result = await request('/api/csrf');
  csrf = result.body.csrfToken;
  assert.match(csrf, /^[a-f0-9]{64}$/);
  assert.ok(cookies.has('cmh_csrf'));

  result = await request('/api/auth/register', { method: 'POST', body: JSON.stringify({ name: 'Test Customer', email: 'test@example.com', password: 'correct-horse-1' }) });
  assert.equal(result.response.status, 201, JSON.stringify(result.body));
  assert.equal(result.body.user.email, 'test@example.com');
  assert.ok(cookies.has('cmh_session'));
  assert.match(result.response.headers.get('set-cookie') || '', /HttpOnly/);

  result = await request('/api/auth/me');
  assert.equal(result.response.status, 200);
  assert.equal(result.body.user.role, 'customer');

  result = await request('/api/products');
  assert.equal(result.response.status, 200);
  assert.ok(result.body.products.length >= 6);
  assert.ok(result.body.products.some(product => product.id === 'paint1'));

  result = await request('/api/cart', { method: 'POST', body: JSON.stringify({ productId: 'paint1', quantity: 3 }) });
  assert.equal(result.response.status, 201);
  result = await request('/api/cart');
  assert.equal(result.body.items[0].quantity, 3);
  assert.equal(result.body.total, 1497);

  result = await request('/api/cart/paint1', { method: 'PATCH', body: JSON.stringify({ quantity: 4 }) });
  assert.equal(result.response.status, 200);
  result = await request('/api/cart/paint1', { method: 'PATCH', body: JSON.stringify({ quantity: 101 }) });
  assert.equal(result.response.status, 400);

  result = await request('/api/orders', { method: 'POST', body: JSON.stringify({ shipping: { name: 'Test Customer', phone: '+91 9876543210', address: '12 Sample Street', city: 'Pune', state: 'Maharashtra', postalCode: '411001' } }) });
  assert.equal(result.response.status, 201, JSON.stringify(result.body));
  assert.equal(result.body.order.status, 'awaiting_payment');
  assert.equal(result.body.order.paymentStatus, 'not_configured');
  assert.match(result.body.message, /Payment has not been collected/);

  result = await request('/api/cart');
  assert.equal(result.body.items.length, 0);
  result = await request('/api/orders');
  assert.equal(result.body.orders.length, 1);
  assert.equal(result.body.orders[0].items[0].product_name, 'Everyday interior wall paint');

  result = await request('/api/paint-ideas', { method: 'POST', body: JSON.stringify({ title: 'Sage bedroom', colors: ['#a8b89a', '#ffffff'] }) });
  assert.equal(result.response.status, 201);
  result = await request('/api/paint-ideas');
  assert.equal(result.body.ideas.length, 1);
  assert.deepEqual(result.body.ideas[0].colors, ['#a8b89a', '#ffffff']);

  result = await request('/api/contact', { method: 'POST', body: JSON.stringify({ name: 'Test Visitor', email: 'visitor@example.com', subject: 'Design help', message: 'I would like help choosing a room colour.' }) });
  assert.equal(result.response.status, 201);
  result = await request('/api/admin/overview');
  assert.equal(result.response.status, 403);

  // An unsafe request without a matching CSRF token must be rejected.
  result = await fetch(`${base}/api/contact`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join('; ') }, body: JSON.stringify({}) });
  assert.equal(result.status, 403);

  db.prepare("UPDATE users SET role='admin' WHERE email=?").run('test@example.com');
  result = await request('/api/auth/logout', { method: 'POST', body: '{}' });
  assert.equal(result.response.status, 200);
  result = await request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'test@example.com', password: 'correct-horse-1' }) });
  assert.equal(result.response.status, 200);
  assert.equal(result.body.user.role, 'admin');
  result = await request('/api/admin/overview');
  assert.equal(result.response.status, 200);
  assert.equal(result.body.users, 1);

  result = await request('/api/admin/orders/1/status', { method: 'PATCH', body: JSON.stringify({ status: 'paid' }) });
  assert.equal(result.response.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.stockCommitted, true);
  result = await request('/api/products');
  assert.equal(result.body.products.find(product => product.id === 'paint1').stockQuantity, 96);
  result = await request('/api/admin/orders/1/status', { method: 'PATCH', body: JSON.stringify({ status: 'cancelled' }) });
  assert.equal(result.response.status, 200);
  result = await request('/api/products');
  assert.equal(result.body.products.find(product => product.id === 'paint1').stockQuantity, 100);

  result = await request('/api/admin/messages');
  assert.equal(result.response.status, 200);
  assert.equal(result.body.messages.length, 1);
  result = await request('/api/admin/messages/1/status', { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }) });
  assert.equal(result.response.status, 200);

  result = await request('/api/admin/products', { method: 'POST', body: JSON.stringify({ name: 'Premium roller', description: 'A sample roller product', category: 'tools', price: '799.00', stockQuantity: '12', emoji: '🧰' }) });
  assert.equal(result.response.status, 201, JSON.stringify(result.body));
  const newProductId = result.body.product.id;
  result = await request(`/api/admin/products/${newProductId}`, { method: 'PATCH', body: JSON.stringify({ price: 899, stockQuantity: 10 }) });
  assert.equal(result.response.status, 200);
  assert.equal(result.body.product.price, 899);
  assert.equal(result.body.product.stockQuantity, 10);

  // A mixed cart must not silently drop an inactive product during checkout.
  result = await request('/api/cart', { method: 'POST', body: JSON.stringify({ productId: newProductId, quantity: 2 }) });
  assert.equal(result.response.status, 201);
  result = await request(`/api/admin/products/${newProductId}`, { method: 'PATCH', body: JSON.stringify({ active: false }) });
  assert.equal(result.response.status, 200);
  result = await request('/api/orders', { method: 'POST', body: JSON.stringify({ shipping: { name: 'Test Customer', phone: '+91 9876543210', address: '12 Sample Street', city: 'Pune', state: 'Maharashtra', postalCode: '411001' } }) });
  assert.equal(result.response.status, 400);
  assert.match(result.body.error, /no longer available/i);
  result = await request('/api/cart');
  assert.equal(result.body.items.length, 1);
  assert.equal(result.body.items[0].available, false);

  result = await request('/server.js');
  assert.equal(result.response.status, 404);
  result = await request('/.env');
  assert.equal(result.response.status, 404);
  result = await request('/api/not-a-real-route');
  assert.equal(result.response.status, 404);
});


test('legacy products with unknown inventory migrate as out of stock', async t => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmh-migration-test-'));
  const dbFile = path.join(tempDir, 'legacy.sqlite');
  const Database = require('better-sqlite3');
  const legacy = new Database(dbFile);
  legacy.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE products (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, price_paise INTEGER NOT NULL, emoji TEXT NOT NULL DEFAULT '🏠', active INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, total_paise INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE contact_messages (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO products(id,name,description,category,price_paise,emoji,active) VALUES('legacy-paint','Legacy paint','Legacy product','paint',10000,'🎨',1);
  `);
  legacy.close();
  const { createDatabase } = require('../server');
  const migrated = createDatabase(dbFile);
  t.after(() => { migrated.close(); fs.rmSync(tempDir, { recursive: true, force: true }); });
  const product = migrated.prepare("SELECT stock_quantity,active FROM products WHERE id='legacy-paint'").get();
  assert.equal(product.stock_quantity, 0);
  assert.equal(product.active, 1);
  assert.equal(migrated.prepare("SELECT role FROM users LIMIT 1").columns()[0].name, 'role');
});
