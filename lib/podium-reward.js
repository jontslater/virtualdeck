/**
 * First / Second / Third podium channel point reward — pure logic (no I/O).
 */

const DEFAULT_SPOT_COUNT = 3;
const DEFAULT_SPOT_TITLES = ['First', 'Second', 'Third'];
const DEFAULT_CHAT_MESSAGES = [
  '{user} takes {place}!',
  '{user} takes {place}!',
  '{user} takes {place}!',
];

function ordinalPlace(index) {
  const n = index + 1;
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function clampSpotCount(n) {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v)) return DEFAULT_SPOT_COUNT;
  return Math.min(5, Math.max(2, v));
}

function normalizeSpotTitles(spotCount, titles) {
  const count = clampSpotCount(spotCount);
  const list = Array.isArray(titles) ? titles.map((t) => String(t || '').trim()) : [];
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(list[i] || DEFAULT_SPOT_TITLES[i] || `Spot ${i + 1}`);
  }
  return out;
}

function normalizeChatMessages(spotCount, messages) {
  const count = clampSpotCount(spotCount);
  const list = Array.isArray(messages) ? messages.map((m) => String(m ?? '')) : [];
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(list[i] ?? DEFAULT_CHAT_MESSAGES[i] ?? '{user} takes {place}!');
  }
  return out;
}

function defaultPodiumConfig() {
  const spotCount = DEFAULT_SPOT_COUNT;
  return {
    enabled: true,
    rewardLinked: false,
    rewardId: '',
    spotCount,
    spotTitles: normalizeSpotTitles(spotCount, DEFAULT_SPOT_TITLES),
    chatMessages: normalizeChatMessages(spotCount, DEFAULT_CHAT_MESSAGES),
    cost: 500,
    sendChat: true,
    deckTriggerLabel: '',
    soundEnabled: false,
    soundPath: '',
    soundVolume: 0.7,
    triggerChannelPointsAlert: false,
    currentSpotIndex: 0,
    winners: [],
    claimedUserIds: [],
    pausedForStream: false,
  };
}

function migratePodiumConfig(raw) {
  const base = defaultPodiumConfig();
  const input = raw && typeof raw === 'object' ? raw : {};
  const spotCount = clampSpotCount(input.spotCount ?? base.spotCount);
  const config = {
    ...base,
    ...input,
    spotCount,
    spotTitles: normalizeSpotTitles(spotCount, input.spotTitles || base.spotTitles),
    chatMessages: normalizeChatMessages(spotCount, input.chatMessages || base.chatMessages),
    cost: Math.max(1, Math.floor(Number(input.cost) || base.cost)),
    currentSpotIndex: Math.max(0, Math.floor(Number(input.currentSpotIndex) || 0)),
    winners: Array.isArray(input.winners) ? input.winners.slice() : [],
    claimedUserIds: Array.isArray(input.claimedUserIds)
      ? input.claimedUserIds.map((id) => String(id))
      : [],
  };
  if (config.winners.length > config.spotCount) {
    config.winners = config.winners.slice(0, config.spotCount);
  }
  if (config.currentSpotIndex > config.spotCount) {
    config.currentSpotIndex = config.spotCount;
  }
  return config;
}

function isPodiumRewardRedemption(event, config) {
  if (!config || !config.rewardId || config.enabled === false) return false;
  const reward = (event && event.reward) || {};
  if (!reward.id) return false;
  return String(reward.id) === String(config.rewardId);
}

function formatPodiumMessage(template, ctx) {
  const user = ctx.user_login || ctx.user_name || ctx.user || 'viewer';
  const display = ctx.display_name || user;
  const place = ctx.place || '';
  const spotTitle = ctx.spotTitle || '';
  return String(template || '')
    .replace(/\{user\}/gi, user)
    .replace(/\{username\}/gi, user)
    .replace(/\{display_name\}/gi, display)
    .replace(/\{place\}/gi, place)
    .replace(/\{spot\}/gi, spotTitle);
}

/**
 * Body for POST /helix/channel_points/custom_rewards (create).
 */
function buildCreateRewardBody(config) {
  const migrated = migratePodiumConfig(config);
  const title = migrated.spotTitles[0] || 'First';
  return {
    title,
    cost: migrated.cost,
    prompt: 'Claim your podium spot!',
    is_enabled: true,
    is_paused: false,
    is_user_input_required: false,
    is_max_per_stream_enabled: true,
    max_per_stream: migrated.spotCount,
    is_max_per_user_per_stream_enabled: true,
    max_per_user_per_stream: 1,
    should_redemptions_skip_request_queue: false,
  };
}

/**
 * After claiming spot at spotIndex (0-based), what to PATCH on Twitch.
 */
