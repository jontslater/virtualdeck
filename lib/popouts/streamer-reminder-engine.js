'use strict';

const { normalizeReminderCustomization } = require('./reminder-settings');

/**
 * Pure trigger checks for streamer reminders (interval + low talk time).
 */
function createReminderTriggerState() {
  return {
    firedAt: new Map(),
    pickCounter: 0,
  };
}

function shouldFireIntervalReminder(item, state, now = Date.now()) {
  if (!item || item.triggerType !== 'interval') return false;
  const mins = Number(item.intervalMinutes) || 0;
  if (mins <= 0) return false;
  const key = item.id || item.text;
  const last = state.firedAt.get(key) || 0;
  if (now - last < mins * 60000) return false;
  state.firedAt.set(key, now);
  return true;
}

function shouldFireTalkingReminder(item, state, talkTracker, settings, now = Date.now()) {
  if (!item || item.triggerType !== 'talking') return false;
  const minPct = settings.minTalkPercent != null ? settings.minTalkPercent : 8;
  if (!talkTracker || !talkTracker.isBelowTalkThreshold(minPct)) return false;
  const key = item.id || item.text;
  const last = state.firedAt.get(key) || 0;
  if (now - last < 120000) return false;
  state.firedAt.set(key, now);
  return true;
}

function collectDueReminders(settingsRaw, talkTracker, state, now = Date.now()) {
  const settings = normalizeReminderCustomization(settingsRaw);
  const due = [];
  for (const item of settings.items) {
    if (shouldFireIntervalReminder(item, state, now)) due.push(item);
    else if (shouldFireTalkingReminder(item, state, talkTracker, settings, now)) due.push(item);
  }
  state.pickCounter += 1;
  return { settings, due, pickIndex: state.pickCounter };
}

module.exports = {
  createReminderTriggerState,
  shouldFireIntervalReminder,
  shouldFireTalkingReminder,
  collectDueReminders,
};