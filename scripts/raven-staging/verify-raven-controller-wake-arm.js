/**
 * Verify built AITuber controller dist exports POST /api/copilot/wake-arm and PTT tail helper.
 */
const fs = require('fs');
const path = require('path');

function findWakeArmInTree(dir, depth = 0) {
  if (depth > 6 || !fs.existsSync(dir)) return [];
  const hits = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    let st;
    try {
      st = fs.statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      hits.push(...findWakeArmInTree(full, depth + 1));
    } else if (name.endsWith('.js') && st.isFile()) {
      const text = fs.readFileSync(full, 'utf8');
      if (text.includes('/api/copilot/wake-arm')) {
        hits.push(full);
      }
    }
  }
  return hits;
}

function verifyControllerWakeArm(controllerRoot) {
  const root = path.resolve(controllerRoot || '');
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(dist)) {
    return { ok: false, reason: `controller dist missing at ${dist}` };
  }
  const apiJs = path.join(dist, 'ai-status-api.js');
  const listenerJs = path.join(dist, 'host-voice-listener.js');
  const hits = findWakeArmInTree(dist);
  if (!hits.length) {
    return { ok: false, reason: 'no /api/copilot/wake-arm in controller dist/*.js' };
  }
  let listenerOk = false;
  if (fs.existsSync(listenerJs)) {
    const lt = fs.readFileSync(listenerJs, 'utf8');
    listenerOk = lt.includes('setWakeArmRemainingMs');
  }
  return {
    ok: true,
    aiStatusApi: fs.existsSync(apiJs) ? apiJs : hits[0],
    wakeArmFiles: hits,
    listenerHasTailHelper: listenerOk,
  };
}

if (require.main === module) {
  const root = process.argv[2] || path.join('apps', 'controller');
  const result = verifyControllerWakeArm(root);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exit(1);
}

module.exports = { verifyControllerWakeArm, findWakeArmInTree };