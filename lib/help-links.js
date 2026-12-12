/**
 * VirtualDeck help site URLs (content lives on virtualdeck.app).
 */
const HELP_SITE_ORIGIN = 'https://virtualdeck.app';
const HELP_INDEX_PATH = '/help';

const GUIDE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isValidGuideId(guideId) {
  return typeof guideId === 'string' && GUIDE_ID_RE.test(guideId.trim());
}

function helpIndexUrl() {
  return `${HELP_SITE_ORIGIN}${HELP_INDEX_PATH}`;
}

function helpGuideUrl(guideId) {
  const id = String(guideId || '').trim();
  if (!isValidGuideId(id)) {
    throw new Error(`Invalid setup guide id: ${guideId}`);
  }
  return `${HELP_SITE_ORIGIN}${HELP_INDEX_PATH}/${id}`;
}

function isAllowedHelpUrl(url) {
  try {
    const parsed = new URL(String(url));
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'virtualdeck.app') return false;
    return parsed.pathname === HELP_INDEX_PATH || parsed.pathname.startsWith(`${HELP_INDEX_PATH}/`);
  } catch {
    return false;
  }
}

module.exports = {
  HELP_SITE_ORIGIN,
  HELP_INDEX_PATH,
  GUIDE_ID_RE,
  isValidGuideId,
  helpIndexUrl,
  helpGuideUrl,
  isAllowedHelpUrl,
};