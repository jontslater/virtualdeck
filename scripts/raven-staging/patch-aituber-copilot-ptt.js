/**
 * Patch AITuber controller so VirtualDeck push-to-talk can arm Raven STT without a wake word.
 * Idempotent; run against AITuber root before controller build (stage-raven).
 */
const fs = require('fs');
const path = require('path');

function readText(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
}

function writeText(filePath, src) {
  fs.writeFileSync(filePath, src, 'utf8');
}

const MARK_API = '/* vd-copilot-wake-arm */';
const MARK_INDEX = '/* vd-copilot-wake-arm adapter */';
const MARK_LISTENER = '/* vd-set-wake-arm-remaining */';

const SET_DEVICE_ADAPTER = `  setDevice: async (name: string) => {
    const result = await hostVoiceListener.setPreferredDevice(name);
    saveCopilotMic(result.device || name);
    return result;
  },`;

const WAKE_ARM_ROUTE = `
    ${MARK_API}
    if (urlPath(req.url) === '/api/copilot/wake-arm' && req.method === 'POST') {
      try {
        if (!copilotMic) {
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
        const pttRelease = body.active === false;
        if (pttRelease && typeof copilotMic.setWakeArmRemainingMs === 'function') {
          copilotMic.setWakeArmRemainingMs(ms);
        } else if (typeof copilotMic.extendWakeArm === 'function') {
          copilotMic.extendWakeArm(ms);
        } else {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Copilot wake-arm API not available' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, armedMs: ms, active: body.active !== false }));
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || 'Failed to extend wake arm' }));
      }
      return;
    }

`;

function ensureCopilotMicInterface(src) {
  if (!src.includes('export interface CopilotMicApi {')) {
    return { ok: false, reason: 'CopilotMicApi interface not found' };
  }
  let out = src;
  if (!out.includes('extendWakeArm?:')) {
    out = out.replace(
      'setDevice: (name: string) => Promise<{ device: string; listening: boolean }>;\n}',
      `setDevice: (name: string) => Promise<{ device: string; listening: boolean }>;\n  extendWakeArm?: (ms?: number) => void;\n  setWakeArmRemainingMs?: (ms: number) => void;\n}`,
    );
    if (!out.includes('extendWakeArm?:')) {
      return { ok: false, reason: 'Could not extend CopilotMicApi interface' };
    }
  } else if (!out.includes('setWakeArmRemainingMs?:')) {
    out = out.replace(
      'extendWakeArm?: (ms?: number) => void;\n}',
      'extendWakeArm?: (ms?: number) => void;\n  setWakeArmRemainingMs?: (ms: number) => void;\n}',
    );
  }
  return { ok: true, src: out };
}

function repairWakeArmRoute(src) {
  let out = src;
  if (!out.includes(MARK_API)) return out;
  out = out.replace(
    /catch \(err\) \{\s*res\.writeHead\(500[^]*?Failed to extend wake arm[^]*?\}\s*return;\s*\}/,
    `catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || 'Failed to extend wake arm' }));
      }
      return;
    }`,
  );
  return out;
}

function patchAiStatusApi(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'missing ai-status-api.ts' };
  const original = readText(filePath);
  let src = original;
  const hadMark = src.includes(MARK_API);

  const iface = ensureCopilotMicInterface(src);
  if (!iface.ok) return iface;
  src = iface.src;
  src = repairWakeArmRoute(src);

  if (!hadMark) {
    const needle = '    // 404 for unknown routes';
    if (!src.includes(needle)) return { ok: false, reason: '404 anchor not found in ai-status-api.ts' };
    src = src.replace(needle, `${WAKE_ARM_ROUTE}${needle}`);

    const logNeedle = "console.log(`   - POST http://localhost:${port}/api/copilot/mic`);";
    if (src.includes(logNeedle) && !src.includes('/api/copilot/wake-arm')) {
      src = src.replace(
        logNeedle,
        `${logNeedle}\n    console.log(\`   - POST http://localhost:\${port}/api/copilot/wake-arm\`);`,
      );
    }
  }

  if (!src.includes('/api/copilot/wake-arm')) {
    return { ok: false, reason: 'wake-arm route missing after patch' };
  }

  const changed = src !== original;
  if (changed) writeText(filePath, src);
  return { ok: true, changed };
}

