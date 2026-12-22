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

  obs.wss.close();
  console.log(`\n${passed} streaming-audio-control tests passed${process.exitCode ? ' (with failures)' : ''}`);
})();