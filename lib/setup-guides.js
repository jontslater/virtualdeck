const fs = require('fs');
const path = require('path');

const CATALOG_PATH = path.join(__dirname, '..', 'public', 'data', 'setup-guides.json');

function loadSetupGuidesCatalog(catalogPath = CATALOG_PATH) {
  const raw = fs.readFileSync(catalogPath, 'utf8');
  const data = JSON.parse(raw);
  validateSetupGuidesCatalog(data);
  return data;
}

function validateSetupGuidesCatalog(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('setup-guides.json must be an object');
  }
  if (!Array.isArray(data.guides) || data.guides.length === 0) {
    throw new Error('setup-guides.json must include a non-empty guides array');
  }
  const ids = new Set();
  for (const guide of data.guides) {
    if (!guide.id || typeof guide.id !== 'string') {
      throw new Error('Each guide needs a string id');
    }
    if (ids.has(guide.id)) throw new Error(`Duplicate guide id: ${guide.id}`);
    ids.add(guide.id);
    if (!guide.title) throw new Error(`Guide ${guide.id} missing title`);
    if (!Array.isArray(guide.steps) || guide.steps.length === 0) {
      throw new Error(`Guide ${guide.id} must have at least one step`);
    }
    for (const step of guide.steps) {
      if (!step || typeof step.text !== 'string' || !step.text.trim()) {
        throw new Error(`Guide ${guide.id} has an invalid step`);
      }
    }
  }
  return true;
}

function getGuideById(catalog, id) {
  return (catalog.guides || []).find((g) => g.id === id) || null;
}

function listGuides(catalog) {
  return [...(catalog.guides || [])].sort((a, b) => {
    const cat = String(a.category || '').localeCompare(String(b.category || ''));
    if (cat !== 0) return cat;
    return String(a.title).localeCompare(String(b.title));
  });
}

function listGuideIds(catalog) {
  return (catalog.guides || []).map((g) => g.id);
}

module.exports = {
  CATALOG_PATH,
  loadSetupGuidesCatalog,
  validateSetupGuidesCatalog,
  getGuideById,
  listGuides,
  listGuideIds,
};