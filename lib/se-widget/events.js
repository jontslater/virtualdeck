/**
 * Map VirtualDeck / Twitch events to StreamElements onEventReceived payloads.
 */

/**
 * @param {string} subscriptionType Twitch EventSub type or synthetic type
 * @param {object} ev
 * @returns {{ listener: string, event: object } | null}
 */
function mapTwitchToSeEvent(subscriptionType, ev) {
  if (!subscriptionType || !ev) return null;
  switch (subscriptionType) {
    case 'channel.follow':
    case 'follow':
      return {
        listener: 'follower-latest',
        event: {
          name: ev.user_name || ev.user_login || ev.name || 'follower',
          amount: 1,
        },
      };
    case 'channel.subscribe':
    case 'subscribe': {
      const tierNum =
        ev.tier === '3000' ? 3 : ev.tier === '2000' ? 2 : 1;
      return {
        listener: 'subscriber-latest',
        event: {
          name: ev.user_name || ev.user_login || ev.name || 'subscriber',
          amount: ev.cumulative_months || 1,
          tier: tierNum,
          message: ev.message || '',
          gifted: ev.is_gift || false,
          sender: ev.gifted ? ev.gifter_name : undefined,
        },
      };
    }
    case 'channel.cheer':
    case 'cheer':
      return {
        listener: 'cheer-latest',
        event: {
          name: ev.user_name || ev.user_login || ev.name || 'cheerer',
          amount: ev.bits || ev.amount || 0,
          message: ev.message ? String(ev.message) : '',
        },
      };
    case 'tip':
    case 'donation':
      return {
        listener: 'tip-latest',
        event: {
          name: ev.name || ev.from || ev.username || 'tipper',
          amount: ev.amount || ev.donationAmount || 0,
          message: ev.message ? String(ev.message) : '',
        },
      };
    case 'channel.raid':
    case 'raid':
      return {
        listener: 'raid-latest',
        event: {
          name: ev.from_broadcaster_user_name || ev.name || 'raider',
          amount: ev.viewers || ev.amount || 0,
        },
      };
    default:
      return null;
  }
}

/**
 * Build simulation event for preview/test button.
 * @param {'follower'|'subscriber'|'cheer'|'tip'} kind
 * @param {object} [overrides]
 */
function buildSimulatedEvent(kind, overrides = {}) {
  const base = {
    follower: {
      listener: 'follower-latest',
      event: { name: 'TestFollower', amount: 1 },
    },
    subscriber: {
      listener: 'subscriber-latest',
      event: { name: 'TestSub', amount: 1, tier: 1, message: 'Test sub!' },
    },
    cheer: {
      listener: 'cheer-latest',
      event: { name: 'TestCheerer', amount: 100, message: 'cheer100 great stream' },
    },
    tip: {
      listener: 'tip-latest',
      event: { name: 'TestTipper', amount: 5, message: 'keep it up!' },
    },
  };
  const row = base[kind] || base.follower;
  return {
    listener: overrides.listener || row.listener,
    event: { ...row.event, ...overrides.event },
  };
}

module.exports = { mapTwitchToSeEvent, buildSimulatedEvent };