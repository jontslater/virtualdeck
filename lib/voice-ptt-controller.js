/**
 * Push-to-talk key monitor (injectable backend for tests / platform).
 */

const { parseAccelerator } = require('../public/macro-hotkeys');

const DEFAULT_PTT_HOTKEY = 'Ctrl+Shift+Space';
/** Late Whisper transcripts after key release; keep short to avoid unrelated speech. */
const PTT_TAIL_MS = 2500;

class VoicePttController {
  /**
   * @param {object} opts
   * @param {{ start: Function, stop: Function }} opts.keyBackend
   * @param {(active: boolean) => void} [opts.onHoldChange]
   */
  constructor({ keyBackend, onHoldChange } = {}) {
    this.keyBackend = keyBackend;
    this.onHoldChange = onHoldChange || (() => {});
    this.accelerator = '';
    this.enabled = false;
    this.held = false;
    this.acceptUntil = 0;
    this._started = false;
  }

  isAcceptWindowOpen() {
    return this.held || Date.now() < this.acceptUntil;
  }

  sync({ activationMode, hotkey } = {}) {
    const mode = String(activationMode || 'wake').toLowerCase();
    const want = mode === 'ptt' || mode === 'both';
    const parsed = parseAccelerator(hotkey || DEFAULT_PTT_HOTKEY);
  const accel = parsed.valid ? parsed.accelerator : DEFAULT_PTT_HOTKEY;

    if (!want) {
      this.enabled = false;
      this._stopBackend();
      this.held = false;
      this.acceptUntil = 0;
      return { enabled: false, hotkey: accel, error: parsed.valid ? null : parsed.errors.join('; ') };
    }

    this.enabled = true;
    this.accelerator = accel;
    if (this.keyBackend && !this._started) {
      this.keyBackend.start(accel, {
        onDown: () => this._setHeld(true),
        onUp: () => this._setHeld(false),
      });
      this._started = true;
    }
    return { enabled: true, hotkey: accel, error: parsed.valid ? null : parsed.errors.join('; ') };
  }

  _setHeld(next) {
    this.held = !!next;
    if (!next) {
      this.acceptUntil = Date.now() + PTT_TAIL_MS;
    }
    this.onHoldChange(this.held);
  }

  _stopBackend() {
    if (this._started && this.keyBackend) {
      try {
        this.keyBackend.stop();
      } catch (_) {
        /* ignore */
      }
      this._started = false;
    }
  }

  dispose() {
    this._stopBackend();
  }
}

/** In-memory backend for unit tests. */
function createSimulatedPttBackend() {
  let cb = null;
  return {
    events: [],
    simulateDown() {
      if (cb && cb.onDown) cb.onDown();
    },
    simulateUp() {
      if (cb && cb.onUp) cb.onUp();
    },
    start(accel, handlers) {
      this.events.push({ op: 'start', accel });
      cb = handlers;
    },
    stop() {
      this.events.push({ op: 'stop' });
      cb = null;
    },
  };
}

module.exports = {
  VoicePttController,
  createSimulatedPttBackend,
  DEFAULT_PTT_HOTKEY,
  PTT_TAIL_MS,
};