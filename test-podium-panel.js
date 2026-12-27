#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
const panelJs = fs.readFileSync(path.join(__dirname, 'public/podium-panel.js'), 'utf8');
const pre = fs.readFileSync(path.join(__dirname, 'preload.js'), 'utf8');
const main = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
const script = fs.readFileSync(path.join(__dirname, 'public/script.js'), 'utf8');

assert.match(html, /id="podium-panel-modal"/);
assert.match(html, /menu-tools-podium/);
assert.match(html, /podium-create-reward-btn/);
assert.match(panelJs, /podiumCreateReward/);
assert.match(pre, /get-podium-config/);
assert.match(pre, /podium-create-reward/);
assert.match(pre, /onPodiumStateChanged/);
assert.match(main, /podiumRewardService\.tryHandleRedemption/);
assert.match(main, /podiumRewardService\.onStreamWentLive/);
assert.match(script, /isPodiumChannelPointsRedemption/);

console.log('✅ test-podium-panel.js passed');