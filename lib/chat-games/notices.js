'use strict';

/**
 * Third-party notice for tiktok-live-connector (AGPL-3.0 + §§18–21).
 * Keep the library unmodified; ship this notice with the app.
 */
function getThirdPartyNoticeMarkdown() {
  return [
    '### tiktok-live-connector',
    '',
    'This application locally embeds [tiktok-live-connector](https://github.com/zerodytrash/TikTok-Live-Connector)',
    '(AGPL-3.0-only) to read TikTok LIVE chat on the streamer’s PC.',
    'VirtualDeck does **not** modify the library and does **not** run it as a hosted relay or SaaS.',
    '',
    'The library’s LICENSE grants additional permissions in sections 18–21 that allow commercial',
    'local use in overlays, games, and bots, while **revoking** that exception for hosted WebSocket',
    'relays / SaaS APIs offered to third parties over a network (section 19).',
    '',
    'Signing for TikTok LIVE uses Euler Stream via short-lived tokens minted by virtualdeck.app;',
    'the Euler API key is never shipped inside VirtualDeck.',
    '',
    'Full license text: `node_modules/tiktok-live-connector/LICENSE` (also copied to',
    '`docs/third-party/tiktok-live-connector-LICENSE.txt`).',
  ].join('\n');
}

function getThirdPartyNoticePlain() {
  return getThirdPartyNoticeMarkdown().replace(/[#*_`]/g, '');
}

module.exports = {
  getThirdPartyNoticeMarkdown,
  getThirdPartyNoticePlain,
};
