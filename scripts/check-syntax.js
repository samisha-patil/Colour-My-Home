'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const targets = [path.join(root, 'server.js'), ...walk(path.join(root, 'public', 'js')), ...walk(path.join(root, 'scripts')).filter(file => file !== __filename), ...walk(path.join(root, 'test'))].filter(file => file.endsWith('.js'));
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => item.isDirectory() ? walk(path.join(dir, item.name)) : [path.join(dir, item.name)]);
}
const failures = [];
for (const file of targets) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) failures.push(`${path.relative(root, file)}\n${result.stderr || result.stdout}`);
}
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
console.log(`Syntax checks passed for ${targets.length} JavaScript files.`);
