/**
 * Natural-language voice command pipeline (patterns, negation, confirmation, macros).
 */
const assert = require('assert');
const { processVoiceUtterance, clearPending } = require('./lib/voice-command-service');
const { utteranceIsNegated, isConfirmationUtterance } = require('./lib/voice-command-safety');
const { matchVoiceCommandPattern } = require('./lib/voice-command-patterns');
const { registry } = require('./jarvis-tools');
const { validateActivationMode } = require('./lib/voice-command-config');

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

const fakeRegistry = {
  tools: registry.tools,
  list: () => registry.list(),
  invoke: async (name, args) => {
    if (name === 'mute_mic') return { success: true, result: { success: true, muted: true } };
    if (name === 'send_twitch_message') {
      if (!args.confirmed) return { success: true, result: { success: false, needsConfirmation: true, message: 'confirm' } };
      return { success: true, result: { success: true, sent: true } };
    }
    if (name === 'set_scene_source_layout') {
      return { success: true, result: { success: true, preset: args.preset } };
    }
    if (name === 'run_voice_macro') return registry.invoke(name, args);
    return registry.invoke(name, args);
  },
};

const macroManager = {
  macrosPath: '/tmp/vd-test-macros',
  list: () => [
    { id: 'live', name: 'Going Live', enabled: true, triggers: { phrase: 'we are going live' } },
  ],
  reload: () => {},
};

const sceneProvider = {
  applySourceLayout: async ({ preset }) => ({ success: true, preset }),
  listProgramSceneSources: async () => ({ success: true, sources: [{ id: '1', name: 'Webcam' }] }),
};

const baseContext = { macroManager, sceneProvider };

