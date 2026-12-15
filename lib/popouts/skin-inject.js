/**
 * Build injected skin CSS (mirrors ThemeManager.injectSkinStyles in public/script.js).
 */

function normalizeFontFamilyInComponents(property, value) {
  if (property.toLowerCase() !== 'font-family' || typeof value !== 'string') {
    return value;
  }
  const forceRoboto = false;
  if (forceRoboto) return "'Roboto', sans-serif";
  if (/Courier New|Courier|monospace/i.test(value)) {
    return "'Roboto Mono', 'Courier New', monospace";
  }
  return value;
}

function buildSkinInjectCss(skinData, { stripBackgroundImages = true } = {}) {
  if (!skinData || typeof skinData !== 'object') return '';
  let cssContent = '';

  if (skinData.variables && typeof skinData.variables === 'object') {
    cssContent += ':root {\n';
    for (const [key, value] of Object.entries(skinData.variables)) {
      const varName = key.startsWith('--') ? key : `--${key}`;
      cssContent += `  ${varName}: ${value};\n`;
    }
    cssContent += '}\n';
  }

  if (skinData.css && typeof skinData.css === 'string') {
    let skinCss = skinData.css;
    if (stripBackgroundImages) {
      skinCss = skinCss.replace(
        /background-image\s*:\s*url\([^)]+\)\s*;?/gi,
        '/* optional skin asset omitted */',
      );
    }
    cssContent += skinCss;
  }

  if (skinData.components && typeof skinData.components === 'object') {
    for (const [selector, styles] of Object.entries(skinData.components)) {
      if (typeof styles !== 'object') continue;
      cssContent += `${selector} {\n`;
      for (const [property, value] of Object.entries(styles)) {
        if (
          stripBackgroundImages &&
          typeof value === 'string' &&
          property.toLowerCase() === 'background-image' &&
          /^url\(/i.test(value)
        ) {
          continue;
        }
        const normalized =
          property.toLowerCase() === 'font-family'
            ? normalizeFontFamilyInComponents(property, value)
            : value;
        cssContent += `  ${property}: ${normalized};\n`;
      }
      cssContent += '}\n';
    }
  }

  if (skinData.css && typeof skinData.css === 'string') {
    cssContent = cssContent.replace(/font-family\s*:\s*([^;]+);/gi, (match, p1) => {
      if (/Courier New|Courier|monospace/i.test(p1)) {
        return "font-family: 'Roboto Mono', 'Courier New', monospace;";
      }
      return `font-family: ${p1};`;
    });
  }

  return cssContent;
}

const BUILT_IN_THEMES = ['dark', 'light', 'red', 'purple', 'blue', 'darkpop'];

function isBuiltInTheme(themeName) {
  return BUILT_IN_THEMES.includes(themeName);
}

module.exports = {
  BUILT_IN_THEMES,
  isBuiltInTheme,
  buildSkinInjectCss,
};