/**
 * StreamElements-style {{field}} and {field} substitution in HTML/CSS/JS strings.
 * @param {string} source
 * @param {Record<string, unknown>} fieldData
 */
function applyFieldPlaceholders(source, fieldData) {
  if (!source || typeof source !== 'string') return source || '';
  const data = fieldData && typeof fieldData === 'object' ? fieldData : {};
  return source.replace(/\{\{(\w+)\}\}|\{(\w+)\}/g, (match, a, b) => {
    const key = a || b;
    if (!Object.prototype.hasOwnProperty.call(data, key)) return match;
    const val = data[key];
    if (val === null || val === undefined) return '';
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  });
}

module.exports = { applyFieldPlaceholders };