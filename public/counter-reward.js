(function (global) {
  function normalizeRewardTitle(value) {
    return String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[-_]/g, ' ')
      .replace(/\s+/g, ' ');
  }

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

  global.vdCounterReward = {
    isCounterRewardRedemption,
  };
})(window);