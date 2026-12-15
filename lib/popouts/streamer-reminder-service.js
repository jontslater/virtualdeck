'use strict';

const { getPopoutEntry } = require('./store');
const { createTalkTimeTracker } = require('./mic-vad');
const {
  createReminderTriggerState,
  collectDueReminders,
} = require('./streamer-reminder-engine');
const { normalizeReminderCustomization, isTalkingPointsAllowed } = require('./reminder-settings');
const {
  generateTalkingPointFact,
  formatReminderPayload,
} = require('../talking-points/fact-service');
const { hashFactText } = require('../talking-points/fact-hash');

function createStreamerReminderService(deps) {
  const {
    getConfig,
    broadcast,
    getMainWindow,
    canUseAiAssistant,
    readLlmEnv,
    getStreamGameName,
    httpsRequest,
    fetch: fetchImpl,
  } = deps;

  const state = createReminderTriggerState();
  const usedFactHashes = new Set();
  let talkTracker = null;
  let tickTimer = null;
  let pendingReminderId = null;

  function remindersCustomization() {
    const cfg = getConfig();
    const entry = getPopoutEntry(cfg, 'reminders');
    if (!entry || !entry.enabled) return null;
    return normalizeReminderCustomization(entry.customization);
  }

  function emitReminder(payload) {
    const msg = { ...payload, streamerOnly: true, at: Date.now() };
    broadcast('popouts-streamer-reminder', msg);
    const main = getMainWindow();
    if (main && !main.isDestroyed()) {
      try {
        main.webContents.send('popouts-streamer-reminder', msg);
      } catch {
        /* ignore */
      }
    }
  }

  async function resolveReminderContent(settings, item, pickIndex) {
    const mode = settings.reminderMode;
    const proOk = isTalkingPointsAllowed(canUseAiAssistant);
    const effectiveMode = mode === 'talking_points' && proOk ? 'talking_points' : 'talk';
    const reminderId = item.id || `r-${Date.now()}`;

    if (effectiveMode === 'talk') {
      return formatReminderPayload('talk', item.text || 'Remember to talk!', reminderId);
    }

    let gameName = '';
    try {
      if (typeof getStreamGameName === 'function') gameName = await getStreamGameName();
    } catch {
      gameName = '';
    }

    const fact = await generateTalkingPointFact(
      {
        canUseAi: () => isTalkingPointsAllowed(canUseAiAssistant),
        readLlmEnv,
        httpsRequest,
        fetch: fetchImpl,
      },
      settings,
      {
        gameName,
        usedHashes: settings.noRepeatInSession ? usedFactHashes : new Set(),
        pickIndex,
      },
    );
    if (settings.noRepeatInSession && fact.hash) usedFactHashes.add(fact.hash);
    return formatReminderPayload('talking_points', fact.text, reminderId);
  }

  async function fireReminder(item, pickIndex) {
    const settings = remindersCustomization();
    if (!settings) return;
    const payload = await resolveReminderContent(settings, item, pickIndex);
    pendingReminderId = payload.id;
    emitReminder(payload);
  }

  async function onTick() {
    const settings = remindersCustomization();
    if (!settings || !settings.items.length) return;
    if (!talkTracker) {
      talkTracker = createTalkTimeTracker((settings.vadWindowMinutes || 5) * 60000);
    }
    const { due, pickIndex } = collectDueReminders(settings, talkTracker, state);
    for (const item of due) {
      await fireReminder(item, pickIndex);
    }
  }

  function onMicSample(sample) {
    const settings = remindersCustomization();
    if (!settings) return;
    const threshold = typeof settings.vadThreshold === 'number' ? settings.vadThreshold : 0.018;
    if (!talkTracker) talkTracker = createTalkTimeTracker((settings.vadWindowMinutes || 5) * 60000);
    const active =
      sample && typeof sample.active === 'boolean'
        ? sample.active
        : Number(sample && sample.rms) >= threshold;
    talkTracker.addSample(sample && sample.rms, active, sample && sample.t);
  }

  async function skipToNextFact() {
    const settings = remindersCustomization();
    if (!settings || settings.reminderMode !== 'talking_points') return { ok: false };
    if (!isTalkingPointsAllowed(canUseAiAssistant)) return { ok: false, error: 'pro' };
    const item = {
      id: pendingReminderId || `skip-${Date.now()}`,
      text: 'Remember to talk!',
      triggerType: 'interval',
      intervalMinutes: 0,
    };
    const payload = await resolveReminderContent(settings, item, state.pickCounter + 1);
    pendingReminderId = payload.id;
    emitReminder(payload);
    return { ok: true, payload };
  }

  function clearSession() {
    usedFactHashes.clear();
    state.firedAt.clear();
    state.pickCounter = 0;
  }

  function start() {
    if (tickTimer) return;
    tickTimer = setInterval(() => {
      void onTick();
    }, 5000);
  }

  function stop() {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = null;
  }

  return {
    start,
    stop,
    onMicSample,
    skipToNextFact,
    clearSession,
    remindersCustomization,
    /** @internal testing */
    _state: state,
    _usedFactHashes: usedFactHashes,
  };
}

module.exports = { createStreamerReminderService };