#!/usr/bin/env node
const assert = require('assert');
const {
  normalizeLlmProviderId,
  getLlmProvider,
  publicLlmSettingsFromEnv,
} = require('./lib/ai-llm-providers');
const { applyLlmSettings, getPublicLlmSettings } = require('./lib/ai-llm-settings');
const { AIConfigManager } = require('./lib/ai-config');
const fs = require('fs');
const os = require('os');
const path = require('path');

assert.strictEqual(normalizeLlmProviderId('grok'), 'xai');
assert.strictEqual(getLlmProvider('anthropic').envProvider, 'anthropic');
assert.strictEqual(getLlmProvider('xai').visionModel.includes('vision'), true);

const pub = publicLlmSettingsFromEnv({
  LLM_PROVIDER: 'anthropic',
  LLM_MODEL: 'claude-sonnet-4-20250514',
  LLM_API_KEY: 'sk-ant-test',
});
assert.strictEqual(pub.provider, 'anthropic');
assert.strictEqual(pub.hasApiKey, true);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-ai-llm-'));
const mgr = new AIConfigManager();
mgr.envPath = path.join(tmpDir, 'raven.env');
fs.writeFileSync(mgr.envPath, 'LLM_PROVIDER=openai\nLLM_API_KEY=\n', 'utf8');
const saved = applyLlmSettings(mgr, { provider: 'xai', model: 'grok-2-latest', apiKey: 'xai-secret' });
assert.strictEqual(saved.success, true);
assert.strictEqual(getPublicLlmSettings(mgr).provider, 'xai');
const disk = fs.readFileSync(mgr.envPath, 'utf8');
assert.ok(!disk.includes('xai-secret') || disk.includes('LLM_API_KEY=xai-secret'));
assert.ok(!/console\.log.*xai-secret/.test(disk));

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('✅ test-ai-llm-providers.js passed');