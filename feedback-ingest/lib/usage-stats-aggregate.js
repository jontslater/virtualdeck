/**
 * Pure aggregation helpers for anonymous usage stats (no IPs / user agents).
 * Used by api/stats.js and unit tests.
 */

/**
 * @param {string} day YYYY-MM-DD
 * @param {number} days
 * @returns {string}
 */
function addDays(day, days) {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Last N calendar days ending at endDay (inclusive), oldest first.
 * @param {string} endDay
 * @param {number} n
 * @returns {string[]}
 */
function listDaysEndingAt(endDay, n) {
  const out = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    out.push(addDays(endDay, -i));
  }
  return out;
}

/**
 * @param {Map<string, Set<string>>|object} activeByDay day -> Set of installIds
 * @param {Map<string, string>|object} firstSeenByInstall installId -> first day
 * @param {string} endDay
 * @param {number} [windowDays=30]
 */
function aggregateUsageStats(activeByDay, firstSeenByInstall, endDay, windowDays = 30) {
  const getActive = (day) => {
    if (activeByDay instanceof Map) return activeByDay.get(day) || new Set();
    const v = activeByDay && activeByDay[day];
    return v instanceof Set ? v : new Set(Array.isArray(v) ? v : []);
  };
  const firstEntries =
    firstSeenByInstall instanceof Map
      ? [...firstSeenByInstall.entries()]
      : Object.entries(firstSeenByInstall || {});

  const days = listDaysEndingAt(endDay, windowDays);
  const newByDay = new Map(days.map((d) => [d, 0]));
  for (const [, firstDay] of firstEntries) {
    if (newByDay.has(firstDay)) {
      newByDay.set(firstDay, newByDay.get(firstDay) + 1);
    }
  }

  const dailyActiveInstalls = days.map((day) => ({
    day,
    count: getActive(day).size,
  }));

  const newInstalls = days.map((day) => ({
    day,
    count: newByDay.get(day) || 0,
  }));

  /**
   * Average retention for mature cohorts: last `windowDays` cohort days whose
   * check day (cohort + offset) is on or before endDay.
   */
  function retentionRate(offsetDays) {
    const cohortEnd = addDays(endDay, -offsetDays);
    const cohortDays = listDaysEndingAt(cohortEnd, windowDays);
    let cohorts = 0;
    let returned = 0;
    for (const cohortDay of cohortDays) {
      const checkDay = addDays(cohortDay, offsetDays);
      if (checkDay > endDay) continue;
      const cohortInstalls = firstEntries
        .filter(([, firstDay]) => firstDay === cohortDay)
        .map(([id]) => id);
      if (cohortInstalls.length === 0) continue;
      cohorts += cohortInstalls.length;
      const active = getActive(checkDay);
      for (const id of cohortInstalls) {
        if (active.has(id)) returned += 1;
      }
    }
    if (cohorts === 0) return null;
    return Math.round((returned / cohorts) * 1000) / 1000;
  }

  return {
    dailyActiveInstalls,
    newInstalls,
    retention: {
      d1: retentionRate(1),
      d7: retentionRate(7),
      d30: retentionRate(30),
    },
    window: {
      startDay: days[0],
      endDay,
      days: windowDays,
    },
  };
}

module.exports = {
  addDays,
  listDaysEndingAt,
  aggregateUsageStats,
};
