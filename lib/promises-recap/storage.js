'use strict';

const fs = require('fs');
const path = require('path');
const { ensurePromisesRecapDirs, getPromisesRecapDataDir } = require('./config');

function recapsDir(userDataPath) {
  return path.join(getPromisesRecapDataDir(userDataPath), 'recaps');
}

function sessionsDir(userDataPath) {
  return path.join(getPromisesRecapDataDir(userDataPath), 'sessions');
}

function listRecaps(userDataPath) {
  const dir = recapsDir(userDataPath);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        return { id: data.id || f.replace(/\.json$/, ''), ...data };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function saveRecap(userDataPath, recap) {
  ensurePromisesRecapDirs(userDataPath);
  const id = recap.id || `recap-${Date.now()}`;
  const file = path.join(recapsDir(userDataPath), `${id}.json`);
  const payload = { ...recap, id, createdAt: recap.createdAt || Date.now() };
  fs.writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

function loadRecap(userDataPath, id) {
  const file = path.join(recapsDir(userDataPath), `${id}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function saveSessionTranscript(userDataPath, sessionId, chunks) {
  ensurePromisesRecapDirs(userDataPath);
  const file = path.join(sessionsDir(userDataPath), `${sessionId}.json`);
  fs.writeFileSync(file, JSON.stringify({ sessionId, chunks, savedAt: Date.now() }, null, 2), 'utf8');
}

function deleteSessionTranscript(userDataPath, sessionId) {
  const file = path.join(sessionsDir(userDataPath), `${sessionId}.json`);
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

function getLatestRecap(userDataPath) {
  const list = listRecaps(userDataPath);
  return list[0] || null;
}

function purgeSessionTranscripts(userDataPath, retention) {
  if (retention === 'after_recap') return;
  const dir = sessionsDir(userDataPath);
  if (!fs.existsSync(dir)) return;
  const maxAge =
    retention === '30d' ? 30 * 86400000 : retention === '7d' ? 7 * 86400000 : 0;
  if (!maxAge) return;
  const cutoff = Date.now() - maxAge;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    const p = path.join(dir, f);
    try {
      const st = fs.statSync(p);
      if (st.mtimeMs < cutoff) fs.unlinkSync(p);
    } catch {
      /* ignore */
    }
  }
}

module.exports = {
  listRecaps,
  saveRecap,
  loadRecap,
  saveSessionTranscript,
  deleteSessionTranscript,
  getLatestRecap,
  purgeSessionTranscripts,
};