#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'package.json');
let text = fs.readFileSync(file, 'utf8');
if (!text.includes('<<<<<<<')) {
  console.log('No conflict markers in package.json');
  process.exit(0);
}
const tests = new Set();
for (const m of text.matchAll(/node (test-[\w-]+\.js)/g)) {
  tests.add(m[1]);
}
const ordered = [...tests].sort((a, b) => a.localeCompare(b));
const coreOrder = fs
  .readdirSync(path.join(__dirname, '..'))
  .filter((f) => f.startsWith('test-') && f.endsWith('.js'))
  .sort();
const finalList = coreOrder.filter((f) => tests.has(f));
const testLine = finalList.map((f) => `node ${f}`).join(' && ');
text = text.replace(
  /<<<<<<< HEAD[\s\S]*?>>>>>>> [^\n]+\n/,
  `    "test": "${testLine}",\n`,
);
fs.writeFileSync(file, text);
console.log(`Resolved package.json test script (${finalList.length} tests)`);