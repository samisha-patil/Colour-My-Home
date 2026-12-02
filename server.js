'use strict';

require('dotenv').config();
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');

const COOKIE_NAME = 'cmh_session';
const CSRF_COOKIE = 'cmh_csrf';
const ISSUER = 'colormyhome';
const SAMPLE_PRODUCTS = [
  ['paint1', 'Everyday interior wall paint', '1 litre · water-based interior wall paint sample', 'paint', 49900, '🎨', 100],
  ['brush1', 'Paint brush set', 'Set of 5 assorted brushes', 'tools', 24900, '🖌️', 50],
  ['craft1', 'DIY craft paper kit', 'Assorted colour paper pack', 'craft', 19900, '✂️', 80],
  ['roller1', 'Roller starter kit', 'Paint roller, tray and handle', 'tools', 39900, '🧰', 40],
  ['tape1', 'Masking tape', 'Low-tack painter masking tape roll', 'tools', 9900, '📏', 100],
  ['primer1', 'Wall primer sample', '1 litre · interior wall primer sample', 'paint', 29900, '🪣', 60]
];

function createDatabase(dbFile) {
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  const db = new Database(dbFile);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','admin')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      price_paise INTEGER NOT NULL CHECK(price_paise >= 0),
      emoji TEXT NOT NULL DEFAULT '🏠',
      stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK(stock_quantity >= 0),
      active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 99),
      UNIQUE(user_id, product_id)
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      total_paise INTEGER NOT NULL CHECK(total_paise >= 0),
      status TEXT NOT NULL DEFAULT 'awaiting_payment',
      payment_status TEXT NOT NULL DEFAULT 'not_configured',
      stock_committed INTEGER NOT NULL DEFAULT 0 CHECK(stock_committed IN (0,1)),
      shipping_name TEXT NOT NULL,
      shipping_phone TEXT NOT NULL,
      address_line TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      unit_price_paise INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 99)
    );
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS paint_ideas (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      colors_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Small, additive migrations keep databases created by earlier prototypes usable.
  const hasColumn = (table, column) => db.prepare(`PRAGMA table_info(${table})`).all().some(row => row.name === column);
  const addColumn = (table, column, sql) => { if (!hasColumn(table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${sql}`); };
  addColumn('users', 'role', "TEXT NOT NULL DEFAULT 'customer'");
  // Legacy inventory is unknown: default it to zero rather than inventing sellable stock.
  addColumn('products', 'stock_quantity', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('orders', 'payment_status', "TEXT NOT NULL DEFAULT 'not_configured'");
  addColumn('orders', 'stock_committed', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('orders', 'shipping_name', "TEXT NOT NULL DEFAULT ''");
  addColumn('orders', 'shipping_phone', "TEXT NOT NULL DEFAULT ''");
  addColumn('orders', 'address_line', "TEXT NOT NULL DEFAULT ''");
  addColumn('orders', 'city', "TEXT NOT NULL DEFAULT ''");
  addColumn('orders', 'state', "TEXT NOT NULL DEFAULT ''");
  addColumn('orders', 'postal_code', "TEXT NOT NULL DEFAULT ''");
  addColumn('contact_messages', 'status', "TEXT NOT NULL DEFAULT 'new'");

  const insertProduct = db.prepare(`INSERT OR IGNORE INTO products
    (id,name,description,category,price_paise,emoji,stock_quantity) VALUES (?,?,?,?,?,?,?)`);
  for (const product of SAMPLE_PRODUCTS) insertProduct.run(...product);
  return db;
}

function createApp(options = {}) {
  const db = options.db || createDatabase(options.dbFile || path.resolve(process.env.DB_FILE || './data/colormhome.sqlite'));
  const configuredSecret = options.jwtSecret || process.env.JWT_SECRET || '';
  if (process.env.NODE_ENV === 'production' && configuredSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters in production.');
  const secret = configuredSecret || 'local-development-secret-change-this-123456789';
  if (secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
  if (!configuredSecret && process.env.NODE_ENV !== 'test') console.warn('Development only: set JWT_SECRET in .env before deployment.');
  const secureCookies = options.secureCookies ?? (process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production');
  const publicDir = options.publicDir || path.join(__dirname, 'public');
  const app = express();
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many sign-in attempts. Please try again later.' } });
  const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 240, standardHeaders: true, legacyHeaders: false });
  const contactLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });

  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'"], fontSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"], baseUri: ["'self'"], frameAncestors: ["'none'"]
    } },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
  }));
  app.use(express.json({ limit: '32kb', strict: true }));
  app.use('/api', apiLimiter);

  const cookieOptions = (httpOnly, maxAge) => ({
    httpOnly, secure: secureCookies, sameSite: 'lax', path: '/', maxAge
  });
  const readCookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(part => {
    const index = part.indexOf('=');
    if (index < 0) return ['', ''];
    const key = part.slice(0, index).trim();
    let value = part.slice(index + 1).trim();
    try { value = decodeURIComponent(value); } catch { value = ''; }
    return [key, value];
  }).filter(([key]) => key));
  const issueCsrf = (req, res, next) => {
    const cookies = readCookies(req);
    let token = cookies[CSRF_COOKIE];
    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      token = crypto.randomBytes(32).toString('hex');
      res.cookie(CSRF_COOKIE, token, cookieOptions(false, 7 * 24 * 60 * 60 * 1000));
    }
    req.csrfToken = token;
    next();
  };
  const requireCsrf = (req, res, next) => {
    const cookieToken = readCookies(req)[CSRF_COOKIE] || '';
    const headerToken = String(req.get('x-csrf-token') || '');
    const validFormat = /^[a-f0-9]{64}$/.test(cookieToken) && /^[a-f0-9]{64}$/.test(headerToken);
    if (!validFormat || !crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))) {
      return res.status(403).json({ error: 'Security token expired. Refresh the page and try again.' });
    }
    next();
  };
  app.get('/api/csrf', issueCsrf, (req, res) => res.json({ csrfToken: req.csrfToken }));
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return requireCsrf(req, res, next);
    next();
  });

  const signSession = user => jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '7d', issuer: ISSUER, audience: 'colormyhome-web' });
  const setSession = (res, user) => res.cookie(COOKIE_NAME, signSession(user), cookieOptions(true, 7 * 24 * 60 * 60 * 1000));
  const clearSession = res => res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: secureCookies, sameSite: 'lax', path: '/' });
  function auth(req, res, next) {
    const token = readCookies(req)[COOKIE_NAME];
    if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
    try {
      const payload = jwt.verify(token, secret, { issuer: ISSUER, audience: 'colormyhome-web' });
      const user = db.prepare('SELECT id,name,email,role FROM users WHERE id=?').get(payload.sub);
      if (!user) return res.status(401).json({ error: 'Your session is no longer valid. Please sign in again.' });
      req.user = user;
      next();
    } catch {
      clearSession(res);
      return res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    }
  }
  const admin = (req, res, next) => req.user?.role === 'admin' ? next() : res.status(403).json({ error: 'Administrator access is required.' });
  const emailValid = value => typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  const cleanText = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
  const safeProduct = row => ({
    id: row.id, name: row.name, description: row.description, category: row.category,
    price: row.price_paise / 100, pricePaise: row.price_paise, emoji: row.emoji,
    stockQuantity: row.stock_quantity, inStock: row.stock_quantity > 0, active: row.active
  });
  const logAdmin = (actor, action, entityType, entityId, details = {}) => db.prepare(
    'INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,details_json) VALUES(?,?,?,?,?)'
  ).run(actor.id, action, entityType, String(entityId ?? ''), JSON.stringify(details));

  app.get('/api/health', (req, res) => res.json({ status: 'ok', app: 'ColorMyHome', version: '2.0.0', database: 'connected' }));

  app.post('/api/auth/register', authLimiter, async (req, res, next) => {
    try {
      const name = cleanText(req.body?.name, 80);
      const email = cleanText(req.body?.email, 254).toLowerCase();
      const password = req.body?.password;
      if (name.length < 2 || !emailValid(email) || typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ error: 'Enter your name, a valid email and a password of 10–72 characters.' });
      }
      const passwordHash = await bcrypt.hash(password, 12);
      const result = db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)').run(name, email, passwordHash);
      const user = { id: Number(result.lastInsertRowid), name, email, role: 'customer' };
      setSession(res, user);
      res.status(201).json({ user });
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'An account with this email already exists.' });
      next(error);
    }
  });

  app.post('/api/auth/login', authLimiter, async (req, res, next) => {
    try {
      const email = cleanText(req.body?.email, 254).toLowerCase();
      const password = req.body?.password;
      const row = db.prepare('SELECT id,name,email,password_hash,role FROM users WHERE email=?').get(email);
      const ok = row && typeof password === 'string' && await bcrypt.compare(password, row.password_hash);
      if (!ok) return res.status(401).json({ error: 'Invalid email or password.' });
      const user = { id: row.id, name: row.name, email: row.email, role: row.role };
      setSession(res, user);
      res.json({ user });
    } catch (error) { next(error); }
  });
  app.post('/api/auth/logout', (req, res) => { clearSession(res); res.json({ message: 'You have been signed out.' }); });
  app.get('/api/auth/me', auth, (req, res) => res.json({ user: req.user }));

  app.get('/api/products', (req, res) => {
    const query = cleanText(String(req.query.q || ''), 80).toLowerCase();
    const category = cleanText(String(req.query.category || 'all'), 30);
    let rows = db.prepare('SELECT * FROM products WHERE active=1 ORDER BY name').all();
    rows = rows.filter(product => (!query || `${product.name} ${product.description}`.toLowerCase().includes(query)) && (category === 'all' || product.category === category));
    res.json({ products: rows.map(safeProduct) });
  });

  app.get('/api/cart', auth, (req, res) => {
    const rows = db.prepare(`SELECT p.id product_id,p.name,p.price_paise,p.emoji,p.stock_quantity,p.active,c.quantity
      FROM cart_items c JOIN products p ON p.id=c.product_id WHERE c.user_id=? ORDER BY p.name`).all(req.user.id);
    const items = rows.map(row => ({ ...row, price: row.price_paise / 100, subtotal: row.price_paise * row.quantity / 100, available: row.active === 1 && row.stock_quantity >= row.quantity }));
    const totalPaise = rows.reduce((total, row) => total + row.price_paise * row.quantity, 0);
    res.json({ items, total: totalPaise / 100, totalPaise });
  });
  app.post('/api/cart', auth, (req, res) => {
    const productId = cleanText(req.body?.productId, 80);
    const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);
    const product = db.prepare('SELECT id,stock_quantity FROM products WHERE id=? AND active=1').get(productId);
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return res.status(400).json({ error: 'Choose a valid product and quantity (1–99).' });
    const existing = db.prepare('SELECT quantity FROM cart_items WHERE user_id=? AND product_id=?').get(req.user.id, productId);
    if ((existing?.quantity || 0) + quantity > 99) return res.status(400).json({ error: 'Maximum quantity per product is 99.' });
    if ((existing?.quantity || 0) + quantity > product.stock_quantity) return res.status(409).json({ error: 'There is not enough stock for that quantity.' });
    db.prepare(`INSERT INTO cart_items(user_id,product_id,quantity) VALUES(?,?,?)
      ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=quantity+excluded.quantity`).run(req.user.id, productId, quantity);
    res.status(201).json({ message: 'Added to cart.' });
  });
  app.patch('/api/cart/:productId', auth, (req, res) => {
    const quantity = Number(req.body?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return res.status(400).json({ error: 'Quantity must be between 1 and 99.' });
    const current = db.prepare(`SELECT c.quantity,p.stock_quantity,p.active FROM cart_items c
      JOIN products p ON p.id=c.product_id WHERE c.user_id=? AND c.product_id=?`).get(req.user.id, req.params.productId);
    if (!current) return res.status(404).json({ error: 'Cart item not found.' });
    // Allow customers to reduce/remove an unavailable item, but never increase it beyond active stock.
    if (quantity > current.quantity && (current.active !== 1 || quantity > current.stock_quantity)) return res.status(409).json({ error: 'Requested quantity is not available.' });
    db.prepare('UPDATE cart_items SET quantity=? WHERE user_id=? AND product_id=?').run(quantity, req.user.id, req.params.productId);
    res.json({ updated: true });
  });
  app.delete('/api/cart/:productId', auth, (req, res) => {
    db.prepare('DELETE FROM cart_items WHERE user_id=? AND product_id=?').run(req.user.id, req.params.productId);
    res.status(204).end();
  });

  app.post('/api/orders', auth, (req, res) => {
    const shipping = req.body?.shipping || {};
    const fields = {
      name: cleanText(shipping.name, 80), phone: cleanText(shipping.phone, 20),
      address: cleanText(shipping.address, 220), city: cleanText(shipping.city, 80),
      state: cleanText(shipping.state, 80), postalCode: cleanText(shipping.postalCode, 12)
    };
    if (fields.name.length < 2 || !/^[+0-9 ()-]{8,20}$/.test(fields.phone) || fields.address.length < 5 || fields.city.length < 2 || fields.state.length < 2 || !/^[A-Za-z0-9 -]{4,12}$/.test(fields.postalCode)) {
      return res.status(400).json({ error: 'Enter a valid delivery name, phone, address, city, state and postal code.' });
    }
    try {
      const order = db.transaction(() => {
        const items = db.prepare(`SELECT p.id,p.name,p.price_paise,p.stock_quantity,p.active,c.quantity
          FROM cart_items c JOIN products p ON p.id=c.product_id WHERE c.user_id=?`).all(req.user.id);
        if (!items.length) throw new Error('Your cart is empty.');
        if (items.some(item => item.active !== 1)) throw new Error('One or more cart products are no longer available. Remove them and try again.');
        if (items.some(item => item.quantity > item.stock_quantity)) throw new Error('One or more products no longer have enough stock. Update your cart and try again.');
        const totalPaise = items.reduce((sum, item) => sum + item.price_paise * item.quantity, 0);
        const info = db.prepare(`INSERT INTO orders(user_id,total_paise,status,payment_status,shipping_name,shipping_phone,address_line,city,state,postal_code)
          VALUES(?,?,'awaiting_payment','not_configured',?,?,?,?,?,?)`).run(req.user.id, totalPaise, fields.name, fields.phone, fields.address, fields.city, fields.state, fields.postalCode);
        const addItem = db.prepare('INSERT INTO order_items(order_id,product_id,product_name,unit_price_paise,quantity) VALUES(?,?,?,?,?)');
        for (const item of items) addItem.run(info.lastInsertRowid, item.id, item.name, item.price_paise, item.quantity);
        db.prepare('DELETE FROM cart_items WHERE user_id=?').run(req.user.id);
        return { id: Number(info.lastInsertRowid), total: totalPaise / 100, totalPaise, status: 'awaiting_payment', paymentStatus: 'not_configured' };
      })();
      res.status(201).json({ order, message: 'Order request created. Payment has not been collected.' });
    } catch (error) { res.status(400).json({ error: error.message || 'Unable to create order.' }); }
  });
  app.get('/api/orders', auth, (req, res) => {
    const orders = db.prepare('SELECT id,total_paise,status,payment_status,created_at,shipping_name,shipping_phone,address_line,city,state,postal_code FROM orders WHERE user_id=? ORDER BY id DESC').all(req.user.id);
    const getItems = db.prepare('SELECT product_name,unit_price_paise,quantity FROM order_items WHERE order_id=?');
    res.json({ orders: orders.map(order => ({ ...order, total: order.total_paise / 100,
      items: getItems.all(order.id).map(item => ({ ...item, unitPrice: item.unit_price_paise / 100 })) })) });
  });

  app.post('/api/contact', contactLimiter, (req, res) => {
    const name = cleanText(req.body?.name, 80), email = cleanText(req.body?.email, 254).toLowerCase();
    const subject = cleanText(req.body?.subject, 120), message = cleanText(req.body?.message, 5000);
    if (name.length < 2 || !emailValid(email) || subject.length < 3 || message.length < 10) return res.status(400).json({ error: 'Please complete all fields with valid information.' });
    db.prepare('INSERT INTO contact_messages(name,email,subject,message) VALUES(?,?,?,?)').run(name, email, subject, message);
    res.status(201).json({ message: 'Thanks. Your message has been received.' });
  });

  app.get('/api/paint-ideas', auth, (req, res) => {
    const ideas = db.prepare('SELECT id,title,colors_json,created_at FROM paint_ideas WHERE user_id=? ORDER BY id DESC').all(req.user.id);
    res.json({ ideas: ideas.map(idea => ({ id: idea.id, title: idea.title, colors: JSON.parse(idea.colors_json), createdAt: idea.created_at })) });
  });
  app.post('/api/paint-ideas', auth, (req, res) => {
    const title = cleanText(req.body?.title, 100), colors = req.body?.colors;
    if (title.length < 1 || !Array.isArray(colors) || colors.length < 1 || colors.length > 12 || !colors.every(color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color))) {
      return res.status(400).json({ error: 'Provide a title and 1–12 valid hex colours.' });
    }
    const result = db.prepare('INSERT INTO paint_ideas(user_id,title,colors_json) VALUES(?,?,?)').run(req.user.id, title, JSON.stringify(colors));
    res.status(201).json({ id: Number(result.lastInsertRowid), message: 'Paint idea saved.' });
  });
  app.delete('/api/paint-ideas/:id', auth, (req, res) => {
    const result = db.prepare('DELETE FROM paint_ideas WHERE id=? AND user_id=?').run(Number(req.params.id), req.user.id);
    if (!result.changes) return res.status(404).json({ error: 'Saved idea not found.' });
    res.status(204).end();
  });

  // Admin tools: accounts must be explicitly promoted via scripts/promote-admin.js.
  app.get('/api/admin/overview', auth, admin, (req, res) => {
    const count = table => db.prepare(`SELECT COUNT(*) count FROM ${table}`).get().count;
    const revenue = db.prepare("SELECT COALESCE(SUM(total_paise),0) total FROM orders WHERE status IN ('paid','processing','shipped','delivered')").get().total;
    res.json({ users: count('users'), products: count('products'), orders: count('orders'), openMessages: db.prepare("SELECT COUNT(*) count FROM contact_messages WHERE status='new'").get().count, recognizedRevenue: revenue / 100 });
  });
  app.get('/api/admin/products', auth, admin, (req, res) => res.json({ products: db.prepare('SELECT * FROM products ORDER BY name').all().map(safeProduct) }));
  app.post('/api/admin/products', auth, admin, (req, res) => {
    const name = cleanText(req.body?.name, 100), description = cleanText(req.body?.description, 500), category = cleanText(req.body?.category, 30);
    const price = Number(req.body?.price), stock = Number(req.body?.stockQuantity), emoji = cleanText(req.body?.emoji || '🏠', 8);
    if (name.length < 2 || description.length < 3 || !/^[a-z][a-z0-9_-]{1,29}$/.test(category) || !Number.isFinite(price) || price < 0 || price > 10000000 || !Number.isInteger(stock) || stock < 0 || stock > 1000000) return res.status(400).json({ error: 'Check the product name, description, category, price and stock quantity.' });
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO products(id,name,description,category,price_paise,emoji,stock_quantity) VALUES(?,?,?,?,?,?,?)').run(id, name, description, category, Math.round(price * 100), emoji, stock);
    logAdmin(req.user, 'product.created', 'product', id, { name });
    res.status(201).json({ product: safeProduct(db.prepare('SELECT * FROM products WHERE id=?').get(id)) });
  });
  app.patch('/api/admin/products/:id', auth, admin, (req, res) => {
    const current = db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
    if (!current) return res.status(404).json({ error: 'Product not found.' });
    const name = req.body?.name === undefined ? current.name : cleanText(req.body.name, 100);
    const description = req.body?.description === undefined ? current.description : cleanText(req.body.description, 500);
    const category = req.body?.category === undefined ? current.category : cleanText(req.body.category, 30);
    const price = req.body?.price === undefined ? current.price_paise / 100 : Number(req.body.price);
    const stock = req.body?.stockQuantity === undefined ? current.stock_quantity : Number(req.body.stockQuantity);
    if (req.body?.active !== undefined && typeof req.body.active !== 'boolean') return res.status(400).json({ error: 'Product active must be true or false.' });
    const active = req.body?.active === undefined ? current.active : (req.body.active ? 1 : 0);
    if (name.length < 2 || description.length < 3 || !/^[a-z][a-z0-9_-]{1,29}$/.test(category) || !Number.isFinite(price) || price < 0 || price > 10000000 || !Number.isInteger(stock) || stock < 0 || stock > 1000000) return res.status(400).json({ error: 'Invalid product update.' });
    db.prepare('UPDATE products SET name=?,description=?,category=?,price_paise=?,stock_quantity=?,active=? WHERE id=?').run(name, description, category, Math.round(price * 100), stock, active, current.id);
    logAdmin(req.user, 'product.updated', 'product', current.id, { name, stock, active });
    res.json({ product: safeProduct(db.prepare('SELECT * FROM products WHERE id=?').get(current.id)) });
  });
  app.get('/api/admin/orders', auth, admin, (req, res) => {
    const orders = db.prepare(`SELECT o.*,u.name customer_name,u.email customer_email FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC LIMIT 200`).all();
    res.json({ orders: orders.map(order => ({ ...order, total: order.total_paise / 100 })) });
  });
  app.patch('/api/admin/orders/:id/status', auth, admin, (req, res) => {
    const allowed = new Set(['awaiting_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled']);
    const status = cleanText(req.body?.status, 30);
    if (!allowed.has(status)) return res.status(400).json({ error: 'Unsupported order status.' });
    try {
      const update = db.transaction(() => {
        const order = db.prepare('SELECT id,status,stock_committed FROM orders WHERE id=?').get(Number(req.params.id));
        if (!order) return null;
        if (order.status === status) return { id: order.id, status, paymentStatus: status === 'awaiting_payment' ? 'not_configured' : status === 'cancelled' ? 'cancelled' : 'manually_verified', stockCommitted: Boolean(order.stock_committed) };
        const transitions = {
          awaiting_payment: ['paid', 'cancelled'], paid: ['processing', 'cancelled'],
          processing: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: ['paid']
        };
        if (!transitions[order.status]?.includes(status)) throw new Error(`Cannot move an order from ${order.status} to ${status}.`);
        const items = db.prepare('SELECT product_id,quantity FROM order_items WHERE order_id=?').all(order.id);
        const shouldCommitStock = ['paid', 'processing', 'shipped', 'delivered'].includes(status);
        if (shouldCommitStock && !order.stock_committed) {
          for (const item of items) {
            const stock = db.prepare('SELECT stock_quantity FROM products WHERE id=?').get(item.product_id);
            if (!stock || stock.stock_quantity < item.quantity) throw new Error('Not enough stock to confirm this order. Update inventory first.');
          }
          const decrement = db.prepare('UPDATE products SET stock_quantity=stock_quantity-? WHERE id=?');
          for (const item of items) decrement.run(item.quantity, item.product_id);
        } else if (status === 'cancelled' && order.stock_committed) {
          const restock = db.prepare('UPDATE products SET stock_quantity=stock_quantity+? WHERE id=?');
          for (const item of items) restock.run(item.quantity, item.product_id);
        }
        const committed = shouldCommitStock ? 1 : status === 'cancelled' ? 0 : order.stock_committed;
        const paymentStatus = status === 'awaiting_payment' ? 'not_configured' : status === 'cancelled' ? 'cancelled' : 'manually_verified';
        db.prepare('UPDATE orders SET status=?,payment_status=?,stock_committed=? WHERE id=?').run(status, paymentStatus, committed, order.id);
        return { id: order.id, status, paymentStatus, stockCommitted: Boolean(committed) };
      });
      const result = update();
      if (!result) return res.status(404).json({ error: 'Order not found.' });
      logAdmin(req.user, 'order.status.updated', 'order', req.params.id, { status });
      res.json({ updated: true, ...result, note: 'Manual order status only; verify payment independently. No payment provider is connected.' });
    } catch (error) { res.status(409).json({ error: error.message || 'Unable to update order.' }); }
  });
  app.get('/api/admin/messages', auth, admin, (req, res) => {
    res.json({ messages: db.prepare('SELECT id,name,email,subject,message,status,created_at FROM contact_messages ORDER BY id DESC LIMIT 200').all() });
  });
  app.patch('/api/admin/messages/:id/status', auth, admin, (req, res) => {
    const status = cleanText(req.body?.status, 20);
    if (!['new', 'read', 'resolved'].includes(status)) return res.status(400).json({ error: 'Unsupported message status.' });
    const result = db.prepare('UPDATE contact_messages SET status=? WHERE id=?').run(status, Number(req.params.id));
    if (!result.changes) return res.status(404).json({ error: 'Message not found.' });
    logAdmin(req.user, 'contact.status.updated', 'contact_message', req.params.id, { status });
    res.json({ updated: true });
  });

  // Serve only public files; source, environment files and the SQLite database are outside this directory.
  app.use(express.static(publicDir, { dotfiles: 'deny', index: 'index.html', extensions: ['html'], maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
  app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  app.use((req, res) => res.status(404).sendFile(path.join(publicDir, '404.html'), error => { if (error) res.status(404).type('text').send('Page not found.'); }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON request body.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large.' });
    console.error(error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  return { app, db };
}

if (require.main === module) {
  const { app, db } = createApp();
  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, () => console.log(`ColorMyHome v2 running at http://localhost:${port}`));
  const shutdown = () => server.close(() => { db.close(); process.exit(0); });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createApp, createDatabase, SAMPLE_PRODUCTS };
