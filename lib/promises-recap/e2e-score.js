'use strict';

function normalizeForMatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^\w\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlap(a, b) {
  const ta = new Set(normalizeForMatch(a).split(' ').filter(Boolean));
  const tb = new Set(normalizeForMatch(b).split(' ').filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter += 1;
  return inter / Math.max(ta.size, tb.size);
}

/**
 * @param {{ promises: {id, phrase}[], decoys: {id, phrase}[] }} groundTruth
 * @param {{ text: string }[]} transcriptChunks
 * @param {{ item: string, quote?: string }[]} recapItems
 */
function scorePromisesE2e(groundTruth, transcriptChunks, recapItems) {
  const transcriptText = (transcriptChunks || []).map((c) => c.text).join('\n');
  const recapText = (recapItems || []).map((i) => `${i.item} ${i.quote || ''}`).join('\n');

  const promiseHits = [];
  const promiseMisses = [];
  for (const p of groundTruth.promises || []) {
    const bestChunk = Math.max(
      0,
      ...(transcriptChunks || []).map((c) => tokenOverlap(c.text, p.phrase)),
    );
    const bestRecap = Math.max(
      0,
      ...(recapItems || []).map((i) =>
        Math.max(tokenOverlap(i.item, p.phrase), tokenOverlap(i.quote || '', p.phrase)),
      ),
    );
    const hit = bestRecap >= 0.45 || bestChunk >= 0.5;
    (hit ? promiseHits : promiseMisses).push({
      id: p.id,
      phrase: p.phrase,
      bestChunk,
      bestRecap,
    });
  }

  const decoyLeaks = [];
  for (const d of groundTruth.decoys || []) {
    const recapLeaks = (recapItems || []).filter(
      (i) =>
        tokenOverlap(i.item, d.phrase) >= 0.55 || tokenOverlap(i.quote || '', d.phrase) >= 0.55,
    );
    if (recapLeaks.length) {
      decoyLeaks.push({ id: d.id, phrase: d.phrase, items: recapLeaks.map((x) => x.item) });
    }
  }

  return {
    promisesCaught: promiseHits.length,
    promisesTotal: (groundTruth.promises || []).length,
    promiseHits,
    promiseMisses,
    decoyLeaks: decoyLeaks.length,
    decoyLeakDetails: decoyLeaks,
    transcriptLength: transcriptText.length,
    recapCount: (recapItems || []).length,
  };
}

module.exports = { scorePromisesE2e, tokenOverlap, normalizeForMatch };