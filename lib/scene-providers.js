/**
 * Scene providers for macros / JARVIS change_scene: list and switch scenes in the connected
 * streaming app. Meld Studio (via the renderer's meldClient), OBS (obs-websocket v5) and
 * Streamlabs Desktop (local TCP JSON-RPC, ScenesService).
 */
const crypto = require('crypto');
const { resolveCameraSource } = require('./scene-source-resolve');
const { resolveAudioInput } = require('./audio-input-resolve');
const {
  normalizePreset,
  meldLayoutForPreset,
  obsTransformForPreset,
  streamlabsTransformForPreset,
} = require('./scene-layout-presets');

const APPS = ['meld', 'obs', 'streamlabs'];
const APP_LABELS = { meld: 'Meld Studio', obs: 'OBS Studio', streamlabs: 'Streamlabs Desktop' };
const DEFAULT_OBS_URL = 'ws://127.0.0.1:4455';

function withTimeout(promise, ms, label) {
  let t;
  return Promise.race([
    promise.finally(() => clearTimeout(t)),
    new Promise((_, reject) => { t = setTimeout(() => reject(new Error(`${label} timed out`)), ms); }),
  ]);
}

function obsAuthString(password, salt, challenge) {
  const secret = crypto.createHash('sha256').update(String(password) + salt).digest('base64');
  return crypto.createHash('sha256').update(secret + challenge).digest('base64');
}

/** Minimal obs-websocket v5 client: connect, identify (with auth), send requests. */
function obsRequest({ url = DEFAULT_OBS_URL, password = '', WebSocketImpl, requests, timeoutMs = 3000 }) {
  const WS = WebSocketImpl || require('ws');
  return withTimeout(new Promise((resolve, reject) => {
    let ws;
    try { ws = new WS(url); } catch (err) { reject(err); return; }
    const results = [];
    let idx = 0;
    const fail = (err) => { try { ws.close(); } catch (_) {} reject(err); };
    const sendNext = () => {
      if (idx >= requests.length) { try { ws.close(); } catch (_) {} resolve(results); return; }
      const r = requests[idx];
      ws.send(JSON.stringify({ op: 6, d: { requestType: r.requestType, requestId: `vd-${idx}`, requestData: r.requestData || {} } }));
    };
    ws.on('error', (err) => fail(new Error(err && err.code === 'ECONNREFUSED' ? 'OBS WebSocket not reachable' : (err.message || String(err)))));
    ws.on('close', (code) => { if (idx < requests.length) reject(new Error(code === 4009 ? 'OBS WebSocket password is wrong' : `OBS WebSocket closed (${code})`)); });
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (msg.op === 0) {
        const d = { rpcVersion: 1 };
        const auth = msg.d && msg.d.authentication;
        if (auth) {
          if (!password) { fail(new Error('OBS WebSocket requires a password (set it in the OBS connection settings)')); return; }
          d.authentication = obsAuthString(password, auth.salt, auth.challenge);
        }
        ws.send(JSON.stringify({ op: 1, d }));
      } else if (msg.op === 2) {
        sendNext();
      } else if (msg.op === 7 && msg.d && msg.d.requestId === `vd-${idx}`) {
        const st = msg.d.requestStatus || {};
        if (!st.result) { fail(new Error(st.comment || `OBS request ${requests[idx].requestType} failed (${st.code})`)); return; }
        results.push(msg.d.responseData || {});
        idx += 1;
        sendNext();
      }
    });
  }), timeoutMs + 500, 'OBS WebSocket');
}

class SceneProviders {
  /**
   * deps.meldBridge: async (op, payload) => ({ ok, scenes?, error? }) — round trip to renderer meldClient
   * deps.getObsConfig: () => ({ url, password })
   * deps.streamlabsRequest: streamlabsTcpRequest-compatible fn
   */
  constructor({ meldBridge, getObsConfig, streamlabsRequest, WebSocketImpl, timeoutMs = 2500 } = {}) {
    this.meldBridge = meldBridge;
    this.getObsConfig = getObsConfig || (() => ({}));
    this.streamlabsRequest = streamlabsRequest;
    this.WebSocketImpl = WebSocketImpl;
    this.timeoutMs = timeoutMs;
  }

