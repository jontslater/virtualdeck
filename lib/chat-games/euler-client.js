'use strict';

const https = require('https');
const http = require('http');
const { URL } = require('url');

/**
 * Fetch a short-lived Euler Stream JWT from virtualdeck.app (never ship the API key).
 * @param {{ apiBaseUrl: string, uniqueId: string, fetchImpl?: Function }} opts
 */
async function fetchEulerJwt(opts) {
  const base = String(opts.apiBaseUrl || 'https://virtualdeck.app').replace(/\/$/, '');
  const uniqueId = String(opts.uniqueId || '')
    .trim()
    .replace(/^@/, '');
  if (!uniqueId) {
    return { ok: false, error: 'TikTok username is required to mint a signing token.' };
  }

  const url = `${base}/api/euler-token`;
  const body = JSON.stringify({
    uniqueId,
    purpose: 'tiktok-live-connector',
  });

  if (typeof opts.fetchImpl === 'function') {
    try {
      const res = await opts.fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        return {
          ok: false,
          status: res.status,
          error: (data && data.error) || `Token endpoint returned HTTP ${res.status}`,
        };
      }
      return { ok: true, token: data.token, expiresAt: data.expiresAt, ttl: data.ttl };
    } catch (err) {
      return { ok: false, error: err.message || 'Token request failed' };
    }
  }

  return postJson(url, body);
}

function postJson(urlString, body) {
  return new Promise((resolve) => {
    let parsed;
    try {
      parsed = new URL(urlString);
    } catch (err) {
      resolve({ ok: false, error: 'Invalid API base URL' });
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
        timeout: 20000,
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => {
          if (data.length < 500_000) data += c;
        });
        res.on('end', () => {
          let parsedBody = {};
          try {
            parsedBody = data ? JSON.parse(data) : {};
          } catch {
            parsedBody = {};
          }
          if (res.statusCode !== 200 || !parsedBody.token) {
            resolve({
              ok: false,
              status: res.statusCode,
              error: parsedBody.error || `Token endpoint returned HTTP ${res.statusCode}`,
            });
            return;
          }
          resolve({
            ok: true,
            token: parsedBody.token,
            expiresAt: parsedBody.expiresAt,
            ttl: parsedBody.ttl,
          });
        });
      },
    );
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, error: 'Token request timed out' });
    });
    req.on('error', (err) => resolve({ ok: false, error: err.message || 'Network error' }));
    req.write(body);
    req.end();
  });
}

module.exports = { fetchEulerJwt };
