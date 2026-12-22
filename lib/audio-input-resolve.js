/**
 * Resolve microphone / desktop audio inputs in a streaming app source list.
 */

const MIC_HINTS = ['mic', 'microphone', 'aux', 'voice', 'audio in', 'input capture'];
const DESKTOP_HINTS = ['desktop', 'output capture', 'game', 'system audio'];

function normalizeName(s) {
  return String(s || '').trim().toLowerCase();
}

function scoreHints(name, hints) {
  const n = normalizeName(name);
  let score = 0;
  for (const hint of hints) {
    if (n.includes(hint)) score += 10;
  }
  return score;
}

/**
 * @param {Array<{ name?: string, sourceId?: string, id?: string, type?: string, kind?: string, inputKind?: string }>} items
 * @param {{ preferredName?: string, role?: 'mic'|'desktop' }} opts
 */
function resolveAudioInput(items, opts = {}) {
  const list = (items || []).filter((i) => i && (i.name || i.sourceId || i.id));
  if (!list.length) return { ok: false, error: 'No audio inputs found in the connected streaming app' };

  const preferred = normalizeName(opts.preferredName);
  if (preferred) {
    const exact = list.find((i) => normalizeName(i.name) === preferred);
    if (exact) return { ok: true, item: exact };
    const partial = list.filter(
      (i) => {
        const n = normalizeName(i.name);
        return n.includes(preferred) || preferred.includes(n);
      },
    );
    if (partial.length === 1) return { ok: true, item: partial[0] };
    if (partial.length > 1) {
      return {
        ok: false,
        ambiguous: true,
        matches: partial.map((i) => i.name),
        error: `More than one audio source matches "${opts.preferredName}": ${partial.map((i) => i.name).join(', ')}`,
      };
    }
  }

  const role = opts.role || 'mic';
  const hints = role === 'desktop' ? DESKTOP_HINTS : MIC_HINTS;
  const scored = list.map((item) => {
    let score = scoreHints(item.name, hints);
    const type = normalizeName(item.type || item.kind || item.inputKind || '');
    if (role === 'mic' && type.includes('input')) score += 15;
    if (role === 'desktop' && type.includes('output')) score += 15;
    return { item, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || best.score <= 0) {
    if (role === 'mic' && list.length === 1) return { ok: true, item: list[0], inferred: true };
    return {
      ok: false,
      error: `Could not find a ${role === 'desktop' ? 'desktop' : 'microphone'} audio source. Set VD_MIC_SOURCE_NAME in voice settings or name your mic clearly (e.g. "Mic/Aux").`,
    };
  }
  const tied = scored.filter((s) => s.score === best.score && s.item !== best.item);
  if (tied.length) {
    return {
      ok: false,
      ambiguous: true,
      matches: [best, ...tied].map((s) => s.item.name),
      error: `More than one ${role} audio source found: ${[best, ...tied].map((s) => s.item.name).join(', ')}`,
    };
  }
  return { ok: true, item: best.item, inferred: true };
}

function preferredMicNameFromEnv(env) {
  const e = env || {};
  return String(e.VD_MIC_SOURCE_NAME || e.MIC_SOURCE_NAME || '').trim() || undefined;
}

module.exports = { resolveAudioInput, MIC_HINTS, DESKTOP_HINTS, preferredMicNameFromEnv };