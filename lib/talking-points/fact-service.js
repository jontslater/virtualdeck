'use strict';

const path = require('path');
const fs = require('fs');
const offlineFacts = require('./offline-facts.json');
const { hashFactText } = require('./fact-hash');
const { pickTalkingPointSource } = require('./source-selection');
const { fetchWikipediaSummary } = require('./wikipedia-summary');
const { completeWithLlm } = require('./llm-complete');

function lengthHint(kind) {
  return kind === 'medium' ? 'Use 2 short sentences (under 240 characters total).' : 'One sentence under 140 characters.';
}

function pickOfflineFact(categoryId, usedHashes, pickIndex = 0) {
  const list = offlineFacts[categoryId] || offlineFacts.gaming || [];
  if (!list.length) return null;
  for (let i = 0; i < list.length; i++) {
    const fact = list[(pickIndex + i) % list.length];
    const h = hashFactText(fact);
    if (!usedHashes.has(h)) return { text: fact, hash: h, source: 'offline' };
  }
  return null;
}

function buildPrompt({ topic, grounding, familyFriendly, factLength }) {
  const ff = familyFriendly !== false ? 'Keep it family-friendly (no slurs, explicit sex, or graphic violence).' : '';
  return {
    system:
      'You write short "Did you know?" talking points for live streamers. ' +
      'Only state facts you are confident about. If unsure, output exactly SKIP. ' +
      'Do not invent statistics, release dates, or quotes. ' +
      ff,
    user:
      `Topic: ${topic}\n` +
      (grounding ? `Reference summary (may be incomplete):\n${grounding}\n` : '') +
      `${lengthHint(factLength)}\n` +
      'Return only the fact sentence(s), no label.',
  };
}

async function generateTalkingPointFact(deps, settings, context) {
  const usedHashes = context.usedHashes || new Set();
  const source = pickTalkingPointSource(settings, context);
  const topicLabel =
    source.kind === 'game'
      ? `the video game "${source.topic}"`
      : source.kind === 'custom'
        ? source.topic
        : source.topic.replace(/_/g, ' ');

  let grounding = '';
  if (source.kind === 'game' || source.kind === 'custom') {
    const wiki = await fetchWikipediaSummary(source.topic, deps.fetch);
    if (wiki && wiki.extract) grounding = wiki.extract;
  }

  const readEnv = deps.readLlmEnv || (() => ({}));
  const env = readEnv();
  const aiAllowed = deps.canUseAi && deps.canUseAi();
  const hasKey = !!(env.apiKey && String(env.apiKey).trim());

  if (aiAllowed && hasKey) {
    const prompt = buildPrompt({
      topic: topicLabel,
      grounding,
      familyFriendly: settings.familyFriendly,
      factLength: settings.factLength,
    });
    const llm = await completeWithLlm(
      {
        provider: env.provider,
        apiKey: env.apiKey,
        model: env.model,
        system: prompt.system,
        user: prompt.user,
      },
      { request: deps.httpsRequest },
    );
    if (llm.ok && llm.text && llm.text.toUpperCase() !== 'SKIP') {
      const cleaned = llm.text.replace(/^did you know[:\s]*/i, '').trim();
      const h = hashFactText(cleaned);
      if (!usedHashes.has(h)) {
        return {
          text: cleaned,
          hash: h,
          source: 'ai',
          categoryId: source.categoryId,
        };
      }
    }
  }

  const offline = pickOfflineFact(
    source.categoryId in offlineFacts ? source.categoryId : 'gaming',
    usedHashes,
    context.pickIndex || 0,
  );
  if (offline) return { ...offline, categoryId: source.categoryId };
  return {
    text: 'Streams go better when you narrate what you are doing — even small decisions keep chat engaged.',
    hash: hashFactText('fallback-narration'),
    source: 'offline',
    categoryId: 'gaming',
  };
}

function formatReminderPayload(mode, factOrText, reminderId) {
  if (mode === 'talking_points') {
    return {
      id: reminderId,
      mode,
      title: 'Did you know…?',
      body: factOrText,
      canSkip: true,
    };
  }
  return {
    id: reminderId,
    mode: 'talk',
    title: null,
    body: factOrText,
    canSkip: false,
  };
}

function loadOfflineFactsForTest() {
  const p = path.join(__dirname, 'offline-facts.json');
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

module.exports = {
  generateTalkingPointFact,
  formatReminderPayload,
  pickOfflineFact,
  loadOfflineFactsForTest,
};