'use strict';

const path = require('path');

/**
 * @param {object} deps
 * @param {import('electron').App} deps.app
 * @param {typeof import('electron').Tray} deps.Tray
 * @param {typeof import('electron').Menu} deps.Menu
 * @param {typeof import('electron').nativeImage} deps.nativeImage
 * @param {() => import('electron').BrowserWindow | null} deps.getMainWindow
 * @param {() => object} deps.getPopoutMenuItems
 * @param {() => void} deps.onQuit
 */
function createTrayManager(deps) {
  const { app, Tray, Menu, nativeImage, getMainWindow, getPopoutMenuItems, onQuit } = deps;
  let tray = null;

  function resolveTrayIcon() {
    const candidates = [
      path.join(__dirname, '..', 'public', 'logo.png'),
      path.join(__dirname, '..', 'public', 'icons', 'VD.gif'),
    ];
    for (const p of candidates) {
      try {
        const img = nativeImage.createFromPath(p);
        if (!img.isEmpty()) return img.resize({ width: 16, height: 16 });
      } catch {
        // continue
      }
    }
    return nativeImage.createEmpty();
  }

  function showMain() {
    const win = getMainWindow();
    if (!win || win.isDestroyed()) return;
    win.show();
    win.focus();
  }

  function rebuildMenu() {
    if (!tray) return;
    const popoutItems =
      typeof getPopoutMenuItems === 'function' ? getPopoutMenuItems() : [];
    const template = [
      { label: 'Open VirtualDeck', click: () => showMain() },
      { type: 'separator' },
      ...popoutItems,
      { type: 'separator' },
      { label: 'Quit', click: () => onQuit() },
    ];
    tray.setContextMenu(Menu.buildFromTemplate(template));
  }

  function init() {
    if (tray) return tray;
    tray = new Tray(resolveTrayIcon());
    tray.setToolTip('VirtualDeck');
    tray.on('double-click', () => showMain());
    rebuildMenu();
    return tray;
  }

  function destroy() {
    if (tray) {
      try {
        tray.destroy();
      } catch {
        // ignore
      }
      tray = null;
    }
  }

  return { init, rebuildMenu, destroy, showMain };
}

module.exports = { createTrayManager };