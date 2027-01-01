'use strict';

const https = require('https');

function formatRecapMarkdown(recap) {
  const lines = ['## Stream promises recap', ''];
  for (const it of recap.items || []) {
    const box = it.checked ? 'x' : ' ';
    lines.push(`- [${box}] **${it.item}** (${it.category})`);
    if (it.quote) lines.push(`  > ${it.quote}`);
  }
  return lines.join('\n');
}

function postDiscordWebhook(webhookUrl, content) {
  return new Promise((resolve) => {
    let u;
    try {
      u = new URL(String(webhookUrl || '').trim());
    } catch {
      resolve({ ok: false, error: 'invalid_url' });
      return;
    }
    if (u.protocol !== 'https:') {
      resolve({ ok: false, error: 'https_required' });
      return;
    }
    const body = JSON.stringify({ content: String(content).slice(0, 1900) });
    const req = https.request(
      {
        hostname: u.hostname,
        path: `${u.pathname}${u.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: 15000,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => {
          raw += c;
        });
        res.on('end', () => {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            body: raw,
          });
        });
      },
    );
    req.on('error', (err) => resolve({ ok: false, error: err.message }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, error: 'timeout' });
    });
    req.write(body);
    req.end();
  });
}

module.exports = { formatRecapMarkdown, postDiscordWebhook };