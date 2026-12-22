/**
 * Mic mute / volume via SceneProviders (OBS fake WS).
 */
const assert = require('assert');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { SceneProviders, obsAuthString } = require('./lib/scene-providers');
const { registry } = require('./jarvis-tools');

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

function startFakeObsAudio() {
  return new Promise((resolve) => {
    const state = {
      inputs: [
        { inputName: 'Mic/Aux', inputKind: 'wasapi_input_capture' },
        { inputName: 'Desktop Audio', inputKind: 'wasapi_output_capture' },
      ],
      special: { desktop: 'Desktop Audio', micAux: 'Mic/Aux' },
      muted: {},
      volume: {},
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
          const rt = msg.d.requestType;
          const rd = msg.d.requestData || {};
          const reply = (ok, responseData) =>
            ws.send(
              JSON.stringify({
                op: 7,
                d: {
                  requestType: rt,
                  requestId: msg.d.requestId,
                  requestStatus: { result: ok, code: ok ? 100 : 600 },
                  responseData,
                },
              }),
            );
          if (rt === 'GetInputList') reply(true, { inputs: state.inputs });
          else if (rt === 'GetSpecialInputs') reply(true, state.special);
          else if (rt === 'GetSceneList') {
            reply(true, { currentProgramSceneName: 'Live', scenes: [{ sceneName: 'Live' }] });
          } else if (rt === 'SetInputMute') {
            state.muted[rd.inputName] = rd.inputMuted;
            reply(true);
          } else if (rt === 'SetInputVolume') {
            state.volume[rd.inputName] = rd.inputVolumeMul;
            reply(true);
          } else reply(false);
        }
      });
    });
  });
}

(async () => {
  console.log('streaming audio control');
  const obs = await startFakeObsAudio();
  const deadSl = () => Promise.reject(new Error('no sl'));
  const providers = new SceneProviders({
    meldBridge: async () => ({ ok: false }),
    getObsConfig: () => ({ url: obs.url, password: 'hunter2' }),
    streamlabsRequest: deadSl,
    timeoutMs: 2000,
  });

  await test('OBS mute_mic sets SetInputMute on Mic/Aux', async () => {
    const r = await providers.controlAudioInput({ app: 'obs', target: 'mic', muted: true });
    assert.strictEqual(r.success, true);
    assert.strictEqual(obs.state.muted['Mic/Aux'], true);
    assert.ok(obs.state.requests.includes('SetInputMute'));
  });

  await test('OBS set_volume mic uses SetInputVolume', async () => {
    const r = await providers.controlAudioInput({ app: 'obs', target: 'mic', level: 40 });
    assert.strictEqual(r.success, true);
    assert.ok(Math.abs(obs.state.volume['Mic/Aux'] - 0.4) < 0.01);
  });

  registry.setContext({
    sceneProvider: providers,
    aiConfigManager: { readConfig: () => ({}) },
  });

  await test('jarvis mute_mic returns success when OBS connected', async () => {
    const out = await registry.invoke('mute_mic', {});
    assert.strictEqual(out.success, true);
    assert.strictEqual(out.result.success, true);
    assert.strictEqual(obs.state.muted['Mic/Aux'], true);
  });

  await test('jarvis mute_mic fails without streaming app', async () => {
    const dead = new SceneProviders({
      meldBridge: async () => ({ ok: false }),
      getObsConfig: () => ({ url: 'ws://127.0.0.1:1' }),
      streamlabsRequest: deadSl,
      timeoutMs: 300,
    });
    registry.setContext({ sceneProvider: dead, aiConfigManager: { readConfig: () => ({}) } });
    const out = await registry.invoke('mute_mic', {});
    assert.strictEqual(out.result.success, false);
  });

  await test('preferredMicNameFromEnv uses VD_MIC_SOURCE_NAME not camera name', async () => {
    const { preferredMicNameFromEnv } = require('./lib/audio-input-resolve');
    assert.strictEqual(
      preferredMicNameFromEnv({ VD_CAMERA_SOURCE_NAME: 'Webcam', VD_MIC_SOURCE_NAME: 'Streamer Mic' }),
      'Streamer Mic',
    );
    assert.strictEqual(preferredMicNameFromEnv({ VD_CAMERA_SOURCE_NAME: 'Webcam' }), undefined);
  });

  await test('jarvis mute_mic honors VD_MIC_SOURCE_NAME', async () => {
    registry.setContext({
      sceneProvider: providers,
      aiConfigManager: { readConfig: () => ({ VD_MIC_SOURCE_NAME: 'Mic/Aux' }) },
    });
    const out = await registry.invoke('mute_mic', {});
    assert.strictEqual(out.result.success, true);
  });

  const { isJarvisMacroToolAllowed } = require('./lib/jarvis-macro-allowlist');

  await test('mute_mic / unmute_mic / set_volume are macro-allowlisted', () => {
    assert.ok(isJarvisMacroToolAllowed('mute_mic'));
    assert.ok(isJarvisMacroToolAllowed('unmute_mic'));
    assert.ok(isJarvisMacroToolAllowed('set_volume'));
  });

  await test('macro steps mute_mic and set_volume run through registry', async () => {
    registry.setContext({
      sceneProvider: providers,
      aiConfigManager: { readConfig: () => ({}) },
    });
    obs.state.muted['Mic/Aux'] = false;
    const muteMacro = {
      id: 'mute-step',
      name: 'Mute',
      enabled: true,
      steps: [{ tool: 'mute_mic', arguments: {} }],
    };
    const muteOut = await registry.runMacroSteps(muteMacro);
    assert.strictEqual(muteOut.success, true);
    assert.strictEqual(obs.state.muted['Mic/Aux'], true);

  const volMacro = {
      id: 'vol-step',
      name: 'Vol',
      enabled: true,
      steps: [{ tool: 'set_volume', arguments: { target: 'mic', level: 25 } }],
    };
    const volOut = await registry.runMacroSteps(volMacro);
    assert.strictEqual(volOut.success, true);
    assert.ok(Math.abs(obs.state.volume['Mic/Aux'] - 0.25) < 0.01);

    const unmuteMacro = {
      id: 'unmute-step',
      name: 'Unmute',
      enabled: true,
      steps: [{ tool: 'unmute_mic', arguments: {} }],
    };
    const unmuteOut = await registry.runMacroSteps(unmuteMacro);
    assert.strictEqual(unmuteOut.success, true);
    assert.strictEqual(obs.state.muted['Mic/Aux'], false);
  });

  obs.wss.close();
  console.log(`\n${passed} streaming-audio-control tests passed${process.exitCode ? ' (with failures)' : ''}`);
})();