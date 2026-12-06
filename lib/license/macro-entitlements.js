const { FREE_MACRO_CAP } = require('./constants');

/**
 * Stable macro order for free-tier active slots: oldest createdAt first, then id.
 * @param {{ id: string, createdAt?: string }[]} macros
 * @returns {{ id: string, createdAt?: string }[]}
 */
function orderMacrosForEntitlements(macros) {
  const list = Array.isArray(macros) ? macros.filter((m) => m && m.id) : [];
  return list.slice().sort((a, b) => {
    const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
    const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
    if (ta !== tb) return ta - tb;
    return String(a.id).localeCompare(String(b.id));
  });
}

/**
 * @param {{ id: string, createdAt?: string }[]} macros
 * @param {boolean} unlimitedMacros
 */
function computeMacroEntitlements(macros, unlimitedMacros) {
  const ordered = orderMacrosForEntitlements(macros);
  const activeIds = new Set();
  const lockedIds = new Set();

  if (unlimitedMacros) {
    for (const m of ordered) activeIds.add(m.id);
    return {
      ordered,
      activeIds,
      lockedIds,
      canAddMacro: true,
      macroCount: ordered.length,
      maxActiveMacros: null,
    };
  }

  ordered.forEach((m, index) => {
    if (index < FREE_MACRO_CAP) activeIds.add(m.id);
    else lockedIds.add(m.id);
  });

  return {
    ordered,
    activeIds,
    lockedIds,
    canAddMacro: ordered.length < FREE_MACRO_CAP,
    macroCount: ordered.length,
    maxActiveMacros: FREE_MACRO_CAP,
  };
}

module.exports = {
  orderMacrosForEntitlements,
  computeMacroEntitlements,
  FREE_MACRO_CAP,
};