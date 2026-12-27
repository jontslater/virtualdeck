/**
 * Low-cost LLM JSON interpretation for voice commands (one shot per utterance).
 */

const { completeJsonLlm } = require('./ai-llm-client');
const { readLlmApiKey } = require('./ai-llm-settings');
const { resolveVoiceCommandModel, voiceCommandSettingsFromEnv } = require('./voice-command-config');
const { normalizeLlmProviderId } = require('./ai-llm-providers');

const SYSTEM = `You interpret a live streamer's short voice command for VirtualDeck.
Return JSON only with this shape:
{
  "intent": "execute" | "none" | "clarify",
  "tool": "<snake_case tool name or null>",
  "arguments": { },
  "spokenSummary": "<short phrase for TTS>",
  "confidence": "high" | "low"
}

Rules:
- intent "execute" only when the request clearly maps to exactly one allowed tool.
- intent "none" for chat, questions, jokes, or unrelated speech — do NOT guess.
- intent "clarify" when the streamer wants an action but required details are missing.
- Never execute negated requests (e.g. "don't mute") — use intent "none" and spokenSummary explaining you ignored it.
- For raids, commercials, Twitch/Discord public posts, still choose the tool but the host app will ask for confirmation.
- twitch_start_commercial: set arguments.length to the ad duration in seconds (30–180) whenever the streamer mentions seconds, minutes, or a number (e.g. "60 second ad" → length 60, "3 minute commercial" → length 180). Use 60 only if they asked for an ad with no duration.
- play_sound only when the streamer is clearly ordering a sound (e.g. "play airhorn"), not casual speech about a "play" in a game.
- Prefer built-in tools over run_macro unless they explicitly name a saved macro.
- Scene names and sound names should be taken verbatim from the utterance when possible.
- Camera layout: use set_scene_source_layout with preset full, top-left, top-right, bottom-left, bottom-right, show, or hide.`;

function buildToolListForPrompt(tools) {
  return (tools || [])
    .map((t) => `- ${t.name}: ${t.description}`)
    .join('\n');
}

async function interpretVoiceCommandLlm(utterance, { tools, configManager, env }, opts = {}) {
  const envMap = env || (configManager ? configManager.readConfig() : {});
  const settings = voiceCommandSettingsFromEnv(envMap);
  const apiKey = readLlmApiKey(configManager);
  if (!apiKey) {
    return { ok: false, error: 'NO_API_KEY', message: 'Add an LLM API key in Preferences → AI provider.' };
  }
  const provider = normalizeLlmProviderId(envMap.LLM_PROVIDER);
  const model = resolveVoiceCommandModel(envMap);
  const toolBlock = buildToolListForPrompt(tools);
  const userText = `Allowed tools:\n${toolBlock}\n\nStreamer said:\n"""${String(utterance || '').trim()}"""`;
  const llm = await completeJsonLlm(
    {
      provider,
      model,
      apiKey,
      system: SYSTEM,
      userText,
    },
    opts,
  );
  if (!llm.ok) {
    return { ok: false, error: 'LLM_FAILED', message: llm.error || 'Interpretation failed' };
  }
  const j = llm.json || {};
  return {
    ok: true,
    intent: j.intent || 'none',
    tool: j.tool || null,
    arguments: j.arguments && typeof j.arguments === 'object' ? j.arguments : {},
    spokenSummary: j.spokenSummary || '',
    confidence: j.confidence || 'low',
    provider: llm.provider,
    model: llm.model,
  };
}

module.exports = { interpretVoiceCommandLlm, SYSTEM };