  async listFrom(app) {
    if (app === 'meld') {
      if (!this.meldBridge) throw new Error('Meld client not available');
      const r = await withTimeout(this.meldBridge('list'), this.timeoutMs, 'Meld Studio');
      if (!r || !r.ok) throw new Error((r && r.error) || 'Meld Studio is not running');
      return (r.scenes || []).map((s) => ({ id: String(s.id), name: String(s.name || s.id) }));
    }
    if (app === 'obs') {
      const cfg = this.getObsConfig() || {};
      const [res] = await obsRequest({ url: cfg.url || DEFAULT_OBS_URL, password: cfg.password || '', WebSocketImpl: this.WebSocketImpl, timeoutMs: this.timeoutMs, requests: [{ requestType: 'GetSceneList' }] });
      // OBS returns scenes bottom-up; show them in the order of the OBS scene list.
      return (res.scenes || []).slice().reverse().map((s) => ({ id: s.sceneUuid || s.sceneName, name: s.sceneName }));
    }
    if (app === 'streamlabs') {
      if (!this.streamlabsRequest) throw new Error('Streamlabs client not available');
      const scenes = await withTimeout(this.streamlabsRequest({ method: 'getScenes', resource: 'ScenesService', args: [], timeoutMs: this.timeoutMs }), this.timeoutMs + 500, 'Streamlabs Desktop');
      return (Array.isArray(scenes) ? scenes : []).map((s) => ({ id: String(s.id), name: String(s.name || s.id) }));
    }
    throw new Error(`Unknown streaming app '${app}'`);
  }

  /**
   * List scenes. With app set, only that app; otherwise query all in parallel and use the first
   * connected one in priority order (Meld, OBS, Streamlabs). Never throws.
   */
  async listScenes({ app } = {}) {
    const targets = app && APPS.includes(app) ? [app] : APPS;
    const settled = await Promise.allSettled(targets.map((a) => this.listFrom(a)));
    const connected = [];
    const errors = {};
    let chosen = null;
    settled.forEach((s, i) => {
      const a = targets[i];
      if (s.status === 'fulfilled') {
        connected.push(a);
        if (!chosen) chosen = { app: a, scenes: s.value };
      } else {
        errors[a] = s.reason && s.reason.message ? s.reason.message : String(s.reason);
      }
    });
    if (!chosen) {
      return { success: false, app: null, appLabel: null, scenes: [], connected, errors,
        error: app ? `${APP_LABELS[app] || app} is not connected: ${errors[app]}` : 'No streaming app connected (Meld Studio, OBS or Streamlabs Desktop)' };
    }
    return { success: true, app: chosen.app, appLabel: APP_LABELS[chosen.app], scenes: chosen.scenes, connected, errors };
  }

  static resolveScene(scenes, wanted) {
    const w = String(wanted || '').trim();
    if (!w) return null;
    return scenes.find((s) => s.name === w) || scenes.find((s) => s.id === w)
      || scenes.find((s) => s.name.toLowerCase() === w.toLowerCase()) || null;
  }

  /** Validate sceneName against the live list, then switch. Returns { success, error?, app, scene }. */
  async switchScene({ sceneName, app } = {}) {
    if (!sceneName || !String(sceneName).trim()) return { success: false, error: 'sceneName is required' };
    const list = await this.listScenes({ app });
    if (!list.success) return { success: false, error: list.error, app: list.app };
    const scene = SceneProviders.resolveScene(list.scenes, sceneName);
    if (!scene) {
      const names = list.scenes.map((s) => s.name);
      const shown = names.slice(0, 12).join(', ') + (names.length > 12 ? `, … (${names.length} total)` : '');
      return { success: false, app: list.app,
        error: `Scene "${sceneName}" not found in ${list.appLabel}. Available: ${shown || '(no scenes)'}` };
    }
    try {
      if (list.app === 'meld') {
        const r = await withTimeout(this.meldBridge('show', { sceneId: scene.id }), this.timeoutMs, 'Meld Studio');
        if (!r || !r.ok) throw new Error((r && r.error) || 'Meld did not switch scenes');
      } else if (list.app === 'obs') {
        const cfg = this.getObsConfig() || {};
        await obsRequest({ url: cfg.url || DEFAULT_OBS_URL, password: cfg.password || '', WebSocketImpl: this.WebSocketImpl, timeoutMs: this.timeoutMs,
          requests: [{ requestType: 'SetCurrentProgramScene', requestData: { sceneName: scene.name } }] });
      } else if (list.app === 'streamlabs') {
        const ok = await this.streamlabsRequest({ method: 'makeSceneActive', resource: 'ScenesService', args: [scene.id], timeoutMs: this.timeoutMs });
        if (ok === false) throw new Error('Streamlabs refused to switch scenes');
      }
    } catch (err) {
      return { success: false, app: list.app, error: `${APP_LABELS[list.app]}: ${err.message || String(err)}` };
    }
    return { success: true, app: list.app, appLabel: APP_LABELS[list.app], scene: scene.name };
  }

