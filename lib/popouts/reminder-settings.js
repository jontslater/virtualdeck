'use strict';

const { normalizeCategoryList } = require('../talking-points/categories');

function normalizeReminderCustomization(raw) {
  const c = raw && typeof raw === 'object' ? { ...raw } : {};
  const mode = c.reminderMode === 'talking_points' ? 'talking_points' : 'talk';
  return {
    ...c,
    reminderMode: mode,
    gameFactsEnabled: c.gameFactsEnabled !== false,
    categories: normalizeCategoryList(c.categories),
    customTopic: c.customTopic ? String(c.customTopic).trim() : '',
    familyFriendly: c.familyFriendly !== false,
    factLength: c.factLength === 'medium' ? 'medium' : 'short',
    noRepeatInSession: c.noRepeatInSession !== false,
    items: Array.isArray(c.items) ? c.items : [],
    vadWindowMinutes: Number(c.vadWindowMinutes) || 5,
    minTalkPercent: c.minTalkPercent != null ? Number(c.minTalkPercent) : 8,
    vadThreshold: typeof c.vadThreshold === 'number' ? c.vadThreshold : 0.018,
  };
}

function isTalkingPointsAllowed(canUseAiAssistant) {
  if (typeof canUseAiAssistant !== 'function') return false;
  return !!canUseAiAssistant().allowed;
}

module.exports = {
  normalizeReminderCustomization,
  isTalkingPointsAllowed,
};