function patchHostVoiceListener(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'missing host-voice-listener.ts' };
  const original = readText(filePath);
  let src = original;
  if (src.includes(MARK_LISTENER)) return { ok: true, changed: false };

  const needle = '  extendWakeArm(ms = WAKE_ARM_MS): void {\n    this.armedUntil = Date.now() + ms;\n  }';
  if (!src.includes(needle)) {
    return { ok: false, reason: 'extendWakeArm block not found in host-voice-listener.ts' };
  }
  const replacement = `  extendWakeArm(ms = WAKE_ARM_MS): void {
    this.armedUntil = Date.now() + ms;
  }

  ${MARK_LISTENER}
  /** VirtualDeck PTT release: replace wake-free window (e.g. short tail), do not extend a long hold. */
  setWakeArmRemainingMs(ms: number): void {
    const remain = Math.max(0, Math.floor(ms));
    this.armedUntil = Date.now() + remain;
  }`;
  src = src.replace(needle, replacement);
  const changed = src !== original;
  if (changed) writeText(filePath, src);
  return { ok: true, changed };
}

function patchControllerIndex(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'missing index.ts' };
  const original = readText(filePath);
  let src = original;
  if (src.includes(MARK_INDEX) && src.includes('setWakeArmRemainingMs:')) {
    return { ok: true, changed: false };
  }

  if (!src.includes(SET_DEVICE_ADAPTER)) {
    return { ok: false, reason: 'setDevice adapter block not found in index.ts' };
  }

  if (!src.includes('extendWakeArm: (ms?: number) => hostVoiceListener.extendWakeArm')) {
    const adapterTail = `
  ${MARK_INDEX}
  extendWakeArm: (ms?: number) => hostVoiceListener.extendWakeArm(ms),
  setWakeArmRemainingMs: (ms: number) => hostVoiceListener.setWakeArmRemainingMs(ms),`;
    src = src.replace(SET_DEVICE_ADAPTER, `${SET_DEVICE_ADAPTER}${adapterTail}`);
  } else if (!src.includes('setWakeArmRemainingMs:')) {
    src = src.replace(
      /extendWakeArm: \(ms\?: number\) => hostVoiceListener\.extendWakeArm\(ms\),/,
      `extendWakeArm: (ms?: number) => hostVoiceListener.extendWakeArm(ms),
  setWakeArmRemainingMs: (ms: number) => hostVoiceListener.setWakeArmRemainingMs(ms),`,
    );
  }

  if (!src.includes('setWakeArmRemainingMs: (ms: number) => hostVoiceListener.setWakeArmRemainingMs')) {
    return { ok: false, reason: 'failed to wire setWakeArmRemainingMs in index.ts' };
  }

  const changed = src !== original;
  if (changed) writeText(filePath, src);
  return { ok: true, changed };
}

function patchAituberCopilotPtt(aituberRoot) {
  const root = path.resolve(aituberRoot || '');
  const api = path.join(root, 'apps', 'controller', 'src', 'ai-status-api.ts');
  const index = path.join(root, 'apps', 'controller', 'src', 'index.ts');
  const listener = path.join(root, 'apps', 'controller', 'src', 'host-voice-listener.ts');
  const a = patchAiStatusApi(api);
  const b = patchControllerIndex(index);
  const c = patchHostVoiceListener(listener);
  return { api: a, index: b, listener: c, ok: a.ok && b.ok && c.ok };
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

module.exports = {
  patchAituberCopilotPtt,
  patchAiStatusApi,
  patchControllerIndex,
  patchHostVoiceListener,
  SET_DEVICE_ADAPTER,
};