  /** Which app is connected (same priority as listScenes). */
  async getConnectedApp({ app } = {}) {
    const list = await this.listScenes({ app });
    if (!list.success) return { success: false, error: list.error, errors: list.errors };
    return { success: true, app: list.app, appLabel: list.appLabel };
  }

  /**
   * List sources/layers in the current program scene.
   * @returns {Promise<{ success, app, sceneName?, sources: Array<{id,name,kind?}>, error? }>}
   */
  async listProgramSceneSources({ app, sceneName } = {}) {
    const conn = await this.getConnectedApp({ app });
    if (!conn.success) return conn;
    try {
      if (conn.app === 'obs') {
        return await this._obsListProgramSources(sceneName);
      }
      if (conn.app === 'streamlabs') {
        return await this._streamlabsListProgramSources(sceneName);
      }
      if (conn.app === 'meld') {
        return await this._meldListProgramSources(sceneName);
      }
    } catch (err) {
      return { success: false, app: conn.app, error: err.message || String(err) };
    }
    return { success: false, error: 'Unsupported app' };
  }

  async _obsCurrentProgramSceneName() {
    const cfg = this.getObsConfig() || {};
    const [cur] = await obsRequest({
      url: cfg.url || DEFAULT_OBS_URL,
      password: cfg.password || '',
      WebSocketImpl: this.WebSocketImpl,
      timeoutMs: this.timeoutMs,
      requests: [{ requestType: 'GetCurrentProgramScene' }],
    });
    return (cur && (cur.currentProgramSceneName || cur.sceneName)) || null;
  }

  async _obsCanvasSize() {
    const cfg = this.getObsConfig() || {};
    const [vid] = await obsRequest({
      url: cfg.url || DEFAULT_OBS_URL,
      password: cfg.password || '',
      WebSocketImpl: this.WebSocketImpl,
      timeoutMs: this.timeoutMs,
      requests: [{ requestType: 'GetVideoSettings' }],
    });
    return { baseWidth: vid.baseWidth || 1920, baseHeight: vid.baseHeight || 1080 };
  }

  async _obsListProgramSources(sceneName) {
    const cfg = this.getObsConfig() || {};
    const programScene = sceneName || (await this._obsCurrentProgramSceneName());
    if (!programScene) return { success: false, app: 'obs', error: 'No OBS program scene' };
    const [items] = await obsRequest({
      url: cfg.url || DEFAULT_OBS_URL,
      password: cfg.password || '',
      WebSocketImpl: this.WebSocketImpl,
      timeoutMs: this.timeoutMs,
      requests: [{ requestType: 'GetSceneItemList', requestData: { sceneName: programScene } }],
    });
    const sources = (items.sceneItems || []).map((it) => ({
      id: String(it.sceneItemId),
      name: it.sourceName || it.inputName || `Item ${it.sceneItemId}`,
      kind: it.inputKind || it.sourceType,
      sceneItemId: it.sceneItemId,
    }));
    return { success: true, app: 'obs', sceneName: programScene, sources };
  }

