'use strict';

const { completeJsonLlm } = require('../ai-llm-client');
const { getPublicLlmSettings, readLlmApiKey } = require('../ai-llm-settings');
const { capCandidateSnippets } = require('./candidates');
const { parseRecapAiJson, dedupeRecapItems, filterTrivialItems } = require('./parse-ai-json');

const RECAP_SYSTEM = `You extract streamer commitments from Twitch stream transcript snippets.
Return JSON only: { "items": [ { "item": "short checklist line", "category": one of "next-stream plan", "shoutout owed", "giveaway or reward", "fix or setup", "follow-up with a viewer", "other", "quote": "verbatim phrase", "streamOffsetMs": number or null, "confidence": 0-1 } ] }
Omit jokes, gameplay trash talk, and "I'll be right back". Merge duplicates. Keep at most 12 items.`;

const CHEAP_MODEL_OVERRIDES = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
  xai: 'grok-2-mini',
  together: 'meta-llama/Llama-3.2-3B-Instruct-Turbo',
};

function resolveCheapModel(provider, configured) {
  const p = String(provider || 'openai').toLowerCase();
  if (configured && !/gpt-4o(?![\w-])|claude-3-5-sonnet|opus/i.test(configured)) {
    return configured;
  }
  return CHEAP_MODEL_OVERRIDES[p] || configured || 'gpt-4o-mini';
}

function formatUserPrompt(snippets) {
  const blocks = snippets.map((s, i) => {
    const off =
      s.streamOffsetMs != null ? `offset_ms=${s.streamOffsetMs}` : `t=${s.centerT}`;
    return `### Snippet ${i + 1} (${off}, score=${s.score.toFixed(2)})\n${s.text}`;
  });
  return `Transcript snippets from the streamer's mic:\n\n${blocks.join('\n\n')}`;
}

/**
 * @param {{ snippets: object[], configManager?: object }} params
 */
async function buildAiRecap(params, opts = {}) {
  const configManager = params.configManager;
  const apiKey = readLlmApiKey(configManager);
  if (!apiKey) {
    return { ok: false, error: 'NO_API_KEY' };
  }
  const settings = getPublicLlmSettings(configManager);
  const { snippets } = capCandidateSnippets(params.snippets || [], { maxTokens: 8000 });
  if (!snippets.length) {
    return { ok: true, items: [], provider: settings.provider, model: settings.model, source: 'ai' };
  }
  const model = resolveCheapModel(settings.provider, settings.model);
  const llm = await completeJsonLlm(
    {
      provider: settings.provider,
      model,
      apiKey,
      system: RECAP_SYSTEM,
      userText: formatUserPrompt(snippets),
    },
    opts,
  );
  if (!llm.ok) {
    return { ok: false, error: llm.error || 'LLM_FAILED' };
  }
  const parsed = parseRecapAiJson(llm.json);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, raw: llm.json };
  }
  const items = filterTrivialItems(dedupeRecapItems(parsed.items));
  return {
    ok: true,
    items,
    provider: llm.provider,
    model: llm.model,
    source: 'ai',
  };
}

module.exports = {
  RECAP_SYSTEM,
  buildAiRecap,
  resolveCheapModel,
  formatUserPrompt,
};