(async () => {
  clearPending();
  console.log('safety');
  await test('negated mute is detected', async () => {
    assert.ok(utteranceIsNegated("don't mute my mic"));
    assert.ok(!utteranceIsNegated('mute my mic please'));
  });
  await test('yes / do it count as confirmation', async () => {
    assert.ok(isConfirmationUtterance('yes please'));
    assert.ok(isConfirmationUtterance('do it'));
  });

  console.log('patterns');
  await test('pattern: mute mic without macro', async () => {
    const p = matchVoiceCommandPattern('Raven mute my mic', { wakeNames: ['Raven'], enabledTools: ['mute_mic'] });
    assert.strictEqual(p.matched, true);
    assert.strictEqual(p.tool, 'mute_mic');
  });
  await test('pattern: put me in full cam maps to layout tool', async () => {
    const p = matchVoiceCommandPattern('put me in full cam', { enabledTools: ['set_scene_source_layout'] });
    assert.strictEqual(p.tool, 'set_scene_source_layout');
    assert.strictEqual(p.arguments.preset, 'full');
  });
  await test('pattern: negated command does not match', async () => {
    const p = matchVoiceCommandPattern("don't clip that", { enabledTools: ['twitch_create_clip'] });
    assert.strictEqual(p.matched, false);
  });

  await test('pattern: casual chatter with play does not trigger play_sound', async () => {
    const enabled = { enabledTools: ['play_sound'] };
    for (const u of [
      'Wait, chat, did you see that play? That was insane!',
      'What a play!',
      'Did you see that play?',
    ]) {
      const p = matchVoiceCommandPattern(u, enabled);
      assert.strictEqual(p.matched, false, u);
    }
  });

  await test('pattern: legitimate play_sound commands still match', async () => {
    let p = matchVoiceCommandPattern('Play airhorn', { enabledTools: ['play_sound'] });
    assert.strictEqual(p.matched, true);
    assert.strictEqual(p.tool, 'play_sound');
    assert.strictEqual(p.arguments.name, 'airhorn');

    p = matchVoiceCommandPattern('Please play the vine boom sound', { enabledTools: ['play_sound'] });
    assert.strictEqual(p.matched, true);
    assert.strictEqual(p.tool, 'play_sound');
    assert.ok(p.arguments.name.includes('vine'));

    p = matchVoiceCommandPattern('hit the applause sound', { enabledTools: ['play_sound'] });
    assert.strictEqual(p.matched, true);
    assert.strictEqual(p.arguments.name, 'applause');
  });

  await test('pattern: ad phrases parse twitch_start_commercial length', async () => {
    const enabled = { enabledTools: ['twitch_start_commercial'] };
    let p = matchVoiceCommandPattern('Run a 60-second ad.', enabled);
    assert.strictEqual(p.matched, true);
    assert.strictEqual(p.tool, 'twitch_start_commercial');
    assert.strictEqual(p.arguments.length, 60);

    p = matchVoiceCommandPattern('Run a 90 second ad', enabled);
    assert.strictEqual(p.arguments.length, 90);

    p = matchVoiceCommandPattern('Start a 3 minute commercial', enabled);
    assert.strictEqual(p.arguments.length, 180);
  });

  await test('confirmation gate on timed ad when confirmRisky enabled', async () => {
    clearPending();
    let ran = false;
    const reg = {
      list: fakeRegistry.list,
      invoke: async (name, args) => {
        if (name === 'twitch_start_commercial') {
          ran = true;
          return { success: true, result: { success: true, length: args.length } };
        }
        return fakeRegistry.invoke(name, args);
      },
    };
    const first = await processVoiceUtterance({
      utterance: 'Run a 60-second ad.',
      skipMacroMatch: true,
      registry: reg,
      context: baseContext,
      env: {
        VOICE_NL_COMMANDS_ENABLED: '1',
        VOICE_PATTERN_MATCHING_ENABLED: '1',
        VOICE_LLM_COMMANDS_ENABLED: '0',
        VOICE_CONFIRM_RISKY_ACTIONS: '1',
      },
    });
    assert.strictEqual(first.needsConfirmation, true);
    assert.strictEqual(first.tool, 'twitch_start_commercial');
    assert.strictEqual(first.arguments.length, 60);
    const second = await processVoiceUtterance({
      utterance: 'yes',
      confirmed: true,
      skipMacroMatch: true,
      registry: reg,
      context: baseContext,
      env: { VOICE_NL_COMMANDS_ENABLED: '1', VOICE_CONFIRM_RISKY_ACTIONS: '1' },
    });
    assert.strictEqual(second.confirmed, true);
    assert.ok(ran);
  });

  console.log('orchestrator');
  await test('activation mode validation', async () => {
    assert.strictEqual(validateActivationMode('both').value, 'both');
    assert.strictEqual(validateActivationMode('wake').value, 'wake');
  });

  await test('saved macro still wins before NL patterns', async () => {
    const ctx = {
      ...baseContext,
      macroManager,
      executeMacroById: async () => ({
        success: true,
        macro: 'Going Live',
        steps: [{ success: true }],
        totalSteps: 1,
      }),
    };
    registry.setContext(ctx);
    const r = await processVoiceUtterance({
      utterance: 'we are going live',
      registry,
      context: ctx,
      env: { VOICE_NL_COMMANDS_ENABLED: '1', VOICE_PATTERN_MATCHING_ENABLED: '1', VOICE_LLM_COMMANDS_ENABLED: '0' },
    });
    assert.strictEqual(r.matched, true);
    assert.strictEqual(r.skipLlm, true);
  });

  await test('NL pattern mute runs without LLM', async () => {
    const r = await processVoiceUtterance({
      utterance: 'mute my microphone',
      registry: fakeRegistry,
      context: baseContext,
      env: {
        VOICE_NL_COMMANDS_ENABLED: '1',
        VOICE_PATTERN_MATCHING_ENABLED: '1',
        VOICE_LLM_COMMANDS_ENABLED: '0',
      },
    });
    assert.strictEqual(r.handled, true);
    assert.strictEqual(r.success, true);
    assert.strictEqual(r.tool, 'mute_mic');
    assert.strictEqual(r.skipLlm, true);
  });

  await test('confirmation gate on commercial when confirmRisky enabled', async () => {
    clearPending();
    let ran = false;
    const reg = {
      list: fakeRegistry.list,
      invoke: async (name, args) => {
        if (name === 'twitch_start_commercial') {
          ran = true;
          return { success: true, result: { success: true, length: args.length } };
        }
        return fakeRegistry.invoke(name, args);
      },
    };
    const first = await processVoiceUtterance({
      utterance: 'run a commercial',
      skipMacroMatch: true,
      registry: reg,
      context: baseContext,
      env: {
        VOICE_NL_COMMANDS_ENABLED: '1',
        VOICE_PATTERN_MATCHING_ENABLED: '1',
        VOICE_LLM_COMMANDS_ENABLED: '0',
        VOICE_CONFIRM_RISKY_ACTIONS: '1',
      },
    });
    assert.strictEqual(first.needsConfirmation, true);
    assert.strictEqual(first.tool, 'twitch_start_commercial');
    const second = await processVoiceUtterance({
      utterance: 'yes',
      confirmed: true,
      skipMacroMatch: true,
      registry: reg,
      context: baseContext,
      env: { VOICE_NL_COMMANDS_ENABLED: '1', VOICE_CONFIRM_RISKY_ACTIONS: '1' },
    });
    assert.strictEqual(second.confirmed, true);
    assert.ok(ran);
  });

  await test('unclear utterance returns handled:false for Raven chat LLM', async () => {
    const r = await processVoiceUtterance({
      utterance: 'what do you think about this game',
      skipMacroMatch: true,
      registry: fakeRegistry,
      context: baseContext,
      env: {
        VOICE_NL_COMMANDS_ENABLED: '1',
        VOICE_PATTERN_MATCHING_ENABLED: '1',
        VOICE_LLM_COMMANDS_ENABLED: '0',
      },
    });
    assert.strictEqual(r.handled, false);
    assert.strictEqual(r.skipLlm, false);
  });

  await test('camera layout voice phrase executes set_scene_source_layout', async () => {
    const r = await processVoiceUtterance({
      utterance: 'put me back top left',
      skipMacroMatch: true,
      registry: fakeRegistry,
      context: { ...baseContext, sceneProvider },
      env: {
        VOICE_NL_COMMANDS_ENABLED: '1',
        VOICE_PATTERN_MATCHING_ENABLED: '1',
        VOICE_LLM_COMMANDS_ENABLED: '0',
      },
    });
    assert.strictEqual(r.tool, 'set_scene_source_layout');
    assert.strictEqual(r.result.preset, 'top-left');
  });

  console.log(`\n${passed} voice-command tests passed${process.exitCode ? ' (with failures)' : ''}`);
  setTimeout(() => process.exit(process.exitCode || 0), 30);
})();