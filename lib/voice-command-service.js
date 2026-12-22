/**
 * Orchestrates voice → macro match → patterns → LLM → confirmation → JARVIS invoke.
 */

const { matchMacroByUtterance, summarizeMacroRun } = require('./macro-voice');
const { readHostWakeNamesFromUserData } = require('./wake-names');
const { matchVoiceCommandPattern } = require('./voice-command-patterns');
const { parsePlacementFromUtterance } = require('./scene-layout-presets');
const {
  utteranceIsNegated,
  isConfirmationUtterance,
  isCancellationUtterance,
  toolNeedsConfirmation,
  applyConfirmedFlag,
} = require('./voice-command-safety');
const { voiceCommandSettingsFromEnv } = require('./voice-command-config');
const { interpretVoiceCommandLlm } = require('./voice-command-llm');
const { evaluateVoiceActivationGate } = require('./voice-activation-gate');

/** @type {{ tool: string, args: object, summary?: string, at: number } | null} */
let pendingConfirmation = null;
const PENDING_MS = 45000;

function wakeNamesFromMacroManager(macroManager) {
  try {
    const path = require('path');
    if (macroManager && macroManager.macrosPath) {
      const w = readHostWakeNamesFromUserData(path.dirname(macroManager.macrosPath));
      return (w && w.names) || [];
    }
  } catch (_) {
    /* optional */
  }
  return [];
}

function filterTools(registry, enabledNames) {
  const allow = new Set((enabledNames || []).map((n) => n.toLowerCase()));
  return registry.list().filter((t) => allow.has(t.name.toLowerCase()));
}

function clearPending() {
  pendingConfirmation = null;
}

function getPending() {
  if (!pendingConfirmation) return null;
  if (Date.now() - pendingConfirmation.at > PENDING_MS) {
    pendingConfirmation = null;
    return null;
  }
  return pendingConfirmation;
}

async function executeTool(registry, tool, args, context) {
  const patched = applyConfirmedFlag(tool, args, args.confirmed === true);
  const out = await registry.invoke(tool, patched);
  return out;
}

/**
 * @param {object} params
 * @param {string} params.utterance
 * @param {boolean} [params.confirmed]
 * @param {boolean} [params.skipMacroMatch]
 * @param {import('./ai-config').AIConfigManager} [params.configManager]
 * @param {object} params.registry — jarvis registry
 * @param {object} params.context — jarvis context (macroManager, sceneProvider, …)
 */
