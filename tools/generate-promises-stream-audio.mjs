#!/usr/bin/env node
/**
 * Build test-fixtures/promises-stream-monologue.wav from promises-stream-monologue.json
 * Uses espeak-ng on Linux/macOS or Windows System.Speech via PowerShell.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const fixture = JSON.parse(
  fs.readFileSync(path.join(root, 'test-fixtures', 'promises-stream-monologue.json'), 'utf8'),
);
const outWav = path.join(root, 'test-fixtures', 'promises-stream-monologue.wav');
const tmpDir = path.join(root, 'test-fixtures', '.audio-build');
fs.mkdirSync(tmpDir, { recursive: true });

const isWin = process.platform === 'win32';

function espeakAvailable() {
  const r = spawnSync('espeak-ng', ['--version'], { encoding: 'utf8' });
  return r.status === 0;
}

function synthEspeak(text, outFile) {
  const r = spawnSync(
    'espeak-ng',
    ['-v', 'en-us', '-s', '158', '-w', outFile, text],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(r.stderr || 'espeak-ng failed');
}

function synthWindowsSapi(text, outFile) {
  const safe = text.replace(/'/g, "''").replace(/"/g, '""');
  const ps = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SetOutputToWaveFile('${outFile.replace(/\\/g, '\\\\')}')
$s.Rate = 0
$s.Speak('${safe}')
$s.Dispose()
`;
  const r = spawnSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || 'SAPI failed');
}

function silenceWav(outFile, ms) {
  const sr = 22050;
  const samples = Math.floor((ms / 1000) * sr);
  const dataSize = samples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  buf.fill(0, 44);
  fs.writeFileSync(outFile, buf);
}

const parts = [];
let idx = 0;
for (const seg of fixture.segments) {
  const part = path.join(tmpDir, `part-${idx++}.wav`);
  if (seg.type === 'silence') {
    silenceWav(part, seg.ms || 2000);
  } else {
    if (isWin) synthWindowsSapi(seg.text, part);
    else if (espeakAvailable()) synthEspeak(seg.text, part);
    else throw new Error('No TTS: install espeak-ng or run on Windows');
  }
  parts.push(part);
}

const listFile = path.join(tmpDir, 'concat.txt');
fs.writeFileSync(
  listFile,
  parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
);
const concatOut = path.join(tmpDir, 'concat.wav');
const ff = spawnSync(
  'ffmpeg',
  ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', concatOut],
  { encoding: 'utf8' },
);
if (ff.status !== 0) {
  const ff2 = spawnSync(
    'ffmpeg',
    ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-ar', '22050', '-ac', '1', outWav],
    { encoding: 'utf8' },
  );
  if (ff2.status !== 0) throw new Error(ff2.stderr || 'ffmpeg failed');
} else {
  fs.copyFileSync(concatOut, outWav);
}

const probe = spawnSync(
  'ffprobe',
  ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', outWav],
  { encoding: 'utf8' },
);
const durationSec = Number(probe.stdout.trim()) || 0;
const stat = fs.statSync(outWav);
console.log(
  JSON.stringify({
    outWav,
    durationSec,
    durationMin: durationSec / 60,
    bytes: stat.size,
  }),
);