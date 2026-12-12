#!/usr/bin/env node
/**
 * Upgrade prompt component — markup, styles, wiring, copy, and stream/dismiss behavior.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = __dirname;
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public/styles.css'), 'utf8');
const upgradeJs = fs.readFileSync(path.join(root, 'public/upgrade-prompt.js'), 'utf8');
const licenseUi = fs.readFileSync(path.join(root, 'public/license-ui.js'), 'utf8');
const scriptJs = fs.readFileSync(path.join(root, 'public/script.js'), 'utf8');
const macrosUi = fs.readFileSync(path.join(root, 'public/macros-ui.js'), 'utf8');
const ravenSetup = fs.readFileSync(path.join(root, 'public/raven-setup-ui.js'), 'utf8');

assert.ok(html.includes('upgrade-prompt.js'), 'upgrade-prompt.js script tag');
assert.ok(html.indexOf('upgrade-prompt.js') < html.indexOf('license-ui.js'), 'upgrade loads before license-ui');
assert.ok(html.includes('id="vd-upgrade-button-cap-mount"'), 'button cap mount in index');
assert.ok(html.includes('id="vd-upgrade-macro-cap-mount"'), 'macro cap mount in index');
assert.ok(html.includes('id="vd-upgrade-ai-mount"'), 'AI panel mount');
assert.ok(html.includes('id="vd-upgrade-raven-mount"'), 'Raven preferences mount');

assert.ok(css.includes('.vd-upgrade-prompt'), 'upgrade prompt styles');
assert.ok(css.includes('.vd-upgrade-toast-host'), 'toast host styles');

assert.ok(upgradeJs.includes('vdUpgradePrompt'), 'exports vdUpgradePrompt');
assert.ok(upgradeJs.includes('isStreamLive'), 'stream-live guard');
assert.ok(upgradeJs.includes('sessionStorage'), 'session dismiss');
assert.ok(upgradeJs.includes('https://virtualdeck.app/help/ai-api-key'), 'AI API key help URL');
assert.ok(upgradeJs.includes('Want more buttons?'), 'button cap headline');
assert.ok(upgradeJs.includes('Want more macros?'), 'macro cap headline');

assert.ok(licenseUi.includes('vdUpgradePrompt.showLicenseUpsell'), 'license-ui uses upgrade prompts');
assert.ok(licenseUi.includes('refreshUpgradeBanners'), 'license-ui syncs banners');

assert.ok(scriptJs.includes("showUpsell(null, 'buttonBlocked')"), 'add button uses upgrade preset');
assert.ok(scriptJs.includes("showUpsell(null, 'macroBlocked')"), 'add macro uses upgrade preset');
assert.ok(scriptJs.includes('vd-upgrade-ai-mount'), 'AI panel inline prompt');
assert.ok(scriptJs.includes("showUpsell(null, 'ravenPro')"), 'Raven start gated with prompt');
assert.ok(!scriptJs.includes('ai-license-upsell'), 'legacy AI upsell div removed');

assert.ok(macrosUi.includes('syncMacroCapBanner'), 'macro manager syncs cap banner');
assert.ok(macrosUi.includes("'macroLocked'"), 'locked macro preset');

assert.ok(ravenSetup.includes('vd-upgrade-raven-mount'), 'Raven prefs show Pro prompt');

// Sandbox: dismiss + stream-live suppress toast
const sandbox = {
  window: {},
  document: {
    body: { appendChild() {} },
    getElementById: () => null,
    querySelector: () => null,
  },
  sessionStorage: {
    _data: {},
    getItem(k) {
      return this._data[k] || null;
    },
    setItem(k, v) {
      this._data[k] = String(v);
    },
  },
};
sandbox.window = sandbox;
sandbox.global = sandbox;
vm.runInNewContext(upgradeJs, sandbox);
assert.ok(sandbox.window.vdUpgradePrompt, 'module loads in vm');

sandbox.window.electronAPI = {
  isStreamLive: async () => true,
};
assert.strictEqual(sandbox.window.vdUpgradePrompt.isDismissed('x'), false);
sandbox.window.vdUpgradePrompt.dismissForSession('x');
assert.strictEqual(sandbox.window.vdUpgradePrompt.isDismissed('x'), true);

(async () => {
  const live = await sandbox.window.vdUpgradePrompt.isStreamLive();
  assert.strictEqual(live, true);
  // verify render skips when live via showToast
  let toastCreated = false;
  sandbox.document.getElementById = (id) => {
    if (id === 'vd-upgrade-toast-host') {
      return { appendChild() { toastCreated = true; } };
    }
    return null;
  };
  await sandbox.window.vdUpgradePrompt.showToast({
    id: 'test-live',
    headline: 'Test',
    benefit: 'Hidden while live',
  });
  assert.strictEqual(toastCreated, false, 'no toast while stream is live');
})().then(
  () => {
    console.log('✅ test-upgrade-prompt.js passed');
  },
  (err) => {
    console.error(err);
    process.exit(1);
  },
);