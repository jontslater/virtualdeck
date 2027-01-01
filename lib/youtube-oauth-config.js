'use strict';

const path = require('path');

const BUILTIN_CLIENT_ID_PLACEHOLDER = 'YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com';

function loadYouTubeOAuthConfigFile() {
  try {
    return require(path.join(__dirname, '..', 'youtube-oauth-config'));
  } catch {
    return null;
  }
}

function isPlaceholderClientId(clientId) {
  const id = String(clientId || '').trim();
  if (!id) return true;
  if (id === BUILTIN_CLIENT_ID_PLACEHOLDER) return true;
  if (id.startsWith('YOUR_') && id.includes('CLIENT')) return true;
  return false;
}

function getBuiltInYouTubeOAuthClientId() {
  const fromEnv = process.env.VIRTUALDECK_GOOGLE_OAUTH_CLIENT_ID
    ? String(process.env.VIRTUALDECK_GOOGLE_OAUTH_CLIENT_ID).trim()
  : process.env.GOOGLE_OAUTH_CLIENT_ID
    ? String(process.env.GOOGLE_OAUTH_CLIENT_ID).trim()
    : '';
  if (fromEnv && !isPlaceholderClientId(fromEnv)) return fromEnv;
  const config = loadYouTubeOAuthConfigFile();
  const fromConfig =
    config && config.clientId && !isPlaceholderClientId(config.clientId)
      ? String(config.clientId).trim()
      : '';
  return fromConfig || '';
}

function getBuiltInYouTubeOAuthClientSecret() {
  const fromEnv = process.env.VIRTUALDECK_GOOGLE_OAUTH_CLIENT_SECRET
    ? String(process.env.VIRTUALDECK_GOOGLE_OAUTH_CLIENT_SECRET).trim()
  : process.env.GOOGLE_OAUTH_CLIENT_SECRET
    ? String(process.env.GOOGLE_OAUTH_CLIENT_SECRET).trim()
    : '';
  if (fromEnv) return fromEnv;
  const config = loadYouTubeOAuthConfigFile();
  const fromConfig = config && config.clientSecret ? String(config.clientSecret).trim() : '';
  return fromConfig || '';
}

function isYouTubeBuiltInOAuthConfigured() {
  const id = getBuiltInYouTubeOAuthClientId();
  const secret = getBuiltInYouTubeOAuthClientSecret();
  return Boolean(id && secret);
}

/**
 * Resolve OAuth client credentials: saved overrides in the token store, else built-in VirtualDeck app.
 */
function resolveYouTubeOAuthCredentials(stored = {}) {
  const savedId = String(stored.clientId || '').trim();
  const savedSecret = String(stored.clientSecret || '').trim();
  if (savedId && savedSecret) {
    return { clientId: savedId, clientSecret: savedSecret, source: 'saved' };
  }
  if (savedId && !savedSecret) {
    return { clientId: '', clientSecret: '', source: 'none', error: 'Enter the OAuth Client Secret or clear the Client ID to use VirtualDeck sign-in.' };
  }
  if (isYouTubeBuiltInOAuthConfigured()) {
    return {
      clientId: getBuiltInYouTubeOAuthClientId(),
      clientSecret: getBuiltInYouTubeOAuthClientSecret(),
      source: 'builtin',
    };
  }
  return {
    clientId: '',
    clientSecret: '',
    source: 'none',
    error: 'YouTube sign-in is not configured yet. Use Advanced OAuth below, or wait for a VirtualDeck update with built-in Google sign-in.',
  };
}

module.exports = {
  BUILTIN_CLIENT_ID_PLACEHOLDER,
  isPlaceholderClientId,
  getBuiltInYouTubeOAuthClientId,
  getBuiltInYouTubeOAuthClientSecret,
  isYouTubeBuiltInOAuthConfigured,
  resolveYouTubeOAuthCredentials,
  loadYouTubeOAuthConfigFile,
};