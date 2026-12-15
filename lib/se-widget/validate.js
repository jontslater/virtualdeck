const MAX_WIDGET_JS_BYTES = 512 * 1024;
const MAX_WIDGET_HTML_BYTES = 256 * 1024;
const MAX_WIDGET_CSS_BYTES = 256 * 1024;
const BLOCKED_JS_PATTERNS = [
  /require\s*\(/i,
  /process\.env/i,
  /child_process/i,
  /electron/i,
  /fs\.read/i,
  /__dirname/i,
  /\bFunction\s*\(/,
];

/**
 * @param {{ html: string, css: string, js: string }} pack
 * @returns {{ ok: boolean, errors?: string[] }}
 */
function validateWidgetPack(pack) {
  const errors = [];
  if (!pack) return { ok: false, errors: ['No widget pack'] };

  if (Buffer.byteLength(pack.html || '', 'utf8') > MAX_WIDGET_HTML_BYTES) {
    errors.push('HTML file exceeds size limit');
  }
  if (Buffer.byteLength(pack.css || '', 'utf8') > MAX_WIDGET_CSS_BYTES) {
    errors.push('CSS file exceeds size limit');
  }
  if (Buffer.byteLength(pack.js || '', 'utf8') > MAX_WIDGET_JS_BYTES) {
    errors.push('JavaScript file exceeds size limit');
  }

  for (const pattern of BLOCKED_JS_PATTERNS) {
    if (pattern.test(pack.js || '')) {
      errors.push(`Widget JavaScript contains disallowed pattern: ${pattern.source}`);
      break;
    }
  }

  return { ok: errors.length === 0, errors: errors.length ? errors : undefined };
}

module.exports = { validateWidgetPack, MAX_WIDGET_JS_BYTES };