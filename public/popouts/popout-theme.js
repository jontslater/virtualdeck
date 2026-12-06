(function () {
  const STORAGE_KEY = 'virtualdeck-theme-v1';
  const BUILT_IN_THEMES = ['dark', 'light', 'red', 'purple', 'blue', 'darkpop'];
  let applyGeneration = 0;

  function removeCurrentSkin() {
    const existing = document.getElementById('vd-skin-styles');
    if (existing) existing.remove();
  }

  function injectSkinStyles(skinData) {
    removeCurrentSkin();
    if (!skinData) return;
    const skinStyle = document.createElement('style');
    skinStyle.id = 'vd-skin-styles';
    skinStyle.type = 'text/css';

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
      skinCss = skinCss.replace(
        /background-image\s*:\s*url\([^)]+\)\s*;?/gi,
        '/* optional skin asset omitted */',
      );
      cssContent += skinCss;
    }

    if (skinData.components && typeof skinData.components === 'object') {
      for (const [selector, styles] of Object.entries(skinData.components)) {
        if (typeof styles !== 'object') continue;
        cssContent += `${selector} {\n`;
        for (const [property, value] of Object.entries(styles)) {
          if (
            typeof value === 'string' &&
            property.toLowerCase() === 'background-image' &&
            /^url\(/i.test(value)
          ) {
            continue;
          }
          if (property.toLowerCase() === 'font-family' && typeof value === 'string') {
            const forceRoboto = localStorage.getItem('forceRobotoUI') === 'true';
            if (forceRoboto) {
              cssContent += `  ${property}: 'Roboto', sans-serif;\n`;
            } else if (/Courier New|Courier|monospace/i.test(value)) {
              cssContent += `  ${property}: 'Roboto Mono', 'Courier New', monospace;\n`;
            } else {
              cssContent += `  ${property}: ${value};\n`;
            }
          } else {
            cssContent += `  ${property}: ${value};\n`;
          }
        }
        cssContent += '}\n';
      }
    }

    const forceRoboto = localStorage.getItem('forceRobotoUI') === 'true';
    if (forceRoboto) {
      cssContent = cssContent.replace(/font-family\s*:\s*([^;]+);/gi, () =>
        "font-family: 'Roboto', sans-serif;",
      );
    } else {
      cssContent = cssContent.replace(/font-family\s*:\s*([^;]+);/gi, (match, p1) => {
        if (/Courier New|Courier|monospace/i.test(p1)) {
          return "font-family: 'Roboto Mono', 'Courier New', monospace;";
        }
        return `font-family: ${p1};`;
      });
    }

    cssContent += `
.popout-root {
  background: var(--bg-secondary) !important;
  color: var(--text-primary);
  border-color: var(--border-primary);
}
.popout-root--landscape .popout-box-surface {
  background: var(--bg-secondary) !important;
  color: var(--text-primary);
}
.popout-box-stats,
.popout-box-raven,
.popout-box-feed,
.popout-box-buttons {
  color: var(--text-primary);
}
.popout-stat-value {
  color: var(--text-primary);
}
.popout-feed-user {
  color: var(--accent-secondary, var(--accent-primary));
}
.popout-titlebar {
  background: var(--bg-tertiary);
  color: var(--text-primary);
  border-bottom-color: var(--border-primary);
}
.popout-body {
  color: var(--text-primary);
}
body {
  background: var(--bg-primary);
}
`;

    skinStyle.textContent = cssContent;
    document.head.appendChild(skinStyle);
    const primary =
      skinData.variables && (skinData.variables['--bg-primary'] || skinData.variables['--bg-secondary']);
    if (typeof primary === 'string' && /#f/i.test(primary)) {
      document.documentElement.style.colorScheme = 'light';
    } else {
      document.documentElement.style.colorScheme = 'dark';
    }
    void document.documentElement.offsetHeight;
  }

  async function applyTheme(themeName, api) {
    const gen = ++applyGeneration;
    const name = themeName || 'dark';
    removeCurrentSkin();
    document.documentElement.setAttribute('data-theme', name);
    if (document.body) document.body.setAttribute('data-theme', name);
    if (BUILT_IN_THEMES.includes(name)) {
      document.documentElement.style.colorScheme = name === 'light' ? 'light' : 'dark';
    }
    if (!BUILT_IN_THEMES.includes(name) && api && typeof api.loadSkin === 'function') {
      try {
        const skinData = await api.loadSkin(name);
        const superseded =
          gen !== applyGeneration &&
          document.documentElement.getAttribute('data-theme') !== name;
        if (!superseded && skinData) injectSkinStyles(skinData);
      } catch (e) {
        console.warn('[popout-theme] loadSkin failed', e);
      }
    }
    if (gen !== applyGeneration && document.documentElement.getAttribute('data-theme') !== name) {
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, name);
    } catch (e) {}
    void document.documentElement.offsetHeight;
  }

  function initPopoutTheme(api) {
    const run = async (themeName) => {
      let name = themeName || 'dark';
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (
          stored &&
          !BUILT_IN_THEMES.includes(stored) &&
          BUILT_IN_THEMES.includes(name)
        ) {
          name = stored;
        }
      } catch (e) {
        /* ignore */
      }
      return applyTheme(name, api);
    };

    if (api && typeof api.onThemeChange === 'function') {
      api.onThemeChange((themeName) => {
        void run(themeName);
      });
    }

    return { applyTheme: run, storageKey: STORAGE_KEY };
  }

  window.vdPopoutTheme = { initPopoutTheme, applyTheme, injectSkinStyles, removeCurrentSkin };

  function tryBootPopoutTheme() {
    if (window.__vdPopoutThemeStarted || !window.popoutAPI) return;
    window.__vdPopoutThemeStarted = true;
    initPopoutTheme(window.popoutAPI);
  }
  tryBootPopoutTheme();
  document.addEventListener('DOMContentLoaded', tryBootPopoutTheme);
})();