  async _streamlabsActiveSceneId() {
    try {
      const id = await withTimeout(
        this.streamlabsRequest({ method: 'activeSceneId', resource: 'ScenesService', args: [], timeoutMs: this.timeoutMs }),
        this.timeoutMs + 500,
        'Streamlabs Desktop',
      );
      if (id && typeof id === 'string') return id;
    } catch (_) {
      /* fall through */
    }
    const scenes = await withTimeout(
      this.streamlabsRequest({ method: 'getScenes', resource: 'ScenesService', args: [], timeoutMs: this.timeoutMs }),
      this.timeoutMs + 500,
      'Streamlabs Desktop',
    );
    const arr = Array.isArray(scenes) ? scenes : [];
    const active = arr.find((s) => s && (s.active || s.isActive));
    if (active && active.id) return String(active.id);
    if (arr[0] && arr[0].id) return String(arr[0].id);
    throw new Error('Could not determine Streamlabs active scene');
  }

  async _streamlabsCanvasSize() {
    try {
      const contexts = await this.streamlabsRequest({
        method: 'contexts',
        resource: 'VideoSettingsService',
        args: [],
        timeoutMs: this.timeoutMs,
      });
      const ctx = contexts && (contexts['1920x1080'] || contexts.default || Object.values(contexts)[0]);
      if (ctx && ctx.baseWidth) {
        return { baseWidth: ctx.baseWidth, baseHeight: ctx.baseHeight };
      }
    } catch (_) {
      /* ignore */
    }
    return { baseWidth: 1920, baseHeight: 1080 };
  }

  async _streamlabsListProgramSources(sceneName) {
    const sceneId = sceneName
      ? (await this.listFrom('streamlabs')).find((s) => s.name === sceneName || s.id === sceneName)?.id
      : await this._streamlabsActiveSceneId();
    if (!sceneId) return { success: false, app: 'streamlabs', error: 'No Streamlabs active scene' };
    const items = await this.streamlabsRequest({
      method: 'getItems',
      resource: `Scene["${sceneId}"]`,
      args: [],
      timeoutMs: this.timeoutMs,
    });
    const arr = Array.isArray(items) ? items : [];
    const sources = [];
    for (const it of arr) {
      let name = it.name;
      if (!name && it.resourceId) {
        try {
          const detail = await this.streamlabsRequest({
            method: 'getModel',
            resource: it.resourceId,
            args: [],
            timeoutMs: this.timeoutMs,
          });
          if (detail && detail.name) name = detail.name;
        } catch (_) {
          /* optional */
        }
      }
      sources.push({
        id: String(it.sceneItemId || it.id || ''),
        name: name || `Item ${it.sceneItemId || ''}`,
        resourceId: it.resourceId,
        visible: it.visible,
        transform: it.transform,
      });
    }
    const sceneList = await this.listFrom('streamlabs');
    const sceneMeta = sceneList.find((s) => s.id === sceneId);
    return {
      success: true,
      app: 'streamlabs',
      sceneName: (sceneMeta && sceneMeta.name) || sceneId,
      sceneId,
      sources,
    };
  }

  async _meldListProgramSources() {
    if (!this.meldBridge) throw new Error('Meld client not available');
    const r = await withTimeout(this.meldBridge('listSources', {}), this.timeoutMs, 'Meld Studio');
    if (!r || !r.ok) throw new Error((r && r.error) || 'Meld Studio is not running');
    return {
      success: true,
      app: 'meld',
      sceneName: r.sceneName || null,
      canvasWidth: r.canvasWidth,
      canvasHeight: r.canvasHeight,
      sources: r.sources || [],
    };
  }

