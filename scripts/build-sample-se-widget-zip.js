#!/usr/bin/env node
/**
 * Build the bundled sample StreamElements-style widget zip for tests/demos.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const sampleDir = path.join(root, 'examples', 'se-widgets', 'sample-goal-bar');
const outDir = path.join(root, 'examples', 'se-widgets');
const outZip = path.join(outDir, 'vd-sample-goal-bar.zip');

if (!fs.existsSync(sampleDir)) {
  console.error('Sample dir missing:', sampleDir);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
execFileSync(
  'zip',
  ['-j', outZip, 'widget.html', 'widget.css', 'widget.js', 'fields.json'],
  { cwd: sampleDir, stdio: 'inherit' },
);
console.log('Wrote', outZip);