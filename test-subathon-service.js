#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createSubathonService } = require('./lib/subathon-service');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-subathon-'));
const configPath = path.join(tmp, 'subathon-config.json');
const svc = createSubathonService(configPath);

const clients = new Set();
const mockWs = {
  readyState: 1,
  sent: [],
  send(msg) {
    this.sent.push(JSON.parse(msg));
  },
};
clients.add(mockWs);

const win = { isDestroyed: () => false, webContents: { send() {} } };
const getWin = () => win;

let cfg = svc.startTimer(clients, getWin, { durationMs: 120000 }).config;
assert.strictEqual(cfg.timerState, 'running');

cfg = svc.pauseTimer(clients, getWin).config;
assert.strictEqual(cfg.timerState, 'paused');

svc.tryHandleEventSub(clients, getWin, 'channel.subscribe', { tier: '1000', cumulative_months: 1 });
cfg = svc.loadConfig();
assert.ok(cfg.remainingMs > 120000 - 5000);

svc.shutdown();
console.log('✅ test-subathon-service.js passed');