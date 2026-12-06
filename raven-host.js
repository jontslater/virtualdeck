/**
 * Starts/stops the bundled Raven voice AI (bridge + controller) next to VirtualDeck.
 * No Live2D / VTube Studio — TTS + Copilot + chat brain only.
 * 
 * SECURITY NOTE (P0):
 * - API keys (OpenAI, ElevenLabs) are stored in userData/raven.env (user-local)
 * - NEVER bundle pre-filled API keys in the installer or bundled env.defaults
 * - Users MUST provide their own API keys (BYOK - Bring Your Own Key)
 * - The empty template below prompts users to fill in their own keys
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { app, shell, dialog } = require('electron');
const { stripBom } = require('./lib/read-utf8');
const { migrateRavenEnvFile } = require('./lib/raven-env-migrate');
const supervisor = require('./lib/raven-supervisor');

let ravenProc = null;
/** @type {() => { allowed: boolean, message?: string }} */
let licenseGate = () => ({ allowed: true });
let openPreferencesHook = null;
let supervisorState = { restarts: [], startedAt: 0 };
let restartTimer = null;

/** main.js passes a function that opens Edit → Preferences (Raven AI section). */
function setOpenPreferences(fn) {
  openPreferencesHook = typeof fn === 'function' ? fn : null;
}

function openRavenPreferences() {
  if (openPreferencesHook) {
    try { openPreferencesHook(); return true; } catch (err) { console.warn('[Raven] open preferences failed', err && err.message); }
  }
  return false;
}

function setLicenseGate(fn) {
  licenseGate = typeof fn === 'function' ? fn : () => ({ allowed: true });
}

function prefsPath() {
  return path.join(app.getPath('userData'), 'raven-host.json');
}

function loadPrefs() {
  try {
    return JSON.parse(fs.readFileSync(prefsPath(), 'utf8'));
  } catch {
    return { autoStart: true };
  }
}

function savePrefs(prefs) {
  fs.writeFileSync(prefsPath(), JSON.stringify(prefs, null, 2), 'utf8');
}

function ravenRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'raven');
  }
  const extra = path.join(__dirname, 'extra', 'raven');
  if (fs.existsSync(path.join(extra, 'sidecar.js'))) return extra;
  if (process.env.RAVEN_APP_ROOT) return process.env.RAVEN_APP_ROOT;
  return path.join('E:', 'AIChatBot');
}

function envFile() {
  return path.join(app.getPath('userData'), 'raven.env');
}

