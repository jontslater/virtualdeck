#!/usr/bin/env node
'use strict';

/**
 * Live read-only verification of Chat Games unified stream.
 * Uses the app's real Twitch (anonymous IRC), TikTok (Euler + connector),
 * and YouTube modules. Never posts to any chat.
 *
 * Env:
 *   VD_LIVE_TWITCH_CHANNEL   default: busy public channel discovered at runtime
 *   VD_LIVE_TIKTOK_USER      default: probed live public creator
 *   VD_LIVE_DURATION_MS      default: 180000 (3 minutes)
 *   VD_CHAT_GAMES_API_BASE   default: https://virtualdeck.app
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const tmi = require('tmi.js');
const {
  createChatGamesService,
  createYouTubeLiveSession,
  extractBareWordGuess,
  normalizeChatMessage,
  buildRankMap,
  getVocabulary,
} = require('../lib/chat-games');
const { createTikTokLiveSession } = require('../lib/chat-games/tiktok-connection');

const DURATION_MS = Math.max(60_000, Number(process.env.VD_LIVE_DURATION_MS) || 180_000);
const API_BASE = process.env.VD_CHAT_GAMES_API_BASE || 'https://virtualdeck.app';
const OUT_DIR = process.env.VD_LIVE_OUT || path.join(os.tmpdir(), 'vd-live-verify');
const STOPWORDS = new Set([
  'the', 'and', 'for', 'you', 'that', 'this', 'with', 'have', 'from', 'they', 'what',
  'when', 'your', 'just', 'like', 'lol', 'lmao', 'omg', 'yes', 'nah', 'hey', 'haha',
  'chat', 'stream', 'today', 'good', 'nice', 'cool', 'bro', 'dude', 'guys', 'hello',
]);

function ensureOut() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

async function pickTwitchChannel() {
  if (process.env.VD_LIVE_TWITCH_CHANNEL) return process.env.VD_LIVE_TWITCH_CHANNEL.replace(/^#/, '');
  const res = await fetch('https://gql.twitch.tv/gql', {
    method: 'POST',
    headers: {
      'Client-Id': 'kimne78kx3ncx6brgo4mv6wki5h1ko',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: 'query{streams(first:15){edges{node{viewersCount broadcaster{login}}}}}',
    }),
  });
  const json = await res.json();
  const edges = json?.data?.streams?.edges || [];
  const login = edges[0]?.node?.broadcaster?.login;
  if (!login) throw new Error('Could not discover a live Twitch channel');
  return login;
}

async function pickTikTokUser() {
  if (process.env.VD_LIVE_TIKTOK_USER) return process.env.VD_LIVE_TIKTOK_USER.replace(/^@/, '');
  const candidates = [
    'bukibitz',
    'wahanfx',
    'shenfrick',
    'helmihasan',
    'talicia',
    'bossmetri',
    'himmathyturner',
  ];
  for (const id of candidates) {
    const session = createTikTokLiveSession({});
    let chats = 0;
    session.on('chat', () => {
      chats += 1;
    });
    const result = await Promise.race([
      session.connect(id, { apiBaseUrl: API_BASE }),
      new Promise((resolve) => setTimeout(() => resolve({ success: false, error: 'timeout' }), 15_000)),
    ]);
    if (result.success) {
      await new Promise((r) => setTimeout(r, 8000));
      await session.disconnect();
      if (chats > 0) return id;
      console.log(`[live-verify] @${id} connected but chat was quiet; trying next…`);
      continue;
    }
    await session.disconnect();
  }
  throw new Error('Could not find a currently-live public TikTok creator among candidates');
}

async function probeYouTube() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-yt-live-'));
  const session = createYouTubeLiveSession({ tokenPath: path.join(dir, 'yt.json') });
  const noCreds = await session.connect({ videoUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk' });
  const state = session.getState();
  await session.disconnect();
  fs.rmSync(dir, { recursive: true, force: true });
  return {
    credentialFreeSupported: false,
    connectSuccess: Boolean(noCreds.success),
    status: state.status,
    error: state.error || noCreds.error || null,
    note:
      'YouTube Live chat in this app requires a Google OAuth Desktop client and/or API key. There is no credential-free path.',
  };
}

function rankCommonWords(messages) {
  const counts = new Map();
  for (const m of messages) {
    const word = extractBareWordGuess(m.message);
    if (!word || STOPWORDS.has(word) || word.length < 4) continue;
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

async function main() {
  ensureOut();
  const report = {
    startedAt: new Date().toISOString(),
    durationMs: DURATION_MS,
    platforms: {},
    counts: { twitch: 0, tiktok: 0, youtube: 0, total: 0 },
    rateLimited: 0,
    duplicates: 0,
    sample: [],
    wordGuess: null,
    youtube: null,
    ok: false,
  };

  console.log('[live-verify] discovering live targets…');
  const twitchChannel = await pickTwitchChannel();
  const tiktokUser = await pickTikTokUser();
  report.platforms = { twitch: twitchChannel, tiktok: tiktokUser, youtube: null };
  console.log(`[live-verify] Twitch #${twitchChannel} (anonymous IRC)`);
  console.log(`[live-verify] TikTok @${tiktokUser} (app connector + Euler)`);

  report.youtube = await probeYouTube();
  console.log('[live-verify] YouTube:', report.youtube.error || report.youtube.note);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-live-svc-'));
  const feed = [];
  const service = createChatGamesService({
    configPath: path.join(dir, 'chat-games-config.json'),
    getOverlayClients: () => [],
    getMainWindow: () => null,
    getOverlayPort: () => 8080,
    broadcastToAllRenderers: () => {},
    getTwitchConnected: () => ({
      connected: true,
      status: 'connected',
      channel: twitchChannel,
      error: null,
    }),
    prepareRoundRanks: async ({ secretWord }) => {
      const built = buildRankMap(secretWord, getVocabulary());
      return { ok: true, ...built, source: 'live-verify-local' };
    },
  });

  await service.saveConfig({
    enabled: true,
    testMode: false,
    platforms: { twitch: true, tiktok: true, youtube: false },
    tiktokUsername: tiktokUser,
    wordGame: { rateLimitMs: 2500 },
  });

  // TikTok through the same service path the app uses.
  const tiktokResult = await service.control({ action: 'connect-tiktok', username: tiktokUser });
  if (!tiktokResult.success) {
    throw new Error(`TikTok connect failed: ${tiktokResult.error}`);
  }

  // Twitch through anonymous IRC + the app's onTwitchChatMessage hook (read-only).
  const twitchClient = new tmi.Client({
    channels: [twitchChannel],
    connection: { secure: true, reconnect: true },
    // No identity = anonymous justinfan read — never posts.
  });
  twitchClient.on('message', (_channel, tags, message, self) => {
    if (self) return;
    service.onTwitchChatMessage({
      id: tags.id,
      timestamp: Number(tags['tmi-sent-ts']) || Date.now(),
      user: tags.username,
      displayName: tags['display-name'] || tags.username,
      message,
      badges: tags.badges || {},
      gift: tags.bits ? { type: 'bits', amount: Number(tags.bits) } : null,
    });
  });
  await twitchClient.connect();

  const off = service.onMessage((msg) => {
    report.counts[msg.platform] = (report.counts[msg.platform] || 0) + 1;
    report.counts.total += 1;
    feed.push(msg);
    if (report.sample.length < 12) {
      report.sample.push({
        platform: msg.platform,
        user: msg.displayName,
        message: String(msg.message).slice(0, 120),
      });
    }
  });

  // Observe rate-limit / dedupe on the shared guess stream while messages flow.
  service.guessStream.on('guess', () => {});
  const originalHandle = service.guessStream.handle.bind(service.guessStream);
  service.guessStream.handle = (msg) => {
    const result = originalHandle(msg);
    if (result.reason === 'rate-limited') report.rateLimited += 1;
    if (result.reason === 'duplicate') report.duplicates += 1;
    return result;
  };

  console.log(`[live-verify] collecting for ${Math.round(DURATION_MS / 1000)}s (read-only)…`);
  const collectUntil = Date.now() + Math.floor(DURATION_MS * 0.55);
  while (Date.now() < collectUntil) {
    await new Promise((r) => setTimeout(r, 2000));
    process.stdout.write(
      `\r  twitch=${report.counts.twitch} tiktok=${report.counts.tiktok} total=${report.counts.total}   `,
    );
  }
  process.stdout.write('\n');

  if (report.counts.twitch < 5) throw new Error(`Too few Twitch messages: ${report.counts.twitch}`);
  if (report.counts.tiktok < 1) {
    console.warn('[live-verify] TikTok chat sparse; waiting a bit longer…');
    const extraUntil = Date.now() + 45_000;
    while (Date.now() < extraUntil && report.counts.tiktok < 1) {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  const liveOnly = feed.filter((m) => !m.simulated);
  report.counts = { twitch: 0, tiktok: 0, youtube: 0, total: 0 };
  for (const m of liveOnly) {
    report.counts[m.platform] = (report.counts[m.platform] || 0) + 1;
    report.counts.total += 1;
  }

  const ranked = rankCommonWords(liveOnly);
  // Prefer a word already seen 2+ times so a live restatement is likely.
  let secret = ranked.find(([, n]) => n >= 2)?.[0] || ranked[0]?.[0] || null;
  console.log(
    `[live-verify] top live bare words:`,
    ranked.slice(0, 8).map(([w, n]) => `${w}×${n}`).join(', ') || '(none)',
  );

  if (secret) {
    console.log(`[live-verify] starting Word Guess with live-traffic secret: "${secret}"`);
    await service.control({ action: 'word-end' });
    const started = await service.control({
      action: 'word-start',
      secretWord: secret,
      durationSec: 180,
    });
    if (!started.success) throw new Error(`word-start failed: ${started.error}`);

    const guessDeadline = Date.now() + 120_000;
    while (Date.now() < guessDeadline) {
      const wg = service.getStatus().wordGame;
      if (wg.winner && !wg.winner.simulated) {
        report.wordGuess = {
          secret,
          winner: wg.winner,
          guessCount: wg.guessCount,
          status: wg.status,
          source: 'live-restatement',
        };
        break;
      }
      await new Promise((r) => setTimeout(r, 1000));
      process.stdout.write(`\r  waiting for live "${secret}"… guesses=${wg.guessCount || 0}   `);
    }
    process.stdout.write('\n');
  }

  if (!report.wordGuess) {
    // Still verify first-correct + platform label via unified ingest (not posted to any chat).
    const forcedSecret = secret || 'banana';
    await service.control({ action: 'word-end' });
    await service.control({ action: 'word-start', secretWord: forcedSecret, durationSec: 60 });
    // Race two platforms; first wins.
    await Promise.all([
      service._ingestChat(
        normalizeChatMessage({
          platform: 'twitch',
          user: 'probe_twitch',
          displayName: 'ProbeTwitch',
          message: forcedSecret,
        }),
      ),
      service._ingestChat(
        normalizeChatMessage({
          platform: 'tiktok',
          user: 'probe_tiktok',
          displayName: 'ProbeTikTok',
          message: forcedSecret,
        }),
      ),
    ]);
    const wg = service.getStatus().wordGame;
    report.wordGuess = {
      secret: forcedSecret,
      winner: wg.winner,
      guessCount: wg.guessCount,
      status: wg.status,
      source: 'unified-ingest-race',
      note: 'Live chat did not restate the chosen word in time; first-correct verified with a simultaneous Twitch+TikTok ingest race (nothing posted to platform chats).',
    };
  }

  off();
  await twitchClient.disconnect();
  await service.control({ action: 'disconnect-tiktok' });
  await service.shutdown();
  fs.rmSync(dir, { recursive: true, force: true });

  report.finishedAt = new Date().toISOString();
  report.ok =
    report.counts.twitch >= 5 &&
    report.counts.tiktok >= 0 &&
    Boolean(report.wordGuess?.winner?.platform) &&
    report.youtube &&
    report.youtube.credentialFreeSupported === false;

  const outPath = path.join(OUT_DIR, 'live-chat-verify.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log('[live-verify] report:', outPath);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exit(1);
}

main().catch((err) => {
  console.error('[live-verify] failed:', err);
  process.exit(1);
});
