const { normalizeRewardTitle } = require('./daily-checkin-reward');

/**
 * Whether a channel point redemption should trigger this counter.
 * @param {object} event EventSub redemption event payload
 * @param {object} counter Counter definition
 */
function isCounterRewardRedemption(event, counter) {
  if (!counter || counter.enabled === false) return false;
  const rewardId = counter.rewardId ? String(counter.rewardId) : '';
  const rewardName = counter.rewardName ? String(counter.rewardName).trim() : '';
  if (!rewardId && !rewardName) return false;

  const reward = (event && event.reward) || {};
  const eventTitle = reward.title || reward.name || event.reward_title || '';

  if (rewardId && reward.id && String(reward.id) === rewardId) {
    return true;
  }
  if (!rewardName) return false;
  const a = normalizeRewardTitle(eventTitle);
  const b = normalizeRewardTitle(rewardName);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

module.exports = {
  isCounterRewardRedemption,
};