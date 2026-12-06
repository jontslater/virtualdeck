/**
 * Build StreamElements-style session.data for custom widgets.
 */

function emptyLatest() {
  return { name: '', amount: 0, message: '' };
}

/**
 * @param {object} state persisted se-widget runtime state
 * @param {object} opts
 * @param {string} [opts.channelName]
 * @param {number} [opts.followerTotal]
 */
function buildSessionData(state, opts = {}) {
  const s = state || {};
  const goals = s.goals || {};
  const counts = s.counts || {};
  const latest = s.latest || {};

  const followerSession = counts.followerSession || 0;
  const subscriberSession = counts.subscriberSession || 0;
  const cheerSession = counts.cheerSession || 0;
  const tipSession = counts.tipSession || 0;

  const followerGoal = goals.follower || {};
  const subscriberGoal = goals.subscriber || {};
  const cheerGoal = goals.cheer || {};
  const tipGoal = goals.tip || {};

  const followerProgress =
    followerGoal.progress != null ? followerGoal.progress : followerSession;
  const subscriberProgress =
    subscriberGoal.progress != null ? subscriberGoal.progress : subscriberSession;
  const cheerProgress = cheerGoal.progress != null ? cheerGoal.progress : cheerSession;
  const tipProgress = tipGoal.progress != null ? tipGoal.progress : tipSession;

  const data = {
    'follower-latest': latest.follower || emptyLatest(),
    'follower-session': { count: followerSession },
    'follower-goal': {
      amount: followerProgress,
      target: followerGoal.target || 100,
    },
    'follower-total': { count: opts.followerTotal != null ? opts.followerTotal : followerSession },

    'subscriber-latest': latest.subscriber || emptyLatest(),
    'subscriber-session': { count: subscriberSession },
    'subscriber-goal': {
      amount: subscriberProgress,
      target: subscriberGoal.target || 50,
    },
    'subscriber-total': { count: counts.subscriberTotal || subscriberSession },

    'cheer-latest': latest.cheer || emptyLatest(),
    'cheer-session': { amount: cheerSession },
    'cheer-goal': {
      amount: cheerProgress,
      target: cheerGoal.target || 1000,
    },
    'cheer-total': { amount: counts.cheerTotal || cheerSession },

    'tip-latest': latest.tip || emptyLatest(),
    'tip-session': { amount: tipSession },
    'tip-goal': {
      amount: tipProgress,
      target: tipGoal.target || 100,
    },
    'tip-total': { amount: counts.tipTotal || tipSession },

    'tip-count': { count: counts.tipCount || 0 },
    'cheer-count': { count: counts.cheerCount || 0 },
  };

  if (latest.raid) {
    data['raid-latest'] = latest.raid;
  }

  return data;
}

/**
 * @param {object} state
 * @param {Record<string, unknown>} fieldData
 * @param {object} channel
 */
function buildWidgetLoadDetail(state, fieldData, channel = {}) {
  const sessionData = buildSessionData(state, {
    channelName: channel.username,
    followerTotal: state?.counts?.followerTotal,
  });
  return {
    fieldData: fieldData || {},
    channel: {
      username: channel.username || 'virtualdeck',
      displayName: channel.displayName || channel.username || 'VirtualDeck',
      apiToken: '',
      ...channel,
    },
    session: { data: sessionData },
    currency: { code: 'USD', symbol: '$' },
    recents: [],
  };
}

/**
 * Apply an SE listener event to mutable runtime state.
 * @param {object} state
 * @param {string} listener
 * @param {object} event
 */
function applySeEventToState(state, listener, event) {
  const next = JSON.parse(JSON.stringify(state || defaultRuntimeState()));
  const ev = event || {};
  const name = ev.name || '';
  const amount = Number(ev.amount) || 0;

  switch (listener) {
    case 'follower-latest':
      next.latest.follower = { name, amount: 1, message: ev.message || '' };
      next.counts.followerSession = (next.counts.followerSession || 0) + 1;
      if (next.goals.follower.progress == null) {
        next.goals.follower.progress = next.counts.followerSession;
      } else {
        next.goals.follower.progress += 1;
      }
      break;
    case 'subscriber-latest':
      next.latest.subscriber = {
        name,
        amount: amount || 1,
        message: ev.message || '',
        tier: ev.tier,
      };
      next.counts.subscriberSession = (next.counts.subscriberSession || 0) + 1;
      if (next.goals.subscriber.progress == null) {
        next.goals.subscriber.progress = next.counts.subscriberSession;
      } else {
        next.goals.subscriber.progress += 1;
      }
      break;
    case 'cheer-latest':
      next.latest.cheer = { name, amount, message: ev.message || '' };
      next.counts.cheerSession = (next.counts.cheerSession || 0) + amount;
      next.counts.cheerCount = (next.counts.cheerCount || 0) + 1;
      if (next.goals.cheer.progress == null) {
        next.goals.cheer.progress = next.counts.cheerSession;
      } else {
        next.goals.cheer.progress += amount;
      }
      break;
    case 'tip-latest':
      next.latest.tip = { name, amount, message: ev.message || '' };
      next.counts.tipSession = (next.counts.tipSession || 0) + amount;
      next.counts.tipCount = (next.counts.tipCount || 0) + 1;
      if (next.goals.tip.progress == null) {
        next.goals.tip.progress = next.counts.tipSession;
      } else {
        next.goals.tip.progress += amount;
      }
      break;
    case 'raid-latest':
      next.latest.raid = { name, amount };
      break;
    default:
      break;
  }
  return next;
}

function defaultRuntimeState() {
  return {
    goals: {
      follower: { target: 100, progress: null },
      subscriber: { target: 50, progress: null },
      cheer: { target: 1000, progress: null },
      tip: { target: 100, progress: null },
    },
    counts: {
      followerSession: 0,
      subscriberSession: 0,
      cheerSession: 0,
      tipSession: 0,
      cheerCount: 0,
      tipCount: 0,
    },
    latest: {},
    primaryGoalType: 'follower',
  };
}

function defaultConfig() {
  return {
    version: 1,
    activeWidgetId: null,
    fieldDataByWidget: {},
    runtime: defaultRuntimeState(),
    kvStore: {},
    importedWidgetIds: [],
  };
}

module.exports = {
  buildSessionData,
  buildWidgetLoadDetail,
  applySeEventToState,
  defaultRuntimeState,
  defaultConfig,
};