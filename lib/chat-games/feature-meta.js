'use strict';

/**
 * Working name for the beta feature. Change `displayName` here (and optionally
 * `id`) when the product name settles — UI and config labels read from this.
 */
const CHAT_GAMES_FEATURE = Object.freeze({
  id: 'chatGames',
  /** Shown in Tools menu, panel title, about notices. */
  displayName: 'Chat Games',
  /** Preferences / config key for the master beta toggle (off by default). */
  enabledConfigKey: 'enabled',
  /**
   * Future Pro gating hook. When true, the service refuses to start unless
   * `canUseChatGames` returns allowed. Leave false for friend beta.
   */
  requiresPro: false,
});

module.exports = { CHAT_GAMES_FEATURE };
