/**
 * Bundled / user skins listing helpers.
 * Thanksgiving is retired from Themes; Christmas Neon is a bundled skin that
 * must be synced onto upgrades (user skins dir is only seeded on first create).
 */
const fs = require('fs');
const path = require('path');
const { copyFileSyncSafe } = require('./copy-tree-sync');

/** Skin ids (relative path without .json) hidden from Themes menus. */
const HIDDEN_SKIN_IDS = new Set(['thanksgiving']);

function isHiddenSkinId(id) {
  const normalized = String(id || '')
    .replace(/\\/g, '/')
    .replace(/\.json$/i, '');
  return HIDDEN_SKIN_IDS.has(normalized) || normalized.endsWith('/thanksgiving');
}

function findSkinFiles(dir, baseDir = dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findSkinFiles(fullPath, baseDir, files);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) {
      files.push(fullPath);
    }
  }
  return files;
}

function skinIdFromPath(skinsRoot, skinPath) {
  return path
    .relative(skinsRoot, skinPath)
    .replace(/\\/g, '/')
    .replace(/\.json$/i, '');
}

/**
 * Copy any missing bundled skin JSON/assets into the user skins directory.
 * Never overwrites an existing user file (preserves imports / edits).
 */
function syncBundledSkins(defaultSkinsDir, userSkinsDir) {
  const copied = [];
  if (!defaultSkinsDir || !userSkinsDir || !fs.existsSync(defaultSkinsDir)) {
    return { copied };
  }
  fs.mkdirSync(userSkinsDir, { recursive: true });

  function walk(srcDir, destDir) {
    const entries = fs.readdirSync(srcDir, { withFileTypes: true });
    for (const entry of entries) {
      const src = path.join(srcDir, entry.name);
      const dest = path.join(destDir, entry.name);
      if (entry.isDirectory()) {
        fs.mkdirSync(dest, { recursive: true });
        walk(src, dest);
        continue;
      }
      if (!entry.isFile()) continue;
      if (fs.existsSync(dest)) continue;
      copyFileSyncSafe(src, dest);
      copied.push(path.relative(userSkinsDir, dest).replace(/\\/g, '/'));
    }
  }

  walk(defaultSkinsDir, userSkinsDir);
  return { copied };
}

function listAvailableSkins(userSkinsDir, opts = {}) {
  const includeHidden = !!(opts && opts.includeHidden);
  const skins = [];
  if (!userSkinsDir || !fs.existsSync(userSkinsDir)) return skins;

  for (const skinPath of findSkinFiles(userSkinsDir)) {
    try {
      const skinData = JSON.parse(fs.readFileSync(skinPath, 'utf-8'));
      if (!skinData.name || !skinData.version) continue;
      const relativePath = path.relative(userSkinsDir, skinPath);
      const id = relativePath.replace(/\\/g, '/').replace(/\.json$/i, '');
      if (!includeHidden && isHiddenSkinId(id)) continue;
      skins.push({
        id,
        name: skinData.name,
        description: skinData.description || '',
        version: skinData.version,
        author: skinData.author || '',
        filename: path.basename(skinPath),
        fullPath: relativePath.replace(/\\/g, '/'),
      });
    } catch (err) {
      console.warn(`Failed to parse skin file ${skinPath}:`, err);
    }
  }

  return skins.sort((a, b) => a.name.localeCompare(b.name));
}

module.exports = {
  HIDDEN_SKIN_IDS,
  isHiddenSkinId,
  findSkinFiles,
  skinIdFromPath,
  syncBundledSkins,
  listAvailableSkins,
};
