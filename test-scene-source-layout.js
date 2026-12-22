/**
 * Scene source layout (OBS / Meld / macros): fake OBS WebSocket + Meld bridge.
 */
const assert = require('assert');
const crypto = require('crypto');
const net = require('net');
const { WebSocketServer } = require('ws');
const { streamlabsTcpRequest } = require('./streamlabs-tcp');
const { SceneProviders, obsAuthString } = require('./lib/scene-providers');
const { registry } = require('./jarvis-tools');
const { isJarvisMacroToolAllowed } = require('./lib/jarvis-macro-allowlist');
const { normalizePreset, meldLayoutForPreset, parsePlacementFromUtterance } = require('./lib/scene-layout-presets');
const { resolveCameraSource } = require('./lib/scene-source-resolve');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log('  ok', name);
  } catch (err) {
    console.error('  FAIL', name, '\n', err);
    process.exitCode = 1;
  }
}

function startFakeObsLayout() {
  return new Promise((resolve) => {
    const state = {
      current: 'Gameplay',
      video: { baseWidth: 1920, baseHeight: 1080, fpsNumerator: 60, fpsDenominator: 1 },
      items: {
        Gameplay: [{ sceneItemId: 1, sourceName: 'Webcam', inputKind: 'video_capture' }],
      },
      transforms: {
        'Gameplay:1': {
          positionX: 400,
          positionY: 200,
          scaleX: 0.5,
          scaleY: 0.5,
          width: 640,
          height: 360,
          rotation: 0,
          alignment: 0,
        },
      },
      enabled: { 'Gameplay:1': true },
      requests: [],
    };
    const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 }, () =>
      resolve({ wss, state, url: `ws://127.0.0.1:${wss.address().port}` }),
    );
    wss.on('connection', (ws) => {
      const salt = crypto.randomBytes(8).toString('base64');
      const challenge = crypto.randomBytes(8).toString('base64');
      ws.send(JSON.stringify({ op: 0, d: { rpcVersion: 1, authentication: { salt, challenge } } }));
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.op === 1) {
          if (msg.d.authentication !== obsAuthString('hunter2', salt, challenge)) {
            ws.close(4009, 'auth failed');
            return;
          }
          ws.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }));
        } else if (msg.op === 6) {
          state.requests.push(msg.d.requestType);
          const reply = (ok, responseData, comment) =>
            ws.send(
              JSON.stringify({
                op: 7,
                d: {
                  requestType: msg.d.requestType,
                  requestId: msg.d.requestId,
                  requestStatus: { result: ok, code: ok ? 100 : 600, comment },
                  responseData,
                },
              }),
            );
          const rt = msg.d.requestType;
          const rd = msg.d.requestData || {};
          if (rt === 'GetSceneList') {
            reply(true, {
              currentProgramSceneName: state.current,
              scenes: [{ sceneName: 'Gameplay', sceneIndex: 0 }],
            });
          } else if (rt === 'GetCurrentProgramScene') {
            reply(true, { currentProgramSceneName: state.current });
          } else if (rt === 'GetVideoSettings') {
            reply(true, state.video);
          } else if (rt === 'GetSceneItemList') {
            reply(true, { sceneItems: state.items[rd.sceneName] || [] });
          } else if (rt === 'GetSceneItemTransform') {
            const key = `${rd.sceneName}:${rd.sceneItemId}`;
            reply(true, { sceneItemTransform: { ...state.transforms[key] } });
          } else if (rt === 'SetSceneItemTransform') {
            const key = `${rd.sceneName}:${rd.sceneItemId}`;
            state.transforms[key] = { ...state.transforms[key], ...rd.sceneItemTransform };
            reply(true);
          } else if (rt === 'SetSceneItemEnabled') {
            const key = `${rd.sceneName}:${rd.sceneItemId}`;
            state.enabled[key] = rd.sceneItemEnabled;
            reply(true);
          } else if (rt === 'SetCurrentProgramScene') {
            state.current = rd.sceneName;
            reply(true);
          } else {
            reply(false, undefined, 'unknown');
          }
        }
      });
    });
  });
}

function fakeMeldBridge() {
  const calls = [];
  const layer = {
    id: 'layer-cam',
    name: 'Webcam',
    visible: true,
    x: 100,
    y: 100,
    width: 640,
    height: 360,
  };
  const bridge = async (op, payload) => {
    calls.push({ op, ...payload });
    if (op === 'list') return { ok: true, scenes: [{ id: 'sc1', name: 'Live' }] };
    if (op === 'listSources') {
      return {
        ok: true,
        sceneName: 'Live',
        canvasWidth: 1920,
        canvasHeight: 1080,
        sources: [{ id: layer.id, name: layer.name, visible: layer.visible, x: layer.x, y: layer.y, width: layer.width, height: layer.height }],
      };
    }
    if (op === 'setSourceLayout') {
      if (payload.visible !== undefined) layer.visible = payload.visible;
      if (payload.x != null) layer.x = payload.x;
      if (payload.y != null) layer.y = payload.y;
      if (payload.width != null) layer.width = payload.width;
      if (payload.height != null) layer.height = payload.height;
      return { ok: true };
    }
    return { ok: false, error: 'unknown op' };
  };
  return { bridge, calls, layer };
}

