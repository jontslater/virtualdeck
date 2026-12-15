'use strict';

const http = require('http');

function fetchJson(url, timeoutMs = 1500) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => {
      if (settled) return;
      settled = true;
      resolve(v);
    };
    try {
      const req = http.get(url, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          try {
            done(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch {
            done(null);
          }
        });
      });
      req.setTimeout(timeoutMs, () => {
        req.destroy();
        done(null);
      });
      req.on('error', () => done(null));
    } catch {
      done(null);
    }
  });
}

/**
 * Poll Raven controller status for text reply fields when present.
 * Also accepts explicit pushes via handleAIAudioCommands extensions.
 */
function createRavenReplyBridge({ getStatusUrls, onReply }) {
  let lastKey = '';
  let timer = null;

  function extractReply(body) {
    if (!body || typeof body !== 'object') return null;
    const candidates = [
      body.lastResponse,
      body.lastReply,
      body.lastSpokenText,
      body.lastUtterance,
    ];
    for (const c of candidates) {
      if (typeof c === 'string' && c.trim()) {
        return { text: c.trim(), at: Date.now(), source: 'raven-status' };
      }
      if (c && typeof c === 'object' && typeof c.text === 'string' && c.text.trim()) {
        return {
          text: c.text.trim(),
          at: c.at || Date.now(),
          source: 'raven-status',
        };
      }
    }
    return null;
  }

  async function tick() {
    const urls = typeof getStatusUrls === 'function' ? getStatusUrls() : [];
    for (const url of urls) {
      const body = await fetchJson(url);
      const reply = extractReply(body);
      if (!reply) continue;
      const key = `${reply.text}:${reply.at}`;
      if (key === lastKey) return;
      lastKey = key;
      if (typeof onReply === 'function') onReply(reply);
      return;
    }
  }

  function push(text, meta = {}) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    const payload = { text: trimmed, at: Date.now(), source: meta.source || 'virtualdeck' };
    const key = `${payload.text}:${payload.at}`;
    if (key === lastKey) return;
    lastKey = key;
    if (typeof onReply === 'function') onReply(payload);
  }

  function start(intervalMs = 2500) {
    stop();
    timer = setInterval(() => {
      void tick();
    }, intervalMs);
    void tick();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { start, stop, push, tick };
}

module.exports = { createRavenReplyBridge };