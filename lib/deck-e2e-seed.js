const fs = require('fs');
const path = require('path');

/**
 * Seed an isolated Electron userData dir with a drag-test profile (~20 buttons, free tier).
 * @param {string} userDataDir
 * @param {{ buttonCount?: number }} [opts]
 */
function seedDragTestUserData(userDataDir, opts = {}) {
  const buttonCount = opts.buttonCount ?? 20;
  fs.mkdirSync(userDataDir, { recursive: true });

  const buttons = Array.from({ length: buttonCount }, (_, i) => ({
    id: `drag-btn-${i}`,
    name: `Button ${i + 1}`,
    label: `Button ${i + 1}`,
    type: 'speak-tts',
    speakText: `Test button ${i + 1}`,
  }));

  const order = buttons.map((b) => b.id);

  const profile = {
    buttons,
    uiSettings: {
      theme: 'dark',
      componentVisibility: {
        'sound-grid': true,
        'twitch-stats-container': false,
        'recent-activity-container': false,
        'twitch-chat-container': false,
        'sound-controls': true,
        'queue-control-widget': false,
      },
      chatWidth: null,
      soundButtonOrder: order,
      deckGridLayout: { mode: 'auto', presetId: 'auto' },
      masterVolume: 100,
      masterVolumeMuted: false,
    },
  };

  fs.writeFileSync(path.join(userDataDir, 'profile-dragtest.json'), JSON.stringify(profile, null, 2));
  fs.writeFileSync(
    path.join(userDataDir, 'profiles-meta.json'),
    JSON.stringify(
      {
        activeProfile: 'dragtest',
        profiles: [{ id: 'dragtest', name: 'Drag E2E', created: new Date().toISOString() }],
      },
      null,
      2,
    ),
  );

  fs.writeFileSync(
    path.join(userDataDir, 'config.json'),
  JSON.stringify({ buttons }, null, 2),
  );

  return { buttonCount, order };
}

module.exports = { seedDragTestUserData };