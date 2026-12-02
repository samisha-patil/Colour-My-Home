'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'public');
const errors = [];
const files = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => item.isDirectory() ? files(path.join(dir, item.name)) : [path.join(dir, item.name)]);
const pages = files(publicDir).filter(file => file.endsWith('.html'));
const scripts = files(path.join(publicDir, 'js')).filter(file => file.endsWith('.js'));
for (const file of pages) {
  const source = fs.readFileSync(file, 'utf8');
  const rel = path.relative(publicDir, file);
  if (!/<title>[^<]+<\/title>/i.test(source)) errors.push(`${rel}: missing page title`);
  const ids = [...source.matchAll(/\bid=["']([^"']+)["']/gi)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length) errors.push(`${rel}: duplicate id(s): ${[...new Set(duplicates)].join(', ')}`);
  for (const form of source.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)) {
    for (const control of form[1].matchAll(/<(input|select|textarea)\b([^>]*)>/gi)) {
      const attrs = control[2];
      const type = (attrs.match(/\btype=[\"']([^\"']+)[\"']/i) || [])[1] || '';
      if (!['file', 'submit', 'button', 'reset'].includes(type) && !/\bname=[\"'][^\"']+[\"']/i.test(attrs)) {
        errors.push(`${rel}: ${control[1]} inside a form is missing a name attribute`);
      }
    }
  }
  const refs = [
    ...[...source.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => match[1]),
    ...[...source.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["']/gi)].map(match => match[1]),
    ...[...source.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi)].map(match => match[1])
  ];
  for (const ref of refs) {
    if (/^(?:https?:|mailto:|tel:|#|data:|javascript:|\/\/)/i.test(ref)) continue;
    const target = path.resolve(path.dirname(file), decodeURIComponent(ref.split(/[?#]/, 1)[0]));
    if (!target.startsWith(publicDir + path.sep) && target !== publicDir) errors.push(`${rel}: reference escapes public directory: ${ref}`);
    else if (!fs.existsSync(target)) errors.push(`${rel}: missing local reference ${ref}`);
  }
}
for (const file of scripts) {
  const source = fs.readFileSync(file, 'utf8');
  try { new vm.Script(source, { filename: path.relative(root, file) }); }
  catch (error) { errors.push(`${path.relative(root, file)}: JavaScript parse error: ${error.message}`); }
  if (/\blocalStorage\b|cmh_token/.test(source)) errors.push(`${path.relative(root, file)}: browser auth token should not be stored in localStorage`);
}
if (fs.existsSync(path.join(publicDir, '.env')) || fs.existsSync(path.join(publicDir, 'server.js')) || fs.existsSync(path.join(publicDir, 'package.json'))) {
  errors.push('Sensitive server/configuration file found inside public web root');
}
const style = fs.readFileSync(path.join(publicDir, 'css/style.css'), 'utf8');
if (/@import\s+url\(['"]https?:/i.test(style)) errors.push('Remote stylesheet import found; check Content Security Policy and privacy settings');
if (errors.length) {
  console.error(`Static verification failed (${errors.length} issue(s)):`);
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}
console.log(`Static verification passed: ${pages.length} HTML pages, ${scripts.length} browser scripts, all local page/assets links resolve, no duplicate IDs, no localStorage auth, and no server files in public/.`);
