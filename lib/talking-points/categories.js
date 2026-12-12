'use strict';

/** Built-in talking-point categories (offline pack id = key). */
const TALKING_POINT_CATEGORIES = [
  { id: 'gaming', label: 'Gaming history' },
  { id: 'science', label: 'Science' },
  { id: 'space', label: 'Space' },
  { id: 'animals', label: 'Animals' },
  { id: 'history', label: 'History' },
  { id: 'food', label: 'Food' },
  { id: 'movies_tv', label: 'Movies & TV' },
  { id: 'sports', label: 'Sports' },
  { id: 'weird', label: 'Weird & fun facts' },
];

const GAME_CATEGORY_ID = 'game';

function normalizeCategoryList(raw) {
  const allowed = new Set(TALKING_POINT_CATEGORIES.map((c) => c.id));
  if (!Array.isArray(raw)) return TALKING_POINT_CATEGORIES.map((c) => c.id);
  const out = [];
  for (const id of raw) {
    const s = String(id || '').trim();
    if (s && allowed.has(s) && !out.includes(s)) out.push(s);
  }
  return out.length ? out : TALKING_POINT_CATEGORIES.map((c) => c.id);
}

module.exports = {
  TALKING_POINT_CATEGORIES,
  GAME_CATEGORY_ID,
  normalizeCategoryList,
};