function bundledEnvPath() {
  const root = ravenRoot();
  const candidates = [
    path.join(root, 'env.defaults'),
    path.join(root, 'app', 'env.example'),
    path.join(root, 'env.example'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function parseEnv(text) {
  const map = {};
  for (const raw of stripBom(String(text || '')).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    let val = line.slice(eq + 1).trim();
    const hash = val.indexOf(' #');
    if (hash >= 0) val = val.slice(0, hash).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    map[line.slice(0, eq).trim()] = val;
  }
  return map;
}

function formatEnvValue(val) {
  const s = String(val ?? '');
  if (/[\s#"'\\]/.test(s) || s.includes('=')) {
    return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return s;
}

function writeEnvFromTemplate(dest, templateText, overlay) {
  const seen = new Set();
  const lines = [];
  for (const raw of String(templateText || '').split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#') || raw.indexOf('=') < 1) {
      lines.push(raw);
      continue;
    }
    const eq = raw.indexOf('=');
    const key = raw.slice(0, eq).trim();
    seen.add(key);
    const val = Object.prototype.hasOwnProperty.call(overlay, key) ? overlay[key] : raw.slice(eq + 1);
    lines.push(`${key}=${formatEnvValue(val)}`);
  }
  for (const [key, val] of Object.entries(overlay)) {
    if (!seen.has(key)) lines.push(`${key}=${formatEnvValue(val)}`);
  }
  fs.writeFileSync(dest, lines.join('\n').replace(/\n+$/, '') + '\n', 'utf8');
}

function ensureEnv() {
  const dest = ensureEnvFile();
  // Fix legacy VIRTUALDECK_HTTP_URL=8080 (overlay server, auth-protected) -> Raven bridge on 3000.
  migrateRavenEnvFile(dest);
  return dest;
}

function ensureEnvFile() {
  const dest = envFile();
  const bundled = bundledEnvPath();
  // First run: copy bundled env.defaults (keyless or personal build) to userData/raven.env.
  // Existing raven.env is never replaced wholesale; merge below only fills empty keys.
  if (!fs.existsSync(dest)) {
    if (bundled) {
      fs.copyFileSync(bundled, dest);
    } else {
      fs.writeFileSync(
        dest,
        [
          'RAVEN_VOICE_ONLY=1',
          'VTUBE_STUDIO_ENABLED=false',
          'COPILOT_AVATAR=0',
          'LLM_PROVIDER=openai',
          'LLM_API_KEY=',
          'TTS_PROVIDER=elevenlabs',
          'TTS_API_KEY=',
          'TTS_VOICE_ID=wJqPPQ618aTW29mptyoc',
          'HOST_WAKE_NAMES=Raven',
          'JARVIS_BASE_URL=http://127.0.0.1:8091',
          'VIRTUALDECK_JARVIS_URL=http://127.0.0.1:8091',
        ].join('\n') + '\n',
        'utf8',
      );
    }
    return dest;
  }
  if (!bundled) return dest;
  const user = parseEnv(fs.readFileSync(dest, 'utf8'));
  const pack = parseEnv(fs.readFileSync(bundled, 'utf8'));
  const merged = { ...pack };
  let changed = false;
  for (const [key, val] of Object.entries(pack)) {
    if (!String(user[key] || '').trim() && String(val || '').trim()) {
      merged[key] = val;
      changed = true;
    } else if (Object.prototype.hasOwnProperty.call(user, key)) {
      merged[key] = user[key];
    }
  }
  for (const [key, val] of Object.entries(user)) {
    if (!Object.prototype.hasOwnProperty.call(merged, key)) merged[key] = val;
  }
  if (changed) {
    writeEnvFromTemplate(dest, fs.readFileSync(bundled, 'utf8'), merged);
    console.log('[Raven] filled empty API settings from bundled defaults');
  }
  return dest;
}

function checkApiKeys() {
  return getSetupStatus().configured;
}

function getSetupStatus() {
  const envPath = envFile();
  const defaults = {
    configured: false,
    llmProvider: 'openai',
    ttsProvider: 'elevenlabs',
    hasLlmKey: false,
    hasTtsKey: false,
    envPath: envPath,
  };
  if (!fs.existsSync(envPath)) {
    return defaults;
  }
  const env = parseEnv(fs.readFileSync(envPath, 'utf8'));
  const llmKey = String(env.LLM_API_KEY || '').trim();
  const ttsKey = String(env.TTS_API_KEY || '').trim();
  return {
    configured: llmKey.length > 0 && ttsKey.length > 0,
    llmProvider: String(env.LLM_PROVIDER || 'openai').trim() || 'openai',
    ttsProvider: String(env.TTS_PROVIDER || 'elevenlabs').trim() || 'elevenlabs',
    hasLlmKey: llmKey.length > 0,
    hasTtsKey: ttsKey.length > 0,
    envPath,
  };
}

function updateApiKeys(updates = {}) {
  const dest = ensureEnvFile();
  const user = parseEnv(fs.readFileSync(dest, 'utf8'));
  if (updates.llmProvider !== undefined) {
    const { normalizeLlmProviderId, getLlmProvider } = require('./lib/ai-llm-providers');
    const id = normalizeLlmProviderId(updates.llmProvider);
    user.LLM_PROVIDER = getLlmProvider(id).envProvider;
  }
  if (updates.llmModel !== undefined) {
    const v = String(updates.llmModel || '').trim();
    if (v) user.LLM_MODEL = v;
  }
  if (updates.llmApiKey !== undefined) {
    const v = String(updates.llmApiKey || '').trim();
    if (v) user.LLM_API_KEY = v;
  }
  if (updates.ttsApiKey !== undefined) {
    const v = String(updates.ttsApiKey || '').trim();
    if (v) user.TTS_API_KEY = v;
  }
  const bundled = bundledEnvPath();
  const template = bundled ? fs.readFileSync(bundled, 'utf8') : fs.readFileSync(dest, 'utf8');
  writeEnvFromTemplate(dest, template, user);
  return getSetupStatus();
}

function restartRaven() {
  const wasRunning = isRunning();
  stopRaven();
  startRaven();
  return { restarted: true, wasRunning, running: isRunning() };
}

function restartRavenIfRunning() {
  if (!isRunning()) {
    return { restarted: false, wasRunning: false, running: false };
  }
  return restartRaven();
}

function readEnvValue(keyName) {
  const dest = envFile();
  if (!fs.existsSync(dest)) return '';
  const map = parseEnv(fs.readFileSync(dest, 'utf8'));
  return String(map[keyName] || '').trim();
}

function showFirstRunDialog() {
  const result = dialog.showMessageBoxSync({
    type: 'info',
    title: 'Raven AI - API Keys Required',
    message: 'Welcome to Raven Voice AI!',
    detail: 
      'To use Raven, you need to provide your own API keys:\n\n' +
      '1. LLM Provider (OpenAI, etc.) - for AI conversation\n' +
      '2. TTS Provider (ElevenLabs, etc.) - for voice synthesis\n\n' +
      'Click "Open Settings" to add your API keys now.\n\n' +
      'You can also add keys later in Edit → Preferences (Raven AI — API keys).',
    buttons: ['Open Settings', 'Skip for Now'],
    defaultId: 0,
    cancelId: 1,
  });
  
  if (result === 0) {
    // Packaged users never edit raven.env by hand: send them to Preferences, which
    // saves the keys, tests them and restarts Raven. Dev builds fall back to the file.
    if (!openRavenPreferences()) openEnvFile();
  }
  
  return result === 0;
}

function isRunning() {
  return Boolean(ravenProc && !ravenProc.killed);
}

function startRaven() {
  const gate = licenseGate();
  if (!gate.allowed) {
    console.warn('[Raven] start blocked:', gate.message || 'license required');
    dialog.showMessageBoxSync({
      type: 'info',
      title: 'VirtualDeck Pro required',
      message: 'Raven AI requires a license',
      detail: gate.message || 'Purchase VirtualDeck Pro and activate your license key in Preferences.',
      buttons: ['OK'],
    });
    return;
  }
  if (isRunning()) {
    console.log('[Raven] already running');
    return;
  }
  const root = ravenRoot();
  const sidecar = path.join(root, 'sidecar.js');
  const fallbackSidecar = path.join(root, 'scripts', 'raven-sidecar.js');
  const script = fs.existsSync(sidecar) ? sidecar : fallbackSidecar;
  if (!fs.existsSync(script)) {
    console.warn('[Raven] sidecar not found at', sidecar, 'or', fallbackSidecar);
    dialog.showErrorBox(
      'Raven AI not found',
      app.isPackaged
        ? 'Raven AI files are missing from this VirtualDeck install. Please reinstall VirtualDeck from the latest installer.'
        : 'This VirtualDeck build does not include Raven. Run scripts/stage-raven-runtime.ps1 then npm run build:win.',
    );
    return;
  }

  const envPath = ensureEnv();
  
  if (app.isPackaged && !checkApiKeys()) {
    console.log('[Raven] First run detected - API keys not configured');
    showFirstRunDialog();
    return;
  }
  
  const bundledNode = path.join(root, 'node', 'node.exe');
  const nodeExe = fs.existsSync(bundledNode) ? bundledNode : 'node';
  const ffmpegDir = path.join(root, 'ffmpeg');
  const env = {
    ...process.env,
    RAVEN_ENV_FILE: envPath,
    RAVEN_VOICE_ONLY: '1',
    VTUBE_STUDIO_ENABLED: 'false',
    COPILOT_AVATAR: '0',
    VIRTUALDECK_USER_DATA_PATH: app.getPath('userData'),
    VIRTUALDECK_WS_URL: process.env.VIRTUALDECK_WS_URL || 'ws://localhost:8081',
    VIRTUALDECK_HTTP_URL: process.env.VIRTUALDECK_HTTP_URL || 'http://localhost:3000',
  };
  if (fs.existsSync(ffmpegDir)) {
    env.PATH = ffmpegDir + path.delimiter + (env.PATH || '');
    const ffmpeg = path.join(ffmpegDir, 'ffmpeg.exe');
    const ffplay = path.join(ffmpegDir, 'ffplay.exe');
    if (fs.existsSync(ffmpeg)) env.FFMPEG_PATH = ffmpeg;
    if (fs.existsSync(ffplay)) env.TTS_FFPLAY_PATH = ffplay;
  }
  env.VIRTUALDECK_WS_PORT = env.VIRTUALDECK_WS_PORT || '8081';
  env.VIRTUALDECK_WS_URL = env.VIRTUALDECK_WS_URL || 'ws://localhost:8081';
  env.VIRTUALDECK_HTTP_URL = env.VIRTUALDECK_HTTP_URL || 'http://localhost:3000';
  env.DIRECTOR_INITIAL_MODE = env.DIRECTOR_INITIAL_MODE || 'COPILOT';

  console.log('[Raven] starting', nodeExe, script);
  const logFile = path.join(app.getPath('userData'), 'raven.log');
  let logStream = null;
  try {
    logStream = fs.createWriteStream(logFile, { flags: 'a' });
    logStream.write(`\n--- Raven start ${new Date().toISOString()} ---\n`);
  } catch (err) {
    console.warn('[Raven] could not open raven.log', err && err.message);
  }
  if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
  const proc = spawn(nodeExe, [script], {
    cwd: root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  ravenProc = proc;
  supervisorState.startedAt = Date.now();
  let sawPortConflict = false;
  const onLog = (buf, isErr) => {
    const msg = String(buf).trim();
    if (!msg) return;
    if (supervisor.logShowsPortConflict(msg)) sawPortConflict = true;
    if (isErr) console.warn('[Raven]', msg);
    else console.log('[Raven]', msg);
    try {
      if (logStream) logStream.write(msg + '\n');
    } catch {
      // ignore
    }
  };
  proc.stdout.on('data', (buf) => onLog(buf, false));
  proc.stderr.on('data', (buf) => onLog(buf, true));
  proc.on('exit', (code) => {
    console.log('[Raven] exited', code);
    if (ravenProc === proc) ravenProc = null;
    try { if (logStream) logStream.end(); } catch { /* ignore */ }
    handleRavenExit(code, { stopRequested: !!proc.__stopRequested, sawPortConflict, logFile });
  });
}

async function handleRavenExit(code, { stopRequested, sawPortConflict, logFile }) {
  if (stopRequested) return;
  if (sawPortConflict) {
    const busy = await supervisor.findBusyPorts().catch(() => []);
    dialog.showMessageBox({
      type: 'warning',
      title: 'Raven AI could not start',
      message: 'Another program is using a port Raven needs',
      detail:
        `Busy port(s): ${busy.length ? busy.join(', ') : 'see log below'}.\n` +
        'Close the other program (or a second copy of Raven / VirtualDeck), then use Tools → Raven AI → Restart Raven AI.\n\n' +
        `Last log lines:\n${supervisor.tailLog(logFile, 8)}`,
      buttons: ['OK'],
    }).catch(() => {});
    return;
  }
  const decision = supervisor.decideOnExit({ ...supervisorState, stopRequested }, code);
  supervisorState.restarts = decision.restarts;
  if (decision.action === 'restart') {
    console.log(`[Raven] crashed (code ${code}) — restart ${decision.attempt}/${supervisor.MAX_RESTARTS} in ${decision.delayMs}ms`);
    restartTimer = setTimeout(() => { restartTimer = null; if (!isRunning()) startRaven(); }, decision.delayMs);
  } else if (decision.action === 'give_up') {
    dialog.showMessageBox({
      type: 'error',
      title: 'Raven AI stopped',
      message: `Raven crashed ${supervisor.MAX_RESTARTS} times and was not restarted`,
      detail:
        'Use Tools → Raven AI → Restart Raven AI to try again. If it keeps happening, check your API keys in Edit → Preferences → Raven AI.\n\n' +
        `Last log lines:\n${supervisor.tailLog(logFile, 12)}`,
      buttons: ['OK'],
    }).catch(() => {});
  }
}

function stopRaven() {
  if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
  if (!ravenProc) return;
  ravenProc.__stopRequested = true;
  supervisorState.restarts = [];
  const pid = ravenProc.pid;
  try {
    if (process.platform === 'win32' && pid) {
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } else {
      ravenProc.kill();
    }
  } catch (err) {
    console.warn('[Raven] stop failed', err && err.message);
  }
  ravenProc = null;
}

function openEnvFile() {
  const dest = ensureEnv();
  shell.openPath(dest);
}

function maybeAutoStart() {
  const gate = licenseGate();
  if (!gate.allowed) {
    console.log('[Raven] auto-start skipped (no AI license)');
    return;
  }
  const prefs = loadPrefs();
  if (prefs.autoStart === false) return;
  setTimeout(() => startRaven(), 400);
}

function menuTemplateItems(options = {}) {
  const includeEnvEditor = options.includeEnvEditor !== false && !app.isPackaged;
  const prefs = loadPrefs();
  const items = [
    {
      label: 'Start Raven AI',
      click: () => startRaven(),
    },
    {
      label: 'Stop Raven AI',
      click: () => stopRaven(),
    },
    {
      label: 'Restart Raven AI',
      click: () => restartRaven(),
    },
    {
      type: 'checkbox',
      label: 'Start Raven with VirtualDeck',
      checked: prefs.autoStart !== false,
      click: (item) => {
        const next = loadPrefs();
        next.autoStart = !!item.checked;
        savePrefs(next);
      },
    },
  ];
  if (includeEnvEditor) {
    items.push({
      label: 'Open Raven settings file (developer)...',
      click: () => openEnvFile(),
    });
  }
  return items;
}

module.exports = {
  startRaven,
  stopRaven,
  isRunning,
  maybeAutoStart,
  menuTemplateItems,
  ensureEnv,
  setLicenseGate,
  checkApiKeys,
  getSetupStatus,
  updateApiKeys,
  restartRaven,
  restartRavenIfRunning,
  readEnvValue,
  openEnvFile,
  setOpenPreferences,
};