function buildRewardPatchAfterClaim(config, spotIndexJustClaimed) {
  const migrated = migratePodiumConfig(config);
  const nextIndex = spotIndexJustClaimed + 1;
  if (nextIndex >= migrated.spotCount) {
    return { is_paused: true };
  }
  return {
    title: migrated.spotTitles[nextIndex],
    is_paused: false,
    is_enabled: true,
  };
}

function buildRewardPatchForReset(config) {
  const migrated = migratePodiumConfig(config);
  return {
    title: migrated.spotTitles[0] || 'First',
    is_paused: false,
    is_enabled: true,
    is_max_per_stream_enabled: true,
    max_per_stream: migrated.spotCount,
    is_max_per_user_per_stream_enabled: true,
    max_per_user_per_stream: 1,
  };
}

function buildRewardPatchForSpotCountChange(config) {
  const migrated = migratePodiumConfig(config);
  const patch = {
    is_max_per_stream_enabled: true,
    max_per_stream: migrated.spotCount,
  };
  if (migrated.currentSpotIndex === 0 && !migrated.pausedForStream) {
    patch.title = migrated.spotTitles[0];
  }
  return patch;
}

/**
 * Plan a single redemption against in-memory config state.
 * @returns {{ ok: boolean, reason?: string, spotIndex?: number, winner?: object, nextConfig?: object, helixPatch?: object, chatMessage?: string, pauseAfter?: boolean }}
 */
function planPodiumRedemption(config, event) {
  const migrated = migratePodiumConfig(config);
  if (!migrated.rewardId) return { ok: false, reason: 'not_linked' };
  if (!isPodiumRewardRedemption(event, migrated)) return { ok: false, reason: 'not_podium_reward' };
  if (migrated.currentSpotIndex >= migrated.spotCount) {
    return { ok: false, reason: 'podium_full' };
  }

  const userId = event.user_id != null ? String(event.user_id) : '';
  if (!userId) return { ok: false, reason: 'missing_user' };

  if (migrated.claimedUserIds.includes(userId)) {
    return { ok: false, reason: 'duplicate_user' };
  }
  for (const w of migrated.winners) {
    if (w && String(w.user_id) === userId) {
      return { ok: false, reason: 'duplicate_user' };
    }
  }

  const spotIndex = migrated.currentSpotIndex;
  const place = ordinalPlace(spotIndex);
  const spotTitle = migrated.spotTitles[spotIndex] || place;
  const winner = {
    user_id: userId,
    user_login: event.user_login || event.user_name || '',
    user_name: event.user_name || event.user_login || '',
    display_name: event.display_name || event.user_login || event.user_name || '',
    spotIndex,
    place,
    spotTitle,
    redeemed_at: new Date().toISOString(),
    redemption_id: event.id || event.redemption_id || '',
  };

  const nextConfig = migratePodiumConfig({
    ...migrated,
    currentSpotIndex: spotIndex + 1,
    winners: [...migrated.winners, winner],
    claimedUserIds: [...migrated.claimedUserIds, userId],
    pausedForStream: spotIndex + 1 >= migrated.spotCount,
  });

  const helixPatch = buildRewardPatchAfterClaim(migrated, spotIndex);
  const chatTemplate = migrated.chatMessages[spotIndex] ?? '';
  const chatMessage =
    migrated.sendChat && chatTemplate
      ? formatPodiumMessage(chatTemplate, {
          ...winner,
          place,
          spotTitle,
        })
      : '';

  return {
    ok: true,
    spotIndex,
    winner,
    nextConfig,
    helixPatch,
    chatMessage,
    pauseAfter: spotIndex + 1 >= migrated.spotCount,
  };
}

function resetPodiumForNewStream(config) {
  const migrated = migratePodiumConfig(config);
  return migratePodiumConfig({
    ...migrated,
    currentSpotIndex: 0,
    winners: [],
    claimedUserIds: [],
    pausedForStream: false,
  });
}

function missingPodiumManageScopes(scopes) {
  if (!Array.isArray(scopes)) return ['channel:manage:redemptions'];
  const required = ['channel:manage:redemptions'];
  return required.filter((s) => !scopes.includes(s));
}

function createPodiumQueue() {
  let chain = Promise.resolve();
  return function enqueue(task) {
    const run = chain.then(() => task());
    chain = run.catch(() => {});
    return run;
  };
}

module.exports = {
  DEFAULT_SPOT_COUNT,
  DEFAULT_SPOT_TITLES,
  ordinalPlace,
  clampSpotCount,
  defaultPodiumConfig,
  migratePodiumConfig,
  isPodiumRewardRedemption,
  formatPodiumMessage,
  buildCreateRewardBody,
  buildRewardPatchAfterClaim,
  buildRewardPatchForReset,
  buildRewardPatchForSpotCountChange,
  planPodiumRedemption,
  resetPodiumForNewStream,
  missingPodiumManageScopes,
  createPodiumQueue,
};