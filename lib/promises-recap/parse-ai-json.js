'use strict';

const VALID_CATEGORIES = new Set([
  'next-stream plan',
  'shoutout owed',
  'giveaway or reward',
  'fix or setup',
  'follow-up with a viewer',
  'other',
]);

function normalizeCategory(raw) {
  const c = String(raw || '')
    .trim()
    .toLowerCase();
  if (VALID_CATEGORIES.has(c)) return c;
  if (c.includes('next') && c.includes('stream')) return 'next-stream plan';
  if (c.includes('shout')) return 'shoutout owed';
  if (c.includes('giveaway') || c.includes('reward') || c.includes('goal')) return 'giveaway or reward';
  if (c.includes('fix') || c.includes('setup') || c.includes('mic')) return 'fix or setup';
  if (c.includes('viewer') || c.includes('follow')) return 'follow-up with a viewer';
  return 'other';
}

/**
 * @param {unknown} json
 * @returns {{ ok: true, items: object[] } | { ok: false, error: string }}
 */
function parseRecapAiJson(json) {
  if (!json || typeof json !== 'object') {
    return { ok: false, error: 'invalid_json' };
  }
  const rawItems = Array.isArray(json.items)
    ? json.items
    : Array.isArray(json.promises)
      ? json.promises
      : null;
  if (!rawItems) {
    return { ok: false, error: 'missing_items_array' };
  }
  const items = [];
  for (const row of rawItems) {
    if (!row || typeof row !== 'object') continue;
    const item = String(row.item || row.title || '').trim();
    if (!item || item.length < 3) continue;
    const quote = String(row.quote || row.quotedLine || row.line || '').trim();
    const confidence = Number(row.confidence);
    const conf = Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : 0.5;
    let streamOffsetMs = row.streamOffsetMs != null ? Number(row.streamOffsetMs) : null;
    if (streamOffsetMs != null && !Number.isFinite(streamOffsetMs)) streamOffsetMs = null;
    items.push({
      id: row.id || `p-${items.length + 1}`,
      item,
      category: normalizeCategory(row.category),
      quote,
      streamOffsetMs,
      confidence: conf,
      checked: false,
    });
  }
  return { ok: true, items };
}

function dedupeRecapItems(items) {
  const out = [];
  const seen = new Set();
  for (const it of items || []) {
    const key = `${it.category}::${String(it.item).toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(it);
  }
  return out;
}

function filterTrivialItems(items) {
  const trivial = /^(thanks|thank you|lol|ok|okay|yeah|yep|nope)\.?$/i;
  return (items || []).filter((it) => !trivial.test(String(it.item).trim()));
}

module.exports = {
  VALID_CATEGORIES,
  parseRecapAiJson,
  dedupeRecapItems,
  filterTrivialItems,
  normalizeCategory,
};