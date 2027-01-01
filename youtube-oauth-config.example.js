/**
 * Optional local / release-build OAuth credentials for VirtualDeck's Google Cloud project.
 * Copy to youtube-oauth-config.js (gitignored) or set env vars at build time:
 *   VIRTUALDECK_GOOGLE_OAUTH_CLIENT_ID
 *   VIRTUALDECK_GOOGLE_OAUTH_CLIENT_SECRET
 *
 * Desktop app client secrets are not confidential per Google; still avoid committing real values.
 */
module.exports = {
  clientId: 'YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com',
  clientSecret: 'YOUR_GOOGLE_OAUTH_CLIENT_SECRET',
};