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
function collectGoogleFontFamilies(fieldData) {
  const fonts = new Set();
  const data = fieldData || {};
  for (const value of Object.values(data)) {
    if (typeof value !== 'string') continue;
    const name = value.trim();
    if (!name || /^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i.test(name)) continue;
    // Skip CSS stacks; take first family name.
    const first = name.split(',')[0].replace(/['"]/g, '').trim();
    if (first && !/^(Arial|Helvetica|Verdana|Tahoma|Trebuchet MS|Times New Roman|Georgia|Courier New|Segoe UI)$/i.test(first)) {
      fonts.add(first);
    }
  }
  return Array.from(fonts);
}

function googleFontsStylesheetHref(families) {
  if (!families.length) return '';
  const q = families
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;500;600;700`)
    .join('&');
  return `https://fonts.googleapis.com/css2?${q}&display=swap`;
}

function buildWidgetHostHtml(pack, fieldData, widgetId, options = {}) {
  const data = fieldData || {};
  const htmlBody = applyFieldPlaceholders(pack.html, data);
  const css = applyFieldPlaceholders(pack.css, data);
  const js = applyFieldPlaceholders(pack.js, data);
  const shim = loadShimScript();
  const fontHref = googleFontsStylesheetHref(collectGoogleFontFamilies(data));
  const fontLink = fontHref
    ? `<link rel="stylesheet" href="${fontHref}" />`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' ws: wss: https:; img-src * data: blob:; media-src * data: blob:;" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>VirtualDeck SE Widget</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  ${fontLink}
  <style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: ${options.previewBackground ? options.previewBackground : 'transparent'}; }
  #vd-se-stage {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 1920px;
    height: 1080px;
    transform-origin: center center;
    overflow: hidden;
  }
  ${css}
  </style>
</head>
<body data-vd-widget-id="${widgetId || ''}">
<div id="vd-se-stage">
${htmlBody}
</div>
<script>
window.__VD_SE_WIDGET_ID = ${JSON.stringify(widgetId || '')};
(function () {
  function fit() {
    var stage = document.getElementById('vd-se-stage');
    if (!stage) return;
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1;
    stage.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  }
  window.addEventListener('resize', fit);
  fit();
})();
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