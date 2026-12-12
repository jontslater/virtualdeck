#!/usr/bin/env node
const assert = require('assert');
const {
  normalizeReminderCustomization,
  isTalkingPointsAllowed,
} = require('./lib/popouts/reminder-settings');
const { pickTalkingPointSource } = require('./lib/talking-points/source-selection');
const { hashFactText } = require('./lib/talking-points/fact-hash');
const { pickOfflineFact, generateTalkingPointFact } = require('./lib/talking-points/fact-service');
const { collectDueReminders, createReminderTriggerState } = require('./lib/popouts/streamer-reminder-engine');
const { createTalkTimeTracker, rmsToActive } = require('./lib/popouts/mic-vad');

console.log('🧪 test-talking-points.js\n');

assert.strictEqual(
  isTalkingPointsAllowed(() => ({ allowed: false })),
  false,
  'Pro gate blocks talking points without license',
);
assert.strictEqual(
  isTalkingPointsAllowed(() => ({ allowed: true })),
  true,
  'Pro gate allows talking points with aiAssistant',
);

const settings = normalizeReminderCustomization({
  reminderMode: 'talking_points',
  gameFactsEnabled: true,
  categories: ['gaming'],
  noRepeatInSession: true,
  items: [{ id: 'a', triggerType: 'interval', intervalMinutes: 5 }],
});
assert.strictEqual(settings.reminderMode, 'talking_points');
assert.ok(settings.familyFriendly);

const gamePick = pickTalkingPointSource(settings, { gameName: 'Hades' });
assert.strictEqual(gamePick.kind, 'game');
assert.strictEqual(gamePick.topic, 'Hades');

const fallbackPick = pickTalkingPointSource(
  { ...settings, gameFactsEnabled: false },
  { gameName: 'Hades', pickIndex: 1 },
);
assert.strictEqual(fallbackPick.kind, 'category');

const used = new Set();
const first = pickOfflineFact('science', used, 0);
assert.ok(first && first.text);
used.add(first.hash);
const second = pickOfflineFact('science', used, 1);
assert.ok(second && second.hash !== first.hash, 'offline picker skips used hashes');

const h1 = hashFactText('Hello World');
const h2 = hashFactText('hello world');
assert.strictEqual(h1, h2);

(async () => {
  const fact = await generateTalkingPointFact(
    {
      canUseAi: () => false,
      readLlmEnv: () => ({}),
    },
    settings,
    { gameName: '', usedHashes: new Set(), pickIndex: 0 },
  );
  assert.ok(fact.text && fact.source === 'offline', 'falls back to offline without AI');

  const state = createReminderTriggerState();
  const tracker = createTalkTimeTracker(60_000);
  const now = Date.now();
  for (let i = 0; i < 8; i++) {
    tracker.addSample(0.001, rmsToActive(0.001, 0.02), now + i * 1000);
  }
  const due = collectDueReminders(
    {
      items: [{ id: 't', triggerType: 'talking', intervalMinutes: 15 }],
      minTalkPercent: 8,
    },
    tracker,
    state,
    now + 5000,
  );
  assert.ok(due.due.length >= 1, 'low talk time triggers talking reminder');

  console.log('✅ test-talking-points.js passed');
})().catch((err) => {
  console.error('❌', err);
  process.exit(1);
});