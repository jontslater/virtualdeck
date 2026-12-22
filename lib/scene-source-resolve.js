/**
 * Resolve which scene item / layer is the streamer's camera.
 */

const CAMERA_HINTS = ['webcam', 'camera', 'cam', 'face', 'video capture', 'capture', 'droidcam', 'elgato'];

function normalizeName(s) {
  return String(s || '').trim().toLowerCase();
}

/**
 * @param {Array<{ name?: string, id?: string, kind?: string }>} items
 * @param {{ preferredName?: string, sourceName?: string }} opts
 */
function resolveCameraSource(items, opts = {}) {
  const list = (items || []).filter((i) => i && i.name);
  if (!list.length) return { ok: false, error: 'No sources in the current program scene' };

  const preferred = normalizeName(opts.preferredName || opts.sourceName);
  if (preferred) {
    const exact = list.find((i) => normalizeName(i.name) === preferred);
    if (exact) return { ok: true, item: exact };
    const partial = list.filter(
      (i) => normalizeName(i.name).includes(preferred) || preferred.includes(normalizeName(i.name)),
    );
    if (partial.length === 1) return { ok: true, item: partial[0] };
    if (partial.length > 1) {
      return {
        ok: false,
        ambiguous: true,
        matches: partial.map((i) => i.name),
        error: `More than one source matches "${opts.preferredName || opts.sourceName}": ${partial.map((i) => i.name).join(', ')}`,
      };
    }
  }

  const scored = list.map((item) => {
    const name = normalizeName(item.name);
    let score = 0;
    for (const hint of CAMERA_HINTS) {
      if (name.includes(hint)) score += 10;
    }
    if (item.kind && String(item.kind).toLowerCase().includes('video')) score += 5;
    return { item, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (best.score > 0) {
    const tied = scored.filter((s) => s.score === best.score && s.item.id !== best.item.id);
    if (tied.length) {
      return {
        ok: false,
        ambiguous: true,
        matches: [best, ...tied].map((s) => s.item.name),
        error: `More than one camera-like source found: ${[best, ...tied].map((s) => s.item.name).join(', ')}. Set your camera source name in AI settings.`,
      };
    }
    return { ok: true, item: best.item, inferred: true };
  }

  return {
    ok: false,
    error: `Could not find a camera source. Name your webcam clearly (e.g. "Webcam") or set VD_CAMERA_SOURCE_NAME in Raven settings. Sources: ${list.map((i) => i.name).slice(0, 8).join(', ')}`,
  };
}

module.exports = { resolveCameraSource, CAMERA_HINTS };