(async () => {
  console.log('presets & resolve');
  await test('normalizePreset aliases full-cam and corners', async () => {
    assert.strictEqual(normalizePreset('full cam'), 'full');
    assert.strictEqual(normalizePreset('bottom_left'), 'bottom-left');
  });
  await test('parsePlacementFromUtterance understands natural phrases', async () => {
    assert.strictEqual(parsePlacementFromUtterance('put me in full cam'), 'full');
    assert.strictEqual(parsePlacementFromUtterance('drag the camera to the bottom left'), 'bottom-left');
  });
  await test('resolveCameraSource picks webcam by name or hint', async () => {
    const items = [{ id: '1', name: 'Game Capture' }, { id: '2', name: 'Webcam' }];
    assert.strictEqual(resolveCameraSource(items, { preferredName: 'Webcam' }).item.id, '2');
    const inf = resolveCameraSource(items, {});
    assert.strictEqual(inf.item.name, 'Webcam');
  });

  console.log('OBS layout');
  const obs = await startFakeObsLayout();
  const meldOff = async () => ({ ok: false, error: 'off' });
  const deadSl = () => Promise.reject(new Error('no sl'));
  const providers = new SceneProviders({
    meldBridge: meldOff,
    getObsConfig: () => ({ url: obs.url, password: 'hunter2' }),
    streamlabsRequest: deadSl,
    timeoutMs: 2000,
  });

  await test('list_scene_sources on OBS returns Webcam in program scene', async () => {
    const r = await providers.listProgramSceneSources({ app: 'obs' });
    assert.strictEqual(r.success, true);
    assert.strictEqual(r.sources[0].name, 'Webcam');
  });

  await test('set_scene_source_layout full cam updates OBS transform position and scale', async () => {
    const before = { ...obs.state.transforms['Gameplay:1'] };
    const r = await providers.applySourceLayout({ app: 'obs', preset: 'full', sourceName: 'Webcam' });
    assert.strictEqual(r.success, true);
    const t = obs.state.transforms['Gameplay:1'];
    assert.strictEqual(t.positionX, 0);
    assert.strictEqual(t.positionY, 0);
    assert.ok(t.scaleX > before.scaleX);
    assert.ok(obs.state.requests.includes('SetSceneItemTransform'));
  });

  await test('bottom-left preset moves OBS cam to lower-left coordinates', async () => {
    const r = await providers.applySourceLayout({ app: 'obs', preset: 'bottom-left', sourceName: 'Webcam' });
    assert.strictEqual(r.success, true);
    const t = obs.state.transforms['Gameplay:1'];
    assert.ok(t.positionX > 0 && t.positionX < 400);
    assert.ok(t.positionY > 500);
  });

  await test('hide preset disables OBS scene item', async () => {
    const r = await providers.applySourceLayout({ app: 'obs', preset: 'hide', sourceName: 'Webcam' });
    assert.strictEqual(r.success, true);
    assert.strictEqual(obs.state.enabled['Gameplay:1'], false);
  });

  console.log('Meld layout');
  const meld = fakeMeldBridge();
  const meldProvider = new SceneProviders({
    meldBridge: meld.bridge,
    getObsConfig: () => ({ url: 'ws://127.0.0.1:1' }),
    streamlabsRequest: deadSl,
    timeoutMs: 2000,
  });
  await test('Meld set_scene_source_layout sets x/y/width via bridge', async () => {
    const r = await meldProvider.applySourceLayout({ app: 'meld', preset: 'top-right', sourceName: 'Webcam' });
    assert.strictEqual(r.success, true);
    const expected = meldLayoutForPreset('top-right', 1920, 1080);
    assert.strictEqual(meld.layer.x, expected.x);
    assert.strictEqual(meld.layer.y, expected.y);
    assert.ok(meld.calls.some((c) => c.op === 'setSourceLayout'));
  });

  console.log('Streamlabs layout');
  function startFakeStreamlabsLayout() {
    return new Promise((resolve) => {
      const micId = 'wasapi_input_capture_aa';
      const state = {
        activeScene: 'scene1',
        scenes: [{ id: 'scene1', name: 'Live' }],
        items: [
          {
            sceneItemId: '10',
            name: 'Webcam',
            resourceId: 'SceneItem["10"]',
            visible: true,
            transform: { position: { x: 200, y: 100 }, scale: { x: 0.5, y: 0.5 } },
          },
        ],
        itemDetail: {
          '10': { resourceId: 'SceneItem["10"]', sceneItemId: '10', name: 'Webcam' },
        },
        transforms: { 'SceneItem["10"]': { position: { x: 200, y: 100 }, scale: { x: 0.5, y: 0.5 } } },
        audio: [
          {
            resourceId: `AudioSource["${micId}"]`,
            sourceId: micId,
            name: 'Mic/Aux',
            type: 'wasapi_input_capture',
            muted: false,
          },
        ],
        calls: [],
      };
      const server = net.createServer((sock) => {
        let buf = '';
        sock.on('data', (chunk) => {
          buf += chunk.toString();
          let nl;
          while ((nl = buf.indexOf('\n')) >= 0) {
            const m = JSON.parse(buf.slice(0, nl));
            buf = buf.slice(nl + 1);
            const { resource, args } = m.params || {};
            const method = m.method;
            state.calls.push({ resource, method, args });
            const reply = (result) =>
              sock.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\n');
            if (resource === 'ScenesService') {
              if (method === 'getScenes') reply(state.scenes);
              else if (method === 'activeSceneId') reply(state.activeScene);
              else reply([]);
            } else if (resource === 'VideoSettingsService' && method === 'contexts') {
              reply({ '1920x1080': { baseWidth: 1920, baseHeight: 1080 } });
            } else if (resource === 'AudioService' && method === 'getSourcesForCurrentScene') {
              reply(state.audio);
            } else if (resource === `Scene["${state.activeScene}"]` && method === 'getItems') {
              reply(state.items);
            } else if (resource === `Scene["${state.activeScene}"]` && method === 'getItem') {
              reply(state.itemDetail[args[0]] || null);
            } else if (method === 'setVisibility') {
              reply(true);
            } else if (method === 'setTransform') {
              state.transforms[resource] = args[0];
              reply(true);
            } else if (method === 'setMuted') {
              const src = state.audio.find((a) => a.resourceId === resource);
              if (src) src.muted = !!args[0];
              reply(true);
            } else {
              reply(null);
            }
          }
        });
      });
      server.listen(0, '127.0.0.1', () => resolve({ server, state, port: server.address().port }));
    });
  }

  const sl = await startFakeStreamlabsLayout();
  const slReq = (opts) => streamlabsTcpRequest({ host: '127.0.0.1', port: sl.port, ...opts });
  const slProvider = new SceneProviders({
    meldBridge: meldOff,
    getObsConfig: () => ({ url: 'ws://127.0.0.1:1' }),
    streamlabsRequest: slReq,
    timeoutMs: 2000,
  });

  await test('Streamlabs list_scene_sources returns Webcam', async () => {
    const r = await slProvider.listProgramSceneSources({ app: 'streamlabs' });
    assert.strictEqual(r.success, true);
    assert.strictEqual(r.sources[0].name, 'Webcam');
  });

  await test('Streamlabs bottom-left layout calls setTransform', async () => {
    const r = await slProvider.applySourceLayout({ app: 'streamlabs', preset: 'bottom-left', sourceName: 'Webcam' });
    assert.strictEqual(r.success, true);
    assert.ok(sl.state.calls.some((c) => c.method === 'setTransform'));
    const tr = sl.state.transforms['SceneItem["10"]'];
    assert.ok(tr && tr.position.x > 0);
    assert.ok(tr.position.y > 400);
  });

  await test('Streamlabs hide uses setVisibility', async () => {
    const r = await slProvider.applySourceLayout({ app: 'streamlabs', preset: 'hide', sourceName: 'Webcam' });
    assert.strictEqual(r.success, true);
    assert.ok(sl.state.calls.some((c) => c.method === 'setVisibility' && c.args[0] === false));
  });

  await test('Streamlabs mute mic via controlAudioInput', async () => {
    const r = await slProvider.controlAudioInput({ app: 'streamlabs', target: 'mic', muted: true });
    assert.strictEqual(r.success, true);
    assert.strictEqual(sl.state.audio[0].muted, true);
  });

  sl.server.close();

  console.log('macro allowlist & executor');
  await test('set_scene_source_layout is allowlisted for macro steps', async () => {
    assert.ok(isJarvisMacroToolAllowed('set_scene_source_layout'));
  });

  await test('macro step set_scene_source_layout runs through registry (same as hotkey)', async () => {
    registry.setContext({ sceneProvider: providers });
    const macro = {
      id: 'cam-macro',
      name: 'Full Cam',
      enabled: true,
      steps: [{ tool: 'set_scene_source_layout', arguments: { preset: 'full', sourceName: 'Webcam' } }],
    };
    const out = await registry.runMacroSteps(macro);
    assert.strictEqual(out.success, true, JSON.stringify(out));
    assert.strictEqual(obs.state.transforms['Gameplay:1'].positionX, 0);
  });

  await test('jarvis invoke set_scene_source_layout tool', async () => {
    const inv = await registry.invoke('set_scene_source_layout', { preset: 'top-left', sourceName: 'Webcam' });
    assert.strictEqual(inv.success, true);
    assert.strictEqual(inv.result.success, true);
    assert.strictEqual(inv.result.preset, 'top-left');
  });

  obs.wss.close();
  console.log(`\n${passed} scene-source-layout tests passed${process.exitCode ? ' (with failures)' : ''}`);
  setTimeout(() => process.exit(process.exitCode || 0), 30);
})();