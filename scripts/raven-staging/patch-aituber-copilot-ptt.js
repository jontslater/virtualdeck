/**
 * Patch AITuber controller so VirtualDeck push-to-talk can arm Raven STT without a wake word.
 * Idempotent; run against AITuber root before controller build (stage-raven).
 */
const fs = require('fs');
const path = require('path');

const MARK_API = '/* vd-copilot-wake-arm */';
const MARK_INDEX = '/* vd-copilot-wake-arm adapter */';

function patchAiStatusApi(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'missing ai-status-api.ts' };
  let src = fs.readFileSync(filePath, 'utf8');
  if (src.includes(MARK_API)) return { ok: true, changed: false };

  if (!src.includes('export interface CopilotMicApi {')) {
    return { ok: false, reason: 'CopilotMicApi interface not found' };
  }
  src = src.replace(
    'setDevice: (name: string) => Promise<{ device: string; listening: boolean }>;\n}',
    `setDevice: (name: string) => Promise<{ device: string; listening: boolean }>;\n  extendWakeArm?: (ms?: number) => void;\n}`,
  );

  const insert = `
    ${MARK_API}
    if (urlPath(req.url) === '/api/copilot/wake-arm' && req.method === 'POST') {
      try {
        if (!copilotMic || typeof copilotMic.extendWakeArm !== 'function') {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Copilot wake-arm API not available' }));
          return;
        }
        const body = await readJsonBody<{ ms?: number; active?: boolean }>(req);
        const msRaw = body.ms;
        const ms =
          typeof msRaw === 'number' && Number.isFinite(msRaw) && msRaw > 0
            ? Math.min(Math.floor(msRaw), 600_000)
            : 20_000;
        copilotMic.extendWakeArm(ms);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, armedMs: ms, active: body.active !== false }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || 'Failed to extend wake arm' }));
      }
      return;
    }

`;

  const needle = '    // 404 for unknown routes';
  if (!src.includes(needle)) return { ok: false, reason: '404 anchor not found in ai-status-api.ts' };
  src = src.replace(needle, `${insert}${needle}`);

  const logNeedle = "console.log(`   - POST http://localhost:${port}/api/copilot/mic`);";
  if (src.includes(logNeedle)) {
    src = src.replace(
      logNeedle,
      `${logNeedle}\n    console.log(\`   - POST http://localhost:\${port}/api/copilot/wake-arm\`);`,
    );
  }

  fs.writeFileSync(filePath, src, 'utf8');
  return { ok: true, changed: true };
}

function patchControllerIndex(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'missing index.ts' };
  let src = fs.readFileSync(filePath, 'utf8');
  if (src.includes(MARK_INDEX)) return { ok: true, changed: false };

  const needle = `  setDevice: async (name: string) => {
    const result = await hostVoiceListener.setPreferredDevice(name);
    saveCopilotMic(result.device || name);
    return result;
  },
},`;
  if (!src.includes(needle)) return { ok: false, reason: 'copilotMic adapter block not found in index.ts' };
  const replacement = `  setDevice: async (name: string) => {
    const result = await hostVoiceListener.setPreferredDevice(name);
    saveCopilotMic(result.device || name);
    return result;
  },
  ${MARK_INDEX}
  extendWakeArm: (ms?: number) => hostVoiceListener.extendWakeArm(ms),
},`;
  src = src.replace(needle, replacement);
  fs.writeFileSync(filePath, src, 'utf8');
  return { ok: true, changed: true };
}

function patchAituberCopilotPtt(aituberRoot) {
  const root = path.resolve(aituberRoot || '');
  const api = path.join(root, 'apps', 'controller', 'src', 'ai-status-api.ts');
  const index = path.join(root, 'apps', 'controller', 'src', 'index.ts');
  const a = patchAiStatusApi(api);
  const b = patchControllerIndex(index);
  return { api: a, index: b, ok: a.ok && b.ok };
}

if (require.main === module) {
  const root = process.argv[2];
  if (!root) {
    console.error('Usage: node patch-aituber-copilot-ptt.js <AITuberRoot>');
    process.exit(1);
  }
  const result = patchAituberCopilotPtt(root);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exit(1);
}

module.exports = { patchAituberCopilotPtt, patchAiStatusApi, patchControllerIndex };