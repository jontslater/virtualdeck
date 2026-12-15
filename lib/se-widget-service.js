const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  SAMPLE_WIDGET_ID,
  FREE_CUSTOM_SE_WIDGET_CAP,
  PRO_CUSTOM_SE_WIDGET_CAP,
} = require('./se-widget/constants');
const { importFromZip, importFromDirectory } = require('./se-widget/zip-import');
const { validateWidgetPack } = require('./se-widget/validate');
const { mergeFieldData, defaultFieldData, fieldDefinitionsForUi } = require('./se-widget/fields');
const { buildWidgetHostHtml } = require('./se-widget/host-html');
const {
  defaultConfig,
  buildWidgetLoadDetail,
  applySeEventToState,
  buildSessionData,
} = require('./se-widget/session');
const { mapTwitchToSeEvent, buildSimulatedEvent } = require('./se-widget/events');

/**
 * @param {object} opts
 * @param {string} opts.userDataPath
 * @param {string} opts.bundledSampleDir
 * @param {() => { licensed?: boolean }} [opts.getEntitlements]
 */
function createSeWidgetService(opts) {
  const userDataPath = opts.userDataPath;
  const widgetsRoot = path.join(userDataPath, 'se-widgets');
  const configPath = path.join(userDataPath, 'se-widget-config.json');
  const bundledSampleDir = opts.bundledSampleDir;
  const getEntitlements = opts.getEntitlements || (() => ({ licensed: false }));

  function ensureDirs() {
    fs.mkdirSync(widgetsRoot, { recursive: true });
  }

  function loadConfig() {
    ensureDirs();
    try {
      if (fs.existsSync(configPath)) {
        const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        return { ...defaultConfig(), ...raw };
      }
    } catch (e) {
      console.error('[SE Widget] load config error', e);
    }
    const cfg = defaultConfig();
    saveConfig(cfg);
    return cfg;
  }

  function saveConfig(cfg) {
    ensureDirs();
    fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2));
    return cfg;
  }

  function widgetDir(id) {
    return path.join(widgetsRoot, id);
  }

  function manifestPath(id) {
    return path.join(widgetDir(id), 'manifest.json');
  }

  function readManifest(id) {
    const p = manifestPath(id);
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, 'utf-8'));
  }

  function writeWidgetPack(id, pack, meta = {}) {
    const dir = widgetDir(id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'widget.html'), pack.html, 'utf-8');
    fs.writeFileSync(path.join(dir, 'widget.css'), pack.css, 'utf-8');
    fs.writeFileSync(path.join(dir, 'widget.js'), pack.js, 'utf-8');
    fs.writeFileSync(path.join(dir, 'fields.json'), JSON.stringify(pack.fields, null, 2));
    fs.writeFileSync(
      path.join(dir, 'manifest.json'),
      JSON.stringify(
        {
          id,
          name: meta.name || pack.name || id,
          importedAt: new Date().toISOString(),
          builtin: !!meta.builtin,
          sourceFiles: pack.sourceFiles || {},
        },
        null,
        2,
      ),
    );
  }

  function loadWidgetPack(id) {
    if (id === SAMPLE_WIDGET_ID || id === 'sample') {
      return loadBundledSample();
    }
    const dir = widgetDir(id);
    if (!fs.existsSync(dir)) return null;
    try {
      const fields = JSON.parse(fs.readFileSync(path.join(dir, 'fields.json'), 'utf-8'));
      return {
        id,
        html: fs.readFileSync(path.join(dir, 'widget.html'), 'utf-8'),
        css: fs.readFileSync(path.join(dir, 'widget.css'), 'utf-8'),
        js: fs.readFileSync(path.join(dir, 'widget.js'), 'utf-8'),
        fields,
        manifest: readManifest(id),
      };
    } catch (e) {
      console.error('[SE Widget] load pack failed', id, e);
      return null;
    }
  }

  function loadBundledSample() {
    const result = importFromDirectory(bundledSampleDir);
    if (!result.ok) throw new Error((result.errors || ['sample missing']).join('; '));
    return {
      id: SAMPLE_WIDGET_ID,
      ...result.pack,
      manifest: { id: SAMPLE_WIDGET_ID, name: 'VirtualDeck Sample Goal Bar', builtin: true },
    };
  }

  function ensureSampleInstalled() {
    const dir = widgetDir(SAMPLE_WIDGET_ID);
    if (fs.existsSync(path.join(dir, 'widget.html'))) return;
    const result = importFromDirectory(bundledSampleDir);
    if (!result.ok) return;
    writeWidgetPack(SAMPLE_WIDGET_ID, result.pack, {
      name: 'VirtualDeck Sample Goal Bar',
      builtin: true,
    });
    const cfg = loadConfig();
    if (!cfg.importedWidgetIds.includes(SAMPLE_WIDGET_ID)) {
      cfg.importedWidgetIds.push(SAMPLE_WIDGET_ID);
    }
    if (!cfg.activeWidgetId) {
      cfg.activeWidgetId = SAMPLE_WIDGET_ID;
      if (!cfg.fieldDataByWidget[SAMPLE_WIDGET_ID]) {
        cfg.fieldDataByWidget[SAMPLE_WIDGET_ID] = defaultFieldData(result.pack.fields);
      }
      saveConfig(cfg);
    }
  }

  function listWidgets() {
    ensureSampleInstalled();
    const cfg = loadConfig();
    const ids = new Set(cfg.importedWidgetIds || []);
    ids.add(SAMPLE_WIDGET_ID);
    try {
      for (const name of fs.readdirSync(widgetsRoot)) {
        if (fs.existsSync(path.join(widgetsRoot, name, 'manifest.json'))) ids.add(name);
      }
    } catch (_) {
      /* ignore */
    }
    return Array.from(ids)
      .map((id) => {
        const manifest = readManifest(id) || {
          id,
          name: id === SAMPLE_WIDGET_ID ? 'VirtualDeck Sample Goal Bar' : id,
          builtin: id === SAMPLE_WIDGET_ID,
        };
        return manifest;
      })
      .sort((a, b) => {
        if (a.id === SAMPLE_WIDGET_ID) return -1;
        if (b.id === SAMPLE_WIDGET_ID) return 1;
        return String(a.name).localeCompare(String(b.name));
      });
  }

  function countCustomImports(cfg) {
    return (cfg.importedWidgetIds || []).filter((id) => id !== SAMPLE_WIDGET_ID).length;
  }

  function canImportCustomZip() {
    const ent = getEntitlements();
    const cfg = loadConfig();
    const customCount = countCustomImports(cfg);
    if (ent.licensed) {
      if (PRO_CUSTOM_SE_WIDGET_CAP == null) return { allowed: true };
      if (customCount < PRO_CUSTOM_SE_WIDGET_CAP) return { allowed: true };
      return { allowed: false, reason: `Pro plan allows up to ${PRO_CUSTOM_SE_WIDGET_CAP} custom widgets.` };
    }
    if (FREE_CUSTOM_SE_WIDGET_CAP <= 0) {
      return {
        allowed: false,
        reason: 'Importing custom goal widget packs requires VirtualDeck Pro. The bundled sample widget is free.',
      };
    }
    if (customCount < FREE_CUSTOM_SE_WIDGET_CAP) return { allowed: true };
    return {
      allowed: false,
      reason: `Free plan allows ${FREE_CUSTOM_SE_WIDGET_CAP} custom widget import(s). Upgrade to Pro for unlimited imports.`,
    };
  }

  function makeWidgetId(name) {
    const base = String(name || 'widget')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'widget';
    const suffix = crypto.randomBytes(3).toString('hex');
    return `${base}-${suffix}`;
  }

  async function importZipFile(zipPath) {
    const gate = canImportCustomZip();
    if (!gate.allowed) {
      return { ok: false, errors: [gate.reason || 'Import not allowed'] };
    }
    const result = await importFromZip(zipPath);
    if (!result.ok) return result;
    const valid = validateWidgetPack(result.pack);
    if (!valid.ok) return valid;

    const id = makeWidgetId(result.pack.name);
    writeWidgetPack(id, result.pack, { name: result.pack.name, builtin: false });
    const cfg = loadConfig();
    if (!cfg.importedWidgetIds.includes(id)) cfg.importedWidgetIds.push(id);
    cfg.activeWidgetId = id;
    if (!cfg.fieldDataByWidget[id]) {
      cfg.fieldDataByWidget[id] = defaultFieldData(result.pack.fields);
    }
    saveConfig(cfg);
    return {
      ok: true,
      id,
      name: result.pack.name,
      fields: result.pack.fields,
      sourceFiles: result.pack.sourceFiles,
    };
  }

  function getActiveWidgetId() {
    const cfg = loadConfig();
    return cfg.activeWidgetId || SAMPLE_WIDGET_ID;
  }

  function setActiveWidget(id) {
    const cfg = loadConfig();
    if (!loadWidgetPack(id)) throw new Error('Widget not found');
    cfg.activeWidgetId = id;
    saveConfig(cfg);
    return cfg;
  }

  function getFieldData(widgetId) {
    const pack = loadWidgetPack(widgetId);
    if (!pack) return {};
    const cfg = loadConfig();
    return mergeFieldData(pack.fields, cfg.fieldDataByWidget[widgetId]);
  }

  function saveFieldData(widgetId, fieldData) {
    const cfg = loadConfig();
    cfg.fieldDataByWidget[widgetId] = { ...(cfg.fieldDataByWidget[widgetId] || {}), ...fieldData };
    saveConfig(cfg);
    return cfg.fieldDataByWidget[widgetId];
  }

  function getState() {
    const cfg = loadConfig();
    return cfg;
  }

  function saveRuntime(runtime) {
    const cfg = loadConfig();
    cfg.runtime = runtime;
    saveConfig(cfg);
    return cfg;
  }

  function updateGoals(partial) {
    const cfg = loadConfig();
    cfg.runtime = cfg.runtime || defaultConfig().runtime;
    cfg.runtime.goals = { ...cfg.runtime.goals, ...partial };
    saveConfig(cfg);
    return cfg.runtime;
  }

  function setManualProgress(goalType, progress) {
    const cfg = loadConfig();
    cfg.runtime = cfg.runtime || defaultConfig().runtime;
    if (!cfg.runtime.goals[goalType]) cfg.runtime.goals[goalType] = {};
    cfg.runtime.goals[goalType].progress = Number(progress);
    saveConfig(cfg);
    return cfg.runtime;
  }

  function resetSession() {
    const cfg = loadConfig();
    const rt = defaultConfig().runtime;
    rt.goals = cfg.runtime?.goals || rt.goals;
    cfg.runtime = rt;
    saveConfig(cfg);
    return cfg.runtime;
  }

  function getKvStore() {
    return loadConfig().kvStore || {};
  }

  function setKvStoreKey(key, value) {
    const cfg = loadConfig();
    cfg.kvStore = cfg.kvStore || {};
    cfg.kvStore[key] = value;
    saveConfig(cfg);
    return cfg.kvStore;
  }

  function buildLoadPayload(channel = {}, widgetId) {
    const id = widgetId || getActiveWidgetId();
    const pack = loadWidgetPack(id);
    if (!pack) return null;
    const cfg = loadConfig();
    const fieldData = getFieldData(id);
    return buildWidgetLoadDetail(cfg.runtime, fieldData, {
      username: channel.username || 'virtualdeck',
      displayName: channel.displayName || 'VirtualDeck',
    });
  }

  function buildHostHtml(widgetId, options) {
    const id = widgetId || getActiveWidgetId();
    const pack = loadWidgetPack(id);
    if (!pack) return null;
    const fieldData = getFieldData(id);
    return buildWidgetHostHtml(pack, fieldData, id, options || {});
  }

  function makeWsMessages(widgetId) {
    return {
      type: 'seWidgetInit',
      load: buildLoadPayload({}, widgetId),
      kvStore: getKvStore(),
      widgetId: widgetId || getActiveWidgetId(),
    };
  }

  function broadcastToSeClients(overlayClients, overlayRegistry, fn, onlyWidgetId) {
    const set = overlayRegistry.get('se-widget');
    const targets = set && set.size ? set : overlayClients;
    for (const ws of targets) {
      try {
        if (ws.readyState !== 1) continue;
        if (onlyWidgetId && ws.seWidgetId && ws.seWidgetId !== onlyWidgetId) continue;
        fn(ws);
      } catch (e) {
        console.warn('[SE Widget] broadcast error', e);
      }
    }
  }

  function sendWidgetLoad(overlayClients, overlayRegistry, channel, widgetId) {
    const ids = widgetId
      ? [widgetId]
      : listWidgets().map((w) => w.id);
    for (const id of ids) {
      const load = buildWidgetLoadDetail(loadConfig().runtime, getFieldData(id), channel || {});
      const msg = JSON.stringify({
        type: 'seWidgetLoad',
        detail: load,
        kvStore: getKvStore(),
        widgetId: id,
      });
      broadcastToSeClients(
        overlayClients,
        overlayRegistry,
        (ws) => {
          // Clients without a bound id still receive the active widget payload (legacy /se-widget).
          if (!ws.seWidgetId || ws.seWidgetId === id) ws.send(msg);
        },
        null,
      );
    }
  }

  function sendSessionUpdate(overlayClients, overlayRegistry) {
    const cfg = loadConfig();
    const sessionData = buildSessionData(cfg.runtime, {});
    const msg = JSON.stringify({
      type: 'seWidgetSessionUpdate',
      detail: { session: sessionData },
    });
    broadcastToSeClients(overlayClients, overlayRegistry, (ws) => ws.send(msg));
    if (overlayClients && typeof overlayClients === 'object' && overlayClients.webContents) {
      try {
        overlayClients.webContents.send('se-widget-state-changed', {
          runtime: cfg.runtime,
          session: sessionData,
        });
      } catch (_) {
        /* renderer optional */
      }
    }
  }

  function dispatchEvent(overlayClients, overlayRegistry, listener, event, opts = {}) {
    let cfg = loadConfig();
    if (opts.persist !== false) {
      cfg.runtime = applySeEventToState(cfg.runtime, listener, event);
      saveConfig(cfg);
    }
    const msg = JSON.stringify({
      type: 'seWidgetEvent',
      detail: { listener, event },
    });
    broadcastToSeClients(overlayClients, overlayRegistry, (ws) => ws.send(msg));
    sendSessionUpdate(overlayClients, overlayRegistry);
    return cfg.runtime;
  }

  function handleTwitchEvent(overlayClients, overlayRegistry, type, ev) {
    const mapped = mapTwitchToSeEvent(type, ev);
    if (!mapped) return;
    dispatchEvent(overlayClients, overlayRegistry, mapped.listener, mapped.event);
  }

  function simulateEvent(kind, overlayClients, overlayRegistry) {
    const sim = buildSimulatedEvent(kind);
    return dispatchEvent(overlayClients, overlayRegistry, sim.listener, sim.event);
  }

  function handleKvStoreSet(overlayClients, overlayRegistry, key, value) {
    setKvStoreKey(key, value);
    dispatchEvent(
      overlayClients,
      overlayRegistry,
      'kvstore:update',
      { key, value },
      { persist: false },
    );
  }

  function getWidgetUrlPath(widgetId) {
    const id = widgetId || getActiveWidgetId();
    return `/se-widget/${encodeURIComponent(id)}`;
  }

  function getPanelState() {
    ensureSampleInstalled();
    const widgetId = getActiveWidgetId();
    const pack = loadWidgetPack(widgetId);
    const fields = pack?.fields || {};
    const widgets = listWidgets().map((w) => ({
      ...w,
      overlayPath: getWidgetUrlPath(w.id),
    }));
    return {
      widgets,
      activeWidgetId: widgetId,
      canImport: canImportCustomZip(),
      fieldData: getFieldData(widgetId),
      fields,
      fieldsUi: fieldDefinitionsForUi(fields),
      runtime: loadConfig().runtime,
      overlayPath: getWidgetUrlPath(widgetId),
      // Legacy single URL kept for migration / docs.
      legacyOverlayPath: '/se-widget',
    };
  }

  /**
   * Clone an existing pack under a new id so users can run multiple trackers at once.
   */
  function duplicateWidget(sourceId) {
    const src = sourceId || getActiveWidgetId();
    const pack = loadWidgetPack(src);
    if (!pack) return { ok: false, errors: ['Source widget not found'] };
    if (!getEntitlements().licensed) {
      return {
        ok: false,
        errors: [
          'Adding another tracking widget requires VirtualDeck Pro. Each widget gets its own OBS browser source URL.',
        ],
      };
    }
    const baseName = pack.manifest?.name || pack.name || src;
    const id = makeWidgetId(baseName);
    const copyName = `${baseName} (copy)`;
    writeWidgetPack(
      id,
      {
        html: pack.html,
        css: pack.css,
        js: pack.js,
        fields: pack.fields,
        name: copyName,
        sourceFiles: pack.sourceFiles,
      },
      { name: copyName, builtin: false },
    );
    const cfg = loadConfig();
    if (!cfg.importedWidgetIds.includes(id)) cfg.importedWidgetIds.push(id);
    cfg.activeWidgetId = id;
    cfg.fieldDataByWidget[id] = { ...getFieldData(src) };
    saveConfig(cfg);
    return { ok: true, id, name: copyName };
  }

  return {
    ensureSampleInstalled,
    loadConfig,
    saveConfig,
    listWidgets,
    canImportCustomZip,
    importZipFile,
    duplicateWidget,
    getActiveWidgetId,
    setActiveWidget,
    getFieldData,
    saveFieldData,
    getState,
    saveRuntime,
    updateGoals,
    setManualProgress,
    resetSession,
    getKvStore,
    setKvStoreKey,
    buildHostHtml,
    buildLoadPayload,
    makeWsMessages,
    sendWidgetLoad,
    sendSessionUpdate,
    dispatchEvent,
    handleTwitchEvent,
    simulateEvent,
    handleKvStoreSet,
    getPanelState,
    getWidgetUrlPath,
    getSeWidgetUrl: (port, widgetId) =>
      `http://localhost:${port || 8080}${getWidgetUrlPath(widgetId)}`,
    SAMPLE_WIDGET_ID,
  };
}

module.exports = { createSeWidgetService };