  /**
   * Apply preset layout to a source (webcam) in the connected streaming app.
   */
  async applySourceLayout({
    app,
    sourceName,
    preferredCameraName,
    preset,
    visible,
    positionX,
    positionY,
    width,
    height,
  } = {}) {
    const presetId = normalizePreset(preset);
    const conn = await this.getConnectedApp({ app });
    if (!conn.success) return conn;
    if (!presetId && visible == null && positionX == null) {
      return { success: false, error: 'preset, visible, or position is required' };
    }

    const listed = await this.listProgramSceneSources({ app: conn.app });
    if (!listed.success) return listed;

    const resolved = resolveCameraSource(listed.sources, {
      preferredName: sourceName || preferredCameraName,
    });
    if (!resolved.ok) {
      return {
        success: false,
        app: conn.app,
        needsSourceChoice: !!resolved.ambiguous,
        matches: resolved.matches,
        error: resolved.error,
      };
    }

    const target = resolved.item;
    const pid = presetId || (visible === false ? 'hide' : visible === true ? 'show' : null);

    try {
      if (conn.app === 'obs') {
        return await this._obsApplyLayout(listed.sceneName, target, pid, {
          positionX,
          positionY,
          width,
          height,
        });
      }
      if (conn.app === 'streamlabs') {
        return await this._streamlabsApplyLayout(listed, target, pid, {
          positionX,
          positionY,
          width,
          height,
        });
      }
      if (conn.app === 'meld') {
        return await this._meldApplyLayout(target, pid, listed, {
          positionX,
          positionY,
          width,
          height,
        });
      }
    } catch (err) {
      return { success: false, app: conn.app, error: `${APP_LABELS[conn.app]}: ${err.message || String(err)}` };
    }
    return {
      success: false,
      app: conn.app,
      error: `${APP_LABELS[conn.app]} does not support source layout in this VirtualDeck build`,
    };
  }

  async _obsApplyLayout(sceneName, target, presetId, manual) {
    const cfg = this.getObsConfig() || {};
    const canvas = await this._obsCanvasSize();
    const sceneItemId = Number(target.sceneItemId || target.id);
    const [tr] = await obsRequest({
      url: cfg.url || DEFAULT_OBS_URL,
      password: cfg.password || '',
      WebSocketImpl: this.WebSocketImpl,
      timeoutMs: this.timeoutMs,
      requests: [{ requestType: 'GetSceneItemTransform', requestData: { sceneName, sceneItemId } }],
    });
    const current = (tr && tr.sceneItemTransform) || {};
    let sceneItemTransform;
    let enabled;
    if (manual.positionX != null || manual.width != null) {
      sceneItemTransform = { ...current };
      if (manual.positionX != null) sceneItemTransform.positionX = manual.positionX;
      if (manual.positionY != null) sceneItemTransform.positionY = manual.positionY;
      if (manual.width != null && current.width) {
        sceneItemTransform.scaleX = manual.width / current.width;
      }
      if (manual.height != null && current.height) {
        sceneItemTransform.scaleY = manual.height / current.height;
      }
      enabled = true;
    } else if (presetId === 'hide') {
      enabled = false;
    } else if (presetId === 'show') {
      enabled = true;
    } else {
      sceneItemTransform = obsTransformForPreset(presetId, canvas, current);
      enabled = true;
    }
    const requests = [];
    if (enabled === false) {
      requests.push({
        requestType: 'SetSceneItemEnabled',
        requestData: { sceneName, sceneItemId, sceneItemEnabled: false },
      });
    } else if (enabled === true && !sceneItemTransform) {
      requests.push({
        requestType: 'SetSceneItemEnabled',
        requestData: { sceneName, sceneItemId, sceneItemEnabled: true },
      });
    } else if (sceneItemTransform) {
      requests.push({
        requestType: 'SetSceneItemEnabled',
        requestData: { sceneName, sceneItemId, sceneItemEnabled: true },
      });
      requests.push({
        requestType: 'SetSceneItemTransform',
        requestData: { sceneName, sceneItemId, sceneItemTransform },
      });
    }
    await obsRequest({
      url: cfg.url || DEFAULT_OBS_URL,
      password: cfg.password || '',
      WebSocketImpl: this.WebSocketImpl,
      timeoutMs: this.timeoutMs,
      requests,
    });
    return {
      success: true,
      app: 'obs',
      sourceName: target.name,
      preset: presetId,
      sceneName,
    };
  }

