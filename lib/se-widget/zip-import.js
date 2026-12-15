const fs = require('fs');
const path = require('path');
const yauzl = require('yauzl');
const { ROLE_BASENAME_HINTS, WIDGET_FILE_ROLES } = require('./constants');
const { parseFieldsJson } = require('./fields');

const EXT_BY_ROLE = {
  html: ['.html', '.htm'],
  css: ['.css'],
  js: ['.js'],
  fields: ['.json'],
};

function scoreCandidate(role, filePath) {
  const base = path.basename(filePath, path.extname(filePath)).toLowerCase();
  const ext = path.extname(filePath).toLowerCase();
  const hints = ROLE_BASENAME_HINTS[role] || [];
  let score = 0;
  if ((EXT_BY_ROLE[role] || []).includes(ext)) score += 10;
  if (hints.includes(base)) score += 20;
  if (hints.some((h) => base.includes(h))) score += 8;
  if (role === 'html' && base === 'index') score += 5;
  if (role === 'fields' && (base === 'fields' || base === 'field')) score += 15;
  return score;
}

/**
 * @param {Array<{ path: string, buffer: Buffer }>} entries
 */
function detectWidgetFiles(entries) {
  const byRole = { html: null, css: null, js: null, fields: null };
  const scores = { html: -1, css: -1, js: -1, fields: -1 };

  for (const entry of entries) {
    const p = entry.path.replace(/\\/g, '/');
    const lower = p.toLowerCase();
    if (lower.includes('__macosx') || lower.endsWith('.ds_store')) continue;
    const baseName = path.basename(p).toLowerCase();
    if (baseName === 'readme.md' || baseName === 'readme.txt') continue;

    for (const role of WIDGET_FILE_ROLES) {
      const extOk = (EXT_BY_ROLE[role] || []).some((ext) => lower.endsWith(ext));
      if (!extOk) continue;
      const s = scoreCandidate(role, p);
      if (s > scores[role]) {
        scores[role] = s;
        byRole[role] = entry;
      }
    }
  }
  return byRole;
}

function readZipEntries(zipPath) {
  return new Promise((resolve, reject) => {
    const entries = [];
    yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
      if (err) return reject(err);
      zipfile.readEntry();
      zipfile.on('entry', (entry) => {
        if (/\/$/.test(entry.fileName)) {
          zipfile.readEntry();
          return;
        }
        zipfile.openReadStream(entry, (errOpen, readStream) => {
          if (errOpen) {
            zipfile.close();
            return reject(errOpen);
          }
          const chunks = [];
          readStream.on('data', (c) => chunks.push(c));
          readStream.on('end', () => {
            entries.push({
              path: entry.fileName,
              buffer: Buffer.concat(chunks),
            });
            zipfile.readEntry();
          });
          readStream.on('error', (e) => {
            zipfile.close();
            reject(e);
          });
        });
      });
      zipfile.on('end', () => resolve(entries));
      zipfile.on('error', reject);
    });
  });
}

/**
 * Import widget pack from a directory (for built-in sample or extracted folder).
 * @param {string} dir
 */
function importFromDirectory(dir) {
  const entries = [];
  function walk(rel) {
    const full = path.join(dir, rel);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(full)) walk(path.join(rel, name));
      return;
    }
    entries.push({
      path: rel.replace(/\\/g, '/'),
      buffer: fs.readFileSync(full),
    });
  }
  walk('');
  return materializePack(entries, path.basename(dir));
}

/**
 * @param {Array<{ path: string, buffer: Buffer }>} entries
 * @param {string} [suggestedName]
 */
function materializePack(entries, suggestedName) {
  const detected = detectWidgetFiles(entries);
  const missing = WIDGET_FILE_ROLES.filter((r) => !detected[r]);
  if (missing.length) {
    return {
      ok: false,
      errors: [`Missing required widget files: ${missing.join(', ')}. Pack a .html, .css, .js, and fields .json.`],
    };
  }

  const fieldsParse = parseFieldsJson(detected.fields.buffer.toString('utf-8'));
  if (!fieldsParse.ok) {
    return { ok: false, errors: fieldsParse.errors || ['Invalid fields.json'] };
  }

  let html = detected.html.buffer.toString('utf-8');
  const css = detected.css.buffer.toString('utf-8');
  const js = detected.js.buffer.toString('utf-8');

  if (!html.trim()) {
    return { ok: false, errors: ['HTML file is empty'] };
  }

  return {
    ok: true,
    pack: {
      name: suggestedName || 'imported-widget',
      html,
      css,
      js,
      fields: fieldsParse.fields,
      sourceFiles: {
        html: detected.html.path,
        css: detected.css.path,
        js: detected.js.path,
        fields: detected.fields.path,
      },
    },
  };
}

/**
 * @param {string} zipPath
 */
async function importFromZip(zipPath) {
  if (!fs.existsSync(zipPath)) {
    return { ok: false, errors: ['Zip file not found'] };
  }
  if (!zipPath.toLowerCase().endsWith('.zip')) {
    return { ok: false, errors: ['File must be a .zip archive'] };
  }
  let entries;
  try {
    entries = await readZipEntries(zipPath);
  } catch (e) {
    return { ok: false, errors: [`Could not read zip: ${e.message}`] };
  }
  if (!entries.length) {
    return { ok: false, errors: ['Zip archive is empty'] };
  }
  const baseName = path.basename(zipPath, path.extname(zipPath));
  return materializePack(entries, baseName);
}

module.exports = {
  detectWidgetFiles,
  importFromZip,
  importFromDirectory,
  materializePack,
  readZipEntries,
};