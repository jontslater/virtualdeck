#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { importFromDirectory, importFromZip, materializePack } = require('./lib/se-widget/zip-import');
const { validateWidgetPack } = require('./lib/se-widget/validate');
const { applyFieldPlaceholders } = require('./lib/se-widget/placeholders');
const { buildWidgetHostHtml } = require('./lib/se-widget/host-html');
const { createSeWidgetService } = require('./lib/se-widget-service');

const sampleDir = path.join(__dirname, 'examples', 'se-widgets', 'sample-goal-bar');
const zipPath = path.join(__dirname, 'examples', 'se-widgets', 'vd-sample-goal-bar.zip');

if (!fs.existsSync(zipPath)) {
  execFileSync('node', [path.join(__dirname, 'scripts', 'build-sample-se-widget-zip.js')], {
    stdio: 'inherit',
  });
}

const fromDir = importFromDirectory(sampleDir);
assert.strictEqual(fromDir.ok, true, fromDir.errors && fromDir.errors.join('; '));
assert.ok(fromDir.pack.html.includes('goal-wrap'));
assert.ok(fromDir.pack.fields.goalType);

const nested = materializePack(
  [
    { path: 'pack/readme.txt', buffer: Buffer.from('hi') },
    { path: 'pack/sub/widget.html', buffer: Buffer.from(fromDir.pack.html) },
    { path: 'pack/sub/widget.css', buffer: Buffer.from(fromDir.pack.css) },
    { path: 'pack/sub/widget.js', buffer: Buffer.from(fromDir.pack.js) },
    { path: 'pack/sub/fields.json', buffer: Buffer.from(JSON.stringify(fromDir.pack.fields)) },
  ],
  'nested',
);
assert.strictEqual(nested.ok, true);

(async () => {
  const fromZip = await importFromZip(zipPath);
  assert.strictEqual(fromZip.ok, true);

  const valid = validateWidgetPack(fromDir.pack);
  assert.strictEqual(valid.ok, true);

  const substituted = applyFieldPlaceholders('color: {{barColor}};', { barColor: '#ff0000' });
  assert.strictEqual(substituted, 'color: #ff0000;');

  const html = buildWidgetHostHtml(fromDir.pack, { barColor: '#9146ff' }, 'test');
  assert.ok(html.includes('SE_API'));
  assert.ok(html.includes('Content-Security-Policy'));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-se-widget-'));
  const service = createSeWidgetService({
    userDataPath: tmp,
    bundledSampleDir: sampleDir,
    getEntitlements: () => ({ licensed: false }),
  });

  service.ensureSampleInstalled();
  const gate = service.canImportCustomZip();
  assert.strictEqual(gate.allowed, false);

  const licensed = createSeWidgetService({
    userDataPath: path.join(tmp, 'pro'),
    bundledSampleDir: sampleDir,
    getEntitlements: () => ({ licensed: true }),
  });
  licensed.ensureSampleInstalled();
  assert.strictEqual(licensed.canImportCustomZip().allowed, true);

  const imported = await licensed.importZipFile(zipPath);
  assert.strictEqual(imported.ok, true);

  const bad = await importFromZip(path.join(__dirname, 'package.json'));
  assert.strictEqual(bad.ok, false);

  console.log('✅ test-se-widget-import.js passed');
})().catch((err) => {
  console.error('❌ test-se-widget-import.js failed:', err);
  process.exit(1);
});