/**
 * While VirtualDeck push-to-talk is held, arm Raven's host mic listener so the next
 * Whisper transcript is accepted without a wake word (POST /api/copilot/wake-arm).
 */
const http = require('http');
const https = require('https');
const { DEFAULT_CONTROLLER_BASE } = require('./raven-ai-control');
const { PTT_TAIL_MS } = require('./voice-ptt-controller');

const WAKE_ARM_HOLD_MS = 120_000;
const WAKE_ARM_REFRESH_MS = 2000;
const CONTROLLER_CANDIDATES = ['http://127.0.0.1:3004', 'http://127.0.0.1:3014'];

function postJson(url, body, timeoutMs = 1200) {
  return new Promise((resolve) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      resolve({ ok: false, error: 'bad url' });
      return;
    }
    const data = JSON.stringify(body || {});
    const lib = parsed.protocol === 'https:' ? https : http;
    const req = lib.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = text ? JSON.parse(text) : {};
          } catch {
            json = { raw: text };
          }
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            body: json,
          });
        });
      },
    );
    req.on('error', (err) => resolve({ ok: false, error: err.message || String(err) }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, error: 'timeout' });
    });
    req.write(data);
    req.end();
  });
}

function controllerBases(preferred) {
  const bases = new Set();
  const norm = (b) => String(b || '').trim().replace(/\/+$/, '');
  if (preferred) bases.add(norm(preferred));
  bases.add(norm(DEFAULT_CONTROLLER_BASE));
  for (const c of CONTROLLER_CANDIDATES) bases.add(c);
  return [...bases].filter(Boolean);
}

async function extendWakeArmOnBase(base, ms, active) {
  const url = `${base}/api/copilot/wake-arm`;
  return postJson(url, { ms, active: active !== false });
}

/**
 * @param {object} opts
 * @param {boolean} opts.held
 * @param {string} [opts.controllerBase]
 * @param {(msg: string, extra?: object) => void} [opts.log]
 */
class RavenCopilotPttSync {
  constructor({ controllerBase, log } = {}) {
    this.controllerBase = controllerBase || '';
    this.log = log || (() => {});
    this._refreshTimer = null;
    this._lastArmOk = false;
  }

  setControllerBase(base) {
    this.controllerBase = String(base || '').trim();
  }

  async onHoldChange(held) {
    if (held) {
      await this._arm(WAKE_ARM_HOLD_MS, true);
      this._startRefresh();
      return;
    }
    this._stopRefresh();
    await this._arm(PTT_TAIL_MS, false);
  }

  _startRefresh() {
    this._stopRefresh();
    this._refreshTimer = setInterval(() => {
      void this._arm(WAKE_ARM_HOLD_MS, true);
    }, WAKE_ARM_REFRESH_MS);
    if (this._refreshTimer.unref) this._refreshTimer.unref();
  }

  _stopRefresh() {
    if (this._refreshTimer) {
      clearInterval(this._refreshTimer);
      this._refreshTimer = null;
    }
  }

  async _arm(ms, active) {
    for (const base of controllerBases(this.controllerBase)) {
      const res = await extendWakeArmOnBase(base, ms, active);
      if (res.ok) {
        this._lastArmOk = true;
        return res;
      }
      if (res.status === 503 || res.status === 404) continue;
    }
    if (!this._lastArmOk) {
      this.log(
        '[VoicePTT] Raven wake-arm endpoint not available — hold-to-talk may still require Hey Raven until Raven is updated.',
      );
    }
    return { ok: false };
  }

  dispose() {
    this._stopRefresh();
  }
}

module.exports = {
  RavenCopilotPttSync,
  extendWakeArmOnBase,
  postJson,
  WAKE_ARM_HOLD_MS,
};