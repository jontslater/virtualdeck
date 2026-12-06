#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { loadSetupGuidesCatalog, getGuideById, listGuides } = require('./lib/setup-guides');
const { isDiscordWebhookUrl, sendDiscordWebhookTest } = require('./lib/discord-webhook-test');

const catalog = loadSetupGuidesCatalog();
assert.ok(catalog.version >= 1);
assert.ok(listGuides(catalog).length >= 10);

const discord = getGuideById(catalog, 'discord-webhook-url');
assert.ok(discord);
assert.strictEqual(discord.testAction, 'discord-webhook');
assert.ok(discord.steps.some((s) => /Manage Webhooks/i.test(s.text)));

const html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
assert.ok(html.includes('menu-help-guides'), 'Help menu lists Setup Guides');
assert.ok(html.includes('setup-guide-modal'), 'setup guide modal markup');
assert.ok(html.includes('data-open-guide="discord-webhook-url"'), 'discord field guide link');
assert.ok(html.includes('discord-webhook-test-btn'), 'discord webhook test button');
assert.ok(html.includes('setup-guides-ui.js'), 'setup guides script included');

const uiJs = fs.readFileSync(path.join(__dirname, 'public', 'setup-guides-ui.js'), 'utf8');
assert.ok(uiJs.includes('VDSetupGuides'), 'exports VDSetupGuides API');

const styles = fs.readFileSync(path.join(__dirname, 'public', 'styles.css'), 'utf8');
assert.ok(styles.includes('.setup-guides-list-scroll'), 'list modal scroll region');
assert.ok(styles.includes('setup-guides-list-content.placeholders-guide-content'), 'list modal flex layout');

assert.strictEqual(isDiscordWebhookUrl('https://discord.com/api/webhooks/1/abc'), true);
assert.strictEqual(isDiscordWebhookUrl('not-a-url'), false);

(async () => {
  let called = false;
  const fetchMock = async (url, opts) => {
    called = true;
    assert.ok(url.includes('/webhooks/'));
    const body = JSON.parse(opts.body);
    assert.ok(body.content);
    return { ok: true, text: async () => '' };
  };
  const ok = await sendDiscordWebhookTest('https://discord.com/api/webhooks/99/secret', fetchMock);
  assert.strictEqual(ok.success, true);
  assert.strictEqual(called, true);

  const bad = await sendDiscordWebhookTest('ftp://bad', fetchMock);
  assert.strictEqual(bad.success, false);
})().then(() => {
  console.log('✅ test-setup-guides.js passed');
}).catch((err) => {
  console.error(err);
  process.exit(1);
});