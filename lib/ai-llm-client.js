/**
 * Minimal multi-provider chat/vision client for main-process BYOK features.
 */

const https = require('https');
const { normalizeLlmProviderId, getLlmProvider, resolveVisionModel } = require('./ai-llm-providers');

function postJson(hostname, path, headers, body, opts = {}) {
  const request = opts.request || https.request;
  const timeoutMs = opts.timeoutMs || 120000;
  const payload = JSON.stringify(body);
  return new Promise((resolve) => {
    let req;
    try {
      req = request(
        {
          hostname,
          path,
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
          },
          timeout: timeoutMs,
        },
        (res) => {
          let data = '';
          res.setEncoding && res.setEncoding('utf8');
          res.on('data', (c) => {
            if (data.length < 2_000_000) data += c;
          });
          res.on('end', () => {
            resolve({ status: res.statusCode, body: data });
          });
        },
      );
    } catch (err) {
      resolve({ status: 0, error: err.message || 'Request failed' });
      return;
    }
    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 0, error: 'Request timed out' });
    });
    req.on('error', (err) => resolve({ status: 0, error: err.message || 'Network error' }));
    req.write(payload);
    req.end();
  });
}

function extractJsonFromText(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1].trim() : raw;
  try {
    return JSON.parse(candidate);
  } catch {
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try {
        return JSON.parse(candidate.slice(first, last + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function openAiMessages(system, userParts, imageDataUrl) {
  const content = [{ type: 'text', text: userParts }];
  if (imageDataUrl) {
    content.push({ type: 'image_url', image_url: { url: imageDataUrl } });
  }
  return [
    { role: 'system', content: system },
    { role: 'user', content },
  ];
}

async function callOpenAi({ apiKey, model, system, userText, imageDataUrl }, opts) {
  const body = {
    model,
    temperature: 0.1,
    response_format: { type: 'json_object' },
    messages: openAiMessages(system, userText, imageDataUrl),
  };
  const r = await postJson(
    'api.openai.com',
    '/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    body,
    opts,
  );
  if (r.status !== 200) {
    return { ok: false, status: r.status, error: r.body || r.error || `HTTP ${r.status}` };
  }
  try {
    const parsed = JSON.parse(r.body);
    const text = parsed.choices?.[0]?.message?.content;
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: `Parse error: ${err.message}` };
  }
}

async function callAnthropic({ apiKey, model, system, userText, imageDataUrl }, opts) {
  const content = [{ type: 'text', text: userText }];
  if (imageDataUrl) {
    const m = String(imageDataUrl).match(/^data:([^;]+);base64,(.+)$/);
    if (m) {
      content.push({
        type: 'image',
        source: { type: 'base64', media_type: m[1], data: m[2] },
      });
    }
  }
  const body = {
    model,
    max_tokens: 4096,
    temperature: 0.1,
    system,
    messages: [{ role: 'user', content }],
  };
  const r = await postJson(
    'api.anthropic.com',
    '/v1/messages',
    { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body,
    opts,
  );
  if (r.status !== 200) {
    return { ok: false, status: r.status, error: r.body || r.error || `HTTP ${r.status}` };
  }
  try {
    const parsed = JSON.parse(r.body);
    const text = (parsed.content || [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n');
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: `Parse error: ${err.message}` };
  }
}

async function callXai({ apiKey, model, system, userText, imageDataUrl }, opts) {
  const content = [{ type: 'text', text: userText }];
  if (imageDataUrl) {
    content.push({ type: 'image_url', image_url: { url: imageDataUrl } });
  }
  const body = {
    model,
    temperature: 0.1,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content },
    ],
  };
  const r = await postJson(
    'api.x.ai',
    '/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    body,
    opts,
  );
  if (r.status !== 200) {
    return { ok: false, status: r.status, error: r.body || r.error || `HTTP ${r.status}` };
  }
  try {
    const parsed = JSON.parse(r.body);
    const text = parsed.choices?.[0]?.message?.content;
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: `Parse error: ${err.message}` };
  }
}

async function callTogether({ apiKey, model, system, userText, imageDataUrl }, opts) {
  const userContent = [{ type: 'text', text: userText }];
  if (imageDataUrl) {
    userContent.push({ type: 'image_url', image_url: { url: imageDataUrl } });
  }
  const body = {
    model,
    temperature: 0.1,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: userContent },
    ],
  };
  const r = await postJson(
    'api.together.xyz',
    '/v1/chat/completions',
    { Authorization: `Bearer ${apiKey}` },
    body,
    opts,
  );
  if (r.status !== 200) {
    return { ok: false, status: r.status, error: r.body || r.error || `HTTP ${r.status}` };
  }
  try {
    const parsed = JSON.parse(r.body);
    const text = parsed.choices?.[0]?.message?.content;
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: `Parse error: ${err.message}` };
  }
}

async function completeJsonLlm(params, opts = {}) {
  const providerId = normalizeLlmProviderId(params.provider);
  const provider = getLlmProvider(providerId);
  const apiKey = String(params.apiKey || '').trim();
  if (!apiKey) return { ok: false, error: 'LLM API key not configured' };

  const model = params.imageDataUrl
    ? resolveVisionModel(providerId, params.model)
    : String(params.model || provider.defaultModel);

  const callParams = {
    apiKey,
    model,
    system: params.system,
    userText: params.userText,
    imageDataUrl: params.imageDataUrl,
  };

  let result;
  if (providerId === 'openai') result = await callOpenAi(callParams, opts);
  else if (providerId === 'anthropic') result = await callAnthropic(callParams, opts);
  else if (providerId === 'xai') result = await callXai(callParams, opts);
  else result = await callTogether(callParams, opts);

  if (!result.ok) {
    const msg =
      typeof result.error === 'string' && result.error.length < 500
        ? result.error
        : `LLM request failed (${result.status || 'network'})`;
    return { ok: false, error: msg, provider: providerId };
  }
  const json = extractJsonFromText(result.text);
  if (!json || typeof json !== 'object') {
    return { ok: false, error: 'Model did not return valid JSON', raw: result.text };
  }
  return { ok: true, json, provider: providerId, model };
}

module.exports = {
  completeJsonLlm,
  extractJsonFromText,
  postJson,
};