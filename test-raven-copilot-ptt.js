const assert = require('assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  RavenCopilotPttSync,
  extendWakeArmOnBase,
} = require('./lib/raven-copilot-ptt');
const { PTT_TAIL_MS } = require('./lib/voice-ptt-controller');
const { patchAituberCopilotPtt } = require('./scripts/raven-staging/patch-aituber-copilot-ptt');
const { verifyControllerWakeArm } = require('./scripts/raven-staging/verify-raven-controller-wake-arm');

const FIXTURE_ROOT = path.join(__dirname, 'test/fixtures/aituber-copilot-ptt');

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

function copyAituberPatchFixture(destRoot) {
  const rels = [
    'ai-status-api.ts',
    'index.ts',
    'host-voice-listener.ts',
  ];
  for (const rel of rels) {
    const from = path.join(FIXTURE_ROOT, rel);
    const to = path.join(destRoot, 'apps', 'controller', 'src', rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
}

function resolveAituberSourceRoot() {
  const envRoot = process.env.AITUBER_ROOT && path.resolve(process.env.AITUBER_ROOT);
  if (envRoot && fs.existsSync(path.join(envRoot, 'apps', 'controller', 'src', 'index.ts'))) {
    return { root: envRoot, mode: 'live' };
  }
  return { root: null, mode: 'fixture' };
}

function copyLiveAituberSources(liveRoot, destRoot) {
  const rels = [
    'apps/controller/src/ai-status-api.ts',
    'apps/controller/src/index.ts',
    'apps/controller/src/host-voice-listener.ts',
  ];
  for (const rel of rels) {
    const from = path.join(liveRoot, rel);
    const to = path.join(destRoot, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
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

  await test('RavenCopilotPttSync arms on hold and sends short tail on release', async () => {
    const fake = await startFakeWakeArmServer();
    const sync = new RavenCopilotPttSync({ controllerBase: fake.base, log: () => {} });
    await sync.onHoldChange(true);
    assert.ok(fake.calls.length >= 1);
    assert.strictEqual(fake.calls[0].active, true);
    assert.ok(fake.calls[0].ms >= 60_000, 'hold should arm a long window');
    sync.dispose();
    await sync.onHoldChange(false);
    const tail = fake.calls[fake.calls.length - 1];
    assert.strictEqual(tail.active, false);
    assert.strictEqual(tail.ms, PTT_TAIL_MS);
    fake.server.close();
  });

  await test('patch applies to committed AITuber controller layout (audio output follows mic adapter)', async () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-aituber-patch-'));
    copyAituberPatchFixture(work);
    const indexBefore = fs
      .readFileSync(path.join(work, 'apps/controller/src/index.ts'), 'utf8')
      .replace(/\r\n/g, '\n');
    assert.match(indexBefore, /return result;\s*\n\s*\},\s*\n\},\s*\{/);

    const first = patchAituberCopilotPtt(work);
    const second = patchAituberCopilotPtt(work);
    assert.strictEqual(first.ok, true, JSON.stringify(first));
    assert.strictEqual(second.ok, true);

    const apiSrc = fs.readFileSync(path.join(work, 'apps/controller/src/ai-status-api.ts'), 'utf8');
    const indexSrc = fs.readFileSync(path.join(work, 'apps/controller/src/index.ts'), 'utf8');
    const listenerSrc = fs.readFileSync(path.join(work, 'apps/controller/src/host-voice-listener.ts'), 'utf8');

    assert.ok(apiSrc.includes('extendWakeArm?:'));
    assert.ok(apiSrc.includes('setWakeArmRemainingMs?:'));
    assert.ok(apiSrc.includes('/api/copilot/wake-arm'));
    assert.match(apiSrc, /catch \(err: any\)/);
    assert.ok(indexSrc.includes('setWakeArmRemainingMs: (ms: number) => hostVoiceListener.setWakeArmRemainingMs'));
    assert.match(indexSrc, /setWakeArmRemainingMs[\s\S]*\},\s*\{\s*\n\s*listDevices: \(\) => listPlaybackDevices/);
    assert.ok(listenerSrc.includes('setWakeArmRemainingMs(ms: number)'));

    fs.rmSync(work, { recursive: true, force: true });
  });

  await test('optional live AITuber tree matches fixture patch expectations', async () => {
    const { root: liveRoot, mode } = resolveAituberSourceRoot();
    if (mode !== 'live') {
      console.log('    (skipped: AITUBER_ROOT not set; fixture test above covers layout)');
      return;
    }
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-aituber-live-patch-'));
    copyLiveAituberSources(liveRoot, work);
    const result = patchAituberCopilotPtt(work);
    assert.strictEqual(result.ok, true, JSON.stringify(result));
    fs.rmSync(work, { recursive: true, force: true });
  });

  await test('verify-raven-controller-wake-arm finds route in dist', async () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-ctrl-dist-'));
    const dist = path.join(work, 'dist');
    fs.mkdirSync(dist, { recursive: true });
    fs.writeFileSync(
      path.join(dist, 'ai-status-api.js'),
      "exports.foo = 1;\n// POST /api/copilot/wake-arm\n",
      'utf8',
    );
    fs.writeFileSync(
      path.join(dist, 'host-voice-listener.js'),
      'function setWakeArmRemainingMs() {}\n',
      'utf8',
    );
    const v = verifyControllerWakeArm(work);
    assert.strictEqual(v.ok, true);
    assert.strictEqual(v.listenerHasTailHelper, true);
    fs.rmSync(work, { recursive: true, force: true });
  });

  console.log(`\n${passed} raven-copilot-ptt tests passed${process.exitCode ? ' (with failures)' : ''}`);
})();