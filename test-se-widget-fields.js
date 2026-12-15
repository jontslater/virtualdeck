#!/usr/bin/env node
const assert = require('assert');
const { parseFieldsJson, mergeFieldData, fieldDefinitionsForUi } = require('./lib/se-widget/fields');
const { applySeEventToState, buildSessionData, defaultRuntimeState } = require('./lib/se-widget/session');
const { mapTwitchToSeEvent, buildSimulatedEvent } = require('./lib/se-widget/events');

const fields = parseFieldsJson({
  title: { type: 'text', label: 'Title', value: 'Hi' },
  hidden1: { type: 'hidden', value: 'x' },
  bad: { type: 'not-a-real-type', value: 1 },
});
assert.strictEqual(fields.ok, false);
assert.ok(fields.fields.title);
assert.strictEqual(fields.fields.bad.type, 'text');

const merged = mergeFieldData(fields.fields, { title: 'Override' });
assert.strictEqual(merged.title, 'Override');

const ui = fieldDefinitionsForUi(fields.fields);
assert.ok(ui.list.some((f) => f.key === 'title'));
assert.ok(!ui.list.some((f) => f.key === 'hidden1'));

let state = defaultRuntimeState();
state = applySeEventToState(state, 'follower-latest', { name: 'Alice', amount: 1 });
assert.strictEqual(state.counts.followerSession, 1);
const data = buildSessionData(state);
assert.strictEqual(data['follower-session'].count, 1);
assert.ok(data['follower-goal'].amount >= 1);

const mapped = mapTwitchToSeEvent('channel.cheer', { user_name: 'Bob', bits: 500 });
assert.strictEqual(mapped.listener, 'cheer-latest');
assert.strictEqual(mapped.event.amount, 500);

const sim = buildSimulatedEvent('tip');
assert.strictEqual(sim.listener, 'tip-latest');

console.log('✅ test-se-widget-fields.js passed');