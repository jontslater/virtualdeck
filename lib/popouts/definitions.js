'use strict';

/** @typedef {'buttons'|'chat'|'stats'|'raven'|'reminders'|'events'} PopoutId */

const POPOUT_IDS = /** @type {const} */ ([
  'buttons',
  'chat',
  'stats',
  'raven',
  'reminders',
  'events',
]);

const POPOUT_LABELS = {
  buttons: 'Buttons',
  chat: 'Twitch Chat',
  stats: 'Stream Stats',
  raven: 'Raven Replies',
  reminders: 'Reminders',
  events: 'Live Events',
};

function defaultWindowBounds(id, index = 0) {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return {
    x: 80 + col * 40,
    y: 80 + row * 36,
    width: id === 'buttons' ? 360 : 320,
    height: id === 'chat' ? 420 : id === 'buttons' ? 400 : 280,
  };
}

function defaultPopoutEntry(id, orderIndex) {
  return {
    id,
    enabled: false,
    open: false,
    order: orderIndex,
    bounds: defaultWindowBounds(id, orderIndex),
    framed: id !== 'chat',
    alwaysOnTop: true,
    compact: false,
    fontSize: 13,
    opacity: 0.92,
    customization: defaultCustomization(id),
  };
}

function defaultCustomization(id) {
  switch (id) {
    case 'buttons':
      return {
        gridCols: 3,
        gridRows: 3,
        pageIndex: 0,
        buttonIds: [],
        showAllPages: false,
        showHotkeys: true,
      };
    case 'chat':
      return { showTimestamps: true };
    case 'stats':
      return {
        showViewers: true,
        showFollowersStream: true,
        showSubsStream: true,
        showUptime: true,
        showSubathon: false,
        subathonEndIso: '',
      };
    case 'raven':
      return { maxLines: 200 };
    case 'reminders':
      return {
        items: [
          {
            id: 'remember-talk',
            text: 'Remember to talk!',
            triggerType: 'interval',
            intervalMinutes: 15,
            style: 'default',
          },
        ],
        micDeviceId: '',
        vadThreshold: 0.018,
        vadWindowMinutes: 5,
        minTalkPercent: 8,
        reminderMode: 'talk',
        gameFactsEnabled: true,
        categories: ['gaming', 'science', 'space', 'animals', 'history', 'food', 'movies_tv', 'sports', 'weird'],
        customTopic: '',
        familyFriendly: true,
        factLength: 'short',
        noRepeatInSession: true,
      };
    case 'events':
      return {
        types: {
          follow: { show: true, style: 'default' },
          subscribe: { show: true, style: 'default' },
          gift: { show: true, style: 'default' },
          cheer: { show: true, style: 'default' },
          raid: { show: true, style: 'default' },
          redeem: { show: true, style: 'default' },
        },
        maxItems: 80,
      };
    default:
      return {};
  }
}

function defaultPopoutsConfig() {
  return {
    version: 1,
    dockCombined: true,
    dockPinnedOnTop: true,
    dockBounds: { x: 100, y: 100, width: 780, height: 400 },
    arrangeAnchor: { x: 120, y: 100 },
    arrangeGap: 8,
    entries: POPOUT_IDS.map((id, i) => defaultPopoutEntry(id, i)),
  };
}

function normalizePopoutsConfig(raw) {
  const base = defaultPopoutsConfig();
  if (!raw || typeof raw !== 'object') return base;
  const entriesById = new Map();
  for (const e of base.entries) entriesById.set(e.id, { ...e });
  if (Array.isArray(raw.entries)) {
    for (const item of raw.entries) {
      if (!item || !entriesById.has(item.id)) continue;
      const prev = entriesById.get(item.id);
      entriesById.set(item.id, {
        ...prev,
        ...item,
        bounds: { ...prev.bounds, ...(item.bounds || {}) },
        customization: {
          ...prev.customization,
          ...(item.customization || {}),
        },
      });
    }
  }
  const merged = {
    ...base,
    ...raw,
    entries: POPOUT_IDS.map((id, i) => {
      const e = entriesById.get(id);
      return { ...e, order: typeof e.order === 'number' ? e.order : i };
    }).sort((a, b) => a.order - b.order),
  };
  return merged;
}

function sortedEnabledEntries(config) {
  return [...config.entries]
    .filter((e) => e.enabled)
    .sort((a, b) => a.order - b.order);
}

module.exports = {
  POPOUT_IDS,
  POPOUT_LABELS,
  defaultPopoutsConfig,
  normalizePopoutsConfig,
  sortedEnabledEntries,
  defaultCustomization,
};