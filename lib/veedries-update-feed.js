'use strict';

/**
 * Isolated update feed for the Veedries edition.
 *
 * Veedries builds live in GitHub prereleases tagged `veedries-vX.Y.Z`.
 * Main VirtualDeck reads `releases/latest`, which skips prereleases, and its
 * `v*` tag workflow never matches this prefix. This provider only accepts
 * `veedries-v*` releases and only reads `veedries.yml`.
 */

const OWNER = 'jontslater';
const REPO = 'virtualdeck';
const CHANNEL = 'veedries';
const CHANNEL_FILE = `${CHANNEL}.yml`;
const TAG_RE = /^veedries-v(\d+)\.(\d+)\.(\d+)$/;
const VEEDRIES_RELEASES_URL = `https://github.com/${OWNER}/${REPO}/releases?q=${CHANNEL}`;

function tagVersion(tag) {
  const m = TAG_RE.exec(String(tag || ''));
  return m ? m.slice(1).map(Number) : null;
}

function compareVersions(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

/** Highest-versioned published Veedries release that carries veedries.yml. */
function pickVeedriesRelease(releases) {
  let best = null;
  for (const release of Array.isArray(releases) ? releases : []) {
    if (!release || release.draft) continue;
    const version = tagVersion(release.tag_name);
    if (!version) continue;
    const assets = Array.isArray(release.assets) ? release.assets : [];
    if (!assets.some((a) => a && a.name === CHANNEL_FILE)) continue;
    if (!best || compareVersions(version, best.version) > 0) best = { release, version };
  }
  return best ? best.release : null;
}

function assertVeedriesUpdateInfo(info, tag) {
  const expected = tagVersion(tag).join('.');
  const files = (info && Array.isArray(info.files) && info.files.map((f) => f.url)) || [];
  const paths = info && info.path ? [...files, info.path] : files;
  const safe =
    info &&
    info.version === expected &&
    paths.length > 0 &&
    paths.every((p) => /^[\w.-]+-VeedriesEdition\.exe$/.test(String(p)));
  if (!safe) throw new Error(`Cannot find a valid ${CHANNEL_FILE} in ${tag}`);
  return info;
}

function createVeedriesProviderClass() {
  const { GitHubProvider } = require('electron-updater/out/providers/GitHubProvider');
  const { parseUpdateInfo } = require('electron-updater/out/providers/Provider');

  return class VeedriesGitHubProvider extends GitHubProvider {
    constructor(_options, updater, runtimeOptions) {
      super({ provider: 'github', owner: OWNER, repo: REPO, channel: CHANNEL }, updater, runtimeOptions);
    }

    async getLatestVersion() {
      const listUrl = new URL(`/repos/${OWNER}/${REPO}/releases?per_page=100`, this.baseApiUrl);
      const raw = await this.httpRequest(listUrl, { accept: 'application/vnd.github+json' });
      const release = pickVeedriesRelease(JSON.parse(raw || '[]'));
      if (!release) throw new Error('No published versions on GitHub for the veedries channel');

      const tag = release.tag_name;
      const url = new URL(this.getBaseDownloadPath(tag, CHANNEL_FILE), this.baseUrl);
      const info = assertVeedriesUpdateInfo(
        parseUpdateInfo(await this.httpRequest(url), CHANNEL_FILE, url),
        tag,
      );
      return { ...info, tag, releaseName: release.name || tag, releaseNotes: release.body || null };
    }
  };
}

function configureVeedriesUpdater(autoUpdater) {
  autoUpdater.channel = CHANNEL;
  // Assigning `channel` turns allowDowngrade on in electron-updater.
  autoUpdater.allowDowngrade = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.autoDownload = true;
  autoUpdater.setFeedURL({ provider: 'custom', updateProvider: createVeedriesProviderClass() });
}

module.exports = {
  CHANNEL,
  CHANNEL_FILE,
  VEEDRIES_RELEASES_URL,
  pickVeedriesRelease,
  assertVeedriesUpdateInfo,
  createVeedriesProviderClass,
  configureVeedriesUpdater,
};
