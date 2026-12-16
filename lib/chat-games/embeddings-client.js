'use strict';

const https = require('https');
const http = require('http');
const { URL } = require('url');
const { buildRankMap, rankOutOfVocab } = require('./local-ranker');
const { getVocabulary } = require('./vocabulary');

/**
 * Prefers virtualdeck.app embeddings (OpenAI text-embedding-3-small server-side).
 * Falls back to local n-gram ranks when the API is unavailable (test mode / offline).
 */
async function prepareRoundRanks({ apiBaseUrl, secretWord, allowLocalFallback = true, fetchImpl }) {
  const secret = String(secretWord || '').toLowerCase().trim();
  if (!secret) return { ok: false, error: 'Missing secret word' };

  const base = String(apiBaseUrl || 'https://virtualdeck.app').replace(/\/$/, '');
  const url = `${base}/api/chat-games/prepare-round`;
  const body = JSON.stringify({ secretWord: secret });

  try {
    const res = await requestJson(url, body, fetchImpl);
    if (res.ok && res.data && res.data.ranks && typeof res.data.ranks === 'object') {
      return {
        ok: true,
        ranks: res.data.ranks,
        method: res.data.method || 'openai',
        wordCount: res.data.wordCount || Object.keys(res.data.ranks).length,
        source: 'server',
      };
    }
    if (!allowLocalFallback) {
      return { ok: false, error: (res.data && res.data.error) || res.error || 'Prepare-round failed' };
    }
  } catch (err) {
    if (!allowLocalFallback) {
      return { ok: false, error: err.message || 'Prepare-round failed' };
    }
  }

  const local = buildRankMap(secret, getVocabulary());
  return { ok: true, ...local, source: 'local-fallback' };
}

async function rankGuessRemote({ apiBaseUrl, secretWord, guess, fetchImpl }) {
  const base = String(apiBaseUrl || 'https://virtualdeck.app').replace(/\/$/, '');
  const url = `${base}/api/chat-games/rank-guess`;
  const body = JSON.stringify({ secretWord, guess });
  try {
    const res = await requestJson(url, body, fetchImpl);
    if (res.ok && res.data && typeof res.data.rank === 'number') {
      return { ok: true, rank: res.data.rank, method: res.data.method || 'openai', source: 'server' };
    }
  } catch {
    // fall through
  }
  return {
    ok: true,
    rank: rankOutOfVocab(secretWord, guess, getVocabulary()),
    method: 'local-ngram',
    source: 'local-fallback',
  };
}

function requestJson(urlString, body, fetchImpl) {
  if (typeof fetchImpl === 'function') {
    return fetchImpl(urlString, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body,
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data, error: data.error };
    });
  }

  return new Promise((resolve) => {
    let parsed;
    try {
      parsed = new URL(urlString);
    } catch {
      resolve({ ok: false, error: 'Invalid API URL' });
      return;
    }
    const lib = parsed.protocol === 'http:' ? http : https;
    const req = lib.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'http:' ? 80 : 443),
        path: `${parsed.pathname}${parsed.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: 60000,
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => {
          if (data.length < 5_000_000) data += c;
        });
        res.on('end', () => {
          let parsedBody = {};
          try {
            parsedBody = data ? JSON.parse(data) : {};
          } catch {
            parsedBody = {};
          }
          resolve({
            ok: res.statusCode === 200,
            status: res.statusCode,
            data: parsedBody,
            error: parsedBody.error,
          });
        });
      },
    );
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, error: 'Request timed out' });
    });
    req.on('error', (err) => resolve({ ok: false, error: err.message || 'Network error' }));
    req.write(body);
    req.end();
  });
}

module.exports = {
  prepareRoundRanks,
  rankGuessRemote,
};
