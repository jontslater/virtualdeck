'use strict';

const https = require('https');

function postJson(url, headers, body, opts = {}) {
  const request = opts.request || https.request;
  return new Promise((resolve) => {
    let req;
    try {
      const u = new URL(url);
      req = request(
        {
          hostname: u.hostname,
          path: `${u.pathname}${u.search}`,
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          timeout: opts.timeoutMs || 25000,
        },
        (res) => {
          let data = '';
          res.setEncoding && res.setEncoding('utf8');
          res.on('data', (c) => {
            if (data.length < 16000) data += c;
          });
          res.on('end', () => resolve({ status: res.statusCode || 0, body: data }));
        },
      );
    } catch (err) {
      resolve({ status: 0, body: '', error: err.message || 'request failed' });
      return;
    }
    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 0, body: '', error: 'timeout' });
    });
    req.on('error', (err) => resolve({ status: 0, body: '', error: err.message || 'network' }));
    req.write(JSON.stringify(body));
    req.end();
  });
}

function parseOpenAiText(body) {
  try {
    const j = JSON.parse(body);
    const text = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    return text ? String(text).trim() : '';
  } catch {
    return '';
  }
}

function parseAnthropicText(body) {
  try {
    const j = JSON.parse(body);
    const block = j.content && j.content.find((b) => b.type === 'text');
    return block && block.text ? String(block.text).trim() : '';
  } catch {
    return '';
  }
}

async function completeWithLlm({ provider, apiKey, model, system, user }, opts = {}) {
  const key = String(apiKey || '').trim();
  if (!key) return { ok: false, error: 'no_key' };
  const p = String(provider || 'openai').toLowerCase();
  const maxTokens = opts.maxTokens || 180;

  if (p === 'anthropic' || p === 'claude') {
    const r = await postJson(
      'https://api.anthropic.com/v1/messages',
      {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      {
        model: model || 'claude-3-5-haiku-20241022',
        max_tokens: maxTokens,
        system,
        messages: [{ role: 'user', content: user }],
      },
      opts,
    );
    if (r.status < 200 || r.status >= 300) return { ok: false, error: 'http', status: r.status };
    const text = parseAnthropicText(r.body);
    return text ? { ok: true, text } : { ok: false, error: 'empty' };
  }

  if (p === 'xai' || p === 'grok') {
    const r = await postJson(
      'https://api.x.ai/v1/chat/completions',
      { Authorization: `Bearer ${key}` },
      {
        model: model || 'grok-2-latest',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_tokens: maxTokens,
        temperature: 0.4,
      },
      opts,
    );
    if (r.status < 200 || r.status >= 300) return { ok: false, error: 'http', status: r.status };
    const text = parseOpenAiText(r.body);
    return text ? { ok: true, text } : { ok: false, error: 'empty' };
  }

  const r = await postJson(
    'https://api.openai.com/v1/chat/completions',
    { Authorization: `Bearer ${key}` },
    {
      model: model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: maxTokens,
      temperature: 0.4,
    },
    opts,
  );
  if (r.status < 200 || r.status >= 300) return { ok: false, error: 'http', status: r.status };
  const text = parseOpenAiText(r.body);
  return text ? { ok: true, text } : { ok: false, error: 'empty' };
}

module.exports = { completeWithLlm };