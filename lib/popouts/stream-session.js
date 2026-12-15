'use strict';

function createStreamSessionTracker() {
  let streamLive = false;
  let streamStartedAt = null;
  let followers = 0;
  let subs = 0;
  let gifts = 0;
  let cheers = 0;
  let raids = 0;
  let redeems = 0;

  function resetCounters() {
    followers = 0;
    subs = 0;
    gifts = 0;
    cheers = 0;
    raids = 0;
    redeems = 0;
    streamStartedAt = streamLive ? Date.now() : null;
  }

  function setStreamLive(isLive) {
    const next = !!isLive;
    if (next && !streamLive) {
      streamLive = true;
      resetCounters();
      return { transitioned: 'live' };
    }
    if (!next && streamLive) {
      streamLive = false;
      streamStartedAt = null;
      return { transitioned: 'offline' };
    }
    streamLive = next;
    return { transitioned: null };
  }

  function recordEventSub(type) {
    const t = String(type || '');
    if (t === 'channel.follow') followers += 1;
    else if (t === 'channel.subscribe' || t === 'channel.subscription.message') subs += 1;
    else if (t === 'channel.subscription.gift') gifts += 1;
    else if (t === 'channel.cheer') cheers += 1;
    else if (t === 'channel.raid') raids += 1;
    else if (t === 'channel.channel_points_custom_reward_redemption.add') redeems += 1;
    else if (t === 'poll.follow') followers += 1;
  }

  function snapshot() {
    const uptimeMs =
      streamLive && streamStartedAt ? Math.max(0, Date.now() - streamStartedAt) : 0;
    return {
      streamLive,
      streamStartedAt,
      uptimeMs,
      followersThisStream: followers,
      subsThisStream: subs,
      giftsThisStream: gifts,
      cheersThisStream: cheers,
      raidsThisStream: raids,
      redeemsThisStream: redeems,
    };
  }

  return {
    setStreamLive,
    recordEventSub,
    snapshot,
    resetCounters,
  };
}

module.exports = { createStreamSessionTracker };