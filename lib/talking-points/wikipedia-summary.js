'use strict';

/**
 * Lightweight public lookup for game/topic grounding (no API key).
 */
async function fetchWikipediaSummary(title, fetchImpl) {
  const fetchFn = fetchImpl || global.fetch;
  const q = encodeURIComponent(String(title || '').trim().replace(/\s+/g, '_'));
  if (!q) return null;
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${q}`;
  try {
    const resp = await fetchFn(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'VirtualDeck/1.0 (talking-points)' },
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const extract = data && data.extract ? String(data.extract).trim() : '';
    if (!extract) return null;
    return { title: data.title || title, extract: extract.slice(0, 1200) };
  } catch {
    return null;
  }
}

module.exports = { fetchWikipediaSummary };