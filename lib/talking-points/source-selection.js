'use strict';

const { GAME_CATEGORY_ID, normalizeCategoryList } = require('./categories');

/**
 * Pick which fact source to use for this reminder.
 * Game category is prioritized when enabled and a game name is present.
 */
function pickTalkingPointSource(settings, context) {
  const gameName = context && context.gameName ? String(context.gameName).trim() : '';
  const gameFactsOn = settings.gameFactsEnabled !== false;
  const categories = normalizeCategoryList(settings.categories);

  if (gameFactsOn && gameName) {
    return { kind: 'game', categoryId: GAME_CATEGORY_ID, topic: gameName };
  }

  const pool = categories.filter((c) => c !== GAME_CATEGORY_ID);
  const custom = settings.customTopic ? String(settings.customTopic).trim() : '';
  if (custom) {
    return { kind: 'custom', categoryId: 'custom', topic: custom };
  }

  if (!pool.length) {
    return { kind: 'general', categoryId: 'gaming', topic: 'video games' };
  }

  const idx = typeof context.pickIndex === 'number' ? context.pickIndex % pool.length : 0;
  const categoryId = pool[idx];
  return { kind: 'category', categoryId, topic: categoryId };
}

module.exports = { pickTalkingPointSource };