#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(__dirname, '..', 'test-fixtures', 'promises-short-edge.wav');
const text =
  'Next stream we play Hades 2. Remind me to shout out VeeDries. Giveaway at 100 followers. I will be right back chat.';
const isWin = process.platform === 'win32';
let r;
if (isWin) {
  const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile('${out.replace(/\\/g, '\\\\')}'); $s.Speak("${text.replace(/"/g, '""')}"); $s.Dispose()`;
  r = spawnSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' });
} else {
  r = spawnSync('espeak-ng', ['-v', 'en-us', '-s', '165', '-w', out, text], { encoding: 'utf8' });
}
if (r.status !== 0) {
  console.error(r.stderr || r.stdout);
  process.exit(1);
}
console.log(JSON.stringify({ out, bytes: fs.statSync(out).size }));