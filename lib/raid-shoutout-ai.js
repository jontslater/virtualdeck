'use strict';

const https = require('https');

const RAID_SHOUTOUT_THEMES = [
  { id: 'hype', label: 'Hype', prompt: 'High-energy hype announcer, exclamation points, celebratory.' },
  { id: 'wholesome', label: 'Wholesome', prompt: 'Warm, genuine gratitude and community love.' },
  { id: 'pirate', label: 'Pirate', prompt: 'Swashbuckling pirate captain thanking the raiding crew.' },
  { id: 'sports', label: 'Sports Announcer', prompt: 'ESPN-style sports broadcaster calling the raid play-by-play.' },
  { id: 'trailer', label: 'Movie Trailer', prompt: 'Epic movie trailer narrator, dramatic pauses.' },
  { id: 'shakespeare', label: 'Shakespearean', prompt: 'Elizabethan Shakespeare-style thanks (readable modern English).' },
  { id: 'noir', label: 'Noir Detective', prompt: '1940s noir private eye monologue about the raid.' },
  { id: 'sci-fi', label: 'Sci-Fi Captain', prompt: 'Starship captain log entry thanking allies.' },
  { id: 'coach', label: 'Motivational Coach', prompt: 'Motivational coach pumping up chat to visit the raider.' },
  { id: 'minimal', label: 'Short & Sweet', prompt: 'Brief, friendly, no fluff.' },
  { id: 'custom', label: 'Custom style', prompt: '' },
];

const LENGTH_HINTS = {
  short: 'One or two sentences, under 200 characters.',
  medium: 'Two to four sentences, under 400 characters.',
  long: 'Up to five sentences, under 500 characters.',
};

function postJson(hostname, path, headers, body, timeoutMs = 20000) {
  return new Promise((resolve) => {
    const data = JSON.stringify(body);
    let req;
    try {
      req = https.request(
        {
          hostname,
          path,
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
          timeout: timeoutMs,
        },
        (res) => {
          let raw = '';
          res.setEncoding('utf8');
          res.on('data', (c) => {
            if (raw.length < 12000) raw += c;
          });
          res.on('end', () => resolve({ status: res.statusCode, body: raw }));
        },
      );
    } catch (err) {
      resolve({ status: 0, body: err.message || String(err) });
      return;
    }
    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 0, body: 'timeout' });
    });
    req.on('error', (err) => resolve({ status: 0, body: err.message || String(err) }));
    req.write(data);
    req.end();
  });
}

function buildRaidShoutoutPrompt(raiderCtx, themeId, customStyle, lengthKey) {
  const theme = RAID_SHOUTOUT_THEMES.find((t) => t.id === themeId) || RAID_SHOUTOUT_THEMES[0];
  const style =
    themeId === 'custom' && customStyle
      ? String(customStyle).trim()
      : theme.prompt || RAID_SHOUTOUT_THEMES[0].prompt;
  const lenHint = LENGTH_HINTS[lengthKey] || LENGTH_HINTS.medium;
  return [
    'Write a Twitch chat shoutout message thanking a channel for raiding.',
    `Style: ${style}`,
    lenHint,
    'Include the raider name and viewer count naturally.',
    'Optionally mention their game or stream title if provided.',
    'Do not use hashtags. No placeholder braces. Output only the message text.',
    '',
    `Raider display name: ${raiderCtx.raider || raiderCtx.login}`,
    `Viewer count: ${raiderCtx.viewers != null ? raiderCtx.viewers : 'unknown'}`,
    `Game: ${raiderCtx.game || 'unknown'}`,
    `Stream title: ${raiderCtx.title || 'unknown'}`,
    raiderCtx.description ? `About: ${String(raiderCtx.description).slice(0, 400)}` : '',
    raiderCtx.tags && raiderCtx.tags.length ? `Tags: ${raiderCtx.tags.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

async function generateRaidShoutoutText({ apiKey, model, raiderCtx, themeId, customStyle, lengthKey }) {
  const key = String(apiKey || '').trim();
  if (!key) return { ok: false, error: 'OpenAI API key not configured (Raven setup).' };
  const prompt = buildRaidShoutoutPrompt(raiderCtx, themeId, customStyle, lengthKey);
  const resp = await postJson(
    'api.openai.com',
    '/v1/chat/completions',
    { Authorization: `Bearer ${key}` },
    {
      model: model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You write concise Twitch chat messages for streamers.' },
        { role: 'user', content: prompt },
      ],
      max_tokens: 220,
      temperature: 0.85,
    },
  );
  if (resp.status === 0) return { ok: false, error: `Could not reach OpenAI: ${resp.body}` };
  let parsed;
  try {
    parsed = JSON.parse(resp.body || '{}');
  } catch {
    return { ok: false, error: 'Invalid OpenAI response' };
  }
  if (resp.status !== 200) {
    const msg = parsed.error && parsed.error.message ? parsed.error.message : `HTTP ${resp.status}`;
    return { ok: false, error: msg };
  }
  const text =
    parsed.choices &&
    parsed.choices[0] &&
    parsed.choices[0].message &&
    String(parsed.choices[0].message.content || '').trim();
  if (!text) return { ok: false, error: 'Empty AI response' };
  return { ok: true, text: text.slice(0, 500) };
}

module.exports = {
  RAID_SHOUTOUT_THEMES,
  LENGTH_HINTS,
  buildRaidShoutoutPrompt,
  generateRaidShoutoutText,
};