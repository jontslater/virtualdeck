const assert = require('assert');
const { evaluateVoiceActivationGate } = require('./lib/voice-activation-gate');
const { processVoiceUtterance, clearPending } = require('./lib/voice-command-service');
const {
  VoicePttController,
  createSimulatedPttBackend,
} = require('./lib/voice-ptt-controller');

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

const { registry } = require('./jarvis-tools');
const fakeRegistry = {
  list: () => registry.list(),
  invoke: async (name, args) => {
    if (name === 'mute_mic') return { success: true, result: { success: true } };
    return { success: true, result: {} };
  },
};

(async () => {
  clearPending();
  await test('gate: ptt-only rejects wake transcripts', async () => {
    const g = evaluateVoiceActivationGate({
      activationMode: 'ptt',
      utterance: 'Raven mute my mic',
      wakeNames: ['Raven'],
    });
    assert.strictEqual(g.accept, false);
  });

  await test('gate: ptt-only accepts viaPtt flag', async () => {
    const g = evaluateVoiceActivationGate({ activationMode: 'ptt', viaPtt: true });
    assert.strictEqual(g.accept, true);
  });

  const backend = createSimulatedPttBackend();
  const ptt = new VoicePttController({ keyBackend: backend });
  ptt.sync({ activationMode: 'ptt', hotkey: 'Ctrl+Shift+Space' });

  await test('PTT controller restarts backend when hotkey changes', async () => {
    const b = createSimulatedPttBackend();
    const ctrl = new VoicePttController({ keyBackend: b });
    ctrl.sync({ activationMode: 'ptt', hotkey: 'Ctrl+Shift+Space' });
    assert.strictEqual(b.events.filter((e) => e.op === 'start').length, 1);
    assert.strictEqual(b.events[0].accel, 'Ctrl+Shift+Space');
    ctrl.sync({ activationMode: 'ptt', hotkey: 'Ctrl+Alt+F9' });
    const starts = b.events.filter((e) => e.op === 'start');
    assert.strictEqual(starts.length, 2);
    assert.strictEqual(starts[1].accel, 'Ctrl+Alt+F9');
    assert.ok(b.events.some((e) => e.op === 'stop'));
  });

  await test('PTT capture suspend stops backend without disabling mode', async () => {
    const b = createSimulatedPttBackend();
    const ctrl = new VoicePttController({ keyBackend: b });
    ctrl.sync({ activationMode: 'both', hotkey: 'Ctrl+Shift+Space' });
    assert.strictEqual(ctrl.enabled, true);
    ctrl.setCaptureSuspended(true);
    assert.strictEqual(ctrl.captureSuspended, true);
    assert.ok(b.events.some((e) => e.op === 'stop'));
    ctrl.setCaptureSuspended(false);
    const starts = b.events.filter((e) => e.op === 'start');
    assert.ok(starts.length >= 2, 'backend restarts after capture');
  });

  const { acceleratorToSpec } = require('./lib/voice-ptt-windows-backend');
  const { acceleratorFromKeyEvent } = require('./public/macro-hotkeys');
  await test('recorder output parses for Windows PTT backend', async () => {
    const samples = [
      'Ctrl+Shift+Space',
      acceleratorFromKeyEvent({ ctrlKey: true, shiftKey: true, code: 'Space' }).accelerator,
      acceleratorFromKeyEvent({ ctrlKey: true, altKey: true, code: 'F9' }).accelerator,
      acceleratorFromKeyEvent({ shiftKey: true, code: 'Numpad7' }).accelerator,
    ];
    for (const accel of samples) {
      const spec = acceleratorToSpec(accel);
      assert.strictEqual(spec.ok, true, accel);
    }
  });

  await test('PTT controller opens accept window on key up (tail)', async () => {
    assert.strictEqual(ptt.isAcceptWindowOpen(), false);
    backend.simulateDown();
    assert.strictEqual(ptt.isAcceptWindowOpen(), true);
    backend.simulateUp();
    assert.strictEqual(ptt.held, false);
    assert.strictEqual(ptt.isAcceptWindowOpen(), true);
  });

  await test('orchestrator honors ptt-only mode with controller window', async () => {
    ptt.acceptUntil = 0;
    ptt.held = false;
    const ctx = { voicePttController: ptt, macroManager: { list: () => [], reload: () => {} } };
    const blocked = await processVoiceUtterance({
      utterance: 'mute my mic',
      registry: fakeRegistry,
      context: ctx,
      env: {
        VOICE_NL_COMMANDS_ENABLED: '1',
        VOICE_ACTIVATION_MODE: 'ptt',
        VOICE_PATTERN_MATCHING_ENABLED: '1',
        VOICE_LLM_COMMANDS_ENABLED: '0',
      },
    });
    assert.strictEqual(blocked.ignored, true);

    backend.simulateDown();
    const ok = await processVoiceUtterance({
      utterance: 'mute my mic',
      registry: fakeRegistry,
      context: ctx,
      env: {
        VOICE_NL_COMMANDS_ENABLED: '1',
        VOICE_ACTIVATION_MODE: 'ptt',
        VOICE_PATTERN_MATCHING_ENABLED: '1',
        VOICE_LLM_COMMANDS_ENABLED: '0',
      },
    });
    assert.strictEqual(ok.tool, 'mute_mic');
    backend.simulateUp();
  });

  console.log(`\n${passed} voice-activation-ptt tests passed${process.exitCode ? ' (with failures)' : ''}`);
})();