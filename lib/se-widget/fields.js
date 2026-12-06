/**
 * Parse and validate StreamElements fields.json objects.
 */

const SUPPORTED_FIELD_TYPES = new Set([
  'text',
  'checkbox',
  'colorpicker',
  'number',
  'slider',
  'dropdown',
  'image-input',
  'video-input',
  'sound-input',
  'googleFont',
  'button',
  'hidden',
]);

/**
 * @param {unknown} raw
 * @returns {{ ok: boolean, fields?: Record<string, object>, errors?: string[] }}
 */
function parseFieldsJson(raw) {
  const errors = [];
  if (raw == null) {
    return { ok: false, errors: ['fields.json is empty'] };
  }
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      return { ok: false, errors: [`fields.json is not valid JSON: ${e.message}`] };
    }
  }
  if (typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['fields.json must be a JSON object'] };
  }
  const fields = {};
  for (const [key, def] of Object.entries(obj)) {
    if (!def || typeof def !== 'object') {
      errors.push(`Field "${key}" must be an object`);
      continue;
    }
    let type = def.type;
    if (!type || typeof type !== 'string') type = 'text';
    if (!SUPPORTED_FIELD_TYPES.has(type)) {
      errors.push(`Field "${key}" has unsupported type "${type}" (using text)`);
      type = 'text';
    }
    fields[key] = {
      ...def,
      type,
      label: def.label != null ? String(def.label) : key,
      value: def.value,
    };
  }
  if (Object.keys(fields).length === 0) {
    errors.push('fields.json has no field definitions');
  }
  return { ok: errors.length === 0, fields, errors: errors.length ? errors : undefined };
}

/**
 * Build default fieldData from field definitions.
 * @param {Record<string, object>} fields
 */
function defaultFieldData(fields) {
  const out = {};
  for (const [key, def] of Object.entries(fields || {})) {
    out[key] = def.value;
  }
  return out;
}

/**
 * Merge saved values over defaults.
 * @param {Record<string, object>} fields
 * @param {Record<string, unknown>} saved
 */
function mergeFieldData(fields, saved) {
  const base = defaultFieldData(fields);
  if (!saved || typeof saved !== 'object') return base;
  return { ...base, ...saved };
}

/**
 * UI metadata for renderer form generation.
 * @param {Record<string, object>} fields
 */
function fieldDefinitionsForUi(fields) {
  const list = [];
  const groups = new Map();
  for (const [key, def] of Object.entries(fields || {})) {
    if (def.type === 'hidden' || def.type === 'button') continue;
    const entry = {
      key,
      type: def.type,
      label: def.label || key,
      value: def.value,
      group: def.group || '',
      min: def.min,
      max: def.max,
      step: def.step,
      options: def.options,
      multiple: def.multiple,
    };
    list.push(entry);
    const g = entry.group || '';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(entry);
  }
  return { list, groups: Object.fromEntries(groups) };
}

module.exports = {
  SUPPORTED_FIELD_TYPES,
  parseFieldsJson,
  defaultFieldData,
  mergeFieldData,
  fieldDefinitionsForUi,
};