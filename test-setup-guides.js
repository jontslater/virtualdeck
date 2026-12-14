#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { loadSetupGuidesCatalog, getGuideById, listGuideIds } = require('./lib/setup-guides');
const { helpGuideUrl, helpIndexUrl, isAllowedHelpUrl, isValidGuideId } = require('./lib/help-links');
const { isDiscordWebhookUrl, sendDiscordWebhookTest } = require('./lib/discord-webhook-test');

const catalog = loadSetupGuidesCatalog();
const guideIds = listGuideIds(catalog);
assert.strictEqual(guideIds.length, 15);

const discord = getGuideById(catalog, 'discord-webhook-url');
assert.ok(discord);
assert.ok(discord.steps.some((s) => /Manage Webhooks/i.test(s.text)));

for (const id of guideIds) {
  assert.ok(isValidGuideId(id), `valid guide id: ${id}`);
  const url = helpGuideUrl(id);
  assert.ok(isAllowedHelpUrl(url), url);
  assert.strictEqual(url, `https://virtualdeck.app/help/${id}`);
}

assert.ok(isAllowedHelpUrl(helpIndexUrl()));
assert.strictEqual(isAllowedHelpUrl('https://evil.com/help/foo'), false);

const html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
assert.ok(html.includes('menu-help-guides'), 'Help menu lists Setup Guides');
assert.ok(html.includes('setup-guides-modal'), 'in-app setup guides modal');
assert.ok(html.includes('setup-guides-viewer.js'), 'setup guides viewer script');
assert.ok(html.includes('data-help-guide="discord-webhook-url"'), 'discord Need help link');
assert.ok(html.includes('Need help?'), 'Need help label');
assert.ok(html.includes('discord-webhook-test-btn'), 'discord webhook test button');
assert.ok(html.includes('help-links.js'), 'help links helper');
assert.ok(html.includes('setup-help-ui.js'), 'setup help wiring');

const helpJs = fs.readFileSync(path.join(__dirname, 'public', 'help-links.js'), 'utf8');
assert.ok(helpJs.includes('VDHelpLinks'), 'exports VDHelpLinks');
assert.ok(helpJs.includes('createNeedHelpLink'), 'shared link factory');
assert.ok(helpJs.includes('https://virtualdeck.app/help'), 'help site base URL');

const styles = fs.readFileSync(path.join(__dirname, 'public', 'styles.css'), 'utf8');
assert.ok(styles.includes('.vd-need-help-link'), 'need help link style');

const pre = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');
assert.ok(pre.includes('openExternalUrl'), 'preload open external help URL');

assert.strictEqual(isDiscordWebhookUrl('https://discord.com/api/webhooks/1/abc'), true);

(async () => {
  const fetchMock = async () => ({ ok: true, text: async () => '' });
  const ok = await sendDiscordWebhookTest('https://discord.com/api/webhooks/99/secret', fetchMock);
  assert.strictEqual(ok.success, true);
})().then(() => {
  console.log('✅ test-setup-guides.js passed');
  console.log('Guide ids:', guideIds.join(', '));
}).catch((err) => {
  console.error(err);
  process.exit(1);
});