async function processVoiceUtterance(params) {
  const utterance = String(params.utterance || '').trim();
  const registry = params.registry;
  const macroManager = params.context && params.context.macroManager;
  const env =
    params.env ||
    (params.configManager && params.configManager.readConfig()) ||
    {};
  const settings = voiceCommandSettingsFromEnv(env);
  const wakeNames = wakeNamesFromMacroManager(macroManager);

  if (!utterance) {
    return { handled: true, success: false, error: 'empty utterance', skipLlm: true };
  }

  if (!settings.nlVoiceEnabled) {
    return { handled: false, reason: 'nl_voice_disabled', skipLlm: false };
  }

  const pttCtrl = params.context && params.context.voicePttController;
  const gate = evaluateVoiceActivationGate({
    activationMode: settings.activationMode,
    viaPtt: params.viaPtt === true,
    viaWake: params.viaWake === true,
    pttWindowOpen: !!(pttCtrl && typeof pttCtrl.isAcceptWindowOpen === 'function' && pttCtrl.isAcceptWindowOpen()),
    utterance,
    wakeNames,
  });
  if (!gate.accept) {
    return {
      handled: true,
      success: true,
      ignored: true,
      reason: gate.reason,
      summary:
        gate.reason === 'activation_ptt_only'
          ? 'Push-to-talk only — hold your PTT key while speaking (Raven must be running; arms copilot wake-arm).'
          : 'Ignored (wake word required for this activation mode).',
      skipLlm: true,
    };
  }

  if (isCancellationUtterance(utterance, wakeNames)) {
    clearPending();
    return {
      handled: true,
      success: true,
      cancelled: true,
      summary: 'Okay, cancelled.',
      skipLlm: true,
    };
  }

  const pending = getPending();
  if (pending && (params.confirmed === true || isConfirmationUtterance(utterance, wakeNames))) {
    const exec = await executeTool(registry, pending.tool, { ...pending.args, confirmed: true }, params.context);
    clearPending();
    const ok = exec.success && (!exec.result || exec.result.success !== false);
    return {
      handled: true,
      success: ok,
      tool: pending.tool,
      confirmed: true,
      result: exec.result || exec,
      summary: pending.summary || 'Done.',
      skipLlm: true,
    };
  }

  if (utteranceIsNegated(utterance, { wakeNames })) {
    return {
      handled: true,
      success: true,
      ignored: true,
      summary: "I heard a 'don't' — I won't run that.",
      skipLlm: true,
    };
  }

  if (!params.skipMacroMatch && macroManager) {
    macroManager.reload && macroManager.reload();
    const m = matchMacroByUtterance(macroManager.list(), utterance, { wakeNames });
    if (m.matched) {
      const out = await registry.invoke('run_voice_macro', { utterance });
      const payload = out.result || out;
      return {
        handled: true,
        success: !!(payload.success !== false),
        matched: true,
        macro: true,
        ...payload,
        skipLlm: true,
      };
    }
    if (m.ambiguous) {
      return {
        handled: true,
        success: false,
        ambiguous: m.ambiguous,
        summary: `That matches more than one macro: ${m.ambiguous.join(', ')}. Which one?`,
        skipLlm: true,
      };
    }
  }

  const enabledTools = filterTools(registry, settings.enabledTools);

  let tool;
  let args = {};
  let summary = '';
  let via = 'pattern';

  if (settings.patternMatchingEnabled) {
    const placement = parsePlacementFromUtterance(utterance);
    if (placement && settings.enabledTools.includes('set_scene_source_layout')) {
      tool = 'set_scene_source_layout';
      args = {
        preset: placement,
        sourceName: env.VD_CAMERA_SOURCE_NAME || env.CAMERA_SOURCE_NAME || undefined,
      };
      summary = `Moving your camera: ${placement}.`;
    } else {
      const pat = matchVoiceCommandPattern(utterance, {
        wakeNames,
        enabledTools: settings.enabledTools,
      });
      if (pat.matched) {
        tool = pat.tool;
        args = pat.arguments || {};
        summary = pat.summary || '';
      }
    }
  }

  if (!tool && settings.llmFallbackEnabled) {
    via = 'llm';
    const llm = await interpretVoiceCommandLlm(utterance, {
      tools: enabledTools,
      configManager: params.configManager,
      env,
    });
    if (!llm.ok) {
      return {
        handled: true,
        success: false,
        error: llm.message || llm.error,
        skipLlm: true,
      };
    }
    if (llm.intent === 'none' || !llm.tool) {
      return {
        handled: false,
        reason: 'not_a_command',
        llmSummary: llm.spokenSummary,
        skipLlm: false,
      };
    }
    if (llm.intent === 'clarify') {
      return {
        handled: true,
        success: false,
        needsClarification: true,
        summary: llm.spokenSummary || "I'm not sure what you meant.",
        skipLlm: true,
      };
    }
    tool = llm.tool;
    args = llm.arguments || {};
    summary = llm.spokenSummary || summary;
  }

  if (!tool) {
    return { handled: false, reason: 'no_match', skipLlm: false };
  }

  if (!settings.enabledTools.includes(tool)) {
    return {
      handled: true,
      success: false,
      error: `Tool ${tool} is disabled for voice control`,
      skipLlm: true,
    };
  }

  const needsConfirm =
    toolNeedsConfirmation(tool, settings.confirmRiskyActions) && params.confirmed !== true;
  if (needsConfirm) {
    pendingConfirmation = { tool, args, summary, at: Date.now() };
    return {
      handled: true,
      success: true,
      needsConfirmation: true,
      tool,
      arguments: args,
      summary: summary || `Confirm ${tool.replace(/_/g, ' ')}? Say yes to confirm.`,
      skipLlm: true,
    };
  }

  const exec = await executeTool(registry, tool, args, params.context);
  const inner = exec.result !== undefined ? exec.result : exec;
  const ok = exec.success && inner && inner.success !== false;

  if (inner && inner.needsConfirmation) {
    pendingConfirmation = { tool, args, summary: inner.message || summary, at: Date.now() };
    return {
      handled: true,
      success: true,
      needsConfirmation: true,
      tool,
      summary: inner.message || summary,
      skipLlm: true,
    };
  }

  if (inner && inner.needsSourceChoice) {
    return {
      handled: true,
      success: false,
      needsSourceChoice: true,
      matches: inner.matches,
      summary: inner.error,
      skipLlm: true,
    };
  }

  if (tool === 'run_voice_macro' || tool === 'run_macro') {
    summary = inner && inner.summary ? inner.summary : summarizeMacroRun(inner);
  } else if (ok && summary) {
    /* keep */
  } else if (ok) {
    summary = 'Done.';
  } else {
    summary = (inner && inner.error) || exec.error || 'That command failed.';
  }

  return {
    handled: true,
    success: ok,
    tool,
    via,
    arguments: args,
    result: inner,
    summary,
    skipLlm: true,
  };
}

module.exports = {
  processVoiceUtterance,
  clearPending,
  getPending,
  filterTools,
};