  async _streamlabsApplyLayout(listed, target, presetId, manual) {
    const canvas = await this._streamlabsCanvasSize();
    const resourceId = target.resourceId;
    if (!resourceId) {
      const sceneId = listed.sceneId;
      const got = await this.streamlabsRequest({
        method: 'getItem',
        resource: `Scene["${sceneId}"]`,
        args: [target.id],
        timeoutMs: this.timeoutMs,
      });
      if (!got || !got.resourceId) throw new Error('Could not resolve Streamlabs scene item');
      target.resourceId = got.resourceId;
    }
    const current = { ...(target.transform || {}), width: 640, height: 360 };
    if (presetId === 'hide') {
      await this.streamlabsRequest({
        method: 'setVisibility',
        resource: target.resourceId,
        args: [false],
        timeoutMs: this.timeoutMs,
      });
      return { success: true, app: 'streamlabs', sourceName: target.name, preset: presetId };
    }
    if (presetId === 'show') {
      await this.streamlabsRequest({
        method: 'setVisibility',
        resource: target.resourceId,
        args: [true],
        timeoutMs: this.timeoutMs,
      });
      return { success: true, app: 'streamlabs', sourceName: target.name, preset: presetId };
    }
    const partial =
      manual.positionX != null
        ? {
            visible: true,
            transform: {
              position: { x: manual.positionX, y: manual.positionY || 0 },
              scale: target.transform && target.transform.scale,
            },
          }
        : streamlabsTransformForPreset(presetId, canvas, current);
    if (!partial) throw new Error('Invalid preset');
    if (partial.visible === false) {
      await this.streamlabsRequest({ method: 'setVisibility', resource: target.resourceId, args: [false], timeoutMs: this.timeoutMs });
    } else {
      await this.streamlabsRequest({ method: 'setVisibility', resource: target.resourceId, args: [true], timeoutMs: this.timeoutMs });
      if (partial.transform) {
        await this.streamlabsRequest({
          method: 'setTransform',
          resource: target.resourceId,
          args: [partial.transform],
          timeoutMs: this.timeoutMs,
        });
      }
    }
    return { success: true, app: 'streamlabs', sourceName: target.name, preset: presetId };
  }

  async _meldApplyLayout(target, presetId, listed, manual) {
    const W = listed.canvasWidth || 1920;
    const H = listed.canvasHeight || 1080;
    let patch;
    if (manual.positionX != null) {
      patch = {
        visible: true,
        x: manual.positionX,
        y: manual.positionY || 0,
      };
      if (manual.width != null) patch.width = manual.width;
      if (manual.height != null) patch.height = manual.height;
    } else {
      patch = meldLayoutForPreset(presetId, W, H);
    }
    if (!patch) throw new Error('Invalid preset');
    const r = await this.meldBridge('setSourceLayout', { layerId: target.id, ...patch });
    if (!r || !r.ok) throw new Error((r && r.error) || 'Meld setSourceLayout failed');
    return { success: true, app: 'meld', sourceName: target.name, preset: presetId };
  }

  async listAudioInputs({ app } = {}) {
    const conn = await this.getConnectedApp({ app });
    if (!conn.success) return conn;
    try {
      if (conn.app === 'obs') return await this._obsListAudioInputs();
      if (conn.app === 'streamlabs') return await this._streamlabsListAudioInputs();
    } catch (err) {
      return { success: false, app: conn.app, error: err.message || String(err) };
    }
    return {
      success: false,
      app: conn.app,
      error: `${APP_LABELS[conn.app] || conn.app} does not expose microphone control through VirtualDeck yet`,
    };
  }

  async _obsListAudioInputs() {
    const cfg = this.getObsConfig() || {};
    const [inputsRes, specialRes] = await obsRequest({
      url: cfg.url || DEFAULT_OBS_URL,
      password: cfg.password || '',
      WebSocketImpl: this.WebSocketImpl,
      timeoutMs: this.timeoutMs,
      requests: [{ requestType: 'GetInputList' }, { requestType: 'GetSpecialInputs' }],
    });
    const inputs = (inputsRes.inputs || []).map((i) => ({
      name: i.inputName,
      inputKind: i.inputKind || i.unversionedInputKind,
      id: i.inputName,
    }));
    if (specialRes && specialRes.desktop) {
      inputs.unshift({ name: specialRes.desktop, kind: 'desktop-audio', id: specialRes.desktop });
    }
    if (specialRes && specialRes.micAux) {
      inputs.push({ name: specialRes.micAux, kind: 'mic-aux', id: specialRes.micAux });
    }
    return { success: true, app: 'obs', inputs };
  }

