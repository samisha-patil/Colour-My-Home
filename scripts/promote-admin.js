'use strict';
require('dotenv').config();
const path = require('node:path');
const Database = require('better-sqlite3');
const email = String(process.argv[2] || '').trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: npm run promote-admin -- person@example.com');
  process.exit(1);
}
const dbPath = path.resolve(process.env.DB_FILE || './data/colormhome.sqlite');
const db = new Database(dbPath);
const result = db.prepare("UPDATE users SET role='admin' WHERE email=?").run(email);
db.close();
if (!result.changes) {
  console.error(`No account found for ${email}. Register the account first, then run this command.`);
  process.exit(1);
}
console.log(`Administrator access granted to ${email}. Sign out and sign in again to refresh the session.`);
