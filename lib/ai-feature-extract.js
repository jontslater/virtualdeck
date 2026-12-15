/**
 * Reusable extract → validate → preview payload for AI-assisted feature setup.
 */

function buildConfirmPreview({ featureId, title, fields, raw, notes }) {
  return {
    featureId,
    title: title || 'Review extracted settings',
    fields: Array.isArray(fields) ? fields : [],
    raw: raw || null,
    notes: notes || [],
  };
}

function normalizeFieldList(fields) {
  return (fields || [])
    .filter((f) => f && f.key)
    .map((f) => ({
      key: String(f.key),
      label: String(f.label || f.key),
      value: f.value,
      type: f.type || 'text',
      group: f.group || '',
      editable: f.editable !== false,
    }));
}

function previewFieldsToObject(fields) {
  const out = {};
  for (const f of normalizeFieldList(fields)) {
    if (f.type === 'boolean') out[f.key] = Boolean(f.value);
    else if (f.type === 'number') {
      const n = Number(f.value);
      out[f.key] = Number.isFinite(n) ? n : 0;
    } else out[f.key] = f.value;
  }
  return out;
}

module.exports = {
  buildConfirmPreview,
  normalizeFieldList,
  previewFieldsToObject,
};