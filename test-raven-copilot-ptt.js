const assert = require('assert');
const http = require('http');
const {
  RavenCopilotPttSync,
  extendWakeArmOnBase,
} = require('./lib/raven-copilot-ptt');
const { PTT_TAIL_MS } = require('./lib/voice-ptt-controller');
const { patchAituberCopilotPtt } = require('./scripts/raven-staging/patch-aituber-copilot-ptt');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log('  ok', name);
  } catch (err) {
    console.error('  FAIL', name, '\n', err);
    process.exitCode = 1;
  }
}

function startFakeWakeArmServer() {
  return new Promise((resolve) => {
    const calls = [];
    const server = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/api/copilot/wake-arm') {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          calls.push(body);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, armedMs: body.ms }));
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({ server, calls, base: `http://127.0.0.1:${port}` });
    });
  });
}

(async () => {
  await test('extendWakeArmOnBase posts ms and active', async () => {
    const fake = await startFakeWakeArmServer();
    const res = await extendWakeArmOnBase(fake.base, 5000, true);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(fake.calls.length, 1);
    assert.strictEqual(fake.calls[0].ms, 5000);
    assert.strictEqual(fake.calls[0].active, true);
    fake.server.close();
  });

  await test('RavenCopilotPttSync arms on hold and sends tail on release', async () => {
    const fake = await startFakeWakeArmServer();
    const sync = new RavenCopilotPttSync({ controllerBase: fake.base, log: () => {} });
    await sync.onHoldChange(true);
    assert.ok(fake.calls.length >= 1);
    assert.strictEqual(fake.calls[0].active, true);
    sync.dispose();
    await sync.onHoldChange(false);
    const tail = fake.calls[fake.calls.length - 1];
    assert.strictEqual(tail.active, false);
    assert.strictEqual(tail.ms, PTT_TAIL_MS);
    fake.server.close();
  });

  await test('AITuber copilot PTT patch applies and stays idempotent', async () => {
    const aituber = '/agent/repos/AITuber';
    const first = patchAituberCopilotPtt(aituber);
    const second = patchAituberCopilotPtt(aituber);
    assert.strictEqual(first.ok, true);
    assert.strictEqual(second.ok, true);
    assert.strictEqual(second.api.changed, false);
    assert.strictEqual(second.index.changed, false);
    const apiSrc = require('fs').readFileSync(
      `${aituber}/apps/controller/src/ai-status-api.ts`,
      'utf8',
    );
    assert.ok(apiSrc.includes('/api/copilot/wake-arm'));
  });

  console.log(`\n${passed} raven-copilot-ptt tests passed${process.exitCode ? ' (with failures)' : ''}`);
})();