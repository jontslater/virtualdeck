'use strict';

const {
  DEFAULT_TEMPLATE,
  fillRaidShoutoutTemplate,
  ShoutoutRateLimiter,
  RaidShoutoutSession,
  RaidShoutoutQueue,
  RaidShoutoutHelixClient,
  buildRaiderContext,
} = require('./raid-shoutout');
const { generateRaidShoutoutText, RAID_SHOUTOUT_THEMES } = require('./raid-shoutout-ai');
const { splitChatMessages, TWITCH_CHAT_MAX_LEN } = require('./socials');

function normalizeButtonConfig(btn) {
  const b = btn || {};
  return {
    template: String(b.raidShoutoutTemplate || '').trim() || DEFAULT_TEMPLATE,
    nativeShoutout: b.nativeShoutout !== false,
    chatMessage: b.chatMessage !== false,
    useAiShoutout: !!b.useAiShoutout,
    aiTheme: b.aiTheme || 'hype',
    aiCustomStyle: String(b.aiCustomStyle || '').trim(),
    aiLength: b.aiLength || 'medium',
  };
}

function createRaidShoutoutService(deps) {
  const session = new RaidShoutoutSession();
  const rateLimiter = new ShoutoutRateLimiter(deps.nowFn);
  const previews = new Map();

  let helixClient = null;
  function getHelix() {
    if (helixClient) return helixClient;
    helixClient = new RaidShoutoutHelixClient({
      fetchFn: deps.fetchFn,
      getClientId: deps.getClientId,
      getAccessToken: deps.getAccessToken,
      getBroadcasterId: deps.getBroadcasterId,
      getModeratorId: deps.getModeratorId,
    });
    return helixClient;
  }

  const queue = new RaidShoutoutQueue({
    executeOne: async (payload) => {
      await executeForRaid(payload.buttonConfig, payload.raid, { forcePost: true, skipPreview: true });
    },
    nowFn: deps.nowFn,
  });

  function broadcastState() {
    if (typeof deps.onStateChange === 'function') {
      deps.onStateChange({
        raids: session.listRaids(),
        newestUnshouted: session.getNewestUnshouted(),
        unshoutedCount: session.unshoutedCount(),
      });
    }
  }

  function recordIncomingRaid(eventData, { fake } = {}) {
    if (!eventData) return null;
    const login = eventData.from_broadcaster_user_login || eventData.from_broadcaster_user_name;
    if (!login) return null;
    const entry = session.addRaid({
      login,
      displayName: eventData.from_broadcaster_user_name || login,
      viewers: eventData.viewers,
      fake: !!fake,
    });
    broadcastState();
    return entry;
  }

  async function sendChat(text) {
    const helix = getHelix();
    const parts = splitChatMessages(text, TWITCH_CHAT_MAX_LEN);
    const results = [];
    for (const part of parts) {
      const helixRes = await helix.sendHelixChatMessage(part);
      if (helixRes.ok) {
        results.push({ ok: true, via: 'helix' });
        continue;
      }
      if (typeof deps.sayInTwitchChat === 'function') {
        const ok = await deps.sayInTwitchChat(part);
        results.push({ ok: !!ok, via: 'irc', error: helixRes.error });
      } else {
        results.push({ ok: false, error: helixRes.error });
      }
    }
    const ok = results.every((r) => r.ok);
    return { ok, results };
  }

  async function executeForRaid(buttonConfig, raid, opts = {}) {
    const cfg = normalizeButtonConfig(buttonConfig);
    if (!raid) return { ok: false, error: 'no_raid' };

    const helix = getHelix();
    const raiderCtx = await buildRaiderContext(helix, raid.login);
    raiderCtx.viewers = raid.viewers;

    const toasts = [];
    let nativeSkipped = null;
    let nativeOk = false;

    if (cfg.nativeShoutout && raiderCtx.userId) {
      const live = await helix.isBroadcasterLive(await deps.getBroadcasterId()).catch(() => false);
      const localLimit = rateLimiter.canShoutoutTarget(raid.login);
      if (!live) {
        nativeSkipped = { reason: 'not_live', message: 'Offline — skipped native shoutout; chat only.' };
        toasts.push(nativeSkipped.message);
      } else if (!localLimit.allowed) {
        nativeSkipped = {
          reason: localLimit.reason,
          message: `Native shoutout skipped (cooldown). Chat will still send.`,
        };
        toasts.push(nativeSkipped.message);
      } else {
        const scope = await helix.validateToken();
        if (!scope.hasShoutoutScope) {
          nativeSkipped = { reason: 'missing_scope', message: 'Reconnect Twitch for native shoutouts.' };
          toasts.push(nativeSkipped.message);
        } else {
          const shout = await helix.sendNativeShoutout(raiderCtx.userId);
          if (shout.ok) {
            nativeOk = true;
            rateLimiter.recordShoutout(raid.login);
          } else if (shout.reason === 'cooldown' || shout.reason === 'not_live') {
            nativeSkipped = { reason: shout.reason, message: shout.error };
            toasts.push(shout.error);
          } else if (shout.needsReconnect) {
            nativeSkipped = { reason: 'missing_scope', message: shout.error };
            toasts.push(shout.error);
          } else {
            nativeSkipped = { reason: 'error', message: shout.error || 'Native shoutout failed' };
            toasts.push(nativeSkipped.message);
          }
        }
      }
    }

    let chatOk = false;
    if (cfg.chatMessage) {
      const msg = opts.messageText || fillRaidShoutoutTemplate(cfg.template, raiderCtx);
      const chatRes = await sendChat(msg);
      chatOk = chatRes.ok;
      if (!chatRes.ok) {
        toasts.push(chatRes.results && chatRes.results[0] && chatRes.results[0].error
          ? chatRes.results[0].error
          : 'Chat message failed');
      }
    }

    if (chatOk || nativeOk) {
      session.markShoutedOut(raid.id);
      broadcastState();
    }

    return {
      ok: chatOk || nativeOk,
      nativeOk,
      chatOk,
      nativeSkipped,
      toasts,
      raid,
      messageText: opts.messageText,
    };
  }

  async function trigger(buttonId, buttonConfig, options = {}) {
    const cfg = normalizeButtonConfig(buttonConfig);
    const action = options.action || 'press';

    if (action === 'cancel') {
      previews.delete(buttonId);
      return { ok: true, cancelled: true };
    }

    if (action === 'confirm') {
      const preview = previews.get(buttonId);
      if (!preview) return { ok: false, error: 'No preview to confirm' };
      previews.delete(buttonId);
      const out = await executeForRaid(cfg, preview.raid, { messageText: preview.text, forcePost: true });
      if (typeof deps.onToast === 'function' && out.toasts) {
        for (const t of out.toasts) deps.onToast(t);
      }
      return { ok: out.ok, posted: true, ...out };
    }

    let raid = null;
    if (options.targetLogin) {
      raid = session.getByLogin(options.targetLogin) || session.listRaids().find((r) => r.login === options.targetLogin);
    } else {
      raid = session.getNewestUnshouted();
    }

    if (!raid) return { ok: false, error: 'No pending raids to shout out' };

    if (options.shoutOutAll) {
      const targets = session.listRaids().filter((r) => !r.shoutedOut);
      queue.enqueueMany(targets.map((r) => ({ buttonConfig: cfg, raid: r })));
      return { ok: true, queued: targets.length };
    }

    const aiGate = typeof deps.licenseGate === 'function' ? deps.licenseGate() : { allowed: true };
    if (cfg.useAiShoutout) {
      if (!aiGate.allowed) {
        return {
          ok: false,
          needsPro: true,
          error: aiGate.message || 'Raid shoutout AI requires VirtualDeck Pro',
        };
      }
      const apiKey = deps.getLlmApiKey && deps.getLlmApiKey();
      const model = deps.getLlmModel && deps.getLlmModel();
      const helix = getHelix();
      const raiderCtx = await buildRaiderContext(helix, raid.login);
      raiderCtx.viewers = raid.viewers;
      const ai = await generateRaidShoutoutText({
        apiKey,
        model,
        raiderCtx,
        themeId: cfg.aiTheme,
        customStyle: cfg.aiCustomStyle,
        lengthKey: cfg.aiLength,
      });
      if (!ai.ok) return { ok: false, error: ai.error };
      previews.set(buttonId, { raid, text: ai.text });
      if (typeof deps.onPreview === 'function') {
        deps.onPreview({ buttonId, raid, text: ai.text });
      }
      return { ok: true, preview: true, text: ai.text, raid };
    }

    const out = await executeForRaid(cfg, raid);
    if (typeof deps.onToast === 'function' && out.toasts) {
      for (const t of out.toasts) deps.onToast(t);
    }
    return out;
  }

  return {
    session,
    rateLimiter,
    RAID_SHOUTOUT_THEMES,
    recordIncomingRaid,
    trigger,
    listRaids: () => session.listRaids(),
    getState: () => ({
      raids: session.listRaids(),
      newestUnshouted: session.getNewestUnshouted(),
      unshoutedCount: session.unshoutedCount(),
    }),
    validateScopes: async () => getHelix().validateToken(),
    addFakeRaid: () => {
      const entry = session.addRaid({
        login: 'T3stRaid3r',
        displayName: 'Test Raider',
        viewers: 42,
        fake: true,
      });
      broadcastState();
      return entry;
    },
  };
}

module.exports = {
  createRaidShoutoutService,
  normalizeButtonConfig,
  DEFAULT_TEMPLATE,
  fillRaidShoutoutTemplate,
};