  async _streamlabsListAudioInputs() {
    const items = await withTimeout(
      this.streamlabsRequest({
        method: 'getSourcesForCurrentScene',
        resource: 'AudioService',
        args: [],
        timeoutMs: this.timeoutMs,
      }),
      this.timeoutMs + 500,
      'Streamlabs Desktop',
    );
    const arr = Array.isArray(items) ? items : [];
    const inputs = arr.map((i) => ({
      name: i.name || i.sourceId,
      sourceId: i.sourceId,
      id: i.sourceId || i.id,
      resourceId: i.resourceId,
      type: i.type,
      muted: i.muted,
    }));
    return { success: true, app: 'streamlabs', inputs };
  }

  /**
   * @param {object} p
   * @param {boolean} [p.muted]
   * @param {number} [p.level] 0-100
   * @param {'mic'|'desktop'|'master'|'media'} [p.target]
   * @param {string} [p.inputName]
   * @param {string} [p.preferredMicName]
   */
  async controlAudioInput({ app, muted, level, target = 'mic', inputName, preferredMicName } = {}) {
    if (muted == null && level == null) {
      return { success: false, error: 'muted or level is required' };
    }
    const conn = await this.getConnectedApp({ app });
    if (!conn.success) return conn;

    const role =
      target === 'desktop' || target === 'master' || target === 'media' ? 'desktop' : 'mic';
    const listed = await this.listAudioInputs({ app: conn.app });
    if (!listed.success) return listed;

    const resolved = resolveAudioInput(listed.inputs, {
      preferredName: inputName || preferredMicName,
      role,
    });
    if (!resolved.ok) {
      return {
        success: false,
        app: conn.app,
        needsInputChoice: !!resolved.ambiguous,
        matches: resolved.matches,
        error: resolved.error,
      };
    }
    const item = resolved.item;

    try {
      if (conn.app === 'obs') {
        const inputNameObs = item.name || item.id;
        const requests = [];
        if (muted != null) {
          requests.push({
            requestType: 'SetInputMute',
            requestData: { inputName: inputNameObs, inputMuted: !!muted },
          });
        }
        if (level != null) {
          const vol = Math.max(0, Math.min(100, Number(level)));
          requests.push({
            requestType: 'SetInputVolume',
            requestData: { inputName: inputNameObs, inputVolumeMul: vol / 100 },
          });
        }
        const cfg = this.getObsConfig() || {};
        await obsRequest({
          url: cfg.url || DEFAULT_OBS_URL,
          password: cfg.password || '',
          WebSocketImpl: this.WebSocketImpl,
          timeoutMs: this.timeoutMs,
          requests,
        });
        return {
          success: true,
          app: 'obs',
          inputName: inputNameObs,
          muted: muted != null ? !!muted : undefined,
          level: level != null ? Math.round(level) : undefined,
        };
      }
      if (conn.app === 'streamlabs') {
        const resourceId = item.resourceId || `AudioSource["${item.sourceId || item.id}"]`;
        if (muted != null) {
          await this.streamlabsRequest({
            method: 'setMuted',
            resource: resourceId,
            args: [!!muted],
            timeoutMs: this.timeoutMs,
          });
        }
        if (level != null) {
          const vol = Math.max(0, Math.min(100, Number(level)));
          await this.streamlabsRequest({
            method: 'setDeflection',
            resource: resourceId,
            args: [vol / 100],
            timeoutMs: this.timeoutMs,
          });
        }
        return {
          success: true,
          app: 'streamlabs',
          inputName: item.name,
          muted: muted != null ? !!muted : undefined,
          level: level != null ? Math.round(level) : undefined,
        };
      }
    } catch (err) {
      return { success: false, app: conn.app, error: `${APP_LABELS[conn.app]}: ${err.message || String(err)}` };
    }

    return {
      success: false,
      app: conn.app,
      error: `${APP_LABELS[conn.app]} does not expose microphone control through VirtualDeck yet`,
    };
  }
}

module.exports = { SceneProviders, obsRequest, obsAuthString, APPS, APP_LABELS, DEFAULT_OBS_URL };
