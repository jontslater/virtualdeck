'use strict';

const assert = require('assert');
const fs = require('fs');
const { EventEmitter } = require('events');
const { createAppUpdater } = require('./lib/app-updater');
const feed = require('./lib/veedries-update-feed');

const rel = (tag, asset = 'veedries.yml', extra = {}) => ({ tag_name: tag, assets: [{ name: asset }], ...extra });
const releases = [
  rel('v9.0.0', 'latest.yml'),
  rel('v9.0.0-veedries.1'),
  rel('veedries-v2.0.0', 'veedries.yml', { draft: true }),
  rel('veedries-v1.9.0', 'latest.yml'),
  rel('veedries-v1.3.9'),
  rel('veedries-v1.3.10'),
];
assert.strictEqual(feed.pickVeedriesRelease(releases).tag_name, 'veedries-v1.3.10');
assert.strictEqual(feed.pickVeedriesRelease([rel('v1.0.0', 'latest.yml')]), null);

const exe = 'VirtualDeck-Setup-1.3.10-VeedriesEdition.exe';
const yml = (file) => `version: 1.3.10\nfiles:\n  - url: ${file}\n    sha512: abc\npath: ${file}\nsha512: abc\n`;

function provider(list, body) {
  const urls = [];
  const executor = {
    request: async (opts) => {
      urls.push(`${opts.hostname}${opts.path}`);
      return opts.path.includes('/repos/') ? JSON.stringify(list) : body;
    },
  };
  const Provider = feed.createVeedriesProviderClass();
  return { urls, p: new Provider({}, {}, { executor, platform: 'win32' }) };
}

(async () => {
  const { urls, p } = provider(releases, yml(exe));
  const info = await p.getLatestVersion();
  assert.strictEqual(info.version, '1.3.10');
  assert.ok(urls[1].endsWith('/releases/download/veedries-v1.3.10/veedries.yml'));
  const file = p.resolveFiles(info)[0].url;
  assert.ok(file.href.endsWith(`/veedries-v1.3.10/${exe}`));
  assert.ok(p.getBlockMapFiles(file, '1.3.9', '1.3.10')[0].href.includes('veedries-v1.3.9/'));

  await assert.rejects(provider(releases, yml('VirtualDeck-Setup-1.3.10.exe')).p.getLatestVersion());
  await assert.rejects(provider([], '').p.getLatestVersion(), /No published versions/);

  const auto = new EventEmitter();
  let installed = 0;
  Object.assign(auto, {
    setFeedURL(o) { auto.feed = o; },
    checkForUpdates: async () => ({}),
    quitAndInstall: () => { installed += 1; },
  });
  feed.configureVeedriesUpdater(auto);
  assert.strictEqual(auto.feed.provider, 'custom');
  assert.strictEqual(auto.allowDowngrade, false);
  assert.strictEqual(auto.autoDownload, true);

  const dialogs = [];
  const sent = [];
  const updater = createAppUpdater({
    autoUpdater: auto,
    dialog: { showMessageBox: async (...a) => { dialogs.push(a); return { response: 1 }; } },
    shell: {},
    getWin: () => ({ isDestroyed: () => false }),
    getPreferences: () => ({}),
    sendToRenderer: (_c, s) => sent.push(s),
    isPackaged: () => true,
    veedries: true,
  });
  updater.maybeCheckOnStartup();
  assert.strictEqual(updater.installNow(), false);
  auto.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'));
  auto.emit('update-available', { version: '1.3.10' });
  auto.emit('update-downloaded', { version: '1.3.10' });
  assert.strictEqual(dialogs.length, 0);
  assert.strictEqual(sent[sent.length - 1].message, 'Update ready, restart');
  assert.ok(updater.installNow());
  assert.strictEqual(installed, 1);

  const wf = fs.readFileSync('.github/workflows/release-veedries.yml', 'utf8');
  assert.ok(wf.includes('--prerelease') && wf.includes('--latest=false'));
  assert.ok(wf.includes('TAG="veedries-v$VER"'));
  console.log('test-veedries-updates: ok');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
