'use strict';

const http = require('http');
const crypto = require('crypto');
const { URL } = require('url');
const fs = require('fs');
const path = require('path');
const { encodeField, decodeField } = require('../portable-secret');

const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

const SECRET_FIELDS = ['clientSecret', 'apiKey', 'refreshToken', 'accessToken'];

function emptyRecord() {
  return {
    clientId: '',
    clientSecret: '',
    apiKey: '',
    refreshToken: '',
    accessToken: '',
    expiresAt: 0,
    channelTitle: '',
    channelId: '',
  };
}

/**
 * Persist OAuth client + tokens under userData (not in chat-games-config).
 * Sensitive fields use portable-secret (safeStorage or AES-GCM fallback), matching Twitch.
 */
function createYouTubeTokenStore(filePath, options = {}) {
  const safeStorageApi = options.safeStorage || null;
  const keyBase = filePath || 'chat-games-youtube';

  function decodeSecrets(raw) {
    const out = { ...emptyRecord(), ...raw };
    for (const field of SECRET_FIELDS) {
      const secretKey = `${field}_secret`;
      if (raw && raw[secretKey]) {
        const plain = decodeField(`${keyBase}:${field}`, raw[secretKey], safeStorageApi);
        out[field] = plain || '';
      } else if (typeof out[field] !== 'string') {
        out[field] = '';
      }
      delete out[secretKey];
    }
    return out;
  }

  function encodeSecrets(record) {
    const toSave = { ...record };
    for (const field of SECRET_FIELDS) {
      const plain = toSave[field];
      delete toSave[field];
      delete toSave[`${field}_secret`];
      if (plain) {
        const wrapped = encodeField(`${keyBase}:${field}`, String(plain).trim(), safeStorageApi);
        if (wrapped) toSave[`${field}_secret`] = wrapped;
      }
    }
    return toSave;
  }

  function load() {
    try {
      if (filePath && fs.existsSync(filePath)) {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        return decodeSecrets(raw);
      }
    } catch {
      /* ignore */
    }
    return emptyRecord();
  }

  function save(patch) {
    const next = { ...load(), ...patch };
    if (filePath) {
      try {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(encodeSecrets(next), null, 2), 'utf8');
      } catch (err) {
        console.warn('[ChatGames] YouTube token save failed:', err && err.message);
      }
    }
    return next;
  }

  function clearTokens() {
    return save({
      refreshToken: '',
      accessToken: '',
      expiresAt: 0,
      channelTitle: '',
      channelId: '',
    });
  }

  return { load, save, clearTokens };
}

function buildAuthUrl({ clientId, redirectUri, state }) {
  const u = new URL(AUTH_URL);
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', YT_SCOPE);
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  u.searchParams.set('state', state);
  return u.toString();
}

async function exchangeCode({ clientId, clientSecret, code, redirectUri, fetchImpl }) {
  const fetchFn = fetchImpl || fetch;
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  const res = await fetchFn(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error: json.error_description || json.error || `Token exchange failed (${res.status})`,
    };
  }
  return {
    ok: true,
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresIn: Number(json.expires_in) || 3600,
  };
}

async function refreshAccessToken({ clientId, clientSecret, refreshToken, fetchImpl }) {
  const fetchFn = fetchImpl || fetch;
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
  const res = await fetchFn(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error: json.error_description || json.error || `Token refresh failed (${res.status})`,
    };
  }
  return {
    ok: true,
    accessToken: json.access_token,
    expiresIn: Number(json.expires_in) || 3600,
  };
}

/**
 * Desktop installed-app loopback: temporary local HTTP server + browser consent.
 */
function startInstalledAppOAuth(opts) {
  const {
    clientId,
    clientSecret,
    openExternal,
    fetchImpl,
    timeoutMs = 5 * 60 * 1000,
  } = opts;

  return new Promise((resolve) => {
    if (!clientId || !clientSecret) {
      resolve({ ok: false, error: 'Enter a Google OAuth Client ID and Client Secret first.' });
      return;
    }

    const state = crypto.randomBytes(16).toString('hex');
    let settled = false;
    let timer = null;
    let server;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        if (server) server.close();
      } catch {
        /* ignore */
      }
      resolve(result);
    };

    server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        if (reqUrl.pathname !== '/') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const code = reqUrl.searchParams.get('code');
        const err = reqUrl.searchParams.get('error');
        const returnedState = reqUrl.searchParams.get('state');
        if (err) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<html><body><h2>YouTube authorization cancelled</h2><p>You can close this window.</p></body></html>');
          finish({ ok: false, error: err });
          return;
        }
        if (!code || returnedState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/plain' });
          res.end('Invalid OAuth response');
          return;
        }
        const redirectUri = `http://127.0.0.1:${server.address().port}`;
        const token = await exchangeCode({
          clientId,
          clientSecret,
          code,
          redirectUri,
          fetchImpl,
        });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        if (!token.ok) {
          res.end(`<html><body><h2>Authorization failed</h2><p>Return to VirtualDeck for details.</p></body></html>`);
          finish(token);
          return;
        }
        res.end(
          '<html><body><h2>YouTube connected</h2><p>You can close this window and return to VirtualDeck.</p></body></html>',
        );
        finish(token);
      } catch (e) {
        res.writeHead(500);
        res.end('Error');
        finish({ ok: false, error: e.message || 'OAuth handler failed' });
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      const redirectUri = `http://127.0.0.1:${port}`;
      const url = buildAuthUrl({ clientId, redirectUri, state });
      Promise.resolve(openExternal ? openExternal(url) : null).catch(() => {});
      timer = setTimeout(() => {
        finish({ ok: false, error: 'YouTube authorization timed out. Try again.' });
      }, timeoutMs);
      if (timer.unref) timer.unref();
    });

    server.on('error', (err) => {
      finish({ ok: false, error: err.message || 'Could not start OAuth loopback server' });
    });
  });
}

module.exports = {
  YT_SCOPE,
  createYouTubeTokenStore,
  buildAuthUrl,
  exchangeCode,
  refreshAccessToken,
  startInstalledAppOAuth,
};
