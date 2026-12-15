#!/usr/bin/env node
/**
 * Anonymous usage-stats: client throttle/opt-out/payload + server aggregation.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const {
  ensureUsageStatsIdentity,
  shouldSendUsagePing,
  markUsagePingSent,
  patchUsageStatsInPreferences,
  getUsageStatsState,
  formatLocalDay,
  USAGE_STATS_STATE_VERSION,
} = require('./lib/usage-stats/state');
const { buildUsageStatsPayload, USAGE_STATS_PAYLOAD_KEYS } = require('./lib/usage-stats/ping');
const { getUsageStatsPingUrl, DEFAULT_PING_URL } = require('./lib/usage-stats/config');
const {
  aggregateUsageStats,
  addDays,
  listDaysEndingAt,
} = require('./feedback-ingest/lib/usage-stats-aggregate');

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
const pre = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
const uiSrc = fs.readFileSync(path.join(__dirname, 'public/usage-stats-ui.js'), 'utf8');

assert.strictEqual(USAGE_STATS_STATE_VERSION, 1);
assert.ok(html.includes('usage-stats-enabled-checkbox'), 'privacy toggle in Preferences');
assert.ok(html.includes('Share anonymous usage stats'), 'toggle label');
assert.ok(html.includes('preferences-privacy-section'), 'privacy section id');
assert.ok(html.includes('about-privacy-note'), 'help/about privacy note');
assert.ok(html.includes('usage-stats-ui.js'), 'usage-stats-ui script tag');
assert.ok(pre.includes('usageStatsGetState'), 'preload get state');
assert.ok(pre.includes('usageStatsSetEnabled'), 'preload set enabled');
assert.ok(mainSrc.includes('maybeSendUsageStatsPing'), 'main launches ping');
assert.ok(mainSrc.includes('usage-stats-set-enabled'), 'main IPC opt-out');
assert.ok(uiSrc.includes('Open Preferences'), 'one-time notice links to Preferences');

// Identity + defaults
let prefs = {};
({ preferences: prefs } = ensureUsageStatsIdentity(prefs, Date.parse('2026-03-15T12:00:00')));
const state = getUsageStatsState(prefs);
assert.ok(state.installId && state.installId.length >= 32);
assert.strictEqual(state.firstRunDay, formatLocalDay(Date.parse('2026-03-15T12:00:00')));
assert.strictEqual(state.enabled, true);
assert.strictEqual(state.privacyNoticeShown, false);

const installId = state.installId;
({ preferences: prefs } = ensureUsageStatsIdentity(prefs, Date.parse('2026-03-20T12:00:00')));
assert.strictEqual(getUsageStatsState(prefs).installId, installId, 'install id stable');
assert.strictEqual(getUsageStatsState(prefs).firstRunDay, state.firstRunDay, 'first-run day stable');

// Once-per-day throttle
assert.strictEqual(shouldSendUsagePing(getUsageStatsState(prefs), Date.parse('2026-03-15T08:00:00')), true);
prefs = markUsagePingSent(prefs, Date.parse('2026-03-15T08:00:00'));
assert.strictEqual(shouldSendUsagePing(getUsageStatsState(prefs), Date.parse('2026-03-15T20:00:00')), false);
assert.strictEqual(shouldSendUsagePing(getUsageStatsState(prefs), Date.parse('2026-03-16T01:00:00')), true);

// Opt-out stops pings immediately
prefs = patchUsageStatsInPreferences(prefs, { enabled: false });
assert.strictEqual(shouldSendUsagePing(getUsageStatsState(prefs), Date.parse('2026-03-16T01:00:00')), false);
prefs = patchUsageStatsInPreferences(prefs, { enabled: true });
assert.strictEqual(shouldSendUsagePing(getUsageStatsState(prefs), Date.parse('2026-03-16T01:00:00')), true);

// Payload: only allowed fields, nothing extra
const built = buildUsageStatsPayload(getUsageStatsState(prefs), {
  appVersion: '1.2.7',
  platform: 'win32',
  proLicense: true,
});
assert.strictEqual(built.ok, true);
assert.deepStrictEqual(Object.keys(built.payload).sort(), [...USAGE_STATS_PAYLOAD_KEYS].sort());
assert.strictEqual(built.payload.installId, installId);
assert.strictEqual(built.payload.appVersion, '1.2.7');
assert.strictEqual(built.payload.platform, 'win32');
assert.strictEqual(built.payload.proLicense, true);
assert.ok(!('email' in built.payload));
assert.ok(!('twitch' in built.payload));
assert.ok(!('username' in built.payload));
assert.ok(!('ip' in built.payload));
assert.ok(!('userAgent' in built.payload));

const bad = buildUsageStatsPayload({ installId: '', firstRunDay: '2026-01-01' }, {});
assert.strictEqual(bad.ok, false);

const url = getUsageStatsPingUrl();
assert.ok(/^https:\/\//.test(url), url);
assert.strictEqual(DEFAULT_PING_URL, 'https://virtualdeck.app/api/ping');

// Server aggregation + retention
const endDay = '2026-03-15';
const activeByDay = new Map();
const firstSeenByInstall = new Map();
// D30-mature cohort (30 days before end): 10 installs, 4 return D1, 2 D7, 1 D30
const cohort = addDays(endDay, -30); // 2026-02-13
for (let i = 0; i < 10; i += 1) {
  const id = `id-${i}`;
  firstSeenByInstall.set(id, cohort);
  if (!activeByDay.has(cohort)) activeByDay.set(cohort, new Set());
  activeByDay.get(cohort).add(id);
}
for (let i = 0; i < 4; i += 1) {
  const d1 = addDays(cohort, 1);
  if (!activeByDay.has(d1)) activeByDay.set(d1, new Set());
  activeByDay.get(d1).add(`id-${i}`);
}
for (let i = 0; i < 2; i += 1) {
  const d7 = addDays(cohort, 7);
  if (!activeByDay.has(d7)) activeByDay.set(d7, new Set());
  activeByDay.get(d7).add(`id-${i}`);
}
// endDay == cohort+30: only id-0 returns for D30; later-1 is a same-day new install
activeByDay.set(endDay, new Set(['id-0', 'later-1']));
firstSeenByInstall.set('later-1', endDay);

const stats = aggregateUsageStats(activeByDay, firstSeenByInstall, endDay, 30);
assert.strictEqual(stats.dailyActiveInstalls.length, 30);
assert.strictEqual(stats.newInstalls.length, 30);
const endActive = stats.dailyActiveInstalls.find((r) => r.day === endDay);
assert.strictEqual(endActive.count, 2);
const endNew = stats.newInstalls.find((r) => r.day === endDay);
assert.strictEqual(endNew.count, 1);
assert.strictEqual(stats.retention.d1, 0.4);
assert.strictEqual(stats.retention.d7, 0.2);
assert.strictEqual(stats.retention.d30, 0.1);
assert.deepStrictEqual(listDaysEndingAt('2026-03-03', 3), [
  '2026-03-01',
  '2026-03-02',
  '2026-03-03',
]);

// Server files exist
assert.ok(fs.existsSync(path.join(__dirname, 'feedback-ingest/api/ping.js')));
assert.ok(fs.existsSync(path.join(__dirname, 'feedback-ingest/api/stats.js')));
assert.ok(
  fs
    .readFileSync(path.join(__dirname, 'feedback-ingest/api/ping.js'), 'utf8')
    .includes('Unexpected fields'),
);
assert.ok(
  fs
    .readFileSync(path.join(__dirname, 'feedback-ingest/README.md'), 'utf8')
    .includes('USAGE_STATS_PASSWORD'),
);

console.log('✅ test-usage-stats.js passed');
