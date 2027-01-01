'use strict';

/**
 * Packaged-app smoke harness for CI.
 * Enabled with VD_SMOKE_TEST=1. Writes JSON + PNG under VD_SMOKE_OUT.
 */

const fs = require('fs');
const path = require('path');

async function runSmokeTest(deps) {
  const {
    app,
    getMainWindow,
    chatGamesService,
    initAppUpdater,
    autoUpdater,
    isVeedriesEdition,
  } = deps;

  const outDir = process.env.VD_SMOKE_OUT || path.join(app.getPath('userData'), 'smoke');
  fs.mkdirSync(outDir, { recursive: true });
  const result = {
    ok: false,
    startedAt: new Date().toISOString(),
    packaged: app.isPackaged,
    version: app.getVersion(),
    edition: null,
    window: null,
    chatGames: null,
    updater: null,
    screenshot: null,
    errors: [],
  };

  const finish = async (code) => {
    result.finishedAt = new Date().toISOString();
    result.ok = code === 0;
    fs.writeFileSync(path.join(outDir, 'smoke-result.json'), JSON.stringify(result, null, 2));
    console.log('[Smoke]', JSON.stringify(result));
    // Give the filesystem a moment, then quit without installing updates.
    setTimeout(() => app.exit(code), 500);
  };

  try {
    result.edition = isVeedriesEdition ? isVeedriesEdition() : false;
    if (!result.edition) result.errors.push('expected Veedries edition');

    const win = await waitFor(() => {
      const w = getMainWindow && getMainWindow();
      return w && !w.isDestroyed() && w.isVisible() ? w : null;
    }, 45000);
    if (!win) throw new Error('main window not created/visible');
    result.window = {
      title: win.getTitle(),
      bounds: win.getBounds(),
      visible: win.isVisible(),
    };

    // Chat Games panel path: service must load and report status.
    if (!chatGamesService) throw new Error('Chat Games service missing');
    const status = chatGamesService.getStatus();
    result.chatGames = {
      featureId: status.featureId,
      featureDisplayName: status.featureDisplayName,
      enabled: status.enabled,
      hasWordGuessUrl: Boolean(status.wordGuessOverlayUrl),
      hasCombinedChatUrl: Boolean(status.combinedChatOverlayUrl),
      platforms: Object.keys(status.platforms || {}),
    };
    result.chatGames.overlayStyle = status.overlayStyle;
    if (status.sceneOverlayUrl) {
      const base = new URL(status.sceneOverlayUrl).origin;
      const paths = ['/chat-games-scene?style=arcade', '/chat-games-styles/renderer.js', '/chat-games-styles/base.css',
        ...['clean', 'cards', 'glow', 'arcade', 'cozy'].map((s) => `/chat-games-styles/${s}.css`)];
      const codes = await Promise.all(paths.map((p) => fetch(base + p).then((r) => r.status, () => 0)));
      result.chatGames.overlayStylesServed = codes.every((c) => c === 200);
      if (!result.chatGames.overlayStylesServed) result.errors.push(`overlay styles not served: ${codes.join(',')}`);
    }
    if (status.featureId !== 'chatGames') result.errors.push('unexpected featureId');
    if (!result.chatGames.platforms.includes('youtube')) result.errors.push('youtube platform missing');

    // Force an update check against the Veedries channel only.
    const feedHits = [];
    const updater = initAppUpdater();
    let updatePhase = 'pending';
    let updateError = null;
    if (autoUpdater) {
      // Patch whichever HTTP entry points electron-updater exposes.
      const patch = (obj, key) => {
        if (!obj || typeof obj[key] !== 'function') return;
        const orig = obj[key].bind(obj);
        obj[key] = async (opts, ...rest) => {
          try {
            if (typeof opts === 'string') feedHits.push(opts);
            else if (opts && typeof opts === 'object') {
              const url = opts.url || `${opts.protocol || 'https:'}//${opts.hostname || ''}${opts.path || ''}`;
              if (url) feedHits.push(String(url));
            }
          } catch { /* ignore */ }
          return orig(opts, ...rest);
        };
      };
      patch(autoUpdater.httpExecutor, 'request');
      patch(autoUpdater.net, 'request');
      autoUpdater.on('update-not-available', () => { updatePhase = 'idle'; });
      autoUpdater.on('error', (err) => {
        updatePhase = 'error';
        updateError = String((err && err.message) || err);
      });
      autoUpdater.on('checking-for-update', () => { updatePhase = 'checking'; });
    }

    const check = await updater.checkForUpdates({ manual: false });
    await sleep(6000);

    const hitLatestYml = feedHits.some((u) => /latest\.yml/i.test(u));
    const hitVeedriesYml = feedHits.some((u) => /veedries\.yml/i.test(u));
    const hitMainTagAsset = feedHits.some((u) => /\/download\/v\d/i.test(u) && !/veedries-v/i.test(u));
    result.updater = {
      checkReturned: check,
      phase: updater.getPhase ? updater.getPhase() : updatePhase,
      error: updateError,
      feedHits: feedHits.slice(0, 30),
      hitLatestYml,
      hitVeedriesYml,
      hitMainTagAsset,
      gracefulNoRelease: !hitLatestYml && !hitMainTagAsset,
    };
    if (hitLatestYml || hitMainTagAsset) {
      result.errors.push('updater contacted main VirtualDeck latest.yml / v* assets');
    }

    // Screenshot the main window.
    const image = await win.capturePage();
    const shotPath = path.join(outDir, 'smoke-main-window.png');
    fs.writeFileSync(shotPath, image.toPNG());
    result.screenshot = shotPath;

    if (result.errors.length) return finish(1);
    return finish(0);
  } catch (err) {
    result.errors.push(String(err && err.message ? err.message : err));
    try {
      const win = getMainWindow && getMainWindow();
      if (win && !win.isDestroyed()) {
        const image = await win.capturePage();
        fs.writeFileSync(path.join(outDir, 'smoke-main-window.png'), image.toPNG());
        result.screenshot = path.join(outDir, 'smoke-main-window.png');
      }
    } catch {
      /* ignore */
    }
    return finish(1);
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(fn, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const v = fn();
    if (v) return v;
    await sleep(250);
  }
  return null;
}

function shouldRunSmokeTest() {
  return process.env.VD_SMOKE_TEST === '1' || process.argv.includes('--vd-smoke-test');
}

module.exports = { runSmokeTest, shouldRunSmokeTest };
