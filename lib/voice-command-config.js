/**
 * Natural-language voice command settings (raven.env / AIConfigManager).
 */

const { normalizeLlmProviderId, getLlmProvider, resolveLlmModel } = require('./ai-llm-providers');

const DEFAULT_ACTIVATION_MODE = 'wake'; // wake | ptt | both
const ACTIVATION_MODES = new Set(['wake', 'ptt', 'both']);

/** Built-in actions available without a saved macro (subset of JARVIS tools). */
const DEFAULT_VOICE_COMMAND_TOOLS = [
  'change_scene',
  'get_scenes',
  'refresh_browser_sources',
  'get_stream_status',
  'mute_mic',
  'unmute_mic',
  'set_volume',
  'play_sound',
  'trigger_button',
  'speak_tts',
  'twitch_create_clip',
  'meld_record_clip',
  'subathon_control',
  'run_macro',
  'list_macros',
  'twitch_start_commercial',
  'send_twitch_message',
  'post_socials',
  'discord_send_message',
  'discord_announce_live',
  'discord_post_clip',
  'start_raid',
  'list_live_raid_favorites',
  'list_scene_sources',
  'set_scene_source_layout',
];

const DEFAULT_COMMAND_MODEL_BY_PROVIDER = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-20241022',
  xai: 'grok-2-latest',
  together: 'meta-llama/Llama-3.2-3B-Instruct-Turbo',
};

function parseCsvList(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseBool(raw, defaultValue) {
  if (raw === undefined || raw === null || raw === '') return defaultValue;
  const s = String(raw).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(s)) return true;
  if (['0', 'false', 'no', 'off'].includes(s)) return false;
  return defaultValue;
}

function parseActivationMode(raw) {
  const m = String(raw || DEFAULT_ACTIVATION_MODE).trim().toLowerCase();
  return ACTIVATION_MODES.has(m) ? m : DEFAULT_ACTIVATION_MODE;
}

function resolveVoiceCommandModel(env) {
  const provider = normalizeLlmProviderId(env.LLM_PROVIDER);
  const explicit = String(env.VOICE_COMMAND_LLM_MODEL || '').trim();
  if (explicit) return resolveLlmModel(provider, explicit);
  const fallback = DEFAULT_COMMAND_MODEL_BY_PROVIDER[provider] || getLlmProvider(provider).defaultModel;
  return resolveLlmModel(provider, fallback);
}

/**
 * @param {Record<string, string>} env
 */
function voiceCommandSettingsFromEnv(env) {
  const e = env || {};
  const disabled = new Set(parseCsvList(e.VOICE_COMMAND_DISABLED_TOOLS).map((t) => t.toLowerCase()));
  const enabledTools = DEFAULT_VOICE_COMMAND_TOOLS.filter((t) => !disabled.has(t.toLowerCase()));

  return {
    nlVoiceEnabled: parseBool(e.VOICE_NL_COMMANDS_ENABLED, true),
    activationMode: parseActivationMode(e.VOICE_ACTIVATION_MODE),
    confirmRiskyActions: parseBool(e.VOICE_CONFIRM_RISKY_ACTIONS, true),
    patternMatchingEnabled: parseBool(e.VOICE_PATTERN_MATCHING_ENABLED, true),
    llmFallbackEnabled: parseBool(e.VOICE_LLM_COMMANDS_ENABLED, true),
    commandModel: resolveVoiceCommandModel(e),
    enabledTools,
    disabledTools: [...disabled],
    exposeJarvisToolsToExternalAi: parseBool(e.JARVIS_EXPOSE_ALL_TOOLS, false),
  };
}

function publicVoiceCommandSettings(settings, env) {
  const e = env || {};
  return {
    nlVoiceEnabled: settings.nlVoiceEnabled,
    activationMode: settings.activationMode,
    confirmRiskyActions: settings.confirmRiskyActions,
    patternMatchingEnabled: settings.patternMatchingEnabled,
    llmFallbackEnabled: settings.llmFallbackEnabled,
    commandModel: settings.commandModel,
    enabledTools: settings.enabledTools,
    cameraSourceName: String(e.VD_CAMERA_SOURCE_NAME || e.CAMERA_SOURCE_NAME || '').trim(),
    micSourceName: String(e.VD_MIC_SOURCE_NAME || e.MIC_SOURCE_NAME || '').trim(),
    pttHotkey: String(e.VOICE_PTT_HOTKEY || '').trim(),
    requiresRavenRestart: true,
  };
}

function validatePttHotkey(hotkey) {
  const { parseAccelerator } = require('../public/macro-hotkeys');
  const parsed = parseAccelerator(hotkey);
  if (!parsed.valid) return { ok: false, error: parsed.errors.join('; ') };
  return { ok: true, value: parsed.accelerator };
}

function validateActivationMode(mode) {
  const m = parseActivationMode(mode);
  if (!ACTIVATION_MODES.has(m)) {
    return { ok: false, error: 'activationMode must be wake, ptt, or both' };
  }
  return { ok: true, value: m };
}

module.exports = {
  DEFAULT_ACTIVATION_MODE,
  ACTIVATION_MODES,
  DEFAULT_VOICE_COMMAND_TOOLS,
  voiceCommandSettingsFromEnv,
  publicVoiceCommandSettings,
  resolveVoiceCommandModel,
  parseActivationMode,
  validateActivationMode,
  validatePttHotkey,
  parseBool,
};