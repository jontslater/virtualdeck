const fs = require('fs');
const path = require('path');
const { applyFieldPlaceholders } = require('./placeholders');

let cachedShim = null;

function loadShimScript() {
  if (cachedShim) return cachedShim;
  const shimPath = path.join(__dirname, '..', '..', 'overlays', 'seWidgetRuntime', 'shim.js');
  cachedShim = fs.readFileSync(shimPath, 'utf-8');
  return cachedShim;
}

/**
 * @param {{ html: string, css: string, js: string }} pack
 * @param {Record<string, unknown>} fieldData
 * @param {string} widgetId
 */
function buildWidgetHostHtml(pack, fieldData, widgetId, options = {}) {
  const data = fieldData || {};
  const htmlBody = applyFieldPlaceholders(pack.html, data);
  const css = applyFieldPlaceholders(pack.css, data);
  const js = applyFieldPlaceholders(pack.js, data);
  const shim = loadShimScript();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' ws: wss: https:; img-src * data: blob:; media-src * data: blob:;" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>VirtualDeck SE Widget</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <style>
  html, body { margin: 0; padding: 0; width: 1920px; height: 1080px; overflow: hidden; background: ${options.previewBackground ? options.previewBackground : 'transparent'}; }
  ${css}
  </style>
</head>
<body data-vd-widget-id="${widgetId || ''}">
${htmlBody}
<script>
window.__VD_SE_WIDGET_ID = ${JSON.stringify(widgetId || '')};
</script>
<script>${shim}</script>
<script>
/* --- imported widget JS (sandboxed browser context) --- */
${js}
</script>
</body>
</html>`;
}

module.exports = { buildWidgetHostHtml, loadShimScript };