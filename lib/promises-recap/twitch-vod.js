'use strict';

/**
 * @param {{ fetchImpl?: typeof fetch, clientId: string, token: string, userId: string }} deps
 */
async function fetchLatestVodId(deps) {
  const fetchImpl = deps.fetchImpl || global.fetch;
  const { clientId, token, userId } = deps;
  if (!clientId || !token || !userId) return null;
  const url = `https://api.twitch.tv/helix/videos?user_id=${encodeURIComponent(userId)}&type=archive&first=1`;
  try {
    const resp = await fetchImpl(url, {
      headers: {
        'Client-ID': clientId,
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await resp.json();
    const vid = data?.data?.[0];
    if (!vid || !vid.id) return null;
    return { id: vid.id, url: vid.url || `https://www.twitch.tv/videos/${vid.id}` };
  } catch {
    return null;
  }
}

function vodTimestampUrl(vodId, streamOffsetMs) {
  if (!vodId || streamOffsetMs == null || !Number.isFinite(streamOffsetMs)) return null;
  const sec = Math.max(0, Math.floor(streamOffsetMs / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const t = h > 0 ? `${h}h${m}m${s}s` : m > 0 ? `${m}m${s}s` : `${s}s`;
  return `https://www.twitch.tv/videos/${vodId}?t=${t}`;
}

module.exports = { fetchLatestVodId, vodTimestampUrl };